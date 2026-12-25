import { useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

interface DisclosureCardProps {
  readonly title: string;
  readonly summary: string;
  readonly badge?: ReactNode;
  readonly defaultOpen?: boolean;
  readonly mobileCollapsed?: boolean;
  readonly children: ReactNode;
  readonly className?: string;
}

/**
 * Progressive-disclosure card whose collapsed header always states the conclusion/content
 * (PRODUCT.md #4), cutting visual scroll burden without hiding deep evidence.
 */
export function DisclosureCard({
  title,
  summary,
  badge,
  defaultOpen = true,
  mobileCollapsed = false,
  children,
  className = '',
}: DisclosureCardProps) {
  const [open, setOpen] = useState(() => {
    if (mobileCollapsed && typeof window !== 'undefined' && window.innerWidth < 768) {
      return false;
    }
    return defaultOpen;
  });

  return (
    <section className={`aio-card ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className={`flex w-full cursor-pointer items-center justify-between gap-3 border-0 bg-transparent px-4 py-3 text-left hover:bg-[var(--bg-subtle)]/50 sm:px-5 ${open ? 'rounded-t-[var(--radius-card)]' : 'rounded-[var(--radius-card)]'}`}
      >
        <div className="min-w-0 flex-1 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[14.5px] font-bold text-[var(--text-primary)]">{title}</span>
            {badge}
          </div>
          <p className="m-0 truncate text-[12px] text-[var(--text-secondary)]">{summary}</p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] font-semibold text-[var(--text-secondary)]">
          {open ? '접기' : '펼치기'}
          {open ? <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />}
        </span>
      </button>

      {open ? (
        <div className="border-t border-[var(--border-subtle)] p-4 sm:p-5">{children}</div>
      ) : null}
    </section>
  );
}
