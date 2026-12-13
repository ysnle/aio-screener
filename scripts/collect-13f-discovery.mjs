import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { archiveBase, createSecClient, findInformationTableFiles, informationTablePageUrl, normalizeCik, recentOwnershipRows, select13fFilings, withArchiveUrls } from './lib/sec-edgar.mjs';
import { atomicWriteFile } from './lib/atomic-write.mjs';
import { writeJsonIfSemanticallyChanged } from './lib/13f-semantic-hash.mjs';
import { enrichOwnershipEvents, ownershipFailureFields, slimDiscoveryArtifact, updateOwnershipOnlyDiscovery } from './lib/13f-discovery.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mastersDir = path.join(root, 'public-data', 'masters');
const catalogPath = path.join(mastersDir, 'manager-catalog.json');
const filingsPath = path.join(mastersDir, 'filings.json');
const discoveryPath = path.join(mastersDir, 'filing-discovery.json');
const holdingsPath = path.join(mastersDir, 'holdings.json');
const previousDiscovery = JSON.parse(await fs.readFile(discoveryPath, 'utf8'));
const offline = process.argv.includes('--offline');
const ownershipOnly = process.argv.includes('--ownership-only');
const catalog = JSON.parse(await fs.readFile(catalogPath, 'utf8'));
const previousFilings = JSON.parse(await fs.readFile(filingsPath, 'utf8'));
const holdings = JSON.parse(await fs.readFile(holdingsPath, 'utf8'));
const client = offline || ownershipOnly ? null : createSecClient();
const generatedAt = new Date().toISOString();
const reviewedAt = generatedAt.slice(0, 10);

async function enrichFilingDocuments(cik, filing) {
  const enriched = withArchiveUrls(cik, filing);
  if (!enriched || enriched.baseForm !== '13F-HR') return enriched;
  const base = archiveBase(cik, enriched.accession);
  const directory = await client.json(`${base}/index.json`);
  const candidates = findInformationTableFiles(directory, enriched.primaryDocument);
  for (const name of candidates) {
    const url = `${base}/${name}`;
    const xml = await client.text(url);
    if (!/<(?:[A-Za-z_][\w.-]*:)?infoTable\b/i.test(xml)) continue;
    return { ...enriched, informationTableXml: url, informationTableHtml: informationTablePageUrl(enriched) };
  }
  throw new Error(`13F information table XML not found for ${enriched.accession}`);
}

// The browser-loaded discovery artifact is written compact. Indented, the resumed 13D/G events
// (10 per manager) pushed filing-discovery.json past its 460 KB lazy-load budget and stopped the data refresh.
async function writeAtomic(file, value, { pretty = true } = {}) {
  await writeJsonIfSemanticallyChanged(file, value, { pretty, writer: atomicWriteFile });
}

const filerProfiles = catalog.managers.filter((manager) => manager.type !== 'METHOD_ONLY' && manager.cik);
if (ownershipOnly) {
  if (offline) throw new Error('--ownership-only cannot run in --offline mode; use the focused fixture gate');
  let ownershipClient = null;
  const { artifact, pending13fHrTriggers, in13fFilingSeason } = await updateOwnershipOnlyDiscovery({
    discoveryArtifact: previousDiscovery,
    holdingsArtifact: holdings,
    filerProfiles,
    checkedAt: generatedAt,
    fetchSubmissions: async (cik) => {
      if (!ownershipClient) ownershipClient = createSecClient();
      return ownershipClient.json(`https://data.sec.gov/submissions/CIK${cik}.json`);
    }
  });
  // The daily poll reads submissions JSON only; issuer/filer/percent come from the cache of earlier full runs.
  await enrichOwnershipEvents({ artifact, previous: previousDiscovery, fetchText: null, archiveBaseFor: archiveBase });
  await writeAtomic(discoveryPath, slimDiscoveryArtifact(artifact), { pretty: false });
  console.log(JSON.stringify({
    ok: artifact.coverage.ownershipBlocked === 0,
    output: 'public-data/masters/filing-discovery.json',
    ownershipCheckedAt: artifact.ownershipCheckedAt,
    ownershipEvents: artifact.coverage.ownershipEvents,
    ownershipManagers: artifact.coverage.ownershipManagers,
    ownershipBlocked: artifact.coverage.ownershipBlocked,
    in13fFilingSeason,
    pending13fHrTriggers
  }));
  process.exit(0);
}

const discovered = [];
for (const manager of filerProfiles) {
  const cik = normalizeCik(manager.cik);
  const sourceUrl = `https://data.sec.gov/submissions/CIK${cik}.json`;
  try {
    if (offline) throw new Error('SEC_USER_AGENT is not configured in this local environment');
    const payload = await client.json(sourceUrl);
    const selected = select13fFilings(payload);
    const ownershipEvents = recentOwnershipRows(payload).slice(0, 10).map((filing) => withArchiveUrls(cik, filing));
    if (!selected.latestSubmission || !selected.latestHoldings) throw new Error('No 13F submission/holdings filing found');
    const latestSubmission = withArchiveUrls(cik, selected.latestSubmission);
    const latestHoldings = await enrichFilingDocuments(cik, selected.latestHoldings);
    const priorHoldings = await enrichFilingDocuments(cik, selected.priorHoldings);
    const latestPeriodSubmissions = [];
    for (const filing of selected.latestPeriodSubmissions) latestPeriodSubmissions.push(await enrichFilingDocuments(cik, filing));
    const priorPeriodSubmissions = [];
    for (const filing of selected.priorPeriodSubmissions) priorPeriodSubmissions.push(await enrichFilingDocuments(cik, filing));
    discovered.push({
      managerId: manager.id,
      cik,
      status: 'DISCOVERED',
      checkedAt: generatedAt,
      sourceKind: 'SEC_EDGAR',
      sourceUrl,
      latestSubmission,
      latestHoldings,
      priorHoldings,
      latestPeriodSubmissions,
      priorPeriodSubmissions,
      ownershipStatus: 'DISCOVERED',
      ownershipCheckedAt: generatedAt,
      ownershipEvents
    });
  } catch (error) {
    const previous = previousFilings.managers?.find((item) => item.id === manager.id);
    const reason = String(error?.message || error);
    const previousOwnership = previousDiscovery.managers?.find((item) => item.managerId === manager.id);
    discovered.push({
      managerId: manager.id,
      cik,
      status: 'BLOCKED',
      checkedAt: generatedAt,
      sourceKind: 'SEC_EDGAR',
      sourceUrl,
      reason,
      lastKnownGood: previous?.latestFiling || manager.latestFiling || null,
      ...ownershipFailureFields(previousOwnership, generatedAt, reason)
    });
  }
}

const successful = discovered.filter((item) => item.status === 'DISCOVERED');
const latestPeriod = successful.map((item) => item.latestSubmission.periodOfReport).sort().at(-1) || null;
for (const item of successful) {
  // v59.59 (feature audit 2026-11-02): currentness follows the holdings this site can show, not the latest submission.
  // Pershing filed a 13F-NT for 2026-06-30 (its holdings were reported by another filer), so its newest own holdings are
  // 2026-03-31; it was marked CURRENT_REFERENCE beside holdingsLag true. noticeStatus still says why the period is missing.
  item.holdingsLag = item.latestSubmission.periodOfReport > item.latestHoldings.periodOfReport;
  item.freshnessStatus = item.latestHoldings.periodOfReport === latestPeriod && !item.holdingsLag ? 'CURRENT_REFERENCE' : 'STALE_REFERENCE';
  item.noticeStatus = item.latestSubmission.baseForm === '13F-NT' ? 'NOTICE_FILED' : 'HOLDINGS_FILED';
}

const connectedById = new Map((holdings.managers || []).map((manager) => [manager.id, manager]));
const discoveryById = new Map(discovered.map((item) => [item.managerId, item]));
const managers = catalog.managers.map((manager) => {
  if (manager.type === 'METHOD_ONLY') return manager;
  const discovery = discoveryById.get(manager.id);
  if (!discovery || discovery.status !== 'DISCOVERED') {
    return { ...manager, freshnessStatus: 'BLOCKED', currentnessReason: discovery?.reason || 'SEC discovery unavailable' };
  }
  const connected = connectedById.get(manager.id);
  const rowsCurrent = connected?.latestFiling?.accession === discovery.latestHoldings.accession;
  return {
    ...manager,
    status: rowsCurrent ? 'VERIFIED_ROWS' : 'VERIFIED_METADATA',
    latestAvailablePeriod: discovery.latestSubmission.periodOfReport,
    latestFiling: discovery.latestHoldings,
    latestSubmission: discovery.latestSubmission,
    priorFiling: discovery.priorHoldings,
    noticeStatus: discovery.noticeStatus,
    freshnessStatus: discovery.freshnessStatus,
    rowStatus: rowsCurrent ? 'VERIFIED_ROWS' : 'PENDING_SEC_ROW_IMPORT',
    rowFreshnessStatus: rowsCurrent ? 'CURRENT_ROWS' : 'STALE_OR_MISSING_ROWS',
    sourceEvidence: discovery.latestSubmission.indexUrl,
    currentnessCheckedAt: generatedAt
  };
});

const coverage = {
  ...catalog.coverage,
  secMetadataVerified: successful.length,
  verifiedRowsConnected: managers.filter((manager) => manager.rowStatus === 'VERIFIED_ROWS').length,
  rowImportPending: managers.filter((manager) => manager.type !== 'METHOD_ONLY' && manager.rowStatus !== 'VERIFIED_ROWS').length,
  blockedDiscovery: discovered.filter((item) => item.status === 'BLOCKED').length,
  noticeFiled: successful.filter((item) => item.noticeStatus === 'NOTICE_FILED').length,
  ownershipEventCount: successful.reduce((sum, item) => sum + item.ownershipEvents.length, 0),
  ownershipManagers: successful.filter((item) => item.ownershipEvents.length).length,
  ownershipBlocked: discovered.filter((item) => item.ownershipStatus === 'BLOCKED').length,
  latestPeriod
};
const nextCatalog = { ...catalog, reviewedAt, generatedAt, coverage, managers };

const nextFilings = {
  ...previousFilings,
  schema: 'masters-13f-reference.v2',
  reviewedAt,
  generatedAt,
  ownershipCheckedAt: generatedAt,
  latestAvailablePeriod: latestPeriod,
  status: discovered.some((item) => item.status === 'BLOCKED') ? 'REFERENCE_METADATA_PARTIAL' : 'REFERENCE_METADATA_CURRENT',
  managers: [
    ...managers.filter((manager) => manager.type !== 'METHOD_ONLY').map((manager) => ({
      id: manager.id,
      cik: manager.cik,
      status: manager.status,
      latestFiling: manager.latestFiling,
      latestSubmission: manager.latestSubmission,
      priorFiling: manager.priorFiling,
      latestPeriodSubmissions: discoveryById.get(manager.id)?.latestPeriodSubmissions || [],
      priorPeriodSubmissions: discoveryById.get(manager.id)?.priorPeriodSubmissions || [],
      latestAvailablePeriod: manager.latestAvailablePeriod,
      collectedAt: generatedAt,
      freshnessStatus: manager.freshnessStatus,
      rowFreshnessStatus: manager.rowFreshnessStatus,
      noticeStatus: manager.noticeStatus,
      latestAvailabilityCheck: {
        checkedAt: reviewedAt,
        source: 'SEC submissions JSON',
        sourceUrl: `https://data.sec.gov/submissions/CIK${manager.cik}.json`,
        result: manager.noticeStatus === 'NOTICE_FILED' ? 'LATEST_13F_NOTICE_REPORTED' : 'LATEST_13F_HOLDINGS_REPORTED',
        latest13fPeriod: manager.latestAvailablePeriod
      }
    })),
    ...managers.filter((manager) => manager.type === 'METHOD_ONLY').map((manager) => ({ id: manager.id, cik: null, status: 'METHOD_ONLY', latestFiling: null }))
  ]
};

const artifact = {
  schema: 'masters-sec-filing-discovery.v2',
  sourceKind: 'SEC_EDGAR',
  status: coverage.blockedDiscovery ? 'PARTIAL' : 'CURRENT',
  reviewedAt,
  generatedAt,
  latestAvailablePeriod: latestPeriod,
  coverage: {
    filerProfiles: filerProfiles.length,
    discovered: successful.length,
    blocked: coverage.blockedDiscovery,
    notices: coverage.noticeFiled,
    ownershipEvents: coverage.ownershipEventCount,
    ownershipManagers: coverage.ownershipManagers,
    holdingsRowsCurrent: coverage.verifiedRowsConnected,
    holdingsRowsPending: coverage.rowImportPending
  },
  managers: discovered
};

await enrichOwnershipEvents({ artifact, previous: previousDiscovery, fetchText: client ? (url) => client.text(url) : null, archiveBaseFor: archiveBase });
await writeAtomic(discoveryPath, slimDiscoveryArtifact(artifact), { pretty: false });
if (offline) {
  console.log(JSON.stringify({ ok: false, blocked: true, output: 'public-data/masters/filing-discovery.json', coverage: artifact.coverage }));
  process.exit(0);
}
await writeAtomic(catalogPath, nextCatalog);
await writeAtomic(filingsPath, nextFilings);
console.log(JSON.stringify({ ok: true, output: 'public-data/masters/filing-discovery.json', coverage: artifact.coverage }));
