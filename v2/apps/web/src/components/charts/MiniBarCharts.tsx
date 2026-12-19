import { useId } from 'react';
import type { CurrencyCode } from '@aio/contracts';
import { formatCompactMoney, formatPct } from '@/lib/format';

interface Range52BarProps {
  readonly value: number | null | undefined;
}

export function Range52Bar({ value }: Range52BarProps) {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return <span className="text-[12px] text-[var(--text-muted)]">—</span>;
  }
  const pct = Math.max(0, Math.min(100, value));
  return (
    <div className="flex items-center gap-1.5" title={`52주 범위 내 ${pct.toFixed(0)}%`}>
      <div className="relative h-1.5 w-14 rounded-full bg-[var(--bg-subtle)]">
        <div
          className="h-full rounded-full bg-[var(--accent)] opacity-80"
          style={{ width: `${pct}%` }}
        />
        <div
          className="absolute top-1/2 h-2.5 w-1 -translate-y-1/2 rounded-[1px] bg-[var(--text-primary)]"
          style={{ left: `calc(${pct}% - 2px)` }}
        />
      </div>
      <span className="tabular w-7 text-right text-[11px] text-[var(--text-secondary)]">
        {Math.round(pct)}
      </span>
    </div>
  );
}

interface FactorBarProps {
  readonly label: string;
  readonly value: number | null | undefined;
}

/** Neutral-ink factor bar (never painted green like a buy signal). */
export function FactorBar({ label, value }: FactorBarProps) {
  const valid = typeof value === 'number' && Number.isFinite(value);
  const pct = valid ? Math.max(0, Math.min(100, value)) : 0;
  return (
    <div className="grid grid-cols-[64px_1fr_34px] items-center gap-2 text-[12px]">
      <span className="font-medium text-[var(--text-secondary)]">{label}</span>
      <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-subtle)]">
        {valid ? (
          <div
            className="h-full rounded-full bg-[var(--accent)] opacity-85"
            style={{ width: `${pct}%` }}
          />
        ) : null}
      </div>
      <span className="tabular text-right font-semibold text-[var(--text-primary)]">
        {valid ? Math.round(value) : '—'}
      </span>
    </div>
  );
}

export interface FinancialChartPoint {
  readonly label: string;
  readonly value: number | null;
}

interface FinancialMetricChartProps {
  readonly title: string;
  readonly unit: 'money' | 'pct';
  readonly currency?: CurrencyCode;
  readonly points: readonly FinancialChartPoint[];
}

export function FinancialMetricChart({
  title,
  unit,
  currency = 'USD',
  points,
}: FinancialMetricChartProps) {
  const validVals = points.map((p) => p.value).filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (validVals.length === 0) {
    return (
      <div className="aio-card p-4">
        <div className="text-[12px] font-semibold text-[var(--text-secondary)]">{title}</div>
        <div className="flex h-[126px] items-center justify-center text-[12px] text-[var(--text-muted)]">
          공시 자료 없음
        </div>
      </div>
    );
  }

  const max = Math.max(0, ...validVals);
  const min = Math.min(0, ...validVals);
  const span = max - min || 1;
  const zeroRatio = (max - 0) / span; // fraction from top

  const fmt = (v: number | null) =>
    v === null ? '—' : unit === 'money' ? formatCompactMoney(v, currency) : formatPct(v, 1);
  const latest = points[points.length - 1]?.value ?? null;

  return (
    <div className="aio-card p-4">
      <div className="mb-3 flex items-baseline justify-between gap-2">
        <span className="text-[12.5px] font-semibold text-[var(--text-secondary)]">{title}</span>
        <span className="kpi-num text-[15px] font-bold text-[var(--text-primary)]">{fmt(latest)}</span>
      </div>
      <div className="relative flex h-[112px] items-end gap-2 border-b border-[var(--border-subtle)] pt-5 pb-1">
        {min < 0 ? (
          <div
            className="pointer-events-none absolute left-0 right-0 border-t border-dashed border-[var(--border-strong)]"
            style={{ top: `calc(20px + ${zeroRatio * 100}% * 0.8)` }}
            aria-hidden="true"
          />
        ) : null}
        {points.map((pt, idx) => {
          const val = pt.value;
          if (val === null) {
            return (
              <div
                key={`${pt.label}-${idx}`}
                className="flex h-full flex-1 flex-col items-center justify-end gap-1 pb-1"
                title={`${pt.label}: 공시 자료 없음`}
              >
                <span className="text-[10px] font-medium text-[var(--text-muted)]">—</span>
                <div className="h-[2px] w-[60%] rounded-full bg-[var(--border-subtle)]" />
              </div>
            );
          }
          const topFrac = val >= 0 ? (max - val) / span : zeroRatio;
          const barH = Math.max(4, (Math.abs(val) / span) * 100);
          return (
            <div
              key={`${pt.label}-${idx}`}
              className="relative h-full flex-1"
              title={`${pt.label}: ${fmt(val)}`}
            >
              <div
                className="absolute left-[14%] right-[14%] rounded-t-[3px] transition-all"
                style={{
                  top: `${topFrac * 100}%`,
                  height: `${barH}%`,
                  borderRadius: val >= 0 ? '3px 3px 0 0' : '0 0 3px 3px',
                  backgroundColor: val >= 0 ? 'var(--accent)' : 'var(--status-bad)',
                  opacity: idx === points.length - 1 ? 0.96 : 0.58,
                }}
              >
                <span
                  className="tabular absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] font-semibold text-[var(--text-secondary)]"
                  style={{ top: val >= 0 ? -15 : 'calc(100% + 2px)' }}
                >
                  {fmt(val)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-1.5 flex gap-2 text-center text-[10.5px] text-[var(--text-muted)]">
        {points.map((pt, idx) => (
          <span key={`${pt.label}-${idx}`} className="tabular flex-1 truncate font-medium">
            {pt.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export interface YieldCurvePoint {
  readonly tenor: string;
  readonly yieldPct: number | null;
}

export function YieldCurveSvg({ points }: { readonly points: readonly YieldCurvePoint[] }) {
  const gradId = useId();
  const valid = points
    .map((p, idx) => ({ ...p, idx }))
    .filter(
      (p): p is { tenor: string; yieldPct: number; idx: number } =>
        typeof p.yieldPct === 'number' && Number.isFinite(p.yieldPct),
    );

  if (valid.length < 2) {
    return null;
  }

  const w = 420;
  const h = 176;
  const padL = 40;
  const padR = 22;
  const padT = 22;
  const padB = 28;
  const iw = w - padL - padR;
  const ih = h - padT - padB;
  const minY = Math.min(...valid.map((v) => v.yieldPct)) - 0.3;
  const maxY = Math.max(...valid.map((v) => v.yieldPct)) + 0.3;
  const spanY = maxY - minY || 1;

  const toX = (i: number) => padL + (i / Math.max(1, points.length - 1)) * iw;
  const toY = (v: number) => padT + ih - ((v - minY) / spanY) * ih;

  // Smooth cubic bezier curve through valid points
  const coords = valid.map((p) => ({ x: toX(p.idx), y: toY(p.yieldPct), tenor: p.tenor, yieldPct: p.yieldPct }));
  let linePath = `M${coords[0]!.x.toFixed(1)},${coords[0]!.y.toFixed(1)}`;
  for (let i = 1; i < coords.length; i += 1) {
    const prev = coords[i - 1]!;
    const curr = coords[i]!;
    const cpx = (prev.x + curr.x) / 2;
    linePath += ` C${cpx.toFixed(1)},${prev.y.toFixed(1)} ${cpx.toFixed(1)},${curr.y.toFixed(1)} ${curr.x.toFixed(1)},${curr.y.toFixed(1)}`;
  }
  const areaPath = `${linePath} L${coords[coords.length - 1]!.x.toFixed(1)},${(padT + ih).toFixed(1)} L${coords[0]!.x.toFixed(1)},${(padT + ih).toFixed(1)} Z`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full" role="img" aria-label="미국 국채 수익률 곡선">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity={0.22} />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity={0} />
        </linearGradient>
      </defs>
      {[minY + 0.15, (minY + maxY) / 2, maxY - 0.15].map((tick, idx) => (
        <g key={idx}>
          <line x1={padL} y1={toY(tick)} x2={w - padR} y2={toY(tick)} stroke="var(--chart-grid)" strokeWidth={1} />
          <text x={padL - 7} y={toY(tick) + 3.5} textAnchor="end" fontSize={10} fill="var(--text-muted)" className="tabular">
            {tick.toFixed(1)}%
          </text>
        </g>
      ))}
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path d={linePath} fill="none" stroke="var(--accent)" strokeWidth={2.2} strokeLinecap="round" />
      {coords.map((p) => (
        <g key={p.tenor}>
          <circle cx={p.x} cy={p.y} r={4} fill="var(--accent)" stroke="var(--bg-surface)" strokeWidth={1.6} />
          <text
            x={p.x}
            y={p.y - 9}
            textAnchor="middle"
            fontSize={10.5}
            fontWeight={700}
            fill="var(--text-primary)"
            className="tabular"
          >
            {p.yieldPct.toFixed(2)}%
          </text>
        </g>
      ))}
      {points.map((p, idx) => (
        <text key={p.tenor} x={toX(idx)} y={h - 8} textAnchor="middle" fontSize={10.5} fontWeight={500} fill="var(--text-muted)">
          {p.tenor}
        </text>
      ))}
    </svg>
  );
}
