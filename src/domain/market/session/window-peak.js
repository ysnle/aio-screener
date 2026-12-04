// A field's highest close over a named window of its own market's sessions (MARKET_WINDOWS.half = 6개월), counted on the
// exchange calendar, never history rows: 시장 상태's gold peak took the last 90 rows of history.json (weekends included,
// about 64 sessions) and named 9/3 while 매크로 named the six-month 8/24. The one-year closing range is year-high.js.
import { buildCloseSeries, closeSessionMarket } from './close-series.js';
import { countOpenSessionsBetween } from './market-calendar.js';

/** The highest close of the last `sessions` sessions through `through` ({ date, value }), or null. */
export function windowPeak(history, field, sessions, { through = null } = {}) {
  const series = buildCloseSeries(history, field, { through });
  const last = series.at(-1);
  if (!last) return null;
  const market = closeSessionMarket(field) || 'US';
  // From the end back: the session count only grows going back, so the walk stops at the window's edge.
  let best = null;
  for (let index = series.length - 1; index >= 0; index -= 1) {
    const point = series[index];
    if (countOpenSessionsBetween(point.date, last.date, market) >= sessions) break;
    if (!best || point.value >= best.value) best = point; // ties: the earliest, as the ascending read named it
  }
  return best;
}
