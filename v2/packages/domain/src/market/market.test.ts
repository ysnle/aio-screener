import { describe, expect, it } from 'vitest';
import { asIsoDay } from '@aio/contracts';
import { openSessionDatesBetween } from '../calendar/sessions';
import { classifyMacroQuadrant, evaluateCrossAssetSignals } from './macro';
import { classifyMarketRegime, evaluateCreditState, evaluateReboundStages } from './regime';

describe('credit judgement & 6-axis market regime', () => {
  it('detects credit widening stress on 20d delta and holds neutral on CCC dispersion', () => {
    expect(
      evaluateCreditState({ asOf: asIsoDay('2026-12-18'), hyOasBp: 310, hyDelta5dBp: 2, hyDelta20dBp: 5 }).state,
    ).toBe('favorable');

    // Calm level, but +55bp 20-session widening triggers burden (2x 25bp)
    const wide = evaluateCreditState({ asOf: asIsoDay('2026-12-18'), hyOasBp: 320, hyDelta5dBp: 4, hyDelta20dBp: 55 });
    expect(wide.state).toBe('burden');
    expect(wide.decidedBy).toBe('record20');

    // Calm level & 5d/20d, but CCC pulling away by >=150bp holds at neutral
    const ccc = evaluateCreditState({
      asOf: asIsoDay('2026-12-18'),
      hyOasBp: 310,
      hyDelta5dBp: 2,
      hyDelta20dBp: 5,
      cccGap60dBp: 170,
    });
    expect(ccc.state).toBe('neutral');
    expect(ccc.decidedBy).toBe('lower_rated');

    // Missing credit stays unknown, never favorable
    expect(
      evaluateCreditState({ asOf: null, hyOasBp: null, hyDelta5dBp: null, hyDelta20dBp: null }).state,
    ).toBe('unknown');
  });

  it('classifies all 6 regime axes and withholds verdict when fewer than 4 axes are known', () => {
    const asOf = asIsoDay('2026-12-18');
    const bullish = classifyMarketRegime({
      asOf,
      trend: { spxClose: 7300, sma50: 7100, sma200: 6800, sma50SlopePositive: true },
      breadth: { pctAbove50: 68 },
      volatility: { vix: 14, vix3m: 16 },
      credit: { asOf, hyOasBp: 300, hyDelta5dBp: -2, hyDelta20dBp: -10 },
      rates: { us10yDelta20dBp: 4 },
      leadership: { semisVsRsp5dPp: 3, advanceRatio: 0.62, distributionDays: 2 },
    });
    expect(bullish.verdict).toBe('우호');
    expect(bullish.counts.favorable).toBe(6);
    expect(bullish.axes.every((a) => a.distanceToFlip !== null)).toBe(true);

    const sparse = classifyMarketRegime({
      asOf,
      trend: { spxClose: null, sma50: null, sma200: null },
      breadth: { pctAbove50: null },
      volatility: { vix: null, vix3m: null },
      credit: { asOf, hyOasBp: 300, hyDelta5dBp: 0, hyDelta20dBp: 0 },
      rates: { us10yDelta20dBp: null },
      leadership: { semisVsRsp5dPp: null },
    });
    expect(sparse.verdict).toBe('판정 보류');
    expect(sparse.sufficient).toBe(false);
  });

  it('calibrates 2026-12-18 regime: below-200d death cross, elevated steady 10Y, and semi bear drawdown never yield 우호', () => {
    const asOf = asIsoDay('2026-12-18');
    const dec18 = classifyMarketRegime({
      asOf,
      trend: { spxClose: 7301.33, sma50: 7303.53, sma200: 7522.13, sma50SlopePositive: false },
      breadth: { pctAbove50: 43.2 },
      volatility: { vix: 17.39, vix3m: 20.29 },
      credit: { asOf, hyOasBp: 371, hyDelta5dBp: 0, hyDelta20dBp: 10 },
      rates: { us10yDelta20dBp: -6, us10yRangePosition: 0.754, us10yLevelPct: 4.98 },
      leadership: { semisVsRsp5dPp: 9.73, soxFrom52wHighPct: -30.34 },
    });
    expect(dec18.axes.find((a) => a.axis === 'trend')?.state).toBe('burden');
    expect(dec18.axes.find((a) => a.axis === 'trend')?.decidedBy).toBe('below_200d_trend');
    expect(dec18.axes.find((a) => a.axis === 'rates')?.state).toBe('neutral');
    expect(dec18.axes.find((a) => a.axis === 'rates')?.decidedBy).toBe('rates_elevated_steady');
    expect(dec18.axes.find((a) => a.axis === 'leadership')?.state).toBe('neutral');
    expect(dec18.axes.find((a) => a.axis === 'leadership')?.decidedBy).toBe('relief_bounce_in_drawdown');
    expect(dec18.verdict).toBe('다소 부담');

    // Death cross slightly below 200d inside 1% buffer still classifies trend as burden.
    const deathCross = classifyMarketRegime({
      asOf,
      trend: { spxClose: 995, sma50: 997, sma200: 1000 },
      breadth: { pctAbove50: 65 },
      volatility: { vix: 14, vix3m: 16 },
      credit: { asOf, hyOasBp: 300, hyDelta5dBp: 0, hyDelta20dBp: 0 },
      rates: { us10yDelta20dBp: 2, us10yRangePosition: 0.4, us10yLevelPct: 4.1 },
      leadership: { semisVsRsp5dPp: 2, soxFrom52wHighPct: -5 },
    });
    expect(deathCross.axes.find((a) => a.axis === 'trend')?.state).toBe('burden');
    // Even with 5 favorable axes, trend=burden caps overall verdict below 우호.
    expect(deathCross.verdict).toBe('중립');

    // Elevated yield level alone (>= 4.75%) caps rates at neutral; >= 90% range stays burden.
    const steadyHighYield = classifyMarketRegime({
      asOf,
      trend: { spxClose: 7600, sma50: 7400, sma200: 7100, sma50SlopePositive: true },
      breadth: { pctAbove50: 65 },
      volatility: { vix: 14, vix3m: 16 },
      credit: { asOf, hyOasBp: 300, hyDelta5dBp: 0, hyDelta20dBp: 0 },
      rates: { us10yDelta20dBp: 1, us10yLevelPct: 4.8 },
      leadership: { semisVsRsp5dPp: 2, soxFrom52wHighPct: -5 },
    });
    expect(steadyHighYield.axes.find((a) => a.axis === 'rates')?.state).toBe('neutral');
    expect(steadyHighYield.axes.find((a) => a.axis === 'rates')?.decidedBy).toBe('rates_elevated_steady');

    const extremeHighYield = classifyMarketRegime({
      asOf,
      trend: { spxClose: 7600, sma50: 7400, sma200: 7100, sma50SlopePositive: true },
      breadth: { pctAbove50: 65 },
      volatility: { vix: 14, vix3m: 16 },
      credit: { asOf, hyOasBp: 300, hyDelta5dBp: 0, hyDelta20dBp: 0 },
      rates: { us10yDelta20dBp: 1, us10yRangePosition: 0.92, us10yLevelPct: 5.2 },
      leadership: { semisVsRsp5dPp: 2, soxFrom52wHighPct: -5 },
    });
    expect(extremeHighYield.axes.find((a) => a.axis === 'rates')?.state).toBe('burden');
    expect(extremeHighYield.axes.find((a) => a.axis === 'rates')?.decidedBy).toBe('yield_high_range');
  });

  it('tracks 6-stage rebound ladder through FTD confirmation', () => {
    const dates = openSessionDatesBetween('2026-11-01', '2026-11-25', { market: 'US' });
    const closes = [100, 99, 92, 92.5, 92.8, 93.0, 95.0];
    const vols = [100, 100, 150, 110, 115, 120, 180];
    const res = evaluateReboundStages({
      indexBars: closes.map((close, idx) => ({ date: dates[idx]!, close, volume: vols[idx]! })),
      zweigThrustRatioSinceLow: 2.3,
      monthEndAboveSma10: true,
      realizedVolUnderMedian: true,
      breadth200Pct: 65,
    });
    expect(res.inEpisode).toBe(true);
    expect(res.atStage).toBe('persist');
    expect(res.ftdDay).toBe(4);
  });
});

describe('macro 2x2 quadrant & cross-asset signals', () => {
  it('plots quadrants when both axes resolve and leaves dead-band/mixed unplotted', () => {
    const goldilocks = classifyMacroQuadrant({
      asOf: asIsoDay('2026-12-18'),
      sahmGapPp: 0.1,
      payroll3mAvgK: 160,
      payrollPrior3mAvgK: 155,
      corePceYoyPct: 2.4,
      corePce3mAnnPct: 1.8,
      coreCpiYoyPct: 2.9,
      coreCpi3mAnnPct: 2.2,
    });
    expect(goldilocks.quadrant).toBe('goldilocks');

    const deadBand = classifyMacroQuadrant({
      asOf: asIsoDay('2026-12-18'),
      sahmGapPp: 0.1,
      payroll3mAvgK: 120,
      payrollPrior3mAvgK: 145, // drop=25 right on slowdown cut -> boundary warning, unplotted!
      corePceYoyPct: 2.5,
      corePce3mAnnPct: 2.0,
      coreCpiYoyPct: 3.0,
      coreCpi3mAnnPct: 2.4,
    });
    expect(deadBand.growth).toBe('unknown');
    expect(deadBand.quadrant).toBe('unplotted');
    expect(deadBand.boundaryWarnings).toContain('payroll_near_slowdown_cut');
  });

  it('detects growth scare and risk-off cross-asset regimes', () => {
    const riskOff = evaluateCrossAssetSignals({
      us10yDelta20dBp: -15,
      hyOasDelta20dBp: 35,
      oilDelta20dPct: -3,
      dxyDelta20dPct: 2.5,
      usdKrwDelta20dPct: 3.0,
      spxDelta20dPct: -1,
    });
    expect(riskOff.regimeTag).toBe('risk_off');

    const growthScare = evaluateCrossAssetSignals({
      us10yDelta20dBp: -30,
      hyOasDelta20dBp: 20,
      oilDelta20dPct: -8,
      dxyDelta20dPct: 0.5,
      usdKrwDelta20dPct: 1,
      spxDelta20dPct: -5,
    });
    expect(growthScare.regimeTag).toBe('growth_scare');
  });
});
