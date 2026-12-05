// The one wording of an earnings report's moment (earnings-schedule.js re-exports it as the owner surface). A leaf, so
// the briefing schedule (a boot module) reads the wording without the finder. Pure.
import { earningsFilterMs } from '../briefing/et-clock.js';
import { shortDate } from '../content/date-labels.js';
import { isIsoDay } from '../shared/session-date.js';

/** The calendar's session codes in words: one wording for every screen and the chat. */
export const SESSION_WORDS = Object.freeze({ bmo: '장 시작 전', amc: '장 마감 후', dmh: '장중' });
const DAYS = ['일', '월', '화', '수', '목', '금', '토'];

const dayText = (date) => `${shortDate(date)}(${DAYS[new Date(`${date}T12:00:00Z`).getUTCDay()]})`;
// The Korean calendar day and hour of an instant (one cached formatter: a page dates hundreds of reports).
let KST_FORMAT = null;
function kstDayHour(ms) {
  KST_FORMAT ||= new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
  const parts = Object.fromEntries(KST_FORMAT.formatToParts(new Date(ms)).map((part) => [part.type, part.value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, hour: Number(parts.hour) % 24 };
}
// The part of the Korean day a session's filter clock falls in: 08:00 ET is 21:00–22:00 KST (밤), 16:05 ET is 06:05 KST
// in US winter (아침) and 05:05 KST in US summer (새벽).
const dayPart = (hour) => (hour < 6 ? '새벽' : hour < 12 ? '아침' : hour < 18 ? '낮' : '밤');

/**
 * The one wording of a report's moment, for every reader that names one. The calendar gives a US day and a session;
 * a known session (before the open, after the close) is also placed on the Korean calendar from its filter clock
 * (earningsFilterMs: 08:00 / 16:05 ET) through Asia/Seoul, so DST and month or year turns fall where they fall. An
 * intraday or unknown session has no clock and says it is US time.
 *   text:   '12/1(화) 장 마감 후 · 한국 12/2(수) 아침' | '12/1(화) 장 시작 전 · 한국 12/1(화) 밤' | '12/1(화) 미국 시간, 시각 미정'
 *   kstLed: the same moment led by the Korean day, for a list kept in Korean time: '한국 12/2(수) 아침 (미국 12/1(화) 장 마감 후, 시각 미정)'
 *   day:    the Korean calendar day (YYYY-MM-DD) when the session is known, else the US day — what a list sorts and groups by.
 *   passed: the wording for a moment gone by (no "시각 미정"): '12/1(화) 미국 시간'.
 *   slot:   order within that day beside items with no clock (slot 1): a Korean-morning report 0, a Korean-night one 2.
 * @param {{ date: string, session?: string|null, hour?: string|null }} next
 * @returns {{ usDate: string, day: string, kstDate: string|null, slot: number, passed: string, session: string|null, atMs: number, text: string, kstLed: string }|null}
 */
export function earningsMoment(next) {
  const date = String(next?.date || '');
  if (!isIsoDay(date)) return null;
  const code = next.session !== undefined ? next.session : next.hour;
  const session = SESSION_WORDS[code] ? code : null;
  const us = dayText(date);
  const atMs = earningsFilterMs({ date, hour: session });
  if ((session === 'bmo' || session === 'amc') && Number.isFinite(atMs)) {
    const kst = kstDayHour(atMs);
    const korea = `${dayText(kst.date)} ${dayPart(kst.hour)}`;
    const usPart = `${us} ${SESSION_WORDS[session]}`;
    return { usDate: date, day: kst.date, kstDate: kst.date, slot: kst.hour < 12 ? 0 : 2, session, atMs, text: `${usPart} · 한국 ${korea}`, passed: `${usPart} · 한국 ${korea}`, kstLed: `한국 ${korea} (미국 ${usPart}, 시각 미정)` };
  }
  const text = session ? `${us} 미국 시간 ${SESSION_WORDS[session]}` : `${us} 미국 시간, 시각 미정`;
  // A passed moment drops "시각 미정": the awaiting line says the scheduled time went by.
  return { usDate: date, day: date, kstDate: null, slot: 1, session, atMs, text, passed: session ? text : `${us} 미국 시간`, kstLed: text };
}

/**
 * The one countdown to a report, on the Korean calendar the moment prints ('오늘' | 'D-5'), or '' once passed. 개요
 * said "D-5" (Korean days) and 전망 "3거래일 후" (US sessions) for the same AVGO report.
 * A report with no known time prints only its US day ("12/5(토) 미국 시간, 시각 미정"): it is counted on the New York
 * calendar, and called "오늘" only while Korea is on that day too — the Korean today is often the next day (sweep I5, 12/5).
 */
export function countdownText(moment, nowMs = Date.now()) {
  if (!moment?.day) return '';
  const usOnly = !moment.kstDate;
  const today = usOnly ? nyDay(nowMs) : kstDayHour(nowMs).date;
  const days = Math.round((Date.parse(`${moment.day}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
  // "오늘" only while the Korean and New York calendars agree on that day.
  return days === 0 ? (!usOnly || kstDayHour(nowMs).date === moment.day ? '오늘' : '') : days > 0 ? `D-${days}` : '';
}
let NY_FORMAT = null;
function nyDay(ms) {
  NY_FORMAT ||= new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
  return NY_FORMAT.format(new Date(ms));
}

/** A report's moment in the one wording (earningsMoment().text): '12/1(화) 장 마감 후 · 한국 12/2(수) 아침'. */
export const whenText = (next) => earningsMoment(next)?.text || '';
