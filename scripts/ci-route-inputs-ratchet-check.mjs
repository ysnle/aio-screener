#!/usr/bin/env node
// Round 11 (arrival-order independence): a block's final text is a function of the data, never of arrival order. Inputs
// land through one signal (src/data/input-landed.js announceInput) and a block repaints through one registration
// (src/ui/route-inputs.js onRouteInputs). This check counts the render entry points in src/ui that still repaint page
// text from a private arrival hook outside that registration:
//
//   event   a listener on a data-arrival event ('aio:historyLoaded', 'aio:serverDataLoaded', 'aio:liveQuotes',
//           'aio:rotationDetailLoaded'): the block hears only the inputs it subscribed to, in the order they come
//   chain   a per-artifact repaint chain: refreshSharedArtifact(...).then(({ changed }) => ...render...) or a loader
//           handed a repaint callback (requestX(root, rerender), loadX(root, () => paint()))
//
// The counts are a ratchet (scripts/route-inputs-ratchet.json): per file they may only fall, and a file not listed may
// add none. `--update` writes the counts reached (run it after moving a block onto the registration, never to admit one).
import { readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const BASELINE = path.join(root, 'scripts/route-inputs-ratchet.json');
const UPDATE = process.argv.includes('--update');
const EXEMPT = new Set(['src/ui/route-inputs.js']);

const EVENT = /['"]aio:(historyLoaded|serverDataLoaded|liveQuotes|rotationDetailLoaded)['"]/g;
const CHAIN = [
  // refreshSharedArtifact(...).then(({ changed }) => { ... render ... })
  /refreshSharedArtifact\([^)]*\)\s*\.then\(\s*\(\s*\{\s*changed[^)]*\)\s*=>[^;]*?\b(?:re)?(?:render|paint|repaint|onChange|update)\w*\s*\(/g,
  // requestX(root, rerender) / requestX(root, () => paint())
  /\brequest[A-Z]\w*\(\s*[\w.?]+\s*,\s*(?:\(\)\s*=>|(?:re)?(?:render|paint|repaint)\w*\b)/g
];

const walk = (dir) => readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((entry) => entry.isDirectory()
  ? walk(`${dir}/${entry.name}`) : entry.name.endsWith('.js') ? [`${dir}/${entry.name}`] : []);

// Comment lines and comment tails are not code; dispatches and removals are not entry points.
const codeLines = (text) => text.split('\n').map((line) => line.replace(/^\s*(?:\/\/|\*|\/\*).*$/, '').replace(/\s\/\/\s.*$/, ''));

export function countEntryPoints(files = walk('src/ui')) {
  const counts = {};
  for (const file of files) {
    if (EXEMPT.has(file)) continue;
    let event = 0, chain = 0;
    for (const line of codeLines(readFileSync(path.join(root, file), 'utf8'))) {
      if (!/dispatchEvent|removeEventListener|CustomEvent\(/.test(line)) event += (line.match(EVENT) || []).length;
      for (const pattern of CHAIN) chain += (line.match(pattern) || []).length;
    }
    if (event || chain) counts[file] = { event, chain };
  }
  return counts;
}

const counts = countEntryPoints();
const total = Object.values(counts).reduce((sum, c) => sum + c.event + c.chain, 0);
const failures = [];
if (UPDATE) {
  writeFileSync(BASELINE, `${JSON.stringify({ schemaVersion: 'route-inputs-ratchet.v1', note: 'Render entry points in src/ui that repaint from a private arrival hook outside src/ui/route-inputs.js. Counts may only fall (scripts/ci-route-inputs-ratchet-check.mjs).', total, files: counts }, null, 2)}\n`);
} else {
  const baseline = existsSync(BASELINE) ? JSON.parse(readFileSync(BASELINE, 'utf8')) : { total: 0, files: {} };
  for (const [file, c] of Object.entries(counts)) {
    const allowed = baseline.files?.[file] || { event: 0, chain: 0 };
    if (c.event > allowed.event) failures.push(`${file}: ${c.event} data-arrival listener(s), ratchet ${allowed.event} — register the block with onRouteInputs (src/ui/route-inputs.js) instead`);
    if (c.chain > allowed.chain) failures.push(`${file}: ${c.chain} per-artifact repaint chain(s), ratchet ${allowed.chain} — announce the input and register the block instead`);
  }
  if (total > (baseline.total ?? 0)) failures.push(`total ${total} entry points, ratchet ${baseline.total}`);
  if (total < (baseline.total ?? 0)) console.log(`route-inputs ratchet: ${total} < ${baseline.total}; lower it with --update`);
}
console.log(JSON.stringify({ ok: !failures.length, total, files: Object.keys(counts).length, failures }, null, 2));
if (failures.length) process.exit(1);
