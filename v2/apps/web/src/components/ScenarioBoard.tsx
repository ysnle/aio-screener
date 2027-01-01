import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigationType, useSearchParams } from 'react-router-dom';
import {
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  GitBranch,
  HelpCircle,
  ShieldAlert,
  XCircle,
} from 'lucide-react';
import type { ScenarioStateSnapshot } from '@aio/contracts';
import { StatusBadge } from './StatusBadge';

interface ScenarioBoardProps {
  readonly scenarios: ScenarioStateSnapshot | undefined;
  readonly onAskAi?: () => void;
}

export function ScenarioBoard({ scenarios, onAskAi }: ScenarioBoardProps) {
  const [search] = useSearchParams();
  const board = useRef<HTMLElement>(null);
  const navigation = useNavigationType();
  // HashRouter also reports POP for the initial visit to a shared link.
  const { key } = useLocation();
  const focus = (navigation !== 'POP' || key === 'default') && search.get('focus') === 'scenarios' && Boolean(scenarios?.items.length);
  useEffect(() => {
    if (!focus) return;
    board.current?.focus({ preventScroll: true });
    board.current?.scrollIntoView({ block: 'start' });
  }, [focus]);

  const defaultOpenIds = useMemo(() => {
    if (!scenarios) return new Set<string>();
    const ids = new Set<string>();
    if (scenarios.leadId) ids.add(scenarios.leadId);
    if (scenarios.altId) ids.add(scenarios.altId);
    if (ids.size === 0 && scenarios.items[0]) ids.add(scenarios.items[0].id);
    return ids;
  }, [scenarios]);

  const [toggledIds, setToggledIds] = useState<Readonly<Record<string, boolean>>>({});
  const [activeEventIdx, setActiveEventIdx] = useState(0);
  const [showAllScenarios, setShowAllScenarios] = useState(false);

  if (!scenarios || scenarios.items.length === 0) return null;

  const isExpanded = (id: string) => (id in toggledIds ? Boolean(toggledIds[id]) : defaultOpenIds.has(id));
  const toggleOpen = (id: string) =>
    setToggledIds((prev) => ({ ...prev, [id]: !(id in prev ? prev[id] : defaultOpenIds.has(id)) }));

  const eventBranches = scenarios.eventBranches ?? [];
  const activeEvent = eventBranches[activeEventIdx] ?? eventBranches[0] ?? null;
  const visibleItems = showAllScenarios ? scenarios.items : scenarios.items.slice(0, 6);

  return (
    <section ref={board} tabIndex={-1} data-public-analysis="" className="aio-card scroll-mt-32 space-y-4 p-4 sm:p-5" aria-label="시장 시나리오와 근거">
      {/* Header & Robust Stance */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Compass className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">
              시장 시나리오와 근거
            </h3>
            {scenarios.nextEvent ? (
              <StatusBadge tone="accent" className="gap-1">
                <CalendarClock className="h-3 w-3" aria-hidden="true" />
                다음 일정　{scenarios.nextEvent.when ?? scenarios.nextEvent.date} {scenarios.nextEvent.name}
              </StatusBadge>
            ) : null}
            {scenarios.guide?.favoredActionLabel ? (
              <StatusBadge tone="warn">우세한 선택　{scenarios.guide.favoredActionLabel}</StatusBadge>
            ) : null}
          </div>
          <p className="m-0 max-w-[92ch] text-[13px] leading-relaxed text-[var(--text-secondary)]">
            {scenarios.headline}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {scenarios.pathsDown && scenarios.pathsDown.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {scenarios.pathsDown.map((p) => (
                <StatusBadge
                  key={p.id}
                  tone={p.ok === true ? 'good' : p.ok === false ? 'bad' : 'muted'}
                  className="px-2 py-0.5 text-[11px]"
                >
                  {p.label}: {p.ok === true ? '충족' : p.ok === false ? '미충족' : '대기'}
                </StatusBadge>
              ))}
            </div>
          ) : null}
          {onAskAi ? (
            <button
              type="button"
              onClick={onAskAi}
              className="cursor-pointer rounded-[var(--radius-pill)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-1 text-[11.5px] font-semibold text-[var(--accent)] hover:bg-[var(--accent-soft)]"
            >
              시나리오 AI 심화
            </button>
          ) : null}
        </div>
      </div>

      {/* Upcoming Catalyst If-Then Branching Matrix */}
      {activeEvent ? (
        <div className="rounded-[var(--radius-control)] border border-[var(--border-strong)]/70 bg-[var(--bg-subtle)]/40 p-3.5">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <GitBranch className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
              <span className="text-[13.5px] font-bold text-[var(--text-primary)]">
                다가오는 공식 이벤트별 결과 분기 (원인 → 파급 경로)
              </span>
            </div>

            {eventBranches.length > 1 ? (
              <div className="inline-flex flex-wrap gap-1">
                {eventBranches.map((ev, idx) => (
                  <button
                    key={ev.eventId}
                    type="button"
                    onClick={() => setActiveEventIdx(idx)}
                    aria-pressed={activeEvent === ev}
                    className={`cursor-pointer rounded-[var(--radius-pill)] border px-2.5 py-0.5 text-[11px] font-semibold ${
                      activeEvent === ev
                        ? 'border-[var(--accent)] bg-[var(--accent)] text-[var(--accent-ink)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]'
                    }`}
                  >
                    {ev.date.slice(5)} {ev.eventTitle.replace(/^미국\s*/, '')}
                  </button>
                ))}
              </div>
            ) : null}
          </div>

          <p className="mb-3 mt-0 text-[12px] text-[var(--text-secondary)] tabular">
            <strong className="text-[var(--text-primary)]">
              {activeEvent.date} {activeEvent.timeKst ? `(${activeEvent.timeKst})` : ''} · {activeEvent.eventTitle}
            </strong>
            {' — '}
            {activeEvent.baselineContext}
          </p>

          <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-3">
            {activeEvent.branches.map((br) => (
              <article
                key={br.id}
                className={`flex flex-col justify-between gap-2 rounded-[var(--radius-control)] border bg-[var(--bg-surface)] p-3 text-[12px] ${
                  br.tone === 'good'
                    ? 'border-[var(--status-good-border)]'
                    : br.tone === 'bad'
                      ? 'border-[var(--status-bad-border)]'
                      : 'border-[var(--status-warn-border)]'
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <strong className="text-[13px] text-[var(--text-primary)]">{br.outcomeLabel}</strong>
                    <StatusBadge tone={br.tone} className="px-1.5 py-0 text-[10px]">
                      {br.tone === 'good' ? '우호 분기' : br.tone === 'bad' ? '부담 분기' : '중립 분기'}
                    </StatusBadge>
                  </div>
                  <p className="m-0 text-[11.5px] leading-snug text-[var(--text-muted)]">{br.trigger}</p>

                  <dl className="m-0 space-y-1 border-t border-[var(--border-subtle)] pt-2 text-[11.5px] leading-snug">
                    <div>
                      <dt className="inline font-semibold text-[var(--text-secondary)]">금리·환율: </dt>
                      <dd className="m-0 inline text-[var(--text-primary)]">{br.ratesFxImpact}</dd>
                    </div>
                    <div>
                      <dt className="inline font-semibold text-[var(--text-secondary)]">미국 섹터: </dt>
                      <dd className="m-0 inline text-[var(--text-primary)]">{br.equitySectorImpact}</dd>
                    </div>
                    <div>
                      <dt className="inline font-semibold text-[var(--text-secondary)]">한국장 연동: </dt>
                      <dd className="m-0 inline text-[var(--text-primary)]">{br.krImpact}</dd>
                    </div>
                  </dl>
                </div>

                <div className="space-y-1 border-t border-[var(--border-subtle)] pt-2 text-[11px]">
                  <div className="text-[var(--text-secondary)]">
                    <strong className="text-[var(--text-primary)]">확인 지표:</strong> {br.watchMetric}
                  </div>
                  <div className="rounded bg-[var(--bg-subtle)] px-2 py-1 font-medium text-[var(--text-primary)]">
                    {br.generalStance}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      ) : null}

      {/* Scenario Cards (Lead & Alt expanded by default so reasons are visible immediately) */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {visibleItems.map((item) => {
          const isOpen = isExpanded(item.id);
          const pct = item.total > 0 ? Math.round((item.met / item.total) * 100) : 0;
          const isLead = scenarios.leadId === item.id;
          const isAlt = scenarios.altId === item.id;
          return (
            <div
              key={item.id}
              className={`rounded-[var(--radius-control)] border p-3.5 transition-colors ${
                isLead
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]/30'
                  : isAlt
                    ? 'border-[var(--status-warn-border)] bg-[var(--bg-subtle)]/65'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/45'
              }`}
            >
              <button
                type="button"
                aria-expanded={isOpen}
                onClick={() => toggleOpen(item.id)}
                className={`flex w-full items-center justify-between gap-2 border-0 bg-transparent p-0 text-left cursor-pointer`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[13.5px] font-bold text-[var(--text-primary)]">{item.title}</span>
                    {item.likelihoodWord ? (
                      <StatusBadge
                        tone={isLead ? 'accent' : isAlt ? 'warn' : item.met >= 1 ? 'muted' : 'muted'}
                        className="px-1.5 py-0 text-[10px]"
                      >
                        {item.likelihoodWord}
                      </StatusBadge>
                    ) : isLead ? (
                      <StatusBadge tone="accent" className="px-1.5 py-0 text-[10px]">중심</StatusBadge>
                    ) : null}
                  </div>
                  <div className="mt-1.5 flex items-center gap-2">
                    <div className="h-1.5 w-24 overflow-hidden rounded-full bg-[var(--bg-surface)]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${pct}%`,
                          backgroundColor:
                            pct >= 50 ? 'var(--accent)' : pct >= 25 ? 'var(--status-warn)' : 'var(--chart-axis)',
                        }}
                      />
                    </div>
                    <span className="tabular text-[11px] font-semibold text-[var(--text-secondary)]">
                      {item.fit || `조건 ${item.met}/${item.total}`}
                    </span>
                  </div>
                </div>
                {isOpen ? (
                  <ChevronUp className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                ) : (
                  <ChevronDown className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
                )}
              </button>

              {isOpen ? (
                <div className="mt-2.5 space-y-2.5 border-t border-[var(--border-subtle)] pt-2.5 text-[12px]">
                  <ul className="m-0 flex list-none flex-col gap-1 p-0">
                    {item.conditions.map((cond, i) => (
                      <li key={i} className="flex items-start gap-1.5 text-[var(--text-secondary)]">
                        {cond.met === true ? (
                          <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--status-good)]" />
                        ) : cond.met === false ? (
                          <XCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--status-bad)]" />
                        ) : (
                          <HelpCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                        )}
                        <span>{cond.label}</span>
                      </li>
                    ))}
                  </ul>

                  {item.transmission ? (
                    <div className="rounded bg-[var(--bg-surface)] px-2.5 py-2 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
                      <strong className="text-[var(--text-primary)]">파급 경로: </strong>
                      {item.transmission}
                    </div>
                  ) : null}

                  <div className="grid grid-cols-1 gap-1.5 text-[11.5px]">
                    {item.invalidation ? (
                      <div className="flex items-start gap-1.5 text-[var(--text-secondary)]">
                        <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--status-warn)]" />
                        <span>
                          <strong className="text-[var(--text-primary)]">약화·전환 조건:</strong> {item.invalidation}
                        </span>
                      </div>
                    ) : null}
                    {item.favoredApproach ? (
                      <div className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 px-2.5 py-1.5 text-[var(--text-primary)]">
                        <strong>점검 방향:</strong> {item.favoredApproach}
                      </div>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </div>
          );
        })}
      </div>

      {scenarios.items.length > 6 ? (
        <div className="flex justify-center">
          <button
            type="button"
            aria-expanded={showAllScenarios}
            onClick={() => setShowAllScenarios((v) => !v)}
            className="cursor-pointer rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-1.5 text-[12px] font-semibold text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
          >
            {showAllScenarios
              ? '상위 6개 시나리오만 보기'
              : `나머지 ${scenarios.items.length - 6}개 꼬리 시나리오 더 보기`}
          </button>
        </div>
      ) : null}
    </section>
  );
}
