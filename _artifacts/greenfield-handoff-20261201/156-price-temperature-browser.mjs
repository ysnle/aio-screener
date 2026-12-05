import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const [root, overlay, output] = process.argv.slice(2);
const { startLocalServer, closeAll } = await import(pathToFileURL(resolve(root, 'scripts/lib/browser-gate.mjs')).href);
const evidence = { codeRevision: 'e4a17715db36dc9db2528dcdc3b3509af013ee09', dataRevision: '7046e93fc25e3ee2164dbfb7530d074773c27f2f',
  clock: '2026-12-04T01:27:00Z', views: [], delayed: null, errors: [] };
const widths = [{ width: 1440, height: 950 }, { width: 390, height: 844 }];
const ids = ['spx', 'nasdaq', 'kospi', 'kosdaq', 'nikkei'];
const expected = { spx: '7,405.98', nasdaq: '24,773.02', kospi: '5,518.27', kosdaq: '756.13', nikkei: '61,609.9' };
let server, browser;

async function boot(base, viewport) {
  const context = await browser.newContext({ viewport, locale: 'ko-KR', serviceWorkers: 'block', hasTouch: viewport.width < 500 });
  await context.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
  const page = await context.newPage(), pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.route('**/*', (route) => route.request().url().startsWith(base + '/') ? route.continue() : route.abort());
  return { context, page, pageErrors };
}

try {
  server = await startLocalServer(0, { label: 'greenfield-price-temperature', env: { AIO_BROWSER_CLOCK_AT: evidence.clock, AIO_BROWSER_DATA_ROOT: resolve(overlay) } });
  browser = await chromium.launch();
  const base = 'http://127.0.0.1:' + server.port;
  for (const viewport of widths) {
    const { context, page, pageErrors } = await boot(base, viewport);
    const view = { viewport, pageErrors, markets: [] };
    evidence.views.push(view);
    try {
      await page.goto(base + '/index.html#sentiment', { waitUntil: 'domcontentloaded' });
      const section = page.locator('#sentiment-temperature');
      await section.waitFor({ state: 'visible', timeout: 20000 });
      const tabs = section.locator('.temp-tile');
      assert.deepEqual(await tabs.evaluateAll((list) => list.map((node) => node.dataset.market)), ids);
      view.lead = await section.locator('.regime-read').innerText();
      assert.match(view.lead, /S&P 500.*나스닥 종합.*닛케이 225/);
      await section.locator('.temp-raw > summary').press('Enter');
      await page.waitForFunction(() => document.querySelector('.temp-raw')?.open);
      for (const [i, id] of ids.entries()) {
        const tile = section.locator('[data-market="' + id + '"]');
        await tile.focus();
        await tile.press(i % 2 ? 'Space' : 'Enter');
        const info = await section.evaluate((host) => {
          const pressed = host.querySelector('.temp-tile[aria-pressed="true"]');
          const raw = host.querySelector('.temp-raw');
          const bounds = ['.temp-tiles', '.temp-body', '.temp-plot'].map((selector) => {
            const node = host.querySelector(selector);
            return { selector, client: node.clientWidth, scroll: node.scrollWidth };
          });
          return { id: pressed.dataset.market, focus: document.activeElement?.dataset.market, tile: pressed.innerText,
            label: pressed.getAttribute('aria-label'), prices: host.querySelector('.temp-head-value').innerText,
            bars: [...host.querySelectorAll('.temp-bar-row')].map((node) => node.innerText.trim()),
            chart: [...host.querySelectorAll('.temp-plot [role="img"]')].map((node) => node.getAttribute('aria-label')),
            open: raw.open, rows: [...raw.querySelectorAll('tr')].map((row) => row.innerText.trim()), bounds };
        });
        view.markets.push(info);
        assert.equal(info.id, id);
        assert.equal(info.focus, id);
        assert.ok(info.prices.includes(expected[id]));
        assert.equal(info.open, true);
        assert.equal(info.bars.length, 5);
        assert.ok(info.bars.every((text) => /3년 순위/.test(text)));
        assert.ok(info.chart.some((name) => name?.includes('2년 종가와 과열·냉각 구간')));
        assert.ok(info.bounds.every(({ client, scroll }) => scroll <= client + 1));
        assert.equal(info.rows.filter((line) => line.includes('아무 날 뒤 석 달')).length, 5);
      }
      await page.locator('#sentiment-method > summary').press('Enter');
      const method = page.locator('#sentiment-method [data-method-metric="temperature"]');
      await method.waitFor({ state: 'visible' });
      view.method = await method.innerText();
      assert.match(view.method, /배당 제외/);
      assert.match(view.method, /63거래일/);
      view.stale = await page.evaluate(async () => {
        const { renderMarketTemperature } = await import('/src/ui/components/market-temperature.js');
        const payload = structuredClone(window._aioMarketTemperature);
        payload.retained = ['spx'];
        payload.markets.spx.asOf = '2026-12-01';
        const section = document.getElementById('sentiment-temperature');
        renderMarketTemperature({ documentRef: document, root: { _aioMarketTemperature: payload }, anchor: section.previousElementSibling });
        const tile = section.querySelector('[data-market=spx]');
        return { visible: tile.querySelector('.temp-tile-state').innerText, accessible: tile.getAttribute('aria-label'),
          selected: section.querySelector('.temp-head').innerText, lead: section.querySelector('.regime-read').innerText };
      });
      assert.equal(view.stale.visible, '갱신 지연');
      assert.match(view.stale.accessible, /강한 냉각/);
      assert.ok(!view.stale.accessible.includes('갱신 지연'));
      assert.ok(!view.stale.lead.includes('S&P 500'));
      assert.deepEqual(pageErrors, []);
    } catch (error) {
      evidence.errors.push({ viewport, error: error.stack });
    } finally {
      await context.close();
    }
  }
  const { context, page, pageErrors } = await boot(base, widths[1]);
  let release;
  try {
    const hold = new Promise((done) => { release = done; });
    let requests = 0;
    await page.route('**/market-temperature.json*', async (route) => { requests += 1; await hold; await route.continue(); });
    await page.goto(base + '/index.html#sentiment', { waitUntil: 'domcontentloaded' });
    const summary = page.locator('#sentiment-method > summary');
    await summary.press('Enter', { timeout: 15000 });
    const method = page.locator('#sentiment-method [data-method-metric="temperature"]');
    const before = await method.count();
    release();
    await page.locator('#sentiment-temperature .temp-tile').last().waitFor({ state: 'visible', timeout: 20000 });
    const after = await method.count();
    await summary.press('Enter');
    await summary.press('Enter');
    const reopened = await method.count();
    evidence.delayed = { before, after, reopened, requests, pageErrors };
    assert.ok(requests > 0);
    assert.equal(before, 0);
    assert.equal(after, 0);
    assert.equal(reopened, 0);
    assert.deepEqual(pageErrors, []);
  } finally {
    release?.();
    await context.close();
  }
} catch (error) {
  evidence.errors.push({ error: error.stack });
} finally {
  writeFileSync(output, JSON.stringify(evidence, null, 2) + '\n');
  await closeAll({ browser, server });
}
if (evidence.errors.length) process.exitCode = 1;
