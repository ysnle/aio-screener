import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [code, artifacts, revision, output] = process.argv.slice(2);
assert.ok(code && artifacts && revision && output, 'usage: node <script> <frozen code root> <public data root> <file set revision> <result>');
const at = (file) => import(pathToFileURL(resolve(code, file)));
const { buildCompanyGraph, companyNeighbourhood, counterpartiesNamedIn } = await at('src/domain/entity/company-graph.js');
const { PROFILE_LAYER_TO_ATLAS, VALUE_CHAIN_LAYERS } = await at('src/domain/knowledge/value-chain-layers.js');
const { aiMapRouteParams, capitalEdgeProblems, capitalFocus, capitalFlowsView, capitalCompanies, companySupplyPairs, datacenterChain, layerSupplyLinks, layerUpwardSupply } = await at('src/domain/knowledge/ai-map.js');
const { typedRelations, relationGroups, DOMAIN_RELATIONS, RELATION_TYPES } = await at('src/domain/knowledge/atlas-relations.js');
const { parseKnowledgeRouteState } = await at('src/ui/navigation/knowledge-route-state.js');
const { createEvidenceRegistry } = await at('src/domain/knowledge/evidence.js');
const { AI_CAPEX_FLOW, AI_BOTTLENECK_LEAD_TIMES } = await at('src/domain/themes/ai-capex-flow.js');

const result = { codeBasis: '8ea50e45e7fc7920e2c064e3e18199c354e07702', revision, today: '2026-12-04', files: {} };
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
function load(path, receipt = result.files) {
  const bytes = readFileSync(resolve(artifacts, path));
  receipt[path] = { sha256: hash(bytes), size: bytes.length };
  return JSON.parse(bytes);
}
const tally = (items, keyOf) => Object.fromEntries([...new Set(items.map(keyOf))].map((key) => [key, items.filter((item) => keyOf(item) === key).length]));

const graph = load('company-profiles/graph.json');
const graphIndex = load('company-profiles/index.json');
const storyDigests = {};
const storyFiles = readdirSync(resolve(artifacts, 'company-profiles')).filter((name) => name.endsWith('.json') && !['graph.json', 'index.json'].includes(name)).sort();
assert.deepEqual(storyFiles, graphIndex.profiles.map(({ file }) => file));
const stories = storyFiles.map((name) => load(`company-profiles/${name}`, storyDigests));
const rebuilt = buildCompanyGraph(stories);
assert.deepEqual(graph.nodes, rebuilt.nodes);
assert.deepEqual(graph.edges, rebuilt.edges);
assert.equal(graph.revision, hash(JSON.stringify(rebuilt)).slice(0, 16));
assert.equal(graphIndex.revision, hash(JSON.stringify(graphIndex.profiles)).slice(0, 16));
for (const edge of graph.edges) {
  assert.ok(graph.nodes[edge.from] && graph.nodes[edge.to]);
  assert.ok(edge.said.length && edge.said.every((source) => stories.some((story) => story.symbol === source.by)));
}
assert.equal(new Set(graph.edges.map(({ kind, from, to }) => `${kind}|${from}|${to}`)).size, graph.edges.length);
const layerOf = (symbol) => PROFILE_LAYER_TO_ATLAS[graph.nodes[symbol]?.layer] ?? null;
const supply = graph.edges.filter((edge) => edge.kind === 'supply');
const mapped = layerSupplyLinks(graph, layerOf);
const placements = supply.map((edge) => {
  const n = layerOf(edge.to), m = layerOf(edge.from);
  return { supplier: edge.to, buyer: edge.from, link: n != null && m != null ? `${n}-${m}` : null,
    placement: n == null || m == null ? 'outside' : n === m ? 'within' : n < m ? 'upward' : 'downward',
    private: !!(graph.nodes[edge.to].private || graph.nodes[edge.from].private), biddersOwnEvidence: edge.said.some(({ by }) => by === edge.from), suppliersOwnEvidence: edge.said.some(({ by }) => by === edge.to) };
});
const partitions = tally(placements, ({ placement }) => placement);
const orientation = layerUpwardSupply(mapped);
assert.deepEqual([mapped.total, mapped.outside.length, [...mapped.within.values()].flat().length,
  [...orientation.up.values()].flat().reduce((count, link) => count + link.count, 0), orientation.down.reduce((count, link) => count + link.count, 0)],
[supply.length, partitions.outside, partitions.within, partitions.upward, partitions.downward]);
const relationships = ['NVDA', 'MSFT', 'TSM'].map((symbol) => {
  const local = companyNeighbourhood(graph, symbol);
  const pairs = companySupplyPairs(mapped, symbol);
  assert.deepEqual(pairs.filter((p) => p.buyer === symbol).map((p) => p.supplier).sort(), local.suppliers.map((s) => s.symbol).sort());
  assert.deepEqual(pairs.filter((p) => p.supplier === symbol).map((p) => p.buyer).sort(), local.buyers.map((s) => s.symbol).sort());
  return { symbol, buyers: local.buyers.map((row) => row.symbol), suppliers: local.suppliers.map((row) => row.symbol), layer: layerOf(symbol), pairs: pairs.map(({ supplier, buyer, link }) => [supplier, buyer, link]) };
});
const openAiPairs = companySupplyPairs(mapped, '@OpenAI');
assert.ok(openAiPairs.length > 0);
assert.equal(companyNeighbourhood(graph, '@OpenAI'), null);
const unsignedExample = supply.find(({ from, to }) => from === 'NEE' && to === 'XOM');
assert.ok(unsignedExample?.said.some(({ text }) => text.includes('계약 미체결')));
const uncertainWords = /잠재 |가능성|검토 중|추정|보도|협상|예정|계획|목표/;
const edgesWithUncertaintyWords = supply.filter((edge) => edge.said.some(({ text }) => uncertainWords.test(text)));

const capital = load('atlas/capital-flows.json');
const view = capitalFlowsView(capital, { today: result.today });
assert.equal(view.dropped, 0);
const commitments = view.edges.filter((edge) => edge.kind === 'guarantee');
const nodeIds = new Set(view.nodes.map((row) => row.id));
assert.equal(nodeIds.size, view.nodes.length);
assert.equal(new Set(view.edges.map((edge) => edge.id)).size, view.edges.length);
for (const edge of commitments) assert.ok(nodeIds.has(edge.onBehalfOf));
const focusList = capitalCompanies(view).map(({ id, name, count }) => {
  const focus = capitalFocus(view, id);
  assert.equal(focus.focus.id, id);
  const incoming = view.edges.filter((edge) => edge.from !== id && (edge.to === id || (edge.kind === 'guarantee' && edge.onBehalfOf === id)));
  const outgoing = view.edges.filter((edge) => edge.from === id);
  const allIn = [...new Set(incoming.map((edge) => edge.from))];
  const allOut = new Set(outgoing.map((edge) => edge.to));
  const both = allIn.filter((id) => allOut.has(id)).sort();
  assert.equal(count, incoming.length + outgoing.length);
  assert.deepEqual(focus.incoming.map((row) => row.edge.id).sort(), incoming.map((edge) => edge.id).sort());
  assert.deepEqual(focus.outgoing.map((row) => row.edge.id).sort(), outgoing.map((edge) => edge.id).sort());
  assert.deepEqual(focus.bothSides.map((row) => row.id).sort(), both);
  const shape = (rows) => rows.map(({ edge, counterparty, other, share }) => ({ id: edge.id, counterparty: counterparty.id, other: other?.node.id ?? null, share }));
  return { id, name, count, incoming: shape(focus.incoming), outgoing: shape(focus.outgoing), both };
});

const taxonomy = load('atlas/taxonomy-node-coverage.json');
const atlasSources = load('atlas/source-packets.json');
const registry = load('atlas/player-product-registry.json');
const knowledgeSources = load('knowledge/sources.json');
const domainSources = load('atlas/domain-source-packets.json');
const lessons = load('atlas/foundation-lessons.json');
const evidenceLedger = load('atlas/current-evidence-ledger.json');
const targetRegistry = load('knowledge/route-targets.json');
const knowledgeEvidence = createEvidenceRegistry(knowledgeSources, atlasSources, registry, lessons, domainSources);
const typed = typedRelations(taxonomy);
const relationRows = [...typed].flatMap(([from, neighbours]) => neighbours.map((edge) => ({ from, ...edge })));
const relationUnique = [...typed].reduce((count, [, neighbours]) => count + relationGroups(neighbours).flatMap((item) => item.items).length, 0);
const taxonomyIds = new Set(taxonomy.nodes.map((row) => row.nodeId));
assert.equal(relationRows.length % 2, 0);
for (const [from, neighbors] of typed) for (const edge of neighbors) {
  assert.ok(typed.get(edge.id).some((peer) => peer.id === from && peer.type === edge.type && peer.text === edge.text));
}
const cross = taxonomy.relationshipModel.crossDomainEdges;
const sourceProblems = cross.flatMap((edge) => (edge.sourceIds || []).filter((id) => !knowledgeEvidence.resolve(id)).map((id) => [edge.id, id]));
const guide = load('knowledge/relationship-guides.json').guides.find((guide) => guide.id === 'ai-datacenter-gigawatt-to-token');
const bigtech = load('bigtech-cashflow.json');
const chain = datacenterChain({ coverage: taxonomy, guide, capexFlow: AI_CAPEX_FLOW, leadTimes: AI_BOTTLENECK_LEAD_TIMES, bigtech });
const typeRules = Object.fromEntries(Object.entries(RELATION_TYPES).map(([id, row]) => [id, row.directed]));

const invalidParty = { ...commitments[0], id: 'bad-guarantee', onBehalfOf: 'UNREGISTERED' };
const amountFixture = { ...capital.edges[0], id: 'bad-amount', amount: -50, unit: 'other-unregistered' };
const futureFixture = { ...capital.edges[0], id: 'future-deal', announced: '2027-01-01' };
const nowDocument = { ...capital, reviewedAt: '2027-01-01', edges: [invalidParty, amountFixture, futureFixture] };
const accepted = capitalFlowsView(nowDocument, { today: result.today });
assert.equal(accepted.edges.length, 3);
assert.equal(accepted.stale, false);
assert.deepEqual(capitalEdgeProblems(invalidParty, nodeIds), []);
const unknownAddress = parseKnowledgeRouteState({ href: 'https://aio.example/#atlas?mode=aimap&map=capital&node=UNKNOWN' });
assert.equal(unknownAddress.node, 'UNKNOWN');
const defaultAfterUnknown = capitalFocus(view, unknownAddress.node).focus.id;
assert.notEqual(defaultAfterUnknown, unknownAddress.node);

const supplierStories = [{ symbol: 'MSFT', name: 'Microsoft', moneyFlow: { steps: [{ from: 'Microsoft', to: 'NVIDIA', what: '그래픽 칩 대금' }, { from: 'Microsoft', to: 'NVIDIA', what: '별도 장비 서비스 비용' }] } },
  { symbol: 'NVDA', name: 'NVIDIA', sell: { customers: ['Microsoft — 가능성 검토 중'] } }];
const merged = buildCompanyGraph(supplierStories).edges.find(({ from, to }) => from === 'MSFT' && to === 'NVDA');
assert.equal(merged.said.filter(({ field }) => field === 'moneyFlow').length, 1);
assert.match(merged.said.find(({ field }) => field === 'customers').text, /가능성 검토 중/);
const pastCashflow = datacenterChain({ coverage: taxonomy, guide, bigtech: { ...bigtech, generatedAt: '2026-01-01T00:00:00Z' } });
assert.equal(pastCashflow.stages.find(({ id }) => id === 'cloud').bigtech.capex, bigtech.hyperscalers.capex);
const moneyScaleGraph = buildCompanyGraph([{ symbol: 'NVDA', name: 'NVIDIA', sell: { customers: ['TSMC', 'Microsoft'] } },
  { symbol: 'TSM', name: 'TSMC', useOfCash: { period: 'FY', items: [{ use: 'capex', value: 320, unit: 'TWD bn' }] } },
  { symbol: 'MSFT', name: 'Microsoft', useOfCash: { period: 'FY', items: [{ use: 'capex', value: 100, unit: 'USD bn' }] } }]);
const listedByCapex = companyNeighbourhood(moneyScaleGraph, 'NVDA').buyers.map((buyer) => [buyer.symbol, buyer.capex]);
assert.equal(listedByCapex[0][0], 'TSM');

result.graph = { storyInputHash: hash(JSON.stringify(storyDigests)), storyFiles: stories.length, revision: graph.revision, graphNodes: Object.keys(graph.nodes).length,
  byType: tally(graph.edges, ({ kind }) => kind), placements: partitions, privateOutside: placements.filter((row) => row.placement === 'outside' && row.private).length,
  directions: tally(placements, (row) => row.biddersOwnEvidence && row.suppliersOwnEvidence ? 'both endpoint stories' : row.biddersOwnEvidence || row.suppliersOwnEvidence ? 'one endpoint story' : 'third-party story only'),
  layers: VALUE_CHAIN_LAYERS.map(({ n, title }) => ({ n, title, count: graphIndex.profiles.filter((profile) => layerOf(profile.symbol) === n).length })),
  pairs: placements, sampleCompanies: relationships, unsignedExample, supplyEdgesWithUncertaintyWords: edgesWithUncertaintyWords.map(({ from, to }) => [from, to]) };
result.capital = { reviewedAt: view.reviewedAt, stale: view.stale, companies: view.nodes.length, deals: view.edges.length,
  byType: tally(view.edges, ({ kind }) => kind), bySourceKind: tally(view.edges, ({ sourceKind }) => sourceKind), amountsByUnit: tally(view.edges.filter((edge) => edge.amount != null), ({ unit }) => unit),
  sourceLinks: new Set(view.edges.flatMap((edge) => edge.sources.map(({ url }) => url))).size, focuses: focusList,
  sample: view.edges.filter(({ id }) => ['nvda-sbenergy-ohio-guarantee', 'openai-aws-38bn', 'openai-aws-100bn-expansion', 'openai-azure-250bn'].includes(id)) };
result.taxonomy = { nodes: taxonomyIds.size, explicit: DOMAIN_RELATIONS.length, cross: cross.length, navigable: relationRows.length, grouped: relationUnique,
  byType: tally(relationRows, ({ type }) => type), directedTypes: typeRules, unmappedCrossSources: sourceProblems, typedIsolates: [...typed].filter(([, rows]) => !rows.length).map(([id]) => id),
  referenceEntries: evidenceLedger.entries.length, referencePublication: tally(evidenceLedger.entries, ({ publication }) => publication),
  timestamps: { reviewed: evidenceLedger.reviewedAt, currentEntries: taxonomy.nodes.filter((row) => (row.currentClaims || []).length > 0).length },
  routes: targetRegistry.targets.length, chain: { stages: chain.stages, links: chain.links, guideAsOf: chain.guideAsOf } };
result.fixtures = { invalidCapitalFields: { showsEdges: accepted.edges.map((edge) => edge.id), reviewedAt: accepted.reviewedAt, stale: accepted.stale },
  invalidDeepLink: { requested: unknownAddress.node, selected: defaultAfterUnknown, generatedParams: aiMapRouteParams(unknownAddress) },
  conflatedTextFlow: merged, mentionParsing: counterpartiesNamedIn('Microsoft (Amazon 보증)'), datacenterUsesUndatedFreshness: pastCashflow.stages.find(({ id }) => id === 'cloud').bigtech,
  privateIdAcrossConsumers: { id: '@OpenAI', supplyPairs: openAiPairs.length, neighborhood: null }, sameRankDifferentUnits: listedByCapex };
writeFileSync(output, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify({ revision, stories: stories.length, edges: graph.edges.length, capital: view.edges.length, taxonomy: taxonomyIds.size, output }));
