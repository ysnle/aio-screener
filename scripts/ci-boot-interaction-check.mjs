import { chromium } from 'playwright';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { resolve, dirname, join } from 'node:path';
import { DESKTOP_PRIMARY_VIEWPORT } from './desktop-qa-config.mjs';
import { closeAll, startLocalServer, freePort } from './lib/browser-gate.mjs';
import { stagePagesCode, CLASSIC_BOOT_SCRIPTS } from './lib/pages-bundle-config.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const port = (Number(process.env.CI_BOOT_PORT) || await freePort());
const baseUrl = `http://127.0.0.1:${port}/index.html`;
const BOOT_OBSERVATION_WINDOW_MS = 2000;
// The window the evidence reports bytes and requests for (a user's first ~6.5 s); see the wait below.
const MEASURE_WINDOW_MS = 6500;
const version = JSON.parse(readFileSync(resolve(root, 'version.json'), 'utf8')).version;
const indexSource = readFileSync(resolve(root, 'index.html'), 'utf8');
const operationsSlo = JSON.parse(readFileSync(resolve(root, 'architecture', 'operations-slo.json'), 'utf8'));
const bootBudget = JSON.parse(readFileSync(resolve(root, 'architecture', 'boot-budget.json'), 'utf8'));

// v59.70 (2nd batch A, P0): measure the deployed bundle, not the source tree. Served unbundled, the page fetched 556
// modules one by one and the resource-timing buffer (250 entries) filled at 248, so the reported 3.85 MB was cut short;
// the deploy ships minified classic scripts and hashed chunks instead. The staged copy is built exactly as
// .github/workflows/pages-deploy.yml builds it (scripts/lib/pages-bundle-config.mjs) and served with this repository's
// public-data. AIO_BOOT_SOURCE=1 measures the source tree instead (diagnosis only).
const measureSource = process.env.AIO_BOOT_SOURCE === '1';
const stageDir = measureSource ? null : mkdtempSync(join(tmpdir(), 'aio-boot-stage-'));
let chunkInputs = {};
let bootModules = [];
if (stageDir) {
  const pages = stagePagesCode(root, join(stageDir, 'pages'));
  const built = spawnSync(process.execPath, ['scripts/build-pages-bundle.mjs', pages, '--manifest', join(stageDir, 'manifest.json'), '--inputs', join(stageDir, 'inputs.json')], { cwd: root, encoding: 'utf8' });
  if (built.status !== 0) throw new Error(`build-pages-bundle failed: ${built.stderr || built.stdout}`);
  chunkInputs = JSON.parse(readFileSync(join(stageDir, 'inputs.json'), 'utf8'));
  bootModules = JSON.parse(readFileSync(join(stageDir, 'manifest.json'), 'utf8')).bootModules;
}
// Shipped files that belong to the AI panel: they must not load before a user reaches an AI control.
// The AI request/response pipeline is panel code too (only the chat send reads it); it had loaded right after boot.
const AI_PANEL_INPUTS = ['src/ui/chat/panel.js', 'src/domain/research/supplied-materials.js', 'src/app/chat-globals.js', 'src/ui/components/ai-profile.js', 'src/ai/intent/question-cues.js', 'src/ai/response/request-pipeline.js'];
const aiPanelFiles = new Set([...Object.entries(chunkInputs).filter(([, inputs]) => inputs.some((input) => AI_PANEL_INPUTS.includes(input))).map(([file]) => file)]);
const pathOf = (url) => { try { return new URL(url).pathname.replace(/^\//, ''); } catch { return ''; } };
const git = (args) => { try { return execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim(); } catch { return null; } };

// The chart library loads on first chart use. A boot requests nothing; the first ensure('lwc') requests
// lightweight-charts once, a second call reuses it, and any other name resolves null without a request (v59.55: Chart.js
// left with its last screen, so no Chart.js URL is ever requested).
async function verifyOnDemandChartLibrary(browserInstance) {
  const coordinator = indexSource.match(/<script>\s*\/\/ Chart library loads on demand \(P1756\)([\s\S]*?)<\/script>/)?.[1];
  if (!coordinator) return { passed: false, reason: 'chart coordinator source missing' };
  const fixture = await browserInstance.newPage();
  let lwcRequests = 0;
  let chartJsRequests = 0;
  try {
    await fixture.route('**/*', async (route) => {
      const url = route.request().url();
      if (/chart\.js|Chart\.js|chart\.umd/.test(url)) chartJsRequests++;
      if (url.includes('lightweight-charts@4.2.0')) {
        lwcRequests++;
        return route.fulfill({ status: 200, contentType: 'application/javascript', body: 'window.LightweightCharts={createChart:function(){return {};}};' });
      }
      return route.abort();
    });
    // The fixture body is not the pinned file, so the SRI check is dropped (the real hash is pinned by scripts/unit-cases/runtime-modules.mjs).
    await fixture.setContent(`<script>// Chart library loads on demand (P1756)${coordinator.replace(/, integrity: '[^']*'/, '').replace(/script\.integrity = LWC_SOURCE\.integrity; /, '')}</script>`, { waitUntil: 'domcontentloaded' });
    await fixture.waitForTimeout(300);
    const bootRequests = lwcRequests + chartJsRequests;
    const state = await fixture.evaluate(async () => {
      const first = await window._aioEnsureChartLibrary('lwc');
      const second = await window._aioEnsureChartLibrary('lwc');
      const other = await window._aioEnsureChartLibrary('chart');
      return { loaded: typeof first?.createChart === 'function', reused: first === second, other: other === null, noChartGlobal: typeof window.Chart === 'undefined' };
    });
    return {
      passed: bootRequests === 0 && lwcRequests === 1 && chartJsRequests === 0 && state.loaded && state.reused && state.other && state.noChartGlobal,
      bootRequests, lwcRequests, chartJsRequests, ...state
    };
  } finally {
    await fixture.close();
  }
}

// view-link contract: delayed work follows the selected view, including address and cross-route navigation.
async function verifyScenarioView(page) {
  const view = () => page.locator('#page-signal').getAttribute('data-view');
  const map = page.locator('#regime-depth-fold #macro-crossroads');
  const guide = page.locator('#regime-depth-fold #home-guide');
  await page.locator('#page-signal .page-views button[data-view="story"]').click();
  await page.waitForURL((url) => url.hash === '#signal?view=story');
  await map.waitFor({ state: 'visible' });
  await guide.waitFor({ state: 'visible' });
  await page.goBack();
  await page.waitForURL((url) => url.hash === '#signal');
  const back = await view();
  await page.goForward();
  await page.waitForURL((url) => url.hash === '#signal?view=story');
  await map.waitFor({ state: 'visible' });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await map.waitFor({ state: 'visible' });
  const direct = await view();
  // v60.71: each factor row is the head of its 매크로 chapter (주제별), one topic shown at a time.
  await page.goto(`${baseUrl}#macro?view=topics`, { waitUntil: 'domcontentloaded' });
  await page.reload({ waitUntil: 'domcontentloaded' });
  const branchLink = page.locator('#page-macro #macro-chapters .macro-axis-branch').first();
  await branchLink.waitFor({ state: 'attached' });
  const macroOwnsMap = await page.locator('#page-macro #macro-crossroads').count();
  const unvisited = (await map.count()) === 0;
  if (!(await branchLink.isVisible())) {
    const topic = await branchLink.evaluate((node) => node.closest('.mx-ch')?.dataset.chapter || '');
    await page.locator(`#macro-chapters [role="tab"][data-chapter="${topic}"]`).click();
  }
  const branchName = (await branchLink.textContent()).trim();
  await branchLink.click();
  await page.waitForURL((url) => url.hash === '#signal?view=story');
  // Scenarios are one pick list (.xr-pick) with the chosen card in .xr-pick-detail. The 매크로 link must
  // land on that scenario: its pick pressed and focused, and the detail card showing the same branch.
  await page.waitForFunction(() => document.activeElement?.matches?.('#regime-depth-fold .xr-pick[aria-pressed="true"]'));
  const opened = await page.evaluate(() => {
    const pick = document.activeElement;
    const card = document.querySelector('#regime-depth-fold .xr-pick-detail .xr-branch');
    return { pick: pick?.dataset.branch || null, card: card?.dataset.branch || null, name: pick?.querySelector('.xr-map-title')?.textContent?.trim() || '' };
  });
  const branchOpened = Boolean(opened.pick) && opened.pick === opened.card && opened.name === branchName;
  const crossRoute = await view();
  return { passed: back === 'now' && direct === 'story' && crossRoute === 'story' && unvisited && !macroOwnsMap && branchOpened, back, direct, crossRoute, unvisited, macroOwnsMap, branchName, opened };
}

// On a slow line the module boot set arrives tens of seconds after the classic scripts. A tap in that window must
// already work: the bootstrap module (and so DOMContentLoaded) is held back here while a sidebar menu tap and the
// theme toggle run. A menu tap the shell only holds writes the address but leaves the landing screen in place.
async function verifyTapsBeforeModuleBoot(browserInstance) {
  const fixture = await browserInstance.newPage({ viewport: DESKTOP_PRIMARY_VIEWPORT });
  let release;
  const held = new Promise((resolveHeld) => { release = resolveHeld; });
  let stalledRequests = 0;
  try {
    await fixture.addInitScript(() => {
      window.__aioUserBoot = true;
      document.addEventListener('DOMContentLoaded', () => { window.__aioDomReady = true; }, { once: true });
    });
    await fixture.route('**/*', async (route) => {
      const url = route.request().url();
      if (!url.startsWith(`http://127.0.0.1:${port}/`)) return route.abort();
      if (pathOf(url).split('?')[0] === 'src/app/bootstrap.js') {
        stalledRequests++;
        await held;
      }
      return route.continue().catch(() => {});
    });
    await fixture.goto(`${baseUrl}#home`, { waitUntil: 'commit', timeout: 30000 });
    await fixture.waitForFunction(() => typeof window.showPage === 'function' && typeof window.toggleTheme === 'function' && document.querySelector('.page.active'), null, { timeout: 20000 });
    const dispatchInstalled = await fixture.waitForFunction(() => window._aioCoreDispatch === true, null, { timeout: 5000 }).then(() => true, () => false);
    const before = await fixture.evaluate(() => ({ page: document.querySelector('.page.active')?.id || '', dark: document.body.classList.contains('dark-theme') }));
    const menu = fixture.locator('.nav-item[data-action="showPage"][data-arg="signal"]').first();
    await menu.click({ timeout: 5000 });
    const switched = await fixture.waitForFunction(() => document.querySelector('.page.active')?.id === 'page-signal', null, { timeout: 5000 }).then(() => true, () => false);
    await fixture.locator('#sidebar-theme-btn').click({ timeout: 5000 });
    const after = await fixture.evaluate(() => ({ page: document.querySelector('.page.active')?.id || '', hash: location.hash, dark: document.body.classList.contains('dark-theme'), domReady: window.__aioDomReady === true }));
    const themeToggled = after.dark !== before.dark;
    await fixture.locator('.nav-item[data-arg="ticker"]').click({ timeout: 5000 });
    const stockSearchReady = await fixture.locator('#ticker-search-open').isVisible()
      && !await fixture.locator('#ticker-hero-price').isVisible();
    return {
      passed: stalledRequests > 0 && !after.domReady && dispatchInstalled && switched && themeToggled && stockSearchReady,
      stalledRequests, moduleBootHeld: !after.domReady, dispatchInstalled, landing: before.page, afterMenuTap: after.page, hash: after.hash, themeToggled, stockSearchReady
    };
  } finally {
    release();
    await fixture.close();
  }
}

// Installed before any page script on every measured profile: the user boot flag, a resource buffer large enough for
// the bundle, long tasks, and long animation frames with their script attribution (which file and which callback
// owned the blocked frame; a longtask entry says only that the main thread was busy).
function bootObserversInit() {
  // The boot a user gets: automated browsers otherwise load the AI panel at once (src/app/chat-loader.js).
  window.__aioUserBoot = true;
  performance.setResourceTimingBufferSize(2000);
  window.__aioBootLongTasks = [];
  new PerformanceObserver((list) => {
    list.getEntries().forEach((entry) => window.__aioBootLongTasks.push({ start: entry.startTime, duration: entry.duration }));
  }).observe({ type: 'longtask', buffered: true });
  window.__aioBootLongFrames = [];
  try {
    const fileOf = (url) => { try { const parsed = new URL(url, location.href); return parsed.origin === location.origin ? parsed.pathname.replace(/^\//, '') : parsed.host + parsed.pathname; } catch { return String(url || ''); } };
    new PerformanceObserver((list) => {
      list.getEntries().forEach((entry) => window.__aioBootLongFrames.push({
        startTime: Math.round(entry.startTime),
        duration: Math.round(entry.duration),
        blockingDuration: Math.round(entry.blockingDuration || 0),
        // A boot frame can hold 60 short callbacks; the 8 longest name the owner.
        scriptCount: (entry.scripts || []).length,
        scripts: [...(entry.scripts || [])].sort((a, b) => b.duration - a.duration).slice(0, 8).map((script) => ({ sourceURL: fileOf(script.sourceURL), invoker: script.invoker || '', invokerType: script.invokerType || '', duration: Math.round(script.duration) }))
      }));
    }).observe({ type: 'long-animation-frame', buffered: true });
  } catch { window.__aioBootLongFrames = null; }
}

// Read in the page after the observation window: long frames that started in it (top 8 by duration) and the
// same-origin JSON and CSS fetches with their sizes and timings.
function readBootAttribution(windowMs) {
  const frames = window.__aioBootLongFrames;
  const inWindow = Array.isArray(frames) ? frames.filter((frame) => frame.startTime <= windowMs) : [];
  const local = performance.getEntriesByType('resource').filter((entry) => entry.name.startsWith(location.origin));
  const row = (entry) => ({ name: new URL(entry.name).pathname.replace(/^\//, ''), decodedBodySize: entry.decodedBodySize || 0, transferSize: entry.transferSize || 0, startTime: Math.round(entry.startTime), responseEnd: Math.round(entry.responseEnd) });
  return {
    longFramesSupported: Array.isArray(frames),
    longFrameCount: inWindow.length,
    longFrameTotalMs: inWindow.reduce((sum, frame) => sum + frame.duration, 0),
    longFrameBlockingMs: inWindow.reduce((sum, frame) => sum + frame.blockingDuration, 0),
    longFrameWindowMs: windowMs,
    topLongFrames: [...inWindow].sort((a, b) => b.duration - a.duration).slice(0, 8),
    jsonResources: local.filter((entry) => /\.json(?:[?#]|$)/.test(entry.name)).map(row),
    cssResources: local.filter((entry) => entry.initiatorType === 'css' || /\.css(?:[?#]|$)/.test(entry.name)).map(row)
  };
}

// Bundle chunk names are content hashes; name the first source inputs so a long frame reads as source files.
const withInputs = (frames) => frames.map((frame) => ({ ...frame, scripts: frame.scripts.map((script) => (chunkInputs[script.sourceURL] ? { ...script, inputs: chunkInputs[script.sourceURL].slice(0, 4) } : script)) }));

// Report-only phone profile: 390x844 at DPR 3 with touch and a mobile Chrome UA (the repo's other phone gates set
// isMobile + hasTouch), CPU throttled 4x over CDP. Throttled work stretches past the desktop 2 s window, so long tasks
// and long frames are counted over 6 s here. It never adds to the gate's failures.
const PHONE_WINDOW_MS = 6000;
const PHONE_CPU_RATE = 4;
const PHONE_USER_AGENT = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
async function measurePhoneProfile(browserInstance) {
  const context = await browserInstance.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: PHONE_USER_AGENT });
  try {
    const phone = await context.newPage();
    const cdp = await context.newCDPSession(phone);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: PHONE_CPU_RATE });
    await phone.addInitScript(bootObserversInit);
    await phone.route('**/*', (route) => (route.request().url().startsWith(`http://127.0.0.1:${port}/`) ? route.continue() : route.abort()));
    await phone.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await phone.evaluate(() => new Promise((resolvePaint) => { requestAnimationFrame(() => requestAnimationFrame(resolvePaint)); }));
    await phone.waitForFunction(() => document.getElementById('home-daily-loop')?.dataset.aioDailyLoopRenderer === 'native', null, { timeout: 30000 }).catch(() => {});
    const switchStart = Date.now();
    await phone.evaluate(() => window.showPage('signal'));
    const routeMs = Date.now() - switchStart;
    await phone.waitForTimeout(MEASURE_WINDOW_MS);
    const metrics = await phone.evaluate((windowMs) => {
      const nav = performance.getEntriesByType('navigation')[0] || {};
      const fcp = performance.getEntriesByName('first-contentful-paint')[0];
      const tasks = (window.__aioBootLongTasks || []).filter((task) => task.start <= windowMs);
      return {
        fcpMs: fcp ? Math.round(fcp.startTime) : null,
        dclMs: Math.round(nav.domContentLoadedEventEnd || 0),
        loadMs: Math.round(nav.loadEventEnd || 0),
        maxLongTaskMs: Math.round(Math.max(0, ...tasks.map((task) => task.duration))),
        totalLongTaskMs: Math.round(tasks.reduce((sum, task) => sum + task.duration, 0)),
        longTaskCount: tasks.length,
        longTaskObservationWindowMs: windowMs,
        activePage: document.querySelector('.page.active')?.id || ''
      };
    }, PHONE_WINDOW_MS);
    const attribution = await phone.evaluate(readBootAttribution, PHONE_WINDOW_MS);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }).catch(() => {});
    return { policy: 'report-only', viewport: '390x844', deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: PHONE_USER_AGENT, cpuThrottlingRate: PHONE_CPU_RATE, ...metrics, routeMs, ...attribution, topLongFrames: withInputs(attribution.topLongFrames) };
  } finally {
    await context.close().catch(() => {});
  }
}

// Shared lifecycle — resolves only on the server ready line; the server is closed even if launch throws.
const server = await startLocalServer(port, { label: 'boot-interaction/server', env: stageDir ? { AIO_SERVE_ROOT: join(stageDir, 'pages') } : {} });
let browser;
let evidence = null;
try {
  browser = await chromium.launch();
  const page = await browser.newPage({ viewport: DESKTOP_PRIMARY_VIEWPORT });
  const externalRequests = [];
  const quoteRequests = [];
  const initialExternalRequests = [];
  const initialQuoteRequests = [];
  const requestStart = Date.now();
  page.on('request', (request) => {
    const url = request.url();
    if (url.startsWith(`http://127.0.0.1:${port}/`)) return;
    externalRequests.push(url);
    const isQuote = /finance\/chart|stooq|finance\.naver|stock\.naver|polling\.finance\.naver|fchart/i.test(url);
    if (isQuote) quoteRequests.push(url);
    if (Date.now() - requestStart <= BOOT_OBSERVATION_WINDOW_MS) {
      initialExternalRequests.push(url);
      if (isQuote) initialQuoteRequests.push(url);
    }
  });
  await page.addInitScript(bootObserversInit);
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url.startsWith(`http://127.0.0.1:${port}/`)) return route.continue();
    return route.abort();
  });
  const wallStart = Date.now();
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded', timeout: 30000 });
  // Measure the shell's first paint before injecting the synthetic route change.
  // Calling showPage() in the same task as DOMContentLoaded can prevent Chromium
  // from presenting the already-parsed shell and incorrectly charge the route's
  // synchronous work to FCP. FCP and route latency have independent release
  // budgets below, so force a real presentation opportunity between them.
  await page.evaluate(() => new Promise((resolvePaint) => {
    requestAnimationFrame(() => requestAnimationFrame(resolvePaint));
  }));
  // Let 오늘 (the landing route) render before the switch. 오늘의 핵심 (home-day.js) loads only when it has, and a
  // run that switched first measured ~19 KB less, so the pinned-clock CI run hid the v59.74 overrun. Measure the case a
  // reader who lands on 오늘 and then opens 시장 신호 actually gets.
  await page.waitForFunction(() => document.getElementById('home-daily-loop')?.dataset.aioDailyLoopRenderer === 'native', null, { timeout: 10000 }).catch(() => {});
  const interactiveStart = Date.now();
  // The page clock at the switch: the lazy dump (AIO_BOOT_LAZY_DUMP) marks which files 오늘 loaded before it.
  const switchAtMs = await page.evaluate(() => Math.round(performance.now()));
  await page.evaluate(() => window.showPage('signal'));
  const routeMs = Date.now() - interactiveStart;
  // Deliberate post-boot observation window, not a settle guess: it spans the coordinator's 5000 ms
  // Chart.js fallback timer and the deferred fetches counted in totalExternalRequests/quoteRequests,
  // so the evidence reports what a user's first ~6.5 s actually requested (long tasks use the 2 s window).
  await page.waitForTimeout(MEASURE_WINDOW_MS);
  const result = await page.evaluate((bootWindowMs) => {
    const nav = performance.getEntriesByType('navigation')[0] || {};
    const fcp = performance.getEntriesByName('first-contentful-paint')[0];
    const tasks = (window.__aioBootLongTasks || []).filter((task) => task.start <= bootWindowMs);
    return {
      fcpMs: fcp ? Math.round(fcp.startTime) : null,
      dclMs: Math.round(nav.domContentLoadedEventEnd || 0),
      loadMs: Math.round(nav.loadEventEnd || 0),
      maxLongTaskMs: Math.round(Math.max(0, ...tasks.map((task) => task.duration))),
      totalLongTaskMs: Math.round(tasks.reduce((sum, task) => sum + task.duration, 0)),
      longTaskCount: tasks.length,
      longTaskObservationWindowMs: bootWindowMs,
      domNodes: document.getElementsByTagName('*').length,
      activeRouteDomNodes: document.querySelector('.page.active')?.getElementsByTagName('*').length || 0,
      scenarioDepthDeferred: !document.querySelector('#regime-depth-fold :is(#macro-crossroads, #home-guide)'),
      // The deferred story view defers its DOM, not its data — the AI context and the lead's tie-keeping read
      // scenario-state.json on the default (now) view too.
      scenarioStateLoaded: !!window._aioScenarioState?.schemaVersion,
      activePage: document.querySelector('.page.active')?.id || '',
      bootStatusPresent: !!document.getElementById('aio-boot-status'),
      // Codex audit F14: decodedJsMbMax had no measurement. Same-origin scripts (classic + native ESM)
      // fetched by the end of the observation window, decoded bytes; cross-origin CDN libraries report 0 decoded bytes
      // without Timing-Allow-Origin, so they are counted separately and not added to the budget figure.
      ...(() => {
        const scripts = performance.getEntriesByType('resource').filter((entry) => entry.initiatorType === 'script' || /\.m?js(?:[?#]|$)/.test(entry.name));
        const local = scripts.filter((entry) => entry.name.startsWith(location.origin));
        return {
          decodedJsBytes: local.reduce((sum, entry) => sum + (entry.decodedBodySize || 0), 0), sameOriginScripts: local.length, crossOriginScripts: scripts.length - local.length,
          resourceEntries: performance.getEntriesByType('resource').length,
          scriptFiles: local.map((entry) => ({ url: entry.name, bytes: entry.decodedBodySize || 0, startMs: Math.round(entry.startTime) }))
        };
      })()
    };
  }, BOOT_OBSERVATION_WINDOW_MS);
  // Which script owned each long frame in the gate's window, and the JSON/CSS the boot fetched (added fields only).
  const attribution = await page.evaluate(readBootAttribution, BOOT_OBSERVATION_WINDOW_MS);
  Object.assign(result, attribution, { topLongFrames: withInputs(attribution.topLongFrames) });
  // Where the bytes went: the ESM boot set, the classic boot scripts, the AI panel files and everything else (lazy).
  const files = result.scriptFiles.map((entry) => ({ ...entry, path: pathOf(entry.url) }));
  delete result.scriptFiles;
  const sum = (list) => list.reduce((total, entry) => total + entry.bytes, 0);
  const bootSet = new Set(bootModules);
  const classicSet = new Set(CLASSIC_BOOT_SCRIPTS);
  const aiFiles = files.filter((entry) => aiPanelFiles.has(entry.path));
  const lazyFiles = files.filter((entry) => !bootSet.has(entry.path) && !classicSet.has(entry.path) && !aiPanelFiles.has(entry.path));
  result.jsByKind = {
    esmBoot: sum(files.filter((entry) => bootSet.has(entry.path))),
    classicBoot: sum(files.filter((entry) => classicSet.has(entry.path))),
    aiPanelBeforeUse: sum(aiFiles),
    postBootLazy: sum(lazyFiles)
  };
  result.aiPanelRequestsBeforeUse = aiFiles.map((entry) => entry.path);
  result.largestLazyFiles = lazyFiles.sort((a, b) => b.bytes - a.bytes).slice(0, 8).map(({ path, bytes, startMs }) => ({ path, bytes, startMs }));
  // AIO_BOOT_LAZY_DUMP=<file> writes every lazy file with its source inputs, so a budget miss can
  // be attributed to the inputs that grew (chunk names are content hashes and change between builds).
  if (process.env.AIO_BOOT_LAZY_DUMP) writeFileSync(process.env.AIO_BOOT_LAZY_DUMP, JSON.stringify(lazyFiles.map(({ path, bytes, startMs }) => ({ path, bytes, startMs, beforeSwitch: startMs < switchAtMs, inputs: chunkInputs[path] || [] })), null, 1) + '\n');
  result.measuredBundle = measureSource ? 'source' : 'deploy';
  // Then a user reaches the AI button: the panel script and the corpus start loading on hover, before the click.
  if (!measureSource) {
    const seen = new Set(files.map((entry) => entry.path));
    await page.hover('#topbar-ai-btn');
    await page.waitForFunction(() => typeof window.chatSendUnified === 'function' && !/queue\.push/.test(String(window.chatSendUnified)), null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(500);
    const afterHover = await page.evaluate(() => performance.getEntriesByType('resource').map((entry) => entry.name));
    result.aiPanelOnHover = [...new Set(afterHover.map(pathOf).filter((file) => aiPanelFiles.has(file) && !seen.has(file)))].sort();
    // js/aio-glossary.js waits for a reader too (src/app/classic-loader.js); pointing at a term mark starts it.
    result.glossaryBeforeUse = seen.has('js/aio-glossary.js');
    result.termMarksBeforeGlossary = await page.locator('.page.active .aio-term').count();
    if (result.termMarksBeforeGlossary) {
      await page.locator('.page.active .aio-term').first().hover().catch(() => {});
      await page.waitForFunction(() => Array.isArray(window.GLOSSARY), null, { timeout: 10000 }).catch(() => {});
    }
    result.glossaryOnTermHover = await page.evaluate(() => performance.getEntriesByType('resource').some((entry) => /\/js\/aio-glossary\.js/.test(entry.name)));
  }
  result.routeMs = routeMs;
  result.wallMs = Date.now() - wallStart;
  result.totalExternalRequests = externalRequests.length;
  result.quoteRequests = quoteRequests.length;
  result.initialExternalRequests = initialExternalRequests.length;
  result.initialQuoteRequests = initialQuoteRequests.length;
  result.bootObservationWindowMs = BOOT_OBSERVATION_WINDOW_MS;
  result.onDemandChartLibrary = await verifyOnDemandChartLibrary(browser);
  result.scenarioView = await verifyScenarioView(page).catch((error) => ({ passed: false, reason: error.message }));
  result.tapsBeforeModuleBoot = await verifyTapsBeforeModuleBoot(browser).catch((error) => ({ passed: false, reason: error.message }));
  const failures = [];
  if (result.fcpMs == null || result.fcpMs > 2500) failures.push(`FCP ${result.fcpMs}ms > 2500ms`);
  if (result.routeMs > 2000) failures.push(`initial route ${result.routeMs}ms > 2000ms`);
  if (result.maxLongTaskMs > 2500) failures.push(`max long task ${result.maxLongTaskMs}ms > 2500ms`);
  if (result.activePage !== 'page-signal') failures.push(`route did not activate signal (${result.activePage})`);
  if (!result.scenarioDepthDeferred || !result.scenarioView.passed) failures.push(`scenario view deferred mount or navigation failed (${JSON.stringify(result.scenarioView)})`);
  if (!result.scenarioStateLoaded) failures.push('v60.24 scenario-state.json was not loaded on the default 시장 신호 view (the story view defers DOM only)');
  if (result.bootStatusPresent) failures.push('boot status did not hard-release');
  if (!result.tapsBeforeModuleBoot.passed) failures.push(`v60.75 with the bootstrap module held back, a sidebar menu tap did not switch the screen or the theme toggle did not work (the markup dispatcher must install before the module boot set): ${JSON.stringify(result.tapsBeforeModuleBoot)}`);
  if (!measureSource) {
    // The AI panel script and reference corpus wait for an AI control; hovering it starts both.
    if (result.aiPanelRequestsBeforeUse.length) failures.push(`AI panel files fetched before any AI control was reached: ${result.aiPanelRequestsBeforeUse.join(', ')}`);
    const corpusChunk = Object.entries(chunkInputs).find(([, inputs]) => inputs.includes('src/domain/research/supplied-materials.js'))?.[0];
    const pipelineChunk = Object.entries(chunkInputs).find(([, inputs]) => inputs.includes('src/ai/response/request-pipeline.js'))?.[0];
    const panelChunk = Object.entries(chunkInputs).find(([, inputs]) => inputs.includes('src/ui/chat/panel.js'))?.[0];
    if (!panelChunk) failures.push('the AI panel (src/ui/chat/panel.js) is not a lazy chunk of the bundle');
    for (const needed of [panelChunk, corpusChunk, pipelineChunk].filter(Boolean)) if (!result.aiPanelOnHover.includes(needed)) failures.push(`hovering the AI button did not start ${needed}`);
    if (result.glossaryBeforeUse) failures.push('js/aio-glossary.js fetched before any glossary control or term mark was reached');
    if (!result.termMarksBeforeGlossary) failures.push('no term mark on the active route before the glossary loaded (marks must not wait for it)');
    else if (!result.glossaryOnTermHover) failures.push('pointing at a term mark did not load js/aio-glossary.js');
    const lazyBudget = bootBudget.postBootLazyBudget?.rawBytes;
    if (!(lazyBudget > 0)) failures.push('architecture/boot-budget.json has no postBootLazyBudget.rawBytes');
    else if (result.jsByKind.postBootLazy > lazyBudget) failures.push(`post-boot lazy JS ${result.jsByKind.postBootLazy} bytes in ${MEASURE_WINDOW_MS} ms > budget ${lazyBudget} (${result.largestLazyFiles.map((entry) => `${entry.path} ${entry.bytes}`).join(', ')})`);
    if (result.resourceEntries >= 2000) failures.push(`resource timing buffer full (${result.resourceEntries}); the byte count is cut short`);
  }
  if (!result.onDemandChartLibrary.passed) failures.push(`P1756 on-demand chart library: boot fetched a chart library, lightweight-charts was not loaded once, or a Chart.js URL was requested (${JSON.stringify(result.onDemandChartLibrary)})`);
  const targets = operationsSlo.targets?.bootPerformance || {};
  const targetFailures = [];
  if (result.initialExternalRequests > targets.initialExternalRequestsMax) targetFailures.push(`initial external ${result.initialExternalRequests} > ${targets.initialExternalRequestsMax}`);
  if (result.initialQuoteRequests > targets.initialQuoteRequestsMax) targetFailures.push(`initial quotes ${result.initialQuoteRequests} > ${targets.initialQuoteRequestsMax}`);
  if (result.activeRouteDomNodes > targets.domNodesMax) targetFailures.push(`active DOM ${result.activeRouteDomNodes} > ${targets.domNodesMax}`);
  if (result.domNodes > targets.totalDomNodesDiagnosticMax) targetFailures.push(`total DOM ${result.domNodes} > ${targets.totalDomNodesDiagnosticMax}`);
  if (result.maxLongTaskMs > targets.maxLongTaskMs) targetFailures.push(`max long task ${result.maxLongTaskMs} > ${targets.maxLongTaskMs}`);
  if (result.totalLongTaskMs > targets.totalLongTaskMs) targetFailures.push(`total long task ${result.totalLongTaskMs} > ${targets.totalLongTaskMs}`);
  result.decodedJsMb = Math.round(result.decodedJsBytes / 10485.76) / 100;
  if (Number.isFinite(targets.decodedJsMbMax) && result.decodedJsMb > targets.decodedJsMbMax) targetFailures.push(`decoded same-origin JS ${result.decodedJsMb}MB > ${targets.decodedJsMbMax}MB`);
  // Report-only: a phone failure or miss is recorded, never added to failures or targetFailures.
  const phoneProfile = await measurePhoneProfile(browser).catch((error) => ({ policy: 'report-only', error: error.message }));
  const statusLines = git(['status', '--short']) || '';
  evidence = {
    schemaVersion: 'aio-boot-performance-evidence.v1',
    observedAt: new Date().toISOString(),
    appRevision: version,
    gitHead: git(['rev-parse', 'HEAD']),
    gitClean: statusLines.length === 0,
    environment: { browser: 'chromium', browserVersion: browser.version(), platform: process.platform, node: process.version, viewport: `${DESKTOP_PRIMARY_VIEWPORT.width}x${DESKTOP_PRIMARY_VIEWPORT.height}` },
    command: 'node scripts/ci-boot-interaction-check.mjs',
    gateStatus: failures.length ? 'FAIL' : 'PASS',
    targetStatus: targetFailures.length ? 'TARGET_MISS' : 'TARGET_COMPLIANT',
    // Codex audit F13: the operations-slo targets are a reported goal, not a blocking gate; qa-runner
    // prints a TARGET_MISS line beside the PASS so a green run is never read as "performance target met".
    targetPolicy: 'report-not-blocking',
    targetFailures,
    metrics: result,
    phoneProfile
  };
  writeFileSync(resolve(root, '_artifacts', 'boot-interaction-report.json'), `${JSON.stringify(evidence, null, 2)}\n`);
  console.log(JSON.stringify(evidence, null, 2));
  const frameLine = (frames) => (frames || []).slice(0, 3).map((frame) => `${frame.duration}ms@${frame.startTime} ${[...new Set(frame.scripts.map((script) => script.sourceURL || script.invokerType))].join('+') || 'no-script'}`).join(', ');
  console.error(phoneProfile.error
    ? `[boot] phone(${PHONE_CPU_RATE}x CPU) report-only: not measured (${phoneProfile.error})`
    : `[boot] phone(${PHONE_CPU_RATE}x CPU) report-only: FCP ${phoneProfile.fcpMs}ms, DCL ${phoneProfile.dclMs}ms, route ${phoneProfile.routeMs}ms, long tasks in ${PHONE_WINDOW_MS}ms max ${phoneProfile.maxLongTaskMs}/total ${phoneProfile.totalLongTaskMs}/count ${phoneProfile.longTaskCount}, long frames ${phoneProfile.longFrameCount} (blocking ${phoneProfile.longFrameBlockingMs}ms); top ${frameLine(phoneProfile.topLongFrames)}`);
  if (targetFailures.length) console.error(`[boot] TARGET_MISS (reported, not blocking): ${targetFailures.join('; ')}`);
  if (failures.length) throw new Error(`boot interaction gate failed: ${failures.join('; ')}`);
} finally {
  await closeAll({ browser, server });
  if (stageDir) rmSync(stageDir, { recursive: true, force: true });
}
