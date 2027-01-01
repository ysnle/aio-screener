import { describe, expect, it } from 'vitest';
import type { IsoDay, ScreenerStockRow, ThesisNote, TradeRecord, Watchlist } from '@aio/contracts';
import { deriveUserUniverse, indexRowsBySymbol } from './user-universe';

describe('deriveUserUniverse', () => {
  it('computes open FIFO holdings, watched set, and due theses cleanly', () => {
    const trades: TradeRecord[] = [
      {
        id: 't1',
        date: '2026-01-10' as IsoDay,
        time: null,
        seq: 1,
        symbol: 'nvda',
        side: 'buy',
        qty: 10,
        price: 100,
        fee: 0,
        currency: 'USD',
        reason: 'trend',
        mood: null,
        stop: null,
        target: null,
        note: '',
      },
      {
        id: 't2',
        date: '2026-02-10' as IsoDay,
        time: null,
        seq: 1,
        symbol: 'NVDA',
        side: 'sell',
        qty: 4,
        price: 120,
        fee: 0,
        currency: 'USD',
        reason: 'rebalance',
        mood: null,
        stop: null,
        target: null,
        note: '',
      },
      {
        id: 't3',
        date: '2026-03-01' as IsoDay,
        time: null,
        seq: 1,
        symbol: 'MSFT',
        side: 'buy',
        qty: 5,
        price: 400,
        fee: 0,
        currency: 'USD',
        reason: 'value',
        mood: null,
        stop: null,
        target: null,
        note: '',
      },
      {
        id: 't4',
        date: '2026-03-02' as IsoDay,
        time: null,
        seq: 1,
        symbol: 'MSFT',
        side: 'sell',
        qty: 5,
        price: 410,
        fee: 0,
        currency: 'USD',
        reason: 'target',
        mood: null,
        stop: null,
        target: null,
        note: '',
      },
    ];
    const watchlists: Watchlist[] = [
      {
        id: 'default',
        name: '관심',
        symbols: ['avgo', 'NVDA'],
        createdAt: '2026-01-01T00:00:00.000Z' as Watchlist['createdAt'],
        updatedAt: '2026-01-01T00:00:00.000Z' as Watchlist['updatedAt'],
      },
    ];
    const theses: ThesisNote[] = [
      {
        id: 'n1',
        symbol: 'NVDA',
        snapshotId: null,
        capturedMetrics: {},
        hypothesis: 'AI 수요 지속',
        falsificationCriteria: '마진 급락',
        nextCheckDate: '2026-12-20' as IsoDay,
        status: 'active',
        createdAt: '2026-01-01T00:00:00.000Z' as ThesisNote['createdAt'],
        updatedAt: '2026-01-01T00:00:00.000Z' as ThesisNote['updatedAt'],
      },
      {
        id: 'n2',
        symbol: 'AVGO',
        snapshotId: null,
        capturedMetrics: {},
        hypothesis: '네트워킹 성장',
        falsificationCriteria: '수주 둔화',
        nextCheckDate: '2027-02-01' as IsoDay,
        status: 'active',
        createdAt: '2026-01-01T00:00:00.000Z' as ThesisNote['createdAt'],
        updatedAt: '2026-01-01T00:00:00.000Z' as ThesisNote['updatedAt'],
      },
    ];

    const u = deriveUserUniverse(trades, watchlists, theses, '2026-12-30' as IsoDay);
    expect(u.heldSymbols).toEqual(['NVDA']);
    expect(u.heldMap.get('NVDA')?.qty).toBe(6);
    expect(u.heldMap.has('MSFT')).toBe(false);
    expect(u.watchedSymbols).toEqual(['AVGO', 'NVDA']);
    expect(u.mySymbols).toEqual(['NVDA', 'AVGO']);
    expect(u.mySymbolSet.has('NVDA')).toBe(true);
    expect(u.mySymbolSet.has('AVGO')).toBe(true);
    expect(u.mySymbolSet.has('MSFT')).toBe(false);
    expect(u.dueThesisCount).toBe(1);
    expect(u.dueThesisSymbols.has('NVDA')).toBe(true);
    expect(u.dueThesisSymbols.has('AVGO')).toBe(false);
  });

  it('indexes screener rows by normalized uppercase symbol', () => {
    const rows = [
      { symbol: ' nvda ', name: 'NVIDIA' },
      { symbol: '005930.ks', name: '삼성전자' },
    ] as unknown as ScreenerStockRow[];
    const map = indexRowsBySymbol(rows);
    expect(map.get('NVDA')?.name).toBe('NVIDIA');
    expect(map.get('005930.KS')?.name).toBe('삼성전자');
    expect(map.size).toBe(2);
  });
});
