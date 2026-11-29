// The part of the NYSE and KRX trading day an instant falls in, read from the registered exchange calendar
// (market-calendar.js: holidays, early closes, moved KRX sessions). The classic shell reads these through the
// globals _getUsSession and _getKrxSession (src/app/market-session-globals.js); module code imports them.
import { nyParts, resolveMarketCalendarSession } from './market-calendar.js';

const KST_OFFSET_MS = 9 * 3600000;
const minuteOf = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
const weekdayOf = (date) => new Date(`${date}T12:00:00Z`).getUTCDay();
const instantOf = (value) => (value instanceof Date ? value.getTime() : Number(value));

/**
 * US equities: 'open' (regular session, early closes included), 'pre' (04:00 ET to the open), 'after' (the close to
 * 20:00 ET), 'futures_only' (overnight, a holiday, Sunday from 18:00 ET), 'closed' (Friday 20:00 ET to Sunday 18:00 ET)
 * or 'unknown' (a weekday of an unregistered year).
 */
export function usSessionPhase(now = Date.now()) {
  const ms = instantOf(now);
  if (!Number.isFinite(ms)) return 'unknown';
  const { date, minute } = nyParts(ms);
  const weekday = weekdayOf(date);
  if (weekday === 6 || (weekday === 0 && minute < 1080) || (weekday === 5 && minute >= 1200)) return 'closed';
  if (weekday === 0) return 'futures_only';
  const day = resolveMarketCalendarSession({ market: 'US', date });
  if (day.status === 'unknown') return 'unknown';
  if (day.status !== 'open') return 'futures_only';
  const open = minuteOf(day.open), close = minuteOf(day.close);
  if (minute >= open && minute < close) return 'open';
  if (minute >= 240 && minute < open) return 'pre';
  if (minute >= close && minute < 1200) return 'after';
  return 'futures_only';
}

/**
 * KRX: 'open' (the regular session, moved on the exam day and the year's first session), 'pre' (the 30 minutes before
 * the open), 'after' (10 to 30 minutes after the close), 'closed' or 'unknown' (a weekday of an unregistered year).
 */
export function krxSessionPhase(now = Date.now()) {
  const ms = instantOf(now);
  if (!Number.isFinite(ms)) return 'unknown';
  const kst = new Date(ms + KST_OFFSET_MS);
  const date = kst.toISOString().slice(0, 10);
  const minute = kst.getUTCHours() * 60 + kst.getUTCMinutes();
  const weekday = kst.getUTCDay();
  if (weekday === 0 || weekday === 6) return 'closed';
  const day = resolveMarketCalendarSession({ market: 'KR', date });
  if (day.status === 'unknown') return 'unknown';
  if (day.status !== 'open') return 'closed';
  const open = minuteOf(day.open), close = minuteOf(day.close);
  if (minute >= open && minute < close) return 'open';
  if (minute >= open - 30 && minute < open) return 'pre';
  if (minute >= close + 10 && minute < close + 30) return 'after';
  return 'closed';
}
