// v61.02 review batch, stream w9-shell: the shell's one rule per concern — the menu mark (A-14), the scroll on entering a
// screen (C-24), a term's first use on the face (A-11/UX-01), the menu's one-line questions (UX-06) and decorative CSS
// text (C-06). Each case fails on the code before this batch.
import { readFileSync } from 'node:fs';
import path from 'node:path';

export default async function run({ root, load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${typeof detail === 'string' ? detail : JSON.stringify(detail)})` : ''}`); };
  const hubs = await load('src/ui/navigation/route-hubs.js');

  // 1. A-14: the menu marks the screen that holds the committed route, and only it.
  const item = (hub) => {
    const classes = new Set(); const attrs = new Map();
    return { dataset: { hub }, classList: { toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)), contains: (c) => classes.has(c), add: (c) => classes.add(c) }, setAttribute: (k, v) => attrs.set(k, v), removeAttribute: (k) => attrs.delete(k), getAttribute: (k) => attrs.get(k) ?? null };
  };
  const menu = ['today', 'market', 'charts', 'themes', 'screener', 'stock', 'portfolio', 'learn'].map(item);
  const doc = { querySelectorAll: (s) => (s === '.nav-item' ? menu : []) };
  menu[4].classList.add('active'); menu[4].setAttribute('aria-current', 'page'); // 스크리너 left marked by a previous screen
  const marked = () => menu.filter((m) => m.classList.contains('active')).map((m) => m.dataset.hub);
  ok(typeof hubs.markMenu === 'function', 'v61.02 the menu mark has one owner (route-hubs.js markMenu)');
  if (typeof hubs.markMenu === 'function') {
    hubs.markMenu(doc, 'ticker');
    ok(marked().join() === 'stock' && menu[5].getAttribute('aria-current') === 'page' && menu[4].getAttribute('aria-current') === null, 'v61.02 opening a stock marks 종목 alone and clears the previous screen', marked());
    hubs.markMenu(doc, 'fundamental'); ok(marked().join() === 'stock', 'v61.02 재무 공시 is the 종목 screen in the menu', marked());
    hubs.markMenu(doc, 'theme-detail'); ok(marked().join() === 'themes', 'v61.02 a theme detail marks 테마와 섹터', marked());
    hubs.markMenu(doc, 'guide'); ok(marked().length === 0, 'v61.02 도움말 marks no menu item (the topbar button marks it)', marked());
  }
  // The static menu (index.html data-hub-routes, read by showPage before the modules run) names the same routes as
  // ROUTE_HUBS; an extra id must be an alias of one of them (technical → charts).
  const html = readFileSync(path.join(root, 'index.html'), 'utf8');
  const core = readFileSync(path.join(root, 'js/aio-core.js'), 'utf8');
  const aliases = Object.fromEntries([...(core.match(/canonical: \{([^}]*)\}/)?.[1] || '').matchAll(/'?([\w-]+)'?: '([\w-]+)'/g)].map((m) => [m[1], m[2]]));
  for (const m of html.matchAll(/class="nav-item"[^>]*data-hub="([\w-]+)" data-hub-routes="([^"]*)"/g)) {
    const hub = hubs.ROUTE_HUBS.find((h) => h.id === m[1]);
    const own = (hub?.routes || []).filter((r) => hubs.menuHubFor?.(r.id) === hub.id).map((r) => r.id);
    const listed = m[2].split(/\s+/).filter(Boolean);
    const stray = listed.filter((id) => !own.includes(id) && !own.includes(aliases[id]));
    const missing = own.filter((id) => !listed.includes(id));
    ok(!stray.length && !missing.length, `v61.02 the static menu item ${m[1]} lists exactly its screen's routes`, { stray, missing });
  }

  // 2. C-24: only a history traversal restores a remembered position; an address typed to a new hash starts at the top.
  const { installRouteScrollMemory } = await load('src/ui/navigation/scroll-memory.js');
  const world = () => {
    const listeners = new Map(); const on = (t, f) => listeners.set(t, [...(listeners.get(t) || []), f]); const off = () => {};
    const fire = (t, e = {}) => (listeners.get(t) || []).forEach((f) => f({ type: t, ...e }));
    const content = { scrollTop: 0, addEventListener: on, removeEventListener: off };
    let route = 'home'; const timers = [];
    const rootObj = { setTimeout: (f) => { timers.push(f); return timers.length; }, clearTimeout: () => {}, addEventListener: on, removeEventListener: off, location: { hash: '#home' } };
    const documentRef = { getElementById: (id) => (id === 'main-content' ? content : null), querySelector: () => content, addEventListener: on, removeEventListener: off };
    installRouteScrollMemory({ root: rootObj, documentRef, activeRoute: () => route });
    const flush = () => { for (let i = 0; i < 20 && timers.length; i++) timers.splice(0).forEach((f) => f()); };
    const go = (next, popstate) => { route = next; content.scrollTop = 0; if (popstate) fire('popstate', popstate); fire('aio:navigationCommitted', { detail: { routeId: next } }); flush(); };
    return { content, fire, go, scroll: (y) => { content.scrollTop = y; fire('scroll'); } };
  };
  const typed = world(); typed.scroll(1500); typed.go('signal'); typed.go('home', { state: null });
  ok(typed.content.scrollTop === 0, 'v61.02 entering 오늘 by a typed address starts at the top, like the tab bar', typed.content.scrollTop);
  const back = world(); back.scroll(900); back.go('signal'); back.go('home', { state: { page: 'home' } });
  ok(back.content.scrollTop === 900, 'v61.02 Back to a screen still restores where the reader was', back.content.scrollTop);

  // 3. A-11/UX-01: a term's first use on the face is marked even when a fold (raw table) printed it earlier.
  globalThis.NodeFilter ||= { SHOW_TEXT: 4, FILTER_ACCEPT: 1, FILTER_REJECT: 2 };
  globalThis.CSS ||= { escape: (value) => String(value) };
  const { markTerms } = await load('src/ui/components/term-marks.js');
  class Text { constructor(v) { this.nodeValue = v; this.parent = null; } get parentElement() { return this.parent; }
    splitText(at) { const rest = new Text(this.nodeValue.slice(at)); this.nodeValue = this.nodeValue.slice(0, at); const l = this.parent.children; l.splice(l.indexOf(this) + 1, 0, rest); rest.parent = this.parent; return rest; }
    replaceWith(n) { const l = this.parent.children; l[l.indexOf(this)] = n; n.parent = this.parent; } }
  const all = [];
  class El { constructor(tag, cls = '') { this.tag = tag; this.className = cls; this.children = []; this.parent = null; this.dataset = {}; this.attrs = {}; this.tabIndex = -1; all.push(this); }
    get ownerDocument() { return fdoc; } setAttribute(k, v) { this.attrs[k] = v; }
    set textContent(v) { this.children = [new Text(v)]; this.children[0].parent = this; }
    get textContent() { return this.children.map((c) => (c instanceof Text ? c.nodeValue : c.textContent)).join(''); }
    getClientRects() { return [1]; }
    matches(part) { const m = part.match(/^([a-z]*)((?:\.[\w-]+)*)(\[[\w-]+\])?$/); if (!m) return false; const [, tag, classes, attr] = m; if (tag && tag !== this.tag) return false; if (attr) return attr.slice(1, -1).replace(/^data-/, '').replace(/-(\w)/g, (_, c) => c.toUpperCase()) in this.dataset; return classes.split('.').filter(Boolean).every((c) => this.className.split(/\s+/).includes(c)); }
    closest(sel) { const parts = sel.split(',').map((p) => p.trim()); for (let n = this; n; n = n.parent) if (parts.some((p) => n.matches(p))) return n; return null; }
    contains(n) { for (let x = n; x; x = x.parent) if (x === this) return true; return false; }
    querySelectorAll(sel) { const term = sel.match(/data-term="([^"]+)"/)?.[1]; return all.filter((e) => e.className === 'aio-term' && e.dataset.term === term && this.contains(e)); } }
  const fdoc = { defaultView: { getComputedStyle: () => ({ display: 'block' }) }, createElement: (t) => new El(t),
    createTreeWalker: (r, _s, f) => { const ts = []; const walk = (n) => { for (const c of n.children) { if (c instanceof Text) { if (f.acceptNode(c) === 1) ts.push(c); } else walk(c); } }; walk(r); let i = 0; return { nextNode: () => ts[i++] || null }; } };
  const el = (tag, cls, kids) => { const e = new El(tag, cls); for (const k of kids) { k.parent = e; e.children.push(k); } return e; };
  const foldCell = el('td', '', [new Text('하이일드−투자등급 270bp, 1년 기록 상위 2%로 부담 쪽 끝에 가깝습니다.')]);
  const fold = el('details', 'ind-fold', [el('table', '', [foldCell])]);
  const face = el('p', '', [new Text('미국 10년 금리는 20거래일 동안 -7bp 움직여 평소 범위 안에 있습니다.')]);
  const page = el('main', '', [fold, face]);
  markTerms(page, null, fdoc);
  const faceMark = face.children.find((c) => c.className === 'aio-term' && c.dataset.term === 'bp');
  ok(!!faceMark && faceMark.textContent === '-7bp', 'v61.02 a term is marked at its first use on the face, not only inside an earlier raw-table fold', face.textContent);

  // 4. UX-06: every menu screen answers one short question; the line is plain text.
  for (const hub of hubs.ROUTE_HUBS) ok(typeof hub.hint === 'string' && hub.hint.length > 0 && hub.hint.length <= 20 && !/[\u{1F300}-\u{1FAFF}☀-➿]/u.test(hub.hint), `v61.02 the menu item ${hub.label} carries its one-line question`, hub.hint);

  // 5. C-06: a text-bearing content: needs the alt-text form; a card table's column label stays text.
  const gc = await load('scripts/ci-generated-content-check.mjs');
  ok(gc.findings('a.css', '.x::after { content: \'›\'; }').length === 1, 'v61.02 a decorative glyph in content: without alt text fails the generated-content gate');
  ok(gc.findings('a.css', '.x::after { content: \'›\'; content: \'›\' / \'\'; }').length === 0 && gc.findings('a.css', 'td[data-label]::before { content: attr(data-label); }').length === 0
    && gc.findings('a.css', '.x::after { content: \'\'; }').length === 0, 'v61.02 the alt form, a card-table column label and an empty content pass');
}
