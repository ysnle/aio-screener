// The route axis of scripts/ci-reflection-sweep-check.mjs (I8 "one page, one basis"): each route's blocks, derived from
// architecture/route-owners.json (the route → native page module registry) and the static import graph, never a hand
// list. A block is a src/ui module the route's page reaches (components, the page itself, tabs and folds it imports);
// its readers are the src/domain, src/ai and src/data modules it imports directly. The chat surfaces of a route are the
// src/ai/context and src/ai/tools modules that import a reader module one of the route's blocks imports (what the chat
// is told about the same subject). A block is driven when the sweep calls a function of one of its reader modules and the
// block's own file calls that function; otherwise it is listed as not covered.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { repoRoot } from './repo-fs.mjs';

const IMPORT = /(?:\bfrom\s*|\bimport\s*\(\s*)(['"])(\.{1,2}\/[^'"]+)\1/g;
const rel = (abs) => relative(repoRoot, abs).replace(/\\/g, '/');
const sourceCache = new Map();
export const sourceOf = (file) => { if (!sourceCache.has(file)) sourceCache.set(file, existsSync(join(repoRoot, file)) ? readFileSync(join(repoRoot, file), 'utf8') : ''); return sourceCache.get(file); };
export function importsOf(file) {
  const out = [];
  for (const m of sourceOf(file).matchAll(IMPORT)) {
    const target = rel(resolve(dirname(join(repoRoot, file)), m[2]));
    if (/\.m?js$/.test(target)) out.push(target);
  }
  return [...new Set(out)];
}
/** 1-based line of the first call of `name(` in `file`, or of its import when it is not called by that name. */
export function lineOf(file, name) {
  const lines = sourceOf(file).split('\n');
  const call = lines.findIndex((line) => new RegExp(`\\b${name}\\s*\\(`).test(line) && !/^\s*(?:export\s+)?(?:async\s+)?function\b/.test(line) && !/^\s*import\b/.test(line));
  if (call >= 0) return call + 1;
  const any = lines.findIndex((line) => line.includes(name));
  return any >= 0 ? any + 1 : null;
}

/** { route: { pages, blocks: [{ file, readers: [module files] }], chat: [{ file, readers }] } } */
export function routeBlocks() {
  const owners = JSON.parse(readFileSync(join(repoRoot, 'architecture/route-owners.json'), 'utf8')).routes || {};
  const uiOf = (file) => /^src\/ui\//.test(file);
  const isReader = (file) => /^src\/(domain|ai|data)\//.test(file);
  const chatFiles = ['src/ai/context', 'src/ai/tools'].flatMap((dir) => (existsSync(join(repoRoot, dir)) ? readdirSync(join(repoRoot, dir)).filter((f) => f.endsWith('.js')).map((f) => `${dir}/${f}`) : []));
  const out = {};
  for (const [route, owner] of Object.entries(owners)) {
    const pages = String(owner?.nativeModule || '').match(/src\/[\w/.-]+\.js/g) || [];
    const seen = new Set();
    const queue = pages.filter((file) => existsSync(join(repoRoot, file)));
    // Walk the UI graph only: a page reaches its components and tabs; another route's page is its own route.
    while (queue.length) {
      const file = queue.shift();
      if (seen.has(file)) continue;
      seen.add(file);
      for (const target of importsOf(file)) if (uiOf(target) && !seen.has(target) && !(target.startsWith('src/ui/pages/') && !pages.includes(target) && !target.startsWith(pages[0]?.replace(/\.js$/, '/') || '~'))) queue.push(target);
    }
    const blocks = [...seen].filter((file) => uiOf(file) || pages.includes(file)).sort().map((file) => ({ file, readers: importsOf(file).filter(isReader) }));
    // Fact readers only: the shared helpers (number, date labels, claim composer) do not make a chat file speak about the page.
    const used = new Set(blocks.flatMap((block) => block.readers).filter((file) => /^src\/domain\//.test(file) && !/^src\/domain\/(shared|content)\//.test(file)));
    const chat = chatFiles.map((file) => ({ file, readers: importsOf(file).filter(isReader) })).filter((item) => item.readers.some((reader) => used.has(reader)));
    out[route] = { pages, blocks, chat };
  }
  return out;
}
