import { describe, expect, it } from 'vitest';
import { computeDivergingScale, divergingBarGeometry } from './diverging-scale';

describe('computeDivergingScale', () => {
  it('reclaims empty space for all-negative series while keeping linear proportions', () => {
    const scale = computeDivergingScale([-0.46, -0.19, -0.12]);
    expect(scale.zeroPct).toBeCloseTo(94, 4);
    const biggest = divergingBarGeometry(-0.46, scale);
    const half = divergingBarGeometry(-0.23, scale);
    expect(biggest.leftPct).toBeCloseTo(0, 4);
    expect(biggest.widthPct).toBeCloseTo(94, 4);
    expect(half.widthPct).toBeCloseTo(47, 4);
  });

  it('reclaims empty space for all-positive series', () => {
    const scale = computeDivergingScale([2, 6, 10]);
    expect(scale.zeroPct).toBeCloseTo(6, 4);
    const top = divergingBarGeometry(10, scale);
    expect(top.leftPct).toBeCloseTo(6, 4);
    expect(top.widthPct).toBeCloseTo(94, 4);
  });

  it('uses one shared linear scale for mixed positive and negative series', () => {
    const scale = computeDivergingScale([-2, 6]);
    expect(scale.zeroPct).toBeCloseTo(25, 4);
    expect(divergingBarGeometry(-2, scale)).toEqual({ leftPct: 0, widthPct: 25 });
    expect(divergingBarGeometry(6, scale)).toEqual({ leftPct: 25, widthPct: 75 });
  });
});
