// Standing invariants re-verified against the LIVE deployed site on a schedule
// independent of new commits. Source gates (ci-structural-check.mjs, ci-architecture-contract-check.mjs)
// prove correctness of the repository at commit time; they cannot prove GitHub Pages/CDN is still
// *serving* that same correct state days later with zero new commits in between. P638/C1 (stale
// deployed Cloudflare Worker route) and P572/R263 (data commits landing while deploy silently
// stopped publishing) both had a fully correct repository while the live site diverged — no local
// gate could have caught either, because nothing in the files those gates read had changed.
//
// Keep this list small and grow it only for root causes a local gate structurally cannot see
// (deploy/CDN/cache/operator-config drift). Do not duplicate checks ci-architecture-contract-check.mjs
// or ci-structural-check.mjs already enforce at commit time — that would double-maintain the same
// fact against two independently-drifting lists. See _context/RULES.md R290.

import { verifyV2Pages } from './lib/verify-v2-pages.mjs';
import { readFileSync } from 'node:fs';
import { evaluateLiveHeader, resolveLiveHeaderPolicy } from './live-header-policy.mjs';

const BASE = String(process.env.AIO_LIVE_BASE || 'https://ysnle.github.io/aio-screener').replace(/\/$/, '');
const errors = [];
const warnings = [];
const check = (label, condition, detail = '') => {
  if (!condition) errors.push(label + (detail ? ': ' + detail : ''));
};
const warn = (label, condition, detail = '') => {
  if (!condition) warnings.push(label + (detail ? ': ' + detail : ''));
};

// 9 of the 7-day Pages deploy failures were this check meeting HTTP 503 (src/chunks/*.js, public-config.json) in
// the first seconds after the deploy step, while ci-external-pipeline-check before it already retries. A 5xx or a network
// error is retried; a 4xx is a real missing file and fails at once.
const RETRY_MS = Number(process.env.AIO_LIVE_RETRY_MS || 5000);
const RETRIES = Number(process.env.AIO_LIVE_RETRIES || 4);
async function fetchResponse(path) {
  for (let attempt = 0; ; attempt += 1) {
    let r = null;
    try { r = await fetch(`${BASE}/${path}`, { headers: { 'cache-control': 'no-cache' } }); }
    catch (error) { if (attempt >= RETRIES) throw new Error(`${path} ${error.message}`); }
    if (r?.ok) return r;
    if (r && (r.status < 500 || attempt >= RETRIES)) throw new Error(`${path} HTTP ${r.status}`);
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
  }
}

async function fetchText(path) {
  return (await fetchResponse(path)).text();
}

async function main() {
  const indexResponse = await fetchResponse('index.html');
  const live = await fetchText('deployment.json');
  const expected = process.env.AIO_STAGED_DEPLOYMENT;
  if (expected && live !== readFileSync(expected, 'utf8')) throw new Error('Live deployment differs from staged release');
  const deployment = JSON.parse(live);
  const version = 'v' + JSON.parse(readFileSync(new URL('../v2/package.json', import.meta.url))).version;
  const configRevision = JSON.parse(readFileSync(new URL('../version.json', import.meta.url))).version;
  check('live deployment exposes an exact source SHA', deployment?.schemaVersion === 'aio-deployment.v1' && /^[0-9a-f]{40}$/.test(deployment?.sourceSha || '') && deployment?.appRevision === version && Number.isInteger(deployment?.attestationRunId) && Number.isInteger(deployment?.deploymentRunId));
  let publicConfig;
  try {
    publicConfig = await verifyV2Pages(deployment, path => path === 'index.html' ? indexResponse : fetchResponse(path), report => {
      console.log('[live-market]', JSON.stringify(report));
      for (const detail of report.warnings) warn('live market coverage', false, detail);
      for (const detail of report.conflicts) check('conflicting live close', false, detail);
    });
  } catch (error) {
    check('live v2 assets and snapshot (R280)', false, error.message);
    publicConfig = JSON.parse(await fetchText('public-config.json'));
  }

  // Public AI is a consumer outcome: a fresh browser must discover the exact
  // healthy Worker route from the deployed config. v60.50: the route is the
  // operator's release-scoped decision (PUBLISHED, or DISABLED with a reason);
  // the Worker health probe below is what tells whether a published route works.
  check('live public AI config matches the live app revision', publicConfig?.appRevision === configRevision, `config=${publicConfig?.appRevision}, expected=${configRevision}`);
  const liveWorkerUrl = String(publicConfig?.ai?.workerUrl || '').trim().replace(/\/+$/, '');
  const liveRoutePublished = /^https:\/\//i.test(liveWorkerUrl) && publicConfig?.ai?.routeStatus === 'PUBLISHED';
  const liveRouteDisabled = publicConfig?.ai?.routeStatus === 'DISABLED'
    && typeof publicConfig?.ai?.routeReason === 'string'
    && publicConfig.ai.routeReason.length > 0;
  check('v60.50 live public AI config exposes an HTTPS shared route or an explicit operator-disabled state', publicConfig?.ai?.serverMode === 'shared-worker-only'
    && publicConfig?.ai?.chatPolicy === 'shared-worker-only'
    && (liveRoutePublished || liveRouteDisabled), JSON.stringify(publicConfig?.ai || {}));
  if (liveRoutePublished) {
    try {
      const workerUrl = liveWorkerUrl;
      const healthResponse = await fetch(`${workerUrl}${publicConfig.ai.healthPath || '/health'}`, { headers: { Origin: 'https://ysnle.github.io', 'cache-control': 'no-cache' } });
      const health = await healthResponse.json();
      check('live public AI Worker deep health is ready', healthResponse.ok && health?.schemaVersion === 'aio-worker-health.v1' && health?.ai?.configured === true && health?.ai?.quotaConfigured === true && health?.ai?.authorityReady === true && health?.ai?.authorityJurisdiction === 'us' && health?.ai?.ready === true, `HTTP ${healthResponse.status} ${JSON.stringify(health?.ai || {})}`);
      check('live public AI Worker exposes its exact source SHA', /^[0-9a-f]{40}$/.test(health?.sourceSha || ''), `sourceSha=${health?.sourceSha || 'missing'}`);
      check('live public AI Worker advertises a positive output cap', Number(health?.ai?.maxTokens) > 0, `maxTokens=${health?.ai?.maxTokens}`);
      check('live public AI Worker CORS matches Pages origin', healthResponse.headers.get('access-control-allow-origin') === 'https://ysnle.github.io', `observed=${healthResponse.headers.get('access-control-allow-origin') || 'missing'}`);
    } catch (error) {
      check('live public AI Worker health request succeeds', false, error?.message || String(error));
    }
  }

  // Predicate 3: compatible edge headers must be observed on the actual response.
  // GitHub Pages does not consume repository `_headers`, so the current github.io
  // origin cannot satisfy this at source level. Keep that readiness criterion
  // OPERATOR_REQUIRED without making the independent data/deploy watchdog permanently
  // red. A custom edge can set LIVE_HEADER_POLICY=enforce to restore hard failure.
  const headerPolicy = resolveLiveHeaderPolicy(BASE, process.env.LIVE_HEADER_POLICY);
  const requiredLiveHeaders = {
    'x-content-type-options': 'nosniff',
    'x-frame-options': 'DENY',
    'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=()',
    'content-security-policy': 'frame-ancestors \'none\''
  };
  for (const [name, expected] of Object.entries(requiredLiveHeaders)) {
    const actual = indexResponse.headers.get(name) || '';
    const result = evaluateLiveHeader(headerPolicy, actual, expected);
    if (result.outcome === 'FAIL') check(`live response header ${name}`, false, `observed=${actual || 'missing'}`);
    else if (result.outcome === 'WARN') warn(`operator-required live response header ${name}`, false, `observed=${actual || 'missing'}; policy=${headerPolicy}`);
  }

  if (errors.length) {
    console.error('Live invariant check failed:');
    for (const e of errors) console.error(`  - ${e}`);
    process.exitCode = 1;
    return;
  }
  if (warnings.length) {
    console.warn('Live invariant operator warnings:');
    for (const warning of warnings) console.warn(`  - ${warning}`);
  }
  console.log(`Live invariant check OK (${BASE}, version=${version}, headerPolicy=${headerPolicy}, warnings=${warnings.length}).`);
}

main().catch(error => { console.error('Live invariant check failed:', error.message); process.exitCode = 1; });
