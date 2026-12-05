import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { ciReleaseTrust, isTrustedDeploymentRun, readZipEntry } from '../../scripts/deployment-provenance.mjs';

const [zipPath, output, capturedReport, codeBaselineReport] = process.argv.slice(2);
assert.ok(zipPath && output, 'usage: node <script> <attestation zip> <output> [recorded capture] [code baseline]');
const repo = 'ysnle/aio-screener';
const base = 'https://ysnle.github.io/aio-screener/';
const api = `https://api.github.com/repos/${repo}/`;
const digest = (data) => createHash('sha256').update(data).digest('hex');
const localZip = readFileSync(zipPath);
const proof = JSON.parse(readZipEntry(localZip, 'aio-release-attestation.json'));

if (capturedReport) {
  const stored = JSON.parse(readFileSync(capturedReport));
  const { before, sameDeployment, observers, bundled, published } = stored;
  const discover = (id) => {
    const run = observers.find((entry) => entry.id === id);
    assert.ok(run, `missing run ${id}`);
    return { id: run.id, name: run.name, event: run.event, status: run.status, conclusion: run.conclusion,
      head_sha: run.headSha, head_branch: run.branch, head_repository: { full_name: run.repo } };
  };
  const ci = ciReleaseTrust({ run: discover(before.attestationRunId), runId: before.attestationRunId, repository: repo,
    attestation: proof, deployedSha: before.sourceSha });
  const pages = isTrustedDeploymentRun(discover(before.deploymentRunId), { repository: repo, name: 'Deploy GitHub Pages',
    sha: before.sourceSha, runId: before.deploymentRunId });
  const scope = { appRevision: proof.appRevision === before.appRevision, releaseMode: proof.releaseMode === before.releaseMode,
    codeSha: (proof.codeSha || null) === (before.codeSha || null) };
  const codeBaseline = codeBaselineReport ? JSON.parse(readFileSync(codeBaselineReport)) : null;
  if (codeBaseline) assert.equal(codeBaseline.chosen?.codeSha, before.sourceSha);
  const report = { sourceSha: before.sourceSha, deploymentRunId: before.deploymentRunId, proof, zipDigest: digest(localZip), ci, pages, scope, codeBaseline,
    sameDeployment, bundleCount: bundled.length, bundleMatching: bundled.filter(({ match }) => match).length,
    manifestMatchingGit: published.filter(({ match }) => match).length, manifestCount: published.length };
  writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
  assert.ok(ci.trusted && pages && sameDeployment && Object.values(scope).every(Boolean));
  assert.equal(report.bundleMatching, report.bundleCount);
  assert.equal(report.manifestMatchingGit, report.manifestCount);
  console.log(JSON.stringify({ pairedProof: proof.runId, deployment: before.deploymentRunId, bundleCount: report.bundleCount, manifestCount: report.manifestCount }));
  process.exit(0);
}

async function get(path, root = base) {
  const url = new URL(path, root);
  const response = await fetch(url, { headers: { 'cache-control': 'no-cache', 'user-agent': 'AIO-release-audit' }, signal: AbortSignal.timeout(20_000) });
  const body = Buffer.from(await response.arrayBuffer());
  return { status: response.status, body, etag: response.headers.get('etag'), date: response.headers.get('date') };
}
async function json(path, root = base) {
  const response = await get(path, root);
  return { ...response, body: JSON.parse(response.body) };
}
async function limited(values, concurrency, task) {
  let next = 0;
  const output = [];
  await Promise.all(Array.from({ length: concurrency }, async () => {
    while (next < values.length) {
      const i = next++;
      try { output[i] = await task(values[i]); } catch (error) { output[i] = { path: values[i], error: String(error) }; }
    }
  }));
  return output;
}
const runShape = ({ id, name, event, head_sha, status, conclusion, head_branch, head_repository, html_url }) =>
  ({ id, name, event, headSha: head_sha, status, conclusion, branch: head_branch, repo: head_repository?.full_name, html_url });
const before = await json(`deployment.json?audit=${Date.now()}`);
assert.equal(before.status, 200);
const live = before.body;
const assets = Object.entries(live.bundle.files);
const producerFiles = ['public-config.json', 'version.json', 'public-data/data.json', 'public-data/history.json', 'public-data/event-briefs.json',
  'public-data/screener.json', 'public-data/market-snapshot.json', 'public-data/macro-history.json', 'public-data/reconciliation-status.json', 'public-data/operations-status.json'];

const [bundled, published, observers] = await Promise.all([
  limited(assets, 6, async ([path, expected]) => {
    const { status, body } = await get(path);
    const sha = digest(body);
    return { path, status, bytes: body.length, sha, match: sha === expected };
  }),
  limited(producerFiles, 3, async (path) => {
    const { status, body } = await get(path);
    const sha = digest(body);
    const ref = path.startsWith('public-data/') ? live.sourceSha : live.codeSha || live.sourceSha;
    const git = spawnSync('git', ['show', `${ref}:${path}`], { maxBuffer: 40_000_000 });
    const gitDigest = git.status === 0 ? digest(git.stdout) : null;
    return { path, status, sha, bytes: body.length, gitRef: ref, gitDigest, match: gitDigest === sha };
  }),
  Promise.all([...new Set([Number(proof.runId), live.attestationRunId, live.deploymentRunId])].map(async (runId) => {
    const { status, body } = await json(`actions/runs/${runId}`, api);
    return { status, ...runShape(body) };
  })),
]);
const after = await json(`deployment.json?audit=${Date.now()}`);
const display = ({ bundle, ...data }) => ({ ...data, bundle: { fileCount: Object.keys(bundle?.files || {}).length, bootModules: bundle?.bootModules?.length } });
const result = { proof, zipDigest: digest(localZip), observedAt: new Date().toISOString(), before: display(live), after: display(after.body),
  sameDeployment: live.deploymentRunId === after.body.deploymentRunId && live.sourceSha === after.body.sourceSha, observers, bundled, published };
writeFileSync(output, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify({ source: live.sourceSha, run: live.deploymentRunId, proofRun: proof.runId, sameDeployment: result.sameDeployment,
  bundled: bundled.length, match: bundled.filter(({ match }) => match).length, published: published.filter(({ match }) => match).length, output }));
