import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [code, reference, output] = process.argv.slice(2);
assert.ok(code && reference && output, 'usage: node <script> <frozen-code> <Git-reference> <output>');
const load = (file) => import(pathToFileURL(resolve(code, file)));
const { DATA_SOURCE_REGISTRY, CRITICAL_DATA_GAP_REGISTRY } = await load('src/data/contracts/source-registry.js');
const { createEvidence, evaluateEvidence, isDecisionEligibleRightsId, normalizeAllowedUse, degradeAllowedUseOnStatus } = await load('src/data/contracts/evidence.js');
const { validateOperationsStatus } = await load('src/data/contracts/operations.js');
const { validateMarketSnapshot } = await load('src/data/contracts/market-snapshot.js');
const { readReconciliationState, assessServerCycle, fetchServerData } = await load('src/data/server-data.js');
const { createEvidenceStore } = await load('src/data/evidence-store.js');
const { regimeMarketInput } = await load('src/domain/market/interpretation/inputs.js');
const { buildMarketRegime } = await load('src/domain/briefing/market-read.js');
const { readHistoryRows } = await load('src/domain/market/indices/history-rows.js');
const { buildReconciliationStatus } = await import('../../scripts/build-reconciliation-status.mjs');

const [revision, observedClock] = execFileSync('git', ['show', '-s', '--format=%H %cI', reference], { encoding: 'utf8' }).trim().split(' ');
const hashes = {};
function read(file) {
  const bytes = execFileSync('git', ['show', `${revision}:public-data/${file}.json`], { maxBuffer: 25 * 1024 * 1024 });
  hashes[file] = createHash('sha256').update(bytes).digest('hex');
  return JSON.parse(bytes);
}
const recon = read('reconciliation-status');
const ops = read('operations-status');
const snapshot = read('market-snapshot');
const data = read('data');
const macroHistory = read('macro-history');
const history = readHistoryRows(read('history'));
const screener = read('screener');
const ids = Object.keys(DATA_SOURCE_REGISTRY);
assert.equal(new Set(recon.categories.map((row) => row.categoryId)).size, ids.length);
assert.deepEqual([...recon.categories.map((row) => row.categoryId)].sort(), [...ids].sort());
const rows = recon.categories.map((row) => {
  const reg = DATA_SOURCE_REGISTRY[row.categoryId];
  const record = row.evidence;
  assert.equal(record.required, record.checks.length, row.categoryId);
  assert.ok(recon.rightsVocabulary.includes(record.rights), row.categoryId);
  assert.equal(record.promotable, row.status === 'MATCH' && record.rights === 'VERIFIED' && record.observed === record.required, row.categoryId);
  return { category: row.categoryId, status: row.status, rights: record.rights, promotable: record.promotable, observed: record.observed, required: record.required,
    gate: record.gate, allowedUseCeiling: reg.allowedUseCeiling ?? null, producer: reg.producer, cadence: reg.cadence, consumers: reg.consumers, artifacts: reg.artifacts,
    origins: reg.origins.map(({ id, authority, access, rights, owner, url }) => ({ id, authority, access, rights, owner, url })),
    checks: record.checks.map(({ id, status, sourceArtifact, detail }) => ({ id, status, sourceArtifact, detail })) };
});
assert.deepEqual(rows.reduce((n, r) => ({ ...n, [r.status]: (n[r.status] || 0) + 1 }), {}), recon.counts);
const replay = buildReconciliationStatus({ data, marketSnapshot: snapshot, screener, history, now: recon.generatedAt });
const replayDiffs = rows.flatMap((row) => {
  const regenerated = replay.categories.find((v) => v.categoryId === row.category);
  if (!regenerated) return [{ category: row.category, issue: 'missing' }];
  const actual = [row.status, row.rights, row.promotable, row.observed, row.required];
  const rerun = [regenerated.status, regenerated.evidence.rights, regenerated.evidence.promotable, regenerated.evidence.observed, regenerated.evidence.required];
  return JSON.stringify(actual) === JSON.stringify(rerun) ? [] : [{ category: row.category, actual, rerun }];
});

const now = Date.parse(observedClock);
const input = { metric: 'fixture.official.index', value: 100, unit: 'index', sourceKind: 'T1_OFFICIAL', source: 'fixture', revisionId: 'fixture-v1',
  status: 'fresh', observedAt: new Date(now - 3000).toISOString(), freshnessMs: 60000, quality: { status: 'CURRENT' }, allowedUse: 'decision', allowedUseCeiling: 'decision' };
const synthRights = ['REVIEW_REQUIRED', 'UNKNOWN', 'OPERATOR_REQUIRED', 'UNAVAILABLE', 'DENIED', 'BLOCKED', 'REVOKED', 'VERIFIED', 'PUBLIC_REFERENCE', 'fixture-unregistered', ''];
const probes = synthRights.map((rightsId) => {
  const ev = createEvidence({ ...input, rightsId }, { now });
  const r = evaluateEvidence(ev, { now, purpose: 'decision' });
  return { rightsId, eligibleHelper: isDecisionEligibleRightsId(rightsId), decision: r.ok, errors: r.errors };
});
assert.equal(probes.find((x) => x.rightsId === 'REVIEW_REQUIRED').decision, false);
assert.equal(probes.find((x) => x.rightsId === 'OPERATOR_REQUIRED').decision, true);
assert.equal(probes.find((x) => x.rightsId === 'UNAVAILABLE').decision, true);
assert.equal(probes.find((x) => x.rightsId === 'fixture-unregistered').decision, true);
const degraded = ['stale', 'failed', 'ok', 'retained', 'missing', 'blocked'].map((status) => {
  const result = degradeAllowedUseOnStatus({ status, allowedUse: 'decision' });
  return { status, now: result.allowedUse, original: result.allowedUseDeclared ?? null };
});
const displayRights = ['DENIED', 'BLOCKED', 'REVIEW_REQUIRED', 'UNAVAILABLE', ''].map((rightsId) => {
  const ev = createEvidence({ ...input, rightsId, allowedUse: 'reference', allowedUseCeiling: 'reference' }, { now });
  return { rightsId, runtimeDisplay: evaluateEvidence(ev, { now, purpose: 'display' }).ok, runtimeDecision: evaluateEvidence(ev, { now, purpose: 'decision' }).ok };
});
const at = (offsetMs) => new Date(now + offsetMs).toISOString();
const stateStore = createEvidenceStore({ now: () => now });
const stateSeed = { metric: 'fixture.observation.permission', value: 100, sourceKind: 'T1_OFFICIAL', status: 'reference',
  rightsId: 'VERIFIED', allowedUse: 'reference', observedAt: at(-60000), fetchedAt: at(-30000), revisionId: 'fixture-initial' };
const stored = stateStore.ingest(stateSeed);
const revoke = { ...stateSeed, rightsId: 'REVOKED', allowedUse: 'none', rightsEffectiveAt: at(-10000), revisionId: 'fixture-revoke' };
const effectiveOnly = stateStore.ingest(revoke);
const withFreshFetch = stateStore.ingest({ ...revoke, fetchedAt: at(-10000) });
assert.equal(effectiveOnly.rightsId, 'VERIFIED');
assert.equal(withFreshFetch.rightsId, 'REVOKED');
const chronology = { initialRightsId: stored.rightsId, whenOnlyRightsEffectiveAtAdvanced: effectiveOnly.rightsId,
  whenFetchedAtAlsoAdvanced: withFreshFetch.rightsId, rightsEffectiveAtSurvivedEvidenceProjection: Object.hasOwn(createEvidence(revoke, { now }), 'rightsEffectiveAt') };

const watch = ['hyOas', 'igOas', 'bbOas', 'bOas', 'cccOas'];
const ice = watch.map((key) => {
  const s = macroHistory.series[key];
  const obs = s.observations;
  return { key, count: obs.length, from: obs.at(0)[0], through: obs.at(-1)[0], latest: obs.at(-1)[1], fields: Object.keys(s), rightsId: s.rightsId || null, allowedUse: s.allowedUse || null };
});
const uses = [...snapshot.quotes, ...snapshot.evidenceQuotes].map((row) => ({ id: row.instrumentId, source: row.source, sourceKind: row.sourceKind, rawUse: row.allowedUse,
  normalizedUse: normalizeAllowedUse(row.allowedUse), rightsId: row.rightsId ?? null, quality: row.quality }));
const snapshotGate = validateMarketSnapshot(snapshot);
const opsGate = validateOperationsStatus(ops);
const removeIce = { ...macroHistory, series: Object.fromEntries(Object.entries(macroHistory.series).filter(([key]) => !watch.includes(key))) };
const evaluate = (name, { macro = data.macro, macroSeries = macroHistory, closes = history, fearGreed = data.fearGreed, metadata = {} } = {}) => {
  const regime = buildMarketRegime(regimeMarketInput({ macro: { ...macro, ...metadata }, macroHistory: macroSeries, history: closes, fearGreed, nowMs: now }));
  const axis = regime.axes.find((v) => v.id === 'credit');
  return { name, counts: regime.counts, overall: regime.overall, asOf: regime.asOf, state: axis?.state, evidence: axis?.evidence, basis: axis?.basis };
};
const withoutSnapshotHy = { ...data.macro, hyOAS: null, hyOASDelta5: null, _asOf_hyOAS: null };
const withFearScore = (fg) => history.map((row) => row.fg == null ? row : { ...row, fg });
const regimeCases = [evaluate('current-published-ice'), evaluate('snapshot-removed-history-retained', { macro: withoutSnapshotHy }),
  evaluate('history-and-snapshot-removed', { macro: withoutSnapshotHy, macroSeries: removeIce }),
  evaluate('mock-denied-rights-metadata-only', { metadata: { _rights_hyOAS: 'DENIED', rightsId: 'DENIED', allowedUse: 'none' } }),
  evaluate('fear-greed-low', { closes: withFearScore(1), fearGreed: { ...data.fearGreed, score: 1 } }),
  evaluate('fear-greed-high', { closes: withFearScore(99), fearGreed: { ...data.fearGreed, score: 99 } })];
assert.notEqual(regimeCases[0].state, 'unknown');
assert.notEqual(regimeCases[1].state, 'unknown');
assert.equal(regimeCases[2].state, 'unknown');
assert.equal(regimeCases[3].state, regimeCases[0].state);
assert.deepEqual(regimeCases[4].counts, regimeCases[5].counts);
assert.deepEqual(regimeCases.slice(-2).map((v) => v.evidence.find(([label]) => label === '공포·탐욕 (참고)')?.[1]), ['1', '99']);

const paired = readReconciliationState(recon, data.meta.marketSnapshotRevision, now);
const mismatched = readReconciliationState(recon, 'fixture-other-snapshot', now);
const missingRecon = await fetchServerData({ now: () => now, fetch: async (url) => url.includes('reconciliation-status.json')
  ? new Response('', { status: 503 }) : new Response(JSON.stringify(data)) });
assert.equal(paired.status, 'ready');
assert.equal(mismatched.status, 'stale');
assert.equal(missingRecon.ok, true);
assert.equal(missingRecon.reconciliation.status, 'unavailable');
assert.equal(missingRecon.data.macro.hyOAS, data.macro.hyOAS);
const browserDataGate = { paired: { status: paired.status, total: paired.categories.length }, mismatched: mismatched.status,
  missingReconciliation: { status: missingRecon.reconciliation.status, dataAccepted: missingRecon.ok, hyStillInPayload: missingRecon.data.macro.hyOAS },
  core: assessServerCycle(data.meta, now) };

const report = { revision, observedClock, hashes, reconciliation: { at: recon.generatedAt, counts: recon.counts, rows, replayDiffs, criticalCount: Object.keys(CRITICAL_DATA_GAP_REGISTRY).length },
  operations: { validation: opsGate, reconciliation: ops.reconciliation, providers: Object.fromEntries(Object.entries(ops.providers).map(([key, p]) => [key, { rights: p.rights, use: p.use, status: p.status, statusCode: p.statusCode }])) },
  quoteRows: { validation: snapshotGate, uses }, ice, policyProbes: { probes, displayRights, degraded, chronology }, regimeCases, browserDataGate };
writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({ categories: rows.length, origins: rows.reduce((n, x) => n + x.origins.length, 0), replayDiffs: replayDiffs.length,
  quotes: uses.length, iceObservations: ice.reduce((n, s) => n + s.count, 0), output }));
