import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { buildDayAccount } from '../src/domain/briefing/day-account.js';
import { verifyFreeText, verifyQuotedItems } from '../src/domain/briefing/event-briefs.js';
import { publishedAfterClose, reportAboutMove } from '../src/domain/briefing/news-picks.js';
import { causeBoard, dayCause, sessionCatalysts } from '../src/domain/market/day/day-cause.js';
import { oneSessionDay } from '../src/domain/market/day/one-session.js';
import { buildMarketOpening, openingFactLines } from '../src/domain/market/story/market-story.js';
import { openingContextLines } from '../src/ai/context/opening-context.js';
import { createEvidenceRegistry, createClaimRegistry } from '../src/domain/knowledge/evidence.js';
import { createAIKnowledgeIndex, retrieveAIKnowledge } from '../src/ai/retrieval/knowledge.js';
import { liveCurrentObservations, validateCurrentObservationsArtifact } from '../src/ui/knowledge/current-observations.js';
import { safeExternalHref } from '../src/ui/knowledge/safe-external-link.js';
import { readHistoryRows } from '../src/domain/market/indices/history-rows.js';

const baseline = 'e4a17715db36dc9db2528dcdc3b3509af013ee09';
const latest = '309f6f471c6dbbad34bacabf9e48ebdd3dcafec8';
const [gitRoot, output] = process.argv.slice(2);
const treeJson = (path) => JSON.parse(readFileSync(new URL(`../public-data/${path}.json`, import.meta.url), 'utf8'));
function execGit(...args) { return execFileSync('git', ['-C', gitRoot, ...args], { encoding: 'utf8', maxBuffer: 32 * 1024 ** 2 }); }
function at(revision, path) { return revision === baseline ? treeJson(path) : JSON.parse(execGit('show', `${revision}:public-data/${path}.json`)); }
const checks = [];
function check(id, unit, expected, run) {
  try { const actual = run(); checks.push({ id, unit, expected, actual, match: isDeepStrictEqual(actual, expected) }); }
  catch (error) { checks.push({ id, unit, expected, error: error.message, match: false }); }
}
const duplicateExcess = (ids) => ids.length - new Set(ids).size;
const summarize = (items, by) => Object.fromEntries([...items.reduce((map, item) => {
  const key = by(item);
  return map.set(key, (map.get(key) || 0) + 1);
}, new Map())].sort());

const day = '2026-11-30';
function marketFixture(atTime, title = 'Technology shares climb with investors watching valuations.') {
  return { generatedAt: '2026-11-30T23:10:00Z', sessions: { us: day }, facts: [
    { id: 'headline:fixture', kind: 'headline', title, titleKo: '기술주가 올랐습니다', at: atTime, date: day, rank: 'lead', materiality: 100, subjects: ['NVDA'], src: { source: 'fixture-publication', link: 'https://example.invalid/official-article' } },
    { id: 'stock:NVDA', kind: 'stock-move', label: '엔비디아', date: day, subjects: ['NVDA'], rank: 'lead', materiality: 120, change: 3 }
  ], links: [{ from: 'headline:fixture', to: 'stock:NVDA', basis: 'subject' }], threads: [] };
}
const onlyHeadline = (ledger) => dayCause(ledger).candidates.find((row) => row.kind === 'headline')?.result ?? null;
check('LINE-01', 'same-domain post-close article is allowed as a recap', { recap: true }, () => reportAboutMove(marketFixture('2026-11-30T21:17:00Z').facts[0], { session: day, change: 3 }));
check('LINE-02', 'after-close record cannot be attributed as a cause of the prior close', false, () => onlyHeadline(marketFixture('2026-11-30T21:17:00Z')) === 'attributed');
check('LINE-03', 'notice with unknown publication time cannot be attributed as cause', false, () => onlyHeadline(marketFixture(null)) === 'attributed');
check('LINE-04', 'an attributed cause survives to the board and catalysts by the same original identifier', ['headline:fixture', 'headline:fixture'], () => {
  const ledger = marketFixture('2026-11-30T18:00:00Z');
  return [causeBoard(ledger).attributed[0]?.id, sessionCatalysts(ledger, day).items[0]?.id];
});
check('LINE-05', 'retold report carries the original accepted fact ID and URL', ['headline:fixture', 'https://example.invalid/official-article'], () => {
  const report = buildDayAccount(marketFixture('2026-11-30T18:00:00Z')).stories[0]?.report;
  return [report?.id ?? null, report?.sourceUrl ?? report?.link ?? null];
});
check('LINE-06', 'attribution does not promote a headline with the opposite direction', false, () => {
  const ledger = marketFixture('2026-11-30T18:00:00Z', 'Nvidia shares fall on investor concerns');
  ledger.facts[0].titleKo = '엔비디아 주가가 내렸습니다';
  return onlyHeadline(ledger) === 'attributed';
});
check('LINE-07', 'unsupported number in the quoted fact is rejected', ['number-not-in-source'], () => verifyQuotedItems([
  { quote: 'Operating margin was 9%.', text: 'The operating margin was 17%.' }
], 'Operating margin was 9%.').dropped.map((row) => row.reason));
check('LINE-08', 'a matching number alone is not evidence for a different financial metric', 0, () => verifyQuotedItems([
  { quote: 'Operating margin was 9%.', text: 'Revenue grew 9%.' }
], 'Operating margin was 9%.').kept.length);
check('LINE-09', 'an unquoted negation reversal cannot become a free-text cited finding', 0, () => verifyFreeText([
  { text: 'The board raised its annual guidance.' }
], 'The board did not raise its annual guidance.').kept.length);

const revisions = [baseline, ...execGit('log', '--reverse', '--format=%H', `${baseline}..${latest}`, '--', 'public-data/market-day.json').trim().split(/\s+/).filter(Boolean)];
const ledgerResults = revisions.map((revision) => {
  const ledger = at(revision, 'market-day');
  const facts = new Map(ledger.facts.map((row) => [row.id, row]));
  const candidates = dayCause(ledger).candidates;
  const openingSelected = sessionCatalysts(ledger, ledger.sessions.us).items;
  const postedAfterClose = (row) => publishedAfterClose(facts.get(row.id)?.at, row.date, 'US');
  const credited = candidates.filter((row) => row.kind === 'headline' && row.result === 'attributed');
  const story = buildDayAccount(ledger);
  const face = story.stories.filter((row) => row.report).map((row) => ({ id: row.id,
    title: row.report.title, referencedTitle: row.evidence.some((item) => item.title === row.report.title),
    firstEvidenceMatches: row.evidence[0]?.title === row.report.title, stableId: row.report.id || null, url: row.report.url || row.report.link || row.report.sourceUrl || null }));
  const allReports = [...story.stories, ...story.more].flatMap((row) => row.evidence);
  const duplicatedIds = [...new Set(ledger.facts.filter((row, index) => ledger.facts.findIndex((other) => other.id === row.id) !== index).map((row) => row.id))];
  return { revision, generatedAt: ledger.generatedAt, session: ledger.sessions.us, totalFacts: ledger.facts.length, totalLinks: ledger.links.length,
    duplicateFactIds: duplicateExcess(ledger.facts.map((row) => row.id)), danglingLinks: ledger.links.filter((link) => !facts.has(link.from) || !facts.has(link.to)).length,
    duplicatedIds,
    headlineFacts: ledger.facts.filter((row) => row.kind === 'headline').length,
    headlineFactsWithSourceLink: ledger.facts.filter((row) => row.kind === 'headline' && row.src?.link).length,
    references: allReports.length, referencesWithSourceLink: allReports.filter((row) => row.src?.link || row.link || row.url || row.sourceUrl).length,
    attributed: credited.length, lateAttributed: credited.filter(postedAfterClose).map((row) => ({ id: row.id, at: facts.get(row.id)?.at, date: row.date, source: facts.get(row.id)?.src?.source || null })),
    lateOpeningCatalysts: openingSelected.filter(postedAfterClose).map((row) => ({ id: row.id, date: row.date, at: facts.get(row.id)?.at })), face };
});
const knowledgeSources = treeJson('knowledge/sources');
const sourceRegistry = createEvidenceRegistry(knowledgeSources);
const rawClaims = treeJson('knowledge/claims').claims;
const claimRegistry = createClaimRegistry(rawClaims, sourceRegistry);
const articles = treeJson('knowledge/articles').articles;
const indexed = treeJson('knowledge/ai-retrieval-index').articles;
const lessons = treeJson('principles/lesson-library');
const atlasLessons = treeJson('atlas/foundation-lessons');
const atlasRegistry = createEvidenceRegistry(knowledgeSources, treeJson('atlas/source-packets'), treeJson('atlas/player-product-registry'), atlasLessons, treeJson('atlas/domain-source-packets'));
const curriculum = treeJson('principles/reference-curriculum');
const observationArtifact = treeJson('knowledge/current-observations');
const weekly = treeJson('knowledge/status-summary');
const links = treeJson('knowledge/route-targets');
const observedArticleIds = new Set(articles.map((a) => a.articleId));
const curriculumAll = curriculum.stages.flatMap((stage) => stage.lessons);
const gatherMissing = (rows, getIds, registry) => rows.flatMap((row) => getIds(row).filter((id) => !registry(id)).map((id) => ({ id, owner: row.articleId || row.id })));
const knownSources = (id) => sourceRegistry.resolve(id);
const articleSourceGaps = gatherMissing(articles, (row) => row.article.sourceIds || [], knownSources);
const lessonSourceGaps = [
  ...gatherMissing(lessons.lessons, (row) => row.sourceIds || [], (id) => lessons.sources.some((src) => src.id === id)),
  ...gatherMissing(atlasLessons.lessons, (row) => [...new Set([...(row.sourceIds || []), ...(atlasLessons.sourceCoverage?.[row.id] || [])])], (id) => atlasRegistry.resolve(id)),
  ...gatherMissing(curriculumAll, (row) => row.sourceIds || [], (id) => curriculum.sourceNotes.some((src) => src.id === id))
];
check('KNOW-01', 'unified source and assertion IDs resolve for the actual corpus', [0, 0, 0, 0], () => [sourceRegistry.conflicts.length, claimRegistry.unresolved.length, claimRegistry.duplicates.length, articleSourceGaps.length]);
check('KNOW-02', 'each generated lesson links to catalog evidence', [], () => lessonSourceGaps);
check('KNOW-03', 'article claim lineage resolves in the published claim registry', [], () => gatherMissing(articles, (row) => row.article.claimIds || [], (id) => claimRegistry.resolve(id)));
check('KNOW-04', 'unsafe or cleartext links cannot surface as external sources', [null, null], () => ['http://example.invalid/article', 'javascript:void(0)'].map(safeExternalHref));
const first = { id: 'source', url: 'https://example.invalid/a', allowedUse: 'CURRENT_CONTEXT' };
const revoked = { ...first, allowedUse: 'REFERENCE_ONLY' };
check('KNOW-05', 'contested source should use the conservative rights status whichever order arrives', ['REFERENCE_ONLY', 'REFERENCE_ONLY'], () => [
  createEvidenceRegistry([first], [revoked]).resolve('source').allowedUse, createEvidenceRegistry([revoked], [first]).resolve('source').allowedUse
]);
check('KNOW-06', 'unsourced claims are recorded apart from missing IDs', [['unsourced'], [{ claimId: 'unresolved', sourceIds: ['absent'] }]], () => {
  const r = createClaimRegistry([{ id: 'unsourced' }, { id: 'unresolved', sourceIds: ['absent'] }], sourceRegistry);
  return [r.unsourced, r.unresolved];
});
check('KNOW-07', 'duplicate claim identifiers are ambiguous even at direct consumer access', null, () => createClaimRegistry([{ id: 'dup', statement: 'old' }, { id: 'dup', statement: 'new' }], sourceRegistry).resolve('dup')?.statement ?? null);
check('KNOW-08', 'reference-only retrieval stays educational', ['READY_REFERENCE_ONLY', false], () => {
  const result = retrieveAIKnowledge(createAIKnowledgeIndex(indexed), '희소성과 선택');
  return [result.audit.status, result.audit.currentClaimsAllowed];
});
const core = (id, title, definition = '야외에서 그림을 그리는 물감의 조합이다.') => ({ articleId: id, surface: 'principles', title, summary: { definition } });
check('KNOW-09', 'genre match alone must not turn an unrelated article into a relevant result', 0, () => retrieveAIKnowledge(createAIKnowledgeIndex([core('paint', '그림과 물감')]), '금리 qzxvzz').matches.length);
check('KNOW-10', 'a too-large matching article does not block a smaller matching article that fits', ['short'], () => {
  const long = { ...core('wide', '희소성', '설명 '.repeat(500)), summary: { definition: '설명 '.repeat(500), mechanism: '경로 '.repeat(500) } };
  const small = core('short', '희소성의 예', '예산으로 가능한 일이 제한된다.');
  return retrieveAIKnowledge(createAIKnowledgeIndex([long, small]), '희소성', { maxChars: 850 }).matches.map((row) => row.articleId);
});
check('KNOW-11', 'duplicate observation IDs and invalid dates cannot pass artifact validation', false, () => {
  const fixture = { ...observationArtifact.observations[0], observedAt: 'not-a-date' };
  return validateCurrentObservationsArtifact({ observations: [fixture, fixture] });
});
check('KNOW-12', 'carried and provisional index rows never replace the confirmed observation', [100, '2026-11-27'], () => {
  const root = { _aioHistory: [
    { date: '2026-11-27', spx: 100, fieldMeta: { spx: { observationRelation: 'latest-completed-close', observedAt: '2026-11-27T18:00Z' } } },
    { date: '2026-11-30', spx: 101, fieldMeta: { spx: { observationRelation: 'carried-forward' } } },
    { date: '2026-12-01', spx: 102, fieldMeta: { spx: { observationRelation: 'provisional-session-close' } } }
  ] };
  const row = liveCurrentObservations(observationArtifact, root).observations.find((item) => /^market-spx-/.test(item.id));
  return [row.value, row.observedAt];
});
check('KNOW-13', 'market observation without a valid session does not become current educational context', false, () => {
  const row = liveCurrentObservations(observationArtifact, { _aioHistory: [{ date: 'invalid-date', spx: 100, fieldMeta: { spx: { allowedUse: 'reference-only' } } }] }).observations.find((item) => /^market-spx-/.test(item.id));
  return row.live === true;
});
check('KNOW-14', 'last-known-good headline CPI retains reference-only status', ['reference-only', false], () => {
  const row = liveCurrentObservations(observationArtifact, { DATA_SNAPSHOT: { cpi: 3, _cpi_src: 'last-known-good', _fieldTs: { macro_cpi: '2026-09-01' } } }).observations.find((item) => /^bls-cpi-/.test(item.id));
  return [row.allowedUse, row.live];
});
check('KNOW-15', 'the composed Atlas runtime registry has no policy or link conflict', [], () => atlasRegistry.conflicts.map((row) => ({ id: row.id, field: row.field || 'url' })));

const fixedArtifacts = [baseline, latest].map((revision) => {
  const history = readHistoryRows(at(revision, 'history'));
  const rawDay = at(revision, 'market-day');
  const shownDay = oneSessionDay(rawDay, history);
  const shared = { history, macroHistory: at(revision, 'macro-history'), longrun: at(revision, 'index-longrun'), briefs: at(revision, 'event-briefs') };
  const screen = buildMarketOpening({ ...shared, day: shownDay });
  const chat = buildMarketOpening({ ...shared, day: rawDay });
  const screenLines = openingFactLines(screen);
  return { revision, available: [screen.available, chat.available], asOf: [screen.asOf, chat.asOf],
    filteredIds: rawDay.facts.filter((row) => !shownDay.facts.some((other) => other.id === row.id)).map((row) => row.id),
    sameOpeningFacts: isDeepStrictEqual(screenLines, openingFactLines(chat)), chatLineCount: openingContextLines(chat).length,
    chatCatalystText: openingContextLines(chat).find((line) => chat.catalysts?.some((row) => line.includes(row.title))) || null,
    catalysts: (chat.catalysts || []).map(({ id, moves }) => ({ id, moves })) };
});
check('LINE-10', 'same opening lines in the compared fixed data artifacts', [true, true], () => fixedArtifacts.map((row) => row.sameOpeningFacts));
check('LINE-11', 'the serialized market-day facts uniquely identify each upcoming event', [], () => [...new Set(ledgerResults.flatMap((row) => row.duplicatedIds))]);

const knowledge = { sourceRows: knowledgeSources.sources.length, sources: sourceRegistry.sources.length, claims: claimRegistry.claims.length,
  claimKinds: summarize(rawClaims, (row) => row.directness || 'unset'), claimScopes: summarize(rawClaims, (row) => row.publication || 'unset'),
  sourceAuthorities: summarize(sourceRegistry.sources, (row) => row.sourceRole), sourceUse: summarize(sourceRegistry.sources, (row) => row.allowedUse),
  claimIdsWithoutSources: claimRegistry.unsourced, articles: articles.length, indexed: indexed.length,
  indexedBySurface: summarize(indexed, (row) => row.surface), indexedConceptStatus: summarize(indexed, (row) => row.conceptLinkStatus || 'unset'),
  indexedSources: indexed.flatMap((row) => row.sources || []).length, articleSourceCount: articles.flatMap((row) => row.article.sourceIds || []).length,
  lessons: lessons.lessons.length, atlasLessons: atlasLessons.lessons.length, curriculumLessons: curriculumAll.length, routeTargets: links.targets.length,
  atlasRegistry: { sources: atlasRegistry.sources.length, conflicts: atlasRegistry.conflicts.length },
  targetsWithoutArticle: links.targets.filter((row) => !observedArticleIds.has(row.articleId)).map(({ articleId, status, articleKind }) => ({ articleId, status, articleKind })),
  unsafeSources: sourceRegistry.sources.filter((row) => !safeExternalHref(row.url)).map((row) => row.id),
  coverage: weekly.coverage, research: weekly.research, humanReviewComplete: weekly.humanReviewComplete, publicationReady: weekly.publicationReady };
const result = { baseline, latest, totals: { checks: checks.length, match: checks.filter((row) => row.match).length, differing: checks.filter((row) => !row.match).length }, checks, knowledge, fixedArtifacts, ledgerResults };
if (output) writeFileSync(output, JSON.stringify(result, null, 2) + '\n');
const sum = (field) => ledgerResults.reduce((n, row) => n + (Array.isArray(row[field]) ? row[field].length : row[field]), 0);
console.log(JSON.stringify({ totals: result.totals, differences: checks.filter((row) => !row.match), ledger: { revisions: ledgerResults.length,
  totalFacts: sum('totalFacts'), totalLinks: sum('totalLinks'), duplicateFactIds: sum('duplicateFactIds'), danglingLinks: sum('danglingLinks'), headlineFacts: sum('headlineFacts'),
  headlineFactsWithSourceLink: sum('headlineFactsWithSourceLink'), references: sum('references'), referencesWithSourceLink: sum('referencesWithSourceLink'), attributed: sum('attributed'),
  lateAttributed: sum('lateAttributed'), lateOpeningCatalysts: sum('lateOpeningCatalysts'), face: sum('face'), facesFirstEvidenceNotSame: ledgerResults.flatMap((row) => row.face).filter((row) => !row.firstEvidenceMatches).length
}, knowledge: { ...knowledge, targetsWithoutArticle: knowledge.targetsWithoutArticle.length }, fixedArtifacts }, null, 2));
