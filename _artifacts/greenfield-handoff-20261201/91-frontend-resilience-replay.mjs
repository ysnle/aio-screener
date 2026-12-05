import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const [root, output] = process.argv.slice(2);
if (!root || !output) throw new Error('Provide a pinned code snapshot and output JSON path.');
const { startLocalServer, closeAll } = await import(pathToFileURL(resolve(root, 'scripts/lib/browser-gate.mjs')).href);
const clock = '2026-12-02T05:52:00Z';
let browser;
let server;
const cases = [];
const save = async (id, test) => {
  try { cases.push({ id, ...await test() }); }
  catch (error) { cases.push({ id, error: error.message.split('\n')[0] }); }
};
try {
  server = await startLocalServer(0, { label: 'frontend-resilience', env: { AIO_BROWSER_CLOCK_AT: clock } });
  const origin = `http://127.0.0.1:${server.port}`;
  browser = await chromium.launch();
  for (const scheme of ['light', 'dark']) {
    const context = await browser.newContext({ viewport: { width: 320, height: 740 }, hasTouch: true, isMobile: true,
      deviceScaleFactor: 1, colorScheme: scheme, locale: 'ko-KR', serviceWorkers: 'block' });
    await context.route((url) => url.origin !== origin, (route) => route.abort());
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await save(`fallback-${scheme}`, async () => {
      await page.goto(`${origin}/offline.html?audit=recover#charts`, { waitUntil: 'domcontentloaded', timeout: 12000 });
      const retry = page.locator('#retry');
      const buttonHeight = (await retry.boundingBox()).height;
      await page.keyboard.press('Tab');
      const focus = await retry.evaluate((button) => button === document.activeElement);
      const address = page.url();
      const [navigation] = await Promise.all([
        page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 7000 }), page.keyboard.press('Enter')
      ]);
      const offline = { title: await page.locator('h1').innerText(), addressPreserved: page.url() === address,
        documentWidth: await page.locator('html').evaluate((el) => el.scrollWidth), status: navigation?.status(), buttonHeight, focus };
      await page.goto(`${origin}/404.html`, { waitUntil: 'domcontentloaded', timeout: 10000 });
      const link = page.locator('main a');
      await page.keyboard.press('Tab');
      return { offline, notFound: { title: await page.locator('h1').innerText(), homeHref: await link.getAttribute('href'), robots: await page.locator('meta[name=robots]').getAttribute('content'),
        focused: await link.evaluate((node) => node === document.activeElement), documentWidth: await page.locator('html').evaluate((el) => el.scrollWidth) }, errors };
    });
    await context.close();
  }

  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, locale: 'ko-KR', serviceWorkers: 'block' });
  await context.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
  let allow = false;
  const attempts = [];
  await context.route((url) => url.origin !== origin, (route) => route.abort());
  await context.route(/\/public-data\/history\.json(?:\?.*)?$/, (route) => {
    attempts.push({ allowed: allow, kind: route.request().resourceType() });
    return allow ? route.continue() : route.fulfill({ status: 503, contentType: 'application/json', body: '{}' });
  });
  const page = await context.newPage();
  await save('public-history-failure-and-retry', async () => {
    await page.goto(`${origin}/index.html#charts`, { waitUntil: 'domcontentloaded', timeout: 20000 });
    const alert = page.locator('#aio-load-failure');
    const retry = alert.getByRole('button', { name: '다시 시도' });
    await retry.waitFor({ timeout: 22000 });
    let moves = 0;
    while (!await retry.evaluate((el) => el === document.activeElement) && moves < 30) {
      await page.keyboard.press('Shift+Tab');
      moves++;
    }
    const focused = await retry.evaluate((el) => el === document.activeElement);
    const before = { role: await alert.getAttribute('role'), text: await alert.innerText(), chartCards: await page.locator('#charts-index-grid [data-index]').count(),
      read: await page.locator('#charts-basis').innerText(), address: new URL(page.url()).hash, keyboardReachable: focused, moves };
    allow = true;
    if (focused) await page.keyboard.press('Enter'); else await retry.click();
    await page.locator('#charts-index-grid [data-index] :is(svg,canvas)').first().waitFor({ state: 'attached', timeout: 20000 });
    await alert.waitFor({ state: 'hidden', timeout: 12000 });
    return { before, action: focused ? 'keyboard Enter' : 'pointer click', after: { address: new URL(page.url()).hash, chartCards: await page.locator('#charts-index-grid [data-index]').count(),
      basis: await page.locator('#charts-basis').innerText(), active: await page.locator('.page.active').getAttribute('id'),
      focus: await page.evaluate(() => ({ id: document.activeElement?.id, tag: document.activeElement?.tagName })) }, attempts };
  });
  await context.close();
} finally {
  writeFileSync(output, `${JSON.stringify({ baseline: 'e4a17715db36dc9db2528dcdc3b3509af013ee09', clock, cases }, null, 2)}\n`);
  await closeAll({ browser, server });
}
