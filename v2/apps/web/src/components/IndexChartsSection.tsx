import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Search } from 'lucide-react';
import {
  asIsoDay,
  type ColumnarHistory,
  type IndexCard,
  type MarketCode,
  type OhlcvBar,
  type ScreenerStockRow,
  type ScreenReading,
  type SnapshotManifest,
} from '@aio/contracts';
import { classifyTrend, MA_ORDER_LABEL, maOrder, smaSeries } from '@aio/domain';
import { isValidExactTicker } from '@/data/chart-history';
import { useStockDossier } from '@/data/hooks';
import { StockChartWorkbench } from './charts/StockChartWorkbench';
import type { ChartAiContextPayload } from './charts/chart-workbench-types';
import type { LineSeriesPoint } from './charts/CandleChart';
import { SectionReadingCard } from './SectionReadingCard';
import { axisStateToTone, SignedPctText, StatusBadge } from './StatusBadge';
import { formatNumber, formatPrice, formatShortDate } from '@/lib/format';

interface IndexChartsSectionProps {
  readonly selectedSymbol?: string | null;
  readonly onSelectSymbol?: (symbol: string) => void;
  readonly indexCards: readonly IndexCard[];
  readonly history: ColumnarHistory | null;
  readonly manifest?: SnapshotManifest | null;
  readonly screenerRows?: readonly ScreenerStockRow[];
  readonly reading: ScreenReading | undefined;
  readonly onAskAi?: (section?: string, prompt?: string, extra?: ChartAiContextPayload) => void;
}

interface QuickInstrument {
  readonly symbol: string;
  readonly label: string;
  readonly market: MarketCode;
  readonly group: 'etf' | 'leader';
}

const MARKET_QUICK_INSTRUMENTS: readonly QuickInstrument[] = [
  { symbol: 'SPY', label: 'SPY', market: 'US', group: 'etf' },
  { symbol: 'QQQ', label: 'QQQ', market: 'US', group: 'etf' },
  { symbol: 'SOXX', label: 'SOXX', market: 'US', group: 'etf' },
  { symbol: 'IWM', label: 'IWM', market: 'US', group: 'etf' },
  { symbol: 'TLT', label: 'TLT', market: 'US', group: 'etf' },
  { symbol: 'GLD', label: 'GLD', market: 'US', group: 'etf' },
  { symbol: 'NVDA', label: 'NVDA', market: 'US', group: 'leader' },
  { symbol: 'AAPL', label: 'AAPL', market: 'US', group: 'leader' },
  { symbol: 'MSFT', label: 'MSFT', market: 'US', group: 'leader' },
  { symbol: 'GOOGL', label: 'GOOGL', market: 'US', group: 'leader' },
  { symbol: 'AMZN', label: 'AMZN', market: 'US', group: 'leader' },
  { symbol: 'META', label: 'META', market: 'US', group: 'leader' },
  { symbol: 'AVGO', label: 'AVGO', market: 'US', group: 'leader' },
  { symbol: 'TSLA', label: 'TSLA', market: 'US', group: 'leader' },
  { symbol: 'TSM', label: 'TSM', market: 'US', group: 'leader' },
  { symbol: '005930.KS', label: '삼성전자', market: 'KR', group: 'leader' },
  { symbol: '000660.KS', label: 'SK하이닉스', market: 'KR', group: 'leader' },
];

function resolveIndexHistoryKey(symbol: string, referenceProduct: string): string {
  const s = symbol.toUpperCase();
  if (s === '^GSPC' || s === 'SPX') return 'spx';
  if (s === '^NDX' || s === 'NDX') return 'ndx';
  if (s === '^SOX' || s === 'SOX') return 'sox';
  if (s === '^RUT' || s === 'RUT') return 'rut';
  if (s === 'RSP') return 'rsp';
  if (s === '^KS11' || s === 'KOSPI') return 'kospi';
  if (s === '^KQ11' || s === 'KOSDAQ') return 'kosdaq';
  if (s === '^IXIC' || s === 'IXIC') return 'nasdaq';
  if (s === '^DJI' || s === 'DJI') return 'dow';
  return referenceProduct.split(/\s+/)[0]?.toLowerCase() ?? '';
}

function resolveEtfProxySymbol(symbol: string): string | null {
  const s = symbol.toUpperCase();
  if (s === '^GSPC' || s === 'SPX') return 'SPY';
  if (s === '^NDX' || s === 'NDX') return 'QQQ';
  if (s === '^SOX' || s === 'SOX') return 'SOXX';
  if (s === '^RUT' || s === 'RUT') return 'IWM';
  if (s === 'RSP') return 'RSP';
  return null;
}

function findSwingSupportResistance(pts: readonly LineSeriesPoint[], span = 5): {
  support: number | null;
  resistance: number | null;
} {
  if (pts.length < span * 2 + 5) return { support: null, resistance: null };
  const lastClose = pts.at(-1)!.value;
  const lows: number[] = [];
  const highs: number[] = [];
  for (let i = span; i < pts.length - span; i += 1) {
    const val = pts[i]!.value;
    let isHigh = true;
    let isLow = true;
    for (let k = i - span; k <= i + span; k += 1) {
      if (k === i) continue;
      const other = pts[k]!.value;
      if (k < i) {
        if (other > val) isHigh = false;
        if (other < val) isLow = false;
      } else {
        if (other >= val) isHigh = false;
        if (other <= val) isLow = false;
      }
      if (!isHigh && !isLow) break;
    }
    if (isLow) lows.push(val);
    if (isHigh) highs.push(val);
  }
  const support = lows.filter((v) => v < lastClose).sort((a, b) => b - a)[0] ?? null;
  const resistance = highs.filter((v) => v > lastClose).sort((a, b) => a - b)[0] ?? null;
  return { support, resistance };
}

function buildOneLineSummary(params: {
  readonly name: string;
  readonly vs20: number | null;
  readonly vs50: number | null;
  readonly vs200: number | null;
  readonly alignment: 'up' | 'down' | 'mixed' | null;
  readonly fromHigh: number | null;
  readonly supportGapPct: number | null;
  readonly resistanceGapPct: number | null;
}): string {
  const parts: string[] = [];
  if (params.vs200 !== null && params.vs50 !== null) {
    if (params.vs50 >= 0 && params.vs200 >= 0) parts.push('중·장기 이평선 위 안정 구간');
    else if (params.vs50 >= 0 && params.vs200 < 0) parts.push('200일선 아래에서 50일선 회복 반등 시도');
    else if (params.vs50 < 0 && params.vs200 >= 0) parts.push('장기 추세 유지 속 단기 숨 고르기 조정');
    else parts.push('50·200일선 모두 하회해 추세 회복 확인 대기');
  } else if (params.vs20 !== null) {
    parts.push(params.vs20 >= 0 ? '20일선 상회' : '20일선 하회');
  }
  if (params.alignment) {
    parts.push(`이평 배열 ${MA_ORDER_LABEL[params.alignment]}`);
  }
  if (params.fromHigh !== null && params.fromHigh <= -20) {
    parts.push(`52주 고점 대비 ${params.fromHigh.toFixed(1)}% 약세권`);
  }
  if (params.supportGapPct !== null && params.resistanceGapPct !== null) {
    parts.push(`지지 ${params.supportGapPct.toFixed(1)}% / 저항 +${params.resistanceGapPct.toFixed(1)}%`);
  }
  return parts.length > 0 ? parts.join(' · ') : `${params.name} 종가 기준 추이입니다.`;
}

function closePointsToFallbackBars(pts: readonly LineSeriesPoint[]): OhlcvBar[] {
  const out: OhlcvBar[] = [];
  for (const p of pts) {
    const iso = asIsoDay(p.time);
    if (!iso) continue;
    out.push({
      time: iso,
      open: p.value,
      high: p.value,
      low: p.value,
      close: p.value,
      volume: 0,
    });
  }
  return out;
}

export function IndexChartsSection({
  selectedSymbol,
  onSelectSymbol,
  indexCards,
  history,
  manifest = null,
  screenerRows = [],
  reading,
  onAskAi,
}: IndexChartsSectionProps) {
  const [localSymbol, setLocalSymbol] = useState<string | null>(null);
  const [tickerInput, setTickerInput] = useState('');
  const [tickerError, setTickerError] = useState<string | null>(null);
  const workbenchAnchorRef = useRef<HTMLElement | null>(null);

  const analyzedCards = useMemo(() => {
    return indexCards.map((card) => {
      const seriesKey = resolveIndexHistoryKey(card.symbol, card.referenceProduct);
      const col = history?.series[seriesKey];
      const allPts: LineSeriesPoint[] = [];
      if (history && col) {
        for (let i = 0; i < history.dates.length; i += 1) {
          const d = history.dates[i];
          const v = col[i];
          if (!d || typeof v !== 'number' || !Number.isFinite(v)) continue;
          const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
          if (dow === 0 || dow === 6) continue;
          if (card.asOf && d > card.asOf) continue;
          allPts.push({ time: d, value: v });
        }
      }

      const closes = allPts.map((p) => p.value);
      const ma20All = smaSeries(closes, 20);
      const ma50All = smaSeries(closes, 50);
      const ma200All = smaSeries(closes, 200);

      const lastClose = closes.at(-1) ?? card.close;
      const lastMa20 = ma20All.at(-1) ?? null;
      const lastMa50 = ma50All.at(-1) ?? null;
      const lastMa200 = ma200All.at(-1) ?? null;
      const pctVs = (ma: number | null) =>
        ma !== null && ma > 0 ? ((lastClose - ma) / ma) * 100 : null;

      const vs20 = pctVs(lastMa20);
      const vs50 = pctVs(lastMa50);
      const vs200 = pctVs(lastMa200);
      const alignment = maOrder([lastClose, lastMa20, lastMa50, lastMa200]);
      const trend = classifyTrend({ vs50, vs200, positionOnly: true });
      const { support, resistance } = findSwingSupportResistance(allPts.slice(-180));
      const supportGapPct = support !== null && lastClose > 0 ? ((support - lastClose) / lastClose) * 100 : null;
      const resistanceGapPct = resistance !== null && lastClose > 0 ? ((resistance - lastClose) / lastClose) * 100 : null;
      const summaryLine = buildOneLineSummary({
        name: card.name,
        vs20,
        vs50,
        vs200,
        alignment,
        fromHigh: card.pctFrom52wHigh,
        supportGapPct,
        resistanceGapPct,
      });

      return {
        card,
        seriesKey,
        allPts,
        fallbackBars: closePointsToFallbackBars(allPts),
        vs20,
        vs50,
        vs200,
        alignment,
        trend,
        support,
        resistance,
        supportGapPct,
        resistanceGapPct,
        summaryLine,
      };
    });
  }, [history, indexCards]);

  const rowsBySymbol = useMemo(() => {
    const map = new Map<string, ScreenerStockRow>();
    for (const r of screenerRows) {
      map.set(r.symbol.toUpperCase(), r);
    }
    return map;
  }, [screenerRows]);

  const activeSymbol = useMemo(() => {
    const raw = (selectedSymbol ?? localSymbol ?? '').trim().toUpperCase();
    if (raw) {
      const idxHit = analyzedCards.find((a) => a.card.symbol.toUpperCase() === raw);
      if (idxHit) return idxHit.card.symbol;
      if (isValidExactTicker(raw)) return raw;
    }
    return analyzedCards[0]?.card.symbol ?? '^GSPC';
  }, [analyzedCards, localSymbol, selectedSymbol]);

  const selectInstrument = (sym: string, scrollToChart = false) => {
    const clean = sym.trim().toUpperCase();
    if (!clean) return;
    setTickerError(null);
    setLocalSymbol(clean);
    onSelectSymbol?.(clean);
    if (scrollToChart) {
      workbenchAnchorRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleTickerSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = tickerInput.trim().toUpperCase();
    if (!clean) return;
    if (!isValidExactTicker(clean)) {
      setTickerError('정확한 티커만 입력할 수 있습니다 (예: ^GSPC, SPY, NVDA, 005930.KS).');
      return;
    }
    selectInstrument(clean, true);
    setTickerInput('');
  };

  const activeIndex = useMemo(
    () => analyzedCards.find((a) => a.card.symbol.toUpperCase() === activeSymbol.toUpperCase()) ?? null,
    [activeSymbol, analyzedCards],
  );

  const activeQuick = useMemo(
    () => MARKET_QUICK_INSTRUMENTS.find((q) => q.symbol.toUpperCase() === activeSymbol.toUpperCase()) ?? null,
    [activeSymbol],
  );

  const activeRowMatch = useMemo(
    () => (!activeIndex ? rowsBySymbol.get(activeSymbol.toUpperCase()) ?? null : null),
    [activeIndex, activeSymbol, rowsBySymbol],
  );

  // Load published stock shard (real recentBars OHLCV) when a non-index bellwether stock is chosen
  const snapshotId = manifest?.snapshotId ?? null;
  const stockShardEntry = !activeIndex ? manifest?.files[`stocks/${activeSymbol.toUpperCase()}.json`] : null;
  const hasPublishedShard =
    Boolean(stockShardEntry) && stockShardEntry?.path === `snapshots/${snapshotId}/stocks/${activeSymbol.toUpperCase()}.json`;
  const stockDossier = useStockDossier(hasPublishedShard ? snapshotId : null, hasPublishedShard ? activeSymbol : null);

  // Also check if history.json carries a close-only series for ETF quick symbols (e.g. SOXX, TLT, RSP)
  const historyFallbackForNonIndex = useMemo<OhlcvBar[]>(() => {
    if (activeIndex || !history) return [];
    // history.json also contains rates, spreads and sentiment, not a ticker registry.
    if (activeQuick?.group !== 'etf' && !['RSP', 'SMH', 'XLP', 'XLU', 'XLV'].includes(activeSymbol)) return [];
    const key = activeSymbol.toLowerCase();
    const col = history.series[key];
    if (!col) return [];
    const pts: LineSeriesPoint[] = [];
    for (let i = 0; i < history.dates.length; i += 1) {
      const d = history.dates[i];
      const v = col[i];
      if (!d || typeof v !== 'number' || !Number.isFinite(v)) continue;
      const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
      if (dow === 0 || dow === 6) continue;
      pts.push({ time: d, value: v });
    }
    return closePointsToFallbackBars(pts);
  }, [activeIndex, activeQuick, activeSymbol, history]);

  const activeMarket: MarketCode = activeIndex
    ? activeIndex.card.market
    : activeRowMatch?.market ??
      activeQuick?.market ??
      (activeSymbol.endsWith('.KS') || activeSymbol.endsWith('.KQ') ? 'KR' : 'US');

  const isPureIndex = Boolean(activeIndex && activeIndex.card.symbol.startsWith('^'));
  const activeDecimals = activeMarket === 'KR' && !isPureIndex ? 0 : 2;
  const activeTitle = activeIndex
    ? activeIndex.card.name
    : activeRowMatch?.name && activeRowMatch.name !== activeSymbol
      ? `${activeSymbol} · ${activeRowMatch.name}`
      : activeQuick && activeQuick.label !== activeQuick.symbol
        ? `${activeQuick.label} (${activeQuick.symbol})`
        : activeSymbol;

  const fallbackBars = activeIndex
    ? activeIndex.fallbackBars
    : stockDossier.data?.recentBars.length
      ? stockDossier.data.recentBars
      : historyFallbackForNonIndex;

  const fallbackCloseOnly = Boolean(
    activeIndex || (!stockDossier.data?.recentBars.length && historyFallbackForNonIndex.length > 0),
  );

  const etfProxy = activeIndex ? resolveEtfProxySymbol(activeIndex.card.symbol) : null;

  return (
    <div className="flex flex-col gap-4">
      {/* 1. Market Index Selector Strip (9 Key Benchmarks) */}
      <section className="aio-card space-y-3 p-4" aria-label="대표 지수 및 대표 종목 선택">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
              대표 지수 · 대표 종목 원클릭 차트 워크벤치
            </h2>
            <p className="mt-0.5 mb-0 text-[12px] text-[var(--text-muted)]">
              지수나 대표 종목을 선택하면 채널·추세선·이평·RSI·MACD·볼린저·구름·매물대·ADX·스퀴즈·리스크 히트맵을 즉시 적용해 분석합니다.
            </p>
          </div>
          <form onSubmit={handleTickerSubmit} className="flex items-center gap-1.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" aria-hidden="true" />
              <input
                type="text"
                value={tickerInput}
                onChange={(e) => {
                  setTickerInput(e.target.value);
                  if (tickerError) setTickerError(null);
                }}
                placeholder="티커 직접 입력 (예: ^GSPC, AMD)"
                aria-label="차트 분석할 정확한 티커 입력"
                className="h-8 w-[200px] rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-8 pr-2.5 font-mono text-[12px] text-[var(--text-primary)] placeholder:font-sans placeholder:text-[var(--text-muted)]"
              />
            </div>
            <button
              type="submit"
              className="h-8 cursor-pointer rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-2.5 text-[12px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              불러오기
            </button>
          </form>
        </div>

        {tickerError ? (
          <div className="rounded-[var(--radius-control)] border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] px-3 py-1.5 text-[11.5px] text-[var(--status-warn)]">
            {tickerError}
          </div>
        ) : null}

        {/* 9 Benchmark Index Quick Cards */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9" role="list" aria-label="시장 대표 지수 목록">
          {analyzedCards.map((item) => {
            const selected = activeIndex?.card.symbol === item.card.symbol;
            const above50 = item.vs50 !== null ? item.vs50 >= 0 : null;
            return (
              <button
                key={item.card.symbol}
                type="button"
                aria-pressed={selected}
                onClick={() => selectInstrument(item.card.symbol)}
                className={`flex cursor-pointer flex-col items-start gap-1 rounded-[var(--radius-control)] border px-2.5 py-2 text-left transition-colors ${
                  selected
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] shadow-xs'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]/70'
                }`}
              >
                <div className="flex w-full items-center justify-between gap-1">
                  <span className={`truncate text-[12px] font-bold ${selected ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'}`}>
                    {item.card.name}
                  </span>
                  {above50 !== null ? (
                    <span
                      title={above50 ? '50일선 상회' : '50일선 하회'}
                      className="h-1.5 w-1.5 shrink-0 rounded-full"
                      style={{ backgroundColor: above50 ? 'var(--status-good)' : 'var(--status-warn)' }}
                    />
                  ) : null}
                </div>
                <div className="tabular flex w-full items-baseline justify-between gap-1">
                  <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">
                    {formatNumber(item.card.close, item.card.close >= 1000 ? 0 : 2)}
                  </span>
                  <SignedPctText value={item.card.change1dPct} decimals={2} className="text-[11px]" />
                </div>
              </button>
            );
          })}
        </div>

        {/* Core ETFs & Bellwether Leaders Quick Row */}
        <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--border-subtle)] pt-2.5 text-[11.5px]">
          <span className="mr-1 font-semibold text-[var(--text-muted)]">핵심 ETF</span>
          {MARKET_QUICK_INSTRUMENTS.filter((q) => q.group === 'etf').map((q) => {
            const on = activeSymbol.toUpperCase() === q.symbol.toUpperCase();
            return (
              <button
                key={q.symbol}
                type="button"
                aria-pressed={on}
                onClick={() => selectInstrument(q.symbol)}
                className={`cursor-pointer rounded-[var(--radius-pill)] border px-2 py-0.5 font-mono text-[11px] font-semibold ${
                  on
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)]'
                }`}
              >
                {q.label}
              </button>
            );
          })}
          <span className="ml-2 mr-1 font-semibold text-[var(--text-muted)]">대표 종목</span>
          {MARKET_QUICK_INSTRUMENTS.filter((q) => q.group === 'leader').map((q) => {
            const on = activeSymbol.toUpperCase() === q.symbol.toUpperCase();
            return (
              <button
                key={q.symbol}
                type="button"
                aria-pressed={on}
                onClick={() => selectInstrument(q.symbol)}
                className={`cursor-pointer rounded-[var(--radius-pill)] border px-2 py-0.5 text-[11px] font-semibold ${
                  on
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)]'
                }`}
              >
                {q.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* 2. Centerpiece Full-Width Interactive Chart Workbench */}
      <section ref={workbenchAnchorRef} aria-label="대표 지수 차트">
        <article className="flex flex-col gap-3">
          {/* Active Instrument Context Header */}
          <div className="aio-card flex flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-5">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="m-0 text-[18px] font-bold text-[var(--text-primary)]">{activeTitle}</h3>
                <span className="rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-secondary)]">
                  {activeSymbol}
                </span>
                {activeMarket === 'KR' ? (
                  <StatusBadge tone="accent" className="px-1.5 py-0 text-[10px]">한국</StatusBadge>
                ) : null}
                {activeIndex?.trend ? (
                  <StatusBadge tone={axisStateToTone(activeIndex.trend.tone)} className="px-1.5 py-0 text-[10.5px]">
                    {activeIndex.trend.label}
                  </StatusBadge>
                ) : null}
                {activeIndex?.alignment ? (
                  <StatusBadge
                    tone={activeIndex.alignment === 'up' ? 'good' : activeIndex.alignment === 'down' ? 'bad' : 'muted'}
                    className="px-1.5 py-0 text-[10.5px]"
                  >
                    {MA_ORDER_LABEL[activeIndex.alignment]}
                  </StatusBadge>
                ) : null}
              </div>
              {activeIndex ? (
                <p className="m-0 text-[12px] text-[var(--text-secondary)]">
                  {formatShortDate(activeIndex.card.asOf)} 종가 기준 · {activeIndex.summaryLine}
                </p>
              ) : activeRowMatch ? (
                <p className="m-0 text-[12px] text-[var(--text-secondary)]">
                  {formatShortDate(activeRowMatch.asOf)} 종가 기준 · 50일선{' '}
                  <SignedPctText value={activeRowMatch.vs50} decimals={1} /> · 200일선{' '}
                  <SignedPctText value={activeRowMatch.vs200} decimals={1} />
                </p>
              ) : (
                <p className="m-0 text-[12px] text-[var(--text-secondary)]">
                  {activeSymbol} 다년 일봉·주봉·월봉 차트 워크벤치
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-4">
              {activeIndex ? (
                <div className="tabular flex items-baseline gap-3">
                  <div className="text-right">
                    <div className="kpi-num text-[22px] font-bold text-[var(--text-primary)]">
                      {isPureIndex
                        ? formatNumber(activeIndex.card.close, 2)
                        : formatPrice(activeIndex.card.close, activeMarket)}
                    </div>
                    <div className="flex items-center justify-end gap-2 text-[11.5px] text-[var(--text-secondary)]">
                      <SignedPctText value={activeIndex.card.change1dPct} />
                      <span>5D <SignedPctText value={activeIndex.card.change5dPct} decimals={1} /></span>
                      <span>20D <SignedPctText value={activeIndex.card.change20dPct} decimals={1} /></span>
                    </div>
                  </div>
                </div>
              ) : activeRowMatch?.price != null ? (
                <div className="tabular text-right">
                  <div className="kpi-num text-[22px] font-bold text-[var(--text-primary)]">
                    {formatPrice(activeRowMatch.price, activeMarket)}
                  </div>
                  <div className="flex items-center justify-end gap-2 text-[11.5px] text-[var(--text-secondary)]">
                    <SignedPctText value={activeRowMatch.ret1d} />
                    <span>1M <SignedPctText value={activeRowMatch.ret1m} decimals={1} /></span>
                  </div>
                </div>
              ) : null}

              {!activeIndex ? (
                <Link
                  to={`/stock/${encodeURIComponent(activeSymbol)}?tab=overview`}
                  className="inline-flex items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-[12px] font-semibold text-[var(--accent)] no-underline hover:bg-[var(--accent-soft)]"
                >
                  종목 상세·재무 보기
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              ) : etfProxy ? (
                <button
                  type="button"
                  onClick={() => selectInstrument(etfProxy)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-[12px] font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)]"
                >
                  대응 ETF ({etfProxy}) 차트 보기
                </button>
              ) : null}
            </div>
          </div>

          {/* Full Interactive One-Click Technical Chart Workbench */}
          <StockChartWorkbench
            key={activeSymbol}
            symbol={activeSymbol}
            market={activeMarket}
            decimals={activeDecimals}
            fallbackBars={fallbackBars}
            rowMatch={activeRowMatch}
            isIndex={isPureIndex}
            fallbackCloseOnly={fallbackCloseOnly}
            onAskAi={onAskAi}
          />
        </article>
      </section>

      {/* 3. Verified AI Technical Reading for Indices */}
      {reading?.status === 'verified' ? (
        <SectionReadingCard
          title="대표 지수 차트 AI 기술적 판독"
          paragraphs={reading.text.split(/\n+/).filter(Boolean)}
          onAskAi={
            onAskAi
              ? () =>
                  onAskAi(
                    'charts',
                    '현재 S&P 500·나스닥 100·반도체·러셀 2000의 이동평균선 위치와 지지·저항 돌파 확인 조건을 비교해 줘',
                  )
              : undefined
          }
        />
      ) : null}

      {/* 4. Interactive Cross-Confirmation Summary Table (click any row to load into workbench) */}
      <section className="aio-card p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">지수 기술적 교차 확인표</h3>
          <span className="text-[11.5px] text-[var(--text-muted)]">
            행을 클릭하면 위 차트 워크벤치에서 해당 지수를 바로 분석합니다.
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] border-collapse text-[12.5px] tabular">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-left text-[11.5px] text-[var(--text-secondary)]">
                <th className="whitespace-nowrap py-2 pr-3 font-semibold">지수</th>
                <th className="whitespace-nowrap px-2 py-2 font-semibold">추세 판정</th>
                <th className="whitespace-nowrap px-2 py-2 font-semibold">이평 배열</th>
                <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">종가</th>
                <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">1D</th>
                <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">MA20 괴리</th>
                <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">MA50 괴리</th>
                <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">MA200 괴리</th>
                <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">지지 / 저항</th>
                <th className="whitespace-nowrap pl-2 py-2 text-right font-semibold">52주 고점 대비</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {analyzedCards.map((item) => {
                const isSelected = activeIndex?.card.symbol === item.card.symbol;
                return (
                  <tr
                    key={item.card.symbol}
                    onClick={() => selectInstrument(item.card.symbol, true)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? 'bg-[var(--accent-soft)]/70' : 'hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    <td className="py-2 pr-3 font-semibold text-[var(--text-primary)]">
                      <span className={isSelected ? 'text-[var(--accent)]' : ''}>{item.card.name}</span>
                    </td>
                    <td className="px-2 py-2">
                      {item.trend ? (
                        <StatusBadge tone={axisStateToTone(item.trend.tone)} className="px-1.5 py-0 text-[10.5px]">
                          {item.trend.label}
                        </StatusBadge>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="px-2 py-2 text-[var(--text-secondary)]">
                      {item.alignment ? MA_ORDER_LABEL[item.alignment] : '—'}
                    </td>
                    <td className="px-2 py-2 text-right font-semibold">{formatNumber(item.card.close, 2)}</td>
                    <td className="px-2 py-2 text-right">
                      <SignedPctText value={item.card.change1dPct} />
                    </td>
                    <td className="px-2 py-2 text-right">
                      <SignedPctText value={item.vs20} decimals={1} />
                    </td>
                    <td className="px-2 py-2 text-right">
                      <SignedPctText value={item.vs50} decimals={1} />
                    </td>
                    <td className="px-2 py-2 text-right">
                      <SignedPctText value={item.vs200} decimals={1} />
                    </td>
                    <td className="px-2 py-2 text-right text-[var(--text-secondary)]">
                      {item.support !== null ? formatNumber(item.support, 0) : '—'} /{' '}
                      {item.resistance !== null ? formatNumber(item.resistance, 0) : '—'}
                    </td>
                    <td
                      className={`pl-2 py-2 text-right ${
                        item.card.pctFrom52wHigh !== null && item.card.pctFrom52wHigh <= -20
                          ? 'font-semibold text-[var(--status-warn)]'
                          : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      {item.card.pctFrom52wHigh !== null ? `${item.card.pctFrom52wHigh.toFixed(1)}%` : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
