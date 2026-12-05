import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [source, revision, output] = process.argv.slice(2);
assert.ok(source && revision && output, 'usage: node <script> <source> <artifact commit> <output>');
const moduleAt = (name) => import(pathToFileURL(resolve(source, name)));
const [{ createMarketSnapshot, validateMarketSnapshot }, { createMarketSnapshotLoader }, { applyMarketSnapshotToLegacy },
  { setLiveData, createPriceStore }, { buildRuntimeObservationCatalog, createRuntimeReaders }, { publishedUsChangeOn },
  { latestQuote }, { buildSessionBridge }, { marketInstrument }, { liveObservations, buildMarketDay }, { buildCloseSeries },
  { indexChartReadings }, { publishQuotes }] = await Promise.all([
  'src/data/contracts/market-snapshot.js', 'src/data/market-snapshot-loader.js', 'src/legacy/market-snapshot-bridge.js',
  'src/data/price-store.js', 'src/data/runtime-readers.js', 'src/data/quote-basis.js',
  'src/ai/context/latest-quote.js', 'src/domain/market/session/session-bridge.js', 'src/domain/instruments/market-instruments.js',
  'src/domain/market/day/facts.js', 'src/domain/briefing/market-read.js', 'src/domain/technical/market-charts.js', 'worker/data-plane.js'
].map(moduleAt));

const hashes = {};
function read(path) {
  const body = execFileSync('git', ['show', `${revision}:${path}`], { maxBuffer: 40_000_000 });
  hashes[path] = createHash('sha256').update(body).digest('hex');
  return JSON.parse(body);
}
const raw = read('public-data/market-snapshot.json');
const snapshot = createMarketSnapshot(raw);
const status = read('public-data/market-snapshot-status.json');
const history = read('public-data/history.json').rows;
const day = read('public-data/market-day.json');
const config = read('public-config.json').marketData.fastQuotes;
const capturedAt = Date.parse('2026-12-05T06:26:04Z');
const afterPublish = Date.parse(snapshot.generatedAt) + 60_000;
const all = [...snapshot.quotes, ...snapshot.evidenceQuotes];
assert.equal(all.length, 21);
assert.equal(validateMarketSnapshot(snapshot).ok, true);

function replayRoot({ useHistory = true } = {}) {
  const root = {
    _aioStrictFinite: (value) => typeof value === 'number' && Number.isFinite(value) ? value : null,
    _aioMetricTs: (value) => Number.isFinite(Date.parse(value || '')) ? Date.parse(value) : null,
    _aioDecisionSourceKind: () => 'REFERENCE',
    _aioExplicitDecisionUse: () => false,
    _aioDecisionQualityReady: () => false,
    _aioHistory: useHistory ? history : [],
    _aioHistoryMeta: { loadedAt: afterPublish },
    AIO_ARCH: { getMarketSnapshot: () => snapshot },
  };
  root.PriceStore = createPriceStore(root);
  root._aioSetLiveData = (symbol, value, meta) => setLiveData(symbol, value, meta, root);
  root.AIO = { quoteBasis: { published: (value) => publishedUsChangeOn(root, value, afterPublish) } };
  return root;
}
const root = replayRoot();
const projected = applyMarketSnapshotToLegacy(root, snapshot);
const bridge = buildSessionBridge({ nowMs: afterPublish, snapshot });
const lateBridge = buildSessionBridge({ nowMs: capturedAt, snapshot });
const atSameClockWithoutEvidenceTier = buildSessionBridge({ nowMs: capturedAt, snapshot: { ...snapshot, evidenceQuotes: [] } });
const bridgeRows = new Map(Object.values(bridge.readings).filter(Boolean).map((row) => [row.id, row]));
const observations = buildRuntimeObservationCatalog({ root, now: afterPublish });
const readers = createRuntimeReaders({ root, now: () => afterPublish });
const market = readers.readMarket();
const sentiment = readers.readSentiment();
const liveAtPublish = liveObservations(snapshot, afterPublish);
const liveAtLater = liveObservations(snapshot, capturedAt);
const charts = indexChartReadings(history).map(({ field, label, asOf, close, basis }) => ({ field, label, asOf, close, basis }));
const actualPrices = day.facts.filter(({ kind }) => kind === 'price');
const replayedPrices = buildMarketDay({ history, snapshot, nowMs: afterPublish }).facts.filter(({ kind }) => kind === 'price');
const chatRawRoot = { AIO_ARCH: { getMarketSnapshot: () => snapshot } };
const rows = all.map((quote) => {
  const id = quote.instrumentId;
  const field = marketInstrument(id)?.field || null;
  const projectedRow = root._liveData?.[id];
  const runtime = observations[`market.${id}`] || null;
  const rawChat = latestQuote(chatRawRoot, id, { now: afterPublish });
  const projectedChat = latestQuote(root, id, { now: capturedAt });
  const prices = { published: actualPrices.find(({ asset }) => asset === field) || null,
    reloaded: replayedPrices.find(({ asset }) => asset === field) || null };
  return { id, tier: snapshot.quotes.includes(quote) ? 0 : 1, quote, field, projected: projectedRow || null,
    runtime, selectedByReadMarket: !!market.quotes[id] && market.quotes[id].value != null,
    sessionBridge: bridgeRows.get(id) || null, liveAtPublish: liveAtPublish.get(field) || null, liveAtLater: liveAtLater.get(field) || null,
    latestChatFromSnapshot: rawChat, latestChatAfterProjectionAtClosedMarket: projectedChat,
    completedCloses: field ? buildCloseSeries(history, field).slice(-2) : [], prices };
});

const loaderCases = [];
function withAge(minutes, alter = {}) {
  const at = new Date(capturedAt - minutes * 60_000).toISOString();
  return { ...raw, generatedAt: at, attemptedAt: at, lastSuccessfulAt: at, revision: `fixture:${minutes}`, ...alter };
}
async function loaderCase(name, fast, durable, enabled = true) {
  const requests = [];
  const fake = createMarketSnapshotLoader({ url: '/durable', fastQuotesProvider: () => ({ ...config, enabled }),
    clock: { iso: () => new Date(capturedAt).toISOString() }, httpClient: { requestJson(url) {
      const key = url === '/durable' ? 'durable' : 'fast';
      requests.push(key);
      const data = key === 'durable' ? durable : fast;
      return data ? { ok: true, data } : { ok: false, error: 'fixture_fetch_failed' };
    } } });
  const result = await fake.load();
  loaderCases.push({ name, requests, ok: result.ok, selected: result.source || null,
    revision: result.snapshot?.revision || null, error: result.error, qualities: result.snapshot?.quotes?.map(({ quality }) => quality) || [] });
}
const stale = raw.quotes.map((quote) => ({ ...quote, quality: 'STALE_UNEXPECTED' }));
const singleUsable = stale.map((quote, index) => index === 0 ? { ...quote, quality: 'CURRENT' } : quote);
await loaderCase('disabled uses durable', withAge(1), raw, false);
await loaderCase('fallback on network failure', null, raw);
await loaderCase('fallback on invalid published coverage', withAge(1, { quotes: raw.quotes.slice(0, -1) }), raw);
await loaderCase('at ten minutes skips even newer durable', withAge(10), withAge(1));
await loaderCase('past ten minutes compares and selects newer durable', withAge(11), withAge(1));
await loaderCase('at two hours tries durable and retains equal-age fast', withAge(120), withAge(120));
await loaderCase('past two hours drops fast even with offline durable', withAge(121), null);
await loaderCase('all stale fast uses durable', withAge(1, { quotes: stale }), raw);
await loaderCase('one usable fast accepts all sixteen rows', withAge(1, { quotes: singleUsable }), raw);
await loaderCase('future attempt wins without reading durable', withAge(-60), raw);

const gspc = snapshot.quotes[0];
const baseAt = afterPublish;
const nearFuture = new Date(baseAt + 30 * 60_000).toISOString();
const laterObservedAt = new Date(baseAt - 10_000).toISOString();
const advisory = {
  afterClose: latestQuote(chatRawRoot, '^GSPC', { now: capturedAt }),
  futureCandidate: latestQuote({ _liveData: { '^GSPC': { price: 1234, observedAt: nearFuture } } }, '^GSPC', { now: baseAt }),
  futureLedger: [...liveObservations({ quotes: [{ ...snapshot.quotes.find(({ instrumentId }) => instrumentId === 'BTC-USD'), observedAt: nearFuture }] }, baseAt).keys()],
  closeWait: root.PriceStore.publishedChange('^GSPC', gspc.observedAt),
  initiallyMarkedPublishedBasis: gspc.valueBasis,
};
const conflictRoot = replayRoot();
conflictRoot._liveData = { '^GSPC': { price: gspc.value + 5, observedAt: laterObservedAt,
  source: 'fixture-newer-observation', quoteEnvelope: { price: gspc.value + 5, observedAt: laterObservedAt, source: 'fixture-newer-observation' } } };
const conflictBefore = structuredClone(conflictRoot._liveData['^GSPC']);
applyMarketSnapshotToLegacy(conflictRoot, snapshot);
advisory.bridgeWriteOrder = { before: conflictBefore, rawAfter: conflictRoot._liveData['^GSPC'],
  catalogAfter: buildRuntimeObservationCatalog({ root: conflictRoot, now: baseAt })['market.^GSPC'] };

const workerCases = [];
for (const mode of ['weekend ages', 'provider future', 'missing instrument']) {
  const storage = new Map();
  const requested = new Set();
  const fixture = await publishQuotes({ now: capturedAt, env: { AIO_QUOTES_KV: {
    get(key) { return storage.get(key) || null; }, put(key, body) { storage.set(key, JSON.parse(body)); },
  } }, fetchImpl(url) {
    const symbol = decodeURIComponent(new URL(url).pathname.split('/').at(-1));
    requested.add(symbol);
    if (mode === 'missing instrument' && symbol === '^GSPC') return new Response('{}', { status: 503 });
    const crypto = ['BTC-USD', 'ETH-USD'].includes(symbol);
    const elapsed = mode === 'provider future' ? -30 * 60_000 : crypto ? 10_000 : 9 * 3_600_000;
    return Response.json({ chart: { result: [{ meta: { regularMarketPrice: 120, regularMarketTime: Math.floor((capturedAt - elapsed) / 1000), marketState: 'UNKNOWN' },
      indicators: { quote: [{ close: [100, 110, 120] }] } }] } });
  } });
  const quotes = fixture.snapshot.quotes;
  workerCases.push({ mode, requested: [...requested].sort(), published: fixture.published, snapshotCurrentWritten: storage.has('quotes:current'),
    heartbeatStatus: fixture.heartbeat?.status, rows: quotes.map(({ instrumentId, observedAt, delayedByMs, quality, changePct, previousValue }) =>
      ({ instrumentId, observedAt, delayedByMs, quality, changePct, previousValue })), evidenceQuotes: fixture.snapshot.evidenceQuotes.length });
}

const result = { revision, hashes, afterPublish: new Date(afterPublish).toISOString(), capturedAt: new Date(capturedAt).toISOString(),
  snapshot: { revision: snapshot.revision, generatedAt: snapshot.generatedAt, status, fastCertificate: config.certification },
  projected, chartReadings: charts, sentiment: { vix: sentiment.vix, vixObservedAt: sentiment.vixObservedAt, vix3m: sentiment.vix3m },
  sessionBridge: { immediate: bridge, later: lateBridge, atSameClockWithoutEvidenceTier }, rows, loaderCases, workerCases, advisory };
writeFileSync(output, `${JSON.stringify(result, null, 2)}\n`);
assert.equal(projected.applied, 16);
assert.equal(rows.filter(({ runtime }) => !!runtime).length, 16);
assert.equal(rows.filter(({ runtime }) => runtime?.decisionEligible).length, 0);
assert.equal(bridgeRows.size, 12);
assert.equal(Object.values(atSameClockWithoutEvidenceTier.readings).filter(Boolean).length, 7);
assert.ok(lateBridge.futuresLine && !atSameClockWithoutEvidenceTier.futuresLine);
assert.ok(lateBridge.links.some((link) => link.label === '아시아 동반' && link.verdict === 'supports'));
assert.ok(!atSameClockWithoutEvidenceTier.links.some((link) => link.label === '아시아 동반' && link.verdict === 'supports'));
assert.equal(advisory.afterClose.quote.price, gspc.value);
assert.equal(gspc.valueBasis, 'provider-current-value');
assert.equal(advisory.afterClose.quote.basis, '정규장 종가');
assert.equal(advisory.futureCandidate.quote.price, 1234);
assert.deepEqual(advisory.futureLedger, []);
assert.equal(advisory.bridgeWriteOrder.catalogAfter.rawIdentityMismatch, true);
assert.deepEqual(loaderCases.map(({ selected }) => selected), ['durable-snapshot', 'durable-snapshot', 'durable-snapshot', 'fast-plane', 'durable-snapshot', 'fast-plane', null, 'durable-snapshot', 'fast-plane', 'fast-plane']);
assert.deepEqual(workerCases.map(({ published }) => published), [true, true, false]);
assert.ok(workerCases[0].evidenceQuotes === 0 && workerCases[0].rows.filter(({ quality }) => quality === 'STALE').length === 14);
assert.ok(workerCases[1].rows.every(({ observedAt, delayedByMs }) => Date.parse(observedAt) > capturedAt && delayedByMs === 0));
console.log(JSON.stringify({ rows: rows.length, projected: projected.applied, bridge: bridgeRows.size, loaderCases: loaderCases.length, workerCases: workerCases.length, output }));
