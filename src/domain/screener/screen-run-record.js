// A screen run as a stored record and its replay: the inputs, the definition and the run frozen together, and the check
// that the same inputs give the same result. Only the screener's 실행 and its saved-run list use them, so they live
// apart from the engine the boot bundle carries (src/app/bootstrap.js imports this on the first run).
import { immutableCopy, stableHash } from '../../data/contracts/screener.js';
import { runScreen, SCREEN_ENGINE_VERSION } from './screen-engine.js';

export function captureScreenRun(input, result = runScreen(input)) {
  const record = JSON.parse(JSON.stringify({
    schemaVersion: 'screener-run-record.v1',
    definition: input.definition,
    rows: input.rows || [],
    snapshotId: input.snapshotId || 'unknown',
    providerSet: input.providerSet || [],
    metadata: input.metadata || {},
    engineVersion: result.run.engineVersion,
    run: result.run
  }));
  record.contentHash = stableHash(record);
  return immutableCopy(record);
}

export function replayScreenRun(record) {
  // A screen-engine.v5 record predates the calculation input identity. It is
  // verified under legacy_identity_semantics — the stored inputs, hash and result are checked
  // against the v5 formula that produced them, never re-derived from the current live feed.
  const legacyIdentity = record?.run?.calculationInputId == null;
  if (record?.schemaVersion !== 'screener-run-record.v1') throw new Error('SCREEN_REPLAY_VERSION_UNSUPPORTED');
  if (legacyIdentity ? record.engineVersion !== 'screen-engine.v5' : !['screen-engine.v6', SCREEN_ENGINE_VERSION].includes(record.engineVersion)) throw new Error('SCREEN_REPLAY_VERSION_UNSUPPORTED');
  const { contentHash, ...content } = record;
  if (contentHash !== stableHash(content)) throw new Error('SCREEN_REPLAY_CONTENT_MISMATCH');
  const result = runScreen({ ...record, startedAt: record.run.startedAt, completedAt: record.run.completedAt, legacyResultIdentity: legacyIdentity, ...(record.run?.factorInputPolicy ? { factorInputPolicy: record.run.factorInputPolicy } : {}) });
  if (result.resultHash !== record.run.resultHash || result.explanationsHash !== record.run.explanationsHash) throw new Error('SCREEN_REPLAY_RESULT_MISMATCH');
  if (!legacyIdentity && result.run.calculationInputId !== record.run.calculationInputId) throw new Error('SCREEN_REPLAY_INPUT_MISMATCH');
  return result;
}
