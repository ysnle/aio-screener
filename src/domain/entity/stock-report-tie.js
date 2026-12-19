// The company's latest earnings report as facts every reader prints in one wording: the day it reported, the result against
// the estimate (resultPlain, one word per side), the company's own guidance, how the price took it, and why the reports say
// it moved (reportReason: the collected reactionReason clause, else the searched report points, else the matched headline's
// stated reason). A report the event-briefs producer does not summarise has the calendar's result values instead
// (calendarReportFor). 종목 머리 (stock-read-lead.js), 이번 실적, 포트폴리오, 오늘's "왜" rows and the chat read these. Pure.
import { say, sayJoin, NOTHING } from '../shared/claim.js';
import { surprisePct } from '../shared/number.js';
import { latestBriefFor, latestEarningsDay, reportReaction, reportMoment, latestTradeWord, reactionReasonOf } from '../briefing/event-briefs.js';
import { guidanceLabel } from '../briefing/reaction-read.js';
import { resultPlain, pctClaim, subjectOf, dayOf, sidesOf } from './report-result.js';
import { growthSaid } from '../briefing/earnings-summary.js';
import { shortDate } from '../content/date-labels.js';
import { kstMinute } from '../content/kst-stamp.js';
import { hasLeadingIsoDay } from '../shared/session-date.js';
import { dateInTimezone } from '../market/session/market-calendar.js';
import { timeZoneForSymbol, marketOfSymbol } from '../market/session/session-time.js';
import { sameQuarterFilingOf } from '../fundamental/consensus-read.js';
import { reportedCalendarRow } from '../fundamental/earnings-schedule.js';

/** 종목 머리 carries the report for this many days after it; later it is on 재무 공시 only. */
export const REPORT_HEAD_DAYS = 14;
const DAY = 86400000;

/** The symbol's latest earnings brief with a report day, or null (event-briefs.js latestBriefFor: about one quarter). */
export function latestReportFor(artifact, symbol, { nowMs = Date.now() } = {}) {
  const brief = latestBriefFor(artifact, symbol, { nowMs });
  return brief?.kind === 'earnings' && hasLeadingIsoDay(brief.eventDate || '') ? brief : null;
}

/**
 * The company's last report day (YYYY-MM-DD) from its earnings briefs, or null. A fact that never expires: the brief
 * card's quarter window (latestReportFor) is for showing the brief, so a report day read through it fell back to an older
 * consensus date once the brief aged out (NNE 8/12 after its 11/30 brief at a 2027 clock).
 */
export function latestReportDay(artifact, symbol, { nowMs = Date.now() } = {}) {
  return latestEarningsDay(artifact, symbol, { nowMs });
}

/**
 * The company's last report day when its consensus row is at hand: the latest brief's day, unless that brief is a later
 * filing on the quarter the row already absorbed (consensus-read.js sameQuarterFilingOf — TSM's 11/13 6-K of its 10/15
 * report), when the report is the row's own day. One rule for every reader that has both records.
 */
export function reportDayFor(briefs, consensusRow, symbol, { nowMs = Date.now() } = {}) {
  const day = latestReportDay(briefs, symbol, { nowMs });
  return sameQuarterFilingOf(consensusRow, day) || day;
}

/** Whole days from the report day to `nowMs` on the listing's own calendar (KST for a KRX report). */
export function reportAgeDays(day, symbol, nowMs = Date.now()) {
  const today = dateInTimezone(nowMs, timeZoneForSymbol(symbol));
  return today && hasLeadingIsoDay(day || '') ? Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${String(day).slice(0, 10)}T00:00:00Z`)) / DAY) : NaN;
}
const recent = (day, symbol, nowMs) => { const age = reportAgeDays(day, symbol, nowMs); return age >= 0 && age <= REPORT_HEAD_DAYS; };

/**
 * A reported company the event-briefs producer does not summarise (its mover list): the calendar row's result values as a
 * report — { kind: 'calendar', symbol, eventDate, session, revenuePct, epsPct } — within REPORT_HEAD_DAYS, else null.
 */
export function calendarReportFor(calendar, symbol, { nowMs = Date.now() } = {}) {
  const row = reportedCalendarRow(calendar, symbol, { nowMs });
  if (!row || !recent(row.date, symbol, nowMs)) return null;
  return { kind: 'calendar', symbol: String(symbol || '').toUpperCase(), eventDate: row.date, session: row.session,
    revenuePct: surprisePct(row.revenueActual, row.revenueEstimate), epsPct: surprisePct(row.epsActual, row.epsEstimate) };
}

// The result wording (resultPlain) lives in report-result.js so 오늘's rows read it without these lookups.
export { resultPlain };

// The company's own guidance word as a clause (reaction-read.js guidanceLabel names it).
function guidanceSaid(brief) {
  const label = brief?.kind === 'calendar' ? null : guidanceLabel(brief);
  if (!label) return NOTHING;
  const raised = /^(.*) 상향\(회사 기준\)$/.exec(label);
  if (raised) return say('회사는 {w}을 올렸습니다', { w: raised[1] });
  return say({ '가이던스 하향': '회사는 전망을 낮췄습니다', '가이던스 하회': '회사 전망이 시장 예상보다 낮다는 보도입니다', '전망 신중': '회사 전망이 신중했다는 보도입니다', '전망 상향 보도': '전망을 올렸다는 보도입니다' }[label] || label);
}

// The latest trade keeps moving, so its moment is printed in the briefing's wording (event-briefs.js reactionText).
function reactionSaid(reaction, subject, asOf) {
  if (reaction?.basis === 'latest-trade' && Number.isFinite(reaction.extendedPct)) {
    const at = kstMinute(reaction.extendedAt);
    return say('발표 후 최근 체결가 {p}({at}직전 종가 대비)', { p: pctClaim(subject, 'reportReactionLatest', reaction.extendedPct, asOf, '발표 후'), at: at ? `${at} 체결, ` : '' });
  }
  if (!Number.isFinite(reaction?.firstPct)) return NOTHING;
  return say('발표 후 첫 거래일 {p}', { p: pctClaim(subject, 'reportReactionFirst', reaction.firstPct, asOf, '발표 후') });
}

/** The report's one reaction % (event-briefs.js reportReaction): the first session's close, else the latest trade; null. */
export function reactionMove(brief, afterHours = null) {
  if (brief?.kind !== 'earnings') return null;
  const r = reportReaction(brief.reaction, afterHours, brief.symbol, { reportDay: dayOf(brief) });
  return Number.isFinite(r?.firstPct) ? r.firstPct : Number.isFinite(r?.extendedPct) ? r.extendedPct : null;
}

// A headline's own stated reason for a report's move, read by rule from its words (English wires and Korean press). The
// side must match the move: a weak-outlook headline is no reason for a rise. Each clause ends in 다 for "보도는 …고 전합니다".
const HEADLINE_REASONS = Object.freeze([
  { down: true, clause: '다음 전망이 기대에 못 미쳤다', re: /\b(?:weak|soft|disappointing|light|tepid|lower|cuts?|below)\b[^.]{0,40}\b(?:forecast|guidance|outlook)|\b(?:forecast|guidance|outlook)\b[^.]{0,30}\b(?:miss(?:es|ed)?|disappoint\w*|below|weak|falls? short|cut)|(?:전망|가이던스)[^.]{0,20}(?:실망|부진|하회|못 미|낮)/i },
  { down: false, clause: '다음 전망이 기대보다 좋았다', re: /\b(?:raises?|raised|lifts?|boosts?|strong|upbeat|above)\b[^.]{0,30}\b(?:forecast|guidance|outlook)|\b(?:forecast|guidance|outlook)\b[^.]{0,30}\b(?:beats?|above|tops?)|(?:전망|가이던스)[^.]{0,20}(?:상향|웃돌|호조)/i },
  { down: true, clause: '이익률이 줄었다', re: /\bmargins?\b[^.]{0,30}\b(?:pressure|squeez\w*|declin\w*|shrink\w*|contract\w*|narrow\w*)|(?:마진|이익률)[^.]{0,15}(?:압박|축소|하락|악화)/i },
  { down: true, clause: '비용·투자 부담이 커졌다', re: /\b(?:spending|capex|investments?|costs?)\b[^.]{0,30}\b(?:surge\w*|jump\w*|soar\w*|ramp\w*|concerns?|worr\w*)|(?:투자|비용)[^.]{0,15}(?:부담|급증|우려)/i },
  { down: true, clause: '수요가 약해졌다', re: /\b(?:demand|sales)\b[^.]{0,20}\b(?:slow\w*|weak\w*|declin\w*|soft\w*)|수요[^.]{0,10}(?:둔화|부진|약화)/i }
]);
/** The stated reason of a matched headline (news row title or its Korean title), on the move's side; null. */
export function headlineReason(title, move) {
  if (!Number.isFinite(move) || !title) return null;
  const rule = HEADLINE_REASONS.find((item) => item.down === move < 0 && item.re.test(String(title)));
  return rule ? rule.clause : null;
}

/**
 * Why the reports say the price took the report the way it did, as a sentence, or NOTHING:
 *   1. the collected clause (event-briefs.js reactionReasonOf) — "보도는 다음 분기 전망이 기대에 못 미쳤다고 전합니다";
 *   2. the first searched report point (a whole Korean sentence, its numbers checked) — "보도에 따르면 …";
 *   3. the matched headline about the reaction (`headline`: { title, href }) read by HEADLINE_REASONS.
 * Never written to explain the move: a reported reason only. `link`: the source to put on the sentence.
 * @returns {{ text: string, claims: object[], link?: { href: string, title: string } }}
 */
export function reportReason(brief, { afterHours = null, headline = null } = {}) {
  if (brief?.kind !== 'earnings') return NOTHING;
  const collected = reactionReasonOf(brief);
  if (collected) return { ...say('보도는 {c}고 전합니다', { c: collected.clause }), link: { href: collected.url, title: '' } };
  const point = (brief.reasons?.points || []).find((item) => /[가-힣]/.test(item?.text || ''));
  if (point) return { ...say('보도에 따르면 {t}', { t: String(point.text).replace(/[.]\s*$/, '') }), link: point.url ? { href: point.url, title: '' } : undefined };
  const clause = headlineReason(headline?.title, reactionMove(brief, afterHours));
  return clause ? { ...say('보도는 {c}고 전합니다', { c: clause }), ...(headline?.href ? { link: { href: headline.href, title: headline.title || '' } } : {}) } : NOTHING;
}

/** A reaction at least this large (%) against the result's direction is named as a gap. */
export const GAP_PCT = 3;
/**
 * The numbers and the price disagreed: "숫자는 예상보다 좋았는데 주가는 내렸습니다" (or the reverse), else NOTHING.
 * `stem`: the clause to go on with ("…주가는 내렸고"), for a head that joins the reported reason to it.
 */
export function resultGap(brief, { afterHours = null, stem = false } = {}) {
  const move = reactionMove(brief, afterHours);
  const result = resultPlain(brief);
  if (move == null) return NOTHING;
  const end = stem ? '고' : '습니다';
  const sides = sidesOf(brief);
  const decisive = sides.find(item => item.side !== 'inline');
  if (decisive && sides.some(item => item.side === 'inline')) {
    const subject = decisive.label === 'EPS' ? 'EPS는' : '매출은';
    if (result.good && move <= -GAP_PCT) return say(`${subject} 예상을 웃돌았지만 주가는 내렸${end}`);
    if (result.bad && move >= GAP_PCT) return say(`${subject} 예상에 못 미쳤지만 주가는 올랐${end}`);
  }
  if (result.good && move <= -GAP_PCT) return say(`숫자는 예상보다 좋았는데 주가는 내렸${end}`);
  if (result.bad && move >= GAP_PCT) return say(`숫자는 예상에 못 미쳤는데 주가는 올랐${end}`);
  return NOTHING;
}

/**
 * The line, or null when the brief says nothing beyond its date: the result (resultPlain), revenue's y/y as the release
 * prints it, the guidance clause, the reaction, and when the price went against the numbers, the gap and the reported
 * reason. 종목's AI facts, the chat's company tools and its 연결 block read it.
 * @param {object|null} brief an earnings brief (latestReportFor)
 * @returns {{ text: string, claims: object[], day: string }|null}
 */
export function stockReportLine(brief, { afterHours = null, headline = null } = {}) {
  if (brief?.kind !== 'earnings' || !hasLeadingIsoDay(brief.eventDate || '')) return null;
  const day = dayOf(brief);
  const result = resultPlain(brief);
  const numbers = sayJoin([result.text ? { text: result.text, claims: result.claims } : NOTHING, growthSaid(brief)], ', ');
  const gap = resultGap(brief, { afterHours });
  const body = sayJoin([numbers, guidanceSaid(brief), reactionSaid(reportReaction(brief.reaction, afterHours, brief.symbol, { reportDay: day }), subjectOf(brief), day),
    gap, gap.text ? reportReason(brief, { afterHours, headline }) : NOTHING], '. ');
  if (!body.text) return null;
  return { ...say('{d} 실적 발표: {body}.', { d: shortDate(day), body }), day };
}

/** The line for 종목 머리: only within REPORT_HEAD_DAYS of the report (whole days of the listing's market). */
export function stockReportTie(brief, { nowMs = Date.now(), afterHours = null } = {}) {
  const line = stockReportLine(brief, { afterHours });
  return line && recent(line.day, brief.symbol, nowMs) ? line : null;
}

const MOMENT_WORD = Object.freeze({ amc: '장 마감 뒤', bmo: '장 시작 전', during: '장중' });

/**
 * The report as 종목 머리's reason line when it explains or follows the price basis `session` (the screener row's
 * completed session).
 *   - after the session (a later day, or that day after the close): what happened since — "12/2 장 마감 뒤 실적, 장전
 *     -9.0%(12/3 22:05 체결)", the report's one reaction (event-briefs.js reportReaction); `after` true, the line leads;
 *   - the session is the report's first trading session (MDB 12/1 after the close, -19.4% on 12/2) or its own day before
 *     the close: "12/1 장 마감 뒤 실적 발표, 이날이 첫 거래일" — the session's move is the reaction, its number the head's.
 * A calendar report (calendarReportFor) is a reason on its own day or the session after an after-close one. null otherwise.
 * `label`: the report's own words ("12/2 장 마감 뒤 실적"); `stamp`: the latest trade's KST minute ("12/3 22:05 체결"), which
 * the text carries in brackets and a head puts on its hover.
 * @returns {{ text: string, claims: object[], after: boolean, label: object, stamp?: string }|null}
 */
export function reportCause(brief, session, { calendar = null, afterHours = null } = {}) {
  if (!['earnings', 'calendar'].includes(brief?.kind) || !hasLeadingIsoDay(brief.eventDate || '') || !hasLeadingIsoDay(session || '')) return null;
  const day = dayOf(brief);
  const moment = brief.kind === 'calendar' ? brief.session : reportMoment(brief, calendar);
  const label = say(MOMENT_WORD[moment] ? '{d} {m} 실적' : '{d} 실적', { d: shortDate(day), m: MOMENT_WORD[moment] || '' });
  if (brief.kind === 'calendar') {
    if (day > session || (day === session && moment === 'amc')) return { ...say('{l} 발표', { l: label }), after: true, label };
    return day === session || (moment === 'amc' && day < session && Date.parse(`${session}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`) <= 4 * DAY) ? { ...say('{l} 발표, 이날이 첫 거래일', { l: label }), after: false, label } : null;
  }
  const r = reportReaction(brief.reaction, afterHours, brief.symbol, { reportDay: day });
  if (day > session || (day === session && moment === 'amc')) {
    if (r?.basis === 'latest-trade' && Number.isFinite(r.extendedPct)) {
      const at = kstMinute(r.extendedAt);
      const move = say('{w} {p}', { w: latestTradeWord(r, { market: marketOfSymbol(brief.symbol) }), p: pctClaim(subjectOf(brief), 'reportReactionLatest', r.extendedPct, day, '발표 후') });
      return { ...say('{l}, {m}{at}', { l: label, m: move, at: at ? `(${at} 체결)` : '' }), after: true, label, move, ...(at ? { stamp: `${at} 체결` } : {}) };
    }
    if (Number.isFinite(r?.firstPct) && hasLeadingIsoDay(r.firstDate || '')) {
      const move = say('첫 거래일({f}) {p}', { f: shortDate(r.firstDate), p: pctClaim(subjectOf(brief), 'reportReactionFirst', r.firstPct, day, '발표 후') });
      return { ...say('{l}, {m}', { l: label, m: move }), after: true, label, move };
    }
    return { ...say('{l} 발표', { l: label }), after: true, label };
  }
  if ((r?.basis === 'close' && r.firstDate === session) || day === session) return { ...say('{l} 발표, 이날이 첫 거래일', { l: label }), after: false, label };
  return null;
}

/**
 * 이번 실적's sentence: what the report meant in words — the result (resultPlain; `figures: false` when the table beside it
 * prints the percentages), the company's own guidance, the reaction only when `withReaction` (종목 머리 already carries it
 * while the report is the session's reason). "12/2 실적: 매출이 예상과 비슷, EPS가 예상보다 높음. 회사는 연간 매출 전망
 * 중간값을 올렸습니다." A calendar report has the result only. null when nothing is said.
 */
export function stockReportMeaning(report, { afterHours = null, withReaction = true, figures = true } = {}) {
  if (!report || !hasLeadingIsoDay(report.eventDate || '')) return null;
  const day = dayOf(report);
  const result = resultPlain(report, { figures });
  const reaction = withReaction && report.kind === 'earnings' ? reactionSaid(reportReaction(report.reaction, afterHours, report.symbol, { reportDay: day }), subjectOf(report), day) : NOTHING;
  const lead = sayJoin([result.text ? { text: result.text, claims: result.claims } : NOTHING, reaction], ', ');
  const body = sayJoin([lead, guidanceSaid(report)], '. ');
  return body.text ? say('{d} 실적: {body}.', { d: shortDate(day), body }) : null;
}
