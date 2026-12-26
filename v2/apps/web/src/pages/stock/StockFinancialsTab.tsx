import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { MarketCode, StockDossier } from '@aio/contracts';
import { computeAccrualRatio, type ReverseDcfResult } from '@aio/domain';
import { FinancialMetricChart } from '@/components/charts/MiniBarCharts';
import { axisStateToTone, StatusBadge } from '@/components/StatusBadge';
import { formatCompactMoney } from '@/lib/format';
import {
  reverseDcfReasonKo,
  type FundamentalCard,
  type LiveDupontState,
  type StockTab,
} from './stock-metrics';

interface StockFinancialsTabProps {
  readonly dossier: StockDossier;
  readonly market: MarketCode;
  readonly fundamentalTrio: readonly [FundamentalCard, FundamentalCard, FundamentalCard];
  readonly reverseDcf: ReverseDcfResult | null;
  readonly dupontLive: LiveDupontState | null;
  readonly discountRatePct: number;
  readonly setDiscountRatePct: (v: number) => void;
  readonly terminalGrowthPct: number;
  readonly setTerminalGrowthPct: (v: number) => void;
  readonly setTab: (tab: StockTab) => void;
}

export function StockFinancialsTab({
  dossier,
  market,
  fundamentalTrio,
  reverseDcf,
  dupontLive,
  discountRatePct,
  setDiscountRatePct,
  terminalGrowthPct,
  setTerminalGrowthPct,
  setTab,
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

  const finCurrency = dossier.financials.currency ?? (market === 'KR' ? 'KRW' : 'USD');

  return (
    <div className="flex flex-col gap-4">
      {/* Full 3-Column Fundamental Verdict Trio */}
      <section className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {fundamentalTrio.map((card) => (
          <div key={card.id} className="aio-card flex items-center justify-between gap-3 p-4">
            <div className="min-w-0">
              <div className="text-[12px] text-[var(--text-secondary)]">{card.title}</div>
              <div className="tabular mt-0.5 truncate text-[18px] font-bold text-[var(--text-primary)]">
                {card.value}
              </div>
            </div>
            <StatusBadge tone={axisStateToTone(card.tone)}>{card.badge}</StatusBadge>
          </div>
        ))}
      </section>

      {/* 2×2 Financial Trend Charts (collapsed cleanly when annual disclosures are absent) */}
      {annualSorted.length === 0 ? (
        <section className="aio-card flex flex-wrap items-center justify-between gap-3 p-5">
          <div className="space-y-1">
            <div className="text-[14px] font-bold text-[var(--text-primary)]">
              연간 재무제표 공시 ({market === 'KR' ? 'K-IFRS · DART' : 'US-GAAP'}) 적재 대기
            </div>
            <p className="m-0 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
              이 종목은 현재 스냅샷에 연간 손익·현금흐름 원자료가 연결되지 않아 매출·영업이익·FCF 추이와 역 DCF 산출을 보류했습니다. 개요 탭의 사업 밸류체인·쟁점과 차트 탭의 기술적 분석을 참고해 주세요.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('overview')}
              className="cursor-pointer rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-[12px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
            >
              개요 &amp; 쟁점 보기
            </button>
            <button
              type="button"
              onClick={() => setTab('chart')}
              className="cursor-pointer rounded-[var(--radius-control)] border border-[var(--accent)] bg-[var(--accent-soft)] px-3 py-1.5 text-[12px] font-semibold text-[var(--accent)] hover:opacity-90"
            >
              차트 분석 보기
            </button>
          </div>
        </section>
      ) : (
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
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="aio-card space-y-3 p-4 sm:p-5">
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
        </div>

        <div className="aio-card space-y-3 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">듀폰 3요인 분해</h3>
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
          ) : (
            <p className="m-0 rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-4 text-[12px] text-[var(--text-secondary)]">
              자기자본·자산 자료가 부족하거나 자본잠식 상태입니다.
            </p>
          )}
          {accrual ? (
            <div className="flex items-center justify-between text-[12px] text-[var(--text-secondary)]">
              <span>Sloan 발생액 비율</span>
              <span className="tabular font-semibold text-[var(--text-primary)]">
                {(accrual.ratio * 100).toFixed(1)}%
              </span>
            </div>
          ) : null}
        </div>
      </section>

      {/* Collapsible 5Y Annual Table */}
      <section className="aio-card overflow-hidden">
        <button
          type="button"
          onClick={() => setShowAnnualTable(!showAnnualTable)}
          className="flex w-full cursor-pointer items-center justify-between border-0 bg-transparent px-4 py-3 text-left text-[14px] font-bold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
        >
          <span>
            연간 재무 원자료 표 ({annualSorted.length}개 기간 · {dossier.financials.reportingBasis})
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
                  { label: '현금성 자산', pick: (p: typeof annualSorted[number]) => p.cash },
                  { label: '장기부채', pick: (p: typeof annualSorted[number]) => p.longTermDebt },
                ].map((row) => (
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
      </section>

      {/* Collapsible SEC Filings */}
      <section className="aio-card overflow-hidden">
        <button
          type="button"
          onClick={() => setShowFilings(!showFilings)}
          className="flex w-full cursor-pointer items-center justify-between border-0 bg-transparent px-4 py-3 text-left text-[14px] font-bold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
        >
          <span>최근 공시 ({dossier.filings.length}건)</span>
          {showFilings ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </button>
        {showFilings ? (
          dossier.filings.length === 0 ? (
            <p className="m-0 border-t border-[var(--border-subtle)] px-4 py-4 text-[12px] text-[var(--text-muted)]">
              연결된 최근 공시 내역이 없습니다.
            </p>
          ) : (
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
          )
        ) : null}
      </section>
    </div>
  );
}
