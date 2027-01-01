import { useEffect, useMemo, useRef } from 'react';
import {
  ColorType,
  createChart,
  LineStyle,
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

export interface LineSeriesPoint {
  readonly time: string;
  readonly value: number;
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
