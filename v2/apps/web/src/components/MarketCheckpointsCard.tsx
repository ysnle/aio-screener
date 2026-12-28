import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Eye, HelpCircle, Sparkles } from 'lucide-react';
import type { MarketCheckpoint } from '@aio/contracts';
import { CHECKPOINT_LABEL } from '@/lib/format';
import { StatusBadge } from './StatusBadge';

interface MarketCheckpointsCardProps {
  readonly checkpoints: readonly MarketCheckpoint[] | undefined;
  readonly onOpenRally: () => void;
  readonly onAskAi?: () => void;
}

const STATUS_META = {
  missing: { icon: HelpCircle, accentBar: 'var(--border-strong)', badgeTone: 'muted' as const },
  pass: {
    icon: CheckCircle2,
    accentBar: 'var(--status-good)',
    badgeTone: 'good' as const,
  },
  watch: {
    icon: Eye,
    accentBar: 'var(--status-warn)',
    badgeTone: 'warn' as const,
  },
  alert: {
    icon: AlertCircle,
    accentBar: 'var(--status-bad)',
    badgeTone: 'bad' as const,
  },
};

export function MarketCheckpointsCard({
  checkpoints,
  onOpenRally,
  onAskAi,
}: MarketCheckpointsCardProps) {
  if (!checkpoints?.length) return null;
  const counts = (Object.keys(STATUS_META) as MarketCheckpoint['status'][]).map(status => ({
    status, count: checkpoints.filter(cp => cp.status === status).length,
  }));

  return (
    <section className="aio-card p-4 sm:p-5" aria-label="시장을 바꿀 주요 지표">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
              시장을 바꿀 주요 지표
            </h3>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular">
              {counts.filter(c => c.count).map(({ status, count }) => (
                <StatusBadge key={status} tone={STATUS_META[status].badgeTone} className="px-1.5 py-0">
                  {CHECKPOINT_LABEL[status]} {count}
                </StatusBadge>
              ))}
            </div>
          </div>
          <p className="mt-0.5 mb-0 text-[12px] text-[var(--text-muted)]">
            지표를 선택하면 관련 분석으로 이동합니다.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onAskAi ? (
            <button
              type="button"
              onClick={onAskAi}
              className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[13px] font-semibold text-[var(--accent)] hover:border-[var(--accent)]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              체크포인트 해석
            </button>
          ) : null}
        </div>
      </div>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-4">
        {checkpoints.map((cp) => {
          const meta = STATUS_META[cp.status];
          const Icon = meta.icon;
          return (
            <Link
              key={cp.id}
              to={cp.linkTo}
              onClick={cp.id === 'cp-ftd' ? (e) => {
                if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
                e.preventDefault();
                onOpenRally();
              } : undefined}
              className="group relative flex flex-col justify-between gap-1.5 overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 pl-4 no-underline transition-colors hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]/35"
            >
              <span
                className="pointer-events-none absolute bottom-0 left-0 top-0 w-[3px]"
                style={{ backgroundColor: meta.accentBar }}
                aria-hidden="true"
              />
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[10.5px] font-semibold tracking-[0.03em] text-[var(--text-muted)]">
                    {cp.category}
                  </div>
                  <div className="mt-0.5 text-[13px] font-bold text-[var(--text-primary)]">
                    {cp.label}
                  </div>
                </div>
                <StatusBadge tone={meta.badgeTone} className="shrink-0 gap-1 px-1.5 py-0 text-[10px]">
                  <Icon className="h-3 w-3" />
                  {CHECKPOINT_LABEL[cp.status]}
                </StatusBadge>
              </div>
              <div className="kpi-num text-[15px] font-bold text-[var(--text-primary)]">{cp.currentValue}</div>
              <div className="text-[13px] leading-snug text-[var(--text-secondary)]">
                <span className="text-[var(--text-muted)]">기준 {cp.threshold} · </span>
                {cp.detail}
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}
