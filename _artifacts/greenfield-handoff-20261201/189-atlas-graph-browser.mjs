import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const [input, output] = process.argv.slice(2);
assert.ok(input && output, 'usage: node <script> <replay result> <browser result>');
const expected = JSON.parse(readFileSync(input));
const base = 'https://ysnle.github.io/aio-screener';
const report = { start: null, end: null, files: {}, views: [] };
const files = ['company-profiles/graph.json', 'company-profiles/index.json', 'atlas/capital-flows.json', 'atlas/taxonomy-node-coverage.json', 'knowledge/relationship-guides.json', 'bigtech-cashflow.json'];
async function reply(page, path) {
  const response = await page.request.get(`${base}/${path}?audit=${Date.now()}`, { headers: { 'cache-control': 'no-cache' } });
  assert.ok(response.ok(), path);
  return { response, digest: createHash('sha256').update(await response.body()).digest('hex') };
}
async function manifest(page) {
  const { response, digest } = await reply(page, 'deployment.json');
  const { appRevision, sourceSha, deploymentRunId, deployedAt } = await response.json();
  return { digest, appRevision, sourceSha, deploymentRunId, deployedAt };
}
const open = (page, query) => page.goto(`${base}/index.html?audit=${Date.now()}#atlas?mode=aimap&${query}`, { waitUntil: 'domcontentloaded', timeout: 23000 });

const browser = await chromium.launch();
try {
  for (const viewport of [{ width: 1440, height: 950 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport, hasTouch: viewport.width < 500, locale: 'ko-KR', serviceWorkers: 'block', extraHTTPHeaders: { 'cache-control': 'no-cache' } });
    const page = await context.newPage();
    const view = { viewport, pageErrors: [], step: null, failure: null };
    report.views.push(view);
    page.on('pageerror', (error) => view.pageErrors.push(error.message));
    try {
      await context.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
      await page.route('**/*', (route) => route.request().method() === 'GET' && route.request().url().startsWith(`${base}/`) ? route.continue() : route.abort());
      if (!report.start) {
        report.start = await manifest(page);
        for (const file of files) {
          const { digest } = await reply(page, `public-data/${file}`);
          report.files[file] = { digest, matches: digest === expected.files[file].sha256 };
        }
      }

      view.step = 'capital-unknown-node';
      await open(page, 'map=capital&node=UNKNOWN');
      const panel = page.locator('#ai-map-capital');
      await panel.waitFor({ state: 'visible', timeout: 22000 });
      view.unknownAddress = { hash: new URL(page.url()).hash, shown: await panel.locator('.nmap-focus-name').innerText(),
        id: await panel.locator('.nmap-picker [aria-pressed="true"]').getAttribute('data-atlas-value') };
      assert.equal(view.unknownAddress.id, '@OpenAI');
      const sourceFold = panel.locator('details').filter({ hasText: '거래 출처' });
      await sourceFold.locator(':scope > summary').press('Enter');
      view.step = 'capital-records-and-sources';
      view.capital = await panel.evaluate((node) => {
        const text = (selector) => node.querySelector(selector)?.innerText ?? null;
        const deal = node.querySelector('[data-edge-id="nvda-sbenergy-ohio-guarantee"]');
        const deals = [...node.querySelectorAll('li[data-edge-id]')].filter((row) => /openai-aws-38bn|openai-aws-100bn-expansion|openai-azure-250bn/.test(row.dataset.edgeId));
        return { reviewedAt: text('.nmap-asof'), columns: [...node.querySelectorAll('.nmap-col-title')].map((col) => col.innerText),
          companyPicker: node.querySelectorAll('.nmap-picker button').length, description: text('.nmap-both-line'),
          guarantee: { text: deal?.innerText, hover: deal?.title, bar: deal?.querySelector('.nmap-bar-fill')?.style.width },
          dealAmounts: deals.map((row) => [row.dataset.edgeId, row.innerText, row.querySelector('.nmap-bar-fill')?.style.width]),
          sourceLinks: [...node.querySelectorAll('details[open] a')].map((a) => ({ href: a.getAttribute('href'), text: a.innerText })), keyboardFocus: document.activeElement?.tagName,
          scroll: [document.documentElement.clientWidth, document.documentElement.scrollWidth] };
      });
      assert.match(view.capital.guarantee.text, /보증/);
      assert.ok(view.capital.sourceLinks.some((link) => /q3fy27cfocommentary/.test(link.href)));
      await panel.locator('.nmap-picker [data-atlas-value="NVDA"]').press('Enter');
      await page.waitForFunction(() => document.querySelector('#ai-map-capital .nmap-picker [aria-pressed="true"]')?.dataset.atlasValue === 'NVDA', null, { timeout: 15000 });
      view.capital.picked = { hash: new URL(page.url()).hash, shown: await panel.locator('.nmap-focus-name').innerText() };

      view.step = 'seven-layer-map';
      await open(page, 'map=value-chain&layer=2');
      const chain = page.locator('#ai-map-value-chain');
      await chain.waitFor({ state: 'visible', timeout: 22000 });
      const link = chain.locator('.nmap-supplies-open').first();
      await link.press('Enter');
      await chain.locator('.nmap-supplies-open[aria-pressed="true"]').waitFor({ state: 'visible', timeout: 15000 });
      view.supply = await chain.evaluate((node) => ({ layers: node.querySelectorAll('.nmap-stack > li').length,
        link: node.querySelector('.nmap-supplies-open[aria-pressed="true"]')?.innerText,
        chosen: node.querySelector('.nmap-detail-title')?.innerText,
        legend: node.querySelector('.nmap-legend')?.innerText,
        links: node.querySelectorAll('.nmap-supplies-open').length, pairs: [...node.querySelectorAll('.nmap-detail .nmap-pair')].slice(0, 4).map((row) => row.innerText),
        href: location.hash }));
      assert.equal(view.supply.layers, 7);

      view.step = 'datacenter-cloud-stage';
      await open(page, 'map=datacenter&node=cloud');
      const centers = page.locator('#ai-map-datacenter');
      await centers.waitFor({ state: 'visible', timeout: 23000 });
      await page.waitForFunction(() => document.querySelector('#ai-map-datacenter')?.innerText?.includes('95.5%'), null, { timeout: 22000 });
      view.datacenter = await centers.evaluate((node) => ({ selected: node.querySelector('.nmap-detail-title')?.innerText,
        stageLabels: [...node.querySelectorAll('.nmap-stage-name')].map((e) => e.innerText), details: node.querySelector('.nmap-detail')?.innerText,
        scroll: [document.documentElement.clientWidth, document.documentElement.scrollWidth] }));
      assert.match(view.datacenter.details, /95.5%/);
      assert.ok([view.capital.scroll, view.datacenter.scroll].every(([client, scroll]) => scroll <= client + 1));
      view.step = 'done';
      report.end = await manifest(page);
    } catch (error) {
      view.failure = error.message;
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
  writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
}
assert.ok(report.views.every((view) => !view.pageErrors.length && !view.failure), JSON.stringify(report.views.map(({ viewport, step, failure, pageErrors }) => ({ viewport, step, failure, pageErrors }))));
assert.deepEqual(report.start, report.end);
console.log(JSON.stringify({ source: report.end.sourceSha, views: report.views.length, output }));
