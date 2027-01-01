import { pagePanel, pageTab } from '@/components/page-tabs';
import { briefSummary } from '../data/brief-summary';
import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { ExternalLink, Plus, Star } from 'lucide-react';
import type { DailyBrief, NewsArchiveSnapshot, ScreenerSnapshot } from '@aio/contracts';
import { screenSession, assessScreen, screenLink } from '@/lib/screen-session';
import type { DataResource } from '@/data/hooks';
import { DataBoundary } from '@/components/DataBoundary';
import { BriefingLead } from '@/components/BriefingLead';
import { MarketFlowMap } from '@/components/MarketFlowMap';
import { MorningBriefStrip } from '@/components/MorningBriefStrip';
import { SectionReadingCard } from '@/components/SectionReadingCard';
import { latestClose } from '@/lib/brief-calendar';
import { WeeklyCalendarBoard } from '@/components/WeeklyCalendarBoard';

const NewsArchiveSection = lazy(() =>
  import('@/components/NewsArchiveSection').then((m) => ({ default: m.NewsArchiveSection })),
);
import { SignedPctText } from '@/components/StatusBadge';
import {
  categoryLabelKo,
  DIFF_WHY_KO,
  fxRangeLabel,
  formatFullDate,
  formatMarketCloses,
  formatPrice,
  formatShortDate,
  isRealStockSymbol,
  polishTranslatedHeadline,
} from '@/lib/format';
import { DEFAULT_PRESETS } from '@/lib/screener-presets';
import { catalystLabel } from '@/lib/catalyst-time';
import { useResearchCohortStore } from '@/lib/research-cohort';
import { useRowsBySymbol } from '@/lib/user-universe';
import { useVaultStore } from '@/store/vault';

interface TodayPageProps {
  readonly now: number;
  readonly briefResource: DataResource<DailyBrief>;
  readonly newsArchiveResource?: DataResource<NewsArchiveSnapshot | null>;
  readonly screenerResource: DataResource<{ readonly core: ScreenerSnapshot; readonly prev: ScreenerSnapshot | null; readonly prevKr: ScreenerSnapshot | null }>;
  readonly onAskAi?: (section?: string, prompt?: string) => void;
}

const newsTimingNote = '미국 기사는 뉴욕, 한국 기사는 서울(KST) 기준이며, 단일 보도가 종가 변동의 확정 원인을 의미하지 않습니다.';

const QUICK_WATCH_CHIPS = ['NVDA', 'MSFT', 'AAPL', 'AVGO', '005930.KS'] as const;

export function TodayPage({ now, briefResource, newsArchiveResource, screenerResource, onAskAi }: TodayPageProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeView = searchParams.get('view') === 'news' ? 'news' : 'summary';
  const initialNewsQuery = searchParams.get('q') ?? '';
  const initialOnlyMyNews = searchParams.get('filter') === 'my_stocks';

  const watchlists = useVaultStore((s) => s.watchlists);
  const toggleWatchSymbol = useVaultStore((s) => s.toggleWatchSymbol);
  const savedScreens = useVaultStore((s) => s.savedScreens);
  const [summaryNewsMarket, setSummaryNewsMarket] = useState<'all' | 'US' | 'KR'>('all');

  const watchedSymbols = useMemo(() => {
    const set = new Set<string>();
    for (const w of watchlists) {
      for (const sym of w.symbols) set.add(sym.toUpperCase());
    }
    return Array.from(set);
  }, [watchlists]);

  const activeScreenDef = savedScreens[0]?.definition ?? DEFAULT_PRESETS[0]!;

  const screenDiffSummary = useMemo(() => {
    const data = screenerResource.data;
    if (!data) return null;
    const market = activeScreenDef.market ?? 'US';
    const current = screenSession(data.core, market);
    const previous = screenSession(market === 'KR' ? data.prevKr : data.prev, market);
    const { run, diff } = assessScreen(activeScreenDef, current, previous);
    if (!run) return null;
    return {
      name: (market === 'KR' ? '한국 ' : '미국 ') + activeScreenDef.name + ' · ' + formatShortDate(current.date),
      passed: run.status === 'blocked' ? null : run.funnel.passed,
      unknown: run.funnel.unknown,
      diff: diff ?? { comparable: false as const, why: 'missing' as const },
    };
  }, [activeScreenDef, screenerResource.data]);

  const brief = briefResource.data;
  const location = useLocation();
  useEffect(() => {
    if (!brief || activeView !== 'summary' || searchParams.get('focus') !== 'calendar') return;
    const frame = requestAnimationFrame(() => {
      const target = document.getElementById('brief-calendar');
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: 'center' });
    });
    return () => cancelAnimationFrame(frame);
  }, [activeView, brief, location.key, searchParams]);
  const setCohort = useResearchCohortStore((s) => s.setCohort);
  const rowsBySymbol = useRowsBySymbol(screenerResource.data?.core.rows ?? []);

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

  const setView = (view: 'summary' | 'news', opts?: { readonly q?: string; readonly filter?: string }) => {
    const next = new URLSearchParams(searchParams);
    next.delete('focus');
    if (view === 'summary') {
      next.delete('view');
      next.delete('q');
      next.delete('filter');
    } else {
      next.set('view', 'news');
      if (opts?.q) next.set('q', opts.q);
      else next.delete('q');
      if (opts?.filter) next.set('filter', opts.filter);
      else next.delete('filter');
    }
    setSearchParams(next, { replace: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
    document.getElementById('page-tab-' + view)?.focus({ preventScroll: true });
  };

  const movers = (brief?.notableMovers ?? []).filter(m => m.asOf === brief?.session && m.source);
  const fxHighlights = brief?.globalFxBoard?.currencies
    .filter(c => c.isNearExtreme !== 'mid' && c.range1yPct !== null)
    .sort((a, b) => Math.abs((b.range1yPct ?? 50) - 50) - Math.abs((a.range1yPct ?? 50) - 50))
    .slice(0, 2);
  const summary = brief && briefSummary(brief, now);
  const heroHeadline = useMemo(() => {
    if (!brief) return '';
    if (summary?.draft?.headline) return summary.draft.headline;
    const { verdict, counts } = brief.marketRegime;
    return `${formatFullDate(brief.session)} 미국장 종가 기준 시장 상태는 '${verdict}' (양호 ${counts.favorable} · 중립 ${counts.neutral} · 부담 ${counts.burden}${counts.unknown > 0 ? ` · 미확인 ${counts.unknown}` : ''})입니다.`;
  }, [brief, summary?.draft]);

  const topStory = brief?.topCatalysts[0];
  const showMarketNews = topStory?.tier === 'lead' && topStory.verified && topStory.category === 'geo' &&
    topStory.sourceUrl?.startsWith('https://') && topStory.publishedAt &&
    now >= Date.parse(topStory.publishedAt) && now - Date.parse(topStory.publishedAt) < 24 * 3600000;
  const heroSub = useMemo(() => {
    if (!brief) return '';
    if (summary?.draft?.whySummary) return summary.draft.whySummary;
    const lead = brief.topCatalysts[0];
    return lead
      ? `${catalystLabel(lead)} · ${polishTranslatedHeadline(lead.headline)}`
      : '주요 보도와 지표 판정을 아래에서 확인할 수 있습니다.';
  }, [brief, summary?.draft]);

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
          주간 뉴스
          {brief ? (
            <span className="tabular text-[11px] text-[var(--text-muted)]">
              {newsArchiveResource?.data?.totalCount ?? brief.newsArchiveSummary?.totalCount ?? brief.topCatalysts.length}
            </span>
          ) : null}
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
              <BriefingLead brief={brief} headline={heroHeadline} reason={heroSub} now={now}
                screen={screenDiffSummary && {
                  name: screenDiffSummary.name,
                  count: screenDiffSummary.passed,
                  path: screenLink(activeScreenDef, 'pass'),
                }}
              />

              {showMarketNews && topStory && summary?.draft?.whySummary && (
                <a href={topStory.sourceUrl} target="_blank" rel="noopener noreferrer"
                  className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-[var(--radius-control)] bg-[var(--accent-soft)] px-4 py-3 text-[13px] no-underline hover:underline">
                  <strong className="text-[var(--accent)]">주요 보도</strong>
                  <span className="min-w-0 flex-auto font-semibold text-[var(--text-primary)]">{topStory.headline}</span>
                  <span className="text-xs text-[var(--text-secondary)]">{topStory.source} · {catalystLabel(topStory)} ↗</span>
                </a>
              )}
              <MorningBriefStrip
                now={now}
                brief={brief}
                newsArchive={newsArchiveResource?.data ?? null}
                rowsBySymbol={rowsBySymbol}
                onSelectTrendKeyword={(q) => setView('news', { q })}
                onOpenMyNews={() => setView('news', { filter: 'my_stocks' })}
              />

              <MarketFlowMap
                flowMap={brief.marketFlowMap}
                onAskAi={
                  onAskAi
                    ? () => onAskAi('signal', '미국장 마감, 금리·달러·유가, 한국장 수급, 주도 테마로 이어지는 현재 시장 흐름과 핵심 변수를 정리해 줘')
                    : undefined
                }
              />

              <div id="brief-calendar" tabIndex={-1} aria-label="주간 일정" role="region">
                <WeeklyCalendarBoard nowMs={now} events={brief.calendarAhead} referenceSession={latestClose(brief)} />
              </div>

              {brief.scenarios?.items.length ? (
                <Link to="/market?tab=regime&focus=scenarios"
                  className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-4 py-3 text-[13px] no-underline hover:bg-[var(--accent-soft)]">
                  <span className="min-w-0 flex-auto text-[var(--text-secondary)]">
                    {brief.scenarios.nextEvent
                      ? `${brief.scenarios.nextEvent.when ?? brief.scenarios.nextEvent.date} · ${brief.scenarios.nextEvent.name}`
                      : '시장 흐름을 바꿀 조건'}
                  </span>
                  <span className="shrink-0 font-semibold text-[var(--accent)]">시나리오별 근거 보기 →</span>
                </Link>
              ) : null}

              {brief.marketCommentary?.status === 'verified' && brief.marketCommentary.paragraphs.length > 0 ? (
                <SectionReadingCard
                  title={`시황 종합 · ${formatMarketCloses(brief, true)}`}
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

              {fxHighlights?.length ? (
                <Link to="/market?tab=macro"
                  className="flex flex-wrap items-center justify-between gap-2 px-1 text-[13px] no-underline hover:underline">
                  {fxHighlights.map(c => (
                    <span key={c.id} className="tabular text-[var(--text-secondary)]">
                      <strong>{c.label} {c.value.toFixed(c.decimals)}</strong>
                      {' · '}{fxRangeLabel(c.range1yPct, c.rangeObservations)} · {formatShortDate(c.asOf)} 관측
                    </span>
                  ))}
                  <span className="font-semibold text-[var(--accent)]">환율과 금리 보기 →</span>
                </Link>
              ) : null}

              {movers.length > 0 ? (
                <section className="aio-card p-4" aria-label="오늘의 핵심 변동 종목">
                  <div className="mb-2.5 flex items-center justify-between gap-2">
                    <h3 className="m-0 text-[14px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                      {movers.every(m => m.source === 'screener') ? '미국 종목 등락 · 스크리너 참고' : '주요 종목 등락'} ({formatShortDate(brief.session)})
                    </h3>
                    <Link to="/market?tab=themes" className="text-[12px] font-medium text-[var(--accent)] no-underline hover:underline">
                      S&amp;P 500 지도 보기 →
                    </Link>
                  </div>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {movers.slice(0, 8).map((m) => (
                      <Link
                        key={m.symbol}
                        to={`/stock/${encodeURIComponent(m.symbol)}`}
                        onClick={() =>
                          setCohort({
                            label: '오늘 주요 변동 종목',
                            backTo: '/today',
                            symbols: movers.slice(0, 8).map((x) => x.symbol),
                          })
                        }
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
                            {m.source === 'screener' ? '스크리너 참고 ' : ''}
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
              ) : (
                <div className="aio-card flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px]">
                  <span>주요 종목 등락 · {formatShortDate(brief.session)} 기준일과 일치하는 자료 없음</span>
                  <Link className="font-semibold text-[var(--accent)]" to="/market?tab=themes">종목 지도 보기 →</Link>
                </div>
              )}

              <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[minmax(0,1.42fr)_minmax(0,1fr)]">
                {/* Left: Editorial Ranked Top Catalysts with US/KR Quick Filter */}
                <section id="brief-news" tabIndex={-1} aria-label="주요 보도" className="aio-card flex flex-col p-4 sm:p-5">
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
                      주간 뉴스 보기 →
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

                <div className="flex flex-col gap-4">
                  {/* Screener 2-Session Diff */}
                  <section className="aio-card p-4 sm:p-5">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <h3 className="m-0 text-[15px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                        스크리너 변화
                      </h3>
                      <Link
                        to={screenLink(activeScreenDef)}
                        className="text-[12px] font-medium text-[var(--accent)] no-underline hover:underline"
                      >
                        조건 보기 →
                      </Link>
                    </div>
                    {screenDiffSummary ? (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[var(--text-secondary)]">
                          <span>
                            기준 조건: <strong className="text-[var(--text-primary)]">{screenDiffSummary.name}</strong>
                          </span>
                          <span className="tabular">
                            {screenDiffSummary.passed === null ? '평가 가능 비율 미달 · 판정 보류' : <strong className="text-[var(--text-primary)]">통과 {screenDiffSummary.passed}</strong>}
                            {' · '}자료부족 {screenDiffSummary.unknown}
                          </span>
                        </div>
                        {screenDiffSummary.diff.comparable ? (
                          <div className="grid grid-cols-3 gap-2">
                            <Link
                              to={screenLink(activeScreenDef, 'entered')}
                              className="rounded-[var(--radius-control)] border border-[var(--status-good-border)] bg-[var(--status-good-bg)]/60 p-2.5 text-center no-underline hover:opacity-90"
                            >
                              <div className="text-[11px] font-medium text-[var(--status-good)]">신규 통과</div>
                              <div className="kpi-num text-[20px] font-bold text-[var(--status-good)]">
                                {screenDiffSummary.diff.entered.length}
                              </div>
                            </Link>
                            <Link
                              to={screenLink(activeScreenDef, 'left')}
                              className="rounded-[var(--radius-control)] border border-[var(--status-bad-border)] bg-[var(--status-bad-bg)]/60 p-2.5 text-center no-underline hover:opacity-90"
                            >
                              <div className="text-[11px] font-medium text-[var(--status-bad)]">이탈</div>
                              <div className="kpi-num text-[20px] font-bold text-[var(--status-bad)]">
                                {screenDiffSummary.diff.left.length}
                              </div>
                            </Link>
                            <Link
                              to={screenLink(activeScreenDef, 'unknown')}
                              className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5 text-center no-underline hover:border-[var(--border-strong)]"
                            >
                              <div className="text-[11px] font-medium text-[var(--text-secondary)]">자료 부족</div>
                              <div className="kpi-num text-[20px] font-bold text-[var(--text-primary)]">
                                {screenDiffSummary.unknown}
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
                        to="/portfolio?tab=theses"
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

                </div>
              </div>
            </div>
          ) : null}

          {brief && activeView === 'news' ? (
            <Suspense
              fallback={
                <div className="space-y-3">
                  <div className="aio-skeleton h-28 w-full" />
                  <div className="aio-skeleton h-64 w-full" />
                </div>
              }
            >
              <NewsArchiveSection
                brief={brief}
                archive={newsArchiveResource?.data ?? null}
                initialQuery={initialNewsQuery}
                initialOnlyMyStocks={initialOnlyMyNews}
                onAskAi={onAskAi}
              />
            </Suspense>
          ) : null}
        </DataBoundary>
      </div>
    </div>
  );
}
