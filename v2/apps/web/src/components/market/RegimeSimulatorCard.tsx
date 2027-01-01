import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, RotateCcw, SlidersHorizontal, Sparkles } from 'lucide-react';
import type { ColumnarHistory, DailyBrief } from '@aio/contracts';
import {
  computeMinimalFlipPaths,
  extractRegimeBaselineFromHistory,
  REGIME_STRESS_PRESETS,
  simulateRegimeWhatIf,
  type RegimeWhatIfOverrides,
} from '@aio/domain';
import { axisStateToTone, StatusBadge, verdictToTone } from '@/components/StatusBadge';
import { AXIS_NAME_KO } from '@/lib/format';

interface RegimeSimulatorCardProps {
  readonly brief: DailyBrief;
  readonly history: ColumnarHistory | null;
  readonly onClose?: () => void;
}

export function RegimeSimulatorCard({ brief, history, onClose }: RegimeSimulatorCardProps) {
  const [overrides, setOverrides] = useState<RegimeWhatIfOverrides>({});
  const [activePresetId, setActivePresetId] = useState<string>('baseline');

  useEffect(() => {
    setOverrides({});
    setActivePresetId('baseline');
  }, [brief.session]);

  const baseline = useMemo(
    () => (history ? extractRegimeBaselineFromHistory(history, brief.session, brief.marketRegime) : null),
    [brief.marketRegime, brief.session, history],
  );

  const bounds = useMemo(
    () => (baseline ? { us10yMin252: baseline.us10yMin252, us10yMax252: baseline.us10yMax252 } : undefined),
    [baseline],
  );

  const flipPaths = useMemo(
    () => (baseline ? computeMinimalFlipPaths(baseline.inputs, bounds) : null),
    [baseline, bounds],
  );

  const sim = useMemo(
    () => (baseline ? simulateRegimeWhatIf(baseline.inputs, overrides, bounds) : null),
    [baseline, bounds, overrides],
  );

  if (!baseline || !sim || !flipPaths) {
    return (
      <div
        id="regime-simulator-panel"
        className="mt-3 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/60 p-4 text-[12.5px] text-[var(--text-secondary)]"
      >
        시뮬레이션에 필요한 과거 시계열 자료를 불러오는 중입니다.
      </div>
    );
  }

  const baseIn = baseline.inputs;
  const hasSpx = baseIn.trend.spxClose !== null;
  const hasBreadth = baseIn.breadth.pctAbove50 !== null;
  const hasVix = baseIn.volatility.vix !== null;
  const hasHy = baseIn.credit.hyOasBp !== null;
  const hasRate = baseIn.rates.us10yDelta20dBp !== null;
  const hasSox = typeof baseIn.leadership.soxFrom52wHighPct === 'number';

  const spxShock = overrides.spxShockPct ?? 0;
  const breadthVal = overrides.breadth50Pct ?? (hasBreadth ? Math.round(baseIn.breadth.pctAbove50! * 10) / 10 : 50);
  const vixVal = overrides.vixLevel ?? (hasVix ? Math.round(baseIn.volatility.vix! * 10) / 10 : 18);
  const hyVal = overrides.hyOasBp ?? (hasHy ? Math.round(baseIn.credit.hyOasBp!) : 350);
  const rateD20Val = overrides.us10yDelta20dBp ?? (hasRate ? Math.round(baseIn.rates.us10yDelta20dBp!) : 0);
  const soxDdVal =
    overrides.soxFrom52wHighPct ?? (hasSox ? Math.round(baseIn.leadership.soxFrom52wHighPct! * 10) / 10 : -10);

  const isModified = Object.keys(overrides).length > 0;

  const updateOverride = <K extends keyof RegimeWhatIfOverrides>(key: K, val: number) => {
    setActivePresetId('custom');
    setOverrides((prev) => ({ ...prev, [key]: val }));
  };

  const resetAll = () => {
    setActivePresetId('baseline');
    setOverrides({});
  };

  const simAxisMap = new Map(sim.simulated.axes.map((a) => [a.axis, a]));
  const baseAxisMap = new Map(sim.baseline.axes.map((a) => [a.axis, a]));

  const sliderCards: Array<{
    readonly axis: 'trend' | 'breadth' | 'volatility' | 'credit' | 'rates' | 'leadership';
    readonly title: string;
    readonly valueText: string;
    readonly baselineText: string;
    readonly min: number;
    readonly max: number;
    readonly step: number;
    readonly value: number;
    readonly disabled: boolean;
    readonly onChange: (v: number) => void;
  }> = [
    {
      axis: 'trend',
      title: 'S&P 500 추가 등락',
      valueText: hasSpx ? `${spxShock > 0 ? '+' : ''}${spxShock.toFixed(1)}%` : '—',
      baselineText: hasSpx
        ? `현재 ${Math.round(baseIn.trend.spxClose!).toLocaleString('en-US')} → 가상 ${Math.round(baseIn.trend.spxClose! * (1 + spxShock / 100)).toLocaleString('en-US')}`
        : '자료 없음',
      min: -10,
      max: 10,
      step: 0.5,
      value: spxShock,
      disabled: !hasSpx,
      onChange: (v) => updateOverride('spxShockPct', v),
    },
    {
      axis: 'breadth',
      title: '50일선 위 종목 비율',
      valueText: hasBreadth ? `${breadthVal.toFixed(0)}%` : '—',
      baselineText: hasBreadth ? `현재 ${baseIn.breadth.pctAbove50!.toFixed(1)}% (기준 40·60%)` : '자료 없음',
      min: Math.min(10, Math.floor(breadthVal)),
      max: Math.max(90, Math.ceil(breadthVal)),
      step: 1,
      value: breadthVal,
      disabled: !hasBreadth,
      onChange: (v) => updateOverride('breadth50Pct', v),
    },
    {
      axis: 'volatility',
      title: 'VIX 변동성 지수',
      valueText: hasVix ? vixVal.toFixed(1) : '—',
      baselineText: hasVix ? `현재 ${baseIn.volatility.vix!.toFixed(1)} (안정 18 · 경계 25)` : '자료 없음',
      min: Math.min(10, Math.floor(vixVal)),
      max: Math.max(45, Math.ceil(vixVal)),
      step: 0.5,
      value: vixVal,
      disabled: !hasVix,
      onChange: (v) => updateOverride('vixLevel', v),
    },
    {
      axis: 'credit',
      title: '하이일드 스프레드 (HY OAS)',
      valueText: hasHy ? `${Math.round(hyVal)}bp` : '—',
      baselineText: hasHy ? `현재 ${Math.round(baseIn.credit.hyOasBp!)}bp (기준 350·450bp)` : '자료 없음',
      min: Math.min(220, Math.floor(hyVal / 5) * 5),
      max: Math.max(650, Math.ceil(hyVal / 5) * 5),
      step: 5,
      value: hyVal,
      disabled: !hasHy,
      onChange: (v) => updateOverride('hyOasBp', v),
    },
    {
      axis: 'rates',
      title: '미 10Y 금리 20일 변화',
      valueText: hasRate ? `${rateD20Val > 0 ? '+' : ''}${Math.round(rateD20Val)}bp` : '—',
      baselineText: hasRate
        ? `현재 ${baseIn.rates.us10yDelta20dBp! > 0 ? '+' : ''}${Math.round(baseIn.rates.us10yDelta20dBp!)}bp (기준 ±25bp)`
        : '자료 없음',
      min: Math.min(-50, Math.floor(rateD20Val)),
      max: Math.max(60, Math.ceil(rateD20Val)),
      step: 1,
      value: rateD20Val,
      disabled: !hasRate,
      onChange: (v) => updateOverride('us10yDelta20dBp', v),
    },
    {
      axis: 'leadership',
      title: '반도체(SOX) 52주 고점 대비',
      valueText: hasSox ? `${soxDdVal.toFixed(0)}%` : '—',
      baselineText: hasSox ? `현재 ${baseIn.leadership.soxFrom52wHighPct!.toFixed(1)}% (회복 -20%)` : '자료 없음',
      min: Math.min(-50, Math.floor(soxDdVal)),
      max: 0,
      step: 1,
      value: soxDdVal,
      disabled: !hasSox,
      onChange: (v) => updateOverride('soxFrom52wHighPct', v),
    },
  ];

  return (
    <section
      id="regime-simulator-panel"
      aria-label="6축 시장 판정 전환 시뮬레이터"
      className="mt-3 rounded-[var(--radius-control)] border border-[var(--accent)]/40 bg-[var(--bg-surface)] p-3.5 sm:p-4"
    >
      {/* Top Outcome Banner */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[var(--border-subtle)] pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
          <h3 className="m-0 text-[14px] font-bold text-[var(--text-primary)]">
            판정 전환 시뮬레이터 (What-If)
          </h3>
          <div className="inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-0.5 text-[12px]">
            <span className="text-[var(--text-muted)]">기준</span>
            <StatusBadge tone={verdictToTone(sim.baseline.verdict)} className="px-1.5 py-0 text-[11px]">
              {sim.baseline.verdict}
            </StatusBadge>
            <ArrowRight className="h-3 w-3 text-[var(--text-muted)]" aria-hidden="true" />
            <span className="text-[var(--text-muted)]">가상</span>
            <StatusBadge tone={verdictToTone(sim.simulated.verdict)} className="px-2 py-0 text-[11px] font-bold">
              {sim.simulated.verdict}
            </StatusBadge>
          </div>
          <span className="tabular text-[11.5px] text-[var(--text-secondary)]">
            양호 {sim.simulated.counts.favorable} · 중립 {sim.simulated.counts.neutral} · 부담 {sim.simulated.counts.burden}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {isModified ? (
            <button
              type="button"
              onClick={resetAll}
              className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1 text-[11.5px] font-semibold text-[var(--text-primary)] hover:bg-[var(--bg-subtle)]"
            >
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              원래 종가로
            </button>
          ) : null}
          {onClose ? (
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-transparent px-2.5 py-1 text-[11.5px] font-medium text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
            >
              접기
            </button>
          ) : null}
        </div>
      </div>

      {/* Stress Presets + Computed Minimal Tipping Points */}
      <div className="mt-3 flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="가상 시나리오 프리셋">
          <span className="mr-1 text-[11px] font-semibold text-[var(--text-muted)]">빠른 시나리오</span>
          {REGIME_STRESS_PRESETS.map((preset) => {
            const active = activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                title={preset.hint}
                aria-pressed={active}
                onClick={() => {
                  setActivePresetId(preset.id);
                  setOverrides(preset.build(baseIn));
                }}
                className={`cursor-pointer rounded-[var(--radius-pill)] border px-2.5 py-1 text-[11.5px] font-semibold ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)]'
                }`}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        {(flipPaths.upgradePoints.length > 0 ||
          flipPaths.downgradePoints.length > 0 ||
          flipPaths.comboUpgradePaths.length > 0 ||
          flipPaths.comboDowngradePaths.length > 0) ? (
          <div className="flex flex-wrap items-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--bg-subtle)]/65 px-3 py-2 text-[11.5px]">
            <Sparkles className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" aria-hidden="true" />
            <span className="font-semibold text-[var(--text-primary)]">종합 판정 전환점(클릭 적용):</span>
            {(flipPaths.comboUpgradePaths.length > 0 ? [] : flipPaths.upgradePoints.slice(0, 2)).map((pt) => (
              <button
                key={`up-${pt.axis}`}
                type="button"
                onClick={() => {
                  setActivePresetId('custom');
                  setOverrides(pt.overrides);
                }}
                className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--status-good)]/40 bg-[var(--status-good-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--status-good)] hover:brightness-95"
              >
                ↑ {pt.description} → {pt.flipsOverallVerdict ? `종합 ${pt.targetVerdict}` : `${pt.labelKo} ${pt.targetAxisLabel}`}
              </button>
            ))}
            {flipPaths.comboUpgradePaths.slice(0, 2).map((combo) => (
              <button
                key={`combo-up-${combo.axes.join('-')}`}
                type="button"
                onClick={() => {
                  setActivePresetId('custom');
                  setOverrides(combo.overrides);
                }}
                className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--status-good)] bg-[var(--status-good-bg)] px-2 py-0.5 text-[11px] font-bold text-[var(--status-good)] hover:brightness-95"
              >
                ↑↑ 2축: {combo.description} → 종합 {combo.targetVerdict}
              </button>
            ))}
            {(flipPaths.comboDowngradePaths.length > 0 ? [] : flipPaths.downgradePoints.slice(0, 2)).map((pt) => (
              <button
                key={`dn-${pt.axis}`}
                type="button"
                onClick={() => {
                  setActivePresetId('custom');
                  setOverrides(pt.overrides);
                }}
                className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--status-bad)]/35 bg-[var(--status-bad-bg)] px-2 py-0.5 text-[11px] font-semibold text-[var(--status-bad)] hover:brightness-95"
              >
                ↓ {pt.description} → {pt.flipsOverallVerdict ? `종합 ${pt.targetVerdict}` : `${pt.labelKo} ${pt.targetAxisLabel}`}
              </button>
            ))}
            {flipPaths.comboDowngradePaths.slice(0, 2).map((combo) => (
              <button
                key={`combo-dn-${combo.axes.join('-')}`}
                type="button"
                onClick={() => {
                  setActivePresetId('custom');
                  setOverrides(combo.overrides);
                }}
                className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--status-bad)] bg-[var(--status-bad-bg)] px-2 py-0.5 text-[11px] font-bold text-[var(--status-bad)] hover:brightness-95"
              >
                ↓↓ 2축: {combo.description} → 종합 {combo.targetVerdict}
              </button>
            ))}
          </div>
        ) : null}
      </div>

      {/* Changed Axes Diff Banner */}
      {sim.changedAxes.length > 0 ? (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-[11.5px]" aria-live="polite">
          <span className="font-semibold text-[var(--text-secondary)]">변동된 축:</span>
          {sim.changedAxes.map((diff) => (
            <span
              key={diff.axis}
              className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-2 py-0.5 font-semibold text-[var(--accent)]"
            >
              {diff.labelKo} {diff.beforeLabel} → {diff.afterLabel}
            </span>
          ))}
        </div>
      ) : null}

      {/* 6 Interactive Sliders */}
      <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {sliderCards.map((card) => {
          const after = simAxisMap.get(card.axis);
          const before = baseAxisMap.get(card.axis);
          const flipped = before && after && before.state !== after.state;
          return (
            <div
              key={card.axis}
              className={`rounded-[var(--radius-control)] border p-2.5 transition-colors ${
                flipped
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]/35'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor={`sim-${card.axis}`}
                  className="text-[12px] font-bold text-[var(--text-primary)]"
                >
                  {AXIS_NAME_KO[card.axis]} · {card.title}
                </label>
                {after ? (
                  <StatusBadge tone={axisStateToTone(after.state)} className="px-1.5 py-0 text-[10px]">
                    {after.label}
                  </StatusBadge>
                ) : null}
              </div>

              <div className="mt-1.5 flex items-baseline justify-between gap-2">
                <span className={`tabular text-[15px] font-bold ${card.disabled ? 'text-[var(--text-muted)]' : 'text-[var(--accent)]'}`}>
                  {card.valueText}
                </span>
                <span className="tabular text-[11px] text-[var(--text-muted)]">{card.baselineText}</span>
              </div>

              <input
                id={`sim-${card.axis}`}
                type="range"
                min={card.min}
                max={card.max}
                step={card.step}
                value={card.value}
                disabled={card.disabled}
                aria-valuetext={card.valueText}
                onChange={(e) => card.onChange(Number(e.target.value))}
                className="mt-1.5 h-1.5 w-full cursor-pointer accent-[var(--accent)] disabled:cursor-not-allowed disabled:opacity-50"
              />
            </div>
          );
        })}
      </div>

      <p className="mt-3 mb-0 text-[11px] leading-relaxed text-[var(--text-muted)]">
        공식 6축 판정 규칙에 가상 입력을 그대로 적용한 조건 역산 도구입니다. VIX 변동 시 3개월 변동성(VIX3M)도 완화 연동되며, 미래 예측이나 매매 지시가 아닙니다.
        {!baseline.alignedWithOfficial
          ? ` (일부 외부 보조 지표 차이로 공식 판정 '${brief.marketRegime.verdict}'과 시뮬레이션 기준선 '${sim.baseline.verdict}'에 차이가 있습니다)`
          : ''}
      </p>
    </section>
  );
}
