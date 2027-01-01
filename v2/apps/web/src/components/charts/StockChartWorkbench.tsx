import { useMemo, useRef, useState } from 'react';
import { Download, Maximize2, Minimize2, RefreshCw } from 'lucide-react';
import {
  ok,
  type MarketCode,
  type ObservationFact,
  type OhlcvBar,
  type ScreenerStockRow,
} from '@aio/contracts';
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
  MA_ORDER_LABEL,
  selectAutoChannel,
  smaSeries,
  type ChartTimeframe,
} from '@aio/domain';
import { useChartHistory } from '@/data/hooks';
import type { ChartHistoryPreset } from '@/data/chart-history';
import { DisclosureCard } from '@/components/DisclosureCard';
import { axisStateToTone, SignedPctText, StatusBadge } from '@/components/StatusBadge';
import { formatFullDate, formatNumber, formatPrice, VCP_STAGE_KO } from '@/lib/format';
import { computeStockTechnicals } from '@/pages/stock/stock-metrics';
import { WorkbenchCandleCanvas } from './WorkbenchCandleCanvas';
import {
  ALL_MA_PERIODS,
  DEFAULT_MA_PERIODS,
  LONG_MA_PERIODS,
  MA_COLORS,
  SHORT_MA_PERIODS,
  type ChannelToolMode,
  type ChartAiContextPayload,
  type ChartHoverReadout,
  visibleBarCount,
  type ChartRangeKey,
  type MaPeriod,
} from './chart-workbench-types';

interface StockChartWorkbenchProps {
  readonly symbol: string;
  readonly market: MarketCode;
  readonly decimals: number;
  readonly fallbackBars: readonly OhlcvBar[];
  readonly rowMatch: ScreenerStockRow | null;
  readonly isIndex?: boolean;
  readonly fallbackCloseOnly?: boolean;
  readonly initialRangeKey?: ChartRangeKey;
  readonly onAskAi?: (section?: string, prompt?: string, extra?: ChartAiContextPayload) => void;
}

const TIMEFRAME_LABEL: Readonly<Record<ChartTimeframe, string>> = {
  '1D': '일봉',
  '1W': '주봉',
  '1M': '월봉',
};

const RANGE_OPTIONS: readonly (readonly [ChartRangeKey, string])[] = [
  ['3M', '3개월'],
  ['6M', '6개월'],
  ['1Y', '1년'],
  ['3Y', '3년'],
  ['5Y', '5년'],
  ['MAX', '최대'],
];

function formatCompactVolume(v: number): string {
  if (!Number.isFinite(v) || v <= 0) return '—';
  if (v >= 1_000_000_000) return `${(v / 1_000_000_000).toFixed(2)}B`;
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(1)}M`;
  if (v >= 1_000) return `${(v / 1_000).toFixed(1)}K`;
  return String(Math.round(v));
}

const CHANNEL_WINDOWS = {
  '1D': [[63, '3개월'], [126, '6개월'], [252, '1년']],
  '1W': [[26, '6개월'], [52, '1년'], [104, '2년']],
  '1M': [[18, '18개월'], [24, '2년'], [36, '3년']],
} as const;

export function StockChartWorkbench({
  symbol,
  market,
  decimals,
  fallbackBars,
  rowMatch,
  isIndex = false,
  fallbackCloseOnly = false,
  initialRangeKey = '1Y',
  onAskAi,
}: StockChartWorkbenchProps) {
  const [timeframe, setTimeframe] = useState<ChartTimeframe>(initialRangeKey === 'MAX' ? '1M' : '1D');
  const [rangeKey, setRangeKey] = useState<ChartRangeKey>(initialRangeKey);
  const [logScale, setLogScale] = useState(false);
  const [expanded, setExpanded] = useState(false);


  // One-click ("딸깍") technical tool states — clean defaults, instant toggle
  const [channelMode, setChannelMode] = useState<ChannelToolMode>('none');
  const [showAscending, setShowAscending] = useState(false);
  const [showDescending, setShowDescending] = useState(false);
  const [showLevels, setShowLevels] = useState(true);
  const [requestedMas, setActiveMas] = useState<readonly MaPeriod[]>(DEFAULT_MA_PERIODS);

  // Phase 2 auxiliary overlays & sub-panes (default minimal so first view stays calm)
  const [showRsi, setShowRsi] = useState(true);
  const [showMacd, setShowMacd] = useState(false);
  const [showBollinger, setShowBollinger] = useState(false);
  const [showIchimoku, setShowIchimoku] = useState(false);
  const [showVolumeProfile, setShowVolumeProfile] = useState(false);

  const [hoverReadout, setHoverReadout] = useState<ChartHoverReadout | null>(null);
  const chartRef = useRef<HTMLDivElement>(null);
  const screenshotRef = useRef<(() => HTMLCanvasElement | null) | null>(null);

  // Fetch 5Y daily by default; upgrade to 10Y weekly or MAX monthly when user picks MAX / long monthly
  const fetchPreset: ChartHistoryPreset =
    rangeKey === 'MAX' && timeframe === '1M' ? 'max_1mo'
      : rangeKey === 'MAX' && timeframe === '1W' ? '10y_1wk' : '5y_1d';

  const remoteHistory = useChartHistory(symbol, fetchPreset, true);
  // Keep 5Y daily cached separately when switching back from MAX
  const remoteDaily = useChartHistory(symbol, '5y_1d', fetchPreset !== '5y_1d');

  const rawBars = useMemo<readonly OhlcvBar[]>(() => {
    if (remoteHistory.data && remoteHistory.data.bars.length > 0) {
      return remoteHistory.data.bars;
    }
    if (remoteDaily.data && remoteDaily.data.bars.length > 0) {
      return remoteDaily.data.bars;
    }
    return fallbackBars;
  }, [fallbackBars, remoteDaily.data, remoteHistory.data]);

  const usingRemote = Boolean(
    (remoteHistory.data && remoteHistory.data.bars.length > 0) ||
      (remoteDaily.data && remoteDaily.data.bars.length > 0),
  );
  const isCloseOnly = !usingRemote && fallbackCloseOnly;
  const remoteMeta = remoteHistory.data?.bars.length ? remoteHistory.data.meta : remoteDaily.data?.meta ?? null;
  const quoteCurrency = remoteMeta?.currency;
  const localQuote = quoteCurrency && quoteCurrency !== 'USD' && quoteCurrency !== 'KRW';
  const fmtVal = (v: number | null | undefined) => {
    if (isIndex) return formatNumber(v, decimals);
    if (localQuote) return v == null ? '—' : formatNumber(v, decimals) + ' ' + quoteCurrency;
    return formatPrice(v, quoteCurrency === 'KRW' || quoteCurrency === 'USD' ? quoteCurrency : market);
  };

  // Aggregate daily bars into weekly/monthly instantly when fetched at 1d resolution
  const activeBars = useMemo(() => {
    if (remoteHistory.data?.meta.preset === 'max_1mo') return aggregateOhlcvBars(rawBars, '1D');
    if (remoteHistory.data?.meta.preset === '10y_1wk') {
      return timeframe === '1M' ? aggregateOhlcvBars(rawBars, '1M') : aggregateOhlcvBars(rawBars, '1D');
    }
    return aggregateOhlcvBars(rawBars, timeframe);
  }, [rawBars, remoteHistory.data?.meta.preset, timeframe]);

  // Effective visible window slice for tools like Volume Profile
  const visibleSliceForTools = useMemo(
    () => activeBars.slice(-visibleBarCount(activeBars, rangeKey)), [activeBars, rangeKey],
  );

  // Compute all MA series once on activeBars
  // A line needs two actual points at the displayed cadence. Retain preferences across frame changes.
  const activeMas = useMemo(() => requestedMas.filter(period => activeBars.length > period),
    [requestedMas, activeBars.length]);
  const maSeriesMap = useMemo(() => {
    const closes = activeBars.map((b) => b.close);
    return {
      5: smaSeries(closes, 5),
      10: smaSeries(closes, 10),
      20: smaSeries(closes, 20),
      50: smaSeries(closes, 50),
      100: smaSeries(closes, 100),
      150: smaSeries(closes, 150),
      200: smaSeries(closes, 200),
    } as const satisfies Record<MaPeriod, readonly (number | null)[]>;
  }, [activeBars]);

  // A weekly or monthly series cannot stand in for a daily moving average.
  const tech = useMemo(
    () => {
      const daily = fetchPreset === '5y_1d' ? rawBars : remoteDaily.data?.bars ?? (fallbackCloseOnly ? [] : fallbackBars);
      return daily.length && !isCloseOnly && daily.at(-1)?.time === activeBars.at(-1)?.time
        ? computeStockTechnicals(daily, rowMatch) : null;
    },
    [activeBars, fallbackBars, fallbackCloseOnly, fetchPreset, isCloseOnly, rawBars, remoteDaily.data, rowMatch],
  );

  const tfLabel = TIMEFRAME_LABEL[timeframe];

  const manualChannel = typeof channelMode === 'number';
  const channelWindow = typeof channelMode === 'number' ? CHANNEL_WINDOWS[timeframe][channelMode] : null;
  // Auto channel calculation
  const channel = useMemo(() => {
    if (isCloseOnly || channelMode === 'none') return null;
    if (channelMode === 'auto') return selectAutoChannel(activeBars, timeframe);
    const [lookback, label] = CHANNEL_WINDOWS[timeframe][channelMode];
    return computeChannel(activeBars, lookback, label);
  }, [activeBars, channelMode, isCloseOnly, timeframe]);

  // Auto trendlines on visible horizon (bounded to recent ~1Y for responsiveness & relevance)
  const trendWindow = useMemo(
    () => isCloseOnly ? [] : activeBars.slice(-Math.min(activeBars.length, timeframe === '1D' ? 252 : timeframe === '1W' ? 104 : 60)),
    [activeBars, isCloseOnly, timeframe],
  );
  const ascendingLine = useMemo(
    () => (showAscending ? detectAscendingTrendline(trendWindow, tfLabel) : null),
    [showAscending, tfLabel, trendWindow],
  );
  const descendingLine = useMemo(
    () => (showDescending ? detectDescendingTrendline(trendWindow, tfLabel) : null),
    [showDescending, tfLabel, trendWindow],
  );
  const linesCrossed = useMemo(
    () => checkTrendlinesCrossed(ascendingLine, descendingLine),
    [ascendingLine, descendingLine],
  );

  // Indicators & overlays
  const rsiAnalysis = useMemo(() => analyzeRsiWithDivergences(activeBars, 14, !isCloseOnly), [activeBars, isCloseOnly]);
  const volumeSpikes = useMemo(() => detectVolumeSpikes(isCloseOnly ? [] : activeBars, 20), [activeBars, isCloseOnly]);
  const bollinger = useMemo(
    () => (showBollinger ? computeBollingerBands(activeBars, 20, 2) : null),
    [activeBars, showBollinger],
  );
  const macd = useMemo(
    () => (showMacd ? computeMacd(activeBars, 12, 26, 9) : null),
    [activeBars, showMacd],
  );
  const ichimoku = useMemo(
    () => (showIchimoku && !isCloseOnly ? computeIchimokuCloud(activeBars) : null),
    [activeBars, isCloseOnly, showIchimoku],
  );
  const volumeProfile = useMemo(
    () => (showVolumeProfile && !isCloseOnly ? computeVolumeProfile(visibleSliceForTools, 24) : null),
    [isCloseOnly, showVolumeProfile, visibleSliceForTools],
  );
  const adxResult = useMemo(() => isCloseOnly ? null : computeAdx(activeBars, 14), [activeBars, isCloseOnly]);
  const squeezeResult = useMemo(() => isCloseOnly ? null : computeVolatilitySqueeze(activeBars, 20), [activeBars, isCloseOnly]);
  const obvResult = useMemo(() => isCloseOnly ? null : computeObv(activeBars, 20), [activeBars, isCloseOnly]);
  const riskMatrix = useMemo(() => {
    const daily = fetchPreset === '5y_1d' ? rawBars : remoteDaily.data?.bars ?? [];
    return computePerformanceRiskMatrix(visibleSliceForTools, timeframe, daily);
  }, [timeframe, visibleSliceForTools, fetchPreset, rawBars, remoteDaily.data]);

  const handleSaveChartPng = () => {
    const canvas = screenshotRef.current?.();
    if (!canvas) return;
    try {
      const url = canvas.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `${symbol}-${timeframe}-${rangeKey}.png`;
      a.click();
    } catch {
      // Ignore canvas export errors in restricted environments
    }
  };

  // Factual 3-line structural diagnosis
  const structureDiagnosis = useMemo(
    () =>
      buildStructureDiagnosis(activeBars, {
        timeframe,
        rsiDivergences: rsiAnalysis.divergences,
        vcpStageLabel: tech?.vcp ? (VCP_STAGE_KO[tech.vcp.vcpStage] ?? tech.vcp.vcpStage) : null,
        ma50Fallback: timeframe === '1D' ? tech?.ma50 ?? null : null,
        ma200Fallback: timeframe === '1D' ? tech?.ma200 ?? null : null,
      }),
    [activeBars, timeframe, rsiAnalysis.divergences, tech?.ma200, tech?.ma50, tech?.vcp],
  );

  // Default latest bar readout when not hovering
  const latestReadout = useMemo<ChartHoverReadout | null>(() => {
    const last = activeBars.at(-1);
    if (!last) return null;
    const prev = activeBars.length >= 2 ? activeBars[activeBars.length - 2] : null;
    const changePct = prev && prev.close > 0 ? ((last.close - prev.close) / prev.close) * 100 : null;
    const maValues: Partial<Record<MaPeriod, number>> = {};
    for (const p of activeMas) {
      const val = maSeriesMap[p].at(-1);
      if (typeof val === 'number' && Number.isFinite(val)) maValues[p] = val;
    }
    return {
      time: last.time,
      open: last.open,
      high: last.high,
      low: last.low,
      close: last.close,
      volume: last.volume,
      changePct,
      rsi: rsiAnalysis.latest,
      maValues,
    };
  }, [activeBars, activeMas, maSeriesMap, rsiAnalysis.latest]);

  const shownReadout = hoverReadout ?? latestReadout;

  // Top 1-line headline + active tool diagnostics
  const topHeadline = useMemo(() => {
    const parts: string[] = [];
    if (tech?.trend) parts.push('일봉 ' + tech.trend.label);
    if (tech?.alignment) parts.push(`이평 ${MA_ORDER_LABEL[tech.alignment]}`);
    if (descendingLine?.broken) parts.push(descendingLine.summary);
    if (ichimoku?.latest) parts.push(ichimoku.latest.summary);
    if (bollinger?.latest) parts.push(`볼린저 ${bollinger.latest.label}`);
    if (volumeProfile) parts.push(`최대 매물대 ${fmtVal(volumeProfile.pocPrice)}`);
    if (parts.length === 0 && activeBars.length > 0) {
      parts.push(`${tfLabel} ${activeBars.length}개 봉 기준`);
    }
    return parts.join(' · ');
  }, [activeBars.length, bollinger?.latest, decimals, descendingLine, ichimoku?.latest, isIndex, market, quoteCurrency, tech?.alignment, tech?.trend, tfLabel, volumeProfile]);

  const activeDiagnosticNotes = useMemo(() => {
    const notes: Array<{ readonly text: string; readonly warn?: boolean }> = [];
    if (channel) {
      notes.push({ text: tfLabel + ' ' + channel.lookbackBars + '봉 · ' + channel.summary });
      if (channel.logarithmic) notes.push({ text: '직선 채널의 하단이 0 이하가 되어 같은 기간의 가격 변동률을 반영하는 로그 채널로 계산했습니다.' });
      if (channel.fitWarning) notes.push({ text: channel.fitWarning, warn: true });
    }
    if (channelMode !== 'none' && !channel) {
      const required = channelWindow?.[0] ?? 15;
      notes.push({ text: activeBars.length < required
        ? '채널 계산에 ' + required + '봉 이상 필요합니다 (현재 ' + activeBars.length + '봉)'
        : '고가·저가·종가의 범위를 확인할 수 없어 채널 계산을 보류했습니다.', warn: true });
    }
    if (ascendingLine) {
      notes.push({ text: ascendingLine.summary, warn: ascendingLine.broken });
      if (ascendingLine.fitWarning) notes.push({ text: ascendingLine.fitWarning, warn: true });
    }
    if (descendingLine) {
      notes.push({ text: descendingLine.summary });
      if (descendingLine.fitWarning) notes.push({ text: descendingLine.fitWarning, warn: true });
    }
    if (linesCrossed) {
      notes.push({ text: '상승선과 하락선이 이미 교차했습니다', warn: true });
    }
    if (volumeProfile) {
      notes.push({
        text: `${volumeProfile.note} · 가치영역 ${fmtVal(volumeProfile.valueAreaLow)}~${fmtVal(volumeProfile.valueAreaHigh)}`,
      });
    }
    if (volumeSpikes.peak) {
      notes.push({ text: `최근 거래량 급증: ${volumeSpikes.peak.time.slice(5)} (${volumeSpikes.peak.label})` });
    }
    if (showAscending && !ascendingLine) {
      notes.push({ text: '뚜렷한 상승 추세선을 찾지 못했습니다', warn: true });
    }
    if (showDescending && !descendingLine) {
      notes.push({ text: '뚜렷한 하락 추세선을 찾지 못했습니다', warn: true });
    }
    if (showIchimoku && !ichimoku?.latest) {
      notes.push({ text: `일목구름은 52봉 이상 이력이 필요합니다 (현재 ${activeBars.length}봉)`, warn: true });
    }
    if (showVolumeProfile && !volumeProfile) {
      notes.push({ text: '매물대는 과거 거래량 이력이 있는 다년 차트에서 표시됩니다', warn: true });
    }
    if (showMacd && !macd?.latest) {
      notes.push({ text: `MACD는 35봉 이상 이력이 필요합니다 (현재 ${activeBars.length}봉)`, warn: true });
    }
    return notes;
  }, [activeBars.length, ascendingLine, channel, channelMode, channelWindow, tfLabel, descendingLine, ichimoku?.latest, linesCrossed, macd?.latest, market, quoteCurrency, showAscending, showDescending, showIchimoku, showMacd, showVolumeProfile, volumeProfile, volumeSpikes.peak]);

  const toggleMa = (period: MaPeriod) => {
    setActiveMas((prev) =>
      prev.includes(period) ? prev.filter((p) => p !== period) : [...prev, period].sort((a, b) => a - b),
    );
  };

  const clearLines = () => {
    setChannelMode('none');
    setShowAscending(false);
    setShowDescending(false);
    setShowLevels(false);
  };

  // Build verified numeric ObservationFacts from ALL active chart tools for AI interpretation
  const handleAskAiWithChartContext = () => {
    if (!onAskAi) return;
    const asOf = activeBars.at(-1)?.time;
    if (!asOf) return;
    const unit = isIndex || localQuote ? 'price' : quoteCurrency === 'KRW' || (!quoteCurrency && market === 'KR') ? 'krw' : 'usd';
    const extraFacts: ObservationFact[] = [];
    const addFact = (id: string, label: string, val: number | null | undefined, u: 'usd' | 'krw' | 'pct' | 'score' | 'price') => {
      if (val === null || val === undefined || !Number.isFinite(val)) return;
      extraFacts.push({
        id: `chart:${symbol}:${id}`,
        label: `${symbol} ${label}${localQuote && u === 'price' ? ' (' + quoteCurrency + ')' : ''}`,
        symbol,
        observation: ok(val, { asOf, unit: u, source: usingRemote ? 'yahoo-chart-ondemand' : 'stock-snapshot' }),
      });
    };

    const lastBar = activeBars.at(-1);
    if (lastBar) addFact('close', `${tfLabel} 종가`, lastBar.close, unit);
    if (showRsi && rsiAnalysis.latest !== null) addFact('rsi14', `${tfLabel} RSI(14)`, rsiAnalysis.latest, 'score');
    for (const period of activeMas) {
      const value = maSeriesMap[period].at(-1);
      if (value != null) addFact('ma-' + period, tfLabel + ' MA' + period, value, unit);
    }
    if (channel) {
      addFact('channel-low', `${channel.label} 채널 하단`, channel.lowerEnd, unit);
      addFact('channel-high', `${channel.label} 채널 상단`, channel.upperEnd, unit);
      addFact('channel-dist', `${channel.label} 하단 이탈거리`, channel.distanceToLowerPct, 'pct');
    }
    if (ascendingLine) {
      addFact('asc-line', '상승 추세선', ascendingLine.currentLinePrice, unit);
      addFact('asc-dist', '상승 추세선 거리', ascendingLine.distancePct, 'pct');
    }
    if (descendingLine) {
      addFact('desc-line', '하락 추세선', descendingLine.currentLinePrice, unit);
    }
    if (ichimoku?.latest) {
      addFact('ichi-top', '일목구름 상단', ichimoku.latest.top, unit);
      addFact('ichi-bot', '일목구름 하단', ichimoku.latest.bottom, unit);
    }
    if (volumeProfile) {
      addFact('vp-poc', '최대 매물대(POC)', volumeProfile.pocPrice, unit);
    }
    if (bollinger?.latest) {
      addFact('bb-up', '볼린저 상단', bollinger.latest.upper, unit);
      addFact('bb-lo', '볼린저 하단', bollinger.latest.lower, unit);
    }
    if (adxResult) {
      addFact('adx14', 'ADX(14) 추세 강도', adxResult.adx, 'score');
    }
    if (riskMatrix) {
      addFact('mdd', `최대낙폭 (${riskMatrix.startDate} ~ ${riskMatrix.endDate})`, riskMatrix.mddPct, 'pct');
    }

    const activeTools = [
      channel ? `채널(${channel.label})` : null,
      ascendingLine ? '상승선' : null,
      descendingLine ? '하락선' : null,
      showLevels && tech?.levels.length ? '일봉 지지·저항' : null,
      activeMas.length > 0 ? `이평(${activeMas.join('/')})` : null,
      showRsi && rsiAnalysis.latest !== null ? 'RSI(14)' : null,
      showMacd && macd?.latest ? 'MACD' : null,
      showBollinger && bollinger?.latest ? '볼린저' : null,
      showIchimoku && ichimoku?.latest ? '일목구름' : null,
      showVolumeProfile && volumeProfile ? '매물대' : null,
    ].filter(Boolean);

    const extraContext = [
      `[차트 워크벤치 활성 상태 · ${symbol} ${tfLabel} ${rangeKey} · ${asOf}]`,
      `활성 도구: ${activeTools.join(', ') || '기본 캔들'}`,
      `요약: ${topHeadline}`,
      ...(adxResult ? [`- ADX(14): ${adxResult.adx.toFixed(1)} (${adxResult.strengthLabel} · ${adxResult.directionLabel})`] : []),
      ...(squeezeResult ? [`- 변동성 스퀴즈(BB/KC): ${squeezeResult.label} (BB폭 ${squeezeResult.bbWidthPct.toFixed(1)}%)`] : []),
      ...(obvResult ? [`- OBV(20봉): ${obvResult.label}`] : []),
      ...activeDiagnosticNotes.map((n) => `- ${n.text}`),
      ...structureDiagnosis.map((d) => `- ${d.title}: ${d.detail}`),
    ].join('\n');

    const prompt = `${symbol} 차트(${tfLabel}, ${rangeKey})에서 현재 켜 둔 도구(${activeTools.slice(0, 5).join('·') || '기본'}) 기준으로 추세 위치, 지지·저항 구간, 주의할 반증 조건을 객관적으로 해석해 줘`;
    onAskAi('charts', prompt, { prompt, extraFacts, extraContext });
  };

  return (
    <div
      className={`grid grid-cols-1 items-start gap-4 ${
        expanded ? '' : 'xl:grid-cols-[minmax(0,1fr)_336px]'
      }`}
    >
      <section className="aio-card flex flex-col gap-3 p-3.5 sm:p-4">
        {/* 1. Conclusion-first Top Headline & Provenance */}
        <div className="flex flex-col gap-2 border-b border-[var(--border-subtle)] pb-2.5 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-[13.5px] font-bold leading-snug text-[var(--text-primary)]">
                {topHeadline || `${symbol} 차트 분석`}
              </span>
            </div>
            {activeDiagnosticNotes.length > 0 ? (
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11.5px]">
                {activeDiagnosticNotes.map((note, idx) => (
                  <span
                    key={idx}
                    className={
                      note.warn
                        ? 'font-medium text-[var(--status-warn)]'
                        : 'text-[var(--text-secondary)]'
                    }
                  >
                    {note.text}
                  </span>
                ))}
              </div>
            ) : null}
          </div>

          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">
            {usingRemote && remoteMeta ? (
              <>
                <StatusBadge tone="good">{remoteMeta.source} · {activeBars.length}봉</StatusBadge>
                <span className="text-xs text-[var(--text-secondary)]">
                  {localQuote ? quoteCurrency + ' 현지 통화 · ' : ''}{formatFullDate(remoteMeta.asOf)}
                </span>
              </>
            ) : remoteHistory.status === 'loading' ? (
              <StatusBadge tone="muted">과거 시세 불러오는 중</StatusBadge>
            ) : activeBars.length > 0 ? (
              <span>
                <StatusBadge tone="muted">
                  {isCloseOnly
                    ? `종가 기준 · 일중 가격·거래량 미제공 · ${activeBars.length}봉`
                    : `스냅샷 ${activeBars.length}봉 참고`}
                </StatusBadge>
              </span>
            ) : (
              <StatusBadge tone="warn">다년 시세 미연결</StatusBadge>
            )}
            {activeBars.length > 0 && <span className="text-xs text-[var(--text-secondary)]">조회된 봉으로 지표 계산 · 실시간 체결 제외</span>}
            {remoteHistory.status === 'unavailable' && !usingRemote ? (
              <button
                type="button"
                onClick={remoteHistory.retry}
                title="외부 다년 차트 다시 조회"
                className="inline-flex h-6 cursor-pointer items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 text-[10.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <RefreshCw className="h-3 w-3" />
                재조회
              </button>
            ) : null}
          </div>
        </div>

        {/* 2. Top Timeframe / Range / Scale / Expand Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
          <div className="flex flex-wrap items-center gap-2">
            {/* Interval */}
            <div className="inline-flex overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5" role="group" aria-label="차트 주기">
              {(['1D', '1W', '1M'] as const).map((tf) => (
                <button
                  key={tf}
                  type="button"
                  aria-pressed={timeframe === tf}
                  onClick={() => {
                    if (tf === '1D' && rangeKey === 'MAX') setRangeKey('5Y');
                    setTimeframe(tf);
                  }}
                  className={`cursor-pointer rounded-[5px] border-0 px-2.5 py-1 font-semibold ${
                    timeframe === tf
                      ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-xs'
                      : 'bg-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {TIMEFRAME_LABEL[tf]}
                </button>
              ))}
            </div>

            {/* Range */}
            <div className="inline-flex overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5" role="group" aria-label="차트 기간">
              {RANGE_OPTIONS.map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={rangeKey === key}
                  onClick={() => {
                    if (key === 'MAX' && timeframe === '1D') setTimeframe('1M');
                    setRangeKey(key);
                  }}
                  className={`cursor-pointer rounded-[5px] border-0 px-2 py-1 font-medium ${
                    rangeKey === key
                      ? 'bg-[var(--bg-surface)] font-semibold text-[var(--text-primary)] shadow-xs'
                      : 'bg-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {key === 'MAX' ? (timeframe === '1W' ? '10년' : '최대 · 월봉') : label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-pressed={logScale}
              onClick={() => setLogScale((v) => !v)}
              className={`cursor-pointer rounded-[var(--radius-control)] border px-2.5 py-1 font-mono text-[11px] font-semibold ${
                logScale
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              LOG
            </button>
            {activeBars.length > 0 ? (
              <button
                type="button"
                onClick={handleSaveChartPng}
                title="현재 차트 이미지를 PNG로 저장"
                className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">PNG</span>
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="hidden cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] xl:inline-flex"
            >
              {expanded ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              {expanded ? '기본 보기' : '크게 보기'}
            </button>
          </div>
        </div>

        {/* 3. Live Crosshair / Latest OHLCV + Indicator Strip */}
        {shownReadout ? (
          <div className="tabular flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[var(--radius-control)] bg-[var(--bg-subtle)]/75 px-3 py-1.5 text-[11.5px]">
            <span className="font-mono font-semibold text-[var(--text-primary)]">{shownReadout.time}</span>
            {!isCloseOnly ? (
              <>
                <span className="text-[var(--text-secondary)]">
                  시 <strong className="text-[var(--text-primary)]">{formatNumber(shownReadout.open, decimals)}</strong>
                </span>
                <span className="text-[var(--text-secondary)]">
                  고 <strong className="text-[var(--text-primary)]">{formatNumber(shownReadout.high, decimals)}</strong>
                </span>
                <span className="text-[var(--text-secondary)]">
                  저 <strong className="text-[var(--text-primary)]">{formatNumber(shownReadout.low, decimals)}</strong>
                </span>
              </>
            ) : null}
            <span className="text-[var(--text-secondary)]">
              종 <strong className="text-[var(--text-primary)]">{formatNumber(shownReadout.close, decimals)}</strong>
            </span>
            {shownReadout.changePct !== null ? <SignedPctText value={shownReadout.changePct} decimals={2} /> : null}
            {!isCloseOnly ? (
              <span className="text-[var(--text-secondary)]">
                거래량 <strong className="text-[var(--text-primary)]">{formatCompactVolume(shownReadout.volume)}</strong>
              </span>
            ) : null}
            {shownReadout.rsi !== null ? (
              <span className="text-[var(--text-secondary)]">
                RSI <strong className="text-[var(--text-primary)]">{shownReadout.rsi.toFixed(1)}</strong>
              </span>
            ) : null}
            {activeMas.map((p) => {
              const v = shownReadout.maValues[p];
              if (v === undefined) return null;
              return (
                <span key={p} className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)]">
                  <span aria-hidden="true" className="h-2 w-2 rounded-full" style={{ backgroundColor: MA_COLORS[p] }} />
                  <span>{p}{timeframe === '1D' ? '일' : timeframe === '1W' ? '주' : '개월'}</span>
                  <span>{formatNumber(v, decimals)}</span>
                </span>
              );
            })}
          </div>
        ) : null}

        {/* 4. Left One-Click ("딸깍") Toolbar + Center Chart Stack */}
        <div className="flex flex-col gap-3 lg:flex-row">
          <nav
            aria-label="원클릭 차트 도구"
            className="order-last flex shrink-0 flex-row flex-wrap gap-3 lg:order-first rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-2.5 lg:w-[136px] lg:flex-col lg:gap-3"
          >
            {/* Group 1: Trend & Channel */}
            <div className="flex flex-wrap items-center gap-1 lg:flex-col lg:items-stretch">
              <div className="mr-1 w-auto text-[10.5px] font-bold tracking-wide text-[var(--text-muted)] lg:mb-0.5 lg:mr-0">
                추세 · 패턴
              </div>
              <button
                type="button"
                aria-pressed={channelMode === 'auto'}
                onClick={() => setChannelMode((m) => (m === 'auto' ? 'none' : 'auto'))}
                className={`cursor-pointer rounded-[6px] border px-2 py-1 text-left text-[11.5px] font-medium ${
                  channelMode === 'auto'
                    ? 'border-[var(--accent)] bg-[var(--accent)] font-semibold text-[var(--accent-ink)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)]'
                }`}
              >
                자동 채널
              </button>
              <button
                type="button"
                aria-pressed={manualChannel}
                onClick={() =>
                  setChannelMode((m) => (typeof m === 'number' ? 'none' : 1))
                }
                className={`cursor-pointer rounded-[6px] border px-2 py-1 text-left text-[11.5px] font-medium ${
                  manualChannel
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)]'
                }`}
              >
                기간 채널
              </button>
              {manualChannel ? (
                <div className="grid grid-cols-3 gap-1 lg:grid-cols-1">
                  {([0, 1, 2] as const).map((horizon) => (
                    <button
                      key={horizon}
                      type="button"
                      aria-pressed={channelMode === horizon}
                      onClick={() => setChannelMode(horizon)}
                      className={`cursor-pointer rounded-[5px] border px-1 py-0.5 text-center text-[10.5px] font-semibold ${
                        channelMode === horizon
                          ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                      }`}
                    >
                      {CHANNEL_WINDOWS[timeframe][horizon][1]}
                    </button>
                  ))}
                </div>
              ) : null}
              <button
                type="button"
                aria-pressed={showAscending}
                onClick={() => setShowAscending((v) => !v)}
                className={`cursor-pointer rounded-[6px] border px-2 py-1 text-left text-[11.5px] font-medium ${
                  showAscending
                    ? 'border-[var(--status-good)] bg-[var(--status-good-bg)] font-semibold text-[var(--status-good)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--status-good)]'
                }`}
              >
                상승선
              </button>
              <button
                type="button"
                aria-pressed={showDescending}
                onClick={() => setShowDescending((v) => !v)}
                className={`cursor-pointer rounded-[6px] border px-2 py-1 text-left text-[11.5px] font-medium ${
                  showDescending
                    ? 'border-[var(--status-bad)] bg-[var(--status-bad-bg)] font-semibold text-[var(--status-bad)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--status-bad)]'
                }`}
              >
                하락선
              </button>
              <button
                type="button"
                aria-pressed={showLevels}
                onClick={() => setShowLevels((v) => !v)}
                className={`cursor-pointer rounded-[6px] border px-2 py-1 text-left text-[11.5px] font-medium ${
                  showLevels
                    ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] font-semibold text-[var(--text-primary)]'
                    : 'border-transparent bg-transparent text-[var(--text-muted)] hover:bg-[var(--bg-surface)]'
                }`}
              >
                지지·저항
              </button>
              <button
                type="button"
                onClick={clearLines}
                className="cursor-pointer rounded-[6px] border border-transparent bg-transparent px-2 py-1 text-left text-[11px] text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
              >
                선 지우기
              </button>
            </div>

            {/* Group 2: Moving Averages */}
            <div className="flex flex-wrap items-center gap-1 border-t border-[var(--border-subtle)]/70 pt-2 lg:flex-col lg:items-stretch">
              <div className="mr-1.5 flex items-center justify-between gap-2 text-[10.5px] font-bold tracking-wide text-[var(--text-muted)] lg:mr-0">
                <span>이평선</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setActiveMas(LONG_MA_PERIODS)}
                    className="cursor-pointer border-0 bg-transparent p-0 text-[10px] font-semibold text-[var(--accent)] hover:underline"
                  >
                    기본
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveMas(SHORT_MA_PERIODS)}
                    className="cursor-pointer border-0 bg-transparent p-0 text-[10px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    단기
                  </button>
                </div>
              </div>
              <div className="flex flex-wrap gap-1 lg:grid lg:grid-cols-2">
                {requestedMas.length > activeMas.length && (
                  <span className="w-full text-[11px] text-[var(--text-muted)]">{activeBars.length}봉 기준 · 이력 부족 이평선 제외</span>
                )}
                {ALL_MA_PERIODS.map((period) => {
                  const on = activeMas.includes(period);
                  return (
                    <button
                      key={period}
                      type="button"
                      aria-pressed={on}
                      disabled={activeBars.length <= period}
                      title={activeBars.length <= period ? (period + 1) + '봉부터 표시' : undefined}
                      onClick={() => toggleMa(period)}
                      className={`inline-flex cursor-pointer disabled:cursor-not-allowed disabled:border-dashed disabled:border-[var(--border-strong)] items-center justify-center gap-1 rounded-[5px] border px-1.5 py-0.5 text-[11px] tabular ${
                        on
                          ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] font-semibold text-[var(--text-primary)]'
                          : 'border-transparent bg-transparent text-[var(--text-muted)] hover:bg-[var(--bg-surface)]'
                      }`}
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: MA_COLORS[period], opacity: on ? 1 : 0.35 }}
                        aria-hidden="true"
                      />
                      {period}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Group 3: Auxiliary Overlays & Sub-panes */}
            <div className="flex flex-wrap items-center gap-1 border-t border-[var(--border-subtle)]/70 pt-2 lg:flex-col lg:items-stretch">
              <div className="mr-1 text-[10.5px] font-bold tracking-wide text-[var(--text-muted)] lg:mb-0.5 lg:mr-0">
                보조 지표
              </div>
              {(
                [
                  ['RSI', showRsi, () => setShowRsi((v) => !v)],
                  ['MACD', showMacd, () => setShowMacd((v) => !v)],
                  ['볼린저', showBollinger, () => setShowBollinger((v) => !v)],
                  ['구름', showIchimoku, () => setShowIchimoku((v) => !v)],
                  ['매물대', showVolumeProfile, () => setShowVolumeProfile((v) => !v)],
                ] as readonly (readonly [string, boolean, () => void])[]
              ).map(([label, on, toggle]) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={on}
                  onClick={toggle}
                  className={`cursor-pointer rounded-[6px] border px-2 py-1 text-left text-[11.5px] font-medium ${
                    on
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <button type="button" className="w-full rounded-md bg-[var(--accent-soft)] px-3 py-2 text-xs font-semibold text-[var(--accent)] lg:hidden"
              onClick={() => {
                chartRef.current?.focus({ preventScroll: true });
                chartRef.current?.scrollIntoView({ block: 'start' });
              }}>
              적용한 차트 보기 ↑
            </button>
          </nav>

          <div ref={chartRef} tabIndex={-1} aria-label="기술적 분석 차트" className="min-w-0 flex-1 scroll-mt-56">
            <WorkbenchCandleCanvas
              bars={activeBars}
              decimals={decimals}
              height={expanded ? 540 : 440}
              rangeKey={rangeKey}
              timeframe={timeframe}
              logScale={logScale}
              activeMas={activeMas}
              maSeriesMap={maSeriesMap}
              channel={channel}
              ascendingLine={ascendingLine}
              descendingLine={descendingLine}
              priceLevels={tech?.levels ?? []}
              showLevels={showLevels}
              bollinger={bollinger}
              ichimoku={ichimoku}
              volumeProfile={volumeProfile}
              volumeSpikes={volumeSpikes}
              rsi={rsiAnalysis}
              macd={macd}
              showRsi={showRsi}
              showMacd={showMacd}
              closeOnly={isCloseOnly}
              onHoverBar={setHoverReadout}
              screenshotRef={screenshotRef}
            />
          </div>
        </div>

        {/* Collapsible Risk Stats & Year x Month Return Heatmap */}
        {riskMatrix ? (
          <div className="border-t border-[var(--border-subtle)] pt-3">
            <DisclosureCard
              title="선택 구간 리스크 · 일봉 이력의 월별 수익률"
              summary={`${riskMatrix.startDate} ~ ${riskMatrix.endDate} MDD ${riskMatrix.mddPct.toFixed(1)}% · 연율화 변동성 ${riskMatrix.annVolPct !== null ? `${riskMatrix.annVolPct.toFixed(1)}%` : '—'} · 전체 일봉 완료월 승률 ${riskMatrix.monthlyWinRatePct !== null ? `${riskMatrix.monthlyWinRatePct.toFixed(0)}%` : '—'} (${riskMatrix.totalMonths}개월)`}
              defaultOpen={false}
            >
              <div className="space-y-3">
                <p>월별 수익률은 보유한 일봉 이력에서 전월 말과 해당 월 말 종가를 비교합니다. 마지막 관측 월은 제외하고 12개월이 모두 있을 때만 연간 수익률을 표시합니다.</p>
                <div className="grid grid-cols-2 gap-2 tabular sm:grid-cols-5">
                  <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2.5">
                    <div className="text-[11px] text-[var(--text-muted)]">최대낙폭 (MDD)</div>
                    <div className="mt-0.5 text-[15px] font-bold text-[var(--status-bad)]">
                      {riskMatrix.mddPct.toFixed(1)}%
                    </div>
                    <div className="text-[10.5px] text-[var(--text-muted)]">
                      {riskMatrix.mddRecoveryBars !== null ? `${riskMatrix.mddRecoveryBars}봉 만에 회복` : '고점 회복 진행 중'}
                    </div>
                  </div>
                  <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2.5">
                    <div className="text-[11px] text-[var(--text-muted)]">기간 누적 / CAGR</div>
                    <div className="mt-0.5 text-[15px] font-bold text-[var(--text-primary)]">
                      <SignedPctText value={riskMatrix.totalReturnPct} decimals={1} />
                    </div>
                    <div className="text-[10.5px] text-[var(--text-muted)]">
                      CAGR {riskMatrix.cagrPct !== null ? `${riskMatrix.cagrPct > 0 ? '+' : ''}${riskMatrix.cagrPct.toFixed(1)}%` : '—'}
                    </div>
                  </div>
                  <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2.5">
                    <div className="text-[11px] text-[var(--text-muted)]">샤프 / 소르티노</div>
                    <div className="mt-0.5 text-[15px] font-bold text-[var(--text-primary)]">
                      {riskMatrix.sharpe !== null ? riskMatrix.sharpe.toFixed(2) : '—'}
                      {' / '}
                      {riskMatrix.sortino !== null ? riskMatrix.sortino.toFixed(2) : '—'}
                    </div>
                    <div className="text-[10.5px] text-[var(--text-muted)]">무위험 0% 기준 참고</div>
                  </div>
                  <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2.5">
                    <div className="text-[11px] text-[var(--text-muted)]">연율화 변동성</div>
                    <div className="mt-0.5 text-[15px] font-bold text-[var(--text-primary)]">
                      {riskMatrix.annVolPct !== null ? `${riskMatrix.annVolPct.toFixed(1)}%` : '—'}
                    </div>
                    <div className="text-[10.5px] text-[var(--text-muted)]">
                      일간 수익률 하위 5% 경계 {riskMatrix.var95DailyPct !== null ? `${riskMatrix.var95DailyPct.toFixed(1)}%` : '—'}
                    </div>
                  </div>
                  <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2.5">
                    <div className="text-[11px] text-[var(--text-muted)]">월간 상승 비율</div>
                    <div className="mt-0.5 text-[15px] font-bold text-[var(--text-primary)]">
                      {riskMatrix.monthlyWinRatePct !== null ? `${riskMatrix.monthlyWinRatePct.toFixed(1)}%` : '—'}
                    </div>
                    <div className="text-[10.5px] text-[var(--text-muted)]">완료월 {riskMatrix.totalMonths}개월 기준</div>
                  </div>
                </div>

                {riskMatrix.years.length > 0 ? (
                  <div tabIndex={0} className="overflow-x-auto">
                    <table className="w-full min-w-[620px] border-collapse text-[11.5px] tabular">
                      <thead>
                        <tr className="border-b border-[var(--border-subtle)] text-[var(--text-muted)]">
                          <th className="py-1.5 pr-2 text-left font-semibold">연도</th>
                          {Array.from({ length: 12 }, (_, idx) => (
                            <th key={idx} className="px-1 py-1.5 text-center font-medium">
                              {idx + 1}월
                            </th>
                          ))}
                          <th className="py-1.5 pl-2 text-right font-semibold">연간</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {riskMatrix.years.map((yr) => (
                          <tr key={yr.year}>
                            <td className="py-1.5 pr-2 font-mono font-bold text-[var(--text-primary)]">{yr.year}</td>
                            {yr.months.map((val, mIdx) => {
                              const intensity = val === null ? 0 : Math.min(1, Math.abs(val) / 14);
                              const bgStyle =
                                val === null
                                  ? undefined
                                  : val > 0
                                    ? { backgroundColor: `color-mix(in srgb, var(--dir-up) ${Math.round(8 + intensity * 26)}%, transparent)` }
                                    : val < 0
                                      ? { backgroundColor: `color-mix(in srgb, var(--dir-down) ${Math.round(8 + intensity * 26)}%, transparent)` }
                                      : undefined;
                              return (
                                <td
                                  key={mIdx}
                                  style={bgStyle}
                                  className="px-1 py-1.5 text-center font-medium text-[var(--text-primary)]"
                                >
                                  {val !== null ? `${val > 0 ? '+' : ''}${val.toFixed(1)}` : '—'}
                                </td>
                              );
                            })}
                            <td className="py-1.5 pl-2 text-right font-bold">
                              <SignedPctText value={yr.annualPct} decimals={1} className="text-[11.5px]" />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </div>
            </DisclosureCard>
          </div>
        ) : null}
      </section>

      {/* 5. Right Diagnostic Sidebar (3-Line Structure Diagnosis + Key Metrics + AI Sync) */}
      {!expanded ? (
        <aside className="aio-card flex flex-col gap-3.5 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">구조 진단 · 기술적 위치</h3>
            {onAskAi && activeBars.length > 0 ? (
              <button
                type="button"
                onClick={handleAskAiWithChartContext}
                className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)]"
              >
                AI 차트 해설
              </button>
            ) : null}
          </div>

          {/* Factual 3-line structure diagnosis */}
          {structureDiagnosis.length > 0 ? (
            <div className="flex flex-col gap-2" aria-label="구조 진단 체크리스트">
              {structureDiagnosis.map((item) => (
                <div
                  key={item.id}
                  className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/75 p-2.5"
                >
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <span className="text-[12px] font-bold text-[var(--text-primary)]">{item.title}</span>
                    <StatusBadge
                      tone={item.status === 'pass' ? 'good' : item.status === 'warn' ? 'warn' : 'muted'}
                      className="px-1.5 py-0 text-[10px]"
                    >
                      {item.status === 'pass' ? '양호' : item.status === 'warn' ? '주의' : '참고'}
                    </StatusBadge>
                  </div>
                  <p className="m-0 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
                    {item.detail}
                  </p>
                </div>
              ))}
            </div>
          ) : null}

          {/* Core technical metrics table */}
          {tech ? (
            <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] pt-2 text-[12.5px]">
              {[
                {
                  label: '일봉 추세',
                  val: tech.trend ? (
                    <StatusBadge tone={axisStateToTone(tech.trend.tone)}>{tech.trend.label}</StatusBadge>
                  ) : (
                    '—'
                  ),
                },
                {
                  label: '일봉 이동평균 배열',
                  val: tech.alignment ? (
                    <StatusBadge
                      tone={tech.alignment === 'up' ? 'good' : tech.alignment === 'down' ? 'bad' : 'muted'}
                    >
                      {MA_ORDER_LABEL[tech.alignment]}
                    </StatusBadge>
                  ) : (
                    '—'
                  ),
                },
                { label: '50일선 괴리', val: <SignedPctText value={tech.vs50} decimals={1} /> },
                { label: '200일선 괴리', val: <SignedPctText value={tech.vs200} decimals={1} /> },
                {
                  label: '이격도 (ADR 배수)',
                  val:
                    tech.ext50 !== null ? (
                      <span className={Math.abs(tech.ext50) >= 4 ? 'text-[var(--status-warn)]' : ''}>
                        {tech.ext50 > 0 ? '+' : ''}
                        {tech.ext50.toFixed(1)}x
                      </span>
                    ) : (
                      '—'
                    ),
                },
                {
                  label: 'RSI (14)',
                  val:
                    (rsiAnalysis.latest ?? tech.rsi) !== null ? (
                      <span
                        className={
                          (rsiAnalysis.latest ?? tech.rsi)! >= 70
                            ? 'text-[var(--status-warn)]'
                            : (rsiAnalysis.latest ?? tech.rsi)! <= 30
                              ? 'text-[var(--accent)]'
                              : ''
                        }
                      >
                        {(rsiAnalysis.latest ?? tech.rsi)!.toFixed(1)}
                      </span>
                    ) : (
                      '—'
                    ),
                },
                {
                  label: '거래량 (20봉 평균 대비)',
                  val:
                    volumeSpikes.latestMultiple !== null
                      ? `${volumeSpikes.latestMultiple.toFixed(2)}배`
                      : '—',
                },
                ...(adxResult
                  ? [
                      {
                        label: 'ADX (14) 추세 강도',
                        val: (
                          <span>
                            {adxResult.adx.toFixed(1)}{' '}
                            <span className="text-[11px] font-normal text-[var(--text-secondary)]">
                              ({adxResult.strengthLabel} · {adxResult.directionLabel})
                            </span>
                          </span>
                        ),
                      },
                    ]
                  : []),
                ...(squeezeResult
                  ? [
                      {
                        label: '변동성 스퀴즈 (BB/KC)',
                        val: (
                          <StatusBadge
                            tone={
                              squeezeResult.isSqueezing
                                ? 'warn'
                                : squeezeResult.recentlyReleased
                                  ? 'accent'
                                  : 'muted'
                            }
                          >
                            {squeezeResult.label}
                          </StatusBadge>
                        ),
                      },
                    ]
                  : []),
                ...(obvResult
                  ? [
                      {
                        label: 'OBV 수급 (20봉)',
                        val: (
                          <StatusBadge
                            tone={
                              obvResult.trend === 'inflow'
                                ? 'good'
                                : obvResult.trend === 'outflow'
                                  ? 'bad'
                                  : 'muted'
                            }
                          >
                            {obvResult.label}
                          </StatusBadge>
                        ),
                      },
                    ]
                  : []),
                {
                  label: 'VCP 단계',
                  val: tech.vcp ? (
                    <StatusBadge tone={tech.vcp.vcpScore >= 60 ? 'good' : 'muted'}>
                      {VCP_STAGE_KO[tech.vcp.vcpStage] ?? tech.vcp.vcpStage} ({tech.vcp.vcpScore}점)
                    </StatusBadge>
                  ) : rowMatch?.vcpScore !== null && rowMatch?.vcpScore !== undefined ? (
                    <StatusBadge tone={rowMatch.vcpScore >= 60 ? 'good' : 'muted'}>
                      점수 {Math.round(rowMatch.vcpScore)}점
                    </StatusBadge>
                  ) : (
                    '—'
                  ),
                },
                {
                  label: '52주 고가 / 저가',
                  val:
                    tech.range52?.high != null
                      ? `${fmtVal(tech.range52.high)} / ${tech.range52.low != null ? fmtVal(tech.range52.low) : '—'}`
                      : '—',
                },
                {
                  label: '52주 고점 대비',
                  val: <SignedPctText value={tech.range52?.pctFromHigh} decimals={1} />,
                },
              ].map((item) => (
                <div key={item.label} className="flex items-center justify-between gap-2 py-2 first:pt-0 last:pb-0">
                  <span className="text-[var(--text-secondary)]">{item.label}</span>
                  <span className="tabular font-semibold text-[var(--text-primary)]">{item.val}</span>
                </div>
              ))}
            </div>
          ) : structureDiagnosis.length === 0 ? (
            <p className="m-0 text-[12px] text-[var(--text-muted)]">
              기술적 위치를 계산할 가격 이력이 부족합니다.
            </p>
          ) : null}
        </aside>
      ) : null}
    </div>
  );
}
