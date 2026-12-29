#!/usr/bin/env node
// Unit contract for the refresh release source decision (resolve-release-source.mjs) and the overlay tree
// (build-data-overlay.mjs). Offline: synthetic first-parent chains and push CI tables only.
import assert from 'node:assert/strict';
import { readFileSync, unlinkSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { marketCoverage, readDeployment, verifyV2Pages } from './lib/verify-v2-pages.mjs';
import { confirmRun, decideReleaseSource, firstParentChain, sourceCommitOf } from './resolve-release-source.mjs';
import { mkdtempSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

{
  const first = '{"sourceSha":"same","deploymentRunId":1}';
  const next = '{"sourceSha":"same","deploymentRunId":2}';
  const requests = new Set();
  assert.equal(await readDeployment(path => {
    requests.add(path);
    return requests.size === 1 ? first : next;
  }, next, 1, 0), next);
  assert.equal(requests.size, 2);
  await assert.rejects(readDeployment(() => first, next, 1, 0), /differs from staged/);
  assert.equal(await readDeployment(path => path, null, 1, 0), 'deployment.json');

  const usSession = '2026-12-23', krSession = '2026-12-24';
  const brief = { indexCards: [{ symbol: '^GSPC', asOf: usSession, close: 100 },
    { symbol: '^KS11', asOf: krSession, close: 201 }], topCatalysts: [] };
  const history = { dates: [usSession, krSession], series: { spx: [100, null], kospi: [200, 201] } };
  const inspect = () => marketCoverage({ usSession, krSession }, brief, history, { rows: [
    { market: 'KR', asOf: usSession }, { market: 'KR', asOf: krSession }] });
  assert.deepEqual(inspect().conflicts, []);
  assert.equal(inspect().coverage.KR.held, 1);
  assert.ok(inspect().warnings.some(message => message.includes('No dated news')));
  history.series.kospi[1] = 200;
  assert.match(inspect().conflicts[0], /KS11/);
  brief.topCatalysts.push({ publishedAt: '2026-12-24T07:02:30-05:00' });
  assert.equal(inspect().latestNews, '2026-12-24T12:02:30.000Z');
}
import { fileURLToPath } from 'node:url';
import { PRODUCER_WRITTEN_PATHS } from './lib/data-publish-sets.mjs';
import { failureBlocks } from './lib/qa-live-data.mjs';

const sha = (n) => String(n).padStart(40, '0');
// chain[0] = refresh commit (newest); sha(5) is the red code merge; sha(8) the previous green code.
const chain = [sha(1), sha(2), sha(3), sha(4), sha(5), sha(6), sha(7), sha(8), sha(9)];
const table = (rows) => (commit) => rows[commit] || [];
const green = [{ status: 'completed', conclusion: 'success' }];
const red = [{ status: 'completed', conclusion: 'failure' }];
const running = [{ status: 'in_progress', conclusion: null }];

const proof = { id: 17, event: 'push', head_branch: 'main', repository: { full_name: 'owner/repo' },
  path: '.github/workflows/ci.yml', head_sha: sha(3), status: 'completed', conclusion: 'success' };
const attest = (override, codeSha = sha(1)) => confirmRun({ run: { ...proof, ...override },
  runId: '17', repository: 'owner/repo', chain, sourceSha: sha(5), codeSha });
assert.ok(attest({})); // the merge carries the same code even when a second list omits it
assert.ok(attest({ head_sha: sha(8) }, sha(8)));
for (const mismatch of [{ id: 18 }, { event: 'workflow_dispatch' }, { head_branch: 'other' }, { repository: null },
  { path: 'another.yml' }, { head_sha: sha(8) }, { head_sha: sha(1) }, { conclusion: 'failure' }, { status: 'queued' }]) {
  assert.equal(attest(mismatch), false);
}
assert.equal(attest({}, sha(8)), false);

let decision = decideReleaseSource({ chain, sourceSha: sha(5), pushRuns: table({ [sha(5)]: green }) });
assert.equal(decision.mode, 'direct', 'v59.78 green code under the refresh commit releases it directly');
assert.equal(decision.codeSha, sha(1), 'v59.78 release-source contract');

// A treesame commit above the code commit carrying the green push CI also counts.
decision = decideReleaseSource({ chain, sourceSha: sha(5), pushRuns: table({ [sha(5)]: red, [sha(3)]: green }) });
assert.equal(decision.mode, 'direct', 'v59.78 a treesame commit above the code commit with green push CI releases directly (P1952)');
assert.equal(decision.testedOn, sha(3), 'v59.78 release-source contract');

decision = decideReleaseSource({ chain, sourceSha: sha(5), pushRuns: table({ [sha(5)]: running, [sha(8)]: green }) });
assert.equal(decision.mode, 'wait', 'v59.78 a push CI still running is awaited, not refused (11/07 03:01Z race)');

const timedOut = (past) => decideReleaseSource({ chain, sourceSha: sha(5), pushRuns: table({ [sha(5)]: running, [sha(8)]: past }), waitExpired: true });
assert.equal(timedOut(green).mode, 'overlay', 'a pending push must not strand fresh data after the wait');
assert.equal(timedOut(green).codeSha, sha(8), 'only green first-parent code is eligible after timeout');
assert.equal(timedOut(red).mode, 'refuse', 'the timeout never approves untested code');

decision = decideReleaseSource({ chain, sourceSha: sha(5), pushRuns: table({ [sha(5)]: red, [sha(8)]: green }) });
assert.equal(decision.mode, 'overlay', 'v59.78 red code: the data rides on the newest code that passed');
assert.equal(decision.codeSha, sha(8), 'v59.78 release-source contract');

// A green run on an older commit inside the treesame span does not exist; one below the code commit is overlay only.
decision = decideReleaseSource({ chain, sourceSha: sha(5), pushRuns: table({ [sha(6)]: green, [sha(8)]: green }) });
assert.equal(decision.codeSha, sha(6), 'v59.78 the newest green code below the red commit wins');

decision = decideReleaseSource({ chain, sourceSha: sha(5), pushRuns: table({ [sha(5)]: red }) });
assert.equal(decision.mode, 'refuse', 'v59.78 no green code anywhere: refuse');

decision = decideReleaseSource({ chain, sourceSha: sha(1), pushRuns: table({ [sha(8)]: green }) });
assert.equal(decision.mode, 'refuse', 'v59.78 a commit that changes code is never a reduced-scope release');

// Codex review on PR #161: the chain reaches the code commit however many refresh commits sit above it.
{
  const repo = mkdtempSync(join(tmpdir(), 'aio-release-source-'));
  const run = (...args) => { const result = spawnSync('git', args, { cwd: repo, encoding: 'utf8' }); assert.equal(result.status, 0, `v59.78 release-source fixture git ${args[0]}: ${result.stderr}`); return result.stdout.trim(); };
  run('init', '-q'); run('config', 'user.email', 'qa@example.invalid'); run('config', 'user.name', 'qa');
  const commit = (file, body) => { mkdirSync(join(repo, file, '..'), { recursive: true }); writeFileSync(join(repo, file), body); run('add', '.'); run('commit', '-qm', file); return run('rev-parse', 'HEAD'); };
  const greenCode = commit('app.js', '1\n');
  for (let index = 0; index < 5; index += 1) commit('public-data/data.json', `a${index}\n`);
  const redCode = commit('app.js', '2\n');
  for (let index = 0; index < 5; index += 1) commit('public-data/data.json', `b${index}\n`);
  const head = run('rev-parse', 'HEAD');
  const cwd = process.cwd();
  process.chdir(repo);
  try {
    assert.equal(sourceCommitOf(head), redCode, 'v59.78 release-source contract');
    const fullChain = firstParentChain(head);
    assert.ok(fullChain.includes(redCode) && fullChain.includes(greenCode), 'v59.78 the first-parent chain reaches the code commit and the green code below it, however many data commits sit between');
    const overlay = decideReleaseSource({ chain: fullChain, sourceSha: redCode, pushRuns: table({ [redCode]: red, [greenCode]: green }) });
    assert.equal(overlay.codeSha, greenCode, 'v59.78 release-source contract');
  } finally { process.chdir(cwd); }
}

// Every file a data publish set commits is a generated path.
assert.ok(PRODUCER_WRITTEN_PATHS.includes('public-data/operations-status.json'), 'v59.78 operations-status.json is an overlay path');

// v60.46: the overlay takes from the refresh commit only what producers write. Before v60.46 it took all of public-data/,
// so the red code's regenerated knowledge files rode on the green code and knowledge-generated-parity failed every data
// commit of 11/19; a commit that changes a generated knowledge file is code, not data.
{
  const repo = mkdtempSync(join(tmpdir(), 'aio-data-overlay-'));
  const run = (...args) => { const result = spawnSync('git', args, { cwd: repo, encoding: 'utf8' }); assert.equal(result.status, 0, `v60.46 overlay fixture git ${args[0]}: ${result.stderr}`); return result.stdout.trim(); };
  run('init', '-q'); run('config', 'user.email', 'qa@example.invalid'); run('config', 'user.name', 'qa'); run('config', 'core.autocrlf', 'false');
  const write = (file, body) => { mkdirSync(join(repo, file, '..'), { recursive: true }); writeFileSync(join(repo, file), body); };
  const commit = (files) => { for (const [file, body] of Object.entries(files)) write(file, body); run('add', '-A'); run('commit', '-qm', Object.keys(files).join(',')); return run('rev-parse', 'HEAD'); };
  const publishSets = readFileSync(new URL('./lib/data-publish-sets.mjs', import.meta.url), 'utf8');
  const greenCode = commit({ 'version.json': '{"version":"v1.0"}\n', 'scripts/lib/data-publish-sets.mjs': publishSets, 'public-data/knowledge/a.json': '"green"\n', 'public-data/data.json': '"old"\n' });
  const redCode = commit({ 'public-data/knowledge/a.json': '"red"\n' });
  // An operations-status a producer of an older code wrote, browser-plane revision included (F3 stage 2: nothing reads it).
  const operations = `${JSON.stringify({ planes: { browser: { status: 'UNKNOWN', revision: 'v2.0' } } }, null, 2)}\n`;
  const dataCommit = commit({ 'public-data/data.json': '"new"\n', 'public-data/operations-status.json': operations });
  const cwd = process.cwd();
  process.chdir(repo);
  try { assert.equal(sourceCommitOf(dataCommit), redCode, 'v60.46 a commit that changes a generated knowledge file is a code commit'); } finally { process.chdir(cwd); }
  const built = spawnSync(process.execPath, [fileURLToPath(new URL('./build-data-overlay.mjs', import.meta.url)), '--root', repo, '--code-sha', greenCode, '--data-sha', dataCommit], { encoding: 'utf8' });
  assert.equal(built.status, 0, `v60.46 overlay build: ${built.stderr}`);
  assert.equal(readFileSync(join(repo, 'public-data/data.json'), 'utf8'), '"new"\n', 'v60.46 the overlay ships the refresh commit\'s data');
  assert.equal(readFileSync(join(repo, 'public-data/knowledge/a.json'), 'utf8'), '"green"\n', 'v60.46 the overlay keeps the code commit\'s generated knowledge files');
  assert.equal(readFileSync(join(repo, 'public-data/operations-status.json'), 'utf8'), operations, 'F3 stage 2: the overlay rewrites no file of the refresh commit (no revision restamp)');
}

// The attest guard used to hold its own copy of the generated-path list; the workflows must call the shared resolver/builder.
const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
const pages = readFileSync(new URL('../.github/workflows/pages-deploy.yml', import.meta.url), 'utf8');
assert.match(ci, /resolve-release-source\.mjs --sha "\$RELEASE_SHA" --wait-min 15 --github-output/, 'v59.94 release-source contract (SHA passed through env)');
assert.match(ci, /resolve-release-source\.mjs --sha "\$EXPECTED_SHA" --verify-code-sha "\$CODE_SHA"/, 'v59.78 release-source contract');
assert.match(ci, /if: needs\.preflight\.outputs\.release_mode == 'overlay'[\s\S]*?build-data-overlay\.mjs/, 'v59.78 release-source contract');
assert.match(pages, /if: steps\.release\.outputs\.code_sha != ''[\s\S]*?build-data-overlay\.mjs/, 'v59.78 release-source contract');
assert.match(pages, /AIO_CODE_SHA: \$\{\{ steps\.release\.outputs\.code_sha \}\}[\s\S]*?node scripts\/stage-v2-deployment\.mjs/);
// Check the actual v2 release document, including a refresh on a different code SHA.
for (const codeSha of ['', sha(2)]) {
  const out = mkdtempSync(join(tmpdir(), 'aio-v2-release-'));
  const put = (file, text) => writeFileSync(join(out, file), text);
  mkdirSync(join(out, 'assets'));
  put('assets/app.js', 'export {};');
  const font = 'assets/PretendardVariable-ab1_X-2.woff2';
  put(font, 'test font');
  put('index.html', '<div id="root"></div><script type="module" src="./assets/app.js"></script>');
  put('sw.js', 'self.skipWaiting();');
  const configRevision = JSON.parse(readFileSync(new URL('../version.json', import.meta.url))).version;
  put('public-config.json', JSON.stringify({ appRevision: configRevision }));
  const snapshot = { schemaVersion: 'v2.0', snapshotId: 'sample', krSession: null, usSession: '2026-01-02', publishedAt: '2026-01-03T00:00:00Z' };
  const dir = 'snapshots/sample/';
  mkdirSync(join(out, 'data', dir), { recursive: true });
  put('data/latest.json', JSON.stringify({ ...snapshot, manifestPath: dir + 'manifest.json' }));
  const files = {};
  for (const file of ['brief.json', 'history.json', 'screener-core.json', 'themes.json', 'library.json']) {
    const data = JSON.stringify({
      schemaVersion: snapshot.schemaVersion, asOf: snapshot.usSession,
      ...(['history.json', 'library.json'].includes(file) ? {} : { snapshotId: snapshot.snapshotId }),
      session: snapshot.usSession, krSession: snapshot.krSession, generatedAt: snapshot.publishedAt,
      series: {}, meta: {}, usThemes: [], krThemes: [], sectors: [], aiSupplyChain: [],
      indexCards: [], topCatalysts: [], calendarAhead: [], facts: [], batchAiSynthesis: {},
      modelVersion: 'fixture', funnel: {},
      atlas: { nodes: [], edges: [] }, principles: [], masters: [], glossary: [],
      marketRegime: { verdict: 'neutral' }, dates: [snapshot.usSession], rows: [{ market: 'US', asOf: snapshot.usSession }],
    });
    put('data/' + dir + file, data);
    files[file] = { path: dir + file, bytes: Buffer.byteLength(data), required: true,
      sha256: createHash('sha256').update(data).digest('hex') };
  }
  put('data/' + dir + 'manifest.json', JSON.stringify({ ...snapshot, files }));
  const proof = out + '.attestation.json';
  const attestation = {
    schemaVersion: 'aio-release-attestation.v1', runId: '3', testedSha: sha(5), site: 'aio-v2-' + 'a'.repeat(64) + '-1',
    appRevision: 'v' + JSON.parse(readFileSync(new URL('../v2/package.json', import.meta.url))).version,
    releaseMode: codeSha ? 'data-overlay' : 'direct', ...(codeSha ? { codeSha } : {}),
  };
  const stage = () => spawnSync(process.execPath, ['scripts/stage-v2-deployment.mjs', out, proof], {
    encoding: 'utf8', cwd: fileURLToPath(new URL('..', import.meta.url)),
    env: { ...process.env, V2_SITE: attestation.site, AIO_SOURCE_SHA: sha(5), AIO_CODE_SHA: codeSha, AIO_ATTESTATION_RUN_ID: '3', AIO_DEPLOYMENT_RUN_ID: '4' },
  });
  for (const change of [{ appRevision: 'v0' }, { testedSha: sha(9) }, { codeSha: sha(9) }, { runId: '9' }, { site: 'other' }]) {
    writeFileSync(proof, JSON.stringify({ ...attestation, ...change }));
    assert.match(stage().stderr, /differs from CI attestation/);
  }
  writeFileSync(proof, JSON.stringify(attestation));
  const staged = stage();
  assert.equal(staged.status, 0, staged.stderr);
  const deployment = JSON.parse(readFileSync(join(out, 'deployment.json'), 'utf8'));
  assert.equal(deployment.site, attestation.site);
  assert.equal(deployment.sourceSha, sha(5));
  assert.equal(deployment.releaseMode, codeSha ? 'data-overlay' : 'direct');
  assert.equal(deployment.codeSha, codeSha || undefined);
  const verify = () => verifyV2Pages(deployment, path => new Response(readFileSync(join(out, path))));
  await verify();
  assert.ok(deployment.bundle.files[font]);
  await assert.rejects(verifyV2Pages(deployment, path => new Response(
    path === font ? 'changed' : readFileSync(join(out, path))
  )), /Live release mismatch: assets\/PretendardVariable/);
  const response = path => new Response(readFileSync(join(out, path)));
  await assert.rejects(verifyV2Pages({ ...deployment, appRevision: 'v0' }, response), /app revision/);
  await assert.rejects(verifyV2Pages(deployment, () => new Response(null, { status: 404 })), /HTTP 404/);
  // Recompute all hashes to ensure the checks detect internally inconsistent builds.
  const manifestPath = 'data/' + dir + 'manifest.json';
  const invalid = async (change, pattern) => {
    const bad = structuredClone(deployment);
    const manifest = structuredClone({ ...snapshot, files });
    const overrides = new Map();
    const replace = (name, values) => {
      const path = 'data/' + dir + name;
      const bytes = Buffer.from(JSON.stringify({ ...JSON.parse(readFileSync(join(out, path))), ...values }));
      overrides.set(path, bytes);
      Object.assign(manifest.files[name], { sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length });
    };
    change(manifest, replace);
    const bytes = Buffer.from(JSON.stringify(manifest));
    overrides.set(manifestPath, bytes);
    bad.bundle.files[manifestPath] = createHash('sha256').update(bytes).digest('hex');
    await assert.rejects(verifyV2Pages(bad, path => new Response(overrides.get(path) ?? readFileSync(join(out, path)))), pattern);
  };
  await invalid(m => { m.krSession = '2026-01-05'; }, /identity mismatch/);
  await invalid(m => { delete m.files['library.json']; }, /Invalid snapshot path/);
  await invalid((_, set) => set('brief.json', { session: '2026-01-05' }), /Incomplete snapshot/);
  await invalid((_, set) => set('screener-core.json', { snapshotId: undefined }), /Incomplete snapshot/);
  await invalid((_, set) => set('themes.json', { snapshotId: 'other' }), /Incomplete snapshot/);
  await invalid((_, set) => set('history.json', { schemaVersion: 'v1' }), /Incomplete snapshot/);
  await invalid((_, set) => set('history.json', { series: undefined }), /Incomplete snapshot/);
  await invalid((_, set) => set('themes.json', { krThemes: undefined }), /Incomplete snapshot/);
  await invalid((_, set) => set('library.json', { atlas: null }), /Incomplete snapshot/);
  await invalid((_, set) => set('library.json', { atlas: {} }), /Incomplete snapshot/);
  await invalid((_, set) => set('brief.json', { facts: undefined }), /Incomplete snapshot/);
  await invalid((_, set) => set('screener-core.json', { modelVersion: undefined }), /Incomplete snapshot/);
  put('assets/app.js', 'unexpected');
  await assert.rejects(verify, /Live release mismatch/);
  unlinkSync(join(out, 'deployment.json'));
  put('telegram-observed.json', '{}');
  assert.match(stage().stderr, /Unexpected Pages file/);
}
// Codex review on PR #161: the preflight validates the overlay tree too, with the code commit's own dependencies.
const preflightJob = ci.slice(ci.indexOf('  preflight:'), ci.indexOf('\n  contracts:'));
assert.match(preflightJob, /resolve-release-source\.mjs[\s\S]*?if: steps\.release-source\.outputs\.release_mode == 'overlay'[\s\S]*?build-data-overlay\.mjs[\s\S]*?npm ci[\s\S]*?qa-runner\.mjs --group preflight/, 'v59.78 preflight runs on the overlay tree, after the resolver and before npm ci');
// The Pages hand-off must outlast the reduced CI's wait for push CI (15 min) plus the run itself.
for (const file of ['refresh-data.yml', 'refresh-screener.yml']) {
  const text = readFileSync(new URL(`../.github/workflows/${file}`, import.meta.url), 'utf8');
  const waits = [...text.matchAll(/ensure-live-convergence\.mjs --await-sha [^\n]*--timeout-min (\d+)/g)].map((match) => Number(match[1]));
  assert.ok(waits.length > 0 && waits.every((minutes) => minutes >= 30), `v59.78 ${file} converge waits at least 30 min (${waits.join(',')})`);
}
assert.ok(!/':\(exclude\)public-data'/.test(ci), 'v59.78 the generated path list lives in scripts/lib/data-publish-sets.mjs only');

// Every gate the data watchdog runs keeps it red on failure: it holds no repository-upkeep gate.
assert.equal(failureBlocks({ id: 'external-pipeline' }, 'source'), true, 'v59.78 live-data gates keep the watchdog red');

console.log('release source contract PASS: direct, treesame, wait, overlay, refuse decisions; overlay keeps refresh files byte-for-byte; workflow wiring; preflight overlay; converge budget; watchdog gates block');
