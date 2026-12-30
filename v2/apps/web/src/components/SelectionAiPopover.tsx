import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Sparkles } from 'lucide-react';

interface SelectionAiPopoverProps {
  readonly onAskAi: (prompt: string) => void;
}

interface SelectionState {
  readonly text: string;
  readonly top: number;
  readonly left: number;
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

export function SelectionAiPopover({ onAskAi }: SelectionAiPopoverProps) {
  const [selection, setSelection] = useState<SelectionState | null>(null);
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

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
      if (raw.length < 8 || raw.length > 280) {
        setSelection(null);
        return;
      }
      const range = sel.getRangeAt(0);
      if (isIgnoredSelectionContainer(range.commonAncestorContainer)) {
        setSelection(null);
        return;
      }
      const rect = range.getBoundingClientRect();
      if (rect.width <= 0 && rect.height <= 0) {
        setSelection(null);
        return;
      }
      const vw = window.innerWidth;
      const clampedLeft = Math.max(108, Math.min(vw - 108, rect.left + rect.width / 2));
      const top = rect.top > 64 ? rect.top - 48 : rect.bottom + 10;
      setCopied(false);
      setSelection({ text: raw, top, left: clampedLeft });
    };

    const clearOnEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelection(null);
    };
    const syncKeyboardSelection = (e: KeyboardEvent) => {
      if (e.shiftKey && /^(Arrow(Left|Right|Up|Down)|Home|End|PageUp|PageDown)$/.test(e.key)) syncSelection();
    };
    const clearOnScroll = () => setSelection(null);

    document.addEventListener('mouseup', syncSelection);
    document.addEventListener('keyup', syncKeyboardSelection);
    window.addEventListener('scroll', clearOnScroll, true);
    window.addEventListener('keydown', clearOnEscape);
    return () => {
      clearCopyTimer();
      document.removeEventListener('mouseup', syncSelection);
      document.removeEventListener('keyup', syncKeyboardSelection);
      window.removeEventListener('scroll', clearOnScroll, true);
      window.removeEventListener('keydown', clearOnEscape);
    };
  }, []);

  if (!selection) return null;

  const handleAsk = () => {
    clearCopyTimer();
    const snippet = selection.text;
    window.getSelection()?.removeAllRanges();
    setSelection(null);
    onAskAi(
      `다음 문장이 현재 시장·종목 맥락에서 어떤 의미인지, 그리고 무엇을 추가로 확인해야 하는지 쉽게 설명해 줘:\n"${snippet}"`,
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

  return (
    <div
      role="toolbar"
      aria-label="선택 텍스트 빠른 작업"
      onMouseDown={(e) => e.preventDefault()}
      style={{ top: `${selection.top}px`, left: `${selection.left}px` }}
      className="fixed z-40 flex -translate-x-1/2 items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-1.5 py-1 shadow-[var(--shadow-popover)]"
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
