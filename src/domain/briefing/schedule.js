import { MARKET_CALENDAR_REGISTRY, MARKET_HOLIDAY_NAMES } from '../market/session/market-calendar.js';
import { SCHEDULED_EVENTS, activeScheduledEvents, eventCaution, dayOnlyOf } from './scheduled-events.js';
import { isIsoDay } from '../shared/session-date.js';
import { EARNINGS_FILTER_CLOCK, earningsFilterMs, etWallClockToMs, reportedNumber } from './et-clock.js';
import { earningsMoment } from '../fundamental/earnings-moment.js';

// The briefing opens with what is coming. Official release dates come from
// AIO_MACRO_CALENDAR (advanced by AIO_MACRO_OFFICIAL_SCHEDULES); release clock times are the
// agencies' standing times (BLS/BEA/Census 08:30 ET, ISM 10:00 ET, FOMC statement 14:00 ET).
// No consensus figure is shown — none is collected, and an invented one would be worse than none.
// A passed clock time is not a received result. status is
// 'received' only when the result itself is in hand (an EPS actual); otherwise 'time-passed'.

// T04 (expert review 2026-10-13): "직전 +${nfp}천 명" printed "+-15천 명" for a job loss. Payrolls arrive in thousands and are
// shown signed in 만 명 (29 -> +2.9만 명, -15 -> -1.5만 명).
export function formatPayrollChange(thousands) {
  const value = thousands == null || thousands === '' ? NaN : Number(thousands);
  if (!Number.isFinite(value)) return null;
  if (value === 0) return '0명';
  return `${value > 0 ? '+' : value < 0 ? '-' : ''}${Number((Math.abs(value) / 10).toFixed(1)).toLocaleString('en-US')}만 명`;
}

// '직전' names the month of the print it shows: a held September CPI read as the latest release beside the next date.
const printMonth = (snap, key) => { const month = Number(String(snap?._fieldTs?.[`macro_${key}`] || '').slice(5, 7)); return month ? `(${month}월분)` : ''; };
export const RELEASE_NAMES = Object.freeze({ 'us-nfp': '고용보고서', 'us-ppi': '생산자물가(PPI)', 'us-cpi': '소비자물가(CPI)', 'us-pce': 'PCE 물가', 'us-retail': '소매판매' });
const RELEASE_PROFILES = Object.freeze({
  'us-nfp': { label: '미국 고용보고서 (비농업 고용·실업률)', et: [8, 30], why: '고용이 강하면 금리를 높게 둘 근거가 커져 금리·달러 상승 요인', last: (snap) => formatPayrollChange(snap.nfp) != null && snap.unemployment != null ? `직전 ${formatPayrollChange(snap.nfp)}, 실업률 ${snap.unemployment}%` : null },
  'us-ppi': { label: '미국 생산자물가 (PPI)', et: [8, 30], why: '생산자가 받는 가격의 변화로 물가 압력을 가늠합니다.', last: () => null },
  'us-cpi': { label: '미국 소비자물가 (CPI)', et: [8, 30], why: '예상보다 높으면 금리 상승·성장주 부담', last: (snap) => snap.cpi != null ? `직전 ${snap.cpi}%${printMonth(snap, 'cpi')}, 근원 ${snap.coreCpi ?? '—'}%${printMonth(snap, 'coreCpi')}` : null },
  'us-pce': { label: '미국 PCE 물가', et: [8, 30], why: '연준이 가장 중시하는 물가 지표', last: (snap) => snap.pce != null ? `직전 ${snap.pce}%${printMonth(snap, 'pce')}, 근원 ${snap.corePce ?? '—'}%${printMonth(snap, 'corePce')}` : null },
  'us-ism-mfg': { label: 'ISM 제조업 지수', et: [10, 0], why: '50 위면 제조업 확장, 경기 방향 확인', last: (snap) => snap.ismPmi != null ? `직전 ${snap.ismPmi}` : null },
  'us-ism-svc': { label: 'ISM 서비스업 지수', et: [10, 0], why: '미국 경제의 대부분인 서비스 경기 확인', last: (snap) => snap.ismSvc != null ? `직전 ${snap.ismSvc}` : null },
  'us-retail': { label: '미국 소매판매', et: [8, 30], why: '소비 경기 확인', last: (snap) => snap.retailSales != null ? `직전 ${snap.retailSales}%` : null },
  'us-fomc': { label: 'FOMC 금리 결정', et: [14, 0], why: '정책금리와 향후 경로 — 모든 자산 가격의 기준', last: (_snap, extra) => extra.policyRange ? `현재 ${extra.policyRange}` : null },
  'kr-bok': { label: '한국은행 기준금리 결정', kst: [10, 0], why: '원화·한국 금리의 기준', last: () => null }
});

// The New York wall clock, the earnings filter clocks and the collected-number test live in a leaf (et-clock.js) that
// the one earnings wording (earnings-schedule.js) reads too; re-exported here for this module's existing readers.
export { EARNINGS_FILTER_CLOCK, earningsFilterMs, reportedNumber };

/**
 * v59.45 (pipeline review P26-WEEK-01): one row per report. Rows of the same symbol and US date are one event when their
 * sessions agree or one of them is unknown (a later row that fills the hour in, or adds the revenue actual, is the same
 * report); the row with a received result (EPS or revenue) wins, else the one that names the session.
 */
export function dedupeEarningsRows(rows = []) {
  const out = [];
  const received = (row) => reportedNumber(row?.epsActual) != null || reportedNumber(row?.revenueActual) != null;
  const known = (row) => ['bmo', 'dmh', 'amc'].includes(row?.hour);
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row?.symbol || !row?.date) { out.push(row); continue; }
    const at = out.findIndex((prior) => prior?.symbol === row.symbol && prior?.date === row.date && (prior.hour === row.hour || !known(prior) || !known(row)));
    if (at < 0) { out.push(row); continue; }
    const prior = out[at];
    const better = (received(row) && !received(prior)) || (received(row) === received(prior) && known(row) && !known(prior));
    if (better) out[at] = known(row) || !known(prior) ? row : { ...row, hour: prior.hour };
    else if (!known(prior) && known(row)) out[at] = { ...prior, hour: row.hour };
  }
  return out;
}

/** When a scheduled release becomes public (ms), or null for an id without a known release time. Codex audit F07: a
 *  release whose time has passed is not "다음" any more, while one later today still is (date >= today was both). */
export function releaseAtMs(id, date) {
  const profile = RELEASE_PROFILES[id === 'us-fed-rate' ? 'us-fomc' : id];
  if (!profile || !isIsoDay(String(date || ''))) return null;
  return profile.kst
    ? Date.parse(`${date}T${String(profile.kst[0]).padStart(2, '0')}:${String(profile.kst[1]).padStart(2, '0')}:00+09:00`)
    : etWallClockToMs(date, profile.et);
}
export const fomcStatementUrl = (date) => isIsoDay(date)
  ? `https://www.federalreserve.gov/newsevents/pressreleases/monetary${date.replaceAll('-', '')}a.htm`
  : null;
/** The release clock the legacy calendar mirrors (scripts gate the copy). */
export const RELEASE_CLOCKS = Object.freeze(Object.fromEntries(Object.entries(RELEASE_PROFILES).map(([id, p]) => [id, p.kst ? { kst: p.kst } : { et: p.et }])));

function kstParts(ms) {
  const text = new Date(ms).toLocaleString('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false });
  const [date, time] = text.split(', ');
  return { date, time: time.replace(/^24/, '00') };
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

export function formatKstWhen(ms) {
  const { date, time } = kstParts(ms);
  const [, month, day] = date.split('-').map(Number);
  const weekday = WEEKDAYS[new Date(`${date}T12:00:00+09:00`).getUTCDay()];
  return { date, label: `${month}/${day}(${weekday}) ${time}` };
}

/**
 * The one dating of an event on every screen: a timed event in Korean time ("12/10(목) 04:00 KST"), a day-only one by its
 * US day ("12/1(화) 미국 시간, 시각 미정"). `date` is the KST day (timed) or the US day, for grouping by day.
 * 시장 상태 and 오늘 printed the FOMC as "12/9(수)" (its ET date) while 브리핑 printed "12/10(목) 04:00 KST".
 */
export function eventWhen({ atMs = null, dayOnly = null } = {}) {
  if (isIsoDay(dayOnly || '')) {
    const [, month, day] = dayOnly.split('-').map(Number);
    return { date: dayOnly, label: `${month}/${day}(${WEEKDAYS[new Date(`${dayOnly}T12:00:00Z`).getUTCDay()]}) 미국 시간, 시각 미정` };
  }
  if (!Number.isFinite(atMs)) return null;
  const when = formatKstWhen(atMs);
  return { date: when.date, label: `${when.label} KST` };
}

/**
 * v60.86: the face date of a dated ledger item ({ event, date, hour }, market-day.json `upcoming` facts) — the one
 * formatter every "다음 확인" pointer, schedule row and fork sentence uses. A timed release in Korean time
 * ("12/10(목) 04:00 KST" for the 12/9 FOMC), an earnings report on the Korean calendar ("한국 12/10(목) 아침"), anything else
 * by its day with the weekday. "다음 확인: 12/9 FOMC 회의" (US date) stood beside "12/10(목) 04:00 KST" on the same morning.
 */
export function factWhen(fact) {
  const at = releaseAtMs(fact?.event === 'us-fed-rate' ? 'us-fomc' : fact?.event, fact?.date);
  if (Number.isFinite(at)) return `${formatKstWhen(at).label} KST`;
  if (fact?.event === 'earnings') { const moment = earningsMoment({ date: fact.date, hour: fact.hour ?? null }); if (moment?.kstDate) return moment.kstLed.split(' (')[0]; }
  if (!isIsoDay(String(fact?.date || ''))) return '';
  const [, month, day] = fact.date.split('-').map(Number);
  return `${month}/${day}(${WEEKDAYS[new Date(`${fact.date}T12:00:00Z`).getUTCDay()]})`;
}

// The end of a US day: the latest moment an item without a known clock can still be ahead.
const usDayEndMs = (date) => Date.parse(`${date}T23:59:59-05:00`);
/**
 * When a dated ledger item ({ event, date, hour }) stops being ahead: a timed release at its standing clock, an earnings
 * report at the session it lands in (before the open → the 09:30 ET open, after the close → the filter clock), anything
 * else at the end of its US day. A 12/11 08:30 ET CPI stayed "next" until 14:00 KST the next day on the day-end rule.
 */
function factClockMs(fact) {
  const at = releaseAtMs(fact.event === 'us-fed-rate' ? 'us-fomc' : fact.event, fact.date);
  if (Number.isFinite(at)) return at;
  if (fact.event === 'earnings' && fact.hour === 'bmo') return etWallClockToMs(fact.date, [9, 30]);
  if (fact.event === 'earnings' && fact.hour === 'amc') return earningsFilterMs({ date: fact.date, hour: 'amc' });
  return null;
}
export function factReleaseMs(fact) {
  if (!isIsoDay(String(fact?.date || ''))) return NaN;
  return factClockMs(fact) ?? usDayEndMs(fact.date);
}
// Background rows (rank 'context': small index members) are listed, never the one item a head points to.
const NEXT_RANKS = Object.freeze(['lead', 'major', 'minor']);
const rankOrder = (fact) => { const at = NEXT_RANKS.indexOf(fact?.rank); return at < 0 ? NEXT_RANKS.length : at; };
/**
 * The one "다음 확인" item of every head link and schedule block (오늘's head, 브리핑's head link, 뉴스, the schedule's
 * first line): the earliest of the ledger's upcoming items after the session `asOf` whose release is still ahead at
 * `nowMs`. Two on one US day go in release order when both have a clock; when one has none (a hearing of no announced
 * hour), the higher rank first. Ranked items (lead/major/minor) first; background rows only when nothing ranked is ahead.
 * 12/11: the head said 12/16 소매판매 (a ranked-first pick) while the block below said 12/14 오라클. null without an item.
 */
export function nextCheckFact(day, asOf, nowMs = Date.now(), events = []) {
  const ahead = (Array.isArray(day?.facts) ? day.facts : [])
    .filter((fact) => fact?.kind === 'upcoming' && fact.label && isIsoDay(String(fact.date || '')) && fact.date > (asOf || '') && !(factReleaseMs(fact) <= nowMs))
    .sort(nextOrder);
  // The official calendar can update before the day ledger. Keep the ledger row when both have the event.
  const releases = (Array.isArray(events) ? events : []).filter(({ id, date, name }) => name && date > (asOf || '') && releaseAtMs(id, date) > nowMs)
    .map(({ id, date, name }) => ({ id: `upcoming:${id}:${date}`, event: id, date, label: name, kind: 'upcoming' }));
  const current = ahead.filter((fact) => !releases.some((release) => release.event === fact.event && release.date > fact.date));
  const ranked = current.find((fact) => NEXT_RANKS.includes(fact.rank));
  return [ranked, ...releases].filter(Boolean).sort(nextOrder)[0] || current[0] || null;
}
/** The order nextCheckFact reads upcoming items in (exported for the fork pick, which reads the same list). */
export function nextOrder(a, b) {
  if (a.date !== b.date) return a.date.localeCompare(b.date);
  const ca = factClockMs(a), cb = factClockMs(b);
  if (ca != null && cb != null && ca !== cb) return ca - cb;
  if (ca == null && a.event === 'earnings' && cb != null) return 1;
  if (cb == null && b.event === 'earnings' && ca != null) return -1;
  return rankOrder(a) - rankOrder(b) || Number(b.materiality || 0) - Number(a.materiality || 0);
}

/** The schedule block's title from the clock: '오늘 밤과 다음 일정' only when an item falls later today (KST), else '다음 일정'. */
export function aheadTitle({ tonight = false } = {}, base = '일정') {
  return tonight ? `오늘 밤과 다음 ${base}` : `다음 ${base}`;
}

// P1501 (owner materials 2026-10-06): the week of 10/6 carried FOMC minutes, the KRX option expiry and a
// KRX holiday, yet the schedule read "no events" — it listed only data releases. These dates follow fixed
// rules, so they are derived rather than collected:
// - FOMC minutes: three weeks after each decision day, 14:00 ET (Federal Reserve practice since 2005).
// - KRX index futures/options expiry: the second Thursday of each month (the business day before when it is
//   a holiday); March/June/September/December are the quarterly simultaneous expiry.
// - US monthly listed options expiry: the third Friday (quarterly months: index futures expire the same day).
// - Exchange holidays: every registered KRX and NYSE closure (P1735: read from the one exchange calendar in
//   src/domain/market/session/market-calendar.js — this file kept a 2026-only copy that would have shown no 2027 holiday).
const QUARTER_MONTHS = new Set([3, 6, 9, 12]);
const registeredHolidays = (calendarKey) => Object.values(MARKET_CALENDAR_REGISTRY[calendarKey] || {}).flatMap((calendar) => calendar.holidays);
const registeredHalfDays = (calendarKey) => Object.values(MARKET_CALENDAR_REGISTRY[calendarKey] || {}).flatMap((calendar) => Object.entries(calendar.halfDays));
const isKrxHoliday =(iso) => (MARKET_CALENDAR_REGISTRY.KRX?.[iso.slice(0, 4)]?.holidays || []).includes(iso);
const holidayLabel = (prefix, calendarKey, date) => (MARKET_HOLIDAY_NAMES[calendarKey]?.[date] ? `${prefix} (${MARKET_HOLIDAY_NAMES[calendarKey][date]})` : prefix);

function isoDate(y, m, d) { return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`; }
function nthWeekday(y, m, weekday, n) {
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay();
  return 1 + ((weekday - first + 7) % 7) + (n - 1) * 7;
}
function previousKrxBusinessDay(date) {
  let ms = Date.parse(`${date}T12:00:00Z`);
  for (;;) {
    const day = new Date(ms).getUTCDay();
    const iso = new Date(ms).toISOString().slice(0, 10);
    if (day !== 0 && day !== 6 && !isKrxHoliday(iso)) return iso;
    ms -= 86400000;
  }
}

const isNyseHoliday = (iso) => (MARKET_CALENDAR_REGISTRY.NYSE?.[iso.slice(0, 4)]?.holidays || []).includes(iso);
function previousNyseBusinessDay(date) {
  let ms = Date.parse(`${date}T12:00:00Z`);
  for (let i = 0; i < 7; i += 1) {
    const iso = new Date(ms).toISOString().slice(0, 10), day = new Date(ms).getUTCDay();
    if (day !== 0 && day !== 6 && !isNyseHoliday(iso)) return iso;
    ms -= 86400000;
  }
  return date;
}

// Elections fixed by law are listed with the official source and the review date.
// They live in the scheduled-event registry (scheduled-events.js) with a lead window and an expiry; the old
// name stays for existing readers.
export const POLITICAL_EVENTS = SCHEDULED_EVENTS;

export function marketStructureEvents({ fomcDecisions = [], nowMs = Date.now(), days = 7, registry = SCHEDULED_EVENTS } = {}) {
  const rows = [];
  const push = (id, atMs, label, why, extra = null) => {
    if (!Number.isFinite(atMs) || atMs < nowMs - 6 * 3600000 || atMs > nowMs + (extra?.leadDays ? Math.max(days, extra.leadDays) : days) * 86400000) return;
    rows.push({ id, kind: 'structure', atMs, label, why, last: null, ...(extra ? { eventKind: extra.kind, major: !!extra.major, sourceTitle: extra.source,
      // A hearing carries how far it can be checked and what to look at afterwards; a day-only entry prints no clock.
      caution: eventCaution(extra) || null, checks: extra.checks || null, dayOnly: dayOnlyOf(extra) } : {}) });
  };
  for (const decision of fomcDecisions || []) {
    const minutes = new Date(Date.parse(`${decision}T12:00:00Z`) + 21 * 86400000).toISOString().slice(0, 10);
    push(`fomc-minutes-${minutes}`, etWallClockToMs(minutes, [14, 0]), `FOMC 의사록 (${Number(decision.slice(5, 7))}/${Number(decision.slice(8, 10))} 회의)`, '위원들의 금리 경로 논의 — 다음 결정 기대가 바뀌면 금리·달러가 먼저 움직임');
  }
  const start = new Date(nowMs);
  // As many calendar months as the window can touch: a 45-day window opened on the last day of a month reaches a third month.
  for (let offset = 0; offset < Math.ceil(days / 28) + 1; offset += 1) {
    const y = start.getUTCFullYear() + Math.floor((start.getUTCMonth() + offset) / 12);
    const m = ((start.getUTCMonth() + offset) % 12) + 1;
    const krx = previousKrxBusinessDay(isoDate(y, m, nthWeekday(y, m, 4, 2)));
    push(`krx-expiry-${krx}`, Date.parse(`${krx}T15:20:00+09:00`), QUARTER_MONTHS.has(m) ? '한국 선물·옵션 동시 만기' : '한국 옵션 만기',
      '만기 정산과 지수 추종 자금의 리밸런싱이 장 마감 무렵 대형주 수급을 흔들 수 있음');
    // A third Friday that is an NYSE holiday (Juneteenth observed 2027-06-18) expires on the session before.
    const us = previousNyseBusinessDay(isoDate(y, m, nthWeekday(y, m, 5, 3)));
    push(`us-expiry-${us}`, etWallClockToMs(us, [16, 0]), QUARTER_MONTHS.has(m) ? '미국 지수 선물·옵션 분기 만기' : '미국 월물 옵션 만기',
      '대규모 옵션 포지션이 정리되며 만기 주간 지수 변동이 커지거나 오히려 줄 수 있음');
  }
  for (const date of registeredHolidays('KRX')) push(`krx-holiday-${date}`, Date.parse(`${date}T09:00:00+09:00`), holidayLabel('한국 증시 휴장', 'KRX', date), '한국 거래가 없는 날 — 해외 시장 변화는 다음 거래일에 한꺼번에 반영');
  for (const event of activeScheduledEvents({ nowMs, days, registry })) push(event.id, Date.parse(event.atKst), event.label, event.why, event);
  for (const date of registeredHolidays('NYSE')) push(`nyse-holiday-${date}`, etWallClockToMs(date, [9, 30]), holidayLabel('미국 증시 휴장', 'NYSE', date), '미국 거래가 없는 날 — 다음 거래일 갭에 유의');
  // The row sits at the open like any session; the label carries the early close in Korean time (a 13:00 ET close is
  // 03:00 KST the next day, which as the row's own time filed a Friday session under Saturday).
  for (const [date, close] of registeredHalfDays('NYSE')) {
    const closeKst = eventWhen({ atMs: etWallClockToMs(date, close.split(':').map(Number)) }).label;
    push(`nyse-early-close-${date}`, etWallClockToMs(date, [9, 30]), `미국 증시 조기 마감, ${closeKst}에 끝남`, '거래 시간이 짧고 거래량이 얇은 날 — 작은 주문에도 가격이 평소보다 크게 움직일 수 있음');
  }
  return rows;
}

// v58.75 (persona review): calendar revenue (dollars) in 억/조 달러; zero or missing is left out.
export function formatUsdRevenue(value) {
  const n = value == null || value === '' ? NaN : Number(value);
  if (!(n > 0) || !Number.isFinite(n)) return null; // v59.45 (P26-NULL-01): Infinity is not a revenue
  return n >= 1e12 ? `${Number((n / 1e12).toFixed(2))}조 달러` : n >= 1e8 ? `${Math.round(n / 1e8).toLocaleString('en-US')}억 달러` : `${Math.round(n / 1e4).toLocaleString('en-US')}만 달러`;
}

/**
 * @returns {Array<{ id, kind, atMs, when, label, why, last, today, passed, status }>} the next `days` days
 */
export function buildBriefingSchedule({ releases = {}, snapshot = {}, policyRange = null, earnings = [], earningsMeta = {}, names = {}, nowMs = Date.now(), days = 7, maxEarnings = 8, perDay = 0, fomcDecisions = null, registry = undefined } = {}) {
  const rows = [];
  const today = kstParts(nowMs).date;
  if (Array.isArray(fomcDecisions)) {
    for (const event of marketStructureEvents({ fomcDecisions, nowMs, days, registry })) {
      const when = formatKstWhen(event.atMs);
      rows.push({ ...event, when: eventWhen(event).label, today: when.date === today, passed: event.atMs < nowMs, status: event.atMs < nowMs ? 'time-passed' : 'upcoming' });
    }
  }
  const seenDates = new Set();
  for (const [key, release] of Object.entries(releases || {})) {
    const profile = RELEASE_PROFILES[key === 'us-fed-rate' ? 'us-fomc' : key];
    const date = release?.nextRelease || release?.next;
    if (!profile || !date) continue;
    const dedupeKey = `${profile.label}|${date}`;
    if (seenDates.has(dedupeKey)) continue;
    seenDates.add(dedupeKey);
    const atMs = profile.kst
      ? Date.parse(`${date}T${String(profile.kst[0]).padStart(2, '0')}:${String(profile.kst[1]).padStart(2, '0')}:00+09:00`)
      : etWallClockToMs(date, profile.et);
    if (!Number.isFinite(atMs) || atMs < nowMs - 6 * 3600000 || atMs > nowMs + days * 86400000) continue;
    const when = formatKstWhen(atMs);
    // The economic-projection flag is shown only when the Fed calendar the producer read marks this meeting.
    const label = profile === RELEASE_PROFILES['us-fomc'] && release?.sepMeeting === true ? `${profile.label}, 경제전망 발표` : profile.label;
    rows.push({ id: `macro:${key === 'us-fed-rate' ? 'us-fomc' : key}:${date}`, kind: 'macro', atMs, when: eventWhen({ atMs }).label, label, why: profile.why,
      originalTimeZone: profile.kst ? 'Asia/Seoul' : 'America/New_York', source: release.source || null,
      comparisonBasis: ['us-cpi', 'us-pce'].includes(key) ? '전년 동월 대비(%)' : key === 'us-retail' ? '전월 대비(%)' : null,
      last: profile.last(snapshot || {}, { policyRange }), today: when.date === today, passed: atMs < nowMs, status: atMs < nowMs ? 'time-passed' : 'upcoming' });
  }
  // A received result takes precedence over a duplicate pending row, not over a different event (dedupeEarningsRows).
  const earningRows = dedupeEarningsRows(earnings)
    .filter((row) => row?.symbol && names[row.symbol] && row.date)
    .map((row) => ({ row, atMs: earningsFilterMs(row) }))
    .filter(({ atMs }) => atMs >= nowMs - 6 * 3600000 && atMs <= nowMs + days * 86400000);
  // An earnings-season session carries dozens of S&P 500 reports. Keep the most market-moving ones (index weight,
  // else the quarter's revenue estimate) and list them by time — the clock-then-name cut kept EFX·GM·GPC·HAL·HAS·KEY and
  // dropped 3M, Netflix, Meta and Tesla on 10/20.
  const weightOf = ({ row }) => (Number.isFinite(Number(row.indexWeight)) && Number(row.indexWeight) > 0 ? Number(row.indexWeight) : 0);
  const revenueOf = ({ row }) => Number(row.revenueEstimate) || 0;
  const ranked = [...earningRows].sort((a, b) => weightOf(b) - weightOf(a) || revenueOf(b) - revenueOf(a) || a.atMs - b.atMs);
  const keptEarnings = ranked.slice(0, maxEarnings);
  // v58.75 (persona review): perDay also keeps each US date's heaviest reports (KO 10/27 hid behind next week's megacaps).
  const byDate = {};
  if (perDay > 0) for (const e of ranked) if ((byDate[e.row.date] = (byDate[e.row.date] || 0) + 1) <= perDay && !keptEarnings.includes(e)) keptEarnings.push(e);
  rows.omittedEarnings = Math.max(0, earningRows.length - keptEarnings.length);
  earningRows.length = 0;
  earningRows.push(...keptEarnings.sort((a, b) => a.atMs - b.atMs));
  for (const { row, atMs } of earningRows) {
    const when = formatKstWhen(atMs);
    const session = row.hour === 'bmo' ? '장 전' : row.hour === 'amc' ? '장 마감 후' : '시간 미정';
    const estimateSource = row.estimateSource || earningsMeta.source || null;
    // v58.75 (persona review): the estimate no longer waits for a provider name (that stays in the hover).
    const est = row.epsEstimate != null && row.epsEstimate !== '' && Number.isFinite(Number(row.epsEstimate)) ? Number(row.epsEstimate) : null;
    // P26-NULL-01: an empty EPS actual is not EPS 0.00; a revenue actual alone is a received result as well.
    const actual = reportedNumber(row.epsActual);
    const received = actual != null || reportedNumber(row.revenueActual) != null;
    const estimate = actual != null ? `EPS ${actual.toFixed(2)}${est != null ? ` (예상 ${est.toFixed(2)})` : ''}` : est != null ? `EPS 예상 ${est.toFixed(2)}` : null;
    const revA = formatUsdRevenue(row.revenueActual), revE = formatUsdRevenue(row.revenueEstimate);
    const revenue = revA ? `매출 ${revA}${revE ? ` (예상 ${revE})` : ''}` : revE ? `매출 예상 ${revE}` : null;
    // T15: the provider name moves to the hover (sourceTitle) and a missing currency or period is left out, not printed
    // as '미제공'; the fiscal period is already the row's comparisonBasis.
    const epsContext = estimate || revenue ? [estimate, estimate && row.currency ? `주당 ${row.currency}` : null, revenue].filter(Boolean).join(', ') : null;
    // Codex browser audit H20: the calendar only says before-open / after-close; "21:00" was our placeholder hour
    // shown as if the company had announced it. Earnings rows show the US date and session, not a clock time.
    // First-users F09 / run-2 R2-24: the list is in Korean time, so the Korean day leads and the US day and session
    // follow — the one earnings wording (earnings-schedule.js earningsMoment), led by its Korean day.
    const whenLabel = earningsMoment(row)?.kstLed || '';
    void when;
    // '장 전' has no announced clock time — the 08:00 ET placeholder made it read '예정 시각 지남' at
    // 08:10 ET. It is past only once the regular session has opened (09:30 ET).
    const passed = (row.hour === 'bmo' ? etWallClockToMs(row.date, [9, 30]) : atMs) < nowMs;
    rows.push({ id: `earnings:${row.symbol}:${row.date}:${row.hour || 'unknown'}`, kind: 'earnings', atMs, when: whenLabel, label: `${names[row.symbol]} (${row.symbol}) 실적`,
      originalTimeZone: 'America/New_York', source: earningsMeta.source || null, sourceUrl: earningsMeta.sourceUrl || null,
      sourceTitle: [earningsMeta.source ? `일정: ${earningsMeta.source}` : null, est != null && estimateSource ? `예상치: ${estimateSource}` : null].filter(Boolean).join(', ') || null,
      observedAt: earningsMeta.generatedAt || null, comparisonBasis: row.fiscalPeriod || null,
      why: session, last: epsContext, today: when.date === today, passed, status: received ? 'received' : passed ? 'time-passed' : 'upcoming' });
  }
  return rows.sort((a, b) => a.atMs - b.atMs);
}
