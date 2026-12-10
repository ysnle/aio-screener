// Operations alert reconciliation, called by .github/workflows/operations-alert.yml (actions/github-script).
// Two alert families, each one issue per episode (a closed episode is never reopened; the next one is a new issue, so
// no issue collects a reopen/recover comment pair per flap — issue #4 reached 242 comments that way):
//
//   reconcileWorkflowRun   one issue per (workflow, event class). CI splits its push runs from the dispatched data-CI runs:
//                          the 20-minute data-CI dispatches always started after a red push run, so the old
//                          "newest run owns the alert" rule stood every push failure down (12-09 13:28Z, 13:58Z, 12-10 06:20Z).
//   reconcilePipelineDown  PIPELINE-DOWN: the data freshness watchdog failed twice in a row, or it stopped running, or no
//                          market refresh succeeded for too long (dead-man's switch). Assigned to the repository owner so
//                          GitHub emails them; Korean title with the outage start.
//
// Comments are written only on a state change: the issue is created (that is the notification) and one recovery comment
// when it closes. A changed failure signature or a longer streak rewrites the body in place (silent).
import { createHash } from 'node:crypto';

export const ALERT_LABEL = 'aio-operations-alert';
export const PIPELINE_DOWN_MARKER = '<!-- aio-pipeline-down -->';
export const WATCHDOG_WORKFLOW = 'Data freshness watchdog';
export const WATCHDOG_FILE = 'data-watchdog.yml';
export const REFRESH_FILE = 'refresh-data.yml';
// Dead-man limits (minutes), derived from the designed cadences:
// - watchdog: the data-plane Worker dispatches it hourly at :35, GitHub's '23 * * * *' cron is the backstop and every Pages
//   deploy starts it too, so a healthy gap is <= 60 min. 180 = three missed hourly slots in a row.
// - refresh: the Worker dispatches every 30 min (:20/:50) with the :17/:47 cron as fallback. In the weekend quiet window
//   (scripts/refresh-cadence.mjs) the skip slots still end `success`, and a news cycle runs end to end every ~60 min, so a
//   skip window never ages the last success past ~60 min. 180 = six missed weekday slots / three missed weekend cycles,
//   and it sits just past the watchdog's own live-data age limit (AIO_LIVE_MAX_AGE_MIN 150).
export const WATCHDOG_MAX_SILENCE_MIN = 180;
export const REFRESH_MAX_SILENCE_MIN = 180;
export const WATCHDOG_FAILURE_STREAK = 2;
const IGNORED_CONCLUSIONS = ['skipped', 'neutral', 'cancelled'];
const MINUTE = 60000;

// 2026-10-19 pipeline redesign: a refresh run whose cadence gate skipped every work job observed nothing.
const GATE_JOBS = ['cadence'];
const GATED_WORKFLOWS = ['Refresh market data'];
// v58.77 / v59.45: deploy workflows end success when main moved on; only a passed verification step observed the target.
const WORK_STEPS = {
  'Deploy GitHub Pages': 'Verify released Pages and all external planes',
  'Deploy AI proxy': 'Verify health, readiness, CORS, and fail-closed origin',
  'Deploy fast data plane': 'Smoke check fast plane',
  'Event briefs (FOMC and market-mover earnings)': 'Build event briefs'
};
// A deploy runs only when its inputs change, so its verified success closes on its own; every scheduled lane needs two.
const DEPLOY_WORKFLOWS = ['Deploy GitHub Pages', 'Deploy AI proxy', 'Deploy fast data plane'];

const startedAt = (run) => Date.parse(run.run_started_at || run.created_at || '') || 0;
const byStartDesc = (left, right) => startedAt(right) - startedAt(left);

/** Event class that owns a separate alert: CI push runs vs every other CI trigger; one class for the other workflows. */
export function eventClass(workflow, run) {
  if (workflow !== 'CI') return null;
  return run?.event === 'push' ? 'push' : 'dispatched';
}

export function alertKey(workflow, run) {
  const kind = eventClass(workflow, run);
  return kind ? `${workflow} (${kind})` : workflow;
}

export const alertMarker = (key) => `<!-- aio-operations-alert:${key} -->`;

/** Completed main-branch runs of this repository that observed something, newest start first. */
export function comparableRuns(runs, repoFullName) {
  return (runs || [])
    .filter((candidate) => candidate.head_branch === 'main'
      && candidate.head_repository?.full_name === repoFullName
      && candidate.event !== 'pull_request'
      && !IGNORED_CONCLUSIONS.includes(candidate.conclusion))
    .sort(byStartDesc);
}

export function kst(ms) {
  if (!Number.isFinite(ms)) return '알 수 없음';
  return `${new Date(ms + 9 * 3600000).toISOString().slice(0, 16).replace('T', ' ')} KST`;
}

async function ensureLabel(github, owner, repo) {
  try {
    await github.rest.issues.getLabel({ owner, repo, name: ALERT_LABEL });
  } catch (error) {
    if (error.status !== 404) throw error;
    await github.rest.issues.createLabel({ owner, repo, name: ALERT_LABEL, color: 'B60205', description: 'Automated AIO workflow recovery alert' });
  }
}

async function findOpenIssue(github, owner, repo, marker) {
  const issues = await github.paginate(github.rest.issues.listForRepo, { owner, repo, state: 'open', labels: ALERT_LABEL, per_page: 100 });
  return (issues || []).find((issue) => !issue.pull_request && issue.state === 'open' && String(issue.body || '').includes(marker)) || null;
}

export async function reconcileWorkflowRun({ github, context, core }) {
  const run = context.payload.workflow_run;
  // v59.78: the workflow's name, not the run-name ('Refresh market data · scheduler').
  const workflow = context.payload.workflow?.name || run.name;
  const owner = context.repo.owner;
  const repo = context.repo.repo;
  const info = (message) => core.info(message);
  // The watchdog's verdict is PIPELINE-DOWN (reconcilePipelineDown), not a per-workflow issue.
  if (workflow === WATCHDOG_WORKFLOW) { info('The data freshness watchdog is judged by the PIPELINE-DOWN job.'); return { action: 'pipeline-down-owned' }; }
  // P1598: planned skips/cancellations are not new failures.
  if (IGNORED_CONCLUSIONS.includes(run.conclusion)) return { action: 'ignored' };
  const key = alertKey(workflow, run);
  const marker = alertMarker(key);
  const kind = eventClass(workflow, run);
  // Push runs are a few a day among ~70 data-CI dispatches, so the push class asks the API for push runs only (the 100
  // newest CI runs would otherwise hold at most one push run and no streak could form).
  const recent = await github.rest.actions.listWorkflowRuns({ owner, repo, workflow_id: run.workflow_id, branch: 'main', status: 'completed', per_page: 100, ...(kind === 'push' ? { event: 'push' } : {}) });
  // v60.14: ordered by start time. Only runs of the same event class compete for the alert: a dispatched data-CI run
  // started after a red push run neither stands that failure down nor closes its issue.
  const recentRuns = comparableRuns(recent.data.workflow_runs, `${owner}/${repo}`)
    .filter((candidate) => eventClass(workflow, candidate) === kind);
  if (recentRuns[0]?.id !== run.id) {
    info(`Ignoring stale or unobserved completion; the latest ${key} run owns the alert.`);
    return { action: 'stale' };
  }
  const observedWork = async (id) => {
    if (!GATED_WORKFLOWS.includes(workflow) && !WORK_STEPS[workflow]) return true;
    try {
      const jobs = await github.paginate(github.rest.actions.listJobsForWorkflowRun, { owner, repo, run_id: id, per_page: 100 });
      if (WORK_STEPS[workflow]) return jobs.some((job) => (job.steps || []).some((step) => step.name === WORK_STEPS[workflow] && step.conclusion === 'success'));
      const work = jobs.filter((job) => !GATE_JOBS.includes(job.name));
      return !(jobs.length > work.length && work.length && work.every((job) => job.conclusion === 'skipped'));
    } catch (error) {
      // P15-OPS-01: an unreadable job list is not evidence the run did its work.
      info(`Job observation unavailable for run ${id} (api:${error.status || 'error'}); not counted as observed work.`);
      return false;
    }
  };

  await ensureLabel(github, owner, repo);
  const existing = await findOpenIssue(github, owner, repo, marker);
  const succeeded = run.conclusion === 'success';
  const timestamp = new Date(run.updated_at || Date.now()).toISOString();
  if (succeeded && !(await observedWork(run.id))) {
    info('Success without observed work (skipped, or its jobs were unreadable); the alert state is unchanged.');
    return { action: 'unchanged' };
  }
  if (succeeded) {
    if (!existing) return { action: 'clear' };
    // v58.84 hysteresis: an open alert closes only when the previous observed run also succeeded.
    if (!DEPLOY_WORKFLOWS.includes(workflow)) {
      for (const candidate of recentRuns.filter((item) => item.id !== run.id)) {
        if (candidate.conclusion === 'success' && !(await observedWork(candidate.id))) continue;
        if (candidate.conclusion !== 'success') {
          info('First success after a failure; the alert closes after a second consecutive success.');
          return { action: 'hold' };
        }
        break;
      }
    }
    await github.rest.issues.createComment({ owner, repo, issue_number: existing.number, body: `Recovered: [${workflow} run ${run.id}](${run.html_url}) succeeded at ${timestamp}.` });
    await github.rest.issues.update({ owner, repo, issue_number: existing.number, state: 'closed', state_reason: 'completed' });
    return { action: 'closed', issue: existing.number };
  }

  let failedJobs = [];
  try {
    const jobs = await github.paginate(github.rest.actions.listJobsForWorkflowRun, { owner, repo, run_id: run.id, per_page: 100 });
    failedJobs = jobs
      .filter((job) => job.conclusion && job.conclusion !== 'success' && job.conclusion !== 'skipped')
      .map((job) => ({
        name: job.name,
        conclusion: job.conclusion,
        steps: (job.steps || []).filter((step) => step.conclusion && step.conclusion !== 'success' && step.conclusion !== 'skipped').map((step) => step.name)
      }))
      .sort((left, right) => left.name.localeCompare(right.name));
  } catch (error) {
    failedJobs = [{ name: 'job-observation-unavailable', conclusion: `api:${error.status || 'error'}`, steps: [] }];
  }
  const failedGateSummary = failedJobs.length
    ? failedJobs.map((job) => `${job.name}${job.steps.length ? ` [${job.steps.join(', ')}]` : ''}`).join('; ')
    : 'no failed job detail reported by Actions API';
  // P1598: hashing the whole payload avoids collisions after a shared prefix.
  const failureSignature = createHash('sha256').update(JSON.stringify({ conclusion: run.conclusion || 'unknown', failedJobs })).digest('hex');
  let consecutiveFailures = 1;
  let firstFailure = run;
  for (const candidate of recentRuns.filter((item) => item.id !== run.id)) {
    if (candidate.conclusion === 'success') {
      if (await observedWork(candidate.id)) break;
      continue;
    }
    consecutiveFailures += 1;
    firstFailure = candidate;
  }
  if (consecutiveFailures < 2) return { action: 'below-threshold' };

  const since = new Date(startedAt(firstFailure) || Date.now()).toISOString();
  const sha = String(run.head_sha || '').slice(0, 12);
  const title = `[Operations] ${key} is ${run.conclusion || 'not successful'}`;
  const body = `${marker}\n<!-- aio-operations-alert-signature:${failureSignature} -->\n## Automated recovery alert\n\n- Workflow: **${workflow}**${kind ? `\n- Event class: **${kind}**` : ''}\n- Conclusion: **${run.conclusion || 'unknown'}**\n- Consecutive failures observed in latest 100 main runs: **${consecutiveFailures}**\n- Failing since: ${since}\n- Branch: \`${run.head_branch || 'unknown'}\`\n- Revision: \`${sha || 'unknown'}\`\n- Updated: ${timestamp}\n- Run: ${run.html_url}\n- Failed jobs/gates: ${failedGateSummary}\n- Failure signature: \`${failureSignature}\`\n\nOne issue per failure episode: repeated failures rewrite this body without a comment; it closes with one comment when the same workflow${kind ? ` (${kind} runs)` : ''} succeeds twice in a row (a verified deploy: once). A later failure opens a new issue. It does not authorize an automatic source change, commit, dispatch, or deployment.`;
  if (existing) {
    if (existing.title !== title || existing.body !== body) await github.rest.issues.update({ owner, repo, issue_number: existing.number, title, body });
    return { action: 'updated', issue: existing.number, consecutiveFailures, failureSignature };
  }
  const created = await github.rest.issues.create({ owner, repo, title, body, labels: [ALERT_LABEL] });
  return { action: 'created', issue: created?.data?.number, consecutiveFailures, failureSignature };
}

/**
 * PIPELINE-DOWN verdict from two run lists (pure).
 *   watchdogRuns: completed runs of data-watchdog.yml (any order)
 *   refreshSuccesses: successful runs of refresh-data.yml (any order; the newest is used)
 * Returns { status: 'DOWN' | 'OK' | 'HOLD', reasons: [{ id, sinceMs, detail }], sinceMs }.
 * OK needs the last two watchdog runs green (recovery hysteresis); one green run after a red streak is HOLD.
 */
export function evaluatePipelineDown({ watchdogRuns = [], refreshSuccesses = [], repoFullName, nowMs }) {
  const now = Number(nowMs);
  const watched = comparableRuns(watchdogRuns, repoFullName);
  const reasons = [];
  let streak = 0;
  for (const candidate of watched) { if (candidate.conclusion === 'success') break; streak += 1; }
  if (streak >= WATCHDOG_FAILURE_STREAK) {
    const first = watched[streak - 1];
    reasons.push({ id: 'watchdog-red', sinceMs: startedAt(first), streak, run: watched[0].html_url });
  }
  const lastWatch = watched[0];
  const lastWatchMs = lastWatch ? Date.parse(lastWatch.updated_at || lastWatch.run_started_at || lastWatch.created_at || '') : NaN;
  if (!Number.isFinite(lastWatchMs) || now - lastWatchMs > WATCHDOG_MAX_SILENCE_MIN * MINUTE) {
    reasons.push({ id: 'watchdog-silent', sinceMs: Number.isFinite(lastWatchMs) ? lastWatchMs : NaN, ageMin: Number.isFinite(lastWatchMs) ? Math.floor((now - lastWatchMs) / MINUTE) : null });
  }
  const lastRefresh = comparableRuns((refreshSuccesses || []).filter((candidate) => candidate.conclusion === 'success'), repoFullName)[0];
  const lastRefreshMs = lastRefresh ? Date.parse(lastRefresh.updated_at || lastRefresh.run_started_at || lastRefresh.created_at || '') : NaN;
  if (!Number.isFinite(lastRefreshMs) || now - lastRefreshMs > REFRESH_MAX_SILENCE_MIN * MINUTE) {
    reasons.push({ id: 'refresh-silent', sinceMs: Number.isFinite(lastRefreshMs) ? lastRefreshMs : NaN, ageMin: Number.isFinite(lastRefreshMs) ? Math.floor((now - lastRefreshMs) / MINUTE) : null });
  }
  if (reasons.length) {
    const known = reasons.map((reason) => reason.sinceMs).filter(Number.isFinite);
    return { status: 'DOWN', reasons, sinceMs: known.length ? Math.min(...known) : NaN };
  }
  const recovered = watched.length >= 2 && watched[0].conclusion === 'success' && watched[1].conclusion === 'success';
  return { status: recovered ? 'OK' : 'HOLD', reasons, sinceMs: NaN };
}

const REASON_WORDS = {
  'watchdog-red': {
    short: '데이터 점검 실패',
    line: (reason) => `데이터 점검(Data freshness watchdog)이 ${reason.streak}번 연속 실패했습니다. 최근 실행: ${reason.run}`
  },
  'watchdog-silent': {
    short: '데이터 점검 중단',
    line: (reason) => `데이터 점검이 ${reason.ageMin == null ? '기록이 없어' : `${reason.ageMin}분째`} 돌지 않습니다(기준 ${WATCHDOG_MAX_SILENCE_MIN}분). 점검을 깨우는 Cloudflare Worker나 그 토큰이 멈췄을 수 있습니다.`
  },
  'refresh-silent': {
    short: '시장 데이터 갱신 중단',
    line: (reason) => `시장 데이터 갱신(Refresh market data)이 ${reason.ageMin == null ? '성공 기록 없이' : `${reason.ageMin}분째`} 성공하지 못했습니다(기준 ${REFRESH_MAX_SILENCE_MIN}분, 주말 쉬는 시간에도 한 시간마다 돕니다).`
  }
};

export function pipelineDownIssue(verdict, nowMs) {
  const title = `[사이트 멈춤] ${verdict.reasons.map((reason) => REASON_WORDS[reason.id].short).join(' · ')} (${kst(verdict.sinceMs)}부터)`;
  const body = [
    PIPELINE_DOWN_MARKER,
    '## 사이트 데이터가 멈췄습니다',
    '',
    `- 시작: **${kst(verdict.sinceMs)}**`,
    `- 마지막 확인: ${kst(nowMs)}`,
    ...verdict.reasons.map((reason) => `- ${REASON_WORDS[reason.id].line(reason)}`),
    '',
    `이 이슈는 데이터 점검이 두 번 연속 실패하거나, 점검이 ${WATCHDOG_MAX_SILENCE_MIN}분 넘게 돌지 않거나, 시장 데이터 갱신 성공이 ${REFRESH_MAX_SILENCE_MIN}분 넘게 없을 때 열립니다. 점검이 두 번 연속 통과하고 갱신이 제때 되면 댓글 하나를 남기고 스스로 닫힙니다. 다음 멈춤은 새 이슈로 열립니다.`,
    '',
    '손으로 기록할 값(AAII 설문, FOMC 결과, 기준금리, 기한이 다가오는 수동 표)은 이 이슈가 아니라 정기 관리 이슈 한 곳에 모입니다.'
  ].join('\n');
  return { title, body };
}

export async function reconcilePipelineDown({ github, context, core, nowMs = Date.now() }) {
  const owner = context.repo.owner;
  const repo = context.repo.repo;
  const [watch, refresh] = await Promise.all([
    github.rest.actions.listWorkflowRuns({ owner, repo, workflow_id: WATCHDOG_FILE, branch: 'main', status: 'completed', per_page: 30 }),
    github.rest.actions.listWorkflowRuns({ owner, repo, workflow_id: REFRESH_FILE, branch: 'main', status: 'success', per_page: 5 })
  ]);
  const verdict = evaluatePipelineDown({ watchdogRuns: watch.data.workflow_runs, refreshSuccesses: refresh.data.workflow_runs, repoFullName: `${owner}/${repo}`, nowMs });
  core.info(`PIPELINE-DOWN verdict: ${verdict.status} ${verdict.reasons.map((reason) => reason.id).join(',') || '-'}`);
  if (verdict.status === 'HOLD') return { action: 'hold', verdict };
  await ensureLabel(github, owner, repo);
  const existing = await findOpenIssue(github, owner, repo, PIPELINE_DOWN_MARKER);
  if (verdict.status === 'OK') {
    if (!existing) return { action: 'clear', verdict };
    await github.rest.issues.createComment({ owner, repo, issue_number: existing.number, body: `복구됨: 데이터 점검이 두 번 연속 통과했고 시장 데이터 갱신도 제때 되고 있습니다 (${kst(nowMs)}).` });
    await github.rest.issues.update({ owner, repo, issue_number: existing.number, state: 'closed', state_reason: 'completed' });
    return { action: 'closed', issue: existing.number, verdict };
  }
  // The episode keeps the start it was opened with; a later reason only adds lines.
  const openedSince = Date.parse(String(existing?.body || '').match(/<!-- aio-pipeline-down-since:([^ ]+) -->/)?.[1] || '');
  const sinceMs = Number.isFinite(openedSince) ? openedSince : verdict.sinceMs;
  const { title, body } = pipelineDownIssue({ ...verdict, sinceMs }, nowMs);
  const fullBody = `${body}\n<!-- aio-pipeline-down-since:${Number.isFinite(sinceMs) ? new Date(sinceMs).toISOString() : 'unknown'} -->`;
  if (existing) {
    if (existing.title !== title || existing.body !== fullBody) await github.rest.issues.update({ owner, repo, issue_number: existing.number, title, body: fullBody });
    return { action: 'updated', issue: existing.number, verdict };
  }
  // The repository owner is assigned so GitHub emails them; the login comes from the event, never a hard-coded address.
  const created = await github.rest.issues.create({ owner, repo, title, body: fullBody, labels: [ALERT_LABEL], assignees: [owner] });
  return { action: 'created', issue: created?.data?.number, verdict, assignees: [owner] };
}
