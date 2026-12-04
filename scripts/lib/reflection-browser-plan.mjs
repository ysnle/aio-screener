// The plan of scripts/ci-reflection-browser-sweep.mjs: which data the page reads (the pinned browser fixture,
// materialized once into the OS temp dir), the routes (architecture/route-owners.json, the registry the app's router and
// the verify-aio registry probe use), the stratified symbol sample (chosen from the data, never a hand list), the clock
// points (scripts/lib/reflection-clock.mjs over the market calendar table) and the block → owning file:line index.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { repoRoot } from './repo-fs.mjs';
import { buildClockMatrix, zonedDate, ZONE } from './reflection-clock.mjs';
import { readThemeMap } from './classic-registries.mjs';
import { isIsoDay } from '../../src/domain/shared/session-date.js';
import { gitBlobId } from '../browser-data-fixture.mjs';

const readJson = (file) => { try { return JSON.parse(readFileSync(file, 'utf8')); } catch (_) { return null; } };

/**
 * The data directory the page reads. Default: the pinned fixture (architecture/browser-data-fixture.json) materialized
 * under <tmp>/aio-reflection-browser/<sha>; reused when its marker names the same commit. Falls back to the working
 * tree's public-data/ (named in the result) when the pinned commit is not in this clone; that working tree counts as the
 * pinned fixture (its clock included) when every pinned file in it has the pinned blob id.
 */
export function fixtureDataRoot({ log = console.log } = {}) {
  const manifest = readJson(join(repoRoot, 'architecture/browser-data-fixture.json'));
  if (!manifest?.sha) return { dir: join(repoRoot, 'public-data'), overlay: null, sha: null, clockAt: null, note: 'no pinned fixture; working-tree public-data' };
  const dir = join(tmpdir(), 'aio-reflection-browser', manifest.sha.slice(0, 16));
  const marker = join(dir, '.browser-data-fixture');
  if (!existsSync(marker) || readFileSync(marker, 'utf8').trim() !== manifest.sha) {
    mkdirSync(dir, { recursive: true });
    const run = spawnSync(process.execPath, ['scripts/browser-data-fixture.mjs', 'materialize', '--out', dir], { cwd: repoRoot, encoding: 'utf8' });
    if (run.status !== 0) {
      // A CI checkout has no pinned commit but had the snapshot installed over public-data/ (browser-data-fixture.mjs
      // install, which checks every blob id); the working tree then is the pinned data and the run keeps its clock.
      const work = join(repoRoot, 'public-data');
      if (Object.entries(manifest.files || {}).every(([path, entry]) => { try { return gitBlobId(readFileSync(join(repoRoot, path))) === entry.blob; } catch (_) { return false; } })) {
        return { dir: work, overlay: null, sha: manifest.sha, clockAt: manifest.committedAt, note: `pinned fixture ${manifest.sha.slice(0, 12)} (${manifest.committedAt}) installed over public-data` };
      }
      log(`[fixture] could not materialize ${manifest.sha.slice(0, 12)} (${String(run.stderr || run.stdout).trim().split('\n')[0]}); using working-tree public-data`);
      return { dir: join(repoRoot, 'public-data'), overlay: null, sha: null, clockAt: null, note: 'pinned commit not in clone; working-tree public-data' };
    }
  }
  return { dir, overlay: dir, sha: manifest.sha, clockAt: manifest.committedAt, note: `pinned fixture ${manifest.sha.slice(0, 12)} (${manifest.committedAt})` };
}

/** Route ids and their declared surfaces, from architecture/route-owners.json. */
export function routeRegistry() {
  const owners = readJson(join(repoRoot, 'architecture/route-owners.json'))?.routes || {};
  return Object.entries(owners).map(([id, owner]) => {
    const surfaces = [...(owner.nativePrimarySurface || []), ...(owner.nativeSecondarySurface || [])];
    return { id, module: (String(owner.nativeModule || '').match(/src\/[\w/.-]+\.js/) || [null])[0],
      surfaceIds: surfaces.map((sel) => (sel.match(/#([\w-]+)\s*$/) || [])[1]).filter(Boolean), surfaces };
  });
}

// Routes whose content is one subject's (a company, a chart symbol, a theme, the reader's own book). Their deep links come
// from src/app/router.js (parseRouteDeepLink: #ticker?sym=, #fundamental?sym=, #charts?sym=, #themes?theme=); `technical`
// and `theme-detail` are that router's aliases of 기술적 분석's analysis slot and the 테마 detail.
export const SUBJECT_ROUTES = Object.freeze({
  ticker: (sym) => `#ticker?sym=${encodeURIComponent(sym)}`,
  fundamental: (sym) => `#fundamental?sym=${encodeURIComponent(sym)}`,
  technical: (sym) => `#charts?sym=${encodeURIComponent(sym)}`,
  'theme-detail': (theme) => `#themes?theme=${encodeURIComponent(theme)}`
});

const hash = (text) => { let h = 2166136261; for (const ch of String(text)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
const pick = (list, salt) => [...list].sort((a, b) => hash(`${salt}${a}`) - hash(`${salt}${b}`))[0] || null;

/**
 * The stratified sample: one symbol per stratum in a fixed order, then more per stratum round-robin up to `n`.
 * Strata are read from the data dir: universe (screener-universe.json), weights (sp500-weights.json,
 * kr-index-weights.json), consensus rows, latest event briefs, company profiles, us-listings.json (off-universe).
 */
export async function symbolSample(dataDir, n = 12) {
  const universe = (readJson(join(dataDir, 'screener-universe.json'))?.universe || []).map((r) => ({ sym: String(r.sym || '').toUpperCase(), name: r.name || '', sector: r.sector || '', index: r.index || '' }));
  const uniSet = new Set(universe.map((r) => r.sym));
  const us = universe.filter((r) => !/\.(K[SQ]|T|TW|HK|L)$/.test(r.sym));
  const isEtf = (r) => /ETF/i.test(r.sector) || /ETF/i.test(r.index);
  const usStocks = us.filter((r) => !isEtf(r));
  const consensus = readJson(join(dataDir, 'consensus-estimates.json'))?.rows || {};
  const briefs = (readJson(join(dataDir, 'event-briefs.json'))?.briefs || []).filter((b) => b?.symbol && uniSet.has(String(b.symbol).toUpperCase()));
  const profiles = new Set((existsSync(join(dataDir, 'company-profiles')) ? readdirSync(join(dataDir, 'company-profiles')) : []).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5).toUpperCase()));
  const spw = (readJson(join(dataDir, 'sp500-weights.json'))?.rows || []).filter((r) => uniSet.has(String(r.sym).toUpperCase())).sort((a, b) => b.weight - a.weight);
  const krw = readJson(join(dataDir, 'kr-index-weights.json'))?.markets || {};
  const krSym = (code, suffix) => [...uniSet].find((s) => s === `${code}.${suffix}`) || null;
  const kospi = (krw.KOSPI?.rows || []).map((r) => krSym(r.code, 'KS')).filter(Boolean);
  const kosdaq = (krw.KOSDAQ?.rows || []).map((r) => krSym(r.code, 'KQ')).filter(Boolean);
  const allKs = universe.filter((r) => /\.KS$/.test(r.sym)).map((r) => r.sym);
  const allKq = universe.filter((r) => /\.KQ$/.test(r.sym)).map((r) => r.sym);
  const listings = readJson(join(dataDir, 'us-listings.json'));
  const cols = listings?.columns || {};
  const offUniverse = (cols.sym || []).map((sym, i) => ({ sym, etf: String(cols.etf || '')[i], exch: String(cols.exch || '')[i], cik: cols.cik?.[i] }))
    .filter((r) => (r.etf === 'N' || r.etf === '0') && (r.exch === 'Q' || r.exch === 'N') && r.cik && /^[A-Z]{3,4}$/.test(r.sym) && !uniSet.has(r.sym)).map((r) => r.sym);
  const strata = [
    ['US mega-cap', spw.map((r) => String(r.sym).toUpperCase())],
    ['US recent reporter', [...briefs].sort((a, b) => String(b.eventDate).localeCompare(String(a.eventDate))).map((b) => String(b.symbol).toUpperCase()).filter((s) => !/\./.test(s))],
    ['US no consensus', usStocks.filter((r) => !consensus[r.sym] || consensus[r.sym].unavailable).map((r) => r.sym)],
    ['US off-universe (on demand)', offUniverse],
    ['ETF', us.filter(isEtf).map((r) => r.sym)],
    ['ADR / foreign listing', universe.filter((r) => /\.(T|TW|HK|L)$/.test(r.sym) || /ADR/i.test(r.index)).map((r) => r.sym)],
    ['KOSPI large', kospi.length ? kospi : allKs],
    ['KOSPI small', (kospi.length ? allKs.filter((s) => !kospi.slice(0, 30).includes(s)) : allKs).slice(-40)],
    ['KOSDAQ', kosdaq.length ? kosdaq : allKq],
    ['no story', usStocks.filter((r) => !profiles.has(r.sym)).map((r) => r.sym)]
  ];
  const ordered = new Set(['US mega-cap', 'US recent reporter', 'KOSPI large']); // first by rank, not by hash
  const chosen = [];
  const used = new Set();
  for (let round = 0; chosen.length < n && round < 50; round += 1) {
    let added = false;
    for (const [name, list] of strata) {
      if (chosen.length >= n) break;
      const pool = list.filter((s) => s && !used.has(s));
      const sym = ordered.has(name) ? pool[0] : pick(pool, `${name}#${round}`);
      if (!sym) continue;
      used.add(sym); chosen.push({ sym, stratum: name }); added = true;
    }
    if (!added) break;
  }
  return { sample: chosen, universe, strataSizes: Object.fromEntries(strata.map(([name, list]) => [name, list.length])) };
}

/** Theme ids to open in 테마 detail: THEME_MAP (the table the 테마 screen lists), `n` of them in a deterministic order. */
export function themeSample(n = 3) {
  const ids = readThemeMap().map((theme) => String(theme?.id || '')).filter((id) => /^[\w-]{2,60}$/.test(id));
  return [...new Set(ids)].sort((a, b) => hash(a) - hash(b)).slice(0, n);
}

/**
 * Clock points: the node sweep's matrix (scripts/lib/reflection-clock.mjs) cut to the states the brief names — US
 * pre-market, regular, after-hours, KR session, weekend, a report evening, the first trading day of a month — plus the
 * data's own clock (the pinned commit time) as the baseline every other pass uses.
 */
export async function clockPoints({ dataDir, baselineIso, ids = null }) {
  const calendarModule = await import('../../src/domain/market/session/market-calendar.js');
  let reportClock = { bmo: [8, 0], amc: [16, 5] };
  try { const schedule = await import('../../src/domain/briefing/schedule.js'); if (schedule.EARNINGS_FILTER_CLOCK) reportClock = schedule.EARNINGS_FILTER_CLOCK; } catch (_) { /* table default above is the node sweep's fallback */ }
  const calendar = readJson(join(dataDir, 'earnings-calendar.json'));
  const baseMs = Date.parse(baselineIso || '') || Date.now();
  const baseDay = zonedDate(baseMs, ZONE.US);
  const reportSessions = [...Object.values(calendar?.upcoming || {}).map((v) => String(v).split('|')), ...(calendar?.earnings || []).map((r) => [r.date, r.hour])]
    .filter(([d, h]) => isIsoDay(d) && h === 'amc');
  const matrix = buildClockMatrix({ baseDay, registry: calendarModule.MARKET_CALENDAR_REGISTRY, reportSessions, reportClock, maxReportPoints: 1 });
  const want = [/^us-pre/, /^us-regular/, /^us-after/, /(^|\+)kr-regular/, /^saturday|^sunday/, /^report-/, /^turn-/];
  const chosen = [{ id: 'data-clock', label: `data clock ${new Date(baseMs).toISOString().slice(0, 16)}Z (pinned data time)`, ms: baseMs, group: 'baseline' }];
  for (const re of want) { const p = matrix.find((c) => re.test(c.id) && !chosen.some((x) => x.ms === c.ms)); if (p) chosen.push(p); }
  return ids ? chosen.filter((c) => ids.includes(c.id) || ids.some((id) => c.id.startsWith(id))) : chosen;
}

/** Block id → the first src/ui (else js/, index.html) file:line that names it as an id; the route's module otherwise. */
export function ownerIndex() {
  const files = [];
  const walk = (dir) => { for (const e of readdirSync(join(repoRoot, dir), { withFileTypes: true })) { const rel = `${dir}/${e.name}`; if (e.isDirectory()) walk(rel); else if (/\.(m?js|html)$/.test(e.name)) files.push(rel); } };
  for (const dir of ['src/ui', 'src/app', 'js']) if (existsSync(join(repoRoot, dir))) walk(dir);
  files.push('index.html');
  const sources = files.map((file) => ({ file, lines: readFileSync(join(repoRoot, file), 'utf8').split('\n') }));
  const cache = new Map();
  return (id, fallback) => {
    if (!id) return fallback || null;
    if (cache.has(id)) return cache.get(id) || fallback || null;
    const re = new RegExp(`(?:id=["']|getElementById\\(['"]|['"\`]#|\\.id\\s*=\\s*['"]|['"])${id.replace(/[-]/g, '\\-')}['"\`\\s.:,\\]]`);
    let hit = null;
    for (const { file, lines } of sources) {
      const i = lines.findIndex((line) => re.test(line));
      if (i < 0) continue;
      if (file.startsWith('src/ui')) { hit = `${file}:${i + 1}`; break; }
      hit ||= `${file}:${i + 1}`;
    }
    cache.set(id, hit);
    return hit || fallback || null;
  };
}
