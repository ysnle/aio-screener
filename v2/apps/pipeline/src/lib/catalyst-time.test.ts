import { expect, it } from 'vitest';
import { CatalystItemSchema } from '@aio/contracts';
import { catalystTime } from './catalyst-time';

it('preserves publication time through the JSON contract, separate from the reported event', () => {
  const article = catalystTime({ publishedAt: '2026-12-19T08:53:28Z', eventTime: '2026-12-18T21:00:00Z' }, 'article');
  const item = CatalystItemSchema.parse(JSON.parse(JSON.stringify({
    id: 'wire', headline: '테크 공포·연준 전망에 미 주식 하락', category: 'equity', source: 'WSJ',
    rank: 3, tier: 'lead', symbols: [], verified: true, ...article,
  })));
  expect(item.publishedAt).toBe('2026-12-19T08:53:28.000Z');
  expect(item.timeBasis).toBe('article');
  expect(catalystTime({ pubDate: 'Fri, 18 Dec 2026 20:22:55 GMT' }, 'article').publishedAt)
    .toBe('2026-12-18T20:22:55.000Z');
  expect(catalystTime({ at: item.publishedAt }, 'ledger').timeBasis).toBe('record');
});

it('does not turn a scheduled, date-only or invalid time into a publication', () => {
  for (const publishedAt of [null, '2026-12-18', '2026-12-18T16:00', 'invalid']) {
    expect(catalystTime({ publishedAt }, 'article').publishedAt).toBeNull();
  }
  expect(catalystTime({ dateOnly: true, at: '2026-12-17T00:00:00Z' }, 'ledger').publishedAt).toBeNull();
  const estimate = { publishedBasis: 'calendar-session', publishedAt: '2026-12-17T13:00:00Z' };
  expect(catalystTime(estimate, 'filing').publishedAt).toBeNull();
  expect(catalystTime({ ...estimate, secAcceptedAt: '2026-12-17T21:02:00Z' }, 'filing'))
    .toEqual({ timeBasis: 'sec-acceptance', publishedAt: '2026-12-17T21:02:00.000Z' });
});
