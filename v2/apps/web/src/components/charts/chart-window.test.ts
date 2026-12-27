import { describe, expect, it } from 'vitest';
import type { IsoDay } from '@aio/contracts';
import { visibleBarCount } from './chart-workbench-types';

describe('chart window', () => {
  it('shows three months for 3M and clamps month ends', () => {
    const bars = ['2024-02-29', '2024-03-28', '2024-04-30', '2024-05-31'].map(time => ({ time: time as IsoDay }));
    expect(visibleBarCount(bars, '3M')).toBe(3);
    expect(visibleBarCount(bars, 'MAX')).toBe(4);
    expect(visibleBarCount([], '5Y')).toBe(0);
  });
});
