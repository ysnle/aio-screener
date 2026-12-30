import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type { AxisAssessment, ColumnarHistory, IsoDay } from '@aio/contracts';
import { THRESHOLDS } from '@aio/domain';
import { extractSeriesTail } from '@/lib/history';
import { AXIS_NAME_KO, formatShortDate, formatUnitValue } from '@/lib/format';
import { axisStateToTone, StatusBadge } from '@/components/StatusBadge';

export interface RegimeAxisPoint {
  readonly date: IsoDay;
  readonly value: number;
}

export interface RegimeAxisSeriesSpec {
  readonly title: string;
  readonly subtitle: string;
  /** Fixed unit of the plotted series (independent of axis.unit which varies by decidedBy). */
  readonly unit: AxisAssessment['unit'];
  readonly points: readonly RegimeAxisPoint[];
  readonly referenceLines: readonly { readonly value: number; readonly label: string; readonly tone: 'good' | 'warn' | 'bad' | 'muted' }[];
}

function firstSeriesKey(history: ColumnarHistory | null, keys: readonly string[]): string | null {
  if (!history) return null;
  for (const k of keys) {
    if (history.series[k] && history.series[k]!.length > 0) return k;
  }
  return null;
}

export function extractRegimeAxisSeries(
  history: ColumnarHistory | null,
  axis: AxisAssessment,
  through?: IsoDay,
): RegimeAxisSeriesSpec | null {
  if (!history) return null;

  if (axis.axis === 'trend') {
    const key = firstSeriesKey(history, ['spx', 'SPX', '^GSPC', 'spy']);
    if (!key) return null;
    const raw = extractSeriesTail(history, key, 340, through);
    if (raw.length < 205) return null;
    const pts: RegimeAxisPoint[] = [];
    let runningSum = 0;
    for (let i = 0; i < raw.length; i += 1) {
      runningSum += raw[i]!.value;
      if (i >= 200) runningSum -= raw[i - 200]!.value;
      if (i >= 199) {
        const sma200 = runningSum / 200;
        if (sma200 > 0) {
          pts.push({
            date: raw[i]!.date,
            value: Math.round(((raw[i]!.value / sma200) - 1) * 1000) / 10,
          });
        }
      }
    }
    return {
      title: '추세 · S&P 500 200일선 이격률 추이',
      subtitle: `${THRESHOLDS.trend.holdAbovePct}% 선 위는 장기 상승 추세, 아래는 장기 추세 부담 구간입니다.`,
      unit: 'pct',
      points: pts.slice(-126),
      referenceLines: [{ value: THRESHOLDS.trend.holdAbovePct, label: `200일선 (${THRESHOLDS.trend.holdAbovePct}%)`, tone: 'warn' }],
    };
  }

  if (axis.axis === 'breadth') {
    const key = firstSeriesKey(history, ['breadth50', 'pctAbove50']);
    if (!key) return null;
    const pts = extractSeriesTail(history, key, 126, through);
    if (pts.length < 5) return null;
    return {
      title: '시장 폭 · 50일선 위 종목 비율 추이',
      subtitle: `${THRESHOLDS.breadth.broadAtLeast}% 이상은 광범위한 참여(양호), ${THRESHOLDS.breadth.weakBelow}% 미만은 종목 편중·위축(부담) 구간입니다.`,
      unit: 'pct',
      points: pts,
      referenceLines: [
        { value: THRESHOLDS.breadth.broadAtLeast, label: `양호 기준 ${THRESHOLDS.breadth.broadAtLeast}%`, tone: 'good' },
        { value: THRESHOLDS.breadth.weakBelow, label: `부담 기준 ${THRESHOLDS.breadth.weakBelow}%`, tone: 'bad' },
      ],
    };
  }

  if (axis.axis === 'volatility') {
    const key = firstSeriesKey(history, ['vix', 'VIX']);
    if (!key) return null;
    const pts = extractSeriesTail(history, key, 126, through);
    if (pts.length < 5) return null;
    return {
      title: '변동성 · VIX 내재 변동성 추이',
      subtitle: `${THRESHOLDS.volatility.calmBelow} 미만은 안정권, ${THRESHOLDS.volatility.stressAt} 이상은 위험회피 경계 구간으로 분류합니다.`,
      unit: 'index',
      points: pts,
      referenceLines: [
        { value: THRESHOLDS.volatility.calmBelow, label: `안정 기준 ${THRESHOLDS.volatility.calmBelow}`, tone: 'good' },
        { value: THRESHOLDS.volatility.stressAt, label: `경계 기준 ${THRESHOLDS.volatility.stressAt}`, tone: 'bad' },
      ],
    };
  }

  if (axis.axis === 'credit') {
    const key = firstSeriesKey(history, ['hyOas', 'hy_oas', 'hyOasBp', 'bamlh0a0hym2']);
    if (!key) return null;
    const pts = extractSeriesTail(history, key, 126, through);
    if (pts.length < 5) return null;
    return {
      title: '신용 · 미국 하이일드 스프레드(OAS) 추이',
      subtitle: `${THRESHOLDS.credit.tightBelowBp}bp 미만은 신용 완화, ${THRESHOLDS.credit.stressAtBp}bp 이상은 유동성 부담 구간입니다.`,
      unit: 'bp',
      points: pts,
      referenceLines: [
        { value: THRESHOLDS.credit.tightBelowBp, label: `기준 ${THRESHOLDS.credit.tightBelowBp}bp`, tone: 'warn' },
        { value: THRESHOLDS.credit.stressAtBp, label: `부담 ${THRESHOLDS.credit.stressAtBp}bp`, tone: 'bad' },
      ],
    };
  }

  if (axis.axis === 'rates') {
    const key = firstSeriesKey(history, ['dgs10', 'us10y', 'treasury10y', 'tnx']);
    if (!key) return null;
    const raw = extractSeriesTail(history, key, 150, through);
    if (raw.length < 25) return null;
    const unit = history.meta[key]?.unit;
    const pts: RegimeAxisPoint[] = [];
    for (let i = 20; i < raw.length; i += 1) {
      const diff = raw[i]!.value - raw[i - 20]!.value;
      const bp = unit === 'bp' ? diff : diff * 100;
      pts.push({ date: raw[i]!.date, value: Math.round(bp) });
    }
    const moveBp = THRESHOLDS.rates.move20dBp;
    return {
      title: '금리 · 미국 10년물 20거래일 변동폭(bp) 추이',
      subtitle: `±${moveBp}bp 이내 안정권 대비 단기 금리 급등락 압력을 확인합니다.`,
      unit: 'bp',
      points: pts.slice(-126),
      referenceLines: [
        { value: moveBp, label: `+${moveBp}bp 상한`, tone: 'bad' },
        { value: 0, label: '0bp', tone: 'muted' },
        { value: -moveBp, label: `-${moveBp}bp 하한`, tone: 'good' },
      ],
    };
  }

  if (axis.axis === 'leadership') {
    const key = firstSeriesKey(history, ['sox', 'SOX', '^SOX']);
    if (!key) return null;
    const raw = extractSeriesTail(history, key, 378, through);
    if (raw.length < 253) return null;
    const pts: RegimeAxisPoint[] = [];
    for (let i = 251; i < raw.length; i += 1) {
      const start = i - 251;
      let peak = 0;
      for (let k = start; k <= i; k += 1) {
        if (raw[k]!.value > peak) peak = raw[k]!.value;
      }
      if (peak > 0) {
        pts.push({
          date: raw[i]!.date,
          value: Math.round(((raw[i]!.value / peak) - 1) * 1000) / 10,
        });
      }
    }
    return {
      title: '주도력 · 반도체 지수(SOX) 52주 고점 대비 낙폭 추이',
      subtitle: '고점 대비 -20% 이하 하락 시 주도주 약세 부담으로 점검합니다.',
      unit: 'pct',
      points: pts.slice(-126),
      referenceLines: [{ value: -20, label: '주의 기준 -20%', tone: 'bad' }],
    };
  }

  return null;
}

interface RegimeAxisHistoryChartProps {
  readonly axis: AxisAssessment;
  readonly history: ColumnarHistory | null;
  readonly through?: IsoDay;
  readonly onClose: () => void;
}

export function RegimeAxisHistoryChart({
  axis,
  history,
  through,
  onClose,
}: RegimeAxisHistoryChartProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const spec = useMemo(() => extractRegimeAxisSeries(history, axis, through), [axis, history, through]);

  if (!spec || spec.points.length < 2) {
    return (
      <div className="mt-3 flex items-center justify-between rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-2.5 text-[12px] text-[var(--text-secondary)]">
        <span>{AXIS_NAME_KO[axis.axis]} 축의 최근 추이 시계열이 아직 충분히 적재되지 않았습니다.</span>
        <button
          type="button"
          onClick={onClose}
          aria-label="축 추이 닫기"
          className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[var(--text-muted)] hover:bg-[var(--bg-subtle)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    );
  }

  const pts = spec.points;
  const allVals = [...pts.map((p) => p.value), ...spec.referenceLines.map((r) => r.value)];
  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const pad = Math.max(0.5, (rawMax - rawMin) * 0.12);
  const minV = rawMin - pad;
  const maxV = rawMax + pad;
  const span = Math.max(1e-6, maxV - minV);

  const W = 740;
  const H = 164;
  const PAD = { t: 12, r: 16, b: 22, l: 48 };
  const pw = W - PAD.l - PAD.r;
  const ph = H - PAD.t - PAD.b;
  const xOf = (i: number) => PAD.l + (i / (pts.length - 1)) * pw;
  const yOf = (v: number) => PAD.t + ((maxV - v) / span) * ph;

  const lineD = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${xOf(i).toFixed(1)},${yOf(p.value).toFixed(1)}`).join(' ');
  const areaD = `${lineD} L${xOf(pts.length - 1).toFixed(1)},${(H - PAD.b).toFixed(1)} L${xOf(0).toFixed(1)},${(H - PAD.b).toFixed(1)} Z`;

  const safeIdx = hoverIdx !== null && hoverIdx >= 0 && hoverIdx < pts.length ? hoverIdx : pts.length - 1;
  const activePt = pts[safeIdx]!;
  const seriesMin = Math.min(...pts.map((p) => p.value));
  const seriesMax = Math.max(...pts.map((p) => p.value));

  const toneStroke = (tone: 'good' | 'warn' | 'bad' | 'muted') =>
    tone === 'good'
      ? 'var(--status-good)'
      : tone === 'bad'
        ? 'var(--status-bad)'
        : tone === 'warn'
          ? 'var(--status-warn)'
          : 'var(--border-strong)';

  return (
    <div
      className="mt-3 rounded-[var(--radius-control)] border border-[var(--border-strong)]/80 bg-[var(--bg-surface)] p-3.5"
      aria-label={`${AXIS_NAME_KO[axis.axis]} 최근 추이 차트`}
    >
      <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="m-0 text-[13.5px] font-bold text-[var(--text-primary)]">{spec.title}</h3>
            <StatusBadge tone={axisStateToTone(axis.state)} className="px-2 py-0 text-[10.5px]">
              {pts[pts.length - 1]!.date} · {formatUnitValue(pts[pts.length - 1]!.value, spec.unit)} · {axis.label}
            </StatusBadge>
          </div>
          <p className="mt-0.5 mb-0 text-[11.5px] text-[var(--text-secondary)]">{spec.subtitle}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="tabular text-[11px] text-[var(--text-muted)]">
            {pts.length}거래일 범위 {formatUnitValue(seriesMin, spec.unit)} ~ {formatUnitValue(seriesMax, spec.unit)}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="축 추이 닫기"
            className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-[164px] w-full"
        onMouseLeave={() => setHoverIdx(null)}
        onMouseMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) return;
          const scale = Math.min(rect.width / W, rect.height / H);
          if (!(scale > 0)) return;
          const offsetX = (rect.width - W * scale) / 2;
          const svgX = (e.clientX - rect.left - offsetX) / scale;
          const idx = Math.max(0, Math.min(pts.length - 1, Math.round(((svgX - PAD.l) / pw) * (pts.length - 1))));
          setHoverIdx(idx);
        }}
      >
        <defs>
          <linearGradient id={`regime-axis-fill-${axis.axis}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.22" />
            <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {[minV, (minV + maxV) / 2, maxV].map((lvl, idx) => (
          <g key={idx}>
            <line x1={PAD.l} x2={W - PAD.r} y1={yOf(lvl)} y2={yOf(lvl)} stroke="var(--chart-grid)" />
            <text x={PAD.l - 6} y={yOf(lvl) + 3.5} textAnchor="end" className="fill-[var(--text-muted)] text-[9.5px] tabular">
              {formatUnitValue(lvl, spec.unit)}
            </text>
          </g>
        ))}

        {spec.referenceLines.map((ref) => {
          const y = yOf(ref.value);
          if (y < PAD.t - 4 || y > H - PAD.b + 4) return null;
          return (
            <g key={ref.label}>
              <line
                x1={PAD.l}
                x2={W - PAD.r}
                y1={y}
                y2={y}
                stroke={toneStroke(ref.tone)}
                strokeDasharray="4 4"
                strokeWidth={1.2}
                opacity={0.75}
              />
              <text
                x={W - PAD.r - 4}
                y={y - 3.5}
                textAnchor="end"
                fill={toneStroke(ref.tone)}
                stroke="var(--bg-surface)"
                strokeWidth={3.5}
                paintOrder="stroke"
                className="text-[9.5px] font-semibold"
              >
                {ref.label}
              </text>
            </g>
          );
        })}

        <path d={areaD} fill={`url(#regime-axis-fill-${axis.axis})`} />
        <path d={lineD} fill="none" stroke="var(--accent)" strokeWidth={2} />

        <line
          x1={xOf(safeIdx)}
          x2={xOf(safeIdx)}
          y1={PAD.t}
          y2={H - PAD.b}
          stroke="var(--text-muted)"
          strokeDasharray="3 3"
          opacity={hoverIdx !== null ? 0.85 : 0.35}
        />
        <circle
          cx={xOf(safeIdx)}
          cy={yOf(activePt.value)}
          r={4}
          fill="var(--accent)"
          stroke="var(--bg-surface)"
          strokeWidth={1.8}
        />

        <text x={PAD.l} y={H - 5} className="fill-[var(--text-muted)] text-[9.5px] tabular">
          {formatShortDate(pts[0]!.date)}
        </text>
        <text x={PAD.l + pw / 2} y={H - 5} textAnchor="middle" className="fill-[var(--text-secondary)] text-[10px] font-semibold tabular">
          {activePt.date} · {formatUnitValue(activePt.value, spec.unit)}
        </text>
        <text x={W - PAD.r} y={H - 5} textAnchor="end" className="fill-[var(--text-muted)] text-[9.5px] tabular">
          {formatShortDate(pts.at(-1)!.date)}
        </text>
      </svg>
    </div>
  );
}
