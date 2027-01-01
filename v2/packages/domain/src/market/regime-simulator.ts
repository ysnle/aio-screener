import {
  isFiniteNumber,
  type AxisAssessment,
  type ColumnarHistory,
  type IsoDay,
  type MarketVerdict,
  type RegimeSummary,
} from '@aio/contracts';
import { resolveMarketCalendarSession } from '../calendar/sessions';
import { THRESHOLDS } from '../rules/thresholds';
import { classifyMarketRegime, type MarketRegimeInputs } from './regime';

const VERDICT_RANK: Readonly<Record<MarketVerdict, number>> = {
  '판정 보류': -1,
  '부담': 0,
  '다소 부담': 1,
  '중립': 2,
  '우호': 3,
};

const AXIS_LABEL_KO: Readonly<Record<AxisAssessment['axis'], string>> = {
  trend: '추세',
  breadth: '시장 폭',
  volatility: '변동성',
  credit: '신용',
  rates: '금리',
  leadership: '주도력',
};

interface DatedPoint {
  readonly date: IsoDay;
  readonly value: number;
}

function validUsOpenSeries(
  history: ColumnarHistory,
  key: string,
  through: IsoDay,
): DatedPoint[] {
  const arr = history.series[key];
  if (!arr || arr.length === 0) return [];
  const out: DatedPoint[] = [];
  for (let i = 0; i < history.dates.length; i += 1) {
    const d = history.dates[i];
    if (!d || d > through) continue;
    if (resolveMarketCalendarSession('US', d).status !== 'open') continue;
    const v = arr[i];
    if (typeof v === 'number' && Number.isFinite(v)) out.push({ date: d, value: v });
  }
  return out;
}

function firstSeries(
  history: ColumnarHistory,
  keys: readonly string[],
  through: IsoDay,
): DatedPoint[] {
  for (const k of keys) {
    const pts = validUsOpenSeries(history, k, through);
    if (pts.length > 0) return pts;
  }
  return [];
}

function atSessionValue(pts: readonly DatedPoint[], session: IsoDay): number | null {
  const last = pts.at(-1);
  return last && last.date === session ? last.value : null;
}

function smaTail(pts: readonly DatedPoint[], period: number): number | null {
  if (pts.length < period) return null;
  let sum = 0;
  for (let i = pts.length - period; i < pts.length; i += 1) sum += pts[i]!.value;
  return sum / period;
}

function pctBack(pts: readonly DatedPoint[], periods: number): number | null {
  if (pts.length <= periods) return null;
  const cur = pts[pts.length - 1]!.value;
  const prev = pts[pts.length - 1 - periods]!.value;
  if (!(prev > 0)) return null;
  return ((cur - prev) / prev) * 100;
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function round1(v: number): number {
  return Math.round(v * 10) / 10;
}

export interface RegimeBaselineSnapshot {
  readonly inputs: MarketRegimeInputs;
  readonly regime: RegimeSummary;
  readonly us10yMin252: number | null;
  readonly us10yMax252: number | null;
  readonly alignedWithOfficial: boolean;
}

/**
 * Reconstructs deterministic MarketRegimeInputs from ColumnarHistory up to `through`,
 * mirroring the pipeline's US-open session filter and 60-session hysteresis latches
 * so What-If simulations run directly through the official `classifyMarketRegime()`.
 */
export function extractRegimeBaselineFromHistory(
  history: ColumnarHistory,
  through: IsoDay,
  officialRegime?: RegimeSummary | null,
): RegimeBaselineSnapshot {
  const spx = firstSeries(history, ['spx', 'SPX', '^GSPC'], through);
  const breadth50 = firstSeries(history, ['breadth50'], through);
  const vix = firstSeries(history, ['vix', 'VIX', '^VIX'], through);
  const vix3m = firstSeries(history, ['vix3m', 'VIX3M'], through);
  const hyRaw = firstSeries(history, ['hyOas', 'hyOAS', 'hy_oas'], through);
  const dgs10 = firstSeries(history, ['dgs10', 'us10y', 'tnx'], through);
  const sox = firstSeries(history, ['sox', 'SOX', '^SOX'], through);
  const soxx = firstSeries(history, ['soxx', 'SOXX'], through);
  const rsp = firstSeries(history, ['rsp', 'RSP'], through);
  const advRatio = firstSeries(history, ['advanceRatio'], through);
  const distDays = firstSeries(history, ['distributionDays'], through);

  const spxClose = atSessionValue(spx, through);
  const sma50 = smaTail(spx, 50);
  const sma200 = smaTail(spx, 200);
  const spxTail70 = spx.slice(-70);
  const sma50SlopePositive =
    sma50 !== null && spxTail70.length >= 60
      ? sma50 >= spxTail70.slice(0, 50).reduce((s, p) => s + p.value, 0) / 50
      : null;

  let breadthLatchedWeak = false;
  for (const pt of breadth50.slice(-60)) {
    if (pt.value < THRESHOLDS.breadth.weakBelow) breadthLatchedWeak = true;
    else if (pt.value >= THRESHOLDS.breadth.holdExitAt) breadthLatchedWeak = false;
  }

  const vixExitBelow = THRESHOLDS.volatility.calmBelow + THRESHOLDS.volatility.calmBufferPt;
  let volLatchedStress = false;
  for (const pt of vix.slice(-60)) {
    if (pt.value >= THRESHOLDS.volatility.stressAt) volLatchedStress = true;
    else if (pt.value < vixExitBelow) volLatchedStress = false;
  }

  // history.json stores hyOas in percentage points (e.g. 3.52) OR bp (e.g. 352); normalize cleanly to bp.
  const hyScale = hyRaw.at(-1) && hyRaw.at(-1)!.value < 30 ? 100 : 1;
  const hyBpSeries = hyRaw.map((p) => ({ date: p.date, value: round1(p.value * hyScale) }));
  const hyLatest = hyBpSeries.at(-1) ?? null;
  const hyPrev5 = hyBpSeries.length >= 6 ? hyBpSeries[hyBpSeries.length - 6]! : null;
  const hyPrev20 = hyBpSeries.length >= 21 ? hyBpSeries[hyBpSeries.length - 21]! : null;
  let hy20StressLatched = false;
  const hyStart = Math.max(20, hyBpSeries.length - 60);
  for (let i = hyStart; i < hyBpSeries.length; i += 1) {
    const d20 = hyBpSeries[i]!.value - hyBpSeries[i - 20]!.value;
    if (d20 >= THRESHOLDS.credit.widen20dBp * THRESHOLDS.credit.stress20dMultiple) hy20StressLatched = true;
    else if (d20 < THRESHOLDS.credit.widen20dBp) hy20StressLatched = false;
  }

  const dgsLatest = dgs10.at(-1) ?? null;
  const dgsPrev20 = dgs10.length >= 21 ? dgs10[dgs10.length - 21]! : null;
  const us10yDelta20dBp =
    dgsLatest && dgsPrev20 ? round1((dgsLatest.value - dgsPrev20.value) * 100) : null;
  const dgsTail = dgs10.slice(-252).map((p) => p.value);
  const us10yMin252 = dgsTail.length >= 20 ? Math.min(...dgsTail) : null;
  const us10yMax252 = dgsTail.length >= 20 ? Math.max(...dgsTail) : null;
  const us10yRangePosition =
    dgsLatest && us10yMin252 !== null && us10yMax252 !== null && us10yMax252 > us10yMin252
      ? (dgsLatest.value - us10yMin252) / (us10yMax252 - us10yMin252)
      : null;

  const soxClose = atSessionValue(sox, through);
  const soxTail252 = sox.slice(-252);
  let soxFrom52wHighPct: number | null = null;
  if (soxClose !== null && soxTail252.length >= 20) {
    const peak = Math.max(...soxTail252.map((p) => p.value));
    if (peak > 0) soxFrom52wHighPct = round2(((soxClose - peak) / peak) * 100);
  }

  const soxx5d = atSessionValue(soxx, through) !== null ? pctBack(soxx, 5) : null;
  const rsp5d = atSessionValue(rsp, through) !== null ? pctBack(rsp, 5) : null;
  const semisVsRsp5dPp =
    soxx5d !== null && rsp5d !== null ? round2(soxx5d - rsp5d) : null;

  const inputs: MarketRegimeInputs = {
    asOf: through,
    trend: {
      spxClose,
      sma50,
      sma200,
      sma50SlopePositive,
    },
    breadth: {
      pctAbove50: atSessionValue(breadth50, through),
      latchedWeak: breadthLatchedWeak,
    },
    volatility: {
      vix: atSessionValue(vix, through),
      vix3m: atSessionValue(vix3m, through),
      vix5dChangePct: atSessionValue(vix, through) !== null ? pctBack(vix, 5) : null,
      latchedStress: volLatchedStress,
    },
    credit: {
      asOf: hyLatest?.date ?? null,
      hyOasBp: hyLatest?.value ?? null,
      hyDelta5dBp: hyLatest && hyPrev5 ? round1(hyLatest.value - hyPrev5.value) : null,
      hyDelta20dBp: hyLatest && hyPrev20 ? round1(hyLatest.value - hyPrev20.value) : null,
      hy20StressLatched,
    },
    rates: {
      asOf: dgsLatest?.date ?? null,
      us10yDelta20dBp,
      us10yRangePosition,
      us10yLevelPct: dgsLatest?.value ?? null,
      spx20dPct: spxClose !== null ? pctBack(spx, 20) : null,
    },
    leadership: {
      semisVsRsp5dPp,
      advanceRatio: atSessionValue(advRatio, through),
      distributionDays: atSessionValue(distDays, through),
      soxx1dPct: atSessionValue(soxx, through) !== null ? pctBack(soxx, 1) : null,
      soxFrom52wHighPct,
    },
  };

  const regime = classifyMarketRegime(inputs);
  const alignedWithOfficial = officialRegime
    ? regime.verdict === officialRegime.verdict &&
      regime.axes.every((ax) => {
        const ref = officialRegime.axes.find((o) => o.axis === ax.axis);
        return ref?.state === ax.state;
      })
    : true;

  return {
    inputs,
    regime,
    us10yMin252,
    us10yMax252,
    alignedWithOfficial,
  };
}

export interface RegimeWhatIfOverrides {
  /** Hypothetical additional move in S&P 500 from latest close, in percent. */
  readonly spxShockPct?: number;
  /** Hypothetical S&P 500 % above 50-day SMA (0 .. 100). */
  readonly breadth50Pct?: number;
  /** Hypothetical VIX level. */
  readonly vixLevel?: number;
  /** Hypothetical High-Yield OAS level in bp. */
  readonly hyOasBp?: number;
  /** Hypothetical 20-day US 10Y yield change in bp. */
  readonly us10yDelta20dBp?: number;
  /** Hypothetical SOX drawdown from 52w high in % (-50 .. 0). */
  readonly soxFrom52wHighPct?: number;
}

export interface AxisFlipDiff {
  readonly axis: AxisAssessment['axis'];
  readonly labelKo: string;
  readonly before: AxisAssessment['state'];
  readonly after: AxisAssessment['state'];
  readonly beforeLabel: string;
  readonly afterLabel: string;
}

export interface RegimeSimulationResult {
  readonly baseline: RegimeSummary;
  readonly simulated: RegimeSummary;
  readonly nextInputs: MarketRegimeInputs;
  readonly changedAxes: readonly AxisFlipDiff[];
  readonly verdictChanged: boolean;
  readonly direction: 'improved' | 'worsened' | 'same';
}

export function simulateRegimeWhatIf(
  baselineInputs: MarketRegimeInputs,
  overrides: RegimeWhatIfOverrides,
  bounds?: { readonly us10yMin252: number | null; readonly us10yMax252: number | null },
): RegimeSimulationResult {
  const baseline = classifyMarketRegime(baselineInputs);

  // 1. Trend: pure compound shock on close & 20d return; never fabricate a 50-day slope flip.
  const spxShock = isFiniteNumber(overrides.spxShockPct) ? overrides.spxShockPct : 0;
  const nextSpxClose =
    baselineInputs.trend.spxClose !== null
      ? round2(baselineInputs.trend.spxClose * (1 + spxShock / 100))
      : null;

  // 2. Breadth
  const nextBreadth =
    isFiniteNumber(overrides.breadth50Pct) && baselineInputs.breadth.pctAbove50 !== null
      ? overrides.breadth50Pct
      : baselineInputs.breadth.pctAbove50;
  const nextBreadthLatch =
    nextBreadth !== null && nextBreadth >= THRESHOLDS.breadth.holdExitAt
      ? false
      : nextBreadth !== null && nextBreadth < THRESHOLDS.breadth.weakBelow
        ? true
        : baselineInputs.breadth.latchedWeak;

  // 3. Volatility: co-move VIX3M with VIX (0.55 empirical sensitivity) so moderate VIX shifts
  //    do not falsely invert a frozen VIX3M, and preserve prior 4-day base when computing 5d % change.
  const baseVix = baselineInputs.volatility.vix;
  const baseVix3m = baselineInputs.volatility.vix3m;
  const hasVixOverride = isFiniteNumber(overrides.vixLevel) && baseVix !== null;
  const nextVix = hasVixOverride ? overrides.vixLevel! : baseVix;
  const nextVix3m =
    hasVixOverride && baseVix3m !== null
      ? round2(Math.max(10, baseVix3m + (nextVix! - baseVix) * 0.55))
      : baseVix3m;
  let nextVix5d = baselineInputs.volatility.vix5dChangePct;
  if (hasVixOverride && baseVix > 0) {
    const base5d = baselineInputs.volatility.vix5dChangePct;
    const vix5dAgo =
      isFiniteNumber(base5d) && base5d > -95 ? baseVix / (1 + base5d / 100) : baseVix;
    nextVix5d = vix5dAgo > 0 ? round2(((nextVix! - vix5dAgo) / vix5dAgo) * 100) : null;
  }
  const vixExitBelow = THRESHOLDS.volatility.calmBelow + THRESHOLDS.volatility.calmBufferPt;
  const nextVolLatch =
    nextVix !== null && nextVix < vixExitBelow
      ? false
      : nextVix !== null && nextVix >= THRESHOLDS.volatility.stressAt
        ? true
        : baselineInputs.volatility.latchedStress;

  // 4. Credit
  const baseHy = baselineInputs.credit.hyOasBp;
  const hasHyOverride = isFiniteNumber(overrides.hyOasBp) && baseHy !== null;
  const nextHy = hasHyOverride ? overrides.hyOasBp! : baseHy;
  const hyShift = hasHyOverride ? nextHy! - baseHy : 0;
  const nextHyD5 =
    baselineInputs.credit.hyDelta5dBp !== null
      ? round1(baselineInputs.credit.hyDelta5dBp + hyShift)
      : hyShift !== 0
        ? round1(hyShift)
        : null;
  const nextHyD20 =
    baselineInputs.credit.hyDelta20dBp !== null
      ? round1(baselineInputs.credit.hyDelta20dBp + hyShift)
      : hyShift !== 0
        ? round1(hyShift)
        : null;
  const nextHyLatch =
    nextHyD20 !== null && nextHyD20 < THRESHOLDS.credit.widen20dBp
      ? false
      : nextHyD20 !== null && nextHyD20 >= THRESHOLDS.credit.widen20dBp * THRESHOLDS.credit.stress20dMultiple
        ? true
        : baselineInputs.credit.hy20StressLatched;

  // 5. Rates
  const baseRateD20 = baselineInputs.rates.us10yDelta20dBp;
  const hasRateOverride = isFiniteNumber(overrides.us10yDelta20dBp) && baseRateD20 !== null;
  const nextRateD20 = hasRateOverride ? overrides.us10yDelta20dBp! : baseRateD20;
  let nextRateRangePos = baselineInputs.rates.us10yRangePosition ?? null;
  let nextRateLevel = baselineInputs.rates.us10yLevelPct ?? null;
  if (hasRateOverride && nextRateLevel !== null) {
    const rateShiftPct = (nextRateD20! - baseRateD20) / 100;
    nextRateLevel = round2(nextRateLevel + rateShiftPct);
    if (bounds && bounds.us10yMin252 !== null && bounds.us10yMax252 !== null && bounds.us10yMax252 > bounds.us10yMin252) {
      nextRateRangePos = Math.max(
        0,
        Math.min(1, (nextRateLevel - bounds.us10yMin252) / (bounds.us10yMax252 - bounds.us10yMin252)),
      );
    }
  }

  // 6. Leadership: pure drawdown lever with zero fabricated coupling coefficients.
  const nextSoxDrawdown =
    isFiniteNumber(overrides.soxFrom52wHighPct) && isFiniteNumber(baselineInputs.leadership.soxFrom52wHighPct)
      ? overrides.soxFrom52wHighPct
      : baselineInputs.leadership.soxFrom52wHighPct;

  const baseSpx20d = baselineInputs.rates.spx20dPct;
  const nextSpx20d =
    isFiniteNumber(baseSpx20d)
      ? round2(((1 + baseSpx20d / 100) * (1 + spxShock / 100) - 1) * 100)
      : baseSpx20d;

  const nextInputs: MarketRegimeInputs = {
    asOf: baselineInputs.asOf,
    trend: {
      ...baselineInputs.trend,
      spxClose: nextSpxClose,
    },
    breadth: {
      pctAbove50: nextBreadth,
      latchedWeak: nextBreadthLatch,
    },
    volatility: {
      ...baselineInputs.volatility,
      vix: nextVix,
      vix3m: nextVix3m,
      vix5dChangePct: nextVix5d,
      latchedStress: nextVolLatch,
    },
    credit: {
      ...baselineInputs.credit,
      hyOasBp: nextHy,
      hyDelta5dBp: nextHyD5,
      hyDelta20dBp: nextHyD20,
      hy20StressLatched: nextHyLatch,
    },
    rates: {
      ...baselineInputs.rates,
      us10yDelta20dBp: nextRateD20,
      us10yRangePosition: nextRateRangePos,
      us10yLevelPct: nextRateLevel,
      spx20dPct: nextSpx20d,
    },
    leadership: {
      ...baselineInputs.leadership,
      soxFrom52wHighPct: nextSoxDrawdown,
    },
  };

  const simulated = classifyMarketRegime(nextInputs);
  const changedAxes: AxisFlipDiff[] = [];
  for (const after of simulated.axes) {
    const before = baseline.axes.find((a) => a.axis === after.axis);
    if (before && before.state !== after.state) {
      changedAxes.push({
        axis: after.axis,
        labelKo: AXIS_LABEL_KO[after.axis],
        before: before.state,
        after: after.state,
        beforeLabel: before.label,
        afterLabel: after.label,
      });
    }
  }

  const beforeRank = VERDICT_RANK[baseline.verdict];
  const afterRank = VERDICT_RANK[simulated.verdict];
  const direction: RegimeSimulationResult['direction'] =
    afterRank > beforeRank ? 'improved' : afterRank < beforeRank ? 'worsened' : 'same';

  return {
    baseline,
    simulated,
    nextInputs,
    changedAxes,
    verdictChanged: baseline.verdict !== simulated.verdict,
    direction,
  };
}

export interface FlipTippingPoint {
  readonly axis: AxisAssessment['axis'];
  readonly labelKo: string;
  readonly direction: 'upgrade' | 'downgrade';
  readonly flipsOverallVerdict: boolean;
  readonly targetVerdict: MarketVerdict;
  readonly targetAxisLabel: string;
  readonly description: string;
  readonly overrides: RegimeWhatIfOverrides;
}

export interface ComboFlipPath {
  readonly axes: readonly [AxisAssessment['axis'], AxisAssessment['axis']];
  readonly direction: 'upgrade' | 'downgrade';
  readonly targetVerdict: MarketVerdict;
  readonly description: string;
  readonly overrides: RegimeWhatIfOverrides;
}

export interface RegimeFlipAnalysis {
  readonly currentVerdict: MarketVerdict;
  readonly upgradePoints: readonly FlipTippingPoint[];
  readonly downgradePoints: readonly FlipTippingPoint[];
  readonly comboUpgradePaths: readonly ComboFlipPath[];
  readonly comboDowngradePaths: readonly ComboFlipPath[];
  readonly summaryLine: string;
}

/**
 * Deterministically sweeps single-axis counterfactual probes across `classifyMarketRegime()`
 * to find the nearest real-world tipping points that change an axis or overall market verdict.
 */
export function computeMinimalFlipPaths(
  baselineInputs: MarketRegimeInputs,
  bounds?: { readonly us10yMin252: number | null; readonly us10yMax252: number | null },
): RegimeFlipAnalysis {
  const base = classifyMarketRegime(baselineInputs);
  const baseRank = VERDICT_RANK[base.verdict];
  const stateRank = (s: AxisAssessment['state']) =>
    s === 'favorable' ? 2 : s === 'neutral' ? 1 : s === 'burden' ? 0 : -1;

  const upgrades: FlipTippingPoint[] = [];
  const downgrades: FlipTippingPoint[] = [];

  const probeAxis = (
    axis: AxisAssessment['axis'],
    dir: 'upgrade' | 'downgrade',
    candidates: readonly { readonly overrides: RegimeWhatIfOverrides; readonly desc: string }[],
  ) => {
    const baseAxis = base.axes.find((a) => a.axis === axis);
    if (!baseAxis || baseAxis.state === 'unknown') return;
    const baseStateR = stateRank(baseAxis.state);
    for (const c of candidates) {
      const res = simulateRegimeWhatIf(baselineInputs, c.overrides, bounds);
      const nextAxis = res.simulated.axes.find((a) => a.axis === axis);
      if (!nextAxis) continue;
      const nextStateR = stateRank(nextAxis.state);
      const nextVerdictR = VERDICT_RANK[res.simulated.verdict];
      const matchesDir =
        dir === 'upgrade'
          ? nextStateR > baseStateR || nextVerdictR > baseRank
          : nextStateR < baseStateR || nextVerdictR < baseRank;
      if (matchesDir) {
        const pt: FlipTippingPoint = {
          axis,
          labelKo: AXIS_LABEL_KO[axis],
          direction: dir,
          flipsOverallVerdict: res.verdictChanged,
          targetVerdict: res.simulated.verdict,
          targetAxisLabel: nextAxis.label,
          description: c.desc,
          overrides: c.overrides,
        };
        if (dir === 'upgrade') upgrades.push(pt);
        else downgrades.push(pt);
        return;
      }
    }
  };

  if (baselineInputs.trend.spxClose !== null) {
    probeAxis(
      'trend',
      'upgrade',
      [0.5, 1, 1.5, 2, 3, 4, 5, 7, 10].map((pct) => ({
        overrides: { spxShockPct: pct },
        desc: `S&P 500 +${pct}% 반등`,
      })),
    );
    probeAxis(
      'trend',
      'downgrade',
      [-0.5, -1, -1.5, -2, -3, -4, -5, -7, -10].map((pct) => ({
        overrides: { spxShockPct: pct },
        desc: `S&P 500 ${pct}% 하락`,
      })),
    );
  }

  if (baselineInputs.breadth.pctAbove50 !== null) {
    const cur = baselineInputs.breadth.pctAbove50;
    probeAxis(
      'breadth',
      'upgrade',
      [45, 50, 55, 60, 65, 70]
        .filter((v) => v > cur)
        .map((v) => ({
          overrides: { breadth50Pct: v },
          desc: `50일선 위 종목 ${v}% 회복 (+${(v - cur).toFixed(1)}%p)`,
        })),
    );
    probeAxis(
      'breadth',
      'downgrade',
      [58, 50, 45, 39, 35, 30]
        .filter((v) => v < cur)
        .map((v) => ({
          overrides: { breadth50Pct: v },
          desc: `50일선 위 종목 ${v}% 이탈 (${(v - cur).toFixed(1)}%p)`,
        })),
    );
  }

  if (baselineInputs.volatility.vix !== null) {
    const cur = baselineInputs.volatility.vix;
    probeAxis(
      'volatility',
      'upgrade',
      [24, 21, 18.5, 17.5, 15, 13]
        .filter((v) => v < cur)
        .map((v) => ({
          overrides: { vixLevel: v },
          desc: `VIX ${v} 이하 안정`,
        })),
    );
    probeAxis(
      'volatility',
      'downgrade',
      [19, 21, 23, 25, 28, 32]
        .filter((v) => v > cur)
        .map((v) => ({
          overrides: { vixLevel: v },
          desc: `VIX ${v} 돌파 (+${(v - cur).toFixed(1)}pt)`,
        })),
    );
  }

  if (baselineInputs.credit.hyOasBp !== null) {
    const cur = baselineInputs.credit.hyOasBp;
    probeAxis(
      'credit',
      'upgrade',
      [440, 400, 345, 320, 300]
        .filter((v) => v < cur)
        .map((v) => ({
          overrides: { hyOasBp: v },
          desc: `HY 스프레드 ${v}bp 축소 (${Math.round(v - cur)}bp)`,
        })),
    );
    probeAxis(
      'credit',
      'downgrade',
      [360, 380, 400, 450, 500]
        .filter((v) => v > cur)
        .map((v) => ({
          overrides: { hyOasBp: v },
          desc: `HY 스프레드 ${v}bp 확대 (+${Math.round(v - cur)}bp)`,
        })),
    );
  }

  if (baselineInputs.rates.us10yDelta20dBp !== null) {
    const cur = baselineInputs.rates.us10yDelta20dBp;
    // Handle both positive rate-spike calming (down toward 0bp) and negative growth-scare calming (up toward 0bp).
    const upSteps =
      cur < 0
        ? [-20, -15, -10, -5, 0].filter((v) => v > cur)
        : [10, 5, 0, -10, -20].filter((v) => v < cur);
    probeAxis(
      'rates',
      'upgrade',
      upSteps.map((v) => ({
        overrides: { us10yDelta20dBp: v },
        desc: `미 10Y 20일 변화 ${v > 0 ? `+${v}` : v}bp 진정`,
      })),
    );
    probeAxis(
      'rates',
      'downgrade',
      [20, 26, 35, 45]
        .filter((v) => v > cur)
        .map((v) => ({
          overrides: { us10yDelta20dBp: v },
          desc: `미 10Y 20일 +${v}bp 급등`,
        })),
    );
  }

  if (isFiniteNumber(baselineInputs.leadership.soxFrom52wHighPct)) {
    const cur = baselineInputs.leadership.soxFrom52wHighPct;
    probeAxis(
      'leadership',
      'upgrade',
      [-19, -15, -10, -5]
        .filter((v) => v > cur)
        .map((v) => ({
          overrides: { soxFrom52wHighPct: v },
          desc: `반도체(SOX) 고점 대비 ${v}% 이내 회복`,
        })),
    );
    probeAxis(
      'leadership',
      'downgrade',
      [-21, -25, -30]
        .filter((v) => v < cur)
        .map((v) => ({
          overrides: { soxFrom52wHighPct: v },
          desc: `반도체(SOX) 고점 대비 ${v}% 이탈`,
        })),
    );
  }

  upgrades.sort((a, b) => Number(b.flipsOverallVerdict) - Number(a.flipsOverallVerdict));
  downgrades.sort((a, b) => Number(b.flipsOverallVerdict) - Number(a.flipsOverallVerdict));

  // Search minimal 2-axis combinations when single-axis flips do not change the overall verdict.
  const findCombos = (
    points: readonly FlipTippingPoint[],
    dir: 'upgrade' | 'downgrade',
  ): ComboFlipPath[] => {
    const nonFlipping = points.filter((p) => !p.flipsOverallVerdict);
    if (nonFlipping.length < 2) return [];
    const combos: ComboFlipPath[] = [];
    for (let i = 0; i < nonFlipping.length; i += 1) {
      for (let j = i + 1; j < nonFlipping.length; j += 1) {
        const a = nonFlipping[i]!;
        const b = nonFlipping[j]!;
        const merged: RegimeWhatIfOverrides = { ...a.overrides, ...b.overrides };
        const res = simulateRegimeWhatIf(baselineInputs, merged, bounds);
        const nextR = VERDICT_RANK[res.simulated.verdict];
        if ((dir === 'upgrade' && nextR > baseRank) || (dir === 'downgrade' && nextR < baseRank)) {
          combos.push({
            axes: [a.axis, b.axis],
            direction: dir,
            targetVerdict: res.simulated.verdict,
            description: `${a.description} + ${b.description}`,
            overrides: merged,
          });
        }
      }
    }
    return combos.slice(0, 3);
  };

  const comboUpgradePaths = upgrades.some((u) => u.flipsOverallVerdict)
    ? []
    : findCombos(upgrades, 'upgrade');
  const comboDowngradePaths = downgrades.some((d) => d.flipsOverallVerdict)
    ? []
    : findCombos(downgrades, 'downgrade');

  const topUp = upgrades[0];
  const topComboUp = comboUpgradePaths[0];
  const topDn = downgrades[0];
  const topComboDn = comboDowngradePaths[0];
  const parts: string[] = [];
  if (topUp?.flipsOverallVerdict) {
    parts.push(`완화 전환: ${topUp.description} 시 종합 판정 '${topUp.targetVerdict}' 전환`);
  } else if (topComboUp) {
    parts.push(`2축 완화 전환: ${topComboUp.description} 시 종합 판정 '${topComboUp.targetVerdict}' 전환`);
  } else if (topUp) {
    parts.push(`개선 1순위: ${topUp.description} 시 ${topUp.labelKo} 축 '${topUp.targetAxisLabel}' 전환`);
  }
  if (topDn?.flipsOverallVerdict) {
    parts.push(`악화 경계: ${topDn.description} 시 종합 판정 '${topDn.targetVerdict}' 악화`);
  } else if (topComboDn) {
    parts.push(`2축 악화 경계: ${topComboDn.description} 시 종합 판정 '${topComboDn.targetVerdict}' 악화`);
  } else if (topDn) {
    parts.push(`주의 경계: ${topDn.description} 시 ${topDn.labelKo} 축 '${topDn.targetAxisLabel}' 전환`);
  }

  return {
    currentVerdict: base.verdict,
    upgradePoints: upgrades,
    downgradePoints: downgrades,
    comboUpgradePaths,
    comboDowngradePaths,
    summaryLine: parts.join(' · ') || '핵심 6축 지표의 추가 변동에 따라 종합 판정이 바뀝니다.',
  };
}

export interface RegimeStressPreset {
  readonly id: string;
  readonly label: string;
  readonly hint: string;
  readonly build: (base: MarketRegimeInputs) => RegimeWhatIfOverrides;
}

export const REGIME_STRESS_PRESETS: readonly RegimeStressPreset[] = [
  {
    id: 'baseline',
    label: '현재 종가',
    hint: '실제 관측 기준값으로 초기화',
    build: () => ({}),
  },
  {
    id: 'broad-recovery',
    label: '추세·폭 동반 회복',
    hint: 'S&P +4% · 시장 폭 62% · VIX 15 · 금리 안정',
    build: (base) => ({
      ...(base.trend.spxClose !== null ? { spxShockPct: 4 } : {}),
      ...(base.breadth.pctAbove50 !== null ? { breadth50Pct: 62 } : {}),
      ...(base.volatility.vix !== null ? { vixLevel: 15 } : {}),
      ...(base.rates.us10yDelta20dBp !== null ? { us10yDelta20dBp: -5 } : {}),
    }),
  },
  {
    id: 'rate-shock',
    label: '금리 급등 압박',
    hint: '미 10Y +35bp · VIX 23 · S&P -3%',
    build: (base) => ({
      ...(base.trend.spxClose !== null ? { spxShockPct: -3 } : {}),
      ...(base.rates.us10yDelta20dBp !== null ? { us10yDelta20dBp: 35 } : {}),
      ...(base.volatility.vix !== null ? { vixLevel: 23 } : {}),
    }),
  },
  {
    id: 'credit-stress',
    label: '신용·변동성 충격',
    hint: 'HY 460bp · VIX 28 · 시장 폭 34% · S&P -6%',
    build: (base) => ({
      ...(base.trend.spxClose !== null ? { spxShockPct: -6 } : {}),
      ...(base.breadth.pctAbove50 !== null ? { breadth50Pct: 34 } : {}),
      ...(base.volatility.vix !== null ? { vixLevel: 28 } : {}),
      ...(base.credit.hyOasBp !== null ? { hyOasBp: 460 } : {}),
    }),
  },
];
