// Per-plane collection receipts (P1256, split out of fetch-data.mjs main in the pipeline redesign, 2026-10-19).
// An exit code or generatedAt is not a successful collection: whether this batch refreshed a domain and whether the
// previous eligible value is still published are separate axes, and build-operations-status turns that distinction
// into reader language. Freshness comes from the source plane registry (planeFresh), not from local status lists.
import { buildDomainReceipt } from '../lib/domain-receipt.mjs';
import { NEWS_FEEDS } from '../lib/news-selection.mjs';
import { BLS_METRIC_IDS } from '../lib/macro-sources.mjs';
import { readNumber } from '../../src/domain/shared/number.js';
import { planeFresh } from './source-planes.mjs';

export function buildDomainReceipts({ previousMeta, attemptedAt, generatedAt, symbolCount, quotes, failed, news, previousNews,
  fredSeriesIds, fredFetchedKeys, fredFailedSeries, fredConfigured = true, fredMacro = {}, storedMacro = {}, planes }) {
  const { bls, bea, treasury, aaii } = planes;
  const priorReceipts = (previousMeta && previousMeta.domainReceipts) || {};
  const receiptRunId = `fetch-data:${attemptedAt}`;
  const planeReceipt = (domain, { eligible, attempted, updated, stored, failures = [], note, watermarks = {}, sourceSuccessfulAt }) => buildDomainReceipt({
    domain,
    runId: receiptRunId,
    attemptedAt,
    sourceRevision: null,
    inputWatermarks: { generatedAt, ...watermarks },
    eligible,
    attempted,
    updated,
    stored,
    failures,
    priorReceipt: priorReceipts[domain] || null,
    sourceSuccessfulAt,
    basisNote: note || 'per-plane independent collection; retained eligible values stay published while a failed refresh keeps the previous artifact'
  });
  const failure = (symbol) => [{ symbol, status: 'TRANSIENT_PROVIDER_FAILURE', attemptedAt }];
  const newsFellBack = Array.isArray(previousNews) && news === previousNews;
  const cacheHit = (value) => value?.cacheHit === true || value?.status === 'cached-fresh';
  const blsStored = BLS_METRIC_IDS.filter((id) => bls?.series?.[id]?.status === 'ok' && readNumber(bls.series[id].value) != null);
  const blsFresh = planeFresh('bls', bls);
  const blsGaps = blsFresh ? BLS_METRIC_IDS.filter((id) => bls?.series?.[id]?.status === 'comparator_gap') : [];
  const blsAttempted = !cacheHit(bls);
  const fredCarried = new Set(fredFetchedKeys.filter((id) => fredMacro._fetchedAt?.[id] && fredMacro._fetchedAt[id] !== fredMacro._attemptedAt));
  const singleSource = (domain, plane, value, symbol, retained) => {
    const fresh = planeFresh(plane, value);
    const attempted = !cacheHit(value);
    const sourceSuccessfulAt = value?.lastSuccessfulAt ?? (fresh || value?.fetchedAt !== value?.attemptedAt ? value?.fetchedAt : null) ?? null;
    return planeReceipt(domain, {
      eligible: 1, attempted: Number(attempted), updated: Number(attempted && fresh), stored: Number(fresh || retained),
      failures: attempted && !fresh ? failure(symbol) : [], sourceSuccessfulAt
    });
  };
  return {
    'market-quotes': planeReceipt('market-quotes', {
      eligible: symbolCount, attempted: symbolCount, updated: quotes.length, stored: quotes.length,
      failures: failed.map((symbol) => ({ symbol, status: 'TRANSIENT_PROVIDER_FAILURE', attemptedAt }))
    }),
    // Pipeline redesign: every news count is in feeds. `updated` used to be articles against `eligible` feeds
    // (29 of 12), so the receipt could never show a feed that stopped answering. A feed is updated when it answered with
    // a usable current item this run; it is stored when the bundle still carries its articles (carried from an earlier run).
    news: (() => {
      const feeds = NEWS_FEEDS.map((feed) => feed.source);
      const health = new Map((Array.isArray(news?.feedHealth) ? news.feedHealth : []).map((row) => [row.source, row]));
      const answered = newsFellBack ? [] : feeds.filter((source) => health.get(source)?.status === 'ok' && Number(health.get(source)?.kept) > 0);
      const inBundle = new Set((Array.isArray(news) ? news : []).map((row) => row?.feedSource).filter(Boolean));
      const stored = feeds.filter((source) => answered.includes(source) || inBundle.has(source)).length;
      const articles = Array.isArray(news) ? news.length : 0;
      const fresh = newsFellBack ? 0 : articles - (news?.carriedCount || 0);
      return planeReceipt('news', {
        eligible: feeds.length, attempted: feeds.length, updated: answered.length, stored,
        failures: newsFellBack ? failure('news-plane') : feeds.filter((source) => !answered.includes(source)).map((source) => ({ symbol: source, status: 'TRANSIENT_PROVIDER_FAILURE', attemptedAt })),
        note: `counts are search feeds; the bundle holds ${articles} article(s), ${fresh} collected this run`
      });
    })(),
    'macro-fred': planeReceipt('macro-fred', {
      eligible: fredSeriesIds.length, attempted: fredConfigured ? fredSeriesIds.length - fredCarried.size : 0,
      updated: fredConfigured ? fredFetchedKeys.length - fredCarried.size : 0,
      stored: fredSeriesIds.filter((id) => readNumber(storedMacro[id]) != null).length,
      failures: fredConfigured ? fredFailedSeries.map((id) => ({ symbol: id, status: 'TRANSIENT_PROVIDER_FAILURE', attemptedAt })) : [],
      watermarks: { comparatorGaps: fredMacro._comparatorGapSeries || [] }
    }),
    'macro-bls': planeReceipt('macro-bls', {
      eligible: BLS_METRIC_IDS.length, attempted: blsAttempted ? BLS_METRIC_IDS.length : 0,
      updated: blsAttempted && blsFresh ? blsStored.length : 0, stored: blsStored.length,
      failures: !blsAttempted ? [] : !blsFresh ? failure('batch')
        : (bls.failures || []).map((row) => ({ symbol: row.metricId || 'batch', status: 'TRANSIENT_PROVIDER_FAILURE', attemptedAt })),
      sourceSuccessfulAt: bls?.lastSuccessfulAt ?? null,
      watermarks: { comparatorGaps: blsGaps }
    }),
    'macro-bea': singleSource('macro-bea', 'bea', bea, 'bea-pce', bea?.status === 'last-known-good'),
    'treasury-curve': singleSource('treasury-curve', 'treasury', treasury, 'treasury-yield-curve', treasury?.status === 'stale'),
    'surveys-aaii': singleSource('surveys-aaii', 'aaii', aaii, 'aaii-sentiment', !!aaii?.observedAt)
  };
}
