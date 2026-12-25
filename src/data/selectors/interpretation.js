// The browser adapter of the interpretation pipeline (src/domain/market/interpretation/market-session.js).
// It gathers every input from the loaded runtime artifacts once and keeps the result until one of them changes, so
// 오늘, 시장 상태, 거시, 테마, 브리핑, the AI chat and each screen's lessons read the same regime, branches and guide.
import { collectMarketInputs } from './market-inputs.js';
import { readNumber } from '../../domain/shared/number.js';
import { buildMarketSession, computedStages } from '../../domain/market/interpretation/market-session.js';
import { CONSENSUS_KEY } from '../consensus-estimates.js';
import { indexEarningsInput, interpretationInput } from '../../domain/market/interpretation/inputs.js';
import { MACRO_HISTORY, SCENARIO_OUTCOMES, SCENARIO_STATE } from '../artifact-registry.js';
import { refreshSharedArtifact, sharedArtifactIsStale } from '../shared-artifacts.js';

// The native store, registered once by bootstrap, so every caller reads the same typed rows in place (v57.77 perf: the
// legacy bridge snapshots them). A caller may still pass its own store (fixtures, the AI's row view). An empty native
// set defers to the bridge, which owns the pre-publication fallback rule (screener-row-policy).
const stores = new WeakMap();
export function registerInterpretationStore(root, store) {
  if (root && typeof root === 'object' && store) stores.set(root, store);
  return () => { if (stores.get(root) === store) stores.delete(root); };
}

const storeFor = (root, store) => store || (root && typeof root === 'object' ? stores.get(root) : null);
/** The store bootstrap registered for `root`, or null (the chat tools read the screens' slices through it). */
export const interpretationStore = (root) => storeFor(root, null);

export function screenerRowsForRoot(root, store = null) {
  try {
    const source = storeFor(root, store);
    const nativeRows = source?.getState?.()?.screener?.rows;
    return (Array.isArray(nativeRows) && nativeRows.length ? nativeRows : root?._aioGetCanonicalScreenerRows?.()) || [];
  } catch (_) { return []; }
}

/** The after-close reporters' regular-session moves ({ SYM: ret1d % }), from the screener rows when they are of that same
 *  session; null otherwise. One reader for the opening on the faces and the chat's market context. */
export function afterHoursRegularMoves(root, afterHours) {
  const screener = interpretationStore(root)?.getState?.()?.screener;
  if (!afterHours?.sessionDate || screener?.metadata?.factorSessionDateByMarket?.US !== afterHours.sessionDate) return null;
  const wanted = new Set((afterHours.rows || []).map((row) => row?.symbol));
  return Object.fromEntries(screenerRowsForRoot(root).filter((row) => wanted.has(row?.sym) && readNumber(row.ret1d) != null).map((row) => [row.sym, readNumber(row.ret1d)]));
}

const themeLabelCache = new WeakMap();
function themeLabelsFor(usThemes) {
  let cached = themeLabelCache.get(usThemes);
  if (!cached || cached.length !== usThemes.length) {
    cached = { length: usThemes.length, labels: Object.fromEntries(usThemes.map((theme) => [theme.id, theme.nameKr])) };
    themeLabelCache.set(usThemes, cached);
  }
  return cached.labels;
}

export function themeMapsForRoot(root) {
  const usThemes = Array.isArray(root?.THEME_MAP) ? root.THEME_MAP : [];
  return {
    usThemes,
    krThemeMap: root?.KR_THEME_MAP && typeof root.KR_THEME_MAP === 'object' ? root.KR_THEME_MAP : null,
    labels: usThemes.length ? themeLabelsFor(usThemes) : {}
  };
}

/** The S&P 500 weights block the screener metadata carries (IVV holdings), or null before the screener lands. */
export function indexWeightsForRoot(root, store = null) {
  try { return storeFor(root, store)?.getState?.()?.screener?.metadata?.indexWeights || null; } catch (_) { return null; }
}

/** The day head's group-share inputs (day-narrative.js dayNarrative): the weights, else the screener rows for market cap. */
export function headShareInputs(root, store = null) {
  const indexWeights = indexWeightsForRoot(root, store);
  return { indexWeights, screenerRows: indexWeights ? null : screenerRowsForRoot(root, store) };
}

/** S&P 500 weights (screener metadata), consensus EPS and the 10y real yield for the index-earnings stage. */
export function indexEarningsInputForRoot(root, store = null) {
  return indexEarningsInput({ weights: indexWeightsForRoot(root, store), consensus: root?.[CONSENSUS_KEY] || null, macro: root?._aioServerMacro || null });
}

/** Every input the pipeline reads, from the runtime artifacts already loaded on `root` (v59.70 R8: one builder). */
export function collectInterpretationInputs(root, { store = null, nowMs = Date.now() } = {}) {
  return interpretationInput({
    market: collectMarketInputs(root, { now: nowMs }),
    macro: root?._aioServerMacro || null,
    calendar: { releases: root?.AIO_MACRO_CALENDAR?.releases || {}, schedules: root?.AIO_MACRO_OFFICIAL_SCHEDULES || {} },
    outcomes: root?.[SCENARIO_OUTCOMES.key] || null,
    previous: root?.[SCENARIO_STATE.key] || null,
    screenerRows: screenerRowsForRoot(root, store),
    themeMaps: themeMapsForRoot(root),
    rotationHistory: root?._serverDataMeta?.rotationHistory || null,
    indexEarnings: indexEarningsInputForRoot(root, store),
    nowMs
  });
}

// The cached result is reused while every input is the same object (artifacts are replaced, never mutated, when they
// load) and the small derived values read the same; the clock is bucketed to the minute (session admission and the
// release horizon move on days, not milliseconds).
const MINUTE = 60 * 1000;
const cache = new WeakMap();
const jsonKeyCache = new WeakMap();
function cachedJsonKey(value) {
  if (!value || typeof value !== 'object') return JSON.stringify(value ?? null);
  let key = jsonKeyCache.get(value);
  if (key === undefined) {
    key = JSON.stringify(value);
    jsonKeyCache.set(value, key);
  }
  return key;
}
function signature(root, input) {
  const { market, macro, outcomes, previous, screenerRows, rotationHistory, indexEarnings, nowMs } = input;
  // Raw artifact references from `root` (the collected input wraps a missing one in a fresh {} or []). An empty
  // history reads as null: before history.json arrived each call got its own [] and rebuilt the whole pipeline
  // (four of nine boot builds).
  return [market.history?.length ? market.history : null, market.macroHistory, JSON.stringify(market.credit), JSON.stringify(market.rates), cachedJsonKey(market.breadthSp500 || null),
    macro, root.AIO_MACRO_CALENDAR, root.AIO_MACRO_OFFICIAL_SCHEDULES, outcomes, previous, screenerRows.length ? screenerRows : null, screenerRows.length,
    root.THEME_MAP, root.KR_THEME_MAP, rotationHistory, indexEarnings.weights, indexEarnings.consensus, Math.floor(nowMs / MINUTE)];
}
const MARKET_KEYS = 6; // history, macroHistory, credit, rates, breadth, macro: the head of signature()
const same = (a, b) => a.length === b.length && a.every((value, index) => Object.is(value, b[index]));

/** The last interpretation built for `root` (any page state), or null before the first build. v59.55: the closing
 * 연결해서 보면 card reads it so a screen without a store does not rebuild the pipeline from the legacy row bridge. */
export function latestMarketInterpretation(root) {
  return root && typeof root === 'object' ? cache.get(root)?.value || null : null;
}

/** The shared interpretation for this page state; one build per input change. */
export function marketInterpretation(root, { store = null, nowMs = Date.now() } = {}) {
  const input = collectInterpretationInputs(root, { store, nowMs });
  if (!root || typeof root !== 'object') return buildMarketSession(input);
  const key = signature(root, input);
  const hit = cache.get(root);
  if (hit && same(hit.key, key)) return hit.value;
  // The first MARKET_KEYS entries and the clock bucket are everything the regime and the market read depend on.
  const marketSame = hit && !hit.value.errors.regime && !hit.value.errors.marketRead
    && hit.key[hit.key.length - 1] === key[key.length - 1] && key.slice(0, MARKET_KEYS).every((part, index) => Object.is(part, hit.key[index]));
  // The market read is a lazy stage: it is handed on only when the last build computed it (reading it here would compute
  // it for a home render that never reads it; uncomputed, the new build computes it from the same market inputs on demand).
  const reuse = marketSame ? { regime: hit.value.regime, ...(computedStages(hit.value).includes('marketRead') ? { marketRead: hit.value.marketRead } : {}) } : null;
  const value = buildMarketSession(reuse ? { ...input, reuse } : input);
  cache.set(root, { key, value });
  return value;
}

/**
 * The 시장 상태 regime for `root`, asking for macro-history when it is stale (the credit axis reads its 20-session HY change).
 * `onHistory` runs when the refreshed history changed. A data selector, so boot reads the regime without loading the
 * 시장 상태 page component.
 */
export function readMarketRegime(root, onHistory = null) {
  if (root && sharedArtifactIsStale(root, MACRO_HISTORY.key, MACRO_HISTORY)) {
    refreshSharedArtifact(root, MACRO_HISTORY).then(({ changed }) => { if (changed && typeof onHistory === 'function') onHistory(); }).catch(() => {});
  }
  return marketInterpretation(root).regime;
}
