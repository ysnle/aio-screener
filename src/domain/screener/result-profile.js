import { readRowNumber } from '../../data/contracts/screener.js';
import { latestSessionRows } from '../shared/session-date.js';
import { directionOf, median } from '../shared/number.js';

// Count the complete filtered set, including rows beyond the table's current page.
export function resultProfile(rows) {
  const counts = new Map();
  for (const { sector } of rows) {
    if (sector) counts.set(sector, (counts.get(sector) || 0) + 1);
  }
  return [...counts].sort(([a, x], [b, y]) => y - x || a.localeCompare(b));
}

// Match the table's one-decimal precision. A missing or stale return is never a flat one.
export function monthlyDistribution(rows) {
  const { basis, rows: current } = latestSessionRows(rows);
  const values = current.map(row => readRowNumber(row, 'ret1m', 'calculation')).filter(Number.isFinite);
  if (!values.length) return null;
  const counts = { up: 0, flat: 0, down: 0 };
  for (const value of values) counts[directionOf(value, 1) || 'flat']++;
  return { basis, measured: values.length, middle: median(values), ...counts };
}
