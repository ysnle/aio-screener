import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { posix, resolve } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';

const [snapshot, repo, indexFile, output] = process.argv.slice(2);
if (!snapshot || !repo || !indexFile || !output) throw new Error('Provide source snapshot, Git repository, prior function index, and output path.');
const baseline = 'e4a17715db36dc9db2528dcdc3b3509af013ee09';
const tree = spawnSync('git', ['-C', repo, 'ls-tree', '-rz', '--name-only', baseline], { encoding: 'utf8' });
if (tree.status !== 0) throw new Error(tree.stderr);
const tracked = tree.stdout.split('\0').filter(Boolean);
const trackedSet = new Set(tracked);
const index = gunzipSync(readFileSync(indexFile)).toString().trim().split('\n').map((line) => JSON.parse(line));
const declarations = JSON.parse(readFileSync(resolve(snapshot, 'architecture/route-owners.json'), 'utf8')).routes;
const byFile = Map.groupBy(index, (unit) => unit.file);
const roots = ['index.html', 'sw.js', ...tracked.filter((name) => /^(src|js)\//.test(name) && /\.(js|mjs|css)$/.test(name))];
const importDest = (file, path) => {
  if (!path.startsWith('.')) return null;
  const dest = posix.normalize(posix.join(posix.dirname(file), path));
  return trackedSet.has(dest) ? dest : null;
};
const inFile = (name) => readFileSync(resolve(snapshot, name), 'utf8');
const appShell = inFile('index.html');
const styleLinks = [...appShell.matchAll(/<link\b[^>]+href=["'](?:\.\/)?([^"'?#]+\.css)(?:[^"']*)["']/gi)].map((match) => match[1]);
const scriptLinks = [...appShell.matchAll(/<script\b[^>]+src=["'](?:\.\/)?([^"'?#]+\.(?:js|mjs))(?:[^"']*)["']/gi)].map((match) => match[1]);
const jsFiles = new Map();
for (const file of roots) {
  const modules = (byFile.get(file) || []).filter((unit) => /^(module|inline-script|classic-script)$/.test(unit.kind));
  const exportFrom = /\.(js|mjs)$/.test(file) ? [...inFile(file).matchAll(/^\s*export\s+(?:\{[^}]*\}|\*(?:\s+as\s+\w+)?)\s+from\s*['"]([^'"]+)['"]/gm)].map((match) => match[1]) : [];
  const paths = [...modules.flatMap((unit) => unit.imports || []), ...exportFrom];
  jsFiles.set(file, [...new Set(paths.map((path) => importDest(file, path)).filter(Boolean))]);
}
const transitive = (file) => {
  const seen = new Set();
  const next = [file];
  while (next.length) {
    const current = next.pop();
    if (seen.has(current)) continue;
    seen.add(current);
    next.push(...jsFiles.get(current) || []);
  }
  return seen;
};
const routes = Object.entries(declarations).map(([id, route]) => {
  const entry = route.nativeModule?.match(/(?:src|js)\/[A-Za-z0-9._/-]+\.js/)?.[0] ?? null;
  const linked = entry && trackedSet.has(entry) ? transitive(entry) : new Set();
  return { id, entry, staticFiles: [...linked].sort(), loader: route.loadingStrategy, primary: route.nativePrimarySurface, secondary: route.nativeSecondarySurface,
    owners: Object.fromEntries(['lifecycleOwner', 'rendererOwner', 'dataOwner', 'chartOwner', 'narrativeOwner'].map((key) => [key, route[key]])) };
});

const files = roots.map((file) => {
  const source = inFile(file);
  const units = byFile.get(file) || [];
  const functions = units.filter((unit) => /#\d+-\d+$/.test(unit.id) && Array.isArray(unit.inputs));
  const lines = source.split(/\r?\n/);
  const markers = {};
  const patterns = { conditionalState: /(?:\baria-live\b|\bdata-state\b|loading|error|empty)/i, activation: /(?:addEventListener|data-action|onMount|mount[A-Z])/,
    keyboardAndFocus: /(?:aria-activedescendant|aria-modal|\btabindex\b|keydown|\bfocus\b|\binert\b)/i, visualEncoding: /(?:\bcanvas\b|\bsvg\b|aria-describedby|\b(?:color|stroke)\s*:)/i,
    viewport: /(?:@media|@container|@supports|visualViewport|safe-area-inset|\b\d*(?:dvh|svh))/i, motion: /(?:prefers-reduced-motion|transition\s*:|animation\s*:|@keyframes)/i,
    theme: /(?:dark-theme|prefers-color-scheme|--color-(?:background|text)|color-scheme)/i,
    table: /(?:\baria-sort\b|<table\b|<caption\b|\bthead\b|(?:overflow-x|table-layout)\s*:)/i };
  if (/^src\/ui\/|^js\/|^(?:index\.html|sw\.js)$/.test(file)) {
    for (const [key, pattern] of Object.entries(patterns)) {
      const references = lines.flatMap((text, i) => pattern.test(text) ? [i + 1] : []);
      if (references.length) markers[key] = references;
    }
  }
  const css = /\.css$/.test(file) || file === 'index.html';
  return { file, lines: lines.length - Number(lines.at(-1) === ''), sha256: createHash('sha256').update(source).digest('hex'), stats: { functions: functions.length,
    indexedDecisionPoints: functions.reduce((total, unit) => total + (unit.branches ?? 0), 0),
    observedNodeFunctions: functions.filter((unit) => unit.nodeGates?.length).length },
    routesThroughStaticImports: routes.filter((route) => route.staticFiles.includes(file)).map((route) => route.id),
    shellLink: styleLinks.includes(file) || scriptLinks.includes(file), imports: jsFiles.get(file), markers,
    ...css ? { cssHints: { media: [...source.matchAll(/@media\s+([^\{]+)/g)].map((m) => m[1].trim().replace(/\s+/g, ' ')),
      layers: [...source.matchAll(/@layer\s+([A-Za-z0-9_-]+)/g)].map((m) => m[1]),
      imports: [...source.matchAll(/@import\s+(?:url\()?\s*['"]([^'"]+)['"]/g)].map((m) => importDest(file, m[1]) || m[1]) } } : {} };
});
const group = (file) => file.startsWith('src/ui/') ? file.split('/')[2].replace(/\.[^.]+$/, '') : file.startsWith('src/') ? file.split('/')[1] : file.startsWith('js/') ? 'classic' : 'root';
const ledger = { baseline, boundaries: { purpose: 'source inventory, not completion', staticGraph: 'AST import index plus literal re-exports', sourceMarkers: 'line candidates, including comments',
  excludedFromCounts: 'HTML shell runtime inline strings and opaque libraries only count where prior parser indexed them; dynamic imports and global bridges require their own trace' },
  files, routes, topLevel: { styleLinks, scriptLinks }, groupCounts: Object.fromEntries([...Map.groupBy(files, (entry) => group(entry.file))].map(([name, rows]) => [name, { files: rows.length, functions: rows.reduce((sum, entry) => sum + entry.stats.functions, 0) }])) };
writeFileSync(output, gzipSync(JSON.stringify(ledger), { level: 9 }));
console.log(JSON.stringify({ fileCount: files.length, routeCount: routes.length, groups: ledger.groupCounts, shellStyleLinks: styleLinks.length,
  totalFunctions: files.reduce((sum, entry) => sum + entry.stats.functions, 0), uiWithoutStaticRoute: files.filter((entry) => entry.file.startsWith('src/ui/') && !entry.routesThroughStaticImports.length).length }, null, 2));
