// The producers' adapter of the interpretation pipeline (src/domain/market/interpretation/
// market-interpretation.js). fetch-data (the published narrative) and build-scenario-state (scenario-state.json) build
// the regime, branches, structure flows, theme stages and market guide through this one function, from the same
// published artifacts the screens read. v59.70 (data audit R8): the input itself is now assembled by the shared builder
// (src/domain/market/interpretation/inputs.js) the browser adapter uses, so the producers also pass the sector rotation
// (data.json rotationHistory), the S&P 500 breadth segment and index weights (screener.json) and consensus EPS
// (consensus-estimates.json). What only the browser has: the hand-kept release names (AIO_MACRO_CALENDAR.releases in
// js/aio-core.js) and a fresher HY read from its own FRED fetch.
import { buildMarketInterpretation } from '../../src/domain/market/interpretation/market-interpretation.js';
import { indexEarningsInput, interpretationInput, regimeMarketInput } from '../../src/domain/market/interpretation/inputs.js';
import { expandScreenerArtifact } from '../../src/data/screener-extended.js'; // Core row encoding
import { readHistoryRows } from '../../src/domain/market/indices/history-rows.js';

// The screen's regime inputs (credit with the 20-session HY change, rates) from the published
// market data. The browser reads the same values through src/data/selectors/market-inputs.js.
// The clock an interpretation is read at when the caller names none: the artifacts' own time (data.json generatedAt, else
// the last history session's evening), never the wall clock, so the same files give the same reading on any run (the wall clock only
// when the artifacts carry no time at all, where no reading depends on it).
export function artifactClock(data, history = []) {
  const stamped = Date.parse(String(data?.generatedAt || data?.updatedAt || ''));
  if (Number.isFinite(stamped)) return stamped;
  const last = readHistoryRows(history).at(-1)?.date;
  const close = Date.parse(`${last}T23:30:00Z`);
  return Number.isFinite(close) ? close : null;
}

export function marketAnalysisRegimeInput(data, history = [], macroHistory = null, { screener = null, nowMs = artifactClock(data, history) ?? Date.now() } = {}) {
  // Accept the published history.v2 payload as well as v1 rows (a raw v2 object read as rows gave an empty regime).
  return regimeMarketInput({ macro: data?.macro || null, fearGreed: data?.fearGreed || null, history: readHistoryRows(history), macroHistory,
    breadthSp500: screener?.breadth?.segments?.sp500 || null, aaii: data?.marketSurveys?.aaii || null, nowMs }); // M05: the narrative uses the same latest-session admission as the screen
}

/**
 * @param {object} input
 * @param {object} input.data          public-data/data.json payload (macro, fearGreed, rotationHistory)
 * @param {Array}  input.history       history.json rows
 * @param {object} [input.macroHistory] macro-history.json
 * @param {object} [input.calendar]    macro-calendar.json ({ schedules })
 * @param {object} [input.outcomes]    scenario-outcomes.json
 * @param {object} [input.previous]    the last scenario-state.json (keeps a tied lead)
 * @param {object} [input.screener]    screener.json (theme strength and stages, S&P 500 breadth, index weights); omitted → none
 * @param {object} [input.themeMaps]   { usThemes, krThemeMap, labels }
 * @param {object} [input.consensus]   consensus-estimates.json (index-earnings stage; needs `screener` for the weights)
 */
// The expanded rows of one screener artifact are built once (the narrative producer reads the same object per call).
const SCREENER_ROWS = new WeakMap();
function screenerRowsOf(screener) {
  if (!SCREENER_ROWS.has(screener)) SCREENER_ROWS.set(screener, Object.entries(expandScreenerArtifact(screener)?.data || {}).map(([sym, row]) => ({ sym, ...row })));
  return SCREENER_ROWS.get(screener);
}

export function interpretationFromArtifacts({ data = null, history = [], macroHistory = null, calendar = null, outcomes = null, previous = null, screener = null, themeMaps = null, consensus = null, nowMs = artifactClock(data, history) ?? Date.now() } = {}) {
  const screenerRows = screener ? screenerRowsOf(screener) : null;
  const weights = screener?.indexWeights || null;
  const interpretation = buildMarketInterpretation(interpretationInput({
    market: marketAnalysisRegimeInput(data, history, macroHistory, { screener, nowMs }),
    macro: data?.macro || null,
    calendar: { schedules: calendar?.schedules || {} },
    outcomes, previous, screenerRows, themeMaps,
    rotationHistory: data?.rotationHistory || null,
    indexEarnings: weights ? indexEarningsInput({ weights, consensus, macro: data?.macro || null }) : null,
    nowMs
  }));
  // The rows and theme map it was built from, for a producer that reads them beside it (not serialised with it).
  Object.defineProperty(interpretation, 'artifacts', { value: { screenerRows, usThemes: themeMaps?.usThemes || [], weights, consensus, session: screener?.factorSessionDateByMarket?.US || null }, enumerable: false });
  return interpretation;
}
