// The volatility contraction pattern (VCP) read over one symbol's raw daily OHLCV: the stage-2 gate, the contraction run
// and pivot from the chart's detector, base volume dry-up and the breakout day. One function for the screener producer
// (screener/price-factors.js), the browser snapshot (technical/snapshot.js) and the legacy wrappers. Pure; no I/O.
import { RULES } from '../rules/thresholds.js';
import { smaLast, fromYearHigh, detectContractions, isBreakoutDay, priorVolumeAverage } from './definitions.js';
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
