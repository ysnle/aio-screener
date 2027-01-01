import { matchesNewsTopic, TREND_TOPICS } from '@aio/domain';
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bookmark,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  ExternalLink,
  FileText,
  Flame,
  Search,
  Sparkles,
  Star,
} from 'lucide-react';
import type {
  DailyBrief,
  NewsArchiveItem,
  NewsArchiveSnapshot,
  NewsSourceKind,
} from '@aio/contracts';
import {
  categoryLabelKo,
  formatShortDate,
  isRealStockSymbol,
  polishTranslatedHeadline,
} from '@/lib/format';
import { useUserUniverse } from '@/lib/user-universe';
import { useVaultStore } from '@/store/vault';
import { SectionReadingCard } from './SectionReadingCard';
import { StatusBadge } from './StatusBadge';

interface NewsArchiveSectionProps {
  readonly brief: DailyBrief;
  readonly archive: NewsArchiveSnapshot | null;
  readonly initialQuery?: string;
  readonly initialOnlyMyStocks?: boolean;
  readonly onAskAi?: (section?: string, prompt?: string) => void;
}

type SourceFilter = 'all' | NewsSourceKind | 'my_stocks' | 'scrapped';

const SOURCE_KIND_LABEL: Readonly<Record<NewsSourceKind, string>> = {
  wire: '외신 속보',
  telegram: '리서치 요약',
  filing: '실적·공시',
  kr: '한국',
};

const PAGE_SIZE = 15;

function formatKstTimeOnly(iso: string | null): string {
  if (!iso) return '';
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return '';
  const kst = new Date(ms + 9 * 3_600_000);
  const hh = String(kst.getUTCHours()).padStart(2, '0');
  const mm = String(kst.getUTCMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

function buildFallbackItemsFromBrief(brief: DailyBrief): readonly NewsArchiveItem[] {
  const weekdays = ['일', '월', '화', '수', '목', '금', '토'] as const;
  return brief.topCatalysts.map((cat, idx) => {
    const day = cat.publishedAt ? new Date(Date.parse(cat.publishedAt) + 9 * 3_600_000).toISOString().slice(0, 10) : brief.session;
    const dow = weekdays[new Date(`${day}T12:00:00Z`).getUTCDay()] ?? '월';
    return {
      id: `cat-${cat.id}`,
      localDateKst: day as NewsArchiveItem['localDateKst'],
      weekdayKo: dow,
      publishedAt: cat.publishedAt,
      timeBasis: cat.timeBasis,
      headline: cat.headline,
      summaryLines: cat.summary ? [cat.summary] : undefined,
      source: cat.source,
      sourceKind: cat.market === 'KR' ? 'kr' : cat.eventKind === 'filing' ? 'filing' : 'wire',
      sourceUrl: cat.sourceUrl,
      category: cat.category,
      symbols: cat.symbols,
      market: cat.market ?? 'US',
      tier: cat.tier,
      verified: cat.verified,
      isPick: idx < 4,
      pickReason: idx < 4 ? '주요 외신 핵심 속보' : null,
      importanceScore: 200 - idx,
    };
  });
}

export function NewsArchiveSection({
  brief,
  archive,
  initialQuery = '',
  initialOnlyMyStocks = false,
  onAskAi,
}: NewsArchiveSectionProps) {
  const scraps = useVaultStore((s) => s.scraps);
  const toggleScrap = useVaultStore((s) => s.toggleScrap);
  const universe = useUserUniverse();

  const [selectedDay, setSelectedDay] = useState<string>('ALL');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>(initialOnlyMyStocks ? 'my_stocks' : 'all');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [topicQuery, setTopicQuery] = useState(initialQuery);
  const [query, setQuery] = useState<string>(initialQuery);
  const deferredQuery = useDeferredValue(query);
  const [page, setPage] = useState<number>(1);
  const [expandedIds, setExpandedIds] = useState<ReadonlySet<string>>(() => new Set());

  useEffect(() => {
    if (initialQuery) {
      setTopicQuery(initialQuery);
      setQuery(initialQuery);
      setCategoryFilter('all');
      setSourceFilter('all');
      setSelectedDay('ALL');
      setPage(1);
    }
  }, [initialQuery]);

  useEffect(() => {
    if (initialOnlyMyStocks) {
      setSourceFilter('my_stocks');
      setSelectedDay('ALL');
      setPage(1);
    }
  }, [initialOnlyMyStocks]);

  const allItems = useMemo<readonly NewsArchiveItem[]>(
    () => (archive && archive.items.length > 0 ? archive.items : buildFallbackItemsFromBrief(brief)),
    [archive, brief],
  );

  const picks = useMemo<readonly NewsArchiveItem[]>(
    () =>
      archive && archive.picks.length > 0
        ? archive.picks
        : brief.aioPicks && brief.aioPicks.length > 0
          ? brief.aioPicks
          : allItems.slice(0, 4),
    [allItems, archive, brief.aioPicks],
  );

  const trendKeywords = archive?.trendKeywords ?? brief.trendKeywords ?? [];

  const mySymbolSet = universe.mySymbolSet;

  const scrapIdSet = useMemo(() => new Set(scraps.map((x) => x.id)), [scraps]);

  const categories = useMemo(
    () => Array.from(new Set(allItems.map((i) => i.category))).sort(),
    [allItems],
  );

  const filteredItems = useMemo(() => {
    const q = deferredQuery.trim().toLowerCase();
    const topic = topicQuery && topicQuery === deferredQuery && TREND_TOPICS.find(t => t.query === topicQuery);
    return allItems.filter((item) => {
      if (selectedDay !== 'ALL' && item.localDateKst !== selectedDay) return false;
      if (sourceFilter === 'my_stocks') {
        if (!item.symbols.some((s) => mySymbolSet.has(s.toUpperCase()))) return false;
      } else if (sourceFilter === 'scrapped') {
        if (!scrapIdSet.has(item.id)) return false;
      } else if (sourceFilter !== 'all' && item.sourceKind !== sourceFilter) {
        return false;
      }
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (topic) return matchesNewsTopic(topic, item);
      if (!q) return true;
      return (
        item.headline.toLowerCase().includes(q) ||
        item.source.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.symbols.some((s) => s.toLowerCase().includes(q)) ||
        (item.summaryLines ?? []).some((line) => line.toLowerCase().includes(q))
      );
    });
  }, [allItems, categoryFilter, deferredQuery, mySymbolSet, topicQuery, scrapIdSet, selectedDay, sourceFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    setPage(1);
  }, [selectedDay, sourceFilter, categoryFilter, query]);

  const pageItems = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredItems.slice(start, start + PAGE_SIZE);
  }, [filteredItems, safePage]);

  // Group current page's items by KST date for calm editorial reading
  const groupedPageItems = useMemo(() => {
    const groups: { date: string; weekdayKo: string; items: NewsArchiveItem[] }[] = [];
    for (const it of pageItems) {
      const last = groups[groups.length - 1];
      if (last && last.date === it.localDateKst) {
        last.items.push(it);
      } else {
        groups.push({ date: it.localDateKst, weekdayKo: it.weekdayKo, items: [it] });
      }
    }
    return groups;
  }, [pageItems]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleToggleScrap = (item: NewsArchiveItem) => {
    toggleScrap({
      id: item.id,
      kind: item.sourceKind === 'filing' ? 'filing' : item.sourceKind === 'telegram' ? 'research' : 'news',
      headline: item.headline,
      summaryLines: item.summaryLines,
      source: item.source,
      sourceUrl: item.sourceUrl,
      date: item.localDateKst,
      symbols: item.symbols,
    });
  };

  const renderPagination = () => {
    if (totalPages <= 1) return null;
    const nums: (number | 'ellipsis')[] = [];
    for (let i = 1; i <= totalPages; i += 1) {
      if (i === 1 || i === totalPages || Math.abs(i - safePage) <= 1) {
        nums.push(i);
      } else if (nums[nums.length - 1] !== 'ellipsis') {
        nums.push('ellipsis');
      }
    }
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
        <span className="tabular text-[var(--text-muted)]">
          {safePage} / {totalPages} 페이지 · 총 <strong className="text-[var(--text-primary)]">{filteredItems.length}</strong>건
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex h-7 cursor-pointer items-center gap-0.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[11.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            이전
          </button>
          {nums.map((n, idx) =>
            n === 'ellipsis' ? (
              <span key={`el-${idx}`} className="px-1 text-[var(--text-muted)]">…</span>
            ) : (
              <button
                key={n}
                type="button"
                onClick={() => setPage(n)}
                aria-current={n === safePage ? 'page' : undefined}
                className={`tabular inline-flex h-7 min-w-[28px] cursor-pointer items-center justify-center rounded-[var(--radius-control)] border px-2 text-[11.5px] font-semibold ${
                  n === safePage
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                {n}
              </button>
            ),
          )}
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex h-7 cursor-pointer items-center gap-0.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[11.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            다음
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--text-muted)]">
        <span>
          뉴스 수록 기간　{archive ? `${formatShortDate(archive.windowStart)} – ${formatShortDate(archive.windowEnd)}` : brief.session}
        </span>
        {trendKeywords.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1">
            {trendKeywords.slice(0, 5).map((tk) => (
              <button
                key={tk.keyword}
                type="button"
                onClick={() => {
                  const next = topicQuery === tk.query ? '' : tk.query;
                  setTopicQuery(next); setQuery(next); setSelectedDay('ALL');
                  setSourceFilter('all'); setCategoryFilter('all'); setPage(1);
                }}
                className={`cursor-pointer rounded-[var(--radius-pill)] border px-2 py-0.5 text-[11px] font-medium ${
                  topicQuery === tk.query
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent)]'
                }`}
              >
                #{tk.keyword}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {brief.screenReadings?.news?.status === 'verified' ? (
        <SectionReadingCard
          title="뉴스 흐름 AI 핵심 요약"
          paragraphs={brief.screenReadings.news.text.split(/\n+/).filter(Boolean)}
          onAskAi={
            onAskAi
              ? () => onAskAi('news', '이번 주 주요 뉴스들이 시장 방향과 핵심 섹터에 주는 영향을 정리해 줘')
              : undefined
          }
        />
      ) : null}

      {/* AIO PICK — Must-Read Core Stories of the Week */}
      {picks.length > 0 ? (
        <section className="aio-card p-4 sm:p-5" aria-label="AIO PICK 이번 주 핵심 소식">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
              <h3 className="m-0 text-[15px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
                이번 주 주요 소식
              </h3>
              <StatusBadge tone="accent" className="px-2 py-0 text-[10.5px]">
                {picks.length}건 선별
              </StatusBadge>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {picks.map((item) => {
              const isExpanded = expandedIds.has(`pick-${item.id}`);
              const isScrapped = scrapIdSet.has(item.id);
              const hasBullets = (item.summaryLines?.length ?? 0) > 0;
              return (
                <article
                  key={item.id}
                  className="flex flex-col justify-between gap-2.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/45 p-3.5 transition-colors hover:border-[var(--border-strong)]"
                >
                  <div className="space-y-1.5" data-public-analysis="">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                        <span className="inline-flex items-center gap-0.5 rounded-[var(--radius-pill)] bg-[var(--accent)] px-2 py-0 text-[10px] font-bold text-[var(--accent-ink)]">
                          <Flame className="h-2.5 w-2.5" aria-hidden="true" />
                          AIO PICK
                        </span>
                        {item.pickReason ? (
                          <span className="font-semibold text-[var(--accent)]">{item.pickReason}</span>
                        ) : null}
                        <span className="tabular text-[var(--text-muted)]">
                          {formatShortDate(item.localDateKst)}({item.weekdayKo})
                          {formatKstTimeOnly(item.publishedAt) ? ` ${formatKstTimeOnly(item.publishedAt)}` : ''}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleToggleScrap(item)}
                        aria-label={isScrapped ? '스크랩 해제' : '스크랩 저장'}
                        title={isScrapped ? '스크랩 해제' : '스크랩 저장'}
                        className={`inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded border-0 bg-transparent transition-colors ${
                          isScrapped
                            ? 'text-[var(--accent)]'
                            : 'text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <Bookmark className={`h-3.5 w-3.5 ${isScrapped ? 'fill-current' : ''}`} />
                      </button>
                    </div>

                    <h4 className="m-0 text-[13.5px] font-bold leading-snug text-[var(--text-primary)]">
                      {polishTranslatedHeadline(item.headline)}
                    </h4>

                    {hasBullets ? (
                      <div>
                        <button
                          type="button"
                          onClick={() => toggleExpand(`pick-${item.id}`)}
                          aria-expanded={isExpanded}
                          className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-tag)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent)] hover:border-[var(--accent)]"
                        >
                          <FileText className="h-3 w-3" />
                          {isExpanded ? '핵심 요약 접기' : `${item.summaryLines!.length}줄 핵심 요약 보기`}
                          {isExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                        </button>
                        {isExpanded ? (
                          <ul className="mt-2 mb-0 space-y-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-[12px] leading-relaxed text-[var(--text-secondary)]">
                            {item.summaryLines!.map((line, i) => (
                              <li key={i} className="ml-3 list-disc">
                                {line}
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </div>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)]/70 pt-2 text-[11px]">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-medium text-[var(--text-secondary)]">{item.source}</span>
                      {item.symbols.slice(0, 3).map((sym) =>
                        isRealStockSymbol(sym) ? (
                          <Link
                            key={sym}
                            to={`/stock/${encodeURIComponent(sym)}`}
                            className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0 font-mono text-[10px] font-semibold text-[var(--accent)] no-underline hover:border-[var(--accent)]"
                          >
                            {sym}
                          </Link>
                        ) : null,
                      )}
                    </div>
                    {item.sourceUrl ? (
                      <a
                        href={item.sourceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-0.5 font-medium text-[var(--accent)] no-underline hover:underline"
                      >
                        원문
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Main 7-Day Cumulative Paginated Archive */}
      <section className="aio-card p-4 sm:p-5" aria-label="주간 누적 뉴스 아카이브">
        {/* Day-of-Week Cumulative Selector Strip */}
        {archive && archive.days.length > 0 ? (
          <div className="mb-3.5 flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedDay('ALL')}
              className={`shrink-0 cursor-pointer rounded-[var(--radius-pill)] border px-3 py-1 text-[12px] font-semibold ${
                selectedDay === 'ALL'
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              전체 7일 <span className="tabular opacity-85">{archive.totalCount}</span>
            </button>
            {archive.days.map((d) => (
              <button
                key={d.date}
                type="button"
                disabled={d.count === 0}
                onClick={() => setSelectedDay(d.date)}
                className={`shrink-0 cursor-pointer rounded-[var(--radius-pill)] border px-2.5 py-1 text-[12px] font-medium disabled:cursor-not-allowed disabled:opacity-40 ${
                  selectedDay === d.date
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-bold text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <span className="tabular">{formatShortDate(d.date)}</span>
                <span className="ml-0.5">({d.weekdayKo})</span>
                <span className="tabular ml-1 text-[11px]">{d.count}</span>
              </button>
            ))}
          </div>
        ) : null}

        {/* Search + Source Channel Tabs + Topic Filter */}
        <div className="mb-4 flex flex-col gap-3">
          <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative flex-1 lg:max-w-[360px]">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" aria-hidden="true" />
              <input
                type="text"
                value={query}
                onChange={(e) => { setTopicQuery(''); setQuery(e.target.value); }}
                placeholder="헤드라인, 요약 내용, 티커, 출처 검색"
                aria-label="주간 뉴스 검색"
                className="h-9 w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-9 pr-3 text-[13px] text-[var(--text-primary)]"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['all', '전체'],
                  ['wire', '외신 속보'],
                  ['telegram', '리서치 요약'],
                  ['filing', '실적·공시'],
                  ['kr', '한국'],
                  ['my_stocks', '★ 내 종목'],
                  ['scrapped', `스크랩 (${scraps.length})`],
                ] as readonly (readonly [SourceFilter, string])[]
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSourceFilter(id)}
                  className={`cursor-pointer rounded-[var(--radius-pill)] border px-2.5 py-1 text-[11.5px] font-semibold ${
                    sourceFilter === id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`cursor-pointer rounded-[var(--radius-pill)] border px-2.5 py-0.5 text-[11.5px] font-medium ${
                categoryFilter === 'all'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              전체 주제
            </button>
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`cursor-pointer rounded-[var(--radius-pill)] border px-2.5 py-0.5 text-[11.5px] font-medium ${
                  categoryFilter === cat
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                {categoryLabelKo(cat)}
              </button>
            ))}
          </div>
        </div>

        {/* Top Pagination */}
        {totalPages > 1 ? (
          <div className="mb-3 border-b border-[var(--border-subtle)] pb-3">{renderPagination()}</div>
        ) : null}

        {/* Date-Grouped News List */}
        {filteredItems.length === 0 ? (
          <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-4 py-10 text-center text-[13px] text-[var(--text-secondary)]">
            {sourceFilter === 'my_stocks' && mySymbolSet.size === 0 ? (
              <div className="space-y-2">
                <p className="m-0">보유하거나 등록한 관심 종목이 아직 없습니다.</p>
                <p className="m-0 text-[12px] text-[var(--text-muted)]">
                  포트폴리오에 거래를 기록하거나 종목 화면에서 별표(<Star className="inline h-3 w-3" />)를 누르면 해당 종목 소식만 모아 볼 수 있습니다.
                </p>
              </div>
            ) : (
              '선택한 요일·필터 조건에 맞는 뉴스·소식이 없습니다.'
            )}
          </div>
        ) : (
          <div className="space-y-4">
            {groupedPageItems.map((group) => (
              <div key={group.date}>
                <div className="mb-1 flex items-center gap-2 border-b border-[var(--border-subtle)] pb-1.5">
                  <span className="h-2 w-2 rounded-full bg-[var(--accent)]" aria-hidden="true" />
                  <h4 className="tabular m-0 font-mono text-[12px] font-bold text-[var(--text-primary)]">
                    {group.date} ({group.weekdayKo})
                  </h4>
                  <span className="text-[11px] text-[var(--text-muted)]">
                    이 페이지 {group.items.length}건
                  </span>
                </div>

                <ul className="m-0 flex list-none flex-col divide-y divide-[var(--border-subtle)] p-0">
                  {group.items.map((item) => {
                    const isExpanded = expandedIds.has(item.id);
                    const isScrapped = scrapIdSet.has(item.id);
                    const hasBullets = (item.summaryLines?.length ?? 0) > 0;
                    const timeStr = formatKstTimeOnly(item.publishedAt);
                    return (
                      <li key={item.id} className="flex items-start gap-3 py-2.5">
                        <span className="tabular mt-0.5 w-11 shrink-0 font-mono text-[11.5px] font-medium text-[var(--text-muted)]">
                          {timeStr || formatShortDate(item.localDateKst)}
                        </span>

                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                            {item.isPick ? (
                              <span className="rounded-[var(--radius-pill)] bg-[var(--accent)] px-1.5 py-0 text-[9.5px] font-bold text-[var(--accent-ink)]">
                                PICK
                              </span>
                            ) : null}
                            <span
                              className={`inline-flex items-center rounded-[var(--radius-pill)] px-2 py-0 text-[10px] font-semibold ${
                                item.sourceKind === 'filing'
                                  ? 'bg-[var(--status-good-bg)] text-[var(--status-good)]'
                                  : item.sourceKind === 'telegram'
                                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                                    : item.sourceKind === 'kr'
                                      ? 'bg-[var(--status-warn-bg)] text-[var(--status-warn)]'
                                      : 'border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                              }`}
                            >
                              {SOURCE_KIND_LABEL[item.sourceKind]}
                            </span>
                            {!(item.sourceKind === 'kr' && (item.category.toLowerCase() === 'kr' || item.category.toLowerCase() === 'korea')) ? (
                              <span className="rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0 text-[10px] font-medium text-[var(--text-secondary)]">
                                {categoryLabelKo(item.category)}
                              </span>
                            ) : null}
                            <span className="font-medium text-[var(--text-secondary)]">{item.source}</span>
                            {item.symbols.slice(0, 4).map((sym) =>
                              isRealStockSymbol(sym) ? (
                                <Link
                                  key={sym}
                                  to={`/stock/${encodeURIComponent(sym)}`}
                                  className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0 font-mono text-[10px] font-semibold text-[var(--accent)] no-underline hover:border-[var(--accent)]"
                                >
                                  {sym}
                                </Link>
                              ) : null,
                            )}
                          </div>

                          <div className="flex items-start justify-between gap-2.5">
                            <div className="min-w-0 flex-1 space-y-1.5" data-public-analysis="">
                              <div className="text-[13.5px] font-medium leading-snug text-[var(--text-primary)]">
                                {polishTranslatedHeadline(item.headline)}
                              </div>

                              {hasBullets ? (
                                <div>
                                  <button
                                    type="button"
                                    onClick={() => toggleExpand(item.id)}
                                    aria-expanded={isExpanded}
                                    className="inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-[11.5px] font-semibold text-[var(--accent)] hover:underline"
                                  >
                                    {isExpanded ? '요약 접기' : `${item.summaryLines!.length}줄 요약 펼치기`}
                                    {isExpanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                                  </button>
                                  {isExpanded ? (
                                    <ul className="mt-1.5 mb-0 space-y-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/65 px-3 py-2 text-[12px] leading-relaxed text-[var(--text-secondary)]">
                                      {item.summaryLines!.map((line, idx) => (
                                        <li key={idx} className="ml-3 list-disc">
                                          {line}
                                        </li>
                                      ))}
                                    </ul>
                                  ) : null}
                                </div>
                              ) : null}
                            </div>

                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleToggleScrap(item)}
                                aria-label={isScrapped ? '스크랩 해제' : '스크랩 저장'}
                                title={isScrapped ? '스크랩 해제' : '스크랩 저장'}
                                className={`inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border-0 bg-transparent ${
                                  isScrapped
                                    ? 'text-[var(--accent)]'
                                    : 'text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                                }`}
                              >
                                <Bookmark className={`h-3.5 w-3.5 ${isScrapped ? 'fill-current' : ''}`} />
                              </button>
                              {item.sourceUrl ? (
                                <a
                                  href={item.sourceUrl}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-0.5 text-[11.5px] font-medium text-[var(--accent)] no-underline hover:underline"
                                >
                                  원문
                                  <ExternalLink className="h-3 w-3" />
                                </a>
                              ) : null}
                            </div>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
          </div>
        )}

        {/* Bottom Pagination */}
        {totalPages > 1 ? (
          <div className="mt-4 border-t border-[var(--border-subtle)] pt-3">{renderPagination()}</div>
        ) : null}
      </section>
    </div>
  );
}
