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
  const values = [];
  const counts = { up: 0, flat: 0, down: 0 };
  // Both windows end on the same close. The last month is included in the quarter.
  const paired = { measured: 0, recovery: 0, pullback: 0 };
  for (const row of current) {
    const month = readRowNumber(row, 'ret1m', 'calculation');
    if (!Number.isFinite(month)) continue;
    values.push(month);
    const sign = directionOf(month, 1);
    counts[sign || 'flat']++;
    const quarter = readRowNumber(row, 'ret3m', 'calculation');
    if (!Number.isFinite(quarter)) continue;
    paired.measured++;
    const longer = directionOf(quarter, 1);
    if (longer === 'down' && sign === 'up') paired.recovery++;
    if (longer === 'up' && sign === 'down') paired.pullback++;
  }
  return values.length ? { basis, measured: values.length, middle: median(values), ...counts, paired } : null;
}
