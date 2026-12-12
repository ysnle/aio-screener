// Navigation on a stand-in page: the screen switch (showPage, back/forward, the page-shown event and its 200 ms
// dedup, the briefing init) and the 종목 selection (showTicker and the screener/portfolio openers). Each scenario runs
// in a fresh vm context that plays the window; `expected.json` holds what it observed, in order: history calls,
// document titles, dispatched events, focus moves, timers, the page functions navigation calls, and the page state
// after each step. scripts/unit-cases/navigation.mjs compares a fresh run with it.
import vm from 'node:vm';

const BASE = 'https://aio.test/aio-screener/index.html';
const clone = (value) => JSON.parse(JSON.stringify(value, (_, v) => (typeof v === 'function' ? '[fn]' : v === undefined ? '[undefined]' : v)) ?? 'null');

// The classic navigation block of js/aio-core.js: from the breadcrumb table to the end of the file's navigation code.
export function classicNavigationSource(core) {
  const start = core.indexOf('// showPage can be called by the compatibility facade before this map is');
  const end = core.indexOf('// v59.88 (ADR-0003 S6): the portfolio statistics');
  if (start < 0 || end < start) throw new Error('classic navigation block markers not found in js/aio-core.js');
  return core.slice(start, end);
}

class StandInElement {
  constructor(world, tag, { id = '', classes = [], dataset = {}, text = '' } = {}) {
    this.world = world;
    this.tagName = tag.toUpperCase();
    this.id = id;
    this.dataset = { ...dataset };
    this.attributes = new Map();
    this.children = [];
    this.style = {};
    this.scrollTop = 0;
    this.value = '';
    this._text = text;
    this._classes = new Set(classes);
    const self = this;
    this.classList = {
      add: (name) => self._classes.add(name),
      remove: (name) => self._classes.delete(name),
      contains: (name) => self._classes.has(name),
    };
  }
  set className(value) { this._classes = new Set(String(value).split(/\s+/).filter(Boolean)); }
  get className() { return [...this._classes].join(' '); }
  get textContent() { return this._text + this.children.map((child) => child.textContent).join(''); }
  set textContent(value) { this._text = String(value); this.children = []; }
  set innerHTML(value) { this._text = String(value); this.children = []; }
  appendChild(child) { this.children.push(child); return child; }
  setAttribute(name, value) { this.attributes.set(name, String(value)); }
  getAttribute(name) { return this.attributes.has(name) ? this.attributes.get(name) : null; }
  removeAttribute(name) { this.attributes.delete(name); }
  focus(options) { this.world.log.push(['focus', this.ownerPage, clone(options)]); }
  querySelector(selector) {
    if (selector === '.page-title,h1,h2' || selector === '.page-title') return this.children.find((child) => child.classList.contains('page-title')) || null;
    throw new Error(`stand-in element cannot answer ${selector}`);
  }
}

// A window, document, location and history. Every call navigation makes into them is logged in order.
export function makeWorld({ href = `${BASE}#home`, pages, untitled = [], now = Date.parse('2026-11-30T01:00:00Z') } = {}) {
  const world = { log: [], now, timers: [], timerSeq: 0 };
  const log = (...entry) => world.log.push(clone(entry));
  const elements = new Map();
  const add = (el) => { if (el.id) elements.set(el.id, el); return el; };
  const pageEls = pages.map((route) => {
    const page = add(new StandInElement(world, 'section', { id: `page-${route}`, classes: route === 'home' ? ['page', 'active'] : ['page'] }));
    const title = new StandInElement(world, 'h1', { classes: ['page-title'], text: untitled.includes(route) ? '' : `${route} 화면` });
    title.ownerPage = route;
    page.children.push(title);
    return page;
  });
  const navs = [
    ['home', 'home briefing market-news'], ['signal', 'signal breadth sentiment macro fxbond'], ['charts', 'charts technical'],
    ['themes', 'themes theme-detail'], ['ticker', 'ticker fundamental'], ['guide', ''],
  ].map(([arg, hub], i) => new StandInElement(world, 'div', { classes: i === 0 ? ['nav-item', 'active'] : ['nav-item'], dataset: { arg, hubRoutes: hub } }));
  add(new StandInElement(world, 'nav', { id: 'breadcrumb' }));
  add(new StandInElement(world, 'div', { id: 'market-pulse-bar' }));
  add(new StandInElement(world, 'div', { id: 'theme-detail-panel', dataset: { aioThemeDetailPanelRenderer: 'native' } }));
  const content = new StandInElement(world, 'main', { classes: ['content'] });
  content.scrollTop = 120;

  const listeners = { document: new Map(), window: new Map() };
  const on = (map) => (type, fn) => { if (!map.has(type)) map.set(type, []); map.get(type).push(fn); };
  const fire = (map, event) => (map.get(event.type) || []).slice().forEach((fn) => fn(event));
  let title = 'AIO Screener';
  const document = {
    readyState: 'interactive',
    get title() { return title; },
    set title(value) { title = String(value); log('title', title); },
    getElementById: (id) => elements.get(id) || null,
    createElement: (tag) => new StandInElement(world, tag),
    querySelector(selector) {
      if (selector === '.page.active') return pageEls.find((el) => el.classList.contains('active')) || null;
      if (selector === '.nav-item.active') return navs.find((el) => el.classList.contains('active')) || null;
      if (selector === '.content') return content;
      const nav = /^\.nav-item\[data-hub-routes~="([^"]*)"\]$/.exec(selector);
      if (nav) return navs.find((el) => el.dataset.hubRoutes.split(/\s+/).includes(nav[1])) || null;
      throw new Error(`stand-in document cannot answer ${selector}`);
    },
    querySelectorAll(selector) {
      if (selector === '.nav-item') return navs;
      if (selector === '.nav-item.active, .nav-item[aria-current]') return navs.filter((el) => el.classList.contains('active') || el.getAttribute?.('aria-current') != null);
      throw new Error(`stand-in document cannot answer all ${selector}`);
    },
    addEventListener: on(listeners.document),
    dispatchEvent(event) { log('event', event.type, event.detail); fire(listeners.document, event); return true; },
  };

  let url = new URL(href);
  const location = {
    get href() { return url.href; }, get hash() { return url.hash; }, get pathname() { return url.pathname; }, get search() { return url.search; },
  };
  const entries = [{ state: null, href: url.href }];
  let index = 0;
  const go = (step) => {
    index += step;
    url = new URL(entries[index].href);
    log('popstate', entries[index].state, url.hash);
    fire(listeners.window, { type: 'popstate', state: entries[index].state == null ? null : clone(entries[index].state) });
  };
  const history = {
    get state() { return entries[index].state == null ? null : clone(entries[index].state); },
    get length() { return entries.length; },
    pushState(state, _title, next) {
      log('pushState', state, String(next));
      url = new URL(String(next), url.href);
      entries.splice(index + 1);
      entries.push({ state: clone(state), href: url.href });
      index += 1;
    },
    replaceState(state, _title, next) {
      log('replaceState', state, String(next));
      url = new URL(String(next), url.href);
      entries[index] = { state: clone(state), href: url.href };
    },
    back: () => go(-1),
    forward: () => go(1),
  };

  class CustomEvent { constructor(type, init = {}) { this.type = type; this.detail = init.detail === undefined ? null : init.detail; } }
  class StandInDate extends Date {
    constructor(...args) { if (args.length) super(...args); else super(world.now); }
    static now() { return world.now; }
  }
  const schedule = (kind) => (fn, ms) => {
    const id = ++world.timerSeq;
    log(kind, ms == null ? null : ms);
    world.timers.push({ id, at: world.now + (ms || 0), fn });
    return id;
  };
  const recorded = (name, result) => (...args) => { log(name, ...args); return typeof result === 'function' ? result(...args) : result; };
  const context = vm.createContext({
    document, location, history, CustomEvent, Date: StandInDate, URL, Object, String, Array, JSON, Reflect, Math, RegExp,
    setTimeout: schedule('setTimeout'),
    clearTimeout: recorded('clearTimeout'),
    clearInterval: recorded('clearInterval'),
    requestAnimationFrame: schedule('requestAnimationFrame'),
    console: { log() {}, info() {}, warn() {}, error() {} },
    _aioLog: () => {},
    _aioPageBus: { register: (_name, type, fn) => document.addEventListener(type, fn) },
    AIO_ALL_ROUTE_PAGE_IDS: pages.slice(),
    _signalInterval: 7,
    _fundInitDone: true,
    _currentThemeId: null,
    openGlossary: recorded('openGlossary'),
    showThemeDetail: recorded('showThemeDetail'),
    showToast: recorded('showToast'),
    _aioSyncKnowledgeRouteContext: recorded('_aioSyncKnowledgeRouteContext'),
    _aioNotifyNewsSurfaceInvalidated: recorded('_aioNotifyNewsSurfaceInvalidated'),
    _aioNormalizeTickerInput: recorded('_aioNormalizeTickerInput', (value) => {
      const text = String(value || '').trim();
      if (/^\d{6}$/.test(text)) return `${text}.KS`;
      return text.toUpperCase();
    }),
    _aioTickerDisplayName: recorded('_aioTickerDisplayName', (symbol) => (symbol === '005930.KS' ? '삼성전자' : null)),
    _aioTickerSearchMiss: recorded('_aioTickerSearchMiss'),
  });
  const win = vm.runInContext('globalThis', context);
  win.window = win;
  win.addEventListener = on(listeners.window);

  Object.assign(world, {
    window: win, document, history,
    run: (code, filename = 'navigation-stand-in.js') => vm.runInContext(code, context, { filename }),
    // Advance the clock; timers due by then run in order (a timer a timer sets runs too, when it is due).
    advance(ms) {
      const until = world.now + ms;
      for (;;) {
        world.timers.sort((a, b) => a.at - b.at || a.id - b.id);
        const next = world.timers[0];
        if (!next || next.at > until) break;
        world.timers.shift();
        world.now = Math.max(world.now, next.at);
        log('timer', next.id);
        next.fn();
      }
      world.now = until;
    },
    snapshot() {
      const active = pageEls.filter((el) => el.classList.contains('active')).map((el) => el.id);
      const nav = navs.filter((el) => el.classList.contains('active')).map((el) => `${el.dataset.arg}${el.getAttribute('aria-current') ? `:${el.getAttribute('aria-current')}` : ''}`);
      const state = win.AIO?.state || {};
      return clone({
        href: url.href, historyIndex: index, historyLength: entries.length, historyState: entries[index].state,
        active, nav, breadcrumb: elements.get('breadcrumb').textContent, pulseBar: elements.get('market-pulse-bar').style.display,
        contentScrollTop: content.scrollTop, title, prevPage: win.prevPage,
        state: { prevPage: state.prevPage, currentTickerSym: state._currentTickerSym, tickerReturnRoute: state.tickerReturnRoute },
        currentTickerId: win._currentTickerId, currentTickerName: win._currentTickerName, selectionEpoch: win._aioTickerSelectionEpoch,
        pendingThemeDetail: win._aioOpenThemeDetailOnThemes, themeDetailHash: win._aioThemeDetailHash,
        signalInterval: win._signalInterval, fundInitDone: win._fundInitDone,
      });
    },
  });
  return world;
}

const PAGES = ['home', 'signal', 'breadth', 'sentiment', 'briefing', 'macro', 'fxbond', 'charts', 'fundamental', 'themes', 'portfolio', 'ticker', 'market-news', 'guide', 'principles', 'masters', 'atlas', 'screener'];

// Each step is [label, (world) => void]; the record holds the log lines the step produced and the page state after it.
export const SCENARIOS = [
  { id: 'route-plain', steps: [
    ['showPage signal', (w) => w.window.showPage('signal')],
    ['timers', (w) => w.advance(400)],
  ] },
  { id: 'route-nav-element', steps: [
    ['showPage breadth from its menu entry', (w) => w.window.showPage('breadth', w.document.querySelector('.nav-item[data-hub-routes~="signal"]'))],
  ] },
  { id: 'route-strips-knowledge-keys', href: `${BASE}?v=1&mode=map&node=nvda&period=1y#principles`, steps: [
    ['showPage macro', (w) => w.window.showPage('macro')],
  ] },
  { id: 'alias-without-address', steps: [
    ['showPage technical', (w) => w.window.showPage('technical')],
    ['showPage news', (w) => w.window.showPage('news')],
  ] },
  { id: 'alias-in-address', href: `${BASE}#technical?sym=NVDA`, steps: [
    ['showPage technical', (w) => w.window.showPage('technical')],
  ] },
  { id: 'alias-path-form', href: `${BASE}#technical/NVDA`, steps: [
    ['showPage technical', (w) => w.window.showPage('technical')],
  ] },
  { id: 'charts-pending-deep-link', steps: [
    ['showPage charts with a pending address', (w) => { w.window._aioPendingRouteHash = '#charts?view=analysis&sym=NVDA'; w.window.showPage('charts'); }],
  ] },
  { id: 'charts-pending-same-route', href: `${BASE}#charts`, steps: [
    ['history names charts', (w) => w.history.replaceState({ page: 'charts' }, '', '#charts')],
    ['showPage charts with a pending address', (w) => { w.window._aioPendingRouteHash = '#charts?view=analysis&sym=AAPL'; w.window.showPage('charts'); }],
  ] },
  { id: 'themes-detail-deep-link', href: `${BASE}#themes?theme=ai-semis`, steps: [
    ['showPage theme-detail', (w) => { w.window._currentThemeId = 'ai-semis'; w.window.showPage('theme-detail'); }],
  ] },
  { id: 'themes-pending-detail-left', steps: [
    ['a pending theme detail, then another screen', (w) => { w.window._aioOpenThemeDetailOnThemes = 'defense'; w.window.showPage('macro'); }],
  ] },
  { id: 'glossary-overlay', href: `${BASE}#glossary`, steps: [
    ['showPage glossary', (w) => w.window.showPage('glossary')],
    ['timers', (w) => w.advance(10)],
  ] },
  { id: 'unknown-route', steps: [
    ['showPage nope', (w) => w.window.showPage('nope')],
  ] },
  { id: 'untitled-route-title-retry', untitled: ['market-news'], steps: [
    ['showPage market-news', (w) => w.window.showPage('market-news')],
    ['timers', (w) => w.advance(2000)],
  ] },
  { id: 'same-route-dedup', steps: [
    ['showPage sentiment', (w) => w.window.showPage('sentiment')],
    ['again after 100 ms', (w) => { w.advance(100); w.window.showPage('sentiment'); }],
    ['again after 250 ms more', (w) => { w.advance(250); w.window.showPage('sentiment'); }],
  ] },
  { id: 'briefing-init', steps: [
    ['showPage briefing', (w) => w.window.showPage('briefing')],
    ['timers', (w) => w.advance(46000)],
  ] },
  { id: 'leaving-signal-and-fundamental', steps: [
    ['showPage signal', (w) => w.window.showPage('signal')],
    ['showPage fundamental', (w) => w.window.showPage('fundamental')],
    ['showPage home', (w) => w.window.showPage('home')],
  ] },
  { id: 'entity-scope', steps: [
    ['a selected company', (w) => { w.window._currentTickerId = 'NVDA'; w.window.AIO.state._currentTickerSym = 'NVDA'; }],
    ['showPage fundamental keeps it', (w) => w.window.showPage('fundamental')],
    ['showPage macro clears it', (w) => w.window.showPage('macro')],
  ] },
  { id: 'popstate-back-forward', steps: [
    ['showPage signal', (w) => w.window.showPage('signal')],
    ['showPage macro', (w) => { w.advance(300); w.window.showPage('macro'); }],
    ['back', (w) => { w.advance(300); w.history.back(); }],
    ['back', (w) => { w.advance(300); w.history.back(); }],
    ['forward', (w) => { w.advance(300); w.history.forward(); }],
  ] },
  { id: 'popstate-hash-only', steps: [
    ['an address step without state', (w) => { w.history.pushState(null, '', '#ticker/NVDA?view=outlook'); w.history.pushState(null, '', '#zzz'); }],
    ['back to #ticker/NVDA', (w) => w.history.back()],
    ['forward to #zzz', (w) => { w.advance(300); w.history.forward(); }],
  ] },
  { id: 'popstate-alias-state', steps: [
    ['an entry naming an alias', (w) => { w.history.pushState({ page: 'news?x=1' }, '', '#news'); w.history.pushState({ page: 'home' }, '', '#home'); }],
    ['back', (w) => w.history.back()],
  ] },
  { id: 'ticker-known', steps: [
    ['showPage themes', (w) => w.window.showPage('themes')],
    ['showTicker nvda', (w) => { w.advance(300); w.window.showTicker(' nvda '); }],
  ] },
  { id: 'ticker-unlisted', steps: [
    ['showPage screener', (w) => w.window.showPage('screener')],
    ['showTicker 005930', (w) => { w.advance(300); w.window.showTicker('005930'); }],
    ['showTicker ZZZZ (no name anywhere)', (w) => { w.advance(300); w.window.showTicker('zzzz'); }],
  ] },
  { id: 'ticker-refused', steps: [
    ['showTicker with a name', (w) => w.window.showTicker('삼성 전자!!')],
    ['showTicker with a name, no miss handler', (w) => { delete w.window._aioTickerSearchMiss; w.window.showTicker('$$'); }],
  ] },
  { id: 'ticker-origin-inside-stock', steps: [
    ['showPage fundamental', (w) => w.window.showPage('fundamental')],
    ['showTicker AAPL', (w) => { w.advance(300); w.window.showTicker('AAPL'); }],
  ] },
  { id: 'ticker-from-screener-and-portfolio', steps: [
    ['screener opener', (w) => w.openers.screener('MSFT')],
    ['portfolio opener', (w) => { w.advance(300); w.openers.portfolio('TSLA'); }],
  ] },
];

// install(world) puts navigation on the stand-in window and returns { screener, portfolio }: the two openers that set
// the origin screen first (the screener's row press and the portfolio's watchlist row).
export function runScenarios(install) {
  const out = {};
  for (const scenario of SCENARIOS) {
    const world = makeWorld({ href: scenario.href, pages: PAGES, untitled: scenario.untitled });
    world.openers = install(world);
    const record = { boot: { log: world.log.splice(0), state: world.snapshot() }, steps: [] };
    for (const [label, step] of scenario.steps) {
      let error = null;
      try { step(world); } catch (e) { error = String(e && e.message || e); }
      record.steps.push({ label, log: world.log.splice(0), error, state: world.snapshot() });
    }
    out[scenario.id] = record;
  }
  return out;
}
