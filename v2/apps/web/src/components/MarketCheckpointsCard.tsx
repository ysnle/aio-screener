import { Link } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Eye, Sparkles } from 'lucide-react';
import type { MarketCheckpoint, RallyTracking } from '@aio/contracts';
import { StatusBadge } from './StatusBadge';

interface MarketCheckpointsCardProps {
  readonly checkpoints: readonly MarketCheckpoint[] | undefined;
  readonly rallyTracking: RallyTracking | undefined;
  readonly compact?: boolean;
  readonly onAskAi?: () => void;
}

const STATUS_META = {
  pass: {
    label: '통과',
    icon: CheckCircle2,
    accentBar: 'var(--status-good)',
    badgeTone: 'good' as const,
  },
  watch: {
    label: '경계',
    icon: Eye,
    accentBar: 'var(--status-warn)',
    badgeTone: 'warn' as const,
  },
  alert: {
    label: '주의',
    icon: AlertCircle,
    accentBar: 'var(--status-bad)',
    badgeTone: 'bad' as const,
  },
};

export function MarketCheckpointsCard({
  checkpoints,
  rallyTracking,
  compact = false,
  onAskAi,
}: MarketCheckpointsCardProps) {
  if ((!checkpoints || checkpoints.length === 0) && !rallyTracking) return null;

  const list = compact ? (checkpoints ?? []).slice(0, 6) : (checkpoints ?? []);
  const passCount = (checkpoints ?? []).filter((c) => c.status === 'pass').length;
  const watchCount = (checkpoints ?? []).filter((c) => c.status === 'watch').length;
  const alertCount = (checkpoints ?? []).filter((c) => c.status === 'alert').length;

  return (
    <section className="aio-card p-4 sm:p-5" aria-label="오늘의 핵심 분기 체크포인트">
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
              오늘의 핵심 분기 체크포인트
            </h3>
            <div className="flex items-center gap-1.5 text-[11px] tabular">
              <StatusBadge tone="good" className="px-1.5 py-0">통과 {passCount}</StatusBadge>
              <StatusBadge tone="warn" className="px-1.5 py-0">경계 {watchCount}</StatusBadge>
              <StatusBadge tone="bad" className="px-1.5 py-0">주의 {alertCount}</StatusBadge>
            </div>
          </div>
          <p className="mt-0.5 mb-0 text-[12px] text-[var(--text-muted)]">
            핵심 분기 지표의 통과·경계 여부를 한눈에 점검합니다. 각 카드를 누르면 상세 근거로 이동합니다.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {onAskAi ? (
            <button
              type="button"
              onClick={onAskAi}
              className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--accent)] hover:border-[var(--accent)]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              체크포인트 해석
            </button>
          ) : null}
          {compact ? (
            <Link to="/market?tab=regime" className="text-[12px] font-medium text-[var(--accent)] no-underline hover:underline">
              전체 보기 →
            </Link>
          ) : null}
        </div>
      </div>

      {/* Rally / FTD & Distribution Days Strip */}
      {rallyTracking ? (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/80 px-3 py-2 text-[12px]">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              tone={
                rallyTracking.phase === 'confirmed'
                  ? (rallyTracking.distributionDays ?? 0) >= 6
                    ? 'bad'
                    : 'good'
                  : rallyTracking.phase === 'attempt'
                    ? 'warn'
                    : 'muted'
              }
            >
              {rallyTracking.phaseLabel}
            </StatusBadge>
            <span className="tabular font-semibold text-[var(--text-primary)]">
              저점 후 {rallyTracking.rallyDay ?? '—'}일째
              {rallyTracking.baseLowDate ? ` (${rallyTracking.baseLowDate.slice(5)})` : ''}
            </span>
            <span className="text-[var(--text-muted)]">·</span>
            <span className="tabular text-[var(--text-secondary)]">
              분배일(25일){' '}
              <strong
                className={
                  (rallyTracking.distributionDays ?? 0) >= 6
                    ? 'text-[var(--status-bad)]'
                    : (rallyTracking.distributionDays ?? 0) >= 4
                      ? 'text-[var(--status-warn)]'
                      : 'text-[var(--text-primary)]'
                }
              >
                {rallyTracking.distributionDays ?? '—'}일
              </strong>
            </span>
            {rallyTracking.lastFtdDate ? (
              <span className="tabular text-[var(--text-muted)]">· 직전 FTD {rallyTracking.lastFtdDate}</span>
            ) : null}
          </div>
          {!compact ? (
            <p className="m-0 text-[11.5px] text-[var(--text-secondary)]">{rallyTracking.summary}</p>
          ) : null}
        </div>
      ) : null}

      {/* Checkpoint Tiles — restrained institutional cards with 2.5px left status hairline */}
      <div className={`grid grid-cols-1 gap-2.5 sm:grid-cols-2 ${compact ? 'xl:grid-cols-3' : 'xl:grid-cols-4'}`}>
        {list.map((cp) => {
          const meta = STATUS_META[cp.status];
          const Icon = meta.icon;
          return (
            <Link
              key={cp.id}
              to={cp.linkTo}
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
                  <div className="mt-0.5 truncate text-[13px] font-bold text-[var(--text-primary)]">
                    {cp.label}
                  </div>
                </div>
                <StatusBadge tone={meta.badgeTone} className="shrink-0 gap-1 px-1.5 py-0 text-[10px]">
                  <Icon className="h-3 w-3" />
                  {meta.label}
                </StatusBadge>
              </div>
              <div className="kpi-num text-[15px] font-bold text-[var(--text-primary)]">{cp.currentValue}</div>
              <div className="text-[11.5px] leading-snug text-[var(--text-secondary)]">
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
