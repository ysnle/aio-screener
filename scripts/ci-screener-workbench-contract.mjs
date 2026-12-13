import { readScreenerPageSource } from './lib/screener-page-source.mjs'; // The page is split under src/ui/pages/screener/
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot as root, readJson } from './lib/repo-fs.mjs';
import { DECLARED_INSTRUMENT_ENTRIES, analysisEligibilityFor, parseInstrumentRegistry, resolveInstrument } from '../src/domain/instruments/instrument-registry.js';
import {
  FIELD_STATUS,
  OBSERVATION_SOURCES,
  OUTCOME_HORIZONS,
  SCREENER_FIELD_REGISTRY,
  buildFieldReadiness,
  calculationRow,
  classifyFieldStatus,
  fieldValueForPurpose,
  createInstrumentRef,
  createObservationEnvelope,
  createScreenDefinition,
  stableHash,
  stableHashAsync,
  stableSerialize,
  validateFieldRegistry,
  validateInstrumentRef,
  validateObservationEnvelope,
  validateScreenDefinition,
  validateScreenRun
} from '../src/data/contracts/screener.js';
import { createDefaultScreenDefinitions, explainAdmission, runScreen } from '../src/domain/screener/screen-engine.js';
import { captureScreenRun, replayScreenRun } from '../src/domain/screener/screen-run-record.js';
import { createSavedScreen, decodeScreenSharePayload, encodeScreenSharePayload, exportSavedScreen, importSavedScreen } from '../src/domain/screener/saved-screens.js';
import { createScreenerProvider, snapshotIdentityRows } from '../src/data/providers/screener.js';
import { createPublicationPolicy, evaluatePublicationSet } from '../src/data/providers/publication-set.js';
import { evaluateQuoteContract } from '../src/data/providers/quote-contract.js';
import { filterRows, liveRow, sortRows, extensionMultiple, forwardPe, capFilterValue, visibleRank } from '../src/ui/pages/screener.js';
import { conditionMargins, conditionMarginText } from '../src/ui/pages/screener/model.js';
import { EXTENDED_MIN_DOLLAR_VOLUME_30D, computeFactorRanks, rankingPopulationExclusion } from '../src/domain/screener/factor-ranks.js';
import { FUNDAMENTAL_MAX_PERIOD_AGE_DAYS } from '../src/domain/fundamental/period.js';
import { RULES } from '../src/domain/rules/thresholds.js';
import { expandScreenerArtifact } from '../src/data/screener-extended.js'; // Core row encoding

const failures = [];
const checks = [];

function assert(condition, message, details = null) {
  const item = { id: message, ok: Boolean(condition), ...(details ? { details } : {}) };
  checks.push(item);
  if (!condition) failures.push(item);
}

function fixtureRow(symbol, market, offset = 0) {
  const row = {
    sym: symbol,
    symbol,
    name: `${symbol} fixture`,
    market,
    mic: market === 'KR' ? 'XKRX' : 'XNAS',
    currency: market === 'KR' ? 'KRW' : 'USD',
    assetType: 'EQUITY',
    instrumentRef: createInstrumentRef({ instrumentId: `${market}:${symbol}`, symbol, market, mic: market === 'KR' ? 'XKRX' : 'XNAS', currency: market === 'KR' ? 'KRW' : 'USD', assetType: 'EQUITY' }),
    observedAt: '2026-08-12T00:00:00.000Z',
    fetchedAt: '2026-08-12T00:01:00.000Z',
    price: 100 + offset,
    close: 100 + offset,
    ret1m: 4 + offset,
    ret3m: 12 - offset,
    ret6m: 18 - offset,
    vol: 18 + offset,
    rsi: 58 + offset,
    pctSma50: 5,
    pctSma200: 8,
    rvol20: 1.4,
    dollarVolume30d: 4_000_000,
    kalmanVel: 0.8,
    kalmanVelConf: 0.7,
    vcpScore: 72,
    vcpStage: 'near_pivot',
    breakoutAgo: 2,
    ema8: 101,
    ema21: 99,
    ema60: 94,
    mcap: 100,
    pe: 18,
    pb: 2.2,
    evEbitda: 12,
    roe: 18,
    margin: 14,
    revGrowth: 10,
    _fundamentalFiledAt: '2026-07-31T00:00:00.000Z',
    _fundamentalObservedAt: '2026-08-02T00:00:00.000Z',
    _fundamentalSource: 'fixture',
    newsScore: 0.2,
    newsCount: 2,
    advanceRatio: 0.6,
    regimeLabel: 'NEUTRAL',
    rank: 75 - offset,
    score: 75 - offset,
    factorScores: { momentum: 80 - offset, trend: 70, lowvol: 65, composite: 74 - offset }
  };
  for (const definition of SCREENER_FIELD_REGISTRY.fields) {
    if (definition.rowKey && row[definition.rowKey] == null) row[definition.rowKey] = definition.type === 'number' ? 1 : definition.type === 'enum' ? 'NEUTRAL' : `${symbol}-${definition.rowKey}`;
  }
  row.fieldReadiness = buildFieldReadiness(row, {
    now: Date.parse('2026-08-12T00:02:00.000Z'),
    revisionId: 'fixture-v1',
    sourceId: `${market.toLowerCase()}-fixture`,
    sourceKind: 'T1_OFFICIAL',
    rightsByField: Object.fromEntries(SCREENER_FIELD_REGISTRY.fields.map((field) => [field.fieldId, 'VERIFIED']))
  });
  row.fieldObservations = row.fieldReadiness.observations;
  return row;
}

async function run() {
  // Hashing optimizations must keep persisted snapshot/replay identifiers
  // byte-for-byte compatible, including UTF-16 and the old undefined semantics.
  const referenceHash = value => {
    const text = stableSerialize(value);
    let hash = 2166136261;
    for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 16777619);
    return (hash >>> 0).toString(16).padStart(8, '0');
  };
  let seed = 17;
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const atoms = [null, true, false, undefined, NaN, Infinity, -0, 3.14, '', '한글😀"\n', '\ud800', Symbol('ignored'), () => 1];
  function hashTree(depth = 0) {
    if (depth > 3 || random() < .45) return atoms[Math.floor(random() * atoms.length)];
    const values = Array.from({ length: Math.floor(random() * 8) }, () => hashTree(depth + 1));
    return random() < .5 ? values : Object.fromEntries(values.map((value, index) => [`k${index}`, value]));
  }
  let hashesMatch = true;
  let hashYields = 0;
  for (let i = 0; i < 500; i++) {
    const input = { payload: hashTree(), sparse: [, undefined, , 4] };
    hashesMatch &&= stableHash(input) === referenceHash(input);
    if (i < 20) hashesMatch &&= await stableHashAsync(input, { workPerChunk: 3, yieldImpl: async () => { hashYields++; } }) === referenceHash(input);
  }
  assert(hashesMatch && hashYields > 0, 'G-SCR-HASH: streaming and cooperative hash preserve legacy serialization across 500 fixtures');
  const hashAbort = new AbortController();
  let abortedHash = false;
  try { await stableHashAsync(Array.from({ length: 50 }, (_, i) => ({ i })), { signal: hashAbort.signal, workPerChunk: 3, yieldImpl: async () => hashAbort.abort() }); }
  catch (error) { abortedHash = error.name === 'AbortError'; }
  assert(abortedHash, 'G-SCR-HASH: cooperative hash rejects cancellation without returning a partial identifier');
  let preAbortRead = false;
  try { await stableHashAsync({ get value() { preAbortRead = true; return 1; } }, { signal: hashAbort.signal, yieldImpl: async () => {} }); } catch (_) {}
  assert(!preAbortRead, 'G-SCR-HASH: pre-aborted hash must not touch input');
  const cyclicHash = {}; cyclicHash.self = cyclicHash;
  let cycleRejected = false;
  try { stableHash(cyclicHash); } catch (_) { cycleRejected = true; }
  assert(cycleRejected, 'G-SCR-HASH: cyclic input terminates with an error');
  const mutableDate = new Date('2026-08-25T00:00:00Z');
  const firstDate = createObservationEnvelope({ observedAt: mutableDate }).observedAt;
  mutableDate.setUTCDate(26);
  assert(firstDate !== createObservationEnvelope({ observedAt: mutableDate }).observedAt, 'G-SCR-DATE: timestamp cache never retains mutable Date values');
  const registryCheck = validateFieldRegistry(SCREENER_FIELD_REGISTRY);
  assert(registryCheck.ok && registryCheck.size >= 30, 'G-SCR-FIELD: registry has 30+ fields with US/KR coverage', registryCheck);
  assert(FIELD_STATUS.length === 9 && OBSERVATION_SOURCES.length === 4, 'G-SCR-FIELD: status/source vocabulary is closed');
  const usRef = createInstrumentRef({ instrumentId: 'US:AAA', symbol: 'AAA', market: 'US', mic: 'XNAS', currency: 'USD', assetType: 'EQUITY' });
  const krRef = createInstrumentRef({ instrumentId: 'KR:BBB', symbol: 'BBB', market: 'KR', mic: 'XKRX', currency: 'KRW', assetType: 'EQUITY' });
  assert(validateInstrumentRef(usRef).ok && validateInstrumentRef(krRef).ok, 'G-SCR-IDENTITY: US/KR instrument references validate');
  const observation = createObservationEnvelope({ instrumentId: usRef.instrumentId, fieldId: 'price.close', value: 100, unit: 'USD', sourceId: 'fixture', sourceKind: 'T1_OFFICIAL', qualityStatus: 'CURRENT', rightsId: 'VERIFIED', allowedUse: 'research-relative-ranking-only', observedAt: '2026-08-12T00:00:00.000Z', fetchedAt: '2026-08-12T00:01:00.000Z', revisionId: 'fixture-v1' });
  assert(validateObservationEnvelope(observation).ok, 'G-SCR-FIELD: ObservationEnvelope validates with four timestamps');
  const delayedAlias = createObservationEnvelope({ ...observation, sourceKind: 'delayed-eod' });
  assert(delayedAlias.sourceKind === 'T3_PUBLIC_DELAYED', 'G-SCR-SOURCE: known provider aliases normalize through the canonical source-tier contract');
  const unknownSource = createObservationEnvelope({ ...observation, sourceKind: 'invented-provider-kind' });
  assert(unknownSource.sourceKind === null && validateObservationEnvelope(unknownSource).errors.includes('source_kind_invalid'), 'G-SCR-SOURCE: unknown source kinds fail closed instead of defaulting to public delayed');
  const freshnessIsNotAuthority = createObservationEnvelope({ ...observation, sourceKind: 'live' });
  assert(freshnessIsNotAuthority.sourceKind === null, 'G-SCR-SOURCE: a freshness label cannot manufacture a licensed authority tier');

  const rows = [fixtureRow('AAA', 'US', 0), fixtureRow('BBB', 'KR', 2)];
  const lineageRow = fixtureRow('LINEAGE', 'US', 1);
  lineageRow.priceObservedAt = '2026-08-12T00:01:30.000Z';
  lineageRow.priceFetchedAt = '2026-08-12T00:01:45.000Z';
  lineageRow.priceSource = 'runtime-quote-fixture';
  lineageRow._fundamentalObservedAt = '2026-07-31T00:00:00.000Z';
  lineageRow._fundamentalFetchedAt = '2026-08-01T00:00:00.000Z';
  lineageRow._fundamentalSource = 'sec-fixture';
  const lineage = buildFieldReadiness(lineageRow, {
    now: Date.parse('2026-08-12T00:02:00.000Z'),
    revisionId: 'fixture-v2',
    sourceId: 'factor-fixture',
    sourceKind: 'T1_OFFICIAL',
    rightsByField: Object.fromEntries(SCREENER_FIELD_REGISTRY.fields.map((field) => [field.fieldId, 'VERIFIED']))
  });
  assert(lineage.fields['price.close'].observedAt === '2026-08-12T00:01:30.000Z' && lineage.fields['price.close'].sourceId === 'runtime-quote-fixture', 'G-SCR-LINEAGE: live price keeps its own observation/source epoch');
  {
    // A symbol and its name do not expire: 400 days after the universe review the identity fields are still usable.
    const agedRow = { ...lineageRow, identityObservedAt: '2025-07-01T00:00:00.000Z' };
    const aged = buildFieldReadiness(agedRow, { now: Date.parse('2026-08-12T00:02:00.000Z'), revisionId: 'fixture-v2', sourceId: 'factor-fixture', sourceKind: 'T1_OFFICIAL',
      rightsByField: Object.fromEntries(SCREENER_FIELD_REGISTRY.fields.map((field) => [field.fieldId, 'VERIFIED'])) });
    assert(['identity.symbol', 'identity.name', 'identity.market', 'identity.currency'].every((id) => aged.fields[id].status !== 'STALE'),
      `v59.99 identity fields have no clock budget: ${JSON.stringify(['identity.symbol', 'identity.name', 'identity.market', 'identity.currency'].map((id) => aged.fields[id].status))}`);
  }
  assert(lineage.fields['quality.roe'].observedAt === '2026-07-31T00:00:00.000Z' && lineage.fields['quality.roe'].sourceId === 'sec-fixture', 'G-SCR-LINEAGE: fundamentals keep filing-derived observation/source epoch');
  const definition = createScreenDefinition({ screenId: 'fixture-screen', name: 'Fixture screen', objective: 'contract-test', filtersAST: { type: 'and', children: [{ type: 'range', field: 'price.ret3m', min: 0, nullPolicy: 'reject' }, { type: 'exists', field: 'quality.roe', nullPolicy: 'reject' }] }, hardGates: [{ type: 'range', field: 'price.dollarVolume30d', min: 1_000_000, nullPolicy: 'reject' }], ranking: { field: 'price.ret3m', direction: 'desc' }, requiredFields: ['price.ret3m', 'quality.roe'] });
  assert(validateScreenDefinition(definition).ok, 'G-SCR-DEFINITION: AST definition validates without executable code');
  const engineSource = fs.readFileSync(path.join(root, 'src/domain/screener/screen-engine.js'), 'utf8');
  assert(!/\beval\s*\(/.test(engineSource) && !/new\s+Function\s*\(/.test(engineSource), 'v54.12 G-SCR-DEFINITION: screen engine has no eval/new Function path');
  const result = runScreen({ definition, rows, snapshotId: 'fixture-snapshot', providerSet: ['fixture'] });
  assert(validateScreenRun(result.run).ok && result.run.resultHash && result.readiness.rowCount === rows.length, 'G-SCR-RUN: ScreenRun and readiness are reproducible', result.run);
  assert(result.passed[0]?.symbol === 'AAA', 'G-SCR-RANK: descending rank order is deterministic');
  const captured = captureScreenRun({ definition, rows, snapshotId: 'fixture-snapshot', providerSet: ['fixture'] }, result);
  const reloaded = JSON.parse(JSON.stringify(captured));
  assert(replayScreenRun(reloaded).resultHash === result.resultHash && Object.isFrozen(captured.rows[0].fieldReadiness), 'G-SCR-REPLAY: frozen full inputs reproduce identical results after serialization without external data');
  let tamperRejected = false;
  try { replayScreenRun({ ...reloaded, rows: [{ ...reloaded.rows[0], ret3m: -999 }] }); } catch (_) { tamperRejected = true; }
  assert(tamperRejected, 'G-SCR-REPLAY: modified inputs cannot reuse a recorded result');
  {
    // v60.52: the Why text reads the engine's own verdicts (explainAdmission), so every node type is worded and a row's
    // reason never contradicts its pass/unknown/rejected state. `exists price.rsi14` used to read "별도 조건 없이" for both rows.
    const reasonOf = (filtersAST, row, extra = {}) => {
      const custom = createScreenDefinition({ screenId: 'custom-reason', name: 'custom', objective: 'contract-test', filtersAST, ranking: { field: 'rank', direction: 'desc' }, ...extra });
      return { status: runScreen({ definition: custom, rows: [row] }).rows[0].screenStatus, text: conditionMarginText(conditionMargins(custom, row)) };
    };
    const have = { sym: 'HAS', rsi: 55, rank: 80, ret3m: 5, vcpStage: 'near_pivot' };
    const lack = { sym: 'NONE', rsi: null, rank: 70, ret3m: -3, vcpStage: 'base' };
    const exists = { type: 'exists', field: 'price.rsi14' };
    for (const [nullPolicy, expected, pass] of [['reject', 'rejected', false], ['pass', 'passed', true], ['unknown', 'unknown', null]]) {
      const leaf = { ...exists, nullPolicy };
      for (const child of [leaf, { type: 'and', children: [leaf] }, { type: 'or', children: [leaf] }]) {
        const def = createScreenDefinition({ screenId: 'missing', filtersAST: { type: 'not', child } });
        const verdict = explainAdmission(def, lack);
        assert(verdict.state === expected && verdict.conditions[0].pass === pass,
          `NOT preserves ${nullPolicy} through ${child.type} and explains the same verdict`, verdict);
        if (child.type === 'and' && nullPolicy === 'reject') {
          const input = { definition: def, rows: [lack], snapshotId: 'legacy-group', engineVersion: 'screen-engine.v6' };
          const old = captureScreenRun(input, runScreen(input));
          assert(replayScreenRun(old).passed.length === 1, 'v6 keeps the original grouped NOT result on replay');
        }
      }
    }
    const passed = reasonOf(exists, have);
    const unknown = reasonOf(exists, lack);
    assert(passed.status === 'passed' && passed.text.startsWith('통과한 조건: RSI(14) 값 있음'), `v60.52 a custom exists condition names the passed field, so a passing row's reason is never blank: ${JSON.stringify(passed)}`);
    assert(unknown.status === 'unavailable' && unknown.text.includes('판정 못 한 조건: RSI(14)(값 없음)'), `v60.52 a custom exists condition names the missing field on an unknown row, so "unknown" is never worded as passed: ${JSON.stringify(unknown)}`);
    const trees = [exists, { type: 'range', field: 'price.ret3m', min: 0 }, { type: 'range', field: 'price.ret3m', min: 0, nullPolicy: 'pass' }, { type: 'enum', field: 'technical.vcpStage', values: ['near_pivot'] },
      { type: 'not', child: exists }, { type: 'or', children: [{ type: 'range', field: 'price.ret3m', min: 0 }, exists] }, { type: 'and', children: [{ type: 'not', child: { type: 'range', field: 'price.ret3m', max: 0 } }, exists] }];
    for (const tree of trees) for (const row of [have, lack, { sym: 'BARE', rank: 50 }]) {
      const { status, text } = reasonOf(tree, row);
      const says = { passed: /통과한 조건/, rejected: /못 넘은 조건/, unavailable: /판정 못 한 조건/ }[status];
      assert(!text.includes('별도 조건 없이') && says.test(text), `v60.52 the stated reason agrees with the engine state (${status}) for ${JSON.stringify(tree)} on ${row.sym}, never "별도 조건 없이": ${text}`);
    }
    const required = reasonOf({ type: 'and', children: [] }, lack, { requiredFields: ['price.rsi14'] });
    assert(required.status === 'unavailable' && required.text.includes('RSI(14)(값 없음)'), `v60.52 a missing required field is named, never "별도 조건 없이" on an unknown row: ${JSON.stringify(required)}`);
  }
  for (const malformed of [{ hardGates: 'invalid' }, { requiredFields: {} }, { filtersAST: { type: 'and', children: {} } }, { ranking: { fields: ['price.volatility', 'rank'], direction: 'desc' } }]) {
    assert(!validateScreenDefinition({ ...definition, ...malformed }).ok, 'G-SCR-DEFINITION: malformed shapes and mixed ranking units are rejected', malformed);
  }
  const incompleteRow = fixtureRow('GAP', 'US', 1);
  incompleteRow.fieldReadiness = {
    ...incompleteRow.fieldReadiness,
    fields: {
      ...incompleteRow.fieldReadiness.fields,
      'quality.roe': { ...incompleteRow.fieldReadiness.fields['quality.roe'], value: null, status: 'MISSING' }
    }
  };
  const incompleteResult = runScreen({ definition, rows: [incompleteRow], snapshotId: 'fixture-incomplete', providerSet: ['fixture'] });
  assert(validateScreenRun(incompleteResult.run).ok && incompleteResult.run.rowCount === 1 && incompleteResult.run.eligibleCount === 0, 'G-SCR-RUN: unavailable rows count toward input rows, not eligible rows');
  assert(incompleteResult.run.eligibleCount === 0 && incompleteResult.run.passed === 0 && incompleteResult.unavailable[0]?.symbol === 'GAP' && incompleteResult.readiness.records[0]?.missingFields.includes('quality.roe'), 'G-SCR-READINESS: any missing required field blocks pass and rank eligibility');
  const publicField = { value: 12, observedAt: '2026-08-12T00:00:00.000Z', now: Date.parse('2026-08-12T01:00:00.000Z'), freshnessBudgetMs: 86400000, rights: 'REVIEW_REQUIRED', sourceKind: 'T3_PUBLIC_DELAYED' };
  assert(classifyFieldStatus(publicField) === 'DELAYED' && classifyFieldStatus({ ...publicField, rights: 'UNKNOWN' }) === 'BLOCKED_RIGHTS' && classifyFieldStatus({ ...publicField, now: publicField.now + 2 * 86400000 }) === 'STALE' && classifyFieldStatus({ ...publicField, value: null, lastGood: true }) === 'MISSING', 'G-SCR-RESEARCH: rights review is not missing data; unknown rights, stale and missing remain distinct');
  const queryDocument = (query) => ({ getElementById: (id) => ({ value: id === 'scr-text-search' ? query : '', checked: false }) });
  const queryRows = [{ sym: 'NVDA', name: 'NVIDIA', signal: 'BUY' }, { sym: 'QQQ', name: 'Nasdaq ETF', memo: 'NVDA exposure', signal: 'HOLD' }];
  const queryAliases = () => ({ nvda: ['NVDA'], 매수: 'BUY' });
  assert(filterRows(queryRows, queryDocument('NVDA'), { readAliases: queryAliases }).map((row) => row.sym).join(',') === 'NVDA' && filterRows(queryRows, queryDocument('매수'), { readAliases: queryAliases }).length === 0, 'G-SCR-SEARCH: alias-only queries do not match every row; retired structure-class aliases (S03, provider signal is always null) no longer filter');
  // 'MS' showed only Morgan Stanley (hidden by a filter, so nothing) and 'NV' matched letters inside other names.
  const tickerRows = [{ sym: 'MS', name: 'Morgan Stanley', sector: 'Financials' }, { sym: 'MSFT', name: 'Microsoft', sector: 'Technology' }, { sym: 'NVDA', name: 'NVIDIA', sector: 'Technology' }, { sym: 'MU', name: 'Micron Technology', sector: 'Technology' }, { sym: 'AAPL', name: 'Apple Inc.', sector: 'Technology' }];
  const techDocument = (query) => ({ getElementById: (id) => ({ value: id === 'scr-text-search' ? query : id === 'scr-sector' ? 'Technology' : '', checked: false }) });
  assert(filterRows(tickerRows, techDocument('MS')).map((row) => row.sym).join(',') === 'MSFT' && filterRows(tickerRows, techDocument('NV')).map((row) => row.sym).join(',') === 'NVDA'
    && filterRows(tickerRows, techDocument('apple')).map((row) => row.sym).join(',') === 'AAPL', 'v58.52 G-SCR-SEARCH: a short Latin query is a ticker prefix or a name word start, applied inside the other filters');
  const presetsA = createDefaultScreenDefinitions();
  const presetsB = createDefaultScreenDefinitions();
  // v58.75 (persona review): 돌파 관찰 split into 피벗 근접·거래 적은 순 and 돌파·거래 증가 — seven presets.
  assert(presetsA.length === 7 && stableHash(presetsA) === stableHash(presetsB), 'G-SCR-PRESET (v58.75, P2045): seven deterministic presets are registered');
  const mutableAST = { type: 'range', field: 'rank', min: 60 };
  const immutable = createScreenDefinition({ screenId: 'immutable-fixture', filtersAST: mutableAST });
  mutableAST.min = 80;
  assert(immutable.filtersAST.min === 60 && Object.isFrozen(immutable.filtersAST)
    && runScreen({ definition: immutable, rows: [{ sym: 'IMM', rank: 70 }] }).passed.length === 1,
  'G-SCR-DEFINITION: caller mutation cannot change a hashed screen');
  assert(!validateScreenDefinition({ ...immutable, filtersAST: { type: 'range', field: 'rank', min: 80 } }).ok,
    'G-SCR-DEFINITION: tampered content cannot reuse a definition hash');
  const lastGoodDefinition = createScreenDefinition({ screenId: 'last-good-fixture', filtersAST: { type: 'range', field: 'price.ret3m', min: 0 } });
  const lastGoodRow = { ...fixtureRow('LKG', 'US'), fieldReadiness: { fields: { 'price.ret3m': { value: 10, status: 'LAST_GOOD' } } } };
  assert(runScreen({ definition: lastGoodDefinition, rows: [lastGoodRow] }).unavailable.length === 1,
    'G-SCR-FILTER: last-good evidence cannot pass a current filter even without requiredFields');
  const defensiveRows = [fixtureRow('LOWVOL', 'US'), fixtureRow('HIGHVOL', 'US')];
  defensiveRows[0].vol = 10; defensiveRows[0].rank = 90;
  defensiveRows[1].vol = 20; defensiveRows[1].rank = 20;
  assert(runScreen({ definition: presetsA.find((item) => item.screenId === 'preset-lowvol'), rows: defensiveRows }).passed[0]?.sym === 'LOWVOL',
    'G-SCR-PRESET: lower volatility wins regardless of unrelated composite rank');
  // Passing the filters is not the same as being rankable. A row whose
  // ranking field is missing stays visible as passed but must not receive rank 1, and the
  // explanation must name the missing ranking field.
  {
    const rankDef = createScreenDefinition({ screenId: 'rank-separation-fixture', name: 'Rank separation', objective: 'contract-test', filtersAST: { type: 'and', children: [] }, ranking: { field: 'rank', direction: 'desc' }, requiredFields: [], columns: ['identity.symbol', 'rank'] });
    const rankResult = runScreen({ definition: rankDef, rows: [{ sym: 'NOSCORE', rank: null, ret3m: 5 }, { sym: 'SCORED', rank: 80, ret3m: 5 }], snapshotId: 'rank-separation' });
    const noScore = rankResult.rows.find((row) => row.sym === 'NOSCORE');
    const scored = rankResult.rows.find((row) => row.sym === 'SCORED');
    assert(noScore.screenStatus === 'passed' && noScore.screenFilterState === 'passed' && noScore.screenRankingState === 'unavailable' && noScore.screenRank === null,
      'G-SCR-RANK: a filter-passing row without a ranking field must not receive an ordinal rank', noScore);
    assert(noScore.rankExplanation.status === 'unavailable' && noScore.rankExplanation.missingEvidence.includes('rank'),
      'G-SCR-RANK: the unrankable row explanation must name the missing ranking field', noScore.rankExplanation);
    assert(scored.screenRank === 1 && rankResult.rankedCount === 1, 'G-SCR-RANK: only score-bearing rows enter the rank sequence', scored);
    const tieResult = runScreen({ definition: rankDef, rows: [{ sym: 'T1', rank: 70 }, { sym: 'T2', rank: 70 }, { sym: 'T3', rank: 60 }], snapshotId: 'rank-tie' });
    const t1 = tieResult.rows.find((row) => row.sym === 'T1');
    const t2 = tieResult.rows.find((row) => row.sym === 'T2');
    const t3 = tieResult.rows.find((row) => row.sym === 'T3');
    assert(t1.screenRank === 1 && t2.screenRank === 1 && t3.screenRank === 3, 'G-SCR-RANK: equal scores share a rank and the next distinct score skips', { r1: t1.screenRank, r2: t2.screenRank, r3: t3.screenRank });
    assert(t1.screenDisplayOrder < t2.screenDisplayOrder, 'G-SCR-RANK: ties keep a stable display order');
  }
  const saved = createSavedScreen({ savedId: 'fixture-saved', label: 'Fixture saved', definition });
  const share = encodeScreenSharePayload(saved);
  const decoded = decodeScreenSharePayload(share);
  assert(decoded.definition.definitionHash === definition.definitionHash && !/api[_-]?key|secret|token/i.test(share), 'G-SCR-IMPORT: credential-free saved-screen share round-trips');
  const tampered = JSON.parse(exportSavedScreen(saved));
  tampered.definition.filtersAST.children[0].min = 999;
  let importRejected = false;
  try { importSavedScreen(JSON.stringify(tampered)); } catch (_) { importRejected = true; }
  assert(importRejected, 'G-SCR-IMPORT: migration cannot rehash a tampered current definition into validity');

  // refresh-planner, provider-capability, regime, pit-validation and outcome-ledger had no product caller and were removed
  // with their G-SCR-REFRESH/CAPABILITY/RECON/REGIME/PIT/PROMOTION/OUTCOME/COST fixtures. The published validation gate below stays BLOCKED.

  const artifact = expandScreenerArtifact(readJson('public-data/screener.json'));
  const model = readJson('public-data/model-validation-status.json');
  const validationGate = readJson('public-data/screener-validation-gate.json');
  const artifactRows = Object.values(artifact.data || {});
  const factorRows = artifactRows.filter((row) => Number.isFinite(Number(row?.ret1m)) || Number.isFinite(Number(row?.rsi)));
  const expectedFundamentalCoverage = artifact.fundamentalCoverageDenominator > 0
    ? Math.round((Number(artifact.fundamentalCount || 0) / artifact.fundamentalCoverageDenominator) * 1000) / 10 : 0;
  // The curated universe grew 873 → 931 on 2026-10-01 and this literal failed every screener refresh
  // since; the published universe may not exceed the curated identity universe it was built from.
  // The universe it was built from is the lineage the artifact carries; a later review that removes rows
  // shrinks the mirror before the next screener refresh rebuilds the artifact.
  const curatedUniverse = Number(artifact.universeLineage?.recordCount
    ?? readJson('public-data/screener-universe.json')?.meta?.recordCount ?? 0);
  assert(artifact.universe > 0 && artifact.universe <= curatedUniverse
    && artifact.ok === artifactRows.length
    && factorRows.length === artifactRows.length
    && artifact.ok >= Math.ceil(artifact.universe * 0.8)
    && artifact.fundamentalCoveragePct === expectedFundamentalCoverage,
  'v60.02 SCR-OS-00: published baseline is self-consistent against the universe it was built from and keeps 80%+ factor coverage', {
    universe: artifact.universe,
    ok: artifact.ok,
    rows: artifactRows.length,
    factorRows: factorRows.length,
    fundamentalCoveragePct: artifact.fundamentalCoveragePct,
    expectedFundamentalCoverage
  });
  // A modelled cost scenario is a measured fact of the backtest, not a blocker to pin; the universe and live-parity blockers are.
  assert(model.status === 'BLOCKED' && model.pointInTimeUniverse === false && model.liveBacktestParity === false, 'G-SCR-09: model validation remains explicitly blocked');
  assert(validationGate.status === 'BLOCKED' && validationGate.pointInTimeUniverse === false, 'G-SCR-09: persistent validation gate is fail-closed');
  const page = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const provider = fs.readFileSync(path.join(root, 'src/data/providers/screener.js'), 'utf8');
  assert(page.includes('scr-definition-editor') && page.includes('scr-readiness-preview') && page.includes('scr-run-history') && page.includes('scr-outcome-lab'), 'G-SCR-UI: workbench adapter controls are present');
  const screenerUi = readScreenerPageSource();
  const screenerOrchestrator = fs.readFileSync(path.join(root, 'src/data/orchestrators/screener.js'), 'utf8');
  assert(provider.includes('buildFieldReadiness') && provider.includes('fieldObservations'), 'G-SCR-PIPELINE: provider emits field-level readiness and observations');
  assert(provider.includes('rightsByField') && provider.includes('resolveFieldRights') && provider.includes('sourceKindByField'), 'G-SCR-RIGHTS: provider resolves explicit rights/source kind per field before readiness');
  // The unpriced rendered rows are asked from the quote owner itself (bounded per request); the scheduler path
  // skipped them while a scheduled quote run was in flight. Behaviour: ci-screener-presentation-check.mjs.
  assert(screenerUi.includes('__aioQuoteDemand') && screenerUi.includes('QUOTE_REQUEST_LIMIT') && screenerUi.includes('registerLiveSymbol') && !screenerUi.includes('runScheduledRefresh'), 'G-SCR-LIVE: rendered screener rows register bounded live-quote demand');
  assert(page.includes('screener-factor-confidence') && page.includes('screener-factor-diagnostics') && screenerUi.includes('미래 수익률 확률 아님') && screenerUi.includes('dataset.decisionEligible'), 'G-SCR-FACTOR-UX: confidence and research-only diagnostics are visible and cannot masquerade as return probability');
  assert(['factorCoverage', 'confidenceMeaning', 'sectorNeutrality', 'outlierDiagnostics', 'turnoverStability', 'researchBoundary'].every((field) => screenerOrchestrator.includes(field)), 'G-SCR-FACTOR-LINEAGE: factor diagnostics survive ranker-to-UI metadata projection');
  // P1210 (LC-40): the Why drawer compared `screenRankingState === 'available'` while the engine only
  // emits ranked/unavailable/not-requested, so a ranked row was permanently titled '순위 계산 보류'.
  assert(!/screenRankingState === 'available'/.test(screenerUi) && screenerUi.includes("rankingState === 'ranked'"), 'P1210 G-SCR-WHY-VOCAB: Why must read the engine ranking vocabulary, not a state it never emits');
  // v61.02: the Why drawer names the rank basis through row-record.js rankBasisText and the on-screen order as '지금 조건 화면 순서'.
  assert(screenerUi.includes('rankBasisText') && screenerUi.includes('지금 조건 화면 순서'), 'P1210 G-SCR-WHY-RANK: the ordinal display rank and the raw factor rank must be named distinctly');
  // P1211 (LC-25): the executed judgment (run rowCount denominator) and the table display scope must
  // not be shown as one population.
  assert(page.includes('scr-funnel-passed-denom') && page.includes('scr-funnel-runid') && page.includes('scr-funnel-scope-note'), 'P1211 G-SCR-FUNNEL: funnel must expose the run denominator, run id and a scope note');
  assert(screenerUi.includes('runRowCount') && screenerUi.includes('scr-funnel-scope-note'), 'P1211 G-SCR-FUNNEL-DENOM: the funnel must bind the executed denominator and label the display scope');
  // P1212 (LC-41): a missing diagnostic must not render as a measured zero.
  assert(screenerUi.includes('countOrNull') && !/Number\.isFinite\(Number\(turnover\.turnoverPct\)\)/.test(screenerUi), 'P1212 G-SCR-MISSING: null diagnostics must not be promoted to 0 by Number()');
  // P1213 (LC-42): per-row quote freshness must not be inherited from the global LIVE badge.
  assert(screenerUi.includes('quoteFreshness') && screenerUi.includes('전역 LIVE에 상속하지 않음'), 'P1213 G-SCR-QUOTE-FRESH: the price cell must carry its own observedAt/freshness context');

  const providerArtifact = {
    asOf: '2026-08-25T12:00:00.000Z',
    factorObservedAt: '2026-08-25T11:00:00.000Z',
    source: 'github-actions:yahoo-1y',
    universe: 1,
    data: {
      AAA: {
        ret1m: 1,
        ret3m: 2,
        ret6m: 3,
        vol: 10,
        rsi: 50,
        roe: 12,
        margin: 10,
        revGrowth: 8,
        observedAt: '2026-08-25T11:00:00.000Z',
        source: 'Yahoo chart 1y adjusted-close history',
        sourceKind: 'delayed-eod',
        allowedUse: 'research-relative-ranking-only',
        fundamentalSource: 'SEC EDGAR companyfacts',
        fundamentalModel: 'sec-fy-normalized-v2',
        fundamentalObservedAt: '2026-08-20T00:00:00.000Z',
        fundamentalFiledAt: '2026-08-19T00:00:00.000Z',
        fundamentalFetchedAt: '2026-08-25T11:00:00.000Z',
        pe: 25,
        pePrice: 100,
        pePriceBasis: 'adjusted-close',
        pbPrice: 100,
        pbPriceBasis: 'adjusted-close',
        valuationSharesOutstanding: 1000000,
        valuationSharesObservedAt: '2026-06-30T00:00:00.000Z'
      }
    }
  };
  const providerUniverse = {
    meta: { currentness: 'CURRENT', lastBulkUpdate: '2026-08-25T00:00:00.000Z', staleAfterDays: 30 },
    universe: [{ sym: 'AAA', name: 'Fixture Corp', sector: 'Technology', index: 'NASDAQ100' }]
  };
  const artifactProvider = createScreenerProvider({
    httpClient: {
      requestJson: async (requestUrl) => requestUrl.includes('screener-universe')
        ? { ok: true, data: providerUniverse }
        : { ok: true, data: providerArtifact }
    },
    clock: { now: () => Date.parse('2026-08-26T00:00:00.000Z'), iso: () => '2026-08-26T00:00:00.000Z' }
  });
  const providerOutput = await artifactProvider.readCurrent();
  const changedOutput = await createScreenerProvider({ httpClient: { requestJson: async url => ({ ok: true, data: url.includes('screener-universe') ? providerUniverse : { ...providerArtifact, data: { AAA: { ...providerArtifact.data.AAA, ret3m: 99 } } } }) }, clock: { now: () => Date.parse('2026-08-26T00:00:00Z') } }).readCurrent();
  assert(changedOutput.revision === providerOutput.revision && changedOutput.snapshotId !== providerOutput.snapshotId, 'G-SCR-SNAPSHOT: different field values cannot reuse a revision-only snapshot identity');
  const providerReadiness = providerOutput.rows[0]?.fieldReadiness;
  const providerStatuses = Object.values(providerReadiness?.fields || {}).map((field) => field.status);
  assert(providerOutput.rows.length === 1 && providerStatuses.some((status) => status !== 'BLOCKED_RIGHTS'), 'G-SCR-RIGHTS: provider fixture does not turn every populated readiness field into BLOCKED_RIGHTS', { statuses: providerStatuses });
  assert(providerReadiness?.fields?.['identity.symbol']?.status !== 'BLOCKED_RIGHTS' && providerReadiness?.fields?.['quality.roe']?.status !== 'BLOCKED_RIGHTS' && providerReadiness?.fields?.['quality.roe']?.rightsId === 'VERIFIED' && providerReadiness?.observations?.some((observation) => observation.fieldId === 'quality.roe' && observation.rightsId === 'VERIFIED'), 'G-SCR-RIGHTS: identity and SEC fundamental fields preserve verified rights', providerReadiness?.fields?.['quality.roe']);
  assert(providerOutput.rows[0]?._valuationPePrice === 100 && providerOutput.rows[0]?._valuationPePriceBasis === 'adjusted-close' && providerOutput.rows[0]?._valuationSharesOutstanding === 1000000 && providerOutput.rows[0]?.price !== 100, 'G-SCR-VALUATION: memory-only valuation basis survives provider+normalize without publishing a raw price');

  const readFixture = async ({ artifact = providerArtifact, now = '2026-09-10T00:00:00Z', ok = true } = {}) => createScreenerProvider({
    httpClient: { requestJson: async url => url.includes('screener-universe') ? { ok: true, data: providerUniverse } : { ok, data: artifact } },
    clock: { now: () => Date.parse(now) }
  }).readCurrent();
  const oldOutput = await readFixture();
  const oldRow = oldOutput.rows[0];
  const numericFilterDocument = id => ({ getElementById: key => ({ value: key === id ? '0' : '', checked: false }) });
  assert(filterRows([oldRow], numericFilterDocument('scr-rsi-min')).length === 0
    && filterRows([oldRow], numericFilterDocument('scr-min-mom')).length === 0, 'G-SCR-DISPLAY: visible stale RSI/return cannot satisfy table calculation filters');
  assert(oldOutput.rows.length === 1 && oldOutput.status === 'partial' && oldOutput.metadata.warnings.includes('SCREENER_ARTIFACT_STALE'), 'G-SCR-DISPLAY: stale artifacts retain identifiable rows and an explicit warning');
  assert(fieldValueForPurpose(oldRow, 'price.ret3m') === 2 && calculationRow(oldRow).ret3m === null && calculationRow(oldRow).roe === 12, 'G-SCR-DISPLAY: stale price factors are reference-visible while fresh fundamentals remain independently calculable');
  // The artifact's volume basis and a row's P/B equity date reach the page: the provider copied named fields one by one
  // and dropped both, so the provisional-volume note read a fallback and the P/B hint had no balance-sheet date.
  {
    const { normalizeScreener } = await import('../src/data/normalize/screener.js');
    const basis = { latestSession: 'provider-provisional-at-factorComputedAt', priorSessions: 'provider-final', finalAfter: 'next-session-refresh', markets: ['US'], fields: ['lastVolume', 'rvol20', 'dollarVolume'] };
    const passed = await readFixture({ artifact: { ...providerArtifact, volumeBasis: basis, data: { AAA: { ...providerArtifact.data.AAA, pbEquityThrough: '2026-09-30', pbEquityBasis: 'common' } } } });
    const normalizedRow = normalizeScreener({ rows: passed.rows, metadata: passed.metadata }).rows?.[0];
    assert(JSON.stringify(passed.metadata.volumeBasis?.markets) === '["US"]' && passed.metadata.volumeBasis?.latestSession === basis.latestSession
      && passed.rows[0]?._valuationPbEquityThrough === '2026-09-30' && normalizedRow?._valuationPbEquityThrough === '2026-09-30' && normalizedRow?._valuationPbEquityBasis === 'common'
      && oldOutput.metadata.volumeBasis === null,
    'v60.26 the provider passes metadata.volumeBasis and the row P/B equity date and basis through normalisation');
  }
  const identityOnly = await readFixture({ ok: false });
  assert(identityOnly.rows[0]?.symbol === 'AAA' && identityOnly.rows[0]?.ret3m === null && identityOnly.metadata.artifactFreshnessStatus === 'missing', 'G-SCR-DISPLAY: factor request failure preserves the independently fetched universe');
  const newerRow = await readFixture({ artifact: { ...providerArtifact, data: { AAA: { ...providerArtifact.data.AAA, observedAt: '2026-09-09T20:00:00Z' } } } });
  assert(newerRow.metadata.artifactFreshnessStatus === 'stale' && calculationRow(newerRow.rows[0]).ret3m === 2, 'G-SCR-TIME: old file generation cannot invalidate a independently fresh field observation');
  const futureRow = await readFixture({ artifact: { ...providerArtifact, data: { AAA: { ...providerArtifact.data.AAA, observedAt: '2027-01-01T00:00:00Z' } } } });
  assert(futureRow.rows[0].fieldReadiness.fields['price.ret3m'].status === 'STALE' && calculationRow(futureRow.rows[0]).ret3m === null, 'G-SCR-TIME: future observations never become fresh through a clamped age');
  const restricted = await readFixture({ now: '2026-08-26T00:00:00Z', artifact: { ...providerArtifact, rightsByField: { 'price.ret3m': 'BLOCKED' } } });
  assert(restricted.rows[0].fieldReadiness.fields['price.ret3m'].status === 'BLOCKED_RIGHTS' && fieldValueForPurpose(restricted.rows[0], 'price.ret3m') === null && calculationRow(restricted.rows[0]).ret3m === null, 'G-SCR-RIGHTS: explicit denial is preserved instead of reverting to public-feed defaults');
  const capDocument = value => ({ getElementById: id => ({ value: id === 'scr-cap' ? value : '', checked: false }) });
  const currencyProvider = createScreenerProvider({
    httpClient: { requestJson: async url => ({ ok: true, data: url.includes('screener-universe')
      ? { ...providerUniverse, universe: [...providerUniverse.universe, { sym: '005930.KS', name: 'KR fixture', index: 'KOSPI' }, { sym: 'MISMATCH', name: 'Currency conflict fixture', index: 'NASDAQ100' }] }
      : { ...providerArtifact, data: { ...providerArtifact.data, '005930.KS': { ...providerArtifact.data.AAA, currency: 'KRW', dollarVolume30d: 20e9, dollarVolume: 10e9 }, MISMATCH: { ...providerArtifact.data.AAA, price: 100, currency: 'USD' } } } }) },
    readLiveData: () => ({
      AAA: { price: 10, marketCap: 2e9, currency: 'USD', observedAt: '2026-08-25T23:55:00Z', fetchedAt: '2026-08-25T23:56:00Z', revisionId: 'fixture-live-v1', freshnessMs: 15 * 60 * 1000, rightsId: 'VERIFIED', sourceKind: 'T2_LICENSED', allowedUse: 'decision', allowedUseCeiling: 'decision', quality: { allowedUse: true, decisionUse: true, status: 'current', stale: false } },
      '005930.KS': { price: 70000, marketCap: 200e12, currency: 'KRW', observedAt: '2026-08-25T23:55:00Z', fetchedAt: '2026-08-25T23:56:00Z', revisionId: 'fixture-live-v1', freshnessMs: 15 * 60 * 1000, rightsId: 'VERIFIED', sourceKind: 'T2_LICENSED', allowedUse: 'decision', allowedUseCeiling: 'decision', quality: { allowedUse: true, decisionUse: true, status: 'current', stale: false } },
      MISMATCH: { price: 70000, currency: 'KRW', observedAt: '2026-08-25T23:55:00Z', fetchedAt: '2026-08-25T23:56:00Z', revisionId: 'fixture-live-v1', freshnessMs: 15 * 60 * 1000, rightsId: 'VERIFIED', sourceKind: 'T2_LICENSED', allowedUse: 'decision', allowedUseCeiling: 'decision', quality: { allowedUse: true, decisionUse: true, status: 'current', stale: false } }
    }),
    clock: { now: () => Date.parse('2026-08-26T00:00:00Z') }
  });
  const currencyRows = (await currencyProvider.readCurrent()).rows;
  const krCurrency = currencyRows.find(row => row.sym === '005930.KS');
  const usdCurrency = currencyRows.find(row => row.sym === 'AAA');
  const conflictCurrency = currencyRows.find(row => row.sym === 'MISMATCH');
  assert(krCurrency.mcap === null && krCurrency.nativeMarketCap.value === 200e12 && krCurrency.nativeMarketCap.currency === 'KRW', 'G-SCR-UNITS: keep native KRW observation without relabelling it as USD market cap');
  assert(krCurrency.dollarVolume30d === null && krCurrency.dollarVolume === null && usdCurrency.mcap === 2, 'G-SCR-UNITS: unconverted liquidity cannot pass dollar gates; actual USD observations remain usable');
  assert(usdCurrency.instrumentRef.mic === null && usdCurrency.instrumentRef.assetType === null, 'G-SCR-IDENTITY: index membership does not manufacture listing venue or asset type');
  assert(conflictCurrency.price === 100 && conflictCurrency.instrumentRef.currency === 'USD' && conflictCurrency.priceCurrencyConflict === true, 'G-SCR-UNITS: a newer quote in a conflicting currency cannot replace the artifact price');
  const noCurrency = await createScreenerProvider({
    httpClient: { requestJson: async url => ({ ok: true, data: url.includes('screener-universe') ? providerUniverse : { ...providerArtifact, data: { AAA: { ...providerArtifact.data.AAA, currency: null, dollarVolumeCurrency: null } } } }) },
    readLiveData: () => ({}),
    clock: { now: () => Date.parse('2026-08-26T00:00:00Z') }
  }).readCurrent();
  assert(noCurrency.rows[0].instrumentRef.currency === null && noCurrency.rows[0].dollarVolume30d === null, 'G-SCR-UNITS: an unlabeled historical amount cannot be promoted to USD by market inference');
  const validationAware = await createScreenerProvider({
    httpClient: { requestJson: async url => ({ ok: true, data: url.includes('model-validation')
      ? { status: 'BLOCKED', allowedUse: 'research-relative-ranking-only', pointInTimeUniverse: false, transactionCostsModeled: false, liquidityCapacityModeled: false, liveBacktestParity: false, blockers: ['pit-universe-missing'] }
      : url.includes('screener-universe') ? providerUniverse : providerArtifact }) },
    clock: { now: () => Date.parse('2026-08-26T00:00:00Z') }
  }).readCurrent();
  assert(validationAware.metadata.modelValidation.status === 'BLOCKED' && validationAware.metadata.modelValidation.liveBacktestParity === false && validationAware.metadata.modelValidation.blockers.includes('pit-universe-missing'), 'G-SCR-VALIDATION: runtime metadata carries the independent fail-closed model promotion status');
  const ineligibleLive = await createScreenerProvider({
    httpClient: { requestJson: async url => ({ ok: true, data: url.includes('screener-universe') ? providerUniverse : { ...providerArtifact, data: { AAA: { ...providerArtifact.data.AAA, price: null } } } }) },
    readLiveData: () => ({ AAA: { price: 999, currency: 'USD', observedAt: '2026-08-25T23:59:00Z', sourceKind: 'T3_PUBLIC_DELAYED' } }),
    clock: { now: () => Date.parse('2026-08-26T00:00:00Z') }
  }).readCurrent();
  assert(ineligibleLive.rows[0].price === null && ineligibleLive.rows[0].livePriceRejectedReason === 'decision-evidence-ineligible', 'G-SCR-LIVE: a recent number without explicit quality, rights-tier and decision-use evidence cannot fill a missing price');
  const staleLicensedLive = await createScreenerProvider({
    httpClient: { requestJson: async url => ({ ok: true, data: url.includes('screener-universe') ? providerUniverse : { ...providerArtifact, data: { AAA: { ...providerArtifact.data.AAA, price: null } } } }) },
    readLiveData: () => ({ AAA: { price: 999, currency: 'USD', observedAt: '2026-08-25T22:00:00Z', sourceKind: 'T2_LICENSED', allowedUse: 'decision', allowedUseCeiling: 'decision', rightsId: 'VERIFIED', revisionId: 'fixture-live-v1', freshnessMs: 15 * 60 * 1000, quality: { allowedUse: true, decisionUse: true, status: 'current', stale: false } } }),
    clock: { now: () => Date.parse('2026-08-26T00:00:00Z') }
  }).readCurrent();
  assert(staleLicensedLive.rows[0].price === null, 'G-SCR-LIVE: collection-time freshness cannot promote an old market observation into the live screener price');
  // ── P1173 (17 작업 단위 4 / O07): 입력 묶음의 호환성 ──────────────────────────────────────────
  // 세 파일은 서로 다른 cadence로 갱신되므로 같은 생성일을 요구하지 않는다. 막아야 하는 것은
  // 선언된 정책을 위반한 조합을 조용히 합치는 일이다.
  const setProvider = async (artifact, universe, modelValidation) => createScreenerProvider({
    httpClient: { requestJson: async (requestUrl) => ({ ok: true, data: requestUrl.includes('screener-universe') ? universe : requestUrl.includes('model-validation') ? modelValidation : artifact }) },
    clock: { now: () => Date.parse('2026-08-26T00:00:00.000Z') }
  }).readCurrent();
  const modelFixture = { schemaVersion: 'model-validation.v1', status: 'BLOCKED', observedAt: '2026-08-13T00:00:00+09:00' };
  const coherentSet = await setProvider(providerArtifact, { ...providerUniverse, meta: { ...providerUniverse.meta, schemaVersion: 'v53.4' } }, modelFixture);
  assert(coherentSet.metadata.publicationSet.status === 'COHERENT' && coherentSet.metadata.publicationSet.compatible === true
    && coherentSet.status === 'current', 'P1173 G-SCR-PUBSET: a set whose declared schemas are known is coherent and does not downgrade the read');
  const offCadenceSet = await setProvider(providerArtifact, { ...providerUniverse, meta: { ...providerUniverse.meta, schemaVersion: 'v53.4', lastBulkUpdate: '2026-07-16T00:00:00.000Z' } }, modelFixture);
  assert(offCadenceSet.metadata.publicationSet.status === 'COHERENT', 'P1173 G-SCR-PUBSET: members on different cadences are not forced to share a generation date');
  const mixedUniverse = await setProvider(providerArtifact, { ...providerUniverse, meta: { ...providerUniverse.meta, schemaVersion: 'v53.4' }, universe: [{ sym: 'AAA' }, { sym: 'BBB' }, { sym: 'CCC' }] }, modelFixture);
  assert(mixedUniverse.metadata.publicationSet.status === 'INCOMPATIBLE' && mixedUniverse.metadata.publicationSet.compatible === false
    && mixedUniverse.status !== 'current' && mixedUniverse.metadata.warnings.includes('SCREENER_PUBLICATION_SET_INCOMPATIBLE'),
    'P1173 G-SCR-PUBSET: a universe size the artifact was not enriched against cannot be combined and downgrades the read');
  const mismatch = mixedUniverse.metadata.publicationSet.incompatibilities.find(entry => entry.reason === 'universeSize-disagreement');
  assert(mismatch && mismatch.members.includes('screener') && mismatch.members.includes('universe')
    && mismatch.declared.some(entry => entry.value === 1) && mismatch.declared.some(entry => entry.value === 3),
    'P1173 G-SCR-PUBSET: the disagreement names both members and the values they declared');
  const unknownSchemaSet = await setProvider(providerArtifact, { ...providerUniverse, meta: { ...providerUniverse.meta, schemaVersion: 'v60.0' } }, modelFixture);
  assert(unknownSchemaSet.metadata.publicationSet.status === 'INCOMPATIBLE'
    && unknownSchemaSet.metadata.publicationSet.incompatibilities.some(entry => entry.reason === 'schema-not-supported' && entry.member === 'universe'),
    'P1173 G-SCR-PUBSET: an input schema this consumer does not know is reported instead of being read anyway');
  const missingMemberSet = await setProvider(providerArtifact, { ...providerUniverse, meta: { ...providerUniverse.meta, schemaVersion: 'v53.4' } }, { unrelated: true });
  assert(missingMemberSet.metadata.publicationSet.status === 'UNVERIFIABLE' && missingMemberSet.metadata.publicationSet.checked === false
    && missingMemberSet.metadata.publicationSet.missing.includes('model-validation')
    && missingMemberSet.metadata.publicationSet.compatible === true,
    'P1173 G-SCR-PUBSET: an unjudgeable set is reported as unverifiable, not promoted to verified');
  assert(missingMemberSet.metadata.modelValidation.rejection === 'model-validation-status-unrecognized:(missing)',
    'P1173 G-SCR-PUBSET: an unreadable model-validation status keeps its reason instead of becoming a silent null');
  const undecalredSchemaSet = await setProvider(providerArtifact, providerUniverse, modelFixture);
  assert(undecalredSchemaSet.metadata.publicationSet.unjudged.includes('universe')
    && undecalredSchemaSet.metadata.publicationSet.status === 'COHERENT',
    'P1173 G-SCR-PUBSET: a member that declares no schema is listed as unjudged rather than read as compatible');
  const sameGenerationPolicy = createPublicationPolicy({ members: ['screener', 'universe'], requiresSameGeneration: true });
  const partialRollout = evaluatePublicationSet({
    policy: sameGenerationPolicy,
    previous: { revisions: { screener: 'r1', universe: 'r1' } },
    members: [{ member: 'screener', revision: 'r2' }, { member: 'universe', revision: 'r1' }]
  });
  assert(partialRollout.status === 'INCOMPATIBLE' && partialRollout.incompatibilities.some(entry => entry.reason === 'partial-rollout'),
    'P1173 G-SCR-PUBSET: a publication switch that replaced only some inputs is not served as one complete observation');

  // ── P1174 (15 D06): 원자적 quote 계약과 수익률 비교 계약 ──────────────────────────────────────
  // 가격·통화·identity·시각은 하나의 quote다. 통화를 잃은 quote는 "충돌이 없으니 호환"이 아니며,
  // artifact 통화를 물려받으려면 동일 instrument/listing 보증이 먼저 필요하다.
  const d06Artifact = {
    asOf: '2026-08-25T12:00:00.000Z', factorObservedAt: '2026-08-25T11:00:00.000Z', source: 'github-actions:yahoo-1y', universe: 1,
    data: { AAPL: { ...providerArtifact.data.AAA, currency: 'USD', price: 90, observedAt: '2026-08-25T11:00:00.000Z' } }
  };
  const d06Universe = { meta: { currentness: 'CURRENT', lastBulkUpdate: '2026-08-25T00:00:00.000Z', staleAfterDays: 30, schemaVersion: 'v53.4' }, universe: [{ sym: 'AAPL', name: 'Apple Inc', currency: 'USD', index: 'SP500' }] };
  const d06Quote = (extra) => ({ AAPL: {
    price: 101, observedAt: '2026-08-25T23:55:00.000Z', fetchedAt: '2026-08-25T23:56:00.000Z', revisionId: 'fixture-live-v1',
    rightsId: 'VERIFIED', sourceKind: 'T2_LICENSED', allowedUse: 'decision', allowedUseCeiling: 'decision',
    quality: { allowedUse: true, decisionUse: true, status: 'current', stale: false }, ...extra
  } });
  const d06Read = (live, artifact = d06Artifact) => createScreenerProvider({
    httpClient: { requestJson: async (requestUrl) => ({ ok: true, data: requestUrl.includes('screener-universe') ? d06Universe : requestUrl.includes('model-validation') ? modelFixture : artifact }) },
    readLiveData: () => live,
    clock: { now: () => Date.parse('2026-08-26T00:00:00Z') }
  }).readCurrent();
  const currencylessQuote = (await d06Read(d06Quote({}))).rows[0];
  assert(currencylessQuote.price === 90 && currencylessQuote.price !== 101,
    'P1174 G-SCR-QUOTE-ATOMIC: a live quote that lost its currency cannot replace the artifact price');
  assert(currencylessQuote.liveQuoteDiagnostic.reason === 'quote-currency-missing-without-identity-proof'
    && currencylessQuote.liveQuoteDiagnostic.diagnosticPrice === 101 && currencylessQuote.liveQuoteDiagnostic.identityProof === false,
    'P1174 G-SCR-QUOTE-ATOMIC: the rejected quote is kept as a diagnostic with its price and the missing proof');
  assert(currencylessQuote.instrumentRef.currency === 'USD' && currencylessQuote.liveQuoteDiagnostic.currencySource === null,
    'P1174 G-SCR-QUOTE-ATOMIC: rejecting the quote keeps the known currency and records that nothing was inherited');
  const declaredQuote = (await d06Read(d06Quote({ currency: 'USD' }))).rows[0];
  assert(declaredQuote.price === 101 && declaredQuote.liveQuoteDiagnostic.admissible === true,
    'P1174 G-SCR-QUOTE-ATOMIC: the same quote with a declared currency is adopted, so the check discriminates');
  // The snapshot identity belongs to the **observation set that arrived**. When the
  // live-derived diagnostic is part of the hash, one price tick mints a new ranked snapshot and the run
  // the user stored is replaced by background churn. The second half is the control: a changed
  // artifact observation must still mint a new identity, so this is not a blanket freeze.
  const rejectedQuoteRead = await d06Read(d06Quote({}));
  const tickedQuoteRead = await d06Read(d06Quote({ price: 102 }));
  assert(rejectedQuoteRead.snapshotId === tickedQuoteRead.snapshotId,
    'P1177 G-SCR-SNAPSHOT: a live quote tick cannot change the ranked snapshot identity', `${rejectedQuoteRead.snapshotId} vs ${tickedQuoteRead.snapshotId}`);
  assert(rejectedQuoteRead.rows[0].price === 90 && tickedQuoteRead.rows[0].price === 90
    && rejectedQuoteRead.rows[0].liveQuoteDiagnostic.diagnosticPrice === 101
    && tickedQuoteRead.rows[0].liveQuoteDiagnostic.diagnosticPrice === 102,
    'P1177 G-SCR-SNAPSHOT: the artifact price holds while the rejected quote stays a diagnostic on the row');
  const changedArtifactRead = await d06Read(d06Quote({}), { ...d06Artifact, data: { AAPL: { ...d06Artifact.data.AAPL, ret3m: 99 } } });
  assert(changedArtifactRead.snapshotId !== rejectedQuoteRead.snapshotId,
    'P1177 G-SCR-SNAPSHOT: a changed artifact observation still mints a new identity, so the rule is not a blanket freeze');
  const inheritedCurrency = evaluateQuoteContract({ quote: { price: 101, observedAt: '2026-08-25T23:55:00Z' }, artifact: { currency: 'USD' }, identityProof: true });
  assert(inheritedCurrency.admissible && inheritedCurrency.currency === 'USD'
    && inheritedCurrency.currencySource === 'inherited-from-artifact-with-identity-proof',
    'P1174 G-SCR-QUOTE-ATOMIC: the artifact currency may be carried over only with identity proof');
  const undocumentedQuote = evaluateQuoteContract({ quote: { price: 101, currency: 'USD' }, artifact: { currency: 'USD' } });
  assert(!undocumentedQuote.admissible && undocumentedQuote.reason === 'quote-observed-time-missing',
    'P1174 G-SCR-QUOTE-ATOMIC: a price without an observation time is not an admissible quote');
  const unprovenConflict = evaluateQuoteContract({ quote: { price: 101, currency: 'KRW', observedAt: '2026-08-25T23:55:00Z' }, artifact: { currency: 'USD' } });
  assert(!unprovenConflict.admissible && unprovenConflict.reason === 'quote-currency-conflict-without-identity-proof',
    'P1174 G-SCR-QUOTE-ATOMIC: a conflicting currency stays rejected without identity proof');

  // ── P1180 (24 R24-04 / 07 W07-G): observationSetId · calculationInputId · resultId 분리 ──
  // ① 관측 정체성 = 도착한 관측 집합. live mcap이 채택돼도(행·중첩 readiness가 바뀌어도)
  //    observation identity는 움직이지 않는다 — 24가 합성 재현한 반증(snapshotId 3bef→352b).
  {
    const mcapRead = async (marketCap) => createScreenerProvider({
      httpClient: { requestJson: async (requestUrl) => ({ ok: true, data: requestUrl.includes('screener-universe') ? d06Universe : requestUrl.includes('model-validation') ? modelFixture : d06Artifact }) },
      readLiveData: () => ({ AAPL: { ...d06Quote({ currency: 'USD' }).AAPL, marketCap } }),
      clock: { now: () => Date.parse('2026-08-26T00:00:00Z') }
    }).readCurrent();
    const mcapSmall = await mcapRead(1e9);
    const mcapLarge = await mcapRead(10e9);
    assert(mcapSmall.rows[0].mcap === 1 && mcapLarge.rows[0].mcap === 10,
      'P1180 G-SCR-IDENTITY: fixture adopts the live market cap so the identity check discriminates',
      [mcapSmall.rows[0].mcap, mcapLarge.rows[0].mcap]);
    assert(stableHash(snapshotIdentityRows(mcapSmall.rows)) === stableHash(snapshotIdentityRows(mcapLarge.rows)),
      'P1180 G-SCR-IDENTITY: a live mcap tick (including nested readiness) cannot move the row observation projection');
    assert(mcapSmall.snapshotId === mcapLarge.snapshotId,
      'P1180 G-SCR-IDENTITY: a live mcap tick cannot move the observation set identity',
      [mcapSmall.snapshotId, mcapLarge.snapshotId]);
  }
  // ② publication member revision도 관측 집합이다 — 행 값이 그대로여도 model-validation revision이
  //    바뀌면 observation identity가 갈라져야 07 fixture "model validation 변경 → 해당 ID 단계 변경".
  {
    const mvRead = async (observedAt) => createScreenerProvider({
      httpClient: { requestJson: async (requestUrl) => ({ ok: true, data: requestUrl.includes('screener-universe') ? d06Universe : requestUrl.includes('model-validation') ? { schemaVersion: 'model-validation.v1', status: 'BLOCKED', observedAt } : d06Artifact }) },
      readLiveData: () => ({}),
      clock: { now: () => Date.parse('2026-08-26T00:00:00Z') }
    }).readCurrent();
    const mvOld = await mvRead('2026-08-13T00:00:00+09:00');
    const mvNew = await mvRead('2026-08-20T00:00:00+09:00');
    assert(stableHash(snapshotIdentityRows(mvOld.rows)) === stableHash(snapshotIdentityRows(mvNew.rows)),
      'P1180 G-SCR-IDENTITY: the model-validation revision does not touch any row value');
    assert(mvOld.snapshotId !== mvNew.snapshotId,
      'P1180 G-SCR-IDENTITY: a model-validation revision change still moves the observation identity',
      [mvOld.snapshotId, mvNew.snapshotId]);
  }
  // ③ 계산 정체성 = 관측 + 정의 + 엔진 + factor 입력 정책 + 실제로 소비한 live 키.
  //    live_capture에서 mcap tick은 새 계산 입력/새 resultId를 만들고, display-only 오버레이는
  //    만들지 않는다(07: "계산에 소비하지 않은 UI-only quote 오버레이는 계산 입력 해시에 넣지 않는다").
  {
    const baseInput = { definition, rows, snapshotId: 'fixture-snapshot', providerSet: ['fixture'] };
    const baseRun = runScreen(baseInput);
    const rerun = runScreen(baseInput);
    assert(baseRun.run.calculationInputId && baseRun.run.factorInputPolicy === 'live_capture'
      && baseRun.run.calculationInputId === rerun.run.calculationInputId && baseRun.resultHash === rerun.resultHash,
      'P1180 G-SCR-CALCID: identical observation set, definition and engine produce one calculation identity',
      baseRun.run.calculationInputId);
    const mcapTicked = runScreen({ ...baseInput, rows: rows.map((row) => ({ ...row, mcap: (row.mcap || 100) * 10 })) });
    assert(mcapTicked.run.calculationInputId !== baseRun.run.calculationInputId,
      'P1180 G-SCR-CALCID: under live_capture a live mcap tick mints a new calculation input identity');
    assert(mcapTicked.resultHash !== baseRun.resultHash,
      'P1180 G-SCR-CALCID: the mcap-driven calculation identity change flows into a new result identity');
    const diagTicked = runScreen({ ...baseInput, rows: rows.map((row) => ({ ...row, liveQuoteDiagnostic: { diagnosticPrice: row.price + 7 }, livePriceRejectedReason: 'fixture-tick', priceCurrencyConflict: true, nativeMarketCap: { value: 42, currency: 'USD' } })) });
    assert(diagTicked.run.calculationInputId === baseRun.run.calculationInputId && diagTicked.resultHash === baseRun.resultHash,
      'P1180 G-SCR-CALCID: display-only overlay ticks cannot mint a calculation identity');
    const otherDefinition = createScreenDefinition({ ...definition, screenId: 'fixture-screen-b' });
    const otherRun = runScreen({ ...baseInput, definition: otherDefinition });
    assert(otherRun.run.calculationInputId !== baseRun.run.calculationInputId && otherRun.run.snapshotId === baseRun.run.snapshotId,
      'P1180 G-SCR-CALCID: a definition change separates calculation identity from observation identity');
    const priceDefinition = createScreenDefinition({
      screenId: 'price-read-screen', name: 'Price read', objective: 'contract-test',
      filtersAST: { type: 'range', field: 'price.close', min: 0, nullPolicy: 'unknown' },
      requiredFields: ['price.close']
    });
    const priceBase = runScreen({ definition: priceDefinition, rows, snapshotId: 'fixture-snapshot' });
    const priceTicked = runScreen({ definition: priceDefinition, rows: rows.map((row) => ({ ...row, price: (row.price || 100) + 1, priceRevision: 'fixture-price-tick' })), snapshotId: 'fixture-snapshot' });
    assert(priceBase.run.calculationInputId !== priceTicked.run.calculationInputId,
      'P1180 G-SCR-CALCID: a definition that reads price consumes the live price envelope into its identity');
  }
  // ④ 기존 capture의 저장 ID·결과는 보존한다 — screen-engine.v5 record는 legacy_identity_semantics로
  //    자기 공식에서 검증되고, 변조는 여전히 content hash로 거부된다.
  {
    const legacyResult = runScreen({ definition, rows, snapshotId: 'legacy-fixture', providerSet: ['fixture'], engineVersion: 'screen-engine.v5', legacyResultIdentity: true });
    assert(legacyResult.run.calculationInputId == null && legacyResult.run.factorInputPolicy == null,
      'P1180 G-SCR-REPLAY: legacy runs keep their original identity shape');
    assert(validateScreenRun(legacyResult.run).ok,
      'P1180 G-SCR-REPLAY: legacy runs remain valid under legacy_identity_semantics', legacyResult.run);
    const legacyRecord = JSON.parse(JSON.stringify({
      schemaVersion: 'screener-run-record.v1',
      definition, rows, snapshotId: 'legacy-fixture', providerSet: ['fixture'], metadata: {},
      engineVersion: 'screen-engine.v5',
      run: legacyResult.run
    }));
    legacyRecord.contentHash = stableHash(legacyRecord);
    const replayedLegacy = replayScreenRun(legacyRecord);
    assert(replayedLegacy.resultHash === legacyResult.resultHash && replayedLegacy.run.calculationInputId == null,
      'P1180 G-SCR-REPLAY: a screen-engine.v5 record replays under its own stored semantics');
    let legacyTamperRejected = false;
    try { replayScreenRun({ ...legacyRecord, rows: [{ ...legacyRecord.rows[0], ret3m: -999 }] }); } catch (_) { legacyTamperRejected = true; }
    assert(legacyTamperRejected, 'P1180 G-SCR-REPLAY: tampering a legacy record still fails its content hash');
  }
  // ⑤ 6 preset에 유효한 ranked/pass/fail/unavailable 행 — preview=execute, Why 설명, 저장/replay.
  {
    const goodRow = fixtureRow('PGOOD', 'US', 0);
    const badRow = { ...fixtureRow('PFAIL', 'US', 5), rank: 10, ret3m: -8, ret1m: -5, pctSma50: -6, pctSma200: -9, vol: 60, roe: -3, margin: -12, revGrowth: -20, vcpScore: 5, vcpStage: 'not_stage2', breakoutAgo: 10, rvol20: 0.3, kalmanVel: 0.1, ema8: 90, ema21: 95 };
    const gapRow = fixtureRow('PGAP', 'US', 9);
    const gapRequired = ['price.ret1m', 'price.ret3m', 'price.pctSma50', 'price.pctSma200', 'price.rsi14', 'price.volatility', 'price.rvol20', 'quality.roe', 'quality.margin', 'quality.revGrowth', 'technical.kalmanVelocity', 'technical.vcpScore', 'technical.vcpStage', 'technical.breakoutAgo', 'technical.ema8', 'technical.ema21'];
    const gapRowKeys = new Set(gapRequired.map((fieldId) => SCREENER_FIELD_REGISTRY.get(fieldId)?.rowKey).filter(Boolean));
    for (const rowKey of gapRowKeys) gapRow[rowKey] = null;
    gapRow.fieldReadiness = {
      ...gapRow.fieldReadiness,
      fields: Object.fromEntries(Object.entries(gapRow.fieldReadiness.fields)
        .map(([fieldId, field]) => gapRequired.includes(fieldId) ? [fieldId, { ...field, value: null, status: 'MISSING' }] : [fieldId, field]))
    };
    const presetRows = [goodRow, badRow, gapRow];
    for (const preset of createDefaultScreenDefinitions()) {
      // The breakout preset reads sessions since the breakout day: 2 passes, 10 (none in the scan) is rejected, and a
      // row from an artifact without the field is unavailable, never a rejection.
      const input = { definition: preset, rows: presetRows, snapshotId: 'preset-valid-set', providerSet: ['fixture'] };
      if (preset.screenId === 'preset-breakout-volume') {
        const { breakoutAgo: _absent, ...oldRow } = goodRow;
        const oldFields = Object.fromEntries(Object.entries(goodRow.fieldReadiness.fields).filter(([fieldId]) => fieldId !== 'technical.breakoutAgo'));
        const old = runScreen({ ...input, rows: [{ ...oldRow, fieldReadiness: { ...goodRow.fieldReadiness, fields: oldFields } }] });
        assert(old.passed.length === 0 && old.rejected.length === 0 && old.unavailable.length === 1, 'v60.16 the breakout preset reads unavailable, not zero matches, on an artifact without breakoutAgo');
      }
      const preview = runScreen(input);
      const executed = runScreen(input);
      assert(preview.resultHash === executed.resultHash && preview.run.calculationInputId === executed.run.calculationInputId,
        `P1180 G-SCR-PRESET: preview and execute agree for ${preset.screenId}`);
      const symbolOf = (row) => row.sym || row.symbol;
      assert(preview.passed.some((row) => symbolOf(row) === 'PGOOD' && row.screenRank != null),
        `P1180 G-SCR-PRESET: ${preset.screenId} yields a ranked passing row`);
      assert(preview.rejected.some((row) => symbolOf(row) === 'PFAIL'),
        `P1180 G-SCR-PRESET: ${preset.screenId} yields a rejected row`);
      assert(preview.unavailable.some((row) => symbolOf(row) === 'PGAP'),
        `P1180 G-SCR-PRESET: ${preset.screenId} yields an unavailable row`);
      const goodExplanation = preview.rows.find((row) => symbolOf(row) === 'PGOOD')?.rankExplanation;
      assert(goodExplanation && goodExplanation.status === 'explained' && goodExplanation.instrumentId
        && Array.isArray(goodExplanation.passedGates) && Array.isArray(goodExplanation.missingEvidence),
        `P1180 G-SCR-PRESET: ${preset.screenId} Why explanation is present for the passing row`);
      const record = captureScreenRun(input, executed);
      const replayed = replayScreenRun(JSON.parse(JSON.stringify(record)));
      assert(replayed.resultHash === executed.resultHash && replayed.run.calculationInputId === executed.run.calculationInputId,
        `P1180 G-SCR-PRESET: ${preset.screenId} save/replay reproduces the stored calculation identity`);
    }
  }

  let liveReads = 0;
  const oneSnapshotProvider = createScreenerProvider({
    httpClient: { requestJson: async url => ({ ok: true, data: url.includes('screener-universe') ? providerUniverse : providerArtifact }) },
    readLiveData: () => { liveReads++; return {}; },
    clock: { now: () => Date.parse('2026-08-26T00:00:00Z') }
  });
  await oneSnapshotProvider.readCurrent();
  assert(liveReads === 1, 'G-SCR-SNAPSHOT: one provider read uses one coherent live-data snapshot');
  const batchSymbols = Array.from({ length: 65 }, (_, index) => `B${index}`);
  const batchArtifact = { ...providerArtifact, data: Object.fromEntries(batchSymbols.map(symbol => [symbol, { ...providerArtifact.data.AAA, price: 100, currency: 'USD' }])) };
  const batchUniverse = { ...providerUniverse, universe: batchSymbols.map(sym => ({ sym, currency: 'USD', index: 'NASDAQ100' })) };
  const liveBatch = Object.fromEntries(batchSymbols.map(sym => [sym, { price: 110, currency: 'USD', observedAt: '2026-08-25T23:55:00Z', fetchedAt: '2026-08-25T23:56:00Z', revisionId: 'fixture-live-v1', freshnessMs: 15 * 60 * 1000, rightsId: 'VERIFIED', sourceKind: 'T2_LICENSED', allowedUse: 'decision', allowedUseCeiling: 'decision', quality: { allowedUse: true, decisionUse: true, status: 'current', stale: false } }]));
  let preparationYields = 0;
  const batchOutput = await createScreenerProvider({
    httpClient: { requestJson: async url => ({ ok: true, data: url.includes('universe') ? batchUniverse : batchArtifact }) },
    clock: { now: () => Date.parse('2026-08-26T00:00:00Z') },
    readLiveData: () => liveBatch,
    yieldImpl: async () => { preparationYields++; Object.values(liveBatch).forEach(row => { row.price = 999; }); }
  }).readCurrent();
  assert(preparationYields >= 2 && batchOutput.rows.every(row => row.price === 110), 'G-SCR-SNAPSHOT: chunked preparation preserves one quote cut across yielding');
  const referencePublicationRevisions = Object.fromEntries(batchOutput.metadata.publicationSet.members.map((entry) => [entry.member, entry.revision]));
  assert(batchOutput.snapshotId === `screener-snapshot-${referenceHash({ revision: batchArtifact.asOf, source: batchArtifact.source, publicationRevisions: referencePublicationRevisions, rows: snapshotIdentityRows(batchOutput.rows) })}`, 'P1177/P1180 G-SCR-HASH: provider snapshot retains the content identifier over the artifact-derived row projection and publication revisions');
  const batchAbort = new AbortController();
  let cancelledBatch = false;
  try {
    await createScreenerProvider({
      httpClient: { requestJson: async url => ({ ok: true, data: url.includes('universe') ? batchUniverse : batchArtifact }) },
      yieldImpl: async () => batchAbort.abort()
    }).readCurrent({ signal: batchAbort.signal });
  } catch (error) { cancelledBatch = error.name === 'AbortError'; }
  assert(cancelledBatch, 'G-SCR-SNAPSHOT: cancelled preparation does not publish partial rows');
  assert(filterRows([krCurrency], capDocument('MEGA')).length === 0, 'G-SCR-UNITS: native currency display cannot satisfy USD cap filter');
  assert(filterRows([{ sym: 'MISSING', mcap: null }, { sym: 'SMALL', mcap: 1 }], capDocument('SMALL')).map(row => row.sym).join(',') === 'SMALL', 'G-SCR-FILTER: missing market cap does not become a small cap');
  assert(filterRows([{ sym: 'BOUNDARY', mcap: 10 }], capDocument('MID')).length === 0, 'G-SCR-FILTER: market-cap buckets do not overlap at 10 billion');

  // G-SCR-RENDER: sortRows computes each row's key once (and reads a single display value for non-live columns); the
  // order must equal the per-comparison comparator over the full display row (liveRow) it replaced — price and 시총
  // with a live overlay (one quote in a conflicting currency), the gated registry fields, factors, rank and 확장배수.
  {
    const sortSymbols = Object.keys(artifact.data).slice(0, 80);
    const sortUniverse = { meta: { currentness: 'CURRENT', lastBulkUpdate: artifact.asOf, staleAfterDays: 30 }, universe: sortSymbols.map((sym) => ({ sym, name: sym, sector: artifact.data[sym]?.sector || null, index: 'SP500' })) };
    const sortArtifact = { ...artifact, data: Object.fromEntries(sortSymbols.map((sym) => [sym, artifact.data[sym]])) };
    const sortSource = (await createScreenerProvider({
      httpClient: { requestJson: async (url) => ({ ok: true, data: url.includes('screener-universe') ? sortUniverse : sortArtifact }) },
      clock: { now: () => Date.parse(artifact.asOf) + 3600000 }
    }).readCurrent()).rows;
    const scored = computeFactorRanks({ rows: sortSource.map(calculationRow), now: Date.parse(artifact.asOf) + 3600000 });
    const bySym = new Map((scored.rows || []).map((row) => [row.sym, row]));
    const sortInput = sortSource.map((row, index) => ({ ...row, ...(bySym.get(row.sym) || {}), sym: row.sym, symbol: row.symbol, screenStatus: index % 9 === 0 ? 'rejected' : index % 7 === 0 ? 'unavailable' : 'passed', adrPct: index % 5 ? 2 + (index % 4) : null }));
    const sortLive = Object.fromEntries(sortInput.slice(0, 30).map((row, index) => [row.sym, { price: 50 + (index % 6), currency: index === 3 ? 'KRW' : 'USD', marketCap: index * 7e9, marketCapCurrency: 'USD', observedAt: artifact.asOf }]));
    const readSortLive = () => sortLive;
    const referenceSort = (rows, column, ascending) => rows.map((row) => ({ row, view: liveRow(row, readSortLive) })).sort(({ view: a }, { view: b }) => {
      const factorColumn = ['momentum', 'trend', 'lowvol', 'value', 'quality', 'kalman'].includes(column);
      let av = factorColumn ? a.factorScores?.[column] : a[column];
      let bv = factorColumn ? b.factorScores?.[column] : b[column];
      if (column === 'price') { av = a.price; bv = b.price; }
      if (column === 'extension') { av = extensionMultiple(a); bv = extensionMultiple(b); }
      if (column === 'fwdPe') { av = forwardPe(a); bv = forwardPe(b); }
      if (column === 'mcap') { av = capFilterValue(a); bv = capFilterValue(b); }
      if (column === 'rank') { av = visibleRank(a); bv = visibleRank(b); }
      const missing = (value) => value == null || value === '' || (typeof value === 'number' && !Number.isFinite(value));
      if (missing(av) || missing(bv)) return missing(av) === missing(bv) ? 0 : missing(av) ? 1 : -1;
      if (typeof av === 'string') av = av.toUpperCase();
      if (typeof bv === 'string') bv = bv.toUpperCase();
      const comparison = av > bv ? 1 : av < bv ? -1 : 0;
      return ascending ? comparison : -comparison;
    }).map((entry) => entry.row.sym).join(',');
    const sortColumns = ['rank', 'screenRank', 'price', 'mcap', 'extension', 'fwdPe', 'ret1m', 'ret3m', 'ret6m', 'rsi', 'pctSma50', 'pctFrom52wHigh', 'vcpScore', 'pe', 'roe', 'sym', 'name', 'sector', 'momentum', 'trend', 'lowvol', 'value', 'quality', 'kalman'];
    const sortMismatches = sortColumns.flatMap((column) => [true, false].filter((ascending) => sortRows(sortInput, column, ascending, readSortLive).map((row) => row.sym).join(',') !== referenceSort(sortInput, column, ascending)).map((ascending) => `${column}:${ascending ? 'asc' : 'desc'}`));
    assert(sortSource.length === sortSymbols.length && !sortMismatches.length, 'G-SCR-RENDER: precomputed sort keys keep the display-row comparator order for every sortable column', { rows: sortSource.length, mismatches: sortMismatches });
  }

  // ── P1171 (15 D05): instrument registry ─────────────────────────────────────────────────────
  // The published universe carries only sym/name/sector/index/memo, so MIC/assetType/share class
  // have no source. Identity is resolved from declared entries that carry a source, the inference
  // axes stay marked inferred, and an unresolved symbol stays UNKNOWN instead of being guessed.
  const registry = parseInstrumentRegistry({ entries: DECLARED_INSTRUMENT_ENTRIES });
  const declaredEtf = resolveInstrument({ symbol: 'SPY', market: 'US', publishedName: 'SPDR S&P 500 ETF', registry });
  assert(declaredEtf.verification === 'VERIFIED' && declaredEtf.assetType === 'ETF', 'P1171 G-SCR-REGISTRY: a declared entry with matching evidence resolves VERIFIED', JSON.stringify(declaredEtf));
  assert(declaredEtf.verificationDetail.mic === 'UNKNOWN', 'P1171 G-SCR-REGISTRY: an unpopulated axis stays UNKNOWN inside a verified entry', JSON.stringify(declaredEtf.verificationDetail));
  const staleDeclaration = resolveInstrument({ symbol: 'SPY', market: 'US', publishedName: 'Renamed Fund', registry });
  assert(staleDeclaration.verification === 'UNKNOWN' && staleDeclaration.assetType === null, 'P1171 G-SCR-REGISTRY: a declaration whose published name changed falls back to UNKNOWN', JSON.stringify(staleDeclaration));
  const undeclared = resolveInstrument({ symbol: 'NVDA', market: 'US', publishedName: 'NVIDIA', registry });
  assert(undeclared.verification === 'UNKNOWN' && undeclared.assetType === null && undeclared.mic === null, 'P1171 G-SCR-REGISTRY: an undeclared symbol is not filled with a guess', JSON.stringify(undeclared));
  assert(undeclared.verificationDetail.currency === 'INFERRED', 'P1171 G-SCR-REGISTRY: a suffix-derived currency stays inferred, not verified', JSON.stringify(undeclared.verificationDetail));
  // A name-substring rule misreads common stock as a fund ("Netflix" contains "etf", "Northern
  // Trust" contains "trust"), so classification must never come from the name alone.
  for (const [symbol, name] of [['NFLX', 'Netflix'], ['NTRS', 'Northern Trust']]) {
    const resolved = resolveInstrument({ symbol, market: 'US', publishedName: name, registry });
    assert(resolved.assetType === null && resolved.verification === 'UNKNOWN', `P1171 G-SCR-REGISTRY: a name substring must not classify ${symbol}`, JSON.stringify(resolved));
  }
  assert(analysisEligibilityFor('ETF').financialRatios === 'NOT_APPLICABLE' && analysisEligibilityFor('EQUITY').financialRatios === 'ELIGIBLE' && analysisEligibilityFor(null).financialRatios === 'UNKNOWN',
    'P1171 G-SCR-REGISTRY: analysis eligibility is decided per asset type and fails closed when unverified');

  const universePayload = JSON.parse(fs.readFileSync(new URL('../public-data/screener-universe.json', import.meta.url), 'utf8'));
  const universeByName = new Map((universePayload.universe || []).map((row) => [String(row?.sym || '').toUpperCase(), String(row?.name || '')]));
  for (const entry of DECLARED_INSTRUMENT_ENTRIES) {
    if (entry.evidence?.basis !== 'published-name') continue;
    assert(universeByName.get(entry.symbol) === entry.evidence.name,
      `P1171 G-SCR-REGISTRY: the declared evidence for ${entry.symbol} must still match the published universe`,
      `declared=${entry.evidence.name} published=${universeByName.get(entry.symbol)}`);
  }
  const providerSource = fs.readFileSync(new URL('../src/data/providers/screener.js', import.meta.url), 'utf8');
  for (const token of ['resolveInstrument(', 'INSTRUMENT_REGISTRY', 'analysisEligibilityFor(', 'assetTypeVerification', 'registrySource']) {
    assert(providerSource.includes(token), `P1171 G-SCR-REGISTRY: the screener provider must consume the registry (${token} missing)`);
  }

  // One freshness rule for annual filing figures. The registry's calculation budget equals the factor ranker's
  // 456-day period rule (30/90 days nulled PER·ROE before the ranker saw them), and funds, SPACs and sub-$1M 확장 rows
  // leave the ranked population but stay as rows with a null rank and the reason.
  for (const fieldId of ['valuation.pe', 'valuation.pb', 'quality.roe', 'quality.margin', 'quality.revGrowth']) {
    assert(SCREENER_FIELD_REGISTRY.get(fieldId)?.freshnessBudgetMs === FUNDAMENTAL_MAX_PERIOD_AGE_DAYS * 86400000, `P1872 ${fieldId} calculation budget must be the 456-day fundamental rule`, String(SCREENER_FIELD_REGISTRY.get(fieldId)?.freshnessBudgetMs));
  }
  const exclusionCases = [
    [{ index: 'ETF', name: 'iShares 1-3Y Treasury' }, 'fund'],
    [{ name: 'Armada Acquisition Corp. III' }, 'spac'],
    [{ name: 'StoneBridge Acquisition II Corporation' }, 'spac'],
    [{ name: 'Ares Capital Corporation' }, null],
    // SIC: SEC SIC 6770 OR the name rule — SIC catches SPACs without "Acquisition" in the name, and pre-merger
    // SPACs filed under a target-industry code (Plum Acquisition Corp. IV, 4911) still leave by name.
    [{ name: 'Churchill Capital Corp XI', sic: '6770' }, 'spac'],
    [{ name: 'Talon Capital Corp', sic: '6770' }, 'spac'],
    [{ name: 'Plum Acquisition Corp. IV', sic: '4911' }, 'spac'],
    [{ name: 'Northgate Capital Corp', sic: '7372' }, null],
    [{ name: 'Talon Capital Corp.' }, null],
    [{ name: 'Northern Trust' }, null],
    [{ name: 'Small Co', universeTier: 'extended', dollarVolume30d: EXTENDED_MIN_DOLLAR_VOLUME_30D - 1 }, 'illiquid'],
    [{ name: 'Small Co', universeTier: 'extended', dollarVolume30d: null }, null],
    [{ name: 'Core Co', dollarVolume30d: 1000 }, null]
  ];
  for (const [row, expected] of exclusionCases) assert(rankingPopulationExclusion(row) === expected, `P1872 population exclusion ${row.name} -> ${expected}`, String(rankingPopulationExclusion(row)));
  // A stock under a cash offer (AES 2.54% vol / 0.32% ADR on 2026-11-16) leaves the ranking; both lines must hold and
  // both inputs be present (GSAT 10.0 / 1.29 and a quiet utility with no ADR stay ranked).
  const pinnedCases = [
    [{ name: 'AES Corp', vol: 2.54, adrPct: 0.32 }, 'pinned'],
    [{ name: 'Edge Co', vol: RULES.rankingPopulation.pinned.volAtMost, adrPct: RULES.rankingPopulation.pinned.adrPctAtMost }, 'pinned'],
    [{ name: 'Globalstar', vol: 10.0, adrPct: 1.29 }, null],
    [{ name: 'Low vol wide range', vol: 7, adrPct: 1.3 }, null],
    [{ name: 'Tight range high vol', vol: 12, adrPct: 0.8 }, null],
    [{ name: 'No range', vol: 2, adrPct: null }, null]
  ];
  for (const [row, expected] of pinnedCases) assert(rankingPopulationExclusion(row) === expected, `v60.26 deal-pinned exclusion ${row.name} -> ${expected}`);
  const exclusionRows = Array.from({ length: 8 }, (_, index) => ({ sym: `EQ${index}`, name: `Equity ${index}`, sector: 'Tech', ret1m: index, ret3m: index * 2, ret6m: index * 3, vol: 20 + index, pctSma50: index, pctSma200: index }));
  exclusionRows.push({ sym: 'BOND', name: 'Bond ETF', index: 'ETF', sector: 'ETF', ret1m: 0.1, ret3m: 0.2, ret6m: 0.3, vol: 2, pctSma50: 0, pctSma200: 0 });
  const excludedResult = computeFactorRanks({ rows: exclusionRows, weights: { momentum: 1, lowvol: 1 }, weightsPolicy: 'explicit', now: 0 });
  const bond = excludedResult.rows.find((row) => row.sym === 'BOND');
  assert(excludedResult.populationExclusions?.fund === 1 && bond?.rank === null && bond?.rankingEligibility === 'population-excluded' && bond?.populationExclusion === 'fund' && excludedResult.inputAudit?.eligibleRows === 8,
    'P1872 a fund stays as a row with a null rank and its reason and never enters the percentile denominator', JSON.stringify({ excl: excludedResult.populationExclusions, bond, eligible: excludedResult.inputAudit?.eligibleRows }));
  // 2026-10-17 audit: a Tokyo/Taiwan listing leaves the US cross-section with its reason, not silently.
  const foreignResult = computeFactorRanks({ rows: [...exclusionRows, { sym: '8035.T', name: 'Tokyo Electron', listingMarket: 'INTL', sector: 'Tech', ret1m: 1, ret3m: 2, ret6m: 3, vol: 30, pctSma50: 1, pctSma200: 1 }], weights: { momentum: 1, lowvol: 1 }, weightsPolicy: 'explicit', now: 0 });
  const tokyo = foreignResult.rows.find((row) => row.sym === '8035.T');
  assert(foreignResult.populationExclusions?.foreign === 1 && tokyo?.rank === null && tokyo?.populationExclusion === 'foreign' && foreignResult.inputAudit?.eligibleRows === 8,
    'audit 2026-10-17 a foreign listing stays as a row with a null rank and the foreign reason', JSON.stringify({ excl: foreignResult.populationExclusions, tokyo }));
  // A deal-pinned row stays visible with its reason and stays out of the sector statistics, so the ordinary
  // rows rank exactly as they would without it (it topped the 저변동 preset and ranked AES #2 of 821).
  const pinnedResult = computeFactorRanks({ rows: [...exclusionRows, { sym: 'AES', name: 'AES Corp', sector: 'Tech', ret1m: 3, ret3m: 6, ret6m: 9, vol: 2.54, adrPct: 0.32, pctSma50: 1, pctSma200: 1 }], weights: { momentum: 1, lowvol: 1 }, weightsPolicy: 'explicit', now: 0 });
  const pinnedRow = pinnedResult.rows.find((row) => row.sym === 'AES');
  const ordinaryRanks = (result) => JSON.stringify(result.rows.filter((row) => row.sym.startsWith('EQ')).map((row) => [row.sym, row.rank, row.factorScores?.lowvol]));
  assert(pinnedResult.populationExclusions?.pinned === 1 && pinnedRow?.rank === null && pinnedRow?.populationExclusion === 'pinned' && pinnedResult.inputAudit?.eligibleRows === 8 && ordinaryRanks(pinnedResult) === ordinaryRanks(excludedResult),
    'v60.26 a deal-pinned stock stays as a row with a null rank and the pinned reason and never enters the sector statistics');

  const report = { schemaVersion: 'screener-workbench-ci.v1', generatedAt: new Date().toISOString(), status: failures.length ? 'FAIL' : 'PASS', checks, failures, baseline: { universe: artifact.universe, ok: artifact.ok, fundamentalCoveragePct: artifact.fundamentalCoveragePct }, fieldRegistry: registryCheck.size, presetCount: presetsA.length };
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  if (failures.length) process.exitCode = 1;
}

run().catch((error) => {
  process.stderr.write(`screener workbench contract check crashed: ${error?.stack || error}\n`);
  process.exitCode = 1;
});
