import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays, Clock, ExternalLink, ListFilter } from 'lucide-react';
import type { CalendarEvent, IsoDay } from '@aio/contracts';
import { kstWallClock } from '@aio/domain';
import { computeDDay, formatShortDate, isRealStockSymbol } from '@/lib/format';
import { StatusBadge } from './StatusBadge';

interface WeeklyCalendarBoardProps {
  readonly events: readonly CalendarEvent[];
  readonly referenceSession: IsoDay;
  readonly nowMs?: number;
}

const WEEKDAY_KO = ['일', '월', '화', '수', '목', '금', '토'] as const;

const KIND_META: Readonly<
  Record<
    string,
    {
      readonly label: string;
      readonly tone: 'good' | 'warn' | 'bad' | 'accent' | 'muted';
      readonly priority: number;
    }
  >
> = {
  central_bank: { label: '중앙은행', tone: 'accent', priority: 0 },
  macro: { label: '거시 지표', tone: 'accent', priority: 1 },
  holiday: { label: '휴장·단축', tone: 'bad', priority: 2 },
  auction: { label: '국채경매', tone: 'muted', priority: 3 },
  corporate: { label: '기업 이벤트', tone: 'muted', priority: 4 },
  conference: { label: '컨퍼런스', tone: 'good', priority: 4 },
  filing: { label: '공시', tone: 'muted', priority: 5 },
  earnings: { label: '실적', tone: 'warn', priority: 6 },
  other: { label: '일정', tone: 'muted', priority: 7 },
};

function addDays(iso: string, delta: number): IsoDay {
  const dt = new Date(`${iso}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + delta);
  return dt.toISOString().slice(0, 10) as IsoDay;
}

function weekdayOf(iso: string): number {
  return new Date(`${iso}T12:00:00Z`).getUTCDay();
}

function mondayOfWeek(iso: string): IsoDay {
  const dow = weekdayOf(iso); // 0 Sun .. 6 Sat
  const diffToMonday = dow === 0 ? -6 : 1 - dow;
  return addDays(iso, diffToMonday);
}

function isCoreEvent(ev: CalendarEvent): boolean {
  if (ev.kind === 'central_bank' || ev.kind === 'macro' || ev.kind === 'holiday' || ev.kind === 'auction') {
    return true;
  }
  return ev.importance === 'high';
}

function sortEvents(list: readonly CalendarEvent[]): CalendarEvent[] {
  const imp = (v: CalendarEvent['importance']) => (v === 'high' ? 0 : v === 'medium' ? 1 : 2);
  return list.slice().sort((a, b) => {
    const d = a.date.localeCompare(b.date);
    if (d !== 0) return d;
    const ka = KIND_META[a.kind]?.priority ?? 7;
    const kb = KIND_META[b.kind]?.priority ?? 7;
    if (ka !== kb) return ka - kb;
    return imp(a.importance) - imp(b.importance) || a.title.localeCompare(b.title);
  });
}

function formatDayBadge(targetIso: string, todayKst: IsoDay): { text: string; tone: 'accent' | 'warn' | 'muted' } {
  const dday = computeDDay(targetIso, todayKst);
  if (dday === 'D-Day') return { text: '오늘', tone: 'accent' };
  if (dday === 'D-1') return { text: '내일 · D-1', tone: 'warn' };
  if (dday.startsWith('D+')) return { text: '종료', tone: 'muted' };
  return { text: dday, tone: 'muted' };
}

export function WeeklyCalendarBoard({ events, referenceSession, nowMs }: WeeklyCalendarBoardProps) {
  const [viewMode, setViewMode] = useState<'week' | '30d'>('week');
  const [showMinorEarnings, setShowMinorEarnings] = useState(false);

  const todayKst = useMemo<IsoDay>(() => {
    const kst = kstWallClock(nowMs ?? Date.now()).date;
    // Keep referenceSession floor if system clock ever trails a snapshot date.
    return kst >= referenceSession ? kst : referenceSession;
  }, [nowMs, referenceSession]);

  const weekStart = useMemo(() => mondayOfWeek(todayKst), [todayKst]);
  const weekDays = useMemo(() => {
    const all7 = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
    const weekdays = all7.slice(0, 5);
    const sat = all7[5]!;
    const sun = all7[6]!;
    const hasSat = events.some((e) => e.date === sat && (showMinorEarnings || isCoreEvent(e)));
    const hasSun = events.some((e) => e.date === sun && (showMinorEarnings || isCoreEvent(e)));
    return [...weekdays, ...(hasSat ? [sat] : []), ...(hasSun ? [sun] : [])];
  }, [events, showMinorEarnings, weekStart]);

  const weekEnd = addDays(weekStart, 6);

  const weekEventsAll = useMemo(
    () => sortEvents(events.filter((e) => e.date >= weekStart && e.date <= weekEnd)),
    [events, weekEnd, weekStart],
  );

  const minorCountThisWeek = useMemo(
    () => weekEventsAll.filter((e) => !isCoreEvent(e)).length,
    [weekEventsAll],
  );

  // Headline upcoming highlights (today or later within next 10 days: macro, central bank, holiday)
  const keyHighlights = useMemo(() => {
    const cutoff10 = addDays(todayKst, 10);
    return sortEvents(
      events.filter(
        (e) =>
          e.date >= todayKst &&
          e.date <= cutoff10 &&
          (e.kind === 'central_bank' || e.kind === 'macro' || e.kind === 'holiday'),
      ),
    ).slice(0, 4);
  }, [events, todayKst]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const d of weekDays) map.set(d, []);
    for (const ev of weekEventsAll) {
      if (!showMinorEarnings && !isCoreEvent(ev)) continue;
      const bucket = map.get(ev.date);
      if (bucket) bucket.push(ev);
    }
    return map;
  }, [showMinorEarnings, weekDays, weekEventsAll]);

  const upcoming30d = useMemo(() => {
    const cutoff30 = addDays(todayKst, 30);
    return sortEvents(
      events.filter((e) => e.date >= todayKst && e.date <= cutoff30 && (showMinorEarnings || isCoreEvent(e))),
    );
  }, [events, showMinorEarnings, todayKst]);

  const weekRangeLabel = `${formatShortDate(weekStart)}(월) – ${formatShortDate(addDays(weekStart, 4))}(금)`;

  return (
    <section className="aio-card p-4 sm:p-5" aria-label="주간 시장 캘린더 및 주요 일정">
      {/* Header Bar */}
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <h3 className="m-0 text-[15px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
              주간 시장 캘린더 · 핵심 일정
            </h3>
          </div>
          <span className="tabular rounded-[var(--radius-tag)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--text-secondary)]">
            {weekRangeLabel}
          </span>
          <span className="tabular text-[11.5px] text-[var(--text-muted)]">
            기준 {formatShortDate(todayKst)}({WEEKDAY_KO[weekdayOf(todayKst)]}) KST
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {minorCountThisWeek > 0 ? (
            <button
              type="button"
              onClick={() => setShowMinorEarnings((v) => !v)}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-[var(--radius-control)] border px-2.5 py-1 text-[11.5px] font-medium ${
                showMinorEarnings
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:border-[var(--border-strong)]'
              }`}
            >
              <ListFilter className="h-3 w-3" aria-hidden="true" />
              {showMinorEarnings ? '소형 실적 숨기기' : `소형 실적 포함 (+${minorCountThisWeek})`}
            </button>
          ) : null}

          <div className="inline-flex overflow-hidden rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-0.5 text-[11.5px]">
            {(
              [
                ['week', '주간 캘린더'],
                ['30d', '향후 30일'],
              ] as const
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                className={`cursor-pointer rounded-[6px] border-0 px-2.5 py-1 font-semibold ${
                  viewMode === mode
                    ? 'bg-[var(--bg-surface)] text-[var(--accent)] shadow-xs'
                    : 'bg-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Pinned Key Highlights Ribbon (shown above the Mon-Fri grid; omitted in 30d agenda to prevent row duplication) */}
      {viewMode === 'week' && keyHighlights.length > 0 ? (
        <div className="mb-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
          {keyHighlights.map((ev) => {
            const badge = formatDayBadge(ev.date, todayKst);
            const km = KIND_META[ev.kind] ?? KIND_META.other!;
            const isHoliday = ev.kind === 'holiday';
            return (
              <div
                key={`hl-${ev.id}`}
                className={`flex flex-col justify-between gap-1.5 rounded-[var(--radius-control)] border px-3 py-2.5 ${
                  isHoliday
                    ? 'border-[var(--status-bad-border)]/70 bg-[var(--bg-subtle)]/55'
                    : 'border-[var(--border-strong)]/70 bg-[var(--bg-subtle)]/55'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="tabular font-mono text-[11.5px] font-bold text-[var(--text-primary)]">
                      {formatShortDate(ev.date)}({WEEKDAY_KO[weekdayOf(ev.date)]})
                    </span>
                    <StatusBadge tone={badge.tone} className="px-1.5 py-0 text-[10px]">
                      {badge.text}
                    </StatusBadge>
                  </div>
                  <StatusBadge tone={km.tone} className="px-1.5 py-0 text-[10px]">
                    {km.label} · {ev.market}
                  </StatusBadge>
                </div>
                <div className="truncate text-[13px] font-semibold text-[var(--text-primary)]" title={ev.title}>
                  {ev.title}
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-[var(--text-secondary)] tabular">
                  {ev.timeKst ? (
                    <span className="inline-flex items-center gap-1 font-semibold text-[var(--text-primary)]">
                      <Clock className="h-3 w-3 text-[var(--text-muted)]" aria-hidden="true" />
                      {ev.timeKst}
                    </span>
                  ) : null}
                  {ev.previous ? <span>이전 {ev.previous}</span> : null}
                  {!ev.previous && ev.detail ? (
                    <span className="truncate text-[var(--text-muted)]">{ev.detail}</span>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {/* View Mode 1: Mon-Fri Institutional Weekly Calendar Grid */}
      {viewMode === 'week' ? (
        <div
          className={`grid grid-cols-1 gap-2.5 ${
            weekDays.length <= 5 ? 'lg:grid-cols-5' : weekDays.length === 6 ? 'lg:grid-cols-6' : 'lg:grid-cols-7'
          }`}
        >
          {weekDays.map((dayIso) => {
            const dow = weekdayOf(dayIso);
            const isToday = dayIso === todayKst;
            const isPast = dayIso < todayKst;
            const dayItems = eventsByDay.get(dayIso) ?? [];
            const hasHoliday = dayItems.some((e) => e.kind === 'holiday');
            const badge = formatDayBadge(dayIso, todayKst);

            return (
              <div
                key={dayIso}
                className={`flex min-h-[146px] flex-col rounded-[var(--radius-control)] border p-3 transition-colors ${
                  isToday
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)]/35 ring-1 ring-[var(--accent)]/20'
                    : hasHoliday
                      ? 'border-[var(--status-bad-border)]/75 bg-[var(--bg-surface)]'
                      : isPast
                        ? 'border-[var(--border-subtle)] bg-[var(--bg-subtle)]/40 opacity-80'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)]'
                }`}
              >
                <div className="mb-2 flex items-center justify-between gap-1 border-b border-[var(--border-subtle)] pb-1.5">
                  <div className="flex items-baseline gap-1.5">
                    <span
                      className={`tabular font-mono text-[13px] font-bold ${
                        isToday ? 'text-[var(--accent)]' : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {formatShortDate(dayIso)}
                    </span>
                    <span className="text-[11.5px] font-medium text-[var(--text-muted)]">
                      ({WEEKDAY_KO[dow]})
                    </span>
                  </div>
                  <span
                    className={`tabular rounded-[4px] px-1.5 py-0.5 font-mono text-[10px] font-semibold leading-none ${
                      isToday
                        ? 'bg-[var(--accent)] text-[var(--accent-ink)]'
                        : badge.tone === 'warn'
                          ? 'bg-[var(--status-warn-bg)] text-[var(--status-warn)]'
                          : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                    }`}
                  >
                    {badge.text}
                  </span>
                </div>

                {dayItems.length === 0 ? (
                  <div className="flex flex-1 items-center justify-center py-4 text-[11.5px] text-[var(--text-muted)]">
                    예정된 핵심 일정 없음
                  </div>
                ) : (
                  <ul className="m-0 flex flex-1 list-none flex-col gap-2 p-0">
                    {dayItems.slice(0, showMinorEarnings ? 8 : 5).map((ev) => {
                      const km = KIND_META[ev.kind] ?? KIND_META.other!;
                      return (
                        <li
                          key={ev.id}
                          className="rounded-[6px] border border-[var(--border-subtle)]/80 bg-[var(--bg-surface)] px-2 py-1.5"
                        >
                          <div className="flex items-center justify-between gap-1">
                            <StatusBadge tone={km.tone} className="px-1.5 py-0 text-[9.5px]">
                              {km.label}
                            </StatusBadge>
                            <span className="font-mono text-[10px] font-semibold text-[var(--text-muted)]">
                              {ev.market}
                            </span>
                          </div>
                          <div className="mt-1 text-[12px] font-semibold leading-snug text-[var(--text-primary)]">
                            {ev.symbol && isRealStockSymbol(ev.symbol) ? (
                              <Link
                                to={`/stock/${encodeURIComponent(ev.symbol)}`}
                                className="text-[var(--text-primary)] no-underline hover:text-[var(--accent)] hover:underline"
                              >
                                {ev.title}
                              </Link>
                            ) : (
                              ev.title
                            )}
                          </div>
                          {(ev.timeKst || ev.previous || ev.consensus) ? (
                            <div className="tabular mt-0.5 flex flex-wrap gap-x-1.5 text-[10.5px] text-[var(--text-secondary)]">
                              {ev.timeKst ? <span className="font-medium">{ev.timeKst}</span> : null}
                              {ev.previous ? <span className="text-[var(--text-muted)]">이전 {ev.previous}</span> : null}
                              {ev.consensus ? <span className="text-[var(--text-muted)]">예상 {ev.consensus}</span> : null}
                            </div>
                          ) : null}
                        </li>
                      );
                    })}
                    {dayItems.length > (showMinorEarnings ? 8 : 5) ? (
                      <li className="text-center text-[10.5px] font-medium text-[var(--text-muted)]">
                        +{dayItems.length - (showMinorEarnings ? 8 : 5)}건 더 있음
                      </li>
                    ) : null}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* View Mode 2: 30-Day Chronological Agenda */
        <div className="aio-scroll max-h-[340px] overflow-y-auto pr-1">
          {upcoming30d.length === 0 ? (
            <p className="m-0 rounded-[var(--radius-control)] bg-[var(--bg-subtle)] px-4 py-6 text-center text-[12.5px] text-[var(--text-secondary)]">
              향후 30일 내 예정된 공식 일정이 없습니다.
            </p>
          ) : (
            <ul className="m-0 flex list-none flex-col divide-y divide-[var(--border-subtle)] p-0">
              {upcoming30d.map((ev) => {
                const km = KIND_META[ev.kind] ?? KIND_META.other!;
                const badge = formatDayBadge(ev.date, todayKst);
                return (
                  <li key={ev.id} className="flex flex-col gap-1 py-2.5 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="tabular w-[64px] shrink-0 font-mono text-[12px] font-bold text-[var(--text-primary)]">
                        {formatShortDate(ev.date)}({WEEKDAY_KO[weekdayOf(ev.date)]})
                      </span>
                      <StatusBadge tone={badge.tone} className="w-[62px] justify-center px-1.5 py-0 text-[10px]">
                        {badge.text}
                      </StatusBadge>
                      <StatusBadge tone={km.tone} className="shrink-0 px-1.5 py-0 text-[10px]">
                        {km.label}
                      </StatusBadge>
                      {ev.symbol && isRealStockSymbol(ev.symbol) ? (
                        <Link
                          to={`/stock/${encodeURIComponent(ev.symbol)}`}
                          className="truncate text-[13px] font-semibold text-[var(--text-primary)] no-underline hover:text-[var(--accent)] hover:underline"
                        >
                          {ev.title}
                        </Link>
                      ) : (
                        <span className="truncate text-[13px] font-semibold text-[var(--text-primary)]">
                          {ev.title}
                        </span>
                      )}
                      <span className="font-mono text-[10.5px] font-medium text-[var(--text-muted)]">{ev.market}</span>
                    </div>

                    <div className="tabular flex flex-wrap items-center gap-x-2.5 gap-y-0.5 pl-[64px] text-[11.5px] text-[var(--text-secondary)] sm:pl-0">
                      {ev.timeKst ? <span className="font-semibold text-[var(--text-primary)]">{ev.timeKst}</span> : null}
                      {ev.previous ? <span>이전 {ev.previous}</span> : null}
                      {ev.consensus ? <span>예상 {ev.consensus}</span> : null}
                      {ev.detail ? <span className="max-w-[300px] truncate text-[var(--text-muted)]">{ev.detail}</span> : null}
                      {ev.url ? (
                        <a
                          href={ev.url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-0.5 text-[var(--accent)] no-underline hover:underline"
                        >
                          공시
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : null}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
