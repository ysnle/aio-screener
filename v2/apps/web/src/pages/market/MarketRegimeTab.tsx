import { AlertCircle, CheckCircle2, HelpCircle, LineChart, SlidersHorizontal } from 'lucide-react';
import type { AxisAssessment, ColumnarHistory, DailyBrief } from '@aio/contracts';
import { briefSummary } from '@/data/brief-summary';
import { regimeMeasure } from '@aio/domain';
import { useState } from 'react';
import { MarketCheckpointsCard } from '@/components/MarketCheckpointsCard';
import { RegimeSimulatorCard } from '@/components/market/RegimeSimulatorCard';
import { ScenarioBoard } from '@/components/ScenarioBoard';
import { SectionReadingCard } from '@/components/SectionReadingCard';
import { TermTip, type TermKey } from '@/components/TermTip';
import { RegimeAxisHistoryChart } from '@/components/charts/RegimeAxisHistoryChart';
import { axisStateToTone, SignedPctText, StatusBadge, verdictToTone } from '@/components/StatusBadge';
import {
  AXIS_DECIDED_BY_KO,
  AXIS_NAME_KO,
  formatShortDate,
  formatUnitValue,
} from '@/lib/format';
import { computeSemiLeadershipCheck, computeSpx50Streak } from '@/lib/history';
import { computeTrendMacroAlignment, DRAWDOWN_ARCHETYPES } from './market-alignment';
import { useReboundInfo, type MacroMetrics } from './use-market-metrics';

interface MarketRegimeTabProps {
  readonly brief: DailyBrief;
  readonly history: ColumnarHistory | null;
  readonly macroMetrics: MacroMetrics;
  readonly onOpenSentiment: () => void;
  readonly onOpenBreadth: () => void;
  readonly onAskAi?: (section?: string, prompt?: string) => void;
}

export function MarketRegimeTab({
  brief,
  history,
  macroMetrics,
  onOpenBreadth,
  onOpenSentiment,
  onAskAi,
}: MarketRegimeTabProps) {
  const summary = briefSummary(brief, Date.now());
  const reboundInfo = useReboundInfo(brief.session, history, macroMetrics.breadth200?.value ?? null);
  const breadth200 = macroMetrics.breadth200?.value ?? null;
  const spx50Streak = computeSpx50Streak(history, brief.session);
  const trendMacroAlignment = computeTrendMacroAlignment(brief.marketRegime.axes);
  const semiLeadership = computeSemiLeadershipCheck(history, brief.session);
  const [expanded, setExpanded] = useState(false);
  const [simOpen, setSimOpen] = useState(false);
  const [selectedAxisKey, setSelectedAxisKey] = useState<AxisAssessment['axis'] | null>(null);
  const selectedAxis = selectedAxisKey
    ? brief.marketRegime.axes.find((a) => a.axis === selectedAxisKey) ?? null
    : null;

  return (
    <div className="flex flex-col gap-3">
      <section className="aio-card aio-verdict p-4 sm:p-5" aria-labelledby="regime-heading">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="regime-heading" className="m-0 text-[19px] font-semibold tracking-tight">
              미국 시장 종합 판정
            </h2>
            <StatusBadge tone={verdictToTone(brief.marketRegime.verdict)} className="px-2.5 py-1 font-semibold">
              {brief.marketRegime.verdict}
            </StatusBadge>
          </div>
          <span className="tabular text-xs text-[var(--text-secondary)]">
            {formatShortDate(brief.session)} 미국 종가 기준 · 각 축 클릭 시 6개월 추이
          </span>
        </div>
        <p className="mt-2 mb-3 text-[14px] leading-relaxed text-[var(--text-secondary)]">
          {trendMacroAlignment.headline}
        </p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6" aria-label="6축 판정판">
          {brief.marketRegime.axes.map((ax) => {
            const axisTip: TermKey | null =
              ax.axis === 'trend'
                ? 'vs200'
                : ax.axis === 'breadth'
                  ? 'breadth'
                  : ax.axis === 'volatility'
                    ? 'vix'
                    : ax.axis === 'credit'
                      ? 'hyOas'
                      : ax.axis === 'rates'
                        ? 'us10y'
                        : ax.axis === 'leadership'
                          ? 'sox'
                          : null;
            const prior = ax.asOf && ax.asOf !== brief.session;
            const absolute = ax.decidedBy === 'rates_stable';
            const isSelected = selectedAxisKey === ax.axis;
            return (
              <div
                key={ax.axis}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                onClick={() => setSelectedAxisKey((prev) => (prev === ax.axis ? null : ax.axis))}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedAxisKey((prev) => (prev === ax.axis ? null : ax.axis));
                  }
                }}
                className={`group min-w-0 cursor-pointer rounded-[var(--radius-control)] border p-2.5 transition-colors ${
                  isSelected
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]/55 ring-1 ring-[var(--accent)]/25'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/50 hover:border-[var(--border-strong)] hover:bg-[var(--bg-subtle)]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-1">
                  <span className="inline-flex items-center gap-1 text-[13px] font-semibold">
                    {AXIS_NAME_KO[ax.axis]}
                    <LineChart
                      className={`h-3 w-3 transition-opacity ${
                        isSelected ? 'text-[var(--accent)] opacity-100' : 'text-[var(--text-muted)] opacity-45 group-hover:opacity-100'
                      }`}
                      aria-hidden="true"
                    />
                  </span>
                  <StatusBadge tone={axisStateToTone(ax.state)}>{ax.label}</StatusBadge>
                </div>
                <div className="tabular mt-1 text-[17px] font-semibold">{formatUnitValue(ax.value, ax.unit)}</div>
                <div className="text-[12px] leading-snug text-[var(--text-secondary)]">{regimeMeasure(ax)}</div>
                {prior ? <div className="mt-1 text-[11px] text-[var(--text-muted)]">{formatShortDate(ax.asOf!)} 관측</div> : null}
                {expanded ? (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    onKeyDown={(e) => e.stopPropagation()}
                    className="mt-2 space-y-1 border-t border-[var(--border-subtle)] pt-2 text-[12px] leading-relaxed text-[var(--text-secondary)]"
                  >
                    <div>
                      {AXIS_DECIDED_BY_KO[ax.decidedBy] ?? ax.label}{' '}
                      {axisTip ? (
                        <TermTip
                          term={axisTip}
                          align={ax.axis === 'credit' || ax.axis === 'rates' || ax.axis === 'leadership' ? 'right' : 'left'}
                        />
                      ) : null}
                    </div>
                    {ax.value !== null && ax.threshold !== null ? (
                      <div className="tabular">{absolute ? '변동폭 기준 ±' : '비교 기준 '}{formatUnitValue(ax.threshold, ax.unit)}</div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
        {selectedAxis ? (
          <RegimeAxisHistoryChart
            axis={selectedAxis}
            history={history}
            through={brief.session}
            onClose={() => setSelectedAxisKey(null)}
          />
        ) : null}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[12.5px]">
          <span className="text-[var(--text-secondary)]">
            {spx50Streak ? 'S&P 500이 50일선 ' + (spx50Streak.above50 ? '이상' : '미만') + ' · ' + (spx50Streak.lowerBound ? '최소 ' : '') + spx50Streak.days + '거래일 연속' : null}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              aria-expanded={simOpen}
              aria-controls="regime-simulator-panel"
              onClick={() => setSimOpen((v) => !v)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border px-3 py-2 font-semibold transition-colors ${
                simOpen
                  ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--accent)] hover:bg-[var(--accent-soft)]'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              전환 조건 시뮬레이터 {simOpen ? '접기' : '열기'}
            </button>
            <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
              className="cursor-pointer rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 font-semibold text-[var(--accent)] hover:bg-[var(--bg-subtle)]">
              판정 기준과 근거 {expanded ? '접기' : '펼치기'}
            </button>
          </div>
        </div>
        {simOpen ? (
          <RegimeSimulatorCard brief={brief} history={history} onClose={() => setSimOpen(false)} />
        ) : null}
        {expanded ? (
          <div className="mt-3 border-t border-[var(--border-subtle)] pt-3 text-[13px] leading-relaxed text-[var(--text-secondary)]">
            <p className="m-0">{trendMacroAlignment.explanation}</p>
            <p className="mt-1 mb-0">일부 판정은 여러 조건을 함께 봅니다. 표시된 기준 하나만 넘어도 판정이 바뀌는 것은 아닙니다.</p>
            {summary.draft && summary.draft.model !== 'deterministic-facts-v1' ? (
              <p className="mt-2">{summary.draft.regimeNarrative} · {summary.label}</p>
            ) : null}
          </div>
        ) : null}
      </section>

      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px] font-medium text-[var(--accent)]">
        <button type="button" onClick={onOpenBreadth} className="cursor-pointer border-0 bg-transparent py-1.5 hover:underline">
          시장 폭 자세히<span aria-hidden="true"> →</span>
        </button>
        <button type="button" onClick={onOpenSentiment} className="cursor-pointer border-0 bg-transparent py-1.5 hover:underline">
          투자 심리 자세히<span aria-hidden="true"> →</span>
        </button>
      </div>

      {/* Verified AI Reading for Regime — interpretation right below verdict */}
      {brief.screenReadings?.signal?.status === 'verified' ? (
        <SectionReadingCard
          title="시장 흐름 해설"
          paragraphs={brief.screenReadings.signal.text.split(/\n+/).filter(Boolean)}
          onAskAi={
            onAskAi
              ? () => onAskAi('signal', '현재 6축 판정에서 중립·부담 축이 전환되기 위한 구체적인 조건을 정리해 줘')
              : undefined
          }
        />
      ) : null}

      <MarketCheckpointsCard
        checkpoints={brief.checkpoints}
        onOpenRally={() => {
          const panel = document.getElementById('market-rally');
          panel?.focus({ preventScroll: true });
          panel?.scrollIntoView({ block: 'center' });
        }}
        onAskAi={
          onAskAi
            ? () => onAskAi('checkpoints', '오늘 핵심 체크포인트(FTD·분배일·200일선·금리·달러·유가)와 반등 지속 조건을 설명해 줘')
            : undefined
        }
      />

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

      <section className={semiLeadership ? 'grid items-start gap-4 xl:grid-cols-2' : 'grid gap-4'} aria-label="반등과 주도력">
        {semiLeadership ? (
          <div className="aio-card flex flex-col justify-between gap-3 p-4 sm:p-5">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">반도체와 나스닥 100 비교</h3>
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
                    <div className="truncate font-semibold text-[var(--text-primary)]">{idx.id.toUpperCase()}</div>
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
        {/* Rebound / FTD 6-stage Tracker reconciled with authoritative rallyTracking */}
        <div id="market-rally" tabIndex={-1} className="aio-card flex flex-col gap-3 p-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="m-0 text-[15px] font-bold text-[var(--text-primary)]">반등 · 확인 상승일(FTD)</h3>
            {reboundInfo.hasHalfDayCaveat ? (
              <StatusBadge tone="warn">반일장 주의</StatusBadge>
            ) : brief.rallyTracking ? (
              <StatusBadge
                tone={
                  brief.rallyTracking.phase === 'confirmed'
                    ? brief.rallyTracking.distributionDays === null ? 'muted' : brief.rallyTracking.distributionDays >= 6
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
                    met: breadth200 !== null ? breadth200 >= 50 : null,
                    valueText:
                      breadth200 !== null
                        ? `200일선 위 ${breadth200.toFixed(1)}%`
                        : '200일선 자료 대기',
                  },
                  {
                    id: 'persist',
                    name: '안착·분배 관리',
                    met:
                      distDays !== null && breadth200 !== null
                        ? distDays <= 4 && breadth200 >= 60
                        : null,
                    valueText:
                      distDays !== null
                        ? distDays >= 6
                          ? `분배 ${distDays}일 과다 · 선별 대응`
                          : distDays <= 4 && breadth200 !== null && breadth200 >= 60
                            ? '분배 ' + distDays + '일 · 60% 이상 확산'
                            : '분배 ' + distDays + '일 · 추가 확인 필요'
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
                    <span className="tabular min-w-0 text-right text-[11.5px] text-[var(--text-secondary)]">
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
