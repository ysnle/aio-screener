import { comparableQuarter } from '@/lib/comparable-quarter';
import { useMemo } from 'react';
import type { MarketCode, ScreenerStockRow, StockDossier } from '@aio/contracts';
import { StockChartWorkbench } from '@/components/charts/StockChartWorkbench';
import type { ChartAiContextPayload } from '@/components/charts/chart-workbench-types';
import { SignedPctText, StatusBadge } from '@/components/StatusBadge';
import { formatCompactMoney, formatNumber } from '@/lib/format';
import type { StockTechnicals } from './stock-metrics';

interface StockChartTabProps {
  readonly symbol: string;
  readonly dossier: StockDossier;
  readonly rowMatch: ScreenerStockRow | null;
  readonly market: MarketCode;
  readonly decimals: number;
  readonly tech: StockTechnicals | null;
  readonly onAskAi?: (section?: string, prompt?: string, extra?: ChartAiContextPayload) => void;
}

export function StockChartTab({
  symbol,
  dossier,
  rowMatch,
  market,
  decimals,
  onAskAi,
}: StockChartTabProps) {
  const finCurrency = dossier.financials.currency ?? (market === 'KR' ? 'KRW' : 'USD');

  const quarterlyRows = useMemo(() => {
    const sorted = dossier.financials.quarterly
      .slice()
      .sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
    if (sorted.length === 0) return [];
    const recent = sorted.slice(-4);
    return recent.map((q) => {
      const yoyPrior = comparableQuarter(sorted, q);
      const revYoy =
        q.revenue !== null && yoyPrior?.revenue && yoyPrior.revenue > 0
          ? ((q.revenue - yoyPrior.revenue) / Math.abs(yoyPrior.revenue)) * 100
          : null;
      const niYoy =
        q.netIncome !== null && yoyPrior?.netIncome && yoyPrior.netIncome > 0
          ? ((q.netIncome - yoyPrior.netIncome) / Math.abs(yoyPrior.netIncome)) * 100
          : null;
      return {
        periodEnd: q.periodEnd,
        revenue: q.revenue,
        revYoy,
        netIncome: q.netIncome,
        niYoy,
      };
    }).reverse();
  }, [dossier.financials.quarterly]);

  const consensusHistory = useMemo(
    () => (dossier.consensus?.history ?? []).slice(0, 4),
    [dossier.consensus?.history],
  );

  return (
    <div className="flex flex-col gap-4">
      <StockChartWorkbench
        symbol={symbol}
        market={market}
        decimals={decimals}
        fallbackBars={dossier.recentBars}
        fallbackCloseOnly
        rowMatch={rowMatch}
        onAskAi={onAskAi}
      />

      {quarterlyRows.length > 0 || consensusHistory.length > 0 ? (
        <section className="aio-card p-4 sm:p-5" aria-label="최근 분기 실적">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
                최근 분기 매출과 순이익
              </h3>
              <p className="mt-0.5 mb-0 text-[11.5px] text-[var(--text-muted)]">
                결산일 기준 최근 최대 4개 분기입니다. 전년 동기 값이 없거나 0 이하면 증감률을 표시하지 않습니다 ({dossier.financials.reportingBasis} · {finCurrency}).
              </p>
            </div>
            {consensusHistory.length > 0 ? (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular">
                <span className="text-[var(--text-muted)]">EPS 서프라이즈:</span>
                {consensusHistory.map((item) => (
                  <StatusBadge
                    key={item.period}
                    tone={
                      item.surprisePct === null
                        ? 'muted'
                        : item.surprisePct >= 0
                          ? 'good'
                          : 'bad'
                    }
                    className="px-1.5 py-0 text-[10.5px]"
                  >
                    {item.period}{' '}
                    {item.surprisePct !== null
                      ? `${item.surprisePct > 0 ? '+' : ''}${formatNumber(item.surprisePct, 1)}%`
                      : '—'}
                  </StatusBadge>
                ))}
              </div>
            ) : null}
          </div>

          {quarterlyRows.length > 0 ? (
            <>
            <dl className="m-0 divide-y divide-[var(--border-subtle)] sm:hidden">
              {quarterlyRows.map(q => (
                <div key={q.periodEnd} className="py-2 tabular text-[12px]">
                  <dt className="font-semibold">{q.periodEnd} 결산</dt>
                  <dd className="m-0 mt-1 grid grid-cols-[auto_1fr_auto] gap-x-3 gap-y-1 text-right">
                    <span className="text-left">매출</span>
                    <strong>{formatCompactMoney(q.revenue, finCurrency)}</strong>
                    <span>전년 대비 <SignedPctText value={q.revYoy} decimals={1} /></span>
                    <span className="text-left">순이익</span>
                    <strong>{formatCompactMoney(q.netIncome, finCurrency)}</strong>
                    <span>전년 대비 <SignedPctText value={q.niYoy} decimals={1} /></span>
                  </dd>
                </div>
              ))}
            </dl>
            <div tabIndex={0} className="hidden overflow-x-auto sm:block">
              <table className="w-full min-w-[560px] border-collapse text-[12.5px] tabular">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] text-left text-[11.5px] text-[var(--text-secondary)]">
                    <th className="whitespace-nowrap py-2 pr-3 font-semibold">결산일</th>
                    <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">매출</th>
                    <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">매출 YoY</th>
                    <th className="whitespace-nowrap px-2 py-2 text-right font-semibold">순이익</th>
                    <th className="whitespace-nowrap py-2 pl-2 text-right font-semibold">순이익 YoY</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {quarterlyRows.map((q) => (
                    <tr key={q.periodEnd} className="hover:bg-[var(--bg-subtle)]/60">
                      <td className="py-2 pr-3 font-semibold text-[var(--text-primary)]">
                        {q.periodEnd}
                      </td>
                      <td className="px-2 py-2 text-right font-medium text-[var(--text-primary)]">
                        {formatCompactMoney(q.revenue, finCurrency)}
                      </td>
                      <td className="px-2 py-2 text-right">
                        <SignedPctText value={q.revYoy} decimals={1} />
                      </td>
                      <td className="px-2 py-2 text-right text-[var(--text-primary)]">
                        {formatCompactMoney(q.netIncome, finCurrency)}
                      </td>
                      <td className="py-2 pl-2 text-right">
                        <SignedPctText value={q.niYoy} decimals={1} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
