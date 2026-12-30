import { expect, it } from 'vitest';
import { aiScreen } from './ai-screen';

it('selects a distinct question for every public tab without raw private parameters', () => {
  const cases = {
    stock: ['overview', 'financials', 'chart', 'thesis'],
    portfolio: ['holdings', 'journal', 'theses'],
    market: ['regime', 'macro', 'themes', 'indices', 'sentiment', 'breadth'],
    library: ['masters', 'glossary', 'atlas', 'principles', 'outlooks'],
    today: ['summary', 'news'],
    screener: ['results'],
  } as const;
  for (const k of Object.keys(cases) as (keyof typeof cases)[]) {
    const questions = new Set<string>();
    for (const tab of cases[k]) {
      const screen = aiScreen(k, '?tab=' + tab + '&view=' + tab + '&own=held&q=SECRET&manager=SECRET&preset=SECRET', []);
      expect(screen.description).not.toMatch(/SECRET|held/);
      questions.add(screen.question);
    }
    expect(questions.size).toBe(cases[k].length);
  }
  expect(aiScreen('market', '?tab=macro&reading=fxbond', []).label).toBe('환율·채권');
  expect(aiScreen('market', '?tab=themes&sub=ai-chain', []).label).toBe('AI 공급망');
  expect(aiScreen('market', '?tab=themes&sub=korea', []).label).toBe('한국 테마');
  expect(aiScreen('market', '?tab=macro', []).description).not.toBe(aiScreen('market', '?tab=macro&reading=fxbond', []).description);
  expect(aiScreen('screener', '?market=KR', []).description).not.toBe(aiScreen('screener', '?market=US', []).description);
  expect(aiScreen('today', '?focus=calendar', []).label).toBe('주간 일정');
});
