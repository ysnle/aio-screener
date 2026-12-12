// P1465 (review 2026-10-04, "같은 정의로 앞으로 검증"): the back-test re-ranks the past; this
// archive records what the screen actually ranked on each completed session and, 21 of each
// stock's own sessions later, what those candidates returned. It is the only validation that
// cannot be fitted after the fact: the list is written before the outcome exists.
//
// Ranking parity: the producer runs the browser's own read path (createScreenerProvider →
// normalizeScreener → calculationRow → computeFactorRanks with the model default weights) on the
// artifacts it just wrote, so an entry is the default-profile ranking a visitor saw that session.
// Outcome: adjusted closes of completed sessions (the same series the factors use); each stock is
// measured on its own market's calendar. Equal-weight means, no costs — a candidate record, not a
// traded portfolio.
import { readFile } from 'node:fs/promises';
import { createScreenerProvider } from '../../src/data/providers/screener.js';
import { normalizeScreener } from '../../src/data/normalize/screener.js';
import { calculationRow } from '../../src/data/contracts/screener.js';
import { computeFactorRanks } from '../../src/domain/screener/factor-ranks.js';
import { MODEL_DEFAULT_WEIGHTS, LEGACY_BLEND_WEIGHTS, LEGACY_BLEND_DEFINITIONS } from '../../src/domain/screener/factor-weights.js';
import { buildPopulationRankingIdentity } from '../../src/domain/screener/model-fingerprint.js';
import { definitionFingerprint } from '../../src/domain/shared/definition-fingerprint.js';
import { marketOfSymbol } from '../../src/domain/market/session/session-time.js';
import { summarizeCandidateArchive, CANDIDATE_FWD_SESSIONS } from '../../src/domain/screener/candidate-record.js';
export { CANDIDATE_FWD_SESSIONS };
import { FUNDAMENTAL_MAX_PERIOD_AGE_DAYS } from '../../src/domain/fundamental/period.js';

export const CANDIDATE_ARCHIVE_SCHEMA = 'screener-candidate-archive.v1';
export const CANDIDATE_LIST_RETENTION_DAYS = 60;
export const CANDIDATE_MAX_ENTRIES = 400;
const isNum = (value) => typeof value === 'number' && Number.isFinite(value);
const mean = (values) => (values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null);
const round = (value, digits = 4) => (isNum(value) ? Math.round(value * 10 ** digits) / 10 ** digits : null);

// Rank the published artifacts exactly as the page does for the default profile.
export async function rankPublishedScreener({ root, now }) {
  const files = {
    './public-data/screener.json': 'public-data/screener.json',
    './public-data/screener-universe.json': 'public-data/screener-universe.json',
    './public-data/model-validation-status.json': 'public-data/model-validation-status.json'
  };
  const httpClient = {
    requestJson: async (url) => {
      try { return { ok: true, data: JSON.parse(await readFile(new URL(files[url] || url, root), 'utf8')) }; }
      catch (error) { return { ok: false, error: String(error?.message || error) }; }
    }
  };
  const provider = createScreenerProvider({ httpClient, clock: { now: () => now, iso: () => new Date(now).toISOString() }, yieldImpl: () => Promise.resolve() });
  const current = await provider.readCurrent();
  const normalized = normalizeScreener(current);
  const calculationRows = normalized.rows.map(calculationRow);
  const common = { fundamentalCoveragePct: Number(normalized.metadata?.fundamentalCoveragePct) || 0, fmpOk: !!normalized.metadata?.fmpOk, now, inputVersion: normalized.revision || 'candidate-archive' };
  const ranking = computeFactorRanks({ ...common, rows: calculationRows, weights: MODEL_DEFAULT_WEIGHTS, weightsPolicy: 'model-default' });
  // The shadow model is ranked on the same rows and recorded beside the default ranking. It is never shown; the two
  // forward records are what compares the models.
  const shadowRanking = computeFactorRanks({
    ...common,
    rows: calculationRows,
    weights: CANDIDATE_SHADOW_MODEL.weights,
    weightsPolicy: CANDIDATE_SHADOW_MODEL.weightsPolicy,
    momentumDefinition: CANDIDATE_SHADOW_MODEL.momentumDefinition,
    valueDefinition: CANDIDATE_SHADOW_MODEL.valueDefinition,
    qualityDefinition: CANDIDATE_SHADOW_MODEL.qualityDefinition
  });
  return { ranking, shadowRanking, metadata: normalized.metadata || {} };
}

// The shadow record is the default the page ranked with until the five-axis model replaced it (factor-weights.js):
// the 1-3-6 momentum blend at .27, trend .20, trend speed .10, low volatility .16, value .10, quality (with revenue
// growth) .09, renormalized over the active factors exactly as it ran. Its forward record continues from 2026-10-05, so
// the two models are compared on the same sessions. A new id starts a new shadow record; the candidate-v1…v3 entries
// (12-1 momentum, signed yields, profitability) stay in the archive under their own identity.
export const CANDIDATE_SHADOW_MODEL = Object.freeze({
  id: 'legacy-blend-v8',
  weights: LEGACY_BLEND_WEIGHTS,
  weightsPolicy: 'model-default',
  momentumDefinition: LEGACY_BLEND_DEFINITIONS.momentum,
  valueDefinition: LEGACY_BLEND_DEFINITIONS.value,
  qualityDefinition: LEGACY_BLEND_DEFINITIONS.quality
});

// Inputs of the 'signed-yields' value definition (factor-ranks.js), which no recorded model uses at present.
// TTM net income (last four reported/derived quarters) and the latest fiscal-year equity over close × SEC shares.
// A loss gives a negative yield; a missing input stays missing (nothing is estimated). v57.88: quarters or a
// fiscal year that ended more than FUNDAMENTAL_MAX_PERIOD_AGE_DAYS before `now` (a filer that stopped reporting) stay missing.
export function signedYields(sym, valuation, fiscal, now = null) {
  const price = Number(valuation?.price);
  const shares = Number(valuation?.shares);
  const marketValueM = price > 0 && shares > 0 ? price * shares / 1e6 : null;
  if (!marketValueM || !fiscal) return { earningsYieldTtm: null, bookYield: null };
  const quarters = String(fiscal.quarters?.[sym] || '').split(';').filter(Boolean).map((part) => part.split(':'));
  const nowMs = Number.isFinite(Number(now)) && now != null ? Number(now) : null;
  const fresh = (end) => nowMs == null || (Date.parse(`${end}T00:00:00Z`) >= nowMs - FUNDAMENTAL_MAX_PERIOD_AGE_DAYS * 86400000);
  // v59.45 (P4-DATA-09): an empty net-income field is missing, not 0 (Number('') is 0), and TTM needs four
  // consecutive quarters — a gap of more than ~one quarter between period ends is not a trailing year.
  const tail = quarters.length && fresh(quarters.at(-1)[0]) ? quarters.slice(-4) : [];
  const lastFour = tail.map((part) => (part[2] == null || String(part[2]).trim() === '' ? NaN : Number(part[2])));
  const ends = tail.map((part) => Date.parse(`${part[0]}T00:00:00Z`));
  const consecutive = ends.length === 4 && ends.every((end, i) => i === 0 || (Number.isFinite(end) && Number.isFinite(ends[i - 1]) && (end - ends[i - 1]) / 86400000 >= 80 && (end - ends[i - 1]) / 86400000 <= 100));
  const ttm = lastFour.length === 4 && consecutive && lastFour.every(Number.isFinite) ? lastFour.reduce((sum, value) => sum + value, 0) : null;
  const annual = String(fiscal.data?.[sym] || '').split(';').filter(Boolean).map((part) => part.split(':')).pop();
  const equity = annual && annual[3] !== '' && fresh(annual[0]) ? Number(annual[3]) : null;
  return {
    earningsYieldTtm: ttm == null ? null : round(ttm / marketValueM, 6),
    bookYield: Number.isFinite(equity) ? round(equity / marketValueM, 6) : null
  };
}

export function buildShadowRecord({ shadowRanking }) {
  if (!shadowRanking?.available || !Array.isArray(shadowRanking.rows)) return null;
  const ranked = shadowRanking.rows.filter((row) => row?.sym && isNum(row.rank))
    .sort((a, b) => (b.rank - a.rank) || ((isNum(b._compositeZ) ? b._compositeZ : -Infinity) - (isNum(a._compositeZ) ? a._compositeZ : -Infinity)) || String(a.sym).localeCompare(String(b.sym)));
  if (ranked.length < 25) return null;
  const q = Math.floor(ranked.length / 5);
  return {
    model: CANDIDATE_SHADOW_MODEL.id,
    // A fingerprint of everything that defines the shadow model: its declared weights and formulas and, per market,
    // the weights and formulas as applied. The US-only identity stayed the same when the Korean weights changed.
    identity: definitionFingerprint(CANDIDATE_SHADOW_MODEL.id, { declared: CANDIDATE_SHADOW_MODEL, applied: buildPopulationRankingIdentity(shadowRanking) }),
    ranked: ranked.length,
    quintile: q,
    top: ranked.slice(0, q).map((row) => row.sym).join(','),
    bottom: ranked.slice(-q).map((row) => row.sym).join(','),
    universe: ranked.map((row) => row.sym).join(','),
    outcome: null
  };
}

// Today's entry: the top and bottom fifth of ranked rows (rank, then composite z for ties).
export function buildCandidateEntry({ ranking, sessionDates = {}, recordedAt }) {
  if (!ranking?.available || !Array.isArray(ranking.rows)) return null;
  const ranked = ranking.rows.filter((row) => row?.sym && isNum(row.rank))
    .sort((a, b) => (b.rank - a.rank) || ((isNum(b._compositeZ) ? b._compositeZ : -Infinity) - (isNum(a._compositeZ) ? a._compositeZ : -Infinity)) || String(a.sym).localeCompare(String(b.sym)));
  if (ranked.length < 25) return null;
  const q = Math.floor(ranked.length / 5);
  const date = sessionDates.US || sessionDates.KR || null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) return null;
  return {
    date,
    sessionDates: { US: sessionDates.US || null, KR: sessionDates.KR || null },
    recordedAt,
    // The ranked list pools both markets, so the identity is every market's model (model-fingerprint.js).
    identity: buildPopulationRankingIdentity(ranking),
    activeFactors: [...(ranking.activeFactors || [])],
    ranked: ranked.length,
    quintile: q,
    top: ranked.slice(0, q).map((row) => row.sym).join(','),
    bottom: ranked.slice(-q).map((row) => row.sym).join(','),
    universe: ranked.map((row) => row.sym).join(','),
    outcome: null
  };
}

// Forward return over `fwd` of the stock's own completed sessions from the entry's session date
// in that stock's market. A stock whose last bar is not that session (stale feed) is not measured.
export function forwardReturn(series, sessionDate, fwd = CANDIDATE_FWD_SESSIONS) {
  if (!series || !Array.isArray(series.dates) || !Array.isArray(series.adjCloses)) return null;
  const index = series.dates.indexOf(sessionDate);
  if (index < 0 || index + fwd >= series.dates.length) return null;
  const start = series.adjCloses[index];
  const end = series.adjCloses[index + fwd];
  if (!isNum(start) || !isNum(end) || start <= 0) return null;
  return { value: end / start - 1, forwardDate: series.dates[index + fwd] };
}

// Spearman rank correlation of two equal-length arrays (average ranks for ties).
export function spearman(xs, ys) {
  const n = xs.length;
  if (n < 3 || ys.length !== n) return null;
  const ranks = (values) => {
    const order = values.map((value, index) => [value, index]).sort((a, b) => a[0] - b[0]);
    const out = new Array(n);
    for (let i = 0; i < n;) {
      let j = i; while (j + 1 < n && order[j + 1][0] === order[i][0]) j += 1;
      for (let k = i; k <= j; k += 1) out[order[k][1]] = (i + j) / 2;
      i = j + 1;
    }
    return out;
  };
  const rx = ranks(xs); const ry = ranks(ys);
  const mx = (n - 1) / 2;
  let sxy = 0; let sxx = 0; let syy = 0;
  for (let i = 0; i < n; i += 1) { sxy += (rx[i] - mx) * (ry[i] - mx); sxx += (rx[i] - mx) ** 2; syy += (ry[i] - mx) ** 2; }
  return sxx > 0 && syy > 0 ? sxy / Math.sqrt(sxx * syy) : null;
}

// The top-minus-bottom spread uses 40% of the list and pools two markets whose ranks are
// computed separately. The rank information coefficient — Spearman correlation of the whole ranked order with the
// forward returns — is measured per market (ranks are per market), with the share of listed names that could not be
// measured (a delisted or halted name has no forward bar; it is counted, not silently dropped).
function rankIc(entry, seriesBySymbol, fwd) {
  const order = String(entry.universe || '').split(',').filter(Boolean);
  if (!order.length) return null;
  const out = {};
  for (const market of ['US', 'KR']) {
    const xs = []; const ys = []; let listed = 0;
    order.forEach((symbol, index) => {
      if (marketOfSymbol(symbol) !== market) return;
      listed += 1;
      const result = forwardReturn(seriesBySymbol.get(symbol), entry.sessionDates?.[market] || entry.date, fwd);
      if (result) { xs.push(-index); ys.push(result.value); }
    });
    const ic = xs.length >= 30 ? spearman(xs, ys) : null;
    if (listed) out[market] = { ic: round(ic, 4), measured: xs.length, listed, unmeasuredPct: round((1 - xs.length / listed) * 100, 1) };
  }
  return out;
}

function measure(entry, seriesBySymbol, fwd) {
  const legs = {};
  // Each market's last measured forward bar: the end of that market's window (KR and US calendars differ).
  const forwardDates = { US: new Set(), KR: new Set() };
  for (const leg of ['top', 'bottom', 'universe']) {
    const symbols = String(entry[leg] || '').split(',').filter(Boolean);
    const values = [];
    for (const symbol of symbols) {
      const market = marketOfSymbol(symbol);
      const result = forwardReturn(seriesBySymbol.get(symbol), entry.sessionDates?.[market] || entry.date, fwd);
      if (result) { values.push(result.value); forwardDates[market]?.add(result.forwardDate); }
    }
    legs[leg] = { mean: mean(values), measured: values.length, listed: symbols.length };
  }
  return { legs, forwardDates };
}

// Fill outcomes for entries whose forward window has closed; drop the symbol lists of measured
// entries after the retention window so the artifact stays small (the outcome remains).
function outcomeOf(record, seriesBySymbol, fwd) {
  const { legs, forwardDates } = measure(record, seriesBySymbol, fwd);
  // Per-market window: the ranking session (first observation) to the last forward bar measured (last observation).
  // Non-overlap is judged per market from these (candidate-record.js independentEvidence).
  const windows = Object.fromEntries(['US', 'KR'].map((market) => [market, forwardDates[market].size
    ? { from: record.sessionDates?.[market] || (market === 'US' ? record.date : null), to: [...forwardDates[market]].sort().pop() } : null]).filter(([, window]) => window?.from));
  const coverage = legs.top.listed ? Math.min(legs.top.measured / legs.top.listed, legs.bottom.measured / Math.max(1, legs.bottom.listed)) : 0;
  if (coverage < 0.8 || !isNum(legs.top.mean) || !isNum(legs.bottom.mean) || !isNum(legs.universe.mean)) return null;
  return {
    fwdSessions: fwd,
    forwardDate: [...forwardDates.US].sort().pop() || null,
    windows,
    topPct: round(legs.top.mean * 100, 3),
    bottomPct: round(legs.bottom.mean * 100, 3),
    universePct: round(legs.universe.mean * 100, 3),
    spreadPct: round((legs.top.mean - legs.bottom.mean) * 100, 3),
    topVsUniversePct: round((legs.top.mean - legs.universe.mean) * 100, 3),
    measured: { top: legs.top.measured, bottom: legs.bottom.measured, universe: legs.universe.measured },
    listed: { top: legs.top.listed, bottom: legs.bottom.listed, universe: legs.universe.listed },
    rankIc: rankIc(record, seriesBySymbol, fwd),
    costs: 'not-modelled'
  };
}

export function fillCandidateOutcomes(archive, seriesBySymbol, { fwd = CANDIDATE_FWD_SESSIONS, today = null } = {}) {
  let filled = 0;
  for (const entry of archive.entries) {
    if (entry.expired) continue;
    if (!entry.outcome) {
      const outcome = outcomeOf(entry, seriesBySymbol, fwd);
      if (outcome) { entry.outcome = outcome; filled += 1; }
    }
    // The shadow record is measured on the entry's own session dates, exactly like the default ranking.
    if (entry.shadow && !entry.shadow.outcome) entry.shadow.outcome = outcomeOf({ ...entry.shadow, date: entry.date, sessionDates: entry.sessionDates }, seriesBySymbol, fwd);
  }
  if (today) {
    const cutoff = new Date(Date.parse(`${today}T00:00:00Z`) - CANDIDATE_LIST_RETENTION_DAYS * 86400000).toISOString().slice(0, 10);
    for (const entry of archive.entries) {
      for (const record of entry.shadow ? [entry, entry.shadow] : [entry]) {
        if (entry.date < cutoff) {
          delete record.universe;
          if (record.outcome) { delete record.top; delete record.bottom; }
        } else if (record.outcome) delete record.universe; // measured: the universe list is no longer needed
      }
      if (entry.date < cutoff && !entry.outcome && !entry.expired) entry.expired = 'forward-window-not-measurable';
    }
  }
  return filled;
}

export function upsertCandidateEntry(archive, entry) {
  if (!entry) return 'skipped';
  const index = archive.entries.findIndex((item) => item.date === entry.date);
  if (index >= 0) {
    if (archive.entries[index].outcome) return 'kept-measured';
    archive.entries[index] = entry;
    return 'replaced';
  }
  archive.entries.push(entry);
  archive.entries.sort((a, b) => a.date.localeCompare(b.date));
  if (archive.entries.length > CANDIDATE_MAX_ENTRIES) archive.entries = archive.entries.slice(-CANDIDATE_MAX_ENTRIES);
  return 'appended';
}

// The measurement rules, rewritten into the artifact on every update so the text follows the code.
// Two limits are stated, not corrected: the return starts at the ranking session's own close (a list written after
// that close could not be bought at it), and an entry is keyed by the US session, so across a US-only session two
// entries carry the same Korean session and its window is in the day averages twice.
export const CANDIDATE_ARCHIVE_POLICY = `Each completed session: the default-profile ranking the page computes, top and bottom fifth recorded before outcomes exist; outcome = equal-weight mean adjusted-close return over each stock's next ${CANDIDATE_FWD_SESSIONS} completed sessions in its own market, measured from the ranking session's own close (no execution lag), no costs. Rank IC per market from the whole ranked order. Entries are keyed by the US session date: when the Korean market adds no session between two entries, both carry the same Korean session, so day averages repeat that Korean window. Evidence counts only non-overlapping entries, chosen per market from each market's own window (an entry starts on or after the previous chosen entry's last forward bar in that market), which removes such repeats; the pooled top-vs-universe figure uses entries non-overlapping in both markets. Symbol lists kept ${CANDIDATE_LIST_RETENTION_DAYS} days; outcomes kept.`;

// Entries whose Korean session equals the previous entry's (the Korean leg adds no new observation).
export function repeatedKoreanSessions(entries) {
  return (entries || []).filter((entry, index) => index > 0 && entry?.sessionDates?.KR && entry.sessionDates.KR === entries[index - 1]?.sessionDates?.KR).map((entry) => entry.date);
}

export function emptyCandidateArchive() {
  return {
    schemaVersion: CANDIDATE_ARCHIVE_SCHEMA,
    policy: CANDIDATE_ARCHIVE_POLICY,
    allowedUse: 'research-validation-record; not a trading signal or performance claim',
    startedAt: null,
    generatedAt: null,
    entries: []
  };
}

export { summarizeCandidateArchive } from '../../src/domain/screener/candidate-record.js';

// The anchor session per market is the most common last completed bar among that market's series —
// the bar the factors were computed on. Using the series' own dates keeps entry and outcome on one
// calendar (a stock whose feed stopped earlier is not measured rather than shifted).
export function anchorSessionDates(seriesBySymbol) {
  const counts = { US: new Map(), KR: new Map() };
  for (const [symbol, series] of seriesBySymbol) {
    const last = Array.isArray(series?.dates) ? series.dates[series.dates.length - 1] : null;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(last || ''))) continue;
    const bucket = counts[marketOfSymbol(symbol)];
    bucket.set(last, (bucket.get(last) || 0) + 1);
  }
  const mode = (bucket) => [...bucket.entries()].sort((a, b) => (b[1] - a[1]) || b[0].localeCompare(a[0]))[0]?.[0] || null;
  return { US: mode(counts.US), KR: mode(counts.KR) };
}

export async function updateCandidateArchive({ root, results, now = Date.now(), write }) {
  const url = new URL('public-data/screener-candidate-archive.json', root);
  let archive;
  try { archive = JSON.parse(await readFile(url, 'utf8')); } catch (_) { archive = null; }
  if (!archive || archive.schemaVersion !== CANDIDATE_ARCHIVE_SCHEMA || !Array.isArray(archive.entries)) archive = emptyCandidateArchive();
  const seriesBySymbol = new Map((results || []).filter((row) => row?.sym && Array.isArray(row.dates) && Array.isArray(row.adjCloses))
    .map((row) => [String(row.sym).toUpperCase(), { dates: row.dates, adjCloses: row.adjCloses }]));
  const { ranking, shadowRanking } = await rankPublishedScreener({ root, now });
  const recordedAt = new Date(now).toISOString();
  const entry = buildCandidateEntry({ ranking, sessionDates: anchorSessionDates(seriesBySymbol), recordedAt });
  const shadow = entry ? buildShadowRecord({ shadowRanking }) : null;
  if (entry && shadow) entry.shadow = shadow;
  const action = upsertCandidateEntry(archive, entry);
  const filled = fillCandidateOutcomes(archive, seriesBySymbol, { today: recordedAt.slice(0, 10) });
  archive.startedAt = archive.startedAt || archive.entries[0]?.recordedAt || null;
  archive.generatedAt = recordedAt;
  archive.policy = CANDIDATE_ARCHIVE_POLICY;
  archive.repeatedKoreanSessions = repeatedKoreanSessions(archive.entries);
  archive.summary = summarizeCandidateArchive(archive);
  await write(url, `${JSON.stringify(archive)}\n`);
  return { action, filled, entries: archive.entries.length, measured: archive.summary.measured, date: entry?.date || null };
}
