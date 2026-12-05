import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [root, workspace, output] = process.argv.slice(2);
const load = (base, path) => import(pathToFileURL(resolve(base, path)).href);
const cardPath = 'src/ui/components/screener-ai-conditions.js';
const [screen, cards, drafts, rules, reads, storage, tools, engine, contract, shared] = await Promise.all([
  load(root, 'src/ai/context/screener-query.js'),
  load(root, cardPath),
  load(workspace, cardPath),
  load(root, 'src/domain/screener/condition-text-parser.js'),
  load(root, 'src/domain/screener/condition-read.js'),
  load(root, 'src/storage/screener-runs.js'),
  load(root, 'src/ai/tools/market-tools.js'),
  load(root, 'src/domain/screener/screen-engine.js'),
  load(root, 'src/data/contracts/screener.js'),
  load(root, 'src/data/shared-artifacts.js')
]);
const checks = {};
const cases = {};
const asOf = '2026-12-02';
const now = Date.parse('2026-12-03T01:10:00Z');
const sample = (sym, overrides = {}) => ({
  sym, symbol: sym, name: sym + ' specimen', market: 'US', sector: 'Technology', index: 'SP500',
  membership: ['NASDAQ100'], rank: 70, screenStatus: 'passed', rsi: 49, pe: 12,
  ret3m: 12, ret1m: 5, factorSessionDate: asOf, ...overrides
});
const universe = [
  sample('ALFA', { pe: 20, rsi: 30, revGrowth: 20, newsMemo: 'Verified specimen headline', newsMemoVerified: true }),
  sample('BRAV', { pe: 12, rsi: 71, revGrowth: 15, newsMemo: 'Unverified specimen headline' }),
  sample('CHAR', { pe: 16, rsi: 50, sector: 'Energy', index: 'SP400', membership: [] }),
  sample('DELT', { pe: null, rsi: null, revGrowth: 25 }),
  sample('005930.KS', { market: 'KR', sector: '반도체', index: 'KOSPI', membership: [], rsi: 28, pe: 13 }),
  sample('8035.T', { market: 'INTL', sector: 'Technology', index: null, membership: [] })
];
const ids = (result) => result.rows.map((item) => item.sym);
const run = (spec, options = {}) => screen.runScreen(spec, { rows: universe, ...options });
const descriptions = [
  { id: 'answer-priority', query: 'RSI 40 이하 종목 찾아줘', answer: '의견의 이유\n스크리너 조건: PER 10 이하.\n다른 단락', source: { text: 'PER 10 이하', from: 'answer' } },
  { id: 'question-fallback', query: 'RSI 40 이하 종목 찾아줘', answer: '비교할 종목입니다.', source: { text: 'RSI 40 이하 종목 찾아줘', from: 'question' } },
  { id: 'no-screen', query: '오늘 달러가 왜 올랐지?', answer: '달러 설명입니다.', source: null },
  { id: 'negative-mention', query: '오늘 달러가 왜 올랐지?', answer: '사용할 수 없는 스크리너 조건: RSI 30 이하\n여기서는 적용하지 않습니다.' },
  { id: 'multiple-lines', query: '종목 찾아줘', answer: '이전 스크리너 조건: PER 30 이하\n수정 스크리너 조건: PER 10 이하' },
  { id: 'other-market', query: '한국 종목 찾아줘', answer: '스크리너 조건: 한국 RSI 45 이하' },
  { id: 'unsupported', query: '종목 찾아줘', answer: '스크리너 조건: PER 20 이상' },
  { id: 'unknown-comparator', query: '종목 찾아줘', answer: '스크리너 조건: 거래량 2배 초과' },
  { id: 'blank-marker', query: '다음 이벤트는?', answer: '스크리너 조건:\nRSI 30 이하라는 예입니다.' }
];
checks.cardProjection = descriptions.map((item) => {
  const source = cards.conditionSource({ question: item.query, answer: item.answer });
  if (Object.hasOwn(item, 'source')) assert.deepEqual(source, item.source, item.id);
  assert.deepEqual(drafts.conditionSource({ question: item.query, answer: item.answer }), source, item.id);
  const raw = source ? rules.parseConditionText(source.text) : null;
  const display = source ? cards.describeParsed(raw) : null;
  return { ...item, source, raw, display, workingTreeShowsCard: source ? drafts.showsCard(display, item.query) : false };
});
const projections = Object.fromEntries(checks.cardProjection.map((item) => [item.id, item]));
cases.negatedOrOldLineCanBecomeAction = {
  observed: [projections['negative-mention'], projections['multiple-lines'], projections['blank-marker']].map(({ id, source, display, workingTreeShowsCard }) => ({ id, source, display, workingTreeShowsCard })),
  reproduced: projections['negative-mention'].display?.conditions[0]?.id === 'rsi-max' && projections['multiple-lines'].display?.conditions[0]?.value === 30
};
cases.cardDropsUnknownMeaning = {
  observed: [projections['other-market'], projections['unknown-comparator']].map(({ id, raw, display }) => ({ id, raw, display })),
  reproduced: projections['other-market'].raw?.unknown.includes('한국') && projections['unknown-comparator'].raw?.unknown.includes('초과') && !Object.hasOwn(projections['unknown-comparator'].display, 'unknown')
};
const conditionScope = { market: 'US', sizes: ['LARGE', 'LARGE', 'wrong'], symbols: [' alfa ', 'ALFA', '  '], index: ' nasdaq100 ', sort: 'bogus', order: 'broken', limit: 75 };
const normalized = screen.normalizeScreenSpec(conditionScope);
assert.deepEqual(normalized, { market: 'US', sizes: ['LARGE'], symbols: ['ALFA'], index: 'nasdaq100', sector: null, theme: null, sort: 'marketCap', order: 'desc', conditions: [], limit: 12 });
const named = run({ symbols: ['005930.ks', 'unregistered'], market: 'US', sector: 'missing', index: 'missing', sizes: ['SMALL'] },
  { live: { '005930.KS': { price: 70_000, observedAt: '2026-12-02T06:30:00Z' } } });
assert.deepEqual(ids(named), ['005930.KS']);
assert.deepEqual(named.missing, ['UNREGISTERED']);
assert.equal(named.rows[0].currency, 'KRW');
const namedText = screen.formatScreenResult(named);
assert.match(namedText, /₩70,000/);
assert.match(namedText, /2026-12-02T06:30:00Z/);
const sorted = run({ sector: 'technology', index: 'nasdaq100', sort: 'pe', order: 'asc', limit: 2 });
assert.deepEqual(ids(sorted), ['BRAV', 'ALFA']);
assert.equal(sorted.totalMatched, 3);
assert.match(screen.formatScreenResult(sorted), /Verified specimen headline/);
assert.doesNotMatch(screen.formatScreenResult(sorted), /Unverified specimen headline/);
const themed = run({ market: 'KR', theme: '반도체 장비' }, { aliases: { 반도체장비: ['005930.ks', '8035.t'] } });
assert.deepEqual(ids(themed), ['005930.KS']);
const noCap = run({ market: 'KR', sizes: ['SMALL'] });
assert.equal(noCap.sizeUnknown, 1);
assert.match(screen.screenZeroReason(noCap), /시가총액 자료가 없어/);
for (const field of ['sector', 'theme', 'index']) assert.equal(run({ [field]: 'absent' }).matched, false);
const zeroReasons = [
  run({ conditions: [{ id: 'fcf-margin-min', value: 10 }] }),
  run({ conditions: [{ id: 'pe-max', value: 1 }] }),
  run({ conditions: [{ id: 'pe-max', value: 12 }, { id: 'rsi-max', value: 30 }] }),
  run({ symbols: ['not-in-universe'] }),
  noCap
].map((result) => screen.screenZeroReason(result));
assert.match(zeroReasons[0], /자료 없음/);
assert.match(zeroReasons[1], /통과 0/);
assert.match(zeroReasons[2], /함께 만족하는 종목은 없습니다/);
assert.match(zeroReasons[3], /지정 종목.*0개/);
checks.structuredScreen = { normalized, named: { ids: ids(named), missing: named.missing, text: namedText }, theme: ids(themed), sort: { ids: ids(sorted), total: sorted.totalMatched }, zeroReasons };

const qualifier = screen.readScreenSentence('한국 반도체 대형주 RSI 45 이하 종목 찾아줘');
assert.deepEqual([qualifier.market, qualifier.sector, qualifier.sizes, qualifier.conditions[0]], ['KR', '반도체', ['MEGA', 'LARGE'], { id: 'rsi-max', value: 45 }]);
assert.equal(screen.readScreenSentence('조건 없는 잡담입니다'), null);
const unsupported = 'PER 10 이하 또는 RSI 30 이하 종목 찾아줘';
const noScope = screen.readScreenSentence(unsupported);
const context = screen.buildScreenerAiContext(unsupported, [], { rows: universe, rankAsOf: asOf });
cases.unsupportedBecomesBroadSample = {
  observed: { parsed: rules.parseConditionText(unsupported), screenSpec: noScope, fallback: context.result?.mode, rows: context.result?.rows.map((row) => row.sym) },
  reproduced: noScope === null && context.result?.mode === 'diversified-recommendation'
};
assert.equal(screen.buildScreenerAiContext('RSI 30 이하 종목 찾아줘', [], { rows: universe }).result, null);
const broad = Array.from({ length: 26 }, (_, index) => sample('S' + index, { sector: `Sector ${index % 9}`, rank: index, market: 'US' }));
const first = screen.buildDiversifiedRecommendationRows(broad, {}, { sampleDay: asOf, recentTickers: ['S0'] });
const reverse = screen.buildDiversifiedRecommendationRows([...broad].reverse().map((row) => ({ ...row, rank: 100 - row.rank })), {}, { sampleDay: asOf, recentTickers: ['S0'] });
assert.deepEqual(first.rows.map((row) => row.sym), reverse.rows.map((row) => row.sym));
assert.equal(first.recentSuppressed, 1);
assert.equal(first.rows.some((row) => row.sym === 'S0'), false);
assert.deepEqual(screen.extractRecentRecommendationTickers([{ content: 'ALFA, 005930.KS, SPECULATIVE' }], { rows: universe }), ['ALFA', '005930.KS']);
checks.broadSample = { source: 'fixture', fixedDay: asOf, sample: first.rows.map((row) => row.sym), excludedRecent: first.recentSuppressed, sentence: qualifier };
const readingStates = ['CURRENT', 'DELAYED', 'INFERRED', 'STALE', 'LAST_GOOD', 'CONFLICT', 'MISSING', 'BLOCKED_RIGHTS', 'UNSUPPORTED'];
const conditionRead = reads.conditionReader({ forwardPe: () => 25, cashMetrics: (symbol) => symbol === 'ALFA' ? { fcfMargin: 14, capexIntensity: 0 } : null });
checks.conditionReading = Object.fromEntries(readingStates.map((status) => {
  const r = sample('ALFA', { fieldReadiness: { fields: { 'valuation.pe': { status }, 'price.rsi14': { status } } } });
  const pe = conditionRead(r, 'pe');
  const rsi = conditionRead(r, 'rsi');
  assert.equal(pe, ['CURRENT', 'DELAYED', 'INFERRED', 'STALE', 'LAST_GOOD'].includes(status) ? 12 : null, status);
  assert.equal(rsi, ['CURRENT', 'DELAYED', 'INFERRED'].includes(status) ? 49 : null, status);
  return [status, { pe, rsi }];
}));
assert.equal(conditionRead(sample('ALFA'), 'capexIntensity'), 0);
assert.equal(conditionRead(sample('BRAV'), 'capexIntensity'), null);
assert.equal(conditionRead(sample('ALFA'), 'fwdPe'), 25);
const staleRoe = sample('STALE', { roe: 22, fieldReadiness: { fields: { 'quality.roe': { status: 'STALE', value: 22 } } } });
assert.equal(conditionRead(staleRoe, 'roe'), 22);
checks.conditionReading.separateSource = { forwardPe: 25, knownZeroCapex: 0, missingCapex: null };

const tool = tools.MARKET_TOOLS.find((item) => item.name === 'screen');
const today = { now, root: { _aioGetCanonicalScreenerRows: () => universe, AIO: { screenerFactorAsOf: () => asOf } } };
const cold = await tool.run({ conditions: [{ id: 'fcf-margin-min', value: 10 }] }, today);
const emptyCash = await tool.run({ conditions: [{ id: 'fcf-margin-min', value: 10 }] }, { ...today, root: { ...today.root, _aioScreenerCash: { map: new Map() } } });
const warm = await tool.run({ conditions: [{ id: 'fcf-margin-min', value: 10 }] },
  { ...today, root: { ...today.root, _aioScreenerCash: { map: new Map([['ALFA', { fcfMargin: 12 }], ['BRAV', { fcfMargin: 5 }]]) } } });
assert.match(cold.text, /적용하지 못한 조건.*fcf-margin-min/);
assert.equal(cold.entities.length, 5);
assert.ok(cold.entities.includes('8035.T'));
assert.match(emptyCash.text, /자료 없음/);
assert.deepEqual(emptyCash.entities, []);
assert.deepEqual(warm.entities, ['ALFA']);
checks.toolCash = { cold, emptyCash, warm };
checks.listAndPopulation = { usListIncludes: '8035.T', declaredListing: 'INTL', aiRowMarket: run({ symbols: ['8035.T'] }).rows[0].market };
const missingBasis = await tool.run({ market: 'KR', conditions: [{ id: 'pe-max', value: 1 }] }, {
  now, root: { _aioGetCanonicalScreenerRows: () => [sample('005930.KS', { market: 'KR', pe: 20, factorSessionDate: '2026-12-01' }), sample('ALFA', { factorSessionDate: '2026-12-02' })] }
});
cases.toolFallbackUsesOtherMarketDay = {
  observed: { asOf: missingBasis.asOf, entities: missingBasis.entities, krBasis: '2026-12-01', usBasis: '2026-12-02' },
  reproduced: missingBasis.asOf === '팩터 2026-12-02 종가' && missingBasis.entities.length === 0
};
assert.equal((await tool.run({}, { now, root: {} })).error, '종목 DB를 읽을 수 없습니다.');
assert.equal((await tool.run({}, { ...today, root: { _aioGetCanonicalScreenerRows: () => [sample('ALFA', { factorSessionDate: null })] } })).error, '종목 DB의 기준일을 확인하지 못했습니다.');

const requestLog = [];
let finishResponse;
let reply = new Promise((resolve) => { finishResponse = resolve; });
const artifact = { key: 'fixtureMetrics', url: 'https://fixture.invalid/consensus.json', schemas: ['fixture.v1'], maxAgeMs: 60_000 };
const artifactRoot = { fetch: async (url) => { requestLog.push(String(url)); return reply; } };
const readArtifact = (clock) => shared.refreshSharedArtifact(artifactRoot, { ...artifact, ...(clock == null ? {} : { now: clock }) });
const delivery = (generation, amount, schemaVersion = 'fixture.v1') => new Response(
  JSON.stringify({ schemaVersion, generatedAt: generation, rows: { ALFA: { amount } } }), { status: 200 }
);
assert.equal(shared.sharedArtifactState(artifactRoot, artifact.key), 'loading');
const loading = readArtifact();
const joined = readArtifact();
assert.equal(loading, joined);
finishResponse(new Response(null, { status: 503 }));
assert.deepEqual(await loading, { payload: null, changed: false });
assert.equal(shared.sharedArtifactState(artifactRoot, artifact.key), 'failed');
assert.equal(requestLog.length, 1);
const lastFailure = artifactRoot.__aioSharedArtifacts[artifact.key].failedAt;
await readArtifact(lastFailure + 59_999);
assert.equal(requestLog.length, 1);
reply = delivery('2026-12-03T01:10:00Z', 1);
const recoveredArtifact = await readArtifact(lastFailure + 60_000);
assert.equal(requestLog.length, 2);
assert.equal(recoveredArtifact.changed, true);
assert.equal(shared.sharedArtifactState(artifactRoot, artifact.key), 'ready');
const lastGood = artifactRoot.__aioSharedArtifacts[artifact.key].loadedAt;
await readArtifact(lastGood + 60_000);
assert.equal(requestLog.length, 2);
reply = delivery('2026-12-03T01:00:00Z', 0);
const rejectedOld = await readArtifact(lastGood + 60_001);
assert.equal(requestLog.length, 3);
assert.equal(rejectedOld.changed, false);
assert.equal(rejectedOld.payload.rows.ALFA.amount, 1);
assert.equal(shared.sharedArtifactState(artifactRoot, artifact.key), 'ready');
const rejectionTime = artifactRoot.__aioSharedArtifacts[artifact.key].failedAt;
reply = delivery('2026-12-03T01:20:00Z', 2, 'unexpected.v2');
const rejectedSchema = await readArtifact(rejectionTime + 60_001);
assert.equal(rejectedSchema.payload.rows.ALFA.amount, 1);
assert.equal(requestLog.length, 4);
const retryTime = artifactRoot.__aioSharedArtifacts[artifact.key].failedAt;
artifactRoot._serverDataMeta = { generatedAt: '2026-12-03T01:20:00Z' };
reply = delivery('2026-12-03T01:20:00Z', 2);
const replaced = await readArtifact(retryTime + 60_001);
assert.equal(replaced.payload.rows.ALFA.amount, 2);
assert.equal(replaced.changed, true);
checks.sharedSourceRecovery = { initial503Joined: true, before60SecondsReads: 1, recoveredAt60Seconds: recoveredArtifact.payload.rows.ALFA.amount,
  staleCopyRejected: rejectedOld.payload.rows.ALFA.amount, unknownSchemaRejected: rejectedSchema.payload.rows.ALFA.amount,
  newGenerationAccepted: replaced.payload.rows.ALFA.amount, transportReads: requestLog.length };

const requests = [];
const fakeIndexedDb = { open: () => { const request = {}; requests.push(request); return request; } };
const simulated = storage.createScreenerRunArchive({ indexedDB: fakeIndexedDb });
const blocked = simulated.get('record');
const blockedAssertion = assert.rejects(blocked, /SCREEN_ARCHIVE_BLOCKED/);
requests[0].onblocked();
await blockedAssertion;
let lateClosed = 0;
requests[0].result = { close: () => { lateClosed += 1; } };
requests[0].onsuccess();
assert.equal(lateClosed, 1);
const fail = simulated.list();
const failAssertion = assert.rejects(fail, /open failed/);
requests[1].error = new Error('open failed');
requests[1].onerror();
await failAssertion;
const failedTransaction = simulated.remove('record');
const failedTransactionAssertion = assert.rejects(failedTransaction, /simulated quota/);
const txn = { objectStore: () => ({ delete: () => {} }), error: new Error('simulated quota') };
requests[2].result = { transaction: () => txn };
requests[2].onsuccess();
for (let tick = 0; tick < 5 && !txn.onabort; tick += 1) await Promise.resolve();
txn.onabort();
await failedTransactionAssertion;
checks.storageCallbackFixtures = { browserDouble: true, openAttempts: requests.length, lateConnectionClosed: lateClosed, blockedCanRetry: true, transactionErrorPropagated: true };

const leaves = [
  { field: 'price.rsi14', rowKey: 'rsi' },
  { field: 'price.ret3m', rowKey: 'ret3m' },
  { field: 'quality.roe', rowKey: 'roe' }
];
const shapes = {
  conjunction: ['and', 0, 1, 2],
  disjunction: ['or', 0, 1, 2],
  notConjunction: ['not', ['and', 0, 1, 2]],
  notDisjunction: ['not', ['or', 0, 1, 2]],
  notConjunctionWithDisjunction: ['not', ['and', 0, ['or', 1, 2]]],
  notDisjunctionWithConjunction: ['not', ['or', 0, ['and', 1, 2]]],
  conjunctionWithNot: ['and', ['not', ['and', 0, 1]], 2],
  disjunctionWithNot: ['or', ['not', ['or', 0, 1]], 2],
  doubleNotWithGroup: ['not', ['not', ['and', 0, 1, 2]]],
  nestedNot: ['not', ['and', ['not', ['or', 0, 1]], 2]]
};
const policies = ['unknown', 'reject', 'pass'];
const observations = [null, 5, 15];
const triples = (options) => options.flatMap((first) => options.flatMap((second) => options.map((third) => [first, second, third])));
function makeAst(shape, selected) {
  if (typeof shape === 'number') return { type: 'range', field: leaves[shape].field, min: 10, nullPolicy: selected[shape] };
  const [type, ...children] = shape;
  return type === 'not' ? { type, child: makeAst(children[0], selected) } : { type, children: children.map((child) => makeAst(child, selected)) };
}
// The reference design pushes NOT to the leaves. An explicit missing-data policy keeps its leaf outcome;
// otherwise ordinary negation and three-valued min/max apply. It does not call the engine or inspect its outcome.
function proposed(shape, values, selected, isNegated = false) {
  if (typeof shape === 'number') {
    if (values[shape] === null) return { reject: -1, unknown: 0, pass: 1 }[selected[shape]];
    return (values[shape] >= 10 ? 1 : -1) * (isNegated ? -1 : 1);
  }
  const [operator, ...children] = shape;
  if (operator === 'not') return proposed(children[0], values, selected, !isNegated);
  const combine = (operator === 'and') !== isNegated ? Math.min : Math.max;
  return combine(...children.map((child) => proposed(child, values, selected, isNegated)));
}
const names = { '-1': 'fail', 0: 'unknown', 1: 'pass' };
checks.logicalBoundary = Object.entries(shapes).map(([id, shape]) => {
  const differences = [];
  let controlDifferences = 0;
  let total = 0;
  let controls = 0;
  for (const selected of triples(policies)) {
    const compiled = engine.compileScreenDefinition(contract.createScreenDefinition({ screenId: id, filtersAST: makeAst(shape, selected) }));
    for (const values of triples(observations)) {
      const target = Object.fromEntries(leaves.map(({ rowKey }, index) => [rowKey, values[index]]));
      const actual = compiled.evaluate(target).state;
      const expected = names[proposed(shape, values, selected)];
      const control = values.every((value, index) => value !== null || selected[index] === 'unknown');
      total += 1;
      if (control) controls += 1;
      if (actual !== expected) {
        if (control) controlDifferences += 1;
        differences.push({ values, policies: selected, expected, actual });
      }
    }
  }
  assert.equal(controlDifferences, 0, id);
  return { id, total, controls, controlDifferences, differences: differences.length, witnesses: differences.slice(0, 4) };
});

const sha256 = (base) => createHash('sha256').update(readFileSync(resolve(base, cardPath))).digest('hex');
writeFileSync(output, JSON.stringify({ sourceRevision: 'e4a17715db36dc9db2528dcdc3b3509af013ee09',
  cardFileSha256: { pinned: sha256(root), workingTree: sha256(workspace) }, checks, cases }, null, 2) + '\n');

