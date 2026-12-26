// AIO Screener version synchronization gate.
// Treats version.json as the canonical repository revision across config, manifests, Worker config, and CHANGELOG.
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

const versionRe = escapeRe(version);

function report() {
  const failed = failures.splice(0);
  if (!failed.length) return;
  console.error(`Version sync failed. Canonical version: ${version}`);
  failed.forEach((failure) => console.error(` - ${failure}`));
  console.error(`\nFix: run "node scripts/bump-version.mjs ${version}" and commit all resulting changes together, then re-run this check.`);
  process.exit(1);
}

await runSections('version', [
  ['version-sync', async () => {
    const changelog = read('CHANGELOG.md');
    const publicConfig = JSON.parse(read('public-config.json'));
    const architectureRevisionFiles = [
      'architecture/asset-manifest.json',
      'architecture/release-manifest.json',
      'architecture/operations-slo.json',
      'architecture/public-readiness.json',
    ].map((path) => ({ path, data: JSON.parse(read(path)) }));
    const bumpScript = read('scripts/bump-version.mjs');

    check('CHANGELOG.md', new RegExp(`^## ${versionRe}\\b`, 'm').test(changelog), `expected heading for ${version}`);
    check('v57.54 bump-version rewrites no _context document', !/write\(\s*['"`]_context\//.test(bumpScript) && !/write\(\s*['"`](?:CLAUDE|AGENTS)\.md['"`]/.test(bumpScript), 'dated handoffs and ledger frontmatter are frozen history');
    check('bump script canonicalizes one-digit patches', /padStart\(2, '0'\)/.test(bumpScript) && /monotonic|단조 증가/.test(bumpScript), 'bump-version.mjs must normalize v54.1 to v54.01 and reject regressions');

    check('public-config appRevision', publicConfig.appRevision === version, `expected ${version}`);
    architectureRevisionFiles.forEach(({ path, data }) => {
      check(`${path} appRevision`, data.appRevision === version, `expected ${version}`);
      if (typeof data.workerRevision === 'string') check(`${path} workerRevision`, data.workerRevision === `sw:${version}`, `expected sw:${version}`);
    });
    check('P1155 proxy worker revision', new RegExp(`AIO_APP_REVISION\\s*=\\s*"${versionRe}"`).test(read('worker/wrangler.proxy.toml')), `expected ${version}`);

    report();
    console.log(`Version sync OK: ${version}`);
  }, 'code'],
  ['bump-leaves-public-data', async () => {
    const { runBumpInSandbox, BUMP_SANDBOX_FILES } = await import('./lib/bump-sandbox.mjs');
    const run = runBumpInSandbox({ dataRoot: root });
    check('bump sandbox run', run.status === 0, `bump-version exited ${run.status}: ${run.output.trim().split('\n').slice(-4).join(' | ')}`);
    check('bump sandbox exercised', run.changed.includes('version.json') && run.changed.includes('public-config.json') && run.publicData.includes('public-data/operations-status.json'), `changed ${run.changed.join(', ') || 'nothing'}`);
    const touchedData = run.changed.filter((rel) => rel.startsWith('public-data/'));
    check('bump leaves public-data', touchedData.length === 0, `bump-version wrote ${touchedData.join(', ')} (producers own public-data/)`);
    const outside = run.changed.filter((rel) => !BUMP_SANDBOX_FILES.includes(rel) && !rel.startsWith('public-data/'));
    check('bump write set', outside.length === 0, `bump-version wrote outside the R1 surfaces: ${outside.join(', ')}`);
    report();
    console.log(`Version bump write set OK: ${run.changed.length} R1 file(s), ${run.publicData.length} public-data artifact(s) untouched`);
  }, 'code'],
]);
