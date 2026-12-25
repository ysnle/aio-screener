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
  const allZero = max === 0 && min === 0;
  const span = allZero ? 1 : max - min;
  const fmt = (v: number | null) =>
    v === null ? '—' : unit === 'money' ? formatCompactMoney(v, currency) : formatPct(v, 1);
  const latest = points[points.length - 1]?.value ?? null;

  const W = 360;
  const H = 134;
  const padT = 20;
  const padB = 34;
  const padX = 8;
  const plotH = H - padT - padB;
  const plotW = W - padX * 2;
  const zeroY = allZero ? padT + plotH / 2 : padT + (max / span) * plotH;
  const slotW = plotW / Math.max(1, points.length);
  const barW = Math.max(12, Math.min(44, slotW * 0.62));

  return (
    <div className="aio-card p-4">
      <div className="mb-2 flex items-baseline justify-between gap-2">
        <span className="text-[12.5px] font-semibold text-[var(--text-secondary)]">{title}</span>
        <span className="kpi-num text-[15px] font-bold text-[var(--text-primary)]">{fmt(latest)}</span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-[134px] w-full select-none"
        role="img"
        aria-label={`${title} 추이`}
      >
        <line
          x1={padX}
          y1={zeroY}
          x2={W - padX}
          y2={zeroY}
          stroke={min < 0 ? 'var(--border-strong)' : 'var(--border-subtle)'}
          strokeWidth={1}
          strokeDasharray={min < 0 ? '3 3' : undefined}
        />
        {points.map((pt, idx) => {
          const val = pt.value;
          const cx = padX + idx * slotW + slotW / 2;
          const x = cx - barW / 2;
          const isLatest = idx === points.length - 1;
          if (val === null) {
            return (
              <g key={`${pt.label}-${idx}`}>
                <title>{`${pt.label}: 공시 자료 없음`}</title>
                <line x1={x} y1={zeroY} x2={x + barW} y2={zeroY} stroke="var(--border-strong)" strokeWidth={2} />
                <text x={cx} y={zeroY - 5} textAnchor="middle" fontSize={9.5} fill="var(--text-muted)">
                  —
                </text>
                <text x={cx} y={H - 4} textAnchor="middle" fontSize={10} fill="var(--text-muted)" className="tabular">
                  {pt.label}
                </text>
              </g>
            );
          }
          const hRaw = (Math.abs(val) / span) * plotH;
          const barH = val === 0 ? 2 : Math.max(3, hRaw);
          const y = val > 0 ? zeroY - barH : val < 0 ? zeroY : zeroY - 1;
          const labelY = val >= 0 ? Math.max(12, y - 5) : Math.min(H - 18, y + barH + 11);
          return (
            <g key={`${pt.label}-${idx}`}>
              <title>{`${pt.label}: ${fmt(val)}`}</title>
              <rect
                x={x}
                y={y}
                width={barW}
                height={barH}
                rx={val === 0 ? 1 : 2.5}
                fill={val >= 0 ? 'var(--accent)' : 'var(--status-bad)'}
                opacity={isLatest ? 0.96 : 0.58}
              />
              <text
                x={cx}
                y={labelY}
                textAnchor="middle"
                fontSize={9.5}
                fontWeight={600}
                fill="var(--text-secondary)"
                className="tabular"
              >
                {fmt(val)}
              </text>
              <text x={cx} y={H - 4} textAnchor="middle" fontSize={10} fill="var(--text-muted)" className="tabular">
                {pt.label}
              </text>
            </g>
          );
        })}
      </svg>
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
