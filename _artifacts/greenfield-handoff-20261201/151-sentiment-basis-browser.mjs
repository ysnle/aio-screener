import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const [root, overlay, output] = process.argv.slice(2);
const { startLocalServer, closeAll } = await import(pathToFileURL(resolve(root, 'scripts/lib/browser-gate.mjs')).href);
const evidence = { codeRevision: 'e4a17715db36dc9db2528dcdc3b3509af013ee09', dataRevision: '8bcb7c9b96522c2dc8470957b8f475c8fc0a9404',
  clock: '2026-12-04T01:07:00Z', views: [], errors: [] };
let server, browser;
try {
  server = await startLocalServer(0, { label: 'greenfield-sentiment-basis', env: { AIO_BROWSER_CLOCK_AT: evidence.clock, AIO_BROWSER_DATA_ROOT: resolve(overlay) } });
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
      await page.goto(base + '/index.html#sentiment', { waitUntil: 'domcontentloaded', timeout: 20000 });
      await page.waitForFunction(() => document.querySelector('#sentiment-card-grid')?.innerText.includes('42.7%'), null, { timeout: 20000 });
      for (const id of ['sentiment-raw', 'sentiment-method']) {
        const summary = page.locator('#' + id + ' > summary');
        if (await summary.count()) {
          await summary.focus();
          await summary.press('Enter');
        }
      }
      const view = await page.evaluate(async () => {
        const { marketInterpretation } = await import('/src/data/selectors/interpretation.js');
        const text = (id) => document.getElementById(id)?.innerText;
        const cards = [...document.querySelectorAll('#sentiment-card-grid [data-metric]')].map((node) => ({
          id: node.dataset.metric, text: node.innerText, aria: [...node.querySelectorAll('[aria-label]')].map((leaf) => leaf.getAttribute('aria-label')),
          width: node.clientWidth, scrollWidth: node.scrollWidth
        }));
        const charts = [...document.querySelectorAll('#sentiment-chart-grid [data-metric]')].map((node) => ({
          id: node.dataset.metric, summary: node.innerText, labels: [...node.querySelectorAll('[role=img],svg[aria-label]')].map((leaf) => leaf.getAttribute('aria-label')),
          width: node.clientWidth, scrollWidth: node.scrollWidth
        }));
        const topbarBasis = [...document.querySelectorAll('header *,[role=banner] *')]
          .filter((node) => node.children.length === 0 && node.getClientRects().length && node.textContent.includes('종가 기준'))
          .map((node) => node.textContent.trim());
        return { native: document.querySelector('#page-sentiment').dataset.aioSentimentBoardRenderer, basis: text('sentiment-basis'), topbarBasis,
          state: text('sentiment-state'), synthesis: text('sentiment-synthesis'), cards, charts,
          method: { open: document.getElementById('sentiment-method')?.open, text: text('sentiment-method') },
          raw: { open: document.getElementById('sentiment-raw')?.open, text: text('sentiment-raw') },
          signal: marketInterpretation(window).regime.watchAxes.find((item) => item.id === 'sentiment') };
      });
      evidence.views.push({ viewport, view, pageErrors });
      assert.equal(view.native, 'native');
      assert.match(view.cards.find((row) => row.id === 'composite').text, /12\/3, 요소 6\/6/);
      assert.match(view.synthesis, /공포 쪽 2\/6 · 과열 쪽 1\/6/);
      assert.match(view.cards.find((row) => row.id === 'fg').text, /전일 대비 \+4/);
      assert.match(view.cards.find((row) => row.id === 'term').text, /0\.91/);
      assert.match(view.cards.find((row) => row.id === 'aaii').text, /34\.7%/);
      assert.match(view.raw.text, /2026-12-02/);
      assert.match(view.method.text, /숫자는 모두 직전 미국장 종가 기준/);
      assert.equal(view.raw.open, true);
      assert.equal(view.method.open, true);
      assert.ok(view.charts.length === 2 && view.charts.every((chart) => chart.labels.some(Boolean)));
      assert.ok(view.cards.every((card) => card.scrollWidth <= card.width + 1));
      assert.ok(view.charts.every((chart) => chart.scrollWidth <= chart.width + 1));
      await page.evaluate(() => { location.hash = '#signal'; });
      await page.locator('#page-signal').waitFor({ state: 'visible', timeout: 15000 });
      await page.waitForFunction(() => document.getElementById('regime-board-watch')?.innerText.includes('공포 쪽 2/6'), null, { timeout: 20000 });
      const route = await page.evaluate(async () => {
        const { marketInterpretation } = await import('/src/data/selectors/interpretation.js');
        const axis = marketInterpretation(window).regime.watchAxes.find((item) => item.id === 'sentiment');
        const host = document.getElementById('page-signal');
        return { native: host.dataset.aioArchitectureRenderer, state: axis?.stateLabel, value: axis?.faceValue,
          watchText: document.getElementById('regime-board-watch').innerText,
          matching: [...host.querySelectorAll('th,dt,span,strong,summary')].filter((node) => node.children.length === 0 && node.textContent.trim() === '심리')
            .slice(0, 6).map((node) => ({ visible: node.getClientRects().length > 0, line: node.parentElement.textContent.trim().slice(0, 260) })) };
      });
      evidence.views.at(-1).route = route;
      assert.equal(route.native, 'native');
      assert.equal(route.state, view.state);
      assert.equal(route.value, '공포 쪽 2/6');
      assert.match(route.watchText, /심리[\s\S]+중립[\s\S]+공포 쪽 2\/6/);
      assert.deepEqual(pageErrors, []);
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
