// Outlines -> per-route markdown, metrics table, duplicate facts, number-heavy sentences.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
const OUT = join(import.meta.dirname, '..');
const dir = join(OUT, 'outlines');
mkdirSync(join(OUT, 'md'), { recursive: true });
const files = readdirSync(dir).filter((f) => f.endsWith('.json') && !f.startsWith('_'));
const NUM = /[+\-−±]?\d[\d,]*(?:\.\d+)?\s?(?:%p|%|bp|배|원|달러|조|억|만|명|일|주|개|곳)?/g;
const rows = [];
const dupReport = {}; const longReport = {};
for (const f of files.sort()) {
  const o = JSON.parse(readFileSync(join(dir, f), 'utf8'));
  const name = f.replace(/\.json$/, '');
  const face = o.blocks.filter((b) => !b.folded);
  const above = face.filter((b) => b.aboveFold);
  const sum = (a, k) => a.reduce((s, b) => s + (b[k] || 0), 0);
  rows.push({ name, key: o.key, vp: o.vp, live: name.startsWith('live-'), screens: +(o.pageHeight / o.vh).toFixed(1), height: o.pageHeight, blocks: o.blocks.length, faceBlocks: face.length, folds: o.blocks.filter((b) => b.kind === 'fold').length, charsAbove: sum(above, 'chars'), charsTotal: sum(face, 'chars'), numsAbove: sum(above, 'numbers'), numsTotal: sum(face, 'numbers'), overflowX: o.docOverflowX, offscreen: o.blocks.filter((b) => b.outOfViewport > 0).length, innerScroll: o.blocks.filter((b) => b.overflowX > 0).length, note: o.note, errors: (o.consoleErrors || []).length });
  // duplicates: (subject word + signed number) pairs printed in 2+ blocks
  const seen = new Map();
  for (const b of face) {
    const keys = new Set();
    for (const m of (b.full || '').matchAll(/([가-힣A-Za-z0-9&()·]{2,14})\s*\(?\s*([+\-−]\d+(?:\.\d+)?(?:%p|%|bp))/g)) keys.add(`${m[1].replace(/[()]/g, '')} ${m[2].replace('−', '-')}`);
    for (const k of keys) { if (!seen.has(k)) seen.set(k, []); seen.get(k).push(`${b.sel.slice(0, 40)}@${b.y}`); }
  }
  dupReport[name] = [...seen.entries()].filter(([, v]) => v.length >= 2).map(([k, v]) => `${k} ×${v.length}: ${v.join(' ; ')}`);
  const longs = [];
  for (const b of face) for (const s of String(b.full || '').split(/(?<=[다요음]\.)\s+|(?<=\.)\s+(?=[가-힣A-Z])/)) { const n = (s.match(NUM) || []).length; if (n > 3 && s.length > 40) longs.push(`[${n}] ${s.slice(0, 220)}`); }
  longReport[name] = longs;
  const md = [`# ${name}`, '', `hash ${o.hash} · viewport ${o.vw}×${o.vh} · page ${o.pageHeight}px (${(o.pageHeight / o.vh).toFixed(1)} screens) · ${o.note}${o.consoleErrors?.length ? ` · console: ${o.consoleErrors.join(' / ')}` : ''}`, '', `Screenshot: shots/${name}.png (fold: shots/${name}-fold.png)`, '', '| # | y px | screen | kind | heading | chars | nums | above fold | folded | first 160 chars |', '|---:|---:|---:|---|---|---:|---:|:-:|:-:|---|'];
  o.blocks.forEach((b, i) => md.push(`| ${i + 1} | ${b.y} | ${b.screen} | ${b.kind} | ${String(b.heading).replace(/\|/g, '/')} | ${b.chars} | ${b.numbers} | ${b.aboveFold ? 'Y' : ''} | ${b.folded ? 'Y' : ''} | ${String(b.text).replace(/\|/g, '/')} |`));
  if (dupReport[name].length) md.push('', '## Same fact in 2+ blocks', '', ...dupReport[name].slice(0, 40).map((x) => `- ${x}`));
  if (longs.length) md.push('', '## Sentences with more than 3 numbers', '', ...longs.slice(0, 40).map((x) => `- ${x}`));
  writeFileSync(join(OUT, 'md', `${name}.md`), md.join('\n') + '\n');
}
writeFileSync(join(OUT, 'outlines', '_metrics.json'), JSON.stringify(rows, null, 1));
const t = ['| state | vp | src | screens | face blocks | folds | chars above fold | chars page | nums above | nums page | doc overflow-x px | inner h-scroll blocks |', '|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|'];
for (const r of rows.sort((a, b) => (a.live - b.live) || a.key.localeCompare(b.key) || a.vp.localeCompare(b.vp))) t.push(`| ${r.key} | ${r.vp} | ${r.live ? 'live' : 'local'} | ${r.screens} | ${r.faceBlocks} | ${r.folds} | ${r.charsAbove} | ${r.charsTotal} | ${r.numsAbove} | ${r.numsTotal} | ${r.overflowX} | ${r.innerScroll} |`);
writeFileSync(join(OUT, 'METRICS.md'), t.join('\n') + '\n');
console.log(t.join('\n'));
