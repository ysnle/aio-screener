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
  const history = makeHistory(285);

  it('only plots SOX when each point has a complete 252-session window', () => {
    const axis = axisStub('leadership', 'pp');
    expect(extractRegimeAxisSeries(makeHistory(251), axis)).toBeNull();
    const series = extractRegimeAxisSeries(history, axis)!;
    expect(series.points).toHaveLength(34);
    expect(series.points[0]).toEqual({ date: history.dates[251], value: -0.3 });
    expect(extractRegimeAxisSeries(makeHistory(378), axis)?.points).toHaveLength(126);
  });

  it('extracts valid historical series with canonical thresholds and fixed series units for all 6 axes', () => {
    const cases: Array<[AxisAssessment['axis'], AxisAssessment['unit'], AxisAssessment['unit']]> = [
      ['trend', 'pct', 'pct'],
      ['breadth', 'pct', 'pct'],
      ['volatility', 'ratio', 'index'],
      ['credit', 'bp', 'bp'],
      ['rates', 'pct', 'bp'],
      ['leadership', 'pp', 'pct'],
    ];
    for (const [axis, axisUnit, expectedSeriesUnit] of cases) {
      const spec = extractRegimeAxisSeries(history, axisStub(axis, axisUnit));
      expect(spec, `missing series for ${axis}`).not.toBeNull();
      expect(spec!.unit).toBe(expectedSeriesUnit);
      expect(spec!.points.length).toBeGreaterThan(10);
      expect(spec!.referenceLines.length).toBeGreaterThan(0);
    }
    const creditSpec = extractRegimeAxisSeries(history, axisStub('credit', 'bp'))!;
    expect(creditSpec.referenceLines.map((r) => r.value)).toEqual([350, 450]);
  });
});
