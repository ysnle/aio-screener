import { readFileSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { startLocalServer, closeAll } from '../scripts/lib/browser-gate.mjs';

const source = 'e4a17715db36dc9db2528dcdc3b3509af013ee09';
const clock = new Date(Date.parse(JSON.parse(readFileSync(new URL('../public-data/screener.json', import.meta.url), 'utf8')).asOf) + 3600000).toISOString();
const server = await startLocalServer(0, { root: resolve('.'), label: 'direct persistence audit' });
const origin = `http://127.0.0.1:${server.port}`;
const rows = [];
let browser;
async function scenario(id, name, expected, exercise) {
  const context = await browser.newContext({ viewport: { width: 1360, height: 950 }, serviceWorkers: 'block' });
  await context.route('**/*', (route) => route.request().url().startsWith(`${origin}/`) ? route.continue() : route.abort());
  await context.addInitScript(() => { if (location.protocol === 'http:' && location.hostname === '127.0.0.1') localStorage.setItem('aio_disclaimer_ack_v1', '1'); });
  const pageErrors = [];
  context.on('page', (page) => page.on('pageerror', (error) => pageErrors.push(error.message)));
  try {
    const actual = await exercise(context);
    rows.push({ id, name, expected, actual, match: isDeepStrictEqual(actual, expected), pageErrors });
  } catch (error) { rows.push({ id, name, expected, error: String(error), match: false, pageErrors }); }
  finally { await context.close(); }
}
async function blank(context) {
  const page = await context.newPage();
  await page.addInitScript(() => {
    globalThis.auditPause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    globalThis.auditPromise = () => { let resolve; const promise = new Promise((yes) => { resolve = yes; }); return { promise, resolve }; };
  });
  await page.goto(`${origin}/version.json`, { waitUntil: 'domcontentloaded' });
  return page;
}

try {
  browser = await chromium.launch();
  await scenario('IDB-01', 'two IDB connections save concurrently, then remove and keep each other’s input', ['two', 'one'], async (context) => {
    const page = await blank(context);
    return page.evaluate(async () => {
      const { createScreenerRunArchive } = await import('/src/storage/screener-runs.js');
      const { captureScreenRun, createDefaultScreenDefinitions } = await import('/src/domain/screener/screen-engine.js');
      const definition = createDefaultScreenDefinitions()[0];
      const record = (snapshotId) => captureScreenRun({ definition, rows: [], snapshotId, startedAt: '2026-12-01T10:00:00Z', completedAt: '2026-12-01T10:00:00Z' });
      const a = createScreenerRunArchive({ indexedDB }), b = createScreenerRunArchive({ indexedDB });
      const results = await Promise.all([a.put(record('one')), b.put(record('two'))]);
      const before = await a.list();
      await b.remove(results[0].id);
      const after = await a.list();
      return [before.length === 2 ? 'two' : `${before.length}`, after.length === 1 ? 'one' : `${after.length}`];
    });
  });
  await scenario('IDB-02', 'shape-invalid archive entry should be rejected and preserve a valid entry', { writeRejected: true, listed: ['saved-good'], listError: null }, async (context) => {
    const page = await blank(context);
    return page.evaluate(async () => {
      const { createScreenerRunArchive } = await import('/src/storage/screener-runs.js');
      const { captureScreenRun, createDefaultScreenDefinitions } = await import('/src/domain/screener/screen-engine.js');
      const archive = createScreenerRunArchive({ indexedDB });
      const good = captureScreenRun({ definition: createDefaultScreenDefinitions()[0], rows: [], snapshotId: 'saved-good' });
      await archive.put(good);
      const writeRejected = await archive.put({ run: { runId: 'shape-missing' }, contentHash: 'set' }).then(() => false, () => true);
      const listResult = await archive.list().then((rows) => ({ listed: rows?.map((entry) => entry.run.snapshotId) ?? null, listError: null }), (error) => ({ listed: null, listError: error.name }));
      return { writeRejected, ...listResult };
    });
  });
  await scenario('IDB-03', 'existing old-format news should be visible on the first read after migration begins', { first: 'old on disk', eventual: 'old on disk' }, async (context) => {
    const page = await blank(context);
    return page.evaluate(async () => {
      const { installNewsCache } = await import('/src/storage/news-cache.js');
      await new Promise((resolve, reject) => {
        const request = indexedDB.open('AIOScreenerDB', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('news', { keyPath: '_idbKey' });
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result, tx = db.transaction('news', 'readwrite');
          tx.objectStore('news').put({ _idbKey: 'sample', title: 'old on disk', link: 'sample', ts: Date.now() });
          tx.oncomplete = () => { db.close(); resolve(); };
        };
      });
      installNewsCache(window);
      const first = (await window._idbLoadNews())?.[0]?.title ?? null;
      let eventual = first;
      for (let i = 0; i < 31 && !eventual; i += 1) { await auditPause(10); eventual = (await window._idbLoadNews())?.[0]?.title ?? null; }
      return { first, eventual };
    });
  });
  await scenario('IDB-04', 'late legacy copy for a URL must not overwrite a newer news fetch', { before: 'current', after: 'current' }, async (context) => {
    const page = await blank(context);
    return page.evaluate(async () => {
      const { installNewsCache } = await import('/src/storage/news-cache.js');
      await new Promise((resolve, reject) => {
        const request = indexedDB.open('AIOScreenerDB', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('news', { keyPath: '_idbKey' });
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const db = request.result, tx = db.transaction('news', 'readwrite');
          tx.objectStore('news').put({ _idbKey: 'sample', title: 'legacy', link: 'sample', ts: Date.now() - 60000 });
          tx.oncomplete = () => { db.close(); resolve(); };
        };
      });
      const discovered = auditPromise(), release = auditPromise();
      const getDatabases = indexedDB.databases.bind(indexedDB);
      indexedDB.databases = async () => { discovered.resolve(); await release.promise; return getDatabases(); };
      installNewsCache(window);
      await window._idbLoadNews(); await discovered.promise;
      await window._idbSaveNews([{ title: 'current', link: 'sample' }]);
      const before = (await window._idbLoadNews())?.[0]?.title ?? null;
      release.resolve();
      let after = before;
      for (let i = 0; i < 31 && after === before; i += 1) { await auditPause(10); after = (await window._idbLoadNews())?.[0]?.title ?? null; }
      return { before, after };
    });
  });
  await scenario('TABS-01', 'two genuine tabs with the same localStorage concurrently save research captures', ['AAA', 'BBB'], async (context) => {
    const a = await blank(context), b = await blank(context);
    const start = (page, symbol) => page.evaluate(async (symbol) => {
      const { createResearchSnapshots } = await import('/src/data/research-snapshots.js');
      const gate = auditPromise();
      window.releaseCapture = gate.resolve;
      const store = createResearchSnapshots({ storage: localStorage, digest: async (serialization) => {
        await gate.promise;
        return [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(serialization)))].map((x) => x.toString(16).padStart(2, '0')).join('');
      } });
      window.auditCapture = store.capture({ kind: 'stock', symbol, quote: { value: 100, currency: 'USD' } });
    }, symbol);
    await start(a, 'AAA'); await start(b, 'BBB');
    await a.evaluate(() => { window.releaseCapture(); return window.auditCapture; });
    await b.evaluate(() => { window.releaseCapture(); return window.auditCapture; });
    return a.evaluate(async () => (await import('/src/data/research-snapshots.js')).createResearchSnapshots({ storage: localStorage }).list().map((row) => row.content.symbol).sort());
  });
  await scenario('VAULT-BROWSER-01', 'a real Chromium Web Storage record of 180,000 bytes also round-trips as v2 Vault media', { browserStorage: 180000, vault: 180000 }, async (context) => {
    const page = await blank(context);
    return page.evaluate(async () => {
      const c = await import('/src/storage/vault-crypto.js');
      const raw = 'a'.repeat(180000); localStorage.setItem('synthetic-record', raw);
      const salt = new Uint8Array(16), magic = Uint8Array.of(65, 73, 79, 2);
      const key = await c.deriveVaultKey('synthetic-audit-input', salt, 310000);
      let vault;
      try {
        const sealed = await c.encryptVaultBytes(key, raw);
        const reopened = c.parseVaultEnvelope(c.packVaultEnvelope(magic, sealed.iv, salt, sealed.ciphertext), magic);
        vault = (await c.decryptVaultBytes(key, reopened.iv, reopened.ciphertext)).length;
      } catch (error) { vault = error.name; }
      return { browserStorage: localStorage.getItem('synthetic-record').length, vault };
    });
  });
  await scenario('SCHED-01', 'revisiting another quote route cancels the prior route owner', { cancelled: true, previousReason: 'route-changed', pending: true }, async (context) => {
    const p = await blank(context);
    return p.evaluate(async () => {
      const { installRefreshScheduler } = await import('/src/app/refresh-scheduler.js');
      let page = 'signal'; window.AIO = { getActivePage: () => page };
      window._aioBootPhase = { quoteReady: true };
      installRefreshScheduler(window);
      const pending = auditPromise(), started = auditPromise();
      window.fetchLiveQuotes = () => { started.resolve(); return pending.promise; };
      const show = (id) => { page = id; document.dispatchEvent(new CustomEvent('aio:pageShown', { detail: id })); };
      show('signal'); await started.promise;
      const previous = window._aioPageRefreshControllers.signal;
      show('screener'); await auditPause(0);
      const result = { cancelled: previous.signal.aborted, previousReason: previous.signal.reason ?? null, pending: window.REFRESH_SCHEDULE.quotes._inFlight };
      pending.resolve({ ok: true, updated: true });
      return result;
    });
  });
  await scenario('SCHED-02', 'moving from a quote route to a route with no refresh obligations still cancels the old route owner', { cancelled: true, ambientWork: true }, async (context) => {
    const p = await blank(context);
    return p.evaluate(async () => {
      const { installRefreshScheduler } = await import('/src/app/refresh-scheduler.js');
      let page = 'signal'; window.AIO = { getActivePage: () => page };
      window._aioBootPhase = { quoteReady: true };
      installRefreshScheduler(window);
      const pending = auditPromise(), started = auditPromise();
      window.fetchLiveQuotes = () => { started.resolve(); return pending.promise; };
      const show = (id) => { page = id; document.dispatchEvent(new CustomEvent('aio:pageShown', { detail: id })); };
      show('signal'); await started.promise;
      const previous = window._aioPageRefreshControllers.signal;
      show('guide'); await auditPause(0);
      const result = { cancelled: previous.signal.aborted, ambientWork: window.REFRESH_SCHEDULE.quotes._inFlight };
      pending.resolve({ ok: true, updated: true });
      return result;
    });
  });
  await scenario('SCHED-03', 'quotes and news run in parallel; the ongoing task must continue to appear active when the first finishes', { getterActive: true, unfinished: true }, async (context) => {
    const p = await blank(context);
    return p.evaluate(async () => {
      const { installRefreshScheduler } = await import('/src/app/refresh-scheduler.js');
      window.AIO = {}; installRefreshScheduler(window);
      const quote = auditPromise(), news = auditPromise();
      window.fetchLiveQuotes = () => quote.promise;
      window.fetchAllNews = () => news.promise;
      const first = window.AIO.runScheduledRefresh({ keys: ['quotes'], reason: 'quotes-request' });
      const second = window.AIO.runScheduledRefresh({ keys: ['news'], reason: 'news-request' });
      quote.resolve({ ok: true, updated: true }); await first;
      const result = { getterActive: window.AIO.getRefreshState().active, unfinished: window.REFRESH_SCHEDULE.news._inFlight };
      news.resolve({ ok: true, updated: true }); await second;
      return result;
    });
  });
  await scenario('SCHED-04', 'a no-update provider response must preserve the last acquisition time', { lastOkUnchanged: true, markCalls: 0 }, async (context) => {
    const p = await blank(context);
    return p.evaluate(async () => {
      const { installRefreshScheduler } = await import('/src/app/refresh-scheduler.js');
      window.AIO = {}; installRefreshScheduler(window);
      let markCalls = 0; window._markFetch = () => { markCalls++; };
      window.fetchAllNews = async () => ({ ok: true, updated: false, status: 'cached' });
      const old = Date.now() - 100000; window.REFRESH_SCHEDULE.news._lastOk = old;
      await window.AIO.runScheduledRefresh({ keys: ['news'], reason: 'explicit-revalidate' });
      return { lastOkUnchanged: window.REFRESH_SCHEDULE.news._lastOk === old, markCalls };
    });
  });
  await scenario('APP-01', 'actual Screener page stores a run, reloads and reopens it in the UI', { persisted: true, replayButton: true, replayLabel: true, rowCountPositive: true, countsSame: true }, async (context) => {
    const p = await context.newPage();
    const artifactResponses = [];
    p.on('response', (response) => { if (/screener(?:-universe)?\.json/i.test(response.url())) artifactResponses.push([new URL(response.url()).pathname, response.status()]); });
    await p.clock.setFixedTime(new Date(clock));
    await p.goto(`${origin}/index.html`, { waitUntil: 'domcontentloaded' });
    const awaitRows = () => p.waitForFunction(() => window.AIO_ARCH?.getScreenerRows?.().length > 0, null, { timeout: 30000 });
    try { await awaitRows(); }
    catch (error) {
      const diagnostic = await p.evaluate(() => ({ api: typeof window.AIO_ARCH?.runScreenerDefinition, rows: window.AIO_ARCH?.getScreenerRows?.()?.length ?? null, state: window.AIO_ARCH?.getScreenerState?.()?.error ?? null, route: document.querySelector('.page.active')?.id }));
      throw new Error(`Screener data unavailable: ${JSON.stringify({ diagnostic, artifactResponses })}`, { cause: error });
    }
    const enter = async () => {
      await p.evaluate(() => window.showPage('screener'));
      await p.waitForFunction(() => document.querySelector('#page-screener.active #scr-run-history')?.dataset.archiveLoaded === 'true', null, { timeout: 18000 });
      // The site's operator UI is intentionally hidden by default. Enable its documented CSS state for this fixture.
      await p.evaluate(() => { document.body.classList.add('aio-dev-mode'); document.getElementById('scr-developer-drawer').open = true; });
    };
    const measure = () => p.evaluate(() => ({ hash: document.getElementById('scr-workbench-status')?.dataset.resultHash, universe: document.getElementById('scr-funnel-universe')?.textContent, passed: document.getElementById('scr-funnel-passed')?.textContent }));
    await enter();
    await p.locator('[data-aio-screener-action="screen-run-visual"]').click({ timeout: 7000 });
    const persisted = await p.waitForFunction(() => document.getElementById('scr-workbench-status')?.dataset.persistence === 'persisted', null, { timeout: 10000 }).then(() => true, () => false);
    const run = await measure();
    await p.reload({ waitUntil: 'domcontentloaded' });
    await awaitRows(); await enter();
    const button = p.locator('#scr-run-history').getByRole('button', { name: '저장 입력으로 재현' });
    await button.click({ timeout: 7000 });
    const replayLabel = await p.waitForFunction(() => /보관 실행 재현/.test(document.querySelector('#scr-workbench-status')?.textContent || ''), null, { timeout: 7000 }).then(() => true, () => false);
    const replay = await measure();
    return { persisted, replayButton: (await button.count()) > 0, replayLabel, rowCountPositive: Number(run.universe?.replace(/\D/g, '')) > 0, countsSame: Boolean(run.hash) && isDeepStrictEqual(run, replay) };
  });

  const totals = { cases: rows.length, match: rows.filter((row) => row.match).length, differing: rows.filter((row) => !row.match).length };
  if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify({ source, clock, browser: browser.version(), totals, rows }, null, 2) + '\n');
  console.log(JSON.stringify({ totals, rows }, null, 2));
} finally { await closeAll({ browser, server }); }
