import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { chromium } from 'playwright';

const [revision, output] = process.argv.slice(2);
assert.ok(revision && output, 'usage: node <script> <commit> <output>');
const clock = '2026-12-05T06:26:04Z';
const nextClock = '2026-12-05T06:29:04Z';
const memo = new Map();
function blob(path) {
  if (memo.has(path)) return memo.get(path);
  assert.match(path, /^[\w./-]+$/);
  const result = spawnSync('git', ['show', `${revision}:${path}`], { maxBuffer: 48_000_000 });
  const value = result.status === 0 ? result.stdout : null;
  memo.set(path, value);
  return value;
}
const dataPath = 'public-data/data.json';
const historyPath = 'public-data/macro-history.json';
const data = JSON.parse(blob(dataPath));
data.macro = Object.fromEntries(Object.entries(data.macro).filter(([key]) => !/hyOAS/i.test(key)));
const metaAfterWithdrawal = { ...data.meta, generatedAt: '2026-12-05T06:28:00Z' };
const types = { '.js': 'text/javascript', '.html': 'text/html', '.json': 'application/json', '.css': 'text/css', '.svg': 'image/svg+xml' };
const report = { revision, clock, nextClock, hashes: Object.fromEntries(['index.html', dataPath, historyPath].map((f) => [f, createHash('sha256').update(blob(f)).digest('hex')])), views: [] };
let mode = 'initial';
let view = null;
const server = createServer((req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const path = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  if (!/^[\w./-]+$/.test(path) || path.split('/').includes('..')) { res.writeHead(400).end(); return; }
  let status = 200;
  let body;
  if (path === dataPath) body = JSON.stringify(mode === 'initial' ? data : { ...data, meta: metaAfterWithdrawal });
  else if (path === historyPath && mode === 'withdrawn') { status = 410; body = '{"state":"withdrawn"}'; }
  else { body = blob(path); if (!body) status = 404; }
  if (path === dataPath || path === historyPath) view?.requests.push({ mode, path, status, query: url.search });
  res.writeHead(status, { 'content-type': types[extname(path)] || 'application/octet-stream', 'cache-control': 'no-store' }).end(body || 'Not found');
});
await new Promise((ready, reject) => server.once('error', reject).listen(0, '127.0.0.1', ready));
const origin = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch();
const card = '#regime-board [data-axis=credit]';
const read = (page) => page.locator(card).evaluate((node) => ({
  text: node.innerText, state: node.dataset.state, historyPresent: !!window._aioMacroHistory?.series?.hyOas,
  failedAt: window.__aioSharedArtifacts?._aioMacroHistory?.failedAt || null,
  serverGeneratedAt: window._serverDataMeta?.generatedAt || null,
  width: [document.documentElement.clientWidth, document.documentElement.scrollWidth],
}));

try {
  for (const viewport of [{ width: 1440, height: 950 }, { width: 390, height: 844 }]) {
    view = { viewport, errors: [], requests: [] };
    report.views.push(view);
    mode = 'initial';
    const context = await browser.newContext({ viewport, locale: 'ko-KR', hasTouch: viewport.width < 500, serviceWorkers: 'block' });
    try {
      await context.route('**/*', (route) => route.request().url().startsWith(`${origin}/`) ? route.continue() : route.abort());
      await context.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
      async function open() {
        const page = await context.newPage();
        page.on('pageerror', (error) => view.errors.push(error.message));
        await page.clock.setFixedTime(new Date(mode === 'initial' ? clock : nextClock));
        await page.goto(`${origin}/#signal`, { waitUntil: 'domcontentloaded', timeout: 35000 });
        return page;
      }
      const existing = await open();
      await existing.waitForFunction((selector) => document.querySelector(selector)?.innerText.includes('348bp') && window._aioMacroHistory?.series?.hyOas, card, { timeout: 35000 });
      view.initial = await read(existing);
      mode = 'withdrawn';
      await existing.clock.setFixedTime(new Date(nextClock));
      view.serverRefresh = await existing.evaluate(() => window._aioLoadServerData());
      view.afterServerRefresh = await read(existing);
      await existing.evaluate(() => { location.hash = '#macro'; });
      await existing.waitForFunction(() => !!window.__aioSharedArtifacts?._aioMacroHistory?.failedAt, null, { timeout: 25000 });
      await existing.evaluate(() => { location.hash = '#signal'; });
      await existing.locator(`#page-signal.active ${card}`).waitFor({ state: 'visible', timeout: 12000 });
      view.existing = await read(existing);
      const fresh = await open();
      await fresh.waitForFunction((selector) => !!window.__aioSharedArtifacts?._aioMacroHistory?.failedAt && document.querySelector(selector)?.dataset.state === 'unknown',
        card, { timeout: 35000 });
      view.fresh = await read(fresh);
      assert.equal(view.existing.state, 'neutral');
      assert.match(view.existing.text, /348bp/);
      assert.equal(view.fresh.state, 'unknown');
      assert.ok(view.requests.some(({ path, status }) => path === historyPath && status === 410));
      assert.deepEqual(view.errors, []);
    } finally { await context.close(); }
  }
} finally {
  await browser.close();
  await new Promise((done) => server.close(done));
  writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
}
console.log(JSON.stringify({ views: report.views.length, output }));
