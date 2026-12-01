// The one way a chat tool turns what the model typed into a symbol: the app's own normaliser (a six-digit KRX code or a
// registered Korean name becomes `005930.KS`, a registered company name its ticker) and the app's own known-symbol check
// (name registry, KRX list, screener universe, US listings confirmed this session). Both are installed at boot by
// src/app/compatibility-globals.js. A symbol the app does not know is refused, never guessed.
import { INSTRUMENT_KINDS, marketInstrument } from '../../domain/instruments/market-instruments.js';

/** The canonical symbol for `raw`, or null when the app does not know it. */
export function resolveToolSymbol(root, raw) {
  // A cashtag ("$NVDA") is the ticker: one leading '$' is stripped.
  const text = String(raw ?? '').normalize('NFKC').trim().replace(/^\$(?=\S)/, '');
  if (!text || text.length > 40) return null;
  // An index, rate, currency, commodity or coin is read by its chart symbol or its registered word (market-instruments.js).
  const instrument = marketInstrument(text);
  if (instrument) return instrument.symbol;
  if (typeof root?._aioNormalizeTickerInput !== 'function' || typeof root?._aioIsKnownTicker !== 'function') return null;
  let symbol = '';
  try { symbol = String(root._aioNormalizeTickerInput(text) || '').trim().toUpperCase(); } catch (_) { return null; }
  if (!symbol) return null;
  try { return root._aioIsKnownTicker(symbol) ? symbol : null; } catch (_) { return null; }
}

const TICKER_SHAPED = /^\$?[A-Za-z]{1,5}(?:[.\-/][A-Za-z])?$/;

/**
 * A US listing outside the screener universe (SCHD, JEPI, SOXL) is a real symbol the app can read on demand, but the
 * known-symbol check learns it only after the official listing directory confirmed it. The tool runner asks for that
 * confirmation here, through the owner the search box and the watchlist use (_aioAcceptSymbol), before a tool resolves
 * its symbols. A name that is not listed stays unknown; a directory that does not answer within `timeoutMs` leaves it unknown too.
 */
export async function confirmListedSymbols(root, args, { timeoutMs = 4000 } = {}) {
  if (typeof root?._aioAcceptSymbol !== 'function') return;
  const asked = [args?.symbol, ...(Array.isArray(args?.symbols) ? args.symbols : []), args?.query]
    .filter((raw) => typeof raw === 'string' && TICKER_SHAPED.test(raw.normalize('NFKC').trim()) && !resolveToolSymbol(root, raw)).slice(0, 3);
  if (!asked.length) return;
  let timer = null;
  await Promise.race([
    Promise.all(asked.map((raw) => Promise.resolve().then(() => root._aioAcceptSymbol(raw.normalize('NFKC').trim().replace(/^\$/, ''))).catch(() => null))),
    new Promise((resolve) => { timer = setTimeout(resolve, timeoutMs); })
  ]);
  clearTimeout(timer);
}

/** The reader-facing name of a symbol: the registry's Korean or English name, the KRX name, else the symbol. */
export function symbolLabel(root, symbol) {
  const id = String(symbol || '').toUpperCase();
  const instrument = marketInstrument(id);
  if (instrument) return instrument.label;
  const entry = root?.AIO_TICKER_NAME_REGISTRY?.entries?.[id];
  const kr = root?.KR_STOCK_DB?.[id.replace(/\.K[SQ]$/, '')]?.name;
  return String(entry?.kr || kr || entry?.en || id);
}

export const unknownSymbolText = (raw) => `등록되지 않은 종목입니다: ${String(raw ?? '').slice(0, 40)}. 화면에 등록된 티커나 회사 이름으로만 요청할 수 있습니다.`;
/** A tool that reads company facts answers an index, currency, commodity or coin with where its facts are. */
export const instrumentOnlyText = (symbol) => { const item = marketInstrument(symbol); return item ? `${item.label}은(는) ${INSTRUMENT_KINDS[item.kind]}라 기업 자료가 없습니다. 가격 수준과 추세는 technicals·price_history, 배경은 macro·news로 읽습니다.` : ''; };
export const isKrSymbol =(symbol) => /\.K[SQ]$/i.test(String(symbol || ''));
