import { useEffect, useRef, useState } from 'react';
import { BookOpen, Check, Copy, Sparkles } from 'lucide-react';
import {
  lookupGlossaryTerm,
  type GlossaryEntry,
  type QuickGlossaryHit,
} from '@/lib/glossary-lookup';

interface SelectionAiPopoverProps {
  readonly glossary?: readonly GlossaryEntry[] | null;
  readonly onNeedGlossary?: () => void;
  readonly onAskAi: (prompt: string) => void;
}

interface SelectionState {
  readonly text: string;
  readonly glossaryHit: QuickGlossaryHit | null;
  readonly top: number;
  readonly left: number;
  readonly placement: 'above' | 'below';
}

function isIgnoredSelectionContainer(node: Node | null): boolean {
  const el = node instanceof HTMLElement ? node : node?.parentElement ?? null;
  if (!el) return true;
  if (!el.closest('main [data-public-analysis]')) return true;
  if (el.closest('input, textarea, select, [contenteditable="true"], [role="dialog"], [aria-label="AI 리서치 도우미"]')) {
    return true;
  }
  return false;
}

export function SelectionAiPopover({ glossary = null, onNeedGlossary, onAskAi }: SelectionAiPopoverProps) {
  const [selection, setSelection] = useState<SelectionState | null>(null);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);
  const requestedGlossaryRef = useRef(false);
  const dismissedByEscRef = useRef(false);
  const prevGlossaryRef = useRef<readonly GlossaryEntry[] | null>(glossary);
  const onNeedGlossaryRef = useRef(onNeedGlossary);
  onNeedGlossaryRef.current = onNeedGlossary;

  const clearCopyTimer = () => {
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = null;
    }
  };

  useEffect(() => {
    const syncSelection = () => {
      clearCopyTimer();
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || sel.rangeCount !== 1) {
        setSelection(null);
        return;
      }
      const raw = sel.toString().replace(/\s+/g, ' ').trim();
      if (raw.length < 2 || raw.length > 280) {
        setSelection(null);
        return;
      }
      const range = sel.getRangeAt(0);
      if (isIgnoredSelectionContainer(range.commonAncestorContainer)) {
        setSelection(null);
        return;
      }
      // Zero-boot-cost lazy warmup: only fetch library.json on first public-analysis selection.
      if (glossary === null && !requestedGlossaryRef.current && raw.length <= 48) {
        requestedGlossaryRef.current = true;
        onNeedGlossaryRef.current?.();
      }
      const glossaryHit = lookupGlossaryTerm(raw, glossary);
      if (!glossaryHit && (raw.length < 8 || raw.length > 280)) {
        setSelection(null);
        return;
      }
      const rect = range.getBoundingClientRect();
      if (rect.width <= 0 && rect.height <= 0) {
        setSelection(null);
        return;
      }
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const pad = 12;
      const halfW = glossaryHit ? Math.min(162, Math.floor((vw - pad * 2) / 2)) : 108;
      const clampedLeft = Math.max(halfW + pad, Math.min(vw - halfW - pad, rect.left + rect.width / 2));
      const estHeight = glossaryHit ? 228 : 48;
      const canPlaceAbove = rect.top >= estHeight + pad && rect.top <= vh + estHeight;
      const placement: 'above' | 'below' = canPlaceAbove ? 'above' : 'below';
      const top =
        placement === 'above'
          ? Math.max(estHeight + pad, Math.min(vh - pad, rect.top - 10))
          : Math.max(pad, Math.min(vh - estHeight - pad, rect.bottom + 10));
      setCopied(false);
      setSelection({ text: raw, glossaryHit, top, left: clampedLeft, placement });
    };

    const clearOnEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        dismissedByEscRef.current = true;
        setSelection(null);
      }
    };
    const onPointerSelection = () => {
      dismissedByEscRef.current = false;
      syncSelection();
    };
    const syncKeyboardSelection = (e: KeyboardEvent) => {
      if (e.shiftKey && /^(Arrow(Left|Right|Up|Down)|Home|End|PageUp|PageDown)$/.test(e.key)) {
        dismissedByEscRef.current = false;
        syncSelection();
      }
    };
    const clearOnScroll = () => setSelection(null);

    if (!prevGlossaryRef.current && glossary && requestedGlossaryRef.current && !dismissedByEscRef.current) {
      syncSelection();
    }
    prevGlossaryRef.current = glossary;

    document.addEventListener('mouseup', onPointerSelection);
    document.addEventListener('keyup', syncKeyboardSelection);
    window.addEventListener('scroll', clearOnScroll, true);
    window.addEventListener('keydown', clearOnEscape);
    return () => {
      clearCopyTimer();
      document.removeEventListener('mouseup', onPointerSelection);
      document.removeEventListener('keyup', syncKeyboardSelection);
      window.removeEventListener('scroll', clearOnScroll, true);
      window.removeEventListener('keydown', clearOnEscape);
    };
  }, [glossary]);

  if (!selection) return null;

  const handleAsk = () => {
    clearCopyTimer();
    const snippet = selection.text;
    const hit = selection.glossaryHit;
    window.getSelection()?.removeAllRanges();
    setSelection(null);
    onAskAi(
      hit
        ? `'${hit.term}'이(가) 현재 시장·종목 맥락에서 어떤 의미인지, 그리고 지금 무엇을 함께 확인해야 하는지 쉽게 설명해 줘.`
        : `다음 문장이 현재 시장·종목 맥락에서 어떤 의미인지, 그리고 무엇을 추가로 확인해야 하는지 쉽게 설명해 줘:\n"${snippet}"`,
    );
  };

  const handleCopy = async () => {
    clearCopyTimer();
    try {
      await navigator.clipboard.writeText(selection.text);
      setCopied(true);
      copyTimerRef.current = window.setTimeout(() => {
        copyTimerRef.current = null;
        setSelection(null);
      }, 700);
    } catch {
      setSelection(null);
    }
  };

  const hit = selection.glossaryHit;

  if (hit) {
    return (
      <div
        role="toolbar"
        aria-label="선택 텍스트 빠른 작업"
        onMouseDown={(e) => e.preventDefault()}
        style={{ top: `${selection.top}px`, left: `${selection.left}px` }}
        className={`fixed z-40 w-[min(324px,calc(100vw-24px))] -translate-x-1/2 rounded-[var(--radius-card)] border border-[var(--border-strong)] bg-[var(--bg-surface)] p-3 shadow-[var(--shadow-popover)] ${
          selection.placement === 'above' ? '-translate-y-full' : ''
        }`}
      >
        <div className="mb-1.5 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5">
            <BookOpen className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
            <strong className="truncate text-[12.5px] font-bold text-[var(--text-primary)]">{hit.term}</strong>
          </div>
          {hit.category ? (
            <span className="shrink-0 rounded-[4px] bg-[var(--bg-subtle)] px-1.5 py-0 text-[10px] font-medium text-[var(--text-secondary)]">
              {hit.category}
            </span>
          ) : null}
        </div>
        <p className="m-0 mb-2.5 text-[12px] leading-relaxed text-[var(--text-secondary)]">
          {hit.summary}
        </p>
        <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2">
          <button
            type="button"
            onClick={handleAsk}
            className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-[var(--radius-pill)] border-0 bg-[var(--accent)] px-2.5 text-[11.5px] font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
          >
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            <span>AI에게 묻기</span>
          </button>
          <button
            type="button"
            onClick={() => void handleCopy()}
            aria-label="선택 문장 복사"
            className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[var(--radius-pill)] border-0 bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[var(--status-good)]" /> : <Copy className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      role="toolbar"
      aria-label="선택 텍스트 빠른 작업"
      onMouseDown={(e) => e.preventDefault()}
      style={{ top: `${selection.top}px`, left: `${selection.left}px` }}
      className={`fixed z-40 flex -translate-x-1/2 items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1.5 py-1 shadow-[var(--shadow-popover)] ${
        selection.placement === 'above' ? '-translate-y-full' : ''
      }`}
    >
      <button
        type="button"
        onClick={handleAsk}
        className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-[var(--radius-pill)] border-0 bg-[var(--accent)] px-2.5 text-[11.5px] font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
      >
        <Sparkles className="h-3 w-3" aria-hidden="true" />
        <span>AI에게 묻기</span>
      </button>
      <button
        type="button"
        onClick={() => void handleCopy()}
        aria-label="선택 문장 복사"
        className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[var(--radius-pill)] border-0 bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
      >
        {copied ? <Check className="h-3.5 w-3.5 text-[var(--status-good)]" /> : <Copy className="h-3.5 w-3.5" />}
      </button>
    </div>
  );
}
