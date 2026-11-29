// One Yahoo v8 chart daily-bar request for the script producers and backtests (architecture-entropy E1).
// Before this module seven scripts each wrote the host loop and the bar parse, and dated a bar three ways: the UTC day
// of its stamp, the stamp shifted by today's meta.gmtoffset, or the exchange zone. Yahoo stamps a daily bar at its
// session's local open, so the session date is the stamp's calendar day in meta.exchangeTimezoneName (DST included,
// src/domain/market/session/session-time.js). For a New York, Seoul or Tokyo listing that is the UTC day as well; for
// a London-zoned FX bar (00:00 local = 23:00 UTC in summer) the UTC day is the session before.
import { sessionDateInMarket, timeZoneForMarket } from '../../src/domain/market/session/session-time.js';
import { fetchJsonWithDeadline } from './http-fetch.mjs';

export const YAHOO_CHART_HOSTS = Object.freeze(['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com']);
export const YAHOO_BROWSER_HEADERS = Object.freeze({ 'User-Agent': 'Mozilla/5.0' });

// An IANA zone the session helper takes as is. An abbreviation such as 'GMT' or 'EST' would be read as the UTC day
// there, so it falls through to the gmtoffset.
function isIanaZone(name) {
  if (typeof name !== 'string' || timeZoneForMarket(name) !== name) return false;
  try { new Intl.DateTimeFormat('en-US', { timeZone: name }); return true; } catch { return false; }
}

/** Session date of a bar stamp (seconds): the exchange zone (IANA name), else today's gmtoffset, else the UTC day. */
export function chartSessionDate(seconds, meta = null) {
  if (!Number.isFinite(seconds)) return null;
  const iso = new Date(seconds * 1000).toISOString();
  if (isIanaZone(meta?.exchangeTimezoneName)) {
    const day = sessionDateInMarket(iso, meta.exchangeTimezoneName);
    if (day) return day;
  }
  const offset = Number(meta?.gmtoffset);
  return Number.isFinite(offset) ? new Date((seconds + offset) * 1000).toISOString().slice(0, 10) : iso.slice(0, 10);
}

const finiteOrNull = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : null);

/**
 * One bar per stamp of a chart result, oldest first: { date, open, high, low, close, adjclose, volume }, with a value
 * the provider left empty as null (callers keep their own filter). null when the result has no stamp or close array.
 */
export function dailyBarsFromChart(result) {
  const stamps = result?.timestamp;
  const quote = result?.indicators?.quote?.[0];
  if (!Array.isArray(stamps) || !Array.isArray(quote?.close)) return null;
  const adj = result?.indicators?.adjclose?.[0]?.adjclose;
  return stamps.map((stamp, i) => ({
    date: chartSessionDate(stamp, result.meta),
    open: finiteOrNull(quote.open?.[i]),
    high: finiteOrNull(quote.high?.[i]),
    low: finiteOrNull(quote.low?.[i]),
    close: finiteOrNull(quote.close[i]),
    adjclose: Array.isArray(adj) ? finiteOrNull(adj[i]) : null,
    volume: finiteOrNull(quote.volume?.[i])
  }));
}

/** [date, close] pairs of the bars with a positive close (the outcome producers' series shape). */
export const positiveCloseRows = (bars) => bars.filter((bar) => bar.close > 0).map((bar) => [bar.date, bar.close]);
/** date → close of the bars with a close (the backtests' series shape); a repeated date keeps the later bar. */
export const closesByDate = (bars) => new Map((bars || []).filter((bar) => bar.close != null).map((bar) => [bar.date, bar.close]));

/**
 * Daily bars of `symbol`, trying each host in turn. `query` is the rest of the query string after `interval=1d&`
 * (`range=10y`, `period1=..&period2=..`). A host whose answer fails, is not a chart, or does not satisfy
 * `accept(bars, result)` is skipped. Returns { bars, meta, host } or null when no host answered.
 */
export async function fetchDailyBars(symbol, {
  query,
  accept = (bars) => bars.some((bar) => bar.close != null),
  hosts = YAHOO_CHART_HOSTS,
  headers = YAHOO_BROWSER_HEADERS,
  timeoutMs = 30000,
  fetchImpl = fetch
} = {}) {
  for (const host of hosts) {
    try {
      const url = `${host}/v8/finance/chart/${encodeURIComponent(symbol)}?interval=1d&${query}`;
      const result = (await fetchJsonWithDeadline(url, { timeoutMs, init: { headers }, fetchImpl }))?.chart?.result?.[0];
      const bars = dailyBarsFromChart(result);
      if (bars && accept(bars, result)) return { bars, meta: result.meta || {}, host };
    } catch { /* next host */ }
  }
  return null;
}
