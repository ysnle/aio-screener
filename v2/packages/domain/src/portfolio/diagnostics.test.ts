import { describe, expect, it } from 'vitest';
import type { CashBalance, FxLeg, IsoDay, ScreenerStockRow, TradeRecord } from '@aio/contracts';
import { valuePortfolio } from './valuation';
import { computePortfolioStressScenarios, computePortfolioXRay } from './diagnostics';

function makeStock(overrides: Partial<ScreenerStockRow> & { symbol: string }): ScreenerStockRow {
  return {
    name: overrides.symbol,
    market: 'US',
    asOf: '2026-12-31' as IsoDay,
    price: 100,
    ret1d: 1,
    ret5d: 2,
    ret1m: 5,
    ret3m: 10,
    ret6m: 15,
    ret12m: 20,
    vs50: 4,
    vs200: 10,
    rsi: 55,
    rvol: 1.1,
    volatility: 40,
    pos52w: 70,
    mcap: 1e11,
    pe: 25,
    fpe: 20,
    pb: 5,
    roe: 25,
    opMargin: 30,
    netMargin: 25,
    fcfMargin: 25,
    revGrowth: 18,
    sector: 'Technology',
    themes: ['ai_infra'],
    factorScores: {
      momentum: 75,
      trend: 70,
      lowvol: 30,
      value: 40,
      quality: 85,
      size: null,
      kalman: 60,
    },
    rankPercentile: 80,
    quantBand: '상위 20%',
    cautionFlags: [],
    ...overrides,
  } as ScreenerStockRow;
}

describe('portfolio diagnostics X-Ray', () => {
  it('computes factor DNA, theme overlap, market-matched vol, and bounded FX stress under mixed currencies', () => {
    const asOfMs = Date.parse('2027-01-01T12:00:00Z');
    const nvda = makeStock({ symbol: 'NVDA', market: 'US', price: 100, volatility: 60, themes: ['ai_infra', 'ai_infra', 'semiconductor'] });
    const samsung = makeStock({
      symbol: '005930.KS',
      market: 'KR',
      asOf: '2026-12-30' as IsoDay,
      price: 140_000,
      volatility: 60,
      themes: ['semiconductor'],
      factorScores: { momentum: 50, trend: 50, lowvol: 50, value: 80, quality: 70, size: null, kalman: 50 },
    });
    const usPeer = makeStock({ symbol: 'SPY', market: 'US', price: 500, volatility: 30, themes: [] });
    const krPeer = makeStock({ symbol: '000660.KS', market: 'KR', asOf: '2026-12-30' as IsoDay, price: 200_000, volatility: 60, themes: [] });

    const rowsBySymbol = new Map<string, ScreenerStockRow>([
      ['NVDA', nvda],
      ['005930.KS', samsung],
      ['SPY', usPeer],
      ['000660.KS', krPeer],
    ]);

    // 20% USD stock ($2,000 = 2.8M KRW) + 20% KRW stock (2.8M KRW) + 60% USD cash ($6,000 = 8.4M KRW) -> Total 14M KRW
    const trades: TradeRecord[] = [
      {
        id: 't1',
        date: '2026-06-01' as IsoDay,
        time: null,
        seq: 1,
        symbol: 'NVDA',
        side: 'buy',
        qty: 20,
        price: 90,
        fee: 0,
        currency: 'USD',
        reason: 'trend',
        mood: null,
        stop: null,
        target: null,
        note: '',
      },
      {
        id: 't2',
        date: '2026-06-01' as IsoDay,
        time: null,
        seq: 2,
        symbol: '005930.KS',
        side: 'buy',
        qty: 20,
        price: 120_000,
        fee: 0,
        currency: 'KRW',
        reason: 'value',
        mood: null,
        stop: null,
        target: null,
        note: '',
      },
    ];
    const cash: CashBalance[] = [{ currency: 'USD', amount: 6000, asOf: '2026-06-01' as IsoDay }];
    const fx: FxLeg[] = [
      { from: 'USD', to: 'KRW', rate: 1400, observedAt: '2026-12-31T00:00:00.000Z' as FxLeg['observedAt'], source: 'test' },
    ];

    const valuation = valuePortfolio(trades, cash, rowsBySymbol, fx, 'KRW', asOfMs);
    const xray = computePortfolioXRay({
      valuation,
      rowsBySymbol,
      allRows: [nvda, samsung, usPeer, krPeer],
      cashBalances: cash,
      activeFx: fx,
      displayCurrency: 'KRW',
    });

    expect(xray).not.toBeNull();
    expect(xray!.fxEquityWeightPct).toBeCloseTo(20, 0);
    expect(xray!.fxCashWeightPct).toBeCloseTo(60, 0);
    // Duplicate theme tag 'ai_infra' on NVDA must NOT double-count (NVDA is 50% of stock book)
    expect(xray!.themes.find((t) => t.theme === 'ai_infra')?.weightPct).toBeCloseTo(50, 0);

    // Lowering virtual cash from 60% -> 40% (equity 60% -> 30% USD stocks + min(60%,40%)=40% USD cash = 70% FX, NEVER 100%!)
    const stress40 = computePortfolioStressScenarios(xray!, 40);
    const fxUp = stress40.find((r) => r.id === 'fx-up5')!;
    expect(fxUp.impactPct).toBeCloseTo(3.5, 1);
  });

  it('holds back factor scores below 50% weight coverage instead of guessing', () => {
    const asOfMs = Date.parse('2027-01-01T12:00:00Z');
    const partial = makeStock({
      symbol: 'ETF1',
      price: 100,
      factorScores: { momentum: null, trend: null, lowvol: null, value: null, quality: 80, size: null, kalman: null },
    });
    const rowsBySymbol = new Map<string, ScreenerStockRow>([['ETF1', partial]]);
    const trades: TradeRecord[] = [
      {
        id: 't1',
        date: '2026-06-01' as IsoDay,
        time: null,
        seq: 1,
        symbol: 'ETF1',
        side: 'buy',
        qty: 10,
        price: 100,
        fee: 0,
        currency: 'USD',
        reason: 'other',
        mood: null,
        stop: null,
        target: null,
        note: '',
      },
    ];
    const fx: FxLeg[] = [
      { from: 'USD', to: 'KRW', rate: 1400, observedAt: '2026-12-31T00:00:00.000Z' as FxLeg['observedAt'], source: 'test' },
    ];
    const valuation = valuePortfolio(trades, [], rowsBySymbol, fx, 'USD', asOfMs);
    const xray = computePortfolioXRay({
      valuation,
      rowsBySymbol,
      allRows: [partial],
      cashBalances: [],
      activeFx: fx,
      displayCurrency: 'USD',
    });

    expect(xray!.validFactorCount).toBe(1);
    expect(xray!.factors.find((f) => f.key === 'momentum')?.score).toBeNull();
    expect(xray!.factors.find((f) => f.key === 'quality')?.score).toBe(80);
  });

  it('isolates core-universe volatility median via benchmarkRows instead of lookup micro-cap inflation', () => {
    const asOfMs = Date.parse('2027-01-01T12:00:00Z');
    const avgo = makeStock({ symbol: 'AVGO', market: 'US', price: 200, volatility: 60 });
    const coreRows = [
      makeStock({ symbol: 'MSFT', market: 'US', volatility: 34 }),
      makeStock({ symbol: 'AAPL', market: 'US', volatility: 36 }),
      makeStock({ symbol: 'GOOGL', market: 'US', volatility: 38 }),
    ];
    const microCapLookupRows = Array.from({ length: 12 }, (_, idx) =>
      makeStock({ symbol: `MICRO${idx}`, market: 'US', volatility: 85 }),
    );
    const rowsBySymbol = new Map<string, ScreenerStockRow>([
      ['AVGO', avgo],
      ...coreRows.map((r) => [r.symbol, r] as const),
      ...microCapLookupRows.map((r) => [r.symbol, r] as const),
    ]);
    const trades: TradeRecord[] = [
      {
        id: 't-core',
        date: '2026-06-01' as IsoDay,
        time: null,
        seq: 1,
        symbol: 'AVGO',
        side: 'buy',
        qty: 10,
        price: 180,
        fee: 0,
        currency: 'USD',
        reason: 'trend',
        mood: null,
        stop: null,
        target: null,
        note: '',
      },
    ];
    const fx: FxLeg[] = [
      { from: 'USD', to: 'KRW', rate: 1400, observedAt: '2026-12-31T00:00:00.000Z' as FxLeg['observedAt'], source: 'test' },
    ];
    const valuation = valuePortfolio(trades, [], rowsBySymbol, fx, 'USD', asOfMs);
    const xrayCore = computePortfolioXRay({
      valuation,
      rowsBySymbol,
      benchmarkRows: coreRows,
      allRows: [...coreRows, ...microCapLookupRows],
      cashBalances: [],
      activeFx: fx,
      displayCurrency: 'USD',
    });

    expect(xrayCore).not.toBeNull();
    expect(xrayCore!.benchmarkVolPct).toBeCloseTo(36, 1);
    expect(xrayCore!.rawVolRatio).toBeCloseTo(1.7, 1);
  });
});
