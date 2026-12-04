// The page side of scripts/ci-reflection-browser-sweep.mjs: settle a route, open its folds, walk its in-route switches
// (page views, role=tab, data-period) and collect what every block prints — text units, hover titles, aria-labels and the
// live-quote cells — keyed by the nearest id-bearing container under the route's page root (the ids the route-owners
// registry names as surfaces are marked). Read-only: the only page actions are the clicks a reader would make.

// Loading copy a block shows before its data (scripts/../.claude/skills/verify-aio/scripts/lib/drive.mjs PLACEHOLDER, plus
// the shell's other waiting words). A block whose whole text is one of these is in an empty/placeholder state.
export const PLACEHOLDER_SOURCE = '^(?:—|-|–|N/A|판정 대기|대기 중|계산 중|불러오는 중|확인 중|수신 중|로딩 중|.*불러오는 중입니다\\.?|.*기다리는 중입니다\\.?|.*계산하는 중입니다\\.?|.*준비 중입니다\\.?)$';

// Installed once per page before any script: counts DOM mutations so the driver can tell a quiet page from a busy one.
export function mutationCounterScript() {
  const start = () => {
    window.__rbsMutations = 0;
    const observer = new MutationObserver((records) => { window.__rbsMutations += records.length; });
    observer.observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['title', 'aria-label', 'hidden', 'open', 'class'] });
  };
  if (document.documentElement) start(); else document.addEventListener('DOMContentLoaded', start, { once: true });
}

/**
 * Wait until the page is quiet: no DOM mutation and no in-flight local request for `quietMs`, at most `maxMs`.
 * `inflight()` is the driver's count of the page's pending same-origin requests.
 */
export async function settle(page, { inflight = () => 0, quietMs = 800, maxMs = 15000, pollMs = 200 } = {}) {
  const started = Date.now();
  let last = -1;
  let quietSince = Date.now();
  while (Date.now() - started < maxMs) {
    let count;
    try { count = await page.evaluate(() => window.__rbsMutations || 0); } catch (_) { return { settled: false, ms: Date.now() - started, reason: 'page gone' }; }
    if (count !== last || inflight() > 0) { last = count; quietSince = Date.now(); }
    else if (Date.now() - quietSince >= quietMs) return { settled: true, ms: Date.now() - started };
    await page.waitForTimeout(pollMs);
  }
  return { settled: false, ms: Date.now() - started, reason: 'mutations or requests never stopped' };
}

/** Open every closed <details> under the active page (and extra roots), nested ones too. Returns how many opened. */
export async function openFolds(page, extraRoots = []) {
  return page.evaluate((extra) => {
    let opened = 0;
    const roots = [document.querySelector('.page.active'), ...extra.map((s) => document.querySelector(s))].filter(Boolean);
    for (let pass = 0; pass < 4; pass += 1) {
      let now = 0;
      for (const root of roots) for (const d of root.querySelectorAll('details:not([open])')) { d.open = true; now += 1; }
      opened += now;
      if (!now) break;
    }
    return opened;
  }, extraRoots);
}

/**
 * The in-route switches of the active page, in document order: page views (the hidden `.page-views` row the hub line
 * mirrors), role=tab controls and data-period buttons. Each has a stable signature so it can be found again after a
 * re-render. The hub's own route tabs (#aio-hub-tabs) are other routes and are left out.
 */
export async function discoverSwitches(page) {
  return page.evaluate(() => {
    const root = document.querySelector('.page.active');
    if (!root) return [];
    const out = [];
    const seen = new Set();
    const label = (el) => (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    const group = (el) => { const g = el.closest('[role=tablist], [id]'); return g && g !== root ? (g.id || g.getAttribute('aria-label') || 'tablist') : root.id; };
    const push = (kind, el, value) => {
      const sig = `${kind}|${group(el)}|${value || label(el)}`;
      if (seen.has(sig) || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
      seen.add(sig);
      out.push({ kind, sig, group: group(el), value: value || '', label: label(el), selected: el.getAttribute('aria-selected') === 'true' || el.classList.contains('active') || el.getAttribute('aria-pressed') === 'true' });
    };
    for (const el of root.querySelectorAll(':scope > .page-views > [data-view]')) push('view', el, el.dataset.view);
    for (const el of root.querySelectorAll('[role=tab]')) if (!el.closest('.page-views')) push('tab', el, el.dataset.view || el.dataset.tab || '');
    for (const el of root.querySelectorAll('button[data-period]')) push('period', el, el.dataset.period);
    return out;
  });
}

/** Click the switch with this signature (found again by the same rules); false when it is gone. */
export async function clickSwitch(page, sw) {
  return page.evaluate((target) => {
    const root = document.querySelector('.page.active');
    if (!root) return false;
    const label = (el) => (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    const group = (el) => { const g = el.closest('[role=tablist], [id]'); return g && g !== root ? (g.id || g.getAttribute('aria-label') || 'tablist') : root.id; };
    const pool = target.kind === 'view' ? root.querySelectorAll(':scope > .page-views > [data-view]')
      : target.kind === 'tab' ? root.querySelectorAll('[role=tab]') : root.querySelectorAll('button[data-period]');
    for (const el of pool) {
      const value = target.kind === 'view' ? el.dataset.view : target.kind === 'period' ? el.dataset.period : (el.dataset.view || el.dataset.tab || '');
      const sig = `${target.kind}|${group(el)}|${value || label(el)}`;
      if (sig === target.sig) { el.click(); return true; }
    }
    return false;
  }, sw);
}

/**
 * Everything the active page (plus `extraRoots`) prints, keyed by block. A text unit is a rendered element that holds text
 * of its own, read without the text of nested units, so a fact appears in one unit only. Hover titles and aria-labels are
 * units of their own kind. Live-quote cells ([data-live-price|chg|pct]) are listed with their symbol and stamps.
 */
export async function collectPage(page, { surfaceIds = [], extraRoots = [] } = {}) {
  return page.evaluate(({ surfaceIds, extraRoots, placeholder }) => {
    const pageRoot = document.querySelector('.page.active');
    if (!pageRoot) return { route: null, blocks: {}, units: [], live: [] };
    const roots = [pageRoot, ...extraRoots.map((s) => document.querySelector(s)).filter((el) => el && !pageRoot.contains(el))];
    const surfaces = new Set(surfaceIds);
    const PH = new RegExp(placeholder);
    const shown = (el) => (typeof el.checkVisibility === 'function' ? el.checkVisibility({ visibilityProperty: true, opacityProperty: false }) : el.getClientRects().length > 0);
    // A unit with no id-bearing container below the page root is keyed by the root's child that holds it.
    const blockOf = (el) => {
      let child = null;
      for (let n = el; n; n = n.parentElement) {
        if (roots.includes(n)) { if (!child) return n.id || 'page'; const cls = String(child.className || '').split(/\s+/).filter(Boolean)[0]; return `${n.id}>${child.tagName.toLowerCase()}${cls ? `.${cls}` : ''}[${[...n.children].indexOf(child)}]`; }
        if (n.id) return n.id;
        child = n;
      }
      return pageRoot.id;
    };
    const INLINE = new Set(['inline', 'contents']);
    const targets = new Set();
    for (const root of roots) {
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        if (!node.nodeValue.trim()) continue;
        let el = node.parentElement;
        if (!el || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(el.tagName)) continue;
        while (el && !roots.includes(el) && INLINE.has(getComputedStyle(el).display)) el = el.parentElement;
        if (el) targets.add(el);
      }
    }
    const ownText = (el) => {
      let out = '';
      const walk = (n) => {
        for (const child of n.childNodes) {
          if (child.nodeType === 3) out += child.nodeValue;
          else if (child.nodeType === 1) {
            if (targets.has(child) && child !== el) { out += ' '; continue; }
            if (/^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(child.tagName)) continue;
            if (getComputedStyle(child).display === 'none') continue;
            const block = !INLINE.has(getComputedStyle(child).display);
            if (block) out += ' ';
            walk(child);
            if (block) out += ' ';
          }
        }
      };
      walk(el);
      return out.replace(/\s+/g, ' ').trim();
    };
    const units = [];
    const blocks = {};
    const touch = (id) => (blocks[id] ||= { id, surface: surfaces.has(id), texts: [], units: 0 });
    for (const el of targets) {
      if (!shown(el)) continue;
      const text = ownText(el);
      if (!text) continue;
      const block = blockOf(el);
      touch(block).texts.push(text);
      blocks[block].units += 1;
      units.push({ block, kind: 'text', text: text.slice(0, 700), tag: el.tagName.toLowerCase(), id: el.id || null });
    }
    for (const root of roots) for (const el of root.querySelectorAll('[title], [aria-label]')) {
      if (!shown(el)) continue;
      const block = blockOf(el);
      for (const [kind, attr] of [['title', 'title'], ['aria', 'aria-label']]) {
        const value = (el.getAttribute(attr) || '').replace(/\s+/g, ' ').trim();
        if (value && /\d/.test(value)) { touch(block); units.push({ block, kind, text: value.slice(0, 500), tag: el.tagName.toLowerCase(), id: el.id || null }); }
      }
    }
    const live = [];
    for (const root of roots) for (const el of root.querySelectorAll('[data-live-price], [data-live-chg], [data-live-pct]')) {
      if (!shown(el)) continue;
      const sym = el.getAttribute('data-live-price') || el.getAttribute('data-live-chg') || el.getAttribute('data-live-pct');
      live.push({ block: blockOf(el), sym: String(sym || '').toUpperCase(), kind: el.hasAttribute('data-live-price') ? 'price' : el.hasAttribute('data-live-pct') ? 'pct' : 'chg',
        text: (el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60), sourceTs: el.getAttribute('data-source-ts'), sourceLabel: el.getAttribute('data-source-label'), title: el.getAttribute('title') || '',
        context: ((el.closest('tr, li, [data-symbol], [data-index], .card, section') || el.parentElement)?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200) });
    }
    for (const b of Object.values(blocks)) {
      const joined = b.texts.join(' | ');
      b.text = joined.slice(0, 4000);
      b.placeholder = !!joined && b.texts.every((t) => PH.test(t));
      delete b.texts;
    }
    const ids = [];
    for (const root of roots) for (const el of root.querySelectorAll('[id]')) ids.push({ id: el.id, shown: shown(el), text: (el.textContent || '').trim().length > 0 });
    return { route: pageRoot.id.replace(/^page-/, ''), hash: location.hash, blocks, units, live, ids };
  }, { surfaceIds, extraRoots, placeholder: PLACEHOLDER_SOURCE });
}

/** Merge a later collection (after a switch) into the state's union: blocks by id (texts kept per switch), units deduped. */
export function mergeCollection(into, next, switchLabel) {
  if (!into.blocks) Object.assign(into, { blocks: {}, units: [], live: [], switches: [], ids: {} });
  for (const x of next.ids || []) { const held = into.ids[x.id] || { shown: false, text: false }; into.ids[x.id] = { shown: held.shown || x.shown, text: held.text || (x.shown && x.text) }; }
  if (switchLabel) into.switches.push(switchLabel);
  const seen = new Set(into.units.map((u) => `${u.block}|${u.kind}|${u.text}`));
  for (const u of next.units) { const key = `${u.block}|${u.kind}|${u.text}`; if (!seen.has(key)) { seen.add(key); into.units.push({ ...u, switch: switchLabel || null }); } }
  for (const [id, b] of Object.entries(next.blocks)) {
    const held = into.blocks[id];
    if (!held) into.blocks[id] = { ...b, states: 1 };
    else { held.states += 1; held.units = Math.max(held.units, b.units); held.surface ||= b.surface; if (!held.placeholder) held.placeholder = false; }
  }
  const liveSeen = new Set(into.live.map((l) => `${l.block}|${l.sym}|${l.kind}|${l.text}`));
  for (const l of next.live) { const key = `${l.block}|${l.sym}|${l.kind}|${l.text}`; if (!liveSeen.has(key)) { liveSeen.add(key); into.live.push({ ...l, switch: switchLabel || null }); } }
  return into;
}
