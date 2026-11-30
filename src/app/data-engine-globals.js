// The window names the classic scripts and the name-based readers still call for quotes, charts and the price state.
// The providers and the price state live in src/data, the quote cells in src/ui; module callers import them. The
// installed functions are the module functions themselves: a classic caller passes no root, so each reads globalThis,
// which is this page's window.
import { fetchYahooChartData } from '../data/providers/yahoo-chart.js';
import { LIVE_SYMBOLS } from '../data/providers/live-symbols.js';
import { fetchKrDynamicData } from '../data/providers/live-quotes.js';
import { validateQuoteCrossSources } from '../data/quality/quote-cross-source.js';
import { selectAtomicQuotes } from '../data/quality/atomic-quote.js';
import { installPriceState, writeQuoteBatch, setLiveData, applyStaticFallbacks, hardcodedQuoteFallbackAudit } from '../data/price-store.js';
import { createLiveQuoteSinks, installLiveQuoteSinks } from '../ui/components/live-quote-sinks.js';

// lightweight-charts loads on first chart use (index.html coordinateChartDependency). The 종목 차트
// (src/ui/components/stock-chart.js) reads window.LightweightCharts right after this fetch resolves, so while that
// screen is open the fetch also waits — in parallel, bounded — for the library instead of racing it.
function chartDataForScreen(root, symbol, range, interval, requestOptions) {
  var data = fetchYahooChartData(symbol, range, interval, requestOptions, root);
  var screen = typeof root.document !== 'undefined' ? root.document.getElementById('page-charts') : null; // the analysis slot's screen
  if (!screen || !screen.classList.contains('active') || typeof root.LightweightCharts !== 'undefined'
    || typeof root._aioEnsureChartLibrary !== 'function') return data;
  var library = Promise.race([
    Promise.resolve(root._aioEnsureChartLibrary('lwc')).catch(function() { return null; }),
    new Promise(function(resolve) { root.setTimeout(resolve, 8000); })
  ]);
  return Promise.all([data, library]).then(function(settled) { return settled[0]; });
}

// A quote batch: the store writes each quote and the batch; the quote cells are painted at the points the page has
// always painted them (after each stored quote, after the batch, after the screener rows).
export function applyLiveQuotes(quotes, root = globalThis) {
  const sinks = createLiveQuoteSinks(root);
  return writeQuoteBatch(quotes, { quote: sinks.paintQuote, quotes: sinks.paintQuoteBatch, snapshot: sinks.repaintDataSnapshot }, root);
}

export function installDataEngineGlobals(root = globalThis) {
  root._fetchYahooChartData = fetchYahooChartData; // js/aio-workspace.js, aio-qa-audits, home quote readers
  root._aioFetchYahooChartData = (symbol, range, interval, requestOptions) => chartDataForScreen(root, symbol, range, interval, requestOptions);
  root.LIVE_SYMBOLS = LIVE_SYMBOLS; // AIO.registerLiveSymbol and the coverage audits
  root.fetchKrDynamicData = fetchKrDynamicData; // js/aio-kr-data.js _aioEnsureKrDataLoaded
  root._aioSelectAtomicQuotes = selectAtomicQuotes; // the in-page test T853
  root.AIO = root.AIO || {};
  root.AIO.validateQuoteCrossSources = validateQuoteCrossSources; // the chat freshness preflight and the QA audits
  installPriceState(root); // _liveData, _dataSource, _quoteTimestamps: the classic bare-name readers see the store's objects
  installLiveQuoteSinks(root);
  root.applyLiveQuotes = (quotes) => applyLiveQuotes(quotes, root); // the in-page tests and the QA audit name list
  root.applyStaticFallbacks = () => applyStaticFallbacks((quotes) => applyLiveQuotes(quotes, root), root); // js/aio-ui.js DOMContentLoaded, src/app/boot-sequence.js
  root.AIO.getHardcodedQuoteFallbackAudit = hardcodedQuoteFallbackAudit; // the QA audits and the readiness report
  root._aioSetLiveData = (sym, data, meta) => setLiveData(sym, data, meta, root); // the snapshot seed (applyDataSnapshot), KR/portfolio chart fallbacks, src/legacy/market-snapshot-bridge.js
  return root;
}
