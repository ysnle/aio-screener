// AIO Screener version synchronization gate.
//
// The project has repeatedly drifted because title, cachebusters, service
// worker version, docs, and changelog were updated independently. This gate
// treats version.json as the canonical version and fails on any mismatch.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runSections } from './lib/gate-sections.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const stripBom = (value) => value.replace(/^\uFEFF/, '');
const read = (path) => stripBom(readFileSync(join(root, path), 'utf8'));
const escapeRe = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const failures = [];
function check(label, condition, detail) {
  if (!condition) failures.push(`${label}: ${detail}`);
}

let version;
try {
  version = JSON.parse(read('version.json')).version;
} catch (error) {
  console.error(`version.json read failed: ${error.message}`);
  process.exit(1);
}

if (!/^v\d{1,3}(?:\.\d{2})?$/.test(version)) {
  console.error(`version.json version has a non-canonical format: ${version} (use v54 or v54.01)`);
  process.exit(1);
}

const versionNumber = version.replace(/^v/, '');
const versionRe = escapeRe(version);

function report() {
  const failed = failures.splice(0);
  if (!failed.length) return;
  console.error(`Version sync failed. Canonical version: ${version}`);
  failed.forEach((failure) => console.error(` - ${failure}`));
  // This gate has repeatedly failed on commits that could not possibly have
  // caused the drift themselves (e.g. an operator-note.json content edit inherited a break
  // left by an earlier incomplete version bump). Print the direct remediation command so
  // whoever sees this failure — including someone with no context on R1 — can fix it in
  // one step instead of re-deriving which of the 7 locations to touch.
  console.error(`\nFix: run "node scripts/bump-version.mjs ${version}" and commit all resulting changes together, then re-run this check.`);
  process.exit(1);
}

// The code locations are one section; the published operations status (a producer rewrites its revision from
// version.json every run) is the other, so a data run checks only the data it publishes.
await runSections('version', [
['version-sync', async () => {
const html = read('index.html');
const core = read('js/aio-core.js');
const sw = read('sw.js');
const changelog = read('CHANGELOG.md');
// Dated handoff documents (MARKET-PRINCIPLES-ATLAS-*-2026-08-10.*, SCREENER-...-HANDOFF-2026-08-12.md)
// and the RULES.md frontmatter target_version are frozen history. They are no longer required to carry the
// current version — requiring it made bump-version relabel stale documents as current on every release.
const publicConfig = JSON.parse(read('public-config.json'));
const architectureRevisionFiles = [
  'architecture/asset-manifest.json',
  'architecture/release-manifest.json',
  'architecture/operations-slo.json',
  'architecture/visual-state-matrix.json',
  'architecture/public-readiness.json',
].map((path) => ({ path, data: JSON.parse(read(path)) }));
const bumpScript = read('scripts/bump-version.mjs');

check('index title', html.includes(`<title>AIO Screener ${version} `), `expected ${version}`);
check('index badge', new RegExp(`id="app-version-badge">${versionRe}<`).test(html), `expected ${version}`);
check('APP_VERSION', core.includes(`APP_VERSION = '${version}'`), `expected ${version}`);
check('service worker', sw.includes(`SW_VERSION = '${version}'`), `expected ${version}`);
// v60.75: agent guides carry no version (CURRENT-STATE.md is canonical); ci-workspace-contract-check refuses one in CLAUDE.md.
check('CHANGELOG.md', new RegExp(`^## ${versionRe}\\b`, 'm').test(changelog), `expected heading for ${version}`);
check('v57.54 bump-version rewrites no _context document (v60.75: nor an agent guide)', !/write\(\s*['"`]_context\//.test(bumpScript) && !/write\(\s*['"`](?:CLAUDE|AGENTS)\.md['"`]/.test(bumpScript) && !/read\(\s*['"`]_context\/(?:MARKET-PRINCIPLES|SCREENER-OPEN-SOURCE|RULES\.md)/.test(bumpScript), 'dated handoffs and ledger frontmatter are frozen history');
check('bump script canonicalizes one-digit patches', /padStart\(2, '0'\)/.test(bumpScript) && /monotonic|단조 증가/.test(bumpScript), 'bump-version.mjs must normalize v54.1 to v54.01 and reject regressions');

check('public-config appRevision', publicConfig.appRevision === version, `expected ${version}`);
architectureRevisionFiles.forEach(({ path, data }) => {
  check(`${path} appRevision`, data.appRevision === version, `expected ${version}`);
  if (typeof data.workerRevision === 'string') check(`${path} workerRevision`, data.workerRevision === `sw:${version}`, `expected sw:${version}`);
});
// The Worker's /health reports this literal; a stale value makes a live probe unable to
// name the revision it actually served (observed: toml v54.37 while the app ran v55.23).
check('P1155 proxy worker revision', new RegExp(`AIO_APP_REVISION\\s*=\\s*"${versionRe}"`).test(read('worker/wrangler.proxy.toml')), `expected ${version}`);
check('CHANGELOG latest release header', new RegExp(`^##\\s+${versionRe}\\b`, 'm').test(changelog), `expected ${version} at the current release boundary`);

const cachebusters = [...html.matchAll(/\?v=([\d.]+)"/g)].map((match) => match[1]);
// Preloads are reusable only when the request URL matches the executed script.
// A bare preload plus a versioned script silently downloads both resources.
// aio-chat is inserted after boot by src/app/chat-loader.js with the aio-core cachebuster, so it
// has no static tag here (architecture/runtime-script-order.json lists it as lazy).
for (const name of ['aio-core', 'aio-data', 'aio-ui']) {
  const url = `./js/${name}.js?v=${versionNumber}`;
  // The legacy scripts are no longer preloaded (they raced the first screen's HTML and stylesheet on slow
  // lines); a preload that does come back must still name the executed URL.
  const preloads = [...html.matchAll(new RegExp(`rel="preload" as="script" href="([^"]*${name}\.js[^"]*)"`, 'g'))].map((match) => match[1]);
  check(`${name} preload parity`, html.includes(`<script src="${url}"`) && preloads.every((href) => href === url), `script and any preload must use ${url}`);
}
const wrongCachebusters = cachebusters.filter((value) => value !== versionNumber);
check(
  'index cachebusters',
  cachebusters.length >= 5 && wrongCachebusters.length === 0,
  `found ${cachebusters.length}, mismatches: ${[...new Set(wrongCachebusters)].join(', ') || 'none'}, expected ${versionNumber}`,
);

report();
console.log(`Version sync OK: ${version} (${cachebusters.length} cachebusters)`);
}, 'code'],
// P2841: public-data/ is the producers'. bump-version wrote the app version into operations-status.json, and every
// parallel-branch merge conflicted there. The bump runs on a sandbox copy (R1 files, scripts/lib, the small public-data
// artifacts) and must change R1 surfaces only; the script before that fix fails this (it rewrote operations-status.json
// appRevision and browser revision).
['bump-leaves-public-data', async () => {
  const { runBumpInSandbox, BUMP_SANDBOX_FILES } = await import('./lib/bump-sandbox.mjs');
  const run = runBumpInSandbox({ dataRoot: root });
  check('bump sandbox run', run.status === 0, `bump-version exited ${run.status}: ${run.output.trim().split('\n').slice(-4).join(' | ')}`);
  check('bump sandbox exercised', run.changed.includes('version.json') && run.changed.includes('index.html') && run.publicData.includes('public-data/operations-status.json'), `changed ${run.changed.join(', ') || 'nothing'}`);
  const touchedData = run.changed.filter((rel) => rel.startsWith('public-data/'));
  check('bump leaves public-data', touchedData.length === 0, `bump-version wrote ${touchedData.join(', ')} (producers own public-data/)`);
  const outside = run.changed.filter((rel) => !BUMP_SANDBOX_FILES.includes(rel) && !rel.startsWith('public-data/'));
  check('bump write set', outside.length === 0, `bump-version wrote outside the R1 surfaces: ${outside.join(', ')}`);
  report();
  console.log(`Version bump write set OK: ${run.changed.length} R1 file(s), ${run.publicData.length} public-data artifact(s) untouched`);
}, 'code'],
]);
