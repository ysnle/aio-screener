import { consistentBreadth, supportsBreadthReading } from '@/lib/breadth-evidence';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type {
  AxisAssessment,
  BreadthIndexCard,
  ColumnarHistory,
  KrInvestorFlowSummary,
  MarketBreadthSnapshot,
  ScreenReading,
  ScreenerStockRow,
} from '@aio/contracts';
import { THRESHOLDS } from '@aio/domain';
import { formatShortDate } from '@/lib/format';
import { useUserUniverse } from '@/lib/user-universe';
import { SectionReadingCard } from './SectionReadingCard';
import { axisStateToTone, StatusBadge } from './StatusBadge';

interface MarketBreadthSectionProps {
  readonly krSession?: string | null;
  readonly breadth: MarketBreadthSnapshot | undefined;
  readonly history: ColumnarHistory | null;
  readonly reading: ScreenReading | undefined;
  readonly breadthAxis?: AxisAssessment;
  readonly krFlows?: KrInvestorFlowSummary;
  readonly screenerRows?: readonly ScreenerStockRow[];
  readonly onAskAi?: (prompt: string) => void;
}

function fmtFlowEok(v: number | null): string {
  if (v === null || !Number.isFinite(v)) return '—';
  const sign = v > 0 ? '+' : '';
  if (Math.abs(v) >= 10000) return `${sign}${(v / 10000).toFixed(2)}조`;
  return `${sign}${v.toLocaleString('ko-KR')}억`;
}

function barColorOf(pct: number | null): string {
  if (pct === null) return 'var(--chart-axis)';
  if (pct >= THRESHOLDS.breadth.broadAtLeast) return 'var(--status-good)';
  if (pct >= THRESHOLDS.breadth.weakBelow) return 'var(--status-warn)';
  return 'var(--status-bad)';
}

function DeltaPp({ value }: { readonly value: number | null }) {
  if (value === null || !Number.isFinite(value)) return <span className="text-[11px] text-[var(--text-muted)]">—</span>;
  const cls = value > 0 ? 'text-[var(--status-good)]' : value < 0 ? 'text-[var(--status-bad)]' : 'text-[var(--text-muted)]';
  return (
    <span className={`tabular text-[11.5px] font-semibold ${cls}`}>
      {value > 0 ? '+' : ''}
      {value.toFixed(1)}%p
    </span>
  );
}

interface ChartPoint {
  readonly date: string;
  readonly sma20: number | null;
  readonly sma50: number | null;
  readonly sma200: number | null;
}

function SmaHistoryLineChart({
  points,
  title,
  subtitle,
}: {
  readonly points: readonly ChartPoint[];
  readonly title: string;
  readonly subtitle: string;
}) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [show20, setShow20] = useState(true);
  const [show50, setShow50] = useState(true);
  const [show200, setShow200] = useState(true);

  useEffect(() => {
    setHoverIdx(null);
  }, [points.length]);

  const W = 720;
  const H = 220;
  const PAD = { top: 14, right: 16, bottom: 26, left: 38 };
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;

  const xOf = (i: number) => PAD.left + (points.length <= 1 ? 0 : (i / (points.length - 1)) * plotW);
  const yOf = (v: number) => PAD.top + ((100 - Math.max(0, Math.min(100, v))) / 100) * plotH;

  const buildPath = (picker: (p: ChartPoint) => number | null): string => {
    const segs: string[] = [];
    let drawing = false;
    points.forEach((pt, idx) => {
      const v = picker(pt);
      if (v === null) {
        drawing = false;
        return;
      }
      segs.push(`${drawing ? 'L' : 'M'}${xOf(idx).toFixed(1)},${yOf(v).toFixed(1)}`);
      drawing = true;
    });
    return segs.join(' ');
  };

  const xTicks = useMemo(() => {
    if (points.length < 2) return [];
    const lastIdx = points.length - 1;
    const step = Math.max(1, Math.floor(lastIdx / 5));
    const minGap = Math.max(1, Math.floor(step * 0.5));
    const ticks: number[] = [];
    for (let i = 0; i < points.length; i += step) ticks.push(i);
    const prev = ticks.at(-1);
    if (prev !== undefined && prev !== lastIdx) {
      if (lastIdx - prev < minGap) {
        ticks[ticks.length - 1] = lastIdx;
      } else {
        ticks.push(lastIdx);
      }
    }
    return ticks;
  }, [points.length]);

  const safeHoverIdx = hoverIdx !== null && hoverIdx >= 0 && hoverIdx < points.length ? hoverIdx : null;
  const activePt = safeHoverIdx !== null ? points[safeHoverIdx] : points.at(-1) ?? null;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="m-0 text-[14px] font-bold text-[var(--text-primary)]">{title}</h4>
          <span className="tabular text-[11px] text-[var(--text-muted)]">{subtitle}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-[11.5px]">
          <button
            type="button"
            onClick={() => setShow20((v) => !v)}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] border px-2 py-0.5 ${
              show20 ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]' : 'border-transparent bg-[var(--bg-subtle)] text-[var(--text-muted)] line-through'
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-[#2563eb]" />
            SMA20
          </button>
          <button
            type="button"
            onClick={() => setShow50((v) => !v)}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] border px-2 py-0.5 ${
              show50 ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]' : 'border-transparent bg-[var(--bg-subtle)] text-[var(--text-muted)] line-through'
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-[#d97706]" />
            SMA50
          </button>
          <button
            type="button"
            onClick={() => setShow200((v) => !v)}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-pill)] border px-2 py-0.5 ${
              show200 ? 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)]' : 'border-transparent bg-[var(--bg-subtle)] text-[var(--text-muted)] line-through'
            }`}
          >
            <span className="h-2 w-2 rounded-full bg-[#7c3aed]" />
            SMA200
          </button>
        </div>
      </div>

      <div className="relative rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="h-[220px] w-full overflow-visible"
          onMouseLeave={() => setHoverIdx(null)}
          onMouseMove={(e) => {
            if (points.length < 2) return;
            const rect = e.currentTarget.getBoundingClientRect();
            if (rect.width <= 0 || rect.height <= 0) return;
            const scale = Math.min(rect.width / W, rect.height / H);
            if (!(scale > 0)) return;
            const offsetX = (rect.width - W * scale) / 2;
            const svgX = (e.clientX - rect.left - offsetX) / scale;
            const relX = svgX - PAD.left;
            const idx = Math.max(0, Math.min(points.length - 1, Math.round((relX / plotW) * (points.length - 1))));
            setHoverIdx(idx);
          }}
        >
          {[0, 25, 50, 75, 100].map((lvl) => (
            <g key={lvl}>
              <line
                x1={PAD.left}
                x2={W - PAD.right}
                y1={yOf(lvl)}
                y2={yOf(lvl)}
                stroke={lvl === 50 ? 'var(--border-strong)' : 'var(--chart-grid)'}
                strokeDasharray={lvl === 50 ? '4 4' : undefined}
                strokeWidth={lvl === 50 ? 1.2 : 1}
              />
              <text
                x={PAD.left - 6}
                y={yOf(lvl) + 3.5}
                textAnchor="end"
                className="fill-[var(--text-muted)] text-[10px] tabular"
              >
                {lvl}%
              </text>
            </g>
          ))}

          {xTicks.map((idx) => (
            <text
              key={idx}
              x={xOf(idx)}
              y={H - 6}
              textAnchor="middle"
              className="fill-[var(--text-muted)] text-[10px] tabular"
            >
              {formatShortDate(points[idx]?.date)}
            </text>
          ))}

          {show200 ? (
            <path d={buildPath((p) => p.sma200)} fill="none" stroke="#7c3aed" strokeWidth="1.8" strokeDasharray="3 2" />
          ) : null}
          {show50 ? (
            <path d={buildPath((p) => p.sma50)} fill="none" stroke="#d97706" strokeWidth="2" />
          ) : null}
          {show20 ? (
            <path d={buildPath((p) => p.sma20)} fill="none" stroke="#2563eb" strokeWidth="1.9" />
          ) : null}

          {safeHoverIdx !== null && activePt ? (
            <>
              <line
                x1={xOf(safeHoverIdx)}
                x2={xOf(safeHoverIdx)}
                y1={PAD.top}
                y2={H - PAD.bottom}
                stroke="var(--text-muted)"
                strokeDasharray="3 3"
                strokeWidth={1}
              />
              {show20 && typeof activePt.sma20 === 'number' ? (
                <circle cx={xOf(safeHoverIdx)} cy={yOf(activePt.sma20)} r={4} fill="#2563eb" stroke="#fff" strokeWidth={1.5} />
              ) : null}
              {show50 && typeof activePt.sma50 === 'number' ? (
                <circle cx={xOf(safeHoverIdx)} cy={yOf(activePt.sma50)} r={4} fill="#d97706" stroke="#fff" strokeWidth={1.5} />
              ) : null}
              {show200 && typeof activePt.sma200 === 'number' ? (
                <circle cx={xOf(safeHoverIdx)} cy={yOf(activePt.sma200)} r={4} fill="#7c3aed" stroke="#fff" strokeWidth={1.5} />
              ) : null}
            </>
          ) : null}
        </svg>

        {activePt ? (
          <div className="mt-1 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] px-2 pt-1.5 text-[11.5px] tabular">
            <span className="font-mono font-semibold text-[var(--text-secondary)]">
              {hoverIdx !== null ? activePt.date : `최근 ${activePt.date}`}
            </span>
            <div className="flex flex-wrap items-center gap-3">
              <span className="text-[var(--text-primary)]">
                <span aria-hidden="true" style={{ color: '#2563eb' }}>● </span>SMA20 <strong>{activePt.sma20 !== null ? `${activePt.sma20.toFixed(1)}%` : '—'}</strong>
              </span>
              <span className="text-[var(--text-primary)]">
                <span aria-hidden="true" style={{ color: '#d97706' }}>● </span>SMA50 <strong>{activePt.sma50 !== null ? `${activePt.sma50.toFixed(1)}%` : '—'}</strong>
              </span>
              <span className="text-[var(--text-primary)]">
                <span aria-hidden="true" style={{ color: '#7c3aed' }}>● </span>SMA200 <strong>{activePt.sma200 !== null ? `${activePt.sma200.toFixed(1)}%` : '—'}</strong>
              </span>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

function BreadthGaugeCard({ card }: { readonly card: BreadthIndexCard }) {
  const rows = [
    { label: 'SMA 20', value: card.sma20Pct, delta: card.sma20Delta1dPp, eligible: card.eligible20 },
    { label: 'SMA 50', value: card.sma50Pct, delta: card.sma50Delta1dPp, eligible: card.eligible50 },
    { label: 'SMA 200', value: card.sma200Pct, delta: card.sma200Delta1dPp, eligible: card.eligible200 },
    ...(card.bothSma50And200Pct !== undefined && card.bothSma50And200Pct !== null
      ? [{ label: '50·200', value: card.bothSma50And200Pct, delta: null, eligible: card.eligibleBoth50And200 ?? card.eligible200 }]
      : []),
  ];

  return (
    <article className="aio-card flex flex-col justify-between gap-3 p-4 sm:p-5">
      <div>
        <div className="mb-3 flex items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-2">
            <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">{card.name}</h3>
            <span className="tabular text-[11.5px] text-[var(--text-muted)]">
              {card.universeLabel} {card.memberCount.toLocaleString('en-US')}종목
            </span>
          </div>
          {card.advanceRatioPct !== null ? (
            <StatusBadge
              tone={card.advanceRatioPct >= 60 ? 'good' : card.advanceRatioPct >= 40 ? 'warn' : 'bad'}
              className="px-2 py-0 text-[10.5px]"
            >
              상승 {card.advanceRatioPct.toFixed(0)}%
            </StatusBadge>
          ) : null}
        </div>

        <div className="space-y-3">
          {rows.map((r) => (
            <div key={r.label} className="grid grid-cols-[58px_minmax(0,1fr)_52px_52px] items-center gap-2.5">
              <span className="text-[12px] font-semibold text-[var(--text-secondary)]">{r.label}{r.eligible > 0 && <small className="block font-normal">{r.eligible}종목</small>}</span>
              <div className="relative h-3 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                {/* 50% midpoint marker */}
                <span
                  className="pointer-events-none absolute bottom-0 left-1/2 top-0 z-10 w-[1.5px] -translate-x-1/2 bg-[var(--border-strong)]"
                  aria-hidden="true"
                />
                {r.value !== null ? (
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.max(0, Math.min(100, r.value))}%`,
                      backgroundColor: barColorOf(r.value),
                      opacity: 0.9,
                    }}
                  />
                ) : null}
              </div>
              <span className="tabular text-right text-[13.5px] font-bold text-[var(--text-primary)]">
                {r.value !== null ? `${r.value.toFixed(1)}%` : '—'}
              </span>
              <div className="text-right">
                <DeltaPp value={r.delta} />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="space-y-1 border-t border-[var(--border-subtle)] pt-2.5 text-[11px] leading-relaxed text-[var(--text-muted)] tabular">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span>
            상승 {card.advances?.toLocaleString('en-US') ?? '—'} · 하락 {card.declines?.toLocaleString('en-US') ?? '—'}
          </span>
          <span>
            급등(+4%) <strong className="text-dir-up">{card.up4Count ?? '—'}</strong> · 급락(-4%){' '}
            <strong className="text-dir-down">{card.down4Count ?? '—'}</strong>
          </span>
        </div>
        {card.sma50Range12m ? (
          <div>
            SMA50 12개월 최저 {card.sma50Range12m.min.toFixed(1)}% ({formatShortDate(card.sma50Range12m.minDate)}) · 최고{' '}
            {card.sma50Range12m.max.toFixed(1)}% ({formatShortDate(card.sma50Range12m.maxDate)})
          </div>
        ) : (
          <div>이동평균선별로 계산 가능한 종목 수가 다릅니다.</div>
        )}
      </div>
    </article>
  );
}

export function MarketBreadthSection({
  breadth,
  krSession,
  history,
  reading,
  breadthAxis,
  krFlows,
  screenerRows = [],
  onAskAi,
}: MarketBreadthSectionProps) {
  const [windowLen, setWindowLen] = useState<'6m' | '12m'>('6m');
  const sliceCount = windowLen === '6m' ? 126 : 252;
  const universe = useUserUniverse();

  const myBreadth = useMemo(() => {
    if (universe.heldSymbols.length === 0 || screenerRows.length === 0) return null;
    const bySym = new Map<string, ScreenerStockRow>();
    for (const r of screenerRows) bySym.set(r.symbol.toUpperCase(), r);
    let total50 = 0;
    let above50 = 0;
    let total200 = 0;
    let above200 = 0;
    for (const sym of universe.heldSymbols) {
      const row = bySym.get(sym);
      if (!row || row.asOf !== (row.market === 'KR' ? krSession : breadth?.asOf)) continue;
      if (row.vs50 !== null) {
        total50 += 1;
        if (row.vs50 > 0) above50 += 1;
      }
      if (row.vs200 !== null) {
        total200 += 1;
        if (row.vs200 > 0) above200 += 1;
      }
    }
    if (total50 === 0 && total200 === 0) return null;
    return { total50, above50, total200, above200 };
  }, [screenerRows, universe.heldSymbols, krSession, breadth?.asOf]);

  const sp500Points = useMemo<ChartPoint[]>(() => {
    if (!history) return [];
    const b20 = history.series['breadth20'] ?? [];
    const b50 = history.series['breadth50'] ?? [];
    const b200 = history.series['breadth200'] ?? [];
    const out: ChartPoint[] = [];
    for (let i = 0; i < history.dates.length; i += 1) {
      const d = history.dates[i];
      if (!d) continue;
      const v20 = typeof b20[i] === 'number' ? b20[i]! : null;
      const v50 = typeof b50[i] === 'number' ? b50[i]! : null;
      const v200 = typeof b200[i] === 'number' ? b200[i]! : null;
      if (v20 === null && v50 === null && v200 === null) continue;
      out.push({ date: d, sma20: v20, sma50: v50, sma200: v200 });
    }
    return out.slice(-sliceCount);
  }, [history, sliceCount]);

  const breadthExtremes = useMemo(() => {
    if (!history) return null;
    const nh = history.series['breadthNewHighs'] ?? [];
    const nl = history.series['breadthNewLows'] ?? [];
    const u4 = history.series['breadthUp4'] ?? [];
    const d4 = history.series['breadthDown4'] ?? [];
    const lastValidOf = (arr: readonly (number | null)[]) => {
      for (let i = arr.length - 1; i >= 0; i -= 1) {
        const v = arr[i];
        if (typeof v === 'number' && Number.isFinite(v)) return { val: v, date: history.dates[i] ?? '' };
      }
      return null;
    };
    const recentRows: Array<{ date: string; up4: number | null; down4: number | null; nh: number | null; nl: number | null }> = [];
    for (let i = history.dates.length - 1; i >= 0 && recentRows.length < 10; i -= 1) {
      const u = typeof u4[i] === 'number' ? u4[i]! : null;
      const d = typeof d4[i] === 'number' ? d4[i]! : null;
      const h = typeof nh[i] === 'number' ? nh[i]! : null;
      const l = typeof nl[i] === 'number' ? nl[i]! : null;
      if (u === null && d === null && h === null && l === null) continue;
      recentRows.push({ date: history.dates[i]!, up4: u, down4: d, nh: h, nl: l });
    }
    return {
      newHighs: lastValidOf(nh),
      newLows: lastValidOf(nl),
      up4: lastValidOf(u4),
      down4: lastValidOf(d4),
      recentRows: recentRows.reverse(),
    };
  }, [history]);

  const contributors = breadth?.contributors;

  return (
    <div className="flex flex-col gap-4">
      <section className="aio-card space-y-2 p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center rounded-[var(--radius-pill)] bg-[var(--accent-soft)] px-2.5 py-0.5 text-[10.5px] font-bold tracking-wide text-[var(--accent)]">
            MARKET BREADTH
          </span>
          {breadthAxis ? (
            <StatusBadge tone={axisStateToTone(breadthAxis.state)}>
              시장 폭 판정 · 50일선 기준 {breadthAxis.label}
              {breadthAxis.value !== null ? ` (${breadthAxis.value.toFixed(1)}%)` : ''}
            </StatusBadge>
          ) : null}
          {breadth ? (
            <span className="tabular text-[11.5px] text-[var(--text-muted)]">
              미국 {breadth.asOf} · 한국 {krSession ?? '기준일 확인 중'}
            </span>
          ) : null}
        </div>
        <h2 className="m-0 text-[19px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
          이동평균선 위 종목 비율
        </h2>
        <p className="m-0 max-w-[92ch] text-[13px] leading-relaxed text-[var(--text-secondary)]">
          각 시장에서 종가가 단순이동평균(SMA) 위에 있는 종목의 비율입니다. 20일선은 단기 반등 확산, 50일선은 중기 참여도, 200일선은 장기 추세 체력을 보여 줍니다. 시장 폭 판정은 50일선 위 비율이 {THRESHOLDS.breadth.broadAtLeast}% 이상이면 양호, {THRESHOLDS.breadth.weakBelow}% 미만이면 부담입니다. 부담 판정 후에는 {THRESHOLDS.breadth.holdExitAt}% 이상으로 회복해야 해제됩니다.
        </p>
      </section>

      {reading && supportsBreadthReading(reading) ? (
        <SectionReadingCard
          title="시장 폭 AI 종합 해석"
          paragraphs={reading.text.split(/\n+/).filter(Boolean)}
          onAskAi={onAskAi ? () => onAskAi('현재 S&P 500·나스닥·러셀 2000·한국 시장 폭(SMA 20/50/200) 괴리가 의미하는 바와 확인해야 할 조건을 정리해 줘') : undefined}
        />
      ) : null}

      {breadth && breadth.indices.length > 0 ? (
        <section className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-4" aria-label="미국·한국 시장 폭 카드">
          {breadth.indices.map((idxCard) => (
            consistentBreadth(idxCard, breadthAxis?.value) ? (
              <BreadthGaugeCard key={idxCard.id} card={idxCard} />
            ) : (
              <div key={idxCard.id} className="aio-card p-4 text-sm">
                <strong>S&amp;P 500 · {breadth.asOf}</strong>
                <p>종목별 집계와 판정 자료의 기준을 확인 중입니다. 아래 추이에서 판정에 쓰인 비율을 확인하세요.</p>
              </div>
            )
          ))}
        </section>
      ) : (
        <div className="aio-card p-6 text-center text-[13px] text-[var(--text-secondary)]">
          시장 폭 데이터를 불러오는 중입니다.
        </div>
      )}

      {/* Korean Investor Flows (Foreign / Institution / Individual) */}
      {krFlows && (krFlows.kospi || krFlows.kosdaq) ? (
        <section className="aio-card space-y-3 p-4 sm:p-5" aria-label="한국 증시 투자자별 수급">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-[4px] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10px] font-bold text-[var(--accent)]">
                  한국 수급
                </span>
                <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
                  코스피 · 코스닥 투자자별 순매수 추이 (단위: {krFlows.unit})
                </h3>
              </div>
              <p className="mt-0.5 mb-0 text-[12px] text-[var(--text-secondary)]">{krFlows.summary}</p>
            </div>
            <span className="tabular text-[11px] text-[var(--text-muted)]">
              {krFlows.asOf} 확정 집계 · {krFlows.source}
            </span>
          </div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 tabular">
            {(
              [
                ['코스피 (KOSPI)', krFlows.kospi],
                ['코스닥 (KOSDAQ)', krFlows.kosdaq],
              ] as const
            ).map(([label, bucket]) =>
              bucket ? (
                <div key={label} className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/45 p-3">
                  <div className="mb-2 flex items-center justify-between text-[12.5px] font-bold text-[var(--text-primary)]">
                    <span>{label}</span>
                    <span className="text-[11px] font-normal text-[var(--text-muted)]">{bucket.asOf}</span>
                  </div>
                  <table className="w-full border-collapse text-[12px]">
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] text-[11px] text-[var(--text-muted)]">
                        <th className="py-1 text-left font-medium">투자자</th>
                        <th className="py-1 text-right font-medium">1일</th>
                        <th className="py-1 text-right font-medium">5일 누적</th>
                        <th className="py-1 text-right font-medium">20일 누적</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {(
                        [
                          ['외국인', bucket.foreign1d, bucket.foreign5d, bucket.foreign20d],
                          ['기관', bucket.institution1d, bucket.institution5d, bucket.institution20d],
                          ['개인', bucket.individual1d, bucket.individual5d, bucket.individual20d],
                        ] as const
                      ).map(([inv, d1, d5, d20]) => (
                        <tr key={inv}>
                          <td className="py-1.5 font-semibold text-[var(--text-primary)]">{inv}</td>
                          {[d1, d5, d20].map((val, idx) => (
                            <td
                              key={idx}
                              className={`py-1.5 text-right font-semibold ${
                                val === null
                                  ? 'text-[var(--text-muted)]'
                                  : val > 0
                                    ? 'text-dir-up'
                                    : val < 0
                                      ? 'text-dir-down'
                                      : 'text-[var(--text-primary)]'
                              }`}
                            >
                              {fmtFlowEok(val)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null,
            )}
          </div>
        </section>
      ) : null}

      {/* History Range Toggle + S&P 500 Multi-line SMA Chart */}
      <section className="aio-card space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5">
            {(
              [
                ['6m', '최근 6개월'],
                ['12m', '최근 12개월'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setWindowLen(k)}
                className={`cursor-pointer rounded-[6px] border-0 px-3 py-1 text-[12px] font-semibold ${
                  windowLen === k
                    ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-xs'
                    : 'bg-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {sp500Points.length >= 2 ? (
            <span className="tabular text-[11.5px] text-[var(--text-muted)]">
              {sp500Points[0]!.date} ~ {sp500Points.at(-1)!.date} · {sp500Points.length}거래일
            </span>
          ) : null}
        </div>

        <SmaHistoryLineChart
          points={sp500Points}
          title="S&P 500 이동평균선 위 종목 비율 추이"
          subtitle="점선은 계산 대상 종목의 절반이 이동평균선을 넘는 지점입니다. 시장 폭 판정에는 50일선 위 비율을 사용합니다."
        />
      </section>

      {/* Secondary Breadth Signals & Contributors */}
      <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        <div className="aio-card space-y-3 p-4 sm:p-5">
          <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
            신고가·신저가 및 급등락(±4%) 추이
          </h3>
          {breadthExtremes ? (
            <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2.5">
                  <div className="text-[11px] text-[var(--text-muted)]">52주 신고가</div>
                  <div className="kpi-num mt-0.5 text-[18px] font-bold text-dir-up">
                    {breadthExtremes.newHighs?.val ?? '—'}
                  </div>
                </div>
                <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2.5">
                  <div className="text-[11px] text-[var(--text-muted)]">52주 신저가</div>
                  <div className="kpi-num mt-0.5 text-[18px] font-bold text-dir-down">
                    {breadthExtremes.newLows?.val ?? '—'}
                  </div>
                </div>
                <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2.5">
                  <div className="text-[11px] text-[var(--text-muted)]">+4% 급등</div>
                  <div className="kpi-num mt-0.5 text-[18px] font-bold text-dir-up">
                    {breadthExtremes.up4?.val ?? '—'}
                  </div>
                </div>
                <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] p-2.5">
                  <div className="text-[11px] text-[var(--text-muted)]">-4% 급락</div>
                  <div className="kpi-num mt-0.5 text-[18px] font-bold text-dir-down">
                    {breadthExtremes.down4?.val ?? '—'}
                  </div>
                </div>
              </div>

              {breadthExtremes.recentRows.length > 0 ? (
                <div tabIndex={0} className="overflow-x-auto">
                  <table className="w-full border-collapse text-[12px] tabular">
                    <thead>
                      <tr className="border-b border-[var(--border-subtle)] text-left text-[11px] text-[var(--text-muted)]">
                        <th className="py-1.5 pr-2 font-semibold">거래일</th>
                        <th className="px-2 py-1.5 text-right font-semibold">+4% 급등</th>
                        <th className="px-2 py-1.5 text-right font-semibold">-4% 급락</th>
                        <th className="px-2 py-1.5 text-right font-semibold">신고가</th>
                        <th className="pl-2 py-1.5 text-right font-semibold">신저가</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {breadthExtremes.recentRows.slice().reverse().slice(0, 7).map((r) => (
                        <tr key={r.date}>
                          <td className="py-1.5 pr-2 text-[var(--text-secondary)]">{formatShortDate(r.date)}</td>
                          <td className="px-2 py-1.5 text-right font-semibold text-dir-up">{r.up4 ?? '—'}</td>
                          <td className="px-2 py-1.5 text-right font-semibold text-dir-down">{r.down4 ?? '—'}</td>
                          <td className="px-2 py-1.5 text-right">{r.nh ?? '—'}</td>
                          <td className="pl-2 py-1.5 text-right">{r.nl ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </>
          ) : (
            <p className="m-0 text-[12px] text-[var(--text-muted)]">보조 폭 시계열이 없습니다.</p>
          )}
        </div>

        <div className="aio-card space-y-3 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
              최근 세션 폭 기여 종목 (S&amp;P 500)
            </h3>
            {contributors?.date ? (
              <span className="tabular text-[11px] text-[var(--text-muted)]">{contributors.date}</span>
            ) : null}
          </div>

          {contributors ? (
            <div className="space-y-3 text-[12px]">
              <div>
                <div className="mb-1.5 text-[11.5px] font-semibold text-dir-up">+4% 이상 급등 주도</div>
                {contributors.up4.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {contributors.up4.map((c) => (
                      <Link
                        key={c.symbol}
                        to={`/stock/${encodeURIComponent(c.symbol)}`}
                        className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--dir-up-bg)] px-2.5 py-1 font-mono text-[11.5px] font-semibold text-dir-up no-underline hover:border-current"
                      >
                        {c.symbol}
                        <span className="tabular font-sans">+{c.changePct.toFixed(1)}%</span>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <span className="text-[var(--text-muted)]">해당 종목 없음</span>
                )}
              </div>

              <div>
                <div className="mb-1.5 text-[11.5px] font-semibold text-dir-down">-4% 이하 급락</div>
                {contributors.down4.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {contributors.down4.map((c) => (
                      <Link
                        key={c.symbol}
                        to={`/stock/${encodeURIComponent(c.symbol)}`}
                        className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--dir-down-bg)] px-2.5 py-1 font-mono text-[11.5px] font-semibold text-dir-down no-underline hover:border-current"
                      >
                        {c.symbol}
                        <span className="tabular font-sans">{c.changePct.toFixed(1)}%</span>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <span className="text-[var(--text-muted)]">해당 종목 없음</span>
                )}
              </div>

              {(contributors.newHighs.length > 0 || contributors.newLows.length > 0) ? (
                <div className="grid grid-cols-1 gap-2 border-t border-[var(--border-subtle)] pt-2.5 sm:grid-cols-2">
                  <div>
                    <div className="mb-1 text-[11px] font-semibold text-[var(--text-secondary)]">52주 신고가</div>
                    <div className="flex flex-wrap gap-1">
                      {contributors.newHighs.slice(0, 6).map((c) => (
                        <Link
                          key={c.symbol}
                          to={`/stock/${encodeURIComponent(c.symbol)}`}
                          className="rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-primary)] no-underline hover:border-[var(--accent)]"
                        >
                          {c.symbol}
                        </Link>
                      ))}
                    </div>
                  </div>
                  <div>
                    <div className="mb-1 text-[11px] font-semibold text-[var(--text-secondary)]">52주 신저가</div>
                    <div className="flex flex-wrap gap-1">
                      {contributors.newLows.slice(0, 6).map((c) => (
                        <Link
                          key={c.symbol}
                          to={`/stock/${encodeURIComponent(c.symbol)}`}
                          className="rounded border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-primary)] no-underline hover:border-[var(--accent)]"
                        >
                          {c.symbol}
                        </Link>
                      ))}
                    </div>
                  </div>
                </div>
              ) : null}
              {(contributors.up4.length + contributors.down4.length) <= 3 && contributors.newHighs.length === 0 && contributors.newLows.length === 0 ? (
                <p className="m-0 rounded-[var(--radius-control)] bg-[var(--bg-subtle)]/70 px-3 py-2 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
                  당일 ±4% 급등락 종목 수가 적어 지수 변동성이 억제된 숨 고르기 세션이었습니다. 좌측 7거래일 추이에서 확산·수축 전환 여부를 함께 확인하세요.
                </p>
              ) : null}
            </div>
          ) : (
            <p className="m-0 text-[12px] text-[var(--text-muted)]">최근 기여 종목 데이터가 없습니다.</p>
          )}
        </div>
      </section>

      {/* Minervini-style Leader Traction Strip */}
      {breadth?.leaderTraction ? (
        <section className="aio-card p-4 sm:p-5" aria-label="주도주 돌파 견인력">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
                주도주 돌파 견인력 (RS·VCP 후보 {breadth.leaderTraction.eligible}종목)
              </h3>
              <p className="mt-0.5 mb-0 text-[12px] text-[var(--text-secondary)]">
                {breadth.leaderTraction.summary}
              </p>
            </div>
            <Link to="/screener?preset=preset-trend-breakout" className="text-[12px] font-semibold text-[var(--accent)] no-underline hover:underline">
              스크리너에서 확인 →
            </Link>
          </div>
          {myBreadth ? (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--accent)]/35 bg-[var(--accent-soft)]/50 px-3 py-2 text-[12px]">
              <span className="tabular text-[var(--text-primary)]">
                <strong>내 보유 종목 추세:</strong>{' '}
                50일선 위 <strong>{myBreadth.above50}/{myBreadth.total50}</strong>
                {myBreadth.total200 > 0 ? (
                  <>
                    {' · '}200일선 위 <strong>{myBreadth.above200}/{myBreadth.total200}</strong>
                  </>
                ) : null}
              </span>
              <Link
                to="/screener?own=held"
                className="font-semibold text-[var(--accent)] no-underline hover:underline"
              >
                보유 종목 스크리너 보기 →
              </Link>
            </div>
          ) : null}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 tabular">
            <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
              <div className="text-[11px] text-[var(--text-muted)]">50·200일선 동시 상회</div>
              <div className="kpi-num mt-0.5 text-[20px] font-bold text-[var(--text-primary)]">
                {breadth.leaderTraction.above50And200Pct !== null
                  ? `${breadth.leaderTraction.above50And200Pct.toFixed(1)}%`
                  : '—'}
              </div>
              <div className="text-[11px] text-[var(--text-secondary)]">
                {breadth.leaderTraction.above50And200Count} / {breadth.leaderTraction.eligible}종목
              </div>
            </div>
            <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
              <div className="text-[11px] text-[var(--text-muted)]">52주 신고가 -10% 이내</div>
              <div className="kpi-num mt-0.5 text-[20px] font-bold text-[var(--text-primary)]">
                {breadth.leaderTraction.near52wHighPct !== null
                  ? `${breadth.leaderTraction.near52wHighPct.toFixed(1)}%`
                  : '—'}
              </div>
              <div className="text-[11px] text-[var(--text-secondary)]">
                {breadth.leaderTraction.near52wHighCount}종목 근접
              </div>
            </div>
            <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
              <div className="text-[11px] text-[var(--text-muted)]">VCP 변동성 수축 준비</div>
              <div className="kpi-num mt-0.5 text-[20px] font-bold text-[var(--accent)]">
                {breadth.leaderTraction.vcpReadyCount}종목
              </div>
              <div className="text-[11px] text-[var(--text-secondary)]">VCP 70+ · 50일선 위 기준</div>
            </div>
          </div>
        </section>
      ) : null}
    </div>
  );
}
