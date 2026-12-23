import { pagePanel, pageTab } from '@/components/page-tabs';
import { briefSummary } from '../data/brief-summary';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, ExternalLink, Plus, Search, SlidersHorizontal, Star } from 'lucide-react';
import type { DailyBrief, ScreenerSnapshot } from '@aio/contracts';
import { diffScreenRuns, runScreen } from '@aio/domain';
import type { DataResource } from '@/data/hooks';
import { DataBoundary } from '@/components/DataBoundary';
import { MarketCheckpointsCard } from '@/components/MarketCheckpointsCard';
import { MarketFlowMap } from '@/components/MarketFlowMap';
import { ScenarioBoard } from '@/components/ScenarioBoard';
import { SectionReadingCard } from '@/components/SectionReadingCard';
import { WeeklyCalendarBoard } from '@/components/WeeklyCalendarBoard';
import { SparklineSvg } from '@/components/charts/SparklineSvg';
import {
  axisStateToTone,
  SignedPctText,
  StatusBadge,
  verdictToTone,
} from '@/components/StatusBadge';
import {
  AXIS_NAME_KO,
  categoryLabelKo,
  DIFF_WHY_KO,
  formatFullDate,
  formatNumber,
  formatPrice,
  formatShortDate,
  isRealStockSymbol,
} from '@/lib/format';
import { DEFAULT_PRESETS } from '@/lib/screener-presets';
import { catalystLabel } from '@/lib/catalyst-time';
import { useVaultStore } from '@/store/vault';

interface TodayPageProps {
  readonly briefResource: DataResource<DailyBrief>;
  readonly screenerResource: DataResource<{ readonly core: ScreenerSnapshot; readonly prev: ScreenerSnapshot | null }>;
  readonly onAskAi?: (section?: string, prompt?: string) => void;
}

const newsTimingNote = '미국 기사는 뉴욕, 한국 기사는 서울(KST) 기준이며, 단일 보도가 종가 변동의 확정 원인을 의미하지 않습니다.';

const AXIS_SHORT_LABEL: Readonly<Record<string, string>> = {
  trend: '추세',
  breadth: '폭',
  volatility: '변동',
  credit: '신용',
  rates: '금리',
  leadership: '주도',
};

const QUICK_WATCH_CHIPS = ['NVDA', 'MSFT', 'AAPL', 'AVGO', '005930.KS'] as const;

function indexCodeOf(symbol: string, fallback: string): string {
  const s = symbol.toUpperCase();
  if (s === '^GSPC') return 'SPX';
  if (s === '^NDX') return 'NDX';
  if (s === '^SOX') return 'SOX';
  if (s === '^RUT') return 'RUT';
  if (s === '^KS11') return 'KOSPI';
  if (s === '^KQ11') return 'KOSDAQ';
  if (s === '^IXIC') return 'IXIC';
  if (s === '^DJI') return 'DJI';
  return fallback.split(/\s+/)[0] ?? symbol.replace('^', '');
}

export function TodayPage({ briefResource, screenerResource, onAskAi }: TodayPageProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeView = searchParams.get('view') === 'news' ? 'news' : 'summary';

  const watchlists = useVaultStore((s) => s.watchlists);
  const toggleWatchSymbol = useVaultStore((s) => s.toggleWatchSymbol);
  const savedScreens = useVaultStore((s) => s.savedScreens);
  const [summaryNewsMarket, setSummaryNewsMarket] = useState<'all' | 'US' | 'KR'>('all');
  const [newsQuery, setNewsQuery] = useState('');
  const [newsCategory, setNewsCategory] = useState('all');
  const [newsMarket, setNewsMarket] = useState<'all' | 'US' | 'KR'>('all');

  const watchedSymbols = useMemo(() => {
    const set = new Set<string>();
    for (const w of watchlists) {
      for (const sym of w.symbols) set.add(sym.toUpperCase());
    }
    return Array.from(set);
  }, [watchlists]);

  const activeScreenDef = savedScreens[0]?.definition ?? DEFAULT_PRESETS[0]!;

  const screenDiffSummary = useMemo(() => {
    const core = screenerResource.data?.core;
    if (!core) return null;
    const curRun = runScreen({
      definition: activeScreenDef,
      rows: core.rows.filter((row) => row.market === core.market && row.asOf === core.asOf),
      snapshotId: core.snapshotId,
      market: core.market,
      asOf: core.asOf,
      rankingIdentity: core.modelVersion,
    });
    const prev = screenerResource.data?.prev;
    if (!prev) {
      return {
        name: activeScreenDef.name,
        passed: curRun.funnel.passed,
        unknown: curRun.funnel.unknown,
        diff: { comparable: false as const, why: 'missing' as const },
      };
    }
    const prevRun = runScreen({
      definition: activeScreenDef,
      rows: prev.rows,
      snapshotId: prev.snapshotId,
      market: prev.market,
      asOf: prev.asOf,
      rankingIdentity: prev.modelVersion,
    });
    return {
      name: activeScreenDef.name,
      passed: curRun.funnel.passed,
      unknown: curRun.funnel.unknown,
      diff: diffScreenRuns(prevRun, curRun),
    };
  }, [activeScreenDef, screenerResource.data]);

  const brief = briefResource.data;
  const rowsBySymbol = useMemo(() => {
    const map = new Map<string, ScreenerSnapshot['rows'][number]>();
    for (const r of screenerResource.data?.core.rows ?? []) {
      map.set(r.symbol.toUpperCase(), r);
    }
    return map;
  }, [screenerResource.data?.core.rows]);

  // Global Benchmark Strip: US core 4 (SPX, NDX, SOX, RUT) + KR (KOSPI, KOSDAQ)
  const globalIndexStrip = useMemo(() => {
    if (!brief) return [];
    const usOrder = ['^GSPC', '^NDX', '^SOX', '^RUT'];
    const usCore = usOrder
      .map((sym) => brief.indexCards.find((c) => c.symbol.toUpperCase() === sym))
      .filter((c): c is DailyBrief['indexCards'][number] => Boolean(c));
    const krCards = brief.indexCards.filter((c) => c.market === 'KR').slice(0, 2);
    return [...usCore, ...krCards];
  }, [brief]);

  const liveQuotesById = useMemo(() => {
    const map = new Map<string, NonNullable<DailyBrief['liveSessionPulse']>['quotes'][number]>();
    for (const q of brief?.liveSessionPulse?.quotes ?? []) map.set(q.id.toUpperCase(), q);
    return map;
  }, [brief?.liveSessionPulse]);

  const summaryNewsList = useMemo(() => {
    if (!brief) return [];
    if (summaryNewsMarket === 'KR') {
      return brief.topCatalysts.filter((c) => c.market === 'KR').slice(0, 8);
    }
    if (summaryNewsMarket === 'US') {
      return brief.topCatalysts.filter((c) => (c.market ?? 'US') === 'US').slice(0, 8);
    }
    // 'all': 6 top US + up to 2 top KR so both US & KR closing stories surface immediately
    const us = brief.topCatalysts.filter((c) => (c.market ?? 'US') === 'US').slice(0, 6);
    const kr = brief.topCatalysts.filter((c) => c.market === 'KR').slice(0, 2);
    return [...us, ...kr];
  }, [brief, summaryNewsMarket]);

  const krNewsCount = useMemo(
    () => (brief ? brief.topCatalysts.filter((c) => c.market === 'KR').length : 0),
    [brief],
  );

  const newsCategories = useMemo(() => {
    if (!brief) return [];
    return Array.from(new Set(brief.topCatalysts.map((c) => c.category)));
  }, [brief]);

  const filteredNews = useMemo(() => {
    if (!brief) return [];
    const q = newsQuery.trim().toLowerCase();
    return brief.topCatalysts.filter((item) => {
      if (newsMarket !== 'all' && (item.market ?? 'US') !== newsMarket) return false;
      if (newsCategory !== 'all' && item.category !== newsCategory) return false;
      if (!q) return true;
      return (
        item.headline.toLowerCase().includes(q) ||
        item.source.toLowerCase().includes(q) ||
        categoryLabelKo(item.category).toLowerCase().includes(q) ||
        item.symbols.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [brief, newsCategory, newsMarket, newsQuery]);

  const setView = (view: 'summary' | 'news') => {
    const next = new URLSearchParams(searchParams);
    if (view === 'summary') next.delete('view');
    else next.set('view', 'news');
    setSearchParams(next, { replace: true });
  };

  const summary = brief && briefSummary(brief, Date.now());
  const heroHeadline = useMemo(() => {
    if (!brief) return '';
    if (summary?.draft) return summary.draft.headline;
    const { verdict, counts } = brief.marketRegime;
    return `${formatFullDate(brief.session)} 미국장 종가 기준 시장 상태는 '${verdict}' (양호 ${counts.favorable} · 중립 ${counts.neutral} · 부담 ${counts.burden}${counts.unknown > 0 ? ` · 미확인 ${counts.unknown}` : ''})입니다.`;
  }, [brief, summary?.draft]);

  const heroSub = useMemo(() => {
    if (!brief) return '';
    if (summary?.draft) return summary.draft.whySummary;
    const lead = brief.topCatalysts[0];
    return lead ? `${catalystLabel(lead)} · ${lead.headline}` : '주요 보도와 지표 판정을 아래에서 확인할 수 있습니다.';
  }, [brief, summary?.draft]);

  const verdictAccentColor = useMemo(() => {
    const v = brief?.marketRegime.verdict;
    if (v === '우호') return 'var(--status-good)';
    if (v === '부담') return 'var(--status-bad)';
    return 'var(--status-warn)';
  }, [brief?.marketRegime.verdict]);

  return (
    <div className="flex flex-col">
      <div className="aio-tabbar" role="tablist" aria-label="브리핑 보기">
        <button
          type="button"
          {...pageTab('summary', activeView)}
          onClick={() => setView('summary')}
          className="aio-tab-btn"
        >
          데스크 브리핑
        </button>
        <button
          type="button"
          {...pageTab('news', activeView)}
          onClick={() => setView('news')}
          className="aio-tab-btn"
        >
          전체 뉴스
          {brief ? <span className="tabular text-[11px] text-[var(--text-muted)]">{brief.topCatalysts.length}</span> : null}
        </button>
      </div>

      <div {...pagePanel(activeView)} className="mx-auto w-full max-w-[1440px] p-4 sm:p-5">
        <DataBoundary
          status={briefResource.status}
          error={briefResource.error}
          asOf={briefResource.asOf}
          partialNote={briefResource.partialNote}
          retry={briefResource.retry}
          skeletonCards={4}
          skeletonHeight={140}
        >
          {brief && activeView === 'summary' ? (
            <div className="flex flex-col gap-4">
              {/* 1. Executive Desk Verdict Header */}
              <section className="aio-card relative overflow-hidden p-5 sm:px-6 sm:py-5">
                <span
                  className="pointer-events-none absolute bottom-0 left-0 top-0 w-[3.5px]"
                  style={{ backgroundColor: verdictAccentColor }}
                  aria-hidden="true"
                />
                <div className="flex flex-col justify-between gap-4 pl-2 lg:flex-row lg:items-center">
                  <div className="min-w-0 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge tone={verdictToTone(brief.marketRegime.verdict)} className="px-2.5 py-0.5 font-semibold">
                        시장 국면 · {brief.marketRegime.verdict}
                      </StatusBadge>

                      {/* Labeled 6-axis inline indicator strip */}
                      <div
                        className="inline-flex flex-wrap items-center gap-2 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 px-2.5 py-0.5 text-[11px] text-[var(--text-secondary)]"
                        aria-label="6축 요약 지표"
                      >
                        {brief.marketRegime.axes.map((ax) => {
                          const dotColor =
                            ax.state === 'favorable'
                              ? 'var(--status-good)'
                              : ax.state === 'burden'
                                ? 'var(--status-bad)'
                                : ax.state === 'neutral'
                                  ? 'var(--status-warn)'
                                  : 'var(--chart-axis)';
                          return (
                            <span
                              key={ax.axis}
                              title={`${AXIS_NAME_KO[ax.axis] ?? ax.axis}: ${ax.label}`}
                              className="inline-flex items-center gap-1 whitespace-nowrap"
                            >
                              <span
                                className="h-1.5 w-1.5 rounded-full"
                                style={{ backgroundColor: dotColor }}
                                aria-hidden="true"
                              />
                              <span className="font-medium text-[var(--text-secondary)]">
                                {AXIS_SHORT_LABEL[ax.axis] ?? ax.axis}
                              </span>
                            </span>
                          );
                        })}
                      </div>

                      <span className="tabular text-[11.5px] text-[var(--text-muted)]">
                        미국 {formatShortDate(brief.session)} 종가
                        {brief.krSession ? ` · 한국 ${formatShortDate(brief.krSession)} 종가` : ''}
                        {brief.marketFlowMap?.krLiveAsOf ? ` (한국 ${formatShortDate(brief.marketFlowMap.krLiveAsOf)} 참고 포함)` : ''}
                      </span>
                    </div>

                    <h2 className="m-0 text-[21px] font-bold leading-[1.35] tracking-[-0.03em] text-[var(--text-primary)] sm:text-[23px]">
                      {heroHeadline}
                    </h2>
                    <p className="m-0 max-w-[78ch] text-[13.5px] leading-[1.68] text-[var(--text-secondary)]">
                      {heroSub}
                    </p>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Link
                      to="/screener"
                      className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--accent)] px-3.5 text-[13px] font-semibold text-[var(--accent-ink)] no-underline hover:bg-[var(--accent-hover)]"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                      스크리너 열기
                    </Link>
                    <Link
                      to="/market"
                      className="inline-flex h-9 items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3.5 text-[13px] font-medium text-[var(--text-primary)] no-underline hover:bg-[var(--bg-subtle)]"
                    >
                      시장 판정판
                      <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>
                </div>
              </section>

              {/* 2. Unified Global Benchmark Strip (US 4 + KR KOSPI & KOSDAQ) */}
              <section
                className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6"
                aria-label="주요 글로벌 지수"
              >
                {globalIndexStrip.map((card) => {
                  const code = indexCodeOf(card.symbol, card.referenceProduct);
                  const isKr = card.market === 'KR';
                  const liveOverlay = isKr ? liveQuotesById.get(card.symbol.toUpperCase()) : undefined;
                  const hasNewerLive = Boolean(liveOverlay && liveOverlay.asOf > card.asOf);
                  const dateDiffers = card.asOf !== (isKr ? brief.krSession : brief.session);
                  const bearDrawdown = card.pctFrom52wHigh !== null && card.pctFrom52wHigh <= -20;
                  return (
                    <Link
                      key={card.symbol}
                      to="/market?tab=indices"
                      className="aio-card flex flex-col justify-between gap-2.5 p-4 no-underline transition-colors hover:border-[var(--border-strong)]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-[13.5px] font-bold text-[var(--text-primary)]">
                              {card.name}
                            </span>
                            <span
                              title={card.referenceProduct}
                              className="shrink-0 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none text-[var(--text-secondary)]"
                            >
                              {code}
                            </span>
                            {isKr ? (
                              <span className="shrink-0 rounded-[4px] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[9.5px] font-semibold leading-none text-[var(--accent)]">
                                한국
                              </span>
                            ) : null}
                          </div>
                          <div className={`tabular mt-0.5 text-[11px] ${dateDiffers ? 'text-[var(--status-warn)]' : 'text-[var(--text-muted)]'}`}>
                            {formatShortDate(card.asOf)} 종가
                          </div>
                        </div>
                        <SignedPctText value={card.change1dPct} className="shrink-0 text-[13px] font-bold" />
                      </div>

                      <div className="flex items-end justify-between gap-2">
                        <div className="kpi-num text-[20px] font-bold leading-none text-[var(--text-primary)]">
                          {formatNumber(card.close, 2)}
                        </div>
                        <SparklineSvg
                          values={card.sparkline ?? []}
                          width={84}
                          height={34}
                          baseline="first"
                          trendValue={card.change20dPct}
                        />
                      </div>

                      {hasNewerLive && liveOverlay ? (
                        <div className="flex items-center justify-between gap-1.5 rounded-[var(--radius-control)] border border-[var(--accent)]/35 bg-[var(--accent-soft)]/50 px-2 py-1 text-[10.5px] tabular">
                          <span className="font-semibold text-[var(--accent)]">
                            {formatShortDate(liveOverlay.asOf)} {liveOverlay.statusLabel}
                          </span>
                          <span className="font-bold text-[var(--text-primary)]">
                            {formatNumber(liveOverlay.value, 2)}
                          </span>
                          <SignedPctText value={liveOverlay.changePct} decimals={2} className="font-bold" />
                        </div>
                      ) : null}

                      <div className="grid grid-cols-3 gap-1.5 border-t border-[var(--border-subtle)] pt-2">
                        <div className="flex flex-col">
                          <span className="text-[10px] font-medium text-[var(--text-muted)]">5D</span>
                          <SignedPctText value={card.change5dPct} decimals={1} className="text-[11.5px] font-semibold" />
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[10px] font-medium text-[var(--text-muted)]">20D</span>
                          <SignedPctText value={card.change20dPct} decimals={1} className="text-[11.5px] font-semibold" />
                        </div>
                        <div className="flex flex-col items-end">
                          <span className="text-[10px] font-medium text-[var(--text-muted)]">고점 대비</span>
                          <span
                            className={`tabular text-[11.5px] font-semibold ${
                              bearDrawdown ? 'text-[var(--status-warn)]' : 'text-[var(--text-primary)]'
                            }`}
                          >
                            {card.pctFrom52wHigh !== null ? `${card.pctFrom52wHigh.toFixed(1)}%` : '—'}
                          </span>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </section>

              {/* 2.5 Cross-Market Causal Flow Map (US Close → Rates/FX/Oil → KR Pulse/Flows → Leadership) */}
              <MarketFlowMap
                flowMap={brief.marketFlowMap}
                onAskAi={
                  onAskAi
                    ? () => onAskAi('signal', '미국장 마감, 금리·달러·유가, 한국장 수급, 주도 테마로 이어지는 현재 시장 흐름과 핵심 변수를 정리해 줘')
                    : undefined
                }
              />

              {/* 3. Dedicated Full-Width Weekly Market Calendar (Mon-Fri Grid + 30d Agenda) */}
              <WeeklyCalendarBoard
                events={brief.calendarAhead}
                referenceSession={brief.session}
              />

              {/* 3.5 Forward-Looking Scenarios & Upcoming Event Branches Preview */}
              <ScenarioBoard scenarios={brief.scenarios} compact />

              {/* 4. Deep Market Commentary (truthful scope label) */}
              {brief.marketCommentary?.status === 'verified' && brief.marketCommentary.paragraphs.length > 0 ? (
                <SectionReadingCard
                  title={`시황 종합 분석 · 미국 ${formatShortDate(brief.session)} 마감 기준`}
                  paragraphs={brief.marketCommentary.paragraphs}
                  diagnosis={brief.marketCommentary.diagnosis}
                  previewCount={2}
                  metaText={brief.marketCommentary.generatedAt ? `${formatShortDate(brief.marketCommentary.generatedAt.slice(0, 10))} 생성` : null}
                  onAskAi={
                    onAskAi
                      ? () => onAskAi('signal', '미국장·한국장 마감 흐름과 다가오는 공식 지표·연말 일정에 따른 핵심 분기 조건을 정리해 줘')
                      : undefined
                  }
                  askAiLabel="시황 AI 심화"
                />
              ) : null}

              {/* 5. Daily Go/No-Go Checkpoints Strip */}
              <MarketCheckpointsCard
                checkpoints={brief.checkpoints}
                rallyTracking={brief.rallyTracking}
                compact
                onAskAi={
                  onAskAi
                    ? () => onAskAi('checkpoints', '오늘의 핵심 분기 체크포인트(FTD·분배일·200일선·VIX·10년물·DXY·WTI) 통과/경계 상태를 종합 해석해 줘')
                    : undefined
                }
              />

              {/* 5.5 Extreme FX & Macro Signal Ribbon */}
              {brief.globalFxBoard && brief.globalFxBoard.currencies.some((c) => c.isNearExtreme !== 'mid') ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2.5 text-[12px]">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <StatusBadge tone="warn" className="px-2 py-0 text-[10px]">환율·금리 시그널</StatusBadge>
                    <span className="tabular font-medium text-[var(--text-primary)]">
                      {brief.globalFxBoard.currencies
                        .filter((c) => c.id === 'dxy' || c.id === 'usdjpy' || c.id === 'eurusd')
                        .map((c) => `${c.label.split('(')[0]!.trim()} ${c.value.toFixed(c.decimals === 4 ? 3 : 2)} (1년 ${c.range1yPct?.toFixed(0)}%)`)
                        .join(' · ')}
                    </span>
                    {brief.globalFxBoard.usJpSpreadBp !== null ? (
                      <span className="tabular text-[var(--text-secondary)]">
                        미·일 금리차 +{brief.globalFxBoard.usJpSpreadBp}bp
                      </span>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-3 text-[11.5px] font-semibold">
                    <Link to="/market?tab=macro" className="text-[var(--accent)] no-underline hover:underline">
                      환율·BOJ 상세 →
                    </Link>
                    <Link to="/market?tab=themes" className="text-[var(--accent)] no-underline hover:underline">
                      주도 테마·종목 →
                    </Link>
                  </div>
                </div>
              ) : null}

              {/* 5.6 Notable Session Movers Strip */}
              {brief.notableMovers && brief.notableMovers.length > 0 ? (
                <section className="aio-card p-4" aria-label="오늘의 핵심 변동 종목">
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <h3 className="m-0 text-[14px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                      세션 특징 · 주도 종목 ({formatShortDate(brief.session)})
                    </h3>
                    <Link to="/market?tab=themes" className="text-[12px] font-medium text-[var(--accent)] no-underline hover:underline">
                      S&amp;P 500 지도 보기 →
                    </Link>
                  </div>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {brief.notableMovers.slice(0, 8).map((m) => (
                      <Link
                        key={m.symbol}
                        to={`/stock/${encodeURIComponent(m.symbol)}`}
                        className="flex shrink-0 items-center gap-3 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 px-3 py-2 no-underline transition-colors hover:border-[var(--accent)]"
                      >
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[12.5px] font-bold text-[var(--text-primary)]">
                              {m.symbol}
                            </span>
                            {m.name && m.name !== m.symbol ? (
                              <span className="max-w-[82px] truncate text-[11.5px] text-[var(--text-secondary)]">
                                {m.name}
                              </span>
                            ) : null}
                          </div>
                          <div className="tabular mt-0.5 text-[10.5px] text-[var(--text-muted)]">
                            {m.indexBp !== null ? `기여 ${m.indexBp > 0 ? '+' : ''}${m.indexBp.toFixed(0)}bp` : ''}
                            {m.indexBp !== null && m.rvol !== null ? ' · ' : ''}
                            {m.rvol !== null ? `거래량 ${m.rvol.toFixed(1)}x` : ''}
                          </div>
                        </div>
                        <SignedPctText value={m.changePct} decimals={2} className="text-[13px] font-bold" />
                      </Link>
                    ))}
                  </div>
                </section>
              ) : null}

              {/* 6. Balanced 2-Column Editorial News Desk & Personal Workbench */}
              <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.42fr)_minmax(0,1fr)]">
                {/* Left: Editorial Ranked Top Catalysts with US/KR Quick Filter */}
                <section className="aio-card flex flex-col p-4 sm:p-5">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <h3 className="m-0 text-[15.5px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                        주요 보도
                      </h3>
                      <div className="inline-flex overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5 text-[11px]">
                        {(
                          [
                            ['all', '전체'],
                            ['US', '미국'],
                            ['KR', `한국${krNewsCount > 0 ? ` ${krNewsCount}` : ''}`],
                          ] as const
                        ).map(([m, label]) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setSummaryNewsMarket(m)}
                            className={`cursor-pointer rounded-[6px] border-0 px-2 py-0.5 font-semibold ${
                              summaryNewsMarket === m
                                ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-xs'
                                : 'bg-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setView('news')}
                      className="cursor-pointer border-0 bg-transparent p-0 text-[12px] font-medium text-[var(--accent)] hover:underline"
                    >
                      전체 {brief.topCatalysts.length}건 보기 →
                    </button>
                  </div>

                  <p className="mb-2.5 text-[11.5px] text-[var(--text-muted)]">{newsTimingNote}</p>
                  {summaryNewsList.length === 0 ? (
                    <p className="m-0 rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-4 py-8 text-center text-[13px] text-[var(--text-secondary)]">
                      선택한 시장의 보도가 없습니다.
                    </p>
                  ) : (
                    <ul className="m-0 flex list-none flex-col divide-y divide-[var(--border-subtle)] p-0">
                      {summaryNewsList.map((item, idx) => (
                        <li key={item.id} className="flex items-start gap-3 py-3 first:pt-1.5 last:pb-1">
                          <span className="tabular mt-0.5 w-6 shrink-0 font-mono text-[11.5px] font-semibold text-[var(--text-muted)]">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              {item.market === 'KR' ? (
                                <span className="inline-flex items-center rounded-[var(--radius-pill)] bg-[var(--accent-soft)] px-2 py-0 text-[10px] font-semibold text-[var(--accent)]">
                                  한국
                                </span>
                              ) : null}
                              {!(item.market === 'KR' && (item.category.toLowerCase() === 'kr' || item.category.toLowerCase() === 'korea')) ? (
                                <span className="inline-flex items-center rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0 text-[10.5px] font-semibold text-[var(--text-secondary)]">
                                  {categoryLabelKo(item.category)}
                                </span>
                              ) : null}
                              <span className="font-medium text-[var(--text-secondary)]">{item.source}</span>
                              <span className="tabular text-[var(--text-muted)]">
                                {catalystLabel(item)}
                              </span>
                              {item.symbols.slice(0, 4).map((sym) =>
                                isRealStockSymbol(sym) ? (
                                  <Link
                                    key={sym}
                                    to={`/stock/${encodeURIComponent(sym)}`}
                                    className="rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0 font-mono text-[10px] font-semibold text-[var(--accent)] no-underline hover:border-[var(--accent)]"
                                  >
                                    {sym}
                                  </Link>
                                ) : (
                                  <span
                                    key={sym}
                                    className="rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0 font-mono text-[10px] font-medium text-[var(--text-secondary)]"
                                  >
                                    {sym}
                                  </span>
                                ),
                              )}
                            </div>
                            <div className="flex items-start justify-between gap-3">
                              <p className="m-0 text-[13.5px] font-medium leading-[1.5] text-[var(--text-primary)]">
                                {item.headline}
                              </p>
                              {item.sourceUrl ? (
                                <a
                                  href={item.sourceUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  aria-label="원문 열기"
                                  className="mt-0.5 shrink-0 text-[var(--text-muted)] hover:text-[var(--accent)]"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                </a>
                              ) : null}
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>

                {/* Right Column: Screener Diff + Watchlist + 6-Axis Compact Matrix */}
                <div className="flex flex-col gap-4">
                  {/* Screener 2-Session Diff */}
                  <section className="aio-card p-4 sm:p-5">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <h3 className="m-0 text-[15px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                        스크리너 변화
                      </h3>
                      <Link
                        to="/screener"
                        className="text-[12px] font-medium text-[var(--accent)] no-underline hover:underline"
                      >
                        워크벤치 →
                      </Link>
                    </div>
                    {screenDiffSummary ? (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--text-secondary)]">
                          <span>
                            기준 조건: <strong className="text-[var(--text-primary)]">{screenDiffSummary.name}</strong>
                          </span>
                          <span className="tabular">
                            통과 <strong className="text-[var(--text-primary)]">{screenDiffSummary.passed}</strong>
                            {' · '}자료부족 {screenDiffSummary.unknown}
                          </span>
                        </div>
                        {screenDiffSummary.diff.comparable ? (
                          <div className="grid grid-cols-3 gap-2">
                            <Link
                              to="/screener?diff=entered"
                              className="rounded-[var(--radius-control)] border border-[var(--status-good-border)] bg-[var(--status-good-bg)]/60 p-2.5 text-center no-underline hover:opacity-90"
                            >
                              <div className="text-[11px] font-medium text-[var(--status-good)]">신규 통과</div>
                              <div className="kpi-num text-[20px] font-bold text-[var(--status-good)]">
                                {screenDiffSummary.diff.entered.length}
                              </div>
                            </Link>
                            <Link
                              to="/screener?diff=left"
                              className="rounded-[var(--radius-control)] border border-[var(--status-bad-border)] bg-[var(--status-bad-bg)]/60 p-2.5 text-center no-underline hover:opacity-90"
                            >
                              <div className="text-[11px] font-medium text-[var(--status-bad)]">이탈</div>
                              <div className="kpi-num text-[20px] font-bold text-[var(--status-bad)]">
                                {screenDiffSummary.diff.left.length}
                              </div>
                            </Link>
                            <Link
                              to="/screener?diff=unknown"
                              className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5 text-center no-underline hover:border-[var(--border-strong)]"
                            >
                              <div className="text-[11px] font-medium text-[var(--text-secondary)]">자료부족 전환</div>
                              <div className="kpi-num text-[20px] font-bold text-[var(--text-primary)]">
                                {screenDiffSummary.diff.toUnknown.length}
                              </div>
                            </Link>
                          </div>
                        ) : (
                          <p className="m-0 rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-3 py-2 text-[12px] text-[var(--text-secondary)]">
                            {DIFF_WHY_KO[screenDiffSummary.diff.why] ?? '비교 가능한 직전 거래일 자료가 없습니다.'}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="aio-skeleton h-[72px] w-full" />
                    )}
                  </section>

                  {/* Watchlist Today */}
                  <section className="aio-card p-4 sm:p-5">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <h3 className="m-0 inline-flex items-center gap-1.5 text-[15px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                        <Star className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                        관심 종목 현황
                      </h3>
                      <Link
                        to="/portfolio"
                        className="text-[12px] font-medium text-[var(--accent)] no-underline hover:underline"
                      >
                        관리
                      </Link>
                    </div>
                    {watchedSymbols.length === 0 ? (
                      <div className="space-y-2.5 rounded-[var(--radius-control)] bg-[var(--bg-subtle)]/75 p-3.5">
                        <p className="m-0 text-[12px] leading-relaxed text-[var(--text-secondary)]">
                          대표 종목을 선택해 바로 등록하거나 스크리너에서 별표(★)로 추가할 수 있습니다.
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {QUICK_WATCH_CHIPS.map((sym) => (
                            <button
                              key={sym}
                              type="button"
                              onClick={() => toggleWatchSymbol(sym)}
                              className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                            >
                              <Plus className="h-3 w-3" aria-hidden="true" />
                              {sym.replace('.KS', '')}
                            </button>
                          ))}
                        </div>
                      </div>
                    ) : (
                      <ul className="m-0 flex list-none flex-col divide-y divide-[var(--border-subtle)] p-0">
                        {watchedSymbols.slice(0, 6).map((sym) => {
                          const row = rowsBySymbol.get(sym);
                          return (
                            <li key={sym} className="flex items-center justify-between py-2 first:pt-0 last:pb-0">
                              <Link
                                to={`/stock/${encodeURIComponent(sym)}`}
                                className="flex min-w-0 items-center gap-2 no-underline"
                              >
                                <span className="font-mono text-[13px] font-semibold text-[var(--text-primary)]">
                                  {sym}
                                </span>
                                <span className="truncate text-[12px] text-[var(--text-secondary)]">
                                  {row?.name && row.name !== sym ? row.name : ''}
                                </span>
                              </Link>
                              <div className="flex items-center gap-3">
                                <span className="tabular text-[13px] text-[var(--text-primary)]">
                                  {row ? formatPrice(row.price, row.market) : '—'}
                                </span>
                                <SignedPctText value={row?.ret1d} className="w-16 text-right text-[12px]" />
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>

                  {/* Compact 6-Axis Snapshot Matrix */}
                  <section className="aio-card p-4 sm:p-5">
                    <div className="mb-3 flex items-center justify-between">
                      <h3 className="m-0 text-[15px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                        시장 6축 진단
                      </h3>
                      <Link to="/market?tab=regime" className="text-[12px] font-medium text-[var(--accent)] no-underline hover:underline">
                        전환 조건 →
                      </Link>
                    </div>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {brief.marketRegime.axes.map((ax) => (
                        <div
                          key={ax.axis}
                          className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/65 p-2.5"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-[11.5px] font-medium text-[var(--text-secondary)]">
                              {AXIS_NAME_KO[ax.axis] ?? ax.axis}
                            </span>
                            <StatusBadge tone={axisStateToTone(ax.state)} className="px-1.5 py-0 text-[10px]">
                              {ax.label}
                            </StatusBadge>
                          </div>
                          <div className="kpi-num mt-1.5 text-[14.5px] font-bold text-[var(--text-primary)]">
                            {ax.value !== null ? ax.value.toFixed(ax.unit === 'bp' ? 0 : 1) : '—'}
                            {ax.value !== null && ax.unit === 'pct'
                              ? '%'
                              : ax.value !== null && ax.unit === 'bp'
                                ? 'bp'
                                : ax.value !== null && ax.unit === 'pp'
                                  ? '%p'
                                  : ''}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                </div>
              </div>
            </div>
          ) : null}

          {brief && activeView === 'news' ? (
            <div className="flex flex-col gap-4">
              <p className="m-0 text-xs text-[var(--text-muted)]">{newsTimingNote}</p>
              {brief.screenReadings?.news?.status === 'verified' ? (
                <SectionReadingCard
                  title="뉴스 흐름 AI 핵심 요약"
                  paragraphs={brief.screenReadings.news.text.split(/\n+/).filter(Boolean)}
                  onAskAi={
                    onAskAi
                      ? () => onAskAi('news', '오늘 주요 뉴스들이 시장 방향과 핵심 섹터에 주는 영향을 정리해 줘')
                      : undefined
                  }
                />
              ) : null}

              <section className="aio-card p-4 sm:p-5">
                <div className="mb-4 flex flex-col gap-3">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative flex-1 sm:max-w-[360px]">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" aria-hidden="true" />
                      <input
                        type="text"
                        value={newsQuery}
                        onChange={(e) => setNewsQuery(e.target.value)}
                        placeholder="헤드라인, 종목 티커, 출처 검색"
                        className="h-9 w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-9 pr-3 text-[13px] text-[var(--text-primary)]"
                      />
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="inline-flex overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5 text-[11.5px]">
                        {(
                          [
                            ['all', '전체'],
                            ['US', '미국'],
                            ['KR', '한국'],
                          ] as const
                        ).map(([m, label]) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setNewsMarket(m)}
                            className={`cursor-pointer rounded-[6px] border-0 px-2.5 py-1 font-semibold ${
                              newsMarket === m
                                ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-xs'
                                : 'bg-transparent text-[var(--text-muted)]'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      <span className="tabular text-[12px] text-[var(--text-muted)]">
                        {filteredNews.length}건 표시
                      </span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setNewsCategory('all')}
                      className={`cursor-pointer rounded-[var(--radius-pill)] border px-2.5 py-1 text-[12px] font-medium ${
                        newsCategory === 'all'
                          ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                          : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      전체 주제
                    </button>
                    {newsCategories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setNewsCategory(cat)}
                        className={`cursor-pointer rounded-[var(--radius-pill)] border px-2.5 py-1 text-[12px] font-medium ${
                          newsCategory === cat
                            ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                        }`}
                      >
                        {categoryLabelKo(cat)}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredNews.length === 0 ? (
                  <p className="m-0 rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-4 py-8 text-center text-[13px] text-[var(--text-secondary)]">
                    검색 조건에 맞는 뉴스·사건이 없습니다.
                  </p>
                ) : (
                  <ul className="m-0 flex list-none flex-col divide-y divide-[var(--border-subtle)] p-0">
                    {filteredNews.map((item, idx) => (
                      <li key={item.id} className="flex items-start gap-3 py-3">
                        <span className="tabular mt-0.5 w-6 shrink-0 font-mono text-[12px] font-semibold text-[var(--text-muted)]">
                          {String(idx + 1).padStart(2, '0')}
                        </span>
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            {item.market === 'KR' ? (
                              <span className="inline-flex items-center rounded-[var(--radius-pill)] bg-[var(--accent-soft)] px-2 py-0 text-[10px] font-semibold text-[var(--accent)]">
                                한국
                              </span>
                            ) : null}
                            {!(item.market === 'KR' && (item.category.toLowerCase() === 'kr' || item.category.toLowerCase() === 'korea')) ? (
                              <span className="inline-flex items-center rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0 text-[10.5px] font-semibold text-[var(--text-secondary)]">
                                {categoryLabelKo(item.category)}
                              </span>
                            ) : null}
                            <span className="font-medium text-[var(--text-secondary)]">{item.source}</span>
                            <span className="tabular text-[var(--text-muted)]">{catalystLabel(item)}</span>
                            {item.symbols.map((sym) =>
                              isRealStockSymbol(sym) ? (
                                <Link
                                  key={sym}
                                  to={`/stock/${encodeURIComponent(sym)}`}
                                  className="rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0 font-mono text-[10px] font-semibold text-[var(--accent)] no-underline hover:border-[var(--accent)]"
                                >
                                  {sym}
                                </Link>
                              ) : (
                                <span
                                  key={sym}
                                  className="rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0 font-mono text-[10px] font-medium text-[var(--text-secondary)]"
                                >
                                  {sym}
                                </span>
                              ),
                            )}
                          </div>
                          <div className="flex items-start justify-between gap-3">
                            <span className="text-[14px] font-medium leading-snug text-[var(--text-primary)]">{item.headline}</span>
                            {item.sourceUrl ? (
                              <a
                                href={item.sourceUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex shrink-0 items-center gap-0.5 text-[12px] text-[var(--accent)] no-underline hover:underline"
                              >
                                원문
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            ) : null}
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          ) : null}
        </DataBoundary>
      </div>
    </div>
  );
}
