import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const [root, output] = process.argv.slice(2);
const { startLocalServer, closeAll } = await import(pathToFileURL(resolve(root, 'scripts/lib/browser-gate.mjs')).href);
const result = { dataRevision: '01f1b3dfced727fe7928f37cfafc887505246b5d', clock: '2026-12-03T01:10:00Z', observations: [], errors: [] };
let browser, server;
try {
  server = await startLocalServer(0, { label: 'greenfield-validation', env: { AIO_BROWSER_CLOCK_AT: result.clock } });
  const origin = `http://127.0.0.1:${server.port}`;
  browser = await chromium.launch();
  for (const viewport of [{ width: 1440, height: 950 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport, locale: 'ko-KR', serviceWorkers: 'block', isMobile: viewport.width < 500, hasTouch: viewport.width < 500 });
    await context.route((url) => url.origin !== origin, (route) => route.abort());
    await context.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
    const page = await context.newPage();
    page.on('pageerror', (error) => result.errors.push({ viewport, reason: error.message }));
    await page.goto(`${origin}/index.html#screener`, { waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.locator('#screener-results-table [data-aio-screener-ticker]').first().waitFor({ timeout: 20000 });
    const read = (label) => page.evaluate((label) => {
      const body = document.getElementById('page-screener');
      const banner = document.getElementById('scr-validation-banner');
      const panels = ['backtest', 'evidence', 'factors'].map((name) => {
        const box = document.getElementById(`scr-tab-${name}`);
        return { name, visible: !!box?.checkVisibility(), text: box?.innerText || '', charts: [...(box?.querySelectorAll('svg,canvas,[role=img]') || [])].map((node) => ({ id: node.id, label: node.getAttribute('aria-label'), heading: node.closest('figure')?.querySelector('figcaption')?.innerText })) };
      });
      return { label, view: body.dataset.scrView, banner: banner?.innerText, bannerTitle: banner?.getAttribute('title'), bannerState: banner?.dataset.validationState,
        profile: document.getElementById('scr-view-label')?.innerText, selected: [...body.querySelectorAll('[role=tab][aria-selected=true]')].map((item) => item.innerText), panels };
    }, label);
    const initial = await read('rank');
    await page.locator('#scr-validation-banner button:visible').first().click({ timeout: 6500 });
    await page.locator('#scr-tab-backtest').waitFor({ state: 'visible', timeout: 8000 });
    result.observations.push({ viewport, initial, validation: await read('validation') });
    await context.close();
  }
} finally {
  writeFileSync(output, `${JSON.stringify(result, null, 2)}\n`);
  await closeAll({ browser, server });
}
