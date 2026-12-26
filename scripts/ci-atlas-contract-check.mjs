import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateKnowledgeAuthoringCorpus, SOURCE_PRESERVED_STATUS, SEMANTIC_REFERENCE_STATUS } from './lib/knowledge-authoring-contract.mjs';
import { telegramDigestBoundary } from './lib/telegram-channels.mjs';
import { runSections } from './lib/gate-sections.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const { FOUNDATION_STORIES, FOUNDATION_HIDDEN_MODULES } = await import('../src/domain/knowledge/foundation-stories.js');
const { readAtlasCopySource, readIndustryStories } = await import('./lib/research-content.mjs');
const { INDUSTRY_NODE_STORIES, INDUSTRY_DOMAIN_STORIES } = readIndustryStories();
const atlasCopy = readAtlasCopySource();
const suppliedMaterials = read('src/domain/research/supplied-materials.js');
const routes = read('src/app/routes.js');
const data = JSON.parse(read('public-data/atlas/index.json'));
const research = JSON.parse(read('public-data/atlas/source-packets.json'));
const foundations = JSON.parse(read('public-data/atlas/foundations.json'));
const foundationLessons = JSON.parse(read('public-data/atlas/foundation-lessons.json'));
const knowledgeArticles = JSON.parse(read('public-data/knowledge/articles.json'));
const domainGuides = JSON.parse(read('public-data/atlas/domain-guides.json'));
const domainPackets = JSON.parse(read('public-data/atlas/domain-source-packets.json'));
const domainClaims = JSON.parse(read('public-data/atlas/domain-claim-ledger.json'));
const taxonomyCoverage = JSON.parse(read('public-data/atlas/taxonomy-node-coverage.json'));
const deepTaxonomy = JSON.parse(read('public-data/atlas/deep-taxonomy.json'));
const telegramReference = JSON.parse(read('public-data/telegram-digest.json'));
const playerProduct = JSON.parse(read('public-data/atlas/player-product-registry.json'));
const currentness = JSON.parse(read('public-data/atlas/player-product-currentness.json'));
const currentEvidenceLedger = JSON.parse(read('public-data/atlas/current-evidence-ledger.json'));
const relationshipGuides = JSON.parse(read('public-data/knowledge/relationship-guides.json'));
const knowledgeSources = JSON.parse(read('public-data/knowledge/sources.json'));
const foundationAuthoringContract = validateKnowledgeAuthoringCorpus({
  surface: 'atlas-foundations',
  artifact: foundationLessons,
  articles: (knowledgeArticles.articles || []).filter((article) => article.surface === 'atlas-foundations')
});
const errors = [];
const report = (summary) => {
  const failed = errors.splice(0);
  if (failed.length) {
    console.error(JSON.stringify({ ok: false, errors: failed }));
    process.exit(1);
  }
  console.log(JSON.stringify({ ok: true, ...summary }));
};

// The atlas contract is code; the published Telegram digest against the atlas index is a data section that also
// runs in a data run.
await runSections('atlas-contract', [
['atlas', async () => {
const required = [
  ['route', routes.includes("'atlas'")],
  ['Korean industry-map label in catalog', read('content/research/principles/catalog.json').includes('"routeLabel": "산업 지도 열기"')],
  ['reference-connected state', data.status === 'REFERENCE_CONNECTED' && data.researchArtifact === 'public-data/atlas/source-packets.json'],
  ['telegram discovery boundary', data.telegram.role === 'DISCOVERY'],
  ['player/product reference registry', data.playerProductArtifact === 'public-data/atlas/player-product-registry.json' && playerProduct.status === 'ROLE_REFERENCE_ONLY'],
  ['no current promotion', data.publishedCurrentClaims === 0],
  ['domain source packets', data.domainSourcePacketArtifact === 'public-data/atlas/domain-source-packets.json'],
  ['domain claim ledger', data.domainClaimLedgerArtifact === 'public-data/atlas/domain-claim-ledger.json'],
  ['taxonomy node coverage', data.taxonomyNodeCoverageArtifact === 'public-data/atlas/taxonomy-node-coverage.json'],
  ['deep taxonomy', data.deepTaxonomyArtifact === 'public-data/atlas/deep-taxonomy.json'],
  ['telegram discovery artifact', data.telegramReferenceArtifact === 'public-data/telegram-digest.json'],
  ['player/product currentness overlay', data.playerProductCurrentnessArtifact === 'public-data/atlas/player-product-currentness.json'],
  ['dated primary evidence ledger', data.currentEvidenceLedgerArtifact === 'public-data/atlas/current-evidence-ledger.json'],
  ['supplied material bridge', suppliedMaterials.includes('market-principles') && suppliedMaterials.includes('institutional-flow') && suppliedMaterials.includes('ai-era-economics')],
  ['relationship guide artifact', data.relationshipGuideArtifact === 'public-data/knowledge/relationship-guides.json']
];
required.forEach(([label, ok]) => { if (!ok) errors.push(label); });
if (data.packets !== 11 || data.reviewedNodes !== 0 || data.candidateNodes !== 12 || data.taxonomyDomains !== 19 || data.taxonomyNodes !== 95 || data.evidenceClaims !== 14 || data.primarySources !== 23 || data.foundationLayers !== 7 || data.foundationModules !== 48) errors.push('reference data counts');
if (atlasCopy.FOUNDATION_LAYER_DISPLAY?.F0?.title !== '문제·학습·시스템의 공통 언어') errors.push('foundation layer display copy drifted');
if (foundations.status !== 'REFERENCE_CONNECTED' || foundations.layers.length !== 7 || foundations.moduleIndex.length !== 48 || foundations.publication !== 'EDUCATIONAL_REFERENCE_ONLY' || foundations.lessonContract?.visualizationStatus !== 'CONCEPT_FRAME_CONNECTED' || foundations.lessonContract?.shortFormStatus !== 'AUTHORED_REFERENCE_CONNECTED' || foundations.lessonContract?.shortFormArtifact !== 'public-data/atlas/foundation-lessons.json' || foundations.lessonContract?.longFormStatus !== 'AUTHORED_REFERENCE_CONNECTED') errors.push('curriculum artifact counts or publication boundary');
if (data.foundationLessonArtifact !== 'public-data/atlas/foundation-lessons.json' || data.authoredFoundationLessons !== 48 || foundationLessons.status !== 'REFERENCE_CONNECTED' || foundationLessons.publication !== 'EDUCATIONAL_REFERENCE_ONLY' || foundationLessons.shortFormStatus !== 'AUTHORED_REFERENCE_CONNECTED' || ![SOURCE_PRESERVED_STATUS, SEMANTIC_REFERENCE_STATUS].includes(foundationLessons.longFormStatus) || foundationAuthoringContract.mode !== foundationLessons.longFormStatus || foundationLessons.lessons.length !== 48 || foundationLessons.authoringContract?.coverage !== '48/48 modules have an authored definition, mechanism, example, failure boundary, question, visualization and direct sourceIds linkage; sourceCoverage remains a compatibility audit map' || Object.keys(foundationLessons.sourceCoverage || {}).length !== 18 || foundationLessons.sourceCatalog?.length !== 22) errors.push('authored foundation lesson artifact counts or publication boundary');
if (foundationAuthoringContract.failures.length) errors.push(`foundation authoring contract: ${foundationAuthoringContract.failures.join('; ')}`);
if (data.domainGuideArtifact !== 'public-data/atlas/domain-guides.json' || data.domainGuides !== 19 || domainGuides.status !== 'REFERENCE_CONNECTED' || domainGuides.publication !== 'EDUCATIONAL_REFERENCE_ONLY' || domainGuides.guides.length !== 19) errors.push('domain guide artifact counts or publication boundary');
if (data.domainSourcePacketArtifact !== 'public-data/atlas/domain-source-packets.json' || data.domainSourcePackets !== 19 || domainPackets.status !== 'REFERENCE_CONNECTED' || domainPackets.packets.length !== 19 || domainPackets.packets.some((packet) => packet.sources?.length !== 3 || !packet.reviewedAt)) errors.push('domain source packet coverage');
if (data.domainClaimLedgerArtifact !== 'public-data/atlas/domain-claim-ledger.json' || data.domainStructuralClaims !== 57 || data.domainCurrentClaims !== 0 || domainClaims.status !== 'REFERENCE_CONNECTED' || domainClaims.claims.length !== 57 || domainClaims.counts?.currentClaims !== 0 || domainClaims.claims.some((claim) => claim.status !== 'PARTIAL' || claim.asOf !== null || claim.sourceIds?.length !== 3)) errors.push('domain claim ledger coverage');
if (data.taxonomyNodeCoverageArtifact !== 'public-data/atlas/taxonomy-node-coverage.json' || data.taxonomyNodeCoverage !== 95 || taxonomyCoverage.status !== 'STRUCTURAL_COVERAGE_CONNECTED' || taxonomyCoverage.coverage?.nodes !== 95 || taxonomyCoverage.nodes.length !== 95 || taxonomyCoverage.coverage?.currentClaims !== 0 || taxonomyCoverage.nodes.some((node) => !node.roleReference || !node.productFamilyReference || !node.verificationQuestion || node.currentClaims !== 0) || taxonomyCoverage.relationshipModel?.status !== 'STRUCTURAL_RELATIONSHIPS_CONNECTED' || taxonomyCoverage.relationshipModel?.domainChains?.length !== 19 || taxonomyCoverage.relationshipModel?.domainChains?.reduce((sum, chain) => sum + (chain.nodeIds?.length || 0), 0) !== 95 || taxonomyCoverage.relationshipModel?.crossDomainEdges?.length !== 22 || taxonomyCoverage.relationshipModel.crossDomainEdges.some((edge) => !edge.id || !edge.type || !edge.direction || !edge.kind || !edge.strength || !edge.polarity || !edge.reviewedAt || !edge.conditions?.length || !edge.sourceIds?.length) || data.taxonomyRelationshipEdges !== 98) errors.push('taxonomy node coverage or relationship model');
const atlasSourceIds = new Set([...(knowledgeSources.sources || []), ...(research.sources || []), ...(playerProduct.sources || [])].map((source) => source.id));
const atlasPlayerIds = new Set((playerProduct.players || []).map((player) => player.playerId));
const atlasProductIds = new Set((playerProduct.products || []).map((product) => product.productId));
const invalidConnectedTaxonomyNodes = taxonomyCoverage.nodes.filter((node) => !(node.upstream?.length || node.downstream?.length));
const invalidFlowBoundaryNodes = taxonomyCoverage.nodes.filter((node) => !['ROOT', 'LEAF', 'BRIDGE'].includes(node.flowPosition) || !node.flowBoundary);
const unresolvedTaxonomySources = taxonomyCoverage.nodes.flatMap((node) => (node.sourceIds || []).filter((sourceId) => !atlasSourceIds.has(sourceId)).map((sourceId) => `${node.nodeId}:${sourceId}`));
const invalidRepresentativeMappings = taxonomyCoverage.nodes.filter((node) => {
  const hasRepresentative = Boolean(node.representativePlayerIds?.length || node.representativeProductIds?.length);
  if (!hasRepresentative) return node.representativeMappingStatus !== 'NOT_YET_VERIFIED' || !node.representativeMappingBoundary;
  return node.representativeMappingStatus !== 'REFERENCE_MAPPED'
    || !node.representativeMappingBoundary
    || node.representativePlayerIds.some((playerId) => !atlasPlayerIds.has(playerId))
    || node.representativeProductIds.some((productId) => !atlasProductIds.has(productId));
});
if (invalidConnectedTaxonomyNodes.length || invalidFlowBoundaryNodes.length || unresolvedTaxonomySources.length || invalidRepresentativeMappings.length) errors.push(`taxonomy reconciliation integrity: disconnected=${invalidConnectedTaxonomyNodes.length}, invalidFlowBoundary=${invalidFlowBoundaryNodes.length}, unresolvedSources=${unresolvedTaxonomySources.length}, invalidRepresentatives=${invalidRepresentativeMappings.length}`);
const unresolvedDomainClaimSources = domainClaims.claims.flatMap((claim) => (claim.sourceIds || []).filter((sourceId) => !atlasSourceIds.has(sourceId)).map((sourceId) => `${claim.id}:${sourceId}`));
if (domainClaims.claims.some((claim) => claim.currentnessPolicy !== 'NOT_APPLICABLE_STRUCTURAL_REFERENCE') || unresolvedDomainClaimSources.length) errors.push(`domain structural-claim integrity: currentness=${domainClaims.claims.filter((claim) => claim.currentnessPolicy !== 'NOT_APPLICABLE_STRUCTURAL_REFERENCE').length}, unresolvedSources=${unresolvedDomainClaimSources.length}`);
const deepBranchCount = deepTaxonomy.topics.reduce((sum, topic) => sum + (topic.branches?.length || 0), 0);
const deepAnchorIds = new Set(deepTaxonomy.topics.flatMap((topic) => topic.anchorNodeIds || []));
const deepCorpus = JSON.stringify(deepTaxonomy);
const requiredDeepConcepts = ['3nm', '2nm', '18A', 'DUV', 'EUV', 'High-NA', '유리기판', 'Photonics', 'Open Weights', 'HBM', 'CXL', 'AIDC', 'World Model', 'Artemis'];
if (data.deepTaxonomyTopics !== 10 || data.deepTaxonomyBranches !== 50 || data.deepTaxonomyAnchors !== 56 || deepTaxonomy.publication !== 'EDUCATIONAL_REFERENCE_ONLY' || deepTaxonomy.topics.length !== 10 || deepBranchCount !== 50 || deepAnchorIds.size !== 56 || deepTaxonomy.topics.some((topic) => !topic.title || !topic.relation || !topic.why || !topic.anchorNodeIds?.length || !topic.branches?.length || topic.branches.some((branch) => !branch.title || !branch.summary || !branch.mechanism || !branch.observe || !branch.caution || !branch.children?.length)) || requiredDeepConcepts.some((concept) => !deepCorpus.includes(concept))) errors.push('deep taxonomy coverage');
{
  // Fixtures: the pre-retirement four-channel digest and the post-retirement shape (three expected rows plus the retired
  // row the producer keeps for lineage), across ok / partial / failed. The literal-4 rule this replaced rejects the
  // healthy post-retirement digest.
  const cat = (retire) => ['a', 'b', 'c', 'd'].map((channel) => ({ channel, ...(retire && channel === 'a' ? { retired: { since: '2026-10-26', reason: 'gone' } } : {}) }));
  const rows = (errs, retire) => ['a', 'b', 'c', 'd'].map((channel) => ({ channel, error: errs.includes(channel) ? 'x' : null, ...(retire && channel === 'a' ? { retired: {} } : {}) }));
  const fixtures = [
    [{ sourceCatalog: cat(false), channels: rows(['a'], false), collectionStatus: 'partial', successfulChannelCount: 3 }, true],
    [{ sourceCatalog: cat(false), channels: rows([], false), collectionStatus: 'ok', successfulChannelCount: 4 }, true],
    [{ sourceCatalog: cat(true), channels: rows([], true), collectionStatus: 'ok', successfulChannelCount: 3 }, true],
    [{ sourceCatalog: cat(true), channels: rows(['b'], true), collectionStatus: 'partial', successfulChannelCount: 2 }, true],
    [{ sourceCatalog: cat(true), channels: rows(['b', 'c', 'd'], true), collectionStatus: 'failed', successfulChannelCount: 0 }, true],
    [{ sourceCatalog: cat(true), channels: rows(['b'], true), collectionStatus: 'ok', successfulChannelCount: 3 }, false],
    [{ sourceCatalog: cat(true), channels: rows([], true).slice(1), collectionStatus: 'ok', successfulChannelCount: 3 }, false],
  ];
  fixtures.forEach(([digest, expected], i) => {
    const b = telegramDigestBoundary(digest);
    if ((b.catalogMatchesRows && b.collectionConsistent) !== expected) errors.push(`v60.18 telegram digest boundary fixture ${i} should ${expected ? 'pass' : 'fail'}`);
  });
  const literalFour = (d) => d.collectionStatus === 'ok' && d.successfulChannelCount === 4;
  if (literalFour(fixtures[2][0])) errors.push('v60.18 telegram fixture: the literal-4 rule unexpectedly accepts the post-retirement digest');
}
if (data.referencePlayers !== 21 || data.referenceProducts !== 22 || data.referenceSources !== 23 || playerProduct.players.length !== 21 || playerProduct.products.length !== 22 || playerProduct.sources.length !== 23 || playerProduct.publication !== 'EDUCATIONAL_REFERENCE_ONLY') errors.push('player/product registry counts or publication boundary');
if (data.playerProductCurrentnessArtifact !== 'public-data/atlas/player-product-currentness.json' || data.currentnessPlayers !== 21 || data.currentnessProducts !== 22 || currentness.status !== 'REFERENCE_CURRENTNESS_CONNECTED' || currentness.players.length !== 21 || currentness.products.length !== 22 || currentness.products.some((product) => !product.productionStatus || !product.asOf || !product.statusBasis) || currentness.freshnessStatus !== 'CADENCE_JUDGED_AT_RUNTIME' || currentness.coverage?.officialCheckedRows !== 43 || currentness.coverage?.currentNumericClaims !== 0 || currentness.coverage?.productionVolumeClaims !== 0 || currentness.coverage?.generationSpecificVerifiedClaims !== 0 || currentness.coverage?.financialClaims !== 0) errors.push('player/product currentness coverage or freshness boundary');
// Codex audit F17: one currentness policy — the artifact carries dates and points at the runtime cadence; it does
// not keep its own review window beside knowledge-cadence.js.
{
  const { KNOWLEDGE_CADENCE } = await import('../src/domain/knowledge/knowledge-cadence.js');
  const policy = currentness.freshnessPolicy || {};
  if (policy.policySource !== 'src/domain/knowledge/knowledge-cadence.js' || 'referenceReviewWindowDays' in policy
    || policy.companyRoleMaxAgeDays !== KNOWLEDGE_CADENCE['company-role'].maxAgeDays || policy.productionStatusMaxAgeDays !== KNOWLEDGE_CADENCE['production-status'].maxAgeDays) errors.push('v57.83 player/product currentness must defer to the runtime knowledge cadence');
}
if (data.currentEvidenceLedgerArtifact !== 'public-data/atlas/current-evidence-ledger.json' || data.currentEvidenceLedgerStatus !== 'DATED_PRIMARY_REFERENCE_LEDGER_CONNECTED' || data.currentEvidenceEntries !== currentEvidenceLedger.coverage?.entries || currentEvidenceLedger.status !== 'DATED_PRIMARY_REFERENCE_LEDGER_CONNECTED' || currentEvidenceLedger.coverage?.currentOperationalClaimsPublished !== 0 || currentEvidenceLedger.entries?.some((entry) => !entry.sourceId || !entry.url || !entry.asOf || !entry.statement || entry.directness !== 'DIRECT_FOR_STATED_SCOPE')) errors.push('dated primary evidence ledger boundary');
const relationshipNodeCount = (relationshipGuides.guides || []).reduce((sum, guide) => sum + (guide.nodes?.length || 0), 0);
const relationshipEdgeCount = (relationshipGuides.guides || []).reduce((sum, guide) => sum + (guide.edges?.length || 0), 0);
const relationshipSourceIds = new Set((knowledgeSources.sources || []).map((source) => source.id));
const invalidRelationshipGuides = [];
for (const guide of relationshipGuides.guides || []) {
  const nodeIds = new Set((guide.nodes || []).map((node) => node.id));
  if (!guide.id || !guide.title || !guide.summary || !guide.asOf || !guide.groups?.length || !guide.nodes?.length || !guide.edges?.length) invalidRelationshipGuides.push(`guide:${guide.id || 'missing'}:shape`);
  for (const sourceId of guide.sourceIds || []) if (!relationshipSourceIds.has(sourceId)) invalidRelationshipGuides.push(`guide:${guide.id}:source:${sourceId}`);
  for (const node of guide.nodes || []) if (!node.id || !node.group || !node.label || !node.definition || !node.importance || !node.mechanism || !node.metrics?.length || !node.invalidation) invalidRelationshipGuides.push(`guide:${guide.id}:node:${node.id || 'missing'}`);
  for (const edge of guide.edges || []) if (!nodeIds.has(edge.from) || !nodeIds.has(edge.to) || !edge.type || !edge.label || !['structural', 'conditional', 'claim'].includes(edge.criticality)) invalidRelationshipGuides.push(`guide:${guide.id}:edge:${edge.from}->${edge.to}`);
}
if (data.relationshipGuides !== 5 || data.relationshipNodes !== 35 || data.relationshipEdges !== 31 || relationshipGuides.publication !== 'EDUCATIONAL_REFERENCE_ONLY' || relationshipGuides.guides.length !== 5 || relationshipNodeCount !== 35 || relationshipEdgeCount !== 31 || invalidRelationshipGuides.length) errors.push(`relationship guide coverage${invalidRelationshipGuides.length ? `: ${invalidRelationshipGuides.join(',')}` : ''}`);
const relationshipNode = (guideId, nodeId) => relationshipGuides.guides.find((guide) => guide.id === guideId)?.nodes?.find((node) => node.id === nodeId);
// Depth markers in reader Korean — the same models (state-space r*, KV bytes, OCF→FCF, recovery time, PUE, link budget).
const relationshipDepthChecks = [
  ['r-star estimation', relationshipNode('neutral-rate-policy-gap', 'rstar')?.mechanism?.includes('칼만 필터') && relationshipNode('neutral-rate-policy-gap', 'rstar')?.metrics?.includes('자료 발표 시점·모형 버전')],
  ['KV capacity model', relationshipNode('nand-inference-fcf', 'kv-cache')?.mechanism?.includes('키·값 헤드 수') && relationshipNode('nand-inference-fcf', 'kv-cache')?.metrics?.includes('토큰당 바이트·활성 토큰 수')],
  ['FCF bridge', relationshipNode('nand-inference-fcf', 'financial-targets')?.metrics?.includes('영업현금흐름 → 잉여현금흐름 연결')],
  ['supply-chain recovery', relationshipNode('semiconductor-supply-network', 'equipment-materials')?.metrics?.includes('복구 기간')],
  ['data-center denominator', relationshipNode('ai-datacenter-gigawatt-to-token', 'thermal')?.mechanism?.includes('PUE =')],
  ['CPO link budget', relationshipNode('cpo-supply-map', 'inp-laser')?.metrics?.includes('광 연결 손실 여유')]
];
for (const [name, ok] of relationshipDepthChecks) if (!ok) errors.push(`relationship academic depth: ${name}`);
const hasGuide = (id) => Boolean(atlasCopy.ATLAS_CONCEPT_GUIDES?.[id]?.definition);
const hasReading = (id) => Boolean(INDUSTRY_NODE_STORIES[id]);
const hasFoundationReading = (id) => Boolean(FOUNDATION_STORIES[id]) || FOUNDATION_HIDDEN_MODULES.includes(id);
const taxonomyNodeIds = research.taxonomyDomains.flatMap((domain) => domain.nodes || []).map((node) => node.id);
const missingTaxonomyGuides = taxonomyNodeIds.filter((id) => !hasGuide(id) || !hasReading(id));
const missingDomainReading = research.taxonomyDomains.filter((domain) => !INDUSTRY_DOMAIN_STORIES[domain.id]).map((domain) => domain.id);
if (missingDomainReading.length) errors.push(`domain overview reading missing: ${missingDomainReading.join(',')}`);
const missingFoundationLessons = foundations.moduleIndex.map((module) => module.id).filter((id) => !hasFoundationReading(id));
if (missingTaxonomyGuides.length) errors.push(`taxonomy guide coverage missing: ${missingTaxonomyGuides.join(',')}`);
if (missingFoundationLessons.length) errors.push(`foundation lesson coverage missing: ${missingFoundationLessons.join(',')}`);
const researchSourceIdSet = new Set((research.sources || []).map((source) => source.id));
const researchClaimIdSet = new Set((research.claims || []).map((claim) => claim.id));
const researchNodeIdSet = new Set((research.nodes || []).map((node) => node.id));
const invalidResearchEdges = [];
for (const packet of research.packets || []) {
  for (const sourceId of packet.sourceIds || []) if (!researchSourceIdSet.has(sourceId)) invalidResearchEdges.push(`packet:${packet.id}:source:${sourceId}`);
  for (const claimId of packet.claimIds || []) if (!researchClaimIdSet.has(claimId)) invalidResearchEdges.push(`packet:${packet.id}:claim:${claimId}`);
}
for (const claim of research.claims || []) for (const sourceId of claim.evidence || []) if (!researchSourceIdSet.has(sourceId)) invalidResearchEdges.push(`claim:${claim.id}:source:${sourceId}`);
for (const node of research.nodes || []) for (const sourceId of node.evidence || []) if (!researchSourceIdSet.has(sourceId)) invalidResearchEdges.push(`node:${node.id}:source:${sourceId}`);
for (const edge of research.edges || []) {
  if (!researchNodeIdSet.has(edge.from)) invalidResearchEdges.push(`edge:${edge.from}:missing-from`);
  if (!researchNodeIdSet.has(edge.to)) invalidResearchEdges.push(`edge:${edge.to}:missing-to`);
  for (const claimId of edge.evidence || []) if (!researchClaimIdSet.has(claimId)) invalidResearchEdges.push(`edge:${edge.from}->${edge.to}:claim:${claimId}`);
}
if (invalidResearchEdges.length) errors.push(`research packet edges invalid: ${invalidResearchEdges.join(',')}`);
const playerProductSourceIds = new Set(playerProduct.sources.map((source) => source.id));
const researchSourceIds = new Set((research.sources || []).map((source) => source.id));
const validSourceIds = new Set([...playerProductSourceIds, ...researchSourceIds]);
const taxonomyNodeIdSet = new Set(taxonomyNodeIds);
for (const nodeId of deepAnchorIds) if (!taxonomyNodeIdSet.has(nodeId)) errors.push(`deep taxonomy anchor missing: ${nodeId}`);
const foundationModuleIdSet = new Set(foundations.moduleIndex.map((module) => module.id));
const foundationLessonIdSet = new Set(foundationLessons.lessons.map((lesson) => lesson.id));
const foundationSourceIdSet = new Set([...researchSourceIdSet, ...(foundationLessons.sourceCatalog || []).map((source) => source.id), ...(knowledgeSources.sources || []).map((source) => source.id)]);
const foundationSourceCoverage = foundationLessons.sourceCoverage || {};
const invalidFoundationLessons = [];
for (const lesson of foundationLessons.lessons) {
  if (!foundationModuleIdSet.has(lesson.id)) invalidFoundationLessons.push(`lesson:${lesson.id}:not-in-module-index`);
  for (const field of foundations.lessonContract.requiredFields || []) if (typeof lesson[field] !== 'string' || !lesson[field].trim()) invalidFoundationLessons.push(`lesson:${lesson.id}:field:${field}`);
  if (!Array.isArray(lesson.sourceIds) || lesson.sourceIds.length === 0) invalidFoundationLessons.push(`lesson:${lesson.id}:missing-authored-sourceIds`);
  for (const nodeId of lesson.relatedAtlasNodeIds || []) if (!taxonomyNodeIdSet.has(nodeId)) invalidFoundationLessons.push(`lesson:${lesson.id}:node:${nodeId}`);
  for (const sourceId of [...new Set([...(lesson.sourceIds || []), ...(foundationSourceCoverage[lesson.id] || [])])]) if (!foundationSourceIdSet.has(sourceId)) invalidFoundationLessons.push(`lesson:${lesson.id}:source:${sourceId}`);
}
for (const moduleId of foundationModuleIdSet) if (!foundationLessonIdSet.has(moduleId)) invalidFoundationLessons.push(`module:${moduleId}:missing-lesson`);
if (invalidFoundationLessons.length) errors.push(`authored foundation lessons invalid: ${invalidFoundationLessons.join(',')}`);
if (foundationLessons.lessons.filter((lesson) => [...new Set([...(lesson.sourceIds || []), ...(foundationSourceCoverage[lesson.id] || [])])].length > 0).length !== 48) errors.push('foundation lesson source coverage incomplete');
const taxonomyDomainIdSet = new Set((research.taxonomyDomains || []).map((domain) => domain.id));
const invalidDomainGuides = [];
for (const guide of domainGuides.guides) {
  if (!taxonomyDomainIdSet.has(guide.id)) invalidDomainGuides.push(`guide:${guide.id}:not-in-taxonomy`);
  for (const field of ['definition', 'mechanism', 'unit', 'bottleneck', 'verificationQuestion', 'sourceName', 'sourceUrl']) if (typeof guide[field] !== 'string' || !guide[field].trim()) invalidDomainGuides.push(`guide:${guide.id}:field:${field}`);
  for (const nodeId of guide.nodeIds || []) if (!taxonomyNodeIdSet.has(nodeId)) invalidDomainGuides.push(`guide:${guide.id}:node:${nodeId}`);
}
if (invalidDomainGuides.length) errors.push(`domain guides invalid: ${invalidDomainGuides.join(',')}`);
const playerIds = new Set(playerProduct.players.map((player) => player.playerId));
const invalidReferenceEdges = [];
for (const player of playerProduct.players) {
  for (const sourceId of player.sourceIds || []) if (!validSourceIds.has(sourceId)) invalidReferenceEdges.push(`player:${player.playerId}:source:${sourceId}`);
  for (const nodeId of player.taxonomyNodeIds || []) if (!taxonomyNodeIdSet.has(nodeId)) invalidReferenceEdges.push(`player:${player.playerId}:node:${nodeId}`);
  if (player.asOf !== null) invalidReferenceEdges.push(`player:${player.playerId}:asOf`);
}
for (const product of playerProduct.products) {
  for (const sourceId of product.sourceIds || []) if (!validSourceIds.has(sourceId)) invalidReferenceEdges.push(`product:${product.productId}:source:${sourceId}`);
  for (const nodeId of product.taxonomyNodeIds || []) if (!taxonomyNodeIdSet.has(nodeId)) invalidReferenceEdges.push(`product:${product.productId}:node:${nodeId}`);
  if (!playerIds.has(product.playerId)) invalidReferenceEdges.push(`product:${product.productId}:player:${product.playerId}`);
  if (product.productionStatus !== null || product.asOf !== null) invalidReferenceEdges.push(`product:${product.productId}:currentness`);
}
if (invalidReferenceEdges.length) errors.push(`player/product reference edges invalid: ${invalidReferenceEdges.join(',')}`);
// Value-chain layer domain/story-layer mapping integrity (pure domain contract).
{
  const { PROFILE_LAYER_TO_ATLAS, PROFILE_LAYERS_OUTSIDE_ATLAS, VALUE_CHAIN_LAYERS } = await import('../src/domain/knowledge/value-chain-layers.js');
  const { AI_LAYERS } = await import('../src/domain/entity/company-story.js');
  const domainIds = new Set((research.taxonomyDomains || []).map((domain) => domain.id));
  VALUE_CHAIN_LAYERS.flatMap((layer) => layer.domains).forEach((id) => { if (!domainIds.has(id)) errors.push(`v58.56 value-chain layer names unknown domain ${id}`); });
  if (!PROFILE_LAYER_TO_ATLAS || !PROFILE_LAYERS_OUTSIDE_ATLAS) errors.push('v60.28 atlas must export the story-layer table (PROFILE_LAYER_TO_ATLAS)');
  else {
    const layerNs = new Set(VALUE_CHAIN_LAYERS.map((layer) => layer.n));
    for (const [id] of AI_LAYERS) {
      const mapped = Object.hasOwn(PROFILE_LAYER_TO_ATLAS, id);
      if (mapped === PROFILE_LAYERS_OUTSIDE_ATLAS.includes(id)) errors.push(`v60.28 story layer ${id} must be in exactly one of PROFILE_LAYER_TO_ATLAS / PROFILE_LAYERS_OUTSIDE_ATLAS`);
      if (mapped && !layerNs.has(PROFILE_LAYER_TO_ATLAS[id])) errors.push(`v60.28 story layer ${id} maps to unknown atlas layer ${PROFILE_LAYER_TO_ATLAS[id]}`);
    }
    for (const id of [...Object.keys(PROFILE_LAYER_TO_ATLAS), ...PROFILE_LAYERS_OUTSIDE_ATLAS]) if (!AI_LAYERS.some(([known]) => known === id)) errors.push(`v60.28 atlas table names unknown story layer ${id}`);
  }
}
report({ route: 'atlas', packets: data.packets, candidateNodes: data.candidateNodes, taxonomyDomains: data.taxonomyDomains, taxonomyNodes: data.taxonomyNodes, deepTopics: data.deepTaxonomyTopics, deepBranches: data.deepTaxonomyBranches, deepAnchors: data.deepTaxonomyAnchors, evidenceClaims: data.evidenceClaims, primarySources: data.primarySources, status: data.status, reviewedAt: data.reviewedAt });
}, 'code'],
['published-telegram-digest', async () => {
const telegramLineageCount = telegramReference.retainedItemCount ?? telegramReference.observedItems?.length ?? null;
// Counts come from the published catalog (a retired channel stays in it, marked, and is not expected), not a literal.
const telegramBoundary = telegramDigestBoundary(telegramReference);
if (data.telegramReferenceArtifact !== 'public-data/telegram-digest.json' || data.telegramReferenceChannels !== telegramBoundary.catalogCount || data.telegramObservedLineage !== telegramLineageCount || !telegramBoundary.collectionConsistent || !telegramBoundary.catalogMatchesRows || telegramReference.channels.some((channel) => !channel.channel || channel.error === undefined)) errors.push('telegram discovery coverage');
report({ route: 'atlas', telegramChannels: telegramBoundary.catalogCount, telegramObservedLineage: telegramLineageCount });
}, 'data'],
]);
