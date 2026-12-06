#!/usr/bin/env node
// Native ESM architecture contract, baseline and vertical slices. v58.86 gate consolidation: the sections below were separate gates until v58.86. They check one subject, so one gate
// runs them in order; every section runs even when an earlier one fails, and the failure names the section.
import { runSections } from './lib/gate-sections.mjs';

await runSections('architecture', [
// ── section architecture (was ci-architecture-contract-check.mjs) ──
['architecture', async () => {
const { default: fs } = await import('node:fs');
const { default: path } = await import('node:path');
const { fileURLToPath, pathToFileURL } = await import('node:url');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const fail = (message) => { throw new Error(`[architecture-contract] ${message}`); };

const golden = JSON.parse(read('architecture/golden-routes.json'));
const release = JSON.parse(read('architecture/release-manifest.json'));
const publicManifest = JSON.parse(read('public-artifact-manifest.json'));
if (!Array.isArray(golden.routes) || golden.routes.length !== 20) fail('golden route count must be 20 (P1321 options retired; v59.64 charts)');
if (golden.firstVerticalSlice !== 'sentiment') fail('first vertical slice must remain sentiment');
if (!publicManifest.publicRootAllowlist.includes('src/**/*.js')) fail('Pages allowlist does not publish native ESM');
const srcFiles = fs.readdirSync(path.join(root, 'src'), { recursive: true }).filter((file) => String(file).endsWith('.js'));
// v59.48: sw.js runtime caching (RUNTIME_SHELL_PATH_RE/isRuntimeShell) and the atomic cache.addAll install are owned by
// scripts/ci-service-worker-cache-policy-check.mjs, which asserts both on the install block itself.
// v60.49: the data revision is not a release field; it lives in public-data/operations-status.json
// (ci-release-revision-check section release-manifests-code-only refuses it here).
for (const field of ['appRevision', 'evidenceRevision']) {
  if (!release[field] || release[field] === 'unknown') fail(`release revision missing: ${field}`);
}
// release.appRevision === version.json is R1, owned by ci-version-check (node scripts/bump-version.mjs <version>).

const forbiddenByLayer = {
  domain: [/\bfetch\s*\(/, /localStorage|sessionStorage|indexedDB/, /document\.|window\./],
  state: [/\bfetch\s*\(/, /localStorage|sessionStorage|indexedDB/, /document\./],
  ui: [/\bfetch\s*\(/, /localStorage|sessionStorage|indexedDB/],
  ai: [/\bfetch\s*\(/, /localStorage|sessionStorage|indexedDB/]
};
// v58.64 (architecture audit M2): AI context once imported its market models from UI components, tying the AI load graph
// to screen code. v60.73: that rule is one row of the layer table (architecture/layer-dependencies.json) read from the
// real import graph — which layer may import which, exact exceptions that only shrink, and no static import cycle.
// The script and Worker sources (scripts/, worker/) the one-owner rules below also sweep.
const scriptFiles = ['scripts', 'worker'].flatMap((dir) => fs.existsSync(path.join(root, dir))
  ? fs.readdirSync(path.join(root, dir), { recursive: true }).map((rel) => `${dir}/${String(rel).split(path.sep).join('/')}`).filter((rel) => /\.m?js$/.test(rel) && !rel.includes('node_modules'))
  : []);
{
  const { srcImportGraph, layerViolations, staticCycles } = await import('./lib/src-import-graph.mjs');
  const rules = JSON.parse(read('architecture/layer-dependencies.json'));
  const graph = srcImportGraph(root);
  const { violations, stale } = layerViolations(graph, rules);
  if (violations.length) fail(`v60.73 src layer rule (architecture/layer-dependencies.json): ${violations.join('; ')}`);
  if (stale.length) fail(`v60.73 layer exception no longer exists — remove it from architecture/layer-dependencies.json: ${stale.join('; ')}`);
  const cycles = staticCycles(graph);
  if (cycles.length) fail(`v60.73 static import cycle in src/: ${cycles.map((cycle) => cycle.join(' <-> ')).join('; ')}`);
  // The rule fails on what it removed: a domain file importing a loader, a ui file importing the composition root, a cycle.
  const probe = (files, sources) => srcImportGraph(root, { files, read: (rel) => sources[rel] || '' });
  const bad = layerViolations(probe(['src/domain/a.js', 'src/data/loader.js', 'src/data/contracts/x.js', 'src/ui/b.js', 'src/app/bootstrap.js'], {
    'src/domain/a.js': "import { x } from '../data/loader.js';\nimport { y } from '../data/contracts/x.js';",
    'src/ui/b.js': "const m = await import('../app/bootstrap.js');"
  }), { layers: rules.layers, exceptions: [{ from: 'src/ui/gone.js', to: 'src/app/bootstrap.js' }] });
  if (bad.violations.join('|') !== 'src/domain/a.js -> src/data/loader.js|src/ui/b.js -> src/app/bootstrap.js' || bad.stale.length !== 1) fail(`v60.73 layer rule negative control: ${JSON.stringify(bad)}`);
  const loop = staticCycles(probe(['src/domain/a.js', 'src/domain/b.js', 'src/domain/c.js'], {
    'src/domain/a.js': "import './b.js';", 'src/domain/b.js': "import './c.js';", 'src/domain/c.js': "import './a.js';\nconst lazy = () => import('./b.js');"
  }));
  if (loop.length !== 1 || loop[0].length !== 3) fail(`v60.73 cycle rule negative control: ${JSON.stringify(loop)}`);
  // v60.73: one median. Sixteen files each sorted and halved a list themselves and disagreed on an empty one (null or
  // NaN); the body now lives only in src/domain/shared/number.js (theme-medians.js adds the finite filter and floor).
  // Scripts and the Worker import it too (scripts/lib/13f-value-unit.mjs, the backtests). Not a copy: the longrun
  // backtest's middle phase (backtest-trading-score-longrun.mjs) picks one row, the lower middle, without averaging.
  const MEDIAN_BODY = /\.length % 2 \? \w+\[\w+\] : \(/;
  const MEDIAN_OWNER = 'src/domain/shared/number.js';
  const medianSelf = 'scripts/ci-architecture-contract-check.mjs'; // its negative control spells the body
  const medianCopies = (files, readFile) => files.filter((file) => file !== MEDIAN_OWNER && file !== medianSelf && MEDIAN_BODY.test(readFile(file)));
  const copies = medianCopies([...graph.files, ...scriptFiles], read);
  if (copies.length) fail(`v60.73 local median body — import median from ${MEDIAN_OWNER}: ${copies.join(', ')}`);
  const plantedMedian = { 'scripts/lib/planted.mjs': 'const mid = (s, m) => s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;', 'scripts/lib/clean.mjs': "import { median } from '../../src/domain/shared/number.js';" };
  if (!scriptFiles.includes('scripts/lib/13f-value-unit.mjs') || medianCopies(Object.keys(plantedMedian), (file) => plantedMedian[file]).join() !== 'scripts/lib/planted.mjs') fail('v60.73 median rule negative control: scripts/ is swept and a planted script copy is caught');
  if (!MEDIAN_BODY.test(read(MEDIAN_OWNER)) || !MEDIAN_BODY.test('return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;')) fail('v60.73 median rule no longer matches the owner or its negative control');
  // v60.73: one M/D label. 23 files carried shortDate's exact body (empty string for a missing date); copies with a
  // different empty text ('—', '날짜 미상', the raw string) are other labels and stay local.
  const MD_BODY = /String\(\w+ \|\| ''\)\.split\('-'\)\.map\(Number\); return m && d \? `\$\{m\}\/\$\{d\}` : ''; \};/;
  const MD_OWNER = 'src/domain/content/date-labels.js';
  const mdCopies = graph.files.filter((file) => file !== MD_OWNER && MD_BODY.test(read(file)));
  if (mdCopies.length) fail(`v60.73 local copy of shortDate — import it from ${MD_OWNER}: ${mdCopies.join(', ')}`);
  if (!MD_BODY.test("const md = (iso) => { const [, m, d] = String(iso || '').split('-').map(Number); return m && d ? `${m}/${d}` : ''; };")) fail('v60.73 shortDate rule negative control');
  // v60.73: one owner per shared calculation. Each rule matches the body a copy would carry (not the name), finds it only
  // in its owner, and fails on a planted copy. `known` lists copies that predate the rule; it may only shrink.
  const pearsonBody = (source) => [...source.matchAll(/(\w+)\s*\/\s*Math\.sqrt\(\s*(\w+)\s*\*\s*(\w+)\s*\)/g)]
    .some(([, xy, xx, yy]) => [xy, xx, yy].every((name) => new RegExp(`\\b${name}\\s*\\+=`).test(source)));
  const OWNED = [
    { what: 'Pearson correlation (three running sums, the cross over the root of the two squares)', owner: 'src/domain/shared/number.js', use: 'pearson',
      test: pearsonBody,
      // factor-overlap: Pearson over ranks (spearmanPairs); depth-readouts: the stock-bond correlation.
      known: ['src/domain/screener/factor-overlap.js'],
      planted: 'let sxy = 0, sxx = 0, syy = 0; for (const [x, y] of pairs) { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; syy += (y - my) ** 2; } return sxy / Math.sqrt(sxx * syy);' },
    { what: 'the R7 quantile (a p·(n − 1) position, floored and interpolated)', owner: 'src/domain/shared/number.js', use: 'quantileSorted',
      test: (source) => /(\w+)\s*=\s*(?:[\w.]+\s*\*\s*\(\s*[\w.]+\.length\s*-\s*1\s*\)|\(\s*[\w.]+\.length\s*-\s*1\s*\)\s*\*\s*[\w.]+)[\s\S]{0,120}?Math\.floor\(\s*\1\s*\)/.test(source),
      planted: 'const pos = (sorted.length - 1) * q; const base = Math.floor(pos); return sorted[base] + (pos - base) * (sorted[base + 1] - sorted[base]);' },
    { what: 'the one-year closing range (max/min over the last 252 closes)', owner: 'src/domain/market/session/year-high.js', use: 'closeYearRange / fromCloseYearHigh',
      test: (source) => /Math\.(?:max|min)\(\.\.\.[\w.]+(?:\([^()]*\))?\.slice\(-\s*(?:252|[\w.]*rangeSessions)\s*\)\)/.test(source)
        || /(\w+)\s*=\s*[^;]*\.slice\(-\s*(?:252|[\w.]*rangeSessions)\s*\)(?:\.map\([^;]*\))?;[\s\S]{0,300}?Math\.(?:max|min)\(\.\.\.\1\b/.test(source),
      known: [],
      planted: 'const high = Math.max(...closes.slice(-RULES.technical.rangeSessions));' },
    { what: 'the n-session point back (a backward scan counting open sessions)', owner: 'src/domain/market/session/close-series.js', use: 'sessionPointBack',
      test: (source) => /for \(let (\w+) = ([\w.]+)\.length - 2; \1 >= 0; \1 -= 1\)[\s\S]{0,160}?countOpenSessionsBetween\(/.test(source),
      planted: 'for (let i = rows.length - 2; i >= 0; i -= 1) { if (countOpenSessionsBetween(rows[i].date, last.date) >= n) return rows[i]; }' },
    { what: 'the n-session close change of a history field', owner: 'src/domain/market/session/market-windows.js', use: 'closeChange',
      test: (source) => /seriesChange\(buildCloseSeries\(/.test(source),
      planted: "const move = seriesChange(buildCloseSeries(history, 'spx', { through }), 20, 'US');" },
    { what: 'the equal-weight gap (RSP and S&P 500 close series paired)', owner: 'src/domain/market/breadth/equal-weight-gap.js', use: 'equalWeightGap',
      test: (source) => /buildCloseSeries\([^)]*['"]rsp['"][\s\S]{0,400}?buildCloseSeries\([^)]*['"]spx['"]|buildCloseSeries\([^)]*['"]spx['"][\s\S]{0,400}?buildCloseSeries\([^)]*['"]rsp['"]/.test(source),
      planted: "const cap = buildCloseSeries(rows, 'spx'); const equal = buildCloseSeries(rows, 'rsp'); return (equal.at(-1).value / equal.at(-21).value - cap.at(-1).value / cap.at(-21).value) * 100;" },
    { what: 'outcome frequency (an above-zero share beside R7 quantiles)', owner: 'src/domain/shared/outcome-frequency.js', use: 'outcomeFrequency',
      test: (source) => /\.filter\(\(?(\w+)\)?\s*=>\s*\1\s*>\s*0\)\.length[\s\S]{0,400}?quantileSorted\(|quantileSorted\([\s\S]{0,400}?\.filter\(\(?(\w+)\)?\s*=>\s*\2\s*>\s*0\)\.length/.test(source),
      planted: 'const up = sorted.filter((v) => v > 0).length; return { up, median: quantileSorted(sorted, 0.5) };' },
    { what: 'the keyed loader (an in-flight promise with a failedAt back-off)', owner: 'src/data/artifact-cache.js', use: 'loadKeyed / keyedSlot',
      test: (source) => /\bfailedAt\s*=\s*Date\.now\(\)/.test(source) && /\binFlight\s*=\s*(?!null\b|0\b|false\b)\S/.test(source),
      planted: 'state.inFlight = read().catch(() => { state.failedAt = Date.now(); return null; }).finally(() => { state.inFlight = null; });' },
    // v60.74: one exchange calendar and one session clock. The classic scripts (js/) read them through _getUsSession,
    // _getKrxSession and _aioMarketCalendarYears (src/app/market-session-globals.js), so these two rules sweep js/ too.
    { what: 'an exchange calendar table (a year\'s holiday list from 01-01 to 12-25, or a 13:00 early close)', owner: 'src/domain/market/session/market-calendar.js', use: 'MARKET_CALENDAR_REGISTRY / resolveMarketCalendarSession',
      withClassic: true,
      test: (source) => /\[\s*['"](\d{4})-01-01['"][^\]]*['"]\1-12-25['"]/.test(source) || /['"]\d{4}-\d{2}-\d{2}['"]\s*:\s*['"]13:00['"]/.test(source),
      planted: "var KR_HOLIDAYS_2028 = ['2028-01-01', '2028-01-26', '2028-12-25']; var US_HALF_DAYS_2028 = { '2028-11-24': '13:00' };" },
    { what: 'a market session clock (open / pre / after / futures_only phases)', owner: 'src/domain/market/session/session-phase.js', use: 'usSessionPhase / krxSessionPhase',
      withClassic: true,
      test: (source) => /return\s*['"](?:futures_only|pre)['"]/.test(source),
      planted: "function _getUsSession(at) { if (t >= 240 && t < 570) return 'pre'; return 'futures_only'; }" },
  ];
  const classicScripts = fs.readdirSync(path.join(root, 'js')).filter((file) => file.endsWith('.js')).map((file) => `js/${file}`);
  for (const rule of OWNED) {
    const known = new Set(rule.known || []);
    const found = (rule.withClassic ? [...graph.files, ...classicScripts] : graph.files).filter((file) => file !== rule.owner && rule.test(read(file)));
    const fresh = found.filter((file) => !known.has(file));
    if (fresh.length) fail(`v60.73 local copy of ${rule.what} — use ${rule.use} from ${rule.owner}: ${fresh.join(', ')}`);
    const gone = [...known].filter((file) => !found.includes(file));
    if (gone.length) fail(`v60.73 ${rule.what}: listed copy is gone — remove it from known: ${gone.join(', ')}`);
    if (!rule.test(read(rule.owner))) fail(`v60.73 ${rule.what}: the rule no longer matches its owner ${rule.owner}`);
    if (!rule.test(rule.planted)) fail(`v60.73 ${rule.what}: negative control — a planted copy is not caught`);
  }
  // v60.74: one writer per shared state. Each global is assigned only in its owner module; the classic scripts call the
  // window function installCompatibilityGlobals installs from it, and `fallback` counts the direct assignments a classic
  // script keeps for a call made before the modules have loaded (it may only shrink).
  const classicFiles = fs.readdirSync(path.join(root, 'js')).filter((file) => file.endsWith('.js')).map((file) => `js/${file}`);
  const SINGLE_WRITER = [
    { global: '_aioChartRequest', owner: 'src/ui/components/chart-request.js', use: 'requestChart / takeChartRequest (classic: window._aioRequestChart)', fallback: { 'js/aio-core.js': 1 } },
    { global: '_currentThemeId', owner: 'src/ui/navigation/theme-detail.js', use: 'selectThemeDetail (classic: window._aioSelectThemeDetail)', fallback: { 'js/aio-pages.js': 1 } },
  ];
  const writesOf = (name, source) => (source.match(new RegExp(`\\b${name}\\s*=(?![=>])`, 'g')) || []).length;
  const strayWriters = (rule, files, readFile) => files.filter((file) => file !== rule.owner && writesOf(rule.global, readFile(file)) > (rule.fallback[file] || 0));
  for (const rule of SINGLE_WRITER) {
    const stray = strayWriters(rule, [...graph.files, ...classicFiles], read);
    if (stray.length) fail(`v60.74 ${rule.global} is assigned outside its owner — use ${rule.use} from ${rule.owner}: ${stray.join(', ')}`);
    const shrunk = Object.entries(rule.fallback).filter(([file, count]) => writesOf(rule.global, read(file)) < count);
    if (shrunk.length) fail(`v60.74 ${rule.global}: a classic fallback assignment is gone — lower its count: ${shrunk.map(([file]) => file).join(', ')}`);
    if (!writesOf(rule.global, read(rule.owner))) fail(`v60.74 ${rule.global}: the owner ${rule.owner} no longer writes it`);
    const planted = { 'src/ui/pages/planted.js': `root.${rule.global} = 'X';`, 'src/ui/pages/reader.js': `if (root.${rule.global} === 'X') open(root.${rule.global});` };
    if (strayWriters(rule, Object.keys(planted), (file) => planted[file]).join() !== 'src/ui/pages/planted.js') fail(`v60.74 ${rule.global}: negative control — a planted assignment is not caught, or a read is`);
  }
}
// v60.73: one atomic write. Seven scripts wrote a temp file and renamed it by hand, some without the Windows rename
// retry or the temp cleanup; they use scripts/lib/atomic-write.mjs. The two listed files move what another step
// produced (record-fix's several ledgers at once, the manager store's staged directory). build-pages-bundle.mjs left the
// list when its stylesheet became a new hashed file copied into the staged dir instead of a rename over the entry.
{
  const RENAME = /\b(?:renameSync|rename)\(/;
  const MOVES = new Set(['scripts/lib/atomic-write.mjs', 'scripts/record-fix.mjs', 'scripts/masters-managers-store.mjs']);
  const self = 'scripts/ci-architecture-contract-check.mjs'; // its negative control spells the pattern
  const copies = scriptFiles.filter((rel) => rel !== self && !MOVES.has(rel) && RENAME.test(read(rel)));
  if (copies.length) fail(`v60.73 hand-written temp+rename — use atomicWriteFile/atomicWriteFileSync from scripts/lib/atomic-write.mjs: ${copies.join(', ')}`);
  const goneMoves = [...MOVES].filter((rel) => !fs.existsSync(path.join(root, rel)) || !RENAME.test(read(rel)));
  if (goneMoves.length) fail(`v60.73 atomic-write exception no longer renames — remove it from the list: ${goneMoves.join(', ')}`);
  if (!RENAME.test("await rename(tmp, OUT);") || RENAME.test('atomicWriteFile(OUT, text)')) fail('v60.73 atomic-write rule negative control');
}
for (const [layer, patterns] of Object.entries(forbiddenByLayer)) {
  const dir = path.join(root, 'src', layer);
  if (!fs.existsSync(dir)) continue;
  const files = fs.readdirSync(dir, { recursive: true }).filter((file) => String(file).endsWith('.js'));
  for (const file of files) {
    const rel = path.join('src', layer, file);
    const source = read(rel);
    for (const pattern of patterns) if (pattern.test(source)) fail(`${rel} violates ${layer} boundary: ${pattern}`);
  }
}

const baseline = JSON.parse(read('architecture/baseline.json'));
const routeOwners = JSON.parse(read('architecture/route-owners.json'));
const routeEntries = Object.entries(routeOwners.routes || {});
const ownerDimensions = ['lifecycle', 'renderer', 'data', 'chart', 'narrative'];
const bootstrapSource = read('src/app/bootstrap.js');
const nativeRoutesByDimension = Object.fromEntries(ownerDimensions.map((dimension) => [
  dimension,
  routeEntries.filter(([, owner]) => owner[`${dimension}Owner`] === 'native').map(([route]) => route)
]));
const declaredNotApplicable = (owner, field) => owner[`${field}Owner`] === 'not-applicable'
  && owner.notApplicableFields?.includes(`${field}Owner`);
const hasCompleteOwnership = (owner) => owner.lifecycleOwner === 'native'
  && owner.rendererOwner === 'native'
  && owner.dataOwner === 'native'
  && ['chart', 'narrative'].every((field) => owner[`${field}Owner`] === 'native' || declaredNotApplicable(owner, field))
  && owner.loadingStrategy === 'route-dynamic-import'
  && (owner.contestedIds || []).length === 0
  && (owner.legacyWriterEvidence || []).length === 0;
const routePageFile = (owner) => String(owner.nativeModule || '').match(/^src\/ui\/pages\/([^\s]+\.js)/)?.[1] || null;
const escapePattern = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const lazyLoadedRoutes = routeEntries
  .filter(([route, owner]) => {
    const pageFile = routePageFile(owner);
    return owner.loadingStrategy === 'route-dynamic-import'
      && pageFile
      && new RegExp(`route:\\s*['\"]${escapePattern(route)}['\"][\\s\\S]{0,240}?loader:\\s*\\(\\)\\s*=>\\s*import\\(['\"]\\.\\.\/ui\/pages\/${escapePattern(pageFile)}['\"]\\)`).test(bootstrapSource)
      && !new RegExp(`^import\\s+\\{[^\\n]*from\\s+['\"]\\.\\.\/ui\/pages\/${escapePattern(pageFile)}['\"]`, 'm').test(bootstrapSource);
  })
  .map(([route]) => route);
const fullNativeOwner = routeEntries
  .filter(([route, owner]) => hasCompleteOwnership(owner) && lazyLoadedRoutes.includes(route))
  .map(([route]) => route);
const assertExactRoutes = (field, expected) => {
  const actual = routeOwners.counts?.[field];
  if (!Array.isArray(actual) || actual.length !== expected.length || actual.some((route, index) => route !== expected[index])) {
    fail(`route-owners counts.${field} drifted: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
};
for (const [field, expected] of Object.entries({
  totalRoutes: routeEntries.length,
  lifecycleNative: nativeRoutesByDimension.lifecycle.length,
  rendererNative: nativeRoutesByDimension.renderer.length,
  dataNative: nativeRoutesByDimension.data.length,
  chartNative: nativeRoutesByDimension.chart.length,
  narrativeNative: nativeRoutesByDimension.narrative.length
})) {
  if (routeOwners.counts?.[field] !== expected) {
    fail(`route-owners counts.${field} drifted: expected ${expected}, got ${JSON.stringify(routeOwners.counts?.[field])}`);
  }
}
assertExactRoutes('rendererNativeRoutes', nativeRoutesByDimension.renderer);
assertExactRoutes('rendererLegacyRoutes', routeEntries.filter(([, owner]) => owner.rendererOwner === 'legacy').map(([route]) => route));
assertExactRoutes('dataNativeRoutes', nativeRoutesByDimension.data);
assertExactRoutes('chartNativeRoutes', nativeRoutesByDimension.chart);
assertExactRoutes('narrativeNativeRoutes', nativeRoutesByDimension.narrative);
assertExactRoutes('lazyLoadedRoutes', lazyLoadedRoutes);
assertExactRoutes('fullNativeOwner', fullNativeOwner);
const legacyFiles = ['index.html', 'js/aio-core.js', 'js/aio-data.js', 'js/aio-ui.js', 'src/ui/chat/panel.js'];
const aggregate = legacyFiles.map((file) => read(file)).join('\n');
const count = (pattern) => (aggregate.match(pattern) || []).length;
const current = {
  // Count direct assignments only; `window.foo === ...` is a comparison, not a write.
  explicitWindowWrites: count(/\bwindow\s*\.\s*[A-Za-z_$][\w$]*\s*=(?!=)/g),
  directFetch: count(/\bfetch\s*\(/g),
  directStorage: count(/\b(?:localStorage|sessionStorage)\s*\./g),
  htmlSinks: count(/\.innerHTML\s*=/g)
};
if (process.argv.includes('--print-current')) {
  console.log(JSON.stringify(current, null, 2));
  process.exit(0);
}
for (const [name, value] of Object.entries(current)) {
  if (value > baseline[name]) fail(`${name} increased from ${baseline[name]} to ${value}`);
}
const burnDown = baseline.burnDown || {};
if (Number.isFinite(burnDown.explicitWindowWritesMax) && current.explicitWindowWrites > burnDown.explicitWindowWritesMax) {
  fail(`explicitWindowWrites burn-down target missed: ${current.explicitWindowWrites} > ${burnDown.explicitWindowWritesMax}`);
}
// P1426 → v59.46: the macro read uses the shared reader, which keeps a real zero and reads ''/null/false as missing.
const { readNumber: sharedReadNumber } = await import('../src/domain/shared/number.js');
if (sharedReadNumber(0) !== 0 || sharedReadNumber('0') !== 0 || sharedReadNumber('') !== null || sharedReadNumber(null) !== null || sharedReadNumber(false) !== null) fail('the shared number reader must keep finite zero and read empty values as missing');
// verify-aio registry probe (2026-10-13): six routes declared 35 native surfaces that page rebuilds had
// removed (P1391/P1392/P1395/P1420/P1430), and one gate still pinned a retired id. Every declared #id must
// exist in the shell markup or be created by native source; the live check is `verify-aio registry`.
{
  const shellHtml = read('index.html');
  const nativeSource = srcFiles.map((file) => read(path.join('src', String(file)))).join('\n');
  const escapeId = (id) => id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const createdBySource = (id) => new RegExp(`\\.id\\s*=\\s*['"\`]${escapeId(id)}['"\`]|id=["']${escapeId(id)}["']|setAttribute\\(\\s*['"]id['"]\\s*,\\s*['"]${escapeId(id)}['"]`).test(nativeSource);
  const missingSurfaceIds = [];
  for (const [route, owner] of Object.entries(routeOwners.routes || {})) {
    for (const selector of [...(owner.nativePrimarySurface || []), ...(owner.nativeSecondarySurface || [])]) {
      for (const [, id] of String(selector).matchAll(/#([\w-]+)/g)) {
        if (!shellHtml.includes(`id="${id}"`) && !createdBySource(id)) missingSurfaceIds.push(`${route}: ${selector}`);
      }
    }
  }
  if (missingSurfaceIds.length) fail(`route-owners declares surfaces that no longer exist (update the registry to what the native renderer writes): ${missingSurfaceIds.join(' | ')}`);
  // v60.19 (Codex audit: 매크로 declared [data-live-price]/[data-live-chg], gone since the v59.51 restructure): an
  // attribute selector scoped to a page must appear in that page's shell section or in a module the route names.
  const missingScopedAttrs = [];
  for (const [route, owner] of Object.entries(routeOwners.routes || {})) {
    const modules = [...String(owner.nativeModule || '').matchAll(/src\/[\w/.-]+\.js/g)].map((m) => m[0]).filter((file) => fs.existsSync(path.join(root, file)));
    for (const selector of [...(owner.nativePrimarySurface || []), ...(owner.nativeSecondarySurface || [])]) {
      const scoped = String(selector).match(/^#(page-[\w-]+)\s+\[([\w-]+)(?:[~|^$*]?=[^\]]*)?\]$/);
      if (!scoped) continue;
      const [, pageId, attr] = scoped;
      const start = shellHtml.indexOf(`id="${pageId}"`);
      const next = start < 0 ? -1 : shellHtml.indexOf('<div class="page"', start + 1);
      const section = start < 0 ? '' : shellHtml.slice(start, next < 0 ? undefined : next);
      const camel = attr.replace(/^data-/, '').replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      // Written, not read: setAttribute, a dataset assignment or markup the module builds (querySelector/getAttribute do not count).
      const written = modules.some((file) => { const text = read(file); return new RegExp(`setAttribute\\(\\s*['"]${attr}['"]`).test(text) || new RegExp(`\\s${attr}="`).test(text) || (attr.startsWith('data-') && new RegExp(`dataset\\.${camel}\\s*=[^=]`).test(text)); });
      if (!section.includes(`${attr}=`) && !section.includes(` ${attr}>`) && !written) missingScopedAttrs.push(`${route}: ${selector}`);
    }
  }
  if (missingScopedAttrs.length) fail(`v60.19 route-owners declares page-scoped attribute surfaces that neither the page shell nor its modules write: ${missingScopedAttrs.join(' | ')}`);
}
{ // v59.42: news selection moved to src/domain/news/selection.js — checked by behaviour, not source text.
  const { normalizeNewsItem, NEWS_SURFACE_CONTRACTS } = await import(pathToFileURL(path.join(root, 'src/domain/news/selection.js')));
  const nowMs = Date.parse('2026-10-27T00:00:00Z');
  const row = (desc) => normalizeNewsItem('briefing', { title: 'Fed holds rates', source: 'Reuters', tier: 1, desc, pubDate: new Date(nowMs - 3600000).toISOString() }, NEWS_SURFACE_CONTRACTS.briefing, nowMs, null);
  const bare = row(''), full = row('The statement kept the policy range and signalled patience on further cuts.');
  if (bare.contentDepth !== 'headline-only' || bare.verificationStatus !== 'headline-only' || bare.eligibleForAi || full.contentDepth !== 'summary' || full.verificationStatus !== 'verified-current' || !full.eligibleForAi) fail('headline-only news must remain outside verified/AI evidence');
}
// R705/R344 dead-id scan (v57.79; QA-VERIFY-04 used to run it as a scratch audit over js/ only). Every id that
// production js/ or any src/ file looks up - getElementById('id') or the src helper idioms
// setText/text/selectedValue(documentRef, 'id') - must be created somewhere: index.html, or a js/ or src/ file via
// markup/template `id="id"` / `id='id'` / `id=\"id\"`, `.id = 'id'` or setAttribute('id', 'id'). A lookup nothing
// creates is a writer for a sink that left the page. Tests (js/aio-tests.js) neither count as lookups (they probe
// absence) nor as creators (fixtures would mask dead ids). Nothing is allow-listed silently: each entry below carries
// a reason, indirect creators must still match their proof, and an entry that no longer matches a dead lookup fails.
{
  const listJs = (dir) => fs.readdirSync(path.join(root, dir), { recursive: true }).map(String)
    .filter((file) => file.endsWith('.js')).map((file) => `${dir}/${file.replace(/\\/g, '/')}`).sort();
  const productionJs = listJs('js').filter((file) => file !== 'js/aio-tests.js');
  const scanned = [...productionJs, ...listJs('src')];
  const sourceOf = new Map(['index.html', ...scanned].map((file) => [file, read(file)]));
  const createdIds = new Set();
  const createPatterns = [
    /\bid=\\?["']([A-Za-z][\w-]*)\\?["']/g,
    /\.id\s*=\s*["'`]([A-Za-z][\w-]*)["'`]/g,
    /setAttribute\(\s*["']id["']\s*,\s*["'`]([A-Za-z][\w-]*)["'`]/g,
    // v58.79: the section frame (src/ui/components/section-frame.js frameHead) gives its title the id passed as titleId.
    /\btitleId:\s*["'`]([A-Za-z][\w-]*)["'`]/g,
  ];
  for (const source of sourceOf.values()) {
    for (const pattern of createPatterns) for (const match of source.matchAll(pattern)) createdIds.add(match[1]);
  }
  const lookupPatterns = [
    /getElementById\(\s*["'`]([A-Za-z][\w-]*)["'`]\s*\)/g,
    /\b(?:setText|text|selectedValue)\(\s*documentRef\s*,\s*["'`]([A-Za-z][\w-]*)["'`]/g,
  ];
  const deadLookups = new Map(); // id -> Set(file)
  for (const file of scanned) {
    for (const pattern of lookupPatterns) {
      for (const match of sourceOf.get(file).matchAll(pattern)) {
        if (createdIds.has(match[1])) continue;
        if (!deadLookups.has(match[1])) deadLookups.set(match[1], new Set());
        deadLookups.get(match[1]).add(file);
      }
    }
  }
  // Ids created through a helper argument or a loop the literal patterns cannot see. `proof` must still match `file`.
  const indirectCreators = [
    { ids: ['ai-panel-loading', 'ai-panel-streaming'], file: 'src/ui/chat/panel.js', proof: /function _appendAIMsg\(role, html, id\)[\s\S]{0,300}?if \(id\) msg\.id = id;/, reason: '_appendAIMsg(role, html, id) assigns msg.id from its third argument' },
    // v59.51 (content audit): the theme detail face/fold slots are built by a local helper; v60.85: slot(tag, className, id)
    // (the criteria headline left the face for the method fold, so its slot is gone).
    { ids: ['theme-detail-reading', 'theme-detail-native-why', 'theme-detail-native-criteria-table'], file: 'src/ui/pages/themes/detail.js', proof: /const slot = \(tag, className, id\) => \{[\s\S]{0,120}?node\.id = id;[\s\S]*?slot\('ul', 'thp-reading', 'theme-detail-reading'\)/, reason: 'renderThemeDetailSummary slot(tag, className, id) assigns node.id from its third argument' },
  ];
  // Dead writers found in page files this change does not own (v57.79 parallel page work). Each entry fails once its
  // lookup is gone, so the list can only shrink.
  const pendingRemoval = [];
  const problems = [];
  for (const entry of indirectCreators) {
    if (!entry.proof.test(sourceOf.get(entry.file) || '')) problems.push(`indirect-creator proof no longer matches ${entry.file} (${entry.ids.join(', ')}): ${entry.reason}`);
  }
  for (const entry of [...indirectCreators, ...pendingRemoval]) {
    for (const id of entry.ids) {
      if (!deadLookups.get(id)?.has(entry.file)) problems.push(`stale dead-id allowlist entry ${id} (${entry.file}): no dead lookup remains, delete the entry`);
      else deadLookups.get(id).delete(entry.file);
    }
  }
  const unlisted = [...deadLookups].filter(([, files]) => files.size).map(([id, files]) => `${id} (${[...files].join(', ')})`);
  if (unlisted.length) problems.push(`lookups for ids nothing creates (remove the dead writer, R705): ${unlisted.join('; ')}`);
  if (problems.length) fail(`R705 dead-id scan (v57.79): ${problems.join(' | ')}`);
  // v57.79: dead stubs removed with this scan stay gone.
}
{
  const regimeSource = read('src/ui/components/market-regime.js') + '\n' + read('src/ui/components/home-regime.js');
  // v60.19: the 시장 상태 board is the signal route's code. analysis.js imported it statically, so 오늘 and 차트 downloaded
  // its whole tree (axis rows, radar, crossroads, guide, deep dives) after boot. Only analysis.js loadRegimeBoard imports
  // it (dynamically), and only the signal route's loader in src/app/bootstrap.js calls that.
  const regimeImporters = srcFiles.map((file) => `src/${String(file).replace(/\\/g, '/')}`)
    .filter((rel) => !rel.startsWith('src/chunks/') && (/from '[^']*\/market-regime\.js'/.test(read(rel)) || (rel !== 'src/ui/pages/analysis.js' && /import\('[^']*\/market-regime\.js'\)/.test(read(rel)))));
  if (regimeImporters.length) fail(`v60.19 only the signal route loader imports market-regime.js: ${regimeImporters.join(', ')}`);
  {
    const analysisPage = await import(pathToFileURL(path.join(root, 'src/ui/pages/analysis.js')));
    const board = await analysisPage.loadRegimeBoard();
    if (typeof board?.renderRegimePage !== 'function' || analysisPage.loadRegimeBoard() !== analysisPage.loadRegimeBoard()) fail('v60.19 analysis.js loadRegimeBoard must load the 시장 상태 board once and hand over renderRegimePage');
  }
}
// AG-DOM-WRITER (RM-01): src/ui/pages/* may only write ids/helpers that no legacy file also
// writes. This is deliberately id-based (getElementById + the setText/text(documentRef, id, …)
// helper idiom every page module uses) rather than a full DOM-write AST analysis; attribute-selector
// writes (e.g. sentiment's `[data-live-price="^VIX9D"]`) are a known gap for a future gate.
// page-* route container ids are excluded: both native (dataset stamping) and legacy (show/hide)
// legitimately locate the same container element without that being a content-write race.
// Local helper writers (e.g. home-regime.js `const set = (id, text) => { const node = doc.getElementById(id); … }`)
// hide the id behind a call site, so a file-local helper whose parameter flows into getElementById(param) makes each
// `helper('literal-id', …)` call a write of that id. The helper body is the brace-matched block (or the expression of
// an arrow without braces); a member call such as `map.set('x', …)` is not a helper call.
function findLocalIdHelpers(source) {
  const helpers = []; // { name, index }
  const headers = [
    /\bfunction\s+([A-Za-z_$][\w$]*)\s*\(([^()]*)\)\s*\{/g,
    /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s+)?(?:function\b\s*[\w$]*\s*\(([^()]*)\)\s*\{|\(([^()]*)\)\s*=>\s*|([A-Za-z_$][\w$]*)\s*=>\s*)/g,
  ];
  for (const header of headers) {
    for (const match of source.matchAll(header)) {
      const params = (match[2] ?? match[3] ?? match[4] ?? '').split(',').map((param) => (param.match(/^\s*([A-Za-z_$][\w$]*)/) || [])[1] || null);
      const start = match.index + match[0].length;
      let body;
      if (source[start - 1] === '{' || source[start] === '{') {
        let depth = 0;
        let end = source[start - 1] === '{' ? start - 1 : start;
        for (let i = end; i < source.length && i < end + 20000; i += 1) {
          if (source[i] === '{') depth += 1;
          else if (source[i] === '}' && --depth === 0) { body = source.slice(end, i + 1); break; }
        }
      } else {
        body = source.slice(start).split(/[;\n]/)[0];
      }
      if (!body) continue;
      // v60.51: a helper is a writer when its body writes (text, markup, value, children, visibility) or when it hands
      // the element itself back to the caller; a helper that only reads a value (portfolio-plan-check.js
      // `num = (id) => parseFloat(doc.getElementById(id)?.value)`) writes nothing.
      const writes = /\.(?:textContent|innerHTML|innerText|outerHTML|value|hidden|className)\s*=(?!=)|\.(?:replaceChildren|append|appendChild|prepend|insertAdjacentHTML|replaceWith|setAttribute|removeAttribute)\(|\.classList\.(?:add|remove|toggle)\(|\.dataset\.[\w$]+\s*=(?!=)/.test(body);
      params.forEach((param, index) => {
        if (!param) return;
        const lookup = `(?:[\\w$.]+\\.)?getElementById\\(\\s*${param.replace(/\$/g, '\\$')}\\s*\\)`;
        const returnsNode = new RegExp(`^\\s*${lookup}\\s*$`).test(body) || new RegExp(`return\\s+${lookup}\\s*;`).test(body);
        if (new RegExp(lookup).test(body) && (writes || returnsNode)) helpers.push({ name: match[1], index });
      });
    }
  }
  return helpers;
}
function extractWrittenIds(source) {
  const ids = new Set();
  const directPattern = /getElementById\(\s*['"]([a-z][a-z0-9-]+)['"]\s*\)/g;
  const helperPattern = /\b(?:setText|text)\(\s*documentRef\s*,\s*['"]([a-z][a-z0-9-]+)['"]/g;
  const localHelperPatterns = findLocalIdHelpers(source).map(({ name, index }) => new RegExp(`(?<![.\\w$])${name.replace(/\$/g, '\\$')}\\(\\s*(?:[^,()]+,\\s*){${index}}['"]([a-z][a-z0-9-]+)['"]`, 'g'));
  for (const pattern of [directPattern, helperPattern, ...localHelperPatterns]) {
    let match;
    while ((match = pattern.exec(source))) if (!match[1].startsWith('page-')) ids.add(match[1]);
  }
  return ids;
}
// In-gate fixture: the helper-writer idioms must be seen, and member calls with the same name must not.
{
  const fixture = [
    "const set = (id, text) => { const node = doc.getElementById(id); if (node) node.textContent = text; return node; };",
    "function paint(doc, slot, html) { const el = doc.getElementById(slot); if (el) el.innerHTML = html; }",
    "const el = (id) => document.getElementById(id);",
    "const num = (id) => { const value = parseFloat(doc.getElementById(id)?.value); return Number.isFinite(value) ? value : null; };",
    "set('fixture-arrow-id', 'x'); paint(doc, 'fixture-decl-id', '<b>'); el('fixture-expr-id').textContent = 'y'; cache.set('fixture-member-key', 1); num('fixture-read-id');",
  ].join('\n');
  const seen = extractWrittenIds(fixture);
  for (const id of ['fixture-arrow-id', 'fixture-decl-id', 'fixture-expr-id']) if (!seen.has(id)) fail(`AG-DOM-WRITER fixture: local helper write of ${id} not detected`);
  if (seen.has('fixture-member-key')) fail('AG-DOM-WRITER fixture: member call cache.set(...) was counted as a helper write');
  if (seen.has('fixture-read-id')) fail('v60.51 AG-DOM-WRITER fixture: a helper that only reads .value was counted as a writer');
}
// A05 (Codex review): native renderers live in components and knowledge as well as pages, and the legacy shell
// was split into aio-pages / aio-workspace / aio-glossary (aio-macro-tech is retired). Scan every production writer.
const nativeWrittenIds = new Map();
for (const dir of ['src/ui/pages', 'src/ui/components', 'src/ui/knowledge']) {
  for (const file of fs.readdirSync(path.join(root, dir), { recursive: true }).map(String).filter((entry) => entry.endsWith('.js'))) {
    for (const id of extractWrittenIds(read(path.join(dir, file)))) if (!nativeWrittenIds.has(id)) nativeWrittenIds.set(id, `${dir}/${file}`);
  }
}
const writerLegacyFiles = ['index.html', ...fs.readdirSync(path.join(root, 'js')).filter((file) => /^aio-.*\.js$/.test(file) && file !== 'aio-tests.js').map((file) => `js/${file}`)];
const legacyWrittenIds = new Set();
for (const file of writerLegacyFiles) for (const id of extractWrittenIds(read(file))) legacyWrittenIds.add(id);
const domWriterAllowlist = new Set(routeOwners.domWriterIntersectionAllowlist || []);
const domWriterIntersection = [...nativeWrittenIds.keys()].filter((id) => legacyWrittenIds.has(id) && !domWriterAllowlist.has(id));
if (domWriterIntersection.length) {
  fail(`AG-DOM-WRITER: native/legacy id intersection is not empty: ${domWriterIntersection.map((id) => `${id} (${nativeWrittenIds.get(id)})`).join(', ')}`);
}

const modules = await Promise.all([
  import(pathToFileURL(path.join(root, 'src/data/contracts/evidence.js'))),
  import(pathToFileURL(path.join(root, 'src/data/evidence-store.js'))),
  import(pathToFileURL(path.join(root, 'src/domain/market/sentiment/metrics.js'))),
  import(pathToFileURL(path.join(root, 'src/state/store.js'))),
  import(pathToFileURL(path.join(root, 'src/state/slices/sentiment.js'))),
  import(pathToFileURL(path.join(root, 'src/state/selectors/sentiment.js'))),
  import(pathToFileURL(path.join(root, 'src/app/commands/sentiment.js'))),
  import(pathToFileURL(path.join(root, 'src/data/contracts/market-snapshot.js'))),
  import(pathToFileURL(path.join(root, 'src/ai/policy/evidence-use.js'))),
  import(pathToFileURL(path.join(root, 'src/ai/inference.js'))),
  import(pathToFileURL(path.join(root, 'src/platform/http.js'))),
  import(pathToFileURL(path.join(root, 'src/platform/storage.js'))),
]);
const [{ createEvidence, validateEvidence }, { createEvidenceStore }, { deriveSentimentSummary }, { createStore }, { createInitialSentimentState, sentimentReducer }, { selectSentimentValue }, { createSentimentCommands }, { createMarketSnapshot, validateMarketSnapshot }, { evaluateClaim }, { createInferredClaim, validateInferredClaim, evaluateInferredClaim }, { createHttpClient }, { createStorageGateway }] = modules;
const evidenceNow = Date.now();
const evidenceObservedAt = new Date(evidenceNow - 2_000).toISOString();
const evidence = createEvidence({
  metric: 'fearGreed', value: 42, unit: 'score', sourceKind: 'exchange',
  observedAt: evidenceObservedAt, fetchedAt: new Date(evidenceNow - 1_000).toISOString(),
  status: 'live', allowedUse: 'decision', allowedUseCeiling: 'decision',
  revisionId: 'fixture-revision-current', rightsId: 'fixture-rights-verified',
  qualityStatus: 'CURRENT', quality: { status: 'CURRENT' }, freshnessMs: 24 * 60 * 60 * 1000
}, { now: evidenceNow });
if (!validateEvidence(evidence, { now: evidenceNow }).ok || evidence.allowedUse !== 'decision') fail('live evidence contract failed');
const store = createEvidenceStore();
store.ingest(evidence);
if (store.get('fearGreed')?.evidenceId !== evidence.evidenceId) fail('evidence store read-back failed');
const summary = deriveSentimentSummary({ fearGreed: 42, vix9d: 16, vix: 17, vix3m: 20, vix6m: 22 });
if (summary.blocked || summary.vixTermStructure.regime !== '콘탱고') fail('sentiment domain contract failed');
// v59.43 P2134: VIX9D above VIX is a front-end inversion even while the back months slope up.
const front = deriveSentimentSummary({ fearGreed: 42, vix9d: 18, vix: 17, vix3m: 20, vix6m: 22 }).vixTermStructure;
if (front.regime === '콘탱고' || front.frontInverted !== true || front.inverted !== true) fail(`P2134 VIX9D > VIX must read as a front-end inversion, got ${front.regime}`);
if (deriveSentimentSummary({ fearGreed: 42, vix9d: 25, vix: 24, vix3m: 22, vix6m: 21 }).vixTermStructure.regime !== '백워데이션') fail('P2134 VIX above VIX3M must stay 백워데이션');
const { createSentimentOrchestrator } = await import(pathToFileURL(path.join(root, 'src/data/orchestrators/sentiment.js')));
const { createNewsProvider } = await import(pathToFileURL(path.join(root, 'src/data/providers/news.js')));
const { createNewsOrchestrator } = await import(pathToFileURL(path.join(root, 'src/data/orchestrators/news.js')));
const { createInitialNewsState, newsReducer } = await import(pathToFileURL(path.join(root, 'src/state/slices/news.js')));
const { createNewsCommands } = await import(pathToFileURL(path.join(root, 'src/app/commands/news.js')));
const { selectNewsItems } = await import(pathToFileURL(path.join(root, 'src/state/selectors/news.js')));
const { decodeNewsText, normalizeNews } = await import(pathToFileURL(path.join(root, 'src/data/normalize/news.js')));
const { createInitialThemesState, themesReducer } = await import(pathToFileURL(path.join(root, 'src/state/slices/themes.js')));
const { createThemesCommands } = await import(pathToFileURL(path.join(root, 'src/app/commands/themes.js')));
const { createThemesProvider } = await import(pathToFileURL(path.join(root, 'src/data/providers/themes.js')));
const { normalizeThemes } = await import(pathToFileURL(path.join(root, 'src/data/normalize/themes.js')));
const { createNormalizedSync } = await import(pathToFileURL(path.join(root, 'src/data/orchestrators/normalized-sync.js')));
const { normalizePortfolio } = await import(pathToFileURL(path.join(root, 'src/data/normalize/portfolio.js')));
const { selectThemesItems, selectSelectedThemeDetail } = await import(pathToFileURL(path.join(root, 'src/state/selectors/themes.js')));
const writerEvidenceStore = createEvidenceStore();
const writerStore = createStore({ initialState: { sentiment: createInitialSentimentState() }, reducer: (state, action) => ({ ...state, sentiment: sentimentReducer(state.sentiment, action) }) });
const writerCommands = createSentimentCommands({ store: writerStore });
const writer = createSentimentOrchestrator({
  provider: { readCurrent: () => ({ fearGreed: 0, vix9d: 18, vix: 17, vix3m: 20, vix6m: 22, now: '2026-07-19T00:00:00Z' }) },
  evidenceStore: writerEvidenceStore,
  store: writerStore,
  commands: writerCommands,
  snapshotEvidence: new Map(),
  clock: { now: () => Date.parse('2026-07-19T00:00:00Z') }
});
writer.sync();
if (selectSentimentValue(writerStore.getState(), 'fearGreed') !== 0 || writerEvidenceStore.get('vix')?.value !== 17) fail('sentiment provider/normalize/orchestrator writer contract failed');
writer.sync({ fearGreed: 77, fearGreedSourceKind: 'live', fearGreedSource: 'fixture-live', fearGreedObservedAt: '2026-07-19T00:00:00Z' });
if (selectSentimentValue(writerStore.getState(), 'fearGreed') !== 77 || writerEvidenceStore.get('fearGreed')?.source !== 'fixture-live') fail('sentiment ingest patch gateway contract failed');
const newsStore = createStore({ initialState: { news: createInitialNewsState() }, reducer: (state, action) => ({ ...state, news: newsReducer(state.news, action) }) });
const newsCommands = createNewsCommands({ store: newsStore });
const newsWriter = createNewsOrchestrator({ provider: createNewsProvider({ read: () => [{ title: 'Fixture headline', source: 'fixture', score: 50 }] }), commands: newsCommands });
newsWriter.sync();
if (selectNewsItems(newsStore.getState()).length !== 1 || selectNewsItems(newsStore.getState())[0].source !== 'fixture' || newsStore.getState().news.status !== 'stale') fail('news provider/normalize/orchestrator writer contract failed');
const invalidNewsProjection = createNewsProvider({ read: () => ({ invalid: true }), now: () => 'invalid' }).readCurrent();
if (invalidNewsProjection.items.length !== 0 || invalidNewsProjection.checkedAt !== null) fail('news provider must fail closed on malformed items/time');
const hostileNewsText = '&#036;NBIS &amp; 한글 &#60;img src=x onerror="globalThis.__aioNewsXssExecuted=true"&#62; &amp;#036;DOUBLE';
const normalizedHostileNews = normalizeNews({ items: [{ title: hostileNewsText, summary: hostileNewsText, link: 'https://example.test/a?x=1&amp;y=2' }] }).items[0];
if (decodeNewsText('&#x24;NBIS &nbsp; 한글') !== '$NBIS \u00a0 한글'
  || normalizedHostileNews.title !== '$NBIS & 한글 <img src=x onerror="globalThis.__aioNewsXssExecuted=true"> &#036;DOUBLE'
  || normalizedHostileNews.link !== 'https://example.test/a?x=1&amp;y=2') fail('news text entities must decode exactly once in display fields without changing URLs');
const themesStore = createStore({ initialState: { themes: createInitialThemesState() }, reducer: (state, action) => ({ ...state, themes: themesReducer(state.themes, action) }) });
const themesCommands = createThemesCommands({ store: themesStore });
const themesWriter = createNormalizedSync({ normalize: normalizeThemes, provider:createThemesProvider({ read: () => ({
  items: [{ id: 'fixture-theme', symbol: 'ETF', pct: 1.2, weeklyPct: 2.4, quadrant: 'leading' }],
  selectedId: 'fixture-detail',
  selectedDetail: {
    id: 'fixture-detail',
    label: 'Fixture Theme',
    leaderHighlight: ['AAA'],
    leaders: ['AAA', 'BBB'],
    breadth: 50,
    quotes: { AAA: { price: 10, pct: 1 }, BBB: { price: 9, pct: -1 } },
    subThemes: [{ name: 'Fixture Subtheme', tickers: ['AAA'], weights: { AAA: 1 } }],
    source: 'fixture'
  }
}) }), commands: themesCommands });
themesWriter.sync();
if (selectThemesItems(themesStore.getState()).length !== 1 || selectThemesItems(themesStore.getState())[0].symbol !== 'ETF' || selectThemesItems(themesStore.getState())[0].weeklyPct !== 2.4 || selectSelectedThemeDetail(themesStore.getState())?.id !== 'fixture-detail' || selectSelectedThemeDetail(themesStore.getState())?.breadth !== 50 || selectSelectedThemeDetail(themesStore.getState())?.quotes?.AAA?.pct !== 1 || selectSelectedThemeDetail(themesStore.getState())?.subThemes?.[0]?.weights?.AAA !== 1) fail('themes provider/normalize/orchestrator writer contract failed');
const retainedThemeItem = selectThemesItems(themesStore.getState())[0];
themesCommands.setData({ selectedId: null, selectedDetail: null });
if (selectSelectedThemeDetail(themesStore.getState()) !== null || selectThemesItems(themesStore.getState())[0] !== retainedThemeItem) fail('themes partial update must clear an explicit selection without erasing omitted items');
const missingPortfolioNumbers = normalizePortfolio({ holdings: [{ symbol: 'AAA', shares: null, avgCost: '', price: null, value: undefined, weight: null, target: '' }], cash: null, totals: { totalValue: null, cash: '' } });
if (missingPortfolioNumbers.cash !== null || missingPortfolioNumbers.holdings[0].shares !== null || missingPortfolioNumbers.holdings[0].avgCost !== null || missingPortfolioNumbers.holdings[0].weight !== null || missingPortfolioNumbers.totals.totalValue !== null || !Object.isFrozen(missingPortfolioNumbers.holdings) || !Object.isFrozen(missingPortfolioNumbers.holdings[0])) fail('portfolio normalization must preserve numeric missingness and immutable projections');
const unavailableSnapshot = createMarketSnapshot({ status: 'failed', attemptedAt: '2026-07-18T00:00:00Z', source: 'fixture', coverage: { required: 16, observed: 0 } });
if (!validateMarketSnapshot(unavailableSnapshot).ok) fail('failed market snapshot must remain a valid fail-closed envelope');
const partialPublished = createMarketSnapshot({ status: 'published', attemptedAt: '2026-07-18T00:00:00Z', lastSuccessfulAt: '2026-07-17T00:00:00Z', source: 'fixture', coverage: { required: 16, observed: 15 } });
if (validateMarketSnapshot(partialPublished).ok) fail('partial published market snapshot must be rejected');
if (evaluateClaim({ evidence, claimType: 'numeric', sourceClass: 'INFERRED' }).allowed) fail('inferred numeric claim must be blocked');
const inferred = createInferredClaim({ metricId: 'market.risk', direction: 'mixed', confidence: 'high', sourceUrls: ['https://example.com/a', 'https://example.com/b'], observedWindow: { start: '2026-07-17T00:00:00Z', end: '2026-07-18T00:00:00Z' } });
if (!validateInferredClaim(inferred).ok || !evaluateInferredClaim(inferred).allowed) fail('web-search inference contract failed');
if (validateInferredClaim({ ...inferred, currentValue: 42 }).ok) fail('exact numeric search value must be blocked');
const commandStore = createStore({ initialState: { value: 0 }, reducer: (state, action) => action.type === 'inc' ? { value: state.value + 1 } : state });
commandStore.dispatch({ type: 'inc' });
if (commandStore.getState().value !== 1) fail('state command contract failed');
const httpFixture = createHttpClient({
  fetchImpl: async () => new Response(JSON.stringify({ fixture: true }), { status: 200, headers: { 'content-type': 'application/json' } }),
  clock: { now: () => Date.parse('2026-07-19T00:00:00Z'), iso: () => '2026-07-19T00:00:00Z' }
});
const httpResult = await httpFixture.requestJson('/fixture');
if (!httpResult.ok || httpResult.data?.fixture !== true || !httpResult.fetchedAt) fail('http gateway fixture contract failed');
const storageState = new Map();
const storageFixture = createStorageGateway({ storage: { getItem: (key) => storageState.get(key) ?? null, setItem: (key, value) => storageState.set(key, value), removeItem: (key) => storageState.delete(key) }, prefix: 'fixture' });
storageFixture.set('key', 'value');
if (storageFixture.get('key') !== 'value') fail('storage gateway fixture contract failed');

// RM-02 performance gate: dispatch+notify must stay fast for a screener-sized (1200-row; universe 1143 on 2026-10-13) slice
// with several subscribers, so W5's real screener/portfolio tables don't reintroduce the
// clone-per-dispatch-per-listener cost RM-02 removed from src/state/store.js. Measured locally:
// the RM-02 design (no clone) is p95=0.111ms for this fixture; the pre-RM-02 clone-per-dispatch
// design was p95=7.49ms — comfortably on either side of a 5ms budget, so 5ms both catches a real
// regression and leaves ~45x headroom for slower CI hardware.
const { createInitialScreenerState: perfInitialScreenerState, screenerReducer: perfScreenerReducer, createScreenerDataAction: perfCreateScreenerDataAction } = await import(pathToFileURL(path.join(root, 'src/state/slices/screener.js')));
const PERF_SCREENER_DISPATCH_P95_BUDGET_MS = 5;
const perfStore = createStore({ initialState: { screener: perfInitialScreenerState() }, reducer: (state, action) => ({ ...state, screener: perfScreenerReducer(state.screener, action) }) });
for (let index = 0; index < 5; index += 1) perfStore.subscribe(() => {});
const perfRows = Array.from({ length: 1200 }, (_, index) => ({ symbol: `SYM${index}`, name: `Company ${index}`, sector: 'Tech', score: index % 100, rank: index + 1 }));
const perfAction = perfCreateScreenerDataAction({ status: 'current', rows: perfRows, revision: 'perf-fixture', updatedAt: '2026-07-19T00:00:00Z' });
const perfSamples = [];
for (let index = 0; index < 200; index += 1) {
  const perfStart = process.hrtime.bigint();
  perfStore.dispatch(perfAction);
  perfSamples.push(Number(process.hrtime.bigint() - perfStart) / 1e6);
}
perfSamples.sort((a, b) => a - b);
const perfP95 = perfSamples[Math.floor(perfSamples.length * 0.95)];
if (perfP95 > PERF_SCREENER_DISPATCH_P95_BUDGET_MS) fail(`RM-02 performance budget exceeded: ${perfRows.length}-row screener dispatch+notify p95=${perfP95.toFixed(3)}ms > ${PERF_SCREENER_DISPATCH_P95_BUDGET_MS}ms`);

console.log(JSON.stringify({ ok: true, routes: golden.routes.length, firstVerticalSlice: golden.firstVerticalSlice, baseline, current, perfScreenerDispatchP95Ms: Number(perfP95.toFixed(3)) }));
}, 'code'],
// ── section baseline (was ci-baseline-contract-check.mjs) ──
['baseline', async () => {
const { readFile } = await import('node:fs/promises');
const owners = JSON.parse(await readFile(new URL('../architecture/route-owners.json', import.meta.url), 'utf8'));
const baseline = JSON.parse(await readFile(new URL('../architecture/baseline.json', import.meta.url), 'utf8'));
const graph = JSON.parse(await readFile(new URL('../architecture/dependency-graph.json', import.meta.url), 'utf8'));
const errors = [];
const routes = Object.keys(owners.routes || {});
if (routes.length !== baseline.routeGraph?.supportedRoutesCount && baseline.routeGraph?.supportedRoutesCount != null) errors.push('baseline route count drift');
if (!owners.ownerEnums?.includes('native') || !owners.ownerEnums?.includes('legacy') || !owners.ownerEnums?.includes('not-applicable')) errors.push('owner enum contract missing');
if (!['local', 'release', 'live'].every(lane => graph.revisionLanes.includes(lane) && baseline.revisionLanes?.[lane])) errors.push('revision lanes are not separated');
if (!Object.values(graph.dependencies || {}).every(dep => dep.kind === 'external-gate' || dep.source)) errors.push('dependency graph contains an undeclared dependency');
if (errors.length) { errors.forEach(error => console.error(' - ' + error)); process.exit(1); }
console.log(`Baseline contract check OK: ${routes.length} supported routes, graph dependencies and local/release/live lanes are explicit.`);
}, 'code'],
// ── section vertical-slice (was ci-vertical-slice-contract-check.mjs) ──
['vertical-slice', async () => {
const { readFileSync } = await import('node:fs');
const { join } = await import('node:path');
const { fileURLToPath } = await import('node:url');
const { ROUTE_IDS } = await import('../src/app/routes.js');
const { VERTICAL_SLICE_CONTRACTS, auditVerticalSliceContracts } = await import('../src/app/vertical-slices.js');

const root = join(fileURLToPath(new URL('.', import.meta.url)), '..');
const read = (file) => readFileSync(join(root, file), 'utf8');
const fail = (message) => { throw new Error(message); };

const audit = auditVerticalSliceContracts(ROUTE_IDS);
if (!audit.ok || audit.sliceCount !== 13 || audit.coveredRoutes.length !== ROUTE_IDS.length) fail(`vertical slice registry drifted: ${JSON.stringify(audit)}`);
if (VERTICAL_SLICE_CONTRACTS.some((slice) => slice.routes.length < 1 || slice.acceptance.length < 13)) fail('vertical slice acceptance contract is incomplete');
const routeOwners = JSON.parse(read('architecture/route-owners.json'));
for (const route of ROUTE_IDS) {
  const owner = routeOwners.routes?.[route];
  if (!owner || owner.lifecycleOwner !== 'native' || !owner.nativeModule) fail(`route lifecycle owner missing for ${route}`);
}
console.log(JSON.stringify({ ok: true, slices: VERTICAL_SLICE_CONTRACTS.map((slice) => ({ id: slice.id, routes: slice.routes, requiredData: slice.requiredData })), routes: ROUTE_IDS.length }));
}, 'code'],
// ── section import-resolution (v59.88, ADR-0003 S7) ──
// Every relative import in src/ and worker/, static or a string-literal import(), names a file that exists. esbuild
// leaves an unresolvable import() in the bundle as written, so the browser asks for a missing URL and the .catch()
// beside it hides the miss: the screener's cash conditions never loaded through '../components/screener-cash.js'
// from src/ui/pages/screener/. A folder move rewrites these paths, and this is what proves the rewrite whole.
['import-resolution', async () => {
const { default: fs } = await import('node:fs');
const { default: path } = await import('node:path');
const { fileURLToPath } = await import('node:url');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const specRe = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])(\.{1,2}\/[^'"\n]+)\1/g;
const missing = [];
let checked = 0;
for (const dir of ['src', 'worker']) {
  for (const rel of fs.readdirSync(path.join(root, dir), { recursive: true })) {
    if (!/\.m?js$/.test(String(rel))) continue;
    const file = path.join(root, dir, String(rel));
    const text = fs.readFileSync(file, 'utf8');
    for (const match of text.matchAll(specRe)) {
      checked += 1;
      const target = path.resolve(path.dirname(file), match[2].split('?')[0]);
      if (!fs.existsSync(target)) missing.push(`${path.relative(root, file)} -> ${match[2]}`);
    }
  }
}
if (missing.length) throw new Error(`[import-resolution] ${missing.length} relative import(s) name no file: ${missing.slice(0, 12).join('; ')}`);
console.log(JSON.stringify({ ok: true, section: 'import-resolution', checked }));
}, 'code'],
// ── section coalesced-repaint (2026-12-06) ──
// A render that hands a self-repaint to each pending loader on every pass repainted once per render made so far, and the
// renders doubled with each arrival (ticker deep link: 0.8 → 8.9 s long tasks). src/ui/behaviors/coalesced-repaint.js
// folds those calls into one repaint per tick; the scan (scripts/lib/self-repaint-scan.mjs says what it matches) refuses a
// src/ui render that hands a direct self-repaint to a loader without it.
['coalesced-repaint', async () => {
const { readFileSync, readdirSync } = await import('node:fs');
const { default: path } = await import('node:path');
const { fileURLToPath, pathToFileURL } = await import('node:url');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const fail = (message) => { throw new Error(`[coalesced-repaint] ${message}`); };
const { coalescedRepaint } = await import(pathToFileURL(path.join(root, 'src/ui/behaviors/coalesced-repaint.js')).href);
const { scanSelfRepaint } = await import(pathToFileURL(path.join(root, 'scripts/lib/self-repaint-scan.mjs')).href);
const tick = () => new Promise((resolve) => setTimeout(resolve, 0));
// (a) N calls before the microtask → one run; a later batch runs again; closures of different renders share one mark and
// the newest render's run is the one that paints.
const host = {};
const runs = [];
const first = coalescedRepaint(host, 'k', () => runs.push('old'));
const second = coalescedRepaint(host, 'k', () => runs.push('new'));
for (let i = 0; i < 5; i += 1) { first(); second(); }
if (runs.length) fail('the repaint ran synchronously');
await tick();
if (runs.join() !== 'new') fail(`ten calls from two renders gave runs [${runs}], expected one run of the newest render`);
first();
await tick();
if (runs.join() !== 'new,new') fail(`a call after the microtask did not repaint again: [${runs}]`);
const other = [];
coalescedRepaint(host, 'other', () => other.push(1))();
coalescedRepaint({}, 'k', () => other.push(2))();
second();
await tick();
if (other.join() !== '1,2' || runs.length !== 3) fail('another key or owner shared the queued mark');
// (b) The scan can fail: the pre-fix shapes are found.
const pre = [
  'function renderOverview(doc, root) {\n  const again = () => { if (root.active) renderOverview(doc, root); };\n  requestFiscalHistory(root, again, "overview");\n}',
  'function renderX({ documentRef: doc, root }) {\n  refreshSharedArtifact(root, A).then(({ changed }) => { if (changed) renderX({ documentRef: doc, root }); }).catch(() => {});\n}'
].map((source) => scanSelfRepaint(source).length);
if (pre.some((count) => count !== 1)) fail(`the scan missed a pre-fix shape (hits ${pre})`);
if (scanSelfRepaint('function renderX(root) {\n  const again = coalescedRepaint(root, "x", () => renderX(root));\n  requestY(root, again);\n  button.addEventListener("click", () => renderX(root));\n}').length) fail('the scan flagged the helper or a click handler');
const files = readdirSync(path.join(root, 'src/ui'), { recursive: true }).filter((file) => String(file).endsWith('.js'));
const hits = files.flatMap((file) => scanSelfRepaint(readFileSync(path.join(root, 'src/ui', String(file)), 'utf8')).map((hit) => `src/ui/${String(file).split(path.sep).join('/')}:${hit.line} ${hit.fn} (${hit.kind})`));
if (hits.length) fail(`${hits.length} render(s) hand a self-repaint to a loader without coalescedRepaint: ${hits.join('; ')}`);
console.log(JSON.stringify({ ok: true, section: 'coalesced-repaint', files: files.length }));
}, 'code'],
// ── section facade (was ci-retirement-contract.mjs) ──
// The compatibility facade (AIO_ARCH) exposes exactly the API architecture/retirement-manifest.json lists, within its
// expansion budget, and keeps every approved target entry.
['facade', async () => {
const { readFileSync } = await import('node:fs');
const { default: path } = await import('node:path');
const { fileURLToPath } = await import('node:url');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => readFileSync(path.join(root, file), 'utf8');
const fail = (message) => { throw new Error(`[facade] ${message}`); };
const manifest = JSON.parse(read('architecture/retirement-manifest.json'));
const sameSet = (a, b) => { const left = [...(a || [])].sort(); const right = [...(b || [])].sort(); return left.length === right.length && left.every((value, index) => value === right[index]); };
const facadeSource = read('src/legacy/compatibility-facade.js');
const facadeStart = facadeSource.indexOf('value: Object.freeze({');
const facadeEnd = facadeSource.indexOf('\n     })', facadeStart);
const facadeBlock = facadeStart >= 0 && facadeEnd > facadeStart ? facadeSource.slice(facadeStart, facadeEnd) : '';
const measuredFacadeApi = [...facadeBlock.matchAll(/^\s*,?([A-Za-z_$][\w$]*)\s*:/gm)].map((match) => match[1]).filter((name) => name !== 'value');
if (!measuredFacadeApi.length) fail('the facade API block of src/legacy/compatibility-facade.js was not found');
if (!sameSet(manifest.currentFacadeApi, measuredFacadeApi)) fail(`currentFacadeApi drift: manifest=${manifest.currentFacadeApi?.length || 0}, measured=${measuredFacadeApi.length}`);
if (measuredFacadeApi.length > manifest.facadeExpansionBudget) fail(`facade expanded beyond ${manifest.facadeExpansionBudget}: ${measuredFacadeApi.length}`);
for (const api of manifest.approvedFacadeApi || []) if (!measuredFacadeApi.includes(api)) fail(`target facade API missing from current bridge: ${api}`);
console.log(JSON.stringify({ ok: true, section: 'facade', currentFacadeApi: measuredFacadeApi.length, targetFacadeApi: (manifest.approvedFacadeApi || []).length }));
}, 'code'],
]);
