#!/usr/bin/env node
// v59.85 (data-automation redesign): the shared data publisher, driven against a throwaway bare remote, and the wiring
// that makes it the only commit path. Behaviour, not workflow text: each case builds a real race, conflict or
// timestamp-only rewrite and checks what reached the remote, what the runner's worktree looks like afterwards and which
// dispatches were asked for.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { publish } from './publish-data-commit.mjs';
import { DATA_PUBLISH_SETS, outsideDataRoot, publishSetPaths, publishSetsForWorkflow, workflowPublishes } from './lib/data-publish-sets.mjs';
import { ARTIFACT_FRESHNESS, freshnessLedgerPath } from '../src/data/contracts/artifact-freshness.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const failures = [];
const check = (label, ok, detail = '') => { if (!ok) failures.push(`${label}${detail ? `: ${detail}` : ''}`); };
const run = (cwd, cmd, args) => {
  const result = spawnSync(cmd, args, { cwd, encoding: 'utf8' });
  if (result.status !== 0) throw new Error(`${cmd} ${args.join(' ')} in ${cwd}: ${result.stderr}`);
  return result.stdout.trim();
};
const git = (cwd, ...args) => run(cwd, 'git', args);

// ---------- 1. Behaviour against a bare remote ----------
const tmp = mkdtempSync(join(tmpdir(), 'aio-publish-'));
const remote = join(tmp, 'remote.git');
const ghLog = join(tmp, 'gh.log');
const ghBin = join(tmp, 'gh.mjs');
writeFileSync(ghBin, `import { appendFileSync } from 'node:fs';\nappendFileSync(${JSON.stringify(ghLog)}, process.argv.slice(2).join(' ') + '\\n');\n`);
const outFile = join(tmp, 'github-output');
const savedEnv = { ...process.env };
const savedCwd = process.cwd();
// Release hooks use Bash on Actions. A Windows checkout can have Git's commands
// on PATH without the Bash executable that ships alongside Git's own shell.
if (process.platform === 'win32') {
  const gitShellDir = dirname(git(root, 'var', 'GIT_SHELL_PATH'));
  process.env.PATH = [gitShellDir, process.env.PATH].join(delimiter);
}
Object.assign(process.env, { AIO_PUBLISH_GH: ghBin, AIO_PUBLISH_SLEEP_MS: '0', AIO_PUBLISH_NOW: '2026-11-08T15:00:00Z', GITHUB_OUTPUT: outFile,
  GIT_AUTHOR_NAME: 'fixture', GIT_AUTHOR_EMAIL: 'f@x', GIT_COMMITTER_NAME: 'fixture', GIT_COMMITTER_EMAIL: 'f@x',
  // The fixture repositories compare file bytes; a machine with core.autocrlf=true would rewrite LF as CRLF when the
  // autostash is re-applied.
  GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'core.autocrlf', GIT_CONFIG_VALUE_0: 'false' });

const SETS = {
  data: { workflow: 'fixture.yml', message: 'data: fixture', candidateFile: null, required: ['public-data/a.json'], optional: ['public-data/b.json', 'public-data/missing.json'],
    timestampOnly: { 'public-data/b.json': ['generatedAt'] }, afterStage: [], beforeCommit: [], verifyCommit: ['test ! -e public-data/poison'],
    onRebaseFail: 'collision', collision: { workflow: 'fixture.yml', inputs: { trigger: 'scheduler' } }, ciOrigin: 'fixture' },
  held: { workflow: 'fixture.yml', message: 'data: held', candidateFile: null, required: [], optional: ['public-data/b.json'], timestampOnly: {},
    holdVolatile: { 'public-data/b.json': { minutes: 55, clock: 'generatedAt', strip: ({ generatedAt, live, ...rest }) => rest } },
    afterStage: [], beforeCommit: [], verifyCommit: [], onRebaseFail: 'fail', collision: null, ciOrigin: null },
  strict: { workflow: 'fixture.yml', message: 'data: strict', candidateFile: null, required: [], optional: ['public-data/a.json'], timestampOnly: {},
    afterStage: [], beforeCommit: [], verifyCommit: [], onRebaseFail: 'fail', collision: null, ciOrigin: null },
  outside: { workflow: 'fixture.yml', message: 'data: outside', candidateFile: null, required: [], optional: ['public-data/a.json', 'notes.txt'], timestampOnly: {},
    afterStage: [], beforeCommit: [], verifyCommit: [], onRebaseFail: 'fail', collision: null, ciOrigin: null },
  sneak: { workflow: 'fixture.yml', message: 'data: sneak', candidateFile: null, required: [], optional: ['public-data/a.json'], timestampOnly: {},
    afterStage: [], beforeCommit: ['git add notes.txt'], verifyCommit: [], onRebaseFail: 'fail', collision: null, ciOrigin: null },
};

function fresh() {
  rmSync(remote, { recursive: true, force: true });
  for (const name of ['runner', 'other']) rmSync(join(tmp, name), { recursive: true, force: true });
  rmSync(ghLog, { force: true });
  writeFileSync(outFile, '');
  git(tmp, 'init', '-q', '--bare', '-b', 'main', remote);
  const seed = join(tmp, 'runner');
  git(tmp, 'clone', '-q', remote, seed);
  mkdirSync(join(seed, 'public-data'), { recursive: true });
  writeFileSync(join(seed, 'public-data/a.json'), '{"v":1}\n');
  writeFileSync(join(seed, 'public-data/b.json'), '{"generatedAt":"2026-11-08T00:00:00Z","v":1}\n');
  writeFileSync(join(seed, 'notes.txt'), 'seed\n');
  git(seed, 'add', '-A');
  git(seed, 'commit', '-q', '-m', 'seed');
  git(seed, 'push', '-q', 'origin', 'HEAD:main');
  git(seed, 'branch', '-q', '--set-upstream-to=origin/main');
  git(tmp, 'clone', '-q', remote, join(tmp, 'other'));
  return { runner: seed, other: join(tmp, 'other') };
}
const otherPush = (other, file, body) => { writeFileSync(join(other, file), body); git(other, 'add', '-A'); git(other, 'commit', '-q', '-m', `other ${file}`); git(other, 'push', '-q', 'origin', 'HEAD:main'); };
const inRepo = (cwd, args) => { process.chdir(cwd); try { return publish({ sets: SETS, ...args }); } finally { process.chdir(savedCwd); } };
const remoteLog = () => git(tmp, '--git-dir', remote, 'log', '--format=%s', 'main');
const ghCalls = () => (existsSync(ghLog) ? readFileSync(ghLog, 'utf8').trim().split('\n').filter(Boolean) : []);
const outputs = () => Object.fromEntries(readFileSync(outFile, 'utf8').trim().split('\n').filter(Boolean).map((line) => line.split('=')));
const clean = (cwd) => git(cwd, 'status', '--porcelain', '--untracked-files=no') === '';
const midRebase = (cwd) => existsSync(join(cwd, '.git/rebase-merge')) || existsSync(join(cwd, '.git/rebase-apply'));

try {
  { // nothing changed
    const { runner } = fresh();
    const code = inRepo(runner, { set: 'data' });
    check('v59.85 an unchanged set makes no commit and reports changed=false', code === 0 && outputs().changed === 'false' && remoteLog().split('\n').length === 1 && ghCalls().length === 0);
  }
  { // a run checked out on another branch must not push that branch's code into main with its data
    const { runner } = fresh();
    git(runner, 'checkout', '-q', '-b', 'feature');
    writeFileSync(join(runner, 'public-data/a.json'), '{"v":7}\n');
    const code = inRepo(runner, { set: 'data' });
    check('v59.85 a run checked out on a feature branch is refused before staging', code === 1 && remoteLog().split('\n').length === 1 && ghCalls().length === 0);
  }
  { // 2026-12-10: red code neither ships nor produces — the producer runs the newest code that passed push CI
    const { decideProducerCode, applyCertifiedCode } = await import('./use-certified-code.mjs');
    const G = 'a'.repeat(40), R = 'b'.repeat(40);
    const decide = (runs) => decideProducerCode(runs);
    check('2026-12-10 a red newest push CI moves the producer to the newest code that passed',
      decide([{ head_sha: R, status: 'completed', conclusion: 'failure' }, { head_sha: 'c'.repeat(40), status: 'completed', conclusion: 'cancelled' }, { head_sha: G, status: 'completed', conclusion: 'success' }]).codeSha === G);
    check('2026-12-10 a running or passed newest push CI, an empty listing and a red run with no passed run below leave the checkout alone',
      [[{ head_sha: R, status: 'in_progress', conclusion: null }, { head_sha: G, status: 'completed', conclusion: 'success' }],
        [{ head_sha: R, status: 'completed', conclusion: 'success' }], [], [{ head_sha: R, status: 'completed', conclusion: 'failure' }]].every((runs) => decide(runs).mode === 'head'));

    const { runner, other } = fresh();
    mkdirSync(join(runner, 'code'), { recursive: true });
    writeFileSync(join(runner, 'notes.txt'), 'green\n');
    writeFileSync(join(runner, 'code/old-only.txt'), 'only the passed code has this\n');
    git(runner, 'add', '-A'); git(runner, 'commit', '-q', '-m', 'green code');
    const green = git(runner, 'rev-parse', 'HEAD');
    writeFileSync(join(runner, 'notes.txt'), 'red\n');
    rmSync(join(runner, 'code/old-only.txt'));
    writeFileSync(join(runner, 'code/new-only.txt'), 'only the red code has this\n');
    git(runner, 'add', '-A'); git(runner, 'commit', '-q', '-m', 'red code'); git(runner, 'push', '-q', 'origin', 'HEAD:main');
    git(other, 'pull', '-q');
    const counts = applyCertifiedCode(runner, green, ['public-data/a.json', 'public-data/b.json']);
    check('2026-12-10 the working tree holds the passed code, and git sees no change against HEAD',
      counts.changed === 1 && counts.added === 1 && counts.removed === 1 && readFileSync(join(runner, 'notes.txt'), 'utf8') === 'green\n'
        && existsSync(join(runner, 'code/old-only.txt')) && !existsSync(join(runner, 'code/new-only.txt'))
        && git(runner, 'status', '--porcelain') === '' && git(runner, 'diff', '--name-only', 'HEAD') === '', JSON.stringify(counts));
    // The producer writes data; the candidate names only that file, and a push race rebases with the hidden code in place.
    writeFileSync(join(runner, 'public-data/a.json'), '{"v":9}\n');
    // The candidate's file set, by the same two commands verify-refresh-candidate.mjs candidateFiles() runs.
    const candidateSet = [...git(runner, 'diff', '--no-renames', '--name-only', 'HEAD').split('\n'), ...git(runner, 'ls-files', '--others', '--exclude-standard').split('\n')].filter(Boolean);
    otherPush(other, 'public-data/b.json', '{"generatedAt":"2026-11-08T13:00:00Z","v":2}\n');
    const code = inRepo(runner, { set: 'data' });
    const remoteNotes = git(tmp, '--git-dir', remote, 'show', 'main:notes.txt');
    check('2026-12-10 the candidate and the commit carry the data only, and main keeps its own code after a push race',
      JSON.stringify(candidateSet) === JSON.stringify(['public-data/a.json']) && code === 0 && outputs().changed === 'true'
        && remoteNotes === 'red' && git(tmp, '--git-dir', remote, 'show', 'main:public-data/a.json') === '{"v":9}'
        && git(tmp, '--git-dir', remote, 'show', '--name-only', '--format=', 'main') === 'public-data/a.json'
        && readFileSync(join(runner, 'notes.txt'), 'utf8') === 'green\n' && !midRebase(runner),
      `files=${JSON.stringify(candidateSet)} code=${code} notes=${remoteNotes}`);
    writeFileSync(outFile, '');
  }
  { // timestamp-only rewrite goes back to HEAD in index and worktree
    const { runner } = fresh();
    writeFileSync(join(runner, 'public-data/b.json'), '{"generatedAt":"2026-11-08T14:00:00Z","v":1}\n');
    const code = inRepo(runner, { set: 'data' });
    check('v59.85 a timestamp-only rewrite is put back (no commit, clean worktree)', code === 0 && outputs().changed === 'false' && clean(runner)
      && readFileSync(join(runner, 'public-data/b.json'), 'utf8').includes('00:00:00Z'));
  }
  { // a held (live-moving) part publishes once per window; any other change publishes at once
    const { runner } = fresh();
    const write = (stamp, v, live) => writeFileSync(join(runner, 'public-data/b.json'), `${JSON.stringify({ generatedAt: stamp, v, live })}\n`);
    write('2026-11-08T14:30:00Z', 1, 1);
    const first = inRepo(runner, { set: 'held' });
    check('v60.39 a held-only change publishes when the published file is older than the window', first === 0 && outputs().changed === 'true');
    writeFileSync(outFile, '');
    write('2026-11-08T14:59:00Z', 1, 2);
    const second = inRepo(runner, { set: 'held' });
    check('v60.39 a held-only change inside the window is put back (no commit, clean worktree)', second === 0 && outputs().changed === 'false' && clean(runner)
      && readFileSync(join(runner, 'public-data/b.json'), 'utf8').includes('"live":1'));
    write('2026-11-08T14:59:00Z', 2, 2);
    const third = inRepo(runner, { set: 'held' });
    check('v60.39 a change outside the held part publishes inside the window', third === 0 && outputs().changed === 'true' && remoteLog().split('\n').length === 3);
  }
  { // a real change pushes and dispatches exact-SHA CI; a timestamp-only neighbour is not carried along
    const { runner } = fresh();
    writeFileSync(join(runner, 'public-data/a.json'), '{"v":2}\n');
    writeFileSync(join(runner, 'public-data/b.json'), '{"generatedAt":"2026-11-08T14:00:00Z","v":1}\n');
    const code = inRepo(runner, { set: 'data' });
    const sha = git(runner, 'rev-parse', 'HEAD');
    check('v59.85 a change is pushed with the minute in the message', code === 0 && remoteLog().split('\n')[0] === 'data: fixture 2026-11-08T15:00Z' && outputs().sha === sha);
    check('v59.85 the push dispatches CI for the exact SHA', ghCalls().join('|') === `workflow run ci.yml --ref main -f release_sha=${sha} -f origin=fixture`, ghCalls().join('|'));
    check('v59.85 the timestamp-only neighbour stayed out of the commit', !git(runner, 'show', '--name-only', '--format=', 'HEAD').includes('public-data/b.json'));
  }
  { // a failed CI dispatch after the push is a warning and hands converge no sha to wait on
    const { runner } = fresh();
    writeFileSync(join(runner, 'public-data/a.json'), '{"v":9}\n');
    const failing = join(tmp, 'gh-fail.mjs');
    writeFileSync(failing, 'process.exit(1);\n');
    process.env.AIO_PUBLISH_GH = failing;
    const code = inRepo(runner, { set: 'data' });
    process.env.AIO_PUBLISH_GH = ghBin;
    check('v59.85 a failed CI dispatch after the push ends green without a sha hand-over', code === 0 && outputs().changed === 'true' && !('sha' in outputs()) && remoteLog().split('\n')[0].startsWith('data: fixture'));
  }
  { // lost race: rebase onto the other push, with an unrelated dirty tracked file in the runner's worktree
    const { runner, other } = fresh();
    writeFileSync(join(runner, 'public-data/a.json'), '{"v":3}\n');
    writeFileSync(join(runner, 'notes.txt'), 'runner scratch edit\n'); // tracked, modified, not in the set
    otherPush(other, 'other.txt', 'concurrent\n');
    const code = inRepo(runner, { set: 'data' });
    const log = remoteLog().split('\n');
    check('v59.85 a lost race rebases (autostash) and pushes on top of the other commit', code === 0 && log[0].startsWith('data: fixture') && log[1] === 'other other.txt', log.join(' / '));
    check('v59.85 the runner keeps its unrelated worktree edit through the rebase', readFileSync(join(runner, 'notes.txt'), 'utf8') === 'runner scratch edit\n' && !midRebase(runner));
  }
  { // conflict: one collision re-run is dispatched, the run ends green, no half rebase is left
    const { runner, other } = fresh();
    writeFileSync(join(runner, 'public-data/a.json'), '{"v":4}\n');
    otherPush(other, 'public-data/a.json', '{"v":"human"}\n');
    const code = inRepo(runner, { set: 'data' });
    check('v59.85 a rebase conflict dispatches one collision re-run and ends green', code === 0 && outputs().collision === 'true' && outputs().changed === 'false'
      && ghCalls().join('|') === 'workflow run fixture.yml --ref main -f trigger=scheduler -f retry=collision' && !midRebase(runner), ghCalls().join('|'));
    check('v59.85 the conflicting cycle published nothing', remoteLog().split('\n')[0] === 'other public-data/a.json');
  }
  { // the collision re-run colliding again fails loudly
    const { runner, other } = fresh();
    writeFileSync(join(runner, 'public-data/a.json'), '{"v":5}\n');
    otherPush(other, 'public-data/a.json', '{"v":"human"}\n');
    const code = inRepo(runner, { set: 'data', retry: 'collision' });
    check('v59.85 a second collision exits 1 without dispatching again', code === 1 && ghCalls().length === 0 && !midRebase(runner));
  }
  { // a rebased tree that no longer verifies is not pushed
    const { runner, other } = fresh();
    writeFileSync(join(runner, 'public-data/a.json'), '{"v":6}\n');
    otherPush(other, 'public-data/poison', 'x\n');
    const code = inRepo(runner, { set: 'data' });
    check('v59.85 a rebased tree that fails verifyCommit is not pushed (collision path)', code === 0 && outputs().collision === 'true' && remoteLog().split('\n')[0] === 'other public-data/poison');
  }
  { // onRebaseFail: fail
    const { runner, other } = fresh();
    writeFileSync(join(runner, 'public-data/a.json'), '{"v":7}\n');
    otherPush(other, 'public-data/a.json', '{"v":"human"}\n');
    const code = inRepo(runner, { set: 'strict' });
    check("v59.85 onRebaseFail 'fail' exits 1 on a conflict", code === 1 && ghCalls().length === 0 && !midRebase(runner));
  }
  { // missing required output, unparsable JSON
    const { runner } = fresh();
    rmSync(join(runner, 'public-data/a.json'));
    check('v59.85 a missing required output refuses the run', inRepo(runner, { set: 'data' }) === 1 && remoteLog().split('\n').length === 1);
    const second = fresh();
    writeFileSync(join(second.runner, 'public-data/a.json'), '{"v":');
    check('v59.85 unparsable staged JSON refuses the run', inRepo(second.runner, { set: 'data' }) === 1 && remoteLog().split('\n').length === 1);
  }
  { // A data commit is public-data/ only — a set naming another path, a path staged before the run, or one a hook stages
    const { runner } = fresh();
    writeFileSync(join(runner, 'public-data/a.json'), '{"v":10}\n');
    writeFileSync(join(runner, 'notes.txt'), 'code edit\n');
    check('v60.50 a set that names a path outside public-data/ is refused before staging', inRepo(runner, { set: 'outside' }) === 1
      && remoteLog().split('\n').length === 1 && git(runner, 'diff', '--staged', '--name-only') === '');
    git(runner, 'add', 'notes.txt');
    check('v60.50 a path staged outside public-data/ before the run is refused', inRepo(runner, { set: 'data' }) === 1
      && remoteLog().split('\n').length === 1 && ghCalls().length === 0);
    git(runner, 'reset', '-q');
    check('v60.50 a path a hook stages outside public-data/ is refused before the commit', inRepo(runner, { set: 'sneak' }) === 1
      && remoteLog().split('\n').length === 1 && git(runner, 'log', '--format=%s', '-1') === 'seed');
  }
} catch (error) {
  failures.push(`fixture crashed: ${error.stack || error.message}`);
} finally {
  process.chdir(savedCwd);
  for (const key of Object.keys(process.env)) if (!(key in savedEnv)) delete process.env[key];
  Object.assign(process.env, savedEnv);
  rmSync(tmp, { recursive: true, force: true });
}

// ---------- 2. Wiring: the table is the contract the workflows and the freshness registry share ----------
const read = (file) => readFileSync(join(root, file), 'utf8');
for (const [id, set] of Object.entries(DATA_PUBLISH_SETS)) {
  const workflow = read(`.github/workflows/${set.workflow}`);
  check(`v59.85 ${set.workflow} publishes set ${id} through the shared publisher`, workflow.includes(`scripts/publish-data-commit.mjs --set ${id}`));
  check(`v59.85 set ${id} declares a collision workflow only with the collision policy`, (set.onRebaseFail === 'collision') === Boolean(set.collision));
  if (set.collision) check(`v59.85 ${set.collision.workflow} accepts the retry input the collision re-run sends`, /\n\s+retry:\n/.test(read(`.github/workflows/${set.collision.workflow}`)));
  // A collision re-run is the bot repeating its own cycle. Where the workflow takes a `trigger` input whose default
  // is 'operator', a re-run sent without trigger=scheduler ran as an operator run: on 2026-11-15 01:31Z the screener
  // retry forced the extended shard (SCREENER_EXTENDED_FORCE), refetched a current session 10 minutes after the last
  // build and replaced 3,856 rows with 3,669, and the SLO window counted the retry as an operator run.
  if (set.collision) {
    const dispatchInputs = read(`.github/workflows/${set.collision.workflow}`).match(/workflow_dispatch:\n\s+inputs:\n([\s\S]*?)\n\S/)?.[1] || '';
    if (/\n?\s+trigger:\n/.test(dispatchInputs)) check(`v60.18 set ${id} re-runs ${set.collision.workflow} as a scheduler run (trigger=scheduler), not the operator default`, set.collision.inputs?.trigger === 'scheduler', JSON.stringify(set.collision.inputs));
  }
  for (const path of set.required) check(`v59.85 set ${id} required path ${path} is not also optional`, !set.optional.includes(path));
  check(`v60.50 set ${id} names public-data/ paths only`, outsideDataRoot(publishSetPaths(id)).length === 0, outsideDataRoot(publishSetPaths(id)).join(' '));
  for (const path of Object.keys(set.timestampOnly || {})) check(`v59.85 set ${id} timestamp-only rule names a staged path (${path})`, publishSetPaths(id).includes(path));
}
for (const workflow of new Set(Object.values(DATA_PUBLISH_SETS).map((set) => set.workflow))) {
  const text = read(`.github/workflows/${workflow}`);
  check(`v59.85 ${workflow} keeps no hand-written push loop`, !/until git push|git push origin HEAD:main|stage_if_exists/.test(text));
  // 2026-12-10: every job that publishes a set first moves to code that passed push CI, before any producer runs.
  for (const job of text.split(/\n  (?=[a-z][a-z0-9-]*:\n)/).filter((part) => /publish-data-commit\.mjs --set /.test(part))) {
    const certified = job.indexOf('run: node scripts/use-certified-code.mjs --github-output');
    const firstProducer = job.search(/run: (?:\|\n\s+)?[^\n]*node scripts\/(?:fetch-|build-|refresh-|sync-)/);
    check(`2026-12-10 ${workflow} job ${job.slice(0, job.indexOf(':'))} produces on code that passed push CI`,
      certified > 0 && job.indexOf('uses: actions/setup-node@') < certified && (firstProducer < 0 || certified < firstProducer), `certified=${certified} firstProducer=${firstProducer}`);
  }
}
// The publisher is the only way a workflow commits, so its public-data/ rule covers every data commit. The one
// other commit is the browser test pin (architecture/browser-data-fixture.json), which watchdog-browser.yml re-pins.
const OWN_COMMIT_WORKFLOWS = { 'watchdog-browser.yml': 'architecture/browser-data-fixture.json' };
for (const file of readdirSync(join(root, '.github/workflows')).filter((name) => /\.ya?ml$/.test(name))) {
  const text = read(`.github/workflows/${file}`);
  if (!/\bgit (?:-c \S+ )*commit\b/.test(text)) continue;
  check(`v60.50 ${file} commits only through scripts/publish-data-commit.mjs`, file in OWN_COMMIT_WORKFLOWS
    && [...text.matchAll(/\bgit add ([^\n]+)/g)].every((match) => match[1].trim() === OWN_COMMIT_WORKFLOWS[file]));
}
for (const [file, spec] of Object.entries(ARTIFACT_FRESHNESS)) {
  check(`v59.85 ${file} is committed by a publish set of ${spec.workflow}`, workflowPublishes(spec.workflow, `public-data/${file}`), `sets: ${publishSetsForWorkflow(spec.workflow).join(', ') || 'none'}`);
  if (spec.ledger !== false) check(`v59.85 ${spec.workflow} commits its freshness ledger`, workflowPublishes(spec.workflow, freshnessLedgerPath(spec.workflow)));
}

if (failures.length) {
  console.error('Publish data commit check failed:');
  for (const failure of failures) console.error(` - ${failure}`);
  process.exit(1);
}
console.log(`Publish data commit OK: ${Object.keys(DATA_PUBLISH_SETS).length} sets; race, autostash, conflict, second collision, verify-after-rebase, timestamp-only and refusal cases pass against a bare remote.`);
