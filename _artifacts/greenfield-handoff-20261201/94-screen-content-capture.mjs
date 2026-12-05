import { mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { gzipSync } from 'node:zlib';
import { chromium } from 'playwright';

const [root, output, screenshots] = process.argv.slice(2);
if (!root || !output) throw new Error('Provide pinned snapshot and output .json.gz path.');
const from = (path) => import(pathToFileURL(resolve(root, path)).href);
const [{ startLocalServer, closeAll }, { ROUTE_IDS }, { addressThemeDetail }] = await Promise.all([
  from('scripts/lib/browser-gate.mjs'), from('src/app/routes.js'), from('scripts/lib/theme-detail-address.mjs')
]);
if (screenshots) mkdirSync(screenshots, { recursive: true });
const clock = process.env.AIO_CONTENT_CLOCK || '2026-12-02T05:52:00Z';
const requestedBriefSymbols = process.env.AIO_CONTENT_BRIEF_SYMBOLS?.split(',').filter(Boolean) || [];
const result = { baseline: 'e4a17715db36dc9db2528dcdc3b3509af013ee09', clock,
  dataRevision: process.env.AIO_CONTENT_DATA_REVISION || 'e4a17715db36dc9db2528dcdc3b3509af013ee09',
  version: JSON.parse(readFileSync(resolve(root, 'version.json'), 'utf8')).version, states: [], errors: [] };

function observe({ route, active, action }) {
  const normalize = (txt) => String(txt ?? '').replace(/\s+/g, ' ').trim();
  const idOf = (node) => node.id ? `#${node.id}` : `${node.localName}${[...node.classList].slice(0, 4).map((name) => `.${name}`).join('')}`;
  const visible = (node) => Boolean(node?.getClientRects().length && node.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true }));
  const read = (node) => normalize(node?.innerText ?? node?.textContent);
  const main = document.getElementById(`page-${active}`);
  const scope = route === 'theme-detail' ? main.querySelector('#theme-detail-panel') || main : main;
  const query = (selector) => [...scope.querySelectorAll(selector)].filter(visible);
  const headings = query('h1,h2,h3,h4,h5,h6,[role=heading]').map((n) => ({ node: idOf(n), text: read(n) }));
  const rendered = [];
  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const n = node.parentElement;
    const text = normalize(node.nodeValue);
    if (!text || !visible(n) || n.closest('script,style,[aria-hidden=true],select,table,svg')) continue;
    const section = n.closest('section[id],article[id],details[id],div[id]');
    const owner = n.closest('p,li,h1,h2,h3,h4,h5,h6,summary,button,a,[role=status],[role=alert],figcaption');
    if (owner && owner !== n && rendered.at(-1)?.node === idOf(owner) && rendered.at(-1).text === read(owner) && rendered.at(-1).scope === section?.id) continue;
    rendered.push({ scope: section?.id ?? null, node: idOf(owner || n), text: owner ? read(owner) : text,
      ...n.getAttribute('title') ? { title: n.getAttribute('title') } : {}, ...n.closest('a[href]') ? { href: n.closest('a').getAttribute('href') } : {} });
  }
  const tables = query('table').map((table) => ({ node: idOf(table), parent: idOf(table.parentElement), caption: read(table.caption),
    rows: [...table.rows].filter(visible).map((row) => ({ key: row.getAttribute('data-aio-screener-ticker') || row.getAttribute('data-symbol') || null,
      cells: [...row.cells].filter(visible).map((cell) => ({ text: read(cell), role: cell.tagName, column: cell.dataset.columnKey || null, label: cell.dataset.label || null,
        state: cell.dataset.fieldStatus || null, observed: cell.dataset.staleAsOf || cell.querySelector('[data-close-day]')?.dataset.closeDay || null,
        title: cell.getAttribute('title'), evidenceTitle: cell.querySelector('[title]')?.getAttribute('title') || null,
        graphics: [...cell.querySelectorAll('[role=img]')].map((graphic) => graphic.getAttribute('aria-label')) })) })) }));
  const charts = query('canvas,svg[role=img],figure').map((node) => ({ node: idOf(node), parent: idOf(node.parentElement), role: node.getAttribute('role'),
    label: normalize(node.getAttribute('aria-label') || node.getAttribute('title') || node.querySelector('title')?.textContent),
    desc: normalize(node.querySelector('desc')?.textContent || (node.getAttribute('aria-describedby') || '').split(/\s+/).map((id) => document.getElementById(id)?.textContent).join(' ')),
    overlay: [...node.querySelectorAll('text')].map((label) => read(label)), canvas: node.tagName === 'CANVAS',
    graphicShapes: node.querySelectorAll('path,circle,line,polyline,rect').length }));
  const known = {};
  const selectors = {
    homeStrip: '#home-index-strip [data-sym]', homeDrawdown: '#home-hero-body [data-basis-zone], #home-hero-drawdown, .home-drawdown',
    chartCards: '#charts-index-grid [data-index]', briefingHero: '#briefing-day-opening, #briefing-day [data-story]', marketBasis: '#live-quote-ts',
    signal: '#regime-overall,#regime-axes,#regime-board,.regime-verdict', rate: '#rates-hub,.mk-curve-card',
    screenReading: '.screen-reading', selectedPage: '[aria-current=page]', news: '[data-news-id],.news-card', screenerBasis: '#scr-summary,#scr-data-basis,#scr-validation-banner'
  };
  for (const [name, selector] of Object.entries(selectors)) {
    const candidates = ['marketBasis', 'selectedPage'].includes(name) ? [...document.querySelectorAll(selector)].filter(visible) : query(selector);
    known[name] = candidates.map((el) => ({ id: idOf(el), text: read(el), data: { ...el.dataset }, aria: el.getAttribute('aria-label'), title: el.getAttribute('title'),
      lines: name === 'chartCards' ? [...el.querySelectorAll('[data-line]')].map((x) => ({ key: x.dataset.line, value: read(x), title: x.getAttribute('title') })) : undefined,
      chartLabel: name === 'chartCards' ? el.querySelector('svg[role=img]')?.getAttribute('aria-label') || null : undefined }));
  }
  return { route, active, action, url: location.hash, actualView: main?.dataset.view, title: headings[0]?.text ?? null, headings, rendered, tables, charts, known,
    disclosures: query('details > summary').map((n) => ({ label: read(n), node: idOf(n.parentElement), open: n.parentElement.open })) };
}

let browser;
let server;
try {
  server = await startLocalServer(0, { label: 'screen-content', env: { AIO_BROWSER_CLOCK_AT: clock } });
  const origin = `http://127.0.0.1:${server.port}`;
  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ko-KR', serviceWorkers: 'block' });
  await context.route((url) => url.origin !== origin, (route) => route.abort());
  await context.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
  const page = await context.newPage();
  let selected = 'home';
  page.on('pageerror', (error) => result.errors.push({ selected, error: error.message }));
  const go = (hash) => page.goto(`${origin}/index.html#${hash}`, { waitUntil: 'domcontentloaded', timeout: 24000 });
  await go('home');
  await page.waitForFunction(() => typeof window.AIO_ARCH?.navigate === 'function' && Array.isArray(window._aioHistory) && window._aioHistory.length > 100, null, { timeout: 25000 });
  const canonical = await page.evaluate(() => ({ ...window.AIO_ROUTE_REGISTRY?.canonical }));
  const rendered = () => page.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
  const collect = async (route, action) => {
    const active = canonical[route] || route;
    await rendered();
    result.states.push(await page.evaluate(observe, { route, active, action }));
  };
  async function run(route, task) {
    selected = route;
    try { await task(); } catch (error) { result.errors.push({ selected, error: error.message.split('\n')[0] }); }
  }
  for (const route of requestedBriefSymbols.length ? [] : ROUTE_IDS) {
    await run(route, async () => {
      if (route === 'theme-detail') await addressThemeDetail(page);
      await page.evaluate((id) => window.AIO_ARCH.navigate(id), route);
      const active = canonical[route] || route;
      await page.waitForFunction((id) => document.getElementById(`page-${id}`)?.classList.contains('active') && document.getElementById(`page-${id}`)?.dataset.aioRouteModuleState !== 'loading', active, { timeout: 12000 });
      const readiness = { screener: '#screener-results-table [data-aio-screener-ticker]', charts: '#charts-index-grid [data-index]', technical: '#charts-index-grid [data-index]',
        themes: '#theme-strength-board', briefing: '#briefing-day [data-story]', masters: '.masters-metric', atlas: '.atlas-layers', fxbond: '#rates-hub' };
      if (readiness[route]) await page.locator(readiness[route]).first().waitFor({ state: 'attached', timeout: 4000 }).catch(() => {});
      await collect(route, 'default');
      if (route === 'theme-detail' || route === 'technical') return;
      if (route === 'charts') {
        const detail = page.locator('#charts-index-grid [data-index] details > summary:visible');
        for (const summary of await detail.all()) {
          if (!await summary.evaluate((node) => node.parentElement.open)) await summary.click({ timeout: 4000 });
        }
        await collect(route, 'expanded:index-disclosures');
      }
      const tabs = page.locator(`#page-${active} .page-views [role=tab]:visible`);
      const choices = await tabs.evaluateAll((items) => items.map((tab) => ({ view: tab.dataset.view, label: tab.innerText.trim(), current: tab.getAttribute('aria-selected') === 'true' })));
      for (const choice of choices.filter((item) => item.view && !item.current)) {
        const button = page.locator(`#page-${active} .page-views [data-view=${JSON.stringify(choice.view)}]:visible`).first();
        await run(`${route}/${choice.view}`, async () => {
          await button.click({ timeout: 5500 });
          await button.evaluate((el) => el.getAttribute('aria-selected'));
          await collect(route, `tab:${choice.view}:${choice.label}`);
        });
      }
    });
  }
  if (!requestedBriefSymbols.length) await run('ticker/NVDA', async () => {
    await go('ticker?sym=NVDA');
    await page.locator('#ticker-hero-name').filter({ hasText: 'NVDA' }).waitFor({ timeout: 14000 });
    await collect('ticker', 'deep-link:NVDA');
    const disclosures = page.locator('#page-ticker details > summary:visible');
    const max = Math.min(4, await disclosures.count());
    for (let i = 0; i < max; i++) {
      const button = disclosures.nth(i);
      if (!await button.evaluate((node) => node.parentElement.open)) await button.click({ timeout: 4000 });
    }
    await collect('ticker', 'NVDA:expanded-disclosures');
  });
  for (const symbol of requestedBriefSymbols.length ? requestedBriefSymbols : ['NVDA']) {
    await run(`fundamental/${symbol}`, async () => {
      await go(`fundamental?sym=${encodeURIComponent(symbol)}`);
      await page.locator('#page-fundamental.active').waitFor({ timeout: 12000 });
      if (requestedBriefSymbols.length) await page.locator('#fund-event-brief').getByText('최근 실적 발표 요약', { exact: true }).waitFor({ timeout: 6000 });
      await collect('fundamental', `deep-link:${symbol}`);
    });
  }
  if (screenshots) await page.screenshot({ path: resolve(screenshots, 'latest-content.png'), animations: 'disabled' });
  await context.close();
} finally {
  writeFileSync(output, gzipSync(JSON.stringify(result), { level: 9 }));
  console.log(JSON.stringify({ states: result.states.length, routes: new Set(result.states.map((state) => state.route)).size, errors: result.errors,
    rendered: result.states.reduce((n, state) => n + state.rendered.length, 0), tableCells: result.states.reduce((n, state) => n + state.tables.reduce((m, tbl) => m + tbl.rows.reduce((k, row) => k + row.cells.length, 0), 0), 0) }));
  await closeAll({ browser, server });
}
