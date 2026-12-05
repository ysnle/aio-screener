import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';

const [revision, frozenSource, output] = process.argv.slice(2);
assert.ok(revision && frozenSource && output, 'usage: node <script> <commit> <source dir> <output>');
const source = resolve(frozenSource);
const worker = execFileSync('git', ['show', `${revision}:sw.js`]);
const report = { revision, workerSha256: createHash('sha256').update(worker).digest('hex'), cases: [], requests: [], pageErrors: [] };
function artifact(id) {
  const bytes = execFileSync('git', ['show', `${revision}:public-data/${id}.json`], { maxBuffer: 32_000_000 });
  (report.artifactHashes ||= {})[id] = createHash('sha256').update(bytes).digest('hex');
  return JSON.parse(bytes);
}
const macroHistory = artifact('macro-history');
const history = artifact('history').rows;
const currentMacro = artifact('data');
const creditFields = new Set(['hyOas', 'igOas', 'bbOas', 'bOas', 'cccOas']);
const filteredMacroHistory = { ...macroHistory, series: Object.fromEntries(Object.entries(macroHistory.series).filter(([id]) => !creditFields.has(id))) };
const app = '<!doctype html><meta charset="utf-8"><title>Cache audit</title><p>Audit client</p>';
const fixtures = new Map();
const replies = new Map();
const cacheableQuote = (test, t) => `/public-data/market-snapshot.json?case=${test}&t=${t}`;
const cacheableData = (test, t) => `/public-data/data.json?case=${test}&t=${t}`;
function answer(res, status, body, etag = 'fixture') {
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', etag }).end(JSON.stringify(body));
}
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname === '/sw.js') { res.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'no-store' }).end(worker); return; }
  if (url.pathname.startsWith('/src/')) {
    const path = resolve(source, `.${url.pathname}`);
    if (!path.startsWith(source + sep)) { res.writeHead(404).end(); return; }
    try {
      const body = readFileSync(path);
      res.writeHead(200, { 'content-type': 'text/javascript' }).end(body);
    } catch {
      if (['/src/ui/actions/entry.js', '/src/app/bootstrap.js'].includes(url.pathname)) res.writeHead(200, { 'content-type': 'text/javascript' }).end('');
      else res.writeHead(404).end();
    }
    return;
  }
  if (url.searchParams.has('case')) {
    const key = url.searchParams.get('case');
    report.requests.push({ key, pathname: url.pathname, search: url.search });
    const spec = fixtures.get(key) || { status: 404, body: { state: 'missing' } };
    if (spec.held && url.searchParams.get('t') === '1') {
      replies.set(key, () => answer(res, spec.status, spec.body, spec.etag));
      return;
    }
    answer(res, spec.status, spec.body, spec.etag);
    return;
  }
  if (extname(url.pathname) === '.json') { answer(res, 200, {}); return; }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(app);
});
await new Promise((done, reject) => server.once('error', reject).listen(0, '127.0.0.1', done));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();
const context = await browser.newContext();
const page = await context.newPage();
const peer = await context.newPage();
function record(name, value) { report.cases.push({ name, ...value }); return value; }
page.on('pageerror', (error) => report.pageErrors.push(error.message));
peer.on('pageerror', (error) => report.pageErrors.push(error.message));

async function probe(client, url) {
  return client.evaluate(async (path) => {
    try {
      const response = await fetch(path, { cache: 'no-store' });
      return { status: response.status, arm: response.headers.has('x-cache-time') ? 'worker-cache' : 'network-or-worker-status',
        ttl: response.headers.get('x-cache-ttl'), etag: response.headers.get('etag'), body: await response.json() };
    } catch (error) { return { error: String(error) }; }
  }, url);
}
async function fromCache(client, url) {
  return client.evaluate(async (path) => {
    const response = await caches.match(path);
    return response ? { body: await response.json(), etag: response.headers.get('etag'), ageHeader: response.headers.get('x-cache-time') } : null;
  }, url);
}
async function waitCache(client, url, revisionId) {
  await client.waitForFunction(async ({ path, revisionId }) => (await (await caches.match(path))?.json())?.revision === revisionId,
    { path: url, revisionId }, { timeout: 8000 });
}
const message = (client, type) => client.evaluate((type) => new Promise((done, reject) => {
  const channel = new MessageChannel();
  const timeout = setTimeout(() => reject(new Error(`${type} timeout`)), 5000);
  channel.port1.onmessage = (event) => { clearTimeout(timeout); channel.port1.close(); done(event.data); };
  navigator.serviceWorker.controller.postMessage({ type }, [channel.port2]);
}), type);
const put = (key, revision, extra = {}) => fixtures.set(key, { status: 200, body: { revision, value: revision === 'A' ? 348 : null, ...extra }, etag: `"${revision}"` });

try {
  await Promise.all([page.goto(`${origin}/`), peer.goto(`${origin}/`)]);
  await page.evaluate(async () => { await navigator.serviceWorker.register('/sw.js'); await navigator.serviceWorker.ready; });
  for (const client of [page, peer]) await client.waitForFunction(() => !!navigator.serviceWorker.controller);
  report.health = await message(page, 'GET_HEALTH');
  for (const status of [404, 410, 451]) {
    const key = `status-${status}`;
    put(key, 'A');
    const warm = await probe(page, cacheableQuote(key, 1));
    await waitCache(page, `/public-data/market-snapshot.json?case=${key}`, 'A');
    fixtures.set(key, { status, body: { state: 'unavailable', status } });
    const online = await probe(page, cacheableQuote(key, 2));
    const retained = await fromCache(page, `/public-data/market-snapshot.json?case=${key}`);
    await context.setOffline(true);
    const offlineSecondTab = await probe(peer, cacheableQuote(key, 3));
    await context.setOffline(false);
    record(`explicit-${status}-then-offline`, { warm, online, retained, offlineSecondTab });
    assert.equal(online.status, status);
    assert.equal(offlineSecondTab.status, 200);
    assert.equal(offlineSecondTab.body.revision, 'A');
  }

  const key = 'cache-directive';
  put(key, 'A');
  const warm = await probe(page, cacheableData(key, 1));
  await waitCache(page, `/public-data/data.json?case=${key}`, 'A');
  fixtures.set(key, { status: 503, body: { state: 'maintenance' } });
  const outage = await probe(page, cacheableData(key, 2));
  put(key, 'B', { withdrawn: true });
  const replacement = await probe(page, cacheableData(key, 3));
  await waitCache(page, `/public-data/data.json?case=${key}`, 'B');
  await context.setOffline(true);
  const offlineReplacement = await probe(peer, cacheableData(key, 4));
  await context.setOffline(false);
  record('no-store-maintenance-and-valid-replacement', { warm, outage, replacement, offlineReplacement });
  assert.equal(outage.body.revision, 'A');
  assert.equal(offlineReplacement.body.revision, 'B');

  const waitHeld = async (key) => {
    for (let i = 0; i < 60 && !replies.has(key); i++) await new Promise((done) => setTimeout(done, 50));
    assert.ok(replies.has(key), `held network request did not start: ${key}`);
  };
  fixtures.set('old-finishes-last', { status: 200, held: true, body: { revision: 'A' }, etag: '"A"' });
  const older = probe(page, cacheableQuote('old-finishes-last', 1));
  await waitHeld('old-finishes-last');
  put('old-finishes-last', 'B', { withdrawn: true });
  const fresh = await probe(peer, cacheableQuote('old-finishes-last', 2));
  const raceUrl = '/public-data/market-snapshot.json?case=old-finishes-last';
  await waitCache(page, raceUrl, 'B');
  replies.get('old-finishes-last')();
  const late = await older;
  await waitCache(page, raceUrl, 'A');
  await context.setOffline(true);
  const offlineAfterRace = await probe(peer, cacheableQuote('old-finishes-last', 3));
  await context.setOffline(false);
  record('older-response-finishes-after-replacement', { fresh, late, offlineAfterRace });
  assert.equal(offlineAfterRace.body.revision, 'A');

  const clearKey = 'late-after-clear';
  fixtures.set(clearKey, { status: 200, held: true, body: { revision: 'A' }, etag: '"A"' });
  const waiting = probe(page, cacheableQuote(clearKey, 1));
  await waitHeld(clearKey);
  const acknowledged = await message(peer, 'CLEAR_DATA_CACHE');
  const absent = await fromCache(peer, '/public-data/market-snapshot.json?case=late-after-clear');
  replies.get(clearKey)();
  const oldReply = await waiting;
  await waitCache(peer, '/public-data/market-snapshot.json?case=late-after-clear', 'A');
  const reappeared = await fromCache(peer, '/public-data/market-snapshot.json?case=late-after-clear');
  record('worker-clear-ack-then-delayed-response', { acknowledged, absent, oldReply, reappeared });
  assert.ok(acknowledged.ok && absent === null && reappeared.body.revision === 'A');

  for (const age of [59, 61, null]) {
    const ageKey = `age-${age}`;
    const path = `/public-data/market-snapshot.json?case=${ageKey}`;
    await page.evaluate(async ({ path, age, cacheName }) => {
      const headers = { 'content-type': 'application/json' };
      if (age != null) {
        headers['x-cache-time'] = String(Date.now() - age * 60_000);
        headers['x-cache-ttl'] = '900';
      }
      const cache = await caches.open(cacheName);
      await cache.put(path, new Response(JSON.stringify({ revision: 'A', generatedAt: '2026-01-01T00:00:00Z' }), { headers }));
    }, { path, age, cacheName: report.health.dataCache });
    await context.setOffline(true);
    const result = await probe(peer, cacheableQuote(ageKey, 2));
    await context.setOffline(false);
    record(`cache-age-${age}`, { ageMinutes: age, result });
    assert.equal(result.status, age === 61 ? 503 : 200);
  }

  put('unlisted-macro', 'A');
  const unlisted = '/public-data/macro-history.json?case=unlisted-macro';
  const liveMacro = await probe(page, unlisted);
  const macroCache = await fromCache(page, unlisted);
  await context.setOffline(true);
  const freshTabOfflineMacro = await probe(peer, unlisted);
  await context.setOffline(false);
  record('macro-history-not-in-worker-data-cache', { liveMacro, macroCache, freshTabOfflineMacro });
  assert.equal(liveMacro.status, 200);
  assert.equal(macroCache, null);
  assert.ok(freshTabOfflineMacro.error);

  const tabKey = 'merged-cache-layers';
  put(tabKey, 'A');
  const combined = await page.evaluate(async (target) => {
    const { loadJsonArtifact, stableFetcher } = await import('/src/data/artifact-cache.js');
    window.readAuditArtifact = (options) => loadJsonArtifact(stableFetcher(window), target, options);
    return await window.readAuditArtifact({});
  }, cacheableData(tabKey, 1));
  await waitCache(page, `/public-data/data.json?case=${tabKey}`, 'A');
  const clearAck = await message(peer, 'CLEAR_DATA_CACHE');
  put(tabKey, 'B', { withdrawn: true });
  const withoutForce = await page.evaluate(() => window.readAuditArtifact({}));
  const forced = await page.evaluate(() => window.readAuditArtifact({ force: true }));
  record('worker-clear-keeps-already-decoded-tab-copy', { combined, clearAck, withoutForce, forced });
  assert.equal(withoutForce.revision, 'A');
  assert.equal(forced.revision, 'B');

  const macroKey = 'shared-hy-oas';
  fixtures.set(macroKey, { status: 200, body: macroHistory, etag: '"original"' });
  const marketClock = Date.parse('2026-12-05T06:26:04Z');
  const macroWithoutHy = Object.fromEntries(Object.entries(currentMacro.macro).filter(([id]) => !/hyOAS/i.test(id)));
  const setupSharedMacro = (client) => client.evaluate(async ({ path, history, macro, allocation, marketClock }) => {
    const { refreshSharedArtifact, sharedArtifactIsStale, sharedArtifactState } = await import('/src/data/shared-artifacts.js');
    const { regimeMarketInput } = await import('/src/domain/market/interpretation/inputs.js');
    const { buildMarketRegime } = await import('/src/domain/briefing/market-read.js');
    const key = '_aioMacroHistory';
    const spec = { key, url: path, schemas: [allocation], maxAgeMs: 60 * 60 * 1000 };
    let notices = 0;
    window.addEventListener('aio:inputsLanded', (event) => { if (event.detail?.keys?.includes(key)) notices += 1; });
    window.refreshAuditMacro = async (generation, offset = 0) => {
      window._serverDataMeta = { generatedAt: generation };
      const now = Date.now() + offset;
      const { payload, changed } = await refreshSharedArtifact(window, { ...spec, now });
      const credit = buildMarketRegime(regimeMarketInput({ macro, history, macroHistory: window[key], nowMs: marketClock })).axes.find(({ id }) => id === 'credit');
      return { changed, notices, stale: sharedArtifactIsStale(window, key, { ...spec, now }), state: sharedArtifactState(window, key),
        generatedAt: payload?.generatedAt ?? null, loadedUnderGeneration: window.__aioSharedArtifacts[key].generation,
        lastFailure: window.__aioSharedArtifacts[key].failedAt || null, hasHy: !!payload?.series?.hyOas,
        credit: { state: credit?.state, evidence: credit?.evidence } };
    };
  }, { path: `/public-data/macro-history.json?case=${macroKey}`, history, macro: macroWithoutHy, allocation: macroHistory.schemaVersion, marketClock });
  await Promise.all([setupSharedMacro(page), setupSharedMacro(peer)]);
  const genA = '2026-12-05T05:00:00Z';
  const genB = '2026-12-05T06:00:00Z';
  const genC = '2026-12-05T07:00:00Z';
  const original = await page.evaluate((g) => window.refreshAuditMacro(g), genA);
  fixtures.set(macroKey, { status: 410, body: { state: 'withdrawn' } });
  const [retainedTab, freshTab] = await Promise.all([page.evaluate((g) => window.refreshAuditMacro(g), genB), peer.evaluate((g) => window.refreshAuditMacro(g), genB)]);
  record('real-hy-history-in-open-tab-after-410', { original, retainedTab, freshTab });
  assert.ok(original.hasHy && retainedTab.hasHy && !freshTab.hasHy);
  assert.equal(retainedTab.state, 'ready');
  assert.equal(retainedTab.stale, true);
  assert.equal(retainedTab.credit.state, 'neutral');
  assert.equal(freshTab.credit.state, 'unknown');

  fixtures.set(macroKey, { status: 200, body: filteredMacroHistory, etag: '"same-timestamp-withdrawal"' });
  const sameTimestamp = await page.evaluate((g) => window.refreshAuditMacro(g, 60_001), genB);
  fixtures.set(macroKey, { status: 200, body: { ...filteredMacroHistory, generatedAt: genC }, etag: '"later-timestamp-withdrawal"' });
  const revised = await page.evaluate((g) => window.refreshAuditMacro(g, 60_002), genC);
  record('real-hy-history-same-vintage-removal-event', { sameTimestamp, revised });
  assert.ok(!sameTimestamp.hasHy && !sameTimestamp.changed && revised.changed);
  assert.equal(sameTimestamp.notices, original.notices);
  assert.equal(revised.notices, original.notices + 1);
} finally {
  await browser.close();
  await new Promise((done) => server.close(done));
  writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
}
assert.equal(report.pageErrors.length, 0);
console.log(JSON.stringify({ cases: report.cases.length, originRequests: report.requests.length, output }));
