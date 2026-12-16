#!/usr/bin/env node
// v60.85 (owner 2026-12-01, browser tier of the reflection sweep): scripts/ci-reflection-sweep-check.mjs drives the pure
// readers over the whole universe x a clock matrix but cannot see what only exists in the browser. This sweep drives the
// real app (Playwright, the local static server of scripts/lib/browser-gate.mjs, the pinned data of
// scripts/browser-data-fixture.mjs) and counts three things on real screens:
//
//   A  one page, one basis — every route of architecture/route-owners.json (subject routes once per sampled symbol or
//      theme), every fold opened, every page view / role=tab / data-period switch clicked; per block (nearest id-bearing
//      container) the text units, hover titles and aria-labels are read, facts (subject, measure, window, value, date)
//      extracted (scripts/lib/reflection-browser-facts.mjs) and every pair of blocks printing one fact compared; the AI
//      context the app would send for the screen (window._aioScreenBasisContext, __aioMarketNowContext — never the model)
//      is one more block. Run at every clock point (scripts/lib/reflection-browser-plan.mjs clockPoints).
//   B  late-arriving artifacts — per route, each same-origin data request of a clean load is delayed 3 s in turn; the
//      final text of every block must equal the all-loaded baseline and no block may rest on a placeholder. Then three
//      random-order passes (every data request delayed 0–3 s by a seeded hash).
//   C  live quotes over closes — a US stock, USD/KRW and a KR stock get a mocked quote (Yahoo spark/chart and Naver polling
//      through the Worker relay, the fast-plane /quotes snapshot) that differs from the close by a known amount at a known
//      time; every place that shows the instrument must print one value/basis, a 종가 label never sits on the live value,
//      close-labelled figures do not move, the change matches the basis.
//
// Structural failures always fail: a route never becomes active, an uncaught page error, an unexpected console error, a
// local 4xx/5xx, a block that never settles. Data-dependent counts are held to the ratchet
// scripts/reflection-browser-baseline.json (per class, the most allowed; a count may only fall).
//
//   node scripts/ci-reflection-browser-sweep.mjs [--report] [--update-baseline] [--routes a,b] [--symbols 12] [--live]
//        [--json <file>] [--clocks id,id] [--passes A,B,C] [--concurrency 6] [--max-switches 30] [--verbose]
//   --live   read-only against the deployed site (no fixture, no clock, no mocks; pass A at the real clock and the
//            cross-page quote comparison only). The AI model is never called in any mode.
import { chromium } from 'playwright';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { repoRoot as root } from './lib/repo-fs.mjs';
import { startLocalServer, closeAll } from './lib/browser-gate.mjs';
import { NETWORK_NOISE } from '../.claude/skills/verify-aio/scripts/lib/drive.mjs';
import { routeBlocks } from './lib/reflection-routes.mjs';
import { mutationCounterScript, settle, openFolds, discoverSwitches, clickSwitch, collectPage, mergeCollection } from './lib/reflection-browser-page.mjs';
import { buildInstrumentIndex, factsOf, CLOSE_WORD } from './lib/reflection-browser-facts.mjs';
import { createFactExtractor, factKey, comparePair } from './lib/reflection-facts.mjs';
import { fixtureDataRoot, routeRegistry, SUBJECT_ROUTES, symbolSample, themeSample, clockPoints, ownerIndex } from './lib/reflection-browser-plan.mjs';

const started = Date.now();
const argv = process.argv.slice(2);
const flag = (name) => argv.includes(name);
const opt = (name, fallback = null) => (argv.includes(name) ? argv[argv.indexOf(name) + 1] : fallback);
const REPORT = flag('--report');
const UPDATE = flag('--update-baseline');
const LIVE = flag('--live');
const VERBOSE = flag('--verbose');
const SYMBOLS = Math.max(1, Number(opt('--symbols', 12)) || 12);
const CONCURRENCY = Math.max(1, Number(opt('--concurrency', 6)) || 6);
const MAX_SWITCHES = Math.max(0, Number(opt('--max-switches', 30)) || 30);
const ONLY_ROUTES = opt('--routes') ? opt('--routes').split(',').map((s) => s.trim()).filter(Boolean) : null;
const ONLY_CLOCKS = opt('--clocks') ? opt('--clocks').split(',').map((s) => s.trim()).filter(Boolean) : null;
const PASSES = new Set((opt('--passes', 'A,B,C')).toUpperCase().split(','));
const JSON_OUT = opt('--json');
const BASELINE = join(root, 'scripts/reflection-browser-baseline.json');
const UNCOVERED = join(root, 'scripts/reflection-sweep-uncovered.json');
const LIVE_BASE = String(process.env.AIO_LIVE_BASE || 'https://ysnle.github.io/aio-screener').replace(/\/$/, ''); // the deploy (scripts/ci-live-invariant-check.mjs)
const LATE_DELAY_MS = 3000;
// CI shard: delay only these artifacts (basenames), and run this many random orders (full run: every artifact, 3 orders).
const LATE_ARTIFACTS = opt('--late-artifacts') ? opt('--late-artifacts').split(',').map((s) => s.trim()).filter(Boolean) : null;
const RANDOM_ORDERS = Math.max(0, Number(opt('--random-orders', 3)));
const AI_PATHS = /\/(openai|anthropic|chat|ai|responses)(\/|$|\?)/; // the Worker's model endpoints: never called

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const norm = (t) => String(t || '').replace(/\s+/g, ' ').trim();
const clip = (t, n = 160) => { const s = norm(t); return s.length > n ? `${s.slice(0, n)}…` : s; };
const hash = (text) => { let h = 2166136261; for (const ch of String(text)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const decodeDeep = (url) => { let d = url; for (let i = 0; i < 3; i += 1) { try { const n = decodeURIComponent(d); if (n === d) break; d = n; } catch (_) { break; } } return d; };

// ---------------------------------------------------------------- plan
const data = LIVE ? { dir: join(root, 'public-data'), overlay: null, sha: null, clockAt: null, note: `live site ${LIVE_BASE} (read-only)` } : fixtureDataRoot();
const registry = routeRegistry().filter((r) => !ONLY_ROUTES || ONLY_ROUTES.includes(r.id));
const { sample, universe, strataSizes } = await symbolSample(data.dir, SYMBOLS);
const themes = themeSample(3);
const clocks = LIVE ? [{ id: 'real-clock', label: 'real clock (live site)', ms: null, group: 'live' }] : await clockPoints({ dataDir: data.dir, baselineIso: data.clockAt, ids: ONLY_CLOCKS });
const owner = ownerIndex();
const krNames = (() => { try { return JSON.parse(readFileSync(join(data.dir, 'kr-index-weights.json'), 'utf8')).markets; } catch (_) { return {}; } })();
const instrumentUniverse = [...universe, ...Object.entries(krNames).flatMap(([m, b]) => (b?.rows || []).map((r) => ({ sym: `${r.code}.${m === 'KOSDAQ' ? 'KQ' : 'KS'}`, name: r.name })))];
const INDEX = buildInstrumentIndex(instrumentUniverse);
const DATA_DAY = new Date((clocks.find((c) => c.id === 'data-clock')?.ms) ?? Date.now()).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const EXTRACTOR = createFactExtractor({ tickers: universe.map((r) => r.sym), dataDay: DATA_DAY });
const routeModule = Object.fromEntries(registry.map((r) => [r.id, r.module]));
const surfaceIdsOf = Object.fromEntries(registry.map((r) => [r.id, r.surfaceIds]));

// A state is one (route, subject) the reader can open by address.
const pageIdsOf = (route) => (route === 'technical' ? ['page-charts', 'page-technical'] : route === 'theme-detail' ? ['page-themes', 'page-theme-detail'] : [`page-${route}`]);
const states = [];
for (const r of registry) {
  if (r.id === 'theme-detail') { for (const theme of themes) states.push({ route: r.id, subject: theme, stratum: 'theme', hash: SUBJECT_ROUTES['theme-detail'](theme), extraRoots: ['#theme-detail-panel'] }); continue; }
  if (SUBJECT_ROUTES[r.id]) { for (const s of sample) states.push({ route: r.id, subject: s.sym, stratum: s.stratum, hash: SUBJECT_ROUTES[r.id](s.sym), extraRoots: [] }); continue; }
  states.push({ route: r.id, subject: r.id === 'portfolio' ? 'seeded' : null, stratum: null, hash: `#${r.id}`, extraRoots: [] });
}
for (const s of states) { s.pageIds = pageIdsOf(s.route); s.key = `${s.route}${s.subject ? `:${s.subject}` : ''}`; }
const seedHoldings = [sample.find((s) => s.stratum === 'US mega-cap')?.sym || 'MSFT', sample.find((s) => s.stratum === 'KOSPI large')?.sym || '005930.KS'];

// ---------------------------------------------------------------- browser plumbing
let server = null;
let browser = null;
const BASE = LIVE ? LIVE_BASE : null;
const structural = [];
const addStructural = (kind, where, detail) => structural.push({ kind, where, detail: clip(detail, 300) });

if (!LIVE) server = await startLocalServer(0, { label: 'reflection-browser', timeoutMs: 30000, env: data.overlay ? { AIO_BROWSER_DATA_ROOT: data.overlay } : {} });
process.on('exit', () => { try { if (server && server.exitCode === null) server.kill(); } catch (_) { /* gone */ } });
browser = await chromium.launch();

async function openPage({ clockMs = null, handler = null, delay = null } = {}) {
  const base = BASE || `http://127.0.0.1:${server.port}`;
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', serviceWorkers: 'block' });
  if (clockMs != null) await context.clock.setFixedTime(new Date(clockMs));
  await context.addInitScript(mutationCounterScript);
  const page = await context.newPage();
  const net = { inflight: 0, data: [], consoleErrors: [], pageErrors: [], failedLocal: [], finished: new Map(), requested: new Map(), base };
  const local = (url) => url.startsWith(base);
  const dataPath = (url) => { const p = new URL(url).pathname.replace(/^\/aio-screener/, ''); return /^\/(public-data\/.+\.json|public-config\.json)$/.test(p) ? p : null; };
  page.on('request', (req) => { if (!local(req.url())) return; net.inflight += 1; const p = dataPath(req.url()); if (p) { if (!net.data.includes(p)) net.data.push(p); if (!net.requested.has(p)) net.requested.set(p, Date.now()); } });
  const done = (req) => { if (!local(req.url())) return; net.inflight = Math.max(0, net.inflight - 1); const p = dataPath(req.url()); if (p) net.finished.set(p, Date.now()); };
  page.on('requestfinished', done);
  page.on('requestfailed', done);
  page.on('console', (m) => { if (m.type() === 'error' && !NETWORK_NOISE.test(m.text())) net.consoleErrors.push(clip(m.text(), 240)); });
  page.on('pageerror', (e) => net.pageErrors.push(clip(e.message, 240)));
  page.on('response', (r) => { if (local(r.url()) && r.status() >= 400) net.failedLocal.push(`${r.status()} ${r.url().slice(base.length)}`); });
  await page.route('**/*', async (route) => {
    const req = route.request();
    const url = req.url();
    if (AI_PATHS.test(new URL(url).pathname) && req.method() === 'POST') return route.abort();
    if (local(url)) {
      const p = dataPath(url);
      const ms = p && delay ? delay(p) : 0;
      if (ms > 0) await sleep(ms);
      return route.continue().catch(() => {});
    }
    if (handler) { const answer = handler(url, req); if (answer) return route.fulfill({ status: answer.status || 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: typeof answer.body === 'string' ? answer.body : JSON.stringify(answer.body) }).catch(() => {}); }
    if (LIVE) return route.continue().catch(() => {});
    if (/cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com/.test(url)) return route.continue().catch(() => {}); // pinned libraries
    return route.abort().catch(() => {});
  });
  return { context, page, net, base };
}

async function boot(handle, hash = '#home') {
  await handle.page.goto(`${handle.base}/index.html${hash}`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await handle.page.waitForFunction(() => typeof window.showPage === 'function' && document.querySelector('.page.active'), null, { timeout: 45000 });
}

async function goto(handle, state) {
  const { page, net } = handle;
  const current = await page.evaluate(() => location.hash);
  if (current === state.hash) await page.evaluate(() => { location.hash = '#home'; });
  await page.evaluate((h) => { location.hash = h; }, state.hash);
  const active = await page.waitForFunction((ids) => ids.includes(document.querySelector('.page.active')?.id), state.pageIds, { timeout: 20000 }).then(() => true).catch(() => false);
  if (!active) return { active: false, activeId: await page.evaluate(() => document.querySelector('.page.active')?.id || null) };
  if (state.extraRoots.length) await page.waitForFunction((sel) => { const el = document.querySelector(sel); return el && el.offsetParent !== null && el.innerText.trim().length > 40; }, state.extraRoots[0], { timeout: 15000 }).catch(() => {});
  return { active: true, settle: await settle(page, { inflight: () => net.inflight, maxMs: 20000 }) };
}

async function seedPortfolio(handle) {
  const { page } = handle;
  const seeded = [];
  try {
    await goto(handle, { hash: '#portfolio', pageIds: ['page-portfolio'], extraRoots: [] });
    for (const [i, sym] of seedHoldings.entries()) {
      const open = page.locator('#page-portfolio button[data-action="_aioTogglePortfolioEntry"]:visible').first();
      if (!(await page.locator('#pf-entry-section.is-open #pf-add-ticker').isVisible().catch(() => false)) && await open.count()) await open.click();
      await page.waitForSelector('#pf-entry-section.is-open #pf-add-ticker', { state: 'visible', timeout: 8000 });
      await page.fill('#pf-add-ticker', sym);
      await page.fill('#pf-add-qty', String(3 + i));
      await page.fill('#pf-add-cost', /\.K[SQ]$/.test(sym) ? '50000' : '100');
      await page.click('#page-portfolio button[data-action="addPortfolioPosition"]');
      const ok = await page.waitForFunction((s) => (document.querySelector('#pf-holdings-table-section')?.innerText || '').includes(s.replace(/\.K[SQ]$/, '')), sym, { timeout: 8000 }).then(() => true).catch(() => false);
      if (ok) seeded.push(sym);
    }
  } catch (error) { addStructural('portfolio seed failed', 'portfolio', error.message); }
  return seeded;
}

async function aiContext(page) {
  return page.evaluate(async () => {
    await window.__aioLoadMarketNowContext?.();
    const parts = [];
    try { if (typeof window._aioScreenBasisContext === 'function') parts.push(window._aioScreenBasisContext() || ''); } catch (_) { /* reader failed: empty */ }
    try { if (typeof window.__aioMarketNowContext === 'function') parts.push(window.__aioMarketNowContext('지금 오늘 시장 상황 한국 원달러 앞으로 전망') || ''); } catch (_) { /* reader failed: empty */ }
    return parts.filter(Boolean).join('\n');
  }).catch(() => '');
}

/** Drive one state: arrive, settle, open folds, collect, then every view and in-view switch. */
async function driveState(handle, state, { switches = true } = {}) {
  const { page, net } = handle;
  const where = `${state.key}`;
  const errorsBefore = { c: net.consoleErrors.length, p: net.pageErrors.length, l: net.failedLocal.length };
  const arrived = await goto(handle, state);
  if (!arrived.active) { addStructural('route never active', where, `active page ${arrived.activeId}`); return null; }
  const surfaceIds = surfaceIdsOf[state.route] || [];
  await openFolds(page, state.extraRoots);
  await settle(page, { inflight: () => net.inflight, maxMs: 6000 });
  const union = mergeCollection({}, await collectPage(page, { surfaceIds, extraRoots: state.extraRoots }), null);
  let clicked = 0;
  if (switches && MAX_SWITCHES) {
    const all = await discoverSwitches(page);
    const views = all.filter((s) => s.kind === 'view');
    for (const view of views.length ? views : [null]) {
      if (clicked >= MAX_SWITCHES) break;
      if (view) { if (!(await clickSwitch(page, view))) continue; clicked += 1; await settle(page, { inflight: () => net.inflight, maxMs: 8000 }); await openFolds(page, state.extraRoots); await settle(page, { inflight: () => net.inflight, maxMs: 4000 }); mergeCollection(union, await collectPage(page, { surfaceIds, extraRoots: state.extraRoots }), `view:${view.value}`); }
      const inner = (await discoverSwitches(page)).filter((s) => s.kind !== 'view' && !s.selected);
      for (const sw of inner) {
        if (clicked >= MAX_SWITCHES) break;
        if (!(await clickSwitch(page, sw))) continue;
        clicked += 1;
        await settle(page, { inflight: () => net.inflight, maxMs: 8000 });
        await openFolds(page, state.extraRoots);
        await settle(page, { inflight: () => net.inflight, maxMs: 4000 });
        mergeCollection(union, await collectPage(page, { surfaceIds, extraRoots: state.extraRoots }), `${view ? `view:${view.value} ` : ''}${sw.kind}:${sw.label || sw.value}`);
      }
    }
  }
  const ai = await aiContext(page);
  // A block that never settles: two reads 1.5 s apart on a page that was left alone differ.
  let unsettled = [];
  if (!arrived.settle?.settled) {
    const a = await collectPage(page, { surfaceIds, extraRoots: state.extraRoots });
    await sleep(1500);
    const b = await collectPage(page, { surfaceIds, extraRoots: state.extraRoots });
    unsettled = Object.keys({ ...a.blocks, ...b.blocks }).filter((id) => norm(a.blocks[id]?.text) !== norm(b.blocks[id]?.text));
    for (const id of unsettled) addStructural('block never settles', `${where} #${id}`, `${owner(id, routeModule[state.route])}: ${clip(a.blocks[id]?.text, 80)} → ${clip(b.blocks[id]?.text, 80)}`);
  }
  for (const e of net.consoleErrors.slice(errorsBefore.c)) addStructural('console error', where, e);
  for (const e of net.pageErrors.slice(errorsBefore.p)) addStructural('uncaught page error', where, e);
  for (const e of net.failedLocal.slice(errorsBefore.l)) addStructural('local 4xx/5xx', where, e);
  return { ...union, ai, switchesClicked: clicked, unsettled };
}

async function pool(items, worker, n = CONCURRENCY) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async (_, slot) => {
    for (let i = next++; i < items.length; i = next++) out[i] = await worker(items[i], slot, i);
  }));
  return out;
}

// ---------------------------------------------------------------- pass A: one page, one basis, at every clock point
const routeStats = {};
const statOf = (route) => (routeStats[route] ||= { states: 0, blocks: new Set(), surfacesSeen: new Set(), units: 0, facts: 0, pairs: 0, disagreements: 0, aiPairs: 0, aiDisagreements: 0, placeholders: 0, switches: 0, late: 0, lateChecks: 0, quote: 0, quoteChecks: 0, classes: new Map() });
const examples = { A: [], AI: [], P: [], B: [], C: [] };
const classCounts = new Map();
const bump = (cls, n = 1) => classCounts.set(cls, (classCounts.get(cls) || 0) + n);
const blocksSeenAll = new Map(); // block id → Set(route)
const extractorGaps = { count: 0, through: 0 };
const idsSeen = new Map(); // element id → { routes, shown, text }
const passAByClock = {};
const crossPage = new Map(); // clock|instrument|measure → Map(value → [where])

function analyzeState(state, result, clock) {
  const st = statOf(state.route);
  st.states += 1;
  st.switches += result.switchesClicked;
  for (const [id, b] of Object.entries(result.blocks)) {
    st.blocks.add(id);
    if (b.surface) st.surfacesSeen.add(id);
    if (!blocksSeenAll.has(id)) blocksSeenAll.set(id, new Set());
    blocksSeenAll.get(id).add(state.route);
    if (b.placeholder) {
      st.placeholders += 1; bump(`P: block rests on a placeholder (${state.route})`);
      if (examples.P.length < 30) examples.P.push({ clock: clock.id, state: state.key, block: id, owner: owner(id, routeModule[state.route]), text: clip(b.text, 120) });
    }
  }
  st.units += result.units.length;
  for (const [id, v] of Object.entries(result.ids || {})) { const held = idsSeen.get(id) || { routes: new Set(), shown: false, text: false }; held.routes.add(state.route); held.shown ||= v.shown; held.text ||= v.text; idsSeen.set(id, held); }
  // The node sweep's own extractor (scripts/lib/reflection-facts.mjs createFactExtractor / factKey / comparePair), so the
  // two tiers speak one vocabulary: a pair fails only when both sides are sure (explicit or typed date, explicit window).
  const units = [...result.units, ...(result.ai ? result.ai.split('\n').map((line) => ({ block: 'ai-context', kind: 'ai', text: line })) : [])];
  const facts = [];
  let unresolved = 0;
  for (const u of units) {
    let out;
    try { out = EXTRACTOR.extract(u.text, { source: u.block }); } catch (error) { addStructural('fact extractor threw', `${state.key} #${u.block}`, error.message); continue; }
    unresolved += out.unresolved.length;
    for (const f of out.facts) {
      // Two shapes the shared extractor still reads as facts: a count ("S&P 500 499개 종목") and a move up to a date
      // ("코스피 12/1까지 +5.6%", several sessions). Held out here and counted, so they are reported, not compared.
      const t = String(f.text || '');
      if (/\d\s*(?:개|종목|건)/.test(t.slice(t.search(/\d/))) && f.measure === 'level' && !f.unit?.match(/%|bp/)) { extractorGaps.count += 1; continue; }
      if (f.measure === 'change' && /\d{1,2}\/\d{1,2}\s*까지/.test(t)) { extractorGaps.through += 1; continue; }
      facts.push({ ...f, block: u.block, via: u.kind });
    }
  }
  st.facts += facts.length;
  st.unresolved = (st.unresolved || 0) + unresolved;
  const byKey = new Map();
  for (const f of facts) { const k = factKey(f); if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(f); }
  let pairs = 0, dis = 0;
  for (const [key, list] of byKey) {
    const reps = [];
    const seen = new Set();
    for (const f of list) { const sig = `${f.block}|${f.value}|${f.date}`; if (!seen.has(sig)) { seen.add(sig); reps.push(f); } }
    for (let i = 0; i < reps.length; i += 1) for (let j = i + 1; j < reps.length; j += 1) {
      const a = reps[i], b = reps[j];
      if (a.block === b.block) continue;
      const verdict = comparePair(a, b);
      if (verdict === 'dated-apart') continue;
      pairs += 1;
      const ai = a.block === 'ai-context' || b.block === 'ai-context';
      if (ai) st.aiPairs += 1;
      if (verdict === 'unresolved') { st.unresolvedPairs = (st.unresolvedPairs || 0) + 1; continue; }
      if (verdict !== 'violation') continue;
      dis += 1;
      const [subject, measure, win] = key.split('|');
      const cls = ai ? `AI: context vs screen — ${measure}${win !== '-' ? ` ${win}` : ''}` : `A: two values for one fact — ${measure}${win !== '-' ? ` ${win}` : ''}`;
      bump(cls);
      st.classes.set(cls, (st.classes.get(cls) || 0) + 1);
      const side = (f) => `#${f.block} [${f.block === 'ai-context' ? 'window._aioScreenBasisContext / __aioMarketNowContext' : owner(f.block, routeModule[state.route]) || '?'}] = ${f.value}${f.unit && f.unit !== 'lvl' ? f.unit : ''}${f.date ? ` @${f.date}` : ''} «${clip(f.text, 90)}»`;
      const ex = { clock: clock.id, state: state.key, fact: `${subject}|${measure}|${win}`, A: side(a), B: side(b) };
      if (ai) { st.aiDisagreements += 1; if (examples.AI.length < 40) examples.AI.push(ex); } else { st.disagreements += 1; if (examples.A.length < 80) examples.A.push(ex); }
    }
  }
  st.pairs += pairs;
  // Cross-page: a sure level of one instrument printed by two routes at one clock with one date.
  for (const f of facts) {
    if (f.block === 'ai-context' || f.measure !== 'level' || f.dateKind !== 'explicit') continue;
    const key = `${clock.id}|${f.subject}|${f.unit}|${f.date}`;
    if (!crossPage.has(key)) crossPage.set(key, []);
    crossPage.get(key).push({ value: f.value, digits: f.digits, where: `${state.key} #${f.block}`, snippet: f.text, route: state.route });
  }
  return { blocks: Object.keys(result.blocks).length, facts: facts.length, pairs, disagreements: dis, unresolved };
}

const timing = {};
if (PASSES.has('A')) {
  const t0 = Date.now();
  for (const clock of clocks) {
    const ct = Date.now();
    // Each worker boots one page at this clock and walks its share of the states by address, as a reader would.
    const shares = Array.from({ length: Math.min(CONCURRENCY, states.length) }, (_, i) => states.filter((_, j) => j % Math.min(CONCURRENCY, states.length) === i));
    const results = [];
    await pool(shares, async (share) => {
      let handle;
      try {
        handle = await openPage({ clockMs: clock.ms });
        await boot(handle);
        let seeded = null;
        for (const state of share) {
          if (state.route === 'portfolio' && !seeded) { seeded = await seedPortfolio(handle); state.seeded = seeded; }
          let result = null;
          try { result = await driveState(handle, state); } catch (error) { addStructural('route threw', `${clock.id} ${state.key}`, error.message); }
          if (result) results.push({ state, result, summary: analyzeState(state, result, clock) });
        }
      } catch (error) { addStructural('worker boot failed', clock.id, error.message); }
      finally { if (handle) await handle.context.close().catch(() => {}); }
    }, CONCURRENCY);
    passAByClock[clock.id] = { states: results.length, ms: Date.now() - ct, results: results.map((r) => ({ key: r.state.key, ...r.summary })) };
    console.log(`[A] ${clock.id}: ${results.length}/${states.length} states in ${((Date.now() - ct) / 1000).toFixed(0)}s`);
  }
  // Cross-page: one instrument's current value printed differently on two routes at one clock.
  for (const [key, list] of crossPage) {
    const reps = [];
    for (const item of list) if (!reps.some((r) => comparePair({ ...r, date: null, dateKind: 'none' }, { ...item, date: null, dateKind: 'none' }) === 'agree')) reps.push(item);
    if (reps.length < 2 || new Set(reps.map((r) => r.route)).size < 2) continue;
    const [clockId, subject, , date] = key.split('|');
    bump('A: cross-page — one instrument, one date, two levels');
    if (examples.A.length < 120) examples.A.push({ clock: clockId, state: 'cross-page', fact: `${subject} level @${date}`, A: reps.slice(0, 4).map((r) => `${r.where} = ${r.value} «${clip(r.snippet, 60)}»`).join(' ; '), B: '' });
  }
  timing.A = Date.now() - t0;
}

// ---------------------------------------------------------------- pass B: late-arriving artifacts at the data clock
const lateRows = [];
const lateAll = [];
if (PASSES.has('B') && !LIVE) {
  const t0 = Date.now();
  const clock = clocks.find((c) => c.id === 'data-clock') || clocks[0];
  // One state per route: the route itself, or its first subject.
  const lateStates = [];
  for (const r of registry) { const s = states.find((x) => x.route === r.id); if (s) lateStates.push(s); }
  const freshLoad = async (state, delay = null, target = null) => {
    const handle = await openPage({ clockMs: clock.ms, delay });
    try {
      await boot(handle, state.hash);
      const ok = await handle.page.waitForFunction((ids) => ids.includes(document.querySelector('.page.active')?.id), state.pageIds, { timeout: 20000 }).then(() => true).catch(() => false);
      if (!ok) return { ok: false };
      let before = null;
      if (target) {
        const t = Date.now();
        while (!handle.net.requested.has(target) && Date.now() - t < 15000) await sleep(100);
        if (!handle.net.requested.has(target)) return { ok: true, notRequested: true };
        const releaseAt = handle.net.requested.get(target) + LATE_DELAY_MS;
        await sleep(Math.max(0, releaseAt - 700 - Date.now()));
        await openFolds(handle.page, state.extraRoots);
        before = await collectPage(handle.page, { surfaceIds: surfaceIdsOf[state.route], extraRoots: state.extraRoots });
        const t2 = Date.now();
        while (!handle.net.finished.has(target) && Date.now() - t2 < 15000) await sleep(100);
      }
      const s = await settle(handle.page, { inflight: () => handle.net.inflight, maxMs: 20000 });
      // Folds twice: a fold that renders its body on open can reveal nested folds; every run (baseline included) ends the same way.
      await openFolds(handle.page, state.extraRoots);
      await settle(handle.page, { inflight: () => handle.net.inflight, maxMs: 6000 });
      await openFolds(handle.page, state.extraRoots);
      await settle(handle.page, { inflight: () => handle.net.inflight, maxMs: 4000 });
      const final = await collectPage(handle.page, { surfaceIds: surfaceIdsOf[state.route], extraRoots: state.extraRoots });
      return { ok: true, before, final, settled: s.settled, data: [...handle.net.data], errors: [...handle.net.pageErrors] };
    } finally { await handle.context.close().catch(() => {}); }
  };
  const diffBlocks = (base, final, volatile) => {
    const out = [];
    for (const id of new Set([...Object.keys(base.blocks), ...Object.keys(final.blocks)])) {
      if (volatile.has(id)) continue;
      const a = base.blocks[id], b = final.blocks[id];
      if (!b) { out.push({ id, kind: 'block missing after arrival', base: a?.text, final: '' }); continue; }
      if (b.placeholder && !a?.placeholder) { out.push({ id, kind: 'rests on placeholder after arrival', base: a?.text, final: b.text }); continue; }
      if (!a) { out.push({ id, kind: 'block not in baseline', base: '', final: b.text }); continue; }
      if (norm(a.text) !== norm(b.text)) out.push({ id, kind: 'final text differs from all-loaded', base: a.text, final: b.text });
    }
    return out;
  };
  const firstDiff = (a, b) => { a = norm(a); b = norm(b); let i = 0; while (i < a.length && a[i] === b[i]) i += 1; return [clip(a.slice(Math.max(0, i - 30), i + 90), 120), clip(b.slice(Math.max(0, i - 30), i + 90), 120)]; };
  await pool(lateStates, async (state) => {
    const row = { route: state.route, state: state.key, artifacts: 0, delayed: 0, notRequested: 0, violations: 0, randomViolations: 0, volatile: 0, examples: [] };
    lateRows.push(row);
    const b0 = await freshLoad(state);
    const b1 = await freshLoad(state);
    if (!b0.ok || !b1.ok) { addStructural('route never active (fresh load)', state.key, ''); return; }
    const volatile = new Set(Object.keys({ ...b0.final.blocks, ...b1.final.blocks }).filter((id) => norm(b0.final.blocks[id]?.text) !== norm(b1.final.blocks[id]?.text)));
    row.volatile = volatile.size;
    const artifacts = LATE_ARTIFACTS ? b0.data.filter((p) => LATE_ARTIFACTS.some((name) => p.endsWith(`/${name}`) || p === name)) : b0.data;
    row.artifacts = artifacts.length;
    const record = (artifact, diffs, before, label) => {
      for (const d of diffs) {
        const paintedBefore = before && before.blocks[d.id] && !before.blocks[d.id].placeholder;
        const cls = `B: ${d.kind}${paintedBefore ? ' (painted before arrival)' : ''}`;
        bump(cls);
        statOf(state.route).late += 1;
        lateAll.push({ state: state.key, route: state.route, artifact: label || artifact, block: d.id, owner: owner(d.id, routeModule[state.route]), kind: cls.slice(3) });
        const [x, y] = firstDiff(d.base, d.final);
        if (row.examples.length < 6) row.examples.push({ artifact: label || artifact, block: d.id, owner: owner(d.id, routeModule[state.route]), kind: d.kind, allLoaded: x, final: y });
        if (examples.B.length < 60) examples.B.push({ state: state.key, artifact: label || artifact, block: d.id, owner: owner(d.id, routeModule[state.route]), kind: cls.slice(3), allLoaded: x, final: y });
      }
    };
    for (const artifact of artifacts) {
      const run = await freshLoad(state, (p) => (p === artifact ? LATE_DELAY_MS : 0), artifact);
      statOf(state.route).lateChecks += 1;
      if (!run.ok) continue;
      if (run.notRequested) { row.notRequested += 1; continue; }
      row.delayed += 1;
      const diffs = diffBlocks(b0.final, run.final, volatile);
      row.violations += diffs.length;
      record(artifact, diffs, run.before);
      if (!run.settled) addStructural('block never settles (late arrival)', `${state.key} ${artifact}`, '');
    }
    for (const seed of Array.from({ length: RANDOM_ORDERS }, (_, i) => i + 1)) {
      const run = await freshLoad(state, (p) => hash(`${seed}|${p}`) % 3000);
      if (!run.ok) continue;
      const diffs = diffBlocks(b0.final, run.final, volatile);
      row.randomViolations += diffs.length;
      record(`random order seed ${seed}`, diffs, null, `random order seed ${seed}`);
    }
    console.log(`[B] ${state.key}: ${row.delayed}/${row.artifacts} artifacts delayed, ${row.violations} + ${row.randomViolations} (random) violations, ${row.volatile} volatile blocks`);
  }, CONCURRENCY);
  timing.B = Date.now() - t0;
}

// ---------------------------------------------------------------- pass C: live quotes over closes
const quoteRows = [];
if (PASSES.has('C')) {
  const t0 = Date.now();
  const usSym = sample.find((s) => s.stratum === 'US mega-cap')?.sym || 'AAPL';
  const krSym = sample.find((s) => s.stratum === 'KOSPI large')?.sym || '005930.KS';
  const mk = (route, sym) => ({ route, subject: sym, stratum: null, hash: SUBJECT_ROUTES[route](sym), extraRoots: [], pageIds: pageIdsOf(route), key: `${route}:${sym}` });
  const quoteStates = [
    ...registry.filter((r) => !SUBJECT_ROUTES[r.id]).map((r) => states.find((s) => s.route === r.id)).filter(Boolean),
    ...['ticker', 'technical'].filter((r) => !ONLY_ROUTES || ONLY_ROUTES.includes(r)).flatMap((r) => [usSym, krSym].map((sym) => mk(r, sym)))
  ];
  const quoteClocks = LIVE ? clocks : clocks.filter((c) => /us-regular|kr-regular/.test(c.id));
  const snapshotBody = (() => { try { return JSON.parse(readFileSync(join(data.dir, 'market-snapshot.json'), 'utf8')); } catch (_) { return null; } })();
  const fxClose = snapshotBody?.quotes?.find((q) => q.instrumentId === 'KRW=X')?.value ?? null;
  const readHero = async (handle, sym) => {
    await goto(handle, { hash: SUBJECT_ROUTES.ticker(sym), pageIds: ['page-ticker'], extraRoots: [] });
    const text = await handle.page.evaluate(() => document.getElementById('ticker-hero-price')?.textContent || '');
    const m = /([\d,]+(?:\.\d+)?)/.exec(text);
    return m ? Number(m[1].replace(/,/g, '')) : null;
  };
  // Every printed price-like figure of one instrument on one page state, with its label class.
  const occurrences = (result, inst) => {
    const out = [];
    for (const u of result.units) for (const f of factsOf(u.text, { index: INDEX, loose: true, pageSubject: /^(ticker|technical):/.test(result.key) ? result.key.split(':')[1] : null })) {
      if (f.subject !== inst.sym || !['가격', '종가', '현재가', '환율', '지수', '시간외', '장전'].includes(f.measure) || f.window) continue;
      // A won amount written next to the instrument's name (#pf-analysis-status: "₩12,345,000 · 원/달러 종가 …") is not
      // the instrument's level: a value more than 25% away from its close is another number on the same line.
      if (inst.close && Math.abs(f.value / inst.close - 1) > 0.25) continue;
      if (/[₩$]\s*$/.test(u.text.slice(Math.max(0, (f.index ?? -1) - 2), f.index ?? 0))) continue;
      out.push({ block: u.block, value: f.value, digits: f.digits, closeLabel: CLOSE_WORD.test(f.snippet) || f.measure === '종가', snippet: f.snippet, text: u.text });
    }
    for (const l of result.live) if (l.sym === inst.sym && l.kind === 'price') {
      const m = /([\d,]+(?:\.\d+)?)/.exec(l.text);
      if (m) out.push({ block: l.block, value: Number(m[1].replace(/,/g, '')), digits: (m[1].split('.')[1] || '').length, closeLabel: CLOSE_WORD.test(l.context) || CLOSE_WORD.test(l.title), snippet: `[data-live-price] ${l.text} «${clip(l.context, 60)}»`, cell: true });
    }
    return out;
  };
  const near = (a, value, digits) => Math.abs(a - value) <= 0.5 * 10 ** -Math.max(0, Math.min(digits, 2)) + Math.abs(value) * 0.0006;
  for (const clock of quoteClocks) {
    const handle0 = await openPage({ clockMs: clock.ms });
    await boot(handle0);
    // The close: what the 종목 hero prints with no quote; when it prints none ('—'), the screener row's close (noted).
    const rowClose = async (sym) => {
      try { const { expandScreenerArtifact } = await import('../src/data/screener-extended.js'); const rows = expandScreenerArtifact(JSON.parse(readFileSync(join(data.dir, 'screener.json'), 'utf8'))).data; const row = rows[sym] || {}; const v = Number(row.valuationPrice ?? row.pePrice ?? row.ema8); return Number.isFinite(v) ? (/\.K[SQ]$/.test(sym) ? Math.round(v / 100) * 100 : Math.round(v * 100) / 100) : null; } catch (_) { return null; }
    };
    const heroUs = await readHero(handle0, usSym);
    const heroKr = await readHero(handle0, krSym);
    // When the hero prints no close, the mock still needs a previous close: the row's close, else its 8-day EMA (KR rows
    // carry no close field). Such a base is not a value any screen printed, so it is never matched as "the close".
    const usClose = heroUs ?? await rowClose(usSym);
    const krClose = heroKr ?? await rowClose(krSym);
    const printedClose = { [usSym]: heroUs != null, [krSym]: heroKr != null };
    for (const [sym, hero] of [[usSym, heroUs], [krSym, heroKr]]) if (hero == null) { bump('C: 종목 hero prints no price without a live quote'); if (examples.C.length < 60) examples.C.push({ clock: clock.id, instrument: sym, state: `ticker:${sym}`, kind: '종목 hero prints no price without a live quote', block: '#ticker-hero-price', owner: owner('ticker-hero-price', routeModule.ticker), text: 'hero price "—" while the screener row has a close' }); }
    await handle0.context.close().catch(() => {});
    const insts = [
      { sym: usSym, label: `${usSym} (US stock)`, close: usClose, live: usClose ? Math.round(usClose * 1.0123 * 100) / 100 : null },
      { sym: 'KRW=X', label: 'USD/KRW', close: fxClose, live: fxClose ? Math.round(fxClose * 1.004 * 100) / 100 : null },
      { sym: krSym, label: `${krSym} (KR stock)`, close: krClose, live: krClose ? Math.round(krClose * 1.02 / 100) * 100 : null }
    ];
    for (const i of insts) { i.pct = i.close && i.live ? (i.live / i.close - 1) * 100 : null; if (i.sym in printedClose) i.printedClose = printedClose[i.sym]; }
    const sec = Math.floor((clock.ms ?? Date.now()) / 1000) - 60;
    const handler = LIVE ? null : (url) => {
      const target = decodeDeep(url);
      const yahooMeta = (sym) => { const i = insts.find((x) => x.sym === sym && x.live); return i ? { symbol: sym, currency: /\.K[SQ]$/.test(sym) ? 'KRW' : 'USD', regularMarketPrice: i.live, previousClose: i.close, chartPreviousClose: i.close, regularMarketTime: sec, marketState: 'REGULAR' } : null; };
      const wrap = (body) => (/allorigins\.win\/get/.test(url) ? { contents: JSON.stringify(body) } : body);
      if (/aio-screener-data-plane[^/]*\/quotes/.test(url) && snapshotBody) {
        const iso = new Date(sec * 1000).toISOString();
        const fx = insts.find((x) => x.sym === 'KRW=X');
        const body = { ...snapshotBody, generatedAt: iso, attemptedAt: iso, lastSuccessfulAt: iso, quotes: snapshotBody.quotes.map((q) => (q.instrumentId === 'KRW=X' && fx.live ? { ...q, value: fx.live, previousValue: fx.close, changePct: fx.pct, observedAt: iso, fetchedAt: iso, lastSuccessfulAt: iso, session: 'REGULAR', quality: 'CURRENT', delayedByMs: 60000 } : q)) };
        return { body };
      }
      const spark = target.match(/finance\.yahoo\.com\/v7\/finance\/spark\?symbols=([^&]+)/);
      if (spark) return { body: wrap({ spark: { result: spark[1].split(',').map((s) => ({ symbol: s, meta: yahooMeta(s.toUpperCase()) })).filter((r) => r.meta).map((r) => ({ symbol: r.symbol, response: [{ meta: r.meta }] })) } }) };
      const chart = target.match(/finance\.yahoo\.com\/v8\/finance\/chart\/([^?&#/]+)/);
      if (chart) { const meta = yahooMeta(chart[1].toUpperCase()); return meta ? { body: wrap({ chart: { result: [{ meta, timestamp: [sec - 86400, sec], indicators: { quote: [{ close: [meta.previousClose, meta.regularMarketPrice] }] } }], error: null } }) } : { status: 404, body: wrap({ chart: { result: null, error: { code: 'Not Found' } } }) }; }
      const naver = target.match(/polling\.finance\.naver\.com\/api\/realtime\/domestic\/stock\/([\d,]+)/);
      if (naver) { const kr = insts.find((x) => /\.K[SQ]$/.test(x.sym)); const code = kr.sym.slice(0, 6); return naver[1].split(',').includes(code) && kr.live ? { body: wrap({ datas: [{ cd: code, nv: kr.live, cr: +kr.pct.toFixed(2), cv: kr.live - kr.close }] }) } : { body: wrap({ datas: [] }) }; }
      return null;
    };
    const runAll = async (mocked) => {
      const out = [];
      const shares = Array.from({ length: Math.min(CONCURRENCY, quoteStates.length) }, (_, i) => quoteStates.filter((_, j) => j % Math.min(CONCURRENCY, quoteStates.length) === i));
      await pool(shares, async (share) => {
        const handle = await openPage({ clockMs: clock.ms, handler: mocked ? handler : null });
        try {
          await boot(handle);
          await handle.page.waitForTimeout(mocked ? 4000 : 500); // the first quote poll
          for (const state of share) {
            if (state.route === 'portfolio') await seedPortfolio(handle);
            const r = await driveState(handle, state, { switches: true }).catch((e) => { addStructural('route threw (quotes)', `${clock.id} ${state.key}`, e.message); return null; });
            if (r) out.push({ key: state.key, route: state.route, ...r });
          }
        } finally { await handle.context.close().catch(() => {}); }
      }, CONCURRENCY);
      return out;
    };
    const plain = LIVE ? [] : await runAll(false);
    const mocked = await runAll(!LIVE);
    for (const inst of insts) {
      const row = { clock: clock.id, instrument: inst.label, close: inst.close, live: inst.live, pagesShowing: 0, places: 0, liveShown: 0, closeShown: 0, other: 0, violations: 0, classes: {} };
      quoteRows.push(row);
      if (!LIVE && (!inst.close || !inst.live)) { row.note = 'no close read; instrument skipped'; continue; }
      const otherValues = new Map();
      const hit = (cls, result, detail) => {
        row.violations += 1; row.classes[cls] = (row.classes[cls] || 0) + 1; bump(`C: ${cls}`); statOf(result.route).quote += 1;
        if (examples.C.length < 60) examples.C.push({ clock: clock.id, instrument: inst.label, state: result.key, kind: cls, ...detail });
      };
      for (const result of mocked) {
        const occ = occurrences(result, inst);
        statOf(result.route).quoteChecks += occ.length;
        if (!occ.length) continue;
        row.pagesShowing += 1; row.places += occ.length;
        const plainResult = plain.find((p) => p.key === result.key);
        const plainOcc = plainResult ? occurrences(plainResult, inst) : [];
        let liveHere = false, closeUnlabelled = null;
        for (const o of occ) {
          const isLive = LIVE ? false : near(o.value, inst.live, o.digits);
          const isClose = LIVE || inst.printedClose === false ? false : near(o.value, inst.close, o.digits);
          if (isLive && !isClose) {
            row.liveShown += 1; liveHere = true;
            if (o.closeLabel) hit('종가 label on a live value', result, { block: `#${o.block}`, owner: owner(o.block, routeModule[result.route]), text: clip(o.snippet, 140) });
            // The change printed beside the live value must be the live change.
            for (const f of factsOf(o.text, { index: INDEX, pageSubject: inst.sym })) {
              if (f.subject !== inst.sym || f.measure !== '등락률' || f.unit !== '%') continue;
              if (!near(f.value, inst.pct, f.digits)) hit('change beside the live value is not the live change', result, { block: `#${o.block}`, owner: owner(o.block, routeModule[result.route]), text: clip(f.snippet, 140), expectedPct: +inst.pct.toFixed(2) });
            }
          } else if (isClose && !isLive) {
            row.closeShown += 1;
            if (!o.closeLabel) closeUnlabelled ||= o;
          } else if (!LIVE) {
            row.other += 1;
            const plainSame = plainOcc.some((p) => p.block === o.block && near(p.value, o.value, Math.min(p.digits, o.digits)));
            if (o.closeLabel && !plainSame) hit('close-labelled figure moved with the live quote', result, { block: `#${o.block}`, owner: owner(o.block, routeModule[result.route]), text: clip(o.snippet, 140) });
            else if (!plainSame) otherValues.set(o.value, [...(otherValues.get(o.value) || []), `${result.key} #${o.block}`]);
          }
          if (LIVE && !o.closeLabel) otherValues.set(o.value, [...(otherValues.get(o.value) || []), `${result.key} #${o.block}`]);
        }
        if (liveHere && closeUnlabelled) hit('one page shows the live value and the close without a 종가 label', result, { block: `#${closeUnlabelled.block}`, owner: owner(closeUnlabelled.block, routeModule[result.route]), text: clip(closeUnlabelled.snippet, 140) });
        if (!LIVE && !liveHere && closeUnlabelled) hit('close shown as current (quote not overlaid)', result, { block: `#${closeUnlabelled.block}`, owner: owner(closeUnlabelled.block, routeModule[result.route]), text: clip(closeUnlabelled.snippet, 140) });
      }
      // Live mode: one instrument printed as current with more than one value across pages.
      if (LIVE && otherValues.size > 1) { const fake = { route: 'cross-page', key: 'cross-page' }; hit('current value differs across places', fake, { text: [...otherValues].slice(0, 4).map(([v, w]) => `${v} @ ${w.slice(0, 2).join(', ')}`).join(' ; ') }); }
      if (!LIVE && otherValues.size) row.thirdValues = [...otherValues].slice(0, 3).map(([v, w]) => `${v} @ ${w.slice(0, 2).join(', ')}`);
    }
    console.log(`[C] ${clock.id}: ${mocked.length} states mocked, ${plain.length} plain`);
  }
  timing.C = Date.now() - t0;
}

// ---------------------------------------------------------------- coverage against the node sweep's blocks
const coverage = (() => {
  const browserIds = new Set(blocksSeenAll.keys());
  const idsWritten = (file) => {
    let source = '';
    try { source = readFileSync(join(root, file), 'utf8'); } catch (_) { return []; }
    return [...new Set([...source.matchAll(/(?:\.id\s*=\s*|id=\\?["'`]|getElementById\(\s*)['"`]?([a-z][\w-]{2,})['"`]/g)].map((m) => m[1]))];
  };
  let entries;
  let sourceNote;
  if (existsSync(UNCOVERED)) {
    const raw = JSON.parse(readFileSync(UNCOVERED, 'utf8'));
    entries = (Array.isArray(raw) ? raw : raw.blocks || []).map((e) => ({ route: e.route, block: e.block || null, file: e.file || null, owner: e.owner || null, reason: e.reason || '' }));
    sourceNote = `scripts/reflection-sweep-uncovered.json (${entries.length} blocks the node sweep could not read${raw.dataDay ? `, data day ${raw.dataDay}` : ''})`;
  } else {
    const rb = routeBlocks();
    entries = Object.entries(rb).flatMap(([route, { blocks }]) => blocks.map((b) => ({ route, block: null, file: b.file })));
    sourceNote = `scripts/reflection-sweep-uncovered.json absent; every src/ui block of scripts/lib/reflection-routes.mjs routeBlocks() (${entries.length})`;
  }
  const rows = entries.filter((e) => !ONLY_ROUTES || ONLY_ROUTES.includes(e.route)).map((e) => {
    const ids = e.block ? [e.block] : idsWritten(e.file);
    const seen = ids.map((id) => idsSeen.get(id)).filter(Boolean);
    const status = !ids.length ? 'no literal id (not attributable)' : seen.some((v) => v.text) ? 'covered here' : seen.length ? 'present here, empty or hidden in the browser too' : 'covered by neither';
    return { ...e, ids: ids.length, status };
  });
  return { sourceNote, rows };
})();

// ---------------------------------------------------------------- output
const pad = (v, n) => String(v ?? '').padEnd(n);
const lpad = (v, n) => String(v ?? '').padStart(n);
const seconds = ((Date.now() - started) / 1000).toFixed(0);
console.log(`\nReflection browser sweep (${LIVE ? 'live, read-only' : 'local'}): data ${data.note}; ${registry.length} routes, ${states.length} states per clock, ${clocks.length} clock point(s); symbols ${sample.map((s) => `${s.sym}[${s.stratum}]`).join(' ')}; themes ${themes.join(' ')}.`);
console.log(`Strata sizes: ${Object.entries(strataSizes).map(([k, v]) => `${k} ${v}`).join(', ')}.`);
console.log('\nClock points:'); for (const c of clocks) console.log(`  ${c.ms ? new Date(c.ms).toISOString().slice(0, 16) + 'Z' : 'real'}  ${c.id}  ${c.label}`);
console.log('\nPer route (all clocks):');
console.log(`  ${pad('route', 13)} ${lpad('states', 6)} ${lpad('blocks', 6)} ${lpad('surf', 4)} ${lpad('switch', 6)} ${lpad('facts', 7)} ${lpad('pairs', 7)} ${lpad('unres', 6)} ${lpad('disagr', 6)} ${lpad('AIdis', 5)} ${lpad('placeh', 6)} ${lpad('late', 5)} ${lpad('quote', 5)}  top classes`);
for (const r of registry) {
  const s = routeStats[r.id];
  if (!s) { console.log(`  ${pad(r.id, 13)} (not driven)`); continue; }
  const lr = lateRows.find((x) => x.route === r.id);
  console.log(`  ${pad(r.id, 13)} ${lpad(s.states, 6)} ${lpad(s.blocks.size, 6)} ${lpad(`${s.surfacesSeen.size}/${(surfaceIdsOf[r.id] || []).length}`, 4)} ${lpad(s.switches, 6)} ${lpad(s.facts, 7)} ${lpad(s.pairs, 7)} ${lpad(s.unresolvedPairs || 0, 6)} ${lpad(s.disagreements, 6)} ${lpad(s.aiDisagreements, 5)} ${lpad(s.placeholders, 6)} ${lpad(lr ? lr.violations + lr.randomViolations : '-', 5)} ${lpad(s.quote, 5)}  ${[...s.classes].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([k, n]) => `${k.replace(/^A: two values for one fact — /, '')} ${n}`).join('; ')}`);
}
if (lateRows.length) {
  console.log('\nLate arrival (data clock; each data request delayed 3 s in turn, then 3 random orders):');
  console.log(`  ${pad('state', 26)} ${lpad('artifacts', 9)} ${lpad('delayed', 7)} ${lpad('lazy', 4)} ${lpad('violat', 6)} ${lpad('random', 6)} ${lpad('volatile', 8)}`);
  for (const r of lateRows) console.log(`  ${pad(r.state, 26)} ${lpad(r.artifacts, 9)} ${lpad(r.delayed, 7)} ${lpad(r.notRequested, 4)} ${lpad(r.violations, 6)} ${lpad(r.randomViolations, 6)} ${lpad(r.volatile, 8)}`);
}
if (lateAll.length) {
  console.log('\nLate arrival by block (count, owner #block — kind, states, artifacts that cause it):');
  const agg = new Map();
  for (const v of lateAll) {
    const k = `${v.owner || '?'} #${v.block} — ${v.kind}`;
    const held = agg.get(k) || { n: 0, artifacts: new Set(), states: new Set() };
    held.n += 1; held.artifacts.add(v.artifact.replace(/^\/public-data\//, '')); held.states.add(v.state);
    agg.set(k, held);
  }
  for (const [k, v] of [...agg].sort((a, b) => b[1].n - a[1].n).slice(0, VERBOSE ? 120 : 30)) console.log(`  ${lpad(v.n, 4)}  ${k}  [${[...v.states].join(', ')}]  via ${[...v.artifacts].slice(0, 8).join(', ')}${v.artifacts.size > 8 ? ` +${v.artifacts.size - 8}` : ''}`);
}
if (quoteRows.length) {
  console.log('\nLive quote overlay (mocked quote vs close):');
  console.log(`  ${pad('clock', 24)} ${pad('instrument', 26)} ${lpad('close', 10)} ${lpad('live', 10)} ${lpad('pages', 5)} ${lpad('places', 6)} ${lpad('live', 5)} ${lpad('close', 5)} ${lpad('other', 5)} ${lpad('viol', 4)}  classes`);
  for (const r of quoteRows) console.log(`  ${pad(r.clock, 24)} ${pad(r.instrument, 26)} ${lpad(r.close, 10)} ${lpad(r.live, 10)} ${lpad(r.pagesShowing, 5)} ${lpad(r.places, 6)} ${lpad(r.liveShown, 5)} ${lpad(r.closeShown, 5)} ${lpad(r.other, 5)} ${lpad(r.violations, 4)}  ${Object.entries(r.classes).map(([k, n]) => `${k} ${n}`).join('; ')}${r.note ? ` (${r.note})` : ''}${r.thirdValues ? ` third values: ${r.thirdValues.join(' | ')}` : ''}`);
}
const classes = [...classCounts].sort((a, b) => b[1] - a[1]);
console.log('\nViolation classes (count):');
for (const [cls, n] of classes.slice(0, VERBOSE ? 200 : 40)) console.log(`  ${lpad(n, 6)}  ${cls}`);
const showExamples = (name, list, n) => { if (!list.length) return; console.log(`\nExamples ${name}:`); for (const e of list.slice(0, n)) console.log(`  ${JSON.stringify(e).slice(0, 520)}`); };
showExamples('A (pairs inside one page / across pages)', examples.A, VERBOSE ? 80 : 14);
showExamples('AI (context vs screen)', examples.AI, VERBOSE ? 40 : 6);
showExamples('P (placeholder at rest)', examples.P, VERBOSE ? 30 : 8);
showExamples('B (late arrival)', examples.B, VERBOSE ? 60 : 12);
showExamples('C (live quote)', examples.C, VERBOSE ? 60 : 12);
console.log(`\nShared extractor (scripts/lib/reflection-facts.mjs) shapes held out: counts read as levels ${extractorGaps.count}, multi-session moves 'M/D까지 +x%' read as 1d ${extractorGaps.through}.`);
console.log(`\nCoverage of the node sweep's blocks (${coverage.sourceNote}):`);
const covCount = (s) => coverage.rows.filter((r) => r.status === s).length;
console.log(`  covered here ${covCount('covered here')}, covered by neither ${covCount('covered by neither')}, not attributable by id ${covCount('no literal id (not attributable)')}`);
console.log(`  present but empty/hidden ${covCount('present here, empty or hidden in the browser too')}`);
for (const r of coverage.rows.filter((x) => x.status !== 'covered here' && x.status !== 'no literal id (not attributable)').slice(0, VERBOSE ? 300 : 40)) console.log(`    ${r.status === 'covered by neither' ? 'NEITHER' : 'empty  '}: ${r.route} #${r.block || r.file} ${r.owner ? `[${r.owner}]` : ''} ${r.reason ? `(node: ${clip(r.reason, 70)})` : ''}`);
console.log(`\nStructural (${structural.length}):`);
const structCounts = new Map();
for (const s of structural) structCounts.set(s.kind, (structCounts.get(s.kind) || 0) + 1);
for (const [k, n] of structCounts) console.log(`  ${lpad(n, 5)}  ${k}`);
for (const s of structural.slice(0, VERBOSE ? 100 : 15)) console.log(`    ${s.kind} @ ${s.where}: ${s.detail}`);
console.log(`\nRuntime ${seconds}s (A ${((timing.A || 0) / 1000).toFixed(0)}s, B ${((timing.B || 0) / 1000).toFixed(0)}s, C ${((timing.C || 0) / 1000).toFixed(0)}s; concurrency ${CONCURRENCY}).`);

if (JSON_OUT) writeFileSync(JSON_OUT, JSON.stringify({ mode: LIVE ? 'live' : 'local', data: data.note, clocks, sample, themes, routes: Object.fromEntries(Object.entries(routeStats).map(([k, s]) => [k, { ...s, blocks: [...s.blocks], surfacesSeen: [...s.surfacesSeen], classes: Object.fromEntries(s.classes) }])), passA: passAByClock, late: lateRows, lateAll, quotes: quoteRows, classes: Object.fromEntries(classes), examples, coverage, structural, runtimeSeconds: Number(seconds) }, null, 1));

// ---------------------------------------------------------------- verdict
const counts = Object.fromEntries(classes);
if (UPDATE) {
  writeFileSync(BASELINE, `${JSON.stringify({ note: 'Ratchet of scripts/ci-reflection-browser-sweep.mjs: per violation class, the most allowed. A count may only fall; rewrite with --update-baseline after a fix lowers it. Structural failures are never ratcheted.', data: data.note, symbols: SYMBOLS, max: counts }, null, 1)}\n`);
  console.log(`\nBaseline written: ${Object.keys(counts).length} classes.`);
}
const baseline = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf8')).max || {} : null;
const rises = baseline ? Object.entries(counts).filter(([id, n]) => n > (baseline[id] ?? 0)).map(([id, n]) => `${id}: ${n} > ${baseline[id] ?? 0}`) : [];
if (!baseline && !UPDATE) console.log('\nNo ratchet file yet (scripts/reflection-browser-baseline.json): run with --update-baseline once.');
if (rises.length) console.log(`\nRATCHET ROSE: ${rises.slice(0, 20).join('; ')}`);
if (structural.length) console.log(`\nSTRUCTURAL: ${[...structCounts].map(([k, n]) => `${k} ${n}`).join('; ')}`);
if (!REPORT && (structural.length || rises.length || (!baseline && !UPDATE))) process.exitCode = 1;
await closeAll({ browser, server });
