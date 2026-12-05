import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const [snapshotDir, output] = process.argv.slice(2);
if (!snapshotDir) throw new Error('Supply a pinned Git archive.');
const baseline = 'e4a17715db36dc9db2528dcdc3b3509af013ee09';
const { startLocalServer, closeAll } = await import(pathToFileURL(resolve(snapshotDir, 'scripts/lib/browser-gate.mjs')).href);
const clock = '2026-12-02T05:52:00Z';
let browser;
let server;
try {
  server = await startLocalServer(0, { label: 'sec-filing-audit', env: { AIO_BROWSER_CLOCK_AT: clock } });
  const origin = `http://127.0.0.1:${server.port}`;
  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' });
  await context.route((url) => url.origin !== origin, (route) => route.abort());
  await context.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.clock.setFixedTime(new Date(clock));
  await page.goto(`${origin}/index.html#masters`, { waitUntil: 'domcontentloaded', timeout: 25000 });
  const host = page.locator('#page-masters');
  const select = (id) => host.locator(`.rl-nav [data-masters-action="select-manager"][data-masters-value="${id}"]`).click({ timeout: 15000 });
  const filingsTab = host.locator('[data-masters-action="view"][data-masters-value="filings"]');
  const observations = [];
  const matchedManagers = [
    { id: 'citigroup', accession: '0002100119-26-000307', expectedReporter: 'Vanguard Capital Management' },
    { id: 'blackrock-inc', accession: '0002012383-26-003981', expectedReporter: 'BlackRock' }
  ];
  for (const expected of matchedManagers) {
    await select(expected.id);
    await filingsTab.click({ timeout: 15000 });
    const event = host.locator('.masters-ownership-item').filter({ has: page.locator(`a[href*="${expected.accession}"]`) });
    await event.waitFor({ timeout: 15000 });
    const rendered = (await event.textContent()).trim();
    observations.push({ area: 'ownership event', ...expected, rendered, showsReporter: rendered.includes(expected.expectedReporter), sourceLink: await event.locator('a').getAttribute('href') });
  }

  for (const id of ['t-rowe-price', 'duquesne-family-office', 'baupost-group']) {
    await select(id);
    const metrics = host.locator('.masters-metric');
    await metrics.first().waitFor({ timeout: 10000 });
    observations.push({ area: 'scaled filing value', id, metrics: await metrics.allTextContents() });
  }
  const result = { baseline, clock, viewport: { width: 1440, height: 900 }, runtimeErrors: errors, observations };
  if (output) writeFileSync(output, `${JSON.stringify(result, null, 2)}\n`);
  console.log(JSON.stringify(result, null, 2));
} finally {
  await closeAll({ browser, server });
}
