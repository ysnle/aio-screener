import { expect, it } from 'vitest';
import { IsoDaySchema } from '@aio/contracts';
import { atReadTime, gradeClose } from './freshness';

it('does not treat rebuilds, missing clocks, or a future close as fresh', () => {
  const date = IsoDaySchema.parse('2026-12-18');
  expect(gradeClose('US', null, date)).toBe('missing');
  expect(gradeClose('US', date, null)).toBe('reference');
  expect(gradeClose('US', date, IsoDaySchema.parse('2026-12-17'))).toBe('missing');
  expect(gradeClose('US', IsoDaySchema.parse('2020-01-10'), date)).toBe('delayed');
  expect(atReadTime('fresh', date, Date.parse('2026-12-19T12:00Z'))).toBe('fresh');
  expect(atReadTime('fresh', date, Date.parse('2026-12-21T20:59Z'))).toBe('fresh');
  expect(atReadTime('fresh', date, Date.parse('2026-12-21T21:00Z'))).toBe('delayed');
  expect(atReadTime('fresh', IsoDaySchema.parse('2026-12-24'), Date.parse('2026-12-25T21:30Z'))).toBe('fresh');
});
