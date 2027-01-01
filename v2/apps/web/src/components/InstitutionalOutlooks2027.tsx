import { readableInk } from '@/lib/contrast';
import { useMemo, useState } from 'react';
import { BarChart3, ExternalLink, LayoutGrid, Scale, Search, Sparkles, Table2 } from 'lucide-react';
import type { InstitutionalOutlooks2027 as OutlooksData } from '@aio/contracts';
import { StatusBadge } from './StatusBadge';

interface InstitutionalOutlooks2027Props {
  readonly data: OutlooksData | undefined;
  readonly spxClose?: number | null;
  readonly onAskAi?: (prompt: string) => void;
}

type FilterCat = 'all' | 'ai' | 'rates' | 'diversification' | 'private';

const CAT_META: readonly {
  readonly id: Exclude<FilterCat, 'all'>;
  readonly label: string;
  readonly short: string;
  readonly color: string;
}[] = [
  { id: 'ai', label: 'AI·설비투자', short: 'AI', color: '#2563eb' },
  { id: 'rates', label: '금리·채권', short: '금리', color: '#d97706' },
  { id: 'diversification', label: '분산·비미국', short: '분산', color: '#0d9488' },
  { id: 'private', label: '사모·인프라', short: '사모', color: '#7c3aed' },
];

function parseConsensusRatio(countLabel: string, fallbackTotal: number): number {
  const m = /(\d+)\s*\/\s*(\d+)/.exec(countLabel);
  if (m) {
    const num = Number(m[1]);
    const den = Number(m[2]);
    if (den > 0) return Math.min(100, Math.round((num / den) * 100));
  }
  const single = /(\d+)/.exec(countLabel);
  if (single && fallbackTotal > 0) {
    return Math.min(100, Math.round((Number(single[1]) / fallbackTotal) * 100));
  }
  return 72;
}

export function InstitutionalOutlooks2027({ data, spxClose, onAskAi }: InstitutionalOutlooks2027Props) {
  const [cat, setCat] = useState<FilterCat>('all');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  const reports = data?.reports ?? [];

  // Category coverage stats across all 18 institutions
  const categoryStats = useMemo(() => {
    const total = reports.length || 1;
    return CAT_META.map((cm) => {
      const count = reports.filter((r) => r.categories.includes(cm.id)).length;
      return { ...cm, count, pct: Math.round((count / total) * 100) };
    });
  }, [reports]);

  // Top recurring positioning tags across all 18 reports
  const tagCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of reports) {
      for (const tag of r.positioningTags) map.set(tag, (map.get(tag) ?? 0) + 1);
    }
    return Array.from(map.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 12);
  }, [reports]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return reports.filter((r) => {
      if (cat !== 'all' && !r.categories.includes(cat)) return false;
      if (selectedTag && !r.positioningTags.includes(selectedTag)) return false;
      if (!q) return true;
      return (
        r.institution.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.aiView.toLowerCase().includes(q) ||
        r.ratesView.toLowerCase().includes(q) ||
        r.positioningTags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [cat, query, reports, selectedTag]);

  // KKR 2027 S&P 500 visual scale (Bear 6,500 / Base 8,200 / Bull 9,200)
  const kkrReport = useMemo(
    () => reports.find((r) => r.sp500Target && r.sp500Target.includes('8,200')),
    [reports],
  );

  if (!data) {
    return (
      <section className="aio-card p-6 text-center text-[13px] text-[var(--text-secondary)]">
        2027년 기관 전망 데이터를 불러오는 중입니다.
      </section>
    );
  }
  const scaleMin = 6000;
  const scaleMax = 9600;
  const posOf = (v: number) => Math.max(2, Math.min(98, ((v - scaleMin) / (scaleMax - scaleMin)) * 100));

  return (
    <div className="flex flex-col gap-4">
      {/* Header + Category Coverage Mini-KPIs */}
      <section className="aio-card space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-[76ch] space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-[var(--radius-pill)] bg-[var(--accent-soft)] px-2 py-0.5 text-[10.5px] font-bold tracking-wide text-[var(--accent)]">
                2027 OUTLOOK MAP
              </span>
              <h2 className="m-0 text-[18px] font-bold text-[var(--text-primary)]">
                글로벌 {data.reports.length}개 주요 기관 · 2027년 투자 전망 지도
              </h2>
              <StatusBadge tone="muted">정리일 {data.curatedAt}</StatusBadge>
            </div>
            <p className="m-0 text-[12px] leading-relaxed text-[var(--text-secondary)]">{data.curatorNote}</p>
          </div>
          {onAskAi ? (
            <button
              type="button"
              onClick={() =>
                onAskAi(`BlackRock·PIMCO·KKR·Apollo·Invesco·Citrini 등 ${data.reports.length}개 기관의 2027년 전망에서 공통 합의와 가장 크게 갈리는 쟁점(금리·AI·분산)을 현재 AIO 시장 상태와 연결해서 정리해 줘`)
              }
              className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-[12px] font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              2027 전망 AI 비교
            </button>
          ) : null}
        </div>

        {/* 4 Theme Coverage Visual Cards */}
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {categoryStats.map((cs) => {
            const active = cat === cs.id;
            return (
              <button
                key={cs.id}
                type="button"
                onClick={() => setCat(active ? 'all' : cs.id)}
                className={`flex cursor-pointer flex-col gap-1.5 rounded-[var(--radius-control)] border p-3 text-left transition-all ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]/45 shadow-xs'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/45 hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[12px]">
                  <strong className="text-[var(--text-primary)]">{cs.label}</strong>
                  <span className="tabular font-mono text-[12px] font-bold text-[var(--text-primary)]">
                    {cs.count}/{data.reports.length}
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${cs.pct}%`, backgroundColor: cs.color }}
                  />
                </div>
                <span className="tabular text-[10.5px] text-[var(--text-muted)]">
                  전체 기관의 {cs.pct}%가 핵심 의제로 다룸
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Visual Consensus Bars + Tug-of-War Divergences */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <section className="aio-card p-4 sm:p-5">
          <div className="mb-3 flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[var(--status-good)]" aria-hidden="true" />
            <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
              기관들이 공통으로 합의한 4대 축 (합의 밀도)
            </h3>
          </div>
          <div className="space-y-3">
            {data.consensusThemes.map((t, idx) => {
              const ratio = parseConsensusRatio(t.countLabel, data.reports.length);
              return (
                <div
                  key={idx}
                  className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/45 p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <strong className="text-[13.5px] text-[var(--text-primary)]">{t.title}</strong>
                    <StatusBadge tone="good" className="px-2 py-0 text-[10.5px]">
                      {t.countLabel}
                    </StatusBadge>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
                    <div
                      className="h-full rounded-full bg-[var(--status-good)]"
                      style={{ width: `${ratio}%` }}
                    />
                  </div>
                  <p className="mt-1.5 mb-0 text-[12px] leading-relaxed text-[var(--text-secondary)]">{t.summary}</p>
                </div>
              );
            })}
          </div>
        </section>

        <section className="aio-card p-4 sm:p-5">
          <div className="mb-3 flex items-center gap-2">
            <Scale className="h-4 w-4 text-[var(--status-warn)]" aria-hidden="true" />
            <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
              기관 간 시각이 가장 크게 갈리는 3대 쟁점 (VS 대결 구도)
            </h3>
          </div>
          <div className="space-y-3">
            {data.divergences.map((d, idx) => (
              <div
                key={idx}
                className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/35 p-3"
              >
                <strong className="block text-[13.5px] text-[var(--text-primary)]">{d.topic}</strong>
                <div className="mt-2 grid grid-cols-1 items-stretch gap-2 text-[11.5px] sm:grid-cols-[1fr_auto_1fr]">
                  <div className="rounded-[var(--radius-control)] border-l-[3px] border-[var(--accent)] bg-[var(--bg-surface)] p-2.5 leading-snug text-[var(--text-primary)]">
                    {d.sideA}
                  </div>
                  <span className="self-center text-center font-mono text-[10.5px] font-bold text-[var(--text-muted)]">
                    VS
                  </span>
                  <div className="rounded-[var(--radius-control)] border-l-[3px] border-[var(--status-warn)] bg-[var(--bg-surface)] p-2.5 leading-snug text-[var(--text-primary)]">
                    {d.sideB}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Visual Stance Heatmap Matrix + KKR S&P 500 Range Bar + Tag Cloud */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        {/* 18-Institution Visual Stance Heatmap */}
        <section className="aio-card p-4 sm:p-5">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
              18개 기관 핵심 관심 축 히트맵 (행 클릭 시 아래 카드 강조)
            </h3>
            <span className="text-[11px] text-[var(--text-muted)]">색상 점 = 해당 보고서의 핵심 강조 축</span>
          </div>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {data.reports.map((r) => {
              const isSelected = highlightedId === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setHighlightedId(isSelected ? null : r.id)}
                  className={`flex cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-control)] border px-2.5 py-1.5 text-left text-[12px] transition-colors ${
                    isSelected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 hover:border-[var(--border-strong)]'
                  }`}
                >
                  <span className="truncate font-semibold text-[var(--text-primary)]">{r.institution}</span>
                  <div className="flex shrink-0 items-center gap-1">
                    {CAT_META.map((cm) => {
                      const has = r.categories.includes(cm.id);
                      return (
                        <span
                          key={cm.id}
                          title={`${cm.label}: ${has ? '포함' : '미강조'}`}
                          style={{ color: has ? readableInk(cm.color) : undefined, backgroundColor: has ? cm.color : 'var(--bg-surface)' }}
                          className={`inline-flex h-5 w-8 items-center justify-center rounded text-[9.5px] font-bold ${
                            has ? 'text-white' : 'border border-[var(--border-subtle)] text-[var(--text-muted)]'
                          }`}
                        >
                          {cm.short}
                        </span>
                      );
                    })}
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* Right: KKR 2027 S&P 500 Visual Range + Positioning Tag Frequency */}
        <div className="flex flex-col gap-4">
          {kkrReport ? (
            <section className="aio-card space-y-2.5 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
                  공시 S&amp;P 500 2027 시나리오 범위 (KKR 기준)
                </h3>
                <StatusBadge tone="muted">단일 기관 명시치</StatusBadge>
              </div>
              <p className="m-0 text-[11.5px] text-[var(--text-secondary)]">
                18개 기관 중 KKR이 유일하게 S&amp;P 500 지수 목표 범위를 숫자로 제시했습니다(기본 8,200 · 약세 6,500 · 강세 9,200).
              </p>

              <div className="pt-5 pb-2 tabular">
                <div className="relative h-3 w-full rounded-full bg-[var(--bg-subtle)]">
                  {/* Bear-to-Bull span */}
                  <div
                    className="absolute bottom-0 top-0 rounded-full bg-gradient-to-r from-[#dc2626] via-[#2563eb] to-[#16a34a] opacity-85"
                    style={{
                      left: `${posOf(6500)}%`,
                      width: `${posOf(9200) - posOf(6500)}%`,
                    }}
                  />
                  {/* Current SPX close marker */}
                  {spxClose != null && spxClose >= scaleMin && spxClose <= scaleMax ? (
                    <div
                      className="absolute -top-5 -translate-x-1/2 text-center"
                      style={{ left: `${posOf(spxClose)}%` }}
                    >
                      <span className="whitespace-nowrap rounded bg-[var(--text-primary)] px-1.5 py-0.5 font-mono text-[10px] font-bold text-[var(--bg-surface)]">
                        현재 {Math.round(spxClose).toLocaleString('en-US')}
                      </span>
                      <div className="mx-auto h-4 w-0.5 bg-[var(--text-primary)]" />
                    </div>
                  ) : null}
                  {/* Base target marker */}
                  <div
                    className="absolute top-1/2 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-[#2563eb] shadow"
                    style={{ left: `${posOf(8200)}%` }}
                    title="KKR 기본 시나리오 8,200"
                  />
                </div>
                <div className="mt-2 flex items-center justify-between text-[11px] font-semibold">
                  <span className="text-[var(--status-bad)]">약세 6,500</span>
                  <span className="text-[var(--accent)]">기본 8,200</span>
                  <span className="text-[var(--status-good)]">강세 9,200</span>
                </div>
              </div>
            </section>
          ) : null}

          {/* Recurring Positioning Tags Frequency */}
          <section className="aio-card flex-1 space-y-2.5 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
                반복 등장 포지셔닝 키워드 (클릭해 필터)
              </h3>
              {selectedTag ? (
                <button
                  type="button"
                  onClick={() => setSelectedTag(null)}
                  className="cursor-pointer border-0 bg-transparent text-[11px] font-semibold text-[var(--accent)] hover:underline"
                >
                  태그 해제
                </button>
              ) : null}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {tagCounts.map(([tag, cnt]) => {
                const active = selectedTag === tag;
                return (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSelectedTag(active ? null : tag)}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] border px-2.5 py-1 text-[11.5px] font-medium ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:border-[var(--accent)]'
                    }`}
                  >
                    <span>{tag}</span>
                    <span className="tabular font-mono text-[10px] opacity-75">{cnt}</span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      {/* Filters + Cards / Table Switcher */}
      <section className="aio-card p-4 sm:p-5">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                setCat('all');
                setSelectedTag(null);
                setHighlightedId(null);
              }}
              className={`cursor-pointer rounded-[var(--radius-pill)] border px-2.5 py-1 text-[12px] font-semibold ${
                cat === 'all' && !selectedTag
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
              }`}
            >
              전체 ({data.reports.length})
            </button>
            {CAT_META.map((cm) => (
              <button
                key={cm.id}
                type="button"
                onClick={() => setCat(cat === cm.id ? 'all' : cm.id)}
                className={`cursor-pointer rounded-[var(--radius-pill)] border px-2.5 py-1 text-[12px] font-semibold ${
                  cat === cm.id
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
              >
                {cm.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative sm:w-[220px]">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="기관명·키워드 검색"
                className="h-8 w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-8 pr-2.5 text-[12px]"
              />
            </div>

            <div className="inline-flex overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5 text-[11.5px]">
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-[6px] border-0 px-2.5 py-1 font-semibold ${
                  viewMode === 'cards' ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-xs' : 'bg-transparent text-[var(--text-muted)]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                카드
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-[6px] border-0 px-2.5 py-1 font-semibold ${
                  viewMode === 'table' ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-xs' : 'bg-transparent text-[var(--text-muted)]'
                }`}
              >
                <Table2 className="h-3.5 w-3.5" />
                비교표
              </button>
            </div>
          </div>
        </div>

        {viewMode === 'table' ? (
          <div className="overflow-x-auto rounded-[var(--radius-control)] border border-[var(--border-subtle)]">
            <table className="w-full min-w-[760px] border-collapse text-[12px]">
              <thead className="bg-[var(--bg-subtle)] text-[11px] text-[var(--text-secondary)]">
                <tr>
                  <th className="px-3 py-2 text-left font-semibold">기관</th>
                  <th className="px-2 py-2 text-left font-semibold">핵심 축</th>
                  <th className="px-2 py-2 text-left font-semibold">금리 · 채권 시각</th>
                  <th className="px-2 py-2 text-left font-semibold">AI 시각</th>
                  <th className="px-3 py-2 text-right font-semibold">원문</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filtered.map((r) => (
                  <tr
                    key={r.id}
                    className={highlightedId === r.id ? 'bg-[var(--accent-soft)]/50' : 'hover:bg-[var(--bg-subtle)]/50'}
                  >
                    <td className="px-3 py-2">
                      <div className="font-bold text-[var(--text-primary)]">{r.institution}</div>
                      <div className="text-[10.5px] text-[var(--text-muted)]">{r.publishedAt}</div>
                    </td>
                    <td className="px-2 py-2">
                      <div className="flex flex-wrap gap-1">
                        {CAT_META.filter((cm) => r.categories.includes(cm.id)).map((cm) => (
                          <span
                            key={cm.id}
                            style={{ backgroundColor: cm.color, color: readableInk(cm.color) }}
                            className="rounded px-1.5 py-0.5 text-[9.5px] font-bold text-white"
                          >
                            {cm.short}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-2 py-2 text-[var(--text-secondary)]">{r.ratesView}</td>
                    <td className="px-2 py-2 text-[var(--text-secondary)]">{r.aiView}</td>
                    <td className="px-3 py-2 text-right">
                      <a
                        href={r.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-0.5 text-[var(--accent)] no-underline hover:underline"
                      >
                        보기 <ExternalLink className="h-3 w-3" />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {filtered.map((r) => {
              const isHighlighted = highlightedId === r.id;
              return (
                <article
                  key={r.id}
                  className={`flex flex-col justify-between gap-2.5 rounded-[var(--radius-control)] border p-4 transition-colors ${
                    isHighlighted
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]/25'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/35'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h4 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">{r.institution}</h4>
                          <span className="text-[11px] text-[var(--text-muted)]">{r.publishedAt}</span>
                          {CAT_META.filter((cm) => r.categories.includes(cm.id)).map((cm) => (
                            <span
                              key={cm.id}
                              style={{ backgroundColor: cm.color, color: readableInk(cm.color) }}
                              className="rounded px-1.5 py-0 text-[9.5px] font-bold text-white"
                            >
                              {cm.short}
                            </span>
                          ))}
                        </div>
                        <div className="mt-0.5 text-[12px] text-[var(--text-secondary)]">{r.title}</div>
                      </div>
                      <a
                        href={r.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex shrink-0 items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--accent)] no-underline hover:border-[var(--accent)]"
                      >
                        원문 <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>

                    <div className="grid grid-cols-1 gap-1.5 rounded-[var(--radius-control)] bg-[var(--bg-surface)] p-2.5 text-[11.5px] sm:grid-cols-2">
                      <div>
                        <span className="font-bold text-[var(--accent)]">AI 시각: </span>
                        <span className="text-[var(--text-primary)]">{r.aiView}</span>
                      </div>
                      <div>
                        <span className="font-bold text-[var(--status-warn)]">금리·채권: </span>
                        <span className="text-[var(--text-primary)]">{r.ratesView}</span>
                      </div>
                    </div>

                    {r.epsForecast ? (
                      <div className="rounded bg-[var(--accent-soft)]/50 px-2.5 py-1.5 text-[11.5px] font-semibold text-[var(--text-primary)] tabular">
                        수치 참고: {r.epsForecast}
                      </div>
                    ) : null}

                    <ul className="m-0 list-disc space-y-1 pl-4 text-[12px] leading-snug text-[var(--text-secondary)]">
                      {r.keyTakeaways.map((tk, i) => (
                        <li key={i}>{tk}</li>
                      ))}
                    </ul>
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {r.positioningTags.map((tag) => (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => setSelectedTag(selectedTag === tag ? null : tag)}
                        className={`cursor-pointer rounded-[var(--radius-pill)] border px-2 py-0.5 text-[10.5px] font-medium ${
                          selectedTag === tag
                            ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                            : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--accent)]'
                        }`}
                      >
                        {tag}
                      </button>
                    ))}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
