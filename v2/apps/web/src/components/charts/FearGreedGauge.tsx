interface FearGreedGaugeProps {
  readonly value: number | null;
  readonly label?: string;
  readonly asOf?: string | null;
}

function describeScore(v: number): { word: string; color: string } {
  if (v < 25) return { word: '극단적 공포', color: 'var(--status-bad)' };
  if (v < 45) return { word: '공포', color: 'var(--status-warn)' };
  if (v <= 55) return { word: '중립', color: 'var(--text-secondary)' };
  if (v <= 75) return { word: '탐욕', color: 'var(--status-good)' };
  return { word: '극단적 탐욕', color: 'var(--status-warn)' };
}

export function FearGreedGauge({ value, label = '공포·탐욕 지수', asOf }: FearGreedGaugeProps) {
  const clamped = typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : null;
  const desc = clamped !== null ? describeScore(clamped) : null;
  const r = 72;
  const cx = 100;
  const cy = 92;
  const ptAt = (score: number): [number, number] => {
    const a = Math.PI * (1 - score / 100);
    return [cx + Math.cos(a) * r, cy - Math.sin(a) * r];
  };
  const arcSeg = (from: number, to: number): string => {
    const [x1, y1] = ptAt(from);
    const [x2, y2] = ptAt(to);
    return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  };
  const angleRad = clamped !== null ? Math.PI * (1 - clamped / 100) : Math.PI / 2;
  // Pointer tick along inner rim of the arc so it never slices through the centered score text!
  const nOuterX = cx + Math.cos(angleRad) * (r + 5);
  const nOuterY = cy - Math.sin(angleRad) * (r + 5);
  const nInnerX = cx + Math.cos(angleRad) * (r - 14);
  const nInnerY = cy - Math.sin(angleRad) * (r - 14);

  return (
    <div className="flex flex-col items-center gap-1">
      <div className="text-[12px] font-semibold text-[var(--text-secondary)]">{label}</div>
      <svg viewBox="0 0 200 110" className="h-[110px] w-[200px]" role="img" aria-label={`${label}: ${clamped !== null ? Math.round(clamped) : '자료 없음'}`}>
        {/* 5-band arc aligned strictly with describeScore (0-25-45-55-75-100) */}
        <path d={arcSeg(0, 25)} fill="none" stroke="var(--status-bad)" strokeWidth={12} strokeLinecap="butt" opacity={0.5} />
        <path d={arcSeg(25, 45)} fill="none" stroke="var(--status-warn)" strokeWidth={12} strokeLinecap="butt" opacity={0.45} />
        <path d={arcSeg(45, 55)} fill="none" stroke="var(--chart-axis)" strokeWidth={12} strokeLinecap="butt" opacity={0.4} />
        <path d={arcSeg(55, 75)} fill="none" stroke="var(--status-good)" strokeWidth={12} strokeLinecap="butt" opacity={0.5} />
        <path d={arcSeg(75, 100)} fill="none" stroke="var(--status-warn)" strokeWidth={12} strokeLinecap="butt" opacity={0.55} />

        {clamped !== null ? (
          <>
            <line x1={nInnerX} y1={nInnerY} x2={nOuterX} y2={nOuterY} stroke="var(--text-primary)" strokeWidth={3} strokeLinecap="round" />
            <circle cx={nInnerX} cy={nInnerY} r={3} fill="var(--text-primary)" />
          </>
        ) : null}

        <text x={cx} y={84} textAnchor="middle" fontSize={26} fontWeight={700} fill="var(--text-primary)" className="tabular">
          {clamped !== null ? Math.round(clamped) : '—'}
        </text>
        <text x={24} y={106} textAnchor="middle" fontSize={10} fill="var(--text-muted)">0</text>
        <text x={176} y={106} textAnchor="middle" fontSize={10} fill="var(--text-muted)">100</text>
      </svg>
      <div className="flex items-center gap-2 text-[12px]">
        <span className="font-semibold" style={{ color: desc?.color ?? 'var(--text-muted)' }}>
          {desc?.word ?? '자료 없음'}
        </span>
        {asOf ? <span className="tabular text-[11px] text-[var(--text-muted)]">{asOf}</span> : null}
      </div>
    </div>
  );
}
