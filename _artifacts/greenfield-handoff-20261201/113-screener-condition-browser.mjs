import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const [root, overlay, output] = process.argv.slice(2);
const { startLocalServer, closeAll } = await import(pathToFileURL(resolve(root, 'scripts/lib/browser-gate.mjs')).href);
const evidence = { sourceRevision: 'e4a17715db36dc9db2528dcdc3b3509af013ee09', overlayRevision: '01f1b3dfced727fe7928f37cfafc887505246b5d', clock: '2026-12-03T01:10:00Z', observations: {}, errors: [] };
const observations = evidence.observations;
let browser, server;
try {
  server = await startLocalServer(0, { label: 'greenfield-condition', env: { AIO_BROWSER_CLOCK_AT: evidence.clock, AIO_BROWSER_DATA_ROOT: resolve(overlay) } });
  const origin = 'http://127.0.0.1:' + server.port;
  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 950 }, locale: 'ko-KR', serviceWorkers: 'block' });
  await context.route((url) => url.origin !== origin, (route) => route.abort());
  await context.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
  const page = await context.newPage();
  page.on('pageerror', (error) => evidence.errors.push(error.message));
  const readPage = () => {
    const status = document.getElementById('scr-workbench-status');
    const filter = document.getElementById('scr-funnel-filtered');
    return { status: status.innerText, runId: status.dataset.runId || null, resultHash: status.dataset.resultHash || null,
      definitionHash: status.dataset.definitionHash || null, persistence: status.dataset.persistence || null,
      passes: +document.getElementById('scr-funnel-passed').textContent, filtered: Number(filter.textContent.trim().replace(/,/g, '')),
      tableRows: document.querySelectorAll('#screener-results-table [data-aio-screener-ticker]').length,
      chips: document.getElementById('scr-active-filter-chips').innerText, nameQuery: document.getElementById('scr-text-search').value,
      condition: JSON.parse(document.getElementById('scr-custom-conditions').value || '[]') };
  };
  const readRecord = async () => {
    const id = document.getElementById('scr-workbench-status').dataset.runId;
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('aio-screener-runs');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    try {
      const record = await new Promise((resolve, reject) => {
        const request = db.transaction('runs', 'readonly').objectStore('runs').get(id);
        request.onsuccess = () => resolve(request.result?.record);
        request.onerror = () => reject(request.error);
      });
      return { ast: record.definition.filtersAST, snapshotId: record.snapshotId, definitionHash: record.definition.definitionHash,
        resultHash: record.run.resultHash, inputId: record.run.calculationInputId, passed: record.run.passed, universe: record.run.rowCount, contentHash: record.contentHash };
    } finally {
      db.close();
    }
  };
  const read = () => page.evaluate(readPage);
  const archive = () => page.evaluate(readRecord);
  const ready = () => page.waitForFunction(() => document.getElementById('scr-run-history')?.dataset.archiveLoaded === 'true', null, { timeout: 20000 });
  const operator = async () => {
    // The pinned application's own browser gate activates this documented developer state the same way.
    await page.evaluate(() => document.body.classList.add('aio-dev-mode'));
    const drawer = page.locator('#scr-developer-drawer');
    await drawer.waitFor({ state: 'visible' });
    if (!(await drawer.evaluate((node) => node.open))) await drawer.locator('summary').click();
  };
  const custom = async (sentence, id) => {
    if (!(await page.locator('#scr-condition-panel').isVisible())) await page.locator('#scr-add-condition').click();
    const input = page.getByPlaceholder('예: 5/10/20 정배열이면서 신고가, VCP 수렴, PER 20 이하 ROE 15% 이상');
    await input.fill(sentence);
    await page.getByRole('button', { name: '문장으로 적용', exact: true }).click();
    await page.waitForFunction((id) => JSON.parse(document.getElementById('scr-custom-conditions').value || '[]').some((item) => item.id === id), id);
  };
  const run = async () => {
    await page.evaluate(() => {
      const status = document.getElementById('scr-workbench-status');
      window.__auditRunRendered = false;
      const observer = new MutationObserver(() => {
        if (status.dataset.persistence !== 'persisted') return;
        observer.disconnect();
        window.__auditRunRendered = true;
      });
      observer.observe(status, { childList: true });
    });
    await page.locator('[data-aio-screener-action="screen-run-visual"]').click();
    await page.waitForFunction(() => window.__auditRunRendered === true, null, { timeout: 20000 });
    return { dom: await read(), record: await archive() };
  };
  await page.goto(origin + '/index.html#screener', { waitUntil: 'domcontentloaded', timeout: 20000 });
  await page.locator('#screener-results-table [data-aio-screener-ticker]').first().waitFor({ timeout: 20000 });
  await ready();
  observations.operatorHiddenOnReaderEntry = !(await page.locator('#scr-developer-drawer').isVisible());
  assert.equal(observations.operatorHiddenOnReaderEntry, true);
  await operator();
  observations.baseline = await run();
  assert.ok(observations.baseline.record.passed > 0);
  observations.presetDataset = await page.evaluate(async (runId) => {
    const { createDefaultScreenDefinitions, runScreen } = await import('/src/domain/screener/screen-engine.js');
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('aio-screener-runs');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    let rows;
    try {
      rows = await new Promise((resolve, reject) => {
        const request = db.transaction('runs', 'readonly').objectStore('runs').get(runId);
        request.onsuccess = () => resolve(request.result.record.rows);
        request.onerror = () => reject(request.error);
      });
    } finally {
      db.close();
    }
    const available = (row, field, key) => {
      const item = row.fieldReadiness?.fields?.[field];
      const value = row[key] ?? item?.value;
      return value != null && value !== '' && (!item || ['CURRENT', 'DELAYED', 'INFERRED'].includes(item.status)) ? value : null;
    };
    const min = (row, field, key, floor) => {
      const value = available(row, field, key);
      return typeof value === 'number' ? value >= floor : null;
    };
    const max = (row, field, key, ceiling) => {
      const value = available(row, field, key);
      return typeof value === 'number' ? value <= ceiling : null;
    };
    const manual = {
      'preset-balanced': (row) => [min(row, 'rank', 'rank', 60)],
      'preset-momentum': (row) => [min(row, 'price.ret3m', 'ret3m', 0), min(row, 'rank', 'rank', 60)],
      'preset-trend': (row) => [min(row, 'price.pctSma50', 'pctSma50', 0), min(row, 'price.pctSma200', 'pctSma200', 0)],
      'preset-lowvol': (row) => [max(row, 'price.volatility', 'vol', 25), typeof row.rank === 'number' && row.rank >= 0],
      'preset-quality': (row) => [min(row, 'quality.roe', 'roe', 15), min(row, 'quality.margin', 'margin', 10)],
      'preset-pivot-quiet': (row) => {
        const stage = available(row, 'technical.vcpStage', 'vcpStage');
        return [stage === null ? null : stage === 'near_pivot'];
      },
      'preset-breakout-volume': (row) => [max(row, 'technical.breakoutAgo', 'breakoutAgo', 5)]
    };
    const required = {
      'preset-balanced': ['price.ret3m', 'price.pctSma200', 'price.rsi14'],
      'preset-momentum': ['price.ret1m', 'price.ret3m', 'technical.kalmanVelocity'],
      'preset-trend': ['price.pctSma50', 'price.pctSma200'],
      'preset-lowvol': ['price.volatility', 'price.rsi14'],
      'preset-quality': ['quality.roe', 'quality.margin'],
      'preset-pivot-quiet': ['technical.vcpScore', 'price.rvol20', 'technical.ema8', 'technical.ema21'],
      'preset-breakout-volume': ['technical.breakoutAgo']
    };
    const reports = createDefaultScreenDefinitions().map((definition) => {
      const id = definition.screenId;
      const result = runScreen({ definition, rows });
      const bySymbol = new Map(result.rows.map((row) => [row.sym, row.screenFilterState]));
      const counts = {};
      const mismatches = [];
      for (const row of rows) {
        const terms = manual[id](row);
        const complete = required[id].every((field) => {
          const item = row.fieldReadiness?.fields?.[field];
          return item?.value != null && item.value !== '' && ['CURRENT', 'DELAYED', 'INFERRED'].includes(item.status);
        });
        const expected = terms.includes(false) ? 'rejected' : terms.includes(null) || !complete ? 'unknown' : 'passed';
        const market = row.market || 'unclassified';
        const count = counts[market] ||= { passed: 0, rejected: 0, unknown: 0 };
        const actual = bySymbol.get(row.sym);
        count[actual] += 1;
        if (actual !== expected) mismatches.push({ symbol: row.sym, market, expected, actual });
      }
      return { id, counts, mismatches, ranked: result.rankedCount };
    });
    return { rows: rows.length, reports };
  }, observations.baseline.dom.runId);
  assert.ok(observations.presetDataset.rows > 1000);
  assert.equal(observations.presetDataset.reports.length, 7);
  assert.ok(observations.presetDataset.reports.every((item) => item.mismatches.length === 0));
  assert.equal(observations.presetDataset.reports[0].counts.US.passed, observations.baseline.record.passed);
  await custom('RSI 1 이하', 'rsi-max');
  observations.customBeforeRun = await read();
  observations.customAfterRun = await run();
  assert.deepEqual(observations.customAfterRun.dom.condition, [{ id: 'rsi-max', value: 1 }]);
  assert.equal(observations.customAfterRun.dom.filtered, 0);
  assert.equal(observations.customAfterRun.record.passed, observations.baseline.record.passed);
  assert.equal(observations.customAfterRun.record.definitionHash, observations.baseline.record.definitionHash);
  assert.equal(observations.customAfterRun.record.inputId, observations.baseline.record.inputId);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await ready();
  await operator();
  await page.locator('#scr-run-history').getByRole('button', { name: '저장 입력으로 재현' }).first().click();
  await page.waitForFunction(() => document.getElementById('scr-workbench-status').innerText.includes('보관 실행 재현'));
  observations.replay = await read();
  assert.equal(observations.replay.resultHash, observations.customAfterRun.record.resultHash);
  assert.deepEqual(observations.replay.condition, []);
  await custom('거래량 2배 초과', 'rvol');
  observations.unconsumedComparator = await read();
  assert.equal(observations.unconsumedComparator.nameQuery, '초과');
  assert.deepEqual(observations.unconsumedComparator.condition.find((item) => item.id === 'rvol'), { id: 'rvol', value: 2 });

  const control = await browser.newContext({ viewport: { width: 1440, height: 950 }, locale: 'ko-KR', serviceWorkers: 'block' });
  await control.route((url) => url.origin !== origin, (route) => route.abort());
  await control.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
  const controlPage = await control.newPage();
  await controlPage.goto(origin + '/index.html#screener', { waitUntil: 'domcontentloaded' });
  await controlPage.locator('#screener-results-table [data-aio-screener-ticker]').first().waitFor({ timeout: 20000 });
  await controlPage.locator('#scr-add-condition').click();
  await controlPage.locator('#scr-rsi-max').fill('1');
  await controlPage.locator('#scr-rsi-max').press('Tab');
  await controlPage.evaluate(() => document.body.classList.add('aio-dev-mode'));
  await controlPage.locator('#scr-developer-drawer summary').click();
  await controlPage.locator('[data-aio-screener-action="screen-run-visual"]').click();
  await controlPage.waitForFunction(() => document.getElementById('scr-workbench-status').dataset.persistence === 'persisted', null, { timeout: 20000 });
  observations.builtInRsiControl = { dom: await controlPage.evaluate(readPage), record: await controlPage.evaluate(readRecord) };
  const astHasRsi = (node) => node?.field === 'price.rsi14' || (node?.children || []).some(astHasRsi) || (node?.child != null && astHasRsi(node.child));
  assert.equal(astHasRsi(observations.builtInRsiControl.record.ast), true);
  assert.equal(observations.builtInRsiControl.record.passed, 0);
  assert.notEqual(observations.builtInRsiControl.record.inputId, observations.customAfterRun.record.inputId);
  await control.close();
  await context.close();
} catch (error) {
  evidence.errors.push(error.stack);
  process.exitCode = 1;
} finally {
  writeFileSync(output, JSON.stringify(evidence, null, 2) + '\n');
  await closeAll({ browser, server });
}

