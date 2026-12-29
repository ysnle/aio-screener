#!/usr/bin/env node
// Release revision and generated release manifests.
import { runSections } from './lib/gate-sections.mjs';

await runSections('release-revision', [
  ['release-revision', async () => {
    const { createHash } = await import('node:crypto');
    const { existsSync, readFileSync } = await import('node:fs');
    const { join, dirname } = await import('node:path');
    const { fileURLToPath } = await import('node:url');
    const { AI_PROVIDER, AI_MODEL } = await import('../src/domain/ai/worker-contract.js');

    const root = join(dirname(fileURLToPath(import.meta.url)), '..');
    const path = (file) => join(root, file);
    const text = (file) => readFileSync(path(file), 'utf8');
    const json = (file) => JSON.parse(text(file));
    const errors = [];
    const check = (label, condition, detail = '') => { if (!condition) errors.push(`${label}${detail ? `: ${detail}` : ''}`); };
    const sha256 = (value) => createHash('sha256').update(value).digest('hex');

    const requiredFiles = [
      'version.json',
      'v2/package.json',
      'v2/apps/web/index.html',
      'cloudflare-worker-proxy.js',
      'public-data/data.json',
      'public-data/screener.json',
      'public-config.json',
      '.github/workflows/pages-deploy.yml',
      '.github/workflows/ci.yml',
    ];
    requiredFiles.forEach((file) => check(`${file} exists`, existsSync(path(file))));

    if (!errors.length) {
      const version = json('version.json');
      const v2Pkg = json('v2/package.json');
      const worker = text('cloudflare-worker-proxy.js');
      const data = json('public-data/data.json');
      const screener = json('public-data/screener.json');
      const publicConfig = json('public-config.json');
      const pagesWorkflow = text('.github/workflows/pages-deploy.yml');
      const ciWorkflow = text('.github/workflows/ci.yml');

      check('Pages verifies the original CI build and never rebuilds a different snapshot',
        ciWorkflow.includes('site: process.env.V2_SITE') && ciWorkflow.includes('scripts/v2-site-id.mjs')
        && pagesWorkflow.includes('name: ${{ steps.release.outputs.site }}')
        && pagesWorkflow.includes('node scripts/v2-site-id.mjs') && !pagesWorkflow.includes('npm --prefix v2'));

      const { isSnapshotMember } = await import('./lib/snapshot-member.mjs');
      for (const file of ['screener-lookup.json', 'stocks/000660.KS.json', 'stocks/BRK-B.json']) {
        check('expanded snapshot member ' + file, isSnapshotMember(file));
      }
      for (const file of ['manifest.json', 'screener-lookup.js', '../screener-lookup.json', 'stocks/../x.json', 'extra.json']) {
        check('reject unexpected member ' + file, !isSnapshotMember(file));
      }

      const release = {
        schemaVersion: 'local-release-revision-v2',
        appRevision: version.version,
        v2Version: `v${v2Pkg.version}`,
        built: version.built,
        dataRevision: sha256(text('public-data/data.json')),
        screenerRevision: sha256(text('public-data/screener.json')),
        workerRevision: sha256(worker),
        liveCertification: 'unverified-by-local-contract',
      };

      check('version.json has canonical monotonic-format version', /^v\d{1,3}(?:\.\d{2})?$/.test(version.version));
      check('data artifact has generatedAt', Boolean(data.meta?.generatedAt));
      check('screener artifact has asOf and research-only contract', Boolean(screener.asOf) && screener.rankingContract?.tradingSignal === false && screener.rankingContract?.allowedUse === 'research-relative-ranking-only');

      const endpoints = json('architecture/worker-endpoints.json');
      const normalizeUrl = (value) => String(value || '').trim().replace(/\/+$/, '');
      const proxyUrl = normalizeUrl(endpoints.proxy?.baseUrl);
      const routeDecided = (publicConfig.ai?.routeStatus === 'PUBLISHED' && publicConfig.ai?.routeReason === null)
        || (publicConfig.ai?.routeStatus === 'DISABLED' && typeof publicConfig.ai?.routeReason === 'string' && publicConfig.ai.routeReason.length > 0);
      check('v60.50 public config names the Workers in architecture/worker-endpoints.json', /^https:\/\//.test(proxyUrl)
        && normalizeUrl(publicConfig.ai?.workerUrl) === proxyUrl
        && normalizeUrl(publicConfig.marketData?.workerUrl) === proxyUrl
        && normalizeUrl(publicConfig.marketData?.fastQuotes?.baseUrl) === normalizeUrl(endpoints.fastQuotes?.baseUrl),
        JSON.stringify({ ai: publicConfig.ai?.workerUrl, marketData: publicConfig.marketData?.workerUrl, fast: publicConfig.marketData?.fastQuotes?.baseUrl }));
      check('P1421 public AI config is revision-bound, non-secret, and an explicit operator route decision', publicConfig.schemaVersion === 'ai-public-config.v1'
        && publicConfig.appRevision === version.version
        && routeDecided
        && publicConfig.ai?.serverMode === 'shared-worker-only'
        && publicConfig.ai?.chatPolicy === 'shared-worker-only'
        && publicConfig.ai?.provider === AI_PROVIDER
        && publicConfig.ai?.model === AI_MODEL
        && !/(?:ANTHROPIC|OPENAI)_API_KEY/.test(text('public-config.json')));

      const staging = pagesWorkflow.match(/rsync -a [^]*?"\$dist\/" "\$RUNNER_TEMP\/pages-dist\/"/)?.[0] || '';
      check('Pages stages only the v2 runtime and snapshot projections',
        ['/index.html', '/assets/*.js', '/assets/*.css', '/data/latest.json', '/data/snapshots/*/*.json',
          '/data/snapshots/*/stocks/*.json', '/data/snapshots/*/masters/*.json'].every((p) => staging.includes(`--include '${p}'`))
        && staging.includes("--exclude '*'") && !pagesWorkflow.includes('rsync -a js/'));
      check('Pages validates the v2 runtime before upload', /v2\/apps\/web\/dist\//.test(pagesWorkflow)
        && /node scripts\/stage-v2-deployment\.mjs [^\n]*pages-dist[\s\S]*actions\/upload-pages-artifact/.test(pagesWorkflow)
        && !pagesWorkflow.includes('rsync -a js/'));
      check('Pages staging copies public AI config', pagesWorkflow.includes('public-config.json'));
      check('v60.21 Pages stages a Korean missing-page recovery link',
        /\bcp\s+[^\r\n]*\b404\.html\b[^\r\n]*pages-dist/.test(pagesWorkflow)
        && /<html lang="ko">/.test(text('404.html'))
        && /href="\/aio-screener\/#home"/.test(text('404.html')));
      const shareImage = existsSync(path('og-image.png')) ? readFileSync(path('og-image.png')) : Buffer.alloc(0);
      check('v60.21 Open Graph and X use a staged 1200×630 PNG',
        /\bcp\s+[^\r\n]*\bog-image\.png\b[^\r\n]*pages-dist/.test(pagesWorkflow)
        && ['og:image', 'twitter:image'].every((name) => text('v2/apps/web/index.html').includes(`"${name}" content="https://ysnle.github.io/aio-screener/og-image.png"`))
        && shareImage.length >= 24 && shareImage.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
        && shareImage.readUInt32BE(16) === 1200 && shareImage.readUInt32BE(20) === 630);
      check('Pages artifact excludes bulk ledgers',
        /--exclude 'sec-fundamentals\.json'/.test(pagesWorkflow)
        && /--exclude 'masters\/managers\/'/.test(pagesWorkflow));
      check('release revision has all source hashes', Object.values(release).every((value) => value !== null && value !== undefined && value !== ''));
      console.log(JSON.stringify(release, null, 2));
    }

    if (errors.length) {
      console.error(`Release revision contract failed (${errors.length})`);
      errors.forEach((error) => console.error(`- ${error}`));
      process.exit(1);
    }
    console.log('Release revision contract OK');
  }, 'data'],
  ['release-manifests-code-only', async () => {
    const { readFileSync } = await import('node:fs');
    const DATA_FIELDS = ['dataRevision', 'dataGeneratedAt', 'dataCycleId', 'dataCycleManifestRevision', 'generatedAt'];
    for (const file of ['architecture/asset-manifest.json', 'architecture/release-manifest.json']) {
      const carried = DATA_FIELDS.filter((field) => Object.prototype.hasOwnProperty.call(JSON.parse(readFileSync(file, 'utf8')), field));
      if (carried.length) throw new Error(`[release-manifests-code-only] ${file} carries data-owned field(s) ${carried.join(', ')}; the data revision lives in public-data/operations-status.json`);
    }
    console.log('[release-manifests-code-only] OK: asset/release manifests carry no data revision fields');
  }, 'code'],
  ['release-rollback-invariants', async () => {
    const { readFileSync } = await import('node:fs');
    const manifest = JSON.parse(readFileSync('architecture/asset-manifest.json', 'utf8'));
    if (!manifest.rollback?.appDataIndependent || !manifest.rollback?.workerCacheIndependent) throw new Error('[release-rollback-invariants] rollback independence missing');
    if (!Array.isArray(manifest.immutableRuntime) || !manifest.immutableRuntime.includes('v2/apps/web/src/**')) throw new Error('[release-rollback-invariants] v2 runtime allowlist missing');
    console.log(`[release-rollback-invariants] OK: rollback ${manifest.rollback.strategy}, immutableRuntime ${manifest.immutableRuntime.length} pattern(s)`);
  }, 'code'],
]);
