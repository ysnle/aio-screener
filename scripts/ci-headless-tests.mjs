// Phase 2 [B5] — headless run of the in-browser unit test suite (js/aio-tests.js, AIO.runTests()).
// 왜: 836개 브라우저 콘솔 전용 테스트가 push 시점에 전혀 실행되지 않아 런타임 회귀(P557 등)가
// 배포 게이트를 통과하고 라이브에서 발견됐다(FABLE-SYSTEM-DIAGNOSIS-2026-07-02.md §4 B5).
// 이 스크립트가 Playwright로 로컬 정적 서빙 → AIO.loadTests() → AIO.runTests()를 실행해
// 그 빈 칸을 메운다.
//
// 모든 실패는 회귀로 보고한다. 외부 네트워크는 전부 차단(route abort)해 CI가
// Yahoo/FMP 등에 부하를 주지 않고 항상 동일한 offline/seed-fallback 상태로 측정되게 한다.

import { chromium } from 'playwright';
import { spawnSync } from 'node:child_process';
import { startLocalServer, freePort } from './lib/browser-gate.mjs';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve, dirname, join } from 'node:path';
import { tmpdir } from 'node:os';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const root = resolve(scriptDir, '..');
const shardArg = process.argv.find((value) => /^--shard=\d+\/\d+$/.test(value)) || '--shard=1/1';
const groupsArg = process.argv.find((value) => value.startsWith('--groups=')) || null;
const GROUP_IDS = groupsArg
  ? [...new Set(groupsArg.slice('--groups='.length).split(',').map((value) => value.trim().toUpperCase()).filter(Boolean))]
  : [];
if (groupsArg && (!GROUP_IDS.length || GROUP_IDS.some((id) => !/^G\d{3}$/.test(id)))) throw new Error(`invalid headless groups: ${groupsArg}`);
if (groupsArg && process.argv.some((value) => value.startsWith('--shard=') && value !== '--shard=1/1')) throw new Error('--groups cannot be combined with a multi-shard selection');
const shardMatch = shardArg.match(/^--shard=(\d+)\/(\d+)$/);
const SHARD_INDEX = Number(shardMatch?.[1]);
const SHARD_COUNT = Number(shardMatch?.[2]);
if (!Number.isInteger(SHARD_INDEX) || !Number.isInteger(SHARD_COUNT) || SHARD_INDEX < 1 || SHARD_COUNT < 1 || SHARD_INDEX > SHARD_COUNT) {
  throw new Error(`invalid headless shard: ${shardArg}`);
}
const SHARD_LABEL = `${SHARD_INDEX}/${SHARD_COUNT}`;
const SELECTION_LABEL = GROUP_IDS.length ? GROUP_IDS.join(',') : `shard=${SHARD_LABEL}`;
const PORT = (Number(process.env.CI_TEST_PORT) || await freePort());
const BASE_URL = `http://127.0.0.1:${PORT}/index.html`;
const RUNTIME_ALLOWLIST_PATH = resolve(root, 'architecture/browser-error-allowlist.json');
let activeServer = null;
let activeBrowser = null;
let cleanupPromise = null;

function stopServerTree(server) {
  if (!server?.pid) return;
  try { server.kill('SIGTERM'); } catch (_) {}
  if (process.platform === 'win32') {
    spawnSync('taskkill.exe', ['/PID', String(server.pid), '/T', '/F'], { stdio: 'ignore' });
  }
}

function cleanup() {
  if (cleanupPromise) return cleanupPromise;
  cleanupPromise = (async () => {
    try { if (activeBrowser) await activeBrowser.close(); } catch (_) {}
    stopServerTree(activeServer);
    activeBrowser = null;
    activeServer = null;
  })();
  return cleanupPromise;
}

['SIGINT', 'SIGTERM'].forEach((signal) => {
  process.once(signal, async () => {
    await cleanup();
    process.exit(signal === 'SIGINT' ? 130 : 143);
  });
});

function loadRuntimeAllowlist() {
  let raw;
  try { raw = JSON.parse(readFileSync(RUNTIME_ALLOWLIST_PATH, 'utf8')); }
  catch (e) { throw new Error(`browser runtime allowlist load failed (${RUNTIME_ALLOWLIST_PATH}): ${e.message}`); }
  const entries = Array.isArray(raw?.entries) ? raw.entries : [];
  const now = Date.now();
  return entries.map((entry) => {
    const required = ['id', 'scope', 'pattern', 'reason', 'owner', 'expiresAt'];
    if (required.some((key) => typeof entry?.[key] !== 'string' || !entry[key].trim())) {
      throw new Error(`invalid browser runtime allowlist entry: ${JSON.stringify(entry)}`);
    }
    const expiresAt = Date.parse(entry.expiresAt);
    if (!Number.isFinite(expiresAt) || expiresAt <= now) throw new Error(`expired browser runtime allowlist entry: ${entry.id}`);
    let pattern;
    try { pattern = new RegExp(entry.pattern, 'i'); }
    catch (e) { throw new Error(`invalid browser runtime allowlist pattern ${entry.id}: ${e.message}`); }
    return { ...entry, pattern };
  });
}

function matchesAllowlist(error, entry) {
  const scopeMatches = entry.scope === 'all' || entry.scope === error.kind || (entry.scope === 'console' && error.kind === 'console.error');
  return scopeMatches && entry.pattern.test(`${error.text} ${error.source || ''}`);
}

function writeQaReport(payload) {
  const reportDir = process.env.AIO_QA_REPORT_DIR || process.env.RUNNER_TEMP || join(tmpdir(), 'aio-qa-reports');
  const reportPath = join(reportDir, `aio-headless-${SHARD_INDEX}-${SHARD_COUNT}.json`);
  try {
    mkdirSync(reportDir, { recursive: true });
    writeFileSync(reportPath, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');
    console.log(`[ci-headless-tests] QA report: ${reportPath}`);
    return reportPath;
  } catch (error) {
    console.error(`[ci-headless-tests] QA report write failed (${reportPath}): ${error.message}`);
    return null;
  }
}

async function readBrowserFailureState(page) {
  if (!page) return null;
  try {
    return await page.evaluate(() => ({
      readyState: document.readyState,
      url: location.href,
      testResults: window.AIO?.getTestResults?.() || null,
      groupRegistry: window.AIO?.getTestGroupRegistry?.() || null,
      runState: window.AIO?.getHeadlessRunState?.() || null
    }));
  } catch (error) {
    return { evaluateError: error.message };
  }
}

async function main() {
  const runtimeAllowlist = loadRuntimeAllowlist();
  // Shared ready-line start (no assume-ready fallback); cleanup() keeps the Windows process-tree kill.
  const server = await startLocalServer(PORT, { label: 'headless/server' });
  activeServer = server;
  const browser = await chromium.launch();
  activeBrowser = browser;
  let exitCode = 0;
  let page = null;
  let runResult = null;
  let sentinelResult = null;
  let reportPath = null;

  try {
    page = await browser.newPage();
    const runtimeErrors = [];
    const expectedBlockedNetwork = [];
    const abortedExternalUrls = new Set();
    page.on('pageerror', (err) => runtimeErrors.push({ kind: 'pageerror', text: err.message, source: 'page' }));
    page.on('console', (msg) => {
      if (msg.text().startsWith('[AIO TEST PROGRESS]')) {
        console.log(`[qa-progress] headless ${msg.text().replace('[AIO TEST PROGRESS] ', '')}`);
        return;
      }
      if (msg.type() !== 'error') return;
      const location = msg.location?.() || {};
      const locationUrl = location.url || '';
      const embeddedUrl = (msg.text().match(/https?:\/\/[^\s'"\)]+/g) || []).find((url) => abortedExternalUrls.has(url));
      const expectedAbort = /net::ERR_FAILED|failed to load resource/i.test(msg.text())
        && (abortedExternalUrls.has(locationUrl) || !!embeddedUrl);
      if (!expectedAbort) runtimeErrors.push({ kind: 'console.error', text: msg.text(), source: locationUrl || 'console' });
    });
    page.on('requestfailed', (request) => {
      const url = request.url();
      const failure = request.failure()?.errorText || 'requestfailed';
      if (!url.startsWith(`http://127.0.0.1:${PORT}/`)) expectedBlockedNetwork.push({ url, failure });
      else runtimeErrors.push({ kind: 'requestfailed', text: `${failure} ${url}`, source: url });
    });

    // 외부 fetch 전부 차단 — 앱을 offline/seed-fallback 경로로 강제해 결정론적으로 측정.
    // (127.0.0.1은 로컬 정적 서버이므로 허용)
    await page.route('**/*', (route) => {
      const url = route.request().url();
      if (url.startsWith(`http://127.0.0.1:${PORT}/`)) return route.continue();
      abortedExternalUrls.add(url);
      return route.abort();
    });

    // Under the route interception above, Chromium sometimes reports `requestfailed net::ERR_ABORTED` for a localhost
    // public-data fetch whose body the page has already read to the end (observed 2026-10-27: macro-calendar, screener,
    // stress-outcomes and market-temperature, with no AbortController involved). The page records which bodies it read in
    // full, and the JS stack of every abort that reaches a public-data fetch, so a real abort still fails and names its caller.
    await page.addInitScript(() => {
      // Record the API state transition independently of console output. The offline
      // harness aborts every transport, including retries from the initial price refresh.
      window.__aioOfflineTransitions = [];
      document.addEventListener('aio:api-status-change', ({ detail: d }) => {
        if (d?.api === 'proxy-primary' && d.from === 'warn' && d.to === 'error' &&
            d.errCount === 3 && d.msg === '전체 프록시 실패') window.__aioOfflineTransitions.push(d.ts);
      });
      const trace = window.__aioAbortTrace = [];
      const bodyDone = window.__aioBodyDone = {};
      const nativeGetReader = ReadableStream.prototype.getReader;
      ReadableStream.prototype.getReader = function (...args) {
        const reader = nativeGetReader.apply(this, args);
        if (this.__aioUrl) reader.__aioUrl = this.__aioUrl;
        return reader;
      };
      const nativeRead = ReadableStreamDefaultReader.prototype.read;
      ReadableStreamDefaultReader.prototype.read = function (...args) {
        const result = nativeRead.apply(this, args);
        const url = this.__aioUrl;
        if (url) result.then((chunk) => { if (chunk.done) bodyDone[url] = true; }, () => {});
        return result;
      };
      for (const method of ['text', 'json', 'arrayBuffer', 'blob']) {
        const nativeMethod = Response.prototype[method];
        Response.prototype[method] = function (...args) {
          const result = nativeMethod.apply(this, args);
          const url = this.url;
          if (/\/public-data\//.test(url)) result.then(() => { bodyDone[url] = true; }, () => {});
          return result;
        };
      }
      const nativeAbort = AbortController.prototype.abort;
      AbortController.prototype.abort = function (...args) {
        try { if (!this.signal.aborted) this.signal.__aioAbortStack = new Error('abort').stack; } catch (_) {}
        return nativeAbort.apply(this, args);
      };
      const nativeFetch = window.fetch;
      window.fetch = function fetch(input, init) {
        const url = String(input?.url || input);
        const signal = init?.signal || input?.signal;
        if (signal && !signal.aborted && /\/public-data\//.test(url) && trace.length < 200) {
          const startedAt = Math.round(performance.now());
          signal.addEventListener('abort', () => trace.push({ url, startedAt, abortedAt: Math.round(performance.now()), reason: String(signal.reason?.message || signal.reason || ''), stack: signal.__aioAbortStack || null }), { once: true });
        }
        const response = Reflect.apply(nativeFetch, this ?? window, arguments);
        if (/\/public-data\//.test(url)) response.then((res) => { try { if (res.body) res.body.__aioUrl = res.url; } catch (_) {} }, () => {});
        return response;
      };
    });

    await page.goto(BASE_URL, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(
      () => typeof window.AIO === 'object' && typeof window.AIO.loadTests === 'function',
      { timeout: 30000 }
    );
    await page.waitForFunction(
      () => typeof window.AIO_ARCH === 'object' && typeof window.AIO_ARCH.classifyAIConduct === 'function',
      { timeout: 30000 }
    );
    // The Telegram/category contract is populated by the same asynchronous
    // localhost artifact pipeline as data.json.  Fast CI machines can reach
    // AIO.runTests() before that pipeline settles, so certify the completed
    // artifact state instead of racing the boot fetch.
    await page.waitForFunction(
      () => {
        const artifactState = window._serverDataMeta?.artifacts?.telegramDigest;
        const digestState = window._aioTelegramDigestMeta?.status;
        return Boolean(digestState && artifactState && artifactState !== 'pending');
      },
      { timeout: 30000 }
    );

    const heartbeatStartedAt = Date.now();
    const heartbeat = setInterval(() => console.log(`[qa-progress] headless selection=${SELECTION_LABEL} elapsed=${Math.round((Date.now() - heartbeatStartedAt) / 1000)}s`), 15000);
    try {
      runResult = await page.evaluate(async ({ shardIndex, shardCount, groupIds }) => {
      // The backtest engine loads on demand (idle warm-up); the synchronous suite reads it, so load it first.
      await window._aioLoadBacktestLab?.().catch(() => null);
      await window._aioLoadTechnicalEngine?.().catch(() => null); // The technical engine loads with 포트폴리오 and the chat
      // The guide chapters, the 한국 테마 '더 보기' toggle and the glossary modal load with their first call
      // (legacy-screen-bridges.js); the synchronous T869 reads what they paint, so make that first call here.
      await window._aioOrganizeGuideChapters?.()?.catch?.(() => null);
      await window._aioEnsureKrThemeProgressive?.()?.catch?.(() => null);
      await window.renderGlossaryItems?.('')?.catch?.(() => null);
      await window.AIO.loadTests();
        return window.AIO.runTests({ shardIndex, shardCount, groupIds, progress: true });
      }, { shardIndex: SHARD_INDEX, shardCount: SHARD_COUNT, groupIds: GROUP_IDS });
    } catch (error) {
      const browserState = await readBrowserFailureState(page);
      reportPath = writeQaReport({
        schemaVersion: 'aio-headless-qa-report.v1',
        selection: { shard: SHARD_LABEL, groups: GROUP_IDS },
        status: 'runner-error',
        error: { message: error.message, stack: error.stack || null },
        browserState,
        runtimeErrors,
        expectedBlockedNetwork
      });
      throw new Error(`AIO.runTests failed before a result ledger was returned: ${error.message}; browserState=${JSON.stringify(browserState)}; report=${reportPath || 'unavailable'}`);
    } finally {
      clearInterval(heartbeat);
    }

    if (!runResult || !Array.isArray(runResult.results)) {
      const browserState = await readBrowserFailureState(page);
      reportPath = writeQaReport({
        schemaVersion: 'aio-headless-qa-report.v1',
        selection: { shard: SHARD_LABEL, groups: GROUP_IDS },
        status: 'missing-result-ledger',
        result: runResult || null,
        browserState,
        runtimeErrors,
        expectedBlockedNetwork
      });
      throw new Error(`headless runner returned no attributable test ledger: ${JSON.stringify(runResult || null)}; browserState=${JSON.stringify(browserState)}; report=${reportPath || 'unavailable'}`);
    }
    if (runResult?.shard?.index !== SHARD_INDEX || runResult?.shard?.count !== SHARD_COUNT || runResult?.shard?.selectedGroups < 1) {
      throw new Error(`headless shard coverage mismatch: ${JSON.stringify(runResult?.shard || null)}`);
    }
    if (GROUP_IDS.length && (runResult?.selection?.mode !== 'groups' || runResult.shard.selectedGroups !== GROUP_IDS.length || GROUP_IDS.some((id) => !runResult.selection.requestedGroups.includes(id)))) {
      throw new Error(`headless group coverage mismatch: ${JSON.stringify(runResult?.selection || null)}`);
    }

    sentinelResult = await page.evaluate(() => window.AIO.runGroupContractSelfTest?.() || null);

    console.log(`\n[ci-headless-tests] selection=${SELECTION_LABEL} groups=${runResult.shard.selectedGroups}/${runResult.shard.registryGroups} ${runResult.summary}`);

    const unexpected = runResult.results.filter((entry) => !entry.ok);

    if (!runResult.groups || runResult.groups.exceptionGroups !== 0 || runResult.groups.plannedGroups !== runResult.groups.completedGroups) {
      unexpected.push({ label: 'GROUP_REGISTRY', detail: JSON.stringify(runResult.groups || null) });
    }
    if (!sentinelResult || sentinelResult.plannedGroups !== 2 || sentinelResult.completedGroups !== 1 || sentinelResult.exceptionGroups !== 1 || sentinelResult.allPass !== false) {
      unexpected.push({ label: 'GROUP_SENTINEL', detail: JSON.stringify(sentinelResult) });
    }

    const pageNetwork = runtimeErrors.some((error) => error.kind === 'requestfailed')
      ? await page.evaluate(() => ({ trace: window.__aioAbortTrace || [], bodyDone: Object.keys(window.__aioBodyDone || {}) })).catch(() => ({ trace: [], bodyDone: [] }))
      : { trace: [], bodyDone: [] };
    const abortTrace = pageNetwork.trace;
    const readBodies = new Set(pageNetwork.bodyDone);
    const deliveredAborts = runtimeErrors.filter((error) => error.kind === 'requestfailed' && /ERR_ABORTED/.test(error.text) && readBodies.has(error.source));
    // Only classify the exact third-failure diagnostic when the browser actually
    // reported at least three blocked proxy requests AND the app emitted its event.
    const proxyBlocks = expectedBlockedNetwork.filter(({url, failure}) =>
      failure === 'net::ERR_FAILED' && abortedExternalUrls.has(url) && /^https?:/.test(new URL(url).searchParams.get('url') || ''));
    const transitions = await page.evaluate(() => window.__aioOfflineTransitions || []);
    const offlineDiagnostics = runtimeErrors.filter(e => e.kind === 'console.error' &&
      e.source.startsWith(`http://127.0.0.1:${PORT}/js/aio-core.js`) &&
      e.text === '[AIO:api] proxy-primary: warn → error {errCount: 3}');
    const confirmedOffline = proxyBlocks.length >= 3 * transitions.length && transitions.length === offlineDiagnostics.length
      ? offlineDiagnostics : [];
    if (confirmedOffline.length) console.log(`[ci-headless-tests] offline proxy transitions: ${confirmedOffline.length}, blocked requests: ${proxyBlocks.length}`);
    const gatedRuntime = runtimeErrors.filter((error) => !deliveredAborts.includes(error) && !confirmedOffline.includes(error));
    const allowlistedRuntime = runtimeErrors.filter((error) => runtimeAllowlist.some((entry) => matchesAllowlist(error, entry)));
    const unexpectedRuntime = gatedRuntime.filter((error) => !runtimeAllowlist.some((entry) => matchesAllowlist(error, entry)));
    const unusedRuntimeAllowlist = runtimeAllowlist.filter((entry) => !runtimeErrors.some((error) => matchesAllowlist(error, entry)));

    if (expectedBlockedNetwork.length) {
      console.log(`\n[ci-headless-tests] expected-blocked-network ${expectedBlockedNetwork.length}건:`);
      for (const entry of expectedBlockedNetwork.slice(0, 20)) console.log(`  - ${entry.failure} | ${entry.url}`);
    }
    if (allowlistedRuntime.length) {
      console.log(`\n[ci-headless-tests] allowlisted runtime errors ${allowlistedRuntime.length}건:`);
      for (const entry of allowlistedRuntime.slice(0, 20)) console.log(`  - ${entry.kind} | ${entry.text}`);
    }
    if (unusedRuntimeAllowlist.length) {
      console.error(`\n[ci-headless-tests] ❌ 미사용 runtime allowlist ${unusedRuntimeAllowlist.length}건:`);
      for (const entry of unusedRuntimeAllowlist) console.error(`  - ${entry.id}`);
      exitCode = 1;
    }
    if (unexpectedRuntime.length) {
      console.error(`\n[ci-headless-tests] ❌ unexpected browser runtime errors ${unexpectedRuntime.length}건:`);
      for (const e of unexpectedRuntime.slice(0, 20)) console.error(`  - ${e.kind} | ${e.text} | ${e.source}`);
      exitCode = 1;
    }
    if (deliveredAborts.length) {
      console.log(`\n[ci-headless-tests] ERR_ABORTED after the page read the whole body ${deliveredAborts.length}건 (delivered, 비차단):`);
      for (const entry of deliveredAborts.slice(0, 20)) console.log(`  - ${entry.source}`);
    }
    if (abortTrace.length) {
      console.error(`\n[ci-headless-tests] abort trace for public-data fetches (${abortTrace.length}):`);
      for (const entry of abortTrace.slice(0, 20)) console.error(`  - ${entry.url} started=${entry.startedAt}ms aborted=${entry.abortedAt}ms reason=${entry.reason || '-'}\n${String(entry.stack || '(no JS stack: aborted outside AbortController.abort)').split('\n').slice(1, 9).map((line) => `      ${line.trim()}`).join('\n')}`);
    } else if (unexpectedRuntime.some((error) => error.kind === 'requestfailed')) {
      console.error('\n[ci-headless-tests] abort trace: no public-data fetch signal was aborted (the browser cancelled the request itself)');
    }

    if (unexpected.length) {
      const failedGroups = [...new Set([
        ...unexpected.map((entry) => entry.groupId).filter((id) => /^G\d{3}$/.test(id || '')),
        ...(runResult.groupResults || []).filter((group) => group.status === 'exception').map((group) => group.id).filter((id) => /^G\d{3}$/.test(id || ''))
      ])];
      if (failedGroups.length) console.error(`[ci-headless-tests] AIO_FAILED_GROUPS=${failedGroups.join(',')}`);
      console.error(`\n[ci-headless-tests] ❌ 실패 ${unexpected.length}건:`);
      for (const e of unexpected) console.error(`  - ${e.groupId || 'unscoped'} | ${e.label} | ${e.detail}`);
      // Keep the complete attributable ledger in stdout as well as the
      // human-readable lines above. CI wrappers that truncate stderr can still
      // recover exact test names, group ids and details from this one record.
      console.log(`[ci-headless-tests] FAILURE_LEDGER_JSON=${JSON.stringify({
        selection: SELECTION_LABEL,
        unexpected,
        failedGroups,
        groupResults: runResult.groupResults || []
      })}`);
      exitCode = 1;
    } else {
      console.log('\n[ci-headless-tests] ✅ 실패 없음');
    }
    reportPath = writeQaReport({
      schemaVersion: 'aio-headless-qa-report.v1',
      selection: { shard: SHARD_LABEL, groups: GROUP_IDS, label: SELECTION_LABEL },
      status: exitCode === 0 ? 'pass' : 'fail',
      result: runResult,
      sentinel: sentinelResult,
      unexpected,
      runtimeErrors,
      expectedBlockedNetwork,
      confirmedOffline,
      abortTrace,
      deliveredAborts,
      runtime: { allowlisted: allowlistedRuntime, unexpected: unexpectedRuntime, unusedAllowlist: unusedRuntimeAllowlist }
    });
  } catch (e) {
    const browserState = await readBrowserFailureState(page);
    if (!reportPath) reportPath = writeQaReport({
      schemaVersion: 'aio-headless-qa-report.v1',
      selection: { shard: SHARD_LABEL, groups: GROUP_IDS, label: SELECTION_LABEL },
      status: 'runner-error',
      error: { message: e.message, stack: e.stack || null },
      result: runResult,
      sentinel: sentinelResult,
      browserState
    });
    console.error(`[ci-headless-tests] 실행 오류: ${e.stack || e.message}`);
    console.error(`[ci-headless-tests] failure report=${reportPath || 'unavailable'} result=${JSON.stringify(runResult?.summary || null)} groups=${JSON.stringify(runResult?.groupResults || null)}`);
    exitCode = 1;
  } finally {
    await cleanup();
  }

  process.exit(exitCode);
}

main();
