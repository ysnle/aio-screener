// Read-only structure inventory of the deployed AIO site. Writes only into this folder.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = join(HERE, 'shots');
mkdirSync(SHOTS, { recursive: true });
const BASE = 'https://ysnle.github.io/aio-screener/';
const ROUTES = process.env.ROUTES ? process.env.ROUTES.split(',') : ['home', 'briefing', 'market-news', 'themes', 'screener', 'portfolio', 'principles', 'atlas', 'masters', 'glossary'];
const MODES = [
  { id: '1440-light', viewport: { width: 1440, height: 900 }, theme: 'light' },
  { id: '390-light', viewport: { width: 390, height: 844 }, theme: 'light' },
  { id: '1440-dark', viewport: { width: 1440, height: 900 }, theme: 'dark' },
];
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

async function settle(page, tracker, { quiet = 1500, max = 25000 } = {}) {
  const start = Date.now();
  while (Date.now() - start < max) {
    if (tracker.inflight <= 0 && Date.now() - tracker.last > quiet) break;
    await pause(250);
  }
  await pause(600);
}

// In-page inventory of the active page (or the glossary modal).
function inventory({ glossary }) {
  const HANG = /[가-힣]/g;
  const hcount = (s) => (String(s || '').match(HANG) || []).length;
  const vis = (el) => { if (!el || !el.getBoundingClientRect) return false; if (el.checkVisibility && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false; { const d = el.closest && el.closest('details:not([open])'); if (d && !el.closest('summary') && el !== d) return false; } const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false; const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.01; };
  const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const root = glossary ? (document.querySelector('.sh-shell-glossary-modal-box')) : document.querySelector('.page.active');
  if (!root) return { error: 'no root' };
  const scrollers = [document.scrollingElement, document.getElementById('main-content'), root].filter(Boolean);
  const scroller = scrollers.reduce((a, b) => ((b.scrollHeight - b.clientHeight) > (a.scrollHeight - a.clientHeight) ? b : a));
  const vh = window.innerHeight, vw = window.innerWidth;
  const rootTop = root.getBoundingClientRect().top;
  const pageHeight = Math.max(document.documentElement.scrollHeight, scroller.scrollHeight);

  // Sections: outermost visible frames inside the root.
  const SEL = 'section, [data-frame], .sx-card, .aio-frame, .card, article';
  const cands = [...root.querySelectorAll(SEL)].filter(vis);
  let secs = cands.filter((el) => { let p = el.parentElement; while (p && p !== root) { if (p.matches(SEL) && vis(p)) return false; p = p.parentElement; } return true; });
  // Also top-level visible children that aren't frames but carry content (page header, hero).
  const topKids = [...root.children].filter((el) => vis(el) && !secs.some((s) => el === s || el.contains(s) || s.contains(el)) && clean(el.innerText).length > 0);
  secs = [...secs, ...topKids].sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top || a.getBoundingClientRect().left - b.getBoundingClientRect().left);
  const kindOf = (el) => {
    const cls = (el.className && String(el.className)) + ' ' + (el.dataset?.frame || '');
    if (el.querySelector('input:not([type=hidden]), select, textarea') && !el.querySelector('table')) return '폼';
    if ([...el.querySelectorAll('table, [role="table"], [role="grid"]')].some(vis)) return '표';
    if ([...el.querySelectorAll('svg, canvas')].some((g) => { const r = g.getBoundingClientRect(); return vis(g) && r.width >= 120 && r.height >= 60; })) return '차트';
    if (/verdict|판정|today-verdict|hero|state-label/i.test(cls)) return '판정';
    if ([...el.querySelectorAll('li')].filter(vis).length >= 3) return '목록';
    if ([...el.querySelectorAll('input, select, textarea')].some(vis)) return '폼';
    return '문단';
  };
  const titleOf = (el) => clean((el.querySelector('h1,h2,h3,h4,[class*="title"],[class*="head"] b, summary') || {}).innerText || el.getAttribute('aria-label') || '').slice(0, 80);
  const sections = secs.map((el) => {
    const r = el.getBoundingClientRect();
    const y = Math.round(r.top - rootTop);
    return { title: titleOf(el), kind: kindOf(el), frame: el.dataset?.frame || null, id: el.id || null, y, height: Math.round(r.height), hangul: hcount(el.innerText), aboveFold: r.top < vh && r.bottom > 0 };
  });

  // First screen: visible headings/text blocks within the first viewport, in order.
  const firstScreen = [];
  const walker = [...root.querySelectorAll('h1,h2,h3,h4,p,strong,b,[class*="title"],[class*="verdict"],[class*="headline"],summary,button[role=tab],th,td,li')];
  for (const el of walker) {
    if (!vis(el)) continue; const r = el.getBoundingClientRect(); if (r.top >= vh || r.bottom <= 0) continue;
    const t = clean(el.innerText); if (!t || hcount(t) < 2) continue;
    if (firstScreen.some((f) => f.includes(t) || t.includes(f))) continue;
    firstScreen.push(t.slice(0, 90)); if (firstScreen.length >= 12) break;
  }
  const foldSections = sections.filter((s) => s.aboveFold).map((s) => `${s.kind}:${s.title || '(제목 없음)'}`);

  // details
  const details = [...root.querySelectorAll('details')].map((d) => {
    const sum = d.querySelector(':scope > summary');
    const sumText = clean(sum?.innerText || sum?.textContent || '');
    const all = d.textContent || ''; const st = sum?.textContent || '';
    return { summary: sumText.slice(0, 80), open: d.open, visible: vis(d), hiddenHangulWhenClosed: hcount(all) - hcount(st) };
  });
  const closed = details.filter((d) => !d.open);

  // view tabs
  const viewTabs = [...root.querySelectorAll('.page-views [role="tab"], .scr-view-seg [role="tab"]')].map((b) => clean(b.innerText));
  const otherTablists = [...root.querySelectorAll('[role="tablist"]')].filter((t) => !t.matches('.page-views, .scr-view-seg') && vis(t)).map((t) => ({ label: t.getAttribute('aria-label') || '', tabs: [...t.querySelectorAll('[role="tab"]')].map((b) => clean(b.innerText)).slice(0, 12) }));

  // tables
  const tables = [...root.querySelectorAll('table, [role="table"], [role="grid"]')].filter(vis).map((t) => {
    const rows = [...t.querySelectorAll('tr, [role="row"]')];
    const body = rows.filter((r) => !r.closest('thead') && !r.querySelector('th:only-child'));
    const cols = Math.max(0, ...rows.map((r) => r.querySelectorAll('td, th, [role="cell"], [role="gridcell"], [role="columnheader"]').length));
    const cap = clean(t.querySelector('caption')?.innerText || t.getAttribute('aria-label') || t.closest('section,[data-frame],.sx-card')?.querySelector('h2,h3,h4,[class*="title"]')?.innerText || '');
    return { caption: cap.slice(0, 60), rows: body.length, cols };
  });

  // charts
  const chartEls = [...root.querySelectorAll('svg, canvas')].filter((g) => { const r = g.getBoundingClientRect(); return vis(g) && r.width >= 120 && r.height >= 60 && !g.parentElement.closest('svg'); });
  const charts = chartEls.filter((g) => !(g.tagName === 'CANVAS' && chartEls.some((o) => o !== g && o.tagName === 'CANVAS' && o.parentElement === g.parentElement && chartEls.indexOf(o) < chartEls.indexOf(g)))).length;

  // empty blocks
  const blocks = [...root.querySelectorAll('div, section, article, figure')].filter((el) => {
    if (!vis(el)) return false; const r = el.getBoundingClientRect(); if (r.height < 200) return false;
    if (clean(el.innerText).length) return false;
    if ([...el.querySelectorAll('svg, canvas, img, video, iframe')].some(vis)) return false;
    const bg = getComputedStyle(el).backgroundImage; if (bg && bg !== 'none') return false;
    return true;
  });
  const empties = blocks.filter((el) => !blocks.includes(el.parentElement)).map((el) => { const r = el.getBoundingClientRect(); return { sel: `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.') : ''}`, y: Math.round(r.top - rootTop), height: Math.round(r.height), width: Math.round(r.width) }; });

  // horizontal overflow
  const docOverflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
  const offenders = [];
  for (const el of root.querySelectorAll('*')) {
    if (offenders.length >= 8) break;
    if (!vis(el)) continue; const r = el.getBoundingClientRect(); if (r.right <= vw + 1) continue;
    // skip content inside an intentional horizontal scroller
    let p = el.parentElement, clipped = false; while (p && p !== document.body) { const o = getComputedStyle(p).overflowX; if (o === 'auto' || o === 'scroll' || o === 'hidden' || o === 'clip') { if (p.getBoundingClientRect().right <= vw + 1) { clipped = true; break; } } p = p.parentElement; }
    if (clipped) continue;
    if (offenders.some((o) => o.el.contains(el))) continue;
    offenders.push({ el, info: `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}.${String(el.className || '').trim().split(/\s+/).slice(0, 2).join('.')} right=${Math.round(r.right)}` });
  }

  // blank-looking values
  const BLANK = /^(—|–|-|--|N\/A|n\/a|\.\.\.|…|준비 중|불러오는 중.*|대기|판정 대기|데이터 없음|없음|미정)$/;
  const blanks = []; const tw = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let n; while ((n = tw.nextNode())) { const t = clean(n.nodeValue); if (!t) continue; if (BLANK.test(t) || /준비 중|불러오는 중/.test(t)) { const el = n.parentElement; if (vis(el)) blanks.push(t.slice(0, 40)); } }
  const blankCounts = blanks.reduce((m, t) => ((m[t] = (m[t] || 0) + 1), m), {});

  // titles and metric labels for duplicate detection
  const titles = [...new Set([...root.querySelectorAll('h1,h2,h3,h4,[class*="title"]:not(svg *)')].filter(vis).map((e) => clean(e.innerText)).filter((t) => t && t.length <= 40 && hcount(t) >= 2))];
  const metrics = [...new Set([...root.querySelectorAll('th, dt, [class*="label"]:not(svg *), [class*="-k"], [class*="metric-name"], [class*="kpi"] > span:first-child')].filter(vis).map((e) => clean(e.innerText)).filter((t) => t && t.length <= 24 && hcount(t) >= 2))];

  return {
    pageHeight, rootHeight: Math.round(root.getBoundingClientRect().height), scroller: scroller === document.scrollingElement ? 'document' : (scroller.id || scroller.className),
    hangulVisible: hcount(root.innerText),
    sectionCount: sections.length, sections, firstScreen, foldSections,
    detailsCount: details.length, detailsClosed: closed.length, hiddenHangulClosed: closed.reduce((a, d) => a + d.hiddenHangulWhenClosed, 0), details,
    viewTabs, otherTablists, tables, charts, empties,
    horizontalOverflowPx: docOverflow, overflowOffenders: offenders.map((o) => o.info),
    blankCount: blanks.length, blankCounts, titles, metrics,
  };
}

async function fullShot(page, file) {
  const dims = await page.evaluate(() => { const m = document.getElementById('main-content'); return { doc: document.documentElement.scrollHeight, inner: window.innerHeight, main: m ? m.scrollHeight - m.clientHeight : 0 }; });
  let style = null;
  if (dims.main > 40) {
    style = await page.addStyleTag({ content: 'html,body,.app,.app-shell,.main,.layout,.main-wrap,#main-content{height:auto!important;max-height:none!important;min-height:0!important;overflow:visible!important}' });
    await pause(400);
  }
  await page.screenshot({ path: file, fullPage: true, timeout: 60000 }).catch(async () => page.screenshot({ path: file, timeout: 30000 }));
  if (style) { await style.evaluate((s) => s.remove()); await pause(200); }
}

async function main() {
  if (process.env.MODES) { const keep = process.env.MODES.split(","); for (let i = MODES.length - 1; i >= 0; i--) if (!keep.includes(MODES[i].id)) MODES.splice(i, 1); }
  const browser = await chromium.launch();
  const results = [];
  const failures = [];
  for (const mode of MODES) {
    const context = await browser.newContext({ viewport: mode.viewport, locale: 'ko-KR', colorScheme: mode.theme, serviceWorkers: 'block', deviceScaleFactor: 1 });
    await context.addInitScript((theme) => { try { localStorage.setItem('aio_theme', theme); } catch (_) {} }, mode.theme);
    const page = await context.newPage();
    const tracker = { inflight: 0, last: Date.now() };
    page.on('request', () => { tracker.inflight++; tracker.last = Date.now(); });
    const done = () => { tracker.inflight = Math.max(0, tracker.inflight - 1); tracker.last = Date.now(); };
    page.on('requestfinished', done); page.on('requestfailed', done);
    let consoleBuf = [];
    page.on('console', (m) => { if (m.type() === 'error') consoleBuf.push(m.text().slice(0, 240)); });
    page.on('pageerror', (e) => consoleBuf.push('pageerror: ' + String(e.message || e).slice(0, 240)));
    await page.goto(BASE, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => typeof window.showPage === 'function' && document.querySelector('.page.active'), null, { timeout: 45000 });
    await settle(page, tracker, { quiet: 2500, max: 40000 });
    const ack = page.locator('#aio-first-visit-disclaimer button');
    if (await ack.count()) { await ack.click().catch(() => {}); await pause(300); }
    const version = await page.evaluate(() => window.APP_VERSION || document.title);
    const bootErrors = consoleBuf; consoleBuf = [];

    for (const route of ROUTES) {
      try {
        if (route === 'glossary') {
          await page.evaluate(() => { const b = document.querySelector('[data-action="openGlossary"]'); if (window.openGlossary) window.openGlossary(); else b?.click(); });
          await settle(page, tracker);
          const inv = await page.evaluate(inventory, { glossary: true });
          const file = `glossary-main-${mode.id}.png`;
          if (!process.env.NOSHOT) await fullShot(page, join(SHOTS, file));
          results.push({ route, view: 'main', viewLabel: '용어 사전', mode: mode.id, version, shot: `shots/${file}`, consoleErrors: consoleBuf, ...inv });
          consoleBuf = [];
          await page.keyboard.press('Escape').catch(() => {});
          await page.evaluate(() => window._aioCloseGlossary?.());
          continue;
        }
        await page.evaluate((r) => { window.showPage(r); (document.getElementById('main-content') || document.scrollingElement).scrollTo?.(0, 0); window.scrollTo(0, 0); }, route);
        await settle(page, tracker);
        // views from the live DOM
        const views = await page.evaluate(() => {
          const p = document.querySelector('.page.active');
          const pv = [...p.querySelectorAll('.page-views [role="tab"]')].map((b) => ({ key: b.dataset.view, label: b.innerText.trim(), sel: `.page.active .page-views [role="tab"][data-view="${b.dataset.view}"]` }));
          const sv = [...p.querySelectorAll('.scr-view-seg [role="tab"]')].map((b) => ({ key: b.dataset.aioScreenerArg, label: b.innerText.trim(), sel: `#${b.id}` }));
          return pv.length ? pv : sv;
        });
        const list = views.length ? views : [{ key: 'main', label: '(보기 없음)', sel: null }];
        for (const v of list) {
          if (v.sel) { await page.click(v.sel).catch(() => {}); }
          await page.evaluate(() => { (document.getElementById('main-content') || document.scrollingElement).scrollTo?.(0, 0); window.scrollTo(0, 0); });
          await settle(page, tracker);
          const inv = await page.evaluate(inventory, { glossary: false });
          const file = `${route}-${v.key}-${mode.id}.png`;
          if (!process.env.NOSHOT) await fullShot(page, join(SHOTS, file));
          results.push({ route, view: v.key, viewLabel: v.label, mode: mode.id, version, shot: `shots/${file}`, activePage: await page.evaluate(() => document.querySelector('.page.active')?.id), consoleErrors: consoleBuf, ...inv });
          consoleBuf = [];
          console.log(mode.id, route, v.key, inv.pageHeight, inv.sectionCount);
          await pause(1200);
        }
      } catch (e) {
        failures.push({ route, mode: mode.id, error: String(e.message || e).slice(0, 300) });
        console.log('FAIL', mode.id, route, e.message);
      }
    }
    results.push({ route: '_boot', mode: mode.id, consoleErrors: bootErrors });
    await context.close();
    await pause(2000);
  }
  await browser.close();

  // Cross-screen duplicates (1440-light only, keyed by route).
  const base = results.filter((r) => r.mode === '1440-light' && r.route !== '_boot');
  const agg = (field) => {
    const m = new Map();
    for (const r of base) for (const t of r[field] || []) { if (!m.has(t)) m.set(t, new Set()); m.get(t).add(`${r.route}${r.view !== 'main' ? '?' + r.view : ''}`); }
    return [...m].map(([text, where]) => ({ text, where: [...where], routes: [...new Set([...where].map((w) => w.split('?')[0]))] })).filter((d) => d.routes.length >= 2).sort((a, b) => b.routes.length - a.routes.length);
  };
  const out = { collectedAt: new Date().toISOString(), base: BASE, results, failures, duplicates: { titles: agg('titles'), metrics: agg('metrics') } };
  writeFileSync(join(HERE, process.env.OUT || 'inventory.json'), JSON.stringify(out, null, 1));
  console.log('done', results.length, 'failures', failures.length);
}
main().catch((e) => { console.error(e); process.exit(1); });
