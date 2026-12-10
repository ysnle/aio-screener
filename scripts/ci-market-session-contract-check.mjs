import { readFileSync } from 'node:fs';
import {
  MARKET_CALENDAR_REGISTRY,
  KRX_REGULAR_CALENDAR_2026,
  KRX_REGULAR_CALENDAR_2027,
  MARKET_CALENDAR_ADAPTERS,
  US_REGULAR_CALENDAR_2026,
  US_REGULAR_CALENDAR_2027,
  createMarketSessionEvidence,
  createTemporalEvidence,
  resolveMarketCalendarSession,
  latestCompletedKrSession,
  resolveMarketSessionSchedule
} from '../src/ai/time/market-session.js';
import { KRX_REGULAR_CALENDAR_2025, US_REGULAR_CALENDAR_2025, US_REGULAR_CALENDAR_2028 } from '../src/domain/market/session/market-calendar.js';

const errors = [];
const check = (label, condition, detail) => { if (!condition) errors.push(label + (detail ? ': ' + JSON.stringify(detail) : '')); };

for (const [market, year, calendar] of [
  ['KRX', 2025, KRX_REGULAR_CALENDAR_2025], ['US', 2025, US_REGULAR_CALENDAR_2025],
  ['KRX', 2026, KRX_REGULAR_CALENDAR_2026], ['KRX', 2027, KRX_REGULAR_CALENDAR_2027],
  ['US', 2026, US_REGULAR_CALENDAR_2026], ['US', 2027, US_REGULAR_CALENDAR_2027], ['US', 2028, US_REGULAR_CALENDAR_2028]
]) {
  const registryMarket = market === 'US' ? 'NYSE' : 'KRX';
  check(`P1302/R447/QA-DATA-46 ${market} ${year} exported calendar is the registered calendar`, MARKET_CALENDAR_REGISTRY[registryMarket]?.[String(year)] === calendar);
}
// The one session clock (session-phase.js): every screen and the classic shell (through _getUsSession/_getKrxSession,
// src/app/market-session-globals.js) read it, so the phases are checked here on registered and unregistered days.
{
  const { usSessionPhase, krxSessionPhase } = await import('../src/domain/market/session/session-phase.js');
  const phases = (fn, list) => list.map((iso) => fn(Date.parse(iso))).join();
  check('v60.74 the US session clock reads holidays, the 13:00 early close and the Friday/Sunday week edges',
    phases(usSessionPhase, ['2027-06-18T14:00:00Z', '2027-11-26T17:00:00Z', '2027-11-26T18:00:00Z', '2026-10-30T23:30:00Z', '2026-10-31T00:30:00Z', '2026-11-01T21:30:00Z', '2026-11-01T23:30:00Z', '2026-11-03T02:00:00Z'])
      === 'futures_only,open,after,after,closed,closed,futures_only,futures_only');
  check('v60.74 the US session clock follows both DST switches at the 09:30 open',
    phases(usSessionPhase, ['2026-03-09T13:29:00Z', '2026-03-09T13:30:00Z', '2026-11-02T14:29:00Z', '2026-11-02T14:30:00Z', '2026-11-02T08:59:00Z', '2026-11-02T09:00:00Z']) === 'pre,open,pre,open,futures_only,pre');
  check('v60.74 the KRX session clock reads holidays, the exam-day move and the pre/after windows',
    phases(krxSessionPhase, ['2027-05-03T02:00:00Z', '2026-11-19T00:30:00Z', '2026-11-19T01:00:00Z', '2026-11-19T07:15:00Z', '2026-11-19T07:40:00Z', '2026-07-15T23:30:00Z', '2026-07-17T02:00:00Z', '2026-07-16T06:35:00Z', '2026-07-16T06:40:00Z', '2026-07-16T07:00:00Z'])
      === 'closed,pre,open,open,after,pre,closed,closed,after,closed');
  check('v60.74 an unregistered weekday is unknown and a weekend stays closed in both clocks',
    phases(usSessionPhase, ['2029-01-03T15:00:00Z', '2029-01-06T15:00:00Z']) === 'unknown,closed' && phases(krxSessionPhase, ['2028-01-03T02:00:00Z', '2028-01-08T02:00:00Z']) === 'unknown,closed');
  check('v60.74 a Date and an epoch give the same phase, an invalid instant is unknown',
    usSessionPhase(new Date('2026-11-27T15:00:00Z')) === 'open' && krxSessionPhase(new Date('2026-11-27T01:00:00Z')) === 'open' && usSessionPhase(NaN) === 'unknown' && krxSessionPhase('x') === 'unknown');
  const { installMarketSessionGlobals } = await import('../src/app/market-session-globals.js');
  const shell = {};
  installMarketSessionGlobals(shell);
  check('v60.74 the classic session globals are the module clock with the classic Date argument',
    shell._getUsSession(new Date('2027-11-26T18:00:00Z')) === 'after' && shell._getKrxSession(new Date('2027-05-03T02:00:00Z')) === 'closed'
      && ['open', 'pre', 'after', 'futures_only', 'closed', 'unknown'].includes(shell._getUsSession())
      && JSON.stringify(shell._aioMarketCalendarYears()) === JSON.stringify({ KRX: Object.keys(MARKET_CALENDAR_REGISTRY.KRX).map(Number), NYSE: Object.keys(MARKET_CALENDAR_REGISTRY.NYSE).map(Number) }));
  const { latestCompletedUsSession } = await import('../src/domain/market/session/market-calendar.js');
  const usLast = (iso) => latestCompletedUsSession(Date.parse(iso), { requirePrevious: false })?.date ?? null;
  check('v60.74 the latest US session skips a holiday, waits for the 13:00 early close, crosses into registered 2028 and is unknown in 2029',
    usLast('2027-06-18T15:00:00Z') === '2027-06-17' && usLast('2027-11-26T17:30:00Z') === '2027-11-24' && usLast('2027-11-26T18:30:00Z') === '2027-11-26' && usLast('2028-01-03T15:00:00Z') === '2027-12-31' && usLast('2029-01-03T15:00:00Z') === null);
  check('v60.74 the latest KRX session skips a holiday and is unknown in 2028',
    latestCompletedKrSession(Date.parse('2027-05-03T05:00:00Z'))?.date === '2027-04-30' && latestCompletedKrSession(Date.parse('2028-01-03T05:00:00Z')) === null);
}
{
  const exam = resolveMarketCalendarSession({ market: 'KR', date: '2026-11-19' });
  const examClose = latestCompletedKrSession(Date.parse('2026-11-19T07:15:00Z')); // 16:15 KST: the moved 16:30 close has not happened
  const examDone = latestCompletedKrSession(Date.parse('2026-11-19T08:05:00Z'));
  check('v58.82 수능 day KRX session is 10:00-16:30 and its close is not the 16:00 default', exam.open === '10:00' && exam.close === '16:30' && exam.halfDay === false
    && examClose?.date === '2026-11-18' && examDone?.date === '2026-11-19' && examDone.eodConfirmed === true);
}

const nyse = MARKET_CALENDAR_ADAPTERS.NYSE;
const krx = MARKET_CALENDAR_ADAPTERS.KRX;
check('NYSE adapter is timezone/DST aware', nyse.timezone === 'America/New_York' && nyse.dstAware === true);
check('KRX adapter is timezone explicit', krx.timezone === 'Asia/Seoul' && krx.dstAware === false);
check('DST-adjacent NYSE fixtures remain regular sessions', resolveMarketCalendarSession({ market: 'US', date: '2026-03-09' }).status === 'open' && resolveMarketCalendarSession({ market: 'US', date: '2026-11-02' }).status === 'open');
check('NYSE holiday and half-day fixtures are deterministic', resolveMarketCalendarSession({ market: 'US', date: '2026-07-03' }).reason === 'holiday' && resolveMarketCalendarSession({ market: 'US', date: '2026-11-27' }).halfDay === true);
check('KRX weekend fixture is closed', resolveMarketCalendarSession({ market: 'KR', date: '2026-08-08' }).reason === 'weekend');
check('P1302/R447/QA-DATA-46 registered 2026 calendar resolves its date without an override', resolveMarketCalendarSession({ market: 'US', date: '2026-08-10' }).status === 'open');

// R447/P1045/P1302 and QA-MARKET-CALENDAR/QA-DATA-46: registered dates are exact,
// year-scoped, and sourced from the official NYSE/KRX calendar pages.
const exactHolidayFixtures = [
  ['NYSE 2025', 'US', US_REGULAR_CALENDAR_2025, ['2025-01-01', '2025-01-09', '2025-01-20', '2025-02-17', '2025-04-18', '2025-05-26', '2025-06-19', '2025-07-04', '2025-09-01', '2025-11-27', '2025-12-25']],
  ['KRX 2025', 'KR', KRX_REGULAR_CALENDAR_2025, ['2025-01-01', '2025-01-27', '2025-01-28', '2025-01-29', '2025-01-30', '2025-03-03', '2025-05-01', '2025-05-05', '2025-05-06', '2025-06-03', '2025-06-06', '2025-08-15', '2025-10-03', '2025-10-06', '2025-10-07', '2025-10-08', '2025-10-09', '2025-12-25', '2025-12-31']],
  ['NYSE 2027', 'US', US_REGULAR_CALENDAR_2027, ['2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24']],
  ['KRX 2026', 'KR', KRX_REGULAR_CALENDAR_2026, ['2026-01-01', '2026-02-16', '2026-02-17', '2026-02-18', '2026-03-02', '2026-05-01', '2026-05-05', '2026-05-25', '2026-06-03', '2026-07-17', '2026-08-17', '2026-09-24', '2026-09-25', '2026-10-05', '2026-10-09', '2026-12-25', '2026-12-31']],
  ['NYSE 2028', 'US', US_REGULAR_CALENDAR_2028, ['2028-01-17', '2028-02-21', '2028-04-14', '2028-05-29', '2028-06-19', '2028-07-04', '2028-09-04', '2028-11-23', '2028-12-25']],
  ['KRX 2027', 'KR', KRX_REGULAR_CALENDAR_2027, ['2027-01-01', '2027-02-08', '2027-02-09', '2027-03-01', '2027-05-03', '2027-05-05', '2027-05-13', '2027-07-19', '2027-08-16', '2027-09-14', '2027-09-15', '2027-09-16', '2027-10-04', '2027-10-11', '2027-12-27', '2027-12-31']]
];
for (const [label, market, calendar, dates] of exactHolidayFixtures) {
  check(`R447/P1045/P1302 QA-MARKET-CALENDAR/QA-DATA-46 ${label} exact holiday list`, JSON.stringify(calendar.holidays) === JSON.stringify(dates));
  for (const date of dates) {
    const session = resolveMarketCalendarSession({ market, date });
    check(`R447/P1045/P1302 QA-MARKET-CALENDAR/QA-DATA-46 ${label} ${date} resolves as holiday`, session.status === 'closed' && session.reason === 'holiday');
  }
}
check('R447/P1045/P1302 QA-MARKET-CALENDAR/QA-DATA-46 NYSE 2027 half-day closes at 13:00 ET', resolveMarketCalendarSession({ market: 'US', date: '2027-11-26' }).close === '13:00' && resolveMarketCalendarSession({ market: 'US', date: '2027-11-26' }).halfDay === true);
check('R447/P1045/P1302 QA-MARKET-CALENDAR/QA-DATA-46 KRX calendars declare no unsupported half-days', Object.keys(KRX_REGULAR_CALENDAR_2026.halfDays).length === 0 && Object.keys(KRX_REGULAR_CALENDAR_2027.halfDays).length === 0);
check('R447/P1045/P1302 QA-MARKET-CALENDAR/QA-DATA-46 mismatched registered year fails closed', resolveMarketCalendarSession({ market: 'US', date: '2027-01-04', calendar: US_REGULAR_CALENDAR_2026 }).status === 'unknown' && resolveMarketCalendarSession({ market: 'US', date: '2027-01-04', calendar: US_REGULAR_CALENDAR_2026 }).reason === 'calendar-year-mismatch');
check('R447/P1045/P1302 QA-MARKET-CALENDAR/QA-DATA-46 missing 2029 NYSE / 2028 KRX calendar fails closed', resolveMarketCalendarSession({ market: 'US', date: '2029-01-03' }).status === 'unknown' && resolveMarketCalendarSession({ market: 'KR', date: '2028-01-03' }).status === 'unknown');
check('NYSE 2028 (ICE 2026-2028 calendar): no New Year holiday observed (1/1 is a Saturday), 13:00 early closes on 7/3 and 11/24', resolveMarketCalendarSession({ market: 'US', date: '2027-12-31' }).status === 'open' && resolveMarketCalendarSession({ market: 'US', date: '2028-07-03' }).close === '13:00' && resolveMarketCalendarSession({ market: 'US', date: '2028-11-24' }).halfDay === true && resolveMarketCalendarSession({ market: 'US', date: '2028-12-22' }).halfDay === false);
check('R447/P1045/P1302 QA-MARKET-CALENDAR/QA-DATA-46 real-time resolver fails closed in unregistered 2029', resolveMarketSessionSchedule({ market: 'US', now: '2029-01-03T21:00:00.000Z', root: { _getUsSession: () => 'open' } }) === null);
const holidayInstant = '2026-07-03T14:00:00.000Z';
const suppliedHolidayConflict = resolveMarketSessionSchedule({ market: 'US', now: holidayInstant, supplied: { status: 'open', session: 'regular' } });
const rootHolidayConflict = resolveMarketSessionSchedule({ market: 'US', now: holidayInstant, root: { AIO: { marketSession: { status: 'open', session: 'regular' } } } });
check('P1302/R447/QA-DATA-46 registered holiday defeats contradictory supplied open session', suppliedHolidayConflict?.status === 'closed' && suppliedHolidayConflict.source === 'registered-market-calendar');
check('P1302/R447/QA-DATA-46 registered holiday defeats contradictory root open session', rootHolidayConflict?.status === 'closed' && rootHolidayConflict.source === 'registered-market-calendar');
const holidayConflictEvidence = createMarketSessionEvidence({ market: 'US', now: holidayInstant, schedule: { status: 'open', session: 'regular', source: 'stale-runtime' } });
check('P1302/R447/QA-DATA-46 contradictory holiday schedule cannot become verified open evidence', holidayConflictEvidence.status === 'closed' && holidayConflictEvidence.verified === true && holidayConflictEvidence.source === 'registered-market-calendar');
const unsupportedScheduleEvidence = createMarketSessionEvidence({ market: 'US', now: '2029-01-03T15:00:00.000Z', schedule: { status: 'open', session: 'regular' } });
check('P1302/R447/QA-DATA-46 explicit open schedule remains unverified without a registered calendar', unsupportedScheduleEvidence.status === 'unknown' && unsupportedScheduleEvidence.verified === false);
const temporal = createTemporalEvidence({ eventAt: '2026-08-10T13:30:00Z', observedAt: '2026-08-10T14:00:00Z', collectedAt: '2026-08-10T14:01:00Z', publishedAt: '2026-08-10T14:02:00Z' });
check('temporal evidence separates event/observed/collected/published', temporal.eventAt && temporal.observedAt && temporal.collectedAt && temporal.publishedAt && temporal.eventAt !== temporal.collectedAt);

// P1533 (owner decision, agent-recommended): the pure exchange calendar lives in the domain layer, the AI module only
// re-exports it, domain code never imports from src/ai, and the two session counters share one holiday-aware count.
{
  const { readFileSync, readdirSync, statSync } = await import('node:fs');
  const path = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const calendar = await import('../src/domain/market/session/market-calendar.js').catch((error) => ({ error }));
  check('P1533 src/domain/market/session/market-calendar.js exists', !calendar.error, String(calendar.error?.message || ''));
  if (!calendar.error) {
    check('P1533 market-session.js re-exports the very same calendar objects', calendar.MARKET_CALENDAR_REGISTRY === MARKET_CALENDAR_REGISTRY && calendar.MARKET_CALENDAR_ADAPTERS === MARKET_CALENDAR_ADAPTERS && calendar.resolveMarketCalendarSession === resolveMarketCalendarSession && calendar.US_REGULAR_CALENDAR_2026 === US_REGULAR_CALENDAR_2026);
    const calendarSource = readFileSync(new URL('../src/domain/market/session/market-calendar.js', import.meta.url), 'utf8');
    check('P1533 the official NYSE/KRX source lines moved with the calendar (the annual review script parses them)', /^\/\/\s*NYSE source[^\r\n]*\r?\n\/\/\s*https:\/\/\S+/m.test(calendarSource) && /^\/\/\s*KRX source[^\r\n]*\r?\n\/\/\s*https:\/\/\S+/m.test(calendarSource));
    check('P1533 the calendar module imports nothing', !/^\s*import\s/m.test(calendarSource));
    const count = calendar.countOpenSessionsBetween;
    check('P1533 a July 3 holiday is not a session between 7/1 and 7/6', count?.('2026-07-01', '2026-07-06') === 2, count?.('2026-07-01', '2026-07-06'));
    check('P1533 Labor Day is not a session between 9/4 and 9/7', count?.('2026-09-04', '2026-09-07') === 0);
    check('P1533 an ordinary Friday to Monday is one session', count?.('2026-10-02', '2026-10-05') === 1);
    check('P1533 an unregistered year counts weekdays so stale data never reads as aligned', count?.('2029-01-01', '2029-01-05') === 4);
    check('P1533 a reversed or invalid range counts nothing', count?.('2026-10-05', '2026-10-02') === 0 && count?.('x', '2026-10-02') === 0);
    const { alignInput } = await import('../src/domain/briefing/market-read.js');
    const holidayLag = alignInput('2026-07-01', '2026-07-06');
    check('P1533 an input one real session behind a holiday weekend is lagged, not stale', holidayLag.status === 'lagged' && holidayLag.lag === 2, holidayLag);
    check('P1533 the same input across Labor Day reads aligned', alignInput('2026-09-04', '2026-09-07').status === 'aligned');
    const kr = (iso) => calendar.latestCompletedKrSession(Date.parse(iso));
    check('P1533 KRX close is not end-of-day confirmed during the 30-minute grace window', kr('2026-07-16T06:45:00Z')?.date === '2026-07-16' && kr('2026-07-16T06:45:00Z')?.eodConfirmed === false && kr('2026-07-16T06:59:00Z')?.eodConfirmed === false);
    check('P1533 KRX close is end-of-day confirmed from 16:00 KST and for earlier sessions', kr('2026-07-16T07:00:00Z')?.eodConfirmed === true && kr('2026-07-17T01:00:00Z')?.date === '2026-07-16' && kr('2026-07-17T01:00:00Z')?.eodConfirmed === true);
  }
  const offenders = [];
  const srcAi = fileURLToPath(new URL('../src/ai/', import.meta.url));
  (function walk(dir) {
    for (const entry of readdirSync(dir)) {
      const full = path.join(dir, entry);
      if (statSync(full).isDirectory()) walk(full);
      // The specifier is resolved, so src/domain/ai (reached as '../ai/' from a sibling folder) is not src/ai.
      else if (/\.m?js$/.test(entry) && [...readFileSync(full, 'utf8').matchAll(/^\s*(?:import|export)\b[^\n]*from\s+['"](\.[^'"]+)['"]/gm)].some((m) => path.resolve(path.dirname(full), m[1]).startsWith(srcAi))) offenders.push(path.relative(fileURLToPath(new URL('..', import.meta.url)), full));
    }
  })(fileURLToPath(new URL('../src/domain', import.meta.url)));
  check('P1533 src/domain must not import from src/ai (the domain layer sits below it)', offenders.length === 0, offenders);
}

// One holiday table. The briefing schedule derives its holiday rows from the registry (it kept a 2026-only copy); the
// classic shell has no copy (ci-architecture-contract-check refuses a calendar table or session clock in js/).
{
  const scheduleSource = readFileSync(new URL('../src/domain/briefing/schedule.js', import.meta.url), 'utf8');
  const { MARKET_HOLIDAY_NAMES } = await import('../src/domain/market/session/market-calendar.js');
  const { marketStructureEvents } = await import('../src/domain/briefing/schedule.js');
  check('P1735 the briefing schedule keeps no literal holiday table and reads the exchange registry', !/HOLIDAYS_20\d\d\s*=/.test(scheduleSource) && !/'20\d\d-\d\d-\d\d':\s*'[^']*(?:휴장|절|날)'/.test(scheduleSource) && /import \{[^}]*MARKET_CALENDAR_REGISTRY[^}]*\} from '\.\.\/market\/session\/market-calendar\.js'/.test(scheduleSource));
  for (const calendarKey of ['KRX', 'NYSE']) {
    const registered = new Set(Object.values(MARKET_CALENDAR_REGISTRY[calendarKey]).flatMap((calendar) => calendar.holidays));
    const names = Object.keys(MARKET_HOLIDAY_NAMES?.[calendarKey] || {});
    check(`P1735 ${calendarKey} holiday names only label registered closures`, names.length > 0 && names.every((date) => registered.has(date)), names.filter((date) => !registered.has(date)));
  }
  const yearTurn = marketStructureEvents({ fomcDecisions: [], nowMs: Date.parse('2026-12-29T00:00:00Z'), days: 7 }).map((row) => `${row.id}|${row.label}`);
  check('P1735 the briefing schedule shows the 2027 closures across the year turn (KRX and NYSE)', yearTurn.includes('krx-holiday-2026-12-31|한국 증시 휴장 (연말 휴장)') && yearTurn.includes('krx-holiday-2027-01-01|한국 증시 휴장 (신정)') && yearTurn.includes('nyse-holiday-2027-01-01|미국 증시 휴장 (신정)'), yearTurn);
  {
    // Thanksgiving week seen from the Korean morning of 11/26: the closure and the next day's 13:00 ET close are both told.
    const at = Date.parse('2026-11-26T01:00:00Z');
    const week = marketStructureEvents({ fomcDecisions: [], nowMs: at, days: 7 }).map((row) => `${row.id}|${row.label}|${new Date(row.atMs).toISOString()}`);
    check('v60.58 an NYSE early close is a schedule row on its own session day, with the close in Korean time', week.includes('nyse-early-close-2026-11-27|미국 증시 조기 마감, 11/28(토) 03:00 KST에 끝남|2026-11-27T14:30:00.000Z') && week.some((row) => row.startsWith('nyse-holiday-2026-11-26|')), week);
    const { sessionNotices, sessionNoticeText } = await import('../src/domain/market/session/session-notice.js');
    const said = sessionNoticeText(sessionNotices(at));
    check('v60.58 the session notice names the closure and the early close ahead of them', said === '미국 11/26 휴장(추수감사절)·11/27 조기 마감(현지 13:00)', said);
    check('v60.58 an ordinary week has no session notice', sessionNoticeText(sessionNotices(Date.parse('2026-11-10T01:00:00Z'))) === '', sessionNoticeText(sessionNotices(Date.parse('2026-11-10T01:00:00Z'))));
    const yearEnd = sessionNoticeText(sessionNotices(Date.parse('2026-12-24T01:00:00Z')));
    check('v60.58 both markets are named when both have one', yearEnd === '미국 12/24 조기 마감(현지 13:00)·12/25 휴장(성탄절), 한국 12/25 휴장(성탄절)', yearEnd);
  }
  const chuseok2027 = marketStructureEvents({ fomcDecisions: [], nowMs: Date.parse('2027-09-12T00:00:00Z'), days: 5 }).filter((row) => row.id.startsWith('krx-holiday-')).map((row) => row.id);
  // v60.85: the check states its own row (the 11/3 midterm left the registry after its 11/10 expiry); the three states
  // are the registry rules', never a live row's.
  const MIDTERM = { id: 'us-midterm-2026', kind: 'election', atKst: '2026-11-04T09:00:00+09:00', label: '미국 중간선거 (11/3, 동부 투표 마감)', why: 'fixture',
    source: '2 U.S.C. 7', reviewedAt: '2026-10-29', leadDays: 10, expiresAt: '2026-11-10', major: true, marketDate: '2026-11-03', storyTitle: '미국 중간선거', storyWhy: 'fixture' };
  const electionIds = (iso, days = 7) => marketStructureEvents({ fomcDecisions: [], nowMs: Date.parse(iso), days, registry: [MIDTERM] }).map((row) => row.id);
  const politics = electionIds('2026-10-24T02:00:00Z');
  const afterVote = electionIds('2026-10-29T00:00:00Z');
  const pastVote = electionIds('2026-11-04T07:00:00Z');
  check('v58.74 a scheduled election enters the schedule at its lead window and leaves it once the polls have closed', !politics.includes('us-midterm-2026') && afterVote.includes('us-midterm-2026') && !pastVote.includes('us-midterm-2026'), { politics, afterVote, pastVote });
  // The home schedule's 3-day window still lists the 11/3 midterm through its lead window;
  // an entry past its expiry is dropped and reported, and every entry carries its source and review date.
  const { scheduledEventProblems, activeScheduledEvents, SCHEDULED_EVENTS: eventRegistry } = await import('../src/domain/briefing/scheduled-events.js');
  // Entries are judged the day after the latest review in the registry (a review date is never later than "now").
  const registryReviewedMs = Math.max(...eventRegistry.map((event) => Date.parse(`${event.reviewedAt}T00:00:00+09:00`))) + 86400000;
  // v60.76: a hearing says whether it is public or closed, how far reports of it can be trusted and what to check, on the
  // briefing schedule and on 시장 상태's list; the list reads as one sequence up to the next rate decision.
  {
    const { buildBriefingSchedule } = await import('../src/domain/briefing/schedule.js');
    const { weekFrame, weekAhead, storyEventsOf } = await import('../src/domain/market/story/market-story.js');
    const at = Date.parse('2026-11-30T12:00:00Z');
    // The 12/1 closed interview left the registry once it expired (12/3); the fixture keeps the row as it was, so
    // these cases keep a closed hearing beside the public one.
    const CLOSED_HEARING = { id: 'nvda-house-interview-20261201', kind: 'hearing', access: 'closed', basis: 'report', clock: 'unknown',
      atKst: '2026-12-01T23:30:00+09:00', label: '엔비디아 젠슨 황, 하원 3개 위원회 비공개 조사 (12/1)',
      why: '중국향 AI 칩 수출통제 준수 조사. 12/2에는 엔비디아 법무 책임자가 같은 형식으로 출석',
      source: 'The Hill 2026-11-23, CNBC 2026-11-17 (press reports; no committee notice for a closed interview)', reviewedAt: '2026-11-30',
      leadDays: 4, expiresAt: '2026-12-03', major: true, topics: ['ai-semis', 'policy'], subjects: ['NVDA'],
      checks: ['위원회나 엔비디아의 공식 발표', '엔비디아 8-K 공시', '엔비디아와 반도체 지수의 그날 종가'],
      marketDate: '2026-12-01', storyTitle: '젠슨 황 하원 비공개 조사', storyWhy: '수출통제 조사의 첫 자리입니다. 새 규제나 중국 매출 제한으로 번지는지가 반도체 값에 걸려 있습니다.' };
    const registry = [CLOSED_HEARING, ...eventRegistry.filter((event) => event.id !== CLOSED_HEARING.id)];
    check('v60.86 an expired registry row is removed (the registry check warns from its expiry day)', !eventRegistry.some((event) => event.id === CLOSED_HEARING.id)
      && !scheduledEventProblems({ nowMs: Date.parse('2026-12-04T12:00:00Z') }).some((problem) => problem.level === 'warn' && /expired/.test(problem.reason))
      && scheduledEventProblems({ nowMs: Date.parse('2026-12-04T12:00:00Z'), registry }).some((problem) => problem.id === CLOSED_HEARING.id && /expired/.test(problem.reason)), {});
    const hearings = buildBriefingSchedule({ fomcDecisions: [], nowMs: at, days: 7, registry }).filter((row) => row.eventKind === 'hearing');
    const closed = hearings.find((row) => /비공개/.test(row.label)), open = hearings.find((row) => /공개 청문회/.test(row.label));
    check('v60.76 a hearing row names its access, the caution that follows from it and what to check; a day-only entry prints no clock', hearings.length === 2
      && /시각 미정/.test(closed?.when) && !/KST/.test(closed.when) && /보도 기준/.test(closed.caution) && /전언/.test(closed.caution) && closed.checks.length >= 2
      && open?.when === '12/4(금) 00:00 KST' && /원문/.test(open.caution) && !/전언|보도 기준/.test(open.caution) && open.checks.length >= 2
      && scheduledEventProblems({ nowMs: at, registry: [{ ...eventRegistry.find((event) => event.kind === 'hearing'), access: undefined }] }).some((problem) => problem.level === 'error'), { hearings });
    const story = { concentration: { kind: 'flat' }, rates: null, credit: null, moves: { ndx: { pct: 5.6 } } };
    const week = weekAhead({ story, nowMs: at, calendar: { earnings: [{ symbol: 'MRVL', date: '2026-12-01', hour: 'amc', indexWeight: 0.2, epsActual: null }] },
      events: [{ id: 'us-nfp', name: '고용보고서', date: '2026-12-04' }, { id: 'us-fed-rate', name: 'FOMC 회의', date: '2026-12-09' }], scheduled: storyEventsOf(registry) });
    const frame = weekFrame(week, story);
    const titles = week.map((item) => item.names || item.title);
    check('v60.76 the week-ahead list carries both hearings, the Marvell report with its own reason, the jobs report and the rate decision just past its window, as one sequence with its criteria',
      titles.join('|') === '젠슨 황 하원 비공개 조사|마벨|젠슨 황 상원 공개 청문회|고용보고서|FOMC 회의'
      && /전언/.test(week[0].caution) && /맞춤형 AI 칩/.test(week[1].why) && week.at(-1).fed === true && /고용 결과/.test(week.at(-1).why)
      // v60.85: the chain groups by the day the list prints — a timed event's KST day (the 12/3 10:00 ET hearing is 12/4 KST),
      // a report's Korean day (12/1 after the close is 12/2 morning in Korea).
      && frame.chain.join(' → ') === '12/1 젠슨 황 하원 비공개 조사 → 12/2 마벨 실적 → 12/4 젠슨 황 상원 공개 청문회 · 고용보고서 → 12/10 FOMC 회의'
      && frame.criteria.map((row) => row.label).join() === '청문회,실적,지표,FOMC' && /전언/.test(frame.criteria[0].text) && /3% 넘게 오른/.test(frame.conduct)
      && weekFrame(week.slice(3, 4), story) === null && !weekFrame(week.slice(3), { moves: { ndx: { pct: 1 } } }).criteria.some((row) => row.label === '청문회')
      && !/나스닥/.test(weekFrame(week.slice(3), { moves: { ndx: { pct: 1 } } }).conduct), { titles, frame });
  }
  const homeWindow = marketStructureEvents({ fomcDecisions: [], nowMs: Date.parse('2026-10-29T13:00:00Z'), days: 3, registry: [MIDTERM] }).filter((row) => row.id === 'us-midterm-2026');
  const expired = activeScheduledEvents({ nowMs: Date.parse('2026-11-11T00:00:00Z'), days: 30, registry: [{ id: 'x', atKst: '2026-11-12T00:00:00+09:00', expiresAt: '2026-11-10', source: 's', reviewedAt: '2026-10-29' }] });
  check('v59.42 a major registered event shows through its lead window and expires', homeWindow.length === 1 && homeWindow[0].major === true && expired.length === 0
    && !scheduledEventProblems({ nowMs: registryReviewedMs }).some((problem) => problem.level === 'error')
    && scheduledEventProblems({ nowMs: Date.parse('2026-11-11T00:00:00Z'), registry: [MIDTERM] }).some((problem) => problem.id === 'us-midterm-2026' && problem.level === 'warn'), { homeWindow, expired });
  for (const problem of scheduledEventProblems()) if (problem.level === 'warn') console.warn(`[scheduled-events] ${problem.id}: ${problem.reason}`);
  // The shared clock functions against an Intl-based schedule oracle every 10 minutes from
  // 10/24 to 11/30 (US DST end 11/1, KRX exam-day 10:00-16:30 on 11/19, Thanksgiving and its 13:00 close). Two broken
  // copies — a fixed EDT offset and a KR close without the 30-minute grace — must be caught, or the oracle proves nothing.
  {
    const { sweepMarketClocks } = await import('./lib/market-clock-sweep.mjs');
    const calendar = await import('../src/domain/market/session/market-calendar.js');
    const clock = await import('../src/domain/market/session/session-bridge.js');
    const sweep = sweepMarketClocks({ calendar, clock });
    check('v59.50 shared market clocks match the schedule oracle (10/24-11/30, 10-minute steps)', sweep.checked > 40000 && sweep.mismatches.length === 0, { checked: sweep.checked, first: sweep.mismatches.slice(0, 4) });
    const fixedEdt = { ...calendar, latestCompletedUsSession: (now, options) => {
      const got = calendar.latestCompletedUsSession(now, options);
      return got && { ...got, closeMs: Date.parse(`${got.date}T16:00:00-04:00`) };
    } };
    const noGrace = { ...calendar, latestCompletedKrSession: (now) => {
      const got = calendar.latestCompletedKrSession(now);
      return got && { ...got, eodConfirmed: true };
    } };
    const caught = (broken) => sweepMarketClocks({ calendar: broken, clock, stepMinutes: 30 }).mismatches.length > 0;
    check('v59.50 the clock sweep catches a fixed-offset US close and a KR close without its grace', caught(fixedEdt) && caught(noGrace));
    // 브리핑 kicker (live 12/1 22:00 KST read "11/30(월) · 미국 프리마켓"): a phase of a later New York day carries that day
    // and the title reads as the close; a phase of the title's own day stays undated.
    const { briefingKicker } = await import('../src/domain/briefing/briefing-report.js');
    const kick = (iso, close) => briefingKicker(clock.marketClock(Date.parse(iso)).us, close);
    const kicks = {
      pre: kick('2026-12-01T13:00:00Z', '2026-11-30'), regular: kick('2026-12-01T15:00:00Z', '2026-11-30'),
      postSame: kick('2026-12-01T22:00:00Z', '2026-12-01'), postLag: kick('2026-12-01T22:00:00Z', '2026-11-30'),
      afterClose: kick('2026-12-02T02:00:00Z', '2026-12-01'), beforeOpen: kick('2026-12-02T06:00:00Z', '2026-12-01'),
      weekend: kick('2026-11-29T03:00:00Z', '2026-11-27'), holiday: kick('2026-11-26T15:00:00Z', '2026-11-25'), noClose: kick('2026-12-01T13:00:00Z', null)
    };
    check('v60.85 the briefing kicker dates a US phase by its own session when it is not the title close',
      kicks.pre === ' 종가 기준 · 12/1(화) 미국 프리마켓' && kicks.regular === ' 종가 기준 · 12/1(화) 미국 정규장'
      && kicks.postSame === ' · 미국 애프터마켓' && kicks.postLag === ' 종가 기준 · 12/1(화) 미국 애프터마켓'
      && kicks.afterClose === ' · 미국 정규장 마감 후' && kicks.beforeOpen === ' 종가 기준 · 12/2(수) 미국 정규장 시작 전'
      // v60.86: a closed New York day keeps the title close as the dated basis (" 종가 기준") but is not itself dated by its
      // US date — "12/6(일) 미국 주말 휴장" read on Monday morning in Korea named a day the reader had already passed.
      && kicks.weekend === ' 종가 기준 · 미국 주말 휴장' && kicks.holiday === ' 종가 기준 · 미국 휴장일' && kicks.noClose === ' · 미국 프리마켓', kicks);
  }
  // v60.85 won link (오늘 › 한국 원인 후보, 12/1): a 21:51 KST quote "explained" the 15:30 close, and won strength with KOSPI
  // up below the 0.5% rule read "같은 방향의 압력으로 읽히지 않습니다". Every Korea side × won direction × size has a true sentence.
  {
    const { wonLink, koreaLinks, BRIDGE_RULES } = await import('../src/domain/market/session/session-bridge.js');
    const wrong = [];
    for (const krSide of [-1, 0, 1]) for (const fx of [0.8, 0.4, 0.1, -0.1, -0.4, -0.8]) {
      const { verdict, text } = wonLink(krSide, fx);
      const same = (krSide === 1 && fx < 0) || (krSide === -1 && fx > 0);
      const want = krSide === 0 ? ['unknown', /한국 변화가 작아/] : Math.abs(fx) < BRIDGE_RULES.fxFlatPct ? ['against', /거의 그대로/]
        : !same ? ['against', /반대 방향/] : Math.abs(fx) >= BRIDGE_RULES.fxPct ? ['supports', /함께 나와/] : ['unknown', new RegExp(`같은 방향이지만 ${BRIDGE_RULES.fxPct}% 미만`)];
      const wonWord = /원화 (강세|약세)/.exec(text)?.[1];
      if (verdict !== want[0] || !want[1].test(text) || (wonWord && wonWord !== (fx < 0 ? '강세' : '약세'))) wrong.push({ krSide, fx, verdict, text });
    }
    check('v60.85 the won link prints a true sentence for every Korea side × won direction × size', wrong.length === 0, wrong);
    const at = (usdkrwAt) => koreaLinks({ kospi: { change: 1.21, observedAt: '2026-12-01T06:35:00Z' }, usdkrw: { value: 1326.7, change: -0.36, observedAt: usdkrwAt } }).some((link) => link.id === 'fx');
    check('v60.85 a won reading after the Korean close is not a cause of that session', !at('2026-12-01T12:51:00Z') && at('2026-12-01T06:00:00Z') && !at('2026-11-30T06:00:00Z'));
  }
  check('P1735 2027 KRX holidays come from the registry (Chuseok 9/14-16)', JSON.stringify(chuseok2027) === JSON.stringify(['krx-holiday-2027-09-14', 'krx-holiday-2027-09-15', 'krx-holiday-2027-09-16']), chuseok2027);
}

// Domain code takes the time from its caller, so a check can move every domain answer to any date. A clock read is allowed
// only as a parameter default of an exported function, or as the fallback when the caller's now/nowMs/asOfMs is missing.
{
  const { readdirSync, statSync } = await import('node:fs');
  const path = await import('node:path');
  const { fileURLToPath } = await import('node:url');
  const repo = fileURLToPath(new URL('..', import.meta.url));
  const SKIPPED = {
    'src/domain/briefing/macro-releases.js': 'the root wrapper passes { nowMs: Date.now(), ...options }; the briefing files belong to another change'
  };
  const blankCode = (source) => {
    let out = '';
    let prev = '';
    for (let i = 0; i < source.length;) {
      const c = source[i];
      const two = source.slice(i, i + 2);
      const blankTo = (end) => { out += source.slice(i, end).replace(/[^\n]/g, ' '); i = end; };
      if (two === '//') { const end = source.indexOf('\n', i); blankTo(end < 0 ? source.length : end); continue; }
      if (two === '/*') { const end = source.indexOf('*/', i + 2); blankTo(end < 0 ? source.length : end + 2); continue; }
      if (c === '\'' || c === '"' || (c === '/' && /^$|[(,=:[!&|?{};]/.test(prev))) {
        let j = i + 1;
        let cls = false;
        while (j < source.length && source[j] !== '\n') {
          if (source[j] === '\\') { j += 2; continue; }
          if (c === '/' && source[j] === '[') cls = true;
          else if (c === '/' && source[j] === ']') cls = false;
          else if (source[j] === c && !cls) break;
          j += 1;
        }
        blankTo(j + 1);
        prev = c;
        continue;
      }
      out += c;
      if (!/\s/.test(c)) prev = c;
      i += 1;
    }
    return out;
  };
  const clockReads = (source) => {
    const code = blankCode(source);
    const found = [];
    for (const match of code.matchAll(/\bDate\.now\(\)|\bnew Date\(\)/g)) {
      const before = code.slice(0, match.index);
      const line = before.slice(before.lastIndexOf('\n') + 1);
      if (/\b(?:now|nowMs|asOfMs)\b/.test(line) && (/(?:\?\?|\|\|)\s*\(?\s*$/.test(line) || (/:\s*$/.test(line) && line.replace(/\?\?|\?\./g, '').includes('?')))) continue;
      const fn = [...before.matchAll(/(\bexport\s+)?\bfunction\s*[\w$]*\s*\(/g)].at(-1);
      let depth = 0;
      let inParams = !!fn;
      if (fn) for (const ch of before.slice(fn.index + fn[0].length - 1)) {
        depth += ch === '(' ? 1 : ch === ')' ? -1 : 0;
        if (depth === 0) { inParams = false; break; }
      }
      if (fn?.[1] && inParams) continue;
      found.push(`${before.split('\n').length}: ${source.split('\n')[before.split('\n').length - 1].trim().slice(0, 120)}`);
    }
    return found;
  };
  check('v60.51 domain clock rule: the scanner tells a helper\'s own read from an entry default and a caller fallback',
    clockReads('export function a({ now = Date.now() } = {}) { return b(now); }\nfunction b(now) { return now ?? Date.now(); }\nexport function c(x, nowMs = Date.now()) { return x; }').length === 0
      && clockReads('export function a() { return b(); }\nfunction b(now = Date.now()) { return now; }').length === 1
      && clockReads('export function a(x) { const t = Date.now(); // Date.now()\n  return { at: new Date().toISOString(), re: /Date.now()/, age: Math.round((Date.now() - x)) }; }').length === 3);
  const offenders = [];
  (function walk(dir) {
    for (const entry of readdirSync(dir)) {
      const full = path.join(dir, entry);
      const rel = path.relative(repo, full).replaceAll('\\', '/');
      if (statSync(full).isDirectory()) walk(full);
      else if (/\.m?js$/.test(entry) && !Object.keys(SKIPPED).some((prefix) => rel.startsWith(prefix))) offenders.push(...clockReads(readFileSync(full, 'utf8')).map((hit) => `${rel}:${hit}`));
    }
  })(path.join(repo, 'src/domain'));
  check('v60.51 domain clock rule: no src/domain function reads the clock except as an exported entry default or a missing-now fallback', offenders.length === 0, offenders);
}

if (errors.length) { errors.forEach(error => console.error(' - ' + error)); process.exit(1); }
console.log('Market session contract check OK: NYSE/KRX adapters, DST/holiday/half-day/weekend fixtures, and unknown fail-closed state passed.');
