import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  ListFilter,
  Plus,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import type { CalendarEvent, IsoDay } from '@aio/contracts';
import { kstWallClock } from '@aio/domain';
import { computeDDay, formatShortDate, isRealStockSymbol } from '@/lib/format';
import { useVaultStore } from '@/store/vault';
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

export function upcomingHighlights(events: readonly CalendarEvent[], today: IsoDay) {
  const end = addDays(today, 10);
  return sortEvents(events.filter(event =>
    event.date >= today && event.date <= end &&
    (event.kind === 'central_bank' || event.kind === 'macro' || event.kind === 'holiday')
  )).slice(0, 4);
}

function formatDayBadge(targetIso: string, todayKst: IsoDay): { text: string; tone: 'accent' | 'warn' | 'muted' } {
  const dday = computeDDay(targetIso, todayKst);
  if (dday === 'D-Day') return { text: '오늘', tone: 'accent' };
  if (dday === 'D-1') return { text: '내일 · D-1', tone: 'warn' };
  if (dday.startsWith('D+')) return { text: '종료', tone: 'muted' };
  return { text: dday, tone: 'muted' };
}

export function WeeklyCalendarBoard({ events, referenceSession, nowMs }: WeeklyCalendarBoardProps) {
  const [viewMode, setViewMode] = useState<'week' | 'month' | '30d'>('week');
  const [showMinorEarnings, setShowMinorEarnings] = useState(false);
  const [addFormOpen, setAddFormOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDate, setNewDate] = useState<string>('');
  const [newSymbol, setNewSymbol] = useState('');

  const watchlists = useVaultStore((s) => s.watchlists);
  const personalEvents = useVaultStore((s) => s.personalEvents);
  const addPersonalEvent = useVaultStore((s) => s.addPersonalEvent);
  const deletePersonalEvent = useVaultStore((s) => s.deletePersonalEvent);

  const watchedSet = useMemo(() => {
    const s = new Set<string>();
    for (const w of watchlists) {
      for (const sym of w.symbols) s.add(sym.trim().toUpperCase());
    }
    return s;
  }, [watchlists]);

  const todayKst = useMemo<IsoDay>(() => {
    const kst = kstWallClock(nowMs ?? Date.now()).date;
    // Keep referenceSession floor if system clock ever trails a snapshot date.
    return kst >= referenceSession ? kst : referenceSession;
  }, [nowMs, referenceSession]);

  const [monthCursor, setMonthCursor] = useState<{ year: number; month: number }>(() => ({
    year: Number(todayKst.slice(0, 4)),
    month: Number(todayKst.slice(5, 7)), // 1..12
  }));
  const [selectedMonthDay, setSelectedMonthDay] = useState<IsoDay>(todayKst);

  // Merge official events with user's local personal events
  const mergedEvents = useMemo<readonly CalendarEvent[]>(() => {
    const custom: CalendarEvent[] = personalEvents.map((pe) => ({
      id: `personal:${pe.id}`,
      date: pe.date,
      market: pe.symbol && /\.(KS|KQ)$/.test(pe.symbol) ? 'KR' : 'US',
      kind: 'other',
      title: pe.title,
      importance: 'high',
      symbol: pe.symbol ?? null,
      detail: pe.memo ?? '내 일정',
    }));
    return [...events, ...custom];
  }, [events, personalEvents]);

  const isPersonalEvent = (ev: CalendarEvent) => ev.id.startsWith('personal:');
  const isWatchedEvent = (ev: CalendarEvent) =>
    Boolean(ev.symbol && watchedSet.has(ev.symbol.toUpperCase()));

  const weekStart = useMemo(() => mondayOfWeek(todayKst), [todayKst]);
  const weekDays = useMemo(() => {
    const all7 = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
    const weekdays = all7.slice(0, 5);
    const sat = all7[5]!;
    const sun = all7[6]!;
    const hasSat = mergedEvents.some((e) => e.date === sat && (showMinorEarnings || isCoreEvent(e) || isWatchedEvent(e)));
    const hasSun = mergedEvents.some((e) => e.date === sun && (showMinorEarnings || isCoreEvent(e) || isWatchedEvent(e)));
    return [...weekdays, ...(hasSat ? [sat] : []), ...(hasSun ? [sun] : [])];
  }, [mergedEvents, showMinorEarnings, weekStart, watchedSet]);

  const weekEnd = addDays(weekStart, 6);

  const weekEventsAll = useMemo(
    () => sortEvents(mergedEvents.filter((e) => e.date >= weekStart && e.date <= weekEnd)),
    [mergedEvents, weekEnd, weekStart],
  );

  const minorCountThisWeek = useMemo(
    () => weekEventsAll.filter((e) => !isCoreEvent(e) && !isWatchedEvent(e)).length,
    [weekEventsAll, watchedSet],
  );

  // Headline upcoming highlights (today or later within next 10 days: macro, central bank, holiday)
  const keyHighlights = useMemo(() => upcomingHighlights(events, todayKst), [events, todayKst]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const d of weekDays) map.set(d, []);
    for (const ev of weekEventsAll) {
      if (!showMinorEarnings && !isCoreEvent(ev) && !isWatchedEvent(ev)) continue;
      const bucket = map.get(ev.date);
      if (bucket) bucket.push(ev);
    }
    return map;
  }, [showMinorEarnings, weekDays, weekEventsAll, watchedSet]);

  // Monthly 6-week Mon..Sun grid cells
  const monthGrid = useMemo(() => {
    const firstIso = `${monthCursor.year}-${String(monthCursor.month).padStart(2, '0')}-01` as IsoDay;
    const gridStart = mondayOfWeek(firstIso);
    const cells: { date: IsoDay; inMonth: boolean; items: CalendarEvent[] }[] = [];
    const byDate = new Map<string, CalendarEvent[]>();
    for (const ev of mergedEvents) {
      if (!showMinorEarnings && !isCoreEvent(ev) && !isWatchedEvent(ev)) continue;
      const arr = byDate.get(ev.date) ?? [];
      arr.push(ev);
      byDate.set(ev.date, arr);
    }
    for (let i = 0; i < 42; i += 1) {
      const d = addDays(gridStart, i);
      const inMonth = Number(d.slice(0, 4)) === monthCursor.year && Number(d.slice(5, 7)) === monthCursor.month;
      cells.push({ date: d, inMonth, items: sortEvents(byDate.get(d) ?? []) });
    }
    // Trim trailing 6th week if completely outside current month
    const lastWeekInMonth = cells.slice(35).some((c) => c.inMonth);
    return lastWeekInMonth ? cells : cells.slice(0, 35);
  }, [mergedEvents, monthCursor.month, monthCursor.year, showMinorEarnings, watchedSet]);

  const selectedMonthItems = useMemo(
    () =>
      sortEvents(
        mergedEvents.filter(
          (e) =>
            e.date === selectedMonthDay &&
            (showMinorEarnings || isCoreEvent(e) || isWatchedEvent(e)),
        ),
      ),
    [mergedEvents, selectedMonthDay, showMinorEarnings, watchedSet],
  );

  const upcoming30d = useMemo(() => {
    const cutoff30 = addDays(todayKst, 30);
    return sortEvents(
      mergedEvents.filter(
        (e) =>
          e.date >= todayKst &&
          e.date <= cutoff30 &&
          (showMinorEarnings || isCoreEvent(e) || isWatchedEvent(e)),
      ),
    );
  }, [mergedEvents, showMinorEarnings, todayKst, watchedSet]);

  const weekRangeLabel = `${formatShortDate(weekStart)}(월) – ${formatShortDate(addDays(weekStart, 4))}(금)`;

  const shiftMonth = (delta: number) => {
    setMonthCursor((prev) => {
      const dt = new Date(Date.UTC(prev.year, prev.month - 1 + delta, 1));
      return { year: dt.getUTCFullYear(), month: dt.getUTCMonth() + 1 };
    });
  };

  const handleAddPersonal = (e: React.FormEvent) => {
    e.preventDefault();
    const targetDate = (newDate || selectedMonthDay || todayKst) as IsoDay;
    if (!newTitle.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(targetDate)) return;
    addPersonalEvent({
      date: targetDate,
      title: newTitle.trim(),
      symbol: newSymbol.trim().toUpperCase() || undefined,
    });
    setNewTitle('');
    setNewSymbol('');
    setAddFormOpen(false);
    setSelectedMonthDay(targetDate);
  };

  return (
    <section className="aio-card p-4 sm:p-5" aria-label="주간 시장 캘린더 및 주요 일정">
      {/* Header Bar */}
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-[var(--accent)]" aria-hidden="true" />
            <h3 className="m-0 text-[15px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
              주요 일정
            </h3>
          </div>

          <span className="tabular text-[11.5px] text-[var(--text-muted)]">
            기준 {formatShortDate(todayKst)}({WEEKDAY_KO[weekdayOf(todayKst)]}) KST
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setNewDate((prev) => prev || selectedMonthDay || todayKst);
              setAddFormOpen((v) => !v);
            }}
            className={`inline-flex cursor-pointer items-center gap-1 rounded-[var(--radius-control)] border px-2.5 py-1 text-[11.5px] font-semibold ${
              addFormOpen
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)] hover:text-[var(--accent)]'
            }`}
          >
            <Plus className="h-3 w-3" aria-hidden="true" />
            내 일정 추가
          </button>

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
                ['week', '주간'],
                ['month', '월간'],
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

      {/* Inline Personal Event Quick-Add Form */}
      {addFormOpen ? (
        <form
          onSubmit={handleAddPersonal}
          className="mb-3.5 flex flex-wrap items-center gap-2 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-subtle)]/65 p-2.5 text-[12px]"
        >
          <input
            type="date"
            value={newDate || todayKst}
            onChange={(e) => setNewDate(e.target.value)}
            aria-label="내 일정 날짜"
            required
            className="h-8 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 font-mono text-[12px] text-[var(--text-primary)]"
          />
          <input
            type="text"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            placeholder="내 일정 제목 (예: NVDA 실적 리뷰, 리밸런싱 점검)"
            aria-label="내 일정 제목"
            required
            className="h-8 min-w-[200px] flex-1 rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 text-[12px] text-[var(--text-primary)]"
          />
          <input
            type="text"
            value={newSymbol}
            onChange={(e) => setNewSymbol(e.target.value)}
            placeholder="종목(선택, 예: NVDA)"
            aria-label="관련 종목"
            className="h-8 w-[124px] rounded-[var(--radius-control)] border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 font-mono text-[12px] text-[var(--text-primary)]"
          />
          <button
            type="submit"
            className="h-8 cursor-pointer rounded-[var(--radius-control)] border-0 bg-[var(--accent)] px-3 text-[12px] font-semibold text-[var(--accent-ink)] hover:bg-[var(--accent-hover)]"
          >
            저장
          </button>
          <button
            type="button"
            onClick={() => setAddFormOpen(false)}
            aria-label="내 일정 입력 닫기"
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[var(--text-muted)] hover:bg-[var(--bg-surface)]"
          >
            <X className="h-4 w-4" />
          </button>
        </form>
      ) : null}

      {/* Pinned Key Highlights Ribbon (shown above the Mon-Fri grid; omitted in 30d agenda to prevent row duplication) */}
      {viewMode === 'week' && keyHighlights.length > 0 ? (
        <div className="mb-3.5 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <h4 className="col-span-full m-0 text-[13px] font-semibold text-[var(--text-secondary)]">오늘부터 열흘 뒤까지 · 휴장과 경제 지표</h4>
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

      {viewMode === 'week' && <h4 className="mb-2 text-[13px] font-semibold text-[var(--text-secondary)]">이번 주　{weekRangeLabel}</h4>}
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
                            <div className="flex items-center gap-1">
                              <StatusBadge tone={isPersonalEvent(ev) ? 'good' : km.tone} className="px-1.5 py-0 text-[9.5px]">
                                {isPersonalEvent(ev) ? '내 일정' : km.label}
                              </StatusBadge>
                              {isWatchedEvent(ev) ? (
                                <Star className="h-3 w-3 fill-[var(--status-warn)] text-[var(--status-warn)]" aria-label="관심 종목" />
                              ) : null}
                            </div>
                            <div className="flex items-center gap-1">
                              <span className="font-mono text-[10px] font-semibold text-[var(--text-muted)]">
                                {ev.market}
                              </span>
                              {isPersonalEvent(ev) ? (
                                <button
                                  type="button"
                                  onClick={() => deletePersonalEvent(ev.id.replace('personal:', ''))}
                                  aria-label="내 일정 삭제"
                                  className="inline-flex h-4 w-4 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[var(--text-muted)] hover:text-[var(--status-bad)]"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              ) : null}
                            </div>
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
      ) : viewMode === 'month' ? (
        /* View Mode 2: Monthly 4-Color Layer Grid + Selected Day Agenda */
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => shiftMonth(-1)}
                aria-label="이전 달"
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="tabular min-w-[96px] text-center font-mono text-[13.5px] font-bold text-[var(--text-primary)]">
                {monthCursor.year}년 {monthCursor.month}월
              </span>
              <button
                type="button"
                onClick={() => shiftMonth(1)}
                aria-label="다음 달"
                className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setMonthCursor({ year: Number(todayKst.slice(0, 4)), month: Number(todayKst.slice(5, 7)) });
                  setSelectedMonthDay(todayKst);
                }}
                className="ml-1 cursor-pointer rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
              >
                오늘
              </button>
            </div>

            {/* 4-Color Legend */}
            <div className="flex flex-wrap items-center gap-3 text-[11px] text-[var(--text-secondary)]">
              <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[var(--accent)]" />거시·중앙은행</span>
              <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[var(--status-warn)]" />실적</span>
              <span className="inline-flex items-center gap-1"><span className="h-2 w-2 rounded-full bg-[var(--status-good)]" />내 일정</span>
              <span className="inline-flex items-center gap-1"><Star className="h-2.5 w-2.5 fill-[var(--status-warn)] text-[var(--status-warn)]" />관심종목</span>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold text-[var(--text-muted)]">
            {['월', '화', '수', '목', '금', '토', '일'].map((d) => (
              <div key={d} className="py-1">{d}</div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1">
            {monthGrid.map((cell) => {
              const isToday = cell.date === todayKst;
              const isSelected = cell.date === selectedMonthDay;
              const hasMacro = cell.items.some((e) => !isPersonalEvent(e) && (e.kind === 'macro' || e.kind === 'central_bank' || e.kind === 'holiday'));
              const hasEarn = cell.items.some((e) => e.kind === 'earnings');
              const hasPersonal = cell.items.some((e) => isPersonalEvent(e));
              const hasWatched = cell.items.some((e) => isWatchedEvent(e));
              return (
                <button
                  key={cell.date}
                  type="button"
                  onClick={() => setSelectedMonthDay(cell.date)}
                  className={`flex min-h-[54px] cursor-pointer flex-col items-start justify-between rounded-[var(--radius-control)] border p-1.5 text-left transition-colors ${
                    isSelected
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]/55'
                      : isToday
                        ? 'border-[var(--accent)]/60 bg-[var(--bg-surface)]'
                        : cell.inMonth
                          ? 'border-[var(--border-subtle)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)]'
                          : 'border-transparent bg-[var(--bg-subtle)]/35 opacity-45'
                  }`}
                >
                  <div className="flex w-full items-center justify-between">
                    <span
                      className={`tabular font-mono text-[11.5px] font-semibold ${
                        isToday ? 'text-[var(--accent)] font-bold' : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {Number(cell.date.slice(8, 10))}
                    </span>
                    {cell.items.length > 0 ? (
                      <span className="tabular font-mono text-[9.5px] text-[var(--text-muted)]">
                        {cell.items.length}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {hasMacro ? <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent)]" /> : null}
                    {hasEarn ? <span className="h-1.5 w-1.5 rounded-full bg-[var(--status-warn)]" /> : null}
                    {hasPersonal ? <span className="h-1.5 w-1.5 rounded-full bg-[var(--status-good)]" /> : null}
                    {hasWatched ? <Star className="h-2.5 w-2.5 fill-[var(--status-warn)] text-[var(--status-warn)]" /> : null}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Selected Date Detail List */}
          <div className="rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-subtle)]/45 p-3">
            <div className="mb-2 flex items-center justify-between">
              <span className="tabular font-mono text-[12.5px] font-bold text-[var(--text-primary)]">
                {selectedMonthDay} ({WEEKDAY_KO[weekdayOf(selectedMonthDay)]}) 일정 ({selectedMonthItems.length}건)
              </span>
              <button
                type="button"
                onClick={() => {
                  setNewDate(selectedMonthDay);
                  setAddFormOpen(true);
                }}
                className="inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent p-0 text-[11.5px] font-semibold text-[var(--accent)] hover:underline"
              >
                <Plus className="h-3 w-3" />이 날짜에 내 일정 추가
              </button>
            </div>
            {selectedMonthItems.length === 0 ? (
              <p className="m-0 text-[12px] text-[var(--text-muted)]">예정된 공식·개인 일정이 없습니다.</p>
            ) : (
              <ul className="m-0 flex list-none flex-col gap-1.5 p-0 text-[12.5px]">
                {selectedMonthItems.map((ev) => {
                  const km = KIND_META[ev.kind] ?? KIND_META.other!;
                  return (
                    <li key={ev.id} className="flex items-center justify-between gap-2 rounded bg-[var(--bg-surface)] px-2.5 py-1.5">
                      <div className="flex min-w-0 items-center gap-2">
                        <StatusBadge tone={isPersonalEvent(ev) ? 'good' : km.tone} className="px-1.5 py-0 text-[10px]">
                          {isPersonalEvent(ev) ? '내 일정' : km.label}
                        </StatusBadge>
                        {isWatchedEvent(ev) ? (
                          <Star className="h-3 w-3 shrink-0 fill-[var(--status-warn)] text-[var(--status-warn)]" />
                        ) : null}
                        <span className="truncate font-semibold text-[var(--text-primary)]">{ev.title}</span>
                      </div>
                      <div className="flex shrink-0 items-center gap-2 text-[11px] text-[var(--text-muted)]">
                        {ev.timeKst ? <span className="tabular">{ev.timeKst}</span> : null}
                        {isPersonalEvent(ev) ? (
                          <button
                            type="button"
                            onClick={() => deletePersonalEvent(ev.id.replace('personal:', ''))}
                            aria-label="내 일정 삭제"
                            className="inline-flex h-5 w-5 cursor-pointer items-center justify-center rounded border-0 bg-transparent text-[var(--text-muted)] hover:text-[var(--status-bad)]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      ) : (
        /* View Mode 3: 30-Day Chronological Agenda */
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
