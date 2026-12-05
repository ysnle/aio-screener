import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = resolve(process.argv[2] ?? '.cache/greenfield-earnings-ed0165ab');
const output = process.argv[3] ?? fileURLToPath(new URL('./245-earnings-quality-browser-results.json', import.meta.url));
const types = { '.css': 'text/css', '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = createServer(async (req, res) => {
  const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
  const path = pathname === '/' ? 'index.html' : pathname.slice(1);
  if (!/^[\w./-]+$/.test(path) || path.split('/').includes('..')) { res.writeHead(400).end(); return; }
  try {
    const content = await readFile(join(root, path));
    res.writeHead(200, { 'content-type': types[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(content);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((ready, reject) => server.once('error', reject).listen(0, '127.0.0.1', ready));
const origin = `http://127.0.0.1:${server.address().port}`;
const clock = '2026-12-05T12:00:00Z';
const checkedParts = ['index.html', 'public-data/sec-fiscal-history.json', 'public-data/sec-fundamentals-summary.json'];
const report = { revision: 'ed0165ab080dfca4b757ebff5ba984bd95509b9a', clock,
  hashes: Object.fromEntries(await Promise.all(checkedParts.map(async (path) => [
    path, createHash('sha256').update(await readFile(join(root, path))).digest('hex'),
  ]))), views: [] };
const symbols = ['A', 'AAOI', 'AIG', 'JPM'];
const cardSelector = '#page-fundamental .v2-fiscal-quality';
const browser = await chromium.launch();
try {
  for (const viewport of [{ width: 1440, height: 950 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport, locale: 'ko-KR', hasTouch: viewport.width < 500, serviceWorkers: 'block' });
    await context.route('**/*', (route) => route.request().url().startsWith(`${origin}/`) ? route.continue() : route.abort());
    await context.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
    for (const symbol of symbols) {
      const page = await context.newPage();
      const view = { viewport, symbol, pageErrors: [], sourceResponses: [] };
      report.views.push(view);
      page.on('pageerror', (e) => view.pageErrors.push(e.message));
      page.on('response', (response) => {
        const path = new URL(response.url()).pathname;
        if (checkedParts.some((part) => path === `/${part}`)) view.sourceResponses.push({ path, status: response.status() });
      });
      await page.clock.setFixedTime(new Date(clock));
      await page.goto(`${origin}/index.html#fundamental?sym=${encodeURIComponent(symbol)}`, { waitUntil: 'domcontentloaded', timeout: 35000 });
      const card = page.locator(cardSelector);
      const pageRoot = page.locator('#page-fundamental');
      if (symbol === 'JPM') {
        await pageRoot.locator('#fund-flow .sx-card').first().waitFor({ timeout: 35000 });
        view.cardVisible = await card.isVisible();
      } else {
        await card.waitFor({ timeout: 35000 });
        view.cardVisible = true;
        view.card = await card.evaluate((node) => ({
          title: node.querySelector('.sx-card__title')?.textContent,
          periodInCard: node.querySelector('.sx-card__meta')?.textContent ?? null,
          groupPeriods: [...(node.closest('section') ?? node.parentElement).querySelectorAll('.fiscal-group-period')].map((item) => item.textContent),
          rows: [...node.querySelectorAll('.v2-fiscal-row')].map((row) => row.innerText.replace(/\s+/g, ' ').trim()),
          chartLabels: [...node.querySelectorAll('[role="img"][aria-label]')].map((item) => item.getAttribute('aria-label')),
          width: [node.clientWidth, node.scrollWidth],
        }));
        const method = pageRoot.locator('[data-entity-section="methods"] details').first();
        const toggle = method.locator('summary');
        await toggle.waitFor({ timeout: 20000 });
        await toggle.focus();
        await page.keyboard.press('Enter');
        view.method = await method.evaluate((node) => ({
          open: node.open,
          keyboardFocus: node.querySelector('summary') === node.ownerDocument.activeElement,
          includesCashChain: [...node.querySelectorAll('h4')].some((heading) => heading.textContent.includes('현금 사슬의 원리와 한계')),
        }));
      }
      view.pagePeriod = await pageRoot.locator('.fiscal-period-basis').allTextContents();
      view.tool = await page.evaluate(async (selected) => {
        const { STOCK_TOOLS } = await import('/src/ai/tools/stock-tools.js');
        const { text, asOf, error } = await STOCK_TOOLS.find(({ name }) => name === 'fundamentals').run({ symbol: selected }, { root: window, now: Date.now() });
        return { asOf, error, cashChain: text?.split('【현금 사슬')[1] ?? null };
      }, symbol);
      await page.close();
    }
    await context.close();
  }
  await writeFile(output, `${JSON.stringify(report, null, 2)}\n`);
  assert.equal(report.views.length, 8);
  for (const view of report.views) {
    assert.deepEqual(view.pageErrors, []);
    assert.ok(view.sourceResponses.some(({ path, status }) => path.endsWith('sec-fiscal-history.json') && status === 200));
    assert.ok(view.sourceResponses.some(({ path, status }) => path.endsWith('sec-fundamentals-summary.json') && status === 200));
    assert.match(view.tool.asOf, /SEC 공시/);
    assert.equal(view.cardVisible, view.symbol !== 'JPM');
    assert.ok(view.tool.cashChain);
    if (view.cardVisible) {
      assert.ok(view.card.groupPeriods.length || view.pagePeriod.some((label) => /회계연도 말 \d{4}/.test(label)));
      assert.deepEqual(view.method, { open: true, keyboardFocus: true, includesCashChain: true });
      assert.equal(view.card.width[0], view.card.width[1]);
    }
    if (view.symbol === 'AIG') {
      assert.ok(!view.card.rows.some((row) => row.startsWith('이자비용')));
      assert.match(view.tool.cashChain, /\n이자비용:/);
    }
    if (view.symbol === 'AAOI') assert.ok(view.card.rows.some((row) => row.includes('현금이 버티는 기간')));
    if (view.symbol === 'A') assert.ok(view.card.rows.some((row) => row.includes('잉여현금흐름 변화')));
  }
  console.log(JSON.stringify({ revision: report.revision, views: report.views.length, symbols }));
} finally {
  await browser.close();
  await new Promise((done) => server.close(done));
}
