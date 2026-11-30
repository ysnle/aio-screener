// scripts/fixtures/pipeline-semantics/quote-providers.mjs — the browser quote and chart providers against recorded
// provider answers (scripts/fixtures/quote-providers/scenarios.mjs). expected.json is what the classic js/aio-data.js
// functions returned and called for the same answers; the modules must match it exactly.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const expectedUrl = new URL('../quote-providers/expected.json', import.meta.url);
const SCENARIOS = '../quote-providers/scenarios.mjs';

async function runNew(load, sc) {
  const { makeWorld, drive, FixedDate } = await import(SCENARIOS);
  const chart = await load('src/data/providers/yahoo-chart.js');
  const quotes = await load('src/data/providers/live-quotes.js');
  const cross = await load('src/data/quality/quote-cross-source.js');
  const atomic = await load('src/data/quality/atomic-quote.js');
  const { installDataEngineGlobals } = await load('src/app/data-engine-globals.js');
  const world = makeWorld(sc.spec || {});
  const { root } = world;
  const lines = [];
  const realDate = globalThis.Date;
  const realLog = console.log;
  let call;
  switch (sc.kind) {
    case 'chart': call = () => chart.fetchYahooChartData(sc.args[0], sc.args[1], sc.args[2], sc.args[3], root); break;
    case 'chartScreen': {
      const validator = root.AIO && root.AIO.validateQuoteCrossSources;
      installDataEngineGlobals(root);
      if (root.AIO) root.AIO.validateQuoteCrossSources = validator;
      call = () => root._aioFetchYahooChartData(...sc.args); break;
    }
    case 'plan': call = () => quotes.planQuoteGroups(...sc.args); break;
    case 'krDynamic': call = () => quotes.fetchKrDynamicData(root); break;
    case 'quotes': call = () => quotes.fetchLiveQuotesOnce(sc.args[0], sc.args[1], root, root.applyLiveQuotes); break;
    case 'schedule': call = () => cross.scheduleQuoteCrossSourceValidation(sc.args[0], sc.args[1], root); break;
    case 'cross': call = () => cross.validateQuoteCrossSources(sc.args[0], sc.args[1], root); break;
    case 'normalize': call = () => sc.args[0].map((input) => { const copy = input && typeof input === 'object' ? { ...input } : input; const out = atomic.normalizeAtomicQuote(copy, sc.args[1]); return { out, input: copy }; }); break;
    case 'select': call = () => atomic.selectAtomicQuotes(sc.args[0] && sc.args[0].map((q) => (q && { ...q })), sc.args[1]); break;
    case 'rank': call = () => sc.args[0].map(([s, src]) => atomic.atomicSourceRank(s, src)); break;
    default: throw new Error(`unknown scenario kind ${sc.kind}`);
  }
  globalThis.Date = FixedDate;
  console.log = (...a) => lines.push(a.map(String).join(' '));
  try {
    const out = await drive(world, call);
    out.console = lines;
    return out;
  } finally {
    globalThis.Date = realDate;
    console.log = realLog;
  }
}

const firstDifference = (a, b, path = '') => {
  if (JSON.stringify(a) === JSON.stringify(b)) return null;
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const found = firstDifference(a[key], b[key], `${path}.${key}`);
      if (found) return found;
    }
  }
  return `${path || '(root)'}: ${JSON.stringify(a)?.slice(0, 160)} != ${JSON.stringify(b)?.slice(0, 160)}`;
};

export const cases = [
  { id: 'v60.75', name: 'quote and chart providers return, request, apply and log exactly what the classic functions did for every recorded answer', run: async ({ load }) => {
    const { scenarios } = await import(SCENARIOS);
    const expected = JSON.parse(readFileSync(expectedUrl, 'utf8'));
    assert.deepEqual(scenarios.map((sc) => sc.id).sort(), Object.keys(expected).sort(), 'v60.75 every scenario has a recorded expectation');
    const differing = [];
    for (const sc of scenarios) {
      const actual = await runNew(load, sc);
      const diff = firstDifference(actual, expected[sc.id]);
      if (diff) differing.push(`${sc.id} ${diff}`);
    }
    assert.deepEqual(differing, [], `v60.75 provider output differs from the recorded classic output:\n${differing.join('\n')}`);
  } },
  { id: 'v60.75', name: 'a successful quote fetch schedules the cross-source check of the requested, core and critical symbols', run: async () => {
    const expected = JSON.parse(readFileSync(expectedUrl, 'utf8'))['quotes-all-sources-answer'];
    const calls = expected.calls;
    const timer = calls.findIndex((c) => c[0] === 'setTimeout' && c[1] === 1200);
    const validation = calls.find((c) => c[0] === 'validateQuoteCrossSources');
    assert.ok(timer >= 0 && calls.slice(timer).some((c) => c[0] === 'fire' && c[1] === calls[timer][2]), 'v60.75 the cross-source check waits 1.2 s after the quotes land');
    assert.deepEqual(validation && validation[1], [['NVDA', 'AAPL', '005930.KS', '^GSPC', 'KRW=X'], { reason: 'post-live-quotes-cross-source', limit: 32 }], 'v60.75 the check covers the requested, core and critical symbols once each');
  } },
  { id: 'v60.75', name: 'the cross-source check asks CoinGecko simple price and the Yahoo chart relay only; no personal-key provider', run: async () => {
    const expected = JSON.parse(readFileSync(expectedUrl, 'utf8'));
    const urls = Object.entries(expected).filter(([id]) => id.startsWith('cross-')).flatMap(([, rec]) => rec.calls.filter((c) => c[0] === 'fetchWithTimeout' || c[0] === 'fetchViaProxy').map((c) => c[1][0]));
    assert.ok(urls.some((u) => u.startsWith('https://api.coingecko.com/api/v3/simple/price?ids=bitcoin')), 'v60.75 a crypto symbol is checked against CoinGecko simple price');
    assert.ok(urls.some((u) => u.startsWith('https://query1.finance.yahoo.com/v8/finance/chart/005930.KS?interval=1m&range=1d')), 'v60.75 a Korean symbol is checked against the Yahoo chart through the relay');
    const other = urls.filter((u) => !/^https:\/\/(api\.coingecko\.com\/api\/v3\/simple\/price|query1\.finance\.yahoo\.com\/v8\/finance\/chart\/)/.test(u));
    assert.deepEqual(other, [], 'v60.75 no other host (finnhub.io, financialmodelingprep.com) is asked');
  } }
];
