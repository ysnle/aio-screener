import { asIsoDay, type ColumnarHistory, type IsoDay, type RegimeSummary } from '@aio/contracts';
import { classifyMarketRegime, resolveMarketCalendarSession } from '@aio/domain';
import {
  latestValid,
  pctChangeSessionsBack,
  pctFromRollingHigh,
  recentValidPoints,
  smaValid,
} from '../history-converter';
import type { V1MacroHistoryFile } from './brief-sections-builder';
import { finiteOrNull, roundTo } from './fs-utils';

export interface MarketRegimeContext {
  readonly marketRegime: RegimeSummary;
  readonly spxAsOf: IsoDay | null;
  readonly dgs10Latest: { readonly value: number; readonly date: IsoDay } | null;
  readonly hyOasBp: number | null;
  readonly hyOasAsOf: IsoDay | null;
  readonly us10yLevelPct: number | null;
}

function observationsThrough(source: V1MacroHistoryFile | null, key: string, through: IsoDay) {
  const values = new Map<IsoDay, number>();
  for (const [stamp, raw] of source?.series?.[key]?.observations ?? []) {
    const date = asIsoDay(stamp);
    const value = finiteOrNull(raw);
    if (date && date <= through && value !== null && resolveMarketCalendarSession('US', date).status === 'open') {
      values.set(date, value);
    }
  }
  return [...values].sort(([a], [b]) => a.localeCompare(b)).map(([date, value]) => ({ date, value }));
}

function rangePosition252(series: readonly { value: number }[]): number | null {
  const vals = series.slice(-252).map(p => p.value);
  const curr = vals.at(-1);
  if (vals.length < 20 || curr === undefined) return null;
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  return hi > lo ? (curr - lo) / (hi - lo) : null;
}

/**
 * Assembles the 6-axis inputs (including 60-session hysteresis latches) and classifies the market regime.
 */
export function buildMarketRegimeContext(params: {
  readonly history: ColumnarHistory;
  readonly v1MacroHistory: V1MacroHistoryFile | null;
  readonly macroObj: Readonly<Record<string, unknown>>;
  readonly usSession: IsoDay;
}): MarketRegimeContext {
  const { history, v1MacroHistory, macroObj, usSession } = params;

  const atClose = (key: string) => {
    const point = latestValid(history, key, usSession);
    return point?.asOf === usSession ? point.value : null;
  };
  const change = (key: string, periods: number) => atClose(key) === null
    ? null : pctChangeSessionsBack(history, key, periods, usSession);
  const spxAtSession = latestValid(history, 'spx', usSession);
  const sma50 = smaValid(history, 'spx', 50, usSession);
  const sma200 = smaValid(history, 'spx', 200, usSession);
  const sma50Prev = recentValidPoints(history, 'spx', 70, usSession);
  const sma50SlopePositive =
    sma50 !== null && sma50Prev.length >= 60
      ? sma50 >= sma50Prev.slice(0, 50).reduce((s, p) => s + p.value, 0) / 50
      : null;

  const hyObsAll = observationsThrough(v1MacroHistory, 'hyOas', usSession);
  const ccc = observationsThrough(v1MacroHistory, 'cccOas', usSession);
  const yields = observationsThrough(v1MacroHistory, 'dgs10', usSession);
  const hyLatest = hyObsAll.at(-1) ?? null;
  const hyPrev5 = hyObsAll.at(-6) ?? null;
  const hyPrev20 = hyObsAll.at(-21) ?? null;
  const cccLatest = ccc.at(-1) ?? null;
  const cccPrev60 = ccc.at(-61) ?? null;
  const hyPrev60 = hyObsAll.at(-61) ?? null;
  const yieldDate = asIsoDay(macroObj._asOf_dgs10);
  const yieldValue = finiteOrNull(macroObj.dgs10);
  const dgs10Latest = yields.at(-1) ?? (yieldDate && yieldDate <= usSession && yieldValue !== null
    ? { date: yieldDate, value: yieldValue } : null);
  const dgs10Prev20 = yields.at(-21) ?? null;
  const fallbackDate = asIsoDay(macroObj._asOf_hyOAS);
  const hyOasAsOf = hyLatest?.date ?? (fallbackDate && fallbackDate <= usSession ? fallbackDate : null);
  const fallbackHy = finiteOrNull(macroObj.hyOAS);
  const hyOasBp = hyLatest ? roundTo(hyLatest.value * 100, 1)
    : hyOasAsOf && fallbackHy !== null ? roundTo(fallbackHy * 100, 1) : null;
  const hyDelta5dBp =
    hyLatest !== null && hyPrev5 !== null
      ? roundTo((hyLatest.value - hyPrev5.value) * 100, 1)
      : hyOasAsOf && fallbackDate === hyOasAsOf && finiteOrNull(macroObj.hyOASDelta5) !== null
        ? roundTo((macroObj.hyOASDelta5 as number) * 100, 1)
        : null;
  const hyDelta20dBp =
    hyLatest !== null && hyPrev20 !== null ? roundTo((hyLatest.value - hyPrev20.value) * 100, 1) : null;
  const cccGap60dBp =
    cccLatest !== null && cccPrev60 !== null && hyLatest !== null && hyPrev60 !== null
      && cccLatest.date === hyLatest.date && cccPrev60.date === hyPrev60.date
      ? roundTo(((cccLatest.value - cccPrev60.value) - (hyLatest.value - hyPrev60.value)) * 100, 1)
      : null;

  const us10yDelta20dBp =
    dgs10Latest !== null && dgs10Prev20 !== null
      ? roundTo((dgs10Latest.value - dgs10Prev20.value) * 100, 1)
      : null;

  const soxx5d = change('soxx', 5);
  const rsp5d = change('rsp', 5);
  const soxx1d = change('soxx', 1);
  const soxFrom52wHighPct = atClose('sox') === null ? null : pctFromRollingHigh(history, 'sox', 252, usSession);
  const spx20d = change('spx', 20);
  const vix5d = change('vix', 5);
  const us10yLevelPct = dgs10Latest?.value ?? atClose('tnx');

  // Compute 60-session hysteresis latches from cleaned trading-session history.
  let breadthLatchedWeak = false;
  for (const pt of recentValidPoints(history, 'breadth50', 60, usSession)) {
    if (pt.value < 40) breadthLatchedWeak = true;
    else if (pt.value >= 45) breadthLatchedWeak = false;
  }
  let volLatchedStress = false;
  for (const pt of recentValidPoints(history, 'vix', 60, usSession)) {
    if (pt.value >= 25) volLatchedStress = true;
    else if (pt.value < 19) volLatchedStress = false;
  }
  let hy20StressLatched = false;
  const hyStart = Math.max(20, hyObsAll.length - 60);
  for (let i = hyStart; i < hyObsAll.length; i += 1) {
    const d20Bp = (hyObsAll[i]!.value - hyObsAll[i - 20]!.value) * 100;
    if (d20Bp >= 50) hy20StressLatched = true;
    else if (d20Bp < 25) hy20StressLatched = false;
  }

  const marketRegime = classifyMarketRegime({
    asOf: usSession,
    trend: {
      spxClose: atClose('spx'),
      sma50,
      sma200,
      sma50SlopePositive,
    },
    breadth: {
      pctAbove50: atClose('breadth50'),
      latchedWeak: breadthLatchedWeak,
    },
    volatility: {
      vix: atClose('vix'),
      vix3m: atClose('vix3m'),
      vix5dChangePct: vix5d,
      latchedStress: volLatchedStress,
    },
    credit: {
      asOf: hyOasAsOf,
      hyOasBp,
      hyDelta5dBp,
      hyDelta20dBp,
      hy20StressLatched,
      cccGap60dBp,
    },
    rates: {
      asOf: dgs10Latest?.date ?? null,
      us10yDelta20dBp,
      us10yRangePosition: rangePosition252(yields),
      us10yLevelPct,
      spx20dPct: spx20d,
    },
    leadership: {
      semisVsRsp5dPp: soxx5d !== null && rsp5d !== null ? roundTo(soxx5d - rsp5d, 2) : null,
      advanceRatio: atClose('advanceRatio'),
      distributionDays: atClose('distributionDays'),
      soxx1dPct: soxx1d,
      soxFrom52wHighPct: soxFrom52wHighPct !== null ? roundTo(soxFrom52wHighPct, 2) : null,
    },
  });

  return {
    marketRegime,
    spxAsOf: spxAtSession?.asOf ?? null,
    dgs10Latest,
    hyOasBp,
    hyOasAsOf,
    us10yLevelPct,
  };
}
