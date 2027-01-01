import { describe, expect, it } from 'vitest';
import { asIsoDay, type FxLeg, type TradeRecord } from '@aio/contracts';
import {
  computeConcentration,
  computeHoldings,
  migrateV1VaultBackup,
  realizeFifoTrades,
  resolveFxRate,
} from './ledger';

function trade(
  overrides: Omit<Partial<TradeRecord>, 'date'> &
    Pick<TradeRecord, 'id' | 'symbol' | 'side' | 'qty' | 'price'> & { readonly date: string },
): TradeRecord {
  return {
    time: null,
    seq: null,
    fee: 0,
    currency: 'USD',
    reason: 'trend',
    mood: 'plan',
    stop: null,
    target: null,
    note: '',
    ...overrides,
    date: asIsoDay(overrides.date)!,
  };
}

describe('FIFO multi-currency portfolio ledger', () => {
  it('matches FIFO lots across days and splits partial sells into matched/noBuy accurately', () => {
    const res = realizeFifoTrades([
      trade({ id: 'b1', date: '2026-10-01', symbol: 'NVDA', side: 'buy', qty: 10, price: 100, fee: 1 }),
      trade({ id: 'b2', date: '2026-10-05', symbol: 'NVDA', side: 'buy', qty: 5, price: 120, fee: 1 }),
      trade({ id: 's1', date: '2026-10-10', symbol: 'NVDA', side: 'sell', qty: 20, price: 150, fee: 2 }),
    ]);
    expect(res.closed).toHaveLength(2);
    expect(res.closed[0]?.qty).toBe(10);
    expect(res.closed[0]?.cost).toBe(1001);
    expect(res.closed[0]?.proceeds).toBe(1499);
    expect(res.closed[1]?.qty).toBe(5);
    expect(res.sells[0]).toMatchObject({
      status: 'partial',
      matchedQty: 15,
      noBuyQty: 5,
      ambiguousQty: 0,
    });
    expect(res.open).toHaveLength(0);
    expect(res.realizedPnlByCurrency.USD).toBe(646.5);
  });

  it('respects same-day explicit time/seq ordering and marks unordered same-day trades ambiguous', () => {
    // Explicit time: buy 09:35 before sell 15:00 -> full match
    const orderedTime = realizeFifoTrades([
      trade({ id: 'b1', date: '2026-11-02', time: '09:35', symbol: 'AAPL', side: 'buy', qty: 10, price: 200 }),
      trade({ id: 's1', date: '2026-11-02', time: '15:00', symbol: 'AAPL', side: 'sell', qty: 10, price: 210 }),
    ]);
    expect(orderedTime.sells[0]?.status).toBe('full');
    expect(orderedTime.realizedPnlByCurrency.USD).toBe(100);

    // Explicit seq (no time): buy seq 1 before sell seq 2 -> full match
    const orderedSeq = realizeFifoTrades([
      trade({ id: 'b1', date: '2026-11-02', seq: 1, symbol: 'AAPL', side: 'buy', qty: 5, price: 200 }),
      trade({ id: 's1', date: '2026-11-02', seq: 2, symbol: 'AAPL', side: 'sell', qty: 5, price: 220 }),
    ]);
    expect(orderedSeq.sells[0]?.status).toBe('full');
    expect(orderedSeq.realizedPnlByCurrency.USD).toBe(100);

    // Missing both time and seq on same day -> ambiguousQty=10, buy stays open!
    const ambiguous = realizeFifoTrades([
      trade({ id: 'b1', date: '2026-11-02', symbol: 'AAPL', side: 'buy', qty: 10, price: 200 }),
      trade({ id: 's1', date: '2026-11-02', symbol: 'AAPL', side: 'sell', qty: 10, price: 210 }),
    ]);
    expect(ambiguous.sells[0]).toMatchObject({ status: 'none', matchedQty: 0, ambiguousQty: 10, noBuyQty: 0 });
    expect(ambiguous.open).toHaveLength(1);
  });

  it('isolates multi-currency books and refuses FX triangulation or stale rates', () => {
    const res = realizeFifoTrades([
      trade({ id: 'us1', date: '2026-10-01', symbol: 'AAPL', side: 'buy', qty: 10, price: 200, currency: 'USD' }),
      trade({ id: 'us2', date: '2026-10-10', symbol: 'AAPL', side: 'sell', qty: 10, price: 210, currency: 'USD' }),
      trade({ id: 'kr1', date: '2026-10-01', symbol: '005930.KS', side: 'buy', qty: 10, price: 70000, currency: 'KRW' }),
      trade({ id: 'kr2', date: '2026-10-10', symbol: '005930.KS', side: 'sell', qty: 10, price: 75000, currency: 'KRW' }),
    ]);
    expect(res.realizedPnlByCurrency).toEqual({ USD: 100, KRW: 50000 });

    const nowMs = Date.parse('2026-12-18T12:00:00Z');
    const legs: FxLeg[] = [
      { from: 'USD', to: 'KRW', rate: 1400, observedAt: '2026-12-18T10:00:00Z' as FxLeg['observedAt'], source: 'ECOS' },
      { from: 'USD', to: 'EUR', rate: 0.9, observedAt: '2026-12-18T10:00:00Z' as FxLeg['observedAt'], source: 'ECB' },
    ];
    expect(resolveFxRate(legs, 'USD', 'KRW', nowMs)).toMatchObject({ ok: true, rate: 1400, inverted: false });
    const inv = resolveFxRate(legs, 'KRW', 'USD', nowMs);
    expect(inv.ok).toBe(true);
    if (inv.ok) expect(inv.rate).toBeCloseTo(1 / 1400, 10);

    // No triangulation EUR -> USD -> KRW
    expect(resolveFxRate(legs, 'EUR', 'KRW', nowMs)).toEqual({ ok: false, reason: 'rate_not_declared' });
    // Stale leg rejected
    expect(resolveFxRate(legs, 'USD', 'KRW', nowMs + 100 * 3_600_000)).toEqual({ ok: false, reason: 'rate_stale' });
  });

  it('holds unpriced positions out of concentration denominator instead of using cost basis', () => {
    const ledger = realizeFifoTrades([
      trade({ id: 'b1', date: '2026-10-01', symbol: 'NVDA', side: 'buy', qty: 10, price: 100 }),
      trade({ id: 'b2', date: '2026-10-01', symbol: 'MISS', side: 'buy', qty: 50, price: 100 }),
    ]);
    const holdings = computeHoldings(ledger.open, {
      NVDA: { price: 150, currency: 'USD', asOf: asIsoDay('2026-12-18')! },
    });
    expect(holdings.find((h) => h.symbol === 'MISS')?.marketValue).toBeNull();

    const conc = computeConcentration(holdings, {
      baseCurrency: 'USD',
      fxLegs: [],
      asOfMs: Date.parse('2026-12-18T22:00:00Z'),
      sectors: { NVDA: 'Technology' },
    });
    expect(conc.status).toBe('partial');
    expect(conc.heldSymbols).toEqual(['MISS']);
    expect(conc.totalValue).toBe(1500);
    expect(conc.weights['MISS']).toBeNull();
    expect(conc.alerts.some((a) => a.kind === 'holding' && a.subject === 'NVDA' && a.severity === 'over')).toBe(true);
  });

  it('migrates v1 vault JSON backups cleanly while dropping invalid rows and deduping ids', () => {
    const migrated = migrateV1VaultBackup(
      {
        version: 1,
        journal: {
          trades: [
            { id: 't1', date: '2026-10-01', symbol: 'AAPL', side: 'buy', qty: 5, price: 200 },
            { id: 't1', date: '2026-10-02', symbol: 'MSFT', side: 'buy', qty: 2, price: 400 },
            { id: 'bad', date: '2026-02-30', symbol: 'NVDA', side: 'buy', qty: 1, price: 100 }, // impossible date
            { id: 'bad2', date: '2026-10-03', symbol: 'NVDA', side: 'buy', qty: 1, price: 100, currency: 'XYZ' },
          ],
          rules: { maxPositionPct: 25, maxPositions: 20 },
        },
        cash: { USD: 5000, KRW: 1000000 },
        watchlist: ['nvda', 'NVDA', 'aapl'],
      },
      '2026-12-18T22:00:00Z',
    );
    expect(migrated.ok).toBe(true);
    expect(migrated.droppedTrades).toBe(2);
    expect(migrated.duplicateIds).toBe(1);
    expect(migrated.backup?.trades.map((t) => t.id)).toEqual(['t1', 't1-2']);
    expect(migrated.backup?.watchlists[0]?.symbols).toEqual(['NVDA', 'AAPL']);
    expect(migrated.backup?.cashBalances).toHaveLength(2);
  });

  it('migrates v1 aio-backup wrapped bundles (contents, watchlists[], cashBalances[], positions)', () => {
    const migrated = migrateV1VaultBackup(
      {
        format: 'aio-backup',
        version: 1,
        contents: {
          positions: [
            { ticker: 'nvda', qty: 10, cost: 120, costCurrency: 'USD', memo: 'AI core' },
            { ticker: '005930.KS', qty: 5, cost: 72000, currency: 'KRW' },
          ],
          cashBalances: [
            { currency: 'USD', amount: 3000 },
            { currency: 'KRW', amount: 2500000 },
          ],
          watchlists: [
            { id: 'semi', name: '반도체', tickers: [{ sym: 'NVDA', note: 'leader' }, { sym: 'tsm' }] },
          ],
        },
      },
      '2026-12-18T22:00:00Z',
    );
    expect(migrated.ok).toBe(true);
    expect(migrated.backup?.trades).toHaveLength(2);
    expect(migrated.backup?.trades[0]?.symbol).toBe('NVDA');
    expect(migrated.backup?.trades[1]?.currency).toBe('KRW');
    expect(migrated.backup?.watchlists[0]?.symbols).toEqual(['NVDA', 'TSM']);
    expect(migrated.backup?.cashBalances).toHaveLength(2);
  });

  it('rejects corrupt v2 or unrelated arbitrary JSON, migrates array journal, and prevents ambiguousQty double-counting', () => {
    expect(migrateV1VaultBackup({ schemaVersion: 'aio-vault.v2', trades: 'corrupt' }).ok).toBe(false);
    expect(migrateV1VaultBackup({ hello: 'world' }).ok).toBe(false);

    const arrJournal = migrateV1VaultBackup(
      {
        journal: [{ id: 'j1', date: '2026-10-01', symbol: 'NVDA', side: 'buy', qty: 3, price: 130 }],
        notes: { NVDA: 'legacy note' },
      },
      '2026-12-18T22:00:00Z',
    );
    expect(arrJournal.ok).toBe(true);
    expect(arrJournal.backup?.trades).toHaveLength(1);
    expect(arrJournal.warnings.length).toBeGreaterThan(0);

    // 1 untimed buy of 10 shares + 2 untimed sells of 10 shares on same day:
    // total ambiguousQty across both sells must not exceed the 10-share pending buy!
    const multiSell = realizeFifoTrades([
      trade({ id: 'b1', date: '2026-11-02', symbol: 'NVDA', side: 'buy', qty: 10, price: 100 }),
      trade({ id: 's1', date: '2026-11-02', symbol: 'NVDA', side: 'sell', qty: 10, price: 105 }),
      trade({ id: 's2', date: '2026-11-02', symbol: 'NVDA', side: 'sell', qty: 10, price: 106 }),
    ]);
    const totalAmbig = multiSell.sells.reduce((sum, s) => sum + s.ambiguousQty, 0);
    const totalNoBuy = multiSell.sells.reduce((sum, s) => sum + s.noBuyQty, 0);
    expect(totalAmbig).toBe(10);
    expect(totalNoBuy).toBe(10);

    // Same-day HH:MM and HH:MM:00 compare equal and break tie by seq
    const hhmm = realizeFifoTrades([
      trade({ id: 'b1', date: '2026-11-03', time: '09:30', seq: 1, symbol: 'MSFT', side: 'buy', qty: 4, price: 400 }),
      trade({ id: 's1', date: '2026-11-03', time: '09:30:00', seq: 2, symbol: 'MSFT', side: 'sell', qty: 4, price: 410 }),
    ]);
    expect(hhmm.sells[0]?.status).toBe('full');
    expect(hhmm.realizedPnlByCurrency.USD).toBe(40);
  });
});

it('rejects marker-only, unsupported and empty legacy backups', () => {
  for (const input of [{version:1}, {format:'aio-backup'}, {contents:{}}, {trades:[]}, {trades:[{}]}, {schemaVersion:'v3',watchlist:['NVDA']}]) {
    expect(migrateV1VaultBackup(input).ok).toBe(false);
  }
});

it('uses the complete sequence for partly timed same-day lots', () => {
  const base = {symbol: 'MSFT', date: '2026-12-10', qty: 1};
  const book = realizeFifoTrades([
    trade({...base,id:'b',side:'buy',seq:2,time:'11:00',price:300}),
    trade({...base,id:'a',side:'buy',seq:1,price:100}),
    trade({...base,id:'s',side:'sell',seq:3,time:'12:00',price:400}),
  ]);
  expect(book.realizedPnlByCurrency.USD).toBe(300);
});

it('never lets an untimed third trade reverse two known clocks', () => {
  const base = {symbol:'MSFT', date:'2026-12-10', qty:1};
  const book = realizeFifoTrades([
    trade({...base,id:'a',side:'buy',seq:1,time:'15:00',price:100}),
    trade({...base,id:'s',side:'sell',seq:2,time:'10:00',price:200}),
    trade({...base,id:'b',side:'buy',seq:3,price:300}),
  ]);
  expect(book.sells[0]?.matchedQty).toBe(0);
});

it('refuses partial cash or FX restores and duplicate balances', () => {
  const usd = {currency:'USD',amount:100};
  for (const invalid of [{cashBalances:[usd,usd]}, {cashBalances:[usd,{...usd,amount:'invalid'}]},
    {cashBalances:[usd],fxLegs:[{from:'USD',to:'KRW',rate:0}]}]) {
    expect(migrateV1VaultBackup(invalid).ok).toBe(false);
  }
});

it('rejects unknown backup versions and counts every omitted opening lot', () => {
  expect(migrateV1VaultBackup({version:3,cash:100}).ok).toBe(false);
  const partial = migrateV1VaultBackup({version:1,positions:[
    {ticker:'MSFT',cost:1,qty:1,currency:'USD'},{qty:2,cost:3}
  ],cash:100});
  expect(partial.droppedTrades).toBe(1);
});
