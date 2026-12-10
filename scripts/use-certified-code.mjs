#!/usr/bin/env node
// 2026-12-10: a producing workflow checks out main and ran whatever code was there. The site and the data CI do not:
// when the newest code commit's full push CI is red, a data commit ships on the last code that passed (the overlay of
// resolve-release-source.mjs / build-data-overlay.mjs) and its gates come from that code. So red code wrote the data and
// older code judged it. On 12/04 (03:52-05:46Z, 11 data CI runs) and 12/10 (06:28-07:53Z, 7 runs) the red commit had
// changed a data shape, every data commit failed CI, converge answered UNATTESTED_REVISION and the live data stood still
// until a person pushed green code.
//
// Rule: code that has not passed full push CI neither ships nor produces. This step runs first in a producing job. When
// the newest push CI run on main settled red, the working tree's code is replaced with the newest code that passed; the
// data stays at main HEAD, and the commit still goes to main with public-data/ only (publish-data-commit.mjs stages its
// set's paths). While that push CI is still running, or when it passed, the checkout is left alone.
//
// The replaced files are hidden from the index (skip-worktree; files only the passed code has go to .git/info/exclude),
// because the candidate check hashes `git diff HEAD` plus untracked files and the commit must equal that candidate.
// `.github/` is left at HEAD: the running workflow file is HEAD's in any case.
//
// Any failure here leaves the checkout as it was and exits 0: producing on the checked-out code is what happened
// before, and a refresh must not stop because this step could not decide.
//
//   node scripts/use-certified-code.mjs [--github-output]
import { spawnSync } from 'node:child_process';
import { appendFileSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { PRODUCER_WRITTEN_PATHS } from './lib/data-publish-sets.mjs';
import { fetchJsonWithDeadline } from './lib/http-fetch.mjs';

const SETTLED_RED = new Set(['failure', 'timed_out', 'startup_failure']);

/**
 * Pure decision. `runs` are the main push CI runs, newest first ({ head_sha, status, conclusion }).
 * Returns { mode: 'head' | 'certified', codeSha, reason }.
 */
export function decideProducerCode(runs) {
  const latest = (runs || [])[0];
  if (!latest) return { mode: 'head', codeSha: null, reason: 'no push CI run is listed' };
  if (latest.status !== 'completed') return { mode: 'head', codeSha: null, reason: `push CI for ${String(latest.head_sha).slice(0, 12)} is still running` };
  if (!SETTLED_RED.has(latest.conclusion)) return { mode: 'head', codeSha: null, reason: `push CI for ${String(latest.head_sha).slice(0, 12)} ended ${latest.conclusion}` };
  const passed = runs.find((run) => run.status === 'completed' && run.conclusion === 'success' && /^[0-9a-f]{40}$/.test(run.head_sha || ''));
  if (!passed) return { mode: 'head', codeSha: null, reason: `push CI for ${String(latest.head_sha).slice(0, 12)} is red and no passed run is listed` };
  return { mode: 'certified', codeSha: passed.head_sha, reason: `push CI for ${String(latest.head_sha).slice(0, 12)} is red; producing on ${passed.head_sha.slice(0, 12)}, the newest code that passed` };
}

const git = (root, args, input) => {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, input });
  if (result.status !== 0) throw new Error(`git ${args.slice(0, 4).join(' ')} failed: ${String(result.stderr || '').trim().slice(0, 300)}`);
  return result.stdout;
};

/**
 * Replaces the working tree's code with `codeSha`'s and hides the replaced files from the index.
 * Returns { changed, removed, added } counts. `dataPaths` stay at HEAD.
 */
export function applyCertifiedCode(root, codeSha, dataPaths = PRODUCER_WRITTEN_PATHS) {
  if (spawnSync('git', ['cat-file', '-e', `${codeSha}^{commit}`], { cwd: root }).status !== 0) git(root, ['fetch', '--no-tags', '--depth=1', 'origin', codeSha]);
  const exclude = [...dataPaths, '.github'].map((path) => `:(exclude)${path}`);
  const rows = git(root, ['diff', '--no-renames', '--name-status', '-z', 'HEAD', codeSha, '--', '.', ...exclude]).split('\0').filter(Boolean);
  const changed = [], removed = [], added = [];
  for (let index = 0; index + 1 < rows.length; index += 2) {
    const status = rows[index], path = rows[index + 1];
    if (status === 'A') added.push(path); else if (status === 'D') removed.push(path); else changed.push(path);
  }
  // Hide first: a file that is already skip-worktree would otherwise make the restore below a no-op for it.
  const tracked = [...changed, ...removed];
  if (tracked.length) git(root, ['update-index', '--no-skip-worktree', '-z', '--stdin'], tracked.join('\0'));
  for (const path of [...changed, ...added]) {
    const blob = spawnSync('git', ['show', `${codeSha}:${path}`], { cwd: root, maxBuffer: 256 * 1024 * 1024 });
    if (blob.status !== 0) throw new Error(`cannot read ${path} at ${codeSha.slice(0, 12)}`);
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), blob.stdout);
  }
  for (const path of removed) rmSync(join(root, path), { force: true });
  if (tracked.length) git(root, ['update-index', '--skip-worktree', '-z', '--stdin'], tracked.join('\0'));
  if (added.length) {
    const infoExclude = join(root, git(root, ['rev-parse', '--git-path', 'info/exclude']).trim());
    mkdirSync(dirname(infoExclude), { recursive: true });
    appendFileSync(infoExclude, `\n# use-certified-code.mjs: files only ${codeSha.slice(0, 12)} has\n${added.map((path) => `/${path}`).join('\n')}\n`);
  }
  return { changed: changed.length, removed: removed.length, added: added.length };
}

async function listMainPushRuns(repository, token) {
  const body = await fetchJsonWithDeadline(`https://api.github.com/repos/${repository}/actions/workflows/ci.yml/runs?branch=main&event=push&per_page=50`, {
    timeoutMs: 20000,
    statusMessage: (status) => `GitHub push CI listing HTTP ${status}`,
    init: { headers: { accept: 'application/vnd.github+json', authorization: `Bearer ${token}`, 'x-github-api-version': '2022-11-28' } }
  });
  return (body.workflow_runs || []).map((run) => ({ head_sha: run.head_sha, status: run.status, conclusion: run.conclusion }));
}

const entry = process.argv[1] ? process.argv[1].replace(/\\/g, '/') : '';
if (entry.endsWith('scripts/use-certified-code.mjs')) {
  const output = (key, value) => { if (process.argv.includes('--github-output') && process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${key}=${value}\n`); };
  try {
    const token = process.env.GH_TOKEN || process.env.GITHUB_TOKEN;
    const repository = process.env.GITHUB_REPOSITORY;
    if (!token || !repository) throw new Error('GH_TOKEN and GITHUB_REPOSITORY are required');
    const decision = decideProducerCode(await listMainPushRuns(repository, token));
    console.log(`[producer-code] ${decision.mode}: ${decision.reason}`);
    if (decision.mode === 'certified') {
      const counts = applyCertifiedCode(process.cwd(), decision.codeSha);
      console.log(`::warning::producing on certified code ${decision.codeSha.slice(0, 12)} (${counts.changed} changed, ${counts.removed} removed, ${counts.added} added): ${decision.reason}`);
      output('producer_code_sha', decision.codeSha);
    }
    output('producer_code_mode', decision.mode);
  } catch (error) {
    console.log(`::warning::[producer-code] could not decide (${error.message}); producing on the checked-out code`);
    output('producer_code_mode', 'head');
  }
}
