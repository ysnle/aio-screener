// Read-only audit helpers: open the app, settle, outline the active page into reading-order blocks.
import { chromium } from 'playwright';

export const BASE = process.env.AUDIT_BASE || 'http://127.0.0.1:8765';
export const VIEWPORTS = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } };

export function mutationCounterScript() {
  const start = () => {
    window.__rbsMutations = 0;
    new MutationObserver((r) => { window.__rbsMutations += r.length; }).observe(document.documentElement, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['hidden', 'open', 'class'] });
  };
  if (document.documentElement) start(); else document.addEventListener('DOMContentLoaded', start, { once: true });
}

export async function openBrowser() { return chromium.launch(); }

export async function openPage(browser, vp, { live = false } = {}) {
  const phone = vp === 'phone';
  const context = await browser.newContext({ viewport: VIEWPORTS[vp], deviceScaleFactor: 1, isMobile: phone, hasTouch: phone, locale: 'ko-KR', timezoneId: 'Asia/Seoul', colorScheme: process.env.AUDIT_SCHEME || 'light', serviceWorkers: 'block' });
  await context.addInitScript(mutationCounterScript);
  const page = await context.newPage();
  const net = { inflight: 0, errors: [] };
  page.on('request', () => { net.inflight += 1; });
  const done = () => { net.inflight = Math.max(0, net.inflight - 1); };
  page.on('requestfinished', done); page.on('requestfailed', done);
  page.on('console', (m) => { if (m.type() === 'error') net.errors.push(m.text().slice(0, 240)); });
  page.on('pageerror', (e) => net.errors.push('PAGEERROR ' + e.message.slice(0, 240)));
  // AI POSTs are not made by the audit (no spend); everything else goes through.
  await page.route('**/*', (route) => { const r = route.request(); if (r.method() === 'POST' && /\/(ai|chat|v1\/messages)/.test(r.url())) return route.abort(); return route.continue().catch(() => {}); });
  return { context, page, net };
}

export async function settle(page, net, { quietMs = 900, maxMs = 20000 } = {}) {
  const started = Date.now(); let last = -1; let quiet = Date.now();
  while (Date.now() - started < maxMs) {
    let c; try { c = await page.evaluate(() => window.__rbsMutations || 0); } catch (_) { return { settled: false, ms: Date.now() - started }; }
    if (c !== last) { last = c; quiet = Date.now(); } else if (Date.now() - quiet >= quietMs) return { settled: true, ms: Date.now() - started };
    await page.waitForTimeout(200);
  }
  return { settled: false, ms: Date.now() - started };
}

export async function boot(handle, base = BASE) {
  await handle.page.goto(`${base}/index.html#home`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await handle.page.waitForFunction(() => typeof window.showPage === 'function' && document.querySelector('.page.active'), null, { timeout: 60000 });
  await settle(handle.page, handle.net, { maxMs: 25000 });
}

export async function go(handle, hash) {
  const { page } = handle;
  await scrollTop(page);
  const cur = await page.evaluate(() => location.hash);
  if (cur === hash) await page.evaluate(() => { location.hash = '#home'; });
  await page.evaluate((h) => { location.hash = h; }, hash);
  await page.waitForTimeout(600);
  const s = await settle(page, handle.net);
  await scrollTop(page);
  return s;
}

// Scroll through the page once so lazy blocks render, then back to top.
const SC = () => document.getElementById('main-content') || document.scrollingElement;
export async function scrollTop(page) { await page.evaluate(() => { const m = document.getElementById('main-content'); if (m) m.scrollTop = 0; window.scrollTo(0, 0); }); }
export async function warm(page) {
  const h = await page.evaluate(() => (document.getElementById('main-content') || document.scrollingElement).scrollHeight);
  const vh = await page.evaluate(() => innerHeight);
  for (let y = 0; y < h; y += vh * 0.8) { await page.evaluate((v) => { (document.getElementById('main-content') || document.scrollingElement).scrollTop = v; }, y); await page.waitForTimeout(150); }
  await scrollTop(page);
  await page.waitForTimeout(400);
}
/** Full-length screenshot: grow the viewport to the inner scroller's content height, shoot, restore. */
export async function fullShot(page, path, vpSize) {
  const extra = await page.evaluate(() => { const m = document.getElementById('main-content'); return m ? m.scrollHeight - m.clientHeight : 0; });
  const height = Math.min(vpSize.height + Math.max(0, extra), 30000);
  await page.setViewportSize({ width: vpSize.width, height });
  await page.waitForTimeout(700);
  await page.screenshot({ path, timeout: 90000 });
  await page.setViewportSize(vpSize);
  await page.waitForTimeout(400);
  await scrollTop(page);
  return height;
}

/** Reading-order outline of the active page (+ extra roots). */
export async function outline(page, extraRoots = []) {
  return page.evaluate((extra) => {
    const vh = innerHeight; const vw = innerWidth;
    const pageRoot = document.querySelector('.page.active');
    const roots = [pageRoot, ...extra.map((s) => document.querySelector(s)).filter((el) => el && pageRoot && !pageRoot.contains(el))].filter(Boolean);
    const vis = (el) => { const r = el.getBoundingClientRect(); if (r.height < 6 || r.width < 6) return false; const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05; };
    const SCR = document.getElementById('main-content'); const top = (el) => Math.round(el.getBoundingClientRect().top + (SCR && SCR.contains(el) ? SCR.scrollTop : 0) + scrollY);
    const NUM = /[+\-−±]?\d[\d,]*(?:\.\d+)?\s?(?:%p|%|bp|배|원|달러|조|억|만|명|일|주|개|곳)?/g;
    const DATE = /\b\d{1,2}\/\d{1,2}\b|\d{1,2}:\d{2}|\d{1,2}월 \d{1,2}일/g;
    const isFoldedOut = (el) => { for (let n = el.parentElement; n; n = n.parentElement) if (n.tagName === 'DETAILS' && !n.open) return !el.closest('summary'); return false; };
    const visKids = (el) => [...el.children].filter((c) => vis(c) && !/^(SCRIPT|STYLE|TEMPLATE)$/.test(c.tagName));
    const leaves = [];
    const split = (el, depth) => {
      const kids = visKids(el);
      const r = el.getBoundingClientRect();
      const isWrapper = depth === 0 || (kids.length >= 2 && depth < 5 && (r.height > vh * 0.55 || /hero|main|grid|body|panel|wrap|layout|col|stack|content/i.test(el.className) && kids.length >= 2 && r.height > 160)) || (kids.length === 1 && depth < 6 && el.tagName !== 'DETAILS' && !/^(P|LI|TABLE|UL|OL|H\d)$/.test(el.tagName));
      const atomic = (/^(P|TABLE|UL|OL|H1|H2|H3|H4|CANVAS|SVG|BUTTON|A|LI)$/.test(el.tagName) || (el.tagName === 'DETAILS' && (!el.open || r.height < vh * 0.55))) && depth > 0;
      if (isWrapper && !atomic && kids.length) { for (const k of kids) split(k, depth + 1); return; }
      leaves.push(el);
    };
    for (const root of roots) split(root, 0);
    const out = [];
    for (const el of leaves) {
      const text = (el.innerText || '').replace(/\s+/g, ' ').trim();
      const r = el.getBoundingClientRect();
      if (!text && !el.querySelector('canvas,svg,img')) continue;
      const headEl = el.matches('h1,h2,h3,h4') ? el : el.querySelector('h1,h2,h3,h4,summary,[class*="head"],[class*="title"],[class*="label"],[class*="caption"],[class*="kicker"]');
      const heading = headEl ? (headEl.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 60) : '';
      const nums = (text.match(NUM) || []).length; const dates = (text.match(DATE) || []).length;
      const charts = [...el.querySelectorAll('canvas, svg')].filter((c) => { const b = c.getBoundingClientRect(); return b.width > 120 && b.height > 60; }).length + (el.matches('canvas,svg') ? 1 : 0);
      const tables = el.matches('table') ? 1 : el.querySelectorAll('table').length;
      const lis = el.querySelectorAll('li').length;
      const chips = el.querySelectorAll('.sx-chip, [class*="chip"], [class*="pill"], [class*="tag"]').length;
      const btns = el.querySelectorAll('button, a').length;
      const sentences = (text.match(/(?:다|요|음|됨|함)\.(?:\s|$)/g) || []).length;
      let kind;
      if (el.tagName === 'DETAILS') kind = 'fold';
      else if (tables) kind = 'table';
      else if (charts) kind = 'chart';
      else if (/^(H1|H2|H3|H4)$/.test(el.tagName)) kind = 'heading';
      else if (lis >= 3 || el.matches('ul,ol')) kind = 'list';
      else if (chips >= 3 || (btns >= 3 && text.length / Math.max(btns, 1) < 30)) kind = 'chips';
      else if (sentences >= 1 && text.length > 50) kind = sentences >= 3 || text.length > 220 ? 'reading paragraph' : 'headline sentence';
      else if (nums >= 3) kind = 'number strip';
      else kind = 'label';
      const folded = el.tagName === 'DETAILS' ? !el.open : isFoldedOut(el);
      const cls = String(el.className || '').split(/\s+/).filter(Boolean).slice(0, 2).join('.');
      out.push({ sel: el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (cls ? '.' + cls : ''), id: el.closest('[id]')?.id || '', heading, kind, chars: text.length, numbers: nums, dates, y: top(el), h: Math.round(r.height), screen: +(top(el) / vh).toFixed(2), aboveFold: top(el) < vh, folded, overflowX: el.scrollWidth > el.clientWidth + 4 && getComputedStyle(el).overflowX !== 'visible' ? el.scrollWidth - el.clientWidth : 0, outOfViewport: r.right > vw + 2 ? Math.round(r.right - vw) : 0, text: text.slice(0, 160), full: text.slice(0, 2000) });
    }
    out.sort((a, b) => a.y - b.y || 0);
    const doc = SCR || document.documentElement;
    return { route: pageRoot?.id, hash: location.hash, vw, vh, pageHeight: doc.scrollHeight + (SCR ? SCR.getBoundingClientRect().top : 0), docOverflowX: Math.max(document.documentElement.scrollWidth, doc.scrollWidth) - vw, blocks: out };
  }, extraRoots);
}

export async function discoverSwitches(page) {
  return page.evaluate(() => {
    const root = document.querySelector('.page.active'); if (!root) return [];
    const out = [];
    const lab = (el) => (el.getAttribute('aria-label') || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    for (const el of root.querySelectorAll(':scope > .page-views > [data-view]')) out.push({ kind: 'view', label: lab(el), value: el.dataset.view });
    for (const el of root.querySelectorAll('[role=tab]')) if (!el.closest('.page-views')) out.push({ kind: 'tab', label: lab(el), value: el.dataset.view || el.dataset.tab || '', group: el.closest('[role=tablist]')?.getAttribute('aria-label') || el.closest('[id]')?.id, visible: el.getBoundingClientRect().width > 0 });
    return out;
  });
}
