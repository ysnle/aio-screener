// The equal-weight S&P 500 (RSP) against the cap-weighted index over the same 20 sessions — one reading for the 시장 상태
// trend-and-breadth pair, the 시장 폭 equal-weight marker and the scenario rotation check. Sessions are the US calendar's
// (a weekend or holiday row that carries the previous close is not one), and both changes run between the same two
// dates: the last close both series have and the S&P 500 session 20 sessions before it, which the equal-weight series
// must also have. A gap that would pair two different days, or span more open sessions than it is labelled with (a
// missing S&P 500 close inside the window), is not computed.
import { buildCloseSeries } from '../session/close-series.js';
import { countOpenSessionsBetween } from '../session/market-calendar.js';

export const EQUAL_WEIGHT_GAP_SESSIONS = 20;

/**
 * @param {Array<object>} history history.json rows
 * @param {{ through?: string|null, sessions?: number }} [options] the close the read stands on (default: each series' last)
 * @returns {null | { asOf, from, sessions, cap, equal, gapPp }} — `cap`/`equal` the two changes in %, `gapPp` equal − cap
 *   in %p, all unrounded; null without both closes on both dates
 */
export function equalWeightGap(history = [], { through = null, sessions = EQUAL_WEIGHT_GAP_SESSIONS } = {}) {
  const rows = Array.isArray(history) ? history : [];
  const cap = buildCloseSeries(rows, 'spx', { through });
  const equalAt = new Map(buildCloseSeries(rows, 'rsp', { through }).map((point) => [point.date, point.value]));
  let end = cap.length - 1;
  while (end >= 0 && !equalAt.has(cap[end].date)) end -= 1;
  const start = end - sessions;
  if (start < 0 || !equalAt.has(cap[start].date)) return null;
  // A missing S&P 500 close inside the window would stretch the span past `sessions`; the value is withheld instead.
  if (countOpenSessionsBetween(cap[start].date, cap[end].date, 'US') !== sessions) return null;
  const [a, b] = [cap[start], cap[end]];
  const [ea, eb] = [equalAt.get(a.date), equalAt.get(b.date)];
  if (!(a.value > 0 && b.value > 0 && ea > 0 && eb > 0)) return null;
  const capPct = (b.value / a.value - 1) * 100, equalPct = (eb / ea - 1) * 100;
  return { asOf: b.date, from: a.date, sessions, cap: capPct, equal: equalPct, gapPp: equalPct - capPct };
}
