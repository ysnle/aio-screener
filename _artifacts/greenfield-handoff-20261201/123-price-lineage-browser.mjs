import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const [root, overlay, numeric, output] = process.argv.slice(2);
const { startLocalServer, closeAll } = await import(pathToFileURL(resolve(root, 'scripts/lib/browser-gate.mjs')).href);
const reference = JSON.parse(readFileSync(numeric, 'utf8'));
const dataRevision = reference.latestRevision;
const evidence = { sourceRevision: reference.code, dataRevision, clock: '2026-12-03T13:20:00Z', rows: [], errors: [] };
let browser, server;
try {
  server = await startLocalServer(0, { label: 'greenfield-price-lineage', env: { AIO_BROWSER_CLOCK_AT: evidence.clock, AIO_BROWSER_DATA_ROOT: resolve(overlay) } });
  const origin = 'http://127.0.0.1:' + server.port;
  browser = await chromium.launch();
  const context = await browser.newContext({ locale: 'ko-KR', viewport: { width: 1440, height: 950 }, serviceWorkers: 'block' });
  await context.route((url) => url.origin !== origin, (route) => route.abort());
  await context.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
  const page = await context.newPage();
  page.on('pageerror', (error) => evidence.errors.push(error.message));
  await page.goto(origin + '/index.html#screener', { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page.locator('#screener-results-body [data-aio-screener-ticker]').first().waitFor({ timeout: 20000 });
  await page.locator('#scr-add-condition').click();
  await page.locator('#scr-passed-only').uncheck();
  await page.locator('#scr-add-condition').click();
  for (const symbol of ['SNDK', 'NVDA', 'WMT', 'XOM']) {
    await page.locator('#scr-text-search').fill(symbol);
    const row = page.locator(`#screener-results-body [data-aio-screener-ticker="${symbol}"]`);
    await row.waitFor({ timeout: 12000 });
    const measurement = await row.evaluate((node, symbol) => {
      const record = window.AIO_ARCH.getScreenerRows().find((item) => item.sym === symbol);
      const columns = Object.fromEntries([...node.querySelectorAll('[data-column-key]')].map((column) => [column.dataset.columnKey, {
        value: column.innerText || column.textContent, title: column.title || null, ariaLabel: column.getAttribute('aria-label'),
        visible: column.getClientRects().length > 0
      }]));
      return { symbol, rowText: node.innerText, columns,
        stored: Object.fromEntries(['factorSessionDate', 'priceBasis', 'adjustedCloseStatus', 'ret1d', 'ret5d', 'ret10d', 'ret1m', 'ret3m', 'providerMissingSessions'].map((key) => [key, record?.[key] ?? null])),
        detailsVisible: [...document.querySelectorAll('#page-screener details')].filter((box) => box.offsetWidth > 0).map((box) => box.querySelector('summary')?.innerText) };
    }, symbol);
    const expected = reference.snapshots.latestCore.observed[symbol];
    for (const key of ['ret1d', 'ret5d', 'ret10d', 'ret1m', 'ret3m', 'factorSessionDate']) {
      assert.equal(measurement.stored[key], expected[key], symbol + ' ' + key);
    }
    measurement.basisEvidence = {
      published: expected.priceBasis, browser: measurement.stored.priceBasis,
      publishedAdjustmentStatus: expected.adjustedCloseStatus, browserAdjustmentStatus: measurement.stored.adjustedCloseStatus,
      publishedMissingSessions: expected.providerMissingSessions, browserMissingSessions: measurement.stored.providerMissingSessions
    };
    assert.ok(measurement.columns.ret1m?.visible, symbol + ' missing 1m column');
    const rendered = Number(measurement.columns.ret1m.value.replace(/[^\d.+\-−]/g, '').replace('−', '-'));
    assert.ok(Math.abs(rendered - expected.ret1m) <= 0.051, symbol + ' 1m display value');
    evidence.rows.push(measurement);
  }
  await context.close();
} catch (error) {
  evidence.errors.push(error.stack);
  process.exitCode = 1;
} finally {
  writeFileSync(output, JSON.stringify(evidence, null, 2) + '\n');
  await closeAll({ browser, server });
}
