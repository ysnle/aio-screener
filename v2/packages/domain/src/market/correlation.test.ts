import { describe, expect, it } from 'vitest';
import type { ColumnarHistory, IsoDay } from '@aio/contracts';
import {
  computeCrossAssetCorrelations,
  computeLaggedRollingCorrelationSeries,
  computeRollingCorrelationSeries,
  CORRELATION_ASSETS,
} from './correlation';

describe('computeCrossAssetCorrelations', () => {
  it('computes accurate 60d vs 252d Pearson correlations and detects regime breaks', () => {
    const dates: IsoDay[] = [];
    const spx: number[] = [];
    const tlt: number[] = [];
    const dgs10: number[] = [];
    let cur = Date.parse('2025-11-03T12:00:00Z');
    let spxLevel = 5000;
    let tltLevel = 95;
    let rateLevel = 4.2;

    while (dates.length < 260) {
      const dt = new Date(cur);
      const dow = dt.getUTCDay();
      if (dow !== 0 && dow !== 6) {
        const i = dates.length;
        dates.push(dt.toISOString().slice(0, 10) as IsoDay);
        const wave = ((i % 7) - 3) * 0.004 + (i % 2 === 0 ? 0.003 : -0.002);
        spxLevel *= 1 + wave;
        const tltMove = i < 200 ? -wave * 0.8 : wave * 0.9;
        tltLevel *= 1 + tltMove;
        rateLevel -= tltMove * 1.2;

        spx.push(spxLevel);
        tlt.push(tltLevel);
        dgs10.push(rateLevel);
      }
      cur += 86_400_000;
    }

    const history: ColumnarHistory = {
      schemaVersion: 'v2.0',
      asOf: dates[dates.length - 1]!,
      dates,
      meta: {},
      series: { spx, tlt, dgs10 },
    };

    const res = computeCrossAssetCorrelations(
      history,
      dates[dates.length - 1]!,
      CORRELATION_ASSETS.filter((a) => ['spx', 'tlt', 'dgs10'].includes(a.id)),
    );

    const spxTlt = res.cells[0]![1]!;
    expect(spxTlt.r60).toBeGreaterThan(0.9);
    expect(spxTlt.r252).toBeLessThan(0);
    expect(spxTlt.delta).toBeGreaterThan(1.0);
    expect(spxTlt.isShift).toBe(true);
    expect(res.topShifts[0]?.rowId).toBe('spx');
    expect(res.topShifts[0]?.colId).toBe('tlt');
  });

  it('aligns identical [d_{k-1}, d_k] intervals across market holidays without 1d vs multi-day distortion', () => {
    const dates: IsoDay[] = [];
    const spx: (number | null)[] = [];
    const kospi: (number | null)[] = [];
    let cur = Date.parse('2026-06-01T12:00:00Z');
    let level = 1000;

    while (dates.length < 80) {
      const dt = new Date(cur);
      const dow = dt.getUTCDay();
      if (dow !== 0 && dow !== 6) {
        const i = dates.length;
        dates.push(dt.toISOString().slice(0, 10) as IsoDay);
        level *= 1 + ((i % 5) - 2) * 0.01;
        spx.push(level);
        // Simulate 10 Korean market holidays where KOSPI is null while SPX trades
        kospi.push(i % 7 === 3 ? null : level * 0.5);
      }
      cur += 86_400_000;
    }

    const history: ColumnarHistory = {
      schemaVersion: 'v2.0',
      asOf: dates[dates.length - 1]!,
      dates,
      meta: {},
      series: { spx, kospi },
    };

    const res = computeCrossAssetCorrelations(
      history,
      dates[dates.length - 1]!,
      CORRELATION_ASSETS.filter((a) => ['spx', 'kospi'].includes(a.id)),
    );
    // Exact same underlying series with holiday gaps MUST yield r = 1.00 under joint-interval alignment
    expect(res.cells[0]![1]!.r60).toBe(1);
  });

  it('holds back correlation as null when paired observations are below minimum threshold', () => {
    const history: ColumnarHistory = {
      schemaVersion: 'v2.0',
      asOf: '2026-12-30' as IsoDay,
      dates: ['2026-12-28', '2026-12-29', '2026-12-30'] as IsoDay[],
      meta: {},
      series: { spx: [100, 101, 102], tlt: [90, 91, 92] },
    };
    const res = computeCrossAssetCorrelations(
      history,
      '2026-12-30' as IsoDay,
      CORRELATION_ASSETS.slice(0, 2),
    );
    expect(res.cells[0]![1]!.r60).toBeNull();
    expect(res.cells[0]![1]!.r252).toBeNull();
  });

  it('computes 1-session lag US(T-1)->KR(T) overnight transmission and 60d rolling correlation trend series', () => {
    const dates: IsoDay[] = [];
    const spx: number[] = [];
    const tlt: number[] = [];
    const kospi: number[] = [];
    let cur = Date.parse('2025-11-03T12:00:00Z');
    let spxLevel = 5000;
    let tltLevel = 95;
    let kospiLevel = 2500;
    let prevSpxRet = 0;

    while (dates.length < 180) {
      const dt = new Date(cur);
      const dow = dt.getUTCDay();
      if (dow !== 0 && dow !== 6) {
        const i = dates.length;
        dates.push(dt.toISOString().slice(0, 10) as IsoDay);
        const spxRet = ((i % 7) - 3) * 0.005 + (i % 3 === 0 ? 0.004 : -0.002);
        // KOSPI opens next morning mirroring prior US session return exactly
        kospiLevel *= 1 + prevSpxRet;
        spxLevel *= 1 + spxRet;
        // TLT shifts from -spxRet in first 100 days to +spxRet in last 80 days
        const tltRet = i < 100 ? -spxRet : spxRet;
        tltLevel *= 1 + tltRet;

        spx.push(spxLevel);
        tlt.push(tltLevel);
        kospi.push(kospiLevel);
        prevSpxRet = spxRet;
      }
      cur += 86_400_000;
    }

    const history: ColumnarHistory = {
      schemaVersion: 'v2.0',
      asOf: dates[dates.length - 1]!,
      dates,
      meta: {},
      series: { spx, tlt, kospi },
    };

    const res = computeCrossAssetCorrelations(history, dates[dates.length - 1]!);
    const spxToKospi = res.usToKrTransmission.find((x) => x.id === 'spx-kospi');
    expect(spxToKospi).toBeDefined();
    expect(spxToKospi!.r60).toBe(1);
    expect(spxToKospi!.n60).toBe(60);

    const rolling = computeRollingCorrelationSeries(history, dates[dates.length - 1]!, 'spx', 'tlt', 60, 120);
    expect(rolling.length).toBeGreaterThan(80);
    expect(rolling[0]!.value).toBeLessThan(-0.8);
    expect(rolling[rolling.length - 1]!.value).toBeGreaterThan(0.8);
    expect(rolling.every((p) => p.value >= -1 && p.value <= 1)).toBe(true);

    const lagRolling = computeLaggedRollingCorrelationSeries(history, dates[dates.length - 1]!, 'spx', 'kospi', 60, 120);
    expect(lagRolling.length).toBeGreaterThan(80);
    expect(lagRolling[lagRolling.length - 1]!.value).toBe(1);
  });
});
