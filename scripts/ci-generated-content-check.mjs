// scripts/ci-generated-content-check.mjs — v61.02 C-06 (w9-shell)
//
// Why: CSS generated content is part of the accessibility tree. A decorative glyph in `content:` ('⌄', '›', '▲ ', '→')
// was read aloud on every fold, row and price ("down-pointing small triangle", "single right-pointing angle quotation
// mark"), and a word in `content:` ('닫기', '펼치기') was a label no assistive name carried. The rule: a text-bearing
// `content:` (a non-blank string or attr()) carries the alt-text form `content: <x> / <alt>` in the same block, with a
// plain declaration before it for engines without the syntax; a word that means something is real text or an
// accessible name instead. Exceptions are the ALLOW list below, each with its reason.
//
// Scope: every stylesheet under src/ui/styles/ and the <style> blocks of index.html. A CSS string inside JS is not
// scanned (research-shell.js and the chat sheet carry their own small sheets; listed in the report as a follow-up).
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// file + a substring of the rule's selector → reason. Keep it short; every entry is a decision.
export const ALLOW = [];

// A card table cell's column name (content: attr(data-label)): on a phone the table is drawn as cards (display:block),
// which drops the header association on some engines; the label is then the only name of the value, so it stays text.
const CARD_TABLE_LABEL = /^attr\(data-label\)(\s*(["'])\s*\2)?$/i;

// Blank strings (spacing, clearfix, a drawn box) and the CSS keywords carry no text.
function textBearing(value) {
  const v = value.trim();
  if (/^(none|normal|""|''|open-quote|close-quote|no-open-quote|no-close-quote|inherit|initial|unset)$/i.test(v)) return false;
  if (/\battr\(/i.test(v) || /\bcounters?\(/i.test(v)) return true;
  for (const m of v.matchAll(/(["'])((?:\\.|(?!\1).)*)\1/g)) if (m[2].replace(/\\[0-9a-f]{1,6}\s?/gi, (e) => /^\\(20|a0|0*a)\s?$/i.test(e) ? '' : 'x').trim()) return true;
  return false;
}
const hasAlt = (value) => /\/\s*(["'])(?:\\.|(?!\1).)*\1\s*$|\/\s*attr\(/i.test(value.trim());

// Yields { selector, decls[], line } for each rule block of a stylesheet (comments stripped, @media bodies descended).
export function* ruleBlocks(css) {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  let depth = 0, start = 0, selectorStart = 0;
  const stack = [];
  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === '"' || ch === "'") { const end = clean.indexOf(ch, i + 1); if (end > i) { i = end; continue; } }
    if (ch === '{') { stack.push({ selector: clean.slice(selectorStart, i).trim(), at: i }); depth++; start = i + 1; selectorStart = i + 1; }
    else if (ch === '}') {
      const open = stack.pop(); depth--;
      if (open) {
        const body = clean.slice(open.at + 1, i);
        if (!/[{}]/.test(body)) yield { selector: open.selector, body, line: clean.slice(0, open.at).split('\n').length };
      }
      selectorStart = i + 1; start = i + 1;
    } else if (ch === ';' && depth === 0) selectorStart = i + 1;
  }
}

export function findings(file, css) {
  const out = [];
  for (const block of ruleBlocks(css)) {
    const decls = [];
    for (const m of block.body.matchAll(/(?:^|;)\s*content\s*:\s*((?:"(?:\\.|[^"])*"|'(?:\\.|[^'])*'|[^;])*)/gi)) decls.push(m[1].replace(/!important\s*$/i, '').trim());
    if (!decls.some(textBearing)) continue;
    if (decls.some(hasAlt)) continue;
    if (decls.every((d) => !textBearing(d) || CARD_TABLE_LABEL.test(d))) continue;
    const allowed = ALLOW.find((a) => a.file === file && block.selector.replace(/\s+/g, ' ').includes(a.selector));
    out.push({ file, line: block.line, selector: block.selector.replace(/\s+/g, ' ').slice(0, 120), value: decls.find(textBearing), allowed: allowed?.reason || null });
  }
  return out;
}

export function scan() {
  const files = readdirSync(join(root, 'src/ui/styles')).filter((n) => n.endsWith('.css')).sort().map((n) => `src/ui/styles/${n}`);
  const all = [];
  for (const file of files) all.push(...findings(file, readFileSync(join(root, file), 'utf8')));
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  for (const m of html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/gi)) {
    const offset = html.slice(0, m.index).split('\n').length - 1;
    for (const f of findings('index.html', m[1])) all.push({ ...f, line: f.line + offset });
  }
  return all;
}

if (import.meta.url === `file://${process.argv[1].replace(/\\/g, '/')}` || process.argv[1]?.endsWith('ci-generated-content-check.mjs')) {
  const all = scan();
  const bad = all.filter((f) => !f.allowed);
  const staleAllow = ALLOW.filter((a) => !all.some((f) => f.allowed && f.file === a.file && f.selector.includes(a.selector)));
  for (const f of bad) console.error(`[generated-content] ${f.file}:${f.line} ${f.selector} { content: ${f.value} } — text without the alt form (content: x / '') or a real label`);
  for (const a of staleAllow) console.error(`[generated-content] stale allow entry: ${a.file} ${a.selector} (no longer matches; delete it)`);
  if (bad.length || staleAllow.length) { console.error(`[generated-content] FAIL ${bad.length} text-bearing content declaration(s) without alt text, ${staleAllow.length} stale allow entr(ies)`); process.exit(1); }
  console.log(`[generated-content] PASS — every text-bearing content: carries alt text (${all.length - bad.length} allowed by reason)`);
}
