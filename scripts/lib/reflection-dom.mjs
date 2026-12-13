// The DOM tier of scripts/ci-reflection-sweep-check.mjs: the whole app runtime (src/app/bootstrap.js
// createAIOArchitecture, with the installers the browser runs before it) booted in node against the real shell
// (index.html parsed into scripts/lib/fake-dom.mjs elements), real public-data/ served from disk, and a fixed clock. Each
// route is committed through the runtime's own router; then every view tab of the page, every <details> fold and every
// tab or period switch the page registers is activated, and the rendered text is read per block.
//
// Block: an element with an id inside the route's page element, owning the text that is not inside a nested id'd element.
// Its owner is the src/ui file and line that names that id in a string literal (getElementById('x'), id: 'x'), else the
// index.html line of the static shell element. Hover text (title, aria-label of an icon, data-tip) is read separately.
//
// Network: root.fetch and globalThis.fetch serve only files under the repository (public-data/ and static assets); any
// other URL answers 404. The process clock is moved to the run's instant for the whole session (Date is replaced; timers
// stay real). What cannot render in node (canvas drawing, layout measurement) renders its text around the canvas only;
// scripts/reflection-sweep-uncovered.json lists those blocks with the reason, for the browser-tier sweep.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { repoRoot, walkFiles } from './repo-fs.mjs';
import { createFakeDocument } from './fake-dom.mjs';

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'source', 'track', 'wbr']);
const RAW = new Set(['script', 'style', 'textarea', 'title']);
const ENTITY = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', middot: '·', rarr: '→', larr: '←', hellip: '…', mdash: '—', ndash: '–', times: '×', minus: '−' };
const decode = (text) => String(text).replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITY[e.toLowerCase()] ?? m));

/**
 * A tolerant HTML parser into fake-dom elements (tags, attributes, text; comments and <script>/<style> bodies dropped).
 * Returns the top-level nodes; each element carries `_line`, the 1-based source line of its start tag when `lineBase` is given.
 */
export function parseHtmlInto(doc, html, { lineBase = null } = {}) {
  const top = [];
  const stack = [];
  const append = (node) => { if (stack.length) stack.at(-1).appendChild(node); else top.push(node); };
  const re = /<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<!doctype[^>]*>|<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:\s+[^\s=>/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+|<)/g;
  let m;
  let lineAt = 0, line = 1;
  const lineOf = (index) => { if (lineBase == null) return null; for (; lineAt < index; lineAt += 1) if (html.charCodeAt(lineAt) === 10) line += 1; return lineBase + line - 1; };
  while ((m = re.exec(html))) {
    if (m[5] != null) { const text = decode(m[5]); if (text) append(doc.createTextNode(text)); continue; }
    if (m[1]) {
      const tag = m[1].toLowerCase();
      const at = stack.map((el) => el.tagName.toLowerCase()).lastIndexOf(tag);
      if (at >= 0) stack.length = at;
      continue;
    }
    if (!m[2]) continue;
    const tag = m[2].toLowerCase();
    const el = doc.createElement(tag);
    el._line = lineOf(m.index);
    for (const a of (m[3] || '').matchAll(/([^\s=>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)) {
      const value = decode(a[2] ?? a[3] ?? a[4] ?? '');
      el.setAttribute(a[1], value);
      if (a[1] === 'open') el.open = true;
      if (a[1] === 'hidden') el.hidden = true;
      if (a[1] === 'title') el.title = value;
      if (a[1] === 'value') el.value = value;
    }
    append(el);
    if (RAW.has(tag)) {
      const close = html.toLowerCase().indexOf(`</${tag}`, re.lastIndex);
      const body = close < 0 ? '' : html.slice(re.lastIndex, close);
      if (tag === 'textarea' || tag === 'title') el.appendChild(doc.createTextNode(decode(body)));
      re.lastIndex = close < 0 ? html.length : html.indexOf('>', close) + 1;
      continue;
    }
    if (!VOID.has(tag) && !m[4]) stack.push(el);
  }
  return top;
}

// fake-dom ignores innerHTML; a renderer that writes markup would print nothing. Every element the harness's document
// creates parses what is written to it.
function withInnerHtml(doc) {
  const create = doc.createElement;
  doc.createElement = (tag) => {
    const el = create(tag);
    Object.defineProperty(el, 'innerHTML', {
      configurable: true,
      get() { return ''; },
      set(markup) { el.replaceChildren(...parseHtmlInto(doc, String(markup ?? ''))); }
    });
    // Layout reads: one laid-out box per element (fake-dom has no layout; section-index.js and the chart hosts measure).
    const box = { x: 0, y: 0, top: 0, left: 0, right: 960, bottom: 24, width: 960, height: 24 };
    if (typeof el.getBoundingClientRect !== 'function') el.getBoundingClientRect = () => ({ ...box, toJSON: () => box });
    if (typeof el.getClientRects !== 'function') el.getClientRects = () => [{ ...box }];
    for (const [key, value] of [['offsetWidth', 960], ['offsetHeight', 24], ['clientWidth', 960], ['clientHeight', 24], ['scrollWidth', 960], ['scrollHeight', 24]]) if (!(key in el)) el[key] = value;
    // The table sections a browser table exposes (charts.js and market-story.js append rows through them; without them
    // the 기술적 분석 route module threw on mount in every pass).
    if (String(tag).toLowerCase() === 'table') {
      const kids = (name) => (el.children || []).filter((child) => child?.tagName === name);
      Object.defineProperties(el, {
        tHead: { configurable: true, get: () => kids('THEAD')[0] || null },
        tFoot: { configurable: true, get: () => kids('TFOOT')[0] || null },
        tBodies: { configurable: true, get: () => kids('TBODY') },
        rows: { configurable: true, get: () => ['THEAD', 'TBODY', 'TFOOT'].flatMap((name) => kids(name).flatMap((part) => (part.children || []).filter((row) => row?.tagName === 'TR'))).concat(kids('TR')) }
      });
      // The section builders (themes/detail.js subthemeTable builds its table through them).
      el.createTHead = () => el.tHead || el.insertBefore(doc.createElement('thead'), el.children?.[0] || null);
      el.createTFoot = () => el.tFoot || el.appendChild(doc.createElement('tfoot'));
      el.createTBody = () => el.appendChild(doc.createElement('tbody'));
    }
    const lower = String(tag).toLowerCase();
    if (['table', 'thead', 'tbody', 'tfoot'].includes(lower)) el.insertRow = () => el.appendChild(doc.createElement('tr'));
    if (lower === 'tr') el.insertCell = () => el.appendChild(doc.createElement('td'));
    return el;
  };
  return doc;
}

// ---- owners: id → the src/ui file:line that names it, else the shell line ----
let ownerIndex = null;
export function idOwners() {
  if (ownerIndex) return ownerIndex;
  ownerIndex = new Map();
  for (const file of walkFiles('src/ui', { exts: ['.js'] })) {
    const lines = readFileSync(join(repoRoot, file), 'utf8').split('\n');
    lines.forEach((text, i) => {
      for (const m of text.matchAll(/['"`]([a-z][\w-]{2,})['"`]/g)) if (m[1].includes('-') && !ownerIndex.has(m[1])) ownerIndex.set(m[1], `${file}:${i + 1}`);
    });
  }
  return ownerIndex;
}

// ---- the shifted clock (async-safe for one session) ----
const RealDate = Date;
function installClock(ms) {
  const offset = ms - RealDate.now();
  function Shifted(...args) {
    if (!new.target) return new RealDate(RealDate.now() + offset).toString();
    return Reflect.construct(RealDate, args.length ? args : [RealDate.now() + offset], new.target);
  }
  Object.setPrototypeOf(Shifted, RealDate);
  Shifted.prototype = RealDate.prototype;
  Shifted.now = () => RealDate.now() + offset;
  Shifted.parse = RealDate.parse; Shifted.UTC = RealDate.UTC;
  globalThis.Date = Shifted;
  return () => { globalThis.Date = RealDate; };
}

// js/aio-workspace.js owns the holdings (getPortfolioData / savePortfolioData, the vault-aware storage path).
const CLASSIC_DATA_SCRIPTS = Object.freeze(['js/aio-workspace.js', 'js/aio-kr-data.js', 'js/aio-pages.js']);

/**
 * A synthetic portfolio from the data, so every 포트폴리오 block has holdings to read: the most traded profitable US
 * large cap, the most traded US loss-maker (row _valuationPeLoss), the most traded ETF, KOSPI and KOSDAQ names, and
 * cash in both currencies. Written through the app's own gateways (savePortfolioData, writeCashBalances), costs 10%
 * under the row's valuation close so P&L lines have a sign. Returns the tickers, or the reason it was not seeded.
 */
async function seedPortfolio(root, rows) {
  if (typeof root.savePortfolioData !== 'function') return { seeded: false, reason: 'savePortfolioData missing (js/aio-workspace.js not run)' };
  const close = (row) => Number(row?._valuationPePrice ?? row?._valuationPrice ?? row?.valuationPrice ?? row?.ema8);
  const traded = (list) => list.filter((row) => close(row) > 0).sort((a, b) => (Number(b.dollarVolume30d) || 0) - (Number(a.dollarVolume30d) || 0))[0] || null;
  const us = rows.filter((row) => row?.market === 'US');
  const picks = [
    traded(us.filter((row) => row.index === 'SP500' && Number(row.pe) > 0)),
    traded(us.filter((row) => row.index !== 'ETF' && row._valuationPeLoss === true)),
    traded(us.filter((row) => row.index === 'ETF')),
    traded(rows.filter((row) => row?.index === 'KOSPI')),
    traded(rows.filter((row) => row?.index === 'KOSDAQ'))
  ].filter(Boolean);
  const positions = picks.map((row) => ({ ticker: row.sym, qty: row.market === 'KR' ? 20 : 10, cost: Math.round(close(row) * 0.9 * 100) / 100, currency: row.currency || (row.market === 'KR' ? 'KRW' : 'USD'), costCurrency: row.currency || (row.market === 'KR' ? 'KRW' : 'USD') }));
  try { await root.savePortfolioData(positions, { replace: true }); } catch (error) { return { seeded: false, reason: String(error?.message || error) }; }
  const { writeCashBalances } = await imp('src/data/portfolio-cash-write.js');
  try { writeCashBalances(root.localStorage, { USD: 5000, KRW: 3000000 }); } catch (_) { /* cash is optional */ }
  try { root.dispatchEvent(new CustomEvent('aio:portfolioChanged')); root.document?.dispatchEvent?.(new CustomEvent('aio:portfolioChanged')); } catch (_) { /* the page reads storage on mount */ }
  return { seeded: true, tickers: positions.map((p) => p.ticker), held: (root.getPortfolioData?.() || []).length };
}
// Loads the shell's classic js/aio-pages.js starts on a route's first show (the module runtime has no other trigger).
const CLASSIC_ROUTE_LOADS = Object.freeze({ fundamental: (root) => root.loadEarningsCalendar?.() });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const trace = (what) => { if (process.env.AIO_REFLECTION_DOM_TRACE) process.stderr.write(`[reflection-dom] ${what}\n`); };
const imp = (rel) => import(pathToFileURL(join(repoRoot, rel)).href);

/** A Response for a repository file, from `dataDir` first for public-data/ (replay), else the working tree; 404 elsewhere. */
function localFetch({ dataDir = null, served }) {
  return async (input) => {
    const url = String(input?.url || input);
    const path = decodeURIComponent(url.replace(/^https?:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?\//, '').replace(/^\.?\//, '').split(/[?#]/)[0]);
    served.set(path, (served.get(path) || 0) + 1);
    if (/^https?:/.test(path) || path.includes('..')) return new Response('offline', { status: 404 });
    const candidates = dataDir && path.startsWith('public-data/') ? [join(dataDir, path.slice('public-data/'.length)), join(repoRoot, path)] : [join(repoRoot, path)];
    const file = candidates.find((candidate) => existsSync(candidate) && !candidate.endsWith('/'));
    if (!file) return new Response('not found', { status: 404 });
    try { return new Response(readFileSync(file), { status: 200, headers: { 'content-type': path.endsWith('.json') ? 'application/json' : 'text/plain' } }); } catch (_) { return new Response('not found', { status: 404 }); }
  };
}

function eventTargetOf(target) {
  const own = new Map();
  target.addEventListener = (type, fn) => { if (!own.has(type)) own.set(type, new Set()); own.get(type).add(fn); };
  target.removeEventListener = (type, fn) => { own.get(type)?.delete(fn); };
  target.dispatchEvent = (event) => { for (const fn of [...(own.get(event?.type) || [])]) { try { (typeof fn === 'function' ? fn : fn.handleEvent).call(target, event); } catch (error) { target.__errors?.push(error); } } return true; };
  return target;
}

/** The ids of the shell under each page element: { route: Set(id) }. */
export function shellPages(html) {
  const out = {};
  const marks = [...html.matchAll(/<div class="page[^"]*" id="page-([\w-]+)"/g)].map((m) => ({ route: m[1], at: m.index }));
  marks.forEach((mark, i) => { out[mark.route] = html.slice(mark.at, marks[i + 1]?.at ?? html.length); });
  return out;
}

/**
 * Boots one runtime at `clockMs` and renders `routes` in order. `subjects` maps a route to the entity ids to render it
 * with (종목: several symbols; each is its own pass). Returns per route and pass: blocks (own text per variant), hover
 * texts, interactions run, render errors, and the chat surfaces read off the root after the route committed.
 */
export async function renderRoutes({ clockMs, routes, subjects = {}, dataDir = null, settle = { tick: 25, quiet: 2, max: 700 }, interact = true, maxSwitches = 14, toolSymbols = [], classic = true, portfolio = true } = {}) {
  // The modules load before the clock and the fetch are replaced (module evaluation reads neither, and a loader caught
  // mid-import by a replaced global stalls).
  const { readHistoryRows } = await imp('src/domain/market/indices/history-rows.js');
  const { installDataEngineGlobals } = await imp('src/app/data-engine-globals.js');
  const { installCompatibilityGlobals } = await imp('src/app/compatibility-globals.js');
  const { installTickerSelection } = await imp('src/app/navigation.js');
  const { createAIOArchitecture } = await imp('src/app/bootstrap.js');
  trace('imported');
  const restoreClock = installClock(clockMs);
  const served = new Map();
  const fetchLocal = localFetch({ dataDir, served });
  const realFetch = globalThis.fetch;
  globalThis.fetch = fetchLocal;
  const errors = [];
  const onError = (error) => errors.push(String(error?.stack || error).split('\n').slice(0, 3).join(' | '));
  process.on('uncaughtException', onError);
  process.on('unhandledRejection', onError);
  const html = readFileSync(join(repoRoot, 'index.html'), 'utf8');
  // ids: [] — an id nobody created is null, as in a browser. fake-dom's default creates any asked-for id, so a guard such
  // as screener/table.js `if (excluded)` passed with an empty stand-in and the 스크리너 module threw on mount every pass.
  const doc = withInnerHtml(createFakeDocument({ ids: [] }));
  doc.__errors = [];
  const bodyAt = html.indexOf('<body');
  const bodyStart = html.indexOf('>', bodyAt) + 1;
  const bodyLine = html.slice(0, bodyStart).split('\n').length;
  for (const node of parseHtmlInto(doc, html.slice(bodyStart, html.lastIndexOf('</body>')), { lineBase: bodyLine })) doc.body.appendChild(node);
  doc.readyState = 'complete';
  // The root IS the global, as in a browser (window === globalThis): pages built with no root (bootstrap.js passes none
  // to the market slices: createMarketSlicePage({ root = globalThis })) and renderers reading globalThis must see the
  // history and data installed here. A separate object left 시장 폭, 금리·환율 and 기술적 분석 on "종가 기록을 불러오는
  // 중" in every pass. The globals this session defines are restored at the end (the sweep runs each session in a child).
  const heldGlobals = new Map();
  const hold = (key) => { if (!heldGlobals.has(key)) heldGlobals.set(key, Object.getOwnPropertyDescriptor(globalThis, key) || null); };
  ['addEventListener', 'removeEventListener', 'dispatchEvent', '__errors'].forEach(hold);
  const root = eventTargetOf(globalThis);
  root.__errors = doc.__errors;
  const storage = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), clear: () => m.clear(), key: (i) => [...m.keys()][i] ?? null, get length() { return m.size; } }; };
  // defineProperty, not assignment: node's globalThis carries getter-only accessors (navigator, crypto) a plain assignment throws on.
  const own = (props) => { for (const [key, value] of Object.entries(Object.getOwnPropertyDescriptors(props))) { hold(key); Object.defineProperty(root, key, { ...value, configurable: true, enumerable: true, ...('value' in value ? { writable: true } : {}) }); } };
  own({
    document: doc, fetch: fetchLocal, window: null,
    location: { hash: '#home', pathname: '/aio-screener/', search: '', href: 'http://localhost/aio-screener/#home', origin: 'http://localhost', protocol: 'http:', host: 'localhost' },
    localStorage: storage(), sessionStorage: storage(),
    history: { state: null, replaceState() {}, pushState() {}, back() {} },
    navigator: { userAgent: 'node reflection sweep', language: 'ko-KR', onLine: true },
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }),
    getComputedStyle: () => ({ getPropertyValue: () => '' }),
    requestAnimationFrame: (fn) => setTimeout(() => fn(Date.now()), 0), cancelAnimationFrame: (id) => clearTimeout(id),
    requestIdleCallback: (fn) => setTimeout(() => fn({ timeRemaining: () => 10, didTimeout: false }), 0), cancelIdleCallback: (id) => clearTimeout(id),
    scrollTo() {}, innerWidth: 1280, innerHeight: 900, devicePixelRatio: 1, reportError: onError,
    DATA_SNAPSHOT: { _fieldTs: {} }, _liveData: {},
    CSS: { escape: (value) => String(value).replace(/[^\w-]/g, (ch) => `\\${ch}`), supports: () => false },
    // Observers: fake-dom fires no mutations and has no layout, so the mutation observer never calls back and a
    // resize or intersection observer reports each observed box once, laid out and in view (as after a scroll).
    MutationObserver: class { observe() {} disconnect() {} takeRecords() { return []; } },
    ResizeObserver: class { constructor(fn) { this.fn = fn; } observe(target) { setTimeout(() => { try { this.fn([{ target, contentRect: { width: 960, height: 320 } }], this); } catch (error) { onError(error); } }, 0); } unobserve() {} disconnect() {} },
    IntersectionObserver: class { constructor(fn) { this.fn = fn; } observe(target) { setTimeout(() => { try { this.fn([{ target, isIntersecting: true, intersectionRatio: 1 }], this); } catch (error) { onError(error); } }, 0); } unobserve() {} disconnect() {} }
  });
  ['window', 'self'].forEach(hold);
  root.window = root; root.self = root;
  // Renderers that take their root from the document (documentRef.defaultView || globalThis: sentiment, guide, event briefs).
  doc.defaultView = root;
  const out = { routes: {}, errors, served, clockMs };
  let stop = null;
  try {
    const readData = (name) => { for (const dir of [dataDir, join(repoRoot, 'public-data')].filter(Boolean)) { try { if (existsSync(join(dir, name))) return JSON.parse(readFileSync(join(dir, name), 'utf8')); } catch (_) { /* unreadable: missing */ } } return null; };
    const historyRaw = readData('history.json');
    root.__aioReadHistoryRows = readHistoryRows;
    for (const install of [() => installTickerSelection(root, doc), () => installDataEngineGlobals(root), () => installCompatibilityGlobals(root)]) { try { install(); } catch (error) { onError(error); } }
    // A route module that failed to load or mount says so only by this event (router.js createLazyPage); unheard, the
    // page's blocks read as "rendered empty" or as the shell's static loading text.
    root.addEventListener('aio:routeModuleError', (event) => onError(`route module ${event?.detail?.route}: ${event?.detail?.message}`));
    // The shell's classic data scripts, before the module boot as the browser runs them: the Korean names and theme maps
    // (js/aio-kr-data.js KR_THEME_MAP/KR_STOCK_DB, js/aio-pages.js THEME_MAP) the themes, KR and portfolio readers take
    // from the global. The runtime scripts (aio-core/aio-data/aio-ui) start live fetches and a second boot; their one
    // load the module runtime lacks, the weekly earnings calendar, is started per route below.
    if (classic) {
      const { runInThisContext } = await import('node:vm');
      for (const file of CLASSIC_DATA_SCRIPTS) {
        try { runInThisContext(readFileSync(join(repoRoot, file), 'utf8'), { filename: file }); } catch (error) { onError(`classic ${file}: ${String(error?.message || error).slice(0, 160)}`); }
      }
      trace(`classic scripts THEME_MAP ${(root.THEME_MAP || []).length} KR_THEME_MAP ${Object.keys(root.KR_THEME_MAP || {}).length}`);
    }
    const runtime = createAIOArchitecture({ root, documentRef: doc, now: () => Date.now(), fetchImpl: fetchLocal });
    if (!root.AIO_ARCH) { try { root.AIO_ARCH = runtime; } catch (_) { /* the runtime defined it */ } }
    trace('created');
    stop = runtime.start();
    // js/aio-data.js _aioLoadHistory, then the module loader of data.json (src/data/server-data-loader.js).
    if (historyRaw) {
      root._aioHistory = readHistoryRows(historyRaw); root.__aioHistoryLoadState = 'ready';
      root._aioHistoryMeta = { days: root._aioHistory.length, first: root._aioHistory[0]?.date, last: root._aioHistory.at(-1)?.date, loadedAt: Date.now() };
    }
    trace('started');
    // The loader waits on timers of its own (DATA_SNAPSHOT bridge, rotation detail); a cap keeps a stuck wait from ending the session.
    try { await Promise.race([root._aioLoadServerData?.(), sleep(4000)]); } catch (error) { onError(error); }
    trace('server data');
    const fire = (type) => { const event = new CustomEvent(type); root.dispatchEvent(event); doc.dispatchEvent(event); };
    fire('aio:historyLoaded'); fire('aio:serverDataLoaded');
    const settleNow = async () => {
      let last = '', same = 0;
      for (let waited = 0; waited < settle.max; waited += settle.tick) {
        await sleep(settle.tick);
        const now = String(doc.body.textContent.length) + ':' + doc.nodes.size;
        same = now === last ? same + 1 : 0; last = now;
        if (same >= settle.quiet) break;
      }
    };
    await settleNow();
    // The screener rows sync after the critical-data gate (bootstrap.js syncScreenerData); the themes, screener and
    // portfolio boards read them. Wait for them once so those boards are not read mid-load: the first derivation of the
    // 1,157 rows took 3–6 s in a child beside the symbol sweep, and the old 2.5 s cap moved every route on before the rows
    // landed (each route change then ended the read's scope), so no pass of any clock had screener rows.
    for (let waited = 0; waited < 20000 && !(runtime.getScreenerRows?.() || []).length; waited += 50) await sleep(50);
    trace(`screener rows ${(runtime.getScreenerRows?.() || []).length} (${root.__aioScreenerLoadState})`);
    if (portfolio) {
      const seeded = await seedPortfolio(root, runtime.getScreenerRows?.() || []);
      out.portfolio = seeded;
      trace(`portfolio ${JSON.stringify(seeded)}`);
    }
    const pages = shellPages(html);
    for (const route of routes) {
      const passes = subjects[route]?.length ? subjects[route] : [null];
      for (const subject of passes) {
        const passErrors = errors.length;
        const result = { route, subject, variants: [], interactions: { views: 0, folds: 0, switches: 0 }, chat: null };
        // 테마 상세 is a panel on 테마 (router.js normalizeNavigationCommand canonicalises the route); its theme opens through
        // the classic showThemeDetail once 테마 is the active page, and the page read is 테마's.
        const themeDetail = route === 'theme-detail';
        try { runtime.router.transition(themeDetail ? 'themes' : route, subject && !themeDetail ? { entityId: subject, source: 'reflection-sweep' } : { source: 'reflection-sweep' }); } catch (error) { onError(error); }
        if (subject && themeDetail) {
          await settleNow();
          // showThemeDetail opens the panel only on the active 테마 page (else it pends the theme for the next visit).
          const themes = doc.getElementById('page-themes');
          if (themes && !themes.classList.contains('active')) themes.classList.add('active');
          try { root.showThemeDetail?.(subject); } catch (error) { onError(error); }
          const panel = doc.getElementById('theme-detail-panel');
          trace(`theme-detail ${subject}: showThemeDetail ${typeof root.showThemeDetail}, index ${root.THEME_INDEX?.[subject]}, renderer ${panel?.dataset?.aioThemeDetailPanelRenderer}, display ${panel?.style?.display}`);
        }
        else if (subject) { try { root._currentTickerId = subject; root.showTicker?.(subject); } catch (_) { /* the router carried it */ } }
        fire('aio:refresh:done');
        if (classic) { try { await Promise.race([CLASSIC_ROUTE_LOADS[route]?.(root), sleep(3000)]); } catch (error) { onError(error); } }
        await settleNow();
        const page = doc.getElementById(`page-${themeDetail ? 'themes' : route}`);
        trace(`route ${route} module ${page?.dataset?.aioRouteModuleState} rows ${(runtime.getScreenerRows?.() || []).length}`);
        const snap = (variant) => result.variants.push({ variant, blocks: blocksOf(page) });
        snap('base');
        if (interact && page) {
          // View tabs (page-views.js): the static row under the page title.
          const views = [...new Set((pages[route]?.match(/data-view="([\w-]+)"/g) || []).map((s) => s.slice(11, -1)))];
          for (const view of views.slice(1)) {
            if (root._aioShowPageView?.(`page-${route}`, view)) { result.interactions.views += 1; await settleNow(); snap(`view:${view}`); }
          }
          // Folds: open every closed <details> (renderers fill some on toggle), twice for folds inside folds.
          for (let round = 0; round < 3; round += 1) {
            const closed = page.querySelectorAll('details').filter((d) => !d.open);
            if (!closed.length) break;
            for (const fold of closed) { fold.open = true; fold.setAttribute('open', ''); dispatch(fold, 'toggle', doc, root); result.interactions.folds += 1; }
            await settleNow();
          }
          if (result.interactions.folds) snap('folds-open');
          // Tabs and period switches the page registers.
          const switches = page.querySelectorAll('[role="tab"],[aria-pressed],[data-period],[data-range],[data-tab]')
            .filter((el) => !el.closest?.('.page-views') && el.getAttribute('aria-selected') !== 'true' && el.getAttribute('aria-pressed') !== 'true').slice(0, maxSwitches);
          for (const el of switches) {
            dispatch(el, 'click', doc, root); result.interactions.switches += 1;
            await settleNow();
            snap(`switch:${(el.getAttribute('data-period') || el.getAttribute('data-range') || el.getAttribute('data-tab') || el.textContent || '').trim().slice(0, 24)}`);
          }
        }
        // The chat's view of the same screen: the close-basis context and the typed evidence rows (bootstrap.js).
        try { result.chat = { context: String(root._aioScreenBasisContext?.() || ''), evidence: (root._aioScreenBasisEvidence?.() || []).map((row) => ({ ...row })) }; } catch (error) { onError(error); }
        result.errors = errors.slice(passErrors).concat(doc.__errors.splice(0));
        (out.routes[route] ||= []).push(result);
      }
    }
    // The chat's stock tools on the same booted root (src/ai/tools/stock-tools.js STOCK_TOOLS), run for `toolSymbols`:
    // what the chat is told about a stock, read by behaviour (the tool's own output), never by its source text.
    if (toolSymbols.length) {
      out.tools = {};
      try {
        const { STOCK_TOOLS } = await imp('src/ai/tools/stock-tools.js');
        // The tool runner confirms a listed symbol outside the screener universe before a tool resolves it (symbol.js).
        const { confirmListedSymbols } = await imp('src/ai/tools/symbol.js');
        for (const name of ['consensus']) {
          const tool = STOCK_TOOLS.find((t) => t.name === name);
          if (!tool) continue;
          for (const symbol of toolSymbols) {
            try {
              await confirmListedSymbols(root, { symbol }).catch(() => {});
              const result = await Promise.race([tool.run({ symbol }, { root, now: clockMs }), sleep(6000).then(() => ({ error: 'timeout' }))]);
              (out.tools[name] ||= {})[symbol] = { text: String(result?.text || ''), error: result?.error || null, asOf: result?.asOf || null };
            } catch (error) { (out.tools[name] ||= {})[symbol] = { text: '', error: String(error?.message || error).slice(0, 200) }; }
          }
        }
      } catch (error) { onError(error); }
    }
  } catch (error) {
    onError(error);
  } finally {
    try { if (typeof stop === 'function') stop(); } catch (_) { /* disposal is best effort */ }
    await sleep(0);
    process.off('uncaughtException', onError);
    process.off('unhandledRejection', onError);
    globalThis.fetch = realFetch;
    for (const [key, held] of heldGlobals) { if (held) Object.defineProperty(globalThis, key, held); else delete globalThis[key]; }
    restoreClock();
  }
  return out;
}

function dispatch(el, type, doc, root) {
  let stopped = false;
  const event = { type, target: el, currentTarget: el, bubbles: true, defaultPrevented: false, preventDefault() { this.defaultPrevented = true; }, stopPropagation() { stopped = true; }, stopImmediatePropagation() { stopped = true; }, composedPath: () => [] };
  for (let node = el; node && !stopped; node = node.parentNode) { event.currentTarget = node; node.dispatchEvent?.(event); }
  if (!stopped) { doc.dispatchEvent(event); root.dispatchEvent(event); }
}

const HOVER_ATTRS = ['title', 'data-tip', 'data-tooltip', 'data-hover'];
const WINDOW_WORD = /^(?:\d+(?:일|주|개월|년|거래일)|하루|1일)$/;
const cellText = (cell) => String(cell?.textContent || '').replace(/\s+/g, ' ').trim();
/**
 * A table as statements the fact extractor reads: one line per cell, "<row head> <column head> <cell>" (themes and 종목
 * print their figures in tables, where flattened text lost which column a number was). A column head without a window
 * word takes the period tab that is pressed around the table (1일 1주 1개월 …), the window the table shows.
 */
function tableModel(table) {
  const rows = (table.rows || []).filter((row) => row?.tagName === 'TR');
  if (rows.length < 2) return [];
  // A real header only: a THEAD row, else a first row of TH cells; a head holding a number is a data row, not a head.
  const headRow = table.tHead?.children?.find((row) => row?.tagName === 'TR') || (rows[0].children || []).every((cell) => cell?.nodeType !== 1 || cell.tagName === 'TH') && rows[0];
  if (!headRow) return [];
  const heads = (headRow.children || []).filter((cell) => cell?.nodeType === 1).map(cellText);
  if (heads.some((head) => /\d[\d,.]*\s*(?:%|억|조|배|bp|달러|원)/.test(head))) return [];
  let tab = '';
  // Only a tab row beside the table (three levels up): a page-level period tab is not this table's window (포트폴리오's
  // 1일 tab made the holdings' total 수익률 a 1-day move).
  for (let node = table.parentNode, up = 0; node && node.nodeType === 1 && !tab && up < 3; node = node.parentNode, up += 1) {
    const pressed = (node.querySelectorAll?.('[aria-selected="true"],[aria-pressed="true"]') || []).map(cellText).find((text) => WINDOW_WORD.test(text));
    if (pressed) tab = pressed;
  }
  const lines = [];
  for (const row of rows) {
    if (row === headRow) continue;
    const elements = (row.children || []).filter((cell) => cell?.nodeType === 1);
    const cells = elements.map(cellText);
    // The row's name without its controls: 포트폴리오's ticker cell carries a 상세 button ("NVDA상세" named no subject).
    for (const control of elements[0]?.querySelectorAll?.('button,[role="button"]') || []) { const said = cellText(control); if (said && cells[0]) cells[0] = cells[0].replace(said, '').trim(); }
    if (cells.length < 2 || !cells[0]) continue;
    cells.slice(1).forEach((value, i) => {
      const head = heads[i + 1] || '';
      if (!value || !/\d/.test(value) || !head) return;
      // The pressed period tab is the window only of a move column (수익률/등락/변화) that names none of its own.
      const windowed = tab && /수익률|등락|변화/.test(head) && !/\d+\s*(?:일|주|개월|년|거래일)|하루/.test(head) ? `${tab} ${head}` : head;
      lines.push(`${cells[0]} ${windowed} ${value}`);
    });
  }
  return lines.slice(0, 400);
}
const MEDIA = new Set(['CANVAS', 'IMG', 'VIDEO']);
const DRAWN = new Set(['SVG']);
// Controls whose content is the reader's input (a value), never text the page prints.
const FORM = new Set(['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON', 'OPTION']);
/**
 * Each id'd element under `page` with the text it owns (not inside a nested id'd element), its hover texts, and whether it
 * holds a canvas (drawn only in a browser).
 */
export function blocksOf(page) {
  if (!page) return [];
  const owners = idOwners();
  const blocks = [];
  // An element's own text set through textContent lives outside its children in fake-dom: the part before them.
  const ownText = (el) => { const all = el.textContent || ''; const kids = (el.children || []).map((c) => c?.textContent || '').join(''); return all.length > kids.length ? all.slice(0, all.length - kids.length) : ''; };
  // Hidden as a browser hides it: the hidden attribute or display:none on the element or any ancestor (a loading text
  // left inside a collapsed toggle is not on screen).
  const ownHidden = (el) => !!el.hidden || el.style?.display === 'none' || /displays*:s*none/.test(String(el.getAttribute?.('style') || ''));
  const open = (el, above = false) => {
    const block = { id: el.id, owner: owners.get(el.id) || (el._line ? `index.html:${el._line}` : 'dynamic (no literal owner)'), parts: [], hover: [], hidden: above || ownHidden(el), media: 0, tag: el.tagName, nested: 0, model: [] };
    blocks.push(block);
    return block;
  };
  const walk = (el, block, above = false) => {
    if (!el || el.nodeType !== 1) return;
    const hiddenHere = above || ownHidden(el);
    const own = el.id && el !== page ? open(el, above) : block;
    if (own !== block && block) block.nested += 1;
    if (MEDIA.has(el.tagName)) own.media += 1;
    // A drawing's model in words: the accessible name or description the chart code writes from the data it draws
    // (aria-label/aria-description on the canvas or svg, role="img"); read instead of pixels so its numbers enter I8.
    if (MEDIA.has(el.tagName) || DRAWN.has(String(el.tagName).toUpperCase()) || el.getAttribute?.('role') === 'img') {
      own.media += MEDIA.has(el.tagName) ? 0 : 1;
      for (const attr of ['aria-label', 'aria-description']) { const v = el.getAttribute?.(attr); if (v && /[가-힣\d]/.test(v)) own.model.push(String(v)); }
    }
    if (el.tagName === 'TABLE') own.model.push(...tableModel(el));
    const lead = ownText(el); if (lead) own.parts.push(lead);
    for (const attr of HOVER_ATTRS) { const v = attr === 'title' ? el.title || el.getAttribute('title') : el.getAttribute(attr); if (v && /[가-힣\d]/.test(v)) own.hover.push(String(v)); }
    for (const child of el.children || []) {
      if (child?.nodeType === 3) own.parts.push(child.textContent);
      else if (child?.nodeType === 1 && !['SCRIPT', 'STYLE'].includes(child.tagName)) walk(child, own, hiddenHere);
    }
  };
  walk(page, open(page));
  return blocks.map((b) => ({ id: b.id, owner: b.owner, hidden: b.hidden, media: b.media, text: b.parts.join(' ').replace(/\s+/g, ' ').trim(), hover: [...new Set(b.hover)],
    model: [...new Set(b.model)], tag: b.tag, nested: b.nested, form: FORM.has(String(b.tag).toUpperCase()) }));
}

// CLI (the sweep runs one session per clock in a child process, in parallel with its symbol sweep):
//   node scripts/lib/reflection-dom.mjs --config <json file> --out <json file>
// config: { clockMs, routes, subjects, dataDir, interact }
if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : null; };
  const config = JSON.parse(readFileSync(arg('--config'), 'utf8'));
  const started = Date.now();
  const result = await renderRoutes(config);
  const { writeFileSync } = await import('node:fs');
  writeFileSync(arg('--out'), JSON.stringify({ ...result, served: [...result.served.keys()], ms: Date.now() - started }));
  process.exit(0);
}
