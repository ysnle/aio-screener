import { RULES } from '../rules/thresholds.js';
import { finiteNumber as finite } from '../shared/number.js';

const T = RULES.technical;

const isNum = (value) => typeof value === 'number' && Number.isFinite(value);

/**
 * Simple moving average per index (null until `period` values exist). v59.59 (logic refactor): a window holding a
 * missing value is null — `sum += null` added 0, so [1, 2, null, 4] averaged 1 at index 2.
 */
export function smaSeries(values, period) {
  return values.map((_, index) => {
    if (index + 1 < period) return null;
    let sum = 0;
    for (let k = index + 1 - period; k <= index; k++) { if (!isNum(values[k])) return null; sum += values[k]; }
    return sum / period;
  });
}

/** Simple average of the last `period` values, or null when fewer exist or one of them is missing. */
export function smaLast(values, period) {
  if (!Array.isArray(values) || period <= 0 || values.length < period) return null;
  let sum = 0;
  for (let i = values.length - period; i < values.length; i++) { if (!isNum(values[i])) return null; sum += values[i]; }
  return sum / period;
}

/**
 * Exponential moving average per index. The default seed is the simple average of the first `period` values (null
 * before it), the chart/screener/legacy-snapshot definition. `seed: 'first'` starts from the first value with no warm-up
 * nulls — the McClellan-style oscillator of the sentiment composite.
 */
export function emaSeries(values, period, { seed = 'sma' } = {}) {
  const k = 2 / (period + 1);
  const out = [];
  if (seed === 'first') {
    values.forEach((value, index) => out.push(index === 0 ? value : value * k + out[index - 1] * (1 - k)));
    return out;
  }
  // The seed is the mean of the first `period` finite values: a leading null summed as 0 (a MACD line's warm-up) gave a
  // seed far from the series. A missing value after the seed leaves its slot null and does not move the average.
  let prev = null;
  const firstValues = [];
  values.forEach((value) => {
    const ok = typeof value === 'number' && Number.isFinite(value);
    if (prev == null) {
      if (ok) firstValues.push(value);
      if (firstValues.length < period) { out.push(null); return; }
      prev = firstValues.reduce((a, b) => a + b, 0) / period;
      out.push(prev);
      return;
    }
    if (!ok) { out.push(null); return; }
    prev = value * k + prev * (1 - k);
    out.push(prev);
  });
  return out;
}

/** Last EMA value, or null when fewer than `period` values exist. */
export function emaLast(values, period) {
  if (!Array.isArray(values) || values.length < period) return null;
  return emaSeries(values, period).at(-1) ?? null;
}

/**
 * Wilder's RSI on the last value of `closes` (period-bar simple seed, then Wilder smoothing over the whole input) — the
 * TradingView/TA-Lib default and the one RSI of the producer (screener rsi), the chart and the legacy snapshot
 * (P584/R265 parity). Non-positive or non-finite closes are dropped before the differences are taken. A series with no
 * gains and no losses has no relative strength: 50 (neutral), not the 100 the old `avgLoss === 0` branch printed for a
 * halted or flat stock. Unrounded; null below period + 1 closes.
 */
export function rsiWilder(closes, period = 14) {
  const nums = (Array.isArray(closes) ? closes : []).filter((v) => typeof v === 'number' && Number.isFinite(v) && v > 0);
  if (!(period > 0) || nums.length < period + 1) return null;
  return rsiSeriesWilder(nums, period).at(-1);
}

/**
 * Wilder RSI per bar, aligned to `closes` (null until period + 1 closes) — the RSI pane, and rsiWilder's last value. The
 * input is taken as given (the pane keeps bar alignment); rsiWilder drops non-positive closes before calling it.
 */
export function rsiSeriesWilder(closes, period = 14) {
  const out = (Array.isArray(closes) ? closes : []).map(() => null);
  if (!Array.isArray(closes) || !(period > 0) || closes.length <= period) return out;
  let gain = 0, loss = 0;
  for (let i = 1; i <= period; i++) { const d = closes[i] - closes[i - 1]; if (d >= 0) gain += d; else loss -= d; }
  gain /= period; loss /= period;
  const value = () => (loss === 0 ? (gain === 0 ? 50 : 100) : 100 - 100 / (1 + gain / loss));
  out[period] = value();
  for (let i = period + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    gain = (gain * (period - 1) + Math.max(d, 0)) / period;
    loss = (loss * (period - 1) + Math.max(-d, 0)) / period;
    out[i] = value();
  }
  return out;
}

/** True range per bar; the first bar has no prior close, so its range is high − low. */
export function trueRanges(bars) {
  return bars.map((bar, i) => (i ? Math.max(bar.high - bar.low, Math.abs(bar.high - bars[i - 1].close), Math.abs(bar.low - bars[i - 1].close)) : bar.high - bar.low));
}

/** Wilder's ATR (the published definition, and the legacy snapshot's): needs period + 1 bars. */
export function atrWilder(bars, period = T.atrPeriod) {
  if (!Array.isArray(bars) || bars.length < period + 1) return null;
  const ranges = trueRanges(bars).slice(1);
  let atr = ranges.slice(0, period).reduce((sum, value) => sum + value, 0) / period;
  for (let k = period; k < ranges.length; k++) atr = (atr * (period - 1) + ranges[k]) / period;
  return atr;
}

/**
 * Average daily range in % — the mean of (high − low) ÷ that session's close over the last `period` sessions. The
 * screener publishes this as adrPct; the chart computes the same number from its own bars.
 */
export function adrPctOf(highs, lows, closes, period = T.adrPeriod) {
  const n = Math.min(highs?.length || 0, lows?.length || 0, closes?.length || 0);
  if (n < 1) return null;
  const window = Math.min(period, n);
  const values = [];
  for (let i = n - window; i < n; i++) {
    const high = highs[i], low = lows[i], base = closes[i];
    // A missing low is unknown: `null >= 0` is true in JS and used to count a full-height bar (high − 0).
    if (high > 0 && low > 0 && high >= low && base > 0) values.push((high - low) / base * 100);
  }
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

/**
 * Highest high and lowest low over the last `sessions` bars. fullYear is false below RULES fullYearSessions (240): the range is then
 * "최근 N거래일", never a 52-week figure (P1428).
 */
export function rangeExtremesOf(highs, lows, sessions = T.rangeSessions) {
  const n = Math.min(highs?.length || 0, lows?.length || 0);
  if (n < 1) return null;
  const from = Math.max(0, n - sessions);
  const hi = highs.slice(from, n).filter((value) => value > 0);
  const lo = lows.slice(from, n).filter((value) => value > 0);
  if (!hi.length || !lo.length) return null;
  let firstValid = from;
  while (firstValid < n && !(highs[firstValid] > 0 && lows[firstValid] > 0)) firstValid += 1;
  const high = Math.max(...hi), low = Math.min(...lo);
  // The latest bar that set each extreme, so a reader can date it.
  const highIndex = highs.lastIndexOf(high, n - 1), lowIndex = lows.lastIndexOf(low, n - 1);
  return Object.freeze({ high, low, highIndex, lowIndex, sessions: n - from, fullYear: n - firstValid >= Math.min(sessions, T.fullYearSessions) });
}

/**
 * The one name of a printed high or low (review A-08). NVDA's year line marked '고점 $239.24' (the highest close)
 * beside '고점 대비 -48.4%' measured from $243.37 (the highest intraday high, fromYearHigh): two highs under one word.
 * Every high or low a chart screen prints says which: 종가 고점 (a close) or 장중 고점 (a bar's high), with its period.
 * @param {{ side?: 'high'|'low', basis?: 'close'|'intraday', span?: string }} input
 */
export function extremeWord({ side = 'high', basis = 'close', span = '' } = {}) {
  return `${span ? `${span} ` : ''}${basis === 'intraday' ? '장중' : '종가'} ${side === 'low' ? '저점' : '고점'}`;
}

/**
 * 고점 대비 on the intraday 52-week range: a close against the highest intraday high of the window (rangeExtremesOf), the
 * same range as 52주 저점 대비, the trend template and the VCP gate. The one definition the screener's pctFrom52wHigh, the
 * analysis slot, 기술적 분석's cards and 종목's year line read. A fall from the closing high (the market readings, 시장 폭,
 * the screener's pctFromCloseHigh52w) is market/session/year-high.js fromCloseYearHigh — a different number. `fullYear` false: the window
 * is shorter than a year (the caller names its length or shows nothing). Null without a positive close and high.
 * @returns {null | { pct: number, high: number, sessions: number, fullYear: boolean }}
 */
export function fromYearHigh(close, highs, lows) {
  const range = rangeExtremesOf(highs, lows);
  if (!range || !(range.high > 0) || !(close > 0)) return null;
  return Object.freeze({ pct: (close / range.high - 1) * 100, high: range.high, sessions: range.sessions, fullYear: range.fullYear });
}

/** Distance to the 50-day line in average daily ranges, one decimal; null when either input is missing or ADR ≤ 0. */
export function extensionMultiple(pctSma50, adrPct) {
  // Coerces numeric strings (the summary reads artifact rows), unlike the strict `finite` above.
  const value = pctSma50 == null || pctSma50 === '' ? null : finite(Number(pctSma50));
  const adr = adrPct == null || adrPct === '' ? null : finite(Number(adrPct));
  return value == null || adr == null || !(adr > 0) ? null : Math.round(value / adr * 10) / 10;
}

/** The setup bands for an extension multiple: near-base · normal · extended · stretched (unavailable when missing). */
export function extensionStateFor(multiple) {
  const value = finite(multiple);
  if (value == null) return 'unavailable';
  const bands = T.extension;
  return value >= bands.stretched ? 'stretched' : value >= bands.extended ? 'extended' : value <= bands.nearBase ? 'near-base' : 'normal';
}

/**
 * Last close of each finished ISO week (Monday key), oldest first. The latest week counts once its Friday bar is in; a
 * week still open is left out, so a weekly rule (the 30-week stage) does not change between Monday and Friday on a
 * close that is not the week's. A week that ends on a holiday Friday joins when the next week's first bar arrives.
 */
export function weeklyCloses(bars) {
  const weekly = [];
  for (const bar of bars) {
    const d = new Date(`${bar.time}T12:00:00Z`);
    const monday = new Date(d); monday.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    const key = monday.toISOString().slice(0, 10);
    if (weekly.length && weekly[weekly.length - 1].key === key) weekly[weekly.length - 1].close = bar.close; else weekly.push({ key, close: bar.close });
  }
  const last = bars.at?.(-1);
  if (last && new Date(`${last.time}T12:00:00Z`).getUTCDay() !== 5) weekly.pop();
  return weekly;
}

/** Average volume of the `sessions` sessions before index `i` (the day itself excluded); null under 80% coverage. */
export function priorVolumeAverage(volumes, i, sessions = T.breakout.volumeSessions) {
  if (!Array.isArray(volumes) || i < sessions) return null;
  let sum = 0, count = 0;
  for (let k = i - sessions; k < i; k++) if (volumes[k] > 0) { sum += volumes[k]; count += 1; }
  return count >= Math.ceil(sessions * 0.8) ? sum / count : null;
}

/**
 * Audit 2026-10-17 (owner D6): the one breakout-day test (RULES.technical.breakout). Session `i` closed above `pivot`
 * after a close at or below it within crossSessions, at
 * most maxAbovePct over it, higher than the prior close, on volume ≥ volumeMultiple × the prior volumeSessions average.
 * `ceiling: false` drops the maxAbovePct cap (the chart's "did a breakout happen" check, whose state applies the cap).
 */
export function isBreakoutDay({ closes, volumes, i, pivot, ceiling = true }) {
  const rule = T.breakout;
  if (!(pivot > 0) || !(i > 0) || !Array.isArray(closes) || !Array.isArray(volumes)) return false;
  const close = closes[i], prior = closes[i - 1];
  const base = priorVolumeAverage(volumes, i);
  // The crossing lives here so the chart and the screener cannot differ on it.
  const crossed = closes.slice(Math.max(0, i - rule.crossSessions), i).some((value) => value <= pivot);
  return close > pivot && crossed && (!ceiling || close <= pivot * (1 + rule.maxAbovePct / 100)) && prior > 0 && close > prior
    && base != null && volumes[i] >= rule.volumeMultiple * base;
}

export const WEINSTEIN_READS = Object.freeze({
  1: '바닥 형성 — 30주선이 평평하거나 아직 내려가는 중이고, 가격이 그 주변에서 다지는 단계',
  2: '상승 추세 — 가격이 오르는 30주선 위에 있는 단계(추세 추종이 유효한 구간)',
  3: '천장 형성 — 오르던 30주선이 평평해지고 가격이 그 위아래를 오가는 단계',
  4: '하락 추세 — 가격이 내려가는 30주선 아래에 있는 단계'
});

/**
 * Weinstein stage on weekly closes: the 30-week average and its 4-week slope. Flat (|slope| < 1%) is a base (1) or a
 * top (3) by whether the average stands above where it was 26 weeks ago — a top also needs the line to have risen faster
 * than the flat band inside that window, otherwise a slow advance with price over the line stays 2; rising is 2 (a close under the still-rising
 * line is a stage-2 pullback, `pullback: true` — v59.59: it used to read 3, but Weinstein's top is the line flattening,
 * and chart-strategies' exit rule says the same); falling is 4 under the line and 1 above it. The only reading that may be called 'n단계' (stage.js names the moving-
 * average order, not this).
 */
export function weinsteinStage(closes, rules = T.weinstein) {
  const w30 = smaSeries(closes, rules.maWeeks);
  const wn = closes.length - 1;
  const now = w30[wn];
  const then = wn >= rules.slopeWeeks ? w30[wn - rules.slopeWeeks] : null;
  if (now == null || then == null) return null;
  const prior = wn >= rules.priorWeeks ? w30[wn - rules.priorWeeks] : null;
  const slope = (now / then - 1) * 100;
  const above = closes[wn] > now;
  const flat = Math.abs(slope) < rules.flatSlopePct;
  // A top is a line that was rising and has flattened. A line that never rose faster than the flat band inside the
  // lookback and still stands above its earlier level with price over it is a slow stage 2, not a top.
  let rose = false;
  for (let i = wn - rules.slopeWeeks; !rose && prior != null && i >= wn - rules.priorWeeks + rules.slopeWeeks; i -= 1) {
    const from = w30[i - rules.slopeWeeks];
    rose = w30[i] != null && from != null && (w30[i] / from - 1) * 100 >= rules.flatSlopePct;
  }
  const higher = prior != null && now > prior;
  const stage = flat ? (higher ? (rose || !above || slope <= 0 ? 3 : 2) : 1) : slope > 0 ? 2 : (above ? 1 : 4);
  const pullback = stage === 2 && !above;
  return Object.freeze({ stage, slope, above, pullback, text: pullback ? '상승 추세 중 눌림 — 30주선은 아직 오르는데 가격이 그 아래로 내려온 단계(선이 평평해지면 천장 형성)' : WEINSTEIN_READS[stage] });
}

function swings(bars, span) {
  const highs = []; const lows = [];
  for (let i = span; i < bars.length - span; i++) {
    let isHigh = true; let isLow = true;
    for (let k = i - span; k <= i + span; k++) {
      if (k === i) continue;
      if (bars[k].high >= bars[i].high) isHigh = false;
      if (bars[k].low <= bars[i].low) isLow = false;
    }
    if (isHigh) highs.push(i);
    if (isLow) lows.push(i);
  }
  return { highs, lows };
}

/**
 * Volatility contraction: from the highest high of the base, each pullback (swing high → next swing
 * low) must be shallower than the one before; the last one sets the pivot (its swing high).
 */
export function detectContractions(bars, { lookback = 130, span = 3 } = {}) {
  const start = Math.max(0, bars.length - lookback);
  const recent = bars.slice(start);
  if (recent.length < 30) return { contractions: [], valid: false, pivot: null };
  let baseIndex = 0;
  const baseLimit = Math.max(1, recent.length - span - 1);
  recent.slice(0, baseLimit).forEach((bar, index) => { if (bar.high > recent[baseIndex].high) baseIndex = index; });
  const { highs, lows } = swings(recent, span);
  const contractions = [];
  let cursorHigh = baseIndex;
  for (let guard = 0; guard < 8; guard++) {
    const lowIndex = lows.find((index) => index > cursorHigh);
    if (lowIndex == null) break;
    const segment = recent.slice(cursorHigh, lowIndex + 1);
    const low = Math.min(...segment.map((bar) => bar.low));
    const depth = (recent[cursorHigh].high - low) / recent[cursorHigh].high * 100;
    contractions.push({ highIndex: start + cursorHigh, lowIndex: start + lowIndex, high: recent[cursorHigh].high, low, depth });
    // The next pullback starts from the highest swing high before the next swing low. Two swing highs can stand
    // without a swing low between them (a shallow dip); taking the first one measured the pullback from a lower
    // high and set the pivot under the real peak, so a close between the two read as above the pivot.
    const firstHigh = highs.find((index) => index > lowIndex);
    if (firstHigh == null) break;
    const nextLow = lows.find((index) => index > firstHigh);
    cursorHigh = highs.filter((index) => index >= firstHigh && (nextLow == null || index < nextLow))
      .reduce((best, index) => (recent[index].high > recent[best].high ? index : best), firstHigh);
  }
  const all = contractions.filter((row, index) => row.depth >= 2 || (index === contractions.length - 1 && row.depth > 0));
  // The pattern is the latest run of successively shallower pullbacks (Minervini's 'T' count),
  // not the whole base: walk back from the last pullback while each earlier one was deeper.
  let startRun = all.length - 1;
  while (startRun > 0 && all[startRun - 1].depth > all[startRun].depth) startRun--;
  const meaningful = all.slice(Math.max(0, startRun));
  const valid = meaningful.length >= 2 && meaningful[meaningful.length - 1].depth <= 12 && meaningful[0].depth <= 40;
  const last = meaningful[meaningful.length - 1] || null;
  return { contractions: meaningful, valid, pivot: last ? last.high : null, baseHigh: recent[baseIndex].high };
}
