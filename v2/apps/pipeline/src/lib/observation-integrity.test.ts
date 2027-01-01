import { expect, it } from 'vitest';
import { IsoDaySchema } from '@aio/contracts';
import { detectMarket, fiscalMargins } from './screener-builder';
import { buildRecentBarsFromReturns } from './dossiers-builder';

it('separates absent capex from zero and never substitutes last year', () => {
  const older = '2024-12-31:100:::70:10';
  const latest = '2025-12-31:100:::40:';
  for (const raw of [older + ';' + latest, latest + ';' + older]) {
    expect(fiscalMargins(raw, '2026-12-29').fcf).toBeNull();
  }
  expect(fiscalMargins(latest + '0::::::25', '2026-12-29')).toEqual({fcf:40,operating:25});
  for (const summary of [{quality:{stale:true}}, {marginHeld:true}, {fiscalPeriodEnd:'2026-02-01'}]) {
    expect(fiscalMargins(latest + '0::::::25','2026-12-29',summary)).toEqual({fcf:null,operating:null});
  }
  expect(fiscalMargins(latest + '0', '2025-12-30').fcf).toBeNull();
});
it('excludes unsupported listings from US and KR', () => {
  expect(detectMarket('285A.T', {listingMarket:'INTL'})).toBeNull();
  expect(detectMarket('2454.TW', {currency:'TWD'})).toBeNull();
  expect(detectMarket('005930.KS', {})).toBe('KR');
  expect(detectMarket('MSFT', {listingMarket:'US'})).toBe('US');
});
it('keeps the exact anchor and date without inventing any range', () => {
  const days = ['2026-12-28','2026-12-29','2026-12-30'].map(d => IsoDaySchema.parse(d));
  const bars = buildRecentBarsFromReturns({rets:[1,2]},1350.39,days[1]!,'US',days);
  expect(bars.at(-1)).toEqual({time:days[1],open:1350.39,high:1350.39,low:1350.39,close:1350.39,volume:0});
  expect(buildRecentBarsFromReturns({rets:[1,null]},100,days[1]!,'US',days)).toEqual([]);
});
