import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ColorType,
  createChart,
  CrosshairMode,
  LineStyle,
  PriceScaleMode,
  type IChartApi,
  type ISeriesApi,
  type Time,
} from 'lightweight-charts';
import type { OhlcvBar } from '@aio/contracts';
import { smaSeries } from '@aio/domain';
import { useVaultStore } from '@/store/vault';
import { formatNumber } from '@/lib/format';

export interface PriceLevelLine {
  readonly price: number;
  readonly label: string;
  readonly kind: 'support' | 'resistance' | 'pivot';
}

interface CandleChartProps {
  readonly bars: readonly OhlcvBar[];
  readonly height?: number;
  readonly priceLevels?: readonly PriceLevelLine[];
  readonly showMaControls?: boolean;
  readonly decimals?: number;
  /** Optional external reference MA50/MA200 levels (used when bar history < 50/200 sessions). */
  readonly ma50Ref?: number | null;
  readonly ma200Ref?: number | null;
}

function readCssVar(name: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback;
  const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return val || fallback;
}

function formatTickDate(time: Time): string {
  if (typeof time === 'string') {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(time);
    return m ? `${m[2]}/${m[3]}` : time;
  }
  if (typeof time === 'object' && time !== null && 'month' in time && 'day' in time) {
    const mm = String(time.month).padStart(2, '0');
    const dd = String(time.day).padStart(2, '0');
    return `${mm}/${dd}`;
  }
  return '';
}

const EMPTY_PRICE_LEVELS: readonly PriceLevelLine[] = [];

export function CandleChart({
  bars,
  height = 420,
  priceLevels = EMPTY_PRICE_LEVELS,
  showMaControls = true,
  decimals = 2,
  ma50Ref = null,
  ma200Ref = null,
}: CandleChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const theme = useVaultStore((s) => s.theme);
  const dirPalette = useVaultStore((s) => s.dirPalette);

  const [showMa20, setShowMa20] = useState(true);
  const [showMa50, setShowMa50] = useState(true);
  const [showMa200, setShowMa200] = useState(true);
  const [showLevels, setShowLevels] = useState(true);
  const [rangeKey, setRangeKey] = useState<'all' | '20' | '10'>('all');

  const sortedBars = useMemo(() => {
    const map = new Map<string, OhlcvBar>();
    for (const bar of bars) {
      map.set(bar.time, bar);
    }
    return Array.from(map.values()).sort((a, b) => a.time.localeCompare(b.time));
  }, [bars]);

  const hasMeaningfulVolume = useMemo(() => {
    const validVols = sortedBars
      .map((b) => b.volume)
      .filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0);
    return new Set(validVols).size > 1;
  }, [sortedBars]);

  const maData = useMemo(() => {
    const closes = sortedBars.map((b) => b.close);
    const s20 = smaSeries(closes, 20);
    const s50 = smaSeries(closes, 50);
    const s200 = smaSeries(closes, 200);
    const lastVal = (arr: readonly (number | null)[]) => {
      for (let i = arr.length - 1; i >= 0; i -= 1) {
        const v = arr[i];
        if (typeof v === 'number' && Number.isFinite(v)) return v;
      }
      return null;
    };
    return {
      s20,
      s50,
      s200,
      last20: lastVal(s20),
      last50: lastVal(s50) ?? ma50Ref,
      last200: lastVal(s200) ?? ma200Ref,
      hasSeries50: lastVal(s50) !== null,
      hasSeries200: lastVal(s200) !== null,
    };
  }, [ma200Ref, ma50Ref, sortedBars]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || sortedBars.length === 0) return;

    const bg = readCssVar('--bg-surface', '#ffffff');
    const text = readCssVar('--text-secondary', '#3f4c60');
    const grid = readCssVar('--chart-grid', '#e8edf3');
    const border = readCssVar('--border-subtle', '#e2e8f0');
    const up = readCssVar('--dir-up', '#c82b33');
    const down = readCssVar('--dir-down', '#1858c8');
    const volUp = readCssVar('--chart-volume-up', 'rgba(200,43,51,0.28)');
    const volDown = readCssVar('--chart-volume-down', 'rgba(24,88,200,0.28)');
    const ma20Color = readCssVar('--chart-ma20', '#132a4f');
    const ma50Color = readCssVar('--chart-ma50', '#c2610c');
    const ma200Color = readCssVar('--chart-ma200', '#6d28d9');
    const supportColor = readCssVar('--status-good', '#0f6e3a');
    const resistanceColor = readCssVar('--status-bad', '#b42318');
    const pivotColor = readCssVar('--status-warn', '#a65304');

    const chart = createChart(el, {
      width: el.clientWidth || 640,
      height,
      layout: {
        background: { type: ColorType.Solid, color: bg },
        textColor: text,
        fontFamily: 'Pretendard Variable, Pretendard, system-ui, sans-serif',
        fontSize: 11.5,
      },
      grid: {
        vertLines: { color: grid },
        horzLines: { color: grid },
      },
      crosshair: { mode: CrosshairMode.Normal },
      rightPriceScale: {
        borderColor: border,
        scaleMargins: { top: 0.1, bottom: hasMeaningfulVolume ? 0.24 : 0.14 },
      },
      timeScale: {
        borderColor: border,
        timeVisible: false,
        tickMarkFormatter: (time: Time) => formatTickDate(time),
      },
      localization: {
        timeFormatter: (time: Time) => formatTickDate(time),
      },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true },
      handleScale: { pinch: true, mouseWheel: true },
    });
    chartRef.current = chart;

    const candleSeries = chart.addCandlestickSeries({
      upColor: up,
      downColor: down,
      borderVisible: false,
      wickUpColor: up,
      wickDownColor: down,
      priceFormat: { type: 'price', precision: decimals, minMove: Math.pow(10, -decimals) },
    });
    candleSeries.setData(
      sortedBars.map((b) => ({
        time: b.time as Time,
        open: b.open,
        high: b.high,
        low: b.low,
        close: b.close,
      })),
    );

    if (hasMeaningfulVolume) {
      const volumeSeries = chart.addHistogramSeries({
        priceFormat: { type: 'volume' },
        priceScaleId: '',
        lastValueVisible: false,
        priceLineVisible: false,
      });
      volumeSeries.priceScale().applyOptions({
        scaleMargins: { top: 0.8, bottom: 0 },
      });
      volumeSeries.setData(
        sortedBars
          .filter((b) => Number.isFinite(b.volume) && b.volume >= 0)
          .map((b) => ({
            time: b.time as Time,
            value: b.volume,
            color: b.close >= b.open ? volUp : volDown,
          })),
      );
    }

    const addMa = (values: readonly (number | null)[], color: string): ISeriesApi<'Line'> => {
      const series = chart.addLineSeries({
        color,
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      const points = sortedBars.flatMap((bar, i) => {
        const v = values[i];
        return typeof v === 'number' && Number.isFinite(v) ? [{ time: bar.time as Time, value: v }] : [];
      });
      series.setData(points);
      return series;
    };

    if (showMa20) addMa(maData.s20, ma20Color);
    if (showMa50) {
      if (maData.hasSeries50) {
        addMa(maData.s50, ma50Color);
      } else if (maData.last50 !== null && Number.isFinite(maData.last50)) {
        candleSeries.createPriceLine({
          price: maData.last50,
          color: ma50Color,
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: 'MA50',
        });
      }
    }
    if (showMa200) {
      if (maData.hasSeries200) {
        addMa(maData.s200, ma200Color);
      } else if (maData.last200 !== null && Number.isFinite(maData.last200)) {
        candleSeries.createPriceLine({
          price: maData.last200,
          color: ma200Color,
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: 'MA200',
        });
      }
    }

    if (showLevels) {
      for (const lvl of priceLevels) {
        candleSeries.createPriceLine({
          price: lvl.price,
          color: lvl.kind === 'support' ? supportColor : lvl.kind === 'resistance' ? resistanceColor : pivotColor,
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: true,
          title: lvl.label,
        });
      }
    }

    if (rangeKey === 'all' || sortedBars.length <= Number(rangeKey)) {
      chart.timeScale().fitContent();
    } else {
      const n = Number(rangeKey);
      chart.timeScale().setVisibleLogicalRange({
        from: Math.max(0, sortedBars.length - n - 0.5),
        to: sortedBars.length - 0.5,
      });
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      if (!entry) return;
      const w = Math.floor(entry.contentRect.width);
      if (w > 0) {
        chart.applyOptions({ width: w });
      }
    });
    observer.observe(el);

    return () => {
      observer.disconnect();
      chart.remove();
      chartRef.current = null;
    };
  }, [
    decimals,
    dirPalette,
    hasMeaningfulVolume,
    height,
    maData,
    priceLevels,
    rangeKey,
    showLevels,
    showMa20,
    showMa200,
    showMa50,
    sortedBars,
    theme,
  ]);

  if (sortedBars.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[13px] text-[var(--text-secondary)]"
        style={{ height }}
      >
        가격 봉 데이터가 없습니다.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5">
      {showMaControls ? (
        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowMa20((v) => !v)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] border px-2 py-0.5 tabular ${
                showMa20
                  ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                  : 'border-transparent bg-[var(--bg-subtle)] text-[var(--text-muted)] line-through'
              }`}
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--chart-ma20)' }} aria-hidden="true" />
              <span>MA20 {formatNumber(maData.last20, decimals)}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowMa50((v) => !v)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] border px-2 py-0.5 tabular ${
                showMa50
                  ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                  : 'border-transparent bg-[var(--bg-subtle)] text-[var(--text-muted)] line-through'
              }`}
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--chart-ma50)' }} aria-hidden="true" />
              <span>MA50 {formatNumber(maData.last50, decimals)}</span>
            </button>
            <button
              type="button"
              onClick={() => setShowMa200((v) => !v)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] border px-2 py-0.5 tabular ${
                showMa200
                  ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                  : 'border-transparent bg-[var(--bg-subtle)] text-[var(--text-muted)] line-through'
              }`}
            >
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: 'var(--chart-ma200)' }} aria-hidden="true" />
              <span>MA200 {formatNumber(maData.last200, decimals)}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {priceLevels.length > 0 ? (
              <button
                type="button"
                onClick={() => setShowLevels((v) => !v)}
                className={`cursor-pointer rounded-[var(--radius-pill)] border px-2 py-0.5 text-[11.5px] ${
                  showLevels
                    ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
                    : 'border-transparent bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                }`}
              >
                지지·저항선 {showLevels ? '표시' : '숨김'}
              </button>
            ) : null}

            <div className="inline-flex overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5">
              {(
                [
                  ['10', '10일'],
                  ['20', '20일'],
                  ['all', '전체'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setRangeKey(k)}
                  className={`cursor-pointer rounded-[6px] border-0 px-2 py-0.5 text-[11px] font-medium ${
                    rangeKey === k
                      ? 'bg-[var(--bg-surface)] font-semibold text-[var(--text-primary)] shadow-xs'
                      : 'bg-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : null}
      <div
        ref={containerRef}
        className="w-full overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)]"
        style={{ height }}
      />
      {!hasMeaningfulVolume ? (
        <p className="m-0 text-[11px] text-[var(--text-muted)]">
          참고: 현재 제공된 일봉 거래량 변동이 없거나 비어 있어 거래량 막대를 자동으로 숨겼습니다.
        </p>
      ) : null}
    </div>
  );
}

interface PriceLineChartProps {
  readonly bars: readonly OhlcvBar[];
  readonly height?: number;
  readonly decimals?: number;
  readonly ma50Ref?: number | null;
  readonly ma200Ref?: number | null;
}

/** Lightweight close area chart with normalized MM/DD ticks and optional MA50/MA200 reference lines. */
export function PriceLineChart({
  bars,
  height = 220,
  decimals = 2,
  ma50Ref = null,
  ma200Ref = null,
}: PriceLineChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const theme = useVaultStore((s) => s.theme);
  const dirPalette = useVaultStore((s) => s.dirPalette);

  const sortedBars = useMemo(() => {
    const map = new Map<string, OhlcvBar>();
    for (const b of bars) map.set(b.time, b);
    return Array.from(map.values()).sort((a, b) => a.time.localeCompare(b.time));
  }, [bars]);

  const ma200 = useMemo(() => smaSeries(sortedBars.map((b) => b.close), 200), [sortedBars]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || sortedBars.length === 0) return;

    const bg = readCssVar('--bg-surface', '#ffffff');
    const text = readCssVar('--text-secondary', '#3f4c60');
    const grid = readCssVar('--chart-grid', '#e8edf3');
    const border = readCssVar('--border-subtle', '#e2e8f0');
    const accent = readCssVar('--accent', '#132a4f');
    const ma50Color = readCssVar('--chart-ma50', '#c2610c');
    const ma200Color = readCssVar('--chart-ma200', '#6d28d9');

    const chart = createChart(el, {
      width: el.clientWidth || 500,
      height,
      layout: {
        background: { type: ColorType.Solid, color: bg },
        textColor: text,
        fontFamily: 'Pretendard Variable, Pretendard, system-ui, sans-serif',
        fontSize: 11.5,
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: grid },
      },
      rightPriceScale: {
        borderColor: border,
        scaleMargins: { top: 0.12, bottom: 0.12 },
      },
      timeScale: {
        borderColor: border,
        timeVisible: false,
        tickMarkFormatter: (time: Time) => formatTickDate(time),
      },
      localization: {
        timeFormatter: (time: Time) => formatTickDate(time),
      },
    });

    const area = chart.addAreaSeries({
      lineColor: accent,
      topColor: theme === 'dark' ? 'rgba(59,130,246,0.22)' : 'rgba(19,42,79,0.14)',
      bottomColor: theme === 'dark' ? 'rgba(59,130,246,0.01)' : 'rgba(19,42,79,0.01)',
      lineWidth: 2,
      priceFormat: { type: 'price', precision: decimals, minMove: decimals === 0 ? 1 : 0.01 },
    });
    area.setData(sortedBars.map((b) => ({ time: b.time as Time, value: b.close })));

    const maPoints = sortedBars.flatMap((b, i) => {
      const v = ma200[i];
      return typeof v === 'number' && Number.isFinite(v) ? [{ time: b.time as Time, value: v }] : [];
    });
    if (maPoints.length > 0) {
      const line200 = chart.addLineSeries({
        color: ma200Color,
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        priceLineVisible: false,
        lastValueVisible: false,
      });
      line200.setData(maPoints);
    } else if (ma200Ref !== null && Number.isFinite(ma200Ref)) {
      area.createPriceLine({
        price: ma200Ref,
        color: ma200Color,
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: 'MA200',
      });
    }

    if (ma50Ref !== null && Number.isFinite(ma50Ref)) {
      area.createPriceLine({
        price: ma50Ref,
        color: ma50Color,
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: 'MA50',
      });
    }

    chart.timeScale().fitContent();
    const obs = new ResizeObserver((entries) => {
      const w = Math.floor(entries[0]?.contentRect.width ?? 0);
      if (w > 0) chart.applyOptions({ width: w });
    });
    obs.observe(el);

    return () => {
      obs.disconnect();
      chart.remove();
    };
  }, [decimals, dirPalette, height, ma200, ma200Ref, ma50Ref, sortedBars, theme]);

  if (sortedBars.length === 0) {
    return (
      <div
        className="flex items-center justify-center rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[12px] text-[var(--text-secondary)]"
        style={{ height }}
      >
        가격 시계열이 없습니다.
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-3 text-[11.5px] text-[var(--text-secondary)]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-0.5 w-3 rounded" style={{ backgroundColor: 'var(--accent)' }} aria-hidden="true" />
          종가
        </span>
        {ma50Ref !== null && Number.isFinite(ma50Ref) ? (
          <span className="inline-flex items-center gap-1.5 tabular">
            <span className="h-0 w-3 border-t border-dashed" style={{ borderColor: 'var(--chart-ma50)' }} aria-hidden="true" />
            MA50 {formatNumber(ma50Ref, decimals)}
          </span>
        ) : null}
        {ma200Ref !== null && Number.isFinite(ma200Ref) ? (
          <span className="inline-flex items-center gap-1.5 tabular">
            <span className="h-0 w-3 border-t border-dashed" style={{ borderColor: 'var(--chart-ma200)' }} aria-hidden="true" />
            MA200 {formatNumber(ma200Ref, decimals)}
          </span>
        ) : null}
      </div>
      <div
        ref={containerRef}
        className="w-full overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)]"
        style={{ height }}
      />
    </div>
  );
}

export interface LineSeriesPoint {
  readonly time: string;
  readonly value: number;
}

interface SeriesLineChartProps {
  readonly points: readonly LineSeriesPoint[];
  readonly height?: number;
  readonly decimals?: number;
  readonly ma20Points?: readonly LineSeriesPoint[];
  readonly ma50Points?: readonly LineSeriesPoint[];
  readonly ma200Points?: readonly LineSeriesPoint[];
  readonly supportPrice?: number | null;
  readonly resistancePrice?: number | null;
  readonly logScale?: boolean;
}

/** TradingView Lightweight Charts line/area chart for index close series with optional MA & swing overlays. */
export function SeriesLineChart({
  points,
  height = 180,
  decimals = 2,
  ma20Points,
  ma50Points,
  ma200Points,
  supportPrice = null,
  resistancePrice = null,
  logScale = false,
}: SeriesLineChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const theme = useVaultStore((s) => s.theme);
  const dirPalette = useVaultStore((s) => s.dirPalette);

  const sortedPoints = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of points) {
      if (Number.isFinite(p.value)) map.set(p.time, p.value);
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([time, value]) => ({ time, value }));
  }, [points]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || sortedPoints.length < 2) return;

    const bg = readCssVar('--bg-surface', '#ffffff');
    const text = readCssVar('--text-secondary', '#3f4c60');
    const grid = readCssVar('--chart-grid', '#e8edf3');
    const border = readCssVar('--border-subtle', '#e2e8f0');
    const first = sortedPoints[0]!.value;
    const last = sortedPoints[sortedPoints.length - 1]!.value;
    const lineColor =
      last > first
        ? readCssVar('--dir-up', '#c82b33')
        : last < first
          ? readCssVar('--dir-down', '#1858c8')
          : readCssVar('--accent', '#132a4f');

    const chart = createChart(el, {
      width: el.clientWidth || 420,
      height,
      layout: {
        background: { type: ColorType.Solid, color: bg },
        textColor: text,
        fontFamily: 'Pretendard Variable, Pretendard, system-ui, sans-serif',
        fontSize: 11,
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: grid },
      },
      rightPriceScale: {
        borderColor: border,
        mode: logScale ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal,
        scaleMargins: { top: 0.12, bottom: 0.12 },
      },
      timeScale: {
        borderColor: border,
        timeVisible: false,
        tickMarkFormatter: (time: Time) => formatTickDate(time),
      },
      localization: {
        timeFormatter: (time: Time) => formatTickDate(time),
      },
      handleScroll: { mouseWheel: false, pressedMouseMove: true, horzTouchDrag: true },
      handleScale: { pinch: true, mouseWheel: false },
    });

    const isUp = last > first;
    const isDown = last < first;
    const isUsPalette = dirPalette === 'us';
    const topFill =
      theme === 'dark'
        ? isUp
          ? isUsPalette
            ? 'rgba(52,211,153,0.16)'
            : 'rgba(248,113,113,0.16)'
          : isDown
            ? isUsPalette
              ? 'rgba(248,113,113,0.16)'
              : 'rgba(96,165,250,0.18)'
            : 'rgba(59,130,246,0.18)'
        : isUp
          ? isUsPalette
            ? 'rgba(15,122,74,0.14)'
            : 'rgba(200,43,51,0.14)'
          : isDown
            ? isUsPalette
              ? 'rgba(200,43,51,0.14)'
              : 'rgba(24,88,200,0.14)'
            : 'rgba(19,42,79,0.12)';

    const area = chart.addAreaSeries({
      lineColor,
      topColor: topFill,
      bottomColor: 'rgba(0,0,0,0)',
      lineWidth: 2,
      priceFormat: { type: 'price', precision: decimals, minMove: Math.pow(10, -decimals) },
    });
    area.setData(sortedPoints.map((p) => ({ time: p.time as Time, value: p.value })));

    const addOverlay = (pts: readonly LineSeriesPoint[] | undefined, color: string) => {
      if (!pts || pts.length < 2) return;
      const byTime = new Map<string, number>();
      for (const p of pts) {
        if (typeof p.value === 'number' && Number.isFinite(p.value)) {
          byTime.set(p.time, p.value);
        }
      }
      const clean = Array.from(byTime.entries())
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([time, value]) => ({ time: time as Time, value }));
      if (clean.length < 2) return;
      const line = chart.addLineSeries({
        color,
        lineWidth: 1,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      line.setData(clean);
    };
    addOverlay(ma20Points, readCssVar('--chart-ma20', '#132a4f'));
    addOverlay(ma50Points, readCssVar('--chart-ma50', '#c2610c'));
    addOverlay(ma200Points, readCssVar('--chart-ma200', '#6d28d9'));

    const tooCloseToLast = (lvl: number) => last > 0 && Math.abs(lvl - last) / last < 0.015;
    if (supportPrice !== null && Number.isFinite(supportPrice)) {
      area.createPriceLine({
        price: supportPrice,
        color: readCssVar('--status-good', '#0f6e3a'),
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: !tooCloseToLast(supportPrice),
        title: '지지',
      });
    }
    if (resistancePrice !== null && Number.isFinite(resistancePrice)) {
      area.createPriceLine({
        price: resistancePrice,
        color: readCssVar('--status-bad', '#b42318'),
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: !tooCloseToLast(resistancePrice),
        title: '저항',
      });
    }

    chart.timeScale().fitContent();

    const obs = new ResizeObserver((entries) => {
      const w = Math.floor(entries[0]?.contentRect.width ?? 0);
      if (w > 0) chart.applyOptions({ width: w });
    });
    obs.observe(el);

    return () => {
      obs.disconnect();
      chart.remove();
    };
  }, [decimals, dirPalette, height, logScale, ma200Points, ma20Points, ma50Points, resistancePrice, sortedPoints, supportPrice, theme]);

  if (sortedPoints.length < 2) {
    return (
      <div
        className="flex items-center justify-center rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[12px] text-[var(--text-secondary)]"
        style={{ height }}
      >
        지수 시계열 데이터가 없습니다.
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="w-full overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)]"
      style={{ height }}
    />
  );
}
