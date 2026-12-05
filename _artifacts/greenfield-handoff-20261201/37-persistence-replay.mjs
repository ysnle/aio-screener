import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { artifactCacheSnapshot, clearArtifactCache, keyedSlot, loadJsonArtifact, loadKeyed, stableFetcher } from '../src/data/artifact-cache.js';
import { createResearchSnapshots, RESEARCH_SNAPSHOT_KEY } from '../src/data/research-snapshots.js';
import { createDeclarationsStore } from '../src/data/portfolio-declarations-store.js';
import { cachedSubjectReading, rememberSubjectReading, takeAutoReading } from '../src/storage/subject-readings.js';
import { deriveVaultKey, encryptVaultBytes, decryptVaultBytes, packVaultEnvelope, parseVaultEnvelope } from '../src/storage/vault-crypto.js';
import { migrateVault, restorePortfolioVault } from '../src/storage/financial-security.js';
import { createHttpClient, readBodyText } from '../src/platform/http.js';

const cases = [];
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const hash = (text) => createHash('sha256').update(text).digest('hex');
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
const reply = (value) => new Response(JSON.stringify(value));
const failure = async (fn) => { try { await fn(); return null; } catch (error) { return `${error.name}: ${error.message}`; } };
async function check(id, unit, input, expected, run) {
  try { const actual = await run(); cases.push({ id, unit, input, expected, actual, match: isDeepStrictEqual(actual, expected) }); }
  catch (error) { cases.push({ id, unit, input, expected, error: String(error), match: false }); }
}
function storage(initial = {}, changes = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
    ...changes,
  };
}

await check('CACHE-01', 'data/artifact-cache:loadJsonArtifact', 'two callers; original aborts; second still needs transport', { calls: 1, first: 'AbortError', second: 1, wireAborted: false }, async () => {
  const wire = deferred(); let calls = 0, wireSignal;
  const fetcher = (_, { signal }) => { calls++; wireSignal = signal; return wire.promise; };
  const firstAbort = new AbortController();
  const first = loadJsonArtifact(fetcher, '/facts', { signal: firstAbort.signal }).catch((error) => error.name);
  const second = loadJsonArtifact(fetcher, '/facts');
  await Promise.resolve(); firstAbort.abort(); wire.resolve(reply({ revision: 1 }));
  return { calls, first: await first, second: (await second).revision, wireAborted: wireSignal.aborted };
});
await check('CACHE-02', 'data/artifact-cache:clearArtifactCache/loadJsonArtifact', 'unsettled response from before cache clear; let old consumer finish; force new one', { calls: 2, before: 1, after: 2, current: 2 }, async () => {
  const beforeWire = deferred(); let calls = 0;
  const fetcher = () => ++calls === 1 ? beforeWire.promise : Promise.resolve(reply({ revision: 2 }));
  const original = loadJsonArtifact(fetcher, '/facts');
  await Promise.resolve();
  clearArtifactCache(fetcher, { abortInFlight: false });
  const after = loadJsonArtifact(fetcher, '/facts', { force: true });
  beforeWire.resolve(reply({ revision: 1 }));
  return { calls, before: (await original).revision, after: (await after).revision, current: (await loadJsonArtifact(fetcher, '/facts')).revision };
});
await check('CACHE-03', 'data/artifact-cache:clearArtifactCache/loadJsonArtifact', 'already-started transport receives cache generation abort but completes late; later release succeeds', ['AbortError', 2, 2, 2], async () => {
  const oldWire = deferred(); let calls = 0;
  const fetcher = () => ++calls === 1 ? oldWire.promise : Promise.resolve(reply({ revision: 2 }));
  const original = loadJsonArtifact(fetcher, '/facts').catch((error) => error.name);
  await Promise.resolve(); clearArtifactCache(fetcher);
  const second = await loadJsonArtifact(fetcher, '/facts');
  oldWire.resolve(reply({ revision: 1 }));
  return [await original, second.revision, (await loadJsonArtifact(fetcher, '/facts')).revision, calls];
});
await check('CACHE-04', 'data/artifact-cache:loadJsonArtifact', 'declared response length exceeds cap; rejected before consuming stream', [true, 0], async () => {
  let reads = 0;
  const fetcher = async () => ({ ok: true, headers: new Headers({ 'content-length': '80' }), body: { getReader() { return { async read() { reads++; return { done: true }; } }; } } });
  const rejected = await failure(() => loadJsonArtifact(fetcher, '/facts', { maxBytes: 16 }));
  return [/byte budget exceeded/.test(rejected), reads];
});
await check('CACHE-05', 'data/artifact-cache:loadJsonArtifact', 'stream with no declared length exceeds 16 bytes in its first 20-byte chunk', [true, 1], async () => {
  let reads = 0;
  const fetcher = async () => ({ ok: true, headers: new Headers(), body: { getReader() { return { async read() { reads++; return reads <= 5 ? { done: false, value: new TextEncoder().encode('a'.repeat(20)) } : { done: true }; }, async cancel() {} }; } } });
  const rejected = await failure(() => loadJsonArtifact(fetcher, '/facts', { maxBytes: 16 }));
  return [/byte budget exceeded/.test(rejected), reads];
});
await check('CACHE-06', 'data/artifact-cache:loadJsonArtifact', 'warm loose read must not satisfy another read that declares a different digest', [1, true, 2, 1], async () => {
  let calls = 0;
  const fetcher = async () => { calls++; return reply({ revision: 1 }); };
  const loose = await loadJsonArtifact(fetcher, '/facts');
  const strict = await failure(() => loadJsonArtifact(fetcher, '/facts', { integrity: hash('{"revision":2}') }));
  return [loose.revision, /integrity mismatch/.test(strict), calls, artifactCacheSnapshot(fetcher).resolved];
});
await check('CACHE-07', 'data/artifact-cache:stableFetcher', 'same root and method, two roots, then replace original method', [true, false, false], async () => {
  const fetch = async () => reply({ ok: true }); const a = { fetch }, b = { fetch };
  const aFirst = stableFetcher(a), aSecond = stableFetcher(a), bFirst = stableFetcher(b);
  a.fetch = async () => reply({ ok: false });
  return [aFirst === aSecond, aFirst === bFirst, aFirst === stableFetcher(a)];
});
await check('CACHE-08', 'data/artifact-cache:loadKeyed', 'one rejected flight, back-off fallback, forced retry', [true, null, null, 4, 2], async () => {
  let reads = 0; const slot = keyedSlot({}, 'source'); const wire = deferred();
  const read = () => ++reads === 1 ? wire.promise : Promise.resolve(4);
  const options = { read, accept: (v) => v };
  const a = loadKeyed(slot, options); const b = loadKeyed(slot, options); wire.reject(new Error('provider failed'));
  const failValue = await a; const backoff = await loadKeyed(slot, options);
  return [a === b, failValue, backoff, await loadKeyed(slot, { ...options, force: true }), reads];
});

function stalledJson() { return new Response(new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode('{"revision":1}')); } })); }
await check('HTTP-01', 'platform/http:createHttpClient', 'complete-looking prefix but transfer never closes, limit 35 ms of silence', 'HTTP_TIMEOUT', async () => (await createHttpClient({ fetchImpl: async () => stalledJson(), bodyStallMs: 35 }).requestJson('/facts')).error);
await check('HTTP-02', 'platform/http:readBodyText', 'direct helper with complete-looking prefix but no end-of-stream', true, async () => (await failure(() => readBodyText(stalledJson(), { stallMs: 35 }))) !== null);
await check('HTTP-03', 'data/artifact-cache:loadJsonArtifact', 'stalled artifact must not populate the resolved cache even if the prefix was JSON', [true, 0], async () => {
  const fetcher = async () => stalledJson();
  const err = await failure(() => loadJsonArtifact(fetcher, '/facts', { stallMs: 35 }));
  return [/stalled/.test(err), artifactCacheSnapshot(fetcher).resolved];
});

const stock = (symbol, fields = {}) => ({ kind: 'stock', symbol, quote: { value: 100, currency: 'USD', observedAt: '2026-11-30', source: 'sample' }, ...fields });
await check('SNAP-01', 'data/research-snapshots:createResearchSnapshots.capture', 'same storage across two tabs; both digest operations started before either write', ['AAA', 'BBB'], async () => {
  const disk = storage(); const aHash = deferred(); const bHash = deferred();
  const a = createResearchSnapshots({ storage: disk, digest: async (text) => { await aHash.promise; return hash(text); } });
  const b = createResearchSnapshots({ storage: disk, digest: async (text) => { await bHash.promise; return hash(text); } });
  const saveA = a.capture(stock('AAA')); const saveB = b.capture(stock('BBB'));
  aHash.resolve(); await saveA;
  bHash.resolve(); await saveB;
  return createResearchSnapshots({ storage: disk }).list().map((row) => row.content.symbol).sort();
});
await check('SNAP-02', 'data/research-snapshots:createResearchSnapshots.capture', 'in-flight capture in tab A, tab B removes previously saved evidence before A commits', ['BBB'], async () => {
  const disk = storage(); const seed = createResearchSnapshots({ storage: disk }); const original = await seed.capture(stock('AAA'));
  const pending = deferred(); const a = createResearchSnapshots({ storage: disk, digest: async (text) => { await pending.promise; return hash(text); } });
  const save = a.capture(stock('BBB')); seed.remove(original.id); pending.resolve(); await save;
  return seed.list().map((row) => row.content.symbol).sort();
});
await check('SNAP-03', 'data/research-snapshots:createResearchSnapshots', 'temporarily refused localStorage write, other tab saves, first tab can write again', ['AAA', 'BBB', 'CCC'], async () => {
  const disk = storage(); let canWrite = false;
  const adapter = { getItem: disk.getItem, setItem(key, value) { if (!canWrite) throw new Error('refused'); disk.setItem(key, value); } };
  const a = createResearchSnapshots({ storage: adapter }); const b = createResearchSnapshots({ storage: disk });
  await a.capture(stock('AAA')); await b.capture(stock('BBB')); canWrite = true; await a.capture(stock('CCC'));
  return b.list().map((row) => row.content.symbol).sort();
});
await check('SNAP-04', 'data/research-snapshots:createResearchSnapshots', 'a corrupt serialized collection must stay untouched after a capture attempt', ['unreadable', true, '{garbled'], async () => {
  const disk = storage({ [RESEARCH_SNAPSHOT_KEY]: '{garbled' }); const s = createResearchSnapshots({ storage: disk });
  const error = await failure(() => s.capture(stock('AAA')));
  return [s.status(), /기존 자료/.test(error), disk.getItem(RESEARCH_SNAPSHOT_KEY)];
});
await check('SNAP-05', 'data/research-snapshots:createResearchSnapshots', 'snapshot content changes relative to its retained canonical ID', true, async () => {
  const disk = storage(); const s = createResearchSnapshots({ storage: disk }); await s.capture(stock('AAA'));
  const raw = JSON.parse(disk.getItem(RESEARCH_SNAPSHOT_KEY)); raw.records[0].content.quote.value = 200;
  disk.setItem(RESEARCH_SNAPSHOT_KEY, JSON.stringify(raw));
  const reopened = createResearchSnapshots({ storage: disk }); return reopened.list().length === 0 || reopened.status() === 'unreadable';
});
await check('DECL-01', 'data/portfolio-declarations-store:createDeclarationsStore.write', 'runtime applies, adapter rejects disk write', [false, true, 'storage-write-failed', 12], async () => {
  const mem = {}; const s = createDeclarationsStore({ getRuntimeCache: () => mem, getAdapter: () => ({ set: () => false, get: () => null }), optedOut: () => false });
  const result = await s.write('ledger', { amount: 12 });
  return [result.ok, result.memoryApplied, result.reason, s.read('ledger').amount];
});
await check('DECL-02', 'data/portfolio-declarations-store:createDeclarationsStore.write', 'plaintext adapter acknowledges but its readback is empty', [false, true], async () => {
  const mem = {}; const s = createDeclarationsStore({ getRuntimeCache: () => mem, getAdapter: () => ({ set: () => true, get: () => null }) });
  const result = await s.write('ledger', { amount: 12 }); return [result.ok, result.memoryApplied];
});
await check('DECL-03', 'data/portfolio-declarations-store:createDeclarationsStore.read', 'mode opted out, payload still sealed; should not parse it', null, async () => createDeclarationsStore({ optedOut: () => true, getLocalStorage: () => storage({ ledger: 'aio_enc::opaque' }), getRuntimeCache: () => ({ ledger: '{"amount":12}' }) }).read('ledger'));
await check('NOTE-01', 'storage/subject-readings:rememberSubjectReading/cachedSubjectReading', 'portfolio only in memory, stock persisted, daily limit resets', [null, 'stock report', 'private report', [true, false, true]], async () => {
  const disk = storage(); const r = { localStorage: disk };
  const priv = { key: 'audit/portfolio/test', kind: 'portfolio' }; const pub = { key: 'audit/stock/test', kind: 'stock' };
  rememberSubjectReading(r, priv, 'private report'); const initial = disk.getItem('aio_subject_readings_v1');
  rememberSubjectReading(r, pub, 'stock report');
  return [initial, JSON.parse(disk.getItem('aio_subject_readings_v1'))[pub.key], cachedSubjectReading(r, priv), [takeAutoReading(r, '2026-12-01', 1), takeAutoReading(r, '2026-12-01', 1), takeAutoReading(r, '2026-12-02', 1)]];
});

const pin = 'audit-fixture-pin'; const salt = Uint8Array.from({ length: 16 }, (_, i) => i + 1);
const magic = Uint8Array.of(65, 73, 79, 2);
const key = await deriveVaultKey(pin, salt, 310000);
await check('VAULT-01', 'storage/vault-crypto', 'small v2 envelope round trip using PBKDF2 and AES-GCM', [true, '260주 · 한글 근거'], async () => {
  const raw = '260주 · 한글 근거'; const sealed = await encryptVaultBytes(key, raw);
  const packed = packVaultEnvelope(magic, sealed.iv, salt, sealed.ciphertext);
  const read = parseVaultEnvelope(packed, magic);
  return [read.isV2, await decryptVaultBytes(key, read.iv, read.ciphertext)];
});
await check('VAULT-02', 'storage/vault-crypto:packVaultEnvelope', 'a 180,000-byte synthetic local record fits Web Storage but must also round trip as an envelope', 180000, async () => {
  const raw = 'a'.repeat(180000); const sealed = await encryptVaultBytes(key, raw);
  const read = parseVaultEnvelope(packVaultEnvelope(magic, sealed.iv, salt, sealed.ciphertext), magic);
  return (await decryptVaultBytes(key, read.iv, read.ciphertext)).length;
});
await check('VAULT-03', 'storage/vault-crypto:parseVaultEnvelope', 'actual v1 binary layout with legacy 100,000-iteration key', [false, 'legacy sample'], async () => {
  const legacy = await deriveVaultKey(pin, salt, 100000);
  const sealed = await encryptVaultBytes(legacy, 'legacy sample');
  const oldStored = 'aio_enc::' + Buffer.concat([sealed.iv, salt, new Uint8Array(sealed.ciphertext)]).toString('base64');
  const opened = parseVaultEnvelope(oldStored, magic);
  return [opened.isV2, await decryptVaultBytes(legacy, opened.iv, opened.ciphertext)];
});
await check('VAULT-04', 'storage/financial-security:migrateVault', 'second section fails durably; successfully applied first section is restored', [true, 'old-one', 'old-two', 1], async () => {
  const disk = storage({ a: 'old-one', b: 'old-two' });
  const guarded = { ...disk, setItem(key, value) { if (key === 'b' && value.startsWith('aio_enc::')) throw new Error('refused'); disk.setItem(key, value); } };
  const vault = { _generation: 0, _keyRuntime: {}, isUnlocked: () => true, lock() { this._generation++; }, async encrypt(s) { return 'aio_enc::' + s; }, async decrypt(s) { return s.slice(9); } };
  const result = await failure(() => migrateVault(vault, { storage: guarded, sensitiveKeys: ['a', 'b'] }));
  return [/refused/.test(result), disk.getItem('a'), disk.getItem('b'), vault._generation];
});
await check('VAULT-05', 'storage/financial-security:restorePortfolioVault', 'lock/generation change while first personal section is being decrypted', [true, []], async () => {
  const decode = deferred();
  const vault = { _generation: 0, _keyRuntime: {}, isUnlocked: () => true };
  const pending = failure(() => restorePortfolioVault(vault, { storage: storage({ aio_portfolio_data: 'aio_enc::fixture' }), readDecrypted: () => decode.promise }));
  vault._generation++;
  decode.resolve('[]');
  return [/operation-cancelled/.test(await pending), Object.keys(vault._keyRuntime)];
});

const totals = { cases: cases.length, match: cases.filter((row) => row.match).length, differing: cases.filter((row) => !row.match).length };
const payload = { source: 'e4a17715db36dc9db2528dcdc3b3509af013ee09', runtime: `Node ${process.versions.node}`, totals, cases };
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(payload, null, 2) + '\n');
console.log(JSON.stringify({ totals, differing: cases.filter((row) => !row.match) }, null, 2));
