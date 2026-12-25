import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, ExternalLink, Search, Trash2, X } from 'lucide-react';
import { isRealStockSymbol } from '@/lib/format';
import { useVaultStore } from '@/store/vault';
import { StatusBadge } from './StatusBadge';

interface ScrapsDrawerProps {
  readonly open: boolean;
  readonly onClose: () => void;
}

const KIND_LABEL: Readonly<Record<string, string>> = {
  news: '뉴스',
  research: '리서치 요약',
  filing: '실적·공시',
  principle: '원리',
};

export function ScrapsDrawer({ open, onClose }: ScrapsDrawerProps) {
  const scraps = useVaultStore((s) => s.scraps);
  const removeScrap = useVaultStore((s) => s.removeScrap);
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, open]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return scraps;
    return scraps.filter(
      (s) =>
        s.headline.toLowerCase().includes(q) ||
        s.source.toLowerCase().includes(q) ||
        s.symbols.some((sym) => sym.toLowerCase().includes(q)) ||
        (s.summaryLines ?? []).some((line) => line.toLowerCase().includes(q)),
    );
  }, [query, scraps]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/35"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="내 스크랩함"
    >
      <div className="flex h-full w-full max-w-[440px] flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-popover)]">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
          <div className="flex items-center gap-2">
            <Bookmark className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <h2 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">내 스크랩함</h2>
            <span className="tabular rounded-[var(--radius-pill)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-secondary)]">
              {scraps.length}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="스크랩함 닫기"
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[var(--radius-tag)] border-0 bg-transparent text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 px-4 py-2.5">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="스크랩한 헤드라인·종목 검색"
              aria-label="스크랩 검색"
              className="h-8 w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-8 pr-3 text-[12.5px] text-[var(--text-primary)]"
            />
          </div>
          <p className="mt-1.5 mb-0 text-[11px] text-[var(--text-muted)]">
            모든 스크랩은 이 기기(브라우저 로컬 저장소)에만 저장되며 서버로 전송되지 않습니다.
          </p>
        </div>

        <div className="aio-scroll flex-1 overflow-y-auto p-4">
          {filtered.length === 0 ? (
            <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)]/70 px-4 py-10 text-center text-[13px] text-[var(--text-secondary)]">
              {scraps.length === 0
                ? '저장된 스크랩이 없습니다. 주간 뉴스에서 북마크 아이콘을 눌러 다시 볼 소식을 담아두세요.'
                : '검색어와 일치하는 스크랩이 없습니다.'}
            </div>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {filtered.map((item) => (
                <li
                  key={item.id}
                  className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                      <StatusBadge tone="muted" className="px-1.5 py-0 text-[10px]">
                        {KIND_LABEL[item.kind] ?? '소식'}
                      </StatusBadge>
                      <span className="font-medium text-[var(--text-secondary)]">{item.source}</span>
                      <span className="tabular font-mono text-[var(--text-muted)]">{item.date}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeScrap(item.id)}
                      aria-label="스크랩 삭제"
                      className="inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[var(--text-muted)] hover:text-[var(--status-bad)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="mt-1.5 text-[13px] font-semibold leading-snug text-[var(--text-primary)]">
                    {item.headline}
                  </div>

                  {item.summaryLines && item.summaryLines.length > 0 ? (
                    <ul className="mt-2 mb-0 space-y-1 rounded bg-[var(--bg-surface)] px-2.5 py-2 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
                      {item.summaryLines.map((line, i) => (
                        <li key={i} className="ml-3 list-disc">
                          {line}
                        </li>
                      ))}
                    </ul>
                  ) : null}

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <div className="flex flex-wrap gap-1">
                      {item.symbols.slice(0, 4).map((sym) =>
                        isRealStockSymbol(sym) ? (
                          <Link
                            key={sym}
                            to={`/stock/${encodeURIComponent(sym)}`}
                            onClick={onClose}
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
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
