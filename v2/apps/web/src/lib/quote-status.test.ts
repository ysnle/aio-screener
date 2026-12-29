import { expect, it } from 'vitest';
import { IsoDaySchema } from '@aio/contracts';
import { atReadTime } from '@aio/domain';
import { quoteStatus } from './quote-status';

it('does not reject a dated Asian reference against the previous US session', () => {
  const date = IsoDaySchema.parse('2026-12-29');
  const now = Date.parse('2026-12-29T10:00:00Z');
  expect(atReadTime('fresh', date, now, 'US')).toBe('missing');
  for (const symbol of ['2454.TW', '8035.T']) {
    expect(quoteStatus('fresh', date, now, 'US', { symbol, price: 50 })).toBe('reference');
    expect(quoteStatus('missing', date, now, 'US', { symbol, price: 50 })).toBe('missing');
    expect(quoteStatus('fresh', date, now, 'US', { symbol, price: null })).toBe('missing');
    expect(quoteStatus('fresh', date, now - 86400000, 'US', { symbol, price: 50 })).toBe('missing');
  }
  expect(quoteStatus('fresh', date, now, 'US', { symbol: 'TSM', price: 50 })).toBe('missing');
  expect(quoteStatus('fresh', date, now, 'KR', { symbol: '005930.KS', price: 20 })).toBe(atReadTime('fresh', date, now, 'KR'));
});
