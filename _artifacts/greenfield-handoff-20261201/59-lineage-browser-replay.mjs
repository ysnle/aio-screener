import { readFileSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { chromium } from 'playwright';
import { closeAll, startLocalServer } from '../scripts/lib/browser-gate.mjs';

const source = 'e4a17715db36dc9db2528dcdc3b3509af013ee09';
const [output] = process.argv.slice(2);
const staticArtifact = (path) => JSON.parse(readFileSync(new URL(`../public-data/${path}.json`, import.meta.url), 'utf8'));
const clock = '2026-12-01T12:52:00Z';
const cases = [];
const errors = [];
function check(id, unit, expected, actual) {
  cases.push({ id, unit, expected, actual, match: isDeepStrictEqual(expected, actual) });
}
let server, browser;
try {
  server = await startLocalServer(0, { label: 'lineage-audit', env: { AIO_BROWSER_CLOCK_AT: clock } });
  const origin = `http://127.0.0.1:${server.port}`;
  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'ko-KR' });
  await context.route((url) => url.origin !== origin, (route) => route.abort());
  await context.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
  const page = await context.newPage();
  page.on('pageerror', (err) => errors.push(err.message));
  await page.goto(`${origin}/index.html#briefing`, { waitUntil: 'domcontentloaded', timeout: 25000 });
  const briefing = '#briefing-day';
  await page.locator(`${briefing} .br-timeline__item`).first().waitFor({ timeout: 17000 });
  const rendered = await page.locator(briefing).evaluate((host) => ({
    generated: window._aioMarketDay?.generatedAt || null,
    session: window._aioMarketDay?.sessions?.us || null,
    storyCount: host.querySelectorAll('.br-timeline__item').length,
    storyIds: [...host.querySelectorAll('[data-story]')].map((row) => row.dataset.story),
    opening: host.querySelector('#briefing-day-opening')?.textContent.trim() || '',
    reports: [...host.querySelectorAll('.br-timeline__report, .briefing-day-evidence li')].map((row) => ({
      text: row.textContent.trim(), original: row.title || null, hasLink: Boolean(row.closest('a[href]') || row.querySelector('a[href]'))
    }))
  }));
  const ledger = staticArtifact('market-day');
  const ledgerById = new Map(ledger.facts.map((row) => [row.id, row]));
  check('DOM-01', 'normal briefing opening derives from the intended artifact and has material stories', [ledger.generatedAt, ledger.sessions.us, true, true], [rendered.generated, rendered.session, rendered.storyCount > 0, rendered.opening.length > 0]);
  check('DOM-02', 'rendered story seeds resolve to published market-day IDs', [], rendered.storyIds.filter((id) => !ledgerById.has(id.replace(/^story:/, ''))));
  const reportRows = rendered.reports.map((row) => {
    const matching = ledger.facts.filter((fact) => fact.kind === 'headline' && (fact.title === row.original || (fact.titleKo || fact.title) === row.text.replace(/^관련 보도:\s*/, '')));
    return { ...row, sourceFactIds: matching.map((fact) => fact.id), ledgerHadLink: matching.some((fact) => fact.src?.link) };
  });
  check('DOM-03', 'shown report titles preserve an actionable source when their fact had one', [], reportRows.filter((row) => row.ledgerHadLink && !row.hasLink).map((row) => row.sourceFactIds[0]));

  await page.waitForFunction(() => typeof window.AIO?.loadChat === 'function', null, { timeout: 15000 });
  await page.evaluate(() => window.AIO.loadChat());
  const chat = await page.evaluate(async () => {
    const story = await import('/src/ui/components/market-story.js');
    const { openingContextLines } = await import('/src/ai/context/opening-context.js');
    const model = story.readMarketOpening(window, null, () => {});
    const lines = openingContextLines(model);
    const packet = window.AIO.composeLeanPrompt({ screenTitle: '브리핑', tickers: ['NVDA'] });
    return { available: model.available, asOf: model.asOf, catalystIds: model.catalysts?.map((row) => row.id) || [],
      selected: lines.find((line) => model.catalysts?.some((row) => line.includes(row.title))) || '',
      catalystLineInRequest: lines.filter((line) => model.catalysts?.some((row) => line.includes(row.title))).every((line) => packet.prompt.includes(line)),
      typedIdsInRequest: model.catalysts?.length > 0 && model.catalysts.every((row) => packet.prompt.includes(row.id)),
      outputChars: packet.prompt.length };
  });
  check('DOM-04', 'opening and provider prompt carry the same catalyst text', [true, true, true], [chat.available, chat.catalystIds.length > 0, chat.catalystLineInRequest]);
  check('DOM-05', 'request prompt links each cited catalyst to the frozen fact ID', true, chat.typedIdsInRequest);

  await page.evaluate(() => window.AIO_ARCH.navigate('principles'));
  await page.locator('#page-principles [data-principles-action="group"][data-principles-value="lesson"]').click({ timeout: 15000 });
  await page.locator('#page-principles [data-principles-action="select-lesson"][data-principles-value="D6"]').click({ timeout: 18000 });
  const article = page.locator('#page-principles [data-principles-lesson-id="D6"]');
  const basis = article.locator('details').filter({ hasText: '근거와 가정 보기' }).first();
  await basis.locator('summary').click({ timeout: 12000 });
  const basisLinks = await basis.locator('a[href]').evaluateAll((nodes) => nodes.map((node) => ({ text: node.textContent.trim(), href: node.href })));
  const lessonLibrary = staticArtifact('principles/lesson-library');
  const desired = lessonLibrary.lessons.find((row) => row.id === 'D6').sourceIds.map((id) => lessonLibrary.sources.find((row) => row.id === id).url);
  check('DOM-06', 'actual knowledge lesson renders the source URLs named by the catalog', desired, basisLinks.map((row) => row.href));
  check('DOM-07', 'briefing and principles use their normal screens without unhandled exceptions', [], errors);
  const result = { source, clock, cases, rendered: { ...rendered, reports: reportRows }, chat, basisLinks,
    totals: { cases: cases.length, match: cases.filter((row) => row.match).length, differing: cases.filter((row) => !row.match).length } };
  if (output) writeFileSync(output, JSON.stringify(result, null, 2) + '\n');
  console.log(JSON.stringify({ totals: result.totals, differences: cases.filter((row) => !row.match), sources: basisLinks.length, reports: reportRows.length }, null, 2));
} finally { await closeAll({ browser, server }); }
