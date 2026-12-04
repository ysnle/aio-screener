// The clock axis of scripts/ci-reflection-sweep-check.mjs: the instants a reader is driven at, built from the market
// calendar table (src/domain/market/session/market-calendar.js MARKET_CALENDAR_REGISTRY) and the earnings calendar's own
// report sessions, never from literal instants. Every point is named by what it is (US after-hours on the data day, the
// hour after a bmo report, the next KRX holiday, ...), so a violation names the market state it happened in.
//
// Time zones are converted with Intl only (no offsets written down), so the two US DST switch weeks are real instants.

const DAY = 86400000;
const parts = new Map();
function wall(ms, timeZone) {
  if (!parts.has(timeZone)) parts.set(timeZone, new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }));
  const p = Object.fromEntries(parts.get(timeZone).formatToParts(new Date(ms)).map((part) => [part.type, part.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, ms: Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) };
}

/** The UTC instant of a wall time `hhmm` on `date` in `timeZone` (DST-safe: the offset is re-read at the result). */
export function zonedInstant(date, hhmm, timeZone) {
  const guess = Date.parse(`${date}T${hhmm}:00Z`);
  let at = guess - (wall(guess, timeZone).ms - guess);
  at = guess - (wall(at, timeZone).ms - at);
  return at;
}

/** The calendar date at `ms` in a zone (YYYY-MM-DD). */
export const zonedDate = (ms, timeZone) => wall(ms, timeZone).date;
export const addDays = (date, n) => new Date(Date.parse(`${date}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
export const weekday = (date) => new Date(`${date}T12:00:00Z`).getUTCDay();

export const ZONE = Object.freeze({ US: 'America/New_York', KR: 'Asia/Seoul' });

/**
 * An open-day oracle read straight from the calendar table: a weekday that is not listed as a holiday of that year.
 * A year missing from the table is unknown (null), never guessed.
 */
export function openDayOracle(registry) {
  const table = { US: registry.NYSE, KR: registry.KRX };
  return (market, date) => {
    const year = table[market]?.[date.slice(0, 4)];
    if (!year) return null;
    const day = weekday(date);
    return day !== 0 && day !== 6 && !(year.holidays || []).includes(date);
  };
}

/** Open sessions strictly after `from` up to and including `to` (the "N거래일 후" count), by the oracle. */
export function sessionsAfter(isOpen, market, from, to) {
  let count = 0;
  for (let date = addDays(from, 1), i = 0; date <= to && i < 800; date = addDays(date, 1), i += 1) if (isOpen(market, date)) count += 1;
  return count;
}

/** The instant a report is over (its result is out): one hour after the session's report time, else the end of its US day. */
export function reportPassedMs(date, hour, reportClock) {
  const at = reportClock[hour];
  if (!at) return zonedInstant(addDays(date, 1), '00:00', ZONE.US);
  const hhmm = `${String(at[0]).padStart(2, '0')}:${String(at[1]).padStart(2, '0')}`;
  return zonedInstant(date, hhmm, ZONE.US) + 3600000;
}

/**
 * The matrix. `baseDay` is the New York date of the newest artifact clock (the data day). `reportSessions` are the
 * calendar's [date, hour] pairs (bmo/amc) on or after the data day; `reportClock` maps an hour code to [h, m] ET.
 * @returns {{ id: string, label: string, ms: number, group: string }[]} sorted by time, unique by instant
 */
export function buildClockMatrix({ baseDay, registry, reportSessions = [], reportClock = {}, maxReportPoints = 6 }) {
  const isOpen = openDayOracle(registry);
  const nextOpen = (market, from) => { for (let d = from, i = 0; i < 30; d = addDays(d, 1), i += 1) if (isOpen(market, d)) return d; return null; };
  const points = [];
  const add = (id, label, ms, group) => { if (Number.isFinite(ms)) points.push({ id, label, ms, group }); };
  const usDay = nextOpen('US', baseDay);
  if (usDay) {
    add('us-pre', `US pre-market ${usDay} 07:00 ET`, zonedInstant(usDay, '07:00', ZONE.US), 'us-session');
    add('us-regular', `US regular ${usDay} 11:00 ET`, zonedInstant(usDay, '11:00', ZONE.US), 'us-session');
    add('us-after', `US after-hours ${usDay} 17:30 ET`, zonedInstant(usDay, '17:30', ZONE.US), 'us-session');
    add('us-evening', `US post-20:00 ${usDay} 21:00 ET`, zonedInstant(usDay, '21:00', ZONE.US), 'us-session');
    add('us-overnight', `US pre-04:00 ${addDays(usDay, 1)} 02:00 ET`, zonedInstant(addDays(usDay, 1), '02:00', ZONE.US), 'us-session');
  }
  // The KR day after the US data day's close: its morning is the "US closed, KR not yet" state.
  const krDay = nextOpen('KR', addDays(baseDay, 1));
  if (krDay) {
    add('kr-pre', `KR pre-open ${krDay} 08:00 KST`, zonedInstant(krDay, '08:00', ZONE.KR), 'kr-session');
    add('kr-regular', `KR regular ${krDay} 11:00 KST`, zonedInstant(krDay, '11:00', ZONE.KR), 'kr-session');
    add('kr-post', `KR post-close ${krDay} 16:30 KST`, zonedInstant(krDay, '16:30', ZONE.KR), 'kr-session');
  }
  const seen = new Set();
  for (const [date, hour] of [...reportSessions].sort((a, b) => `${a[0]}${a[1]}`.localeCompare(`${b[0]}${b[1]}`))) {
    if (seen.size >= maxReportPoints || !reportClock[hour] || date < baseDay || seen.has(`${date}|${hour}`)) continue;
    seen.add(`${date}|${hour}`);
    add(`report-${date}-${hour}`, `hour after ${hour} reports ${date}`, reportPassedMs(date, hour, reportClock), 'report');
  }
  for (let d = addDays(baseDay, 1), i = 0; i < 7; d = addDays(d, 1), i += 1) {
    if (weekday(d) === 6) add('saturday', `Saturday ${d} 12:00 ET`, zonedInstant(d, '12:00', ZONE.US), 'weekend');
    if (weekday(d) === 0) add('sunday', `Sunday ${d} 12:00 ET`, zonedInstant(d, '12:00', ZONE.US), 'weekend');
  }
  const holidays = (market, years) => Object.values(years || {}).flatMap((year) => year.holidays || []).filter((date) => date > baseDay && weekday(date) % 6 !== 0).sort();
  const usHoliday = holidays('US', registry.NYSE)[0];
  // A KRX holiday that is not also a NYSE one when the table has one (the KR-only closed state), else the first.
  const krHolidays = holidays('KR', registry.KRX);
  const krHoliday = krHolidays.find((date) => !holidays('US', registry.NYSE).includes(date)) || krHolidays[0];
  if (usHoliday) add('us-holiday', `NYSE holiday ${usHoliday} 12:00 ET`, zonedInstant(usHoliday, '12:00', ZONE.US), 'holiday');
  if (krHoliday) add('kr-holiday', `KRX holiday ${krHoliday} 12:00 KST`, zonedInstant(krHoliday, '12:00', ZONE.KR), 'holiday');
  // First US trading day of the next month, quarter and year (one point when they coincide, named by all three).
  const turns = new Map();
  const [y, m] = baseDay.split('-').map(Number);
  const firstOf = (year, month) => nextOpen('US', `${year}-${String(month).padStart(2, '0')}-01`);
  const month = firstOf(m === 12 ? y + 1 : y, m === 12 ? 1 : m + 1);
  const qMonth = Math.floor((m - 1) / 3) * 3 + 4;
  const quarter = firstOf(qMonth > 12 ? y + 1 : y, qMonth > 12 ? 1 : qMonth);
  const year = firstOf(y + 1, 1);
  for (const [name, date] of [['month', month], ['quarter', quarter], ['year', year]]) if (date) turns.set(date, [...(turns.get(date) || []), name]);
  for (const [date, names] of turns) add(`turn-${names.join('-')}`, `first trading day of ${names.join('/')} ${date} 10:00 ET`, zonedInstant(date, '10:00', ZONE.US), 'calendar-turn');
  // The two US DST switches after the data day (second Sunday of March, first Sunday of November): the Monday after, 09:00 ET.
  const sundays = (yy, mm) => Array.from({ length: 14 }, (_, i) => `${yy}-${String(mm).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`).filter((date) => weekday(date) === 0);
  const dst = [[y, 3, 1], [y, 11, 0], [y + 1, 3, 1], [y + 1, 11, 0]].map(([yy, mm, nth]) => sundays(yy, mm)[nth]).filter((date) => date > baseDay).slice(0, 2);
  for (const date of dst) add(`dst-${date}`, `Monday after US DST switch ${date}, 09:00 ET`, zonedInstant(addDays(date, 1), '09:00', ZONE.US), 'dst');
  const unique = new Map();
  // Two states at one instant (21:00 ET is 11:00 KST in winter) are one point named by both.
  for (const point of points) {
    const held = unique.get(point.ms);
    unique.set(point.ms, held ? { ...held, id: `${held.id}+${point.id}`, label: `${held.label} = ${point.label}` } : point);
  }
  return [...unique.values()].sort((a, b) => a.ms - b.ms);
}
