// The outcome vocabulary of one data-refresh task, shared by the scheduler that records it (src/app/refresh-scheduler.js)
// and the progress surface that reads it (src/ui/components/refresh-progress.js). It lives in the data layer so the UI
// does not import the app layer that composes the scheduler.

// Who answers each task, named on the refresh line when its calls fail.
export const REFRESH_PROVIDER_WORDS = Object.freeze({ quotes: '시세 제공처', news: '뉴스 제공처', krDynamic: '네이버 한국 시세', marketSnapshot: '시장 스냅샷 서버' });
const OUTCOMES = ['adopted', 'kept', 'skipped', 'failed'];
// A task run's one outcome: adopted (new data written), kept (answered, nothing newer written), skipped (no call made)
// or failed (calls made, none useful). An older row without updated:false that succeeded is adopted.
export function taskOutcomeOf(run) {
  if (!run || typeof run !== 'object') return 'skipped';
  if (OUTCOMES.includes(run.outcome)) return run.outcome;
  return run.skipped ? 'skipped' : !run.ok ? 'failed' : run.updated === false ? 'kept' : 'adopted';
}
// warn when a call failed, skipped when no task made a call, else ok.
export function refreshRunStatus(results) {
  const list = Array.isArray(results) ? results : [];
  const outcomes = list.map(taskOutcomeOf);
  if (outcomes.includes('failed') || list.some((run) => run && run.partial)) return 'warn';
  return outcomes.every((outcome) => outcome === 'skipped') ? 'skipped' : 'ok';
}
