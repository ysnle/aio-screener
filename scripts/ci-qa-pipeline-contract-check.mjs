import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { DATA_PUBLISH_SETS } from './lib/data-publish-sets.mjs';
import { GATE_INPUT_CLASSES, runsInDataRun, watchdogGates } from './lib/qa-live-data.mjs';
import { basename } from 'node:path';
import { load } from 'js-yaml';

const read = (path) => readFileSync(path, 'utf8');
const manifest = JSON.parse(read('architecture/qa-pipeline.json'));
const ciSource = read('.github/workflows/ci.yml');
const pagesSource = read('.github/workflows/pages-deploy.yml');
const watchdogSource = read('.github/workflows/data-watchdog.yml');
const refreshDataSource = read('.github/workflows/refresh-data.yml');
const refreshScreenerSource = read('.github/workflows/refresh-screener.yml');
const macroCalendarReviewSource = read('.github/workflows/macro-calendar-review.yml');
const knowledgeCandidateSource = read('.github/workflows/knowledge-build-candidate.yml');
const knowledgeLintWorkflowSource = read('.github/workflows/knowledge-lint.yml');
const exchangeCalendarReviewSource = read('.github/workflows/exchange-calendar-review.yml');
const exchangeCalendarReviewBuilderSource = read('scripts/build-exchange-calendar-review.mjs');
const operationsAlertPolicyConfig = JSON.parse(read('architecture/operations-alert-policy.json'));
const operationsAlertPolicySource = read('scripts/lib/operations-alert-policy.mjs');
const operationsAlertPolicyCheckSource = read('scripts/ci-operations-alert-policy-check.mjs');
const operationsAlertSource = read('scripts/operations-alert/collect-observations.mjs');
const operationsAlertSourceCheck = read('scripts/ci-operations-alert-source-check.mjs');
const operationsStatusSource = read('scripts/build-operations-status.mjs');
const operationsStatusCheckSource = read('scripts/ci-operations-status-check.mjs');
const runnerSource = read('scripts/qa-runner.mjs');
const headlessSource = read('scripts/ci-headless-tests.mjs');
const knowledgeParitySource = read('scripts/ci-knowledge-generated-parity-check.mjs');
const principlesLessonParitySource = read('scripts/ci-knowledge-corpus-check.mjs');
const macroCalendarReviewContractSource = read('scripts/ci-macro-calendar-review-contract-check.mjs');
const knowledgeCandidateWorkflowContract = (manifest.workflowContracts || []).find((contract) => contract.workflow === '.github/workflows/knowledge-build-candidate.yml');
const knowledgeCandidateParityImpactRule = (manifest.impactRules || []).find((rule) => rule.gates?.includes('knowledge-generated-parity'));
const knowledgeLintWorkflowContract = (manifest.workflowContracts || []).find((contract) => contract.workflow === '.github/workflows/knowledge-lint.yml');
const exchangeCalendarReviewWorkflowContract = (manifest.workflowContracts || []).find((contract) => contract.workflow === '.github/workflows/exchange-calendar-review.yml');
const continuitySource = read('scripts/ci-data-continuity-check.mjs');
const dataRefreshAuditSource = read('scripts/ci-data-refresh-audit.mjs');
const workflowSyntaxSource = read('scripts/ci-control-char-check.mjs');
const convergenceSource = read('scripts/ensure-live-convergence.mjs');
const reportQaFailuresSource = read('scripts/report-qa-failures.mjs');
const errors = [];
const check = (label, ok) => { if (!ok) errors.push(label); };

for (const path of ['.github/workflows/ci.yml', '.github/workflows/pages-deploy.yml', '.github/workflows/data-watchdog.yml', '.github/workflows/macro-calendar-review.yml', '.github/workflows/knowledge-build-candidate.yml', '.github/workflows/knowledge-lint.yml', '.github/workflows/exchange-calendar-review.yml', '.github/workflows/deploy-ai-proxy.yml', '.github/workflows/deploy-data-plane.yml']) {
  try { load(read(path)); } catch (error) { errors.push(`${path} YAML parse: ${error.message}`); }
}

check('manifest schema version', manifest.schemaVersion === 'aio-qa-pipeline.v1');
check('fast profile is preflight-only', JSON.stringify(manifest.profiles?.fast) === JSON.stringify(['preflight']));
check('preflight contains no browser startup', (manifest.groups?.preflight?.gates || []).every((gate) => !/(?:from ['"]playwright['"]|chromium\.launch|start-local-node)/.test(read(gate.script))));
check('full profile contains every browser shard', ['browser-unit', 'browser-runtime', 'browser-knowledge', 'browser-resilience', 'browser-viewport', 'browser-surface'].every((group) => manifest.profiles?.full?.includes(group)));
check('watchdog profile covers local and external state', ['watchdog-local', 'external'].every((group) => manifest.profiles?.watchdog?.includes(group)));
const principlesLessonParityGate = (manifest.groups?.knowledge?.gates || []).find((gate) => gate.id === 'knowledge-corpus');
const macroCalendarReviewGate = (manifest.groups?.data?.gates || []).find((gate) => gate.id === 'macro-calendar-review');
const thirteenFSemanticGate = (manifest.groups?.data?.gates || []).find((gate) => gate.id === '13f-semantic-noop');
const operationsAlertPolicyGate = (manifest.groups?.data?.gates || []).find((gate) => gate.id === 'operations-alert-policy');
const operationsAlertSourceGate = (manifest.groups?.cloudflare?.gates || []).find((gate) => gate.id === 'operations-alert-source');
const thirteenFSemanticSource = read('scripts/ci-13f-semantic-hash-check.mjs');
const macroCalendarReviewWorkflowContract = (manifest.workflowContracts || []).find((contract) => contract.workflow === '.github/workflows/macro-calendar-review.yml');
const macroCalendarReviewImpactRule = (manifest.impactRules || []).find((rule) => rule.gates?.includes('macro-calendar-review'));
const principlesLessonBuilderIndex = knowledgeParitySource.indexOf("['scripts/build-principles-lessons.mjs']");
const sourceLessonEnrichmentIndex = knowledgeParitySource.indexOf("['scripts/enrich-knowledge-source-lessons.mjs']");
// This inventory mirrors the parity builders that directly read lesson-library.json.
const principlesLessonConsumerScripts = [
  'scripts/build-knowledge-evidence-registry.mjs',
  'scripts/enrich-knowledge-source-lessons.mjs',
  'scripts/build-integrated-market-ai-framework-knowledge.mjs',
  'scripts/build-knowledge-articles-and-learning-graph.mjs',
  'scripts/audit-knowledge-encyclopedia-depth.mjs',
  'scripts/build-knowledge-route-targets.mjs',
  'scripts/build-ai-knowledge-retrieval-index.mjs',
  'scripts/build-knowledge-coverage-matrix.mjs'
];
const principlesLessonConsumerIndexes = principlesLessonConsumerScripts.map((script) => knowledgeParitySource.indexOf(`['${script}']`));
const principlesLessonConsumerInputsPresent = principlesLessonConsumerScripts.every((script) => /public-data\/principles\/lesson-library\.json/.test(read(script)));
const nathanKnowledgeBuilderIndex = knowledgeParitySource.indexOf("['scripts/build-nathan-framework-knowledge.mjs']");
const conceptManifestBuilderIndex = knowledgeParitySource.indexOf("['scripts/build-knowledge-concept-manifest.mjs']");
const integratedFrameworkBuilderIndex = knowledgeParitySource.indexOf("['scripts/build-integrated-market-ai-framework-knowledge.mjs']");
const mastersRefreshStep = refreshDataSource.match(/      - name: Refresh weekly SEC 13F and daily 13D-G discovery[\s\S]*?(?=\n      - name: )/)?.[0] || '';
check('P1303/R560/QA-DATA-47 Principles lesson builder is inventoried before enrichment and directly gated',
  principlesLessonBuilderIndex >= 0
    && sourceLessonEnrichmentIndex > principlesLessonBuilderIndex
    && knowledgeParitySource.includes("'public-data/principles/lesson-library.json'")
    && principlesLessonParityGate?.script === 'scripts/ci-knowledge-corpus-check.mjs'
    && principlesLessonParitySource.includes('isDeepStrictEqual(generatedD6, canonicalD6)'));
check('P1304/R605/QA-DATA-48 macro candidate workflow and report builder have a direct data gate and workflow contract',
  macroCalendarReviewGate?.script === 'scripts/ci-macro-calendar-review-contract-check.mjs'
    && macroCalendarReviewWorkflowContract?.mode === 'direct'
    && macroCalendarReviewWorkflowContract.requiredScripts?.includes('scripts/build-macro-calendar-review.mjs')
    && macroCalendarReviewContractSource.includes('No automatic apply is enabled'));
check('P1310/R655/QA-DATA-52 knowledge candidate workflow is read-only, exact-checkout, review-only and uses the shared builder inventory',
  knowledgeCandidateWorkflowContract?.mode === 'direct'
    && knowledgeCandidateWorkflowContract.requiredScripts?.includes('scripts/ci-knowledge-generated-parity-check.mjs')
    && knowledgeCandidateSource.includes('contents: read')
    && /ref:\s*\$\{\{\s*github\.sha\s*\}\}/.test(knowledgeCandidateSource)
    && knowledgeCandidateSource.includes('persist-credentials: false')
    && knowledgeCandidateSource.includes("node-version: '24'")
    && knowledgeCandidateSource.includes('CANDIDATE_DIR: ${{ runner.temp }}/')
    && knowledgeCandidateSource.includes('--candidate-dir "$CANDIDATE_DIR"')
    && knowledgeCandidateSource.includes("'public-data/masters/index.json'")
    && knowledgeCandidateSource.includes("'src/ui/pages/principles.js'")
    && knowledgeCandidateSource.includes("'src/ui/pages/atlas.js'")
    && knowledgeCandidateSource.includes("'src/ui/knowledge/learning-controls.js'")
    && knowledgeCandidateSource.includes("'src/ui/navigation/knowledge-route-state.js'")
    && knowledgeCandidateSource.includes("'scripts/lib/atomic-write.mjs'")
    && knowledgeCandidateSource.includes("'scripts/lib/13f-semantic-hash.mjs'")
    && /actions\/checkout@[0-9a-f]{40}/.test(knowledgeCandidateSource)
    && /actions\/setup-node@[0-9a-f]{40}/.test(knowledgeCandidateSource)
    && /actions\/upload-artifact@[0-9a-f]{40}/.test(knowledgeCandidateSource)
    && knowledgeCandidateSource.includes('retention-days: 30')
    && !knowledgeCandidateSource.includes('pull_request_target')
    && !/secrets\.|contents:\s*write|git\s+(?:commit|push)|deploy-pages|wrangler deploy/i.test(knowledgeCandidateSource)
    && knowledgeParitySource.includes('--candidate-dir')
    && knowledgeParitySource.includes('candidateIsInsideWorkspace')
    && knowledgeParitySource.includes('requires a clean checkout')
    && knowledgeParitySource.includes('AIO_SOURCE_SHA must equal the checked-out HEAD SHA')
    && knowledgeParitySource.includes('testedCheckoutSha')
    && knowledgeParitySource.includes('pullRequestHeadSha')
    && knowledgeParitySource.includes('candidateArtifactSha256')
    && knowledgeParitySource.includes('snapshotHashNormalization')
    && knowledgeParitySource.includes('canonicalWorkspaceModified: false'));
check('P1314/R660/QA-DATA-54 isolated knowledge builders reject symlink escapes and helper edits select parity QA',
  knowledgeParitySource.includes('function assertSymlinkFreeTree')
    && knowledgeParitySource.includes('lstatSync')
    && knowledgeParitySource.includes('symlinkGuardFixturePasses')
    && knowledgeParitySource.indexOf('cpSync(root, isolatedRoot') < knowledgeParitySource.indexOf('assertSymlinkFreeTree(isolatedRoot)')
    && knowledgeParitySource.indexOf('assertSymlinkFreeTree(isolatedRoot)') < knowledgeParitySource.lastIndexOf('for (const [script, ...args] of builders)')
    && ['scripts/ci-knowledge-generated-parity-check.mjs', '.github/workflows/knowledge-build-candidate.yml', 'scripts/lib/atomic-write.mjs', 'scripts/lib/13f-semantic-hash.mjs'].every((path) => knowledgeCandidateParityImpactRule?.patterns?.includes(path))
    && knowledgeCandidateParityImpactRule?.groups?.includes('knowledge')
    && knowledgeCandidateParityImpactRule?.gates?.includes('knowledge-generated-parity'));
// v58.77 (pipeline audit QA-01): a change to any file a knowledge builder imports (principles stories/worked shards, research
// packets, route modules) must select the generated-output parity gate. The import closure of the parity builders is
// recomputed here, so a new import cannot fall out of affected QA again.
{
  const globRegex = (pattern) => new RegExp(`^${String(pattern).replace(/[.+^${}()|[\]\\]/g, '\\$&').replaceAll('**', '\u0000').replaceAll('*', '[^/]*').replaceAll('?', '[^/]').replaceAll('\u0000', '.*')}$`);
  const builders = [...knowledgeParitySource.matchAll(/\['(scripts\/[^']+\.mjs)'\]/g)].map((m) => m[1]);
  const seen = new Set();
  const walk = (file) => {
    if (seen.has(file) || !existsSync(file)) return;
    seen.add(file);
    for (const m of read(file).matchAll(/(?:import|export)\s[^'"]*?from\s*['"](\.{1,2}\/[^'"]+)['"]|import\(\s*['"](\.{1,2}\/[^'"]+)['"]\s*\)/g)) {
      const out = [];
      for (const part of `${file.split('/').slice(0, -1).join('/')}/${m[1] || m[2]}`.split('/')) { if (part === '..') out.pop(); else if (part !== '.' && part) out.push(part); }
      walk(out.join('/'));
    }
  };
  builders.forEach(walk);
  const knowledgeGroupHasParity = (manifest.groups?.knowledge?.gates || []).some((gate) => gate.id === 'knowledge-generated-parity');
  const selectsParity = (file) => (manifest.impactRules || []).some((rule) => (rule.patterns || []).some((pattern) => globRegex(pattern).test(file))
    && (rule.gates?.includes('knowledge-generated-parity') || (knowledgeGroupHasParity && rule.groups?.includes('knowledge') && !rule.gates)));
  const unselected = [...seen].filter((file) => !selectsParity(file));
  check(`v58.77 QA-01 every file in the knowledge builders' import closure selects knowledge-generated-parity (${builders.length} builders, ${seen.size} files; missing: ${unselected.join(', ') || 'none'})`,
    builders.length >= 18 && seen.size > builders.length && unselected.length === 0);
}
check('R656/QA-WORKSPACE-13 every CI meta gate has a weekly strict backstop before any severity downgrade',
  knowledgeLintWorkflowContract?.mode === 'direct'
    && knowledgeLintWorkflowContract.requiredScripts?.length > 0
    && knowledgeLintWorkflowContract.requiredScripts.every((script) => knowledgeLintWorkflowSource.includes(`node ${script}`))
    && knowledgeLintWorkflowSource.includes("cron: '13 4 * * 1'")
    && knowledgeLintWorkflowSource.includes('contents: read')
    && knowledgeLintWorkflowSource.includes('persist-credentials: false'));
check('R605/QA-DATA-53 annual exchange calendar reminder is source-bound, fail-closed and least-privilege',
  exchangeCalendarReviewWorkflowContract?.mode === 'direct'
    && exchangeCalendarReviewWorkflowContract.requiredScripts?.includes('scripts/build-exchange-calendar-review.mjs')
    && exchangeCalendarReviewSource.includes("cron: '0 9 1 11 *'")
    && exchangeCalendarReviewSource.includes('workflow_dispatch:')
    && exchangeCalendarReviewSource.includes('ref: ${{ github.sha }}')
    && exchangeCalendarReviewSource.includes('persist-credentials: false')
    && !exchangeCalendarReviewSource.split('jobs:')[0].includes('issues: write')
    && /report:[\s\S]*?permissions:\s*\n\s+contents: read/.test(exchangeCalendarReviewSource)
    && /issue:[\s\S]*?needs: report[\s\S]*?permissions:\s*\n\s+issues: write/.test(exchangeCalendarReviewSource)
    && exchangeCalendarReviewSource.includes('GH_TOKEN: ${{ github.token }}')
    && exchangeCalendarReviewSource.includes('leaving it closed')
    && /actions\/checkout@[0-9a-f]{40}/.test(exchangeCalendarReviewSource)
    && /actions\/setup-node@[0-9a-f]{40}/.test(exchangeCalendarReviewSource)
    && exchangeCalendarReviewBuilderSource.includes('MARKET_CALENDAR_REGISTRY')
    && exchangeCalendarReviewBuilderSource.includes('unknown and fail-closed')
    && !/writeFileSync|fetch\(/.test(exchangeCalendarReviewBuilderSource));
check('P1311/R657/QA-OPS-01 alert policies use 24h, two completed exchange sessions and 80% of the UTC-day Anthropic request cap without relaxing the 12h freshness SLA',
  operationsAlertPolicyGate?.script === 'scripts/ci-operations-alert-policy-check.mjs'
    && [...(operationsAlertPolicyGate.inputs || [])].sort().join('|') === [
      'architecture/operations-alert-policy.json',
      'scripts/lib/operations-alert-policy.mjs',
      'scripts/ci-operations-alert-policy-check.mjs',
      'src/ai/time/market-session.js', 'src/domain/market/session/market-calendar.js',
      'scripts/build-operations-status.mjs',
      'scripts/ci-operations-status-check.mjs'
    ].sort().join('|')
    && operationsAlertPolicyConfig.alerts.siteUnavailable.thresholdMs === 24 * 60 * 60 * 1000
    && operationsAlertPolicyConfig.alerts.siteUnavailable.requiredEvidence.join('|') === 'explicitSiteState|now'
    && operationsAlertPolicyConfig.alerts.siteUnavailable.conditionalEvidence.whenSiteStateIs === 'UNAVAILABLE'
    && operationsAlertPolicyConfig.alerts.siteUnavailable.conditionalEvidence.required.join('|') === 'outageStartedAt'
    && operationsAlertPolicyConfig.alerts.coreArtifactStaleness.staleCompletedSessionsThreshold === 2
    && operationsAlertPolicyConfig.alerts.aiDailyUsage.thresholdPercent === 80
    && operationsAlertPolicyConfig.alerts.aiDailyUsage.capVariable === 'AI_DAILY_CAP'
    && operationsAlertPolicyConfig.alerts.aiDailyUsage.unit === 'requests'
    && operationsAlertPolicyConfig.alerts.aiDailyUsage.dayTimeZone === 'UTC'
    && operationsAlertPolicyConfig.alerts.coreArtifactStaleness.doesNotChangeExistingFreshnessGateHours === 12
    && operationsAlertPolicyConfig.alerts.coreArtifactStaleness.publicationTimestampFallbackOrder.join('|') === 'public-data/market-snapshot.json.generatedAt|public-data/market-snapshot.json.lastSuccessfulAt|public-data/data.json.meta.marketSnapshotLastSuccessfulAt'
    && operationsAlertPolicyConfig.alerts.coreArtifactStaleness.prohibitedTimestampSources.includes('public-data/data.json.meta.generatedAt')
    && operationsAlertPolicyConfig.alerts.coreArtifactStaleness.prohibitedTimestampSources.includes('public-data/data.json.meta.marketSnapshotPublishedAt')
    && operationsAlertPolicyConfig.alerts.coreArtifactStaleness.prohibitedTimestampSources.includes('public-data/operations-status.json.generatedAt')
    && ['siteUnavailable', 'coreArtifactStaleness', 'aiDailyUsage'].every((id) => operationsAlertPolicyConfig.alerts[id].unknownWhen.includes('now-missing-or-invalid'))
    && operationsAlertPolicySource.includes('artifactPublishedAt')
    && operationsAlertPolicySource.includes('resolveMarketCalendarSession')
    && operationsAlertPolicySource.includes("'UNKNOWN'")
    && operationsAlertPolicySource.includes('market-calendar-year-unknown')
    && operationsAlertPolicyCheckSource.includes('one completed session is below the two-session threshold')
    && operationsAlertPolicyCheckSource.includes('DST-adjusted close')
    && operationsAlertPolicyCheckSource.includes('registered Thanksgiving holiday')
    && operationsAlertPolicyCheckSource.includes("krxAtClose.staleSessionDates, ['2026-10-02', '2026-10-06']")
    && operationsAlertPolicyCheckSource.includes('unregistered 2028 calendar year must remain unknown')
    && operationsAlertPolicyCheckSource.includes('must leave input objects unchanged')
    && operationsAlertPolicyCheckSource.includes('missing actual daily request cap is unknown')
    && /MARKET_CYCLE_FRESHNESS_SLA_MS\s*=\s*12\s*\*\s*60\s*\*\s*60\s*\*\s*1000/.test(operationsStatusSource)
    && operationsStatusCheckSource.includes('exact 12-hour cycle boundary was not accepted'));
check('P1311/R657/P1312/R658/P1313/R659/QA-OPS-03 registers private alert source collection with redirect rejection, both exchanges, and summary-only output',
  operationsAlertSourceGate?.script === 'scripts/ci-operations-alert-source-check.mjs'
    && ['scripts/operations-alert/collect-observations.mjs', 'scripts/ci-operations-alert-source-check.mjs', 'scripts/lib/operations-alert-policy.mjs', 'architecture/operations-alert-policy.json', 'architecture/worker-endpoints.json'].every((path) => (operationsAlertSourceGate.inputs || []).includes(path))
    && operationsAlertSource.includes("redirect: 'error'")
    && operationsAlertSource.includes("markets = ['NYSE', 'KRX']")
    && operationsAlertSource.includes('one-or-more-markets-two-session-stale')
    && operationsAlertSourceCheck.includes('private Worker usage fetch rejects redirects')
    && operationsAlertSourceCheck.includes('default collection evaluates both registered NYSE and KRX markets')
    && operationsAlertSourceCheck.includes('output stays summary-only'));
check('P1306/R651/QA-DATA-47 Principles lesson sources precede every direct generated consumer in one build pass',
  principlesLessonBuilderIndex >= 0
    && principlesLessonConsumerInputsPresent
    && principlesLessonConsumerIndexes.every((index) => index > principlesLessonBuilderIndex)
    && nathanKnowledgeBuilderIndex < integratedFrameworkBuilderIndex
    && conceptManifestBuilderIndex < integratedFrameworkBuilderIndex
    && sourceLessonEnrichmentIndex < integratedFrameworkBuilderIndex);
check('P1309/R654/QA-DATA-51 13D/G remains daily while the complete 13F chain runs in filing season, on an unconnected HR/HR-A filing, or by explicit dispatch',
  /cron:\s*'33 7 \* \* \*'/.test(refreshDataSource)
    && mastersRefreshStep.includes('collect-13f-discovery.mjs --ownership-only')
    && /MASTERS_MODE.*operator/.test(mastersRefreshStep)
    && /steps\.daily-lane\.outputs\.due == 'true'/.test(mastersRefreshStep)
    && /pending_13f_hr.*-gt 0/.test(mastersRefreshStep)
    && /in_filing_season.*true/.test(mastersRefreshStep)
    && /date -u \+%u/.test(mastersRefreshStep)
    && /run_full_13f\(\)\s*\{[\s\S]*collect-13f-discovery\.mjs[\s\S]*collect-13f-reference\.mjs[\s\S]*collect-13f-history-rows\.mjs[\s\S]*build-masters-runtime-artifacts\.mjs/.test(mastersRefreshStep)
    && /else[\s\S]*run_full_13f/.test(mastersRefreshStep)
    && mastersRefreshStep.includes('ci-13f-currentness-check.mjs')
    && mastersRefreshStep.includes('ci-masters-contract-check.mjs'));
check('P1309/R654/QA-DATA-51 SEC semantic no-op gate covers volatile clocks, meaningful filing changes, exact raw bytes and all 13F projections',
  thirteenFSemanticGate?.script === 'scripts/ci-13f-semantic-hash-check.mjs'
    && thirteenFSemanticSource.includes('raw-byte-and-semantic-digests-are-independent')
    && thirteenFSemanticSource.includes('semantic-no-op-preserves-existing-bytes')
    && thirteenFSemanticSource.includes('13f-nt-only-does-not-trigger-row-import')
    && thirteenFSemanticSource.includes('13f-filing-window-covers-quarter-end-through-day-45-only')
    && ['accession', 'form', 'amendment', 'rows', 'status', 'coverage', 'last-known-good', 'blocked-state'].every((name) => thirteenFSemanticSource.includes(`['${name}',`))
    && thirteenFSemanticGate.inputs?.includes('scripts/lib/13f-discovery.mjs')
    && thirteenFSemanticGate.inputs?.includes('scripts/build-masters-runtime-artifacts.mjs'));
check('P1305/R605/QA-DATA-48 workflow contract requires scoped tokens and exact-title issue fallback',
  macroCalendarReviewWorkflowContract?.requiredTokens?.includes('GH_TOKEN: ${{ github.token }}')
    && macroCalendarReviewWorkflowContract.requiredTokens.includes('in:title')
    && macroCalendarReviewWorkflowContract.requiredTokens.includes('select(.title == $title)'));
check('P1305/R605/QA-DATA-48 data-gate impact rule covers the macro candidate fetcher and preview transformer',
  macroCalendarReviewImpactRule?.patterns?.includes('scripts/fetch-fred-calendar-candidates.mjs')
    && macroCalendarReviewImpactRule.patterns.includes('scripts/preview-macro-calendar.mjs'));
check('knowledge parity tracks domain dossier outputs without depth-audit workspace writes', knowledgeParitySource.includes("'public-data/knowledge/domain-dossiers.json'")
  && knowledgeParitySource.includes("'public-data/knowledge/domain-dossiers'")
  && !/audit-knowledge-encyclopedia-depth\.mjs',\s*'--write'/.test(knowledgeParitySource));
check('data continuity temp writes are isolated from the workspace cache', continuitySource.includes('process.env.AIO_QA_CACHE_DIR ? path.resolve(process.env.AIO_QA_CACHE_DIR) : os.tmpdir()')
  && !continuitySource.includes("path.join(ROOT, '.cache')"));
check('P1290/R640 data refresh audit promotes only fresh published snapshot lineage', dataRefreshAuditSource.includes("json('public-data/market-snapshot-status.json')")
  && dataRefreshAuditSource.includes('snapshotAudit.publishedAt')
  && dataRefreshAuditSource.includes('snapshotAudit.publishedRevision')
  && dataRefreshAuditSource.includes('snapshotPromotionReady')
  && dataRefreshAuditSource.includes("auditState.A1 === 'OK'")
  && dataRefreshAuditSource.includes('MARKET_SNAPSHOT_MAX_AGE_DAYS')
  && dataRefreshAuditSource.includes('failed attempt was promoted over the published LKG artifact'));

const fetchMarketStepAt = refreshDataSource.indexOf('name: Fetch market data');
const snapshotDiagnosticStepAt = refreshDataSource.indexOf('name: Capture redacted market snapshot diagnostics');
const snapshotDiagnosticUploadAt = refreshDataSource.indexOf('name: Upload failed market snapshot diagnostics');
const fetchTelegramStepAt = refreshDataSource.indexOf('name: Fetch Telegram digest');
check('P1289/R639 refresh-data captures and uploads bounded snapshot diagnostics before independent lanes', fetchMarketStepAt >= 0
  && snapshotDiagnosticStepAt > fetchMarketStepAt
  && snapshotDiagnosticUploadAt > snapshotDiagnosticStepAt
  && snapshotDiagnosticUploadAt < fetchTelegramStepAt
  && /AIO_MARKET_FETCH_OUTCOME:\s*\$\{\{\s*steps\.fetch-market\.outcome\s*\}\}/.test(refreshDataSource)
  && /--write-snapshot-diagnostic/.test(refreshDataSource)
  && /steps\.snapshot-diagnostic\.outputs\.capture\s*==\s*'true'/.test(refreshDataSource)
  && /actions\/upload-artifact@[0-9a-f]{40}/.test(refreshDataSource)
  && /retention-days:\s*7/.test(refreshDataSource));

const dataGroupScriptNames = new Set((manifest.groups?.data?.gates || []).map((gate) => basename(gate.script)));
const runsQaGroup = (source, groupName) => !!groupName
  && new RegExp(`qa-runner\\.mjs\\s+--group\\s+${String(groupName).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`).test(source);
const reachableScriptsForProfile = (profileName, candidateManifest = manifest) => new Set(profileName === 'watchdog'
  ? watchdogGates(candidateManifest).map((gate) => gate.script)
  : (candidateManifest.profiles?.[profileName] || []).flatMap((groupName) => (candidateManifest.groups?.[groupName]?.gates || []).map((gate) => gate.script)));

// A workflow's commit step runs `scripts/publish-data-commit.mjs --set <id>`, which stages the set's paths and
// runs its hook commands (scripts/lib/data-publish-sets.mjs). Those paths and commands are part of what the workflow
// executes, so reachability and required tokens are checked against the workflow text plus the sets it invokes.
function effectiveWorkflowSource(workflowPath) {
  const source = read(workflowPath);
  const sets = Object.entries(DATA_PUBLISH_SETS).filter(([id]) => source.includes(`scripts/publish-data-commit.mjs --set ${id}`));
  return [source, ...sets.map(([id, set]) => [`# publish set ${id}`, ...set.required, ...set.optional, ...set.afterStage, ...set.beforeCommit, ...set.verifyCommit].join('\n'))].join('\n');
}

function validateWorkflowContract(contract, source, candidateManifest = manifest) {
  const contractErrors = [];
  const requiredScripts = Array.isArray(contract?.requiredScripts) ? contract.requiredScripts : [];
  if (!contract?.workflow || !['direct', 'profile', 'group'].includes(contract?.mode) || requiredScripts.length === 0) {
    contractErrors.push('identity/mode/requiredScripts incomplete');
    return contractErrors;
  }
  for (const script of requiredScripts) {
    if (!existsSync(script)) contractErrors.push(`required script missing: ${script}`);
  }
  if (contract.mode === 'direct') {
    for (const script of requiredScripts) {
      if (!source.includes(script) && !source.includes(basename(script))) contractErrors.push(`direct gate missing: ${script}`);
    }
  } else if (contract.mode === 'group') {
    // Group mode: the workflow runs `qa-runner.mjs --group <name>`; each required script must be a gate of that
    // group or still be invoked directly (a script outside the group, e.g. a --staged lane, stays direct).
    const group = candidateManifest.groups?.[contract.group];
    if (!contract.group || !group) contractErrors.push(`group missing: ${contract.group || 'undefined'}`);
    const invokesGroup = runsQaGroup(source, contract.group);
    // A `--data-run` invocation does not reach the group's code gates.
    const dataRunInvocation = new RegExp(`qa-runner\\.mjs\\s+--group\\s+${String(contract.group || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s+--data-run\\b`).test(source);
    const reachable = new Set(invokesGroup ? (group?.gates || []).filter((gate) => !dataRunInvocation || runsInDataRun(gate)).map((gate) => gate.script) : []);
    for (const script of requiredScripts) {
      if (!reachable.has(script) && !source.includes(script) && !source.includes(basename(script))) contractErrors.push(`group gate unreachable: ${script}`);
    }
  } else {
    if (!contract.profile || !candidateManifest.profiles?.[contract.profile]) contractErrors.push(`profile missing: ${contract.profile || 'undefined'}`);
    if (!new RegExp(`qa-runner\\.mjs\\s+${String(contract.profile || '').replace(/[.*+?^${}()|[\\]\\]/g, '\\$&')}\\b`).test(source)) {
      contractErrors.push(`workflow does not invoke profile: ${contract.profile || 'undefined'}`);
    }
    const reachable = reachableScriptsForProfile(contract.profile, candidateManifest);
    for (const script of requiredScripts) if (!reachable.has(script)) contractErrors.push(`profile gate unreachable: ${script}`);
  }
  for (const token of contract.requiredTokens || []) if (!source.includes(token)) contractErrors.push(`required token missing: ${token}`);
  return contractErrors;
}

check('workflow contracts are declared', Array.isArray(manifest.workflowContracts) && manifest.workflowContracts.length >= 3);
for (const contract of manifest.workflowContracts || []) {
  check(`${contract.workflow || 'unknown workflow'} exists`, !!contract.workflow && existsSync(contract.workflow));
  if (!contract.workflow || !existsSync(contract.workflow)) continue;
  const contractErrors = validateWorkflowContract(contract, effectiveWorkflowSource(contract.workflow));
  check(`${contract.workflow} gate reachability`, contractErrors.length === 0, contractErrors.join('; '));
}
const directNegativeControl = validateWorkflowContract({
  workflow: '.github/workflows/negative-control.yml',
  mode: 'direct',
  requiredScripts: ['scripts/ci-source-registry-contract-check.mjs']
}, 'name: negative-control');
const profileNegativeControl = validateWorkflowContract({
  workflow: '.github/workflows/negative-control.yml',
  mode: 'profile',
  profile: 'watchdog',
  requiredScripts: ['scripts/__missing-gate-negative-control__.mjs']
}, 'run: node scripts/qa-runner.mjs watchdog --no-cache');
const groupNegativeControl = validateWorkflowContract({
  workflow: '.github/workflows/negative-control.yml',
  mode: 'group',
  group: 'data',
  requiredScripts: ['scripts/ci-data-refresh-audit.mjs']
}, 'run: node scripts/qa-runner.mjs --group data-other --no-cache');
const groupPositiveControl = validateWorkflowContract({
  workflow: '.github/workflows/negative-control.yml',
  mode: 'group',
  group: 'data',
  requiredScripts: ['scripts/ci-data-refresh-audit.mjs']
}, 'run: node scripts/qa-runner.mjs --group data --no-cache');
check('workflow contract negative controls reject missing direct/profile gates', directNegativeControl.length > 0 && profileNegativeControl.length > 0);
check('P1289 workflow contract group mode rejects a missing --group invocation and accepts the declared group', groupNegativeControl.length > 0 && groupPositiveControl.length === 0,
  `group negative=${groupNegativeControl.join('; ')} positive=${groupPositiveControl.join('; ')}`);

const ids = [];
for (const [groupName, group] of Object.entries(manifest.groups || {})) {
  check(`${groupName} declares phase`, Number.isInteger(group.phase));
  check(`${groupName} declares inputs`, Array.isArray(group.inputs) && group.inputs.length > 0);
  check(`${groupName} declares gates`, Array.isArray(group.gates) && group.gates.length > 0);
  for (const gate of group.gates || []) {
    ids.push(gate.id);
    check(`${groupName}/${gate.id} script exists`, existsSync(gate.script));
    // v60.46 (static-dynamic audit rec. 8): every gate says whether its verdict depends on the data a producer writes.
    // The class is `code` or `data`; `mixed` and an undeclared gate are refused (a script holding both kinds
    // splits them into sections, scripts/lib/gate-sections.mjs, and is declared `data`).
    check(`v60.50 ${groupName}/${gate.id} declares inputClass code, data or property (${GATE_INPUT_CLASSES.join('|')}), never mixed`, GATE_INPUT_CLASSES.includes(gate.inputClass) && gate.inputClass !== 'mixed');
    // 2026-12-03: a data gate with property sections says so (`propertySections: true`) so the producer's property report
    // selects it; the flag and the script's sections agree both ways, and only a data gate carries it.
    if (existsSync(gate.script) && gate.inputClass !== 'code') {
      const declaresProperty = /,\s*'property'\s*\]/.test(readFileSync(gate.script, 'utf8'));
      check(`2026-12-03 ${groupName}/${gate.id} propertySections matches its property sections`, (gate.propertySections === true) === (gate.inputClass === 'data' && declaresProperty));
    }
    if ('propertySections' in gate) check(`2026-12-03 ${groupName}/${gate.id} propertySections only on a data gate`, gate.inputClass === 'data' && gate.propertySections === true);
    // Optional `remedy`: a one-line next action printed by qa-runner on FAIL (never part of the fingerprint).
    if ('remedy' in gate) check(`R690 ${groupName}/${gate.id} remedy is a non-empty one-line string`, typeof gate.remedy === 'string' && gate.remedy.trim().length > 0 && !/[\r\n]/.test(gate.remedy));
    // Optional `weight`: pool budget units for heavy browser gates (default 1).
    if ('weight' in gate) check(`v57.60 ${groupName}/${gate.id} weight is a positive integer on a browser gate`, Number.isInteger(gate.weight) && gate.weight >= 1 && group.kind === 'browser');
  }
}
check('v57.60 heavy multi-page browser gates declare pool weight 2', ['browser-viewport', 'browser-responsive', 'browser-entity-quality'].every((id) => Object.values(manifest.groups).flatMap((group) => group.gates).find((gate) => gate.id === id)?.weight === 2));
check('v57.60 qa-runner pool budgets summed gate weight, not job count', /const gateWeight = \(gate\) =>/.test(runnerSource) && /activeWeight \+ weight > concurrency/.test(runnerSource) && /activeWeight -= weight/.test(runnerSource));
const browserGateHelperSource = read('scripts/lib/browser-gate.mjs');
check('v57.60 shared browser-gate server start has no assume-ready fallback', /export function startLocalServer/.test(browserGateHelperSource) && /export async function closeAll/.test(browserGateHelperSource) && !/setTimeout\(\s*(?:readyOnce|done|settle\(\))/.test(browserGateHelperSource));
const duplicateIds = ids.filter((id, index) => ids.indexOf(id) !== index);
check(`gate ids are globally unique: ${[...new Set(duplicateIds)].join(', ')}`, duplicateIds.length === 0);

const gateById = new Map(Object.values(manifest.groups || {}).flatMap((group) => group.gates || []).map((gate) => [gate.id, gate]));
const gateInputContracts = [
  {
    id: 'operations-alert-policy',
    group: 'data',
    inputs: ['architecture/operations-alert-policy.json', 'scripts/lib/operations-alert-policy.mjs', 'scripts/ci-operations-alert-policy-check.mjs', 'src/ai/time/market-session.js', 'src/domain/market/session/market-calendar.js', 'scripts/build-operations-status.mjs', 'scripts/ci-operations-status-check.mjs'],
    impactPaths: ['architecture/operations-alert-policy.json', 'scripts/lib/operations-alert-policy.mjs', 'scripts/ci-operations-alert-policy-check.mjs', 'src/ai/time/market-session.js', 'src/domain/market/session/market-calendar.js', 'scripts/build-operations-status.mjs', 'scripts/ci-operations-status-check.mjs']
  },
  {
    id: 'operations-alert-source',
    group: 'cloudflare',
    inputs: ['scripts/operations-alert/collect-observations.mjs', 'scripts/ci-operations-alert-source-check.mjs', 'scripts/lib/operations-alert-policy.mjs', 'architecture/operations-alert-policy.json', 'architecture/worker-endpoints.json'],
    impactPaths: ['scripts/operations-alert/collect-observations.mjs', 'scripts/lib/operations-alert-policy.mjs', 'architecture/operations-alert-policy.json', 'architecture/worker-endpoints.json']
  },
  {
    id: 'static-db-expiry',
    group: 'data',
    inputs: ['js/aio-core.js', 'js/aio-data.js', 'js/aio-kr-data.js', 'index.html', 'public-data/screener-universe.json', 'scripts/build-universe-review.mjs'],
    impactPaths: ['scripts/build-universe-review.mjs']
  },
  {
    id: 'data-continuity',
    group: 'core',
    inputs: ['js/aio-data.js', 'public-data/data.json', 'public-data/history.json', 'public-data/market-snapshot.json', 'public-data/reconciliation-status.json', 'public-data/screener.json', 'public-data/structural-data-research.json', 'public-data/telegram-digest.json', 'public-config.json', '.github/workflows/refresh-data.yml', '.github/workflows/refresh-screener.yml', 'scripts/fetch-data.mjs', 'scripts/backtest-trading-score.mjs', 'scripts/build-market-snapshot.mjs', 'scripts/build-operations-status.mjs', 'scripts/build-reconciliation-status.mjs', 'scripts/collect-13f-reference.mjs', 'scripts/collect-13f-history-index.mjs', 'scripts/collect-13f-history-rows.mjs', 'scripts/build-13f-issuer-aggregates.mjs', 'scripts/build-13f-reference-ticker-index.mjs', 'scripts/build-masters-runtime-artifacts.mjs', 'scripts/lib/refresh-continuity.mjs', 'scripts/lib/atomic-write.mjs', 'src/ai/time/market-session.js', 'src/domain/market/session/market-calendar.js', 'src/data/contracts/market-snapshot.js', 'src/data/contracts/operations.js', 'src/data/contracts/reconciliation.js', 'src/data/contracts/source-registry.js', 'src/domain/market/signal/trading-score.js'],
    impactPaths: ['js/aio-data.js', 'public-data/data.json', 'public-data/history.json', 'public-data/market-snapshot.json', 'public-data/reconciliation-status.json', 'public-data/screener.json', 'public-data/structural-data-research.json', 'public-data/telegram-digest.json', 'public-config.json', '.github/workflows/refresh-data.yml', '.github/workflows/refresh-screener.yml', 'scripts/fetch-data.mjs', 'scripts/backtest-trading-score.mjs', 'scripts/build-market-snapshot.mjs', 'scripts/build-operations-status.mjs', 'scripts/build-reconciliation-status.mjs', 'scripts/collect-13f-reference.mjs', 'scripts/collect-13f-history-index.mjs', 'scripts/collect-13f-history-rows.mjs', 'scripts/build-13f-issuer-aggregates.mjs', 'scripts/build-13f-reference-ticker-index.mjs', 'scripts/build-masters-runtime-artifacts.mjs', 'scripts/lib/refresh-continuity.mjs', 'scripts/lib/atomic-write.mjs', 'src/ai/time/market-session.js', 'src/domain/market/session/market-calendar.js', 'src/data/contracts/market-snapshot.js', 'src/data/contracts/operations.js', 'src/data/contracts/reconciliation.js', 'src/data/contracts/source-registry.js', 'src/domain/market/signal/trading-score.js']
  },
  {
    id: '13f-semantic-noop',
    group: 'data',
    inputs: ['public-data/masters/**', 'public-data/objects/masters/**', 'scripts/lib/13f-semantic-hash.mjs', 'scripts/lib/13f-discovery.mjs', 'scripts/ci-13f-semantic-hash-check.mjs', 'scripts/collect-13f-discovery.mjs', 'scripts/collect-13f-reference.mjs', 'scripts/collect-13f-history-index.mjs', 'scripts/collect-13f-history-rows.mjs', 'scripts/build-13f-issuer-aggregates.mjs', 'scripts/build-13f-reference-ticker-index.mjs', 'scripts/build-masters-runtime-artifacts.mjs', '.github/workflows/refresh-data.yml'],
    impactPaths: ['public-data/masters/index.json', 'public-data/objects/masters/fixture.json', 'scripts/lib/13f-semantic-hash.mjs', 'scripts/lib/13f-discovery.mjs', 'scripts/ci-13f-semantic-hash-check.mjs', 'scripts/collect-13f-discovery.mjs', 'scripts/collect-13f-reference.mjs', 'scripts/collect-13f-history-index.mjs', 'scripts/collect-13f-history-rows.mjs', 'scripts/build-13f-issuer-aggregates.mjs', 'scripts/build-13f-reference-ticker-index.mjs', 'scripts/build-masters-runtime-artifacts.mjs', '.github/workflows/refresh-data.yml']
  }
];
const sameSet = (left, right) => left.length === right.length && [...left].sort().every((value, index) => value === [...right].sort()[index]);
const impactPatternCovers = (pattern, file) => {
  const escaped = (value) => value.replace(/[.+^${}()|[\]\\]/g, '\\$&');
  const regex = `^${pattern.split('**').map((part) => escaped(part).replaceAll('*', '[^/]*')).join('.*')}$`;
  return new RegExp(regex).test(file);
};
for (const contract of gateInputContracts) {
  const gate = gateById.get(contract.id);
  check(`P1518/R690 ${contract.id} declares required cache inputs`, Boolean(gate) && contract.inputs.every(input => (gate.inputs || []).includes(input)));
  check(`${contract.id} inputs have core impact coverage`, contract.impactPaths.every((file) => manifest.impactRules.some((rule) => rule.groups?.includes(contract.group) && (rule.patterns || []).some((pattern) => impactPatternCovers(pattern, file)))));
}

const literalDependencyContracts = [
  { id: 'market-snapshot', paths: ['src/ai/time/market-session.js', 'src/domain/market/session/market-calendar.js', 'src/data/market-snapshot-loader.js', 'src/legacy/market-snapshot-bridge.js', '.github/workflows/refresh-data.yml'] },
  { id: 'operations-status', paths: ['_headers'] },
  { id: 'data-lineage', paths: ['src/ai/time/market-session.js', 'src/domain/market/session/market-calendar.js'] },
  { id: '13f-semantic-noop', paths: ['scripts/lib/13f-semantic-hash.mjs', 'scripts/lib/13f-discovery.mjs', '.github/workflows/refresh-data.yml'] },
  { id: 'data-refresh', paths: ['index.html'] },
  { id: 'release-revision', paths: ['index.html', 'js/aio-core.js', 'sw.js', 'public-artifact-manifest.json', 'public-config.json', '.github/workflows/pages-deploy.yml'] },
  { id: '13f-currentness', paths: ['index.html', '.github/workflows/refresh-data.yml', 'src/ui/pages/masters.js'] }
];
for (const contract of literalDependencyContracts) {
  const gate = gateById.get(contract.id);
  check(`${contract.id} declares literal read dependencies`, Boolean(gate) && contract.paths.every((file) => (gate.inputs || []).includes(file)));
  check(`${contract.id} literal dependencies trigger its data group`, contract.paths.every((file) => manifest.impactRules.some((rule) => rule.groups?.includes('data') && (rule.patterns || []).some((pattern) => impactPatternCovers(pattern, file)))));
}

// ── P1173 (06 O01 / W06-A): 게이트 입력과 impactRules의 일치 ────────────────────────────────────
// canary 목록은 registry에서 파생한다(복제된 문서 목록을 정본으로 삼지 않는다). 선언된 입력 파일을
// 바꿨을 때 그 게이트의 그룹이 선택되지 않으면, 게이트는 그 파일에 의존한다고 선언해 놓고 실제로는
// 실행되지 않는다. preflight는 affected가 항상 앞에 붙이고, external 그룹은 affected가 실행하지
// 않으며, 게이트 자신의 script 변경은 runner가 직접 선택하므로 셋 다 canary에서 제외한다.
const literalCanaries = [];
for (const [groupName, group] of Object.entries(manifest.groups || {})) {
  if (groupName === 'preflight' || groupName === 'external' || groupName === 'watchdog-local') continue;
  for (const gate of group.gates || []) {
    if (gate.kind === 'external') continue;
    for (const input of gate.inputs || group.inputs || []) {
      if (input.includes('*') || input.includes('{') || input.includes('?')) continue;
      if (input === gate.script) continue;
      literalCanaries.push({ gate: gate.id, group: groupName, input });
    }
  }
}
check('P1173 the canary list is derived from the registry rather than a duplicated document list',
  literalCanaries.length >= 40 && new Set(literalCanaries.map((entry) => entry.input)).size >= 15,
  `${literalCanaries.length} literal inputs across ${new Set(literalCanaries.map((entry) => entry.input)).size} files`);
const unreachableInputs = literalCanaries.filter((entry) => !manifest.impactRules.some((rule) => (rule.groups?.includes(entry.group) || rule.gates?.includes(entry.gate))
  && (rule.patterns || []).some((pattern) => impactPatternCovers(pattern, entry.input))));
check(`P1173 every declared gate input can select the gate that depends on it (${literalCanaries.length} canaries)`, unreachableInputs.length === 0,
  `${unreachableInputs.length} unreachable: ${[...new Set(unreachableInputs.map((entry) => `${entry.input}->${entry.group}`))].slice(0, 12).join(', ')}`);
// The doc's own case, kept as a named canary: a producer of the data plane whose edit selects only browser
// groups means the data gates that declare it never run for that change.
check('P1173 a data producer edit selects the gates that declare it', manifest.impactRules.some((rule) => rule.groups?.includes('data')
  && (rule.patterns || []).some((pattern) => impactPatternCovers(pattern, 'js/aio-kr-data.js'))), 'js/aio-kr-data.js must reach the data group');

// v59.70 (2nd batch A): browser servers take a port from the OS (freePort() / startLocalServer(0), scripts/lib/browser-gate.mjs).
// One fixed default per gate (8938 and the rest) kept a single run apart, but two sessions running gates at once failed each
// other with EADDRINUSE (integration 11/4, artifact-budget). Any fixed port literal in scripts/ fails here; an env override
// (CI_*_PORT) may still pin one by hand. start-local-node.mjs keeps 8765 as the manual dev-server default.
const FIXED_PORT_PATTERNS = [/process\.env\.[A-Z0-9_]*PORT\b[^)\n]*\|\|\s*\(?\s*\d{3,5}/, /startLocalServer\(\s*\d{2,5}\b/, /start-local-node\.mjs['"],\s*['"]\d+['"]/, /127\.0\.0\.1:\d{3,5}\b/];
const fixedPortSites = (source) => FIXED_PORT_PATTERNS.filter((pattern) => pattern.test(source)).map(String);
check('v59.70 fixed-port detector flags the old gate line and passes the free-port one',
  fixedPortSites("const port = Number(process.env.AIO_THREE_PAGE_BUDGET_PORT || 8938);").length === 1
  && fixedPortSites("const PORT = Number(process.env.CI_TEST_PORT || (8890 + SHARD_INDEX));").length === 1
  && fixedPortSites("spawn(process.execPath, ['scripts/start-local-node.mjs', '8917'])").length === 1
  && fixedPortSites("const port = (Number(process.env.AIO_THREE_PAGE_BUDGET_PORT) || await freePort());").length === 0);
const scriptFiles = [...readdirSync('scripts').map((name) => `scripts/${name}`), ...readdirSync('scripts/lib').map((name) => `scripts/lib/${name}`)]
  .filter((file) => file.endsWith('.mjs') && !['scripts/start-local-node.mjs', 'scripts/ci-qa-pipeline-contract-check.mjs'].includes(file));
const fixedPortFiles = scriptFiles.filter((file) => fixedPortSites(read(file)).length);
check(`v59.70 no fixed port literal in scripts/ (use freePort() or startLocalServer(0)): ${fixedPortFiles.join(', ')}`, fixedPortFiles.length === 0);
for (const [groupName, group] of Object.entries(manifest.groups || {})) {
  if (group.kind !== 'browser') continue;
  for (const gate of group.gates || []) {
    const source = read(gate.script);
    const ownsLocalServer = gate.usesLocalServer !== false;
    if (gate.usesLocalServer === false) check(`${groupName}/${gate.id} is a serverless DOM fixture`, source.includes('.setContent(') && !/start-local-node|createServer\(/.test(source));
    check(`v59.70 ${groupName}/${gate.id} takes its server port from the OS`, !ownsLocalServer || /freePort\(\)|startLocalServer\(0\b/.test(source));
  }
}

const reachableScripts = new Set(Object.values(manifest.groups || {}).flatMap((group) => (group.gates || []).map((gate) => gate.script)));
const retiredScripts = new Map((manifest.retiredGateScripts || []).map((entry) => [entry.script, entry]));
for (const entry of manifest.retiredGateScripts || []) {
  check(`${entry.script} retired-gate declaration is complete`, existsSync(entry.script) && !!entry.status && !!entry.replacement && !!entry.reason);
  check(`${entry.script} is not both reachable and retired`, !reachableScripts.has(entry.script));
}
const ciScripts = (await import('node:fs')).readdirSync('scripts').filter((name) => /^ci-.*\.mjs$/.test(name)).map((name) => `scripts/${name}`);
const orphanScripts = ciScripts.filter((script) => !reachableScripts.has(script) && !retiredScripts.has(script));
check(`every ci-* script is reachable or explicitly retired: ${orphanScripts.join(', ')}`, orphanScripts.length === 0);
const assumeReadyGates = ciScripts.filter((script) => /setTimeout\(\s*(?:readyOnce|done)\s*,\s*2000\s*\)|resolveServer\(child\);\s*\}\s*\},\s*2000\)/.test(read(script)));
check(`v57.60 browser gates wait for the local server ready line, never a 2s assume-ready timer: ${assumeReadyGates.join(', ')}`, assumeReadyGates.length === 0);

check('CI does not rerun for data workflow completion', !/workflow_run:/.test(ciSource));
check('workflow syntax gate includes untracked newly-created workflows', /readdirSync\(join\(root, '\.github', 'workflows'\)\)/.test(workflowSyntaxSource) && !/git ls-files \.github\/workflows/.test(workflowSyntaxSource));
check('CI does not deploy Pages', !/deploy-pages/.test(ciSource));
check('CI has cheap preflight job', /preflight:[\s\S]*?qa-runner\.mjs --group preflight \$DATA_RUN_FLAG --no-cache/.test(ciSource));
// CI skips code gates only on a reduced-scope (data-only) commit, whose code resolve-release-source.mjs proved green.
check('v60.46 CI passes --data-run exactly when the scope is reduced',
  (ciSource.match(/DATA_RUN_FLAG: \$\{\{ (?:steps\.scope|needs\.preflight)\.outputs\.reduced_scope == 'true' && '--data-run' \|\| '' \}\}/g) || []).length === 2
  && (ciSource.match(/\$DATA_RUN_FLAG/g) || []).length === 2
  && /qa-runner\.mjs --group \$\{\{ matrix\.group \}\} \$DATA_RUN_FLAG --no-cache/.test(ciSource));
check('contract matrix waits for preflight', /contracts:[\s\S]*?needs:\s*preflight/.test(ciSource));
// The browser matrix starts beside the contract matrix after the cheap preflight (public repo, free minutes;
// the attest job still requires both), which removes the contracts wait from every push's wall time.
check('P1664 browser matrix waits for preflight', /browser:[\s\S]*?needs:\s*preflight/.test(ciSource));
check('contract matrix aggregates shard failures', /contracts:[\s\S]*?fail-fast:\s*false/.test(ciSource));
check('browser matrix aggregates shard failures', /browser:[\s\S]*?fail-fast:\s*false/.test(ciSource));

const workflowJobBlock = (jobName) => {
  const lines = ciSource.split(/\r?\n/);
  const start = lines.findIndex((line) => line === `  ${jobName}:`);
  if (start < 0) return '';
  const next = lines.findIndex((line, index) => index > start && /^  [a-z][a-z0-9_-]*:\s*$/.test(line));
  return lines.slice(start, next < 0 ? lines.length : next).join('\n');
};
const workflowStepBlock = (jobSource, stepName) => {
  const lines = jobSource.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim() === `- name: ${stepName}`);
  if (start < 0) return '';
  const next = lines.findIndex((line, index) => index > start && /^      - name:/.test(line));
  return lines.slice(start, next < 0 ? lines.length : next).join('\n');
};
// Require an immutable full-SHA pin that is the same in every job, instead of one hard-coded SHA.
// The literal SHA made every Dependabot github-actions bump PR fail this gate (3 of 28 CI failures in the
// last 100 runs) although the bump itself is what the PR review covers.
const qaFailureUploadPins = [...new Set([...ciSource.matchAll(/uses:\s*actions\/upload-artifact@([0-9a-f]{40})\b/g)].map((match) => match[1]))];
check('v57.54 CI pins actions/upload-artifact to one immutable full commit SHA', qaFailureUploadPins.length === 1 && !/uses:\s*actions\/upload-artifact@(?![0-9a-f]{40}\b)/.test(ciSource));
const qaFailureUploadSha = qaFailureUploadPins[0] || '(unpinned)';
for (const jobName of ['preflight', 'contracts', 'browser']) {
  const source = workflowJobBlock(jobName);
  const qaRunStepName = jobName === 'preflight' ? 'Run aggregate preflight' : 'Run all gates in shard';
  const qaRunStep = workflowStepBlock(source, qaRunStepName);
  const uploadStep = workflowStepBlock(source, 'Upload redacted QA failure output');
  const artifactName = jobName === 'preflight'
    ? /aio-qa-failure-output-preflight-\$\{\{ github\.run_attempt \}\}/
    : new RegExp(`aio-qa-failure-output-${jobName}-\\$\\{\\{ matrix\\.group \\}\\}-\\$\\{\\{ github\\.run_attempt \\}\\}`);
  check(`P1286 CI ${jobName} job uses the shared runner-temp QA cache`,
    /AIO_QA_CACHE_DIR:\s*\$\{\{\s*runner\.temp\s*\}\}\/aio-qa/.test(qaRunStep)
    && /run:\s*(?:\|\s*)?node scripts\/qa-runner\.mjs/.test(qaRunStep)); // The browser shard's block scalar (rerun once)
  check(`P1286 CI ${jobName} uploads only redacted run-scoped QA failures after failure`,
    /^        if: failure\(\)\s*$/m.test(uploadStep)
    && new RegExp(`^        uses: actions/upload-artifact@${qaFailureUploadSha.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\s+#.*)?\\s*$`, 'm').test(uploadStep)
    && /^          path: \$\{\{\s*runner\.temp\s*\}\}\/aio-qa\/runs\/\*\/failure-output\/\*\.txt\s*$/m.test(uploadStep)
    && /^          if-no-files-found: ignore\s*$/m.test(uploadStep)
    && /^          retention-days: 7\s*$/m.test(uploadStep)
    && artifactName.test(uploadStep)
    && !/failure-output-staging/.test(uploadStep));
}

check('Pages waits only for CI attestation', /workflows:\s*\['CI'\]/.test(pagesSource) && !/Refresh market data|Refresh screener and SEC fundamentals/.test(pagesSource));
// GITHUB_TOKEN-dispatched CI runs emit no workflow_run event, so the
// producer hands the exact run id over explicitly. The hand-over must not become
// a bypass, so the deploy workflow re-asserts the same conditions and keeps
// validating the attestation artifact.
check('Pages explicit hand-over re-asserts attestation conditions',
  /workflow_dispatch:[\s\S]*?ci_run_id/.test(pagesSource)
  && /workflow_dispatch:[\s\S]*?expected_sha/.test(pagesSource)
  && /actions\/runs\/\$run_id/.test(pagesSource)
  && /aio-release-attestation\.v1/.test(pagesSource));
check('convergence driver cannot bypass attestation or mutate repository state',
  /pages-deploy\.yml/.test(convergenceSource)
  && /aio-release-attestation/.test(convergenceSource)
  && !/deploy-pages@/.test(convergenceSource)
  && !/writeFileSync\([^)]*'\.\//.test(convergenceSource)
  && !/git\s+push/.test(convergenceSource));
// Both convergence branches turn a settled CI failure red.
check('v57.92 W06 default convergence branch propagates a settled CI failure',
  /finish\('UNATTESTED_REVISION', settledFailure \? 1 : 0\)/.test(convergenceSource) && /ciFailed \? 1 : 0/.test(convergenceSource));
{
  // B2: a refresh-dispatched run tests fewer groups, but its commit contains every human commit underneath.
  const attestJob = ciSource.slice(ciSource.indexOf('\n  attest:'));
  const guardAt = attestJob.indexOf('Reduced-scope release sits on a fully tested source commit');
  const resolver = read('scripts/resolve-release-source.mjs');
  check('v58.20 reduced-scope refresh CI attests only on top of a source commit with a successful full push CI',
    guardAt > 0 && guardAt < attestJob.indexOf('Build immutable release attestation')
      && /if: needs\.preflight\.outputs\.reduced_scope == 'true'/.test(attestJob)
      && /resolve-release-source\.mjs --sha "\$EXPECTED_SHA" --verify-code-sha "\$CODE_SHA"/.test(attestJob)
      && /'log', '-1', '--first-parent', '--format=%H'/.test(resolver) && /event=push/.test(resolver)
      && /permissions:\s*\n\s*contents: read\s*\n\s*actions: read/.test(attestJob));
}
{
  // Refresh commits are attested by the data/core/knowledge contracts; the browser shards
  // (apt mirror) run only for source pushes, and attest accepts a skipped browser job only for a refresh origin.
  // event-briefs is a refresh origin too (it commits public-data/event-briefs.json only).
  const browserJob = ciSource.slice(ciSource.indexOf('\n  browser:'), ciSource.indexOf('\n  attest:'));
  const attestHead = ciSource.slice(ciSource.indexOf('\n  attest:'), ciSource.indexOf('    steps:', ciSource.indexOf('\n  attest:')));
  // The refresh origins are named once, in the preflight scope step; every job reads its reduced_scope output.
  const scopeStep = ciSource.match(/- name: Resolve validation scope([\s\S]*?)(?=\n      - name:)/)?.[1] || '';
  check('v58.70 refresh-origin CI skips the browser shards and attest accepts that skip only for a refresh origin',
    /refresh-data\) reduced=true; groups='\["core","data","knowledge"\]'/.test(scopeStep)
      && /refresh-screener\|event-briefs\) reduced=true; groups='\["core","data"\]'/.test(scopeStep)
      && /\*\) reduced=false; groups='\["core","data","knowledge","workspace","cloudflare","daily"\]'/.test(scopeStep)
      && /reduced_scope: \$\{\{ steps\.scope\.outputs\.reduced_scope \}\}/.test(ciSource)
      && /group: \$\{\{ fromJSON\(needs\.preflight\.outputs\.contract_groups\) \}\}/.test(ciSource)
      && /if: needs\.preflight\.outputs\.reduced_scope != 'true'/.test(browserJob)
      && !/inputs\.origin (==|!=) '/.test(ciSource)
      && /needs\.preflight\.result == 'success' && needs\.contracts\.result == 'success'/.test(attestHead)
      && /needs\.browser\.result == 'success' \|\| \(needs\.browser\.result == 'skipped' && needs\.preflight\.outputs\.reduced_scope == 'true'\)/.test(attestHead)
      && /github\.event_name != 'pull_request' && github\.ref_name == 'main'/.test(attestHead));
  // A producer runs, before its push, the groups this scope step will run on that commit. The map is declared
  // once (originScopes) and must equal the scope step; each producer must call the profile for its own origin.
  const scopes = manifest.originScopes || {};
  const ciGroups = (origin) => {
    const line = scopeStep.split('\n').find((row) => new RegExp('(?:^|[\\s|])' + origin + '(?:\\||\\))').test(row.trim().split(' ')[0]));
    return line?.match(/groups='(\[[^']*\])'/)?.[1] || null;
  };
  const refreshDataSource = read('.github/workflows/refresh-data.yml');
  const refreshScreenerSource = read('.github/workflows/refresh-screener.yml');
  check('v60.14 originScopes equals the ci.yml scope step, and each producer runs its origin scope before the push',
    Object.keys(scopes).length === 3
      && Object.entries(scopes).every(([origin, groups]) => ciGroups(origin) === JSON.stringify(groups))
      && refreshDataSource.includes('AIO_QA_CACHE_DIR="$RUNNER_TEMP/aio-qa" node scripts/qa-runner.mjs data-commit --origin refresh-data --except data --no-cache')
      && refreshScreenerSource.includes('AIO_QA_CACHE_DIR="$RUNNER_TEMP/aio-qa" node scripts/qa-runner.mjs data-commit --origin refresh-screener --except data --no-cache')
      && refreshDataSource.indexOf('qa-runner.mjs data-commit') < refreshDataSource.indexOf('verify-refresh-candidate.mjs --record')
      && refreshScreenerSource.indexOf('qa-runner.mjs data-commit') < refreshScreenerSource.indexOf('verify-refresh-candidate.mjs --record'));
}
check('CI accepts exact refresh SHA and emits immutable attestation', /release_sha:/.test(ciSource) && /aio-release-attestation\.v1/.test(ciSource) && /actions\/upload-artifact@[0-9a-f]{40}/.test(ciSource));
const releaseUploadStep = ciSource.match(/- name: Upload release attestation([\s\S]*?)(?=\n      - name:|\n\n  [a-z]|$)/)?.[1] || '';
check('P1308/R653/QA-DATA-50 release attestation includes its hidden directory in the artifact',
  /path:\s*\.release\/aio-release-attestation\.json/.test(releaseUploadStep)
  && /include-hidden-files:\s*true/.test(releaseUploadStep)
  && /if-no-files-found:\s*error/.test(releaseUploadStep));
const dataPlaneDeploySource = read('.github/workflows/deploy-data-plane.yml');
const aiProxyDeploySource = read('.github/workflows/deploy-ai-proxy.yml');
check('P1307/R652/QA-DATA-49 strict CI attests per-Worker main-push changes for the exact release SHA',
  /fetch-depth:\s*0/.test(ciSource)
  && /AUTO_WORKER_DEPLOY/.test(ciSource)
  && /PUSH_BEFORE_SHA/.test(ciSource)
  && /getWorkerChangesBetween/.test(ciSource)
  && /workerDeploy,/.test(ciSource));
check('P1307/R652/QA-DATA-49 Worker deploys require successful exact-SHA CI and per-plane attestation',
  [dataPlaneDeploySource, aiProxyDeploySource].every((source) => /workflow_run:[\s\S]*?workflows:\s*\['CI'\]/.test(source)
    && /workflow_dispatch:[\s\S]*?ci_run_id/.test(source)
    && /aio-release-attestation\.v1/.test(source)
    && /steps\.release\.outputs\.sha/.test(source))
  && /workerDeploy\?\.dataPlane/.test(dataPlaneDeploySource)
  && /workerDeploy\?\.aiProxy/.test(aiProxyDeploySource));
check('P1308/R653/QA-DATA-50 Worker deployments reconcile cancelled or replaced CI runs against current live source SHA',
  [dataPlaneDeploySource, aiProxyDeploySource].every((source) => /fetch-depth:\s*0/.test(source)
    && /convergence-health\.json/.test(source)
    && /getWorkerChangesBetween\(liveSha, process\.env\.EXPECTED_SHA\)/.test(source)
    && /shouldDeployWorker/.test(source)
    && /steps\.convergence\.outputs\.should_deploy/.test(source)));
// The exact-SHA dispatch is the publisher's (after a push, `gh workflow run ci.yml -f release_sha=<pushed HEAD>`).
const publisherSource = read('scripts/publish-data-commit.mjs');
check('refresh workflows dispatch exact produced SHA', ['refresh-data', 'refresh-screener', 'refresh-screener-extended', 'event-briefs'].every((id) => DATA_PUBLISH_SETS[id].ciOrigin
  && read(`.github/workflows/${DATA_PUBLISH_SETS[id].workflow}`).includes(`scripts/publish-data-commit.mjs --set ${id}`))
  && /gitOut\(\['rev-parse', 'HEAD'\]\)/.test(publisherSource) && /'workflow', 'run', 'ci\.yml'[^\n]*`release_sha=\$\{sha\}`/.test(publisherSource));
const refreshSources = [['refresh-data.yml', refreshDataSource], ['refresh-screener.yml', refreshScreenerSource]];
check('refresh workflows converge the live revision through the attested hand-over',
  refreshSources.every(([, source]) => /ensure-live-convergence\.mjs/.test(source) && /--await-sha/.test(source)));
// A single unavailable quote plane used to skip the Telegram, 13F and
// release-manifest lanes plus every gate, so one provider outage looked like a
// total pipeline outage. Lanes are isolated now, but publication must stay
// fail-closed — this pins both halves so neither can drift alone.
check('refresh-data isolates producer lanes without loosening the publish boundary',
  /id:\s*fetch-market/.test(refreshDataSource)
  && /id:\s*fetch-telegram/.test(refreshDataSource)
  && /id:\s*masters/.test(refreshDataSource)
  && /steps\.fetch-market\.outcome == 'success'/.test(refreshDataSource)
  && /steps\.fetch-telegram\.outcome == 'success'/.test(refreshDataSource)
  && /steps\.masters\.outcome == 'success' \|\| steps\.masters\.outcome == 'skipped'/.test(refreshDataSource)
  && (refreshDataSource.match(/if: \$\{\{ !cancelled\(\) \}\}/g) || []).length >= 6);
const mastersRecordAt = refreshDataSource.indexOf('Refresh weekly SEC 13F and daily 13D-G discovery');
const candidateRecordAt = refreshDataSource.indexOf('verify-refresh-candidate.mjs --record');
const dataCommitAt = refreshDataSource.indexOf('Commit refreshed public data if changed');
const exactDispatchAt = refreshDataSource.indexOf('scripts/publish-data-commit.mjs --set refresh-data');
check('P1309/R654/QA-DATA-51 the split SEC lane remains before candidate hashing, fail-closed commit and exact-SHA CI dispatch',
  mastersRecordAt >= 0 && candidateRecordAt > mastersRecordAt && dataCommitAt > candidateRecordAt && exactDispatchAt > dataCommitAt
    && refreshDataSource.includes('node scripts/verify-refresh-candidate.mjs --expect "$RUNNER_TEMP/aio-refresh-data-candidate.json"')
    && DATA_PUBLISH_SETS['refresh-data'].ciOrigin === 'refresh-data');
check('refresh-screener owns only screener/SEC validation', !/ci-web-research-contract-check\.mjs/.test(refreshScreenerSource)
  && !/ci-data-refresh-audit\.mjs/.test(refreshScreenerSource)
  && /ci-screener-workbench-contract\.mjs/.test(refreshScreenerSource));
const refreshDataOrder = ['Fetch market data', 'Fetch Telegram digest', 'Write the freshness ledger', 'Reject silent artifact degradation', 'Validate source-to-consumer data continuity'];
check('refresh-data runs all producers before rebuild/integrity gates', refreshDataOrder.every((step, index, steps) => {
  const position = refreshDataSource.indexOf(`name: ${step}`);
  return position >= 0 && (index === 0 || position > refreshDataSource.indexOf(`name: ${steps[index - 1]}`));
}));
const refreshScreenerOrder = ['Refresh bounded SEC companyfacts batch', 'Build bounded SEC runtime projection', 'Refresh screener independently', 'Validate semantic artifact contract'];
check('refresh-screener runs SEC producer, projection, screener producer, then validation', refreshScreenerOrder.every((step, index, steps) => {
  const position = refreshScreenerSource.indexOf(`name: ${step}`);
  return position >= 0 && (index === 0 || position > refreshScreenerSource.indexOf(`name: ${steps[index - 1]}`));
}));
for (const [name, source] of refreshSources) {
  // The commit, push, rebase and post-rebase checks run inside the publisher, in the order its source fixes
  // (stage → afterStage → commit → verifyCommit → push; rebase → verifyCommit), driven by ci-publish-data-commit-check.mjs.
  const setId = name.replace(/\.yml$/, '');
  const set = DATA_PUBLISH_SETS[setId];
  const publishAt = source.indexOf(`scripts/publish-data-commit.mjs --set ${setId} --candidate "$RUNNER_TEMP/aio-${setId}-candidate.json"`);
  const dispatchAt = publishAt;
  const prePushAt = source.indexOf('Fail-closed promotion candidate gate before push');
  const recordAt = source.indexOf('verify-refresh-candidate.mjs --record');
  const expectAt = source.indexOf('verify-refresh-candidate.mjs --expect');
  const publisherOrder = ['set.afterStage', "'commit', '-q', '-m'", 'if (!verified())', "'push', 'origin'", "'rebase', '-q', '--autostash'", "if (!verified()) return onRebaseFail"]
    .map((token) => publisherSource.indexOf(token));
  const publisherOrdered = publisherOrder.every((at, index) => at > 0 && (index === 0 || at > publisherOrder[index - 1]));
  const lastProducerAt = source.indexOf(name === 'refresh-data.yml' ? 'name: Write the freshness ledger' : 'name: Refresh screener independently');
  // Strict producer checks run before recording the exact candidate; the extra
  // data-audit invocation only captures bounded diagnostics and cannot replace that producer gate.
  // Promotion re-hashes the candidate after all assembly writes. Repeating heavy checks there only masks drift/cost.
  // Counts are taken over `node scripts/<gate>` invocations, never over comments that name a gate.
  const invocations = (token, text = source) => (text.match(new RegExp(`node scripts/${token.replaceAll('.', '\\.')}(?![\\w.-])`, 'g')) || []).length;
  let producerGateOk;
  if (name === 'refresh-data.yml') {
    // refresh-data runs its producer gates as one `qa-runner.mjs --group data` invocation after the last
    // producer and before the candidate record; the data group must contain the strict data audit and the
    // artifact-integrity gate. Continuity is not in the data group, so it stays a direct invocation.
    const beforeRecord = source.slice(0, recordAt);
    const groupLine = /qa-runner\.mjs\s+--group\s+data(?![\w-])/.exec(beforeRecord);
    producerGateOk = !!groupLine && groupLine.index > lastProducerAt
      && ['ci-data-refresh-audit.mjs', 'ci-refresh-artifact-integrity-check.mjs'].every((token) => dataGroupScriptNames.has(token))
      && invocations('ci-data-continuity-check.mjs', beforeRecord) === 1 && invocations('ci-data-continuity-check.mjs') === 1
      && invocations('ci-refresh-artifact-integrity-check.mjs') <= 1
      // The only direct data-audit call left is the bounded snapshot diagnostic.
      && invocations('ci-data-refresh-audit.mjs') === 1
      && /node scripts\/ci-data-refresh-audit\.mjs --write-snapshot-diagnostic/.test(source);
  } else {
    const producerGateTokens = ['ci-sec-runtime-projection-check.mjs', 'validate-screener-artifact.mjs', 'ci-screener-workbench-contract.mjs'];
    producerGateOk = producerGateTokens.every((token) => source.slice(0, recordAt).includes(token))
      && producerGateTokens.every((token) => (source.match(new RegExp(token.replaceAll('.', '\\.'), 'g')) || []).length === 1);
  }
  check(`${name} has a fail-closed producer gate before publish`, prePushAt >= 0
    && producerGateOk
    && lastProducerAt >= 0 && recordAt > lastProducerAt
    && expectAt > recordAt && expectAt > prePushAt
    && publishAt > expectAt && publisherOrdered
    && set?.afterStage.some((command) => command.includes('verify-refresh-candidate.mjs --expect-staged "$CANDIDATE"'))
    && set?.verifyCommit.some((command) => command.includes('verify-refresh-candidate.mjs --expect-commit "$CANDIDATE"'))
    && /git diff --check/.test(source.slice(prePushAt, expectAt))
    && !/continue-on-error:\s*true/.test(source.slice(prePushAt, publishAt)));
  // Workspace state is produced by its own producer and must not be coupled
  // to a 30-minute data revision. The exact pushed SHA remains the CI input;
  // Pages still waits for that CI attestation before deployment.
  check(`${name} keeps generated workspace state out of the data promotion commit`, !/generate-workspace-state\.mjs\s+--write/.test(source)
    && !/git add[^\n]*_context\/(?:CURRENT-STATE|CONTEXT-CATALOG)/.test(source));
  const summaryBlock = source.slice(source.indexOf('Pipeline status summary'), dispatchAt >= 0 ? dispatchAt : source.length);
  check(`${name} summary does not mark Generated/Elapsed unconditionally OK`, !/Generated\s*\([^\n]*\)\s*\|\s*OK\s*\|/.test(summaryBlock) && !/\|\s*Elapsed\s*\|\s*OK\s*\|/.test(summaryBlock));
  check(`${name} summary failure is not swallowed as non-fatal`, !/summary generation failed \(non-fatal\)/.test(summaryBlock));
}
check('Pages downloads and validates the CI attestation', /actions\/download-artifact@[0-9a-f]{40}/.test(pagesSource) && /aio-release-attestation\.v1/.test(pagesSource) && /steps\.release\.outputs\.sha/.test(pagesSource));
check('Pages has no mutable branch checkout or refresh-deploy bypass', !/ref:\s*\$\{\{[^\r\n]*head_branch/.test(pagesSource) && !/--mode refresh-deploy/.test(pagesSource));
check('Pages has post-deploy external verification', /--mode release/.test(pagesSource));
check('external workflow observations use scoped Actions read token', [pagesSource, watchdogSource].every((source) => /actions:\s*read/.test(source) && /GITHUB_TOKEN:\s*\$\{\{ github\.token \}\}/.test(source)));
check('Pages deployment is serialized without cancellation', /concurrency:[\s\S]*?cancel-in-progress:\s*false/.test(pagesSource));
check('watchdog uses aggregate watchdog profile', /qa-runner\.mjs watchdog --no-cache/.test(watchdogSource));
check('watchdog preserves failure while uploading rolling SLO evidence', /continue-on-error:\s*true/.test(watchdogSource) && /build-operations-slo-window\.mjs/.test(watchdogSource) && /retention-days:\s*90/.test(watchdogSource) && /steps\.qa\.outcome != 'success'/.test(watchdogSource));
check('watchdog captures failed gate ids and details before final failure', /AIO_QA_CACHE_DIR:\s*\$\{\{ runner\.temp \}\}\/aio-qa/.test(watchdogSource) && /report-qa-failures\.mjs/.test(watchdogSource) && /Summarize failed watchdog gates/.test(watchdogSource) && /Failed gates:/.test(reportQaFailuresSource) && /Failed gate details:/.test(reportQaFailuresSource) && /steps\.qa\.outcome != 'success'/.test(watchdogSource));

// The summarize step used to inline a JS template literal into `node -e`,
// so bash expanded `${...}` first and every run published an empty summary. Keep
// the shell-expansion-hostile form out of workflows entirely.
check('no workflow inlines a JS template literal through node -e', !/\$\{.*\.map\(/.test(watchdogSource));

// GitHub's default job ceiling is 360 minutes, and refresh-data /
// refresh-screener share a non-cancelling concurrency group — one hung job would
// block every later scheduled cycle behind it and silently freeze live data.
const unboundedJobs = [];
const workflowDir = (await import('node:fs')).readdirSync('.github/workflows').filter((name) => /\.ya?ml$/.test(name));
for (const file of workflowDir) {
  const parsed = load(read(`.github/workflows/${file}`));
  for (const [jobName, job] of Object.entries(parsed?.jobs || {})) {
    if (!Number.isInteger(job?.['timeout-minutes'])) unboundedJobs.push(`${file}:${jobName}`);
  }
}
check(`every workflow job declares timeout-minutes: ${unboundedJobs.join(', ')}`, unboundedJobs.length === 0);

check('viewport matrix executes real route lifecycle by default', /FULL_INIT\s*=\s*process\.env\.AIO_VIEWPORT_FULL_INIT\s*!==\s*['"]0['"]/.test(read('scripts/ci-viewport-matrix-check.mjs')));
// Scheduler/cache behavior is executed by ci-qa-runner-behavior-check.mjs.
check('timing-sensitive browser gates remain exclusive', ['browser-boot', 'browser-sa04', 'artifact-budget'].every((id) => Object.values(manifest.groups).flatMap((group) => group.gates).find((gate) => gate.id === id)?.exclusive === true));
const headlessGates = manifest.groups?.['browser-unit']?.gates || [];
check('headless registry stays ordered until group isolation is proven',
  headlessGates.length === 1
  && headlessGates[0].args?.[0] === '--shard=1/1'
  && headlessGates[0].script === 'scripts/ci-headless-tests.mjs'
  && headlessGates[0].timeoutMs <= 180000);
check('failed headless groups have an independent rerun lifecycle',
  headlessSource.includes('AIO_FAILED_GROUPS=')
  && runnerSource.includes('`--groups=${failedGroups}`'));
// The rest of the retired headless-group-lifecycle gate — the group registry and exact group selection.
const testsSource = read('js/aio-tests.js');
const headlessGroupIds = [...testsSource.matchAll(/\{ id:'(G\d{3})', name:/g)].map((match) => match[1]);
check(`QA-GOV-RETIRE-01 headless group registry has 100+ unique G### ids (total=${headlessGroupIds.length})`, headlessGroupIds.length >= 100 && new Set(headlessGroupIds).size === headlessGroupIds.length);
check('QA-GOV-RETIRE-01 browser assertions are attributable to an exact selectable group',
  testsSource.includes("entry = { label: label, ok: ok, detail: detail || '', groupId: _activeTestGroupId }")
  && testsSource.includes('function _selectTestGroups(options)')
  && testsSource.includes('UNKNOWN_TEST_GROUPS:')
  && testsSource.includes('getTestGroupRegistry'));
check('QA-GOV-RETIRE-01 headless runner selects exact groups and writes a failure report',
  headlessSource.includes("value.startsWith('--groups=')")
  && /runResult\?\.selection\?\.mode|result\?\.selection\?\.mode/.test(headlessSource)
  && headlessSource.includes('failure report=')
  && runnerSource.includes("profile === 'rerun-failed'")
  && runnerSource.includes('AIO_FAILED_GROUPS='));
check('headless failures keep exact test details in stdout and a local report',
  headlessSource.includes('FAILURE_LEDGER_JSON=')
  && headlessSource.includes('writeQaReport')
  && headlessSource.includes('groupResults'));
check('runner streams long-gate progress and terminates Windows child trees', /\[qa-progress\]/.test(runnerSource) && /taskkill\.exe/.test(runnerSource) && /['"]\/T['"]/.test(runnerSource));

// Direct literal reads must participate in the content cache key.
// This is a lower bound, not a complete JS dependency parser; dynamic reads and
// transitive imports still need explicit manifest inputs and review.
const inputMatches = (file, patterns) => patterns.some(pattern => {
  const expression = pattern.split('**').map(part => part.split('*').map(piece => piece.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')).join('.*');
  return new RegExp(`^${expression}$`).test(file);
});
for (const group of Object.values(manifest.groups)) {
  for (const gate of group.gates) {
    const source = read(gate.script);
    const dependencies = [...source.matchAll(/\b(?:read|readText|readJson|readFileSync)\(\s*['"]([^'"]+)['"]/g)]
      .map(match => match[1]).filter(file => existsSync(file));
    for (const file of new Set(dependencies)) {
      check(`P1518/R690 ${gate.id} cache covers literal read ${file}`, inputMatches(file, gate.inputs || group.inputs || []));
    }
  }
}

// v60.50 (data-path split): in a data run only assertions over producer-written artifacts execute.
// (a) Static, through the real runner's selection: the gates each producer lane runs before its push (and the reduced CI
//     of its data commit runs) are all declared `data`, and every lane selects at least one.
// (b) Dynamic, through the real runner: a sectioned fixture gate run as a data run executes its data section and not its
//     code section, and says how many it skipped; the same gate outside a data run executes both.
// (c) Negative control: the pre-fix ci-ai-intelligence-contract-check.mjs failed on every Monday (UTC) in the
//     refresh lanes; its gate is `code` now, so no lane's data run selects it.
{
  const { spawnSync } = await import('node:child_process');
  const { mkdtempSync, rmSync, writeFileSync } = await import('node:fs');
  const { tmpdir } = await import('node:os');
  const { join, resolve } = await import('node:path');
  const { SECTION_READS } = await import('./lib/gate-sections.mjs');
  const runner = (args, env = {}) => spawnSync(process.execPath, ['scripts/qa-runner.mjs', ...args], { encoding: 'utf8', env: { ...process.env, GITHUB_ACTIONS: '', ...env } });
  const allGates = new Map(Object.values(manifest.groups).flatMap((group) => group.gates || []).map((gate) => [gate.id, gate]));
  const laneSelections = {};
  for (const origin of Object.keys(manifest.originScopes || {})) {
    const listed = runner(['data-commit', '--origin', origin, '--list']);
    let selection = null;
    try { selection = JSON.parse(listed.stdout); } catch (_) { /* reported below */ }
    const notData = (selection?.gates || []).filter((gate) => gate.inputClass !== 'data').map((gate) => gate.id);
    laneSelections[origin] = selection?.gates || [];
    check(`v60.50 the ${origin} data run selects only data gates`, listed.status === 0 && selection?.dataRun === true && selection.gates.length > 0 && notData.length === 0,
      `status=${listed.status} notData=${notData.join(',')} ${String(listed.stderr || '').slice(-200)}`);
  }
  // The producers' own data-group step (`--group data --data-run`) selects by the same rule.
  const dataGroup = runner(['--group', 'data', '--data-run', '--list']);
  let dataSelection = null;
  try { dataSelection = JSON.parse(dataGroup.stdout); } catch (_) { /* reported below */ }
  laneSelections['data-group'] = dataSelection?.gates || [];
  check('v60.50 the producer data-group step selects only data gates', dataGroup.status === 0 && (dataSelection?.gates || []).length > 0 && dataSelection.gates.every((gate) => gate.inputClass === 'data'));
  check('v60.50 every gate a data run selects resolves to a declared data gate in the manifest',
    Object.values(laneSelections).flat().every((gate) => allGates.get(gate.id)?.inputClass === 'data'));

  // (b) the sectioned fixture gate through the real runner, data run and full run.
  check('v60.50 a section declares code, data or property', JSON.stringify(SECTION_READS) === JSON.stringify(['code', 'data', 'property']));
  const dir = mkdtempSync(join(tmpdir(), 'aio-data-path-'));
  try {
    const marker = (name) => join(dir, `${name}.ran`);
    const fixtureGate = join(dir, 'sectioned-gate.mjs');
    writeFileSync(fixtureGate, [
      `import { writeFileSync } from 'node:fs';`,
      `import { runSections } from ${JSON.stringify(new URL('./lib/gate-sections.mjs', import.meta.url).href)};`,
      `await runSections('sectioned-fixture', [`,
      `  ['code-part', () => writeFileSync(${JSON.stringify(marker('code'))}, '1'), 'code'],`,
      `  ['data-part', () => writeFileSync(${JSON.stringify(marker('data'))}, '1'), 'data'],`,
      `  ['property-part', () => { writeFileSync(${JSON.stringify(marker('property'))}, '1'); if (process.env.FIXTURE_PROPERTY_FAILS === '1') process.exit(1); }, 'property'],`,
      `]);`,
    ].join('\n'));
    // A whole-gate property fixture: the lookahead shape (no sections), failing on demand.
    const propertyGate = join(dir, 'property-gate.mjs');
    writeFileSync(propertyGate, `import { writeFileSync } from 'node:fs'; writeFileSync(${JSON.stringify(marker('whole'))}, '1'); if (process.env.FIXTURE_PROPERTY_FAILS === '1') process.exit(1);\n`);
    const fixtureManifest = join(dir, 'manifest.json');
    writeFileSync(fixtureManifest, JSON.stringify({ schemaVersion: manifest.schemaVersion, cacheVersion: manifest.cacheVersion, profiles: { full: ['data'] },
      impactRules: [], groups: { data: { phase: 1, kind: 'static', cache: false, inputs: [], gates: [
        { id: 'sectioned-fixture', inputClass: 'data', propertySections: true, script: resolve(fixtureGate) },
        { id: 'property-fixture', inputClass: 'property', script: resolve(propertyGate) }] } } }));
    const fixtureRun = (extra, env = {}) => {
      for (const name of ['code', 'data', 'property', 'whole']) rmSync(marker(name), { force: true });
      const run = runner(['--group', 'data', '--no-cache', ...extra], { AIO_QA_MANIFEST_PATH: fixtureManifest, AIO_QA_CACHE_DIR: join(dir, 'cache'), ...env });
      return { status: run.status, out: `${run.stdout}\n${run.stderr}`, code: existsSync(marker('code')), data: existsSync(marker('data')), property: existsSync(marker('property')), whole: existsSync(marker('whole')) };
    };
    const dataRun = fixtureRun(['--data-run']);
    check('v60.50 a data run executes the data section and skips the code section', dataRun.status === 0 && dataRun.data && !dataRun.code);
    // 2026-12-03 (refresh-data stalled 16 h on the lookahead warm-up): a data run never runs a code property, so a failing
    // property cannot block the data — whole gate or section.
    const dataRunFailingProperty = fixtureRun(['--data-run'], { FIXTURE_PROPERTY_FAILS: '1' });
    check('2026-12-03 a failing code property does not run in, or fail, a data run', dataRunFailingProperty.status === 0 && dataRunFailingProperty.data && !dataRunFailingProperty.property && !dataRunFailingProperty.whole, dataRunFailingProperty.out.slice(-400));
    const propertyRun = fixtureRun(['--properties'], { FIXTURE_PROPERTY_FAILS: '1' });
    check('2026-12-03 the property report runs only the property gate and sections and reports their failure', propertyRun.status === 1 && propertyRun.property && propertyRun.whole && !propertyRun.data && !propertyRun.code, propertyRun.out.slice(-400));
    const direct = spawnSync(process.execPath, [fixtureGate], { encoding: 'utf8', env: { ...process.env, AIO_QA_DATA_RUN: '1' } });
    check('v60.50 a gate names the code sections a data run skipped', direct.status === 0 && /data run: 2 code\/property section\(s\) skipped: code-part, property-part/.test(direct.stdout), direct.stdout.slice(-300));
    const fullRun = fixtureRun([]);
    check('v60.50 outside a data run the same gate executes every section', fullRun.status === 0 && fullRun.data && fullRun.code && fullRun.property && fullRun.whole, fullRun.out.slice(-400));
    const fullRunFailingProperty = fixtureRun([], { FIXTURE_PROPERTY_FAILS: '1' });
    check('2026-12-03 outside a data run (push CI) a failing code property fails the run', fullRunFailingProperty.status === 1, fullRunFailingProperty.out.slice(-300));
    const undeclared = spawnSync(process.execPath, ['--input-type=module', '-e',
      `import { runSections } from ${JSON.stringify(new URL('./lib/gate-sections.mjs', import.meta.url).href)}; await runSections('undeclared', [['x', () => {}]]);`], { encoding: 'utf8' });
    check('v60.50 a section that declares no input fails its gate', undeclared.status === 1 && /declare no input/.test(undeclared.stderr), undeclared.stderr.slice(-200));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  // (c) P2749 negative control.
  const aiIntelligence = allGates.get('ai-intelligence');
  check('v60.50 P2749 negative control: ai-intelligence (the Monday VIX fixture) is a code gate, absent from every lane\'s data run',
    aiIntelligence?.inputClass === 'code' && Object.values(laneSelections).every((gates) => !gates.some((gate) => gate.id === 'ai-intelligence')));

  // (d) 2026-12-03 negative control: from 12/02 21:22Z every refresh-data run failed 16 hours on the lookahead warm-up (a code
  // property over history depth). No lane's data run selects it; refresh-data's property report does, in a step that
  // reports and escalates and that the commit step does not wait on.
  const lookahead = allGates.get('lookahead-check');
  check('2026-12-03 negative control: lookahead-check is a property gate, absent from every lane\'s data run',
    lookahead?.inputClass === 'property' && Object.values(laneSelections).every((gates) => !gates.some((gate) => gate.id === 'lookahead-check')));
  const propertyListed = runner(['data-commit', '--origin', 'refresh-data', '--properties', '--list']);
  let propertySelection = null;
  try { propertySelection = JSON.parse(propertyListed.stdout); } catch (_) { /* reported below */ }
  const propertyIds = (propertySelection?.gates || []).map((gate) => gate.id);
  check('2026-12-03 the refresh-data property report selects the property gates and data gates with property sections, nothing else',
    propertyListed.status === 0 && propertySelection?.propertyRun === true && propertySelection?.dataRun === false && propertyIds.includes('lookahead-check')
      && propertyIds.every((id) => allGates.get(id)?.inputClass === 'property' || allGates.get(id)?.propertySections === true), `status=${propertyListed.status} ids=${propertyIds.join(',')}`);
  const refreshWorkflow = load(readFileSync('.github/workflows/refresh-data.yml', 'utf8'));
  const refreshSteps = Object.values(refreshWorkflow.jobs || {}).flatMap((job) => job.steps || []);
  const propertyStep = refreshSteps.find((step) => step.id === 'code-properties');
  const commitStep = refreshSteps.find((step) => step.id === 'commit');
  check('2026-12-03 refresh-data runs the property report in its own non-blocking step',
    /qa-runner\.mjs data-commit --origin refresh-data --properties\b/.test(String(propertyStep?.run || '')) && propertyStep?.['continue-on-error'] === true
      && !/qa-runner\.mjs[^\n]*--properties/.test(refreshSteps.filter((step) => step !== propertyStep).map((step) => String(step.run || '')).join('\n')));
  check('2026-12-03 the data commit does not wait on the property report', !!commitStep && !/code-properties/.test(String(commitStep.if || '')));
  check('2026-12-03 a failed property report is escalated (property-alert job reads its outcome)',
    /code-properties/.test(JSON.stringify(refreshWorkflow.jobs?.refresh?.outputs || {})) && !!refreshWorkflow.jobs?.['property-alert']);
}

if (errors.length) {
  console.error('QA pipeline contract failed:');
  errors.forEach((error) => console.error(` - ${error}`));
  process.exit(1);
}
console.log(`QA pipeline contract OK: ${ids.length} gates, phased aggregation, impact cache, isolated Pages and external watchdog.`);
