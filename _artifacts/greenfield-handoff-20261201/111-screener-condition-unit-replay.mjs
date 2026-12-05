import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [root, output] = process.argv.slice(2);
const load = (path) => import(pathToFileURL(resolve(root, path)).href);
const [c, e, u, p, m, s, a, f, o] = await Promise.all([
  load('src/data/contracts/screener.js'),
  load('src/domain/screener/screen-engine.js'),
  load('src/domain/screener/custom-conditions.js'),
  load('src/domain/screener/condition-text-parser.js'),
  load('src/ui/pages/screener/model.js'),
  load('src/domain/screener/saved-screens.js'),
  load('src/storage/screener-runs.js'),
  load('src/ui/pages/screener/filters.js'),
  load('src/data/orchestrators/screener.js')
]);
const checks = {};
const findings = {};
const field = 'price.ret3m';
const range = (options = {}) => ({ type: 'range', field, min: 10, ...options });
const not = (child) => ({ type: 'not', child });
const group = (type, ...children) => ({ type, children });
const def = (filtersAST, other = {}) => c.createScreenDefinition({ screenId: 'audit-condition', filtersAST, ...other });
const row = (sym, ret3m, rank, other = {}) => ({ sym, ret3m, rank, ...other });
const clock = '2026-12-03T01:10:00Z';
const runInput = (definition, rows, other = {}) => ({ definition, rows, snapshotId: 'audit-snapshot', startedAt: clock, completedAt: clock, ...other });
const execute = (definition, rows, other) => e.runScreen(runInput(definition, rows, other));
const evaluate = (node, value, extra) => e.compileScreenDefinition(def(node)).evaluate(row('A', value, 50, extra)).state;
const read = (data, key) => data[key] ?? null;

const logic = [];
const tri = { pass: 20, unknown: null, fail: 0 };
const left = range();
const right = range({ field: 'price.rsi14' });
for (const [leftState, ret3m] of Object.entries(tri)) {
  for (const [rightState, rsi] of Object.entries(tri)) {
    const states = [leftState, rightState];
    const and = states.includes('fail') ? 'fail' : states.includes('unknown') ? 'unknown' : 'pass';
    const or = states.includes('pass') ? 'pass' : states.includes('unknown') ? 'unknown' : 'fail';
    assert.equal(evaluate(group('and', left, right), ret3m, { rsi }), and);
    assert.equal(evaluate(group('or', left, right), ret3m, { rsi }), or);
    logic.push({ states, and, or });
  }
}
assert.deepEqual([evaluate(group('and'), 1), evaluate(group('or'), 1)], ['pass', 'unknown']);
assert.deepEqual([evaluate(not(left), 20), evaluate(not(left), 0), evaluate(not(left), null)], ['fail', 'pass', 'unknown']);
assert.deepEqual([evaluate(range({ max: 20 }), 10), evaluate(range({ max: 20 }), 20)], ['pass', 'pass']);
assert.deepEqual([evaluate(range({ max: 20, inclusive: false }), 10), evaluate(range({ max: 20, inclusive: false }), 20)], ['fail', 'fail']);
assert.equal(evaluate({ type: 'exists', field }, 0), 'pass');
assert.equal(evaluate({ type: 'enum', field: 'identity.market', values: ['US'] }, 0, { market: 'KR' }), 'fail');
checks.booleanAndBounds = { combinations: logic, emptyGroups: ['pass', 'unknown'], strictBoundaries: ['fail', 'fail'] };

const missing = {};
for (const nullPolicy of ['unknown', 'reject', 'pass']) {
  const leaf = range({ nullPolicy });
  const target = row('A', null, 50);
  const direct = e.explainAdmission(def(not(leaf)), target);
  const and = e.explainAdmission(def(not(group('and', leaf))), target);
  const or = e.explainAdmission(def(not(group('or', leaf))), target);
  missing[nullPolicy] = { direct: direct.state, singletonAnd: and.state, singletonOr: or.state, tracePass: direct.conditions[0].pass };
}
assert.deepEqual(missing.unknown, { direct: 'unknown', singletonAnd: 'unknown', singletonOr: 'unknown', tracePass: null });
assert.equal(missing.reject.direct, 'rejected');
assert.equal(missing.pass.direct, 'passed');
findings.groupedMissingPolicy = { observation: missing, reproduced: ['reject', 'pass'].every((key) => missing[key].direct !== missing[key].singletonAnd && missing[key].direct !== missing[key].singletonOr) };
findings.missingTrace = { observation: missing, reproduced: missing.reject.tracePass === true && missing.pass.tracePass === false };

const readiness = {};
for (const status of c.FIELD_STATUS) {
  const allowed = ['CURRENT', 'DELAYED', 'INFERRED'].includes(status);
  const target = row(status, 11, 50, { fieldReadiness: { fields: { [field]: { value: 11, status } } } });
  const definition = def(range(), { requiredFields: [field, field] });
  const admission = e.explainAdmission(definition, target);
  const summary = e.summarizeScreenReadiness([target], [field, field]);
  assert.equal(admission.state, allowed ? 'passed' : 'unknown');
  assert.equal(summary.eligibleCount, allowed ? 1 : 0);
  assert.deepEqual(admission.missingFields, allowed ? [] : [field]);
  readiness[status] = { state: admission.state, eligible: summary.eligibleCount === 1 };
}
checks.readiness = readiness;
const classifyBase = { value: 11, observedAt: '2026-12-03T01:00:00Z', now: Date.parse(clock), freshnessBudgetMs: 600_000, sourceKind: 'T1_OFFICIAL', rights: 'VERIFIED' };
const weekend = Date.parse('2026-11-29T05:00:00Z');
const classification = [
  ['official-at-TTL', {}, 'CURRENT'],
  ['delay-tier-even-when-verified', { sourceKind: 'T3_PUBLIC_DELAYED' }, 'DELAYED'],
  ['unsupported-before-rights-and-conflict', { supported: false, rights: 'UNKNOWN', conflict: true }, 'UNSUPPORTED'],
  ['unknown-rights-before-conflict', { rights: 'UNKNOWN', conflict: true }, 'BLOCKED_RIGHTS'],
  ['public-review-within-budget', { rights: 'REVIEW_REQUIRED', sourceKind: 'T3_PUBLIC_DELAYED' }, 'DELAYED'],
  ['licensed-review-within-budget', { rights: 'REVIEW_REQUIRED', sourceKind: 'T2_LICENSED' }, 'BLOCKED_RIGHTS'],
  ['explicit-conflict-before-value', { conflict: true, value: null }, 'CONFLICT'],
  ['numeric-zero-present', { value: 0 }, 'CURRENT'],
  ['non-finite-value', { value: Infinity }, 'MISSING'],
  ['invalid-observation-clock', { observedAt: 'invalid' }, 'STALE'],
  ['future-session-observation', { observedAt: '2026-12-03T01:11:00Z', cadence: 'session/eod' }, 'STALE'],
  ['future-reference-without-TTL', { observedAt: '2026-12-04T00:00:00Z', cadence: 'reference', freshnessBudgetMs: null }, 'CURRENT'],
  ['TTL-exceeded-by-1ms', { observedAt: '2026-12-03T00:59:59.999Z' }, 'STALE'],
  ['aged-retained-for-display', { observedAt: '2026-12-03T00:59:59.999Z', lastGood: true }, 'LAST_GOOD'],
  ['negative-TTL', { freshnessBudgetMs: -1 }, 'STALE'],
  ['friday-close-usable-sunday', { observedAt: '2026-11-27T18:00:00Z', now: weekend, cadence: 'session/eod', market: 'US' }, 'CURRENT'],
  ['previous-US-session-on-sunday', { observedAt: '2026-11-25T21:00:00Z', now: weekend, cadence: 'session/eod', market: 'US' }, 'STALE'],
  ['KR-session-compared-in-KST', { observedAt: '2026-12-02T06:30:00Z', cadence: 'session/eod', market: 'KR' }, 'CURRENT'],
  ['same-KR-timestamp-in-Tokyo', { observedAt: '2026-12-02T06:30:00Z', cadence: 'session/eod', market: 'INTL', timeZone: 'Asia/Tokyo' }, 'CURRENT'],
  ['international-without-zone', { observedAt: '2026-12-02T06:30:00Z', cadence: 'session/eod', market: 'INTL' }, 'STALE']
];
checks.fieldStatusProduction = classification.map(([id, input, expected]) => {
  const actual = c.classifyFieldStatus({ ...classifyBase, ...input });
  assert.equal(actual, expected, id);
  const fixture = input.value === Infinity ? { ...input, value: 'Number.POSITIVE_INFINITY' } : input;
  return { id, input: fixture, expected, actual };
});
checks.purposeProjections = Object.fromEntries(c.FIELD_STATUS.map((status) => {
  const fixture = row(status, 11, 50, { price: 123, priceObservedAt: '2026-12-03T01:00:00Z',
    fieldReadiness: { fields: { [field]: { value: 11, status }, 'price.close': { status: 'STALE' } } } });
  const display = ['CURRENT', 'DELAYED', 'INFERRED', 'STALE', 'LAST_GOOD', 'CONFLICT'].includes(status) ? 11 : null;
  const calculation = ['CURRENT', 'DELAYED', 'INFERRED'].includes(status) ? 11 : null;
  assert.equal(c.fieldValueForPurpose(fixture, field), display);
  assert.equal(c.readRowNumber(fixture, 'ret3m'), display);
  assert.equal(c.readRowNumber(fixture, 'ret3m', 'calculation'), calculation);
  assert.equal(c.calculationRow(fixture).ret3m, calculation);
  assert.deepEqual(c.readLiveQuotePrice(fixture), { price: 123, observedAt: '2026-12-03T01:00:00Z' });
  return [status, { display, calculation }];
}));
const projected = c.buildFieldReadiness({
  sym: 'TEST', symbol: 'TEST', market: 'US', name: 'Fixture', ret3m: 11, price: 123, roe: 15,
  observedAt: '2026-12-02T21:00:00Z', priceObservedAt: '2026-12-03T01:00:00Z',
  _fundamentalObservedAt: '2026-11-01T16:00:00Z', _fundamentalFiledAt: '2026-11-01T16:01:00Z',
  _fundamentalFetchedAt: '2026-11-01T16:02:00Z', _fundamentalSource: 'fixture-filing'
}, { now: Date.parse(clock), revisionId: 'fixture', sourceKind: 'T1_OFFICIAL',
  supportedFields: new Set([field, 'price.close', 'quality.roe']),
  rightsByField: new Map([[field, 'VERIFIED'], ['price.close', 'VERIFIED'], ['quality.roe', 'VERIFIED']]) });
const roe = projected.fields['quality.roe'];
assert.equal(projected.fields[field].observedAt, '2026-12-02T21:00:00.000Z');
assert.equal(projected.fields['price.close'].observedAt, '2026-12-03T01:00:00.000Z');
assert.equal(roe.sourceId, 'fixture-filing');
assert.equal(roe.filedAt, '2026-11-01T16:01:00.000Z');
assert.equal(roe.fetchedAt, '2026-11-01T16:02:00.000Z');
assert.deepEqual(projected.coverage, c.summarizeFieldReadiness(projected.fields));
assert.equal(projected.coverage.counts.UNSUPPORTED, projected.coverage.total - 3);
checks.fieldLineageProjection = { fields: [projected.fields[field], projected.fields['price.close'], roe], coverage: projected.coverage };

const strictDef = def({ type: 'range', field: 'price.rsi14', max: 30, inclusive: false });
const strictRow = row('BOUNDARY', 12, 50, { rsi: 30 });
const strictMargins = m.conditionMargins(strictDef, strictRow);
const strictText = m.conditionMarginText(strictMargins);
const strictChip = f.screenConditions(strictDef)[0].text;
assert.equal(e.explainAdmission(strictDef, strictRow).state, 'rejected');
findings.strictReasonText = { observation: { detail: strictText, chip: strictChip }, reproduced: /못 넘은 조건.*30 이하/.test(strictText) && strictChip.includes('30 이하') };
const typed = def({ type: 'range', field: 'identity.name', min: 1 });
const typedValidation = c.validateScreenDefinition(typed);
findings.invalidOperatorField = { observation: { validation: typedValidation, result: typedValidation.ok ? e.compileScreenDefinition(typed).evaluate({ name: 'Example' }) : null }, reproduced: typedValidation.ok };
const duplicate = def(group('and'), { ranking: { fields: ['rank', 'rank', 'score'], direction: 'desc' } });
const duplicateAccepted = c.validateScreenDefinition(duplicate).ok;
const explained = duplicateAccepted ? execute(duplicate, [row('D', 1, 90, { score: 0 })]).passed[0].rankExplanation : null;
findings.invisibleDuplicateWeight = { observation: duplicateAccepted ? { total: explained.totalScore, contributions: explained.contributions } : null, reproduced: explained?.totalScore === 60 && Object.keys(explained.contributions).length === 2 };
const coverageRows = [row('READY', 12, 50, { fieldReadiness: { fields: { [field]: { value: 12, status: 'CURRENT' } } } }), row('MISSING', null, 50)];
const coverageRuns = [0, 0.8].map((minCoverage) => {
  const result = execute(def(range(), { minCoverage, requiredFields: [field] }), coverageRows);
  return { minCoverage, hash: result.run.definitionHash, status: result.run.status, coverage: result.readiness.coveragePct, passed: result.run.passed, unavailable: result.run.unavailable };
});
findings.dormantMinCoverage = { observation: coverageRuns, reproduced: coverageRuns[0].hash !== coverageRuns[1].hash && coverageRuns.every((x) => x.status === 'partial' && x.coverage === 50 && x.passed === 1 && x.unavailable === 1) };
assert.equal(c.validateScreenDefinition(def(range({ min: 20, max: 10 }))).ok, false);
assert.throws(() => e.compileScreenDefinition({ ...def(range()), name: 'tampered' }), /SCREEN_DEFINITION_INVALID/);
let deep = range();
for (let index = 0; index < 40; index += 1) deep = not(deep);
assert.throws(() => def(deep), /SCREEN_DEFINITION_INVALID/);
const shared = range();
assert.throws(() => def(group('and', shared, shared)), /SCREEN_DEFINITION_INVALID/);
checks.definitionRejections = ['inverted-bounds', 'mutated-hash', 'deep-AST', 'shared-node'];

const stimulus = {
  'ma-short': [{ pctSma5: 1, pctSma10: 2, pctSma20: 3 }, { pctSma5: 1, pctSma10: 1, pctSma20: 3 }],
  'ma-long': [{ pctSma50: 1, pctSma200: 3 }, { pctSma50: 0, pctSma200: 3 }],
  'new-high': [{ pctFromCloseHigh52w: 0 }, { pctFromCloseHigh52w: -0.01 }],
  'near-high': [{ pctFrom52wHigh: -5 }, { pctFrom52wHigh: -5.01 }],
  vcp: [{ vcpStage: 'near_pivot', vcpShrinking: true }, { vcpStage: 'near_pivot', vcpShrinking: false }],
  'vcp-breakout': [{ vcpStage: 'breakout' }, { vcpStage: 'near_pivot' }],
  tight: [{ adrPct: 3 }, { adrPct: 3.01 }],
  rvol: [{ rvol20: 1.5 }, { rvol20: 1.49 }],
  'adr-min': [{ adrPct: 3 }, { adrPct: 2.99 }],
  'not-extended': [{ pctSma50: 8, adrPct: 2 }, { pctSma50: 8.12, adrPct: 2 }],
  'down-extended': [{ pctSma50: -8, adrPct: 2 }, { pctSma50: -7.88, adrPct: 2 }],
  'pocket-pivot': [{ pocketPivots10: 1 }, { pocketPivots10: 0 }],
  'early-base': [{ baseCount: 2 }, { baseCount: 2, baseCountLowerBound: true }],
  'few-heavy-down': [{ heavyDownDays25: 4 }, { heavyDownDays25: 5 }],
  'down-day-hold': [{ downDayHoldPct: 60 }, { downDayHoldPct: 59.99 }],
  'no-climax': [{ climaxSigns: [] }, { climaxSigns: ['spike'] }],
  'pe-max': [{ pe: 20 }, { pe: 0 }],
  'fwdpe-max': [{ fwdPe: 25 }, { fwdPe: -1 }],
  'pb-max': [{ pb: 3 }, { pb: 3.01 }],
  'dividend-yield-min': [{ dividendYieldPct: 2 }, { dividendYieldPct: 1.99 }],
  'roe-min': [{ roe: 15 }, { roe: 14.99 }],
  'margin-min': [{ margin: 10 }, { margin: 9.99 }],
  'growth-min': [{ revGrowth: 10 }, { revGrowth: 9.99 }],
  'fcf-margin-min': [{ fcfMargin: 10 }, { fcfMargin: 9.99 }],
  'capex-intensity-max': [{ capexIntensity: 15 }, { capexIntensity: 15.01 }],
  'liquidity-min': [{ dollarVolume30d: 20_000_000 }, { dollarVolume30d: 19_999_999 }],
  'rsi-max': [{ rsi: 30 }, { rsi: 30.01 }],
  'rsi-min': [{ rsi: 70 }, { rsi: 69.99 }],
  'ret1m-min': [{ ret1m: 10 }, { ret1m: 9.99 }],
  'ret1m-max': [{ ret1m: -10 }, { ret1m: -9.99 }],
  'ret3m-min': [{ ret3m: 20 }, { ret3m: 19.99 }],
  'ret3m-max': [{ ret3m: -10 }, { ret3m: -9.99 }],
  'tg-pt-raise': [{ tgPtRaises: 1, tgPtCuts: 0 }, { tgPtRaises: 1, tgPtCuts: 1 }],
  'tg-upgrade': [{ tgUpgrades: 1 }, { tgUpgrades: 0 }],
  'tg-earnings-beat': [{ tgEarnings: 'beat' }, { tgEarnings: 'mixed' }]
};
assert.deepEqual(Object.keys(stimulus).sort(), u.CUSTOM_CONDITIONS.map((x) => x.id).sort());
checks.customConditions = Object.entries(stimulus).map(([id, [pass, fail]]) => {
  const hits = [pass, fail, {}].map((sample) => u.evaluateCondition({ id }, sample, read));
  assert.deepEqual(hits, [true, false, null], id);
  assert.deepEqual(u.conditionCoverage([pass, fail, {}], [{ id }], read), [{ id, pass: 1, withData: 2 }], id);
  assert.equal(u.availableConditionIds([pass], read).has(id), true, id);
  return { id, pass, fail, missing: {}, hits };
});
assert.equal(u.evaluateCondition({ id: 'vcp' }, { vcpStage: 'near_pivot' }, read), true);
assert.equal(u.evaluateCondition({ id: 'vcp' }, { vcpStage: 'near_pivot', vcpContractions: 1 }, read), false);
assert.equal(u.evaluateCondition({ id: 'not-extended' }, { pctSma50: -5, adrPct: 1 }, read), false);
assert.equal(u.evaluateCondition({ id: 'down-extended' }, { pctSma50: -5, adrPct: 0 }, read), false);
assert.equal(u.evaluateCondition({ id: 'liquidity-min', value: 20, strict: true }, { dollarVolume30d: 20_000_000 }, read), false);
assert.equal(u.conditionLabel({ id: 'pe-max', value: 10, strict: true }).includes('10배 미만'), true);
assert.deepEqual(u.parseConditionValue('{'), []);
assert.equal(u.matchesConditions({ pe: 15, roe: 14 }, [{ id: 'pe-max' }, { id: 'roe-min' }], read), false);
assert.equal(u.availableConditionIds([{}], read).size, 0);
assert.equal(u.rangeInverted(3, 3, { strict: true }), true);
assert.equal(u.invertedConditionPairs([{ id: 'rsi-min', value: 30, strict: true }, { id: 'rsi-max', value: 30 }]).length, 1);
for (const recipe of u.CUSTOM_RECIPES) assert.deepEqual(u.parseConditionValue(JSON.stringify(recipe.conditions)).map((x) => x.id), recipe.conditions.map((x) => x.id));
checks.recipeAndSources = { recipes: u.CUSTOM_RECIPES.map((x) => x.label), sources: Object.fromEntries(u.SOURCED_CONDITION_IDS.map((id) => [id, u.conditionSource(id)])), localSource: u.conditionSource('rsi-max') };
const rounded = [
  ['not-extended', 8.01, 2], ['down-extended', -7.99, 2]
].map(([id, pctSma50, adrPct]) => ({ id, rawMultiple: pctSma50 / adrPct, passes: u.evaluateCondition({ id }, { pctSma50, adrPct }, read) }));
assert.ok(rounded.every((item) => item.passes));
checks.roundedAdrRatios = rounded;

const phrases = Object.fromEntries([
  'PER 10 이하, PER 20 이하', 'PER 20 이하, PER 10 이하', 'PER 20 미만', 'PER 20 이상',
  'PER 10 이하 또는 ROE 20 이상', '거래대금 50억 이상', '거래대금 20백만 초과',
  '거래량 2배 초과', '거래량 2배 이상', '3개월 수익률 -10% 미만', 'ADR 3% 미만',
  'ROE -5% 이상', 'RSI 30 이상인데 반도체'
].map((input) => [input, p.parseConditionText(input)]));
for (const [input, reason] of [['PER 20 이상', 'inverted'], ['PER 10 이하 또는 ROE 20 이상', 'or'], ['거래대금 50억 이상', 'won']]) {
  assert.ok(phrases[input].reasons.includes(reason), input);
}
assert.equal(phrases['PER 20 미만'].conditions[0].strict, true);
assert.equal(phrases['3개월 수익률 -10% 미만'].conditions[0].strict, true);
const duplicatePhrases = ['PER 10 이하, PER 20 이하', 'PER 20 이하, PER 10 이하'].map((input) => ({
  input, value: phrases[input].conditions[0]?.value, passesPER15: u.matchesConditions({ pe: 15 }, phrases[input].conditions, read)
}));
findings.repeatedSentenceThreshold = { observation: duplicatePhrases, reproduced: duplicatePhrases[0].passesPER15 && !duplicatePhrases[1].passesPER15 };
const strictPhrases = [
  ['거래량 2배 초과', { rvol20: 2 }], ['거래대금 20백만 초과', { dollarVolume30d: 20_000_000 }], ['ADR 3% 미만', { adrPct: 3 }]
].map(([input, sample]) => ({ input, parsed: phrases[input], passesEquality: u.matchesConditions(sample, phrases[input].conditions, read) }));
findings.partialStrictSentence = { observation: strictPhrases, reproduced: strictPhrases.some((x) => x.parsed.conditions.length > 0 && !x.parsed.unsupported && x.passesEquality) };
checks.parserPhrases = phrases;
const grammarSamples = [
  ['RSI 30 이하', 'rsi-max', 30], ['RSI 70 이상', 'rsi-min', 70], ['과매도', 'rsi-max', 30], ['과매수', 'rsi-min', 70],
  ['1개월 수익률 5% 이상', 'ret1m-min', 5], ['3개월 수익률 -10% 미만', 'ret3m-max', -10, true],
  ['목표주가 상향', 'tg-pt-raise', 1], ['투자의견 상향', 'tg-upgrade'], ['실적 예상 상회', 'tg-earnings-beat'],
  ['포켓 피벗', 'pocket-pivot'], ['3번째 베이스 이하', 'early-base', 3], ['초기 베이스', 'early-base', 2],
  ['하락일에 버틴', 'down-day-hold', 60], ['클라이맥스 없음', 'no-climax'],
  ['거래량 실린 하락일 3일 미만', 'few-heavy-down', 3, true], ['하락일 적은', 'few-heavy-down', 4],
  ['하방 과확장', 'down-extended', 4], ['확장 전', 'not-extended', 4], ['ADR 3% 초과', 'adr-min', 3, true],
  ['Forward PER 25 미만', 'fwdpe-max', 25, true], ['PER 20 이하', 'pe-max', 20], ['저평가', 'pe-max', 15],
  ['PBR 3 미만', 'pb-max', 3, true], ['ROE 15% 이상', 'roe-min', 15], ['매출 성장률 10% 이상', 'growth-min', 10],
  ['FCF 마진 10% 이상', 'fcf-margin-min', 10], ['설비투자 비중 15% 미만', 'capex-intensity-max', 15, true], ['순이익률 10% 이상', 'margin-min', 10],
  ['거래대금 20백만 달러 이상', 'liquidity-min', 20], ['거래량 2배 이상', 'rvol', 2], ['거래량 급증', 'rvol', 1.5],
  ['ADR 3% 미만', 'tight', 3, true], ['VCP 돌파', 'vcp-breakout'], ['VCP 수렴', 'vcp'],
  ['52주 고점 부근 4% 이내', 'near-high', 4], ['52주 고점 부근', 'near-high', 5], ['52주 신고가', 'new-high'],
  ['50/200일선 정배열', 'ma-long'], ['5/10/20 정배열', 'ma-short']
];
const parserSource = readFileSync(resolve(root, 'src/domain/screener/condition-text-parser.js'), 'utf8');
const grammarSize = parserSource.split('const PARSE_RULES = [')[1].split('\n];')[0].split('\n').filter((line) => line.trimStart().startsWith('[')).length;
assert.equal(grammarSamples.length, grammarSize);
checks.parserRuleSamples = grammarSamples.map(([input, id, value, strict]) => {
  const expected = { conditions: [{ id, ...(value == null ? {} : { value }), ...(strict ? { strict } : {}) }], unknown: '' };
  const actual = p.parseConditionText(input);
  return { input, expected, actual, matches: JSON.stringify(expected) === JSON.stringify(actual) };
});
const collisionPhrases = ['과매도 확장', '저평가 PER 10 이하'].map((input) => ({ input, actual: p.parseConditionText(input) }));
findings.parserRulePrecedence = { observation: collisionPhrases, reproduced: !collisionPhrases[0].actual.conditions.some((x) => x.id === 'down-extended') || collisionPhrases[1].actual.conditions.find((x) => x.id === 'pe-max')?.value !== 10 };

const normal = def(range(), { hardGates: [{ type: 'enum', field: 'identity.market', values: ['US'] }] });
const rows = [
  row('A', 10, 90, { market: 'US' }), row('B', 11, 90, { market: 'US' }), row('C', 12, 1, { market: 'US' }),
  row('E', 12, null, { market: 'US' }), row('U', null, 20, { market: 'US' }), row('R', 0, 30, { market: 'KR' })
];
const input = runInput(normal, rows);
const result = e.runScreen(input);
assert.deepEqual(result.passed.map((x) => [x.sym, x.screenRank, x.screenRankingState]), [['A', 1, 'ranked'], ['B', 1, 'ranked'], ['C', 3, 'ranked'], ['E', null, 'unavailable']]);
assert.deepEqual([result.run.passed, result.run.rejected, result.run.unavailable], [4, 1, 1]);
assert.equal(result.passed[3].rankExplanation.missingEvidence.includes('rank'), true);
assert.equal(c.validateScreenRun(result.run).ok, true);
assert.equal(c.validateScreenRun({ ...result.run, passed: -1 }).ok, false);
assert.equal(c.validateScreenRun({ ...result.run, rowCount: 99 }).ok, false);
assert.equal(c.validateScreenRun({ ...result.run, startedAt: '2026-12-04T00:00:00Z' }).ok, false);
const rawDate = c.validateScreenRun({ ...result.run, startedAt: 'not-a-date' });
const rawStatus = c.validateScreenRun({ ...result.run, status: 'completed' });
findings.runRecordMetadataValidation = { observation: { invalidDate: rawDate, inconsistentStatus: rawStatus }, reproduced: rawDate.ok || rawStatus.ok };
const captured = e.captureScreenRun(input, result);
assert.equal(e.replayScreenRun(captured).resultHash, result.resultHash);
assert.throws(() => e.replayScreenRun({ ...captured, metadata: { changed: true } }), /SCREEN_REPLAY_CONTENT_MISMATCH/);
const corruptedResult = { ...captured, run: { ...captured.run, resultHash: 'wrong' } };
delete corruptedResult.contentHash;
assert.throws(() => e.replayScreenRun({ ...corruptedResult, contentHash: c.stableHash(corruptedResult) }), /SCREEN_REPLAY_RESULT_MISMATCH/);
const legacy = runInput(normal, rows, { engineVersion: 'screen-engine.v5', legacyResultIdentity: true });
const old = e.captureScreenRun(legacy);
assert.equal(e.replayScreenRun(old).resultHash, old.run.resultHash);
assert.equal(old.run.calculationInputId ?? null, null);
const priceDef = def(not({ type: 'range', field: 'price.close', min: 10 }));
const priceValid = c.validateScreenDefinition(priceDef);
const unused = [8, 12].map((price) => execute(def(group('and')), [row('PRICE', 12, 50, { price })]).run.calculationInputId);
assert.equal(unused[0], unused[1]);
const live = priceValid.ok ? [8, 12].map((price) => {
  const run = execute(priceDef, [row('PRICE', 12, 50, { price })]).run;
  return { price, id: run.calculationInputId, passed: run.passed };
}) : null;
assert.ok(live, JSON.stringify(priceValid));
assert.notEqual(live[0].id, live[1].id);
assert.deepEqual(live.map((x) => x.passed), [1, 0]);
checks.runCaptureReplay = { ranks: result.passed.map((x) => [x.sym, x.screenRank]), replayV6: captured.run.resultHash, replayV5: old.run.resultHash, unusedPriceIdentity: unused, consumedPriceUnderNot: live };

const presets = e.createDefaultScreenDefinitions();
assert.deepEqual(presets.map((x) => x.screenId), ['preset-balanced', 'preset-momentum', 'preset-trend', 'preset-lowvol', 'preset-quality', 'preset-pivot-quiet', 'preset-breakout-volume']);
checks.defaultDefinitions = presets.map((definition) => {
  assert.equal(c.validateScreenDefinition(definition).ok, true, definition.screenId);
  return { id: definition.screenId, ranking: definition.ranking, requiredFields: definition.requiredFields, ast: definition.filtersAST };
});

const saved = s.createSavedScreen({ label: '거래일 조사 🧪', definition: normal, secretCanary: true });
const packed = s.exportSavedScreen(saved);
assert.equal(packed.includes('secretCanary'), false);
assert.deepEqual(s.importSavedScreen(packed), saved);
assert.deepEqual(s.decodeScreenSharePayload(s.encodeScreenSharePayload(saved)), saved);
assert.equal(s.importSavedScreen(JSON.stringify({ ...normal, schemaVersion: 1 })).definition.screenId, normal.screenId);
assert.equal(s.createSavedScreenCollection([saved, { ...saved, savedId: 'other' }]).length, 1);
assert.throws(() => s.importSavedScreen('{'), /SAVED_SCREEN_JSON_INVALID/);
assert.throws(() => s.importSavedScreen('[]'), /SAVED_SCREEN_SHAPE_INVALID/);
assert.throws(() => s.importSavedScreen('{"schemaVersion":10}'), /SAVED_SCREEN_VERSION_UNSUPPORTED/);
assert.throws(() => s.importSavedScreen(JSON.stringify({ ...saved, definition: { ...normal, name: 'tampered' } })), /SAVED_SCREEN_INVALID/);
assert.throws(() => s.decodeScreenSharePayload('scr2.xxx'), /SCREEN_SHARE_VERSION_UNSUPPORTED/);
assert.throws(() => s.decodeScreenSharePayload('scr1.' + 'x'.repeat(267_000)), /SCREEN_SHARE_PAYLOAD_TOO_LARGE/);
await assert.rejects(a.createScreenerRunArchive().get('id'), /SCREEN_ARCHIVE_UNAVAILABLE/);
await assert.rejects(a.createScreenerRunArchive().put({}), /SCREEN_ARCHIVE_RECORD_INVALID/);
checks.savedScreenAndArchive = { roundTrips: ['schema v2', 'UTF-8 share', 'v1 migration'], collectionDedupByDefinition: true, malformedImportCases: 6, storageNegativeCases: 2 };

const makeSlice = (prefix, length = 1) => ({
  rows: Array.from({ length }, (_, index) => ({
    sym: prefix + index, market: 'US', ret3m: 11, pctSma200: 2, rsi: 40,
    fieldReadiness: { fields: { [field]: { status: 'CURRENT', value: 11 }, 'price.pctSma200': { status: 'CURRENT', value: 2 }, 'price.rsi14': { status: 'CURRENT', value: 40 } } }
  })), revision: prefix, snapshotId: prefix, metadata: { fundamentalCoveragePct: 53, fmpOk: true }
});
const defaultRanker = ({ rows }) => ({ available: true, rows: rows.map((item) => ({ sym: item.sym, rank: 75, score: 75, _compositeZ: 1 })) });
const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((accept, fail) => { resolve = accept; reject = fail; });
  return { promise, resolve, reject };
};
const schedule = {};
const slow = deferred();
const fast = deferred();
const streamed = [];
const providerReads = [slow, fast];
const overlap = o.createScreenerOrchestrator({
  provider: { readCurrent: () => providerReads.shift().promise },
  commands: { setData: (data) => streamed.push(data.snapshotId) }, ranker: defaultRanker, yieldImpl: async () => {}
});
const slowSync = overlap.sync();
const fastSync = overlap.sync();
fast.resolve(makeSlice('NEW'));
assert.equal((await fastSync).snapshotId, 'NEW');
slow.resolve(makeSlice('OLD'));
assert.equal(await slowSync, null);
assert.deepEqual(streamed, ['NEW']);
schedule.providerOverlap = streamed;

for (const [cut, stage] of [[1, 'calculation-chunk'], [2, 'rank-callback-before-merge'], [3, 'merge-chunk'], [4, 'before-screen']]) {
  let active = true;
  let yields = 0;
  const calls = [];
  const current = o.createScreenerOrchestrator({
    provider: { readCurrent: async () => makeSlice('MERGE', 101) },
    commands: { setData: () => calls.push('publish') },
    ranker: (input) => { calls.push('rank'); return defaultRanker(input); },
    onRankingResult: () => calls.push('onRankingResult'),
    yieldImpl: async () => { if (++yields === cut) { active = false; calls.push('inactive'); } }
  });
  assert.equal(await current.sync({ scope: { isCurrent: () => active } }), null, stage);
  assert.deepEqual(calls, cut === 1 ? ['inactive'] : ['rank', 'onRankingResult', 'inactive'], stage);
  schedule[stage] = calls;
}
let active = true;
const microtaskCalls = [];
const microtaskOrchestrator = o.createScreenerOrchestrator({
  provider: { readCurrent: async () => makeSlice('MICROTASK') },
  commands: { setData: () => microtaskCalls.push('publish') },
  ranker: (input) => { microtaskCalls.push('rank'); return defaultRanker(input); },
  onRankingResult: () => microtaskCalls.push('onRankingResult'),
  rankingContext: () => {
    queueMicrotask(() => { active = false; microtaskCalls.push('inactive'); });
    return { now: Date.parse(clock) };
  },
  yieldImpl: async () => {}
});
assert.equal(await microtaskOrchestrator.sync({ scope: { isCurrent: () => active } }), null);
assert.equal(microtaskCalls.includes('publish'), false);
findings.canceledRankingCallback = { observation: microtaskCalls, reproduced: microtaskCalls.join(',') === 'inactive,rank,onRankingResult' };

let now = Date.parse(clock);
let contextPolicy = 'model-default';
let currentSlice = makeSlice('REUSE');
let state = {};
let evaluations = 0;
const requests = [];
const reusable = o.createScreenerOrchestrator({
  provider: { readCurrent: async (options) => { requests.push(options); return currentSlice; } },
  commands: { setData: (data) => { state = { screener: data }; } }, getState: () => state,
  rankingContext: () => ({ now, weightsPolicy: contextPolicy }),
  ranker: (input) => { evaluations += 1; return defaultRanker(input); },
  yieldImpl: async () => {}
});
const initialSync = await reusable.sync();
assert.equal(initialSync.runHistory.length, 1);
assert.equal(initialSync.runHistory[0].origin, 'pipeline-sync');
assert.equal(initialSync.lastRun.passed, 1);
const quoteOnly = { refresh: false, quotesOnly: true };
assert.equal(await reusable.sync(quoteOnly), null);
assert.equal(evaluations, 1);
now += 299_999;
assert.equal(await reusable.sync(quoteOnly), null);
now += 1;
assert.equal((await reusable.sync(quoteOnly)).runHistory.length, 1);
contextPolicy = 'explicit';
assert.equal((await reusable.sync(quoteOnly)).runHistory.length, 1);
currentSlice = { ...currentSlice, rows: currentSlice.rows.map((entry) => ({ ...entry })) };
assert.equal((await reusable.sync(quoteOnly)).runHistory.length, 1);
currentSlice = makeSlice('OTHER-SNAPSHOT');
assert.equal((await reusable.sync(quoteOnly)).runHistory.length, 2);
assert.equal(evaluations, 5);
const pendingDispose = deferred();
const pendingOrchestrator = o.createScreenerOrchestrator({
  provider: { readCurrent: () => pendingDispose.promise }, commands: { setData: () => assert.fail('disposed sync published') }
});
const settling = pendingOrchestrator.sync();
pendingOrchestrator.dispose();
pendingDispose.reject(new Error('provider failed after disposal'));
assert.equal(await settling, null);
const failing = o.createScreenerOrchestrator({
  provider: { readCurrent: async () => { throw new Error('current-provider-failure'); } }, commands: { setData: () => assert.fail('failed sync published') }
});
await assert.rejects(failing.sync(), /current-provider-failure/);
checks.orchestratorSchedule = { stages: schedule, quoteOnlyProviderCalls: requests.filter((item) => item.quotesOnly).length,
  rankingEvaluations: evaluations, cacheAgeBoundaryMs: 300_000, historyOrigins: state.screener.runHistory.map((item) => item.origin),
  disposeSuppressesError: true, activeFailurePropagates: true };

const resultFile = { sourceRevision: 'e4a17715db36dc9db2528dcdc3b3509af013ee09', checks, findings };
writeFileSync(output, JSON.stringify(resultFile, null, 2) + '\n');

