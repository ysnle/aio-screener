import {
  isFiniteNumber,
  parseFiniteNumber,
  type AdmissionState,
  type IsoDay,
  type LeafTrace,
  type MarketCode,
  type NullPolicy,
  type RowEvaluation,
  type ScreenConditionNode,
  type ScreenDefinition,
  type ScreenRunResult,
  type ScreenerFunnel,
  type SessionDiffEntry,
  type SessionDiffFlip,
  type SessionDiffResult,
} from '@aio/contracts';
import { countTradingSessionsBetween, resolveMarketCalendarSession } from '../calendar/sessions';

export const SCREEN_ENGINE_VERSION = 'screen-engine.v8-ts' as const;

export type ScreenRowData = Readonly<Record<string, unknown>> & {
  readonly symbol: string;
};

/** Pure deterministic string hash (dual FNV-1a 32-bit lanes) — identical in Node and Browser. */
export function stableHash(input: unknown): string {
  const text = canonicalJson(input);
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(obj[k])}`).join(',')}}`;
}

function readField(row: ScreenRowData, field: string): unknown {
  if (!field) return null;
  if (Object.prototype.hasOwnProperty.call(row, field)) {
    return row[field];
  }
  const parts = field.split('.');
  let cursor: unknown = row;
  for (const part of parts) {
    if (cursor === null || typeof cursor !== 'object') return null;
    cursor = (cursor as Record<string, unknown>)[part];
  }
  return cursor ?? null;
}

function toTraceValue(value: unknown): number | string | boolean | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' || typeof value === 'boolean') return value;
  return null;
}

interface InternalEvalResult {
  readonly state: AdmissionState;
  readonly reason: string | null;
  /** True when the verdict came from a missing value's explicit nullPolicy (NOT must not flip it). */
  readonly decidedByMissing: boolean;
}

function evaluateNullPolicy(field: string, policy: NullPolicy): InternalEvalResult {
  if (policy === 'pass') return { state: 'pass', reason: null, decidedByMissing: true };
  if (policy === 'reject') return { state: 'fail', reason: `${field}:missing`, decidedByMissing: true };
  return { state: 'unknown', reason: `${field}:missing`, decidedByMissing: true };
}

function invertObserved(result: InternalEvalResult): InternalEvalResult {
  if (result.decidedByMissing || result.state === 'unknown') return result;
  return result.state === 'pass'
    ? { state: 'fail', reason: 'not:matched', decidedByMissing: false }
    : { state: 'pass', reason: null, decidedByMissing: false };
}

function evaluateLeaf(
  node: Extract<ScreenConditionNode, { type: 'range' | 'enum' | 'exists' }>,
  row: ScreenRowData,
  defaultNullPolicy: NullPolicy,
): { readonly result: InternalEvalResult; readonly actual: number | string | boolean | null; readonly missingPolicy: NullPolicy | null } {
  const raw = readField(row, node.field);
  const policy = node.nullPolicy ?? defaultNullPolicy;

  if (raw === null || raw === undefined || raw === '') {
    return {
      result: evaluateNullPolicy(node.field, policy),
      actual: null,
      missingPolicy: policy,
    };
  }

  if (node.type === 'exists') {
    return {
      result: { state: 'pass', reason: null, decidedByMissing: false },
      actual: toTraceValue(raw),
      missingPolicy: null,
    };
  }

  if (node.type === 'enum') {
    const matched = node.values.includes(String(raw));
    return {
      result: matched
        ? { state: 'pass', reason: null, decidedByMissing: false }
        : { state: 'fail', reason: `${node.field}:enum`, decidedByMissing: false },
      actual: toTraceValue(raw),
      missingPolicy: null,
    };
  }

  // range
  const num = parseFiniteNumber(raw);
  if (num === null) {
    return {
      result: evaluateNullPolicy(node.field, policy),
      actual: null,
      missingPolicy: policy,
    };
  }
  const inclusive = node.inclusive !== false;
  const lowerOk = node.min == null || (inclusive ? num >= node.min : num > node.min);
  const upperOk = node.max == null || (inclusive ? num <= node.max : num < node.max);
  return {
    result:
      lowerOk && upperOk
        ? { state: 'pass', reason: null, decidedByMissing: false }
        : { state: 'fail', reason: `${node.field}:range`, decidedByMissing: false },
    actual: num,
    missingPolicy: null,
  };
}

/**
 * 3-valued logic evaluator with De Morgan NOT pushdown:
 * - NOT pushes down to observed leaves; `and` <-> `or` swap under negation.
 * - Missing leaves preserve their explicit nullPolicy at every depth:
 *   NOT(missing under 'reject') stays 'fail', NOT(missing under 'pass') stays 'pass',
 *   NOT(missing under 'unknown') stays 'unknown'.
 */
function evaluateNode(
  node: ScreenConditionNode,
  row: ScreenRowData,
  defaultNullPolicy: NullPolicy,
  trace: LeafTrace[] | null,
  negated: boolean,
): InternalEvalResult {
  if (node.type === 'not') {
    return evaluateNode(node.child, row, defaultNullPolicy, trace, !negated);
  }

  if (node.type === 'and' || node.type === 'or') {
    const results = node.children.map((child) => evaluateNode(child, row, defaultNullPolicy, trace, negated));
    const isConjunction = (node.type === 'and') !== negated;
    if (results.length === 0) {
      return {
        state: isConjunction ? 'pass' : 'fail',
        reason: null,
        decidedByMissing: false,
      };
    }
    if (isConjunction) {
      const failItem = results.find((r) => r.state === 'fail');
      if (failItem) return { state: 'fail', reason: failItem.reason ?? 'and:failed', decidedByMissing: failItem.decidedByMissing };
      const unknownItem = results.find((r) => r.state === 'unknown');
      if (unknownItem) return { state: 'unknown', reason: unknownItem.reason ?? 'and:unknown', decidedByMissing: unknownItem.decidedByMissing };
      return { state: 'pass', reason: null, decidedByMissing: results.every((r) => r.decidedByMissing) };
    }
    const passItem = results.find((r) => r.state === 'pass');
    if (passItem) return { state: 'pass', reason: null, decidedByMissing: passItem.decidedByMissing };
    const unknownItem = results.find((r) => r.state === 'unknown');
    if (unknownItem) return { state: 'unknown', reason: unknownItem.reason ?? 'or:unknown', decidedByMissing: unknownItem.decidedByMissing };
    return {
      state: 'fail',
      reason: results.map((r) => r.reason).filter((r): r is string => r !== null).join('|') || 'or:failed',
      decidedByMissing: results.every((r) => r.decidedByMissing),
    };
  }

  const leaf = evaluateLeaf(node, row, defaultNullPolicy);
  const finalResult = negated ? invertObserved(leaf.result) : leaf.result;

  if (trace) {
    trace.push({
      field: node.field,
      type: node.type,
      negated,
      verdict: finalResult.state,
      actualValue: leaf.actual,
      reason: finalResult.reason,
      missingPolicy: leaf.missingPolicy,
      ...(node.type === 'range'
        ? {
            min: node.min ?? null,
            max: node.max ?? null,
            inclusive: node.inclusive !== false,
          }
        : {}),
      ...(node.type === 'enum' ? { values: [...node.values] } : {}),
    });
  }

  return finalResult;
}

function collectFields(definition: ScreenDefinition): Set<string> {
  const fields = new Set<string>();
  const walk = (node: ScreenConditionNode): void => {
    if (node.type === 'and' || node.type === 'or') {
      for (const child of node.children) walk(child);
    } else if (node.type === 'not') {
      walk(node.child);
    } else {
      fields.add(node.field);
    }
  };
  walk(definition.filtersAST);
  for (const gate of definition.hardGates ?? []) walk(gate);
  for (const req of definition.requiredFields ?? []) fields.add(req);
  return fields;
}

export function screenModelFingerprint(definition: ScreenDefinition, rankingIdentity: string | null = null): string {
  const fields = collectFields(definition);
  const readsFactor = (f: string): boolean =>
    f === 'rankPercentile' || f === 'rank' || f === 'factorScores' || f.startsWith('factorScores.');
  const readsRank =
    [...fields].some(readsFactor) || readsFactor(definition.ranking.field);
  return stableHash({
    engine: SCREEN_ENGINE_VERSION,
    ranking: readsRank ? rankingIdentity : null,
  });
}

export function definitionHashOf(definition: ScreenDefinition): string {
  return stableHash({
    screenId: definition.screenId,
    version: definition.version,
    nullPolicy: definition.nullPolicy,
    minCoverage: definition.minCoverage ?? null,
    filtersAST: definition.filtersAST,
    hardGates: definition.hardGates ?? [],
    requiredFields: definition.requiredFields ?? [],
    ranking: definition.ranking,
  });
}

export interface CompiledScreen {
  readonly definition: ScreenDefinition;
  readonly hash: string;
  readonly evaluate: (row: ScreenRowData) => {
    readonly state: AdmissionState;
    readonly decidingReason: string | null;
    readonly missingRequiredFields: readonly string[];
    readonly trace: readonly LeafTrace[];
  };
}

export function compileScreenDefinition(definition: ScreenDefinition): CompiledScreen {
  const hash = definitionHashOf(definition);
  const required = [...new Set(definition.requiredFields ?? [])];
  return {
    definition,
    hash,
    evaluate: (row) => {
      const trace: LeafTrace[] = [];
      const gateResults = (definition.hardGates ?? []).map((gate) =>
        evaluateNode(gate, row, definition.nullPolicy, trace, false),
      );
      const filterResult = evaluateNode(definition.filtersAST, row, definition.nullPolicy, trace, false);
      const missingRequiredFields = required.filter((field) => {
        const val = readField(row, field);
        return val === null || val === undefined || val === '' || (typeof val === 'number' && !Number.isFinite(val));
      });
      const allResults = [...gateResults, filterResult];
      const failItem = allResults.find((r) => r.state === 'fail');
      const unknownItem = allResults.find((r) => r.state === 'unknown');

      if (failItem) {
        return { state: 'fail', decidingReason: failItem.reason, missingRequiredFields, trace };
      }
      if (unknownItem) {
        return { state: 'unknown', decidingReason: unknownItem.reason, missingRequiredFields, trace };
      }
      if (missingRequiredFields.length > 0) {
        return {
          state: 'unknown',
          decidingReason: `${missingRequiredFields[0]}:required`,
          missingRequiredFields,
          trace,
        };
      }
      return { state: 'pass', decidingReason: null, missingRequiredFields, trace };
    },
  };
}

export interface RunScreenParams {
  readonly definition: ScreenDefinition;
  readonly rows: readonly ScreenRowData[];
  readonly snapshotId: string;
  readonly market: MarketCode;
  readonly asOf: IsoDay;
  readonly rankingIdentity?: string | null;
}

interface InternalEvalEntry {
  readonly symbol: string;
  readonly inputIndex: number;
  readonly state: AdmissionState;
  readonly score: number | null;
  readonly rankingState: RowEvaluation['rankingState'];
  readonly decidingReason: string | null;
  readonly missingRequiredFields: string[];
  readonly trace: LeafTrace[];
  readonly observed?: RowEvaluation['observed'];
}

// Keep AND/OR/NOT and hard gates intact. Only missing leaves are undecided.
function observedCondition(node: ScreenConditionNode): ScreenConditionNode {
  if (node.type === 'and' || node.type === 'or') return { ...node, children: node.children.map(observedCondition) };
  if (node.type === 'not') return { ...node, child: observedCondition(node.child) };
  return { ...node, nullPolicy: 'unknown' };
}

export function runScreen(params: RunScreenParams): ScreenRunResult {
  const compiled = compileScreenDefinition(params.definition);
  const modelFingerprint = screenModelFingerprint(params.definition, params.rankingIdentity ?? null);

  let observedScreen: CompiledScreen | undefined;
  const seenSymbols = new Set<string>();
  const dedupedRows: ScreenRowData[] = [];
  for (const row of params.rows) {
    const sym = row.symbol.trim().toUpperCase();
    if (seenSymbols.has(sym)) continue;
    seenSymbols.add(sym);
    dedupedRows.push(row);
  }

  const rawEvals: InternalEvalEntry[] = dedupedRows.map((row, inputIndex) => {
    const res = compiled.evaluate(row);
    let observed: RowEvaluation['observed'];
    if (res.trace.some(t => t.missingPolicy === 'reject' || t.missingPolicy === 'pass')) {
      observedScreen ??= compileScreenDefinition({
        ...params.definition,
        nullPolicy: 'unknown',
        filtersAST: observedCondition(params.definition.filtersAST),
        hardGates: (params.definition.hardGates ?? []).map(observedCondition),
      });
      const { state, decidingReason } = observedScreen.evaluate(row);
      observed = { state, decidingReason };
    }
    const rankScore = parseFiniteNumber(readField(row, params.definition.ranking.field));
    const rankingState: RowEvaluation['rankingState'] =
      res.state !== 'pass' ? 'not_requested' : rankScore === null ? 'unavailable' : 'ranked';
    return {
      symbol: row.symbol.trim().toUpperCase(),
      inputIndex,
      state: res.state,
      score: rankScore,
      rankingState,
      decidingReason: res.decidingReason,
      missingRequiredFields: [...res.missingRequiredFields],
      trace: [...res.trace],
      observed,
    };
  });

  const dir = params.definition.ranking.direction === 'asc' ? 1 : -1;
  const rankable = rawEvals
    .filter((entry): entry is InternalEvalEntry & { readonly score: number } => entry.state === 'pass' && entry.score !== null)
    .sort((a, b) => (a.score - b.score) * dir || a.inputIndex - b.inputIndex);

  const rankByIndex = new Map<number, number>();
  for (let i = 0; i < rankable.length; i += 1) {
    const current = rankable[i];
    const previous = i > 0 ? rankable[i - 1] : undefined;
    if (!current) continue;
    const assigned =
      previous && previous.score === current.score
        ? (rankByIndex.get(previous.inputIndex) ?? i + 1)
        : i + 1;
    rankByIndex.set(current.inputIndex, assigned);
  }

  const stateOrder: Readonly<Record<AdmissionState, number>> = { pass: 0, unknown: 1, fail: 2 };
  const sorted = rawEvals.slice().sort((a, b) => {
    if (a.state !== b.state) return stateOrder[a.state] - stateOrder[b.state];
    if (a.score === null && b.score === null) return a.inputIndex - b.inputIndex;
    if (a.score === null) return 1;
    if (b.score === null) return -1;
    return (a.score - b.score) * dir || a.inputIndex - b.inputIndex;
  });

  const evaluations: RowEvaluation[] = sorted.map((entry) => ({
    symbol: entry.symbol,
    state: entry.state,
    rank: rankByIndex.get(entry.inputIndex) ?? null,
    score: entry.score,
    rankingState: entry.rankingState,
    decidingReason: entry.decidingReason,
    missingRequiredFields: entry.missingRequiredFields,
    trace: entry.trace,
    ...(entry.observed ? { observed: entry.observed } : {}),
  }));

  const passed = rawEvals.filter((e) => e.state === 'pass').length;
  const rejected = rawEvals.filter((e) => e.state === 'fail').length;
  const unknown = rawEvals.filter((e) => e.state === 'unknown').length;
  const ranked = rankByIndex.size;
  const evaluable = passed + rejected;
  const totalUniverse = rawEvals.length;

  const funnel: ScreenerFunnel = {
    totalUniverse,
    evaluable,
    passed,
    rejected,
    unknown,
    ranked,
  };

  const minCoverage = params.definition.minCoverage;
  const coverageShort =
    totalUniverse > 0 &&
    isFiniteNumber(minCoverage) &&
    evaluable / totalUniverse < minCoverage;

  const status: ScreenRunResult['status'] = coverageShort
    ? 'blocked'
    : unknown > 0
      ? evaluable > 0
        ? 'partial'
        : 'unavailable'
      : 'completed';

  const resultHash = stableHash({
    definitionHash: compiled.hash,
    modelFingerprint,
    snapshotId: params.snapshotId,
    rows: evaluations.map((e) => [e.symbol, e.state, e.rank, e.score]),
  });

  return {
    screenId: params.definition.screenId,
    definitionHash: compiled.hash,
    modelFingerprint,
    engineVersion: SCREEN_ENGINE_VERSION,
    snapshotId: params.snapshotId,
    market: params.market,
    asOf: params.asOf,
    status,
    funnel,
    resultHash,
    evaluations,
  };
}

function isUnconfirmedSession(market: MarketCode, date: IsoDay): boolean {
  return resolveMarketCalendarSession(market, date).status !== 'open';
}

// Explicit null policies control the single-day list. A policy-filled value
// is not an observation for comparing sessions.
function comparisonRow(row: RowEvaluation): RowEvaluation {
  if (!row.trace.some(t => t.missingPolicy === 'reject' || t.missingPolicy === 'pass')) return row;
  return {
    ...row,
    // Older runs lack the observed result. Hold their uncertain comparisons.
    ...(row.observed ?? { state: 'unknown', decidingReason: null }),
    trace: row.trace.map(t => t.missingPolicy ? { ...t, verdict: 'unknown' } : t),
  };
}

function computeFlips(
  prev: RowEvaluation,
  cur: RowEvaluation,
  turned: (from: AdmissionState, to: AdmissionState) => boolean,
): SessionDiffFlip[] {
  const flips: SessionDiffFlip[] = [];
  const len = Math.min(prev.trace.length, cur.trace.length);
  for (let i = 0; i < len; i += 1) {
    const p = prev.trace[i];
    const c = cur.trace[i];
    if (!p || !c || p.field !== c.field) continue;
    if (turned(p.verdict, c.verdict)) {
      flips.push({
        field: c.field,
        fromValue: p.actualValue,
        toValue: c.actualValue,
        fromVerdict: p.verdict,
        toVerdict: c.verdict,
      });
    }
  }
  return flips;
}

/**
 * Computes the exact disjoint partition between two screen runs of the same screen/model/market.
 * For every symbol in `prev ∩ cur`:
 *   symbol appears in EXACTLY ONE of { entered, left, toUnknown, fromUnknown, kept }.
 * Symbols present in only one snapshot go to `universeAdded` or `universeRemoved`.
 */
export function diffScreenRuns(prev: ScreenRunResult, cur: ScreenRunResult): SessionDiffResult {
  if (!prev || !cur) return { comparable: false, why: 'missing' };
  if (prev.status === 'blocked' || cur.status === 'blocked' || prev.status === 'unavailable' || cur.status === 'unavailable') {
    return { comparable: false, why: 'missing' };
  }
  if (prev.definitionHash !== cur.definitionHash) return { comparable: false, why: 'definition' };
  if (prev.modelFingerprint !== cur.modelFingerprint) return { comparable: false, why: 'model' };
  if (prev.market !== cur.market) return { comparable: false, why: 'market' };
  if (isUnconfirmedSession(prev.market, prev.asOf) || isUnconfirmedSession(cur.market, cur.asOf)) {
    return { comparable: false, why: 'not_session' };
  }
  if (prev.asOf === cur.asOf) return { comparable: false, why: 'same_session' };
  if (cur.asOf < prev.asOf) return { comparable: false, why: 'older_session' };

  if (countTradingSessionsBetween(prev.asOf, cur.asOf, cur.market) !== 1) {
    return { comparable: false, why: 'missing' };
  }

  const prevMap = new Map<string, RowEvaluation>();
  for (const row of prev.evaluations) prevMap.set(row.symbol, comparisonRow(row));
  const curMap = new Map<string, RowEvaluation>();
  for (const row of cur.evaluations) curMap.set(row.symbol, comparisonRow(row));

  const entered: SessionDiffEntry[] = [];
  const left: SessionDiffEntry[] = [];
  const toUnknown: SessionDiffEntry[] = [];
  const fromUnknown: SessionDiffEntry[] = [];
  const kept: string[] = [];
  const universeAdded: string[] = [];
  const universeRemoved: string[] = [];

  for (const [symbol, pEval] of prevMap.entries()) {
    if (!curMap.has(symbol)) {
      universeRemoved.push(symbol);
      continue;
    }
    const cEval = curMap.get(symbol);
    if (!cEval) continue;
    if (pEval.state === cEval.state) {
      kept.push(symbol);
    } else if (pEval.state === 'fail' && cEval.state === 'pass') {
      entered.push({
        symbol,
        fromState: pEval.state,
        toState: 'pass',
        reason: null,
        flips: computeFlips(pEval, cEval, (from, to) => from === 'fail' && to === 'pass'),
      });
    } else if (pEval.state === 'pass' && cEval.state === 'fail') {
      left.push({
        symbol,
        fromState: 'pass',
        toState: 'fail',
        reason: cEval.decidingReason,
        flips: computeFlips(pEval, cEval, (from, to) => from === 'pass' && to === 'fail'),
      });
    } else if (cEval.state === 'unknown') {
      toUnknown.push({
        symbol,
        fromState: pEval.state,
        toState: 'unknown',
        reason: cEval.decidingReason,
        flips: computeFlips(pEval, cEval, (from, to) => from !== 'unknown' && to === 'unknown'),
      });
    } else {
      fromUnknown.push({
        symbol,
        fromState: 'unknown',
        toState: cEval.state,
        reason: cEval.decidingReason,
        flips: computeFlips(pEval, cEval, (from, to) => from === 'unknown' && to !== 'unknown'),
      });
    }
  }

  for (const symbol of curMap.keys()) {
    if (!prevMap.has(symbol)) universeAdded.push(symbol);
  }

  return {
    comparable: true,
    prevSession: prev.asOf,
    curSession: cur.asOf,
    entered,
    left,
    toUnknown,
    fromUnknown,
    kept,
    universeAdded,
    universeRemoved,
  };
}
