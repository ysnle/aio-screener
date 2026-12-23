import { useMemo, useState } from 'react';
import { BookMarked, ChevronDown, ChevronUp, Search, Sparkles, Tag, X } from 'lucide-react';
import type { LibrarySnapshot } from '@aio/contracts';
import { StatusBadge } from '@/components/StatusBadge';

type GlossaryEntry = LibrarySnapshot['glossary'][number];

interface GlossaryExplorerProps {
  readonly glossary: readonly GlossaryEntry[];
  readonly query: string;
  readonly onQueryChange: (q: string) => void;
  readonly onAskAi?: (prompt: string) => void;
}

const ESSENTIAL_CHIPS: readonly {
  readonly query: string;
  readonly label: string;
  readonly hint: string;
  readonly color: string;
}[] = [
  { query: 'PCE', label: 'PCE', hint: '연준 물가지표', color: '#d97706' },
  { query: '하이일드', label: '하이일드 스프레드', hint: '신용 위기 온도계', color: '#dc2626' },
  { query: 'RRG', label: 'RRG', hint: '섹터 순환매 지도', color: '#0d9488' },
  { query: 'VIX', label: 'VIX', hint: '시장 공포·변동성', color: '#7c3aed' },
  { query: '50일', label: '50일 이동평균', hint: '기관 수급 기준선', color: '#2563eb' },
  { query: '분배일', label: '분배일', hint: '기관 매도 압력', color: '#ea580c' },
  { query: 'FTD', label: 'FTD', hint: '하락장 반등 확인', color: '#059669' },
  { query: '13F', label: '13F 공시', hint: '대가 분기 보유', color: '#4f46e5' },
];

const CAT_PALETTE = [
  '#2563eb',
  '#0d9488',
  '#d97706',
  '#7c3aed',
  '#dc2626',
  '#059669',
  '#4f46e5',
  '#ea580c',
  '#0284c7',
  '#9333ea',
  '#65a30d',
  '#e11d48',
  '#0891b2',
  '#64748b',
] as const;

function splitLeadSentence(text: string): { lead: string; rest: string } {
  const clean = text.trim();
  if (clean.length <= 145) return { lead: clean, rest: '' };
  // Prefer ending at first Korean/English sentence boundary between 55 and 160 chars
  const slice = clean.slice(0, 170);
  const boundaryIdx = Math.max(
    slice.indexOf('. ', 55),
    slice.indexOf('다. ', 45) >= 0 ? slice.indexOf('다. ', 45) + 1 : -1,
  );
  if (boundaryIdx >= 45 && boundaryIdx < clean.length - 12) {
    return {
      lead: clean.slice(0, boundaryIdx + 1).trim(),
      rest: clean.slice(boundaryIdx + 1).trim(),
    };
  }
  return {
    lead: `${clean.slice(0, 138).trim()}…`,
    rest: clean,
  };
}

export function GlossaryExplorer({
  glossary,
  query,
  onQueryChange,
  onAskAi,
}: GlossaryExplorerProps) {
  const [selectedCat, setSelectedCat] = useState<string>('ALL');
  const [expandedKeys, setExpandedKeys] = useState<ReadonlySet<string>>(() => new Set());
  const [visibleLimit, setVisibleLimit] = useState<number>(60);

  const categoryStats = useMemo(() => {
    const map = new Map<string, number>();
    for (const g of glossary) {
      map.set(g.category, (map.get(g.category) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([name, count], idx) => ({
        name,
        count,
        pct: glossary.length > 0 ? (count / glossary.length) * 100 : 0,
        color: CAT_PALETTE[idx % CAT_PALETTE.length]!,
      }));
  }, [glossary]);

  const catColorMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const c of categoryStats) m.set(c.name, c.color);
    return m;
  }, [categoryStats]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return glossary.filter((g) => {
      if (selectedCat !== 'ALL' && g.category !== selectedCat) return false;
      if (!q) return true;
      return (
        g.term.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q) ||
        g.definition.toLowerCase().includes(q) ||
        g.aliases.some((a) => a.toLowerCase().includes(q))
      );
    });
  }, [glossary, query, selectedCat]);

  const toggleExpand = (key: string) => {
    setExpandedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const shown = filtered.slice(0, visibleLimit);

  return (
    <div className="flex flex-col gap-4">
      {/* 1. Search + Essential Beginner Quick-Jump Strip */}
      <section className="aio-card p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <BookMarked className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
              <h2 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">
                투자 용어 사전 ({glossary.length}개 수록 · {categoryStats.length}개 분야)
              </h2>
            </div>
            <p className="mt-1 mb-0 text-[12.5px] text-[var(--text-secondary)]">
              차트·브리핑·리서치에서 마주치는 낯선 지표를 <strong>핵심 한 줄 요약 → 실전 예시 → 관련어 점프</strong> 구조로 바로 이해할 수 있습니다.
            </p>
          </div>
          <span className="tabular rounded-[var(--radius-pill)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[12px] font-semibold text-[var(--text-secondary)]">
            현재 표시 {filtered.length}개
          </span>
        </div>

        {/* Search Input */}
        <div className="relative mb-3.5 max-w-[520px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--text-muted)]" />
          <input
            type="text"
            value={query}
            onChange={(e) => {
              onQueryChange(e.target.value);
              setVisibleLimit(60);
            }}
            placeholder="용어, 영문 약어, 설명 검색 (예: PCE, OAS, VCP, RRG, PER)"
            aria-label="용어 사전 검색"
            className="h-10 w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-9 pr-9 text-[13px]"
          />
          {query ? (
            <button
              type="button"
              onClick={() => onQueryChange('')}
              aria-label="검색어 지우기"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer border-0 bg-transparent p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : null}
        </div>

        {/* 8 Core Beginner Quick-Jump Chips */}
        <div className="mb-4">
          <div className="mb-1.5 text-[11.5px] font-bold text-[var(--text-muted)]">
            화면에서 자주 나오는 핵심 용어 바로찾기
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-8">
            {ESSENTIAL_CHIPS.map((chip) => {
              const active = query.trim().toLowerCase() === chip.query.toLowerCase();
              return (
                <button
                  key={chip.query}
                  type="button"
                  onClick={() => {
                    setSelectedCat('ALL');
                    onQueryChange(active ? '' : chip.query);
                    setVisibleLimit(60);
                  }}
                  className={`flex cursor-pointer flex-col items-start rounded-[var(--radius-control)] border px-2.5 py-2 text-left transition-all ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: chip.color }}
                      aria-hidden="true"
                    />
                    <span className="truncate text-[12px] font-bold text-[var(--text-primary)]">
                      {chip.label}
                    </span>
                  </div>
                  <span className="mt-0.5 truncate text-[10.5px] text-[var(--text-muted)]">
                    {chip.hint}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Visual Category Distribution Bar + All 14 Category Pills */}
        <div className="space-y-2 border-t border-[var(--border-subtle)] pt-3">
          <div
            className="flex h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]"
            role="img"
            aria-label="분야별 용어 분포 막대"
          >
            {categoryStats.map((cat) => (
              <button
                key={cat.name}
                type="button"
                title={`${cat.name} (${cat.count}개)`}
                onClick={() => {
                  setSelectedCat((prev) => (prev === cat.name ? 'ALL' : cat.name));
                  setVisibleLimit(60);
                }}
                className="h-full cursor-pointer border-0 p-0 transition-opacity"
                style={{
                  width: `${cat.pct}%`,
                  backgroundColor: cat.color,
                  opacity: selectedCat === 'ALL' || selectedCat === cat.name ? 1 : 0.25,
                }}
              />
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="용어 분야 필터">
            <button
              type="button"
              onClick={() => {
                setSelectedCat('ALL');
                setVisibleLimit(60);
              }}
              className={`cursor-pointer rounded-[var(--radius-pill)] border px-2.5 py-1 text-[11.5px] font-semibold ${
                selectedCat === 'ALL'
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
              }`}
            >
              전체 ({glossary.length})
            </button>
            {categoryStats.map((cat) => {
              const active = selectedCat === cat.name;
              return (
                <button
                  key={cat.name}
                  type="button"
                  onClick={() => {
                    setSelectedCat(active ? 'ALL' : cat.name);
                    setVisibleLimit(60);
                  }}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] border px-2.5 py-1 text-[11.5px] font-medium ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] font-semibold text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                  }`}
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: cat.color }}
                    aria-hidden="true"
                  />
                  <span>{cat.name}</span>
                  <span className="tabular text-[10.5px] opacity-75">{cat.count}</span>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* 2. Summary-First Expandable Glossary Cards */}
      {filtered.length === 0 ? (
        <div className="aio-card space-y-2 p-8 text-center">
          <p className="m-0 text-[13.5px] font-semibold text-[var(--text-primary)]">
            검색 조건에 맞는 용어가 없습니다.
          </p>
          <p className="m-0 text-[12px] text-[var(--text-muted)]">
            영문 약어(예: PER, FTD, OAS)나 카테고리 필터를 해제해 다시 찾아보세요.
          </p>
          <button
            type="button"
            onClick={() => {
              onQueryChange('');
              setSelectedCat('ALL');
            }}
            className="mt-2 cursor-pointer rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-[12px] font-semibold text-[var(--text-primary)]"
          >
            필터 초기화
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {shown.map((entry) => {
              const cardKey = `${entry.category}::${entry.term}`;
              const isExpanded = expandedKeys.has(cardKey);
              const { lead, rest } = splitLeadSentence(entry.definition);
              const hasMore = rest.length > 0;
              const catColor = catColorMap.get(entry.category) ?? '#64748b';

              return (
                <article
                  key={cardKey}
                  className="aio-card flex flex-col justify-between gap-2.5 p-4"
                  style={{ borderTop: `3px solid ${catColor}` }}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="m-0 text-[15px] font-bold leading-snug text-[var(--text-primary)]">
                        {entry.term}
                      </h3>
                      <StatusBadge tone="muted" className="shrink-0 px-1.5 py-0 text-[10.5px]">
                        {entry.category}
                      </StatusBadge>
                    </div>

                    <p className="m-0 text-[13px] leading-[1.65] text-[var(--text-primary)]">
                      {isExpanded ? entry.definition : lead}
                    </p>

                    {hasMore ? (
                      <button
                        type="button"
                        onClick={() => toggleExpand(cardKey)}
                        className="inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-[11.5px] font-semibold text-[var(--accent)] hover:underline"
                      >
                        {isExpanded ? (
                          <>
                            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>핵심 요약만 보기</span>
                          </>
                        ) : (
                          <>
                            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>자세한 설명 펼치기</span>
                          </>
                        )}
                      </button>
                    ) : null}

                    {entry.example ? (
                      <div className="rounded-[var(--radius-control)] border-l-2 border-[var(--accent)]/60 bg-[var(--bg-subtle)] px-2.5 py-2 text-[12px] leading-snug text-[var(--text-secondary)]">
                        <strong className="mr-1 text-[var(--text-primary)]">실전 예시</strong>
                        {entry.example}
                      </div>
                    ) : null}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5">
                    <div className="flex flex-wrap items-center gap-1">
                      {entry.aliases.length > 0 ? (
                        <>
                          <Tag className="h-3 w-3 text-[var(--text-muted)]" aria-hidden="true" />
                          {entry.aliases.slice(0, 4).map((alias) => (
                            <button
                              key={alias}
                              type="button"
                              onClick={() => {
                                setSelectedCat('ALL');
                                onQueryChange(alias);
                                setVisibleLimit(60);
                              }}
                              className="cursor-pointer rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10.5px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                            >
                              {alias}
                            </button>
                          ))}
                        </>
                      ) : (
                        <span className="text-[10.5px] text-[var(--text-muted)]">독립 개념</span>
                      )}
                    </div>

                    {onAskAi ? (
                      <button
                        type="button"
                        onClick={() =>
                          onAskAi(
                            `투자 용어 '${entry.term}'을(를) 지금 미국·한국 증시 흐름에 빗대어 초보자도 10초 만에 이해할 수 있게 예시로 설명해줘.`,
                          )
                        }
                        className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-transparent bg-transparent px-1.5 py-0.5 text-[11px] font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)]"
                      >
                        <Sparkles className="h-3 w-3" aria-hidden="true" />
                        <span>AI 예시</span>
                      </button>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>

          {filtered.length > visibleLimit ? (
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setVisibleLimit((n) => n + 60)}
                className="cursor-pointer rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-2 text-[12.5px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
              >
                60개 더 보기 ({filtered.length - visibleLimit}개 남음)
              </button>
              <button
                type="button"
                onClick={() => setVisibleLimit(filtered.length)}
                className="cursor-pointer rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3.5 py-2 text-[12.5px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                전체 {filtered.length}개 펼치기
              </button>
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
