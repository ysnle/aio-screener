// What changed in one screen between two completed sessions the reader looked at: the passed set then and now, and for
// every stock that moved in or out, the condition that turned over, read from the engine's own leaf verdicts. A price
// that fell out of a condition (fail) and an input that went missing (unknown) are separate transitions. Pure.
import { SCREEN_ENGINE_VERSION, compileScreenDefinition, explainAdmission } from './screen-engine.js';
import { stableHash } from '../../data/contracts/screener.js';
import { stampDay } from '../shared/session-date.js';
import { resolveMarketCalendarSession } from '../market/session/market-calendar.js';

export const SESSION_SNAPSHOT_SCHEMA = 'screener-session-snapshot.v1';
const STATE_OF = Object.freeze({ passed: 'pass', rejected: 'fail', unknown: 'unknown' });
const MODEL_FIELDS = new Set(['rank', 'score']);

function definitionFields(definition) {
  const fields = new Set();
  const walk = (node) => {
    if (!node || typeof node !== 'object') return;
    if (node.field) fields.add(String(node.field));
    (node.children || []).forEach(walk);
    if (node.child) walk(node.child);
  };
  walk(definition?.filtersAST);
  (definition?.hardGates || []).forEach(walk);
  (definition?.requiredFields || []).forEach((field) => fields.add(String(field)));
  return fields;
}

/** The model a screen's verdicts depend on: the engine always, the ranking model only when a condition reads the rank. */
export function screenModelFingerprint(definition, rankingIdentity = null) {
  const readsModel = [...definitionFields(definition)].some((field) => MODEL_FIELDS.has(field));
  if (readsModel && !rankingIdentity) return null;
  return stableHash({ engine: SCREEN_ENGINE_VERSION, ranking: readsModel ? String(rankingIdentity) : null });
}

const storedValue = (value) => {
  if (typeof value === 'number') return Number.isFinite(value) ? Math.round(value * 10000) / 10000 : null;
  return typeof value === 'string' && value.length <= 40 ? value : null;
};
const leafOf = ({ node, negated }) => ({
  field: String(node.field || ''), type: node.type,
  ...(node.min != null ? { min: node.min } : {}), ...(node.max != null ? { max: node.max } : {}),
  ...(Array.isArray(node.values) ? { values: node.values.map(String) } : {}),
  ...(node.inclusive === false ? { inclusive: false } : {}), ...(negated ? { negated: true } : {})
});

// The engine's reason for a row that did not pass: the first failing gate or filter, else the first one it could not
// judge, else the first required field without a usable value.
function decidingReason(compiled, definition, row, missingFields) {
  const results = [...(definition.hardGates || []).map((gate) => compiled.evaluateGate(row, gate)), compiled.evaluate(row)];
  return results.find((result) => result.state === 'fail')?.reason
    || results.find((result) => result.state === 'unknown')?.reason
    || (missingFields[0] ? `${missingFields[0]}:required` : null);
}

// A snapshot is a completed session's: a weekend or exchange holiday on the market's calendar is no session (a reader
// opening the screen on 12/25 would otherwise store a "session" that a later one compares against). A date the calendar
// does not cover (status unknown) is not refused.
export function isClosedMarketDay(market, date) {
  const key = String(market || '').toUpperCase();
  if (!['US', 'NYSE', 'KR', 'KRX'].includes(key) || !date) return false;
  return resolveMarketCalendarSession({ market: key, date }).status === 'closed';
}

/**
 * The minimum a later session needs: definition hash, model fingerprint, market, completed session date, the leaf list,
 * and per symbol [state, deciding reason id (non-pass), leaf verdicts (1 pass, 0 fail, null unknown), leaf values].
 * Null when the identity is incomplete.
 */
export function sessionSnapshot({ definition, rows = [], market, sessionDate, rankingIdentity = null } = {}) {
  const day = stampDay(sessionDate);
  const modelFingerprint = definition ? screenModelFingerprint(definition, rankingIdentity) : null;
  if (!definition || !market || !day || !modelFingerprint || isClosedMarketDay(market, day)) return null;
  const compiled = compileScreenDefinition(definition);
  let leaves = null;
  const symbols = {};
  for (const row of Array.isArray(rows) ? rows : []) {
    const symbol = String(row?.sym || row?.symbol || '');
    if (!symbol || symbols[symbol]) continue;
    const { state, missingFields, conditions } = explainAdmission(definition, row);
    if (!leaves) leaves = conditions.map(leafOf);
    const status = STATE_OF[state] || 'unknown';
    symbols[symbol] = [status, status === 'pass' ? null : decidingReason(compiled, definition, row, missingFields),
      conditions.map((leaf) => (leaf.pass == null ? null : leaf.pass ? 1 : 0)), conditions.map((leaf) => storedValue(leaf.value))];
  }
  return { schema: SESSION_SNAPSHOT_SCHEMA, definitionHash: compiled.hash, modelFingerprint, market: String(market), sessionDate: day, leaves: leaves || [], symbols };
}

/** The pair kept per screen: a newer completed session rotates, the same date replaces the current one, an older one is ignored. */
export function rotateSessionPair(pair, snapshot) {
  const current = pair?.current || null;
  if (!snapshot) return pair || { previous: null, current: null };
  if (!current) return { previous: null, current: snapshot };
  if (snapshot.sessionDate === current.sessionDate) return { previous: pair.previous || null, current: snapshot };
  if (snapshot.sessionDate > current.sessionDate) return { previous: current, current: snapshot };
  return pair;
}

const reasonField = (reason) => String(reason || '').split('|')[0].replace(/:[^:]*$/, '') || null;

// The leaves that turned over for one symbol, with the value then and now when both sessions stored it.
function flippedConditions(prev, cur, previousEntry, currentEntry, turned) {
  const [, , previousVerdicts = [], previousValues] = previousEntry;
  const [, reason, currentVerdicts = [], currentValues] = currentEntry;
  const out = [];
  cur.leaves.forEach((leaf, index) => {
    if (!turned(previousVerdicts[index] ?? null, currentVerdicts[index] ?? null)) return;
    const from = Array.isArray(previousValues) ? previousValues[index] ?? null : null;
    const to = Array.isArray(currentValues) ? currentValues[index] ?? null : null;
    out.push({ leaf, from, to, valuesKnown: from != null && to != null });
  });
  if (out.length) return out;
  const field = reasonField(reason || previousEntry[1]);
  return field ? [{ leaf: { field }, reason: reason || previousEntry[1], from: null, to: null, valuesKnown: false }] : [];
}

/**
 * The transitions between two snapshots of one screen. Comparable only for the same definition, model and market with a
 * later session. The common symbols partition into entered (to pass), left (pass to fail), toUnknown (pass or fail to
 * unknown), fromUnknown (unknown to fail) and kept; a symbol in one universe only is listed apart under `universe`.
 */
export function diffSessions(prev, cur) {
  if (!prev?.symbols || !cur?.symbols) return { comparable: false, why: 'missing' };
  if (prev.schema !== cur.schema) return { comparable: false, why: 'schema' };
  if (prev.definitionHash !== cur.definitionHash) return { comparable: false, why: 'definition' };
  if (prev.modelFingerprint !== cur.modelFingerprint) return { comparable: false, why: 'model' };
  if (prev.market !== cur.market) return { comparable: false, why: 'market' };
  // A snapshot stored before the calendar check on a closed day is not a session either.
  if (isClosedMarketDay(cur.market, cur.sessionDate) || isClosedMarketDay(prev.market, prev.sessionDate)) return { comparable: false, why: 'not-session' };
  if (prev.sessionDate === cur.sessionDate) return { comparable: false, why: 'same-session' };
  if (!(cur.sessionDate > prev.sessionDate)) return { comparable: false, why: 'older-session' };
  const entered = []; const left = []; const toUnknown = []; const fromUnknown = []; const kept = [];
  const universe = { added: [], removed: Object.keys(prev.symbols).filter((symbol) => !cur.symbols[symbol]) };
  for (const [symbol, now] of Object.entries(cur.symbols)) {
    const then = prev.symbols[symbol];
    if (!then) { universe.added.push(symbol); continue; }
    const [was, is] = [then[0], now[0]];
    if (was === is) kept.push(symbol);
    else if (is === 'pass') entered.push({ symbol, from: was, flips: flippedConditions(prev, cur, then, now, (a, b) => b === 1 && a !== 1) });
    else if (was === 'pass' && is === 'fail') left.push({ symbol, reason: now[1], flips: flippedConditions(prev, cur, then, now, (a, b) => a === 1 && b === 0) });
    else if (is === 'unknown') toUnknown.push({ symbol, from: was, reason: now[1], flips: flippedConditions(prev, cur, then, now, (a, b) => a != null && b == null) });
    else fromUnknown.push({ symbol, reason: now[1] });
  }
  return { comparable: true, prevSession: prev.sessionDate, curSession: cur.sessionDate, entered, left, toUnknown, fromUnknown, kept, universe };
}
