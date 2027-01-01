import { useMemo } from 'react';
import type { ColumnarHistory, DailyBrief } from '@aio/contracts';
import {
  classifyMacroQuadrant,
  evaluateCrossAssetSignals,
  evaluateReboundStages,
  resolveMarketCalendarSession,
  type IndexBarForFtd,
} from '@aio/domain';
import { extractSeriesTail, latestValid, seriesDelta, seriesPercentile1Y } from '@/lib/history';

export interface MetricPoint {
  readonly value: number;
  readonly asOf: string;
}

function readFirstValid(history: ColumnarHistory | null, keys: readonly string[]): MetricPoint | null {
  for (const k of keys) {
    const pt = latestValid(history, k);
    if (pt) return pt;
  }
  return null;
}

export function payrollWindows(history: ColumnarHistory | null) {
  const current = readFirstValid(history, ['payroll3m', 'payrolls3m']);
  const prior = readFirstValid(history, ['payrollPrior3m', 'payrollsPrior3m']);
  // The monthly columns can carry an older observation independently.
  // Never compare non-adjacent windows, or use an older current than prior.
  return {
    payroll3mAvgK: current && (!prior || current.asOf >= prior.asOf) ? current.value : null,
    payrollPrior3mAvgK: current && prior && current.asOf === prior.asOf ? prior.value : null,
  };
}

function readBriefFact(brief: DailyBrief | null, factIds: readonly string[]): MetricPoint | null {
  if (!brief) return null;
  for (const id of factIds) {
    const found = brief.facts.find((f) => f.id === id);
    if (found && found.observation.kind === 'ok' && typeof found.observation.value === 'number') {
      return { value: found.observation.value, asOf: found.observation.asOf };
    }
  }
  return null;
}

function readFirstDelta(
  history: ColumnarHistory | null,
  keys: readonly string[],
  lookback: number,
  mode: 'abs' | 'pct' | 'bp',
) {
  for (const k of keys) {
    const d = seriesDelta(history, k, lookback, mode);
    if (d !== null) return d;
  }
  return null;
}

function readFirstPercentile1Y(history: ColumnarHistory | null, keys: readonly string[]): number | null {
  for (const k of keys) {
    const p = seriesPercentile1Y(history, k);
    if (p !== null) return p;
  }
  return null;
}

export function formatDeltaTag(
  val: number | null,
  mode: 'bp' | 'pct' | 'abs',
  lookbackLabel = '20D',
): string | null {
  if (val === null || !Number.isFinite(val)) return null;
  if (mode === 'bp') return `${lookbackLabel} ${val > 0 ? '+' : ''}${Math.round(val)}bp`;
  if (mode === 'pct') return `${lookbackLabel} ${val > 0 ? '+' : ''}${val.toFixed(1)}%`;
  return `${lookbackLabel} ${val > 0 ? '+' : ''}${val.toFixed(1)}`;
}

export const CROSS_IMPLICATION_KO: Readonly<Record<string, string>> = {
  us10y: '금리 급등 시 성장주 할인율 압박, 안정 시 밸류에이션 부담 완화',
  credit_oas: '신용 스프레드 확대는 위험자산 전반의 유동성 경색 선행 신호',
  oil: '유가 급등은 물가 재가속·연준 긴축 우려를 자극하는 상방 압력',
  dxy: '달러 강세는 신흥국 자금 유출·글로벌 유동성 축소 압력',
  usdkrw: '환율 상승은 한국 증시 외국인 수급 부담·수출주 환효과 혼재',
};

export function useMarketMetrics(brief: DailyBrief | null, history: ColumnarHistory | null) {
  return useMemo(() => {
    const us3m = readFirstValid(history, ['us3m', 'dgs3mo', 'treasury3m']);
    const us1y = readFirstValid(history, ['us1y', 'dgs1', 'treasury1y']);
    const us2y = readFirstValid(history, ['us2y', 'dgs2', 'treasury2y']);
    const us5y = readFirstValid(history, ['us5y', 'dgs5', 'treasury5y']);
    const us10y =
      readFirstValid(history, ['dgs10', 'us10y', 'treasury10y', 'tnx']) ??
      readBriefFact(brief, ['macro:us10y']);
    const us30y = readFirstValid(history, ['us30y', 'dgs30', 'treasury30y']);
    const real10y = readFirstValid(history, ['real10y', 'realYield10', 'dfii10']);
    const hyOas =
      readFirstValid(history, ['hyOas', 'hy_oas', 'hyOasBp', 'bamlh0a0hym2']) ??
      readBriefFact(brief, ['macro:hy_oas']);
    const vix = readFirstValid(history, ['vix', 'VIX']);
    const move = readFirstValid(history, ['move', 'MOVE']);
    const dxy = readFirstValid(history, ['dxy', 'DXY', 'dollar']);
    const usdkrw =
      readFirstValid(history, ['usdkrw', 'usdKrw', 'USDKRW', 'krw']) ??
      readBriefFact(brief, ['macro:usdkrw']);
    const oil = readFirstValid(history, ['wti', 'brent', 'oil', 'CL=F']);
    const gold = readFirstValid(history, ['gold', 'GC=F']);
    const tlt = readFirstValid(history, ['tlt', 'TLT']);
    const breadth50 = readFirstValid(history, ['breadth50', 'pctAbove50']);
    const breadth200 = readFirstValid(history, ['breadth200', 'pctAbove200']);
    const fearGreed = readFirstValid(history, ['fearGreed', 'fear_greed', 'fg']);
    const sahm = readFirstValid(history, ['sahmGap', 'sahm']);
    const sofrSpread = readFirstValid(history, ['sofrIorb', 'sofr_iorb']);
    const pceYoy =
      readBriefFact(brief, ['macro:core_pce']) ??
      readFirstValid(history, ['corePceYoy', 'core_pce_yoy']);
    const pce3m = readFirstValid(history, ['corePce3m', 'core_pce_3m']);
    const cpiYoy =
      readBriefFact(brief, ['macro:core_cpi']) ??
      readFirstValid(history, ['coreCpiYoy', 'core_cpi_yoy']);
    const cpi3m = readFirstValid(history, ['coreCpi3m', 'core_cpi_3m']);

    const us10yD20 = readFirstDelta(history, ['dgs10', 'us10y', 'treasury10y', 'tnx'], 20, 'bp');
    const hyD20 = readFirstDelta(history, ['hyOas', 'hy_oas', 'hyOasBp', 'bamlh0a0hym2'], 20, 'abs');
    const vixD5 = readFirstDelta(history, ['vix', 'VIX'], 5, 'pct');
    const moveD20 = readFirstDelta(history, ['move', 'MOVE'], 20, 'pct');
    const oilD20 = readFirstDelta(history, ['wti', 'brent', 'oil', 'CL=F'], 20, 'pct');
    const dxyD20 = readFirstDelta(history, ['dxy', 'DXY', 'dollar'], 20, 'pct');
    const krwD20 = readFirstDelta(history, ['usdkrw', 'usdKrw', 'USDKRW', 'krw'], 20, 'pct');
    const spxD20 = readFirstDelta(history, ['spx', 'SPX', '^GSPC', 'spy'], 20, 'pct');
    const tltD20 = readFirstDelta(history, ['tlt', 'TLT'], 20, 'pct');
    const tnxTail = extractSeriesTail(history, 'tnx', 20).map((p) => p.value);

    const hyOasPct1y = readFirstPercentile1Y(history, ['hyOas', 'hy_oas', 'hyOasBp', 'bamlh0a0hym2']);
    const vixPct1y = readFirstPercentile1Y(history, ['vix', 'VIX']);
    const movePct1y = readFirstPercentile1Y(history, ['move', 'MOVE']);
    const us10yPct1y = readFirstPercentile1Y(history, ['dgs10', 'us10y', 'treasury10y', 'tnx']);
    const dxyPct1y = readFirstPercentile1Y(history, ['dxy', 'DXY', 'dollar']);
    const usdkrwPct1y = readFirstPercentile1Y(history, ['usdkrw', 'usdKrw', 'USDKRW', 'krw']);
    const oilPct1y = readFirstPercentile1Y(history, ['wti', 'brent', 'oil', 'CL=F']);

    const quadrant = classifyMacroQuadrant({
      asOf: history?.asOf ?? null,
      sahmGapPp: sahm?.value ?? null,
      ...payrollWindows(history),
      corePceYoyPct: pceYoy?.value ?? null,
      corePce3mAnnPct: pce3m?.value ?? null,
      coreCpiYoyPct: cpiYoy?.value ?? null,
      coreCpi3mAnnPct: cpi3m?.value ?? null,
    });

    const cross = evaluateCrossAssetSignals({
      us10yDelta20dBp: us10yD20,
      hyOasDelta20dBp: hyD20,
      oilDelta20dPct: oilD20,
      dxyDelta20dPct: dxyD20,
      usdKrwDelta20dPct: krwD20,
      spxDelta20dPct: spxD20,
    });

    const yieldPoints = [
      { tenor: '3M', yieldPct: us3m?.value ?? null },
      { tenor: '1Y', yieldPct: us1y?.value ?? null },
      { tenor: '2Y', yieldPct: us2y?.value ?? null },
      { tenor: '5Y', yieldPct: us5y?.value ?? null },
      { tenor: '10Y', yieldPct: us10y?.value ?? null },
      { tenor: '30Y', yieldPct: us30y?.value ?? null },
    ];
    const hasYieldCurve = yieldPoints.filter((p) => p.yieldPct !== null).length >= 2;

    return {
      us2y,
      us10y,
      us10yD20,
      hyD20,
      vixD5,
      moveD20,
      oilD20,
      dxyD20,
      krwD20,
      tnxTail,
      tlt,
      tltD20,
      real10y,
      hyOas,
      vix,
      move,
      dxy,
      usdkrw,
      oil,
      gold,
      breadth50,
      breadth200,
      fearGreed,
      sofrSpread,
      pceYoy,
      cpiYoy,
      quadrant,
      cross,
      yieldPoints,
      hasYieldCurve,
      percentiles1y: {
        hyOas: hyOasPct1y,
        vix: vixPct1y,
        move: movePct1y,
        us10y: us10yPct1y,
        dxy: dxyPct1y,
        usdkrw: usdkrwPct1y,
        oil: oilPct1y,
      },
    };
  }, [brief, history]);
}

export type MacroMetrics = ReturnType<typeof useMarketMetrics>;

export function useReboundInfo(
  briefSession: string | null | undefined,
  history: ColumnarHistory | null,
  breadth200Value: number | null,
) {
  return useMemo(() => {
    if (!history) return { tracker: null, hasHalfDayCaveat: false };
    const spxKey = ['spx', 'SPX', '^GSPC', 'spy'].find((k) => Boolean(history.series[k]));
    if (!spxKey) return { tracker: null, hasHalfDayCaveat: false };
    const spxVals = history.series[spxKey] ?? [];
    const volKey = ['spxVolume', 'spyVolume', 'volume'].find((k) => Boolean(history.series[k]));
    const volVals = volKey ? history.series[volKey] ?? [] : [];
    const bars: IndexBarForFtd[] = [];
    for (let i = 0; i < history.dates.length; i += 1) {
      const d = history.dates[i];
      const c = spxVals[i];
      if (!d || typeof c !== 'number' || !Number.isFinite(c)) continue;
      const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
      if (dow === 0 || dow === 6) continue;
      if (briefSession && d > briefSession) continue;
      const v = volVals[i];
      bars.push({
        date: d,
        close: c,
        volume: typeof v === 'number' && Number.isFinite(v) ? v : null,
      });
    }
    const recentBars = bars.slice(-90);
    const hasHalfDayCaveat = recentBars.slice(-10).some((b) => {
      const resolved = resolveMarketCalendarSession('US', b.date);
      return resolved.status === 'open' && resolved.halfDay;
    });
    const tracker = evaluateReboundStages({
      indexBars: recentBars,
      zweigThrustRatioSinceLow: null,
      monthEndAboveSma10: null,
      realizedVolUnderMedian: null,
      breadth200Pct: breadth200Value,
    });
    return { tracker, hasHalfDayCaveat };
  }, [briefSession, history, breadth200Value]);
}
