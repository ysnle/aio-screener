import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const [expectedPath, output] = process.argv.slice(2);
assert.ok(expectedPath && output, 'usage: node <script> <replay result> <browser result>');
const expected = JSON.parse(readFileSync(expectedPath));
const base = 'https://ysnle.github.io/aio-screener';
const report = { files: {}, deployment: null, after: null, views: [] };
async function artifact(page, name) {
  const response = await page.request.get(`${base}/${name}?audit=${Date.now()}`, { headers: { 'cache-control': 'no-cache' } });
  assert.ok(response.ok(), name);
  return { sha256: createHash('sha256').update(await response.body()).digest('hex'), record: await response.json() };
}
const pressTab = async (page, view) => {
  const tab = page.locator(`#page-themes .page-views button[data-view="${view}"]`);
  await tab.press('Enter');
  await page.waitForFunction((value) => document.querySelector('#page-themes')?.dataset.view === value, view);
};
async function readTable(page, selector, key) {
  const table = page.locator(selector);
  await table.waitFor({ state: 'visible', timeout: 19000 });
  return table.evaluate((node, key) => {
    const name = '[data-label="4주 추정 상향·하향 종목"]';
    const rows = [...node.querySelectorAll('tr[data-theme-performance-row]')];
    const cells = [...node.querySelectorAll(name)];
    const row = rows.find((line) => line.dataset.themePerformanceRow === key);
    return { size: rows.length, row: row?.innerText, estimation: row?.querySelector(name)?.textContent,
      displayedEstimateCells: cells.filter((cell) => getComputedStyle(cell).display !== 'none').length,
      presentEstimateCells: cells.length, scrollWidth: document.documentElement.scrollWidth, viewport: document.documentElement.clientWidth };
  }, key);
}

const browser = await chromium.launch();
try {
  for (const viewport of [{ width: 1440, height: 950 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport, hasTouch: viewport.width < 500, locale: 'ko-KR', serviceWorkers: 'block',
      extraHTTPHeaders: { 'cache-control': 'no-cache' } });
    const view = { viewport, errors: [], failures: [] };
    report.views.push(view);
    try {
      const page = await context.newPage();
      page.on('pageerror', (error) => view.errors.push(error.message));
      await page.route('**/*', (route) => route.request().method() === 'GET' && route.request().url().startsWith(`${base}/`) ? route.continue() : route.abort());
      await context.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
      if (!report.deployment) {
        report.deployment = await artifact(page, 'deployment.json');
        for (const name of ['consensus-estimates.json', 'screener.json', 'scenario-state.json', 'earnings-calendar.json', 'sp500-weights.json']) {
          const { sha256 } = await artifact(page, `public-data/${name}`);
          report.files[name] = { sha256, replayMatches: sha256 === expected.files[name].sha256 };
        }
      }
      await page.goto(`${base}/index.html?audit=${Date.now()}#themes`, { waitUntil: 'domcontentloaded', timeout: 24000 });
      await page.waitForFunction(() => document.querySelector('#sector-perf-bars table')?.querySelector('[data-label="4주 추정 상향·하향 종목"]')?.textContent !== '—'
        && Boolean(document.querySelector('#sector-perf-bars table [data-label="4주 추정 상향·하향 종목"]')), null, { timeout: 23000 });
      view.sectors = await readTable(page, '#sector-perf-bars table', 'XLK');
      await pressTab(page, 'rank');
      const themeSelector = '#themes-setup-board .thp-evidence-table';
      await page.waitForFunction((selector) => Boolean(document.querySelector(`${selector} [data-theme-performance-row="semiconductor"] [data-label="4주 추정 상향·하향 종목"]`)?.textContent?.includes('상향')), themeSelector, { timeout: 23000 });
      view.themes = await readTable(page, themeSelector, 'semiconductor');
      view.themeTitle = await page.locator('#themes-setup-board h3').first().innerText();
      await pressTab(page, 'scenario');
      await page.locator('#theme-playbook .tp-table-fold[data-market="US"] > summary').press('Enter');
      const row = page.locator('#theme-playbook tr[data-theme="US:semiconductor"]').first();
      await row.waitFor({ state: 'visible', timeout: 19000 });
      view.scenario = await row.evaluate((node) => ({ row: node.innerText, criteria: node.querySelector('.tp-row-criteria')?.innerText,
        stage: node.closest('tbody')?.dataset.stage }));
      await page.evaluate(() => { location.hash = '#themes?theme=semiconductor'; });
      const fold = page.locator('#theme-detail-panel details').filter({ has: page.locator('#theme-detail-native-criteria-table') }).last();
      await fold.locator(':scope > summary').press('Enter');
      const method = page.locator('#theme-detail-native-criteria-table');
      await method.waitFor({ state: 'visible', timeout: 18000 });
      await page.waitForFunction(() => document.querySelector('#theme-detail-native-criteria-table')?.textContent?.includes('최근 4주 상향'), null, { timeout: 18000 });
      view.detail = await method.evaluate((node) => ({ criteria: node.innerText, revision: [...node.querySelectorAll('tr')].map((row) => row.innerText).find((row) => row.includes('이익 전망 방향')),
        focus: document.activeElement?.tagName, providerGeneratedAt: window._aioConsensusEstimates?.generatedAt }));
      await page.goto(`${base}/index.html?audit=${Date.now()}#themes?view=korea`, { waitUntil: 'domcontentloaded', timeout: 24000 });
      await page.locator('#kr-theme-stage-host .tp-table-fold[data-market="KR"] > summary').press('Enter');
      const kr = page.locator('#kr-theme-stage-host tr[data-theme="KR:semi"]').first();
      await kr.waitFor({ state: 'visible', timeout: 18000 });
      view.korea = await kr.evaluate((node) => ({ row: node.innerText, stage: node.closest('tbody')?.dataset.stage,
        criteria: node.querySelector('.tp-row-criteria')?.innerText, sourceDate: window._aioScenarioState?.basis?.themeAsOfByMarket?.KR }));
      report.after = await artifact(page, 'deployment.json');
    } catch (error) {
      view.failures.push(error.message);
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
  writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
}
assert.ok(report.views.every((view) => !view.errors.length && !view.failures.length), JSON.stringify(report.views.map(({ viewport, errors, failures }) => ({ viewport, errors, failures }))));
assert.equal(report.deployment?.sha256, report.after?.sha256, 'Deployment changed or the browser run did not finish');
console.log(JSON.stringify({ deployment: report.after?.record.sourceSha, widths: report.views.map((view) => view.viewport.width), output }));
