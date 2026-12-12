#!/usr/bin/env node
// The screener's setup row is one bar — 표에서 찾기, 시장, 섹터, + 조건, 보기 — plus the two view tabs.
// Owner decision D3 cut about 30 always-visible controls to that set and moved the ScreenDefinition JSON drawer to
// 개발자 모드. This gate counts what a reader actually sees above the ranking table on the real route, so a control
// added back to the bar (or a panel that stops folding) fails here instead of drifting in.
//
// Checks per viewport (desktop 1440, tablet 820, phone 390):
//   1. visible interactive controls above #screener-results-table on the 순위 view <= 10, each with an accessible name;
//   2. #scr-developer-drawer is not rendered without body.aio-dev-mode and is rendered with it;
//   3. `/` moves focus to 표에서 찾기 (not inside a text field, no modifier); Escape closes an open panel and returns
//      focus to the button that opened it;
//   4. an empty table search names its result beside the pass count, clears the search alone and previews a full reset;
//   5. (desktop, phone) one Escape after a pointer click closes the evidence back to the row of the same symbol, a card
//      opened inside the phone sheet closes first, and the close button returns to the same row.
import { chromium } from 'playwright';
import { closeAll, freePort, startLocalServer } from './lib/browser-gate.mjs';

const port = (Number(process.env.CI_SCREENER_CONTROLS_PORT) || await freePort());
const base = `http://127.0.0.1:${port}/`;
const MAX_TOP_LEVEL_CONTROLS = 10;
const viewports = [{ id: 'desktop', width: 1440, height: 1000 }, { id: 'tablet', width: 820, height: 1180 }, { id: 'phone', width: 390, height: 844, isMobile: true, hasTouch: true }];
const failures = [];
const fail = (viewport, message) => failures.push(`[${viewport}] ${message}`);

const server = await startLocalServer(port, { label: 'screener-controls/server' });
let browser;
try {
  browser = await chromium.launch();
  for (const viewport of viewports) {
    const context = await browser.newContext({ viewport: { width: viewport.width, height: viewport.height }, isMobile: !!viewport.isMobile, hasTouch: !!viewport.hasTouch, serviceWorkers: 'block' });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await page.route('**/*', (route) => (route.request().url().startsWith(base) ? route.continue() : route.abort()));
    await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 30000 });
    await page.waitForFunction(() => typeof window.showPage === 'function', null, { timeout: 30000 });
    await page.evaluate(() => window.showPage('screener'));
    await page.waitForFunction(() => document.querySelectorAll('#screener-results-body [data-aio-screener-ticker]').length > 0, null, { timeout: 45000 });

    const top = await page.evaluate(() => {
      const pageNode = document.getElementById('page-screener');
      // The setup area ends at the result status line; what follows (status actions, folds of excluded names, the
      // table and its scroll region) is the result, not setup.
      const table = document.getElementById('scr-table-status') || document.getElementById('screener-results-table');
      const selector = 'button, select, input:not([type="hidden"]), textarea, a[href], summary, [role="tab"], [role="button"], [tabindex]:not([tabindex="-1"])';
      const visible = (node) => {
        if (!node.getClientRects().length) return false;
        const style = getComputedStyle(node);
        return style.visibility !== 'hidden' && style.display !== 'none';
      };
      const name = (node) => (node.getAttribute('aria-label') || (node.labels && node.labels[0]?.textContent) || node.getAttribute('title') || node.textContent || node.getAttribute('placeholder') || '').replace(/\s+/g, ' ').trim();
      const nodes = [...pageNode.querySelectorAll(selector)].filter((node) => {
        if (!table || !(node.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING)) return false;
        if (node.closest('#scr-active-filter-chips')) return false; // chips are applied state, each removable; not setup controls
        if (node.closest('#scr-session-diff')) return false; // the previous-session counts read the result and narrow it; not setup controls
        return visible(node);
      });
      const unique = [...new Set(nodes.map((node) => node.closest('label') && node.tagName === 'INPUT' ? node : node))];
      return unique.map((node) => ({ tag: node.tagName.toLowerCase(), id: node.id || '', name: name(node).slice(0, 40) }));
    });
    if (top.length > MAX_TOP_LEVEL_CONTROLS) fail(viewport.id, `${top.length} visible setup controls (limit ${MAX_TOP_LEVEL_CONTROLS}): ${top.map((item) => item.id || `${item.tag}:${item.name}`).join(', ')}`);
    const unnamed = top.filter((item) => !item.name);
    if (unnamed.length) fail(viewport.id, `controls without an accessible name: ${unnamed.map((item) => item.id || item.tag).join(', ')}`);

    const drawer = await page.evaluate(() => {
      const node = document.getElementById('scr-developer-drawer');
      if (!node) return { exists: false };
      const off = getComputedStyle(node).display;
      document.body.classList.add('aio-dev-mode');
      const on = getComputedStyle(node).display;
      document.body.classList.remove('aio-dev-mode');
      return { exists: true, off, on, holdsEditor: !!node.querySelector('#scr-definition-editor') };
    });
    if (!drawer.exists) fail(viewport.id, '#scr-developer-drawer is missing');
    else {
      if (drawer.off !== 'none') fail(viewport.id, `developer drawer renders without 개발자 모드 (display ${drawer.off})`);
      if (drawer.on === 'none') fail(viewport.id, 'developer drawer stays hidden in 개발자 모드');
      if (!drawer.holdsEditor) fail(viewport.id, 'the ScreenDefinition editor is outside the developer drawer');
    }
    const editorVisible = await page.evaluate(() => { const node = document.getElementById('scr-definition-editor'); return !!node && node.getClientRects().length > 0; });
    if (editorVisible) fail(viewport.id, 'the ScreenDefinition JSON editor is visible to a reader');

    // Keyboard: `/` focuses 표에서 찾기; inside a text field it types.
    await page.evaluate(() => document.activeElement?.blur?.());
    await page.keyboard.press('/');
    const searchFocused = await page.evaluate(() => document.activeElement?.id === 'scr-text-search' && document.getElementById('scr-text-search').value === '');
    if (!searchFocused) fail(viewport.id, '`/` did not move focus to 표에서 찾기');
    await page.keyboard.press('Escape');

    // + 조건 and 보기 open a panel; Escape closes it and returns focus to the opener.
    for (const [buttonId, panelId] of [['scr-add-condition', 'scr-condition-panel'], ['scr-view-button', 'scr-view-panel']]) {
      const button = page.locator(`#${buttonId}`);
      if (!(await button.count())) { fail(viewport.id, `#${buttonId} is missing`); continue; }
      await button.click();
      const opened = await page.evaluate(([b, p]) => document.getElementById(p)?.hidden === false && document.getElementById(b).getAttribute('aria-expanded') === 'true', [buttonId, panelId]);
      if (!opened) { fail(viewport.id, `#${buttonId} did not open #${panelId}`); continue; }
      await page.keyboard.press('Escape');
      const closed = await page.evaluate(([b, p]) => ({ hidden: document.getElementById(p)?.hidden === true, expanded: document.getElementById(b).getAttribute('aria-expanded'), focus: document.activeElement?.id }), [buttonId, panelId]);
      if (!closed.hidden || closed.expanded !== 'false' || closed.focus !== buttonId) fail(viewport.id, `Escape on #${panelId} left ${JSON.stringify(closed)}`);
    }
    // An empty table search: the table line names the search result beside the screen's pass count, the nearest way out
    // clears the search alone (listing market and sector stay), and the full reset lists its changes before it acts.
    {
      await page.selectOption('#scr-sector', { index: 1 });
      const scope = await page.evaluate(() => ({ sector: document.getElementById('scr-sector').value, market: document.getElementById('scr-listing-market').value }));
      await page.fill('#scr-text-search', 'zzqx-no-such-stock');
      await page.waitForFunction(() => document.querySelector('#screener-results-body .scr-empty-actions') && /검색 결과/.test(document.querySelector('#scr-table-status')?.textContent || ''), null, { timeout: 10000 }).catch(() => {});
      const empty = await page.evaluate(() => ({
        line: document.querySelector('#scr-table-status .scr-table-status-text')?.textContent || '',
        first: document.querySelector('#screener-results-body .scr-empty-actions button')?.dataset.aioScreenerArg || ''
      }));
      if (!/검색 결과 0/.test(empty.line) || !/조건 통과 \d+/.test(empty.line)) fail(viewport.id, `v61.04 an empty search's table line must name the search result and the pass count together: ${JSON.stringify(empty)}`);
      if (empty.first !== 'scr-text-search') fail(viewport.id, `v61.04 the nearest action under an empty search must clear the search alone: ${JSON.stringify(empty)}`);
      const reset = page.locator('#screener-results-body [data-aio-screener-action="reset-all-preview"]');
      if (await reset.count()) {
        await reset.click();
        await page.waitForFunction(() => document.querySelector('#screener-results-body .scr-reset-preview'), null, { timeout: 5000 }).catch(() => {});
        const preview = await page.evaluate(() => {
          const box = document.querySelector('#screener-results-body .scr-reset-preview');
          return { listed: /검색어/.test(box?.textContent || ''), focusInside: !!box?.contains(document.activeElement), search: document.getElementById('scr-text-search').value, actions: [...document.querySelectorAll('#screener-results-body .scr-empty-actions > *')].map((node) => node.textContent).join('|'), focus: document.activeElement?.textContent?.slice(0, 30) };
        });
        if (!preview.listed || !preview.focusInside || !preview.search) fail(viewport.id, `v61.04 조건 모두 지우기 must list what it changes, take focus to its confirm and change nothing yet: ${JSON.stringify(preview)}`);
        const cancel = page.locator('#screener-results-body .scr-reset-preview [data-aio-screener-action="reset-all-cancel"]');
        if (await cancel.count()) await cancel.click();
      } else fail(viewport.id, 'v61.04 an empty search offers no 조건 모두 지우기 with its list of changes');
      await page.locator('#screener-results-body .scr-empty-actions [data-aio-screener-arg="scr-text-search"]').click();
      const after = await page.evaluate(() => ({ search: document.getElementById('scr-text-search').value, sector: document.getElementById('scr-sector').value, market: document.getElementById('scr-listing-market').value, focus: document.activeElement?.id }));
      if (after.search || after.sector !== scope.sector || after.market !== scope.market || after.focus !== 'scr-text-search') fail(viewport.id, `v61.04 검색어만 지우기 must clear the search alone and return focus to it: before ${JSON.stringify(scope)} after ${JSON.stringify(after)}`);
      await page.selectOption('#scr-sector', { index: 0 });
      await page.waitForFunction(() => document.querySelectorAll('#screener-results-body [data-aio-screener-ticker]').length > 0, null, { timeout: 10000 });
    }

    // Escape on the evidence sheet (phone) and the inspector (desktop) after a pointer click: an explanation card of the
    // page behind closes with the opening, one Escape returns to the row of the same symbol, and a card opened inside
    // the sheet closes before the sheet. The close button returns to the same row.
    if (viewport.id !== 'tablet') {
      const row = page.locator('#screener-results-body tr[data-aio-screener-ticker]').nth(2);
      const symbol = await row.getAttribute('data-aio-screener-ticker');
      const layerState = () => page.evaluate(() => ({
        drawerHidden: document.getElementById('scr-why-drawer')?.hidden !== false,
        card: document.getElementById('aio-basis-card')?.hidden === false,
        rowSymbol: document.activeElement?.closest?.('[data-aio-screener-ticker]')?.dataset.aioScreenerTicker || null,
        focus: `${document.activeElement?.tagName}#${document.activeElement?.id || ''}`
      }));
      const titled = row.locator('[data-basis], [title]').first();
      if (await titled.count()) await titled.hover();
      await row.locator('td').nth(1).click();
      await page.waitForFunction(() => document.getElementById('scr-why-drawer')?.hidden === false, null, { timeout: 10000 }).catch(() => {});
      const opened = await layerState();
      if (opened.drawerHidden) fail(viewport.id, `v61.04 a click on ${symbol} did not open its evidence`);
      if (viewport.id === 'phone' && opened.card) fail(viewport.id, 'v61.04 the evidence sheet opened with a background explanation card still on screen');
      await page.keyboard.press('Escape');
      const closed = await layerState();
      if (!closed.drawerHidden || closed.rowSymbol !== symbol || closed.card) fail(viewport.id, `v61.04 one Escape must close the evidence and return focus to the ${symbol} row: ${JSON.stringify(closed)}`);
      if (viewport.id === 'phone') {
        await row.locator('td').nth(1).click();
        await page.waitForFunction(() => document.getElementById('scr-why-drawer')?.hidden === false, null, { timeout: 10000 }).catch(() => {});
        const inner = page.locator('#scr-why-drawer [data-basis], #scr-why-drawer [title]').first();
        if (await inner.count()) {
          await inner.hover();
          await page.waitForFunction(() => document.getElementById('aio-basis-card')?.hidden === false, null, { timeout: 3000 }).catch(() => {});
          if ((await layerState()).card) {
            await page.keyboard.press('Escape');
            const first = await layerState();
            if (first.card || first.drawerHidden) fail(viewport.id, `v61.04 the first Escape must close the card opened inside the sheet and keep the sheet: ${JSON.stringify(first)}`);
            await page.keyboard.press('Escape');
            const second = await layerState();
            if (!second.drawerHidden || second.rowSymbol !== symbol) fail(viewport.id, `v61.04 the second Escape must close the sheet back to the ${symbol} row: ${JSON.stringify(second)}`);
          } else await page.keyboard.press('Escape');
        } else await page.keyboard.press('Escape');
      }
      await row.locator('td').nth(1).click();
      await page.waitForFunction(() => document.getElementById('scr-why-drawer')?.hidden === false, null, { timeout: 10000 }).catch(() => {});
      await page.locator('#scr-why-drawer .scr-why-close').click();
      const viaButton = await layerState();
      if (!viaButton.drawerHidden || viaButton.rowSymbol !== symbol) fail(viewport.id, `v61.04 the close button must return focus to the ${symbol} row: ${JSON.stringify(viaButton)}`);
    }

    if (pageErrors.length) fail(viewport.id, `page errors: ${pageErrors.slice(0, 3).join(' | ')}`);
    console.log(`[screener-controls] ${viewport.id}: ${top.length} top-level controls (${top.map((item) => item.id || item.tag).join(', ')})`);
    await context.close();
  }
} finally {
  await closeAll({ browser, server });
}

if (failures.length) {
  console.error('Screener controls contract failed:');
  for (const failure of failures) console.error(` - ${failure}`);
  process.exit(1);
}
console.log(`Screener controls contract OK: <= ${MAX_TOP_LEVEL_CONTROLS} top-level controls, developer drawer only in 개발자 모드, / and Escape keys, at ${viewports.length} viewports.`);
