import { isFiniteNumber, type OhlcvBar } from '@aio/contracts';
import { THRESHOLDS } from '../rules/thresholds';

export type MaOrderResult = 'up' | 'down' | 'mixed' | null;

/**
 * Moving-average alignment rule (fastest first, e.g., [price, ma5, ma10, ma20] or [ma20, ma50, ma100, ma200]).
 * Strict inequality: equal neighbors are 'mixed', never 'up' or 'down'.
 */
export function maOrder(values: readonly (number | null | undefined)[]): MaOrderResult {
  if (values.length < 2) return null;
  const nums: number[] = [];
  for (const v of values) {
    if (!isFiniteNumber(v)) return null;
    nums.push(v);
  }
  let allUp = true;
  let allDown = true;
  for (let i = 1; i < nums.length; i += 1) {
    const prev = nums[i - 1];
    const curr = nums[i];
    if (prev === undefined || curr === undefined) return null;
    if (!(prev > curr)) allUp = false;
    if (!(prev < curr)) allDown = false;
  }
  if (allUp) return 'up';
  if (allDown) return 'down';
  return 'mixed';
}

export const MA_ORDER_LABEL = {
  up: '정배열',
  down: '역배열',
  mixed: '혼조',
} as const;

/** Simple moving average with strict null propagation (missing value yields null, never 0). */
export function smaSeries(values: readonly (number | null)[], period: number): Array<number | null> {
  if (!Number.isInteger(period) || period <= 0) return values.map(() => null);
  return values.map((_, index) => {
    if (index + 1 < period) return null;
    let sum = 0;
    for (let k = index + 1 - period; k <= index; k += 1) {
      const v = values[k];
      if (!isFiniteNumber(v)) return null;
      sum += v;
    }
    return sum / period;
  });
}

export function smaLast(values: readonly (number | null)[], period: number): number | null {
  if (!Number.isInteger(period) || period <= 0 || values.length < period) return null;
  let sum = 0;
  for (let i = values.length - period; i < values.length; i += 1) {
    const v = values[i];
    if (!isFiniteNumber(v)) return null;
    sum += v;
  }
  return sum / period;
}

/** Exponential moving average seeded with SMA of first `period` finite values. */
export function emaSeries(values: readonly (number | null)[], period: number): Array<number | null> {
  if (!Number.isInteger(period) || period <= 0) return values.map(() => null);
  const k = 2 / (period + 1);
  let prev: number | null = null;
  const seed: number[] = [];
  return values.map((v) => {
    if (prev === null) {
      if (isFiniteNumber(v)) seed.push(v);
      if (seed.length < period) return null;
      prev = seed.reduce((a, b) => a + b, 0) / period;
      return prev;
    }
    if (!isFiniteNumber(v)) return null;
    prev = v * k + prev * (1 - k);
    return prev;
  });
}

export function emaLast(values: readonly (number | null)[], period: number): number | null {
  if (values.length < period) return null;
  return emaSeries(values, period).at(-1) ?? null;
}

/** Wilder's RSI(14) series. A perfectly flat series returns 50 (neutral), not 100. */
export function rsiSeriesWilder(closes: readonly number[], period = 14): Array<number | null> {
  const out: Array<number | null> = closes.map(() => null);
  if (!Number.isInteger(period) || period <= 0 || closes.length <= period) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i += 1) {
    const curr = closes[i];
    const prev = closes[i - 1];
    if (!isFiniteNumber(curr) || !isFiniteNumber(prev)) return out;
    const d = curr - prev;
    if (d >= 0) gain += d;
    else loss -= d;
  }
  gain /= period;
  loss /= period;
  const calc = (g: number, l: number): number => (l === 0 ? (g === 0 ? 50 : 100) : 100 - 100 / (1 + g / l));
  out[period] = calc(gain, loss);
  for (let i = period + 1; i < closes.length; i += 1) {
    const curr = closes[i];
    const prev = closes[i - 1];
    if (!isFiniteNumber(curr) || !isFiniteNumber(prev)) break;
    const d = curr - prev;
    gain = (gain * (period - 1) + Math.max(d, 0)) / period;
    loss = (loss * (period - 1) + Math.max(-d, 0)) / period;
    out[i] = calc(gain, loss);
  }
  return out;
}

export function rsiWilder(closes: readonly (number | null)[], period = 14): number | null {
  if (!Number.isInteger(period) || period <= 0 || closes.length === 0) return null;
  const last = closes.at(-1);
  if (!isFiniteNumber(last) || last <= 0) return null;
  const nums = closes.filter((v): v is number => isFiniteNumber(v) && v > 0);
  if (nums.length < period + 1) return null;
  return rsiSeriesWilder(nums, period).at(-1) ?? null;
}

export function trueRanges(bars: readonly OhlcvBar[]): number[] {
  return bars.map((bar, i) => {
    if (i === 0) return bar.high - bar.low;
    const prevClose = bars[i - 1]?.close ?? bar.close;
    return Math.max(bar.high - bar.low, Math.abs(bar.high - prevClose), Math.abs(bar.low - prevClose));
  });
}

export function atrWilder(bars: readonly OhlcvBar[], period = THRESHOLDS.technical.atrPeriod): number | null {
  if (!Number.isInteger(period) || period <= 0 || bars.length < period + 1) return null;
  const ranges = trueRanges(bars).slice(1);
  if (ranges.some((r) => !Number.isFinite(r) || r < 0)) return null;
  let atr = ranges.slice(0, period).reduce((sum, v) => sum + v, 0) / period;
  for (let i = period; i < ranges.length; i += 1) {
    const r = ranges[i];
    if (r === undefined) break;
    atr = (atr * (period - 1) + r) / period;
  }
  return Number.isFinite(atr) ? atr : null;
}

export function adrPctOf(
  bars: readonly OhlcvBar[],
  period = THRESHOLDS.technical.adrPeriod,
): number | null {
  if (!Number.isInteger(period) || period <= 0 || bars.length === 0) return null;
  const windowBars = bars.slice(-period);
  const pcts: number[] = [];
  for (const bar of windowBars) {
    if (
      isFiniteNumber(bar.high) &&
      isFiniteNumber(bar.low) &&
      isFiniteNumber(bar.close) &&
      bar.high > 0 &&
      bar.low > 0 &&
      bar.high >= bar.low &&
      bar.close > 0
    ) {
      pcts.push(((bar.high - bar.low) / bar.close) * 100);
    }
  }
  const minRequired = Math.min(period, 5);
  return pcts.length >= minRequired ? pcts.reduce((sum, v) => sum + v, 0) / pcts.length : null;
}

export function extensionInAdr(pctFromMa: number | null, adrPct: number | null): number | null {
  if (!isFiniteNumber(pctFromMa) || !isFiniteNumber(adrPct) || !(adrPct > 0)) return null;
  return Math.round((pctFromMa / adrPct) * 10) / 10;
}

export type ExtensionBand = 'near-base' | 'normal' | 'extended' | 'stretched' | 'below' | 'unavailable';

export function extensionBand(adrMultiple: number | null): ExtensionBand {
  if (!isFiniteNumber(adrMultiple)) return 'unavailable';
  if (adrMultiple < 0) return 'below';
  const E = THRESHOLDS.technical.extension;
  if (adrMultiple >= E.stretched) return 'stretched';
  if (adrMultiple >= E.extended) return 'extended';
  if (adrMultiple <= E.nearBase) return 'near-base';
  return 'normal';
}

export interface TrendClassification {
  readonly id: 'up' | 'up-shaken' | 'near50' | 'pullback' | 'rebound' | 'down' | 'unconfirmed';
  readonly phase?: 'recovery' | 'breakdown';
  readonly tone: 'favorable' | 'neutral' | 'burden';
  readonly label: string;
}

export function classifyTrend(input: {
  readonly vs50: number | null;
  readonly vs200: number | null;
  readonly adrPct?: number | null;
  readonly ret5d?: number | null;
  readonly positionOnly?: boolean;
}): TrendClassification | null {
  const { vs50, vs200 } = input;
  if (!isFiniteNumber(vs50) || !isFiniteNumber(vs200)) return null;
  const T = THRESHOLDS.technical;
  const hasAdr = isFiniteNumber(input.adrPct) && input.adrPct > 0;
  const dropBroken =
    hasAdr && isFiniteNumber(input.ret5d) && input.ret5d < -T.recentDropAdr * (input.adrPct as number);

  if (hasAdr && Math.abs(vs50) < T.nearLineAdr * (input.adrPct as number) && vs200 >= 0 && !dropBroken) {
    return { id: 'near50', tone: 'neutral', label: '50일선 부근' };
  }
  if (!input.positionOnly && (!hasAdr || !isFiniteNumber(input.ret5d))) {
    if (vs50 >= 0 && vs200 >= 0) {
      return { id: 'unconfirmed', tone: 'neutral', label: '50·200일선 위' };
    }
  } else if (vs50 >= 0 && vs200 >= 0 && dropBroken) {
    return { id: 'up-shaken', tone: 'neutral', label: '상승 추세 속 단기 급락' };
  }
  if (vs50 >= 0 && vs200 >= 0) {
    if (vs50 > vs200) return { id: 'up', phase: 'recovery', tone: 'favorable', label: '회복 시도' };
    return { id: 'up', tone: 'favorable', label: '상승 추세' };
  }
  if (vs50 < 0 && vs200 >= 0) return { id: 'pullback', tone: 'neutral', label: '장기 추세 속 조정' };
  if (vs50 >= 0 && vs200 < 0) return { id: 'rebound', tone: 'neutral', label: '장기 추세 아래 반등' };
  if (vs200 > vs50) return { id: 'down', phase: 'breakdown', tone: 'burden', label: '추세 이탈' };
  return { id: 'down', tone: 'burden', label: '하락 추세' };
}

export interface Range52Position {
  readonly high: number;
  readonly low: number;
  readonly positionPct: number;
  readonly pctFromHigh: number;
  readonly sessions: number;
  readonly fullYear: boolean;
}

export function range52Position(
  bars: readonly OhlcvBar[],
  sessions = THRESHOLDS.technical.rangeSessions,
): Range52Position | null {
  if (!Number.isInteger(sessions) || sessions <= 0 || bars.length === 0) return null;
  const windowBars = bars.slice(-sessions);
  const last = windowBars.at(-1);
  if (!last || last.close <= 0) return null;
  let high = -Infinity;
  let low = Infinity;
  for (const bar of windowBars) {
    if (bar.high > high) high = bar.high;
    if (bar.low < low) low = bar.low;
  }
  if (!(high > 0) || !(low > 0) || high < low) return null;
  const range = high - low;
  const positionPct = range > 0 ? Math.max(0, Math.min(100, ((last.close - low) / range) * 100)) : 50;
  return {
    high,
    low,
    positionPct: Math.round(positionPct * 10) / 10,
    pctFromHigh: ((last.close - high) / high) * 100,
    sessions: windowBars.length,
    fullYear: windowBars.length >= Math.min(sessions, THRESHOLDS.technical.fullYearSessions),
  };
}

export interface SwingPoint {
  readonly index: number;
  readonly time: string;
  readonly price: number;
}

export function findSwingLevels(
  bars: readonly OhlcvBar[],
  span: number = THRESHOLDS.technical.levels.swingSpan,
): { readonly highs: readonly SwingPoint[]; readonly lows: readonly SwingPoint[] } {
  const highs: SwingPoint[] = [];
  const lows: SwingPoint[] = [];
  for (let i = span; i < bars.length - span; i += 1) {
    const center = bars[i];
    if (!center) continue;
    let isHigh = true;
    let isLow = true;
    for (let k = i - span; k <= i + span; k += 1) {
      if (k === i) continue;
      const peer = bars[k];
      if (!peer) continue;
      if (k < i ? peer.high >= center.high : peer.high > center.high) isHigh = false;
      if (k < i ? peer.low <= center.low : peer.low < center.low) isLow = false;
      if (!isHigh && !isLow) break;
    }
    if (isHigh) highs.push({ index: i, time: center.time, price: center.high });
    if (isLow) lows.push({ index: i, time: center.time, price: center.low });
  }
  return { highs, lows };
}

export interface VcpDetectionResult {
  readonly vcpScore: number;
  readonly vcpStage: 'not_stage2' | 'breakout' | 'pivot_down' | 'extended' | 'near_pivot' | 'contracting' | 'basing' | 'stage2_only';
  readonly stage2: boolean;
  readonly valid: boolean;
  readonly pivot: number | null;
  readonly contractionDepths: readonly number[];
  readonly volumeDrying: boolean;
  readonly breakout: boolean;
}

function priorVolumeAverage(volumes: readonly number[], index: number, sessions: number): number | null {
  if (index < sessions) return null;
  let sum = 0;
  let count = 0;
  for (let k = index - sessions; k < index; k += 1) {
    const v = volumes[k];
    if (v !== undefined && v > 0) {
      sum += v;
      count += 1;
    }
  }
  return count >= Math.ceil(sessions * THRESHOLDS.technical.breakout.minCoverage) ? sum / count : null;
}

/** Pure VCP (Volatility Contraction Pattern) detector aligned with v1 technical rules. */
export function detectVcp(bars: readonly OhlcvBar[]): VcpDetectionResult | null {
  const V = THRESHOLDS.technical.vcp;
  const B = THRESHOLDS.technical.breakout;
  if (bars.length < V.minBars) return null;

  const closes = bars.map((b) => b.close);
  const volumes = bars.map((b) => b.volume);
  const n = bars.length;
  const price = closes[n - 1];
  const prevClose = closes[n - 2];
  if (price === undefined) return null;

  const s50 = smaLast(closes, 50);
  const s150 = smaLast(closes, 150);
  const s200 = smaLast(closes, 200);
  const range52 = range52Position(bars);
  const pct52 = range52?.fullYear ? range52.pctFromHigh : null;
  const stage2 =
    s50 !== null &&
    s150 !== null &&
    s200 !== null &&
    price > s50 &&
    s50 > s150 &&
    s150 > s200 &&
    pct52 !== null &&
    pct52 >= -THRESHOLDS.technical.stage2NearHighPct;

  const start = Math.max(0, n - V.lookback);
  const recent = bars.slice(start);
  const { highs, lows } = findSwingLevels(recent, V.swingSpan);

  let baseIndex = 0;
  const baseLimit = Math.max(1, recent.length - V.swingSpan - 1);
  for (let i = 1; i < baseLimit; i += 1) {
    const candidate = recent[i];
    const currentBest = recent[baseIndex];
    if (candidate && currentBest && candidate.high > currentBest.high) baseIndex = i;
  }

  const rawContractions: Array<{ high: number; low: number; depth: number }> = [];
  let cursorHigh = baseIndex;
  for (let guard = 0; guard < 8; guard += 1) {
    const lowPt = lows.find((pt) => pt.index > cursorHigh);
    if (!lowPt) break;
    let segLow = Infinity;
    for (let k = cursorHigh; k <= lowPt.index; k += 1) {
      const bar = recent[k];
      if (bar && bar.low < segLow) segLow = bar.low;
    }
    const highBar = recent[cursorHigh];
    if (!highBar || highBar.high <= 0) break;
    const depth = ((highBar.high - segLow) / highBar.high) * 100;
    rawContractions.push({ high: highBar.high, low: segLow, depth });

    const firstHigh = highs.find((pt) => pt.index > lowPt.index);
    if (!firstHigh) break;
    const nextLow = lows.find((pt) => pt.index > firstHigh.index);
    const candidateHighs = highs.filter(
      (pt) => pt.index >= firstHigh.index && (!nextLow || pt.index < nextLow.index),
    );
    const bestHigh = candidateHighs.reduce((best, pt) => (pt.price > best.price ? pt : best), firstHigh);
    cursorHigh = bestHigh.index;
  }

  const meaningfulAll = rawContractions.filter(
    (c, idx) => c.depth >= 2 || (idx === rawContractions.length - 1 && c.depth > 0),
  );
  let runStart = meaningfulAll.length - 1;
  while (runStart > 0) {
    const prev = meaningfulAll[runStart - 1];
    const curr = meaningfulAll[runStart];
    if (prev && curr && prev.depth > curr.depth) runStart -= 1;
    else break;
  }
  const run = runStart >= 0 ? meaningfulAll.slice(runStart) : [];
  const firstRun = run[0];
  const lastRun = run.at(-1);
  const valid =
    run.length >= 2 &&
    lastRun !== undefined &&
    firstRun !== undefined &&
    lastRun.depth <= V.maxLastDepthPct &&
    firstRun.depth <= V.maxFirstDepthPct;

  const baseLen = Math.min(65, n - 10);
  const baseVols = volumes.slice(n - baseLen);
  let volumeDrying = false;
  if (baseVols.length >= 20) {
    const half = Math.floor(baseVols.length / 2);
    const fv = baseVols.slice(0, half).filter((v) => v > 0);
    const sv = baseVols.slice(half).filter((v) => v > 0);
    if (fv.length > 0 && sv.length > 0) {
      const fa = fv.reduce((s, v) => s + v, 0) / fv.length;
      const sa = sv.reduce((s, v) => s + v, 0) / sv.length;
      volumeDrying = sa < fa * V.dryRatio;
    }
  }

  const pivot = valid && lastRun ? lastRun.high : null;
  const nearPivot = pivot !== null && price >= pivot * (1 - V.nearPivotPct / 100) && price <= pivot * (1 + V.nearPivotPct / 100);
  const volBase = priorVolumeAverage(volumes, n - 1, B.volumeSessions);
  const todayVol = volumes[n - 1] ?? 0;
  const heavy = volBase !== null && todayVol >= B.volumeMultiple * volBase;
  const crossed =
    pivot !== null &&
    closes.slice(Math.max(0, n - 1 - B.crossSessions), n - 1).some((c) => c <= pivot);
  const upDay = prevClose !== undefined && prevClose > 0 && price > prevClose;
  const breakout =
    stage2 &&
    pivot !== null &&
    price > pivot &&
    crossed &&
    price <= pivot * (1 + B.maxAbovePct / 100) &&
    upDay &&
    heavy;
  const pivotDown =
    stage2 &&
    !breakout &&
    pivot !== null &&
    price > pivot &&
    price <= pivot * (1 + B.maxAbovePct / 100) &&
    heavy &&
    !upDay;
  const extended = pivot !== null && price > pivot * (1 + B.maxAbovePct / 100);

  let score = 0;
  if (stage2) {
    score += 25;
    if (run.length >= 2) score += Math.min(20, run.length * 7);
    if (valid) score += 20;
    if (volumeDrying) score += 15;
    if (nearPivot) score += 10;
    if (breakout) score += 10;
  } else {
    if (run.length >= 2) score += Math.min(10, run.length * 4);
    if (valid) score += 10;
    if (volumeDrying) score += 5;
  }

  const vcpStage: VcpDetectionResult['vcpStage'] = !stage2
    ? 'not_stage2'
    : breakout
      ? 'breakout'
      : pivotDown
        ? 'pivot_down'
        : extended
          ? 'extended'
          : nearPivot
            ? 'near_pivot'
            : valid
              ? 'contracting'
              : run.length >= 1
                ? 'basing'
                : 'stage2_only';

  return {
    vcpScore: Math.min(100, Math.round(score)),
    vcpStage,
    stage2,
    valid,
    pivot,
    contractionDepths: run.map((c) => Math.round(c.depth * 10) / 10),
    volumeDrying,
    breakout,
  };
}
