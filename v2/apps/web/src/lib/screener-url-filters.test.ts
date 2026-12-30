import { describe, expect, it } from 'vitest';
import {
  parseOwnershipFilter,
  resolveSectorQueryParam,
  resolveThemeQueryParam,
} from './screener-url-filters';

const US_SECTORS = [
  'Communication Services',
  'Consumer',
  'Consumer Defensive',
  'Energy',
  'Financials',
  'Healthcare',
  'Industrials',
  'Materials',
  'Real Estate',
  'Technology',
  'Utilities',
];

describe('screener-url-filters', () => {
  it('resolves SPDR ETF ids and GICS full names to screener sector names', () => {
    expect(resolveSectorQueryParam('xlk', US_SECTORS)).toBe('Technology');
    expect(resolveSectorQueryParam('Information Technology', US_SECTORS)).toBe('Technology');
    expect(resolveSectorQueryParam('Health Care', US_SECTORS)).toBe('Healthcare');
    expect(resolveSectorQueryParam('Consumer Staples', US_SECTORS)).toBe('Consumer Defensive');
    expect(resolveSectorQueryParam('Consumer Discretionary', US_SECTORS)).toBe('Consumer');
    expect(resolveSectorQueryParam('Communication', US_SECTORS)).toBe('Communication Services');
    expect(resolveSectorQueryParam('unknown_xyz', US_SECTORS)).toBe('ALL');
  });

  it('resolves theme query params case-insensitively and strips kr- prefix', () => {
    expect(resolveThemeQueryParam('semiconductor', ['semiconductor', 'energy'])).toBe('semiconductor');
    expect(resolveThemeQueryParam('ENERGY', ['semiconductor', 'energy'])).toBe('energy');
    expect(resolveThemeQueryParam('kr-defense', ['defense', 'semi'])).toBe('defense');
    expect(resolveThemeQueryParam('KR-SEMI', ['defense', 'semi'])).toBe('semi');
    expect(resolveThemeQueryParam('missing', ['semiconductor'])).toBe('ALL');
  });

  it('parses valid ownership filters safely', () => {
    expect(parseOwnershipFilter('held')).toBe('held');
    expect(parseOwnershipFilter('watched')).toBe('watched');
    expect(parseOwnershipFilter('unowned')).toBe('unowned');
    expect(parseOwnershipFilter('invalid')).toBe('all');
    expect(parseOwnershipFilter(null)).toBe('all');
  });
});
