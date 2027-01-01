import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  ChevronLeft,
  ChevronRight,
  Compass,
  Cpu,
  Globe2,
  Landmark,
  Search,
  Sparkles,
} from 'lucide-react';
import type { LibrarySnapshot } from '@aio/contracts';
import { StatusBadge } from './StatusBadge';
import { formatFullDate } from '@/lib/format';

type PrincipleEntry = LibrarySnapshot['principles'][number];

interface PrinciplesExplorerProps {
  readonly principles: readonly PrincipleEntry[];
  readonly initialQuery?: string;
  readonly onAskAi?: (prompt: string) => void;
}

const LEARNING_TRACKS = [
  {
    id: 'foundation',
    step: '01',
    title: '입문 · 시장의 뼈대',
    desc: '가격·수요·기업가치·리스크의 기초 원리부터 시작합니다.',
    categories: ['입문', '기초·시장 원리'],
    color: '#2563eb',
    icon: Compass,
  },
  {
    id: 'macro',
    step: '02',
    title: '거시 · 금리·통화정책',
    desc: '인플레이션·연준·채권금리·환율이 주식에 미치는 경로를 읽습니다.',
    categories: ['거시·통화정책'],
    color: '#d97706',
    icon: Landmark,
  },
  {
    id: 'ai-industry',
    step: '03',
    title: 'AI 인프라 · 산업 응용',
    desc: '전력·반도체·클라우드·모델로 이어지는 AI 산업 구조를 파악합니다.',
    categories: ['AI 인프라', '산업 응용'],
    color: '#0d9488',
    icon: Cpu,
  },
  {
    id: 'kr-advanced',
    step: '04',
    title: '한국 연결 · 심화 분석',
    desc: '글로벌 흐름이 한국 증시·수급·밸류체인에 닿는 지점을 깊게 봅니다.',
    categories: ['한국 연결', '심화'],
    color: '#7c3aed',
    icon: Globe2,
  },
] as const;

const CAT_COLORS: Readonly<Record<string, string>> = {
  입문: '#3b82f6',
  '기초·시장 원리': '#2563eb',
  '거시·통화정책': '#d97706',
  'AI 인프라': '#0d9488',
  '산업 응용': '#14b8a6',
  '한국 연결': '#7c3aed',
  심화: '#6366f1',
};

function parseArticleSections(bodyMarkdown: string, summary: string) {
  const blocks = bodyMarkdown
    .split(/\n{2,}/)
    .map((b) => b.trim())
    .filter((b) => b.length > 0);
  const normSummary = summary.replace(/\s+/g, ' ').trim();
  const filtered =
    blocks.length > 1 && blocks[0]!.replace(/\s+/g, ' ').trim() === normSummary
      ? blocks.slice(1)
      : blocks;

  const headings: { id: string; title: string }[] = [];
  const parsed = filtered.map((block, idx) => {
    const lines = block.split('\n');
    const first = lines[0]?.trim() ?? '';
    const headingMatch = /^\*\*(.+?)\*\*$/.exec(first);
    if (headingMatch) {
      const id = `sec-${idx}`;
      headings.push({ id, title: headingMatch[1]! });
      return {
        id,
        heading: headingMatch[1]!,
        text: lines.slice(1).join('\n').trim().replace(/\*\*(.+?)\*\*/g, '$1'),
      };
    }
    return {
      id: `sec-${idx}`,
      heading: null,
      text: block.replace(/\*\*(.+?)\*\*/g, '$1'),
    };
  });
  return { headings, parsed };
}

function estimateReadMinutes(text: string): number {
  const chars = text.replace(/\s+/g, '').length;
  return Math.max(1, Math.round(chars / 480));
}

export function PrinciplesExplorer({
  principles,
  initialQuery = '',
  onAskAi,
}: PrinciplesExplorerProps) {
  const reader = useRef<HTMLElement>(null);
  const readArticle = (id: string) => {
    setSelectedId(id);
    requestAnimationFrame(() => {
      reader.current?.scrollTo({ top: 0 });
      reader.current?.focus({ preventScroll: true });
      reader.current?.scrollIntoView({ block: 'nearest' });
    });
  };
  const [query, setQuery] = useState(initialQuery);
  const [activeTrack, setActiveTrack] = useState<string>('all');
  const [activeCategory, setActiveCategory] = useState<string>('ALL');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (initialQuery) {
      setQuery(initialQuery);
      setActiveTrack('all');
      setActiveCategory('ALL');
    }
  }, [initialQuery]);

  const categoryCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of principles) map.set(p.category, (map.get(p.category) ?? 0) + 1);
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [principles]);

  const trackCounts = useMemo(() => {
    return LEARNING_TRACKS.map((tr) => {
      const set = new Set<string>(tr.categories);
      const count = principles.filter((p) => set.has(p.category)).length;
      return { ...tr, count };
    });
  }, [principles]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const trackDef = LEARNING_TRACKS.find((t) => t.id === activeTrack);
    const trackSet = trackDef ? new Set<string>(trackDef.categories) : null;
    return principles.filter((p) => {
      if (trackSet && !trackSet.has(p.category)) return false;
      if (activeCategory !== 'ALL' && p.category !== activeCategory) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        p.summary.toLowerCase().includes(q)
      );
    });
  }, [activeCategory, activeTrack, principles, query]);

  const activeIdx = useMemo(() => {
    if (filtered.length === 0) return -1;
    const idx = filtered.findIndex((p) => p.id === selectedId);
    return idx >= 0 ? idx : 0;
  }, [filtered, selectedId]);

  const activeArticle = activeIdx >= 0 ? filtered[activeIdx]! : null;

  const { headings, parsed } = useMemo(() => {
    if (!activeArticle) return { headings: [], parsed: [] };
    return parseArticleSections(activeArticle.bodyMarkdown, activeArticle.summary);
  }, [activeArticle]);

  const relatedArticles = useMemo(() => {
    if (!activeArticle) return [];
    return principles
      .filter((p) => p.category === activeArticle.category && p.id !== activeArticle.id)
      .slice(0, 3);
  }, [activeArticle, principles]);

  return (
    <div className="flex flex-col gap-4">
      {/* Visual Learning Roadmap Header */}
      <section className="aio-card space-y-3.5 p-4 sm:p-5" aria-label="투자 원리 학습 지도">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <BookOpen className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
              <h2 className="m-0 text-[17px] font-bold text-[var(--text-primary)]">
                투자 원리 읽기
              </h2>
              {activeTrack !== 'all' || activeCategory !== 'ALL' ? (
                <button
                  type="button"
                  onClick={() => {
                    setActiveTrack('all');
                    setActiveCategory('ALL');
                  }}
                  className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--accent)]"
                >
                  전체 보기
                </button>
              ) : null}
            </div>
            <p className="mt-0.5 mb-0 text-[12px] text-[var(--text-secondary)]">
              처음이라면 ‘입문’부터, 관심 있는 분야가 있다면 주제별로 읽어보세요.
            </p>
          </div>
          <span className="tabular text-[12px] font-semibold text-[var(--text-secondary)]">
            현재 표시 {filtered.length}편
          </span>
        </div>

        {/* 4 Visual Learning Track Cards */}
        <div className="grid grid-cols-2 gap-2.5 xl:grid-cols-4">
          {trackCounts.map((tr) => {
            const Icon = tr.icon;
            const selected = activeTrack === tr.id;
            return (
              <button
                key={tr.id}
                aria-pressed={selected}
                type="button"
                onClick={() => {
                  setActiveTrack(selected ? 'all' : tr.id);
                  setActiveCategory('ALL');
                  setSelectedId(null);
                }}
                className={`flex cursor-pointer flex-col justify-between gap-2 rounded-[var(--radius-control)] border p-2.5 sm:p-3.5 text-left transition-all ${
                  selected
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50 shadow-xs'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/45 hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="inline-flex h-6 w-6 items-center justify-center rounded-md text-white"
                      style={{ backgroundColor: 'var(--accent)', color: 'var(--accent-ink)' }}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    </span>
                    <span className="font-mono text-[11px] font-bold text-[var(--text-muted)]">
                      {tr.step}
                    </span>
                  </div>
                  <span className="tabular rounded-[var(--radius-pill)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-bold text-[var(--text-primary)]">
                    {tr.count}편
                  </span>
                </div>
                <div>
                  <div className="text-[13.5px] font-bold text-[var(--text-primary)]">{tr.title}</div>
                  <p className="mt-0.5 mb-0 hidden text-[13px] leading-snug lg:block text-[var(--text-secondary)]">{tr.desc}</p>
                </div>
              </button>
            );
          })}
        </div>

        <details className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
          <summary className="cursor-pointer text-[13px] font-semibold text-[var(--accent)]">
            세부 주제 {activeCategory === 'ALL' ? '선택' : '· ' + activeCategory}
          </summary>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            <button
              type="button"
              onClick={() => {
                setActiveCategory('ALL');
                setActiveTrack('all');
              }}
              className={`cursor-pointer rounded-[var(--radius-pill)] border px-2 py-0.5 font-semibold ${
                activeCategory === 'ALL' && activeTrack === 'all'
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
              }`}
            >
              전체 ({principles.length})
            </button>
            {categoryCounts.map(([cat, count]) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setActiveCategory(activeCategory === cat ? 'ALL' : cat);
                  setActiveTrack('all');
                  setSelectedId(null);
                }}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] border px-2 py-0.5 font-medium ${
                  activeCategory === cat
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: CAT_COLORS[cat] ?? 'var(--accent)' }}
                />
                <span>{cat}</span>
                <span className="tabular text-[var(--text-muted)]">{count}</span>
              </button>
            ))}
          </div>
        </details>
      </section>

      {/* Master-Detail Editorial Reader */}
      <div className="grid grid-cols-1 gap-4 lg:h-[calc(100dvh-210px)] lg:min-h-[540px] lg:grid-cols-[330px_minmax(0,1fr)]">
        <aside className="aio-card flex min-h-0 flex-col gap-3 p-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="투자 원리 검색"
              placeholder="제목, 요약, 주제 검색"
              className="h-9 w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-8 pr-2.5 text-[12.5px]"
            />
          </div>

          <select
            className="h-10 w-full min-w-0 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 lg:hidden"
            aria-label="읽을 글 선택"
            value={activeArticle?.id ?? ''}
            disabled={!activeArticle}
            onChange={(event) => readArticle(event.target.value)}
          >
            {!activeArticle && <option value="">검색 결과 없음</option>}
            {filtered.map((p, index) => <option key={p.id} value={p.id}>{index + 1}. {p.title}</option>)}
          </select>
          <div className="aio-scroll hidden flex-1 space-y-1 overflow-y-auto pr-1.5 lg:block">
            {filtered.map((entry, idx) => {
              const isSelected = activeArticle?.id === entry.id;
              return (
                <button
                  key={entry.id}
                  type="button"
                  onClick={() => readArticle(entry.id)}
                  className={`flex w-full cursor-pointer items-start gap-2.5 rounded-[var(--radius-control)] border px-2.5 py-2 text-left transition-colors ${
                    isSelected
                      ? 'border-[var(--accent)]/60 bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-transparent bg-transparent text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  <span className="tabular mt-0.5 font-mono text-[10.5px] font-semibold text-[var(--text-muted)]">
                    {String(idx + 1).padStart(2, '0')}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-[10.5px]">
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: CAT_COLORS[entry.category] ?? 'var(--accent)' }}
                      />
                      <span className="truncate font-medium text-[var(--text-muted)]">{entry.category}</span>
                      <span className="ml-auto tabular text-[var(--text-muted)]">
                        약 {estimateReadMinutes(entry.bodyMarkdown)}분
                      </span>
                    </div>
                    <div className="mt-0.5 text-[13px] font-semibold leading-snug">{entry.title}</div>
                  </div>
                </button>
              );
            })}
            {filtered.length === 0 ? (
              <p className="m-0 px-2 py-6 text-center text-[12px] text-[var(--text-muted)]">
                조건에 맞는 원리 글이 없습니다.
              </p>
            ) : null}
          </div>
        </aside>

        <article ref={reader} tabIndex={-1} data-public-analysis="" className="aio-card aio-scroll flex min-h-0 flex-col justify-between overflow-y-auto p-5 sm:p-7">
          {activeArticle ? (
            <div className="max-w-[70ch] space-y-5">
              <header className="space-y-3 border-b border-[var(--border-subtle)] pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge tone="accent">{activeArticle.category}</StatusBadge>
                    <span className="tabular text-[11.5px] text-[var(--text-muted)]">
                      약 {estimateReadMinutes(activeArticle.bodyMarkdown)}분 읽기 · 검증일 {formatFullDate(activeArticle.verifiedAt)}
                    </span>
                  </div>
                  {onAskAi ? (
                    <button
                      type="button"
                      onClick={() =>
                        onAskAi(`'${activeArticle.title}' 원리를 초보자도 이해할 수 있게 비유와 현재 시장 사례로 쉽게 풀어서 설명해 줘`)
                      }
                      className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)]"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      쉽게 풀어서 물어보기
                    </button>
                  ) : null}
                </div>

                <h2 className="m-0 text-[22px] font-bold leading-snug tracking-[-0.025em] text-[var(--text-primary)]">
                  {activeArticle.title}
                </h2>

                <div className="rounded-[var(--radius-control)] border-l-[3px] border-[var(--accent)] bg-[var(--bg-subtle)]/80 px-4 py-3">
                  <div className="mb-0.5 text-[10.5px] font-bold uppercase tracking-wide text-[var(--accent)]">
                    핵심 한 줄 요약
                  </div>
                  <p className="m-0 text-[13.5px] leading-relaxed text-[var(--text-primary)]">
                    {activeArticle.summary}
                  </p>
                </div>

                {headings.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
                    <span className="font-semibold text-[var(--text-muted)]">이 글의 구성:</span>
                    {headings.map((h, i) => (
                      <span
                        key={h.id}
                        className="rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[var(--text-secondary)]"
                      >
                        {i + 1}. {h.title}
                      </span>
                    ))}
                  </div>
                ) : null}
              </header>

              <div className="space-y-4">
                {parsed.map((sec) => (
                  <section key={sec.id} className="space-y-1.5">
                    {sec.heading ? (
                      <h3 className="m-0 text-[15.5px] font-bold tracking-[-0.015em] text-[var(--text-primary)]">
                        {sec.heading}
                      </h3>
                    ) : null}
                    {sec.text ? (
                      <p className="m-0 whitespace-pre-wrap text-[14.5px] leading-[1.8] text-[var(--text-primary)]">
                        {sec.text}
                      </p>
                    ) : null}
                  </section>
                ))}
              </div>

              {activeArticle.sources.length > 0 ? (
                <div className="border-t border-[var(--border-subtle)] pt-3 text-[12px] text-[var(--text-muted)]">
                  <strong className="text-[var(--text-secondary)]">참고 출처: </strong>
                  {activeArticle.sources.join(' · ')}
                </div>
              ) : null}

              {/* Sequential Prev / Next + Related Cards */}
              <footer className="space-y-4 border-t border-[var(--border-subtle)] pt-4">
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    disabled={activeIdx <= 0}
                    onClick={() => activeIdx > 0 && readArticle(filtered[activeIdx - 1]!.id)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-[12px] font-semibold text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40 hover:bg-[var(--bg-subtle)]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                    이전 원리
                  </button>
                  <span className="tabular text-[11.5px] text-[var(--text-muted)]">
                    {activeIdx + 1} / {filtered.length}
                  </span>
                  <button
                    type="button"
                    disabled={activeIdx < 0 || activeIdx >= filtered.length - 1}
                    onClick={() => activeIdx < filtered.length - 1 && readArticle(filtered[activeIdx + 1]!.id)}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-1.5 text-[12px] font-semibold text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40 hover:bg-[var(--bg-subtle)]"
                  >
                    다음 원리
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {relatedArticles.length > 0 ? (
                  <div className="space-y-2">
                    <div className="text-[12px] font-bold text-[var(--text-secondary)]">
                      같은 주제의 이어 읽기 ({activeArticle.category})
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {relatedArticles.map((rel) => (
                        <button
                          key={rel.id}
                          type="button"
                          onClick={() => readArticle(rel.id)}
                          className="flex cursor-pointer flex-col gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-2.5 text-left hover:border-[var(--accent)]"
                        >
                          <span className="text-[12.5px] font-bold leading-snug text-[var(--text-primary)]">
                            {rel.title}
                          </span>
                          <span className="line-clamp-2 text-[11px] text-[var(--text-muted)]">
                            {rel.summary}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : null}
              </footer>
            </div>
          ) : (
            <p className="m-0 text-[13px] text-[var(--text-secondary)]">표시할 검증 완료 원리 글이 없습니다.</p>
          )}
        </article>
      </div>
    </div>
  );
}
