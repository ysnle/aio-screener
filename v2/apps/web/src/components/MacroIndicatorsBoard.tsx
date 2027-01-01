import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, ExternalLink } from 'lucide-react';
import type {
  ColumnarHistory,
  CrossAssetDivergence,
  MacroBoardSnapshot,
  ResearchReferenceGroup,
} from '@aio/contracts';
import { formatShortDate } from '@/lib/format';
import { SparklineSvg } from './charts/SparklineSvg';
import { StatusBadge } from './StatusBadge';

interface MacroIndicatorsBoardProps {
  readonly board: MacroBoardSnapshot | undefined;
  readonly history?: ColumnarHistory | null;
  readonly crossAssetDivergence?: CrossAssetDivergence;
  readonly researchReference?: readonly ResearchReferenceGroup[];
}

function TreasuryFourTenorChart({ history }: { readonly history: ColumnarHistory | null | undefined }) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const points = useMemo(() => {
    if (!history) return [];
    const s3m = history.series.dgs3mo ?? [];
    const s2 = history.series.dgs2 ?? [];
    const s10 = history.series.dgs10 ?? [];
    const s30 = history.series.dgs30 ?? [];
    const out: Array<{ date: string; m3: number | null; y2: number | null; y10: number | null; y30: number | null }> = [];
    for (let i = 0; i < history.dates.length; i += 1) {
      const m3 = typeof s3m[i] === 'number' ? s3m[i]! : null;
      const y2 = typeof s2[i] === 'number' ? s2[i]! : null;
      const y10 = typeof s10[i] === 'number' ? s10[i]! : null;
      const y30 = typeof s30[i] === 'number' ? s30[i]! : null;
      if (m3 === null && y2 === null && y10 === null && y30 === null) continue;
      out.push({ date: history.dates[i]!, m3, y2, y10, y30 });
    }
    return out.slice(-180);
  }, [history]);

  if (points.length < 10) return null;

  const allVals = points.flatMap((p) => [p.m3, p.y2, p.y10, p.y30]).filter((v): v is number => v !== null);
  const minV = Math.floor((Math.min(...allVals) - 0.15) * 4) / 4;
  const maxV = Math.ceil((Math.max(...allVals) + 0.15) * 4) / 4;
  const span = Math.max(0.5, maxV - minV);

  const W = 720;
  const H = 200;
  const PAD = { t: 14, r: 16, b: 24, l: 42 };
  const pw = W - PAD.l - PAD.r;
  const ph = H - PAD.t - PAD.b;
  const xOf = (i: number) => PAD.l + (i / (points.length - 1)) * pw;
  const yOf = (v: number) => PAD.t + ((maxV - v) / span) * ph;

  const pathOf = (pick: (p: (typeof points)[number]) => number | null) => {
    const segs: string[] = [];
    let drawing = false;
    points.forEach((pt, idx) => {
      const v = pick(pt);
      if (v === null) {
        drawing = false;
        return;
      }
      segs.push(`${drawing ? 'L' : 'M'}${xOf(idx).toFixed(1)},${yOf(v).toFixed(1)}`);
      drawing = true;
    });
    return segs.join(' ');
  };

  const active = (hoverIdx !== null ? points[hoverIdx] : points.at(-1)) ?? points[0]!;
  const yTicks = [minV, minV + span * 0.33, minV + span * 0.67, maxV];

  return (
    <section className="aio-card p-4 sm:p-5" aria-label="미국채 만기별 금리 동시 추이">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
            미국채 만기별 금리 동시 비교 (3M · 2Y · 10Y · 30Y)
          </h3>
          <p className="mt-0.5 mb-0 text-[11.5px] text-[var(--text-muted)]">
            단기 정책 민감물(3M·2Y)과 장기 할인율(10Y·30Y)의 괴리와 5.0% 임계 돌파 여부를 한 차트에서 비교합니다.
          </p>
        </div>
        <div className="flex flex-wrap gap-3 text-[11.5px] tabular">
          <span className="text-[var(--text-primary)]"><span aria-hidden="true" style={{ color: '#16a34a' }}>●</span> 30Y {active.y30?.toFixed(2) ?? '—'}%</span>
          <span className="text-[var(--text-primary)]"><span aria-hidden="true" style={{ color: '#2563eb' }}>●</span> 10Y {active.y10?.toFixed(2) ?? '—'}%</span>
          <span className="text-[var(--text-primary)]"><span aria-hidden="true" style={{ color: '#d97706' }}>●</span> 2Y {active.y2?.toFixed(2) ?? '—'}%</span>
          <span className="text-[var(--text-primary)]"><span aria-hidden="true" style={{ color: '#7c3aed' }}>●</span> 3M {active.m3?.toFixed(2) ?? '—'}%</span>
        </div>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-[200px] w-full"
        onMouseLeave={() => setHoverIdx(null)}
        onMouseMove={(e) => {
          if (points.length < 2) return;
          const rect = e.currentTarget.getBoundingClientRect();
          if (rect.width <= 0 || rect.height <= 0) return;
          const scale = Math.min(rect.width / W, rect.height / H);
          if (!(scale > 0)) return;
          const offsetX = (rect.width - W * scale) / 2;
          const svgX = (e.clientX - rect.left - offsetX) / scale;
          const relX = svgX - PAD.l;
          const idx = Math.max(0, Math.min(points.length - 1, Math.round((relX / pw) * (points.length - 1))));
          setHoverIdx(idx);
        }}
      >
        {yTicks.map((t, i) => (
          <g key={i}>
            <line x1={PAD.l} x2={W - PAD.r} y1={yOf(t)} y2={yOf(t)} stroke="var(--chart-grid)" />
            <text x={PAD.l - 6} y={yOf(t) + 3.5} textAnchor="end" className="fill-[var(--text-muted)] text-[10px] tabular">
              {t.toFixed(2)}%
            </text>
          </g>
        ))}
        {minV < 5.0 && maxV > 5.0 ? (
          <line x1={PAD.l} x2={W - PAD.r} y1={yOf(5.0)} y2={yOf(5.0)} stroke="var(--status-bad)" strokeDasharray="4 4" opacity={0.6} />
        ) : null}
        <path d={pathOf((p) => p.y30)} fill="none" stroke="#16a34a" strokeWidth={1.8} />
        <path d={pathOf((p) => p.y10)} fill="none" stroke="#2563eb" strokeWidth={2.1} />
        <path d={pathOf((p) => p.y2)} fill="none" stroke="#d97706" strokeWidth={1.8} />
        <path d={pathOf((p) => p.m3)} fill="none" stroke="#7c3aed" strokeWidth={1.8} />
        {hoverIdx !== null ? (
          <line x1={xOf(hoverIdx)} x2={xOf(hoverIdx)} y1={PAD.t} y2={H - PAD.b} stroke="var(--text-muted)" strokeDasharray="3 3" />
        ) : null}
        <text x={PAD.l} y={H - 6} className="fill-[var(--text-muted)] text-[10px] tabular">{formatShortDate(points[0]?.date)}</text>
        <text x={PAD.l + pw / 2} y={H - 6} textAnchor="middle" className="fill-[var(--text-muted)] text-[10px] tabular">{active.date}</text>
        <text x={W - PAD.r} y={H - 6} textAnchor="end" className="fill-[var(--text-muted)] text-[10px] tabular">{formatShortDate(points.at(-1)?.date)}</text>
      </svg>
    </section>
  );
}

const AUCTION_READ_KO: Readonly<Record<string, { readonly label: string; readonly tone: 'good' | 'warn' | 'bad' | 'muted' }>> = {
  strong: { label: '강함', tone: 'good' },
  solid: { label: '양호', tone: 'good' },
  usual: { label: '보통', tone: 'muted' },
  normal: { label: '보통', tone: 'muted' },
  neutral: { label: '보통', tone: 'muted' },
  mixed: { label: '혼조', tone: 'warn' },
  weak: { label: '부진', tone: 'bad' },
  soft: { label: '부진', tone: 'bad' },
};

export function MacroIndicatorsBoard({
  board,
  history,
  crossAssetDivergence,
  researchReference,
}: MacroIndicatorsBoardProps) {
  if (!board) return null;
  const [refOpen, setRefOpen] = useState(false);
  const exp = board.marketExpectations;
  const oilChain = crossAssetDivergence?.oilToYieldChain;
  const cleanRefGroups = (researchReference ?? [])
    .map((g) => ({ ...g, rows: g.rows.filter((r) => r.displayValue && r.displayValue !== '—') }))
    .filter((g) => g.rows.length > 0);
  const totalRefRows = cleanRefGroups.reduce((sum, g) => sum + g.rows.length, 0);
  const latestRefCheck = cleanRefGroups.map((g) => g.checkedAt).filter(Boolean).sort().at(-1) ?? null;

  return (
    <div className="flex flex-col gap-4">
      {/* Cross-Asset Divergence + Oil -> Inflation -> Term Premium -> 10Y Chain */}
      {crossAssetDivergence ? (
        <section className="aio-card p-4 sm:p-5" aria-label="교차자산 엇갈림 및 유가-금리 연쇄 경로">
          <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">
                  교차자산 다이버전스 · 유가→금리 연쇄 경로
                </h3>
                <StatusBadge
                  tone={
                    crossAssetDivergence.status === 'aligned'
                      ? 'good'
                      : crossAssetDivergence.status === 'stressed'
                        ? 'bad'
                        : 'warn'
                  }
                >
                  {crossAssetDivergence.headline}
                </StatusBadge>
              </div>
              <p className="mt-1 mb-0 text-[12.5px] text-[var(--text-secondary)]">
                {crossAssetDivergence.summary}
              </p>
            </div>
          </div>

          {oilChain ? (
            <div className="mb-3 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 p-3">
              <div className="mb-2 flex flex-wrap items-center gap-2 text-[12px] tabular">
                <span className="rounded bg-[var(--bg-surface)] px-2 py-1 font-semibold">
                  WTI ${oilChain.wti?.toFixed(1) ?? '—'}
                </span>
                <span className="text-[var(--text-muted)]">→</span>
                <span className="rounded bg-[var(--bg-surface)] px-2 py-1 font-semibold">
                  10Y BEI {oilChain.bei10y?.toFixed(2) ?? '—'}%
                </span>
                <span className="text-[var(--text-muted)]">→</span>
                <span className="rounded bg-[var(--bg-surface)] px-2 py-1 font-semibold">
                  5Y5Y {oilChain.fiveYearForward?.toFixed(2) ?? '—'}%
                </span>
                <span className="text-[var(--text-muted)]">→</span>
                <span className="rounded bg-[var(--bg-surface)] px-2 py-1 font-semibold">
                  텀프리미엄 {oilChain.termPremium10?.toFixed(2) ?? '—'}%
                  {oilChain.tpChg20dBp !== null ? ` (${oilChain.tpChg20dBp > 0 ? '+' : ''}${oilChain.tpChg20dBp}bp)` : ''}
                </span>
                <span className="text-[var(--text-muted)]">→</span>
                <span className="rounded bg-[var(--accent-soft)] px-2 py-1 font-bold text-[var(--accent)]">
                  미국채 10Y {oilChain.us10y?.toFixed(2) ?? '—'}%
                </span>
              </div>
              <p className="m-0 text-[11.5px] text-[var(--text-secondary)]">{oilChain.chainVerdict}</p>
            </div>
          ) : null}

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
            {crossAssetDivergence.signals.map((sig) => (
              <div
                key={sig.id}
                className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 text-[11.5px]"
              >
                <div className="truncate text-[10.5px] text-[var(--text-muted)]">{sig.label}</div>
                <div className="kpi-num mt-0.5 text-[15px] font-bold text-[var(--text-primary)]">{sig.valueText}</div>
                <div className="tabular text-[10px] text-[var(--text-muted)]">
                  {sig.delta5dText ? `5D ${sig.delta5dText}` : ''}
                  {sig.delta5dText && sig.delta20dText ? ' · ' : ''}
                  {sig.delta20dText ? `20D ${sig.delta20dText}` : ''}
                </div>
                <div className="mt-1 truncate text-[10.5px] font-medium text-[var(--text-secondary)]">{sig.reading}</div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* 4-Tenor US Treasury Yield Comparison Chart */}
      <TreasuryFourTenorChart history={history} />

      {/* Market Expectations & Pricing Strip */}
      {exp ? (
        <section className="aio-card p-4 sm:p-5" aria-label="시장 반영 금리·물가 기대치">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">
                시장이 반영하는 금리 · 물가 기대치
              </h3>
              <p className="mt-0.5 mb-0 text-[12px] text-[var(--text-secondary)]">
                단순 현재값이 아니라 채권·설문 시장이 앞으로 예상하는 정책금리·인플레이션 수준을 함께 비교합니다.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">연준 목표 범위</div>
              <div className="kpi-num mt-1 text-[16px] font-bold text-[var(--text-primary)]">
                {exp.fedTargetRange ?? '—'}
              </div>
              {exp.sepLongRunFedPct !== null ? (
                <div className="tabular mt-0.5 text-[10.5px] text-[var(--text-secondary)]">
                  장기 중립 {exp.sepLongRunFedPct.toFixed(2)}%
                </div>
              ) : null}
            </div>

            <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">2년물 - 기준금리 차</div>
              <div
                className={`kpi-num mt-1 text-[16px] font-bold ${
                  exp.us2yVsFedBp !== null && exp.us2yVsFedBp >= 25
                    ? 'text-[var(--status-bad)]'
                    : exp.us2yVsFedBp !== null && exp.us2yVsFedBp <= -25
                      ? 'text-[var(--status-good)]'
                      : 'text-[var(--text-primary)]'
                }`}
              >
                {exp.us2yVsFedBp !== null
                  ? `${exp.us2yVsFedBp > 0 ? '+' : ''}${exp.us2yVsFedBp}bp`
                  : '—'}
              </div>
              <div className="mt-0.5 text-[10.5px] text-[var(--text-secondary)]">
                {exp.us2yVsFedBp === null
                  ? '—'
                  : exp.us2yVsFedBp >= 25
                    ? '시장 추가 인상 반영'
                    : exp.us2yVsFedBp <= -25
                      ? '시장 인하 반영'
                      : '동결권 내'}
              </div>
            </div>

            <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">10년 실질금리(TIPS)</div>
              <div className="kpi-num mt-1 text-[16px] font-bold text-[var(--text-primary)]">
                {exp.real10yPct !== null ? `${exp.real10yPct.toFixed(2)}%` : '—'}
              </div>
              <div className="mt-0.5 text-[10.5px] text-[var(--text-secondary)]">성장주 할인율 기준</div>
            </div>

            <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">10년 기대인플레(BEI)</div>
              <div className="kpi-num mt-1 text-[16px] font-bold text-[var(--text-primary)]">
                {exp.bei10yPct !== null ? `${exp.bei10yPct.toFixed(2)}%` : '—'}
              </div>
              <div className="mt-0.5 text-[10.5px] text-[var(--text-secondary)]">연준 목표 2.0% 대비</div>
            </div>

            <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">5Y5Y 기대인플레</div>
              <div className="kpi-num mt-1 text-[16px] font-bold text-[var(--text-primary)]">
                {exp.fiveYearForwardPct !== null ? `${exp.fiveYearForwardPct.toFixed(2)}%` : '—'}
              </div>
              <div className="mt-0.5 text-[10.5px] text-[var(--text-secondary)]">장기 물가 앵커</div>
            </div>

            <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
              <div className="text-[11px] font-medium text-[var(--text-muted)]">미시간 1년 기대물가</div>
              <div className="kpi-num mt-1 text-[16px] font-bold text-[var(--text-primary)]">
                {exp.mich1yPct !== null ? `${exp.mich1yPct.toFixed(1)}%` : '—'}
              </div>
              <div className="mt-0.5 text-[10.5px] text-[var(--text-secondary)]">가계 체감 인플레</div>
            </div>
          </div>
        </section>
      ) : null}

      {/* 4 Official Indicator Groups */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {board.groups.map((group) => (
          <section key={group.id} className="aio-card flex flex-col gap-3 p-4 sm:p-5">
            <div className="border-b border-[var(--border-subtle)] pb-2.5">
              <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">{group.title}</h3>
              <p className="mt-0.5 mb-0 text-[12px] text-[var(--text-secondary)]">{group.fact}</p>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {group.items.map((item) => (
                <article
                  key={item.id}
                  title={item.note}
                  className="flex flex-col justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55 p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-[12.5px] font-semibold text-[var(--text-primary)]">
                        {item.label}
                      </div>
                      <div className="tabular text-[10.5px] text-[var(--text-muted)]">
                        {[item.periodLabel, item.nextRelease ? `다음 ${item.nextRelease}` : null, item.source]
                          .filter(Boolean)
                          .join(' · ')}
                      </div>
                    </div>
                    {item.sparkline.length >= 3 ? (
                      <SparklineSvg
                        values={item.sparkline}
                        width={64}
                        height={24}
                        baseline="first"
                        color="var(--accent)"
                      />
                    ) : null}
                  </div>

                  <div className="flex items-baseline justify-between gap-2">
                    <span className="kpi-num text-[19px] font-bold text-[var(--text-primary)]">
                      {item.valueText}
                    </span>
                    {item.deltaText ? (
                      <span className="tabular text-[11px] font-semibold text-[var(--text-secondary)]">
                        {item.deltaText}
                      </span>
                    ) : null}
                  </div>

                  <div className="space-y-0.5 text-[10.5px] leading-snug text-[var(--text-muted)]">
                    {item.targetOrExpectation ? (
                      <div className="tabular font-medium text-[var(--accent)]">
                        {item.targetOrExpectation}
                      </div>
                    ) : null}
                    {item.trendText ? <div className="tabular">{item.trendText}</div> : null}
                  </div>
                </article>
              ))}
            </div>
          </section>
        ))}
      </div>

      {/* Recent Treasury Auctions */}
      {board.recentAuctions && board.recentAuctions.length > 0 ? (
        <section className="aio-card p-4 sm:p-5" aria-label="최근 미국 국채 경매 결과">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
                최근 미국 국채 경매 수요 점검
              </h3>
              <p className="mt-0.5 mb-0 text-[11.5px] text-[var(--text-muted)]">
                응찰률(직전 6회 평균 대비)과 해외·기관 간접 낙찰 비중으로 국채 수급 압력을 확인합니다.
              </p>
            </div>
          </div>
          <div tabIndex={0} className="overflow-x-auto">
            <table className="w-full min-w-[540px] border-collapse text-[12.5px] tabular">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-left text-[11.5px] text-[var(--text-secondary)]">
                  <th className="py-2 pr-3 font-semibold">경매일</th>
                  <th className="px-2 py-2 font-semibold">만기</th>
                  <th className="px-2 py-2 text-right font-semibold">낙찰 금리</th>
                  <th className="px-2 py-2 text-right font-semibold">응찰률</th>
                  <th className="px-2 py-2 text-right font-semibold">6회 평균 대비</th>
                  <th className="px-2 py-2 text-right font-semibold">간접 낙찰 비중</th>
                  <th className="pl-2 py-2 text-right font-semibold">판독</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {board.recentAuctions.map((row) => {
                  const rd = AUCTION_READ_KO[row.read] ?? { label: row.read, tone: 'muted' as const };
                  return (
                    <tr key={`${row.date}-${row.tenor}`} className="hover:bg-[var(--bg-subtle)]">
                      <td className="py-2 pr-3 text-[var(--text-secondary)]">{row.date}</td>
                      <td className="px-2 py-2 font-semibold text-[var(--text-primary)]">{row.tenor}년물</td>
                      <td className="px-2 py-2 text-right font-semibold">{row.highYield.toFixed(3)}%</td>
                      <td className="px-2 py-2 text-right">{row.bidToCover.toFixed(2)}x</td>
                      <td
                        className={`px-2 py-2 text-right font-semibold ${
                          row.btcGap !== null && row.btcGap > 0
                            ? 'text-[var(--status-good)]'
                            : row.btcGap !== null && row.btcGap < 0
                              ? 'text-[var(--status-bad)]'
                              : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {row.btcGap !== null ? `${row.btcGap > 0 ? '+' : ''}${row.btcGap.toFixed(2)}x` : '—'}
                      </td>
                      <td className="px-2 py-2 text-right">{row.indirectPct.toFixed(1)}%</td>
                      <td className="pl-2 py-2 text-right">
                        <StatusBadge tone={rd.tone} className="px-2 py-0 text-[10.5px]">
                          {rd.label}
                        </StatusBadge>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* Weekly Hand-Researched Reference Board (Collapsible by default so live official macro stays primary) */}
      {cleanRefGroups.length > 0 ? (
        <section className="aio-card p-4 sm:p-5" aria-label="주간 수동 리서치 참고 지표">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">
                  주간 리서치 참고 보드 (기관·산업 수동 확인 수치)
                </h3>
                <StatusBadge tone="muted" className="px-2 py-0 text-[10.5px]">
                  {cleanRefGroups.length}개 영역 · {totalRefRows}건
                </StatusBadge>
                {latestRefCheck ? (
                  <span className="tabular text-[11px] text-[var(--text-muted)]">점검 {latestRefCheck}</span>
                ) : null}
              </div>
              <p className="mt-0.5 mb-0 text-[11.5px] text-[var(--text-muted)]">
                개별 기업 CDS, AI 연산·메모리 가격, 주간 펀드 자금 흐름 등 자동 API 외 공개 자료를 날짜와 함께 보관합니다(점수·차트 미반영).
              </p>
            </div>
            <button
              type="button"
              onClick={() => setRefOpen((v) => !v)}
              aria-expanded={refOpen}
              className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1.5 text-[12px] font-semibold text-[var(--accent)] hover:bg-[var(--bg-subtle)]"
            >
              {refOpen ? (
                <>
                  <ChevronUp className="h-3.5 w-3.5" />
                  참고 보드 접기
                </>
              ) : (
                <>
                  <ChevronDown className="h-3.5 w-3.5" />
                  참고 보드 펼치기
                </>
              )}
            </button>
          </div>
          {refOpen ? (
            <div className="mt-3.5 grid grid-cols-1 gap-3 lg:grid-cols-2">
              {cleanRefGroups.map((group) => (
                <div
                  key={group.id}
                  className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 p-3"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <strong className="text-[13px] text-[var(--text-primary)]">{group.title}</strong>
                    {group.checkedAt ? (
                      <span className="tabular text-[10.5px] text-[var(--text-muted)]">점검 {group.checkedAt}</span>
                    ) : null}
                  </div>
                  <ul className="m-0 flex list-none flex-col divide-y divide-[var(--border-subtle)] p-0">
                    {group.rows.map((row) => (
                      <li key={row.id} className="flex items-start justify-between gap-2 py-2 text-[12px]">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-semibold text-[var(--text-primary)]">{row.label}</span>
                            {row.stale ? (
                              <StatusBadge tone="warn" className="px-1.5 py-0 text-[9.5px]">갱신 전</StatusBadge>
                            ) : null}
                          </div>
                          {row.note ? (
                            <div className="mt-0.5 text-[11px] leading-snug text-[var(--text-secondary)]">{row.note}</div>
                          ) : null}
                          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10.5px] text-[var(--text-muted)]">
                            {row.asOf ? <span className="tabular">{row.asOf}</span> : null}
                            {row.period ? <span>{row.period}</span> : null}
                            {row.sourceUrl ? (
                              <a href={row.sourceUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 text-[var(--accent)] no-underline hover:underline">
                                {row.sourceName ?? '출처'} <ExternalLink className="h-2.5 w-2.5" />
                              </a>
                            ) : row.sourceName ? (
                              <span>{row.sourceName}</span>
                            ) : null}
                          </div>
                        </div>
                        <span className="shrink-0 tabular font-mono text-[12.5px] font-bold text-[var(--text-primary)]">
                          {row.displayValue}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
