import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const [output] = process.argv.slice(2);
assert.ok(output, 'usage: node <script> <output>');
const origin = 'https://ysnle.github.io/aio-screener';
const app = (hash) => `${origin}/?audit=${Date.now()}#${hash}`;
const dialog = '#aio-command-search';
const options = '#aio-command-results [role="option"]';
const guide = '#page-guide';
const report = { views: [] };
const browser = await chromium.launch();

async function openSearch(page, query, opener) {
  if (opener) await page.locator(opener).click();
  else await page.keyboard.press('Control+k');
  const input = page.locator('#aio-command-input');
  await input.waitFor({ state: 'visible', timeout: 18000 });
  await page.locator(`${dialog} [data-cmd-scope="guide"]`).click();
  await input.fill(query);
  await page.waitForFunction(() => [...document.querySelectorAll('#aio-command-results [role="option"]')].some((entry) => entry.offsetParent) ||
    (document.querySelector('#aio-command-results')?.textContent || '').includes('검색 결과가 없습니다.'), undefined, { timeout: 15000 });
  return { query, rows: await page.locator(options).allInnerTexts(), text: await page.locator('#aio-command-results').innerText() };
}

async function pageState(page) {
  return page.evaluate(() => {
    const active = document.activeElement;
    const page = document.querySelector('#page-guide');
    return { hash: location.hash, mounted: page?.dataset.aioArchitectureRoute === 'guide', active: { id: active?.id, tag: active?.tagName,
      text: active?.textContent?.trim()?.slice(0, 145), tabindex: active?.getAttribute('tabindex') }, width: [document.documentElement.clientWidth, document.documentElement.scrollWidth] };
  });
}

try {
  for (const viewport of [{ width: 1440, height: 950 }, { width: 390, height: 844 }]) {
    const view = { viewport, errors: [], stage: 'init' };
    report.views.push(view);
    const context = await browser.newContext({ viewport, hasTouch: viewport.width < 500, locale: 'ko-KR', serviceWorkers: 'block', extraHTTPHeaders: { 'cache-control': 'no-cache' } });
    try {
      await context.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
      const page = await context.newPage();
      page.on('pageerror', (error) => view.errors.push(error.message));
      await page.route('**/*', (route) => route.request().method() === 'GET' && route.request().url().startsWith(`${origin}/`) ? route.continue() : route.abort());
      const deployment = await page.request.get(`${origin}/deployment.json?audit=${Date.now()}`);
      const { sourceSha, appRevision, deploymentRunId, deployedAt } = await deployment.json();
      view.deployment = { sourceSha, appRevision, deploymentRunId, deployedAt };
      await page.goto(app('home'), { waitUntil: 'domcontentloaded', timeout: 27000 });
      await page.waitForFunction(() => typeof window._aioOpenCommandSearch === 'function', undefined, { timeout: 18000 });
      view.stage = 'cold-query';
      view.cold = await openSearch(page, '5일 축소');
      await page.keyboard.press('Escape');
      await page.locator(dialog).waitFor({ state: 'hidden', timeout: 10000 });
      view.stage = 'static-query';
      view.static = await openSearch(page, '기준은 관행값');
      assert.ok(view.static.rows.length);
      if (viewport.width < 500) await page.locator(options).first().tap();
      else await page.locator('#aio-command-input').press('Enter');
      await page.locator(`${guide}[data-aio-architecture-route="guide"]`).waitFor({ state: 'visible', timeout: 18000 });
      await page.waitForFunction(() => document.activeElement?.id?.startsWith('guide-match-'), undefined, { timeout: 3500 }).catch(() => {});
      view.staticDestination = await pageState(page);
      view.stage = 'rendered-rule-table';
      view.ruleRows = await page.locator('#guide-rules-table tr').evaluateAll((rows) => rows.map((row) => [...row.cells].map((cell) => cell.textContent.trim())));
      view.outlines = await page.locator(`${guide} .aio-section-label, ${guide} h2, ${guide} h3`).evaluateAll((nodes) => nodes.filter((n) => n.textContent.trim()).map((n) => n.textContent.trim()));
      view.capabilityStatus = await page.locator(`${guide} #guide-capability-status`).getAttribute('data-aio-capability-status');
      view.capabilityClaimCount = await page.locator(`${guide} [data-aio-capability-claim]`).count();
      view.tableLayout = await page.locator(`${guide} table.guide-rules`).evaluate((table) => ({ width: table.clientWidth, scrollWidth: table.scrollWidth, parentWidth: table.parentElement.clientWidth }));
      view.stage = 'mounted-query';
      view.warm = await openSearch(page, '5일 축소', '#guide-search-open');
      assert.ok(view.warm.rows.length);
      if (viewport.width < 500) await page.locator(options).first().tap();
      else await page.locator('#aio-command-input').press('Enter');
      await page.waitForFunction(() => document.activeElement?.textContent?.includes('5일 축소'), undefined, { timeout: 9000 });
      view.warmDestination = await pageState(page);
      view.stage = 'back';
      await page.goBack({ waitUntil: 'domcontentloaded', timeout: 14000 });
      await page.waitForFunction(() => !document.querySelector('#page-guide')?.classList.contains('active'), undefined, { timeout: 4500 }).catch(() => {});
      view.back = await pageState(page);
      view.afterBack = await openSearch(page, '5일 축소');
      await page.keyboard.press('Escape');
      view.stage = 'done';
    } catch (error) { view.failure = error.message; }
    finally { await context.close(); }
  }
} finally {
  await browser.close();
  writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
}

assert.ok(report.views.every((view) => view.stage === 'done' && view.errors.length === 0), JSON.stringify(report.views.map(({ viewport, stage, errors, failure }) => ({ viewport, stage, errors, failure }))));
assert.ok(report.views.every((view) => view.ruleRows.length === 11));
assert.ok(report.views.every((view) => view.cold.rows.length === 0 && view.warm.rows.length === 1 && view.afterBack.rows.length === 1));
console.log(JSON.stringify({ views: report.views.length, output }));
