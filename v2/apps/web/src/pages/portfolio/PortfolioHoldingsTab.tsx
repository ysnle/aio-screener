import { useState } from 'react';
import { Link } from 'react-router-dom';
import type { CashBalance, CurrencyCode, DailyBrief, FxLeg, TradeRecord } from '@aio/contracts';
import { kstWallClock, resolveFxRate, type valuePortfolio } from '@aio/domain';

type PortfolioValuation = ReturnType<typeof valuePortfolio>;
import { DivergingBarChart } from '@/components/charts/DivergingBarChart';
import { SignedPctText } from '@/components/StatusBadge';
import {
  CAUTION_FLAG_KO,
  formatCurrencyAmount,
  formatPrice,
  formatShortDate,
  sectorLabelKo,
} from '@/lib/format';

export interface PortfolioDiagnostics {
  readonly above50: number;
  readonly total50: number;
  readonly above200: number;
  readonly total200: number;
  readonly sectorBreakdown: readonly { readonly sector: string; readonly weight: number }[];
  readonly cautionHoldings: readonly { readonly symbol: string; readonly flags: readonly string[] }[];
  readonly upcomingEarnings: readonly DailyBrief['calendarAhead'][number][];
}

export function useCashDraft() {
  const [cashInput, setCashInput] = useState('');
  const [cashCurrency, setCashCurrency] = useState<CurrencyCode>('USD');
  return { cashInput, setCashInput, cashCurrency, setCashCurrency };
}

interface PortfolioHoldingsTabProps {
  readonly draft: ReturnType<typeof useCashDraft>;
  readonly valuation: PortfolioValuation;
  readonly diagnostics: PortfolioDiagnostics;
  readonly activeFx: readonly FxLeg[];
  readonly displayCurrency: 'USD' | 'KRW';
  readonly examplePreview: boolean;
  readonly onUpsertCash: (cash: CashBalance) => void;
}

export function PortfolioHoldingsTab({
  draft,
  valuation,
  diagnostics,
  activeFx,
  displayCurrency,
  examplePreview,
  onUpsertCash,
}: PortfolioHoldingsTabProps) {
  const { cashInput, setCashInput, cashCurrency, setCashCurrency } = draft;

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <section className="aio-card p-4 sm:p-5">
        <h3 className="mb-3 m-0 text-[16px] font-bold text-[var(--text-primary)]">보유 종목</h3>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[600px] border-collapse text-[13px] tabular">
            <thead>
              <tr className="border-b border-[var(--border-subtle)] text-left text-[12px] text-[var(--text-secondary)]">
                <th className="whitespace-nowrap py-2 pr-3 font-semibold">종목</th>
                <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">수량</th>
                <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">평균단가</th>
                <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">종가</th>
                <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">평가금액 ({displayCurrency})</th>
                <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">수익률</th>
                <th className="whitespace-nowrap py-2 pl-2 text-right font-semibold">비중</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {valuation.holdings.map((pos) => {
                const w = valuation.showConcentration ? valuation.concentration.weights[pos.symbol] : null;
                const fx = resolveFxRate(activeFx, pos.currency, displayCurrency, valuation.asOfMs);
                const mvDisplay = pos.marketValue !== null && fx.ok ? pos.marketValue * fx.rate : null;
                return (
                  <tr key={`${pos.symbol}-${pos.currency}`} className="hover:bg-[var(--bg-subtle)]">
                    <td className="py-2 pr-3">
                      <Link
                        to={`/stock/${encodeURIComponent(pos.symbol)}`}
                        className="font-mono font-bold text-[var(--accent)] no-underline hover:underline"
                      >
                        {pos.symbol}
                      </Link>
                    </td>
                    <td className="px-2 py-2 text-right">{pos.qty.toLocaleString('en-US')}</td>
                    <td className="px-2 py-2 text-right text-[var(--text-secondary)]">
                      {formatPrice(pos.avgCost, pos.currency)}
                    </td>
                    <td className="px-2 py-2 text-right">{formatPrice(pos.currentPrice, pos.currency)}</td>
                    <td className="px-2 py-2 text-right font-semibold">
                      {mvDisplay !== null
                        ? formatCurrencyAmount(mvDisplay, displayCurrency)
                        : formatCurrencyAmount(pos.marketValue, pos.currency)}
                    </td>
                    <td className="px-2 py-2 text-right">
                      <SignedPctText value={pos.unrealizedPnlPct} />
                    </td>
                    <td className="py-2 pl-2 text-right text-[var(--text-secondary)]">
                      {w !== null && w !== undefined ? `${w.toFixed(1)}%` : '—'}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <div className="flex flex-col gap-4">
        <section className="aio-card p-4 sm:p-5">
          <h3 className="mb-3 m-0 text-[16px] font-bold text-[var(--text-primary)]">일간 수익 기여도 (%p)</h3>
          <DivergingBarChart
            items={valuation.dailyContrib}
            unit="%p"
            emptyText="일간 수익 기여도를 비교할 자료가 없습니다."
          />
        </section>

        {/* Portfolio Health & Market Alignment Diagnostics */}
        <section className="aio-card space-y-3 p-4 sm:p-5" aria-label="보유 종목 추세·위험 진단">
          <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">보유 종목 상태 · 위험 진단</h3>
          <div className="grid grid-cols-2 gap-2 tabular">
            <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2.5">
              <div className="text-[11px] text-[var(--text-muted)]">50일선 위 보유</div>
              <div className="mt-0.5 text-[16px] font-bold text-[var(--text-primary)]">
                {diagnostics.above50} / {diagnostics.total50}
              </div>
            </div>
            <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2.5">
              <div className="text-[11px] text-[var(--text-muted)]">200일선 위 보유</div>
              <div className="mt-0.5 text-[16px] font-bold text-[var(--text-primary)]">
                {diagnostics.above200} / {diagnostics.total200}
              </div>
            </div>
          </div>

          {diagnostics.sectorBreakdown.length > 0 ? (
            <div className="space-y-1.5">
              <div className="text-[11.5px] font-semibold text-[var(--text-secondary)]">섹터 비중</div>
              {diagnostics.sectorBreakdown.slice(0, 5).map((sb) => (
                <div key={sb.sector} className="grid grid-cols-[minmax(0,1fr)_110px_44px] items-center gap-2 text-[11.5px]">
                  <span className="truncate text-[var(--text-primary)]">{sectorLabelKo(sb.sector)}</span>
                  <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                    <div
                      className="h-full rounded-full bg-[var(--accent)]"
                      style={{ width: `${Math.min(100, sb.weight)}%` }}
                    />
                  </div>
                  <span className="tabular text-right font-semibold text-[var(--text-secondary)]">
                    {sb.weight.toFixed(1)}%
                  </span>
                </div>
              ))}
            </div>
          ) : null}

          {diagnostics.upcomingEarnings.length > 0 ? (
            <div className="rounded-[var(--radius-control)] border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] px-3 py-2 text-[11.5px] text-[var(--status-warn)]">
              <strong>7일 이내 실적 발표: </strong>
              {diagnostics.upcomingEarnings
                .map((e) => `${e.symbol} (${formatShortDate(e.date)})`)
                .join(', ')}
            </div>
          ) : null}

          {diagnostics.cautionHoldings.length > 0 ? (
            <div className="space-y-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 p-2.5 text-[11.5px]">
              <div className="font-semibold text-[var(--text-primary)]">주의 표시 종목 점검</div>
              {diagnostics.cautionHoldings.map((ch) => (
                <div key={ch.symbol} className="flex flex-wrap items-center gap-1.5">
                  <Link
                    to={`/stock/${encodeURIComponent(ch.symbol)}`}
                    className="font-mono font-bold text-[var(--accent)] no-underline hover:underline"
                  >
                    {ch.symbol}
                  </Link>
                  <span className="text-[var(--text-secondary)]">
                    {ch.flags.map((f) => CAUTION_FLAG_KO[f] ?? f).join(' · ')}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </section>

        {!examplePreview ? (
          <section className="aio-card p-4">
            <h3 className="mb-2 m-0 text-[14px] font-bold text-[var(--text-primary)]">현금 잔액 설정</h3>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!cashInput.trim()) return;
                const amt = Number(cashInput);
                if (!Number.isFinite(amt) || amt < 0) return;
                onUpsertCash({
                  currency: cashCurrency,
                  amount: amt,
                  asOf: kstWallClock(Date.now()).date as TradeRecord['date'],
                });
                setCashInput('');
              }}
              className="flex flex-wrap gap-2"
            >
              <select
                aria-label="현금 통화"
                value={cashCurrency}
                onChange={(e) => setCashCurrency(e.target.value as CurrencyCode)}
                className="h-8 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-[12px]"
              >
                <option value="USD">USD ($)</option>
                <option value="KRW">KRW (₩)</option>
              </select>
              <input
                type="number"
                min={0}
                step="any"
                value={cashInput}
                onChange={(e) => setCashInput(e.target.value)}
                required
                aria-label="현금 금액"
                placeholder="현금 금액"
                className="tabular h-9 min-w-0 flex-1 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[12px]"
              />
              <button
                type="submit"
                disabled={!cashInput.trim()}
                className="h-9 disabled:cursor-not-allowed disabled:opacity-60 cursor-pointer rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 text-[12px] font-semibold text-[var(--text-primary)] hover:border-[var(--accent)]"
              >
                적용
              </button>
            </form>
            <p className="mt-2 text-[12px] text-[var(--text-muted)]" aria-live="polite">
              {cashInput.trim() === '' ? '선택한 통화의 전체 잔액을 입력하세요.' :
                '적용하면 기존 ' + cashCurrency + ' 잔액이 ' + formatCurrencyAmount(Number(cashInput), cashCurrency) + '로 바뀝니다.'}
            </p>
          </section>
        ) : null}
      </div>
    </div>
  );
}
