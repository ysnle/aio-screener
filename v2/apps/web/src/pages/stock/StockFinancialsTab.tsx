import { EarningsQuality } from './EarningsQuality';
import { EvidenceLens, isListedProduct } from './EvidenceLens';
import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { ScreenerStockRow, StockDossier } from '@aio/contracts';
import { computeAccrualRatio, type ReverseDcfResult } from '@aio/domain';
import { FinancialMetricChart } from '@/components/charts/MiniBarCharts';
import { CompanyResearch } from './CompanyResearch';
import { CompanySnapshot } from './CompanySnapshot';
import { StatusBadge } from '@/components/StatusBadge';
import { formatCompactMoney } from '@/lib/format';
import {
  reverseDcfReasonKo,
  type FundamentalCard,
  type LiveDupontState,
} from './stock-metrics';

interface StockFinancialsTabProps {
  readonly dossier: StockDossier;
  readonly row: ScreenerStockRow | null;
  readonly fundamentalTrio: readonly [FundamentalCard, FundamentalCard, FundamentalCard];
  readonly reverseDcf: ReverseDcfResult | null;
  readonly dupontLive: LiveDupontState | null;
  readonly discountRatePct: number;
  readonly setDiscountRatePct: (v: number) => void;
  readonly terminalGrowthPct: number;
  readonly setTerminalGrowthPct: (v: number) => void;
}

export function StockFinancialsTab({
  dossier,
  row,
  fundamentalTrio,
  reverseDcf,
  dupontLive,
  discountRatePct,
  setDiscountRatePct,
  terminalGrowthPct,
  setTerminalGrowthPct,
}: StockFinancialsTabProps) {
  const [showAnnualTable, setShowAnnualTable] = useState(false);
  const [showFilings, setShowFilings] = useState(false);

  const annualSorted = useMemo(
    () => dossier.financials.annual.slice().sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)),
    [dossier.financials.annual],
  );

  const accrual = useMemo(() => {
    if (dossier.financials.annual.length === 0) return null;
    const latest = dossier.financials.annual[dossier.financials.annual.length - 1]!;
    const prior = dossier.financials.annual.length >= 2 ? dossier.financials.annual[dossier.financials.annual.length - 2] : null;
    return computeAccrualRatio(latest, prior);
  }, [dossier.financials.annual]);

  const finCurrency = dossier.financials.currency;
  const hasAnnual = annualSorted.length > 0;
  const hasDcf = dossier.reverseDcfInputs.state === 'ready';
  const hasDupont = dupontLive?.state === 'ready' || !!accrual;

  return (
    <div className="flex min-w-0 flex-col gap-4" data-public-analysis="">
      <CompanySnapshot dossier={dossier} row={row} cards={fundamentalTrio} />
      {(isListedProduct(dossier) || dossier.research) && <EvidenceLens dossier={dossier} row={row} />}
      {!isListedProduct(dossier) && <EarningsQuality dossier={dossier} />}
      <CompanyResearch key={dossier.symbol} dossier={dossier} financial />
      {dossier.financials.quarterly.length > 1 && (
        <section className="grid grid-cols-1 gap-3 md:grid-cols-2" aria-label="분기별 손익">
          <p className="m-0 text-xs leading-relaxed text-[var(--text-secondary)] md:col-span-2">분기 말 기준 · 4분기에는 연간 실적에서 앞 세 분기를 뺀 값이 포함될 수 있습니다.</p>
          {(['revenue', 'netIncome'] as const).map(field => (
            <FinancialMetricChart key={field} title={field === 'revenue' ? '분기 매출 (USD)' : '분기 순이익 (USD)'}
              unit="money" currency="USD" points={dossier.financials.quarterly.slice(-6).map(p => ({
                label: p.periodEnd.slice(2, 7).replace('-', '.'), value: p[field],
              }))} />
          ))}
        </section>
      )}
      {annualSorted.length > 1 && (
        <section className="grid grid-cols-1 gap-3 md:grid-cols-2">
          <FinancialMetricChart
            title={`매출 (${finCurrency})`}
            unit="money"
            currency={finCurrency}
            points={annualSorted.map((p) => ({ label: p.fiscalLabel, value: p.revenue }))}
          />
          <FinancialMetricChart
            title={`영업이익 (${finCurrency})`}
            unit="money"
            currency={finCurrency}
            points={annualSorted.map((p) => ({ label: p.fiscalLabel, value: p.operatingIncome }))}
          />
          <FinancialMetricChart
            title={`잉여현금흐름 FCF (${finCurrency})`}
            unit="money"
            currency={finCurrency}
            points={annualSorted.map((p) => ({
              label: p.fiscalLabel,
              value: p.operatingCashFlow !== null && p.capex !== null ? p.operatingCashFlow - p.capex : null,
            }))}
          />
          <FinancialMetricChart
            title="순이익률 (%)"
            unit="pct"
            points={annualSorted.map((p) => ({
              label: p.fiscalLabel,
              value: p.revenue && p.revenue > 0 && p.netIncome !== null ? (p.netIncome / p.revenue) * 100 : null,
            }))}
          />
        </section>
      )}

      {/* Reverse DCF + DuPont 3-Factor */}
      {(hasDcf || hasDupont) && <section className={hasDcf && hasDupont ? 'grid grid-cols-1 gap-4 lg:grid-cols-2' : ''}>
        {hasDcf && <div className="aio-card space-y-3 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">역 DCF 시장 기대 성장률</h3>
            <span className="tabular text-[11px] text-[var(--text-muted)]">
              {dossier.reverseDcfInputs.periodEnd ? `기준 ${dossier.reverseDcfInputs.periodEnd}` : ''}
            </span>
          </div>
          {reverseDcf?.state === 'ready' ||
          reverseDcf?.state === 'above_range' ||
          reverseDcf?.state === 'below_range' ||
          reverseDcf?.state === 'rate_below_terminal' ? (
            <div className="grid grid-cols-2 gap-3 text-[12px]">
              <label className="flex flex-col gap-1">
                <span className="flex justify-between text-[var(--text-secondary)]">
                  <span>할인율</span>
                  <span className="tabular font-semibold text-[var(--text-primary)]">{discountRatePct.toFixed(1)}%</span>
                </span>
                <input
                  type="range"
                  min={5}
                  max={16}
                  step={0.5}
                  value={discountRatePct}
                  onChange={(e) => setDiscountRatePct(Number(e.target.value))}
                  className="accent-[var(--accent)]"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="flex justify-between text-[var(--text-secondary)]">
                  <span>영구성장률</span>
                  <span className="tabular font-semibold text-[var(--text-primary)]">{terminalGrowthPct.toFixed(1)}%</span>
                </span>
                <input
                  type="range"
                  min={0.5}
                  max={4.5}
                  step={0.25}
                  value={terminalGrowthPct}
                  onChange={(e) => setTerminalGrowthPct(Number(e.target.value))}
                  className="accent-[var(--accent)]"
                />
              </label>
            </div>
          ) : null}
          <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-3.5">
            {reverseDcf?.state === 'ready' ? (
              <div className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[12px] text-[var(--text-secondary)]">향후 10년 내재 FCF 연평균 성장률</span>
                  <span className="kpi-num text-[24px] font-bold text-[var(--accent)]">
                    {(reverseDcf.impliedGrowth * 100).toFixed(1)}%
                  </span>
                </div>
                {dossier.reverseDcfInputs.revenueCagr !== null ? (
                  <p className="m-0 text-[11.5px] text-[var(--text-secondary)] tabular">
                    과거 매출 CAGR {dossier.reverseDcfInputs.revenueCagr.toFixed(1)}% 대비{' '}
                    {reverseDcf.impliedGrowth * 100 > dossier.reverseDcfInputs.revenueCagr
                      ? '시장이 더 높은 성장을 선반영하고 있습니다.'
                      : '과거 성장 속도보다 보수적인 기대가 반영되어 있습니다.'}
                  </p>
                ) : null}
              </div>
            ) : reverseDcf?.state === 'above_range' ? (
              <span className="text-[13px] font-medium text-[var(--status-warn)]">
                탐색 상한({(reverseDcf.bound * 100).toFixed(0)}%)을 초과하는 높은 기대치가 반영돼 있습니다.
              </span>
            ) : reverseDcf?.state === 'below_range' ? (
              <span className="text-[13px] font-medium text-[var(--text-secondary)]">
                탐색 하한({(reverseDcf.bound * 100).toFixed(0)}%) 미만의 성장률이 반영돼 있습니다.
              </span>
            ) : (
              <span className="text-[13px] text-[var(--text-secondary)]">
                {reverseDcfReasonKo(reverseDcf?.state, reverseDcf && 'reason' in reverseDcf ? reverseDcf.reason : undefined)}
              </span>
            )}
          </div>
        </div>}

        {hasDupont && <div className="aio-card space-y-3 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">{dupontLive?.state === 'ready' ? '듀폰 3요인 분해' : '이익의 현금 전환'}</h3>
            {dupontLive?.periodEnd ? (
              <span className="tabular text-[11px] text-[var(--text-muted)]">기준 {dupontLive.periodEnd}</span>
            ) : null}
          </div>
          {dupontLive && dupontLive.state === 'ready' ? (
            <>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2.5">
                  <div className="text-[11px] text-[var(--text-muted)]">순이익률</div>
                  <div className="kpi-num mt-0.5 text-[16px] font-bold text-[var(--text-primary)]">
                    {dupontLive.netMargin !== null ? `${(dupontLive.netMargin * 100).toFixed(1)}%` : '—'}
                  </div>
                </div>
                <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2.5">
                  <div className="text-[11px] text-[var(--text-muted)]">자산회전율</div>
                  <div className="kpi-num mt-0.5 text-[16px] font-bold text-[var(--text-primary)]">
                    {dupontLive.assetTurnover !== null ? `${dupontLive.assetTurnover.toFixed(2)}x` : '—'}
                  </div>
                </div>
                <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2.5">
                  <div className="text-[11px] text-[var(--text-muted)]">레버리지</div>
                  <div className="kpi-num mt-0.5 text-[16px] font-bold text-[var(--text-primary)]">
                    {dupontLive.equityMultiplier !== null ? `${dupontLive.equityMultiplier.toFixed(2)}x` : '—'}
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2.5 text-[13px]">
                <span className="text-[var(--text-secondary)]">
                  합산 ROE ({dupontLive.basis === 'average' ? '평균 자산' : '기말 자산'})
                </span>
                <span className="kpi-num text-[16px] font-bold text-[var(--accent)]">
                  {dupontLive.roe !== null ? `${(dupontLive.roe * 100).toFixed(1)}%` : '—'}
                </span>
              </div>
              <p className="m-0 text-[11.5px] text-[var(--text-muted)]">
                {(() => {
                  const nm = dupontLive.netMargin ?? 0;
                  const em = dupontLive.equityMultiplier ?? 0;
                  if (nm < 0) return '순이익률이 적자 구간이므로 본업 수익성 회복과 현금흐름 방어를 우선 점검하세요.';
                  if (nm >= 0.2) return '핵심 동력: 높은 순이익률(마진) 중심의 수익 구조입니다.';
                  if (em >= 3.0) return '핵심 동력: 재무 레버리지 기여도가 높으므로 부채 부담을 함께 점검하세요.';
                  return '마진·자산회전율·레버리지의 균형 여부를 전년 대비 추세와 비교하세요.';
                })()}
              </p>
            </>
          ) : null}
          {accrual ? (
            <div className="flex items-center justify-between text-[12px] text-[var(--text-secondary)]">
              <span>Sloan 발생액 비율</span>
              <span className="tabular font-semibold text-[var(--text-primary)]">
                {(accrual.ratio * 100).toFixed(1)}%
              </span>
            </div>
          ) : null}
        </div>}
      </section>}

      {/* Collapsible 5Y Annual Table */}
      {hasAnnual && <section className="aio-card overflow-hidden">
        <button
          type="button"
          aria-expanded={showAnnualTable}
          onClick={() => setShowAnnualTable(!showAnnualTable)}
          className="flex w-full cursor-pointer items-center justify-between border-0 bg-transparent px-4 py-3 text-left text-[14px] font-bold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
        >
          <span>
            연간 재무 원자료 표 ({annualSorted.length}개 기간{dossier.financials.reportingBasis === 'unknown' ? '' : ' · ' + dossier.financials.reportingBasis})
          </span>
          {showAnnualTable ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
        {showAnnualTable ? (
          <div className="overflow-x-auto border-t border-[var(--border-subtle)] p-4">
            <table className="w-full min-w-[640px] border-collapse text-[12px] tabular">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-left text-[var(--text-secondary)]">
                  <th className="py-2 pr-3 font-semibold">항목 ({finCurrency})</th>
                  {annualSorted.map((p) => (
                    <th key={p.periodEnd} className="px-2 py-2 text-right font-semibold">
                      {p.fiscalLabel}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {[
                  { label: '매출', pick: (p: typeof annualSorted[number]) => p.revenue },
                  { label: '매출총이익', pick: (p: typeof annualSorted[number]) => p.grossProfit },
                  { label: '영업이익', pick: (p: typeof annualSorted[number]) => p.operatingIncome },
                  { label: '순이익', pick: (p: typeof annualSorted[number]) => p.netIncome },
                  { label: '영업현금흐름', pick: (p: typeof annualSorted[number]) => p.operatingCashFlow },
                  { label: 'CapEx', pick: (p: typeof annualSorted[number]) => p.capex },
                  { label: '자기자본', pick: (p: typeof annualSorted[number]) => p.equity },
                  { label: '총자산', pick: (p: typeof annualSorted[number]) => p.totalAssets },
                  { label: '현금성 자산', pick: (p: typeof annualSorted[number]) => p.cash },
                  { label: '장기부채', pick: (p: typeof annualSorted[number]) => p.longTermDebt },
                ].filter((metric) => annualSorted.some((p) => metric.pick(p) != null)).map((row) => (
                  <tr key={row.label}>
                    <td className="py-1.5 pr-3 font-medium text-[var(--text-secondary)]">{row.label}</td>
                    {annualSorted.map((p) => (
                      <td key={p.periodEnd} className="px-2 py-1.5 text-right text-[var(--text-primary)]">
                        {formatCompactMoney(row.pick(p), finCurrency)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>}

      {dossier.filings.length > 0 && <section className="aio-card overflow-hidden">
        <button
          type="button"
          aria-expanded={showFilings}
          onClick={() => setShowFilings(!showFilings)}
          className="flex w-full cursor-pointer items-center justify-between border-0 bg-transparent px-4 py-3 text-left text-[14px] font-bold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
        >
          <span>연결된 공시 ({dossier.filings.length}건)</span>
          {showFilings ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
        {showFilings ? (
            <ul className="m-0 flex list-none flex-col divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)] p-0">
              {dossier.filings.map((f) => (
                <li
                  key={f.accession}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-[13px] hover:bg-[var(--bg-subtle)]/60"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge tone="muted">{f.form}</StatusBadge>
                    <span className="tabular text-[var(--text-secondary)]">{f.filedAt}</span>
                    {f.summary ? (
                      <span className="text-[var(--text-primary)]">{f.summary}</span>
                    ) : (
                      <span className="font-mono text-[11.5px] text-[var(--text-muted)]">{f.accession}</span>
                    )}
                  </div>
                  {f.url ? (
                    <a
                      href={f.url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 text-[12px] font-medium text-[var(--accent)] no-underline hover:underline"
                    >
                      SEC 공시 ↗
                    </a>
                  ) : null}
                </li>
              ))}
            </ul>
        ) : null}
      </section>}
    </div>
  );
}
