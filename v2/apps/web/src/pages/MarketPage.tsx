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
import { DivergingBarChart } from '@/components/charts/DivergingBarChart';
import { FearGreedGauge } from '@/components/charts/FearGreedGauge';
import { MacroQuadrantSvg } from '@/components/charts/MacroQuadrantSvg';
import { YieldCurveSvg } from '@/components/charts/MiniBarCharts';
import { RrgChartSvg } from '@/components/charts/RrgChartSvg';
import { SparklineSvg } from '@/components/charts/SparklineSvg';
import { SeriesLineChart } from '@/components/charts/CandleChart';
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
  RRG_STATE_KO,
} from '@/lib/format';
import { extractSeriesTail, latestValid, seriesDelta } from '@/lib/history';

type MarketTab = 'regime' | 'macro' | 'themes' | 'indices';

interface MarketPageProps {
  readonly briefResource: DataResource<DailyBrief>;
  readonly historyResource: DataResource<ColumnarHistory>;
  readonly themesResource: DataResource<ThemesSnapshot>;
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

function resolveIndexHistoryKey(symbol: string, referenceProduct: string): string {
  const s = symbol.toUpperCase();
  if (s === '^GSPC' || s === 'SPX') return 'spx';
  if (s === '^NDX' || s === 'NDX') return 'ndx';
  if (s === '^SOX' || s === 'SOX') return 'sox';
  if (s === '^RUT' || s === 'RUT') return 'rut';
  if (s === '^KS11' || s === 'KOSPI') return 'kospi';
  if (s === '^KQ11' || s === 'KOSDAQ') return 'kosdaq';
  if (s === '^IXIC' || s === 'IXIC') return 'nasdaq';
  if (s === '^DJI' || s === 'DJI') return 'dow';
  return referenceProduct.split(/\s+/)[0]?.toLowerCase() ?? '';
}

function computeAxisBarPct(ax: DailyBrief['marketRegime']['axes'][number]): number | null {
  if (ax.value === null) return null;
  if (ax.threshold !== null && ax.distanceToFlip !== null) {
    const scale = Math.max(Math.abs(ax.threshold), 10);
    // Direction-aware fill so 'favorable' always reads intuitively high, 'burden' reads low.
    if (ax.state === 'favorable') {
      const bonus = Math.min(28, (Math.abs(ax.distanceToFlip) / scale) * 28);
      return Math.round(Math.max(66, Math.min(96, 68 + bonus)));
    }
    if (ax.state === 'burden') {
      const penalty = Math.min(22, (Math.abs(ax.distanceToFlip) / scale) * 22);
      return Math.round(Math.max(8, Math.min(34, 30 - penalty)));
    }
    if (ax.state === 'neutral') {
      return 50;
    }
  }
  if (ax.state === 'favorable') return 78;
  if (ax.state === 'neutral') return 50;
  if (ax.state === 'burden') return 22;
  return null;
}

export function MarketPage({ briefResource, historyResource, themesResource }: MarketPageProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const activeTab: MarketTab =
    rawTab === 'macro' || rawTab === 'themes' || rawTab === 'indices' ? rawTab : 'regime';

  const [themeMarket, setThemeMarket] = useState<MarketCode>('US');
  const [themeHorizon, setThemeHorizon] = useState<'5d' | '20d'>('5d');

  const setTab = (tab: MarketTab) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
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
      readFirstValid(history, ['corePceYoy', 'core_pce_yoy']) ??
      readBriefFact(brief, ['macro:core_pce']);
    const pce3m = readFirstValid(history, ['corePce3m', 'core_pce_3m']);
    const cpiYoy =
      readFirstValid(history, ['coreCpiYoy', 'core_cpi_yoy']) ??
      readBriefFact(brief, ['macro:core_cpi']);
    const cpi3m = readFirstValid(history, ['coreCpi3m', 'core_cpi_3m']);
    const payroll3m = readFirstValid(history, ['payroll3m', 'payrolls3m']);
    const payrollPrev = readFirstValid(history, ['payrollPrior3m', 'payrollsPrior3m']);

    const us10yD20 = readFirstDelta(history, ['dgs10', 'us10y', 'treasury10y', 'tnx'], 20, 'bp');
    const hyD20 = readFirstDelta(history, ['hyOas', 'hy_oas', 'hyOasBp', 'bamlh0a0hym2'], 20, 'abs');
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
      if (d && typeof c === 'number' && Number.isFinite(c)) {
        const v = volVals[i];
        bars.push({
          date: d,
          close: c,
          volume: typeof v === 'number' && Number.isFinite(v) ? v : null,
        });
      }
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
  }, [history, macroMetrics.breadth200]);

  const selectedThemes = useMemo(() => {
    if (!themes) return [];
    return themeMarket === 'US' ? themes.usThemes : themes.krThemes;
  }, [themeMarket, themes]);

  const divergingThemeItems = useMemo(() => {
    return selectedThemes
      .map((t) => ({
        id: t.id,
        label: t.name,
        value: themeHorizon === '5d' ? t.ret5dMedian : t.ret20dMedian,
        subLabel: `${t.memberCount}종목 · ${RRG_STATE_KO[t.strengthState] ?? '미확인'}`,
      }))
      .filter((x): x is { id: string; label: string; value: number; subLabel: string } => typeof x.value === 'number' && Number.isFinite(x.value))
      .sort((a, b) => b.value - a.value)
      .slice(0, 12);
  }, [selectedThemes, themeHorizon]);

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
                {/* Overall Verdict Header */}
                <section className="aio-card flex flex-wrap items-center justify-between gap-4 p-5">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <StatusBadge tone={verdictToTone(brief.marketRegime.verdict)}>
                        종합 판정: {brief.marketRegime.verdict}
                      </StatusBadge>
                      <span className="tabular text-[12px] text-[var(--text-muted)]">
                        {brief.marketRegime.asOf ? `${formatShortDate(brief.marketRegime.asOf)} 기준` : ''}
                      </span>
                    </div>
                    <div className="text-xs text-[var(--text-secondary)]">{summary?.label}</div>
                    <p className="m-0 text-[14px] text-[var(--text-secondary)]">
                      {summary?.draft
                        ? summary.draft.regimeNarrative
                        : `양호 ${brief.marketRegime.counts.favorable}축 · 중립 ${brief.marketRegime.counts.neutral}축 · 부담 ${brief.marketRegime.counts.burden}축 · 확인 불가 ${brief.marketRegime.counts.unknown}축으로 구성된 판정입니다.`}
                    </p>
                  </div>
                </section>

                {/* 6-Axis Verdict Board */}
                <section className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3" aria-label="6축 판정판">
                  {brief.marketRegime.axes.map((ax) => {
                    const barPct = computeAxisBarPct(ax);
                    const toneColor =
                      ax.state === 'favorable'
                        ? 'var(--status-good)'
                        : ax.state === 'burden'
                          ? 'var(--status-bad)'
                          : ax.state === 'neutral'
                            ? 'var(--status-warn)'
                            : 'var(--chart-axis)';
                    return (
                      <div key={ax.axis} className="aio-card flex flex-col gap-2.5 p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[15px] font-bold text-[var(--text-primary)]">
                            {AXIS_NAME_KO[ax.axis] ?? ax.axis}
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
                </section>

                {/* Breadth, Sentiment & Fear/Greed */}
                <section className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-3">
                  <div className="aio-card flex flex-col items-center justify-center p-4">
                    <FearGreedGauge
                      value={macroMetrics.fearGreed?.value ?? null}
                      label="공포·탐욕 지수"
                      asOf={macroMetrics.fearGreed?.asOf}
                    />
                  </div>

                  <div className="aio-card flex flex-col gap-3 p-4">
                    <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">시장 폭 · 참여도</h3>
                    <div className="space-y-2.5 text-[13px]">
                      {[
                        {
                          label: '50일선 위 종목 비율',
                          val: macroMetrics.breadth50?.value ?? null,
                          unit: '%',
                          badge:
                            macroMetrics.breadth50 === null
                              ? { tone: 'muted' as const, text: '없음' }
                              : macroMetrics.breadth50.value >= 60
                                ? { tone: 'good' as const, text: '정상' }
                                : macroMetrics.breadth50.value >= 40
                                  ? { tone: 'warn' as const, text: '주의' }
                                  : { tone: 'bad' as const, text: '경고' },
                          asOf: macroMetrics.breadth50?.asOf,
                        },
                        {
                          label: '200일선 위 종목 비율',
                          val: macroMetrics.breadth200?.value ?? null,
                          unit: '%',
                          badge:
                            macroMetrics.breadth200 === null
                              ? { tone: 'muted' as const, text: '없음' }
                              : macroMetrics.breadth200.value >= 60
                                ? { tone: 'good' as const, text: '정상' }
                                : macroMetrics.breadth200.value >= 50
                                  ? { tone: 'warn' as const, text: '주의' }
                                  : { tone: 'bad' as const, text: '경고' },
                          asOf: macroMetrics.breadth200?.asOf,
                        },
                        {
                          label: 'VIX / VIX3M 비율',
                          val:
                            macroMetrics.vix && macroMetrics.vix3m && macroMetrics.vix3m.value > 0
                              ? macroMetrics.vix.value / macroMetrics.vix3m.value
                              : null,
                          unit: 'x',
                          badge:
                            !macroMetrics.vix || !macroMetrics.vix3m
                              ? { tone: 'muted' as const, text: '없음' }
                              : macroMetrics.vix.value / macroMetrics.vix3m.value >= 1
                                ? { tone: 'bad' as const, text: '경고' }
                                : macroMetrics.vix.value / macroMetrics.vix3m.value >= 0.95
                                  ? { tone: 'warn' as const, text: '주의' }
                                  : { tone: 'good' as const, text: '정상' },
                          asOf: macroMetrics.vix?.asOf,
                        },
                        {
                          label: 'AAII 투자심리 스프레드',
                          val: macroMetrics.aaii?.value ?? null,
                          unit: '%p',
                          badge:
                            macroMetrics.aaii === null
                              ? { tone: 'muted' as const, text: '없음' }
                              : macroMetrics.aaii.value < -20
                                ? { tone: 'warn' as const, text: '극단 비관' }
                                : macroMetrics.aaii.value > 20
                                  ? { tone: 'warn' as const, text: '극단 낙관' }
                                  : { tone: 'muted' as const, text: '중립 범위' },
                          asOf: macroMetrics.aaii?.asOf,
                        },
                      ].map((row) => (
                        <div
                          key={row.label}
                          className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-2 last:border-b-0 last:pb-0"
                        >
                          <div className="min-w-0">
                            <div className="text-[var(--text-primary)]">{row.label}</div>
                            {row.asOf ? <div className="tabular text-[11px] text-[var(--text-muted)]">{row.asOf}</div> : null}
                          </div>
                          <div className="flex shrink-0 items-center gap-2">
                            <span className="tabular font-semibold text-[var(--text-primary)]">
                              {row.val !== null ? `${row.val.toFixed(row.unit === 'x' ? 2 : 1)}${row.unit}` : '—'}
                            </span>
                            <StatusBadge tone={row.badge.tone}>{row.badge.text}</StatusBadge>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Rebound / FTD 6-stage Tracker with deduplicated descriptions */}
                  <div className="aio-card flex flex-col gap-3 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">반등 · 확인 상승일(FTD)</h3>
                      {reboundInfo.hasHalfDayCaveat ? (
                        <StatusBadge tone="warn">반일장 주의</StatusBadge>
                      ) : null}
                    </div>
                    {reboundInfo.tracker && reboundInfo.tracker.inEpisode ? (
                      <ol className="m-0 flex list-none flex-col gap-1.5 p-0 text-[12px]">
                        {reboundInfo.tracker.stages.map((st, idx) => {
                          const valueDisplay =
                            st.id === 'reentry'
                              ? b200Rounded !== null
                                ? `1차 확인 (현재 200일선 ${b200Rounded}%)`
                                : '10개월선·변동성 대기'
                              : st.id === 'persist'
                                ? b200Rounded !== null
                                  ? `확산 유지 (60%+ 기준, 현 ${b200Rounded}%)`
                                  : '추세 안착 확인 대기'
                                : st.valueText;
                          return (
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
                                {valueDisplay}
                              </span>
                            </li>
                          );
                        })}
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
              {/* 3 Question Groups (reads history.series with brief.facts fallback!) */}
              <section className="grid grid-cols-1 gap-3 lg:grid-cols-3">
                {[
                  {
                    q: '위험한가?',
                    desc: '신용·변동성·단기 자금 긴장 점검',
                    items: [
                      { label: 'HY 신용 스프레드', sub: '투기등급 회사채 가산금리', v: macroMetrics.hyOas, unit: 'bp' as const },
                      { label: 'VIX 변동성', sub: 'S&P 500 30일 내재 변동성', v: macroMetrics.vix, unit: 'index' as const },
                      {
                        label: macroMetrics.sofrSpread ? 'SOFR - IORB' : '채권 변동성 (MOVE)',
                        sub: macroMetrics.sofrSpread ? '초단기 자금 조달 긴장도' : '미 국채 내재 변동성 지수',
                        v: macroMetrics.sofrSpread ?? macroMetrics.move,
                        unit: macroMetrics.sofrSpread ? ('bp' as const) : ('index' as const),
                      },
                    ],
                  },
                  {
                    q: '버틸 만한가?',
                    desc: '물가·금리·고용 둔화 압력 점검',
                    items: [
                      { label: '미국 10년물 금리', sub: '장기 할인율 벤치마크', v: macroMetrics.us10y, unit: 'pct' as const },
                      { label: '근원 PCE 전년비', sub: '연준 선호 물가 지표', v: macroMetrics.pceYoy, unit: 'pct' as const },
                      { label: '근원 CPI 전년비', sub: '소비자 물가 변동 추이', v: macroMetrics.cpiYoy, unit: 'pct' as const },
                    ],
                  },
                  {
                    q: '어느 쪽으로 작용하나?',
                    desc: '달러·원화·원자재 압력 방향',
                    items: [
                      { label: '달러 인덱스 (DXY)', sub: '글로벌 유동성·원자재 역상관', v: macroMetrics.dxy, unit: 'index' as const },
                      { label: '원/달러 환율', sub: '한국 자산 환차손익 요인', v: macroMetrics.usdkrw, unit: 'krw_fx' as const },
                      { label: 'WTI 유가', sub: '에너지·물가 상방 압력', v: macroMetrics.oil, unit: 'price' as const },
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
                                  : formatUnitValue(item.v.value, item.unit)
                                : '—'}
                            </div>
                            {item.v ? <div className="tabular text-[11px] text-[var(--text-muted)]">{item.v.asOf}</div> : null}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </section>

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
                      hideUnplottedBadge
                    />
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
                          3M·1Y·2Y·5Y·30Y 만기별 금리 시계열이 스냅샷에 적재되면 수익률 곡선이 자동으로 그려집니다.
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
                    {(['US', 'KR'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setThemeMarket(m)}
                        className={`cursor-pointer border-0 px-3 py-1.5 text-[12px] font-semibold ${
                          themeMarket === m
                            ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                            : 'bg-transparent text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                        }`}
                      >
                        {m === 'US' ? '미국 테마' : '한국 테마'}
                      </button>
                    ))}
                  </div>
                  <div className="inline-flex overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
                    {([['5d', '1주(5일)'], ['20d', '1달(20일)']] as const).map(([h, label]) => (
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
                </div>

                <div className="grid grid-cols-1 items-stretch gap-4 xl:grid-cols-2">
                  <section className="aio-card flex h-full flex-col p-4 sm:p-5">
                    <h3 className="mb-3 m-0 text-[16px] font-bold text-[var(--text-primary)]">
                      {themeMarket === 'US' ? '미국' : '한국'} 테마 중앙값 등락 ({themeHorizon === '5d' ? '1주' : '1달'})
                    </h3>
                    <div className="flex flex-1 flex-col justify-center">
                      <DivergingBarChart items={divergingThemeItems} />
                    </div>
                  </section>

                  <section className="aio-card flex h-full flex-col p-4 sm:p-5">
                    <h3 className="mb-3 m-0 text-[16px] font-bold text-[var(--text-primary)]">상대 회전 그래프 (RRG)</h3>
                    <RrgChartSvg
                      series={selectedThemes
                        .filter((t) => t.rrgTrail.length > 0)
                        .slice(0, 10)
                        .map((t) => ({ id: t.id, label: t.name, trail: t.rrgTrail }))}
                    />
                  </section>
                </div>

                {/* 11-Sector Table (auto-hides low coverage columns) */}
                <section className="aio-card p-4 sm:p-5">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">11개 섹터 현황</h3>
                    {sectorVisibility.hiddenCols.length > 0 ? (
                      <span className="text-[11px] text-[var(--text-muted)]">
                        자동 숨김 열: {sectorVisibility.hiddenCols.join(', ')}
                      </span>
                    ) : null}
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[600px] border-collapse text-[13px]">
                      <thead>
                        <tr className="border-b border-[var(--border-subtle)] text-left text-[12px] text-[var(--text-secondary)]">
                          <th className="whitespace-nowrap py-2 pr-3 font-semibold">섹터</th>
                          <th className="whitespace-nowrap py-2 px-2 font-semibold">ETF</th>
                          <th className="whitespace-nowrap py-2 px-2 text-right font-semibold">비중</th>
                          <th className="whitespace-nowrap py-2 px-2 text-right font-semibold">1D</th>
                          <th className="whitespace-nowrap py-2 px-2 text-right font-semibold">5D</th>
                          <th className="whitespace-nowrap py-2 px-2 text-right font-semibold">20D</th>
                          <th className="whitespace-nowrap py-2 px-2 text-right font-semibold">50일선 괴리</th>
                          {sectorVisibility.showFwdPe ? (
                            <th className="whitespace-nowrap py-2 pl-2 text-right font-semibold">선행 P/E</th>
                          ) : null}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {themes.sectors.map((sec) => (
                          <tr key={sec.id} className="hover:bg-[var(--bg-subtle)]">
                            <td className="py-2 pr-3 font-medium text-[var(--text-primary)]">{sec.name}</td>
                            <td className="py-2 px-2 font-mono text-[12px] font-semibold text-[var(--accent)]">{sec.etf}</td>
                            <td className="tabular py-2 px-2 text-right text-[var(--text-secondary)]">
                              {sec.weightPct !== null ? `${sec.weightPct.toFixed(1)}%` : '—'}
                            </td>
                            <td className="py-2 px-2 text-right"><SignedPctText value={sec.ret1d} /></td>
                            <td className="py-2 px-2 text-right"><SignedPctText value={sec.ret5d} /></td>
                            <td className="py-2 px-2 text-right"><SignedPctText value={sec.ret20d} /></td>
                            <td className="py-2 px-2 text-right"><SignedPctText value={sec.vs50} decimals={1} /></td>
                            {sectorVisibility.showFwdPe ? (
                              <td className="tabular py-2 pl-2 text-right text-[var(--text-primary)]">
                                {sec.fwdPe !== null ? `${sec.fwdPe.toFixed(1)}x` : '—'}
                              </td>
                            ) : null}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>

                {/* Interactive AI Supply Chain Stack */}
                <section className="aio-card p-4 sm:p-5">
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">
                      AI 공급망 {themes.aiSupplyChain.length}층
                    </h3>
                    <Link to="/library?tab=atlas" className="text-[12px] font-medium text-[var(--accent)] no-underline hover:underline">
                      아틀라스 전체 보기 →
                    </Link>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-4">
                    {themes.aiSupplyChain
                      .slice()
                      .sort((a, b) => a.order - b.order)
                      .map((layer) => (
                        <div
                          key={layer.id}
                          className="flex flex-col justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3"
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[11px] font-semibold text-[var(--text-muted)]">L{layer.order}</span>
                              <SignedPctText value={layer.medianRet20d} decimals={1} className="text-[11px]" />
                            </div>
                            <div className="mt-0.5 text-[13px] font-bold text-[var(--text-primary)]">{layer.name}</div>
                            {layer.description ? (
                              <p className="mt-0.5 mb-0 text-[11px] leading-snug text-[var(--text-secondary)]">
                                {layer.description}
                              </p>
                            ) : null}
                          </div>
                          <div className="flex flex-wrap gap-1">
                            {layer.symbols.slice(0, 6).map((sym) => (
                              <Link
                                key={sym}
                                to={`/stock/${encodeURIComponent(sym)}`}
                                className="rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-primary)] no-underline hover:border-[var(--accent)] hover:text-[var(--accent)]"
                              >
                                {sym}
                              </Link>
                            ))}
                          </div>
                        </div>
                      ))}
                  </div>
                </section>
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
              <div className="flex flex-col gap-4">
                {/* Representative Index Charts FIRST — Fixed symbol lookup! */}
                <section className="grid grid-cols-1 gap-4 md:grid-cols-2" aria-label="대표 지수 차트">
                  {brief.indexCards.map((card) => {
                    const seriesKey = resolveIndexHistoryKey(card.symbol, card.referenceProduct);
                    const tail = extractSeriesTail(history, seriesKey, 120);
                    const chartPoints =
                      tail.length >= 2
                        ? tail.map((p) => ({ time: p.date, value: p.value }))
                        : [];
                    return (
                      <div key={card.symbol} className="aio-card p-4">
                        <div className="mb-3 flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-2">
                              <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">{card.name}</h3>
                              <span
                                title={card.referenceProduct}
                                className="rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[10.5px] font-semibold text-[var(--text-secondary)]"
                              >
                                {seriesKey.toUpperCase()}
                              </span>
                            </div>
                            <span className="tabular text-[11px] text-[var(--text-muted)]">
                              {formatShortDate(card.asOf)} 종가 · 최근 {chartPoints.length}거래일
                            </span>
                          </div>
                          <div className="text-right">
                            <div className="kpi-num text-[20px] font-bold text-[var(--text-primary)]">
                              {formatNumber(card.close, 2)}
                            </div>
                            <SignedPctText value={card.change1dPct} className="text-[12px]" />
                          </div>
                        </div>
                        <SeriesLineChart points={chartPoints} height={180} decimals={2} />
                        <div className="mt-2.5 flex items-center justify-between border-t border-[var(--border-subtle)] pt-2 text-[12px] text-[var(--text-secondary)]">
                          <span>5거래일 <SignedPctText value={card.change5dPct} /></span>
                          <span>20거래일 <SignedPctText value={card.change20dPct} /></span>
                          <span
                            className={`tabular ${
                              card.pctFrom52wHigh !== null && card.pctFrom52wHigh <= -20
                                ? 'font-semibold text-[var(--status-warn)]'
                                : ''
                            }`}
                          >
                            52주 고점 대비 {card.pctFrom52wHigh !== null ? `${card.pctFrom52wHigh.toFixed(1)}%` : '—'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </section>

                {/* Cross-confirmation Summary Table BELOW */}
                <section className="aio-card p-4 sm:p-5">
                  <h3 className="mb-3 m-0 text-[16px] font-bold text-[var(--text-primary)]">지수 교차 확인표</h3>
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[560px] border-collapse text-[13px]">
                      <thead>
                        <tr className="border-b border-[var(--border-subtle)] text-left text-[12px] text-[var(--text-secondary)]">
                          <th className="whitespace-nowrap py-2 pr-3 font-semibold">지수</th>
                          <th className="whitespace-nowrap py-2 px-2 font-semibold">기준 상품</th>
                          <th className="whitespace-nowrap py-2 px-2 text-right font-semibold">종가</th>
                          <th className="whitespace-nowrap py-2 px-2 text-right font-semibold">1일</th>
                          <th className="whitespace-nowrap py-2 px-2 text-right font-semibold">5일</th>
                          <th className="whitespace-nowrap py-2 px-2 text-right font-semibold">20일</th>
                          <th className="whitespace-nowrap py-2 pl-2 text-right font-semibold">52주 고점 대비</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {brief.indexCards.map((c) => (
                          <tr key={c.symbol} className="hover:bg-[var(--bg-subtle)]">
                            <td className="py-2 pr-3 font-medium text-[var(--text-primary)]">{c.name}</td>
                            <td className="py-2 px-2 text-[var(--text-secondary)]">{c.referenceProduct}</td>
                            <td className="tabular py-2 px-2 text-right font-semibold text-[var(--text-primary)]">
                              {formatNumber(c.close, 2)}
                            </td>
                            <td className="py-2 px-2 text-right"><SignedPctText value={c.change1dPct} /></td>
                            <td className="py-2 px-2 text-right"><SignedPctText value={c.change5dPct} /></td>
                            <td className="py-2 px-2 text-right"><SignedPctText value={c.change20dPct} /></td>
                            <td
                              className={`tabular py-2 pl-2 text-right ${
                                c.pctFrom52wHigh !== null && c.pctFrom52wHigh <= -20
                                  ? 'font-semibold text-[var(--status-warn)]'
                                  : 'text-[var(--text-secondary)]'
                              }`}
                            >
                              {c.pctFrom52wHigh !== null ? `${c.pctFrom52wHigh.toFixed(1)}%` : '—'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </section>
              </div>
            ) : null}
          </DataBoundary>
        ) : null}
      </div>
    </div>
  );
}
