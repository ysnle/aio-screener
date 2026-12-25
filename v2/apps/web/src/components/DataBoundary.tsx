import { useRef, type ReactNode } from 'react';
import { AlertCircle, Clock, Info, RefreshCw } from 'lucide-react';
import type { BoundaryState } from '@/data/hooks';
import { formatFullDate } from '@/lib/format';
import { StatusBadge } from './StatusBadge';

interface DataBoundaryProps {
  readonly status: BoundaryState;
  readonly error?: string | null;
  readonly asOf?: string | null;
  readonly partialNote?: string;
  readonly retry?: () => void;
  readonly skeletonHeight?: number;
  readonly skeletonCards?: number;
  readonly children: ReactNode;
}

export function DataBoundary({
  status,
  error,
  asOf,
  partialNote,
  retry,
  skeletonHeight = 220,
  skeletonCards = 1,
  children,
}: DataBoundaryProps) {
  const retryBtnRef = useRef<HTMLButtonElement | null>(null);

  if (status === 'loading') {
    return (
      <div
        role="status"
        aria-label="데이터 불러오는 중"
        className="grid gap-4"
        style={{
          gridTemplateColumns:
            skeletonCards > 1 ? `repeat(${Math.min(skeletonCards, 4)}, minmax(0, 1fr))` : '1fr',
        }}
      >
        {Array.from({ length: skeletonCards }).map((_, idx) => (
          <div
            key={idx}
            className="aio-skeleton w-full rounded-[var(--radius-card)]"
            style={{ minHeight: skeletonHeight }}
          />
        ))}
      </div>
    );
  }

  if (status === 'error') {
    return (
      <div
        role="alert"
        className="aio-card flex flex-col items-start justify-between gap-3 border-[var(--status-bad-border)] bg-[var(--status-bad-bg)] p-5 sm:flex-row sm:items-center"
      >
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[var(--status-bad)]" aria-hidden="true" />
          <div>
            <p className="m-0 text-[14px] font-semibold text-[var(--status-bad)]">데이터를 불러오지 못했습니다</p>
            <p className="mt-0.5 mb-0 text-[12px] text-[var(--text-secondary)]">
              {error ?? '데이터 파일 또는 네트워크 상태를 확인해 주세요.'}
            </p>
          </div>
        </div>
        {retry ? (
          <button
            ref={retryBtnRef}
            type="button"
            onClick={() => {
              retry();
              window.setTimeout(() => retryBtnRef.current?.focus(), 0);
            }}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            다시 시도
          </button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {status === 'stale' ? (
        <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] px-3 py-2 text-[12px] text-[var(--status-warn)]">
          <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <StatusBadge tone="warn">지연</StatusBadge>
          <span>
            표시 중인 자료가 최신 거래일보다 지연되었을 수 있습니다
            {asOf ? ` (기준일 ${formatFullDate(asOf)})` : ''}.
          </span>
        </div>
      ) : null}
      {status === 'partial' && partialNote ? (
        <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1.5 text-[12px] text-[var(--text-secondary)]">
          <Info className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
          <StatusBadge tone="muted">일부 자료 누락</StatusBadge>
          <span>{partialNote}</span>
        </div>
      ) : null}
      {children}
    </div>
  );
}
