import { describe, expect, it } from 'vitest';
import { asIsoDay } from '@aio/contracts';
import {
  countTradingSessionsBetween,
  ftdRallyDayCount,
  krxSessionPhase,
  latestCompletedKrSession,
  latestCompletedUsSession,
  openSessionDatesBetween,
  resolveMarketCalendarSession,
  sessionLagGrade,
  usSessionPhase,
  type IndexBarForFtd,
} from './sessions';

describe('exchange calendars & session resolution', () => {
  it('resolves NYSE holidays, half days, and fails closed on unknown years', () => {
    const thanksgiving = resolveMarketCalendarSession('US', '2026-11-26');
    expect(thanksgiving.status).toBe('closed');
    if (thanksgiving.status === 'closed') expect(thanksgiving.reason).toBe('holiday');

    const blackFriday = resolveMarketCalendarSession('US', '2026-11-27');
    expect(blackFriday.status).toBe('open');
    if (blackFriday.status === 'open') {
      expect(blackFriday.halfDay).toBe(true);
      expect(blackFriday.close).toBe('13:00');
    }

    const unregistered = resolveMarketCalendarSession('US', '2030-06-03');
    expect(unregistered.status).toBe('unknown');

    // Leap-year holiday & 2028 early close
    expect(resolveMarketCalendarSession('US', '2024-03-29').status).toBe('closed'); // Good Friday 2024
    const july3_2028 = resolveMarketCalendarSession('US', '2028-07-03');
    expect(july3_2028.status).toBe('open');
    if (july3_2028.status === 'open') expect(july3_2028.halfDay).toBe(true);
  });

  it('resolves KRX holidays, CSAT special hours, and fails closed on unregistered years', () => {
    expect(resolveMarketCalendarSession('KR', '2026-09-24').status).toBe('closed'); // Chuseok
    const csat = resolveMarketCalendarSession('KR', '2026-11-19');
    expect(csat.status).toBe('open');
    if (csat.status === 'open') {
      expect(csat.specialSession).toBe(true);
      expect(csat.open).toBe('10:00');
      expect(csat.close).toBe('16:30');
    }
    expect(resolveMarketCalendarSession('KR', '2028-01-03').status).toBe('unknown');
  });

  it('computes latest completed session respecting in-session and KRX grace', () => {
    // 2026-12-18 15:00 EST (20:00 UTC) -> Friday regular session still in progress -> previous is 2026-12-17
    const inSession = Date.parse('2026-12-18T20:00:00Z');
    const usDuring = latestCompletedUsSession(inSession);
    expect(usDuring?.date).toBe('2026-12-17');
    expect(usDuring?.inSession).toBe(true);
    expect(usSessionPhase(inSession)).toBe('open');

    // 2026-12-18 16:05 EST (21:05 UTC) -> Friday close completed
    const afterClose = Date.parse('2026-12-18T21:05:00Z');
    const usAfter = latestCompletedUsSession(afterClose);
    expect(usAfter?.date).toBe('2026-12-18');
    expect(usAfter?.inSession).toBe(false);
    expect(usSessionPhase(afterClose)).toBe('after');

    // KRX 2026-12-18 15:40 KST (06:40 UTC): closed, EOD confirmation grace (30m) not elapsed yet
    const krGrace = Date.parse('2026-12-18T06:40:00Z');
    const krInfo1 = latestCompletedKrSession(krGrace);
    expect(krInfo1?.date).toBe('2026-12-18');
    expect(krInfo1?.eodConfirmed).toBe(false);
    expect(krxSessionPhase(krGrace)).toBe('after');

    // KRX 2026-12-18 16:05 KST (07:05 UTC): EOD confirmed
    const krConfirmed = latestCompletedKrSession(Date.parse('2026-12-18T07:05:00Z'));
    expect(krConfirmed?.eodConfirmed).toBe(true);
  });

  it('counts open trading sessions skipping weekends and holidays', () => {
    // 2026-11-25 (Wed) -> 2026-11-27 (Fri): Thu 11-26 is Thanksgiving, so only Fri 11-27 = 1 session
    expect(countTradingSessionsBetween('2026-11-25', '2026-11-27', 'US')).toBe(1);
    // 2026-11-25 -> 2026-11-30 (Mon): Fri 11-27 + Mon 11-30 = 2 sessions
    expect(openSessionDatesBetween('2026-11-25', '2026-11-30', { market: 'US' })).toEqual([
      '2026-11-27',
      '2026-11-30',
    ]);
  });

  it('grades session lag and rejects future dates as invalid', () => {
    const now = Date.parse('2026-12-18T22:00:00Z');
    expect(sessionLagGrade('US', '2026-12-18', now)).toBe('current');
    expect(sessionLagGrade('US', '2026-12-17', now)).toBe('current'); // within 12h grace
    expect(sessionLagGrade('US', '2026-12-15', now)).toBe('stale');
    expect(sessionLagGrade('US', '2026-12-21', now)).toBe('invalid');
  });
});

describe('ftdRallyDayCount (rally-attempt.v2)', () => {
  function makeBars(closes: number[], volumes: number[], startDate = '2026-11-02'): IndexBarForFtd[] {
    const dates = openSessionDatesBetween('2026-10-30', '2026-12-30', { market: 'US' });
    const startIdx = Math.max(0, dates.indexOf(asIsoDay(startDate)!));
    return closes.map((close, idx) => ({
      date: dates[startIdx + idx] ?? asIsoDay('2026-12-18')!,
      close,
      volume: volumes[idx] ?? 1000,
    }));
  }

  it('counts low as Day 0, next session as Day 1, forbids FTD before Day 4, and confirms on Day 4+ with higher volume', () => {
    // High 100 -> drop to 93 (-7% <= -6%) sets Day 0
    const bars = makeBars(
      [100, 99, 98, 93, 94.5, 94.0, 96.0, 97.5, 96.5, 92.5],
      [100, 100, 100, 150, 200, 180, 220, 250, 200, 300],
    );
    const pts = ftdRallyDayCount(bars);

    // Index 3: close 93 -> Day 0 (attempt starts)
    expect(pts[3]?.phase).toBe('attempt');
    expect(pts[3]?.day).toBe(0);
    expect(pts[3]?.followThrough).toBe(false);

    // Index 4: +1.6% on higher volume, but Day 1 < minDay(4) -> NO FTD
    expect(pts[4]?.phase).toBe('attempt');
    expect(pts[4]?.day).toBe(1);
    expect(pts[4]?.followThrough).toBe(false);

    // Index 6: Day 3, +2.13% on higher volume -> still < minDay(4) -> NO FTD
    expect(pts[6]?.phase).toBe('attempt');
    expect(pts[6]?.day).toBe(3);
    expect(pts[6]?.followThrough).toBe(false);

    // Index 7: Day 4, +1.56% (>=1.25%) on volume 250 > 220 -> CONFIRMED FTD!
    expect(pts[7]?.phase).toBe('confirmed');
    expect(pts[7]?.day).toBe(4);
    expect(pts[7]?.followThrough).toBe(true);
    expect(pts[7]?.eroded).toBe(false);

    // Index 9: close 92.5 < Day 0 low 93 -> FTD FAILED, restarts at Day 0
    expect(pts[9]?.failed).toBe(true);
    expect(pts[9]?.phase).toBe('attempt');
    expect(pts[9]?.day).toBe(0);
  });

  it('requires volume strictly greater than prior session and tracks eroded gain', () => {
    const bars = makeBars(
      [100, 93, 93.2, 93.3, 93.5, 95.0, 93.4],
      [100, 150, 100, 100, 200, 200, 180], // Day 4 vol === prevVol (200 === 200) -> no FTD
    );
    const ptsNoVol = ftdRallyDayCount(bars);
    expect(ptsNoVol[5]?.followThrough).toBe(false);
    expect(ptsNoVol[5]?.phase).toBe('attempt');

    // Now give Day 4 volume 201 > 200 -> FTD confirms; Day 5 closes 93.4 < pre-FTD close 93.5 (while >= low 93) -> eroded!
    const barsWithVol = makeBars(
      [100, 93, 93.2, 93.3, 93.5, 95.0, 93.4],
      [100, 150, 100, 100, 200, 201, 180],
    );
    const pts = ftdRallyDayCount(barsWithVol);
    expect(pts[5]?.followThrough).toBe(true);
    expect(pts[6]?.phase).toBe('confirmed');
    expect(pts[6]?.eroded).toBe(true);
  });

  it('rejects weekend/holiday and in-progress dates in sessionLagGrade and ignores null bars in FTD count', () => {
    // 2026-12-18 15:00 EST (US regular session still open): latest completed is 2026-12-17, so 2026-12-18 is invalid!
    const inSession = Date.parse('2026-12-18T20:00:00Z');
    expect(sessionLagGrade('US', '2026-12-18', inSession)).toBe('invalid');
    // Saturday 2026-12-19 is a closed exchange day -> invalid
    expect(sessionLagGrade('US', '2026-12-19', Date.parse('2026-12-20T12:00:00Z'))).toBe('invalid');
    // Unregistered year weekend is still deterministically closed
    expect(resolveMarketCalendarSession('US', '2030-06-01').status).toBe('closed');

    // Null-close bars inside rally must NOT advance rally Day count
    const dates = openSessionDatesBetween('2026-11-01', '2026-11-20', { market: 'US' });
    const barsWithNull: IndexBarForFtd[] = [
      { date: dates[0]!, close: 100, volume: 100 },
      { date: dates[1]!, close: 93, volume: 150 }, // Day 0
      { date: dates[2]!, close: null, volume: null }, // missing bar -> must NOT increment day!
      { date: dates[3]!, close: 93.5, volume: 120 }, // Day 1
      { date: dates[4]!, close: 94.0, volume: 130 }, // Day 2
      { date: dates[5]!, close: 96.0, volume: 200 }, // Day 3 (+2.1% on higher vol, still < Day 4!)
      { date: dates[6]!, close: 98.0, volume: 250 }, // Day 4 -> FTD!
    ];
    const pts = ftdRallyDayCount(barsWithNull);
    expect(pts[5]?.day).toBe(3);
    expect(pts[5]?.followThrough).toBe(false);
    expect(pts[6]?.day).toBe(4);
    expect(pts[6]?.followThrough).toBe(true);
  });
});
