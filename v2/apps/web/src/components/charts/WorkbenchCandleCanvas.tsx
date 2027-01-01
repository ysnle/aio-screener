import { visibleBarCount } from './chart-workbench-types';
import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from 'react';
import {
  ColorType,
  createChart,
  CrosshairMode,
  LineStyle,
  PriceScaleMode,
  type IChartApi,
  type ISeriesApi,
  type LogicalRange,
  type SeriesMarker,
  type Time,
} from 'lightweight-charts';
import type { OhlcvBar } from '@aio/contracts';
import type {
  BollingerBandsResult,
  ChannelResult,
  IchimokuResult,
  MacdResult,
  RsiAnalysisResult,
  TrendlineResult,
  VolumeProfileResult,
  VolumeSpikeResult,
} from '@aio/domain';
import { useVaultStore } from '@/store/vault';
import type { PriceLevelLine } from './CandleChart';
import {
  MA_COLORS,
  type ChartHoverReadout,
  type ChartRangeKey,
  type MaPeriod,
} from './chart-workbench-types';

interface WorkbenchCandleCanvasProps {
  readonly bars: readonly OhlcvBar[];
  readonly decimals: number;
  readonly height?: number;
  readonly rangeKey: ChartRangeKey;
  readonly timeframe: '1D' | '1W' | '1M';
  readonly logScale: boolean;
  readonly activeMas: readonly MaPeriod[];
  readonly maSeriesMap: Readonly<Record<MaPeriod, readonly (number | null)[]>>;
  readonly channel: ChannelResult | null;
  readonly ascendingLine: TrendlineResult | null;
  readonly descendingLine: TrendlineResult | null;
  readonly priceLevels: readonly PriceLevelLine[];
  readonly showLevels: boolean;
  readonly bollinger: BollingerBandsResult | null;
  readonly ichimoku: IchimokuResult | null;
  readonly volumeProfile: VolumeProfileResult | null;
  readonly volumeSpikes: VolumeSpikeResult;
  readonly rsi: RsiAnalysisResult | null;
  readonly macd: MacdResult | null;
  readonly showRsi: boolean;
  readonly showMacd: boolean;
  readonly closeOnly?: boolean;
  readonly onHoverBar: (readout: ChartHoverReadout | null) => void;
  readonly screenshotRef?: MutableRefObject<(() => HTMLCanvasElement | null) | null>;
}

interface OverlayGeometry {
  readonly plotWidth: number;
  readonly width: number;
  readonly height: number;
  readonly cloudSegments: ReadonlyArray<{
    readonly points: string;
    readonly fill: string;
  }>;
  readonly vpBars: ReadonlyArray<{
    readonly y: number;
    readonly h: number;
    readonly w: number;
    readonly isPoc: boolean;
    readonly inValueArea: boolean;
  }>;
}

function readCssVar(name: string, fallback: string): string {
  if (typeof window === 'undefined') return fallback;
  const val = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return val || fallback;
}

function formatTickDate(time: Time, includeYear: boolean): string {
  if (typeof time === 'string') {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(time);
    if (!m || !m[1] || !m[2] || !m[3]) return time;
    return includeYear ? `${m[1].slice(2)}/${m[2]}/${m[3]}` : `${m[2]}/${m[3]}`;
  }
  if (typeof time === 'object' && time !== null && 'month' in time && 'day' in time) {
    const mm = String(time.month).padStart(2, '0');
    const dd = String(time.day).padStart(2, '0');
    if (includeYear && 'year' in time) return `${String(time.year).slice(2)}/${mm}/${dd}`;
    return `${mm}/${dd}`;
  }
  return '';
}


export function WorkbenchCandleCanvas({
  bars,
  decimals,
  height = 440,
  rangeKey,
  timeframe,
  logScale,
  activeMas,
  maSeriesMap,
  channel,
  ascendingLine,
  descendingLine,
  priceLevels,
  showLevels,
  bollinger,
  ichimoku,
  volumeProfile,
  volumeSpikes,
  rsi,
  macd,
  showRsi,
  showMacd,
  closeOnly = false,
  onHoverBar,
  screenshotRef,
}: WorkbenchCandleCanvasProps) {
  const mainRef = useRef<HTMLDivElement | null>(null);
  const rsiRef = useRef<HTMLDivElement | null>(null);
  const macdRef = useRef<HTMLDivElement | null>(null);
  const onHoverRef = useRef(onHoverBar);
  onHoverRef.current = onHoverBar;

  const theme = useVaultStore((s) => s.theme);
  const dirPalette = useVaultStore((s) => s.dirPalette);
  const [overlay, setOverlay] = useState<OverlayGeometry>({
    plotWidth: 0,
    width: 0,
    height,
    cloudSegments: [],
    vpBars: [],
  });

  const barIndexByTime = useMemo(() => {
    const map = new Map<string, number>();
    bars.forEach((b, i) => map.set(b.time, i));
    return map;
  }, [bars]);

  const hasMeaningfulVolume = useMemo(() => {
    const valid = bars.filter((b) => Number.isFinite(b.volume) && b.volume > 0);
    return new Set(valid.map((b) => b.volume)).size > 1;
  }, [bars]);

  const spikeSet = useMemo(() => {
    const set = new Set<string>();
    for (const s of volumeSpikes.spikes) set.add(s.time);
    return set;
  }, [volumeSpikes.spikes]);

  const computeOverlayGeometry = useCallback(
    (
      chart: IChartApi,
      primarySeries: ISeriesApi<'Candlestick'> | ISeriesApi<'Area'>,
      container: HTMLElement,
    ): OverlayGeometry => {
      const width = container.clientWidth || 640;
      const h = container.clientHeight || height;
      const cloudSegments: Array<{ points: string; fill: string }> = [];
      const vpBars: Array<{ y: number; h: number; w: number; isPoc: boolean; inValueArea: boolean }> = [];

      // 1. Ichimoku Cloud shaded polygons (양운 green / 음운 red)
      if (ichimoku && ichimoku.points.length >= 2) {
        const ts = chart.timeScale();
        const bullishFill = theme === 'dark' ? 'rgba(34,197,94,0.16)' : 'rgba(22,163,74,0.13)';
        const bearishFill = theme === 'dark' ? 'rgba(248,113,113,0.16)' : 'rgba(220,38,38,0.12)';
        for (let i = 1; i < ichimoku.points.length; i += 1) {
          const p0 = ichimoku.points[i - 1]!;
          const p1 = ichimoku.points[i]!;
          if (
            p0.senkouA === null ||
            p0.senkouB === null ||
            p1.senkouA === null ||
            p1.senkouB === null
          ) {
            continue;
          }
          const x0 = ts.timeToCoordinate(p0.time as Time);
          const x1 = ts.timeToCoordinate(p1.time as Time);
          if (x0 === null || x1 === null) continue;
          const yA0 = primarySeries.priceToCoordinate(p0.senkouA);
          const yB0 = primarySeries.priceToCoordinate(p0.senkouB);
          const yA1 = primarySeries.priceToCoordinate(p1.senkouA);
          const yB1 = primarySeries.priceToCoordinate(p1.senkouB);
          if (yA0 === null || yB0 === null || yA1 === null || yB1 === null) continue;
          const bullish = p0.senkouA + p1.senkouA >= p0.senkouB + p1.senkouB;
          cloudSegments.push({
            points: `${x0.toFixed(1)},${yA0.toFixed(1)} ${x1.toFixed(1)},${yA1.toFixed(1)} ${x1.toFixed(1)},${yB1.toFixed(1)} ${x0.toFixed(1)},${yB0.toFixed(1)}`,
            fill: bullish ? bullishFill : bearishFill,
          });
        }
      }

      // 2. Right-edge Volume Profile horizontal bars
      if (volumeProfile && volumeProfile.bins.length > 0) {
        const maxBarW = Math.min(118, Math.max(54, Math.floor(width * 0.16)));
        for (const bin of volumeProfile.bins) {
          const yTop = primarySeries.priceToCoordinate(bin.priceHigh);
          const yBot = primarySeries.priceToCoordinate(bin.priceLow);
          if (yTop === null || yBot === null) continue;
          const top = Math.min(yTop, yBot);
          const bh = Math.max(2, Math.abs(yBot - yTop) - 1);
          if (top + bh < 0 || top > h) continue;
          vpBars.push({
            y: top,
            h: bh,
            w: Math.max(2, Math.round(bin.ratioToMax * maxBarW)),
            isPoc: bin.isPoc,
            inValueArea: bin.inValueArea,
          });
        }
      }

      return { width, plotWidth: chart.timeScale().width(), height: h, cloudSegments, vpBars };
    },
    [height, ichimoku, theme, volumeProfile],
  );

  useEffect(() => {
    const mainEl = mainRef.current;
    if (!mainEl || bars.length === 0) return;

    const bg = readCssVar('--bg-surface', '#ffffff');
    const text = readCssVar('--text-secondary', '#3f4c60');
    const grid = readCssVar('--chart-grid', '#e8edf3');
    const border = readCssVar('--border-subtle', '#e2e8f0');
    const up = readCssVar('--dir-up', '#c82b33');
    const down = readCssVar('--dir-down', '#1858c8');
    const volUp = readCssVar('--chart-volume-up', 'rgba(200,43,51,0.28)');
    const volDown = readCssVar('--chart-volume-down', 'rgba(24,88,200,0.28)');
    const supportColor = readCssVar('--status-good', '#0f6e3a');
    const resistanceColor = readCssVar('--status-bad', '#b42318');
    const pivotColor = readCssVar('--status-warn', '#a65304');
    const accentColor = readCssVar('--accent', '#2563eb');
    const includeYear = bars.length > (timeframe === '1D' ? 250 : timeframe === '1W' ? 52 : 12);

    const commonOpts = {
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
      timeScale: {
        borderColor: border,
        timeVisible: false,
        rightOffset: 6,
        tickMarkFormatter: (time: Time) => formatTickDate(time, includeYear),
      },
      localization: {
        timeFormatter: (time: Time) => (typeof time === 'string' ? time : formatTickDate(time, true)),
      },
    };

    const mainChart = createChart(mainEl, {
      ...commonOpts,
      localization: { ...commonOpts.localization, priceFormatter: (price: number) =>
        price > 0 ? price.toLocaleString('en-US', { minimumFractionDigits: decimals, maximumFractionDigits: decimals }) : '' },
      width: mainEl.clientWidth || 640,
      height,
      rightPriceScale: { minimumWidth: 78,
        borderColor: border,
        mode: logScale ? PriceScaleMode.Logarithmic : PriceScaleMode.Normal,
        scaleMargins: { top: 0.08, bottom: hasMeaningfulVolume ? 0.22 : 0.1 },
      },
      handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true },
      handleScale: { pinch: true, mouseWheel: true },
    });
    if (screenshotRef) {
      screenshotRef.current = () => mainChart.takeScreenshot();
    }

    const candleSeries: ISeriesApi<'Candlestick'> | ISeriesApi<'Area'> = closeOnly
      ? mainChart.addAreaSeries({
          lineColor: accentColor,
          lineWidth: 2,
          topColor: theme === 'dark' ? 'rgba(59,130,246,0.22)' : 'rgba(37,99,235,0.16)',
          bottomColor: 'rgba(37,99,235,0.0)',
          priceFormat: { type: 'price', precision: decimals, minMove: Math.pow(10, -decimals) },
        })
      : mainChart.addCandlestickSeries({
          upColor: up,
          downColor: down,
          borderVisible: false,
          wickUpColor: up,
          wickDownColor: down,
          priceFormat: { type: 'price', precision: decimals, minMove: Math.pow(10, -decimals) },
        });
    if (closeOnly) {
      (candleSeries as ISeriesApi<'Area'>).setData(
        bars.map((b) => ({
          time: b.time as Time,
          value: b.close,
        })),
      );
    } else {
      (candleSeries as ISeriesApi<'Candlestick'>).setData(
        bars.map((b) => ({
          time: b.time as Time,
          open: b.open,
          high: b.high,
          low: b.low,
          close: b.close,
        })),
      );
    }

    // Markers on main candles: RSI divergences + descending breakout
    const candleMarkers: SeriesMarker<Time>[] = [];
    if (showRsi && rsi) {
      for (const div of rsi.divergences) {
        candleMarkers.push({
          time: div.time as Time,
          position: div.kind === 'bullish' ? 'belowBar' : 'aboveBar',
          color: div.kind === 'bullish' ? supportColor : resistanceColor,
          shape: div.kind === 'bullish' ? 'arrowUp' : 'arrowDown',
          text: div.kind === 'bullish' ? '상승 다이버전스' : '하락 다이버전스',
        });
      }
    }
    if (descendingLine?.broken && descendingLine.breakoutDate) {
      candleMarkers.push({
        time: descendingLine.breakoutDate as Time,
        position: 'aboveBar',
        color: accentColor,
        shape: 'circle',
        text: '하락선 돌파',
      });
    }
    if (candleMarkers.length > 0) {
      candleMarkers.sort((a, b) => String(a.time).localeCompare(String(b.time)));
      candleSeries.setMarkers(candleMarkers);
    }

    // Volume histogram with spike highlights
    if (hasMeaningfulVolume) {
      const volSeries = mainChart.addHistogramSeries({
        priceFormat: { type: 'volume' },
        priceScaleId: '',
        lastValueVisible: false,
        priceLineVisible: false,
      });
      volSeries.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
      volSeries.setData(
        bars
          .filter((b) => Number.isFinite(b.volume) && b.volume >= 0)
          .map((b) => {
            const isSpike = spikeSet.has(b.time);
            return {
              time: b.time as Time,
              value: b.volume,
              color: isSpike ? (b.close >= b.open ? up : down) : b.close >= b.open ? volUp : volDown,
            };
          }),
      );
      if (volumeSpikes.peak) {
        volSeries.setMarkers([
          {
            time: volumeSpikes.peak.time as Time,
            position: 'aboveBar',
            color: pivotColor,
            shape: 'circle',
            text: volumeSpikes.peak.label,
          },
        ]);
      }
    }

    // Active Moving Averages (exact values are displayed in the top readout strip to keep the right price axis uncluttered)
    for (const period of activeMas) {
      const arr = maSeriesMap[period];
      const color = MA_COLORS[period];
      const pts = bars.flatMap((bar, idx) => {
        const v = arr[idx];
        return typeof v === 'number' && Number.isFinite(v) ? [{ time: bar.time as Time, value: v }] : [];
      });
      if (pts.length >= 2) {
        const s = mainChart.addLineSeries({
          color,
          lineWidth: period >= 150 ? 2 : 1,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
          title: '',
        });
        s.setData(pts);
      }
    }

    // Channel overlay (upper, lower, midline)
    if (channel) {
      const addSeg = (p1: number, p2: number, color: string, style: LineStyle) => {
        const line = mainChart.addLineSeries({
          color,
          lineWidth: style === LineStyle.Solid ? 2 : 1,
          lineStyle: style,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
        });
        // Sample the fitted curve at each bar: a straight segment on a log axis
        // would imply geometric interpolation even for a linear price fit.
        line.setData(bars.slice(-channel.lookbackBars).map((bar, i) => {
          const t = i / (channel.lookbackBars - 1);
          const value = channel.logarithmic
            ? Math.exp((1 - t) * Math.log(p1) + t * Math.log(p2))
            : p1 + (p2 - p1) * t;
          return { time: bar.time as Time, value };
        }));
      };
      addSeg(channel.upperStart, channel.upperEnd, accentColor, LineStyle.Solid);
      addSeg(channel.midStart, channel.midEnd, accentColor, LineStyle.Dotted);
      addSeg(channel.lowerStart, channel.lowerEnd, supportColor, LineStyle.Solid);
    }

    // Auto Ascending Support Trendline
    if (ascendingLine) {
      const line = mainChart.addLineSeries({
        color: supportColor,
        lineWidth: 2,
        lineStyle: ascendingLine.broken ? LineStyle.Dashed : LineStyle.Solid,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      line.setData([
        { time: ascendingLine.startTime as Time, value: ascendingLine.startPrice },
        { time: ascendingLine.endTime as Time, value: ascendingLine.endPrice },
      ]);
    }

    // Auto Descending Resistance Trendline
    if (descendingLine) {
      const line = mainChart.addLineSeries({
        color: resistanceColor,
        lineWidth: 2,
        lineStyle: descendingLine.broken ? LineStyle.Dashed : LineStyle.Solid,
        priceLineVisible: false,
        lastValueVisible: false,
        crosshairMarkerVisible: false,
      });
      line.setData([
        { time: descendingLine.startTime as Time, value: descendingLine.startPrice },
        { time: descendingLine.endTime as Time, value: descendingLine.endPrice },
      ]);
    }

    // Bollinger Bands overlay
    if (bollinger) {
      const plotBb = (pts: readonly ({ time: string; value: number } | null)[], style: LineStyle, alpha: string) => {
        const clean = pts.filter((p): p is { time: string; value: number } => p !== null);
        if (clean.length < 2) return;
        const s = mainChart.addLineSeries({
          color: alpha,
          lineWidth: 1,
          lineStyle: style,
          priceLineVisible: false,
          lastValueVisible: false,
          crosshairMarkerVisible: false,
        });
        s.setData(clean.map((p) => ({ time: p.time as Time, value: p.value })));
      };
      plotBb(bollinger.upper, LineStyle.Dashed, theme === 'dark' ? 'rgba(96,165,250,0.7)' : 'rgba(37,99,235,0.65)');
      plotBb(bollinger.middle, LineStyle.Dotted, theme === 'dark' ? 'rgba(148,163,184,0.6)' : 'rgba(100,116,139,0.55)');
      plotBb(bollinger.lower, LineStyle.Dashed, theme === 'dark' ? 'rgba(96,165,250,0.7)' : 'rgba(37,99,235,0.65)');
    }

    // Ichimoku Span A & Span B boundary lines (fill rendered in synced SVG layer)
    if (ichimoku && ichimoku.points.length >= 2) {
      const spanA = ichimoku.points
        .filter((p) => p.senkouA !== null)
        .map((p) => ({ time: p.time as Time, value: p.senkouA as number }));
      const spanB = ichimoku.points
        .filter((p) => p.senkouB !== null)
        .map((p) => ({ time: p.time as Time, value: p.senkouB as number }));
      if (spanA.length >= 2) {
        mainChart
          .addLineSeries({
            color: theme === 'dark' ? 'rgba(52,211,153,0.65)' : 'rgba(22,163,74,0.55)',
            lineWidth: 1,
            priceLineVisible: false,
            lastValueVisible: false,
            crosshairMarkerVisible: false,
          })
          .setData(spanA);
      }
      if (spanB.length >= 2) {
        mainChart
          .addLineSeries({
            color: theme === 'dark' ? 'rgba(248,113,113,0.65)' : 'rgba(220,38,38,0.55)',
            lineWidth: 1,
            priceLineVisible: false,
            lastValueVisible: false,
            crosshairMarkerVisible: false,
          })
          .setData(spanB);
      }
    }

    // Volume Profile POC line
    if (volumeProfile) {
      candleSeries.createPriceLine({
        price: volumeProfile.pocPrice,
        color: pivotColor,
        lineWidth: 1,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: false,
      });
    }

    // Support / Resistance / VCP Pivot lines
    if (showLevels) {
      for (const lvl of priceLevels) {
        candleSeries.createPriceLine({
          price: lvl.price,
          color: lvl.kind === 'support' ? supportColor : lvl.kind === 'resistance' ? resistanceColor : pivotColor,
          lineWidth: 1,
          lineStyle: LineStyle.Dashed,
          axisLabelVisible: false,
        });
      }
    }

    // Optional synced RSI sub-pane
    const subCharts: IChartApi[] = [];
    // RSI and MACD start after their warm-up periods. Give each pane the
    // same logical index for each date, without fabricating indicator values.
    const alignDates = (chart: IChartApi) => {
      chart.addLineSeries({ lineVisible: false, lastValueVisible: false, priceLineVisible: false })
        .setData(bars.map(bar => ({ time: bar.time as Time })));
    };
    if (showRsi && rsi && rsiRef.current) {
      const rsiClean = rsi.series.filter((p): p is { time: OhlcvBar['time']; value: number } => p !== null);
      if (rsiClean.length >= 2) {
        const rsiChart = createChart(rsiRef.current, {
          ...commonOpts,
          width: rsiRef.current.clientWidth || mainEl.clientWidth || 640,
          height: 112,
          rightPriceScale: { minimumWidth: 78, borderColor: border, scaleMargins: { top: 0.12, bottom: 0.12 } },
          handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true },
          handleScale: { pinch: true, mouseWheel: true },
        });
        const rsiSeries = rsiChart.addLineSeries({
          color: '#8b5cf6',
          lineWidth: 2,
          priceLineVisible: false,
          lastValueVisible: true,
          priceFormat: { type: 'price', precision: 1, minMove: 0.1 },
        });
        rsiSeries.setData(rsiClean.map((p) => ({ time: p.time as Time, value: p.value })));
        rsiSeries.createPriceLine({ price: 70, color: resistanceColor, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: '' });
        rsiSeries.createPriceLine({ price: 50, color: border, lineWidth: 1, lineStyle: LineStyle.Dotted, axisLabelVisible: false, title: '' });
        rsiSeries.createPriceLine({ price: 30, color: supportColor, lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: true, title: '' });
        if (rsi.divergences.length > 0) {
          rsiSeries.setMarkers(
            rsi.divergences.map((d) => ({
              time: d.time as Time,
              position: d.kind === 'bullish' ? 'belowBar' : 'aboveBar',
              color: d.kind === 'bullish' ? supportColor : resistanceColor,
              shape: d.kind === 'bullish' ? 'arrowUp' : 'arrowDown',
              text: d.kind === 'bullish' ? '상승' : '하락',
            })),
          );
        }
        alignDates(rsiChart);
        subCharts.push(rsiChart);
      }
    }

    // Optional synced MACD sub-pane
    if (showMacd && macd && macd.points.length >= 2 && macdRef.current) {
      const macdChart = createChart(macdRef.current, {
        ...commonOpts,
        width: macdRef.current.clientWidth || mainEl.clientWidth || 640,
        height: 112,
        rightPriceScale: { minimumWidth: 78, borderColor: border, scaleMargins: { top: 0.14, bottom: 0.14 } },
        handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true },
        handleScale: { pinch: true, mouseWheel: true },
      });
      const hist = macdChart.addHistogramSeries({ priceLineVisible: false, lastValueVisible: false });
      hist.setData(
        macd.points
          .filter((p) => p.histogram !== null)
          .map((p) => ({
            time: p.time as Time,
            value: p.histogram as number,
            color: (p.histogram as number) >= 0 ? volUp : volDown,
          })),
      );
      const macdLine = macdChart.addLineSeries({
        color: accentColor,
        lineWidth: 2,
        priceLineVisible: false,
        lastValueVisible: true,
        title: 'MACD',
      });
      macdLine.setData(macd.points.map((p) => ({ time: p.time as Time, value: p.macd })));
      const sigPoints = macd.points.filter((p) => p.signal !== null);
      if (sigPoints.length >= 2) {
        const sigLine = macdChart.addLineSeries({
          color: '#f97316',
          lineWidth: 1,
          priceLineVisible: false,
          lastValueVisible: false,
          title: 'Sig',
        });
        sigLine.setData(sigPoints.map((p) => ({ time: p.time as Time, value: p.signal as number })));
      }
      alignDates(macdChart);
      subCharts.push(macdChart);
    }

    // Visible range + overlay sync + sub-chart timeScale sync
    const visibleCount = visibleBarCount(bars, rangeKey);
    const applyInitialRange = (chart: IChartApi) => {
      if (visibleCount >= bars.length) {
        chart.timeScale().fitContent();
      } else {
        chart.timeScale().setVisibleLogicalRange({
          from: Math.max(0, bars.length - visibleCount - 0.5),
          to: bars.length - 0.5,
        });
      }
    };
    applyInitialRange(mainChart);
    for (const sc of subCharts) applyInitialRange(sc);

    let syncing = false;
    const syncOverlayNow = () => {
      setOverlay(computeOverlayGeometry(mainChart, candleSeries, mainEl));
    };

    const syncFromMain = (logicalRange: LogicalRange | null) => {
      if (syncing) return;
      syncing = true;
      try {
        if (logicalRange) {
          for (const sc of subCharts) {
            try {
              sc.timeScale().setVisibleLogicalRange(logicalRange);
            } catch {
              // ignore out-of-range sub-pane sync
            }
          }
        }
        syncOverlayNow();
      } finally {
        syncing = false;
      }
    };
    mainChart.timeScale().subscribeVisibleLogicalRangeChange(syncFromMain);
    for (const sc of subCharts) {
      sc.timeScale().subscribeVisibleLogicalRangeChange((lr) => {
        if (syncing || !lr) return;
        syncing = true;
        try {
          mainChart.timeScale().setVisibleLogicalRange(lr);
          for (const other of subCharts) {
            if (other !== sc) other.timeScale().setVisibleLogicalRange(lr);
          }
          syncOverlayNow();
        } finally {
          syncing = false;
        }
      });
    }

    // Crosshair hover live OHLCV readout
    mainChart.subscribeCrosshairMove((param) => {
      if (!param.time || typeof param.time !== 'string') {
        onHoverRef.current(null);
        return;
      }
      const idx = barIndexByTime.get(param.time);
      if (idx === undefined) {
        onHoverRef.current(null);
        return;
      }
      const bar = bars[idx]!;
      const prev = idx > 0 ? bars[idx - 1] : null;
      const changePct = prev && prev.close > 0 ? ((bar.close - prev.close) / prev.close) * 100 : null;
      const maValues: Partial<Record<MaPeriod, number>> = {};
      for (const p of activeMas) {
        const val = maSeriesMap[p][idx];
        if (typeof val === 'number' && Number.isFinite(val)) maValues[p] = val;
      }
      const rsiVal = rsi?.series[idx]?.value ?? null;
      onHoverRef.current({
        time: bar.time,
        open: bar.open,
        high: bar.high,
        low: bar.low,
        close: bar.close,
        volume: bar.volume,
        changePct,
        rsi: rsiVal,
        maValues,
      });
    });

    // Initial overlay measurement after layout frame
    const rafId = window.requestAnimationFrame(syncOverlayNow);
    const resizeObserver = new ResizeObserver((entries) => {
      const w = Math.floor(entries[0]?.contentRect.width ?? 0);
      if (w > 0) {
        mainChart.applyOptions({ width: w });
        for (const sc of subCharts) sc.applyOptions({ width: w });
        syncOverlayNow();
      }
    });
    resizeObserver.observe(mainEl);

    return () => {
      if (screenshotRef) screenshotRef.current = null;
      window.cancelAnimationFrame(rafId);
      resizeObserver.disconnect();
      mainChart.remove();
      for (const sc of subCharts) sc.remove();
    };
  }, [
    activeMas,
    ascendingLine,
    barIndexByTime,
    bars,
    bollinger,
    channel,
    closeOnly,
    computeOverlayGeometry,
    decimals,
    descendingLine,
    dirPalette,
    hasMeaningfulVolume,
    height,
    ichimoku,
    logScale,
    maSeriesMap,
    macd,
    priceLevels,
    rangeKey,
    rsi,
    screenshotRef,
    showLevels,
    showMacd,
    showRsi,
    spikeSet,
    theme,
    timeframe,
    volumeProfile,
    volumeSpikes.peak,
  ]);

  if (bars.length === 0) {
    return (
      <div
        className="flex flex-col items-center justify-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 text-center text-[13px] text-[var(--text-secondary)]"
        style={{ height }}
      >
        <span className="font-semibold text-[var(--text-primary)]">표시할 가격 봉 데이터가 없습니다.</span>
        <span className="text-[11.5px] text-[var(--text-muted)]">
          다년 시세는 배포 환경의 시세 프록시(aio-proxy)에서 자동 조회됩니다. 티커 철자를 확인하거나 [재조회]를 눌러 보세요.
        </span>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="relative w-full overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)]">
        <div ref={mainRef} className="w-full" style={{ height }} />
        {overlay.width > 0 && (overlay.cloudSegments.length > 0 || overlay.vpBars.length > 0) ? (
          <svg
            width={overlay.width}
            height={overlay.height}
            viewBox={`0 0 ${overlay.width} ${overlay.height}`}
            className="pointer-events-none absolute inset-0 z-10"
            aria-hidden="true"
          >
            {overlay.cloudSegments.map((seg, i) => (
              <polygon key={i} points={seg.points} fill={seg.fill} />
            ))}
            {overlay.vpBars.map((b, i) => {
              // Anchor Volume Profile bars cleanly just inside the right price axis (~64px margin)
              const rightEdge = overlay.plotWidth;
              return (
                <rect
                  key={i}
                  x={rightEdge - b.w}
                  y={b.y}
                  width={b.w}
                  height={b.h}
                  rx={1.5}
                  fill={
                    b.isPoc
                      ? 'rgba(245, 158, 11, 0.55)'
                      : b.inValueArea
                        ? 'rgba(59, 130, 246, 0.34)'
                        : 'rgba(148, 163, 184, 0.22)'
                  }
                />
              );
            })}
          </svg>
        ) : null}
      </div>

      {(ascendingLine || descendingLine || volumeProfile || (showLevels && priceLevels.length > 0)) && (
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] tabular text-[var(--text-secondary)]" role="group" aria-label="차트 기준선">
          {[
            ...(ascendingLine ? [{ label: '상승선', price: ascendingLine.endPrice }] : []),
            ...(descendingLine ? [{ label: '하락선', price: descendingLine.endPrice }] : []),
            ...(volumeProfile ? [{ label: '최대 매물', price: volumeProfile.pocPrice }] : []),
            ...(showLevels ? priceLevels : []),
          ].map(({ label, price }, i) => <span key={i}>{label} <strong>{price.toLocaleString('en-US', { maximumFractionDigits: decimals })}</strong></span>)}
        </div>
      )}

      {showRsi && rsi && rsi.latest !== null ? (
        <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px]">
            <span className="font-semibold text-[var(--text-primary)]">
              RSI (14) <span className="tabular font-bold text-[var(--text-primary)]">{rsi.latest.toFixed(1)}</span>
            </span>
            <span className="text-[var(--text-muted)]">
              {rsi.divergences.length > 0
                ? `최근 ${rsi.divergences.at(-1)!.label} (${rsi.divergences.at(-1)!.time.slice(5)})`
                : rsi.latest >= 70
                  ? '과매수 구간 (70+)'
                  : rsi.latest <= 30
                    ? '과매도 구간 (30-)'
                    : '중립 범위 (30~70)'}
            </span>
          </div>
          <div ref={rsiRef} className="w-full" style={{ height: 112 }} />
        </div>
      ) : null}

      {showMacd && macd && macd.latest ? (
        <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
          <div className="mb-1 flex flex-wrap items-center justify-between gap-2 px-1 text-[11px]">
            <span className="font-semibold text-[var(--text-primary)]">
              MACD (12, 26, 9){' '}
              <span className="tabular text-[var(--accent)]">{macd.latest.macd.toFixed(2)}</span>
              <span className="mx-1 text-[var(--text-muted)]">/</span>
              <span className="tabular text-[#f97316]">{macd.latest.signal.toFixed(2)}</span>
            </span>
            <span className="text-[var(--text-muted)]">{macd.latest.crossLabel}</span>
          </div>
          <div ref={macdRef} className="w-full" style={{ height: 112 }} />
        </div>
      ) : null}

      {!hasMeaningfulVolume ? (
        <p className="m-0 text-[11px] text-[var(--text-muted)]">
          참고: 현재 표시된 봉 데이터의 과거 거래량이 비어 있어 거래량 막대를 숨겼습니다.
        </p>
      ) : null}
    </div>
  );
}
