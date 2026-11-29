// The change of a dated close series over its own sessions: the last value with its 1/5/20-session points, the one-year
// closing range (year-high.js) and the moving averages (seriesStats); a difference in basis points (bp); and the line a
// change must reach to count as rare in its own record (recordEnterLine). The briefing reading and the credit reading both build on these.
import { sessionPointBack, RECORD_FULL_YEAR } from './close-series.js';
import { closeYearRange } from './year-high.js';
import { quantile } from '../../shared/number.js';

export function seriesStats(series, market = 'US') {
  if (!series.length) return null;
  const last = series[series.length - 1];
  const backPoint = (n) => sessionPointBack(series, n, market);
  const back = (n) => backPoint(n)?.value ?? null;
  const point20 = backPoint(20);
  // The one-year range is the closing range of the last 252 sessions (closeYearRange), the 52-week basis of every screen.
  const year = closeYearRange(series);
  const mean = (n) => series.length >= n ? series.slice(-n).reduce((sum, point) => sum + point.value, 0) / n : null;
  const max = year?.high ?? -Infinity;
  const min = year?.low ?? Infinity;
  return {
    date: last.date, value: last.value, d1: back(1), d5: back(5), d5Date: backPoint(5)?.date ?? null, d20: point20?.value ?? null, d20Date: point20?.date ?? null,
    yearMax: max, yearMin: min, yearPosition: max > min && year?.sessions >= 120 ? (last.value - min) / (max - min) : null,
    ma5: mean(5), ma10: mean(10), ma20: mean(20), ma50: mean(50), ma100: mean(100), ma200: mean(200)
  };
}

// A yield difference in bp is rounded to 0.01bp: 5.10 − 5.00 is 9.9999…bp in floating point, and the rates latch's
// "20-session rise under +10bp" exit read it as under the line (10/16: 부담 → 중립 on a rounding artifact).
export const bp = (now, then) => now != null && then != null ? Math.round((now - then) * 1e6) / 1e4 : null;

// The line a change must reach to count as rare: the pct-th percentile of the record it had then (the RECORD_FULL_YEAR
// changes ending at `end`), kept between floor and cap; the cap alone while that record is shorter than recordMin.
export function recordEnterLine(changes, end, pct, recordMin, floor, cap) {
  const record = changes.slice(Math.max(0, end - RECORD_FULL_YEAR), end).map((point) => point.value);
  const p = record.length >= recordMin ? quantile(record, pct / 100) : null;
  return Math.max(floor, p == null ? cap : Math.min(p, cap));
}
