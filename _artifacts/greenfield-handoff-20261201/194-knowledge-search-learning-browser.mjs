import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const [replay, output] = process.argv.slice(2);
assert.ok(replay && output, 'usage: node <script> <file from direct replay> <output>');
const frozen = JSON.parse(readFileSync(replay));
const origin = 'https://ysnle.github.io/aio-screener';
const viewUrl = (params = '') => `${origin}/index.html?audit=${Date.now()}#principles${params}`;
const report = { before: null, after: null, files: {}, views: [], recovery: null };
const buildOnlyFiles = new Set(['learning-graph.json']);
const searchKey = '#page-principles input[aria-label="리서치 라이브러리 통합 검색"]';
const resultsKey = '#page-principles .rl-results';
async function publicFile(page, path, expectedStatus = 200) {
  const response = await page.request.get(`${origin}/${path}?audit=${Date.now()}`, { headers: { 'cache-control': 'no-cache' } });
  assert.equal(response.status(), expectedStatus, path);
  if (expectedStatus === 404) return { status: response.status() };
  return { digest: createHash('sha256').update(await response.body()).digest('hex'), response };
}
async function deploy(page) {
  const { digest, response } = await publicFile(page, 'deployment.json');
  const { sourceSha, appRevision, deploymentRunId, deployedAt } = await response.json();
  return { digest, sourceSha, appRevision, deploymentRunId, deployedAt };
}
async function search(page, query) {
  const input = page.locator(searchKey);
  await input.fill('');
  await page.locator(resultsKey).waitFor({ state: 'hidden', timeout: 12000 });
  await input.fill(query);
  await page.locator(resultsKey).waitFor({ state: 'visible', timeout: 15000 });
  return page.locator(resultsKey).evaluate((list, query) => ({ query, summary: list.querySelector('[role="presentation"]')?.innerText,
    rows: [...list.querySelectorAll('[role="option"]')].map((row) => ({ id: row.dataset.researchResult, label: row.querySelector('.rl-result-title')?.innerText })),
    role: list.getAttribute('role'), expanded: document.activeElement?.getAttribute('aria-expanded') }), query);
}
async function prepare(context, hooks = {}) {
  await context.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
  const page = await context.newPage();
  await page.route('**/*', (route) => {
    const request = route.request();
    if (request.method() !== 'GET' || !request.url().startsWith(`${origin}/`)) return route.abort();
    if (hooks.route) return hooks.route(route);
    return route.continue();
  });
  return page;
}
async function open(page, params = '') {
  await page.goto(viewUrl(params), { waitUntil: 'domcontentloaded', timeout: 23000 });
  await page.locator(searchKey).waitFor({ state: 'visible', timeout: 21000 });
}

const browser = await chromium.launch();
try {
  for (const viewport of [{ width: 1440, height: 950 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport, hasTouch: viewport.width < 500, locale: 'ko-KR', serviceWorkers: 'block', extraHTTPHeaders: { 'cache-control': 'no-cache' } });
    const view = { viewport, errors: [], failure: null, step: 'load' };
    report.views.push(view);
    try {
      const page = await prepare(context);
      page.on('pageerror', (error) => view.errors.push(error.message));
      if (!report.before) {
        report.before = await deploy(page);
        for (const file of Object.keys(frozen.files)) {
          const buildOnly = buildOnlyFiles.has(file);
          const { digest, status } = await publicFile(page, `public-data/knowledge/${file}`, buildOnly ? 404 : 200);
          report.files[file] = buildOnly ? { status, distribution: 'build-only' } : { digest, matches: digest === frozen.files[file].sha256 };
        }
      }
      await open(page);
      view.step = 'keywords';
      view.queries = [];
      for (const query of ['HBM이 뭐야', 'ROIC/WACC', 'PER', 'HBM']) view.queries.push(await search(page, query));
      const hbm = view.queries.at(-1);
      assert.ok(hbm.rows.length > 0);
      const input = page.locator(searchKey);
      const sourceHash = new URL(page.url()).hash;
      await input.press('ArrowDown');
      view.keyboard = await input.evaluate((node) => ({ active: node.getAttribute('aria-activedescendant'), expanded: node.getAttribute('aria-expanded'), focused: document.activeElement === node }));
      await input.press('Enter');
      await page.locator(resultsKey).waitFor({ state: 'hidden', timeout: 12000 });
      view.keyboard.destination = new URL(page.url()).hash;
      assert.notEqual(view.keyboard.destination, sourceHash);
      view.step = 'lesson-reading-history';
      await open(page, '?lesson=A1');
      await page.locator('#page-principles article[data-principles-lesson-id="A1"]').waitFor({ state: 'visible', timeout: 22000 });
      view.lesson = await page.locator('#page-principles').evaluate((node) => ({ url: location.hash, lesson: node.querySelector('article[data-principles-lesson-id]')?.dataset.principlesLessonId,
        controls: node.querySelectorAll('.knowledge-learning-controls').length, summary: node.querySelector('.rl-shelf > summary')?.innerText,
        opened: JSON.parse(localStorage.getItem('aio:research_read') || '[]'), bounds: [document.documentElement.clientWidth, document.documentElement.scrollWidth] }));
      assert.equal(view.lesson.lesson, 'A1');
      assert.ok(view.lesson.opened.includes('principles-lesson:A1'));
      assert.ok(view.lesson.bounds[1] <= view.lesson.bounds[0] + 1);
      view.step = 'done';
      report.after = await deploy(page);
    } catch (error) { view.failure = error.message; }
    finally { await context.close(); }
  }

  const faultContext = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  let calls = 0;
  try {
    const page = await prepare(faultContext, { route: (route) => {
      if (/\/knowledge\/search-index\.json(?:\?|$)/.test(route.request().url()) && ++calls === 1) return route.fulfill({ status: 503, contentType: 'application/json', body: '{}' });
      return route.continue();
    } });
    await open(page);
    const first = await search(page, 'HBM');
    const samePage = await search(page, '포토닉스');
    const callsBeforeReload = calls;
    await page.reload({ waitUntil: 'domcontentloaded', timeout: 23000 });
    const afterReload = await search(page, 'HBM');
    report.recovery = { first, samePage, afterReload, callsBeforeReload, callsAfterReload: calls };
    assert.equal(callsBeforeReload, 1);
    assert.equal(calls, 2);
    assert.ok(afterReload.rows.length > first.rows.length);
  } catch (error) { report.recovery = { ...report.recovery, failure: error.message, calls }; }
  finally { await faultContext.close(); }
} finally {
  await browser.close();
  writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
}
assert.ok(report.views.every((view) => !view.failure && !view.errors.length), JSON.stringify(report.views.map(({ viewport, step, failure, errors }) => ({ viewport, step, failure, errors }))));
assert.ok(report.recovery && !report.recovery.failure, JSON.stringify(report.recovery));
assert.deepEqual(report.before, report.after);
assert.ok(Object.values(report.files).every((file) => file.distribution === 'build-only' || file.matches));
console.log(JSON.stringify({ revision: report.after.sourceSha, views: report.views.length, reloadRequests: report.recovery.callsAfterReload, output }));
