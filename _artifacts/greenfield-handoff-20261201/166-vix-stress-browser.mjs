import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { startLocalServer, closeAll } from '../../scripts/lib/browser-gate.mjs';

const [sources, output] = process.argv.slice(2);
const live = 'https://ysnle.github.io/aio-screener';
const evidence = { live: { views: [], deploymentBefore: null, deploymentAfter: null }, local: null, errors: [] };
const sizes = [{ width: 1440, height: 950 }, { width: 390, height: 844 }];
let browser, server;
const readBytes = (file) => readFileSync(resolve(sources, file));
const hash = (body) => createHash('sha256').update(body).digest('hex');
async function observedDeployment(page) {
  const reply = await page.request.get(live + '/deployment.json?value=' + Date.now(), { headers: { 'cache-control': 'no-cache' } });
  assert.ok(reply.ok());
  const row = await reply.json();
  return { appRevision: row.appRevision, sourceSha: row.sourceSha, run: row.deploymentRunId, digest: hash(await reply.body()) };
}

async function boot(base, viewport) {
  const context = await browser.newContext({ viewport, locale: 'ko-KR', serviceWorkers: 'block', hasTouch: viewport.width < 500,
    extraHTTPHeaders: { 'cache-control': 'no-cache' } });
  await context.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
  const page = await context.newPage(), errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route('**/*', (route) => route.request().method() === 'GET' && route.request().url().startsWith(base + '/') ? route.continue() : route.abort());
  return { context, page, errors };
}

async function readSignal(page, root) {
  await page.goto(root + '/index.html?audit=' + Date.now() + '#signal', { waitUntil: 'domcontentloaded', timeout: 24000 });
  const host = page.locator('#regime-base');
  await host.waitFor({ state: 'visible', timeout: 22000 });
  await page.waitForFunction(() => document.querySelector('#regime-base .market-lean__risk')?.dataset.state === 'enough', null, { timeout: 22000 });
  const fold = page.locator('#regime-stress-outcomes > summary');
  await fold.waitFor({ state: 'visible', timeout: 22000 });
  await fold.press('Enter');
  await page.waitForFunction(() => document.getElementById('regime-stress-outcomes')?.open);
  const method = page.locator('#regime-stress-outcomes details > summary');
  await method.press('Enter');
  await page.waitForFunction(() => document.querySelector('#regime-stress-outcomes details')?.open);
  return host.evaluate((node) => {
    const fold = node.querySelector('#regime-stress-outcomes');
    const read = (selector) => node.querySelector(selector)?.textContent.trim() || null;
    const boxes = ['.mk-base__bars', '.stress-bars'].map((name) => ({ name, client: node.querySelector(name)?.clientWidth, scroll: node.querySelector(name)?.scrollWidth }));
    return { lede: read('.market-lean__lede'), risk: read('.market-lean__risk'), riskState: node.querySelector('.market-lean__risk')?.dataset.state,
      bars: [...node.querySelectorAll('.mk-base__group')].map((group) => group.innerText),
      currentBand: read('.stress-bar-row.is-current .stress-bar-label'), meanText: read('.stress-bar-row.is-current .stress-bar-value'),
      tableLead: read('#regime-stress-outcomes .regime-read'), fold: fold.open, methodFold: fold.querySelector('details').open,
      bandLabels: [...fold.querySelectorAll('.stress-bar-label')].map((row) => row.innerText), methodFocus: document.activeElement?.tagName, boxes,
      historyBandData: window._aioStressOutcomes?.to,
      native: document.getElementById('page-signal')?.dataset.aioArchitectureRenderer };
  });
}

try {
  browser = await chromium.launch();
  for (const viewport of sizes) {
    const { context, page, errors } = await boot(live, viewport);
    const view = { viewport, errors };
    evidence.live.views.push(view);
    try {
      if (!evidence.live.deploymentBefore) evidence.live.deploymentBefore = await observedDeployment(page);
      const response = await page.request.get(live + '/public-data/stress-outcomes.json?audit=' + Date.now(), { headers: { 'cache-control': 'no-cache' } });
      view.stressDigest = hash(await response.body());
      assert.equal(view.stressDigest, hash(readBytes('pages-public-data-stress-outcomes.json')));
      view.signal = await readSignal(page, live);
      assert.equal(view.signal.native, 'native');
      assert.match(view.signal.lede, /평소와 구별되지 않았습니다/);
      assert.match(view.signal.risk, /236개 중 38개, 평소 16%/);
      assert.equal(view.signal.currentBand, '15~20, 지금');
      assert.equal(view.signal.bandLabels.length, 6);
      assert.equal(view.signal.methodFocus, 'SUMMARY');
      assert.ok(view.signal.boxes.every((box) => box.client > 0 && box.scroll <= box.client + 1));
      assert.match(view.signal.tableLead, /12\/3 종가 VIX 18\.46/);
      assert.match(view.signal.meanText, /오른 비율 63%/);
      await page.evaluate(() => { location.hash = '#sentiment'; });
      await page.waitForFunction(() => document.getElementById('page-sentiment')?.dataset.aioSentimentBoardRenderer === 'native', null, { timeout: 18000 });
      const term = page.locator('#sentiment-card-grid [data-metric=term]');
      await term.waitFor({ state: 'visible', timeout: 15000 });
      view.sentiment = { term: await term.innerText(), duplicatePastVix: (await page.locator('#page-sentiment').innerText()).includes('VIX 15~20이던 날 뒤') };
      assert.match(view.sentiment.term, /0\.91/);
      assert.equal(view.sentiment.duplicatePastVix, false);
      evidence.live.deploymentAfter = await observedDeployment(page);
      assert.equal(evidence.live.deploymentAfter.digest, evidence.live.deploymentBefore.digest);
      assert.deepEqual(errors, []);
    } catch (error) {
      evidence.errors.push({ phase: 'live', viewport, error: error.stack });
    } finally {
      await context.close();
    }
  }

  server = await startLocalServer(0, { label: 'greenfield-vix-local-case', env: { AIO_BROWSER_CLOCK_AT: '2026-12-04T12:10:00Z' } });
  const base = 'http://127.0.0.1:' + server.port;
  const { context, page, errors } = await boot(base, sizes[1]);
  try {
    const raw = JSON.parse(readBytes('pages-public-data-history.json'));
    for (const row of raw.rows) if (row.date >= '2026-11-30') row.vix = null;
    let served = 0;
    await page.route('**/history.json*', (route) => { served += 1; return route.fulfill({ status: 200, json: raw }); });
    const signal = await readSignal(page, base);
    const state = await page.locator('#regime-board [data-axis=volatility]').getAttribute('data-state');
    evidence.local = { served, signal, volatilityAxisState: state, errors };
    assert.ok(served > 0);
    assert.match(signal.tableLead, /11\/27 종가 VIX 23\.81/);
    assert.match(signal.risk, /189개 중 45개/);
    assert.equal(signal.currentBand, '20~25, 지금');
    assert.deepEqual(errors, []);
  } catch (error) {
    evidence.errors.push({ phase: 'local', error: error.stack });
  } finally {
    await context.close();
  }
} catch (error) {
  evidence.errors.push({ error: error.stack });
} finally {
  writeFileSync(output, JSON.stringify(evidence, null, 2) + '\n');
  await closeAll({ browser, server });
}
if (evidence.errors.length) process.exitCode = 1;
