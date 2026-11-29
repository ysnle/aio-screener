// The one-year closing range of a close series: the highest and lowest of the last RULES.technical.rangeSessions (252)
// completed closes, and the last close's fall from that high. A year is counted in sessions, not calendar days, and read on
// closes, not intraday highs. `fullYear` is false below RULES.technical.fullYearSessions (240) closes: the range is then
// shorter than a year and a caller that names it "52주" or "1년" withholds it or says how long it is. The intraday 52-week
// range of a bar series (52주 저점·고점 with the trend template and the VCP gate) is technical/definitions.js rangeExtremesOf.
import { RULES } from '../../rules/thresholds.js';

const T = RULES.technical;
const closeOf = (point) => Number(typeof point === 'number' ? point : point?.value);

/**
 * @param {Array<number|{value:number}>} closes oldest first
 * @returns {null | { high: number, low: number, last: number, sessions: number, fullYear: boolean }}
 */
export function closeYearRange(closes) {
  const values = (Array.isArray(closes) ? closes : []).map(closeOf).filter((value) => Number.isFinite(value));
  if (!values.length) return null;
  const year = values.slice(-T.rangeSessions);
  return Object.freeze({ high: Math.max(...year), low: Math.min(...year), last: year.at(-1), sessions: year.length, fullYear: values.length >= T.fullYearSessions });
}

/**
 * 1년(52주) 종가 고점 대비: the last close against the highest close of its one-year closing range, in %. Null without a
 * positive high and close.
 * @returns {null | { pct: number, high: number, sessions: number, fullYear: boolean }}
 */
export function fromCloseYearHigh(closes) {
  const range = closeYearRange(closes);
  if (!range || !(range.high > 0) || !(range.last > 0)) return null;
  return Object.freeze({ pct: (range.last / range.high - 1) * 100, high: range.high, sessions: range.sessions, fullYear: range.fullYear });
}
