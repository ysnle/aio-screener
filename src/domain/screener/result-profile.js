import { readRowNumber } from '../../data/contracts/screener.js';
import { isoDay } from '../shared/session-date.js';
import { directionOf, median } from '../shared/number.js';

// Count the complete filtered set, including rows beyond the table's current page.
export function resultProfile(rows) {
  const counts = new Map();
  for (const { sector } of rows) {
    if (sector) counts.set(sector, (counts.get(sector) || 0) + 1);
  }
  return [...counts].sort(([a, x], [b, y]) => y - x || a.localeCompare(b));
}

// The listing market fixes the closing date before search, sector or pagination narrow it.
export function screenPopulation(rows) {
  let basis = null, passed = 0, unavailable = 0;
  for (const row of rows) {
    if (row.screenStatus === 'passed') passed++;
    if (row.screenStatus === 'unavailable') unavailable++;
    const day = isoDay(row.factorSessionDate);
    if (day && (!basis || day > basis)) basis = day;
  }
  return { total: rows.length, passed, unavailable, basis };
}

// Match the table's one-decimal precision. A missing or stale return is never a flat one.
export function monthlyDistribution(rows, basis = screenPopulation(rows).basis) {
  const values = [];
  const counts = { up: 0, flat: 0, down: 0 };
  // Both windows end on the same close. The last month is included in the quarter.
  const groups = { rising: [], pullback: [], recovery: [], falling: [], flat: [] };
  for (const row of rows) {
    if (!basis || row.factorSessionDate !== basis) continue;
    const month = readRowNumber(row, 'ret1m', 'calculation');
    if (!Number.isFinite(month)) continue;
    values.push(month);
    const sign = directionOf(month, 1);
    counts[sign || 'flat']++;
    const quarter = readRowNumber(row, 'ret3m', 'calculation');
    if (!Number.isFinite(quarter)) continue;
    const longer = directionOf(quarter, 1);
    if (!longer || !sign) groups.flat.push(row);
    else if (longer === 'up') groups[sign === 'up' ? 'rising' : 'pullback'].push(row);
    else groups[sign === 'up' ? 'recovery' : 'falling'].push(row);
  }
  const paired = Object.values(groups).reduce((sum, group) => sum + group.length, 0);
  const month = values.length ? { basis, measured: values.length, middle: median(values), ...counts, paired } : null;
  return { month, groups };
}
