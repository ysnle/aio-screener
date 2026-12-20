import { expect, it, vi } from 'vitest';
import { ScreenerSnapshotSchema } from '@aio/contracts';
import { observedPrevious } from './observed-sessions';

function sample(day: string) {
  return ScreenerSnapshotSchema.parse({
    schemaVersion: 'v2.0', snapshotId: day + '-id', market: 'US', asOf: day, previousAsOf: null,
    modelVersion: 'v-test', freshness: 'fresh',
    funnel: { totalUniverse: 1, evaluable: 0, passed: 0, rejected: 0, unknown: 1, ranked: 0 },
    rows: [{
      symbol: 'NVDA', name: '엔비디아', market: 'US', sector: null, themes: [], price: 100, asOf: day,
      ret1d: null, ret1w: null, ret1m: null, ret3m: null, ret12m: null, vs50: null, vs200: null,
      range52: null, rsi: null, mcap: null, pe: null, fpe: null, opMargin: null, revGrowth: null,
      fcfMargin: null, rankPercentile: null, cautionFlags: [],
      factorScores: { momentum: null, trend: null, lowvol: null, value: null, quality: null, size: null, kalman: null },
    }],
  });
}

it('compares the exact previous session only and degrades safely without browser storage', async () => {
  const values = new Map<string, Response>();
  const storage = { open: async () => ({
    put: async (key: string, response: Response) => values.set(key, response),
    match: async (key: string) => values.get(key)?.clone(),
    keys: async () => [...values.keys()].map(url => ({ url })),
    delete: async ({ url }: Request) => values.delete(url),
  }) } as unknown as CacheStorage;
  vi.stubGlobal('location', { href: 'https://example.invalid/aio/#/today' });
  try {
    const fri = sample('2026-12-18');
    const mon = sample('2026-12-21');
    const now = Date.parse('2026-12-21T22:00Z');
    expect(await observedPrevious(fri, 'US', Date.parse('2026-12-19T00:00Z'), storage)).toBeNull();
    expect(await observedPrevious(mon, 'US', now, storage)).toEqual(fri);
    expect(await observedPrevious({ ...mon, modelVersion: 'new' }, 'US', now, storage)).toBeNull();
    expect(await observedPrevious({ ...mon, freshness: 'delayed' }, 'US', now, storage)).toBeNull();
    expect(await observedPrevious(mon, 'US', now, {} as CacheStorage)).toBeNull();
    expect(await observedPrevious(sample('2026-12-23'), 'US', Date.parse('2026-12-23T22:00Z'), storage)).toBeNull();
    expect(values.size).toBe(1);
  } finally {
    vi.unstubAllGlobals();
  }
});
