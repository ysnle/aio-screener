import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronDown, ChevronLeft, ChevronRight, List, X } from 'lucide-react';
import { resolveCohortPosition, useResearchCohortStore } from '@/lib/research-cohort';

interface ResearchCohortRailProps {
  readonly currentSymbol: string;
  readonly activeTab: string;
  readonly nameBySymbol?: ReadonlyMap<string, string>;
}

function isEditableTarget(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (el.isContentEditable) return true;
  return Boolean(el.closest('[role="dialog"], [contenteditable="true"]'));
}

export function ResearchCohortRail({
  currentSymbol,
  activeTab,
  nameBySymbol,
}: ResearchCohortRailProps) {
  const navigate = useNavigate();
  const cohort = useResearchCohortStore((s) => s.cohort);
  const clearCohort = useResearchCohortStore((s) => s.clearCohort);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const pos = resolveCohortPosition(cohort, currentSymbol);

  const goSymbol = (sym: string) => {
    setMenuOpen(false);
    const suffix = activeTab && activeTab !== 'overview' ? `?tab=${encodeURIComponent(activeTab)}` : '';
    navigate(`/stock/${encodeURIComponent(sym)}${suffix}`);
  };

  useLayoutEffect(() => {
    if (!pos) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return;
      if (document.querySelector('[role="dialog"], dialog[open]') || isEditableTarget(e.target)) return;
      const key = e.key.toLowerCase();
      if (key === 'j' && pos.nextSymbol) {
        e.preventDefault();
        goSymbol(pos.nextSymbol);
      } else if (key === 'k' && pos.prevSymbol) {
        e.preventDefault();
        goSymbol(pos.prevSymbol);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, navigate, pos]);

  useEffect(() => {
    if (!menuOpen) return;
    const onOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
  }, [menuOpen]);

  if (!cohort || !pos) return null;

  return (
    <div
      className="border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)]/75"
      aria-label="연속 탐색 목록"
    >
      <div className="mx-auto flex w-full max-w-[1440px] flex-wrap items-center justify-between gap-2 px-4 py-1.5 text-[12px] sm:px-5">
        <div className="flex min-w-0 items-center gap-2">
          <Link
            to={cohort.backTo}
            className="inline-flex min-w-0 items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-0.5 font-semibold text-[var(--accent)] no-underline hover:border-[var(--accent)]"
          >
            <List className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span className="max-w-[200px] truncate sm:max-w-[280px]">{cohort.label}</span>
          </Link>

          <div ref={menuRef} className="relative">
            <button
              type="button"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              className="tabular inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-transparent bg-transparent px-1.5 py-0.5 font-mono text-[11.5px] font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
            >
              <span>
                {pos.index + 1} / {pos.total}
              </span>
              <ChevronDown className="h-3 w-3" aria-hidden="true" />
            </button>

            {menuOpen ? (
              <div className="aio-scroll absolute left-0 top-full z-40 mt-1 max-h-[280px] w-[230px] overflow-y-auto rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] py-1 shadow-[var(--shadow-popover)]">
                {cohort.symbols.map((sym, idx) => {
                  const active = idx === pos.index;
                  const nm = nameBySymbol?.get(sym);
                  return (
                    <button
                      key={sym}
                      type="button"
                      onClick={() => goSymbol(sym)}
                      className={`flex w-full cursor-pointer items-center justify-between gap-2 border-0 px-3 py-1.5 text-left text-[12px] ${
                        active
                          ? 'bg-[var(--accent-soft)] font-bold text-[var(--accent)]'
                          : 'bg-transparent text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]'
                      }`}
                    >
                      <span className="min-w-0 truncate">
                        <span className="mr-1.5 font-mono text-[10.5px] text-[var(--text-muted)]">{idx + 1}</span>
                        <span className="font-mono font-bold">{sym}</span>
                        {nm ? <span className="ml-1.5 text-[11px] font-normal text-[var(--text-secondary)]">{nm}</span> : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : null}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="mr-1 hidden text-[10.5px] text-[var(--text-muted)] md:inline">
            단축키 <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1 font-mono text-[10px]">K</kbd> /{' '}
            <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1 font-mono text-[10px]">J</kbd>
          </span>
          <button
            type="button"
            disabled={!pos.prevSymbol}
            onClick={() => pos.prevSymbol && goSymbol(pos.prevSymbol)}
            className="inline-flex h-7 cursor-pointer items-center gap-0.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[11.5px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{pos.prevSymbol ?? '이전'}</span>
          </button>
          <button
            type="button"
            disabled={!pos.nextSymbol}
            onClick={() => pos.nextSymbol && goSymbol(pos.nextSymbol)}
            className="inline-flex h-7 cursor-pointer items-center gap-0.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 text-[11.5px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-40"
          >
            <span>{pos.nextSymbol ?? '다음'}</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={clearCohort}
            aria-label="연속 탐색 닫기"
            title="연속 탐색 닫기"
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[var(--radius-control)] border-0 bg-transparent text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
