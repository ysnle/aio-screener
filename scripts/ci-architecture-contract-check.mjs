#!/usr/bin/env node
// Native ESM architecture contract, baseline and vertical slices. v58.86 gate consolidation: the sections below were separate gates until v58.86. They check one subject, so one gate
// runs them in order; every section runs even when an earlier one fails, and the failure names the section.
import { readThemesPageSource } from './lib/themes-page-source.mjs';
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
const executionPlan = read('_context/ARCHITECTURE-REBUILD-EXECUTION-PLAN-2026-07-19.md');
const publicManifest = JSON.parse(read('public-artifact-manifest.json'));
if (!Array.isArray(golden.routes) || golden.routes.length !== 20) fail('golden route count must be 20 (P1321 options retired; v59.64 charts)');
for (const marker of ['## 2. 계층별 현재 상태와 목표', '## 5. 17 route 세부 전환 원장', '## 7. 세션 작업 카드', 'DELETE-LEDGER', 'nativeRendererOwner', '## 9. 전체 재구축 최종 인수 기준']) {
  if (!executionPlan.includes(marker)) fail(`architecture execution plan missing marker: ${marker}`);
}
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
for (const required of golden.requiredEvidenceFields) {
  if (!read('src/data/contracts/evidence.js').includes(required)) fail(`evidence field missing: ${required}`);
}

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
// retry or the temp cleanup; they use scripts/lib/atomic-write.mjs. The three listed files move what another step
// produced (the esbuild stylesheet, record-fix's several ledgers at once, the manager store's staged directory).
{
  const RENAME = /\b(?:renameSync|rename)\(/;
  const MOVES = new Set(['scripts/lib/atomic-write.mjs', 'scripts/build-pages-bundle.mjs', 'scripts/record-fix.mjs', 'scripts/masters-managers-store.mjs']);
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
const dataSource = read('js/aio-data.js');
const coreSource = (read('js/aio-core.js') + String.fromCharCode(10) + read('js/aio-qa-audits.js')) /* P1329: audits live in the QA bundle */;
const uiSource = read('js/aio-ui.js');
// P1133/R620: page-level renderers extracted from index.html's inline block D live in js/aio-pages.js.
const pagesSource = read('js/aio-pages.js');
// P1135/R620 → legacy unification: js/aio-macro-tech.js (inline block B) is retired; the retirement pins that used to
// scan it now scan every remaining legacy runtime file, so a retired writer cannot come back under another file.
const legacyRuntimeSource = ['js/aio-workspace.js', 'js/aio-kr-data.js', 'js/aio-pages.js', 'js/aio-core.js', 'js/aio-data.js', 'js/aio-ui.js', 'src/ui/chat/panel.js'].map(read).join(String.fromCharCode(10));
if (fs.existsSync(path.join(root, 'js/aio-macro-tech.js'))) fail('legacy unification: retired js/aio-macro-tech.js returned');
// P1136/R620: the user-state/workspace layer extracted from inline block A lives in js/aio-workspace.js.
const workspaceSource = read('js/aio-workspace.js');
const marketPageContractSource = read('src/ui/pages/market.js');
const indexSource = read('index.html');
// P1426: the transmission lens left with the 거시 rebuild; the macro read must still keep a real zero.
// v59.46: checked by behaviour, not by the text of a local copy — macro-read uses the shared reader, which keeps 0 and
// reads ''/null/false as missing.
const { readNumber: sharedReadNumber } = await import('../src/domain/shared/number.js');
const macroReadKeepsZero = /readNumber as finite/.test(read('src/domain/macro/macro-read.js')) && sharedReadNumber(0) === 0 && sharedReadNumber('0') === 0
  && sharedReadNumber('') === null && sharedReadNumber(null) === null && sharedReadNumber(false) === null;
if (marketPageContractSource.includes('number === 0 ? null') || !macroReadKeepsZero || read('index.html').includes('id="macro-transmission-lens"')) {
  fail('macro read must preserve finite zero observations and the retired transmission lens must stay off the page');
}
// v57.76: the home news ticker-suppression pin (hMacroTopics) left with the retired home news list (v57.79: the renderHomeFeed stub is gone).
// P1132/R619: the deep-chart teardown moved from index.html's inline block F into js/aio-ui.js,
// so the disconnect half of the lifecycle is asserted there; the registration half stays in core.
// P1753: the deep technical chart (and its ResizeObserver lifecycle) was retired with the dead deep-analysis fold;
// neither half of that lifecycle may return without a sink.
if (coreSource.includes('mc.__aioResizeObserver = deepChartObserver') || coreSource.includes('window._renderDeepChart') || uiSource.includes('function _daDestroyCharts(')) {
  fail('retired deep technical chart renderer/teardown returned (P1753)');
}
const sentimentPageSource = read('src/ui/pages/sentiment.js');
const guidePageSource = read('src/ui/pages/guide.js');
const newsPageSource = read('src/ui/pages/news.js');
const marketPageSource = read('src/ui/pages/market.js');
const entityPageSource = read('src/ui/pages/entity.js');
const portfolioPageSource = read('src/ui/pages/portfolio.js');
const analysisPageSource = read('src/ui/pages/analysis.js');
const themesPageSource = readThemesPageSource(); // v59.70: the page is split under src/ui/pages/themes/
if (!bootstrapSource.includes('const ingestSentiment') || !bootstrapSource.includes('ingestSentiment,')) fail('sentiment canonical ingest gateway missing');
if (!dataSource.includes('AIO_ARCH.ingestSentiment')) fail('legacy sentiment producer gateway notification missing');
if (!bootstrapSource.includes('createRuntimeReaders') || /create[A-Za-z]+Provider\(\{\s*read:\s*legacy\.read/.test(bootstrapSource)) fail('native route providers must use data-layer runtime readers rather than legacy.read projections');
if (!read('src/ui/components/fundamental-search.js').includes("'aio:entityChanged'") /* v59.12: the 재무 공시 search moved from src/ui/chat/panel.js */ || !bootstrapSource.includes("legacy.on('aio:entityChanged', syncEntity.sync)")) fail('fundamental ticker selection must invalidate the native entity projection before optional provider work');
if (burnDown.retiredDataShowPageMonkeyPatch && (/const originalShowPage\s*=\s*window\.showPage/.test(dataSource) || /window\.showPage\s*=\s*function\s*\(pageId/.test(dataSource))) {
  fail('retired aio-data showPage monkey patch returned');
}
if (burnDown.retiredSentimentLegacyInitHook && !/'sentiment':\s*\{[^\n]*init:\s*null/.test(coreSource)) {
  fail('sentiment legacy PAGES init hook returned');
}
if (burnDown.retiredSentimentLegacyBadgeWriter && /badge\.textContent\s*=\s*'심리:/.test(uiSource)) {
  fail('sentiment legacy badge writer returned');
}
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
// R352/F-01 ratchet: legacy symbols that must be absent are declared once in route-owners.json
// (the single ownership source of truth) and enforced for every renderer-native route here,
// instead of a hardcoded per-route array that can silently drift out of sync (F-02).
for (const [route, symbols] of Object.entries(routeOwners.legacySymbolsMustBeAbsent || {})) {
  for (const symbol of symbols) {
    if (aggregate.includes(symbol)) fail(`retired legacy symbol returned for native renderer route ${route}: ${symbol}`);
  }
}
for (const [route, symbols] of Object.entries(routeOwners.retiredLegacySymbolsMustBeAbsent || {})) {
  for (const symbol of symbols) {
    if (aggregate.includes(symbol)) fail(`retired legacy symbol returned for derived route ${route}: ${symbol}`);
  }
}
for (const [route, patterns] of Object.entries(routeOwners.legacySymbolPatternsMustBeAbsent || {})) {
  for (const pattern of patterns) {
    if (new RegExp(pattern).test(aggregate)) fail(`retired legacy pattern returned for native renderer route ${route}: ${pattern}`);
  }
}
for (const marker of ['createResourceBag', "dataset.aioArchitectureRenderer = 'native'", 'renderSentiment']) {
  if (!sentimentPageSource.includes(marker)) fail(`native sentiment renderer marker missing: ${marker}`);
}
for (const [name, source, markers] of [
  ['guide', guidePageSource, ['createResourceBag', "dataset.aioArchitectureRenderer = 'native'", 'findGuideMatches']] // v59.70: the guide's matches feed the command search
]) {
  for (const marker of markers) if (!source.includes(marker)) fail(`native ${name} renderer marker missing: ${marker}`);
}
// P770: news.js owns the primary market-news and briefing feed renderers; secondary AI digest
// content remains a compatibility/narrative boundary.
// v59.48: the rendered markers (#page-market-news aioArchitectureRenderer, #live-news-feed aioNewsRenderer, #page-briefing
// aioBriefingRenderer 'native-read', #page-macro/#page-fxbond/#page-breadth renderer markers, #home-fg-score
// aioHomeFearGreedRenderer) are asserted in the live DOM by scripts/ci-architecture-browser-check.mjs.
// P1399: since P1389 the briefing is a connected read owned by components/briefing-read.js (the
// news screen owns the article feed); news.js routes to it and the retired feed helpers stay gone.
{
  if (!newsPageSource.includes("import { renderBriefingRead } from '../components/briefing-read.js'") || !newsPageSource.includes('renderBriefingRead({ documentRef, root, store })')) fail('news.js must route the briefing to the native briefing read owner');
  for (const retired of ['appendBriefingNews', 'getBriefingWindow']) if (newsPageSource.includes(retired)) fail(`news.js retired briefing feed helper returned: ${retired}`);
  // P1411: the hidden legacy digest (and its page-shown / live-quote hooks) must not come back.
  if (/_aioRenderBriefingDigest\s*=|briefing-digest'/.test(coreSource + dataSource)) fail('legacy briefing digest renderer returned');
}
if (newsPageSource.includes('renderStories')) fail('news.js content-rendering helper (renderStories) returned after RM-01 removed it');
{ // v59.42: news selection moved to src/domain/news/selection.js — checked by behaviour, not source text.
  const { normalizeNewsItem, NEWS_SURFACE_CONTRACTS } = await import(pathToFileURL(path.join(root, 'src/domain/news/selection.js')));
  const nowMs = Date.parse('2026-10-27T00:00:00Z');
  const row = (desc) => normalizeNewsItem('briefing', { title: 'Fed holds rates', source: 'Reuters', tier: 1, desc, pubDate: new Date(nowMs - 3600000).toISOString() }, NEWS_SURFACE_CONTRACTS.briefing, nowMs, null);
  const bare = row(''), full = row('The statement kept the policy range and signalled patience on further cuts.');
  if (bare.contentDepth !== 'headline-only' || bare.verificationStatus !== 'headline-only' || bare.eligibleForAi || full.contentDepth !== 'summary' || full.verificationStatus !== 'verified-current' || !full.eligibleForAi) fail('headline-only news must remain outside verified/AI evidence');
}
for (const marker of ['isNewsAnalysisEligible', 'isNewsHeadlineOnly(item)', "label: '본문 없음'"]) { // P1672: the '본문/검증 필요' risk copy left with the sentiment strip
  if (!newsPageSource.includes(marker)) fail(`native news evidence-depth boundary missing: ${marker}`);
}
// P1425: the 거시 hub is two native boards (src/ui/components/macro-board.js). The fixed-threshold
// sinks they replaced (storyline, regime pill, thermometer, risk pill, 4-axis verdict, carry score,
// curve bands) and their legacy writers stay retired. Live-quote and KR snapshot cells on the macro
// page keep the native-element fence below.
if (!marketPageSource.includes('renderMacroBoard') || !marketPageSource.includes('renderRatesFxBoard') || !marketPageSource.includes('renderLiveQuotes') || !marketPageSource.includes('renderSnapshotMetrics')) fail('P1425 market.js must render the 거시 boards natively');
{
  const macroBoardSource = read('src/ui/components/macro-board.js');
  for (const marker of ["getElementById('macro-board')", "getElementById('rates-yields')", "getElementById('rates-fx-grid')", 'buildMacroBoard', 'buildRatesFx', 'aioMacroBoardRenderer', 'aioRatesBoardRenderer']) {
    if (!macroBoardSource.includes(marker)) fail(`P1425 거시 board marker missing: ${marker}`);
  }
  const shell = read('index.html');
  // P1426: regime, impact axes, transmission chain and oil/gold charts on 거시 경제; impact axes on 금리 · 환율.
  // P1427: visual layer — threshold gauges on the deciding variable, the regime map and the traffic-light tiles.
  // v59.55 (C4): the gauge moved to its own module (gauge-bar.js) shared with the 공포·탐욕 band and the earnings breadth.
  const gaugeSource = read('src/ui/components/gauge-bar.js');
  for (const marker of ['export function gaugeBar', 'function bandOf', 'function quadrantChart', 'macro-gauge-note']) {
    if (!macroBoardSource.includes(marker) && !gaugeSource.includes(marker)) fail(`P1427 거시 visual marker missing: ${marker}`);
  }
  // v60.18: the credit gauge takes the one HY observation the 시장 상태 axis read (hyObs), not the macro snapshot.
  if (!read('src/domain/macro/macro-read.js').includes('function sharedGauges({ rateFx, regime, hyObs })')) fail('P1427 shared gauges must follow the deciding variable');
  // v58.31: the read is the shared interpretation's macroRead stage (scripts/ci-interpretation-boundary-check.mjs).
  for (const marker of ['macroRead: read', 'readMarketRegime', "getElementById('macro-chain')", "getElementById('rates-axes')", "getElementById('macro-commodities')"]) {
    if (!macroBoardSource.includes(marker)) fail(`P1426 거시 read marker missing: ${marker}`);
  }
  // The chapter heads list in #macro-axes is read in the browser (ci-architecture-browser-check headRows).
  for (const id of ['macro-board', 'macro-regime', 'macro-axes', 'macro-chain', 'macro-commodities', 'rates-axes', 'rates-yields', 'rates-curve', 'rates-spreads', 'rates-levels', 'rates-fx-grid']) {
    if (!shell.includes(`id="${id}"`)) fail(`P1425 거시 board host missing: ${id}`);
  }
  for (const retired of ['macro-storyline', 'macro-regime-pill', 'thermometer-fill', 'yieldCurveChart', 'fxbond-risk-pill', 'cam-verdict-text', 'carry-score-bar', 'yc-inversion-badge', 'macro-scenario-sum', 'carry-unwind-risk', 'fred-charts-grid']) {
    if (shell.includes(`id="${retired}"`)) fail(`P1425 retired 거시 node returned: ${retired}`);
  }
  for (const retired of ['function generateMacroStoryline', 'function computeEconomicTemperature', 'function updateMacroRegimePill', 'function renderYieldCurve', 'function renderEconCalendar']) {
    if (legacyRuntimeSource.includes(retired)) fail(`P1425 retired legacy 거시 writer returned: ${retired}`);
  }
  if (pagesSource.includes('function updateFxBondPage') || pagesSource.includes('function updateCrossAssetMatrix') || dataSource.includes('function _aioRenderCarryUnwindRisk') || dataSource.includes('function _renderFredCharts')) fail('P1425 retired legacy FX/bond writer returned');
}
if (!dataSource.includes('function _aioIsNativeMacroElement') || !dataSource.includes('_aioIsNativeMacroElement(el)') || !dataSource.includes('function _aioIsNativeFxbondElement')) fail('legacy macro/fxbond native-element writer fence missing');
// P1133/R620 → v57.77: the legacy [data-snap] writer (updateRiskMonitor, incl. its fxbond MOVE fence) raced
// renderSnapshotMetrics in src/ui/pages/market.js and was deleted; the native renderer owns those sinks.
if (/function\s+updateRiskMonitor\s*\(|updateRiskMonitor\s*\(\s*\)/.test(pagesSource)) fail('v57.77 retired legacy [data-snap] writer updateRiskMonitor returned'); // text-pin-ok: retirement absence
// v57.60: the legacy breadth writers (updateBreadthBars/initBreadthPage/updateMcClellanUI/_aioBreadthCanvasRender) and their fence helper were deleted.
if (/_aioIsNativeBreadthElement|function\s+(?:updateBreadthBars|initBreadthPage|updateMcClellanUI|calcMcClellan)\s*\(|_aioBreadthCanvasRender|bpChartInstances/.test(dataSource + uiSource + coreSource + pagesSource)) fail('v57.60 retired legacy breadth writer or fence returned');
if (!read('src/domain/macro/treasury-curve.js').includes("TREASURY_CURVE_SPREAD_VERSION = 'treasury-curve-spread.v2'")) fail('Treasury curve v2 domain contract missing');
// P817 → v57.76: the 요약 tab's text-only 최근 3봉 형태 section (candle symbol label, pattern text, _aioDetectTickerPattern)
// was deleted; entity.js keeps only the stock-subject hand-off, and no writer of the retired ids may return.
for (const marker of ['renderTickerSecondarySymbols', 'setStockSubject({ root, documentRef, symbol: state.id']) {
  if (!entityPageSource.includes(marker)) fail(`native ticker subject hand-off marker missing: ${marker}`);
}
if (/['"](?:ticker-candle-symbol|ticker-entry-symbol|realtime-pattern-indicator|ticker-candle-section)['"]|_aioDetectTickerPattern\s*=/.test(entityPageSource + coreSource + read('index.html'))) fail('v57.76 retired 요약 최근 3봉 형태 section or its writer returned'); // text-pin-ok: retirement absence
// v57.76: the 차트 tab keeps 시장 상태 요약 + the stock chart + its evidence panel. The market-level SPY copies (price position,
// indicator card, MA order, multi-timeframe, pattern signals, indicator strips, TradingView fold), the institutional brief,
// the how-to setup/term cards, the KR 건강 점수 slot and the tab's own ticker form must not return, nor their writers.
{
  // Retirement-absence pins: a removed block or writer coming back is exactly what this guards; the 차트 tab's live surfaces
  // (시장 상태 요약 via route-owners surface-exists, the stock chart install via the architecture browser check) are tested elsewhere.
  // Owner 2026-11-19: the 차트 tab's chart moved to 기술적 분석 (#page-charts); both sections are pinned.
  const html = read('index.html');
  const technicalPage = html.slice(html.indexOf('id="page-technical"'), html.indexOf('id="page-macro"')) + html.slice(html.indexOf('id="page-charts"'), html.indexOf('<!-- fix: page-charts outer close -->'));
  const retiredTechnicalIds = ['vis-technical', 'tech-indicators-live', 'tech-rsi-val', 'ws-analysis', 'ind-pressure-fill', 'tv-chart-technical', 'tv-tech-ohlc', 'tv-widget-technical', 'institutional-technical-brief', 'tech-brief-symbol', 'mtf-analysis', 'pattern-signals', 'kr-health-val', 'kr-health-label', 'kr-health-foreign-streak', 'stock-chart-form', 'stock-chart-input'];
  const returnedIds = retiredTechnicalIds.filter((id) => technicalPage.includes(`id="${id}"`)); // text-pin-ok: retirement absence pin (v57.76)
  if (returnedIds.length || /12가지 매매 셋업|기술 분석 핵심 용어/.test(technicalPage)) fail(`v57.76 retired 차트 tab block returned: ${returnedIds.join(', ') || 'how-to/score text'}`); // text-pin-ok: retirement absence pin (v57.76)
  if (/function\s+(?:updateTechIndicators|updatePatternSignals|applyTechIndicators|runInstitutionalTechnicalBrief|renderTechnicalBrief|_aioSyncTvOhlcFallback)\s*\(|updateWeinsteinStage\s*=|updateMTF\s*=|function _buildPrice|getElementById\('kr-health-(?:val|label)'\)/.test(legacyRuntimeSource + uiSource + dataSource + coreSource)) fail('v57.76 retired 차트 tab writer returned'); // text-pin-ok: retirement absence pin (v57.76)
}
// P818: themes.js owns the derived detail-panel display/current-theme marker after
// the compatibility event; inline selection/close helpers retain only compatibility
// selection/event behavior and must not write the panel DOM.
for (const marker of ['theme-detail-panel', 'aioThemeDetailPanelRenderer', 'onThemeDetailShown', 'onThemeDetailClosed']) {
  if (!themesPageSource.includes(marker)) fail(`native theme detail panel marker missing: ${marker}`);
}
const indexHtmlSource = read('index.html');
// P1129/R619: the end boundary was the retired deep-analysis writer; that dead block was
// deleted, so the slice now ends at the next real function. A removed symbol must not
// silently turn a slice boundary into -1 (which would widen the slice to the whole file
// and quietly weaken the assertions below).
// P1133/R620: showThemeDetail/closeThemeDetail/showSubThemeDetail moved with block D to js/aio-pages.js.
const showThemeDetailSource = pagesSource.slice(pagesSource.indexOf('function showThemeDetail'), pagesSource.indexOf('function closeThemeDetail'));
const closeThemeDetailSource = pagesSource.slice(pagesSource.indexOf('function closeThemeDetail'), pagesSource.indexOf('var SUB_THEMES')); // v58.76: showSubThemeDetail retired
if (showThemeDetailSource.includes("container.style.display = 'block'") || showThemeDetailSource.includes("container.dataset.currentTheme = themeId") || closeThemeDetailSource.includes("p.style.display = 'none'")) fail('legacy theme detail panel writer returned after P818 cutover');
if (!showThemeDetailSource.includes('themesPageActive') || !showThemeDetailSource.includes("window.showPage('theme-detail')")) fail('ticker-to-theme detail bridge does not route when the owning themes page is inactive');
if (!coreSource.includes('nativeThemeDetailMounted') || !themesPageSource.includes('pendingThemeId') || !themesPageSource.includes('queueMicrotask(() => requestThemeDetail(pendingThemeId))')) fail('theme-detail lazy-mount pending handoff contract missing');
for (const marker of ['THEME_MEMBERSHIP_POLICY', 'membershipPolicy']) {
  // P1133/R620: the theme-membership provenance markers moved with block D into js/aio-pages.js.
  if (!(indexHtmlSource.includes(marker) || themesPageSource.includes(marker) || pagesSource.includes(marker))) fail(`theme membership provenance marker missing: ${marker}`);
}
// v59.51 (content audit): the visible provenance line ('구성 기준일 미검증' beside the number) left the theme detail face (sources
// off screen); the membership policy still normalizes as REFERENCE with an as-of-unverified default, so the provenance stays in data.
if (!/sourceKind \|\| 'REFERENCE'/.test(read('src/data/normalize/themes.js')) || !/status \|\| 'as-of-unverified'/.test(read('src/data/normalize/themes.js'))) fail('v59.51 (content audit): theme membership provenance must normalize as REFERENCE with an as-of-unverified default');
// P803: market.js owns the bounded breadth signal label from the normalized advance ratio.
// The legacy updateBreadthUI writer (breadth-advance-ratio / RSP-SPY breadth-signal-val / breadth-source)
// was retired with its sinks; it must not come back to write over the native breadth route.
if (!marketPageSource.includes('breadth-signal-val') || !marketPageSource.includes('aioBreadthSignalRenderer')) fail('native breadth signal renderer marker missing');
if (/function updateBreadthUI\b|updateBreadthUI\(/.test(dataSource) || dataSource.includes("querySelector('[id=\"breadth-signal-val\"]')")) fail('retired legacy breadth KPI writer (updateBreadthUI) returned');
// P777/P778/P779: entity.js owns the ticker hero, bounded options replacement metrics, and the
// bounded fundamental SEC source-status surface. Fundamental report and ticker secondary surfaces
// stay legacy until their own packets.
for (const marker of ['renderTickerHero', "route === 'ticker'", "routeNode.dataset.aioArchitectureRenderer = 'native'"]) {
  if (!entityPageSource.includes(marker)) fail(`native ticker hero renderer marker missing: ${marker}`);
}
// P1321: the options route is fully retired — no native renderer, DOM sinks, or route entry may return.
for (const marker of ['renderOptions', "route === 'options'", 'opt-vix-val-secondary']) {
  if (entityPageSource.includes(marker) || indexHtmlSource.includes(marker)) fail(`retired options surface returned: ${marker}`);
}
for (const marker of ['renderFundamentalStatus', "route === 'fundamental'", 'fund-data-status', 'data-source-kind']) {
  if (!entityPageSource.includes(marker)) fail(`native fundamental status renderer marker missing: ${marker}`);
}
// P815: the bounded SEC-derived fundamental summary is native; the former inline
// aggregate report entry point is inert and must not reacquire the surface.
// v58.76: the developer-only SEC 연간 재무 스캔 (summary line + watchlist cards) is retired; R705 below fails any writer that returns.
if (pagesSource.includes("document.getElementById('fund-analysis-text')") || pagesSource.includes('_generateFundamentalAnalysis(FUND_FALLBACK')) fail('legacy fundamental summary writer returned after P815 cutover');
if (/\b(?:FUND_FALLBACK|buildFundCard|initFundamentalCards)\b/.test(pagesSource)) fail('legacy hardcoded fundamental watchlist writer returned');
if (/function\s+fundamentalCardClick\s*\(/.test(pagesSource)) fail('legacy fundamental card provider-search delegate returned');
// P819 -> v58.20: the breadth diagnostic signal/text elements are no longer rendered (no id is created anywhere), so
// their teardown and reorder code went with them; the ids must not come back as lookups of nothing.
for (const marker of ['breadth-diag-signal', 'breadth-diag-text', 'aioBreadthDiagnosticRenderer']) {
  if (marketPageSource.includes(marker)) fail(`v58.20 retired breadth diagnostic lookup returned in market.js: ${marker}`);
}
if (/aioBreadthDiagnosticRenderer/.test(uiSource)) fail('v57.60 retired legacy breadth diagnostic writer returned');
// P1010 completes P820: one native owner for score and label.
// v59.48: the native home Fear & Greed owner (store sentiment -> #home-fg-score/#home-fg-label) is mounted and checked by
// scripts/ci-desktop-continuity-check.mjs; its live marker by scripts/ci-architecture-browser-check.mjs.
if (dataSource.includes('[id="home-fg-score"]') || dataSource.includes("getElementById('home-fg-label')")) fail('retired home Fear & Greed writer returned');
// P821: the home quality card must not reuse tradingScore under a different label. Native
// owns the complete card and displays a fail-closed state until canonical quality inputs exist.
// v57.79: the card left index.html (v57.50 I16), so its native writer is an orphan and is removed too (R705).
for (const marker of ['renderHomeQuality', 'home-quality-meter', 'aioHomeQualityRenderer']) { // text-pin-ok: retirement absence
  if (analysisPageSource.includes(marker)) fail(`retired home quality writer returned: ${marker}`);
}
if (dataSource.includes('home-quality-meter') || dataSource.includes('home-quality-score') || dataSource.includes('home-quality-label')) fail('legacy home quality writer returned after P821 cutover');
// P822 -> P1420/P1670: the technical candle canvases, title and meta left the page (the stock chart
// component owns price history now), so neither side may keep a writer for them.
for (const marker of ['renderTechnicalCandleMeta', 'renderTechnicalCharts', 'tech-candle-title', 'tech-candle-meta', 'tech-candle-chart']) {
  if (analysisPageSource.includes(marker)) fail(`retired technical candle writer returned in analysis.js: ${marker}`);
}
if (legacyRuntimeSource.includes('function loadTechCandleChart')) fail('retired legacy technical candle loader returned');
// P1670: writers, timers and controls whose sinks left the page stay retired (they ran on every
// signal visit / quote tick or every 5-45s and painted nothing; one button did nothing).
{
  const legacyJs = ['js/aio-core.js', 'js/aio-data.js', 'js/aio-pages.js', 'js/aio-ui.js'].map(read).join('\n');
  const retired = ['getExecutionWindowScore', 'drawScoreGauge', 'drawPortfolioDonut', 'renderScoreBars', 'updateBottomProcess', 'updateExitTriggers', 'updateSectorHeatmap',
    '_aioRenderSignalRegime', '_aioRenderSignalScenario', '_aioRenderBriefingMarketAnalysis', '_aioRenderFreshness', '_aioRefreshFreshness', '_aioTickerSubmit',
    '_aioRenderGxLFrame', 'refreshSignal', '_applyRiskMonitorFallbacks', 'updateRallyQualityVerdict', 'checkPriceAlerts', 'renderPriceAlerts', 'removePriceAlert']
    .filter((name) => new RegExp(`(?:function\\s+${name}\\s*\\(|window\\.${name}\\s*=)`).test(legacyJs));
  if (retired.length) fail(`P1670 retired legacy writer returned: ${retired.join(', ')}`);
  if (/aio_price_alerts|data-action="_aioRefreshFreshness"/.test(legacyJs + indexHtmlSource)) fail('P1670 ghost price alerts or the no-op freshness button returned');
  // P1672: writers whose sinks were retired but which gates used to pin as presence markers.
  const pinnedRetired = ['updateEntryChecklist', '_aioRenderBreadthConsensus', '_aioSyncBreadth50Readout', 'generateDynamicBriefing', 'renderOfficialFutureCalendar', 'updateSRLevels']
    .filter((name) => new RegExp(`(?:function\\s+${name}\\s*\\(|window\\.${name}\\s*=)`).test(legacyRuntimeSource));
  if (pinnedRetired.length) fail(`P1672 retired legacy writer returned: ${pinnedRetired.join(', ')}`);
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
    // v59.51 (content audit): the theme detail face/fold slots are built by a local make(tag, className, id) helper.
    { ids: ['theme-detail-reading', 'theme-detail-native-why', 'theme-detail-native-criteria', 'theme-detail-native-criteria-table'], file: 'src/ui/pages/themes/detail.js', proof: /const make = \(tag, className, id = null\) => \{[\s\S]{0,200}?node\.id = id;[\s\S]*?make\('ul', 'thp-reading', 'theme-detail-reading'\)/, reason: 'renderThemeDetailSummary make(tag, className, id) assigns node.id from its third argument' },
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
  const legacyAll = productionJs.map((file) => sourceOf.get(file)).join('\n');
  const returned = [/window\.AIO_SCENARIO_REGISTRY\s*=/, /window\.AIO_SCORE_SCALES\s*=/, /getScenarioFreshnessAudit\s*=/, /function\s+renderHomeFeed\s*\(/, /getElementById\(\s*['"]chat-home(?:-inp|-btn)?['"]/] // text-pin-ok: retirement absence
    .filter((pattern) => pattern.test(legacyAll)).map(String);
  if (returned.length) fail(`v57.79 retired stub returned: ${returned.join(', ')}`);
}
// P1669: the chat "차트 자세히 보기" card goes through the one technical bridge, so the visible
// chart follows the ticker instead of only the hidden legacy deep-analysis input.
if (/window\._aioShowTechnicalChart\s*=/.test(read('js/aio-core.js'))) fail('v58.20 the retired chat chart card handler (_aioShowTechnicalChart, P1669) must not return; chart navigation uses _aioOpenTechnicalAnalysis');
// P1668: boot and broadcast refreshes leave the SEC fundamentals projection to its two consumer routes.
{
  const boot = read('src/app/bootstrap.js');
  if ((boot.match(/syncEntityForConsumers\(\)/g) || []).length < 3 || /\(\) => syncEntity\.sync\(\),/.test(boot) || !boot.includes("onCurrentRouteShown(new Set(['ticker', 'fundamental']), syncEntityOnDemand")) fail('P1668 entity fundamentals must load only for the ticker/fundamental routes');
}
const technicalHtmlSource = read('index.html');
if (technicalHtmlSource.includes("titleEl.textContent = symbol + ' 일봉 캔들 · 이동평균'") || technicalHtmlSource.includes("metaEl.textContent = '수신 중…'") || technicalHtmlSource.includes("metaEl.textContent = last.time + ' 종가 '")) fail('legacy technical candle metadata writer returned after P822 cutover');
for (const marker of ['renderPortfolioStatus', 'pf-analysis-status', "page.dataset.aioArchitectureRenderer = 'native'"]) {
  if (!portfolioPageSource.includes(marker)) fail(`native portfolio status renderer marker missing: ${marker}`);
}
// P810: portfolio.js owns only the bounded total-value/P&L hero sinks; the legacy summary
// calculator remains active for the other portfolio cards and must not overwrite these ids.
for (const marker of ['renderPortfolioHero', 'pf-total-value', 'pf-total-pnl', 'aioPortfolioHeroRenderer']) {
  if (!portfolioPageSource.includes(marker)) fail(`native portfolio hero renderer marker missing: ${marker}`);
}
if (read('index.html').includes("document.getElementById('pf-total-value')") || read('index.html').includes("document.getElementById('pf-total-pnl')")) fail('legacy portfolio hero writer returned after P810 cutover');
// P1399: since P1395 the 시장 폭 screen is the trend board in components/breadth-board.js — one
// date-aligned chart per participation measure on the S&P 500 close basis. The five Chart.js
// canvases and their native history-chart lifecycle (P827/P1033) are retired and must not return.
if (routeOwners.routes?.breadth?.chartOwner !== 'native' || (routeOwners.routes?.breadth?.contestedIds || []).length) fail('breadth chart ownership remains contested');
{
  const breadthBoardSource = read('src/ui/components/breadth-board.js');
  if (!marketPageSource.includes("if (route === 'breadth') renderBreadthBoard({ documentRef, root });")) fail('market.js must route breadth to the native breadth board');
  for (const marker of ["page.dataset.aioBreadthBoardRenderer = 'native'", 'buildCloseSeries(history, field, { through })', 'breadthRange(cards)']) {
    if (!breadthBoardSource.includes(marker)) fail(`breadth board contract missing: ${marker}`);
  }
  for (const retired of ['bp-price-chart', 'bp-ad-ratio-chart', 'bp-5ma-chart', 'bp-20ma-chart', 'bp-50ma-chart']) {
    if (read('index.html').includes(`id="${retired}"`)) fail(`retired breadth canvas returned: ${retired}`);
  }
}
// P828 → P1425: the fxbond route draws its curve and trend charts as native SVG in the 금리 · 환율 board.
if (routeOwners.routes?.fxbond?.chartOwner !== 'native' || (routeOwners.routes?.fxbond?.contestedIds || []).length) fail('fxbond chart ownership remains contested');
// P829: entity.js owns extended-session and portfolio P&L hero sinks; v59.02 deleted the fenced legacy fallbacks.
for (const marker of ['renderTickerActivity', 'ticker-hero-ext', 'ticker-hero-pnl', 'ticker-hero-value', 'aioTickerExtensionRenderer', 'aioTickerPnlRenderer']) {
  if (!entityPageSource.includes(marker)) fail(`native ticker activity marker missing: ${marker}`);
}
if (coreSource.includes('aioTickerPnlRenderer') || dataSource.includes('aioTickerExtensionRenderer')) fail('v59.02 the fenced legacy ticker P&L/after-hours writers stay deleted');
// P834/LC-18/LC-27: the legacy Stooq/Chart.js ticker chart and generic tab dispatchers stay removed. 2026-11-19: the
// 종목 overview draws no price chart (기술적 분석 owns it); its segment bars and figures are native.
if (routeOwners.routes?.ticker?.chartOwner !== 'native'
  || uiSource.includes('function loadTickerChart')
  || dataSource.includes('function switchTab')) fail('native ticker tab/range/chart ownership boundary missing');
// P832: entity.js owns a bounded SEC annual-fact report from one pure model. The broader
// multi-source report/charts/AI narrative remain legacy boundaries until independently cut over.
for (const marker of ['deriveSecReport', 'renderFundamentalReport', 'fund-native-sec-report', 'fund-native-sec-grid', 'aioSecReportRenderer']) {
  if (!entityPageSource.includes(marker) && !indexHtmlSource.includes(marker)) fail(`native SEC report marker missing: ${marker}`);
}
if (!read('src/domain/fundamental/sec-report.js').includes('SEC_REPORT_MODEL_VERSION')) fail('SEC report model missing');
// P830: the Vault-backed nine-column portfolio table is native; legacy renderPortfolio may
// continue updating adjacent risk/summary surfaces but must skip the native tbody.
for (const marker of ['renderPortfolioTable', 'pf-positions-tbody', 'aioPortfolioTableRenderer']) {
  if (!portfolioPageSource.includes(marker)) fail(`native portfolio table marker missing: ${marker}`);
}
// P1136/R620: the legacy portfolio table and its change event moved with block A to js/aio-workspace.js.
// P1280/E0: the compatibility facade must delegate the Vault mapping to the single runtime
// reader — a second facade mapping re-introduces the dropped-field drift (targetWeight, currency).
{
  const facadePortfolioSource = read('src/legacy/compatibility-facade.js');
  if (!workspaceSource.includes('_nativePortfolioTable') || !workspaceSource.includes('aio:portfolioChanged')) fail('legacy portfolio table/Vault boundary missing');
  if (!facadePortfolioSource.includes('createRuntimeReaders') || !/function readPortfolio\(root\)/.test(facadePortfolioSource)) fail('P1280: the facade portfolio reader must delegate to the single runtime reader');
  if (facadePortfolioSource.includes('legacy-vault+live-quote') || facadePortfolioSource.includes('getPortfolioState')) fail('P1280: the facade must not keep a second Vault mapping or a dead state branch');
}
// W02/P1143: portfolio hero/status read one valuation — locked/failed never show
// $0, cash-only shows total=cash, partial withholds totals with n/m state.
for (const marker of ['valuationState', 'cash-only', 'data-valuation-state']) {
  if (!portfolioPageSource.includes(marker)) fail(`W02/P1143 native portfolio valuation marker missing: ${marker}`);
}
if (!read('src/domain/portfolio/surface.js').includes('PORTFOLIO_VALUATION_STATES')) fail('W02/P1143 portfolio valuation states missing');
// v59.51 (content audit): the sector allocation card (#pf-sector-breakdown) left the page; the surface markers that remain are pinned.
for (const marker of ['derivePortfolioSurface', 'renderPortfolioSurface', 'pf-holding-count', 'aioPortfolioSurfaceRenderer']) {
  if (!portfolioPageSource.includes(marker)) fail(`native portfolio surface marker missing: ${marker}`);
}
if (!read('src/domain/portfolio/surface.js').includes('PORTFOLIO_SURFACE_MODEL_VERSION')) fail('portfolio surface model missing');
// P1133/R620: the P831 sector-allocation fence moved with block D into js/aio-pages.js; the two
// absence checks stay on index.html because they guard the shell against reintroduction.
// P1136/R620: broaden the reintroduction guard to the workspace module that now owns the legacy
// portfolio writers — pinned to the shell alone it would have gone vacuous.
if ((indexHtmlSource + workspaceSource).includes("document.getElementById('pf-holding-count')") || (indexHtmlSource + workspaceSource).includes("document.getElementById('pf-sector-breakdown')")) fail('legacy portfolio surface writer retirement missing');
// P1130/R619: the options renderer moved from index.html's inline block E into js/aio-ui.js, so the
// fence is now consulted there. The marker's owner must move with it — an assertion pinned to the old
// file would either fail loudly (as this one did) or, worse, keep passing against a stale copy.
if (!dataSource.includes('function _aioIsNativeMacroElement') || dataSource.includes('#page-options') || coreSource.includes('#page-options') || uiSource.includes('#page-options')) fail('P1321 retired options fence must not return; macro native-element fence must remain');
// P835: portfolio position allocation chart lifecycle was native from normalized holding values.
// v59.51 (content audit): the position donut was retired from 포트폴리오 — no native donut renderer, no canvas, and the
// legacy drawPositionDonut (js/aio-pages.js) was deleted; pin that none comes back.
if (portfolioPageSource.includes('renderPortfolioChart') || /id="pf-position-donut"/.test(indexHtmlSource) || /function\s+drawPositionDonut\s*\(/.test(pagesSource) || (routeOwners.domWriterIntersectionAllowlist || []).includes('pf-position-donut')) fail('v59.51 (content audit): the retired portfolio position donut (renderPortfolioChart / #pf-position-donut / drawPositionDonut) must not return');
// P785 → legacy unification (audit 2026-10-17 follow-up): the 0-100 market-health grade (A+~F) is retired end to end.
// No model, no facade entry, no legacy wrapper; the ticker decision gate reads the 시장 상태 regime's sufficiency.
if (fs.existsSync(path.join(root, 'src/domain/market/health.js'))) fail('retired market-health model returned (src/domain/market/health.js)');
if (/computeMarketHealth/.test(legacyRuntimeSource + bootstrapSource + read('src/legacy/compatibility-facade.js') + read('src/data/runtime-readers.js'))) fail('retired computeMarketHealth returned to a runtime source');
if (!/_aioMarketRegimeSummary\(\)[\s\S]{0,600}_tickerGateRegime\.sufficient !== true/.test(read('js/aio-core.js')) || !/sufficient: regime\.sufficient === true/.test(bootstrapSource)) fail('ticker decision gate must read the 시장 상태 regime sufficiency');
// P1420: the 0-100 health score must not return. Owner 2026-11-19: the 차트 tab — and with it its one-line 시장 상태
// summary — is retired (`technical` is a derived view of 기술적 분석); the summary's writer must not come back to the
// analysis slice, and the shell must stay empty.
for (const retired of ['renderTechnicalHealth', "page.dataset.aioTechnicalRenderer = 'native'", "getElementById('tech-regime-"]) { // text-pin-ok: retirement absence (2026-11-19)
  if (analysisPageSource.includes(retired)) fail(`retired 차트 tab summary writer returned to analysis.js: ${retired}`);
}
if (!/<div class="page" id="page-technical"><\/div>/.test(read('index.html'))) fail('2026-11-19: #page-technical is an empty derived-view shell');
if (read('index.html').includes('id="health-score-display"') || analysisPageSource.includes('health.score')) fail('P1420 retired technical health score returned to the page');
const htmlSource = read('index.html');
// v57.77: the legacy health renderer, its native fence and the technical page-bus hooks that re-ran it were deleted
// with their DOM (the pure wrapper itself left with the model above).
for (const retired of ['_aioRenderLegacyMarketHealth', '_aioLegacyHealthElement', 'function _aioIsNativeTechnicalHealth', "'html-technical-shown'", "'html-tech-macro-live'"]) { // text-pin-ok: retirement absence
  if (legacyRuntimeSource.includes(retired)) fail(`v57.77 retired legacy market-health renderer returned: ${retired}`);
}
// P1339: the orphaned legacy technical initializer (and its native-health fence) was deleted.
// P1399: since P1392 the 시장 상태 screen and the home hero are the six-axis regime board in
// components/market-regime.js (owner decision 2026-10-02: the 0-100 score and its decision badge
// are retired from user surfaces). analysis.js routes both to it; the score hero renderers stay gone.
{
  const regimeSource = read('src/ui/components/market-regime.js') + '\n' + read('src/ui/components/home-regime.js');
  // v60.19: the 시장 상태 board is the signal route's code. analysis.js imported it statically, so 오늘 and 차트 downloaded
  // its whole tree (axis rows, radar, crossroads, guide, deep dives) after boot. Only analysis.js loadRegimeBoard imports
  // it (dynamically), and only the signal route's loader in src/app/bootstrap.js calls that.
  const regimeImporters = srcFiles.map((file) => `src/${String(file).replace(/\\/g, '/')}`)
    .filter((rel) => !rel.startsWith('src/chunks/') && (/from '[^']*\/market-regime\.js'/.test(read(rel)) || (rel !== 'src/ui/pages/analysis.js' && /import\('[^']*\/market-regime\.js'\)/.test(read(rel)))));
  // v60.19 (Codex audit theme-race): the AI 공급망 board repaints when Taiwan revenue or consensus lands late; each
  // callback rebuilt its own option list and the Taiwan one dropped `valuation`, wiping the open PER fold (14 rows).
  // One repaint closure carries every option of the paint.
  const chainSource = read('src/ui/components/ai-chain-flow.js');
  const chainBody = chainSource.slice(chainSource.indexOf('export function paintThemesAiChain('));
  const selfCalls = chainBody.match(/paintThemesAiChain\(doc, root\)/g) || []; // [0] is the signature, [1] the one repaint closure
  if (selfCalls.length !== 2 || !chainBody.includes('const repaint = () => paintThemesAiChain(doc, root);') || !chainBody.includes('requestConsensusEstimates(root, repaint)') || !chainBody.includes('fundingChainFor(root, { request: repaint })')) fail(`v60.19 ai-chain-flow.js late-data repaints must share one closure: ${selfCalls.length}`);
  // v60.19 (Codex audit fx-refresh-focus): a refresh re-render reset 자산군 1개월 to 3개월 and dropped focus to BODY. The
  // behaviour is asserted in the browser (scripts/ci-architecture-browser-check.mjs, 매크로 자산군 after aio:refresh:done).
  if (regimeImporters.length) fail(`v60.19 only the signal route loader imports market-regime.js: ${regimeImporters.join(', ')}`);
  {
    const analysisPage = await import(pathToFileURL(path.join(root, 'src/ui/pages/analysis.js')));
    const board = await analysisPage.loadRegimeBoard();
    if (typeof board?.renderRegimePage !== 'function' || analysisPage.loadRegimeBoard() !== analysisPage.loadRegimeBoard()) fail('v60.19 analysis.js loadRegimeBoard must load the 시장 상태 board once and hand over renderRegimePage');
  }
  // v57.78: both renderers take the native store (the scenario outlook reads its rows in place) and home hands its
  // regime to the daily loop, so the market inputs are gathered once per home render.
  // (readMarketRegime left analysis.js with the retired 차트 tab summary, its only reader there — 2026-11-19.)
  for (const marker of ["import { renderHomeRegime } from '../components/home-regime.js'", "page.dataset.aioSignalRenderer = 'native'", 'renderRegimePage?.({ documentRef, root, store })', "page.dataset.aioHomeRenderer = 'native'", 'const homeRegime = renderHomeRegime({ documentRef, root, store })', 'renderDailyLoop({ documentRef, root, store, regime: homeRegime })']) {
    if (!analysisPageSource.includes(marker)) fail(`analysis.js regime routing marker missing: ${marker}`);
  }
  for (const marker of ["page.dataset.aioRegimeRenderer = 'native'", "hero.dataset.aioRegimeRenderer = 'native'", 'regime.holdReason', 'row.basis']) {
    if (!regimeSource.includes(marker)) fail(`regime board contract missing: ${marker}`);
  }
  for (const retired of ['function renderSignalDecision', 'function renderScoreAdjustments', 'function renderHomeSummary']) {
    if (analysisPageSource.includes(retired)) fail(`retired score hero renderer returned: ${retired}`);
  }
}
if (dataSource.includes('function _aioRenderHomeHero')) fail('retired home score writer returned');

// P788-P797: the derived theme-detail panel keeps an empty compatibility child while
// explicit native children own the selected summary, composition/breadth, leaders, temperature,
// spread, breadth-health, subtheme-gap and benchmark.
for (const marker of ['renderThemeDetailSummary', 'renderThemeDetailComposition', 'renderThemeDetailLeaders', 'renderThemeDetailTemperature', 'renderThemeDetailSpread', 'renderThemeDetailBreadthHealth', 'renderThemeDetailSubthemeGap', 'renderThemeDetailBenchmark', 'theme-detail-native-summary', 'theme-detail-native-composition', 'theme-detail-native-leaders', 'theme-detail-native-temperature', 'theme-detail-native-spread', 'theme-detail-native-breadth-health', 'theme-detail-native-subtheme-gap', 'theme-detail-native-benchmark', 'aio:themeDetailShown', 'aio:themeDetailClosed']) {
  if (!themesPageSource.includes(marker)) fail(`native theme-detail surface marker missing: ${marker}`);
}
for (const marker of ['theme-detail-native-summary', 'theme-detail-native-composition', 'theme-detail-native-leaders', 'theme-detail-native-temperature', 'theme-detail-native-spread', 'theme-detail-native-breadth-health', 'theme-detail-native-subtheme-gap', 'theme-detail-native-benchmark', 'theme-detail-legacy-content', 'aio:themeDetailShown', 'aio:themeDetailClosed']) {
  // P1133/R620: the native-* markers are shell markup, but aio:themeDetailShown/Closed are dispatched
  // by the renderer that moved to js/aio-pages.js — accept either owner.
  if (!(htmlSource.includes(marker) || pagesSource.includes(marker))) fail(`theme-detail legacy/native child boundary missing: ${marker}`);
}
// v58.63 (architecture audit C3): the P789/P790/P797/P798/P799/P859 checks also required the wording of fence comments,
// so deleting a comment failed the release gate while the code, the fence condition and the native ownership were the
// same (the reason P791-P796 pins were already dropped). Only the executable fence conditions are asserted.
// P1129/R619: P791~P796 were fence comments INSIDE the retired deep-analysis writer. That
// writer has now been deleted outright, and "the fence comment still exists" stops being a
// meaningful invariant once the fenced code is gone — keeping the assertion would have forced
// a dead comment to survive forever. The equivalent-or-stronger invariant is that the retired
// writer cannot come back, which is what these lines now assert. The native ownership of the
// six sections is still covered by the `theme-detail-native-*` markers asserted above.
if (indexHtmlSource.includes('_retiredThemeDeepAnalysis')) fail('theme-detail retired deep-analysis writer returned after P797/P1129 deletion');
if (!pagesSource.includes('legacyContainer.replaceChildren()') || pagesSource.includes('legacyContainer.innerHTML = html')) fail('theme-detail legacy visible writer retirement missing');

// P798-P799: the RRG status and canvas are native projections of the normalized themes slice.
// v58.97: the fenced legacy drawRRG fallback is deleted; the view pills are src/ui/components/rrg-view.js.
for (const marker of ['renderRRGStatus', 'renderRRGCanvas', 'rrg-chart-status', 'rrg-canvas', 'aioRrgStatusRenderer', 'aioRrgChartRenderer']) {
  if (!themesPageSource.includes(marker)) fail(`native RRG surface marker missing: ${marker}`);
}
if (/function (drawRRG|setRRGView)\b/.test(pagesSource)) fail('v58.97 the legacy RRG canvas writer and view handler must stay out of js/aio-pages.js');

// P800: the themes slice must be fed by the native provider/orchestrator rather than
// the legacy facade projection; legacy theme events remain compatibility notifications.
if (routeOwners.routes?.themes?.dataOwner === 'native' && (!bootstrapSource.includes('readLiveData: () => root?._liveData || {}') || bootstrapSource.includes('createThemesProvider({ read: legacy.readThemes })')) ) fail('native themes data provider boundary missing');
// v59.51 (content audit): the page-head cycle pill repeated the counts on the line above the scatter; the pill, its native
// writer (P801) and the legacy writer (P1267) are all retired.
// v57.76: the 섹터 흐름 분석 box (#sector-perf-analysis) repeated the 섹터 회전 판정 sentence and the 1일·1주 bars;
// the box and its native writer are retired and must not return.
if (indexHtmlSource.includes('id="sector-perf-analysis"') || themesPageSource.includes('renderThemePerformanceNarrative')
  || themesPageSource.includes('aioThemePerformanceRenderer =') || /["'#]theme-cycle-pill|renderThemeCyclePill\(|aioThemeCycleRenderer/.test(indexHtmlSource + themesPageSource + pagesSource)) fail('v57.76 retired sector-perf-analysis narrative, or the v59.51 (content audit) retired theme cycle pill (code references only), returned'); // text-pin-ok: retirement absence
// v57.76: the fenced legacy writer (generateSectorAnalysis in js/aio-pages.js) left with the box.
if (/function generateSectorAnalysis\s*\(|sector-perf-analysis/.test(pagesSource)) fail('v57.76 retired legacy sector-perf-analysis writer returned'); // text-pin-ok: retirement absence
// v57.76: the RRG scatter is the visible visual of 섹터 회전 판정 (not a developer-mode fold), the quadrant chips
// fold beneath it as 사분면별 섹터 (v58.79: 사분면별 섹터와 원리, the principle card joined it), and the textbook
// sector-cycle map moved to the concept dictionary.
{
  const verdictStart = indexHtmlSource.indexOf('id="themes-verdict"');
  const verdictEnd = indexHtmlSource.indexOf('</section>', verdictStart);
  const verdict = verdictStart >= 0 && verdictEnd > verdictStart ? indexHtmlSource.slice(verdictStart, verdictEnd) : '';
  if (!verdict.includes('id="rrg-canvas"') || !verdict.includes('id="rrg-quadrant-fold"') || !/<summary[^>]*>사분면별 섹터(?:와 원리)?<\/summary>/.test(verdict)
    || verdict.includes('aio-page-advanced-toggle')) fail('v57.76 RRG scatter must be the visible visual of 섹터 회전 판정 with the quadrant fold beneath it');
  if (indexHtmlSource.indexOf('id="rrg-quadrant-fold"') < indexHtmlSource.indexOf('id="rrg-canvas"')) fail('v57.76 quadrant fold must sit beneath the RRG scatter');
  if (/RRG — Relative Rotation Graph|RRG 산점도 차트 보기|섹터 ETF 퍼포먼스|섹터 순환 참고 지도|id="themes-cycle-reference"/.test(indexHtmlSource)) fail('v57.76 retired themes headings or the sector-cycle fold returned'); // text-pin-ok: retirement absence
  if (/fillText\('RS-(Ratio|Momentum)/.test(themesPageSource) || /\b(Leading|Improving|Weakening|Lagging)\)/.test(verdict)) fail('v57.76 RRG axis and quadrant labels must be plain Korean'); // text-pin-ok: retirement absence
  if (!themesPageSource.includes("getElementById('rrg-canvas-frame')") || !themesPageSource.includes('devicePixelRatio')) fail('v57.76 RRG canvas must follow its frame width and the device pixel ratio');
}
for (const marker of ['renderThemePerformanceBars', 'sector-perf-bars', 'aioThemePerformanceBarsRenderer', 'weeklyPct']) {
  if (!themesPageSource.includes(marker) && marker !== 'sector-perf-bars' && marker !== 'weeklyPct') fail(`native theme performance-bars marker missing: ${marker}`);
}
if (/function (renderSectorPerfBars|setSectorPerfMode|setSectorPerfView)\b/.test(pagesSource)) fail('v58.95 the legacy sector-bars writer and period/view handlers must stay out of js/aio-pages.js');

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
// v60.19 (Codex audit: docs said 19 routes while the registry has 20): the architecture docs that state the current route
// count state the registry's.
{
  const stated = [
    ['architecture/README.md', /contains (\d+) routes/],
    ['_context/AIO-CURRENT-PRODUCT-ARCHITECTURE-CHARTER.md', /(\d+)개 라우트의 lifecycle/],
    ['.claude/skills/post-edit-qa/references/tiers.md', /\((\d+) route ids;/]
  ].map(([file, pattern]) => [file, Number(read(file).match(pattern)?.[1])]).filter(([, count]) => count !== ROUTE_IDS.length);
  if (stated.length) fail(`v60.19 route count in docs differs from ROUTE_IDS (${ROUTE_IDS.length}): ${stated.map(([file, count]) => `${file}=${count}`).join(', ')}`);
}

const audit = auditVerticalSliceContracts(ROUTE_IDS);
if (!audit.ok || audit.sliceCount !== 13 || audit.coveredRoutes.length !== ROUTE_IDS.length) fail(`vertical slice registry drifted: ${JSON.stringify(audit)}`);
if (VERTICAL_SLICE_CONTRACTS.some((slice) => slice.routes.length < 1 || slice.acceptance.length < 13)) fail('vertical slice acceptance contract is incomplete');
const routeOwners = JSON.parse(read('architecture/route-owners.json'));
for (const route of ROUTE_IDS) {
  const owner = routeOwners.routes?.[route];
  if (!owner || owner.lifecycleOwner !== 'native' || !owner.nativeModule) fail(`route lifecycle owner missing for ${route}`);
}
const router = read('src/app/router.js');
const bootstrap = read('src/app/bootstrap.js');
if (!router.includes('getVerticalSliceContract') || !router.includes('aioVerticalSlice') || !router.includes('requiredData')) fail('router does not mount vertical slice markers');
if (!bootstrap.includes('auditVerticalSliceContracts') || !bootstrap.includes('getVerticalSliceContracts')) fail('architecture API does not expose the vertical slice registry');
const core = (read('js/aio-core.js') + String.fromCharCode(10) + read('js/aio-qa-audits.js')) /* P1329: audits live in the QA bundle */;
// Legacy unification (2026-10-17): the completeness API moved to src/data/page-completeness.js; the router's slice
// markers are only as good as the contracts it reads and the API it calls.
const completeness = read('src/data/page-completeness.js');
if (!core.includes('AIO_PAGE_CONTRACTS') || !completeness.includes('AIO.getPageDataCompleteness') || !completeness.includes('blocked') || !completeness.includes('stale-reference')) fail('page completeness contract is not wired to the slice gate');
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
]);
