// When a live quote may be called "지금" (now). One rule for the US futures, the won and the oil cells: the observation is
// inside the ledger's live age limit (live-basis.js LIVE_NOW_MAX_AGE_MS, the one freshness owner), it was not printed while
// CME and the FX market were shut for the weekend, and — for the US futures — it came after the last US cash close, so it
// is not that session's own move. 2026-12-07 08:30 KST printed Friday's "나스닥 100 선물 -2.60% · 06:59 관측" as current, and a
// Saturday 12:30 USD/KRW print read "지금 1,322.7원".
import { LIVE_NOW_MAX_AGE_MS } from '../day/live-basis.js';
import { latestCompletedUsSession, usWeekendClosed } from './market-calendar.js';

const CLOCK_SKEW_MS = 5 * 60000;

/**
 * @param {string|number|null} observedAt ISO time or epoch ms of the quote
 * @param {{nowMs?: number, afterUsClose?: boolean, allDay?: boolean}} options `afterUsClose`: also require the quote to
 *   postdate the last completed US regular session's close (US index futures); `allDay`: a market that trades through the
 *   weekend (crypto), so only the age limit applies.
 * @returns {boolean}
 */
export function quoteIsNow(observedAt, { nowMs = Date.now(), afterUsClose = false, allDay = false } = {}) {
  const ms = typeof observedAt === 'number' ? observedAt : Date.parse(observedAt || '');
  if (!Number.isFinite(ms) || ms > nowMs + CLOCK_SKEW_MS || nowMs - ms > LIVE_NOW_MAX_AGE_MS) return false;
  if (allDay) return true;
  // A print from the weekend shut (Friday 17:00 to Sunday 18:00 New York) is the last week's quote, and so is any print
  // read while the market is shut.
  if (usWeekendClosed(ms) || usWeekendClosed(nowMs)) return false;
  if (!afterUsClose) return true;
  const last = latestCompletedUsSession(nowMs, { requirePrevious: false });
  return !last?.closeMs || ms > last.closeMs;
}
