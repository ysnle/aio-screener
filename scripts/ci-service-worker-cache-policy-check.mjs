#!/usr/bin/env node
// Service worker cache policy and the reference-curriculum offline boundary. v58.86 gate consolidation: the sections below were separate gates until v58.86. They check one subject, so one gate
// runs them in order; every section runs even when an earlier one fails, and the failure names the section.
import { runSections } from './lib/gate-sections.mjs';

await runSections('service-worker-cache-policy', [
// ── section cache-policy (was ci-service-worker-cache-policy-check.mjs) ──
['cache-policy', async () => {
const { default: fs } = await import('node:fs');
const { artifactIdLiterals } = await import('./lib/artifact-id-literals.mjs');

const source = fs.readFileSync('sw.js', 'utf8');
const fail = (message) => { throw new Error(`[sw-cache-policy] ${message}`); };
const block = source.match(/const CRITICAL_SHELL_ASSETS = \[([\s\S]*?)\n\];/)?.[1] || '';
const critical = [...block.matchAll(/['"]([^'"]+)['"]/g)].map((match) => match[1]);
if (!critical.length || critical.length > 12) fail(`critical precache count must be 1..12, got ${critical.length}`);
if (critical.some((asset) => /^https?:\/\//.test(asset))) fail('external CDN assets must not block service-worker install');
for (const required of ['./', './index.html', './offline.html', './version.json', './src/ui/actions/entry.js', './src/app/bootstrap.js']) {
  if (!critical.includes(required)) fail(`critical asset missing: ${required}`);
}
const installBlock = source.slice(source.indexOf("self.addEventListener('install'"), source.indexOf("self.addEventListener('activate'"));
if (!/cache\.addAll\(CRITICAL_SHELL_ASSETS\)/.test(installBlock)) fail('critical assets are not installed atomically');
if (/Promise\.allSettled/.test(installBlock)) fail('install path hides partial failures');
// A hand-maintained "published runtime registry" sat next to the install
// path — 187 entries, no reader anywhere in the repository, 11 of them pointing at
// files that no longer existed — and this assertion was the only thing that
// referenced it. The registry was removed; the reintroduction guard stays.
if (/PUBLISHED_RUNTIME_ASSETS/.test(source)) fail('the removed published-runtime registry returned to the service worker');
if (!/RUNTIME_SHELL_PATH_RE/.test(source) || !/isRuntimeShell/.test(source)) fail('requested js/src modules are not runtime cached');

// TTL was enforced only by purge-on-write, so the network-failure fallback
// returned `caches.match(...)` regardless of age and an offline client could be
// served arbitrarily old market data as if it were current. The read path must
// bound the age itself and must not silently return an expired entry.
const dataFallback = source.slice(source.indexOf('const isData = DATA_URL_PATTERNS'));
if (!dataFallback) fail('data cache branch not found');
if (!/cachedWithinMaxAge\(request, isReference\)/.test(dataFallback)) fail('data/news/reference fallback does not apply the maximum-age bound');
if (!/if \(entry\.stale\) return staleResponse\(/.test(dataFallback)) fail('data fallback can still return an expired cache entry');
if (!/STALE_MAX_AGE_MULTIPLIER/.test(source)) fail('data/news cache fallback has no maximum-age multiplier');
if (!/REFERENCE_MAX_AGE_MS/.test(source)) fail('reference cache fallback has no absolute maximum age');
if (!/_stale:\s*true/.test(source)) fail('a stale cache response is indistinguishable from a current one');
if (!/x-cache-time/.test(source) || !/x-cache-ttl/.test(source)) fail('cache entries do not carry the timestamp/ttl headers the age bound needs');

// A cache pattern that names an artifact no client fetches describes a
// cache that never fills — dead configuration that reads as a guarantee. Every
// published artifact named by the cache routing tables must be referenced by a
// client bundle. The reverse gap (artifacts the client does read but the tables
// do not route) is deliberately not asserted here: widening the cache changes
// offline behaviour and needs its own browser evidence.
const routingTables = [
  source.slice(source.indexOf('const DATA_URL_PATTERNS'), source.indexOf('const REFERENCE_URL_PATTERNS')),
  source.slice(source.indexOf('const REFERENCE_URL_PATTERNS'), source.indexOf('const SENSITIVE_QUERY_RE'))
].join('\n');
const publishedPaths = new Set();
const collect = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = `${dir}/${entry.name}`;
    if (entry.isDirectory()) { collect(full); continue; }
    if (entry.name.endsWith('.json')) publishedPaths.add(full.replace(/^public-data\//, '').replace(/\.json$/, ''));
  }
};
collect('public-data');
const clientSources = [];
const collectClient = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = `${dir}/${entry.name}`;
    if (entry.isDirectory()) { collectClient(full); continue; }
    if (/\.(js|html)$/.test(entry.name)) clientSources.push(fs.readFileSync(full, 'utf8'));
  }
};
collectClient('js');
collectClient('src');
clientSources.push(fs.readFileSync('index.html', 'utf8'));
const clientText = clientSources.join('\n');
// The consumer must reference the artifact PATH. Matching a bare name is not
// evidence: `operations-status` appears in a client bundle as the schema string
// `operations-status-v1`, which made an earlier form of this assertion pass while
// the routing table named a file no client ever fetched.
// Readers name most artifacts by registry id (src/data/artifact-registry.js: artifactUrl('screener.json'),
// loadArtifact(root, 'backtest-history.json')), which is the same path under public-data/.
const clientIds = new Set(artifactIdLiterals(clientText));
const clientReads = (name) => clientIds.has(`${name}.json`) || clientText.includes(`public-data/${name}.json`) || clientText.includes(`./public-data/${name}.json`);
const routedPaths = [...new Set([...routingTables.matchAll(/[a-z0-9][a-z0-9/_-]{3,}/g)].map((match) => match[0]))]
  .filter((token) => publishedPaths.has(token));
const orphanRoutes = routedPaths.filter((name) => !clientReads(name));
if (orphanRoutes.length) fail(`cache routing names artifacts no client fetches: ${orphanRoutes.join(', ')}`);

// P1173 (06 O03 / W06-C): the reverse gap used to be deliberately unasserted — the
// artifacts every client reads (`data`, `history`, `screener`, the screener universe,
// the model-validation status, the telegram digest) were outside every routing table,
// so a network failure had no last-good path at all. They are now routed through the
// same network-first + age-bounded fallback as other data, with their own TTL, so both
// directions are asserted: routed artifacts have consumers, and consumed core data has
// a route.
const CORE_DATA_ARTIFACTS = ['data', 'history', 'screener', 'screener-universe', 'model-validation-status', 'telegram-digest'];
const coreTable = source.slice(source.indexOf('const CORE_DATA_URL_PATTERNS'), source.indexOf('const REFERENCE_URL_PATTERNS'));
if (!coreTable.includes('CORE_DATA_URL_PATTERNS')) fail('core data routing table not found');
// The patterns are written with escaped slashes, so compare against a flattened copy.
const coreTableFlat = coreTable.replace(/\\/g, '');
const unroutedConsumed = CORE_DATA_ARTIFACTS.filter((name) => {
  if (!clientReads(name)) return false;
  return !coreTableFlat.includes(`/public-data/${name}.json`);
});
if (unroutedConsumed.length) fail(`client-consumed core data has no offline route: ${unroutedConsumed.join(', ')}`);
if (!/const CORE_DATA_CACHE_TTL = \d+/.test(source)) fail('core data has no declared TTL of its own');
// A model input and a quote must not share one TTL, or "how old may this be served" has
// a single answer for two different meanings.
if (/var ttl = isReference \? REFERENCE_CACHE_TTL : isNews \? NEWS_CACHE_TTL : DATA_CACHE_TTL;/.test(source)) fail('core data silently shares the quote TTL');
if (!/var ttl = isReference \? REFERENCE_CACHE_TTL : isCoreData \? CORE_DATA_CACHE_TTL : isNews \? NEWS_CACHE_TTL : DATA_CACHE_TTL;/.test(source)) fail('core data is not on the declared TTL path');
// The added branch must not become a way around the age bound.
if (!/isData \|\| isNews \|\| isReference \|\| isCoreData/.test(source)) fail('core data does not enter the age-bounded data branch');
// Discriminating opposite direction: the data tables must not capture the shell.
if (coreTableFlat.split('/public-data/').length - 1 !== CORE_DATA_ARTIFACTS.length) {
  fail(`core data table must name exactly ${CORE_DATA_ARTIFACTS.length} public-data artifacts`);
}
if (CORE_DATA_ARTIFACTS.some((name) => !coreTableFlat.includes(`/public-data/${name}.json`))) {
  fail(`core data table does not match: ${CORE_DATA_ARTIFACTS.filter((name) => !coreTableFlat.includes(`/public-data/${name}.json`)).join(', ')}`);
}
if (/javascript|index\.html|aio-core\.js|sw\.js/.test(coreTable)) fail('the core data table must not route shell assets');

// Behaviour, not text — run the real fetch handler over an in-memory CacheStorage. A copy
// cached under one minute's `?t=` must still answer the next minute's request when the network fails.
{
  const vm = await import('node:vm');
  const stores = new Map();
  const keyOf = (input) => (typeof input === 'string' ? input : input.url);
  const caches = {
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name);
      return { put: async (req, res) => { store.set(keyOf(req), res.clone()); }, match: async (req) => store.get(keyOf(req))?.clone(), keys: async () => [...store.keys()].map((url) => new Request(url)), delete: async (req) => store.delete(keyOf(req)) };
    },
    async match(req) { for (const store of stores.values()) { const hit = store.get(keyOf(req)); if (hit) return hit.clone(); } return undefined; },
    async keys() { return [...stores.keys()]; },
    async delete(name) { return stores.delete(name); }
  };
  const handlers = {};
  let online = true;
  const origin = 'https://example.test';
  const self = { addEventListener: (type, fn) => { handlers[type] = fn; }, registration: { scope: `${origin}/aio/` }, location: { origin }, clients: { claim: async () => {} }, skipWaiting: async () => {} };
  const fetchImpl = async () => { if (!online) throw new TypeError('offline'); return new Response(JSON.stringify({ ok: 1 }), { status: 200, headers: { 'content-type': 'application/json' } }); };
  vm.runInNewContext(source, { self, caches, fetch: fetchImpl, Request, Response, Headers, URL, console, setTimeout, Date });
  const dispatch = async (url) => {
    let responded; const pending = [];
    handlers.fetch({ request: new Request(url), respondWith: (p) => { responded = p; }, waitUntil: (p) => pending.push(p) });
    const response = await responded;
    await Promise.all(pending);
    return response;
  };
  const first = await dispatch(`${origin}/aio/public-data/data.json?t=100`);
  online = false;
  const sameMinute = await dispatch(`${origin}/aio/public-data/data.json?t=100`);
  const nextMinute = await dispatch(`${origin}/aio/public-data/data.json?t=101`);
  const dataKeys = [...(stores.get([...stores.keys()].find((name) => /data/i.test(name))) || new Map()).keys()];
  if (first.status !== 200 || sameMinute.status !== 200 || nextMinute.status !== 200) fail(`P1410 offline fallback lost across cache-busters: ${first.status}/${sameMinute.status}/${nextMinute.status}`);
  if (dataKeys.some((key) => /[?&]t=/.test(key))) fail(`P1410 data cache keyed by the cache-buster: ${dataKeys.join(', ')}`);
}

// v57.61 (perf): an unchanged 200 (same ETag) is not copied into DATA_CACHE again while the cached copy is
// younger than half its TTL; a changed ETag is. Purge is throttled, not removed.
{
  const vm = await import('node:vm');
  const store = new Map(); let puts = 0;
  const keyOf = (input) => (typeof input === 'string' ? input : input.url);
  const cache = { put: async (req, res) => { puts += 1; store.set(keyOf(req), res.clone()); }, match: async (req) => store.get(keyOf(req))?.clone(), keys: async () => [...store.keys()].map((url) => new Request(url)), delete: async (req) => store.delete(keyOf(req)) };
  const caches = { open: async () => cache, match: async (req) => store.get(keyOf(req))?.clone(), keys: async () => [], delete: async () => true };
  const handlers = {}; let etag = '"a"';
  const origin = 'https://example.test';
  const self = { addEventListener: (type, fn) => { handlers[type] = fn; }, registration: { scope: `${origin}/aio/` }, location: { origin }, clients: { claim: async () => {} }, skipWaiting: async () => {} };
  const fetchImpl = async () => new Response('{"ok":1}', { status: 200, headers: { 'content-type': 'application/json', etag } });
  vm.runInNewContext(source, { self, caches, fetch: fetchImpl, Request, Response, Headers, URL, console, setTimeout, Date });
  const dispatch = async (url) => {
    let responded; const pending = [];
    handlers.fetch({ request: new Request(url), respondWith: (p) => { responded = p; }, waitUntil: (p) => pending.push(p) });
    const response = await responded; await response.text(); await Promise.all(pending);
  };
  const url = `${origin}/aio/public-data/data.json`;
  await dispatch(url); await dispatch(url);
  if (puts !== 1) fail(`v57.61 an unchanged (same ETag) data response was re-copied into DATA_CACHE: ${puts} puts`);
  etag = '"b"'; await dispatch(url);
  if (puts !== 2) fail(`v57.61 a changed ETag did not refresh DATA_CACHE: ${puts} puts`);
  if (!/PURGE_INTERVAL_MS/.test(source) || !/maybePurgeExpiredData\(c\)/.test(source)) fail('v57.61 DATA_CACHE purge is no longer throttled');
}

// The purge deletes an entry only past the age the offline read path still serves it, and a core artifact is one
// cache entry whatever its query (history.json is asked with `?g=<minute>`; each key was another 4.4 MB copy).
{
  const vm = await import('node:vm');
  const origin = 'https://example.test';
  const stores = new Map();
  const keyOf = (input) => (typeof input === 'string' ? input : input.url);
  const openStore = (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name);
    return { put: async (req, res) => { store.set(keyOf(req), res.clone()); }, match: async (req) => store.get(keyOf(req))?.clone(), keys: async () => [...store.keys()].map((url) => new Request(url)), delete: async (req) => store.delete(keyOf(req)) };
  };
  const caches = { open: async (name) => openStore(name), async match(req) { for (const store of stores.values()) { const hit = store.get(keyOf(req)); if (hit) return hit.clone(); } return undefined; }, keys: async () => [...stores.keys()], delete: async (name) => stores.delete(name) };
  const handlers = {}; let online = true;
  const self = { addEventListener: (type, fn) => { handlers[type] = fn; }, registration: { scope: `${origin}/aio/` }, location: { origin }, clients: { claim: async () => {} }, skipWaiting: async () => {} };
  const fetchImpl = async () => { if (!online) throw new TypeError('offline'); return new Response('{"rows":[]}', { status: 200, headers: { 'content-type': 'application/json' } }); };
  const context = { self, caches, fetch: fetchImpl, Request, Response, Headers, URL, console, setTimeout, Date };
  vm.runInNewContext(source, context);
  const dispatch = async (url) => {
    let responded; const pending = [];
    handlers.fetch({ request: new Request(url), respondWith: (p) => { responded = p; }, waitUntil: (p) => pending.push(p) });
    const response = await responded; await Promise.all(pending);
    return response;
  };
  await dispatch(`${origin}/aio/public-data/history.json?g=1001`);
  await dispatch(`${origin}/aio/public-data/history.json?g=1002&t=5`);
  const dataStore = [...stores.entries()].find(([name]) => name.startsWith('aio-data-'))?.[1] || new Map();
  const historyKeys = [...dataStore.keys()].filter((key) => key.includes('history.json'));
  if (historyKeys.length !== 1 || historyKeys[0] !== `${origin}/aio/public-data/history.json`) fail(`a core artifact is cached once per query instead of once by its path: ${historyKeys.join(', ')}`);
  online = false;
  if ((await dispatch(`${origin}/aio/public-data/history.json?g=1003`)).status !== 200) fail('a core artifact asked with a new ?g= has no offline copy');
  online = true;

  const now = Date.now();
  const purgeStore = openStore('purge-fixture');
  const entry = (url, ageMs, ttl) => purgeStore.put(new Request(url), new Response('{}', { headers: { 'x-cache-time': String(now - ageMs), 'x-cache-ttl': String(ttl) } }));
  const hour = 3600 * 1000;
  await entry(`${origin}/aio/public-data/data.json`, 2 * hour, 3600);           // inside the 4x offline window
  await entry(`${origin}/aio/public-data/screener.json`, 5 * hour, 3600);       // past it
  await entry(`${origin}/aio/public-data/knowledge/status-summary.json`, 2 * 24 * hour, 86400); // reference: 7-day window
  await context.purgeExpiredData(purgeStore);
  await new Promise((resolve) => setTimeout(resolve, 0));
  const left = [...stores.get('purge-fixture').keys()].map((key) => key.replace(`${origin}/aio/public-data/`, ''));
  if (!left.includes('data.json') || !left.includes('knowledge/status-summary.json')) fail(`the purge deleted a copy the offline read path still serves: kept ${left.join(', ')}`);
  if (left.includes('screener.json')) fail('the purge kept a copy past its offline maximum age');
}

// Behaviour of the shell branch. A classic script carrying THIS worker's ?v= is served
// cache-first from this version's shell cache; any other ?v= and every unversioned shell asset go
// to the network with HTTP revalidation ('no-cache', never 'no-store'); a version bump renames the
// shell cache, activation deletes the old one, and the new worker re-fetches the versioned script.
{
  const vm = await import('node:vm');
  const run = (workerSource, stores, fetchLog, online) => {
    const keyOf = (input) => (typeof input === 'string' ? input : input.url);
    const caches = {
      async open(name) {
        if (!stores.has(name)) stores.set(name, new Map());
        const store = stores.get(name);
        return { put: async (req, res) => { store.set(keyOf(req), res.clone()); }, match: async (req) => store.get(keyOf(req))?.clone(), keys: async () => [...store.keys()].map((url) => new Request(url)), delete: async (req) => store.delete(keyOf(req)), addAll: async () => {} };
      },
      async match(req) { for (const store of stores.values()) { const hit = store.get(keyOf(req)); if (hit) return hit.clone(); } return undefined; },
      async keys() { return [...stores.keys()]; },
      async delete(name) { return stores.delete(name); }
    };
    const handlers = {};
    const origin = 'https://example.test';
    const self = { addEventListener: (type, fn) => { handlers[type] = fn; }, registration: { scope: `${origin}/aio/` }, location: { origin }, clients: { claim: async () => {} }, skipWaiting: async () => {} };
    const fetchImpl = async (req, init) => {
      if (!online.value) throw new TypeError('offline');
      fetchLog.push({ url: keyOf(req), cache: init?.cache || 'default' });
      return new Response(`body ${fetchLog.length}`, { status: 200, headers: { 'content-type': 'text/javascript' } });
    };
    vm.runInNewContext(workerSource, { self, caches, fetch: fetchImpl, Request, Response, Headers, URL, console, setTimeout, Date });
    const dispatch = async (url) => {
      let responded; const pending = [];
      handlers.fetch({ request: new Request(url), respondWith: (p) => { responded = p; }, waitUntil: (p) => pending.push(p) });
      const response = await responded;
      await Promise.all(pending);
      return { status: response.status, text: await response.text() };
    };
    const activate = async () => { let done; handlers.activate({ waitUntil: (p) => { done = p; } }); await done; };
    return { dispatch, activate };
  };
  const swVersion = source.match(/const SW_VERSION = '(v?[^']+)'/)?.[1];
  if (!swVersion) fail('P1755 SW_VERSION not found');
  const assetVersion = swVersion.replace(/^v/, '');
  const base = 'https://example.test/aio';
  const stores = new Map(); const log = []; const online = { value: true };
  const sw = run(source, stores, log, online);
  const versioned = `${base}/js/aio-core.js?v=${assetVersion}`;
  const first = await sw.dispatch(versioned);
  const second = await sw.dispatch(versioned);
  if (first.status !== 200 || second.text !== first.text || log.filter((entry) => entry.url === versioned).length !== 1) fail('P1755 a current-version classic script is not served cache-first after the first fetch');
  online.value = false;
  if ((await sw.dispatch(versioned)).text !== first.text) fail('P1755 a cached current-version classic script is unavailable offline');
  online.value = true;
  const otherVersion = `${base}/js/aio-core.js?v=0.0`;
  await sw.dispatch(otherVersion); await sw.dispatch(otherVersion);
  if (log.filter((entry) => entry.url === otherVersion).length !== 2) fail('P1755 a classic script with a different ?v= was served cache-first');
  // A content-hashed name (the deploy's JS chunks and its bundled stylesheet) is fetched once and then served from
  // CHUNK_CACHE, also offline; the plain responsive.css the repository and local server use stays network-first below.
  for (const url of [`${base}/src/chunks/chunk-ABCD2345.js`, `${base}/src/chunks/responsive-MHTOKRPK.css`]) {
    const hashedFirst = await sw.dispatch(url);
    const hashedSecond = await sw.dispatch(url);
    if (hashedFirst.status !== 200 || hashedSecond.text !== hashedFirst.text || log.filter((entry) => entry.url === url).length !== 1) fail(`a content-hashed asset is not served cache-first after the first fetch: ${url}`);
    if (![...(stores.get('aio-chunks') || new Map()).keys()].includes(url)) fail(`a content-hashed asset is not kept in the chunk cache: ${url}`);
    online.value = false;
    if ((await sw.dispatch(url)).text !== hashedFirst.text) fail(`a cached content-hashed asset is unavailable offline: ${url}`);
    online.value = true;
  }
  for (const url of [`${base}/index.html`, `${base}/version.json`, `${base}/src/app/bootstrap.js`, `${base}/src/domain/news/stories.js`, `${base}/src/ui/styles/responsive.css`, `${base}/src/chunks/responsive.css`]) {
    await sw.dispatch(url); await sw.dispatch(url);
    const hits = log.filter((entry) => entry.url === url);
    if (hits.length !== 2) fail(`P1755 an unversioned shell asset is not network-first: ${url}`);
    if (hits.some((entry) => entry.cache !== 'no-cache')) fail(`P1755 an unversioned shell asset is not revalidated with cache:'no-cache': ${url} ${hits.map((entry) => entry.cache).join(',')}`);
  }
  online.value = false;
  if ((await sw.dispatch(`${base}/src/domain/news/stories.js`)).status !== 200) fail('P1755 unversioned shell module lost its offline cache fallback');
  online.value = true;
  // Version bump: a new worker (new SW_VERSION, same ?v= rewritten by bump-version) must not reuse the old cache.
  const bumped = source.replace(`const SW_VERSION = '${swVersion}'`, `const SW_VERSION = '${swVersion}9'`);
  if (bumped === source) fail('P1755 could not derive a bumped worker for the invalidation check');
  const oldShell = [...stores.keys()].find((name) => name.startsWith('aio-shell-'));
  const sw2 = run(bumped, stores, log, online);
  await sw2.activate();
  if (stores.has(oldShell)) fail('P1755 a version bump did not delete the previous versioned shell cache');
  const bumpedUrl = `${base}/js/aio-core.js?v=${assetVersion}9`;
  const before = log.length;
  const fresh = await sw2.dispatch(bumpedUrl);
  if (log.length !== before + 1 || fresh.text === first.text) fail('P1755 the bumped worker served a versioned script without fetching it');
  const staleAfterBump = await sw2.dispatch(versioned);
  if (log.length !== before + 2 || staleAfterBump.text === first.text) fail('P1755 the bumped worker served the previous version cache-first');
  // A code change shipped under the SAME version must still reach returning readers.
  const rehashed = source.replace("const SW_CODE_HASH = 'local';", "const SW_CODE_HASH = 'c0ffee000001';");
  if (rehashed === source) fail('v57.54 sw.js has no SW_CODE_HASH placeholder for the deploy-time code hash');
  const sameVersionShell = [...stores.keys()].find((name) => name.startsWith('aio-shell-'));
  const sw3 = run(rehashed, stores, log, online);
  await sw3.activate();
  if (stores.has(sameVersionShell)) fail('v57.54 a new code hash under the same version did not retire the previous shell cache');
  const beforeHash = log.length;
  await sw3.dispatch(`${base}/js/aio-core.js?v=${assetVersion}9`);
  if (log.length !== beforeHash + 1) fail('v57.54 a new code hash served a same-version script from the old cache');
}
// A precache entry must answer the request the page actually makes. Install the worker with a real addAll, go
// offline, and request every index.html script whose path is precached exactly as the page writes its src (a ?v=
// query included): cache.match compares the query, so a query-less precache entry for a versioned script is dead.
{
  const vm = await import('node:vm');
  const origin = 'https://example.test';
  const scope = `${origin}/aio/`;
  const stores = new Map();
  const keyOf = (input) => (typeof input === 'string' ? new URL(input, scope).href : input.url);
  let online = true;
  const caches = {
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name);
      return { put: async (req, res) => { store.set(keyOf(req), res.clone()); }, match: async (req) => store.get(keyOf(req))?.clone(), keys: async () => [...store.keys()].map((url) => new Request(url)), delete: async (req) => store.delete(keyOf(req)), addAll: async (list) => { for (const url of list) store.set(keyOf(url), new Response('precached', { status: 200 })); } };
    },
    async match(req) { for (const store of stores.values()) { const hit = store.get(keyOf(req)); if (hit) return hit.clone(); } return undefined; },
    async keys() { return [...stores.keys()]; },
    async delete(name) { return stores.delete(name); }
  };
  const handlers = {};
  const self = { addEventListener: (type, fn) => { handlers[type] = fn; }, registration: { scope }, location: { origin }, clients: { claim: async () => {} }, skipWaiting: async () => {} };
  const fetchImpl = async () => { if (!online) throw new TypeError('offline'); return new Response('network', { status: 200 }); };
  vm.runInNewContext(source, { self, caches, fetch: fetchImpl, Request, Response, Headers, URL, console, setTimeout, Date });
  let installed; handlers.install({ waitUntil: (p) => { installed = p; } }); await installed;
  online = false;
  const precachedPaths = new Set(critical.map((asset) => new URL(asset, scope).pathname));
  const pageScripts = [...fs.readFileSync('index.html', 'utf8').matchAll(/<script\b[^>]*\ssrc="(\.\/[^"]+)"/g)].map((match) => new URL(match[1], scope));
  const deadEntries = [];
  for (const url of pageScripts.filter((u) => precachedPaths.has(u.pathname))) {
    let responded;
    handlers.fetch({ request: new Request(url.href), respondWith: (p) => { responded = p; }, waitUntil: () => {} });
    const response = await responded;
    if (response.status !== 200 || (await response.text()) !== 'precached') deadEntries.push(url.href.replace(scope, './'));
  }
  if (deadEntries.length) fail(`v59.98 precached script entries never answer the page's own request offline: ${deadEntries.join(', ')}`);
}
const deployYml = fs.readFileSync('.github/workflows/pages-deploy.yml', 'utf8');
if (deployYml.includes('node scripts/stage-v2-deployment.mjs')) {
  const source = deployYml.split(`sw.js" <<'SW'\n`)[1]?.split('\n          SW')[0];
  if (!source) fail('Pages must stage the v1 retirement worker');
  const handlers = {}, removed = [];
  let installed = false, unregistered = false, refreshed = false, activation;
  const vm = await import('node:vm');
  vm.runInNewContext(source, {
    self: {
      addEventListener: (name, handler) => { handlers[name] = handler; },
      skipWaiting: () => { installed = true; },
      registration: { unregister: async () => { unregistered = true; } },
      clients: { matchAll: async () => [{ url: '/aio-screener/', navigate: url => { refreshed = url === '/aio-screener/'; } }] },
    },
    caches: {
      keys: async () => ['aio-shell-old', 'aio-data-old', 'aio-chunks', 'aio-screener-observed-v1-US', 'other'],
      delete: async name => { removed.push(name); },
    },
  }, { timeout: 1000 });
  handlers.install();
  handlers.activate({ waitUntil: promise => { activation = promise; } });
  await activation;
  if (!installed || !unregistered || !refreshed || handlers.fetch ||
      removed.sort().join(',') !== 'aio-chunks,aio-data-old,aio-shell-old') fail('Unsafe v1 cache retirement');
} else if (!/code_hash=.*find index\.html offline\.html js src -type f/.test(deployYml) || !/s\/\^const SW_CODE_HASH = 'local';\$\//.test(deployYml)) fail('v57.54 pages-deploy no longer stamps the shipped-code hash into sw.js');

console.log(`Service-worker cache policy OK: ${critical.length} critical assets; ${routedPaths.length} routed artifacts all have a client consumer; ${CORE_DATA_ARTIFACTS.length} consumed core artifacts are age-bounded with their own TTL; route modules are request-driven.`);
}, 'code'],
// ── section hashed-stylesheet: the real deploy bundle names its one stylesheet by content hash ──
// Pages resets every ETag on each of the day's ~30 data deploys, so a sheet under a fixed name was downloaded again
// after each one. The staged build must emit exactly one src/chunks/responsive-<HASH>.css, point index.html's preload
// and stylesheet link at it (and nowhere at the source name), hand it to the worker's offline boot set, and the built
// worker must serve it cache-first, need it for offline boot, and keep only this build's sheet on activation.
['hashed-stylesheet', async () => {
const fs = (await import('node:fs')).default;
const os = (await import('node:os')).default;
const path = (await import('node:path')).default;
const vm = await import('node:vm');
const { spawnSync } = await import('node:child_process');
const { fileURLToPath } = await import('node:url');
const { stagePagesCode, STYLE_ENTRY, HASHED_STYLE_RE } = await import('./lib/pages-bundle-config.mjs');
const fail = (message) => { throw new Error(`[sw-hashed-stylesheet] ${message}`); };
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'aio-hashed-style-'));
try {
  const pages = stagePagesCode(root, path.join(stage, 'pages'));
  const manifestPath = path.join(stage, 'manifest.json');
  const built = spawnSync(process.execPath, ['scripts/build-pages-bundle.mjs', pages, '--manifest', manifestPath], { cwd: root, encoding: 'utf8' });
  if (built.status !== 0) fail(`build-pages-bundle failed: ${(built.stderr || built.stdout).slice(0, 400)}`);
  const sheets = fs.readdirSync(path.join(pages, 'src/chunks')).filter((name) => name.endsWith('.css')).map((name) => `src/chunks/${name}`);
  if (sheets.length !== 1 || !HASHED_STYLE_RE.test(sheets[0])) fail(`the bundle must emit exactly one hashed stylesheet, found: ${sheets.join(', ') || 'none'}`);
  const sheet = sheets[0];
  const html = fs.readFileSync(path.join(pages, 'index.html'), 'utf8');
  const links = [...html.matchAll(/<link\b[^>]*>/g)].map((match) => match[0]).filter((tag) => tag.includes(`href="${sheet}"`));
  if (links.length !== 2 || !links.some((tag) => /rel="preload"/.test(tag) && /as="style"/.test(tag)) || !links.some((tag) => /rel="stylesheet"/.test(tag))) fail(`index.html must name ${sheet} in one preload and one stylesheet link: ${links.join(' ')}`);
  const hrefs = [...html.matchAll(/\bhref="([^"]*)"/g)].map((match) => match[1]);
  if (html.includes(STYLE_ENTRY) || hrefs.some((href) => href.endsWith('responsive.css'))) fail(`the bundled index.html still names the unhashed sheet ${STYLE_ENTRY}`);
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  if (manifest.stylesheet !== sheet || !manifest.files?.[sheet] || Object.hasOwn(manifest.files, STYLE_ENTRY)) fail(`the bundle manifest does not record ${sheet} as the shipped stylesheet`);
  const worker = fs.readFileSync(path.join(pages, 'sw.js'), 'utf8');
  const offlineBoot = JSON.parse(worker.match(/^const OFFLINE_BOOT = (.+);$/m)?.[1] || 'null');
  if (!offlineBoot?.chunks?.includes(sheet) || Object.hasOwn(offlineBoot.shell || {}, STYLE_ENTRY)) fail(`OFFLINE_BOOT must list ${sheet} among its content-addressed chunks, not the source sheet among its shell assets`);

  // Run the built worker over an in-memory CacheStorage.
  const origin = 'https://example.test';
  const scope = `${origin}/aio/`;
  const stores = new Map();
  // Like CacheStorage, a string or URL key is resolved against the scope.
  const keyOf = (input) => (typeof input?.url === 'string' ? input.url : new URL(String(input), scope).href);
  const caches = {
    async open(name) {
      if (!stores.has(name)) stores.set(name, new Map());
      const store = stores.get(name);
      return { put: async (req, res) => { store.set(keyOf(req), res.clone()); }, match: async (req) => store.get(keyOf(req))?.clone(), keys: async () => [...store.keys()].map((url) => new Request(url)), delete: async (req) => store.delete(keyOf(req)), addAll: async () => {} };
    },
    async match(req) { for (const store of stores.values()) { const hit = store.get(keyOf(req)); if (hit) return hit.clone(); } return undefined; },
    async keys() { return [...stores.keys()]; },
    async delete(name) { return stores.delete(name); }
  };
  const handlers = {}; const fetched = []; let online = true;
  const self = { addEventListener: (type, fn) => { handlers[type] = fn; }, registration: { scope }, location: { origin }, clients: { claim: async () => {} }, skipWaiting: async () => {} };
  const fetchImpl = async (req) => {
    if (!online) throw new TypeError('offline');
    fetched.push(keyOf(req));
    const file = path.join(pages, new URL(keyOf(req)).pathname.slice('/aio/'.length));
    return fs.existsSync(file) ? new Response(fs.readFileSync(file), { status: 200 }) : new Response('missing', { status: 404 });
  };
  vm.runInNewContext(worker, { self, caches, fetch: fetchImpl, Request, Response, Headers, URL, console, setTimeout, Date, crypto: globalThis.crypto });
  const dispatch = async (request) => {
    let responded; const pending = [];
    handlers.fetch({ request, respondWith: (p) => { responded = p; }, waitUntil: (p) => pending.push(p) });
    const response = await responded; await Promise.all(pending);
    return response;
  };
  const sheetUrl = new URL(sheet, scope).href;
  await dispatch(new Request(sheetUrl)); await dispatch(new Request(sheetUrl));
  if (fetched.filter((url) => url === sheetUrl).length !== 1) fail(`the built worker does not serve ${sheet} cache-first`);

  // Offline boot: a cached document whose shell and chunks are all present boots; the same document without its
  // hashed sheet in the chunk cache falls back to the offline recovery page instead of an unstyled app.
  let installed; handlers.install({ waitUntil: (p) => { installed = p; } }); await installed;
  const shellName = [...stores.keys()].find((name) => name.startsWith('aio-shell-'));
  if (!shellName) fail('the built worker has no shell cache');
  const shell = await caches.open(shellName);
  const read = (rel) => fs.readFileSync(path.join(pages, rel.split('?')[0]));
  await shell.put(new Request(new URL('./index.html', scope).href), new Response(html));
  await shell.put(new Request(new URL('./offline.html', scope).href), new Response(read('offline.html')));
  for (const rel of Object.keys(offlineBoot.shell)) await shell.put(new Request(new URL(rel, scope).href), new Response(read(rel)));
  const chunks = await caches.open('aio-chunks');
  for (const rel of offlineBoot.chunks) await chunks.put(new Request(new URL(rel, scope).href), new Response(read(rel)));
  online = false;
  const navigate = () => dispatch({ url: new URL('./index.html', scope).href, method: 'GET', mode: 'navigate' });
  const warm = await navigate();
  const warmHtml = await warm.text();
  if (warm.status !== 200 || !warmHtml.includes(`href="${sheet}"`)) fail(`a complete cached release did not boot offline (status ${warm.status})`);
  await chunks.delete(new Request(sheetUrl));
  const missing = await navigate();
  if (missing.status !== 503) fail(`a cached document whose hashed stylesheet is not cached booted offline (status ${missing.status})`);
  await chunks.put(new Request(sheetUrl), new Response(read(sheet)));
  online = true;

  // Activation keeps the current sheet and every JS chunk, and drops sheets of earlier builds.
  const oldSheet = new URL('./src/chunks/responsive-AAAAAAAA.css', scope).href;
  const lazyChunk = new URL('./src/chunks/chunk-AAAAAAAA.js', scope).href;
  await chunks.put(new Request(oldSheet), new Response('/* earlier build */'));
  await chunks.put(new Request(lazyChunk), new Response('export {}'));
  let activated; handlers.activate({ waitUntil: (p) => { activated = p; } }); await activated;
  const kept = new Set(stores.get('aio-chunks')?.keys() || []);
  if (kept.has(oldSheet)) fail('activation kept the hashed stylesheet of an earlier build');
  if (!kept.has(sheetUrl) || !kept.has(lazyChunk)) fail('activation dropped the current stylesheet or a JS chunk');

  const activate = async () => { let done; handlers.activate({ waitUntil: (p) => { done = p; } }); await done; };
  const bootUrls = offlineBoot.chunks.map((rel) => new URL(rel, scope).href);
  // No wipe-all cliff: past CHUNK_CACHE_MAX the oldest entries of other builds go, never this build's boot chunks.
  const chunkMax = Number(worker.match(/const CHUNK_CACHE_MAX = (\d+);/)?.[1]);
  for (let i = 0; i < chunkMax + 50; i += 1) await chunks.put(new Request(new URL(`./src/chunks/old-${i}.js`, scope).href), new Response('export {}'));
  await activate();
  const afterCliff = [...(stores.get('aio-chunks')?.keys() || [])];
  if (bootUrls.some((url) => !afterCliff.includes(url))) fail(`activation past ${chunkMax} chunk entries dropped this build's boot chunks (${afterCliff.length} left)`);
  if (afterCliff.length > chunkMax) fail(`activation left ${afterCliff.length} chunk entries, more than ${chunkMax}`);
  // With the deployment manifest, activation keeps exactly the chunks this build names: boot and lazy ones.
  const lazyCurrent = Object.keys(manifest.files).find((rel) => rel.startsWith('src/chunks/') && !offlineBoot.chunks.includes(rel));
  if (!lazyCurrent) fail('the bundle has no lazy chunk to check activation against');
  await chunks.put(new Request(new URL(lazyCurrent, scope).href), new Response(read(lazyCurrent)));
  fs.writeFileSync(path.join(pages, 'deployment.json'), JSON.stringify({ appRevision: 'fixture', bundle: manifest }));
  await activate();
  const afterManifest = new Set(stores.get('aio-chunks')?.keys() || []);
  if (bootUrls.some((url) => !afterManifest.has(url)) || !afterManifest.has(new URL(lazyCurrent, scope).href)) fail('activation with the deployment manifest dropped a chunk this build names');
  const strays = [...afterManifest].filter((url) => !Object.hasOwn(manifest.files, url.slice(scope.length)));
  if (strays.length) fail(`activation with the deployment manifest kept ${strays.length} chunks of earlier builds, e.g. ${strays[0]}`);
  console.log(`Hashed stylesheet OK: ${sheet} (${fs.statSync(path.join(pages, sheet)).size} bytes); index.html preload + link rewritten; cache-first, required for offline boot, earlier sheets evicted on activate.`);
} finally {
  fs.rmSync(stage, { recursive: true, force: true });
}
}, 'code'],
// ── section reference-curriculum (was ci-reference-curriculum-contract-check.mjs) ──
['reference-curriculum', async () => {
const { readFileSync } = await import('node:fs');
const { dirname, join } = await import('node:path');
const { fileURLToPath } = await import('node:url');

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(root, path), 'utf8');
const artifact = JSON.parse(read('public-data/principles/reference-curriculum.json'));
const routes = new Set(JSON.parse(read('architecture/golden-routes.json')).routes || []);
const renderer = read('src/ui/knowledge/reference-curriculum.js');
const page = read('src/ui/pages/principles.js');
const chat = read('src/ui/chat/panel.js');
const glossary = read('js/aio-glossary.js');
const serviceWorker = read('sw.js');
const errors = [];
const check = (label, condition) => { if (!condition) errors.push(label); };

check('schema/status/publication boundary', artifact.schemaVersion === 'market-learning-curriculum.v1' && artifact.status === 'REFERENCE_CONNECTED' && artifact.publication === 'EDUCATIONAL_REFERENCE_ONLY');
check('boundary excludes securities, prices, targets, forecasts and instructions', /특정 종목/.test(artifact.boundary) && /가격/.test(artifact.boundary) && /목표가/.test(artifact.boundary) && /전망/.test(artifact.boundary) && /매매 지시/.test(artifact.boundary));
check('six-step decision loop is stable', JSON.stringify((artifact.decisionLoop || []).map((item) => item.id)) === JSON.stringify(['claim', 'evidence', 'response', 'exposure', 'invalidation', 'journal']));
check('0~10 stage sequence is complete', artifact.stages?.length === 11 && artifact.stages.every((stage, index) => stage.number === index && stage.id === `stage-${String(index).padStart(2, '0')}`));

const sources = new Map((artifact.sourceNotes || []).map((source) => [source.id, source]));
check('nine unique public article sources', sources.size === 9 && [...sources.values()].every((source) => /^https:\/\/x\.com\/blazingbees\/status\/\d+$/.test(source.url)));
const lessons = (artifact.stages || []).flatMap((stage) => stage.lessons || []);
check('every stage has questions and lessons', artifact.stages?.every((stage) => stage.questions?.length >= 2 && stage.lessons?.length >= 1));
check('every lesson has observable framework/mechanism/invalidation', lessons.every((lesson) => lesson.id && lesson.title && lesson.framework && lesson.mechanism && lesson.invalidation));
check('every lesson source resolves', lessons.every((lesson) => lesson.sourceIds?.length && lesson.sourceIds.every((sourceId) => sources.has(sourceId))));
check('every route bridge resolves and carries metric/timeframe', lessons.every((lesson) => routes.has(lesson.routeTarget?.routeId) && lesson.routeTarget?.metric && lesson.routeTarget?.timeframe));

const forbiddenKeys = new Set(['price', 'targetPrice', 'forecast', 'brokerTiming', 'leverageThreshold', 'signal', 'ticker', 'symbol', 'recommendation']);
const keyStack = [artifact];
let forbiddenKey = null;
while (keyStack.length && !forbiddenKey) {
  const value = keyStack.pop();
  if (!value || typeof value !== 'object') continue;
  for (const [key, child] of Object.entries(value)) {
    if (forbiddenKeys.has(key)) { forbiddenKey = key; break; }
    keyStack.push(child);
  }
}
check('artifact has no live/trade payload fields', forbiddenKey === null);

check('renderer uses safe text and external-link boundaries', /textContent/.test(renderer) && /applySafeExternalLink/.test(renderer) && !/innerHTML/.test(renderer));
check('renderer exposes tab and selection semantics', /role', 'tablist'/.test(renderer) && /role', 'tab'/.test(renderer) && /aria-selected/.test(renderer) && /aria-pressed/.test(renderer));
check('renderer route bridge delegates navigation', /onNavigate\(lesson\.routeTarget\)/.test(renderer));
check('page lazy-loads and reports curriculum capability', /REFERENCE_CURRICULUM_URL/.test(page) && /ensureLibraryCapabilities/.test(page) && /aioPrinciplesReferenceCurriculum/.test(page) && /activeReferenceStageId/.test(page));
// P1111 removed the service worker's 184-entry runtime registry (no reader, 11
// entries pointing at files that no longer existed). Offline ownership of a
// runtime module is granted by the request-driven shell rule, not by an
// enumeration entry, so the guarantee this check protects is that `/js` and
// `/src` requests are runtime-cached.
check('service worker owns the renderer module', /RUNTIME_SHELL_PATH_RE/.test(serviceWorker) && /isRuntimeShell/.test(serviceWorker) && serviceWorker.includes('(?:js|src)'));
check('chat context keeps the framework in REFERENCE lane', /AIO_MARKET_LEARNING_REFERENCE/.test(chat) && /sourceKind:\s*'REFERENCE'/.test(chat) && /가설 → 증거 → 시장 반응 → 포지션 크기 → 무효화 → 복기/.test(chat) && /never as live market data or a trade instruction/.test(chat));
check('glossary contains the integrated educational vocabulary', ['예측보다 대응', '논점 무효화', '주도주', '에코챔버', '지수 바스켓', '반대매매'].every((term) => glossary.includes(term)));

if (errors.length) {
  console.error('Reference curriculum contract failed:');
  errors.forEach((error) => console.error(` - ${error}`));
  process.exit(1);
}
console.log(JSON.stringify({ ok: true, stages: artifact.stages.length, lessons: lessons.length, sources: sources.size, routes: new Set(lessons.map((lesson) => lesson.routeTarget.routeId)).size, publication: artifact.publication }));
}, 'code'],

// ── section cache-lifetimes (QA-CRED-16) ──
// Every layer that caches published data or proxied quotes declares its own lifetime: the service worker (sw.js), the
// proxy Worker (cloudflare-worker-proxy.js), the data-plane Worker (worker/data-plane.js) and the proxy transport's
// last-good localStorage store. This table is the one place the lifetimes are written down per resource class; each
// layer's literal is read back and compared, so a lifetime changed in one layer without this table (and without the
// layers it must agree with) fails here. The cross-layer rules below hold the classes apart: the service worker must
// never store a proxied (`?url=`) answer or the fast-plane origin, so a proxy or data-plane lifetime is never doubled
// by a second, independently aged copy in the browser.
['cache-lifetimes', async () => {
const { default: fs } = await import('node:fs');
const fail = (message) => { throw new Error(`[cache-lifetimes] ${message}`); };
const LIFETIMES = Object.freeze({
  // Upstream quote/chart/API read through the proxy `?url=` route: edge and browser share one TTL; the SW never stores it.
  proxiedQuote: { proxyEdgeSeconds: 120, proxyBrowserMaxAgeSeconds: 120, serviceWorker: 'not-stored', clientLastGoodSeconds: 21600 },
  // RSS/news read through the proxy, and the same feeds fetched directly (the only news the SW can store): one TTL.
  proxiedNews: { proxyEdgeSeconds: 1800, proxyBrowserMaxAgeSeconds: 1800, serviceWorkerSeconds: 1800, clientLastGoodSeconds: 21600 },
  // Market snapshot: fast plane /quotes (data-plane) first, durable public-data/market-snapshot.json second. The loader
  // asks both with cache:'no-store'; the SW keeps only the durable file as a network-first offline copy.
  marketSnapshot: { dataPlaneMaxAgeSeconds: 30, dataPlaneStaleWhileRevalidateSeconds: 120, dataPlaneKvReadCacheTtlSeconds: 30, serviceWorkerDurableSeconds: 900, loaderCache: 'no-store' },
  // Core model-input artifacts (data/history/screener/...) and reference artifacts: only the SW caches them.
  coreArtifact: { serviceWorkerSeconds: 3600 },
  referenceArtifact: { serviceWorkerSeconds: 86400, serviceWorkerOfflineMaxDays: 7 },
  // The SW serves an age-bounded offline copy up to TTL x this multiplier for data/news/core (sw.js cachedWithinMaxAge).
  serviceWorkerOfflineMultiplier: 4,
});

const sw = fs.readFileSync('sw.js', 'utf8');
const proxy = fs.readFileSync('cloudflare-worker-proxy.js', 'utf8');
const dataPlane = fs.readFileSync('worker/data-plane.js', 'utf8');
const loader = fs.readFileSync('src/data/market-snapshot-loader.js', 'utf8');
const transport = fs.readFileSync('src/data/providers/proxy-transport.js', 'utf8');
const config = JSON.parse(fs.readFileSync('public-config.json', 'utf8'));
const num = (text, re, label) => {
  const match = text.match(re);
  if (!match) fail(`${label}: declaration not found (${re})`);
  return Number(match[1]);
};
const mismatches = [];
const expect = (label, actual, expected) => { if (actual !== expected) mismatches.push(`${label} = ${actual}, table says ${expected}`); };

// Service worker.
expect('sw.js DATA_CACHE_TTL (market-snapshot.json)', num(sw, /const DATA_CACHE_TTL = (\d+);/, 'sw DATA_CACHE_TTL'), LIFETIMES.marketSnapshot.serviceWorkerDurableSeconds);
expect('sw.js NEWS_CACHE_TTL', num(sw, /const NEWS_CACHE_TTL = (\d+);/, 'sw NEWS_CACHE_TTL'), LIFETIMES.proxiedNews.serviceWorkerSeconds);
expect('sw.js CORE_DATA_CACHE_TTL', num(sw, /const CORE_DATA_CACHE_TTL = (\d+);/, 'sw CORE_DATA_CACHE_TTL'), LIFETIMES.coreArtifact.serviceWorkerSeconds);
expect('sw.js REFERENCE_CACHE_TTL', num(sw, /const REFERENCE_CACHE_TTL = (\d+);/, 'sw REFERENCE_CACHE_TTL'), LIFETIMES.referenceArtifact.serviceWorkerSeconds);
expect('sw.js STALE_MAX_AGE_MULTIPLIER', num(sw, /const STALE_MAX_AGE_MULTIPLIER = (\d+);/, 'sw STALE_MAX_AGE_MULTIPLIER'), LIFETIMES.serviceWorkerOfflineMultiplier);
expect('sw.js REFERENCE_MAX_AGE_MS (days)', num(sw, /const REFERENCE_MAX_AGE_MS = (\d+) \* 24 \* 3600 \* 1000;/, 'sw REFERENCE_MAX_AGE_MS'), LIFETIMES.referenceArtifact.serviceWorkerOfflineMaxDays);

// Proxy Worker: one `_cacheTtl` drives both the edge cache and the browser max-age.
const proxyTtl = proxy.match(/const _cacheTtl = _isNews \? (\d+) : (\d+);/);
if (!proxyTtl) fail('proxy `_cacheTtl` news/quote declaration not found');
expect('cloudflare-worker-proxy.js news _cacheTtl', Number(proxyTtl[1]), LIFETIMES.proxiedNews.proxyEdgeSeconds);
expect('cloudflare-worker-proxy.js quote _cacheTtl', Number(proxyTtl[2]), LIFETIMES.proxiedQuote.proxyEdgeSeconds);
if (!/'Cache-Control': response\.ok && !hollow \? `public, max-age=\$\{_cacheTtl\}` : 'no-store'/.test(proxy)) fail('proxy browser max-age no longer uses `_cacheTtl` (edge and browser lifetimes would drift apart)');
if (LIFETIMES.proxiedQuote.proxyEdgeSeconds !== LIFETIMES.proxiedQuote.proxyBrowserMaxAgeSeconds || LIFETIMES.proxiedNews.proxyEdgeSeconds !== LIFETIMES.proxiedNews.proxyBrowserMaxAgeSeconds) fail('table: proxy edge and browser lifetimes must be equal (one variable feeds both)');

// Data-plane Worker.
const dpHeader = dataPlane.match(/'Cache-Control': status === 200 \? 'public, max-age=(\d+), stale-while-revalidate=(\d+)' : 'no-store'/);
if (!dpHeader) fail('data-plane /quotes Cache-Control declaration not found');
expect('worker/data-plane.js /quotes max-age', Number(dpHeader[1]), LIFETIMES.marketSnapshot.dataPlaneMaxAgeSeconds);
expect('worker/data-plane.js /quotes stale-while-revalidate', Number(dpHeader[2]), LIFETIMES.marketSnapshot.dataPlaneStaleWhileRevalidateSeconds);
expect('worker/data-plane.js PUBLIC_READ_CACHE_TTL_SECONDS', num(dataPlane, /const PUBLIC_READ_CACHE_TTL_SECONDS = (\d+);/, 'data-plane KV read cacheTtl'), LIFETIMES.marketSnapshot.dataPlaneKvReadCacheTtlSeconds);

// Browser loader and proxy transport.
expect('src/data/providers/proxy-transport.js last-good age (s)', num(transport, /age >= 0 && age <= (\d+) &&/, 'proxy transport last-good age') / 1000, LIFETIMES.proxiedQuote.clientLastGoodSeconds);

// Cross-layer rules. News: the SW and the proxy must agree; the data-plane's browser lifetime must not outlast its KV read age by
// more than its own stale window; and the SW must not store a proxied answer or the fast-plane origin at all.
if (LIFETIMES.proxiedNews.serviceWorkerSeconds !== LIFETIMES.proxiedNews.proxyEdgeSeconds) fail('table: news lifetime differs between the service worker and the proxy');
if (LIFETIMES.marketSnapshot.dataPlaneMaxAgeSeconds !== LIFETIMES.marketSnapshot.dataPlaneKvReadCacheTtlSeconds) fail('table: data-plane /quotes max-age differs from its KV read cacheTtl');
const arrayLiteral = (name) => {
  const start = sw.indexOf(`const ${name} = [`);
  if (start < 0) fail(`sw.js ${name} not found`);
  const end = sw.indexOf('\n];', start);
  return new Function(`return ${sw.slice(start + `const ${name} = `.length, end + 2)}`)();
};
const swTables = ['DATA_URL_PATTERNS', 'CORE_DATA_URL_PATTERNS', 'REFERENCE_URL_PATTERNS', 'NEWS_URL_PATTERNS'].map(arrayLiteral).flat();
const sensitiveSource = sw.match(/const SENSITIVE_QUERY_RE = (\/.+\/[a-z]*);/)?.[1];
if (!sensitiveSource) fail('sw.js SENSITIVE_QUERY_RE not found');
const sensitive = new Function(`return ${sensitiveSource}`)();
const swStores = (url) => swTables.some((re) => re.test(url)) && !sensitive.test(url);
const proxyBase = String(config?.marketData?.workerUrl || '').replace(/\/$/, '');
if (!proxyBase) fail('public-config.json marketData.workerUrl not found');
const fastBase = String(config?.marketData?.fastQuotes?.baseUrl || '').replace(/\/$/, '');
if (!fastBase) fail('public-config.json marketData.fastQuotes.baseUrl not found');
for (const target of ['https://query1.finance.yahoo.com/v8/finance/chart/SPY?interval=5m', 'https://www.cnbc.com/id/100003114/device/rss/rss.html', 'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin']) {
  const proxied = `${proxyBase}/?url=${encodeURIComponent(target)}`;
  if (swStores(proxied)) fail(`the service worker would store a proxied answer (${proxied}) on its own TTL next to the proxy's`);
}
const fastQuotes = `${fastBase}${config.marketData.fastQuotes.quotesPath || '/quotes'}`;
if (swStores(fastQuotes)) fail(`the service worker would store the fast plane (${fastQuotes}) on its own TTL next to the data-plane's`);
if (!swStores('https://ysnle.github.io/aio-screener/public-data/market-snapshot.json')) fail('the durable market snapshot left the service worker data table (its offline copy has no declared lifetime)');
if (mismatches.length) fail(`a layer's cache lifetime differs from the declared table (change the table and every layer of that class together):\n  - ${mismatches.join('\n  - ')}`);
console.log(`[cache-lifetimes] OK: ${Object.keys(LIFETIMES).length - 1} resource classes agree across sw.js, the proxy Worker, the data-plane Worker and the proxy transport`);
}, 'code'],
]);
