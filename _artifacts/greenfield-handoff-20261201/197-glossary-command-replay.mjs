import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';

const [code, revision, output] = process.argv.slice(2);
assert.ok(code && revision && output, 'usage: node <script> <frozen code root> <Git revision> <output>');
const load = (file) => import(pathToFileURL(resolve(code, file)));
const { CONCEPT_CORE } = await load('src/domain/knowledge/concept-core.js');
const { glossaryEntryParts, installGlossaryBridge, loadKnowledgeSearch, normalize } = await load('src/ui/knowledge/glossary-bridge.js');
const { createGlossaryModal, glossaryGroupOf } = await load('src/ui/knowledge/glossary-modal.js');
const { firstSentence, TERM_MARKS } = await load('src/ui/components/term-marks.js');
const { matchStrength, matchTerms } = await load('src/ui/navigation/command-search.js');
const { isRouteId } = await load('src/app/routes.js');

const digest = (bytes) => createHash('sha256').update(bytes).digest('hex');
const glossarySource = execFileSync('git', ['show', `${revision}:js/aio-glossary.js`]);
const root = runInNewContext(`${glossarySource.toString('utf8')}\n;({ GLOSSARY, GLOSSARY_FIGURE_SOURCES })`);
const counts = { classic: root.GLOSSARY.length };
installGlossaryBridge({ root, documentRef: {} });
await root._aioGlossaryAugment();
const abbreviated = root.GLOSSARY.map((entry) => ({ ...entry }));
counts.boot = abbreviated.length;
await root._aioGlossaryFull();
assert.equal(root._aioGlossaryFullDone, true);
const glossary = root.GLOSSARY;
counts.full = glossary.length;
const byTitle = new Map(glossary.map((entry) => [entry.term, entry]));
const figureSources = root.GLOSSARY_FIGURE_SOURCES;
const termMarks = TERM_MARKS.map(([text, title]) => ({ text, title, beforeFull: abbreviated.some((entry) => entry.term === title), afterFull: byTitle.has(title) }));
const entries = glossary.map((entry) => {
  const parts = glossaryEntryParts(entry, figureSources);
  for (const screen of parts.screens) assert.ok(isRouteId(screen.route), `${entry.term} -> ${screen.route}`);
  return { title: entry.term, group: glossaryGroupOf(entry.cat), conceptId: entry.conceptId ?? null, first: firstSentence(entry.def), ...parts };
});

const body = { innerHTML: '', addEventListener() {} };
const nodes = { 'glossary-body': body, 'glossary-cats': { innerHTML: '' }, 'glossary-modal': { style: { display: 'none' } } };
const glossaryModal = createGlossaryModal({ root, documentRef: { getElementById: (id) => nodes[id], querySelector: () => null } });
const activeTitle = () => body.innerHTML.match(/<details class="aio-glossary-item" open><summary[^>]*><span class="aio-glossary-term">([^<]*)<\/span>/)?.[1]
  ?.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'") ?? null;
const checks = glossary.map(({ term }) => {
  glossaryModal.open(term);
  return { requested: term, opened: activeTitle() };
});
const queries = ['ROIC', 'WACC', 'ROIC/WACC', 'ROIC WACC', 'P/E', 'PER', 'EPS', 'HY', 'OAS', '하이일드 스프레드', 'RSI', 'RRG', 'CPI', 'PCE', '분배일', '신용융자', 'Yield Curve', '공포·탐욕', 'HBM', 'HBM이 뭐야', '베타', '거래량', 'bp', 'qzxv'];
const queryRuns = queries.map((query) => ({ query, results: matchTerms(query, glossary, 10).map((entry) => ({ title: entry.term,
  strength: matchStrength(query, [entry.term, ...String(entry.alias || '').split(/\s{2,}|,/)]) })) }));

let calls = 0;
const transientRoot = { fetch: async () => { calls += 1; return new Response('{}', { status: 503 }); } };
const failed = await loadKnowledgeSearch(transientRoot);
const following = await loadKnowledgeSearch(transientRoot);
assert.deepEqual([calls, failed.failed, following.failed, failed.index.entries.length, following.index.entries.length], [1, false, false, 0, 0]);

const report = { revision, glossarySha256: digest(glossarySource), counts, glossaryGroups: Object.fromEntries([...new Set(entries.map((entry) => entry.group))]
  .map((group) => [group, entries.filter((entry) => entry.group === group).length])), canonicalDefinitions: CONCEPT_CORE.length,
  registeredConcepts: new Set(entries.map((entry) => entry.conceptId).filter(Boolean)).size, termMarks,
  exactModalTargetConflicts: checks.filter(({ requested, opened }) => requested !== opened), queryRuns,
  commandIndexFailure: { calls, firstFailed: failed.failed, nextFailed: following.failed, indexedAfter: following.index.entries.length }, entries };
writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({ counts, termMarks: termMarks.length, unavailableMarks: termMarks.filter((row) => !row.afterFull).length, modalConflicts: report.exactModalTargetConflicts.length, output }));
