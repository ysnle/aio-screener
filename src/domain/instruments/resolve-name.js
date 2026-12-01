import { normalizeTickerInput } from './ticker-symbol.js';

// company-name → ticker resolution without guessing (memory rule: no ticker inference).
// A registered ticker stays itself; an exact English/Korean company name resolves; registry aliases apply only
// to input that is not ticker-shaped, so GOOG / HR / SQ are never rewritten to a different issuer.
// An all-capital ticker-shaped input is read as a ticker: it matches a display name only when it equals the registry's
// spelling exactly, so FORD (another issuer's ticker) never opens Ford, while TSMC and NAVER still resolve.
// The AI entity resolver applies the same rule to words in a question (typedNameMatches).
export function resolveRegisteredName(raw, entries = {}) {
  const text = String(raw || '').trim();
  if (!text) return null;
  if (entries[text.toUpperCase()]) return text.toUpperCase();
  const tickerShaped = /^[a-z0-9.^=-]{1,5}$/i.test(text);
  const matches = (name) => typedNameMatches(text, name);
  return Object.keys(entries).find((symbol) => [entries[symbol].en, entries[symbol].kr, ...(tickerShaped ? [] : entries[symbol].alt || [])]
    .some((name) => name && matches(name))) || null;
}

/** An all-capital, ticker-shaped word (at least one letter): read as a ticker before any name. */
export function typedAsTicker(word) {
  const text = String(word || '');
  return /^[A-Z0-9.^=-]{1,5}$/.test(text) && /[A-Z]/.test(text);
}

/** Whether a typed word names a display name: case-insensitive, except a word typed as a ticker must match exactly. */
export function typedNameMatches(typed, name) {
  const text = String(typed || '');
  return typedAsTicker(text) ? String(name) === text : String(name).toLowerCase() === text.toLowerCase();
}

// A search with no exact match ("삼성") showed a one-second toast and left the previous stock on screen.
// These are candidates for the user to pick (names or symbols containing the query) — never opened automatically.
export function searchCandidates(raw, { entries = {}, krStockDb = {}, krToYahoo = null, limit = 6 } = {}) {
  const query = String(raw || '').trim().toLowerCase();
  if (query.length < 2) return [];
  const found = new Map();
  const add = (symbol, label, names) => {
    if (found.has(symbol)) return;
    const starts = names.some((name) => name.startsWith(query)) || symbol.toLowerCase().startsWith(query);
    if (starts || names.some((name) => name.includes(query))) found.set(symbol, { symbol, label, starts, exact: symbol.toLowerCase() === query });
  };
  for (const [symbol, row] of Object.entries(entries || {})) add(symbol, row?.kr || row?.en || symbol, [row?.kr, row?.en, ...(row?.alt || [])].filter(Boolean).map((name) => String(name).toLowerCase()));
  for (const [code, row] of Object.entries(krStockDb || {})) {
    const symbol = typeof krToYahoo === 'function' ? krToYahoo(code) : `${code}.KS`;
    add(symbol, row?.name || code, [String(row?.name || '').toLowerCase(), code]);
  }
  // The exact ticker first ("ms" lists MS before MSFT, whose nickname also starts with it), then "starts with".
  return [...found.values()].sort((a, b) => Number(b.exact) - Number(a.exact) || Number(b.starts) - Number(a.starts)).slice(0, limit).map(({ symbol, label }) => ({ symbol, label }));
}

/** Whether AIO knows a symbol at all (name registry, KRX list or the screener universe). */
export function isKnownSymbol(symbol, { entries = {}, krStockDb = {}, universe = [] } = {}) {
  const id = String(symbol || '').trim().toUpperCase();
  if (!id) return false;
  if (entries?.[id] || krStockDb?.[id.replace(/\.K[SQ]$/, '')]) return true;
  return (Array.isArray(universe) ? universe : []).some((row) => String(row?.sym || row || '').toUpperCase() === id);
}

/**
 * v57.81: the portfolio entry box. A ticker-shaped input stays exactly what was typed (never rewritten to another issuer);
 * only a non-ticker-shaped input (a Korean name or a registered nickname such as "스엑") resolves, and only by an exact
 * registry match. `known` uses the same owner as the ticker route (isKnownSymbol: name registry, KRX list, screener universe).
 */
export function resolveHoldingInput(raw, { entries = {}, krStockDb = {}, universe = [], krToYahoo = null } = {}) {
  const text = String(raw || '').normalize('NFKC').trim(); // full-width ＡＡＰＬ is AAPL
  if (!text) return { symbol: '', known: false, resolvedFrom: null };
  const typed = text.toUpperCase();
  const tickerShaped = /^[A-Z0-9.^=-]{1,10}$/.test(typed);
  const named = tickerShaped ? null : resolveRegisteredName(text, entries);
  const symbol = named || (/^\d{6}\.K[SQ]$/.test(typed) ? normalizeTickerInput(typed, { krStockDb, krToYahoo }) : typed);
  // The stored issuer key and its quote listing are separate identities. Only an exact registry resolves
  // a bare code; an unknown code is never assigned a guessed exchange or US dollar currency.
  let listingSymbol = symbol;
  if (/^\d{6}$/.test(symbol)) {
    const matches = [...new Set([...Object.keys(entries), ...(Array.isArray(universe) ? universe.map((row) => row?.sym || row) : [])]
      .filter((key) => key === `${symbol}.KS` || key === `${symbol}.KQ`))];
    listingSymbol = matches.length === 1 ? matches[0] : null;
    if (!matches.length && krStockDb?.[symbol] && typeof krToYahoo === 'function') {
      const mapped = krToYahoo(symbol);
      if (mapped === `${symbol}.KS` || mapped === `${symbol}.KQ`) listingSymbol = mapped;
    }
  }
  const known = isKnownSymbol(symbol, { entries, krStockDb, universe }) || (listingSymbol !== symbol && !!listingSymbol);
  return { symbol, listingSymbol, known, resolvedFrom: named && named !== typed ? text : null };
}
