// A stand-in page for the price state and its DOM sinks (src/data/price-store.js, src/ui/components/live-quote-sinks.js,
// the applyLiveQuotes composition in src/app/data-engine-globals.js). The page functions the store and the sinks call
// are deterministic stubs; every DOM write, event, timer, storage write and page call lands in one ordered log, and
// `snapshot()` returns the price state the batch left. scenarios.mjs drives it; expected.json is what the classic
// js/aio-data.js / js/aio-core.js functions wrote for the same steps.
export const NOW = Date.parse('2026-11-30T15:00:00Z');
const SEC = Math.floor(NOW / 1000);
export { SEC };

const RealDate = Date;
export class FixedDate extends RealDate {
  constructor(...args) { if (args.length) super(...args); else super(NOW); }
  static now() { return NOW; }
  // Local-zone renderings are pinned to UTC so the record does not depend on the machine's zone.
  toLocaleTimeString(locale, opts) { return super.toLocaleTimeString(locale, { timeZone: 'UTC', ...(opts || {}) }); }
}

export const clone = (value) => JSON.parse(JSON.stringify(value, (_, v) => (typeof v === 'function' ? '[fn]' : v === undefined ? '[undefined]' : (typeof v === 'number' && !Number.isFinite(v)) ? String(v) : v)) ?? 'null');

// ── a small element tree: compound selectors ([a], [a="v"], .c, #id, tag), comma lists, closest, descendant queries ──
function parseCompound(sel) {
  const parts = [];
  const re = /#([\w-]+)|\.([\w-]+)|\[([\w-]+)(?:="([^"]*)")?\]|^([a-z][\w-]*)/gi;
  for (const m of sel.matchAll(re)) {
    if (m[1]) parts.push((el) => el.attrs.id === m[1]);
    else if (m[2]) parts.push((el) => el._classes.has(m[2]));
    else if (m[3]) parts.push(m[4] === undefined ? (el) => m[3] in el.attrs : (el) => el.attrs[m[3]] === m[4]);
    else if (m[5]) parts.push((el) => el.tag === m[5].toLowerCase());
  }
  return (el) => parts.every((p) => p(el));
}
const matcher = (selector) => {
  const alts = String(selector).split(',').map((s) => parseCompound(s.trim()));
  return (el) => alts.some((m) => m(el));
};

class Element {
  constructor(world, tag, attrs = {}, children = [], text = '') {
    this.world = world; this.tag = tag; this.attrs = { ...attrs }; this.parentNode = null;
    this._classes = new Set(String(attrs.class || '').split(/\s+/).filter(Boolean));
    delete this.attrs.class;
    this._children = []; this._text = text; this._title = '';
    children.forEach((c) => this.append(c));
    const self = this;
    this.classList = {
      add: (...names) => { names.forEach((n) => self._classes.add(n)); self.rec('class+', ...names); },
      remove: (...names) => { names.forEach((n) => self._classes.delete(n)); self.rec('class-', ...names); },
      toggle: (name, force) => { const on = force === undefined ? !self._classes.has(name) : !!force; if (on) self._classes.add(name); else self._classes.delete(name); self.rec('class~', name, on); return on; },
      contains: (name) => self._classes.has(name)
    };
    const style = {};
    this.style = new Proxy(style, { set(target, prop, value) { target[prop] = value; self.rec('style', prop, value); return true; } });
  }
  get label() { return this.attrs['data-fx'] || this.attrs.id || this.tag; }
  rec(op, ...args) { this.world.log.push([op, this.label, ...clone(args)]); }
  append(child) { child.parentNode = this; this._children.push(child); return child; }
  get children() { return this._children; }
  get id() { return this.attrs.id || ''; }
  get className() { return [...this._classes].join(' '); }
  set className(v) { this._classes = new Set(String(v).split(/\s+/).filter(Boolean)); this.rec('className', v); }
  get textContent() { return this._children.length ? this._children.map((c) => c.textContent).join('') : this._text; }
  set textContent(v) { this._children = []; this._text = String(v); this.rec('text', this._text); }
  set innerHTML(v) { this._children = []; this._text = String(v).replace(/<[^>]*>/g, ''); this.rec('html', String(v)); }
  get title() { return this._title; }
  set title(v) { this._title = String(v); this.rec('title', this._title); }
  get offsetWidth() { return 0; }
  getAttribute(name) { return name in this.attrs ? this.attrs[name] : null; }
  hasAttribute(name) { return name in this.attrs; }
  setAttribute(name, value) { this.attrs[name] = String(value); this.rec('attr', name, String(value)); }
  descendants() { const out = []; const walk = (el) => el._children.forEach((c) => { out.push(c); walk(c); }); walk(this); return out; }
  querySelectorAll(sel) { const m = matcher(sel); return this.descendants().filter(m); }
  querySelector(sel) { return this.querySelectorAll(sel)[0] || null; }
  closest(sel) { const m = matcher(sel); for (let el = this; el && el.tag !== '#document'; el = el.parentNode) if (m(el)) return el; return null; }
}

// The page: one element of each sink kind the store and the sinks write, inside the screens that fence or scope them.
function buildPage(world) {
  const h = (tag, attrs, children = [], text = '') => new Element(world, tag, attrs, children, text);
  const doc = h('#document', {});
  doc.append(h('body', {}, [
    h('section', { id: 'page-home' }, [
      h('span', { 'data-fx': 'gspc-price', 'data-live-price': '^GSPC' }, [], '—'),
      h('span', { 'data-fx': 'gspc-chg', 'data-live-chg': '^GSPC' }, [], '--'),
      h('span', { 'data-fx': 'gspc-futures', 'data-idx-futures': '^GSPC' }),
      h('div', { id: 'snap-gspc' }),
      h('div', { id: 'snap-btc' }),
      h('span', { 'data-fx': 'nvda-price', 'data-live-price': 'NVDA' }, [], '150.00'),
      h('span', { 'data-fx': 'nvda-chg', 'data-live-chg': 'NVDA' }, [], '…'),
      h('div', { 'data-fx': 'aapl-pill', 'data-live-price': 'AAPL' }, [h('b', { 'data-fx': 'aapl-pill-price', class: 'pill-price' }, [], '0')]),
      h('span', { 'data-fx': 'nvda-52w', 'data-live-field': 'NVDA:fiftyTwoWeekHigh' }, [], '-'),
      h('span', { 'data-fx': 'aapl-field-price', 'data-live-field': 'AAPL:price' }, [], '로딩'),
      h('span', { 'data-fx': 'nvda-field-pct', 'data-live-field': 'NVDA:changePct' }, [], '-'),
      h('span', { 'data-fx': 'missing-field', 'data-live-field': 'ZZZZ:price' }, [], '...'),
      h('span', { 'data-fx': 'missing-price', 'data-live-price': 'ZZZZ' }, [], '—'),
      h('span', { 'data-fx': 'btc-pct-abs', 'data-live-pct': 'BTC-USD', 'data-chg-unit': 'abs' }, [], '—'),
      h('span', { 'data-fx': 'tnx-chg-bp', 'data-live-chg': '^TNX', 'data-chg-unit': 'bp' }, [], '—'),
      h('span', { 'data-fx': 'vix-badge', 'data-vix-badge': '' }, [], 'VIX —'),
      h('span', { 'data-fx': 'krw-price-shell', 'data-live-price': 'KRW=X' }, [], '—'),
      h('span', { 'data-fx': 'dxy-chg', 'data-live-chg': 'DX-Y.NYB' }, [], '—')
    ]),
    h('section', { id: 'page-kr' }, [
      h('div', { class: 'aio-widget' }, [
        h('div', { class: 'widget-title' }, [], 'KOSPI 상위 상승'),
        h('div', { class: 'kr-screen-card', 'data-fx': 'kr-card' }, [h('span', { 'data-fx': 'samsung-chg', 'data-live-chg': '005930.KS' }, [], '—')])
      ]),
      h('span', { 'data-fx': 'kospi-price', 'data-live-price': '^KS11' }, [], '—'),
      h('span', { 'data-fx': 'kospi-prev', 'data-live-prev-close': '^KS11' }, [], '—'),
      h('div', { class: 'kr-idx-card', 'data-fx': 'kospi-card' }, [h('span', { 'data-fx': 'kospi-change', 'data-live-kr-change': '^KS11' }, [], '—')]),
      h('div', { id: 'kr-integrated-macro' }, [h('span', { 'data-fx': 'kr-macro-cpi', 'data-snap': 'cpi', 'data-live-price': 'KRW=X' }, [], '—')])
    ]),
    h('section', { id: 'page-macro', 'data-aio-architecture-renderer': 'native' }, [
      h('span', { 'data-fx': 'macro-tnx', 'data-live-price': '^TNX' }, [], '—')
    ]),
    h('section', { id: 'page-fxbond', 'data-aio-architecture-renderer': 'native' }, [
      h('span', { 'data-fx': 'fxbond-krw', 'data-live-price': 'KRW=X' }, [], '—')
    ])
  ]));
  return {
    tag: '#document',
    body: doc._children[0],
    querySelectorAll: (sel) => doc.querySelectorAll(sel),
    querySelector: (sel) => doc.querySelector(sel),
    getElementById: (id) => doc.descendants().find((el) => el.attrs.id === id) || null,
    dispatchEvent: (event) => { world.log.push(['document.dispatchEvent', event.type, clone(event.detail)]); return true; },
    addEventListener() {}
  };
}

// The page functions the store and its sinks call that live in other modules (classic aio-core helpers, the evidence
// and truth evaluators). They are recorded, deterministic and the same for the classic and the module run.
export function pageStubs(log) {
  const rec = (name, fn) => (...args) => { log.push([name, ...clone(args)]); return fn ? fn(...args) : undefined; };
  const metricTs = (v) => {
    if (v == null || v === '') return null;
    const n = typeof v === 'number' ? v : Date.parse(v);
    if (!Number.isFinite(n) || n <= 0) return null;
    return n < 1e12 ? n * 1000 : n;
  };
  const sourceKind = (src) => (/^live:/.test(String(src || '')) ? 'LIVE' : /snapshot|fallback/.test(String(src || '')) ? 'SNAPSHOT' : 'UNAVAILABLE');
  return {
    _aioMetricTs: metricTs,
    makeMetric: (value, source, ts, policyKey, extra) => {
      const ageMs = ts == null ? null : NOW - ts;
      const freshness = ts == null ? 'unknown' : ageMs <= 900000 ? 'live' : 'delayed-stale';
      return { value, source, ts, policyKey, freshness, timestampValid: ts != null, ageMs, stale: freshness !== 'live', ...(extra || {}) };
    },
    evaluateMetric: (m) => ({ ...m, evaluated: true }),
    _aioDecisionSourceKind: sourceKind,
    _aioExplicitDecisionUse: (v) => v === true || /^decision$/i.test(String(v || '')),
    _aioDecisionQualityReady: (m) => !!(m && !m.stale),
    _aioStrictFinite: (v) => (typeof v === 'number' ? (Number.isFinite(v) ? v : null) : typeof v === 'string' && v.trim() && Number.isFinite(Number(v)) ? Number(v) : null),
    _aioLog: rec('_aioLog'),
    sourceKind
  };
}

export function makeWorld(spec = {}) {
  const log = [];
  const timers = [];
  let timerSeq = 0;
  const stubs = pageStubs(log);
  const rec = (name, fn) => (...args) => { log.push([name, ...clone(args)]); return fn ? fn(...args) : undefined; };
  const storage = { ...(spec.storage || {}) };
  const root = {
    ...stubs,
    console: { log: (...a) => log.push(['console.log', a.map(String).join(' ')]) },
    setTimeout: (fn, ms) => { timerSeq += 1; log.push(['setTimeout', ms]); timers.push({ fn, id: timerSeq }); return timerSeq; },
    clearTimeout: rec('clearTimeout'),
    localStorage: {
      getItem: (k) => (k in storage ? storage[k] : null),
      setItem: (k, v) => { storage[k] = String(v); log.push(['localStorage.setItem', k, JSON.parse(v)]); },
      removeItem: (k) => { delete storage[k]; log.push(['localStorage.removeItem', k]); }
    },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init && init.detail; } },
    Event: class { constructor(type) { this.type = type; } },
    dispatchEvent: (event) => { log.push(['window.dispatchEvent', event.type, clone(event.detail)]); return true; },
    _getUsSession: () => spec.session || 'closed',
    applyDataSnapshot: (snap) => { log.push(['applyDataSnapshot', snap ? clone({ spx: snap.spx, spxPct: snap.spxPct, vix: snap.vix, kospi: snap.kospi, kospiPrev: snap.kospiPrev, krwRound: snap.krwRound }) : null]); },
    AIO_OPERATIONAL_DATA_CONTRACT: {
      evaluateMetric: (o) => ({ sourceKind: stubs.sourceKind(o.source), allowedUse: o.policyKey === 'quote' && /^live:/.test(String(o.source)) ? 'reference' : null })
    },
    AIO_CRITICAL_10_PAGE_IDS: ['home', 'kr'],
    DATA_SNAPSHOT: spec.noSnapshot ? undefined : { _fieldTs: {}, _fallback: { spx: 6000, kospi: 2500 }, vix: spec.snapshotVix != null ? spec.snapshotVix : null, ...(spec.dataSnapshot || {}) },
    SCREENER_DB: spec.screener ? clone(spec.screener) : [],
    _aioHistory: spec.history ? clone(spec.history) : [],
    AIO: {
      recordCrossSourceQuote: rec('recordCrossSourceQuote'),
      annotateLiveDataSinks: (scope, opts) => { log.push(['annotateLiveDataSinks', scope && scope.tag === '#document' ? 'document' : scope && scope.label, clone(opts)]); },
      isOperationalQuoteSource: (s) => /^live:/.test(String(s || '')),
      evaluateDataTruth: (sym, d, ds) => {
        const snap = ds && /snapshot/.test(String(ds.source || ''));
        return { status: !d || !(Number(d.price) > 0) ? 'blocked' : snap ? 'warn' : 'ok', decisionUse: !!(d && d.allowedUse === 'decision'), confidence: 'fixture', issues: snap ? ['non_operational_source:snapshot'] : [], warnings: d && d.stale ? ['stale'] : [] };
      }
    }
  };
  if (!spec.noBasis) {
    // src/data/quote-basis.js: a Korean symbol with a provider previous close is verified against it; `krUnverified`
    // names the ones withheld. Everything else keeps the provider pair unless a held close applies.
    root.AIO.quoteBasis = {
      batch: (quotes, revision, now) => {
        log.push(['quoteBasis.batch', quotes.map((q) => q.symbol), revision, now]);
        return (q, price, pct, held) => {
          if (held) return { quote: held.quote, pct: held.pct, kr: null };
          if (!/(\.KS|\.KQ|\^KS11|\^KQ11)$/.test(q.symbol)) return { quote: q, pct, kr: null };
          const prev = q.regularMarketPreviousClose || q.chartPreviousClose || null;
          const unverified = (spec.krUnverified || []).includes(q.symbol);
          if (!prev && !unverified) return { quote: q, pct, kr: null };
          return { quote: q, pct: unverified ? null : (prev ? (price - prev) / prev * 100 : pct), kr: unverified
            ? { status: 'unverified', basis: 'unknown', prevClose: null, basisDate: null, session: 'regular', providerPrev: prev, providerPct: pct }
            : { status: 'verified', basis: 'krx-history-close', prevClose: prev, basisDate: '2026-11-27', session: 'regular', providerPrev: prev, providerPct: pct } };
        };
      }
    };
  }
  if (spec.fetchLiveQuotes) {
    root.fetchLiveQuotes = (symbols) => { log.push(['fetchLiveQuotes', clone(symbols)]); return Promise.resolve().then(() => { root.applyLiveQuotes(clone(spec.fetchLiveQuotes)); }); };
  }
  root.document = buildPage({ log });
  root.window = root;
  const snapshot = () => clone({
    liveData: root._liveData, dataSource: root._dataSource, quoteTimestamps: root._quoteTimestamps, previousPrices: root._previousPrices,
    extHours: root._extHoursData, fxPrevClose: root._fxPrevClose, krConflicts: root._aioKrQuoteConflicts, pending: root._aioQuotePending,
    epoch: root.AIO._quoteBatchEpoch, staticBlocked: root.AIO._lastStaticQuoteFallbackBlocked, dataSnapshot: root.DATA_SNAPSHOT,
    priceStore: root.PriceStore && { data: root.PriceStore._data, stats: root.PriceStore._stats, rejected: root.PriceStore._rejected, published: root.PriceStore._published },
    screener: root.SCREENER_DB, storage
  });
  const runTimers = () => { while (timers.length) { const t = timers.shift(); log.push(['fire', t.id]); t.fn(); } };
  return { root, log, stubs, snapshot, runTimers };
}
