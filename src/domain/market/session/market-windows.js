import { buildCloseSeries, closeSessionMarket, sessionPointBack } from './close-series.js';
import { dateOnly, latestCompletedKrSession, openSessionDatesBetween } from './market-calendar.js';

export const MARKET_WINDOWS = Object.freeze({ day: 1, week: 5, rule: 20, month: 21, quarter: 63, half: 126 });

export const WINDOW_LABELS = Object.freeze({ 1: '1일', 5: '5거래일', 20: '20거래일', 21: '1개월', 63: '3개월', 126: '6개월' });

export const windowLabel = (sessions) => WINDOW_LABELS[sessions] || `${sessions}거래일`;

/** The close `sessions` exchange sessions before the last close of `series`, and the % change to it, or null. */
export function seriesChange(series, sessions, market = 'US') {
  const last = Array.isArray(series) ? series[series.length - 1] : null;
  const from = last ? sessionPointBack(series, sessions, market) : null;
  if (!last || !from || !(from.value > 0)) return null;
  return { from, to: last, sessions, label: windowLabel(sessions), pct: (last.value / from.value - 1) * 100 };
}

/** The same change read straight from history for one field (spx, wti, kospi …). */
export function closeChange(history, field, sessions, { through = null } = {}) {
  const market = closeSessionMarket(field) || 'US';
  return seriesChange(buildCloseSeries(history, field, { through, market }), sessions, market);
}

/**
 * The last close a field may read in a block dated by a US close `through`: every non-KRX field ends at `through`; a KRX
 * field at the latest KRX session completed at `nowMs` and not after the next US session after `through` — the Korean
 * close a reader of that US close saw before the next one (a US date cut the 12/1 KOSPI at 11/30; the bare latest KRX
 * session put 12/1's KOSPI beside an archived 10/30 US close). With `through` null, the latest completed KRX session.
 */
export function fieldThrough(field, through = null, nowMs = Date.now()) {
  if (closeSessionMarket(field) !== 'KR') return through;
  const day = dateOnly(through);
  const horizon = day ? new Date(Date.parse(`${day}T12:00:00Z`) + 14 * 86400000).toISOString().slice(0, 10) : null;
  const nextUs = day ? openSessionDatesBetween(day, horizon, { market: 'US' })[0] : null;
  const capMs = nextUs ? Date.parse(`${nextUs}T23:59:59+09:00`) : nowMs;
  return latestCompletedKrSession(Math.min(nowMs, capMs))?.date || through;
}

/** One window per field on its own market's sessions (fieldThrough); the leg carries its own end date (`to.date`). */
export function fieldWindowChange(history, field, sessions, { through = null, nowMs = Date.now() } = {}) {
  return closeChange(history, field, sessions, { through: fieldThrough(field, through, nowMs) });
}
