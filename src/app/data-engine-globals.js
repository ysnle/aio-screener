// The window names the classic scripts and the name-based readers still call for quotes and charts. The providers
// live in src/data; module callers import them. The installed functions are the module functions themselves: a classic
// caller passes no root, so each reads globalThis, which is this page's window.
import { fetchYahooChartData } from '../data/providers/yahoo-chart.js';
import { LIVE_SYMBOLS } from '../data/providers/live-symbols.js';
import { fetchKrDynamicData } from '../data/providers/live-quotes.js';
import { validateQuoteCrossSources } from '../data/quality/quote-cross-source.js';
import { selectAtomicQuotes } from '../data/quality/atomic-quote.js';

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

export function installDataEngineGlobals(root = globalThis) {
  root._fetchYahooChartData = fetchYahooChartData; // js/aio-workspace.js, aio-qa-audits, home quote readers
  root._aioFetchYahooChartData = (symbol, range, interval, requestOptions) => chartDataForScreen(root, symbol, range, interval, requestOptions);
  root.LIVE_SYMBOLS = LIVE_SYMBOLS; // AIO.registerLiveSymbol and the coverage audits
  root.fetchKrDynamicData = fetchKrDynamicData; // js/aio-kr-data.js _aioEnsureKrDataLoaded
  root._aioSelectAtomicQuotes = selectAtomicQuotes; // applyLiveQuotes (js/aio-data.js)
  root.AIO = root.AIO || {};
  root.AIO.validateQuoteCrossSources = validateQuoteCrossSources; // the chat freshness preflight and the QA audits
  return root;
}
