import { expect, it } from 'vitest';
import { IsoDaySchema, type TradeRecord, type CashBalance } from '@aio/contracts';
import { valuePortfolio } from './valuation';
const asOf = IsoDaySchema.parse('2026-12-18');
const cut = Date.parse('2026-12-19T12:00Z');
const trade: TradeRecord = {
  id: 'a', symbol: 'NVDA', qty: 1, side: 'buy', price: 100, currency: 'USD', fee: 0,
  date: IsoDaySchema.parse('2026-12-10'), time: null, seq: 1, reason: 'trend',
  note: '', mood: 'plan', stop: null, target: null,
};
const mark = { asOf, price: 110, ret1d: 10, market: 'US' as const, sector: null };
const marks = new Map([['NVDA', mark]]);
const cash: CashBalance = { amount: 100, currency: 'USD', asOf: trade.date };
it('measures returns and each contribution against the same beginning balance', () => {
  for (const [balances, expected] of [[[], 10], [[cash], 5]] as const) {
    const result = valuePortfolio([trade], balances, marks, [], 'USD', cut);
    expect(result.dailyDeltaBase).toBeCloseTo(10);
    expect(result.dailyDeltaPct).toBeCloseTo(expected);
    expect(result.dailyContrib[0]?.value).toBeCloseTo(expected);
  }
  expect(valuePortfolio([trade], [], new Map([['NVDA', { ...mark, price: 90, ret1d: -10 }]]), [], 'USD', cut).dailyDeltaPct).toBeCloseTo(-10);
});
it('holds missing valuations, partial holdings, stale prices and unavailable FX instead of showing zero', () => {
  const unknown = { ...trade, symbol: 'CBRS', id: 'b' };
  for (const result of [
    valuePortfolio([unknown], [], marks, [], 'USD', cut),
    valuePortfolio([trade, unknown], [cash], marks, [], 'USD', cut),
    valuePortfolio([trade], [], marks, [], 'KRW', cut),
    valuePortfolio([trade], [], marks, [], 'USD', Date.parse('2026-12-22T02:00Z')),
  ]) {
    expect(result.totalEquity).toBeNull();
    expect(result.totalUnrealizedBase).toBeNull();
    expect(result.dailyDeltaPct).toBeNull();
    expect(result.showConcentration).toBe(false);
    expect(result.missing.length).toBeGreaterThan(0);
  }
  const partial = valuePortfolio([trade], [{ ...cash, currency: 'KRW' }], marks, [], 'USD', cut);
  expect(partial.cashBase).toBeNull();
  expect(partial.totalEquity).toBeNull();
  expect(partial.showConcentration).toBe(false);
  const onlyCash = valuePortfolio([], [cash], marks, [], 'USD', cut);
  expect(onlyCash.totalEquity).toBe(100);
  expect(onlyCash.showConcentration).toBe(false);
});
it('holds contribution when current quantities or returns do not support the previous balance', () => {
  for (const result of [
    valuePortfolio([{ ...trade, date: asOf }], [], marks, [], 'USD', cut),
    valuePortfolio([trade], [{ ...cash, asOf }], marks, [], 'USD', cut),
    valuePortfolio([trade], [], new Map([['NVDA', { ...mark, ret1d: -100 }]]), [], 'USD', cut),
    valuePortfolio([trade], [], new Map([['NVDA', { ...mark, ret1d: null }]]), [], 'USD', cut),
  ]) {
    expect(result.dailyDeltaPct).toBeNull();
    expect(result.dailyContrib).toEqual([]);
  }
});

it('keeps a future sale out of current equity and realized P&L', () => {
  const later = {...trade, id:'future',date:IsoDaySchema.parse('2027-01-10'),side:'sell' as const,price:400};
  const result = valuePortfolio([trade,later],[],marks,[],'USD',cut);
  expect(result.totalEquity).toBe(110);
  expect(result.totalRealizedBase).toBe(0);
  expect(result.missing).toContain('미래 거래 제외');
});

it('holds the total for duplicated balances or a future balance', () => {
  for (const balances of [[cash,cash],[{...cash,asOf:IsoDaySchema.parse('2028-01-01')}]]) {
    expect(valuePortfolio([trade], balances, marks, [], 'USD', cut).dailyDeltaPct).toBeNull();
  }
});
