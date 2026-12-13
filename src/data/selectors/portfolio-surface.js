// The 포트폴리오 surface as one computation over the stored holdings (the portfolio slice), the page's quotes, the
// screener rows and the app's USD/KRW close, plus the inputs the screen's 내 포트폴리오와 시장 read and ETF look-through
// take. The 포트폴리오 screen renders from it and the chat's holdings checks (src/ai/context/portfolio-check-lines.js)
// compute from it, so a holdings question asked before the screen has ever rendered gets the same checks.
import { listingCompletedClose } from '../../domain/market/session/listing-close.js';
import { derivePortfolioSurface } from '../../domain/portfolio/surface.js';
import { appUsdKrwClose } from '../../domain/portfolio/cash.js';
import { portfolioRowsForAI } from '../../domain/portfolio/portfolio-read.js';
import { readNumber as finite } from '../../domain/shared/number.js';
import { benchmarkRowFor, indexReturns } from '../../domain/market/indices/benchmarks.js';
import { currentRotationItems } from '../../domain/themes/produced-rotation.js';
import { buildCloseSeries, koreaMoveRecord } from '../../domain/briefing/market-read.js';
import { readRowNumber } from '../contracts/screener.js';
import { loadArtifact } from '../artifact-registry.js';
import { readMarketRegime } from './interpretation.js';

// A Korean holding is stored as its six digits while quotes, charts and screener rows key it
// with the exchange suffix (105560 -> 105560.KS). The portfolio reader resolves that listing symbol once and the surface rows
// carry it, so every row is looked up by row.listingSymbol instead of resolving the code again.
// Perf: one symbol map per read, shared by the close and sector lookups. A non-empty native store set is read in place;
// an empty one defers to the bridge, which owns the pre-publication fallback (screener-row-policy, same rule as
// scenario-outlook), then the bundled DB as before.
// Every row source is read and a row with a close wins, so an edit never falls back to a close-less source.
const closeField = (row) => finite(row?._valuationPrice ?? row?._valuationPePrice ?? row?._valuationPbPrice ?? row?.valuationPrice ?? row?.pePrice);
export function screenerRowsBySymbol(root, store = null) {
  const sources = [];
  try { sources.push(store?.getState?.()?.screener?.rows); } catch (_) { /* unreadable store */ }
  try { sources.push(typeof root?._aioGetCanonicalScreenerRows === 'function' ? root._aioGetCanonicalScreenerRows() : null); } catch (_) { /* legacy reader failed */ }
  sources.push(root?.SCREENER_DB);
  const map = new Map();
  for (const rows of sources) {
    if (!Array.isArray(rows)) continue;
    for (const row of rows) {
      const key = String(row?.sym || '').toUpperCase();
      if (!key) continue;
      const held = map.get(key);
      if (!held || (!(closeField(held) > 0) && closeField(row) > 0)) map.set(key, row);
    }
  }
  return map;
}

// A holding that is a US listing outside the screener universe is read on demand (session cache, the reader's
// two-at-a-time cap, at most eight new requests per render) and joins the symbol map with its own row; missing inputs
// stay missing (the listing carries no sector, so none is invented). The record's arrival re-renders ('aio:onDemandSymbol').
// `request: false` (the chat) reads the records already held and asks for none.
const ON_DEMAND_HOLDING_REQUESTS = 8;
export function withOnDemandHoldings(root, bySymbol, holdings, { request = true } = {}) {
  const records = new Map();
  if (typeof root?._aioOnDemandSymbol !== 'function') return records;
  let requested = 0;
  for (const holding of Array.isArray(holdings) ? holdings : []) {
    const symbol = String(holding?.symbol || holding?.ticker || '').trim().toUpperCase();
    if (!symbol || records.has(symbol) || bySymbol.has(symbol) || /^(?:\d{6}|.*\.K[SQ])$/.test(symbol)) continue;
    const record = root._aioOnDemandSymbol(symbol);
    if (record?.status === 'ready' && record.row) { records.set(symbol, record); bySymbol.set(symbol, record.row); }
    else if (request && !record && requested < ON_DEMAND_HOLDING_REQUESTS && typeof root._aioRequestOnDemandSymbol === 'function') {
      requested += 1;
      Promise.resolve(root._aioRequestOnDemandSymbol(symbol)).catch(() => {});
    }
  }
  return records;
}

export function screenerCloseOf(root, bySymbol, onDemand = new Map()) {
  return (symbol) => {
    const id = String(symbol || '').toUpperCase();
    const row = bySymbol.get(id);
    // The canonical valuation close first, as every other close reader does.
    const price = closeField(row);
    const own = onDemand.get(id)?.lastClose;
    if ((price == null || price <= 0) && own) return { price: own.price, date: own.date };
    if (price != null && price > 0) return { price, date: row?.factorSessionDate || null, changePct: finite(row?.ret1d) };
    // Any other completed close the page holds — an ETF's close in the market history, a KRX close held as
    // a quote (the daily-bar fallback) — through the one listing-close reader the 종목 hero uses.
    const close = listingCompletedClose({ symbol: id, row, history: root?._aioHistory || [], quote: root?._liveData?.[id] || null });
    return close ? { price: close.value, date: close.date } : null;
  };
}

export const screenerSectorOf = (bySymbol) => (symbol) => bySymbol.get(String(symbol || '').toUpperCase())?.sector || null;

/**
 * The surface of the stored holdings. The screen passes its store and `request: true` (it asks for missing on-demand
 * rows); the chat passes neither and reads the portfolio slice through AIO_ARCH, asking for nothing.
 * @returns {{ state: object|null, surface: object, bySymbol: Map, onDemand: Map, onDemandRows: object[], cashFx: object|null, liveData: object }}
 */
export function readPortfolioSurface({ root = globalThis, store = null, request = false, now = Date.now() } = {}) {
  let state = null;
  try { state = store ? store.getState()?.portfolio || null : root?.AIO_ARCH?.getState?.('portfolio') || null; } catch (_) { state = null; }
  const liveData = root?._liveData || {};
  const bySymbol = screenerRowsBySymbol(root, store);
  // Cash balances in other currencies convert with the app's own published USD/KRW close (date in the label).
  const cashFx = appUsdKrwClose(root?._aioHistory || globalThis._aioHistory || [], { now });
  const onDemand = withOnDemandHoldings(root, bySymbol, state?.holdings, { request });
  const surface = derivePortfolioSurface({ state, liveData, vix: liveData?.['^VIX'] || null, now, sectorOf: screenerSectorOf(bySymbol), closeOf: screenerCloseOf(root, bySymbol, onDemand), cashFx });
  return { state, surface, bySymbol, onDemand, onDemandRows: [...onDemand.values()].map((record) => record.row), cashFx, liveData };
}

/**
 * What may leave the browser about the holdings (ticker · sector · weight · return in the base currency, with the date):
 * the screen's AI reading and the chat's holdings line send the same rows. The sector is the screener row's, as on the screen.
 */
export function portfolioAiRows(root, surface, bySymbol = screenerRowsBySymbol(root)) {
  // The same symbol map the surface was built from (store rows, canonical rows, then SCREENER_DB): reading SCREENER_DB
  // alone gave an on-demand or store-only holding no sector here while the screen showed one.
  return portfolioRowsForAI(surface, { sectorOf: screenerSectorOf(bySymbol) });
}

/** buildPortfolioRead's input (domain/portfolio/portfolio-read.js); the screen and the chat build the same read from it. */
export function portfolioReadInput({ root, surface, onRegime = () => {}, onDemandRows = root?._aioPortfolioOnDemandRows }) {
  let rows = [];
  try { rows = typeof root?._aioGetCanonicalScreenerRows === 'function' ? root._aioGetCanonicalScreenerRows() || [] : []; } catch (_) { rows = []; }
  // Holdings outside the screener universe read with their on-demand rows (same normalization, own date).
  if (Array.isArray(onDemandRows) && onDemandRows.length) rows = [...rows, ...onDemandRows];
  const history = root?._aioHistory || [];
  const spy = rows.find((row) => row?.sym === 'SPY') || null;
  const spyReturn = readRowNumber(spy, 'ret3m', 'calculation');
  // US holdings are measured against SPY's adjusted return (dividends included, the same basis
  // as the stocks' and sector ETFs' returns); KRX holdings against the KOSPI/KOSDAQ price index.
  const marketReturnFor = (symbol) => {
    const bench = benchmarkRowFor(symbol, history);
    if (bench.market === 'US' && spyReturn != null) {
      // A null return is missing, not a 0% return.
      return { ret3m: spyReturn, label: 'S&P 500(SPY, 배당 포함)', asOf: spy.factorSessionDate || null };
    }
    // A stock's 3-month return is on adjusted closes (dividends in), an index here is a price index,
    // so dividends land in 종목 선택; the label says so rather than reading as a like-for-like comparison.
    return bench && bench.label ? { ...bench, label: `${bench.label}(가격 지수, 배당 제외)` } : bench;
  };
  // The USD/KRW 3-month return ends on the series' last close; that date travels with it so a holding whose
  // close is on another day has its FX effect held instead of mixing two windows.
  const usdkrwAsOf = buildCloseSeries(history, 'usdkrw').at(-1)?.date || null;
  return { surface, rows, benchmarkFor: (symbol) => benchmarkRowFor(symbol, history), marketReturnFor, usdkrwReturnPct: indexReturns(history, 'usdkrw').ret3m, usdkrwAsOf, rotation: currentRotationItems(root?._serverDataMeta?.rotationHistory, Date.now()), krRecord: koreaMoveRecord(history, { now: Date.now() }), themeMap: Array.isArray(root?.THEME_MAP) ? root.THEME_MAP : [], regime: readMarketRegime(root, onRegime) };
}

// The published S&P 500 weights (public-data/sp500-weights.json, IVV holdings) the 점검 look-through expands index
// trackers with. One load for the session; a failed load may be asked again.
let sp500Weights = null;
let sp500Load = null;
/** The S&P 500 weights once loaded (null before). */
export const loadedSp500Weights = () => sp500Weights;
/** Loads the weights once; resolves to them (or null). `onReady` runs when this call's load brought them. */
export function loadSp500Weights(root, onReady = null) {
  if (sp500Weights) return Promise.resolve(sp500Weights);
  const fetchFn = root?.fetch || globalThis.fetch;
  if (typeof fetchFn !== 'function') return Promise.resolve(null);
  sp500Load ||= loadArtifact(root || globalThis, 'sp500-weights.json')
    .then((data) => { if (data && Array.isArray(data.rows)) sp500Weights = data; else sp500Load = null; return sp500Weights; })
    .catch(() => { sp500Load = null; return null; });
  return sp500Load.then((data) => { if (data) onReady?.(); return data; });
}
