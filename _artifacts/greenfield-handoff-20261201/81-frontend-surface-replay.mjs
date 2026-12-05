import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const [snapshot, output, screenshotDir] = process.argv.slice(2);
if (!snapshot || !output) throw new Error('Provide the pinned snapshot path and the output JSON path.');
const from = (name) => import(pathToFileURL(resolve(snapshot, name)).href);
const [{ startLocalServer, closeAll }, { ROUTE_IDS }, { addressThemeDetail }] = await Promise.all([
  from('scripts/lib/browser-gate.mjs'), from('src/app/routes.js'), from('scripts/lib/theme-detail-address.mjs')
]);
const model = JSON.parse(readFileSync(resolve(snapshot, 'architecture/route-owners.json'), 'utf8'));
const baseline = 'e4a17715db36dc9db2528dcdc3b3509af013ee09';
const clock = '2026-12-02T05:52:00Z';
const configs = [
  { id: 'desktop', width: 1440, height: 900 }, { id: 'desktop-dark', width: 1440, height: 900, dark: true },
  { id: 'tablet', width: 820, height: 1180, touch: true }, { id: 'tablet-768', width: 768, height: 1024, touch: true },
  { id: 'phone', width: 390, height: 844, touch: true }, { id: 'phone-dark', width: 390, height: 844, dark: true, touch: true },
  { id: 'reflow-320', width: 320, height: 740, touch: true, reducedMotion: true }
];
if (screenshotDir) mkdirSync(screenshotDir, { recursive: true });

function inspectRoute({ active, route, declarations }) {
  const visible = (el) => {
    if (!el || !el.getClientRects().length) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && el.checkVisibility({ opacityProperty: true, visibilityProperty: true, contentVisibilityAuto: true });
  };
  const tidy = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();
  const desc = (el) => el.id ? `#${el.id}` : `${el.localName}${[...el.classList].slice(0, 2).map((cls) => `.${cls}`).join('')}`;
  const name = (el) => tidy((el.getAttribute('aria-labelledby') || '').split(/\s+/).map((id) => document.getElementById(id)?.textContent).join(' '))
    || tidy(el.getAttribute('aria-label')) || tidy([...el.labels || []].map((label) => label.textContent).join(' '))
    || (!/^(INPUT|TEXTAREA|SELECT|CANVAS)$/.test(el.tagName) && tidy(el.textContent))
    || tidy(el.getAttribute('alt') || el.getAttribute('title')) || tidy(el.querySelector('img[alt]')?.alt);
  const rect = (el) => { const { x, y, width, height } = el.getBoundingClientRect(); return [x, y, width, height].map(Math.round); };
  const root = document.getElementById(`page-${active}`);
  const scope = route === 'theme-detail' ? root?.querySelector('#theme-detail-panel') || root : root;
  const controlSelector = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=tab],[role=checkbox],[role=radio],[role=switch]';
  const controls = [...(scope?.querySelectorAll(controlSelector) ?? [])].filter(visible);
  const rowOf = (el) => ({ node: desc(el), name: name(el).slice(0, 85), rect: rect(el) });
  const activeControls = controls.filter((el) => !el.matches(':disabled,[aria-disabled=true]'));
  const small = activeControls.filter((el) => {
    const r = el.getBoundingClientRect();
    return (r.width < 23.99 || r.height < 23.99) && !el.matches('a, .aio-term') && !el.classList.contains('aio-basis-btn');
  });
  const touchSmall = activeControls.filter((el) => el.matches('button,input,select,textarea,summary,[role=button],[role=tab]')
    && !el.classList.contains('aio-basis-btn') && el.getBoundingClientRect().height < 43.99);
  const fields = controls.filter((el) => el.matches('input:not([type=checkbox],[type=radio],[type=button],[type=range]),select,textarea'));
  const chartNodes = [...(scope?.querySelectorAll('canvas,svg[role=img],[role=img]:not(svg):not(canvas)') || [])].filter(visible);
  const headings = [...(scope?.querySelectorAll('h1,h2,h3,h4,[role=heading]') || [])].filter(visible);
  const firstContentTop = Math.max(0, scope?.getBoundingClientRect().top ?? 0);
  const viewportBottom = window.innerHeight;
  const firstViewport = (el) => visible(el) && el.getBoundingClientRect().top < viewportBottom && el.getBoundingClientRect().bottom > firstContentTop;
  const xOverflow = [...(scope?.querySelectorAll('*') ?? [])].filter((el) => visible(el) && el.clientWidth > 0 && el.scrollWidth - el.clientWidth >= 2)
    .map((el) => ({ el, overflow: el.scrollWidth - el.clientWidth, css: getComputedStyle(el).overflowX }))
    .filter(({ el, css }) => !el.matches('svg, canvas') && /^(auto|scroll|hidden|clip)$/.test(css));
  const xDocument = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - document.documentElement.clientWidth;
  const rawDuplicateIds = [...document.querySelectorAll('[id]')].map((el) => el.id);
  const duplicateIds = [...new Set(rawDuplicateIds.filter((id, i) => rawDuplicateIds.indexOf(id) !== i))];

  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  const colors = new Map();
  const rgba = (value) => {
    if (!colors.has(value)) {
      ctx.clearRect(0, 0, 1, 1);
      ctx.fillStyle = '#000';
      ctx.fillStyle = value;
      ctx.fillRect(0, 0, 1, 1);
      const pixel = [...ctx.getImageData(0, 0, 1, 1).data];
      colors.set(value, [...pixel.slice(0, 3).map((channel) => channel / 255), pixel[3] / 255]);
    }
    return colors.get(value);
  };
  const blend = (fg, bg) => [0, 1, 2].map((i) => fg[i] * fg[3] + bg[i] * (1 - fg[3])).concat(1);
  const luminance = (rgb) => [0.2126, 0.7152, 0.0722].reduce((out, weight, i) => {
    const c = rgb[i];
    return out + weight * (c < 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  }, 0);
  const contrast = [];
  const walker = document.createTreeWalker(scope || document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const el = node.parentElement;
    const text = tidy(node.nodeValue);
    if (!text || !firstViewport(el) || el.closest('[aria-hidden=true],button:disabled,style,script,svg,canvas')) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    if (!range.getClientRects().length || range.getBoundingClientRect().y >= viewportBottom) continue;
    const path = [];
    let unsupported = false;
    for (let cur = el; cur; cur = cur.parentElement) {
      const s = getComputedStyle(cur);
      if (s.backgroundImage !== 'none' || Number(s.opacity) < 0.999 || s.mixBlendMode !== 'normal') { unsupported = true; break; }
      path.push(s.backgroundColor);
      if (rgba(s.backgroundColor)[3] === 1) break;
    }
    if (unsupported) continue;
    const bg = path.reverse().reduce((out, value) => blend(rgba(value), out), [1, 1, 1, 1]);
    const s = getComputedStyle(el);
    const fg = blend(rgba(s.color), bg);
    const light = [luminance(fg), luminance(bg)].sort((a, b) => b - a);
    const ratio = (light[0] + 0.05) / (light[1] + 0.05);
    const large = parseFloat(s.fontSize) >= 24 || (parseFloat(s.fontSize) >= 18.66 && Number(s.fontWeight) >= 700);
    contrast.push({ node: desc(el), text: text.slice(0, 90), ratio: Number(ratio.toFixed(2)), threshold: large ? 3 : 4.5, fg: s.color, bg: bg.slice(0, 3).map((c) => Math.round(c * 255)), font: `${s.fontSize}/${s.fontWeight}` });
  }
  const uniqueContrast = [...new Map(contrast.filter((row) => row.ratio + 0.02 < row.threshold).map((row) => [`${row.node}|${row.text}|${row.ratio}`, row])).values()];
  const selectors = (value) => (Array.isArray(value) ? value : [value]).filter((entry) => typeof entry === 'string');
  const primary = selectors(declarations.primary);
  const secondary = selectors(declarations.secondary);
  const countSelector = (selector) => { try { const n = document.querySelector(selector); return { selector, present: Boolean(n), visible: visible(n) }; } catch { return { selector, selectorError: true }; } };
  const viewport = document.querySelector('meta[name=viewport]')?.content;
  return {
    route, canonical: active, path: location.hash, active: Boolean(root?.classList.contains('active')), mode: document.body.classList.contains('dark-theme') ? 'dark' : 'light',
    pointer: matchMedia('(pointer: coarse)').matches ? 'coarse' : 'fine', motionReduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
    visibleScope: visible(scope), routeState: root?.getAttribute('data-aio-vertical-slice-state'), viewport, xDocument,
    headings: headings.map((el) => ({ tag: el.localName, node: desc(el), text: tidy(el.textContent).slice(0, 92), aboveFold: firstViewport(el) })).slice(0, 24),
    firstText: tidy(scope?.innerText).slice(0, 235),
    totalControls: controls.length, unnamed: activeControls.filter((el) => !name(el) && !el.getAttribute('placeholder')).map(rowOf).slice(0, 18),
    nonNativeUntabbable: activeControls.filter((el) => el.matches('[role=button],[role=switch]') && !el.matches('button,a[href]') && el.tabIndex < 0).map(rowOf).slice(0, 18),
    smallCount: small.length, small: small.map(rowOf).slice(0, 10), under44Count: touchSmall.length, under44: touchSmall.map(rowOf).slice(0, 10),
    inputUnder16: fields.filter((el) => getComputedStyle(el).fontSize && parseFloat(getComputedStyle(el).fontSize) < 16).map((el) => ({ ...rowOf(el), font: getComputedStyle(el).fontSize })).slice(0, 12),
    chartCount: chartNodes.length, chartCandidates: chartNodes.map((el) => ({ ...rowOf(el), aboveFold: firstViewport(el), describedBy: el.getAttribute('aria-describedby'), firstTag: el.querySelector('title')?.textContent || '' })).slice(0, 24),
    tables: [...(scope?.querySelectorAll('table') || [])].filter(visible).map((el) => ({ node: desc(el), caption: tidy(el.caption?.textContent), heads: el.querySelectorAll('th').length })).slice(0, 20),
    scrollables: xOverflow.map(({ el, css, overflow }) => ({ node: desc(el), css, overflow, table: Boolean(el.matches('table') || el.querySelector('table')) })).slice(0, 20),
    renderedTextSamples: contrast.length, contrastCandidateCount: uniqueContrast.length, contrastCandidates: uniqueContrast.sort((a, b) => a.ratio - b.ratio).slice(0, 14),
    duplicateIds, declaredSurfaces: { primary: primary.map(countSelector), secondary: secondary.map(countSelector) }
  };
}

let server;
let browser;
const result = { baseline, clock, dimensions: configs, routes: [], errors: [] };
try {
  server = await startLocalServer(0, { label: 'frontend-audit', env: { AIO_BROWSER_CLOCK_AT: clock } });
  const origin = `http://127.0.0.1:${server.port}`;
  browser = await chromium.launch();
  result.browser = browser.version();
  for (const config of configs) {
    const context = await browser.newContext({ viewport: { width: config.width, height: config.height }, colorScheme: config.dark ? 'dark' : 'light',
      reducedMotion: config.reducedMotion ? 'reduce' : 'no-preference', hasTouch: Boolean(config.touch), isMobile: Boolean(config.touch), deviceScaleFactor: 1, locale: 'ko-KR', serviceWorkers: 'block' });
    await context.route((url) => url.origin !== origin, (route) => route.abort());
    await context.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
    const page = await context.newPage();
    let currentRoute = 'home';
    page.on('pageerror', (error) => result.errors.push({ config: config.id, route: currentRoute, error: error.message }));
    await page.goto(`${origin}/index.html#home`, { waitUntil: 'domcontentloaded', timeout: 25000 });
    await page.waitForFunction(() => typeof window.AIO_ARCH?.navigate === 'function', null, { timeout: 30000 });
    const canonical = await page.evaluate(() => ({ ...window.AIO_ROUTE_REGISTRY?.canonical }));
    for (const route of ROUTE_IDS) {
      currentRoute = route;
      const active = canonical[route] || route;
      try {
        if (route === 'theme-detail') await addressThemeDetail(page);
        await page.evaluate((id) => window.AIO_ARCH.navigate(id), route);
        await page.waitForFunction((id) => {
          const node = document.getElementById(`page-${id}`);
          return node?.classList.contains('active') && node.dataset.aioRouteModuleState !== 'loading';
        }, active, { timeout: 14000 });
        await page.evaluate(async () => {
          await Promise.race([document.fonts.ready, new Promise((done) => setTimeout(done, 850))]);
          await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        });
        const decl = model.routes[route];
        result.routes.push({ config: config.id, ...await page.evaluate(inspectRoute, { active, route, declarations: { primary: decl.nativePrimarySurface, secondary: decl.nativeSecondarySurface } }) });
        if (screenshotDir && ['desktop', 'phone', 'phone-dark', 'tablet', 'reflow-320'].includes(config.id)) {
          await page.screenshot({ path: resolve(screenshotDir, `${config.id}-${route}.png`), animations: 'disabled', timeout: 10000 });
        }
      } catch (error) {
        result.errors.push({ config: config.id, route, error: error.message.split('\n')[0], step: 'route' });
      }
    }
    await context.close();
    console.log(`${config.id} routes=${result.routes.filter((row) => row.config === config.id).length}`);
  }
} finally {
  writeFileSync(output, `${JSON.stringify(result, null, 2)}\n`);
  await closeAll({ browser, server });
}
