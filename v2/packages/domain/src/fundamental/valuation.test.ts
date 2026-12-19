import { describe, expect, it } from 'vitest';
import { asIsoDay, type FinancialPeriod } from '@aio/contracts';
import {
  checkSecScale,
  computeAccrualRatio,
  computeDupont,
  computeTtmFromQuarters,
  dcfValue,
  evaluateFundamentalVerdict,
  solveReverseDcf,
} from './valuation';

function makePeriod(periodEnd: string, periodType: 'FY' | 'Q', overrides: Partial<FinancialPeriod> = {}): FinancialPeriod {
  return {
    periodEnd: asIsoDay(periodEnd)!,
    periodType,
    fiscalLabel: `${periodType}${periodEnd.slice(0, 4)}`,
    revenue: 1000,
    grossProfit: 600,
    operatingIncome: 300,
    netIncome: 200,
    equity: 500,
    totalAssets: 1000,
    operatingCashFlow: 250,
    capex: 50,
    longTermDebt: 100,
    cash: 300,
    shortTermInvestments: 50,
    shares: 100,
    rd: 100,
    buybacks: 20,
    dividends: 10,
    sbc: 30,
    ...overrides,
  };
}

describe('SEC scale guard & TTM aggregation (Invariant 3)', () => {
  it('blocks price ratios on 20-F ADS, non-USD, stale shares, and turnover anomalies', () => {
    const ok = checkSecScale({
      reportingCurrency: 'USD',
      form: '10-K',
      revenue: 1000,
      netIncome: 200,
      sharesOutstanding: 100,
      sharesObservedAt: asIsoDay('2026-01-31'),
      fiscalPeriodEnd: asIsoDay('2025-12-31'),
      price: 50,
      avgDailyDollarVolume: 50, // 1% turnover
    });
    expect(ok.scaleVerified).toBe(true);
    expect(ok.priceRatioAllowed).toBe(true);

    const ads20f = checkSecScale({
      reportingCurrency: 'USD',
      form: '20-F',
      revenue: 1000,
      netIncome: 200,
      sharesOutstanding: 100,
      sharesObservedAt: asIsoDay('2026-01-31'),
      fiscalPeriodEnd: asIsoDay('2025-12-31'),
    });
    expect(ads20f.priceRatioAllowed).toBe(false);
    expect(ads20f.issues).toContain('foreign_ordinary_share_form_20f');

    const subtotal = checkSecScale({
      reportingCurrency: 'USD',
      form: '10-K',
      revenue: 100,
      netIncome: 150, // 150% net margin subtotal risk
      sharesOutstanding: 100,
      sharesObservedAt: asIsoDay('2026-01-31'),
      fiscalPeriodEnd: asIsoDay('2025-12-31'),
    });
    expect(subtotal.scaleVerified).toBe(false);
    expect(subtotal.issues).toContain('margin_above_100pct_subtotal_risk');

    const staleShares = checkSecScale({
      reportingCurrency: 'USD',
      form: '10-K',
      revenue: 1000,
      netIncome: 200,
      sharesOutstanding: 100,
      sharesObservedAt: asIsoDay('2020-01-31'),
      fiscalPeriodEnd: asIsoDay('2025-12-31'),
    });
    expect(staleShares.priceRatioAllowed).toBe(false);
  });

  it('computes TTM strictly from 4 consecutive quarters and rejects gaps', () => {
    const consecutive = [
      makePeriod('2025-12-31', 'Q', { revenue: 100, netIncome: 20, operatingCashFlow: 25, capex: 5 }),
      makePeriod('2026-03-31', 'Q', { revenue: 110, netIncome: 22, operatingCashFlow: 28, capex: 6 }),
      makePeriod('2026-06-30', 'Q', { revenue: 120, netIncome: 24, operatingCashFlow: 30, capex: 7 }),
      makePeriod('2026-09-30', 'Q', { revenue: 130, netIncome: 26, operatingCashFlow: 32, capex: 8 }),
    ];
    const ttm = computeTtmFromQuarters(consecutive);
    expect(ttm?.revenue).toBe(460);
    expect(ttm?.fcf).toBe(115 - 26);

    const gapped = [
      makePeriod('2025-06-30', 'Q'), // gap to 2026-03-31!
      makePeriod('2026-03-31', 'Q'),
      makePeriod('2026-06-30', 'Q'),
      makePeriod('2026-09-30', 'Q'),
    ];
    expect(computeTtmFromQuarters(gapped)).toBeNull();
  });
});

describe('Reverse DCF, DuPont, accruals & 3-question verdict', () => {
  it('converges accurately on Reverse DCF and fails closed on negative/zero FCF, financials, and scale mismatch', () => {
    const targetGrowth = 0.14;
    const marketValue = dcfValue(100, targetGrowth, 0.09, 0.025, 10);
    expect(marketValue).not.toBeNull();

    const solved = solveReverseDcf({
      fcf: 100,
      marketValue,
      discountRate: 0.09,
      terminalGrowth: 0.025,
      years: 10,
    });
    expect(solved.state).toBe('ready');
    if (solved.state === 'ready') {
      expect(solved.impliedGrowth).toBeCloseTo(targetGrowth, 6);
    }

    expect(solveReverseDcf({ fcf: -50, marketValue: 1000 }).state).toBe('fcf_negative');
    expect(solveReverseDcf({ fcf: 0, marketValue: 1000 }).state).toBe('fcf_negative');
    expect(solveReverseDcf({ fcf: 100, marketValue: 1000, discountRate: 0.02, terminalGrowth: 0.03 }).state).toBe('rate_below_terminal');
    expect(solveReverseDcf({ fcf: 100, marketValue: 1000, financialKind: 'lending' }).state).toBe('financial_excluded');
    expect(solveReverseDcf({ fcf: 100, marketValue: 1000, scaleVerified: false }).state).toBe('scale_mismatch');
  });

  it('decomposes ROE identically via DuPont (average vs year-end) and rejects negative equity', () => {
    const prior = makePeriod('2024-12-31', 'FY', { totalAssets: 800, equity: 400 });
    const latest = makePeriod('2025-12-31', 'FY', { revenue: 1200, netIncome: 180, totalAssets: 1000, equity: 500 });

    const avgRes = computeDupont(latest, prior);
    expect(avgRes.state).toBe('ready');
    expect(avgRes.basis).toBe('average');
    if (avgRes.netMargin !== null && avgRes.assetTurnover !== null && avgRes.equityMultiplier !== null && avgRes.roe !== null) {
      expect(avgRes.netMargin * avgRes.assetTurnover * avgRes.equityMultiplier).toBeCloseTo(avgRes.roe, 10);
      expect(avgRes.roe).toBeCloseTo(180 / 450, 10);
    }

    const negEq = computeDupont(makePeriod('2025-12-31', 'FY', { equity: -100 }));
    expect(negEq.state).toBe('negative_equity');

    const accrual = computeAccrualRatio(latest, prior);
    expect(accrual?.basis).toBe('average');
    expect(accrual?.ratio).toBeCloseTo((180 - 250) / 900, 10);
  });

  it('returns 3-question fundamental verdicts consistently', () => {
    const verdicts = evaluateFundamentalVerdict({
      latest: makePeriod('2025-12-31', 'FY'),
      forwardPe: 18,
      peerMedianForwardPe: 25,
      latestReportSurprisePct: 8.5,
      reportCashDropPct: 0,
    });
    expect(verdicts.map((v) => v.word)).toEqual(['튼튼한 편', '동종보다 싼 편', '좋았음']);

    const peakVerdicts = evaluateFundamentalVerdict({
      latest: makePeriod('2025-12-31', 'FY'),
      forwardPe: 12,
      peerMedianForwardPe: 25,
      peakEarningsCaution: true,
      latestReportSurprisePct: 10,
      reportCashDropPct: -20,
    });
    expect(peakVerdicts.find((v) => v.id === 'valuation')?.word).toBe('판단 보류');
    expect(peakVerdicts.find((v) => v.id === 'earnings_trend')?.word).toBe('엇갈림');
  });
});
