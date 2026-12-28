import {
  isFiniteNumber,
  type AxisAssessment,
  type AxisState,
  type IsoDay,
  type MarketVerdict,
  type RegimeSummary,
} from '@aio/contracts';
import { ftdRallyDayCount, type IndexBarForFtd } from '../calendar/sessions';
import { THRESHOLDS } from '../rules/thresholds';

export interface CreditInputs {
  readonly asOf: IsoDay | null;
  readonly hyOasBp: number | null;
  readonly hyDelta5dBp: number | null;
  readonly hyDelta20dBp: number | null;
  readonly hy20StressLatched?: boolean;
  readonly cccGap60dBp?: number | null;
}

export interface CreditJudgement {
  readonly state: AxisState;
  readonly decidedBy: 'missing' | 'level' | 'fast5' | 'record20' | 'held20' | 'widen20' | 'lower_rated' | 'calm' | 'edge' | 'edge5';
  readonly value: number | null;
  readonly threshold: number | null;
  readonly distanceToFlip: number | null;
}

/** Canonical high-yield credit judgement shared across regime, briefing, and macro views. */
export function evaluateCreditState(input: CreditInputs): CreditJudgement {
  const C = THRESHOLDS.credit;
  const hyBp = input.hyOasBp;
  if (!isFiniteNumber(hyBp)) {
    return { state: 'unknown', decidedBy: 'missing', value: null, threshold: C.stressAtBp, distanceToFlip: null };
  }
  const d5 = isFiniteNumber(input.hyDelta5dBp) ? input.hyDelta5dBp : null;
  const d20 = isFiniteNumber(input.hyDelta20dBp) ? input.hyDelta20dBp : null;
  const lowerRated = isFiniteNumber(input.cccGap60dBp) && input.cccGap60dBp >= C.cccGap60dBp;
  const hy20Stress =
    input.hy20StressLatched === true ||
    (d20 !== null && d20 >= C.widen20dBp * C.stress20dMultiple);

  if (hyBp >= C.stressAtBp) {
    return { state: 'burden', decidedBy: 'level', value: hyBp, threshold: C.stressAtBp, distanceToFlip: C.stressAtBp - hyBp };
  }
  if (d5 !== null && d5 >= C.widen5dBp) {
    return { state: 'burden', decidedBy: 'fast5', value: d5, threshold: C.widen5dBp, distanceToFlip: C.widen5dBp - d5 };
  }
  if (hy20Stress) {
    const isHeld = input.hy20StressLatched === true && (d20 === null || d20 < C.widen20dBp * C.stress20dMultiple);
    const decidedBy = isHeld ? 'held20' : 'record20';
    const threshold = isHeld ? C.widen20dBp : C.widen20dBp * C.stress20dMultiple;
    return {
      state: 'burden',
      decidedBy,
      value: d20,
      threshold,
      distanceToFlip: d20 !== null ? threshold - d20 : null,
    };
  }

  const widening20 = d20 !== null && d20 >= C.widen20dBp;
  if (hyBp < C.tightBelowBp && d5 !== null && d5 <= C.calm5dBp && d20 !== null && !widening20 && !lowerRated) {
    return { state: 'favorable', decidedBy: 'calm', value: hyBp, threshold: C.tightBelowBp, distanceToFlip: C.tightBelowBp - hyBp };
  }
  if (widening20) {
    return { state: 'neutral', decidedBy: 'widen20', value: d20, threshold: C.widen20dBp, distanceToFlip: C.widen20dBp - d20 };
  }
  if (lowerRated && hyBp < C.tightBelowBp && d5 !== null && d5 <= C.calm5dBp) {
    return {
      state: 'neutral',
      decidedBy: 'lower_rated',
      value: input.cccGap60dBp ?? null,
      threshold: C.cccGap60dBp,
      distanceToFlip: isFiniteNumber(input.cccGap60dBp) ? C.cccGap60dBp - input.cccGap60dBp : null,
    };
  }
  if (hyBp < C.tightBelowBp && d5 !== null && d5 > C.calm5dBp) {
    return { state: 'neutral', decidedBy: 'edge5', value: d5, threshold: C.calm5dBp, distanceToFlip: C.calm5dBp - d5 };
  }
  return { state: 'neutral', decidedBy: 'edge', value: hyBp, threshold: C.tightBelowBp, distanceToFlip: C.tightBelowBp - hyBp };
}

export interface MarketRegimeInputs {
  readonly asOf: IsoDay | null;
  readonly trend: {
    readonly spxClose: number | null;
    readonly sma50: number | null;
    readonly sma200: number | null;
    readonly sma50SlopePositive?: boolean | null;
  };
  readonly breadth: {
    readonly pctAbove50: number | null;
    readonly latchedWeak?: boolean;
  };
  readonly volatility: {
    readonly vix: number | null;
    readonly vix3m: number | null;
    readonly vix5dChangePct?: number | null;
    readonly latchedStress?: boolean;
  };
  readonly credit: CreditInputs;
  readonly rates: {
    readonly asOf?: IsoDay | null;
    readonly us10yDelta20dBp: number | null;
    readonly us10yRangePosition?: number | null;
    readonly us10yLevelPct?: number | null;
    readonly spx20dPct?: number | null;
  };
  readonly leadership: {
    readonly semisVsRsp5dPp: number | null;
    readonly advanceRatio?: number | null;
    readonly distributionDays?: number | null;
    readonly soxx1dPct?: number | null;
    readonly soxFrom52wHighPct?: number | null;
  };
}

const STATE_LABEL: Readonly<Record<AxisState, string>> = {
  favorable: '양호',
  neutral: '중립',
  burden: '부담',
  unknown: '확인 불가',
};

function assessTrend(input: MarketRegimeInputs['trend'], asOf: IsoDay | null): AxisAssessment {
  const T = THRESHOLDS.trend;
  const { spxClose, sma50, sma200 } = input;
  if (!isFiniteNumber(spxClose) || !isFiniteNumber(sma50) || !isFiniteNumber(sma200) || sma50 <= 0 || sma200 <= 0) {
    return {
      axis: 'trend',
      state: 'unknown',
      label: STATE_LABEL.unknown,
      decidedBy: 'missing_ma',
      value: null,
      threshold: 0,
      distanceToFlip: null,
      unit: 'pct',
      asOf,
    };
  }
  const vs50 = ((spxClose - sma50) / sma50) * 100;
  const vs200 = ((spxClose - sma200) / sma200) * 100;
  if (vs50 >= T.bufferPct && vs200 >= T.holdAbovePct && input.sma50SlopePositive !== false) {
    return {
      axis: 'trend',
      state: 'favorable',
      label: STATE_LABEL.favorable,
      decidedBy: 'above_50_and_200',
      value: round2(vs50),
      threshold: T.bufferPct,
      distanceToFlip: round2(T.bufferPct - vs50),
      unit: 'pct',
      asOf,
    };
  }
  if (vs200 < -T.bufferPct || (vs200 < 0 && vs50 < 0 && sma50 < sma200)) {
    const threshold = vs200 < -T.bufferPct ? -T.bufferPct : 0;
    return {
      axis: 'trend',
      state: 'burden',
      label: STATE_LABEL.burden,
      decidedBy: 'below_200d_trend',
      value: round2(vs200),
      threshold,
      distanceToFlip: round2(threshold - vs200),
      unit: 'pct',
      asOf,
    };
  }
  return {
    axis: 'trend',
    state: 'neutral',
    label: STATE_LABEL.neutral,
    decidedBy: vs200 >= 0 ? 'mixed_above_200' : 'mixed_below_200',
    value: round2(vs50),
    threshold: T.bufferPct,
    distanceToFlip: round2(T.bufferPct - vs50),
    unit: 'pct',
    asOf,
  };
}

function assessBreadth(input: MarketRegimeInputs['breadth'], asOf: IsoDay | null): AxisAssessment {
  const B = THRESHOLDS.breadth;
  const pct = input.pctAbove50;
  if (!isFiniteNumber(pct)) {
    return {
      axis: 'breadth',
      state: 'unknown',
      label: STATE_LABEL.unknown,
      decidedBy: 'missing_breadth50',
      value: null,
      threshold: B.broadAtLeast,
      distanceToFlip: null,
      unit: 'pct',
      asOf,
    };
  }
  if (pct < B.weakBelow || (input.latchedWeak === true && pct < B.holdExitAt)) {
    const threshold = input.latchedWeak === true ? B.holdExitAt : B.weakBelow;
    return {
      axis: 'breadth',
      state: 'burden',
      label: STATE_LABEL.burden,
      decidedBy: input.latchedWeak === true && pct >= B.weakBelow ? 'held_weak_latch' : 'below_weak_line',
      value: round1(pct),
      threshold,
      distanceToFlip: round1(threshold - pct),
      unit: 'pct',
      asOf,
    };
  }
  if (pct >= B.broadAtLeast) {
    return {
      axis: 'breadth',
      state: 'favorable',
      label: STATE_LABEL.favorable,
      decidedBy: 'broad_participation',
      value: round1(pct),
      threshold: B.broadAtLeast,
      distanceToFlip: round1(B.broadAtLeast - pct),
      unit: 'pct',
      asOf,
    };
  }
  return {
    axis: 'breadth',
    state: 'neutral',
    label: STATE_LABEL.neutral,
    decidedBy: 'middle_band',
    value: round1(pct),
    threshold: B.broadAtLeast,
    distanceToFlip: round1(B.broadAtLeast - pct),
    unit: 'pct',
    asOf,
  };
}

function assessVolatility(input: MarketRegimeInputs['volatility'], asOf: IsoDay | null): AxisAssessment {
  const V = THRESHOLDS.volatility;
  const { vix, vix3m } = input;
  if (!isFiniteNumber(vix)) {
    return {
      axis: 'volatility',
      state: 'unknown',
      label: STATE_LABEL.unknown,
      decidedBy: 'missing_vix',
      value: null,
      threshold: V.stressAt,
      distanceToFlip: null,
      unit: 'index',
      asOf,
    };
  }
  const ratio = isFiniteNumber(vix3m) && vix3m > 0 ? vix / vix3m : null;
  const spike =
    isFiniteNumber(input.vix5dChangePct) &&
    input.vix5dChangePct >= V.spike5dPct &&
    vix >= V.spikeFloor;

  if (vix >= V.stressAt || (ratio !== null && ratio >= V.invertedRatioAt) || spike || (input.latchedStress === true && vix >= V.calmBelow + V.calmBufferPt)) {
    if (vix >= V.stressAt) {
      return {
        axis: 'volatility',
        state: 'burden',
        label: STATE_LABEL.burden,
        decidedBy: 'vix_stress_level',
        value: round2(vix),
        threshold: V.stressAt,
        distanceToFlip: round2(V.stressAt - vix),
        unit: 'index',
        asOf,
      };
    }
    if (ratio !== null && ratio >= V.invertedRatioAt) {
      return {
        axis: 'volatility',
        state: 'burden',
        label: STATE_LABEL.burden,
        decidedBy: 'term_inverted',
        value: round2(ratio),
        threshold: V.invertedRatioAt,
        distanceToFlip: round2(V.invertedRatioAt - ratio),
        unit: 'ratio',
        asOf,
      };
    }
    if (spike && isFiniteNumber(input.vix5dChangePct)) {
      return {
        axis: 'volatility',
        state: 'burden',
        label: STATE_LABEL.burden,
        decidedBy: 'vix_spike_5d',
        value: round1(input.vix5dChangePct),
        threshold: V.spike5dPct,
        distanceToFlip: round1(V.spike5dPct - input.vix5dChangePct),
        unit: 'pct',
        asOf,
      };
    }
    const latchExit = V.calmBelow + V.calmBufferPt;
    return {
      axis: 'volatility',
      state: 'burden',
      label: STATE_LABEL.burden,
      decidedBy: 'held_stress_latch',
      value: round2(vix),
      threshold: latchExit,
      distanceToFlip: round2(latchExit - vix),
      unit: 'index',
      asOf,
    };
  }
  if (vix < V.calmBelow && ratio !== null && ratio < V.calmRatioBelow) {
    return {
      axis: 'volatility',
      state: 'favorable',
      label: STATE_LABEL.favorable,
      decidedBy: 'calm_contango',
      value: round2(vix),
      threshold: V.calmBelow,
      distanceToFlip: round2(V.calmBelow - vix),
      unit: 'index',
      asOf,
    };
  }
  return {
    axis: 'volatility',
    state: 'neutral',
    label: STATE_LABEL.neutral,
    decidedBy: 'elevated_or_flat_term',
    value: round2(vix),
    threshold: V.calmBelow,
    distanceToFlip: round2(V.calmBelow - vix),
    unit: 'index',
    asOf,
  };
}

function assessCredit(input: MarketRegimeInputs['credit'], asOf: IsoDay | null): AxisAssessment {
  const judgement = evaluateCreditState(input);
  return {
    axis: 'credit',
    state: judgement.state,
    label: STATE_LABEL[judgement.state],
    decidedBy: judgement.decidedBy,
    value: judgement.value === null ? null : round1(judgement.value),
    threshold: judgement.threshold,
    distanceToFlip: judgement.distanceToFlip === null ? null : round1(judgement.distanceToFlip),
    unit: 'bp',
    asOf: input.asOf ?? asOf,
  };
}

function assessRates(input: MarketRegimeInputs['rates'], asOf: IsoDay | null): AxisAssessment {
  const R = THRESHOLDS.rates;
  const d20 = input.us10yDelta20dBp;
  if (!isFiniteNumber(d20)) {
    return {
      axis: 'rates',
      state: 'unknown',
      label: STATE_LABEL.unknown,
      decidedBy: 'missing_rates_20d',
      value: null,
      threshold: R.move20dBp,
      distanceToFlip: null,
      unit: 'bp',
      asOf,
    };
  }
  const highRange = isFiniteNumber(input.us10yRangePosition) && input.us10yRangePosition >= R.rangeHighAt;
  const elevatedSteady =
    (isFiniteNumber(input.us10yRangePosition) && input.us10yRangePosition >= 0.7) ||
    (isFiniteNumber(input.us10yLevelPct) && input.us10yLevelPct >= 4.75);
  const growthScare =
    d20 <= -R.move20dBp &&
    isFiniteNumber(input.spx20dPct) &&
    input.spx20dPct <= R.growthScareSpx20dPct;

  if (d20 >= R.move20dBp || highRange || growthScare) {
    if (!growthScare && d20 < R.move20dBp && highRange && isFiniteNumber(input.us10yRangePosition)) {
      const posPct = round1(input.us10yRangePosition * 100);
      const cutPct = round1(R.rangeHighAt * 100);
      return {
        axis: 'rates',
        state: 'burden',
        label: STATE_LABEL.burden,
        decidedBy: 'yield_high_range',
        value: posPct,
        threshold: cutPct,
        distanceToFlip: round1(cutPct - posPct),
        unit: 'pct',
        asOf,
      };
    }
    return {
      axis: 'rates',
      state: 'burden',
      label: STATE_LABEL.burden,
      decidedBy: growthScare ? 'growth_scare_drop' : 'yield_surge_20d',
      value: round1(d20),
      threshold: growthScare ? -R.move20dBp : R.move20dBp,
      distanceToFlip: round1((growthScare ? -R.move20dBp : R.move20dBp) - d20),
      unit: 'bp',
      asOf,
    };
  }
  if (Math.abs(d20) <= R.exit20dBp && !highRange && !elevatedSteady) {
    return {
      axis: 'rates',
      state: 'favorable',
      label: STATE_LABEL.favorable,
      decidedBy: 'rates_stable',
      value: round1(d20),
      threshold: R.exit20dBp,
      distanceToFlip: round1(R.exit20dBp - Math.abs(d20)),
      unit: 'bp',
      asOf,
    };
  }
  return {
    axis: 'rates',
    state: 'neutral',
    label: STATE_LABEL.neutral,
    decidedBy: elevatedSteady ? 'rates_elevated_steady' : 'rates_drifting',
    value: round1(d20),
    threshold: R.move20dBp,
    distanceToFlip: round1(R.move20dBp - Math.abs(d20)),
    unit: 'bp',
    asOf,
  };
}

function assessLeadership(input: MarketRegimeInputs['leadership'], asOf: IsoDay | null): AxisAssessment {
  const L = THRESHOLDS.leadership;
  const gap = input.semisVsRsp5dPp;
  const adv = isFiniteNumber(input.advanceRatio) ? input.advanceRatio : null;
  const dist = isFiniteNumber(input.distributionDays) ? input.distributionDays : null;

  const soxDrawdown = isFiniteNumber(input.soxFrom52wHighPct) ? input.soxFrom52wHighPct : null;
  if (!isFiniteNumber(gap) && adv === null && dist === null && soxDrawdown === null) {
    return {
      axis: 'leadership',
      state: 'unknown',
      label: STATE_LABEL.unknown,
      decidedBy: 'missing_leadership',
      value: null,
      threshold: -L.semisLagRsp5dPp,
      distanceToFlip: null,
      unit: 'pp',
      asOf,
    };
  }

  let confirmations = 0;
  if (adv !== null && adv < L.advanceRatioWeakBelow) confirmations += 1;
  if (dist !== null && dist >= L.distributionDaysAt) confirmations += 1;
  if (isFiniteNumber(input.soxx1dPct) && input.soxx1dPct <= -L.shockSemis1dPct) confirmations += 1;

  const lagging = isFiniteNumber(gap) && gap <= -L.semisLagRsp5dPp;
  if (lagging && confirmations >= L.minConfirmations) {
    return {
      axis: 'leadership',
      state: 'burden',
      label: STATE_LABEL.burden,
      decidedBy: 'leadership_break',
      value: round2(gap),
      threshold: -L.semisLagRsp5dPp,
      distanceToFlip: round2(-L.semisLagRsp5dPp - gap),
      unit: 'pp',
      asOf,
    };
  }
  if (lagging || confirmations >= L.minConfirmations) {
    return {
      axis: 'leadership',
      state: 'neutral',
      label: STATE_LABEL.neutral,
      decidedBy: lagging ? 'leadership_weak_unconfirmed' : 'breadth_or_distribution_watch',
      value: isFiniteNumber(gap) ? round2(gap) : adv,
      threshold: isFiniteNumber(gap) ? -L.semisLagRsp5dPp : L.advanceRatioWeakBelow,
      distanceToFlip: isFiniteNumber(gap) ? round2(-L.semisLagRsp5dPp - gap)
        : adv === null ? null : round2(L.advanceRatioWeakBelow - adv),
      unit: isFiniteNumber(gap) ? 'pp' : 'ratio',
      asOf,
    };
  }
  if (soxDrawdown !== null && soxDrawdown <= -20) {
    return {
      axis: 'leadership',
      state: 'neutral',
      label: STATE_LABEL.neutral,
      decidedBy: 'relief_bounce_in_drawdown',
      value: round2(soxDrawdown),
      threshold: -20,
      distanceToFlip: round2(-20 - soxDrawdown),
      unit: 'pct',
      asOf,
    };
  }
  if (!isFiniteNumber(gap) && adv === null) {
    return {
      axis: 'leadership',
      state: 'unknown',
      label: STATE_LABEL.unknown,
      decidedBy: 'missing_leadership',
      value: null,
      threshold: -L.semisLagRsp5dPp,
      distanceToFlip: null,
      unit: 'pp',
      asOf,
    };
  }
  return {
    axis: 'leadership',
    state: 'favorable',
    label: STATE_LABEL.favorable,
    decidedBy: 'leadership_holding',
    value: isFiniteNumber(gap) ? round2(gap) : round2(adv as number),
    threshold: isFiniteNumber(gap) ? -L.semisLagRsp5dPp : L.advanceRatioWeakBelow,
    distanceToFlip: isFiniteNumber(gap)
      ? round2(-L.semisLagRsp5dPp - gap)
      : round2(L.advanceRatioWeakBelow - (adv as number)),
    unit: isFiniteNumber(gap) ? 'pp' : 'ratio',
    asOf,
  };
}

function deriveOverallVerdict(
  counts: RegimeSummary['counts'],
  axes: readonly AxisAssessment[],
): { verdict: MarketVerdict; sufficient: boolean } {
  const known = counts.favorable + counts.neutral + counts.burden;
  if (known < 4) return { verdict: '판정 보류', sufficient: false };
  if (counts.burden >= 3 || (counts.burden >= 2 && counts.favorable === 0)) {
    return { verdict: '부담', sufficient: true };
  }
  if (counts.burden >= 2 || (counts.burden === 1 && counts.favorable <= 1)) {
    return { verdict: '다소 부담', sufficient: true };
  }
  const trendState = axes.find((a) => a.axis === 'trend')?.state;
  if (counts.favorable >= 4 && counts.burden === 0) {
    return { verdict: '우호', sufficient: true };
  }
  if (counts.favorable - counts.burden >= 2) {
    // Primary trend below 200d SMA prevents an overall '우호' verdict.
    return { verdict: trendState === 'burden' ? '중립' : '우호', sufficient: true };
  }
  return { verdict: '중립', sufficient: true };
}

export function classifyMarketRegime(inputs: MarketRegimeInputs): RegimeSummary {
  const axes: AxisAssessment[] = [
    assessTrend(inputs.trend, inputs.asOf),
    assessBreadth(inputs.breadth, inputs.asOf),
    assessVolatility(inputs.volatility, inputs.asOf),
    assessCredit(inputs.credit, inputs.asOf),
    assessRates(inputs.rates, inputs.rates.asOf ?? inputs.asOf),
    assessLeadership(inputs.leadership, inputs.asOf),
  ];

  const counts = {
    favorable: axes.filter((a) => a.state === 'favorable').length,
    neutral: axes.filter((a) => a.state === 'neutral').length,
    burden: axes.filter((a) => a.state === 'burden').length,
    unknown: axes.filter((a) => a.state === 'unknown').length,
  };
  const { verdict, sufficient } = deriveOverallVerdict(counts, axes);

  return { verdict, counts, axes, asOf: inputs.asOf, sufficient };
}

export type ReboundStageId = 'decline' | 'attempt' | 'confirmed' | 'thrust' | 'reentry' | 'persist';

export interface ReboundStageItem {
  readonly id: ReboundStageId;
  readonly name: string;
  readonly met: boolean | null;
  readonly valueText: string;
}

export interface ReboundTrackerResult {
  readonly asOf: IsoDay | null;
  readonly inEpisode: boolean;
  readonly atStage: ReboundStageId | null;
  readonly ftdDay: number | null;
  readonly ftdDate: IsoDay | null;
  readonly lowDate: IsoDay | null;
  readonly eroded: boolean;
  readonly stages: readonly ReboundStageItem[];
}

export interface ReboundTrackerInputs {
  readonly indexBars: readonly IndexBarForFtd[];
  readonly zweigThrustRatioSinceLow: number | null;
  readonly monthEndAboveSma10: boolean | null;
  readonly realizedVolUnderMedian: boolean | null;
  readonly breadth200Pct: number | null;
}

/**
 * 6-stage rebound ladder: decline -> attempt -> confirmed (FTD) -> thrust -> reentry -> persist.
 * Strictly reuses `ftdRallyDayCount` (low = Day 0, next session = Day 1, min Day 4).
 */
export function evaluateReboundStages(inputs: ReboundTrackerInputs): ReboundTrackerResult {
  const S = THRESHOLDS.rallyStages;
  const points = ftdRallyDayCount(inputs.indexBars);
  const last = points.at(-1);
  if (!last || last.phase === 'none') {
    return {
      asOf: last?.date ?? null,
      inEpisode: false,
      atStage: null,
      ftdDay: null,
      ftdDate: null,
      lowDate: null,
      eroded: false,
      stages: [],
    };
  }

  const confirmed = last.phase === 'confirmed';
  const thrustMet = isFiniteNumber(inputs.zweigThrustRatioSinceLow)
    ? inputs.zweigThrustRatioSinceLow > S.thrustRatio
    : null;
  const b200 = isFiniteNumber(inputs.breadth200Pct) ? inputs.breadth200Pct : null;
  const reentryParts = [
    inputs.monthEndAboveSma10,
    inputs.realizedVolUnderMedian,
    b200 !== null ? b200 > S.b200ReentryAbove : null,
  ];
  const reentryMet: boolean | null = reentryParts.some((p) => p === false)
    ? false
    : reentryParts.some((p) => p === null)
      ? null
      : true;
  const persistParts: Array<boolean | null> = [reentryMet, b200 !== null ? b200 > S.b200PersistAbove : null];
  const persistMet: boolean | null = persistParts.some((p) => p === false)
    ? false
    : persistParts.some((p) => p === null)
      ? null
      : true;

  const stages: ReboundStageItem[] = [
    { id: 'decline', name: '하락', met: true, valueText: last.lowDate ?? '—' },
    {
      id: 'attempt',
      name: '랠리 시도',
      met: last.day !== null && last.day >= 1,
      valueText: last.day !== null ? `저점 뒤 ${last.day}일째` : '—',
    },
    {
      id: 'confirmed',
      name: '확인 상승일',
      met: confirmed,
      valueText: confirmed && last.ftdDate ? `${last.ftdDate}${last.eroded ? ' (반납)' : ''}` : '미확인',
    },
    {
      id: 'thrust',
      name: '폭 확산',
      met: thrustMet,
      valueText: isFiniteNumber(inputs.zweigThrustRatioSinceLow)
        ? `${inputs.zweigThrustRatioSinceLow.toFixed(2)}:1`
        : '—',
    },
    {
      id: 'reentry',
      name: '재진입 조건',
      met: reentryMet,
      valueText: b200 !== null ? `200일선 위 ${b200.toFixed(0)}%` : '—',
    },
    {
      id: 'persist',
      name: '지속',
      met: persistMet,
      valueText: b200 !== null ? `200일선 위 ${b200.toFixed(0)}%` : '—',
    },
  ];

  let atStage: ReboundStageId | null = null;
  for (const stage of stages) {
    if (stage.met === true) atStage = stage.id;
    else break;
  }

  return {
    asOf: last.date,
    inEpisode: true,
    atStage,
    ftdDay: last.day,
    ftdDate: last.ftdDate,
    lowDate: last.lowDate,
    eroded: last.eroded,
    stages,
  };
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

/** Values are the deciding measurements, which can differ even within one axis. */
export function regimeMeasure(axis: AxisAssessment): string {
  switch (axis.axis) {
    case 'trend': return axis.decidedBy === 'below_200d_trend' ? 'S&P 500과 200일선 차이' : 'S&P 500과 50일선 차이';
    case 'breadth': return '50일선 위 종목 비율';
    case 'volatility': return axis.unit === 'ratio' ? 'VIX / VIX3M' : axis.unit === 'pct' ? 'VIX 5거래일 등락률' : 'VIX';
    case 'credit':
      if (['fast5', 'edge5'].includes(axis.decidedBy)
        || (axis.decidedBy === 'edge' && axis.threshold === THRESHOLDS.credit.calm5dBp)) return '하이일드 스프레드 5거래일 변화';
      if (['record20', 'held20', 'widen20'].includes(axis.decidedBy)) return '하이일드 스프레드 20거래일 변화';
      if (axis.decidedBy === 'lower_rated') return 'CCC와 하이일드 스프레드 격차의 60거래일 변화';
      return '하이일드 스프레드';
    case 'rates': return axis.unit === 'pct' ? '미국 10년물 금리의 범위 내 위치' : '미국 10년물 금리 20거래일 변화';
    case 'leadership': return axis.unit === 'pp' ? 'SOXX와 RSP의 5거래일 수익률 차이'
      : axis.unit === 'pct' ? '반도체 지수의 52주 고점 대비 등락률' : '상승 종목 비율';
  }
}
