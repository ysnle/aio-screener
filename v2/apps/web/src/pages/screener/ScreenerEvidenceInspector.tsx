import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  GitCompareArrows,
  HelpCircle,
  Star,
  X,
  XCircle,
} from 'lucide-react';
import type { AdmissionState } from '@aio/contracts';
import type { StockTrendRead } from '@aio/domain';
import { FactorBar } from '@/components/charts/MiniBarCharts';
import { StockTrendInspectorSection } from '@/components/charts/ScreenerTrendPanel';
import { axisStateToTone, SignedPctText, StatusBadge } from '@/components/StatusBadge';
import {
  CAUTION_FLAG_DESC_KO,
  CAUTION_FLAG_KO,
  FACTOR_NAME_KO,
  formatCompactMoney,
  formatNumber,
  formatPct,
  formatPrice,
  sectorLabelKo,
} from '@/lib/format';
import { describeConditionNode } from '@/lib/screener-presets';
import type { JoinedScreenerRow } from './screener-columns';

interface ScreenerEvidenceInspectorProps {
  readonly entry: JoinedScreenerRow;
  readonly stockTrend: StockTrendRead | null;
  readonly isWatched: boolean;
  readonly heldQty?: number;
  readonly onToggleWatch: (symbol: string) => void;
  readonly onOpenWorkspace?: (symbol: string) => void;
  readonly onOpenCompare: (symbol: string) => void;
  readonly onOpenThesis: (symbol: string) => void;
  readonly onClose: () => void;
  readonly onAskAi?: (section?: string, prompt?: string) => void;
}

function verdictIcon(v: AdmissionState) {
  if (v === 'pass') return <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--status-good)]" />;
  if (v === 'fail') return <XCircle className="h-3.5 w-3.5 shrink-0 text-[var(--status-bad)]" />;
  return <HelpCircle className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />;
}

export function ScreenerEvidenceInspector({
  entry,
  stockTrend,
  isWatched,
  heldQty = 0,
  onToggleWatch,
  onOpenWorkspace,
  onOpenCompare,
  onOpenThesis,
  onClose,
  onAskAi,
}: ScreenerEvidenceInspectorProps) {
  const { stock, evaluation } = entry;
  const summaryParts: string[] = [];
  if (stock.rankPercentile !== null) summaryParts.push(`팩터 상위 ${Math.max(1, 100 - Math.round(stock.rankPercentile))}%`);
  if (stock.vs50 !== null) summaryParts.push(`50일선 ${stock.vs50 >= 0 ? '위' : '아래'}(${stock.vs50 > 0 ? '+' : ''}${stock.vs50.toFixed(1)}%)`);
  if (stock.opMargin !== null) summaryParts.push(`영업이익률 ${stock.opMargin.toFixed(1)}%`);
  if (stock.cautionFlags.length > 0) summaryParts.push(`주의 ${stock.cautionFlags.length}건`);
  const peVal = stock.pe ?? stock.fpe;

  return (
    <>
      <div
        className="fixed inset-0 z-40 bg-black/30 xl:hidden"
        onClick={onClose}
        aria-hidden="true"
      />
      <aside
        className="aio-scroll flex w-full max-w-[400px] shrink-0 flex-col overflow-y-auto border-l border-[var(--border-subtle)] bg-[var(--bg-surface)] max-xl:fixed max-xl:bottom-0 max-xl:right-0 max-xl:top-0 max-xl:z-50 max-xl:shadow-[var(--shadow-popover)] max-md:inset-0 max-md:max-w-none max-md:border-l-0"
        aria-label="종목 근거 인스펙터"
      >
        {/* Sticky Top Bar with ALWAYS-VISIBLE Workspace CTA */}
        <div className="sticky top-0 z-10 flex flex-col gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="font-mono text-[18px] font-bold text-[var(--text-primary)]">
                  {stock.symbol}
                </span>
                <StatusBadge tone={axisStateToTone(evaluation.state)}>
                  {evaluation.state === 'pass'
                    ? '통과'
                    : evaluation.state === 'fail'
                      ? '제외'
                      : '자료부족'}
                </StatusBadge>
                {heldQty > 0 ? (
                  <StatusBadge tone="accent" className="px-1.5 py-0 text-[10.5px]">
                    보유 {heldQty.toLocaleString('en-US')}주
                  </StatusBadge>
                ) : null}
              </div>
              <p className="m-0 truncate text-[12px] text-[var(--text-secondary)]">
                {stock.name !== stock.symbol ? stock.name : ''}
                {stock.sector
                  ? `${stock.name !== stock.symbol ? ' · ' : ''}${sectorLabelKo(stock.sector)}`
                  : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="인스펙터 닫기"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="kpi-num text-[22px] font-bold text-[var(--text-primary)]">
              {formatPrice(stock.price, stock.market)}
            </span>
            <div className="flex items-center gap-3">
              <SignedPctText value={stock.ret1d} className="text-[14px] font-semibold" />
              <span className="tabular text-[12px] text-[var(--text-secondary)]">
                시총 {formatCompactMoney(stock.mcap, stock.market === 'KR' ? 'KRW' : 'USD')}
              </span>
            </div>
          </div>

          <Link
            to={`/stock/${encodeURIComponent(stock.symbol)}`}
            state={{ from: '/screener' }}
            onClick={() => onOpenWorkspace?.(stock.symbol)}
            className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--accent)] px-3 text-[13px] font-semibold text-[var(--accent-ink)] no-underline hover:bg-[var(--accent-hover)]"
          >
            종목 워크스페이스 열기
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </Link>

          {/* Deterministic 1-line Stock Interpretation */}
          <div className="flex items-start justify-between gap-2 rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-2.5 py-2 text-[11.5px] leading-snug text-[var(--text-secondary)]">
            <span>{summaryParts.length > 0 ? summaryParts.join(' · ') : '핵심 지표 확인 대기'}</span>
            {onAskAi ? (
              <button
                type="button"
                onClick={() =>
                  onAskAi(undefined, `${stock.symbol}의 현재 팩터 강점과 주의해야 할 반증 포인트를 설명해 줘`)
                }
                className="shrink-0 cursor-pointer border-0 bg-transparent p-0 text-[11px] font-semibold text-[var(--accent)] hover:underline"
              >
                AI 해설
              </button>
            ) : null}
          </div>
        </div>

        <div className="space-y-4 p-4">
          {/* Rate-of-Change, 20-Session Trajectory & Concise Analytical Reading */}
          {stockTrend ? <StockTrendInspectorSection trend={stockTrend} /> : null}

          {/* 6-Factor Breakdown Bars */}
          <section>
            <div className="mb-2 flex items-center justify-between">
              <h3 className="m-0 text-[13px] font-bold text-[var(--text-primary)]">6팩터 상대 점수</h3>
              <span className="tabular text-[12px] font-semibold text-[var(--text-secondary)]">
                종합 {stock.rankPercentile !== null ? `${Math.round(stock.rankPercentile)}백분위` : '산출 불가'}
              </span>
            </div>
            <div className="space-y-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/50 p-3">
              {(['momentum', 'trend', 'lowvol', 'value', 'quality', 'kalman'] as const).map((k) => (
                <FactorBar
                  key={k}
                  label={FACTOR_NAME_KO[k] ?? k}
                  value={stock.factorScores[k]}
                />
              ))}
            </div>
          </section>

          {/* Exact Leaf-by-Leaf Condition Trace */}
          <section>
            <h3 className="mb-2 m-0 text-[13px] font-bold text-[var(--text-primary)]">조건별 판정 근거</h3>
            {evaluation.trace.length === 0 ? (
              <p className="m-0 rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-3 py-2 text-[12px] text-[var(--text-secondary)]">
                적용된 조건이 없습니다.
              </p>
            ) : (
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                {evaluation.trace.map((leaf, i) => (
                  <li
                    key={`${leaf.field}-${i}`}
                    className="flex items-start justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] px-2.5 py-2 text-[12px]"
                  >
                    <div className="flex min-w-0 items-start gap-1.5">
                      {verdictIcon(leaf.verdict)}
                      <span className="text-[var(--text-primary)]">
                        {describeConditionNode(leaf)}
                      </span>
                    </div>
                    <span className="tabular shrink-0 font-semibold text-[var(--text-secondary)]">
                      {typeof leaf.actualValue === 'number'
                        ? formatNumber(leaf.actualValue, 1)
                        : leaf.actualValue === null
                          ? '결측'
                          : String(leaf.actualValue)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Quick Actions */}
          <div className="grid grid-cols-3 gap-2 border-t border-[var(--border-subtle)] pt-3">
            <button
              type="button"
              onClick={() => onToggleWatch(stock.symbol)}
              className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-2 text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
            >
              <Star
                className={`h-3.5 w-3.5 ${isWatched ? 'fill-[var(--status-warn)] text-[var(--status-warn)]' : ''}`}
              />
              관심
            </button>
            <button
              type="button"
              onClick={() => onOpenCompare(stock.symbol)}
              className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-2 text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
            >
              <GitCompareArrows className="h-3.5 w-3.5" />
              비교
            </button>
            <button
              type="button"
              onClick={() => onOpenThesis(stock.symbol)}
              className="inline-flex cursor-pointer items-center justify-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-2 text-[12px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
            >
              논지
            </button>
          </div>

          {/* 2×4 Core Metric Summary Grid */}
          <section className="border-t border-[var(--border-subtle)] pt-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <h3 className="m-0 text-[13px] font-bold text-[var(--text-primary)]">핵심 지표 요약</h3>
              {stock.fundamentalPeriodEnd ? (
                <span className="tabular text-[10.5px] text-[var(--text-muted)]">
                  재무 {stock.fundamentalPeriodEnd} 기준
                </span>
              ) : null}
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[
                {
                  label: '52주 위치',
                  node: stock.range52 !== null ? `${Math.round(stock.range52)}%` : '—',
                },
                {
                  label: '50일선 대비',
                  node: <SignedPctText value={stock.vs50} decimals={1} className="text-[13px]" />,
                },
                {
                  label: '200일선 대비',
                  node: <SignedPctText value={stock.vs200} decimals={1} className="text-[13px]" />,
                },
                {
                  label: 'P/E',
                  node: peVal !== null ? `${peVal.toFixed(1)}x` : '—',
                },
                {
                  label: '영업이익률',
                  node: formatPct(stock.opMargin, 1),
                },
                {
                  label: '순이익률',
                  node: formatPct(stock.netMargin, 1),
                },
                {
                  label: 'ROE',
                  node: formatPct(stock.roe, 1),
                },
                {
                  label: '매출성장률',
                  node: <SignedPctText value={stock.revGrowth} decimals={1} className="text-[13px]" />,
                },
              ].map((item) => (
                <div
                  key={item.label}
                  className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/75 px-3 py-2"
                >
                  <div className="text-[10.5px] font-medium text-[var(--text-muted)]">{item.label}</div>
                  <div className="tabular mt-0.5 text-[13.5px] font-bold text-[var(--text-primary)]">{item.node}</div>
                </div>
              ))}
            </div>
          </section>

          {/* Caution Flags Explainer Card */}
          {stock.cautionFlags.length > 0 ? (
            <section className="rounded-[var(--radius-control)] border border-[var(--status-warn-border)] bg-[var(--status-warn-bg)] p-3">
              <div className="mb-1.5 flex items-center gap-1.5 text-[12px] font-bold text-[var(--status-warn)]">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                주의 표시 해설 ({stock.cautionFlags.length}건)
              </div>
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[11.5px] leading-snug text-[var(--text-primary)]">
                {stock.cautionFlags.map((flag) => (
                  <li key={flag} className="space-y-0.5">
                    <div className="font-semibold text-[var(--status-warn)]">
                      {CAUTION_FLAG_KO[flag] ?? flag}
                    </div>
                    {CAUTION_FLAG_DESC_KO[flag] ? (
                      <div className="text-[var(--text-secondary)]">{CAUTION_FLAG_DESC_KO[flag]}</div>
                    ) : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </aside>
    </>
  );
}
