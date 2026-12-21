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
import { SectionReadingCard } from '@/components/SectionReadingCard';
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
  computeDDay,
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

const newsTimingNote = '시각은 뉴욕 기준입니다. 제목이 다루는 등락 기간과 종가 변동의 원인은 미확정입니다.';
const CALENDAR_KIND_META: Readonly<Record<string, { readonly label: string; readonly tone: 'good' | 'warn' | 'bad' | 'accent' | 'muted' }>> = {
  macro: { label: '거시', tone: 'accent' },
  central_bank: { label: '중앙은행', tone: 'accent' },
  earnings: { label: '실적', tone: 'warn' },
  holiday: { label: '휴장·단축', tone: 'bad' },
  corporate: { label: '이벤트', tone: 'muted' },
  filing: { label: '공시', tone: 'muted' },
  conference: { label: '컨퍼런스', tone: 'good' },
  auction: { label: '국채경매', tone: 'muted' },
  other: { label: '일정', tone: 'muted' },
};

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
  const [newsQuery, setNewsQuery] = useState('');
  const [newsCategory, setNewsCategory] = useState('all');
  const [newsMarket, setNewsMarket] = useState<'all' | 'US' | 'KR'>('all');
  const [calWindow, setCalWindow] = useState<'7d' | '30d'>('7d');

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
      rows: core.rows.filter(row => row.market === core.market && row.asOf === core.asOf),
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

  const chronologicalCalendar = useMemo(() => {
    if (!brief) return [];
    const baseMs = Date.parse(`${brief.session}T00:00:00Z`);
    const maxDays = calWindow === '7d' ? 7 : 30;
    const cutoffIso = new Date(baseMs + maxDays * 86_400_000).toISOString().slice(0, 10);
    return brief.calendarAhead
      .filter((e) => e.date >= brief.session && e.date <= cutoffIso)
      .slice()
      .sort((a, b) => a.date.localeCompare(b.date));
  }, [brief, calWindow]);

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

  const verdictGradient = useMemo(() => {
    const v = brief?.marketRegime.verdict;
    if (v === '우호') return 'linear-gradient(180deg, color-mix(in srgb, var(--status-good) 7%, transparent) 0%, transparent 56%)';
    if (v === '부담') return 'linear-gradient(180deg, color-mix(in srgb, var(--status-bad) 7%, transparent) 0%, transparent 56%)';
    return 'linear-gradient(180deg, color-mix(in srgb, var(--status-warn) 6%, transparent) 0%, transparent 56%)';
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
          요약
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
              {/* 1. Executive Hero Verdict Card with 4px left-edge status bar & subtle top wash */}
              <section
                className="aio-card relative overflow-hidden p-5 sm:px-6 sm:py-5"
                style={{ backgroundImage: verdictGradient }}
              >
                <span
                  className="pointer-events-none absolute bottom-0 left-0 top-0 w-1"
                  style={{ backgroundColor: verdictAccentColor }}
                  aria-hidden="true"
                />
                <div className="flex flex-col justify-between gap-4 pl-1.5 lg:flex-row lg:items-center">
                  <div className="min-w-0 space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge tone={verdictToTone(brief.marketRegime.verdict)} className="px-2.5 py-0.5 font-semibold">
                        시장 상태 · {brief.marketRegime.verdict}
                      </StatusBadge>

                      {/* Labeled 6-axis inline indicator strip */}
                      <div
                        className="inline-flex flex-wrap items-center gap-2 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-2.5 py-0.5 text-[11px] text-[var(--text-secondary)]"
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

                      <span className="text-xs text-[var(--text-secondary)]">{summary?.label}</span>
                    </div>

                    <h2 className="m-0 text-[20px] font-bold leading-[1.35] tracking-[-0.025em] text-[var(--text-primary)] sm:text-[22px]">
                      {heroHeadline}
                    </h2>
                    <p className="m-0 max-w-[78ch] text-[13.5px] leading-relaxed text-[var(--text-secondary)]">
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

              {/* 2. 4 Executive Index Cards */}
              <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4" aria-label="주요 지수">
                {brief.indexCards.slice(0, 4).map((card) => {
                  const code = indexCodeOf(card.symbol, card.referenceProduct);
                  const dateDiffers = card.asOf !== (card.market === 'KR' ? brief.krSession : brief.session);
                  const bearDrawdown = card.pctFrom52wHigh !== null && card.pctFrom52wHigh <= -20;
                  return (
                    <Link
                      key={card.symbol}
                      to="/market?tab=indices"
                      className="aio-card flex flex-col justify-between gap-2.5 p-4 no-underline hover:border-[var(--border-strong)]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-[14px] font-semibold text-[var(--text-primary)]">
                              {card.name}
                            </span>
                            <span
                              title={card.referenceProduct}
                              className="shrink-0 rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none text-[var(--text-secondary)]"
                            >
                              {code}
                            </span>
                          </div>
                          <div className={`tabular mt-0.5 text-[11px] ${dateDiffers ? 'text-[var(--status-warn)]' : 'text-[var(--text-muted)]'}`}>
                            {formatShortDate(card.asOf)} {card.market === 'KR' ? '한국' : '미국'} 정규장 종가
                          </div>
                        </div>
                        <SignedPctText value={card.change1dPct} className="shrink-0 text-[13px] font-semibold" />
                      </div>

                      <div className="flex items-end justify-between gap-2">
                        <div className="kpi-num text-[22px] font-bold leading-none text-[var(--text-primary)]">
                          {formatNumber(card.close, 2)}
                        </div>
                        <SparklineSvg
                          values={card.sparkline ?? []}
                          width={116}
                          height={40}
                          baseline="first"
                          trendValue={card.change20dPct}
                        />
                      </div>

                      <div className="grid grid-cols-3 gap-2 border-t border-[var(--border-subtle)] pt-2.5">
                        <div className="flex flex-col">
                          <span className="text-[10.5px] font-medium text-[var(--text-muted)]">5D</span>
                          <SignedPctText value={card.change5dPct} decimals={1} className="text-[12px] font-semibold" />
                        </div>
                        <div className="flex flex-col">
                          <span className="text-[10.5px] font-medium text-[var(--text-muted)]">20D</span>
                          <SignedPctText value={card.change20dPct} decimals={1} className="text-[12px] font-semibold" />
                        </div>
                        <div className="flex flex-col items-end">
                          <span className="text-[10.5px] font-medium text-[var(--text-muted)]">고점 대비</span>
                          <span
                            className={`tabular text-[12px] font-semibold ${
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

              {/* 2.4 Daily Go/No-Go Checkpoints Strip */}
              <MarketCheckpointsCard
                checkpoints={brief.checkpoints}
                rallyTracking={brief.rallyTracking}
                compact
                onAskAi={
                  onAskAi
                    ? () => onAskAi('checkpoints', '오늘의 핵심 분기 체크포인트(FTD·분배일·200일선·VIX 17·10년물 5%·DXY·WTI) 통과/경계 상태를 종합 해석해 줘')
                    : undefined
                }
              />

              {/* 2.45 Extreme FX & Hidden Theme Signal Banner */}
              {brief.globalFxBoard && brief.globalFxBoard.currencies.some((c) => c.isNearExtreme !== 'mid') ? (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)]/45 px-3.5 py-2.5 text-[12px]">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <StatusBadge tone="warn" className="px-2 py-0 text-[10px]">환율·이슈 포착</StatusBadge>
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

              {/* 2.5 Deep Market Commentary Card (1 paragraph visible, full analysis expandable) */}
              {brief.marketCommentary?.status === 'verified' && brief.marketCommentary.paragraphs.length > 0 ? (
                <SectionReadingCard
                  title="시황 종합 분석 및 해석"
                  paragraphs={brief.marketCommentary.paragraphs}
                  diagnosis={brief.marketCommentary.diagnosis}
                  metaText={brief.marketCommentary.generatedAt ? `${formatShortDate(brief.marketCommentary.generatedAt.slice(0, 10))} 생성` : null}
                  onAskAi={
                    onAskAi
                      ? () => onAskAi('signal', '오늘 미국 시황의 핵심 원인·반등 지속 조건·반증 기준을 자세히 풀어 줘')
                      : undefined
                  }
                  askAiLabel="시황 AI 심화"
                />
              ) : null}

              {/* 2.6 Notable Session Movers Strip */}
              {brief.notableMovers && brief.notableMovers.length > 0 ? (
                <section className="aio-card p-3.5 sm:px-4 sm:py-3" aria-label="오늘의 핵심 변동 종목">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h3 className="m-0 text-[13px] font-bold text-[var(--text-primary)]">
                      오늘의 주도 · 특징 종목 ({brief.session})
                    </h3>
                    <Link to="/market?tab=themes" className="text-[11.5px] font-medium text-[var(--accent)] no-underline hover:underline">
                      S&amp;P 500 지도 보기 →
                    </Link>
                  </div>
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {brief.notableMovers.slice(0, 8).map((m) => (
                      <Link
                        key={m.symbol}
                        to={`/stock/${encodeURIComponent(m.symbol)}`}
                        className="flex shrink-0 items-center gap-2.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 px-3 py-2 no-underline hover:border-[var(--accent)]"
                      >
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-mono text-[12.5px] font-bold text-[var(--text-primary)]">
                              {m.symbol}
                            </span>
                            <span className="max-w-[78px] truncate text-[11px] text-[var(--text-secondary)]">
                              {m.name}
                            </span>
                          </div>
                          <div className="tabular mt-0.5 text-[10.5px] text-[var(--text-muted)]">
                            {m.indexBp !== null ? `지수 ${m.indexBp > 0 ? '+' : ''}${m.indexBp.toFixed(0)}bp` : ''}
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

              {/* 3. Balanced 2-Column Main Grid */}
              <div className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-[minmax(0,1.32fr)_minmax(0,1fr)]">
                {/* Left: Editorial Ranked Top Catalysts */}
                <section className="aio-card flex h-full flex-col p-4 sm:p-5">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">주요 보도</h3>
                    <button
                      type="button"
                      onClick={() => setView('news')}
                      className="cursor-pointer border-0 bg-transparent p-0 text-[12px] font-medium text-[var(--accent)] hover:underline"
                    >
                      전체 {brief.topCatalysts.length}건 보기 →
                    </button>
                  </div>

                  <p className="mb-2 text-xs text-[var(--text-secondary)]">{newsTimingNote}</p>
                  {brief.topCatalysts.length === 0 ? (
                    <p className="m-0 rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-4 py-8 text-center text-[13px] text-[var(--text-secondary)]">
                      표시할 보도가 없습니다.
                    </p>
                  ) : (
                    <ul className="m-0 flex flex-1 list-none flex-col justify-between divide-y divide-[var(--border-subtle)] p-0">
                      {brief.topCatalysts.slice(0, 8).map((item, idx) => (
                        <li key={item.id} className="flex items-start gap-3 py-3 first:pt-2 last:pb-1">
                          <span className="tabular mt-0.5 w-6 shrink-0 font-mono text-[12px] font-semibold text-[var(--text-muted)]">
                            {String(idx + 1).padStart(2, '0')}
                          </span>
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              <span className="inline-flex items-center rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0 text-[10.5px] font-semibold text-[var(--text-secondary)]">
                                {categoryLabelKo(item.category)}
                              </span>
                              <span className="text-[var(--text-muted)]">{item.source}</span>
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
                              <p className="m-0 text-[13.5px] font-medium leading-snug text-[var(--text-primary)]">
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

                {/* Right Column: Screener Diff + Watchlist + Calendar */}
                <div className="flex h-full flex-col gap-4">
                  {/* Screener 2-Session Diff */}
                  <section className="aio-card p-4 sm:p-5">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">내 스크리너 변화</h3>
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
                              className="rounded-[var(--radius-control)] border border-[var(--status-good-border)] bg-[var(--status-good-bg)] p-2.5 text-center no-underline hover:opacity-90"
                            >
                              <div className="text-[11px] font-medium text-[var(--status-good)]">신규 통과</div>
                              <div className="kpi-num text-[20px] font-bold text-[var(--status-good)]">
                                {screenDiffSummary.diff.entered.length}
                              </div>
                            </Link>
                            <Link
                              to="/screener?diff=left"
                              className="rounded-[var(--radius-control)] border border-[var(--status-bad-border)] bg-[var(--status-bad-bg)] p-2.5 text-center no-underline hover:opacity-90"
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

                  {/* Watchlist Today with 1-Click Quick-Add Chips */}
                  <section className="aio-card p-4 sm:p-5">
                    <div className="mb-3 flex items-center justify-between gap-2">
                      <h3 className="m-0 inline-flex items-center gap-1.5 text-[16px] font-bold text-[var(--text-primary)]">
                        <Star className="h-4 w-4 text-[var(--text-muted)]" aria-hidden="true" />
                        관심 종목 오늘의 변동
                      </h3>
                      <Link
                        to="/portfolio"
                        className="text-[12px] font-medium text-[var(--accent)] no-underline hover:underline"
                      >
                        관리
                      </Link>
                    </div>
                    {watchedSymbols.length === 0 ? (
                      <div className="space-y-2.5 rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-3.5">
                        <p className="m-0 text-[12px] leading-snug text-[var(--text-secondary)]">
                          아직 관심 종목이 없습니다. 아래 대표 종목을 눌러 바로 추가하거나 스크리너에서 별표(★)를 선택하세요.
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
                                  {row?.name ?? ''}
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

                  {/* Upcoming Calendar (7d default / 30d toggle + detailed macro, earnings, holidays, events) */}
                  <section className="aio-card flex-1 p-4 sm:p-5">
                    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                      <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">
                        다가오는 주요 일정
                      </h3>
                      <div className="inline-flex overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5 text-[11px]">
                        {(
                          [
                            ['7d', '이번 주 (7일)'],
                            ['30d', '30일'],
                          ] as const
                        ).map(([w, label]) => (
                          <button
                            key={w}
                            type="button"
                            onClick={() => setCalWindow(w)}
                            className={`cursor-pointer rounded-[6px] border-0 px-2 py-0.5 font-semibold ${
                              calWindow === w
                                ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-xs'
                                : 'bg-transparent text-[var(--text-muted)]'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                    {chronologicalCalendar.length === 0 ? (
                      <p className="m-0 rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-3 py-4 text-center text-[12px] text-[var(--text-secondary)]">
                        해당 기간({calWindow === '7d' ? '7일' : '30일'})에 예정된 공식 일정이 없습니다.
                      </p>
                    ) : (
                      <ul className="aio-scroll m-0 flex max-h-[420px] list-none flex-col divide-y divide-[var(--border-subtle)] overflow-y-auto p-0 pr-1">
                        {chronologicalCalendar.map((ev) => {
                          const km = CALENDAR_KIND_META[ev.kind] ?? CALENDAR_KIND_META.other!;
                          return (
                            <li key={ev.id} className="flex flex-col gap-1 py-2.5 first:pt-0 last:pb-0">
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                                  <span className="tabular w-[36px] shrink-0 font-mono text-[11px] font-semibold text-[var(--text-secondary)]">
                                    {formatShortDate(ev.date)}
                                  </span>
                                  <span className="tabular inline-flex shrink-0 items-center rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0 font-mono text-[10px] font-semibold text-[var(--text-secondary)]">
                                    {computeDDay(ev.date, brief.session)}
                                  </span>
                                  <StatusBadge tone={km.tone} className="shrink-0 px-1.5 py-0 text-[10px]">
                                    {km.label}
                                  </StatusBadge>
                                  {ev.symbol && isRealStockSymbol(ev.symbol) ? (
                                    <Link
                                      to={`/stock/${encodeURIComponent(ev.symbol)}`}
                                      className="truncate text-[13px] font-semibold text-[var(--text-primary)] no-underline hover:text-[var(--accent)] hover:underline"
                                    >
                                      {ev.title}
                                    </Link>
                                  ) : (
                                    <span className="truncate text-[13px] font-medium text-[var(--text-primary)]">
                                      {ev.title}
                                    </span>
                                  )}
                                  {ev.importance === 'high' ? (
                                    <StatusBadge tone="bad" className="shrink-0 px-1.5 py-0 text-[9.5px]">
                                      핵심
                                    </StatusBadge>
                                  ) : null}
                                </div>
                                <span className="shrink-0 text-[10.5px] font-medium text-[var(--text-muted)]">
                                  {ev.market}
                                </span>
                              </div>

                              {(ev.timeKst || ev.consensus || ev.previous || ev.detail) ? (
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 pl-[42px] text-[11px] text-[var(--text-muted)] tabular">
                                  {ev.timeKst ? <span className="font-semibold text-[var(--text-secondary)]">{ev.timeKst}</span> : null}
                                  {ev.consensus ? <span>예상 {ev.consensus}</span> : null}
                                  {ev.previous ? <span>이전 {ev.previous}</span> : null}
                                  {ev.detail ? <span className="text-[var(--text-secondary)]">{ev.detail}</span> : null}
                                  {ev.url ? (
                                    <a
                                      href={ev.url}
                                      target="_blank"
                                      rel="noreferrer"
                                      className="text-[var(--accent)] no-underline hover:underline"
                                    >
                                      공시 ↗
                                    </a>
                                  ) : null}
                                </div>
                              ) : null}
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </section>
                </div>
              </div>

              {/* Compact 6-Axis Snapshot Row */}
              <section className="aio-card p-4">
                <div className="mb-2.5 flex items-center justify-between">
                  <span className="text-[13px] font-semibold text-[var(--text-secondary)]">시장 6축 요약</span>
                  <Link to="/market?tab=regime" className="text-[12px] font-medium text-[var(--accent)] no-underline hover:underline">
                    전환 조건 자세히 →
                  </Link>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
                  {brief.marketRegime.axes.map((ax) => (
                    <div
                      key={ax.axis}
                      className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-2.5"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[12px] font-medium text-[var(--text-secondary)]">
                          {AXIS_NAME_KO[ax.axis] ?? ax.axis}
                        </span>
                        <StatusBadge tone={axisStateToTone(ax.state)} className="px-1.5 py-0 text-[11px]">
                          {ax.label}
                        </StatusBadge>
                      </div>
                      <div className="tabular mt-1.5 text-[14px] font-bold text-[var(--text-primary)]">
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
          ) : null}

          {brief && activeView === 'news' ? (
            <div className="flex flex-col gap-4">
              <p className="m-0 text-xs text-[var(--text-secondary)]">{newsTimingNote}</p>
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
                            <span className="text-[var(--text-secondary)]">{item.source}</span>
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
                            <span className="text-[14px] font-medium text-[var(--text-primary)]">{item.headline}</span>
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
