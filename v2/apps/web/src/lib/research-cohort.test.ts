import { describe, expect, it } from 'vitest';
import {
  normalizeCohortSymbols,
  resolveCohortPosition,
  useResearchCohortStore,
} from './research-cohort';

describe('research-cohort', () => {
  it('deduplicates, uppercases, and caps symbols cleanly', () => {
    expect(normalizeCohortSymbols([' nvda ', 'MSFT', 'nvda', '', 'avgo'], 3)).toEqual([
      'NVDA',
      'MSFT',
      'AVGO',
    ]);
  });

  it('resolves prev/next neighbors and returns null outside cohort or for singleton lists', () => {
    const cohort = { label: '스크리너', backTo: '/screener', symbols: ['NVDA', 'MSFT', 'AVGO'] };
    expect(resolveCohortPosition(cohort, 'nvda')).toEqual({
      index: 0,
      total: 3,
      prevSymbol: null,
      nextSymbol: 'MSFT',
    });
    expect(resolveCohortPosition(cohort, 'MSFT')).toEqual({
      index: 1,
      total: 3,
      prevSymbol: 'NVDA',
      nextSymbol: 'AVGO',
    });
    expect(resolveCohortPosition(cohort, 'AVGO')).toEqual({
      index: 2,
      total: 3,
      prevSymbol: 'MSFT',
      nextSymbol: null,
    });
    expect(resolveCohortPosition(cohort, 'AAPL')).toBeNull();
    expect(resolveCohortPosition({ label: '1', backTo: '/screener', symbols: ['NVDA'] }, 'NVDA')).toBeNull();
  });

  it('stores multi-symbol cohorts and clears singleton cohorts', () => {
    const store = useResearchCohortStore.getState();
    store.setCohort({ label: '테마 · AI 반도체', backTo: '/market?tab=themes', symbols: ['NVDA', 'AMD', 'AVGO'] });
    expect(useResearchCohortStore.getState().cohort?.symbols).toEqual(['NVDA', 'AMD', 'AVGO']);

    store.setCohort({ label: '단일', backTo: '/screener', symbols: ['NVDA'] });
    expect(useResearchCohortStore.getState().cohort).toBeNull();
  });
});
