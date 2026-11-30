// Recorded-shape provider answers for the browser quote and chart providers (src/data/providers/yahoo-chart.js,
// live-quotes.js, src/data/quality/quote-cross-source.js, atomic-quote.js, the chart-screen wrapper in
// src/app/data-engine-globals.js). Each scenario runs against a mocked page root; `expected.json` holds the result, the
// ordered calls the provider made into the page (requests, sinks, events, logs, timers) and the page state it left.
// The answers are built from what the parsers read: Yahoo v8 chart and v7 spark JSON, CoinGecko simple price, Naver
// rows already in Yahoo shape. scripts/fixtures/pipeline-semantics/quote-providers.mjs compares a fresh run with it.
export const NOW = Date.parse('2026-11-30T01:00:00Z');
const SEC = Math.floor(NOW / 1000);

export class FixedDate extends Date {
  constructor(...args) { if (args.length) super(...args); else super(NOW); }
  static now() { return NOW; }
}

// Inputs are copied as JSON (an undefined field is absent, as in a parsed answer); records keep undefined visible.
const copy = (value) => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
const clone = (value) => JSON.parse(JSON.stringify(value, (_, v) => (typeof v === 'function' ? '[fn]' : v === undefined ? '[undefined]' : v)) ?? 'null');

const CHART = 'https://query1.finance.yahoo.com/v8/finance/chart/';
const meta = (symbol, price, extra = {}) => ({ symbol, currency: 'USD', regularMarketPrice: price, previousClose: price * 0.99, regularMarketTime: SEC - 120, marketState: 'REGULAR', ...extra });
const sparkOf = (metas) => ({ spark: { result: metas.map((m) => ({ symbol: m.symbol, response: [{ meta: m }] })) } });
const chartOf = (m, bars) => ({ chart: { result: [{ meta: m, timestamp: bars ? bars.timestamp : [SEC - 86400, SEC], indicators: bars ? bars.indicators : { quote: [{ close: [m.regularMarketPrice * 0.99, m.regularMarketPrice] }] } }] } });
const sparkSymbols = (url) => decodeURIComponent(url.split('symbols=')[1].split('&')[0]).split(',');
const chartSymbol = (url) => decodeURIComponent(url.slice(CHART.length).split('?')[0]);
const cgBody = { bitcoin: { usd: 91000, usd_24h_change: -1.25, usd_market_cap: 1.8e12, usd_24h_vol: 3.1e10, last_updated_at: SEC - 30 },
  ethereum: { usd: 3100, usd_24h_change: 0.5, last_updated_at: SEC - 40 } };
const many = (n, prefix = 'T') => Array.from({ length: n }, (_, i) => `${prefix}${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`);

// The page root a provider runs against. Every page function it calls is recorded in order.
export function makeWorld(spec = {}) {
  const log = [];
  const rec = (name, fn) => (...args) => { log.push([name, clone(args)]); return fn ? fn(...args) : undefined; };
  const timers = [];
  let timerSeq = 100;
  let applyCalls = 0;
  const state = {};
  const proxySource = spec.proxyFactory ? spec.proxyFactory() : spec.proxy;
  const answer = (source, url) => {
    const value = source ? source(url) : undefined;
    if (value === undefined || value instanceof Error) throw value || new Error('offline');
    return value;
  };
  const root = {
    _aioLog: rec('_aioLog'),
    fetchViaProxy: spec.noProxy ? undefined : (url, opts = {}) => {
      const entry = ['fetchViaProxy', clone([url, opts])];
      log.push(entry);
      return Promise.resolve().then(() => {
        const payload = copy(answer(proxySource, url));
        if (typeof opts.accept === 'function') {
          const verdict = !!opts.accept(payload);
          entry.push({ accept: verdict });
          if (!verdict) throw new Error('rejected');
        }
        if (spec.transport && payload && typeof payload === 'object') payload._aioTransport = { provider: spec.transport };
        return payload;
      });
    },
    fetchWithTimeout: (url, opts, ms) => {
      log.push(['fetchWithTimeout', clone([url, opts, ms])]);
      return Promise.resolve().then(() => {
        const r = answer(spec.direct, url);
        return { ok: r.ok !== false, status: r.status || 200, json: async () => copy(r.body), text: async () => (typeof r.body === 'string' ? r.body : JSON.stringify(r.body)) };
      });
    },
    _getApiKey: rec('_getApiKey', () => spec.workerUrl || ''),
    applyLiveQuotes: (quotes) => {
      applyCalls += 1;
      log.push(['applyLiveQuotes', quotes.map((q) => q.symbol)]);
      state.lastApplied = clone(quotes);
      if (spec.applyThrowsAt && applyCalls === spec.applyThrowsAt) throw new Error('sink failed');
    },
    showDataError: rec('showDataError'),
    updateDataStatusError: rec('updateDataStatusError'),
    _reportApiOk: rec('_reportApiOk'),
    _reportApiError: rec('_reportApiError'),
    _markFetch: rec('_markFetch'),
    _aioMarketSnapshotMeta: spec.snapshotMeta && copy(spec.snapshotMeta),
    _previousPrices: spec.previousPrices && copy(spec.previousPrices),
    _sessionLivePrices: spec.sessionLivePrices && copy(spec.sessionLivePrices),
    _aioCryptoQuoteAt: spec.cryptoQuoteAt,
    AIO_CROSS_SOURCE_QUOTE_CACHE: spec.crossCache ? copy(spec.crossCache) : undefined,
    DATA_SNAPSHOT: spec.noSnapshot ? undefined : {},
    LightweightCharts: spec.chartLibraryLoaded ? {} : undefined,
    _aioEnsureChartLibrary: spec.library ? rec('_aioEnsureChartLibrary', () => (spec.library === 'reject' ? Promise.reject(new Error('cdn')) : spec.library === 'pending' ? new Promise(() => {}) : Promise.resolve({}))) : undefined,
    document: {
      dispatchEvent: (event) => { log.push(['dispatchEvent', event.type, clone(event.detail)]); return true; },
      getElementById: (id) => (spec.activeScreen && id === spec.activeScreen.id ? { classList: { contains: (c) => c === 'active' && spec.activeScreen.active } } : null)
    },
    dispatchEvent: (event) => { log.push(['window.dispatchEvent', event.type, clone(event.detail)]); return true; },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init && init.detail; } },
    setTimeout: (fn, ms) => { timerSeq += 1; log.push(['setTimeout', ms, timerSeq]); timers.push({ fn, ms, id: timerSeq }); return timerSeq; },
    clearTimeout: rec('clearTimeout')
  };
  // The page always has the Naver collector (src/data/providers/naver-kr.js); `naver: null` leaves it out.
  const naver = spec.naver === undefined ? [] : spec.naver;
  if (naver !== null) root.fetchKrNaverQuotes = rec('fetchKrNaverQuotes', () => (naver === 'throw' ? Promise.reject(new Error('naver down')) : naver === 'reject-string' ? Promise.reject('naver down') : Promise.resolve(copy(naver))));
  if (spec.critical10) root._aioGetCritical10Symbols = () => spec.critical10.slice();
  if (!spec.noAIO) {
    root.AIO = {
      getLiveCoverage: spec.coverage === undefined ? undefined : rec('getLiveCoverage', () => (spec.coverage === 'throw' ? (() => { throw new Error('coverage'); })() : copy(spec.coverage))),
      scheduleSnapshotStaleBanner: rec('scheduleSnapshotStaleBanner'),
      recordCrossSourceQuote: rec('recordCrossSourceQuote'),
      getCrossSourceQuoteValidation: rec('getCrossSourceQuoteValidation', (sym) => ({ symbol: sym, status: (spec.crossStatus && spec.crossStatus[sym]) || 'single_source' })),
      evaluateDataTruth: spec.truth ? rec('evaluateDataTruth', (sym) => (spec.truth[sym] === undefined ? null : copy(spec.truth[sym]))) : undefined
    };
    if (spec.core) root.AIO.CORE_LIVE_SYMBOLS = spec.core.slice();
    if (spec.verifyKr) root.AIO.quoteBasis = { verifyKr: rec('verifyKr', (q) => (spec.verifyKr[q.symbol] === undefined ? null : copy(spec.verifyKr[q.symbol]))) };
    if (spec.validator) root.AIO.validateQuoteCrossSources = rec('validateQuoteCrossSources', () => (spec.validator === 'reject' ? Promise.reject(new Error('validator down')) : Promise.resolve({ status: 'verified' })));
  }
  if (spec.timerId) root._aioCrossSourceValidationTimer = spec.timerId;
  root.window = root;
  const snapshot = () => clone({
    proxyHealth: root._proxyHealth, priceWarnShown: root._priceWarnShown, sessionLivePrices: root._sessionLivePrices,
    cryptoQuoteAt: root._aioCryptoQuoteAt, dataSnapshot: root.DATA_SNAPSHOT, crossCache: root.AIO_CROSS_SOURCE_QUOTE_CACHE,
    crossTimer: root._aioCrossSourceValidationTimer, lastApplied: state.lastApplied
  });
  return { root, log, timers, snapshot };
}

const flush = async () => { for (let i = 0; i < 6; i += 1) await new Promise((resolve) => setImmediate(resolve)); };

// Runs one provider call to completion: pending timers fire (in order) until the call settles, then the ones it left.
export async function drive(world, call) {
  const outcome = { settled: false };
  Promise.resolve().then(call).then((value) => { outcome.settled = true; outcome.value = value; }, (error) => { outcome.settled = true; outcome.error = String(error && error.message || error); });
  for (let round = 0; round < 40 && !outcome.settled; round += 1) {
    await flush();
    if (!outcome.settled && world.timers.length) { const t = world.timers.shift(); world.log.push(['fire', t.id]); t.fn(); }
  }
  await flush();
  while (world.timers.length) { const t = world.timers.shift(); world.log.push(['fire', t.id]); t.fn(); await flush(); }
  return clone({ result: outcome.settled ? ('error' in outcome ? { threw: outcome.error } : outcome.value) : '[never settled]', calls: world.log, state: world.snapshot() });
}

const bars = (closes, adj, extra = {}) => ({
  timestamp: closes.map((_, i) => SEC - (closes.length - i) * 86400),
  indicators: { quote: [{ open: closes.map((c) => c), high: closes.map((c) => (c == null ? c : c + 1)), low: closes.map((c) => (c == null ? c : c - 1)), close: closes, volume: closes.map(() => 1000) }], ...(adj === undefined ? {} : { adjclose: [{ adjclose: adj }] }), ...extra }
});
const chartAnswer = (symbol, b, metaExtra = {}) => () => ({ chart: { result: [{ meta: { symbol, regularMarketPrice: 100, ...metaExtra }, ...b }] } });

export const scenarios = [
  // ── Yahoo v8 chart ──
  { id: 'chart-complete-adjusted', kind: 'chart', args: ['NVDA', '1y', '1d'], spec: { transport: 'worker', proxy: chartAnswer('NVDA', bars([100, 101, 102], [99, 100, 101])) } },
  { id: 'chart-partial-adjusted', kind: 'chart', args: ['AAPL', '6mo', '1d'], spec: { proxy: chartAnswer('AAPL', bars([100, 101, 102], [99, null, 101])) } },
  { id: 'chart-no-adjusted', kind: 'chart', args: ['SPY', '5d', '1d'], spec: { proxy: chartAnswer('SPY', bars([100, 101])) } },
  { id: 'chart-misaligned-adjusted', kind: 'chart', args: ['QQQ', '1mo', '1d'], spec: { proxy: chartAnswer('QQQ', bars([100, 101, 102], [99, 100])) } },
  { id: 'chart-stale-and-empty-bars', kind: 'chart', args: ['IWM', '1mo', '1d'], spec: { proxy: chartAnswer('IWM', bars([null, 0, -1, 50, 51], [null, 0, 1, 49, 50])) } },
  { id: 'chart-lowercase-symbol-identity', kind: 'chart', args: ['brk-b', '2y', '1wk'], spec: { proxy: chartAnswer('BRK-B', bars([400, 401], [400, 401])) } },
  { id: 'chart-identity-mismatch', kind: 'chart', args: ['NVDA', '1y', '1d'], spec: { proxy: chartAnswer('AMD', bars([100], [100])) } },
  { id: 'chart-empty-result', kind: 'chart', args: ['NVDA', '1y', '1d'], spec: { proxy: () => ({ chart: { result: [] } }) } },
  { id: 'chart-no-timestamps', kind: 'chart', args: ['NVDA', '1y', '1d'], spec: { proxy: () => ({ chart: { result: [{ meta: { symbol: 'NVDA' }, timestamp: [], indicators: { quote: [{}] } }] } }) } },
  { id: 'chart-relay-error', kind: 'chart', args: ['NVDA', '1y', '1d'], spec: {} },
  { id: 'chart-defaults-and-signal', kind: 'chart', args: ['^GSPC', undefined, undefined, { signal: { aborted: false } }], spec: { proxy: chartAnswer('^GSPC', bars([5000, 5010], [5000, 5010])) } },
  { id: 'chart-no-relay-direct-fetch', kind: 'chart', args: ['MSFT', '1y', '1d'], spec: { noProxy: true, direct: () => ({ body: chartAnswer('MSFT', bars([300, 301], [300, 301]))() }) } },
  { id: 'chart-no-relay-direct-error', kind: 'chart', args: ['MSFT', '1y', '1d'], spec: { noProxy: true } },
  { id: 'chart-missing-symbol', kind: 'chart', args: ['', '1y', '1d'], spec: {} },
  { id: 'chart-quote-arrays-missing', kind: 'chart', args: ['TSLA', '1y', '1d'], spec: { proxy: () => ({ chart: { result: [{ meta: { symbol: 'TSLA' }, timestamp: [SEC], indicators: { quote: [{ close: [200] }] } }] } }) } },
  // ── chart-screen wrapper (window._aioFetchYahooChartData) ──
  { id: 'screen-not-on-charts', kind: 'chartScreen', args: ['NVDA', '1y', '1d'], spec: { library: 'resolve', proxy: chartAnswer('NVDA', bars([1, 2], [1, 2])) } },
  { id: 'screen-charts-waits-for-library', kind: 'chartScreen', args: ['NVDA', '2y', '1d'], spec: { activeScreen: { id: 'page-charts', active: true }, library: 'resolve', proxy: chartAnswer('NVDA', bars([1, 2], [1, 2])) } },
  { id: 'screen-charts-library-rejects', kind: 'chartScreen', args: ['NVDA', '2y', '1d'], spec: { activeScreen: { id: 'page-charts', active: true }, library: 'reject', proxy: chartAnswer('NVDA', bars([1, 2], [1, 2])) } },
  { id: 'screen-charts-library-never-loads', kind: 'chartScreen', args: ['NVDA', '2y', '1d'], spec: { activeScreen: { id: 'page-charts', active: true }, library: 'pending', proxy: chartAnswer('NVDA', bars([1, 2], [1, 2])) } },
  { id: 'screen-charts-library-already-loaded', kind: 'chartScreen', args: ['NVDA', '2y', '1d'], spec: { activeScreen: { id: 'page-charts', active: true }, chartLibraryLoaded: true, library: 'resolve', proxy: chartAnswer('NVDA', bars([1, 2], [1, 2])) } },
  { id: 'screen-charts-inactive', kind: 'chartScreen', args: ['NVDA', '2y', '1d'], spec: { activeScreen: { id: 'page-charts', active: false }, library: 'resolve', proxy: chartAnswer('NVDA', bars([1, 2], [1, 2])) } },
  { id: 'screen-charts-no-loader', kind: 'chartScreen', args: ['NVDA', '2y', '1d'], spec: { activeScreen: { id: 'page-charts', active: true }, proxy: chartAnswer('NVDA', bars([1, 2], [1, 2])) } },
  // ── quote group planner ──
  { id: 'plan-dedupe-validate', kind: 'plan', args: [['NVDA', 'NVDA', 'BRK-B', '<bad>'], ['^GSPC', 'KRW=X']] },
  { id: 'plan-empty', kind: 'plan', args: [null, undefined] },
  { id: 'plan-normalise-and-split', kind: 'plan', args: [[' nvda ', 'aapl', 'ABCDEFGHIJKLMNOPQRSTU', 'ABCDEFGHIJKLMNOPQRST', '', null, '005930.ks', 'es=f', '-BAD'], many(9)] },
  // ── KR dynamic task ──
  { id: 'kr-dynamic-naver', kind: 'krDynamic', spec: { naver: [{ symbol: '^KS11', regularMarketPrice: 2600, _source: 'live:naver' }] } },
  { id: 'kr-dynamic-no-collector', kind: 'krDynamic', spec: { naver: null } },
  { id: 'kr-dynamic-collector-rejects', kind: 'krDynamic', spec: { naver: 'reject-string' } },
  // ── live quotes ──
  { id: 'quotes-all-sources-answer', kind: 'quotes', args: [['NVDA', 'aapl', '005930.KS'], { failures: 0 }], spec: {
    core: ['^GSPC', 'KRW=X'], critical10: ['^GSPC', 'NVDA'], validator: 'resolve', coverage: { coreOk: true, ratio: 1 }, transport: 'worker',
    direct: (url) => (url.includes('coingecko') ? { body: cgBody } : undefined),
    naver: [{ symbol: '005930.KS', regularMarketPrice: 70000, regularMarketChangePercent: 1.2, _source: 'live:naver' }],
    proxy: (url) => (url.includes('/v7/finance/spark') ? sparkOf(sparkSymbols(url).map((s) => meta(s, s === 'KRW=X' ? 1400 : s === '^GSPC' ? 6000 : s.endsWith('.KS') ? 69900 : 150))) : undefined) } },
  { id: 'quotes-spark-miss-chart-fallback', kind: 'quotes', args: [['NVDA', 'AAPL', 'TSLA'], { failures: 1 }], spec: {
    core: ['^GSPC', 'KRW=X'], cryptoQuoteAt: NOW - 1000, coverage: { coreOk: true },
    proxy: (url) => {
      if (url.includes('/v7/finance/spark')) return sparkOf([meta('^GSPC', 6000), meta('WRONG', 10)]);
      const sym = chartSymbol(url);
      if (sym === 'NVDA') return chartOf(meta('NVDA', 151, { previousClose: undefined, chartPreviousClose: 140 }));
      if (sym === 'KRW=X') return chartOf(meta('KRW=X', 3000));
      if (sym === 'TSLA') return chartOf(meta('TSLA', 0));
      return undefined;
    } } },
  { id: 'quotes-crypto-through-worker', kind: 'quotes', args: [[], { failures: 0 }], spec: {
    core: ['BTC-USD'], workerUrl: 'https://worker.example', coverage: { coreOk: true },
    direct: (url) => (url.startsWith('https://worker.example') ? { body: '  ' + JSON.stringify(cgBody) + '\n' } : new Error('cors')) } },
  { id: 'quotes-crypto-not-ok-no-worker', kind: 'quotes', args: [[], { failures: 0 }], spec: { core: ['^GSPC'], direct: () => ({ ok: false, status: 429, body: {} }) } },
  { id: 'quotes-crypto-worker-fails', kind: 'quotes', args: [[], undefined], spec: { core: ['^GSPC'], workerUrl: 'https://worker.example', direct: () => new Error('down') } },
  { id: 'quotes-nothing-answers-first', kind: 'quotes', args: [['NVDA'], { failures: 0 }], spec: { core: ['^GSPC'] } },
  { id: 'quotes-nothing-answers-third', kind: 'quotes', args: [['NVDA'], { failures: 2 }], spec: { core: ['^GSPC'] } },
  { id: 'quotes-nothing-answers-backoff-cap', kind: 'quotes', args: [['NVDA'], { failures: 9 }], spec: { core: ['^GSPC'] } },
  { id: 'quotes-nothing-answers-snapshot', kind: 'quotes', args: [['NVDA'], { failures: 0 }], spec: { core: ['^GSPC'], snapshotMeta: { count: 16, asOf: '2026-11-29T21:00:00Z' } } },
  { id: 'quotes-proxy-dead-snapshot', kind: 'quotes', args: [many(40), { failures: 0 }], spec: { core: ['^GSPC'], snapshotMeta: { count: 16 } } },
  { id: 'quotes-proxy-dead-no-snapshot', kind: 'quotes', args: [many(40), { failures: 0 }], spec: { core: ['^GSPC'], snapshotMeta: { count: 0 } } },
  { id: 'quotes-price-validation', kind: 'quotes', args: [['NVDA', 'AAPL', '^VIX', 'KRW=X', '005930.KS', 'EURUSD=X'], { failures: 0 }], spec: {
    core: [], coverage: { coreOk: true }, cryptoQuoteAt: NOW,
    previousPrices: { NVDA: 100, AAPL: 100, 'KRW=X': 1400, '005930.KS': 50000, 'EURUSD=X': 1.1 }, sessionLivePrices: { NVDA: 100, '005930.KS': 50000, 'EURUSD=X': 1.1 },
    proxy: (url) => {
      const price = { NVDA: 200, AAPL: 300, '^VIX': 150, 'KRW=X': 1410, '005930.KS': 64000, 'EURUSD=X': 1.25 };
      if (url.includes('/v7/finance/spark')) return sparkOf(sparkSymbols(url).map((s) => meta(s, price[s])));
      const sym = chartSymbol(url);
      return price[sym] ? chartOf(meta(sym, price[sym])) : undefined;
    } } },
  { id: 'quotes-extended-sessions', kind: 'quotes', args: [['NVDA', 'AAPL', 'TSLA', 'MSFT', 'AMD', 'INTC'], { failures: 0 }], spec: {
    core: [], coverage: { coreOk: true }, cryptoQuoteAt: NOW,
    proxy: (url) => (url.includes('/v7/finance/spark') ? sparkOf([
      meta('NVDA', 150, { marketState: 'PRE', preMarketPrice: 152, preMarketChangePercent: 1.3 }),
      meta('AAPL', 200, { marketState: 'postpost', postMarketPrice: 198, postMarketChangePercent: undefined }),
      meta('TSLA', 300, { previousClose: undefined, chartPreviousClose: 280 }),
      meta('MSFT', 400, { previousClose: undefined }),
      meta('AMD', 120, { regularMarketChangePercent: 2.5, regularMarketChange: 3, marketState: 'PRE', preMarketPrice: 0 }),
      meta('INTC', 30, { previousClose: 29, chartPreviousClose: 25 })
    ]) : undefined) } },
  { id: 'quotes-naver-throws-partial-core', kind: 'quotes', args: [['NVDA'], { failures: 0 }], spec: {
    core: ['^GSPC', 'KRW=X'], naver: 'throw', noSnapshot: true, coverage: { coreOk: false, ratio: 0.5 },
    proxy: (url) => (url.includes('/v7/finance/spark') ? sparkOf([meta('^GSPC', 6000), meta('NVDA', 150)]) : undefined) } },
  { id: 'quotes-coverage-throws', kind: 'quotes', args: [['NVDA'], { failures: 0 }], spec: {
    core: [], coverage: 'throw', cryptoQuoteAt: NOW, proxy: (url) => (url.includes('/v7/finance/spark') ? sparkOf([meta('NVDA', 150)]) : undefined) } },
  { id: 'quotes-sink-throws-fatal', kind: 'quotes', args: [['NVDA'], { failures: 4 }], spec: {
    core: ['^GSPC'], naver: [], applyThrowsAt: 1, cryptoQuoteAt: NOW,
    proxy: (url) => (url.includes('/v7/finance/spark') ? sparkOf([meta('^GSPC', 6000)]) : undefined) } },
  { id: 'quotes-no-aio-default-core', kind: 'quotes', args: [[' nvda ', 'NVDA', '<bad>', '', null, 'brk-b'], { failures: 0 }], spec: {
    noAIO: true, cryptoQuoteAt: NOW,
    proxy: (url) => (url.includes('/v7/finance/spark') ? sparkOf(sparkSymbols(url).filter((s) => s !== '<BAD>').map((s) => meta(s, s === 'KRW=X' ? 1400 : s === '^GSPC' ? 6000 : s === '^VIX' ? 18 : s === '^SKEW' ? 140 : s === 'CL=F' ? 70 : s === 'GC=F' ? 2600 : s === 'DX-Y.NYB' ? 100 : s.startsWith('^K') ? 2600 : 150))) : undefined) } },
  { id: 'quotes-many-groups-interim-applies', kind: 'quotes', args: [many(72), { failures: 0 }], spec: {
    core: [], coverage: { coreOk: true }, cryptoQuoteAt: NOW, validator: 'resolve',
    proxy: (url) => (url.includes('/v7/finance/spark') ? sparkOf(sparkSymbols(url).map((s, i) => meta(s, 10 + i))) : undefined) } },
  { id: 'quotes-rescue-picks-up-misses', kind: 'quotes', args: [['NVDA', 'AAPL'], { failures: 0 }], spec: {
    core: ['^GSPC', 'KRW=X'], coverage: { coreOk: true }, cryptoQuoteAt: NOW,
    proxyFactory: () => { const seen = {}; return (url) => {
      if (url.includes('/v7/finance/spark')) return undefined;
      const sym = chartSymbol(url); seen[sym] = (seen[sym] || 0) + 1;
      return seen[sym] >= 2 || sym === '^GSPC' ? chartOf(meta(sym, sym === 'KRW=X' ? 1400 : sym === '^GSPC' ? 6000 : 150)) : undefined;
    }; } } },
  // ── cross-source validation ──
  { id: 'cross-kr-crypto-us-mix', kind: 'cross', args: [['005930.KS', 'BTC-USD', 'NVDA', '^KS11', 'eth-usd', '005930.ks'], { reason: 'fixture', limit: 4 }], spec: {
    verifyKr: { '005930.KS': { pct: 1.1, prevClose: 69200 } }, truth: { 'BTC-USD': { status: 'warn', symbol: 'BTC-USD' } }, crossStatus: { NVDA: 'verified', '^KS11': 'warn' },
    direct: (url) => (url.includes('ids=bitcoin') ? { body: { bitcoin: { usd: 91000, usd_24h_change: -1, last_updated_at: SEC } } } : undefined),
    proxy: (url) => (url.includes('005930.KS') ? chartOf(meta('005930.KS', 70000, { previousClose: 69000 })) : url.includes('%5EKS11') ? chartOf(meta('^KS11', 2600, { previousClose: 2580 })) : undefined) } },
  { id: 'cross-cache-and-blocked', kind: 'cross', args: [['NVDA', 'BTC-USD', 'ETH-USD', '000660.KS', 'SOL-USD'], { force: false }], spec: {
    crossCache: { NVDA: { symbol: 'NVDA', sources: {}, updatedAt: 1, lastFetchAt: NOW - 60000 }, 'BTC-USD': { symbol: 'BTC-USD', sources: { x: 1 }, updatedAt: 1, lastFetchAt: NOW - 600000 } },
    crossStatus: { NVDA: 'mismatch', 'ETH-USD': 'warn_mismatch' },
    direct: (url) => (url.includes('ids=ethereum') ? { body: { ethereum: { usd: 0 } } } : url.includes('ids=solana') ? { ok: false, body: {} } : undefined),
    proxy: (url) => (url.includes('000660.KS') ? chartOf(meta('000660.KS', 0, { previousClose: 0 })) : undefined) } },
  { id: 'cross-force-limit-clamp', kind: 'cross', args: [many(60, 'X').map((s, i) => (i % 3 === 0 ? s + '.KS' : s)), { force: true, limit: 100 }], spec: {
    crossCache: { 'XAA.KS': { symbol: 'XAA.KS', sources: {}, updatedAt: 1, lastFetchAt: NOW } }, verifyKr: {},
    proxy: (url) => chartOf(meta(chartSymbol(url), 1000, { previousClose: 990 })) } },
  { id: 'cross-default-limit-no-basis', kind: 'cross', args: [many(30, 'K').map((s) => s + '.KQ'), undefined], spec: {
    proxy: (url) => chartOf(meta(chartSymbol(url), 500, { previousClose: undefined, regularMarketPrice: 0 })) } },
  { id: 'cross-price-from-previous-close', kind: 'cross', args: [['^KQ11', '123456'], { limit: 0 }], spec: {
    proxy: (url) => chartOf(meta(chartSymbol(url), 0, { regularMarketPrice: undefined, previousClose: 870 })) } },
  { id: 'cross-empty', kind: 'cross', args: [[], {}], spec: {} },
  // ── cross-source scheduling ──
  { id: 'schedule-no-aio', kind: 'schedule', args: [['NVDA'], 'x'], spec: { noAIO: true } },
  { id: 'schedule-no-validator', kind: 'schedule', args: [['NVDA'], 'x'], spec: {} },
  { id: 'schedule-empty-symbols', kind: 'schedule', args: [['', null], 'x'], spec: { validator: 'resolve' } },
  { id: 'schedule-fires-validator', kind: 'schedule', args: [[' nvda', 'NVDA', 'krw=x'], undefined], spec: { validator: 'resolve', timerId: 7 } },
  { id: 'schedule-validator-rejects', kind: 'schedule', args: [['NVDA'], 'post-live-quotes-cross-source'], spec: { validator: 'reject' } },
  // ── atomic quote envelope ──
  { id: 'atomic-normalize', kind: 'normalize', args: [[
    null, {}, { symbol: 'X', regularMarketPrice: 0 }, { symbol: 'X', regularMarketPrice: 'abc' },
    { symbol: ' aaa ', regularMarketPrice: '100', regularMarketChange: null, regularMarketChangePercent: null },
    { symbol: 'AAA', regularMarketPrice: 100, regularMarketChange: 0, regularMarketChangePercent: 0 },
    { symbol: 'AAA', regularMarketPrice: 100, regularMarketPreviousClose: 95, regularMarketChangePercent: 5.2, regularMarketTime: SEC },
    { symbol: 'AAA', regularMarketPrice: 100, regularMarketPreviousClose: 95, regularMarketChangePercent: 5.6 },
    { symbol: 'AAA', regularMarketPrice: 100, chartPreviousClose: 95, regularMarketChangePercent: 9, regularMarketChange: '', observedAt: '2026-11-30T00:00:00Z' },
    { symbol: '^KS11', regularMarketPrice: 2600, regularMarketChangePercent: 1.5, regularMarketChange: 30, _source: 'live:naver', cgLastUpdated: SEC - 5 },
    { symbol: '^KQ11', regularMarketPrice: 870, regularMarketPreviousClose: 860, postMarketTime: NOW - 1000, currencyCode: 'krw', units: 'pt' },
    { symbol: 'BTC-USD', regularMarketPrice: 91000, regularMarketPreviousClose: -1, preMarketTime: 'not a date', fetchedAt: '2026-11-30T00:30:00Z',
      sourceKind: ' t3_public_delayed ', allowedUse: '', allowedUseCeiling: 'reference', quality: { status: 'CURRENT' }, rightsId: 12, currency: 'usd' },
    { symbol: 'EUR', regularMarketPrice: 1.1, fetchedAt: 'garbage', qualityStatus: 'STALE', quality: 'x', rightsId: '', unit: 'eur' }
  ], NOW] },
  { id: 'atomic-normalize-default-now', kind: 'normalize', args: [[{ symbol: 'AAA', regularMarketPrice: 5 }], undefined] },
  { id: 'atomic-select', kind: 'select', args: [[
    { symbol: '^KS11', regularMarketPrice: 6755.75, regularMarketPreviousClose: 6755.75, regularMarketChange: 0, regularMarketChangePercent: 0, _source: 'live:yahoo-v7-batch', observedAt: '2026-07-29T09:00:00Z' },
    { symbol: '^KS11', regularMarketPrice: 5663.24, regularMarketPreviousClose: 6023.66, regularMarketChange: -360.42, regularMarketChangePercent: -5.98, _source: 'live:naver', observedAt: '2026-07-29T09:12:00Z' },
    { symbol: 'AAA', regularMarketPrice: 100, _source: 'live:yahoo-v7-batch', regularMarketTime: 1787918000 },
    { symbol: 'AAA', regularMarketPrice: 102, _source: 'live:yahoo-proxy', regularMarketTime: 1787918400 },
    { symbol: 'AAA', regularMarketPrice: 103, fetchedAt: '2026-11-30T00:59:00Z' },
    { symbol: 'BBB', regularMarketPrice: 10, _source: 'live:stooq' }, { symbol: 'BBB', regularMarketPrice: 11, _source: 'live:yahoo-direct' },
    { symbol: 'BBB', regularMarketPrice: 12, _source: 'live:yahoo-direct', regularMarketPreviousClose: 11 },
    { symbol: '005930.KS', regularMarketPrice: 70000, _source: 'live:naver-fchart' }, { symbol: '005930.KS', regularMarketPrice: 70100, _source: 'live:yahoo-proxy' },
    { symbol: 'CCC', regularMarketPrice: 5, _source: 'snapshot' }, null, { symbol: 'DDD', regularMarketPrice: -1 }
  ], NOW] },
  { id: 'atomic-select-not-array', kind: 'select', args: [null, NOW] },
  { id: 'atomic-source-rank', kind: 'rank', args: [[
    ['^KS11', 'live:naver'], ['^KQ11', 'LIVE:NAVER-FCHART'], ['005930.ks', 'live:naver'], ['005930.KS', 'live:naver'], ['000660.KQ', 'live:yahoo-proxy'],
    ['005930.KS', 'live:stooq-csv'], ['005930.KS', 'live:coingecko'], ['NVDA', 'live:yahoo-v7-batch'], ['NVDA', 'live:yahoo-direct'], ['NVDA', 'live:yahoo-proxy'],
    ['NVDA', 'live:yahoo-chart'], ['BTC-USD', 'live:coingecko'], ['NVDA', 'live:stooq'], ['NVDA', 'live:naver'], ['NVDA', null], ['NVDA', 'snapshot']
  ]] }
];
