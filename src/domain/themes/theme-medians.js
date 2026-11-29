import { finiteNumber, median as medianOf } from '../shared/number.js';

/** Median of the finite values; null below `minCount` (default 1) values. */
export function median(values, { minCount = 1 } = {}) {
  const list = (Array.isArray(values) ? values : []).map(finiteNumber).filter((value) => value != null);
  return list.length < minCount ? null : medianOf(list);
}

/**
 * The members' median of each field, read through `read(row, field)` (the screener row reader by default).
 * @returns {Record<string, number|null>}
 */
export function themeMedians(members, fields, { read = (row, field) => row?.[field], minCount = 1 } = {}) {
  const rows = Array.isArray(members) ? members : [];
  return Object.fromEntries(fields.map((field) => [field, median(rows.map((row) => read(row, field)), { minCount })]));
}
