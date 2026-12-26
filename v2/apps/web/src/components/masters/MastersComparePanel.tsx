import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { Users } from 'lucide-react';
import type { DataResource } from '@/data/hooks';
import type { MasterShard } from '@/data/snapshot-client';
import { DataBoundary } from '@/components/DataBoundary';
import { decodeHtmlEntities, formatCompactMoney } from '@/lib/format';
import {
  normalizeShardHoldings,
  type MasterSummary,
  type NormalizedHolding,
} from './masters-utils';

interface MastersComparePanelProps {
  readonly masters: readonly MasterSummary[];
  readonly primaryManager: MasterSummary;
  readonly compareManager: MasterSummary;
  readonly primaryRows: readonly NormalizedHolding[];
  readonly primaryTop5Pct: number;
  readonly compareShard: DataResource<MasterShard>;
  readonly onChangeCompareManager: (id: string) => void;
}

export function MastersComparePanel({
  masters,
  primaryManager,
  compareManager,
  primaryRows,
  primaryTop5Pct,
  compareShard,
  onChangeCompareManager,
}: MastersComparePanelProps) {
  const compareRows = useMemo(
    () => normalizeShardHoldings(compareShard.data, compareManager.totalValueUsd ?? null),
    [compareShard.data, compareManager.totalValueUsd],
  );

  const comparisonOverlap = useMemo(() => {
    if (primaryRows.length === 0 || compareRows.length === 0) {
      return { overlaps: [], compareTop5Pct: 0 };
    }
    const mapB = new Map<string, { row: NormalizedHolding; totalWeight: number }>();
    for (const r of compareRows) {
      const prev = mapB.get(r.key);
      if (prev) {
        mapB.set(r.key, { row: prev.row, totalWeight: prev.totalWeight + (r.weightPct ?? 0) });
      } else {
        mapB.set(r.key, { row: r, totalWeight: r.weightPct ?? 0 });
      }
    }

    const seen = new Set<string>();
    const overlaps: {
      readonly key: string;
      readonly symbol: string;
      readonly name: string;
      readonly weightA: number;
      readonly weightB: number;
    }[] = [];

    for (const rA of primaryRows) {
      if (seen.has(rA.key)) continue;
      const matchB = mapB.get(rA.key);
      if (matchB) {
        seen.add(rA.key);
        const totalWeightA = primaryRows
          .filter((x) => x.key === rA.key)
          .reduce((s, x) => s + (x.weightPct ?? 0), 0);
        overlaps.push({
          key: rA.key,
          symbol: rA.symbol || matchB.row.symbol,
          name: rA.name,
          weightA: totalWeightA,
          weightB: matchB.totalWeight,
        });
      }
    }

    overlaps.sort((a, b) => b.weightA + b.weightB - (a.weightA + a.weightB));
    const compareTop5Pct = compareRows.slice(0, 5).reduce((s, r) => s + (r.weightPct ?? 0), 0);
    return { overlaps, compareTop5Pct };
  }, [compareRows, primaryRows]);

  return (
    <section className="aio-card border-2 border-[var(--accent)]/40 p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Users className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
          <h4 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
            두 대가의 공통 보유 종목 비교
          </h4>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[12px] font-semibold text-[var(--text-secondary)]">비교 대상:</span>
          <select
            value={compareManager.id}
            onChange={(e) => onChangeCompareManager(e.target.value)}
            aria-label="비교할 두 번째 운용사 선택"
            className="h-8 max-w-[300px] rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[12.5px] font-semibold text-[var(--text-primary)]"
          >
            {masters
              .filter((m) => m.id !== primaryManager.id)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {decodeHtmlEntities(m.firm)} — {decodeHtmlEntities(m.name)}
                </option>
              ))}
          </select>
        </div>
      </div>

      {/* Paired KPI comparison strip */}
      <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="rounded-[var(--radius-control)] border border-[var(--accent)]/35 bg-[var(--accent-soft)]/50 p-3">
          <div className="text-[11px] font-bold text-[var(--accent)]">기준 기관 A</div>
          <div className="text-[14px] font-bold text-[var(--text-primary)]">
            {decodeHtmlEntities(primaryManager.firm)}
          </div>
          <div className="mt-1 flex flex-wrap gap-3 text-[12px] tabular text-[var(--text-secondary)]">
            <span>AUM {formatCompactMoney(primaryManager.totalValueUsd, 'USD')}</span>
            <span>{primaryManager.holdingCount.toLocaleString('en-US')}종목</span>
            <span>Top 5 {primaryTop5Pct.toFixed(1)}%</span>
          </div>
        </div>
        <div className="rounded-[var(--radius-control)] border border-[var(--status-good)]/35 bg-[var(--status-good-bg)]/50 p-3">
          <div className="text-[11px] font-bold text-[var(--status-good)]">비교 기관 B</div>
          <div className="text-[14px] font-bold text-[var(--text-primary)]">
            {decodeHtmlEntities(compareManager.firm)}
          </div>
          <div className="mt-1 flex flex-wrap gap-3 text-[12px] tabular text-[var(--text-secondary)]">
            <span>AUM {formatCompactMoney(compareManager.totalValueUsd, 'USD')}</span>
            <span>{compareManager.holdingCount.toLocaleString('en-US')}종목</span>
            <span>
              Top 5 {compareShard.status === 'ready' ? `${comparisonOverlap.compareTop5Pct.toFixed(1)}%` : '…'}
            </span>
          </div>
        </div>
      </div>

      <DataBoundary
        status={compareShard.status}
        error={compareShard.error}
        asOf={compareShard.asOf}
        retry={compareShard.retry}
        skeletonHeight={120}
      >
        {comparisonOverlap.overlaps.length === 0 ? (
          <p className="m-0 rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-3.5 py-4 text-center text-[12.5px] text-[var(--text-secondary)]">
            공개된 상위 보유 범위에서 두 기관이 공통으로 보유한 종목이 없습니다 — 서로 다른 섹터·스타일에 집중하고 있습니다.
          </p>
        ) : (
          <div className="space-y-2.5">
            <div className="text-[12px] font-semibold text-[var(--text-secondary)]">
              공통 보유 종목 <strong className="text-[var(--text-primary)]">{comparisonOverlap.overlaps.length}개</strong> 발견 (합산 비중 순)
            </div>
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {comparisonOverlap.overlaps.slice(0, 12).map((ov) => {
                const scaleMax = Math.max(ov.weightA, ov.weightB, 5);
                return (
                  <div
                    key={ov.key}
                    className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 p-3"
                  >
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-1.5">
                        {ov.symbol ? (
                          <Link
                            to={`/stock/${encodeURIComponent(ov.symbol)}`}
                            className="font-mono text-[12.5px] font-bold text-[var(--accent)] no-underline hover:underline"
                          >
                            {ov.symbol}
                          </Link>
                        ) : null}
                        <span className="truncate text-[12px] font-medium text-[var(--text-primary)]">
                          {ov.name}
                        </span>
                      </div>
                    </div>
                    <div className="space-y-1.5 text-[11.5px] tabular">
                      <div className="flex items-center gap-2">
                        <span className="w-6 shrink-0 font-bold text-[var(--accent)]">A</span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--bg-surface)]">
                          <div
                            className="h-full rounded-full bg-[#2563eb]"
                            style={{ width: `${Math.max(4, (ov.weightA / scaleMax) * 100)}%` }}
                          />
                        </div>
                        <span className="w-[44px] text-right font-mono font-semibold text-[var(--text-primary)]">
                          {ov.weightA.toFixed(1)}%
                        </span>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="w-6 shrink-0 font-bold text-[var(--status-good)]">B</span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--bg-surface)]">
                          <div
                            className="h-full rounded-full bg-[#0d9488]"
                            style={{ width: `${Math.max(4, (ov.weightB / scaleMax) * 100)}%` }}
                          />
                        </div>
                        <span className="w-[44px] text-right font-mono font-semibold text-[var(--text-primary)]">
                          {ov.weightB.toFixed(1)}%
                        </span>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </DataBoundary>
    </section>
  );
}
