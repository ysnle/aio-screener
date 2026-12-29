import {
  isFiniteNumber,
  isIsoDay,
  type FinancialPeriod,
  type IsoDay,
} from '@aio/contracts';
import { THRESHOLDS } from '../rules/thresholds';

const DAY_MS = 86_400_000;

export interface SecScaleCheckInput {
  readonly reportingCurrency: string;
  readonly form?: string | null;
  readonly revenue: number | null;
  readonly netIncome: number | null;
  readonly sharesOutstanding: number | null;
  readonly sharesObservedAt: IsoDay | null;
  readonly fiscalPeriodEnd: IsoDay | null;
  readonly price?: number | null;
  readonly avgDailyDollarVolume?: number | null;
  readonly sharesCheckFlag?: string | null;
}

export interface SecScaleCheckResult {
  readonly scaleVerified: boolean;
  readonly priceRatioAllowed: boolean;
  readonly issues: readonly string[];
}

/**
 * SEC filing plausibility & scale-verification guard.
 * Prevents ADS ratio bugs (20-F), currency mismatches (EUR EPS × USD price),
 * stale cover-page shares (>400d gap), and subtotal revenues (net margin > 100%).
 */
export function checkSecScale(input: SecScaleCheckInput): SecScaleCheckResult {
  const F = THRESHOLDS.fundamental;
  const issues: string[] = [];

  if (input.sharesCheckFlag && !['consistent', 'ok'].includes(input.sharesCheckFlag)) {
    issues.push('shares_scale_mismatch');
  }

  if (input.reportingCurrency !== 'USD') {
    issues.push('reporting_currency_non_usd');
  }

  if (input.form && /^(20|40)-F(\/A)?$/i.test(input.form.trim())) {
    issues.push(input.form.startsWith('40') ? 'foreign_ordinary_share_form_40f' : 'foreign_ordinary_share_form_20f');
  }

  if (isFiniteNumber(input.revenue) && input.revenue > 0 && isFiniteNumber(input.netIncome)) {
    const marginPct = (input.netIncome / input.revenue) * 100;
    if (marginPct > F.marginHoldAbovePct) {
      issues.push('margin_above_100pct_subtotal_risk');
    }
  }

  if (isFiniteNumber(input.revenue) && input.revenue < 0) {
    issues.push('negative_revenue');
  }

  if (isFiniteNumber(input.sharesOutstanding) && input.sharesOutstanding <= 0) {
    issues.push('non_positive_shares');
  }

  if (input.sharesObservedAt && input.fiscalPeriodEnd) {
    const gapDays =
      Math.abs(Date.parse(`${input.sharesObservedAt}T00:00:00Z`) - Date.parse(`${input.fiscalPeriodEnd}T00:00:00Z`)) /
      DAY_MS;
    if (Number.isFinite(gapDays) && gapDays > F.sharesMaxGapDays) {
      issues.push('shares_period_gap_exceeds_400d');
    }
  }

  if (
    isFiniteNumber(input.price) &&
    input.price > 0 &&
    isFiniteNumber(input.sharesOutstanding) &&
    input.sharesOutstanding > 0 &&
    isFiniteNumber(input.avgDailyDollarVolume) &&
    input.avgDailyDollarVolume > 0
  ) {
    const impliedMcap = input.price * input.sharesOutstanding;
    const turnover = input.avgDailyDollarVolume / impliedMcap;
    if (turnover < F.turnoverBounds.min || turnover > F.turnoverBounds.max) {
      issues.push('implied_daily_turnover_out_of_bounds');
    }
  }

  const priceBlockers = new Set([
    'shares_scale_mismatch',
    'reporting_currency_non_usd',
    'foreign_ordinary_share_form_20f',
    'foreign_ordinary_share_form_40f',
    'shares_period_gap_exceeds_400d',
    'implied_daily_turnover_out_of_bounds',
    'non_positive_shares',
  ]);
  const priceRatioAllowed = !issues.some((issue) => priceBlockers.has(issue));
  return {
    scaleVerified: issues.length === 0,
    priceRatioAllowed,
    issues,
  };
}

/** Checks that two fiscal year ends are adjacent annual periods (~330 to ~400 calendar days apart). */
export function isPriorAnnualPeriod(latestEnd: string, priorEnd: string): boolean {
  if (!isIsoDay(latestEnd) || !isIsoDay(priorEnd)) return false;
  const diffDays =
    (Date.parse(`${latestEnd}T00:00:00Z`) - Date.parse(`${priorEnd}T00:00:00Z`)) / DAY_MS;
  return diffDays >= 330 && diffDays <= 400;
}

/** Sums 4 consecutive completed quarters into TTM; returns null on gaps, duplicates, or insufficient history. */
export function computeTtmFromQuarters(
  quarters: readonly FinancialPeriod[],
): { readonly periodEnd: IsoDay; readonly revenue: number | null; readonly netIncome: number | null; readonly operatingCashFlow: number | null; readonly capex: number | null; readonly fcf: number | null } | null {
  const valid = quarters
    .filter((q) => q.periodType === 'Q' && isIsoDay(q.periodEnd))
    .slice()
    .sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
  if (valid.length < 4) return null;
  const last4 = valid.slice(-4);
  for (let i = 1; i < last4.length; i += 1) {
    const prev = last4[i - 1];
    const curr = last4[i];
    if (!prev || !curr) return null;
    const gapDays =
      (Date.parse(`${curr.periodEnd}T00:00:00Z`) - Date.parse(`${prev.periodEnd}T00:00:00Z`)) / DAY_MS;
    if (gapDays < 70 || gapDays > 115) return null;
  }
  const sumStrict = (picker: (q: FinancialPeriod) => number | null): number | null => {
    let total = 0;
    for (const q of last4) {
      const v = picker(q);
      if (!isFiniteNumber(v)) return null;
      total += v;
    }
    return total;
  };
  const newest = last4[3];
  if (!newest) return null;
  const ocf = sumStrict((q) => q.operatingCashFlow);
  const capex = sumStrict((q) => q.capex);
  return {
    periodEnd: newest.periodEnd,
    revenue: sumStrict((q) => q.revenue),
    netIncome: sumStrict((q) => q.netIncome),
    operatingCashFlow: ocf,
    capex,
    fcf: ocf !== null && capex !== null ? ocf - capex : null,
  };
}

export function dcfValue(
  fcf: number,
  growth: number,
  discountRate: number,
  terminalGrowth: number,
  years: number = THRESHOLDS.fundamental.reverseDcf.defaultYears,
): number | null {
  if (
    !Number.isFinite(fcf) ||
    !Number.isFinite(growth) ||
    !Number.isFinite(discountRate) ||
    !Number.isFinite(terminalGrowth) ||
    !(discountRate > terminalGrowth) ||
    !(discountRate > -1) ||
    !(terminalGrowth > -1) ||
    !Number.isInteger(years) ||
    years <= 0 ||
    years > 100
  ) {
    return null;
  }
  let value = 0;
  let cash = fcf;
  for (let t = 1; t <= years; t += 1) {
    cash *= 1 + growth;
    value += cash / (1 + discountRate) ** t;
  }
  const terminalValue = (cash * (1 + terminalGrowth)) / (discountRate - terminalGrowth);
  return value + terminalValue / (1 + discountRate) ** years;
}

export interface ReverseDcfRequest {
  readonly fcf: number | null;
  readonly marketValue: number | null;
  readonly discountRate?: number;
  readonly terminalGrowth?: number;
  readonly years?: number;
  readonly financialKind?: 'operating' | 'lending' | 'insurer' | 'reit';
  readonly scaleVerified?: boolean;
}

export type ReverseDcfResult =
  | {
      readonly state: 'ready';
      readonly impliedGrowth: number;
      readonly discountRate: number;
      readonly terminalGrowth: number;
      readonly years: number;
    }
  | {
      readonly state: 'above_range' | 'below_range';
      readonly bound: number;
      readonly discountRate: number;
      readonly terminalGrowth: number;
      readonly years: number;
    }
  | {
      readonly state: 'fcf_negative' | 'invalid_inputs' | 'rate_below_terminal' | 'financial_excluded' | 'scale_mismatch';
      readonly reason: string;
    };

/**
 * Pure binary-search Reverse DCF solver.
 * Fails closed on negative/zero FCF, financial/REIT/insurer entities, scale mismatches,
 * non-positive market value, or discountRate <= terminalGrowth.
 */
export function solveReverseDcf(request: ReverseDcfRequest): ReverseDcfResult {
  const D = THRESHOLDS.fundamental.reverseDcf;
  if (request.financialKind && request.financialKind !== 'operating') {
    return { state: 'financial_excluded', reason: `Excluded entity kind: ${request.financialKind}` };
  }
  if (request.scaleVerified === false) {
    return { state: 'scale_mismatch', reason: 'SEC scale check failed' };
  }
  if (!isFiniteNumber(request.fcf) || !isFiniteNumber(request.marketValue) || request.marketValue <= 0) {
    return { state: 'invalid_inputs', reason: 'Positive market value and finite FCF required' };
  }
  if (request.fcf <= 0) {
    return { state: 'fcf_negative', reason: 'FCF <= 0 cannot be solved with positive DCF growth model' };
  }

  const discountRate = request.discountRate ?? D.defaultDiscountRate;
  const terminalGrowth = request.terminalGrowth ?? D.defaultTerminalGrowth;
  const years = request.years ?? D.defaultYears;

  if (
    !Number.isFinite(discountRate) ||
    !Number.isFinite(terminalGrowth) ||
    !(discountRate > terminalGrowth) ||
    !(discountRate > -1) ||
    !(terminalGrowth > -1)
  ) {
    return { state: 'rate_below_terminal', reason: 'Discount rate must strictly exceed terminal growth' };
  }
  if (!Number.isInteger(years) || years <= 0 || years > 100) {
    return { state: 'invalid_inputs', reason: 'Projection years must be a positive integer (1-100)' };
  }

  const f = (g: number): number | null => {
    const pv = dcfValue(request.fcf as number, g, discountRate, terminalGrowth, years);
    return pv === null ? null : pv - (request.marketValue as number);
  };

  let low: number = D.searchLow;
  let high: number = D.searchHigh;
  const fHigh = f(high);
  const fLow = f(low);
  if (fHigh === null || fLow === null) {
    return { state: 'invalid_inputs', reason: 'DCF evaluation failed' };
  }
  if (fHigh < 0) return { state: 'above_range', bound: high, discountRate, terminalGrowth, years };
  if (fLow > 0) return { state: 'below_range', bound: low, discountRate, terminalGrowth, years };

  for (let i = 0; i < D.iterations; i += 1) {
    const mid = (low + high) / 2;
    const fMid = f(mid);
    if (fMid === null) return { state: 'invalid_inputs', reason: 'DCF evaluation failed' };
    if (fMid > 0) high = mid;
    else low = mid;
  }

  return {
    state: 'ready',
    impliedGrowth: (low + high) / 2,
    discountRate,
    terminalGrowth,
    years,
  };
}

export interface DupontResult {
  readonly state: 'ready' | 'missing' | 'negative_equity' | 'non_positive_revenue';
  readonly basis: 'average' | 'year-end' | null;
  readonly netMargin: number | null;
  readonly assetTurnover: number | null;
  readonly equityMultiplier: number | null;
  readonly roe: number | null;
  readonly driver?: 'margin' | 'turnover' | 'leverage' | null;
}

/** DuPont 3-factor ROE decomposition: Net Margin × Asset Turnover × Equity Multiplier. */
export function computeDupont(
  latest: FinancialPeriod,
  prior?: FinancialPeriod | null,
): DupontResult {
  if (!isFiniteNumber(latest.revenue) || latest.revenue <= 0) {
    return { state: 'non_positive_revenue', basis: null, netMargin: null, assetTurnover: null, equityMultiplier: null, roe: null };
  }
  if (!isFiniteNumber(latest.netIncome) || !isFiniteNumber(latest.totalAssets) || latest.totalAssets <= 0 || !isFiniteNumber(latest.equity)) {
    return { state: 'missing', basis: null, netMargin: null, assetTurnover: null, equityMultiplier: null, roe: null };
  }
  if (latest.equity <= 0) {
    return { state: 'negative_equity', basis: null, netMargin: null, assetTurnover: null, equityMultiplier: null, roe: null };
  }

  const canAverage =
    prior !== null &&
    prior !== undefined &&
    isPriorAnnualPeriod(latest.periodEnd, prior.periodEnd) &&
    isFiniteNumber(prior.totalAssets) &&
    prior.totalAssets > 0 &&
    isFiniteNumber(prior.equity) &&
    prior.equity > 0;

  const assets = canAverage ? (latest.totalAssets + (prior.totalAssets as number)) / 2 : latest.totalAssets;
  const equity = canAverage ? (latest.equity + (prior.equity as number)) / 2 : latest.equity;

  const netMargin = latest.netIncome / latest.revenue;
  const assetTurnover = latest.revenue / assets;
  const equityMultiplier = assets / equity;
  const roe = netMargin * assetTurnover * equityMultiplier;
  const driver: 'margin' | 'turnover' | 'leverage' =
    netMargin < 0 || netMargin >= 0.2
      ? 'margin'
      : equityMultiplier >= 3.0
        ? 'leverage'
        : assetTurnover >= 1.2
          ? 'turnover'
          : 'margin';

  return {
    state: 'ready',
    basis: canAverage ? 'average' : 'year-end',
    netMargin,
    assetTurnover,
    equityMultiplier,
    roe,
    driver,
  };
}

/** Sloan (1996) accrual ratio = (Net Income - Operating Cash Flow) / Avg Total Assets. */
export function computeAccrualRatio(
  latest: FinancialPeriod,
  prior?: FinancialPeriod | null,
): { readonly ratio: number; readonly basis: 'average' | 'year-end' } | null {
  if (!isFiniteNumber(latest.netIncome) || !isFiniteNumber(latest.operatingCashFlow) || !isFiniteNumber(latest.totalAssets) || latest.totalAssets <= 0) {
    return null;
  }
  const canAverage =
    prior !== null &&
    prior !== undefined &&
    isPriorAnnualPeriod(latest.periodEnd, prior.periodEnd) &&
    isFiniteNumber(prior.totalAssets) &&
    prior.totalAssets > 0;
  const assets = canAverage ? (latest.totalAssets + (prior.totalAssets as number)) / 2 : latest.totalAssets;
  return {
    ratio: (latest.netIncome - latest.operatingCashFlow) / assets,
    basis: canAverage ? 'average' : 'year-end',
  };
}

export interface FundamentalVerdictItem {
  readonly id: 'health' | 'valuation' | 'earnings_trend';
  readonly question: '건전성' | '밸류에이션' | '실적 추세';
  readonly word: string;
  readonly tone: 'favorable' | 'neutral' | 'burden';
}

export interface FundamentalVerdictInput {
  readonly latest: FinancialPeriod | null;
  readonly prior?: FinancialPeriod | null;
  readonly forwardPe: number | null;
  readonly peerMedianForwardPe: number | null;
  readonly peakEarningsCaution?: boolean;
  readonly latestReportSurprisePct?: number | null;
  readonly reportCashDropPct?: number | null;
}

/** Pure rule-based 3-question fundamental verdict (건전성 / 밸류에이션 / 실적 추세). */
export function evaluateFundamentalVerdict(input: FundamentalVerdictInput): readonly FundamentalVerdictItem[] {
  const F = THRESHOLDS.fundamental;
  const out: FundamentalVerdictItem[] = [];

  if (input.latest && isFiniteNumber(input.latest.revenue) && input.latest.revenue > 0 && isFiniteNumber(input.latest.netIncome)) {
    const netMarginPct = (input.latest.netIncome / input.latest.revenue) * 100;
    const ocf = isFiniteNumber(input.latest.operatingCashFlow) ? input.latest.operatingCashFlow : null;
    const capex = isFiniteNumber(input.latest.capex) ? input.latest.capex : null;
    const fcf = ocf !== null && capex !== null ? ocf - capex : null;
    if (fcf !== null) {
      const hasCash = isFiniteNumber(input.latest.cash);
      const sti = isFiniteNumber(input.latest.shortTermInvestments) ? input.latest.shortTermInvestments : 0;
      const debt = isFiniteNumber(input.latest.longTermDebt) ? input.latest.longTermDebt : null;
      const netCash = hasCash && debt !== null ? (input.latest.cash as number) + sti - debt : null;
      const debtYears = netCash !== null && netCash < 0 && fcf > 0 ? -netCash / fcf : null;
      const cashRatio = input.latest.netIncome > 0 && ocf !== null ? ocf / input.latest.netIncome : null;
      const thinCash = cashRatio !== null && cashRatio < F.cashRatioLow;

      const balanceVerified = netCash !== null;
      const sound =
        netMarginPct > 0 &&
        fcf > 0 &&
        balanceVerified &&
        (debtYears === null || debtYears <= F.debtYearsCarried) &&
        !thinCash;
      const weak = netMarginPct <= 0 && fcf <= 0;
      out.push({
        id: 'health',
        question: '건전성',
        word: sound ? '튼튼한 편' : weak ? '약한 편' : '살펴볼 점 있음',
        tone: sound ? 'favorable' : weak ? 'burden' : 'neutral',
      });
    }
  }

  if (isFiniteNumber(input.forwardPe) && input.forwardPe > 0 && isFiniteNumber(input.peerMedianForwardPe) && input.peerMedianForwardPe > 0) {
    const diffPct = ((input.forwardPe - input.peerMedianForwardPe) / input.peerMedianForwardPe) * 100;
    if (input.peakEarningsCaution && diffPct < 0) {
      out.push({ id: 'valuation', question: '밸류에이션', word: '판단 보류', tone: 'neutral' });
    } else if (diffPct <= -5) {
      out.push({ id: 'valuation', question: '밸류에이션', word: '동종보다 싼 편', tone: 'favorable' });
    } else if (diffPct >= 5) {
      out.push({ id: 'valuation', question: '밸류에이션', word: '동종보다 비싼 편', tone: 'burden' });
    } else {
      out.push({ id: 'valuation', question: '밸류에이션', word: '동종과 비슷', tone: 'neutral' });
    }
  }

  if (isFiniteNumber(input.latestReportSurprisePct)) {
    const cashDrop = isFiniteNumber(input.reportCashDropPct) && input.reportCashDropPct <= -10;
    if (input.latestReportSurprisePct < -F.flatBandPct) {
      out.push({ id: 'earnings_trend', question: '실적 추세', word: '기대에 못 미침', tone: 'burden' });
    } else if (input.latestReportSurprisePct > F.flatBandPct && !cashDrop) {
      out.push({ id: 'earnings_trend', question: '실적 추세', word: '좋았음', tone: 'favorable' });
    } else if (input.latestReportSurprisePct > F.flatBandPct && cashDrop) {
      out.push({ id: 'earnings_trend', question: '실적 추세', word: '엇갈림', tone: 'neutral' });
    } else {
      out.push({ id: 'earnings_trend', question: '실적 추세', word: '예상 수준', tone: 'neutral' });
    }
  }

  return out;
}
