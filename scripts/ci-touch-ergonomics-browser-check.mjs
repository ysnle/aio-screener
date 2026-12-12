// Touch ergonomics on a phone (390x844, touch, mobile) and an iPad (820x1180, touch), every route.
// A phone/iPad parity audit found 36px phone buttons (a width rule outranked the coarse-pointer rule), 24px folds,
// 38px hub tabs, 33px drawer rows, a 13px-wide glossary close button and 11-14px inputs that make iOS zoom on focus.
// For every route in src/app/routes.js this gate asserts:
//   (a) no visible input/select/textarea under 16px (iOS focus zoom);
//   (b) primary navigation (drawer rows, hub tabs, topbar buttons, page summaries) at least 44px tall;
//   (c) no visible interactive element under 24x24 CSS px, except inline links/terms inside running text (WCAG 2.5.8);
//   (d) no visible text under 11px outside SVG.
// The drawer, the glossary modal and the AI panel are opened once per device and held to the same rules.
// Two shell checks ride on the same route walk:
//   (e) 200% and 400% browser zoom (640x410 @2x, 320x205 @4x): the first 8 Tab stops of every route are never under the
//       fixed bottom tab bar when they fit above it (the scroll owner is #main-content, not html);
//   (f) phone topbar at 320/360/375/390 px: the quote status chip, 검색, 도움말 and AI do not overlap (area 0) and stay on
//       screen, for every status text form the writer produces (js/aio-core.js _aioQuoteChipText, page-close.js).
// Local artifacts only; external requests are aborted and no AI call is made.
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { atomicWriteFile } from './lib/atomic-write.mjs';
import { closeAll, startLocalServer, freePort } from './lib/browser-gate.mjs';
import { ROUTE_IDS } from '../src/app/routes.js';
import { MARKET_INSTRUMENTS } from '../src/domain/instruments/market-instruments.js';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const port = (Number(process.env.CI_TOUCH_ERGONOMICS_PORT) || await freePort());
const base = `http://127.0.0.1:${port}`;
const out = resolve(root, '_artifacts', 'touch-ergonomics');
const DEVICES = [
  { name: 'phone390', viewport: { width: 390, height: 844 }, isMobile: true },
  { name: 'ipad820', viewport: { width: 820, height: 1180 }, isMobile: false },
];
const failures = [];
const observations = [];

// Runs in the page. Returns offenders for the four rules inside the given scope selectors.
function measure({ scopes, navSelector }) {
  const roots = scopes.flatMap((selector) => [...document.querySelectorAll(selector)]);
  const within = (el) => roots.some((rootEl) => rootEl.contains(el));
  const shown = (el) => {
    if (!el.isConnected || !el.getClientRects().length) return false;
    if (el.closest('[hidden],[aria-hidden="true"],[inert]')) return false;
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
    for (let node = el; node && node !== document.body; node = node.parentElement) {
      const s = getComputedStyle(node);
      if (s.opacity === '0' || s.display === 'none') return false;
      if (s.clip === 'rect(0px, 0px, 0px, 0px)' || s.clipPath === 'inset(50%)') return false;
    }
    const box = el.getBoundingClientRect();
    return box.width > 2 && box.height > 2; // visually-hidden (1x1) skip/basis buttons are not visible targets
  };
  const label = (el) => {
    const id = el.id ? `#${el.id}` : '';
    const cls = typeof el.className === 'string' && el.className.trim() ? `.${el.className.trim().split(/\s+/).slice(0, 2).join('.')}` : '';
    const action = el.dataset?.action ? `[data-action=${el.dataset.action}]` : '';
    return `${el.tagName.toLowerCase()}${id}${cls}${action} "${(el.textContent || el.value || el.getAttribute('aria-label') || '').trim().replace(/\s+/g, ' ').slice(0, 24)}"`;
  };
  const size = (el) => { const b = el.getBoundingClientRect(); return `${Math.round(b.width * 10) / 10}x${Math.round(b.height * 10) / 10}`; };
  const all = roots.flatMap((rootEl) => [rootEl, ...rootEl.querySelectorAll('*')]);
  const inputs = all.filter((el) => el.matches('input:not([type=hidden]):not([type=checkbox]):not([type=radio]):not([type=range]):not([type=color]):not([type=file]):not([type=button]):not([type=submit]),select,textarea') && shown(el))
    .filter((el) => parseFloat(getComputedStyle(el).fontSize) < 16)
    .map((el) => `${label(el)} ${getComputedStyle(el).fontSize}`);
  // WCAG 2.5.8 inline exception: a link or term inside a sentence is sized by the line of text around it.
  const inlineInText = (el) => {
    if (getComputedStyle(el).display !== 'inline') return false;
    const parent = el.parentElement;
    if (!parent) return false;
    const own = (el.textContent || '').trim().length;
    return (parent.textContent || '').trim().length > own + 1;
  };
  const nav = [...new Set(roots.flatMap((rootEl) => [...rootEl.querySelectorAll(navSelector)]))]
    .filter((el) => shown(el) && !inlineInText(el) && el.getBoundingClientRect().height < 43.5)
    .map((el) => `${label(el)} ${size(el)}`);
  const interactive = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=tab],[role=link],[tabindex="0"]';
  const targets = all.filter((el) => el.matches(interactive) && !el.closest('svg') && shown(el) && !inlineInText(el))
    .filter((el) => { const b = el.getBoundingClientRect(); return b.width < 23.5 || b.height < 23.5; })
    .map((el) => `${label(el)} ${size(el)}`);
  const text = [];
  for (const rootEl of roots) {
    const walker = document.createTreeWalker(rootEl, NodeFilter.SHOW_TEXT, { acceptNode: (node) => node.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const parent = node.parentElement;
      if (!parent || parent.closest('svg,script,style,noscript,template')) continue;
      const fontSize = parseFloat(getComputedStyle(parent).fontSize);
      if (!(fontSize > 0 && fontSize < 10.95)) continue;
      const range = document.createRange(); range.selectNodeContents(node);
      const rect = range.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2 || !shown(parent)) continue;
      text.push(`${label(parent)} ${fontSize}px`);
    }
  }
  return { inputs, nav, targets: [...new Set(targets)], text: [...new Set(text)] };
}

// Primary controls: drawer rows, hub tabs, topbar buttons, page folds, and page buttons outside table cells (the
// v57.81 regression: a phone width rule held them at 36px while the iPad got 44px).
const NAV = ['.sidebar .nav-item', '.sidebar [data-action="showPage"]', '.sidebar [data-action="_aioNextSiblingToggle"]', '.sidebar summary', '#sidebar-theme-btn',
  '#aio-hub-tabs .aio-hub-tab', '.topbar button', '.page.active summary', '.page.active button:not(td button, th button, .aio-basis-btn, .aio-term)'].join(', ');
const record = (device, surface, result) => {
  observations.push({ device, surface, ...result });
  const rules = [
    ['inputs', 'input/select/textarea under 16px (iOS focus zoom)'],
    ['nav', 'primary navigation or page button under 44px tall'],
    ['targets', 'interactive element under 24x24'],
    ['text', 'text under 11px outside SVG'],
  ];
  for (const [key, message] of rules) if (result[key].length) failures.push({ message: `${device}/${surface}: ${message} (v57.81)`, detail: result[key].slice(0, 12), count: result[key].length });
};

// (e) Browser zoom: the CSS viewport a 1280x821 window has at 200% and 400%.
const ZOOMS = [
  { name: 'zoom200', viewport: { width: 640, height: 410 }, deviceScaleFactor: 2 },
  { name: 'zoom400', viewport: { width: 320, height: 205 }, deviceScaleFactor: 4 },
];
// Runs in the page after a Tab. A focused control outside the tab bar that intersects the fixed bar while it would fit in
// the room above it is covered (WCAG 2.4.11 asks only "not entirely hidden"; scroll padding keeps it wholly clear).
function focusUnderTabbar() {
  const el = document.activeElement;
  const bar = document.getElementById('aio-tabbar');
  if (!el || el === document.body || !bar || bar.contains(el)) return null;
  const style = getComputedStyle(bar);
  if (style.display === 'none' || style.visibility === 'hidden' || style.position !== 'fixed') return null;
  const box = el.getBoundingClientRect();
  const barBox = bar.getBoundingClientRect();
  const overlap = Math.max(0, Math.min(box.bottom, barBox.bottom) - Math.max(box.top, barBox.top)) * Math.max(0, Math.min(box.right, barBox.right) - Math.max(box.left, barBox.left));
  if (!(overlap > 0) || box.height > barBox.top - 8) return null;
  return `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}.${String(el.className).split(' ')[0]} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 20)}" ${Math.round(box.top)}-${Math.round(box.bottom)} under bar from ${Math.round(barBox.top)}`;
}
// (f) Every chip form: close, live, delayed, stale, an uncollected close with its two longest waiting index names
// (page-close.js waitingWords lists at most two), and no compact text (the detail itself shows).
const indexNames = MARKET_INSTRUMENTS.filter((item) => item.kind === 'index' && item.field).map((item) => (/반도체/.test(item.label) ? '반도체 지수' : item.label)).sort((a, b) => b.length - a.length);
const CHIP_TEXTS = ['12/12 종가 기준', 'LIVE 14:32', '지연 12분 전', '지난 시세 12/12 21:58', '12/12 미국 종가 수집 지연',
  `12/12 종가 수집 지연(${indexNames.slice(0, 2).join('·')})`, ''];
const TOPBAR_WIDTHS = [320, 360, 375, 390];
function topbarOverlap(text) {
  const chip = document.getElementById('live-quote-ts');
  chip.dataset.compact = text;
  chip.textContent = text ? `${text} · 서버 12/12 21:58 · 1,200종목` : '기준 스냅샷 미게시, 판정 보류';
  const ids = ['topbar-live-badge', 'live-quote-ts', 'topbar-search-btn', 'topbar-help-btn', 'topbar-ai-btn'];
  const boxes = ids.map((id) => document.getElementById(id)?.getBoundingClientRect());
  const hits = [];
  boxes.forEach((a, i) => {
    if (!a) { hits.push(`${ids[i]} missing`); return; }
    if (a.left < -0.5 || a.right > innerWidth + 0.5) hits.push(`${ids[i]} off screen ${Math.round(a.left)}-${Math.round(a.right)}`);
    boxes.slice(i + 1).forEach((b, k) => {
      const j = i + 1 + k;
      if (!b || (i === 0 && j === 1)) return; // the badge dot and the chip are one pill on purpose
      const w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (w > 0.5 && h > 0.5) hits.push(`${ids[i]} x ${ids[j]} ${w.toFixed(1)}x${h.toFixed(1)}`);
    });
  });
  return hits;
}

mkdirSync(out, { recursive: true });
let server, browser;
const started = Date.now();
try {
  server = await startLocalServer(port, { label: 'touch-ergonomics/server' });
  browser = await chromium.launch({ headless: true });
  const openShell = async (page) => {
    await page.route('**/*', (route) => route.request().url().startsWith(base) || route.request().url().startsWith('data:') ? route.continue() : route.abort());
    await page.addInitScript(() => { try { localStorage.setItem('aio_disclaimer_ack_v1', '1'); } catch { /* storage blocked */ } });
    await page.goto(`${base}/index.html#home`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof window.showPage === 'function' && document.querySelector('.page.active'), { timeout: 30000 });
  };
  const zoomRun = async (zoom) => {
    const context = await browser.newContext({ viewport: zoom.viewport, deviceScaleFactor: zoom.deviceScaleFactor });
    const page = await context.newPage();
    try {
      await openShell(page);
      const covered = [];
      for (const route of ROUTE_IDS) {
        await page.evaluate((id) => window.showPage(id, null), route);
        await page.waitForFunction(() => (document.querySelector('.page.active')?.innerText || '').trim().length > 40, null, { timeout: 4000 }).catch(() => {});
        // Late sections still move the page after the route settles; a control the browser scrolled clear and the layout
        // then pushed down is a layout shift, not this check's scroll-padding defect. Tab once the height holds.
        await page.evaluate(async () => {
          let last = -1;
          for (let i = 0; i < 20; i += 1) {
            const now = document.getElementById('main-content')?.scrollHeight || 0;
            if (now === last) return;
            last = now;
            await new Promise((done) => setTimeout(done, 150));
          }
        });
        for (let step = 1; step <= 8; step += 1) {
          await page.keyboard.press('Tab');
          const hit = await page.evaluate(focusUnderTabbar);
          if (hit) covered.push(`${route} Tab ${step}: ${hit}`);
        }
      }
      observations.push({ device: zoom.name, surface: 'focus-under-tabbar', covered });
      if (covered.length) failures.push({ message: `${zoom.name}: v61.04 focused control under the fixed tab bar (scroll padding belongs on #main-content)`, detail: covered.slice(0, 12), count: covered.length });
    } catch (error) {
      failures.push({ message: `${zoom.name}: ${error.message}`, stack: error.stack });
    } finally {
      await context.close();
    }
  };
  const topbarRun = async () => {
    const context = await browser.newContext({ viewport: { width: TOPBAR_WIDTHS[0], height: 800 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    try {
      await openShell(page);
      const hits = [];
      for (const width of TOPBAR_WIDTHS) {
        await page.setViewportSize({ width, height: 800 });
        for (const text of CHIP_TEXTS) for (const hit of await page.evaluate(topbarOverlap, text)) hits.push(`${width}px "${text}": ${hit}`);
      }
      observations.push({ device: 'topbar', surface: 'topbar-overlap', widths: TOPBAR_WIDTHS, texts: CHIP_TEXTS, hits });
      if (hits.length) failures.push({ message: 'v61.04 topbar: quote status, 검색, 도움말 and AI overlap or leave the screen', detail: hits.slice(0, 12), count: hits.length });
    } catch (error) {
      failures.push({ message: `topbar: ${error.message}`, stack: error.stack });
    } finally {
      await context.close();
    }
  };
  // (g) Forced colours turn every background into Canvas; the two mask-drawn shell glyphs (the phone 검색 magnifier and
  // the .sx-banner warning mark, both painted with a background) must still put contrasting pixels on screen.
  const forcedRun = async () => {
    const context = await browser.newContext({ viewport: { width: 320, height: 640 }, deviceScaleFactor: 2, forcedColors: 'active' });
    const page = await context.newPage();
    try {
      await openShell(page);
      await page.evaluate(() => { const banner = document.createElement('div'); banner.className = 'sx-banner'; banner.id = 'touch-gate-banner'; document.querySelector('.page.active')?.prepend(banner); });
      const marks = {};
      for (const [name, selector] of [['search', '#topbar-search-btn'], ['banner', '#touch-gate-banner']]) {
        await page.locator(selector).scrollIntoViewIfNeeded();
        const box = await page.locator(selector).boundingBox();
        const png = box && await page.screenshot({ clip: box });
        marks[name] = png ? await page.evaluate(async (data) => {
          const img = new Image(); img.src = `data:image/png;base64,${data}`; await img.decode();
          const canvas = document.createElement('canvas'); canvas.width = img.width; canvas.height = img.height;
          const ctx = canvas.getContext('2d'); ctx.drawImage(img, 0, 0);
          const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data; const tally = new Map();
          for (let i = 0; i < px.length; i += 4) { const key = `${px[i]},${px[i + 1]},${px[i + 2]}`; tally.set(key, (tally.get(key) || 0) + 1); }
          const bg = [...tally].sort((a, b) => b[1] - a[1])[0][0].split(',').map(Number);
          let marked = 0;
          for (let i = 0; i < px.length; i += 4) if (Math.abs(px[i] - bg[0]) + Math.abs(px[i + 1] - bg[1]) + Math.abs(px[i + 2] - bg[2]) > 150) marked += 1;
          return marked;
        }, png.toString('base64')) : 0;
      }
      observations.push({ device: 'forced-colors320', surface: 'mask-glyphs', marks });
      const blank = Object.entries(marks).filter(([, count]) => !(count > 0)).map(([name]) => name);
      if (blank.length) failures.push({ message: 'v61.04 forced colors: a mask-drawn shell glyph paints no pixel (give it a system foreground colour)', detail: marks });
    } catch (error) {
      failures.push({ message: `forced-colors320: ${error.message}`, stack: error.stack });
    } finally {
      await context.close();
    }
  };
  await Promise.all([...ZOOMS.map(zoomRun), topbarRun(), forcedRun(), ...DEVICES.map(async (device) => {
    const context = await browser.newContext({ viewport: device.viewport, deviceScaleFactor: 1, hasTouch: true, isMobile: device.isMobile });
    const page = await context.newPage();
    try {
      await openShell(page);
      const coarse = await page.evaluate(() => matchMedia('(pointer: coarse)').matches);
      if (!coarse) failures.push({ message: `${device.name}: emulation did not report (pointer: coarse) (v57.81)` });
      for (const route of ROUTE_IDS) {
        await page.evaluate((id) => window.showPage(id, null), route);
        await page.waitForFunction(() => (document.querySelector('.page.active')?.innerText || '').trim().length > 40, null, { timeout: 4000 }).catch(() => {});
        await page.waitForTimeout(250);
        record(device.name, route, await page.evaluate(measure, { scopes: ['.topbar', '#aio-hub-tabs', '.page.active'], navSelector: NAV }));
      }
      // Drawer: navigation rows, theme button, folded settings rows and their inputs.
      await page.evaluate(() => window.showPage('home', null));
      await page.locator('#sidebar-toggle-btn').click();
      await page.waitForFunction(() => document.body.classList.contains('aio-navigation-open'), null, { timeout: 4000 }).catch(() => {});
      await page.evaluate(() => document.querySelectorAll('.sidebar details').forEach((d) => { d.open = true; }));
      await page.evaluate(() => document.querySelectorAll('.sidebar [data-action="_aioNextSiblingToggle"]').forEach((row) => { const next = row.nextElementSibling; if (next) next.style.display = ''; }));
      await page.waitForTimeout(150);
      record(device.name, 'drawer', await page.evaluate(measure, { scopes: ['.sidebar'], navSelector: NAV }));
      await page.keyboard.press('Escape');
      // Glossary modal: close button, category chips and search.
      await page.evaluate(() => window.openGlossary?.());
      await page.waitForFunction(() => { const m = document.getElementById('glossary-modal'); return m && getComputedStyle(m).display !== 'none'; }, null, { timeout: 4000 }).catch(() => {});
      await page.waitForTimeout(150);
      record(device.name, 'glossary', await page.evaluate(measure, { scopes: ['#glossary-modal'], navSelector: '#glossary-modal [data-action="_aioCloseGlossary"]' }));
      await page.evaluate(() => window._aioCloseGlossary?.());
      // AI panel input.
      await page.locator('#topbar-ai-btn').click();
      await page.waitForFunction(() => document.getElementById('ai-panel')?.classList.contains('open'), null, { timeout: 4000 }).catch(() => {});
      const ai = await page.evaluate(() => [...document.querySelectorAll('#ai-panel input, #ai-panel textarea, #ai-panel select')].filter((el) => el.getClientRects().length && parseFloat(getComputedStyle(el).fontSize) < 16).map((el) => `${el.tagName.toLowerCase()}#${el.id} ${getComputedStyle(el).fontSize}`));
      if (ai.length) failures.push({ message: `${device.name}/ai-panel: input under 16px (iOS focus zoom) (v57.81)`, detail: ai });
    } catch (error) {
      failures.push({ message: `${device.name}: ${error.message}`, stack: error.stack });
    } finally {
      await context.close();
    }
  })]);
} catch (error) {
  failures.push({ message: error.message, stack: error.stack });
} finally {
  await closeAll({ browser, server });
  await atomicWriteFile(resolve(out, 'report.json'), JSON.stringify({ release: 'v57.81', status: failures.length ? 'FAIL' : 'PASS', seconds: Math.round((Date.now() - started) / 1000), observations, failures }, null, 2) + '\n');
}
if (failures.length) {
  console.error(`Touch ergonomics browser check FAIL (${failures.length}) — report: _artifacts/touch-ergonomics/report.json`);
  failures.forEach((failure) => console.error(JSON.stringify(failure)));
  process.exit(1);
}
console.log(`Touch ergonomics browser check PASS (v57.81): ${ROUTE_IDS.length} routes x ${DEVICES.length} touch devices plus drawer, glossary and AI panel; inputs >=16px, navigation >=44px, targets >=24px, text >=11px; first 8 Tab stops clear of the tab bar at 200%/400% zoom; topbar overlap 0 at ${TOPBAR_WIDTHS.join('/')}px x ${CHIP_TEXTS.length} status texts (${Math.round((Date.now() - started) / 1000)}s).`);
