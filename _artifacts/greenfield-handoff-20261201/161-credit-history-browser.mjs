import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const [root, overlay, output] = process.argv.slice(2);
const { startLocalServer, closeAll } = await import(pathToFileURL(resolve(root, 'scripts/lib/browser-gate.mjs')).href);
const evidence = { codeRevision: 'e4a17715db36dc9db2528dcdc3b3509af013ee09', dataRevision: '901152b43631555e9e4b06ad72108927b18b3c35',
  clock: '2026-12-04T01:54:00Z', views: [], delayed: null, errors: [] };
const sizes = [{ width: 1440, height: 950 }, { width: 390, height: 844 }];
let server, browser, base;

async function createPage(viewport) {
  const context = await browser.newContext({ viewport, locale: 'ko-KR', serviceWorkers: 'block', hasTouch: viewport.width < 500 });
  await context.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
  const page = await context.newPage(), errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/*', (route) => route.request().url().startsWith(base + '/') ? route.continue() : route.abort());
  return { context, page, errors };
}

async function selectCreditTopic(page) {
  await page.evaluate(() => { location.hash = '#macro'; });
  const topics = page.locator('#page-macro .page-views [data-view=topics]');
  await topics.waitFor({ state: 'visible', timeout: 20000 });
  await topics.press('Enter');
  const tab = page.locator('#macro-chapters [role=tab][data-chapter=credit]');
  await tab.waitFor({ state: 'visible', timeout: 20000 });
  await tab.press('Enter');
  const article = page.locator('#macro-chapters article[data-chapter=credit]');
  await article.waitFor({ state: 'visible', timeout: 20000 });
  return { article, tab };
}

try {
  server = await startLocalServer(0, { label: 'greenfield-credit-history', env: { AIO_BROWSER_CLOCK_AT: evidence.clock, AIO_BROWSER_DATA_ROOT: resolve(overlay) } });
  browser = await chromium.launch();
  base = 'http://127.0.0.1:' + server.port;
  for (const viewport of sizes) {
    const { context, page, errors } = await createPage(viewport);
    const view = { viewport, errors };
    evidence.views.push(view);
    try {
      await page.goto(base + '/index.html#signal', { waitUntil: 'domcontentloaded' });
      const signal = page.locator('#regime-board [data-axis=credit]');
      await page.waitForFunction(() => document.querySelector('#regime-board [data-axis=credit]')?.innerText.includes('348bp'), null, { timeout: 20000 });
      view.signal = { state: await signal.getAttribute('data-state'), text: await signal.innerText() };
      assert.equal(view.signal.state, 'neutral');
      const raw = page.locator('#regime-raw > summary');
      await raw.press('Enter');
      const rawAxis = page.locator('#regime-raw [data-raw-axis=credit]');
      await rawAxis.waitFor({ state: 'visible' });
      view.signal.raw = await rawAxis.innerText();
      assert.match(view.signal.raw, /CCC \+282bp/);
      assert.match(view.signal.raw, /12\/2/);
      const { article, tab } = await selectCreditTopic(page);
      await page.waitForFunction(() => document.querySelector('#macro-chapters article[data-chapter=credit] .mx-ch__now')?.innerText.includes('3.48'), null, { timeout: 15000 });
      view.macro = await article.evaluate((card) => ({
        visible: card.innerText, title: card.querySelector('h3')?.innerText, focus: document.activeElement?.dataset.chapter,
        plotLabels: [...card.querySelectorAll('.mx-ch__x')].map((node) => node.innerText),
        accessibleFigures: [...card.querySelectorAll('[role=img]')].map((node) => node.getAttribute('aria-label')),
        plot: { width: card.querySelector('.mx-ch__plot')?.clientWidth, scroll: card.querySelector('.mx-ch__plot')?.scrollWidth }
      }));
      assert.equal(await tab.getAttribute('aria-selected'), 'true');
      assert.equal(view.macro.focus, 'credit');
      assert.match(view.macro.visible, /3\.40 → 3\.48% \(\+8bp\)/);
      assert.match(view.macro.visible, /중립/);
      assert.deepEqual(view.macro.plotLabels, ['투자등급','하이일드','BB','B','CCC']);
      assert.ok(view.macro.plot.scroll <= view.macro.plot.width + 1);
      view.aiEvidence = await page.evaluate(async () => {
        const { marketInterpretation } = await import('/src/data/selectors/interpretation.js');
        const { buildCloseBasisEvidence, renderCloseBasisEvidenceContext } = await import('/src/ai/context/close-basis-evidence.js');
        const { buildRatesFx } = await import('/src/domain/macro/rates-fx.js');
        const interpretation = marketInterpretation(window);
        const node = buildCloseBasisEvidence(interpretation.inputs).find((row) => row.metric === 'close.hy_oas');
        const rates = buildRatesFx({ history: interpretation.inputs.history, macroHistory: interpretation.inputs.macroHistory, macro: window._aioServerMacro });
        return { node, text: renderCloseBasisEvidenceContext([node]), ratesCredit: rates.credit };
      });
      assert.equal(view.aiEvidence.node.asOf, '2026-12-02');
      assert.equal(view.aiEvidence.node.value, 348);
      assert.equal(view.aiEvidence.ratesCredit.valueText, '348bp');
      assert.deepEqual(errors, []);
    } catch (error) {
      evidence.errors.push({ viewport, error: error.stack });
    } finally {
      await context.close();
    }
  }
  const { context, page, errors } = await createPage(sizes[1]);
  try {
    const body = JSON.parse(readFileSync(resolve(overlay, 'macro-history.json')));
    for (const id of ['hyOas','cccOas','igOas','bbOas','bOas']) body.series[id].observations = body.series[id].observations.filter(([date]) => date <= '2026-11-25');
    let responses = 0;
    await page.route('**/macro-history.json*', (route) => { responses += 1; return route.fulfill({ status: 200, json: body }); });
    await page.goto(base + '/index.html#signal', { waitUntil: 'domcontentloaded' });
    const signal = page.locator('#regime-board [data-axis=credit]');
    await page.waitForFunction(() => window._aioMacroHistory?.series?.hyOas?.observations.at(-1)[0] === '2026-11-25', null, { timeout: 20000 });
    await page.waitForFunction(() => document.querySelector('#regime-board [data-axis=credit]')?.dataset.state === 'unknown', null, { timeout: 15000 });
    const signalRead = await signal.innerText();
    const { article } = await selectCreditTopic(page);
    await page.waitForFunction(() => document.querySelector('#macro-chapters article[data-chapter=credit] .mx-ch__now')?.innerText.includes('3.77'), null, { timeout: 15000 });
    const contents = await article.innerText();
    evidence.delayed = { responses, signal: signalRead, contents, errors };
    assert.ok(responses > 0);
    assert.match(signalRead, /확인 불가/);
    assert.match(contents, /3\.14 → 3\.77% \(\+63bp\)/);
    assert.match(contents, /부담을 풉니다/);
    assert.deepEqual(errors, []);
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
