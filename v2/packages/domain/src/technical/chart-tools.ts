import { isFiniteNumber, type IsoDay, type OhlcvBar } from '@aio/contracts';
import { emaSeries, findSwingLevels, rsiSeriesWilder, smaLast, smaSeries } from './indicators';

export type ChartTimeframe = '1D' | '1W' | '1M';

export interface ChartLinePoint {
  readonly time: IsoDay;
  readonly value: number;
}

export interface ChannelResult {
  readonly kind: 'channel';
  readonly logarithmic: boolean;
  readonly label: string;
  readonly lookbackBars: number;
  readonly startTime: IsoDay;
  readonly endTime: IsoDay;
  readonly upperStart: number;
  readonly upperEnd: number;
  readonly lowerStart: number;
  readonly lowerEnd: number;
  readonly midStart: number;
  readonly midEnd: number;
  readonly direction: 'up' | 'down' | 'sideways';
  readonly rSquared: number;
  readonly distanceToLowerPct: number;
  readonly distanceToUpperPct: number;
  readonly fitWarning: string | null;
  readonly summary: string;
}

export interface TrendlineResult {
  readonly kind: 'ascending' | 'descending';
  readonly startTime: IsoDay;
  readonly endTime: IsoDay;
  readonly startPrice: number;
  readonly endPrice: number;
  readonly currentLinePrice: number;
  readonly distancePct: number;
  readonly touches: number;
  readonly broken: boolean;
  readonly breakoutDate: IsoDay | null;
  readonly breakoutPrice: number | null;
  readonly fitWarning: string | null;
  readonly summary: string;
  /** Internal bar indices for intersection check. */
  readonly startIndex: number;
  readonly endIndex: number;
}

export interface RsiDivergencePoint {
  readonly time: IsoDay;
  readonly price: number;
  readonly rsi: number;
  readonly kind: 'bullish' | 'bearish';
  readonly label: string;
}

export interface RsiAnalysisResult {
  readonly series: readonly (ChartLinePoint | null)[];
  readonly latest: number | null;
  readonly divergences: readonly RsiDivergencePoint[];
}

export interface VolumeSpikePoint {
  readonly time: IsoDay;
  readonly volume: number;
  readonly avgVolume: number;
  readonly pctAboveAvg: number;
  readonly isQuarterMax: boolean;
  readonly label: string;
}

export interface VolumeSpikeResult {
  readonly avg20: number | null;
  readonly latestMultiple: number | null;
  readonly spikes: readonly VolumeSpikePoint[];
  readonly peak: VolumeSpikePoint | null;
}

export interface BollingerBandsResult {
  readonly upper: readonly (ChartLinePoint | null)[];
  readonly middle: readonly (ChartLinePoint | null)[];
  readonly lower: readonly (ChartLinePoint | null)[];
  readonly latest: {
    readonly upper: number;
    readonly middle: number;
    readonly lower: number;
    readonly pctB: number;
    readonly bandwidthPct: number;
    readonly label: string;
  } | null;
}

export interface MacdPoint {
  readonly time: IsoDay;
  readonly macd: number;
  readonly signal: number | null;
  readonly histogram: number | null;
}

export interface MacdResult {
  readonly points: readonly MacdPoint[];
  readonly latest: {
    readonly macd: number;
    readonly signal: number;
    readonly histogram: number;
    readonly crossLabel: string;
  } | null;
}

export interface IchimokuPoint {
  readonly time: IsoDay;
  readonly tenkan: number | null;
  readonly kijun: number | null;
  readonly senkouA: number | null;
  readonly senkouB: number | null;
}

export interface IchimokuResult {
  readonly points: readonly IchimokuPoint[];
  readonly latest: {
    readonly top: number;
    readonly bottom: number;
    readonly cloudType: '양운' | '음운';
    readonly position: '구름 위' | '구름 안' | '구름 아래';
    readonly summary: string;
  } | null;
}

export interface VolumeProfileBin {
  readonly priceLow: number;
  readonly priceHigh: number;
  readonly priceMid: number;
  readonly volume: number;
  readonly ratioToMax: number;
  readonly isPoc: boolean;
  readonly inValueArea: boolean;
}

export interface VolumeProfileResult {
  readonly bins: readonly VolumeProfileBin[];
  readonly pocPrice: number;
  readonly valueAreaLow: number;
  readonly valueAreaHigh: number;
  readonly totalVolume: number;
  readonly note: string;
}

export interface StructureDiagnosisItem {
  readonly id: string;
  readonly status: 'pass' | 'warn' | 'info';
  readonly title: string;
  readonly detail: string;
}

function roundPrice(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.abs(v) >= 1000 ? Math.round(v) : Math.round(v * 100) / 100;
}

function fmtPriceCompact(v: number): string {
  if (!Number.isFinite(v)) return '—';
  if (Math.abs(v) >= 1000) return Math.round(v).toLocaleString('en-US');
  return v.toFixed(2);
}

function shortMonthDay(iso: IsoDay): string {
  return `${iso.slice(5, 7)}/${iso.slice(8, 10)}`;
}

export function isoWeekBucketKey(iso: IsoDay): string {
  const dt = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(dt.getTime())) return iso;
  // ISO 8601 week key using Thursday anchor
  const day = dt.getUTCDay() || 7;
  dt.setUTCDate(dt.getUTCDate() + 4 - day);
  return dt.toISOString().slice(0, 10);
}

/** Deduplicates, sorts ascending, and optionally aggregates daily OHLCV bars into weekly or monthly bars. */
export function aggregateOhlcvBars(
  bars: readonly OhlcvBar[],
  timeframe: ChartTimeframe,
): OhlcvBar[] {
  const byTime = new Map<string, OhlcvBar>();
  for (const b of bars) {
    if (!b || !b.time || !isFiniteNumber(b.close) || b.close <= 0) continue;
    byTime.set(b.time, b);
  }
  const sorted = Array.from(byTime.values()).sort((a, b) => a.time.localeCompare(b.time));
  if (timeframe === '1D' || sorted.length === 0) return sorted;

  const out: OhlcvBar[] = [];
  let bucketKey: string | null = null;
  let open = 0;
  let high = -Infinity;
  let low = Infinity;
  let close = 0;
  let volume = 0;
  let lastTime: IsoDay = sorted[0]!.time;

  const flush = () => {
    if (bucketKey === null) return;
    out.push({ time: lastTime, open, high, low, close, volume: Math.round(volume) });
  };

  for (const bar of sorted) {
    const key = timeframe === '1W' ? isoWeekBucketKey(bar.time) : bar.time.slice(0, 7);
    if (key !== bucketKey) {
      flush();
      bucketKey = key;
      open = bar.open;
      high = bar.high;
      low = bar.low;
      close = bar.close;
      volume = isFiniteNumber(bar.volume) && bar.volume > 0 ? bar.volume : 0;
      lastTime = bar.time;
    } else {
      if (bar.high > high) high = bar.high;
      if (bar.low < low) low = bar.low;
      close = bar.close;
      if (isFiniteNumber(bar.volume) && bar.volume > 0) volume += bar.volume;
      lastTime = bar.time;
    }
  }
  flush();
  return out;
}

/** Computes a linear-regression channel bounded by the highs and lows over the trailing window. */
export function computeChannel(
  bars: readonly OhlcvBar[],
  lookbackBars: number,
  label: string,
): ChannelResult | null {
  // A selected horizon describes the entire regression sample, including in AI facts.
  if (!Number.isSafeInteger(lookbackBars) || lookbackBars < 15 || bars.length < lookbackBars) return null;
  const slice = bars.slice(-lookbackBars);
  if (slice.some(b => ![b.low, b.high, b.close].every(x => Number.isFinite(x) && x > 0)
      || b.low > b.close || b.close > b.high)) return null;
  return fitChannel(slice, label, false);
}

function fitChannel(slice: readonly OhlcvBar[], horizon: string, logarithmic: boolean): ChannelResult | null {
  const label = logarithmic ? horizon + ' 로그' : horizon;
  const transform = logarithmic ? Math.log : (value: number) => value;
  const price = logarithmic ? Math.exp : (value: number) => value;
  const n = slice.length;
  const first = slice[0];
  const last = slice[n - 1];
  if (!first || !last || last.close <= 0) return null;

  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (let i = 0; i < n; i += 1) {
    const y = transform(slice[i]!.close);
    sumX += i;
    sumY += y;
    sumXY += i * y;
    sumXX += i * i;
  }
  const denom = n * sumXX - sumX * sumX;
  if (denom === 0) return null;
  const slope = (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;
  // Score both models in price space so the auto selector compares like with like.
  const meanY = logarithmic ? slice.reduce((total, b) => total + b.close, 0) / n : sumY / n;

  let ssTot = 0;
  let ssRes = 0;
  let maxUpper = -Infinity;
  let maxLower = Infinity;
  for (let i = 0; i < n; i += 1) {
    const bar = slice[i]!;
    const mid = intercept + slope * i;
    ssTot += (bar.close - meanY) ** 2;
    ssRes += (bar.close - price(mid)) ** 2;
    const upDiff = transform(bar.high) - mid;
    const lowDiff = transform(bar.low) - mid;
    if (upDiff > maxUpper) maxUpper = upDiff;
    if (lowDiff < maxLower) maxLower = lowDiff;
  }

  const rSquared = ssTot > 0 ? Math.max(0, Math.min(1, 1 - ssRes / ssTot)) : 0;
  const end = intercept + slope * (n - 1);
  const midStart = price(intercept);
  const midEnd = price(end);
  const upperStart = price(intercept + maxUpper);
  const upperEnd = price(end + maxUpper);
  const lowerStart = price(intercept + maxLower);
  const lowerEnd = price(end + maxLower);
  // Clamping one endpoint changes the slope and can put the line inside the candles.
  // Refit the same sample in log prices, with multiplicative high/low offsets.
  if (![lowerStart, lowerEnd, upperStart, upperEnd, midStart, midEnd].every(x => x > 0 && Number.isFinite(x))) {
    return logarithmic ? null : fitChannel(slice, horizon, true);
  }

  const changePct = midStart > 0 ? ((midEnd - midStart) / midStart) * 100 : 0;
  const direction: ChannelResult['direction'] =
    changePct >= 4 ? 'up' : changePct <= -4 ? 'down' : 'sideways';
  const dirKo = direction === 'up' ? '상승 채널' : direction === 'down' ? '하락 채널' : '횡보 채널';
  const distanceToLowerPct = ((lowerEnd - last.close) / last.close) * 100;
  const distanceToUpperPct = ((upperEnd - last.close) / last.close) * 100;
  const fitWarning = rSquared < 0.28 ? '추세선 적합도가 낮아 참고용으로만 확인하세요' : null;
  const display = (x: number) => x < 1 ? Number(x.toPrecision(4)).toString() : fmtPriceCompact(x);
  const summary = `${label} ${dirKo} ${display(lowerEnd)} — ${display(upperEnd)} · 하단 이탈까지 ${distanceToLowerPct.toFixed(1)}%`;

  return {
    kind: 'channel',
    logarithmic,
    label,
    lookbackBars: n,
    startTime: first.time,
    endTime: last.time,
    upperStart,
    upperEnd,
    lowerStart,
    lowerEnd,
    midStart,
    midEnd,
    direction,
    rSquared: Math.round(rSquared * 100) / 100,
    distanceToLowerPct: Math.round(distanceToLowerPct * 10) / 10,
    distanceToUpperPct: Math.round(distanceToUpperPct * 10) / 10,
    fitWarning,
    summary,
  };
}

/** Picks the best-fitting structural channel among 1Y, 6M, and 3M horizons. */
export function selectAutoChannel(
  bars: readonly OhlcvBar[],
  timeframe: ChartTimeframe = '1D',
): ChannelResult | null {
  const specs: readonly (readonly [number, string])[] =
    timeframe === '1M'
      ? [
          [36, '3년'],
          [24, '2년'],
          [18, '18개월'],
        ]
      : timeframe === '1W'
        ? [
            [104, '2년'],
            [52, '1년'],
            [26, '6개월'],
          ]
        : [
            [252, '1년'],
            [126, '6개월'],
            [63, '3개월'],
          ];

  let best: { readonly channel: ChannelResult; readonly score: number } | null = null;
  for (const [len, label] of specs) {
    if (bars.length < len) continue;
    const ch = computeChannel(bars, len, label);
    if (!ch) continue;
    // Slight preference for wider horizon when R^2 is comparable
    const horizonBonus = len >= 200 || (timeframe !== '1D' && len >= 36) ? 0.08 : 0.03;
    const score = ch.rSquared + horizonBonus;
    if (!best || score > best.score) best = { channel: ch, score };
  }
  if (best) return best.channel;
  return computeChannel(bars, bars.length, '전체');
}

/** Detects the cleanest ascending support trendline connecting rising swing lows. */
export function detectAscendingTrendline(
  bars: readonly OhlcvBar[],
  timeframeLabel = '일봉',
): TrendlineResult | null {
  const n = bars.length;
  if (n < 15) return null;
  const span = n >= 120 ? 5 : n >= 45 ? 3 : 2;
  const { lows } = findSwingLevels(bars, span);
  if (lows.length < 2) return null;

  const last = bars[n - 1]!;
  let best: {
    readonly i1: number;
    readonly i2: number;
    readonly p1: number;
    readonly p2: number;
    readonly slope: number;
    readonly touches: number;
    readonly violations: number;
    readonly score: number;
  } | null = null;

  for (let a = 0; a < lows.length - 1; a += 1) {
    const pt1 = lows[a]!;
    for (let b = a + 1; b < lows.length; b += 1) {
      const pt2 = lows[b]!;
      const dx = pt2.index - pt1.index;
      if (dx < Math.max(5, span * 2)) continue;
      if (!(pt2.price > pt1.price)) continue;
      const slope = (pt2.price - pt1.price) / dx;
      const endPrice = pt1.price + slope * (n - 1 - pt1.index);
      if (!(endPrice > 0) || endPrice > last.close * 1.45) continue;

      let violations = 0;
      let midViolations = 0;
      let touches = 2;
      for (let i = pt1.index + 1; i < n; i += 1) {
        const lineVal = pt1.price + slope * (i - pt1.index);
        const bar = bars[i]!;
        if (bar.close < lineVal * 0.985) {
          violations += 1;
          if (i < pt2.index) midViolations += 1;
        } else if (Math.abs(bar.low - lineVal) / lineVal <= 0.015 && i !== pt2.index) {
          touches += 1;
        }
      }
      if (midViolations > 2) continue;

      const spanRatio = dx / n;
      const recency = pt2.index / n;
      const score = touches * 2.2 + spanRatio * 3.5 + recency * 2.0 - violations * 2.8 - midViolations * 4;
      if (!best || score > best.score) {
        best = { i1: pt1.index, i2: pt2.index, p1: pt1.price, p2: pt2.price, slope, touches, violations, score };
      }
    }
  }

  if (!best) return null;
  const startBar = bars[best.i1]!;
  const endPrice = best.p1 + best.slope * (n - 1 - best.i1);
  const broken = last.close < endPrice * 0.992;
  let breakoutDate: IsoDay | null = null;
  let breakoutPrice: number | null = null;
  if (broken) {
    for (let i = best.i2 + 1; i < n; i += 1) {
      const lineVal = best.p1 + best.slope * (i - best.i1);
      if (bars[i]!.close < lineVal * 0.992) {
        breakoutDate = bars[i]!.time;
        breakoutPrice = roundPrice(lineVal);
        break;
      }
    }
  }
  const distancePct = ((endPrice - last.close) / last.close) * 100;
  const fitWarning = best.violations >= 3 ? '중간 이탈 봉이 있어 추세선 신뢰도가 낮습니다' : null;
  const summary = broken
    ? `${timeframeLabel} 상승 추세선 이탈 ${fmtPriceCompact(breakoutPrice ?? endPrice)}${breakoutDate ? ` (${shortMonthDay(breakoutDate)})` : ''}`
    : `${timeframeLabel} 상승 추세선 ${fmtPriceCompact(endPrice)} · 이탈까지 ${distancePct.toFixed(1)}%`;

  return {
    kind: 'ascending',
    startTime: startBar.time,
    endTime: last.time,
    startPrice: roundPrice(best.p1),
    endPrice: roundPrice(endPrice),
    currentLinePrice: roundPrice(endPrice),
    distancePct: Math.round(distancePct * 10) / 10,
    touches: best.touches,
    broken,
    breakoutDate,
    breakoutPrice,
    fitWarning,
    summary,
    startIndex: best.i1,
    endIndex: n - 1,
  };
}

/** Detects the cleanest descending resistance trendline connecting falling swing highs, including recent breakouts. */
export function detectDescendingTrendline(
  bars: readonly OhlcvBar[],
  timeframeLabel = '일봉',
): TrendlineResult | null {
  const n = bars.length;
  if (n < 15) return null;
  const span = n >= 120 ? 5 : n >= 45 ? 3 : 2;
  const { highs } = findSwingLevels(bars, span);
  if (highs.length < 2) return null;

  const last = bars[n - 1]!;
  let best: {
    readonly i1: number;
    readonly i2: number;
    readonly p1: number;
    readonly p2: number;
    readonly slope: number;
    readonly touches: number;
    readonly preViolations: number;
    readonly score: number;
  } | null = null;

  for (let a = 0; a < highs.length - 1; a += 1) {
    const pt1 = highs[a]!;
    for (let b = a + 1; b < highs.length; b += 1) {
      const pt2 = highs[b]!;
      const dx = pt2.index - pt1.index;
      if (dx < Math.max(5, span * 2)) continue;
      if (!(pt2.price < pt1.price)) continue;
      const slope = (pt2.price - pt1.price) / dx;
      const endPrice = pt1.price + slope * (n - 1 - pt1.index);
      if (!(endPrice > 0) || endPrice < last.close * 0.5) continue;

      let preViolations = 0;
      let touches = 2;
      for (let i = pt1.index + 1; i <= pt2.index; i += 1) {
        const lineVal = pt1.price + slope * (i - pt1.index);
        const bar = bars[i]!;
        if (bar.close > lineVal * 1.015) preViolations += 1;
        else if (Math.abs(bar.high - lineVal) / lineVal <= 0.015 && i !== pt2.index) touches += 1;
      }
      if (preViolations > 2) continue;

      const spanRatio = dx / n;
      const recency = pt2.index / n;
      const score = touches * 2.2 + spanRatio * 3.0 + recency * 2.2 - preViolations * 4;
      if (!best || score > best.score) {
        best = { i1: pt1.index, i2: pt2.index, p1: pt1.price, p2: pt2.price, slope, touches, preViolations, score };
      }
    }
  }

  if (!best) return null;
  const startBar = bars[best.i1]!;
  const endPrice = best.p1 + best.slope * (n - 1 - best.i1);
  const broken = last.close > endPrice * 1.005;
  let breakoutDate: IsoDay | null = null;
  let breakoutPrice: number | null = null;
  if (broken) {
    for (let i = best.i2 + 1; i < n; i += 1) {
      const lineVal = best.p1 + best.slope * (i - best.i1);
      if (bars[i]!.close > lineVal * 1.005) {
        breakoutDate = bars[i]!.time;
        breakoutPrice = roundPrice(lineVal);
        break;
      }
    }
  }
  const distancePct = ((endPrice - last.close) / last.close) * 100;
  const fitWarning = best.preViolations >= 2 ? '선이 완벽히 맞지 않아 참고용으로 확인하세요' : null;
  const summary = broken
    ? `${timeframeLabel} 하락 추세선 돌파 ${fmtPriceCompact(breakoutPrice ?? endPrice)}${breakoutDate ? ` (${shortMonthDay(breakoutDate)})` : ''}`
    : `${timeframeLabel} 하락 추세선 ${fmtPriceCompact(endPrice)} · 돌파까지 ${distancePct >= 0 ? '+' : ''}${distancePct.toFixed(1)}%`;

  return {
    kind: 'descending',
    startTime: startBar.time,
    endTime: last.time,
    startPrice: roundPrice(best.p1),
    endPrice: roundPrice(endPrice),
    currentLinePrice: roundPrice(endPrice),
    distancePct: Math.round(distancePct * 10) / 10,
    touches: best.touches,
    broken,
    breakoutDate,
    breakoutPrice,
    fitWarning,
    summary,
    startIndex: best.i1,
    endIndex: n - 1,
  };
}

/** Checks whether active ascending and descending trendlines have already intersected on or before the latest bar. */
export function checkTrendlinesCrossed(
  asc: TrendlineResult | null,
  desc: TrendlineResult | null,
): boolean {
  if (!asc || !desc) return false;
  const ascDx = asc.endIndex - asc.startIndex;
  const descDx = desc.endIndex - desc.startIndex;
  if (ascDx <= 0 || descDx <= 0) return false;
  const m1 = (asc.endPrice - asc.startPrice) / ascDx;
  const m2 = (desc.endPrice - desc.startPrice) / descDx;
  if (Math.abs(m1 - m2) < 1e-9) return false;
  const b1 = asc.startPrice - m1 * asc.startIndex;
  const b2 = desc.startPrice - m2 * desc.startIndex;
  const xCross = (b2 - b1) / (m1 - m2);
  const lastIndex = Math.max(asc.endIndex, desc.endIndex);
  return xCross >= Math.min(asc.startIndex, desc.startIndex) && xCross <= lastIndex;
}

/** Computes Wilder RSI(14) time series and detects bullish/bearish price-RSI divergences. */
export function analyzeRsiWithDivergences(
  bars: readonly OhlcvBar[],
  period = 14,
  useHighLow = true,
): RsiAnalysisResult {
  if (bars.length === 0) return { series: [], latest: null, divergences: [] };
  const closes = bars.map((b) => b.close);
  const raw = rsiSeriesWilder(closes, period);
  const series: Array<ChartLinePoint | null> = bars.map((bar, i) => {
    const v = raw[i];
    return typeof v === 'number' && Number.isFinite(v) ? { time: bar.time, value: Math.round(v * 10) / 10 } : null;
  });
  let latest: number | null = null;
  for (let i = series.length - 1; i >= 0; i -= 1) {
    const pt = series[i];
    if (pt) {
      latest = pt.value;
      break;
    }
  }

  const divergences: RsiDivergencePoint[] = [];
  if (useHighLow && bars.length >= period + 14) {
    const span = bars.length >= 100 ? 4 : 3;
    const { highs, lows } = findSwingLevels(bars, span);

    for (let i = 1; i < lows.length; i += 1) {
      const prev = lows[i - 1]!;
      const curr = lows[i]!;
      const gap = curr.index - prev.index;
      if (gap < 5 || gap > 55) continue;
      const rPrev = raw[prev.index];
      const rCurr = raw[curr.index];
      if (!isFiniteNumber(rPrev) || !isFiniteNumber(rCurr)) continue;
      if (curr.price < prev.price * 0.995 && rCurr > rPrev + 2.5 && rPrev <= 45) {
        divergences.push({
          time: bars[curr.index]!.time,
          price: curr.price,
          rsi: Math.round(rCurr * 10) / 10,
          kind: 'bullish',
          label: '상승 다이버전스',
        });
      }
    }

    for (let i = 1; i < highs.length; i += 1) {
      const prev = highs[i - 1]!;
      const curr = highs[i]!;
      const gap = curr.index - prev.index;
      if (gap < 5 || gap > 55) continue;
      const rPrev = raw[prev.index];
      const rCurr = raw[curr.index];
      if (!isFiniteNumber(rPrev) || !isFiniteNumber(rCurr)) continue;
      if (curr.price > prev.price * 1.005 && rCurr < rPrev - 2.5 && rPrev >= 55) {
        divergences.push({
          time: bars[curr.index]!.time,
          price: curr.price,
          rsi: Math.round(rCurr * 10) / 10,
          kind: 'bearish',
          label: '하락 다이버전스',
        });
      }
    }
  }

  divergences.sort((a, b) => a.time.localeCompare(b.time));
  return { series, latest, divergences: divergences.slice(-4) };
}

/** Detects notable volume spikes (>= 1.8x rolling 20-bar average) and the trailing-quarter peak. */
export function detectVolumeSpikes(
  bars: readonly OhlcvBar[],
  avgWindow = 20,
): VolumeSpikeResult {
  const validVols = bars.filter((b) => isFiniteNumber(b.volume) && b.volume > 0);
  if (validVols.length < avgWindow) {
    return { avg20: null, latestMultiple: null, spikes: [], peak: null };
  }

  const tailWindow = bars.slice(-Math.min(bars.length, 63));
  let quarterMaxVol = 0;
  let quarterMaxTime: IsoDay | null = null;
  for (const b of tailWindow) {
    if (b.volume > quarterMaxVol) {
      quarterMaxVol = b.volume;
      quarterMaxTime = b.time;
    }
  }

  const spikes: VolumeSpikePoint[] = [];
  for (let i = avgWindow; i < bars.length; i += 1) {
    const bar = bars[i]!;
    if (!(bar.volume > 0)) continue;
    let sum = 0;
    let cnt = 0;
    for (let k = i - avgWindow; k < i; k += 1) {
      const v = bars[k]!.volume;
      if (v > 0) {
        sum += v;
        cnt += 1;
      }
    }
    if (cnt < Math.ceil(avgWindow * 0.7)) continue;
    const avg = sum / cnt;
    if (avg <= 0) continue;
    const ratio = bar.volume / avg;
    if (ratio >= 1.8) {
      const pctAboveAvg = Math.round((ratio - 1) * 100);
      const isQuarterMax = bar.time === quarterMaxTime;
      spikes.push({
        time: bar.time,
        volume: bar.volume,
        avgVolume: Math.round(avg),
        pctAboveAvg,
        isQuarterMax,
        label: isQuarterMax ? `분기 최대 +${pctAboveAvg}%` : `거래량 +${pctAboveAvg}%`,
      });
    }
  }

  const lastVols = bars.slice(-avgWindow).map((b) => b.volume).filter((v) => v > 0);
  const avg20 = lastVols.length >= Math.ceil(avgWindow * 0.7)
    ? lastVols.reduce((s, v) => s + v, 0) / lastVols.length
    : null;
  const lastVol = bars.at(-1)?.volume ?? 0;
  const latestMultiple = avg20 && avg20 > 0 && lastVol > 0 ? Math.round((lastVol / avg20) * 100) / 100 : null;
  const recentSpikes = spikes.slice(-4);
  const peak =
    recentSpikes.find((s) => s.isQuarterMax) ??
    recentSpikes.slice().sort((a, b) => b.volume - a.volume)[0] ??
    null;

  return {
    avg20: avg20 !== null ? Math.round(avg20) : null,
    latestMultiple,
    spikes: recentSpikes,
    peak,
  };
}

/** Computes standard 20-bar ± 2σ Bollinger Bands. */
export function computeBollingerBands(
  bars: readonly OhlcvBar[],
  period = 20,
  mult = 2,
): BollingerBandsResult {
  const closes = bars.map((b) => b.close);
  const mids = smaSeries(closes, period);
  const upper: Array<ChartLinePoint | null> = bars.map(() => null);
  const middle: Array<ChartLinePoint | null> = bars.map(() => null);
  const lower: Array<ChartLinePoint | null> = bars.map(() => null);

  for (let i = period - 1; i < bars.length; i += 1) {
    const mid = mids[i];
    if (!isFiniteNumber(mid)) continue;
    let variance = 0;
    for (let k = i - period + 1; k <= i; k += 1) {
      const diff = closes[k]! - mid;
      variance += diff * diff;
    }
    const std = Math.sqrt(variance / period);
    const time = bars[i]!.time;
    middle[i] = { time, value: roundPrice(mid) };
    upper[i] = { time, value: roundPrice(mid + mult * std) };
    lower[i] = { time, value: roundPrice(Math.max(0.0001, mid - mult * std)) };
  }

  const lastBar = bars.at(-1);
  const uLast = upper.at(-1);
  const mLast = middle.at(-1);
  const lLast = lower.at(-1);
  let latest: BollingerBandsResult['latest'] = null;
  if (lastBar && uLast && mLast && lLast && mLast.value > 0) {
    const width = uLast.value - lLast.value;
    const pctB = width > 0 ? Math.round(((lastBar.close - lLast.value) / width) * 100) : 50;
    const bandwidthPct = Math.round((width / mLast.value) * 1000) / 10;
    const label =
      pctB >= 95
        ? '상단 밴드 근접·돌파'
        : pctB <= 5
          ? '하단 밴드 근접·이탈'
          : bandwidthPct <= 8
            ? `밴드 폭 수축 (${bandwidthPct.toFixed(1)}%)`
            : `밴드 내 위치 ${pctB}%`;
    latest = { upper: uLast.value, middle: mLast.value, lower: lLast.value, pctB, bandwidthPct, label };
  }
  return { upper, middle, lower, latest };
}

/** Computes MACD(12, 26, 9) time series and latest crossover state. */
export function computeMacd(
  bars: readonly OhlcvBar[],
  fast = 12,
  slow = 26,
  signalPeriod = 9,
): MacdResult {
  if (bars.length < slow + signalPeriod) return { points: [], latest: null };
  const closes = bars.map((b) => b.close);
  const emaFast = emaSeries(closes, fast);
  const emaSlow = emaSeries(closes, slow);
  const macdRaw: Array<number | null> = bars.map((_, i) => {
    const f = emaFast[i];
    const s = emaSlow[i];
    return isFiniteNumber(f) && isFiniteNumber(s) ? f - s : null;
  });
  const signalRaw = emaSeries(macdRaw, signalPeriod);

  const points: MacdPoint[] = [];
  for (let i = 0; i < bars.length; i += 1) {
    const m = macdRaw[i];
    if (!isFiniteNumber(m)) continue;
    const s = signalRaw[i];
    const sig = isFiniteNumber(s) ? Math.round(s * 1000) / 1000 : null;
    const mv = Math.round(m * 1000) / 1000;
    points.push({
      time: bars[i]!.time,
      macd: mv,
      signal: sig,
      histogram: sig !== null ? Math.round((mv - sig) * 1000) / 1000 : null,
    });
  }

  const last = points.at(-1);
  const prev = points.length >= 2 ? points[points.length - 2] : null;
  let latest: MacdResult['latest'] = null;
  if (last && last.signal !== null && last.histogram !== null) {
    const prevHist = prev?.histogram ?? null;
    const crossLabel =
      prevHist !== null && prevHist <= 0 && last.histogram > 0
        ? '시그널 상향 교차(양전환)'
        : prevHist !== null && prevHist >= 0 && last.histogram < 0
          ? '시그널 하향 교차(음전환)'
          : last.histogram > 0
            ? '시그널 위 양(+) 구간'
            : '시그널 아래 음(-) 구간';
    latest = { macd: last.macd, signal: last.signal, histogram: last.histogram, crossLabel };
  }
  return { points, latest };
}

function midpointHighLow(bars: readonly OhlcvBar[], endIndex: number, period: number): number | null {
  if (endIndex + 1 < period) return null;
  let hi = -Infinity;
  let lo = Infinity;
  for (let i = endIndex - period + 1; i <= endIndex; i += 1) {
    const b = bars[i]!;
    if (b.high > hi) hi = b.high;
    if (b.low < lo) lo = b.low;
  }
  return hi > -Infinity && lo < Infinity ? (hi + lo) / 2 : null;
}

/** Computes Ichimoku Cloud (9/26/52, +26 displacement aligned to bar timestamps). */
export function computeIchimokuCloud(bars: readonly OhlcvBar[]): IchimokuResult {
  if (bars.length < 52) return { points: [], latest: null };
  const tenkanRaw = bars.map((_, i) => midpointHighLow(bars, i, 9));
  const kijunRaw = bars.map((_, i) => midpointHighLow(bars, i, 26));
  const spanBRaw = bars.map((_, i) => midpointHighLow(bars, i, 52));
  const shift = 26;

  const points: IchimokuPoint[] = bars.map((bar, i) => {
    const src = i - shift;
    const tSrc = src >= 0 ? tenkanRaw[src] : null;
    const kSrc = src >= 0 ? kijunRaw[src] : null;
    const bSrc = src >= 0 ? spanBRaw[src] : null;
    const senkouA = isFiniteNumber(tSrc) && isFiniteNumber(kSrc) ? roundPrice((tSrc + kSrc) / 2) : null;
    const senkouB = isFiniteNumber(bSrc) ? roundPrice(bSrc) : null;
    return {
      time: bar.time,
      tenkan: isFiniteNumber(tenkanRaw[i]) ? roundPrice(tenkanRaw[i] as number) : null,
      kijun: isFiniteNumber(kijunRaw[i]) ? roundPrice(kijunRaw[i] as number) : null,
      senkouA,
      senkouB,
    };
  });

  const lastPoint = points.at(-1);
  const lastBar = bars.at(-1);
  let latest: IchimokuResult['latest'] = null;
  if (lastBar && lastPoint && lastPoint.senkouA !== null && lastPoint.senkouB !== null) {
    const top = Math.max(lastPoint.senkouA, lastPoint.senkouB);
    const bottom = Math.min(lastPoint.senkouA, lastPoint.senkouB);
    const cloudType: '양운' | '음운' = lastPoint.senkouA >= lastPoint.senkouB ? '양운' : '음운';
    const position: '구름 위' | '구름 안' | '구름 아래' =
      lastBar.close > top ? '구름 위' : lastBar.close < bottom ? '구름 아래' : '구름 안';
    latest = {
      top,
      bottom,
      cloudType,
      position,
      summary: `${position} (${cloudType} ${fmtPriceCompact(bottom)}~${fmtPriceCompact(top)})`,
    };
  }
  return { points, latest };
}

/** Computes a daily-bar range approximation of Volume Profile (price-by-volume) and POC/Value Area. */
export function computeVolumeProfile(
  bars: readonly OhlcvBar[],
  binCount = 24,
): VolumeProfileResult | null {
  const valid = bars.filter((b) => isFiniteNumber(b.volume) && b.volume > 0 && b.high >= b.low && b.low > 0);
  if (valid.length < 10) return null;

  let minPrice = Infinity;
  let maxPrice = -Infinity;
  for (const b of valid) {
    if (b.low < minPrice) minPrice = b.low;
    if (b.high > maxPrice) maxPrice = b.high;
  }
  if (!(maxPrice > minPrice)) return null;

  const count = Math.max(8, Math.min(48, Math.trunc(binCount)));
  const step = (maxPrice - minPrice) / count;
  const totals = new Array<number>(count).fill(0);
  let totalVolume = 0;

  for (const b of valid) {
    const startBin = Math.max(0, Math.min(count - 1, Math.floor((b.low - minPrice) / step)));
    const endBin = Math.max(0, Math.min(count - 1, Math.floor((b.high - minPrice) / step)));
    const spanBins = endBin - startBin + 1;
    const share = b.volume / spanBins;
    for (let idx = startBin; idx <= endBin; idx += 1) {
      totals[idx] = (totals[idx] ?? 0) + share;
    }
    totalVolume += b.volume;
  }
  if (totalVolume <= 0) return null;

  let pocIndex = 0;
  let maxVol = 0;
  for (let i = 0; i < count; i += 1) {
    const v = totals[i] ?? 0;
    if (v > maxVol) {
      maxVol = v;
      pocIndex = i;
    }
  }
  if (maxVol <= 0) return null;

  // Value Area: expand around POC until covering 70% of total volume
  const vaSet = new Set<number>([pocIndex]);
  let vaSum = totals[pocIndex] ?? 0;
  let left = pocIndex - 1;
  let right = pocIndex + 1;
  while (vaSum < totalVolume * 0.7 && (left >= 0 || right < count)) {
    const leftVol = left >= 0 ? (totals[left] ?? 0) : -1;
    const rightVol = right < count ? (totals[right] ?? 0) : -1;
    if (leftVol >= rightVol && left >= 0) {
      vaSet.add(left);
      vaSum += leftVol;
      left -= 1;
    } else if (right < count) {
      vaSet.add(right);
      vaSum += rightVol;
      right += 1;
    } else {
      break;
    }
  }

  let vaMinIdx = pocIndex;
  let vaMaxIdx = pocIndex;
  for (const idx of vaSet) {
    if (idx < vaMinIdx) vaMinIdx = idx;
    if (idx > vaMaxIdx) vaMaxIdx = idx;
  }

  const bins: VolumeProfileBin[] = totals.map((vol, i) => {
    const priceLow = minPrice + i * step;
    const priceHigh = priceLow + step;
    return {
      priceLow: roundPrice(priceLow),
      priceHigh: roundPrice(priceHigh),
      priceMid: roundPrice((priceLow + priceHigh) / 2),
      volume: Math.round(vol),
      ratioToMax: Math.round((vol / maxVol) * 1000) / 1000,
      isPoc: i === pocIndex,
      inValueArea: vaSet.has(i),
    };
  });

  return {
    bins,
    pocPrice: bins[pocIndex]!.priceMid,
    valueAreaLow: bins[vaMinIdx]!.priceLow,
    valueAreaHigh: bins[vaMaxIdx]!.priceHigh,
    totalVolume: Math.round(totalVolume),
    note: '일봉 가격 범위 기반 근사 매물대',
  };
}

/**
 * Pure factual 3–4 line structural diagnosis beside the chart (breakout + volume check,
 * moving average posture, 60-bar VWAP/cost anchor, and recent divergence/VCP note).
 * Strictly factual — never emits buy/sell orders, targets, stops, or invented scores.
 */
export function buildStructureDiagnosis(
  bars: readonly OhlcvBar[],
  opts?: {
    readonly rsiDivergences?: readonly RsiDivergencePoint[];
    readonly timeframe?: ChartTimeframe;
    readonly vcpStageLabel?: string | null;
    readonly ma50Fallback?: number | null;
    readonly ma200Fallback?: number | null;
  },
): StructureDiagnosisItem[] {
  if (bars.length < 10) return [];
  const unit = opts?.timeframe === '1W' ? '주' : opts?.timeframe === '1M' ? '개월' : '일';
  const items: StructureDiagnosisItem[] = [];
  const last = bars[bars.length - 1]!;
  const closes = bars.map((b) => b.close);

  // 1. 20-bar high breakout & volume confirmation
  const lookback = Math.min(20, bars.length - 1);
  const priorSlice = bars.slice(bars.length - 1 - lookback, bars.length - 1);
  let priorHigh = -Infinity;
  for (const b of priorSlice) {
    if (b.high > priorHigh) priorHigh = b.high;
  }
  const volSpikes = detectVolumeSpikes(bars, 20);
  const mult = volSpikes.latestMultiple;
  if (priorHigh > 0 && last.close > priorHigh) {
    if (mult !== null && mult < 1.0) {
      items.push({
        id: 'breakout-volume',
        status: 'warn',
        title: '돌파 거래량 점검',
        detail: `${lookback}봉 고점(${fmtPriceCompact(priorHigh)}) 상회했으나 거래량이 20봉 평균의 ${mult.toFixed(2)}배로 거래량 동반이 약합니다.`,
      });
    } else if (mult !== null) {
      items.push({
        id: 'breakout-volume',
        status: 'pass',
        title: '돌파 거래량 점검',
        detail: `${lookback}봉 고점(${fmtPriceCompact(priorHigh)})을 평균 대비 ${mult.toFixed(2)}배 거래량과 함께 상회했습니다.`,
      });
    } else {
      items.push({
        id: 'breakout-volume',
        status: 'info',
        title: '단기 고점 위치',
        detail: `${lookback}봉 고점(${fmtPriceCompact(priorHigh)}) 상회 구간입니다 (거래량 이력 부족으로 동반 여부는 미확인).`,
      });
    }
  } else if (priorHigh > 0) {
    const gapPct = ((last.close - priorHigh) / priorHigh) * 100;
    items.push({
      id: 'breakout-volume',
      status: 'info',
      title: `${lookback}봉 고점 대비 위치`,
      detail: `최근 ${lookback}봉 고점(${fmtPriceCompact(priorHigh)}) 대비 ${gapPct.toFixed(1)}% 위치입니다${mult !== null ? ` · 해당 봉 거래량 평균 대비 ${mult.toFixed(2)}배` : ''}.`,
    });
  }

  // 2. Key moving average posture (20 / 50 / 200)
  const ma20 = smaLast(closes, 20);
  const ma50 = smaLast(closes, 50) ?? opts?.ma50Fallback ?? null;
  const ma200 = smaLast(closes, 200) ?? opts?.ma200Fallback ?? null;
  if (ma20 !== null && ma20 > 0) {
    const vs20 = ((last.close - ma20) / ma20) * 100;
    const toBreak20 = ((ma20 - last.close) / last.close) * 100;
    const above50 = ma50 !== null ? last.close >= ma50 : null;
    const above200 = ma200 !== null ? last.close >= ma200 : null;
    if (vs20 >= 0) {
      items.push({
        id: 'ma-hold',
        status: above50 === false || above200 === false ? 'info' : 'pass',
        title: `20${unit}선 유지 여부`,
        detail: `20${unit}선(${fmtPriceCompact(ma20)}) 위 +${vs20.toFixed(1)}% 유지 중 (이탈까지 ${toBreak20.toFixed(1)}%)${above50 !== null && above200 !== null ? ` · 50${unit} ${above50 ? '위' : '아래'} / 200${unit} ${above200 ? '위' : '아래'}` : ''}.`,
      });
    } else {
      items.push({
        id: 'ma-hold',
        status: 'warn',
        title: `20${unit}선 이탈 상태`,
        detail: `20${unit}선(${fmtPriceCompact(ma20)}) 아래 ${vs20.toFixed(1)}% 구간 (회복까지 +${Math.abs(toBreak20).toFixed(1)}%)${above50 !== null && above200 !== null ? ` · 50${unit} ${above50 ? '위' : '아래'} / 200${unit} ${above200 ? '위' : '아래'}` : ''}.`,
      });
    }
  }

  // 3. 60-bar VWAP / volume-weighted average cost anchor
  const anchorSlice = bars.slice(-Math.min(60, bars.length));
  let pvSum = 0;
  let vSum = 0;
  for (const b of anchorSlice) {
    if (b.volume > 0) {
      const typical = (b.high + b.low + b.close) / 3;
      pvSum += typical * b.volume;
      vSum += b.volume;
    }
  }
  const weighted = vSum > 0 && anchorSlice.every(b => b.volume > 0);
  const avgAnchor =
    weighted
      ? pvSum / vSum
      : anchorSlice.reduce((s, b) => s + b.close, 0) / anchorSlice.length;
  if (avgAnchor > 0 && (weighted || anchorSlice.length !== 20)) {
    const gapPct = ((last.close - avgAnchor) / avgAnchor) * 100;
    const anchorName = weighted ? `${anchorSlice.length}봉 거래량가중 평균가` : `${anchorSlice.length}봉 단순 평균가`;
    items.push({
      id: 'cost-anchor',
      status: 'info',
      title: anchorName + ' 대비',
      detail: `종가가 평균가(${fmtPriceCompact(avgAnchor)})보다 ${Math.abs(gapPct).toFixed(1)}% ${gapPct >= 0 ? '높습니다' : '낮습니다'}.`,
    });
  }

  // 4. Optional recent divergence or VCP fact
  const latestDiv = opts?.rsiDivergences?.at(-1);
  if (latestDiv) {
    const idx = bars.findIndex((b) => b.time === latestDiv.time);
    if (idx >= 0 && bars.length - 1 - idx <= 20) {
      items.push({
        id: 'rsi-divergence',
        status: latestDiv.kind === 'bullish' ? 'pass' : 'warn',
        title: `최근 ${latestDiv.label}`,
        detail: `${shortMonthDay(latestDiv.time)} 기준 가격-RSI 괴리 관측 (RSI ${latestDiv.rsi.toFixed(1)}).`,
      });
    }
  } else if (opts?.vcpStageLabel) {
    items.push({
      id: 'vcp-stage',
      status: 'info',
      title: '변동성 수축(VCP)',
      detail: `현재 단계는 '${opts.vcpStageLabel}'로 분류됩니다.`,
    });
  }

  return items;
}

export interface AdxResult {
  readonly adx: number;
  readonly plusDi: number;
  readonly minusDi: number;
  readonly strengthLabel: '강한 추세' | '추세 형성' | '횡보·약추세';
  readonly directionLabel: '상승 우세' | '하락 우세' | '균형';
}

/** Wilder ADX(14) trend strength & directional movement (+DI / -DI). */
export function computeAdx(bars: readonly OhlcvBar[], period = 14): AdxResult | null {
  if (bars.length < period * 2 + 2) return null;
  const tr: number[] = [];
  const plusDm: number[] = [];
  const minusDm: number[] = [];
  for (let i = 1; i < bars.length; i += 1) {
    const prev = bars[i - 1]!;
    const curr = bars[i]!;
    const highDiff = curr.high - prev.high;
    const lowDiff = prev.low - curr.low;
    plusDm.push(highDiff > lowDiff && highDiff > 0 ? highDiff : 0);
    minusDm.push(lowDiff > highDiff && lowDiff > 0 ? lowDiff : 0);
    tr.push(
      Math.max(
        curr.high - curr.low,
        Math.abs(curr.high - prev.close),
        Math.abs(curr.low - prev.close),
      ),
    );
  }
  if (tr.length < period * 2) return null;

  let smoothTr = 0;
  let smoothPlus = 0;
  let smoothMinus = 0;
  for (let i = 0; i < period; i += 1) {
    smoothTr += tr[i]!;
    smoothPlus += plusDm[i]!;
    smoothMinus += minusDm[i]!;
  }

  const dxList: number[] = [];
  let lastPlusDi = 0;
  let lastMinusDi = 0;
  for (let i = period; i < tr.length; i += 1) {
    if (i > period) {
      smoothTr = smoothTr - smoothTr / period + tr[i]!;
      smoothPlus = smoothPlus - smoothPlus / period + plusDm[i]!;
      smoothMinus = smoothMinus - smoothMinus / period + minusDm[i]!;
    }
    const pdi = smoothTr > 0 ? (smoothPlus / smoothTr) * 100 : 0;
    const mdi = smoothTr > 0 ? (smoothMinus / smoothTr) * 100 : 0;
    const sum = pdi + mdi;
    const dx = sum > 0 ? (Math.abs(pdi - mdi) / sum) * 100 : 0;
    dxList.push(dx);
    lastPlusDi = pdi;
    lastMinusDi = mdi;
  }
  if (dxList.length < period) return null;

  let adx = 0;
  for (let i = 0; i < period; i += 1) adx += dxList[i]!;
  adx /= period;
  for (let i = period; i < dxList.length; i += 1) {
    adx = (adx * (period - 1) + dxList[i]!) / period;
  }

  const adxRounded = Math.round(adx * 10) / 10;
  const plusRounded = Math.round(lastPlusDi * 10) / 10;
  const minusRounded = Math.round(lastMinusDi * 10) / 10;
  const strengthLabel: AdxResult['strengthLabel'] =
    adxRounded >= 25 ? '강한 추세' : adxRounded >= 20 ? '추세 형성' : '횡보·약추세';
  const directionLabel: AdxResult['directionLabel'] =
    plusRounded - minusRounded >= 3
      ? '상승 우세'
      : minusRounded - plusRounded >= 3
        ? '하락 우세'
        : '균형';

  return {
    adx: adxRounded,
    plusDi: plusRounded,
    minusDi: minusRounded,
    strengthLabel,
    directionLabel,
  };
}

export interface VolatilitySqueezeResult {
  readonly isSqueezing: boolean;
  readonly streakBars: number;
  readonly recentlyReleased: boolean;
  readonly bbWidthPct: number;
  readonly label: string;
}

/**
 * TTM-style volatility squeeze detector: Bollinger Bands (20, 2.0) inside Keltner Channel (20 EMA ± 1.5 ATR).
 * Strictly reports volatility compression/expansion state without trade orders.
 */
export function computeVolatilitySqueeze(
  bars: readonly OhlcvBar[],
  period = 20,
): VolatilitySqueezeResult | null {
  if (bars.length < period + 5) return null;
  const closes = bars.map((b) => b.close);
  const emaK = 2 / (period + 1);
  const ema: number[] = [];
  let emaSum = 0;
  for (let i = 0; i < bars.length; i += 1) {
    if (i < period) {
      emaSum += closes[i]!;
      ema.push(i === period - 1 ? emaSum / period : NaN);
    } else {
      ema.push(closes[i]! * emaK + ema[i - 1]! * (1 - emaK));
    }
  }

  const tr: number[] = [bars[0]!.high - bars[0]!.low];
  for (let i = 1; i < bars.length; i += 1) {
    const prev = bars[i - 1]!;
    const curr = bars[i]!;
    tr.push(
      Math.max(
        curr.high - curr.low,
        Math.abs(curr.high - prev.close),
        Math.abs(curr.low - prev.close),
      ),
    );
  }

  const squeezeFlags: boolean[] = [];
  let latestBbWidthPct = 0;
  for (let i = period - 1; i < bars.length; i += 1) {
    let mean = 0;
    let atr = 0;
    for (let k = i - period + 1; k <= i; k += 1) {
      mean += closes[k]!;
      atr += tr[k]!;
    }
    mean /= period;
    atr /= period;
    let variance = 0;
    for (let k = i - period + 1; k <= i; k += 1) {
      const d = closes[k]! - mean;
      variance += d * d;
    }
    const sd = Math.sqrt(variance / period);
    const bbUp = mean + 2 * sd;
    const bbLo = mean - 2 * sd;
    const kcMid = ema[i]!;
    const kcUp = kcMid + 1.5 * atr;
    const kcLo = kcMid - 1.5 * atr;
    const inSqueeze = Number.isFinite(kcMid) && bbUp < kcUp && bbLo > kcLo;
    squeezeFlags.push(inSqueeze);
    if (i === bars.length - 1 && mean > 0) {
      latestBbWidthPct = Math.round(((bbUp - bbLo) / mean) * 1000) / 10;
    }
  }

  const lastFlag = squeezeFlags[squeezeFlags.length - 1] ?? false;
  let streakBars = 0;
  if (lastFlag) {
    for (let i = squeezeFlags.length - 1; i >= 0; i -= 1) {
      if (squeezeFlags[i]) streakBars += 1;
      else break;
    }
  }
  const recentlyReleased =
    !lastFlag &&
    squeezeFlags.slice(-6, -1).some(Boolean);

  const label = lastFlag
    ? `변동성 수축 중 (${streakBars}봉)`
    : recentlyReleased
      ? '수축 직후 변동성 확장'
      : '일반 변동성';

  return {
    isSqueezing: lastFlag,
    streakBars,
    recentlyReleased,
    bbWidthPct: latestBbWidthPct,
    label,
  };
}

export interface ObvSummaryResult {
  readonly trend: 'inflow' | 'outflow' | 'flat';
  readonly label: '수급 유입 우위' | '수급 이탈 우위' | '수급 보합';
  readonly change20Ratio: number;
}

/** On-Balance Volume (OBV) 20-bar directional flow readout. */
export function computeObv(bars: readonly OhlcvBar[], lookback = 20): ObvSummaryResult | null {
  if (bars.length < lookback + 2) return null;
  const meaningfulVol = bars.filter((b) => b.volume > 0).length;
  if (meaningfulVol < lookback) return null;

  const obv: number[] = [0];
  for (let i = 1; i < bars.length; i += 1) {
    const prev = bars[i - 1]!;
    const curr = bars[i]!;
    const delta = curr.close > prev.close ? curr.volume : curr.close < prev.close ? -curr.volume : 0;
    obv.push(obv[i - 1]! + delta);
  }
  const recentVolSlice = bars.slice(-lookback);
  const avgVol = recentVolSlice.reduce((s, b) => s + b.volume, 0) / lookback;
  if (!(avgVol > 0)) return null;

  const obvDelta = obv[obv.length - 1]! - obv[obv.length - 1 - lookback]!;
  // Normalize 20-bar OBV shift in units of average single-bar volume
  const ratio = Math.round((obvDelta / avgVol) * 10) / 10;
  const trend: ObvSummaryResult['trend'] =
    ratio >= 2.5 ? 'inflow' : ratio <= -2.5 ? 'outflow' : 'flat';
  const label: ObvSummaryResult['label'] =
    trend === 'inflow' ? '수급 유입 우위' : trend === 'outflow' ? '수급 이탈 우위' : '수급 보합';
  return { trend, label, change20Ratio: ratio };
}

export interface MonthlyReturnYearRow {
  readonly year: number;
  readonly months: readonly (number | null)[];
  readonly annualPct: number | null;
}

export interface PerformanceRiskMatrix {
  readonly barCount: number;
  readonly startDate: IsoDay;
  readonly endDate: IsoDay;
  readonly totalReturnPct: number;
  readonly cagrPct: number | null;
  readonly annVolPct: number | null;
  readonly sharpe: number | null;
  readonly sortino: number | null;
  readonly mddPct: number;
  readonly mddPeakDate: IsoDay;
  readonly mddTroughDate: IsoDay;
  readonly mddRecoveryBars: number | null;
  readonly var95DailyPct: number | null;
  readonly totalMonths: number;
  readonly monthlyWinRatePct: number | null;
  readonly years: readonly MonthlyReturnYearRow[];
}

/**
 * Computes deterministic risk statistics (MDD, recovery bars, annualized vol, Sharpe/Sortino at 0% baseline,
 * signed daily 5th percentile) and a Year x Month return heatmap matrix from OHLCV bars.
 */
export function computePerformanceRiskMatrix(
  bars: readonly OhlcvBar[],
  timeframe: ChartTimeframe = '1D',
  dailyHistory: readonly OhlcvBar[] = timeframe === '1D' ? bars : [],
): PerformanceRiskMatrix | null {
  if (bars.length < 30) return null;
  const first = bars[0]!;
  const last = bars[bars.length - 1]!;
  if (bars.some((b, i) => !Number.isFinite(b.close) || b.close <= 0 ||
      (i > 0 && bars[i - 1]!.time >= b.time))) return null;

  const totalReturnPct = Math.round(((last.close - first.close) / first.close) * 1000) / 10;

  // Periodic returns
  const rets: number[] = [];
  for (let i = 1; i < bars.length; i += 1) {
    const prev = bars[i - 1]!.close;
    const curr = bars[i]!.close;
    if (prev > 0 && curr > 0) rets.push((curr - prev) / prev);
  }
  const periodsPerYear = timeframe === '1D' ? 252 : timeframe === '1W' ? 52 : 12;

  let annVolPct: number | null = null;
  let sharpe: number | null = null;
  let sortino: number | null = null;
  let var95DailyPct: number | null = null;
  if (rets.length >= 20) {
    const mean = rets.reduce((s, r) => s + r, 0) / rets.length;
    let varSum = 0;
    let downSum = 0;
    for (const r of rets) {
      const d = r - mean;
      varSum += d * d;
      if (r < 0) downSum += r * r;
    }
    const sd = Math.sqrt(varSum / (rets.length - 1));
    const downSd = Math.sqrt(downSum / rets.length);
    annVolPct = Math.round(sd * Math.sqrt(periodsPerYear) * 1000) / 10;
    if (sd > Number.EPSILON) {
      sharpe = Math.round(((mean * periodsPerYear) / (sd * Math.sqrt(periodsPerYear))) * 100) / 100;
    }
    if (downSd > 0) {
      sortino = Math.round(((mean * periodsPerYear) / (downSd * Math.sqrt(periodsPerYear))) * 100) / 100;
    }
    if (timeframe === '1D') {
      const sorted = [...rets].sort((a, b) => a - b);
      // Nearest-rank empirical quantile. Keep the signed return, not a loss magnitude.
      const idx = Math.ceil(sorted.length / 20) - 1;
      var95DailyPct = Math.round(sorted[idx]! * 1000) / 10;
    }
  }

  // CAGR when span >= ~180 calendar days
  const startMs = Date.parse(`${first.time}T00:00:00Z`);
  const endMs = Date.parse(`${last.time}T00:00:00Z`);
  const spanYears = Number.isFinite(startMs) && Number.isFinite(endMs) ? (endMs - startMs) / (365.25 * 86_400_000) : 0;
  const cagrPct =
    spanYears >= 0.5
      ? Math.round((Math.pow(last.close / first.close, 1 / spanYears) - 1) * 1000) / 10
      : null;

  // MDD and recovery bars
  let peakVal = bars[0]!.close;
  let peakIdx = 0;
  let worstDd = 0;
  let worstPeakIdx = 0;
  let worstTroughIdx = 0;
  for (let i = 1; i < bars.length; i += 1) {
    const c = bars[i]!.close;
    if (c > peakVal) {
      peakVal = c;
      peakIdx = i;
    } else {
      const dd = (c - peakVal) / peakVal;
      if (dd < worstDd) {
        worstDd = dd;
        worstPeakIdx = peakIdx;
        worstTroughIdx = i;
      }
    }
  }
  const worstPeakVal = bars[worstPeakIdx]!.close;
  let mddRecoveryBars: number | null = null;
  if (worstDd < 0) {
    for (let i = worstTroughIdx + 1; i < bars.length; i += 1) {
      if (bars[i]!.close >= worstPeakVal) {
        mddRecoveryBars = i - worstTroughIdx;
        break;
      }
    }
  }

  // Calendar month-end closes -> Year x Month return matrix
  const monthEnds: Array<{ year: number; month: number; close: number }> = [];
  for (const bar of dailyHistory) {
    const y = Number(bar.time.slice(0, 4));
    const m = Number(bar.time.slice(5, 7));
    const prev = monthEnds[monthEnds.length - 1];
    if (prev && prev.year === y && prev.month === m) {
      prev.close = bar.close;
    } else {
      monthEnds.push({ year: y, month: m, close: bar.close });
    }
  }

  const byYear = new Map<number, Array<number | null>>();
  let winMonths = 0;
  let totalMonths = 0;
  // A later observation confirms the month ended. Never annualize a partial year.
  for (let i = 1; i + 1 < monthEnds.length; i += 1) {
    const cur = monthEnds[i]!;
    const prev = monthEnds[i - 1]!;
    if ((cur.year - prev.year) * 12 + cur.month - prev.month !== 1) continue;
    const base = prev.close;
    if (!(base > 0)) continue;
    const pct = ((cur.close - base) / base) * 100;
    let row = byYear.get(cur.year);
    if (!row) {
      row = Array.from({ length: 12 }, () => null);
      byYear.set(cur.year, row);
    }
    row[cur.month - 1] = pct;
    totalMonths += 1;
    if (pct > 0) winMonths += 1;
  }

  const years: MonthlyReturnYearRow[] = Array.from(byYear.entries())
    .sort((a, b) => b[0] - a[0])
    .slice(0, 6)
    .map(([year, months]) => {
      let compound = 1;
      let count = 0;
      for (const m of months) {
        if (m !== null) {
          compound *= 1 + m / 100;
          count += 1;
        }
      }
      return {
        year,
        months: months.map(value => value === null ? null : Math.round(value * 10) / 10),
        annualPct: count === 12 ? Math.round((compound - 1) * 1000) / 10 : null,
      };
    });

  return {
    barCount: bars.length,
    startDate: first.time,
    endDate: last.time,
    totalReturnPct,
    cagrPct,
    annVolPct,
    sharpe,
    sortino,
    mddPct: Math.round(worstDd * 1000) / 10,
    mddPeakDate: bars[worstPeakIdx]!.time,
    mddTroughDate: bars[worstTroughIdx]!.time,
    mddRecoveryBars,
    var95DailyPct,
    totalMonths,
    monthlyWinRatePct: totalMonths > 0 ? Math.round((winMonths / totalMonths) * 1000) / 10 : null,
    years,
  };
}
