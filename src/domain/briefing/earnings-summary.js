// One owner for a report's earnings analysis summary: what every face and the chat print about a quarter once its brief
// is in, so a face never carries a report's EPS and cash flow (MRVL) and nothing about the
// quarter's growth, its segments or what the week list had asked of it ("맞춤형 AI 칩 가이던스"). The summary reads only
// the brief's checked rows (the producer's quote check, quote-scale.js), the calendar's consensus and the price record:
//   - result: against the estimate, in the one wording (reaction-read.js resultSaid), after the read-time estimate fill;
//   - growth: the y/y and q/q the release prints for revenue and each segment (the brief's rows), or the change we
//     computed from the quote's own columns (the row's `computed`);
//   - margins as the release states them;
//   - guidance: the next quarter's revenue guidance midpoint against this quarter's revenue (computed here, basis named),
//     and against the next quarter's consensus only when the calendar holds that quarter's estimate — else "자료 없음";
//   - the reaction (event-briefs.js reportReaction);
//   - what the week list asked of the report (market-movers.js aheadWhy) and the brief's own answer; unanswered, no line.
// Shape: a small figure table (rows) and at most three read lines — the house rule "one visual + short reading".
// watched-outcome.js composes its one-line outcome from this module's parts; no reader composes its own.
import { say, sayJoin, claim, NOTHING } from '../shared/claim.js';
import { readNumber } from '../shared/number.js';
import { resultSaid, guidanceLabel, resultVerdict, guidanceTone, guidanceMidpoint, quarterRevenueFigure, isRevenueGuide, nextQuarterGuide, expectationSaid } from './reaction-read.js';
import { reportReaction, latestTradeWord, koreanReleaseText, figureWithEstimate, figureSurprise, consensusComparable } from './brief-read.js';
import { MOVER_BY_SYMBOL } from './market-movers.js';

const pct = (subject, measure, value, asOf, label, digits = 1) => claim({ subject, measure, asOf, figures: [{ value, unit: 'pct', basis: measure, label, digits }] });
const subjectOf = (brief) => `stock:${String(brief?.symbol || '').toUpperCase()}`;
const dayOf = (brief) => String(brief?.eventDate || '').slice(0, 10) || null;
// The guide's face name (src/domain/content/face-terms.js: 가이던스 → 회사 전망).
function quarterOutlook(row) {
  const range = /^between (\d+(?:\.\d+)?)% and (\d+(?:\.\d+)?)% in USD$/i.exec(row.value);
  if (range && /\bgrow(?:th)?\b/i.test(row.quote || '')) {
    return say('다음 분기 매출 성장률 전망(달러 기준) {lo}~{hi}%', { lo: range[1], hi: range[2] });
  }
  return say('다음 분기 매출 회사 전망 {v}', { v: releaseValue(row.value) });
}

/** The brief with the calendar estimate filled at read time (a brief assembled before its calendar row was read). */
export function filledBrief(stored, calendar = null) {
  if (!stored || !Array.isArray(stored.figures)) return stored;
  const day = dayOf(stored);
  const row = (Array.isArray(calendar?.earnings) ? calendar.earnings : []).find((item) => item?.symbol === stored.symbol && item.date === day) || null;
  if (!row || !consensusComparable({ form: stored.source?.title, currency: stored.reportingCurrency || null })) return stored;
  return { ...stored, figures: stored.figures.map((figure) => figureWithEstimate(figure, stored.figures, row)) };
}

// "전년 대비 75%", "전년 동기 대비 (9)%", "전분기 대비 22%" in a checked row; a parenthesised or 감소/줄 value is negative.
// A release row that states only its growth ("29% year-over-year", MDB Atlas) carries it in the English form.
const ENGLISH_CHANGE_RE = { yoy: /(\(?)([+-]?\d+(?:\.\d+)?)\s*\)?\s*%\s*\b(?:year[- ]over[- ]year|y\/y|yoy)\b()/i, qoq: /(\(?)([+-]?\d+(?:\.\d+)?)\s*\)?\s*%\s*\b(?:quarter[- ]over[- ]quarter|sequential(?:ly)?|q\/q|qoq)\b()/i };
const GROWTH_ONLY_RE = /^\s*\(?[+-]?\d+(?:\.\d+)?\s*\)?\s*%\s*\b(?:year[- ]over[- ]year|y\/y|yoy|quarter[- ]over[- ]quarter|q\/q|qoq)\s*$/i;
const CHANGE_RE = { yoy: /전년(?:\s*동기)?\s*대비\s*(\(?)\s*([+-]?\d+(?:\.\d+)?)\s*\)?\s*%(\s*\S{0,6})/, qoq: /전분기\s*대비\s*(\(?)\s*([+-]?\d+(?:\.\d+)?)\s*\)?\s*%(\s*\S{0,6})/ };
function changeOf(item, kind) {
  const text = `${item?.value || ''} ${item?.text || ''}`;
  const m = text.match(CHANGE_RE[kind]) || text.match(ENGLISH_CHANGE_RE[kind]);
  if (m) {
    const raw = Number(m[2]);
    const negative = m[1] === '(' || raw < 0 || /감소|줄|하락/.test(m[3] || '');
    return { value: negative ? -Math.abs(raw) : raw, digits: (m[2].split('.')[1] || '').length };
  }
  // A change we computed from the quote's own columns is unsigned in magnitude; the row's direction words sign it.
  const computed = kind === 'yoy' && Array.isArray(item?.computed) ? item.computed.find((row) => row?.basis === 'change') : null;
  if (!computed) return null;
  const [current, base] = (computed.from || []).map(Number);
  if (!Number.isFinite(current) || !Number.isFinite(base)) return null;
  return { value: current >= base ? Number(computed.value) : -Number(computed.value), digits: (String(computed.value).split('.')[1] || '').length };
}

const releaseValue = (value) => koreanReleaseText(String(value || '').split(/;\s*/)[0]);

/**
 * The figure table: revenue, each segment, the margins — { label, value, yoy, qoq } with the changes as claims (null
 * when the release gave none). At most six rows.
 */
export function summaryRows(brief) {
  const subject = subjectOf(brief), day = dayOf(brief);
  const figures = Array.isArray(brief?.figures) ? brief.figures : [];
  // The revenue and EPS rows carry their surprise (`est`), so a sentence above the table says the
  // meaning in words and the percentages sit here — the briefing line's comparison (figureSurprise), its print rule
  // (between 0.05% and 100%, else the word).
  const surprise = (item, label) => {
    if (item?.metric !== 'revenue' && item?.metric !== 'eps_diluted') return null;
    const read = figureSurprise(item, figures, { provisional: brief?.status === 'provisional' });
    if (!Number.isFinite(read?.pct)) return null;
    if (Math.abs(read.pct) > 100 || Math.abs(read.pct) < 0.05) return say(read.pct >= 1 ? '상회' : read.pct <= -1 ? '하회' : '부합');
    return say('{p}', { p: pct(subject, item.metric === 'revenue' ? 'revenueSurprise' : 'epsSurprise', read.pct, day, `${label} 예상 대비`) });
  };
  const row = (item, label) => {
    const yoy = changeOf(item, 'yoy'), qoq = changeOf(item, 'qoq');
    return { label, metric: item.metric || null, value: GROWTH_ONLY_RE.test(String(item.value || '')) ? '-' : releaseValue(item.value), est: surprise(item, label),
      yoy: yoy ? pct(subject, 'reportedYoY', yoy.value, day, `${label} 전년 대비`, yoy.digits) : null,
      qoq: qoq ? pct(subject, 'reportedQoQ', qoq.value, day, `${label} 전분기 대비`, qoq.digits) : null };
  };
  const out = [];
  // A withheld table amount (brief-figures.js) is not a face row; the brief's own block says it once beside the filing.
  const revenue = figures.find((figure) => figure?.metric === 'revenue' && !figure.withheld);
  if (revenue) out.push(row(revenue, '매출'));
  for (const detail of Array.isArray(brief?.details) ? brief.details : []) {
    if (!detail?.label || !detail.value) continue;
    // A segment outlook in the call belongs in the detailed commentary, not alongside actual quarter revenue.
    if (/\b(?:we (?:now )?(?:expect|forecast|anticipate|project)|is expected to|guidance for)\b/i.test(detail.quote || '') ||
        /(?:전망|예상|계획)(?:했|합|하고|하였|입니다)/.test(detail.text || '')) continue;
    // A qualitative English fragment has no amount to compare. Keep the release's Korean account when supplied.
    const entry = row(detail, String(detail.label).replace(/\s*\([^)]*\)/g, '').trim());
    if (/^[a-z ]+$/i.test(entry.value) && /[가-힣]/.test(detail.text || '')) entry.value = detail.text.trim();
    out.push(entry);
  }
  for (const margin of figures.filter((figure) => figure?.metric === 'margin')) out.push({ label: String(margin.label || '이익률').replace(/^\d분기\s*/, ''), value: koreanReleaseText(margin.value), yoy: null, qoq: null });
  // A release with no segment rows (CRM 12/2) fills the table to four from its other core figures: a second revenue line,
  // EPS (the compared one first), then operating and free cash flow — one row per metric.
  const core = [...figures.filter((figure) => figure?.metric === 'revenue' && figure !== revenue && !figure.withheld)];
  for (const metric of ['eps_diluted', 'operating_income', 'net_income', 'operating_cash_flow', 'free_cash_flow']) {
    const rows = figures.filter((figure) => figure?.metric === metric);
    const pick = rows.find((figure) => figure.estimate) || rows[0];
    if (pick) core.push(pick);
  }
  for (const figure of core) if (out.length < 4 && figure.label && figure.value) out.push(row(figure, String(figure.label).replace(/^\d분기\s*/, '')));
  return out.slice(0, 6);
}

export { guidanceMidpoint };

/**
 * Next quarter's revenue guidance: its midpoint against this quarter's reported revenue (ours, basis named), and against
 * the next quarter's consensus when the calendar holds a later report of the same company with a revenue estimate
 * (reaction-read.js nextQuarterGuide; without one, no comparison clause — never a verdict word).
 */
export function guidanceRead(brief, calendar = null) {
  const next = nextQuarterGuide(brief, calendar);
  const guide = next?.row || null;
  const annual = guide ? null : (Array.isArray(brief?.guidance) ? brief.guidance : []).find(isRevenueGuide);
  const subject = subjectOf(brief), day = dayOf(brief);
  if (!guide) return annual ? say('{l} {v}', { l: koreanReleaseText(annual.label), v: releaseValue(annual.value) }) : NOTHING;
  const mid = next.mid;
  const revenue = quarterRevenueFigure(brief);
  const reported = revenue ? guidanceMidpoint(String(revenue.value).split(/;\s*/)[0]) : null;
  const vsQuarter = mid && reported ? say('이번 분기 대비 {p}', { p: pct(subject, 'guidanceMidVsReported', (mid / reported - 1) * 100, day, '가이던스 중간값 / 이번 분기 매출') }) : NOTHING;
  return sayJoin([quarterOutlook(guide), vsQuarter, expectationSaid(next, subject, day)], ', ');
}

/** What the release said about next: the guidance label when the brief states a direction, else its first guidance row. */
export function guidanceSaid(brief) {
  const label = guidanceLabel(brief);
  if (label) return say(label);
  const quarter = nextQuarterGuide(brief);
  if (quarter && /revenues?|in USD/i.test(quarter.row.label + ' ' + quarter.row.value)) return quarterOutlook(quarter.row);
  const row = quarter?.row || (Array.isArray(brief?.guidance) ? brief.guidance : []).find((item) => item?.label && item.value);
  return row ? say(/가이던스|전망/.test(row.label) ? '{l} {v}' : '회사 전망 {l} {v}', { l: row.label, v: koreanReleaseText(row.value) }) : NOTHING;
}

/** The one reaction (event-briefs.js reportReaction): the first session's close once it is in, else the latest trade. */
export function reactionSaid(brief, afterHours, symbol = brief?.symbol, date = dayOf(brief)) {
  const reaction = reportReaction(brief?.reaction || null, afterHours, symbol, { reportDay: date });
  const subject = `stock:${String(symbol || '').toUpperCase()}`;
  if (reaction?.basis === 'close' && Number.isFinite(readNumber(reaction.firstPct))) return say('첫 거래일 {a}', { a: pct(subject, 'reportReactionFirst', Number(reaction.firstPct), date, symbol) });
  const last = readNumber(reaction?.extendedPct);
  return last == null ? NOTHING : say('{w} {a}', { w: latestTradeWord(reaction), a: pct(subject, 'afterHoursChange', last, date, symbol) });
}

/** Revenue's y/y as the release prints it, for the one-line outcome. */
export function growthSaid(brief) {
  const revenue = summaryRows(brief).find((row) => row.label === '매출');
  return revenue?.yoy ? say('매출 전년 대비 {g}', { g: revenue.yoy }) : NOTHING;
}

const GENERIC = new Set(['가이던스', '실적', '매출', '전망', '이익', '결과', '숫자', '발표']);
/** The subject of the week list's question ("맞춤형 AI 칩 가이던스가 … 보여 줍니다" → "맞춤형 AI 칩 가이던스"). */
export function questionSubject(why) {
  const m = String(why || '').match(/^(.+?)(?:가|이|은|는|와|과)\s/);
  return m ? m[1].trim() : '';
}
/**
 * The brief's own answer to the week list's question: the first checked row (segment, guidance, figure, call point,
 * reported reason) naming the question's subject words — at least two of them, or the one when it has one. null = none.
 */
export function questionAnswer(brief, why) {
  const words = questionSubject(why).split(/\s+/).filter((word) => word && !GENERIC.has(word));
  if (!words.length) return null;
  const need = Math.min(2, words.length);
  const rows = [...(brief?.details || []), ...(brief?.guidance || []), ...(brief?.figures || []), ...(brief?.callPoints?.points || []), ...(brief?.reasons?.points || [])];
  const has = (text, word) => (/^[A-Za-z]+$/.test(word) ? new RegExp(`\\b${word}\\b`, 'i').test(text) : text.includes(word));
  for (const row of rows) {
    const text = [row?.label, row?.value, row?.text].filter(Boolean).join(' ');
    if (words.filter((word) => has(text, word)).length >= need) return koreanReleaseText([row.label, row.value, row.text].filter(Boolean).join(' · '));
  }
  return null;
}

/** A reaction at least this large (%) against the result's direction is a gap the summary names. */
export const REACTION_GAP_PCT = 5;
/**
 * (CRM: a beat, "가이던스 상향" and -9% after hours with nothing between them): when the reaction runs against
 * the result — numbers beat with the outlook not weak and the price fell 5% or more, or numbers missed and it rose 5% or
 * more — one line names the gap with collected facts only: the reaction, the next quarter's revenue guide and whether an
 * expectation exists to hold it against, and the report about the move (news-picks.js headlineForCompany, the one
 * evidence rule) as a reported reason, never asserted as the cause. The reaction is the report's own (reportReaction):
 * MRVL's +6.0% regular session on 12/1 came before its after-close report and is not it.
 * @returns {{ said: object, move: number, report: object|null }|null}
 */
export function reactionGap(brief, { afterHours = null, calendar = null, reports = null } = {}) {
  if (brief?.kind !== 'earnings') return null;
  const day = dayOf(brief);
  const r = reportReaction(brief.reaction || null, afterHours, brief.symbol, { reportDay: day });
  const move = r?.basis === 'close' && readNumber(r.firstPct) != null ? readNumber(r.firstPct) : readNumber(r?.extendedPct);
  if (move == null) return null;
  const verdict = resultVerdict(brief.figures || [], { provisional: brief.status === 'provisional' });
  const sides = [verdict.revenue, verdict.eps];
  const good = sides.includes('beat') && !sides.includes('miss') && guidanceTone(brief) !== 'weak';
  const bad = sides.includes('miss') && !sides.includes('beat');
  if (!((good && move <= -REACTION_GAP_PCT) || (bad && move >= REACTION_GAP_PCT))) return null;
  const subject = subjectOf(brief);
  const reaction = reactionSaid(brief, afterHours, brief.symbol, day);
  const next = nextQuarterGuide(brief, calendar);
  const guide = next ? sayJoin([quarterOutlook(next.row), expectationSaid(next, subject, day)], ', ') : NOTHING;
  const lead = say('결과와 반대 방향의 반응: {r}.', { r: reaction });
  const said = sayJoin([lead, guide.text ? say('{g}.', { g: guide }) : NOTHING], ' ');
  const session = r?.firstDate || day;
  // The matcher comes with the reports (company-move.js sessionReports: news-picks.js headlineForCompany), so a face that
  // passes no reports (오늘's why rows) does not load the news readers.
  const report = typeof reports?.match === 'function' ? reports.match({ symbol: brief.symbol, name: reports.name || '', move, aliases: [brief.nameKo].filter(Boolean) }, { ...reports, session }) : null;
  // `lead`: the reaction sentence alone, for a reader that prints the guidance line beside it.
  return { said, lead, move, report };
}

/**
 * The earnings analysis summary of one brief: { symbol, rows, lines: [said] (≤3), question: { subject, answer } | null,
 * gap, said } — `said` the lines joined (with the gap line). null for a brief that is not a summarised earnings report.
 * @param {object} stored an event-briefs.json brief
 * @param {{ afterHours?: object|null, calendar?: object|null, why?: string|null, reports?: object|null }} [context]
 *   `why`: the week list's question, defaulting to the mover list's aheadWhy; `reports`: { news, telegram, signals, match } the
 *   page holds (company-move.js sessionReports, `match` its headline matcher) for the gap line's report
 */
export function earningsSummary(stored, { afterHours = null, calendar = null, why = null, reports = null } = {}) {
  if (stored?.kind !== 'earnings' || !['complete', 'partial', 'provisional'].includes(stored.status)) return null;
  const brief = filledBrief(stored, calendar);
  const day = dayOf(brief);
  const rows = summaryRows(brief);
  const result = sayJoin([resultSaid(brief, { asOf: day }), growthSaid(brief)], ', ');
  const guidance = guidanceRead(brief, calendar);
  const reaction = reactionSaid(brief, afterHours, brief.symbol, day);
  const asked = why ?? MOVER_BY_SYMBOL[brief.symbol]?.aheadWhy ?? null;
  const subject = asked ? questionSubject(asked) : '';
  const answer = subject ? questionAnswer(brief, asked) : null;
  const question = subject ? { subject, answer } : null;
  // An unanswered question stays off the face (DESIGN §6.1-8: no "자료 없음" line); `question` keeps it for the folds.
  const questionLine = question && answer ? say('{s}: {a}', { s: subject, a: answer }) : NOTHING;
  const lines = [result.text ? say('결과 {r}', { r: result }) : NOTHING, guidance, sayJoin([reaction.text ? say('주가 {r}', { r: reaction }) : NOTHING, questionLine], ' · ')].filter((line) => line.text);
  const gap = reactionGap(brief, { afterHours, calendar, reports });
  return { symbol: brief.symbol, name: brief.nameKo || brief.symbol, day, rows, lines, question, gap, said: sayJoin(gap ? [...lines, gap.said] : lines, ' / '),
    // The parts, for a reader that already prints the result and reaction elsewhere (종목's four cells).
    parts: { result, guidance, reaction, question: questionLine, gap: gap?.said || NOTHING } };
}

/** The figure table as plain cells for a reader that draws it: [[label, value, y/y, q/q]], '-' for a missing change. */
export function summaryTable(summary) {
  return (summary?.rows || []).map((row) => [row.label, row.value, row.yoy ? say('{g}', { g: row.yoy }).text : '-', row.qoq ? say('{g}', { g: row.qoq }).text : '-']);
}
