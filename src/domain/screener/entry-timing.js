// Two verdicts on one screener row that the table prints: the entry-timing label, and which band a factor score falls
// in. The table owns only how a band or a tone is painted.
import { readRowNumber } from '../../data/contracts/screener.js';
import { bufferedTrend, trendHeldWithMargin } from '../technical/bands.js';
import { RULES } from '../rules/thresholds.js';
import { finiteNumber as finite } from '../shared/number.js';

// Momentum and trend scores are z-scores inside the sector, so a sector-wide selloff leaves its best names high.
// A high band needs the absolute check too (bands.js bufferedTrend 'up'); otherwise it is 'high-unconfirmed'.
export const SECTOR_RELATIVE_PRICE_FACTORS = new Set(['momentum', 'trend']);

/** 'none' (no score) | 'high' | 'high-unconfirmed' | 'mid' | 'low'. */
export function factorScoreBand(key, value, row) {
  const score = finite(value);
  if (score == null) return 'none';
  if (score >= 66) return !SECTOR_RELATIVE_PRICE_FACTORS.has(key) || bufferedTrend(row)?.id === 'up' ? 'high' : 'high-unconfirmed';
  return score >= 40 ? 'mid' : 'low';
}

/** [label, tone] with tone 'entry-ready' | 'entry-watch' | 'entry-wait' | 'entry-avoid'. */
export function entryTiming(row) {
  const rank = finite(row.rank);
  const rsi = readRowNumber(row, 'rsi', 'display');
  const ret3m = readRowNumber(row, 'ret3m', 'display');
  const momentum = readRowNumber(row, 'ret1m', 'display') ?? (ret3m == null ? null : ret3m / 3);
  const setup = row.setupProfile || {};
  if (rank == null) return ['—', 'entry-wait'];
  if (setup.climaxRisk === 'watch') return [setup.label || '과열 정점 주의', 'entry-wait'];
  if (rank < 30) return ['하위권', 'entry-avoid'];
  // The same RSI table as the stock summary (70/30; 80 = the climax watch above). The old 78/22 edges
  // were labelled 과열/침체 while the summary called 70 과열 — one stock read differently on two screens.
  if (rsi != null && rsi >= RULES.technical.rsi.overbought) return [`RSI 과열권(${RULES.technical.rsi.overbought} 이상)`, 'entry-wait'];
  if (rsi != null && rsi <= RULES.technical.rsi.oversold) return [`RSI 과매도권(${RULES.technical.rsi.oversold} 이하)`, 'entry-wait'];
  if (setup.relativeStrengthPullback === 'candidate') return ['상대강도 눌림', 'entry-watch'];
  if (setup.support200 === 'near') return ['200일선 부근', 'entry-watch'];
  // '추세 양호' beside a price 6% under its 50-day line — the label now needs the price above that line.
  // And above it by one daily range (ADR), above the 200-day line, with no five-session break (technical/bands.js,
  // the stock page's own trend states). A missing value fails: PYPL at +0.01% and MRVL after -13.8% in five sessions
  // fall back to 중상위권.
  if (rank >= 65 && trendHeldWithMargin(row) && rsi != null && rsi >= 38 && rsi <= 68 && momentum != null && momentum > 0) return ['상위권·추세 양호', 'entry-ready'];
  if (rank >= 48 && (rsi == null || (rsi >= 30 && rsi <= 74))) return ['중상위권', 'entry-watch'];
  return ['중립권', 'entry-wait'];
}
