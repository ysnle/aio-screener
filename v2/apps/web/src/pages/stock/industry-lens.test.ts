import { expect, it } from 'vitest';
import { industryLens } from './industry-lens';

it('uses specific disclosures ahead of broad groups and leaves unknowns unclassified', () => {
  expect(industryLens('3674')?.[0]).toBe('반도체');
  expect(industryLens('7372')?.[0]).toBe('소프트웨어·데이터');
  expect(industryLens('6770')?.[0]).toBe('합병·투자 구조 확인');
  expect(industryLens('6021')?.[0]).toBe('은행');
  expect(industryLens(null, '반도체 제조업')?.[0]).toBe('반도체');
  expect(industryLens('4832')?.[0]).toBe('방송');
  expect(industryLens('4932')).toBeUndefined();
  expect(industryLens('3561')?.[0]).toBe('산업 기계');
  expect(industryLens('7830')?.[0]).toBe('영화관');
  expect(industryLens('8734')?.[0]).toBe('시험·검사');
  expect(industryLens('60')).toBeUndefined();
  expect(industryLens('9999')).toBeUndefined();
  expect(industryLens(null, '미분류')).toBeUndefined();
});
