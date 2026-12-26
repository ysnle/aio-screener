import { describe, expect, it } from 'vitest';
import type { IsoDay, ScreenerStockRow, StockDossier } from '@aio/contracts';
import {
  buildFundamentalTrio,
  computeLiveDupont,
  computeStockTechnicals,
  reverseDcfReasonKo,
} from './stock-metrics';

const SAMPLE_ROW = {
  symbol: 'TEST',
  name: 'Test Corp',
  market: 'US',
  asOf: '2026-12-24' as IsoDay,
  price: 120,
  ret1d: 1.5,
  ret1w: 3.2,
  ret1m: 6.0,
  ret3m: 12.0,
  vs50: 8.0,
  vs200: 15.0,
  range52: 80,
  pctFrom52wHigh: -4,
  high52w: 125,
  low52w: 80,
  rsi: 62,
  adrPct: 3.1,
  pe: 24,
  fpe: 20,
  opMargin: 28,
  fcfMargin: 22,
  revGrowth: 18,
  mcap: 50e9,
  rankPercentile: 88,
  sector: 'Technology',
  themes: [],
  cautionFlags: [],
  factorScores: { momentum: 80, trend: 85, lowvol: 60, value: 55, quality: 90, kalman: 75 },
} as unknown as ScreenerStockRow;

describe('stock-metrics', () => {
  it('computes technicals and uses full-year screener fields when bar history is short', () => {
    const bars = Array.from({ length: 20 }, (_, i) => ({
      time: `2026-12-${String(i + 1).padStart(2, '0')}` as IsoDay,
      open: 100 + i,
      high: 102 + i,
      low: 99 + i,
      close: 101 + i,
      volume: 1_000_000,
    }));
    const tech = computeStockTechnicals(bars, SAMPLE_ROW);
    expect(tech).not.toBeNull();
    expect(tech!.hasFullHistory).toBe(false);
    expect(tech!.rsi).toBe(62);
    expect(tech!.range52?.high).toBe(125);
    expect(tech!.vs50).toBe(8.0);
  });

  it('returns null technicals for empty bars', () => {
    expect(computeStockTechnicals([], SAMPLE_ROW)).toBeNull();
  });

  it('computes live DuPont from annual financials when precomputed state is missing', () => {
    const dossier = {
      symbol: 'TEST',
      dupont: { state: 'missing', periodEnd: null, basis: null, netMargin: null, assetTurnover: null, equityMultiplier: null, roe: null, driver: null },
      financials: {
        annual: [
          { periodEnd: '2024-12-31' as IsoDay, revenue: 100, netIncome: 20, totalAssets: 200, equity: 100, ocf: 25, fcf: 20, capex: 5 },
          { periodEnd: '2025-12-31' as IsoDay, revenue: 120, netIncome: 30, totalAssets: 220, equity: 110, ocf: 35, fcf: 28, capex: 7 },
        ],
        quarterly: [],
      },
    } as unknown as StockDossier;

    const dupont = computeLiveDupont(dossier);
    expect(dupont?.state).toBe('ready');
    expect(dupont?.netMargin).toBeCloseTo(0.25, 3);
    expect(dupont?.periodEnd).toBe('2025-12-31');
  });

  it('builds 3 fundamental summary cards and maps reverse DCF failure reasons to Korean', () => {
    const trio = buildFundamentalTrio({
      dossier: null,
      rowMatch: SAMPLE_ROW,
      dupontLive: null,
      reverseDcf: null,
    });
    expect(trio).toHaveLength(3);
    expect(trio.map((c) => c.id)).toEqual(['health', 'profitability', 'expectation']);
    expect(reverseDcfReasonKo('fcf_negative', undefined)).toContain('0 이하');
    expect(reverseDcfReasonKo('financial_excluded', undefined)).toContain('금융');
  });
});
