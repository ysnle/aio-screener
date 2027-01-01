import { it, expect } from 'vitest';
import { comparableQuarter } from './comparable-quarter';

it('joins only an unambiguous prior-year period even when Q2 is absent', () => {
  const rows = ['2025-06-30','2025-09-30','2025-12-31','2026-03-31','2026-09-30'].map(periodEnd=>({periodEnd}));
  const last = rows[4]!;
  expect(comparableQuarter(rows,last)).toBe(rows[1]);
  expect(comparableQuarter(rows.slice(2),last)).toBeUndefined();
  expect(comparableQuarter([...rows,{periodEnd:'2025-10-05'}],last)).toBeUndefined();
  expect(comparableQuarter([rows[1]!],{periodEnd:'2026-10-06'})).toBe(rows[1]);
});
