import type { ColumnarHistory, DailyBrief } from '@aio/contracts';
import { MacroQuadrantSvg } from '@/components/charts/MacroQuadrantSvg';
import { CrossAssetCorrelationMatrix } from '@/components/charts/CrossAssetCorrelationMatrix';
import { YieldCurveSvg } from '@/components/charts/MiniBarCharts';
import { SparklineSvg } from '@/components/charts/SparklineSvg';
import { GlobalFxBoard } from '@/components/GlobalFxBoard';
import { MacroIndicatorsBoard } from '@/components/MacroIndicatorsBoard';
import { SectionReadingCard } from '@/components/SectionReadingCard';
import { axisStateToTone, SignedPctText, StatusBadge } from '@/components/StatusBadge';
import { formatNumber, formatShortDate, formatUnitValue } from '@/lib/format';
import { CROSS_IMPLICATION_KO, formatDeltaTag, type MacroMetrics } from './use-market-metrics';

interface MarketMacroTabProps {
  readonly macroReadingView: 'macro' | 'fxbond';
  readonly setMacroReadingView: (value: 'macro' | 'fxbond') => void;
  readonly brief: DailyBrief | null;
  readonly history: ColumnarHistory | null;
  readonly macroMetrics: MacroMetrics;
  readonly onAskAi?: (section?: string, prompt?: string) => void;
}

export function MarketMacroTab({
  macroReadingView,
  setMacroReadingView,
  brief,
  history,
  macroMetrics,
  onAskAi,
}: MarketMacroTabProps) {

  const hasMacroReading = brief?.screenReadings?.macro?.status === 'verified';
  const hasFxBondReading = brief?.screenReadings?.fxbond?.status === 'verified';
  const effectiveView: 'macro' | 'fxbond' =
    macroReadingView === 'macro' && !hasMacroReading
      ? 'fxbond'
      : macroReadingView === 'fxbond' && !hasFxBondReading
        ? 'macro'
        : macroReadingView;
  const readingText =
    effectiveView === 'macro'
      ? brief?.screenReadings?.macro?.text ?? ''
      : brief?.screenReadings?.fxbond?.text ?? '';

  const jumpTo = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Compact Quick-Jump Strip + Macro / FX-Bond AI Reading Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <nav aria-label="매크로 빠른 이동" className="flex flex-wrap items-center gap-1.5 text-[11.5px]">
          {(
            [
              ['macro-3axes', '핵심 3축'],
              ['macro-fx', '환율·금리차'],
              ['macro-board', '국채·기대치'],
              ['macro-quadrant', '사분면·수익률곡선'],
              ['macro-cross', '교차자산 20일'],
              ['macro-corr', '상관관계 매트릭스'],
            ] as const
          ).map(([targetId, label]) => (
            <button
              key={targetId}
              type="button"
              onClick={() => jumpTo(targetId)}
              className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
            >
              {label}
            </button>
          ))}
        </nav>

        {hasMacroReading && hasFxBondReading ? (
          <div className="inline-flex overflow-hidden rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5">
            <button
              type="button"
              aria-pressed={effectiveView === 'macro'}
              onClick={() => setMacroReadingView('macro')}
              className={`cursor-pointer rounded-[var(--radius-pill)] border-0 px-2.5 py-1 text-[11.5px] font-semibold ${
                effectiveView === 'macro'
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              매크로·물가 해석
            </button>
            <button
              type="button"
              aria-pressed={effectiveView === 'fxbond'}
              onClick={() => setMacroReadingView('fxbond')}
              className={`cursor-pointer rounded-[var(--radius-pill)] border-0 px-2.5 py-1 text-[11.5px] font-semibold ${
                effectiveView === 'fxbond'
                  ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'bg-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              금리·환율 해석
            </button>
          </div>
        ) : null}
      </div>

      {hasMacroReading || hasFxBondReading ? (
        <SectionReadingCard
          title={effectiveView === 'macro' ? '매크로 AI 종합 해석' : '금리 · 채권 · 환율 AI 해석'}
          paragraphs={readingText.split(/\n+/).filter(Boolean)}
          onAskAi={
            onAskAi
              ? () =>
                  onAskAi(
                    effectiveView,
                    effectiveView === 'macro'
                      ? '현재 물가·고용·금리 기대치 조합이 주식 밸류에이션에 주는 영향과 다음 발표 시나리오를 분석해 줘'
                      : '현재 국채 수익률 곡선과 달러·엔·원 환율 흐름이 위험자산에 주는 신호를 설명해 줘',
                  )
              : undefined
          }
        />
      ) : null}

      {/* 3 Question Groups WITH Change Rates (5D/20D) & Context */}
      <section id="macro-3axes" className="grid grid-cols-1 gap-3 scroll-mt-20 lg:grid-cols-3">
        {[
          {
            q: '금융시장 긴장도',
            desc: '신용·변동성·단기 자금',
            items: [
              {
                label: 'HY 신용 스프레드',
                sub: '투기등급 회사채 가산금리',
                v: macroMetrics.hyOas,
                unit: 'bp' as const,
                delta: formatDeltaTag(macroMetrics.hyD20, 'bp', '20D'),
                pct1y: macroMetrics.percentiles1y.hyOas,
              },
              {
                label: 'VIX 변동성',
                sub: 'S&P 500 30일 내재 변동성',
                v: macroMetrics.vix,
                unit: 'index' as const,
                delta: formatDeltaTag(macroMetrics.vixD5, 'pct', '5D'),
                pct1y: macroMetrics.percentiles1y.vix,
              },
              {
                label: macroMetrics.sofrSpread ? 'SOFR - IORB' : '채권 변동성 (MOVE)',
                sub: macroMetrics.sofrSpread ? '초단기 자금 조달 긴장도' : '미 국채 내재 변동성 지수',
                v: macroMetrics.sofrSpread ?? macroMetrics.move,
                unit: macroMetrics.sofrSpread ? ('bp' as const) : ('index' as const),
                delta: macroMetrics.sofrSpread ? null : formatDeltaTag(macroMetrics.moveD20, 'pct', '20D'),
                pct1y: macroMetrics.sofrSpread ? null : macroMetrics.percentiles1y.move,
              },
            ],
          },
          {
            q: '경기 둔화 압력',
            desc: '물가·금리·고용',
            items: [
              {
                label: '미국 10년물 금리',
                sub: '장기 할인율 벤치마크',
                v: macroMetrics.us10y,
                unit: 'yield_pct' as const,
                delta: formatDeltaTag(macroMetrics.us10yD20, 'bp', '20D'),
                pct1y: macroMetrics.percentiles1y.us10y,
              },
              {
                label: '근원 PCE 전년비',
                sub: '연준 목표 2.0% 기준 지표',
                v: macroMetrics.pceYoy,
                unit: 'pct' as const,
                delta: macroMetrics.pceYoy
                  ? `목표 대비 ${macroMetrics.pceYoy.value - 2 > 0 ? '+' : ''}${(macroMetrics.pceYoy.value - 2).toFixed(1)}%p`
                  : null,
                pct1y: null as number | null,
              },
              {
                label: '근원 CPI 전년비',
                sub: '소비자 물가 변동 추이',
                v: macroMetrics.cpiYoy,
                unit: 'pct' as const,
                delta: macroMetrics.cpiYoy
                  ? `목표 대비 ${macroMetrics.cpiYoy.value - 2 > 0 ? '+' : ''}${(macroMetrics.cpiYoy.value - 2).toFixed(1)}%p`
                  : null,
                pct1y: null as number | null,
              },
            ],
          },
          {
            q: '환율과 원자재 흐름',
            desc: '달러·원화·국제 유가',
            items: [
              {
                label: '달러 인덱스 (DXY)',
                sub: '글로벌 유동성·원자재 역상관',
                v: macroMetrics.dxy,
                unit: 'index' as const,
                delta: formatDeltaTag(macroMetrics.dxyD20, 'pct', '20D'),
                pct1y: macroMetrics.percentiles1y.dxy,
              },
              {
                label: '원/달러 환율',
                sub: '한국 자산 환차손익 요인',
                v: macroMetrics.usdkrw,
                unit: 'krw_fx' as const,
                delta: formatDeltaTag(macroMetrics.krwD20, 'pct', '20D'),
                pct1y: macroMetrics.percentiles1y.usdkrw,
              },
              {
                label: 'WTI 유가',
                sub: '에너지·물가 상방 압력',
                v: macroMetrics.oil,
                unit: 'price' as const,
                delta: formatDeltaTag(macroMetrics.oilD20, 'pct', '20D'),
                pct1y: macroMetrics.percentiles1y.oil,
              },
            ],
          },
        ].map((group) => (
          <div key={group.q} className="aio-card flex flex-col gap-3 p-4">
            <div>
              <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">{group.q}</h3>
              <p className="mt-0.5 mb-0 text-[12px] text-[var(--text-secondary)]">{group.desc}</p>
            </div>
            <div className="divide-y divide-[var(--border-subtle)]">
              {group.items.map((item) => (
                <div key={item.label} className="flex items-center justify-between gap-2 py-2.5 first:pt-1 last:pb-1">
                  <div className="min-w-0">
                    <div className="text-[13px] font-medium text-[var(--text-primary)]">{item.label}</div>
                    <div className="truncate text-[11px] text-[var(--text-muted)]">{item.sub}</div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="tabular text-[14.5px] font-bold text-[var(--text-primary)]">
                      {item.v
                        ? item.unit === 'krw_fx'
                          ? formatNumber(item.v.value, 1)
                          : item.unit === 'yield_pct'
                            ? `${item.v.value.toFixed(2)}%`
                            : formatUnitValue(item.v.value, item.unit)
                        : '—'}
                    </div>
                    <div className="flex items-center justify-end gap-1.5 text-[10.5px] tabular">
                      {item.delta ? (
                        <span className="font-semibold text-[var(--accent)]">{item.delta}</span>
                      ) : null}
                      {item.v ? <span className="text-[var(--text-muted)]">{formatShortDate(item.v.asOf)}</span> : null}
                    </div>
                    {item.pct1y !== null ? (
                      <div className="mt-1 flex items-center justify-end gap-1.5">
                        <span
                          className={`tabular text-[10px] font-medium ${
                            item.pct1y >= 85
                              ? 'text-[var(--status-warn)]'
                              : item.pct1y <= 15
                                ? 'text-[var(--status-good)]'
                                : 'text-[var(--text-muted)]'
                          }`}
                        >
                          1년 범위 {Math.round(item.pct1y)}%
                        </span>
                        <div className="h-1.5 w-12 overflow-hidden rounded-full bg-[var(--border-subtle)]" aria-hidden="true">
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${Math.max(4, Math.min(100, item.pct1y))}%`,
                              backgroundColor:
                                item.pct1y >= 85
                                  ? 'var(--status-warn)'
                                  : item.pct1y <= 15
                                    ? 'var(--status-good)'
                                    : 'var(--accent)',
                            }}
                          />
                        </div>
                      </div>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </section>

      {/* Global FX 1Y Range + Sovereign Rates (US/JP/KR) + BOJ/Fed/ECB Headlines */}
      <div id="macro-fx" className="scroll-mt-20">
        <GlobalFxBoard data={brief?.globalFxBoard} />
      </div>

      {/* Cross-Asset Divergence + 4-Tenor Yields + Expectations + 4 Groups + Auctions + Research Reference */}
      <div id="macro-board" className="scroll-mt-20">
        <MacroIndicatorsBoard
          board={brief?.macroBoard}
          history={history}
          crossAssetDivergence={brief?.crossAssetDivergence}
          researchReference={brief?.researchReference}
        />
      </div>

      {/* Growth × Inflation Quadrant + Treasury Yield Curve / Benchmark */}
      <section id="macro-quadrant" className="grid grid-cols-1 items-stretch gap-4 scroll-mt-20 lg:grid-cols-2">
        <div className="aio-card flex flex-col justify-between p-4 sm:p-5">
          <div>
            <div className="mb-3 flex items-start justify-between gap-2">
              <div>
                <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">성장 × 물가 사분면</h3>
                <p className="mt-0.5 mb-0 text-[12px] text-[var(--text-secondary)]">
                  Core PCE와 Core CPI 방향이 모두 일치할 때만 위치를 확정합니다.
                </p>
              </div>
              <StatusBadge
                tone={
                  macroMetrics.quadrant.quadrant === 'goldilocks'
                    ? 'good'
                    : macroMetrics.quadrant.quadrant === 'stagflation'
                      ? 'bad'
                      : 'muted'
                }
              >
                {macroMetrics.quadrant.label}
              </StatusBadge>
            </div>
            <MacroQuadrantSvg
              quadrant={macroMetrics.quadrant.quadrant}
              label={macroMetrics.quadrant.label}
              hideUnplottedBadge={false}
            />
            {macroMetrics.quadrant.quadrant === 'unplotted' ? (
              <p className="mt-1.5 mb-0 rounded-[var(--radius-control)] bg-[var(--bg-subtle)]/75 px-3 py-2 text-[11.5px] leading-snug text-[var(--text-secondary)]">
                {macroMetrics.pceYoy && macroMetrics.cpiYoy
                  ? `근원 PCE(${macroMetrics.pceYoy.value.toFixed(1)}%)와 근원 CPI(${macroMetrics.cpiYoy.value.toFixed(1)}%)는 목표(2.0%)를 웃돌지만, 성장·고용 방향 신호가 엇갈려 사분면 확정을 보류합니다.`
                  : '성장·물가 입력이 모두 확인될 때 사분면 위치를 확정합니다.'}
              </p>
            ) : null}
          </div>
          <div className="mt-2 grid grid-cols-2 gap-2 border-t border-[var(--border-subtle)] pt-3 text-[12px]">
            <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-3 py-2">
              <span className="text-[11px] text-[var(--text-muted)]">근원 PCE 전년비</span>
              <div className="tabular font-bold text-[var(--text-primary)]">
                {macroMetrics.pceYoy ? `${macroMetrics.pceYoy.value.toFixed(1)}%` : '—'}
                {macroMetrics.pceYoy ? (
                  <span className="ml-1.5 text-[10.5px] font-normal text-[var(--text-muted)]">
                    {formatShortDate(macroMetrics.pceYoy.asOf)}
                  </span>
                ) : null}
              </div>
            </div>
            <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-3 py-2">
              <span className="text-[11px] text-[var(--text-muted)]">근원 CPI 전년비</span>
              <div className="tabular font-bold text-[var(--text-primary)]">
                {macroMetrics.cpiYoy ? `${macroMetrics.cpiYoy.value.toFixed(1)}%` : '—'}
                {macroMetrics.cpiYoy ? (
                  <span className="ml-1.5 text-[10.5px] font-normal text-[var(--text-muted)]">
                    {formatShortDate(macroMetrics.cpiYoy.asOf)}
                  </span>
                ) : null}
              </div>
            </div>
          </div>
        </div>

        <div className="aio-card flex flex-col justify-between gap-3 p-4 sm:p-5">
          <div>
            <div className="mb-3 flex items-start justify-between gap-2">
              <div>
                <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">미국 국채 수익률 곡선</h3>
                <p className="mt-0.5 mb-0 text-[12px] text-[var(--text-secondary)]">
                  {macroMetrics.us10y && macroMetrics.us2y ? (
                    <>
                      2년물~10년물 장단기 금리차:{' '}
                      <span className="tabular font-semibold text-[var(--text-primary)]">
                        {Math.round((macroMetrics.us10y.value - macroMetrics.us2y.value) * 100)}bp
                      </span>
                    </>
                  ) : (
                    '10년물 벤치마크 금리 및 장기채(TLT) 추이'
                  )}
                </p>
              </div>
              {macroMetrics.us10y && macroMetrics.us2y ? (
                <StatusBadge tone={macroMetrics.us10y.value >= macroMetrics.us2y.value ? 'good' : 'warn'}>
                  {macroMetrics.us10y.value >= macroMetrics.us2y.value ? '정상 우상향' : '역전'}
                </StatusBadge>
              ) : macroMetrics.us10y ? (
                <StatusBadge tone="muted">10Y 기준 {macroMetrics.us10y.value.toFixed(2)}%</StatusBadge>
              ) : null}
            </div>

            {macroMetrics.hasYieldCurve ? (
              <YieldCurveSvg points={macroMetrics.yieldPoints} />
            ) : (
              <div className="flex flex-col gap-3 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-[11px] font-medium text-[var(--text-muted)]">미국 10년물 국채금리 (TNX)</div>
                    <div className="mt-0.5 flex items-baseline gap-2">
                      <span className="kpi-num text-[26px] font-bold text-[var(--text-primary)]">
                        {macroMetrics.us10y ? `${macroMetrics.us10y.value.toFixed(2)}%` : '—'}
                      </span>
                      {macroMetrics.us10yD20 !== null ? (
                        <span className="tabular text-[12px] font-semibold text-[var(--text-secondary)]">
                          20일 {macroMetrics.us10yD20 > 0 ? '+' : ''}
                          {Math.round(macroMetrics.us10yD20)}bp
                        </span>
                      ) : null}
                    </div>
                  </div>
                  {macroMetrics.tnxTail.length >= 2 ? (
                    <SparklineSvg
                      values={macroMetrics.tnxTail}
                      width={148}
                      height={46}
                      baseline="first"
                    />
                  ) : null}
                </div>

                <div className="grid grid-cols-2 gap-2 border-t border-[var(--border-subtle)] pt-3 text-[12px]">
                  <div className="rounded-[var(--radius-control)] bg-[var(--bg-surface)] px-3 py-2">
                    <span className="text-[11px] text-[var(--text-muted)]">장기국채 ETF (TLT)</span>
                    <div className="tabular mt-0.5 flex items-center justify-between gap-2 font-bold text-[var(--text-primary)]">
                      <span>{macroMetrics.tlt ? `$${formatNumber(macroMetrics.tlt.value, 2)}` : '—'}</span>
                      {macroMetrics.tltD20 !== null ? (
                        <SignedPctText value={macroMetrics.tltD20} decimals={1} className="text-[11.5px]" />
                      ) : null}
                    </div>
                  </div>
                  <div className="rounded-[var(--radius-control)] bg-[var(--bg-surface)] px-3 py-2">
                    <span className="text-[11px] text-[var(--text-muted)]">실질금리 (10Y TIPS)</span>
                    <div className="tabular mt-0.5 font-bold text-[var(--text-primary)]">
                      {macroMetrics.real10y ? `${macroMetrics.real10y.value.toFixed(2)}%` : '미적재'}
                    </div>
                  </div>
                </div>

                <p className="m-0 text-[11px] text-[var(--text-muted)]">
                  3M·1Y·2Y·5Y·30Y 만기별 금리 시계열이 데이터에 반영되면 수익률 곡선이 자동으로 그려집니다.
                </p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-3 gap-2 border-t border-[var(--border-subtle)] pt-3">
            {[
              { label: '금 (Gold)', v: macroMetrics.gold, dec: 1 },
              { label: 'WTI 유가', v: macroMetrics.oil, dec: 2 },
              { label: '원/달러', v: macroMetrics.usdkrw, dec: 1 },
            ].map((it) => (
              <div key={it.label} className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-2.5 py-2">
                <div className="text-[11px] text-[var(--text-muted)]">{it.label}</div>
                <div className="tabular text-[13.5px] font-bold text-[var(--text-primary)]">
                  {it.v ? formatNumber(it.v.value, it.dec) : '—'}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Cross-asset 20D Signals */}
      <section id="macro-cross" className="aio-card scroll-mt-20 p-4 sm:p-5">
        <h3 className="mb-3 m-0 text-[15px] font-bold text-[var(--text-primary)]">교차 자산 20거래일 신호</h3>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
          {macroMetrics.cross.signals.map((sig) => (
            <div key={sig.id} className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-[var(--text-secondary)]">
                  {sig.id === 'us10y'
                    ? '미 10Y 금리'
                    : sig.id === 'credit_oas'
                      ? 'HY 스프레드'
                      : sig.id === 'oil'
                        ? '유가'
                        : sig.id === 'dxy'
                          ? '달러(DXY)'
                          : '원/달러'}
                </span>
                <StatusBadge tone={axisStateToTone(sig.tone)} className="px-1.5 py-0 text-[10px]">
                  {sig.summary}
                </StatusBadge>
              </div>
              <div className="tabular mt-1.5 text-[16px] font-bold text-[var(--text-primary)]">
                {sig.value !== null
                  ? `${sig.value > 0 ? '+' : ''}${sig.value.toFixed(sig.unit === 'bp' ? 0 : 1)}${sig.unit === 'bp' ? 'bp' : '%'}`
                  : '—'}
              </div>
              {CROSS_IMPLICATION_KO[sig.id] ? (
                <p className="mt-1 mb-0 text-[10.5px] leading-snug text-[var(--text-muted)]">
                  {CROSS_IMPLICATION_KO[sig.id]}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      </section>

      {brief ? <CrossAssetCorrelationMatrix history={history} through={brief.session} /> : null}
    </div>
  );
}
