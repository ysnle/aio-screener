import { describe, expect, it } from 'vitest';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { IsoDaySchema, CalendarEventSchema } from '@aio/contracts';
import { buildCalendarAhead } from './convert-v1';

const root = fileURLToPath(new URL('../../../../content/calendar/', import.meta.url));
const requireFixture = createRequire(import.meta.url);
const { buildMacroCalendarPayload, resolveFomcSchedule } = requireFixture('../../../../scripts/lib/official-calendars.mjs');
const fed = ['01-27', '03-17', '04-28', '06-09', '07-28', '09-15', '11-17'].map(d => '2027-' + d);
const bok = ['01-14', '02-25', '04-09', '05-27', '07-15', '08-26', '10-15', '11-25'].map(d => '2027-' + d);
const stability = ['03-25', '06-23', '09-23', '12-23'].map(d => '2027-' + d);
const strategy = '2027-10-27';
const panel = [...fed, strategy].sort().map(date => ({
  date, calendarId: 'us-fomc', source: 'fed-official',
  startDate: new Date(Date.parse(date) - 86400000).toISOString().slice(0, 10),
  sep: ['03', '06', '09', '11'].includes(date.slice(5, 7)),
}));
const project = (session: string, macroCalendar: Parameters<typeof buildCalendarAhead>[0]['macroCalendar'], annual: boolean) =>
  buildCalendarAhead({ session: IsoDaySchema.parse(session), macroCalendar, staticCalendarDir: annual ? root : root + '/absent',
    earningsCalendar: null, scenarioState: null, marketDay: null, extendedSymbols: new Set(), macroObj: {}, knownSymbols: new Set() }).map(e => CalendarEventSchema.parse(e));

describe('2027 policy decisions, local dates only', () => {
  for (const session of ['2027-01-04', '2027-10-01']) {
    for (const mode of ['generated', 'static', 'mixed']) {
      it(session + ' ' + mode, async () => {
        const nowMs = Date.parse(session + 'T12:00:00Z');
        const previous = { events: panel, meta: { fomcCheckedAt: new Date(nowMs).toISOString(), fomcStatus: 'ok' } };
        const original = JSON.stringify(previous);
        const fomc = await resolveFomcSchedule({ previous, nowMs });
        const generated = buildMacroCalendarPayload({ nowMs, fomc });
        expect(generated.schedules['us-fomc']).toEqual(fed);
        expect(generated.schedules['us-fed-rate']).toEqual(fed);
        expect(generated.events.find((e: { date: string }) => e.date === strategy).calendarId).toBe('us-fomc-strategy');
        const result = project(session, mode === 'static' ? null : generated, mode !== 'generated');
        const dates = (market: string) => result.filter(e => e.market === market && e.kind === 'central_bank').map(e => e.date);
        expect(dates('US')).toEqual(fed.filter(d => d >= session));
        expect(dates('KR')).toEqual(bok.filter(d => d >= session));
        expect(result.filter(e => e.market === 'US' && e.kind === 'central_bank').every(e => e.title.includes('잠정'))).toBe(true);
        expect(result.every(e => e.actual == null)).toBe(true);
        expect(JSON.stringify(previous)).toBe(original);
      });
    }
  }

  it('blocks legacy aliases, stability dates and cancelled decisions without writing back', () => {
    const schedules = { 'us-fed-rate': [...fed, strategy, '2027-12-08'], 'kr-bok': [...bok, ...stability] };
    const manual = { lastRelease: '2026-12-09', actual: 'manual', date: '2026-12-09', calendarId: 'us-fomc' };
    const old = { schedules, events: [...panel, manual] };
    const original = JSON.stringify(old);
    for (const annual of [true, false]) {
      const events = project('2027-10-01', old, annual).filter(e => e.kind === 'central_bank');
      expect(events.map(e => e.date)).toEqual(['2027-10-15', '2027-11-17', '2027-11-25']);
    }
    expect(JSON.stringify(old)).toBe(original);
  });
});
