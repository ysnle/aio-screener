// Extended screener shard (screener-extended.json): same row schema as the core lane, its own job and freshness.
// Split out of scripts/fetch-data.mjs (pipeline redesign, 2026-10-19); fetch-data.mjs keeps the run order and re-exports
// every name it exported before.
import { fetchTextWithDeadline } from '../lib/http-fetch.mjs';
import { readFile } from 'node:fs/promises';
import { atomicWriteFile } from '../lib/atomic-write.mjs';
import { factorScopesByMarket } from '../../src/domain/market/session/session-time.js';
import { round } from '../lib/producer-math.mjs';
import { EXTENDED_SHARD_SCHEMA, RANKING_CONTRACTS, encodeShardRows, expandShardRows, isValidShard } from '../../src/data/screener-extended.js';
import { REPO_ROOT } from './paths.mjs';
import { LATEST_SESSION_VOLUME_BASIS } from '../../src/domain/screener/price-factors.js';
import { SCREENER_OUT, screenerAssetType, getScreenerUniverse, enrichSecFundamentals, _enrichPriceFactors, mergeSecIntoFactorRows } from './screener.mjs';

// ── v57.81: extended universe shard (Russell 2000 + Nasdaq-listed common stocks outside the core) ──
// Owner: every Russell 2000 member and every Nasdaq-listed stock must be ranked with the same factors.
// The core artifact (screener.json) keeps its size and contract; the extra rows go to screener-extended.json with the
// same row schema, produced by the same _enrichPriceFactors / enrichSecFundamentals / mergeSecIntoFactorRows path.
// It runs as its own job after the core refresh (refresh-screener.yml), so a failure here never touches the core.
const SCREENER_EXTENDED_OUT = `${REPO_ROOT}/public-data/screener-extended.json`;
const SCREENER_EXTENDED_UNIVERSE = `${REPO_ROOT}/public-data/screener-extended-universe.json`;
const SEC_EXTENDED_LEDGER_PATH = `${REPO_ROOT}/public-data/sec-fundamentals-extended.json`;
// Below this share of fetched histories the run is treated as a provider failure: the previous shard stays.
export const EXTENDED_SHARD_COVERAGE_FLOOR = 0.6;
// A full refresh runs once per new US session (the core's US factor session advanced past the shard's), with an age
// backstop so a missed trigger heals within a day. Rows all describe one session, so no rotation is needed.
export const EXTENDED_REFRESH_MAX_AGE_MS = 26 * 3600 * 1000;

// Persist successful repair publications, including the legacy single-repair marker.
// A forced operator run also consumes the current session's repair budget.
const repairDelays = [3600000, 3 * 3600000];
function repairsFor(shard, session) {
  return session && shard?.repairSession === session ? (shard.repairAttempts || 1) : 0;
}
function quoteGaps(shard, session) {
  return (shard.unfetchedSymbols || []).filter(sym => shard.shortHistories?.[sym]?.through !== session).length;
}

export function extendedRefreshDue({ previousShard = null, coreScreener = null, nowMs = Date.now(), force = false } = {}) {
  if (force) return { due: true, reason: 'forced' };
  if (!previousShard?.asOf || !isValidShard(previousShard)) return { due: true, reason: 'no-previous-shard' };
  const previousSession = previousShard.factorSessionDateByMarket?.US || null;
  const coreSession = coreScreener?.factorSessionDateByMarket?.US || null;
  if (coreSession && (!previousSession || previousSession < coreSession)) return { due: true, reason: `core-session-advanced:${previousSession || 'none'}->${coreSession}` };
  // A core universe expansion (10-30 06:37Z, 1,142 -> 1,158) moved 16 shard symbols into the core within one
  // session, so the shard kept them until a manual run an hour later and every gate in between failed on the overlap.
  const coreData = coreScreener?.data && typeof coreScreener.data === 'object' ? coreScreener.data : null;
  if (coreData && Object.keys(expandShardRows(previousShard)).some((sym) => Object.prototype.hasOwnProperty.call(coreData, sym))) return { due: true, reason: 'core-universe-overlap' };
  const ageMs = nowMs - Date.parse(previousShard.asOf);
  if (!(ageMs < EXTENDED_REFRESH_MAX_AGE_MS)) return { due: true, reason: 'age-backstop' };
  const attempts = repairsFor(previousShard, coreSession);
  if (coreSession && coreSession === previousSession && attempts < repairDelays.length
      && ageMs >= repairDelays[attempts] && quoteGaps(previousShard, coreSession) >= 20) {
    return { due: true, reason: attempts ? 'missing-block-final' : 'missing-block' };
  }
  return { due: false, reason: `shard-current:${previousSession || 'unknown'}` };
}

export function buildExtendedShardPayload({ data, syms, identityRows, membership, secResult, computedAt, ok, nowIso = new Date().toISOString() }) {
  const factorScopes = factorScopesByMarket(data);
  const fundamentalCount = syms.filter((sym) => ['pe', 'pb', 'roe', 'margin', 'revGrowth'].some((key) => typeof data[sym]?.[key] === 'number' && Number.isFinite(data[sym][key]))).length;
  const sources = membership?.meta?.sources || {};
  const encoded = encodeShardRows(data);
  return {
    schemaVersion: EXTENDED_SHARD_SCHEMA,
    asOf: nowIso,
    factorObservedAt: factorScopes.US?.barStart || null,
    factorTimeBasis: 'bar-start',
    factorSessionDateByMarket: Object.fromEntries(Object.entries(factorScopes).map(([market, scope]) => [market, scope.sessionDate])),
    factorBarStartByMarket: Object.fromEntries(Object.entries(factorScopes).map(([market, scope]) => [market, scope.barStart])),
    factorComputedAt: computedAt,
    // The newest session's volume is the provider's provisional figure at factorComputedAt (US).
    volumeBasis: LATEST_SESSION_VOLUME_BASIS,
    source: 'github-actions:yahoo-2y',
    universe: syms.length,
    ok,
    unfetchedSymbols: syms.filter((sym) => !data[sym]).sort(),
    coverage: { pricePct: syms.length ? round(ok / syms.length * 100, 1) : 0, floorPct: EXTENDED_SHARD_COVERAGE_FLOOR * 100, fundamentalCount, fundamentalCoveragePct: syms.length ? round(fundamentalCount / syms.length * 100, 1) : 0 },
    membership: {
      artifact: 'public-data/screener-extended-universe.json',
      generatedAt: membership?.generatedAt || null,
      asOf: { r2000: sources.r2000?.asOf || null, nasdaq: sources.nasdaq?.asOf || null },
      status: { r2000: sources.r2000?.status || 'UNKNOWN', nasdaq: sources.nasdaq?.status || 'UNKNOWN' },
      counts: membership?.meta?.counts || null
    },
    fmpHasKey: false,
    secFundamentalsOk: secResult.ok > 0,
    secFundamentalsCount: secResult.ok,
    secFundamentalsStored: secResult.stored,
    secFundamentalsEligible: secResult.eligible,
    secFundamentalsModel: secResult.model,
    secFundamentalsGeneratedAt: secResult.generatedAt,
    fundamentalCount,
    fundamentalCoveragePct: syms.length ? round(fundamentalCount / syms.length * 100, 1) : 0,
    fundamentalCoverageDenominator: syms.length,
    fundamentalModels: ['sec-fy-normalized-v2'],
    fundamentalCoverageScope: 'extended universe (Russell 2000 + Nasdaq common stocks outside the core); SEC annual facts from the compact extended ledger, filled over daily batches',
    rankingContract: {
      contract: RANKING_CONTRACTS.extended.id,
      label: RANKING_CONTRACTS.extended.label,
      population: RANKING_CONTRACTS.extended.population,
      allowedUse: 'research-relative-ranking-only',
      tradingSignal: false,
      predictiveValidation: 'not-established',
      liveModelParity: false,
      validationReadiness: { status: 'BLOCKED', blockers: ['extended-universe-not-backtested'] },
      percentilePolicy: 'The browser recomputes factor percentiles over core + extended rows of the same market. The core view ranks the core universe only, so a core stock can hold a different percentile in each view.',
      coreOnly: ['backtest', 'candidate-archive', 'conditional-evidence', 'model-validation'],
      weightPolicy: 'fixed-neutral-until-explicit-promotion',
      reason: 'same factor model as the core artifact; the extended population has no backtest or forward candidate record'
    },
    universeLineage: {
      generatedFrom: 'public-data/screener-extended-universe.json',
      membershipPolicy: 'current-membership-applied-retrospectively',
      lookaheadBias: 'historical-membership-not-available',
      survivorshipBias: 'uncontrolled-current-membership-only',
      allowedUse: 'research-reference-not-predictive-validation'
    },
    coreMembership: membership?.coreMembership && typeof membership.coreMembership === 'object' ? membership.coreMembership : {},
    // SEC's description of each SIC code the identity rows carry, written once per code (the browser fills a
    // Nasdaq-only row's sector from its code and names the code and this description as the industry).
    sicDescriptions: sicDescriptionMap(identityRows.map((row) => secResult?.sicBySymbol?.[row.sym])),
    identity: identityRows.map((row) => ({
      sym: row.sym, name: row.name || row.sym, sector: row.sector || null, index: row.index || null,
      membership: Array.isArray(row.membership) ? row.membership : [], exchange: row.exchange || null,
      ...(row.nasdaqFinancialStatus ? { nasdaqFinancialStatus: row.nasdaqFinancialStatus } : {}),
      // SEC SIC from the extended ledger; the ranker drops blank checks (6770) by this code, not the name.
      ...(/^\d{3,4}$/.test(String(secResult?.sicBySymbol?.[row.sym]?.sic || '')) ? { sic: String(secResult.sicBySymbol[row.sym].sic) } : {})
    })),
    ...encoded
  };
}

export function sicDescriptionMap(entries) {
  const map = {};
  for (const entry of Array.isArray(entries) ? entries : []) {
    const code = String(entry?.sic || '');
    const description = String(entry?.description || '').replace(/\s+/g, ' ').trim();
    if (/^\d{3,4}$/.test(code) && description && !map[code]) map[code] = description;
  }
  return Object.fromEntries(Object.entries(map).sort(([a], [b]) => a.localeCompare(b)));
}

// A repair preserves whole factor + filing rows, including their original per-row observation times.
export function extendedPricePlan(syms, previous, session, nowMs) {
  const held = {};
  const short = {};
  const missing = new Set(previous?.unfetchedSymbols || []);
  const age = nowMs - Date.parse(previous?.asOf);
  if (missing.size && session && previous?.factorSessionDateByMarket?.US === session
      && age >= 0 && age < EXTENDED_REFRESH_MAX_AGE_MS && isValidShard(previous)) {
    const rows = expandShardRows(previous);
    for (const sym of syms) {
      const row = rows[sym];
      if (!missing.has(sym) && row?.factorSessionDate === session) held[sym] = row;
      const prior = previous.shortHistories?.[sym];
      if (missing.has(sym) && prior?.through === session && prior.sessions > 0) short[sym] = prior;
    }
  }
  const targets = syms.filter((sym) => !held[sym] && !short[sym]);
  targets.sort((a, b) => Number(missing.has(b)) - Number(missing.has(a)));
  return { held, targets, short };
}

// The quote vendor can publish flat daily bars during a multi-year halt. The
// exchange feed is independent of the price history and never changes a price.
const HALTS_URL = 'https://www.nasdaqtrader.com/rss.aspx?feed=tradehalts';
export function currentNasdaqHalts(xml, symbols, nowMs) {
  const header = xml.split('<item>')[0];
  const at = Date.parse(header.match(/<pubDate>([^<]+)<\/pubDate>/)?.[1] || '');
  const items = xml.split('<item>').slice(1);
  const count = Number(header.match(/<ndaq:numItems>(\d+)<\/ndaq:numItems>/)?.[1]);
  if (!Number.isFinite(at) || at > nowMs + 300000 || nowMs - at > 86400000 ||
      count !== items.length || !xml.includes('</channel>')) throw new Error('Incomplete or old Nasdaq feed');
  const rows = new Map();
  for (const item of items) {
    const body = item.split('<description>')[0];
    const symbol = body.match(/<ndaq:IssueSymbol>([^<]+)<\/ndaq:IssueSymbol>/)?.[1].trim();
    if (!symbol || !item.includes('</item>')) throw new Error('Malformed Nasdaq halt notice');
    if (!symbols.has(symbol)) continue;
    const date = body.match(/<ndaq:HaltDate>(\d{2})\/(\d{2})\/(\d{4})<\/ndaq:HaltDate>/);
    if (!date || !/<ndaq:ResumptionDate(?:\s*\/>|>[^<]*<\/ndaq:ResumptionDate>)/.test(body)) throw new Error('Malformed Nasdaq halt date');
    if (/<ndaq:ResumptionDate>\s*\S[^<]*<\/ndaq:ResumptionDate>/.test(body)) continue;
    const since = [date[3], date[1], date[2]].join('-');
    const day = Date.parse(since);
    if (!Number.isFinite(day) || day > at || !new Date(day).toISOString().startsWith(since)) throw new Error('Invalid Nasdaq halt date');
    rows.set(symbol, { symbol, since });
  }
  return { checkedAt: new Date(at).toISOString(), rows: [...rows.values()] };
}

export function retainNasdaqHalts(previous, symbols) {
  if (!previous?.checkedAt || !Array.isArray(previous.rows)) return null;
  return { checkedAt: previous.checkedAt, retained: true, rows: previous.rows.filter(row => symbols.has(row.symbol)) };
}

export async function enrichScreenerExtended({ nowMs = Date.now() } = {}) {
  let membership = null;
  try { membership = JSON.parse(await readFile(SCREENER_EXTENDED_UNIVERSE, 'utf8')); } catch { /* not produced yet */ }
  if (!Array.isArray(membership?.universe) || !membership.universe.length) return { skipped: true, reason: 'no-extended-universe' };
  let previous = null;
  try { previous = JSON.parse(await readFile(SCREENER_EXTENDED_OUT, 'utf8')); } catch { /* first run */ }
  let core = null;
  try { core = JSON.parse(await readFile(SCREENER_OUT, 'utf8')); } catch { /* core missing: the age rule decides */ }
  const due = extendedRefreshDue({ previousShard: previous, coreScreener: core, nowMs, force: process.env.SCREENER_EXTENDED_FORCE === '1' });
  if (!due.due) { console.log(`[fetch-data] extended shard not due (${due.reason})`); return { skipped: true, reason: due.reason }; }
  // The core universe may have grown since the membership file was written; a core symbol is never duplicated here.
  const coreSymbols = new Set((await getScreenerUniverse()).symbols);
  const identityRows = membership.universe.filter((row) => row && row.sym && !coreSymbols.has(row.sym));
  const syms = identityRows.map((row) => row.sym);
  const assetType = Object.fromEntries(identityRows.map((row) => [row.sym, screenerAssetType(row)]));
  const concurrency = Math.max(1, Math.min(8, Number(process.env.SCREENER_EXTENDED_CONCURRENCY) || 5));
  const startedAt = Date.now();
  const session = core?.factorSessionDateByMarket?.US;
  const { held, targets, short } = extendedPricePlan(syms, previous, session, nowMs);
  const reused = Object.keys(held).length;
  console.log('[extended] histories requested=%d same-session=%d', targets.length, reused);
  const { data, results, computedAt } = await _enrichPriceFactors(targets, { concurrency, extended: true, through: session });
  const ok = Object.keys(data).length + reused;
  console.log(`[fetch-data] extended price factors ${ok}/${syms.length} in ${Math.round((Date.now() - startedAt) / 1000)}s (concurrency ${concurrency}, due: ${due.reason})`);
  const secResult = await enrichSecFundamentals(syms, data, results, assetType, { ledgerPath: SEC_EXTENDED_LEDGER_PATH });
  mergeSecIntoFactorRows(data, secResult.data);
  Object.assign(data, held);
  // No raw price is published. Ticker news is collected for the core only; the status says so per row.
  for (const sym in data) {
    if (data[sym] && 'price' in data[sym]) delete data[sym].price;
    data[sym].newsStatus = 'not-covered';
  }
  if (syms.length && ok / syms.length < EXTENDED_SHARD_COVERAGE_FLOOR) {
    console.log(`::warning::extended shard: ${ok}/${syms.length} histories (< ${EXTENDED_SHARD_COVERAGE_FLOOR * 100}%) — ${previous ? 'previous shard kept' : 'nothing written'}`);
    return { retained: !!previous, count: ok, universe: syms.length };
  }
  const payload = buildExtendedShardPayload({ data, syms, identityRows, membership, secResult, computedAt, ok });
  // Some listings have prices but not enough observations for closesToFactors. Keep them out of the ranks.
  payload.shortHistories = { ...short, ...Object.fromEntries(results.filter((r) => r?.closes?.length && !data[r.sym])
    .map((r) => [r.sym, { sessions: r.closes.length, through: r.dates.at(-1) }])) };
  if (session && previous?.factorSessionDateByMarket?.US === session && previous.unfetchedSymbols?.length) {
    payload.repairSession = session;
    payload.repairAttempts = Math.min(repairDelays.length, repairsFor(previous, session) + 1);
  }
  const gaps = quoteGaps(payload, session);
  const recovered = previous?.unfetchedSymbols?.filter(sym => data[sym]).length || 0;
  const exhausted = gaps >= 20 && payload.repairAttempts === repairDelays.length;
  console.log((exhausted ? '::warning::' : '') + '[extended] session=%s repairs=%d recovered=%d missing=%d short=%d',
    session, payload.repairAttempts || 0, recovered, gaps, payload.unfetchedSymbols.length - gaps);
  try {
    const xml = await fetchTextWithDeadline(HALTS_URL, { timeoutMs: 15000 });
    payload.tradingHalts = currentNasdaqHalts(xml, new Set(syms), Date.now());
    console.log('[extended] Nasdaq halt notices without a resumption date: ' + payload.tradingHalts.rows.length);
  } catch {
    // Never turn an unavailable exchange feed into a confirmed empty list.
    payload.tradingHalts = retainNasdaqHalts(previous?.tradingHalts, new Set(syms));
    console.warn('::warning::Nasdaq halt notices unavailable');
  }
  await atomicWriteFile(SCREENER_EXTENDED_OUT, JSON.stringify(payload));
  console.log(`[fetch-data] extended shard ${ok}/${syms.length} rows · fundamentals ${payload.fundamentalCount} (${payload.fundamentalCoveragePct}%) · US session ${payload.factorSessionDateByMarket.US || '-'}`);
  return { count: ok, universe: syms.length, asOf: payload.asOf };
}

// SESSION_CLOSE_RULES, sessionSegmentOfSymbol, listingCurrencyOf and isSessionComplete live in
// src/domain/screener/price-factors.js (shared with the browser's out-of-universe read).
