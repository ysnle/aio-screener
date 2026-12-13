// Screener condition semantics (handoff audits 110, 115, 401, 08, 93). Each block is one class of defect:
//   1. strict vs inclusive wording comes from one owner (boundWord / rangeBoundWord) on every explanation path;
//   2. the typed-sentence parser: same-field bounds intersect, a typed number beats a preset word, "과매도 확장" is the
//      down-extended phrase, a direction word after a bound belongs to it and never reaches the name search;
//   3. the definition contract: ranking fields counted once, nullPolicy/inclusive typed on every node, complexity is
//      logical depth, minCoverage decides the run status, a run record's dates and status are validated;
//   4. the 맞춤 조건 are part of the run (definition.customConditions), captured on the rows for replay, and the run hands
//      its definition back so the condition line survives 실행;
//   5. a bound compares the value at the precision the table prints;
//   6. onRankingResult hears only the ranking that is published;
//   7. the AI condition card: line-initial label only, apply plan (kept/added/changed), market, data state, apply id;
//   8. the NOT(group) chip name and the price cell's own hover.
export default async function run({ load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${detail})` : ''}`); };
  const section = async (id, fn) => { try { await fn(); } catch (error) { fail(`z1 screener-conditions section ${id} threw: ${error.stack || error.message}`); } };
  const custom = await load('src/domain/screener/custom-conditions.js');
  const { parseConditionText } = await load('src/domain/screener/condition-text-parser.js');
  const contracts = await load('src/data/contracts/screener.js');
  const engine = { ...(await load('src/domain/screener/screen-engine.js')), ...(await load('src/domain/screener/screen-run-record.js')) };
  const field = (fieldId, value, status = 'CURRENT') => ({ status, value });
  const readyRow = (sym, values) => ({ sym, symbol: sym, ...values, fieldReadiness: { fields: Object.fromEntries(Object.entries(values).map(([key, value]) => {
    const id = contracts.SCREENER_FIELD_REGISTRY.fields.find((item) => item.rowKey === key)?.fieldId;
    return [id || key, field(id, value)];
  })) } });

  // 1. One owner for the comparison word.
  await section('1', async () => {
    const model = await load('src/ui/pages/screener/model.js');
    const filters = await load('src/ui/pages/screener/filters.js');
    ok(custom.boundWord('min', { strict: true }) === '초과' && custom.boundWord('max', { strict: true }) === '미만' && custom.boundWord('min') === '이상' && custom.boundWord('max') === '이하', 'boundWord says 초과/미만 only for a strict bound');
    const strictNode = { type: 'range', field: 'price.rsi14', max: 30, inclusive: false, nullPolicy: 'unknown' };
    const roeNode = { type: 'range', field: 'quality.roe', min: 15, inclusive: false, nullPolicy: 'unknown' };
    ok(filters.screenBoundsText(strictNode) === '30 미만' && /15% 초과/.test(filters.screenBoundsText(roeNode)), 'the screen chip says RSI 30 미만 / ROE 15% 초과 for strict nodes', `${filters.screenBoundsText(strictNode)} | ${filters.screenBoundsText(roeNode)}`);
    ok(filters.screenBoundsText({ ...strictNode, inclusive: true }) === '30 이하', 'an inclusive node keeps 이하');
    const definition = contracts.createScreenDefinition({ screenId: 'z1-strict', filtersAST: { type: 'and', children: [strictNode, roeNode] }, ranking: { field: 'rank', direction: 'desc' } });
    const margins = model.conditionMargins(definition, readyRow('AAA', { rsi: 25, roe: 20 }));
    const rules = margins.map((item) => item.rule).join(' | ');
    ok(/30 미만/.test(rules) && /15 초과/.test(rules) && !/이상|이하/.test(rules), "a row's margin explanation reads the node's own inclusive flag", rules);
    ok(custom.conditionLabel({ id: 'rsi-max', value: 30, strict: true }) === 'RSI(14일) 30 미만', 'a strict custom condition label says 미만');
  });

  // 2. The typed sentence.
  await section('2', async () => {
    const ids = (text) => parseConditionText(text).conditions.map((c) => `${c.id}:${c.value}${c.strict ? '!' : ''}`).join(',');
    ok(ids('PER 10 이하, PER 20 이하') === 'pe-max:10' && ids('PER 20 이하 PER 10 이하') === 'pe-max:10', 'two PER caps in one sentence intersect (the tighter wins in either order)', ids('PER 10 이하, PER 20 이하'));
    ok(ids('저평가 PER 10 이하') === 'pe-max:10' && ids('저평가 PER 20 이하') === 'pe-max:20' && ids('저평가') === 'pe-max:15', 'a typed PER number beats the 저평가 preset in both directions', `${ids('저평가 PER 10 이하')} / ${ids('저평가 PER 20 이하')}`);
    ok(ids('RSI 30 미만 RSI 25 이하') === 'rsi-max:25' && ids('ROE 15 이상 ROE 15 초과') === 'roe-min:15!', 'equal bounds: the strict one wins; different: the tighter', `${ids('ROE 15 이상 ROE 15 초과')}`);
    const extended = parseConditionText('과매도 확장');
    ok(ids('과매도 확장') === 'down-extended:4' && extended.unknown === '', '과매도 확장 reads as the down-extended condition, nothing left over', JSON.stringify(extended));
    ok(ids('과매도') === 'rsi-max:30', '과매도 alone stays RSI 30 이하');
    const rvol = parseConditionText('거래량 2배 초과');
    ok(ids('거래량 2배 초과') === 'rvol:2!' && rvol.unknown === '', '거래량 2배 초과 is a strict rvol bound and 초과 is consumed', JSON.stringify(rvol));
    ok(ids('거래대금 20백만 초과') === 'liquidity-min:20!', 'a direction word after a dollar-million bound is its own strictness');
    const filters = await load('src/ui/pages/screener/filters.js');
    const words = filters.sentenceSearchWords('초과 반도체 이상');
    ok(words.searchWords.join() === '반도체' && words.dropped.join() === '초과,이상', 'direction words are never sent to the name search', JSON.stringify(words));
  });

  // 3. The definition and run contract.
  await section('3', async () => {
    const rows = [readyRow('AAA', { ret3m: 10, ret1m: 0 })];
    const dup = contracts.createScreenDefinition({ screenId: 'z1-dup', filtersAST: { type: 'and', children: [] }, ranking: { fields: ['price.ret3m', 'price.ret3m', 'price.ret1m'], direction: 'desc' } });
    const scored = engine.runScreen({ definition: dup, rows }).rows[0].rankExplanation.totalScore;
    ok(dup.ranking.fields.join() === 'price.ret3m,price.ret1m' && scored === 5, 'a ranking field named twice counts once (score 5, not 6.67)', `${dup.ranking.fields} ${scored}`);
    const rawDup = { ...dup, ranking: { fields: ['price.ret3m', 'price.ret3m'], direction: 'desc' }, definitionHash: undefined };
    ok(contracts.validateScreenDefinition(rawDup).errors.includes('ranking_field_duplicate'), 'a stored definition with a duplicated ranking field is invalid');
    const base = (filtersAST) => ({ ...contracts.createScreenDefinition({ screenId: 'z1-v', filtersAST: { type: 'and', children: [] } }), filtersAST, definitionHash: undefined });
    ok(contracts.validateScreenDefinition(base({ type: 'and', nullPolicy: 'banana', children: [] })).errors.some((error) => error.endsWith('null_policy_invalid')), 'a group node with nullPolicy "banana" is invalid');
    ok(contracts.validateScreenDefinition(base({ type: 'range', field: 'quality.roe', min: 15, inclusive: 'false' })).errors.some((error) => error.endsWith('inclusive_invalid')), 'inclusive must be a boolean, not the string "false"');
    const leaf = { type: 'range', field: 'quality.roe', min: 15 };
    const nest = (type, depth) => { let node = leaf; for (let i = 0; i < depth; i += 1) node = type === 'not' ? { type: 'not', child: node } : { type: 'and', children: [node] }; return node; };
    const verdict = (type, depth) => contracts.validateScreenDefinition(base(nest(type, depth))).ok;
    const mismatched = [];
    for (let depth = 1; depth <= 40; depth += 1) if (verdict('and', depth) !== verdict('not', depth)) mismatched.push(depth);
    ok(!mismatched.length && verdict('and', 15) && !verdict('and', 16) && !verdict('not', 16), 'complexity is logical depth: AND and NOT nesting fail at the same level', `mismatched at ${mismatched.join(',')}`);
    const covered = contracts.createScreenDefinition({ screenId: 'z1-cov', filtersAST: { type: 'and', children: [] }, requiredFields: ['price.ret3m'], minCoverage: 1 });
    const half = [readyRow('AAA', { ret3m: 10 }), { sym: 'BBB', symbol: 'BBB', fieldReadiness: { fields: {} } }];
    ok(engine.runScreen({ definition: covered, rows: half }).run.status === 'blocked', 'minCoverage 1 with half the rows ready blocks the run');
    ok(engine.runScreen({ definition: { ...covered, minCoverage: 0.5, definitionHash: undefined }, rows: half }).run.status === 'partial', 'minCoverage 0.5 with half the rows ready leaves the run partial');
    const run = engine.runScreen({ definition: covered, rows: [readyRow('AAA', { ret3m: 10 })] }).run;
    ok(contracts.validateScreenRun(run).ok, 'a produced run validates', JSON.stringify(contracts.validateScreenRun(run).errors));
    ok(contracts.validateScreenRun({ ...run, completedAt: 'not-a-date' }).errors.includes('completed_at_invalid'), 'a run with completedAt "not-a-date" is invalid');
    ok(contracts.validateScreenRun({ ...run, status: 'completed', passed: 0, unavailable: 2, rowCount: 2, eligibleCount: 0 }).errors.includes('status_counts_inconsistent'), "status 'completed' with unavailable rows is invalid");
  });

  // 4. The 맞춤 조건 are part of the run.
  await section('4', async () => {
    const definition = contracts.createScreenDefinition({ screenId: 'z1-custom', filtersAST: { type: 'and', children: [] }, customConditions: [{ id: 'pe-max', value: 20 }, { id: 'fwdpe-max', value: 25, strict: true }] });
    ok(Array.isArray(definition.customConditions) && definition.customConditions.length === 2 && contracts.validateScreenDefinition(definition).ok, 'a definition carries its 맞춤 조건 and validates');
    ok(contracts.createScreenDefinition({ screenId: 'z1-plain', filtersAST: { type: 'and', children: [] } }).customConditions === undefined, 'a definition without 맞춤 조건 keeps its old shape (and hash)');
    const rows = [readyRow('LOW', { pe: 10 }), readyRow('HIGH', { pe: 30 }), readyRow('NOPE', {})];
    const forward = { LOW: 18, HIGH: 18, NOPE: 18 };
    const conditionRead = (row, key) => (key === 'fwdPe' ? forward[row.sym] : row[key] ?? null);
    const prepareRows = (list) => custom.withConditionVerdicts(list, definition.customConditions, conditionRead);
    const input = { definition, rows: prepareRows(rows), snapshotId: 'z1' };
    const result = engine.runScreen(input);
    forward.LOW = 30;
    const revised = engine.runScreen({ ...input, rows: prepareRows(rows) });
    forward.LOW = 18;
    ok(revised.run.calculationInputId !== result.run.calculationInputId, 'a changed consensus verdict changes the calculation input even on the same snapshot');
    const status = Object.fromEntries(result.rows.map((row) => [row.sym, row.screenStatus]));
    ok(status.LOW === 'passed' && status.HIGH === 'rejected' && status.NOPE === 'unavailable', 'the run judges the 맞춤 조건 as the table does (pass / fail / no data)', JSON.stringify(status));
    const plain = engine.runScreen({ definition, rows, snapshotId: 'z1' }).rows.find((row) => row.sym === 'LOW').screenStatus;
    ok(plain === 'unavailable', 'a row without the table’s verdicts is not judged as passing', plain);
    const record = engine.captureScreenRun(input, result);
    const replayed = engine.replayScreenRun(record);
    ok(replayed.resultHash === result.resultHash, 'a stored run with 맞춤 조건 replays without the condition sources');
    // The workbench's run definition takes the table's 맞춤 조건.
    const { createWorkbenchController } = await load('src/ui/pages/screener/workbench.js');
    const values = { 'scr-custom-conditions': JSON.stringify([{ id: 'pe-max', value: 20 }]), 'scr-listing-market': 'US' };
    const controls = Object.fromEntries(Object.entries(values).map(([id, value]) => [id, { value }]));
    controls['scr-definition-editor'] = { value: JSON.stringify(definition) };
    const documentRef = { getElementById: (id) => controls[id] || null, querySelector: () => null, querySelectorAll: () => [] };
    const ctx = { documentRef, root: {}, store: { getState: () => ({}) }, page: { querySelector: () => null }, bag: { add() {} }, workbench: {}, actions: [], inputs: [], sortState: {}, visibleLimit: { value: 12 } };
    createWorkbenchController(ctx);
    ctx.activeDefinition = engine.createDefaultScreenDefinitions()[0];
    const visual = ctx.buildVisualDefinition();
    ok(visual.customConditions?.map((item) => item.id).join() === 'pe-max', 'the run definition built from the editor carries the table’s 맞춤 조건', JSON.stringify(visual.customConditions));
    ctx.renderWorkbench = ctx.renderNow = () => {};
    ctx.actions.forEach(handle => handle('screen-import'));
    ok(ctx.buildVisualDefinition().customConditions?.length === 2, 'import restores the saved conditions over the previous panel selection');
    // The run hands its definition back (the condition line reads it after 실행).
    const { createAIOArchitecture } = await load('src/app/bootstrap.js');
    const runtimeRoot = new EventTarget();
    Object.assign(runtimeRoot, { setTimeout: () => 0, clearTimeout() {}, location: { hash: '#home' }, visibilityState: 'visible', getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] });
    runtimeRoot.document = runtimeRoot;
    const architecture = createAIOArchitecture({ root: runtimeRoot, documentRef: runtimeRoot, now: () => Date.parse('2026-12-01T00:00:00Z'), fetchImpl: () => new Promise(() => {}) });
    const ran = await architecture.runScreenerDefinition(definition, { prepareRows });
    ok(ran.definition === definition, 'runScreenerDefinition returns the definition it ran');
  });

  // 5. Display precision.
  await section('5', async () => {
    const read = (row, key) => row[key];
    ok(custom.evaluateCondition({ id: 'tight', value: 4 }, { adrPct: 4.005 }, read) === true, 'ADR 4.005 (shown 4.0%) passes 하루 평균 변동폭 4% 이하');
    ok(custom.evaluateCondition({ id: 'tight', value: 4, strict: true }, { adrPct: 3.996 }, read) === false, 'ADR 3.996 (shown 4.0%) fails 4% 미만');
    ok(custom.evaluateCondition({ id: 'rvol', value: 1.5 }, { rvol20: 1.495 }, read) === true && custom.evaluateCondition({ id: 'rvol', value: 1.5 }, { rvol20: 1.494 }, read) === false, 'rvol compares at its two printed decimals');
    ok(custom.evaluateCondition({ id: 'liquidity-min', value: 20 }, { dollarVolume30d: 19999999 }, read) === false, 'the scaled dollar-volume bound is compared raw');
  });

  // 6. onRankingResult and a discarded run.
  await section('6', async () => {
    const { createScreenerOrchestrator } = await load('src/data/orchestrators/screener.js');
    let heard = 0;
    let published = 0;
    let orchestrator = null;
    orchestrator = createScreenerOrchestrator({
      provider: { readCurrent: async () => ({ rows: [{ symbol: 'AAA', sym: 'AAA' }], metadata: {} }) },
      commands: { setData: () => { published += 1; } },
      ranker: () => { orchestrator.dispose(); return { rows: [], available: false }; },
      onRankingResult: () => { heard += 1; },
      yieldImpl: async () => {}
    });
    await orchestrator.sync();
    ok(published === 0 && heard === 0, 'a run discarded after ranking does not publish its hold or weights', `published ${published}, heard ${heard}`);
  });

  // 7. The AI condition card.
  await section('7', async () => {
    const card = await load('src/ui/components/screener-ai-conditions.js');
    ok(card.conditionSource({ answer: '예전에는 "스크리너 조건: PER 10 이하"처럼 썼지만 쓰지 마세요.' }) === null, 'a label quoted mid-sentence is not adopted');
    ok(card.conditionSource({ answer: '설명입니다.\n스크리너 조건: PER 10 이하는 쓰지 마세요' }) === null, 'a negated label line is not adopted');
    ok(card.conditionSource({ answer: '> 스크리너 조건: PER 10 이하\n본문' }) === null, 'a blockquoted label line is not adopted');
    ok(card.conditionSource({ answer: '예시: 스크리너 조건: RSI 30 이하\n결론입니다.\n스크리너 조건: PER 10 이하.' })?.text === 'PER 10 이하', 'the last line-initial label is the answer', JSON.stringify(card.conditionSource({ answer: '예시: 스크리너 조건: RSI 30 이하\n결론입니다.\n스크리너 조건: PER 10 이하.' })));
    ok(card.namedMarket('한국 PER 10 이하') === 'KR' && card.namedMarket('미국과 한국') === null && card.namedMarket('PER 10 이하') === null, 'the named market is read only when one market is named');
    const plan = card.planConditionApply([{ id: 'rsi-max', value: 30 }, { id: 'pe-max', value: 20 }], [{ id: 'pe-max', value: 10 }, { id: 'roe-min', value: 15 }]);
    ok(plan.kept.map((c) => c.id).join() === 'rsi-max' && plan.added.map((c) => c.id).join() === 'roe-min' && plan.changed.map(({ from, to }) => `${from.value}->${to.value}`).join() === '20->10', 'the apply plan names kept, added and changed conditions', JSON.stringify(plan));
    ok(plan.merged.map((c) => `${c.id}:${c.value}`).join() === 'rsi-max:30,pe-max:10,roe-min:15' && plan.replaced.length === 2, 'the default apply keeps existing conditions; replace is the card’s alone');
    ok(card.applyOutcome({ count: 0, state: 'failed', failed: ['컨센서스 추정치 파일을 받지 못했습니다'], noData: [] }).state === 'failed', 'a failed data source is never said as 조건에 맞는 종목 없음');
    ok(card.applyOutcome({ count: 0, state: 'ready', failed: [], noData: ['pe-max'] }).state === 'nodata' && card.applyOutcome({ count: 0, state: 'ready', failed: [], noData: [] }).state === 'empty', 'only ready data with a count of 0 is 조건에 맞는 종목 없음');
    const table = await load('src/ui/pages/screener/table.js');
    const input = { value: '[]', dataset: { applyId: 'x' } };
    const doc = { getElementById: (id) => (id === 'scr-custom-conditions' ? input : null) };
    const rows = [{ sym: 'AAA', listingMarket: 'US', screenStatus: 'passed' }];
    const loading = table.filteredEventDetail({ documentRef: doc, state: { status: 'unavailable', rows: [] }, listingMarket: 'US', count: 0, sourcesPending: false, sourceStates: new Map() });
    const failed = table.filteredEventDetail({ documentRef: doc, state: { status: 'partial', rows, metadata: { asOf: 'x' } }, listingMarket: 'US', count: 0, sourcesPending: false, sourceStates: new Map([['fwdpe-max', { state: 'failed', reason: '컨센서스 추정치 파일을 받지 못했습니다' }]]) });
    ok(loading.pending === true && failed.state === 'failed' && failed.applyId === 'x', 'the filtered event says loading / failed / which apply it answers', JSON.stringify({ loading, failed }));
    // Two applies in a row: the first is superseded, the second reads its own count.
    const listeners = new Set();
    const counts = { '[{"id":"pe-max","value":10}]': 43, '[{"id":"roe-min","value":15}]': 7 };
    let shownCount = null;
    const conditionInput = { value: '[]', dataset: {}, dispatchEvent: () => {
      const snapshot = { applyId: conditionInput.dataset.applyId, conditions: conditionInput.value };
      setTimeout(() => { shownCount = counts[snapshot.conditions]; for (const fn of [...listeners]) fn({ detail: { count: shownCount, state: 'ready', failed: [], noData: [], ...snapshot } }); }, 20);
    } };
    const fakeDoc = {
      querySelector: (selector) => (selector === '#scr-custom .scr-custom-row' ? {} : null),
      getElementById: (id) => (id === 'scr-custom-conditions' ? conditionInput : id === 'screener-results-body' ? { querySelector: (selector) => (selector === '[data-aio-screener-ticker]' && shownCount > 0 ? {} : null) } : null),
      addEventListener: (type, fn) => listeners.add(fn),
      removeEventListener: (type, fn) => listeners.delete(fn)
    };
    const fakeRoot = { setTimeout: (fn, ms) => setTimeout(fn, ms), showPage() {} };
    const first = card.applyToScreener({ documentRef: fakeDoc, root: fakeRoot, conditions: [{ id: 'pe-max', value: 10 }], timeoutMs: 2000 });
    const second = card.applyToScreener({ documentRef: fakeDoc, root: fakeRoot, conditions: [{ id: 'roe-min', value: 15 }], timeoutMs: 2000 });
    const [a, b] = await Promise.all([first, second]);
    ok(a?.superseded === true && b?.count === 7, 'a second apply supersedes the first; neither reads the other’s count', JSON.stringify({ a, b }));
  });

  // 8. Chip names and the price cell's hover.
  await section('8', async () => {
    const filters = await load('src/ui/pages/screener/filters.js');
    const definition = contracts.createScreenDefinition({ screenId: 'z1-not', filtersAST: { type: 'and', children: [{ type: 'not', child: { type: 'and', children: [{ type: 'range', field: 'quality.roe', min: 15 }, { type: 'range', field: 'price.rsi14', max: 30 }] } }] } });
    const text = filters.screenConditions(definition)[0]?.text || '';
    ok(text === '조건 2개 묶음 제외' && !/and/.test(text), 'NOT(group) is named as the group it excludes', text);
    const table = await load('src/ui/pages/screener/table.js');
    ok(table.cellStatesOwnBasis('price', null) === true && table.cellStatesOwnBasis('rsi', { nodeType: 1, title: '' }) === false, 'the price cell keeps its own hover; a plain cell takes the field readiness hover');
  });
}
