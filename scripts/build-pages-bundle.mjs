// Pages deploy-time bundle/minify step. It rewrites a staged Pages directory in place and never touches the
// repository layout: CI, local serving and every source gate keep reading the unbundled js/ and src/ files.
//
//   node scripts/build-pages-bundle.mjs <staged-pages-dir> [--manifest <out.json>] [--inputs <chunk-inputs.json>]
//
// - js/aio-*.js classic scripts: each file is minified on its own (no bundling, no format wrapper), so their
//   shared global scope, defer order and every top-level name stay exactly as authored. The build fails if any
//   top-level function name of the source is missing from the output.
// - src/: one ESM build of two entries, src/ui/actions/entry.js (the markup dispatcher, run first) and
//   src/app/bootstrap.js, with code splitting, so the lazy-page import() calls become hashed chunks under src/chunks/
//   and the modules both entries reach (the action registry) are one shared chunk. Each entry keeps its path
//   (index.html and sw.js name them). Every other src/**/*.js
//   is removed from the staged copy: no browser code path reaches them (they serve Node CI scripts and the
//   undeployed test harness).
// - src/ui/styles/responsive.css (the one stylesheet index.html links) is bundled with its @import files inlined and
//   minified into src/chunks/responsive-<HASH>.css; index.html's preload and stylesheet links are rewritten to it.
//   The source sheet and the imported files stay in place.
// - The manifest records the sha256 of every rewritten JS file plus index.html, so the live invariant check can
//   prove the served bytes are exactly this build (R280 live re-check; the cross-file name scan cannot read
//   minified files).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import * as esbuild from 'esbuild';

import { GLOBAL_SCRIPTS, CLASSIC_BOOT_SCRIPTS, ESM_ENTRY, EARLY_ENTRY, ESM_ENTRIES, STYLE_ENTRY, HASHED_STYLE_RE, GLOBAL_TARGET, esmBundleOptions, styleBundleOptions, bootOutputs, staticOutputs } from './lib/pages-bundle-config.mjs';

const TOP_LEVEL_FN_RE = /^(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/gm;

const args = process.argv.slice(2);
const distArg = args.find((value) => !value.startsWith('--'));
const manifestIndex = args.indexOf('--manifest');
const manifestPath = manifestIndex >= 0 ? args[manifestIndex + 1] : null;
if (!distArg) {
  console.error('usage: node scripts/build-pages-bundle.mjs <staged-pages-dir> [--manifest <out.json>]');
  process.exit(2);
}
const dist = path.resolve(distArg);
const rel = (file) => path.relative(dist, file).split(path.sep).join('/');
const sha256 = (buffer) => crypto.createHash('sha256').update(buffer).digest('hex');
const gzipSize = (buffer) => zlib.gzipSync(buffer, { level: 9 }).length;
const listFiles = (dir, filter) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const full = path.join(dir, entry.name);
  return entry.isDirectory() ? listFiles(full, filter) : (filter(full) ? [full] : []);
});
const sizeOf = (files) => files.reduce((sum, file) => {
  const buffer = fs.readFileSync(file);
  return { files: sum.files + 1, raw: sum.raw + buffer.length, gzip: sum.gzip + gzipSize(buffer) };
}, { files: 0, raw: 0, gzip: 0 });

for (const file of [...GLOBAL_SCRIPTS, ...ESM_ENTRIES, STYLE_ENTRY, 'index.html']) {
  if (!fs.existsSync(path.join(dist, file))) throw new Error(`staged Pages dir is missing ${file}`);
}
const srcDir = path.join(dist, 'src');
const before = {
  globals: sizeOf(GLOBAL_SCRIPTS.map((file) => path.join(dist, file))),
  modules: sizeOf(listFiles(srcDir, (file) => file.endsWith('.js'))),
  styles: sizeOf(listFiles(path.join(dist, 'src/ui/styles'), (file) => file.endsWith('.css')))
};

// 1. Classic global scripts.
for (const file of GLOBAL_SCRIPTS) {
  const full = path.join(dist, file);
  const source = fs.readFileSync(full, 'utf8');
  const result = await esbuild.transform(source, {
    loader: 'js',
    minify: true,
    charset: 'utf8',
    legalComments: 'none',
    target: GLOBAL_TARGET,
    sourcefile: file,
    logLevel: 'error'
  });
  const outputFunctions = new Set([...result.code.matchAll(/(?:^|[^\w$.])function ([A-Za-z_$][\w$]*)\(/g)].map((match) => match[1]));
  const missing = [...new Set([...source.matchAll(TOP_LEVEL_FN_RE)].map((match) => match[1]))]
    .filter((name) => !outputFunctions.has(name));
  if (missing.length) throw new Error(`${file}: minified output lost top-level function names: ${missing.slice(0, 10).join(', ')}`);
  fs.writeFileSync(full, result.code);
}

// 2. Native ESM graph. Bundle from the pristine staged sources into a temp dir, then swap it in.
const bundleOut = fs.mkdtempSync(path.join(path.dirname(dist), '.aio-esm-bundle-'));
// Input paths resolve relative to the staged dir, so chunk hashes depend only on the shipped code (a data-only
// deploy keeps the same bytes and the service worker's code hash), not on where the runner staged it.
const build = await esbuild.build(esmBundleOptions({ absWorkingDir: dist, outdir: bundleOut }));
if (build.errors.length) throw new Error(`esbuild bundle failed with ${build.errors.length} errors`);
for (const file of listFiles(srcDir, (full) => full.endsWith('.js'))) fs.rmSync(file);
for (const file of listFiles(bundleOut, () => true)) {
  const target = path.join(srcDir, path.relative(bundleOut, file));
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(file, target);
}
fs.rmSync(bundleOut, { recursive: true, force: true });
// Drop directories the removal left empty (css-only directories stay).
const pruneEmpty = (dir) => {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) if (entry.isDirectory()) pruneEmpty(path.join(dir, entry.name));
  if (dir !== srcDir && fs.readdirSync(dir).length === 0) fs.rmdirSync(dir);
};
pruneEmpty(srcDir);

// 3. Stylesheet: inline the @import chain and ship it as src/chunks/responsive-<HASH>.css (esbuild's content hash), so
// the service worker serves it cache-first like the JS chunks instead of re-downloading it after every data deploy
// (Pages resets ETags). Built into a temp dir because the entry is also an input. The unbundled STYLE_ENTRY and its
// imports stay in place: only an index.html cached from before this deploy still names it, and it still renders.
const styleOut = fs.mkdtempSync(path.join(path.dirname(dist), '.aio-style-bundle-'));
const styleBuild = await esbuild.build(styleBundleOptions({ absWorkingDir: dist, outdir: styleOut }));
if (styleBuild.errors.length) throw new Error(`esbuild stylesheet bundle failed with ${styleBuild.errors.length} errors`);
const styleFiles = fs.readdirSync(styleOut).filter((name) => name.endsWith('.css'));
if (styleFiles.length !== 1) throw new Error(`esbuild stylesheet bundle emitted ${styleFiles.length} sheets: ${styleFiles.join(', ')}`);
const styleOutput = `src/chunks/${styleFiles[0]}`;
if (!HASHED_STYLE_RE.test(styleOutput)) throw new Error(`bundled stylesheet ${styleOutput} is not named by its content hash`);
const styleText = fs.readFileSync(path.join(styleOut, styleFiles[0]), 'utf8');
if (/@import\b/.test(styleText)) throw new Error(`${STYLE_ENTRY}: bundled stylesheet still carries an @import`);
fs.mkdirSync(path.join(dist, 'src/chunks'), { recursive: true });
fs.copyFileSync(path.join(styleOut, styleFiles[0]), path.join(dist, styleOutput));
fs.rmSync(styleOut, { recursive: true, force: true });

// 4. Boot set = entry plus the chunks it imports statically (lazy page chunks load on navigation).
const shipped = (file) => rel(path.join(srcDir, path.relative(bundleOut, path.resolve(dist, file))));
const outputs = Object.fromEntries(Object.entries(build.metafile.outputs).map(([file, value]) => [shipped(file), value]));
const bootModules = new Set(bootOutputs(build.metafile).map(shipped));
const earlyModules = staticOutputs(build.metafile, EARLY_ENTRY).map(shipped);
// The registry the dispatcher resolves through must be the module instance the bootstrap graph registers into.
const bootstrapModules = new Set(staticOutputs(build.metafile, ESM_ENTRY).map(shipped));
const registryOwner = Object.keys(outputs).find((file) => Object.hasOwn(outputs[file].inputs || {}, 'src/ui/actions/registry.js'));
if (!registryOwner || registryOwner === EARLY_ENTRY || !earlyModules.includes(registryOwner) || !bootstrapModules.has(registryOwner)
  || Object.values(outputs).filter((value) => Object.hasOwn(value.inputs || {}, 'src/ui/actions/registry.js')).length !== 1) {
  throw new Error(`the action registry is not one chunk shared by ${EARLY_ENTRY} and ${ESM_ENTRY} (in ${registryOwner || 'no output'})`);
}

// 5. v58.80: the module script sits at the end of a ~120 KB (gzip) index.html, so on a 50 KB/s line
// bootstrap.js started only after the whole page had arrived (~13 s) and its static chunks after that (~32 s). The
// boot set is announced as modulepreload (where: see below), so it downloads beside the legacy scripts instead of after
// them. Order: the entry first, then its chunks.
const indexPath = path.join(dist, 'index.html');
// The page itself was ~117 KB gzip, of which ~19 KB were authoring comments and ~45 KB inline <style>. The shipped
// copy drops HTML comments outside <script>/<style> and minifies each inline <style> (no runtime code reads comment
// nodes); the repository file keeps them for authors and source gates.
const rawIndex = fs.readFileSync(indexPath, 'utf8');
const indexParts = rawIndex.split(/(<script\b[\s\S]*?<\/script>|<style\b[\s\S]*?<\/style>)/i);
for (let i = 0; i < indexParts.length; i += 1) {
  const part = indexParts[i];
  if (i % 2 === 0) { indexParts[i] = part.replace(/<!--[\s\S]*?-->/g, ''); continue; }
  if (!/^<style\b/i.test(part)) continue;
  const open = part.slice(0, part.indexOf('>') + 1);
  const css = part.slice(open.length, part.length - '</style>'.length);
  const minified = await esbuild.transform(css, { loader: 'css', minify: true, logLevel: 'error' });
  indexParts[i] = `${open}${minified.code.trim()}</style>`;
}
// The stylesheet's preload and its link name the hashed sheet; exactly those two tags carried the source name.
const styleHrefRe = new RegExp(`\\bhref="(?:\\./)?${STYLE_ENTRY.replace(/[.]/g, '\\.')}"`, 'g');
const styleTags = [];
const indexHtml = indexParts.join('').replace(/<link\b[^>]*>/g, (tag) => {
  const rewritten = tag.replace(styleHrefRe, `href="${styleOutput}"`);
  if (rewritten !== tag) styleTags.push(rewritten);
  return rewritten;
});
const styleRels = styleTags.map((tag) => (/\brel="(preload|stylesheet)"/.exec(tag) || [])[1]).sort().join(',');
if (styleTags.length !== 2 || styleRels !== 'preload,stylesheet' || !/\bas="style"/.test(styleTags.find((tag) => /rel="preload"/.test(tag))))
  throw new Error(`index.html: expected one preload (as="style") and one stylesheet link to ${STYLE_ENTRY}, found ${styleTags.length} (${styleRels})`);
if (indexHtml.includes(STYLE_ENTRY)) throw new Error(`index.html: the bundled page still names ${STYLE_ENTRY}`);
if (/rel="modulepreload"/.test(indexHtml)) throw new Error('index.html already carries modulepreload links (built twice?)');
// The dispatcher's entry and its chunk first (taps wait on them), then the bootstrap entry and the rest.
const earlyChunks = earlyModules.filter((file) => file !== EARLY_ENTRY).sort();
const preloadOrder = [EARLY_ENTRY, ...earlyChunks, ESM_ENTRY, ...[...bootModules].filter((file) => !ESM_ENTRIES.includes(file) && !earlyChunks.includes(file)).sort()];
const preloadLinks = preloadOrder.map((file) => `  <link rel="modulepreload" href="./${file}">`).join('\n') + '\n';
// First-users run-5 (phone, slow 3G): announced in <head>, the boot set (~517 KB gzip) shared the line with the page and its
// one stylesheet, and nothing drew for ~40 s while the bootstrap still waited for every legacy defer script. It is now
// announced just before the module script: the page and stylesheet arrive first (the static shell paints the produced
// verdict), and the modules download beside the legacy scripts found at the same point. The dispatcher's module tag
// comes first and must sit before the bootstrap's (deferred scripts run in document order).
const tagAt = (file) => indexHtml.search(new RegExp(`<script type="module" src="\\./${file.replace(/[.]/g, '\\.')}[^"]*"></script>`));
const earlyTag = tagAt(EARLY_ENTRY);
const moduleTag = tagAt(ESM_ENTRY);
if (earlyTag < 0 || moduleTag < 0 || earlyTag > moduleTag) throw new Error(`index.html: the ${EARLY_ENTRY} module script must come before the ${ESM_ENTRY} one`);
const insertAt = indexHtml.lastIndexOf('\n', earlyTag) + 1;
if (insertAt <= 0) throw new Error('index.html: no module script to announce the boot modules before');
const publishedIndex = indexHtml.slice(0, insertAt) + preloadLinks + indexHtml.slice(insertAt);
fs.writeFileSync(indexPath, publishedIndex);

// The worker uses the actual boot URL (including the classic script query) and bytes for mutable paths.
// The split chunks and the hashed stylesheet already have content-addressed URLs and use a separate cache: offline
// boot needs them present in CHUNK_CACHE (sw.js recoverAppDocument), and activation keeps only this build's sheet.
const classicUrls = [...publishedIndex.matchAll(/<script\b[^>]*\ssrc="\.\/([^"]+)"/g)].map((match) => match[1]);
const shellAssets = [...CLASSIC_BOOT_SCRIPTS.map((file) => {
  const matches = classicUrls.filter((url) => url.split('?')[0] === file);
  if (matches.length !== 1 || !matches[0].includes('?v=')) throw new Error(`Offline boot has no versioned script URL for ${file}`);
  return matches[0];
}), ...ESM_ENTRIES];
const offlineBoot = {
  document: sha256(publishedIndex),
  shell: Object.fromEntries(shellAssets.map((url) => [url, sha256(fs.readFileSync(path.join(dist, url.split('?')[0])))])),
  chunks: [...preloadOrder.filter((file) => !ESM_ENTRIES.includes(file)), styleOutput]
};
const workerPath = path.join(dist, 'sw.js');
const worker = fs.readFileSync(workerPath, 'utf8');
const marker = /^const OFFLINE_BOOT = null;$/m;
if (!marker.test(worker)) throw new Error('sw.js: offline boot placeholder missing');
fs.writeFileSync(workerPath, worker.replace(marker, `const OFFLINE_BOOT = ${JSON.stringify(offlineBoot)};`));

const builtFiles = [...GLOBAL_SCRIPTS, ...Object.keys(outputs).filter((file) => file.endsWith('.js')).sort(), styleOutput, 'index.html'];
const manifest = {
  schemaVersion: 'aio-pages-bundle.v1',
  tool: `esbuild@${esbuild.version}`,
  entry: ESM_ENTRY,
  entries: ESM_ENTRIES,
  stylesheet: styleOutput,
  bootModules: [...bootModules].sort(),
  files: Object.fromEntries(builtFiles.map((file) => [file, sha256(fs.readFileSync(path.join(dist, file)))]))
};
if (manifestPath) fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + '\n');
// v59.70 (2nd batch A, P0): which source modules each shipped chunk carries, for the boot measurement
// (scripts/ci-boot-interaction-check.mjs names the AI corpus and panel chunks by their inputs, not by hashed names).
const inputsIndex = args.indexOf('--inputs');
if (inputsIndex >= 0) fs.writeFileSync(args[inputsIndex + 1], JSON.stringify(Object.fromEntries(Object.entries(outputs).filter(([file]) => file.endsWith('.js')).map(([file, value]) => [file, Object.keys(value.inputs || {}).sort()])), null, 2) + '\n');

const after = {
  globals: sizeOf(GLOBAL_SCRIPTS.map((file) => path.join(dist, file))),
  modules: sizeOf(listFiles(srcDir, (file) => file.endsWith('.js'))),
  bootModules: sizeOf(manifest.bootModules.map((file) => path.join(dist, file))),
  stylesheet: sizeOf([path.join(dist, styleOutput)])
};
const kb = (value) => `${Math.round(value / 1024)} KB`;
const line = (label, value) => `${label}: ${value.files} files, ${kb(value.raw)} raw, ${kb(value.gzip)} gzip`;
console.log(`AIO Pages bundle (${manifest.tool})`);
console.log('  ' + line('global scripts before', before.globals));
console.log('  ' + line('global scripts after ', after.globals));
console.log('  ' + line('src modules before   ', before.modules));
console.log('  ' + line('src modules after    ', after.modules));
console.log('  ' + line('boot module set after', after.bootModules));
console.log('  ' + line('stylesheets before   ', before.styles));
console.log('  ' + line('linked stylesheet    ', after.stylesheet) + ` (${styleOutput})`);
