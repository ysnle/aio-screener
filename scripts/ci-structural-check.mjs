import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(root, path), 'utf8');
const failures = [];
const check = (label, condition) => {
  if (!condition) failures.push(label);
};

const core = (read('js/aio-core.js') + String.fromCharCode(10) + read('js/aio-qa-audits.js')) /* P1329: audits live in the QA bundle */;
const ui = read('js/aio-ui.js');
const data = read('js/aio-data.js');
const chat = read('src/ui/chat/panel.js');
const glossary = read('js/aio-glossary.js');
// js/aio-pages.js is a registered runtime file. Omitting it here would make the R280
// duplicate-global scan blind to it — the exact gap P605 exploited.
const pages = read('js/aio-pages.js');
const krData = read('js/aio-kr-data.js');
const workspace = read('js/aio-workspace.js');
const html = read('index.html');

// The progress label renders from src/ui/components/news-progress.js.
const newsProgressLabel = await (async () => {
  const { renderNewsProgress } = await import('../src/ui/components/news-progress.js');
  const label = { textContent: '' };
  renderNewsProgress({ documentRef: { getElementById: (id) => (id === 'news-progress-label' ? label : null) }, state: { phase: 'step', done: 4, total: 9, elapsedMs: 12001 } });
  return label.textContent;
})();
check('long news refresh must switch to an honest background status', newsProgressLabel === '백그라운드 갱신, 4/9');

// index.html and the js/*.js modules are all classic (non-module) <script>s sharing
// one global scope. A top-level `function name(){}`/`async function name(){}` declared in more
// than one of these files silently loses all but the last-to-execute definition — no error, no
// warning, and (per <script defer> spec ordering) the external module always wins over an inline
// index.html block, regardless of which copy looks more current in the source. P605 found exactly
// this for `fetchKrDynamicData` (index.html's 6-fetcher version silently overridden by
// js/aio-data.js's unrelated 3-fetcher version, since ~v51.08) and it went undetected for dozens of
// versions. This check makes that whole hazard class mechanically unrepeatable instead of relying on
// a human to grep before adding a new top-level function.
const RUNTIME_SCRIPT_FILES = {
  'index.html': html,
  'js/aio-core.js': core,
  'js/aio-data.js': data,
  'js/aio-ui.js': ui,
  'src/ui/chat/panel.js': chat,
  'js/aio-glossary.js': glossary,
  'js/aio-pages.js': pages,
  'js/aio-kr-data.js': krData,
  'js/aio-workspace.js': workspace,
};
// Column-0-anchored on purpose: only true top-level declarations share the global scope this way.
// Functions nested inside an IIFE/closure (indented, not column 0) are scoped to that closure and
// cannot collide with another file's global, so they must not trip this check.
const TOP_LEVEL_FN_RE = /^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/gm;
// P605 follow-up removed index.html's dead `fetchKrDynamicData` copy and judged the 5
// orphaned KR fetchers it alone called — zero cross-file shadows remain as of that cleanup.
// Add future confirmed-intentional exceptions here only after they're actually verified (the
// second check below fails loudly if an entry here turns out not to be shadowed at all).
const KNOWN_SHADOW_ALLOWLIST = new Set([]);

const fnOwners = new Map();
// R260: inside one classic script the later declaration silently replaces the earlier one (a module would refuse to parse).
const redeclaredInFile = [];
for (const [file, src] of Object.entries(RUNTIME_SCRIPT_FILES)) {
  const namesInFile = new Set();
  for (const m of src.matchAll(TOP_LEVEL_FN_RE)) { if (namesInFile.has(m[1])) redeclaredInFile.push(`${file}: ${m[1]}`); namesInFile.add(m[1]); }
  for (const name of namesInFile) {
    if (!fnOwners.has(name)) fnOwners.set(name, []);
    fnOwners.get(name).push(file);
  }
}
const shadowed = [...fnOwners.entries()].filter(([name, files]) => files.length > 1 && !KNOWN_SHADOW_ALLOWLIST.has(name));

// A named function that occurs only at its own declaration cannot be called, exported, or reached
// by a data-action string. References are counted across the runtime scripts and the ESM modules under
// src/ that call the classic globals (window.X / root.X / typeof X), with whole-line comments removed:
// a comment naming a helper does not keep it alive. A trailing comment after code is still counted,
// which can only hide a candidate, never invent one. This gate prevents retired compatibility stubs and
// superseded helpers from accumulating.
const withoutComments = (source, file) => (file.endsWith('.html')
  ? source
  : source.replace(/^[ \t]*\/\*[\s\S]*?\*\/[ \t]*$/gm, '').replace(/^[ \t]*\/\/.*$/gm, ''));
const listModules = (dir) => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => (entry.isDirectory()
  ? listModules(`${dir}/${entry.name}`)
  : /\.m?js$/.test(entry.name) ? [`${dir}/${entry.name}`] : []));
const referenceSources = [
  ...Object.entries(RUNTIME_SCRIPT_FILES).map(([file, src]) => withoutComments(src, file)),
  ...listModules('src').filter((file) => !(file in RUNTIME_SCRIPT_FILES)).map((file) => withoutComments(read(file), file)),
];
const identifierCounts = new Map();
for (const match of referenceSources.join('\n').matchAll(/[A-Za-z_$][\w$]*/g)) {
  identifierCounts.set(match[0], (identifierCounts.get(match[0]) || 0) + 1);
}
const declarationOnlyFunctions = new Set();
const ANY_NAMED_FN_RE = /^\s*(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/gm;
for (const src of Object.values(RUNTIME_SCRIPT_FILES)) {
  for (const match of src.matchAll(ANY_NAMED_FN_RE)) {
    if (identifierCounts.get(match[1]) === 1) declarationOnlyFunctions.add(match[1]);
  }
}

check(
  'no top-level function name may be declared in more than one runtime <script> file (R280)'
    + (shadowed.length ? ': ' + shadowed.map(([name, files]) => `${name} in [${files.join(', ')}]`).join('; ') : ''),
  shadowed.length === 0
);
check(
  `R260 no top-level function is declared twice in one runtime script${redeclaredInFile.length ? ': ' + redeclaredInFile.join('; ') : ''}`,
  redeclaredInFile.length === 0
);
check(
  'R280 allowlist must only contain names that are actually still shadowed',
  [...KNOWN_SHADOW_ALLOWLIST].every((name) => (fnOwners.get(name) || []).length > 1)
);
check(
  'runtime must not retain declaration-only named functions'
    + (declarationOnlyFunctions.size ? ': ' + [...declarationOnlyFunctions].sort().join(', ') : ''),
  declarationOnlyFunctions.size === 0
);

// ── P1138/R622: the runtime load order is a contract, not an accident ────────────────────────
// P1135 shipped a regression this gate exists to make loud: moving a block into a file that loads
// AFTER aio-ui.js let aio-ui.js call a global that did not exist yet, and a ReferenceError killed
// the whole file (its later `window.*` definitions never ran). The order in index.html is the
// order that protects that invariant, so it is declared in architecture/runtime-script-order.json
// with the reason for each entry and compared here.
const scriptOrder = [...html.matchAll(/<script[^>]+src="\.\/js\/[^"?]+\?v=[\d.]+"/g)]
  .map((match) => match[0].match(/\.\/js\/([^"?]+)/)[1])
  .map((name) => `js/${name}`);
const orderManifest = JSON.parse(read('architecture/runtime-script-order.json'));
check('runtime script order must match architecture/runtime-script-order.json exactly (R622/P1135)'
  + (JSON.stringify(scriptOrder) === JSON.stringify(orderManifest.order) ? '' : `: html=[${scriptOrder.join(', ')}] manifest=[${orderManifest.order.join(', ')}]`),
  JSON.stringify(scriptOrder) === JSON.stringify(orderManifest.order));
// `lazy` lists runtime files that are inserted after boot (src/ui/chat/panel.js via src/app/chat-loader.js)
// instead of loading as static shell scripts.
const lazyScripts = orderManifest.lazy || [];
check('runtime script order manifest must list every measured runtime file exactly once (R622/P1135)',
  [...orderManifest.order, ...lazyScripts].length === new Set([...orderManifest.order, ...lazyScripts]).size
    && Object.keys(RUNTIME_SCRIPT_FILES).filter((f) => f !== 'index.html').every((f) => orderManifest.order.includes(f) || lazyScripts.includes(f))
    && [...orderManifest.order, ...lazyScripts].every((f) => f in RUNTIME_SCRIPT_FILES),
  `manifest=[${orderManifest.order.join(', ')}] lazy=[${lazyScripts.join(', ')}]`);

// ── P1138/R622: one global, one implementation ───────────────────────────────────────────────
// P1132 shipped this shape: js/aio-ui.js declared `function _fetchYahooChartData` while
// js/aio-data.js assigned `window._fetchYahooChartData = _aioFetchYahooChartData`, so which
// implementation the app ran depended on script order and the loser was silently dead.
//
// Two owner kinds are distinguished, because they carry different risk:
//   • FUNCTION-valued globals — two owners means two competing IMPLEMENTATIONS. Silent behaviour
//     change on reorder. Hard failure, no baseline growth; intentional pairs are named below.
//   • STATE globals — the files write shared mutable state at runtime; the later write just wins.
//     Frozen as a baseline so a NEW dual owner cannot appear unnoticed (QA-EXHAUST-91/92).
// `window.X = window.X || …` and `var X = window.X` are namespace extension / explicit import, not
// a second definition, so they are excluded (295 names today — flagging them would drown the signal).
const ownership = JSON.parse(read('architecture/global-ownership-baseline.json'));
// Trailing `;` and whitespace are stripped first: `var X = window.X;` is the same import as
// `var X = window.X`, and missing the semicolon silently reclassified 22 imports as dual owners.
const isAliasRead = (name, rhs) => new RegExp(`^\\s*(?:window\\.)?${name}\\s*(?:\\|\\||\\?\\?|&&|\\?|;|$)`)
  .test(String(rhs || '').replace(/;\s*$/, '').trim());
const fnOwnersByFile = new Map();
const stateOwnersByFile = new Map();
const addOwner = (map, name, file) => {
  if (!map.has(name)) map.set(name, new Set());
  map.get(name).add(file);
};
const FN_DECL_RE = /^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/gm;
const VAR_DECL_RE = /^(?:var|let|const)\s+([A-Za-z_$][\w$]*)\s*(?:=\s*([^\n]*))?$/gm;
const ASSIGN_RE = /^\s*window\.([A-Za-z_$][\w$]*)\s*=\s*([^\n]*)$/gm;
const FN_VALUE_RE = /^(?:async\s+)?function\b|^\(?[\w$,\s]*\)?\s*=>|^[A-Za-z_$][\w$]*\s*$/;
for (const [file, src] of Object.entries(RUNTIME_SCRIPT_FILES)) {
  for (const match of src.matchAll(FN_DECL_RE)) addOwner(fnOwnersByFile, match[1], file);
  for (const match of src.matchAll(VAR_DECL_RE)) {
    const [, name, rhs] = match;
    if (rhs === undefined || isAliasRead(name, rhs)) continue;
    addOwner(FN_VALUE_RE.test(rhs.trim()) ? fnOwnersByFile : stateOwnersByFile, name, file);
  }
  for (const match of src.matchAll(ASSIGN_RE)) {
    const [, name, rhs] = match;
    if (isAliasRead(name, rhs)) continue;
    addOwner(FN_VALUE_RE.test(rhs.trim()) ? fnOwnersByFile : stateOwnersByFile, name, file);
  }
}
const competing = (map) => [...map.entries()].filter(([, files]) => files.size > 1);
const documented = ownership.documentedFunctionPairs || {};
const competingFunctions = competing(fnOwnersByFile)
  .filter(([name]) => !(name in documented))
  .map(([name, files]) => `${name} in [${[...files].join(', ')}]`);
check('no function-valued global may have two runtime owners (R280/P1132, R624)'
  + (competingFunctions.length ? ': ' + competingFunctions.sort().join('; ') : ''),
  competingFunctions.length === 0);
check('documentedFunctionPairs must only name globals that really have two function owners (R624/P1138)',
  Object.keys(documented).every((name) => (fnOwnersByFile.get(name) || new Set()).size > 1)
    && Object.values(documented).every((reason) => typeof reason === 'string' && reason.length > 40));
const frozenStates = new Set(ownership.frozenStateOwners || []);
const competingStates = competing(stateOwnersByFile);
check('no NEW state global may gain a second runtime owner (R624/P1138)'
  + (competingStates.filter(([name]) => !frozenStates.has(name)).length
    ? ': ' + competingStates.filter(([name]) => !frozenStates.has(name)).map(([name, files]) => `${name} in [${[...files].join(', ')}]`).sort().join('; ')
    : ''),
  competingStates.every(([name]) => frozenStates.has(name)));
check('frozenStateOwners must not keep names that are no longer dual-owned (R624/P1138 ratchet must tighten)',
  [...frozenStates].every((name) => (stateOwnersByFile.get(name) || new Set()).size > 1)
    && competingStates.length === frozenStates.size,
  `frozen=${frozenStates.size} live=${competingStates.length}`);

// QA-EXHAUST-85: escHtml (js/aio-data.js) is the one classic escape and is installed before any caller renders.
// A `typeof escHtml === 'function' ? escHtml(x) : …` guard keeps a second, weaker escape (often raw x) alive.
const ESC_FALLBACK_RE = /typeof\s+(?:window\.)?escHtml\s*===?\s*['"]function['"]\s*\)?\s*\?/;
const escFallbacks = [...Object.entries(RUNTIME_SCRIPT_FILES), ...listModules('src').filter((file) => !(file in RUNTIME_SCRIPT_FILES)).map((file) => [file, read(file)])]
  .filter(([, src]) => ESC_FALLBACK_RE.test(src))
  .map(([file]) => file);
check(`escHtml is called directly, never behind a typeof fallback (QA-EXHAUST-85)${escFallbacks.length ? ': ' + escFallbacks.join(', ') : ''}`,
  escFallbacks.length === 0 && ESC_FALLBACK_RE.test("var e = (typeof escHtml === 'function') ? escHtml : String;"));

if (failures.length) {
  console.error('Structural regression check failed:');
  failures.forEach((failure) => console.error(' - ' + failure));
  process.exit(1);
}

console.log(`Structural regression check OK: one owner per runtime global, runtime script order matches architecture/runtime-script-order.json.`);
