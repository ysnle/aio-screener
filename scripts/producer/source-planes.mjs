// Source plane registry (pipeline redesign, 2026-10-19). Every independently collected source of data.json is declared
// once here: how it is collected, what the run publishes when that collection throws, and which provider statuses
// count as a fresh collection. fetch-data.mjs used to read twelve Promise.allSettled results by array position, and
// each consumer (the receipts, the meta block) restated its own status list, so a reader that changed its success
// status (AAII 'current-reference', 10/19) was reported as a failed collection on every run. Consumers now ask
// planeFresh() instead of listing statuses.
import { FRED_SERIES, fetchAaiiSentiment, fetchBeaPce, fetchBlsSeries, fetchFearGreed, fetchFredDexkousPublic, fetchFredHyOasPublic, fetchTreasuryYieldCurve } from '../lib/macro-sources.mjs';
import { fetchNews, newsAssetMovesOf, newsMoversOf } from '../lib/news-selection.mjs';
import { SYMBOLS, fetchQuote, mapLimit, fetchCoinGeckoCrossCheck } from './quotes.mjs';
import { fetchFred } from './fred.mjs';

// Provider statuses that mean "this run collected the value" (not a carried last-known-good copy).
export const FRESH_STATUSES = Object.freeze({
  bls: Object.freeze(['ok', 'cached-fresh', 'partial']),
  bea: Object.freeze(['ok', 'cached-fresh']),
  treasury: Object.freeze(['ok', 'cached-fresh']),
  fredHyOas: Object.freeze(['ok', 'cached-fresh']),
  // The AAII reader's success status is current-reference.
  aaii: Object.freeze(['ok', 'cached-fresh', 'current-reference'])
});

export function planeFresh(id, value) {
  const statuses = FRESH_STATUSES[id];
  return !!(statuses && value && statuses.includes(value.status));
}

// The previous published data.json is the last-known-good store for every plane that keeps one.
export function readPreviousPlanes(previous) {
  const macro = previous && previous.macro || null;
  return {
    meta: previous && previous.meta || null,
    macro,
    bls: macro && macro._bls || null,
    bea: macro && macro._bea || null,
    treasury: macro && macro._treasury || null,
    fredHyOas: macro && macro._fredHyOas || null,
    // The FX cross-check record keeps the official source record verbatim, so the next run reuses it as
    // `previous` for the 12-hour cache (lineage continues without a separate artifact).
    fredDexkous: previous && previous.providerCrossChecks && previous.providerCrossChecks.fx && previous.providerCrossChecks.fx.official || null,
    marketSurveys: previous && previous.marketSurveys || null,
    fearGreed: previous && previous.fearGreed || null,
    news: previous && Array.isArray(previous.news) ? previous.news : null,
    newsIntraday: previous && Array.isArray(previous.newsIntraday) ? previous.newsIntraday : null
  };
}

// Keep each source plane independently observable. A single unexpected provider exception must not abort the other
// free-source collectors or turn a complete cycle into an unlabelled empty artifact.
export function sourcePlanes({ prior, attemptedAt, env = process.env, blsReleaseSchedules = null, marketDay = null, issuerNames = null }) {
  const unavailable = { attemptedAt, fetchedAt: null };
  return [
    { id: 'quotes', label: 'quote', run: () => mapLimit(SYMBOLS, 6, fetchQuote),
      fallback: () => SYMBOLS.map((symbol) => ({ __error: true, item: symbol, msg: 'quote-plane-failed' })) },
    // The previous macro and the release calendar let a monthly series skip the fetch between its releases.
    { id: 'fred', label: 'FRED', run: () => fetchFred(env.FRED_API_KEY, { previous: prior.macro, schedules: blsReleaseSchedules }),
      fallback: () => ({ _source: 'fred:unavailable', _attemptedAt: attemptedAt, _successfulSeries: [], _failedSeries: Object.keys(FRED_SERIES), _failureReason: 'fred-plane-failed' }) },
    { id: 'fearGreed', label: 'Fear & Greed', run: () => fetchFearGreed(prior.fearGreed),
      fallback: () => ({
        ...(prior.fearGreed && typeof prior.fearGreed === 'object' ? prior.fearGreed : {}),
        _source: prior.fearGreed?.score != null ? 'cnn:last-known-good' : 'cnn:unavailable',
        status: prior.fearGreed?.score != null ? 'stale-reference' : 'unavailable',
        attemptedAt, fetchedAt: null, failureReason: 'fear-greed-plane-failed'
      }) },
    // same-cycle articles stay candidates (carriedNewsCandidates).
    // The macro calendar's release dates let a headline naming the day's scheduled release rank as the day's story.
    // The published day ledger names the session's largest stock moves; each is searched by company name.
    { id: 'news', label: 'news', run: () => fetchNews(Date.parse(attemptedAt), { carry: prior.news, carryIntraday: prior.newsIntraday, schedules: blsReleaseSchedules, movers: newsMoversOf(marketDay, { names: issuerNames }), moves: newsAssetMovesOf(marketDay) }),
      fallback: () => (prior.news && prior.news.length ? prior.news : []) },
    // The Cboe put/call plane is deleted (owner 11/4: Cboe terms forbid storing and redistributing its statistics).
    { id: 'bls', label: 'BLS', run: () => fetchBlsSeries(prior.bls, { releaseSchedules: blsReleaseSchedules }),
      fallback: () => (prior.bls?.series ? { ...prior.bls, status: 'stale', attemptedAt, failureReason: 'bls-plane-failed' }
        : { status: 'unavailable', ...unavailable, lastSuccessfulAt: null, values: {}, series: {}, failures: [{ metricId: 'batch', reason: 'bls-plane-failed' }] }) },
    { id: 'bea', label: 'BEA', run: () => fetchBeaPce(prior.bea),
      fallback: () => (prior.bea ? { ...prior.bea, status: 'last-known-good', attemptedAt, failureReason: 'bea-plane-failed' }
        : { status: 'unavailable', ...unavailable, lastSuccessfulAt: null, values: {}, failureReason: 'bea-plane-failed' }) },
    { id: 'treasury', label: 'Treasury', run: () => fetchTreasuryYieldCurve(prior.treasury),
      fallback: () => (prior.treasury?.values ? { ...prior.treasury, status: 'stale', attemptedAt, failureReason: 'treasury-plane-failed' }
        : { status: 'unavailable', ...unavailable, values: {}, failureReason: 'treasury-plane-failed' }) },
    { id: 'fredHyOas', label: 'FRED HY OAS', run: () => fetchFredHyOasPublic(prior.fredHyOas),
      fallback: () => (prior.fredHyOas ? { ...prior.fredHyOas, status: 'stale', attemptedAt, failureReason: 'fred-hy-oas-plane-failed' }
        : { status: 'unavailable', ...unavailable, value: null, failureReason: 'fred-hy-oas-plane-failed' }) },
    { id: 'cryptoCrossCheck', label: 'crypto cross-check', run: () => fetchCoinGeckoCrossCheck(),
      fallback: () => ({ status: 'unavailable', ...unavailable, quotes: [], reason: 'crypto-cross-check-plane-failed' }) },
    { id: 'aaii', label: 'AAII', run: () => fetchAaiiSentiment(prior.marketSurveys?.aaii || null),
      fallback: () => (prior.marketSurveys?.aaii ? { ...prior.marketSurveys.aaii, status: 'stale-reference', attemptedAt, failureReason: 'aaii-plane-failed' }
        : { status: 'unavailable', ...unavailable, observedAt: null, failureReason: 'aaii-plane-failed' }) },
    { id: 'fredDexkous', label: 'FRED DEXKOUS', run: () => fetchFredDexkousPublic(prior.fredDexkous),
      fallback: () => ({ status: 'unavailable', ...unavailable, value: null, reason: 'fred-dexkous-plane-failed' }) }
  ];
}

// Runs every plane concurrently; a plane that throws (or resolves null) publishes its declared fallback.
export async function collectSourcePlanes(planes, { warn = console.warn } = {}) {
  const settled = await Promise.allSettled(planes.map((plane) => Promise.resolve().then(() => plane.run())));
  const values = {};
  const failures = {};
  const settledValue = (plane, result) => {
    if (result?.status === 'fulfilled' && result.value != null) return result.value;
    const reason = result?.reason?.message || String(result?.reason || 'unknown-error');
    warn(`[fetch-data] ${plane.label} plane failed; preserving other planes: ${reason}`);
    failures[plane.id] = reason;
    return plane.fallback(reason);
  };
  planes.forEach((plane, index) => { values[plane.id] = settledValue(plane, settled[index]); });
  return { values, failures };
}
