import { useState } from 'react';
import { ChevronDown, ChevronUp, ShieldCheck, Sparkles } from 'lucide-react';
import { StatusBadge } from './StatusBadge';

export interface SectionReadingCardProps {
  readonly title: string;
  readonly paragraphs: readonly string[];
  readonly badgeLabel?: string;
  readonly diagnosis?: string | null;
  readonly metaText?: string | null;
  readonly defaultExpanded?: boolean;
  readonly previewCount?: number;
  readonly onAskAi?: () => void;
  readonly askAiLabel?: string;
  readonly className?: string;
}

/**
 * Balanced 2-layer interpretation card:
 * shows the first key paragraph immediately so users grasp the "so what",
 * while keeping deeper paragraphs cleanly collapsible to prevent walls of text.
 */
export function SectionReadingCard({
  title,
  paragraphs,
  badgeLabel = '사실 기반 해석',
  diagnosis = null,
  metaText = null,
  defaultExpanded = false,
  previewCount = 1,
  onAskAi,
  askAiLabel = 'AI 해설 묻기',
  className = '',
}: SectionReadingCardProps) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const cleanParagraphs = paragraphs.map((p) => p.trim()).filter((p) => p.length > 0);
  if (cleanParagraphs.length === 0) return null;

  const visibleCount = Math.max(1, Math.min(previewCount, cleanParagraphs.length));
  const lead = cleanParagraphs.slice(0, visibleCount);
  const rest = cleanParagraphs.slice(visibleCount);

  return (
    <section
      className={`aio-card border-l-[3px] border-l-[var(--accent)] p-4 sm:px-5 sm:py-4 ${className}`}
      aria-label={title}
      data-public-analysis=""
    >
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="m-0 text-[14.5px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">{title}</h3>
          <StatusBadge tone="accent" className="gap-1 px-2 py-0 text-[10.5px]">
            <ShieldCheck className="h-3 w-3" aria-hidden="true" />
            {badgeLabel}
          </StatusBadge>
          {diagnosis ? (
            <StatusBadge tone="warn" className="px-2 py-0 text-[10.5px]">
              {diagnosis}
            </StatusBadge>
          ) : null}
          {metaText ? (
            <span className="tabular text-[11px] text-[var(--text-muted)]">{metaText}</span>
          ) : null}
        </div>
        {onAskAi ? (
          <button
            type="button"
            onClick={onAskAi}
            className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--accent)] hover:border-[var(--accent)] hover:bg-[var(--accent-soft)]"
          >
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            {askAiLabel}
          </button>
        ) : null}
      </div>

      <div className="space-y-2">
        {lead.map((para, idx) => (
          <p
            key={idx}
            className={`m-0 max-w-[86ch] leading-[1.72] ${
              idx === 0
                ? 'text-[13.5px] text-[var(--text-primary)]'
                : 'text-[13px] text-[var(--text-secondary)]'
            }`}
          >
            {para}
          </p>
        ))}
      </div>

      {rest.length > 0 ? (
        <div className="mt-2.5">
          {expanded ? (
            <div className="space-y-2 border-t border-[var(--border-subtle)] pt-2.5">
              {rest.map((para, idx) => (
                <p
                  key={idx}
                  className="m-0 max-w-[88ch] text-[13px] leading-[1.7] text-[var(--text-secondary)]"
                >
                  {para}
                </p>
              ))}
            </div>
          ) : null}
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="mt-1.5 inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-[12px] font-semibold text-[var(--accent)] hover:underline"
          >
            {expanded ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                해석 접기
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                전체 해석 펼치기 (+{rest.length}문단)
              </>
            )}
          </button>
        </div>
      ) : null}
    </section>
  );
}
