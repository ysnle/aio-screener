import {expect, it} from 'vitest';
import {compileKoreanQueryToRules as compile} from './screener-presets';

it('requires the market currency and rejects partial currency matches', () => {
  expect(compile('시총 1조원 이상 RSI 50 이하', 'US').rules).toEqual([]);
  expect(compile('시총 1억 달러 이상', 'KR').rules).toEqual([]);
  expect(compile('시총 1조원 이상', 'KR').rules[0]?.min).toBe(1e12);
  expect(compile('시총 1억 달러 이상', 'US').rules[0]?.min).toBe(1e8);
});
