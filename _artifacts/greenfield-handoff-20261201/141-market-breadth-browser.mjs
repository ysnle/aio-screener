import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const [root, overlay, output] = process.argv.slice(2);
const { startLocalServer, closeAll } = await import(pathToFileURL(resolve(root, 'scripts/lib/browser-gate.mjs')).href);
const evidence = { codeRevision: 'e4a17715db36dc9db2528dcdc3b3509af013ee09', dataRevision: '4dd8a6e8f3e92fd5910608c2cd9e7366043e8269',
  clock: '2026-12-04T00:27:00Z', views: [], errors: [] };
let server, browser;
try {
  server = await startLocalServer(0, { label: 'greenfield-market-breadth', env: { AIO_BROWSER_CLOCK_AT: evidence.clock, AIO_BROWSER_DATA_ROOT: resolve(overlay) } });
  browser = await chromium.launch();
  const base = 'http://127.0.0.1:' + server.port;
  for (const viewport of [{ width: 1440, height: 950 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport, locale: 'ko-KR', serviceWorkers: 'block', hasTouch: viewport.width < 500 });
    try {
      await context.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
      const page = await context.newPage();
      const pageErrors = [];
      page.on('pageerror', (error) => pageErrors.push(error.message));
      await page.route('**/*', (route) => route.request().url().startsWith(base + '/') ? route.continue() : route.abort());
      await page.goto(base + '/index.html#breadth', { waitUntil: 'domcontentloaded', timeout: 20000 });
      await page.waitForFunction(() => document.getElementById('breadth-state')?.innerText === '양호', null, { timeout: 28000 });
      await page.waitForFunction(() => document.querySelector('[data-metric=hl] .breadth-drill-date option')?.value === '2026-12-03', null, { timeout: 20000 });
      const overview = await page.evaluate(async () => {
        const { buildBreadthCards } = await import('/src/ui/components/breadth-board.js');
        const { buildMarketContentContext } = await import('/src/ai/context/market-content.js');
        const read = (id) => document.getElementById(id)?.innerText || null;
        const cards = buildBreadthCards(window._aioHistory);
        const highLow = cards.find((item) => item.id === 'hl');
        const metric = (id) => document.querySelector(`#breadth-chart-grid section[data-metric="${id}"]`);
        return { status: read('breadth-state'), marker: read('breadth-read'), basis: read('breadth-basis'), flip: read('breadth-flip'),
          mid: metric('b50')?.innerText, long: metric('b200')?.innerText, highsLows: highLow.latest,
          chartSvg: metric('hl')?.querySelector('svg')?.getAttribute('aria-label'),
          options: metric('hl')?.querySelectorAll('select option').length,
          chartOnNov5: highLow.series.find((point) => point.date === '2026-11-05'),
          historyNov5: window._aioHistory.find((row) => row.date === '2026-11-05')?.breadthNewHighs,
          ai: buildMarketContentContext({ query: '시장 폭과 신고가', history: window._aioHistory }).split('\n').slice(0, 10)
        };
      });
      assert.equal(overview.status, '양호');
      assert.match(overview.marker, /확인된 3개 가운데 0개/);
      assert.match(overview.mid, /65%/);
      assert.match(overview.long, /63%/);
      assert.match(overview.ai[0], /S&P 500.+2026-12-03/);
      assert.equal(overview.chartOnNov5.date, '2026-11-05');
      const drill = page.locator('section[data-metric=hl] details.breadth-drill');
      await drill.locator('summary').click();
      const dates = drill.locator('select');
      const columns = () => drill.locator('.breadth-drill-col').evaluateAll((nodes) => nodes.map((node) => ({
        name: node.querySelector('h4').textContent,
        visibleRows: node.querySelectorAll('li').length,
        firstSymbol: node.querySelector('button')?.textContent || null
      })));
      const latestDrill = await columns();
      await dates.selectOption('2026-11-05');
      const historicalDrill = await columns();
      assert.equal(overview.historyNov5, 84);
      assert.match(latestDrill[0].name, /18$/);
      assert.match(historicalDrill[0].name, /85$/);
      assert.equal(historicalDrill[0].visibleRows, 40);
      const moverDrill = page.locator('section[data-metric=mv] details.breadth-drill');
      await moverDrill.locator('summary').click();
      const sndk = await moverDrill.getByRole('button', { name: 'SNDK', exact: true }).locator('..').innerText();
      assert.match(sndk, /\+7\.1%/);
      await page.evaluate(() => { location.hash = '#signal'; });
      await page.waitForFunction(() => !document.getElementById('page-signal')?.hidden && !!document.querySelector('#regime-board [data-axis="breadth"]')?.innerText.includes('양호'), null, { timeout: 18000 });
      const market = await page.evaluate(() => ({
        route: location.hash, marketState: document.getElementById('regime-overall')?.innerText || null,
        breadth: document.querySelector('#regime-board [data-axis="breadth"]')?.innerText || null,
        basis: document.getElementById('regime-basis')?.innerText || null
      }));
      assert.match(market.breadth, /양호/);
      assert.deepEqual(pageErrors, []);
      evidence.views.push({ viewport, overview, latestDrill, historicalDrill, sndkInMoverList: sndk, market });
    } catch (error) {
      evidence.errors.push({ viewport, error: error.stack });
    } finally {
      await context.close();
    }
  }
} catch (error) {
  evidence.errors.push({ error: error.stack });
} finally {
  writeFileSync(output, JSON.stringify(evidence, null, 2) + '\n');
  await closeAll({ browser, server });
}
if (evidence.errors.length) process.exitCode = 1;
