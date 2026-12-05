// The one finder of a company's next earnings report. earnings-calendar.json carries two shapes: the week's `earnings`
// rows (estimates and, once out, results) and the `upcoming` map, symbol → "YYYY-MM-DD|hour" over about six weeks. The
// week rows key a share class with a dot (BF.B), the map and the app with a dash (BF-B). A report is not next once a row
// carries its result, once its session's filter clock has passed (schedule.js earningsFilterMs: 08:00 ET before the
// open, 16:05 ET after the close or unknown), or when it is dated on or before the caller's last report day. Readers:
// 재무 공시's schedule (analysis-read.js buildEarningsSchedule), 종목 머리's earnings line, the holding signal, the setup
// board, the leaders' list, article facts and the chat's week and consensus tools. Pure.
import { earningsFilterMs, reportedNumber } from '../briefing/et-clock.js';
import { countOpenSessionsBetween, dateInTimezone } from '../market/session/market-calendar.js';
import { isIsoDay } from '../shared/session-date.js';
import { say } from '../shared/claim.js';
import { SESSION_WORDS, earningsMoment } from './earnings-moment.js';
/** The calendar's spelling of a symbol: upper case, a share-class dot or slash as a dash. */
export const calendarKey = (symbol) => String(symbol || '').trim().toUpperCase().replace(/[./]/g, '-');

// The moment wording lives in a leaf the boot-time briefing schedule reads too; this module is its owner surface.
export { SESSION_WORDS, countdownText, earningsMoment, whenText } from './earnings-moment.js';

const sessionOf = (hour) => (SESSION_WORDS[hour] ? hour : null);

/**
 * The company's next report, or null.
 * @param {object|null} calendar earnings-calendar.json
 * @param {string} symbol
 * @param {{ nowMs?: number, reportDay?: string|null, sessions?: number }} [options] `reportDay`: the last report the
 *   caller knows (YYYY-MM-DD); `sessions`: how many US sessions ahead the date may be (Infinity: any date carried).
 * @returns {{ date: string, session: 'bmo'|'amc'|'dmh'|null, estimate?: number, source: 'week'|'upcoming' }|null}
 */
export function nextEarningsFor(calendar, symbol, { nowMs = Date.now(), reportDay = null, sessions = Infinity } = {}) {
  const today = dateInTimezone(nowMs, 'America/New_York');
  if (!today) return null;
  const next = openReports(calendar, symbol, reportDay)
    .filter((item) => earningsFilterMs({ date: item.date, hour: item.session }) > nowMs
      && (item.date <= today || sessions === Infinity || countOpenSessionsBetween(today, item.date, 'US') <= sessions))
    .sort((a, b) => a.date.localeCompare(b.date) || (a.source === 'week' ? -1 : 1))[0];
  if (!next) return null;
  return { date: next.date, session: next.session, ...(next.estimate != null ? { estimate: next.estimate } : {}), source: next.source };
}

/**
 * The company's latest calendar row that carries a result (epsActual or revenueActual), dated on or before the New York
 * today: { date, session, revenueActual, revenueEstimate, epsActual, epsEstimate } or null. The result line of a company
 * the event-briefs producer does not summarise (12/3: BF-B, DG, KR, HRL) reads it (stock-report-tie.js calendarReportFor).
 */
export function reportedCalendarRow(calendar, symbol, { nowMs = Date.now() } = {}) {
  const key = calendarKey(symbol);
  const today = dateInTimezone(nowMs, 'America/New_York');
  if (!key || !today) return null;
  const row = (Array.isArray(calendar?.earnings) ? calendar.earnings : [])
    .filter((item) => calendarKey(item?.symbol) === key && isIsoDay(String(item?.date || '')) && item.date <= today
      && (reportedNumber(item.epsActual) != null || reportedNumber(item.revenueActual) != null))
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  if (!row) return null;
  const n = (value) => reportedNumber(value);
  return { date: row.date, session: sessionOf(row.hour), revenueActual: n(row.revenueActual), revenueEstimate: n(row.revenueEstimate), epsActual: n(row.epsActual), epsEstimate: n(row.epsEstimate) };
}

/** A calendar report stays "awaiting its result" this many days after its time passed; later it is not read at all. */
export const AWAITING_RESULT_DAYS = 5;

/**
 * A report whose scheduled time has passed with no result yet (no result on the calendar row, no brief after the
 * caller's last report day), within AWAITING_RESULT_DAYS: { date, session } or null. The report evening between the
 * release and its brief reads this instead of "no date scheduled".
 */
export function awaitingEarningsFor(calendar, symbol, { nowMs = Date.now(), reportDay = null } = {}) {
  return openReports(calendar, symbol, reportDay)
    .filter((item) => { const due = earningsFilterMs({ date: item.date, hour: item.session }); return due <= nowMs && nowMs - due <= AWAITING_RESULT_DAYS * 86400000; })
    .sort((a, b) => b.date.localeCompare(a.date))
    .map((item) => ({ date: item.date, session: item.session }))[0] || null;
}

/**
 * The awaiting state in words, one wording for every reader that names the next report, its moment in the one wording:
 * '12/1(화) 장 마감 후 · 한국 12/2(수) 아침 발표됨'. The face states the fact; that the result has not reached the app
 * yet is no sentence of its own (DESIGN §6.1-8): its arrival turns the line into the result.
 */
export const awaitingText = (awaiting) => say('{when} 발표됨', { when: earningsMoment(awaiting)?.passed || '' }).text;

/** A line naming the next report: { kind: 'next' } (nextEarningsFor), else { kind: 'awaiting' }, else null. Upcoming lists keep nextEarningsFor. */
export function reportDueFor(calendar, symbol, options = {}) {
  const next = nextEarningsFor(calendar, symbol, options);
  if (next) return { kind: 'next', ...next };
  const awaiting = awaitingEarningsFor(calendar, symbol, options);
  return awaiting ? { kind: 'awaiting', ...awaiting } : null;
}

// Both lists' reports for the symbol that carry no result and come after the caller's last report day, each with the
// session either list names.
function openReports(calendar, symbol, reportDay) {
  const key = calendarKey(symbol);
  if (!key || !calendar || calendar.status === 'operator-key-required') return [];
  const done = isIsoDay(String(reportDay || '')) ? String(reportDay) : null;
  const week = (Array.isArray(calendar.earnings) ? calendar.earnings : [])
    .filter((row) => calendarKey(row?.symbol) === key && isIsoDay(String(row?.date || '')))
    .map((row) => ({ date: row.date, session: sessionOf(row.hour), estimate: reportedNumber(row.epsEstimate), source: 'week',
      received: reportedNumber(row.epsActual) != null || reportedNumber(row.revenueActual) != null }));
  const upcoming = calendar.upcoming && typeof calendar.upcoming === 'object' ? calendar.upcoming : {};
  const [mapDate, mapHour] = String(upcoming[key] ?? upcoming[key.replace(/-/g, '.')] ?? '').split('|');
  const all = [...week, ...(isIsoDay(mapDate || '') ? [{ date: mapDate, session: sessionOf(mapHour), estimate: null, source: 'upcoming', received: false }] : [])];
  // A date with a result is that report, whichever list also carries it.
  const reported = new Set(all.filter((item) => item.received).map((item) => item.date));
  return all.filter((item) => !reported.has(item.date) && !(done && item.date <= done))
    // Both lists can carry one date: the session either names decides the filter clock.
    .map((item) => ({ ...item, session: item.session || all.find((other) => other.date === item.date && other.session)?.session || null }));
}
