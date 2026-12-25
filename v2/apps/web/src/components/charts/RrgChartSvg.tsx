import { useMemo, useState } from 'react';
import type { RrgPoint } from '@aio/contracts';

export interface RrgSeriesItem {
  readonly id: string;
  readonly label: string;
  readonly trail: readonly RrgPoint[];
}

interface RrgChartSvgProps {
  readonly series: readonly RrgSeriesItem[];
  readonly onSelect?: (id: string) => void;
}

const PALETTE = [
  '#2563eb',
  '#059669',
  '#d97706',
  '#dc2626',
  '#7c3aed',
  '#0891b2',
  '#475569',
  '#db2777',
  '#0d9488',
  '#ea580c',
];

interface PlacedLabel {
  readonly id: string;
  readonly label: string;
  readonly dotX: number;
  readonly dotY: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

function resolveLabelOverlaps(
  items: PlacedLabel[],
  bounds: { minX: number; maxX: number; minY: number; maxY: number },
): PlacedLabel[] {
  const placed = items.map((item) => ({ ...item }));
  const padGap = 4;

  for (let iter = 0; iter < 48; iter += 1) {
    let moved = false;
    for (let i = 0; i < placed.length; i += 1) {
      const a = placed[i]!;
      for (let j = i + 1; j < placed.length; j += 1) {
        const b = placed[j]!;
        const overlapX = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x) + padGap;
        const overlapY = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y) + padGap;
        if (overlapX > 0 && overlapY > 0) {
          moved = true;
          const pushY = overlapY * 0.55;
          if (a.y <= b.y) {
            a.y -= pushY;
            b.y += pushY;
          } else {
            a.y += pushY;
            b.y -= pushY;
          }
          if (overlapX < overlapY * 1.4) {
            const pushX = overlapX * 0.25;
            if (a.x <= b.x) {
              a.x -= pushX;
              b.x += pushX;
            } else {
              a.x += pushX;
              b.x -= pushX;
            }
          }
        }
      }
      // Keep inside plot frame
      a.x = Math.max(bounds.minX, Math.min(bounds.maxX - a.w, a.x));
      a.y = Math.max(bounds.minY, Math.min(bounds.maxY - a.h, a.y));
    }
    if (!moved) break;
  }
  return placed;
}

export function RrgChartSvg({ series, onSelect }: RrgChartSvgProps) {
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const withTrail = useMemo(
    () =>
      series
        .map((s) => ({
          ...s,
          trail: s.trail.filter((pt) => Number.isFinite(pt.rsRatio) && Number.isFinite(pt.rsMomentum)),
        }))
        .filter((s) => s.trail.length > 0),
    [series],
  );

  const layout = useMemo(() => {
    if (withTrail.length === 0) return null;

    let minX = 96;
    let maxX = 104;
    let minY = 96;
    let maxY = 104;
    for (const item of withTrail) {
      for (const pt of item.trail) {
        minX = Math.min(minX, pt.rsRatio);
        maxX = Math.max(maxX, pt.rsRatio);
        minY = Math.min(minY, pt.rsMomentum);
        maxY = Math.max(maxY, pt.rsMomentum);
      }
    }
    // Generous margin so extreme points like 반도체 never clip against frame edges
    const halfX = Math.max(3, Math.max(100 - minX, maxX - 100) * 1.24 + 0.8);
    const halfY = Math.max(3, Math.max(100 - minY, maxY - 100) * 1.28 + 0.8);
    const w = 480;
    const h = 340;
    const pad = 36;
    const iw = w - pad * 2;
    const ih = h - pad * 2;
    const toX = (ratio: number) => pad + ((ratio - (100 - halfX)) / (halfX * 2)) * iw;
    const toY = (mom: number) => pad + ih - ((mom - (100 - halfY)) / (halfY * 2)) * ih;

    const placedInputs: PlacedLabel[] = withTrail.map((item) => {
      const last = item.trail[item.trail.length - 1]!;
      const dotX = toX(last.rsRatio);
      const dotY = toY(last.rsMomentum);
      const estW = Math.max(34, item.label.length * 10.5 + 8);
      const estH = 14;
      const preferLeft = dotX > w - pad - estW - 14;
      const initialX = preferLeft ? dotX - estW - 8 : dotX + 8;
      const initialY = dotY - estH / 2;
      return {
        id: item.id,
        label: item.label,
        dotX,
        dotY,
        x: Math.max(pad + 4, Math.min(w - pad - estW - 4, initialX)),
        y: Math.max(pad + 18, Math.min(h - pad - estH - 16, initialY)),
        w: estW,
        h: estH,
      };
    });

    const placedLabels = resolveLabelOverlaps(placedInputs, {
      minX: pad + 4,
      maxX: w - pad - 4,
      minY: pad + 18,
      maxY: h - pad - 18,
    });
    const labelById = new Map(placedLabels.map((l) => [l.id, l]));

    return { w, h, pad, iw, ih, toX, toY, labelById };
  }, [withTrail]);

  if (!layout) {
    return (
      <div className="flex h-[280px] items-center justify-center rounded-[var(--radius-control)] bg-[var(--bg-subtle)] text-[13px] text-[var(--text-secondary)]">
        RRG 회전 궤적 데이터가 없습니다.
      </div>
    );
  }

  const { w, h, pad, iw, ih, toX, toY, labelById } = layout;
  const cx = toX(100);
  const cy = toY(100);
  const hoveredItem = hoveredId ? withTrail.find((s) => s.id === hoveredId) ?? null : null;
  const hoveredLast = hoveredItem?.trail[hoveredItem.trail.length - 1] ?? null;

  return (
    <div className="relative flex flex-1 flex-col justify-between gap-2">
      <svg viewBox={`0 0 ${w} ${h}`} className="h-auto w-full select-none" role="img" aria-label="상대 회전 그래프 (RRG)">
        {/* Quadrants */}
        <rect x={cx} y={pad} width={w - pad - cx} height={cy - pad} fill="var(--status-good-bg)" opacity={0.55} />
        <rect x={cx} y={cy} width={w - pad - cx} height={h - pad - cy} fill="var(--status-warn-bg)" opacity={0.5} />
        <rect x={pad} y={cy} width={cx - pad} height={h - pad - cy} fill="var(--status-bad-bg)" opacity={0.4} />
        <rect x={pad} y={pad} width={cx - pad} height={cy - pad} fill="var(--accent-soft)" opacity={0.65} />

        <rect x={pad} y={pad} width={iw} height={ih} fill="none" stroke="var(--border-strong)" strokeWidth={1} />
        <line x1={cx} y1={pad} x2={cx} y2={h - pad} stroke="var(--border-strong)" strokeDasharray="3 3" />
        <line x1={pad} y1={cy} x2={w - pad} y2={cy} stroke="var(--border-strong)" strokeDasharray="3 3" />

        <text x={w - pad - 8} y={pad + 15} textAnchor="end" fontSize={10.5} fontWeight={700} fill="var(--status-good)">
          주도 (Leading)
        </text>
        <text x={w - pad - 8} y={h - pad - 6} textAnchor="end" fontSize={10.5} fontWeight={700} fill="var(--status-warn)">
          약화 (Weakening)
        </text>
        <text x={pad + 8} y={h - pad - 6} fontSize={10.5} fontWeight={700} fill="var(--status-bad)">
          후행 (Lagging)
        </text>
        <text x={pad + 8} y={pad + 15} fontSize={10.5} fontWeight={700} fill="var(--accent)">
          개선 (Improving)
        </text>

        <text x={w / 2} y={h - 10} textAnchor="middle" fontSize={11} fontWeight={500} fill="var(--text-muted)">
          RS-Ratio (기준선 100)
        </text>
        <text
          x={14}
          y={h / 2}
          textAnchor="middle"
          fontSize={11}
          fontWeight={500}
          fill="var(--text-muted)"
          transform={`rotate(-90 14 ${h / 2})`}
        >
          RS-Momentum
        </text>

        {withTrail.map((item, idx) => {
          const color = PALETTE[idx % PALETTE.length]!;
          const isHovered = hoveredId === item.id;
          const dimmed = hoveredId !== null && !isHovered;
          const tail = item.trail.slice(-8);
          const last = tail[tail.length - 1]!;
          const lx = toX(last.rsRatio);
          const ly = toY(last.rsMomentum);
          const pts = tail.map((p) => `${toX(p.rsRatio).toFixed(1)},${toY(p.rsMomentum).toFixed(1)}`).join(' ');
          const placed = labelById.get(item.id);
          const textCenterX = placed ? placed.x + placed.w / 2 : lx + 8;
          const textCenterY = placed ? placed.y + placed.h / 2 : ly;
          const displaced = placed ? Math.hypot(textCenterX - lx, textCenterY - ly) > 22 : false;
          const anchorX = placed ? (placed.x > lx ? placed.x : placed.x + placed.w) : lx + 8;

          return (
            <g
              key={item.id}
              opacity={dimmed ? 0.2 : 1}
              style={{ cursor: onSelect ? 'pointer' : 'default', transition: 'opacity 140ms ease' }}
              onMouseEnter={() => setHoveredId(item.id)}
              onMouseLeave={() => setHoveredId(null)}
              onClick={() => onSelect?.(item.id)}
            >
              {tail.length > 1 ? (
                <polyline
                  fill="none"
                  stroke={color}
                  strokeWidth={isHovered ? 2.6 : 1.5}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  opacity={isHovered ? 1 : 0.72}
                  points={pts}
                />
              ) : null}
              {displaced && placed ? (
                <line
                  x1={lx}
                  y1={ly}
                  x2={anchorX}
                  y2={textCenterY}
                  stroke={color}
                  strokeOpacity={0.45}
                  strokeWidth={0.9}
                  strokeDasharray="2 2"
                />
              ) : null}
              <circle
                cx={lx}
                cy={ly}
                r={isHovered ? 5.5 : 4}
                fill={color}
                stroke="var(--bg-surface)"
                strokeWidth={1.6}
              />
              {placed ? (
                <text
                  x={placed.x + (placed.x < lx ? placed.w : 0)}
                  y={placed.y + 10.5}
                  textAnchor={placed.x < lx ? 'end' : 'start'}
                  fontSize={10.5}
                  fontWeight={isHovered ? 700 : 600}
                  fill="var(--text-primary)"
                  paintOrder="stroke"
                  stroke="var(--bg-surface)"
                  strokeWidth={3}
                  strokeLinejoin="round"
                >
                  {item.label}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>

      {/* Clean interactive readout bar */}
      <div className="flex min-h-[28px] items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-3 py-1 text-[11.5px] text-[var(--text-secondary)]">
        {hoveredItem && hoveredLast ? (
          <>
            <span className="font-semibold text-[var(--text-primary)]">{hoveredItem.label}</span>
            <span className="tabular font-mono text-[11px]">
              RS-Ratio <strong className="text-[var(--text-primary)]">{hoveredLast.rsRatio.toFixed(2)}</strong>
              {' · '}RS-Mom <strong className="text-[var(--text-primary)]">{hoveredLast.rsMomentum.toFixed(2)}</strong>
            </span>
          </>
        ) : (
          <span className="text-[var(--text-muted)]">
            테마 점 위에 마우스를 올리면 정확한 RS-Ratio와 RS-Momentum을 표시합니다.
          </span>
        )}
      </div>
    </div>
  );
}
