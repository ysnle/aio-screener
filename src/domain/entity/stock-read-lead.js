// 종목 읽기 (DESIGN §6.1-2): the one owner of the sentences that say what happened to a stock, what its report meant and
// what to check next, from rules, so the head reads whole with the AI reading empty. Three clauses:
//   event   — the last session's move set against its theme and index, or the report that came after it, and the cause:
//             the report (stock-report-tie.js reportCause), else the day ledger's reason of the move (move-reason.js
//             moveReason: its own report, its group's move and that group's cause, or a company event that fits the move's
//             side), else the Korean headline about the move the page matched (`headline`);
//   meaning — the report within REPORT_HEAD_DAYS (a brief, else the calendar's result values): the one result wording, the
//             company's guidance, whether the price went against the numbers and the reported reason (stockReportRead);
//   next    — the theme's month as context, then the report's first regular close, the estimate revisions and the next report.
// Readers: 종목 머리 (ticker-context.js), 포트폴리오 rows (portfolio-move-cause.js, stockCauseLine), the chat
// (stock-report-tie.js stockReportLine) and 오늘's "왜" rows (stockReportRead). Pure: the page resolves headlines.
import { claim, say, sayJoin, NOTHING } from '../shared/claim.js';
import { latestReportFor, calendarReportFor, reportCause, resultGap, reportReason, stockReportMeaning, resultPlain, REPORT_HEAD_DAYS, reportAgeDays } from './stock-report-tie.js';
import { relationStem } from './stock-session-tie.js';
import { moverCauses } from '../market/day/day-cause.js';
import { moveReason, reasonClause } from '../market/day/move-reason.js';
import { marketOfSymbol } from '../market/session/session-time.js';
import { earningsMoment } from '../fundamental/earnings-schedule.js';
import { withAndParticle, withTopicParticle, withSubjectParticle } from '../content/korean-particle.js';
import { shortDate } from '../content/date-labels.js';
import { themeMedianName, monthWindowName, WATCH_NAME } from '../content/display-names.js';
import { RULES } from '../rules/thresholds.js';
import { firstOfSessionsEndingAt } from '../market/session/market-calendar.js';

// A theme's month median by its group, window dates and basis: "반도체 테마 11/5~12/4 한 달(50종목 중앙값)".
const themeMonthName = (month, session, symbol) => {
  const first = session ? firstOfSessionsEndingAt(session, RULES.recentReturns.monthSessions, marketOfSymbol(String(symbol || '').toUpperCase()) === 'KR' ? 'KR' : 'US') : null;
  return themeMedianName(month.label, month.count, monthWindowName(first ? shortDate(first) : '', session ? shortDate(session) : ''));
};
import { fitsHead } from '../content/head-sentence.js';
import { signedText } from '../shared/number.js';
import { reactionRead } from '../briefing/earnings-cells.js';

const mdOf = (iso) => `${Number(iso.slice(5, 7))}/${Number(iso.slice(8, 10))}`;

/**
 * The company's report a reader speaks about: the newer of its latest brief and the calendar's reported row (a company
 * outside the brief producer's list has only the calendar), within REPORT_HEAD_DAYS for the calendar one. null without one.
 */
export function reportOf({ symbol, briefs = null, calendar = null, nowMs = Date.now() } = {}) {
  const brief = latestReportFor(briefs, symbol, { nowMs });
  const listed = calendarReportFor(calendar, symbol, { nowMs });
  if (!brief) return listed;
  return listed && listed.eventDate > String(brief.eventDate).slice(0, 10) ? listed : brief;
}

/**
 * The last session in one sentence, the move against its primary theme's members and its own market's index named in
 * words (the two values are the figures beside it): "12/2 -1.1%, 같은 소프트웨어/클라우드 종목들과 달리 내렸고 나스닥 100보다
 * 더 내렸습니다." One relation to both reads once.
 */
export function sessionSentence({ symbol, session, move, theme = null, index = null }) {
  if (!session || !Number.isFinite(move)) return NOTHING;
  const m = moveClaim(symbol, session, move);
  const relation = sessionRelation({ move, theme, index });
  return relation ? say(`{d} {m}, ${relation}습니다.`, { d: mdOf(session), m }) : say('{d} {m}', { d: mdOf(session), m });
}

const moveClaim = (symbol, session, move) => claim({ subject: `stock:${String(symbol || '').toUpperCase()}`, measure: 'change1d', asOf: session, figures: [{ value: move, unit: 'pct', basis: 'change1d', label: symbol }] });

// The move against its theme's members and its index, in words without figures ("같은 반도체 종목들과 나스닥 100보다 더
// 내렸"), the stem a sentence ends; '' without either.
function sessionRelation({ move, theme = null, index = null }) {
  const vs = (label, change) => { const stem = relationStem(move, change); return stem.startsWith('와') ? `${withAndParticle(label)}${stem.slice(1)}` : `${label}${stem}`; };
  const group = theme ? `같은 ${theme.label} 종목들` : '';
  const same = theme && index && relationStem(move, theme.change) === relationStem(move, index.change);
  const others = same ? [vs(`${withAndParticle(group)} ${index.label}`, index.change)] : [theme ? vs(group, theme.change) : null, index ? vs(index.label, index.change) : null].filter(Boolean);
  return others.join('고 ');
}

/**
 * Why the stock moved on `session`, in the order DESIGN §6.1-3 sets (a cause is data, never a guess):
 *   { kind: 'report', text, after } — the report explains or follows the session (reportCause);
 *   { kind: 'ledger', text }        — the move's own reported cause (moverCauses' Korean title, else the topic word);
 *   { kind: 'group', text, group }  — the move was its group's: the group's cause, or none ("뚜렷한 개별 소식 없이");
 *   { kind: 'event', text, route }  — the company event of that session that fits the move's side, its reports on 뉴스;
 *   each ledger kind with `clause`, the head's ending (move-reason.js reasonClause: "… 반도체 종목들보다 더 내렸습니다.");
 *   { kind: 'headline', text, link } — the Korean headline about the move the page matched (`headline`: { text, href, title });
 * or null: a missing cause is no line (DESIGN §1.6).
 */
export function stockCauseLine({ symbol, session, move = null, report = undefined, briefs = null, calendar = null, ledger = null, afterHours = null, headline = null, nowMs = Date.now() } = {}) {
  const sym = String(symbol || '').toUpperCase();
  if (!sym || !session) return null;
  const own = report === undefined ? reportOf({ symbol: sym, briefs, calendar, nowMs }) : report;
  const fromReport = own ? reportCause(own, session, { calendar, afterHours }) : null;
  if (fromReport) return { kind: 'report', ...fromReport };
  // The ledger's reason of the move, from its one owner (move-reason.js moveReason), only for the ledger's session of the
  // stock's own market: a Korean listing never reads the US session's reports (12/4 삼성전자 under a US story of 12/4).
  const market = marketOfSymbol(sym) === 'KR' ? 'kr' : 'us';
  if (ledger?.sessions?.[market] === session) {
    const attributed = market === 'us' ? moverCauses(ledger, session).get(sym) || null : null;
    const reason = moveReason(ledger, sym, { session, change: Number.isFinite(move) ? move : null, attributed });
    const delta = Number.isFinite(move) ? move : (ledger.facts || []).find((fact) => fact?.kind === 'stock-move' && fact.subjects?.[0] === sym && fact.date === session)?.change;
    const clause = reasonClause(reason, Number.isFinite(delta) ? DIRECTION(delta) : '');
    if (reason.kind === 'own' && reason.attributed) return { kind: 'ledger', text: reason.attributed.said.text, claims: reason.attributed.said.claims, clause };
    if (reason.kind === 'own') return { kind: 'ledger', text: reason.word, claims: [], clause };
    if (reason.kind === 'group') return { kind: 'group', text: reason.word, claims: [], clause, group: reason.group };
    if (reason.kind === 'event') return { kind: 'event', text: reason.word, claims: [], clause, route: 'market-news' };
  }
  return headline?.text && /[가-힣]/.test(headline.text) ? { kind: 'headline', text: headline.text, claims: [], link: headline.href ? { href: headline.href, title: headline.title || '' } : null } : null;
}

/**
 * What the report meant, in sentences (a brief or a calendar report within REPORT_HEAD_DAYS): the result in the one
 * wording, the guidance clause, the reaction when the head does not carry it, and when the price went against the numbers
 * that gap and the reported reason. `headline`: the page's matched headline about the reaction ({ title, href }).
 * 오늘's "왜" rows read this for a reporting company (`withReaction: false`, `figures` as their table needs).
 * @returns {{ text: string, claims: object[], link?: object }|null}
 */
export function stockReportRead(report, { afterHours = null, headline = null, withReaction = true, figures = true, row = null, history = [], nowMs = Date.now() } = {}) {
  if (!report) return null;
  const age = reportAgeDays(report.eventDate, report.symbol, nowMs);
  if (!(age >= 0 && age <= REPORT_HEAD_DAYS)) return null;
  const meaning = stockReportMeaning(report, { afterHours, withReaction, figures });
  const gap = report.kind === 'earnings' ? resultGap(report, { afterHours }) : NOTHING;
  const reason = report.kind === 'earnings' ? reportReason(report, { afterHours, headline }) : NOTHING;
  const ladder = !reason.text && gap.text ? ladderSaid(report, { row, history }) : NOTHING;
  const tail = sayJoin([gap, reason.text ? reason : ladder], '. ');
  const said = sayJoin([meaning || NOTHING, tail.text ? say('{t}.', { t: tail }) : NOTHING], ' ');
  // The parts a head picks from: the result sentence, and the gap with its reported (or measured) reason.
  const why = reason.text ? reason : ladder;
  const verdict = gap.text ? (why.text ? say('{g}, {w}.', { g: resultGap(report, { afterHours, stem: true }), w: why }) : say('{g}.', { g: gap })) : NOTHING;
  return said.text ? { ...said, result: meaning || NOTHING, verdict, plain: resultPlain(report, { figures: false }), ...(reason.link ? { link: reason.link } : {}) } : null;
}

// With no reported reason, the measured rung of the reaction ladder (earnings-cells.js reactionRead) that explains a move
// against the numbers: the run-up into the report, or the market moving the same way that day. Nothing else is said.
function ladderSaid(brief, { row, history }) {
  const read = reactionRead(brief, { row, history });
  const step = (id) => read?.steps?.find((item) => item.id === id && item.hit);
  if (read?.kind === 'priced-in' && step('run-up')) return say('{v} 올라 있어 기대가 이미 높았습니다', { v: step('run-up').value });
  if (read?.kind === 'with-market' && step('market')) return say('같은 날 {v}로 시장도 같은 쪽으로 움직였습니다', { v: step('market').value });
  return NOTHING;
}

/**
 * What to check next, with the theme's month as context: "소프트웨어/클라우드 테마 3/2까지 한 달(12종목 중앙값) -15.1%입니다.
 * 다음에 볼 것: 첫 정규장 종가, 증권사 이익 추정치 수정, 다음 실적 3/3(화) 장 마감 후 · 한국 3/4(수) 아침."
 * `due`: earnings-schedule.js reportDueFor; `month`: stock-session-tie.js themeMonthMove; `later`: laterIndexMove.
 */
export function nextCheck({ symbol, session = null, report = null, due = null, month = null, later = null, nowMs = Date.now() } = {}) {
  const sym = String(symbol || '').toUpperCase();
  const context = [];
  if (later) context.push(say('{d} {l} {p}였습니다', { d: shortDate(later.date), l: withTopicParticle(later.label), p: claim({ subject: later.id, measure: 'change1d', asOf: later.date, figures: [{ value: later.change, unit: 'pct', basis: 'change1d', label: later.label }] }) }));
  // The month names its window the way the session tile does (display-names.js themeMedianName: "12/4 하루" beside
  // "11/5~12/4 한 달"), so the two medians are never read as one figure, nor as the rotation's 20 sessions.
  if (month) context.push(say('{l} {p}입니다', { l: themeMonthName(month, session, sym), p:claim({ subject: `theme:${month.id}`, measure: 'groupChange1m', asOf: session, figures: [{ value: month.change, unit: 'pct', basis: 'groupChange1m', label: `${month.label} 중앙값` }] }) }));
  const items = [];
  const age = report ? reportAgeDays(report.eventDate, sym, nowMs) : NaN;
  if (report?.kind === 'earnings' && age >= 0 && age <= REPORT_HEAD_DAYS) {
    const reaction = report.reaction;
    if (reaction?.basis === 'latest-trade' && !Number.isFinite(reaction.firstPct)) items.push('첫 정규장 종가');
    items.push('증권사 이익 추정치 수정');
  } else if (report?.kind === 'calendar' && age >= 0 && age <= REPORT_HEAD_DAYS) items.push('증권사 이익 추정치 수정');
  // A report within two weeks is part of what to check; a later one, and a report evening's wait, are 다음 실적's and 이번 실적's.
  const daysTo = due?.kind === 'next' ? -reportAgeDays(due.date, sym, nowMs) : NaN;
  if (daysTo >= 0 && daysTo <= REPORT_HEAD_DAYS) { const moment = earningsMoment(due); if (moment?.text) items.push(`다음 실적 ${moment.text}`); }
  const contextSaid = sayJoin(context.map((part) => say('{p}.', { p: part })), ' ');
  // The company's own watch list, not the day's one 다음 확인 (display-names.js WATCH_NAME).
  const check = items.length ? say(`${WATCH_NAME}: {i}.`, { i: items.join(', ') }) : NOTHING;
  const said = sayJoin([contextSaid, check], ' ');
  // `context` sits with the session's figures, `check` is its own line.
  return said.text ? { ...said, context: contextSaid, check } : null;
}

// The way is read off the printed move: -0.03% prints 0.0% and is 보합, never "0.0% 내렸습니다".
const DIRECTION = (move) => { const printed = Number(Number(move).toFixed(1)); return printed > 0 ? '올랐' : printed < 0 ? '내렸' : '보합이었'; };

/**
 * The view's head (DESIGN §6.1-1): two sentences at most, two figures at most, in ordinary words — what happened and why,
 * then what it means. The report after the session leads ("12/2 장 마감 뒤 실적, 장전 -9.0%입니다. 숫자는 예상보다
 * 좋았는데 주가는 내렸고, 보도는 다음 전망이 기대에 못 미쳤다고 전합니다."); a ledger cause names the day's reason
 * ("12/2 -3.2%, 의회 청문회·AI 칩 규제·조사 소식에 내렸습니다. 같은 반도체 종목들과 나스닥 100보다 더 내렸습니다.");
 * without a cause the session's move against its theme and index. `stamp`: the latest trade's minute, for the hover.
 * @returns {{ text: string, claims: object[], stamp?: string, usesSession: boolean }|null}
 */
export function stockHead({ symbol, session, move, cause = null, report = null, meaning = null, theme = null, index = null, later = null, valuation = '', awaiting = '', month = null }) {
  if (!session || !Number.isFinite(move)) return null;
  const m = moveClaim(symbol, session, move);
  const d = mdOf(session);
  const relation = sessionRelation({ move, theme, index });
  // What the report meant in one sentence: the gap with its reason, else the result in a word; without a report, the
  // market's move since the session (a Korean listing on a later KRX day).
  const plain = meaning?.plain;
  const reportDay = report?.eventDate ? shortDate(String(report.eventDate).slice(0, 10)) : '';
  const resultWord = plain?.good ? '예상보다 좋았습니다' : plain?.bad ? '예상에 못 미쳤습니다' : plain?.text ? '예상 수준이었습니다' : '';
  const laterSaid = later ? say('{d}에는 {l} {p} 움직였습니다.', { d: shortDate(later.date), l: withSubjectParticle(later.label), p: claim({ subject: later.id, measure: 'change1d', asOf: later.date, figures: [{ value: later.change, unit: 'pct', basis: 'change1d', label: later.label }] }) }) : NOTHING;
  // With neither a report nor a later market move, the head still says what it means: a report out since the session with
  // no figures yet (`awaiting`, "12/3(목) 장 시작 전"), else the multiple against its peers in words (stock-lens.js
  // peerValuationMeaning), else the theme's month when it leans one way (a company without a forward multiple).
  // The head keeps the US moment ("12/3(목) 장 시작 전"); the Korean clock is the next-report block's.
  const awaited = awaiting ? say('{w} 실적을 발표했습니다.', { w: String(awaiting).split(' · ')[0] }) : NOTHING;
  const monthSaid = month && Math.abs(month.change) >= 1
    ? say(`{l} {p}로, 업종 전체가 ${month.change < 0 ? '약한' : '강한'} 흐름입니다.`, { l: withTopicParticle(themeMonthName(month, session, symbol)), p: claim({ subject: `theme:${month.id}`, measure: 'groupChange1m', asOf: session, figures: [{ value: month.change, unit: 'pct', basis: 'groupChange1m', label: `${month.label} 중앙값` }] }) })
    : NOTHING;
  const second = meaning?.verdict?.text ? meaning.verdict : resultWord && reportDay ? say(`{d} 실적은 ${resultWord}`, { d: reportDay })
    : laterSaid.text ? laterSaid : awaited.text ? awaited : valuation ? say(valuation) : monthSaid;
  // hasMove / hasRelation: what of the session the head already says (the line under it says the rest).
  let first, hasMove = true, hasRelation = false, stamp, split = false;
  if (cause?.kind === 'report' && cause.after) {
    first = cause.move ? say('{l}을 냈고, {m}입니다.', { l: cause.label, m: cause.move }) : say('{l}을 발표했습니다.', { l: cause.label });
    hasMove = false;
    stamp = cause.stamp;
  } else if (cause?.kind === 'report') {
    first = say('{d} {m}, {l}에 대한 첫 반응입니다.', { d, m, l: cause.label });
  } else if (cause && cause.kind !== 'headline') {
    const c = { text: cause.text, claims: cause.claims || [] };
    // The ledger's reason ends the sentence in its own words (move-reason.js reasonClause): "12/4 -7.8%, 오픈AI 매출 부진
    // 보도에 반도체 종목들보다 더 내렸습니다." — a group reason already says how the move compares.
    const named = cause.clause ? say(`{d} {m}, ${cause.clause}`, { d, m }) : say(`{d} {m}, {c} 소식에 ${DIRECTION(move)}습니다.`, { d, m, c });
    // A long cause leaves the head to the move and is the next sentence (the head is at most HEAD_MAX_CHARS).
    split = !fitsHead(named.text);
    first = split ? sayJoin([say(`{d} {m} ${DIRECTION(move)}습니다.`, { d, m }), cause.clause ? say(cause.clause) : say('{c} 소식이 있었습니다.', { c })], ' ') : named;
    if (cause.kind === 'group') hasRelation = true;
    // A cause and its relation say what happened and how it compares; the valuation stays the strip's.
    if (!split && cause.kind !== 'group' && (!second.text || second.text === valuation || second === monthSaid) && relation) return { ...sayJoin([first, say(`${relation}습니다.`)], ' '), hasMove: true, hasRelation: true, usedLater: false, usedValuation: false };
  } else {
    // The move and how it compares with its theme and its index; a comparison too long for one head sentence follows the
    // move as its own sentence.
    const joined = relation ? say(`{d} {m}, ${relation}습니다.`, { d, m }) : say(`{d} {m} ${DIRECTION(move)}습니다.`, { d, m });
    split = !fitsHead(joined.text);
    first = split ? sayJoin([say(`{d} {m} ${DIRECTION(move)}습니다.`, { d, m }), say(`${relation}습니다.`)], ' ') : joined;
    hasRelation = true;
  }
  // A split first sentence already makes the head's two sentences; the meaning sentence is then left to the lines under it.
  const spoken = split ? NOTHING : second;
  const said = sayJoin([first, spoken.text ? say('{s}', { s: spoken }) : NOTHING], ' ');
  return { ...said, hasMove, hasRelation: hasRelation || !relation, relation: relation ? say(`${relation}습니다.`) : NOTHING, usedLater: spoken === laterSaid && !!laterSaid.text,
    usedValuation: !!valuation && spoken.text === valuation, usedAwaiting: spoken === awaited && !!awaited.text, usedMonth: spoken === monthSaid && !!monthSaid.text, ...(stamp ? { stamp } : {}) };
}

/**
 * The head's three clauses for one stock. `tie`: stock-session-tie.js stockSessionTie (theme, index, month, later);
 * `headline`: the page's Korean headline about the session's move ({ text, href, title }); `reportHeadline`: the matched
 * headline about the report's reaction ({ title, href }) the reason rule reads.
 * `head`: stockHead, the two sentences the view opens with; the rest are the lines under it. `valuation`: the peer place in
 * words (stock-lens.js peerValuationMeaning), the head's second sentence when nothing else speaks.
 * @returns {{ head: object|null, event: object, session: object, cause: object|null, meaning: object|null, next: object|null, report: object|null }|null}
 */
export function stockReadLead({ symbol, row = null, tie = null, history = [], briefs = null, calendar = null, ledger = null, afterHours = null, headline = null, reportHeadline = null, due = null, dueShown = false, valuation = '', nowMs = Date.now() } = {}) {
  const sym = String(symbol || '').toUpperCase();
  const session = String(row?.factorSessionDate || '').slice(0, 10);
  const move = Number(row?.ret1d);
  if (!sym || !session || !Number.isFinite(move)) return null;
  const parts = tie?.parts || {};
  const report = reportOf({ symbol: sym, briefs, calendar, nowMs });
  const sessionSaid = sessionSentence({ symbol: sym, session, move, theme: parts.theme, index: parts.index });
  const cause = stockCauseLine({ symbol: sym, session, move, report, briefs, calendar, ledger, afterHours, headline, nowMs });
  // The head already says the reaction when the report is the session's cause (its own move or the trade since).
  const meaning = stockReportRead(report, { afterHours, headline: reportHeadline, withReaction: cause?.kind !== 'report', figures: true, row, history, nowMs });
  // A report after the session is what happened since: it leads, and the session's sentence follows it.
  const event = cause?.kind === 'report' && cause.after ? cause : sessionSaid;
  const awaiting = due?.kind === 'awaiting' ? earningsMoment(due)?.passed || '' : '';
  const head = stockHead({ symbol: sym, session, move, cause, report, meaning, theme: parts.theme, index: parts.index, later: parts.later, valuation, awaiting, month: parts.month });
  // `dueShown`: the page prints the next report in its own block (종목 다음 실적), so 다음 확인 does not repeat it.
  const next = nextCheck({ symbol: sym, session, report, due: dueShown ? null : due, month: head?.usedMonth ? null : parts.month, later: head?.usedLater ? null : parts.later, nowMs });
  return { head, event, session: sessionSaid, cause, meaning, next, report };
}

/**
 * 포트폴리오 head's second sentence: why the holding that moved the book most moved, without figures (its bar and row carry
 * them) — "NVDA는 의회 청문회·AI 칩 규제·조사 소식이 있었습니다.", "CRM은 12/2 장 마감 뒤 실적을 냈습니다."; '' for a
 * matched headline (its row links it) or no cause.
 */
export function holdingWhySentence(symbol, cause) {
  const who = withTopicParticle(String(symbol || '').toUpperCase().replace(/\.K[SQ]$/, ''));
  if (!cause?.text || cause.kind === 'headline') return '';
  if (cause.kind === 'report') return cause.label?.text ? `${who} ${cause.label.text}${cause.after ? '을 냈습니다.' : '에 첫 반응한 날이었습니다.'}` : '';
  // The ledger's reason in its own clause ("NVDA는 오픈AI 매출 부진 보도에 반도체 종목들보다 더 내렸습니다.").
  if (cause.clause) return `${who} ${cause.clause}`;
  return `${who} ${cause.text} 소식이 있었습니다.`;
}

/** A holding row's line: the move and the cause (stockCauseLine), "12/2 -3.2% 의회 청문회·AI 칩 규제·조사"; null without a cause. */
export function holdingCauseText({ session, move, cause }) {
  if (!cause?.text) return null;
  if (cause.kind === 'report' && cause.after) return cause.text;
  return Number.isFinite(move) && session ? `${mdOf(session)} ${signedText(move, 1, '%')} ${cause.text}` : cause.text;
}
