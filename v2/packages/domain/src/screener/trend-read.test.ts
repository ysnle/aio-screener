import { describe, expect, it } from 'vitest';
import { asIsoDay, type ScreenerStockRow } from '@aio/contracts';
import { buildScreenerTrendOverview, buildStockTrendRead } from './trend-read';

function makeRow(overrides: Partial<ScreenerStockRow> & { symbol: string }): ScreenerStockRow {
  return {
    symbol: overrides.symbol,
    name: overrides.name ?? overrides.symbol,
    market: overrides.market ?? 'US',
    sector: overrides.sector ?? 'Technology',
    themes: overrides.themes ?? [],
    price: overrides.price ?? 100,
    ret1d: overrides.ret1d ?? 0.8,
    ret1w: overrides.ret1w ?? 2.4,
    ret1m: overrides.ret1m ?? 6.5,
    ret3m: overrides.ret3m ?? 14.2,
    ret6m: overrides.ret6m ?? 22.0,
    ret12m: overrides.ret12m ?? 38.5,
    vs50: overrides.vs50 ?? 4.2,
    vs200: overrides.vs200 ?? 12.6,
    range52: overrides.range52 ?? 78,
    rsi: overrides.rsi ?? 58,
    rvol20: overrides.rvol20 ?? 1.25,
    mcap: overrides.mcap ?? 100_000_000_000,
    pe: overrides.pe ?? 24,
    fpe: overrides.fpe ?? 20,
    opMargin: overrides.opMargin ?? 28.4,
    revGrowth: overrides.revGrowth ?? 18.2,
    fcfMargin: overrides.fcfMargin ?? 21.0,
    factorScores: overrides.factorScores ?? {
      momentum: 78,
      trend: 82,
      lowvol: 55,
      value: 44,
      quality: 86,
      size: 62,
      kalman: 74,
    },
    rankPercentile: overrides.rankPercentile ?? 84,
    cautionFlags: overrides.cautionFlags ?? [],
    asOf: overrides.asOf ?? asIsoDay('2026-12-24')!,
    ...(overrides.rets ? { rets: overrides.rets } : {}),
  };
}

describe('buildScreenerTrendOverview', () => {
  it('computes honest MA breadth counts, medians, and non-directive Korean reading', () => {
    const rows = [
      makeRow({ symbol: 'NVDA', vs50: 4.5, vs200: 15.0, ret1d: 0.72, ret1w: 2.95, ret1m: 8.1, ret3m: 16.0 }),
      makeRow({ symbol: 'AAPL', vs50: -1.2, vs200: 6.4, ret1d: -0.4, ret1w: -0.8, ret1m: 1.5, ret3m: 5.0 }),
      makeRow({ symbol: 'MSFT', vs50: 2.1, vs200: 8.8, ret1d: 4.5, ret1w: 5.2, ret1m: 6.0, ret3m: 11.2 }),
    ];
    const overview = buildScreenerTrendOverview({
      rows,
      market: 'US',
      asOf: asIsoDay('2026-12-24')!,
    });

    const g50 = overview.gauges.find((g) => g.id === 'sma50');
    const g200 = overview.gauges.find((g) => g.id === 'sma200');
    expect(g50?.above).toBe(2);
    expect(g50?.total).toBe(3);
    expect(g50?.pct).toBeCloseTo(66.7, 1);
    expect(g200?.pct).toBe(100);
    expect(overview.advancers).toBe(2);
    expect(overview.decliners).toBe(1);
    expect(overview.up4Count).toBe(1);
    expect(overview.reading).toContain('12/24 기준');
    expect(overview.reading).not.toMatch(/매수하세요|매도하세요|손절가|목표가/);
  });

  it('handles empty result set honestly without fabricating zeros', () => {
    const overview = buildScreenerTrendOverview({ rows: [], market: 'KR' });
    expect(overview.totalCount).toBe(0);
    expect(overview.gauges.find((g) => g.id === 'sma50')?.pct).toBeNull();
    expect(overview.medians.every((m) => m.median === null)).toBe(true);
  });
});

describe('buildStockTrendRead', () => {
  it('builds cumulative 20-day trail, shifts vs previous session, and factual reading', () => {
    const stock = makeRow({
      symbol: 'NVDA',
      vs50: 5.4,
      vs200: 18.2,
      ret1d: 0.72,
      ret1w: 2.95,
      ret1m: 9.4,
      ret3m: 21.0,
      rets: [1.0, -0.5, 2.0, 0.72],
    });
    const prevStock = makeRow({ symbol: 'NVDA', vs50: 4.6, vs200: 17.4, rankPercentile: 80 });
    const dates = [
      asIsoDay('2026-12-19')!,
      asIsoDay('2026-12-22')!,
      asIsoDay('2026-12-23')!,
      asIsoDay('2026-12-24')!,
    ];

    const read = buildStockTrendRead({ stock, prevStock, retDates: dates });
    expect(read.alignmentLabel).toBe('중·장기 상승 추세 정렬');
    expect(read.trail).toHaveLength(4);
    expect(read.trail[3]?.date).toBe('2026-12-24');
    expect(read.trailStats?.upDays).toBe(3);
    expect(read.trailStats?.downDays).toBe(1);
    expect(read.trailStats?.netPct).toBeCloseTo(3.24, 1);
    expect(read.shifts.find((s) => s.id === 'vs50')?.deltaText).toContain('+0.8%p');
    expect(read.reading).toContain('중·장기 상승 추세 정렬');
    expect(read.reading).not.toMatch(/매수|매도|손절|목표가/);
  });

  it('gracefully falls back when rets is absent', () => {
    const stock = makeRow({ symbol: 'TEST', vs50: -3.2, vs200: 4.1, rets: undefined });
    const read = buildStockTrendRead({ stock });
    expect(read.trail).toHaveLength(0);
    expect(read.trailStats).toBeNull();
    expect(read.alignmentLabel).toBe('장기 추세 위 단기 조정');
  });
});
