import { useMemo, useState } from 'react';
import { ExternalLink, Scale, Search, Sparkles } from 'lucide-react';
import type { InstitutionalOutlooks2027 as OutlooksData } from '@aio/contracts';
import { StatusBadge } from './StatusBadge';

interface InstitutionalOutlooks2027Props {
  readonly data: OutlooksData | undefined;
  readonly onAskAi?: (prompt: string) => void;
}

type FilterCat = 'all' | 'ai' | 'rates' | 'diversification' | 'private';

const CAT_LABELS: Readonly<Record<FilterCat, string>> = {
  all: '전체',
  ai: 'AI·설비투자',
  rates: '금리·채권',
  diversification: '분산·비미국',
  private: '사모·인프라',
};

export function InstitutionalOutlooks2027({ data, onAskAi }: InstitutionalOutlooks2027Props) {
  const [cat, setCat] = useState<FilterCat>('all');
  const [query, setQuery] = useState('');

  if (!data) {
    return (
      <section className="aio-card p-6 text-center text-[13px] text-[var(--text-secondary)]">
        2027년 기관 전망 데이터를 불러오는 중입니다.
      </section>
    );
  }

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return data.reports.filter((r) => {
      if (cat !== 'all' && !r.categories.includes(cat)) return false;
      if (!q) return true;
      return (
        r.institution.toLowerCase().includes(q) ||
        r.title.toLowerCase().includes(q) ||
        r.aiView.toLowerCase().includes(q) ||
        r.ratesView.toLowerCase().includes(q) ||
        r.positioningTags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [cat, data.reports, query]);

  return (
    <div className="flex flex-col gap-4">
      {/* Header + Honest Boundary Note */}
      <section className="aio-card p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="max-w-[74ch] space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center rounded-[var(--radius-pill)] bg-[var(--accent-soft)] px-2 py-0.5 text-[10.5px] font-bold tracking-wide text-[var(--accent)]">
                2027 OUTLOOK
              </span>
              <h2 className="m-0 text-[18px] font-bold text-[var(--text-primary)]">
                글로벌 주요 {data.reports.length}개 기관 · 2027년 투자 전망 종합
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
              className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5 text-[12px] font-semibold text-[var(--accent)] hover:border-[var(--accent)]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              2027 전망 AI 비교
            </button>
          ) : null}
        </div>
      </section>

      {/* Consensus vs Divergence */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <section className="aio-card p-4 sm:p-5">
          <h3 className="m-0 mb-3 text-[15px] font-bold text-[var(--text-primary)]">
            기관들이 공통으로 합의한 4대 축
          </h3>
          <div className="space-y-2.5">
            {data.consensusThemes.map((t, idx) => (
              <div
                key={idx}
                className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="text-[13.5px] text-[var(--text-primary)]">{t.title}</strong>
                  <StatusBadge tone="good" className="px-2 py-0 text-[10.5px]">
                    {t.countLabel}
                  </StatusBadge>
                </div>
                <p className="mt-1 mb-0 text-[12px] leading-relaxed text-[var(--text-secondary)]">{t.summary}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="aio-card p-4 sm:p-5">
          <div className="mb-3 flex items-center gap-2">
            <Scale className="h-4 w-4 text-[var(--status-warn)]" />
            <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
              기관 간 시각이 가장 크게 갈리는 3대 쟁점
            </h3>
          </div>
          <div className="space-y-2.5">
            {data.divergences.map((d, idx) => (
              <div
                key={idx}
                className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-3"
              >
                <strong className="block text-[13.5px] text-[var(--text-primary)]">{d.topic}</strong>
                <div className="mt-2 grid grid-cols-1 gap-2 text-[11.5px] sm:grid-cols-2">
                  <div className="rounded bg-[var(--bg-surface)] p-2 text-[var(--text-secondary)]">{d.sideA}</div>
                  <div className="rounded bg-[var(--bg-surface)] p-2 text-[var(--text-secondary)]">{d.sideB}</div>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Filters + Compact Comparison Matrix */}
      <section className="aio-card p-4 sm:p-5">
        <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap gap-1.5">
            {(['all', 'ai', 'rates', 'diversification', 'private'] as const).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setCat(k)}
                className={`cursor-pointer rounded-[var(--radius-pill)] border px-2.5 py-1 text-[12px] font-semibold ${
                  cat === k
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                }`}
              >
                {CAT_LABELS[k]}
              </button>
            ))}
          </div>
          <div className="relative sm:w-[240px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="기관명·키워드 검색"
              className="h-8 w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-8 pr-2.5 text-[12px]"
            />
          </div>
        </div>

        {/* Comparison Table */}
        <div className="mb-4 overflow-x-auto rounded-[var(--radius-control)] border border-[var(--border-subtle)]">
          <table className="w-full min-w-[780px] border-collapse text-[12px]">
            <thead className="bg-[var(--bg-subtle)] text-[11px] text-[var(--text-secondary)]">
              <tr>
                <th className="px-3 py-2 text-left font-semibold">기관</th>
                <th className="px-2 py-2 text-left font-semibold">S&amp;P 500 목표</th>
                <th className="px-2 py-2 text-left font-semibold">금리 · 채권 시각</th>
                <th className="px-2 py-2 text-left font-semibold">AI 시각</th>
                <th className="px-3 py-2 text-right font-semibold">원문</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-[var(--bg-subtle)]/50">
                  <td className="px-3 py-2">
                    <div className="font-bold text-[var(--text-primary)]">{r.institution}</div>
                    <div className="text-[10.5px] text-[var(--text-muted)]">{r.publishedAt}</div>
                  </td>
                  <td className="px-2 py-2 tabular text-[var(--text-secondary)]">
                    {r.sp500Target ?? <span className="text-[var(--text-muted)]">—</span>}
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

        {/* Detailed Attributed Cards */}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {filtered.map((r) => (
            <article
              key={r.id}
              className="flex flex-col justify-between gap-2.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/35 p-4"
            >
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">{r.institution}</h4>
                      <span className="text-[11px] text-[var(--text-muted)]">{r.publishedAt}</span>
                      {r.accessNote ? <StatusBadge tone="warn" className="px-1.5 py-0 text-[10px]">{r.accessNote}</StatusBadge> : null}
                    </div>
                    <div className="text-[12px] text-[var(--text-secondary)]">{r.title}</div>
                  </div>
                  <a
                    href={r.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex shrink-0 items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--accent)] no-underline hover:border-[var(--accent)]"
                  >
                    리포트 <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                {r.epsForecast ? (
                  <div className="rounded bg-[var(--bg-surface)] px-2.5 py-1.5 text-[11.5px] font-medium text-[var(--text-primary)] tabular">
                    수치 참고: {r.epsForecast}
                  </div>
                ) : null}
                <p className="m-0 text-[12px] leading-snug text-[var(--text-secondary)]">
                  <strong>거시·물가:</strong> {r.gdpInflationView}
                </p>
                <ul className="m-0 list-disc space-y-1 pl-4 text-[12px] leading-snug text-[var(--text-secondary)]">
                  {r.keyTakeaways.map((tk, i) => (
                    <li key={i}>{tk}</li>
                  ))}
                </ul>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {r.positioningTags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[10.5px] font-medium text-[var(--text-secondary)]"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
