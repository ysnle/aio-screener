#!/usr/bin/env node
// After merging main into a release branch, two code-state files have had to be fixed by hand:
//   1. public-data/operations-status.json appRevision and planes.browser.revision must equal version.json's version
//      (a data commit on main rewrites the file with main's version; ci-version-check fails on the merge).
//   2. architecture/browser-data-fixture.json must list exactly the files the Pages deploy ships at its pinned commit;
//      when the merge changes PAGES_DATA_EXCLUDES (scripts/lib/pages-bundle-config.mjs) the same commit is re-pinned.
//
//   node scripts/post-merge-align.mjs --check   exit 1 and list each mismatch
//   node scripts/post-merge-align.mjs --write   fix both (re-pins the sha already recorded; never moves the pin)
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CliArgsError, parseCliArgs } from './lib/cli-args.mjs';
import { isDeployed, MANIFEST, readManifest } from './browser-data-fixture.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const OPERATIONS = 'public-data/operations-status.json';
const USAGE = 'usage: node scripts/post-merge-align.mjs --check | --write';

function readJson(rel) {
  return JSON.parse(readFileSync(join(root, rel), 'utf8'));
}

function operationsMismatches(version) {
  const status = readJson(OPERATIONS);
  const out = [];
  if (status.appRevision !== version) out.push(`${OPERATIONS} appRevision ${status.appRevision} != ${version}`);
  if (status.planes?.browser?.revision !== version) out.push(`${OPERATIONS} planes.browser.revision ${status.planes?.browser?.revision} != ${version}`);
  return out;
}

function alignOperations(version) {
  const status = readJson(OPERATIONS);
  if (!status.planes?.browser) throw new Error(`${OPERATIONS} has no planes.browser block`);
  status.appRevision = version;
  status.planes.browser.revision = version;
  writeFileSync(join(root, OPERATIONS), `${JSON.stringify(status, null, 2)}\n`);
}

// The pinned commit's deployed public-data files under today's PAGES_DATA_EXCLUDES, compared with the manifest's list.
function fixtureMismatches() {
  const manifest = readManifest();
  const sha = String(manifest.sha || '');
  if (!/^[0-9a-f]{40}$/.test(sha)) return { sha, problems: [`${MANIFEST} sha is not a full commit id: ${sha}`] };
  if (spawnSync('git', ['cat-file', '-e', `${sha}^{commit}`], { cwd: root }).status !== 0) {
    return { sha, problems: [`${MANIFEST} pinned commit ${sha} is not in this clone (git fetch --no-tags --depth=1 origin ${sha})`] };
  }
  const listed = spawnSync('git', ['ls-tree', '-r', '-z', '--full-tree', sha, '--', 'public-data'], { cwd: root, encoding: 'utf8', maxBuffer: 1 << 28 });
  if (listed.status !== 0) return { sha, problems: [`git ls-tree ${sha} failed: ${String(listed.stderr).trim()}`] };
  const tree = new Map();
  for (const line of listed.stdout.split('\0').filter(Boolean)) {
    const [meta, path] = line.split('\t');
    const [, type, blob] = meta.split(' ');
    if (type === 'blob' && isDeployed(path.slice('public-data/'.length))) tree.set(path, blob);
  }
  const files = manifest.files || {};
  const missing = [...tree.keys()].filter((path) => !files[path]);
  const extra = Object.keys(files).filter((path) => !tree.has(path));
  const wrong = Object.keys(files).filter((path) => tree.has(path) && tree.get(path) !== files[path].blob);
  const problems = [];
  const sample = (list) => `${list.slice(0, 5).join(', ')}${list.length > 5 ? ` (+${list.length - 5})` : ''}`;
  if (missing.length) problems.push(`${MANIFEST} lacks ${missing.length} deployed file(s) at ${sha.slice(0, 12)}: ${sample(missing)}`);
  if (extra.length) problems.push(`${MANIFEST} lists ${extra.length} file(s) the deploy no longer ships: ${sample(extra)}`);
  if (wrong.length) problems.push(`${MANIFEST} has ${wrong.length} blob id(s) that differ from ${sha.slice(0, 12)}: ${sample(wrong)}`);
  if (manifest.fileCount !== Object.keys(files).length) problems.push(`${MANIFEST} fileCount ${manifest.fileCount} != ${Object.keys(files).length} listed`);
  return { sha, problems };
}

function repin(sha) {
  const result = spawnSync(process.execPath, [join(root, 'scripts', 'browser-data-fixture.mjs'), 'pin', '--sha', sha], { cwd: root, encoding: 'utf8' });
  process.stdout.write(result.stdout || '');
  process.stderr.write(result.stderr || '');
  if (result.status !== 0) throw new Error(`browser-data-fixture pin --sha ${sha} exited ${result.status}`);
}

function main(argv) {
  let args;
  try {
    args = parseCliArgs(argv, { usage: USAGE, flags: ['--check', '--write'], positional: { max: 0 } });
  } catch (error) {
    if (error instanceof CliArgsError) { console.error(error.message); return 2; }
    throw error;
  }
  if (args.help) { console.log(USAGE); return 0; }
  const write = args.flags.has('--write');
  if (write === args.flags.has('--check')) { console.error(USAGE); return 2; }
  const version = readJson('version.json').version;
  if (!/^v\d+(\.\d{2})?$/.test(String(version))) { console.error(`version.json version is not a release id: ${version}`); return 1; }

  const operations = operationsMismatches(version);
  const fixture = fixtureMismatches();
  const mismatches = [...operations, ...fixture.problems];
  if (!write) {
    if (!mismatches.length) { console.log(`post-merge-align OK: ${OPERATIONS} revisions = ${version}; ${MANIFEST} matches the deploy list at ${fixture.sha.slice(0, 12)}`); return 0; }
    console.error(`post-merge-align: ${mismatches.length} mismatch(es)`);
    mismatches.forEach((line) => console.error(`  ${line}`));
    console.error('fix with: node scripts/post-merge-align.mjs --write');
    return 1;
  }
  if (operations.length) { alignOperations(version); console.log(`aligned ${OPERATIONS} appRevision and planes.browser.revision to ${version}`); }
  // A pinned commit missing from the clone cannot be re-pinned here; the fetch is the caller's step.
  if (fixture.problems.length) repin(fixture.sha);
  const left = [...operationsMismatches(version), ...fixtureMismatches().problems];
  if (left.length) { console.error('post-merge-align: still mismatched after --write'); left.forEach((line) => console.error(`  ${line}`)); return 1; }
  console.log(mismatches.length ? `post-merge-align: fixed ${mismatches.length} mismatch(es)` : 'post-merge-align: nothing to fix');
  return 0;
}

process.exitCode = main(process.argv.slice(2));
