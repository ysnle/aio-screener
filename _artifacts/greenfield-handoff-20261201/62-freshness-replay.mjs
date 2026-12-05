import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { ARTIFACT_FRESHNESS, MANUAL_ARTIFACTS, artifactBasisSession, artifactContractDrift, artifactProducedAt, freshnessLedgerPath, freshnessState, ledgerFileState, sameExceptVolatile, unchangedArtifactUsable } from '../src/data/contracts/artifact-freshness.js';
import { workflowPublishes } from '../scripts/lib/data-publish-sets.mjs';
import { buildLedger } from '../scripts/write-freshness-ledger.mjs';
import { collectSourcePlanes, planeFresh, readPreviousPlanes, sourcePlanes } from '../scripts/producer/source-planes.mjs';

const baseline = 'e4a17715db36dc9db2528dcdc3b3509af013ee09';
const latest = '309f6f471c6dbbad34bacabf9e48ebdd3dcafec8';
const [gitRoot, output] = process.argv.slice(2);
const asOf = '2026-12-02T07:30:00Z';
const base = 'https://ysnle.github.io/aio-screener/';
const now = Date.parse(asOf);
const exists = (path) => existsSync(new URL(`../${path}`, import.meta.url));
const local = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const read = (rev, path) => {
  try {
    return JSON.parse(rev === baseline ? local(path) : execFileSync('git', ['-C', gitRoot, 'show', `${rev}:${path}`], { encoding: 'utf8', maxBuffer: 80 * 1024 ** 2, stdio: ['ignore', 'pipe', 'ignore'] }));
  } catch { return null; }
};
const checks = [];
function check(id, unit, expected, run) {
  try { const actual = run(); checks.push({ id, unit, expected, actual, match: isDeepStrictEqual(actual, expected) }); }
  catch (error) { checks.push({ id, unit, expected, error: error.message, match: false }); }
}
async function checkAsync(id, unit, expected, run) {
  try { const actual = await run(); checks.push({ id, unit, expected, actual, match: isDeepStrictEqual(actual, expected) }); }
  catch (error) { checks.push({ id, unit, expected, error: error.message, match: false }); }
}
const iso = (ms) => new Date(ms).toISOString();
const normalRow = { checkedAt: iso(now - 15000), producedAt: iso(now - 60000), basisSession: { US: '2026-12-01' }, expectedEveryMinutes: 30, staleAfterMinutes: 120, lastAttempt: { at: asOf, status: 'updated' } };
const staticBuilderCoverage = Object.entries(ARTIFACT_FRESHNESS).map(([file, spec]) => ({ file, workflow: spec.workflow, producer: spec.producer,
  producerExists: exists(spec.producer), workflowExists: exists(`.github/workflows/${spec.workflow}`), publishSet: workflowPublishes(spec.workflow, `public-data/${file}`), ledger: spec.ledger !== false }));
check('PIPE-01', 'all declared workflow and producer paths exist', [], () => staticBuilderCoverage.filter((row) => !row.producerExists || !row.workflowExists));
check('PIPE-02', 'all declared auto artifacts have an authorized publish path', [], () => staticBuilderCoverage.filter((row) => !row.publishSet));
check('PIPE-03', 'declared missing artifact is unavailable before last-known-good policy', 'unknown', () => freshnessState({ ...normalRow, producedAt: null, basisSession: null, lastAttempt: { at: asOf, status: 'missing' } }, now));
check('PIPE-04', 'unsupported market dates cannot become current from clock alone', 'unknown', () => freshnessState({ ...normalRow, basisSession: { US: '2026-02-31' } }, now));
check('PIPE-05', 'a future session and a future clock cannot become current', ['unknown', 'unknown'], () => [
  freshnessState({ ...normalRow, checkedAt: iso(now + 2 * 3600000) }, now),
  freshnessState({ ...normalRow, basisSession: { US: '2026-12-04' } }, now)
]);
check('PIPE-06', 'a drifted required basis path leaves current unavailable', 'unknown', () => freshnessState({ ...normalRow, basisSession: null, contractDrift: ['basis:US'] }, now));
check('PIPE-07', 'a receipt from an unrelated schema and workflow is not valid for the target artifact', 'unknown', () => ledgerFileState('market-day.json', {
  schemaVersion: 'future-unrecognized', workflow: 'event-briefs.yml', artifacts: { 'market-day.json': normalRow }
}, now));
check('PIPE-08', 'preserve cached bytes only while unblocked and the own clock can be dated', [false, false, true, false], () => ['stale', 'blocked', 'unknown', 'unknown']
  .map((state, index) => unchangedArtifactUsable(state, index === 3 ? iso(now + 60) : iso(now - 60000), now, 120000)));
check('PIPE-09', 'order of properties must not make semantically unchanged JSON look updated', true,
  () => sameExceptVolatile({ a: 1, b: { x: 2, y: 3 }, generatedAt: 'old' }, { b: { y: 3, x: 2 }, generatedAt: 'new', a: 1 }, ['generatedAt']));
check('PIPE-10', 'not-written artifacts retain previous check time', ['not-written', iso(now - 180000)], () => {
  const file = 'market-day.json';
  const ledger = buildLedger({ workflow: 'refresh-data.yml', runStartedMs: now - 1000, nowIso: asOf,
    previous: { artifacts: { [file]: { checkedAt: iso(now - 180000) } } }, readArtifact: (id) => id === file ? { payload: { generatedAt: iso(now - 240000), sessions: { us: '2026-12-01' } } } : null,
    writeArtifact: () => {}, wasWritten: () => false, headArtifact: () => null });
  return [ledger.artifacts[file].lastAttempt.status, ledger.artifacts[file].checkedAt];
});
check('PIPE-11', 'timestamp-only write confirms the read and restores exact prior bytes', ['unchanged', asOf, iso(now - 240000), 'old bytes'], () => {
  const file = 'market-day.json';
  let bytes;
  const payload = { generatedAt: iso(now - 240000), sessions: { us: '2026-12-01' }, facts: [] };
  const ledger = buildLedger({ workflow: 'refresh-data.yml', runStartedMs: now - 1000, nowIso: asOf,
    readArtifact: (id) => id === file ? { payload: { ...payload, generatedAt: asOf } } : null,
    wasWritten: () => true, writeArtifact: (_, old) => { bytes = old; }, headArtifact: () => ({ payload, bytes: 'old bytes' }) });
  const r = ledger.artifacts[file];
  return [r.lastAttempt.status, r.checkedAt, r.producedAt, bytes];
});
check('PIPE-12', 'null market value with present shape and absent market shape are distinguished', [[], ['basis:US', 'basis:KR']], () => [
  artifactContractDrift('market-day.json', { generatedAt: asOf, sessions: { us: null } }),
  artifactContractDrift('market-day.json', { generatedAt: asOf })
]);

const work = [...new Set(staticBuilderCoverage.filter((row) => row.ledger).map(({ workflow }) => workflow))];
const dataObservations = [baseline, latest].map((rev) => {
  const ledgers = Object.fromEntries(work.map((workflow) => [workflow, read(rev, freshnessLedgerPath(workflow))]));
  const scope = Object.entries(ARTIFACT_FRESHNESS).map(([file, spec]) => {
    const raw = read(rev, `public-data/${file}`);
    const row = ledgers[spec.workflow]?.artifacts?.[file];
    const actualBasis = artifactBasisSession(file, raw);
    const actualProducedAt = artifactProducedAt(file, raw);
    const missingRow = spec.ledger !== false && !row;
    return { file, workflow: spec.workflow, producer: spec.producer, present: !!raw, missingRow, ledger: spec.ledger !== false,
      actualBasis, actualProducedAt, declaredContractDrift: artifactContractDrift(file, raw),
      rowState: row ? freshnessState(row, now) : 'unknown', ledgerClockMatchesArtifact: !row || row.producedAt === actualProducedAt,
      ledgerBasisMatchesArtifact: !row || isDeepStrictEqual(row.basisSession, actualBasis),
      lastAttempt: row?.lastAttempt?.status || null };
  });
  return { rev, ledgers: Object.entries(ledgers).map(([workflow, item]) => ({ workflow, rowCount: Object.keys(item?.artifacts || {}).length, writtenAt: item?.writtenAt || null })), scope };
});
check('PIPE-13', 'declared clock and basis are consistent with the compared publishing receipts', [], () => dataObservations.flatMap(({ rev, scope }) => scope.filter((row) => !row.ledgerClockMatchesArtifact || !row.ledgerBasisMatchesArtifact).map((row) => ({ rev, file: row.file, clock: row.ledgerClockMatchesArtifact, basis: row.ledgerBasisMatchesArtifact }))));

const durablePrevious = read(latest, 'public-data/data.json');
const activeSourcePlanes = sourcePlanes({ prior: readPreviousPlanes(durablePrevious), attemptedAt: asOf, env: {} });
const coldSourcePlanes = sourcePlanes({ prior: readPreviousPlanes(null), attemptedAt: asOf, env: {} });
const fallbackShape = (value) => Array.isArray(value) ? { form: 'array', rows: value.length, errors: value.filter((row) => row.__error).length } : { form: typeof value, status: value?.status || value?._source || null, hasFailureReason: !!(value?.failureReason || value?._failureReason || value?.reason) };
const sourcePlaneObservations = await Promise.all([[coldSourcePlanes, 'cold'], [activeSourcePlanes, 'with-previous-artifact']].map(async ([planes, setup]) => {
  const simulated = planes.map((plane) => ({ ...plane, run: () => { throw new Error('fixture upstream unavailable'); } }));
  const { values, failures } = await collectSourcePlanes(simulated, { warn() {} });
  return { setup, rows: planes.map(({ id }) => ({ id, fallback: fallbackShape(values[id]), rejected: Boolean(failures[id]), incorrectlyFresh: planeFresh(id, values[id]) })) };
}));
check('SOURCE-01', 'all declared source lanes return a diagnostic on an isolated upstream throw', [11, 11], () => sourcePlaneObservations.map((run) => run.rows.filter((row) => row.rejected && row.fallback.form !== 'undefined').length));
check('SOURCE-02', 'none of the actual fallback values is considered a fresh read by its policy', [], () => sourcePlaneObservations.flatMap((run) => run.rows.filter((row) => row.incorrectlyFresh)));
await checkAsync('SOURCE-03', 'a null result and a thrown result retain the unrelated successful lane', [7, ['empty', 'failed']], async () => {
  const results = await collectSourcePlanes([
    { id: 'good', run: () => 7 }, { id: 'empty', run: () => null, fallback: () => null }, { id: 'failed', run: () => { throw new Error('unavailable'); }, fallback: () => null }
  ], { warn() {} });
  return [results.values.good, Object.keys(results.failures)];
});
await checkAsync('SOURCE-04', 'a fallback failure cannot reject the independently healthy result', 7, async () => {
  try {
    const result = await collectSourcePlanes([
      { id: 'first', run: () => 7 }, { id: 'second', run: () => { throw new Error('upstream error'); }, fallback: () => { throw new Error('fallback error'); } }
    ], { warn() {} });
    return result.values.first;
  } catch (error) { return error.message; }
});
await checkAsync('SOURCE-05', 'without an input validator, a malformed non-null provider payload must be exposed as rejected', true, async () => {
  const result = await collectSourcePlanes([{ id: 'malformed', run: () => false, fallback: () => null }], { warn() {} });
  return Object.hasOwn(result.failures, 'malformed');
});
check('SOURCE-06', 'prior FX cross-check is read from the exact independently stored official row', true,
  () => isDeepStrictEqual(readPreviousPlanes(durablePrevious).fredDexkous, durablePrevious.providerCrossChecks?.fx?.official ?? null));

let live = null;
if (process.argv.includes('--live')) {
  const observedAt = new Date().toISOString();
  const results = await Promise.all(work.map(async (workflow) => {
    const response = await fetch(new URL(freshnessLedgerPath(workflow), base), { headers: { 'cache-control': 'no-cache' }, signal: AbortSignal.timeout(10000) });
    if (!response.ok) return { workflow, httpStatus: response.status, rows: [] };
    const value = await response.json();
    return { workflow, httpStatus: response.status, writtenAt: value.writtenAt || null, rows: Object.entries(value.artifacts || {}).map(([file, row]) => ({ file, state: ledgerFileState(file, value, Date.parse(observedAt)), producedAt: row.producedAt, checkedAt: row.checkedAt, attempt: row.lastAttempt, basisSession: row.basisSession, drift: row.contractDrift || [] })) };
  }));
  live = { observedAt, results };
}

const result = { baseline, latest, observedAt: asOf, autoArtifacts: staticBuilderCoverage.length, manualArtifacts: Object.keys(MANUAL_ARTIFACTS), staticBuilderCoverage, dataObservations, sourcePlaneObservations, live,
  totals: { checks: checks.length, match: checks.filter((row) => row.match).length, differing: checks.filter((row) => !row.match).length }, checks };
if (output) writeFileSync(output, JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ totals: result.totals, differences: checks.filter((row) => !row.match), autoArtifacts: result.autoArtifacts, manual: result.manualArtifacts.length,
  recorded: dataObservations.map(({ rev, scope }) => ({ rev, absentArtifacts: scope.filter((row) => !row.present), missingLedger: scope.filter((row) => row.missingRow), drift: scope.filter((row) => row.declaredContractDrift.length), stale: scope.filter((row) => row.rowState === 'stale').map((row) => row.file) })),
  live: live?.results.map(({ workflow, httpStatus, rows }) => ({ workflow, httpStatus, total: rows.length, states: rows.reduce((m, row) => (m[row.state] = (m[row.state] || 0) + 1, m), {}) })) ?? null }, null, 2));
