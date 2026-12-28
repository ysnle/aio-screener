import { describe, expect, it } from 'vitest';
import type { CalendarEvent, IsoDay } from '@aio/contracts';
import { releaseDayKst, upcomingHighlights } from './brief-calendar';

describe('calendar release days', () => {
  it('retains an overnight US release on the correct Korean day across the year boundary', () => {
    const event: CalendarEvent = { id: 'minutes', market: 'US', kind: 'macro', date: '2026-12-31' as IsoDay,
      title: '의사록', importance: 'high', timeKst: '익일 04:00 KST' };
    expect(releaseDayKst(event)).toBe('2027-01-01');
    expect(upcomingHighlights([event], '2027-01-01' as IsoDay)).toEqual([event]);
    expect(upcomingHighlights([event], '2027-01-02' as IsoDay)).toEqual([]);
  });
});
