import { describe, expect, it } from 'vitest';
import { asIsoDay, type ScreenerStockRow } from '@aio/contracts';
import { filterSessionAlignedScreenReadings, reconcileNotableMovers } from './brief-coherence';

function makeScreenerRow(symbol: string, ret1d: number, asOf: string): ScreenerStockRow {
  return {
    symbol,
    name: symbol,
    market: 'US',
    sector: 'Technology',
    themes: [],
    price: 150,
    ret1d,
    ret1w: 2.95,
    ret1m: 8.2,
    ret3m: 15.0,
    ret12m: 40.0,
    vs50: 4.1,
    vs200: 14.0,
    range52: 80,
    rsi: 55,
    rvol20: 0.42,
    mcap: 3_000_000_000_000,
    pe: 40,
    fpe: 30,
    opMargin: 60,
    revGrowth: 50,
    fcfMargin: 45,
    factorScores: {
      momentum: 80,
      trend: 80,
      lowvol: 50,
      value: 30,
      quality: 90,
      size: 70,
    },
    rankPercentile: 85,
    cautionFlags: [],
    asOf: asIsoDay(asOf)!,
  };
}

describe('reconcileNotableMovers', () => {
  it('replaces diverged stale market-day returns with same-session screener returns', () => {
    const movers = reconcileNotableMovers({
      usSession: asIsoDay('2026-12-24')!,
      marketDay: {
        sessions: { us: '2026-12-24' },
        facts: [
          {
            kind: 'stock-move',
            date: '2026-12-24',
            subjects: ['NVDA'],
            label: '엔비디아',
            change: 4.36, // stale 12/23 value leaked into market-day
            week: 14.22,
            rvol: 0.7,
            materiality: 95,
          },
        ],
      },
      screenerRows: [makeScreenerRow('NVDA', 0.72, '2026-12-24')],
    });
    expect(movers).toHaveLength(1);
    expect(movers[0]?.symbol).toBe('NVDA');
    expect(movers[0]?.changePct).toBe(0.72);
    expect(movers[0]?.weekPct).toBe(2.95);
    expect(movers[0]?.rvol).toBe(0.42);
    expect(movers[0]?.asOf).toBe('2026-12-24');
    expect(movers[0]?.indexBp).toBeNull();
    expect(movers[0]?.source).toBe('screener');
  });

  it('drops prior-session market-day movers and falls back to same-session screener rows', () => {
    const movers = reconcileNotableMovers({
      usSession: asIsoDay('2026-12-24')!,
      marketDay: {
        sessions: { us: '2026-12-23' },
        facts: [
          {
            kind: 'stock-move',
            date: '2026-12-23',
            subjects: ['NVDA'],
            label: '엔비디아',
            change: 4.36,
            materiality: 95,
          },
        ],
      },
      screenerRows: [makeScreenerRow('NVDA', 0.72, '2026-12-24')],
    });
    expect(movers).toHaveLength(1);
    expect(movers[0]?.changePct).toBe(0.72);
    expect(movers[0]?.source).toBe('screener');
    expect(movers[0]?.asOf).toBe('2026-12-24');
  });

  it('does not date an undated move by the ledger session or substitute an older row', () => {
    expect(reconcileNotableMovers({
      usSession: asIsoDay('2026-12-24')!,
      marketDay: {
        sessions: { us: '2026-12-24' },
        facts: [{ kind: 'stock-move', subjects: ['NVDA'], change: 4.36 }],
      },
      screenerRows: [makeScreenerRow('NVDA', 4.36, '2026-12-23')],
    })).toEqual([]);
  });
});

describe('filterSessionAlignedScreenReadings', () => {
  it('retains only live events with finite deadlines and keeps ordinary commentary', () => {
    const item = { status: 'verified', text: 'event', eventKey: 'expiry' };
    const result = filterSessionAlignedScreenReadings({
      signal: { ...item, validUntil: 1001 },
      themes: { ...item, validUntil: 1000 },
      korea: item,
      news: { ...item, validUntil: Infinity },
      breadth: { status: 'verified', text: 'session' },
    }, { usSession: asIsoDay('2026-12-24')!, krSession: null, nowMs: 1000 });
    expect(Object.keys(result ?? {})).toEqual(['signal', 'breadth']);
    expect(result?.signal).toMatchObject({ eventKey: 'expiry', validUntil: 1001 });
  });
  it('drops stale-basis US readings while keeping current US and KR readings', () => {
    const filtered = filterSessionAlignedScreenReadings(
      {
        themes: { status: 'verified', text: '12/23 테마 읽기', basis: '2026-12-23' },
        signal: { status: 'verified', text: '12/24 시장 상태 읽기', basis: '2026-12-24' },
        korea: { status: 'verified', text: '12/24 한국 읽기', basis: '2026-12-24' },
        news: { status: 'verified', text: '12/25 뉴스 읽기', basis: '2026-12-25' },
      },
      { usSession: asIsoDay('2026-12-24')!, krSession: asIsoDay('2026-12-24')!, nowMs: 1000 },
    );
    expect(filtered?.themes).toBeUndefined();
    expect(filtered?.signal?.basis).toBe('2026-12-24');
    expect(filtered?.korea?.basis).toBe('2026-12-24');
    expect(filtered?.news?.basis).toBe('2026-12-25');
  });
});
