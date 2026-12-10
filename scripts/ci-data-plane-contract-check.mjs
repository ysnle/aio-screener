import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { watchdogGates } from './lib/qa-live-data.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const fail = (message) => { throw new Error(`[data-plane-contract] ${message}`); };

const worker = read('worker/data-plane.js');
const wrangler = read('worker/wrangler.example.toml');
const workerReadme = read('worker/README.md');
const workflow = read('.github/workflows/deploy-data-plane.yml');
const rollbackResolver = await import('./resolve-worker-rollback-version.mjs');
const workerImpact = await import('./worker-deploy-impact.mjs');
const watchdog = read('.github/workflows/data-watchdog.yml');
const qaPipeline = JSON.parse(read('architecture/qa-pipeline.json'));
const watchdogScripts = watchdogGates(qaPipeline).map((gate) => gate.script);

for (const token of ['scheduled', 'publishQuotes', 'AIO_QUOTES_KV', "'quotes:current'", "'quotes:heartbeat'", 'validateMarketSnapshot', 'tier0Coverage']) {
  if (!worker.includes(token)) fail(`Worker missing ${token}`);
}
for (const token of ['*/5 * * * *', 'AIO_QUOTES_KV_ID']) if (!wrangler.includes(token)) fail(`wrangler example missing ${token}`);
for (const token of ['workflow_run', 'workflow_dispatch', 'ci_run_id', 'aio-release-attestation', 'attested_change', 'worker-deploy-impact.mjs', 'getWorkerChangesBetween', 'shouldDeployWorker', 'CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID', 'AIO_QUOTES_KV_ID', 'wrangler']) if (!workflow.includes(token)) fail(`deploy workflow missing ${token}`);
for (const token of ['deployments list --json', 'rollback-baseline', 'wrangler rollback', 'Verify fast-plane rollback source identity']) if (!workflow.includes(token)) fail(`P1307/R652/QA-DATA-49 auto deploy/rollback missing ${token}`);
if (!/fetch-depth:\s*0/.test(workflow) || !/convergence-health\.json/.test(workflow) || !/sourceSha/.test(workflow)
  || !/branches\/main/.test(workflow) || !/latestMainSha/.test(workflow)
  || !/Recheck main head immediately before Worker mutation/.test(workflow) || !/steps\.latest-main\.outputs\.safe/.test(workflow)) fail('P1308/R653/QA-DATA-50 must compare latest main and live Worker SHA with full attested history');
const rollbackFixtureVersion = 'a1a1a1a1-1111-4111-8111-a1a1a1a1a1a1';
// Wrangler returns deployments oldest-first; the newest (by created_on) is the active one.
if (rollbackResolver.resolveActiveWorkerVersionId({ deployments: [{ created_on: '2026-07-27T00:00:00Z', versions: [{ percentage: 100, version_id: '11111111-1111-4111-8111-111111111111' }] }, { created_on: '2026-09-20T00:00:00Z', versions: [{ percentage: 100, version_id: rollbackFixtureVersion }] }] }) !== rollbackFixtureVersion) throw new Error('rollback resolver must pick the newest deployment, not the first listed (P1335)');
if (rollbackResolver.resolveActiveWorkerVersionId({ deployments: [{ created_on: '2026-09-20T00:00:00Z', versions: [{ percentage: 100, version_id: rollbackFixtureVersion }] }] }) !== rollbackFixtureVersion) { // Even a single rollback target must carry a valid date.
  fail('P1307/R652/QA-DATA-49 single active rollback target was not resolved');
}
let splitRollbackRefused = false;
try {
  rollbackResolver.resolveActiveWorkerVersionId({ deployments: [{ created_on: '2026-09-20T00:00:00Z', versions: [{ percentage: 50, version_id: rollbackFixtureVersion }, { percentage: 50, version_id: 'b2b2b2b2-2222-4222-8222-b2b2b2b2b2b2' }] }] });
} catch { splitRollbackRefused = true; }
if (!splitRollbackRefused) fail('P1307/R652/QA-DATA-49 split active traffic must refuse automatic rollback selection');
const deploymentInputs = workerImpact.getWorkerDeploymentInputs();
const marketSnapshotDependency = workerImpact.classifyWorkerDeployChanges(['src/data/contracts/market-snapshot.js']);
const sourceKindDependency = workerImpact.classifyWorkerDeployChanges(['src/data/contracts/source-kind.js']);
const canceledRunRecovery = workerImpact.shouldDeployWorker({ plane: 'dataPlane', attestedChanged: false, liveSha: 'c'.repeat(40), testedSha: 'd'.repeat(40), latestMainSha: 'd'.repeat(40), cumulativeChanges: { dataPlane: true, aiProxy: false }, isAncestor: () => true });
const outdatedCiRunRejected = !workerImpact.shouldDeployWorker({ plane: 'dataPlane', attestedChanged: true, liveSha: 'e'.repeat(40), testedSha: 'd'.repeat(40), latestMainSha: 'f'.repeat(40) });
const newerLiveRejected = !workerImpact.shouldDeployWorker({ plane: 'dataPlane', attestedChanged: true, liveSha: 'f'.repeat(40), testedSha: 'e'.repeat(40), latestMainSha: 'e'.repeat(40), isAncestor: (ancestor, descendant) => ancestor === 'e'.repeat(40) && descendant === 'f'.repeat(40) });
const staleCiRunRejected = !workerImpact.shouldDeployWorker({ plane: 'dataPlane', attestedChanged: true, liveSha: 'd'.repeat(40), testedSha: 'e'.repeat(40), latestMainSha: 'f'.repeat(40) });
if (!['worker/data-plane.js', 'src/data/contracts/market-snapshot.js', 'src/data/contracts/source-kind.js'].every((file) => deploymentInputs.dataPlane.includes(file))
  || !marketSnapshotDependency.dataPlane || !sourceKindDependency.dataPlane) fail('P1308/R653/QA-DATA-50 misses a transitive data-plane bundle source');
if (!canceledRunRecovery) fail('P1308/R653/QA-DATA-50 does not recover a canceled or replaced Worker run from cumulative live-SHA changes');
if (!outdatedCiRunRejected || !newerLiveRejected || !staleCiRunRejected) fail('P1308/R653/QA-DATA-50 permits stale CI to overwrite a newer main or live Worker SHA');
for (const source of [worker, wrangler, workflow]) {
  if (/AIO_QUOTES_BUCKET|AIO_QUOTES_R2_BUCKET|r2_buckets/i.test(source)) fail('R2 must remain disabled for the KV-only fast plane');
}
for (const token of ['checkedAt', 'publishedAt', 'writtenAt']) {
  if (!workerReadme.includes(token)) fail(`worker README omits write-budget/evidence semantics: ${token}`);
}
if (!/qa-runner\.mjs watchdog --no-cache/.test(watchdog) || !watchdogScripts.includes('scripts/ci-market-snapshot-contract-check.mjs')) fail('watchdog missing canonical market-snapshot gate');
for (const token of ['market-snapshot.json', 'market-snapshot-status.json']) if (!read('scripts/ci-market-snapshot-contract-check.mjs').includes(token)) fail(`market-snapshot gate missing ${token}`);
if (/git\s+push/.test(worker)) fail('Worker must not mutate repository state');
if (!/retainedRevision|last-known-good|lastKnownGood/i.test(worker)) fail('Worker does not expose LKG retention');

const { default: dataPlane, publishQuotes, FAST_PLANE_WRITE_POLICY } = await import('../worker/data-plane.js');
const kvValues = new Map([
  ['quotes:current', JSON.stringify({ revision: 'fixture:kv-only', coverage: { tier0Required: 16, tier0Observed: 16 } })],
  ['quotes:heartbeat', JSON.stringify({ status: 'published', revision: 'fixture:kv-only' })]
]);
const kv = {
  async get(key, type) {
    const value = kvValues.get(key) ?? null;
    return value && (type?.type ?? type) === 'json' ? JSON.parse(value) : value;
  },
  async put(key, value) { kvValues.set(key, String(value)); }
};
const smokeEnv = new Proxy({ AIO_QUOTES_KV: kv, AIO_SOURCE_SHA: '1'.repeat(40) }, {
  get(target, property, receiver) {
    if (property === 'AIO_QUOTES_BUCKET' || property === 'AIO_QUOTES_R2_BUCKET') fail('KV smoke touched an R2 binding');
    return Reflect.get(target, property, receiver);
  }
});
const smokeResponse = await dataPlane.fetch(new Request('https://fast.example/health', { headers: { Origin: 'https://ysnle.github.io' } }), smokeEnv);
const smokeBody = await smokeResponse.json();
if (smokeResponse.status !== 200 || smokeBody.ok !== true || smokeBody.revision !== 'fixture:kv-only' || smokeBody.sourceSha !== '1'.repeat(40)) fail('KV-only /health smoke/exact-source identity failed');
// /health states whether the refresh dispatcher is configured and never echoes the token.
if (smokeBody.schedulerDispatch?.configured !== false) fail('P1578 /health must report schedulerDispatch.configured=false without a token');
{
  // Public reads use the KV colo read cache (30 s); a wrong cron token is rejected by the digest compare.
  const readOptions = [];
  const cachedKv = { async get(key, type) { readOptions.push(type); return kv.get(key, type); }, put: kv.put };
  await (await dataPlane.fetch(new Request('https://fast.example/quotes'), { AIO_QUOTES_KV: cachedKv })).arrayBuffer();
  if (!readOptions.length || !readOptions.every(option => option?.type === 'json' && option?.cacheTtl === 30)) fail('public /quotes read must use kv.get(key, { type: json, cacheTtl: 30 })');
  const wrongCron = await dataPlane.fetch(new Request('https://fast.example/admin/run', { method: 'POST', headers: { 'X-AIO-Cron-Token': 'cron-fixturX' } }), { AIO_QUOTES_KV: kv, AIO_CRON_SECRET: 'cron-fixture' });
  if (wrongCron.status !== 401) fail('wrong cron token must be rejected');
}
{
  const tokenBody = await (await dataPlane.fetch(new Request('https://fast.example/health'), { AIO_QUOTES_KV: kv, GITHUB_DISPATCH_TOKEN: 'github_pat_fixture_secret' })).json();
  if (tokenBody.schedulerDispatch?.configured !== true || JSON.stringify(tokenBody).includes('github_pat_fixture_secret')) fail('P1578 /health must report a configured dispatcher without exposing the token');
}

// The read routes ran for ANY method, so `POST /quotes` skipped the CDN cache and hit the
// KV namespace on every request — an unauthenticated, unmetered read amplifier. Keep the read
// surface GET/HEAD-only, and keep the token-gated write route working through the reorder.
const postQuotes = await dataPlane.fetch(new Request('https://fast.example/quotes', { method: 'POST' }), smokeEnv);
if (postQuotes.status !== 405) fail(`/quotes accepted a write verb: ${postQuotes.status}`);
const postHealth = await dataPlane.fetch(new Request('https://fast.example/health', { method: 'POST' }), smokeEnv);
if (postHealth.status !== 405) fail(`/health accepted a write verb: ${postHealth.status}`);
const readQuotes = await dataPlane.fetch(new Request('https://fast.example/quotes', { headers: { Origin: 'https://ysnle.github.io' } }), smokeEnv);
if (readQuotes.status !== 200) fail(`GET /quotes regressed: ${readQuotes.status}`);
const adminWithoutToken = await dataPlane.fetch(new Request('https://fast.example/admin/run', { method: 'POST' }), smokeEnv);
if (adminWithoutToken.status !== 401) fail(`/admin/run without the cron token was not refused: ${adminWithoutToken.status}`);

if (FAST_PLANE_WRITE_POLICY.kvFreeTierDailyLimit !== 1000
  || FAST_PLANE_WRITE_POLICY.warningDailyTarget > FAST_PLANE_WRITE_POLICY.kvFreeTierDailyLimit / 2
  || FAST_PLANE_WRITE_POLICY.maxSuccessfulKvWritesPerDay >= FAST_PLANE_WRITE_POLICY.warningDailyTarget
  || FAST_PLANE_WRITE_POLICY.maxSuccessfulKvWritesPerDayWorstCase >= FAST_PLANE_WRITE_POLICY.kvFreeTierDailyLimit
  || FAST_PLANE_WRITE_POLICY.heartbeatIntervalMs < 15 * 60 * 1000) fail('fast-plane write policy does not leave normal/worst-case KV free-tier safety margins');
// The README write bound is read from the policy, not pinned as a literal — the pinned '432'/'624' outlived
// the receipt count's move from 48 to 54 and kept the stale prose passing.
for (const token of [`${FAST_PLANE_WRITE_POLICY.maxSuccessfulKvWritesPerDay} successful KV writes/day`, `${FAST_PLANE_WRITE_POLICY.dispatchReceiptsPerDay} scheduler receipts`, `${FAST_PLANE_WRITE_POLICY.maxSuccessfulKvWritesPerDayWorstCase}/day`]) {
  if (!workerReadme.includes(token)) fail(`v60.46 worker README write bound does not match FAST_PLANE_WRITE_POLICY: missing "${token}"`);
}
if (!/revision-change-or-15m-liveness/.test(worker) || !/snapshotChanged/.test(worker) || !/kvWritePolicy/.test(worker)) fail('fast-plane worker lacks revision no-op and bounded heartbeat policy');

const originalFetch = globalThis.fetch;
const baseNow = Date.parse('2026-09-14T12:00:00Z');
let fixtureNow = Date.now();
let fixtureValue = 100;
globalThis.fetch = async () => ({
  ok: true,
  async json() {
    return { chart: { result: [{ meta: { regularMarketPrice: fixtureValue, regularMarketTime: Math.floor((fixtureNow - 60 * 60 * 1000) / 1000), marketState: 'CLOSED', chartPreviousClose: fixtureValue - 1, fullExchangeName: 'fixture' }, indicators: { quote: [{ close: [fixtureValue - 1, fixtureValue] }] } }] } };
  }
});
const writes = [];
const values = new Map();
const policyKv = {
  async get(key, type) {
    const value = values.get(key) ?? null;
    return value && (type?.type ?? type) === 'json' ? JSON.parse(value) : value;
  },
  async put(key, value) { writes.push(key); values.set(key, String(value)); }
};
try {
  // Exercise the authenticated write route under the same deterministic
  // quote transport as scheduled publication; CI must not depend on live Yahoo.
  const adminWithToken = await dataPlane.fetch(new Request('https://fast.example/admin/run', { method: 'POST', headers: { 'X-AIO-Cron-Token': 'cron-fixture' } }), new Proxy({ ...smokeEnv, AIO_CRON_SECRET: 'cron-fixture' }, { get: (t, p) => (p === 'AIO_QUOTES_BUCKET' || p === 'AIO_QUOTES_R2_BUCKET') ? fail('KV smoke touched an R2 binding') : Reflect.get(t, p) }));
  if (adminWithToken.status !== 200) fail(`/admin/run with a valid cron token regressed: ${adminWithToken.status}`);
  fixtureNow = baseNow;
  const policyEnv = { AIO_QUOTES_KV: policyKv };
  const first = await publishQuotes({ env: policyEnv, now: baseNow });
  if (!first.snapshotWritten || !first.heartbeatWritten || first.heartbeat.publishedAt !== first.snapshot.generatedAt || first.heartbeat.checkedAt !== first.snapshot.attemptedAt) fail(`first publish timestamp semantics regressed: ${JSON.stringify(first)}`);
  const stable = await publishQuotes({ env: policyEnv, now: baseNow + 5 * 60 * 1000 });
  const stableWrites = writes.length;
  if (stable.snapshotWritten || stable.heartbeatWritten || stable.heartbeat.publishedAt !== first.heartbeat.publishedAt || stable.heartbeat.checkedAt === first.heartbeat.checkedAt) fail(`stable snapshot must separate checkedAt from publishedAt/writtenAt: ${JSON.stringify(stable)}`);
  const liveness = await publishQuotes({ env: policyEnv, now: baseNow + 15 * 60 * 1000 });
  const livenessWrites = writes.length - stableWrites;
  if (liveness.snapshotWritten || !liveness.heartbeatWritten || liveness.heartbeat.publishedAt !== first.heartbeat.publishedAt || !liveness.heartbeatWrittenAt) fail(`liveness heartbeat must not masquerade as snapshot publication: ${JSON.stringify(liveness)}`);
  fixtureValue = 101;
  const changed = await publishQuotes({ env: policyEnv, now: baseNow + 20 * 60 * 1000 });
  if (!changed.snapshotWritten || changed.heartbeat.publishedAt !== changed.snapshot.generatedAt) fail(`changed snapshot publication semantics regressed: ${JSON.stringify(changed)}`);
  if (writes.filter((key) => key === 'quotes:current').length !== 2) fail(`unchanged snapshot rewrote quotes:current: ${JSON.stringify(writes)}`);
  if (stableWrites !== 2 || livenessWrites !== 1 || writes.length > FAST_PLANE_WRITE_POLICY.maxSuccessfulKvWritesPerDay) fail(`fast-plane write budget regression: ${JSON.stringify({ writes, stableWrites, livenessWrites, policy: FAST_PLANE_WRITE_POLICY })}`);
} finally {
  globalThis.fetch = originalFetch;
}

// The Worker cron dispatches refresh-data at :20/:50 only with a token, as trigger=scheduler,
// and the workflow skips the operator-only full 13F chain for that trigger.
{
  const { dispatchRefreshData, REFRESH_DISPATCH_POLICY } = await import('../worker/data-plane.js');
  const calls = [];
  const fetchImpl = async (url, init) => { calls.push({ url, init }); return init.method === 'POST' ? new Response(null, { status: 204 }) : Response.json({ workflow_runs: [] }); };
  const slot = Date.parse('2026-10-01T13:20:00Z');
  const none = await dispatchRefreshData({ env: {}, scheduledTime: slot, fetchImpl });
  const offSlot = await dispatchRefreshData({ env: { GITHUB_DISPATCH_TOKEN: 'fixture' }, scheduledTime: Date.parse('2026-10-01T13:25:00Z'), fetchImpl });
  const sent = await dispatchRefreshData({ env: { GITHUB_DISPATCH_TOKEN: 'fixture' }, scheduledTime: slot, fetchImpl });
  const body = calls[1] ? JSON.parse(calls[1].init.body) : null;
  if (none.dispatched || none.reason !== 'token-not-configured' || offSlot.dispatched || !sent.dispatched || calls.length !== 2
    || !/\/repos\/ysnle\/aio-screener\/actions\/workflows\/refresh-data\.yml\/dispatches$/.test(calls[1].url)
    || body?.ref !== 'main' || body?.inputs?.trigger !== REFRESH_DISPATCH_POLICY.trigger) fail(`P1377 refresh dispatch contract regressed: ${JSON.stringify({ none, offSlot, sent, calls: calls.length, body })}`);
  const refreshWorkflow = read('.github/workflows/refresh-data.yml');
  if (!/workflow_dispatch:\n\s+inputs:\n\s+trigger:/.test(refreshWorkflow) || !/inputs\.trigger != 'scheduler'/.test(refreshWorkflow)) fail('P1377 refresh-data must accept trigger=scheduler and keep the full 13F chain operator-only');
  if (!/dispatchRefreshData\(\{ env, scheduledTime: controller\?\.scheduledTime/.test(worker)) fail('P1377 scheduled() must dispatch refresh-data');
  // Cloudflare Workers throw TypeError on redirect:'error' (Node accepts it, so fixtures passed while every live
  // slot failed at status 0). Worker fetches use 'manual' and refuse 3xx themselves.
  if (!calls.every((call) => call.init?.redirect === 'manual')) fail(`P1718 dispatcher fetches must use redirect:'manual' (Workers reject 'error'): ${calls.map((call) => call.init?.redirect).join(',')}`);
  const workerSources = fs.readdirSync(path.join(root, 'worker')).filter((name) => /\.m?js$/.test(name) && !/\.test\.m?js$/.test(name));
  const offenders = workerSources.filter((name) => /redirect:\s*['"]error['"]/.test(read(`worker/${name}`)));
  if (offenders.length) fail(`P1718 Worker sources must not use redirect:'error' (TypeError on Workers): ${offenders.join(', ')}`);
}

// event-briefs dispatch at :05/:25/:45 only, body {ref}, no KV receipt, skipped after a success within 15 min.
{
  const { dispatchEventBriefs, FAST_PLANE_WRITE_POLICY: policy } = await import('../worker/data-plane.js');
  const puts = [];
  const env = { GITHUB_DISPATCH_TOKEN: 'fixture', AIO_QUOTES_KV: { get: async () => { throw new Error('event briefs must not read KV'); }, put: async (key) => puts.push(key) } };
  const calls = [];
  const fetchImpl = async (url, init) => { calls.push({ url, init }); return init.method === 'POST' ? new Response(null, { status: 204 }) : Response.json({ workflow_runs: [] }); };
  const offSlot = await dispatchEventBriefs({ env, scheduledTime: Date.parse('2026-10-01T13:20:00Z'), fetchImpl });
  const slot = await dispatchEventBriefs({ env, scheduledTime: Date.parse('2026-10-01T13:25:00Z'), fetchImpl });
  const recent = await dispatchEventBriefs({ env, scheduledTime: Date.parse('2026-10-01T13:45:00Z'), fetchImpl: async (url, init) => init.method === 'POST' ? new Response(null, { status: 204 })
    : Response.json({ workflow_runs: [{ id: 3, head_branch: 'main', status: 'completed', conclusion: 'success', updated_at: '2026-10-01T13:38:00Z' }] }) });
  const posts = calls.filter(call => call.init.method === 'POST');
  if (offSlot.dispatched || !slot.dispatched || recent.dispatched || recent.reason !== 'recent-success' || puts.length
      || posts.length !== 1 || !/\/actions\/workflows\/event-briefs\.yml\/dispatches$/.test(posts[0].url) || posts[0].init.body !== JSON.stringify({ ref: 'main', inputs: { trigger: 'scheduler' } })
      || policy.maxSuccessfulKvWritesPerDay >= policy.warningDailyTarget) fail(`v59.81 event-briefs dispatch contract regressed: ${JSON.stringify({ offSlot, slot, recent, puts })}`);
  if (!/dispatchEventBriefs\(\{ env, scheduledTime/.test(worker)) fail('v59.81 the scheduled handler does not dispatch event briefs');
}

// Screener dispatch: refresh-screener at 07:25Z/22:25Z (backup after the 06:53/21:53 crons) plus two hourly retry slots each, body {ref, inputs.trigger=scheduler}, own KV dedupe key.
{
  const { dispatchRefreshScreener, dispatchRefreshData, SCREENER_DISPATCH_POLICY } = await import('../worker/data-plane.js');
  const store = new Map();
  const env = { GITHUB_DISPATCH_TOKEN: 'fixture', AIO_QUOTES_KV: {
    get: async key => store.has(key) ? JSON.parse(store.get(key)) : null,
    put: async (key, value) => store.set(key, value)
  } };
  const calls = [];
  const fetchImpl = async (url, init) => { calls.push({ url, init }); return init.method === 'POST' ? new Response(null, { status: 204 }) : Response.json({ workflow_runs: [] }); };
  const offSlot = await dispatchRefreshScreener({ env, scheduledTime: Date.parse('2026-10-01T13:20:00Z'), fetchImpl });
  const krSlot = await dispatchRefreshScreener({ env, scheduledTime: Date.parse('2026-10-01T07:25:00Z'), fetchImpl });
  const krRepeat = await dispatchRefreshScreener({ env, scheduledTime: Date.parse('2026-10-01T07:25:00Z'), fetchImpl });
  const usSlot = await dispatchRefreshScreener({ env, scheduledTime: Date.parse('2026-10-01T22:25:00Z'), fetchImpl });
  const posts = calls.filter(call => call.init.method === 'POST');
  const bodies = posts.map(call => call.init.body);
  if (offSlot.dispatched || offSlot.reason !== 'not-a-dispatch-slot' || !krSlot.dispatched || krRepeat.reason !== 'duplicate-slot' || !usSlot.dispatched
      || posts.length !== 2 || !posts.every(call => /\/actions\/workflows\/refresh-screener\.yml\/dispatches$/.test(call.url))
      || !bodies.every(body => body === JSON.stringify({ ref: 'main', inputs: { trigger: 'scheduler' } }))
      || !store.has(SCREENER_DISPATCH_POLICY.kvKey) || store.has('scheduler:dispatch') || SCREENER_DISPATCH_POLICY.kvKey === 'scheduler:dispatch'
      || !calls.every(call => call.init?.redirect === 'manual')) fail(`screener dispatch contract regressed: ${JSON.stringify({ offSlot, krSlot, krRepeat, usSlot, bodies })}`);
  // The backup slot skips when the post-close cron run already succeeded (within 30 min) and fires when it did not.
  const runsAt = (updatedAt) => async (url, init) => init.method === 'POST' ? new Response(null, { status: 204 })
    : Response.json({ workflow_runs: [{ id: 9, head_branch: 'main', status: 'completed', conclusion: 'success', updated_at: updatedAt }] });
  store.clear();
  const cronRan = await dispatchRefreshScreener({ env, scheduledTime: Date.parse('2026-10-01T22:25:00Z'), fetchImpl: runsAt('2026-10-01T22:15:00Z') });
  store.clear();
  const cronMissed = await dispatchRefreshScreener({ env, scheduledTime: Date.parse('2026-10-01T22:25:00Z'), fetchImpl: runsAt('2026-10-01T18:40:00Z') });
  if (cronRan.dispatched || cronRan.reason !== 'recent-success' || !cronMissed.dispatched) fail(`screener backup dispatch must skip an on-time cron run and cover a missed one: ${JSON.stringify({ cronRan, cronMissed })}`);
  // A refused run is retried at the next two hourly slots; a run that succeeded at the cron or the backup is not repeated.
  const failedRun = async (url, init) => init.method === 'POST' ? new Response(null, { status: 204 })
    : Response.json({ workflow_runs: [{ id: 11, head_branch: 'main', status: 'completed', conclusion: 'failure', updated_at: '2026-10-01T07:40:00Z' }] });
  const retrySlots = [];
  for (const slot of ['08:25', '09:25', '23:25']) { store.clear(); retrySlots.push(await dispatchRefreshScreener({ env, scheduledTime: Date.parse(`2026-10-01T${slot}:00Z`), fetchImpl: failedRun })); }
  store.clear();
  const nextDayRetry = await dispatchRefreshScreener({ env, scheduledTime: Date.parse('2026-10-02T00:25:00Z'), fetchImpl: failedRun });
  const settled = [];
  for (const [slot, doneAt] of [['08:25', '2026-10-01T07:10:00Z'], ['09:25', '2026-10-01T07:10:00Z'], ['09:25', '2026-10-01T07:45:00Z'], ['23:25', '2026-10-01T22:10:00Z']]) { store.clear(); settled.push(await dispatchRefreshScreener({ env, scheduledTime: Date.parse(`2026-10-01T${slot}:00Z`), fetchImpl: runsAt(doneAt) })); }
  if (!retrySlots.every(row => row.dispatched) || !nextDayRetry.dispatched || !settled.every(row => !row.dispatched && row.reason === 'recent-success')) fail(`v60.14 screener retry slots must re-dispatch after a failed run and stay quiet after a successful one: ${JSON.stringify({ retrySlots, nextDayRetry, settled })}`);
  {
    const { dispatchWatchdog, WATCHDOG_DISPATCH_POLICY, FAST_PLANE_WRITE_POLICY: writes } = await import('../worker/data-plane.js');
    // Every five-minute slot of a day, each with an empty store and no earlier run — the receipts the two
    // receipt-keeping dispatchers write must equal the number the KV write budget is computed from.
    let receipts = 0;
    const kept = [...store];
    const accept = async (url, init) => init.method === 'POST' ? new Response(null, { status: 204 }) : Response.json({ workflow_runs: [] });
    for (let minute = 0; minute < 1440; minute += 5) {
      const scheduledTime = Date.parse('2026-10-01T00:00:00Z') + minute * 60000;
      for (const dispatch of [dispatchRefreshData, dispatchRefreshScreener]) { store.clear(); await dispatch({ env, scheduledTime, fetchImpl: accept }); receipts += store.size; }
    }
    store.clear();
    for (const [key, value] of kept) store.set(key, value);
    if (receipts !== writes.dispatchReceiptsPerDay) fail(`v60.14 dispatch slots per day (${receipts}) must equal the receipts in the KV write budget (${writes.dispatchReceiptsPerDay})`);
    const seen = [];
    const quiet = async (url, init) => { seen.push({ url, init }); return init.method === 'POST' ? new Response(null, { status: 204 }) : Response.json({ workflow_runs: [] }); };
    const keysBefore = [...store.keys()].join();
    const off = await dispatchWatchdog({ env, scheduledTime: Date.parse('2026-10-01T13:30:00Z'), fetchImpl: quiet });
    const due = await dispatchWatchdog({ env, scheduledTime: Date.parse('2026-10-01T13:35:00Z'), fetchImpl: quiet });
    const fresh = await dispatchWatchdog({ env, scheduledTime: Date.parse('2026-10-01T13:35:00Z'), fetchImpl: runsAt('2026-10-01T13:05:00Z') });
    const posted = seen.filter(call => call.init.method === 'POST');
    const worker = fs.readFileSync(path.resolve(root, 'worker/data-plane.js'), 'utf8');
    const watchdogWorkflow = fs.readFileSync(path.resolve(root, '.github/workflows/data-watchdog.yml'), 'utf8');
    if (off.dispatched || !due.dispatched || fresh.dispatched || fresh.reason !== 'recent-success' || posted.length !== 1
        || !posted[0].url.endsWith('/actions/workflows/data-watchdog.yml/dispatches') || posted[0].init.body !== JSON.stringify({ ref: 'main', inputs: { trigger: 'scheduler' } })
        || [...store.keys()].join() !== keysBefore || WATCHDOG_DISPATCH_POLICY.kvKey !== null || !worker.includes('dispatchWatchdog({ env, scheduledTime') || !watchdogWorkflow.includes('workflow_dispatch:')
        || writes.maxSuccessfulKvWritesPerDay > writes.warningDailyTarget) fail(`v60.14 hourly watchdog dispatch contract regressed: ${JSON.stringify({ off, due, fresh, posts: posted.length, kv: [...store.keys()], writes: writes.maxSuccessfulKvWritesPerDay })}`);
  }
  {
    const health = await (await dataPlane.fetch(new Request('https://fast.example/health'), env)).json();
    const screener = health.schedulerDispatch?.screenerDispatch;
    if (screener?.workflow !== 'refresh-screener.yml' || !screener.lastObservation || screener.lastObservation.reason !== JSON.parse(store.get(SCREENER_DISPATCH_POLICY.kvKey)).reason
        || JSON.stringify(health).includes(env.GITHUB_DISPATCH_TOKEN + '"')) fail('v57.61 /health must expose the screener dispatch receipt (scheduler:dispatch:screener) beside the refresh receipt');
  }
  // The refresh-data slot at :20/:50 must not dispatch the screener and vice versa.
  const dataAtScreenerSlot = await dispatchRefreshData({ env, scheduledTime: Date.parse('2026-10-01T07:25:00Z'), fetchImpl });
  if (dataAtScreenerSlot.reason !== 'not-a-dispatch-slot') fail('refresh-data must not dispatch at screener slots');
  if (!/dispatchRefreshScreener\(\{ env, scheduledTime: controller\?\.scheduledTime/.test(worker)) fail('scheduled() must dispatch refresh-screener');
}

// A GitHub cron that stood down (scripts/cron-fallback-guard.mjs) ends 'success' with no work, so for the two workflows
// whose cron is only the Worker's fallback it must not count as the recent success that skips the next slot; the screener's
// crons still do the real work and keep counting.
{
  const { dispatchEventBriefs, dispatchRefreshData, dispatchRefreshScreener } = await import('../worker/data-plane.js');
  const env = { GITHUB_DISPATCH_TOKEN: 'fixture', AIO_QUOTES_KV: { get: async () => null, put: async () => {} } };
  const runsFetch = (runs) => async (_url, init) => init.method === 'POST' ? new Response(null, { status: 204 }) : Response.json({ workflow_runs: runs });
  const run = (id, event, updatedAt) => ({ id, event, head_branch: 'main', status: 'completed', conclusion: 'success', updated_at: updatedAt });
  // :05 dispatch succeeded at :06, the late :07 cron stood down at :13; the :25 slot must still dispatch.
  const briefs = await dispatchEventBriefs({ env, scheduledTime: Date.parse('2026-10-01T13:25:00Z'), fetchImpl: runsFetch([run(2, 'schedule', '2026-10-01T13:13:00Z'), run(1, 'workflow_dispatch', '2026-10-01T13:06:00Z')]) });
  const briefsDispatchCovered = await dispatchEventBriefs({ env, scheduledTime: Date.parse('2026-10-01T13:25:00Z'), fetchImpl: runsFetch([run(2, 'schedule', '2026-10-01T13:20:00Z'), run(1, 'workflow_dispatch', '2026-10-01T13:15:00Z')]) });
  const data = await dispatchRefreshData({ env, scheduledTime: Date.parse('2026-10-01T13:50:00Z'), fetchImpl: runsFetch([run(4, 'schedule', '2026-10-01T13:40:00Z'), run(3, 'workflow_dispatch', '2026-10-01T13:22:00Z')]) });
  const screener = await dispatchRefreshScreener({ env, scheduledTime: Date.parse('2026-10-01T22:25:00Z'), fetchImpl: runsFetch([run(5, 'schedule', '2026-10-01T22:15:00Z')]) });
  if (!briefs.dispatched || briefsDispatchCovered.dispatched || briefsDispatchCovered.reason !== 'recent-success' || !data.dispatched || screener.dispatched || screener.reason !== 'recent-success') {
    fail(`v59.85 a stood-down fallback cron must not suppress the next Worker slot: ${JSON.stringify({ briefs, briefsDispatchCovered, data, screener })}`);
  }
}

// For fallback-cron workflows a run is this slot's recent success only when it started inside the window, so the
// previous slot's run (started a full slot spacing earlier) never suppresses the next slot however late it completed.
{
  const { dispatchRefreshData } = await import('../worker/data-plane.js');
  const env = { GITHUB_DISPATCH_TOKEN: 'fixture', AIO_QUOTES_KV: { get: async () => null, put: async () => {} } };
  const runsFetch = (runs) => async (_url, init) => init.method === 'POST' ? new Response(null, { status: 204 }) : Response.json({ workflow_runs: runs });
  const run = (id, event, startedAt, updatedAt, extra = {}) => ({ id, event, head_branch: 'main', status: 'completed', conclusion: 'success', run_started_at: startedAt, created_at: startedAt, updated_at: updatedAt, ...extra });
  // :20 dispatch ran 09:20→09:27, the :47 cron stood down; the :50 slot must dispatch.
  const fiftySlot = await dispatchRefreshData({ env, scheduledTime: Date.parse('2026-11-10T09:50:00Z'), fetchImpl: runsFetch([
    run(2, 'schedule', '2026-11-10T09:47:00Z', '2026-11-10T09:47:40Z'), run(1, 'workflow_dispatch', '2026-11-10T09:20:00Z', '2026-11-10T09:27:00Z')]) });
  if (!fiftySlot.dispatched || fiftySlot.reason !== 'accepted') fail(`v59.94 the previous slot's refresh-data run must not suppress the :50 slot: ${JSON.stringify(fiftySlot)}`);
  // A dispatched run that started 5 minutes before the slot and already succeeded is not repeated.
  const justRan = await dispatchRefreshData({ env, scheduledTime: Date.parse('2026-11-10T09:50:00Z'), fetchImpl: runsFetch([
    run(3, 'workflow_dispatch', '2026-11-10T09:45:00Z', '2026-11-10T09:49:00Z')]) });
  if (justRan.dispatched || justRan.reason !== 'recent-success') fail(`v59.94 a refresh-data run started inside the window must suppress the slot: ${JSON.stringify(justRan)}`);
  // A run still in progress keeps the slot from dispatching.
  const stillRunning = await dispatchRefreshData({ env, scheduledTime: Date.parse('2026-11-10T09:50:00Z'), fetchImpl: runsFetch([
    run(4, 'workflow_dispatch', '2026-11-10T09:20:00Z', '2026-11-10T09:49:00Z', { status: 'in_progress', conclusion: null })]) });
  if (stillRunning.dispatched || stillRunning.reason !== 'workflow-active') fail(`v59.94 an in-progress refresh-data run must stay workflow-active: ${JSON.stringify(stillRunning)}`);
  // A run left 'queued' for 17 hours (2026-12-07 19:20Z, no jobs, not cancellable) is not running: the slot dispatches
  // and the receipt names it; a newer run in progress beside it still holds the slot.
  const ghost = run(5, 'workflow_dispatch', '2026-11-09T16:20:00Z', '2026-11-09T16:20:00Z', { status: 'queued', conclusion: null });
  const pastGhost = await dispatchRefreshData({ env, scheduledTime: Date.parse('2026-11-10T09:50:00Z'), fetchImpl: runsFetch([ghost]) });
  if (!pastGhost.dispatched || pastGhost.abandonedRunId !== 5) fail(`v60.94 a run queued past the job time limit must not hold every later slot: ${JSON.stringify(pastGhost)}`);
  const ghostAndLive = await dispatchRefreshData({ env, scheduledTime: Date.parse('2026-11-10T09:50:00Z'), fetchImpl: runsFetch([
    run(6, 'workflow_dispatch', '2026-11-10T09:20:00Z', '2026-11-10T09:49:00Z', { status: 'in_progress', conclusion: null }), ghost]) });
  if (ghostAndLive.dispatched || ghostAndLive.runId !== 6) fail(`v60.94 a live run beside an abandoned one still holds the slot: ${JSON.stringify(ghostAndLive)}`);
}
{
  const { dispatchRefreshScreener, dispatchEventBriefs } = await import('../worker/data-plane.js');
  const env = { GITHUB_DISPATCH_TOKEN: 'fixture', AIO_QUOTES_KV: { get: async () => null, put: async () => {} } };
  const runsFetch = (runs) => async (_url, init) => init.method === 'POST' ? new Response(null, { status: 204 }) : Response.json({ workflow_runs: runs });
  const run = (id, event, startedAt, updatedAt) => ({ id, event, head_branch: 'main', status: 'completed', conclusion: 'success', run_started_at: startedAt, created_at: startedAt, updated_at: updatedAt });
  // Screener backup: the on-time 21:53 cron that completed at 22:05 still suppresses the 22:25 backup (measured from completion).
  const screenerCron = await dispatchRefreshScreener({ env, scheduledTime: Date.parse('2026-11-10T22:25:00Z'), fetchImpl: runsFetch([
    run(5, 'schedule', '2026-11-10T21:53:00Z', '2026-11-10T22:05:00Z')]) });
  if (screenerCron.dispatched || screenerCron.reason !== 'recent-success') fail(`v59.94 the screener backup must still skip an on-time cron run: ${JSON.stringify(screenerCron)}`);
  // Event briefs: the previous slot's run (started 20 min ago, completed 17 min ago) does not suppress this slot.
  const briefsNext = await dispatchEventBriefs({ env, scheduledTime: Date.parse('2026-11-10T13:25:00Z'), fetchImpl: runsFetch([
    run(6, 'workflow_dispatch', '2026-11-10T13:05:00Z', '2026-11-10T13:08:00Z')]) });
  if (!briefsNext.dispatched || briefsNext.reason !== 'accepted') fail(`v59.94 the previous event-briefs slot's run must not suppress the next slot: ${JSON.stringify(briefsNext)}`);
}

// Fallback dispatch coalesces healthy work, persists safe receipts and bounds stalled bodies.
{
  const { dispatchRefreshData } = await import('../worker/data-plane.js');
  const slot = Date.parse('2026-10-01T13:20:00Z');
  const fixtureToken = 'scheduler-secret-fixture';
  const receipts = new Map();
  const env = { GITHUB_DISPATCH_TOKEN: fixtureToken, AIO_QUOTES_KV: {
    get: async key => receipts.has(key) ? JSON.parse(receipts.get(key)) : null,
    put: async (key, value) => receipts.set(key, value)
  } };
  async function scenario(runs, status = 200) {
    receipts.clear();
    const calls = [];
    const fetchImpl = async (url, init) => {
      calls.push(init.method || 'GET');
      return init.method === 'POST' ? new Response(null, { status: 204 })
        : Response.json({ workflow_runs: runs }, { status });
    };
    const result = await dispatchRefreshData({ env, scheduledTime: slot, fetchImpl });
    if (JSON.stringify(result).includes(fixtureToken) || [...receipts.values()].some(value => value.includes(fixtureToken))) fail('P1595 dispatch receipts leaked credentials');
    if (result.executionStatus !== 'NOT_OBSERVED') fail('P1595 dispatch acceptance must not certify execution');
    return { result, calls, fetchImpl };
  }
  const active = await scenario([{ id: 1, head_branch: 'main', status: 'queued' }]);
  const recent = await scenario([{ id: 2, head_branch: 'main', status: 'completed', conclusion: 'success', updated_at: new Date(slot - 5 * 60000).toISOString() }]);
  const denied = await scenario([], 403);
  if (active.result.reason !== 'workflow-active' || recent.result.reason !== 'recent-success' || denied.result.reason !== 'workflow-observation-failed'
      || [active, recent, denied].some(value => value.calls.includes('POST'))) fail('P1595 coalescing/auth observation must prevent blind duplicate dispatch');
  const retry = await scenario([{ id: 3, head_branch: 'main', status: 'completed', conclusion: 'failure' }]);
  const repeated = await dispatchRefreshData({ env, scheduledTime: slot, fetchImpl: retry.fetchImpl });
  if (!retry.result.dispatched || repeated.reason !== 'duplicate-slot' || retry.calls.length !== 2
      || JSON.parse(receipts.get('scheduler:dispatch')).reason !== 'accepted') fail('P1595 failed work may dispatch once without replacing its acceptance receipt');
  receipts.clear();
  const signals = [];
  const stalled = await dispatchRefreshData({ env, scheduledTime: slot, timeoutMs: 5, fetchImpl: async (_url, init) => {
    signals.push(init.signal);
    return { ok: true, status: 200, json: () => new Promise(() => {}) };
  } });
  if (stalled.dispatched || stalled.reason !== 'workflow-observation-failed' || !signals[0]?.aborted) fail('P1595 scheduler must bound stalled observation bodies');
  const health = await (await dataPlane.fetch(new Request('https://fast.example/health'), env)).json();
  if (health.schedulerDispatch?.lastObservation?.reason !== stalled.reason) fail('P1595 /health must expose the most recent dispatch observation');
}

// A provider can send headers and never finish its body. Both mirrors
// remain bounded, failure records a heartbeat, and existing good data survives.
{
  const retained = kvValues.get('quotes:current');
  const signals = [];
  const stalled = await publishQuotes({ env: smokeEnv, now: baseNow, timeoutMs: 5,
    fetchImpl: async (_url, options) => {
      signals.push(options.signal);
      return { ok: true, status: 200, json: () => new Promise(() => {}) };
    }
  });
  if (stalled.ok || stalled.heartbeat.status !== 'failed' || !stalled.heartbeatWritten
      || signals.length !== stalled.snapshot.coverage.required * 2 || !signals.every(signal => signal.aborted)
      || kvValues.get('quotes:current') !== retained) fail('P1518 stalled bodies must finish with LKG retention and failure heartbeat');
  let firstHostCalls = 0;
  let fallbackCalls = 0;
  const recovered = await publishQuotes({ env: smokeEnv, now: baseNow, timeoutMs: 5,
    fetchImpl: async url => {
      if (url.includes('query1.')) {
        firstHostCalls++;
        return { ok: true, status: 200, json: () => new Promise(() => {}) };
      }
      fallbackCalls++;
      return { ok: true, status: 200, json: async () => ({ chart: { result: [{ meta: {
        regularMarketPrice: 100, regularMarketTime: baseNow / 1000, marketState: 'CLOSED', previousClose: 99
      } }] } }) };
    }
  });
  if (!recovered.ok || firstHostCalls !== fallbackCalls || fallbackCalls !== recovered.snapshot.coverage.required) fail('P1518 body timeout must recover through the alternate host');
}

// v60.19 (Codex audit: SLO accounting): every workflow the data-plane Worker dispatches is the designed scheduler, and the
// SLO window can only tell that from an operator run by the run title (isAutomatedDispatch). The watchdog and event-briefs
// dispatches carried no trigger, so a Worker-dispatched watchdog run was excluded as manual (observed 0). Each dispatched
// workflow declares the trigger input and puts it in its run-name; the Worker sends trigger=scheduler.
{
  const worker = fs.readFileSync(path.resolve(root, 'worker/data-plane.js'), 'utf8');
  const { isAutomatedDispatch } = await import('./build-operations-slo-window.mjs');
  const dispatched = [...new Set([...worker.matchAll(/workflow: '([a-z0-9-]+\.yml)'/g)].map((m) => m[1]))];
  if (dispatched.length < 4) fail(`v60.19 the Worker dispatch policies were not found (${dispatched.join(',')})`);
  for (const file of dispatched) {
    const yaml = fs.readFileSync(path.resolve(root, '.github/workflows', file), 'utf8');
    const name = yaml.match(/^name: (.+)$/m)?.[1]?.trim();
    if (!/^run-name: .*inputs\.trigger/m.test(yaml) || !/\n      trigger:\r?\n/.test(yaml)) fail(`v60.19 ${file} must declare a trigger input and carry it in run-name`);
    if (!isAutomatedDispatch({ event: 'workflow_dispatch', display_title: `${name} · scheduler` })) fail(`v60.19 the SLO window does not count a Worker-dispatched ${file} run`);
  }
  if ((worker.match(/inputs: \{ trigger: (?:'scheduler'|REFRESH_DISPATCH_POLICY\.trigger) \}/g) || []).length < dispatched.length) fail('v60.19 every Worker dispatch body sends trigger=scheduler');
}

// v60.46 (static/dynamic audit 2026-11-22 rec 6): the 5-minute cron fetched Yahoo and published /quotes 288 times a day
// whatever the session. Quote publication now reads the browser's market clock (src/app/refresh-session-policy.js): every
// slot while a US or KRX session is open, one slot per 30 minutes otherwise (BTC/ETH). The workflow dispatches keep every slot.
{
  const { default: plane, quotePublishDue, FAST_PLANE_WRITE_POLICY: policy } = await import('../worker/data-plane.js');
  const source = fs.readFileSync(path.resolve(root, 'worker/data-plane.js'), 'utf8');
  if (!/from '\.\.\/src\/app\/refresh-session-policy\.js'/.test(source)) fail('v60.46 the Worker must read the shared market clock, not its own calendar');
  const due = {
    satOff: quotePublishDue(Date.parse('2026-11-21T12:05:00Z')), satSlot: quotePublishDue(Date.parse('2026-11-21T12:30:00Z')),
    usPre: quotePublishDue(Date.parse('2026-11-23T09:05:00Z')), usRegular: quotePublishDue(Date.parse('2026-11-23T15:35:00Z')),
    krOpen: quotePublishDue(Date.parse('2026-11-23T01:05:00Z')), holidayOff: quotePublishDue(Date.parse('2026-11-26T16:10:00Z'))
  };
  if (due.satOff || !due.satSlot || !due.usPre || !due.usRegular || !due.krOpen || due.holidayOff || policy.closedPublishIntervalMs !== 30 * 60000) fail(`v60.46 quote publication must follow the market clock: ${JSON.stringify(due)}`);
  const originalFetch = globalThis.fetch;
  const hosts = [];
  globalThis.fetch = async (url, init = {}) => {
    hosts.push(new URL(String(url)).host);
    if (String(url).includes('api.github.com')) return init.method === 'POST' ? new Response(null, { status: 204 }) : Response.json({ workflow_runs: [] });
    return Response.json({ chart: { result: [{ meta: { regularMarketPrice: 100, regularMarketTime: Math.floor(Date.parse('2026-11-20T21:00:00Z') / 1000), marketState: 'CLOSED', chartPreviousClose: 99 }, indicators: { quote: [{ close: [99, 100] }] } }] } });
  };
  const env = { GITHUB_DISPATCH_TOKEN: 'fixture', AIO_QUOTES_KV: { get: async () => null, put: async () => {} } };
  const run = async (iso) => { hosts.length = 0; const jobs = []; await plane.scheduled({ scheduledTime: Date.parse(iso) }, env, { waitUntil: (p) => jobs.push(p) }); await Promise.all(jobs); return [...hosts]; };
  try {
    const offSlot = await run('2026-11-21T12:05:00Z'); // Saturday, an event-briefs dispatch slot
    const closedSlot = await run('2026-11-21T12:30:00Z');
    const openSlot = await run('2026-11-23T15:35:00Z');
    const yahoo = (list) => list.filter((host) => host.endsWith('finance.yahoo.com')).length;
    if (yahoo(offSlot) !== 0 || !offSlot.includes('api.github.com') || yahoo(closedSlot) < 16 || yahoo(openSlot) < 16) fail(`v60.46 scheduled() must skip off-hours quote fetches and keep the dispatches: ${JSON.stringify({ offSlot, closedSlot: yahoo(closedSlot), openSlot: yahoo(openSlot) })}`);
  } finally { globalThis.fetch = originalFetch; }
}

// v60.96 (dispatcher audit 2026-12-10): one Worker and one PAT drive four workflows, and a dead token (401) or a token that
// lost Actions access (403) became workflow-observation-failed / dispatch-failed, which the watchdog reported only as a
// warning. Every receipt now carries the HTTP class of its last GitHub answer, the last accepted dispatch and the token
// expiry GitHub reports; a per-workflow key keeps the class for the workflows without a receipt; the watchdog verdict
// fails on a refused token, two refresh cycles without an accepted dispatch, or an expiry within 21 days.
{
  const plane = await import('../worker/data-plane.js');
  const { dispatchRefreshData, dispatchWatchdog, dispatchAlertVerdict, recordDispatchAuth, DISPATCH_AUTH_KV_KEY, DISPATCH_ALERT_POLICY } = plane;
  if (typeof dispatchAlertVerdict !== 'function' || typeof recordDispatchAuth !== 'function') fail('v60.96 the Worker must export dispatchAlertVerdict and recordDispatchAuth');
  const store = new Map();
  const env = { GITHUB_DISPATCH_TOKEN: 'fixture', AIO_QUOTES_KV: { get: async (key) => store.has(key) ? JSON.parse(store.get(key)) : null, put: async (key, value) => store.set(key, value) } };
  const expiry = { 'github-authentication-token-expiration': '2027-01-09 00:00:00 UTC' };
  const answer = ({ list = 200, post = 204, listHeaders = expiry, postHeaders = expiry } = {}) => async (_url, init) => init.method === 'POST'
    ? new Response(null, { status: post, headers: postHeaders }) : Response.json({ workflow_runs: [] }, { status: list, headers: listHeaders });
  const accepted = await dispatchRefreshData({ env, scheduledTime: Date.parse('2026-12-10T09:20:00Z'), fetchImpl: answer() });
  const unauthorized = await dispatchRefreshData({ env, scheduledTime: Date.parse('2026-12-10T09:50:00Z'), fetchImpl: answer({ list: 401, listHeaders: {} }) });
  const forbidden = await dispatchRefreshData({ env, scheduledTime: Date.parse('2026-12-10T10:20:00Z'), fetchImpl: answer({ post: 403, postHeaders: { 'x-ratelimit-remaining': '4000' } }) });
  const rateLimited = await dispatchRefreshData({ env, scheduledTime: Date.parse('2026-12-10T10:50:00Z'), fetchImpl: answer({ post: 403, postHeaders: { 'x-ratelimit-remaining': '0' } }) });
  if (accepted.httpClass !== 'ok' || accepted.lastAcceptedAt !== '2026-12-10T09:20:00.000Z' || accepted.tokenExpiresAt !== '2027-01-09T00:00:00.000Z'
    || unauthorized.httpClass !== 'unauthorized' || unauthorized.lastAcceptedAt !== accepted.lastAcceptedAt || unauthorized.tokenExpiresAt !== accepted.tokenExpiresAt
    || forbidden.httpClass !== 'forbidden' || rateLimited.httpClass !== 'other' || JSON.parse(store.get('scheduler:dispatch')).lastAcceptedAt !== accepted.lastAcceptedAt) {
    fail(`v60.96 dispatch receipts must carry httpClass, a carried-forward lastAcceptedAt and the token expiry: ${JSON.stringify({ accepted, unauthorized, forbidden, rateLimited })}`);
  }
  // The receipt-less workflows reach the per-workflow key through scheduled(), written only when a class changes.
  const watchdogRefused = await dispatchWatchdog({ env, scheduledTime: Date.parse('2026-12-10T10:35:00Z'), fetchImpl: answer({ list: 401, listHeaders: {} }) });
  const first = await recordDispatchAuth(env, [watchdogRefused], Date.parse('2026-12-10T10:35:00Z'));
  const again = await recordDispatchAuth(env, [watchdogRefused], Date.parse('2026-12-10T11:35:00Z'));
  const auth = JSON.parse(store.get(DISPATCH_AUTH_KV_KEY) || 'null');
  if (!first.written || again.written || auth?.workflows?.['data-watchdog.yml']?.httpClass !== 'unauthorized' || auth.workflows['data-watchdog.yml'].since !== '2026-12-10T10:35:00.000Z') fail(`v60.96 the per-workflow auth key must record a class change once: ${JSON.stringify({ first, again, auth })}`);
  {
    const scheduledStore = new Map();
    const scheduledEnv = { GITHUB_DISPATCH_TOKEN: 'fixture', AIO_QUOTES_KV: { get: async (key) => scheduledStore.has(key) ? JSON.parse(scheduledStore.get(key)) : null, put: async (key, value) => scheduledStore.set(key, value) } };
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async (url, init = {}) => String(url).includes('api.github.com') ? new Response('{"message":"Bad credentials"}', { status: 401 }) : Response.json({});
    try {
      const jobs = [];
      await dataPlane.scheduled({ scheduledTime: Date.parse('2026-11-21T12:35:00Z') }, scheduledEnv, { waitUntil: (pending) => jobs.push(pending) });
      await Promise.all(jobs);
    } finally { globalThis.fetch = originalFetch; }
    if (JSON.parse(scheduledStore.get(DISPATCH_AUTH_KV_KEY) || 'null')?.workflows?.['data-watchdog.yml']?.httpClass !== 'unauthorized') fail('v60.96 scheduled() must record the watchdog dispatch class in the per-workflow key');
  }
  const now = Date.parse('2026-12-10T11:00:00Z');
  const receipt = (extra) => ({ workflow: 'refresh-data.yml', observedAt: '2026-12-10T10:50:00.000Z', reason: 'accepted', httpClass: 'ok', lastAcceptedAt: '2026-12-10T10:50:00.000Z', tokenExpiresAt: '2027-06-01T00:00:00.000Z', ...extra });
  const verdict = (schedulerDispatch) => Object.fromEntries(dispatchAlertVerdict(schedulerDispatch, now).map((row) => [row.id.replace(/ \(.*\)$/, ''), row]));
  const red = (rows) => Object.values(rows).filter((row) => !row.ok && row.severity === 'error').map((row) => row.id.replace(/ \(.*\)$/, '')).sort().join(',');
  const healthy = verdict({ configured: true, lastObservation: receipt() });
  const refused = verdict({ configured: true, lastObservation: receipt({ reason: 'workflow-observation-failed', httpClass: 'unauthorized' }) });
  const watchdogOnly = verdict({ configured: true, lastObservation: receipt(), auth: { workflows: { 'data-watchdog.yml': { httpClass: 'forbidden', since: '2026-12-10T10:55:00.000Z' } } } });
  const rotated = verdict({ configured: true, lastObservation: receipt(), screenerDispatch: { lastObservation: { workflow: 'refresh-screener.yml', observedAt: '2026-12-10T00:25:00.000Z', httpClass: 'unauthorized' } } });
  const silent = verdict({ configured: true, lastObservation: receipt({ reason: 'workflow-active', lastAcceptedAt: '2026-12-10T09:50:00.000Z' }) });
  const oneSkip = verdict({ configured: true, lastObservation: receipt({ reason: 'workflow-active', lastAcceptedAt: '2026-12-10T10:00:00.000Z' }) });
  const expiring = verdict({ configured: true, lastObservation: receipt({ tokenExpiresAt: '2026-12-30T00:00:00.000Z' }) });
  const legacy = verdict({ configured: true, lastObservation: { observedAt: '2026-12-10T10:50:00.000Z', reason: 'accepted' } });
  const unconfigured = verdict({ configured: false });
  const legacyRefused = verdict({ configured: true, lastObservation: { observedAt: '2026-12-10T10:50:00.000Z', reason: 'workflow-observation-failed', status: 401 } });
  const cases = { healthy: red(healthy), refused: red(refused), watchdogOnly: red(watchdogOnly), rotated: red(rotated), silent: red(silent), oneSkip: red(oneSkip), expiring: red(expiring), legacy: red(legacy), legacyRefused: red(legacyRefused), unconfigured: red(unconfigured) };
  const expected = { healthy: '', refused: 'fast-plane-dispatch-token-accepted', watchdogOnly: 'fast-plane-dispatch-token-accepted', rotated: '', silent: 'fast-plane-refresh-dispatch-accepted', oneSkip: '', expiring: 'fast-plane-dispatch-token-expiry', legacy: '', legacyRefused: 'fast-plane-dispatch-token-accepted', unconfigured: '' };
  if (JSON.stringify(cases) !== JSON.stringify(expected) || DISPATCH_ALERT_POLICY.maxMinutesWithoutAccepted !== 65 || DISPATCH_ALERT_POLICY.tokenExpiryFailDays !== 21
    || !legacy['fast-plane-dispatch-receipt-fields'] || unconfigured['fast-plane-refresh-dispatcher']?.severity !== 'warning') fail(`v60.96 dispatcher verdict: ${JSON.stringify({ cases, expected })}`);
  const external = read('scripts/ci-external-pipeline-check.mjs');
  if (!/dispatchAlertVerdict\(/.test(external)) fail('v60.96 the external pipeline check must judge the dispatcher with dispatchAlertVerdict');
  // A refused token still reads configured=true; the deploy republishes the repository secret on the same verdict.
  if (!/DISPATCH_REFUSED="\$\(node[^\n]*dispatchAlertVerdict/.test(workflow) || !/dispatchRepair = mainAdvanceSafe && \(tokenMissing \|\| tokenRefused\)/.test(workflow)) fail('v60.96 deploy-data-plane.yml must republish the dispatch token when the Worker reports it refused');
  const health = await (await dataPlane.fetch(new Request('https://fast.example/health'), env)).json();
  if (health.schedulerDispatch?.auth?.workflows?.['data-watchdog.yml']?.httpClass !== 'unauthorized' || health.schedulerDispatch?.lastObservation?.httpClass !== 'other' || JSON.stringify(health).includes('"fixture"')) fail('v60.96 /health must expose the receipt classes and the per-workflow key without the token');
}

// v60.96: a refresh-data run whose producer job has finished but whose converge job (up to 35 min) is still running held
// the next slot as workflow-active (09:50 run 33m50s, no 10:20 run). The slot reads that run's jobs: one extra GET.
{
  const { dispatchRefreshData, dispatchEventBriefs } = await import('../worker/data-plane.js');
  const env = { GITHUB_DISPATCH_TOKEN: 'fixture', AIO_QUOTES_KV: { get: async () => null, put: async () => {} } };
  const activeRun = { id: 77, event: 'workflow_dispatch', head_branch: 'main', status: 'in_progress', conclusion: null, run_started_at: '2026-12-10T09:50:00Z', created_at: '2026-12-10T09:50:00Z' };
  const scene = (jobs, jobsStatus = 200) => {
    const calls = [];
    const fetchImpl = async (url, init) => {
      calls.push(`${init.method || 'GET'} ${String(url).replace(/^https:\/\/api\.github\.com\/repos\/[^/]+\/[^/]+/, '')}`);
      if (init.method === 'POST') return new Response(null, { status: 204 });
      if (String(url).includes('/jobs')) return Response.json({ jobs }, { status: jobsStatus });
      return Response.json({ workflow_runs: [activeRun] });
    };
    return { calls, fetchImpl };
  };
  const at = Date.parse('2026-12-10T10:20:00Z');
  const converging = scene([{ name: 'cadence', status: 'completed' }, { name: 'refresh', status: 'completed' }, { name: 'converge', status: 'in_progress' }]);
  const producing = scene([{ name: 'cadence', status: 'completed' }, { name: 'refresh', status: 'in_progress' }, { name: 'converge', status: 'queued' }]);
  const unreadable = scene([], 500);
  const results = {
    converging: await dispatchRefreshData({ env, scheduledTime: at, fetchImpl: converging.fetchImpl }),
    producing: await dispatchRefreshData({ env, scheduledTime: at, fetchImpl: producing.fetchImpl }),
    unreadable: await dispatchRefreshData({ env, scheduledTime: at, fetchImpl: unreadable.fetchImpl })
  };
  const briefs = scene([]);
  const briefsActive = await dispatchEventBriefs({ env, scheduledTime: Date.parse('2026-12-10T10:25:00Z'), fetchImpl: briefs.fetchImpl });
  if (!results.converging.dispatched || results.converging.convergingRunId !== 77 || converging.calls.length !== 3 || !converging.calls[1].startsWith('GET /actions/runs/77/jobs')
    || results.producing.reason !== 'workflow-active' || producing.calls.some((call) => call.startsWith('POST'))
    || results.unreadable.reason !== 'workflow-active' || unreadable.calls.some((call) => call.startsWith('POST'))
    || briefsActive.reason !== 'workflow-active' || briefs.calls.some((call) => call.includes('/jobs'))) fail(`v60.96 refresh-data slots must be decided by the producer job: ${JSON.stringify({ results, converging: converging.calls, producing: producing.calls, briefs: briefs.calls })}`);
}

// v60.96: the data plane had no rate limit, and /health read four (now five) KV keys per request on the account-wide free
// KV quota. A RATE_LIMIT_DATA_PLANE binding answers 429 past its limit, and /health reuses one read set per isolate for 15 s.
{
  const { default: plane, HEALTH_CACHE_TTL_MS } = await import('../worker/data-plane.js');
  // Its namespace_id against the proxy's ids is checked in ci-cloudflare-deployment-contract-check.mjs, which reads both tomls.
  if (!/\[\[ratelimits\]\]\s*\nname = "RATE_LIMIT_DATA_PLANE"\s*\nnamespace_id = "\d+"\s*\n\[ratelimits\.simple\]\s*\nlimit = \d+\s*\nperiod = (10|60)/.test(wrangler)) fail('v60.96 wrangler.example.toml must declare the RATE_LIMIT_DATA_PLANE binding');
  const reads = [];
  const countingKv = { get: async (key) => { reads.push(key); return key === 'quotes:current' ? { revision: 'r', coverage: {} } : null; }, put: async () => {} };
  const denied = { limit: async () => ({ success: false }) };
  const blockedQuotes = await plane.fetch(new Request('https://fast.example/quotes'), { AIO_QUOTES_KV: countingKv, RATE_LIMIT_DATA_PLANE: denied });
  const blockedHealth = await plane.fetch(new Request('https://fast.example/health'), { AIO_QUOTES_KV: countingKv, RATE_LIMIT_DATA_PLANE: denied });
  const readsWhileBlocked = reads.length;
  const allowed = { limit: async () => ({ success: true }) };
  const firstHealth = await plane.fetch(new Request('https://fast.example/health'), { AIO_QUOTES_KV: countingKv, RATE_LIMIT_DATA_PLANE: allowed });
  const firstReads = reads.length;
  const secondHealth = await plane.fetch(new Request('https://fast.example/health'), { AIO_QUOTES_KV: countingKv, RATE_LIMIT_DATA_PLANE: allowed });
  const postQuotes = await plane.fetch(new Request('https://fast.example/quotes', { method: 'POST' }), { AIO_QUOTES_KV: countingKv });
  if (blockedQuotes.status !== 429 || blockedHealth.status !== 429 || readsWhileBlocked !== 0 || firstHealth.status !== 200 || firstReads !== 5
    || secondHealth.status !== 200 || reads.length !== firstReads || postQuotes.status !== 405 || HEALTH_CACHE_TTL_MS > 30_000) {
    fail(`v60.96 rate limit / health cache: ${JSON.stringify({ blockedQuotes: blockedQuotes.status, blockedHealth: blockedHealth.status, readsWhileBlocked, firstReads, totalReads: reads.length, postQuotes: postQuotes.status })}`);
  }
}

// v60.96: one instrument of sixteen failing blocked the whole fast snapshot. At least FAST_QUOTE_FRESH_FLOOR must answer;
// a failed one keeps its previous quote, regraded by its own observedAt, and the snapshot names it.
{
  const { publishQuotes: publish, FAST_QUOTE_FRESH_FLOOR } = await import('../worker/data-plane.js');
  const now = Date.parse('2026-12-10T15:00:00Z');
  const chart = (price, observedMs = now - 60000) => ({ ok: true, status: 200, json: async () => ({ chart: { result: [{ meta: { regularMarketPrice: price, regularMarketTime: Math.floor(observedMs / 1000), marketState: 'REGULAR', chartPreviousClose: price - 1 }, indicators: { quote: [{ close: [price - 1, price] }] } }] } }) });
  const failing = (ids) => async (url) => ids.some((id) => url.includes(`/chart/${encodeURIComponent(id)}?`)) ? { ok: false, status: 500, json: async () => ({}) } : chart(100);
  const store = new Map();
  const env = { AIO_QUOTES_KV: { get: async (key) => store.has(key) ? JSON.parse(store.get(key)) : null, put: async (key, value) => store.set(key, value) } };
  const seeded = await publish({ env, now: now - 3 * 60 * 60 * 1000, fetchImpl: async () => chart(90, now - 3 * 60 * 60 * 1000 - 60000), timeoutMs: 50 });
  const one = await publish({ env, now, fetchImpl: failing(['^VIX3M']), timeoutMs: 50 });
  const carried = one.snapshot.quotes.find((quote) => quote.instrumentId === '^VIX3M');
  const published = JSON.parse(store.get('quotes:current'));
  const ids = ['^GSPC', '^IXIC', '^DJI', '^RUT', '^VIX'];
  const many = await publish({ env, now: now + 5 * 60000, fetchImpl: failing(ids), timeoutMs: 50 });
  const fresh = new Map();
  const freshEnv = { AIO_QUOTES_KV: { get: async (key) => fresh.has(key) ? JSON.parse(fresh.get(key)) : null, put: async (key, value) => fresh.set(key, value) } };
  const noPrior = await publish({ env: freshEnv, now, fetchImpl: failing(['^VIX3M']), timeoutMs: 50 });
  if (!seeded.ok || !one.ok || !one.published || carried?.value !== 90 || carried.quality !== 'STALE' || carried.observedAt === one.snapshot.quotes.find((quote) => quote.instrumentId === '^GSPC').observedAt
    || JSON.stringify(one.snapshot.quality.retainedInstruments) !== '["^VIX3M"]' || !one.snapshot.errors.some((error) => error.startsWith('^VIX3M:'))
    || published.revision !== one.snapshot.revision || one.heartbeat.freshObserved !== 15
    || FAST_QUOTE_FRESH_FLOOR !== 12 || many.ok || 16 - ids.length >= FAST_QUOTE_FRESH_FLOOR || JSON.parse(store.get('quotes:current')).revision !== one.snapshot.revision
    || noPrior.ok || fresh.has('quotes:current')) {
    fail(`v60.96 partial fast-quote publication: ${JSON.stringify({ one: one.ok, carried, retained: one.snapshot.quality.retainedInstruments, many: many.ok, noPrior: noPrior.ok })}`);
  }
}

console.log(JSON.stringify({ ok: true, worker: 'cron+kv', kvSmoke: 'health/fixture-pass', qg: ['QG-01', 'QG-06', 'QG-08'], deploy: 'exact-CI-attested-auto+rollback' }));
