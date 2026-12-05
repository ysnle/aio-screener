import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [code, artifacts, revision, output] = process.argv.slice(2);
assert.ok(code && artifacts && revision && output, 'usage: node <script> <frozen code root> <public data root> <data revision> <output>');
const at = (file) => import(pathToFileURL(resolve(code, file)));
const { loadKnowledgeIndex, searchKnowledgeIndex } = await at('src/ui/knowledge/knowledge-search.js');
const { normalize } = await at('src/ui/knowledge/glossary-bridge.js');
const { createLearningState, STORAGE_KEY } = await at('src/domain/knowledge/learning-state.js');
const { createAIKnowledgeIndex, createAIKnowledgeRetriever, retrieveAIKnowledge } = await at('src/ai/retrieval/knowledge.js');
const { knowledgeRouteHref, parseKnowledgeRouteState } = await at('src/ui/navigation/knowledge-route-state.js');
const { isRouteId } = await at('src/app/routes.js');

const report = { codeRevision: '8ea50e45e7fc7920e2c064e3e18199c354e07702', revision, files: {} };
const load = (name) => {
  const bytes = readFileSync(resolve(artifacts, `knowledge/${name}.json`));
  report.files[`${name}.json`] = { bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
  return JSON.parse(bytes);
};
const webIndex = load('search-index');
const aiArtifact = load('ai-retrieval-index');
const articleIndex = load('articles');
const graph = load('learning-graph');
const targets = load('route-targets');
const ai = createAIKnowledgeIndex(aiArtifact.articles);
const fakeRoot = { location: { pathname: '/aio-screener/', search: '' } };
const hrefOf = (route) => knowledgeRouteHref({ root: fakeRoot, page: route.page, params: route.params });
const tally = (rows, keyOf) => Object.fromEntries([...new Set(rows.map(keyOf))].map((key) => [key, rows.filter((row) => keyOf(row) === key).length]));
const byTitle = new Map();
const routeCounts = new Map();
const unmatchedTitles = [];
for (const entry of webIndex.entries) {
  assert.ok(isRouteId(entry.route.page), entry.id);
  const href = hrefOf(entry.route);
  const parsed = parseKnowledgeRouteState({ href: `https://aio.example${href}` });
  for (const [key, value] of Object.entries(entry.route.params)) assert.equal(String(parsed[key]), String(value), `${entry.id}/${key}`);
  const title = normalize(entry.title);
  if (!byTitle.has(title)) byTitle.set(title, []);
  byTitle.get(title).push(entry.id);
  routeCounts.set(href, (routeCounts.get(href) || 0) + 1);
  const ranked = searchKnowledgeIndex(webIndex, entry.title);
  if (!ranked.some(({ id }) => id === entry.id)) unmatchedTitles.push({ own: entry.id, title: entry.title, seen: ranked.map(({ id }) => id) });
}
assert.equal(new Set(webIndex.entries.map(({ id }) => id)).size, webIndex.entries.length);
assert.equal(ai.length, aiArtifact.articles.length);
const targetIds = new Set(targets.targets.map(({ articleId }) => articleId));
const articleIds = new Set(articleIndex.articles.map(({ articleId }) => articleId));
const nodeIds = new Set(graph.nodes.map(({ id }) => id));
const nodeById = new Map(graph.nodes.map((row) => [row.id, row]));
for (const target of targets.targets) assert.ok(isRouteId(target.routeId), target.articleId);
const invalidEndpoints = [];
const asymmetric = [];
const declaredPathMembers = new Set(graph.paths.flatMap((path) => path.nodeIds));
for (const row of graph.nodes) {
  assert.ok(articleIds.has(row.articleId), row.articleId);
  for (const [side, ids] of [['next', row.nextIds], ['prerequisite', row.prerequisiteIds]]) for (const id of ids) {
    if (!nodeIds.has(id)) { invalidEndpoints.push([row.id, side, id]); continue; }
    const inverse = side === 'next' ? nodeById.get(id).prerequisiteIds : nodeById.get(id).nextIds;
    if (!inverse.includes(row.id)) asymmetric.push([row.id, side, id]);
  }
}
const brokenPathSteps = [];
for (const path of graph.paths) {
  for (const [index, id] of path.nodeIds.entries()) {
    if (!nodeIds.has(id) || !nodeById.get(id).pathIds.includes(path.id)) brokenPathSteps.push([path.id, index, id]);
  }
}

const queries = ['HBM', '고대역폭 메모리', 'HBM이 뭐야', 'ROIC', 'ROIC/WACC', 'ROIC WACC', 'FCF', '잉여현금흐름', 'CPI', 'CPI 발표 언제야', '분배일', 'PER', '금리', '달러', '주가수익비율', '시장 원리', '변동성', '포토닉스', '데이터센터', 'qzxv', 'qzxvai9w'];
const runs = queries.map((query) => {
  const gui = searchKnowledgeIndex(webIndex, query);
  const model = retrieveAIKnowledge(ai, query);
  return { query, staticIndex: gui.map(({ id, title, score, route }) => ({ id, title, score, route })),
    model: model.matches.map(({ articleId, title, score, sources }) => ({ articleId, title, score, sourceCount: sources.length })), modelAudit: model.audit };
});
assert.equal(runs.find(({ query }) => query === 'qzxv').model.length, 0);
assert.ok(runs.find(({ query }) => query === 'qzxvai9w').model.every(({ score }) => score === 6));
const slash = runs.find(({ query }) => query === 'ROIC/WACC');
const spaced = runs.find(({ query }) => query === 'ROIC WACC');
assert.notEqual(slash.model[0]?.articleId, spaced.model[0]?.articleId);

let tries = 0;
const rootWithRecovery = { fetch: async () => {
  tries += 1;
  return tries === 1 ? new Response('{}', { status: 503, headers: { 'content-type': 'application/json' } }) : new Response(JSON.stringify(webIndex), { headers: { 'content-type': 'application/json' } });
} };
const afterFailure = await loadKnowledgeIndex(rootWithRecovery);
const afterRecovery = await loadKnowledgeIndex(rootWithRecovery);
assert.deepEqual([afterFailure.entries.length, afterRecovery.entries.length, tries], [0, 0, 1]);
let triesAi = 0;
const modelLoader = createAIKnowledgeRetriever({ loadIndex: async () => {
  if (++triesAi === 1) throw new Error('synthetic-503');
  return aiArtifact;
} });
const aiFirst = await modelLoader.buildContext('HBM');
const aiSecond = await modelLoader.buildContext('HBM');
assert.deepEqual([aiFirst.audit.status, aiSecond.audit.status, triesAi], ['UNAVAILABLE', 'READY_REFERENCE_ONLY', 2]);

const lessonsInProductionStyle = ['principles:A1', 'atlas-foundations:hbm'];
const [lesson, atlasLesson] = lessonsInProductionStyle;
const states = new Map();
const now = () => '2026-12-04T13:26:00.000Z';
let failure = false;
const commonStore = { getItem: (key) => states.get(key) ?? null, setItem: (key, contents) => states.set(key, contents) };
const occasionallyBlocked = { getItem: commonStore.getItem, setItem: (key, contents) => {
  if (failure) throw new Error('synthetic storage is temporarily unavailable');
  commonStore.setItem(key, contents);
} };
const tabA = createLearningState({ storage: occasionallyBlocked, now });
const tabB = createLearningState({ storage: commonStore, now });
tabA.setNote(lesson, 'initial A note');
tabB.setNote(atlasLesson, 'initial B note');
assert.deepEqual(Object.keys(JSON.parse(states.get(STORAGE_KEY)).notes).sort(), [...lessonsInProductionStyle].sort());
assert.equal(tabA.snapshot().notes[atlasLesson], undefined);
failure = true;
const blocked = tabA.setNote(lesson, 'A memory-only revision');
assert.equal(blocked.persistence, 'memory-only');
tabB.setNote('principles:A2', 'B note after A failed');
assert.ok(JSON.parse(states.get(STORAGE_KEY)).notes['principles:A2']);
failure = false;
const recovery = tabA.toggleBookmark(lesson);
assert.equal(recovery.persistence, 'saved');
assert.equal(JSON.parse(states.get(STORAGE_KEY)).notes['principles:A2'], undefined);
const persistedAfterRecovery = createLearningState({ storage: commonStore, now }).snapshot();

const nextSchema = new Map([[STORAGE_KEY, JSON.stringify({ schemaVersion: 'knowledge-learning-state.v2', notes: { [lesson]: { value: 'newer-format note' } } })]]);
const otherVersion = createLearningState({ storage: { getItem: (key) => nextSchema.get(key), setItem: (key, value) => nextSchema.set(key, value) }, now });
const visibleFutureNotes = Object.keys(otherVersion.snapshot().notes).length;
otherVersion.markViewed(atlasLesson);
assert.equal(JSON.parse(nextSchema.get(STORAGE_KEY)).schemaVersion, 'knowledge-learning-state.v1');
assert.equal(visibleFutureNotes, 0);
const retired = createLearningState({ storage: commonStore, now }).toggleBookmark('atlas-foundations:old-retired-module');
assert.ok(retired.bookmarks.includes('atlas-foundations:old-retired-module'));

report.search = { records: webIndex.entries.length, surfaces: tally(webIndex.entries, ({ surface }) => surface), distinctHrefs: routeCounts.size,
  repeatedTitleGroups: [...byTitle].filter(([, ids]) => ids.length > 1).map(([title, ids]) => ({ title, ids })), missedExactTitleAtEight: unmatchedTitles, queries: runs,
  indexLoad: { calls: tries, firstSize: afterFailure.entries.length, secondSize: afterRecovery.entries.length, aiCalls: triesAi, aiFirst: aiFirst.audit.status, aiSecond: aiSecond.audit.status } };
report.graph = { articles: articleIds.size, aiArticles: ai.length, targetRows: targets.targets.length, targetCoverageOfAI: ai.filter((row) => targetIds.has(row.articleId)).length,
  withCanonicalConcepts: ai.filter((row) => row.conceptIds.length).length, withCandidateSources: ai.filter((row) => row.sources.length).length,
  nodes: graph.nodes.length, paths: graph.paths.length, invalidEndpoints, asymmetric, brokenPathSteps, outsideNamedPath: graph.nodes.filter((row) => !declaredPathMembers.has(row.id)).map((row) => row.id) };
report.learning = { storageKey: STORAGE_KEY, temporaryFailure: { before: blocked.persistence, recovered: recovery.persistence, lostKey: 'principles:A2', persistedAfterRecovery: Object.keys(persistedAfterRecovery.notes) },
  futureSchema: { visibleFutureNotes, overwrittenSchema: JSON.parse(nextSchema.get(STORAGE_KEY)).schemaVersion }, unrecognizedDocumentIdCanBeBookmarked: retired.bookmarks.includes('atlas-foundations:old-retired-module') };
writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({ revision, search: report.search.records, ai: ai.length, graph: report.graph.nodes, output }));
