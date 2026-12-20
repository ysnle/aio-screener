import { useState } from 'react';
import { CalendarClock, CheckCircle2, ChevronDown, ChevronUp, HelpCircle, XCircle } from 'lucide-react';
import type { ScenarioStateSnapshot } from '@aio/contracts';
import { StatusBadge } from './StatusBadge';

interface ScenarioBoardProps {
  readonly scenarios: ScenarioStateSnapshot | undefined;
}

export function ScenarioBoard({ scenarios }: ScenarioBoardProps) {
  const [openId, setOpenId] = useState<string | null>(null);

  if (!scenarios || scenarios.items.length === 0) return null;

  return (
    <section className="aio-card space-y-3 p-4 sm:p-5" aria-label="거시 시나리오 분기판">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="m-0 text-[16px] font-bold text-[var(--text-primary)]">거시 시나리오 분기 · 조건 점검</h3>
            {scenarios.nextEvent ? (
              <StatusBadge tone="accent" className="gap-1">
                <CalendarClock className="h-3 w-3" aria-hidden="true" />
                다음 분기점: {scenarios.nextEvent.when ?? scenarios.nextEvent.date} {scenarios.nextEvent.name}
              </StatusBadge>
            ) : null}
          </div>
          <p className="m-0 max-w-[88ch] text-[13px] leading-relaxed text-[var(--text-secondary)]">
            {scenarios.headline}
          </p>
        </div>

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
      </div>

      <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
        {scenarios.items.slice(0, 6).map((item) => {
          const isOpen = openId === item.id;
          const pct = item.total > 0 ? Math.round((item.met / item.total) * 100) : 0;
          const isLead = scenarios.leadId === item.id;
          return (
            <div
              key={item.id}
              className={`rounded-[var(--radius-control)] border p-3 transition-colors ${
                isLead
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)]/35'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/55'
              }`}
            >
              <button
                type="button"
                onClick={() => setOpenId(isOpen ? null : item.id)}
                className="flex w-full cursor-pointer items-center justify-between gap-2 border-0 bg-transparent p-0 text-left"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[13px] font-bold text-[var(--text-primary)]">{item.title}</span>
                    {isLead ? <StatusBadge tone="accent" className="px-1.5 py-0 text-[10px]">중심</StatusBadge> : null}
                  </div>
                  <div className="mt-1 flex items-center gap-2">
                    <div className="h-1.5 w-24 overflow-hidden rounded-full bg-[var(--bg-surface)]">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${pct}%`,
                          backgroundColor:
                            pct >= 75 ? 'var(--status-good)' : pct >= 40 ? 'var(--status-warn)' : 'var(--chart-axis)',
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
                <ul className="m-0 mt-2.5 flex list-none flex-col gap-1.5 border-t border-[var(--border-subtle)] pt-2.5 p-0 text-[12px]">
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
              ) : null}
            </div>
          );
        })}
      </div>
    </section>
  );
}
