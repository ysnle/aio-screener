import {
  SCREENER_FIELD_REGISTRY,
  CALCULABLE_FIELD_STATUSES,
  LIVE_QUOTE_MCAP_INPUT_ROW_KEYS,
  LIVE_QUOTE_PRICE_ROW_KEYS,
  SCREEN_NODE_TYPES,
  createRankExplanation,
  createScreenDefinition,
  createScreenRun,
  customConditionKey,
  stableHash,
  validateScreenDefinition
} from '../../data/contracts/screener.js';
import { finiteNumber as finite } from '../shared/number.js';

// P1180/R24-04: engine v6 introduces the calculation input identity; screen-engine.v5 records
// keep legacy_identity_semantics in replayScreenRun.
export const SCREEN_ENGINE_VERSION = 'screen-engine.v7';

// P1180/R24-04 (07 W07-G): the factor input policy this engine declares. `live_capture` is
// today's honest behavior — an evidence-eligible live market cap feeds the size factor — so a
// mcap tick mints a new calculationInputId and result while the observation set stays fixed.
// The 07 artifact-fixed default requires the producer's marketCapObservation contract first.
export const FACTOR_INPUT_POLICY = 'live_capture';

const USABLE_REQUIRED_FIELD_STATUSES = new Set(CALCULABLE_FIELD_STATUSES);

function valueAt(row, field) {
  if (!field) return null;
  if (field === 'rank' || field === 'score' || field === 'symbol' || field === 'sym') return row?.[field] ?? null;
  const definition = SCREENER_FIELD_REGISTRY.get(field);
  if (definition?.rowKey && row?.[definition.rowKey] != null) return row[definition.rowKey];
  if (row?.fieldReadiness?.fields?.[field]?.value != null) return row.fieldReadiness.fields[field].value;
  return String(field).split('.').reduce((value, key) => value?.[key], row) ?? null;
}

function readinessAt(row, field) {
  return row?.fieldReadiness?.fields?.[field] || null;
}

function auditRequiredFields(row, requiredFields = []) {
  const required = [...new Set(Array.isArray(requiredFields) ? requiredFields : [])];
  const missingFields = required.filter((field) => {
    const readiness = readinessAt(row, field);
    return !readiness || readiness.value == null || readiness.value === '' || (typeof readiness.value === 'number' && !Number.isFinite(readiness.value)) || !USABLE_REQUIRED_FIELD_STATUSES.has(readiness.status);
  });
  return Object.freeze({
    required: required.length,
    ready: required.length - missingFields.length,
    missingFields: Object.freeze(missingFields),
    eligible: missingFields.length === 0
  });
}

function nullResult(node, row, definition) {
  const policy = node?.nullPolicy || definition.nullPolicy || 'unknown';
  // `missing` marks a verdict the null policy decided: NOT does not turn it over (a row with no value does not pass
  // "NOT price above 1000" under 'reject', and is not turned away under 'pass').
  if (policy === 'pass') return { state: 'pass', reason: null, missing: true };
  if (policy === 'reject') return { state: 'fail', reason: `${node?.field || 'field'}:missing`, missing: true };
  return { state: 'unknown', reason: `${node?.field || 'field'}:missing` };
}

// `trace` collects each leaf's verdict, value and NOT parity for explainAdmission.
function evaluateNode(node, row, definition, trace = null, negated = false, legacy = false) {
  if (!node || typeof node !== 'object' || !SCREEN_NODE_TYPES.includes(node.type)) return { state: 'unknown', reason: 'node:invalid' };
  if (node.type === 'and' || node.type === 'or') {
    const results = (node.children || []).map((child) => evaluateNode(child, row, definition, trace, negated, legacy));
    // Push NOT to observed leaves. Missing values keep their explicit policy at every depth.
    const conjunction = (node.type === 'and') !== (negated && !legacy);
    if (!results.length) return { state: node.type === 'and' ? (conjunction ? 'pass' : 'fail') : 'unknown', reason: null };
    const states = new Set(results.map((result) => result.state));
    if (conjunction) {
      if (states.has('fail')) return { state: 'fail', reason: results.find((result) => result.state === 'fail')?.reason || 'and:failed' };
      if (states.has('unknown')) return { state: 'unknown', reason: results.find((result) => result.state === 'unknown')?.reason || 'and:unknown' };
      return { state: 'pass', reason: null };
    }
    if (states.has('pass')) return { state: 'pass', reason: null };
    if (states.has('unknown')) return { state: 'unknown', reason: results.find((result) => result.state === 'unknown')?.reason || 'or:unknown' };
    return { state: 'fail', reason: results.map((result) => result.reason).filter(Boolean).join('|') || 'or:failed' };
  }
  if (node.type === 'not') {
    const result = evaluateNode(node.child, row, definition, trace, !negated, legacy);
    return legacy ? invertObserved(result) : result;
  }
  const leaf = evaluateLeaf(node, row, definition);
  const result = negated && !legacy ? invertObserved(leaf) : leaf;
  trace?.push({ node, negated, value: valueAt(row, node.field), pass: result.state === 'unknown' ? null : result.state === 'pass' });
  return result;
}

function invertObserved(result) {
  if (result.missing || result.state === 'unknown') return result;
  return result.state === 'pass' ? { state: 'fail', reason: 'not:matched' } : { state: 'pass', reason: null };
}

function evaluateLeaf(node, row, definition) {
  const value = valueAt(row, node.field);
  const readiness = readinessAt(row, node.field);
  if (value == null || value === '') return nullResult(node, row, definition);
  if (readiness && !USABLE_REQUIRED_FIELD_STATUSES.has(readiness.status)) {
    return { state: 'unknown', reason: `${node.field}:${String(readiness.status || 'unknown').toLowerCase()}` };
  }
  if (node.type === 'exists') return { state: 'pass', reason: null };
  if (node.type === 'enum') return { state: node.values.map(String).includes(String(value)) ? 'pass' : 'fail', reason: node.values.map(String).includes(String(value)) ? null : `${node.field}:enum` };
  if (node.type === 'range') {
    const numeric = finite(value);
    if (numeric == null) return { state: 'unknown', reason: `${node.field}:not_numeric` };
    const lowerOk = node.min == null || (node.inclusive !== false ? numeric >= node.min : numeric > node.min);
    const upperOk = node.max == null || (node.inclusive !== false ? numeric <= node.max : numeric < node.max);
    return lowerOk && upperOk ? { state: 'pass', reason: null } : { state: 'fail', reason: `${node.field}:range` };
  }
  return { state: 'unknown', reason: `${node.type}:unsupported` };
}

// The definition's 맞춤 조건. Their verdicts are the table's own evaluator's (custom-conditions.js withConditionVerdicts),
// taken by the caller on each row before the run and keyed by the exact condition, so a stored run replays without the
// files some conditions load (and the boot bundle carries no condition evaluator). A row without a verdict for the
// condition, or a verdict of "no data", follows the definition's null policy.
function evaluateCustomConditions(definition, row) {
  const list = Array.isArray(definition?.customConditions) ? definition.customConditions : [];
  if (!list.length) return null;
  let unknown = null;
  for (const condition of list) {
    const verdict = row?.conditionVerdicts?.[customConditionKey(condition)] ?? null;
    if (verdict === false) return { state: 'fail', reason: `custom:${condition.id}` };
    if (verdict == null) {
      const missing = nullResult({ field: `custom:${condition.id}` }, row, definition);
      if (missing.state === 'fail') return missing;
      if (missing.state === 'unknown') unknown = unknown || missing;
    }
  }
  return unknown || { state: 'pass', reason: null };
}

function contributionFor(row, ranking) {
  const fields = Array.isArray(ranking?.fields) && ranking.fields.length ? ranking.fields : [ranking?.field || 'rank'];
  const contributions = {};
  let total = 0;
  let observed = 0;
  fields.forEach((field) => {
    const readiness = readinessAt(row, field);
    if (readiness && !USABLE_REQUIRED_FIELD_STATUSES.has(readiness.status)) return;
    const value = finite(valueAt(row, field));
    if (value == null) return;
    contributions[field] = value;
    total += value;
    observed += 1;
  });
  return { fields, contributions, total: observed ? total / observed : null, observed };
}

function makeExplanation(row, definition, gateResults, filterResult, rankingState = null) {
  const rank = contributionFor(row, definition.ranking);
  const missingEvidence = [...auditRequiredFields(row, definition.requiredFields).missingFields];
  // W07-B: a filter-passing row with no usable ranking field must name that field as missing
  // so the surface can read "조건 통과 · 순위 산출 불가" with the exact gap listed.
  if (rankingState === 'unavailable') {
    rank.fields.forEach((field) => { if (!missingEvidence.includes(field)) missingEvidence.push(field); });
  }
  const contraryEvidence = [];
  if (filterResult.state === 'fail' && filterResult.reason) contraryEvidence.push(filterResult.reason);
  return createRankExplanation({
    instrumentId: row.instrumentRef?.instrumentId || row.instrumentId || row.sym || row.symbol,
    totalScore: rank.total,
    contributions: rank.contributions,
    passedGates: gateResults.filter((result) => result.state === 'pass').map((result) => result.reason || 'gate:pass'),
    failedGates: gateResults.filter((result) => result.state === 'fail').map((result) => result.reason || 'gate:fail'),
    missingEvidence,
    contraryEvidence,
    factorPeers: row.factorScores || {},
    confidence: rank.observed ? Math.min(1, rank.observed / Math.max(1, rank.fields.length)) : 0,
    status: filterResult.state === 'unknown' || missingEvidence.length ? 'unavailable' : 'explained'
  });
}

export function compileScreenDefinition(definition) {
  const validation = validateScreenDefinition(definition);
  if (!validation.ok) throw new Error(`SCREEN_DEFINITION_INVALID:${validation.errors.join(',')}`);
  // Compilation is data-only. There is deliberately no eval/new Function path.
  return Object.freeze({
    definition,
    evaluate: (row) => evaluateNode(definition.filtersAST, row, definition),
    evaluateGate: (row, gate) => evaluateNode(gate, row, definition),
    hash: definition.definitionHash || stableHash(definition)
  });
}

// One row's admission (gates, filters, required fields), shared by runScreen and explainAdmission. Admission and ranking
// are separate states: a passed row with no usable ranking field stays passed but gets no ordinal rank.
function admitRow(definition, row, trace = null, legacy = false) {
  const evaluate = node => evaluateNode(node, row, definition, trace, false, legacy);
  const gateResults = (definition.hardGates || []).map(evaluate);
  const astResult = evaluate(definition.filtersAST);
  const customResult = legacy ? null : evaluateCustomConditions(definition, row);
  // The AST and the 맞춤 조건 are one conjunction: a failed side decides, then an unjudged one.
  const filterResult = !customResult || astResult.state === 'fail' ? astResult
    : customResult.state === 'fail' || astResult.state === 'pass' ? customResult : astResult;
  const requiredAudit = auditRequiredFields(row, definition.requiredFields);
  const states = [...gateResults, filterResult].map((result) => result.state);
  const state = states.includes('fail') ? 'rejected' : states.includes('unknown') || !requiredAudit.eligible ? 'unknown' : 'passed';
  return { gateResults, filterResult, requiredAudit, state };
}

// The verdicts behind a row's state for its reason text: every leaf evaluated (`pass` after NOT) and missing required fields.
export function explainAdmission(definition, row) {
  const trace = [];
  const { requiredAudit, state } = admitRow(definition, row, trace);
  return { state, missingFields: requiredAudit.missingFields, conditions: trace };
}

// P1180/R24-04: every row key a definition can read — filters, hard gates, ranking and
// required fields, resolved through the registry exactly like valueAt does at evaluation time.
function collectDefinitionRowKeys(definition) {
  const rowKeys = new Set();
  const addField = (field) => {
    if (field == null || field === '') return;
    if (field === 'rank' || field === 'score' || field === 'sym' || field === 'symbol') { rowKeys.add(String(field)); return; }
    const registered = SCREENER_FIELD_REGISTRY.get(field);
    if (registered?.rowKey) rowKeys.add(String(registered.rowKey));
  };
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (node.field) addField(node.field);
    if (Array.isArray(node.fields)) node.fields.forEach(addField);
    if (Array.isArray(node.children)) node.children.forEach(walk);
    // v58.63 (architecture audit SCR01/C03): evaluateNode reads a NOT node's `child`; the walker must see the same
    // edge, or a price read under NOT changed the result hash while the calculation input id stayed the same.
    if (node.child) walk(node.child);
  };
  walk(definition?.filtersAST);
  if (Array.isArray(definition?.hardGates)) definition.hardGates.forEach(walk);
  if (definition?.ranking) { addField(definition.ranking.field); if (Array.isArray(definition.ranking.fields)) definition.ranking.fields.forEach(addField); }
  if (Array.isArray(definition?.requiredFields)) definition.requiredFields.forEach(addField);
  return rowKeys;
}

// P1180/R24-04: the live overlay keys this calculation actually consumes. The market-cap family
// is a rank input under the live_capture policy and always belongs to the identity; the price
// family joins only when the definition reads row.price — an unconsumed UI overlay must never
// mint a calculation identity (07 W07-G).
function calculationLiveInputKeys(definition) {
  const referenced = collectDefinitionRowKeys(definition);
  const keys = [...LIVE_QUOTE_MCAP_INPUT_ROW_KEYS];
  if (referenced.has('price')) for (const key of LIVE_QUOTE_PRICE_ROW_KEYS) if (!keys.includes(key)) keys.push(key);
  return keys;
}

export function runScreen({ definition, rows = [], snapshotId = 'unknown', providerSet = [], startedAt = new Date().toISOString(), completedAt = new Date().toISOString(), engineVersion = SCREEN_ENGINE_VERSION, factorInputPolicy = FACTOR_INPUT_POLICY, legacyResultIdentity = false } = {}) {
  const compiled = compileScreenDefinition(definition);
  const entries = (Array.isArray(rows) ? rows : []).map((row, inputIndex) => {
    const { gateResults, filterResult, state: filterState } = admitRow(definition, row, null, engineVersion === 'screen-engine.v6' || engineVersion === 'screen-engine.v5');
    const ranking = contributionFor(row, definition.ranking);
    const rankingState = filterState !== 'passed' ? 'not-requested' : ranking.total == null ? 'unavailable' : 'ranked';
    const explanation = makeExplanation(row, definition, gateResults, filterResult, rankingState);
    return {
      row,
      inputIndex,
      status: filterState,
      score: ranking.total,
      rankingState,
      explanationState: explanation.status === 'explained' ? 'explained' : 'unavailable',
      explanation
    };
  });
  const direction = definition.ranking?.direction === 'asc' ? 1 : -1;
  const sortEntries = entries.slice().sort((left, right) => {
    if (left.status !== right.status) return left.status === 'passed' ? -1 : right.status === 'passed' ? 1 : left.status === 'rejected' ? 1 : right.status === 'rejected' ? -1 : 0;
    if (left.score == null && right.score == null) return left.inputIndex - right.inputIndex;
    if (left.score == null) return 1;
    if (right.score == null) return -1;
    const difference = (left.score - right.score) * direction;
    return difference || left.inputIndex - right.inputIndex;
  });
  // Ranks are assigned only over passed rows with a usable score. Equal scores share one rank
  // and are separated by a stable display order, never by an invented economic tiebreak.
  const rankable = entries
    .filter((entry) => entry.status === 'passed' && finite(entry.score) != null)
    .sort((left, right) => {
      const difference = (left.score - right.score) * direction;
      return difference || left.inputIndex - right.inputIndex;
    });
  const rankByIndex = new Map();
  rankable.forEach((entry, index) => {
    const previous = rankable[index - 1];
    rankByIndex.set(entry.inputIndex, previous && previous.score === entry.score ? rankByIndex.get(previous.inputIndex) : index + 1);
  });
  const rowsWithResults = sortEntries.map((entry, displayOrder) => ({
    ...entry.row,
    // screenStatus stays the compatibility projection of the separated filter/ranking states.
    screenStatus: entry.status === 'unknown' ? 'unavailable' : entry.status,
    screenRank: rankByIndex.has(entry.inputIndex) ? rankByIndex.get(entry.inputIndex) : null,
    screenDisplayOrder: displayOrder + 1,
    screenFilterState: entry.status,
    screenRankingState: entry.rankingState,
    screenExplanationState: entry.explanationState,
    rankExplanation: entry.explanation
  }));
  const groups = Object.fromEntries(['passed', 'rejected', 'unavailable'].map((status) => [status, Object.freeze(rowsWithResults.filter((row) => row.screenStatus === status))]));
  const { passed: { length: passed }, rejected: { length: rejected }, unavailable: { length: unavailable } } = groups;
  const explanationsHash = stableHash(entries.map((entry) => [entry.row.sym || entry.row.symbol, entry.status, entry.explanation]));
  // P1180/R24-04 (07 W07-G): three separated identities. `snapshotId` (observationSetId)
  // identifies the observation set that arrived; `calculationInputId` identifies what THIS
  // calculation consumed — definition, engine, factor input policy and the live overlay keys
  // the policy/definition actually read; `resultHash` derives from the calculation input plus
  // the ordered outputs. legacyResultIdentity recomputes the screen-engine.v5 formula exactly,
  // so a stored v5 record verifies against its own semantics instead of a re-derived feed.
  const calculationInputId = legacyResultIdentity ? null : stableHash({
    observationSetId: snapshotId,
    definitionHash: compiled.hash,
    engineVersion,
    factorInputPolicy,
    liveInputs: (() => {
      const liveKeys = calculationLiveInputKeys(definition);
      const verdictKeys = definition.customConditions?.map(customConditionKey);
      return rows.map((row) => ({
        symbol: row?.sym || row?.symbol || '',
        ...(verdictKeys?.length ? { verdicts: verdictKeys.map(key => row?.conditionVerdicts?.[key] ?? null) } : {}),
        ...Object.fromEntries(liveKeys.map((key) => [key, row?.[key] ?? null]))
      }));
    })()
  });
  const resultHash = legacyResultIdentity
    ? stableHash({ engineVersion, definitionHash: compiled.hash, snapshotId, rows: entries.map((entry) => [entry.row.sym || entry.row.symbol, entry.status, entry.score]) })
    : stableHash({ calculationInputId, rows: entries.map((entry) => [entry.row.sym || entry.row.symbol, entry.status, entry.score]) });
  const readiness = summarizeScreenReadiness(rowsWithResults, definition.requiredFields || []);
  // minCoverage is the share of rows that must carry every required field for the run to stand as a result; below it
  // the run is 'blocked' (its counts stay, but it is not a screen of the universe).
  const minCoverage = finite(definition.minCoverage);
  const coverageShort = entries.length > 0 && minCoverage != null && readiness.eligibleCount / entries.length < minCoverage;
  const status = coverageShort ? 'blocked' : unavailable ? (passed || rejected ? 'partial' : 'unavailable') : 'completed';
  const run = createScreenRun({ screenId: definition.screenId, screenVersion: definition.version, definitionHash: compiled.hash, snapshotId, startedAt, completedAt, status, rowCount: entries.length, eligibleCount: readiness.eligibleCount, passed, rejected, unavailable, providerSet, engineVersion, explanationsHash, resultHash, ...(calculationInputId ? { calculationInputId, factorInputPolicy } : {}) });
  return Object.freeze({ run, rows: Object.freeze(rowsWithResults), readiness, rankedCount: rankByIndex.size, ...groups, explanationsHash, resultHash });
}

export function summarizeScreenReadiness(rows = [], requiredFields = []) {
  const all = Array.isArray(rows) ? rows : [];
  const required = [...new Set(requiredFields)];
  const records = all.map((row) => {
    const audit = auditRequiredFields(row, required);
    return { symbol: row.sym || row.symbol, ready: audit.ready, required: audit.required, eligible: audit.eligible, missingFields: audit.missingFields };
  });
  const eligible = records.filter((record) => record.eligible).length;
  return Object.freeze({ requiredFields: Object.freeze(required), rowCount: all.length, eligibleCount: eligible, coveragePct: all.length ? Math.round(eligible / all.length * 1000) / 10 : 0, records: Object.freeze(records) });
}

const preset = (screenId, name, objective, filtersAST, requiredFields, ranking = { field: 'rank', direction: 'desc' }) => createScreenDefinition({ screenId, version: 1, name, objective, filtersAST, requiredFields, ranking, columns: ['identity.symbol', 'identity.name', 'rank', 'price.ret3m', 'price.rsi14', 'technical.vcpScore'] });

export function createDefaultScreenDefinitions() {
  return Object.freeze([
    preset('preset-balanced', '균형 상대 순위', 'balanced-research', { type: 'range', field: 'rank', min: 60, nullPolicy: 'unknown' }, ['price.ret3m', 'price.pctSma200', 'price.rsi14']),
    // The presets were the composite rank filtered four ways (모멘텀 지속 274/274 inside 균형). Each now sorts by
    // its own signal, uses thresholds that select (분포 기준), and the pivot presets need an actual breakout/near-pivot stage.
    preset('preset-momentum', '모멘텀 지속', 'momentum-research', { type: 'and', children: [{ type: 'range', field: 'price.ret3m', min: 0, nullPolicy: 'unknown' }, { type: 'range', field: 'rank', min: 60, nullPolicy: 'unknown' }] }, ['price.ret1m', 'price.ret3m', 'technical.kalmanVelocity'], { field: 'price.ret3m', direction: 'desc' }),
    // v57.86 (live review): 추세 정렬 sorted by the composite rank (its top 12 were 균형's, in order) — it sorts by the long trend;
    // 저변동 방어 listed seven bond ETFs (no rank) — a stock preset needs a ranked row.
    preset('preset-trend', '추세 정렬', 'trend-research', { type: 'and', children: [{ type: 'range', field: 'price.pctSma50', min: 0, nullPolicy: 'unknown' }, { type: 'range', field: 'price.pctSma200', min: 0, nullPolicy: 'unknown' }] }, ['price.pctSma50', 'price.pctSma200'], { field: 'price.pctSma200', direction: 'desc' }),
    preset('preset-lowvol', '저변동 방어', 'low-volatility-research', { type: 'and', children: [{ type: 'range', field: 'price.volatility', max: 25, nullPolicy: 'unknown' }, { type: 'range', field: 'rank', min: 0, nullPolicy: 'reject' }] }, ['price.volatility', 'price.rsi14'], { field: 'price.volatility', direction: 'asc' }),
    preset('preset-quality', '퀄리티 결합', 'quality-research', { type: 'and', children: [{ type: 'range', field: 'quality.roe', min: 15, nullPolicy: 'unknown' }, { type: 'range', field: 'quality.margin', min: 10, nullPolicy: 'unknown' }] }, ['quality.roe', 'quality.margin']),
    // v58.75 (persona review): '돌파 관찰' required near_pivot AND rvol20 >= 1.4, so the quiet names just under the pivot (the
    // watch list a breakout trader keeps) were dropped and 3 rows remained. Split: near the pivot, quietest volume first; and
    // the breakout itself on heavy volume. A stored run keeps its own definition, so replay is unaffected.
    // The near-pivot list is not filtered on volume (a ±3% band name with heavy volume is still worth seeing); its name says
    // it is ordered by the quietest volume rather than claiming every row is drying up.
    preset('preset-pivot-quiet', '피벗 근접·거래 적은 순', 'pivot-quiet-observation', { type: 'enum', field: 'technical.vcpStage', values: ['near_pivot'], nullPolicy: 'unknown' }, ['technical.vcpScore', 'price.rvol20', 'technical.ema8', 'technical.ema21'], { field: 'price.rvol20', direction: 'asc' }),
    // A breakout is one session and its day already needs 1.4x volume (definitions.isBreakoutDay), so "stage is
    // breakout today plus rvol20 >= 1.4" matched nothing. The preset reads the sessions since the breakout day; a row
    // without the field (an artifact from before it was published) is unknown, never a rejection.
    preset('preset-breakout-volume', '돌파·거래 증가', 'breakout-volume-observation', { type: 'range', field: 'technical.breakoutAgo', max: 5, nullPolicy: 'unknown' }, ['technical.breakoutAgo'], { field: 'technical.breakoutAgo', direction: 'asc' })
  ]);
}
