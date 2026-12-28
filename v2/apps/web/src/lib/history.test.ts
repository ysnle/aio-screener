import { describe, expect, it } from 'vitest';
import { asIsoDay, SNAPSHOT_SCHEMA_VERSION, type ColumnarHistory, type IsoDay } from '@aio/contracts';
import { computeSemiLeadershipCheck, computeSpx50Streak, seriesPercentile1Y } from './history';

function buildHistory(
  count: number,
  spxFn: (i: number) => number,
  vixFn: (i: number) => number,
  extra?: Readonly<Record<string, (i: number) => number>>,
): ColumnarHistory {
  const dates: IsoDay[] = [];
  const spx: Array<number | null> = [];
  const vix: Array<number | null> = [];
  const extraSeries: Record<string, Array<number | null>> = {};
  if (extra) {
    for (const key of Object.keys(extra)) extraSeries[key] = [];
  }
  const dt = new Date(Date.UTC(2025, 0, 2));
  let i = 0;
  while (dates.length < count) {
    const dow = dt.getUTCDay();
    if (dow !== 0 && dow !== 6) {
      dates.push(asIsoDay(dt.toISOString().slice(0, 10))!);
      spx.push(spxFn(i));
      vix.push(vixFn(i));
      if (extra) {
        for (const [k, fn] of Object.entries(extra)) {
          extraSeries[k]!.push(fn(i));
        }
      }
      i += 1;
    }
    dt.setUTCDate(dt.getUTCDate() + 1);
  }
  return {
    schemaVersion: SNAPSHOT_SCHEMA_VERSION,
    asOf: dates[dates.length - 1]!,
    dates,
    series: { spx, vix, ...extraSeries },
    meta: {},
  };
}

describe('history percentile and SPX 50-day streak helpers', () => {
  it('returns null when fewer than 60 trading observations exist', () => {
    const shortHist = buildHistory(30, (i) => 5000 + i, () => 15);
    expect(seriesPercentile1Y(shortHist, 'vix')).toBeNull();
  });

  it('computes accurate 1-year empirical percentile over trailing sessions', () => {
    // Monotonically increasing VIX: latest value is highest -> 100%
    const rising = buildHistory(120, () => 5000, (i) => 10 + i * 0.2);
    expect(seriesPercentile1Y(rising, 'vix')).toBe(100);

    // Monotonically decreasing VIX: latest value is lowest -> 1/120 = 0.8%
    const falling = buildHistory(120, () => 5000, (i) => 40 - i * 0.2);
    expect(seriesPercentile1Y(falling, 'vix')).toBeCloseTo(0.8, 1);
  });

  it('counts consecutive trading sessions SPX stayed above or below its 50-day SMA', () => {
    // Declining sessions keep price below 50-day SMA, then final 5 sessions rally above it -> above50 = true, days = 5
    const hist = buildHistory(65, (i) => (i >= 60 ? 5300 : 5200 - i * 4), () => 15);
    const streak = computeSpx50Streak(hist);
    expect(streak).not.toBeNull();
    expect(streak!.above50).toBe(true);
    expect(streak!.days).toBe(5);
  });

  it('detects semiconductor vs Nasdaq leadership divergence and semi-leading states', () => {
    // NDX rises steadily above 50D MA while SOX rolls over below 50D MA
    const divHist = buildHistory(
      65,
      (i) => 5000 + i * 5,
      () => 16,
      {
        ndx: (i) => 20000 + i * 35,
        sox: (i) => (i < 45 ? 5000 + i * 10 : 5450 - (i - 45) * 28),
      },
    );
    const div = computeSemiLeadershipCheck(divHist);
    expect(div).not.toBeNull();
    expect(div!.state).toBe('semi_lagging_divergence');
    expect(div!.ndxAbove50).toBe(true);
    expect(div!.soxAbove50).toBe(false);
    expect(div!.spread20dPp).not.toBeNull();
    expect(div!.spread20dPp!).toBeLessThan(-4);

    // SOX outperforms NDX above both 20D and 50D MAs
    const leadHist = buildHistory(
      65,
      (i) => 5000 + i * 5,
      () => 14,
      {
        ndx: (i) => 20000 + i * 15,
        sox: (i) => 5000 + i * 25,
      },
    );
    const lead = computeSemiLeadershipCheck(leadHist);
    expect(lead).not.toBeNull();
    expect(lead!.state).toBe('semi_leading');
    expect(lead!.soxAbove20).toBe(true);
    expect(lead!.soxAbove50).toBe(true);
  });
});

it('requires matching sessions and 50 observations for index comparisons', () => {
  const make = (n: number) => buildHistory(n, i => 5000 + i, () => 14, { sox: i => 200 + i, ndx: i => 500 + i });
  const h = make(65);
  const gap = (i: number) => ({ ...h, series: { ...h.series, sox: h.series.sox!.map((x, j) => j === i ? null : x) } });
  expect(computeSemiLeadershipCheck(gap(64), h.asOf)).toBeNull();
  expect(computeSemiLeadershipCheck(gap(58), h.asOf)).toBeNull();
  expect(computeSemiLeadershipCheck(make(30))).toBeNull();
  expect(computeSemiLeadershipCheck({ ...h, series: { sox: h.series.sox!, nasdaq: h.series.ndx! } })).toBeNull();
  expect(computeSpx50Streak(h, asIsoDay('2026-12-24')!)).toBeNull();
});

it('respects the exact 1.5pp leadership threshold and bounds truncated streaks', () => {
  const make = (close: number) => buildHistory(50, () => 100, () => 14, {
    sox: i => i === 49 ? close : 100, ndx: () => 100,
  });
  expect(computeSemiLeadershipCheck(make(101.5))?.state).toBe('semi_leading');
  expect(computeSemiLeadershipCheck(make(101.49))?.state).not.toBe('semi_leading');
  expect(computeSpx50Streak(make(101.5))).toMatchObject({ days: 1, lowerBound: true });
});
