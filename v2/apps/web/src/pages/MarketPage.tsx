import { pagePanel, pageTab } from '@/components/page-tabs';
import { briefSummary } from '../data/brief-summary';
import { QuoteStrip } from '../components/QuoteStrip';
import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, HelpCircle } from 'lucide-react';
import type { ColumnarHistory, DailyBrief, MarketCode, ThemesSnapshot } from '@aio/contracts';
import {
  classifyMacroQuadrant,
  evaluateCrossAssetSignals,
  evaluateReboundStages,
  resolveMarketCalendarSession,
  type IndexBarForFtd,
} from '@aio/domain';
import type { DataResource } from '@/data/hooks';
import { DataBoundary } from '@/components/DataBoundary';
import { FearGreedGauge } from '@/components/charts/FearGreedGauge';
import { MacroQuadrantSvg } from '@/components/charts/MacroQuadrantSvg';
import { YieldCurveSvg } from '@/components/charts/MiniBarCharts';
import { SparklineSvg } from '@/components/charts/SparklineSvg';
import { Sp500Treemap } from '@/components/charts/Sp500Treemap';
import { IndexChartsSection } from '@/components/IndexChartsSection';
import { AiSupplyChainDashboard } from '@/components/AiSupplyChainDashboard';
import { GlobalFxBoard } from '@/components/GlobalFxBoard';
import { MacroIndicatorsBoard } from '@/components/MacroIndicatorsBoard';
import { MarketBreadthSection } from '@/components/MarketBreadthSection';
import { MarketTemperatureCard } from '@/components/MarketTemperatureCard';
import { DisclosureCard } from '@/components/DisclosureCard';
import { MarketCheckpointsCard } from '@/components/MarketCheckpointsCard';
import { PsychologyNarrativeSection } from '@/components/PsychologyNarrativeSection';
import { ScenarioBoard } from '@/components/ScenarioBoard';
import { SectionReadingCard } from '@/components/SectionReadingCard';
import { TermTip, type TermKey } from '@/components/TermTip';
import { ThemeExplorerSection } from '@/components/ThemeExplorerSection';
import {
  axisStateToTone,
  SignedPctText,
  StatusBadge,
  verdictToTone,
} from '@/components/StatusBadge';
import {
  AXIS_DECIDED_BY_KO,
  AXIS_NAME_KO,
  formatNumber,
  formatShortDate,
  formatUnitDelta,
  formatUnitValue,
} from '@/lib/format';
import { extractSeriesTail, latestValid, seriesDelta } from '@/lib/history';

type MarketTab = 'regime' | 'sentiment' | 'breadth' | 'macro' | 'themes' | 'indices';

interface MarketPageProps {
  readonly briefResource: DataResource<DailyBrief>;
  readonly historyResource: DataResource<ColumnarHistory>;
  readonly themesResource: DataResource<ThemesSnapshot>;
  readonly onAskAi?: (section?: string, prompt?: string) => void;
}

interface MetricPoint {
  readonly value: number;
  readonly asOf: string;
}

function readFirstValid(history: ColumnarHistory | null, keys: readonly string[]): MetricPoint | null {
  for (const k of keys) {
    const pt = latestValid(history, k);
    if (pt) return pt;
  }
  return null;
}

function readBriefFact(brief: DailyBrief | null, factIds: readonly string[]): MetricPoint | null {
  if (!brief) return null;
  for (const id of factIds) {
    const found = brief.facts.find((f) => f.id === id);
    if (found && found.observation.kind === 'ok' && typeof found.observation.value === 'number') {
      return { value: found.observation.value, asOf: found.observation.asOf };
    }
  }
  return null;
}

function readFirstDelta(
  history: ColumnarHistory | null,
  keys: readonly string[],
  lookback: number,
  mode: 'abs' | 'pct' | 'bp',
) {
  for (const k of keys) {
    const d = seriesDelta(history, k, lookback, mode);
    if (d !== null) return d;
  }
  return null;
}

function formatDeltaTag(val: number | null, mode: 'bp' | 'pct' | 'abs', lookbackLabel = '20D'): string | null {
  if (val === null || !Number.isFinite(val)) return null;
  if (mode === 'bp') return `${lookbackLabel} ${val > 0 ? '+' : ''}${Math.round(val)}bp`;
  if (mode === 'pct') return `${lookbackLabel} ${val > 0 ? '+' : ''}${val.toFixed(1)}%`;
  return `${lookbackLabel} ${val > 0 ? '+' : ''}${val.toFixed(1)}`;
}

const CROSS_IMPLICATION_KO: Readonly<Record<string, string>> = {
  us10y: '금리 급등 시 성장주 할인율 압박, 안정 시 밸류에이션 부담 완화',
  credit_oas: '신용 스프레드 확대는 위험자산 전반의 유동성 경색 선행 신호',
  oil: '유가 급등은 물가 재가속·연준 긴축 우려를 자극하는 상방 압력',
  dxy: '달러 강세는 신흥국 자금 유출·글로벌 유동성 축소 압력',
  usdkrw: '환율 상승은 한국 증시 외국인 수급 부담·수출주 환효과 혼재',
};

export function MarketPage({ briefResource, historyResource, themesResource, onAskAi }: MarketPageProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const activeTab: MarketTab =
    rawTab === 'sentiment' ||
    rawTab === 'breadth' ||
    rawTab === 'macro' ||
    rawTab === 'themes' ||
    rawTab === 'indices'
      ? rawTab
      : 'regime';

  const rawThemeSub = searchParams.get('sub');
  const themeSub: 'map' | 'ai-chain' | 'korea' =
    rawThemeSub === 'ai-chain' ? 'ai-chain' : rawThemeSub === 'korea' ? 'korea' : 'map';
  const themeMarket: MarketCode = themeSub === 'korea' ? 'KR' : 'US';
  const [themeHorizon, setThemeHorizon] = useState<'5d' | '20d'>('5d');
  const [macroReadingView, setMacroReadingView] = useState<'macro' | 'fxbond'>('macro');

  const setTab = (tab: MarketTab) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    if (tab !== 'themes') next.delete('sub');
    setSearchParams(next, { replace: true });
  };

  const selectThemeSub = (sub: 'map' | 'ai-chain' | 'korea') => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', 'themes');
    if (sub === 'map') next.delete('sub');
    else next.set('sub', sub);
    setSearchParams(next, { replace: true });
  };

  const history = historyResource.data;
  const brief = briefResource.data;
  const summary = brief && briefSummary(brief, Date.now());
  const themes = themesResource.data;

  const macroMetrics = useMemo(() => {
    const us3m = readFirstValid(history, ['us3m', 'dgs3mo', 'treasury3m']);
    const us1y = readFirstValid(history, ['us1y', 'dgs1', 'treasury1y']);
    const us2y = readFirstValid(history, ['us2y', 'dgs2', 'treasury2y']);
    const us5y = readFirstValid(history, ['us5y', 'dgs5', 'treasury5y']);
    const us10y =
      readFirstValid(history, ['dgs10', 'us10y', 'treasury10y', 'tnx']) ??
      readBriefFact(brief, ['macro:us10y']);
    const us30y = readFirstValid(history, ['us30y', 'dgs30', 'treasury30y']);
    const real10y = readFirstValid(history, ['real10y', 'realYield10', 'dfii10']);
    const bei10y = readFirstValid(history, ['bei10y', 'breakeven10', 't10yie']);
    const hyOas =
      readFirstValid(history, ['hyOas', 'hy_oas', 'hyOasBp', 'bamlh0a0hym2']) ??
      readBriefFact(brief, ['macro:hy_oas']);
    const vix = readFirstValid(history, ['vix', 'VIX']);
    const vix3m = readFirstValid(history, ['vix3m', 'VIX3M']);
    const move = readFirstValid(history, ['move', 'MOVE']);
    const dxy = readFirstValid(history, ['dxy', 'DXY', 'dollar']);
    const usdkrw =
      readFirstValid(history, ['usdkrw', 'usdKrw', 'USDKRW', 'krw']) ??
      readBriefFact(brief, ['macro:usdkrw']);
    const oil = readFirstValid(history, ['wti', 'brent', 'oil', 'CL=F']);
    const gold = readFirstValid(history, ['gold', 'GC=F']);
    const tlt = readFirstValid(history, ['tlt', 'TLT']);
    const breadth50 = readFirstValid(history, ['breadth50', 'pctAbove50']);
    const breadth200 = readFirstValid(history, ['breadth200', 'pctAbove200']);
    const fearGreed = readFirstValid(history, ['fearGreed', 'fear_greed', 'fg']);
    const aaii = readFirstValid(history, ['aaiiSpread', 'aaii_spread', 'aaii']);
    const sahm = readFirstValid(history, ['sahmGap', 'sahm']);
    const sofrSpread = readFirstValid(history, ['sofrIorb', 'sofr_iorb']);
    const pceYoy =
      readBriefFact(brief, ['macro:core_pce']) ??
      readFirstValid(history, ['corePceYoy', 'core_pce_yoy']);
    const pce3m = readFirstValid(history, ['corePce3m', 'core_pce_3m']);
    const cpiYoy =
      readBriefFact(brief, ['macro:core_cpi']) ??
      readFirstValid(history, ['coreCpiYoy', 'core_cpi_yoy']);
    const cpi3m = readFirstValid(history, ['coreCpi3m', 'core_cpi_3m']);
    const payroll3m = readFirstValid(history, ['payroll3m', 'payrolls3m']);
    const payrollPrev = readFirstValid(history, ['payrollPrior3m', 'payrollsPrior3m']);

    const us10yD20 = readFirstDelta(history, ['dgs10', 'us10y', 'treasury10y', 'tnx'], 20, 'bp');
    const hyD20 = readFirstDelta(history, ['hyOas', 'hy_oas', 'hyOasBp', 'bamlh0a0hym2'], 20, 'abs');
    const vixD5 = readFirstDelta(history, ['vix', 'VIX'], 5, 'pct');
    const moveD20 = readFirstDelta(history, ['move', 'MOVE'], 20, 'pct');
    const oilD20 = readFirstDelta(history, ['wti', 'brent', 'oil', 'CL=F'], 20, 'pct');
    const dxyD20 = readFirstDelta(history, ['dxy', 'DXY', 'dollar'], 20, 'pct');
    const krwD20 = readFirstDelta(history, ['usdkrw', 'usdKrw', 'USDKRW', 'krw'], 20, 'pct');
    const spxD20 = readFirstDelta(history, ['spx', 'SPX', '^GSPC', 'spy'], 20, 'pct');
    const tltD20 = readFirstDelta(history, ['tlt', 'TLT'], 20, 'pct');
    const tnxTail = extractSeriesTail(history, 'tnx', 20).map((p) => p.value);

    const quadrant = classifyMacroQuadrant({
      asOf: history?.asOf ?? null,
      sahmGapPp: sahm?.value ?? null,
      payroll3mAvgK: payroll3m?.value ?? null,
      payrollPrior3mAvgK: payrollPrev?.value ?? null,
      corePceYoyPct: pceYoy?.value ?? null,
      corePce3mAnnPct: pce3m?.value ?? null,
      coreCpiYoyPct: cpiYoy?.value ?? null,
      coreCpi3mAnnPct: cpi3m?.value ?? null,
    });

    const cross = evaluateCrossAssetSignals({
      us10yDelta20dBp: us10yD20,
      hyOasDelta20dBp: hyD20,
      oilDelta20dPct: oilD20,
      dxyDelta20dPct: dxyD20,
      usdKrwDelta20dPct: krwD20,
      spxDelta20dPct: spxD20,
    });

    const yieldPoints = [
      { tenor: '3M', yieldPct: us3m?.value ?? null },
      { tenor: '1Y', yieldPct: us1y?.value ?? null },
      { tenor: '2Y', yieldPct: us2y?.value ?? null },
      { tenor: '5Y', yieldPct: us5y?.value ?? null },
      { tenor: '10Y', yieldPct: us10y?.value ?? null },
      { tenor: '30Y', yieldPct: us30y?.value ?? null },
    ];
    const hasYieldCurve = yieldPoints.filter((p) => p.yieldPct !== null).length >= 2;

    return {
      us3m,
      us1y,
      us2y,
      us5y,
      us10y,
      us30y,
      us10yD20,
      hyD20,
      vixD5,
      moveD20,
      oilD20,
      dxyD20,
      krwD20,
      tnxTail,
      tlt,
      tltD20,
      real10y,
      bei10y,
      hyOas,
      vix,
      vix3m,
      move,
      dxy,
      usdkrw,
      oil,
      gold,
      breadth50,
      breadth200,
      fearGreed,
      aaii,
      sahm,
      sofrSpread,
      pceYoy,
      cpiYoy,
      quadrant,
      cross,
      yieldPoints,
      hasYieldCurve,
    };
  }, [brief, history]);

  const reboundInfo = useMemo(() => {
    if (!history) return { tracker: null, hasHalfDayCaveat: false };
    const spxKey = ['spx', 'SPX', '^GSPC', 'spy'].find((k) => Boolean(history.series[k]));
    if (!spxKey) return { tracker: null, hasHalfDayCaveat: false };
    const spxVals = history.series[spxKey] ?? [];
    const volKey = ['spxVolume', 'spyVolume', 'volume'].find((k) => Boolean(history.series[k]));
    const volVals = volKey ? history.series[volKey] ?? [] : [];
    const bars: IndexBarForFtd[] = [];
    for (let i = 0; i < history.dates.length; i += 1) {
      const d = history.dates[i];
      const c = spxVals[i];
      if (!d || typeof c !== 'number' || !Number.isFinite(c)) continue;
      const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
      if (dow === 0 || dow === 6) continue;
      if (brief?.session && d > brief.session) continue;
      const v = volVals[i];
      bars.push({
        date: d,
        close: c,
        volume: typeof v === 'number' && Number.isFinite(v) ? v : null,
      });
    }
    const recentBars = bars.slice(-90);
    const hasHalfDayCaveat = recentBars.slice(-10).some((b) => {
      const resolved = resolveMarketCalendarSession('US', b.date);
      return resolved.status === 'open' && resolved.halfDay;
    });
    const tracker = evaluateReboundStages({
      indexBars: recentBars,
      zweigThrustRatioSinceLow: null,
      monthEndAboveSma10: null,
      realizedVolUnderMedian: null,
      breadth200Pct: macroMetrics.breadth200?.value ?? null,
    });
    return { tracker, hasHalfDayCaveat };
  }, [brief?.session, history, macroMetrics.breadth200]);

  const selectedThemes = useMemo(() => {
    if (!themes) return [];
    return themeMarket === 'US' ? themes.usThemes : themes.krThemes;
  }, [themeMarket, themes]);

  const sectorVisibility = useMemo(() => {
    const sectors = themes?.sectors ?? [];
    if (sectors.length === 0) return { showFwdPe: false, hiddenCols: [] as string[] };
    const fwdPePresent = sectors.filter((s) => s.fwdPe !== null && s.coveragePct >= 50).length;
    const showFwdPe = fwdPePresent / sectors.length >= 0.5;
    const hiddenCols: string[] = [];
    if (!showFwdPe) hiddenCols.push('선행 P/E(커버리지 50% 미만)');
    return { showFwdPe, hiddenCols };
  }, [themes?.sectors]);

  const b200Rounded = macroMetrics.breadth200 ? Math.round(macroMetrics.breadth200.value) : null;

  return (
    <div className="flex flex-col">
      <div className="aio-tabbar" role="tablist" aria-label="시장 분석 탭">
        {(
          [
            ['regime', '시장 상태'],
            ['sentiment', '심리·내러티브'],
            ['breadth', '시장 폭'],
            ['macro', '매크로'],
            ['themes', '테마·섹터'],
            ['indices', '지수 차트'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            {...pageTab(id, activeTab)}
            onClick={() => setTab(id)}
            className="aio-tab-btn"
          >
            {label}
          </button>
        ))}
      </div>

      <div {...pagePanel(activeTab)} className="mx-auto w-full max-w-[1440px] p-4 sm:p-5">
        {activeTab === 'regime' && <QuoteStrip />}
        {activeTab === 'regime' ? (
          <DataBoundary
            status={briefResource.status}
            error={briefResource.error}
            asOf={briefResource.asOf}
            partialNote={briefResource.partialNote}
            retry={briefResource.retry}
            skeletonCards={3}
            skeletonHeight={180}
          >
            {brief ? (
              <div className="flex flex-col gap-4">
                {/* Overall Verdict Header + 6-Axis Quick Visual Strip */}
                <section
                  className="aio-card relative overflow-hidden p-5"
                  style={{
                    borderLeftWidth: '4px',
                    borderLeftColor:
                      brief.marketRegime.verdict === '우호'
                        ? 'var(--status-good)'
                        : brief.marketRegime.verdict === '부담'
                          ? 'var(--status-bad)'
                          : brief.marketRegime.verdict === '중립'
                            ? 'var(--status-warn)'
                            : 'var(--chart-axis)',
                  }}
                >
                  <div className="flex flex-col gap-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <StatusBadge tone={verdictToTone(brief.marketRegime.verdict)} className="px-2.5 py-0.5 font-semibold">
                          종합 판정 · {brief.marketRegime.verdict}
                        </StatusBadge>
                        <span className="tabular text-[12px] text-[var(--text-muted)]">
                          {brief.marketRegime.asOf ? `${formatShortDate(brief.marketRegime.asOf)} 미국 종가 기준` : ''}
                        </span>
                      </div>
                      <div className="tabular flex items-center gap-2 text-[12px] text-[var(--text-secondary)]">
                        <span>양호 <strong className="text-[var(--status-good)]">{brief.marketRegime.counts.favorable}</strong></span>
                        <span>·</span>
                        <span>중립 <strong className="text-[var(--text-primary)]">{brief.marketRegime.counts.neutral}</strong></span>
                        <span>·</span>
                        <span>부담 <strong className="text-[var(--status-bad)]">{brief.marketRegime.counts.burden}</strong></span>
                      </div>
                    </div>
                    <div className="text-xs text-[var(--text-secondary)]">{summary?.label}</div>
                    <p className="m-0 text-[14px] text-[var(--text-secondary)]">
                      {summary?.draft
                        ? summary.draft.regimeNarrative
                        : `양호 ${brief.marketRegime.counts.favorable}축 · 중립 ${brief.marketRegime.counts.neutral}축 · 부담 ${brief.marketRegime.counts.burden}축 · 확인 불가 ${brief.marketRegime.counts.unknown}축으로 구성된 판정입니다.`}
                    </p>

                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-6">
                      {brief.marketRegime.axes.map((ax) => {
                        const dot =
                          ax.state === 'favorable'
                            ? 'var(--status-good)'
                            : ax.state === 'burden'
                              ? 'var(--status-bad)'
                              : ax.state === 'neutral'
                                ? 'var(--status-warn)'
                                : 'var(--chart-axis)';
                        return (
                          <div
                            key={ax.axis}
                            className="flex items-center justify-between gap-1.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/65 px-2.5 py-1.5 text-[11.5px]"
                          >
                            <span className="inline-flex min-w-0 items-center gap-1.5">
                              <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: dot }} aria-hidden="true" />
                              <span className="truncate font-semibold text-[var(--text-primary)]">
                                {AXIS_NAME_KO[ax.axis] ?? ax.axis}
                              </span>
                            </span>
                            <span className="tabular shrink-0 font-medium text-[var(--text-secondary)]">
                              {ax.value !== null ? formatUnitValue(ax.value, ax.unit) : ax.label}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </section>

                {/* Verified AI Reading for Regime — interpretation right below verdict */}
                {brief.screenReadings?.signal?.status === 'verified' ? (
                  <SectionReadingCard
                    title="시장 상태 AI 판독"
                    paragraphs={brief.screenReadings.signal.text.split(/\n+/).filter(Boolean)}
                    onAskAi={
                      onAskAi
                        ? () => onAskAi('signal', '현재 6축 판정에서 중립·부담 축이 전환되기 위한 구체적인 조건을 정리해 줘')
                        : undefined
                    }
                  />
                ) : null}

                {/* Full Daily Checkpoints + Rally/FTD/Distribution Days */}
                <MarketCheckpointsCard
                  checkpoints={brief.checkpoints}
                  rallyTracking={brief.rallyTracking}
                  onAskAi={
                    onAskAi
                      ? () => onAskAi('checkpoints', '오늘 핵심 체크포인트(FTD·분배일·200일선·금리·달러·유가)와 반등 지속 조건을 설명해 줘')
                      : undefined
                  }
                />

                {/* 6-Axis Verdict Board — collapsible on mobile with clear conclusion header */}
                <DisclosureCard
                  title="6축 세부 판정 · 전환 조건"
                  summary={`양호 ${brief.marketRegime.counts.favorable} · 중립 ${brief.marketRegime.counts.neutral} · 부담 ${brief.marketRegime.counts.burden} — 각 지표가 다음 단계로 바뀌기까지 남은 거리를 확인합니다.`}
                  mobileCollapsed
                  defaultOpen
                >
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label="6축 판정판">
                    {brief.marketRegime.axes.map((ax) => {
                      const barPct =
                        ax.value === null
                          ? null
                          : ax.state === 'favorable'
                            ? 78
                            : ax.state === 'burden'
                              ? 24
                              : 50;
                      const toneColor =
                        ax.state === 'favorable'
                          ? 'var(--status-good)'
                          : ax.state === 'burden'
                            ? 'var(--status-bad)'
                            : ax.state === 'neutral'
                              ? 'var(--status-warn)'
                              : 'var(--chart-axis)';
                      const axisTip: TermKey | null =
                        ax.axis === 'breadth'
                          ? 'breadth'
                          : ax.axis === 'credit'
                            ? 'hyOas'
                            : ax.axis === 'rates'
                              ? 'us10y'
                              : null;
                      return (
                        <div key={ax.axis} className="flex flex-col gap-2.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/55 p-3.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex items-center gap-1 text-[14.5px] font-bold text-[var(--text-primary)]">
                              {AXIS_NAME_KO[ax.axis] ?? ax.axis}
                              {axisTip ? <TermTip term={axisTip} /> : null}
                            </span>
                            <StatusBadge tone={axisStateToTone(ax.state)}>{ax.label}</StatusBadge>
                          </div>

                          <div className="flex items-baseline justify-between gap-2">
                            <span className="kpi-num text-[22px] font-bold text-[var(--text-primary)]">
                              {formatUnitValue(ax.value, ax.unit)}
                            </span>
                            <span className="tabular text-[12px] text-[var(--text-secondary)]">
                              기준 {formatUnitValue(ax.threshold, ax.unit)}
                            </span>
                          </div>

                          <div className="space-y-1.5">
                            <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                              {barPct !== null ? (
                                <div
                                  className="h-full rounded-full transition-all"
                                  style={{ width: `${barPct}%`, backgroundColor: toneColor, opacity: 0.88 }}
                                />
                              ) : null}
                            </div>
                            <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                              <span className="truncate">{AXIS_DECIDED_BY_KO[ax.decidedBy] ?? ax.decidedBy}</span>
                              <span className="tabular shrink-0 font-medium text-[var(--text-secondary)]">
                                전환 거리 {formatUnitDelta(ax.distanceToFlip, ax.unit)}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </DisclosureCard>

                {/* Scenario Crossroads & Event-Branching Board */}
                <ScenarioBoard
                  scenarios={brief.scenarios}
                  onAskAi={
                    onAskAi
                      ? () =>
                          onAskAi(
                            'signal',
                            '현재 가장 유력한 시나리오와 대안 시나리오, 다가오는 공식 이벤트 결과별 파급 경로와 확인 조건을 비교 분석해 줘',
                          )
                      : undefined
                  }
                />

                {/* Breadth, Sentiment & Fear/Greed */}
                <section className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-3">
                  <div className="aio-card flex flex-col items-center justify-center gap-2 p-4">
                    <FearGreedGauge
                      value={macroMetrics.fearGreed?.value ?? null}
                      label="공포·탐욕 지수"
                      asOf={macroMetrics.fearGreed?.asOf}
                    />
                    {brief.macroBoard?.surveys?.fearGreed ? (
                      <div className="flex items-center gap-3 text-[11.5px] text-[var(--text-secondary)] tabular">
                        {brief.macroBoard.surveys.fearGreed.previousScore !== null ? (
                          <span>
                            전일 {Math.round(brief.macroBoard.surveys.fearGreed.previousScore)}
                          </span>
                        ) : null}
                        {brief.macroBoard.surveys.fearGreed.previousWeek !== null ? (
                          <span>
                            1주 전 {Math.round(brief.macroBoard.surveys.fearGreed.previousWeek)}
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                  </div>

                  <div className="aio-card flex flex-col gap-3 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">미국·한국 시장 폭 · 심리</h3>
                      <button
                        type="button"
                        onClick={() => setTab('breadth')}
                        className="cursor-pointer border-0 bg-transparent p-0 text-[11.5px] font-semibold text-[var(--accent)] hover:underline"
                      >
                        상세 차트 →
                      </button>
                    </div>
                    <div className="space-y-2.5 text-[13px]">
                      {(brief.marketBreadth?.indices ?? []).map((idx) => (
                        <div
                          key={idx.id}
                          className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2 last:border-b-0 last:pb-0"
                        >
                          <div className="min-w-0">
                            <div className="font-medium text-[var(--text-primary)]">{idx.name} (SMA50)</div>
                            <div className="tabular text-[11px] text-[var(--text-muted)]">
                              SMA20 {idx.sma20Pct?.toFixed(1) ?? '—'}% · SMA200 {idx.sma200Pct?.toFixed(1) ?? '—'}%
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="tabular font-bold text-[var(--text-primary)]">
                              {idx.sma50Pct !== null ? `${idx.sma50Pct.toFixed(1)}%` : '—'}
                            </span>
                            <StatusBadge
                              tone={
                                idx.sma50Pct === null
                                  ? 'muted'
                                  : idx.sma50Pct >= 50
                                    ? 'good'
                                    : idx.sma50Pct >= 35
                                      ? 'warn'
                                      : 'bad'
                              }
                            >
                              {idx.sma50Pct === null ? '없음' : idx.sma50Pct >= 50 ? '양호' : idx.sma50Pct >= 35 ? '주의' : '약세'}
                            </StatusBadge>
                          </div>
                        </div>
                      ))}

                      {brief.macroBoard?.surveys?.aaii ? (
                        <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-2.5 py-2 text-[11.5px] tabular">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-[var(--text-secondary)]">AAII 개인 투자심리</span>
                            <span className="text-[var(--text-muted)]">참고 · {brief.macroBoard.surveys.aaii.asOf}</span>
                          </div>
                          <div className="mt-1 flex items-center justify-between text-[var(--text-primary)]">
                            <span>강세 {brief.macroBoard.surveys.aaii.bullish}%</span>
                            <span>중립 {brief.macroBoard.surveys.aaii.neutral}%</span>
                            <span>약세 {brief.macroBoard.surveys.aaii.bearish}%</span>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  </div>

                  {/* Rebound / FTD 6-stage Tracker reconciled with authoritative rallyTracking */}
                  <div className="aio-card flex flex-col gap-3 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">반등 · 확인 상승일(FTD)</h3>
                      {reboundInfo.hasHalfDayCaveat ? (
                        <StatusBadge tone="warn">반일장 주의</StatusBadge>
                      ) : brief.rallyTracking ? (
                        <StatusBadge
                          tone={
                            brief.rallyTracking.phase === 'confirmed'
                              ? (brief.rallyTracking.distributionDays ?? 0) >= 6
                                ? 'bad'
                                : 'good'
                              : brief.rallyTracking.phase === 'attempt'
                                ? 'warn'
                                : 'muted'
                          }
                        >
                          {brief.rallyTracking.phaseLabel}
                        </StatusBadge>
                      ) : null}
                    </div>
                    {brief.rallyTracking || (reboundInfo.tracker && reboundInfo.tracker.inEpisode) ? (
                      <ol className="m-0 flex list-none flex-col gap-1.5 p-0 text-[12px]">
                        {(() => {
                          const rt = brief.rallyTracking;
                          const distDays = rt?.distributionDays ?? null;
                          const stages = [
                            {
                              id: 'low',
                              name: '기준 저점',
                              met: rt?.baseLowDate ? true : (reboundInfo.tracker?.stages[0]?.met ?? null),
                              valueText: rt?.baseLowDate ?? reboundInfo.tracker?.stages[0]?.valueText ?? '—',
                            },
                            {
                              id: 'attempt',
                              name: '랠리 경과',
                              met: rt?.rallyDay != null && rt.rallyDay >= 1 ? true : (reboundInfo.tracker?.stages[1]?.met ?? null),
                              valueText:
                                rt?.rallyDay != null
                                  ? `저점 후 ${rt.rallyDay}일째`
                                  : reboundInfo.tracker?.stages[1]?.valueText ?? '—',
                            },
                            {
                              id: 'ftd',
                              name: '확인 상승일(FTD)',
                              met: rt
                                ? rt.phase === 'confirmed'
                                : (reboundInfo.tracker?.stages[2]?.met ?? null),
                              valueText: rt
                                ? rt.phase === 'confirmed'
                                  ? `${rt.lastFtdDate ?? '확인'} · 분배일 ${distDays ?? '—'}일`
                                  : '미확인 (대기)'
                                : reboundInfo.tracker?.stages[2]?.valueText ?? '—',
                            },
                            {
                              id: 'breadth',
                              name: '시장 폭 확산',
                              met:
                                macroMetrics.breadth50?.value != null
                                  ? macroMetrics.breadth50.value >= 50
                                  : null,
                              valueText:
                                macroMetrics.breadth50?.value != null
                                  ? `50일선 위 ${macroMetrics.breadth50.value.toFixed(1)}% (기준 50%)`
                                  : '—',
                            },
                            {
                              id: 'reentry',
                              name: '중기 추세 회복',
                              met: b200Rounded !== null ? b200Rounded >= 50 : null,
                              valueText:
                                b200Rounded !== null
                                  ? `200일선 위 ${b200Rounded}%`
                                  : '200일선 자료 대기',
                            },
                            {
                              id: 'persist',
                              name: '안착·분배 관리',
                              met:
                                distDays !== null && b200Rounded !== null
                                  ? distDays <= 4 && b200Rounded >= 60
                                  : null,
                              valueText:
                                distDays !== null
                                  ? distDays >= 6
                                    ? `분배 ${distDays}일 과다 · 선별 대응`
                                    : `분배 ${distDays}일 · 60%+ 확산 대기`
                                  : '추세 안착 확인 대기',
                            },
                          ];
                          return stages.map((st, idx) => (
                            <li
                              key={st.id}
                              className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-2.5 py-1.5"
                            >
                              <span className="inline-flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                                {st.met === true ? (
                                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[var(--status-good)]" />
                                ) : st.met === false ? (
                                  <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[var(--status-warn)]" />
                                ) : (
                                  <HelpCircle className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                                )}
                                {idx + 1}. {st.name}
                              </span>
                              <span className="tabular truncate text-right text-[11.5px] text-[var(--text-secondary)]">
                                {st.valueText}
                              </span>
                            </li>
                          ));
                        })()}
                      </ol>
                    ) : (
                      <div className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-3 py-6 text-center text-[12px] text-[var(--text-secondary)]">
                        현재 활성화된 하락·반등 추적 에피소드가 없거나 거래량 시계열이 비어 있습니다.
                      </div>
                    )}
                    {reboundInfo.hasHalfDayCaveat ? (
                      <p className="m-0 text-[11px] text-[var(--status-warn)]">
                        최근 구간에 NYSE 반일장(조기 마감)이 포함되어 거래량 증가 판단에 유의해야 합니다.
                      </p>
                    ) : null}
                  </div>
                </section>
              </div>
            ) : null}
          </DataBoundary>
        ) : null}

        {activeTab === 'sentiment' ? (
          <DataBoundary
            status={briefResource.status}
            error={briefResource.error}
            asOf={briefResource.asOf}
            retry={briefResource.retry}
            skeletonCards={3}
            skeletonHeight={220}
          >
            <div className="flex flex-col gap-4">
              {brief?.marketTemperature ? (
                <MarketTemperatureCard board={brief.marketTemperature} />
              ) : null}
              <PsychologyNarrativeSection
                pulse={brief?.psychologyPulse}
                reading={brief?.screenReadings?.sentiment}
                onAskAi={onAskAi ? (p) => onAskAi('sentiment', p) : undefined}
              />
            </div>
          </DataBoundary>
        ) : null}

        {activeTab === 'breadth' ? (
          <DataBoundary
            status={briefResource.status}
            error={briefResource.error}
            asOf={briefResource.asOf}
            retry={briefResource.retry}
            skeletonCards={3}
            skeletonHeight={220}
          >
            <MarketBreadthSection
              breadth={brief?.marketBreadth}
              history={history}
              reading={brief?.screenReadings?.breadth}
              breadthAxis={brief?.marketRegime.axes.find((a) => a.axis === 'breadth')}
              krFlows={brief?.krInvestorFlows}
              onAskAi={onAskAi ? (p) => onAskAi('breadth', p) : undefined}
            />
          </DataBoundary>
        ) : null}

        {activeTab === 'macro' ? (
          <DataBoundary
            status={historyResource.status}
            error={historyResource.error}
            asOf={historyResource.asOf}
            retry={historyResource.retry}
            skeletonCards={2}
            skeletonHeight={220}
          >
            <div className="flex flex-col gap-4">
              {/* Macro / FX-Bond AI Reading Toggle Card */}
              {(() => {
                const hasMacroReading = brief?.screenReadings?.macro?.status === 'verified';
                const hasFxBondReading = brief?.screenReadings?.fxbond?.status === 'verified';
                if (!hasMacroReading && !hasFxBondReading) return null;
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
                return (
                  <div className="space-y-2">
                    <div className="flex items-center gap-1.5">
                      {hasMacroReading ? (
                        <button
                          type="button"
                          onClick={() => setMacroReadingView('macro')}
                          className={`cursor-pointer rounded-[var(--radius-pill)] border px-2.5 py-1 text-[11.5px] font-semibold ${
                            effectiveView === 'macro'
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                          }`}
                        >
                          거시·물가 해석
                        </button>
                      ) : null}
                      {hasFxBondReading ? (
                        <button
                          type="button"
                          onClick={() => setMacroReadingView('fxbond')}
                          className={`cursor-pointer rounded-[var(--radius-pill)] border px-2.5 py-1 text-[11.5px] font-semibold ${
                            effectiveView === 'fxbond'
                              ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]'
                          }`}
                        >
                          금리·환율 해석
                        </button>
                      ) : null}
                    </div>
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
                  </div>
                );
              })()}

              {/* 3 Question Groups WITH Change Rates (5D/20D) & Context */}
              <section className="grid grid-cols-1 gap-3 lg:grid-cols-3">
                {[
                  {
                    q: '위험한가?',
                    desc: '신용·변동성·단기 자금 긴장 점검',
                    items: [
                      {
                        label: 'HY 신용 스프레드',
                        sub: '투기등급 회사채 가산금리',
                        v: macroMetrics.hyOas,
                        unit: 'bp' as const,
                        delta: formatDeltaTag(macroMetrics.hyD20, 'bp', '20D'),
                      },
                      {
                        label: 'VIX 변동성',
                        sub: 'S&P 500 30일 내재 변동성',
                        v: macroMetrics.vix,
                        unit: 'index' as const,
                        delta: formatDeltaTag(macroMetrics.vixD5, 'pct', '5D'),
                      },
                      {
                        label: macroMetrics.sofrSpread ? 'SOFR - IORB' : '채권 변동성 (MOVE)',
                        sub: macroMetrics.sofrSpread ? '초단기 자금 조달 긴장도' : '미 국채 내재 변동성 지수',
                        v: macroMetrics.sofrSpread ?? macroMetrics.move,
                        unit: macroMetrics.sofrSpread ? ('bp' as const) : ('index' as const),
                        delta: macroMetrics.sofrSpread ? null : formatDeltaTag(macroMetrics.moveD20, 'pct', '20D'),
                      },
                    ],
                  },
                  {
                    q: '버틸 만한가?',
                    desc: '물가·금리·고용 둔화 압력 점검',
                    items: [
                      {
                        label: '미국 10년물 금리',
                        sub: '장기 할인율 벤치마크',
                        v: macroMetrics.us10y,
                        unit: 'yield_pct' as const,
                        delta: formatDeltaTag(macroMetrics.us10yD20, 'bp', '20D'),
                      },
                      {
                        label: '근원 PCE 전년비',
                        sub: '연준 목표 2.0% 기준 지표',
                        v: macroMetrics.pceYoy,
                        unit: 'pct' as const,
                        delta: macroMetrics.pceYoy
                          ? `목표 대비 ${macroMetrics.pceYoy.value - 2 > 0 ? '+' : ''}${(macroMetrics.pceYoy.value - 2).toFixed(1)}%p`
                          : null,
                      },
                      {
                        label: '근원 CPI 전년비',
                        sub: '소비자 물가 변동 추이',
                        v: macroMetrics.cpiYoy,
                        unit: 'pct' as const,
                        delta: macroMetrics.cpiYoy
                          ? `목표 대비 ${macroMetrics.cpiYoy.value - 2 > 0 ? '+' : ''}${(macroMetrics.cpiYoy.value - 2).toFixed(1)}%p`
                          : null,
                      },
                    ],
                  },
                  {
                    q: '어느 쪽으로 작용하나?',
                    desc: '달러·원화·원자재 압력 방향',
                    items: [
                      {
                        label: '달러 인덱스 (DXY)',
                        sub: '글로벌 유동성·원자재 역상관',
                        v: macroMetrics.dxy,
                        unit: 'index' as const,
                        delta: formatDeltaTag(macroMetrics.dxyD20, 'pct', '20D'),
                      },
                      {
                        label: '원/달러 환율',
                        sub: '한국 자산 환차손익 요인',
                        v: macroMetrics.usdkrw,
                        unit: 'krw_fx' as const,
                        delta: formatDeltaTag(macroMetrics.krwD20, 'pct', '20D'),
                      },
                      {
                        label: 'WTI 유가',
                        sub: '에너지·물가 상방 압력',
                        v: macroMetrics.oil,
                        unit: 'price' as const,
                        delta: formatDeltaTag(macroMetrics.oilD20, 'pct', '20D'),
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
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </section>

              {/* Global FX 1Y Range + Sovereign Rates (US/JP/KR) + BOJ/Fed/ECB Headlines */}
              <GlobalFxBoard data={brief?.globalFxBoard} />

              {/* Cross-Asset Divergence + 4-Tenor Yields + Expectations + 4 Groups + Auctions + Research Reference */}
              <MacroIndicatorsBoard
                board={brief?.macroBoard}
                history={history}
                crossAssetDivergence={brief?.crossAssetDivergence}
                researchReference={brief?.researchReference}
              />

              {/* Growth × Inflation Quadrant + Treasury Yield Curve / Benchmark */}
              <section className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-2">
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
              <section className="aio-card p-4 sm:p-5">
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
            </div>
          </DataBoundary>
        ) : null}

        {activeTab === 'themes' ? (
          <DataBoundary
            status={themesResource.status}
            error={themesResource.error}
            asOf={themesResource.asOf}
            retry={themesResource.retry}
            skeletonCards={2}
            skeletonHeight={260}
          >
            {themes ? (
              <div className="flex flex-col gap-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)]">
                    {(
                      [
                        ['map', 'S&P 500 MAP · 미국 테마'],
                        ['ai-chain', 'AI 공급망 대시보드'],
                        ['korea', '한국 테마'],
                      ] as const
                    ).map(([id, label]) => (
                      <button
                        key={id}
                        type="button"
                        onClick={() => selectThemeSub(id)}
                        className={`cursor-pointer border-0 px-3 py-1.5 text-[12px] font-semibold ${
                          themeSub === id
                            ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                            : 'bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  {themeSub !== 'ai-chain' ? (
                    <div className="inline-flex overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                      {([['5d', '1주(5일)'], ['20d', '1개월']] as const).map(([h, label]) => (
                        <button
                          key={h}
                          type="button"
                          onClick={() => setThemeHorizon(h)}
                          className={`cursor-pointer border-0 px-3 py-1.5 text-[12px] font-medium ${
                            themeHorizon === h
                              ? 'bg-[var(--bg-subtle)] font-semibold text-[var(--text-primary)]'
                              : 'bg-transparent text-[var(--text-secondary)]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  ) : null}
                </div>

                {themeSub === 'ai-chain' ? (
                  <AiSupplyChainDashboard
                    data={themes.aiSupplyChainDashboard}
                    onAskAi={onAskAi ? (p) => onAskAi('ai-chain', p) : undefined}
                  />
                ) : (
                  <>
                    {/* Verified AI Themes / Korea Reading */}
                    {(themeMarket === 'US' ? brief?.screenReadings?.themes : brief?.screenReadings?.korea)?.status === 'verified' ? (
                      <SectionReadingCard
                        title={themeMarket === 'US' ? '미국 테마 · 섹터 순환 AI 해석' : '한국 시장 · 테마 연동 AI 해석'}
                        paragraphs={(
                          (themeMarket === 'US' ? brief?.screenReadings?.themes?.text : brief?.screenReadings?.korea?.text) ?? ''
                        )
                          .split(/\n+/)
                          .filter(Boolean)}
                        onAskAi={
                          onAskAi
                            ? () =>
                                onAskAi(
                                  themeMarket === 'US' ? 'themes' : 'korea',
                                  themeMarket === 'US'
                                    ? '현재 강한 미국 테마·섹터의 지속성과 약한 테마의 반등 조건을 비교해 줘'
                                    : '미국 반도체·금리 흐름이 한국 테마와 수급에 어떻게 이어지는지 해석해 줘',
                                )
                            : undefined
                        }
                      />
                    ) : null}

                    {/* Full 503-stock Squarified S&P 500 Market Map */}
                    {themeSub === 'map' && themes.sp500Map && themes.sp500Map.length > 0 ? (
                      <Sp500Treemap items={themes.sp500Map} asOf={themes.asOf} />
                    ) : null}

                    {/* Interactive Theme Explorer + Member Drill-down + Expandable 11 Sectors */}
                    <ThemeExplorerSection
                      themeMarket={themeMarket}
                      themeHorizon={themeHorizon}
                      themes={selectedThemes}
                      sectors={themes.sectors}
                      showFwdPe={sectorVisibility.showFwdPe}
                      hiddenCols={sectorVisibility.hiddenCols}
                      breakoutRadar={themes.breakoutRadar}
                    />
                  </>
                )}
              </div>
            ) : null}
          </DataBoundary>
        ) : null}

        {activeTab === 'indices' ? (
          <DataBoundary
            status={briefResource.status}
            error={briefResource.error}
            asOf={briefResource.asOf}
            retry={briefResource.retry}
            skeletonCards={4}
            skeletonHeight={180}
          >
            {brief ? (
              <IndexChartsSection
                indexCards={brief.indexCards}
                history={history}
                reading={brief.screenReadings?.charts}
                onAskAi={onAskAi ? (p) => onAskAi('charts', p) : undefined}
              />
            ) : null}
          </DataBoundary>
        ) : null}
      </div>
    </div>
  );
}
