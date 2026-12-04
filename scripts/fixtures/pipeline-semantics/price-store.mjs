// scripts/fixtures/pipeline-semantics/price-store.mjs — the price state (src/data/price-store.js) and the quote cells
// (src/ui/components/live-quote-sinks.js), composed as the page composes them (src/app/data-engine-globals.js), against
// recorded steps (scripts/fixtures/price-store/scenarios.mjs). expected.json is what the classic js/aio-data.js
// applyLiveQuotes / applyStaticFallbacks / live-binding functions and js/aio-core.js _aioSetLiveData stored, painted,
// dispatched and returned for the same steps on the same stand-in page; the modules must match it exactly.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const expectedUrl = new URL('../price-store/expected.json', import.meta.url);
const SCENARIOS = '../price-store/scenarios.mjs';
// The page helpers PriceStore (module code since v59.17) reads by bare name.
const BARE = ['_aioMetricTs', 'makeMetric', 'evaluateMetric', '_aioDecisionSourceKind', '_aioExplicitDecisionUse', '_aioDecisionQualityReady', '_aioLog', 'document'];

const firstDifference = (a, b, path = '') => {
  if (JSON.stringify(a) === JSON.stringify(b)) return null;
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
      const found = firstDifference(a[key], b[key], `${path}.${key}`);
      if (found) return found;
    }
  }
  return `${path || '(root)'}: ${JSON.stringify(a)?.slice(0, 200)} != ${JSON.stringify(b)?.slice(0, 200)}`;
};

async function runModules(load, sc) {
  const { runScenario } = await import(SCENARIOS);
  const { installDataEngineGlobals } = await load('src/app/data-engine-globals.js');
  const { installValidationStores } = await load('src/data/quality/validation-stores.js');
  return runScenario(sc, (world) => {
    const saved = BARE.map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]);
    BARE.forEach((k) => { globalThis[k] = k === 'document' ? world.root.document : world.stubs[k]; });
    installDataEngineGlobals(world.root);
    installValidationStores(world.root);
    return () => saved.forEach(([k, d]) => { if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; });
  });
}

export const cases = [
  { id: 'v60.75', name: 'quote batches, the cached-quote seed, single-value writes and the live-cell binding store, paint, dispatch and return exactly what the classic functions did', run: async ({ load }) => {
    const { scenarios } = await import(SCENARIOS);
    const expected = JSON.parse(readFileSync(expectedUrl, 'utf8'));
    assert.deepEqual(scenarios.map((sc) => sc.id).sort(), Object.keys(expected).sort(), 'v60.75 every price-state scenario has a recorded expectation');
    const differing = [];
    // v60.85 (round 11 route inputs): the store also announces each landing as one `aio:inputsLanded` { keys:
    // ['liveQuotes'] } (src/data/input-landed.js), a signal the classic code never sent. It is set aside before the
    // comparison and checked on its own: it only ever names liveQuotes, and every scenario that writes a quote sends it.
    const LANDED = (entry) => Array.isArray(entry) && entry[0] === 'window.dispatchEvent' && entry[1] === 'aio:inputsLanded';
    let landedScenarios = 0;
    for (const sc of scenarios) {
      const raw = await runModules(load, sc);
      const landed = (raw?.log || []).filter(LANDED);
      if (landed.some((entry) => JSON.stringify(entry[2]?.keys) !== '["liveQuotes"]')) differing.push(`${sc.id} announced another input: ${JSON.stringify(landed.map((entry) => entry[2]))}`);
      if (landed.length) landedScenarios += 1;
      const actual = raw && Array.isArray(raw.log) ? { ...raw, log: raw.log.filter((entry) => !LANDED(entry)) } : raw;
      const diff = firstDifference(actual, expected[sc.id]);
      if (diff) differing.push(`${sc.id} ${diff}`);
    }
    assert.deepEqual(differing, [], `v60.75 price state or quote-cell output differs from the recorded classic output:\n${differing.join('\n')}`);
    assert.ok(landedScenarios > 0, 'v60.85 a quote write announces liveQuotes (aio:inputsLanded)');
  } },
  { id: 'v60.75', name: 'an index quote paints its futures note from the futures quote already stored when the index quote is painted, not from one later in the same batch', run: async () => {
    const rec = JSON.parse(readFileSync(expectedUrl, 'utf8'))['pre-and-post-market'];
    const steps = rec.log.reduce((acc, entry) => { if (entry[0] === 'step') acc.push([]); else acc[acc.length - 1].push(entry); return acc; }, []);
    assert.ok(!steps[0].some((e) => e[0] === 'html' && e[1] === 'gspc-futures'), 'v60.75 the first batch stores ES=F after ^GSPC, so the ^GSPC futures note is not painted from it');
    assert.ok(steps[1].some((e) => e[0] === 'html' && e[1] === 'gspc-futures' && /6,020\.00 \(\+0\.37%\)/.test(e[2])), 'v60.75 the next ^GSPC quote paints the stored ES=F quote');
  } },
  { id: 'v60.75', name: 'the price state has one writer module: no other js/ or src/ runtime file assigns into _liveData, _dataSource or _quoteTimestamps', run: async () => {
    const { readdirSync, statSync } = await import('node:fs');
    const { join, relative } = await import('node:path');
    const repo = new URL('../../../', import.meta.url);
    const repoPath = decodeURIComponent(repo.pathname.replace(/^\/([A-Za-z]:)/, '$1'));
    const files = [];
    const walk = (dir) => readdirSync(dir).forEach((name) => { const p = join(dir, name); if (statSync(p).isDirectory()) walk(p); else if (/\.js$/.test(name)) files.push(p); });
    walk(join(repoPath, 'src')); walk(join(repoPath, 'js'));
    const write = /(?<![\w.])(?:window|root|globalThis)\.(?:_liveData|_dataSource|_quoteTimestamps)(?:\[[^\]]+\])?(?:\.[A-Za-z_]+)?\s*(?:=(?!=)|\|\|=|\?\?=)|Object\.assign\((?:window|root)\.(?:_liveData|_dataSource)\[/;
    const allowed = new Set(['src/data/price-store.js']);
    // Fallbacks that run only when the module graph did not load (_aioSetLiveData is then not installed).
    const moduleFailureOnly = new Set(['js/aio-core.js', 'js/aio-kr-data.js', 'js/aio-workspace.js']);
    const offenders = [];
    for (const file of files) {
      const rel = relative(repoPath, file).replace(/\\/g, '/');
      if (allowed.has(rel) || rel === 'js/aio-tests.js') continue;
      const lines = readFileSync(file, 'utf8').split('\n');
      lines.forEach((line, i) => {
        if (!write.test(line) || /^\s*\/\//.test(line)) return;
        // `X = X || {}` after the store installed X assigns the store's own object back: a read.
        if (/\b((?:window|root)\.(?:_liveData|_dataSource|_quoteTimestamps)) = \1 \|\| \{\};/.test(line)) return;
        const guarded = moduleFailureOnly.has(rel) && lines.slice(Math.max(0, i - 4), i).some((l) => /typeof window\._aioSetLiveData === 'function'/.test(l));
        if (!guarded) offenders.push(`${rel}:${i + 1}`);
      });
    }
    assert.deepEqual(offenders, [], 'v60.75 price-state writes outside src/data/price-store.js');
  } },
  { id: 'v60.75', name: 'retired quote writers stay out of the price store and the quote cells (static ATH floor, SPX ATH tracker, mkt-regime-sub label)', run: async () => {
    const src = ['src/data/price-store.js', 'src/ui/components/live-quote-sinks.js'].map((rel) => readFileSync(new URL('../../../' + rel, import.meta.url), 'utf8')).join('\n');
    assert.ok(src.includes('export function writeQuoteBatch(') && src.includes('function paintQuote('), 'v60.75 the batch writer and the per-quote painter are where this check reads');
    assert.equal(src.indexOf('7412.84'), -1, 'v60.75 no static S&P 500 ATH floor');
    assert.ok(!/_spxATH/.test(src), 'v60.75 no SPX ATH tracker write');
    assert.ok(!/getElementById\('mkt-regime-sub'\)/.test(src) && !/_athLbl/.test(src), 'v60.75 no mkt-regime-sub ATH label writer');
  } }
];
