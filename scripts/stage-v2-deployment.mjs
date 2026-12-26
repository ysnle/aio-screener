// Attach the v2 entry, chunks and snapshot identity to the exact Pages release.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { verifyV2Pages } from './lib/verify-v2-pages.mjs';

const out = process.argv[2];
const { AIO_SOURCE_SHA: sourceSha, AIO_CODE_SHA: codeSha } = process.env;
const attestationRunId = Number(process.env.AIO_ATTESTATION_RUN_ID);
const deploymentRunId = Number(process.env.AIO_DEPLOYMENT_RUN_ID);
const validSha = value => /^[a-f0-9]{40}$/.test(value);
if (!validSha(sourceSha) || (codeSha && !validSha(codeSha)) ||
    ![attestationRunId, deploymentRunId].every(id => Number.isSafeInteger(id) && id > 0)) {
  throw new Error('Missing or invalid Pages release identity');
}
const json = file => JSON.parse(readFileSync(join(out, file), 'utf8'));
const appRevision = 'v' + JSON.parse(readFileSync('v2/package.json', 'utf8')).version;
const attestation = JSON.parse(readFileSync(process.argv[3], 'utf8'));
const releaseMode = codeSha ? 'data-overlay' : 'direct';
if (attestation.schemaVersion !== 'aio-release-attestation.v1' || attestation.testedSha !== sourceSha ||
    attestation.appRevision !== appRevision || attestation.releaseMode !== releaseMode ||
    attestation.codeSha !== (codeSha || undefined) || String(attestation.runId) !== String(attestationRunId) ||
    !/^aio-v2-[a-f0-9]{64}-[1-9][0-9]*$/.test(attestation.site) || attestation.site !== process.env.V2_SITE) {
  throw new Error('Pages release differs from CI attestation');
}
const pointer = json('data/latest.json');
if (!pointer.snapshotId || !/^[\w-]+$/.test(pointer.snapshotId) || pointer.manifestPath !== 'snapshots/' + pointer.snapshotId + '/manifest.json') {
  throw new Error('Invalid snapshot pointer');
}
const assets = readdirSync(join(out, 'assets')).filter(file => /^(?:[\w.-]+\.(?:js|css)|PretendardVariable-[\w-]+\.woff2)$/.test(file)).map(file => 'assets/' + file);
if (!assets.some(file => file.endsWith('.js'))) throw new Error('No v2 entry scripts');
const files = ['index.html', 'sw.js', 'public-config.json', 'data/latest.json', 'data/' + pointer.manifestPath, ...assets];
// Fail closed even when the web build copied unexpected files from public/.
const allowed = new Set([
  ...files,
  '404.html', 'og-image.png', 'robots.txt', 'sitemap.xml', '_headers',
  'manifest.webmanifest', 'sw-v2.js', 'icon.svg', 'apple-touch-icon.png', 'icon-192.png', 'icon-512.png',
]);
const manifest = json('data/' + pointer.manifestPath);
for (const [name, entry] of Object.entries(manifest.files)) {
  if (!/^(?:(?:brief|news-archive|history|screener-core|screener-prev|themes|library)|(?:stocks|masters)\/[\w.^-]+)\.json$/.test(name) ||
      entry.path !== 'snapshots/' + pointer.snapshotId + '/' + name) throw new Error('Unexpected snapshot member: ' + name);
  const file = 'data/' + entry.path;
  const bytes = readFileSync(join(out, file));
  if (entry.bytes !== bytes.length || entry.sha256 !== createHash('sha256').update(bytes).digest('hex')) {
    throw new Error('Snapshot integrity failure: ' + name);
  }
  allowed.add(file);
}
function checkTree(dir = '') {
  for (const item of readdirSync(join(out, dir), { withFileTypes: true })) {
    const path = dir + item.name;
    if (item.isDirectory()) checkTree(path + '/');
    else if (!item.isFile() || !allowed.has(path)) throw new Error('Unexpected Pages file: ' + path);
  }
}
checkTree();
const hashes = Object.fromEntries(files.map(file => [file, createHash('sha256').update(readFileSync(join(out, file))).digest('hex')]));
const deployment = {
  schemaVersion: 'aio-deployment.v1', sourceSha, appRevision, attestationRunId, deploymentRunId,
  site: attestation.site, deployedAt: new Date().toISOString(), releaseMode,
  ...(codeSha ? { codeSha } : {}), snapshotId: pointer.snapshotId,
  bundle: { schemaVersion: 'aio-v2-assets.v1', files: hashes }
};
await verifyV2Pages(deployment, file => new Response(readFileSync(join(out, file))));
writeFileSync(join(out, 'deployment.json'), JSON.stringify(deployment, null, 2) + '\n');
