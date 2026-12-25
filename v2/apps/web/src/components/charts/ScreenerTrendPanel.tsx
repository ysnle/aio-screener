import { useId, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, TrendingUp } from 'lucide-react';
import type { ScreenerTrendOverview, StockTrendRead } from '@aio/domain';
import { SignedPctText, StatusBadge } from '@/components/StatusBadge';
import { TermTip, type TermKey } from '@/components/TermTip';

type BreadthWindow = 63 | 126 | 252;

const WINDOW_OPTIONS: readonly { readonly days: BreadthWindow; readonly label: string }[] = [
  { days: 63, label: '3개월' },
  { days: 126, label: '6개월' },
  { days: 252, label: '12개월' },
];

function fmtSignedPp(v: number | null): string | null {
  if (v === null || !Number.isFinite(v)) return null;
  return `${v > 0 ? '+' : ''}${v.toFixed(1)}%p`;
}

function barFillForTone(tone: 'good' | 'neutral' | 'bad' | 'muted'): string {
  if (tone === 'good') return 'var(--status-good)';
  if (tone === 'bad') return 'var(--status-bad)';
  if (tone === 'neutral') return 'var(--accent)';
  return 'var(--border-strong)';
}

interface ScreenerTrendOverviewPanelProps {
  readonly overview: ScreenerTrendOverview;
  readonly collapsed: boolean;
  readonly onToggleCollapsed: () => void;
}

export function ScreenerTrendOverviewPanel({
  overview,
  collapsed,
  onToggleCollapsed,
}: ScreenerTrendOverviewPanelProps) {
  const [windowDays, setWindowDays] = useState<BreadthWindow>(126);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const gradId = useId().replace(/:/g, '');

  const visibleHistory = useMemo(() => {
    if (overview.historyPoints.length === 0) return [];
    return overview.historyPoints.slice(-windowDays);
  }, [overview.historyPoints, windowDays]);

  const sma50Gauge = overview.gauges.find((g) => g.id === 'sma50');
  const sma200Gauge = overview.gauges.find((g) => g.id === 'sma200');
  const med1w = overview.medians.find((m) => m.id === 'ret1w');
  const med1m = overview.medians.find((m) => m.id === 'ret1m');

  const chartGeometry = useMemo(() => {
    if (visibleHistory.length < 5) return null;
    const W = 440;
    const H = 128;
    const padL = 28;
    const padR = 10;
    const padT = 10;
    const padB = 20;
    const innerW = W - padL - padR;
    const innerH = H - padT - padB;
    const n = visibleHistory.length;
    const xAt = (i: number) => padL + (n === 1 ? innerW / 2 : (i / (n - 1)) * innerW);
    const yPct = (v: number) => padT + innerH - (Math.max(0, Math.min(100, v)) / 100) * innerH;

    const spxVals = visibleHistory.map((p) => p.spx).filter((v): v is number => v !== null);
    const spxMin = spxVals.length > 0 ? Math.min(...spxVals) : 0;
    const spxMax = spxVals.length > 0 ? Math.max(...spxVals) : 1;
    const spxSpan = spxMax - spxMin || 1;
    const ySpx = (v: number) => padT + innerH - ((v - spxMin) / spxSpan) * innerH;

    const buildPath = (pick: (p: (typeof visibleHistory)[number]) => number | null, yFn: (v: number) => number) => {
      let d = '';
      let penDown = false;
      for (let i = 0; i < n; i += 1) {
        const v = pick(visibleHistory[i]!);
        if (v === null) {
          penDown = false;
          continue;
        }
        const x = xAt(i).toFixed(1);
        const y = yFn(v).toFixed(1);
        d += penDown ? ` L${x},${y}` : `M${x},${y}`;
        penDown = true;
      }
      return d;
    };

    const path50 = buildPath((p) => p.breadth50, yPct);
    const path200 = buildPath((p) => p.breadth200, yPct);
    const pathSpx = buildPath((p) => p.spx, ySpx);

    let area50 = '';
    const first50 = visibleHistory.findIndex((p) => p.breadth50 !== null);
    let last50 = -1;
    for (let i = n - 1; i >= 0; i -= 1) {
      if (visibleHistory[i]!.breadth50 !== null) {
        last50 = i;
        break;
      }
    }
    if (path50 && first50 >= 0 && last50 > first50) {
      area50 = `${path50} L${xAt(last50).toFixed(1)},${(padT + innerH).toFixed(1)} L${xAt(first50).toFixed(1)},${(padT + innerH).toFixed(1)} Z`;
    }

    return { W, H, padL, padR, padT, padB, innerW, innerH, xAt, yPct, path50, area50, path200, pathSpx };
  }, [visibleHistory]);

  const activePoint =
    hoverIdx !== null && hoverIdx >= 0 && hoverIdx < visibleHistory.length
      ? visibleHistory[hoverIdx]!
      : visibleHistory[visibleHistory.length - 1] ?? null;

  return (
    <section
      className="shrink-0 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2"
      aria-label="스크리너 변화율 및 추이 요약"
    >
      {/* Compact Always-Visible Header Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-[12px]">
          <span className="inline-flex items-center gap-1 font-bold text-[var(--text-primary)]">
            <TrendingUp className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
            추이 · 변화율 요약
          </span>
          <span className="tabular rounded-[var(--radius-pill)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]">
            50일선 위{' '}
            <strong className="text-[var(--text-primary)]">
              {sma50Gauge?.pct !== null && sma50Gauge?.pct !== undefined ? `${sma50Gauge.pct.toFixed(1)}%` : '—'}
            </strong>
          </span>
          <span className="tabular rounded-[var(--radius-pill)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]">
            200일선 위{' '}
            <strong className="text-[var(--text-primary)]">
              {sma200Gauge?.pct !== null && sma200Gauge?.pct !== undefined ? `${sma200Gauge.pct.toFixed(1)}%` : '—'}
            </strong>
          </span>
          <span className="tabular hidden rounded-[var(--radius-pill)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)] sm:inline-flex sm:items-center sm:gap-1">
            5일 중앙값 <SignedPctText value={med1w?.median ?? null} decimals={1} className="text-[11px] font-semibold" />
          </span>
          <span className="tabular hidden rounded-[var(--radius-pill)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)] md:inline-flex md:items-center sm:gap-1">
            1개월 중앙값 <SignedPctText value={med1m?.median ?? null} decimals={1} className="text-[11px] font-semibold" />
          </span>
          <span className="tabular hidden text-[11px] text-[var(--text-muted)] lg:inline">
            상승 {overview.advancers} · 하락 {overview.decliners}
            {overview.up4Count + overview.down4Count > 0
              ? ` (±4% 이상 +${overview.up4Count} / -${overview.down4Count})`
              : ''}
          </span>
        </div>

        <button
          type="button"
          onClick={onToggleCollapsed}
          aria-expanded={!collapsed}
          className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
        >
          {collapsed ? '추이 패널 펼치기' : '접기'}
          {collapsed ? <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" /> : <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />}
        </button>
      </div>

      {!collapsed ? (
        <div className="mt-2.5 space-y-2.5">
          <div className="grid grid-cols-1 gap-3 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
            {/* Left: MA Breadth Bars + Horizon ROC Medians */}
            <div className="space-y-2.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/55 p-3">
              <div className="space-y-2">
                {overview.gauges.map((g) => {
                  const pct = g.pct ?? 0;
                  const deltaLabel = fmtSignedPp(g.delta1dPp);
                  return (
                    <div key={g.id} className="grid grid-cols-[126px_1fr_92px] items-center gap-2 text-[11.5px]">
                      <span className="truncate font-medium text-[var(--text-secondary)]">{g.label}</span>
                      <div className="relative h-2 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                        <div
                          className="pointer-events-none absolute bottom-0 left-1/2 top-0 z-10 w-[1px] bg-[var(--border-strong)]"
                          aria-hidden="true"
                        />
                        {g.pct !== null ? (
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${Math.max(0, Math.min(100, pct))}%`,
                              backgroundColor: barFillForTone(g.tone),
                              opacity: 0.88,
                            }}
                          />
                        ) : null}
                      </div>
                      <div className="tabular flex items-baseline justify-end gap-1 text-right">
                        <span className="font-bold text-[var(--text-primary)]">
                          {g.pct !== null ? `${g.pct.toFixed(1)}%` : '—'}
                        </span>
                        <span className="text-[10px] text-[var(--text-muted)]">
                          {deltaLabel ?? `${g.above}/${g.total}`}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Multi-Horizon Median ROC Strip */}
              <div className="grid grid-cols-4 gap-1.5 border-t border-[var(--border-subtle)] pt-2">
                {overview.medians.map((m) => (
                  <div
                    key={m.id}
                    className="rounded-[var(--radius-tag)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1.5"
                  >
                    <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                      <span>{m.label} 중앙</span>
                      <span className="tabular">
                        {m.positivePct !== null ? `${Math.round(m.positivePct)}%↑` : '—'}
                      </span>
                    </div>
                    <div className="mt-0.5 text-[12.5px] font-bold">
                      <SignedPctText value={m.median} decimals={1} className="text-[12.5px] font-bold" />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right: Interactive Breadth History SVG (US) or Return Dispersion Summary (KR) */}
            {chartGeometry && activePoint ? (
              <div className="flex flex-col justify-between rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/55 p-3">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 font-semibold text-[var(--text-primary)]">
                      {overview.marketBackdrop?.indexName ?? 'S&P 500'} 시장 폭 추이
                      <TermTip term="breadth" />
                    </span>
                    <span className="tabular text-[var(--text-secondary)]">
                      {activePoint.date}
                    </span>
                    <span className="tabular font-semibold text-[var(--accent)]">
                      50일선 {activePoint.breadth50 !== null ? `${activePoint.breadth50.toFixed(1)}%` : '—'}
                    </span>
                    <span className="tabular text-[var(--text-secondary)]">
                      200일선 {activePoint.breadth200 !== null ? `${activePoint.breadth200.toFixed(1)}%` : '—'}
                    </span>
                    {activePoint.spx !== null ? (
                      <span className="tabular hidden text-[var(--text-muted)] xl:inline">
                        SPX {Math.round(activePoint.spx).toLocaleString('en-US')}
                      </span>
                    ) : null}
                  </div>
                  <div className="inline-flex rounded-[var(--radius-tag)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5">
                    {WINDOW_OPTIONS.map((opt) => (
                      <button
                        key={opt.days}
                        type="button"
                        onClick={() => {
                          setWindowDays(opt.days);
                          setHoverIdx(null);
                        }}
                        className={`cursor-pointer rounded-[3px] border-0 px-1.5 py-0.5 text-[10px] font-semibold ${
                          windowDays === opt.days
                            ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                            : 'bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <svg
                  viewBox={`0 0 ${chartGeometry.W} ${chartGeometry.H}`}
                  className="h-[118px] w-full select-none overflow-visible"
                  role="img"
                  aria-label="S&P 500 50일선·200일선 위 종목 비중 및 지수 추이"
                  onMouseLeave={() => setHoverIdx(null)}
                  onMouseMove={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    if (rect.width <= 0 || rect.height <= 0 || visibleHistory.length < 2) return;
                    const scale = Math.min(rect.width / chartGeometry.W, rect.height / chartGeometry.H);
                    if (!(scale > 0)) return;
                    const offsetX = (rect.width - chartGeometry.W * scale) / 2;
                    const svgX = (e.clientX - rect.left - offsetX) / scale;
                    const frac = Math.max(0, Math.min(1, (svgX - chartGeometry.padL) / chartGeometry.innerW));
                    setHoverIdx(Math.round(frac * (visibleHistory.length - 1)));
                  }}
                >
                  <defs>
                    <linearGradient id={`b50-${gradId}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.22" />
                      <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.02" />
                    </linearGradient>
                  </defs>

                  {[20, 50, 80].map((tick) => {
                    const y = chartGeometry.yPct(tick);
                    return (
                      <g key={tick}>
                        <line
                          x1={chartGeometry.padL}
                          x2={chartGeometry.W - chartGeometry.padR}
                          y1={y}
                          y2={y}
                          stroke="var(--border-subtle)"
                          strokeDasharray={tick === 50 ? '3 3' : undefined}
                          strokeWidth={tick === 50 ? 1 : 0.7}
                        />
                        <text
                          x={chartGeometry.padL - 4}
                          y={y + 3}
                          textAnchor="end"
                          fill="var(--text-muted)"
                          fontSize="9"
                        >
                          {tick}%
                        </text>
                      </g>
                    );
                  })}

                  {chartGeometry.area50 ? (
                    <path d={chartGeometry.area50} fill={`url(#b50-${gradId})`} />
                  ) : null}
                  {chartGeometry.pathSpx ? (
                    <path
                      d={chartGeometry.pathSpx}
                      fill="none"
                      stroke="var(--text-muted)"
                      strokeOpacity="0.45"
                      strokeWidth="1.2"
                      strokeDasharray="2 2"
                    />
                  ) : null}
                  {chartGeometry.path200 ? (
                    <path
                      d={chartGeometry.path200}
                      fill="none"
                      stroke="var(--text-secondary)"
                      strokeOpacity="0.7"
                      strokeWidth="1.3"
                    />
                  ) : null}
                  {chartGeometry.path50 ? (
                    <path
                      d={chartGeometry.path50}
                      fill="none"
                      stroke="var(--accent)"
                      strokeWidth="2"
                    />
                  ) : null}

                  {hoverIdx !== null && visibleHistory[hoverIdx] ? (
                    <g>
                      <line
                        x1={chartGeometry.xAt(hoverIdx)}
                        x2={chartGeometry.xAt(hoverIdx)}
                        y1={chartGeometry.padT}
                        y2={chartGeometry.padT + chartGeometry.innerH}
                        stroke="var(--accent)"
                        strokeOpacity="0.55"
                        strokeDasharray="2 2"
                        strokeWidth="1"
                      />
                      {visibleHistory[hoverIdx]!.breadth50 !== null ? (
                        <circle
                          cx={chartGeometry.xAt(hoverIdx)}
                          cy={chartGeometry.yPct(visibleHistory[hoverIdx]!.breadth50!)}
                          r="3.2"
                          fill="var(--accent)"
                          stroke="var(--bg-surface)"
                          strokeWidth="1.5"
                        />
                      ) : null}
                    </g>
                  ) : null}

                  {/* X-axis endpoints */}
                  <text
                    x={chartGeometry.padL}
                    y={chartGeometry.H - 4}
                    fill="var(--text-muted)"
                    fontSize="9"
                  >
                    {visibleHistory[0]?.date.slice(5)}
                  </text>
                  <text
                    x={chartGeometry.W - chartGeometry.padR}
                    y={chartGeometry.H - 4}
                    textAnchor="end"
                    fill="var(--text-muted)"
                    fontSize="9"
                  >
                    {visibleHistory[visibleHistory.length - 1]?.date.slice(5)}
                  </text>
                </svg>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[var(--text-muted)]">
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <span className="inline-block h-[2px] w-3 bg-[var(--accent)]" />
                      50일선 위 %
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="inline-block h-[2px] w-3 bg-[var(--text-secondary)] opacity-70" />
                      200일선 위 %
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="inline-block h-[2px] w-3 border-t border-dashed border-[var(--text-muted)]" />
                      S&P 500
                    </span>
                  </div>
                  {overview.marketBackdrop?.range12m ? (
                    <span className="tabular">
                      12개월 50일선 범위 {overview.marketBackdrop.range12m.min.toFixed(1)}%–
                      {overview.marketBackdrop.range12m.max.toFixed(1)}%
                    </span>
                  ) : null}
                </div>
              </div>
            ) : (
              <div className="flex flex-col justify-center rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/55 p-3 text-[12px] text-[var(--text-secondary)]">
                <div className="mb-1.5 font-semibold text-[var(--text-primary)]">
                  {overview.market === 'KR' ? '한국 종목군 직전 세션 등락 분포' : '직전 세션 등락 분포'}
                </div>
                <div className="grid grid-cols-2 gap-2 tabular">
                  <div className="rounded-[var(--radius-tag)] bg-[var(--bg-surface)] px-2.5 py-2">
                    <div className="text-[10.5px] text-[var(--text-muted)]">상승 / 하락 종목</div>
                    <div className="mt-0.5 text-[14px] font-bold text-[var(--text-primary)]">
                      {overview.advancers} / {overview.decliners}
                    </div>
                  </div>
                  <div className="rounded-[var(--radius-tag)] bg-[var(--bg-surface)] px-2.5 py-2">
                    <div className="text-[10.5px] text-[var(--text-muted)]">일간 ±4% 이상</div>
                    <div className="mt-0.5 text-[14px] font-bold text-[var(--text-primary)]">
                      +{overview.up4Count} / -{overview.down4Count}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Concise Factual Analytical Reading */}
          <div className="flex items-start gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/75 px-3 py-1.5 text-[11.5px] leading-relaxed text-[var(--text-primary)]">
            <span className="mt-0.5 shrink-0 rounded-[var(--radius-tag)] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent)]">
              핵심 해석
            </span>
            <span>{overview.reading}</span>
          </div>
        </div>
      ) : null}
    </section>
  );
}

interface StockTrendInspectorSectionProps {
  readonly trend: StockTrendRead;
}

export function StockTrendInspectorSection({ trend }: StockTrendInspectorSectionProps) {
  const [hoverBarIdx, setHoverBarIdx] = useState<number | null>(null);
  const gradId = useId().replace(/:/g, '');

  const maxAbsRoc = useMemo(() => {
    const vals = trend.rocBars
      .map((b) => (b.value !== null ? Math.abs(b.value) : 0))
      .filter((v) => v > 0);
    return Math.max(8, ...vals);
  }, [trend.rocBars]);

  const trailGeom = useMemo(() => {
    if (trend.trail.length < 2) return null;
    const W = 340;
    const H = 114;
    const padL = 6;
    const padR = 6;
    const padT = 8;
    const splitY = 64; // top cumulative line, bottom daily bars
    const bottomY = 104;
    const innerW = W - padL - padR;
    const n = trend.trail.length;

    const cumVals = trend.trail.map((p) => p.cumPct);
    const cumMin = Math.min(0, ...cumVals);
    const cumMax = Math.max(0, ...cumVals);
    const cumSpan = cumMax - cumMin || 1;
    const yCum = (v: number) => padT + ((cumMax - v) / cumSpan) * (splitY - padT - 6);
    const yZeroCum = yCum(0);

    const maxAbsDaily = Math.max(2, ...trend.trail.map((p) => Math.abs(p.dailyPct)));
    const barHalfH = (bottomY - splitY - 6) / 2;
    const barMidY = splitY + 3 + barHalfH;

    const stepW = innerW / n;
    const xCenter = (i: number) => padL + stepW * i + stepW / 2;

    const linePath = trend.trail
      .map((p, i) => `${i === 0 ? 'M' : 'L'}${xCenter(i).toFixed(1)},${yCum(p.cumPct).toFixed(1)}`)
      .join(' ');
    const areaPath = `${linePath} L${xCenter(n - 1).toFixed(1)},${yZeroCum.toFixed(1)} L${xCenter(0).toFixed(1)},${yZeroCum.toFixed(1)} Z`;

    const netPositive = (trend.trail[n - 1]?.cumPct ?? 0) >= 0;

    return {
      W,
      H,
      stepW,
      xCenter,
      yCum,
      yZeroCum,
      barMidY,
      barHalfH,
      maxAbsDaily,
      linePath,
      areaPath,
      netPositive,
    };
  }, [trend.trail]);

  const activeTrailPoint =
    hoverBarIdx !== null && hoverBarIdx >= 0 && hoverBarIdx < trend.trail.length
      ? trend.trail[hoverBarIdx]!
      : trend.trail[trend.trail.length - 1] ?? null;

  const badgeTone =
    trend.alignmentTone === 'good'
      ? 'good'
      : trend.alignmentTone === 'bad'
        ? 'bad'
        : trend.alignmentTone === 'warn'
          ? 'warn'
          : 'muted';

  return (
    <section className="space-y-3" aria-label="종목 변화율 및 20일 추이">
      <div className="flex items-center justify-between gap-2">
        <h3 className="m-0 text-[13px] font-bold text-[var(--text-primary)]">변화율 · 추이 분석</h3>
        <StatusBadge tone={badgeTone} className="px-2 py-0.5 text-[10.5px]">
          {trend.alignmentLabel}
        </StatusBadge>
      </div>

      {/* Multi-Horizon Diverging ROC Bars */}
      <div className="space-y-1.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/55 p-3">
        <div className="text-[11px] font-semibold text-[var(--text-secondary)]">기간별 수익률 변화</div>
        {trend.rocBars.map((bar) => {
          const valid = bar.value !== null && Number.isFinite(bar.value);
          const rawVal = valid ? bar.value! : 0;
          const isZero = valid && Math.abs(rawVal) < 1e-6;
          const pctWidth = valid && !isZero ? Math.min(100, (Math.abs(rawVal) / maxAbsRoc) * 100) : 0;
          const halfW = isZero ? 0 : Math.max(1.5, pctWidth / 2);
          const isUp = valid && rawVal > 0;
          return (
            <div key={bar.id} className="grid grid-cols-[44px_1fr_54px] items-center gap-2 text-[11.5px]">
              <span className="font-medium text-[var(--text-secondary)]">{bar.label}</span>
              <div className="relative flex h-2 items-center overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                <div className="pointer-events-none absolute bottom-0 left-1/2 top-0 w-[1px] bg-[var(--border-strong)]" />
                {valid && !isZero ? (
                  <div
                    className="absolute bottom-0 top-0 rounded-full"
                    style={{
                      left: isUp ? '50%' : `${Math.max(0, 50 - halfW)}%`,
                      width: `${Math.min(50, halfW)}%`,
                      backgroundColor: isUp ? 'var(--dir-up)' : 'var(--dir-down)',
                      opacity: 0.85,
                    }}
                  />
                ) : null}
              </div>
              <span className="tabular text-right font-semibold">
                <SignedPctText value={bar.value} decimals={1} className="text-[11.5px]" />
              </span>
            </div>
          );
        })}
      </div>

      {/* 20-Session Cumulative + Daily Return Trail */}
      <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/55 p-3">
        <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px]">
          <span className="font-semibold text-[var(--text-secondary)]">
            최근 {trend.trailStats?.sessionCount ?? 20}거래일 누적·일간 추이
          </span>
          {activeTrailPoint ? (
            <span className="tabular flex items-center gap-1.5 text-[10.5px] text-[var(--text-secondary)]">
              <span>{activeTrailPoint.date ? activeTrailPoint.date.slice(5) : `D${activeTrailPoint.index + 1}`}</span>
              <SignedPctText value={activeTrailPoint.dailyPct} decimals={2} className="text-[10.5px] font-semibold" />
              <span className="text-[var(--text-muted)]">
                (누적 {activeTrailPoint.cumPct > 0 ? '+' : ''}
                {activeTrailPoint.cumPct.toFixed(1)}%)
              </span>
            </span>
          ) : null}
        </div>

        {trailGeom ? (
          <>
            <svg
              viewBox={`0 0 ${trailGeom.W} ${trailGeom.H}`}
              className="h-[108px] w-full select-none"
              role="img"
              aria-label={`${trend.symbol} 최근 ${trend.trail.length}거래일 누적 및 일간 수익률 차트`}
              onMouseLeave={() => setHoverBarIdx(null)}
            >
              <defs>
                <linearGradient id={`tr-${gradId}`} x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor={trailGeom.netPositive ? 'var(--dir-up)' : 'var(--dir-down)'}
                    stopOpacity="0.22"
                  />
                  <stop
                    offset="100%"
                    stopColor={trailGeom.netPositive ? 'var(--dir-up)' : 'var(--dir-down)'}
                    stopOpacity="0.02"
                  />
                </linearGradient>
              </defs>

              {/* Zero line for cumulative curve */}
              <line
                x1={6}
                x2={trailGeom.W - 6}
                y1={trailGeom.yZeroCum}
                y2={trailGeom.yZeroCum}
                stroke="var(--border-strong)"
                strokeDasharray="2 2"
                strokeWidth="0.9"
              />
              <path d={trailGeom.areaPath} fill={`url(#tr-${gradId})`} />
              <path
                d={trailGeom.linePath}
                fill="none"
                stroke={trailGeom.netPositive ? 'var(--dir-up)' : 'var(--dir-down)'}
                strokeWidth="1.8"
              />

              {/* Zero line for daily bars */}
              <line
                x1={6}
                x2={trailGeom.W - 6}
                y1={trailGeom.barMidY}
                y2={trailGeom.barMidY}
                stroke="var(--border-subtle)"
                strokeWidth="0.8"
              />

              {trend.trail.map((pt, idx) => {
                const isZeroDay = Math.abs(pt.dailyPct) < 1e-6;
                const barH = isZeroDay ? 1 : Math.max(1.5, (Math.abs(pt.dailyPct) / trailGeom.maxAbsDaily) * trailGeom.barHalfH);
                const y = pt.dailyPct > 0 ? trailGeom.barMidY - barH : pt.dailyPct < 0 ? trailGeom.barMidY : trailGeom.barMidY - 0.5;
                const x = trailGeom.xCenter(idx) - Math.max(2, trailGeom.stepW * 0.34);
                const w = Math.max(4, trailGeom.stepW * 0.68);
                const isHover = hoverBarIdx === idx;
                return (
                  <g key={pt.index} onMouseEnter={() => setHoverBarIdx(idx)}>
                    <rect
                      x={trailGeom.xCenter(idx) - trailGeom.stepW / 2}
                      y={0}
                      width={trailGeom.stepW}
                      height={trailGeom.H}
                      fill="transparent"
                    />
                    {isHover ? (
                      <line
                        x1={trailGeom.xCenter(idx)}
                        x2={trailGeom.xCenter(idx)}
                        y1={6}
                        y2={trailGeom.H - 6}
                        stroke="var(--accent)"
                        strokeOpacity="0.45"
                        strokeDasharray="2 2"
                        strokeWidth="1"
                      />
                    ) : null}
                    <rect
                      x={x}
                      y={y}
                      width={w}
                      height={barH}
                      rx={1.2}
                      fill={isZeroDay ? 'var(--dir-flat)' : pt.dailyPct > 0 ? 'var(--dir-up)' : 'var(--dir-down)'}
                      opacity={isHover ? 1 : 0.72}
                    />
                    {isHover ? (
                      <circle
                        cx={trailGeom.xCenter(idx)}
                        cy={trailGeom.yCum(pt.cumPct)}
                        r="3"
                        fill={trailGeom.netPositive ? 'var(--dir-up)' : 'var(--dir-down)'}
                        stroke="var(--bg-surface)"
                        strokeWidth="1.4"
                      />
                    ) : null}
                  </g>
                );
              })}
            </svg>

            {trend.trailStats ? (
              <div className="mt-1 flex flex-wrap items-center justify-between gap-1 text-[10.5px] tabular text-[var(--text-muted)]">
                <span>
                  누적{' '}
                  <strong className="text-[var(--text-primary)]">
                    {trend.trailStats.netPct > 0 ? '+' : ''}
                    {trend.trailStats.netPct.toFixed(1)}%
                  </strong>
                </span>
                <span>
                  상승 {trend.trailStats.upDays}일 · 하락 {trend.trailStats.downDays}일
                </span>
                <span>최대낙폭 {trend.trailStats.maxDrawdownPct.toFixed(1)}%</span>
              </div>
            ) : null}
          </>
        ) : (
          <p className="m-0 py-3 text-center text-[11.5px] text-[var(--text-muted)]">
            20거래일 일별 수익률 시계열은 스냅샷 재생성 후 표시됩니다.
          </p>
        )}
      </div>

      {/* Key Metric Shift Pills */}
      <div className="grid grid-cols-2 gap-1.5">
        {trend.shifts.map((s) => {
          const tipKey: TermKey | null =
            s.id === 'vs50' || s.id === 'vs200' || s.id === 'rsi' || s.id === 'rvol' ? s.id : null;
          return (
            <div
              key={s.id}
              className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 px-2.5 py-1.5"
            >
              <div className="flex items-center justify-between gap-1 text-[10px] text-[var(--text-muted)]">
                <span className="inline-flex items-center gap-0.5">
                  {s.label}
                  {tipKey ? <TermTip term={tipKey} align={s.id === 'vs200' || s.id === 'rvol' ? 'right' : 'left'} /> : null}
                </span>
                {s.deltaText ? <span className="tabular font-medium text-[var(--text-secondary)]">{s.deltaText}</span> : null}
              </div>
              <div className="tabular mt-0.5 text-[13px] font-bold text-[var(--text-primary)]">{s.valueText}</div>
            </div>
          );
        })}
      </div>

      {/* Concise Factual Analytical Reading */}
      <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/80 px-3 py-2 text-[11.5px] leading-relaxed text-[var(--text-primary)]">
        <div className="mb-0.5 text-[10px] font-bold text-[var(--accent)]">핵심 해석</div>
        <p className="m-0">{trend.reading}</p>
      </div>
    </section>
  );
}
