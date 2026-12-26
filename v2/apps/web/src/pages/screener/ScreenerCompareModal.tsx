import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import type { ScreenerStockRow } from '@aio/contracts';
import { SignedPctText } from '@/components/StatusBadge';
import { formatPct, formatPrice } from '@/lib/format';

interface ScreenerCompareModalProps {
  readonly stocks: readonly ScreenerStockRow[];
  readonly onRemove: (symbol: string) => void;
  readonly onClear: () => void;
  readonly onClose: () => void;
}

export function ScreenerCompareModal({
  stocks,
  onRemove,
  onClear,
  onClose,
}: ScreenerCompareModalProps) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-4 sm:items-center"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="종목 비교함"
    >
      <div className="w-full max-w-[820px] overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-popover)]">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
          <h2 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
            종목 비교함 ({stocks.length} / 5)
          </h2>
          <div className="flex items-center gap-2">
            {stocks.length > 0 ? (
              <button
                type="button"
                onClick={onClear}
                className="cursor-pointer border-0 bg-transparent text-[12px] text-[var(--text-secondary)] hover:text-[var(--status-bad)]"
              >
                전체 비우기
              </button>
            ) : null}
            <button
              type="button"
              onClick={onClose}
              aria-label="비교함 닫기"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {stocks.length === 0 ? (
          <div className="px-6 py-10 text-center text-[13px] text-[var(--text-secondary)]">
            표 왼쪽의 체크박스로 최대 5개 종목을 담아 나란히 비교할 수 있습니다.
          </div>
        ) : (
          <div className="overflow-x-auto p-4">
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[12px] text-[var(--text-secondary)]">
                  <th className="whitespace-nowrap py-2 pr-3 text-left font-semibold">지표</th>
                  {stocks.map((s) => (
                    <th key={s.symbol} className="min-w-[120px] px-2 py-2 text-right font-semibold">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          to={`/stock/${encodeURIComponent(s.symbol)}`}
                          onClick={onClose}
                          className="font-mono text-[var(--accent)] no-underline hover:underline"
                        >
                          {s.symbol}
                        </Link>
                        <button
                          type="button"
                          onClick={() => onRemove(s.symbol)}
                          aria-label={`${s.symbol} 비교 제외`}
                          className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[var(--text-muted)] hover:bg-[var(--status-bad-bg)] hover:text-[var(--status-bad)]"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </div>
                      <div className="truncate text-[11px] font-normal text-[var(--text-muted)]">{s.name}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)] tabular">
                {[
                  { label: '종가', render: (s: ScreenerStockRow) => formatPrice(s.price, s.market) },
                  { label: '1D', render: (s: ScreenerStockRow) => <SignedPctText value={s.ret1d} /> },
                  { label: '1M', render: (s: ScreenerStockRow) => <SignedPctText value={s.ret1m} decimals={1} /> },
                  { label: '3M', render: (s: ScreenerStockRow) => <SignedPctText value={s.ret3m} decimals={1} /> },
                  { label: '50일선 괴리', render: (s: ScreenerStockRow) => <SignedPctText value={s.vs50} decimals={1} /> },
                  { label: 'RSI(14)', render: (s: ScreenerStockRow) => (s.rsi !== null ? Math.round(s.rsi) : '—') },
                  {
                    label: 'P/E',
                    render: (s: ScreenerStockRow) => {
                      const v = s.pe ?? s.fpe;
                      return v !== null ? `${v.toFixed(1)}x` : '—';
                    },
                  },
                  { label: '영업이익률', render: (s: ScreenerStockRow) => formatPct(s.opMargin, 1) },
                  { label: 'FCF 마진', render: (s: ScreenerStockRow) => formatPct(s.fcfMargin, 1) },
                  { label: '매출 성장률', render: (s: ScreenerStockRow) => formatPct(s.revGrowth, 1) },
                  { label: '팩터 백분위', render: (s: ScreenerStockRow) => (s.rankPercentile !== null ? `${Math.round(s.rankPercentile)}%` : '—') },
                ].map((metric) => (
                  <tr key={metric.label}>
                    <td className="whitespace-nowrap py-2 pr-3 font-medium text-[var(--text-secondary)]">{metric.label}</td>
                    {stocks.map((s) => (
                      <td key={s.symbol} className="px-2 py-2 text-right text-[var(--text-primary)]">
                        {metric.render(s)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
