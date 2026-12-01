// The interpretation's lazy stages (market-interpretation.js LAZY_INTERPRETATION_STAGES): 오늘's first render reads the
// regime, the events, the index earnings and the crossroads, and must not pay for the theme groups or the session flow
// (470 KB, ~10 ms warm, more on a phone). Every stage stays an enumerable key in its old place, is computed once and
// keeps its identity, and a forced interpretation serialises the same whichever order its stages were read in.
// Each check also runs on a broken builder (eager groups, a hidden key, no memo); every one must be caught.
import { readFileSync } from 'node:fs';
import path from 'node:path';

const KEYS = ['version', 'asOf', 'nowMs', 'inputs', 'regime', 'marketRead', 'macroRead', 'curve', 'indexEarnings', 'events', 'crossroads', 'scenarios', 'groups', 'outlook', 'playbook', 'guide', 'flow', 'errors'];

export default async function run({ root, load, fail }) {
  const { computedStages, LAZY_INTERPRETATION_STAGES } = await load('src/domain/market/interpretation/market-interpretation.js');
  const { marketInterpretation, registerInterpretationStore } = await load('src/data/selectors/interpretation.js');
  const { readHistoryRows } = await load('src/domain/market/indices/history-rows.js');
  const artifact = (name) => { try { return JSON.parse(readFileSync(path.join(root, 'public-data', name), 'utf8')); } catch (_) { return null; } };
  // A year of closes is enough for every stage (the case builds the pipeline 16 times).
  const history = readHistoryRows(artifact('history.json')).slice(-260);
  const macroHistory = artifact('macro-history.json');
  const rotationHistory = artifact('data.json')?.rotationHistory || { items: {} };
  const nowMs = Date.UTC(2026, 10, 30, 15, 0, 0);
  const rows = ['NVDA', 'AMD', 'AVGO', 'MSFT', 'ORCL', 'CRM'].map((sym, index) => ({ sym, ret1m: 4 - index, ret3m: 12 - 2 * index, ret6m: 30 - 3 * index, pctSma50: 3 - index }));
  const THEME_MAP = [{ id: 'semis', nameKr: '반도체', subThemes: [{ name: 'GPU', tickers: ['NVDA', 'AMD', 'AVGO'] }] }, { id: 'software', nameKr: '소프트웨어', subThemes: [{ name: 'Cloud', tickers: ['MSFT', 'ORCL', 'CRM'] }] }];
  // The browser path 오늘 takes (home-regime.js → the selector): a page root with its store.
  const page = (screenerRows = rows) => {
    const state = { screener: { rows: screenerRows, metadata: { indexWeights: { NVDA: 7, AMD: 0.5, MSFT: 6 } } } };
    const pageRoot = { _aioHistory: history, _aioMacroHistory: macroHistory, DATA_SNAPSHOT: {}, THEME_MAP, _serverDataMeta: { rotationHistory } };
    registerInterpretationStore(pageRoot, { getState: () => state });
    return { pageRoot, state };
  };
  const adapter = () => marketInterpretation(page().pageRoot, { nowMs });

  // Returns the contract's violations for one builder; [] is a pass.
  const contract = (build) => {
    const out = [];
    const home = build();
    void [home.regime?.overall, home.events?.length, home.indexEarnings, home.inputs?.history?.length, home.crossroads?.nextEvent, home.crossroads?.decidingEvent, home.crossroads?.events];
    const early = computedStages(home);
    if (early.length) out.push(`reading 오늘's fields computed lazy stages ${early.join(',')}`);
    if (JSON.stringify(Object.keys(home)) !== JSON.stringify(KEYS)) out.push(`keys ${Object.keys(home).join(',')}`);
    for (const name of LAZY_INTERPRETATION_STAGES) if (!Object.getOwnPropertyDescriptor(home, name)?.enumerable) out.push(`${name} is not enumerable`);
    if (computedStages(home).length) out.push('Object.keys / descriptors computed a stage');
    // Forced in key order (JSON) vs read in reverse first: the same serialisation, every stage computed once.
    const forward = build();
    const forwardJson = JSON.stringify(forward);
    const reverse = build();
    for (const name of [...LAZY_INTERPRETATION_STAGES].reverse()) void reverse[name];
    if (JSON.stringify(reverse) !== forwardJson) out.push('a forced interpretation serialises differently by read order');
    const parsed = JSON.parse(forwardJson);
    if (JSON.stringify(Object.keys(parsed)) !== JSON.stringify(KEYS)) out.push(`JSON keys ${Object.keys(parsed).join(',')}`);
    if (!Array.isArray(parsed.groups) || !parsed.groups.length) out.push('the forced groups stage is empty on a fixture with themed rows');
    if (JSON.stringify({ ...forward }) !== forwardJson) out.push('spread differs from JSON');
    for (const name of LAZY_INTERPRETATION_STAGES) if (forward[name] !== forward[name]) out.push(`${name} is not one object across reads`);
    // A write replaces the stage, as on a plain object.
    const written = build();
    written.flow = 'set';
    if (written.flow !== 'set' || !Object.keys(written).includes('flow')) out.push('a write to a lazy stage does not stick');
    return out;
  };

  const real = contract(adapter);
  if (real.length) fail(`v60.78 interpretation lazy stages: ${real.join(' | ')}`);

  const variants = {
    'eager groups and flow': () => { const value = adapter(); void value.groups; void value.flow; return value; },
    'hidden flow key': () => { const value = adapter(); const desc = Object.getOwnPropertyDescriptor(value, 'flow'); Object.defineProperty(value, 'flow', { ...desc, enumerable: false }); return value; },
    'no memo (a fresh groups per read)': () => { const value = adapter(); const desc = Object.getOwnPropertyDescriptor(value, 'groups'); Object.defineProperty(value, 'groups', { ...desc, get: () => JSON.parse(JSON.stringify(desc.get())) }); return value; }
  };
  for (const [label, variant] of Object.entries(variants)) {
    if (!contract(variant).length) fail(`v60.78 interpretation lazy stages: broken variant "${label}" was not caught`);
  }

  // The selector's reuse: the screener rows arriving rebuild with the same regime object and do not compute the market
  // read of either build; a market read the last build computed is handed on as the same object.
  const { pageRoot, state } = page([]);
  const first = marketInterpretation(pageRoot, { nowMs });
  state.screener = { ...state.screener, rows };
  const second = marketInterpretation(pageRoot, { nowMs });
  if (second === first || second.regime !== first.regime) fail('v60.78 the rows arriving rebuild the interpretation on the same regime object');
  if (computedStages(first).length || computedStages(second).length) fail(`v60.78 a reuse rebuild computed lazy stages: ${computedStages(first)} / ${computedStages(second)}`);
  if (marketInterpretation(pageRoot, { nowMs }) !== second) fail('v60.78 the selector returns the same interpretation object while its inputs are unchanged');
  const read = second.marketRead;
  state.screener = { ...state.screener, rows: rows.slice(1) };
  const third = marketInterpretation(pageRoot, { nowMs });
  if (third.marketRead !== read || computedStages(third).includes('marketRead') !== true) fail('v60.78 a computed market read is handed to the next build as the same object');
}
