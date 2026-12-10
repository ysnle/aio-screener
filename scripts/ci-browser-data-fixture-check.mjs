#!/usr/bin/env node
// v59.70 (wave 2 A′): the pinned browser data (scripts/browser-data-fixture.mjs) stays a faithful copy of what the
// producers write, CI's browser shards read it, and watchdog-browser.yml still runs them on live data.
//   1. the pin is internally consistent (checkPinIntegrity: commit id, counts, blob ids, stored structures, and — when
//      the pinned commit is in this clone — its tree and ancestry); drift against live data is not a gate: the repin
//      job of watchdog-browser.yml reads it (`browser-data-fixture.mjs check`) and moves the pin;
//   2. replays: a new or dropped key is drift; an array empty on one refresh, a renamed map key, or null against a
//      number is not; checkFixture names a new artifact and the failure says `browser-data-fixture.mjs pin`;
//   3. the page clock: start-local-node with AIO_BROWSER_CLOCK_AT serves the clock script first in <head>, and the
//      script moves Date to that time;
//   4. the workflows: ci.yml's browser job installs the pin (cache key = pinned commit + manifest hash) and sets the
//      clock; watchdog-browser.yml runs the same groups twice a day without either; operations-alert.yml watches it.
import { spawnSync } from 'node:child_process';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { load as loadYaml } from 'js-yaml';
import { checkFixture, checkPinIntegrity, formatCheckFailure, gitBlobId, readManifest, shapeId, PIN_HINT, MANIFEST } from './browser-data-fixture.mjs';
import { schemaDrift, schemaShape } from './lib/schema-fingerprint.mjs';
import { closeAll, startLocalServer } from './lib/browser-gate.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const failures = [];
const check = (label, ok) => { if (!ok) failures.push(label); };

// 1. The pin's own consistency (blocks everywhere). Whether live data still has the pinned structures is drift, a
// live-data judgement no gate makes: watchdog-browser.yml re-pins once its shards pass on the live data.
const manifest = readManifest();
const integrity = checkPinIntegrity(manifest);
for (const problem of integrity.problems) check(`v59.70 pin integrity: ${problem}`, false);
check('v59.70 the pin names a full commit and its time', /^[0-9a-f]{40}$/.test(manifest.sha) && Number.isFinite(Date.parse(manifest.committedAt)));
check('v59.70 every pinned JSON structure is stored', Object.values(manifest.files).every((entry) => !entry.shape || manifest.shapes[entry.shape]));
{
  // Replays: a hand-edited blob id, an orphan structure and a structure whose id does not match are integrity faults.
  const sample = Object.keys(manifest.files)[0];
  const edited = { ...manifest, files: { ...manifest.files, [sample]: { ...manifest.files[sample], blob: 'x' } } };
  check('v59.70 integrity replay: a malformed blob id fails', checkPinIntegrity(edited).problems.some((line) => line.includes(`${sample}: blob is not a git blob id`)));
  const orphan = { ...manifest, shapes: { ...manifest.shapes, '0000000000000000': { a: 's' } } };
  const orphanProblems = checkPinIntegrity(orphan).problems;
  check('v59.70 integrity replay: an orphan or mis-hashed structure fails', orphanProblems.some((line) => line.includes('0000000000000000 does not hash')) && orphanProblems.some((line) => line.includes('0000000000000000 is stored but no file uses it')));
  check('v59.70 integrity replay: a count that disagrees fails', checkPinIntegrity({ ...manifest, fileCount: manifest.fileCount + 1 }).problems.some((line) => line.startsWith('fileCount')));
}
{
  // A shallow clone without the pin fetches it from origin and still compares its tree with the manifest.
  const temp = mkdtempSync(join(tmpdir(), 'aio-pin-fetch-'));
  const remote = join(temp, 'remote');
  const clone = join(temp, 'clone');
  const run = (cwd, args) => {
    const result = spawnSync('git', ['-c', 'user.name=aio-test', '-c', 'user.email=aio-test@example.invalid', '-c', 'core.autocrlf=false', ...args], { cwd, encoding: 'utf8' });
    if (result.status !== 0) throw new Error(`git ${args.join(' ')}: ${result.stderr}`);
    return result.stdout.trim();
  };
  try {
    mkdirSync(join(remote, 'public-data'), { recursive: true });
    run(remote, ['init', '-q']);
    writeFileSync(join(remote, 'public-data', 'a.json'), '{"a":1}\n');
    run(remote, ['add', '-A']);
    run(remote, ['commit', '-q', '-m', 'first']);
    const pinSha = run(remote, ['rev-parse', 'HEAD']);
    const pinBlob = run(remote, ['rev-parse', 'HEAD:public-data/a.json']);
    writeFileSync(join(remote, 'public-data', 'b.json'), '{"b":2}\n');
    run(remote, ['add', '-A']);
    run(remote, ['commit', '-q', '-m', 'second']);
    run(temp, ['clone', '-q', '--depth=1', `file://${remote.replace(/\\/g, '/')}`, 'clone']);
    const shape = schemaShape({ a: 1 });
    const id = shapeId(shape);
    const tempManifest = (sha, files) => ({ sha, committedAt: '2026-11-10T00:00:00Z', schemaDepth: manifest.schemaDepth, fileCount: Object.keys(files).length, files, shapes: { [id]: shape } });
    const good = checkPinIntegrity(tempManifest(pinSha, { 'public-data/a.json': { blob: pinBlob, shape: id } }), { repo: clone });
    check(`v59.97 a pin absent from a shallow clone is fetched and its tree matches the manifest: ${good.commit} ${good.problems.join(' / ')}`, good.commit === 'fetched' && good.problems.length === 0);
    const extra = checkPinIntegrity(tempManifest(pinSha, { 'public-data/a.json': { blob: pinBlob, shape: id }, 'public-data/z.json': { blob: pinBlob } }), { repo: clone });
    check(`v59.97 a fetched pin whose tree lacks a manifest file fails: ${extra.problems.join(' / ')}`, extra.problems.some((line) => line.includes('differ from the manifest') && line.includes('public-data/z.json')));
    const ghost = 'e'.repeat(40);
    const missing = checkPinIntegrity(tempManifest(ghost, { 'public-data/a.json': { blob: pinBlob, shape: id } }), { repo: clone });
    check(`v59.97 a pin origin cannot serve fails with the pin named: ${missing.problems.join(' / ')}`, missing.problems.some((line) => line.includes(ghost) && line.includes('cannot be fetched')));
  } catch (error) {
    check(`v59.97 pin fetch replay ran: ${error.message}`, false);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

// 2. Replays.
const pinned = { meta: { asOf: '2026-11-04', quotes: { NVDA: { px: 1 }, AAPL: { px: 2 }, '005930.KS': { px: 3 } } }, rows: [{ sym: 'NVDA', price: 1, tags: [] }], ipos: [{ symbol: 'X', date: 'd' }] };
const drift = (current) => schemaDrift(schemaShape(pinned), schemaShape(current));
check('v59.70 a new key is drift', drift({ ...pinned, rows: [{ sym: 'NVDA', price: 1, tags: [], extra: 1 }] }).includes('+rows[].extra'));
check('v59.70 a dropped key is drift', drift({ meta: pinned.meta, rows: pinned.rows }).includes('-ipos'));
check('v59.70 an array empty on this refresh is not drift', drift({ ...pinned, ipos: [] }).length === 0);
check('v59.70 a map with other data keys is not drift', drift({ ...pinned, meta: { asOf: 'x', quotes: { TSLA: { px: 1 }, AMD: { px: 2 }, '2026-11-04': { px: 3 } } } }).length === 0);
check('v59.70 null against a number is not drift', drift({ ...pinned, rows: [{ sym: 'NVDA', price: null, tags: [] }] }).length === 0);
check('v59.70 a scalar replaced by an object is drift', drift({ ...pinned, meta: { ...pinned.meta, asOf: { date: 'x' } } }).includes('meta.asOf'));
const scratch = mkdtempSync(join(tmpdir(), 'aio-browser-data-'));
// A later row can omit a key that an earlier row supplied as an empty array.
const optionalRows = [{ missing: [], value: 1 }, { value: 2 }];
const persistedShape = JSON.parse(JSON.stringify(schemaShape(optionalRows)));
check('P2635 an optional empty field survives a pin and row reordering',
  schemaDrift(persistedShape, schemaShape(optionalRows)).length === 0
  && schemaDrift(persistedShape, schemaShape([...optionalRows].reverse())).length === 0
  && schemaDrift(persistedShape, schemaShape([{ value: 3 }])).includes('-[].missing'));
try {
  mkdirSync(join(scratch, 'public-data'), { recursive: true });
  writeFileSync(join(scratch, 'public-data', 'a.json'), JSON.stringify({ ...pinned, added: true }));
  writeFileSync(join(scratch, 'public-data', 'b.json'), '{}');
  const fake = { sha: 'f'.repeat(40), committedAt: '2026-11-04T00:00:00Z', files: { 'public-data/a.json': { blob: '0', shape: 'p' } }, shapes: { p: schemaShape(pinned) } };
  const found = checkFixture({ manifest: fake, dataRoot: scratch, listCurrent: () => ['public-data/a.json', 'public-data/b.json'] });
  check(`v59.70 checkFixture reports drift and a new artifact: ${found.join(' / ')}`, found.some((line) => line.startsWith('public-data/a.json: +added')) && found.some((line) => line.startsWith('public-data/b.json: new deployed artifact')));
  check('v59.70 the failure says how to re-pin', formatCheckFailure(fake, found).includes(PIN_HINT) && PIN_HINT === 'node scripts/browser-data-fixture.mjs pin');
} finally {
  rmSync(scratch, { recursive: true, force: true });
}
check('v59.70 blob ids are git blob ids', gitBlobId(Buffer.from('hello\n')) === 'ce013625030ba8dba906f756967f9e9ca394464a');

// 3. The page clock.
const at = '2026-11-04T04:33:05Z';
const server = await startLocalServer(0, { label: 'browser-data-fixture/clock', env: { AIO_BROWSER_CLOCK_AT: at } });
try {
  const base = `http://127.0.0.1:${server.port}`;
  const html = await (await fetch(`${base}/index.html`)).text();
  const headOpen = html.search(/<head(?:\s[^>]*)?>/i);
  const afterHead = html.slice(headOpen).replace(/^<head(?:\s[^>]*)?>/i, '');
  check('v59.70 the clock script is the first thing in <head>', afterHead.startsWith('<script src="./__aio-clock.js"></script>'));
  const script = await (await fetch(`${base}/__aio-clock.js`)).text();
  const sandbox = { window: {}, Date };
  vm.runInNewContext(script, sandbox);
  const shifted = sandbox.window.Date;
  check('v59.70 the clock script moves Date.now and new Date() to AIO_BROWSER_CLOCK_AT', Math.abs(shifted.now() - Date.parse(at)) < 5000 && Math.abs(new shifted().getTime() - Date.parse(at)) < 5000);
  const fixedDate = class extends Date {};
  fixedDate.now = () => 0; // a gate's own frozen clock (page.addInitScript) is not native
  const frozen = { window: {}, Date: fixedDate };
  vm.runInNewContext(script, frozen);
  check('v59.70 the clock script leaves a gate\'s own fixed clock alone', frozen.window.Date === undefined && frozen.window.__aioClockShift?.skipped);
  check('v59.70 explicit dates and Date() keep their meaning', new shifted(2020, 0, 2).getFullYear() === 2020 && typeof shifted() === 'string' && new shifted() instanceof Date);
} finally {
  await closeAll({ server });
}

// 4. The workflows.
const ci = loadYaml(readFileSync(join(root, '.github/workflows/ci.yml'), 'utf8'));
const steps = ci.jobs.browser.steps;
const index = (name) => steps.findIndex((step) => step.name === name);
const readStep = steps[index('Read the pinned browser data')];
const cacheStep = steps[index('Cache the pinned browser data')];
const installStep = steps[index('Install the pinned browser data')];
check('v59.70 ci.yml browser job reads the pin and sets the page clock', /browser-data-fixture\.mjs sha/.test(readStep?.run || '') && /AIO_BROWSER_CLOCK_AT=.*browser-data-fixture\.mjs clock.*GITHUB_ENV/.test(readStep?.run || ''));
check('v59.70 the snapshot cache key is the pinned commit plus the manifest hash', cacheStep?.with?.key?.includes('steps.browser-data.outputs.sha') && cacheStep.with.key.includes(`hashFiles('${MANIFEST}')`));
check('v59.70 a cache miss fetches the pinned commit and materializes it', /git fetch --no-tags --depth=1 origin "\$PINNED_SHA"/.test(steps[index('Materialize the pinned browser data')]?.run || '') && /cache-hit != 'true'/.test(steps[index('Materialize the pinned browser data')]?.if || ''));
check('v59.70 the pin is installed before the gates run', /install --from "\$SNAPSHOT_DIR" --overwrite-public-data/.test(installStep?.run || '') && index('Install the pinned browser data') < index('Run all gates in shard'));
// The reflection sweep's ratchet holds only on the pinned data (ci-reflection-sweep-check.mjs, group daily): its contract
// shard fetches the pinned commit before the gates run, so fixtureDataRoot can materialize it.
{
  const cSteps = ci.jobs.contracts?.steps || [];
  const fetchAt = cSteps.findIndex((step) => /git fetch --no-tags --depth=1 origin "\$\(node scripts\/browser-data-fixture\.mjs sha\)"/.test(step.run || ''));
  check('the daily contract shard fetches the pinned commit before its gates', fetchAt >= 0 && /matrix\.group == 'daily'/.test(cSteps[fetchAt].if || '') && fetchAt < cSteps.findIndex((step) => step.name === 'Run all gates in shard'));
}
const watchdog = loadYaml(readFileSync(join(root, '.github/workflows/watchdog-browser.yml'), 'utf8'));
const crons = (watchdog.on?.schedule || []).map((entry) => entry.cron);
const hours = crons.flatMap((cron) => String(cron.split(' ')[1]).split(','));
// Only the live-data shards; the repin job pins main's data on purpose.
const watchdogRuns = JSON.stringify(watchdog.jobs.browser);
// 2026-12-10: the pin waited for every live-data shard to pass, so one red copy/structure gate froze it from 12-03
// (19 red runs, 10 drifted artifacts) and CI tested code against a week-old data shape. The shards do not read the pin;
// the pin follows the producers' data shape (`browser-data-fixture.mjs check`), never the screens' verdict.
{
  const repin = watchdog.jobs.repin || {};
  const needs = [repin.needs || []].flat();
  check('2026-12-10 the browser-data re-pin does not wait for the live-data screen verdict',
    !needs.includes('browser') && !/success\(\)/.test(String(repin.if || '')) && (repin.steps || []).some((step) => /browser-data-fixture\.mjs check/.test(step.run || '')),
    `needs=${JSON.stringify(needs)} if=${repin.if || ''}`);
}
check(`v59.70 watchdog-browser runs twice a day: ${crons.join(' ')}`, hours.length === 2);
check('v59.70 watchdog-browser runs every CI browser group on live data', JSON.stringify(watchdog.jobs.browser.strategy.matrix.group) === JSON.stringify(ci.jobs.browser.strategy.matrix.group) && !/browser-data-fixture|AIO_BROWSER_CLOCK_AT|AIO_BROWSER_DATA_ROOT/.test(watchdogRuns));
check('v59.70 CI and the watchdog install Chromium the same way', steps.some((step) => step.uses === './.github/actions/setup-browser-gates') && watchdog.jobs.browser.steps.some((step) => step.uses === './.github/actions/setup-browser-gates'));
// v60.18 (run 42944927002, 11/11): the repin step writes the new pin into the tracked fixture file before it switches to
// main's head, so a plain checkout refused ("local changes would be overwritten") and the watchdog went red after every
// shard had passed. Every branch switch after the pin is written must be forced and put the saved pin back afterwards.
{
  const repinRun = (watchdog.jobs.repin?.steps || []).map((step) => step.run || '').find((run) => /browser-data-fixture\.mjs pin/.test(run)) || '';
  const afterPin = repinRun.slice(repinRun.indexOf('browser-data-fixture.mjs pin'));
  const switches = afterPin.match(/git (?:checkout|switch)\b[^\n]*/g) || [];
  check('v60.18 the repin step forces every branch switch after writing the pin and restores the saved pin',
    repinRun && switches.length > 0 && switches.every((line) => /\s-(?:f|-force|-discard-changes)\b|\s-q -f\b/.test(line))
      && /cp "\$RUNNER_TEMP\/browser-data-fixture\.json" architecture\/browser-data-fixture\.json/.test(afterPin.slice(afterPin.indexOf(switches.at(-1) || '\u0000'))),
    switches.join(' | '));
}
const alert = loadYaml(readFileSync(join(root, '.github/workflows/operations-alert.yml'), 'utf8'));
check('v59.70 operations-alert opens an issue when watchdog-browser fails', (alert.on?.workflow_run?.workflows || []).includes(watchdog.name));

if (failures.length) {
  console.error(`browser data fixture check failed (${failures.length}):\n- ${failures.join('\n- ')}`);
  process.exitCode = 1;
} else {
  console.log(`browser data fixture check OK: ${Object.keys(manifest.files).length} pinned files at ${manifest.sha.slice(0, 12)} (${manifest.committedAt}); drift replays, page clock and workflow wiring hold`);
}
