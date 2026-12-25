import { useId } from 'react';

interface SparklineSvgProps {
  readonly values: readonly (number | null | undefined)[];
  readonly width?: number;
  readonly height?: number;
  readonly className?: string;
  readonly baseline?: 'prev' | 'first';
  /** Optional explicit trend sign to force color (e.g. 20D return). */
  readonly trendValue?: number | null;
  /** Optional explicit stroke color (use for non-price macro indicators like inflation/unemployment). */
  readonly color?: string;
}

export function SparklineSvg({
  values,
  width = 116,
  height = 40,
  className = '',
  baseline = 'first',
  trendValue,
  color,
}: SparklineSvgProps) {
  const gradId = useId();
  const nums = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));

  if (nums.length < 2) {
    return (
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className={className}
        aria-hidden="true"
      >
        <line
          x1={4}
          y1={height / 2}
          x2={width - 4}
          y2={height / 2}
          stroke="var(--border-strong)"
          strokeDasharray="3 3"
          strokeWidth={1}
        />
      </svg>
    );
  }

  const min = Math.min(...nums);
  const max = Math.max(...nums);
  const isFlat = max === min;
  const span = isFlat ? 1 : max - min;
  const padX = 4;
  const padR = 7; // room for glowing end-dot
  const padY = 6;
  const innerW = width - padX - padR;
  const innerH = height - padY * 2;

  const toX = (i: number) => padX + (i / (nums.length - 1)) * innerW;
  const toY = (v: number) => (isFlat ? padY + innerH / 2 : padY + innerH - ((v - min) / span) * innerH);

  const first = nums[0]!;
  const prev = nums[nums.length - 2] ?? first;
  const last = nums[nums.length - 1]!;
  const refVal = baseline === 'first' ? first : prev;
  const dirBasis = typeof trendValue === 'number' && Number.isFinite(trendValue) ? trendValue : last - refVal;
  const strokeColor = color ?? (dirBasis > 0 ? 'var(--dir-up)' : dirBasis < 0 ? 'var(--dir-down)' : 'var(--dir-flat)');

  const path = nums.map((v, i) => `${i === 0 ? 'M' : 'L'}${toX(i).toFixed(1)},${toY(v).toFixed(1)}`).join(' ');
  const endX = toX(nums.length - 1);
  const endY = toY(last);
  const area = `${path} L${endX.toFixed(1)},${(height - padY).toFixed(1)} L${padX},${(height - padY).toFixed(1)} Z`;
  const refY = toY(refVal);

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={strokeColor} stopOpacity={0.22} />
          <stop offset="100%" stopColor={strokeColor} stopOpacity={0} />
        </linearGradient>
      </defs>
      <line
        x1={padX}
        y1={refY}
        x2={width - padR}
        y2={refY}
        stroke="var(--chart-axis)"
        strokeOpacity={0.45}
        strokeDasharray="3 3"
        strokeWidth={1}
      />
      <path d={area} fill={`url(#${gradId})`} />
      <path
        d={path}
        fill="none"
        stroke={strokeColor}
        strokeWidth={1.75}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {/* Crisp glowing end-dot */}
      <circle cx={endX} cy={endY} r={5.5} fill={strokeColor} opacity={0.22} />
      <circle cx={endX} cy={endY} r={2.6} fill={strokeColor} stroke="var(--bg-surface)" strokeWidth={1.1} />
    </svg>
  );
}
