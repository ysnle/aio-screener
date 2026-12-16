// 재무 공시's three questions answered by rule, so the page says what its numbers mean with the AI reading empty
// (DESIGN §6.1-1): 건전한가 (the filed year's margin, free cash and debt: analysis-read.js buildMarginCashRead, and the cash
// behind the earnings: earnings-quality.js cashRatioOf), 비싼가 (the forward PER among named theme peers: stock-lens.js
// buildPeerStrengths, and a one-off quarter inside the trailing PER: quarter-read.js oneOffInTrailing) and 이번 실적은 좋았나
// (the latest report in the one result wording: stock-report-tie.js resultPlain, its cash rows, and the price's answer).
// Each verdict is { id, question, word, tone, said }; a question whose inputs are missing is left out. Pure.
import { claim, say, sayJoin, NOTHING, periodId } from '../shared/claim.js';
import { resultPlain, resultGap, reportReason } from '../entity/stock-report-tie.js';
import { summaryRows } from '../briefing/earnings-summary.js';
import { cashRatioOf, CASH_RATIO_LOW } from './earnings-quality.js';
import { oneOffInTrailing } from './quarter-read.js';
import { shortDate } from '../content/date-labels.js';
import { readRowNumber } from '../../data/contracts/screener.js';

export const VERDICT_QUESTIONS = Object.freeze({ health: '건전한가', price: '비싼가', report: '이번 실적은 좋았나' });
/** Net debt (long-term debt above cash) up to this many years of free cash reads as carried by the business. */
export const DEBT_YEARS_CARRIED = 3;
/** A report's operating or free cash flow down at least this much (%) on the year is named beside a good result. */
export const REPORT_CASH_DROP_PCT = 10;

function healthVerdict(symbol, marginCash, history) {
  if (marginCash?.state !== 'ready') return null;
  const net = marginCash.ladder?.find((step) => step.id === 'net')?.value;
  const fcf = marginCash.capital?.fcf;
  if (!Number.isFinite(net) || !Number.isFinite(fcf)) return null;
  const subject = `filer:${symbol}`, end = marginCash.periodEnd, period = periodId('FY', end);
  const fig = (measure, value, unit, label, digits) => claim({ subject, measure, asOf: end, figures: [{ value, unit, basis: measure, label, period, ...(digits != null ? { digits } : {}) }] });
  const gap = Number.isFinite(marginCash.cash?.net) ? marginCash.cash.net : null;
  const debtYears = gap != null && gap < 0 && fcf > 0 ? -gap / fcf : null;
  const latest = [...(history || [])].filter((year) => year?.periodEnd === end)[0] || null;
  const ratio = latest ? cashRatioOf(latest) : null;
  const thinCash = ratio != null && ratio < CASH_RATIO_LOW;
  const returned = marginCash.capital?.returned;
  const overReturned = fcf > 0 && Number.isFinite(returned) && returned > fcf;
  const sound = net > 0 && fcf > 0 && (debtYears == null || debtYears <= DEBT_YEARS_CARRIED) && !thinCash;
  const weak = net <= 0 && fcf <= 0;
  const parts = [
    net > 0 ? say('매출의 {m}가 순이익으로 남고', { m: fig('netMargin', net, 'share', '순이익률') }) : say(net < 0 ? '순손실이 났고' : '순이익은 없지만 손실도 없고', {}),
    fcf === 0 ? say('영업현금흐름과 설비투자액이 같습니다', {})
      : fcf > 0 ? say('영업현금흐름에서 설비투자액을 뺀 금액은 {f}입니다', { f: fig('freeCashFlow', fcf, 'usd', '잉여현금흐름') }) : say('영업현금흐름에서 설비투자를 빼면 {f}가 부족합니다', { f: fig('freeCashFlow', -fcf, 'usd', '잉여현금 유출') })
  ];
  const tail = [];
  const funds = marginCash.cash?.shortTermInvestments > 0 ? '현금과 단기투자자산의 합계' : '현금';
  if (gap === 0) tail.push(say('장기부채는 {funds} 규모와 같습니다', { funds }));
  else if (gap > 0) tail.push(say('{funds} 규모가 장기부채보다 {n} 큽니다', { funds, n: fig('netCash', gap, 'usd', '순현금') }));
  else if (debtYears != null) tail.push(debtYears < 1 ? say('장기부채가 {funds}보다 {n} 많지만 한 해 남는 현금보다 적습니다', { funds, n: fig('netDebt', -gap, 'usd', '순부채') })
    : say('장기부채가 {funds}보다 {n} 많아, 한 해 잉여현금흐름의 {y}치입니다', { funds, n: fig('netDebt', -gap, 'usd', '순부채'), y: fig('netDebtYears', debtYears, 'years', '순부채 ÷ 잉여현금', 1) }));
  if (thinCash) tail.push(say('들어온 현금이 장부 이익보다 적습니다(영업현금흐름 ÷ 순이익 {r})', { r: fig('cashRatio', ratio, 'ratio', '영업현금흐름 ÷ 순이익') }));
  if (overReturned) tail.push(say('남은 현금보다 많은 {r}를 자사주 매입·배당에 썼습니다', { r: fig('shareholderReturn', returned, 'usd', '주주환원') }));
  const said = sayJoin([say('{a}, {b}.', { a: parts[0], b: parts[1] }), ...tail.map((part) => say('{p}.', { p: part }))], ' ');
  return { id: 'health', question: VERDICT_QUESTIONS.health, word: sound ? '튼튼한 편' : weak ? '약한 편' : '살펴볼 점 있음', tone: sound ? 'favorable' : weak ? 'burden' : 'neutral',
    said: say('{l} {s}', { l: marginCash.label ? `${marginCash.label} 회계연도,` : '', s: said }) };
}

function priceVerdict(symbol, { strengths, row, quarters, peakEarnings }) {
  const pe = strengths?.facts?.find((fact) => fact.id === 'fwdPe');
  if (!pe) return null;
  const subject = `stock:${symbol}`;
  const multiple = (measure, value, label) => claim({ subject, measure, figures: [{ value, unit: 'x', basis: measure, label }] });
  const peers = Math.max(0, pe.n - 1);
  const relation = pe.vsMedian > 0 ? '보다 낮습니다' : pe.vsMedian < 0 ? '보다 높습니다' : '과 같습니다';
  const said = [say('앞으로 1년 예상 이익 대비 주가(Forward PER)가 {v}로, 예상 이익이 나온 같은 업종 다른 {n} 회사의 중앙값 {m}{s}', { v: multiple('forwardPe', pe.value, 'Forward PER'), n: claim({ subject, measure: 'peerCount', figures: [{ value: peers, unit: 'count', basis: 'peerCount', label: '동종 회사 수' }] }), m: multiple('peerForwardPeMedian', pe.median, '동종 중앙값'), s: relation })];
  if (peakEarnings && pe.vsMedian > 0) said.push(say('다만 예상 이익이 정점에 가까울 수 있어 낮은 배수를 싸다고 읽지 않습니다'));
  // The trailing PER sums the last four filed quarters; a one-off quarter inside them makes it look lower than the business.
  const trailing = readRowNumber(row, 'pe', 'display');
  const through = String(row?._valuationPeEarningsThrough || row?.peEarningsThrough || '').slice(0, 10);
  const inside = Number.isFinite(trailing) && trailing > 0 ? oneOffInTrailing(quarters, through) : null;
  if (inside) said.push(say('최근 4개 분기 PER {p}는 일회성 이익이 섞인 {q} 분기를 포함해 실제보다 낮게 보입니다', { p: multiple('trailingPe', trailing, '최근 4개 분기 PER'), q: inside.label }));
  const word = peakEarnings && pe.vsMedian > 0 ? '판단 보류' : pe.vsMedian > 0 ? '동종보다 싼 편' : pe.vsMedian < 0 ? '동종보다 비싼 편' : '동종과 비슷';
  return { id: 'price', question: VERDICT_QUESTIONS.price, word, tone: word === '동종보다 싼 편' ? 'favorable' : word === '동종보다 비싼 편' ? 'burden' : 'neutral',
    said: sayJoin(said.map((part) => say('{p}.', { p: part })), ' ') };
}

// The report's cash row down at least REPORT_CASH_DROP_PCT on the year, or null.
const cashDropRow = (report) => (report?.kind === 'earnings' ? summaryRows(report).find((item) => ['operating_cash_flow', 'free_cash_flow'].includes(item.metric) && item.yoy && item.yoy.figures[0].value <= -REPORT_CASH_DROP_PCT) || null : null);

/** "다만 영업현금흐름이 1년 전 대비 -29%입니다." beside a report whose cash fell on the year; NOTHING otherwise. */
export function reportCashSaid(report) {
  const row = cashDropRow(report);
  return row ? say('다만 {l}이 1년 전 대비 {p}입니다.', { l: row.label, p: row.yoy }) : NOTHING;
}

function reportVerdict(report, { afterHours }) {
  if (!report) return null;
  const result = resultPlain(report);
  if (!result.text) return null;
  // A good result beside cash that fell on the year (CRM 12/2: operating cash flow -29%) is not read as a clean quarter.
  const cashRow = cashDropRow(report);
  const gap = report.kind === 'earnings' ? resultGap(report, { afterHours }) : NOTHING;
  const reason = gap.text ? reportReason(report, { afterHours }) : NOTHING;
  const inline = !result.good && !result.bad;
  const word = result.bad ? '기대에 못 미침' : result.good && !cashRow && !gap.text ? '좋았음' : result.good ? '엇갈림' : inline ? '예상 수준' : '엇갈림';
  const said = sayJoin([
    say('{d} 실적: {r}.', { d: shortDate(report.eventDate), r: { text: result.text, claims: result.claims } }),
    reportCashSaid(report),
    gap.text ? say('{g}.', { g: gap }) : NOTHING,
    reason.text ? say('{r}.', { r: reason }) : NOTHING
  ], ' ');
  return { id: 'report', question: VERDICT_QUESTIONS.report, word, tone: word === '좋았음' ? 'favorable' : word === '기대에 못 미침' ? 'burden' : 'neutral', said, ...(reason.link ? { link: reason.link } : {}) };
}

// Each verdict word as a clause of the head sentence, [joined form, final form]; '판단 보류' has none. Every combination of the
// three stays within HEAD_MAX_CHARS (content/head-sentence.js): the hedge '편' is the verdict word's, not repeated per clause.
const VERDICT_HEAD = Object.freeze({
  health: Object.freeze({ '튼튼한 편': ['재무는 튼튼하고', '재무는 튼튼합니다'], '약한 편': ['재무는 약하고', '재무는 약합니다'], '살펴볼 점 있음': ['재무는 살펴볼 점이 있고', '재무는 살펴볼 점이 있습니다'] }),
  price: Object.freeze({ '동종보다 싼 편': ['값은 동종보다 싸고', '값은 동종보다 쌉니다'], '동종보다 비싼 편': ['값은 동종보다 비싸고', '값은 동종보다 비쌉니다'], '동종과 비슷': ['값은 동종과 비슷하고', '값은 동종과 비슷합니다'] }),
  report: Object.freeze({ '좋았음': ['실적은 좋았고', '실적은 좋았습니다'], '기대에 못 미침': ['실적은 기대에 못 미쳤고', '실적은 기대에 못 미쳤습니다'], '엇갈림': ['실적은 엇갈렸고', '실적은 엇갈렸습니다'], '예상 수준': ['실적은 예상 수준이고', '실적은 예상 수준입니다'] })
});
export const VERDICT_HEAD_WORDS = VERDICT_HEAD;

/** The three verdict words in one sentence ("재무는 튼튼하고, 값은 동종보다 싸고, 실적은 엇갈렸습니다."), or ''. */
export function verdictHead(verdicts = []) {
  const clauses = verdicts.map((verdict) => VERDICT_HEAD[verdict.id]?.[verdict.word]).filter(Boolean);
  return clauses.length ? `${clauses.map((forms, index) => forms[index === clauses.length - 1 ? 1 : 0]).join(', ')}.` : '';
}

/**
 * The three verdicts in reading order (건전한가, 비싼가, 이번 실적은 좋았나), each present only with its inputs.
 * `marginCash`: analysis-read.js buildMarginCashRead; `history`: the filed years; `strengths`: stock-lens.js
 * buildPeerStrengths; `row`: the screener row (its trailing PER); `quarters`: parseQuarterHistory; `report`:
 * stock-read-lead.js reportOf; `peakEarnings`: consensus-read.js peakEarningsCaution.
 */
export function fundamentalVerdicts({ symbol, marginCash = null, history = [], strengths = null, row = null, quarters = [], report = null, peakEarnings = false, afterHours = null } = {}) {
  const sym = String(symbol || '').toUpperCase();
  if (!sym) return [];
  return [healthVerdict(sym, marginCash, history), priceVerdict(sym, { strengths, row, quarters, peakEarnings }), reportVerdict(report, { afterHours })].filter(Boolean);
}
