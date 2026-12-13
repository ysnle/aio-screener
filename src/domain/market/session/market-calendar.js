// Pure exchange calendar (NYSE / KRX): registered annual holiday and half-day tables, session resolution, the latest
// completed session and holiday-aware session counting. It imports nothing and has no DOM, network or storage, so the
// domain layer (briefing, signal, themes, market) and the AI layer can both build on it; src/ai/time/market-session.js
// re-exports these names for the AI evidence code and the scripts that already import them from there (P1533).
export const MARKET_TIME_VERSION = 'market-time-evidence.v1';

// R447/P1045/P1302, QA-MARKET-CALENDAR/QA-DATA-46: only registered year
// calendars can establish a regular session; unknown years fail closed.
// NYSE source (2026-2028 holiday and early-close calendar; 2028 rows checked 2026-12-10, same dates on nyse.com):
// https://ir.theice.com/press/news-details/2025/NYSE-Group-Announces-2026-2027-and-2028-Holiday-and-Early-Closings-Calendar/
// KRX source (official holiday query; verified 2026 and 2027 weekday closures; 2028 not confirmed as of 2026-12-10):
// https://open.krx.co.kr/contents/MKD/01/0110/01100305/MKD01100305.jsp
// Cross-check page for NYSE: https://www.nyse.com/markets/hours-calendars (2026, 2027 and 2028 listed, checked 2026-12-10).
// v58.82: specialSessions moves a whole day's hours ({ open, close }); halfDays only moves the close.
const createRegularCalendar = (year, holidays, halfDays = {}, specialSessions = {}) => Object.freeze({
  year,
  holidays: Object.freeze(holidays),
  halfDays: Object.freeze(halfDays),
  specialSessions: Object.freeze(specialSessions)
});

// 2023 and 2024 (NYSE published calendars): the credit and volatility base rates count sessions back into these years,
// and an unregistered year fell back to weekdays, so Thanksgiving or Good Friday counted as a session.
export const US_REGULAR_CALENDAR_2023 = createRegularCalendar(2023,
  ['2023-01-02', '2023-01-16', '2023-02-20', '2023-04-07', '2023-05-29', '2023-06-19', '2023-07-04', '2023-09-04', '2023-11-23', '2023-12-25'],
  { '2023-07-03': '13:00', '2023-11-24': '13:00' }
);
export const US_REGULAR_CALENDAR_2024 = createRegularCalendar(2024,
  ['2024-01-01', '2024-01-15', '2024-02-19', '2024-03-29', '2024-05-27', '2024-06-19', '2024-07-04', '2024-09-02', '2024-11-28', '2024-12-25'],
  { '2024-07-03': '13:00', '2024-11-29': '13:00', '2024-12-24': '13:00' }
);

// 2025 (NYSE 2025 calendar plus the 1/9 Carter day of mourning; KRX 2025 closures, 1/27 temporary holiday and
// 6/3 presidential election) so a 2025 holiday is not counted as a session; matches the gaps in history.json's closes.
export const US_REGULAR_CALENDAR_2025 = createRegularCalendar(2025,
  ['2025-01-01', '2025-01-09', '2025-01-20', '2025-02-17', '2025-04-18', '2025-05-26', '2025-06-19', '2025-07-04', '2025-09-01', '2025-11-27', '2025-12-25'],
  { '2025-07-03': '13:00', '2025-11-28': '13:00', '2025-12-24': '13:00' }
);

export const US_REGULAR_CALENDAR_2026 = createRegularCalendar(2026,
  ['2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19', '2026-07-03', '2026-09-07', '2026-11-26', '2026-12-25'],
  { '2026-11-27': '13:00', '2026-12-24': '13:00' }
);

export const US_REGULAR_CALENDAR_2027 = createRegularCalendar(2027,
  ['2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24'],
  { '2027-11-26': '13:00' }
);

// 2028: New Year's Day falls on Saturday 2028-01-01 and is not observed (no Friday 2027-12-31 closure); early closes
// 13:00 ET on 7/3 and 11/24 (ICE release footnotes); 12/24 is a Sunday, so no Christmas Eve early close.
export const US_REGULAR_CALENDAR_2028 = createRegularCalendar(2028,
  ['2028-01-17', '2028-02-21', '2028-04-14', '2028-05-29', '2028-06-19', '2028-07-04', '2028-09-04', '2028-11-23', '2028-12-25'],
  { '2028-07-03': '13:00', '2028-11-24': '13:00' }
);

// v58.82: KRX moves the whole session one hour later on the college entrance exam day (2027학년도 수능 2026-11-19,
// 한국교육과정평가원 시행 공고; the same 10:00-16:30 KRX schedule as 2025-11-13) and opens at 10:00 on the year's first
// trading day (개장식). Recheck against the KRX notice each year; an unlisted year keeps 09:00-15:30.
export const KRX_REGULAR_CALENDAR_2025 = createRegularCalendar(2025,
  ['2025-01-01', '2025-01-27', '2025-01-28', '2025-01-29', '2025-01-30', '2025-03-03', '2025-05-01', '2025-05-05', '2025-05-06', '2025-06-03', '2025-06-06', '2025-08-15', '2025-10-03', '2025-10-06', '2025-10-07', '2025-10-08', '2025-10-09', '2025-12-25', '2025-12-31'],
  {}, { '2025-01-02': { open: '10:00', close: '15:30' }, '2025-11-13': { open: '10:00', close: '16:30' } }
);

export const KRX_REGULAR_CALENDAR_2026 = createRegularCalendar(2026,
  ['2026-01-01', '2026-02-16', '2026-02-17', '2026-02-18', '2026-03-02', '2026-05-01', '2026-05-05', '2026-05-25', '2026-06-03', '2026-07-17', '2026-08-17', '2026-09-24', '2026-09-25', '2026-10-05', '2026-10-09', '2026-12-25', '2026-12-31'],
  {}, { '2026-11-19': { open: '10:00', close: '16:30' } }
);

export const KRX_REGULAR_CALENDAR_2027 = createRegularCalendar(2027,
  ['2027-01-01', '2027-02-08', '2027-02-09', '2027-03-01', '2027-05-03', '2027-05-05', '2027-05-13', '2027-07-19', '2027-08-16', '2027-09-14', '2027-09-15', '2027-09-16', '2027-10-04', '2027-10-11', '2027-12-27', '2027-12-31'],
  {}, { '2027-01-04': { open: '10:00', close: '15:30' } }
);

// P1735: the one holiday table. The briefing schedule (src/domain/briefing/schedule.js) derives its holiday rows from
// MARKET_CALENDAR_REGISTRY plus these display names; the classic shell reads it through src/app/market-session-globals.js.
// A registered date without a name is shown without one, never with a guessed name.
export const MARKET_HOLIDAY_NAMES = Object.freeze({
  KRX: Object.freeze({
    '2026-01-01': '신정', '2026-02-16': '설 연휴', '2026-02-17': '설 연휴', '2026-02-18': '설 연휴', '2026-03-02': '삼일절 대체휴일',
    '2026-05-01': '근로자의 날', '2026-05-05': '어린이날', '2026-05-25': '부처님오신날 대체휴일', '2026-06-03': '지방선거',
    '2026-07-17': '제헌절', '2026-08-17': '광복절 대체휴일', '2026-09-24': '추석 연휴', '2026-09-25': '추석 연휴',
    '2026-10-05': '개천절 대체휴일', '2026-10-09': '한글날', '2026-12-25': '성탄절', '2026-12-31': '연말 휴장',
    '2027-01-01': '신정', '2027-02-08': '설 연휴', '2027-02-09': '설 대체휴일', '2027-03-01': '삼일절', '2027-05-05': '어린이날',
    '2027-05-13': '부처님오신날', '2027-07-19': '제헌절 대체휴일', '2027-08-16': '광복절 대체휴일', '2027-09-14': '추석 연휴',
    '2027-09-15': '추석 연휴', '2027-09-16': '추석 연휴', '2027-10-04': '개천절 대체휴일', '2027-10-11': '한글날 대체휴일',
    '2027-12-27': '성탄절 대체휴일', '2027-12-31': '연말 휴장'
  }),
  NYSE: Object.freeze({
    '2026-01-01': '신정', '2026-01-19': '마틴 루서 킹 데이', '2026-02-16': '대통령의 날', '2026-04-03': '성금요일',
    '2026-05-25': '메모리얼 데이', '2026-06-19': '준틴스', '2026-07-03': '독립기념일 대체휴일', '2026-09-07': '노동절',
    '2026-11-26': '추수감사절', '2026-12-25': '성탄절',
    '2027-01-01': '신정', '2027-01-18': '마틴 루서 킹 데이', '2027-02-15': '대통령의 날', '2027-03-26': '성금요일',
    '2027-05-31': '메모리얼 데이', '2027-06-18': '준틴스 대체휴일', '2027-07-05': '독립기념일 대체휴일', '2027-09-06': '노동절',
    '2027-11-25': '추수감사절', '2027-12-24': '성탄절 대체휴일',
    '2028-01-17': '마틴 루서 킹 데이', '2028-02-21': '대통령의 날', '2028-04-14': '성금요일', '2028-05-29': '메모리얼 데이',
    '2028-06-19': '준틴스', '2028-07-04': '독립기념일', '2028-09-04': '노동절', '2028-11-23': '추수감사절', '2028-12-25': '성탄절'
  })
});

export const MARKET_CALENDAR_REGISTRY = Object.freeze({
  NYSE: Object.freeze({
    2023: US_REGULAR_CALENDAR_2023,
    2024: US_REGULAR_CALENDAR_2024,
    2025: US_REGULAR_CALENDAR_2025,
    2026: US_REGULAR_CALENDAR_2026,
    2027: US_REGULAR_CALENDAR_2027,
    2028: US_REGULAR_CALENDAR_2028
  }),
  KRX: Object.freeze({
    2025: KRX_REGULAR_CALENDAR_2025,
    2026: KRX_REGULAR_CALENDAR_2026,
    2027: KRX_REGULAR_CALENDAR_2027
  })
});

// New York wall-clock date and minute-of-day for an instant (DST aware).
// P1755: formatters are built once per time zone; constructing them per call dominated boot self-time.
const NY_PARTS_FORMATTER = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const ZONE_DATE_FORMATTERS = new Map();
function zoneDateFormatter(timeZone) {
  let formatter = ZONE_DATE_FORMATTERS.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' });
    if (ZONE_DATE_FORMATTERS.size >= 64) ZONE_DATE_FORMATTERS.clear();
    ZONE_DATE_FORMATTERS.set(timeZone, formatter);
  }
  return formatter;
}
export function nyParts(ms) {
  const p = Object.fromEntries(NY_PARTS_FORMATTER.formatToParts(new Date(ms)).map((part) => [part.type, part.value]));
  return { date: `${p.year}-${p.month}-${p.day}`, minute: Number(p.hour) * 60 + Number(p.minute) };
}

// v58.74 (owner review 10/24): on Saturday the strip read '지금 시세 (실시간·지연)' over Friday's futures and FX. US futures,
// FX and the 10-year stop from 17:00 ET Friday to the 18:00 ET Sunday reopen; the heading says so (BTC still trades).
const NY_WEEK = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export function usWeekendClosed(nowMs = Date.now()) {
  const parts = Object.fromEntries(NY_WEEK.formatToParts(new Date(nowMs)).map((part) => [part.type, part.value]));
  const minute = Number(parts.hour) * 60 + Number(parts.minute);
  return parts.weekday === 'Sat' || (parts.weekday === 'Fri' && minute >= 17 * 60) || (parts.weekday === 'Sun' && minute < 18 * 60);
}

// One list each (an index missing here, e.g. ^NDX/^SOX/RSP, would read its settled close as a continuous quote for 2 h).
// Close at the bell, no extended prints. Cboe SKEW, VIX9D and ICE MOVE settle 15-70 minutes after the bell (history.json
// 11/27-12/03: 21:15Z, 21:17Z, 22:00Z) and print nothing off session; outside this list they read as a 2-hour-late quote.
export const US_CASH_INDEX = /^\^(GSPC|IXIC|NDX|DJI|RUT|SOX|SKEW|VIX9D|MOVE)$/;
export const US_SESSION_FUND = /^(SOXX|SMH|RSP|TLT|XLP|XLU|XLV)$/; // history's US funds, NYSE session
export const US_EXTENDED_INDEX = /^\^(VIX|VIX3M|TNX|IRX)$/; // regular close plus off-session prints

export function isLatestUsRegularClose({ instrumentId, observedAt, now = Date.now() } = {}) {
  const id = String(instrumentId || '');
  if (!US_CASH_INDEX.test(id) && !US_EXTENDED_INDEX.test(id)) return false;
  const observedMs = Date.parse(observedAt || '');
  const nowMs = Number(now);
  if (!Number.isFinite(observedMs) || !Number.isFinite(nowMs) || observedMs > nowMs) return false;
  // A previous close cannot certify current evidence once regular trading resumes.
  const last = latestCompletedUsSession(nowMs, { requirePrevious: false });
  const observed = nyParts(observedMs);
  if (!last || last.inSession || observed.date !== last.date) return false;
  // Yahoo Treasury index observations end around 14:59 ET. Accept only a
  // bounded closing observation window, never a stale morning tick.
  const closeMinute = nyParts(last.closeMs).minute;
  return observed.minute >= (/^\^(TNX|IRX)$/.test(instrumentId) ? Math.min(895, closeMinute - 5) : closeMinute - 5);
}

// P1328: the most recent COMPLETED US regular session (date + exact close instant) and the date of
// the session before it. While a session is in progress its close has not
// happened yet, so the "latest completed" session is the previous one. Unknown years fail
// closed (null).
export function latestCompletedUsSession(now = Date.now(), { requirePrevious = true } = {}) {
  const nowMs = Number(now);
  if (!Number.isFinite(nowMs)) return null;
  const minuteOf = (hhmm) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));
  const closeInstant = (date, hhmm) => {
    // New York wall time → UTC instant (DST aware): start from UTC-5 and correct once.
    let guess = Date.parse(`${date}T${hhmm}:00Z`) + 5 * 3600000;
    const seen = nyParts(guess);
    const drift = (seen.date === date ? seen.minute : seen.minute + (seen.date > date ? 1440 : -1440)) - minuteOf(hhmm);
    guess -= drift * 60000;
    return guess;
  };
  const previousOpen = (date) => {
    let cursor = date;
    for (let i = 0; i < 10; i += 1) {
      cursor = new Date(Date.parse(`${cursor}T12:00:00Z`) - 86400000).toISOString().slice(0, 10);
      const session = resolveMarketCalendarSession({ market: 'US', date: cursor });
      if (session.status === 'unknown') return null;
      if (session.status === 'open') return session;
    }
    return null;
  };
  const current = nyParts(nowMs);
  const today = resolveMarketCalendarSession({ market: 'US', date: current.date });
  if (today.status === 'unknown') return null;
  const last = today.status === 'open' && current.minute >= minuteOf(today.close) ? today : previousOpen(current.date);
  if (!last) return null;
  const before = previousOpen(last.date);
  if (!before && requirePrevious) return null;
  return Object.freeze({
    date: last.date,
    closeMs: closeInstant(last.date, last.close),
    previousDate: before?.date ?? null,
    inSession: today.status === 'open' && current.minute >= minuteOf(today.open) && current.minute < minuteOf(today.close)
  });
}

export const MARKET_CALENDAR_ADAPTERS = Object.freeze({
  NYSE: Object.freeze({ market: 'US', timezone: 'America/New_York', regularOpen: '09:30', regularClose: '16:00', dstAware: true }),
  KRX: Object.freeze({ market: 'KR', timezone: 'Asia/Seoul', regularOpen: '09:00', regularClose: '15:30', dstAware: false }),
});

// P1349: Korean observations use the latest completed KRX session independently
// of the US basis. Unknown calendars and pre-close observations cannot certify it.
const KR_EOD_CONFIRM_GRACE_MS = 30 * 60 * 1000;
export function latestCompletedKrSession(now = Date.now()) {
  const nowMs = Number(now);
  if (!Number.isFinite(nowMs)) return null;
  let date = dateInTimezone(nowMs, 'Asia/Seoul');
  for (let i = 0; i < 12 && date; i += 1) {
    const session = resolveMarketCalendarSession({ market: 'KR', date });
    if (session.status === 'unknown') return null;
    const closeMs = session.status === 'open' ? Date.parse(`${date}T${session.close}:00+09:00`) : null;
    // P1533: the 15:30 close is final only after the 30-minute closing-auction and publication grace (15:30-16:00 is unconfirmed).
    if (closeMs != null && closeMs <= nowMs) return Object.freeze({ date, closeMs, eodConfirmed: nowMs >= closeMs + KR_EOD_CONFIRM_GRACE_MS });
    date = new Date(Date.parse(`${date}T12:00:00Z`) - 86400000).toISOString().slice(0, 10);
  }
  return null;
}

const isKrMarket = (market) => ['KR', 'KRX'].includes(String(market).toUpperCase());

/**
 * The latest completed session of a market — KRX for 'KR'/'KRX', else NYSE without requiring the session
 * before it. Eight readers wrote this branch themselves (`market === 'KR' ? latestCompletedKrSession(now) :
 * latestCompletedUsSession(now, { requirePrevious: false })`).
 */
export function latestCompletedSession(market, now = Date.now()) {
  return isKrMarket(market) ? latestCompletedKrSession(now) : latestCompletedUsSession(now, { requirePrevious: false });
}

// v57.91 (performance audit): the Date round trip here was 0.8s of a phone home render; a calendar check on the digits
// accepts and rejects the same strings (month 01-12, a day that exists in that month, leap years included).
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export function dateOnly(value) {
  const text = String(value || '').slice(0, 10);
  // The calendar imports nothing (P1533), so it keeps its own format check (shared-primitive ratchet exception).
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const year = +text.slice(0, 4), month = +text.slice(5, 7), day = +text.slice(8, 10);
  if (month < 1 || month > 12 || day < 1) return null;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  return day <= (month === 2 && leap ? 29 : MONTH_DAYS[month - 1]) ? text : null;
}

export function dateInTimezone(ms, timezone) {
  try {
    const parts = Object.fromEntries(zoneDateFormatter(timezone).formatToParts(new Date(ms)).map((part) => [part.type, part.value]));
    return `${parts.year}-${parts.month}-${parts.day}`;
  } catch (_) {
    return null;
  }
}

export function resolveMarketCalendarSession({ market = 'US', date, calendar = null } = {}) {
  const marketKey = String(market).toUpperCase();
  const calendarKey = marketKey === 'KR' || marketKey === 'KRX' ? 'KRX' : 'NYSE';
  const adapter = MARKET_CALENDAR_ADAPTERS[calendarKey];
  const day = dateOnly(date);
  const calendarForDate = day ? MARKET_CALENDAR_REGISTRY[calendarKey][day.slice(0, 4)] : null;
  const unknown = (reason = 'calendar-unavailable') => ({ schemaVersion: MARKET_TIME_VERSION, market: adapter.market, date: day, status: 'unknown', reason, timezone: adapter.timezone, dstAware: adapter.dstAware });
  if (!day || !calendarForDate) return unknown();
  if (String(calendarForDate.year) !== day.slice(0, 4)) return unknown('calendar-year-mismatch');
  if (calendar && (calendar !== calendarForDate || String(calendar.year) !== day.slice(0, 4))) return unknown('calendar-year-mismatch');
  const schedule = calendar || calendarForDate;
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
  if (weekday === 0 || weekday === 6) return { schemaVersion: MARKET_TIME_VERSION, market: adapter.market, date: day, status: 'closed', reason: 'weekend', timezone: adapter.timezone, dstAware: adapter.dstAware };
  if (schedule.holidays.includes(day)) return { schemaVersion: MARKET_TIME_VERSION, market: adapter.market, date: day, status: 'closed', reason: 'holiday', timezone: adapter.timezone, dstAware: adapter.dstAware };
  const special = schedule.specialSessions?.[day] || null;
  const close = special?.close || schedule.halfDays[day] || adapter.regularClose;
  return { schemaVersion: MARKET_TIME_VERSION, market: adapter.market, date: day, status: 'open', session: 'regular', open: special?.open || adapter.regularOpen, close, halfDay: close < adapter.regularClose, ...(special ? { specialSession: true } : {}), timezone: adapter.timezone, dstAware: adapter.dstAware };
}

export function currentCalendarContext(market, now) {
  const marketKey = String(market).toUpperCase();
  const calendarKey = ['KR', 'KRX'].includes(marketKey) ? 'KRX' : ['US', 'NYSE'].includes(marketKey) ? 'NYSE' : null;
  const adapter = calendarKey ? MARKET_CALENDAR_ADAPTERS[calendarKey] : null;
  const nowMs = new Date(now).getTime();
  if (!adapter || !Number.isFinite(nowMs)) return null;
  const date = dateInTimezone(nowMs, adapter.timezone);
  const session = resolveMarketCalendarSession({ market: calendarKey === 'KRX' ? 'KR' : 'US', date });
  return { calendarKey, date, nowMs, session };
}


// P1533: sessions after `fromDate` up to and including `toDate` (or strictly before it with includeEnd:false) on which the
// exchange is open, from the registered calendars. A date in an unregistered year is a weekday when unknownYear is
// 'weekday' (a lag count must never read stale data as aligned) and not a session when it is 'closed' (a gap report must
// not claim a missing session it cannot verify). maxDays bounds the walk.
// P1755: the registered calendars are static, so a (range, market, options) walk is memoised; callers get a copy.
const OPEN_SESSION_MEMO = new Map();
export function openSessionDatesBetween(fromDate, toDate, { market = 'US', includeEnd = true, unknownYear = 'weekday', maxDays = 800 } = {}) {
  const marketKey = String(market).toUpperCase();
  const calendarKey = marketKey === 'KR' || marketKey === 'KRX' ? 'KRX' : 'NYSE';
  const memoKey = `${calendarKey}|${String(fromDate || '')}|${String(toDate || '')}|${includeEnd ? 1 : 0}|${String(unknownYear)}|${String(maxDays)}`;
  const memo = OPEN_SESSION_MEMO.get(memoKey);
  if (memo) return memo.slice();
  const from = dateOnly(fromDate);
  const to = dateOnly(toDate);
  if (!from || !to || to <= from) return [];
  const out = [];
  const end = Date.parse(`${to}T12:00:00Z`);
  let cursor = Date.parse(`${from}T12:00:00Z`);
  for (let i = 0; i < maxDays; i += 1) {
    cursor += 86400000;
    if (includeEnd ? cursor > end : cursor >= end) break;
    const date = new Date(cursor).toISOString().slice(0, 10);
    const weekday = new Date(cursor).getUTCDay();
    if (weekday === 0 || weekday === 6) continue;
    const registered = MARKET_CALENDAR_REGISTRY[calendarKey][date.slice(0, 4)];
    if (!registered) {
      if (unknownYear === 'weekday') out.push(date);
      continue;
    }
    if (!registered.holidays.includes(date)) out.push(date);
  }
  if (OPEN_SESSION_MEMO.size >= 5000) OPEN_SESSION_MEMO.clear();
  OPEN_SESSION_MEMO.set(memoKey, out.slice());
  return out;
}

// The first business day on or after `date` (a filing deadline that falls on a weekend or holiday rolls forward, SEC
// Exchange Act Rule 0-3). A year the calendar does not register rolls over weekends only (unknownYear 'weekday'), so a
// missing table never stalls the walk; null for a bad date.
export function nextOpenSessionOnOrAfter(date, { market = 'US' } = {}) {
  const start = dateOnly(date);
  if (!start) return null;
  let cursor = Date.parse(`${start}T12:00:00Z`);
  for (let i = 0; i < 14; i += 1, cursor += 86400000) {
    const day = new Date(cursor).toISOString().slice(0, 10);
    const session = resolveMarketCalendarSession({ market, date: day });
    const weekday = new Date(cursor).getUTCDay();
    if (session.status === 'open' || (session.status === 'unknown' && weekday !== 0 && weekday !== 6)) return day;
  }
  return null;
}

// v57.91 (performance audit): sessionPointBack asks this for every earlier point of a series, so the walk above ran
// thousands of times per render (5s of a phone home render; the 5,000-entry memo kept clearing). The count is now a
// difference of session ordinals — open days up to a date, tallied once per year — over the same span the walk covers
// (after fromDate through toDate, at most maxDays = 800 calendar days), with the same rule for unregistered years.
const DAY_MS = 86400000;
const ORDINAL_YEARS = { NYSE: new Map(), KRX: new Map() };
function ordinalYear(calendarKey, year) {
  const cache = ORDINAL_YEARS[calendarKey];
  let table = cache.get(year);
  if (table) return table;
  const start = Date.UTC(year, 0, 1, 12);
  const days = Math.round((Date.UTC(year + 1, 0, 1, 12) - start) / DAY_MS);
  const registered = MARKET_CALENDAR_REGISTRY[calendarKey][String(year)];
  const holidays = registered ? new Set(registered.holidays) : null;
  const cumulative = new Int32Array(days);
  let running = 0;
  for (let index = 0; index < days; index += 1) {
    const ms = start + index * DAY_MS;
    const weekday = new Date(ms).getUTCDay();
    if (weekday !== 0 && weekday !== 6 && !(holidays && holidays.has(new Date(ms).toISOString().slice(0, 10)))) running += 1;
    cumulative[index] = running;
  }
  table = { start, cumulative, total: running };
  cache.set(year, table);
  return table;
}
const ORDINAL_BASE = { NYSE: new Map(), KRX: new Map() };
function yearBase(calendarKey, year) {
  // Open days in the years before `year`, counted from 1970.
  const cache = ORDINAL_BASE[calendarKey];
  if (cache.has(year)) return cache.get(year);
  let y = year;
  while (y > 1970 && !cache.has(y)) y -= 1;
  let base = y <= 1970 ? 0 : cache.get(y);
  if (y <= 1970) { y = 1970; cache.set(1970, 0); }
  for (; y < year; y += 1) { base += ordinalYear(calendarKey, y).total; cache.set(y + 1, base); }
  return base;
}
function sessionOrdinal(calendarKey, ms) {
  const year = new Date(ms).getUTCFullYear();
  const table = ordinalYear(calendarKey, year);
  return yearBase(calendarKey, year) + table.cumulative[Math.round((ms - table.start) / DAY_MS)];
}
// The same few hundred date strings arrive millions of times, so each string's day (ms) and ordinal is kept once.
const DATE_POINTS = { NYSE: new Map(), KRX: new Map() };
function datePoint(calendarKey, value) {
  const cache = DATE_POINTS[calendarKey];
  let point = cache.get(value);
  if (point !== undefined) return point;
  const day = dateOnly(value);
  const ms = day ? Date.parse(`${day}T12:00:00Z`) : NaN;
  const year = Number.isFinite(ms) ? new Date(ms).getUTCFullYear() : NaN;
  point = day ? { day, ms, ordinal: year >= 1970 && year <= 2200 ? sessionOrdinal(calendarKey, ms) : null } : null;
  if (cache.size >= 20000) cache.clear();
  cache.set(value, point);
  return point;
}
/** The first of the `sessions` open sessions that end on `date` (inclusive): the first session a return over that many
 * sessions holds (ret1m's 21 → 12/4's month starts 11/5). null for a bad date. */
export function firstOfSessionsEndingAt(date, sessions, market = 'US') {
  const end = dateOnly(date);
  if (!end || !(sessions >= 1)) return null;
  const from = new Date(Date.parse(`${end}T12:00:00Z`) - Math.ceil(sessions * 1.6 + 14) * DAY_MS).toISOString().slice(0, 10);
  const open = openSessionDatesBetween(from, end, { market, includeEnd: true, unknownYear: 'weekday' });
  return open.length >= sessions ? open[open.length - sessions] : null;
}
export function countOpenSessionsBetween(fromDate, toDate, market = 'US') {
  const marketKey = String(market).toUpperCase();
  const calendarKey = marketKey === 'KR' || marketKey === 'KRX' ? 'KRX' : 'NYSE';
  const from = datePoint(calendarKey, typeof fromDate === 'string' ? fromDate : String(fromDate || ''));
  const to = datePoint(calendarKey, typeof toDate === 'string' ? toDate : String(toDate || ''));
  if (!from || !to || to.day <= from.day) return 0;
  if (from.ordinal == null || to.ordinal == null) {
    return openSessionDatesBetween(fromDate, toDate, { market, includeEnd: true, unknownYear: 'weekday' }).length;
  }
  const capMs = from.ms + 800 * DAY_MS;
  if (to.ms <= capMs) return to.ordinal - from.ordinal;
  if (new Date(capMs).getUTCFullYear() > 2200) return openSessionDatesBetween(fromDate, toDate, { market, includeEnd: true, unknownYear: 'weekday' }).length;
  return sessionOrdinal(calendarKey, capMs) - from.ordinal;
}

// v59.47: an observation's session against the latest completed one (lag 0 = latest; in progress = 0), replacing the
// 4-day age. null for an unknown calendar year (callers fall back to their day budget).
// v59.52: invalid future evidence is distinct from an unknown calendar; it must never use that fallback.
export function observationSessionState({ market = 'US', sessionDate = null, observedAt = null, now = Date.now(), latest = null } = {}) {
  const nowMs = Number(now);
  if (!Number.isFinite(nowMs)) return null;
  const observedMs = observedAt == null || observedAt === '' ? NaN : Date.parse(observedAt);
  if (Number.isFinite(observedMs) && observedMs > nowMs) return { status: 'invalid', reason: 'future-observation' };
  const kr = isKrMarket(market);
  const timezone = kr ? 'Asia/Seoul' : 'America/New_York';
  const own = dateOnly(sessionDate) || (Number.isFinite(observedMs) ? dateInTimezone(observedMs, timezone) : null);
  if (own && own > dateInTimezone(nowMs, timezone)) return { status: 'invalid', reason: 'future-session' };
  const last = latest || latestCompletedSession(market, nowMs);
  if (!own || !last?.date) return null;
  const lag = own >= last.date ? 0 : countOpenSessionsBetween(own, last.date, kr ? 'KR' : 'US');
  const closeMs = Number.isFinite(last.closeMs) ? last.closeMs : null;
  return { lag, latestDate: last.date, latestCloseMs: closeMs, sinceLatestCloseMs: closeMs == null ? null : nowMs - closeMs };
}

// The one session-lag rule (ADR-0003 S3). The screener factor check (isSessionCurrent) and the artifact freshness
// grade (src/data/contracts/artifact-freshness.js sessionLagState) each held a copy of "lag 0, or one behind while that
// close is under 12 hours old"; the ledger copy also kept its own 12-hour constant. Both read this grade now:
//   current  lag 0, or up to maxLag behind while the latest close is under graceMs old (its producer has not landed)
//   late     up to maxLag behind after that grace
//   stale    more than maxLag behind
//   invalid  future evidence (observationSessionState status 'invalid')
// null when the calendar year is unknown (callers fall back to their day budget).
export function sessionLagGrade(state, { maxLag = 1, graceMs = 12 * 3600000 } = {}) {
  if (!state) return null;
  if (state.status === 'invalid') return 'invalid';
  if (state.lag === 0) return 'current';
  if (state.lag > maxLag) return 'stale';
  return state.sinceLatestCloseMs != null && state.sinceLatestCloseMs <= graceMs ? 'current' : 'late';
}

// Current = sessionLagGrade 'current'; false for invalid evidence; null for an unknown calendar.
export function isSessionCurrent(args = {}, policy = {}) {
  const grade = sessionLagGrade(observationSessionState(args), policy);
  return grade == null ? null : grade === 'current';
}
