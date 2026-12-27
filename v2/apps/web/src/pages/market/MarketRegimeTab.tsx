import { AlertCircle, CheckCircle2, HelpCircle } from 'lucide-react';
import type { ColumnarHistory, DailyBrief } from '@aio/contracts';
import { briefSummary } from '@/data/brief-summary';
import { FearGreedGauge } from '@/components/charts/FearGreedGauge';
import { DisclosureCard } from '@/components/DisclosureCard';
import { MarketCheckpointsCard } from '@/components/MarketCheckpointsCard';
import { ScenarioBoard } from '@/components/ScenarioBoard';
import { SectionReadingCard } from '@/components/SectionReadingCard';
import { TermTip, type TermKey } from '@/components/TermTip';
import { axisStateToTone, SignedPctText, StatusBadge, verdictToTone } from '@/components/StatusBadge';
import {
  AXIS_DECIDED_BY_KO,
  AXIS_NAME_KO,
  formatShortDate,
  formatUnitDelta,
  formatUnitValue,
} from '@/lib/format';
import { computeSemiLeadershipCheck, computeSpx50Streak } from '@/lib/history';
import { computeTrendMacroAlignment, DRAWDOWN_ARCHETYPES } from './market-alignment';
import { useReboundInfo, type MacroMetrics } from './use-market-metrics';

interface MarketRegimeTabProps {
  readonly brief: DailyBrief;
  readonly history: ColumnarHistory | null;
  readonly macroMetrics: MacroMetrics;
  readonly onOpenBreadth: () => void;
  readonly onAskAi?: (section?: string, prompt?: string) => void;
}

export function MarketRegimeTab({
  brief,
  history,
  macroMetrics,
  onOpenBreadth,
  onAskAi,
}: MarketRegimeTabProps) {
  const summary = briefSummary(brief, Date.now());
  const reboundInfo = useReboundInfo(brief.session, history, macroMetrics.breadth200?.value ?? null);
  const b200Rounded = macroMetrics.breadth200 ? Math.round(macroMetrics.breadth200.value) : null;
  const spx50Streak = computeSpx50Streak(history, brief.session);
  const trendMacroAlignment = computeTrendMacroAlignment(brief.marketRegime.axes);
  const semiLeadership = computeSemiLeadershipCheck(history, brief.session);
  const burdenAxes = brief.marketRegime.axes
    .filter((a) => a.state === 'burden')
    .map((a) => AXIS_NAME_KO[a.axis] ?? a.axis);
  const neutralAxes = brief.marketRegime.axes
    .filter((a) => a.state === 'neutral')
    .map((a) => AXIS_NAME_KO[a.axis] ?? a.axis);
  const totalEvaluatedAxes =
    brief.marketRegime.counts.favorable +
    brief.marketRegime.counts.neutral +
    brief.marketRegime.counts.burden;
  const bottleneckLine =
    totalEvaluatedAxes > 0
      ? burdenAxes.length > 0
        ? `${totalEvaluatedAxes}개 근거 중 ${brief.marketRegime.counts.favorable}개 양호 · 핵심 부담은 ${burdenAxes.join('·')}`
        : neutralAxes.length > 0
          ? `${totalEvaluatedAxes}개 근거 중 ${brief.marketRegime.counts.favorable}개 양호 · ${neutralAxes.join('·')} 중립`
          : `${totalEvaluatedAxes}개 근거 모두 양호`
      : null;

  return (
    <div className="flex flex-col gap-4">
      {/* Overall Verdict Header + 6-Axis Quick Visual Strip */}
      <section
        className="aio-card aio-verdict relative overflow-hidden p-5"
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
              {spx50Streak ? (
                <StatusBadge tone={spx50Streak.above50 ? 'good' : 'warn'} className="px-2 py-0.5 text-[11px]">
                  S&P 500 50일선 {spx50Streak.above50 ? '상회' : '하회'} · {spx50Streak.days}거래일째
                </StatusBadge>
              ) : null}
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
          <h2 className="m-0 text-[21px] font-semibold leading-snug">미국 시장은 {brief.marketRegime.verdict} {brief.marketRegime.verdict === '중립' ? '상태입니다' : '국면입니다'}</h2>
          {bottleneckLine ? (
            <div className="inline-flex w-fit items-center rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/80 px-2.5 py-1 text-[12.5px] font-semibold text-[var(--text-primary)]">
              {bottleneckLine}
            </div>
          ) : null}
          <p className="m-0 max-w-[74ch] text-[15px] leading-relaxed text-[var(--text-secondary)]">
            {summary.draft
              ? summary.draft.regimeNarrative
              : `양호 ${brief.marketRegime.counts.favorable}축 · 중립 ${brief.marketRegime.counts.neutral}축 · 부담 ${brief.marketRegime.counts.burden}축 · 확인 불가 ${brief.marketRegime.counts.unknown}축으로 구성된 판정입니다.`}
          </p>

          <div className="text-xs text-[var(--text-muted)]">{summary.label}</div>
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

      {/* Trend (Price Path) x Macro (Causal Drivers) Alignment & Semi-Index Leadership Divergence */}
      <section className="grid grid-cols-1 items-start gap-4 xl:grid-cols-2" aria-label="추세·매크로 정합성과 주도력 괴리 점검">
        <div className="aio-card flex flex-col gap-3 p-4 sm:p-5">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">추세(가격) × 매크로(원인) 정합성</h3>
              <StatusBadge tone={trendMacroAlignment.tone}>{trendMacroAlignment.badge}</StatusBadge>
            </div>
            <div className="text-[14px] font-semibold text-[var(--text-primary)]">
              {trendMacroAlignment.headline}
            </div>
            <p className="m-0 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">
              {trendMacroAlignment.explanation}
            </p>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {[trendMacroAlignment.priceGroup, trendMacroAlignment.macroGroup].map((grp) => (
              <div
                key={grp.label}
                className="flex items-center justify-between gap-2 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/75 px-3 py-2 text-[12px]"
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold text-[var(--text-primary)]">{grp.label}</div>
                  <div className="tabular text-[11px] text-[var(--text-secondary)]">{grp.summaryText}</div>
                </div>
                <StatusBadge tone={grp.tone} className="shrink-0 px-1.5 py-0 text-[10.5px]">
                  {grp.tone === 'good' ? '양호' : grp.tone === 'bad' ? '부담' : grp.tone === 'warn' ? '경계' : '보류'}
                </StatusBadge>
              </div>
            ))}
          </div>
        </div>

        {semiLeadership ? (
          <div className="aio-card flex flex-col justify-between gap-3 p-4 sm:p-5">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">주도주-지수 괴리 (반도체 vs 나스닥)</h3>
                <StatusBadge
                  tone={
                    semiLeadership.state === 'semi_lagging_divergence'
                      ? 'warn'
                      : semiLeadership.state === 'semi_leading' || semiLeadership.state === 'broad_aligned'
                        ? 'good'
                        : semiLeadership.state === 'broad_weak'
                          ? 'bad'
                          : 'muted'
                  }
                >
                  {semiLeadership.state === 'semi_lagging_divergence'
                    ? '괴리 주의'
                    : semiLeadership.state === 'semi_leading'
                      ? '반도체 선행'
                      : semiLeadership.state === 'broad_aligned'
                        ? '동반 상회'
                        : semiLeadership.state === 'broad_weak'
                          ? '동반 약세'
                          : '혼조'}
                </StatusBadge>
              </div>
              <div className="text-[14px] font-semibold text-[var(--text-primary)]">{semiLeadership.headline}</div>
              <p className="m-0 text-[12.5px] leading-relaxed text-[var(--text-secondary)]">{semiLeadership.detail}</p>
            </div>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2 text-[11.5px] tabular">
                <span className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-2 py-1 text-[var(--text-secondary)]">
                  SOX-NDX 5일 격차{' '}
                  <strong className="text-[var(--text-primary)]">
                    {semiLeadership.spread5dPp !== null
                      ? `${semiLeadership.spread5dPp > 0 ? '+' : ''}${semiLeadership.spread5dPp.toFixed(1)}%p`
                      : '—'}
                  </strong>
                </span>
                <span className="rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-2 py-1 text-[var(--text-secondary)]">
                  20일 격차{' '}
                  <strong className="text-[var(--text-primary)]">
                    {semiLeadership.spread20dPp !== null
                      ? `${semiLeadership.spread20dPp > 0 ? '+' : ''}${semiLeadership.spread20dPp.toFixed(1)}%p`
                      : '—'}
                  </strong>
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-5">
                {semiLeadership.indices.map((idx) => (
                  <div
                    key={idx.id}
                    className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 px-2 py-1.5 text-[11px] tabular"
                  >
                    <div className="truncate font-semibold text-[var(--text-primary)]">{idx.label.split(' ')[0]}</div>
                    <div className="mt-0.5 flex items-center justify-between text-[var(--text-secondary)]">
                      <span>20일</span>
                      <SignedPctText value={idx.vs20} decimals={1} className="text-[11px]" />
                    </div>
                    <div className="flex items-center justify-between text-[var(--text-secondary)]">
                      <span>50일</span>
                      <SignedPctText value={idx.vs50} decimals={1} className="text-[11px]" />
                    </div>
                  </div>
                ))}
              </div>

              <details className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 px-3 py-2 text-[12px]">
                <summary className="cursor-pointer font-semibold text-[var(--text-primary)]">
                  참고: 3대 조정·반등 유형별 선도 업종 회복 순서
                </summary>
                <div className="mt-2 grid grid-cols-1 gap-2 text-[11.5px]">
                  {DRAWDOWN_ARCHETYPES.map((item) => (
                    <div key={item.id} className="rounded-[var(--radius-control)] bg-[var(--bg-surface)] p-2.5">
                      <div className="font-bold text-[var(--text-primary)]">{item.title}</div>
                      <div className="mt-0.5 text-[var(--text-secondary)]">{item.trigger}</div>
                      <div className="mt-1 text-[var(--text-primary)]">선도 흐름: {item.earlyLeaders}</div>
                      <div className="mt-0.5 text-[var(--text-muted)]">확인 기준: {item.checkPoint}</div>
                    </div>
                  ))}
                </div>
              </details>
            </div>
          </div>
        ) : null}
      </section>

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
              onClick={onOpenBreadth}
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
          {brief.rallyTracking ? (
            <p className="m-0 text-[11px] leading-relaxed text-[var(--text-muted)]">
              FTD 이후에는 휴장·반일장 저거래량 왜곡을 제외한 정규 거래량 회복과 주도주 50일선 방어 여부를 함께 확인합니다.
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
