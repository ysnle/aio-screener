const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** true when year-month-day names a day the calendar has (2026-02-30 and 2026-11-00 do not). */
export function isCalendarDay(year, month, day) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day) || month < 1 || month > 12 || day < 1) return false;
  return day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
}
// The 'YYYY-MM-DD' shape alone is not a day: the shape must also be a real calendar day, so a read never rolls an
// impossible date into the next month.
function calendarIso(text) {
  const match = ISO_DAY.exec(text);
  return !!match && isCalendarDay(Number(match[1]), Number(match[2]), Number(match[3]));
}

/** 'YYYY-MM-DD' when the value is exactly that and the day exists, else null. */
export function isoDay(value) {
  const text = typeof value === 'string' ? value : value == null ? '' : String(value);
  return calendarIso(text) ? text : null;
}

/** true when the value is exactly 'YYYY-MM-DD' of a real day (the boolean form of isoDay; same coercion as RegExp#test). */
export function isIsoDay(value) {
  return calendarIso(value == null ? '' : String(value));
}

/** true when the value starts with 'YYYY-MM-DD' of a real day (a date or any timestamp that begins with one). */
export function hasLeadingIsoDay(value) {
  return calendarIso((value == null ? '' : String(value)).slice(0, 10));
}

/** The date part of a date or an ISO timestamp ('2026-10-30' or '2026-10-30T20:00:00Z'), else null. */
export function stampDay(value) {
  const text = typeof value === 'string' ? value : value == null ? '' : String(value);
  return text.length === 10 || text[10] === 'T' ? isoDay(text.slice(0, 10)) : null;
}

/** The first 'YYYY-MM-DD' inside a text ('2026-12-03 실적 발표' or 'Q3 (2026-12-03)'), else null. */
export function firstIsoDay(value) {
  return /\d{4}-\d{2}-\d{2}/.exec(value == null ? '' : String(value))?.[0] || null;
}

/**
 * The rows that sit on the latest session among them. `sessionOf` reads a row's session (default factorSessionDate);
 * rows without a readable session never count. Returns { basis, rows, older } — basis null when no row has a session.
 */
export function latestSessionRows(rows, sessionOf = (row) => isoDay(row?.factorSessionDate)) {
  const dated = (Array.isArray(rows) ? rows : []).map((row) => ({ row, day: sessionOf(row) })).filter((item) => item.day);
  const basis = dated.reduce((latest, item) => (latest == null || item.day > latest ? item.day : latest), null);
  const current = dated.filter((item) => item.day === basis).map((item) => item.row);
  return { basis, rows: current, older: dated.length - current.length };
}
