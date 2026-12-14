// Owner 2026-10-19 ("전체 구조 개편"): the one interpretation pipeline. Every surface that explains the market — 오늘,
// 시장 상태, 거시, 테마, 브리핑, the AI chat, the server narrative and scenario-state.json — reads the same stages built
// once, in one order, from one input object:
//
//   inputs → regime (six axes) → marketRead (briefing statements) → macroRead → curve (2s10s move) → events
//          → crossroads (macro branches) → scenarios (structure flows) → rows → indexEarnings
//          → groups (US theme strength) → outlook → playbook (theme stages) → guide (shared market guide) → flow
// (The execution order; INTERPRETATION_STAGES below is the older declared list the boundary gate pins.)
//
// Before this module each surface assembled the chain itself with different inputs: the browser's crossroads skipped
// the previous lead (a tie could name a different branch than the narrative), the briefing built it without the regime
// (no breadth condition), and the outlook and theme playbook grouped the screener rows two different ways. Adapters
// collect inputs (src/data/selectors/interpretation.js in the browser, scripts/lib/market-interpretation-inputs.mjs in
// the producers); stage builders are called only here (scripts/ci-interpretation-boundary-check.mjs).
//
// Pure: no DOM, no I/O. A stage that throws is recorded in `errors` and later stages see null, never a partial object.
import { buildMarketRead, buildMarketRegime } from '../../briefing/market-read.js';
import { buildMacroRead } from '../../macro/macro-read.js';
import { curveDynamics } from '../../macro/rates-fx.js';
import { buildIndexEarnings } from '../indices/index-earnings.js';
import { buildMacroCrossroads, upcomingMacroEvents } from '../../scenarios/macro-crossroads.js';
import { buildMarketScenarios } from '../regime/regime-scenarios.js';
import { buildScenarioOutlook, SECTOR_ETF_LABELS, sectorRecentCheck } from '../regime/scenario-outlook.js';
import { selectProducedRotation } from '../../themes/produced-rotation.js';
import { buildGroupStrength } from '../../themes/group-strength.js';
import { buildMarketGuide } from '../../guide/market-guide.js';
import { fieldValueForPurpose } from '../../../data/contracts/screener.js';
import { buildMarketFlow } from '../regime/market-flow.js';
import { finiteNumber as finite } from '../../shared/number.js';

export const INTERPRETATION_VERSION = 'market-interpretation.v1';
export const INTERPRETATION_STAGES = Object.freeze(['regime', 'marketRead', 'macroRead', 'curve', 'indexEarnings', 'crossroads', 'scenarios', 'groups', 'outlook', 'playbook', 'guide']);

const axisState = (regime, id) => regime?.axes?.find((axis) => axis.id === id)?.state || null;

// Native store rows carry typed fields behind fieldReadiness; producer rows are plain. One reading for both.
const RETURN_FIELDS = ['ret1m', 'ret3m', 'ret6m', 'pctSma50'];
export function typedScreenerRows(rows) {
  return (Array.isArray(rows) ? rows : []).map((row) => row?.fieldReadiness
    ? { ...row, ...Object.fromEntries(RETURN_FIELDS.map((key) => [key, finite(fieldValueForPurpose(row, `price.${key}`, 'display'))])) }
    : row);
}

/** Produced RRG rows for the sector ETFs (current session only), as the outlook reads them. */
export function outlookSectors(rotationHistory, nowMs) {
  if (!rotationHistory) return [];
  return Object.entries(SECTOR_ETF_LABELS).map(([symbol, label]) => {
    const row = selectProducedRotation(rotationHistory, symbol, nowMs);
    return row ? { symbol, label, quadrant: row.quadrant, rsRatio: row.rsRatio, rsMomentum: row.rsMomentum, ...(sectorRecentCheck(row) || {}) } : null;
  }).filter(Boolean);
}

/**
 * @param {object} input
 * @param {object} input.market        regime input: { history, credit, rates, macroHistory, breadthSp500?, now? }
 * @param {object} [input.macro]       latest macro snapshot (server macro / data.macro)
 * @param {object} [input.calendar]    { releases?, schedules? } for the upcoming official releases
 * @param {object} [input.outcomes]    scenario-outcomes.v1
 * @param {object} [input.previous]    the last published scenario-state.v1 (keeps a tied lead)
 * @param {Array}  [input.screenerRows] screener rows (theme strength, theme stages)
 * @param {object} [input.themeMaps]   { usThemes, krThemeMap, labels }
 * @param {object} [input.rotationHistory] produced sector rotation (outlook sector rows); omitted by the producers
 * @param {object} [input.indexEarnings] { weights, consensus, realYield10?, realYieldAsOf? } — S&P 500 forward earnings,
 *                 revision breadth and ERP (screener index weights + consensus; the browser has both today)
 * @param {object} [input.stages]      { playbook: false } skips a stage a caller does not read
 * @param {number} [input.nowMs]
 */
// Lazy stages (perf, phone boot): computed on first read and memoized per interpretation. 오늘's first render reads the
// regime, the events, the index earnings and the crossroads' events; the stages below cost it ~70 ms warm and 470 KB
// (groups and flow) it never reads. Each is an enumerable accessor on the result, in the same key order, so
// JSON.stringify, spread, structuredClone and Object.keys still see every stage (enumerating forces it). A stage reads
// another through the same memo, so nothing is computed twice and shared references stay one object.
export const LAZY_INTERPRETATION_STAGES = Object.freeze(['marketRead', 'scenarios', 'groups', 'outlook', 'playbook', 'guide', 'flow']);
const STAGE_MEMOS = new WeakMap();
// The theme route and AI supply their stage only when requested. Keep its inputs on the same
// session, so attaching it never samples a newer set of rows or reruns a market calculation.
const themeStages = new WeakMap();
export function withThemeStage(session, derive) {
  themeStages.get(session)?.(derive);
  return session;
}
/** The lazy stages this interpretation has computed so far (the selector's reuse and the unit case read it). */
export function computedStages(interpretation) {
  const memo = STAGE_MEMOS.get(interpretation);
  return memo ? [...memo.keys()] : [];
}

export function buildMarketSession({ market = {}, macro = null, calendar = null, outcomes = null, previous = null, screenerRows = null, themeMaps = null, rotationHistory = null, indexEarnings: earningsInput = null, stages = {}, reuse = null, nowMs = Date.now() } = {}) {
  const errors = {};
  const stage = (name, run) => { try { return run(); } catch (error) { errors[name] = String(error?.message || error); return null; } };
  const memo = new Map();
  const lazy = {};
  const read = (name) => {
    if (!memo.has(name)) memo.set(name, lazy[name]());
    return memo.get(name);
  };
  const inputs = { ...market, history: Array.isArray(market.history) ? market.history : [], now: market.now ?? nowMs };
  // `reuse` (the browser selector): the regime, and the market read when it was computed, of the last build whose market
  // inputs were the same. Both read `market` only, so the screener rows or the scenario state arriving does not recompute them.
  const regime = reuse ? reuse.regime : stage('regime', () => buildMarketRegime(inputs));
  const live = regime?.available ? regime : null;
  lazy.marketRead = () => (reuse && 'marketRead' in reuse ? reuse.marketRead : stage('marketRead', () => buildMarketRead(inputs)));
  const macroRead = stage('macroRead', () => buildMacroRead({ macro, macroHistory: inputs.macroHistory || null, regime: live, history: inputs.history, nowMs }));
  const breadthState = axisState(regime, 'breadth');
  // The 2s10s move (bull/bear, steepening/flattening, un-inversion) and index earnings.
  const curve = stage('curve', () => curveDynamics(inputs.macroHistory || null));
  const events = stage('events', () => upcomingMacroEvents({ releases: calendar?.releases || {}, schedules: calendar?.schedules || {}, nowMs })) || [];
  const crossroads = stage('crossroads', () => buildMacroCrossroads({ read: macroRead ? { ...macroRead, breadthState } : macroRead, macroHistory: inputs.macroHistory || null, history: inputs.history, events, outcomes, previousLeadId: previous?.crossroads?.leadId || null }));
  lazy.scenarios = () => (regime ? stage('scenarios', () => buildMarketScenarios(inputs, { regime })) : null);
  // A malformed row (a throwing getter) fails this stage only, like every other stage.
  const rows = screenerRows ? stage('rows', () => typedScreenerRows(screenerRows)) : null;
  const indexEarnings = earningsInput ? stage('indexEarnings', () => buildIndexEarnings({ rows: rows || [], now: nowMs, ...earningsInput })) : null;
  lazy.groups = () => (rows ? stage('groups', () => buildGroupStrength({ themes: themeMaps?.usThemes || [], rows, sortKey: 'ret3m', now: nowMs }).groups || []) : null);
  lazy.outlook = () => {
    const scenarios = read('scenarios');
    if (!scenarios?.available) return null;
    // X03: "현재 주도" may name only themes measured on the latest completed session.
    const leadingThemes = (read('groups') || []).filter((group) => group.ret3m != null && group.rankable !== false && group.current)
      .map((group) => ({ name: group.name || group.subTheme || group.id, ret3m: group.ret3m, themeId: group.themeId || null }));
    return stage('outlook', () => buildScenarioOutlook({ scenarios, regime, sectors: outlookSectors(rotationHistory, nowMs), themes: leadingThemes }));
  };
  const attachThemeStage = (derive) => {
    if (lazy.playbook) return;
    lazy.playbook = () => (rows && crossroads && stages.playbook !== false ? stage('playbook', () => derive({
      usGroups: read('groups') || [], rows, themeMaps, crossroads, credit: axisState(regime, 'credit'), outcomes, history: inputs.history
    })) : null);
  };
  lazy.guide = () => {
    if (!regime) return null;
    const outlook = read('outlook');
    return stage('guide', () => buildMarketGuide({ regime, outlook, crossroads, curve, indexEarnings, nowMs }));
  };
  // Where the session's money went — sectors, sub-themes, the 10-year yield and fear.
  lazy.flow = () => (rotationHistory ? stage('flow', () => buildMarketFlow({ rotationHistory, history: inputs.history, themes: themeMaps?.usThemes || null, rows, nowMs })) : null);
  const result = { version: INTERPRETATION_VERSION, asOf: regime?.asOf || null, nowMs, inputs, regime, marketRead: null, macroRead, curve, indexEarnings, events, crossroads, scenarios: null, groups: null, outlook: null, playbook: null, guide: null, flow: null, errors };
  // Redefining a key keeps its place in the key order. A write replaces the accessor with a plain value, as on the eager
  // object (the other stages already read their own memo).
  for (const name of LAZY_INTERPRETATION_STAGES) {
    Object.defineProperty(result, name, {
      enumerable: true, configurable: true,
      get: () => lazy[name] ? read(name) : null,
      set(value) { Object.defineProperty(result, name, { value, enumerable: true, configurable: true, writable: true }); }
    });
  }
  themeStages.set(result, attachThemeStage);
  STAGE_MEMOS.set(result, memo);
  return result;
}
