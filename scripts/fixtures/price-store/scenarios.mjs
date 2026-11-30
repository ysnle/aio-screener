// Recorded steps for the price state and its DOM sinks. Each scenario runs its steps by page name on a fresh stand-in
// page (world.mjs): the store writes, the DOM writes, events, timers and storage land in one ordered log. expected.json
// holds, per scenario, each step's return value, that log and the state left. The classic js/aio-data.js and
// js/aio-core.js functions produced it; scripts/fixtures/pipeline-semantics/price-store.mjs replays it on the modules.
import { NOW, SEC, FixedDate, clone, makeWorld } from './world.mjs';

const q = (symbol, price, extra = {}) => ({ symbol, regularMarketPrice: price, regularMarketTime: SEC - 300, _source: 'live:yahoo-v7-batch', marketState: 'REGULAR', currency: 'USD', ...extra });
const ISO = (offsetSec) => new Date(NOW + offsetSec * 1000).toISOString();

// The data.json quotes the first paint applies (scripts/fetch-data.mjs shape: Yahoo v7 rows with the producer envelope).
const dataJson = [
  q('^GSPC', 6000, { regularMarketChangePercent: 0.5, regularMarketChange: 29.85, regularMarketPreviousClose: 5970.15, fullExchangeName: 'SNP', exchangeTimezoneName: 'America/New_York', fetchedAt: ISO(-240), sourceKind: 'T3_PUBLIC_DELAYED', allowedUse: 'reference-only', quality: { status: 'CURRENT' }, qualityStatus: 'CURRENT', rightsId: 'PUBLIC_REFERENCE' }),
  q('ES=F', 6010, { regularMarketChangePercent: 0.2, regularMarketPreviousClose: 5998 }),
  q('^IXIC', 21000, { regularMarketChangePercent: -0.4, regularMarketPreviousClose: 21084.3 }),
  q('^VIX', 17.2, { regularMarketChangePercent: -3.1, regularMarketPreviousClose: 17.75 }),
  q('^VVIX', 90.5, { regularMarketPreviousClose: 92 }),
  q('KRW=X', 1400, { chartPreviousClose: 1395, regularMarketChangePercent: 0.36, currency: 'KRW' }),
  q('DX-Y.NYB', 100.2, { regularMarketPreviousClose: 99.9, regularMarketChangePercent: 0.3 }),
  q('^TNX', 4.2, { regularMarketPreviousClose: 4.25, regularMarketChangePercent: -1.18 }),
  q('NVDA', 151, { regularMarketPreviousClose: 148, regularMarketChangePercent: 2.03, fiftyTwoWeekHigh: 212.5, fiftyTwoWeekLow: 86.6, regularMarketDayHigh: 152, regularMarketDayLow: 147, regularMarketVolume: 1.8e8, averageDailyVolume3Month: 2.1e8, averageDailyVolume10Day: 0, delayedByMs: 900000 }),
  q('AAPL', 230.5, { regularMarketPreviousClose: 231, regularMarketChangePercent: -0.22 }),
  q('^KS11', 2600, { regularMarketPreviousClose: 2580, regularMarketChangePercent: 0.78, currency: 'KRW' }),
  q('005930.KS', 70000, { regularMarketPreviousClose: 71000, regularMarketChangePercent: -1.41, currency: 'KRW' }),
  q('CL=F', 70.1, { regularMarketPreviousClose: 70.5 }),
  q('GC=F', 2650, { regularMarketPreviousClose: 2640, regularMarketChangePercent: 0.38 })
];

export const scenarios = [
  { id: 'first-paint-data-json', spec: { session: 'closed', screener: [{ sym: 'NVDA', mcap: 3600 }] }, steps: [['applyLiveQuotes', dataJson]] },
  { id: 'live-overwrite-newer', spec: { session: 'open' }, steps: [
    ['applyLiveQuotes', dataJson],
    ['applyLiveQuotes', [
      q('^GSPC', 6050, { _source: 'live:yahoo-proxy', regularMarketTime: SEC - 600, regularMarketPreviousClose: 5970.15 }),
      q('NVDA', 149, { _source: 'live:yahoo-proxy', regularMarketTime: SEC - 60, regularMarketPreviousClose: 148, regularMarketChangePercent: 0.68 }),
      q('ES=F', 6060, { _source: 'live:yahoo-proxy', regularMarketTime: SEC - 60, regularMarketPreviousClose: 5998 })
    ]]
  ] },
  { id: 'older-observation-ignored', spec: { session: 'closed' }, steps: [
    ['applyLiveQuotes', [
      q('^GSPC', 6040, { _source: 'live:yahoo-proxy', regularMarketTime: SEC - 60, regularMarketPreviousClose: 5970.15 }),
      q('^GSPC', 6000, { _source: 'live:yahoo-v7-batch', regularMarketTime: SEC - 900, regularMarketPreviousClose: 5970.15 }),
      q('AAPL', 231, { _source: 'live:yahoo-v7-batch', regularMarketPreviousClose: 231 }),
      q('AAPL', 232, { _source: 'live:yahoo-proxy', regularMarketTime: SEC - 300, regularMarketPreviousClose: 231 })
    ]],
    ['applyLiveQuotes', [q('^GSPC', 5990, { _source: 'live:yahoo-v7-batch', regularMarketTime: SEC - 3600, regularMarketPreviousClose: 5970.15 })]]
  ] },
  { id: 'kr-index-without-previous-close', spec: { session: 'closed', krUnverified: ['005930.KS'] }, steps: [
    ['applyLiveQuotes', [q('^KS11', 2600, { regularMarketPreviousClose: 2580, currency: 'KRW' })]],
    ['applyLiveQuotes', [
      { symbol: '^KS11', regularMarketPrice: 2700, regularMarketChangePercent: 1.2, _source: 'live:naver' },
      { symbol: '^KQ11', regularMarketPrice: 870, regularMarketChangePercent: 0.4, _source: 'live:naver' },
      q('005930.KS', 69500, { _source: 'live:yahoo-proxy', regularMarketPreviousClose: 70000, regularMarketChangePercent: -0.71 })
    ]],
    ['applyLiveQuotes', [{ symbol: '^KS11', regularMarketPrice: 2603, regularMarketPreviousClose: 2580, regularMarketChangePercent: 0.89, _source: 'live:naver' }]]
  ] },
  { id: 'crypto', spec: { session: 'closed' }, steps: [
    ['applyLiveQuotes', [
      { symbol: 'BTC-USD', regularMarketPrice: 91000, regularMarketChangePercent: -1.25, regularMarketChange: null, marketCap: 1.8e12, volume24h: 3.1e10, cgLastUpdated: SEC - 30, _source: 'live:coingecko', sourceKind: 'T3_PUBLIC_DELAYED', allowedUse: 'reference-only' },
      { symbol: 'ETH-USD', regularMarketPrice: 3100, regularMarketChangePercent: 0.5, cgLastUpdated: SEC - 40, _source: 'live:coingecko' }
    ]]
  ] },
  { id: 'pre-and-post-market', spec: { session: 'pre' }, steps: [
    ['applyLiveQuotes', [
      q('^GSPC', 6000, { regularMarketPreviousClose: 5970.15, regularMarketChangePercent: 0.5, marketState: 'PRE' }),
      q('ES=F', 6020, { regularMarketPreviousClose: 5998, regularMarketChangePercent: 0.37, marketState: 'PRE' }),
      q('NVDA', 150, { marketState: 'PRE', extPrice: 152, extPct: 1.3, extSession: 'pre', regularMarketPreviousClose: 148 }),
      q('AAPL', 230, { marketState: 'POSTPOST', extPrice: 228, extPct: null, extSession: 'post', regularMarketPreviousClose: 231 })
    ]],
    ['applyLiveQuotes', [q('^GSPC', 6001, { regularMarketPreviousClose: 5970.15, regularMarketChangePercent: 0.52, marketState: 'PRE', regularMarketTime: SEC - 200 })]]
  ] },
  { id: 'regular-session-hides-futures', spec: { session: 'open' }, steps: [['applyLiveQuotes', [q('^GSPC', 6000, { regularMarketPreviousClose: 5970.15, regularMarketTime: SEC - 30 }), q('ES=F', 6010, { regularMarketTime: SEC - 30 })]]] },
  { id: 'zero-change-quote-cell', label: 'v60.75 a quote change that rounds to zero prints 0.00% with no sign and no up/down class', spec: { session: 'closed' }, steps: [
    ['applyLiveQuotes', [q('^GSPC', 6000, { regularMarketPreviousClose: 6000.2, regularMarketChangePercent: -0.00333 }), q('NVDA', 148.004, { regularMarketPreviousClose: 148, regularMarketChangePercent: 0.0027 })]]
  ] },
  { id: 'zero-change-kr-index', label: 'v60.75 a Korean index at its previous close prints no arrow, 0.00% and a neutral colour', spec: { session: 'closed' }, steps: [
    ['applyLiveQuotes', [{ symbol: '^KS11', regularMarketPrice: 2600, regularMarketPreviousClose: 2600, regularMarketChangePercent: 0, _source: 'live:naver' }]]
  ] },
  { id: 'zero-change-futures-note', label: 'v60.75 a futures quote whose change rounds to zero prints (0.00%) in a neutral colour beside the index', spec: { session: 'pre' }, steps: [
    ['applyLiveQuotes', [q('ES=F', 6000.1, { regularMarketPreviousClose: 6000, regularMarketChangePercent: 0.0017, marketState: 'PRE' })]],
    ['applyLiveQuotes', [q('^GSPC', 6000, { regularMarketPreviousClose: 5970.15, regularMarketChangePercent: 0.5, marketState: 'PRE' })]]
  ] },
  { id: 'snapshot-fallback-cache', spec: { storage: { aio_cached_quotes: JSON.stringify({ schema: 2, ts: NOW - 2 * 3600000, data: [
    { symbol: '^GSPC', regularMarketPrice: 5990, regularMarketChangePercent: 0.3, regularMarketPreviousClose: 5972, observedAt: ISO(-7300), fetchedAt: ISO(-7200), _source: 'live:yahoo-proxy', marketState: 'CLOSED' },
    { symbol: 'NVDA', regularMarketPrice: 149.5, regularMarketChangePercent: 1, regularMarketPreviousClose: 148, observedAt: ISO(-7300), _source: 'live:yahoo-proxy' }
  ] }) } }, steps: [['applyStaticFallbacks']] },
  { id: 'snapshot-fallback-cache-recent', spec: { storage: { aio_cached_quotes: JSON.stringify({ schema: 2, ts: NOW - 20 * 60000, data: [
    { symbol: 'AAPL', regularMarketPrice: 231, observedAt: ISO(-1300), _source: 'live:yahoo-v7-batch' }] }) } }, steps: [['applyStaticFallbacks']] },
  { id: 'snapshot-fallback-expired', spec: { storage: { aio_cached_quotes: JSON.stringify({ schema: 2, ts: NOW - 30 * 3600000, data: [{ symbol: '^GSPC', regularMarketPrice: 5900 }] }) } }, steps: [['applyStaticFallbacks'], ['audit']] },
  { id: 'snapshot-fallback-none-or-unreadable', spec: { storage: { aio_cached_quotes: '{not json' } }, steps: [['applyStaticFallbacks'], ['audit']] },
  { id: 'snapshot-fallback-old-schema', spec: { storage: { aio_cached_quotes: JSON.stringify({ schema: 1, ts: NOW - 3600000, data: [{ symbol: '^GSPC', regularMarketPrice: 5900 }] }) } }, steps: [['applyStaticFallbacks']] },
  { id: 'malformed-rows', spec: { session: 'closed' }, steps: [
    ['applyLiveQuotes', null], ['applyLiveQuotes', 'x'], ['applyLiveQuotes', []],
    ['applyLiveQuotes', [null, {}, { symbol: 'BAD', regularMarketPrice: 0 }, { symbol: 'STR', regularMarketPrice: 'abc' }, { regularMarketPrice: 5 }, { symbol: ' ok ', regularMarketPrice: '12.5', regularMarketChangePercent: '' }, { symbol: 'NEG', regularMarketPrice: -3 }]]
  ] },
  { id: 'repeated-cumulative-batches', spec: { session: 'open' }, steps: [
    ['applyLiveQuotes', [{ symbol: '005930.KS', regularMarketPrice: 70100, regularMarketChangePercent: 0.14, _source: 'live:naver' }]],
    ['applyLiveQuotes', [{ symbol: '005930.KS', regularMarketPrice: 70100, regularMarketChangePercent: 0.14, _source: 'live:naver' }, q('^GSPC', 6000, { regularMarketPreviousClose: 5970.15, regularMarketTime: SEC - 30, _source: 'live:yahoo-proxy' })]],
    ['applyLiveQuotes', [{ symbol: '005930.KS', regularMarketPrice: 70100, regularMarketChangePercent: 0.14, _source: 'live:naver' }, q('^GSPC', 6000, { regularMarketPreviousClose: 5970.15, regularMarketTime: SEC - 30, _source: 'live:yahoo-proxy' }), q('005930.KS', 70200, { _source: 'live:yahoo-proxy', regularMarketPreviousClose: 70000, regularMarketTime: SEC - 30 }), q('NVDA', 151, { regularMarketTime: SEC - 30, regularMarketPreviousClose: 148 })]]
  ] },
  { id: 'basis-not-installed', spec: { noBasis: true }, steps: [['applyLiveQuotes', [q('^GSPC', 6000), q('NVDA', 151)]]] },
  { id: 'held-published-close', spec: { session: 'closed' }, steps: [
    ['notePublished', 'DX-Y.NYB', { pct: 0.23, observedAt: ISO(-120), previousClose: 99.97, changeBasis: 'published-close' }],
    ['applyLiveQuotes', [q('DX-Y.NYB', 100.2, { regularMarketTime: SEC - 120, regularMarketPreviousClose: 100.2, regularMarketChangePercent: -0.001 }), q('^GSPC', 6000, { regularMarketPreviousClose: 5970.15 })]],
    ['applyLiveQuotes', [q('DX-Y.NYB', 100.3, { regularMarketTime: SEC - 10, regularMarketPreviousClose: 100.2, regularMarketChangePercent: 0.1 })]]
  ] },
  { id: 'dom-binding-apply-verify-repair', spec: { session: 'closed', fetchLiveQuotes: [q('ZZZZ', 12, { regularMarketPreviousClose: 11.5 }), q('BTC-USD', 91000, { regularMarketPreviousClose: 92000, _source: 'live:coingecko' }), q('^TNX', 4.3, { regularMarketPreviousClose: 4.2 })] }, steps: [
    ['applyLiveQuotes', dataJson.slice(0, 10)],
    ['applyLiveDataToDom', { pageId: 'home' }],
    ['applyLiveDataToDom', {}],
    ['verifyPageLiveDataBinding', { pageId: 'home' }],
    ['verifyPageLiveDataBinding', { id: 'page-kr' }],
    ['verifyCritical10LiveBindings'],
    ['repairPageLiveDataBinding', { pageId: 'home', retry: true, limit: 2 }],
    ['repairPageLiveDataBinding', { pageId: 'kr' }]
  ] },
  { id: 'vix-badge-fallbacks', spec: { snapshotVix: 19.5, history: [{ date: '2026-11-26', vix: 18.1 }, { date: '2026-11-27', vix: 0 }] }, steps: [
    ['applyLiveQuotes', [q('NVDA', 151)]],
    ['updateVixBadge', null], ['updateVixBadge', 21.234], ['liveVix'],
    ['applyLiveQuotes', [q('^VIX', 22.5, { regularMarketPreviousClose: 21 })]], ['liveVix']
  ] },
  { id: 'vix-badge-history-close', spec: { history: [{ vix: 16.4 }, { vix: 'x' }] }, steps: [['updateVixBadge', undefined], ['liveVix']] },
  { id: 'set-live-data-paths', spec: {}, steps: [
    ['setLiveData', '^GSPC', { price: 5990, pct: 0.3 }, { source: 'snapshot', ts: NOW - 86400000, policyKey: 'static_snapshot', reason: 'DATA_SNAPSHOT fallback seed' }],
    ['setLiveData', 'NVDA', { price: 151, pct: 1, observedAt: SEC - 60, regularMarketPreviousClose: 148, currency: 'usd' }, { source: 'live:yahoo-proxy', policyKey: 'quote' }],
    ['setLiveData', 'AAPL', { regularMarketPrice: '230.5', regularMarketChangePercent: null, marketSession: 'POST' }, { source: 'fallback:yahoo-chart', policyKey: 'quote_afterhours', reason: 'portfolio missing quote chart fallback', bypassPriceStore: true }],
    ['setLiveData', 'MSFT', { price: 410, pct: 0.4, observedAt: ISO(-30), allowedUse: 'decision' }, { source: 'live:x', bypassPriceStore: true, delayed: true }],
    ['setLiveData', 'ZERO', { price: 0 }, { source: 'snapshot' }],
    ['setLiveData', '', { price: 1 }, {}],
    ['setLiveData', 'BARE', null, null]
  ] },
  { id: 'screener-mcap-from-live', spec: { screener: [{ sym: 'NVDA', mcap: 1 }, { sym: 'AAPL', mcap: 2 }, { sym: 'TSLA' }] }, steps: [
    ['seedLive', { NVDA: { marketCap: 3.65e12, ts: NOW - 1000 }, TSLA: { marketCap: 1.1e12 } }],
    ['applyLiveQuotes', [q('NVDA', 151)]]
  ] },
  { id: 'helpers', spec: {}, steps: [
    ['liveNum', [null, undefined, '', ' ', false, true, NaN, '0', '42.5', 7, 'abc', Infinity]],
    ['formatLivePrice', [['^GSPC', 6000.123], ['^TNX', 4.2156], ['KRW=X', 1400.5], ['EURUSD=X', 1.08765], ['NVDA', 9.87654], ['brk-b', 51.2]]],
    ['audit']
  ] }
];

const STEP = {
  applyLiveQuotes: (root, quotes) => root.applyLiveQuotes(quotes === undefined ? undefined : clone(quotes)),
  applyStaticFallbacks: (root) => root.applyStaticFallbacks(),
  applyLiveDataToDom: (root, opts) => root.AIO.applyLiveDataToDom(opts),
  verifyPageLiveDataBinding: (root, opts) => root.AIO.verifyPageLiveDataBinding(opts),
  verifyCritical10LiveBindings: (root) => root.AIO.verifyCritical10LiveBindings(),
  repairPageLiveDataBinding: (root, opts) => root.AIO.repairPageLiveDataBinding(opts),
  updateVixBadge: (root, value) => root._aioUpdateVixBadge(value),
  liveVix: (root) => root._aioLiveVixValue(),
  setLiveData: (root, sym, data, meta) => root._aioSetLiveData(sym, clone(data), clone(meta)),
  notePublished: (root, sym, close) => root.PriceStore.notePublished(sym, clone(close)),
  seedLive: (root, rows) => { root._liveData = root._liveData || {}; Object.assign(root._liveData, clone(rows)); },
  liveNum: (root, values) => values.map((v) => root._aioLiveNum(v)),
  formatLivePrice: (root, pairs) => pairs.map(([s, p]) => root._aioFormatLivePrice(s, p)),
  audit: (root) => root.AIO.getHardcodedQuoteFallbackAudit()
};

const flush = async () => { for (let i = 0; i < 6; i += 1) await new Promise((resolve) => setImmediate(resolve)); };

// `install(world)` puts the functions under test on world.root (the classic scripts or the modules) and the page stubs
// any bare global lookups need; `restore()` undoes the process-wide part.
export async function runScenario(sc, install) {
  const world = makeWorld(sc.spec || {});
  const realDate = globalThis.Date;
  globalThis.Date = FixedDate;
  const restore = await install(world);
  const realLog = console.log;
  console.log = (...a) => world.log.push(['console.log', a.map(String).join(' ')]);
  const results = [];
  try {
    for (const [name, ...args] of sc.steps) {
      world.log.push(['step', name]);
      let value;
      try { value = STEP[name](world.root, ...args); if (value && typeof value.then === 'function') value = await value; }
      catch (error) { value = { threw: String(error && error.message || error) }; }
      await flush();
      world.runTimers();
      results.push(clone(value));
    }
    return clone({ results, log: world.log, state: world.snapshot() });
  } finally {
    console.log = realLog;
    globalThis.Date = realDate;
    if (typeof restore === 'function') restore();
  }
}
