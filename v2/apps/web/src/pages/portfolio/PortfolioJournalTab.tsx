import { Trash2 } from 'lucide-react';
import type { TradeRecord } from '@aio/contracts';
import type { valuePortfolio } from '@aio/domain';

type PortfolioValuation = ReturnType<typeof valuePortfolio>;
import { SignedPctText, StatusBadge } from '@/components/StatusBadge';
import { formatCurrencyAmount, formatPrice, TRADE_REASON_KO } from '@/lib/format';

interface PortfolioJournalTabProps {
  readonly trades: readonly TradeRecord[];
  readonly closedLots: PortfolioValuation['fifo']['closed'];
  readonly examplePreview: boolean;
  readonly onDeleteTrade: (id: string) => void;
}

export function PortfolioJournalTab({
  trades,
  closedLots,
  examplePreview,
  onDeleteTrade,
}: PortfolioJournalTabProps) {
  return (
    <div className="flex flex-col gap-4">
      <section className="aio-card p-4 sm:p-5">
        <h3 className="mb-3 m-0 text-[16px] font-bold text-[var(--text-primary)]">거래 기록</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] border-collapse text-[13px] tabular">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-left text-[12px] text-[var(--text-secondary)]">
                <th className="whitespace-nowrap py-2 pr-3 font-semibold">날짜</th>
                <th className="whitespace-nowrap px-2 py-2 font-semibold">종목</th>
                <th className="whitespace-nowrap px-2 py-2 font-semibold">구분</th>
                <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">수량</th>
                <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">가격</th>
                <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">수수료</th>
                <th className="whitespace-nowrap px-2 py-2 font-semibold">사유</th>
                <th className="whitespace-nowrap px-2 py-2 font-semibold">메모</th>
                {!examplePreview ? <th className="whitespace-nowrap py-2 pl-2 text-right font-semibold">삭제</th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {trades
                .slice()
                .sort((a, b) => b.date.localeCompare(a.date))
                .map((tr) => (
                  <tr key={tr.id}>
                    <td className="py-2 pr-3 text-[var(--text-secondary)]">{tr.date}</td>
                    <td className="px-2 py-2 font-mono font-bold text-[var(--accent)]">{tr.symbol}</td>
                    <td className="px-2 py-2">
                      <StatusBadge tone={tr.side === 'buy' ? 'good' : 'warn'}>
                        {tr.side === 'buy' ? '매수' : '매도'}
                      </StatusBadge>
                    </td>
                    <td className="px-2 py-2 text-right">{tr.qty}</td>
                    <td className="px-2 py-2 text-right">{formatPrice(tr.price, tr.currency)}</td>
                    <td className="px-2 py-2 text-right text-[var(--text-secondary)]">{formatPrice(tr.fee, tr.currency)}</td>
                    <td className="px-2 py-2">{TRADE_REASON_KO[tr.reason] ?? tr.reason}</td>
                    <td className="max-w-[220px] truncate px-2 py-2 text-[var(--text-secondary)]">{tr.note || '—'}</td>
                    {!examplePreview ? (
                      <td className="py-2 pl-2 text-right">
                        <button
                          type="button"
                          onClick={() => onDeleteTrade(tr.id)}
                          aria-label="거래 삭제"
                          className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[var(--text-muted)] hover:bg-[var(--status-bad-bg)] hover:text-[var(--status-bad)]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    ) : null}
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="aio-card p-4 sm:p-5">
        <h3 className="mb-3 m-0 text-[16px] font-bold text-[var(--text-primary)]">
          선입선출(FIFO) 실현손익 내역 ({closedLots.length}건)
        </h3>
        {closedLots.length === 0 ? (
          <p className="m-0 text-[12px] text-[var(--text-secondary)]">청산된 로트가 없습니다.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-[13px] tabular">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-left text-[12px] text-[var(--text-secondary)]">
                  <th className="whitespace-nowrap py-2 pr-3 font-semibold">종목</th>
                  <th className="whitespace-nowrap px-2 py-2 font-semibold">매수일 → 매도일</th>
                  <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">수량</th>
                  <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">손익</th>
                  <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">수익률</th>
                  <th className="whitespace-nowrap py-2 pl-2 text-right font-semibold">보유일</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {closedLots.map((lot) => (
                  <tr key={`${lot.buyId}-${lot.sellId}`}>
                    <td className="py-2 pr-3 font-mono font-bold">{lot.symbol}</td>
                    <td className="px-2 py-2 text-[var(--text-secondary)]">{lot.openDate} → {lot.closeDate}</td>
                    <td className="px-2 py-2 text-right">{lot.qty}</td>
                    <td className="px-2 py-2 text-right font-semibold">{formatCurrencyAmount(lot.pnl, lot.currency)}</td>
                    <td className="px-2 py-2 text-right"><SignedPctText value={lot.pnlPct} /></td>
                    <td className="py-2 pl-2 text-right text-[var(--text-secondary)]">{lot.holdDays}일</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
