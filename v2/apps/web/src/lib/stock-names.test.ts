import { expect, it } from 'vitest';
import { resolveStockName, stockNameMatches } from './stock-names';

it('resolves only registered, unambiguous exact names and preserves ticker priority', () => {
  const k = { symbol: '285A.T', name: 'Kioxia Holdings' };
  const rows = [k, { symbol: 'GOOG', name: '알파벳 C' }, { symbol: 'GOOGL', name: '알파벳' }];
  expect(resolveStockName(rows, '키옥시아')).toBe(k);
  expect(resolveStockName(rows, '키옥시아 홀딩스')).toBe(k);
  expect(stockNameMatches(k, '키옥')).toBe(true);
  expect(resolveStockName(rows, '키옥')).toBeUndefined();
  expect(resolveStockName(rows, '구글')).toBeUndefined();
  expect(resolveStockName(rows, 'goog')?.symbol).toBe('GOOG');
  expect(resolveStockName([{ ...k, name: 'New listing' }], '키옥시아')).toBeUndefined();
  expect(resolveStockName([], '키옥시아')).toBeUndefined();
});
