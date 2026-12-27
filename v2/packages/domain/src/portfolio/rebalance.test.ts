import { describe, expect, it } from 'vitest';
import { computeTargetWeightRebalance } from './rebalance';

describe('computeTargetWeightRebalance', () => {
  it('computes exact currency and share deltas for user-entered target weights', () => {
    const res = computeTargetWeightRebalance({
      totalEquity: 100_000,
      cashBase: 20_000,
      items: [
        { symbol: 'NVDA', currentValue: 50_000, currentPriceDisplay: 100 },
        { symbol: 'MSFT', currentValue: 30_000, currentPriceDisplay: 300 },
      ],
      targetWeightsPct: { NVDA: 40, MSFT: 40 },
      targetCashPct: 20,
    });
    expect(res).not.toBeNull();
    expect(res!.isValidSum).toBe(true);
    expect(res!.targetSumPct).toBe(100);
    const nvda = res!.rows.find((r) => r.symbol === 'NVDA')!;
    const msft = res!.rows.find((r) => r.symbol === 'MSFT')!;
    expect(nvda.deltaWeightPp).toBe(-10);
    expect(nvda.deltaAmount).toBeCloseTo(-10_000, 2);
    expect(nvda.estimatedShares).toBeCloseTo(-100, 2);
    expect(msft.deltaWeightPp).toBe(10);
    expect(msft.deltaAmount).toBeCloseTo(10_000, 2);
    expect(msft.estimatedShares).toBeCloseTo(33.333, 2);
    expect(res!.cashDeltaAmount).toBeCloseTo(0, 2);
  });

  it('reset has zero turnover and rejects a 99.9 percent allocation', () => {
    const input = {
      totalEquity: 100000, cashBase: 66667, targetCashPct: 66.667,
      items: [{ symbol: 'ABC', currentValue: 33333, currentPriceDisplay: 100 }], targetWeightsPct: {},
    };
    const reset = computeTargetWeightRebalance(input)!;
    expect(reset.rows[0]!.deltaAmount).toBe(0);
    expect(reset.isValidSum).toBe(true);
    expect(computeTargetWeightRebalance({ ...input, targetCashPct: 66.6, targetWeightsPct: { ABC: 33.3 } })?.isValidSum).toBe(false);
  });

  it('reports remaining percentage when target sum does not equal 100%', () => {
    const res = computeTargetWeightRebalance({
      totalEquity: 50_000,
      cashBase: 10_000,
      items: [{ symbol: 'AAPL', currentValue: 40_000, currentPriceDisplay: 200 }],
      targetWeightsPct: { AAPL: 70 },
      targetCashPct: 20,
    });
    expect(res).not.toBeNull();
    expect(res!.isValidSum).toBe(false);
    expect(res!.remainingPct).toBe(10);
  });
});
