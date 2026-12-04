#!/usr/bin/env node
// Display names, source side (DESIGN of _artifacts/ux-audit-20261202, §3): the spellings src/domain/content/display-names.js
// BANNED_SPELLINGS retires — "나스닥100", an index name printed on a fund's value ("반도체(SOXX)"), a bare factor count
// ("6요인"), and "AI 조사 / AI 분석 / AI 해설" — searched in every string of src/ (comments skipped). The rendered side is
// scripts/ci-screen-structure-check.mjs (its `names` measure). Search words a reader may type (the nickname lists of
// src/domain/instruments/market-instruments.js and nicknames modules) are listed apart and never counted.
//
// Each hit is grouped by the screens whose route module (architecture/route-owners.json nativeModule) reaches the file
// through static imports, so each group can go to the agent rebuilding that screen. Rule: a ratchet — per rule the count
// may not rise above scripts/display-names-baseline.json.
//
//   node scripts/ci-display-names-check.mjs [--report] [--update-baseline] [--json <file>]
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { repoRoot as root, walkFiles } from './lib/repo-fs.mjs';
import { BANNED_SPELLINGS } from '../src/domain/content/display-names.js';

const argv = process.argv.slice(2);
const REPORT = argv.includes('--report');
const UPDATE = argv.includes('--update-baseline');
const JSON_OUT = argv.includes('--json') ? argv[argv.indexOf('--json') + 1] : null;
const BASELINE = join(root, 'scripts/display-names-baseline.json');
const OWN = 'src/domain/content/display-names.js';

const files = walkFiles('src', { exts: ['.js'] }).map((f) => relative(root, resolve(root, f)).replace(/\\/g, '/')).filter((f) => f !== OWN);
const text = new Map(files.map((f) => [f, readFileSync(join(root, f), 'utf8')]));

// Static import graph (import/export ... from '...'; dynamic import() is a lazy edge and is followed too, since a screen's
// lazily loaded parts are still that screen's).
const edges = new Map();
for (const [file, src] of text) {
  const out = new Set();
  for (const m of src.matchAll(/(?:import|export)\s[^'"`;]*?from\s*['"]([^'"]+)['"]|import\(\s*['"]([^'"]+)['"]\s*\)/g)) {
    const spec = m[1] || m[2];
    if (!spec.startsWith('.')) continue;
    out.add(relative(root, resolve(root, dirname(file), spec)).replace(/\\/g, '/'));
  }
  edges.set(file, out);
}
// Import distance from each route module (breadth-first).
const distances = (start) => { const dist = new Map([[start, 0]]); const queue = [start]; while (queue.length) { const f = queue.shift(); for (const n of edges.get(f) || []) if (!dist.has(n)) { dist.set(n, dist.get(f) + 1); queue.push(n); } } return dist; };
const owners = JSON.parse(readFileSync(join(root, 'architecture/route-owners.json'), 'utf8')).routes;
const routeDist = Object.entries(owners).map(([route, o]) => [route, (String(o.nativeModule || '').match(/src\/[\w/.-]+\.js/) || [null])[0]]).filter(([, m]) => m && text.has(m)).map(([route, m]) => [route, distances(m)]);
// A hit belongs to the screen(s) whose route module reaches its file in the fewest imports (ties keep every nearest
// screen); a file no route module reaches is the AI panel's (src/ai) or unowned.
const screensOf = (file) => {
  const reached = routeDist.filter(([, d]) => d.has(file)).map(([route, d]) => [route, d.get(file)]);
  if (!reached.length) return [file.startsWith('src/ai/') ? '(AI panel)' : '(not reached from a route module)'];
  const best = Math.min(...reached.map(([, n]) => n));
  return reached.filter(([, n]) => n === best).map(([route]) => route);
};

const isAlias = (file, line) => /market-instruments\.js$|nicknames?\.js$/.test(file) && /names|aliases|\[/.test(line);
const hits = [];
const aliases = [];
for (const [file, src] of text) {
  const lines = src.split('\n');
  let inBlock = false;
  lines.forEach((line, i) => {
    let code = line;
    if (inBlock) { const end = code.indexOf('*/'); if (end < 0) return; code = code.slice(end + 2); inBlock = false; }
    code = code.replace(/\/\*.*?\*\//g, '');
    const open = code.indexOf('/*');
    if (open >= 0) { code = code.slice(0, open); inBlock = true; }
    if (/^\s*(\/\/|\*)/.test(code)) return;
    code = code.replace(/(^|[^:'"`\\])\/\/.*$/, '$1');
    for (const rule of BANNED_SPELLINGS) {
      const re = new RegExp(rule.pattern, `${rule.flags}g`);
      for (const m of code.matchAll(re)) {
        const row = { rule: rule.id, file, line: i + 1, text: code.slice(Math.max(0, m.index - 30), m.index + m[0].length + 30).trim(), screens: screensOf(file) };
        (isAlias(file, code) ? aliases : hits).push(row);
      }
    }
  });
}

const counts = Object.fromEntries(BANNED_SPELLINGS.map((r) => [r.id, hits.filter((h) => h.rule === r.id).length]));
const baseline = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf8')) : null;
if (REPORT) {
  const groups = new Map();
  for (const h of hits) for (const s of h.screens) { if (!groups.has(s)) groups.set(s, []); groups.get(s).push(h); }
  for (const [screen, list] of [...groups].sort((a, b) => b[1].length - a[1].length)) {
    console.log(`\n## ${screen} (${list.length})`);
    for (const h of list) console.log(`- ${h.rule} ${h.file}:${h.line} — ${h.text}`);
  }
  if (aliases.length) console.log(`\nSearch words (not counted): ${aliases.map((a) => `${a.file}:${a.line}`).join(', ')}`);
}
if (JSON_OUT) writeFileSync(JSON_OUT, JSON.stringify({ counts, hits, aliases }, null, 1));
if (UPDATE) {
  writeFileSync(BASELINE, `${JSON.stringify({ schemaVersion: 1, note: 'Ratchet of scripts/ci-display-names-check.mjs: per banned spelling (src/domain/content/display-names.js BANNED_SPELLINGS) the count of hits in src/ may not rise. Lower it with --update-baseline as screens move to the registry names.', counts }, null, 1)}\n`);
  console.log(`[display-names] baseline written: ${JSON.stringify(counts)}`);
  process.exit(0);
}
const failures = baseline ? Object.entries(counts).filter(([id, n]) => n > (baseline.counts?.[id] ?? 0)).map(([id, n]) => `${id}: ${baseline.counts?.[id] ?? 0} → ${n} (${hits.filter((h) => h.rule === id).map((h) => `${h.file}:${h.line}`).join(', ')})`) : ['no baseline; run with --update-baseline'];
if (failures.length) { console.error(`[display-names] FAIL\n${failures.map((f) => `  ${f}`).join('\n')}`); process.exit(1); }
console.log(`[display-names] PASS: ${hits.length} hits in src/ at or under the baseline (${Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', ')}); ${aliases.length} search words not counted.`);
