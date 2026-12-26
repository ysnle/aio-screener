import { asIsoDay, type ColumnarHistory, type IsoDay, type RegimeSummary } from '@aio/contracts';
import { classifyMarketRegime } from '@aio/domain';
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

function latestObsPair(
  macroHistory: V1MacroHistoryFile | null,
  seriesKey: string,
  lookbackOffset = 0,
): { value: number; date: IsoDay } | null {
  const obs = macroHistory?.series?.[seriesKey]?.observations;
  if (!Array.isArray(obs)) return null;
  const valid: Array<{ value: number; date: IsoDay }> = [];
  for (const pair of obs) {
    const date = asIsoDay(pair[0]);
    const value = typeof pair[1] === 'number' && Number.isFinite(pair[1]) ? pair[1] : null;
    if (date && value !== null) valid.push({ value, date });
  }
  const idx = valid.length - 1 - lookbackOffset;
  return idx >= 0 ? (valid[idx] ?? null) : null;
}

function rangePosition252(macroHistory: V1MacroHistoryFile | null, seriesKey: string): number | null {
  const obs = macroHistory?.series?.[seriesKey]?.observations;
  if (!Array.isArray(obs)) return null;
  const vals = obs
    .map((p) => p[1])
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
    .slice(-252);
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

  const vixLatest = latestValid(history, 'vix', usSession);
  const vix3mLatest = latestValid(history, 'vix3m', usSession);
  const spxAtSession = latestValid(history, 'spx', usSession);
  const sma50 = smaValid(history, 'spx', 50, usSession);
  const sma200 = smaValid(history, 'spx', 200, usSession);
  const sma50Prev = recentValidPoints(history, 'spx', 70, usSession);
  const sma50SlopePositive =
    sma50 !== null && sma50Prev.length >= 60
      ? sma50 >= sma50Prev.slice(0, 50).reduce((s, p) => s + p.value, 0) / 50
      : null;

  const hyLatest = latestObsPair(v1MacroHistory, 'hyOas', 0);
  const hyPrev5 = latestObsPair(v1MacroHistory, 'hyOas', 5);
  const hyPrev20 = latestObsPair(v1MacroHistory, 'hyOas', 20);
  const cccLatest = latestObsPair(v1MacroHistory, 'cccOas', 0);
  const cccPrev60 = latestObsPair(v1MacroHistory, 'cccOas', 60);
  const hyPrev60 = latestObsPair(v1MacroHistory, 'hyOas', 60);
  const dgs10Latest = latestObsPair(v1MacroHistory, 'dgs10', 0);
  const dgs10Prev20 = latestObsPair(v1MacroHistory, 'dgs10', 20);

  const hyOasBp =
    hyLatest !== null
      ? roundTo(hyLatest.value * 100, 1)
      : finiteOrNull(macroObj.hyOAS) !== null
        ? roundTo((macroObj.hyOAS as number) * 100, 1)
        : null;
  const hyOasAsOf = hyLatest?.date ?? asIsoDay(macroObj._asOf_hyOAS);
  const hyDelta5dBp =
    hyLatest !== null && hyPrev5 !== null
      ? roundTo((hyLatest.value - hyPrev5.value) * 100, 1)
      : finiteOrNull(macroObj.hyOASDelta5) !== null
        ? roundTo((macroObj.hyOASDelta5 as number) * 100, 1)
        : null;
  const hyDelta20dBp =
    hyLatest !== null && hyPrev20 !== null ? roundTo((hyLatest.value - hyPrev20.value) * 100, 1) : null;
  const cccGap60dBp =
    cccLatest !== null && cccPrev60 !== null && hyLatest !== null && hyPrev60 !== null
      ? roundTo(((cccLatest.value - cccPrev60.value) - (hyLatest.value - hyPrev60.value)) * 100, 1)
      : null;

  const us10yDelta20dBp =
    dgs10Latest !== null && dgs10Prev20 !== null
      ? roundTo((dgs10Latest.value - dgs10Prev20.value) * 100, 1)
      : null;

  const soxx5d = pctChangeSessionsBack(history, 'soxx', 5, usSession);
  const rsp5d = pctChangeSessionsBack(history, 'rsp', 5, usSession);
  const soxx1d = pctChangeSessionsBack(history, 'soxx', 1, usSession);
  const soxFrom52wHighPct = pctFromRollingHigh(history, 'sox', 252, usSession);
  const spx20d = pctChangeSessionsBack(history, 'spx', 20, usSession);
  const vix5d = pctChangeSessionsBack(history, 'vix', 5, usSession);
  const us10yLevelPct =
    dgs10Latest?.value ?? finiteOrNull(macroObj.dgs10) ?? latestValid(history, 'tnx', usSession)?.value ?? null;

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
  const hyObsAll = (v1MacroHistory?.series?.hyOas?.observations ?? [])
    .map((pair) => ({ date: asIsoDay(pair[0]), value: finiteOrNull(pair[1]) }))
    .filter((p): p is { date: IsoDay; value: number } => p.date !== null && p.value !== null);
  const hyStart = Math.max(20, hyObsAll.length - 60);
  for (let i = hyStart; i < hyObsAll.length; i += 1) {
    const d20Bp = (hyObsAll[i]!.value - hyObsAll[i - 20]!.value) * 100;
    if (d20Bp >= 50) hy20StressLatched = true;
    else if (d20Bp < 25) hy20StressLatched = false;
  }

  const marketRegime = classifyMarketRegime({
    asOf: usSession,
    trend: {
      spxClose: spxAtSession?.value ?? null,
      sma50,
      sma200,
      sma50SlopePositive,
    },
    breadth: {
      pctAbove50: latestValid(history, 'breadth50', usSession)?.value ?? null,
      latchedWeak: breadthLatchedWeak,
    },
    volatility: {
      vix: vixLatest?.value ?? null,
      vix3m: vix3mLatest?.value ?? null,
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
      us10yDelta20dBp,
      us10yRangePosition: rangePosition252(v1MacroHistory, 'dgs10'),
      us10yLevelPct,
      spx20dPct: spx20d,
    },
    leadership: {
      semisVsRsp5dPp: soxx5d !== null && rsp5d !== null ? roundTo(soxx5d - rsp5d, 2) : null,
      advanceRatio: latestValid(history, 'advanceRatio', usSession)?.value ?? null,
      distributionDays: latestValid(history, 'distributionDays', usSession)?.value ?? null,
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
