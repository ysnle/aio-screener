// The company's latest earnings report as one line: the day it reported, how revenue and EPS stood against the
// estimate (the comparison the briefing prints, reaction-read.js resultVerdict), what the release did to its own
// guidance, and how the price took it (the latest trade until a session closes on it, then that session's close).
// 종목 머리 prints it while the report is recent, the 종목 AI analysis reads it as a fact, and the earnings schedule
// takes the report day from it, so a report that is on 재무 공시 is on every place that speaks about the company. Pure.
import { claim, say, sayJoin, NOTHING } from '../shared/claim.js';
import { latestBriefFor, latestEarningsDay, reportReaction, reportMoment, latestTradeWord } from '../briefing/event-briefs.js';
import { resultSaid, guidanceLabel, resultVerdict } from '../briefing/reaction-read.js';
import { growthSaid } from '../briefing/earnings-summary.js';
import { shortDate } from '../content/date-labels.js';
import { kstMinute } from '../content/kst-stamp.js';
import { hasLeadingIsoDay } from '../shared/session-date.js';
import { dateInTimezone } from '../market/session/market-calendar.js';
import { timeZoneForSymbol, marketOfSymbol } from '../market/session/session-time.js';
import { sameQuarterFilingOf } from '../fundamental/consensus-read.js';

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

const pctClaim = (subject, measure, value, asOf, label) => claim({ subject, measure, asOf, figures: [{ value, unit: 'pct', basis: measure, label }] });

// The latest trade keeps moving, so its moment is printed in the briefing's wording (event-briefs.js reactionText).
function reactionSaid(reaction, subject, asOf) {
  if (reaction?.basis === 'latest-trade' && Number.isFinite(reaction.extendedPct)) {
    const at = kstMinute(reaction.extendedAt);
    return say('발표 후 최근 체결가 {p}({at}직전 종가 대비)', { p: pctClaim(subject, 'reportReactionLatest', reaction.extendedPct, asOf, '발표 후'), at: at ? `${at} 체결, ` : '' });
  }
  if (!Number.isFinite(reaction?.firstPct)) return NOTHING;
  return say('발표 후 첫 거래일 {p}', { p: pctClaim(subject, 'reportReactionFirst', reaction.firstPct, asOf, '발표 후') });
}

/**
 * The line, or null when the brief says nothing beyond its date.
 * @param {object|null} brief an earnings brief (latestReportFor)
 * @returns {{ text: string, claims: object[], day: string }|null}
 */
export function stockReportLine(brief, { afterHours = null } = {}) {
  if (!brief || !hasLeadingIsoDay(brief.eventDate || '')) return null;
  const day = brief.eventDate.slice(0, 10);
  const subject = `stock:${String(brief.symbol || '').toUpperCase()}`;
  // The result and the reaction in the owners' wording: reaction-read.js resultSaid, event-briefs.js reportReaction (the
  // later of the brief's latest trade and the after-hours artifact's last print, a closed session's own close once there).
  // Revenue's y/y as the release prints it, the earnings summary's part (earnings-summary.js growthSaid).
  const numbers = sayJoin([resultSaid(brief, { asOf: day }), growthSaid(brief)], ', ');
  const guidance = guidanceLabel(brief);
  const body = sayJoin([numbers, guidance ? say('{g}', { g: guidance }) : NOTHING, reactionSaid(reportReaction(brief.reaction, afterHours, brief.symbol, { reportDay: day }), subject, day)], '. ');
  if (!body.text) return null;
  return { ...say('{d} 실적 발표: {body}.', { d: shortDate(day), body }), day };
}

/** The line for 종목 머리: only within REPORT_HEAD_DAYS of the report. */
export function stockReportTie(brief, { nowMs = Date.now(), afterHours = null } = {}) {
  const line = stockReportLine(brief, { afterHours });
  if (!line) return null;
  // Whole calendar days of the listing's market (KST for a KRX report, so it shows on its own morning): day 14 is in
  // for all of that day, day 15 is out.
  const today = dateInTimezone(nowMs, timeZoneForSymbol(brief.symbol));
  const age = today ? Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${line.day}T00:00:00Z`)) / DAY) : NaN;
  return age >= 0 && age <= REPORT_HEAD_DAYS ? line : null;
}

const MOMENT_WORD = Object.freeze({ amc: '장 마감 뒤', bmo: '장 시작 전', during: '장중' });

/**
 * (CRM "12/2 -1.1% … 원인 보도 없음" the morning after its report): the report as 종목 머리's reason
 * line when it explains or follows the price basis `session` (the screener row's completed session).
 *   - after the session (a later day, or that day after the close): what happened since — "12/2 장 마감 뒤 실적, 장전
 *     -9.0%(12/3 22:05 체결)", the report's one reaction (event-briefs.js reportReaction); `after` true, the line leads;
 *   - the session is the report's first trading session (MDB 12/1 after the close, -19.4% on 12/2) or its own day before
 *     the close: "12/1 장 마감 뒤 실적 발표, 이날이 첫 거래일" — the session's move is the reaction, its number the head's.
 * null otherwise (an older report is 이번 실적's, not the reason for this session).
 * @returns {{ text: string, claims: object[], after: boolean }|null}
 */
export function reportCause(brief, session, { calendar = null, afterHours = null } = {}) {
  if (brief?.kind !== 'earnings' || !hasLeadingIsoDay(brief.eventDate || '') || !hasLeadingIsoDay(session || '')) return null;
  const day = brief.eventDate.slice(0, 10);
  const moment = reportMoment(brief, calendar);
  const label = say(MOMENT_WORD[moment] ? '{d} {m} 실적' : '{d} 실적', { d: shortDate(day), m: MOMENT_WORD[moment] || '' });
  const subject = `stock:${String(brief.symbol || '').toUpperCase()}`;
  const r = reportReaction(brief.reaction, afterHours, brief.symbol, { reportDay: day });
  if (day > session || (day === session && moment === 'amc')) {
    if (r?.basis === 'latest-trade' && Number.isFinite(r.extendedPct)) {
      const at = kstMinute(r.extendedAt);
      return { ...say('{l}, {w} {p}{at}', { l: label, w: latestTradeWord(r, { market: marketOfSymbol(brief.symbol) }), p: pctClaim(subject, 'reportReactionLatest', r.extendedPct, day, '발표 후'), at: at ? `(${at} 체결)` : '' }), after: true };
    }
    if (Number.isFinite(r?.firstPct) && hasLeadingIsoDay(r.firstDate || '')) {
      return { ...say('{l}, 첫 거래일({f}) {p}', { l: label, f: shortDate(r.firstDate), p: pctClaim(subject, 'reportReactionFirst', r.firstPct, day, '발표 후') }), after: true };
    }
    return { ...say('{l} 발표', { l: label }), after: true };
  }
  if ((r?.basis === 'close' && r.firstDate === session) || day === session) return { ...say('{l} 발표, 이날이 첫 거래일', { l: label }), after: false };
  return null;
}

const SIDE_WORD = Object.freeze({ beat: '상회', miss: '하회', inline: '부합' });
/**
 * 이번 실적's sentence says what the report meant in words — each side against the estimate as a
 * word (the percentages are the figure table's 예상 대비 column), the company's own guidance word (guidanceLabel) — and the
 * reaction only when `withReaction` (종목 머리 already carries it while the report is the session's reason).
 * "12/2 실적: 매출 예상 부합, EPS 예상 상회, 연간 매출 전망 중간값 상향(회사 기준)." `inTable`: the metrics whose surprise the
 * table prints ('revenue', 'eps_diluted'); a compared side the table does not hold keeps its percentage here (resultSaid).
 * null when nothing is said.
 */
export function stockReportMeaning(brief, { afterHours = null, withReaction = true, inTable = ['revenue', 'eps_diluted'] } = {}) {
  if (!brief || !hasLeadingIsoDay(brief.eventDate || '')) return null;
  const day = brief.eventDate.slice(0, 10);
  const verdict = resultVerdict(brief.figures || [], { provisional: brief.status === 'provisional' });
  const sides = [['매출', verdict.revenue, 'revenue'], ['EPS', verdict.eps, 'eps_diluted']].filter(([, side]) => side);
  const words = sides.length === 2 && sides[0][1] === sides[1][1] ? `매출·EPS 모두 예상 ${SIDE_WORD[sides[0][1]]}`
    : sides.map(([label, side]) => `${label} 예상 ${SIDE_WORD[side]}`).join(', ');
  const result = sides.every(([, , metric]) => inTable.includes(metric))
    ? (words ? say(brief.status === 'provisional' ? '{r}(잠정)' : '{r}', { r: words }) : NOTHING) : resultSaid(brief, { asOf: day });
  const guidance = guidanceLabel(brief);
  const reaction = withReaction ? reactionSaid(reportReaction(brief.reaction, afterHours, brief.symbol, { reportDay: day }), `stock:${String(brief.symbol || '').toUpperCase()}`, day) : NOTHING;
  const body = sayJoin([result, guidance ? say('{g}', { g: guidance }) : NOTHING, reaction], ', ');
  return body.text ? say('{d} 실적: {body}.', { d: shortDate(day), body }) : null;
}
