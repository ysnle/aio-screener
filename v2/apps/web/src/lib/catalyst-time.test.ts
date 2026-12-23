import { expect, it } from 'vitest';
import { IsoTimestampSchema } from '@aio/contracts';
import { catalystLabel } from './catalyst-time';

const article = (value: string) => catalystLabel({ timeBasis: 'article', publishedAt: IsoTimestampSchema.parse(value) });

it('separates a falling-market headline from the later regular close and weekend reports', () => {
  expect(article('2026-12-18T20:22:55Z')).toContain('2026-12-18 15:22 뉴욕 · 정규장 중');
  expect(article('2026-12-19T08:53:28Z')).toContain('2026-12-19 03:53 뉴욕 · 미국 휴장일');
  expect(article('2026-12-19T00:45:00Z')).toContain('2026-12-18 19:45 뉴욕 · 장 마감 후');
  expect(article('2026-07-06T20:01:00Z')).toContain('장 마감 후');
  expect(article('2026-12-24T18:01:00Z')).toContain('장 마감 후');
  expect(article('2026-12-18T21:00:00Z')).toContain('마감 시각');
  expect(catalystLabel({ publishedAt: IsoTimestampSchema.parse('2026-12-18T21:00:00Z') })).toBe('시각 미확정');
  expect(catalystLabel({ publishedAt: null, timeBasis: 'unknown' })).toBe('시각 미확정');
});

it('labels MU 12/17 +7.24% as a close preceding the 21:02 UTC SEC receipt', () => {
  const receipt = (value: string) => catalystLabel({ timeBasis: 'sec-acceptance', publishedAt: IsoTimestampSchema.parse(value) });
  expect(receipt('2026-12-17T21:02:00Z')).toBe('SEC 접수 2026-12-17 16:02 뉴욕 · 장 마감 후 · 당일 종가는 접수 전');
  expect(receipt('2026-12-17T20:59:00Z')).not.toContain('접수 전');
  expect(receipt('2026-12-17T21:00:00Z')).not.toContain('접수 전');
});

it('formats Korean market headlines in KST Seoul wall clock with KRX session status', () => {
  const kr = (value: string) =>
    catalystLabel({ timeBasis: 'article', publishedAt: IsoTimestampSchema.parse(value), market: 'KR' });
  expect(kr('2026-12-23T00:56:00Z')).toBe('기사 발행 2026-12-23 09:56 서울 · 정규장 중');
  expect(kr('2026-12-23T06:35:00Z')).toBe('기사 발행 2026-12-23 15:35 서울 · 장 마감 후');
  expect(kr('2026-12-25T01:00:00Z')).toBe('기사 발행 2026-12-25 10:00 서울 · 한국 휴장일');
});
