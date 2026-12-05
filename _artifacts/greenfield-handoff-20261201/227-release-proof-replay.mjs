import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [revision, output] = process.argv.slice(2);
assert.ok(revision && output, 'usage: node <script> <source revision> <output>');
const dir = mkdtempSync(join(tmpdir(), 'aio-release-audit-'));
const source = join(dir, 'source');
const checkout = join(dir, 'checkout');
function run(command, args, cwd = process.cwd(), env = process.env) {
  const r = spawnSync(command, args, { cwd, env, encoding: 'utf8', maxBuffer: 16_000_000 });
  return { status: r.status, stdout: r.stdout?.trim() || '', stderr: r.stderr?.trim() || '' };
}
function write(root, path, value) {
  const target = join(root, path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, value);
}
function requireOk(r) { assert.equal(r.status, 0, r.stderr); return r.stdout; }
for (const file of ['scripts/build-data-overlay.mjs', 'scripts/resolve-release-source.mjs', 'scripts/ensure-live-convergence.mjs',
  'scripts/lib/http-fetch.mjs', 'scripts/lib/data-publish-sets.mjs', 'scripts/deployment-provenance.mjs', '.github/workflows/pages-deploy.yml']) {
  const r = spawnSync('git', ['show', `${revision}:${file}`], { maxBuffer: 16_000_000 });
  assert.equal(r.status, 0, `${file}: ${r.stderr?.toString()}`);
  write(source, file, r.stdout);
}
const at = (p) => pathToFileURL(join(source, p)).href;
const { decideReleaseSource, sourceCommitOf, firstParentChain } = await import(at('scripts/resolve-release-source.mjs'));
const { ciReleaseTrust, runAttestedReleaseRule } = await import(at('scripts/deployment-provenance.mjs'));
const { PRODUCER_WRITTEN_PATHS, DATA_PUBLISH_SETS } = await import(at('scripts/lib/data-publish-sets.mjs'));

mkdirSync(checkout, { recursive: true });
const git = (...args) => requireOk(run('git', args, checkout));
git('init', '-q'); git('config', 'user.name', 'Audit fixture'); git('config', 'user.email', 'fixture@example.invalid');
git('config', 'core.autocrlf', 'false');
function commit(message, files) {
  for (const [p, b] of Object.entries(files)) write(checkout, p, b);
  git('add', '-A'); git('commit', '-qm', message);
  return git('rev-parse', 'HEAD');
}
const ops = (version, state) => JSON.stringify({ appRevision: version, planes: { browser: { revision: version } }, state });
const green = commit('green code', { 'version.json': '{"version":"v1.0"}', 'src/app.js': 'export const release = 1;',
  'public-data/knowledge/a.json': '"green knowledge"', 'public-data/event-briefs.json': '{"release":"A"}',
  'public-data/market-snapshot-status.json': '{"state":"older present"}',
  'public-data/operations-status.json': ops('v1.0', 'A'),
  'scripts/lib/data-publish-sets.mjs': readFileSync(join(source, 'scripts/lib/data-publish-sets.mjs')) });
const red = commit('untested new site code', { 'version.json': '{"version":"v2.0"}', 'src/app.js': 'export const release = 2;',
  'public-data/knowledge/a.json': '"untested new knowledge"' });
const previous = commit('data refresh B', { 'public-data/event-briefs.json': '{"release":"B"}' });
git('rm', '-q', 'public-data/market-snapshot-status.json');
const refresh = commit('data refresh C', { 'public-data/event-briefs.json': '{"release":"C"}', 'public-data/operations-status.json': ops('v2.0', 'C') });
let chain, sourceSha;
const original = process.cwd();
process.chdir(checkout);
try { chain = firstParentChain(refresh); sourceSha = sourceCommitOf(refresh); } finally { process.chdir(original); }
assert.equal(sourceSha, red);

const ok = { status: 'completed', conclusion: 'success' };
const fail = { status: 'completed', conclusion: 'failure' };
const active = { status: 'in_progress', conclusion: null };
const modes = [
  ['treesame successful push', { [previous]: [ok] }],
  ['new code still running', { [red]: [active], [green]: [ok] }],
  ['red new code with green ancestor', { [red]: [fail], [green]: [ok] }],
  ['no discovery result', {}],
  ['only older page would contain the same green ancestor', { [red]: [fail] }]
].map(([name, runs]) => ({ name, ...decideReleaseSource({ chain, sourceSha, pushRuns: (sha) => runs[sha] || [] }) }));
assert.deepEqual(modes.map(({ mode }) => mode), ['direct', 'wait', 'overlay', 'refuse', 'refuse']);

const overlayReport = join(dir, 'overlay.json');
requireOk(run(process.execPath, [join(source, 'scripts/build-data-overlay.mjs'), '--root', checkout, '--code-sha', green, '--data-sha', refresh, '--report', overlayReport]));
const overlay = { report: JSON.parse(readFileSync(overlayReport)), app: readFileSync(join(checkout, 'src/app.js'), 'utf8'),
  brief: JSON.parse(readFileSync(join(checkout, 'public-data/event-briefs.json'))),
  knowledge: JSON.parse(readFileSync(join(checkout, 'public-data/knowledge/a.json'))),
  ops: JSON.parse(readFileSync(join(checkout, 'public-data/operations-status.json'))),
  indexOps: JSON.parse(git('show', ':public-data/operations-status.json')),
  removedOptionalOnDisk: !existsSync(join(checkout, 'public-data/market-snapshot-status.json')),
  optionalStillInIndex: run('git', ['ls-files', '--', 'public-data/market-snapshot-status.json'], checkout).stdout !== '',
  head: git('rev-parse', 'HEAD') };
assert.equal(overlay.brief.release, 'C');
assert.equal(overlay.knowledge, 'green knowledge');
assert.equal(overlay.ops.appRevision, 'v1.0');
assert.equal(overlay.indexOps.appRevision, 'v2.0');
assert.equal(overlay.removedOptionalOnDisk, true);
assert.equal(overlay.optionalStillInIndex, true);

const repo = 'fixture-org/fixture-repo';
const runId = 701;
const row = (head_sha) => ({ id: runId, name: 'CI', head_branch: 'main', head_repository: { full_name: repo }, event: 'workflow_dispatch',
  status: 'completed', conclusion: 'success', head_sha });
const attestation = { schemaVersion: 'aio-release-attestation.v1', testedSha: refresh, appRevision: 'v1.0',
  releaseMode: 'data-overlay', codeSha: green, repository: repo, runId };
const validation = [
  ['matching overlay and different dispatch head', attestation, refresh],
  ['other deployed data commit', attestation, previous],
  ['same attested data with another overlay base', { ...attestation, codeSha: red }, refresh],
  ['mode or code digest is absent from CI trust inputs', { ...attestation, releaseMode: 'direct', codeSha: undefined }, refresh],
].map(([name, proof, deployedSha]) => ({ name, explicit: runAttestedReleaseRule({ attestation: proof, runId, repository: repo,
  ciEvent: 'workflow_dispatch', ciHeadSha: red, explicitSha: deployedSha }),
  watchdog: ciReleaseTrust({ run: row(red), runId, repository: repo, attestation: proof, deployedSha }) }));
assert.deepEqual(validation.map(({ watchdog }) => watchdog.trusted), [true, false, true, true], JSON.stringify(validation));

// The production CLI runs with an in-process API stub and dry-run enabled. It never makes a network request.
const stub = join(dir, 'mock-api.mjs');
writeFileSync(stub, `
const fs = await import('node:fs');
const { mode, repo, refresh, green, runId, log } = JSON.parse(process.env.AIO_FIXTURE_CONTROL);
const requests = [];
process.on('exit', () => fs.writeFileSync(log, JSON.stringify(requests)));
globalThis.fetch = async (input, init) => {
  const u = new URL(input);
  requests.push({ url: u.pathname + u.search, method: init?.method || 'GET' });
  if (init?.method && init.method !== 'GET') throw Error('test only accepts reads');
  const ci = { id: runId, head_sha: mode === 'different-head' ? green : refresh, status: 'completed', conclusion: 'success' };
  if (u.hostname === 'fixture.invalid') return Response.json({ sourceSha: mode === 'matched' ? refresh : green });
  if (u.hostname !== 'api.github.com') throw Error('unexpected host');
  if (u.pathname === '/repos/'+repo+'/actions/workflows/ci.yml/runs') {
    const filter = u.searchParams.get('head_sha');
    return Response.json({ workflow_runs: filter && ci.head_sha !== filter ? [] : [ci] });
  }
  if (u.pathname.endsWith('/artifacts')) return Response.json({ artifacts: [{ name: 'aio-release-attestation', expired: false }] });
  throw Error('unexpected read '+u.pathname);
};
`);
const convergence = ['matched', 'different-head', 'matched-head-but-other-proof'].map((mode) => {
  const log = join(dir, `${mode}.json`);
  const control = JSON.stringify({ mode, repo, refresh, green, runId, log });
  const r = run(process.execPath, ['--import', pathToFileURL(stub).href, join(source, 'scripts/ensure-live-convergence.mjs'), '--dry-run', '--json', '--await-sha', refresh,
    '--timeout-min', '0.005', '--poll-ms', '10'], source, { ...process.env, GH_TOKEN: 'fixture-only', GITHUB_REPOSITORY: repo,
    AIO_LIVE_BASE: 'https://fixture.invalid', AIO_FIXTURE_CONTROL: control });
  return { mode, report: JSON.parse(requireOk(r)), reads: JSON.parse(readFileSync(log)),
    proofTestedSha: mode === 'matched-head-but-other-proof' ? previous : refresh };
});
assert.deepEqual(convergence.map(({ report }) => report.status), ['CONVERGED', 'AWAITING_CI_ATTESTATION', 'DISPATCHED_DEPLOY']);

const result = { revision, chain, sourceSha, modes, paths: { generated: PRODUCER_WRITTEN_PATHS.length,
  sets: Object.entries(DATA_PUBLISH_SETS).map(([name, set]) => ({ name, required: set.required.length, optional: set.optional.length })) },
  overlay, validation, convergence };
writeFileSync(resolve(output), `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify({ decisions: modes.length, attestationCases: validation.length, convergenceCases: convergence.length, output }));
