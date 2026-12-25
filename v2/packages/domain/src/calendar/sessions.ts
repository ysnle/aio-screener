import { isIsoDay, type IsoDay, type MarketCode } from '@aio/contracts';
import { THRESHOLDS } from '../rules/thresholds';

export interface AnnualExchangeCalendar {
  readonly year: number;
  readonly holidays: readonly string[];
  readonly halfDays: Readonly<Record<string, string>>;
  readonly specialSessions: Readonly<Record<string, { readonly open: string; readonly close: string }>>;
}

function createCalendar(
  year: number,
  holidays: readonly string[],
  halfDays: Readonly<Record<string, string>> = {},
  specialSessions: Readonly<Record<string, { readonly open: string; readonly close: string }>> = {},
): AnnualExchangeCalendar {
  return { year, holidays, halfDays, specialSessions };
}

/**
 * Verified NYSE calendars (2023-2028) from ICE/NYSE published schedules.
 * Unknown years strictly fail closed ('unknown') — never guessed from weekdays.
 */
export const NYSE_CALENDARS: Readonly<Record<number, AnnualExchangeCalendar>> = {
  2023: createCalendar(
    2023,
    ['2023-01-02', '2023-01-16', '2023-02-20', '2023-04-07', '2023-05-29', '2023-06-19', '2023-07-04', '2023-09-04', '2023-11-23', '2023-12-25'],
    { '2023-07-03': '13:00', '2023-11-24': '13:00' },
  ),
  2024: createCalendar(
    2024,
    ['2024-01-01', '2024-01-15', '2024-02-19', '2024-03-29', '2024-05-27', '2024-06-19', '2024-07-04', '2024-09-02', '2024-11-28', '2024-12-25'],
    { '2024-07-03': '13:00', '2024-11-29': '13:00', '2024-12-24': '13:00' },
  ),
  2025: createCalendar(
    2025,
    ['2025-01-01', '2025-01-09', '2025-01-20', '2025-02-17', '2025-04-18', '2025-05-26', '2025-06-19', '2025-07-04', '2025-09-01', '2025-11-27', '2025-12-25'],
    { '2025-07-03': '13:00', '2025-11-28': '13:00', '2025-12-24': '13:00' },
  ),
  2026: createCalendar(
    2026,
    ['2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19', '2026-07-03', '2026-09-07', '2026-11-26', '2026-12-25'],
    { '2026-11-27': '13:00', '2026-12-24': '13:00' },
  ),
  2027: createCalendar(
    2027,
    ['2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24'],
    { '2027-11-26': '13:00' },
  ),
  2028: createCalendar(
    2028,
    ['2028-01-17', '2028-02-21', '2028-04-14', '2028-05-29', '2028-06-19', '2028-07-04', '2028-09-04', '2028-11-23', '2028-12-25'],
    { '2028-07-03': '13:00', '2028-11-24': '13:00' },
  ),
};

/**
 * Verified KRX calendars (2025-2027) from official KRX holiday announcements.
 * NOTE: 2024 and 2028 KRX calendars are intentionally absent rather than guessed;
 * resolveMarketCalendarSession fails closed with status: 'unknown' for those years.
 */
export const KRX_CALENDARS: Readonly<Record<number, AnnualExchangeCalendar>> = {
  2025: createCalendar(
    2025,
    ['2025-01-01', '2025-01-27', '2025-01-28', '2025-01-29', '2025-01-30', '2025-03-03', '2025-05-01', '2025-05-05', '2025-05-06', '2025-06-03', '2025-06-06', '2025-08-15', '2025-10-03', '2025-10-06', '2025-10-07', '2025-10-08', '2025-10-09', '2025-12-25', '2025-12-31'],
    {},
    { '2025-01-02': { open: '10:00', close: '15:30' }, '2025-11-13': { open: '10:00', close: '16:30' } },
  ),
  2026: createCalendar(
    2026,
    ['2026-01-01', '2026-02-16', '2026-02-17', '2026-02-18', '2026-03-02', '2026-05-01', '2026-05-05', '2026-05-25', '2026-06-03', '2026-07-17', '2026-08-17', '2026-09-24', '2026-09-25', '2026-10-05', '2026-10-09', '2026-12-25', '2026-12-31'],
    {},
    { '2026-01-02': { open: '10:00', close: '15:30' }, '2026-11-19': { open: '10:00', close: '16:30' } },
  ),
  2027: createCalendar(
    2027,
    ['2027-01-01', '2027-02-08', '2027-02-09', '2027-03-01', '2027-05-03', '2027-05-05', '2027-05-13', '2027-07-19', '2027-08-16', '2027-09-14', '2027-09-15', '2027-09-16', '2027-10-04', '2027-10-11', '2027-12-27', '2027-12-31'],
    {},
    { '2027-01-04': { open: '10:00', close: '15:30' }, '2027-11-18': { open: '10:00', close: '16:30' } },
  ),
};

const EXCHANGE_DEFAULTS = {
  US: { timezone: 'America/New_York', regularOpen: '09:30', regularClose: '16:00', dstAware: true },
  KR: { timezone: 'Asia/Seoul', regularOpen: '09:00', regularClose: '15:30', dstAware: false },
} as const;

const DAY_MS = 86_400_000;
const KR_EOD_CONFIRM_GRACE_MS = 30 * 60 * 1000;

const NY_PARTS_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/New_York',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

const KST_PARTS_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

function minuteOf(hhmm: string): number {
  return Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
}

function readParts(formatter: Intl.DateTimeFormat, ms: number): { date: IsoDay; minute: number } {
  const map: Record<string, string> = {};
  for (const part of formatter.formatToParts(new Date(ms))) {
    map[part.type] = part.value;
  }
  const date = `${map['year'] ?? '0000'}-${map['month'] ?? '01'}-${map['day'] ?? '01'}` as IsoDay;
  const hour = Number(map['hour'] ?? '0');
  const minute = Number(map['minute'] ?? '0');
  return { date, minute: hour * 60 + minute };
}

export function nyWallClock(ms: number): { date: IsoDay; minute: number } {
  return readParts(NY_PARTS_FORMATTER, ms);
}

export function kstWallClock(ms: number): { date: IsoDay; minute: number } {
  return readParts(KST_PARTS_FORMATTER, ms);
}

function stepIsoDay(day: string, deltaDays: number): IsoDay {
  const ms = Date.parse(`${day}T12:00:00Z`) + deltaDays * DAY_MS;
  return new Date(ms).toISOString().slice(0, 10) as IsoDay;
}

function nyCloseInstant(date: string, hhmm: string): number {
  // Start from UTC-5 and correct once for EDT/EST (DST aware).
  let guess = Date.parse(`${date}T${hhmm}:00Z`) + 5 * 3_600_000;
  const seen = nyWallClock(guess);
  const drift =
    (seen.date === date ? seen.minute : seen.minute + (seen.date > date ? 1440 : -1440)) -
    minuteOf(hhmm);
  guess -= drift * 60_000;
  return guess;
}

function registryFor(market: MarketCode): Readonly<Record<number, AnnualExchangeCalendar>> {
  return market === 'KR' ? KRX_CALENDARS : NYSE_CALENDARS;
}

export type CalendarSessionResolution =
  | {
      readonly market: MarketCode;
      readonly date: IsoDay;
      readonly status: 'open';
      readonly open: string;
      readonly close: string;
      readonly halfDay: boolean;
      readonly specialSession: boolean;
      readonly timezone: string;
    }
  | {
      readonly market: MarketCode;
      readonly date: IsoDay;
      readonly status: 'closed';
      readonly reason: 'weekend' | 'holiday';
      readonly timezone: string;
    }
  | {
      readonly market: MarketCode;
      readonly date: string | null;
      readonly status: 'unknown';
      readonly reason: 'calendar-unavailable';
      readonly timezone: string;
    };

export function resolveMarketCalendarSession(market: MarketCode, date: string): CalendarSessionResolution {
  const defaults = EXCHANGE_DEFAULTS[market];
  if (!isIsoDay(date)) {
    return { market, date: null, status: 'unknown', reason: 'calendar-unavailable', timezone: defaults.timezone };
  }
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  if (weekday === 0 || weekday === 6) {
    return { market, date, status: 'closed', reason: 'weekend', timezone: defaults.timezone };
  }
  const year = Number(date.slice(0, 4));
  const calendar = registryFor(market)[year];
  if (!calendar) {
    return { market, date, status: 'unknown', reason: 'calendar-unavailable', timezone: defaults.timezone };
  }
  if (calendar.holidays.includes(date)) {
    return { market, date, status: 'closed', reason: 'holiday', timezone: defaults.timezone };
  }
  const special = calendar.specialSessions[date];
  const open = special?.open ?? defaults.regularOpen;
  const close = special?.close ?? calendar.halfDays[date] ?? defaults.regularClose;
  return {
    market,
    date,
    status: 'open',
    open,
    close,
    halfDay: close < defaults.regularClose,
    specialSession: special !== undefined,
    timezone: defaults.timezone,
  };
}

export interface CompletedSessionInfo {
  readonly market: MarketCode;
  readonly date: IsoDay;
  readonly closeMs: number;
  readonly previousDate: IsoDay | null;
  readonly inSession: boolean;
  readonly eodConfirmed: boolean;
}

function previousOpenSession(market: MarketCode, date: string): Extract<CalendarSessionResolution, { status: 'open' }> | null {
  let cursor = date;
  for (let i = 0; i < 14; i += 1) {
    cursor = stepIsoDay(cursor, -1);
    const resolved = resolveMarketCalendarSession(market, cursor);
    if (resolved.status === 'unknown') return null;
    if (resolved.status === 'open') return resolved;
  }
  return null;
}

export function latestCompletedUsSession(
  nowMs: number,
  options: { readonly requirePrevious?: boolean } = {},
): CompletedSessionInfo | null {
  if (!Number.isFinite(nowMs)) return null;
  const current = nyWallClock(nowMs);
  const today = resolveMarketCalendarSession('US', current.date);
  if (today.status === 'unknown') return null;
  const last =
    today.status === 'open' && current.minute >= minuteOf(today.close)
      ? today
      : previousOpenSession('US', current.date);
  if (!last) return null;
  const before = previousOpenSession('US', last.date);
  if (!before && options.requirePrevious !== false) return null;
  const inSession =
    today.status === 'open' &&
    current.minute >= minuteOf(today.open) &&
    current.minute < minuteOf(today.close);
  return {
    market: 'US',
    date: last.date,
    closeMs: nyCloseInstant(last.date, last.close),
    previousDate: before?.date ?? null,
    inSession,
    eodConfirmed: true,
  };
}

export function latestCompletedKrSession(nowMs: number): CompletedSessionInfo | null {
  if (!Number.isFinite(nowMs)) return null;
  const current = kstWallClock(nowMs);
  const today = resolveMarketCalendarSession('KR', current.date);
  if (today.status === 'unknown') return null;
  const last =
    today.status === 'open' && current.minute >= minuteOf(today.close)
      ? today
      : previousOpenSession('KR', current.date);
  if (!last) return null;
  const before = previousOpenSession('KR', last.date);
  const closeMs = Date.parse(`${last.date}T${last.close}:00+09:00`);
  const inSession =
    today.status === 'open' &&
    current.minute >= minuteOf(today.open) &&
    current.minute < minuteOf(today.close);
  return {
    market: 'KR',
    date: last.date,
    closeMs,
    previousDate: before?.date ?? null,
    inSession,
    eodConfirmed: nowMs >= closeMs + KR_EOD_CONFIRM_GRACE_MS,
  };
}

export function latestCompletedSession(market: MarketCode, nowMs: number): CompletedSessionInfo | null {
  return market === 'KR'
    ? latestCompletedKrSession(nowMs)
    : latestCompletedUsSession(nowMs, { requirePrevious: false });
}

export type SessionPhase = 'open' | 'pre' | 'after' | 'futures_only' | 'closed' | 'unknown';

export function usSessionPhase(nowMs: number): SessionPhase {
  if (!Number.isFinite(nowMs)) return 'unknown';
  const { date, minute } = nyWallClock(nowMs);
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  if (weekday === 6 || (weekday === 0 && minute < 1080) || (weekday === 5 && minute >= 1200)) return 'closed';
  if (weekday === 0) return 'futures_only';
  const day = resolveMarketCalendarSession('US', date);
  if (day.status === 'unknown') return 'unknown';
  if (day.status !== 'open') return 'futures_only';
  const open = minuteOf(day.open);
  const close = minuteOf(day.close);
  const afterEnd = day.halfDay ? 1020 : 1200;
  if (minute >= open && minute < close) return 'open';
  if (minute >= 240 && minute < open) return 'pre';
  if (minute >= close && minute < afterEnd) return 'after';
  return 'futures_only';
}

export function krxSessionPhase(nowMs: number): SessionPhase {
  if (!Number.isFinite(nowMs)) return 'unknown';
  const { date, minute } = kstWallClock(nowMs);
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  if (weekday === 0 || weekday === 6) return 'closed';
  const day = resolveMarketCalendarSession('KR', date);
  if (day.status === 'unknown') return 'unknown';
  if (day.status !== 'open') return 'closed';
  const open = minuteOf(day.open);
  const close = minuteOf(day.close);
  if (minute >= open && minute < close) return 'open';
  if (minute >= open - 30 && minute < open) return 'pre';
  if (minute >= close + 10 && minute < close + 30) return 'after';
  return 'closed';
}

export function openSessionDatesBetween(
  fromDate: string,
  toDate: string,
  options: {
    readonly market?: MarketCode;
    readonly includeEnd?: boolean;
    readonly unknownYear?: 'weekday' | 'closed';
    readonly maxDays?: number;
  } = {},
): IsoDay[] {
  const market = options.market ?? 'US';
  const includeEnd = options.includeEnd ?? true;
  const unknownYear = options.unknownYear ?? 'weekday';
  const maxDays = options.maxDays ?? 800;
  if (!isIsoDay(fromDate) || !isIsoDay(toDate) || toDate <= fromDate) return [];

  const registry = registryFor(market);
  const out: IsoDay[] = [];
  const endMs = Date.parse(`${toDate}T12:00:00Z`);
  let cursorMs = Date.parse(`${fromDate}T12:00:00Z`);

  for (let i = 0; i < maxDays; i += 1) {
    cursorMs += DAY_MS;
    if (includeEnd ? cursorMs > endMs : cursorMs >= endMs) break;
    const date = new Date(cursorMs).toISOString().slice(0, 10) as IsoDay;
    const weekday = new Date(cursorMs).getUTCDay();
    if (weekday === 0 || weekday === 6) continue;
    const yearCal = registry[Number(date.slice(0, 4))];
    if (!yearCal) {
      if (unknownYear === 'weekday') out.push(date);
      continue;
    }
    if (!yearCal.holidays.includes(date)) out.push(date);
  }
  return out;
}

/** Counts open sessions strictly after fromDate through toDate (inclusive). */
export function countTradingSessionsBetween(
  fromDate: string,
  toDate: string,
  market: MarketCode = 'US',
): number {
  return openSessionDatesBetween(fromDate, toDate, { market, includeEnd: true, unknownYear: 'weekday' }).length;
}

export type SessionLagGrade = 'current' | 'late' | 'stale' | 'invalid';

export function sessionLagGrade(
  market: MarketCode,
  sessionDate: string | null,
  nowMs: number,
  options: { readonly maxLag?: number; readonly graceMs?: number } = {},
): SessionLagGrade | null {
  if (!Number.isFinite(nowMs) || !sessionDate || !isIsoDay(sessionDate)) return null;
  const resolvedSession = resolveMarketCalendarSession(market, sessionDate);
  if (resolvedSession.status === 'closed') return 'invalid';
  if (resolvedSession.status === 'unknown') return null;
  const latest = latestCompletedSession(market, nowMs);
  if (!latest) return null;
  if (sessionDate > latest.date) return 'invalid';
  const lag = sessionDate === latest.date ? 0 : countTradingSessionsBetween(sessionDate, latest.date, market);
  if (lag === 0) return 'current';
  const maxLag = options.maxLag ?? THRESHOLDS.screener.maxLagSessions;
  const graceMs = options.graceMs ?? THRESHOLDS.screener.sessionGraceMs;
  if (lag > maxLag) return 'stale';
  return nowMs - latest.closeMs <= graceMs ? 'current' : 'late';
}

export interface IndexBarForFtd {
  readonly date: IsoDay;
  readonly close: number | null;
  readonly volume: number | null;
}

export type FtdPhase = 'none' | 'attempt' | 'confirmed';

export interface FtdPoint {
  readonly date: IsoDay;
  readonly phase: FtdPhase;
  /** 0 on the correction low itself, 1 on the first trading session after the low, null outside an episode. */
  readonly day: number | null;
  readonly followThrough: boolean;
  readonly failed: boolean;
  readonly eroded: boolean;
  readonly lowDate: IsoDay | null;
  readonly lowClose: number | null;
  readonly ftdDate: IsoDay | null;
  readonly gainPct: number | null;
  readonly warmedUp: boolean;
  readonly shortSession: IsoDay | null;
}

/**
 * IBD / AIO rally-attempt.v2 Follow-Through Day (FTD) counter.
 * - Day 0 = lowest close after >= 6% drawdown from the 63-session closing high.
 * - Day 1 = first trading session AFTER the low.
 * - FTD confirms from Day 4+ on close gain >= 1.25% with volume strictly above the prior session's volume.
 * - Any later close below the Day 0 low fails the attempt/FTD and restarts at Day 0.
 * - If a confirmed FTD's close drops below the session close prior to the FTD while holding the Day 0 low,
 *   `eroded` is true (phase remains 'confirmed' until the low breaks).
 */
export function ftdRallyDayCount(
  bars: readonly IndexBarForFtd[],
  options: {
    readonly market?: MarketCode;
    readonly rules?: typeof THRESHOLDS.rallyAttempt;
  } = {},
): FtdPoint[] {
  const rules = options.rules ?? THRESHOLDS.rallyAttempt;
  const market = options.market ?? 'US';
  const out: FtdPoint[] = [];

  let phase: FtdPhase = 'none';
  let lowIndex = -1;
  let ftdIndex = -1;
  let validCount = 0;
  let lowValidCount = -1;
  let prevValidClose: number | null = null;
  let prevValidVol: number | null = null;
  let prevValidDate: IsoDay | undefined;

  const isHalfDay = (date: string | undefined): boolean => {
    if (!date) return false;
    const res = resolveMarketCalendarSession(market, date);
    return res.status === 'open' && res.halfDay;
  };

  for (let i = 0; i < bars.length; i += 1) {
    const bar = bars[i];
    if (!bar) continue;
    const close = bar.close;
    if (close === null || !Number.isFinite(close) || close <= 0) {
      out.push({
        date: bar.date,
        phase,
        day: null,
        followThrough: false,
        failed: false,
        eroded: false,
        lowDate: lowIndex >= 0 ? bars[lowIndex]?.date ?? null : null,
        lowClose: lowIndex >= 0 ? bars[lowIndex]?.close ?? null : null,
        ftdDate: ftdIndex >= 0 ? bars[ftdIndex]?.date ?? null : null,
        gainPct: null,
        warmedUp: validCount >= rules.lookbackSessions,
        shortSession: null,
      });
      continue;
    }

    validCount += 1;

    let high = -Infinity;
    let seenValid = 0;
    for (let j = i; j >= 0 && seenValid < rules.lookbackSessions; j -= 1) {
      const c = bars[j]?.close;
      if (c !== null && c !== undefined && Number.isFinite(c) && c > 0) {
        if (c > high) high = c;
        seenValid += 1;
      }
    }

    const prevClose = prevValidClose;
    const gainPct =
      prevClose !== null && Number.isFinite(prevClose) && prevClose > 0
        ? ((close - prevClose) / prevClose) * 100
        : null;

    let followThrough = false;
    let failed = false;
    const currentLowClose = lowIndex >= 0 ? bars[lowIndex]?.close ?? null : null;

    if (phase === 'none') {
      if (high > 0 && ((close - high) / high) * 100 <= -rules.correctionPct) {
        phase = 'attempt';
        lowIndex = i;
        lowValidCount = validCount;
        ftdIndex = -1;
      }
    } else if (currentLowClose !== null && close < currentLowClose) {
      failed = phase === 'confirmed';
      phase = 'attempt';
      lowIndex = i;
      lowValidCount = validCount;
      ftdIndex = -1;
    } else if (close >= high) {
      phase = 'none';
      lowIndex = -1;
      lowValidCount = -1;
      ftdIndex = -1;
    } else if (phase === 'attempt') {
      const day = validCount - lowValidCount;
      const vol = bar.volume;
      const prevVol = prevValidVol;
      if (
        day >= rules.minDay &&
        gainPct !== null &&
        gainPct >= rules.gainPct &&
        vol !== null &&
        prevVol !== null &&
        Number.isFinite(vol) &&
        Number.isFinite(prevVol) &&
        vol > prevVol
      ) {
        phase = 'confirmed';
        ftdIndex = i;
        followThrough = true;
      }
    }

    const inEpisode = phase !== 'none' && lowIndex >= 0;
    const daySinceLow = inEpisode ? validCount - lowValidCount : null;
    const ftdPreClose = ftdIndex > 0 ? bars[ftdIndex - 1]?.close ?? null : null;
    const ftdDate = ftdIndex >= 0 ? bars[ftdIndex]?.date ?? null : null;
    const eroded =
      phase === 'confirmed' &&
      ftdIndex >= 0 &&
      i > ftdIndex &&
      ftdPreClose !== null &&
      close < ftdPreClose;

    const shortSession = isHalfDay(bar.date)
      ? bar.date
      : isHalfDay(prevValidDate)
        ? prevValidDate ?? null
        : null;

    const lowBar = inEpisode ? bars[lowIndex] : undefined;
    out.push({
      date: bar.date,
      phase,
      day: daySinceLow,
      followThrough,
      failed,
      eroded,
      lowDate: lowBar?.date ?? null,
      lowClose: lowBar?.close ?? null,
      ftdDate,
      gainPct: gainPct === null ? null : Math.round(gainPct * 100) / 100,
      warmedUp: validCount >= rules.lookbackSessions,
      shortSession: followThrough || (daySinceLow !== null && daySinceLow >= rules.minDay) ? shortSession : null,
    });

    prevValidClose = close;
    prevValidVol = bar.volume;
    prevValidDate = bar.date;
  }

  return out;
}
