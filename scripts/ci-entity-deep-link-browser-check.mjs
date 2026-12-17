#!/usr/bin/env node
// v59.70 (ui-states follow-up, 2026-11-04): a 종목 deep link opens that company on that tab. #technical/AAPL opened the
// 차트 page with the 오늘 hub tabs (요약 · 브리핑 · 뉴스) and no chart: resolveInitialRoute (src/app/bootstrap.js) cut the
// boot route only at '?', so 'technical/AAPL' was not a route and the shell booted on home while the router's own
// parser (parseRouteDeepLink) opened the page. Every 종목 tab route × the path form (#route/SYM) and the query form
// (#route?sym=SYM) × two symbols: the active page is that route, the selected hub tab is that route's tab, the hub line
// (or, on 개요, the summary) names the symbol, and the address ends canonical. Old chart addresses (#technical/SYM) open
// the symbol in the 기술적 분석 analysis slot and settle on #charts?sym=SYM. Local server, external requests aborted.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { closeAll, startLocalServer, freePort } from './lib/browser-gate.mjs';
import { ROUTE_HUBS } from '../src/ui/navigation/route-hubs.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const port = (Number(process.env.CI_ENTITY_DEEP_LINK_PORT) || await freePort());
const base = `http://127.0.0.1:${port}`;
const out = resolve(root, '_artifacts/entity-deep-link');
mkdirSync(out, { recursive: true });

const stockHub = ROUTE_HUBS.find((hub) => hub.routes.some((route) => route.id === 'ticker'));
if (!stockHub) throw new Error('v59.70 entity deep link: no ROUTE_HUBS entry holds the ticker route');
const cases = [];
for (const route of stockHub.routes) {
  for (const sym of ['AAPL', 'MSFT']) for (const form of ['path', 'query']) cases.push({ route: route.id, tab: route.label, sym, form, hash: form === 'path' ? `#${route.id}/${sym}` : `#${route.id}?sym=${sym}` });
}
const tickerTab = stockHub.routes.find((route) => route.id === 'ticker');
// The retired 메모 view's address still opens the company and settles on the plain address; the notes are one tab away,
// on 쟁점과 전망 (round 14-5; they were a section of 개요 from 2026-11-19).
cases.push({ route: 'ticker', tab: tickerTab.label, sym: 'NVDA', form: 'path', memo: true, hash: '#ticker/NVDA?view=memo' });
// 쟁점과 전망 is a view of the ticker page shown as a hub tab; its address opens it, keeps it,
// and 개요's sections are off the face there.
cases.push({ route: 'ticker', tab: '쟁점과 전망', sym: 'NVDA', form: 'query', view: 'outlook', hash: '#ticker?sym=NVDA&view=outlook' });

const failures = [];
const results = [];
let server, browser;
try {
  server = await startLocalServer(port, { label: 'entity-deep-link/server' });
  browser = await chromium.launch({ headless: true });
  for (const item of cases) {
    // A fresh context per link: the address alone must carry the subject (no saved subject from the previous case).
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, serviceWorkers: 'block' });
    await context.addInitScript(() => { try { localStorage.setItem('aio_disclaimer_ack_v1', '1'); } catch (_) {} });
    await context.route('**/*', (request) => (request.request().url().startsWith(base) || request.request().url().startsWith('data:') ? request.continue() : request.abort()));
    let blockedAfterBoot = false;
    if (item.memo) await context.route('**/src/app/after-boot.js', (route) => {
      blockedAfterBoot = true;
      return route.abort();
    });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`${base}/index.html${item.hash}`, { waitUntil: 'domcontentloaded' });
    const seen = await page.waitForFunction(({ route, sym, view }) => {
      const active = document.querySelector('.page.active')?.id;
      const tab = [...document.querySelectorAll('[role=tab][aria-selected="true"]')].find((node) => node.offsetParent);
      const subject = document.querySelector('.aio-hub-subject strong')?.textContent?.trim() || '';
      const summary = document.getElementById('ticker-title')?.textContent || document.querySelector('#page-ticker h1')?.textContent || '';
      const named = route === 'ticker' ? summary.toUpperCase().includes(sym) || window._aioLastOpenedSymbol === sym : subject === sym;
      const address = view ? location.hash.includes(`view=${view}`) : !location.hash.includes('view=');
      return active === `page-${route}` && tab && named && address ? { active, tab: tab.textContent.trim(), subject, hash: location.hash } : null;
    }, item, { timeout: 15000 }).then((handle) => handle.jsonValue()).catch(() => null);
    const state = seen || await page.evaluate(() => ({
      active: document.querySelector('.page.active')?.id || null,
      tab: [...document.querySelectorAll('[role=tab][aria-selected="true"]')].find((node) => node.offsetParent)?.textContent?.trim() || null,
      tabs: [...document.querySelectorAll('[role=tab]')].filter((node) => node.offsetParent).map((node) => node.textContent.trim()),
      subject: document.querySelector('.aio-hub-subject strong')?.textContent?.trim() || null,
      hash: location.hash
    }));
    const problems = [];
    if (state.active !== `page-${item.route}`) problems.push(`active ${state.active}`);
    if (state.tab !== item.tab) problems.push(`selected tab ${state.tab} (tabs ${JSON.stringify(state.tabs || [])})`);
    if (!seen) problems.push(`symbol ${item.sym} not shown (hub line ${state.subject})`);
    const expected = new URLSearchParams(item.view ? { sym: item.sym, view: item.view } : { sym: item.sym });
    const actual = new URLSearchParams(state.hash.split('?')[1]);
    if (!state.hash.startsWith(`#${item.route}?`) || actual.size !== expected.size || [...expected].some(([key, value]) => actual.get(key) !== value)) problems.push(`address ${state.hash}`);
    if (item.memo) {
      // Round 14-5 (DESIGN §2 종목): the notes moved from 개요 to 쟁점과 전망 (개요 keeps the day, the next report and the company
      // in at most seven blocks); they sit unfolded on that view, and a draft survives the page's repaints.
      await page.locator('[role=tab]', { hasText: '쟁점과 전망' }).first().click();
      const note = page.getByRole('textbox', { name: '종목 근거 메모' });
      await note.waitFor();
      if (!await note.isVisible()) problems.push('the notes are not on the face of 쟁점과 전망');
      await note.fill('아직 저장하지 않은 NVDA 초안');
      await page.evaluate(() => document.dispatchEvent(new CustomEvent('aio:liveQuotes')));
      if (await note.inputValue() !== '아직 저장하지 않은 NVDA 초안') problems.push('a repaint dropped the unsaved draft');
      if (!blockedAfterBoot) problems.push('the after-boot request was not blocked');
    }
    if (item.view === 'outlook') {
      const outlook = await page.waitForFunction(() => {
        const shown = (id) => { const node = document.getElementById(id); return !!node && !node.hidden && getComputedStyle(node).display !== 'none'; };
        return document.querySelector('#ticker-outlook [data-company-section="outlook"]') ? { outlook: shown('ticker-outlook'), overview: shown('ticker-company'), head: shown('ticker-hero-name') } : null;
      }, null, { timeout: 20000 }).then((handle) => handle.jsonValue()).catch(() => null);
      if (!outlook?.outlook || outlook.overview || !outlook.head) problems.push(`쟁점과 전망 view ${JSON.stringify(outlook)}`);
    }
    if (errors.length) problems.push(`page errors ${errors.slice(0, 2).join(' | ')}`);
    results.push({ ...item, state, problems });
    if (problems.length) failures.push(`${item.hash}: ${problems.join('; ')}`);
    await context.close();
  }
  // Owner 2026-11-19 ("탭 없애고 연결"): the 종목 › 차트 tab is retired. An old chart address still opens that symbol,
  // now in the 기술적 분석 analysis slot, and the address settles on the charts form.
  for (const hash of ['#technical/AAPL', '#technical?sym=MSFT', '#charts?sym=NVDA']) {
    const sym = hash.match(/[A-Z]{3,}$/)[0];
    const context = await browser.newContext({ viewport: { width: 1280, height: 860 }, serviceWorkers: 'block' });
    await context.addInitScript(() => { try { localStorage.setItem('aio_disclaimer_ack_v1', '1'); } catch (_) {} });
    await context.route('**/*', (request) => (request.request().url().startsWith(base) || request.request().url().startsWith('data:') ? request.continue() : request.abort()));
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(`${base}/index.html${hash}`, { waitUntil: 'domcontentloaded' });
    const seen = await page.waitForFunction((symbol) => {
      const params = new URLSearchParams(location.hash.split('?')[1]);
      return document.querySelector('.page.active')?.id === 'page-charts'
        && document.getElementById('stock-chart-section')?.dataset.aioStockChartEntity === symbol
        && location.hash.startsWith('#charts?') && params.get('sym') === symbol;
    }, sym, { timeout: 15000 }).then(() => true).catch(() => false);
    const state = await page.evaluate(() => ({ active: document.querySelector('.page.active')?.id || null, entity: document.getElementById('stock-chart-section')?.dataset.aioStockChartEntity || null, hash: location.hash }));
    const problems = [...(seen ? [] : [`chart address did not open ${sym} on 기술적 분석: ${JSON.stringify(state)}`]), ...(errors.length ? [`page errors ${errors.slice(0, 2).join(' | ')}`] : [])];
    results.push({ route: 'charts', form: 'chart address', sym, hash, state, problems });
    if (problems.length) failures.push(`${hash}: ${problems.join('; ')}`);
    await context.close();
  }
  const fiscal = await browser.newContext({ viewport: { width: 390, height: 900 }, serviceWorkers: 'block' });
  await fiscal.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
  await fiscal.route('**/*', (route) => (route.request().url().startsWith(base) || route.request().url().startsWith('data:') ? route.continue() : route.abort()));
  const page = await fiscal.newPage();
  await page.goto(`${base}/index.html#fundamental?sym=NVDA`, { waitUntil: 'domcontentloaded' });
  await page.locator('#page-fundamental.active').waitFor();
  // Typing a company address from 재무 공시 opens it on 개요 with one history entry, keeping the other parameters.
  const historyLength = await page.evaluate(() => {
    const length = history.length;
    location.hash = '#ticker/AAPL?demo=123';
    return length;
  });
  await page.waitForFunction(() => {
    const params = new URLSearchParams(location.hash.split('?')[1]);
    return location.hash.startsWith('#ticker?') && params.get('sym') === 'AAPL' && params.get('demo') === '123'
      && window._aioLastOpenedSymbol === 'AAPL' && !!document.querySelector('#page-ticker.active');
  });
  if (await page.evaluate(() => history.length) !== historyLength + 1) failures.push('v60.21 ticker address selection added an extra history entry');
  await page.goBack();
  await page.locator('#page-fundamental.active').waitFor();
  results.push({ route: 'ticker', form: 'cold fiscal to ticker address', sym: 'AAPL', hash: new URL(page.url()).hash, problems: [] });
  // Another issuer within the same route must not inherit the previous display name.
  await page.waitForFunction(() => window._currentTickerId === 'NVDA');
  await page.evaluate(() => { window._currentTickerName = 'Prior issuer'; location.hash = '#fundamental?sym=MSFT'; });
  await page.waitForFunction(() => document.querySelector('.aio-hub-subject strong')?.textContent === 'MSFT');
  const identity = await page.evaluate(() => [window._currentTickerName, document.querySelector('.aio-hub-subject').innerText]);
  if (identity.some(value => value?.includes('Prior issuer'))) failures.push('fiscal address retained prior name: ' + identity.join(' / '));
  await fiscal.close();
} catch (error) { failures.push(error.stack || error.message); }
finally { await closeAll({ browser, server }); }

writeFileSync(resolve(out, 'report.json'), JSON.stringify({ gate: 'v59.70 entity deep link', status: failures.length ? 'FAIL' : 'PASS', results, failures }, null, 2) + '\n');
if (failures.length) {
  console.error(`v59.70 entity deep link FAIL (${failures.length}/${cases.length}):`);
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}
console.log(`v60.21 entity deep link PASS: ${cases.length} links, the notes on 쟁점과 전망 without after-boot, and a cold 재무 공시-to-company address with history and subject continuity.`);
