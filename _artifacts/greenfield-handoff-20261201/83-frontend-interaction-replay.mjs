import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const [root, output] = process.argv.slice(2);
if (!root || !output) throw new Error('Provide a pinned code snapshot and output JSON path.');
const { startLocalServer, closeAll } = await import(pathToFileURL(resolve(root, 'scripts/lib/browser-gate.mjs')).href);
const clock = '2026-12-02T05:52:00Z';
const runs = [];
let server;
let browser;
try {
  server = await startLocalServer(0, { label: 'frontend-interactions', env: { AIO_BROWSER_CLOCK_AT: clock } });
  const origin = `http://127.0.0.1:${server.port}`;
  browser = await chromium.launch();
  for (const settings of [{ name: 'desktop', width: 1440, height: 900 }, { name: 'tablet', width: 820, height: 1180, mobile: true }, { name: 'phone', width: 390, height: 844, mobile: true }]) {
    const cases = [];
    const exceptions = [];
    const localErrors = [];
    const context = await browser.newContext({ viewport: { width: settings.width, height: settings.height }, locale: 'ko-KR',
      hasTouch: Boolean(settings.mobile), isMobile: Boolean(settings.mobile), reducedMotion: 'reduce', serviceWorkers: 'block' });
    await context.route((url) => url.origin !== origin, (route) => route.abort());
    await context.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
    const page = await context.newPage();
    page.on('pageerror', (error) => exceptions.push(error.message));
    page.on('response', (response) => { if (response.url().startsWith(origin) && response.status() >= 400) localErrors.push([response.status(), new URL(response.url()).pathname]); });
    const save = async (id, operation) => {
      try { cases.push({ id, ...await operation() }); }
      catch (error) { cases.push({ id, observed: false, error: error.message.split('\n')[0] }); }
    };
    const focus = () => page.evaluate(() => {
      const node = document.activeElement;
      if (!node) return null;
      const s = getComputedStyle(node);
      const r = node.getBoundingClientRect();
      const target = r.width && r.height ? document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2) : null;
      return { id: node.id || null, tag: node.tagName, role: node.getAttribute('role'), text: (node.textContent || '').trim().slice(0, 55), outline: `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}`,
        inViewport: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, centerReceivesPointer: Boolean(target && (target === node || node.contains(target))) };
    });
    const open = async (route = 'home') => {
      await page.goto(`${origin}/index.html#${route}`, { waitUntil: 'domcontentloaded', timeout: 20000 });
      await page.waitForFunction(() => typeof window.AIO_ARCH?.navigate === 'function', null, { timeout: 18000 });
    };
    const menu = page.locator('#sidebar-toggle-btn');
    const sidebar = page.locator('.sidebar').first();
    const ai = page.locator('#ai-panel');
    const command = page.locator('#aio-command-search');
    const field = page.locator('#aio-command-input');
    const glossary = page.locator('#glossary-modal');
    const search = page.locator('#topbar-search-btn');

    await open();
    await save('skip', async () => {
      const boot = await focus();
      await page.keyboard.press('Tab');
      const first = await focus();
      const link = page.locator('.skip-link');
      const href = await link.getAttribute('href');
      let backwards = 0;
      const isFocused = () => link.evaluate((el) => el === document.activeElement);
      while (!await isFocused() && backwards < 35) { await page.keyboard.press('Shift+Tab'); backwards++; }
      const reachable = await isFocused();
      const before = await focus();
      if (reachable) await page.keyboard.press('Enter');
      const after = await focus();
      return { observed: reachable && after?.id === 'main-content', boot, first, href, backwards, reachable, before, after };
    });

    await save('command-cycle-empty-and-return', async () => {
      await search.click({ timeout: 9000 });
      await command.waitFor({ state: 'visible', timeout: 9000 });
      const initialFocus = await focus();
      const focusRun = [];
      for (let i = 0; i < 9; i++) {
        await page.keyboard.press('Tab');
        focusRun.push(await command.evaluate((el) => el.contains(document.activeElement)));
      }
      await page.locator('[data-cmd-scope="screen"]').click();
      await field.fill('걸리지않는검색어검증');
      await command.getByText('검색 결과가 없습니다.', { exact: false }).waitFor({ timeout: 8000 });
      const emptyText = await command.locator('.aio-cmd__slot').allTextContents();
      const liveEmpty = await page.locator('#aio-command-status').textContent();
      await page.keyboard.press('Escape');
      await command.waitFor({ state: 'hidden', timeout: 8000 });
      const returned = await focus();
      return { observed: initialFocus.id === 'aio-command-input' && focusRun.every(Boolean) && returned.id === 'topbar-search-btn', initialFocus, focusRun, returned, emptyText, liveEmpty };
    });

    await save('drawer-and-layer-order', async () => {
      await open();
      if (settings.mobile) {
        await menu.click({ timeout: 8000 });
        await page.waitForFunction(() => document.body.classList.contains('aio-navigation-open'));
      }
      const drawer = { opened: await menu.getAttribute('aria-expanded'), label: await sidebar.getAttribute('aria-label'), role: await sidebar.getAttribute('role'),
        mainInert: await page.locator('#main-content').evaluate((e) => e.inert), focus: await focus() };
      await sidebar.locator('[data-action="openGlossary"]').click({ timeout: 8000 });
      await glossary.waitFor({ state: 'visible', timeout: 9000 });
      await page.locator('#glossary-search-open').click({ timeout: 8000 });
      await command.waitFor({ state: 'visible', timeout: 8000 });
      const nested = await focus();
      await page.keyboard.press('Escape');
      await command.waitFor({ state: 'hidden', timeout: 8000 });
      const firstEsc = { glossary: await glossary.isVisible(), focus: await focus() };
      await page.keyboard.press('Escape');
      await glossary.waitFor({ state: 'hidden', timeout: 8000 });
      const secondEsc = await focus();
      return { observed: nested.id === 'aio-command-input' && firstEsc.glossary && firstEsc.focus.id === 'glossary-search-open', drawer, nested, firstEsc, secondEsc };
    });

    await save('ai-open-type-close', async () => {
      await open();
      await page.locator('#topbar-ai-btn').click({ timeout: 8000 });
      await page.waitForFunction(() => document.querySelector('#ai-panel')?.getAttribute('aria-hidden') === 'false', null, { timeout: 8000 });
      const input = page.locator('#ai-panel-inp');
      await input.fill('자료 날짜를 어떻게 읽나요');
      const typed = await input.inputValue();
      const layout = await ai.evaluate((panel) => {
        const input = panel.querySelector('#ai-panel-inp');
        const r = input.getBoundingClientRect();
        return { role: panel.getAttribute('role'), modal: panel.getAttribute('aria-modal'), inert: Boolean(document.querySelector('.app')?.inert),
          inputFont: getComputedStyle(input).fontSize, inputBottom: r.bottom, viewportHeight: visualViewport.height, inputTop: r.top };
      });
      await page.keyboard.press('Escape');
      await page.waitForFunction(() => document.querySelector('#ai-panel')?.getAttribute('aria-hidden') === 'true', null, { timeout: 9000 });
      const returned = await focus();
      return { observed: typed.length > 0 && returned.id === 'topbar-ai-btn', layout, returned };
    });

    await save('search-navigation-and-back', async () => {
      await open();
      await search.click({ timeout: 8000 });
      await page.locator('[data-cmd-scope="screen"]').click({ timeout: 8000 });
      await field.fill('스크리너');
      await command.getByRole('option', { name: '스크리너', exact: true }).waitFor({ timeout: 9000 });
      const selected = await field.getAttribute('aria-activedescendant');
      await field.press('Enter');
      await page.locator('#page-screener.active').waitFor({ timeout: 10000 });
      const landed = { hash: new URL(page.url()).hash, focus: await focus() };
      const table = page.locator('#scr-text-search');
      const isVisible = await table.isVisible();
      if (isVisible) await page.keyboard.press('/');
      const slash = await focus();
      await page.goBack({ waitUntil: 'domcontentloaded', timeout: 8000 });
      await page.locator('#page-home.active').waitFor({ timeout: 8000 });
      return { observed: Boolean(selected && landed.hash.startsWith('#screener') && (!isVisible || slash.id === 'scr-text-search')), selected, landed, isVisible, slash, backHash: new URL(page.url()).hash };
    });

    runs.push({ settings, cases, exceptions, localErrors: [...new Map(localErrors.map((entry) => [JSON.stringify(entry), entry])).values()] });
    await context.close();
  }
} finally {
  writeFileSync(output, `${JSON.stringify({ baseline: 'e4a17715db36dc9db2528dcdc3b3509af013ee09', clock, runs }, null, 2)}\n`);
  await closeAll({ browser, server });
}
