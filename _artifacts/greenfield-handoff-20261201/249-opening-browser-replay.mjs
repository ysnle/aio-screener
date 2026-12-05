import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = resolve(process.argv[2] ?? '.cache/greenfield-earnings-ed0165ab');
const output = process.argv[3] ?? fileURLToPath(new URL('./250-opening-browser-results.json', import.meta.url));
const fixtures = [
  { date: '2026-04-06', clock: '2026-04-06T23:45:00Z', route: 'signal' },
  { date: '2026-08-24', clock: '2026-08-24T23:45:00Z', route: 'home' },
  { date: '2026-10-13', clock: '2026-10-13T23:55:00Z', route: 'home' },
];
const [historySource, macroSource] = await Promise.all(['history.json', 'macro-history.json'].map((path) => readFile(join(root, 'public-data', path))));
const history = JSON.parse(historySource);
const macro = JSON.parse(macroSource);
const recordHash = (buffer) => createHash('sha256').update(buffer).digest('hex');
const files = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const server = createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  const path = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  if (!/^[\w./-]+$/.test(path) || path.split('/').includes('..')) { res.writeHead(400).end(); return; }
  try {
    const content = await readFile(join(root, path));
    res.writeHead(200, { 'content-type': files[extname(path)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(content);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((ready, reject) => server.once('error', reject).listen(0, '127.0.0.1', ready));
const origin = `http://127.0.0.1:${server.address().port}`;
const report = { archive: 'ed0165ab080dfca4b757ebff5ba984bd95509b9a',
  relevantFilesAlsoAt: '39e1b15fa3c72483fbf0fe6a3bd56e86754ee5b1',
  sourceHashes: { history: recordHash(historySource), macro: recordHash(macroSource) }, cases: [] };
const withheld = new Set(['market-day.json', 'event-briefs.json', 'data.json', 'after-hours.json', 'market-snapshot.json']);
let browser;
try {
  browser = await chromium.launch();
  for (const viewport of [{ width: 1440, height: 950 }, { width: 390, height: 844 }]) {
    for (const fixture of fixtures) {
      const dayHistory = { ...history, rows: history.rows.filter(({ date }) => date <= fixture.date) };
      const dayMacro = { ...macro, series: Object.fromEntries(Object.entries(macro.series).map(([key, spec]) => [key, {
        ...spec, observations: (spec.observations ?? []).filter(([date]) => date <= fixture.date),
      }])) };
      const view = { viewport, ...fixture, size: dayHistory.rows.length, errors: [], requests: [] };
      report.cases.push(view);
      const context = await browser.newContext({ viewport, locale: 'ko-KR', hasTouch: viewport.width < 500, serviceWorkers: 'block' });
      await context.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
      await context.route('**/*', async (route) => {
        if (!route.request().url().startsWith(`${origin}/`)) return route.abort();
        const name = new URL(route.request().url()).pathname.split('/').at(-1);
        const fixtureData = name === 'history.json' ? dayHistory : name === 'macro-history.json' ? dayMacro : null;
        if (fixtureData) {
          view.requests.push({ name, status: 200 });
          return route.fulfill({ json: fixtureData });
        }
        if (withheld.has(name)) return route.fulfill({ status: 404, json: { state: 'historical-replay' } });
        return route.continue();
      });
      const page = await context.newPage();
      page.on('pageerror', (error) => view.errors.push(error.message));
      await page.clock.setFixedTime(new Date(fixture.clock));
      await page.goto(`${origin}/index.html#${fixture.route}`, { waitUntil: 'domcontentloaded', timeout: 35000 });
      await page.waitForFunction((date) => window._aioHistory?.at(-1)?.date === date && window._aioMacroHistory?.series, fixture.date, { timeout: 25000 });
      await page.locator(fixture.route === 'signal' ? '#page-signal' : '#page-home').waitFor({ timeout: 15000 });
      view.ai = await page.evaluate(async (date) => {
        const { marketOpeningFor, buildMarketFlow } = await import('/src/ai/context/market-flow.js');
        const { buildMarketOpening } = await import('/src/domain/market/story/market-story.js');
        const { buildMarketRegime } = await import('/src/domain/briefing/market-read.js');
        const bound = marketOpeningFor(window);
        const input = { history: window._aioHistory, macroHistory: window._aioMacroHistory, now: Date.now() };
        const opening = buildMarketOpening({ ...input, through: date, regime: buildMarketRegime(input) });
        const lines = (read) => buildMarketFlow({ opening: read }).text.split('\n')
          .filter((line) => /저점 뒤 오른 폭|반등의 다른 시장 항목|^- 한국: 코스피/.test(line));
        return { boundDate: bound.asOf, bound: lines(bound), explicitDate: opening.asOf, explicit: lines(opening) };
      }, fixture.date);
      const panel = page.locator(fixture.route === 'signal' ? '.opening-cross[data-part="cross"]' : '#home-korea-title');
      await panel.waitFor({ state: fixture.route === 'signal' ? 'attached' : 'visible', timeout: 15000 }).catch(() => null);
      if (await panel.count()) {
        view.screen = await panel.evaluate((node, route) => {
          const fold = node.closest('details');
          const region = route === 'signal' ? node : node.parentElement;
          return {
            visible: region.getClientRects().length !== 0, fold: fold?.querySelector('summary')?.textContent ?? null, wasOpen: fold?.open ?? null,
            text: region.textContent.replace(/\s+/g, ' ').trim(),
            checks: [...region.querySelectorAll('[data-check]')].map((row) => [row.dataset.check, row.textContent.replace(/\s+/g, ' ').trim()]),
          };
        }, fixture.route);
        if (view.screen.fold && !view.screen.wasOpen) {
          const summary = panel.locator('xpath=ancestor::details[1]').locator(':scope > summary');
          await summary.focus();
          await summary.press('Enter');
          view.screen.openedByKeyboard = await panel.isVisible();
        }
      }
      await context.close();
    }
  }
  await writeFile(output, `${JSON.stringify(report, null, 2)}\n`);
  for (const item of report.cases) {
    assert.deepEqual(item.errors, []);
    assert.equal(item.ai.explicitDate, item.date);
    if (item.date === '2026-04-06') {
      assert.equal(item.screen?.checks.length, 6);
      assert.equal(item.screen?.openedByKeyboard, true);
      assert.ok(item.ai.explicit.some((line) => /346bp.*305bp/.test(line)));
    }
    if (item.date === '2026-08-24') assert.ok(item.ai.bound.some((line) => /20\.8% 중 55%/.test(line)));
    if (item.date === '2026-10-13') {
      assert.match(item.screen?.text || '', /한국장, 10\/13 마감.*6,035\.35.*-5\.46%/);
      assert.doesNotMatch(item.screen.text, /원\/달러 -0\.1%/);
      assert.ok(item.ai.bound.some((line) => /원\/달러 -0\.1%/.test(line)));
    }
  }
  console.log(JSON.stringify({ cases: report.cases.length, archive: report.archive }));
} finally {
  await browser?.close();
  await new Promise((done) => server.close(done));
}
