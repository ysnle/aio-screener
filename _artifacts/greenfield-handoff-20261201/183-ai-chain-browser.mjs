import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const [inputs, output] = process.argv.slice(2);
assert.ok(inputs && output, 'usage: node <script> <replay result> <browser result>');
const expected = JSON.parse(readFileSync(inputs));
const base = 'https://ysnle.github.io/aio-screener';
const report = { start: null, end: null, files: {}, views: [] };
async function responseFrom(page, path) {
  const reply = await page.request.get(`${base}/${path}?audit=${Date.now()}`, { headers: { 'cache-control': 'no-cache' } });
  assert.ok(reply.ok(), path);
  return { sha256: createHash('sha256').update(await reply.body()).digest('hex'), reply };
}
async function deploymentFrom(page) {
  const { sha256, reply } = await responseFrom(page, 'deployment.json');
  const { appRevision, sourceSha, deploymentRunId, deployedAt } = await reply.json();
  return { sha256, appRevision, sourceSha, deploymentRunId, deployedAt };
}

const browser = await chromium.launch();
try {
  for (const viewport of [{ width: 1440, height: 950 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport, hasTouch: viewport.width <= 500, locale: 'ko-KR', serviceWorkers: 'block',
      extraHTTPHeaders: { 'cache-control': 'no-cache' } });
    const page = await context.newPage();
    const view = { viewport, errors: [], failure: null };
    report.views.push(view);
    page.on('pageerror', (error) => view.errors.push(error.message));
    try {
      await page.route('**/*', (route) => route.request().method() === 'GET' && route.request().url().startsWith(`${base}/`) ? route.continue() : route.abort());
      await context.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
      if (!report.start) {
        report.start = await deploymentFrom(page);
        for (const [file, data] of Object.entries(expected.files)) {
          const { sha256 } = await responseFrom(page, `public-data/${file}`);
          report.files[file] = { sha256, matches: sha256 === data.sha256 };
        }
      }
      await page.goto(`${base}/index.html?audit=${Date.now()}#themes?view=ai`, { waitUntil: 'domcontentloaded', timeout: 23000 });
      const host = page.locator('#themes-ai-chain');
      await host.locator('.ai-chain__layers').waitFor({ state: 'visible', timeout: 23000 });
      await page.waitForFunction(() => {
        const box = document.querySelector('#themes-ai-chain');
        return box?.querySelector('.ai-chain__verdict')?.innerText?.includes('14개') && box.innerText.includes('62.3') && box.innerText.includes('117.8');
      }, null, { timeout: 23000 });
      const members = host.locator('details').filter({ hasText: '층별 종목과 대만 회사별 매출' }).last();
      const method = host.locator('details').filter({ hasText: '하락 판정, 층별 판정, 이익 몫 기준선' }).last();
      await members.locator(':scope > summary').press('Enter');
      await method.locator(':scope > summary').press('Enter');
      view.capture = await host.evaluate((box) => {
        const get = (selector) => box.querySelector(selector);
        const layerTable = get('.ai-chain__layers');
        const target = ['semiconductor:AI 칩/커스텀 ASIC', 'ai_infra:GPU 클라우드/AI 호스팅'];
        const rows = [...layerTable.querySelectorAll('[data-layer]')];
        const proof = rows.filter((row) => target.includes(row.dataset.layer)).map((row) => ({ layer: row.dataset.layer,
          cells: [...row.cells].map((cell) => ({ text: cell.innerText, title: cell.title, label: cell.dataset.label })),
          plotted: row.querySelector('.ai-chain-per__dot--forward')?.style.left ?? null }));
        const folds = [...box.querySelectorAll('details')].filter((node) => /층별 종목과 대만 회사별 매출|하락 판정, 층별 판정, 이익 몫 기준선/.test(node.querySelector(':scope > summary')?.innerText));
        return { pickedView: document.querySelector('#page-themes')?.dataset.view, heading: get('#themes-ai-chain-title').innerText,
          headline: get('.ai-chain__verdict').innerText, tableHeaderVisible: get('.ai-chain__layers > thead')?.getClientRects().length > 0,
          layers: rows.length, peRows: rows.filter((row) => row.querySelector('.ai-chain-per__track')).length, rows: proof,
          orderText: [...box.querySelectorAll('.ai-chain__grid > *')][1]?.innerText,
          folds: folds.map((node) => ({ open: node.open, label: node.querySelector(':scope > summary')?.innerText, preview: node.innerText.slice(0, 180) })),
          focused: document.activeElement?.tagName, scrollWidth: document.documentElement.scrollWidth, width: document.documentElement.clientWidth };
      });
      assert.equal(view.capture.pickedView, 'ai');
      assert.equal(view.capture.layers, expected.price.flowCounts[0]);
      assert.equal(view.capture.peRows, expected.price.layers.filter((row) => row.per).length);
      assert.ok(view.capture.folds.length === 2 && view.capture.folds.every((fold) => fold.open));
      assert.ok(view.capture.scrollWidth <= view.capture.width + 1);
      report.end = await deploymentFrom(page);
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
assert.ok(report.views.every((view) => !view.failure && !view.errors.length), JSON.stringify(report.views.map(({ viewport, failure, errors }) => ({ viewport, failure, errors }))));
assert.deepEqual(report.start, report.end);
console.log(JSON.stringify({ source: report.start.sourceSha, checks: report.views.length, output }));
