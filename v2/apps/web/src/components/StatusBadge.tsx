import type { ReactNode } from 'react';
import { directionClass, formatSignedPct, formatSignedValue } from '@/lib/format';

export type StatusTone = 'good' | 'warn' | 'bad' | 'muted' | 'accent';

interface StatusBadgeProps {
  readonly tone: StatusTone;
  readonly children: ReactNode;
  readonly className?: string;
}

const TONE_STYLE: Readonly<Record<StatusTone, string>> = {
  good: 'bg-[var(--status-good-bg)] text-[var(--status-good)] border-[var(--status-good-border)]',
  warn: 'bg-[var(--status-warn-bg)] text-[var(--status-warn)] border-[var(--status-warn-border)]',
  bad: 'bg-[var(--status-bad-bg)] text-[var(--status-bad)] border-[var(--status-bad-border)]',
  muted: 'bg-[var(--status-muted-bg)] text-[var(--status-muted)] border-[var(--status-muted-border)]',
  accent: 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--border-strong)]',
};

export function StatusBadge({ tone, children, className = '' }: StatusBadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-[var(--radius-pill)] border px-2 py-0.5 text-[12px] font-medium leading-tight whitespace-nowrap ${TONE_STYLE[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

export function axisStateToTone(state: string): StatusTone {
  if (state === 'favorable' || state === 'good' || state === 'normal' || state === 'pass') return 'good';
  if (state === 'neutral' || state === 'warn' || state === 'watch' || state === 'delayed') return 'warn';
  if (state === 'burden' || state === 'bad' || state === 'over' || state === 'fail') return 'bad';
  return 'muted';
}

export function verdictToTone(verdict: string): StatusTone {
  if (verdict === '우호') return 'good';
  if (verdict === '중립' || verdict === '다소 부담') return 'warn';
  if (verdict === '부담') return 'bad';
  return 'muted';
}

interface SignedPctTextProps {
  readonly value: number | null | undefined;
  readonly decimals?: number;
  readonly className?: string;
}

export function SignedPctText({ value, decimals = 2, className = '' }: SignedPctTextProps) {
  return (
    <span className={`tabular font-medium ${directionClass(value)} ${className}`}>
      {formatSignedPct(value, decimals)}
    </span>
  );
}

interface SignedValueTextProps {
  readonly value: number | null | undefined;
  readonly decimals?: number;
  readonly suffix?: string;
  readonly className?: string;
}

export function SignedValueText({ value, decimals = 1, suffix = '', className = '' }: SignedValueTextProps) {
  return (
    <span className={`tabular font-medium ${directionClass(value)} ${className}`}>
      {formatSignedValue(value, decimals, suffix)}
    </span>
  );
}
