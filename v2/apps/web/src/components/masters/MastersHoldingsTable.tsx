import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search } from 'lucide-react';
import { SignedPctText, StatusBadge } from '@/components/StatusBadge';
import { formatCompactMoney } from '@/lib/format';
import { actionBadgeTone, type ActionFilter, type NormalizedHolding } from './masters-utils';

interface MastersHoldingsTableProps {
  readonly rows: readonly NormalizedHolding[];
  readonly maxTopWeight: number;
}

export function MastersHoldingsTable({ rows, maxTopWeight }: MastersHoldingsTableProps) {
  const [holdingSearch, setHoldingSearch] = useState('');
  const [actionFilter, setActionFilter] = useState<ActionFilter>('all');
  const [showAllRows, setShowAllRows] = useState(false);

  const filteredHoldings = useMemo(() => {
    const q = holdingSearch.trim().toLowerCase();
    return rows.filter((r) => {
      if (actionFilter === 'buy' && r.actionBucket !== 'new' && r.actionBucket !== 'increased') return false;
      if (actionFilter === 'reduced' && r.actionBucket !== 'reduced') return false;
      if (actionFilter === 'held' && r.actionBucket !== 'held') return false;
      if (!q) return true;
      return (
        r.symbol.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.cusip.toLowerCase().includes(q)
      );
    });
  }, [actionFilter, holdingSearch, rows]);

  const displayedHoldings = showAllRows ? filteredHoldings : filteredHoldings.slice(0, 40);

  return (
    <section className="aio-card p-4 sm:p-5">
      <div className="mb-3 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-baseline gap-2">
          <h4 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
            전체 공시 보유 종목 표 ({filteredHoldings.length}건)
          </h4>
          <span className="tabular text-[11.5px] text-[var(--text-muted)]">
            샤드 수록 {rows.length}건
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1" role="group" aria-label="매매 변동 필터">
            {(
              [
                ['all', '전체'],
                ['buy', '신규·확대'],
                ['reduced', '축소'],
                ['held', '유지'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActionFilter(id)}
                className={`cursor-pointer rounded-[var(--radius-pill)] border px-2.5 py-0.5 text-[11.5px] font-semibold ${
                  actionFilter === id
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="relative w-[190px]">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              type="text"
              value={holdingSearch}
              onChange={(e) => setHoldingSearch(e.target.value)}
              placeholder="티커·종목명 검색"
              aria-label="보유 종목 검색"
              className="h-8 w-full rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] pl-8 pr-2.5 text-[12px]"
            />
          </div>
        </div>
      </div>

      {displayedHoldings.length === 0 ? (
        <p className="m-0 py-6 text-center text-[13px] text-[var(--text-secondary)]">
          필터 조건에 맞는 보유 종목이 없습니다.
        </p>
      ) : (
        <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[660px] border-collapse text-[13px] tabular">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-left text-[12px] text-[var(--text-secondary)]">
                  <th className="whitespace-nowrap py-2 pr-2 font-semibold">#</th>
                  <th className="whitespace-nowrap px-2 py-2 font-semibold">종목</th>
                  <th className="whitespace-nowrap px-2 py-2 font-semibold">발행사</th>
                  <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">평가액 (USD)</th>
                  <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">비중</th>
                  <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">전기 대비</th>
                  <th className="whitespace-nowrap py-2 pl-2 text-right font-semibold">변동 구분</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {displayedHoldings.map((h, i) => {
                  const wt = h.weightPct ?? 0;
                  return (
                    <tr key={`${h.rank}-${h.key}-${i}`} className="hover:bg-[var(--bg-subtle)]">
                      <td className="py-2 pr-2 font-mono text-[11.5px] text-[var(--text-muted)]">
                        {h.rank}
                      </td>
                      <td className="px-2 py-2 font-mono font-bold">
                        {h.symbol ? (
                          <Link
                            to={`/stock/${encodeURIComponent(h.symbol)}`}
                            className="text-[var(--accent)] no-underline hover:underline"
                          >
                            {h.symbol}
                          </Link>
                        ) : (
                          <span className="text-[var(--text-muted)]">—</span>
                        )}
                      </td>
                      <td className="max-w-[260px] truncate px-2 py-2 text-[var(--text-primary)]">
                        {h.name}
                      </td>
                      <td className="px-2 py-2 text-right font-medium">
                        {formatCompactMoney(h.valueUsd, 'USD')}
                      </td>
                      <td className="px-2 py-2 text-right">
                        <div className="inline-flex items-center justify-end gap-2">
                          <div className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-[var(--bg-subtle)] sm:block">
                            <div
                              className="h-full rounded-full bg-[var(--accent)]"
                              style={{
                                width: `${Math.min(100, (wt / maxTopWeight) * 100)}%`,
                              }}
                            />
                          </div>
                          <span className="w-[46px] text-right text-[var(--text-secondary)]">
                            {h.weightPct !== null ? `${h.weightPct.toFixed(2)}%` : '—'}
                          </span>
                        </div>
                      </td>
                      <td className="px-2 py-2 text-right">
                        <SignedPctText value={h.changePct} decimals={1} />
                      </td>
                      <td className="py-2 pl-2 text-right">
                        {h.actionLabel !== '—' ? (
                          <StatusBadge
                            tone={actionBadgeTone(h.actionBucket)}
                            className="px-1.5 py-0 text-[11px]"
                          >
                            {h.actionLabel}
                          </StatusBadge>
                        ) : (
                          <span className="text-[12px] text-[var(--text-muted)]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {filteredHoldings.length > 40 ? (
            <div className="mt-3 text-center">
              <button
                type="button"
                onClick={() => setShowAllRows((v) => !v)}
                className="cursor-pointer rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-1.5 text-[12px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
              >
                {showAllRows
                  ? '상위 40건만 접기'
                  : `나머지 ${filteredHoldings.length - 40}건 모두 보기`}
              </button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
