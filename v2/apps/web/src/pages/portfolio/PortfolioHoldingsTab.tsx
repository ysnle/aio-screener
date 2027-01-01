import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { CashBalance, CurrencyCode, DailyBrief, FxLeg, ScreenerStockRow, ThesisNote, TradeRecord } from '@aio/contracts';
import {
  computeTargetWeightRebalance,
  kstWallClock,
  resolveFxRate,
  type valuePortfolio,
} from '@aio/domain';

type PortfolioValuation = ReturnType<typeof valuePortfolio>;
import { DisclosureCard } from '@/components/DisclosureCard';
import { DivergingBarChart } from '@/components/charts/DivergingBarChart';
import { PortfolioXRayCard } from '@/components/portfolio/PortfolioXRayCard';
import { SignedPctText, StatusBadge } from '@/components/StatusBadge';
import {
  CAUTION_FLAG_KO,
  formatCurrencyAmount,
  formatNumber,
  formatPrice,
  formatShortDate,
  sectorLabelKo,
} from '@/lib/format';
import { useResearchCohortStore } from '@/lib/research-cohort';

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
  readonly rowsBySymbol?: ReadonlyMap<string, ScreenerStockRow>;
  readonly coreRows?: readonly ScreenerStockRow[];
  readonly allRows?: readonly ScreenerStockRow[];
  readonly activeCash?: readonly CashBalance[];
  readonly activeTheses?: readonly ThesisNote[];
  readonly activeFx: readonly FxLeg[];
  readonly displayCurrency: 'USD' | 'KRW';
  readonly examplePreview: boolean;
  readonly onUpsertCash: (cash: CashBalance) => void;
}

export function PortfolioHoldingsTab({
  draft,
  valuation,
  diagnostics,
  rowsBySymbol,
  coreRows,
  allRows = [],
  activeCash = [],
  activeTheses = [],
  activeFx,
  displayCurrency,
  examplePreview,
  onUpsertCash,
}: PortfolioHoldingsTabProps) {
  const { cashInput, setCashInput, cashCurrency, setCashCurrency } = draft;
  const setCohort = useResearchCohortStore((s) => s.setCohort);
  const [targetWeightInputs, setTargetWeightInputs] = useState<Record<string, string>>({});
  const [targetCashInput, setTargetCashInput] = useState<string | null>(null);

  useEffect(() => {
    setTargetWeightInputs({});
    setTargetCashInput(null);
  }, [examplePreview]);

  const thesisInfoBySymbol = useMemo(() => {
    const today = kstWallClock(Date.now()).date;
    const map = new Map<string, { count: number; due: boolean }>();
    for (const note of activeTheses) {
      if (note.status !== 'active') continue;
      const sym = note.symbol.trim().toUpperCase();
      const cur = map.get(sym) ?? { count: 0, due: false };
      cur.count += 1;
      if (note.nextCheckDate && note.nextCheckDate <= today) cur.due = true;
      map.set(sym, cur);
    }
    return map;
  }, [activeTheses]);

  const earningDateBySymbol = useMemo(() => {
    const map = new Map<string, string>();
    for (const ev of diagnostics.upcomingEarnings) {
      if (ev.symbol) map.set(ev.symbol.toUpperCase(), ev.date);
    }
    return map;
  }, [diagnostics.upcomingEarnings]);

  const rebalanceItems = useMemo(() => {
    return valuation.holdings.map((pos) => {
      const fx = resolveFxRate(activeFx, pos.currency, displayCurrency, valuation.asOfMs);
      const currentValue = pos.marketValue !== null && fx.ok ? pos.marketValue * fx.rate : null;
      const currentPriceDisplay = pos.currentPrice !== null && fx.ok ? pos.currentPrice * fx.rate : null;
      return { symbol: pos.symbol, currentValue, currentPriceDisplay };
    });
  }, [activeFx, displayCurrency, valuation.asOfMs, valuation.holdings]);

  const rebalanceCalc = useMemo(() => {
    if (valuation.totalEquity === null || valuation.totalEquity <= 0 || rebalanceItems.length === 0) {
      return null;
    }
    const items = rebalanceItems.flatMap(item => item.currentValue === null ? [] : [{ ...item, currentValue: item.currentValue }]);
    if (items.length !== rebalanceItems.length || valuation.cashBase === null) return null;
    const targets: Record<string, number> = {};
    for (const item of rebalanceItems) {
      const raw = targetWeightInputs[item.symbol];
      if (raw !== undefined && raw.trim() !== '') {
        const parsed = Number(raw);
        if (Number.isFinite(parsed) && parsed >= 0) targets[item.symbol] = parsed;
      }
    }
    const defaultCashPct = (valuation.cashBase / valuation.totalEquity) * 100;
    const parsedCash =
      targetCashInput !== null && targetCashInput.trim() !== '' ? Number(targetCashInput) : defaultCashPct;
    const targetCashPct = Number.isFinite(parsedCash) && parsedCash >= 0 ? parsedCash : defaultCashPct;

    return computeTargetWeightRebalance({
      totalEquity: valuation.totalEquity,
      cashBase: valuation.cashBase ?? 0,
      items,
      targetWeightsPct: targets,
      targetCashPct,
    });
  }, [rebalanceItems, targetCashInput, targetWeightInputs, valuation.cashBase, valuation.cashWeightPct, valuation.totalEquity]);

  const applyEqualWeights = () => {
    if (rebalanceItems.length === 0) return;
    const per = Math.floor((1000 / rebalanceItems.length)) / 10;
    const next: Record<string, string> = {};
    rebalanceItems.forEach((it, idx) => {
      const val = idx === 0 ? Math.round((100 - per * (rebalanceItems.length - 1)) * 10) / 10 : per;
      next[it.symbol] = val.toFixed(1);
    });
    setTargetWeightInputs(next);
    setTargetCashInput('0');
  };

  const resetTargetWeights = () => {
    setTargetWeightInputs({});
    setTargetCashInput(null);
  };

  return (
    <div className="flex flex-col gap-4">
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-4">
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
                <th className="whitespace-nowrap py-2 pl-2 text-right font-semibold">주식 내 비중</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {valuation.holdings.map((pos) => {
                const w = valuation.showConcentration ? valuation.concentration.weights[pos.symbol] : null;
                const fx = resolveFxRate(activeFx, pos.currency, displayCurrency, valuation.asOfMs);
                const mvDisplay = pos.marketValue !== null && fx.ok ? pos.marketValue * fx.rate : null;
                const symUp = pos.symbol.toUpperCase();
                const marketRow = rowsBySymbol?.get(symUp) ?? null;
                const thesisInfo = thesisInfoBySymbol.get(symUp);
                const earnDate = earningDateBySymbol.get(symUp);
                const trendBadge =
                  marketRow && marketRow.vs50 !== null && marketRow.vs200 !== null
                    ? marketRow.vs50 > 0 && marketRow.vs200 > 0
                      ? { label: '50·200↑', tone: 'good' as const }
                      : marketRow.vs200 < 0
                        ? { label: '200일↓', tone: 'bad' as const }
                        : { label: '50일↓', tone: 'warn' as const }
                    : null;
                return (
                  <tr key={`${pos.symbol}-${pos.currency}`} className="hover:bg-[var(--bg-subtle)]">
                    <td className="py-2 pr-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Link
                          to={`/stock/${encodeURIComponent(pos.symbol)}`}
                          onClick={() =>
                            setCohort({
                              label: examplePreview ? '예시 포트폴리오' : '보유 포트폴리오',
                              backTo: '/portfolio',
                              symbols: valuation.holdings.map((h) => h.symbol),
                            })
                          }
                          className="font-mono font-bold text-[var(--accent)] no-underline hover:underline"
                        >
                          {pos.symbol}
                        </Link>
                        {trendBadge ? (
                          <StatusBadge tone={trendBadge.tone} className="px-1.5 py-0 text-[9.5px]">
                            {trendBadge.label}
                          </StatusBadge>
                        ) : null}
                        {marketRow && marketRow.cautionFlags.length > 0 ? (
                          <StatusBadge
                            tone="warn"
                            className="px-1.5 py-0 text-[9.5px]"
                          >
                            주의 {marketRow.cautionFlags.length}
                          </StatusBadge>
                        ) : null}
                        {earnDate ? (
                          <StatusBadge tone="warn" className="px-1.5 py-0 text-[9.5px]">
                            실적 {formatShortDate(earnDate)}
                          </StatusBadge>
                        ) : null}
                        {thesisInfo ? (
                          <StatusBadge tone={thesisInfo.due ? 'warn' : 'muted'} className="px-1.5 py-0 text-[9.5px]">
                            {thesisInfo.due ? '점검 도래' : '논지'}
                          </StatusBadge>
                        ) : null}
                      </div>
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

      {rebalanceCalc ? (
        <DisclosureCard
          title="내 목표 비중과 비교"
          summary={`총 평가액 ${formatCurrencyAmount(rebalanceCalc.totalEquity, displayCurrency)} 에서 직접 입력한 비중과 현재 보유액의 차이를 계산합니다.`}
          defaultOpen={false}
        >
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px]">
              <div className="flex flex-wrap items-center gap-2">
                <StatusBadge tone={rebalanceCalc.isValidSum ? 'good' : 'warn'}>
                  목표 합계 {rebalanceCalc.targetSumPct.toFixed(1)}%
                  {!rebalanceCalc.isValidSum
                    ? ` (${rebalanceCalc.remainingPct > 0 ? `+${rebalanceCalc.remainingPct.toFixed(1)}%p 여유` : `${Math.abs(rebalanceCalc.remainingPct).toFixed(1)}%p 초과`})`
                    : ' · 일치'}
                </StatusBadge>
                <span className="text-[11px] text-[var(--text-muted)]">
                  사용자가 입력한 목표 비중의 단순 차액 계산 (매매 지시 아님)
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={applyEqualWeights}
                  className="cursor-pointer rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-primary)] hover:border-[var(--accent)]"
                >
                  종목 균등 배분
                </button>
                <button
                  type="button"
                  onClick={resetTargetWeights}
                  className="cursor-pointer rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  현재 비중으로
                </button>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[540px] border-collapse text-[12.5px] tabular">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-left text-[11.5px] text-[var(--text-secondary)]">
                    <th className="py-1.5 pr-2 font-semibold">항목</th>
                    <th className="px-2 py-1.5 text-right font-semibold">현재 비중</th>
                    <th className="px-2 py-1.5 text-right font-semibold">목표 비중 (%)</th>
                    <th className="px-2 py-1.5 text-right font-semibold">격차</th>
                    <th className="px-2 py-1.5 text-right font-semibold">조정 금액 ({displayCurrency})</th>
                    <th className="py-1.5 pl-2 text-right font-semibold">대략 수량</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {rebalanceCalc.rows.map((r) => (
                    <tr key={r.symbol}>
                      <td className="py-1.5 pr-2 font-mono font-bold text-[var(--text-primary)]">{r.symbol}</td>
                      <td className="px-2 py-1.5 text-right text-[var(--text-secondary)]">
                        {r.currentWeightPct.toFixed(1)}%
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          step={0.5}
                          aria-label={`${r.symbol} 목표 비중`}
                          value={targetWeightInputs[r.symbol] ?? r.targetWeightPct.toFixed(1)}
                          onChange={(e) =>
                            setTargetWeightInputs((prev) => ({ ...prev, [r.symbol]: e.target.value }))
                          }
                          className="tabular h-7 w-20 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-right text-[12px]"
                        />
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        <span
                          className={
                            r.deltaWeightPp > 0.05
                              ? 'text-[var(--status-good)]'
                              : r.deltaWeightPp < -0.05
                                ? 'text-[var(--status-warn)]'
                                : 'text-[var(--text-muted)]'
                          }
                        >
                          {r.deltaWeightPp > 0 ? '+' : ''}
                          {r.deltaWeightPp.toFixed(1)}%p
                        </span>
                      </td>
                      <td className="px-2 py-1.5 text-right font-semibold text-[var(--text-primary)]">
                        {r.deltaAmount > 0 ? '+' : ''}
                        {formatCurrencyAmount(r.deltaAmount, displayCurrency)}
                      </td>
                      <td className="py-1.5 pl-2 text-right text-[var(--text-secondary)]">
                        {r.estimatedShares !== null
                          ? `${r.estimatedShares > 0 ? '+' : ''}${formatNumber(r.estimatedShares, 1)}주`
                          : '—'}
                      </td>
                    </tr>
                  ))}
                  <tr className="bg-[var(--bg-subtle)]/45">
                    <td className="py-1.5 pr-2 font-semibold text-[var(--text-secondary)]">현금</td>
                    <td className="px-2 py-1.5 text-right text-[var(--text-secondary)]">
                      {rebalanceCalc.cashCurrentPct.toFixed(1)}%
                    </td>
                    <td className="px-2 py-1.5 text-right">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        step={0.5}
                        aria-label="현금 목표 비중"
                        value={targetCashInput ?? rebalanceCalc.cashTargetPct.toFixed(1)}
                        onChange={(e) => setTargetCashInput(e.target.value)}
                        className="tabular h-7 w-20 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 text-right text-[12px]"
                      />
                    </td>
                    <td className="px-2 py-1.5 text-right text-[var(--text-secondary)]">
                      {rebalanceCalc.cashTargetPct - rebalanceCalc.cashCurrentPct > 0 ? '+' : ''}
                      {(rebalanceCalc.cashTargetPct - rebalanceCalc.cashCurrentPct).toFixed(1)}%p
                    </td>
                    <td className="px-2 py-1.5 text-right font-semibold text-[var(--text-primary)]">
                      {rebalanceCalc.cashDeltaAmount > 0 ? '+' : ''}
                      {formatCurrencyAmount(rebalanceCalc.cashDeltaAmount, displayCurrency)}
                    </td>
                    <td className="py-1.5 pl-2 text-right text-[var(--text-muted)]">—</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        </DisclosureCard>
      ) : null}
      </div>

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

    {rowsBySymbol ? (
      <PortfolioXRayCard
        valuation={valuation}
        rowsBySymbol={rowsBySymbol}
        benchmarkRows={coreRows}
        allRows={allRows}
        cashBalances={activeCash}
        activeFx={activeFx}
        displayCurrency={displayCurrency}
        examplePreview={examplePreview}
      />
    ) : null}
    </div>
  );
}
