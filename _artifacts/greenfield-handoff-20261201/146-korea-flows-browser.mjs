import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const [root, overlay, output] = process.argv.slice(2);
const { startLocalServer, closeAll } = await import(pathToFileURL(resolve(root, 'scripts/lib/browser-gate.mjs')).href);
const evidence = { codeRevision: 'e4a17715db36dc9db2528dcdc3b3509af013ee09', dataRevision: 'a8990c996a4fa2dc165a46341bb5d1188d6fb530',
  clock: '2026-12-04T00:47:00Z', views: [], errors: [] };
let server, browser;
try {
  server = await startLocalServer(0, { label: 'greenfield-korea-flows', env: { AIO_BROWSER_CLOCK_AT: evidence.clock, AIO_BROWSER_DATA_ROOT: resolve(overlay) } });
  browser = await chromium.launch();
  const base = 'http://127.0.0.1:' + server.port;
  for (const viewport of [{ width: 1440, height: 950 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport, locale: 'ko-KR', serviceWorkers: 'block', hasTouch: viewport.width < 500 });
    try {
      await context.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
      const page = await context.newPage();
      const pageErrors = [];
      page.on('pageerror', (error) => pageErrors.push(error.message));
      await page.route('**/*', (route) => route.request().url().startsWith(base + '/') ? route.continue() : route.abort());
      await page.goto(base + '/index.html#signal', { waitUntil: 'domcontentloaded', timeout: 20000 });
      const koreaTab = page.locator('#page-signal [role="tab"][data-view="korea"]');
      await koreaTab.click({ timeout: 15000 });
      assert.equal(await koreaTab.getAttribute('aria-selected'), 'true');
      await page.waitForFunction(() => document.querySelector('#regime-kr-flows [data-market=kospi]')?.innerText.includes('6,572'), null, { timeout: 25000 });
      await page.waitForFunction(() => window.__aioKoreaParticipation?.observed === 239, null, { timeout: 25000 });
      const outerFolds = await page.locator('#regime-kr-flows').evaluate((host) => {
        const folds = [];
        for (let node = host.parentElement; node; node = node.parentElement) {
          if (node.matches('details:not([open])')) folds.unshift(node.querySelector(':scope > summary')?.textContent.trim());
        }
        return folds.filter(Boolean);
      });
      for (const label of outerFolds) await page.locator('summary').getByText(label, { exact: true }).or(page.locator('summary').filter({ hasText: label })).first().click({ timeout: 8000 });
      const sourceFold = page.locator('#regime-kr-flows .kr-flows-basis summary');
      await sourceFold.click({ timeout: 10000 });
      await page.locator('#regime-kr-flows .kr-flows-basis[open]').waitFor({ state: 'visible', timeout: 5000 });
      const browserData = await page.evaluate(async () => {
        const { koreaSessionLink, koreaBigMoveSaid } = await import('/src/domain/market/korea/korea-session-link.js');
        const { koreaMoveRecord } = await import('/src/domain/briefing/market-read.js');
        const { buildQuestionDomainContext } = await import('/src/ai/context/market-content.js');
        const panel = document.getElementById('regime-kr-flows');
        const participation = document.getElementById('regime-kr-participation');
        const view = window.__aioKrInvestorFlowView;
        const k = koreaMoveRecord(window._aioHistory);
        return { native: document.querySelector('#page-signal')?.dataset.aioArchitectureRenderer,
          flowDate: panel.dataset.observedAt, sourceKind: panel.dataset.sourceKind,
          marketRows: [...panel.querySelectorAll('[data-market]')].map((market) => ({ market: market.dataset.market,
            text: market.querySelector('.kr-flows-market-head').innerText, rows: [...market.querySelectorAll('.kr-flow-row')].map((row) => row.innerText),
            sums: [...market.querySelectorAll('.kr-flow-sums')].map((node) => node.innerText),
            charts: [...market.querySelectorAll('div[role=img]')].map((node) => ({ size: node.children.length, alt: node.getAttribute('aria-label') })) })),
          width: panel.clientWidth, scrollWidth: panel.scrollWidth,
          participation: { title: participation.querySelector('h2').innerText, lead: participation.querySelector('.flow-lead')?.innerText || null,
            metrics: participation.querySelector('dl').innerText, date: window.__aioKoreaParticipation.date },
          sourceFold: { open: panel.querySelector('.kr-flows-basis').open, text: panel.querySelector('.kr-flows-basis').innerText, focus: document.activeElement?.tagName },
          pair: koreaSessionLink({ history: window._aioHistory, flows: view }).factLines,
          largeMove: koreaBigMoveSaid({ history: window._aioHistory, flows: view, kr: { date: k.date, move: k.d1 } }).text,
          aiContext: buildQuestionDomainContext({ root: window, query: '한국 코스피 수급', ctxId: 'signal' }).split('\n').filter((part) => part.includes('한국 시장 표본')).slice(0, 1)
        };
      });
      assert.equal(browserData.native, 'native');
      assert.equal(browserData.flowDate, '2026-12-03');
      assert.ok(browserData.marketRows.every((market) => market.charts.length === 3 && market.charts.every((chart) => chart.size === 20)));
      assert.match(browserData.marketRows[0].rows[1], /6,572/);
      assert.match(browserData.marketRows[1].rows[1], /1,890/);
      assert.match(browserData.marketRows[0].sums[1], /5거래일 합계 \+6\.8조, 20거래일 합계 -1\.4조/);
      assert.equal(browserData.sourceFold.open, true);
      assert.match(browserData.largeMove, /원\/달러/);
      assert.match(browserData.aiContext[0], /한국 시장 표본.+2026-12-03/);
      const unchangedAge = await page.evaluate(async () => {
        const { renderKrInvestorFlows } = await import('/src/ui/components/korea-participation.js');
        const documentRef = document;
        const root = window;
        const prior = document.querySelector('#regime-kr-flows [data-market=kospi] .kr-flows-unit').textContent;
        const expired = renderKrInvestorFlows({ documentRef, root, nowMs: Date.parse('2026-12-10T00:47:00Z') });
        const shown = document.querySelector('#regime-kr-flows [data-market=kospi] .kr-flows-unit').textContent;
        return { computedStale: expired.markets[0].stale, ageDays: expired.markets[0].ageDays, after: shown, before: prior };
      });
      assert.equal(unchangedAge.computedStale, true);
      assert.equal(unchangedAge.before, unchangedAge.after);
      await page.evaluate(() => { location.hash = '#themes'; });
      const koreaThemesTab = page.locator('#page-themes [role="tab"][data-view="korea"]');
      await koreaThemesTab.click({ timeout: 18000 });
      await page.locator('#korea-story').waitFor({ state: 'visible', timeout: 12000 });
      await page.waitForFunction(() => document.getElementById('korea-story')?.innerText.includes('20거래일 이어진 매도'), null, { timeout: 12000 });
      const themesStory = await page.locator('#korea-story').innerText();
      assert.match(themesStory, /5거래일 합이 순매수로 돌아서/);
      assert.deepEqual(pageErrors, []);
      evidence.views.push({ viewport, outerFolds, browserData, staleStyleRepaint: unchangedAge, themesStory });
    } catch (error) {
      evidence.errors.push({ viewport, error: error.stack });
    } finally {
      await context.close();
    }
  }
} catch (error) {
  evidence.errors.push({ error: error.stack });
} finally {
  writeFileSync(output, JSON.stringify(evidence, null, 2) + '\n');
  await closeAll({ browser, server });
}
if (evidence.errors.length) process.exitCode = 1;
