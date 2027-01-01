import { useMemo, useState } from 'react';
import { Activity, ArrowRight, GitCompare } from 'lucide-react';
import type { ColumnarHistory, IsoDay } from '@aio/contracts';
import {
  computeCrossAssetCorrelations,
  computeLaggedRollingCorrelationSeries,
  computeRollingCorrelationSeries,
  describeCorrelationPair,
  type CorrelationCell,
  type LaggedTransmissionItem,
  type RollingCorrelationPoint,
} from '@aio/domain';
import { readableInk } from '@/lib/contrast';
import { useVaultStore } from '@/store/vault';
import { StatusBadge } from '@/components/StatusBadge';

interface CrossAssetCorrelationMatrixProps {
  readonly history: ColumnarHistory | null;
  readonly through: IsoDay;
}

type MatrixViewMode = 'r60' | 'r252' | 'delta';

function cellColor(value: number | null, mode: MatrixViewMode, theme: 'light' | 'dark'): { bg: string; ink: string } {
  if (value === null) {
    return {
      bg: theme === 'dark' ? '#1c2633' : '#f1f5f9',
      ink: theme === 'dark' ? '#94a3b8' : '#475569',
    };
  }
  const abs = Math.abs(value);
  const scale = mode === 'delta' ? 0.65 : 1;
  const norm = Math.min(1, abs / scale);
  if (norm < 0.14) {
    return {
      bg: theme === 'dark' ? '#243040' : '#f3f6f8',
      ink: theme === 'dark' ? '#cbd5e1' : '#334155',
    };
  }
  const level = norm >= 0.72 ? 3 : norm >= 0.48 ? 2 : norm >= 0.28 ? 1 : 0;
  const posPalette =
    theme === 'dark'
      ? ['#164e4d', '#116964', '#0d827a', '#0f9b90']
      : ['#cceae6', '#86d1c6', '#2fa193', '#0e746a'];
  const negPalette =
    theme === 'dark'
      ? ['#5c262b', '#862830', '#ad2732', '#cf303d']
      : ['#f7d4d7', '#ea9aa1', '#d15a64', '#a82231'];
  const bg = (value > 0 ? posPalette : negPalette)[level]!;
  return { bg, ink: readableInk(bg) };
}

function fmtCorr(val: number | null, signed = true): string {
  if (val === null) return '—';
  if (Math.abs(val) < 0.005) return '0.00';
  const sign = signed && val > 0 ? '+' : '';
  return `${sign}${val.toFixed(2)}`;
}

const MODE_LABEL_KO: Readonly<Record<MatrixViewMode, string>> = {
  r60: '60일 상관계수',
  r252: '1년 기준선 상관계수',
  delta: '1년 대비 구조 변화',
};

function RollingCorrelationSparkline({
  points,
  r252,
  pairLabel,
  isLag = false,
}: {
  readonly points: readonly RollingCorrelationPoint[];
  readonly r252: number | null;
  readonly pairLabel: string;
  readonly isLag?: boolean;
}) {
  if (points.length < 5) return null;
  const w = 720;
  const h = 104;
  const padL = 34;
  const padR = 54;
  const padT = 10;
  const padB = 14;
  const innerW = w - padL - padR;
  const innerH = h - padT - padB;
  const toX = (idx: number) => padL + (idx / (points.length - 1)) * innerW;
  const toY = (val: number) => padT + ((1 - Math.max(-1, Math.min(1, val))) / 2) * innerH;

  const polyline = points.map((p, i) => `${toX(i).toFixed(1)},${toY(p.value).toFixed(1)}`).join(' ');
  const first = points[0]!;
  const last = points[points.length - 1]!;
  let minVal = last.value;
  let maxVal = last.value;
  for (const p of points) {
    if (p.value < minVal) minVal = p.value;
    if (p.value > maxVal) maxVal = p.value;
  }
  const zeroY = toY(0);
  const baseY = r252 !== null ? toY(r252) : null;
  const lastX = toX(points.length - 1);
  const lastY = toY(last.value);
  const areaPath = `M ${toX(0).toFixed(1)} ${zeroY.toFixed(1)} L ${points
    .map((p, i) => `${toX(i).toFixed(1)} ${toY(p.value).toFixed(1)}`)
    .join(' L ')} L ${lastX.toFixed(1)} ${zeroY.toFixed(1)} Z`;

  return (
    <div className="mt-2.5 border-t border-[var(--border-subtle)]/80 pt-2.5">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--text-muted)] tabular">
        <span className="font-semibold text-[var(--text-secondary)]">
          {isLag ? '1거래일 시차 60일 이동 상관계수 추이' : '60일 이동 상관계수 추이'} ({points.length}개 구간)
        </span>
        <span>
          {first.date.slice(5)} → {last.date.slice(5)} · 범위 {fmtCorr(minVal)} ~ {fmtCorr(maxVal)}
          {r252 !== null ? ` · 주황 점선 1년 ${fmtCorr(r252)}` : ''}
        </span>
      </div>
      <svg
        viewBox={`0 0 ${w} ${h}`}
        className="h-[96px] w-full"
        role="img"
        aria-label="60일 이동 상관계수 추이"
      >
        <title>{`${pairLabel} 60일 이동 상관계수 추이 (${first.date} ~ ${last.date})`}</title>
        {/* Y-axis ticks (+1, 0, -1) */}
        {[1, 0, -1].map((tick) => {
          const y = toY(tick);
          return (
            <g key={tick}>
              <line
                x1={padL}
                y1={y}
                x2={w - padR}
                y2={y}
                stroke={tick === 0 ? 'var(--border-strong)' : 'var(--border-subtle)'}
                strokeWidth={tick === 0 ? 1.1 : 0.8}
                strokeDasharray={tick === 0 ? '3 3' : undefined}
              />
              <text
                x={padL - 5}
                y={y + 3.5}
                textAnchor="end"
                fontSize={9.5}
                fill="var(--text-muted)"
                className="tabular"
              >
                {tick > 0 ? '+1.0' : tick < 0 ? '-1.0' : '0.0'}
              </text>
            </g>
          );
        })}
        {/* Subtle area fill against 0 axis */}
        <path d={areaPath} fill="var(--accent)" fillOpacity={0.09} />
        {/* 252-day baseline reference */}
        {baseY !== null ? (
          <line
            x1={padL}
            y1={baseY}
            x2={w - padR}
            y2={baseY}
            stroke="var(--status-warn)"
            strokeWidth={1.1}
            strokeDasharray="4 3"
            opacity={0.85}
          />
        ) : null}
        <polyline
          fill="none"
          stroke="var(--accent)"
          strokeWidth={2}
          strokeLinejoin="round"
          strokeLinecap="round"
          points={polyline}
        />
        <circle
          cx={lastX}
          cy={lastY}
          r={3.8}
          fill="var(--accent)"
          stroke="var(--bg-surface)"
          strokeWidth={1.5}
        />
        <text
          x={lastX + 7}
          y={Math.max(14, Math.min(h - 6, lastY + 3.5))}
          textAnchor="start"
          fontSize={11}
          fontWeight={700}
          fill="var(--accent)"
          className="tabular"
        >
          {fmtCorr(last.value)}
        </text>
      </svg>
    </div>
  );
}

export function CrossAssetCorrelationMatrix({ history, through }: CrossAssetCorrelationMatrixProps) {
  const theme = useVaultStore((s) => s.theme);
  const [mode, setMode] = useState<MatrixViewMode>('r60');
  const [pinnedPair, setPinnedPair] = useState<{ row: string; col: string } | null>(null);
  const [pinnedLagId, setPinnedLagId] = useState<string | null>(null);
  const [hoveredPair, setHoveredPair] = useState<{ row: string; col: string } | null>(null);

  const matrix = useMemo(
    () => (history ? computeCrossAssetCorrelations(history, through) : null),
    [history, through],
  );

  const defaultHighlight = matrix?.topShifts[0] ?? null;
  const activeLag: LaggedTransmissionItem | null =
    !hoveredPair && pinnedLagId && matrix
      ? matrix.usToKrTransmission.find((x) => x.id === pinnedLagId) ?? null
      : null;
  const activePair =
    hoveredPair ??
    (activeLag ? null : pinnedPair) ??
    (activeLag ? null : defaultHighlight ? { row: defaultHighlight.rowId, col: defaultHighlight.colId } : null);

  const rollingSeries = useMemo(() => {
    if (!history) return [];
    if (activeLag) {
      return computeLaggedRollingCorrelationSeries(history, through, activeLag.usId, activeLag.krId, 60, 120);
    }
    if (activePair && activePair.row !== activePair.col) {
      return computeRollingCorrelationSeries(history, through, activePair.row, activePair.col, 60, 120);
    }
    return [];
  }, [activeLag, activePair?.col, activePair?.row, history, through]);

  if (!matrix) return null;

  let activeCell: CorrelationCell | null = null;
  let activeRowLabel = '';
  let activeColLabel = '';
  if (activePair) {
    const rIdx = matrix.assets.findIndex((a) => a.id === activePair.row);
    const cIdx = matrix.assets.findIndex((a) => a.id === activePair.col);
    if (rIdx >= 0 && cIdx >= 0) {
      activeCell = matrix.cells[rIdx]?.[cIdx] ?? null;
      activeRowLabel = matrix.assets[rIdx]!.label;
      activeColLabel = matrix.assets[cIdx]!.label;
    }
  }

  return (
    <section
      id="macro-corr"
      data-public-analysis=""
      aria-label="교차자산 60일 vs 1년 상관관계 매트릭스"
      className="aio-card scroll-mt-20 space-y-3.5 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-2.5">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <GitCompare className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <h3 className="m-0 text-[15.5px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
              교차자산 상관관계 &amp; 구조 변화 매트릭스
            </h3>
            <span className="tabular rounded-[var(--radius-tag)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
              {matrix.asOf} 기준 · 공통 개장일 동일 구간 수익률
            </span>
          </div>
          <p className="m-0 max-w-[92ch] text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
            주식·채권·금리·달러·유가·한국 시장이 최근 60거래일 동안 같은 방향으로 묶여 움직이는지(+), 반대로 완충하는지(−)를 1년 기준선(252거래일)과 비교합니다. 점 표시(●)는 1년 평균 대비 ±0.25 이상 바뀐 구조 변화 쌍입니다.
          </p>
        </div>

        <div
          role="group"
          aria-label="상관관계 표시 기준"
          className="inline-flex overflow-hidden rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5 text-[11.5px]"
        >
          {(
            [
              ['r60', '최근 60일'],
              ['r252', '1년 기준선'],
              ['delta', '구조 변화 (Δ)'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={mode === id}
              onClick={() => setMode(id)}
              className={`cursor-pointer rounded-[var(--radius-pill)] border-0 px-2.5 py-1 font-semibold ${
                mode === id
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Top 3 Structural Shift Highlights */}
      {matrix.topShifts.length > 0 ? (
        <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
          {matrix.topShifts.map((sh) => {
            const isSelected =
              activePair &&
              ((activePair.row === sh.rowId && activePair.col === sh.colId) ||
                (activePair.row === sh.colId && activePair.col === sh.rowId));
            return (
              <button
                key={`${sh.rowId}-${sh.colId}`}
                type="button"
                onClick={() => {
                  setHoveredPair(null);
                  setPinnedLagId(null);
                  setPinnedPair({ row: sh.rowId, col: sh.colId });
                }}
                className={`flex cursor-pointer flex-col gap-1 rounded-[var(--radius-control)] border p-2.5 text-left transition-colors ${
                  isSelected
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]/50'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/45 hover:border-[var(--border-strong)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[12px] font-bold text-[var(--text-primary)]">
                    {sh.rowLabel} ↔ {sh.colLabel}
                  </span>
                  <StatusBadge
                    tone={Math.abs(sh.delta) >= 0.25 ? 'warn' : 'muted'}
                    className="tabular px-1.5 py-0 text-[10px]"
                  >
                    Δ {fmtCorr(sh.delta)}
                  </StatusBadge>
                </div>
                <div className="tabular flex items-center gap-2 text-[11.5px] text-[var(--text-secondary)]">
                  <span>
                    60일 <strong className="text-[var(--text-primary)]">{fmtCorr(sh.r60)}</strong>
                  </span>
                  <span>·</span>
                  <span>1년 {fmtCorr(sh.r252)}</span>
                  <span className="ml-auto text-[10.5px] text-[var(--text-muted)]">n={sh.n60}</span>
                </div>
              </button>
            );
          })}
        </div>
      ) : null}

      {/* 8x8 Interactive Heatmap Matrix */}
      <div
        role="region"
        aria-label="교차자산 상관관계 표"
        className="overflow-x-auto"
        tabIndex={0}
        onMouseLeave={() => setHoveredPair(null)}
      >
        <table className="w-full min-w-[580px] border-separate border-spacing-1 text-center text-[11.5px] tabular">
          <thead>
            <tr>
              <th scope="col" className="w-[86px] px-1.5 py-1 text-left text-[11px] font-semibold text-[var(--text-muted)]">
                자산 쌍
              </th>
              {matrix.assets.map((col) => (
                <th
                  key={col.id}
                  scope="col"
                  className="px-1 py-1 text-[11px] font-semibold text-[var(--text-secondary)]"
                >
                  {col.shortLabel}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {matrix.assets.map((rowAsset, rIdx) => (
              <tr key={rowAsset.id}>
                <th scope="row" className="whitespace-nowrap px-1.5 py-1 text-left text-[11.5px] font-semibold text-[var(--text-primary)]">
                  {rowAsset.shortLabel}
                </th>
                {matrix.assets.map((colAsset, cIdx) => {
                  const cell = matrix.cells[rIdx]![cIdx]!;
                  const isDiag = rIdx === cIdx;
                  const val = mode === 'r60' ? cell.r60 : mode === 'r252' ? cell.r252 : cell.delta;
                  const colors = isDiag
                    ? { bg: 'transparent', ink: 'var(--text-muted)' }
                    : cellColor(val, mode, theme);
                  const isFocused =
                    !isDiag &&
                    activePair &&
                    ((activePair.row === rowAsset.id && activePair.col === colAsset.id) ||
                      (activePair.row === colAsset.id && activePair.col === rowAsset.id));
                  return (
                    <td key={colAsset.id} className="p-0">
                      {isDiag ? (
                        <div className="flex h-9 items-center justify-center rounded-[6px] bg-[var(--bg-subtle)]/50 text-[11px] text-[var(--text-muted)]">
                          {mode === 'delta' ? '0.00' : '1.00'}
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setPinnedLagId(null);
                            setPinnedPair({ row: rowAsset.id, col: colAsset.id });
                          }}
                          onMouseEnter={() => setHoveredPair({ row: rowAsset.id, col: colAsset.id })}
                          onFocus={() => setHoveredPair({ row: rowAsset.id, col: colAsset.id })}
                          onBlur={() => setHoveredPair(null)}
                          aria-label={`${rowAsset.label} · ${colAsset.label} ${MODE_LABEL_KO[mode]} ${fmtCorr(val)}${cell.isShift ? ', 구조 변화' : ''}`}
                          style={{ backgroundColor: colors.bg, color: colors.ink }}
                          className={`relative flex h-9 w-full cursor-pointer items-center justify-center rounded-[6px] border font-mono text-[11.5px] font-semibold transition-transform ${
                            isFocused
                              ? 'border-[var(--text-primary)] ring-1 ring-[var(--text-primary)]'
                              : 'border-transparent hover:border-[var(--text-primary)]/50'
                          }`}
                        >
                          {fmtCorr(val)}
                          {cell.isShift ? (
                            <span
                              className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-current opacity-85"
                              title="1년 기준선 대비 0.25 이상 구조 변화"
                              aria-hidden="true"
                            />
                          ) : null}
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Live Selected Pair Readout + Full-Width 60D Rolling Sparkline */}
      {activeLag ? (
        <div
          aria-live="polite"
          className="rounded-[var(--radius-control)] border border-[var(--accent)]/45 bg-[var(--bg-subtle)]/65 px-3.5 py-2.5 text-[12.5px]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 text-[var(--text-primary)]">
              <Activity className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
              <StatusBadge tone="accent" className="px-1.5 py-0 text-[10px]">
                1거래일 시차 전이
              </StatusBadge>
              <span>{describeCorrelationPair(activeLag.usLabel, activeLag.krLabel, activeLag.r60, activeLag.r252)}</span>
            </div>
            <span className="tabular text-[11px] text-[var(--text-muted)]">
              60일 표본 {activeLag.n60}일 · 1년 표본 {activeLag.n252}일
            </span>
          </div>
          <RollingCorrelationSparkline
            points={rollingSeries}
            r252={activeLag.r252}
            pairLabel={`${activeLag.usLabel} → ${activeLag.krLabel}`}
            isLag
          />
        </div>
      ) : activeCell && activeCell.rowId !== activeCell.colId ? (
        <div
          aria-live="polite"
          className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/65 px-3.5 py-2.5 text-[12.5px]"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[var(--text-primary)]">
              <Activity className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
              <span>{describeCorrelationPair(activeRowLabel, activeColLabel, activeCell.r60, activeCell.r252)}</span>
            </div>
            <span className="tabular text-[11px] text-[var(--text-muted)]">
              60일 표본 {activeCell.n60}일 · 1년 표본 {activeCell.n252}일
            </span>
          </div>
          <RollingCorrelationSparkline
            points={rollingSeries}
            r252={activeCell.r252}
            pairLabel={`${activeRowLabel} ↔ ${activeColLabel}`}
          />
        </div>
      ) : null}

      {/* Overnight US(T-1) -> KR(T) 1-Session Lag Transmission Strip (Clickable -> Plots 60D Rolling Lag Sparkline) */}
      {matrix.usToKrTransmission.length > 0 ? (
        <div
          aria-label="미국장 전일 → 한국장 익일 전이 상관계수"
          className="space-y-2 border-t border-[var(--border-subtle)] pt-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[12px] font-bold text-[var(--text-primary)]">
              미국장(전일) → 한국장(익일) 1거래일 시차 전이 상관계수
            </span>
            <span className="text-[11px] text-[var(--text-muted)]">
              카드를 클릭하면 해당 시차 쌍의 60일 이동 추이를 위 차트에 표시합니다
            </span>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {matrix.usToKrTransmission.map((item) => {
              const selected = activeLag?.id === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setHoveredPair(null);
                    setPinnedLagId((prev) => (prev === item.id ? null : item.id));
                  }}
                  className={`flex cursor-pointer flex-col gap-1 rounded-[var(--radius-control)] border px-3 py-2 text-left ${
                    selected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]/55'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="flex items-center gap-1 text-[11.5px] font-semibold text-[var(--text-primary)]">
                    <span className="truncate">{item.usLabel}</span>
                    <ArrowRight className="h-3 w-3 shrink-0 text-[var(--text-muted)]" aria-hidden="true" />
                    <span className="truncate">{item.krLabel}</span>
                  </div>
                  <div className="tabular flex items-baseline justify-between gap-2">
                    <span
                      className={`font-mono text-[15px] font-bold ${
                        item.r60 === null
                          ? 'text-[var(--text-muted)]'
                          : item.r60 >= 0.3
                            ? 'text-[var(--status-good)]'
                            : item.r60 <= -0.3
                              ? 'text-[var(--status-bad)]'
                              : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {fmtCorr(item.r60)}
                    </span>
                    {item.delta !== null ? (
                      <StatusBadge
                        tone={item.isShift ? 'warn' : 'muted'}
                        className="tabular px-1.5 py-0 text-[10px]"
                      >
                        Δ {fmtCorr(item.delta)}
                      </StatusBadge>
                    ) : null}
                  </div>
                  <div className="tabular flex items-center justify-between text-[10.5px] text-[var(--text-muted)]">
                    <span>1년 기준 {fmtCorr(item.r252)}</span>
                    <span>n={item.n60}</span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

      <p className="m-0 text-[11px] text-[var(--text-muted)]">
        참고: 상단 8×8 행렬은 같은 날짜의 공통 개장일 수익률 기준이며, 한국 시장(서울 15:30)에 대한 미국장(뉴욕 16:00) 익일 파급력은 하단 1거래일 시차 전이 카드에서 분리해 확인합니다.
      </p>
    </section>
  );
}
