#!/usr/bin/env node
// Every handler name markup carries (data-action, data-on-change, data-on-input, data-on-enter, data-close-on-outside) in
// index.html, js/ and src/ resolves through the action registry (src/ui/actions/): a src/ module registers it, or it is
// on the classic list of js/ globals. A renamed function then fails here instead of silently killing a button, and no
// code outside src/ui/actions/ looks a markup-supplied name up on window.
//   node scripts/ci-action-registry-check.mjs [--root <checkout>]   (--root: a scratch copy, to prove a failure)
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const rootArg = process.argv.indexOf('--root');
const root = rootArg > 0 ? resolve(process.argv[rootArg + 1]) : resolve(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const walk = (dir) => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => {
  const rel = `${dir}/${entry.name}`;
  return entry.isDirectory() ? walk(rel) : /\.(?:m?js|html)$/.test(entry.name) ? [rel] : [];
});
const errors = [];
const check = (label, condition, detail = '') => { if (!condition) errors.push(label + (detail ? `: ${detail}` : '')); };

const ACTIONS_DIR = 'src/ui/actions/';
const files = ['index.html', ...walk('js'), ...walk('src')].map((rel) => ({ rel, text: read(rel) }));
const ATTRS = '(action|on-change|on-input|on-enter|close-on-outside)';
const NAME = /^[A-Za-z_$][\w$]*$/;

// Call sites that set the attribute from a variable, each with the closed set of names it can write and the file that
// holds those names as literals (the caller's argument or the site's own table).
const RUNTIME_NAMED = [
  { site: 'src/ui/pages/portfolio.js', names: ['_aioTechnicalTicker', '_aioEditPosition', '_aioRemovePosition'], literalIn: 'src/ui/pages/portfolio.js' },
  { site: 'src/ui/components/chat-consent-choices.js', names: ['_aioHoldingsConsentAnswer', '_aioChatIncludeToggle'], literalIn: 'src/app/chat-globals.js' },
  // A why row opens its stock, else the screen the row belongs to (`row.sym ? 'showTicker' : 'showPage'`).
  { site: 'src/ui/components/home-face.js', names: ['showTicker', 'showPage'], literalIn: 'src/ui/components/home-face.js' },
  { site: 'src/ui/pages/news.js', names: ['showTicker', 'showPage'], literalIn: 'src/ui/pages/news.js' },
];

// ── Names markup uses ───────────────────────────────────────────────────────
const uses = new Map();
const addUse = (name, where) => { if (!uses.has(name)) uses.set(name, []); uses.get(name).push(where); };
const dynamicSites = [];
for (const { rel, text } of files) {
  text.split('\n').forEach((line, index) => {
    const where = `${rel}:${index + 1}`;
    // An attribute in markup or a markup string; `[data-action="x"]` is a selector reading it, not a use.
    for (const m of line.matchAll(new RegExp(`(?<!\\[)data-${ATTRS}=\\\\?["']([^"'\\\\]*)`, 'g'))) {
      const name = m[1] === 'on-enter' ? m[2].split(':')[0] : m[2];
      if (NAME.test(name)) addUse(name, where); else dynamicSites.push(`${where} ${m[0]}`);
    }
    for (const m of line.matchAll(/\.dataset\.(action|onChange|onInput|onEnter|closeOnOutside)\s*=(?!=)\s*([^;]+)/g)) {
      const literal = /^['"]([\w$]+)(?::[^'"]*)?['"]/.exec(m[2].trim());
      if (literal) addUse(literal[1], where); else dynamicSites.push(`${where} ${m[0].trim()}`);
    }
    for (const m of line.matchAll(new RegExp(`setAttribute\\(\\s*['"]data-${ATTRS}['"]\\s*,\\s*([^)]+)\\)`, 'g'))) {
      const literal = /^['"]([\w$]+)(?::[^'"]*)?['"]/.exec(m[2].trim());
      if (literal) addUse(literal[1], where); else dynamicSites.push(`${where} ${m[0]}`);
    }
  });
}
const declaredSites = new Set(RUNTIME_NAMED.map((entry) => entry.site));
const undeclared = dynamicSites.filter((site) => !declaredSites.has(site.split(':')[0]));
check('v60.75 every action name built at runtime comes from a declared closed set (RUNTIME_NAMED in this gate)', !undeclared.length, undeclared.join('; '));
for (const { site, names, literalIn } of RUNTIME_NAMED) {
  check(`v60.75 the runtime-named site ${site} still sets the attribute from a variable`, dynamicSites.some((entry) => entry.startsWith(`${site}:`)));
  const source = read(literalIn);
  for (const name of names) {
    const present = source.includes(`'${name}'`) || source.includes(`"${name}"`);
    check(`v60.75 ${site} writes ${name}, which ${literalIn} names as a literal`, present);
    if (present) addUse(name, `${site} (from ${literalIn})`);
  }
}

// ── Names src/ registers ────────────────────────────────────────────────────
// registerActions({ name: fn, other, ... }) takes an object literal, so its keys can be read here.
function objectKeysAt(text, open) {
  const keys = [];
  let depth = 0, start = open + 1, quote = null;
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (quote) { if (c === '\\') i++; else if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'" || c === '`') { quote = c; continue; }
    if (c === '{' || c === '(' || c === '[') { depth++; continue; }
    if (c === '}' || c === ')' || c === ']') {
      depth--;
      if (depth === 0) { keys.push(text.slice(start, i)); return keys; }
      continue;
    }
    if (c === ',' && depth === 1) { keys.push(text.slice(start, i)); start = i + 1; }
  }
  return keys;
}
const registered = new Map();
const unreadable = [];
for (const { rel, text } of files) {
  if (!rel.startsWith('src/') || rel.startsWith(ACTIONS_DIR)) continue;
  for (const m of text.matchAll(/\bregisterActions\(\s*/g)) {
    const open = m.index + m[0].length;
    if (text[open] !== '{') { unreadable.push(`${rel}: registerActions(${text.slice(open, open + 30)}`); continue; }
    for (const segment of objectKeysAt(text, open)) {
      const key = /^\s*(?:\/\/[^\n]*\n\s*)*([A-Za-z_$][\w$]*)\s*(?::|\(|$)/.exec(segment)?.[1];
      if (!key) { if (segment.trim()) unreadable.push(`${rel}: ${segment.trim().slice(0, 40)}`); continue; }
      if (!registered.has(key)) registered.set(key, new Set());
      registered.get(key).add(rel);
    }
  }
}
check('v60.75 every registerActions call passes an object literal of named handlers', !unreadable.length, unreadable.join('; '));
const twoOwners = [...registered].filter(([, owners]) => owners.size > 1).map(([name, owners]) => `${name} (${[...owners].join(', ')})`);
check('v60.75 an action has one registering module', !twoOwners.length, twoOwners.join('; '));

// ── The classic list ────────────────────────────────────────────────────────
const { CLASSIC_ACTIONS } = await import(pathToFileURL(join(root, `${ACTIONS_DIR}classic-actions.js`)).href);
const classic = new Set(CLASSIC_ACTIONS);
check('v60.75 the classic action list has no duplicates', classic.size === CLASSIC_ACTIONS.length);
const baseline = JSON.parse(read('architecture/action-registry-baseline.json'));
check(`v60.75 the classic action list does not grow (architecture/action-registry-baseline.json allows ${baseline.classicActions})`,
  CLASSIC_ACTIONS.length <= baseline.classicActions, `${CLASSIC_ACTIONS.length} names`);
const both = CLASSIC_ACTIONS.filter((name) => registered.has(name));
check('v60.75 a registered action is not also on the classic list', !both.length, both.join(', '));
const classicSource = files.filter(({ rel }) => rel.startsWith('js/')).map(({ text }) => text).join('\n');
const undefinedClassic = CLASSIC_ACTIONS.filter((name) => {
  const id = name.replace(/\$/g, '\\$');
  return !new RegExp(`\\bfunction\\s+${id}\\s*\\(|\\bwindow\\.${id}\\s*=(?!=)`).test(classicSource);
});
check('v60.75 every classic action is a function a js/ script defines', !undefinedClassic.length, undefinedClassic.join(', '));

// ── Uses against owners ─────────────────────────────────────────────────────
const unresolved = [...uses].filter(([name]) => !registered.has(name) && !classic.has(name)).map(([name, where]) => `${name} (${where[0]})`);
check('v60.75 every markup action name is registered in src/ or on the classic list', !unresolved.length, unresolved.join('; '));
const unusedClassic = CLASSIC_ACTIONS.filter((name) => !uses.has(name));
check('v60.75 every classic action is still named by markup', !unusedClassic.length, unusedClassic.join(', '));
const unusedRegistered = [...registered.keys()].filter((name) => !uses.has(name));
check('v60.75 every registered action is named by markup', !unusedRegistered.length, unusedRegistered.join(', '));

// ── No lookup of a markup-supplied name on a global outside the registry ─────
// A value read from an element (dataset, getAttribute) taints the variable it is assigned to in the lines before the
// lookup, and what is assigned from that; indexing window/root/globalThis with a tainted value is the old
// name-to-global dispatch.
const SOURCE = /\bdataset\b|getAttribute\(/;
const REACH = 30;
const lookups = [];
for (const { rel, text } of files) {
  if (rel.startsWith(ACTIONS_DIR)) continue;
  const lines = text.split('\n');
  lines.forEach((line, index) => {
    for (const m of line.matchAll(/\b(?:window|root|globalThis|self|win)\s*\[\s*([^\]]+)\]/g)) {
      if (/^['"`\d]/.test(m[1].trim())) continue;
      const before = lines.slice(Math.max(0, index - REACH), index + 1).join('\n');
      const assignments = [...before.matchAll(/\b([A-Za-z_$][\w$]*)\s*=(?![=>])\s*([^;\n]+)/g)].map((a) => [a[1], a[2]]);
      const tainted = new Set();
      const isTainted = (expr) => SOURCE.test(expr) || [...tainted].some((id) => new RegExp(`(?<![\\w$.])${id.replace(/\$/g, '\\$')}(?![\\w$])`).test(expr));
      for (let changed = true; changed;) {
        changed = false;
        for (const [id, expr] of assignments) if (!tainted.has(id) && isTainted(expr)) { tainted.add(id); changed = true; }
      }
      if (isTainted(m[1])) lookups.push(`${rel}:${index + 1} ${m[0]}`);
    }
  });
}
check('v60.75 no code outside src/ui/actions/ looks a markup-supplied name up on window', !lookups.length, lookups.join('; '));

if (errors.length) {
  console.error(`Action registry check failed (${errors.length}):`);
  for (const error of errors) console.error(` - ${error}`);
  process.exit(1);
}
console.log(`Action registry check passed: ${uses.size} names in markup, ${registered.size} registered in src/, ${CLASSIC_ACTIONS.length} classic (baseline ${baseline.classicActions}).`);
