import { normalizeCik, parseOwnershipHeader, parsePercentsOfClass, recentOwnershipRows, select13fFilings, withArchiveUrls } from './sec-edgar.mjs';
import { nextOpenSessionOnOrAfter } from '../../src/domain/market/session/market-calendar.js';

const DAY_MS = 24 * 60 * 60 * 1000;

// 13F is due 45 days after the quarter end; a deadline on a weekend or holiday rolls to the next business day (SEC Rule
// 0-3), so the season runs through the rolled date: Q4 2026 is due Tue 2027-02-16 (2/14 Sunday, 2/15 Presidents' Day),
// Q1 2027 Mon 05-17, Q2 2027 Mon 08-16. The registered NYSE calendar decides the business day (same rule as
// src/domain/masters/filing-deadline.js); an unregistered year rolls over weekends only.
export function thirteenFDeadline(quarterEndMs) {
  const nominal = new Date(quarterEndMs + 45 * DAY_MS).toISOString().slice(0, 10);
  const rolled = nextOpenSessionOnOrAfter(nominal, { market: 'US' }) || nominal;
  return Date.parse(`${rolled}T00:00:00Z`);
}

export function is13FFilingSeason(value) {
  const date = value instanceof Date ? value : new Date(value);
  if (!Number.isFinite(date.getTime())) return false;
  const day = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  for (let year = date.getUTCFullYear() - 1; year <= date.getUTCFullYear(); year += 1) {
    for (const quarterEndMonth of [2, 5, 8, 11]) {
      const quarterEnd = Date.UTC(year, quarterEndMonth + 1, 0);
      if (day > quarterEnd && day <= thirteenFDeadline(quarterEnd)) return true;
    }
  }
  return false;
}

// filing-discovery.json is read for 13D/G events and coverage (src/ui/pages/masters.js);
// the full 13F filing blocks with their SEC URLs live in filings.json, which the full run builds from the in-memory
// discovery. The discovery artifact keeps only the accession reference that the contract and the next run compare.
const FILING_REF_KEYS = Object.freeze(['accession', 'form', 'baseForm', 'periodOfReport', 'filedAt']);
const DROPPED_FILING_KEYS = Object.freeze(['priorHoldings', 'latestPeriodSubmissions', 'priorPeriodSubmissions']);

function filingRef(filing) {
  if (!filing || typeof filing !== 'object') return filing ?? null;
  return Object.fromEntries(FILING_REF_KEYS.filter((key) => filing[key] != null).map((key) => [key, filing[key]]));
}

export function slimDiscoveryManager(manager) {
  if (!manager || typeof manager !== 'object') return manager;
  const slim = Object.fromEntries(Object.entries(manager).filter(([key]) => !DROPPED_FILING_KEYS.includes(key)));
  for (const key of ['latestSubmission', 'latestHoldings']) if (key in slim) slim[key] = filingRef(slim[key]);
  return slim;
}

export function slimDiscoveryArtifact(artifact) {
  return { ...artifact, managers: (artifact?.managers || []).map(slimDiscoveryManager) };
}

function managerIdFor(profile) {
  return profile?.id || profile?.managerId || null;
}

export function ownershipFailureFields(manager, checkedAt, reason) {
  const lastKnownGoodOwnershipEvents = manager?.ownershipStatus === 'BLOCKED'
    ? (manager.lastKnownGoodOwnershipEvents || manager.ownershipEvents || [])
    : (manager?.ownershipEvents || []);
  return {
    ownershipStatus: 'BLOCKED',
    ownershipEvents: [],
    ownershipCheckedAt: checkedAt,
    ownershipBlockReason: reason,
    lastKnownGoodOwnershipEvents
  };
}

function ownershipOnlyManagerUpdate(manager, outcome, checkedAt) {
  if (outcome.status === 'BLOCKED') {
    return {
      ...manager,
      ...ownershipFailureFields(manager, checkedAt, outcome.reason)
    };
  }

  const {
    lastKnownGoodOwnershipEvents: _lastKnownGoodOwnershipEvents,
    ownershipBlockReason: _ownershipBlockReason,
    ...preserved
  } = manager;
  return {
    ...preserved,
    ownershipStatus: 'DISCOVERED',
    ownershipEvents: outcome.ownershipEvents,
    ownershipCheckedAt: checkedAt
  };
}

export async function updateOwnershipOnlyDiscovery({
  discoveryArtifact,
  holdingsArtifact,
  filerProfiles,
  checkedAt,
  fetchSubmissions
}) {
  if (!Array.isArray(discoveryArtifact?.managers) || !Array.isArray(filerProfiles)) {
    throw new Error('Ownership-only discovery requires existing filing managers and filer profiles');
  }
  if (!discoveryArtifact.coverage || typeof discoveryArtifact.coverage !== 'object') {
    throw new Error('Ownership-only discovery requires existing filing coverage');
  }
  if (typeof fetchSubmissions !== 'function') throw new Error('Ownership-only discovery requires a submissions fetcher');

  const discoveryById = new Map(discoveryArtifact.managers.map((manager) => [manager.managerId, manager]));
  const holdingsById = new Map((holdingsArtifact?.managers || []).map((manager) => [manager.id || manager.managerId, manager]));
  const profileIds = new Set();
  for (const profile of filerProfiles) {
    const managerId = managerIdFor(profile);
    if (!managerId || profileIds.has(managerId)) throw new Error(`Invalid or duplicate 13F manager profile: ${managerId || '(missing id)'}`);
    profileIds.add(managerId);
    const current = discoveryById.get(managerId);
    if (!current) throw new Error(`Filing discovery artifact is missing configured manager ${managerId}`);
    if (normalizeCik(current.cik) !== normalizeCik(profile.cik)) throw new Error(`Filing discovery CIK mismatch for ${managerId}`);
  }
  const discoveredFilerIds = new Set(discoveryArtifact.managers.filter((manager) => manager.cik).map((manager) => manager.managerId));
  if (discoveredFilerIds.size !== profileIds.size || [...discoveredFilerIds].some((managerId) => !profileIds.has(managerId))) {
    throw new Error('Ownership-only filer profiles do not match the existing discovery artifact');
  }

  const outcomes = new Map();
  const pending13fHrTriggers = [];
  for (const profile of filerProfiles) {
    const managerId = managerIdFor(profile);
    const cik = normalizeCik(profile.cik);
    try {
      const payload = await fetchSubmissions(cik);
      if (!Array.isArray(payload?.filings?.recent?.form)) {
        throw new Error('SEC submissions payload lacks recent filing forms');
      }
      const ownershipEvents = recentOwnershipRows(payload)
        .slice(0, 10)
        .map((filing) => withArchiveUrls(cik, filing));
      const latestHoldings = select13fFilings(payload).latestHoldings;
      const connectedAccession = holdingsById.get(managerId)?.latestFiling?.accession || null;
      outcomes.set(managerId, { status: 'DISCOVERED', ownershipEvents });

      // A weekly row import can fail after SEC discovery. Re-evaluate this
      // trigger against the currently connected holdings artifact on every
      // poll so a failed weekly run cannot consume the new-filing signal.
      if (latestHoldings?.accession && latestHoldings.accession !== connectedAccession) {
        pending13fHrTriggers.push({
          managerId,
          cik,
          accession: latestHoldings.accession,
          form: latestHoldings.form,
          periodOfReport: latestHoldings.periodOfReport,
          connectedAccession
        });
      }
    } catch (error) {
      outcomes.set(managerId, {
        status: 'BLOCKED',
        reason: String(error?.message || error)
      });
    }
  }

  const managers = discoveryArtifact.managers.map((manager) => {
    const outcome = outcomes.get(manager.managerId);
    return outcome ? ownershipOnlyManagerUpdate(manager, outcome, checkedAt) : manager;
  });
  const currentOwnershipManagers = managers.filter((manager) => manager.ownershipStatus !== 'BLOCKED');
  const artifact = {
    ...discoveryArtifact,
    ownershipCheckedAt: checkedAt,
    coverage: {
      ...discoveryArtifact.coverage,
      ownershipEvents: currentOwnershipManagers.reduce((sum, manager) => sum + (manager.ownershipEvents || []).length, 0),
      ownershipManagers: currentOwnershipManagers.filter((manager) => (manager.ownershipEvents || []).length > 0).length,
      ownershipBlocked: managers.filter((manager) => manager.ownershipStatus === 'BLOCKED').length
    },
    managers
  };
  return { artifact, pending13fHrTriggers, in13fFilingSeason: is13FFilingSeason(checkedAt) };
}

// Add the subject company and percent of class to each 13D/G event. Filings are
// immutable, so values already parsed for an accession are reused and only new events are fetched.
// The cache is every parsed event the previous artifact holds, the last-known-good list of a manager whose last read was
// blocked included (a failure emptied ownershipEvents, and the same accessions came back unenriched).
// An event is complete when it has the issuer, the filer and a percent; a cached event missing any of them is fetched
// again when fetching is allowed. `maxFetch` bounds the SEC requests of one run (the daily poll fetches only a few new
// filings; the rest wait for the next run).
const ENRICHED_KEYS = ['subjectCompany', 'subjectCik', 'filedBy', 'filedByCik', 'percentOfClass', 'percentsOfClass'];
const complete = (event) => Boolean(event?.subjectCompany) && 'filedBy' in event && event.percentOfClass != null;
export async function enrichOwnershipEvents({ artifact, previous, fetchText, archiveBaseFor, maxFetch = Infinity }) {
  const known = new Map();
  for (const manager of previous?.managers || []) {
    for (const event of [...(manager.lastKnownGoodOwnershipEvents || []), ...(manager.ownershipEvents || [])]) {
      if (event?.accession && 'subjectCompany' in event) known.set(event.accession, event);
    }
  }
  const carry = (event, cached) => ({ ...event, ...Object.fromEntries(ENRICHED_KEYS.filter((key) => key in cached).map((key) => [key, cached[key]])), subjectCompany: cached.subjectCompany ?? null, subjectCik: cached.subjectCik ?? null, percentOfClass: cached.percentOfClass ?? null });
  let fetched = 0;
  for (const manager of artifact?.managers || []) {
    const events = manager.ownershipEvents || [];
    for (let index = 0; index < events.length; index += 1) {
      const event = events[index];
      const cached = known.get(event.accession);
      const canFetch = typeof fetchText === 'function' && fetched < maxFetch;
      if (cached && (complete(cached) || !canFetch)) { events[index] = carry(event, cached); continue; }
      if (!canFetch) continue;
      const base = archiveBaseFor(manager.cik, event.accession);
      let header = { subjectCompany: cached?.subjectCompany ?? null, subjectCik: cached?.subjectCik ?? null, filedBy: null, filedByCik: null };
      let percents = [];
      try { header = { ...header, ...parseOwnershipHeader(await fetchText(`${base}/${event.accession}.hdr.sgml`)) }; } catch { /* keep what was known */ }
      try { if (event.primaryDocumentUrl) percents = parsePercentsOfClass(await fetchText(event.primaryDocumentUrl)); } catch { /* keep null */ }
      const percentOfClass = percents.length ? Math.max(...percents) : cached?.percentOfClass ?? null;
      events[index] = { ...event, ...header, percentOfClass, percentsOfClass: percents.length > 1 ? percents : undefined };
      if (events[index].percentsOfClass === undefined) delete events[index].percentsOfClass;
      fetched += 1;
    }
  }
  return { fetched };
}
