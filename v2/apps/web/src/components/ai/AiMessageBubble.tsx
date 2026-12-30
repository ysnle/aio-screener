import { useEffect, useRef, useState } from 'react';
import { Check, Copy, ExternalLink, Globe, RefreshCw } from 'lucide-react';
import type { AiCitation } from '@/data/shared-ai';
import { AiMarkdown } from '../AiMarkdown';

export interface ChatMessage {
  readonly id: string;
  readonly role: 'user' | 'assistant' | 'system';
  readonly text: string;
  readonly promptText?: string;
  readonly sourceTag?: string;
  readonly citations?: readonly AiCitation[];
  readonly usedWebSearch?: boolean;
  readonly cacheReadTokens?: number;
  readonly truncated?: boolean;
  readonly fallbackPrompt?: string;
  readonly fallbackSection?: string;
  readonly liveTurn?: boolean;
  readonly ephemeral?: boolean;
}

interface AiMessageBubbleProps {
  readonly msg: ChatMessage;
  readonly knownSymbols: ReadonlySet<string>;
  readonly sending: boolean;
  readonly webSearchEligible: boolean;
  readonly onNavigateStock: () => void;
  readonly onRegenerate: (prompt: string) => void;
  readonly onWebSearch: (prompt: string) => void;
  readonly onOfflineFallback: (prompt: string, section?: string) => void;
}

export function AiMessageBubble({
  msg,
  knownSymbols,
  sending,
  webSearchEligible,
  onNavigateStock,
  onRegenerate,
  onWebSearch,
  onOfflineFallback,
}: AiMessageBubbleProps) {
  const [copied, setCopied] = useState(false);
  const timerRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    },
    [],
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(msg.text);
      setCopied(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  return (
    <div
      className={`rounded-[var(--radius-control)] px-3.5 py-2.5 text-[13px] leading-relaxed ${
        msg.role === 'user'
          ? 'ml-8 bg-[var(--accent)] text-[var(--accent-ink)]'
          : msg.role === 'system'
            ? 'border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)]/50 text-[var(--text-primary)]'
            : 'mr-1 border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)]'
      }`}
    >
      {msg.sourceTag ? (
        <div className="mb-1.5 flex items-center justify-between gap-2 text-[10.5px] font-semibold text-[var(--text-muted)]">
          <span>{msg.sourceTag}</span>
          {msg.truncated ? <span className="text-[var(--status-warn)]">응답 길이 상한 도달</span> : null}
        </div>
      ) : null}

      {msg.role === 'assistant' ? (
        <AiMarkdown text={msg.text} knownSymbols={knownSymbols} onNavigateStock={onNavigateStock} />
      ) : (
        <p className="m-0 whitespace-pre-wrap">{msg.text}</p>
      )}

      {msg.citations && msg.citations.length > 0 ? (
        <div className="mt-2.5 space-y-1 border-t border-[var(--border-subtle)] pt-2">
          <div className="text-[10.5px] font-semibold text-[var(--text-muted)]">참고 출처</div>
          <div className="flex flex-wrap gap-1.5">
            {msg.citations.slice(0, 5).map((c) => (
              <a
                key={c.url}
                href={c.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex max-w-full items-center gap-1 rounded-[var(--radius-tag)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] text-[var(--accent)] no-underline hover:underline"
              >
                <span className="truncate">{c.title}</span>
                <ExternalLink className="h-2.5 w-2.5 shrink-0" />
              </a>
            ))}
          </div>
        </div>
      ) : null}

      {msg.role === 'assistant' ? (
        <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-[var(--border-subtle)]/70 pt-2 text-[11px]">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex cursor-pointer items-center gap-1 rounded border border-transparent bg-transparent px-1.5 py-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            {copied ? <Check className="h-3 w-3 text-[var(--status-good)]" /> : <Copy className="h-3 w-3" />}
            {copied ? '복사됨' : '복사'}
          </button>
          {msg.promptText && !sending ? (
            <button
              type="button"
              onClick={() => onRegenerate(msg.promptText!)}
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-transparent bg-transparent px-1.5 py-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
            >
              <RefreshCw className="h-3 w-3" />
              다시 생성
            </button>
          ) : null}
          {msg.promptText && webSearchEligible && !msg.usedWebSearch && !sending ? (
            <button
              type="button"
              onClick={() => onWebSearch(msg.promptText!)}
              className="inline-flex cursor-pointer items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 px-2 py-0.5 font-medium text-[var(--accent)] hover:border-[var(--accent)]"
            >
              <Globe className="h-3 w-3" />
              웹검색으로 보강
            </button>
          ) : null}
        </div>
      ) : null}

      {msg.fallbackPrompt ? (
        <div className="mt-2 pt-1">
          <button
            type="button"
            onClick={() => onOfflineFallback(msg.fallbackPrompt!, msg.fallbackSection)}
            className="cursor-pointer rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--accent)] hover:bg-[var(--bg-subtle)]"
          >
            원장 기반 검증 요약 보기
          </button>
        </div>
      ) : null}
    </div>
  );
}
