import { describe, expect, it } from 'vitest';
import { asIsoDay, type OhlcvBar } from '@aio/contracts';
import {
  aggregateOhlcvBars,
  analyzeRsiWithDivergences,
  buildStructureDiagnosis,
  checkTrendlinesCrossed,
  computeAdx,
  computeBollingerBands,
  computeChannel,
  computeIchimokuCloud,
  computeMacd,
  computeObv,
  computePerformanceRiskMatrix,
  computeVolatilitySqueeze,
  computeVolumeProfile,
  detectAscendingTrendline,
  detectDescendingTrendline,
  detectVolumeSpikes,
  selectAutoChannel,
} from './chart-tools';

function buildWeekdayBars(count: number, fn: (i: number) => { close: number; spread?: number; volume?: number }): OhlcvBar[] {
  const out: OhlcvBar[] = [];
  const dt = new Date(Date.UTC(2024, 0, 2));
  let i = 0;
  while (out.length < count) {
    const dow = dt.getUTCDay();
    if (dow !== 0 && dow !== 6) {
      const { close, spread = Math.max(1, close * 0.02), volume = 1_000_000 } = fn(i);
      const iso = asIsoDay(dt.toISOString().slice(0, 10))!;
      out.push({
        time: iso,
        open: Math.round((close - spread * 0.15) * 100) / 100,
        high: Math.round((close + spread * 0.6) * 100) / 100,
        low: Math.max(0.1, Math.round((close - spread * 0.6) * 100) / 100),
        close: Math.round(close * 100) / 100,
        volume,
      });
      i += 1;
    }
    dt.setUTCDate(dt.getUTCDate() + 1);
  }
  return out;
}

describe('chart technical analysis tools', () => {
  it('never labels a partial or undersized window as the selected channel', () => {
    const bars = buildWeekdayBars(90, (i) => ({ close: 20 + i, volume: 1200 }));
    expect(computeChannel(bars, 126, '6개월')).toBeNull();
    expect(computeChannel(bars, 12, '1년')).toBeNull();
    expect(selectAutoChannel(bars, '1D')?.lookbackBars).toBe(63);
  });
  it('refits a fast decline in log prices instead of drawing a fictitious zero boundary', () => {
    const bars = buildWeekdayBars(126, () => ({ close: 10, volume: 1000 })).map((bar,i) => {
      const close = 10 * 0.96 ** i;
      return { ...bar, open: close, close, high: close * 1.08, low: close * 0.9 };
    });
    for (const sample of [bars, bars.map((b, i) => ({ ...bars[125-i]!, time: b.time }))]) {
      const c = computeChannel(sample, 126, '6개월')!;
      expect(c.logarithmic).toBe(true);
      expect(c.summary).toContain('로그');
      expect(c.lowerEnd).toBeCloseTo(sample.at(-1)!.low, 7);
      expect(c.distanceToLowerPct).toBeCloseTo(-10);
      for (const i of [0, 30, 62, 90, 125]) {
        expect(c.upperStart * (c.upperEnd / c.upperStart) ** (i / 125)).toBeCloseTo(sample[i]!.high, 7);
      }
    }
    expect(computeChannel([{ ...bars[0]!, low: 0 }, ...bars.slice(1)],126,'6개월')).toBeNull();
  });

  it('aggregates daily bars accurately into weekly and monthly OHLCV bars', () => {
    const bars = buildWeekdayBars(45, (i) => ({ close: 100 + i, volume: 1000 }));
    const weekly = aggregateOhlcvBars(bars, '1W');
    const monthly = aggregateOhlcvBars(bars, '1M');
    expect(weekly.length).toBeGreaterThanOrEqual(8);
    expect(weekly.length).toBeLessThanOrEqual(11);
    expect(monthly.length).toBeGreaterThanOrEqual(2);
    expect(weekly[0]!.open).toBe(bars[0]!.open);
    expect(weekly.at(-1)!.close).toBe(bars.at(-1)!.close);
    expect(weekly.reduce((s, b) => s + b.volume, 0)).toBe(bars.reduce((s, b) => s + b.volume, 0));
    expect(monthly.reduce((s, b) => s + b.volume, 0)).toBe(bars.reduce((s, b) => s + b.volume, 0));
  });

  it('computes regression channel bounds, R^2 fit, and auto-channel selection', () => {
    const trendBars = buildWeekdayBars(260, (i) => ({
      close: 100 + i * 0.5 + Math.sin(i / 6) * 4,
      volume: 1_500_000,
    }));
    const ch6m = computeChannel(trendBars, 126, '6개월');
    expect(ch6m).not.toBeNull();
    expect(ch6m!.direction).toBe('up');
    expect(ch6m!.rSquared).toBeGreaterThan(0.8);
    expect(ch6m!.upperEnd).toBeGreaterThan(ch6m!.lowerEnd);
    expect(ch6m!.fitWarning).toBeNull();

    const auto = selectAutoChannel(trendBars, '1D');
    expect(auto).not.toBeNull();
    expect(auto!.direction).toBe('up');
  });

  it('detects ascending support, descending resistance breakout, and crossed lines', () => {
    // Rising lows across 120 bars
    const rising = buildWeekdayBars(120, (i) => ({
      close: 100 + i * 0.4 + Math.abs(Math.sin(i / 7)) * 8,
    }));
    const asc = detectAscendingTrendline(rising);
    expect(asc).not.toBeNull();
    expect(asc!.kind).toBe('ascending');
    expect(asc!.endPrice).toBeGreaterThan(asc!.startPrice);

    // Falling highs then clean breakout in final 10 bars
    const fallingBreakout = buildWeekdayBars(120, (i) => {
      if (i < 105) {
        return { close: 200 - i * 0.6 + Math.sin(i / 5) * 6 };
      }
      return { close: 138 + (i - 104) * 4 };
    });
    const desc = detectDescendingTrendline(fallingBreakout);
    expect(desc).not.toBeNull();
    expect(desc!.kind).toBe('descending');
    expect(desc!.broken).toBe(true);
    expect(desc!.breakoutDate).not.toBeNull();
    expect(checkTrendlinesCrossed(asc, desc)).toBeTypeOf('boolean');
  });

  it('computes RSI series, volume spikes, Bollinger bands, MACD, Ichimoku cloud, and Volume Profile', () => {
    const bars = buildWeekdayBars(180, (i) => ({
      close: 120 + i * 0.25 + Math.sin(i / 8) * 10,
      volume: i === 165 ? 5_200_000 : 1_000_000,
    }));

    const rsi = analyzeRsiWithDivergences(bars, 14);
    expect(rsi.latest).not.toBeNull();
    expect(rsi.latest!).toBeGreaterThan(0);
    expect(rsi.latest!).toBeLessThan(100);

    const spikes = detectVolumeSpikes(bars, 20);
    expect(spikes.peak).not.toBeNull();
    expect(spikes.peak!.isQuarterMax).toBe(true);
    expect(spikes.peak!.pctAboveAvg).toBeGreaterThan(200);

    const bb = computeBollingerBands(bars, 20, 2);
    expect(bb.latest).not.toBeNull();
    expect(bb.latest!.upper).toBeGreaterThan(bb.latest!.lower);

    const macd = computeMacd(bars);
    expect(macd.latest).not.toBeNull();
    expect(macd.points.length).toBeGreaterThan(100);

    const ichi = computeIchimokuCloud(bars);
    expect(ichi.latest).not.toBeNull();
    expect(['구름 위', '구름 안', '구름 아래']).toContain(ichi.latest!.position);

    const vp = computeVolumeProfile(bars, 20);
    expect(vp).not.toBeNull();
    expect(vp!.bins).toHaveLength(20);
    expect(vp!.valueAreaHigh).toBeGreaterThanOrEqual(vp!.pocPrice);
    expect(vp!.valueAreaLow).toBeLessThanOrEqual(vp!.pocPrice);
  });

  it('produces factual 3-line structure diagnosis without trade orders', () => {
    const bars = buildWeekdayBars(90, (i) => ({
      close: i === 89 ? 160 : 100 + i * 0.5,
      volume: i === 89 ? 500_000 : 1_000_000,
    }));
    const diag = buildStructureDiagnosis(bars);
    expect(diag.length).toBeGreaterThanOrEqual(3);
    const breakout = diag.find((d) => d.id === 'breakout-volume');
    expect(breakout?.status).toBe('warn');
    expect(diag.every((d) => !/매수|매도|손절가|목표가/.test(d.detail))).toBe(true);
  });

  it('computes ADX trend strength, BB/KC volatility squeeze, OBV flow, and risk/monthly return matrix', () => {
    const trending = buildWeekdayBars(260, (i) => ({
      close: i > 120 && i < 150 ? 180 - (i - 120) * 1.2 : 100 + i * 0.55,
      spread: 2.2,
      volume: 1_200_000,
    }));
    const adx = computeAdx(trending, 14);
    expect(adx).not.toBeNull();
    expect(adx!.adx).toBeGreaterThan(20);
    expect(adx!.plusDi).toBeGreaterThan(adx!.minusDi);
    expect(adx!.directionLabel).toBe('상승 우세');

    // Tight flat prices with wide prior ATR -> triggers squeeze
    const tight = buildWeekdayBars(60, (i) => ({
      close: i < 30 ? 100 + Math.sin(i) * 8 : 100 + Math.sin(i) * 0.15,
      spread: i < 30 ? 6 : 2.5,
      volume: 1_000_000,
    }));
    const sq = computeVolatilitySqueeze(tight, 20);
    expect(sq).not.toBeNull();
    expect(sq!.isSqueezing).toBe(true);
    expect(sq!.streakBars).toBeGreaterThanOrEqual(1);

    const obv = computeObv(trending, 20);
    expect(obv).not.toBeNull();
    expect(obv!.trend).toBe('inflow');

    const matrix = computePerformanceRiskMatrix(trending, '1D');
    expect(matrix).not.toBeNull();
    expect(matrix!.mddPct).toBeLessThan(0);
    expect(matrix!.mddRecoveryBars).not.toBeNull();
    expect(matrix!.years.length).toBeGreaterThanOrEqual(1);
    expect(matrix!.var95DailyPct).not.toBeNull();
    expect(matrix!.sharpe).not.toBeNull();
  });
});

it('compares adjacent completed months from the same daily history across views', () => {
  const bars = buildWeekdayBars(180, i => ({close:100+i}));
  const short = computePerformanceRiskMatrix(bars.slice(-40), '1D', bars)!;
  const weekly = computePerformanceRiskMatrix(aggregateOhlcvBars(bars, '1W'), '1W', bars)!;
  expect(short.years).toEqual(weekly.years);
  expect(short.years[0]?.annualPct).toBeNull();
  expect(short.years[0]?.months[0]).toBeNull();
  expect(short.totalMonths).toBeGreaterThan(0);
  expect(short.totalMonths).toBe(short.years[0]?.months.filter(m => m !== null).length);
});

it('does not infer price resistance or repeat the 20-bar mean from close-only bars', () => {
  const rows = buildWeekdayBars(20, i => ({close:100+i,volume:0}));
  const diag = buildStructureDiagnosis(rows);
  expect(diag.some(d=>d.id==='cost-anchor')).toBe(false);
  expect(diag.map(d=>d.detail).join(' ')).not.toContain('매물대');
});

it('reports zero volatility on flat closes and holds a window with a broken price', () => {
  const flat = buildWeekdayBars(41, () => ({close:100}));
  const matrix = computePerformanceRiskMatrix(flat);
  expect(matrix?.annVolPct).toBe(0);
  expect(matrix?.sharpe).toBeNull();
  expect(computePerformanceRiskMatrix(flat.map((b,i)=>i===10?{...b,close:0}:b))).toBeNull();
});

it('uses nearest rank for the signed daily lower fifth percentile', () => {
  const bars = buildWeekdayBars(41,i=>({close:i===0?100:i===1?90:85.5}));
  expect(computePerformanceRiskMatrix(bars)?.var95DailyPct).toBe(-5);
});
