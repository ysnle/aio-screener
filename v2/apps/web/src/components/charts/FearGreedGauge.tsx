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
  const r = 74;
  const cx = 100;
  const cy = 96;
  const angleRad = clamped !== null ? Math.PI * (1 - clamped / 100) : Math.PI / 2;
  const nx = cx + Math.cos(angleRad) * (r - 12);
  const ny = cy - Math.sin(angleRad) * (r - 12);

  return (
    <div className="flex flex-col items-center gap-1">
      <div className="text-[12px] font-semibold text-[var(--text-secondary)]">{label}</div>
      <svg viewBox="0 0 200 112" className="h-[112px] w-[200px]" role="img" aria-label={`${label}: ${clamped !== null ? Math.round(clamped) : '자료 없음'}`}>
        {/* Track segments */}
        <path d="M 26 96 A 74 74 0 0 1 63 32" fill="none" stroke="var(--status-bad)" strokeWidth={12} strokeLinecap="butt" opacity={0.45} />
        <path d="M 63 32 A 74 74 0 0 1 137 32" fill="none" stroke="var(--status-warn)" strokeWidth={12} strokeLinecap="butt" opacity={0.45} />
        <path d="M 137 32 A 74 74 0 0 1 174 96" fill="none" stroke="var(--status-good)" strokeWidth={12} strokeLinecap="butt" opacity={0.45} />

        {clamped !== null ? (
          <>
            <line x1={cx} y1={cy} x2={nx} y2={ny} stroke="var(--text-primary)" strokeWidth={2.5} strokeLinecap="round" />
            <circle cx={cx} cy={cy} r={5} fill="var(--text-primary)" />
          </>
        ) : null}

        <text x={cx} y={84} textAnchor="middle" fontSize={24} fontWeight={700} fill="var(--text-primary)" className="tabular">
          {clamped !== null ? Math.round(clamped) : '—'}
        </text>
        <text x={24} y={108} textAnchor="middle" fontSize={10} fill="var(--text-muted)">0</text>
        <text x={176} y={108} textAnchor="middle" fontSize={10} fill="var(--text-muted)">100</text>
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
