import {expect,it} from 'vitest';
import {TREND_TOPICS,matchesNewsTopic} from './news-topics';

it('finds the same rates topic from the headline or summary without matching an unrelated publisher', () => {
  const rates = TREND_TOPICS.find(t => t.query === '연준')!;
  expect(matchesNewsTopic(rates,{headline:'FOMC minutes'})).toBe(true);
  expect(matchesNewsTopic(rates,{headline:'증시',summaryLines:['파월 발언']})).toBe(true);
  expect(matchesNewsTopic(rates,{headline:'증시'})).toBe(false);
});