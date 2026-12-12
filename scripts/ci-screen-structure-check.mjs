#!/usr/bin/env node
// Screen structure (DESIGN of _artifacts/ux-audit-20261202, §1 and §5): drives every route and view state at desktop
// 1440×900 and phone 390×844 against the local server and the pinned browser data (scripts/lib/browser-gate.mjs,
// scripts/browser-data-fixture.mjs via scripts/lib/reflection-browser-plan.mjs fixtureDataRoot; the page clock is fixed at
// the fixture's commit time and every non-local request is refused, so live quotes never arrive and the result is
// deterministic). Per state it measures (scripts/lib/screen-structure.mjs): top-level blocks, screens of height, characters
// and numbers above the first fold and in total, sentences with more than three numbers, the headline's numbers,
// in-page navigation layers, phone blocks that scroll sideways, folds that are not 원자료 표 / 계산 방법 / 데이터 출처,
// blocks with no outgoing link, empty states without an action, and the display-name spellings §3 retires
// (src/domain/content/display-names.js). Across routes it counts the same sentence (40+ characters) on two routes.
//
// States: the routes of architecture/route-owners.json; each route's views are read off the page (its .page-views row, or
// the tab row in its head); subject routes (종목 개요/재무 공시, 기술적 분석, 테마 상세) take subjects chosen from the data
// (the largest S&P 500 weight, the two latest US reporters, the largest KOSPI weight; the themes those symbols lead; the
// Korean theme of that KOSPI stock); 포트폴리오 empty and seeded; the AI panel (not a route) is measured as its own root.
// `technical` is the router's alias of 기술적 분석's analysis view and is not driven twice.
//
// Rule: a ratchet — no state may get worse than scripts/screen-structure-baseline.json on any measure (layout measures
// carry a small tolerance, counts are exact), and the cross-route duplicate count may not rise; both compare only when this
// run reads the pinned data the baseline names (sameBaselineData), since the counts move with the data. DESIGN §1 hard limits
// (blocks <= 7, headline numbers <= 2, no sentence over 3 numbers, <= 2 navigation layers, phone sideways scroll 0) are
// reported per state as met/unmet and fail only for states named in the baseline's `rebuilt` array.
//
//   node scripts/ci-screen-structure-check.mjs [--report] [--update-baseline] [--routes a,b] [--json <file>]
//        [--viewports desktop,phone] [--concurrency 3] [--live-data] [--fresh] [--verbose]
import { chromium } from 'playwright';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot as root } from './lib/repo-fs.mjs';
import { startLocalServer } from './lib/browser-gate.mjs';
import { fixtureDataRoot, routeRegistry, symbolSample } from './lib/reflection-browser-plan.mjs';
import { readThemeMap } from './lib/classic-registries.mjs';
import { mutationCounterScript, settle } from './lib/reflection-browser-page.mjs';
import { collectStructure, collectFaceWords, faceWordFailures, emptyStateText, foldedOut, measureState, ratchetWorse, sameBaselineData, hardLimits, crossRouteDuplicates, crossViewDuplicates, headElementsMissing } from './lib/screen-structure.mjs';
import { renderedNameHits } from '../src/domain/content/display-names.js';
import { FACE_TERMS } from '../src/domain/content/face-terms.js';
import { FOLD_KINDS } from '../src/ui/components/indicator-face.js';

const started = Date.now();
const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const opt = (name, fallback = null) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : fallback);
const REPORT = flag('--report');
const UPDATE = flag('--update-baseline');
const VERBOSE = flag('--verbose');
// --face-words (DESIGN §6.2): the same states, judged only on their face words, with every AI reading emptied (data.json
// screenReadings served without text): (a) no term of src/domain/content/face-terms.js on a face without a gloss on that
// view, (b) exactly one head sentence ([data-headline]) per view, (c) that head is a rule sentence, (d) the head-rank element
// holds one sentence (the rest is its lede, src/ui/behaviors/head-rank.js), (e) that sentence is at most 45 characters
// (a conclusion; its reason and numbers are the lede). Hard rules, no baseline.
const FACE = flag('--face-words');
// --fresh: every state loads its route again instead of pressing the next view tab (diagnosis of an order-dependent state).
const FRESH = flag('--fresh');
const JSON_OUT = opt('--json');
const ONLY_ROUTES = opt('--routes') ? opt('--routes').split(',').map((s) => s.trim()).filter(Boolean) : null;
const VIEWPORT_IDS = (opt('--viewports', 'desktop,phone')).split(',').map((s) => s.trim()).filter(Boolean);
const CONCURRENCY = Math.max(1, Number(opt('--concurrency', 3)) || 3);
// --serve-root <dir>: serve the app code from another checkout (a `git worktree` of HEAD, so a baseline is the committed
// structure while screens are being edited in this one); data stays the pinned fixture.
const SERVE_ROOT = opt('--serve-root');
const treeOf = (dir) => {
  const head = spawnSync('git', ['-C', dir, 'rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).stdout.trim();
  const dirty = spawnSync('git', ['-C', dir, 'status', '--porcelain', '--', 'index.html', 'src', 'js'], { encoding: 'utf8' }).stdout.split('\n').filter(Boolean).length;
  return `${head || 'unknown'}${dirty ? ` + ${dirty} uncommitted app files (index.html, src/, js/)` : ' (clean app files)'}`;
};
const TREE = treeOf(SERVE_ROOT || root);
const BASELINE = join(root, 'scripts/screen-structure-baseline.json');
const VIEWPORTS = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } };
// DESIGN §1.6: only raw tables, method and sources fold (indicator-face.js FOLD_KINDS; its 'evidence' kind is not one of them).
const ALLOWED_FOLD_KINDS = ['raw-table', 'method', 'sources'];
const ALLOWED_FOLD_NAMES = ALLOWED_FOLD_KINDS.map((k) => FOLD_KINDS[k]);

const log = (...a) => { if (VERBOSE) console.log(...a); };
const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch (_) { return null; } };

// ---------------------------------------------------------------- subjects (from the data, never a hand list)
// --live-data: the working tree's public-data at the wall clock instead of the pinned fixture (a state joins `rebuilt` only
// when it meets the hard limits on both). The ratchet is skipped (the baseline is the pinned data's) and no baseline is written.
const LIVE = flag('--live-data');
if (LIVE && UPDATE) { console.error('[screen-structure] FAIL: --update-baseline measures the pinned fixture; drop --live-data'); process.exit(1); }
const data = LIVE ? { dir: join(root, 'public-data'), overlay: null, sha: null, clockAt: null, note: 'working-tree public-data (live, wall clock)' } : fixtureDataRoot({ log });
const { sample } = await symbolSample(data.dir, 12);
const firstOf = (stratum, n = 1) => sample.filter((s) => s.stratum === stratum).slice(0, n).map((s) => s.sym);
const mega = firstOf('US mega-cap')[0];
const reporters = firstOf('US recent reporter', 2);
const kr = firstOf('KOSPI large')[0];
const symbols = [...new Set([mega, ...reporters, kr].filter(Boolean))];
// A subject state is keyed by the subject's role, never its symbol or theme id: the fixture moves with the data (PATH and S
// were the latest reporters of one fixture, CIEN and COST of the next), and a baseline's `rebuilt` key must name the same
// state on every fixture. The subject itself is in the state (`subject`) and in the run's first line.
const ROLE_OF = new Map();
for (const [role, sym] of [['mega', mega], ['reporter1', reporters[0]], ['reporter2', reporters[1]], ['kr', kr]]) if (sym && !ROLE_OF.has(sym)) ROLE_OF.set(sym, role);
const themeMap = readThemeMap();
const usThemes = [];
for (const sym of [mega, ...reporters, ...(readJson(join(data.dir, 'sp500-weights.json'))?.rows || []).sort((a, b) => b.weight - a.weight).map((r) => String(r.sym).toUpperCase())]) {
  const theme = themeMap.find((t) => (t.leaders || []).includes(sym) && !usThemes.includes(t.id));
  if (theme) usThemes.push(theme.id);
  if (usThemes.length >= 2) break;
}
const seedHoldings = [mega, reporters[0], kr].filter(Boolean);
const ROUTE_ALIASES = { technical: 'charts' }; // src/app/router.js: #technical opens 기술적 분석's analysis view

// ---------------------------------------------------------------- browser plumbing
const server = await startLocalServer(0, { label: 'screen-structure', timeoutMs: 30000, env: { ...(data.overlay ? { AIO_BROWSER_DATA_ROOT: data.overlay } : {}), ...(SERVE_ROOT ? { AIO_SERVE_ROOT: SERVE_ROOT } : {}) } });
process.on('exit', () => { try { if (server.exitCode === null) server.kill(); } catch (_) { /* gone */ } });
const base = `http://127.0.0.1:${server.port}`;
const browser = await chromium.launch();
const structural = [];

async function openHandle(vp) {
  const phone = vp === 'phone';
  const context = await browser.newContext({ viewport: VIEWPORTS[vp], deviceScaleFactor: 1, isMobile: phone, hasTouch: phone, locale: 'ko-KR', timezoneId: 'Asia/Seoul', serviceWorkers: 'block' });
  if (data.clockAt) await context.clock.setFixedTime(new Date(data.clockAt));
  await context.addInitScript(mutationCounterScript);
  await context.addInitScript({ content: `window.__ssFoldedOut = ${foldedOut.toString()};` });
  await context.addInitScript({ content: `window.__ssEmptyText = ${emptyStateText.toString()};` });
  const page = await context.newPage();
  const net = { inflight: 0, pageErrors: [] };
  const local = (url) => url.startsWith(base);
  page.on('request', (r) => { if (local(r.url())) net.inflight += 1; });
  const done = (r) => { if (local(r.url())) net.inflight = Math.max(0, net.inflight - 1); };
  page.on('requestfinished', done);
  page.on('requestfailed', done);
  page.on('pageerror', (e) => net.pageErrors.push(String(e.message).slice(0, 200)));
  await page.route('**/*', async (route) => {
    const url = route.request().url();
    if (FACE && local(url) && /\/public-data\/data\.json(\?|$)/.test(url)) {
      try {
        const res = await route.fetch();
        const body = await res.json();
        for (const r of Object.values(body?.screenReadings?.readings || {})) if (r) { r.text = null; r.status = 'blocked'; }
        return route.fulfill({ response: res, json: body });
      } catch (_) { return route.continue().catch(() => {}); }
    }
    if (local(url) && !(route.request().method() === 'POST')) return route.continue().catch(() => {});
    if (/cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com/.test(url)) return route.continue().catch(() => {});
    return route.abort().catch(() => {});
  });
  await page.goto(`${base}/index.html#home`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => typeof window.showPage === 'function' && document.querySelector('.page.active'), null, { timeout: 60000 });
  await settle(page, { inflight: () => net.inflight, maxMs: 25000 });
  return { context, page, net, vp };
}
const quiet = (h, maxMs = 15000) => settle(h.page, { inflight: () => h.net.inflight, quietMs: 800, maxMs });

async function go(h, hash, pageIds) {
  const { page } = h;
  await page.evaluate(() => { const m = document.getElementById('main-content'); if (m) m.scrollTop = 0; window.scrollTo(0, 0); });
  if (await page.evaluate(() => location.hash) === hash) await page.evaluate(() => { location.hash = '#home'; });
  await page.evaluate((x) => { location.hash = x; }, hash);
  const active = await page.waitForFunction((ids) => ids.includes(document.querySelector('.page.active')?.id), pageIds, { timeout: 20000 }).then(() => true).catch(() => false);
  await quiet(h);
  return active;
}

/** The views of the active page: its .page-views row, else the tab row in its head. */
const discoverViews = (page) => page.evaluate(() => {
  const p = document.querySelector('.page.active');
  if (!p) return [];
  const views = [...p.querySelectorAll(':scope > .page-views > [data-view]')].map((el) => ({ kind: 'view', value: el.dataset.view }));
  if (views.length) return views;
  const tabs = [...p.querySelectorAll('.page-head [role=tablist] [role=tab]')];
  return tabs.map((el) => { const label = el.textContent.replace(/\s+/g, ' ').trim(); return { kind: 'tab', value: String(el.dataset.view || el.dataset.tab || el.dataset.arg || label.replace(/\s+/g, '-')), label }; });
});
const clickView = (page, view) => page.evaluate((v) => {
  const p = document.querySelector('.page.active');
  const el = v.kind === 'view' ? p?.querySelector(`:scope > .page-views > [data-view="${v.value}"]`)
    : [...(p?.querySelectorAll('.page-head [role=tablist] [role=tab]') || [])].find((t) => t.textContent.replace(/\s+/g, ' ').trim() === v.label);
  if (!el) return false;
  el.click();
  return true;
}, view);

async function warm(page) {
  const h = await page.evaluate(() => (document.getElementById('main-content') || document.scrollingElement).scrollHeight);
  const vh = await page.evaluate(() => innerHeight);
  for (let y = 0; y < h; y += vh * 0.8) { await page.evaluate((v) => { (document.getElementById('main-content') || document.scrollingElement).scrollTop = v; }, y); await page.waitForTimeout(120); }
  await page.evaluate(() => { const m = document.getElementById('main-content'); if (m) m.scrollTop = 0; window.scrollTo(0, 0); });
  await page.waitForTimeout(300);
}

// ---------------------------------------------------------------- plan: states from the route registry
const pageIdsOf = (route) => (route === 'theme-detail' ? ['page-themes', 'page-theme-detail'] : [`page-${route}`]);
const ROUTE_IDS = routeRegistry().map((r) => r.id);
const registry = ROUTE_IDS.filter((id) => !ROUTE_ALIASES[id]);
const states = [];
const add = (s) => { if (!ONLY_ROUTES || ONLY_ROUTES.includes(s.route) || (s.route === null && ONLY_ROUTES.includes('ai-panel'))) states.push(s); };
// The views are read off each loaded route; the routes load in CONCURRENCY pages at once and the states keep registry order.
const targets = registry.filter((route) => route !== 'theme-detail' && (!ONLY_ROUTES || ONLY_ROUTES.includes(route)))
  .flatMap((route) => (route === 'ticker' || route === 'fundamental' ? symbols : [null]).map((sym) => ({ route, sym,
    hash: sym ? `#${route}?sym=${encodeURIComponent(sym)}` : route === 'charts' ? `#charts?sym=${encodeURIComponent(mega)}` : `#${route}` })));
const planQueue = [...targets];
await Promise.all(Array.from({ length: Math.min(CONCURRENCY, targets.length) }, async () => {
  const handle = await openHandle('desktop');
  for (let target = planQueue.shift(); target; target = planQueue.shift()) {
    target.ok = target.route === 'portfolio' || await go(handle, target.hash, pageIdsOf(target.route));
    target.views = target.ok && target.route !== 'portfolio' ? await discoverViews(handle.page) : [];
  }
  await handle.context.close();
}));
for (const route of registry) {
  if (ONLY_ROUTES && !ONLY_ROUTES.includes(route)) continue;
  if (route === 'theme-detail') {
    for (const [i, theme] of usThemes.entries()) add({ key: `theme-us${i + 1}`, route, hash: `#themes?theme=${encodeURIComponent(theme)}`, pageIds: pageIdsOf(route), roots: ['#theme-detail-panel'] });
    if (kr) add({ key: 'theme-kr', route, hash: '#themes', pageIds: ['page-themes'], roots: ['#kr-theme-detail-panel'], krTheme: kr.replace(/\.K[SQ]$/, '') });
    continue;
  }
  for (const { sym, hash, ok, views } of targets.filter((target) => target.route === route)) {
    if (!ok) { structural.push(`${route}: route never became active at ${hash}`); continue; }
    const stem = `${route}${sym ? `-${ROLE_OF.get(sym)}` : ''}`;
    if (route === 'portfolio') { add({ key: 'portfolio-empty', route, hash, pageIds: pageIdsOf(route) }); add({ key: 'portfolio-seeded', route, hash, pageIds: pageIdsOf(route), seed: seedHoldings }); continue; }
    if (!views.length) add({ key: stem, route, hash, pageIds: pageIdsOf(route), subject: sym });
    for (const v of views) add({ key: `${stem}-${v.value}`, route, hash, pageIds: pageIdsOf(route), view: v, subject: sym });
  }
}
add({ key: 'ai-panel', route: null, hash: '#home', pageIds: ['page-home'], roots: ['#ai-panel'], panel: true });
console.log(`[screen-structure] ${states.length} states × ${VIEWPORT_IDS.length} viewports (plan ${((Date.now() - started) / 1000).toFixed(0)} s); app ${TREE}; data ${data.note}; subjects ${symbols.map((sym) => `${ROLE_OF.get(sym)}=${sym}`).join(', ')}; themes ${usThemes.map((theme, i) => `us${i + 1}=${theme}`).join(', ')}${kr ? `, KR of ${kr}` : ''}`);

// ---------------------------------------------------------------- drive
async function seed(h, holdings) {
  const { page } = h;
  await go(h, '#portfolio', ['page-portfolio']);
  for (const [i, sym] of holdings.entries()) {
    const open = page.locator('#page-portfolio button[data-action="_aioTogglePortfolioEntry"]:visible').first();
    if (!(await page.locator('#pf-entry-section.is-open #pf-add-ticker').isVisible().catch(() => false)) && await open.count()) await open.click();
    await page.waitForSelector('#pf-entry-section.is-open #pf-add-ticker', { state: 'visible', timeout: 8000 });
    await page.fill('#pf-add-ticker', sym);
    await page.fill('#pf-add-qty', String(3 + i));
    await page.fill('#pf-add-cost', /\.K[SQ]$/.test(sym) ? '50000' : '100');
    await page.click('#page-portfolio button[data-action="addPortfolioPosition"]');
    await page.waitForFunction((s) => (document.querySelector('#pf-holdings-table-section')?.innerText || '').includes(s.replace(/\.K[SQ]$/, '')), sym, { timeout: 8000 }).catch(() => {});
  }
  const close = page.locator('#page-portfolio button[data-action="_aioTogglePortfolioEntry"]:visible').first();
  if (await page.locator('#pf-entry-section.is-open').count() && await close.count()) await close.click().catch(() => {});
}

async function driveState(h, st) {
  const { page } = h;
  const errorsBefore = h.net.pageErrors.length;
  const t0 = Date.now(), phases = [];
  const mark = (name) => phases.push(`${name} ${Date.now() - t0}`);
  if (st.seed) await seed(h, st.seed);
  // The next view of the route this lane just drove is one tab press away, as for a reader: the route is not loaded again
  // (a lane drives one route's views in a row, runViewport). Any other state navigates.
  const sameRoute = !FRESH && st.view && !st.seed && !st.krTheme && !st.panel && !st.roots && h.current === st.hash
    && await page.evaluate((ids) => ids.includes(document.querySelector('.page.active')?.id), st.pageIds);
  h.current = null;
  if (sameRoute) await page.evaluate(() => { const m = document.getElementById('main-content'); if (m) m.scrollTop = 0; window.scrollTo(0, 0); });
  else if (!(await go(h, st.hash, st.pageIds))) return { error: `route never became active at ${st.hash}` };
  h.current = st.hash;
  if (st.view) {
    if (!(await clickView(page, st.view))) return { error: `view ${st.view.value} not found` };
    await page.waitForTimeout(500);
    await quiet(h);
  }
  if (st.krTheme) {
    if (!(await clickView(page, { kind: 'view', value: 'korea' }))) return { error: 'themes korea view not found' };
    await quiet(h);
    const opened = await page.evaluate((code) => {
      const map = window.KR_THEME_MAP || {};
      const id = Object.keys(map).find((k) => (map[k] || []).some((row) => String(row?.code || row) === code));
      return id && typeof window.openKrThemeDetail === 'function' ? window.openKrThemeDetail(id, { settle: true }) !== false : false;
    }, st.krTheme);
    if (!opened) return { error: `no Korean theme holds ${st.krTheme}` };
    await quiet(h);
  }
  if (st.panel) {
    await page.click('#topbar-ai-btn').catch(() => page.evaluate(() => window.toggleAIPanel?.()));
    await quiet(h, 8000);
  }
  if (st.roots) {
    const shown = await page.waitForFunction((sel) => { const el = document.querySelector(sel); return el && el.getClientRects().length > 0 && el.innerText.trim().length > 40; }, st.roots[0], { timeout: 15000 }).then(() => true).catch(() => false);
    if (!shown) return { error: `${st.roots[0]} never shown` };
  }
  mark('open');
  await warm(page);
  await quiet(h, 6000);
  mark('warm');
  // A block still on its loading words is not the screen a reader gets: wait for them to clear (at most 6 s), then settle.
  const roots = st.roots || ['.page.active'];
  const loading = await page.waitForFunction((sels) => !sels.some((s) => /(불러오는 중|확인 중|계산 중|준비 중|기다리는 중)/.test(document.querySelector(s)?.innerText || '')), roots, { timeout: 6000, polling: 250 }).then(() => false).catch(() => true);
  if (loading) await quiet(h, 4000);
  mark(loading ? 'loading-words' : 'loaded');
  // Late charts and lazily painted sections change the layout after the page went quiet: collect until two reads 1.5 s
  // apart agree (at most four reads), re-scrolling between them so lazy blocks get their turn.
  const args = { rootSelectors: st.roots || null, allowedFoldKinds: ALLOWED_FOLD_KINDS, allowedFoldNames: ALLOWED_FOLD_NAMES, routeIds: ROUTE_IDS };
  const signature = (r) => JSON.stringify(measureState(r).metrics);
  let raw = await page.evaluate(collectStructure, args);
  for (let i = 0; i < 3; i += 1) {
    await page.waitForTimeout(1500);
    await warm(page);
    await quiet(h, 4000);
    const next = await page.evaluate(collectStructure, args);
    const same = signature(next) === signature(raw);
    raw = next;
    mark(`read${i + 2}`);
    if (same) break;
  }
  log(`  ${st.key} phases: ${phases.join(', ')}`);
  if (st.panel) await page.click('#topbar-ai-btn').catch(() => {});
  const pageErrors = h.net.pageErrors.slice(errorsBefore);
  const face = FACE ? await page.evaluate(collectFaceWords, { rootSelectors: st.roots || null, terms: FACE_TERMS.map(({ id, pattern }) => ({ id, pattern })) }) : null;
  return { raw, pageErrors, face };
}

const results = {}; // key → { vp → { metrics, detail, segments } }
async function runViewport(vp) {
  const plain = states.filter((s) => !s.seed);
  const seeded = states.filter((s) => s.seed);
  // One route's views stay together in one lane (driveState presses the next tab instead of loading the route again); the
  // groups go to the lane with the fewest states so far.
  const lanes = Array.from({ length: Math.min(CONCURRENCY, plain.length) }, () => []);
  const groups = new Map();
  for (const s of plain) groups.set(s.hash, [...(groups.get(s.hash) || []), s]);
  for (const group of [...groups.values()].sort((a, b) => b.length - a.length)) lanes.reduce((min, lane) => (lane.length < min.length ? lane : min)).push(...group);
  if (seeded.length) lanes.push(seeded); // own context: the seeded book must not reach the other states
  await Promise.all(lanes.map(async (lane) => {
    const h = await openHandle(vp);
    for (const st of lane) {
      const t0 = Date.now();
      let out;
      try { out = await driveState(h, st); } catch (e) { out = { error: String(e.message).slice(0, 200) }; }
      if (out.error) { structural.push(`${st.key} (${vp}): ${out.error}`); continue; }
      for (const e of out.pageErrors) structural.push(`${st.key} (${vp}): uncaught page error ${e}`);
      (results[st.key] ||= {})[vp] = { ...measureState(out.raw, { names: renderedNameHits }), face: out.face };
      log(`${st.key} ${vp} ${Date.now() - t0}ms`, JSON.stringify(results[st.key][vp].metrics));
    }
    await h.context.close();
  }));
}
await Promise.all(VIEWPORT_IDS.map(runViewport));
await browser.close();
server.kill();

// DESIGN §6.1-2: a view never repeats another view's reading sentence. The one allowed pair is one owner's deliberate
// quote: 매크로 › 주제별's credit sentence on 테마 › AI 공급망 (credit-reading.js). Hard, both modes.
const VIEW_DUPLICATE_ALLOW = Object.freeze([Object.freeze(['macro-topics', 'themes-ai'])]);
// One view is a route and its view tab (screen-structure.mjs crossViewDuplicates (i)): another ticker, theme or seeded book
// is the same view; the entity (route + ticker) lets the ticker hero above its tabs count once (ii).
const viewIdOf = (s) => `${s.route ?? 'panel'}:${s.krTheme ? 'kr' : s.view?.value || ''}`;
const viewDuplicates = crossViewDuplicates(states.filter((s) => results[s.key]?.desktop).map((s) => ({ key: s.key, route: s.route ?? 'panel', view: viewIdOf(s),
  entity: s.subject ? `${s.route}:${s.subject}` : null, sentences: results[s.key].desktop.readings })), { allow: VIEW_DUPLICATE_ALLOW });
const viewDuplicateRows = viewDuplicates.map((d) => `view duplicate [${d.views.join(' + ')}] ${d.text.slice(0, 140)}`);
// DESIGN §6.2 C5: the market views' first screen carries what, why, so-what and next (screen-structure.mjs
// headElementsMissing). The views whose head owns a market reading; reference, stock and list views are outside.
const HEAD_FOUR_VIEWS = Object.freeze(['home', 'briefing', 'market-news-main', 'signal-now', 'signal-story', 'signal-korea', 'breadth', 'sentiment',
  'macro-summary', 'macro-topics', 'macro-releases', 'fxbond-rates', 'fxbond-fx', 'fxbond-assets',
  // 테마와 섹터 and 기술적 분석: the views whose head reads the market or a theme (the map, the rank list and the stock
  // cards are reference views).
  'themes-summary', 'themes-scenario', 'themes-ai', 'theme-us1', 'theme-us2', 'charts-indexes', 'charts-analysis']);
const headFourRows = [];
for (const st of states) for (const vp of VIEWPORT_IDS) {
  const r = results[st.key]?.[vp];
  if (!r || !HEAD_FOUR_VIEWS.includes(st.key)) continue;
  const missing = headElementsMissing(r.firstScreen, r.detail?.headline);
  if (missing.length) headFourRows.push(`${st.key} ${vp} [c5-head-four] missing ${missing.join(', ')}${VERBOSE ? ` | first screen: ${String(r.firstScreen || '').replace(/\s+/g, ' ').slice(0, 1500)}` : ''}`);
}

if (FACE) {
  const rows = [...viewDuplicateRows, ...headFourRows];
  for (const st of states) for (const vp of VIEWPORT_IDS) {
    const r = results[st.key]?.[vp];
    if (!r) continue;
    // The knowledge library and the chat panel are reference and conversation, not market views: no head sentence.
    const noHead = /^(ai-panel|principles|masters|atlas|guide)$/.test(st.key);
    for (const f of faceWordFailures(r.face)) if (!(noHead && f.rule !== 'a-term')) rows.push(`${st.key} ${vp} [${f.rule}] ${f.detail}`);
  }
  const secsFace = ((Date.now() - started) / 1000).toFixed(0);
  if (JSON_OUT) writeFileSync(JSON_OUT, JSON.stringify({ states: Object.fromEntries(states.map((s) => [s.key, Object.fromEntries(VIEWPORT_IDS.map((vp) => [vp, results[s.key]?.[vp]?.face || null]))])), structural, failures: rows }, null, 1));
  const all = [...structural.map((s) => `structural: ${s}`), ...rows];
  const byRule = ['a-term', 'b-head', 'c-rule-head', 'd-one-sentence', 'e-head-length'].map((rule) => `${rule} ${rows.filter((r) => r.includes(`[${rule}]`)).length}`).join(', ');
  if (all.length) { console.error(`[face-words] FAIL (${secsFace}s): ${all.length} (${byRule})\n${all.map((f) => `  ${f}`).join('\n')}`); process.exit(1); }
  console.log(`[face-words] PASS (${secsFace}s): ${states.length} states × ${VIEWPORT_IDS.length} viewports; every view has one rule head and no unglossed term.`);
  process.exit(0);
}

// ---------------------------------------------------------------- judge
const baseline = readJson(BASELINE) || { states: {}, rebuilt: [], duplicates: null };
const rebuilt = new Set(baseline.rebuilt || []);
const failures = [...structural.map((s) => `structural: ${s}`), ...viewDuplicateRows];
const ratchetOn = sameBaselineData(baseline.data, data.sha);
if (!ratchetOn && !UPDATE) console.log(`[screen-structure] SKIP ratchet: the baseline was measured on ${baseline.data || 'unknown data'}, this run reads ${data.note}; hard limits of rebuilt states still judge`);
const worse = [];
const limitRows = [];
for (const st of states) {
  for (const vp of VIEWPORT_IDS) {
    const now = results[st.key]?.[vp]?.metrics;
    if (!now) continue;
    const before = baseline.states?.[st.key]?.[vp];
    if (ratchetOn) for (const w of ratchetWorse(before, now)) worse.push({ key: st.key, vp, ...w });
    const rows = hardLimits(now, vp);
    limitRows.push({ key: st.key, vp, rows });
    // The sentences and blocks behind a count: a failure on live data is fixed from the sentence, not from the number.
    const detail = results[st.key]?.[vp]?.detail;
    const behind = (r) => /sentences with/.test(r.limit) ? (detail?.long || []).map((x) => ` | ${x.n}: ${x.text.slice(0, 140)}`).join('')
      : /top-level blocks/.test(r.limit) ? ` | ${(detail?.blocks || []).join(', ')}` : '';
    if (rebuilt.has(st.key)) for (const r of rows.filter((x) => !x.met)) failures.push(`hard limit (rebuilt state): ${st.key} ${vp} — ${r.limit}, measured ${r.value}${behind(r)}`);
  }
}
for (const w of worse) failures.push(`ratchet: ${w.key} ${w.vp} ${w.measure} ${w.base} → ${w.now}`);
const fullRun = !ONLY_ROUTES && VIEWPORT_IDS.includes('desktop');
const dupInput = states.filter((s) => s.route && results[s.key]?.desktop).map((s) => ({ key: s.key, route: s.route, segments: results[s.key].desktop.segments }));
const duplicates = crossRouteDuplicates(dupInput);
if (ratchetOn && fullRun && baseline.duplicates != null && duplicates.length > baseline.duplicates) failures.push(`cross-route duplicates rose ${baseline.duplicates} → ${duplicates.length}`);
for (const key of Object.keys(baseline.states || {})) if (fullRun && !states.some((s) => s.key === key)) console.log(`[screen-structure] note: baseline state ${key} is no longer driven (a view or subject left); remove it with --update-baseline`);
for (const key of rebuilt) if (!states.some((s) => s.key === key) && fullRun) failures.push(`rebuilt state ${key} is not driven`);

// ---------------------------------------------------------------- report
const COLS = ['blocks', 'screens', 'charsAbove', 'charsTotal', 'numbersAbove', 'numbersTotal', 'longSentences', 'headlineNumbers', 'navLayers', 'hScrollBlocks', 'badFolds', 'deadBlocks', 'emptyNoAction', 'nameHits'];
const SHORT = { blocks: 'blocks', screens: 'screens', charsAbove: 'chars↑fold', charsTotal: 'chars', numbersAbove: 'nums↑fold', numbersTotal: 'nums', longSentences: 'sent>3', headlineNumbers: 'head#', navLayers: 'nav', hScrollBlocks: 'h-scroll', badFolds: 'bad folds', deadBlocks: 'no link', emptyNoAction: 'empty/no act', nameHits: 'names' };
const cell = (b, n, k) => (b?.[k] == null ? `${n?.[k] ?? '–'}` : b[k] === n?.[k] ? `${n[k]}` : `${b[k]}→${n?.[k] ?? '–'}`);
const lines = [];
lines.push(`| state | vp | ${COLS.map((k) => SHORT[k]).join(' | ')} | limits unmet |`, `|---|---|${COLS.map(() => '---:').join('|')}|---|`);
for (const st of states) for (const vp of VIEWPORT_IDS) {
  const now = results[st.key]?.[vp]?.metrics;
  if (!now) continue;
  const before = baseline.states?.[st.key]?.[vp];
  const unmet = limitRows.find((r) => r.key === st.key && r.vp === vp).rows.filter((r) => !r.met).map((r) => r.limit.split(' ')[0] === 'top-level' ? 'blocks' : r.limit.split(' ')[0]);
  lines.push(`| ${st.key}${rebuilt.has(st.key) ? ' (rebuilt)' : ''} | ${vp} | ${COLS.map((k) => cell(before, now, k)).join(' | ')} | ${unmet.join(', ') || 'none'} |`);
}
const met = limitRows.filter((r) => r.rows.every((x) => x.met)).length;
const perLimit = {};
for (const r of limitRows) for (const x of r.rows) { perLimit[x.limit] ||= { met: 0, unmet: 0 }; perLimit[x.limit][x.met ? 'met' : 'unmet'] += 1; }
if (REPORT) {
  console.log(lines.join('\n'));
  console.log(`\nHard limits: ${met}/${limitRows.length} state×viewport rows meet all; per limit: ${Object.entries(perLimit).map(([k, v]) => `${k}: ${v.met} met / ${v.unmet} unmet`).join('; ')}`);
  console.log(`\nCross-route duplicate sentences (>= 40 chars, desktop): ${duplicates.length}${baseline.duplicates != null ? ` (baseline ${baseline.duplicates})` : ''}`);
  for (const d of duplicates.slice(0, 20)) console.log(`- [${d.routes.join(' + ')}] ${d.text.slice(0, 140)}`);
  const longs = states.flatMap((s) => (results[s.key]?.desktop?.detail.long || []).map((l) => `${s.key}: [${l.n}] ${l.text.slice(0, 120)}`));
  if (VERBOSE) { console.log('\nSentences with more than 3 numbers (desktop):'); longs.forEach((l) => console.log(`- ${l}`)); }
}
if (JSON_OUT) writeFileSync(JSON_OUT, JSON.stringify({ states: Object.fromEntries(states.map((s) => [s.key, { route: s.route, hash: s.hash, view: s.view?.value || null, ...Object.fromEntries(VIEWPORT_IDS.map((vp) => [vp, results[s.key]?.[vp] ? { metrics: results[s.key][vp].metrics, ...results[s.key][vp].detail } : null])) }])), duplicates, structural, worse, perLimit }, null, 1));

if (UPDATE) {
  if (structural.length) { console.error(`[screen-structure] not writing the baseline: ${structural.length} structural failure(s)\n${structural.map((s) => `  ${s}`).join('\n')}`); process.exit(1); }
  const next = { schemaVersion: 1,
    note: 'Ratchet of scripts/ci-screen-structure-check.mjs: per state and viewport the measures may not rise (layout measures have a small tolerance; counts are exact). Add a state key to `rebuilt` when its screen is rebuilt to DESIGN.md §1; from then on its hard limits fail the check. Regenerate after an intended change with --update-baseline (a full run keeps `rebuilt`).',
    data: data.sha ? `pinned fixture ${data.sha}` : data.note,
    measured: { tree: TREE, servedFrom: SERVE_ROOT ? 'a git worktree of that commit (--serve-root)' : 'this checkout', at: new Date().toISOString() },
    rebuilt: [...rebuilt],
    duplicates: fullRun ? duplicates.length : baseline.duplicates ?? null,
    states: { ...(fullRun ? {} : baseline.states), ...Object.fromEntries(states.filter((s) => results[s.key]).map((s) => [s.key, { route: s.route, ...Object.fromEntries(VIEWPORT_IDS.filter((vp) => results[s.key][vp]).map((vp) => [vp, results[s.key][vp].metrics])) }])) } };
  writeFileSync(BASELINE, `${JSON.stringify(next, null, 1)}\n`);
  console.log(`[screen-structure] baseline written: ${Object.keys(next.states).length} states, duplicates ${next.duplicates}`);
}

const secs = ((Date.now() - started) / 1000).toFixed(0);
if (!UPDATE && failures.length) {
  console.error(`[screen-structure] FAIL (${secs}s): ${failures.length}\n${failures.slice(0, 60).map((f) => `  ${f}`).join('\n')}`);
  process.exit(1);
}
if (!UPDATE && !existsSync(BASELINE)) { console.error('[screen-structure] FAIL: no baseline; run with --update-baseline'); process.exit(1); }
console.log(`[screen-structure] PASS (${secs}s): ${states.length} states × ${VIEWPORT_IDS.length} viewports; hard limits met on ${met}/${limitRows.length}; duplicates ${duplicates.length}; rebuilt ${rebuilt.size}.`);
