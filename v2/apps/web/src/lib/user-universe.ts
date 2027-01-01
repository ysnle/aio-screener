import { useMemo } from 'react';
import type { CurrencyCode, IsoDay, ScreenerStockRow, ThesisNote, TradeRecord, Watchlist } from '@aio/contracts';
import { kstWallClock, tradesThrough, realizeFifoTrades } from '@aio/domain';
import { useVaultStore } from '@/store/vault';

export function indexRowsBySymbol(
  rows: readonly ScreenerStockRow[],
): ReadonlyMap<string, ScreenerStockRow> {
  const map = new Map<string, ScreenerStockRow>();
  for (const row of rows) map.set(row.symbol.trim().toUpperCase(), row);
  return map;
}

export function useRowsBySymbol(
  rows: readonly ScreenerStockRow[],
): ReadonlyMap<string, ScreenerStockRow> {
  return useMemo(() => indexRowsBySymbol(rows), [rows]);
}

export interface HeldSummary {
  readonly symbol: string;
  readonly qty: number;
  readonly avgCost: number | null;
  readonly currency: CurrencyCode | null;
}

export interface UserUniverse {
  readonly heldMap: ReadonlyMap<string, HeldSummary>;
  readonly heldSymbols: readonly string[];
  readonly watchedSet: ReadonlySet<string>;
  readonly watchedSymbols: readonly string[];
  /** Canonical union of held + watched symbols (held first, deduplicated). */
  readonly mySymbols: readonly string[];
  readonly mySymbolSet: ReadonlySet<string>;
  readonly activeThesesBySymbol: ReadonlyMap<string, readonly ThesisNote[]>;
  readonly dueThesisSymbols: ReadonlySet<string>;
  readonly dueThesisCount: number;
}

export function deriveUserUniverse(
  trades: readonly TradeRecord[],
  watchlists: readonly Watchlist[],
  thesisNotes: readonly ThesisNote[],
  todayIso: IsoDay,
): UserUniverse {
  const heldMap = new Map<string, HeldSummary>();
  if (trades.length > 0) {
    const fifo = realizeFifoTrades(tradesThrough(trades, todayIso));
    const agg = new Map<string, { qty: number; costTotal: number; currency: CurrencyCode | null }>();
    for (const lot of fifo.open) {
      const sym = lot.symbol.trim().toUpperCase();
      if (!sym || lot.qty <= 0) continue;
      const cur = agg.get(sym) ?? { qty: 0, costTotal: 0, currency: lot.currency };
      cur.qty += lot.qty;
      if (cur.currency !== lot.currency) cur.currency = null;
      else cur.costTotal += lot.qty * lot.unitCost;
      agg.set(sym, cur);
    }
    for (const [symbol, v] of agg.entries()) {
      if (v.qty > 0) {
        heldMap.set(symbol, {
          symbol,
          qty: v.qty,
          avgCost: v.currency ? v.costTotal / v.qty : null,
          currency: v.currency,
        });
      }
    }
  }

  const watchedSet = new Set<string>();
  const watchedSymbols: string[] = [];
  for (const w of watchlists) {
    for (const raw of w.symbols) {
      const sym = raw.trim().toUpperCase();
      if (!sym || watchedSet.has(sym)) continue;
      watchedSet.add(sym);
      watchedSymbols.push(sym);
    }
  }

  const activeThesesBySymbol = new Map<string, ThesisNote[]>();
  const dueThesisSymbols = new Set<string>();
  let dueThesisCount = 0;
  for (const note of thesisNotes) {
    if (note.status !== 'active') continue;
    const sym = note.symbol.trim().toUpperCase();
    const list = activeThesesBySymbol.get(sym) ?? [];
    list.push(note);
    activeThesesBySymbol.set(sym, list);
    if (note.nextCheckDate && note.nextCheckDate <= todayIso) {
      dueThesisSymbols.add(sym);
      dueThesisCount += 1;
    }
  }

  const heldSymbols = Array.from(heldMap.keys());
  const mySymbols = Array.from(new Set([...heldSymbols, ...watchedSymbols]));
  const mySymbolSet = new Set(mySymbols);

  return {
    heldMap,
    heldSymbols,
    watchedSet,
    watchedSymbols,
    mySymbols,
    mySymbolSet,
    activeThesesBySymbol,
    dueThesisSymbols,
    dueThesisCount,
  };
}

export function useUserUniverse(todayOverride?: IsoDay): UserUniverse {
  const trades = useVaultStore((s) => s.trades);
  const watchlists = useVaultStore((s) => s.watchlists);
  const thesisNotes = useVaultStore((s) => s.thesisNotes);
  const todayIso = todayOverride ?? (kstWallClock(Date.now()).date as IsoDay);

  return useMemo(
    () => deriveUserUniverse(trades, watchlists, thesisNotes, todayIso),
    [thesisNotes, todayIso, trades, watchlists],
  );
}
