import { describe, expect, it } from 'vitest';
import type { ColumnarHistory, IsoDay } from '@aio/contracts';
import {
  computeMinimalFlipPaths,
  extractRegimeBaselineFromHistory,
  REGIME_STRESS_PRESETS,
  simulateRegimeWhatIf,
} from './regime-simulator';
import type { MarketRegimeInputs } from './regime';

function buildSyntheticHistory(days = 260): ColumnarHistory {
  const dates: IsoDay[] = [];
  const spx: number[] = [];
  const breadth50: number[] = [];
  const vix: number[] = [];
  const vix3m: number[] = [];
  const hyOas: number[] = [];
  const dgs10: number[] = [];
  const sox: number[] = [];
  const soxx: number[] = [];
  const rsp: number[] = [];
  const advanceRatio: number[] = [];
  const distributionDays: number[] = [];

  const start = Date.parse('2025-11-03T12:00:00Z');
  let cur = start;
  while (dates.length < days) {
    const dt = new Date(cur);
    const dow = dt.getUTCDay();
    if (dow !== 0 && dow !== 6) {
      const i = dates.length;
      dates.push(dt.toISOString().slice(0, 10) as IsoDay);
      const baseSpx = i < days - 5 ? 5000 + i * 2 : 5180;
      spx.push(baseSpx);
      breadth50.push(52);
      vix.push(15.55);
      vix3m.push(18.45);
      hyOas.push(3.55);
      dgs10.push(4.25 + (i >= days - 20 ? 0.12 : 0));
      sox.push(i === 100 ? 6000 : 4500);
      soxx.push(200);
      rsp.push(180);
      advanceRatio.push(0.5);
      distributionDays.push(2);
    }
    cur += 86_400_000;
  }

  return {
    schemaVersion: 'v2.0',
    asOf: dates[dates.length - 1]!,
    dates,
    meta: {},
    series: {
      spx,
      breadth50,
      vix,
      vix3m,
      hyOas,
      dgs10,
      sox,
      soxx,
      rsp,
      advanceRatio,
      distributionDays,
    },
  };
}

describe('regime-simulator', () => {
  it('co-moves VIX3M with VIX so moderate VIX 19 does not falsely trigger term inversion burden', () => {
    const history = buildSyntheticHistory();
    const through = history.dates[history.dates.length - 1]!;
    const base = extractRegimeBaselineFromHistory(history, through);

    const vix19 = simulateRegimeWhatIf(base.inputs, { vixLevel: 19 });
    const volAxis = vix19.simulated.axes.find((a) => a.axis === 'volatility')!;
    expect(volAxis.state).toBe('neutral');
    expect(volAxis.decidedBy).not.toBe('term_inverted');

    const vix28 = simulateRegimeWhatIf(base.inputs, { vixLevel: 28 });
    expect(vix28.simulated.axes.find((a) => a.axis === 'volatility')?.state).toBe('burden');
  });

  it('never fabricates a positive 50d slope on a single-day shock and keeps missing axes unknown under presets', () => {
    const inputs: MarketRegimeInputs = {
      asOf: '2026-12-29' as IsoDay,
      trend: { spxClose: 7393.4, sma50: 7393.87, sma200: 7398.87, sma50SlopePositive: false },
      breadth: { pctAbove50: 52.6, latchedWeak: false },
      volatility: { vix: 15.55, vix3m: 18.45, vix5dChangePct: 0, latchedStress: false },
      credit: { asOf: null, hyOasBp: null, hyDelta5dBp: null, hyDelta20dBp: null, hy20StressLatched: false },
      rates: { asOf: '2026-12-29' as IsoDay, us10yDelta20dBp: 14, us10yRangePosition: 0.7, us10yLevelPct: 4.5, spx20dPct: -1 },
      leadership: { semisVsRsp5dPp: 1, advanceRatio: 0.5, distributionDays: 2, soxx1dPct: 0, soxFrom52wHighPct: -34 },
    };

    const up2 = simulateRegimeWhatIf(inputs, { spxShockPct: 2 });
    expect(up2.nextInputs.trend.sma50SlopePositive).toBe(false);
    expect(up2.simulated.axes.find((a) => a.axis === 'trend')?.state).toBe('neutral');

    const stress = simulateRegimeWhatIf(
      inputs,
      REGIME_STRESS_PRESETS.find((p) => p.id === 'credit-stress')!.build(inputs),
    );
    expect(stress.simulated.axes.find((a) => a.axis === 'credit')?.state).toBe('unknown');
    expect(stress.simulated.verdict).toBe('부담');
  });

  it('computes deterministic minimal flip paths that actually change axes when re-applied', () => {
    const history = buildSyntheticHistory();
    const through = history.dates[history.dates.length - 1]!;
    const base = extractRegimeBaselineFromHistory(history, through);
    const bounds = { us10yMin252: base.us10yMin252, us10yMax252: base.us10yMax252 };

    const analysis = computeMinimalFlipPaths(base.inputs, bounds);
    expect(analysis.upgradePoints.length).toBeGreaterThan(0);
    expect(analysis.downgradePoints.length).toBeGreaterThan(0);
    const firstUp = analysis.upgradePoints[0]!;
    const verifyUp = simulateRegimeWhatIf(base.inputs, firstUp.overrides, bounds);
    expect(verifyUp.changedAxes.some((c) => c.axis === firstUp.axis) || verifyUp.verdictChanged).toBe(true);
  });

  it('discovers minimal 2-axis combination flip paths when no single axis flips overall verdict', () => {
    // 4 burdened axes (trend, breadth, volatility, credit) -> overall verdict '부담'.
    // Flipping any single axis reduces burden 4->3 (still '부담'), whereas 2 axes simultaneously flip to '다소 부담'.
    const inputs: MarketRegimeInputs = {
      asOf: '2026-12-29' as IsoDay,
      trend: { spxClose: 4800, sma50: 5100, sma200: 5000, sma50SlopePositive: false },
      breadth: { pctAbove50: 32, latchedWeak: false },
      volatility: { vix: 28, vix3m: 26, vix5dChangePct: 12, latchedStress: false },
      credit: { asOf: '2026-12-29' as IsoDay, hyOasBp: 470, hyDelta5dBp: 15, hyDelta20dBp: 55, hy20StressLatched: false },
      rates: { asOf: '2026-12-29' as IsoDay, us10yDelta20dBp: 5, us10yRangePosition: 0.5, us10yLevelPct: 4.2, spx20dPct: -4 },
      leadership: { semisVsRsp5dPp: 0, advanceRatio: 0.45, distributionDays: 3, soxx1dPct: 0, soxFrom52wHighPct: -12 },
    };

    const analysis = computeMinimalFlipPaths(inputs);
    expect(analysis.currentVerdict).toBe('부담');
    expect(analysis.upgradePoints.every((u) => !u.flipsOverallVerdict)).toBe(true);
    expect(analysis.comboUpgradePaths.length).toBeGreaterThan(0);

    const combo = analysis.comboUpgradePaths[0]!;
    const applied = simulateRegimeWhatIf(inputs, combo.overrides);
    expect(applied.verdictChanged).toBe(true);
    expect(applied.simulated.verdict).toBe(combo.targetVerdict);
    expect(applied.simulated.verdict).toBe('다소 부담');
  });
});
