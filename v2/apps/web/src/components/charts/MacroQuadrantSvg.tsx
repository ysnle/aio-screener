import type { MacroQuadrant } from '@aio/domain';

export interface QuadrantTrailPoint {
  readonly x: number; // -1 (slowdown) to +1 (solid)
  readonly y: number; // -1 (cooling) to +1 (rising)
  readonly label?: string;
}

interface MacroQuadrantSvgProps {
  readonly quadrant: MacroQuadrant;
  readonly label: string;
  readonly trail?: readonly QuadrantTrailPoint[];
  readonly hideUnplottedBadge?: boolean;
}

const QUADRANT_POS: Readonly<Record<MacroQuadrant, { x: number; y: number } | null>> = {
  reflation: { x: 0.55, y: 0.5 },
  goldilocks: { x: 0.55, y: -0.5 },
  stagflation: { x: -0.55, y: 0.5 },
  disinflationary_slowdown: { x: -0.55, y: -0.5 },
  unplotted: null,
};

export function MacroQuadrantSvg({
  quadrant,
  label,
  trail = [],
  hideUnplottedBadge = true,
}: MacroQuadrantSvgProps) {
  const w = 380;
  const h = 236;
  const pad = 28;
  const cx = w / 2;
  const cy = h / 2;
  const innerW = w - pad * 2;
  const innerH = h - pad * 2;

  const toPx = (pt: { x: number; y: number }) => ({
    px: cx + (Math.max(-1, Math.min(1, pt.x)) * innerW) / 2,
    py: cy - (Math.max(-1, Math.min(1, pt.y)) * innerH) / 2,
  });

  const cleanTrail = trail.filter((pt) => Number.isFinite(pt.x) && Number.isFinite(pt.y));
  const currentPos = QUADRANT_POS[quadrant];
  const pts = cleanTrail.length > 0 ? cleanTrail.map(toPx) : currentPos ? [toPx(currentPos)] : [];
  const lastPt = pts[pts.length - 1];

  return (
    <div className="flex flex-col gap-2">
      <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full" role="img" aria-label={`성장 대 물가 사분면: ${label}`}>
        {/* Quadrant backgrounds */}
        <rect x={pad} y={pad} width={innerW / 2} height={innerH / 2} fill="var(--status-bad-bg)" opacity={quadrant === 'stagflation' ? 0.95 : 0.4} />
        <rect x={cx} y={pad} width={innerW / 2} height={innerH / 2} fill="var(--status-warn-bg)" opacity={quadrant === 'reflation' ? 0.95 : 0.4} />
        <rect x={pad} y={cy} width={innerW / 2} height={innerH / 2} fill="var(--status-muted-bg)" opacity={quadrant === 'disinflationary_slowdown' ? 0.95 : 0.5} />
        <rect x={cx} y={cy} width={innerW / 2} height={innerH / 2} fill="var(--status-good-bg)" opacity={quadrant === 'goldilocks' ? 0.95 : 0.4} />

        {/* Outer box & axes */}
        <rect x={pad} y={pad} width={innerW} height={innerH} fill="none" stroke="var(--border-strong)" strokeWidth={1} />
        <line x1={cx} y1={pad} x2={cx} y2={h - pad} stroke="var(--border-strong)" strokeDasharray="3 3" />
        <line x1={pad} y1={cy} x2={w - pad} y2={cy} stroke="var(--border-strong)" strokeDasharray="3 3" />

        {/* Corner labels */}
        <text x={pad + 8} y={pad + 18} fontSize={11} fontWeight={600} fill="var(--text-secondary)">둔화 · 물가 상승</text>
        <text x={w - pad - 8} y={pad + 18} textAnchor="end" fontSize={11} fontWeight={600} fill="var(--text-secondary)">견조 · 물가 상승</text>
        <text x={pad + 8} y={h - pad - 8} fontSize={11} fontWeight={600} fill="var(--text-secondary)">둔화 · 물가 둔화</text>
        <text x={w - pad - 8} y={h - pad - 8} textAnchor="end" fontSize={11} fontWeight={600} fill="var(--text-secondary)">견조 · 물가 둔화</text>

        {/* Axis labels */}
        <text x={cx} y={16} textAnchor="middle" fontSize={11} fill="var(--text-muted)">물가 압력 상승 ↑</text>
        <text x={cx} y={h - 8} textAnchor="middle" fontSize={11} fill="var(--text-muted)">↓ 물가 압력 둔화</text>
        <text x={pad} y={cy - 6} fontSize={10} fill="var(--text-muted)">둔화</text>
        <text x={w - pad} y={cy - 6} textAnchor="end" fontSize={10} fill="var(--text-muted)">견조</text>

        {/* Trail */}
        {pts.length > 1 ? (
          <polyline
            fill="none"
            stroke="var(--accent)"
            strokeWidth={2}
            strokeOpacity={0.65}
            points={pts.map((p) => `${p.px.toFixed(1)},${p.py.toFixed(1)}`).join(' ')}
          />
        ) : null}
        {pts.slice(0, -1).map((p, i) => (
          <circle key={i} cx={p.px} cy={p.py} r={3.5} fill="var(--accent)" opacity={0.45} />
        ))}
        {lastPt ? (
          <g>
            <circle cx={lastPt.px} cy={lastPt.py} r={11} fill="var(--accent)" opacity={0.18} />
            <circle cx={lastPt.px} cy={lastPt.py} r={5.5} fill="var(--accent)" stroke="var(--bg-surface)" strokeWidth={2} />
          </g>
        ) : hideUnplottedBadge ? (
          <g>
            <circle cx={cx} cy={cy} r={22} fill="none" stroke="var(--border-strong)" strokeDasharray="3 3" strokeWidth={1} />
            <circle cx={cx} cy={cy} r={3.5} fill="var(--text-muted)" opacity={0.55} />
          </g>
        ) : (
          <g>
            <rect x={cx - 64} y={cy - 14} width={128} height={28} rx={14} fill="var(--bg-surface)" stroke="var(--border-strong)" />
            <text x={cx} y={cy + 4} textAnchor="middle" fontSize={12} fontWeight={600} fill="var(--text-secondary)">
              {label}
            </text>
          </g>
        )}
      </svg>
    </div>
  );
}
