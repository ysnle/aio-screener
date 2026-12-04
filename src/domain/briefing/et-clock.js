// A New York wall-clock moment as an instant, and the earnings calendar's filter clocks on it. A leaf: the briefing
// schedule (schedule.js, which re-exports these) and the one earnings finder and wording (earnings-schedule.js) both read
// it, so neither imports the other's module for a clock.
import { isIsoDay } from '../shared/session-date.js';
import { readNumber } from '../shared/number.js';

// toLocaleString builds a new formatter per call — 1.2s of a phone boot. One cached
// formatter and a (date, time) memo give the same instant.
let NY_HOUR_FORMAT = null;
const ET_WALL_MEMO = new Map();
export function etWallClockToMs(date, [hour, minute]) {
  const key = `${date}|${hour}|${minute}`;
  const memo = ET_WALL_MEMO.get(key);
  if (memo !== undefined) return memo;
  const [y, m, d] = String(date).split('-').map(Number);
  NY_HOUR_FORMAT ||= new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: 'numeric', hour12: false });
  let out = Date.UTC(y, m - 1, d, hour + 4, minute);
  if (!Number.isFinite(out)) return out; // Intl format throws on an invalid date; toLocaleString read it as NaN
  for (const offset of [4, 5]) {
    const ms = Date.UTC(y, m - 1, d, hour + offset, minute);
    const nyHour = Number(NY_HOUR_FORMAT.format(new Date(ms)));
    if (nyHour % 24 === hour) { out = ms; break; }
  }
  if (ET_WALL_MEMO.size >= 4000) ET_WALL_MEMO.clear();
  ET_WALL_MEMO.set(key, out);
  return out;
}

// The placeholder clocks of an earnings row, one table for the schedule, the
// previews and the week. The calendar names only a session; 08:00 / 16:05 ET are filter clocks, not announced times.
export const EARNINGS_FILTER_CLOCK = Object.freeze({ bmo: [8, 0], amc: [16, 5], unknown: [16, 5] });
export function earningsFilterMs(row) {
  return isIsoDay(String(row?.date || '')) ? etWallClockToMs(row.date, EARNINGS_FILTER_CLOCK[row.hour] || EARNINGS_FILTER_CLOCK.unknown) : NaN;
}

/** An actual or estimate that was collected: '' / null / non-finite stay missing (never 0). */
export const reportedNumber = readNumber;
