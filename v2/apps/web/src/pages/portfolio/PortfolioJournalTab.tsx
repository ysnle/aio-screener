import { Link } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import type { TradeRecord } from '@aio/contracts';
import type { valuePortfolio } from '@aio/domain';

type PortfolioValuation = ReturnType<typeof valuePortfolio>;
import { SignedPctText, StatusBadge } from '@/components/StatusBadge';
import { formatCurrencyAmount, formatPrice, TRADE_REASON_KO } from '@/lib/format';
import { useResearchCohortStore } from '@/lib/research-cohort';

interface PortfolioJournalTabProps {
  readonly trades: readonly TradeRecord[];
  readonly closedLots: PortfolioValuation['fifo']['closed'];
  readonly holdings: PortfolioValuation['holdings'];
  readonly examplePreview: boolean;
  readonly onDeleteTrade: (id: string) => void;
}

function renderPlanProximity(tr: TradeRecord, currentPrice: number | null) {
  if (tr.stop === null && tr.target === null) {
    return <span className="text-[var(--text-muted)]">—</span>;
  }
  if (currentPrice === null || !(currentPrice > 0)) {
    return (
      <span className="text-[11px] text-[var(--text-muted)]">
        {tr.stop !== null ? `손절 ${formatPrice(tr.stop, tr.currency)}` : ''}
        {tr.stop !== null && tr.target !== null ? ' · ' : ''}
        {tr.target !== null ? `목표 ${formatPrice(tr.target, tr.currency)}` : ''}
      </span>
    );
  }
  if (tr.side === 'buy' && tr.stop !== null && currentPrice <= tr.stop) {
    const gap = ((currentPrice - tr.stop) / tr.stop) * 100;
    return (
      <StatusBadge tone="bad" className="px-1.5 py-0 text-[10.5px]">
        손절 기준 하회 ({gap.toFixed(1)}%)
      </StatusBadge>
    );
  }
  if (tr.side === 'buy' && tr.target !== null && currentPrice >= tr.target) {
    const gap = ((currentPrice - tr.target) / tr.target) * 100;
    return (
      <StatusBadge tone="good" className="px-1.5 py-0 text-[10.5px]">
        목표 기준 도달 (+{gap.toFixed(1)}%)
      </StatusBadge>
    );
  }
  const stopGap = tr.stop !== null ? ((tr.stop - currentPrice) / currentPrice) * 100 : null;
  const targetGap = tr.target !== null ? ((tr.target - currentPrice) / currentPrice) * 100 : null;
  if (tr.side === 'buy' && stopGap !== null && stopGap >= -5) {
    return (
      <StatusBadge tone="warn" className="px-1.5 py-0 text-[10.5px]">
        손절 근접 ({stopGap.toFixed(1)}%)
      </StatusBadge>
    );
  }
  if (tr.side === 'buy' && targetGap !== null && targetGap <= 5) {
    return (
      <StatusBadge tone="accent" className="px-1.5 py-0 text-[10.5px]">
        목표 근접 (+{targetGap.toFixed(1)}%)
      </StatusBadge>
    );
  }
  const fmtGap = (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(1)}%`;
  return (
    <span className="text-[11px] text-[var(--text-secondary)]">
      {stopGap !== null ? `손절 ${fmtGap(stopGap)}` : ''}
      {stopGap !== null && targetGap !== null ? ' · ' : ''}
      {targetGap !== null ? `목표 ${fmtGap(targetGap)}` : ''}
    </span>
  );
}

export function PortfolioJournalTab({
  trades,
  closedLots,
  holdings,
  examplePreview,
  onDeleteTrade,
}: PortfolioJournalTabProps) {
  const setCohort = useResearchCohortStore((s) => s.setCohort);
  const journalSymbols = Array.from(new Set(trades.map((t) => t.symbol.trim().toUpperCase()).filter(Boolean)));
  return (
    <div className="flex flex-col gap-4">
      <section className="aio-card p-4 sm:p-5">
        <h3 className="mb-3 m-0 text-[16px] font-bold text-[var(--text-primary)]">거래 기록</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] border-collapse text-[13px] tabular">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-left text-[12px] text-[var(--text-secondary)]">
                <th className="whitespace-nowrap py-2 pr-3 font-semibold">날짜</th>
                <th className="whitespace-nowrap px-2 py-2 font-semibold">종목</th>
                <th className="whitespace-nowrap px-2 py-2 font-semibold">구분</th>
                <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">수량</th>
                <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">가격</th>
                <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">수수료</th>
                <th className="whitespace-nowrap px-2 py-2 font-semibold">사유</th>
                <th className="whitespace-nowrap px-2 py-2 font-semibold">내 계획과 종가 비교</th>
                <th className="whitespace-nowrap px-2 py-2 font-semibold">메모</th>
                {!examplePreview ? <th className="whitespace-nowrap py-2 pl-2 text-right font-semibold">삭제</th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {trades
                .slice()
                .sort((a, b) => b.date.localeCompare(a.date))
                .map((tr) => {
                  const position = holdings.find(pos => pos.symbol === tr.symbol.toUpperCase() && pos.currency === tr.currency);
                  const curPrice = position?.marketValue != null ? position.currentPrice : null;
                  return (
                    <tr key={tr.id}>
                      <td className="py-2 pr-3 text-[var(--text-secondary)]">{tr.date}</td>
                      <td className="px-2 py-2">
                        <Link
                          to={`/stock/${encodeURIComponent(tr.symbol)}`}
                          onClick={() =>
                            setCohort({
                              label: examplePreview ? '예시 매매일지' : '매매일지 종목',
                              backTo: '/portfolio?tab=journal',
                              symbols: journalSymbols,
                            })
                          }
                          className="font-mono font-bold text-[var(--accent)] no-underline hover:underline"
                        >
                          {tr.symbol}
                        </Link>
                      </td>
                      <td className="px-2 py-2">
                        <StatusBadge tone={tr.side === 'buy' ? 'good' : 'warn'}>
                          {tr.side === 'buy' ? '매수' : '매도'}
                        </StatusBadge>
                      </td>
                      <td className="px-2 py-2 text-right">{tr.qty}</td>
                      <td className="px-2 py-2 text-right">{formatPrice(tr.price, tr.currency)}</td>
                      <td className="px-2 py-2 text-right text-[var(--text-secondary)]">{formatPrice(tr.fee, tr.currency)}</td>
                      <td className="px-2 py-2">{TRADE_REASON_KO[tr.reason] ?? tr.reason}</td>
                      <td className="whitespace-nowrap px-2 py-2">{renderPlanProximity(tr, curPrice)}</td>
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
                  );
                })}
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
