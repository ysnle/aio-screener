import { describe, expect, it } from 'vitest';
import type { AxisAssessment, ColumnarHistory, IsoDay } from '@aio/contracts';
import { extractRegimeAxisSeries } from './RegimeAxisHistoryChart';

function makeHistory(count: number): ColumnarHistory {
  const dates: IsoDay[] = [];
  const spx: number[] = [];
  const breadth50: number[] = [];
  const vix: number[] = [];
  const hyOas: number[] = [];
  const dgs10: number[] = [];
  const sox: number[] = [];

  let cursor = new Date('2025-01-02T12:00:00Z');
  while (dates.length < count) {
    const dow = cursor.getUTCDay();
    if (dow !== 0 && dow !== 6) {
      const i = dates.length;
      dates.push(cursor.toISOString().slice(0, 10) as IsoDay);
      spx.push(5000 + i * 2);
      breadth50.push(45 + (i % 30));
      vix.push(15 + (i % 8));
      hyOas.push(320 + (i % 40));
      dgs10.push(4.2 + i * 0.002);
      sox.push(5000 - (i % 50) * 15);
    }
    cursor = new Date(cursor.getTime() + 86_400_000);
  }

  return {
    schemaVersion: 'v2.0',
    asOf: dates.at(-1)!,
    dates,
    series: { spx, breadth50, vix, hyOas, dgs10, sox },
    meta: {},
  };
}

function axisStub(axis: AxisAssessment['axis'], unit: AxisAssessment['unit']): AxisAssessment {
  return {
    axis,
    state: 'neutral',
    label: '중립',
    value: 50,
    unit,
    threshold: 50,
    distanceToFlip: null,
    decidedBy: 'test',
    asOf: '2026-01-01' as IsoDay,
  };
}

describe('extractRegimeAxisSeries', () => {
  const history = makeHistory(260);

  it('extracts valid historical series for all 6 regime axes', () => {
    const cases: Array<[AxisAssessment['axis'], AxisAssessment['unit']]> = [
      ['trend', 'pct'],
      ['breadth', 'pct'],
      ['volatility', 'index'],
      ['credit', 'bp'],
      ['rates', 'bp'],
      ['leadership', 'pct'],
    ];
    for (const [axis, unit] of cases) {
      const spec = extractRegimeAxisSeries(history, axisStub(axis, unit));
      expect(spec, `missing series for ${axis}`).not.toBeNull();
      expect(spec!.points.length).toBeGreaterThan(10);
      expect(spec!.referenceLines.length).toBeGreaterThan(0);
    }
  });
});
