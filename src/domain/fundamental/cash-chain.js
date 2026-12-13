// 현금 사슬 (재무 공시 ② 현금 사슬 카드): the annual filings read as one chain — operating cash → capital spending → free
// cash → share count → cash left. Three rule readings, each one fixed state word with its figures as claims on the filer:
//   fcfBridge — the change in free cash flow from the adjacent fiscal year split into its operating-cash part and its
//               capital-spending part, named by the larger part: a capex cut at least as large as the improvement is
//               always "투자 삭감" (2019218761770045646); read the other way, a fall carried by more spending (2115574525718860249).
//   dilution  — the split-adjusted share count's yearly pace beside revenue per share's: shares growing faster than revenue
//               (revenue per share falling) is dilution outrunning growth (2025626195421749605); a pace past
//               CASH_CHAIN.heavyDilutionPct is weighed even when revenue per share rises (2049101366602146031).
//   runway    — a filer with a net loss and negative free cash flow: cash (and short-term investments when reported) ÷ that
//               year's free-cash outflow, in years (2016227595788939473). No cash column, no runway.
// Facts, words and claims only; the sentence reading them is the AI's.
import { finiteFact as finite, isPriorAnnualPeriod } from './period.js';
import { periodId, say } from '../shared/claim.js';
import { filerClaim, shareSplitBreaks } from './fiscal-read.js';

export const CASH_CHAIN = Object.freeze({
  /** 2049101366602146031: a share count growing more than this a year (CAGR, %) is dilution to weigh. */
  heavyDilutionPct: 5,
  /** A yearly share-count pace inside this band (%) reads as unchanged. */
  flatSharesPct: 0.5
});
export const FCF_BRIDGE_STATES = Object.freeze({ 'capex-cut': '주로 투자 삭감으로 개선', operating: '주로 영업현금 증가로 개선', 'capex-up': '주로 투자 확대로 감소',
  'operating-down': '주로 영업현금 감소로 감소', flat: '변화 없음' });
export const DILUTION_STATES = Object.freeze({ shrinking: '주식 수 감소', flat: '주식 수 거의 그대로', outpaced: '희석이 성장보다 빠름',
  heavy: '성장이 앞서지만 희석이 큼', covered: '성장이 희석보다 빠름' });
export const RUNWAY_STATE = '적자에 잉여현금 유출';
const TONE = Object.freeze({ 'capex-cut': 'neutral', operating: 'favorable', 'capex-up': 'neutral', 'operating-down': 'burden', flat: 'neutral',
  shrinking: 'favorable', outpaced: 'burden', heavy: 'burden', covered: 'neutral' });

/** The three rules as written conventions, for the method fold. */
export function cashChainMethod() {
  const C = CASH_CHAIN;
  return [`잉여현금흐름 변화는 직전 회계연도 대비 영업현금흐름 변화와 설비투자 변화로 나누고, 둘 중 큰 쪽으로 이름을 붙입니다. 설비투자 감소액이 개선액 이상이면 언제나 '${FCF_BRIDGE_STATES['capex-cut']}'입니다.`,
    `희석은 분할로 보이는 해를 뺀 주식 수의 연평균 변화와 주당 매출의 연평균 변화를 나란히 봅니다. 주당 매출이 줄면 '${DILUTION_STATES.outpaced}', 주식 수가 연 ${C.heavyDilutionPct}%를 넘게 늘면 '${DILUTION_STATES.heavy}', 연 ±${C.flatSharesPct}% 안이면 '${DILUTION_STATES.flat}'입니다.`,
    '현금이 버티는 기간은 순손실이면서 잉여현금흐름이 마이너스인 해에만 계산합니다. 그 해 말의 현금(단기투자가 공시되면 더함) ÷ 그 해의 잉여현금 유출이며, 새 조달·차입은 넣지 않습니다.'];
}

const fig = (value, unit, basis, label, period, more = {}) => ({ value, unit, basis, label, period, ...more });
const fy = (year) => periodId('FY', year.periodEnd);

/** { state, label, tone, fcf, fcfPrior, ocfChange, capexChange, fcfChange, claim } or null without two adjacent years of both flows. */
export function fcfBridge(history = [], symbol = '') {
  const latest = history.at(-1); const prior = history.at(-2);
  if (!isPriorAnnualPeriod(latest, prior)) return null;
  const [ocf, capex, ocfPrior, capexPrior] = [finite(latest.operatingCashFlow), finite(latest.capex), finite(prior.operatingCashFlow), finite(prior.capex)];
  if ([ocf, capex, ocfPrior, capexPrior].some((value) => value == null)) return null;
  const fcf = ocf - capex; const fcfPrior = ocfPrior - capexPrior;
  const ocfChange = ocf - ocfPrior; const capexChange = capex - capexPrior; const fcfChange = fcf - fcfPrior;
  // The larger of the two parts names the change: a cut at least as large as the improvement (the post's line) always is.
  const state = fcfChange > 0 ? (-capexChange >= ocfChange ? 'capex-cut' : 'operating') : fcfChange < 0 ? (capexChange >= -ocfChange ? 'capex-up' : 'operating-down') : 'flat';
  const now = fy(latest); const then = fy(prior);
  const said = filerClaim(symbol)('fcfBridge', [fig(fcf, 'usd', 'fcf', '잉여현금흐름', now), fig(fcfPrior, 'usd', 'fcf', '전년', then),
    fig(ocfChange, 'usdChange', 'ocfChange', '영업현금흐름', now, { against: then }), fig(capexChange, 'usdChange', 'capexChange', '설비투자', now, { against: then })], { compare: { across: [now, then] } });
  return { state, label: FCF_BRIDGE_STATES[state], tone: TONE[state], fcf, fcfPrior, ocfChange, capexChange, fcfChange, claim: said };
}

/** { state, label, tone, span, change, sharesCagr, perShareCagr, claim } over the years with revenue and a share count, split steps left out. */
export function dilutionRead(history = [], symbol = '', { splits = null } = {}) {
  const years = history.filter((year) => finite(year?.shares) > 0 && finite(year?.revenue) > 0);
  if (years.length < 2) return null;
  const breaks = new Set(shareSplitBreaks(years, { splits }));
  const factor = years.slice(1).reduce((product, year, k) => (breaks.has(year.periodEnd) ? product : product * year.shares / years[k].shares), 1);
  const first = years[0]; const last = years.at(-1);
  const exact = (Date.parse(last.periodEnd) - Date.parse(first.periodEnd)) / (365.25 * 86400000);
  const span = Math.round(exact);
  if (!(span >= 1)) return null;
  const sharesCagr = (factor ** (1 / exact) - 1) * 100;
  const perShareCagr = (((last.revenue / first.revenue) / factor) ** (1 / exact) - 1) * 100;
  const C = CASH_CHAIN;
  const state = sharesCagr <= -C.flatSharesPct ? 'shrinking' : sharesCagr < C.flatSharesPct ? 'flat'
    : perShareCagr < 0 ? 'outpaced' : sharesCagr > C.heavyDilutionPct ? 'heavy' : 'covered';
  const held = periodId('SPAN', last.periodEnd, first.periodEnd);
  const said = filerClaim(symbol)('shares', [fig(span, 'years', 'spanYears', '동안', held), fig((factor - 1) * 100, 'pct', 'sharesSplitAdjusted', '발행 주식 수', held),
    fig(sharesCagr, 'pct', 'sharesCagr', '연', held), fig(perShareCagr, 'pct', 'revenuePerShareCagr', '주당 매출', held)]);
  return { state, label: DILUTION_STATES[state], tone: TONE[state] || 'neutral', span, change: (factor - 1) * 100, sharesCagr, perShareCagr, splitSeen: breaks.size > 0, claim: said };
}

// The commitment layer (약정 층) of the latest filed year, read by the 2026-11-29 normalizer for US-GAAP filers
// (fiscal-read.js COMMITMENT_COLUMNS): what is contracted and not yet revenue, what the asset base costs each year, what
// the debt costs against operating income, and what was paid for acquisitions above their book value. Facts and plain
// ratios only — the sources give the measures (RPO ÷ annual revenue, 감가상각비 ÷ capex, 영업이익 ÷ 이자비용, 영업권 ÷
// 총자산) but no threshold this code can cite, so no row carries a state word.
export const COMMITMENT_NAMES = Object.freeze({ remainingPerformanceObligation: '남은 수행 의무', depreciationAmortization: '감가상각',
  interestExpense: '이자비용', goodwill: '영업권' });
/** The layer's method line for the card's fold. */
export const COMMITMENT_METHOD = '최근 회계연도 공시 그대로입니다. 남은 수행 의무 ÷ 연매출, 감가상각비 ÷ 설비투자, 영업이익 ÷ 이자비용, 영업권 ÷ 총자산을 비율로만 보이고 상태어는 붙이지 않습니다. 미국 회계기준(US-GAAP) 공시만 수집하며, 보험사는 이자보상을 계산하지 않습니다.';

/**
 * { state: 'pending' } before the filer's latest year was read with the commitment items; else { state: 'collected',
 * rows: [{ id, name, detail, value }], unreported: [names] } — a row per item the filer tagged, the untagged ones named.
 * `insurer`: no interest coverage (an insurer's or bank's interest is its business, not a cost of borrowing).
 */
export function commitmentRead(history = [], symbol = '', { insurer = false } = {}) {
  const latest = history.at(-1);
  if (!latest) return null;
  if (!latest.commitmentChain) return { state: 'pending', rows: [], unreported: [] };
  const filed = filerClaim(symbol); const now = fy(latest);
  const prior = history.at(-2);
  const rows = []; const unreported = [];
  const value = (field) => { const v = finite(latest[field]); if (v == null) unreported.push(COMMITMENT_NAMES[field]); return v; };
  const rpo = value('remainingPerformanceObligation');
  // Without positive revenue there is no ratio, but the filed amount is still a row (it was dropped without a trace).
  if (rpo > 0 && !(latest.revenue > 0)) {
    rows.push({ id: 'rpo', name: COMMITMENT_NAMES.remainingPerformanceObligation, detail: '계약했지만 아직 매출로 잡지 않은 금액',
      value: say('{c}, 매출이 없어 비율 없음', { c: filed('rpo', [fig(rpo, 'usd', 'remainingPerformanceObligation', '남은 수행 의무', now)]) }) });
  }
  if (rpo > 0 && latest.revenue > 0) {
    const before = isPriorAnnualPeriod(latest, prior) && prior.commitmentChain ? finite(prior.remainingPerformanceObligation) : null;
    const said = filed('rpo', [fig(rpo, 'usd', 'remainingPerformanceObligation', '남은 수행 의무', now), fig(rpo / latest.revenue, 'x', 'rpoToRevenue', '연매출의', now),
      ...(before > 0 ? [fig((rpo / before - 1) * 100, 'pct', 'remainingPerformanceObligation', '전년 대비', now, { against: fy(prior) })] : [])]);
    rows.push({ id: 'rpo', name: COMMITMENT_NAMES.remainingPerformanceObligation, detail: '계약했지만 아직 매출로 잡지 않은 금액',
      value: say(before > 0 ? '{c}, 연매출의 {c.1}, 전년 대비 {c.2}' : '{c}, 연매출의 {c.1}', { c: said }) });
  }
  const da = value('depreciationAmortization');
  const capex = finite(latest.capex);
  if (da > 0) {
    const said = filed('depreciation', [fig(da, 'usd', 'depreciationAmortization', '감가상각', now), ...(capex > 0 ? [fig(da / capex, 'x', 'depreciationToCapex', '설비투자의', now, { digits: 2 })] : [])]);
    rows.push({ id: 'depreciation', name: COMMITMENT_NAMES.depreciationAmortization, detail: capex > 0 ? '감가상각비 ÷ 설비투자' : null, value: say(capex > 0 ? '{c}, 설비투자의 {c.1}' : '{c}', { c: said }) });
  }
  if (!insurer) {
    const interest = value('interestExpense');
    const operating = finite(latest.operatingIncome);
    if (interest > 0) {
      const said = filed('interestCoverage', [fig(interest, 'usd', 'interestExpense', '이자비용', now), ...(operating > 0 ? [fig(operating / interest, 'x', 'interestCoverage', '영업이익 ÷ 이자비용', now)] : [])]);
      rows.push({ id: 'interest', name: COMMITMENT_NAMES.interestExpense, detail: operating > 0 ? '영업이익 ÷ 이자비용' : operating == null ? '영업이익이 공시 수집본에 없음' : null,
        value: say(operating > 0 ? '{c}, 이자보상 {c.1}' : operating < 0 ? '{c}, 영업손실이라 배율 없음' : operating === 0 ? '{c}, 영업이익 0이라 배율 없음' : '{c}', { c: said }) });
    }
  }
  const goodwill = value('goodwill');
  if (goodwill > 0 && finite(latest.totalAssets) > 0) {
    const said = filed('goodwill', [fig(goodwill, 'usd', 'goodwill', '영업권', now), fig(goodwill / latest.totalAssets * 100, 'share', 'goodwillToAssets', '총자산의', now)]);
    rows.push({ id: 'goodwill', name: COMMITMENT_NAMES.goodwill, detail: '인수 대가 중 장부 가치를 넘은 몫(무형자산 제외)', value: say('{c}, 총자산의 {c.1}', { c: said }) });
  }
  return { state: 'collected', rows, unreported };
}

/** { label, years, liquid, burn, claim } for a latest year with a net loss and negative free cash flow and a cash figure; else null. */
export function runwayRead(history = [], symbol = '') {
  const latest = history.at(-1);
  const [ocf, capex, cash] = [finite(latest?.operatingCashFlow), finite(latest?.capex), finite(latest?.cash)];
  if (!(finite(latest?.netIncome) < 0) || ocf == null || capex == null || cash == null || !(ocf - capex < 0)) return null;
  const investments = finite(latest.shortTermInvestments);
  const liquid = cash + (investments ?? 0);
  const burn = capex - ocf;
  // Cash at or below zero has no runway to divide out (a negative figure printed "약 -0.1년"): held with its reason.
  if (!(liquid > 0)) return { label: RUNWAY_STATE, years: null, liquid, burn, held: 'no-liquid', claim: null };
  const now = fy(latest);
  const said = filerClaim(symbol)('runway', [fig(liquid, 'usd', investments == null ? 'cash' : 'cashAndInvestments', investments == null ? '현금' : '현금·단기투자', now),
    fig(burn, 'usd', 'fcfOutflow', '잉여현금 유출', now), fig(liquid / burn, 'years', 'runwayYears', '약', now, { digits: 1 })]);
  return { label: RUNWAY_STATE, years: liquid / burn, liquid, burn, claim: said };
}
