import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ciReleaseTrust, isTrustedDeploymentRun, readZipEntry, resolveProvenanceRun } from './deployment-provenance.mjs';
import { fetchJsonWithDeadline, withRetry } from './lib/http-fetch.mjs';
import { telegramDigestBoundary } from './lib/telegram-channels.mjs';
import { publishedCompleteness } from './lib/published-completeness.mjs';
import { ARTIFACT_FRESHNESS, freshnessLedgerPath, freshnessState } from '../src/data/contracts/artifact-freshness.js';
import { dispatchAlertVerdict } from '../worker/data-plane.js';
import { aiUsage } from './build-operations-weekly-review.mjs';
import { aiBudgetFinding } from './lib/operations-weekly-review.mjs';
import { summarizeOperationalChecks, marketAnalysisDiagnostic, aiProviderRefusal, aiRequestRejections, aiReadingOutage, workflowCadence, CADENCE_EVENTS, WATCHDOG_THRESHOLDS, operationalSummary, dataSourceWarnings, deadNewsFeeds } from './lib/operational-health.mjs';

const root = resolve(fileURLToPath(new URL('..', import.meta.url)));
const args = process.argv.slice(2);
const mode = args[args.indexOf('--mode') + 1] || 'observe';
const localVersion = 'v' + JSON.parse(readFileSync(join(root, 'v2/package.json'), 'utf8')).version;
const configRevision = JSON.parse(readFileSync(join(root, 'version.json'), 'utf8')).version;
const endpoints = JSON.parse(readFileSync(join(root, 'architecture', 'worker-endpoints.json'), 'utf8'));
const proxyToml = readFileSync(join(root, 'worker', 'wrangler.proxy.toml'), 'utf8');
const proxyExpectedRevision = proxyToml.match(/^AIO_APP_REVISION\s*=\s*"([^"]+)"/m)?.[1] || null;
const pagesBase = String(process.env.AIO_LIVE_BASE || 'https://ysnle.github.io/aio-screener').replace(/\/$/, '');
// data.json is rewritten every 30 minutes (95% of the gaps between two data commits are within 60 minutes), so 150
// minutes is two missed slots plus a deploy. The channel file keeps the longer limit: a quiet stretch is not an outage.
const maxAgeMinutes = Number(process.env.AIO_LIVE_MAX_AGE_MIN || 150);
const telegramMaxAgeMinutes = Math.max(maxAgeMinutes, 360);
const attempts = mode === 'release' ? 12 : 1;
const delayMs = Number(process.env.AIO_EXTERNAL_RETRY_MS || 5000);
const reportPath = join(root, '.cache', 'aio-qa', 'external-pipeline-status.json');
mkdirSync(dirname(reportPath), { recursive: true });

const sleep = (ms) => new Promise((resolveSleep) => setTimeout(resolveSleep, ms));
async function fetchJson(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { accept: 'application/json', 'cache-control': 'no-cache', ...(options.headers || {}) },
    signal: AbortSignal.timeout(20_000)
  });
  let body = null;
  try { body = await response.json(); } catch {}
  if (!response.ok) throw new Error(`${url} HTTP ${response.status}`);
  return { status: response.status, body, headers: Object.fromEntries(response.headers.entries()) };
}

// The fetch edge of the CI trust check: the run's aio-release-attestation artifact (7-day retention). Listing is public;
// the archive download needs a token with actions:read, which the watchdog and Pages jobs have and a local run may not.
async function readReleaseAttestation(runId, headers) {
  if (!headers.Authorization) return { attestation: null, unavailable: 'reading the aio-release-attestation artifact needs GITHUB_TOKEN with actions:read (not set)' };
  const listing = await fetchJson(`https://api.github.com/repos/ysnle/aio-screener/actions/runs/${runId}/artifacts?name=aio-release-attestation`, { headers });
  const artifact = (listing.body?.artifacts || []).find((entry) => entry.name === 'aio-release-attestation' && entry.expired === false);
  if (!artifact) return { attestation: null, unavailable: 'the run has no unexpired aio-release-attestation artifact' };
  const response = await fetch(artifact.archive_download_url, { headers, signal: AbortSignal.timeout(20_000) });
  if (!response.ok) return { attestation: null, unavailable: `artifact download HTTP ${response.status}` };
  return { attestation: JSON.parse(readZipEntry(Buffer.from(await response.arrayBuffer()), 'aio-release-attestation.json')) };
}

const ageMinutes = (value) => value ? Math.round((Date.now() - new Date(value).getTime()) / 60000) : null;
const result = { schemaVersion: 'aio-external-pipeline.v1', observedAt: null, mode, localVersion, pagesBase, status: 'UNKNOWN', checks: [], warnings: [] };
const check = (id, ok, detail, severity = 'error') => {
  result.checks.push({ id, ok: !!ok, severity, detail });
  return !!ok;
};
const compactRun = (run) => run ? { id: run.id, conclusion: run.conclusion, status: run.status, headSha: run.head_sha, url: run.html_url, updatedAt: run.updated_at } : null;

async function observeOnce() {
  result.checks = [];
  result.warnings = [];
  result.observedAt = new Date().toISOString();
  // V2 serves converted snapshots. Audit producer inputs at the exact deployed commit,
  // independently of the CDN asset and snapshot hash checks in ci-live-invariant-check.
  const release = fetchJson(pagesBase + '/deployment.json');
  const source = async path => {
    const { body } = await release;
    const sha = path === 'v2/package.json' && body?.releaseMode === 'data-overlay' ? body.codeSha : body?.sourceSha;
    if (!/^[a-f0-9]{40}$/.test(sha || '')) throw new Error('No exact release source for ' + path);
    const url = 'https://raw.githubusercontent.com/ysnle/aio-screener/' + sha + '/' + path;
    // Retry only this immutable public input, never an AI request or the entire check.
    const deadlineAt = Date.now() + 40000;
    const data = await withRetry(() => fetchJsonWithDeadline(url, {
      timeoutMs: Math.max(1, Math.min(20000, deadlineAt - Date.now())),
      init: { headers: { accept: 'application/json', 'cache-control': 'no-cache' } },
      statusMessage: status => url + ' HTTP ' + status,
    }), { tries: 3, deadlineAt, onRetry: (error, attempt) =>
      console.warn('[external] retry ' + (attempt + 1) + ' for ' + path + ' (' + (error.status || error.name) + ')') });
    return { body: data };
  };
  const pageNames = ['version', 'deployment', 'config', 'data', 'screener', 'telegram', 'snapshot', 'operations', 'reconciliation'];
  // One missing artifact must not hide every other plane's diagnostics.
  const pagesPromise = Promise.allSettled([
    source('v2/package.json').then(r => ({ ...r, body: { version: 'v' + r.body.version } })),
    release,
    fetchJson(`${pagesBase}/public-config.json`),
    source('public-data/data.json'),
    source('public-data/screener.json'),
    source('public-data/telegram-digest.json'),
    source('public-data/market-snapshot.json'),
    source('public-data/operations-status.json'),
    source('public-data/reconciliation-status.json')
  ]);
  const proxyPromise = fetchJson(`${String(endpoints.proxy.baseUrl).replace(/\/$/, '')}${endpoints.proxy.healthPath || '/health'}`, { headers: { Origin: 'https://ysnle.github.io' } });
  const fastPromise = fetchJson(`${String(endpoints.fastQuotes.baseUrl).replace(/\/$/, '')}${endpoints.fastQuotes.healthPath || '/health'}`);
  const githubWorkflows = {
    ci: 'ci.yml',
    pages: 'pages-deploy.yml',
    refreshMarket: 'refresh-data.yml',
    refreshScreener: 'refresh-screener.yml',
    watchdog: 'data-watchdog.yml',
    deployProxy: 'deploy-ai-proxy.yml',
    deployFast: 'deploy-data-plane.yml'
  };
  const githubHeaders = { 'User-Agent': 'AIO-external-pipeline', ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}) };
  const githubPromise = Promise.allSettled(Object.entries(githubWorkflows).map(async ([id, file]) => {
    const response = await fetchJson(`https://api.github.com/repos/ysnle/aio-screener/actions/workflows/${file}/runs?branch=main&per_page=100`, { headers: githubHeaders });
    const runs = response.body?.workflow_runs || [];
    // Main only (a PR or Dependabot CI failure is not a production verdict), and deploy workflows skip
    // data-refresh commits by design, so a skipped run is not a deployment verdict either.
    // A run cancelled by concurrency (cancel-in-progress on a newer push) is superseded, not a verdict — the same rule as P1598.
    return [id, { latest: runs[0] || null, completed: runs.find((run) => run.status === 'completed' && run.conclusion !== 'skipped' && run.conclusion !== 'cancelled') || null, runs }];
  }));
  // The single watch path. Every artifact a screen reads has a row in its workflow's live freshness ledger; the
  // screens grade the same row with the same freshnessState(), so the watchdog and the badge cannot disagree.
  const ledgerWorkflows = [...new Set(Object.values(ARTIFACT_FRESHNESS).filter((entry) => entry.ledger !== false).map((entry) => entry.workflow))];
  const freshnessPromise = Promise.allSettled(ledgerWorkflows.map((workflow) => source(freshnessLedgerPath(workflow))));
  // The day ledger and the release calendar, for what the published day is missing (published-completeness.mjs).
  const completenessPromise = Promise.allSettled([source('public-data/market-day.json'), source('public-data/macro-calendar.json')]);
  const [pages, proxy, fast, github, freshness, completenessInputs] = await Promise.allSettled([pagesPromise, proxyPromise, fastPromise, githubPromise, freshnessPromise, completenessPromise]);
  if (mode !== 'refresh-deploy' && freshness.status === 'fulfilled') {
    const nowMs = Date.now();
    result.freshness = {};
    freshness.value.forEach((entry, index) => {
      const workflow = ledgerWorkflows[index];
      if (entry.status !== 'fulfilled') {
        // A ledger that is not live yet (before the first v59.70 refresh) is named, not failed.
        check(`freshness-ledger-${workflow} (v59.70)`, false, entry.reason?.message || 'ledger unavailable', 'warning');
        return;
      }
      const rows = entry.value.body?.artifacts || {};
      const graded = Object.entries(ARTIFACT_FRESHNESS)
        .filter(([, spec]) => spec.workflow === workflow && spec.ledger !== false)
        .map(([file]) => [file, rows[file] ? freshnessState(rows[file], nowMs) : 'unknown', rows[file]]);
      result.freshness[workflow] = Object.fromEntries(graded.map(([file, state]) => [file, state]));
      const stale = graded.filter(([, state]) => state === 'stale' || state === 'unknown');
      const late = graded.filter(([, state]) => state === 'late');
      const describe = (rows) => rows.map(([file, state, row]) => `${file}=${state} checkedAt=${row?.checkedAt || 'none'} producer=${row?.producer || ARTIFACT_FRESHNESS[file].producer}`).join('; ');
      check(`freshness-${workflow} (v59.70)`, stale.length === 0, stale.length ? describe(stale) : `${graded.length} artifacts inside staleAfterMinutes`, mode === 'release' ? 'warning' : 'error');
      if (late.length) check(`freshness-${workflow}-late (v59.70)`, false, describe(late), 'warning');
      // A row whose declared clock or basis path no longer resolves cannot be graded on its content.
      const drifted = graded.filter(([, , row]) => Array.isArray(row?.contractDrift) && row.contractDrift.length);
      if (drifted.length) check(`freshness-${workflow}-contract (v59.85)`, false, drifted.map(([file, , row]) => `${file}: ${row.contractDrift.join(', ')} unresolved (src/data/contracts/artifact-freshness.js)`).join('; '), mode === 'release' ? 'warning' : 'error');
    });
  }

  if (pages.status === 'fulfilled') {
    const [version, deployment, config, data, screener, telegram, snapshot, operations, reconciliation] = pages.value.map((entry, index) => {
      if (entry.status === 'fulfilled') return entry.value.body;
      check(`pages-fetch-${pageNames[index]} (P1596)`, false, entry.reason?.message || 'artifact-unavailable');
      return null;
    });
    const dataAge = ageMinutes(data?.meta?.generatedAt);
    const screenerAge = ageMinutes(screener?.asOf);
    const telegramAge = ageMinutes(telegram?.generatedAt);
    result.dataAgeMinutes = dataAge;
    result.pages = { version: version?.version || null, sourceSha: deployment?.sourceSha || null, attestationRunId: deployment?.attestationRunId || null, deploymentRunId: deployment?.deploymentRunId || null, configRevision: config?.appRevision || null, dataAgeMinutes: dataAge, screenerAgeMinutes: screenerAge, telegramAgeMinutes: telegramAge, snapshotRevision: snapshot?.revision || null, releaseMode: deployment?.releaseMode || 'direct', codeSha: deployment?.codeSha || null };
    check('pages-deployment-identity', deployment?.schemaVersion === 'aio-deployment.v1' && /^[0-9a-f]{40}$/.test(deployment?.sourceSha || '') && deployment?.appRevision === version?.version && Number.isInteger(deployment?.attestationRunId) && Number.isInteger(deployment?.deploymentRunId), JSON.stringify(result.pages));
    if (mode === 'release') check('pages-exact-expected-sha', !!process.env.AIO_EXPECTED_SHA && deployment?.sourceSha === process.env.AIO_EXPECTED_SHA, `live=${deployment?.sourceSha || 'missing'} expected=${process.env.AIO_EXPECTED_SHA || 'missing'}`);
    check('pages-version-config', version?.version && config?.appRevision === configRevision, `expected=${configRevision} config=${config?.appRevision || 'missing'}`);
    // A data-overlay release keeps the data current on the last code that passed full push CI; the newer code is
    // still unreleased, so this stays an error and names why.
    const overlayNote = deployment?.releaseMode === 'data-overlay' ? ` (data overlay on code ${String(deployment.codeSha || '').slice(0, 12)}: the newest code commit has no successful full push CI)` : '';
    check('pages-repository-revision', version?.version === localVersion, `live=${version?.version || 'missing'} local=${localVersion}${overlayNote}`);
    if (mode !== 'refresh-deploy') {
      // A source release ships the data of its attested SHA; whether the producers have kept that data current is
      // the watchdog's verdict. As release errors, a stalled producer also failed every code deploy (11/01~11/03: 13 of 14
      // red Pages runs), and the failed deploy run then failed the watchdog's provenance check as well.
      const dataPlaneSeverity = mode === 'release' ? 'warning' : 'error';
      check('pages-data-freshness', Number.isFinite(dataAge) && dataAge <= maxAgeMinutes, `age=${dataAge}m max=${maxAgeMinutes}m`, dataPlaneSeverity);
      check('pages-data-quality', Number(data?.meta?.symbolsOk) >= WATCHDOG_THRESHOLDS.minSymbolsOk && data?.meta?.newsOk === true && Number(data?.meta?.newsCount) >= WATCHDOG_THRESHOLDS.minNewsCount, `symbols=${data?.meta?.symbolsOk || 0} news=${data?.meta?.newsCount || 0}`);
      check('pages-screener-freshness', Number.isFinite(screenerAge) && screenerAge <= WATCHDOG_THRESHOLDS.screenerMaxAgeMinutes && Number(screener?.ok) > 0 && Number(screener?.universe) >= Number(screener?.ok), `age=${screenerAge}m ok=${screener?.ok || 0}/${screener?.universe || 0}`, dataPlaneSeverity);
      check('pages-telegram-freshness', Number.isFinite(telegramAge) && telegramAge <= telegramMaxAgeMinutes, `age=${telegramAge}m max=${telegramMaxAgeMinutes}m`, dataPlaneSeverity);
      check('pages-market-snapshot', snapshot?.status === 'published' && snapshot?.coverage?.tier0Required === 16 && snapshot?.coverage?.tier0Observed === 16, `status=${snapshot?.status} coverage=${snapshot?.coverage?.tier0Observed}/${snapshot?.coverage?.tier0Required}`);
      check('pages-operations', !!operations?.generatedAt && !!operations?.planes?.durable?.status && operations?.reconciliation?.categoryCount === 22, `overall=${operations?.overall || 'missing'}`);
      check('pages-reconciliation', reconciliation?.categories?.length === 22 && !!reconciliation?.revision, `categories=${reconciliation?.categories?.length || 0}`);
      // One public channel's preview stopped parsing (aetherjapanresearch, "first page parsed no posts"
      // from 20:52Z) and this error check failed every release verification while the other three channels and the
      // digest were healthy. Coverage tolerates one failing expected channel; any failing channel stays visible as a warning.
      // A retired channel's row is published for lineage but not fetched; only expected channels count.
      const telegramChannels = telegramDigestBoundary(telegram).activeRows;
      const telegramFailing = telegramChannels.filter((channel) => channel.error || !Number.isFinite(Number(channel.lastPostId)));
      check('pages-telegram-coverage', Number(telegram?.count) >= WATCHDOG_THRESHOLDS.minTelegramCount && telegramChannels.length > telegramFailing.length && telegramFailing.length <= WATCHDOG_THRESHOLDS.maxFailingTelegramChannels, `count=${telegram?.count || 0} channels=${telegramChannels.length} healthy=${telegramChannels.length - telegramFailing.length}`);
      check('pages-telegram-channels (v59.09)', telegramChannels.length > 0 && !telegramFailing.length, telegramFailing.map((channel) => `${channel.channel}: ${channel.error || 'no lastPostId'}`).join('; ') || `channels=${telegramChannels.length}`, 'warning');
      if (!data?.meta?.fearGreedOk) result.warnings.push('live Fear & Greed provider is degraded; static fallback is active');
      if (!data?.meta?.fredHasKey || !data?.meta?.fredFetchOk) result.warnings.push('live FRED enrichment is unavailable or degraded');
      if (!data?.meta?.marketAnalysisOk) result.warnings.push(`live LLM market analysis blocked: ${marketAnalysisDiagnostic(data)}; typed fallback is active`);
      // A provider that refuses the shared account (HTTP 401/402/403/429: exhausted credit, revoked key) is an
      // operator action, not a lane that heals itself. On 11/10 the analysis was blocked for 11 h on provider-http-429
      // (credit_balance_exhausted) and only this warning said so; the one alert came from an unrelated deploy's smoke.
      // A validator block (retained or salvaged reading) stays a warning.
      const providerRefusal = aiProviderRefusal(data);
      check('pages-ai-provider-account (v60.18)', !providerRefusal, providerRefusal ? `${providerRefusal}: the AI provider refused the shared account (check its billing/credit and key); the reading shows the typed fallback` : 'provider accepted the last analysis call', dataPlaneSeverity);
      // Any cause that leaves the reading without a fresh verified run for 12 h (a refused route, a cut response, a
      // validator that never passes) is the same outage to the reader as a refused account.
      const outage = aiReadingOutage(data);
      check('pages-ai-reading-outage (v60.90)', !outage.analysisOut, outage.analysisOut ? `no fresh verified market reading for ${Math.round(outage.analysisMs / 3600000)} h: ${outage.reason}` : 'the market reading was verified within 12 h');
      if (outage.screens.length) result.warnings.push(`screen readings blocked for 24 h or more: ${outage.screens.join(', ')}`);
      // A refused request body is a code defect, not an outage of the page: it goes to the upkeep issue (held row).
      const rejected = aiRequestRejections(data, await source('public-data/event-briefs.json').catch(() => null));
      if (rejected.length) {
        result.warnings.push(`AI request refused as invalid: ${rejected.join('; ')}`);
        if (process.env.AIO_QA_HELD_CHECKS_FILE) appendFileSync(process.env.AIO_QA_HELD_CHECKS_FILE, `${JSON.stringify({ id: 'ai-request-rejected', cause: rejected.join('; ').slice(0, 400) })}\n`);
      }
      result.warnings.push(...dataSourceWarnings(data));
      const deadFeeds = deadNewsFeeds(data);
      check('pages-news-feeds-alive (v58.29)', deadFeeds.length === 0, deadFeeds.length ? `no usable item for 72h+: ${deadFeeds.join(', ')}` : 'every news feed produced a current item within 72h', dataPlaneSeverity);
      // What the published day itself is missing: a price asset without a fact, a session whose ranked moves carry no
      // cause at all (failures); a large move without a reason, a past release without a result (warnings).
      const [dayEntry, calendarEntry] = completenessInputs.status === 'fulfilled' ? completenessInputs.value : [];
      const day = dayEntry?.status === 'fulfilled' ? dayEntry.value.body : null;
      const completeness = publishedCompleteness({ day, macroCalendar: calendarEntry?.status === 'fulfilled' ? calendarEntry.value.body : null, data });
      result.completeness = completeness.counts;
      // A move without a cause is a gap in the day's content, not a stopped site: it goes to the held-check list (the
      // run's annotations and summary) and the warnings, and only a missing or stale ledger turns the watchdog red.
      const contentGaps = completeness.content || [];
      const structural = completeness.failures.filter((line) => !contentGaps.includes(line));
      if (contentGaps.length) {
        result.warnings.push(...contentGaps.map((line) => `content gap: ${line}`));
        if (process.env.AIO_QA_HELD_CHECKS_FILE) appendFileSync(process.env.AIO_QA_HELD_CHECKS_FILE, `${JSON.stringify({ id: 'published-completeness', cause: contentGaps.join('; ').slice(0, 400) })}\n`);
      }
      check('pages-published-completeness (v60.91)', structural.length === 0, structural.length ? structural.join('; ') : `${completeness.counts.causedMoves}/${completeness.counts.rankedMoves} ranked moves carry a cause; every ledger asset has a price fact`, dataPlaneSeverity);
      result.warnings.push(...completeness.warnings);
    }
  } else {
    check('pages-fetch', false, pages.reason?.message || String(pages.reason));
  }

  if (mode !== 'refresh-deploy') {
    if (proxy.status === 'fulfilled') {
      const health = proxy.value.body;
      result.proxy = { revision: health?.revision || null, sourceSha: health?.sourceSha || null, ready: health?.ai?.ready === true, authority: health?.ai?.authorityJurisdiction || null };
      check('proxy-health', health?.ok === true && health?.ai?.configured === true && health?.ai?.quotaConfigured === true && health?.ai?.authorityReady === true && health?.ai?.authorityJurisdiction === 'us' && health?.ai?.ready === true, JSON.stringify(result.proxy));
      check('proxy-exact-source-identity', /^[0-9a-f]{40}$/.test(health?.sourceSha || ''), `sourceSha=${health?.sourceSha || 'missing'}`);
      // Release mode: the AI-proxy workflow deploys concurrently and owns its own smoke + rollback, so a
      // revision lag observed from the Pages deploy is a warning there, not a failed release.
      check('proxy-source-revision', !proxyExpectedRevision || health?.revision === proxyExpectedRevision, `live=${health?.revision || 'missing'} source=${proxyExpectedRevision || 'missing'}`, mode === 'release' ? 'warning' : 'error');
    } else check('proxy-fetch', false, proxy.reason?.message || String(proxy.reason));
    // v60.96: the AI month was read only by the Monday review. With a reading token in the watchdog's environment
    // (AIO_OPERATOR_TOKEN or AIO_AUTOMATION_TOKEN) the watchdog reads it every run: past the $20 target is an error (the
    // alert issue), 80% a warning. Logs are public, so only the status and the review's note are printed, never amounts.
    if (mode === 'watchdog' && (process.env.AIO_OPERATOR_TOKEN || process.env.AIO_AUTOMATION_TOKEN)) {
      const usage = await aiUsage(fetch, process.env.AIO_OPERATOR_TOKEN, process.env.AIO_AUTOMATION_TOKEN).catch(() => ({ configured: true }));
      const finding = aiBudgetFinding(usage);
      const overTarget = Number.isSafeInteger(usage.monthlyReservedMicroUsd) && Number.isSafeInteger(usage.monthlyBudgetMicroUsd) && usage.monthlyReservedMicroUsd > usage.monthlyBudgetMicroUsd;
      check('proxy-ai-monthly-budget (v60.96)', finding.status === 'CLEAR', `${finding.status}: ${finding.note}`, overTarget ? 'error' : 'warning');
    }

    if (fast.status === 'fulfilled') {
      const health = fast.value.body;
      const coverage = health?.coverage || health?.heartbeat?.coverage || {};
      const required = Number(coverage.tier0Required ?? coverage.required);
      const observed = Number(coverage.tier0Observed ?? coverage.observed);
      result.fast = { revision: health?.revision || null, sourceSha: health?.sourceSha || null, coverage: `${observed}/${required}` };
      check('fast-plane-health', health?.ok === true && required === 16 && observed === required, JSON.stringify(result.fast));
      check('fast-plane-exact-source-identity', /^[0-9a-f]{40}$/.test(health?.sourceSha || ''), `sourceSha=${health?.sourceSha || 'missing'}`);
      // v60.96: the Worker and its one PAT are the only reliable driver of refresh-data, the watchdog and event-briefs
      // (GitHub's own cron delivered 6 of 98 refresh slots in 48 h), so a refused token, two refresh cycles without an
      // accepted dispatch, or a token expiring within 21 days fail here; the verdict lives beside the receipt it reads.
      // Not configured stays a warning: the GitHub schedule still runs.
      for (const row of dispatchAlertVerdict(health?.schedulerDispatch, Date.now())) check(row.id, row.ok, row.detail, mode === 'watchdog' ? row.severity : 'warning');
      // v60.96: a slot whose instrument failed now publishes the others and carries that one over (named, not failed).
      const carried = health?.heartbeat?.retainedInstruments;
      if (Array.isArray(carried) && carried.length) result.warnings.push(`fast plane carried previous quotes for ${carried.join(', ')} (fresh ${health.heartbeat.freshObserved}/${required})`);
      if (health?.schedulerDispatch?.configured) {
        const receipt = health.schedulerDispatch.lastObservation;
        const receiptAge = ageMinutes(receipt?.observedAt);
        check('fast-plane-refresh-dispatch-observation (P1595)', Number.isFinite(receiptAge) && receiptAge >= 0 && receiptAge <= 65
          && ['accepted', 'workflow-active', 'recent-success'].includes(receipt?.reason), `reason=${receipt?.reason || 'not-observed'} age=${receiptAge}m; acceptance is not execution`, 'warning');
        // The dispatcher skipping slots for an 'active' run while the published data ages is a stuck run, not a busy one
        // (2026-12-07: a run queued with no job held every slot for 17 hours and this check passed throughout).
        const stuck = receipt?.reason === 'workflow-active' && Number(result.dataAgeMinutes) > 90;
        check('fast-plane-refresh-dispatch-not-blocked', !stuck, stuck ? `the dispatcher skipped its slot for run ${receipt?.runId || 'unknown'} while the published data is ${result.dataAgeMinutes}m old` : `reason=${receipt?.reason || 'not-observed'} dataAge=${result.dataAgeMinutes ?? 'unknown'}m${receipt?.abandonedRunId ? ` (ignored abandoned run ${receipt.abandonedRunId})` : ''}`);
      }
    } else check('fast-plane-fetch', false, fast.reason?.message || String(fast.reason));

    if (github.status === 'fulfilled') {
      result.github = {};
      const observedWorkflowRuns = {};
      github.value.forEach((entry, index) => {
        const workflowId = Object.keys(githubWorkflows)[index];
        if (entry.status !== 'fulfilled') {
          result.warnings.push(`GitHub ${workflowId} observation unavailable: ${entry.reason?.message || String(entry.reason)}`);
          return;
        }
        const [id, workflowRuns] = entry.value;
        observedWorkflowRuns[id] = workflowRuns;
        const latest = workflowRuns.latest;
        const run = workflowRuns.completed;
        result.github[id] = {
          latest: compactRun(latest),
          lastCompleted: compactRun(run)
        };
        if (['refreshMarket', 'watchdog'].includes(id)) {
          const cadence = workflowCadence(workflowRuns.runs, id === 'refreshMarket'
            ? { maxAgeMinutes: WATCHDOG_THRESHOLDS.refreshMarketCadenceMinutes }
            : { maxAgeMinutes: WATCHDOG_THRESHOLDS.watchdogCadenceMinutes, events: [...CADENCE_EVENTS, 'workflow_run'] });
          result.github[id].cadence = cadence;
          check(`github-${id}-cadence (P1596)`, cadence.ok, JSON.stringify(cadence), 'warning');
        }
        const isCurrentReleaseRun = mode === 'release' && id === 'pages' && ['in_progress', 'queued'].includes(latest?.status) && (!process.env.GITHUB_RUN_ID || String(latest.id) === String(process.env.GITHUB_RUN_ID));
        // The watchdog cannot certify itself — treating its own previous failure as an error latched every
        // later run red after one upstream failure (observed 6 consecutive failures, 2026-10-11~12).
        const selfObservation = mode === 'watchdog' && id === 'watchdog';
        // Release mode: only the attested CI run stays an error. A previous cancelled/failed Pages run must
        // not fail a successful deploy; pages-exact-expected-sha and provenance checks stay errors below.
        // Every other watched workflow owns its own failure issue (operations-alert.yml, scripts/operations-alert/reconcile.mjs:
        // one issue per failure episode, closed on recovery and never reopened; the next failure opens a new issue). As errors here they made the watchdog repeat those failures: 322 of 349 red watchdog runs in 8 days
        // (10-23~31). The watchdog still names them, and stays red for what only it sees: the live site, deploy and Workers.
        const ownedElsewhere = mode === 'watchdog' && id !== 'watchdog';
        const severity = (mode === 'release' && id !== 'ci') || selfObservation || ownedElsewhere ? 'warning' : 'error';
        check(`github-${id}-latest-completed`, run?.conclusion === 'success' || isCurrentReleaseRun, run ? `conclusion=${run.conclusion} run=${run.html_url}${latest?.status === 'in_progress' ? ` active=${latest.html_url}` : ''}` : (isCurrentReleaseRun ? `current release=${latest.html_url}` : 'no completed workflow run'), severity);
      });
      if (result.pages?.sourceSha && result.pages?.attestationRunId) {
        // Exact run IDs remain verifiable even when the discovery list is stale/truncated.
        const readExact = async (runId) => (await fetchJson(`https://api.github.com/repos/ysnle/aio-screener/actions/runs/${runId}`, { headers: githubHeaders })).body;
        // The CI run is trusted by the deploy's own rule on its attestation artifact (deployment-provenance.mjs ciReleaseTrust):
        // a dispatched run's head_sha is the branch head at dispatch, not the commit it tested and Pages deployed.
        const ciRunId = result.pages.attestationRunId;
        try {
          const run = await resolveProvenanceRun(observedWorkflowRuns.ci?.runs, ciRunId, readExact);
          const { attestation, unavailable } = await readReleaseAttestation(ciRunId, githubHeaders);
          const trust = ciReleaseTrust({ run, runId: ciRunId, repository: 'ysnle/aio-screener', attestation, unavailable, deployedSha: result.pages.sourceSha });
          // Without a token the artifact cannot be read (local runs); the verdict stays untrusted, as a warning there.
          check('pages-source-matches-attested-ci (v60.21)', trust.trusted, `run=${ciRunId} deployed=${result.pages.sourceSha} ${trust.reason}`, attestation || githubHeaders.Authorization ? 'error' : 'warning');
        } catch (error) {
          check('pages-source-matches-attested-ci (v60.21)', false, `verification-unavailable run=${ciRunId}: ${error.message}`);
        }
        for (const [key, id, name, runs] of [
          ['pages-deployment-run-provenance', result.pages.deploymentRunId, 'Deploy GitHub Pages', observedWorkflowRuns.pages?.runs]
        ]) {
          try {
            const run = await resolveProvenanceRun(runs, id, readExact);
            const currentRelease = name === 'Deploy GitHub Pages' && mode === 'release'
              && String(id) === String(process.env.GITHUB_RUN_ID || '');
            // deployment.json goes live when the deploy step ends, minutes before that run finishes verifying it.
            // A watchdog woken in that window saw status=in_progress and went red (22 of 163 red runs 10/28~11/04); the
            // identity checks stay, and a run that then fails its verification is caught as completed=failure next time.
            const deployInFlight = name === 'Deploy GitHub Pages' && mode === 'watchdog';
            check(key, isTrustedDeploymentRun(run, { repository: 'ysnle/aio-screener', name, sha: result.pages.sourceSha, runId: id, allowInProgress: currentRelease || deployInFlight }),
              `run=${id} sha=${run?.head_sha || 'missing'} conclusion=${run?.conclusion || 'missing'} status=${run?.status || 'missing'}`);
          } catch (error) {
            check(key, false, `verification-unavailable run=${id}: ${error.message}`);
          }
        }
      }
    } else result.warnings.push(`GitHub Actions observation unavailable: ${github.reason?.message || String(github.reason)}`);
  } else if (github.status === 'fulfilled') {
    const ciEntry = github.value[0];
    if (ciEntry?.status === 'fulfilled') {
      const [, workflowRuns] = ciEntry.value;
      const completed = workflowRuns.completed;
      result.github = { ci: { latest: compactRun(workflowRuns.latest), lastCompleted: compactRun(completed) } };
      check('github-ci-latest-completed', completed?.conclusion === 'success', completed ? `conclusion=${completed.conclusion} run=${completed.html_url}` : 'no completed CI run');
    } else result.warnings.push(`GitHub CI observation unavailable: ${ciEntry?.reason?.message || String(ciEntry?.reason || 'unknown')}`);
  }

  // A watchdog run that lands while the Pages deploy of a new version is still running sees the old live
  // version; that is a deploy in flight (warning), not a stale release. A finished deploy keeps the error.
  // Pages runs only after CI attests the pushed SHA, so a watchdog landing while that CI run is still active
  // is the same deploy in flight (observed: three red watchdog runs, each 1-3 minutes after a push, 2026-10-15).
  const activeStates = ['queued', 'in_progress', 'waiting', 'pending', 'requested'];
  const pagesActive = activeStates.includes(result.github?.pages?.latest?.status);
  const ciActive = activeStates.includes(result.github?.ci?.latest?.status);
  const revision = result.checks.find((item) => item.id === 'pages-repository-revision' && !item.ok);
  if (mode === 'watchdog' && revision && (pagesActive || ciActive)) Object.assign(revision, { severity: 'warning', detail: `${revision.detail} (${pagesActive ? `Pages deploy in progress: ${result.github.pages.latest.url}` : `CI for the new push in progress: ${result.github.ci.latest.url}`})` });
  // v57.88 (automation audit): Pages finishes first and wakes the watchdog while Deploy AI proxy (started by the same CI
  // completion) is still running — 15 of 21 red watchdog runs in 7 days were proxy-source-revision for that reason alone.
  const proxyActive = activeStates.includes(result.github?.deployProxy?.latest?.status);
  const proxyLag = result.checks.find((item) => item.id === 'proxy-source-revision' && !item.ok);
  if (mode === 'watchdog' && proxyLag && (proxyActive || ciActive)) Object.assign(proxyLag, { severity: 'warning', detail: `${proxyLag.detail} (${proxyActive ? `AI proxy deploy in progress: ${result.github.deployProxy.latest.url}` : `CI for the new push in progress: ${result.github.ci.latest.url}`})` });
  // v60.96: a data-plane deploy in flight is the one that republishes a rotated dispatch token; its old receipt still reads
  // the refusal until the next slot, so the dispatcher verdicts wait for it the same way.
  const fastDeployActive = activeStates.includes(result.github?.deployFast?.latest?.status);
  for (const item of result.checks) {
    if (mode === 'watchdog' && fastDeployActive && !item.ok && item.severity === 'error' && /^fast-plane-.*\(v60\.96\)$/.test(item.id)) Object.assign(item, { severity: 'warning', detail: `${item.detail} (data-plane deploy in progress: ${result.github.deployFast.latest.url})` });
  }
  const failed = result.checks.filter((item) => !item.ok && item.severity === 'error');
  Object.assign(result, summarizeOperationalChecks(result.checks, result.warnings));
  return failed;
}

let failures = [];
for (let attempt = 1; attempt <= attempts; attempt += 1) {
  failures = await observeOnce();
  result.attempt = attempt;
  if (!failures.length) break;
  if (attempt < attempts) await sleep(delayMs);
}
writeFileSync(reportPath, `${JSON.stringify(result, null, 2)}\n`);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, operationalSummary(result));
console.log(JSON.stringify(result, null, 2));
// The qa runner and the Actions annotation keep only the last lines of this output, which were the tail of the
// GitHub block above; 20 red watchdog runs (11/09-11/15) named no failed check, and the report lived only in an artifact.
// The failed error checks are therefore the last lines printed, one per check.
for (const item of failures) console.log(`[external-pipeline] FAIL ${item.id}: ${String(item.detail || '').replace(/\s+/g, ' ').slice(0, 240)}`);
console.log(`[external-pipeline] report=${reportPath}`);
if (failures.length && mode !== 'observe') process.exit(1);
