import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { closeAll, startLocalServer } from './lib/browser-gate.mjs';
import { stagePagesCode } from './lib/pages-bundle-config.mjs';

// A real staged worker. Initial page requests predate controller takeover, so no controlled reload may precede the first disconnect.
const root = fileURLToPath(new URL('..', import.meta.url));
const stage = mkdtempSync(join(tmpdir(), 'aio-offline-browser-'));
let server, proxy, browser;
try {
  const pages = stagePagesCode(root, join(stage, 'pages'));
  execFileSync(process.execPath, ['scripts/build-pages-bundle.mjs', pages], { cwd: root });
  server = await startLocalServer(0, { label: 'offline-browser/server', env: { AIO_SERVE_ROOT: pages, AIO_BROWSER_CLOCK_AT: '' } });
  let documentDown = false;
  let unboundBootstrapRequests = 0;
  proxy = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');
    if (documentDown && ['/', '/index.html'].includes(url.pathname)) {
      response.writeHead(503).end('document unavailable');
      return;
    }
    if (documentDown && ['/src/ui/actions/entry.js', '/src/app/bootstrap.js'].includes(url.pathname)) {
      unboundBootstrapRequests++;
      response.writeHead(200, { 'Content-Type': 'text/javascript' }).end('throw new Error("wrong boot generation");');
      return;
    }
    try {
      const upstream = await fetch(`http://127.0.0.1:${server.port}${url.pathname}${url.search}`);
      response.writeHead(upstream.status, { 'Content-Type': upstream.headers.get('content-type') || 'application/octet-stream' });
      response.end(Buffer.from(await upstream.arrayBuffer()));
    } catch (_) { response.writeHead(502).end(); }
  });
  await new Promise((ready, reject) => proxy.once('error', reject).listen(0, 'localhost', ready));
  const origin = `http://localhost:${proxy.address().port}`;
  browser = await chromium.launch();
  for (const width of [1440, 390]) {
    const context = await browser.newContext({ viewport: { width, height: 900 }, locale: 'ko-KR' });
    try {
      await context.addInitScript(() => {
        window.__aioUserBoot = true;
        localStorage.setItem('aio_disclaimer_ack_v1', '1');
      });
      await context.route((url) => url.origin !== origin, (route) => route.abort());
      const page = await context.newPage();
      const errors = [];
      page.on('pageerror', (error) => errors.push(error.message));
      let navigations = 0;
      page.on('request', (request) => { if (request.isNavigationRequest() && request.frame() === page.mainFrame()) navigations += 1; });
      const path = `/index.html${width === 390 ? '?offline-check=1' : ''}#macro?view=releases`;
      const waitForMacro = () => page.waitForFunction(() => document.querySelector('#page-macro.active[data-view="releases"]')?.dataset.aioRouteModuleState === 'ready');
      await page.goto(origin + path, { waitUntil: 'load' });
      await page.waitForFunction(() => !!navigator.serviceWorker.controller);
      await waitForMacro();
      assert.equal(navigations, 1, 'P2602 first control must occur on the original document');
      const shellAsset = (file) => page.evaluate(async (name) => {
        const cache = await caches.open((await caches.keys()).find((key) => key.startsWith('aio-shell-')));
        return Boolean(await cache.match(name));
      }, file);
      // The deploy links its stylesheet under a content hash (src/chunks/responsive-<HASH>.css), kept in the chunk cache.
      const sheet = await page.evaluate(() => document.querySelector('link[rel="stylesheet"][href^="src/chunks/responsive-"]')?.getAttribute('href'));
      assert.match(sheet || '', /^src\/chunks\/responsive-[A-Z0-9]{8}\.css$/, 'the staged page must link the content-hashed stylesheet');
      const cachedSheet = () => page.evaluate(async (href) => Boolean(await caches.match(new URL(href, location.href).href)), sheet);
      assert.equal(await cachedSheet(), false, 'P2602 the first visit did not warm the stylesheet in CacheStorage');

      await context.setOffline(true);
      const cold = await page.reload({ waitUntil: 'domcontentloaded' });
      assert.equal(cold.status(), 503, 'P2602 the worker must serve an honest offline recovery document');
      await page.getByRole('heading', { name: '연결을 확인해 주세요' }).waitFor();
      assert.equal(page.url(), origin + path, 'P2602 offline recovery must retain the original route and query');
      assert.deepEqual(errors, [], 'P2602 the incomplete app must not execute any scripts');

      await context.setOffline(false);
      await page.getByRole('button', { name: '다시 시도' }).click();
      await waitForMacro();
      assert.equal(page.url(), origin + path, 'P2602 retry must open the original route');
      await page.waitForFunction(async (href) => {
        const chunks = await caches.open('aio-chunks');
        const urls = [...document.querySelectorAll('script[src*="?v="], link[rel="stylesheet"][href^="src/"], script[type="module"][src], link[rel="modulepreload"]')]
          .map((node) => node.src || node.href);
        return urls.length > 8 && (await Promise.all(urls.map((url) => caches.match(url)))).every(Boolean)
          && !!await chunks.match(new URL(href, location.href).href);
      }, sheet);

      await context.setOffline(true);
      const warmed = await page.goto(origin + '/?offline-check=2#macro?view=releases', { waitUntil: 'domcontentloaded' });
      assert.equal(warmed.status(), 200, 'P2602 a complete cached release must remain usable through the root alias');
      await waitForMacro();
      assert.deepEqual(errors, [], 'P2602 the warmed application must boot without errors');

      await context.setOffline(false);
      documentDown = true;
      const partialOutage = await page.reload({ waitUntil: 'domcontentloaded' });
      assert.equal(partialOutage.status(), 200, 'P2602 serve the validated cached release in a partial origin outage');
      await waitForMacro();
      assert.equal(unboundBootstrapRequests, 0, 'P2602 cached HTML must load its cached module entries even when the origin serves another generation');
      assert.deepEqual(errors, [], 'P2602 a partial outage must not execute another shell generation');
      documentDown = false;
      await context.setOffline(true);
      // A content-hashed sheet missing from the chunk cache: the cached page must not boot unstyled.
      await page.evaluate(async (href) => { await (await caches.open('aio-chunks')).delete(new URL(href, location.href).href); }, sheet);
      const sheetless = await page.reload({ waitUntil: 'domcontentloaded' });
      assert.equal(sheetless.status(), 503, 'a cached document whose hashed stylesheet is not cached must serve the offline recovery page');
      await page.getByRole('heading', { name: '연결을 확인해 주세요' }).waitFor();
      await context.setOffline(false);
      await page.getByRole('button', { name: '다시 시도' }).click();
      await waitForMacro();
      await page.waitForFunction(async (href) => !!await (await caches.open('aio-chunks')).match(new URL(href, location.href).href), sheet);
      await context.setOffline(true);
      // Shell assets keep their byte check: the bootstrap entry with another release's bytes is insufficient.
      await page.evaluate(async () => {
        const shell = await caches.open((await caches.keys()).find((key) => key.startsWith('aio-shell-')));
        await shell.put('/src/app/bootstrap.js', new Response('/* different release */', { headers: { 'Content-Type': 'text/javascript' } }));
      });
      const mismatched = await page.reload({ waitUntil: 'domcontentloaded' });
      assert.equal(mismatched.status(), 503, 'P2602 a cached URL with bytes from another release is insufficient');
      await page.getByRole('heading', { name: '연결을 확인해 주세요' }).waitFor();
      console.log(JSON.stringify({ width, sheet, cold: cold.status(), warmed: warmed.status(), partialOutage: partialOutage.status(), sheetless: sheetless.status(), mismatched: mismatched.status(), recoveredRoute: path, errors }));
    } finally {
      await context.close();
    }
  }
} finally {
  await closeAll({ browser, server });
  if (proxy?.listening) await new Promise((resolve) => proxy.close(resolve));
  rmSync(stage, { recursive: true, force: true });
}
