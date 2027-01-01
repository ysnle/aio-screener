import { useEffect, useMemo, useState } from 'react';
import { Layers, RotateCcw, Shield, Sliders } from 'lucide-react';
import type { CashBalance, CurrencyCode, FxLeg, ScreenerStockRow } from '@aio/contracts';
import {
  computePortfolioStressScenarios,
  computePortfolioXRay,
  type FactorExposureItem,
  type valuePortfolio,
} from '@aio/domain';
import { formatCurrencyAmount, themeLabelKo } from '@/lib/format';
import { StatusBadge } from '@/components/StatusBadge';

type PortfolioValuation = ReturnType<typeof valuePortfolio>;

interface PortfolioXRayCardProps {
  readonly valuation: PortfolioValuation;
  readonly rowsBySymbol: ReadonlyMap<string, ScreenerStockRow>;
  readonly benchmarkRows?: readonly ScreenerStockRow[];
  readonly allRows?: readonly ScreenerStockRow[];
  readonly cashBalances?: readonly CashBalance[];
  readonly activeFx: readonly FxLeg[];
  readonly displayCurrency: CurrencyCode;
  readonly examplePreview: boolean;
}

function FactorRadarSvg({
  factors,
  validCount,
}: {
  readonly factors: readonly FactorExposureItem[];
  readonly validCount: number;
}) {
  if (validCount < 3) {
    return (
      <div className="flex h-[180px] flex-col items-center justify-center gap-2 text-center text-[12px] text-[var(--text-secondary)]">
        <span>유효 팩터 커버리지(50% 이상)가 3개 미만이어서 레이더 차트를 보류했습니다.</span>
        <div className="flex flex-wrap justify-center gap-2 tabular text-[11.5px]">
          {factors.map((f) => (
            <span key={f.key} className="rounded bg-[var(--bg-surface)] px-2 py-0.5">
              {f.label} <strong>{f.score !== null ? Math.round(f.score) : '—'}</strong>
            </span>
          ))}
        </div>
      </div>
    );
  }

  const cx = 120;
  const cy = 112;
  const maxR = 72;
  const count = factors.length;

  const pt = (idx: number, score: number): [number, number] => {
    const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / count;
    const r = (Math.max(0, Math.min(100, score)) / 100) * maxR;
    return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r];
  };

  const poly = (scores: readonly number[]) =>
    scores
      .map((s, i) => {
        const [x, y] = pt(i, s);
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');

  const rings = [25, 50, 75, 100];
  // Plot only valid vertices so missing factors are never visually fabricated at 50.
  const validPolygonPoints = factors
    .flatMap((f, i) => (f.score !== null ? [pt(i, f.score)] : []))
    .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
    .join(' ');

  return (
    <svg
      viewBox="0 0 240 224"
      className="mx-auto h-[214px] w-full max-w-[240px]"
      role="img"
      aria-label="포트폴리오 5축 팩터 DNA 레이더 차트"
    >
      {rings.map((ring) => (
        <polygon
          key={ring}
          points={poly(Array(count).fill(ring))}
          fill="none"
          stroke={ring === 50 ? 'var(--border-strong)' : 'var(--border-subtle)'}
          strokeWidth={ring === 50 ? 1.3 : 1}
          strokeDasharray={ring === 50 ? '3 3' : undefined}
        />
      ))}

      {factors.map((f, i) => {
        const [x, y] = pt(i, 100);
        return (
          <line
            key={f.key}
            x1={cx}
            y1={cy}
            x2={x}
            y2={y}
            stroke="var(--border-subtle)"
            strokeWidth={1}
          />
        );
      })}

      <polygon
        points={validPolygonPoints}
        fill="var(--accent)"
        fillOpacity={0.18}
        stroke="var(--accent)"
        strokeWidth={2}
      />
      {factors.map((f, i) => {
        if (f.score === null) return null;
        const [x, y] = pt(i, f.score);
        return (
          <circle
            key={f.key}
            cx={x}
            cy={y}
            r={3.5}
            fill="var(--accent)"
            stroke="var(--bg-surface)"
            strokeWidth={1.5}
          />
        );
      })}

      {factors.map((f, i) => {
        const angle = -Math.PI / 2 + (i * 2 * Math.PI) / count;
        const lx = cx + Math.cos(angle) * (maxR + 24);
        const ly = cy + Math.sin(angle) * (maxR + 20);
        return (
          <g key={f.key}>
            <text
              x={lx}
              y={ly - 2}
              textAnchor="middle"
              fontSize={11}
              fontWeight={600}
              fill="var(--text-primary)"
            >
              {f.label}
            </text>
            <text
              x={lx}
              y={ly + 11}
              textAnchor="middle"
              fontSize={10.5}
              fontWeight={700}
              fill={f.score === null ? 'var(--text-muted)' : 'var(--accent)'}
              className="tabular"
            >
              {f.score !== null ? Math.round(f.score) : '—'}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function PortfolioXRayCard({
  valuation,
  rowsBySymbol,
  benchmarkRows,
  allRows,
  cashBalances,
  activeFx,
  displayCurrency,
  examplePreview,
}: PortfolioXRayCardProps) {
  const [cashOverride, setCashOverride] = useState<number | null>(null);

  const xray = useMemo(
    () =>
      computePortfolioXRay({
        valuation,
        rowsBySymbol,
        benchmarkRows,
        allRows,
        cashBalances,
        activeFx,
        displayCurrency,
      }),
    [activeFx, allRows, benchmarkRows, cashBalances, displayCurrency, rowsBySymbol, valuation],
  );

  useEffect(() => {
    setCashOverride(null);
  }, [examplePreview, displayCurrency, xray?.actualCashWeightPct]);

  const stressRows = useMemo(
    () => (xray ? computePortfolioStressScenarios(xray, cashOverride ?? undefined) : []),
    [cashOverride, xray],
  );

  if (!xray) return null;

  const effectiveCash = cashOverride ?? xray.actualCashWeightPct;
  const sliderMax = Math.max(60, Math.min(90, Math.ceil(xray.actualCashWeightPct / 5) * 5));
  const maxAbsStress = Math.max(10, ...stressRows.map((r) => Math.abs(r.impactPct)));

  return (
    <section
      aria-label="포트폴리오 팩터 DNA 및 스트레스 X-Ray"
      className="aio-card space-y-4 p-4 sm:p-5"
    >
      {/* Header + Plain-Korean Tilt Conclusion */}
      <div className="space-y-1.5 border-b border-[var(--border-subtle)] pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <Shield className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <h3 className="m-0 text-[15.5px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
              포트폴리오 팩터 DNA · 스트레스 X-Ray
            </h3>
            <StatusBadge tone="accent" className="px-2 py-0 text-[10.5px]">
              평가 {xray.evaluatedHoldings}/{xray.totalHoldings}종목 · 로컬 계산
            </StatusBadge>
            {xray.basis === 'reference' ? (
              <StatusBadge tone="warn" className="px-2 py-0 text-[10.5px]">
                직전 스냅샷 기준 (참고)
              </StatusBadge>
            ) : null}
          </div>
          {xray.weightedVolPct !== null ? (
            <span className="tabular text-[11.5px] text-[var(--text-secondary)]">
              개별 변동성 가중 평균 <strong className="text-[var(--text-primary)]">{xray.weightedVolPct.toFixed(1)}%</strong>
              {xray.rawVolRatio !== null
                ? ` (핵심 시장 중앙값 대비 ${xray.rawVolRatio.toFixed(1)}x · 종목 간 분산 미반영${xray.volRatioCapped ? ` · 시산 상한 ${xray.stressVolMultiplier.toFixed(1)}x` : ''})`
                : ' (종목 간 분산 미반영)'}
            </span>
          ) : null}
        </div>
        {xray.tiltSummary ? (
          <p className="m-0 text-[13px] leading-relaxed text-[var(--text-secondary)]">
            {xray.tiltSummary}
          </p>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Left: 5-Factor Radar + Hidden Theme Concentration + Currency Split */}
        <div className="flex flex-col gap-3.5">
          <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/35 p-3">
            <div className="mb-1 flex items-center justify-between text-[11.5px]">
              <span className="font-bold text-[var(--text-primary)]">5팩터 성향 지문</span>
              <span className="text-[var(--text-muted)]">점선 = 시장 중앙값(50)</span>
            </div>
            <FactorRadarSvg factors={xray.factors} validCount={xray.validFactorCount} />
          </div>

          {xray.themes.length > 0 ? (
            <div className="space-y-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] p-3">
              <div className="flex items-center justify-between gap-2 text-[12px]">
                <span className="inline-flex items-center gap-1.5 font-bold text-[var(--text-primary)]">
                  <Layers className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                  숨은 테마 중복 노출
                </span>
                <span className="text-[11px] text-[var(--text-muted)]">주식 평가액 가중</span>
              </div>
              <div className="space-y-1.5">
                {xray.themes.map((th) => (
                  <div key={th.theme} className="space-y-0.5 text-[11.5px]">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-medium text-[var(--text-primary)]">
                        {themeLabelKo(th.theme)}{' '}
                        <span className="font-mono text-[10.5px] text-[var(--text-muted)]">
                          ({th.symbols.join(', ')})
                        </span>
                      </span>
                      <span className="tabular shrink-0 font-semibold text-[var(--text-primary)]">
                        {th.weightPct.toFixed(0)}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(100, th.weightPct)}%`,
                          backgroundColor: th.weightPct >= 70 ? 'var(--status-warn)' : 'var(--accent)',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {xray.currencies.length > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-control)] bg-[var(--bg-subtle)]/60 px-3 py-2 text-[11.5px]">
              <span className="font-semibold text-[var(--text-secondary)]">통화 노출 비중</span>
              <div className="tabular flex flex-wrap items-center gap-2 font-semibold text-[var(--text-primary)]">
                {xray.currencies.map((c) => (
                  <span key={c.currency}>
                    {c.currency} {c.weightPct.toFixed(1)}%
                  </span>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        {/* Right: Cash-Buffer Lever + Mechanical Stress Scenarios */}
        <div className="flex flex-col justify-between gap-3 rounded-[var(--radius-control)] border border-[var(--border-subtle)] p-3.5">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-[12.5px] font-bold text-[var(--text-primary)]">
                <Sliders className="h-3.5 w-3.5 text-[var(--accent)]" aria-hidden="true" />
                하락 · 환율 기계적 스트레스 시산
              </span>
              {cashOverride !== null ? (
                <button
                  type="button"
                  onClick={() => setCashOverride(null)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  실제 현금({xray.actualCashWeightPct.toFixed(0)}%)
                </button>
              ) : null}
            </div>

            {/* Cash buffer virtual slider */}
            <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)]/65 p-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
                <label htmlFor="xray-cash-slider" className="font-semibold text-[var(--text-secondary)]">
                  현금 완충 비중 가상 조절
                </label>
                <span className="tabular font-bold text-[var(--accent)]">
                  현금 {effectiveCash.toFixed(0)}% · 주식 {(100 - effectiveCash).toFixed(0)}%
                </span>
              </div>
              <input
                id="xray-cash-slider"
                type="range"
                min={0}
                max={sliderMax}
                step={5}
                value={Math.min(sliderMax, Math.round(effectiveCash))}
                aria-valuetext={`현금 ${effectiveCash.toFixed(0)}%`}
                onChange={(e) => setCashOverride(Number(e.target.value))}
                className="mt-1.5 h-1.5 w-full cursor-pointer accent-[var(--accent)]"
              />
            </div>

            {/* Stress rows */}
            <div className="space-y-2">
              {stressRows.map((row) => {
                const isPos = row.impactPct >= 0;
                const barW = Math.min(100, (Math.abs(row.impactPct) / maxAbsStress) * 100);
                return (
                  <div
                    key={row.id}
                    className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                      <span className="text-[12.5px] font-semibold text-[var(--text-primary)]">{row.label}</span>
                      <div className="tabular flex flex-wrap items-baseline gap-1.5">
                        <span
                          className={`text-[13.5px] font-bold ${
                            isPos ? 'text-[var(--status-good)]' : 'text-[var(--status-bad)]'
                          }`}
                        >
                          {isPos ? '+' : ''}
                          {row.impactPct.toFixed(1)}%
                        </span>
                        {row.impactBaseAmount !== null ? (
                          <span className="text-[11.5px] text-[var(--text-secondary)]">
                            ({isPos ? '+' : ''}
                            {formatCurrencyAmount(row.impactBaseAmount, displayCurrency)})
                          </span>
                        ) : null}
                      </div>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${barW}%`,
                          backgroundColor: isPos ? 'var(--status-good)' : 'var(--status-bad)',
                        }}
                      />
                    </div>
                    <div className="mt-1 text-[10.5px] text-[var(--text-muted)]">{row.note}</div>
                  </div>
                );
              })}
            </div>
          </div>

          <p className="m-0 border-t border-[var(--border-subtle)] pt-2 text-[11px] leading-relaxed text-[var(--text-muted)]">
            보유 종목의 시장별 관찰 변동성과 현금·통화 비중에 따른 기계적 시산입니다(가상 현금 증감은 {displayCurrency} 기준 가정). 미래 수익·손실 예측이나 매매 지시가 아닙니다.
          </p>
        </div>
      </div>
    </section>
  );
}
