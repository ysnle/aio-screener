// The universe axis of scripts/ci-reflection-sweep-check.mjs: every per-symbol artifact under public-data/, read once,
// with each symbol's own as-of, and the coverage table (symbols covered / universe, own-age distribution against the
// artifact's cadence, artifact-only and universe-only symbols, spelling variants of one issuer). Read-only; no network.
//
// Cadence: the producer cadence is ARTIFACT_FRESHNESS (src/data/contracts/artifact-freshness.js, the one freshness
// registry). A symbol's own as-of has its own expected age where the reader that consumes it states one; that table is
// PER_SYMBOL_CADENCE below, each number with its source.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot } from './repo-fs.mjs';
import { hasLeadingIsoDay } from '../../src/domain/shared/session-date.js';

const DAY = 86400000;
// A replay reads public-data/ as it stood at one commit from a directory of its own (scripts/lib/reflection-replay.mjs);
// a file missing there is missing at that commit, never the working tree's.
let dataDir = null;
const pathOf = (rel) => (dataDir && rel.startsWith('public-data/') ? join(dataDir, rel.slice('public-data/'.length)) : join(repoRoot, rel));
const readJson = (rel) => JSON.parse(readFileSync(pathOf(rel), 'utf8'));
const tryJson = (rel) => { try { return existsSync(pathOf(rel)) ? readJson(rel) : null; } catch (_) { return null; } };

/** One issuer, one key: upper case, a share-class dot or slash as a dash (BF.B, BF/B and BF-B are one listing). */
// Only a US share class (letters, a dot or slash, one letter) changes; an exchange suffix (005930.KS, 8035.T, 2454.TW) stays.
export const issuerKey = (symbol) => { const s = String(symbol || '').trim().toUpperCase(); return /^[A-Z]+[./][A-Z]$/.test(s) ? s.replace(/[./]/, '-') : s; };
const krNumber = (code) => String(code || '').trim();

/**
 * Per-symbol expected age, in days, of a symbol's own as-of. `source` names where the number comes from.
 * Session-dated rows are graded in sessions, not days (sessionLag), elsewhere.
 */
export const PER_SYMBOL_CADENCE = Object.freeze({
  'consensus-estimates.json': { days: 7, source: 'fetch-consensus-estimates refreshes a rolling ~1/4 of rows per 6 h run (coverage.refreshedThisRun); one week is the full rotation the producer note describes; consensus-read.js CONSENSUS_MAX_AGE_DAYS is the reader cut' },
  'sec-fundamentals-summary.json': { days: 120, source: 'annual filing: reportAgeDays past one quarter means a newer 10-Q/10-K was due (sec-report.js deriveSecReport current window)' },
  'sec-fiscal-history.json': { days: 400, source: 'annual series: the last fiscal year end is at most one year plus the 10-K filing lag old' },
  'company-profiles': { days: 100, source: 'hand-researched stories; storyFreshness (company-story.js) marks one stale once a report follows, about one quarter' },
  'event-briefs.json': { days: 100, source: 'ARTIFACT_FRESHNESS event-briefs staleAfterMinutes (100 days, one quarter of briefs)' },
  'earnings-calendar.json': { days: 8, source: 'ARTIFACT_FRESHNESS earnings-calendar staleAfterMinutes (8 days)' },
  'screener.json': { days: 3, source: 'ARTIFACT_FRESHNESS screener staleAfterMinutes (48 h) plus a weekend' },
  'screener-extended.json': { days: 4, source: 'ARTIFACT_FRESHNESS screener-extended staleAfterMinutes (72 h) plus a weekend' }
});

const ageStats = (ages) => {
  const sorted = ages.filter(Number.isFinite).sort((a, b) => a - b);
  const at = (q) => (sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(q * (sorted.length - 1)))] : null);
  return { n: sorted.length, p50: at(0.5), p90: at(0.9), max: sorted.at(-1) ?? null };
};
const dayOf = (value) => (hasLeadingIsoDay(value) ? String(value).slice(0, 10) : null);
const slashDay = (text) => { const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(text || '').trim()); return m ? `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}` : null; };

/**
 * Loads every artifact the sweep reads. `expand` is screener-extended.js (expandScreenerArtifact, expandShardRows), passed
 * in so this module never imports src/ itself.
 */
export function loadArtifacts({ expand, readHistoryRows, readThemeMap, readKrThemeMap, dataDir: replayDir = null }) {
  dataDir = replayDir;
  const screener = expand.expandScreenerArtifact(readJson('public-data/screener.json'));
  const extendedRaw = tryJson('public-data/screener-extended.json');
  const extendedRows = extendedRaw ? expand.expandShardRows(extendedRaw) : {};
  const profilesDir = pathOf('public-data/company-profiles');
  const profiles = {};
  for (const file of existsSync(profilesDir) ? readdirSync(profilesDir).filter((name) => name.endsWith('.json')) : []) {
    try { const profile = JSON.parse(readFileSync(join(profilesDir, file), 'utf8')); profiles[file.slice(0, -5)] = profile; } catch (_) { profiles[file.slice(0, -5)] = null; }
  }
  const secExtended = tryJson('public-data/sec-fundamentals-extended.json');
  return {
    screener,
    coreRows: screener?.data || {},
    extendedRaw,
    extendedRows,
    universe: tryJson('public-data/screener-universe.json'),
    extendedUniverse: tryJson('public-data/screener-extended-universe.json'),
    consensus: tryJson('public-data/consensus-estimates.json'),
    calendar: tryJson('public-data/earnings-calendar.json'),
    briefs: tryJson('public-data/event-briefs.json'),
    secSummary: tryJson('public-data/sec-fundamentals-summary.json'),
    secExtendedKeys: secExtended?.data ? Object.fromEntries(Object.entries(secExtended.data).map(([sym, row]) => [sym, { fiscalPeriodEnd: row?.fiscalPeriodEnd || row?.observedAt || null, filedAt: row?.filedAt || null }])) : {},
    fiscal: tryJson('public-data/sec-fiscal-history.json'),
    profiles,
    krWeights: tryJson('public-data/kr-index-weights.json'),
    usListings: tryJson('public-data/us-listings.json'),
    themeStages: tryJson('public-data/theme-stage-history.json'),
    history: readHistoryRows(readJson('public-data/history.json')),
    macroHistory: tryJson('public-data/macro-history.json'),
    marketSnapshot: tryJson('public-data/market-snapshot.json'),
    data: tryJson('public-data/data.json'),
    themeMap: readThemeMap(),
    krThemeMap: readKrThemeMap()
  };
}

/**
 * Each per-symbol artifact as { id, entries: Map(issuerKey → { raw, asOf }) , cadence }. KR theme and weight tables
 * carry six-digit codes; they are joined to the screener's .KS/.KQ symbols by code.
 */
export function perSymbolArtifacts(a, { freshness }) {
  const krByCode = new Map(Object.keys(a.coreRows).filter((sym) => /\.K[SQ]$/.test(sym)).map((sym) => [sym.slice(0, 6), sym]));
  const krSym = (code) => krByCode.get(krNumber(code)) || `${krNumber(code)}.KS?`;
  const list = [];
  const add = (id, entries, cadence) => list.push({ id, entries, cadence });
  const map = () => new Map();
  const put = (m, raw, asOf) => { const key = issuerKey(raw); if (!key) return; const held = m.get(key); if (!held || (asOf && (!held.asOf || asOf > held.asOf))) m.set(key, { raw: held?.raw && held.raw !== raw ? `${held.raw}|${raw}` : raw, asOf: asOf || held?.asOf || null }); };

  const core = map(); for (const [sym, row] of Object.entries(a.coreRows)) put(core, sym, dayOf(row?.factorSessionDate));
  add('screener.json', core, 'screener.json');
  const ext = map(); for (const [sym, row] of Object.entries(a.extendedRows)) put(ext, sym, dayOf(row?.factorSessionDate));
  add('screener-extended.json', ext, 'screener-extended.json');
  const uni = map(); for (const row of a.universe?.universe || []) put(uni, row.sym, null);
  add('screener-universe.json', uni, null);
  const cons = map(); for (const [sym, row] of Object.entries(a.consensus?.rows || {})) if (!row?.unavailable) put(cons, sym, dayOf(row?.asOf));
  add('consensus-estimates.json', cons, 'consensus-estimates.json');
  const week = map(); for (const row of a.calendar?.earnings || []) put(week, row.symbol, dayOf(row.estimateLastSeenAt) || dayOf(a.calendar?.generatedAt));
  add('earnings-calendar.json#earnings', week, 'earnings-calendar.json');
  const upcoming = map(); for (const sym of Object.keys(a.calendar?.upcoming || {})) put(upcoming, sym, dayOf(a.calendar?.generatedAt));
  add('earnings-calendar.json#upcoming', upcoming, 'earnings-calendar.json');
  const briefs = map(); for (const brief of a.briefs?.briefs || []) if (brief?.symbol) put(briefs, brief.symbol, dayOf(brief.eventDate));
  add('event-briefs.json', briefs, 'event-briefs.json');
  const sec = map(); for (const [sym, row] of Object.entries(a.secSummary?.data || {})) put(sec, sym, dayOf(row?.fetchedAt));
  add('sec-fundamentals-summary.json', sec, 'sec-fundamentals-summary.json');
  const secExt = map(); for (const [sym, row] of Object.entries(a.secExtendedKeys || {})) put(secExt, sym, dayOf(row?.filedAt));
  add('sec-fundamentals-extended.json', secExt, null);
  const annual = map(); for (const [sym, text] of Object.entries(a.fiscal?.data || {})) put(annual, sym, String(text).split(';').map((part) => part.split(':')[0]).filter(Boolean).sort().at(-1) || null);
  add('sec-fiscal-history.json#data', annual, 'sec-fiscal-history.json');
  const quarters = map(); for (const [sym, text] of Object.entries(a.fiscal?.quarters || {})) put(quarters, sym, String(text).split(';').map((part) => part.split(':')[0]).filter(Boolean).sort().at(-1) || null);
  add('sec-fiscal-history.json#quarters', quarters, null);
  const prof = map(); for (const [file, profile] of Object.entries(a.profiles)) put(prof, profile?.symbol || file, dayOf(profile?.researchedAt));
  add('company-profiles', prof, 'company-profiles');
  const themes = map(); for (const theme of a.themeMap || []) for (const sym of [...(theme.leaders || []), ...(theme.subThemes || []).flatMap((sub) => sub?.tickers || [])]) put(themes, sym, null);
  add('THEME_MAP (js/aio-pages.js)', themes, null);
  const krThemes = map();
  const krCodes = (value) => (Array.isArray(value) ? value : value && typeof value === 'object' ? Object.values(value) : []).flatMap((item) => (typeof item === 'string' || typeof item === 'number' ? [item] : item && typeof item === 'object' ? krCodes(item.tickers || item.stocks || item.codes || item.members || Object.values(item)) : []));
  for (const code of krCodes(a.krThemeMap).map(String).filter((code) => /^\d{6}(\.K[SQ])?$/.test(code))) put(krThemes, code.length === 6 ? krSym(code) : code, null);
  add('KR_THEME_MAP (js/aio-kr-data.js)', krThemes, null);
  const weights = map(); for (const [market, block] of Object.entries(a.krWeights?.markets || {})) for (const row of block?.rows || []) put(weights, krSym(row.code), dayOf(block.asOf));
  add('kr-index-weights.json', weights, 'kr-index-weights.json');
  for (const item of list) item.cadenceDays = PER_SYMBOL_CADENCE[item.cadence]?.days ?? (freshness[item.cadence]?.staleAfterMinutes ? freshness[item.cadence].staleAfterMinutes / 1440 : null);
  return list;
}

/** The coverage table rows and the spelling-variant groups, against the canonical universe (core screener rows). */
export function coverageTable(artifacts, { universeKeys, dataDay }) {
  const rows = [];
  const spellings = new Map();
  for (const artifact of artifacts) {
    const keys = [...artifact.entries.keys()];
    const covered = keys.filter((key) => universeKeys.has(key)).length;
    const ages = [...artifact.entries.values()].map((entry) => (entry.asOf ? Math.round((Date.parse(`${dataDay}T00:00:00Z`) - Date.parse(`${entry.asOf}T00:00:00Z`)) / DAY) : NaN));
    const stats = ageStats(ages);
    const older = artifact.cadenceDays != null ? ages.filter((age) => Number.isFinite(age) && age > artifact.cadenceDays).length : null;
    rows.push({ artifact: artifact.id, symbols: keys.length, inUniverse: covered, universe: universeKeys.size, coveragePct: universeKeys.size ? +(100 * covered / universeKeys.size).toFixed(1) : null,
      ageP50: stats.p50, ageP90: stats.p90, ageMax: stats.max, dated: stats.n, cadenceDays: artifact.cadenceDays, olderThanCadence: older,
      notInUniverse: keys.length - covered, notInUniverseSample: keys.filter((key) => !universeKeys.has(key)).slice(0, 4) });
    for (const [key, entry] of artifact.entries) for (const raw of String(entry.raw).split('|')) {
      if (!spellings.has(key)) spellings.set(key, new Map());
      const held = spellings.get(key);
      held.set(raw, [...(held.get(raw) || []), artifact.id]);
    }
  }
  const variants = [...spellings.entries()].filter(([, raws]) => raws.size > 1)
    .map(([key, raws]) => ({ key, spellings: Object.fromEntries([...raws].map(([raw, where]) => [raw, where])) }));
  return { rows, variants };
}

export { slashDay, dayOf };
