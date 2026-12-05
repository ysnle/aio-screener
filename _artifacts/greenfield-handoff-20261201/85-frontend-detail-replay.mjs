import { mkdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const [root, output, screenshots] = process.argv.slice(2);
if (!root || !output) throw new Error('Provide a pinned source snapshot and output JSON path.');
const { startLocalServer, closeAll } = await import(pathToFileURL(resolve(root, 'scripts/lib/browser-gate.mjs')).href);
const clock = '2026-12-02T05:52:00Z';
if (screenshots) mkdirSync(screenshots, { recursive: true });
let server;
let browser;
const rows = [];
const read = (page, sel) => page.locator(sel).first().textContent({ timeout: 3500 }).then((str) => str.replace(/\s+/g, ' ').trim());
try {
  server = await startLocalServer(0, { label: 'frontend-details', env: { AIO_BROWSER_CLOCK_AT: clock } });
  const origin = `http://127.0.0.1:${server.port}`;
  browser = await chromium.launch();
  for (const width of [320, 360, 375, 390, 820, 1440]) {
    const height = width === 820 ? 1180 : 844;
    const context = await browser.newContext({ viewport: { width, height }, locale: 'ko-KR', colorScheme: 'light', hasTouch: width < 1024, isMobile: width < 1024, serviceWorkers: 'block' });
    await context.route((url) => url.origin !== origin, (route) => route.abort());
    await context.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
    const page = await context.newPage();
    const go = async (route) => {
      await page.goto(`${origin}/index.html#${route}`, { waitUntil: 'domcontentloaded', timeout: 22000 });
      await page.waitForFunction(() => typeof window.AIO_ARCH?.navigate === 'function', null, { timeout: 18000 });
    };
    const entry = { width, height, errors: [], cases: [] };
    page.on('pageerror', (err) => entry.errors.push(err.message));
    const save = async (id, how) => {
      try { entry.cases.push({ id, ...await how() }); } catch (error) { entry.cases.push({ id, error: error.message.split('\n')[0] }); }
    };
    await go('home');
    await save('quote-status-versus-search', async () => {
      await page.waitForFunction(() => (document.querySelector('#live-quote-ts')?.getAttribute('data-compact') || '').length > 6, null, { timeout: 9000 });
      const measured = await page.evaluate(() => {
        const status = document.querySelector('#live-quote-ts');
        const search = document.querySelector('#topbar-search-btn');
        const s = status.getBoundingClientRect();
        const b = search.getBoundingClientRect();
        const rectOf = (r) => [r.left, r.top, r.right, r.bottom].map((n) => Number(n.toFixed(2)));
        const shared = [Math.max(s.left, b.left), Math.max(s.top, b.top), Math.min(s.right, b.right), Math.min(s.bottom, b.bottom)];
        const intersection = Math.max(0, shared[2] - shared[0]) * Math.max(0, shared[3] - shared[1]);
        const hit = intersection > 0 ? document.elementFromPoint((shared[0] + shared[2]) / 2, (shared[1] + shared[3]) / 2)?.closest('[id]')?.id : null;
        const searchHit = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.closest('button')?.id;
        const parent = getComputedStyle(search.parentElement);
        return { status: status.dataset.compact, quote: rectOf(s), search: rectOf(b), intersection: Number(intersection.toFixed(2)), hit, searchHit,
          gridTracks: parent.gridTemplateColumns, viewport: innerWidth, documentWidth: document.documentElement.scrollWidth, statusGridColumn: getComputedStyle(status).gridColumn,
          searchGridColumn: getComputedStyle(search).gridColumn, statusWhitespace: getComputedStyle(status, '::after').whiteSpace,
          targets: [...document.querySelectorAll('#topbar-search-btn,#topbar-help-btn,#topbar-ai-btn,#sidebar-toggle-btn')].map((el) => [el.id, rectOf(el.getBoundingClientRect())]) };
      });
      if (screenshots && [320, 360, 390].includes(width)) await page.screenshot({ path: resolve(screenshots, `quote-search-${width}.png`), animations: 'disabled' });
      return measured;
    });

    if ([390, 1440].includes(width)) {
      await save('charts-current-copy-and-flow', async () => {
        await go('charts');
        await page.locator('#charts-index-grid [data-index]').first().waitFor({ timeout: 12000 });
        const start = await page.evaluate(() => {
          const read = (id) => document.getElementById(id)?.textContent.trim() || '';
          const top = (id) => Math.round(document.getElementById(id)?.getBoundingClientRect().top);
          return { basis: read('charts-basis'), conclusion: read('charts-conclusion'), confirmation: read('charts-confirm').slice(0, 125),
            order: ['charts-basis', 'charts-confirm', 'charts-conclusion', 'charts-index-grid'].map((id) => ({ id, top: top(id) })),
            cards: document.querySelectorAll('#charts-index-grid [data-index]').length, charts: document.querySelectorAll('#charts-index-grid [data-index] :is(svg,canvas)').length };
        });
        const disclosure = page.locator('#charts-index-grid [data-index] details > summary').first();
        await disclosure.click({ timeout: 9000 });
        const detailsOpen = await disclosure.evaluate((el) => el.parentElement.open);
        await page.getByRole('tab', { name: '종목 분석', exact: true }).click({ timeout: 9000 });
        await page.locator('#stock-chart-section').waitFor({ timeout: 9000 });
        const slot = { symbol: await page.locator('#stock-chart-section').getAttribute('data-aio-stock-chart-entity'), title: await read(page, '#stock-chart-title') };
        await page.locator('#charts-search-open').click({ timeout: 9000 });
        const search = page.locator('#aio-command-input');
        await search.fill('NVDA');
        await page.locator('#aio-command-results [role=option]').first().waitFor({ timeout: 8000 });
        await search.press('Enter');
        await page.waitForFunction(() => document.querySelector('#stock-chart-section')?.dataset.aioStockChartEntity === 'NVDA', null, { timeout: 12000 });
        return { start, detailsOpen, slot, selected: { target: await read(page, '#stock-chart-title'), hash: new URL(page.url()).hash, active: await page.locator('.page.active').getAttribute('id') } };
      });

      await save('themes-basis-and-followup', async () => {
        await go('themes');
        await page.locator('#theme-strength-board .theme-strength-periods button[aria-pressed=true]').first().waitFor({ state: 'attached', timeout: 12000 });
        const start = { ranked: await read(page, '#theme-strength-board .theme-strength-periods button[aria-pressed=true]'), plot: await read(page, '#sector-perf-tabs button[aria-pressed=true]'), verdict: await read(page, '#rrg-rotation-read') };
        await page.getByRole('tab', { name: '테마 순위', exact: true }).click();
        const day = page.locator('#theme-strength-board .theme-strength-periods button', { hasText: '1일' }).first();
        const dayEnabled = await day.isEnabled();
        if (dayEnabled) await day.click();
        const rankNow = await read(page, '#theme-strength-board .theme-strength-periods button[aria-pressed=true]');
        const first = page.locator('#theme-strength-board .tsr-row').first();
        await first.click({ timeout: 9000 });
        await page.waitForFunction(() => document.querySelector('#theme-strength-board .tsr-row')?.getAttribute('aria-expanded') === 'true', null, { timeout: 9000 });
        const members = await page.locator('#theme-strength-board .tsr-member-table tbody tr').count();
        await page.getByRole('tab', { name: '요약', exact: true }).click();
        const week = page.locator('#sector-perf-tabs button[data-period="1w"]');
        await week.click({ timeout: 9000 });
        await page.waitForFunction(() => document.querySelector('#sector-perf-tabs button[data-period="1w"]')?.getAttribute('aria-pressed') === 'true', null, { timeout: 9000 });
        const after = { plot: await read(page, '#sector-perf-tabs button[aria-pressed=true]'), verdict: await read(page, '#rrg-rotation-read') };
        return { start, dayEnabled, rankNow, members, after };
      });

      await save('screener-empty-query-and-recovery', async () => {
        await go('screener');
        const input = page.locator('#scr-text-search');
        await input.waitFor({ timeout: 9000 });
        await page.waitForFunction(() => document.querySelector('#page-screener')?.dataset.aioArchitectureStatus === 'ready' || /종목\s*통과/.test(document.querySelector('#page-screener')?.innerText), null, { timeout: 12000 });
        const tbody = page.locator('#screener-results-table tbody');
        const countRows = () => tbody.locator('tr[data-aio-screener-ticker]').count();
        await tbody.locator('tr[data-aio-screener-ticker]').first().waitFor({ state: 'attached', timeout: 14000 });
        const before = await countRows();
        const query = '없는회사를찾는매우긴한글검색어와매우긴검색어처리확인';
        await input.fill(query);
        await tbody.locator('[data-scr-state="empty"]').waitFor({ state: 'attached', timeout: 6500 });
        const after = await countRows();
        const text = await tbody.locator('[data-scr-state="empty"]').first().innerText();
        await input.fill('');
        await tbody.locator('tr[data-aio-screener-ticker]').first().waitFor({ state: 'attached', timeout: 8000 });
        const restored = await countRows();
        return { queryLength: query.length, before, after, restored, emptyEvidence: text.trim(), typedFont: await input.evaluate((el) => getComputedStyle(el).fontSize) };
      });
    }
    rows.push(entry);
    await context.close();
  }
} finally {
  writeFileSync(output, `${JSON.stringify({ baseline: 'e4a17715db36dc9db2528dcdc3b3509af013ee09', clock, rows }, null, 2)}\n`);
  await closeAll({ browser, server });
}
