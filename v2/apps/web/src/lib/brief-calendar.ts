import type { CalendarEvent, DailyBrief, IsoDay } from '@aio/contracts';

export function latestClose({ session, krSession }: Pick<DailyBrief, 'session' | 'krSession'>): IsoDay {
  return krSession && krSession > session ? krSession : session;
}

export function calendarDay(brief: Pick<DailyBrief, 'session' | 'krSession'>, today: IsoDay): IsoDay {
  const close = latestClose(brief);
  return today < close ? close : today;
}

export const KIND_META: Readonly<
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

export function addDays(iso: string, delta: number): IsoDay {
  const dt = new Date(`${iso}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + delta);
  return dt.toISOString().slice(0, 10) as IsoDay;
}

export function sortEvents(list: readonly CalendarEvent[]): CalendarEvent[] {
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

// Stored dates use the venue's calendar. A US afternoon release can fall on the next Korean day.
export function releaseDayKst(event: CalendarEvent): IsoDay {
  return event.timeKst?.startsWith('익일 ') ? addDays(event.date, 1) : event.date;
}

export function upcomingHighlights(events: readonly CalendarEvent[], today: IsoDay) {
  const end = addDays(today, 10);
  return sortEvents(events.filter(event =>
    releaseDayKst(event) >= today && releaseDayKst(event) <= end &&
    (event.kind === 'central_bank' || event.kind === 'macro' || event.kind === 'holiday')
  )).slice(0, 4);
}
