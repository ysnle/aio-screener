import { describe, expect, it } from 'vitest';
import { asIsoDay, type ScreenDefinition } from '@aio/contracts';
import { compileScreenDefinition, diffScreenRuns, runScreen, type ScreenRowData } from './engine';
import { computeFactorRanks, type FactorInputRow } from './factors';

describe('3-valued screener engine (Invariant 9)', () => {
  it('preserves explicit nullPolicy under De Morgan NOT pushdown', () => {
    const defReject: ScreenDefinition = {
      screenId: 'not-reject',
      version: 1,
      name: 'NOT reject missing',
      nullPolicy: 'reject',
      filtersAST: {
        type: 'not',
        child: { type: 'range', field: 'pe', min: 30 },
      },
      ranking: { field: 'score', direction: 'desc' },
    };
    const compiledReject = compileScreenDefinition(defReject);
    // Observed pass (pe=40 >= 30) negated -> fail
    expect(compiledReject.evaluate({ symbol: 'A', pe: 40, score: 50 }).state).toBe('fail');
    // Observed fail (pe=20 < 30) negated -> pass
    expect(compiledReject.evaluate({ symbol: 'B', pe: 20, score: 50 }).state).toBe('pass');
    // Missing under 'reject' stays fail even under NOT (never flips to pass!)
    expect(compiledReject.evaluate({ symbol: 'C', pe: null, score: 50 }).state).toBe('fail');

    const defPass: ScreenDefinition = {
      ...defReject,
      nullPolicy: 'pass',
    };
    const compiledPass = compileScreenDefinition(defPass);
    // Missing under 'pass' stays pass even under NOT (never flips to fail!)
    expect(compiledPass.evaluate({ symbol: 'D', pe: null, score: 50 }).state).toBe('pass');

    const defUnknown: ScreenDefinition = {
      ...defReject,
      nullPolicy: 'unknown',
    };
    const compiledUnknown = compileScreenDefinition(defUnknown);
    expect(compiledUnknown.evaluate({ symbol: 'E', pe: null, score: 50 }).state).toBe('unknown');
  });

  it('applies De Morgan law for NOT(AND(a, b)) while preserving missing policies', () => {
    const def: ScreenDefinition = {
      screenId: 'demorgan',
      version: 1,
      name: 'De Morgan',
      nullPolicy: 'reject',
      filtersAST: {
        type: 'not',
        child: {
          type: 'and',
          children: [
            { type: 'range', field: 'pe', min: 30 },
            { type: 'range', field: 'rsi', min: 70 },
          ],
        },
      },
      ranking: { field: 'score', direction: 'desc' },
    };
    const compiled = compileScreenDefinition(def);
    // pe=null (missing->fail), rsi=50 (observed fail -> NOT fail = pass) -> OR(fail, pass) = pass
    expect(compiled.evaluate({ symbol: 'X', pe: null, rsi: 50, score: 1 }).state).toBe('pass');
    // pe=null (missing->fail), rsi=80 (observed pass -> NOT pass = fail) -> OR(fail, fail) = fail
    expect(compiled.evaluate({ symbol: 'Y', pe: null, rsi: 80, score: 1 }).state).toBe('fail');
    // pe=null (missing->fail), rsi=null (missing->fail) -> OR(fail, fail) = fail
    expect(compiled.evaluate({ symbol: 'Z', pe: null, rsi: null, score: 1 }).state).toBe('fail');
  });

  it('produces deterministic hashes, unified funnel counts, and tie-aware ranks', () => {
    const def: ScreenDefinition = {
      screenId: 'momentum',
      version: 1,
      name: 'Momentum',
      nullPolicy: 'unknown',
      filtersAST: { type: 'range', field: 'vs50', min: 0 },
      ranking: { field: 'score', direction: 'desc' },
    };
    const rows: ScreenRowData[] = [
      { symbol: 'AAPL', vs50: 5, score: 80 },
      { symbol: 'MSFT', vs50: 3, score: 80 },
      { symbol: 'NVDA', vs50: 10, score: 95 },
      { symbol: 'TSLA', vs50: -4, score: 60 },
      { symbol: 'MISS', vs50: null, score: 70 },
      { symbol: 'UNRANK', vs50: 2, score: null },
    ];
    const run1 = runScreen({ definition: def, rows, snapshotId: 's1', market: 'US', asOf: asIsoDay('2026-12-17')! });
    const run2 = runScreen({ definition: def, rows, snapshotId: 's1', market: 'US', asOf: asIsoDay('2026-12-17')! });

    expect(run1.resultHash).toBe(run2.resultHash);
    expect(run1.funnel).toEqual({
      totalUniverse: 6,
      evaluable: 5,
      passed: 4,
      rejected: 1,
      unknown: 1,
      ranked: 3,
    });
    expect(run1.evaluations.find((e) => e.symbol === 'NVDA')?.rank).toBe(1);
    expect(run1.evaluations.find((e) => e.symbol === 'AAPL')?.rank).toBe(2);
    expect(run1.evaluations.find((e) => e.symbol === 'MSFT')?.rank).toBe(2); // tie shares rank 2
    expect(run1.evaluations.find((e) => e.symbol === 'UNRANK')?.rankingState).toBe('unavailable');
  });

  it('partitions all 9 state transitions disjointly in diffScreenRuns', () => {
    const def: ScreenDefinition = {
      screenId: 'diff-test',
      version: 1,
      name: 'Diff Test',
      nullPolicy: 'unknown',
      filtersAST: { type: 'range', field: 'vs50', min: 0 },
      ranking: { field: 'score', direction: 'desc' },
    };
    const prevRows: ScreenRowData[] = [
      { symbol: 'PP', vs50: 5, score: 1 },
      { symbol: 'PF', vs50: 5, score: 1 },
      { symbol: 'PU', vs50: 5, score: 1 },
      { symbol: 'FP', vs50: -5, score: 1 },
      { symbol: 'FF', vs50: -5, score: 1 },
      { symbol: 'FU', vs50: -5, score: 1 },
      { symbol: 'UP', vs50: null, score: 1 },
      { symbol: 'UF', vs50: null, score: 1 },
      { symbol: 'UU', vs50: null, score: 1 },
      { symbol: 'GONE', vs50: 2, score: 1 },
    ];
    const curRows: ScreenRowData[] = [
      { symbol: 'PP', vs50: 6, score: 1 },
      { symbol: 'PF', vs50: -2, score: 1 },
      { symbol: 'PU', vs50: null, score: 1 },
      { symbol: 'FP', vs50: 2, score: 1 },
      { symbol: 'FF', vs50: -3, score: 1 },
      { symbol: 'FU', vs50: null, score: 1 },
      { symbol: 'UP', vs50: 4, score: 1 },
      { symbol: 'UF', vs50: -1, score: 1 },
      { symbol: 'UU', vs50: null, score: 1 },
      { symbol: 'NEW', vs50: 7, score: 1 },
    ];

    const prevRun = runScreen({ definition: def, rows: prevRows, snapshotId: 's1', market: 'US', asOf: asIsoDay('2026-12-17')! });
    const curRun = runScreen({ definition: def, rows: curRows, snapshotId: 's2', market: 'US', asOf: asIsoDay('2026-12-18')! });
    const diff = diffScreenRuns(prevRun, curRun);

    expect(diff.comparable).toBe(true);
    if (!diff.comparable) return;

    expect(diff.entered.map((e) => e.symbol).sort()).toEqual(['FP', 'UP']);
    expect(diff.left.map((e) => e.symbol).sort()).toEqual(['PF']);
    expect(diff.toUnknown.map((e) => e.symbol).sort()).toEqual(['FU', 'PU']);
    expect(diff.fromUnknown.map((e) => e.symbol).sort()).toEqual(['UF']);
    expect(diff.kept.sort()).toEqual(['FF', 'PP', 'UU']);
    expect(diff.universeAdded).toEqual(['NEW']);
    expect(diff.universeRemoved).toEqual(['GONE']);

    // Verify exact union & zero overlap across common symbols
    const buckets = [
      ...diff.entered.map((e) => e.symbol),
      ...diff.left.map((e) => e.symbol),
      ...diff.toUnknown.map((e) => e.symbol),
      ...diff.fromUnknown.map((e) => e.symbol),
      ...diff.kept,
    ];
    expect(buckets.length).toBe(9);
    expect(new Set(buckets).size).toBe(9);

    // Reject same-session and weekend/holiday comparisons
    expect(diffScreenRuns(prevRun, prevRun)).toEqual({ comparable: false, why: 'same_session' });
    expect(diffScreenRuns(curRun, prevRun)).toEqual({ comparable: false, why: 'older_session' });
  });
});

describe('computeFactorRanks', () => {
  function baseRow(symbol: string, overrides: Partial<FactorInputRow> = {}): FactorInputRow {
    return {
      symbol,
      market: 'US',
      sector: 'Technology',
      ret1m: 2,
      ret3m: 5,
      ret6m: 10,
      ret12m: 20,
      vs50: 4,
      vs200: 10,
      volatility: 25,
      mcap: 1e11,
      pe: 25,
      pb: 5,
      roe: 20,
      netMargin: 15,
      revGrowth: 10,
      kalmanVel: 0.5,
      ...overrides,
    };
  }

  it('scopes markets strictly, excludes raw basis rows, applies tie midrank, and enforces 80% coverage floor', () => {
    const rows: FactorInputRow[] = [
      baseRow('A', { ret12m: 50, vs50: 10, volatility: 15, pe: 12, roe: 35, netMargin: 28 }),
      baseRow('B', { ret12m: 20, vs50: 4, volatility: 25, pe: 25, roe: 20, netMargin: 15 }),
      baseRow('C', { ret12m: 20, vs50: 4, volatility: 25, pe: 25, roe: 20, netMargin: 15 }), // exact tie with B
      baseRow('D', { ret12m: 10, vs50: 1, volatility: 30, pe: 35, roe: 10, netMargin: 8 }),
      baseRow('E', { ret12m: -5, vs50: -8, volatility: 45, pe: 80, roe: -5, netMargin: -3 }),
      // Missing value + quality (40% weight missing -> 60% < 80% floor -> rank must be null!)
      baseRow('MISS', { pe: null, pb: null, roe: null, netMargin: null }),
      // Unadjusted raw close basis -> excluded
      baseRow('RAW', { adjustedCloseStatus: 'raw' }),
      // Different market -> excluded from US cohort
      baseRow('005930.KS', { market: 'KR' }),
    ];

    const res = computeFactorRanks(rows, { market: 'US' });
    expect(res.rows.find((r) => r.symbol === '005930.KS')).toBeUndefined();
    expect(res.rows.find((r) => r.symbol === 'RAW')?.rankingEligibility).toBe('excluded_raw_basis');
    expect(res.rows.find((r) => r.symbol === 'MISS')?.rankPercentile).toBeNull();
    expect(res.rows.find((r) => r.symbol === 'MISS')?.rankingEligibility).toBe('insufficient_row_coverage');

    const bRank = res.rows.find((r) => r.symbol === 'B')?.rankPercentile;
    const cRank = res.rows.find((r) => r.symbol === 'C')?.rankPercentile;
    expect(bRank).not.toBeNull();
    expect(bRank).toBe(cRank); // tie midrank parity
    expect(res.rows.find((r) => r.symbol === 'A')?.rankPercentile).toBe(100);
    expect(res.rows.find((r) => r.symbol === 'E')?.rankPercentile).toBe(0);
    expect(res.rows.find((r) => r.symbol === 'E')?.cautionFlags).toContain('pe_loss');
  });
});
