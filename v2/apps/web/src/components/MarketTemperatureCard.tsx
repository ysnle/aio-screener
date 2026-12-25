import { useState } from 'react';
import { ChevronDown, ChevronUp, Gauge } from 'lucide-react';
import type { MarketTemperatureBoard, MarketTempMarket } from '@aio/contracts';
import { SignedPctText, StatusBadge } from './StatusBadge';

interface MarketTemperatureCardProps {
  readonly board: MarketTemperatureBoard;
  readonly compact?: boolean;
}

function stateTone(m: MarketTempMarket): 'good' | 'warn' | 'bad' | 'accent' | 'muted' {
  if (m.state === 'cold' || m.coldSignals >= 3) return 'accent';
  if (m.state === 'hot' || m.hotSignals >= 3) return 'bad';
  if (m.tempScore >= 65) return 'warn';
  if (m.tempScore <= 35) return 'accent';
  return 'muted';
}

function stateNameShort(state: 'cold' | 'hot' | 'none'): string {
  if (state === 'cold') return '냉각';
  if (state === 'hot') return '과열';
  return '중립';
}

function TempArcSvg({ score, state }: { readonly score: number; readonly state: 'cold' | 'hot' | 'none' }) {
  const clamped = Math.max(0, Math.min(100, score));
  // Semicircle from 180deg (left, cold) to 0deg (right, hot)
  const r = 46;
  const cx = 60;
  const cy = 58;
  const rad = Math.PI * (1 - clamped / 100);
  const nx = cx + (r - 6) * Math.cos(rad);
  const ny = cy - (r - 6) * Math.sin(rad);

  const arcPath = (startPct: number, endPct: number) => {
    const a1 = Math.PI * (1 - startPct / 100);
    const a2 = Math.PI * (1 - endPct / 100);
    const x1 = cx + r * Math.cos(a1);
    const y1 = cy - r * Math.sin(a1);
    const x2 = cx + r * Math.cos(a2);
    const y2 = cy - r * Math.sin(a2);
    return `M ${x1.toFixed(1)} ${y1.toFixed(1)} A ${r} ${r} 0 0 1 ${x2.toFixed(1)} ${y2.toFixed(1)}`;
  };

  const accentColor =
    state === 'cold' || clamped <= 35
      ? 'var(--temp-cold)'
      : state === 'hot' || clamped >= 70
        ? 'var(--temp-hot)'
        : 'var(--accent)';

  return (
    <svg
      viewBox="0 0 120 72"
      className="h-[74px] w-[124px] shrink-0"
      role="img"
      aria-label={`시장 온도 ${clamped.toFixed(1)}도`}
    >
      {/* 3 clean zones: Cool (0-33), Balanced (33-67), Warm/Hot (67-100) */}
      <path d={arcPath(0, 32)} fill="none" stroke="#3b82f6" strokeOpacity="0.32" strokeWidth="9" strokeLinecap="round" />
      <path d={arcPath(35, 65)} fill="none" stroke="#94a3b8" strokeOpacity="0.32" strokeWidth="9" strokeLinecap="round" />
      <path d={arcPath(68, 100)} fill="none" stroke="#ef4444" strokeOpacity="0.32" strokeWidth="9" strokeLinecap="round" />
      {/* Active marker */}
      <line
        x1={cx}
        y1={cy}
        x2={nx}
        y2={ny}
        stroke={accentColor}
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <circle cx={cx} cy={cy} r="4" fill={accentColor} />
      <text
        x={cx}
        y={cy - 13}
        textAnchor="middle"
        fill="var(--text-primary)"
        fontSize="16"
        fontWeight="700"
        fontFamily="var(--font-mono)"
      >
        {clamped.toFixed(0)}°
      </text>
      <text x="12" y="69" fill="var(--text-muted)" fontSize="8.5">냉각</text>
      <text x="108" y="69" textAnchor="end" fill="var(--text-muted)" fontSize="8.5">과열</text>
    </svg>
  );
}

export function MarketTemperatureCard({ board, compact = false }: MarketTemperatureCardProps) {
  const [selectedId, setSelectedId] = useState<string>(board.markets[0]?.id ?? 'spx');
  const [showMath, setShowMath] = useState<boolean>(!compact);

  const active = board.markets.find((m) => m.id === selectedId) ?? board.markets[0];
  if (!active) return null;

  const focusOutcome21 =
    active.state === 'hot' ? active.outcomes?.hot21 : active.outcomes?.cold21;
  const focusOutcome63 =
    active.state === 'hot' ? active.outcomes?.hot63 : active.outcomes?.cold63;
  const focusOutcomeLabel = active.state === 'hot' ? '과열 구간' : '냉각 구간';

  return (
    <section className="aio-card p-4 sm:p-5" aria-label="글로벌 5대 지수 시장 온도계">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Gauge className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
          <h3 className="m-0 text-[15px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
            글로벌 시장 온도
          </h3>
          <StatusBadge tone={stateTone(active)} className="px-2 py-0 text-[10.5px]">
            {active.label} · {active.tempScore.toFixed(1)}° ({active.stateLabel})
          </StatusBadge>
        </div>

        <button
          type="button"
          onClick={() => setShowMath((v) => !v)}
          aria-expanded={showMath}
          className="inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/70 px-2.5 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
        >
          {showMath ? '산출 근거·과거 통계 접기' : '5지표 산식·35년 통계 공개'}
          {showMath ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        </button>
      </div>

      {/* 5-Market Compact Selector Strip (horizontal swipe on phone, 5-col grid on tablet/desktop) */}
      <div className="aio-no-scrollbar mb-3 flex snap-x gap-2 overflow-x-auto pb-1 sm:grid sm:grid-cols-5 sm:overflow-visible sm:pb-0">
        {board.markets.map((m) => {
          const isSelected = m.id === active.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => setSelectedId(m.id)}
              aria-pressed={isSelected}
              className={`flex min-w-[132px] shrink-0 snap-start cursor-pointer flex-col items-start gap-1 rounded-[var(--radius-control)] border p-2.5 text-left transition-colors sm:min-w-0 ${
                isSelected
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]/55'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/45 hover:border-[var(--border-strong)]'
              }`}
            >
              <div className="flex w-full items-center justify-between gap-1">
                <span className="truncate text-[11.5px] font-semibold text-[var(--text-primary)]">
                  {m.label}
                </span>
                <span className="tabular font-mono text-[13px] font-bold text-[var(--text-primary)]">
                  {m.tempScore.toFixed(0)}°
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface)]">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.max(4, Math.min(100, m.tempScore))}%`,
                    backgroundColor:
                      m.state === 'cold' || m.tempScore <= 35
                        ? 'var(--temp-cold)'
                        : m.state === 'hot' || m.tempScore >= 70
                          ? 'var(--temp-hot)'
                          : 'var(--accent)',
                  }}
                />
              </div>
              <div className="flex w-full items-center justify-between text-[10.5px] text-[var(--text-muted)]">
                <span>{m.state === 'cold' ? '냉각' : m.state === 'hot' ? '과열' : '균형'}</span>
                <SignedPctText value={m.change1dPct} decimals={1} className="text-[10.5px]" />
              </div>
            </button>
          );
        })}
      </div>

      {/* Selected Market Transparent Breakdown */}
      <div className="flex flex-col gap-3 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/45 p-3 sm:flex-row sm:items-center">
        <div className="flex items-center gap-3 sm:w-[220px] sm:shrink-0">
          <TempArcSvg score={active.tempScore} state={active.state} />
          <div className="min-w-0 space-y-1">
            <div className="text-[13px] font-bold text-[var(--text-primary)]">{active.label}</div>
            <div className="text-[11.5px] text-[var(--text-secondary)]">
              {active.stateLabel}
            </div>
            <div className="flex flex-wrap gap-1 text-[10.5px] text-[var(--text-muted)]">
              {active.weekAgo ? (
                <span>1주 전 {stateNameShort(active.weekAgo.state)}</span>
              ) : null}
              {active.monthAgo ? (
                <span>· 1달 전 {stateNameShort(active.monthAgo.state)}</span>
              ) : null}
            </div>
          </div>
        </div>

        {/* 5 Transparent Component Bars */}
        <div className="grid flex-1 grid-cols-1 gap-1.5 sm:grid-cols-5">
          {active.components.map((c) => (
            <div
              key={c.id}
              className="rounded-[var(--radius-tag)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-2"
            >
              <div className="truncate text-[10.5px] text-[var(--text-secondary)]">{c.label}</div>
              <div className="tabular mt-0.5 font-mono text-[13.5px] font-bold text-[var(--text-primary)]">
                {c.score.toFixed(1)}°
              </div>
              <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.max(4, Math.min(100, c.score))}%`,
                    backgroundColor: c.score <= 25 ? 'var(--temp-cold)' : c.score >= 75 ? 'var(--temp-hot)' : 'var(--accent)',
                  }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Expanded Transparent Formula & 35-Year Non-Overlapping Outcomes vs Base Rate */}
      {showMath ? (
        <div className="mt-3 space-y-2.5 rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-canvas)]/70 p-3 text-[11.5px]">
          <div className="text-[var(--text-secondary)]">
            <strong className="text-[var(--text-primary)]">산식 공개:</strong>{' '}
            ({active.components.map((c) => `${c.label} ${c.score.toFixed(1)}°`).join(' + ')}) ÷ {active.components.length} ={' '}
            <strong className="font-mono text-[var(--text-primary)]">{active.tempScore.toFixed(1)}°</strong>
            <span className="ml-1.5 text-[var(--text-muted)]">· 기준일 {active.asOf}</span>
          </div>

          {active.outcomes && (focusOutcome21 || focusOutcome63) ? (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {focusOutcome21 && active.outcomes.base21 ? (
                <div className="rounded-[var(--radius-tag)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
                  <div className="font-semibold text-[var(--text-primary)]">
                    과거 {focusOutcomeLabel} 진입 후 21거래일 ({active.historyStart?.slice(0, 4) ?? '1991'}년~ · 비겹침 n={focusOutcome21.n})
                  </div>
                  <div className="tabular mt-1 text-[var(--text-secondary)]">
                    중앙값 <strong className="text-[var(--text-primary)]">{focusOutcome21.median !== null ? `${focusOutcome21.median > 0 ? '+' : ''}${focusOutcome21.median.toFixed(2)}%` : '—'}</strong>
                    {' · '}상승 비율 <strong className="text-[var(--text-primary)]">{focusOutcome21.hitRate !== null ? `${focusOutcome21.hitRate}%` : '—'}</strong>
                    <span className="ml-1.5 text-[var(--text-muted)]">
                      (전체 기저율 {active.outcomes.base21.hitRate ?? '—'}%, 중앙값 {active.outcomes.base21.median !== null ? `${active.outcomes.base21.median > 0 ? '+' : ''}${active.outcomes.base21.median.toFixed(2)}%` : '—'})
                    </span>
                  </div>
                </div>
              ) : null}

              {focusOutcome63 && active.outcomes.base63 ? (
                <div className="rounded-[var(--radius-tag)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2">
                  <div className="font-semibold text-[var(--text-primary)]">
                    과거 {focusOutcomeLabel} 진입 후 63거래일 (비겹침 n={focusOutcome63.n})
                  </div>
                  <div className="tabular mt-1 text-[var(--text-secondary)]">
                    중앙값 <strong className="text-[var(--text-primary)]">{focusOutcome63.median !== null ? `${focusOutcome63.median > 0 ? '+' : ''}${focusOutcome63.median.toFixed(2)}%` : '—'}</strong>
                    {' · '}상승 비율 <strong className="text-[var(--text-primary)]">{focusOutcome63.hitRate !== null ? `${focusOutcome63.hitRate}%` : '—'}</strong>
                    <span className="ml-1.5 text-[var(--text-muted)]">
                      (전체 기저율 {active.outcomes.base63.hitRate ?? '—'}%, 중앙값 {active.outcomes.base63.median !== null ? `${active.outcomes.base63.median > 0 ? '+' : ''}${active.outcomes.base63.median.toFixed(2)}%` : '—'})
                    </span>
                  </div>
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
