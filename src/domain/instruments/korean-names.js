// The Korean name a screen prints for a listed company. The one table is the page's ticker-name registry
// (the AIO_TICKER_NAME_REGISTRY global of js/aio-core.js, `entries[TICKER].kr`), which loads with the boot scripts and which
// scripts read through scripts/lib/classic-registries.mjs. The market-mover list's names (briefing/market-movers.js
// `nameKo`) and every company of the chat's nickname table (nicknames.js) are already in it with the same full name,
// so neither is a second name source (scripts/unit-cases/korean-names.mjs keeps them equal). A Latin `kr` (AMD, TSMC,
// 3M) is the name Korean readers use; the registry's placeholders (`*_dup` keys, `_skip` values) are no names.

const usable = (ticker, entry) => typeof entry?.kr === 'string' && entry.kr !== '' && !/_dup$/i.test(ticker) && entry.kr !== '_skip' && entry.en !== '_skip';

/** The registry's Korean name for `sym`, or null. `entries`: AIO_TICKER_NAME_REGISTRY.entries. */
export function koreanNameOf(sym, entries) {
  const entry = entries && typeof entries === 'object' && Object.prototype.hasOwnProperty.call(entries, sym) ? entries[sym] : null;
  return usable(sym, entry) ? entry.kr : null;
}

/** Ticker -> Korean name for every registry entry that carries one. */
export const koreanNames = (entries) => Object.fromEntries(Object.entries(entries && typeof entries === 'object' ? entries : {})
  .filter(([ticker, entry]) => usable(ticker, entry)).map(([ticker, entry]) => [ticker, entry.kr]));
