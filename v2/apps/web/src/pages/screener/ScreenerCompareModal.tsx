import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Sparkles, X } from 'lucide-react';
import type { ScreenerStockRow } from '@aio/contracts';
import { Range52Bar } from '@/components/charts/MiniBarCharts';
import { SignedPctText } from '@/components/StatusBadge';
import { formatPct, formatPrice } from '@/lib/format';
import { useResearchCohortStore } from '@/lib/research-cohort';

interface ScreenerCompareModalProps {
  readonly stocks: readonly ScreenerStockRow[];
  readonly onRemove: (symbol: string) => void;
  readonly onClear: () => void;
  readonly onClose: () => void;
  readonly onAskAi?: (prompt: string) => void;
}

function bestSymbolsFor(
  stocks: readonly ScreenerStockRow[],
  pick: (s: ScreenerStockRow) => number | null,
  mode: 'max' | 'min_positive',
): ReadonlySet<string> {
  if (stocks.length < 2 || stocks.some(s => !s.asOf || s.asOf !== stocks[0]?.asOf || s.market !== stocks[0]?.market)) return new Set();
  let bestVal: number | null = null;
  let winners: string[] = [];
  let validCount = 0;
  for (const s of stocks) {
    const v = pick(s);
    if (v === null || !Number.isFinite(v)) continue;
    if (mode === 'min_positive' && v <= 0) continue;
    validCount += 1;
    if (bestVal === null || (mode === 'max' ? v > bestVal : v < bestVal)) {
      bestVal = v;
      winners = [s.symbol];
    } else if (Math.abs(v - bestVal) < 1e-9) {
      winners.push(s.symbol);
    }
  }
  // If every valid stock is tied for the same value, highlight none so ties aren't misleading.
  if (winners.length === 0 || winners.length === validCount) return new Set();
  return new Set(winners);
}

export function ScreenerCompareModal({
  stocks,
  onRemove,
  onClear,
  onClose,
  onAskAi,
}: ScreenerCompareModalProps) {
  const navigate = useNavigate();
  const setCohort = useResearchCohortStore((s) => s.setCohort);

  const launchCohortWalk = (startSymbol: string) => {
    setCohort({
      label: `비교함 (${stocks.length}종목)`,
      backTo: '/screener',
      symbols: stocks.map((s) => s.symbol),
    });
    onClose();
    navigate(`/stock/${encodeURIComponent(startSymbol)}`);
  };

  const peText = (value: number | null) => value !== null ? `${value.toFixed(1)}x` : '—';
  const handleAskCompareAi = () => {
    if (!onAskAi || stocks.length === 0) return;
    const summary = stocks
      .map((s) => {
        return `$${s.symbol}(${s.asOf} 종가 ${formatPrice(s.price, s.market)}, 1M ${s.ret1m !== null ? `${s.ret1m.toFixed(1)}%` : '—'}, 50일선 ${s.vs50 !== null ? `${s.vs50.toFixed(1)}%` : '—'}, 후행 P/E ${peText(s.pe)}, 선행 P/E ${peText(s.fpe)}, 영업이익률 ${s.opMargin !== null ? `${s.opMargin.toFixed(1)}%` : '—'}, 백분위 ${s.rankPercentile !== null ? Math.round(s.rankPercentile) : '—'})`;
      })
      .join(', ');
    onClose();
    onAskAi(
      `다음 비교 종목들의 추세·수익성·밸류에이션 상대 강점과 각 종목별 핵심 반증 조건을 나란히 비교해 줘: ${summary}`,
    );
  };

  const metrics: Array<{
    readonly label: string;
    readonly winners: ReadonlySet<string>;
    readonly render: (s: ScreenerStockRow) => React.ReactNode;
  }> = [
    { label: '기준일', winners: new Set(), render: (s) => s.asOf },
    { label: '종가', winners: new Set(), render: (s) => formatPrice(s.price, s.market) },
    { label: '1D', winners: bestSymbolsFor(stocks, (s) => s.ret1d, 'max'), render: (s) => <SignedPctText value={s.ret1d} /> },
    { label: '1M', winners: bestSymbolsFor(stocks, (s) => s.ret1m, 'max'), render: (s) => <SignedPctText value={s.ret1m} decimals={1} /> },
    { label: '3M', winners: bestSymbolsFor(stocks, (s) => s.ret3m, 'max'), render: (s) => <SignedPctText value={s.ret3m} decimals={1} /> },
    { label: '50일선 괴리', winners: bestSymbolsFor(stocks, (s) => s.vs50, 'max'), render: (s) => <SignedPctText value={s.vs50} decimals={1} /> },
    {
      label: '52주 위치',
      winners: bestSymbolsFor(stocks, (s) => s.range52, 'max'),
      render: (s) => (
        <div className="flex justify-end">
          <Range52Bar value={s.range52} />
        </div>
      ),
    },
    { label: 'RSI(14)', winners: new Set(), render: (s) => (s.rsi !== null ? Math.round(s.rsi) : '—') },
    { label: '후행 P/E', winners: bestSymbolsFor(stocks, (s) => s.pe, 'min_positive'), render: (s) => peText(s.pe) },
    { label: '선행 P/E', winners: bestSymbolsFor(stocks, (s) => s.fpe, 'min_positive'), render: (s) => peText(s.fpe) },
    { label: '영업이익률', winners: bestSymbolsFor(stocks, (s) => s.opMargin, 'max'), render: (s) => formatPct(s.opMargin, 1) },
    { label: 'FCF 마진', winners: bestSymbolsFor(stocks, (s) => s.fcfMargin, 'max'), render: (s) => formatPct(s.fcfMargin, 1) },
    { label: '매출 성장률', winners: bestSymbolsFor(stocks, (s) => s.revGrowth, 'max'), render: (s) => formatPct(s.revGrowth, 1) },
    {
      label: '팩터 백분위',
      winners: bestSymbolsFor(stocks, (s) => s.rankPercentile, 'max'),
      render: (s) => (s.rankPercentile !== null ? `${Math.round(s.rankPercentile)}%` : '—'),
    },
  ];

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
      <div className="w-full max-w-[860px] overflow-hidden rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-popover)]">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
          <div className="flex items-center gap-2">
            <h2 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
              종목 비교함 ({stocks.length} / 5)
            </h2>
            {stocks.length >= 2 ? (
              <span className="text-[11px] text-[var(--text-muted)]">항목별 우위 강조 표시</span>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {stocks.length >= 2 ? (
              <button
                type="button"
                onClick={() => launchCohortWalk(stocks[0]!.symbol)}
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-[var(--accent)] bg-[var(--accent-soft)] px-2.5 text-[11.5px] font-semibold text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--accent-ink)]"
              >
                <span>연속 탐색</span>
                <ArrowRight className="h-3 w-3" aria-hidden="true" />
              </button>
            ) : null}
            {stocks.length >= 2 && onAskAi ? (
              <button
                type="button"
                onClick={handleAskCompareAi}
                className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[11.5px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
              >
                <Sparkles className="h-3 w-3 text-[var(--accent)]" aria-hidden="true" />
                <span>AI 비교 분석</span>
              </button>
            ) : null}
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
                    <th key={s.symbol} className="min-w-[126px] px-2 py-2 text-right font-semibold">
                      <div className="flex items-center justify-end gap-1">
                        <Link
                          to={`/stock/${encodeURIComponent(s.symbol)}`}
                          onClick={() => {
                            if (stocks.length >= 2) {
                              setCohort({
                                label: `비교함 (${stocks.length}종목)`,
                                backTo: '/screener',
                                symbols: stocks.map((x) => x.symbol),
                              });
                            }
                            onClose();
                          }}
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
                {metrics.map((metric) => (
                  <tr key={metric.label}>
                    <td className="whitespace-nowrap py-2 pr-3 font-medium text-[var(--text-secondary)]">{metric.label}</td>
                    {stocks.map((s) => {
                      const isWinner = metric.winners.has(s.symbol);
                      return (
                        <td
                          key={s.symbol}
                          className={`px-2 py-2 text-right ${
                            isWinner
                              ? 'bg-[var(--accent-soft)]/50 font-bold text-[var(--accent)]'
                              : 'text-[var(--text-primary)]'
                          }`}
                        >
                          {metric.render(s)}
                        </td>
                      );
                    })}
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
