import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const [output] = process.argv.slice(2);
assert.ok(output, 'usage: node <script> <result file>');
const base = 'https://ysnle.github.io/aio-screener';
const evidence = { base, deployBefore: null, deployAfter: null, views: [] };

async function publicReply(page, name) {
  const response = await page.request.get(`${base}/${name}?audit=${Date.now()}`, { headers: { 'cache-control': 'no-cache' } });
  assert.ok(response.ok(), `${name}: HTTP ${response.status()}`);
  const body = await response.body();
  return { bytes: body.length, sha256: createHash('sha256').update(body).digest('hex'), payload: JSON.parse(body) };
}

async function deployment(page) {
  const { payload, sha256 } = await publicReply(page, 'deployment.json');
  const { appRevision, sourceSha, deploymentRunId } = payload;
  return { appRevision, sourceSha, deploymentRunId, sha256 };
}

async function summaryState(page) {
  return page.locator('#page-themes').evaluate((node) => {
    const text = (selector) => node.querySelector(selector)?.innerText?.trim() ?? null;
    const table = node.querySelector('#themes-rotation table');
    const relative = [...table.querySelectorAll('.rotation-heat__rel')];
    const rect = node.querySelector('#themes-verdict')?.getBoundingClientRect();
    return { heading: text('#rrg-rotation-read'), groupBars: [...node.querySelectorAll('.themes-day .stock-read-bars')].map((row) => row.innerText),
      groupHeading: text('#themes-verdict-title'), rotationHeading: text('#themes-rotation h2'), table: table?.innerText ?? text('#themes-rotation'),
      tableRole: table?.getAttribute('role') || (table ? 'table' : null),
      relativeCells: { present: relative.length, visible: relative.filter((cell) => cell.getClientRects().length > 0).length },
      pairTitles: [...node.querySelectorAll('#themes-rotation .rotation-heat__pairs li')].map((item) => item.title), contentWidth: document.documentElement.clientWidth,
      scrollWidth: document.documentElement.scrollWidth, heroTop: rect?.top, viewportHeight: window.innerHeight };
  });
}

const browser = await chromium.launch();
try {
  for (const viewport of [{ width: 1440, height: 950 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport, locale: 'ko-KR', serviceWorkers: 'block', hasTouch: viewport.width < 500,
      extraHTTPHeaders: { 'cache-control': 'no-cache' } });
    const view = { viewport, pageErrors: [], failures: [] };
    evidence.views.push(view);
    try {
      await context.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
      const page = await context.newPage();
      page.on('pageerror', (error) => view.pageErrors.push(error.message));
      await page.route('**/*', (route) => route.request().method() === 'GET' && route.request().url().startsWith(`${base}/`) ? route.continue() : route.abort());
      if (!evidence.deployBefore) {
        evidence.deployBefore = await deployment(page);
        evidence.artifacts = {};
        for (const name of ['market-day.json', 'data.json', 'rotation-detail.json']) {
          const { bytes, sha256, payload } = await publicReply(page, `public-data/${name}`);
          const model = payload.rotationHistory || payload;
          evidence.artifacts[name] = { bytes, sha256, session: model.latestCompletedSession || model.sessions?.us, generatedAt: model.generatedAt };
        }
      }
      await page.goto(`${base}/index.html?audit=${Date.now()}#themes`, { waitUntil: 'domcontentloaded', timeout: 26000 });
      await page.locator('#page-themes .themes-day').waitFor({ state: 'visible', timeout: 22000 });
      view.summary = await summaryState(page);
      assert.equal(view.summary.groupBars.length, 6);
      assert.ok(view.summary.scrollWidth <= view.summary.contentWidth + 1);
      const openRrg = page.locator('#themes-verdict-tabs button[data-view="rrg"]');
      await openRrg.press('Enter');
      await page.locator('#rrg-canvas').waitFor({ state: 'visible', timeout: 14000 });
      await page.waitForFunction(() => document.querySelector('#rrg-chart-status')?.textContent?.includes('선도'), null, { timeout: 12000 });
      const tail = page.locator('#rrg-trail-tabs button[data-trail="long"]');
      await tail.press('Enter');
      const quadrant = page.locator('#rrg-quadrant-fold summary');
      await quadrant.press('Enter');
      view.rrg = await page.locator('#page-themes').evaluate((node) => {
        const get = (selector) => node.querySelector(selector);
        const canvas = get('#rrg-canvas'), fold = get('#rrg-quadrant-fold');
        const status = get('#rrg-chart-status'), frame = canvas.parentElement;
        const point = window._serverDataMeta?.rotationHistory?.items?.XLK;
        return { scope: get('#rrg-view-tabs [aria-pressed="true"]')?.innerText, status: status.innerText, chartTitle: canvas.getAttribute('aria-label'),
          chartRenderer: canvas.dataset.aioRrgChartRenderer, chartWidth: canvas.getBoundingClientRect().width, frameWidth: frame.clientWidth,
          tailPressed: get('#rrg-trail-tabs [data-trail="long"]').getAttribute('aria-pressed'), tailHint: status.title,
          methodOpen: fold.open, quadrants: get('#rrg-quadrant-cards').innerText, focus: document.activeElement?.tagName,
          rotationSession: point?.sessionDate, xlkRatio: point?.rsRatio, xlkTrailEnd: point?.trail?.at(-1)?.rsRatio };
      });
      assert.equal(view.rrg.chartRenderer, 'native');
      assert.equal(view.rrg.tailPressed, 'true');
      assert.equal(view.rrg.methodOpen, true);
      assert.equal(view.rrg.focus, 'SUMMARY');
      assert.ok(view.rrg.chartWidth <= view.rrg.frameWidth + 1);
      const details = page.locator('#themes-rotation button[data-arg="software"]').first();
      await details.press('Enter');
      const detailLead = page.locator('.theme-detail-rotation').first();
      await detailLead.waitFor({ state: 'visible', timeout: 16000 });
      view.software = { hash: new URL(page.url()).hash, lead: await detailLead.innerText(),
        bars: await page.locator('.theme-detail-rotation-bars .stock-read-bars').allInnerTexts() };
      assert.match(view.software.lead, /사이버보안/);
      evidence.deployAfter = await deployment(page);
    } catch (error) {
      view.failures.push(error.message);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
  writeFileSync(output, JSON.stringify(evidence, null, 2) + '\n');
}
assert.deepEqual(evidence.deployBefore, evidence.deployAfter, 'Deployment changed or did not complete');
assert.ok(evidence.views.every((view) => !view.failures.length && !view.pageErrors.length), JSON.stringify(evidence.views.map((view) => [view.viewport.width, view.failures, view.pageErrors])));
console.log(JSON.stringify({ deployment: evidence.deployAfter, widths: evidence.views.map((view) => view.viewport.width), output }));
