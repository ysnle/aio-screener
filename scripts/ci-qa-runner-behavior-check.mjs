import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const temp = mkdtempSync(join(tmpdir(), 'aio-qa-runner-'));
const fixtureInputBefore = 'scripts/fixtures/qa-input-before.txt';
const fixtureInputAfter = 'scripts/fixtures/qa-input-after.txt';
const fixtureScript = 'scripts/fixtures/qa-gate-fixture.mjs';
const base = { schemaVersion: 'aio-qa-fixture.v1', cacheVersion: 1, impactRules: [], profiles: { test: ['fixture'] } };

const spawnAsync = (cmd, args, opts = {}) => new Promise((resolvePromise) => {
  const child = spawn(cmd, args, { windowsHide: true, ...opts });
  let stdout = '';
  let stderr = '';
  child.stdout?.on('data', (chunk) => { stdout += chunk; });
  child.stderr?.on('data', (chunk) => { stderr += chunk; });
  child.on('error', (error) => resolvePromise({ status: 1, stdout, stderr: `${stderr}\n${error.message}` }));
  child.on('close', (status) => resolvePromise({ status, stdout, stderr }));
});

function createContext(name) {
  const dir = join(temp, name);
  const cacheDir = join(dir, 'cache');
  const manifestPath = join(dir, 'manifest.json');
  mkdirSync(dir, { recursive: true });
  const runnerEnv = { ...process.env, CI: 'false', AIO_QA_MANIFEST_PATH: manifestPath, AIO_QA_CACHE_DIR: cacheDir };
  const runWithEnv = (extraEnv, ...args) => spawnAsync(process.execPath, ['scripts/qa-runner.mjs', ...args], {
    cwd: root,
    env: { ...runnerEnv, ...extraEnv }
  });
  const run = (...args) => runWithEnv({}, ...args);
  const fail = (message, result = null) => {
    const detail = result ? `\n${`${result.stdout || ''}\n${result.stderr || ''}`.trim()}` : '';
    throw new Error(`${message}${detail}`);
  };
  return { dir, cacheDir, manifestPath, runnerEnv, runWithEnv, run, fail };
}

const scenarios = [
  async () => {
    const { cacheDir, manifestPath, runWithEnv, run, fail } = createContext('phase-barriers');
    const marker = join(cacheDir, 'expensive-marker.txt');
    writeFileSync(manifestPath, JSON.stringify({
      ...base,
      groups: {
        fixture: {
          phase: 0,
          kind: 'static',
          inputs: [fixtureScript, fixtureInputBefore],
          gates: [
            { id: 'fixture-pass', script: fixtureScript, args: ['--mode', 'pass'] },
            { id: 'fixture-fail-a', script: fixtureScript, args: ['--mode', 'fail-a'] },
            { id: 'fixture-fail-b', script: fixtureScript, args: ['--mode', 'fail-b'] }
          ]
        },
        later: {
          phase: 1,
          kind: 'static',
          inputs: [fixtureScript, fixtureInputBefore],
          gates: [{ id: 'fixture-later-static', script: fixtureScript, args: ['--mode', 'pass'] }]
        },
        expensive: {
          phase: 2,
          kind: 'browser',
          inputs: [fixtureScript, fixtureInputBefore],
          gates: [{ id: 'fixture-expensive', script: fixtureScript, args: ['--mode', 'marker', '--path', '{cacheDir}/expensive-marker.txt'] }]
        }
      },
      profiles: { test: ['fixture', 'later', 'expensive'] }
    }, null, 2));
    // A local run: the later static phase still runs after the first phase failed (one run lists every static failure);
    // only the browser phase is skipped. Under CI the later static phase is skipped too.
    const aggregate = await runWithEnv({ CI: '' }, 'test', '--no-cache', '--jobs', '3');
    if (aggregate.status !== 1) fail('runner fixture expected a failing exit', aggregate);
    const failedReport = JSON.parse(readFileSync(join(cacheDir, 'last-run.json'), 'utf8'));
    if (failedReport.counts?.FAIL !== 2 || failedReport.counts?.PASS !== 2 || failedReport.counts?.SKIP !== 1) fail('a local run did not finish the later static phase after a failure and skip only the browser phase', aggregate);
    const ciAggregate = await runWithEnv({ CI: 'true' }, 'test', '--no-cache', '--jobs', '3');
    const ciReport = JSON.parse(readFileSync(join(cacheDir, 'last-run.json'), 'utf8'));
    if (ciAggregate.status !== 1 || ciReport.counts?.SKIP !== 2) fail('a CI run did not stay fail-fast across phases', ciAggregate);
    const localAgain = await runWithEnv({ CI: '' }, 'test', '--no-cache', '--jobs', '3');
    if (localAgain.status !== 1) fail('runner fixture expected a failing exit', localAgain);
    if (existsSync(marker)) fail('expensive phase executed after preflight failure', aggregate);
    const rerunList = await run('rerun-failed', '--list');
    if (rerunList.status !== 0) fail('runner failed to list exact failed gates', rerunList);
    const rerunSelection = JSON.parse(rerunList.stdout);
    if (rerunSelection.gates.map((gate) => gate.id).sort().join(',') !== 'fixture-fail-a,fixture-fail-b') fail('rerun-failed selected passed siblings or skipped phases', rerunList);
  },

  async () => {
    const { dir, cacheDir, manifestPath, run, fail } = createContext('failure-output');
    // Failed gate sidecars preserve output past the 200 KB report cap, redact configured
    // secrets across stream chunk boundaries, and keep the console summary bounded.
    const secretSentinel = 'aio-qa-secret-sentinel-9c18d2f4';
    const outputPadLength = 64 * 1024 - Math.floor(secretSentinel.length / 2);
    const oversizedPayload = 'o'.repeat(220_000);
    const expectedLargeOutput = `${'x'.repeat(outputPadLength)}${secretSentinel}:${oversizedPayload}:stdout-end`;
    const failureOutputScript = join(dir, 'failure-output-fixture.mjs');
    const failureOutputScriptRef = relative(root, failureOutputScript).replaceAll('\\', '/');
    writeFileSync(failureOutputScript, [
      "if (process.env.AIO_QA_FIXTURE_FAIL === '1') {",
      "  const secret = process.env.AIO_QA_FIXTURE_SECRET;",
      "  process.stdout.write('x'.repeat(Number(process.env.AIO_QA_FIXTURE_PAD)) + secret + ':' + 'o'.repeat(220000) + ':stdout-end');",
      "  process.stderr.write('stderr secret=' + secret + '\\n');",
      '  process.exitCode = 1;',
      "} else { process.stdout.write('successful output'); }",
      ''
    ].join('\n'));
    writeFileSync(manifestPath, JSON.stringify({
      ...base,
      groups: { output: { phase: 0, kind: 'static', gates: [{
        id: 'failure-output-large',
        script: failureOutputScriptRef,
        env: { AIO_QA_FIXTURE_SECRET: secretSentinel, AIO_QA_FIXTURE_PAD: String(outputPadLength), AIO_QA_FIXTURE_FAIL: '1' }
      }] } },
      profiles: { test: ['output'] }
    }, null, 2));
    const largeFailure = await run('test', '--no-cache');
    if (largeFailure.status !== 1) fail('large failure-output fixture expected a failing gate', largeFailure);
    const largeFailureReport = JSON.parse(readFileSync(join(cacheDir, 'last-run.json'), 'utf8'));
    const largeFailureGate = largeFailureReport.results.find((result) => result.id === 'failure-output-large');
    if (!largeFailureGate?.failureOutput?.stdout || !largeFailureGate?.failureOutput?.stderr) fail('failed gate report did not link both output sidecars', largeFailure);
    const failureOutputDir = join(cacheDir, 'runs', largeFailureReport.runId, 'failure-output');
    const failureOutputFiles = readdirSync(failureOutputDir).sort();
    if (failureOutputFiles.length !== 2 || !failureOutputFiles.every((name) => name.endsWith('.txt'))) fail('failed gate output directory did not contain both artifact-collectable sidecars', largeFailure);
    const retainedStdout = readFileSync(largeFailureGate.failureOutput.stdout, 'utf8');
    const retainedStderr = readFileSync(largeFailureGate.failureOutput.stderr, 'utf8');
    const expectedRedactedOutput = expectedLargeOutput.replaceAll(secretSentinel, '[REDACTED]');
    if (retainedStdout.length <= 200_000 || retainedStdout !== expectedRedactedOutput) fail(`full failed stdout did not survive the runner cap or redact its sentinel (${retainedStdout.length} chars)`, largeFailure);
    if (retainedStderr !== 'stderr secret=[REDACTED]\n' || retainedStdout.includes(secretSentinel) || retainedStderr.includes(secretSentinel)) fail('retained failure sidecars exposed the configured secret sentinel', largeFailure);
    if (JSON.stringify(largeFailureGate).includes(secretSentinel)) fail('failed gate report retained the configured secret sentinel', largeFailure);
    if (`${largeFailure.stdout || ''}\n${largeFailure.stderr || ''}`.includes(secretSentinel)) fail('runner console output exposed the configured secret sentinel', largeFailure);
    if ((largeFailure.stdout || '').length + (largeFailure.stderr || '').length > 20_000) fail('runner console output exceeded the bounded failure-summary budget', largeFailure);

    writeFileSync(manifestPath, JSON.stringify({
      ...base,
      groups: { output: { phase: 0, kind: 'static', gates: [{
        id: 'failure-output-success',
        script: failureOutputScriptRef,
        env: { AIO_QA_FIXTURE_SECRET: secretSentinel, AIO_QA_FIXTURE_PAD: String(outputPadLength), AIO_QA_FIXTURE_FAIL: '0' }
      }] } },
      profiles: { test: ['output'] }
    }, null, 2));
    const successfulOutputRun = await run('test', '--no-cache');
    if (successfulOutputRun.status !== 0) fail('successful output fixture unexpectedly failed', successfulOutputRun);
    const successfulOutputReport = JSON.parse(readFileSync(join(cacheDir, 'last-run.json'), 'utf8'));
    if (existsSync(join(cacheDir, 'runs', successfulOutputReport.runId, 'failure-output'))) fail('successful run left failure output artifacts behind', successfulOutputRun);
    if (existsSync(join(cacheDir, 'runs', '.failure-output-staging', successfulOutputReport.runId))) fail('successful run left raw output spools behind', successfulOutputRun);
  },

  async () => {
    const { cacheDir, manifestPath, run, fail } = createContext('content-cache');
    writeFileSync(manifestPath, JSON.stringify({
      ...base,
      groups: {
        fixture: {
          phase: 0,
          kind: 'static',
          inputs: [fixtureScript, fixtureInputBefore],
          gates: [
            { id: 'fixture-pass-a', script: fixtureScript, args: ['--mode', 'pass-a'] },
            { id: 'fixture-pass-b', script: fixtureScript, args: ['--mode', 'pass-b'] }
          ]
        }
      }
    }, null, 2));
    const first = await run('test');
    if (first.status !== 0) fail('runner cache fixture first pass failed', first);
    const cacheManifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    cacheManifest.profiles.unrelated = ['fixture'];
    writeFileSync(manifestPath, JSON.stringify(cacheManifest, null, 2));
    const second = await run('test');
    if (second.status !== 0) fail('runner cache fixture second pass failed', second);
    const cachedReport = JSON.parse(readFileSync(join(cacheDir, 'last-run.json'), 'utf8'));
    if (cachedReport.counts?.CACHED !== 2 || cachedReport.durationMs > 2_000) fail('runner did not reuse content-keyed successful gates', second);

    // Same-size content differences must invalidate both successes. Swapping
    // immutable tracked fixtures avoids mutating the checkout during the gate.
    const changedManifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    changedManifest.groups.fixture.inputs = [fixtureScript, fixtureInputAfter];
    writeFileSync(manifestPath, JSON.stringify(changedManifest, null, 2));
    const changedInput = await run('test');
    if (changedInput.status !== 0 || JSON.parse(readFileSync(join(cacheDir, 'last-run.json'), 'utf8')).counts?.PASS !== 2) fail('runner reused stale input content', changedInput);
  },

  async () => {
    const { cacheDir, manifestPath, run, fail } = createContext('explicit-affected');
    writeFileSync(manifestPath, JSON.stringify({
      ...base,
      impactRules: [{ patterns: ['scripts/fixtures/**'], groups: ['fixture'] }],
      groups: {
        preflight: { phase: 0, kind: 'static', inputs: [fixtureScript, fixtureInputBefore], gates: [{ id: 'fixture-preflight', script: fixtureScript, args: ['--mode', 'pass'] }] },
        fixture: { phase: 1, kind: 'static', inputs: [fixtureScript, fixtureInputBefore], gates: [{ id: 'fixture-affected', script: fixtureScript, args: ['--mode', 'pass'] }] }
      },
      profiles: { test: ['preflight', 'fixture'] }
    }, null, 2));
    const explicitAffected = await run('affected', '--files', 'scripts/fixtures/qa-gate-fixture.mjs', '--list');
    if (explicitAffected.status !== 0) fail('runner explicit affected file selection failed', explicitAffected);
    const affectedSelection = JSON.parse(explicitAffected.stdout);
    if (affectedSelection.changeSource !== 'explicit-files' || affectedSelection.groups.join(',') !== 'preflight,fixture') fail('runner did not isolate affected selection to the explicit task file set', explicitAffected);
    const spacedFiles = await run('affected', '--files', 'scripts/fixtures/qa-gate-fixture.mjs', 'index.html', '--list');
    if (spacedFiles.status !== 2 || !/comma-separated/.test(spacedFiles.stderr)) fail('P2113 runner accepted space-separated --files paths and silently dropped all but the first', spacedFiles);
    const sessionStart = await run('session-start', '--session', 'behavior-fixture');
    if (sessionStart.status !== 0 || !existsSync(join(cacheDir, 'sessions', 'behavior-fixture.json'))) fail('runner did not create a task-session baseline', sessionStart);

    writeFileSync(manifestPath, JSON.stringify({
      ...base,
      impactRules: [{ patterns: ['scripts/**', 'index.html'], groups: ['fixture'] }],
      groups: {
        preflight: { phase: 0, kind: 'static', inputs: ['scripts/fixtures/**'], gates: [{ id: 'preflight', script: fixtureScript }] },
        fixture: { phase: 1, kind: 'static', inputs: ['scripts/**'], gates: [
          { id: 'target', script: 'scripts/ci-syntax-check.mjs', dependsOn: ['dependency'] },
          { id: 'dependency', script: fixtureScript },
          { id: 'unrelated', script: 'scripts/generate-workspace-state.mjs' }
        ] },
        external: { phase: 2, kind: 'external', inputs: ['scripts/**'], gates: [
          { id: 'live-target', script: 'scripts/ci-syntax-check.mjs' }
        ] }
      }
    }, null, 2));
    const leaf = await run('affected', '--files', 'scripts/ci-syntax-check.mjs', '--list');
    if (leaf.status !== 0 || JSON.parse(leaf.stdout).gates.map((gate) => gate.id).join(',') !== 'preflight,target,dependency') fail('test edit lost dependencies or selected unrelated siblings', leaf);
    for (const files of ['scripts/fetch-data.mjs', 'scripts/generate-workspace-state.mjs', 'scripts/ci-syntax-check.mjs,index.html']) {
      const broad = await run('affected', '--files', files, '--list');
      if (broad.status !== 0 || JSON.parse(broad.stdout).gates.length !== 4) fail('producer or mixed edit lost conservative coverage', broad);
    }
  },

  async () => {
    const { dir, cacheDir, manifestPath, runnerEnv, fail } = createContext('unicode-paths');
    writeFileSync(manifestPath, JSON.stringify({
      ...base,
      impactRules: [{ patterns: ['**'], groups: ['fixture'] }],
      groups: {
        preflight: { phase: 0, kind: 'static', inputs: [fixtureScript], gates: [{ id: 'fixture-preflight', script: fixtureScript, args: ['--mode', 'pass'] }] },
        fixture: { phase: 1, kind: 'static', inputs: [fixtureScript], gates: [{ id: 'fixture-affected', script: fixtureScript, args: ['--mode', 'pass'] }] }
      }
    }, null, 2));
    // P2113: the automatic selectors must also keep each path intact. The real CLI in a disposable repo sees the
    // same Git quoting and checkout as a working session, without editing a developer's tracked files.
    const pathRepo = join(dir, 'path-repo');
    for (const file of ['scripts/qa-runner.mjs', 'scripts/lib/atomic-write.mjs', 'scripts/lib/browser-evidence.mjs', 'scripts/lib/qa-failure-cause.mjs', 'scripts/lib/qa-live-data.mjs']) {
      const target = join(pathRepo, file);
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(join(root, file), target);
    }
    const pathGit = async (...args) => {
      const result = await spawnAsync('git', args, { cwd: pathRepo });
      if (result.status !== 0) fail(`path fixture git ${args[0]} failed`, result);
    };
    const trackedPath = '한글 자료.md';
    const untrackedPath = '한글 초안.md';
    await pathGit('init');
    await pathGit('config', 'core.quotePath', 'true');
    writeFileSync(join(pathRepo, trackedPath), 'before');
    await pathGit('add', '.');
    await pathGit('-c', 'user.name=AIO fixture', '-c', 'user.email=fixture@aio.test', '-c', 'commit.gpgSign=false', 'commit', '-m', 'path fixture');
    writeFileSync(join(pathRepo, untrackedPath), 'before');
    const runPathFixture = (...args) => spawnAsync(process.execPath, ['scripts/qa-runner.mjs', ...args], { cwd: pathRepo, env: runnerEnv });
    const pathBaseline = await runPathFixture('session-start', '--session', 'quoted-paths');
    if (pathBaseline.status !== 0) fail('P2113 path fixture did not capture its baseline', pathBaseline);
    const pathFiles = JSON.parse(readFileSync(join(cacheDir, 'sessions', 'quoted-paths.json'), 'utf8')).files;
    const beforeDigest = createHash('sha256').update('before').digest('hex');
    if (pathFiles[trackedPath] !== beforeDigest || pathFiles[untrackedPath] !== beforeDigest) fail('P2113 session baseline did not hash the actual Unicode paths', pathBaseline);
    writeFileSync(join(pathRepo, trackedPath), 'after');
    writeFileSync(join(pathRepo, untrackedPath), 'after');
    await pathGit('add', trackedPath);
    const expectedPaths = [trackedPath, untrackedPath].sort().join('\0');
    for (const flags of [['--session', 'quoted-paths'], ['--since', 'HEAD'], []]) {
      const selection = await runPathFixture('affected', ...flags, '--list');
      if (selection.status !== 0 || JSON.parse(selection.stdout).changedFiles.join('\0') !== expectedPaths) {
        fail(`P2113 runner did not select both Unicode paths via ${flags[0] || 'working tree'}`, selection);
      }
    }
  },

  async () => {
    const { cacheDir, manifestPath, run, fail } = createContext('browser-concurrency');
    writeFileSync(manifestPath, JSON.stringify({
      ...base, profiles: { test: ['browser'] },
      groups: { browser: { phase: 0, kind: 'browser', inputs: ['scripts/fixtures/**'], gates: ['a', 'b', 'solo', 'c', 'd'].map((id) => ({
        id, script: fixtureScript, exclusive: id === 'solo',
        args: ['--mode', 'timed', '--record', '{cacheDir}/events.jsonl', '--label', id]
      })) } }
    }, null, 2));
    for (const jobs of [2, 1]) {
      mkdirSync(cacheDir, { recursive: true });
      writeFileSync(join(cacheDir, 'events.jsonl'), '');
      const result = await run('test', '--no-cache', '--browser-jobs', String(jobs));
      if (result.status !== 0) fail('browser scheduling fixture failed', result);
      const events = readFileSync(join(cacheDir, 'events.jsonl'), 'utf8').trim().split('\n').map((line) => JSON.parse(line));
      const active = new Set();
      let peak = 0;
      for (const { id, event } of events) {
        if (event === 'start') {
          if (active.has(id) || active.has('solo') || (id === 'solo' && active.size)) fail('exclusive gate overlapped another gate', result);
          active.add(id);
          peak = Math.max(peak, active.size);
        } else if (!active.delete(id)) fail('gate completion was not paired with a start', result);
      }
      if (events.length !== 10 || active.size || peak !== jobs) fail('browser concurrency cap or serial override failed', result);
    }
  },

  async () => {
    const { cacheDir, manifestPath, run, fail } = createContext('failed-batch');
    // ── P1265/E2-C6 P0: run identity — failed-batch preservation, exact rerun selection,
    // corrupt cache/report causes, concurrent runner isolation ──
    writeFileSync(manifestPath, JSON.stringify({
      ...base,
      groups: {
        fixture: { phase: 0, kind: 'static', inputs: [fixtureScript], gates: [
          { id: 'batch-fail', script: fixtureScript, args: ['--mode', 'fail-a'] },
          { id: 'batch-pass', script: fixtureScript, args: ['--mode', 'pass'] }
        ] },
        unrelated: { phase: 0, kind: 'static', inputs: [fixtureScript], gates: [
          { id: 'unrelated-pass', script: fixtureScript, args: ['--mode', 'pass'] }
        ] }
      },
      profiles: { test: ['fixture'], unrelated: ['unrelated'] }
    }, null, 2));
    const batchRun = await run('test', '--no-cache');
    if (batchRun.status !== 1) fail('failed-batch fixture expected a failing run', batchRun);
    const unrelatedRun = await run('unrelated', '--no-cache');
    if (unrelatedRun.status !== 0) fail('unrelated fixture run failed', unrelatedRun);
    const rerunAfterUnrelated = await run('rerun-failed', '--list');
    if (rerunAfterUnrelated.status !== 0) fail('rerun-failed lost the failed batch after an unrelated successful run', rerunAfterUnrelated);
    const rerunIds = JSON.parse(rerunAfterUnrelated.stdout).gates.map((gate) => gate.id).sort();
    if (rerunIds.join(',') !== 'batch-fail') fail(`rerun-failed did not select the exact preserved batch, got ${rerunIds.join(',') || 'none'}`, rerunAfterUnrelated);
    writeFileSync(manifestPath, JSON.stringify({
      ...base,
      groups: { fixture: { phase: 0, kind: 'static', inputs: [fixtureScript], gates: [
        { id: 'batch-fail', script: fixtureScript, args: ['--mode', 'pass'] }
      ] } },
      profiles: { test: ['fixture'] }
    }, null, 2));
    const resolvedRun = await run('test', '--no-cache');
    if (resolvedRun.status !== 0) fail('batch-resolving run failed', resolvedRun);
    if (existsSync(join(cacheDir, 'failed-batch.json'))) fail('failed batch was not cleared after a run covered and passed every batch gate', resolvedRun);
    const emptyRerun = await run('rerun-failed');
    if (emptyRerun.status !== 2 || !/FAIL gate가 없습니다/.test(emptyRerun.stderr)) fail('rerun-failed did not refuse an empty failure batch with an explicit cause', emptyRerun);

    // Same identity PASS -> --no-cache FAIL -> rerun-failed must run the gate for real.
    const togglePath = join(cacheDir, 'toggle-state.txt');
    writeFileSync(manifestPath, JSON.stringify({
      ...base,
      groups: { fixture: { phase: 0, kind: 'static', inputs: [fixtureScript], gates: [
        { id: 'toggle-gate', script: fixtureScript, args: ['--mode', 'toggle', '--path', '{cacheDir}/toggle-state.txt'] }
      ] } },
      profiles: { test: ['fixture'] }
    }, null, 2));
    writeFileSync(togglePath, 'pass');
    const togglePass = await run('test');
    if (togglePass.status !== 0) fail('A25 toggle fixture did not pass first', togglePass);
    writeFileSync(togglePath, 'fail');
    const toggleFail = await run('test', '--no-cache');
    if (toggleFail.status !== 1) fail('A25 toggle fixture did not fail under --no-cache', toggleFail);
    const cacheAfterFail = JSON.parse(readFileSync(join(cacheDir, 'success-cache.json'), 'utf8'));
    if (cacheAfterFail.gates?.['toggle-gate']) fail('A25 a failing gate kept its cached success', toggleFail);
    const toggleRetry = await run('rerun-failed');
    const toggleRetryReport = JSON.parse(readFileSync(join(cacheDir, 'last-run.json'), 'utf8'));
    if (toggleRetry.status !== 1 || toggleRetryReport.counts?.CACHED) fail('A25 rerun-failed resolved a failure from an older cached success instead of running the gate', toggleRetry);
    // A failed id that no longer names a gate makes the retry refuse, not exit 0 with nothing run.
    writeFileSync(manifestPath, JSON.stringify({
      ...base,
      groups: { fixture: { phase: 0, kind: 'static', inputs: [fixtureScript], gates: [
        { id: 'toggle-gate-renamed', script: fixtureScript, args: ['--mode', 'pass'] }
      ] } },
      profiles: { test: ['fixture'] }
    }, null, 2));
    const orphanRetry = await run('rerun-failed');
    if (orphanRetry.status !== 2 || !/현재 manifest에 없습니다/.test(orphanRetry.stderr)) fail('A26 rerun-failed with an unresolved failed id did not exit 2 with its cause', orphanRetry);
    writeFileSync(togglePath, 'pass');
    rmSync(join(cacheDir, 'failed-batch.json'), { force: true });

    writeFileSync(join(cacheDir, 'success-cache.json'), '{corrupt-json');
    const corruptCacheRun = await run('test');
    if (corruptCacheRun.status !== 0) fail('run under a corrupt success cache failed', corruptCacheRun);
    const corruptCacheReport = JSON.parse(readFileSync(join(cacheDir, 'last-run.json'), 'utf8'));
    if (corruptCacheReport.counts?.CACHED) fail('a corrupt success cache produced cache hits instead of re-running', corruptCacheRun);
    if (!/unreadable/.test(corruptCacheRun.stderr)) fail('a corrupt success cache was not reported with its cause', corruptCacheRun);

    writeFileSync(join(cacheDir, 'failed-batch.json'), 'not-json-at-all');
    const corruptBatchRun = await run('rerun-failed');
    if (corruptBatchRun.status !== 2 || !/unreadable/.test(corruptBatchRun.stderr)) fail('a corrupt failed batch was not rejected with its cause', corruptBatchRun);

    writeFileSync(manifestPath, JSON.stringify({
      ...base,
      groups: {
        concFail: { phase: 0, kind: 'static', inputs: [fixtureScript], gates: [{ id: 'conc-fail', script: fixtureScript, args: ['--mode', 'fail-a'] }] },
        concPass: { phase: 0, kind: 'static', inputs: [fixtureScript], gates: [{ id: 'conc-pass', script: fixtureScript, args: ['--mode', 'pass'] }] }
      },
      profiles: { concfail: ['concFail'], concpass: ['concPass'] }
    }, null, 2));
    const [concFailRun, concPassRun] = await Promise.all([run('concfail', '--no-cache'), run('concpass', '--no-cache')]);
    if (concFailRun.status !== 1 || concPassRun.status !== 0) fail('concurrent runners produced the wrong exit codes', concFailRun);
    const concBatch = JSON.parse(readFileSync(join(cacheDir, 'failed-batch.json'), 'utf8'));
    if ((concBatch.gateIds || []).join(',') !== 'conc-fail') fail(`concurrent run contaminated the failed batch: ${JSON.stringify(concBatch.gateIds)}`, concFailRun);
    const runReports = readdirSync(join(cacheDir, 'runs')).filter((name) => name.endsWith('.json')).map((name) => JSON.parse(readFileSync(join(cacheDir, 'runs', name), 'utf8')));
    const sawConcFail = runReports.some((report) => (report.results || []).some((item) => item.id === 'conc-fail' && item.status === 'FAIL'));
    const sawConcPass = runReports.some((report) => (report.results || []).some((item) => item.id === 'conc-pass' && item.status === 'PASS'));
    if (!sawConcFail || !sawConcPass) fail('per-run reports did not preserve both concurrent results independently', concFailRun);
  },

  async () => {
    const { dir, cacheDir, manifestPath, run, fail } = createContext('candidate-binding');
    // Partial runs and failed-only recovery cannot mint or overwrite full evidence.
    const releaseManifest = { ...base, groups: { fixture: { phase: 0, kind: 'static', gates: [
      { id: 'release-pass', script: fixtureScript, inputs: ['dependency.txt', 'new-module.js'], args: ['--mode', 'pass'] }
    ] } }, profiles: { full: ['fixture'], fast: ['fixture'] } };
    writeFileSync(manifestPath, JSON.stringify(releaseManifest));
    const fullProof = await run('full', '--no-cache');
    if (fullProof.status !== 0) fail('P1518 full fixture failed', fullProof);
    const fullEvidence = readFileSync(join(cacheDir, 'verified-tree.json'), 'utf8');
    if (JSON.parse(fullEvidence).schemaVersion !== 'aio-qa-verified-tree.v2') fail('P1518 missing full evidence schema');
    const partialProof = await run('fast', '--no-cache');
    if (partialProof.status !== 0 || readFileSync(join(cacheDir, 'verified-tree.json'), 'utf8') !== fullEvidence) fail('P1518 partial run overwrote release evidence', partialProof);
    const candidateRepo = join(dir, 'candidate-repo');
    mkdirSync(candidateRepo, { recursive: true });
    const git = (...args) => spawnAsync('git', args, { cwd: candidateRepo });
    const runCandidate = (...args) => spawnAsync(process.execPath, ['scripts/qa-runner.mjs', ...args], {
      cwd: root,
      env: { ...process.env, CI: 'false', AIO_QA_MANIFEST_PATH: manifestPath, AIO_QA_CACHE_DIR: cacheDir, AIO_QA_CANDIDATE_REPO: candidateRepo }
    });
    await git('init');
    await git('config', 'user.email', 'fixture@aio.test');
    await git('config', 'user.name', 'fixture');
    const attributes = '*.cmd text eol=crlf\n';
    // P3-QA-02: exercise the real candidate CLI with a blob larger than spawnSync's default buffer.
    const largeBlob = Buffer.alloc(1024 * 1024 + 1);
    writeFileSync(join(candidateRepo, 'large.bin'), largeBlob);
    writeFileSync(join(candidateRepo, '.gitattributes'), attributes);
    writeFileSync(join(candidateRepo, 'windows.cmd'), 'before\r\n');
    writeFileSync(join(candidateRepo, 'task.txt'), 'v1\n');
    writeFileSync(join(candidateRepo, 'dependency.txt'), 'base\n');
    await git('add', 'task.txt', 'dependency.txt', '.gitattributes', 'windows.cmd', 'large.bin');
    const initCommit = await git('commit', '-m', 'init');
    if (initCommit.status !== 0) fail('candidate fixture could not create its isolated repo', initCommit);
    const digest = (content) => createHash('sha256').update(content).digest('hex');
    const writeVerifiedTree = (runLabel, files) => writeFileSync(join(cacheDir, 'verified-tree.json'), JSON.stringify({
      ...JSON.parse(fullEvidence), runId: runLabel, files: { 'dependency.txt': digest('base\n'), '.gitattributes': digest(attributes), 'windows.cmd': digest('before\r\n'), 'large.bin': digest(largeBlob), ...files }, taskFiles: files
    }, null, 2));
    writeVerifiedTree('fixture-verify-1', { 'task.txt': digest('v2\n') });
    writeFileSync(join(candidateRepo, 'task.txt'), 'v2\n');
    await git('add', 'task.txt');
    writeFileSync(join(candidateRepo, 'task.txt'), 'v3\n');
    const partialStage = await runCandidate('candidate', '--files', 'task.txt');
    if (partialStage.status !== 1 || !/staged-differs-from-worktree/.test(partialStage.stderr)) fail('candidate accepted a partially staged tree', partialStage);
    await git('add', 'task.txt');
    const postQaDrift = await runCandidate('candidate', '--files', 'task.txt');
    if (postQaDrift.status !== 1 || !/changed-after-qa-verification/.test(postQaDrift.stderr)) fail('candidate accepted a tree changed after QA verification', postQaDrift);
    writeVerifiedTree('fixture-verify-2', { 'task.txt': digest('v3\n') });
    writeFileSync(join(candidateRepo, 'extra.txt'), 'x\n');
    await git('add', 'extra.txt');
    const unverifiedFile = await runCandidate('candidate', '--files', 'task.txt');
    if (unverifiedFile.status !== 1 || !/staged-file-not-verified/.test(unverifiedFile.stderr)) fail('candidate accepted an unverified staged file', unverifiedFile);
    // An extra file can match the verified WORKTREE while its INDEX is different.
    writeFileSync(join(candidateRepo, 'extra.txt'), 'worktree-after-stage\n');
    writeVerifiedTree('fixture-extra-partial', { 'task.txt': digest('v3\n'), 'extra.txt': digest('worktree-after-stage\n') });
    const extraPartial = await runCandidate('candidate', '--files', 'task.txt');
    if (extraPartial.status !== 1 || !/staged-differs-from-worktree/.test(extraPartial.stderr)) fail('P1518 candidate accepted a partially staged extra file', extraPartial);
    await git('rm', '--cached', '-f', 'extra.txt');
    writeVerifiedTree('fixture-clean', { 'task.txt': digest('v3\n') });
    const cleanCandidate = await runCandidate('candidate', '--files', 'task.txt');
    if (cleanCandidate.status !== 0) fail('candidate rejected a staged tree identical to the QA-verified tree', cleanCandidate);
    // Both unchanged dependencies (above) and staged tasks may have a different checkout EOL.
    writeFileSync(join(candidateRepo, 'windows.cmd'), 'after\r\n');
    await git('add', 'windows.cmd');
    writeVerifiedTree('fixture-staged-crlf', { 'task.txt': digest('v3\n'), 'windows.cmd': digest('after\r\n') });
    const stagedCrlf = await runCandidate('candidate', '--files', 'windows.cmd');
    if (stagedCrlf.status !== 0) fail('P1518 candidate rejected verified CRLF checkout with a normalized index', stagedCrlf);
    writeFileSync(join(candidateRepo, 'windows.cmd'), 'after\n');
    const changedEol = await runCandidate('candidate', '--files', 'windows.cmd');
    if (changedEol.status !== 1 || !/changed-after-qa-verification/.test(changedEol.stderr)) fail('P1518 candidate missed checkout byte drift after QA', changedEol);
    await git('restore', '--source=HEAD', '--staged', '--worktree', '--', 'windows.cmd');

    writeVerifiedTree('fixture-unstaged-dependency', { 'task.txt': digest('v3\n'), 'dependency.txt': digest('qa-only\n') });
    writeFileSync(join(candidateRepo, 'dependency.txt'), 'qa-only\n');
    const omittedDependency = await runCandidate('candidate', '--files', 'task.txt');
    if (omittedDependency.status !== 1 || !/index-dependency-not-verified/.test(omittedDependency.stderr)) fail('P1518 candidate ignored a QA-only dependency missing from index', omittedDependency);
    writeVerifiedTree('fixture-new-dependency', { 'task.txt': digest('v3\n'), 'new-module.js': digest('new-code\n') });
    const newDependency = await runCandidate('candidate', '--files', 'task.txt');
    if (newDependency.status !== 1 || !/qa-input-missing-from-index/.test(newDependency.stderr)) fail('P1518 candidate ignored an unstaged new module consumed by QA', newDependency);

    const downgradedProof = JSON.parse(readFileSync(join(cacheDir, 'verified-tree.json'), 'utf8'));
    downgradedProof.profile = 'rerun-failed';
    writeFileSync(join(cacheDir, 'verified-tree.json'), JSON.stringify(downgradedProof));
    const retryCandidate = await runCandidate('candidate', '--files', 'task.txt');
    if (retryCandidate.status !== 2 || !/full --no-cache/.test(retryCandidate.stderr)) fail('P1518 candidate accepted failed-only evidence', retryCandidate);
  },

  async () => {
    const { dir, manifestPath, run, runWithEnv, fail } = createContext('impact-and-guards');
    // P1265/E2-C6 P1: gate-level impact entries add exactly the named gate without
    // widening to the whole group (single-owner dedup compensation).
    writeFileSync(manifestPath, JSON.stringify({
      ...base,
      impactRules: [
        { patterns: ['worker/**'], groups: ['cloudflare'], gates: ['data-plane'] },
        { patterns: ['v2/apps/web/index.html'], gates: ['data-plane'] },
        { patterns: ['public-data/**'], groups: ['data'] }
      ],
      groups: {
        preflight: { phase: 0, kind: 'static', inputs: ['scripts/fixtures/**'], gates: [{ id: 'preflight', script: fixtureScript }] },
        cloudflare: { phase: 1, kind: 'static', inputs: ['scripts/fixtures/**'], gates: [{ id: 'cf-gate', script: fixtureScript }] },
        data: { phase: 1, kind: 'static', inputs: ['scripts/fixtures/**'], gates: [
          { id: 'data-plane', script: fixtureScript },
          { id: 'data-other', script: fixtureScript }
        ] }
      },
      profiles: { test: ['preflight'] }
    }, null, 2));
    const gateOnly = await run('affected', '--files', 'v2/apps/web/index.html', '--list');
    if (gateOnly.status !== 0 || JSON.parse(gateOnly.stdout).gates.map(g => g.id).sort().join(',') !== 'data-plane,preflight') {
      fail('a gates-only rule must not add an undefined group', gateOnly);
    }
    const workerEdit = await run('affected', '--files', 'worker/data-plane.js', '--list');
    if (workerEdit.status !== 0) fail('gate-level impact affected selection failed', workerEdit);
    const workerGates = JSON.parse(workerEdit.stdout).gates.map((gate) => gate.id).sort();
    if (workerGates.join(',') !== 'cf-gate,data-plane,preflight') fail(`gate-level impact must add exactly the named gate, got ${workerGates.join(',')}`, workerEdit);
    const dataEdit = await run('affected', '--files', 'public-data/data.json', '--list');
    if (dataEdit.status !== 0) fail('group-level impact affected selection failed', dataEdit);
    const dataGates = JSON.parse(dataEdit.stdout).gates.map((gate) => gate.id).sort();
    if (dataGates.join(',') !== 'data-other,data-plane,preflight') fail(`group impact must keep its own gates, got ${dataGates.join(',')}`, dataEdit);

    // v60.46 (static-dynamic audit rec. 8): a data run — the data-commit profile a producer runs before its push, or
    // --data-run in the reduced-scope CI of a data-only commit — runs data gates only; every other selection is unchanged.
    writeFileSync(manifestPath, JSON.stringify({
      ...base,
      originScopes: { 'refresh-data': ['data'] },
      groups: {
        preflight: { phase: 0, kind: 'static', inputs: ['scripts/fixtures/**'], gates: [
          { id: 'pre-code', inputClass: 'code', script: fixtureScript },
          { id: 'pre-data', inputClass: 'data', script: fixtureScript }
        ] },
        data: { phase: 1, kind: 'static', inputs: ['scripts/fixtures/**'], gates: [
          { id: 'data-data', inputClass: 'data', script: fixtureScript },
          { id: 'data-code', inputClass: 'code', script: fixtureScript },
          { id: 'data-undeclared', script: fixtureScript }
        ] }
      },
      profiles: { test: ['preflight', 'data'] }
    }, null, 2));
    const selection = async (...args) => {
      const result = await run(...args, '--list');
      if (result.status !== 0) fail(`data-run selection failed for ${args.join(' ')}`, result);
      return JSON.parse(result.stdout).gates.map((gate) => gate.id).sort().join(',');
    };
    if (await selection('data-commit', '--origin', 'refresh-data') !== 'data-data,pre-data') fail('v60.50 the data-commit profile runs data gates only');
    if (await selection('--group', 'data', '--data-run') !== 'data-data') fail('v60.50 --data-run runs data gates only');
    if (await selection('--group', 'data') !== 'data-code,data-data,data-undeclared') fail('v60.46 a source run keeps every gate');
    if (await selection('test') !== 'data-code,data-data,data-undeclared,pre-code,pre-data') fail('v60.46 a profile run keeps every gate');

    // 2026-12-10 (publish guard): in a data run only a gate declared publishGuard refuses the commit. A failing data gate
    // that is not a guard is ADVISORY there (exit 0), lands in the held-check list, and still fails a source run.
    const heldPath = join(dir, 'held-checks.jsonl');
    const guardManifest = (guardFails) => JSON.stringify({
      ...base,
      originScopes: { 'refresh-data': ['data'] },
      groups: {
        preflight: { phase: 0, kind: 'static', inputs: ['scripts/fixtures/**'], gates: [{ id: 'pre-data', inputClass: 'data', publishGuard: false, script: fixtureScript }] },
        data: { phase: 1, kind: 'static', inputs: ['scripts/fixtures/**'], gates: [
          { id: 'aux-fails', inputClass: 'data', publishGuard: false, script: fixtureScript, args: ['--mode', 'fail-aux'] },
          { id: 'undeclared-fails', inputClass: 'data', script: fixtureScript, args: ['--mode', 'fail-undeclared'] },
          { id: 'guard', inputClass: 'data', publishGuard: true, script: fixtureScript, args: ['--mode', guardFails ? 'fail-guard' : 'pass'] }
        ] }
      },
      profiles: { test: ['preflight', 'data'] }
    }, null, 2);
    writeFileSync(manifestPath, guardManifest(false));
    const heldRun = await runWithEnv({ AIO_QA_HELD_CHECKS_FILE: heldPath }, 'data-commit', '--origin', 'refresh-data', '--no-cache');
    if (heldRun.status !== 0) fail('2026-12-10 a failing data gate that is not a publish guard must not refuse a data run', heldRun);
    const held = existsSync(heldPath) ? readFileSync(heldPath, 'utf8').trim().split('\n').map((line) => JSON.parse(line)) : [];
    if (held.map((row) => row.id).sort().join(',') !== 'aux-fails,undeclared-fails' || !held.every((row) => /intentional fail-/.test(row.cause))) {
      fail(`2026-12-10 the held-check list names each held check with its cause, got ${JSON.stringify(held)}`, heldRun);
    }
    if (!/\[qa\] ADVISORY aux-fails/.test(heldRun.stderr) || !/advisory=2/.test(heldRun.stdout)) fail('2026-12-10 a held check is reported as ADVISORY and counted', heldRun);
    const sourceRun = await run('--group', 'data', '--no-cache');
    if (sourceRun.status !== 1 || !/\[qa\] FAIL aux-fails/.test(sourceRun.stderr)) fail('2026-12-10 the same gate still fails a source run (push CI, local, watchdog)', sourceRun);
    writeFileSync(manifestPath, guardManifest(true));
    const guardRun = await run('data-commit', '--origin', 'refresh-data', '--no-cache');
    if (guardRun.status !== 1 || !/\[qa\] FAIL guard/.test(guardRun.stderr)) fail('2026-12-10 a failing publish guard refuses the data run', guardRun);

    const watchManifest = (guardFails) => JSON.stringify({
      ...base,
      groups: {
        external: { phase: 0, kind: 'static', inputs: ['scripts/fixtures/**'], gates: [{ id: 'plane', script: fixtureScript }] },
        data: { phase: 1, kind: 'static', inputs: ['scripts/fixtures/**'], gates: [
          { id: 'aux-fails', inputClass: 'data', publishGuard: false, watchdog: true, script: fixtureScript, args: ['--mode', 'fail-aux'] },
          { id: 'guard', inputClass: 'data', publishGuard: true, watchdog: true, script: fixtureScript, args: ['--mode', guardFails ? 'fail-guard' : 'pass'] }
        ] }
      },
      profiles: { watchdog: ['external'] }
    }, null, 2);
    writeFileSync(manifestPath, watchManifest(false));
    const watchRun = await run('watchdog', '--no-cache');
    if (watchRun.status !== 0 || !/\[qa\] ADVISORY aux-fails/.test(watchRun.stderr)) fail('2026-12-10 a re-run data gate that is not a publish guard must not turn the watchdog red', watchRun);
    writeFileSync(manifestPath, watchManifest(true));
    const watchGuardRun = await run('watchdog', '--no-cache');
    if (watchGuardRun.status !== 1 || !/\[qa\] FAIL guard/.test(watchGuardRun.stderr)) fail('2026-12-10 a failing publish guard turns the watchdog red', watchGuardRun);

    // A failure reports its cause rows first, even when warnings fill the 30-line tail.
    const { failureCauseLines } = await import('./lib/qa-failure-cause.mjs');
    const noisy = ['Data lineage audit: 38 artifacts | mode=strict PASS=33 WARN=4 FAIL=1', 'PASS a.json', 'FAIL market-temperature.json policy=x', '     FAIL: lineage timestamp is unexpectedly in the future',
      ...Array.from({ length: 40 }, (_, i) => `     NESTED-WARN n${i}.json nested artifact declares no freshness timestamp`), 'Data lineage audit: 38 artifacts | mode=strict PASS=38 WARN=0 FAIL=0'].join('\n');
    const causes = failureCauseLines(noisy);
    if (causes.length !== 3 || !causes.some((line) => line.startsWith('FAIL: lineage timestamp')) || causes.some((line) => /NESTED-WARN|FAIL=0/.test(line))) fail(`failure cause lines must pick the FAIL rows out of warning noise, got ${JSON.stringify(causes)}`);
    if (failureCauseLines('AssertionError [ERR_ASSERTION]: x\nAssertionError [ERR_ASSERTION]: x\n    at check').length !== 1) fail('failure cause lines must drop duplicates');
  }
];

const CONCURRENCY = Math.max(1, Math.min(4, Number(process.env.AIO_QA_JOBS) || 4));
try {
  let cursor = 0;
  let firstError = null;
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, scenarios.length) }, async () => {
    while (!firstError && cursor < scenarios.length) {
      const idx = cursor++;
      try {
        await scenarios[idx]();
      } catch (error) {
        if (!firstError) firstError = error;
      }
    }
  }));
  if (firstError) throw firstError;
  console.log('QA runner behavior OK: phase barriers, failed-only retry, content cache invalidation, task scope, test dependencies, bounded concurrency, exclusive timing gates, failed-batch preservation, corrupt cache/report causes, concurrent run isolation and commit-candidate binding.');
} catch (error) {
  console.error(error?.message || String(error));
  process.exitCode = 1;
} finally {
  rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
}
