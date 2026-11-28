#!/usr/bin/env node
// Masters (13F) contract and manager row store. v58.86 gate consolidation: the sections below were separate gates until v58.86. They check one subject, so one gate
// runs them in order; every section runs even when an earlier one fails, and the failure names the section.
import { runSections } from './lib/gate-sections.mjs';

await runSections('masters-contract', [
// ── section masters-contract (was ci-masters-contract-check.mjs) ──
['masters-contract', async () => {
const { default: fs } = await import('node:fs');
const { default: path } = await import('node:path');
const { fileURLToPath } = await import('node:url');
const { createHash } = await import('node:crypto');
const { execFileSync } = await import('node:child_process');
const { rawHoldingRow } = await import('./lib/masters-raw-rows.mjs');
const { assembleManagerRows, MANAGER_STORE_DIR, MANAGER_STORE_MANIFEST_PATH, compareManagerStoreFiles, isManagerStoreFile } = await import('./lib/masters-manager-store.mjs');

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const staged = process.argv.includes('--staged');
const readFromGitIndex = (file) => execFileSync('git', ['show', `:${file}`], {
  cwd: root,
  encoding: 'utf8',
  maxBuffer: 256 * 1024 * 1024,
  stdio: ['ignore', 'pipe', 'pipe']
});
const read = (file) => staged ? readFromGitIndex(file) : fs.readFileSync(path.join(root, file), 'utf8');
const artifactExists = (file) => {
  if (!staged) return fs.existsSync(path.join(root, file));
  try {
    readFromGitIndex(file);
    return true;
  } catch {
    return false;
  }
};
const artifactBytes = (file) => Buffer.byteLength(read(file));
const fail = (message) => { throw new Error(`[masters-contract] ${message}`); };
const rawRowComparable = (row) => ['priorValue', 'priorShares', 'valueDelta', 'sharesDelta'].some((key) => row[key] != null) || row.action !== 'UNAVAILABLE' || row.comparisonStatus !== 'RAW_ROW_NOT_COMPARABLE' || row.actionConfidence !== 'NOT_AVAILABLE' || row.actionBasis !== 'NOT_AVAILABLE';
const splitFixture = [10, 20].map((value) => ({ issuer: 'APPLE INC', value, shares: value * 2, priorValue: 5, priorShares: 10, valueDelta: 8107036430, sharesDelta: 50, action: 'INCREASED', comparisonStatus: 'VERIFIED_PRIOR_PERIOD' }));
if (!splitFixture.every(rawRowComparable) || splitFixture.map(rawHoldingRow).some(rawRowComparable) || splitFixture.map(rawHoldingRow).reduce((sum, row) => sum + row.value, 0) !== 30) fail('raw split-row normalization must reject aggregate deltas and preserve reported values');

const index = read('index.html');
const core = (read('js/aio-core.js') + String.fromCharCode(10) + read('js/aio-qa-audits.js')) /* P1329: audits live in the QA bundle */;
const routes = read('src/app/routes.js');
const slices = read('src/app/vertical-slices.js');
const bootstrap = read('src/app/bootstrap.js');
const page = read('src/ui/pages/masters.js') + read('src/ui/pages/masters-views.js'); // View builders split out of the page
const mastersFormat = read('src/domain/masters/holdings-format.js'); // Page registry/coverage/formatters moved here
const worker = read('sw.js');
const golden = JSON.parse(read('architecture/golden-routes.json'));
const mastersIndex = JSON.parse(read('public-data/masters/index.json'));
const filings = JSON.parse(read('public-data/masters/filings.json'));
const holdings = JSON.parse(read('public-data/masters/holdings.json'));
const runtimeHoldings = JSON.parse(read('public-data/masters/holdings-summary.json'));
const securityMaster = JSON.parse(read('public-data/masters/security-master.json'));
const referenceMaster = JSON.parse(read('public-data/masters/security-master-reference.json'));
const tickerIndexReference = JSON.parse(read('public-data/masters/ticker-index-reference.json'));
const historyIndex = JSON.parse(read('public-data/masters/history-index.json'));
const historyRows = JSON.parse(read('public-data/masters/history-holdings.json'));
const issuerAggregates = JSON.parse(read('public-data/masters/issuer-aggregates.json'));
const managerCatalog = JSON.parse(read('public-data/masters/manager-catalog.json'));
const rowPreviews = JSON.parse(read('public-data/masters/manager-row-previews.json'));
const filingDiscovery = JSON.parse(read('public-data/masters/filing-discovery.json'));
const managerPrinciples = JSON.parse(read('public-data/masters/manager-principles.json'));

for (const [label, source, marker] of [
  ['route registry', routes, "'masters'"],
  ['vertical slice', slices, 'vs12-masters'],
  ['bootstrap import', bootstrap, "../ui/pages/masters.js"],
  ['route dynamic import', bootstrap, "loader: () => import('../ui/pages/masters.js')"],
  ['bootstrap mount', bootstrap, 'createMastersPage({ root, documentRef })'],
  ['page DOM', index, 'id="page-masters"'],
  ['navigation (리서치 라이브러리 hub, 2026-10-05)', index, 'data-hub-routes="principles atlas masters"'],
  // P1111 removed the service worker's runtime registry (no reader, 11 stale
  // paths). Offline ownership of a page module comes from the request-driven
  // shell rule; the module's own wiring is covered by the route dynamic import row.
  ['service worker runtime-caches page modules', worker, '(?:js|src)'],
  ['native page factory', page, 'export function createMastersPage'],
  ['SEC source boundary', page, 'SEC EDGAR'],
  ['reference sector mapping', page, 'createReferenceSectorView'],
  ['reference ticker lookup page', page, 'TICKER_INDEX_REFERENCE_URL'],
  ['reference ticker lookup renderer', page, 'createTickerLookup'],
  ['reference ticker lookup boundary', page, 'mastersTickerLookup'],
  ['reference ticker lookup', core, 'ticker-index-reference.json'],
  ['filing history', page, 'HISTORY_INDEX_URL'],
  ['manager history shards', page, 'managerShards'],
  ['issuer aggregate renderer', page, 'createIssuerAggregateView'],
  ['manager catalog', page, 'MANAGER_CATALOG_URL'],
  ['manager catalog state', page, 'aioMastersCatalog'],
  ['row preview artifact', page, 'ROW_PREVIEWS_URL'],
  ['row preview state', page, 'aioMastersPreviews'],
  ['row preview renderer', page, 'createRowPreviewView'],
  ['filing discovery artifact', page, 'FILING_DISCOVERY_URL'],
  ['manager row shards', page, 'managerShards'],
  ['manager principles artifact', page, 'MANAGER_PRINCIPLES_URL'],
  ['capability error isolation', page, 'Promise.allSettled'],
  ['route abort signal', page, 'scope?.signal'],
  ['shared artifact cache', page, 'loadArtifactUrl(root, '],
  ['pending state', mastersFormat, "status: 'PENDING'"]
]) if (!source.includes(marker)) fail(`${label} missing marker: ${marker}`);

if (/^import\s+\{[^\n]*createMastersPage[^\n]*from\s+['"]\.\.\/ui\/pages\/masters\.js['"]/m.test(bootstrap)) fail('masters page returned to the initial static module graph');

if (!golden.routes.includes('masters') || golden.routes.length !== JSON.parse(read('architecture/route-owners.json')).counts.totalRoutes) fail('golden route does not contain masters or drifted from the route registry (P1321)');
if (!/data-masters-content/.test(index)) fail('page markup lacks renderer mount');
const managersView = fs.readFileSync(new URL('../src/ui/knowledge/managers-view.js', import.meta.url), 'utf8');
if (!/13F는 전체 포트폴리오가 아니다/.test(managersView) || /재검산된 경우에만 전체 포트폴리오로 표시/.test(index + managersView)) fail('page must carry the bounded 13F coverage disclosure without calling it the complete portfolio');
if (/data-live-price|data-live-chg|targetPrice|target-price/.test(page + mastersFormat)) fail('masters page must not promote live market or target claims');
if (/currentPrice|targetPrice|BUY|SELL/.test(page + mastersFormat)) fail('masters page must not promote current market or trading claims');
if (/\bnoop\b/.test(page)) fail('masters detail tabs must not be noop controls');
if (!/replaceChildren/.test(page) || /innerHTML/.test(page + mastersFormat)) fail('masters renderer must use safe DOM construction');
if (!page.includes('FILINGS_URL') || !page.includes('HOLDINGS_URL') || !page.includes('SECURITY_MASTER_URL') || !page.includes('SECURITY_MASTER_REFERENCE_URL') || !page.includes('createTopHoldingTable') || !page.includes('createFullHoldingsView') || !page.includes('createChangeLedger') || !page.includes("valueReconciliationStatus === 'MISMATCH'") || !page.includes('aioMastersHoldings') || !page.includes('aioMastersSecurityMaster') || !/^REFERENCE_METADATA_(?:CONNECTED|CURRENT|PARTIAL)$/.test(filings.status)) fail('SEC metadata/holdings/security-master artifacts are not connected');
// The reverse lookup must have an explicit error state (it used to stay on '불러오는 중' forever
// after a failed fetch), start its ledger load at mount, and the manager cards must precede lookup/coverage.
if (!/loadState === 'error'/.test(page) || !page.includes('retry-ticker-index') || !/loadState === 'idle'/.test(page) || !/addEventListener\('focusin', onFocusIn\)/.test(page) || /start the ticker ledger at mount/.test(page)) fail('P1325 ticker lookup lost its explicit error/retry state or mount-time load');
// The style comparison sits between the manager cards and the lookup; the cards still come first.
const managersViewSource = fs.readFileSync(new URL('../src/ui/knowledge/managers-view.js', import.meta.url), 'utf8');
// 2026-10-05 리서치 라이브러리: managers are the contents column, the open manager is the document and the ticker
// lookup sits in the connections column, so the style groups always render before the lookup.
if (!page.includes('renderManagersPage(documentRef, {') || !page.includes('content.replaceChildren(shell)') || managersViewSource.indexOf('nav.appendChild(group)') < 0 || managersViewSource.indexOf('nav.appendChild(group)') > managersViewSource.indexOf("asideBlock(doc, '종목으로 찾기')")) fail('P1325 Masters manager list must render before the ticker lookup');
if (![8, 38].includes(filings.managers.length) || filings.managers.filter((manager) => manager.cik).length < 7) fail('SEC metadata counts drifted');
if (filingDiscovery.schema !== 'masters-sec-filing-discovery.v2' || filingDiscovery.coverage?.filerProfiles !== 37 || filingDiscovery.coverage.discovered + filingDiscovery.coverage.blocked !== 37 || filingDiscovery.coverage.ownershipEvents == null || filingDiscovery.coverage.ownershipManagers == null) fail('SEC 13F/13D/G filing discovery coverage is incomplete');
if (filingDiscovery.status === 'CURRENT' && (filingDiscovery.coverage.discovered !== 37 || filingDiscovery.coverage.blocked !== 0 || filingDiscovery.managers.some((manager) => manager.status !== 'DISCOVERED' || !manager.latestSubmission?.accession || !manager.latestHoldings?.accession))) fail('current SEC filing discovery lacks all 37 filer accessions');
if (filingDiscovery.status === 'BLOCKED' && (filingDiscovery.coverage.blocked !== 37 || filingDiscovery.managers.some((manager) => manager.status !== 'BLOCKED' || !manager.reason))) fail('blocked SEC filing discovery is not explicit');
if (!['CURRENT', 'BLOCKED', 'PARTIAL'].includes(filingDiscovery.status)) fail('SEC filing discovery status is invalid');
// The 13D/G block names what the filing is (5% 이상 대량 보유, 13D vs 13G) in reader language.
if (!page.includes('createOwnershipEvents') || !page.includes('5% 이상 대량 보유 신고') || !page.includes('13D는 경영에 영향을 줄 뜻')) fail('Schedule 13D/G ownership-event boundary is not connected to Masters');
if (managerPrinciples.schema !== 'masters-manager-principles.v1' || !managerPrinciples.profiles?.some((profile) => profile.managerId === 'mark-minervini' && profile.statedPrinciples?.length >= 4 && profile.sourceUrl) || !page.includes('createPrinciplesView') || !page.includes('createInvestorCompareView')) fail('investment-principles or investor-comparison surface is incomplete');
const filerIds = new Set(managerCatalog.managers.filter((manager) => manager.type !== 'METHOD_ONLY').map((manager) => manager.id));
const fullManagers = holdings.managers.filter((manager) => filerIds.has(manager.id) && Number(manager.verification?.fullRowCount) > 0);
const fullIds = new Set(fullManagers.map((manager) => manager.id));
const currentFullManagers = fullManagers.filter((manager) => manager.freshnessStatus === 'CURRENT_REFERENCE' && manager.verification?.reportPeriod === holdings.latestAvailablePeriod);
const staleFullManagers = fullManagers.filter((manager) => !currentFullManagers.includes(manager));
const previewOnlyIds = new Set(rowPreviews.managers.map((manager) => manager.managerId).filter((managerId) => filerIds.has(managerId) && !fullIds.has(managerId)));
const metadataOnlyIds = [...filerIds].filter((managerId) => !fullIds.has(managerId) && !previewOnlyIds.has(managerId));
const methodOnlyProfiles = managerCatalog.managers.filter((manager) => manager.type === 'METHOD_ONLY');
const officialPrinciples = managerPrinciples.profiles.filter((profile) => profile.sourceUrl && profile.statedPrinciples?.length);
const currentClassification = {
  currentFull: currentFullManagers.length,
  staleFull: staleFullManagers.length,
  previewOnly: previewOnlyIds.size,
  metadataOnly: metadataOnlyIds.length,
  methodOnly: methodOnlyProfiles.length,
  latestPeriodMissing: filerIds.size - currentFullManagers.length,
  officialPrinciples: officialPrinciples.length,
  verifiedSecurityRecords: Number(securityMaster.coverage?.recordsPublished || 0)
};
if (currentClassification.currentFull + currentClassification.staleFull + currentClassification.previewOnly + currentClassification.metadataOnly !== filerIds.size || currentClassification.latestPeriodMissing !== filerIds.size - currentClassification.currentFull || currentClassification.methodOnly !== 1) fail(`current user-visible coverage partition is inconsistent: ${JSON.stringify(currentClassification)}`);
if (filingDiscovery.status !== 'CURRENT' || filingDiscovery.coverage.discovered !== filerIds.size || filingDiscovery.coverage.blocked !== 0 || filingDiscovery.coverage.holdingsRowsCurrent !== holdings.reconciledManagers || filingDiscovery.coverage.holdingsRowsPending !== filerIds.size - holdings.reconciledManagers) fail('current discovery/row artifact reconciliation is incomplete');
if (/aioMastersData\s*=\s*['"]connected['"]/.test(page) || !page.includes('coverageSummary.state') || !mastersFormat.includes('discoveryComplete && rowCoverageComplete && enrichmentComplete') || !page.includes('mastersEnrichmentState')) fail('aioMastersData can still overstate discovery/row/enrichment coverage as complete');
if (!page.includes('masters-compare-period-mismatch') || !page.includes('row.reportPeriod === commonPeriod') || !page.includes("'행 확인 필요'")) fail('mixed-period comparison or unknown-row fail-closed contract is missing');
for (const marker of ['masters-coverage-classification', 'masters-latest-quarter-boundary', 'masters-discovery-boundary', 'masters-enrichment-boundary', '최신 전체 행', '지연 전체 행', '원문 미리보기만', '메타데이터만', '공식 투자 원칙 원고', '검증 issuer·ticker·sector master']) {
  if (!page.includes(marker)) fail(`user-visible Masters coverage boundary missing: ${marker}`);
}
if (!page.includes('repository 변수 설정 존재 여부와 같은 뜻이 아닙니다') || page.includes('SEC 공정접근 연락 정보가 설정된 온라인 수집 전까지')) fail('SEC discovery UI still conflates artifact execution with repository variable configuration');
const scion = filings.managers.find((manager) => manager.id === 'scion-asset-management');
if (scion?.cik !== '0001649339' || scion.status !== 'VERIFIED_ROWS') fail('Scion filing boundary drifted');
// The row totals move every quarter (a manager that closes thirty positions is not a defect), so the contract is that
// each manager with full rows still has holdings and a prior-period comparison, not a fixed total. Run 44059301011
// (11/17) failed here on the first chain with 2026-09-30 filings and the lane went into backoff; each condition now
// names itself.
{
  const rowManagers = (rows) => new Set((rows || []).map((row) => row.managerId));
  const holdingManagers = rowManagers(holdings.allHoldings);
  const comparisonManagers = rowManagers(holdings.comparisons);
  const drift = [
    [!/^REFERENCE_ROWS_(?:CONNECTED|PARTIAL)$/.test(holdings.status), `status ${holdings.status}`],
    [holdings.managers.length < 7 || holdings.reconciledManagers < 7 || holdings.reconciledComparisons < 7, `managers ${holdings.managers.length}, reconciled ${holdings.reconciledManagers}, comparisons reconciled ${holdings.reconciledComparisons}`],
    [holdings.holdingRowsPublished !== holdings.holdings.length, `holdingRowsPublished ${holdings.holdingRowsPublished} vs holdings ${holdings.holdings.length}`],
    [holdings.comparisonRowsPublished > holdings.holdingRowsPublished, `comparisonRowsPublished ${holdings.comparisonRowsPublished} above holdingRowsPublished ${holdings.holdingRowsPublished}`],
    [!(holdings.fullRowsAvailable > 0) || !(holdings.fullComparisonRowsAvailable > 0), `fullRowsAvailable ${holdings.fullRowsAvailable}, fullComparisonRowsAvailable ${holdings.fullComparisonRowsAvailable}`],
    [holdingManagers.size < 7, `managers with full rows ${holdingManagers.size}`],
    [[...holdingManagers].some((id) => !comparisonManagers.has(id)), `managers without a prior-period comparison: ${[...holdingManagers].filter((id) => !comparisonManagers.has(id)).join(', ')}`]
  ].filter(([bad]) => bad).map(([, text]) => text);
  if (drift.length) fail(`SEC holdings or prior-period comparison counts drifted: ${drift.join('; ')}`);
}
if (runtimeHoldings.schema !== 'masters-13f-runtime-summary.v1' || runtimeHoldings.artifactRole !== 'PAGE_BOOTSTRAP' || runtimeHoldings.allHoldings || runtimeHoldings.fullRowsAvailable !== holdings.fullRowsAvailable || Object.keys(runtimeHoldings.managerShards || {}).length !== holdings.managers.length || runtimeHoldings.shardIntegrityStatus !== 'VERIFIED' || runtimeHoldings.shardsVerified !== holdings.managers.length || runtimeHoldings.comparisonRowsPublished !== runtimeHoldings.topRowsWithComparison || runtimeHoldings.comparisonRowsScope !== 'COMPACT_TOP_HOLDINGS_ONLY' || runtimeHoldings.fullComparisonRowsAvailable !== holdings.fullComparisonRowsAvailable || runtimeHoldings.managerProjectionPolicy?.artifactRole !== 'BOUNDED_WEB_PROJECTION' || runtimeHoldings.managerProjectionPolicy?.rowLimitPerCollection !== 200 || runtimeHoldings.managerProjectionPolicy?.maxBytes !== 512 * 1024 || runtimeHoldings.managerProjectionPolicy?.fullRowStore !== 'BULK_OBJECT_STORAGE_REQUIRED' || Buffer.byteLength(JSON.stringify(runtimeHoldings)) > 280 * 1024 || !page.includes("holdings-summary.json") || !page.includes('integrity: descriptor.sha256') || !page.includes('전체 보유 내역은 필요할 때만 불러옵니다') /* P1488: bounded projection loads on request; copy in reader language */) fail('Masters runtime summary does not enforce the verified-shard, bounded projection, integrity, and initial payload budget');
if (page.includes("history-holdings.json") || page.includes("issuer-aggregates.json")) fail('Masters browser consumer must not request monolithic history or issuer artifacts');
// v59.82 (hosting review option A): the row store lives on the masters-store branch; main carries its manifest. Every
// descriptor is checked against the manifest always; the rows themselves are read only when the local directory is
// exactly the manifest's tree. --staged (the producer's commit) requires that, so a producer never commits a manifest
// for rows it did not verify; a plain checkout without the rows (CI, fresh worktree) prints a labelled SKIP.
const storeManifest = JSON.parse(read(MANAGER_STORE_MANIFEST_PATH));
const storeDir = path.join(root, MANAGER_STORE_DIR);
const storeFiles = fs.existsSync(storeDir) ? fs.readdirSync(storeDir).filter(isManagerStoreFile).map((name) => ({ name, buffer: fs.readFileSync(path.join(storeDir, name)) })) : [];
const storeLocal = compareManagerStoreFiles(storeManifest, storeFiles);
if (storeLocal.status === 'mismatch' && (staged || storeManifest?.schema !== 'masters-13f-manager-store-manifest.v1')) fail(`manager row store does not match ${MANAGER_STORE_MANIFEST_PATH}: ${storeLocal.drift.slice(0, 5).join(' ')}`);
if (execFileSync('git', ['ls-files', '--cached', '--', MANAGER_STORE_DIR], { cwd: root, encoding: 'utf8' }).trim()) fail('manager row files are tracked on main; they belong on the masters-store branch');
if (storeLocal.status !== 'match') console.log(`[masters-contract] SKIP row-content checks: local ${MANAGER_STORE_DIR} is ${storeLocal.status} against the manifest (node scripts/masters-managers-store.mjs restore)`);
if (holdings.managerShards) {
  if ((holdings.allHoldings || []).some(rawRowComparable)) fail('embedded raw rows carry unverified aggregate comparisons');
  for (const [managerId, descriptor] of Object.entries(holdings.managerShards)) {
    if (!descriptor.url || descriptor.fullRows <= 0 || descriptor.comparisonRows < 0 || !descriptor.accession) fail(`manager row shard descriptor incomplete for ${managerId}`);
    const stored = storeManifest.managers?.[managerId];
    if (!stored || stored.accession !== descriptor.accession || stored.fullRows !== descriptor.fullRows || stored.comparisonRows !== descriptor.comparisonRows) fail(`manager row store manifest drift for ${managerId}: declared ${descriptor.accession} ${descriptor.fullRows}/${descriptor.comparisonRows}, manifest ${stored ? `${stored.accession} ${stored.fullRows}/${stored.comparisonRows}` : 'missing'}`);
    if (storeLocal.status !== 'match') continue;
    const shardFile = descriptor.url.replace(/^\.\//, '');
    if (!fs.existsSync(path.join(root, shardFile))) fail(`manager row shard missing for ${managerId}`);
    const shardDir = shardFile.slice(0, shardFile.lastIndexOf('/') + 1);
    let shard;
    try { const readStore = (file) => fs.readFileSync(path.join(root, file), 'utf8'); shard = assembleManagerRows(JSON.parse(readStore(shardFile)), (name) => readStore(`${shardDir}${name}`)); }
    catch (error) { fail(`manager row shard store invalid for ${managerId}: ${error.message}`); }
    if ((shard.holdings || []).some(rawRowComparable)) fail(`raw manager rows carry unverified aggregate comparisons for ${managerId}`);
    if (shard.managerId !== managerId || shard.latestFiling?.accession !== descriptor.accession || shard.holdings?.length !== descriptor.fullRows || shard.comparisons?.length !== descriptor.comparisonRows) fail(`manager row shard content drift for ${managerId}: declared ${descriptor.fullRows}/${descriptor.comparisonRows}, actual ${shard.holdings?.length || 0}/${shard.comparisons?.length || 0}`);
  }
  if (holdings.fullRowsAvailable < holdings.embeddedFullRowsAvailable || holdings.fullComparisonRowsAvailable < holdings.embeddedFullComparisonRowsAvailable) fail('manager shard totals are below embedded totals');
}
for (const [managerId, descriptor] of Object.entries(runtimeHoldings.managerShards || {})) {
  if (descriptor.artifactRole !== 'BOUNDED_WEB_PROJECTION' || !/^\.\/public-data\/objects\/masters\/[a-f0-9]{64}\.json$/.test(descriptor.url) || descriptor.sha256 !== descriptor.url.match(/([a-f0-9]{64})\.json$/)?.[1] || descriptor.bytes > 512 * 1024 || descriptor.projectionRows > 200 || descriptor.comparisonProjectionRows > 200 || descriptor.fullRows < descriptor.projectionRows || descriptor.comparisonRows < descriptor.comparisonProjectionRows) fail(`bounded projection descriptor invalid for ${managerId}`);
  const shardFile = descriptor.url.replace(/^\.\//, '');
  const shardText = read(shardFile);
  const shard = JSON.parse(shardText);
  if ((shard.holdings || []).some(rawRowComparable)) fail(`raw projection rows carry unverified aggregate comparisons for ${managerId}`);
  if (createHash('sha256').update(shardText).digest('hex') !== descriptor.sha256 || Buffer.byteLength(shardText) !== descriptor.bytes) fail(`bounded projection digest/bytes drift for ${managerId}`);
  if (shard.managerId !== managerId || shard.artifactRole !== descriptor.artifactRole || shard.latestFiling?.accession !== descriptor.accession || shard.holdings?.length !== descriptor.projectionRows || shard.comparisons?.length !== descriptor.comparisonProjectionRows || shard.fullRowsAvailable !== descriptor.fullRows || shard.fullComparisonsAvailable !== descriptor.comparisonRows) fail(`bounded projection content drift for ${managerId}`);
}
if (Object.keys(historyIndex.managerShards || {}).length !== historyIndex.managers.length || historyIndex.managers.length !== historyIndex.connectedManagers) fail('manager history runtime shard coverage is incomplete');
for (const descriptor of Object.values(historyIndex.managerShards || {})) {
  const shardFile = descriptor.url.replace(/^\.\//, '');
  if (!artifactExists(shardFile) || artifactBytes(shardFile) > 100 * 1024) fail(`manager history shard missing or over 100KB: ${descriptor.url}`);
}
const historyShardRows = Object.values(historyIndex.managerShards || {}).reduce((sum, descriptor) => sum + Number(descriptor.historyRows || 0), 0);
if (historyRows.rowsImported !== historyShardRows) fail(`master history row total drifted from runtime shards: artifact=${historyRows.rowsImported}, shards=${historyShardRows}`);
if (holdings.managers.some((manager) => manager.status !== 'VERIFIED_ROWS' || !manager.verification.countReconciled)) fail('SEC cover-page reconciliation is incomplete');
for (const manager of holdings.managers) {
  const verification = manager.verification;
  const coverTotal = verification.cover?.tableValueTotal;
  const parsedTotal = verification.parsedValueTotal;
  const delta = Number(parsedTotal) - Number(coverTotal);
  const expectedStatus = delta === 0 ? 'EXACT' : Math.abs(delta) <= 1 ? 'EXCEPTION_DISCLOSED' : 'MISMATCH';
  if (!Number.isFinite(Number(coverTotal)) || !Number.isFinite(Number(parsedTotal)) || verification.valueDelta !== delta || verification.valueReconciliationStatus !== expectedStatus) fail(`SEC value reconciliation is incomplete for ${manager.id}`);
  if (expectedStatus === 'MISMATCH' && !page.includes('총액 기반 해석을 보류')) fail(`SEC cover total mismatch lacks a fail-closed UI boundary for ${manager.id}`);
}
if (holdings.managers.some((manager) => !manager.verification.priorReportPeriod || !manager.verification.priorCountReconciled)) fail('SEC prior-period reconciliation is incomplete');
if (holdings.holdings.some((row) => row.comparisonStatus !== 'VERIFIED_PRIOR_PERIOD' || !row.cusipNormalized || !row.action)) fail('SEC row comparison fields are incomplete');
const rawUniqueCusips = new Set((holdings.allHoldings || []).map((row) => row.cusipNormalized || row.cusip).filter(Boolean)).size;
const rawUniqueIssuerNames = new Set((holdings.allHoldings || []).map((row) => row.issuer).filter(Boolean)).size;
if (mastersIndex.normalizationStatus !== 'PENDING_VERIFIED_SECURITY_MASTER' || mastersIndex.rawUniqueCusips !== rawUniqueCusips || mastersIndex.rawUniqueIssuerNames !== rawUniqueIssuerNames || mastersIndex.mappedRows !== 0 || mastersIndex.securityMasterArtifact !== 'public-data/masters/security-master.json') fail('security-master normalization boundary drifted');
if (mastersIndex.issuerAggregateArtifact !== 'public-data/masters/issuer-aggregates.json' || mastersIndex.issuerAggregateStatus !== 'RAW_CUSIP_MULTI_QUARTER_CONNECTED' || mastersIndex.issuerAggregateRecords !== issuerAggregates.coverage?.aggregateRecords || mastersIndex.issuerAggregateReviewQueue !== issuerAggregates.coverage?.reviewQueue) fail('issuer aggregate index metadata drifted');
if (mastersIndex.fullRowsAvailable !== holdings.fullRowsAvailable || mastersIndex.holdingRowsPublished !== holdings.holdingRowsPublished || mastersIndex.reconciledManagers !== holdings.reconciledManagers || mastersIndex.fullComparisonRowsAvailable !== holdings.fullComparisonRowsAvailable || mastersIndex.comparisonRowsPublished !== holdings.comparisonRowsPublished || mastersIndex.reconciledComparisons !== holdings.reconciledComparisons) fail('masters index comparison metadata drifted from the holdings artifact');
if (mastersIndex.rowPreviewArtifact !== 'public-data/masters/manager-row-previews.json' || mastersIndex.rowPreviewStatus !== 'SEC_ROW_PREVIEW_CONNECTED' || mastersIndex.rowPreviewManagers !== 5 || mastersIndex.previewRows !== 55) fail('masters index row-preview metadata drifted');
if (securityMaster.status !== 'REFERENCE_NORMALIZATION_PENDING' || securityMaster.sourceArtifact !== 'public-data/masters/holdings.json' || securityMaster.coverage?.rawUniqueCusips !== rawUniqueCusips || securityMaster.coverage?.rawUniqueIssuerNames !== rawUniqueIssuerNames || securityMaster.coverage?.mappedRows !== 0 || securityMaster.coverage?.recordsPublished !== 0 || securityMaster.coverage?.sectorWeightsPublished !== false || securityMaster.records?.length !== 0) fail('security-master artifact boundary drifted');
if (issuerAggregates.schema !== 'masters-13f-issuer-aggregates.v1' || issuerAggregates.status !== 'RAW_CUSIP_MULTI_QUARTER_CONNECTED' || issuerAggregates.coverage?.inputRows <= 0 || issuerAggregates.coverage?.aggregateRecords !== issuerAggregates.aggregates?.length || issuerAggregates.coverage?.tickerPublished !== 0 || issuerAggregates.coverage?.sectorPublished !== 0 || issuerAggregates.aggregates?.some((record) => !record.managerId || !record.cusipNormalized || !record.periods?.length || record.tickerStatus !== 'NOT_PUBLISHED' || record.sectorStatus !== 'NOT_PUBLISHED' || record.corporateActionStatus !== 'REVIEW_REQUIRED')) fail('issuer aggregate artifact boundary drifted');
if (referenceMaster.status !== 'REFERENCE_MAPPING_CONNECTED' || referenceMaster.coverage?.rawCompactRows !== 68 || referenceMaster.coverage?.verifiedTickerRows !== 0 || referenceMaster.coverage?.verifiedSectorRows !== 0 || referenceMaster.records?.length !== referenceMaster.coverage?.referenceSectorRows) fail('reference security-master mapping boundary drifted');
const referenceTickerByCusip = new Map((referenceMaster.records || []).filter((record) => record.cusipNormalized && record.tickerReference).map((record) => [record.cusipNormalized, record]));
const expectedReferenceTickerMatches = (holdings.allHoldings || []).filter((row) => referenceTickerByCusip.has(row.cusipNormalized || row.cusip)).length;
if (tickerIndexReference.schema !== 'masters-13f-reference-ticker-index.v1' || tickerIndexReference.artifactRole !== 'REFERENCE_ONLY_TICKER_LOOKUP' || tickerIndexReference.sourceKind !== 'SEC_EDGAR_DERIVED_REFERENCE' || tickerIndexReference.status !== 'REFERENCE_ONLY' || tickerIndexReference.coverage?.sourceCurrentRows !== holdings.allHoldings.length || tickerIndexReference.coverage?.matchedCurrentRows !== expectedReferenceTickerMatches || tickerIndexReference.coverage?.unmappedCurrentRows !== holdings.allHoldings.length - expectedReferenceTickerMatches || tickerIndexReference.coverage?.verifiedTickerRows !== 0 || tickerIndexReference.coverage?.sectorWeightsPublished !== false || tickerIndexReference.records?.length !== tickerIndexReference.coverage?.referenceTickerCount || !tickerIndexReference.policy.includes('Absence') || !tickerIndexReference.boundary.includes('unverified')) fail('reference-only 13F ticker index boundary or coverage drifted');
// Ticker chips come only from exact CUSIP matches. A published OpenFIGI cache keeps tickers only on
// EXACT answers, and every `tickerExact` the runtime builder embeds is a plain symbol.
{
  const exactSymbol = /^[A-Z]{1,5}(?:-[A-Z]{1,2})?$/;
  if (artifactExists('public-data/masters/cusip-ticker-map.json')) {
    const figi = JSON.parse(read('public-data/masters/cusip-ticker-map.json'));
    const bad = Object.entries(figi.entries || {}).filter(([cusip, entry]) => !/^[0-9A-Z]{9}$/.test(cusip) || (entry.s === 'EXACT' ? !exactSymbol.test(entry.t || '') : 't' in entry));
    if (figi.schema !== 'masters-cusip-ticker-map.v1' || bad.length) fail(`OpenFIGI CUSIP map holds a non-exact ticker: ${JSON.stringify(bad.slice(0, 3))}`);
  }
  const badEmbedded = (runtimeHoldings.holdings || []).filter((row) => 'tickerExact' in row && !exactSymbol.test(row.tickerExact));
  if (badEmbedded.length) fail(`runtime summary embeds a malformed tickerExact: ${JSON.stringify(badEmbedded.slice(0, 3))}`);
}
if (tickerIndexReference.records?.some((record) => !record.tickerReference || record.mappingStatus !== 'REFERENCE_ONLY' || !record.rows?.length || record.rows.some((row) => !row.managerId || !row.reportPeriod || !row.cusip || row.sourceUrl == null))) fail('reference-only 13F ticker index rows are incomplete');
if (mastersIndex.tickerIndexArtifact !== 'public-data/masters/ticker-index-reference.json' || mastersIndex.tickerIndexStatus !== 'REFERENCE_ONLY' || mastersIndex.tickerIndexReferenceCount !== tickerIndexReference.records.length || mastersIndex.tickerIndexMatchedRows !== expectedReferenceTickerMatches) fail('masters index does not expose the reference-only 13F ticker index metadata');
if (!core.includes('mappingStatus') || !core.includes('reference-rows-found') || !core.includes('reference-mapping-not-found') || !core.includes('tickerReference is not SEC-provided')) fail('13F chat reverse lookup lacks explicit reference-only/missing-mapping boundaries');
const isHistoryComposed = historyIndex.schemaVersion === 'masters-13f-history-index.v3';
if (historyIndex.status !== 'FILING_HISTORY_ROWS_CONNECTED' || historyIndex.connectedManagers !== 7 || historyIndex.historyDepthTarget !== 12 || historyIndex.historicalRowsArtifact !== 'public-data/masters/history-holdings.json') fail('13F filing history boundary drifted');
if (!isHistoryComposed) {
  // v2 (pre-composition) artifact: legacy pinned shape, still true until the next data refresh.
  if (historyIndex.totalPeriods !== 84 || historyIndex.rowImportedPeriods !== 84 || historyIndex.pendingRowImportPeriods !== 0 || historyIndex.managers.some((manager) => manager.periods.length !== 12 || manager.periods.some((period) => !period.indexUrl || !period.accession || !period.periodOfReport || !period.informationTableXml || !period.rowCount || period.rowImportStatus === 'METADATA_ONLY'))) fail('13F filing history rows boundary drifted');
  if (historyRows.periodsImported !== 70) fail('13F historical row artifact boundary drifted');
  // pre-composition artifacts are grandfathered, but a regression that re-splits the
  // composition policy back into two separate lane implementations is still caught here.
  if (!read('scripts/collect-13f-reference.mjs').includes('lib/13f-compose.mjs') || !read('scripts/collect-13f-history-rows.mjs').includes('lib/13f-compose.mjs')) fail('13F amendment composition must use the single shared policy script');
} else {
  // v3: every period keeps the full same-period submission group and composed periods prove
  // their chain; a partially-amended period must exist in REVIEW_REQUIRED state, never as a
  // silently published quarter total.
  if (historyIndex.managers.length !== 7 || historyIndex.managers.some((manager) => manager.periods.length !== 12)) fail('13F filing history v3 manager/depth coverage drifted');
  for (const manager of historyIndex.managers) {
    for (const period of manager.periods) {
      if (!period.accession || !period.periodOfReport || !Array.isArray(period.submissions) || period.submissions.length < 1 || (period.submissionCount || 0) !== period.submissions.length) fail(`13F history v3 submissions group missing for ${manager.managerId} ${period.periodOfReport}`);
      if (period.compositionStatus === 'REVIEW_REQUIRED') {
        if (period.rowCount != null || period.reportedValueTotal != null || period.countReconciled !== false) fail(`13F REVIEW_REQUIRED period must not publish a calculable quarter total: ${manager.managerId} ${period.periodOfReport}`);
      } else if (period.rowImportStatus !== 'METADATA_ONLY') {
        // Every imported period states its composition base. History-lane periods compose
        // here; current/prior periods carry the reference lane's chain (same shared policy). A
        // reference-lane period may lack a chain only when it says so (a last-known-good manager
        // whose stored verification predates the chain) — never by silent omission.
        const fromReference = period.rowImportStatus === 'IMPORTED_CURRENT' || period.rowImportStatus === 'IMPORTED_PRIOR';
        if (fromReference && !period.amendmentChain) {
          if (period.compositionSource !== 'REFERENCE_LANE_UNSTATED') fail(`13F reference-lane period neither carries its chain nor declares it unstated: ${manager.managerId} ${period.periodOfReport}`);
        } else {
          const composedRoles = (period.amendmentChain || []).map((entry) => entry.role);
          if (!composedRoles.includes('ORIGINAL') && !composedRoles.includes('RESTATEMENT')) fail(`13F composed period without an ORIGINAL/RESTATEMENT base: ${manager.managerId} ${period.periodOfReport}`);
        }
        if (!period.rowCount || !period.reportedValueTotal || !period.informationTableXml) fail(`13F imported period row totals missing: ${manager.managerId} ${period.periodOfReport}`);
      }
    }
  }
}
if (historyRows.status !== 'RAW_SEC_HISTORY_CONNECTED' || historyRows.periodsImported <= 0 || historyRows.rowsImported <= 0 || historyRows.rows?.some((row) => !row.managerId || !row.reportPeriod || !row.cusipNormalized || !row.sourceUrl)) fail('13F historical row artifact boundary drifted');
// Rows written under v2 carry the accession + filingRole of each composed sub-filing.
// Old v1 rows (no roles) are tolerated only until the next data refresh regenerates the artifact.
const historyRowsIsV2 = historyRows.schemaVersion === 'masters-13f-history-holdings.v2';
if (historyRowsIsV2) {
  if (historyRows.rows?.some((row) => !row.filingRole || !['ORIGINAL', 'RESTATEMENT', 'NEW_HOLDINGS_ADD'].includes(row.filingRole) || !row.accession)) fail('13F composed history rows must record accession and filingRole');
  const v2PeriodKeys = new Set(historyRows.rows.map((row) => `${row.managerId}|${row.reportPeriod}`));
  if (v2PeriodKeys.size !== historyRows.periodsImported) fail('13F history rows periodsImported must equal the distinct imported periods actually stored');
  const mixed = [...v2PeriodKeys].some((key) => {
    const rows = historyRows.rows.filter((row) => `${row.managerId}|${row.reportPeriod}` === key);
    return rows.length > 1 && rows.every((row) => row.filingRole) === false;
  });
  if (mixed) fail('13F composed periods must not mix role-tagged and role-less rows');
} else if (historyRows.periodsImported !== 70) {
  fail('13F historical row artifact boundary drifted');
}
const liveManagers = filings.managers.filter((manager) => manager.cik);
// A pinned period/accession failed the first normal refresh that found the next quarter's 13F and
// restored the Masters files. Check the shape and direction instead: a quarter-end period no older than the last one
// reviewed, filed after its period, with an SEC accession number.
const QUARTER_END = /^\d{4}-(03-31|06-30|09-30|12-31)$/;
const REVIEWED_13F_PERIOD = '2026-06-30';
if (!QUARTER_END.test(holdings.latestAvailablePeriod || '') || holdings.latestAvailablePeriod < REVIEWED_13F_PERIOD) fail('latest connected 13F period drifted');
for (const manager of liveManagers) {
  const connected = holdings.managers.find((item) => item.id === manager.id);
  const historyManager = historyIndex.managers.find((item) => item.managerId === manager.id);
  const adjacentPrior = historyManager?.periods
    ?.map((period) => period.periodOfReport)
    .filter((period) => period < manager.latestFiling.periodOfReport)
    .sort()
    .at(-1) || manager.priorFiling?.periodOfReport;
  if (!connected || connected.latestAvailablePeriod !== manager.latestFiling.periodOfReport || !connected.collectedAt || !connected.freshnessStatus) fail(`freshness metadata missing for ${manager.id}`);
  if (manager.latestFiling.accession === manager.priorFiling?.accession || manager.latestFiling.periodOfReport <= (manager.priorFiling?.periodOfReport || '')) fail(`latest/prior filing ordering failed for ${manager.id}`);
  if (!adjacentPrior || manager.priorFiling?.periodOfReport !== adjacentPrior || connected.verification?.priorReportPeriod !== adjacentPrior) fail(`comparison skipped the adjacent filing period for ${manager.id}`);
  if (!manager.latestFiling.indexUrl || !manager.latestFiling.informationTableXml || !manager.latestFiling.primaryDocumentXml) fail(`latest SEC source links missing for ${manager.id}`);
}
const berkshire = filings.managers.find((manager) => manager.id === 'berkshire-hathaway');
if (!/^\d{10}-\d{2}-\d{6}$/.test(berkshire?.latestFiling?.accession || '') || !QUARTER_END.test(berkshire.latestFiling.periodOfReport || '') || berkshire.latestFiling.periodOfReport < REVIEWED_13F_PERIOD || !(berkshire.latestFiling.filedAt > berkshire.latestFiling.periodOfReport)) fail('Berkshire latest SEC filing drifted');
if (scion?.freshnessStatus !== 'STALE_REFERENCE') fail('Scion freshness status must remain explicit');
if (scion?.latestAvailabilityCheck?.result !== 'LATEST_13F_HOLDINGS_REPORTED' || scion.latestAvailabilityCheck.sourceUrl !== 'https://data.sec.gov/submissions/CIK0001649339.json') fail('Scion latest-filing availability check is missing or not tied to SEC submissions');
if (managerCatalog.schema !== 'masters-13f-manager-catalog.v1' || managerCatalog.status !== 'METADATA_AND_DISCOVERY_SEPARATED') fail('manager catalog schema/status drifted');
if (managerCatalog.managers.length !== 38 || new Set(managerCatalog.managers.map((manager) => manager.id)).size !== 38) fail('priority manager catalog must contain 38 unique profiles');
if (managerCatalog.coverage?.priorityManagerCount !== 38 || managerCatalog.coverage?.secFilerProfiles !== 37 || managerCatalog.coverage?.methodOnlyProfiles !== 1 || managerCatalog.coverage?.secMetadataVerified !== 37 || managerCatalog.coverage?.verifiedRowsConnected !== 37 || managerCatalog.coverage?.rowImportPending !== 0 || managerCatalog.coverage?.discoveryLeads !== 8 || managerCatalog.coverage?.telegramDiscoveryLeads !== 7 || managerCatalog.coverage?.xSearchStatus !== 'UNREADABLE_BY_BROWSER_TOOL') fail('manager catalog coverage counts drifted');
if (managerCatalog.coverage?.rowPreviewManagers !== 5 || managerCatalog.coverage?.previewRows !== 55 || managerCatalog.coverage?.previewArtifact !== 'public-data/masters/manager-row-previews.json') fail('manager catalog row-preview coverage drifted');
if (managerCatalog.managers.filter((manager) => manager.status === 'VERIFIED_METADATA').length !== 0 || managerCatalog.managers.filter((manager) => manager.status === 'VERIFIED_ROWS').length !== 37) fail('manager catalog verification tiers drifted');
const methodOnly = managerCatalog.managers.filter((manager) => manager.status === 'METHOD_ONLY');
if (methodOnly.length !== 1 || methodOnly[0].id !== 'mark-minervini' || methodOnly[0].type !== 'METHOD_ONLY' || methodOnly[0].cik || methodOnly[0].latestFiling || methodOnly[0].rowStatus || !methodOnly[0].profileBoundary) fail('method-only Mark Minervini boundary drifted');
if (managerCatalog.managers.some((manager) => manager.audienceTier !== 'BEGINNER_CORE' || !manager.managerCategory || !manager.scaleTier || !manager.scaleBasis || !manager.scaleMetric?.label || !manager.operator?.names?.length || !manager.operator?.roles?.length || !manager.strategyProfile?.approach || !manager.strategyProfile?.horizon || !manager.strategyProfile?.riskStyle || !manager.teachingUse)) fail('beginner-core operator, scale, and strategy metadata is incomplete');
if (managerCatalog.managers.filter((manager) => manager.scaleMetric?.value != null).some((manager) => !manager.scaleMetric.unit || !manager.scaleMetric.asOf || !manager.scaleMetric.sourceUrl || !manager.scaleMetric.basis)) fail('quantified scale metadata lacks unit, date, source, or 13F boundary');
if (managerCatalog.managers.some((manager) => ['lone-pine-capital', 'coatue-management', 'akre-capital-management', 'altimeter-capital-management'].includes(manager.id))) fail('retired non-core profiles remain in the beginner catalog');
if (managerCatalog.managers.filter((manager) => manager.status === 'VERIFIED_METADATA').some((manager) => !manager.cik || !manager.latestFiling?.indexUrl || !manager.latestFiling?.informationTableXml || manager.rowStatus !== 'PENDING_SEC_ROW_IMPORT')) fail('metadata-only manager lacks SEC evidence or row boundary');
if (managerCatalog.managers.some((manager) => manager.cik && manager.cik.length !== 10)) fail('manager CIK must remain zero-padded 10 digits');
// The collectors read only manager.cik, so the filer label names that one entity: a family CIK list or a
// "canonical filer" label would put one subsidiary's rows under a group's name.
if (managerCatalog.managers.some((manager) => 'familyCiks' in manager || /canonical filer/i.test(manager.filer || ''))) fail('v60.38 a manager filer label names the single SEC entity its cik files for (no familyCiks, no canonical-filer label)');
if (managerCatalog.discoveryLeads.length !== 8 || managerCatalog.discoveryLeads.some((lead) => !lead.url || !lead.sourceKind || !lead.status || lead.status === 'VERIFIED_ROWS' || lead.status === 'VERIFIED_METADATA')) fail('discovery lead separation is incomplete');
if (rowPreviews.schema !== 'masters-13f-row-previews.v1' || rowPreviews.sourceKind !== 'SEC_EDGAR' || rowPreviews.status !== 'SEC_ROW_PREVIEW_CONNECTED' || rowPreviews.rowImportStatus !== 'PENDING_FULL_RECONCILIATION') fail('row preview schema/status drifted');
if (rowPreviews.managers.length !== 5 || rowPreviews.coverage?.previewManagerCount !== 5 || rowPreviews.coverage?.previewRowCount !== 55 || rowPreviews.coverage?.fullRowCountKnown !== false) fail('row preview coverage counts drifted');
if (rowPreviews.managers.some((manager) => !manager.managerId || !manager.cik || manager.cik.length !== 10 || manager.reportPeriod !== '2026-03-31' || !manager.accession || !manager.sourceUrl || manager.rows.length !== manager.rowCountPreview || manager.rows.some((row) => !row.issuer || !row.cusip || !Number.isFinite(row.value) || !Number.isFinite(row.shares) || !row.shareType))) fail('row preview evidence fields are incomplete');
if (rowPreviews.managers.some((manager) => ['berkshire-hathaway', 'duquesne-family-office', 'fisher-asset-management', 'pershing-square', 'appaloosa-management', 'baupost-group', 'scion-asset-management'].includes(manager.managerId))) fail('row previews must not duplicate the connected holdings artifact managers');

// A filing whose reported dollar amounts sit ~1,000x off its peers is withheld (never multiplied), and the
// withholding must reach every consumer of filed amounts, not only the top rows: allHoldings, reverse-lookup index
// rows, earlier quarters and issuer aggregates, and a shard that finished before detection.
{
  const scale = await import('../src/domain/masters/value-scale.js');
  const row = (managerId, cusip, price, shares = 1000, reportPeriod = '2026-06-30') => ({ managerId, reportPeriod, cusipNormalized: cusip, shareType: 'SH', shares, value: Math.round(price * shares) });
  const cusips = ['AAA111111', 'BBB222222', 'CCC333333'];
  const fixture = [...cusips.map((c) => row('peer-a', c, 200)), ...cusips.map((c) => row('peer-b', c, 200)), ...cusips.map((c) => row('thousandths', c, 0.2))];
  const suspects = scale.detectValueScaleSuspects(fixture);
  if (!suspects.has('thousandths|2026-06-30') || suspects.has('peer-a|2026-06-30') || suspects.has('peer-b|2026-06-30')) fail('P1522 detection must flag only the filer whose per-share price sits ~1,000x below its peers');
  const managers = scale.managersUnderScaleReview(suspects);
  if (managers.size !== 1 || !managers.has('thousandths')) fail('P1522 managersUnderScaleReview must name exactly the flagged managers');
  // With exactly two filers on a security each is the other's only peer, so the median of one price cannot say which
  // filer is off, and the normal filer used to be flagged as 1,000x too high. Detection needs at least two peers per row.
  const twoFilers = scale.detectValueScaleSuspects([...cusips.map((c) => row('peer-a', c, 200)), ...cusips.map((c) => row('thousandths', c, 0.2))]);
  if (twoFilers.size !== 0) fail(`P1530 two filers on the same securities cannot identify the odd one; flagged ${[...twoFilers.keys()].join(', ')}`);
  const oneSidedPair = scale.detectValueScaleSuspects([...fixture, ...cusips.map((c) => row('pair-x', `${c}9`, 200)), ...cusips.map((c) => row('pair-y', `${c}9`, 0.2))]);
  if ([...oneSidedPair.keys()].some((key) => key.startsWith('pair-')) || !oneSidedPair.has('thousandths|2026-06-30')) fail('P1530 a lone two-filer security must not flag either filer, and must not hide the real three-filer outlier');
  // A filer 1,000x too HIGH among two agreeing filers is the only one flagged (the two normal filers used to be withheld too).
  const highFixture = [...cusips.map((c) => row('peer-a', c, 200)), ...cusips.map((c) => row('peer-b', c, 200)), ...cusips.map((c) => row('thousandfold', c, 200000))];
  const highSuspects = scale.detectValueScaleSuspects(highFixture);
  if (highSuspects.size !== 1 || !highSuspects.has('thousandfold|2026-06-30')) fail(`P1560 a 1,000x high filer must be the only one flagged, got ${[...highSuspects.keys()].join(', ')}`);
  const loose = scale.detectValueScaleSuspects(fixture, { minPeers: 1 });
  if (!loose.has('thousandths|2026-06-30')) fail('P1530 minPeers stays configurable');
  const earlier = [row('thousandths', cusips[0], 0.2, 1000, '2025-12-31'), row('peer-a', cusips[0], 200, 1000, '2025-12-31')];
  const withheldEarlier = scale.withholdManagerValues(earlier, managers);
  if (withheldEarlier[0].value !== null || withheldEarlier[0].valueScaleStatus !== 'SCALE_REVIEW' || withheldEarlier[0].shares !== 1000 || withheldEarlier[1] !== earlier[1]) fail('P1522 an earlier quarter of a flagged manager must lose its amount, keep its shares, and leave other managers untouched');
  if (scale.withholdManagerValues(earlier, new Set()) !== earlier) fail('P1522 withholding with no flagged manager must return the rows unchanged');
  const once = scale.withholdSuspectValues(fixture, suspects);
  const twice = scale.withholdSuspectValues(once, suspects);
  const thousandthsRow = once.find((item) => item.managerId === 'thousandths');
  if (thousandthsRow.value !== null || thousandthsRow.reportedValueAsFiled !== 200 || twice.find((item) => item.managerId === 'thousandths').reportedValueAsFiled !== 200) fail('P1522 withholding must be idempotent and keep the first as-filed memo (a shard is withheld again after detection)');
  if (!/이전 분기도 같은 단위/.test(scale.describeValueScaleCarryover()) || /×\s*1,?000|곱/.test(scale.describeValueScaleCarryover())) fail('P1522 the carry-over notice must say earlier quarters are withheld and must not offer a multiplied figure');
  const page = read('src/ui/pages/masters.js') + read('src/ui/pages/masters-views.js'); // View builders split out of the page
  const wired = [
    ['allHoldings is withheld at ingress', /allHoldings: withholdSuspectValues\(result\.value\.allHoldings, state\.valueScale\)/],
    ['a shard that finished before detection is withheld again', /state\.managerRows\.forEach\(\(artifact, managerId\) => \{[\s\S]{0,400}withholdSuspectValues\(artifact\.holdings/],
    ['reverse-lookup index rows are withheld by manager', /withholdManagerValues\(Array\.isArray\(record\.rows\) \? record\.rows : \[\], managersUnderScaleReview\(valueScale\)\)/],
    ['the ticker lookup receives the scale-review map', /createTickerLookup\(documentRef, state\.tickerIndex, registry, state\.tickerQuery, tickerLoadState, state\.holdings\?\.holdings \|\| \[\], state\.valueScale\)/],
    ['earlier quarters and issuer aggregates are gated for a flagged manager', /createQuarterView\(documentRef, holdingMeta, historyManager, historyRowsArtifact, managerScaleReviewed\)[\s\S]{0,200}createIssuerAggregateView\(documentRef, issuerAggregates, manager\.id, managerScaleReviewed\)/],
    ['prior and historical quarter totals are gated', /value: scaleReviewed \? null : verification\?\.priorParsedValueTotal/],
    ['issuer aggregate amounts are gated', /latest && !scaleReviewed \? formatReportedValue\(latest\.valueUsd\)/],
    ['withheld sector rows are not summed as zero dollars', /scaleWithheld \? '금액 단위 확인 중'/]
  ];
  for (const [label, pattern] of wired) if (!pattern.test(page)) fail(`P1522 masters page wiring missing: ${label}`);
  // The page ran detection on its 365 top rows (t-rowe + baupost) and the 1,278 embedded rows found baupost +
  // duquesne; only every filer's full rows find all three. The producer detects on those and publishes the review.
  const runtimeBuilder = read('scripts/build-masters-runtime-artifacts.mjs');
  if (!/valueScaleReviews = detectValueScaleSuspects\(\[\.\.\.holdingsByManager\.values\(\)\]\.flat\(\)\)/.test(runtimeBuilder) || !/verification: valueScaleVerification\(manager\)/.test(runtimeBuilder)) fail('v60.46 the runtime builder detects the unit review over every manager\'s full rows and publishes it on the manager verification');
  const published = scale.valueScaleReviewsOf({ managers: [{ id: 'thousandths', verification: { reportPeriod: '2026-06-30', valueScaleReview: { ratio: 0.001, comparedRows: 3 } } }, { id: 'peer-a', verification: { reportPeriod: '2026-06-30' } }] });
  if (published.size !== 1 || published.get('thousandths|2026-06-30')?.comparedRows !== 3) fail('v60.46 valueScaleReviewsOf returns the published reviews keyed by manager and period');
  // Every filing the published projections (a subset of the full rows) already show as ~1,000x off must be published.
  const summaryReviews = scale.valueScaleReviewsOf(runtimeHoldings);
  const projectionRows = Object.values(runtimeHoldings.managerShards || {}).flatMap((shard) => (artifactExists(`public-data/objects/masters/${shard.sha256}.json`) ? JSON.parse(read(`public-data/objects/masters/${shard.sha256}.json`)).holdings || [] : []));
  const unpublished = [...scale.detectValueScaleSuspects(projectionRows).keys()].filter((key) => !summaryReviews.has(key));
  if (unpublished.length) fail(`v60.46 holdings-summary.json lacks the unit review of ${unpublished.join(', ')} (run node scripts/build-masters-runtime-artifacts.mjs)`);

// A shared link to one of the 31 catalog-only managers opened Warren Buffett until the catalog loaded, and an
// unknown id stayed on him. The address keeps its manager: loading first, then the manager or an explicit not-found.
{
  const { MASTER_REGISTRY: staticRegistry, buildManagerRegistry: buildRegistry, resolveManagerSelection } = await import('../src/domain/masters/holdings-format.js');
  const catalogOnly = managerCatalog.managers.find((manager) => !staticRegistry.some((item) => item.id === manager.id));
  const before = resolveManagerSelection(buildRegistry(null), catalogOnly.id, { catalogSettled: false });
  const after = resolveManagerSelection(buildRegistry(managerCatalog), catalogOnly.id, { catalogSettled: true });
  const unknown = resolveManagerSelection(buildRegistry(managerCatalog), 'no-such-manager', { catalogSettled: true });
  if (before.status !== 'loading' || before.manager || after.status !== 'selected' || after.manager?.id !== catalogOnly.id || unknown.status !== 'not-found' || unknown.manager) fail(`v60.46 a requested manager waits for the catalog and is never replaced by another: ${JSON.stringify([before.status, after.manager?.id, unknown.status])}`);
  // A search word that hides the open manager narrows the cards only: the page writes selection.manager back into
  // state.selectedId (and the address), so a fallback here switched the manager and clearing the search did not return.
  const { managerListView } = await import('../src/domain/masters/holdings-format.js');
  const fullRegistry = buildRegistry(managerCatalog);
  const [openManager, other] = fullRegistry;
  const searched = managerListView?.(fullRegistry, { query: String(other.name).toLowerCase(), requestedId: openManager.id, catalogSettled: true });
  if (!searched || searched.selection.manager?.id !== openManager.id || searched.listed.some((manager) => manager.id === openManager.id) || !searched.listed.some((manager) => manager.id === other.id)) fail(`v60.70 a search word filters the manager list only and keeps the open manager selected: ${JSON.stringify([searched?.selection?.manager?.id, openManager.id])}`);
  const methodOnly = fullRegistry.find((manager) => manager.type === 'METHOD_ONLY');
  const kindSwitch = managerListView?.(fullRegistry, { filter: 'METHOD_ONLY', requestedId: openManager.type === 'METHOD_ONLY' ? other.id : openManager.id, catalogSettled: true });
  if (methodOnly && kindSwitch?.selection.manager?.type !== 'METHOD_ONLY') fail('v60.70 the kind tab still picks a manager of that kind');
}

// Pershing and Oaktree filed a 13F-NT for 2026-09-30 after their older holdings; the stale chip named it only after
// the 원본 공시 tab loaded the discovery artifact. The verdict reads the catalog submission, which loads with the page.
{
  const { thirteenFCurrentness } = await import('../src/domain/masters/filing-deadline.js');
  const pershing = managerCatalog.managers.find((manager) => manager.id === 'pershing-square');
  const verdict = thirteenFCurrentness({ quarterEnd: '2026-03-31', holdingsAccession: pershing?.latestFiling?.accession, latestSubmission: { form: '13F-NT', baseForm: '13F-NT', accession: 'nt-1', filedAt: '2026-11-16', periodOfReport: '2026-09-30' }, now: Date.parse('2026-11-22T00:00:00Z') });
  if (!verdict?.stale || verdict.reason !== 'NOTICE_FILED' || verdict.laterSubmission?.filedAt !== '2026-11-16') fail(`v60.46 a stale filer with a later 13F-NT reads 'notice filed' with that submission's date: ${JSON.stringify(verdict)}`);
  const same = thirteenFCurrentness({ quarterEnd: '2025-09-30', holdingsAccession: 'hr-1', latestSubmission: { form: '13F-HR', baseForm: '13F-HR', accession: 'hr-1', filedAt: '2025-11-03', periodOfReport: '2025-09-30' }, now: Date.parse('2026-11-22T00:00:00Z') });
  if (!same?.stale || same.reason !== 'NEXT_FILING_DUE' || same.laterSubmission) fail('v60.46 a stale filer with no later submission reads next filing due and names no later submission');
  const catalogPershing = thirteenFCurrentness({ quarterEnd: pershing?.latestFiling?.periodOfReport, holdingsAccession: pershing?.latestFiling?.accession, latestSubmission: pershing?.latestSubmission, now: Date.parse('2026-11-22T00:00:00Z') });
  if (pershing?.latestSubmission && pershing.latestSubmission.periodOfReport > pershing.latestFiling?.periodOfReport && !catalogPershing?.laterSubmission) fail('v60.46 the catalog latest submission is the later submission the masters detail dates');
}

// A 13F deadline rolls over weekends and market holidays. Feb 14, 2026 (Q4 2025 + 45 days) is a Saturday and
// Monday Feb 16 is Presidents' Day, so the 2025-09-30 holdings stay current through Tuesday Feb 17.
{
  const { thirteenFStale } = await import('../src/domain/masters/filing-deadline.js');
  if (thirteenFStale('2025-09-30', Date.parse('2026-02-17T12:00:00Z')) || !thirteenFStale('2025-09-30', Date.parse('2026-02-18T00:00:00Z'))) fail('v60.46 the Q4 2025 13F deadline rolls past Presidents\' Day 2026 to Feb 17');
  if (thirteenFStale('2026-09-30', Date.parse('2027-02-16T12:00:00Z')) || !thirteenFStale('2026-09-30', Date.parse('2027-02-17T00:00:00Z'))) fail('v60.46 the Q4 2026 13F deadline (Sunday Feb 14, 2027) rolls past Presidents\' Day to Feb 16');
  if (thirteenFStale('2032-03-31', Date.parse('2032-08-16T12:00:00Z')) || !thirteenFStale('2032-03-31', Date.parse('2032-08-17T00:00:00Z'))) fail('v60.46 an unregistered calendar year rolls over weekends only');
}

  if (/\*\s*1000\b|\/\s*1000\b/.test((page + read('src/domain/masters/holdings-format.js')).replace(/Intl|toLocaleString|1e3|1000\) \/ 1000/g, ''))) fail('P1522 the masters page must never rescale a filed amount by 1,000');
}

// A split or a CUSIP change is not trading: the split is decided across filers, the CUSIP change inside one manager,
// the runtime builder stamps the projection rows, and the page shows the held label instead of 증가 / 신규 + 전량 제외.
{
  const actions = await import('../src/domain/masters/corporate-actions.js');
  const { displayActionOf } = await import('../src/domain/masters/holdings-format.js');
  const comparison = (managerId, cusip, shares, priorShares, value, priorValue, extra = {}) => ({ managerId, reportPeriod: '2026-06-30', key: `${cusip}|${extra.putCall || ''}|SH`, cusipNormalized: cusip, shareType: 'SH', putCall: null, shares, priorShares, value, priorValue,
    action: !priorShares ? 'NEW' : !shares ? 'EXITED' : shares > priorShares ? 'INCREASED' : shares < priorShares ? 'REDUCED' : 'UNCHANGED', ...extra });
  // KLA 10:1 in a quarter where the price also doubled: value x2.1 is outside the single-row 0.6-1.6 window.
  const split = ['a', 'b', 'c', 'd'].map((id, index) => comparison(id, 'KLA000001', 1000 * (index === 3 ? 5 : 10), 1000, 2100 * (index === 3 ? 0.5 : 1), 1000));
  // An index add (shares x1.5, price flat) and a crash that filers bought (shares x1.6, price x0.5 for one filer only) stay as filed.
  const indexAdd = ['a', 'b', 'c'].map((id) => comparison(id, 'RUS000001', 1500, 1000, 1600, 1000));
  const loneBuyer = [comparison('a', 'DIP000001', 1600, 1000, 800, 1000), comparison('b', 'DIP000001', 1000, 1000, 500, 1000), comparison('c', 'DIP000001', 1000, 1000, 500, 1000)];
  const suspects = actions.detectSplitSuspects([...split, ...indexAdd, ...loneBuyer]);
  if (suspects.size !== 1 || !suspects.has('KLA000001|2026-06-30')) fail('v60.16 a split is the security whose filers share one share-count move against the price per share, and nothing else');
  if (actions.detectSplitSuspects(split.slice(0, 2)).size !== 0) fail('v60.16 two filers are not enough to call a split');
  const stamped = actions.annotateCorporateActions(split.filter((row) => row.managerId === 'd'), suspects)[0];
  if (displayActionOf(split[0]) !== 'INCREASED' || displayActionOf(stamped) !== 'SPLIT_SUSPECT') fail('v60.16 a row of a split security reads 분할 의심 once stamped, whatever its own ratio (5x here is a real halving)');
  const change = [
    comparison('a', '438516205', 22778297, 0, 5e9, 0, { issuer: 'HONEYWELL INTL INC', titleOfClass: 'COM' }),
    comparison('a', '438516106', 0, 48831876, 0, 9e9, { issuer: 'HONEYWELL INTL INC', titleOfClass: 'COM' }),
    comparison('a', 'G2004J103', 96304948, 0, 2e9, 0, { issuer: 'CARNIVAL CORP LTD', titleOfClass: 'COMMON SHARES' }),
    comparison('a', '143658300', 0, 89979406, 0, 2e9, { issuer: 'CARNIVAL CORP', titleOfClass: 'COMMON STOCK' }),
    // Two funds of one trust, another share class and an option are different holdings.
    comparison('a', '46429B515', 100, 0, 1000, 0, { issuer: 'ISHARES TR', titleOfClass: 'MSCI FINLAND ETF' }),
    comparison('a', '464289123', 0, 100, 0, 1000, { issuer: 'ISHARES TR', titleOfClass: 'NEW ZEALAND ETF' }),
    comparison('a', 'ALP000001', 100, 0, 1000, 0, { issuer: 'ALPHA INC', titleOfClass: 'CL A' }),
    comparison('a', 'ALP000002', 0, 100, 0, 1000, { issuer: 'ALPHA INC', titleOfClass: 'CL B' }),
    comparison('a', 'OPT000002', 100, 0, 1000, 0, { issuer: 'OPTION CO', titleOfClass: 'COM', putCall: 'Put' }),
    comparison('a', 'OPT000001', 0, 100, 0, 1000, { issuer: 'OPTION CO', titleOfClass: 'COM' })
  ];
  const shown = actions.annotateCorporateActions(change, new Map()).map(displayActionOf);
  if (shown.join(',') !== 'CUSIP_CHANGE,CUSIP_CHANGE,CUSIP_CHANGE,CUSIP_CHANGE,NEW,EXITED,NEW,EXITED,NEW,EXITED') fail(`v60.16 a CUSIP change pairs one exit with one entry of the same issuer and class only: ${shown.join(',')}`);
  const paired = actions.annotateCorporateActions(change, new Map())[0];
  if (paired.counterpartCusip !== '438516106' || paired.counterpartShares !== 48831876) fail('v60.16 the new-CUSIP row names the old CUSIP and its prior share count');
  const builder = read('scripts/build-masters-runtime-artifacts.mjs');
  if (!/detectSplitSuspects\(\[\.\.\.comparisonsByManager\.values\(\)\]\.flat\(\)\)/.test(builder) || !/compactProjectionRow\(withCorporateAction\(row\)\)/.test(builder) || !/compactHolding\(withCorporateAction\(row\)\)/.test(builder)) fail('v60.16 the runtime builder stamps splits (across every manager) and CUSIP changes on projection and top-holding rows');
  // v60.18 (run 43652766608, 11/14; lane red since 11/06): index.json and security-master.json carried their pending
  // boundary counts from the previous files, so the first full chain after a new 13F quarter changed the rows failed
  // 'security-master normalization boundary drifted' and the lane went into backoff ahead of the 11/16 deadline. The
  // counts come from the holdings the builder read: a quarter that adds a CUSIP and an issuer moves both artifacts.
  {
    const { securityMasterBoundary } = await import('./lib/masters-raw-rows.mjs');
    const quarter = { allHoldings: [{ cusip: '037833100', issuer: 'APPLE INC' }, { cusipNormalized: '037833100', issuer: 'APPLE INC' }, { cusip: '67066G104', issuer: 'NVIDIA CORP' }, { cusip: null, issuer: '' }] };
    const derived = securityMasterBoundary(quarter);
    if (derived.index.rawUniqueCusips !== 2 || derived.index.rawUniqueIssuerNames !== 2 || derived.coverage.rawUniqueCusips !== 2 || derived.coverage.recordsPublished !== 0 || derived.index.mappedRows !== 0) fail(`v60.18 the security-master boundary counts the holdings it is given: ${JSON.stringify(derived)}`);
    const live = securityMasterBoundary(holdings);
    if (live.index.rawUniqueCusips !== rawUniqueCusips || live.index.rawUniqueIssuerNames !== rawUniqueIssuerNames) fail('v60.18 the shared security-master boundary and this gate count the same rows');
    if (!/const boundary = securityMasterBoundary\(holdings\)/.test(builder) || !/'security-master\.json'\), \{ \.\.\.securityMaster, coverage: \{ \.\.\.securityMaster\.coverage, \.\.\.boundary\.coverage \} \}/.test(builder) || !/\.\.\.mastersIndex,\n\s+\.\.\.boundary\.index,/.test(builder)) fail('v60.18 the runtime builder writes the derived boundary into security-master.json and index.json');
    const { publishSetPaths } = await import('./lib/data-publish-sets.mjs');
    if (!publishSetPaths('refresh-data').includes('public-data/masters/security-master.json')) fail('v60.18 the refresh-data publish set stages security-master.json with index.json');
  }
  const views = await import('../src/ui/pages/masters-views.js');
  if (views.actionLabelOf({ putCall: 'Put' }, 'NEW') !== '풋 신규' || views.actionLabelOf({ putCall: 'Call' }, 'INCREASED') !== '콜 증가' || views.actionLabelOf({ putCall: null }, 'NEW') !== '신규 편입' || views.actionLabelOf({ putCall: 'Put' }, 'SPLIT_SUSPECT') !== '분할 의심, 수량 변화 보류') fail('v60.16 an option row names its instrument in the action label');
}

const result = {
  ok: true,
  readMode: staged ? 'GIT_INDEX' : 'WORKTREE',
  route: 'masters', profiles: managerCatalog.managers.length, verifiedMetadata: managerCatalog.coverage.secMetadataVerified, cikVerified: managerCatalog.coverage.secMetadataVerified, reconciledManagers: holdings.reconciledManagers, holdingRowsPublished: holdings.holdingRowsPublished, fullRowsAvailable: holdings.fullRowsAvailable, rowPreviewManagers: rowPreviews.coverage.previewManagerCount, previewRows: rowPreviews.coverage.previewRowCount, reconciledComparisons: holdings.reconciledComparisons, comparisonRowsPublished: holdings.comparisonRowsPublished, fullComparisonRowsAvailable: holdings.fullComparisonRowsAvailable, latestAvailablePeriod: holdings.latestAvailablePeriod, currentClassification, staleReferenceManagers: holdings.managers.filter((manager) => manager.freshnessStatus === 'STALE_REFERENCE').map((manager) => manager.id), historyPeriods: historyIndex.totalPeriods, historicalRows: historyRows.rowsImported, normalizationStatus: mastersIndex.normalizationStatus, securityMasterStatus: securityMaster.status, rawUniqueCusips: mastersIndex.rawUniqueCusips, rawUniqueIssuerNames: mastersIndex.rawUniqueIssuerNames, mappedRows: mastersIndex.mappedRows, latestFilingPending: managerCatalog.coverage.rowImportPending, discoveryLeads: managerCatalog.coverage.discoveryLeads, methodOnly: methodOnly.length, reviewedAt: mastersIndex.reviewedAt
};
console.log(JSON.stringify(result));
}, 'data'],
// ── section manager-store (was ci-masters-manager-store-check.mjs) ──
['manager-store', async () => {
// Fixture check for the size-bounded 13F manager row store (scripts/lib/masters-manager-store.mjs).
// Proves, on a temp directory and a small byte limit, that a large manager is split into index + parts that each fit,
// reassembles byte-for-byte to the v1 object, survives a rewrite unchanged, shrinks back to one file (stale parts
// removed), and that a tampered part is refused. Then checks the committed store: no manager file over the limit.
const { default: fs } = await import('node:fs/promises');
const { default: os } = await import('node:os');
const { default: path } = await import('node:path');
const { fileURLToPath } = await import('node:url');
const { MANAGER_ROWS_FILE_MAX_BYTES, MANAGER_ROWS_INDEX_SCHEMA, readManagerRows, writeManagerRows } = await import('./lib/masters-manager-store.mjs');

const fail = (message) => { console.error(`[masters-manager-store] ${message}`); process.exit(1); };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const text = (value) => `${JSON.stringify(value, null, 2)}\n`;
const row = (index, kind) => ({ managerId: 'fixture-manager', reportPeriod: '2026-06-30', issuer: `ISSUER ${kind} ${index}`, cusip: String(100000000 + index), value: index * 1000, shares: index, key: `${kind}-${index}` });
const shard = (holdings, comparisons) => ({
  schema: 'masters-13f-manager-rows.v1', sourceKind: 'SEC_EDGAR', reviewedAt: '2026-10-16', generatedAt: '2026-10-16T00:00:00.000Z',
  managerId: 'fixture-manager', cik: '0000000001', latestFiling: { accession: '0000000001-26-000001', periodOfReport: '2026-06-30' },
  priorFiling: null, verification: { fullRowCount: holdings },
  holdings: Array.from({ length: holdings }, (_, index) => row(index, 'h')),
  comparisons: Array.from({ length: comparisons }, (_, index) => row(index, 'c'))
});

const directory = await fs.mkdtemp(path.join(os.tmpdir(), 'aio-manager-store-'));
try {
  const maxBytes = 16 * 1024;
  const large = shard(120, 60);
  await writeManagerRows(directory, large, { maxBytes });
  const files = (await fs.readdir(directory)).sort();
  const index = JSON.parse(await fs.readFile(path.join(directory, 'fixture-manager.json'), 'utf8'));
  if (index.schema !== MANAGER_ROWS_INDEX_SCHEMA || index.parts.length < 3 || index.holdings || index.comparisons) fail(`large manager was not split: ${files.join(', ')}`);
  for (const name of files) if ((await fs.stat(path.join(directory, name))).size > maxBytes) fail(`${name} exceeds the ${maxBytes}-byte limit`);
  if (text(await readManagerRows(directory, 'fixture-manager')) !== text(large)) fail('split store does not reassemble to the original rows');
  const before = await Promise.all(files.map((name) => fs.readFile(path.join(directory, name), 'utf8')));
  await writeManagerRows(directory, { ...large, generatedAt: '2026-10-17T00:00:00.000Z' }, { maxBytes });
  const after = await Promise.all(files.map((name) => fs.readFile(path.join(directory, name), 'utf8')));
  if (before.some((value, position) => value !== after[position])) fail('a clock-only rewrite changed the split store');
  const partPath = path.join(directory, index.parts[1].path);
  const original = await fs.readFile(partPath, 'utf8');
  await fs.writeFile(partPath, original.replace('ISSUER', 'ISSUEX'));
  if (await readManagerRows(directory, 'fixture-manager').then(() => true, () => false)) fail('a tampered part was accepted');
  await fs.writeFile(partPath, original);
  const small = shard(3, 2);
  await writeManagerRows(directory, small, { maxBytes });
  const remaining = await fs.readdir(directory);
  if (remaining.length !== 1 || text(JSON.parse(await fs.readFile(path.join(directory, 'fixture-manager.json'), 'utf8'))) !== text(small)) fail(`small manager did not return to one v1 file: ${remaining.join(', ')}`);
} finally {
  await fs.rm(directory, { recursive: true, force: true });
}

const committed = path.join(root, 'public-data', 'masters', 'managers');
const names = await fs.readdir(committed).catch(() => []);
const oversized = [];
for (const name of names) {
  const { size } = await fs.stat(path.join(committed, name));
  if (size > MANAGER_ROWS_FILE_MAX_BYTES) oversized.push(`${name} ${size}`);
}
if (oversized.length) fail(`manager row files over ${MANAGER_ROWS_FILE_MAX_BYTES} bytes (run node scripts/split-masters-manager-rows.mjs --write): ${oversized.join(', ')}`);
// The masters-store manifest names exactly its files; a changed, missing or extra file is a mismatch.
const { buildManagerStoreManifest, compareManagerStoreFiles } = await import('./lib/masters-manager-store.mjs');
const fixtureFiles = [{ name: 'b-manager.json', buffer: Buffer.from('{"b":1}') }, { name: 'a-manager.json', buffer: Buffer.from('{"a":1}') }];
const fixtureManifest = buildManagerStoreManifest({ files: fixtureFiles, shards: { 'a-manager': { latestFiling: { accession: 'x' }, holdings: [1], comparisons: [] } }, treeId: 'fixture' });
const verdict = (files) => compareManagerStoreFiles(fixtureManifest, files).status;
if (fixtureManifest.files[0].name !== 'a-manager.json' || fixtureManifest.managers['a-manager'].fullRows !== 1 || 'generatedAt' in fixtureManifest) fail('store manifest is not sorted, counted and clock-free');
if (verdict(fixtureFiles) !== 'match' || verdict([]) !== 'absent' || verdict(fixtureFiles.slice(1)) !== 'mismatch'
  || verdict([...fixtureFiles, { name: 'c-manager.json', buffer: Buffer.from('{}') }]) !== 'mismatch'
  || verdict([fixtureFiles[0], { name: 'a-manager.json', buffer: Buffer.from('{"a":2}') }]) !== 'mismatch') fail('store manifest comparison accepted a missing, extra or changed file');
console.log(`Masters manager row store OK: fixture split/reassemble/rewrite/shrink/tamper and store-manifest drift verified; ${names.length} local store file(s) within ${MANAGER_ROWS_FILE_MAX_BYTES} bytes.`);
}, 'data'],
]);
