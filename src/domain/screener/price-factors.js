// The producer's per-symbol price-factor math, moved here from scripts/lib/factors.mjs so the browser can
// compute an out-of-universe symbol's factors with the same functions (scripts/lib/factors.mjs imports and re-exports
// them; scripts/fetch-data.mjs re-exports from there). Pure functions over arrays; no I/O.
import { FACTOR_FRESHNESS_MS } from './factor-ranks.js';
import { RULES } from '../rules/thresholds.js';
// The 52-week range, ADR, moving averages and EMAs are technical/definitions.js — the chart's own definitions.
import { smaLast, emaLast, rsiWilder, adrPctOf, rangeExtremesOf, fromYearHigh, detectContractions, isBreakoutDay, priorVolumeAverage } from '../technical/definitions.js';
import { followThroughFields } from '../technical/follow-through.js';
import { listingMarketOfSymbol, sessionDateInMarket, timeZoneForMarket, timeZoneForSymbol } from '../market/session/session-time.js';
import { isoDay } from '../shared/session-date.js';
import { resolveMarketCalendarSession, MARKET_CALENDAR_ADAPTERS } from '../market/session/market-calendar.js';
export const round = (v, d) => (typeof v === 'number' && isFinite(v)) ? Number(v.toFixed(d)) : null;
const BACKTEST_MIN_LIQUIDITY_OBSERVATIONS = 10;
export const _mean = (a) => a.length ? a.reduce((x, y) => x + y, 0) / a.length : null;
function _retPct(closes, n) {
  if (closes.length <= n) return null;
  const a = closes[closes.length - 1 - n], b = closes[closes.length - 1];
  return (a > 0) ? round((b / a - 1) * 100, 2) : null;
}
function _annVol(closes, n) {
  if (closes.length < n + 1) return null;
  const seg = closes.slice(-(n + 1));
  const rets = [];
  for (let i = 1; i < seg.length; i++) if (seg[i - 1] > 0) rets.push(seg[i] / seg[i - 1] - 1);
  const mu = _mean(rets);
  if (mu == null || rets.length < 2) return null;
  const v = rets.reduce((s, r) => s + (r - mu) * (r - mu), 0) / (rets.length - 1);
  return round(Math.sqrt(v) * Math.sqrt(252) * 100, 2);   // 연율화 %
}
// Switched from Cutler's RSI (simple average over only the last 14 bars,
// recomputed fresh each call) to Wilder's RSI (initial 14-bar average, then recursively smoothed
// over the full input history) — matching js/aio-core.js:_calcRSILast exactly. The two methods
// carried the same "RSI(14)" label but produced different numbers whenever there was a meaningful
// gain/loss regime earlier in the series, so screener.json's rsi and the client's own RSI display
// could diverge by several points. Wilder's method is what TradingView/TA-Lib/most brokers mean by
// "RSI" by default — the named-methodology-parity requirement from R265. Verified by extraction:
// scripts/ci-data-pipeline-contract-check.mjs runs both implementations against identical synthetic
// closes and asserts the outputs match within tolerance.
// v59.59 (logic refactor): the body is technical/definitions.js rsiWilder — one RSI for producer, chart and summary.
function _rsi14(closes) {
  return round(rsiWilder(closes, 14), 1);
}
// 칼만 추세 필터 — 숨겨진 가격 레벨과 추세 속도(velocity)를 재귀 추정.
// 노이즈 측정에서 실제 추세 속도를 분리 (Rolling OLS보다 연속적이고 안정적).
// state=[level, velocity], F=[[1,1],[0,1]], H=[1,0], Q=diag(Ql,Qv), R=obs noise.
function _kalmanTrend(closes, vol) {
  if (!Array.isArray(closes) || closes.length < 10) return null;
  const series = closes
    .map(v => (typeof v === 'number' && isFinite(v) && v > 0) ? Math.log(v) : null)
    .filter(v => v !== null);
  if (series.length < 10) return null;
  const Ql = 1e-4, Qv = 1e-5;
  // R = daily observation noise. Use asset's own daily variance when available so
  // high-vol stocks (VIX 70+) don't over-trust the signal and low-vol names don't lag.
  const dailyVol = (typeof vol === 'number' && vol > 0) ? (vol / 100) / Math.sqrt(252) : null;
  const R = dailyVol ? Math.max(1e-4, dailyVol * dailyVol) : 1e-2;
  // 초기 속도: 첫 5일 선형 기울기로 시드 (s1=0 시작 시 20~30일 수렴 지연 제거)
  const initN = Math.min(5, series.length - 1);
  const s1Init = initN > 0 ? (series[initN] - series[0]) / initN : 0;
  let s0 = series[0], s1 = s1Init;
  let p00 = 1, p01 = 0, p10 = 0, p11 = 1;
  let lastE = 0, lastS = R;
  for (let i = 0; i < series.length; i++) {
    const y = series[i];
    const ps0 = s0 + s1, ps1 = s1;
    const pp00 = p00 + p01 + p10 + p11 + Ql;
    const pp01 = p01 + p11, pp10 = p10 + p11, pp11 = p11 + Qv;
    const e = y - ps0, S = pp00 + R;
    lastE = e; lastS = S;
    const k0 = pp00 / S, k1 = pp10 / S;
    s0 = ps0 + k0 * e; s1 = ps1 + k1 * e;
    p00 = (1 - k0) * pp00; p01 = (1 - k0) * pp01;
    p10 = -k1 * pp00 + pp10; p11 = -k1 * pp01 + pp11;
  }
  const vel = (Math.expm1(s1) * 100), pt = p00 + p11;
  const innovZ = lastS > 0 ? round(lastE / Math.sqrt(lastS), 4) : null;
  const velConf = round(vel / (1 + Math.sqrt(Math.max(pt, 0))), 6);
  return { vel: round(vel, 6), pt: round(pt, 6), innovZ, velConf, scale: 'log_pct_day' };
}
// Where the last close sits against its own moving averages and 52-week closing high, on one close series. The
// published row reads these from raw closes (priceFactorRow): on dividend-adjusted closes an old high sits lower by the
// dividends paid since, so a close under the high people see on a chart read as a new high.
// The close windows the ranked price factors read: 12-1 momentum the close 252 sessions back, trend the 50- and 200-day
// averages, low volatility 60 daily returns, the Kalman trend speed its last 90 closes. closesToFactors still returns what
// a shorter history allows (a 50-day-only trend, a Kalman pass over fewer bars).
export const PRICE_FACTOR_WINDOWS = Object.freeze({ ret12m: 252, sma50: 50, sma200: 200, vol: 60, kalman: 90 });
// Closes each ranked factor needs for its full definition (a return or a return-based volatility needs window + 1). A
// backtest rebalance scores a factor only with this many closes, so a short history never stands in for the model.
export const PRICE_FACTOR_MIN_CLOSES = Object.freeze({
  momentum: PRICE_FACTOR_WINDOWS.ret12m + 1,
  trend: Math.max(PRICE_FACTOR_WINDOWS.sma50, PRICE_FACTOR_WINDOWS.sma200),
  lowvol: PRICE_FACTOR_WINDOWS.vol + 1,
  kalman: PRICE_FACTOR_WINDOWS.kalman
});
// The fields that carry each ranked price factor's window (factor-ranks.js momentumRawOf, trend, lowvol, kalmanRaw). The
// shorter returns stay: the ranker reads them as row inputs, and 12-1 momentum is null without ret12m.
const PRICE_FACTOR_FIELDS = Object.freeze({
  momentum: ['ret12m'],
  trend: ['pctSma50', 'pctSma200'],
  lowvol: ['vol'],
  kalman: ['kalmanVel', 'kalmanVelConf', 'kalmanPt', 'kalmanInnovZ']
});
/** A copy of closesToFactors output with every ranked factor's fields null when `closeCount` is shorter than that factor needs. */
export function withFullFactorLookback(factors, closeCount) {
  if (!factors) return factors;
  const out = { ...factors };
  for (const [factor, fields] of Object.entries(PRICE_FACTOR_FIELDS)) {
    if (closeCount >= PRICE_FACTOR_MIN_CLOSES[factor]) continue;
    for (const field of fields) out[field] = null;
  }
  return out;
}
export function priceLevelFactors(closes) {
  const price = closes[closes.length - 1];
  const distance = (n) => { const sma = closes.length >= n ? _mean(closes.slice(-n)) : null; return sma > 0 ? round((price / sma - 1) * 100, 2) : null; };
  return {
    pctSma50: distance(PRICE_FACTOR_WINDOWS.sma50),
    pctSma200: distance(PRICE_FACTOR_WINDOWS.sma200),
    pctSma5: distance(5), pctSma10: distance(10), pctSma20: distance(20),
    // The trend template's remaining inputs (technical/trend-template.js): the 150-day distance and the 200-day
    // average against itself 21 sessions earlier, as the chart reads them.
    pctSma150: distance(150),
    sma200Rise21Pct: closes.length >= PRICE_FACTOR_WINDOWS.sma200 + 21 ? (() => {
      const now = _mean(closes.slice(-PRICE_FACTOR_WINDOWS.sma200));
      const then = _mean(closes.slice(-PRICE_FACTOR_WINDOWS.sma200 - 21, -21));
      return now > 0 && then > 0 ? round((now / then - 1) * 100, 2) : null;
    })() : null,
    // A 52-week closing high reads the 252-session window and needs RULES fullYearSessions (240) closes.
    pctFromCloseHigh52w: closes.length >= RULES.technical.fullYearSessions ? (() => { const high = Math.max(...closes.slice(-RULES.technical.rangeSessions)); return high > 0 ? round((price / high - 1) * 100, 2) : null; })() : null,
  };
}
export function closesToFactors(closes) {
  if (!Array.isArray(closes) || closes.length < 30) return null;
  const price = closes[closes.length - 1];
  const vol60 = _annVol(closes, PRICE_FACTOR_WINDOWS.vol);
  const kalman = _kalmanTrend(closes.slice(-PRICE_FACTOR_WINDOWS.kalman), vol60);
  return {
    price: round(price, 2),
    // 2026-10-13 (owner: S&P 500 map): one- and five-session returns on the same completed close series, so the
    // sector map can colour a day or a week without republishing raw prices (P715 keeps prices out).
    ret1d: _retPct(closes, 1), ret5d: _retPct(closes, 5),
    ret10d: _retPct(closes, 10), // The theme ranking reads 1주·2주·1개월
    ret1m: _retPct(closes, 21), ret3m: _retPct(closes, 63), ret6m: _retPct(closes, 126),
    // 2026-10-19 (expertise review D2): a full year (252 sessions back, so 253 closes) for 12-1 momentum; null below that.
    ret12m: _retPct(closes, PRICE_FACTOR_WINDOWS.ret12m),
    vol: vol60, rsi: _rsi14(closes),
    // 2026-10-14 (owner: custom screener conditions): the averages and the 1-year closing high as distances, so
    // "5/10/20 정배열" and "52주 신고가" are read without publishing a raw price.
    ...priceLevelFactors(closes),
    kalmanVel:   kalman ? kalman.vel     : null,
    kalmanPt:     kalman ? kalman.pt      : null,
    kalmanInnovZ: kalman ? kalman.innovZ  : null,
    kalmanVelConf:kalman ? kalman.velConf : null,
    kalmanScale:  kalman ? kalman.scale   : null,
  };
}

export const RECENT_RETURN_SESSIONS = RULES.recentReturns.sessions;
/**
 * The daily returns (%, 2 decimals, oldest first) of the last RECENT_RETURN_SESSIONS sessions of `calendar` that end on
 * the row's own last date, so every row of a market lines up with one published date list. `calendar` is the market's
 * reference session dates (an index series); a session counts only when it and the calendar session before it are
 * consecutive rows of this history with no empty provider close between them. A session the stock did not print, a
 * provider gap or a calendar date the stock skipped is null rather than a two-session move under one date.
 * Null when the calendar does not hold the row's last date or is too short.
 */
export function recentSessionReturns({ dates = [], series = [], gaps = [], calendar = [], sessions = RECENT_RETURN_SESSIONS } = {}) {
  const last = dates[dates.length - 1];
  const end = Array.isArray(calendar) ? calendar.lastIndexOf(last) : -1;
  if (!last || end < sessions) return null;
  const rowAt = new Map(dates.map((date, index) => [date, index]));
  const valid = (value) => typeof value === 'number' && Number.isFinite(value) && value > 0;
  const out = [];
  for (let k = end - sessions + 1; k <= end; k += 1) {
    const prev = rowAt.get(calendar[k - 1]);
    const cur = rowAt.get(calendar[k]);
    const ok = prev != null && cur === prev + 1 && valid(series[prev]) && valid(series[cur])
      && !gaps.some((date) => date > calendar[k - 1] && date < calendar[k]);
    out.push(ok ? round((series[cur] / series[prev] - 1) * 100, 2) : null);
  }
  return out;
}

// Sessions back in which a close at or below the pivot makes today's close above it a breakout.
export const VCP_BREAKOUT_LOOKBACK = RULES.technical.breakout.crossSessions;
// VCP (Volatility Contraction Pattern) 서버 사이드 계산 — aio-core.js _calcVCP 대응
export function _calcVCPServer(closes, highs, lows, volumes) {
  const n = closes.length;
  if (n < 60) return null;
  function avg(arr) { return arr.length ? arr.reduce((s, v) => s + v, 0) / arr.length : 0; }
  const price = closes[n - 1];
  const s50 = smaLast(closes, 50), s150 = smaLast(closes, 150), s200 = smaLast(closes, 200);
  // The 52-week high is definitions.rangeExtremesOf — below RULES fullYearSessions (240) it is not a 52-week figure, so the gate's
  // "52주 고점 대비" check is unknown and the gate fails closed (it used to read 200 sessions of highs as a year).
  const fromHigh = fromYearHigh(price, highs, lows);
  const pct52 = fromHigh?.fullYear ? fromHigh.pct : null;
  const stage2 = !!(s50 && s150 && s200 && price > s150 && s150 > s200 && price > s50 && pct52 !== null && pct52 >= -RULES.technical.stage2Gate.nearHighPct);
  // Contractions and the pivot come from the chart's detector (technical/definitions.js
  // detectContractions) — the 65-bar, 4-bar-swing pairing gave a second pivot for the same stock (the latest swing high in 25
  // bars, valid pattern or not). Bars with a missing high/low are left out, as on the chart. Only a valid contraction run
  // (≥ 2 successively shallower pullbacks, the last ≤ 12%, the first ≤ 40%) sets a pivot.
  const bars = [];
  for (let i = 0; i < n; i++) if (highs[i] > 0 && lows[i] > 0 && highs[i] >= lows[i]) bars.push({ high: highs[i], low: lows[i], close: closes[i] });
  const detected = detectContractions(bars);
  const ctrs = detected.contractions.map((row) => ({ depth: Math.round(row.depth * 10) / 10 }));
  const cnt = ctrs.length;
  const shrink = detected.valid;
  const bLen = Math.min(65, n - 10);
  const bV = volumes.slice(n - bLen);
  let volDry = false;
  let volumeRatio = null; // the base's later half volume ÷ its earlier half — under 0.85 is 'dry'
  if (bV.length >= 20) {
    const half = Math.floor(bV.length / 2);
    const fv = bV.slice(0, half).filter(v => v > 0);
    const sv = bV.slice(half).filter(v => v > 0);
    const fa = avg(fv), sa = avg(sv);
    volDry = fa > 0 && sa > 0 && sa < fa * 0.85;
    if (fa > 0 && sa > 0) volumeRatio = Math.round(sa / fa * 100) / 100;
  }
  const pivot = detected.valid ? detected.pivot : null;
  const nearPivot = !!(pivot && price >= pivot * 0.97 && price <= pivot * 1.03);
  // 031980.KQ read "피벗 돌파" on a -12.5% day (rvol 1.65) because a close above the
  // pivot on heavy volume was enough. A breakout is a close through the pivot: some close in the last
  // VCP_BREAKOUT_LOOKBACK sessions was at or below it. The day itself is the chart's
  // breakout day (technical/definitions.js isBreakoutDay — prior 50-session volume, up from the prior close, at most
  // +5% over the pivot). A close above the pivot on heavy volume that did not close up is 'pivot_down'; a close more than
  // +5% over it is 'extended', as on the chart.
  const B = RULES.technical.breakout;
  const brk = !!pivot && isBreakoutDay({ closes, volumes, i: n - 1, pivot });
  const volumeBase = priorVolumeAverage(volumes, n - 1);
  const heavy = volumeBase != null && volumes[n - 1] >= B.volumeMultiple * volumeBase;
  const pivotDown = !brk && !!pivot && price > pivot && price <= pivot * (1 + B.maxAbovePct / 100) && heavy && !(closes[n - 2] > 0 && price > closes[n - 2]);
  const extended = !!pivot && price > pivot * (1 + B.maxAbovePct / 100);
  let score = 0;
  if (stage2)    score += 25;
  if (cnt >= 2)  score += Math.min(20, cnt * 7);
  if (shrink)    score += 20;
  if (volDry)    score += 15;
  if (nearPivot) score += 10;
  if (brk)       score += 10;
  score = Math.min(100, Math.round(score));
  const vcpStage = !stage2 ? 'not_stage2' : brk ? 'breakout' : pivotDown ? 'pivot_down' : extended ? 'extended' : nearPivot ? 'near_pivot' : (cnt >= 2 && shrink) ? 'contracting' : cnt >= 1 ? 'basing' : 'stage2_only';
  // The latest contraction against the one before it (isShrinking requires every step to shrink).
  const latestShrinking = cnt >= 2 ? detected.contractions[cnt - 1].depth < detected.contractions[cnt - 2].depth : null;
  // stage2 · depths · nearPivot · breakout too, so the legacy snapshot (aio-core _calcVCP) reads this one result.
  return { vcpScore: score, vcpStage, pivotLevel: pivot, stage2, contractionDepths: ctrs.map((row) => row.depth), nearPivot, breakout: brk,
           contractionCount: cnt, isShrinking: shrink, latestShrinking, volumeDrying: volDry, volumeRatio,
           pctFrom52wHigh: pct52 !== null ? Math.round(pct52 * 10) / 10 : null };
}

// A breakout is one session: the day after it the stage reads 'extended' or 'stage2_only', so a list of today's
// breakouts is almost always empty. This scans the last BREAKOUT_SCAN_SESSIONS sessions, each judged on the bars
// up to that day only. Returns sessions since the latest breakout day (0 = the last session), BREAKOUT_SCAN_SESSIONS
// when there was none in the scan, null when the pattern cannot be computed.
export const BREAKOUT_SCAN_SESSIONS = 10;
export function breakoutAgoOf(closes, highs, lows, volumes, latest = undefined) {
  const n = closes.length;
  if (n < 60) return null;
  for (let ago = 0; ago < BREAKOUT_SCAN_SESSIONS && n - ago >= 60; ago += 1) {
    const end = n - ago;
    const vcp = ago === 0 && latest !== undefined ? latest : _calcVCPServer(closes.slice(0, end), highs.slice(0, end), lows.slice(0, end), volumes.slice(0, end));
    if (vcp?.vcpStage === 'breakout') return ago;
  }
  return BREAKOUT_SCAN_SESSIONS;
}

// Phase 1: 심볼 배열 → 2y 가격 이력 fetch + 팩터 계산. results 배열은 backtest에 재사용.
// Materialize the observable pieces of the TradingView "best winners"
// screen. These are evidence fields, not a buy score: missing source series
// stays null and the setup layer fails closed.
// Mean of daily close x volume over the last `window` sessions, the same rule as _historicalLiquidity
// (positive close and volume only, at least min(10, window) usable sessions). `divisors` converts each
// session at its own FX rate (native units per USD); a session without a rate is not counted.
export function dailyNotionalAverage(closes, volumes, { window = 30, divisors = null, minObservations = BACKTEST_MIN_LIQUIDITY_OBSERVATIONS } = {}) {
  const n = Math.min(Array.isArray(closes) ? closes.length : 0, Array.isArray(volumes) ? volumes.length : 0);
  const lookback = Math.max(1, Number(window) || 30);
  const values = [];
  for (let i = Math.max(0, n - lookback); i < n; i += 1) {
    const close = Number(closes[i]);
    const volume = Number(volumes[i]);
    const divisor = divisors ? Number(divisors[i]) : 1;
    if (Number.isFinite(close) && close > 0 && Number.isFinite(volume) && volume > 0 && Number.isFinite(divisor) && divisor > 0) values.push(close * volume / divisor);
  }
  if (!values.length || values.length < Math.min(minObservations, lookback)) return null;
  return { value: _mean(values), observations: values.length, windowSessions: lookback };
}

// FX close on or before a session date (at most `maxLagDays` earlier). `series` is date-sorted [{date, close}].
export function fxRateOnOrBefore(series, date, maxLagDays = 4) {
  if (!Array.isArray(series) || !isoDay(date)) return null;
  let found = null;
  for (const point of series) { if (point.date <= date) found = point; else break; }
  if (!found || !(found.close > 0)) return null;
  const lagDays = (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${found.date}T00:00:00Z`)) / 86400000;
  return lagDays <= maxLagDays ? found.close : null;
}

export function _calcSetupScreenFields(closes, adjCloses, highs, lows, volumes) {
  const n = Math.min(closes.length, adjCloses.length, highs.length, lows.length, volumes.length);
  if (n < 1) return null;
  const tail = (arr, p) => arr.slice(Math.max(0, arr.length - p));
  const avg = (arr) => {
    const vals = arr.filter(v => typeof v === 'number' && Number.isFinite(v) && v > 0);
    return vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null;
  };
  const ema = emaLast;
  const price = closes[n - 1];
  // definitions.rangeExtremesOf / adrPctOf — the chart's own range and ADR. Below RULES fullYearSessions (240) the range is not
  // 52 weeks, so pctFrom52wLow/High stay null instead of naming a shorter record "52주".
  const range = rangeExtremesOf(highs.slice(0, n), lows.slice(0, n));
  const low52 = range?.fullYear ? range.low : null;
  const fromHigh = fromYearHigh(price, highs.slice(0, n), lows.slice(0, n));
  const adrPct = price > 0 ? adrPctOf(highs.slice(0, n), lows.slice(0, n), closes.slice(0, n)) : null;
  const avgVolume30d = avg(tail(volumes, Math.min(30, n)));
  const latestVolume = typeof volumes[n - 1] === 'number' && Number.isFinite(volumes[n - 1]) && volumes[n - 1] > 0
    ? volumes[n - 1] : null;
  return {
    price: typeof price === 'number' && Number.isFinite(price) ? round(price, 4) : null,
    pctFrom52wLow: low52 > 0 ? round((price - low52) / low52 * 100, 1) : null,
    pctFrom52wHigh: fromHigh?.fullYear ? round(fromHigh.pct, 1) : null,
    adrPct: adrPct == null ? null : round(adrPct, 2),
    avgVolume30d: avgVolume30d == null ? null : Math.round(avgVolume30d),
    // Traded value is the mean of each session's close x volume (the backtest liquidity
    // definition), not today's close times the average volume, which moved the 30-day figure with one print.
    dollarVolume30d: (() => { const notional = dailyNotionalAverage(closes.slice(0, n), volumes.slice(0, n), { window: 30 }); return notional ? Math.round(notional.value) : null; })(),
    lastVolume: latestVolume == null ? null : Math.round(latestVolume),
    // 20-session relative volume — the last session's volume over the mean of the 20 sessions before it
    // (the chart's _calcRVOL definition). The '돌파 관찰' preset read this field while no producer wrote it.
    rvol20: (() => {
      if (latestVolume == null || n < 16) return null;
      const base = volumes.slice(Math.max(0, n - 21), n - 1).filter((v) => typeof v === 'number' && Number.isFinite(v) && v > 0);
      const mean = base.length >= 15 ? avg(base) : null;
      return mean > 0 ? round(latestVolume / mean, 2) : null;
    })(),
    dollarVolume: price > 0 && latestVolume != null ? Math.round(price * latestVolume) : null,
    ema8: ema(closes, 8),
    ema21: ema(closes, 21),
    ema60: ema(closes, 60),
    // P1255 (07:M04 계열 잔여 D3): setup 비교(예: price > ema60)는 같은 계열 안에서만 성립한다.
    // EMA를 price와 같은 close 계열로 계산하고 기준을 선언한다 — 조정 EMA와 raw 가격을 직접
    // 비교하던 혼합 basis를 제거한다(조정 계열 수익률은 별도 ret* 필드가 소유).
    emaBasis: 'same-close-series-as-price'
  };
}

export function deriveFactorQuality({ observedAt, computedAt } = {}) {
  const observedMs = observedAt ? Date.parse(observedAt) : NaN;
  const computedMs = computedAt ? Date.parse(computedAt) : NaN;
  const ageMs = Number.isFinite(observedMs) && Number.isFinite(computedMs) ? computedMs - observedMs : NaN;
  const fresh = Number.isFinite(ageMs) && ageMs >= 0 && ageMs <= FACTOR_FRESHNESS_MS;
  return {
    status: !Number.isFinite(observedMs) ? 'MISSING' : fresh ? 'CURRENT' : 'STALE',
    stale: !fresh,
    ageMs: Number.isFinite(ageMs) ? ageMs : null,
    basis: 'bar-start-to-computedAt',
    decisionUse: false,
    allowedUse: 'reference'
  };
}

// A daily bar is a completed close only after its session ends. A run during the US
// session (or before the KR close) sees a partial bar for today; breadth built from it was
// stamped 'latest-completed-close' while the index inputs used the previous close.
// Tokyo (close 15:30) and Taiwan (close 13:30) listings are judged on their own clock with
// the same 15-minute settlement margin; any other segment keeps the US rule.
const SESSION_CLOSE_RULES = Object.freeze({
  us: { zone: 'America/New_York', closeMinutes: 16 * 60 + 15 },
  kr: { zone: 'Asia/Seoul', closeMinutes: 15 * 60 + 45 },
  jp: { zone: 'Asia/Tokyo', closeMinutes: 15 * 60 + 45 },
  tw: { zone: 'Asia/Taipei', closeMinutes: 13 * 60 + 45 },
});

export function sessionSegmentOfSymbol(sym) {
  const text = String(sym || '').toUpperCase();
  if (/\.(KS|KQ)$/.test(text)) return 'kr';
  if (/\.T$/.test(text) && listingMarketOfSymbol(text) === 'INTL') return 'jp';
  if (/\.TWO?$/.test(text)) return 'tw';
  return 'us';
}

// Quote currency of a listing: the provider's declared currency first; the suffix rule only for US/KR.
// An overseas listing without a declared currency stays unknown rather than defaulting to USD.
export function listingCurrencyOf(sym, providerMeta = null) {
  const declared = String(providerMeta?.currency || '').trim().toUpperCase();
  if (/^[A-Z]{3}$/.test(declared)) return declared;
  const market = listingMarketOfSymbol(sym);
  return market === 'KR' ? 'KRW' : market === 'US' ? 'USD' : null;
}

// The fixed close plus its settle buffer is the regular day; on a US or KRX early close (market-calendar halfDays) the
// bar is complete the same buffer after that day's own close — 13:00 on 11/27, not 16:15.
const minutesOf = (hhmm) => { const [h, m] = String(hhmm || '').split(':').map(Number); return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null; };
function closeMinutesOn(date, segment, rule) {
  const market = segment === 'kr' ? 'KR' : segment === 'us' ? 'US' : null;
  if (!market) return rule.closeMinutes;
  const session = resolveMarketCalendarSession({ market, date });
  const close = session.status === 'open' ? minutesOf(session.close) : null;
  const regular = minutesOf(MARKET_CALENDAR_ADAPTERS[market === 'KR' ? 'KRX' : 'NYSE'].regularClose);
  return close != null && regular != null && close < regular ? rule.closeMinutes - (regular - close) : rule.closeMinutes;
}

export function isSessionComplete(date, segment, nowMs = Date.now()) {
  const rule = SESSION_CLOSE_RULES[segment] || SESSION_CLOSE_RULES.us;
  const zone = rule.zone;
  const closeMinutes = closeMinutesOn(date, SESSION_CLOSE_RULES[segment] ? segment : 'us', rule);
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(nowMs)).map((part) => [part.type, part.value]));
  const today = `${parts.year}-${parts.month}-${parts.day}`;
  if (date !== today) return date < today;
  return Number(parts.hour) * 60 + Number(parts.minute) >= closeMinutes;
}

// The provider's daily chart (one chart.result entry; the producer asks two years, the on-demand reader one) as dated rows, exactly as the producer's fetchHistory builds
// them: raw OHLC/volume, adjusted close kept separate, a missing value stays null, an empty close is a gap date.
// `closeDigits` keeps a quote convention finer than cents (EUR/USD 1.1544). Without it a price under 10 keeps four
// decimals and the rest two.
export function dailyRowsFromYahooChart(res, { fetchedAt = new Date().toISOString(), closeDigits = null, dividendEvents = false } = {}) {
  const ts = res?.timestamp;
  const q0 = res?.indicators?.quote?.[0];
  const closes = q0?.close;
  const adjArr = res?.indicators?.adjclose?.[0]?.adjclose;
  if (!Array.isArray(ts) || !Array.isArray(closes)) return Object.assign([], { nullCloseDates: [], meta: null });
  const out = [];
  // A session the provider lists with an empty close (KRX 2026-10-12 on Yahoo) is a gap, not a
  // non-session — remember its date so short-window returns across it are not labelled one session.
  out.nullCloseDates = [];
  // The listing's own currency and exchange zone travel with the series so a Tokyo or
  // Taipei row is never published as USD on a New York session date.
  out.meta = { currency: res.meta?.currency || null, exchangeTimezoneName: res.meta?.exchangeTimezoneName || null, symbol: res.meta?.symbol || null };
  // The chart's split events (requested with events=split). The closes are already split-adjusted, but an SEC
  // share count filed before the split is not, so the SEC row fields scale it by the splits after its cover date.
  out.splits = Object.values(res.events?.splits || {})
    .map((event) => ({ date: Number.isFinite(event?.date) ? new Date(event.date * 1000).toISOString().slice(0, 10) : null, ratio: event?.numerator > 0 && event?.denominator > 0 ? event.numerator / event.denominator : null }))
    .filter((event) => event.date && Number.isFinite(event.ratio) && event.ratio > 0 && event.ratio !== 1)
    .sort((a, b) => a.date.localeCompare(b.date));
  // The chart's cash dividends (events.dividends, present when the request names events=div), so priceHistoryFromRows can complete an adjusted
  // series the provider has not yet adjusted for a dividend that went ex on the latest session (completeDividendAdjustment).
  out.dividends = Object.values(res.events?.dividends || {})
    .map((event) => ({ date: Number.isFinite(event?.date) ? new Date(event.date * 1000).toISOString().slice(0, 10) : null, amount: typeof event?.amount === 'number' && Number.isFinite(event.amount) ? event.amount : null }))
    .filter((event) => event.date && event.amount > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  // The response lists no `events` key when the range had no dividend, so "none" is evidence only when the caller
  // asked for them (events=div); dividendFacts publishes a zero only then.
  out.dividendEventsRequested = dividendEvents === true;
  for (let i = 0; i < ts.length; i++) {
    const c = closes[i];
    if (typeof c !== 'number' || !isFinite(c)) { if (Number.isFinite(ts[i])) out.nullCloseDates.push(new Date(ts[i] * 1000).toISOString().slice(0, 10)); continue; }
    const h = q0.high?.[i], l = q0.low?.[i], v = q0.volume?.[i];
    const a = Array.isArray(adjArr) ? adjArr[i] : undefined;
    const digits = closeDigits ?? (Math.abs(c) < 10 ? 4 : 2);
    out.push({
      date: new Date(ts[i] * 1000).toISOString().slice(0, 10),
      observedAt: new Date(ts[i] * 1000).toISOString(),
      instrumentId: res.meta?.symbol || null,
      timeframe: res.meta?.dataGranularity || null,
      currency: res.meta?.currency || null,
       close: round(c, digits),
      // Missing adjusted-close evidence stays missing. A raw-close fallback
      // would silently turn a total-return backtest into a price-only test.
      adjClose: (typeof a === 'number' && isFinite(a) && a > 0) ? round(a, digits) : null,
       // Missing OHLC bars are unknown.  Falling back to close creates a
       // fabricated zero-range bar and can make ADR/VCP look complete.
       high:   typeof h === 'number' && isFinite(h) ? round(h, digits) : null,
       low:    typeof l === 'number' && isFinite(l) ? round(l, digits) : null,
       // Missing volume is unknown, not zero.  Zero is a real observation
       // for some instruments and would otherwise corrupt VCP/liquidity
       // factors while making a partial provider response look complete.
       volume: typeof v === 'number' && isFinite(v) ? Math.round(v)  : null,
       fetchedAt,
     });
  }
  return out;
}

// The provider's adjusted close (seen on XOM, ex-dividend 2026-11-16, $1.07) is adj[i] = close[i] × Π(1 − div_k / close_{k−1}) over
// the ex-dates after bar i, so across an ex-date bar j the ratio (adj[j−1]/close[j−1]) / (adj[j]/close[j]) equals
// f = 1 − div / close[j−1]. A run shortly after the close met that ratio at 1 — the dividend listed, the earlier bars not
// yet adjusted — and every return, RSI and volatility through the ex-date read the dividend as a price drop. When the
// observed ratio sits nearer 1 than f, the bars before j are multiplied by f; when it sits nearer f the provider has
// applied it and nothing changes. Returns a new array and the ex-dates it filled.
export function completeDividendAdjustment(dates, closes, adjCloses, dividends) {
  const adjusted = Array.isArray(adjCloses) ? [...adjCloses] : [];
  const filled = [];
  if (!Array.isArray(dates) || !Array.isArray(closes) || !Array.isArray(dividends) || !dividends.length) return { adjCloses: adjusted, filled };
  const positive = (v) => typeof v === 'number' && Number.isFinite(v) && v > 0;
  for (const dividend of dividends) {
    const j = dates.findIndex((date) => date >= dividend.date);
    if (j < 1 || !(dividend.amount > 0)) continue;
    const [prevClose, exClose, prevAdj, exAdj] = [closes[j - 1], closes[j], adjusted[j - 1], adjusted[j]];
    if (![prevClose, exClose, prevAdj, exAdj].every(positive) || dividend.amount >= prevClose) continue;
    const factor = 1 - dividend.amount / prevClose;
    const observed = (prevAdj / prevClose) / (exAdj / exClose);
    if (Math.abs(observed - 1) >= Math.abs(observed - factor)) continue;
    for (let i = 0; i < j; i += 1) if (positive(adjusted[i])) adjusted[i] = Number((adjusted[i] * factor).toFixed(4));
    filled.push(dividend.date);
  }
  return { adjCloses: adjusted, filled };
}

// Only completed sessions enter any factor; the parallel arrays the factor row reads.
// `dividends` defaults to the chart's own list; the KR close reconciliation rebuilds the rows, so the producer passes it.
export function priceHistoryFromRows(sym, fetched, { providerMeta = null, nullCloseDates: providerNullCloseDates = [], closeReconciliation = null, market = sessionSegmentOfSymbol(sym), nowMs = Date.now(), dividends = fetched?.dividends, dividendEventsRequested = fetched?.dividendEventsRequested === true } = {}) {
  const rows = (fetched || []).filter((row) => !row?.date || isSessionComplete(row.date, market, nowMs));
  const partialSessionDropped = (fetched || []).length - rows.length;
  const dividendFill = completeDividendAdjustment(rows.map((r) => r.date), rows.map((r) => r.close),
    rows.map((r) => (typeof r.adjClose === 'number' && Number.isFinite(r.adjClose) ? r.adjClose : null)), Array.isArray(dividends) ? dividends : []);
  const nullCloseDates = (providerNullCloseDates || []).filter((date) => isSessionComplete(date, market, nowMs));
  if (closeReconciliation) {
    closeReconciliation.providerMissingSessions = nullCloseDates;
    closeReconciliation.filledDates = closeReconciliation.filledDates.filter((date) => isSessionComplete(date, market, nowMs));
    closeReconciliation.filledSessions = closeReconciliation.filledDates.length;
  }
  return {
    sym,
    partialSessionDropped,
    providerMeta,
    closeReconciliation,
    nullCloseDates,
    splits: Array.isArray(fetched?.splits) ? fetched.splits : [],
    dates:     (rows || []).map(r => r.date),
    observedAts:(rows || []).map(r => r.observedAt || null),
    closes:    (rows || []).map(r => r.close),
    // Keep adjusted closes separate from raw OHLC. Return/factor/backtest
    // consumers must opt into this series explicitly; a missing adjusted value
    // remains null instead of silently becoming a raw close.
    // With a dividend the provider listed but had not yet applied filled in (completeDividendAdjustment).
    adjCloses: dividendFill.adjCloses,
    ...(dividendFill.filled.length ? { dividendAdjustmentFilled: dividendFill.filled } : {}),
    // The cash dividends through the last completed session, for the row's dividend facts (dividendFacts).
    dividends: (Array.isArray(dividends) ? dividends : []).filter((event) => rows.length && event?.date <= rows[rows.length - 1].date),
    dividendEventsRequested,
    highs:     (rows || []).map(r => (typeof r.high === 'number' && Number.isFinite(r.high) ? r.high : null)),
    lows:      (rows || []).map(r => (typeof r.low === 'number' && Number.isFinite(r.low) ? r.low : null)),
    // Preserve unknown volume as null; downstream factor helpers ignore
    // incomplete volume windows instead of treating missing data as zero.
    volumes:   (rows || []).map(r => (typeof r.volume === 'number' && Number.isFinite(r.volume) ? r.volume : null)),
    observedAt:(rows && rows.length && rows[rows.length - 1].observedAt) || null,
    adjustedCloseStatus: (rows || []).length > 0 && (rows || []).every(r => typeof r.adjClose === 'number' && Number.isFinite(r.adjClose) && r.adjClose > 0)
      ? 'complete'
      : (rows || []).some(r => typeof r.adjClose === 'number' && Number.isFinite(r.adjClose) && r.adjClose > 0) ? 'partial' : 'unavailable',
  };
}

// One symbol's published price-factor row from its completed-session history (the producer's per-result block).
// `indexReturns` (optional): Map of 'us' | 'kr' | 'kq' (KOSDAQ listings) → Map(date → index one-session return %), for
// the down-day resilience field; a listing whose market has no index series leaves it null.
// `benchmarks` (optional): Map of the same keys → { symbol, closeByDate: Map(date → index close) }; a row whose first
// and last sessions of the 3-month window both have an index close gets benchmarkRet over the same dates.
// `sessionCalendars` (optional): Map of listing market ('US' | 'KR') → that market's reference session dates, ascending;
// a row of a market with a calendar gets `rets` (recentSessionReturns) dated by the row's own factorSessionDate.
// `rsBenchmarks` (optional): the same shape for every market, the trend template's 6-month benchmark (rsBenchmarkRet6m).
export function priceFactorRow(r, { computedAt = new Date().toISOString(), fxSeries = new Map(), indexReturns = null, benchmarks = null, rsBenchmarks = null, sessionCalendars = null } = {}) {
  if (!r || r.__error || !r.closes) return null;
  const quoteCurrencyOf = (item) => listingCurrencyOf(item?.sym, item?.providerMeta);
  const hasCompleteAdjusted = r.adjustedCloseStatus === 'complete'
    && r.adjCloses && r.adjCloses.length === r.closes.length
    && r.adjCloses.every(v => typeof v === 'number' && Number.isFinite(v) && v > 0);
  // The screener may still expose a raw-price technical snapshot when the
  // provider omits adjusted closes, but it is explicitly partial and never
  // enters the adjusted-close backtest below.
  const factorPriceSeries = hasCompleteAdjusted ? r.adjCloses : r.closes;
  const f = closesToFactors(factorPriceSeries);
  if (!f) return null;
  // Returns, volatility and RSI stay on adjusted closes; price levels (average distances, the 52-week closing high) read
  // the raw closes that the 52-week range, ADR and VCP already use.
  if (hasCompleteAdjusted) Object.assign(f, priceLevelFactors(r.closes));
  {
    // A completed session with an empty provider close inside the 1- or 5-session window makes that
    // return span an extra session — publish null (the map greys it) instead of a mislabelled move.
    const gaps = Array.isArray(r.nullCloseDates) ? r.nullCloseDates : [];
    const dates = Array.isArray(r.dates) ? r.dates : [];
    const gapInside = (n) => dates.length > n && gaps.some((date) => date > dates[dates.length - 1 - n] && date < dates[dates.length - 1]);
    if (gapInside(1)) f.ret1d = null;
    if (gapInside(5)) f.ret5d = null;
    if (gapInside(10)) f.ret10d = null;
    // VCP 패턴 인식 — OHLCV 60봉 이상일 때 계산 (raw close: 피벗·고점은 차트에 보이는 가격과 같아야 한다)
    if (r.closes.length >= 60 && r.highs && r.lows && r.volumes) {
      const vcp = _calcVCPServer(r.closes, r.highs, r.lows, r.volumes);
      if (vcp) { f.vcpScore = vcp.vcpScore; f.vcpStage = vcp.vcpStage; f.vcpPivot = vcp.pivotLevel; f.vcpContractions = vcp.contractionCount; f.vcpShrinking = vcp.latestShrinking; }
      // The pullback depths (oldest first; the last is the stop width from the pivot) and the base's volume ratio, for
      // the setup board's 수축 sequence and 거래량 reason. Published only with a valid pattern, where a pivot exists.
      if (vcp?.pivotLevel != null) { f.vcpDepths = vcp.contractionDepths; f.vcpVolumeRatio = vcp.volumeRatio; }
      f.breakoutAgo = breakoutAgoOf(r.closes, r.highs, r.lows, r.volumes, vcp);
    }
    const setupFields = _calcSetupScreenFields(
      r.closes,
      hasCompleteAdjusted ? r.adjCloses : r.closes,
      r.highs || [], r.lows || [], r.volumes || []
    );
    if (setupFields) Object.assign(f, setupFields);
    // follow-through evidence (pocket pivot, heavy down days, base number, climax signs, down-day resilience) on
    // the factor price series with raw volume — technical/follow-through.js.
    // A KOSDAQ listing is compared with KOSDAQ only — no silent fallback to KOSPI when ^KQ11 is missing.
    const indexKey = /\.KQ$/i.test(String(r.sym || '')) ? 'kq' : sessionSegmentOfSymbol(r.sym);
    if (r.volumes && r.dates) Object.assign(f, followThroughFields({ dates: r.dates, closes: factorPriceSeries, volumes: r.volumes, gapDates: gaps },
      indexReturns instanceof Map ? indexReturns.get(indexKey) || null : null));
    const benchmark = benchmarks instanceof Map ? benchmarks.get(indexKey) : null;
    if (benchmark && f.ret3m != null && dates.length > 63) {
      const from = benchmark.closeByDate.get(dates[dates.length - 64]);
      const to = benchmark.closeByDate.get(dates[dates.length - 1]);
      if (from > 0 && to > 0) { f.benchmarkRet = round((to / from - 1) * 100, 2); f.benchmarkSymbol = benchmark.symbol; }
    }
    // The trend template's relative-strength check: the benchmark's 6-month return over the row's own 126 sessions, on
    // the chart's index (S&P 500, KOSPI or KOSDAQ). Separate from benchmarkRet so the ranked 3-month RS keeps its basis.
    const rsBenchmark = rsBenchmarks instanceof Map ? rsBenchmarks.get(indexKey) : null;
    if (rsBenchmark && f.ret6m != null && dates.length > 126) {
      const from = rsBenchmark.closeByDate.get(dates[dates.length - 127]);
      const to = rsBenchmark.closeByDate.get(dates[dates.length - 1]);
      if (from > 0 && to > 0) f.rsBenchmarkRet6m = round((to / from - 1) * 100, 2);
    }
    // Yahoo's KR suffix is part of the upstream instrument identifier. Persist
    // the quote currency with the derived price/liquidity fields so consumers
    // never have to infer that a numeric amount is USD.
    f.currency = quoteCurrencyOf(r);
    Object.assign(f, dividendFacts(r)); // per-share cash and a ratio in the listing currency, never the close itself
    f.listingMarket = listingMarketOfSymbol(r.sym);
    f.dollarVolumeCurrency = f.currency;
    const nativeNotional = dailyNotionalAverage(r.closes, r.volumes, { window: 30 });
    f.tradedValue30d = nativeNotional ? Math.round(nativeNotional.value) : null;
    f.tradedValueCurrency = f.currency;
    f.tradedValueBasis = 'mean-session-close-x-volume-30-sessions';
    if (f.currency && f.currency !== 'USD') {
      const fx = fxSeries.get(f.currency) || null;
      const divisors = fx ? (r.dates || []).map((date) => fxRateOnOrBefore(fx, date)) : null;
      const lastDivisor = divisors && divisors.length ? divisors[divisors.length - 1] : null;
      if (divisors && lastDivisor > 0) {
        const usd = dailyNotionalAverage(r.closes, r.volumes, { window: 30, divisors });
        f.dollarVolume30d = usd ? Math.round(usd.value) : null;
        f.dollarVolume = f.dollarVolume != null ? Math.round(f.dollarVolume / lastDivisor) : null;
        f.dollarVolumeCurrency = 'USD';
        f.dollarVolumeFx = { symbol: `${f.currency}=X`, quote: `${f.currency} per USD`, basis: 'daily-close-on-or-before-session-date', maxLagDays: 4 };
      } else {
        // No rate: the native figure stays in tradedValue30d; the USD fields are not published.
        f.dollarVolume30d = null;
        f.dollarVolume = null;
      }
    }
    f.priceBasis = hasCompleteAdjusted ? 'adjusted-close' : 'raw-close-partial-no-adjusted-series';
    f.adjustedCloseStatus = r.adjustedCloseStatus;
    f.backtestEligible = hasCompleteAdjusted;
    f.observedAt = r.observedAt;
    f.source = hasCompleteAdjusted
      ? 'Yahoo chart daily adjusted-close history'
      : 'Yahoo chart daily raw-close history (adjusted-close unavailable)';
    f.sourceKind = 'T3_PUBLIC_DELAYED';
    f.allowedUse = 'research-relative-ranking-only';
    f.allowedUseCeiling = 'reference';
    f.rightsId = 'PUBLIC_REFERENCE';
    f.factorObservedAt = r.observedAt;
    // barStart와 그 세션 날짜를 분리해 남긴다. factorObservedAt은 호환 필드로
    // 유지하되 'bar-start' basis를 함께 발행해 관측시각으로 읽히지 않게 한다.
    f.factorBarStart = r.observedAt;
    // F07: the session date is read in the listing's exchange zone (provider zone first, suffix map second).
    const sessionZone = timeZoneForMarket(r.providerMeta?.exchangeTimezoneName || timeZoneForSymbol(r.sym));
    f.factorSessionDate = sessionDateInMarket(r.observedAt, sessionZone);
    f.factorSessionTimezone = sessionZone;
    {
      // Same series as ret1d. A row whose last history date is not its session date cannot be placed on the
      // market's date list, so it publishes none.
      const calendar = sessionCalendars instanceof Map ? sessionCalendars.get(f.listingMarket) : null;
      const rets = calendar && dates[dates.length - 1] === f.factorSessionDate
        ? recentSessionReturns({ dates, series: factorPriceSeries, gaps, calendar }) : null;
      if (rets) f.rets = rets;
    }
    if (r.closeReconciliation) f.closeReconciliation = r.closeReconciliation;
    else if (Array.isArray(r.nullCloseDates) && r.nullCloseDates.length) f.providerMissingSessions = r.nullCloseDates;
    f.factorTimeBasis = 'bar-start';
    f.factorComputedAt = computedAt;
    f.factorSourceKind = 'T3_PUBLIC_DELAYED';
    f.factorAllowedUse = 'research-relative-ranking-only';
    f.factorQuality = deriveFactorQuality({ observedAt: r.observedAt, computedAt });
    f.factorBarCompleteness = 'completed-sessions-only';
    if (r.partialSessionDropped) f.partialSessionDropped = r.partialSessionDropped;
  }
  return f;
}

// The latest session's volume is the provider's figure at factorComputedAt. A US run after the close met it
// below the provider's later final figure (median −3.5%; AAPL 45.0M vs 50.3M) and still below it 11 hours later, while
// KR volumes matched; earlier sessions are final. No better source exists, so the artifact states the basis instead of
// correcting it: lastVolume, rvol20 and dollarVolume on the newest session may read low until the next session's run.
export const LATEST_SESSION_VOLUME_BASIS = Object.freeze({
  latestSession: 'provider-provisional-at-factorComputedAt',
  priorSessions: 'provider-final',
  finalAfter: 'next-session-refresh',
  markets: Object.freeze(['US']),
  fields: Object.freeze(['lastVolume', 'rvol20', 'dollarVolume']),
});

// 2026-11-18 (owner: 배당수익률): the trailing-year cash dividend from the chart's ex-date events. dividendTtm sums the cash
// dividends per share with ex-dates in the 365 days to the last completed session (listing currency, as the provider
// lists them); dividendYieldPct divides it by that session's close. Per-share cash and a ratio, not a price level:
// the close itself is not written. No dividend in the window publishes zeros only when the request asked for dividend
// events and the history reaches back the whole year; otherwise the fields are absent.
export const DIVIDEND_BASIS = 'yahoo-chart-events-ex-date';
export const DIVIDEND_FACT_FIELDS = Object.freeze(['dividendTtm', 'dividendYieldPct', 'dividendLastExDate', 'dividendCount12m', 'dividendBasis']);
const DIVIDEND_WINDOW_DAYS = 365;
// A trailing yield above this is a collapsed price or a one-off distribution, not a yield to screen on. The row keeps its
// price factors and publishes no dividend facts (absent reads as unknown); row-facts-contract.js checks the same limit,
// so one such row cannot reject the whole artifact.
export const DIVIDEND_YIELD_MAX_PCT = 40;
export function dividendFacts({ dates = [], closes = [], dividends = [], dividendEventsRequested = false } = {}) {
  const last = Array.isArray(dates) && dates.length ? dates[dates.length - 1] : null;
  const close = Array.isArray(closes) && closes.length ? closes[closes.length - 1] : null;
  const lastMs = Date.parse(String(last || ''));
  if (!Number.isFinite(lastMs) || !(typeof close === 'number' && Number.isFinite(close) && close > 0)) return {};
  const fromMs = lastMs - DIVIDEND_WINDOW_DAYS * 86400000;
  const inWindow = (Array.isArray(dividends) ? dividends : []).filter((event) => {
    const ms = Date.parse(String(event?.date || ''));
    return Number.isFinite(ms) && ms > fromMs && ms <= lastMs && typeof event.amount === 'number' && Number.isFinite(event.amount) && event.amount > 0;
  });
  const covered = dividendEventsRequested === true && Date.parse(String(dates[0] || '')) <= fromMs;
  if (!inWindow.length && !covered) return {};
  const total = inWindow.reduce((sum, event) => sum + event.amount, 0);
  const yieldPct = round(total / close * 100, 2);
  if (yieldPct > DIVIDEND_YIELD_MAX_PCT) return {};
  return {
    dividendTtm: round(total, 4),
    dividendYieldPct: yieldPct,
    ...(inWindow.length ? { dividendLastExDate: inWindow.map((event) => event.date).sort().at(-1) } : {}),
    dividendCount12m: inWindow.length,
    dividendBasis: DIVIDEND_BASIS
  };
}

/** Row fields written only when their condition holds; a validator may meet them on any row, core or extended. */
export const CONDITIONAL_FACTOR_FIELDS = Object.freeze(['closeReconciliation', 'providerMissingSessions', 'partialSessionDropped', ...DIVIDEND_FACT_FIELDS]);
