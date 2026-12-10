import { createMarketSnapshot, TIER_0_INSTRUMENTS, validateMarketSnapshot, tier0Coverage } from '../src/data/contracts/market-snapshot.js';
import { createHttpClient } from '../src/platform/http.js';
import { CLOSED_QUOTE_INTERVAL_MS, refreshIntervalMs } from '../src/app/refresh-session-policy.js';

const YAHOO_HOSTS = ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com'];
const DEFAULT_ORIGIN = 'https://ysnle.github.io';
const MAX_QUOTE_AGE_MS = 24 * 60 * 60 * 1000;
// Twelve of the sixteen Tier-0 instruments must answer this slot before a snapshot is published with the rest carried over.
// The observed failure is one symbol (one of 16 blocked every publish); four or more failing at once is the provider, and a
// snapshot that is mostly carried values would still advance attemptedAt, the loader's liveness signal.
export const FAST_QUOTE_FRESH_FLOOR = 12;
const SCHEDULE_INTERVAL_MS = 5 * 60 * 1000;
const HEARTBEAT_WRITE_INTERVAL_MS = 15 * 60 * 1000;
const KV_TTL_SECONDS = 7 * 24 * 60 * 60;
const HEARTBEAT_WRITE_POLICY = 'revision-change-or-15m-liveness';
const KV_FREE_TIER_DAILY_LIMIT = 1000;
const KV_WARNING_DAILY_TARGET = 500;
const SCHEDULED_RUNS_PER_DAY = Math.ceil(24 * 60 * 60 * 1000 / SCHEDULE_INTERVAL_MS);
const HEARTBEAT_LIVENESS_WRITES_PER_DAY = Math.ceil(24 * 60 * 60 * 1000 / HEARTBEAT_WRITE_INTERVAL_MS);
const DISPATCH_RECEIPTS_PER_DAY = 48 + 6; // P1595: one receipt per half-hour fallback slot, plus the six daily screener slots (v60.14: two backups, four retries).
// The per-workflow credential key is written only when a workflow's HTTP class or the token expiry changes, so a healthy day
// writes it zero times. Its worst case is one write per invocation that dispatches anything: minutes :05 :20 :25 :35 :45 :50.
const DISPATCH_AUTH_TRANSITIONS_PER_DAY_WORST_CASE = 6 * 24;
export const DISPATCH_AUTH_KV_KEY = 'scheduler:dispatch:auth';

export const FAST_PLANE_WRITE_POLICY = Object.freeze({
  schedule: '*/5 * * * *',
  scheduleIntervalMs: SCHEDULE_INTERVAL_MS,
  heartbeatIntervalMs: HEARTBEAT_WRITE_INTERVAL_MS,
  kvFreeTierDailyLimit: KV_FREE_TIER_DAILY_LIMIT,
  warningDailyTarget: KV_WARNING_DAILY_TARGET,
  dispatchReceiptsPerDay: DISPATCH_RECEIPTS_PER_DAY,
  closedPublishIntervalMs: CLOSED_QUOTE_INTERVAL_MS,
  // Normal upper bound (a day with a session open throughout): every run changes the current snapshot and the
  // heartbeat is written only at its 15-minute liveness interval.
  maxSuccessfulKvWritesPerDay: SCHEDULED_RUNS_PER_DAY + HEARTBEAT_LIVENESS_WRITES_PER_DAY + DISPATCH_RECEIPTS_PER_DAY,
  // Worst case: every run changes the snapshot and also flips heartbeat
  // status, so both keys are written on every 5-minute invocation.
  maxSuccessfulKvWritesPerDayWorstCase: SCHEDULED_RUNS_PER_DAY * 2 + DISPATCH_RECEIPTS_PER_DAY + DISPATCH_AUTH_TRANSITIONS_PER_DAY_WORST_CASE
});

// P1377: GitHub's own schedule ran refresh-data every 4-6 h instead of every 30 min (best-effort
// cron), so one failing producer cycle left data stale for half a day. This worker's reliable
// 5-minute cron dispatches the workflow at :20 and :50. Without GITHUB_DISPATCH_TOKEN (a
// fine-grained PAT with Actions: read/write on this repository only) it does nothing.
// Longer than the longest job limit of the dispatched workflows (45 minutes) with room for a slow runner pickup.
export const ACTIVE_RUN_MAX_MS = 120 * 60000;
export const REFRESH_DISPATCH_POLICY = Object.freeze({ workflow: 'refresh-data.yml', ref: 'main', slotMinutes: [20, 50], trigger: 'scheduler' });
// The screener workflow's GitHub crons (00:53/06:53/12:53/18:53Z, plus 21:53Z after the US close) are best-effort too,
// so the same 5-minute cron backs up the two that follow a close (06:53Z after KR, 21:53Z after US) 32 minutes later
// (07:25Z, 22:25Z): it dispatches only when no run is active and none succeeded in the last 150 minutes, so an on-time
// cron run is not repeated. Its receipt lives under its own KV key so the two dispatchers never dedupe each other.
export const SCREENER_DISPATCH_POLICY = Object.freeze({ workflow: 'refresh-screener.yml', ref: 'main', slotTimesUtc: Object.freeze(['07:25', '08:25', '09:25', '22:25', '23:25', '00:25']), kvKey: 'scheduler:dispatch:screener', recentSuccessMs: 150 * 60000 });
// v60.14: a refused screener run (the validator fails closed) had no retry until the next cron, 6 h later; two gaps of 22-23 h
// followed (11/10, 11/11). The two slots after each backup dispatch again only when no run succeeded in the last 150 minutes,
// so a run that succeeded at the cron or the backup is never repeated.
// v60.14: data-watchdog.yml runs after deploys and on a GitHub cron that fired 26 of 168 slots, so it went quiet exactly when
// publishing stalled (two runs in the 14.7 h stall of 11/11-11/12). This cron dispatches it at :35 when none succeeded in
// the last 50 minutes; it keeps no KV receipt.
export const WATCHDOG_DISPATCH_POLICY = Object.freeze({ workflow: 'data-watchdog.yml', ref: 'main', slotMinutes: Object.freeze([35]), kvKey: null, recentSuccessMs: 50 * 60000 });
const WATCHDOG_DISPATCH = Object.freeze({
  workflow: WATCHDOG_DISPATCH_POLICY.workflow, ref: WATCHDOG_DISPATCH_POLICY.ref, kvKey: null, recentSuccessMs: WATCHDOG_DISPATCH_POLICY.recentSuccessMs,
  isSlot: at => WATCHDOG_DISPATCH_POLICY.slotMinutes.includes(at.getUTCMinutes()),
  // v60.19: trigger=scheduler names it as the designed scheduler in the run title, so the SLO counts it (an operator
  // dispatch keeps the default and stays excluded); data-watchdog.yml and event-briefs.yml declare the input.
  body: () => ({ ref: WATCHDOG_DISPATCH_POLICY.ref, inputs: { trigger: 'scheduler' } })
});
// v59.81 (hosting review 2026-11-08): event-briefs.yml's GitHub cron (:07/:27/:47) ran 28 of 504 slots in 7 days, so the
// same 5-minute cron dispatches it at :05/:25/:45 when no run is active and none succeeded in the last 15 minutes. It
// keeps no KV receipt (kvKey null): its three slots an hour would push the normal KV write bound past the 500 target.
export const EVENT_BRIEFS_DISPATCH_POLICY = Object.freeze({ workflow: 'event-briefs.yml', ref: 'main', slotMinutes: Object.freeze([5, 25, 45]), kvKey: null, recentSuccessMs: 15 * 60000 });
const EVENT_BRIEFS_DISPATCH = Object.freeze({
  workflow: EVENT_BRIEFS_DISPATCH_POLICY.workflow, ref: EVENT_BRIEFS_DISPATCH_POLICY.ref, kvKey: null, recentSuccessMs: EVENT_BRIEFS_DISPATCH_POLICY.recentSuccessMs, cronIsFallback: true,
  isSlot: at => EVENT_BRIEFS_DISPATCH_POLICY.slotMinutes.includes(at.getUTCMinutes()),
  body: () => ({ ref: EVENT_BRIEFS_DISPATCH_POLICY.ref, inputs: { trigger: 'scheduler' } })
});
// refresh-data's run also holds a converge job (up to 35 minutes) after the producing 'refresh' job; a run still converging
// is not a reason to skip the next slot (2026-12-10: the 09:50 run took 33m50s and no 10:20 run exists). The slot reads the
// newest active run's jobs and dispatches when its producer job has completed.
const REFRESH_DATA_DISPATCH = Object.freeze({
  workflow: REFRESH_DISPATCH_POLICY.workflow, ref: REFRESH_DISPATCH_POLICY.ref, kvKey: 'scheduler:dispatch', recentSuccessMs: 25 * 60000, cronIsFallback: true, producerJob: 'refresh',
  isSlot: at => REFRESH_DISPATCH_POLICY.slotMinutes.includes(at.getUTCMinutes()),
  body: () => ({ ref: REFRESH_DISPATCH_POLICY.ref, inputs: { trigger: REFRESH_DISPATCH_POLICY.trigger } })
});
const REFRESH_SCREENER_DISPATCH = Object.freeze({
  workflow: SCREENER_DISPATCH_POLICY.workflow, ref: SCREENER_DISPATCH_POLICY.ref, kvKey: SCREENER_DISPATCH_POLICY.kvKey, recentSuccessMs: SCREENER_DISPATCH_POLICY.recentSuccessMs,
  isSlot: at => SCREENER_DISPATCH_POLICY.slotTimesUtc.includes(at.toISOString().slice(11, 16)),
  body: () => ({ ref: SCREENER_DISPATCH_POLICY.ref, inputs: { trigger: 'scheduler' } })
});

export async function dispatchRefreshData(options = {}) {
  return dispatchWorkflow(REFRESH_DATA_DISPATCH, options);
}

export async function dispatchRefreshScreener(options = {}) {
  return dispatchWorkflow(REFRESH_SCREENER_DISPATCH, options);
}

export async function dispatchWatchdog(options = {}) {
  return dispatchWorkflow(WATCHDOG_DISPATCH, options);
}

export async function dispatchEventBriefs(options = {}) {
  return dispatchWorkflow(EVENT_BRIEFS_DISPATCH, options);
}

// The HTTP class of a GitHub API answer, the field the watchdog alerts on: a dead token (401) or a token that lost its
// Actions permission (403) cannot heal itself. A 403 from the rate limiter is not a permission verdict.
export function dispatchHttpClass(status, rateLimitRemaining = null) {
  if (status >= 200 && status < 300) return 'ok';
  if (status === 401) return 'unauthorized';
  if (status === 403 && String(rateLimitRemaining) !== '0') return 'forbidden';
  return 'other';
}

/** GitHub sends `github-authentication-token-expiration: 2027-01-09 00:00:00 UTC` on answers to an expiring token. */
export function parseGithubTokenExpiration(header) {
  const match = /^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}) (UTC|[+-]\d{4})$/.exec(String(header || '').trim());
  if (!match) return null;
  const zone = match[3] === 'UTC' ? 'Z' : `${match[3].slice(0, 3)}:${match[3].slice(3)}`;
  const ms = Date.parse(`${match[1]}T${match[2]}${zone}`);
  return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
}

async function dispatchWorkflow(policy, { env, scheduledTime = Date.now(), fetchImpl = fetch, timeoutMs = 8000 } = {}) {
  const at = new Date(scheduledTime);
  if (!Number.isFinite(at.getTime())) return { dispatched: false, reason: 'invalid-schedule-time' };
  if (!policy.isSlot(at)) return { dispatched: false, reason: 'not-a-dispatch-slot' };
  const observedAt = at.toISOString();
  // The last GitHub answer of this slot: its HTTP class and the token expiry header, which the shared http client does not return.
  const seen = { httpClass: null, tokenExpiresAt: null };
  const observingFetch = async (url, init) => {
    const response = await fetchImpl(url, init);
    const headers = response?.headers;
    seen.httpClass = dispatchHttpClass(Number(response?.status), headers?.get?.('x-ratelimit-remaining') ?? null);
    seen.tokenExpiresAt = parseGithubTokenExpiration(headers?.get?.('github-authentication-token-expiration')) || seen.tokenExpiresAt;
    return response;
  };
  let previous = null;
  const finish = async result => {
    const accepted = result.dispatched === true;
    // lastAcceptedAt carries forward from the previous receipt, so a run of skipped or refused slots shows how long the
    // workflow has gone without an accepted dispatch.
    const receipt = { schemaVersion: 'refresh-dispatch-receipt.v1', observedAt, ...result, workflow: policy.workflow,
      httpClass: result.status === 0 ? 'other' : seen.httpClass, lastAcceptedAt: accepted ? observedAt : previous?.lastAcceptedAt || null,
      tokenExpiresAt: seen.tokenExpiresAt || previous?.tokenExpiresAt || null, executionStatus: 'NOT_OBSERVED' };
    // P1595: the receipt contains no credentials/remote response text; 204 is acceptance, not execution.
    if (policy.kvKey) {
      try { await env?.AIO_QUOTES_KV?.put?.(policy.kvKey, JSON.stringify(receipt), { expirationTtl: KV_TTL_SECONDS }); }
      catch { receipt.receiptStored = false; }
    }
    console.info('[refresh-dispatch]', JSON.stringify(receipt));
    return receipt;
  };
  const token = env?.GITHUB_DISPATCH_TOKEN;
  if (!token) return finish({ dispatched: false, reason: 'token-not-configured' });
  const repo = env?.GITHUB_DISPATCH_REPO || 'ysnle/aio-screener';
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) return finish({ dispatched: false, reason: 'invalid-repository' });
  try {
    previous = policy.kvKey ? await env?.AIO_QUOTES_KV?.get?.(policy.kvKey, 'json') : null;
    if (previous?.observedAt === observedAt) return { ...previous, dispatched: false, previousAccepted: previous.dispatched, reason: 'duplicate-slot' };
    const client = createHttpClient({ fetchImpl: observingFetch, defaultTimeoutMs: timeoutMs });
    const base = `https://api.github.com/repos/${repo}/actions/workflows/${policy.workflow}`;
    const headers = { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'x-github-api-version': '2022-11-28', 'user-agent': 'aio-data-plane-scheduler', 'content-type': 'application/json' };
    // P1718: Workers throw TypeError on the "error" redirect mode (P1433), which left every slot at status 0 and dispatched nothing.
    // 'manual' returns any 3xx as a non-ok response, which the checks below already refuse.
    const recent = await client.requestJson(`${base}/runs?branch=main&per_page=20`, { headers, redirect: 'manual' });
    if (!recent.ok || !Array.isArray(recent.data?.workflow_runs)) return finish({ dispatched: false, reason: 'workflow-observation-failed', status: recent.status });
    const runs = recent.data.workflow_runs.filter(run => run.head_branch === policy.ref);
    // A run that has sat unfinished past any job's time limit is not running: on 2026-12-07 one dispatch stayed 'queued'
    // with no jobs (GitHub refused to cancel it) and every slot for 17 hours answered workflow-active. A run with no
    // readable start time still counts as active.
    const unfinished = runs.filter(run => ['queued', 'in_progress', 'waiting', 'requested', 'pending'].includes(run.status));
    const ageOf = run => at.getTime() - Date.parse(run.run_started_at || run.created_at || '');
    const active = unfinished.find(run => !(ageOf(run) > ACTIVE_RUN_MAX_MS));
    // Producer runs are serialised by their concurrency group, so when the newest active run's producer job has completed,
    // every older run's has too. Any doubt (jobs unreadable, producer job not listed yet) keeps the slot workflow-active.
    let converging = null;
    if (active && policy.producerJob) {
      const jobs = await client.requestJson(`https://api.github.com/repos/${repo}/actions/runs/${encodeURIComponent(active.id)}/jobs?filter=latest&per_page=30`, { headers, redirect: 'manual' });
      const producer = jobs.ok && Array.isArray(jobs.data?.jobs) ? jobs.data.jobs.find(job => job?.name === policy.producerJob) : null;
      if (producer?.status === 'completed') converging = active;
    }
    if (active && !converging) return finish({ dispatched: false, reason: 'workflow-active', runId: active.id });
    const abandoned = unfinished.find(run => ageOf(run) > ACTIVE_RUN_MAX_MS);
    // Where the GitHub cron is only this dispatcher's fallback (scripts/cron-fallback-guard.mjs), a cron run that stood down
    // still ends 'success' without producing anything, so it must not count as the recent success that skips this slot.
    // A fallback cron that did produce is ignored too; the cost is at most one extra cycle after a missed slot.
    // For those workflows a run counts as this slot's recent success only when it started inside the window: the previous
    // slot's run started a full slot spacing earlier, so it never suppresses the next slot however late it completed.
    // Other policies (the screener backup) measure from completion, so an on-time cron run that just finished still counts.
    const latest = policy.cronIsFallback ? runs.find(run => run.event !== 'schedule') : runs[0];
    const ageFrom = policy.cronIsFallback ? (latest?.run_started_at || latest?.created_at || latest?.updated_at) : latest?.updated_at;
    const runAge = at.getTime() - Date.parse(ageFrom || '');
    if (latest?.conclusion === 'success' && runAge >= 0 && runAge < policy.recentSuccessMs) {
      return finish({ dispatched: false, reason: 'recent-success', runId: latest.id });
    }
    const response = await client.requestJson(`${base}/dispatches`, {
      method: 'POST', headers, redirect: 'manual',
      body: JSON.stringify(policy.body())
    });
    return finish({ dispatched: response.status === 204, reason: response.status === 204 ? 'accepted' : 'dispatch-failed', status: response.status, ...(abandoned ? { abandonedRunId: abandoned.id } : {}), ...(converging ? { convergingRunId: converging.id } : {}) });
  } catch { return finish({ dispatched: false, reason: 'dispatch-error' }); }
}

// One KV key keeps each dispatched workflow's last HTTP class and the token expiry, for the two workflows without a receipt
// of their own (data-watchdog, event-briefs) as much as for the two with one. It is written only on a change (see
// DISPATCH_AUTH_TRANSITIONS_PER_DAY_WORST_CASE), after every dispatcher of the invocation has settled, so they never race.
export async function recordDispatchAuth(env, results, now = Date.now()) {
  const kv = env?.AIO_QUOTES_KV;
  if (!kv?.get || !kv?.put) return { written: false, reason: 'kv-unavailable' };
  const observed = (results || []).filter(result => result?.workflow && result.httpClass);
  if (!observed.length) return { written: false, reason: 'nothing-observed' };
  const previous = await kv.get(DISPATCH_AUTH_KV_KEY, 'json') || {};
  const at = new Date(now).toISOString();
  const workflows = { ...(previous.workflows || {}) };
  let changed = false;
  for (const result of observed) {
    if (workflows[result.workflow]?.httpClass === result.httpClass) continue;
    workflows[result.workflow] = { httpClass: result.httpClass, since: at, status: result.status ?? null };
    changed = true;
  }
  const tokenExpiresAt = observed.map(result => result.tokenExpiresAt).find(Boolean) || previous.tokenExpiresAt || null;
  if (tokenExpiresAt !== (previous.tokenExpiresAt || null)) changed = true;
  if (!changed) return { written: false, reason: 'unchanged' };
  await kv.put(DISPATCH_AUTH_KV_KEY, JSON.stringify({ schemaVersion: 'dispatch-auth.v1', updatedAt: at, tokenExpiresAt, workflows }), { expirationTtl: KV_TTL_SECONDS });
  return { written: true };
}

// The watchdog's verdict on the dispatcher (scripts/ci-external-pipeline-check.mjs), kept beside the receipt it reads.
// Two scheduled refresh cycles (2 x 30 min) plus one five-minute cron tick of slack: a single skipped slot (a producer
// still running) stays quiet, two in a row do not.
export const DISPATCH_ALERT_POLICY = Object.freeze({ maxMinutesWithoutAccepted: 2 * 30 + 5, tokenExpiryFailDays: 21 });
export function dispatchAlertVerdict(schedulerDispatch, nowMs = Date.now()) {
  const checks = [];
  const add = (id, ok, detail, severity = 'error') => checks.push({ id, ok: !!ok, detail, severity });
  // Without the dispatcher the refresh rides GitHub's best-effort schedule; a Worker older than P1578 reports nothing.
  add('fast-plane-refresh-dispatcher (P1578)', schedulerDispatch?.configured === true, `configured=${schedulerDispatch?.configured ?? 'unreported'} (set repository secret AIO_REFRESH_DISPATCH_TOKEN)`, 'warning');
  if (schedulerDispatch?.configured !== true) return checks;
  const receipt = schedulerDispatch.lastObservation;
  const auth = schedulerDispatch.auth;
  // A Worker deployed before these fields existed reports none of them: named, not failed, until its next deploy.
  if (!receipt || !('httpClass' in receipt)) {
    add('fast-plane-dispatch-receipt-fields (v60.96)', false, 'the live Worker predates the dispatch receipt fields (httpClass, lastAcceptedAt, tokenExpiresAt)', 'warning');
    // Its receipt still carries the HTTP status of a refused call.
    const legacyClass = receipt ? dispatchHttpClass(Number(receipt.status)) : null;
    if (legacyClass === 'unauthorized' || legacyClass === 'forbidden') add('fast-plane-dispatch-token-accepted (v60.96)', false, `GitHub refused the dispatch token: refresh-data.yml=${legacyClass} at ${receipt.observedAt}; reissue AIO_REFRESH_DISPATCH_TOKEN and run Deploy fast data plane (OPERATOR-RUNBOOK 디스패치 토큰 갱신)`);
    return checks;
  }
  const classes = [
    ...[receipt, schedulerDispatch.screenerDispatch?.lastObservation].filter(row => row?.workflow && row.httpClass).map(row => [row.workflow, row.httpClass, row.observedAt]),
    ...Object.entries(auth?.workflows || {}).map(([workflow, row]) => [workflow, row?.httpClass, row?.since])
  ];
  // All four workflows share one token, so a refusal older than a later accepted answer is a token already replaced (the
  // screener receipt is rewritten only at its six daily slots).
  const latestOkMs = Math.max(-Infinity, ...classes.filter(([, httpClass]) => httpClass === 'ok').map(([, , at]) => Date.parse(at || '')).filter(Number.isFinite));
  const rejected = classes.filter(([, httpClass, at]) => (httpClass === 'unauthorized' || httpClass === 'forbidden') && !(Date.parse(at || '') < latestOkMs));
  add('fast-plane-dispatch-token-accepted (v60.96)', !rejected.length, rejected.length
    ? `GitHub refused the dispatch token: ${[...new Set(rejected.map(([workflow, httpClass, since]) => `${workflow}=${httpClass} since ${since || 'unknown'}`))].join(', ')}; reissue AIO_REFRESH_DISPATCH_TOKEN and run Deploy fast data plane (OPERATOR-RUNBOOK 디스패치 토큰 갱신)`
    : `${classes.length} dispatch answers accepted the token`);
  const acceptedMinutes = Math.round((nowMs - Date.parse(receipt.lastAcceptedAt || '')) / 60000);
  add('fast-plane-refresh-dispatch-accepted (v60.96)', Number.isFinite(acceptedMinutes) && acceptedMinutes <= DISPATCH_ALERT_POLICY.maxMinutesWithoutAccepted,
    `last accepted refresh-data dispatch ${Number.isFinite(acceptedMinutes) ? `${acceptedMinutes}m ago` : 'never recorded'} (limit ${DISPATCH_ALERT_POLICY.maxMinutesWithoutAccepted}m); last slot reason=${receipt.reason || 'unknown'} httpClass=${receipt.httpClass || 'none'}`);
  const expiresAt = receipt.tokenExpiresAt || auth?.tokenExpiresAt || null;
  const daysLeft = expiresAt ? Math.floor((Date.parse(expiresAt) - nowMs) / 86_400_000) : null;
  add('fast-plane-dispatch-token-expiry (v60.96)', daysLeft === null || daysLeft > DISPATCH_ALERT_POLICY.tokenExpiryFailDays,
    daysLeft === null ? 'GitHub reported no expiry for the dispatch token' : `the dispatch token expires ${expiresAt.slice(0, 10)} (${daysLeft} days; alert at ${DISPATCH_ALERT_POLICY.tokenExpiryFailDays}); reissue it per OPERATOR-RUNBOOK 디스패치 토큰 갱신`);
  return checks;
}

function origins(env) {
  return String(env?.ALLOWED_ORIGINS || DEFAULT_ORIGIN).split(',').map((value) => value.trim()).filter(Boolean);
}

function corsHeaders(request, env) {
  const requestOrigin = request.headers.get('origin') || '';
  const allowed = origins(env);
  return {
    'Access-Control-Allow-Origin': allowed.includes(requestOrigin) ? requestOrigin : allowed[0],
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS, POST',
    'Access-Control-Allow-Headers': 'Content-Type, X-AIO-Cron-Token',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin'
  };
}

function jsonResponse(payload, request, env, status = 200, extra = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': status === 200 ? 'public, max-age=30, stale-while-revalidate=120' : 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...corsHeaders(request, env),
      ...extra
    }
  });
}

function shaLike(value) {
  let hash = 2166136261;
  const input = JSON.stringify(value);
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

// One grading rule for a quote fetched now and for one carried over from the previous snapshot, so a carried quote is
// labelled by its own observedAt, never by the label it had when it was fresh.
function gradeQuote({ observedAt, session }, now) {
  const ageMs = observedAt ? Math.max(0, now - Date.parse(observedAt)) : Infinity;
  const quality = !observedAt ? 'UNAVAILABLE'
    : session === 'REGULAR' && ageMs <= 10 * 60 * 1000 ? 'CURRENT'
      : session === 'CLOSED' && ageMs <= MAX_QUOTE_AGE_MS ? 'CLOSED_CURRENT'
        : ageMs <= 2 * 60 * 60 * 1000 ? 'DELAYED' : 'STALE';
  return { quality, ageMs };
}

async function fetchYahooQuote(instrument, now, httpClient) {
  let lastError = 'provider_unavailable';
  for (const host of YAHOO_HOSTS) {
    try {
      const response = await httpClient.requestJson(`${host}/v8/finance/chart/${encodeURIComponent(instrument.instrumentId)}?interval=1d&range=5d`, {
        headers: { accept: 'application/json', 'user-agent': 'AIO-Screener-data-plane/1.0' }
      });
      if (!response.ok) throw new Error(response.error);
      const payload = response.data;
      const result = payload?.chart?.result?.[0];
      const meta = result?.meta;
      const value = Number(meta?.regularMarketPrice);
      if (!Number.isFinite(value) || value <= 0) throw new Error('quote_value_missing');
      const closes = (result?.indicators?.quote?.[0]?.close || []).filter((item) => Number.isFinite(item) && item > 0);
      const previousValue = closes.length >= 2 ? closes.at(-2) : Number(meta?.chartPreviousClose || meta?.previousClose);
      const observedAt = Number.isFinite(Number(meta?.regularMarketTime))
        ? new Date(Number(meta.regularMarketTime) * 1000).toISOString()
        : null;
      const fetchedAt = new Date(now).toISOString();
      const session = String(meta?.marketState || 'UNKNOWN').toUpperCase();
      const { quality, ageMs } = gradeQuote({ observedAt, session }, now);
      return {
        evidenceId: `${instrument.metricId}:${shaLike({ value, observedAt })}`,
        metricId: instrument.metricId,
        instrumentId: instrument.instrumentId,
        value,
        previousValue: Number.isFinite(previousValue) ? previousValue : null,
        changePct: Number.isFinite(previousValue) && previousValue > 0 ? ((value - previousValue) / previousValue) * 100 : null,
        unit: instrument.unit,
        // W03-C/P1183: worker quotes carry the registry identity tuple as-is.
        valueKind: instrument.valueKind,
        source: 'Yahoo chart',
        sourceKind: 'public-information-service',
        observedAt,
        fetchedAt,
        lastSuccessfulAt: observedAt || fetchedAt,
        session,
        quality,
        allowedUse: 'reference',
        delayedByMs: observedAt ? ageMs : null,
        venue: meta?.fullExchangeName || meta?.exchangeName || null
      };
    } catch (error) {
      lastError = error?.message || String(error);
    }
  }
  return { instrumentId: instrument.instrumentId, metricId: instrument.metricId, error: lastError };
}

async function readLatest(env) {
  return await env?.AIO_QUOTES_KV?.get?.('quotes:current', 'json') || null;
}

// Public /health and /quotes reads may come from the colo's KV read cache for up to 30 s (the minimum KV
// cacheTtl); the writer path above keeps uncached reads so revision comparisons never see a stale snapshot.
// A runtime that rejects the option falls back to the plain read rather than failing the route.
const PUBLIC_READ_CACHE_TTL_SECONDS = 30;
async function readPublicJson(env, key) {
  const kv = env?.AIO_QUOTES_KV;
  if (!kv?.get) return null;
  try { return await kv.get(key, { type: 'json', cacheTtl: PUBLIC_READ_CACHE_TTL_SECONDS }) || null; }
  catch (_) { return await kv.get(key, 'json') || null; }
}

async function readHeartbeat(env) {
  return await env?.AIO_QUOTES_KV?.get?.('quotes:heartbeat', 'json') || null;
}

async function writeHeartbeat(env, payload, { now = Date.now(), force = false } = {}) {
  if (!env?.AIO_QUOTES_KV?.put) return Object.freeze({ written: false, reason: 'kv-unavailable' });
  const previous = await readHeartbeat(env);
  const previousAt = Date.parse(previous?.writtenAt || previous?.publishedAt || previous?.attemptedAt || '');
  const statusChanged = previous?.status !== payload.status;
  const due = !Number.isFinite(previousAt) || now - previousAt >= HEARTBEAT_WRITE_INTERVAL_MS;
  if (!force && !statusChanged && !due) return Object.freeze({ written: false, reason: 'liveness-throttled', previousAt: Number.isFinite(previousAt) ? previousAt : null, writtenAt: previous?.writtenAt || null });
  const body = { ...payload, writtenAt: new Date(now).toISOString(), writePolicy: HEARTBEAT_WRITE_POLICY };
  await env.AIO_QUOTES_KV.put('quotes:heartbeat', JSON.stringify(body), { expirationTtl: KV_TTL_SECONDS });
  return Object.freeze({ written: true, reason: statusChanged ? 'status-changed' : force ? 'forced' : 'liveness-due', writtenAt: body.writtenAt });
}

export async function publishQuotes({ env, now = Date.now(), fetchImpl = globalThis.fetch, timeoutMs = 9000 } = {}) {
  const attemptedAt = new Date(now).toISOString();
  // P1518: the shared gateway bounds headers AND body, including transports that ignore abort.
  const httpClient = createHttpClient({ fetchImpl, defaultTimeoutMs: timeoutMs });
  const results = await Promise.all(TIER_0_INSTRUMENTS.map((instrument) => fetchYahooQuote(instrument, now, httpClient)));
  const fresh = results.filter((quote) => Number.isFinite(quote?.value) && quote.value > 0);
  // One instrument that fails this slot no longer blocks the other fifteen: it keeps its previous quote, regraded by its
  // own observedAt, and the snapshot names it. Below the floor the provider itself is failing and nothing is published.
  const failedIds = results.filter((quote) => quote?.error).map((quote) => quote.instrumentId);
  const previousSnapshot = failedIds.length && fresh.length >= FAST_QUOTE_FRESH_FLOOR ? await readLatest(env) : null;
  const carried = failedIds.map((instrumentId) => {
    const prior = (previousSnapshot?.quotes || []).find((quote) => quote?.instrumentId === instrumentId && Number.isFinite(quote.value) && quote.value > 0);
    if (!prior) return null;
    const { quality, ageMs } = gradeQuote(prior, now);
    return { ...prior, quality, delayedByMs: Number.isFinite(ageMs) ? ageMs : null };
  }).filter(Boolean);
  const quotes = fresh.concat(carried);
  const coverage = tier0Coverage(quotes);
  const complete = fresh.length >= FAST_QUOTE_FRESH_FLOOR && coverage.observed === coverage.required;
  // P1414: the revision covers every published value — a corrected previous close (and so the change)
  // or a session/quality transition is a new snapshot, not a no-op the KV write skips.
  const snapshotRevision = shaLike(quotes.map((quote) => [quote.instrumentId, quote.value, quote.observedAt, quote.previousValue, quote.session, quote.quality]));
  const snapshot = createMarketSnapshot({
    status: complete ? 'published' : 'failed',
    revision: `fast-quotes:${snapshotRevision}`,
    generatedAt: complete ? attemptedAt : null,
    attemptedAt,
    lastSuccessfulAt: complete ? attemptedAt : null,
    source: 'cloudflare-cron:yahoo-chart',
    coverage: { required: coverage.required, observed: coverage.observed, tier0Required: coverage.required, tier0Observed: coverage.observed },
    quality: { gate: complete ? 'QG-01_PASS' : 'QG-01_BLOCKED', scheduler: 'cloudflare-cron', cadence: FAST_PLANE_WRITE_POLICY.schedule, kvWritePolicy: 'current-on-revision-change; heartbeat-on-status-change-or-15m-liveness',
      freshObserved: fresh.length, freshFloor: FAST_QUOTE_FRESH_FLOOR, retainedInstruments: carried.map((quote) => quote.instrumentId) },
    errors: results.filter((quote) => quote.error).map((quote) => `${quote.instrumentId}:${quote.error}`),
    quotes
  });
  const validation = validateMarketSnapshot(snapshot);
  if (!complete || !validation.ok || !env?.AIO_QUOTES_KV?.put) {
    const retained = await readLatest(env);
    const failure = {
      schemaVersion: 'fast-quotes-heartbeat-v1',
      checkedAt: attemptedAt,
      status: !env?.AIO_QUOTES_KV?.put ? 'operator_required' : 'failed',
      coverage,
      errors: validation.errors.concat(snapshot.errors),
      retainedRevision: retained?.revision || null
    };
    const heartbeatWrite = await writeHeartbeat(env, failure, { now });
    return Object.freeze({ ok: false, published: false, snapshot, heartbeat: failure, heartbeatWritten: heartbeatWrite.written, heartbeatWrittenAt: heartbeatWrite.writtenAt || null, heartbeatWriteReason: heartbeatWrite.reason });
  }

  const retained = previousSnapshot || await readLatest(env);
  const snapshotChanged = retained?.revision !== snapshot.revision;
  if (snapshotChanged) await env.AIO_QUOTES_KV.put('quotes:current', JSON.stringify(snapshot), { expirationTtl: KV_TTL_SECONDS });
  const heartbeat = {
    schemaVersion: 'fast-quotes-heartbeat-v1',
    checkedAt: attemptedAt,
    // publishedAt is deliberately tied to a changed current snapshot. A
    // throttled heartbeat is only a liveness check and must not masquerade as
    // a KV snapshot publication.
    publishedAt: snapshotChanged ? attemptedAt : retained?.generatedAt || retained?.publishedAt || null,
    status: 'published',
    coverage,
    revision: snapshot.revision,
    freshObserved: fresh.length,
    retainedInstruments: carried.map((quote) => quote.instrumentId),
    snapshotWritten: snapshotChanged,
    consecutiveMisses: 0
  };
  const heartbeatWrite = await writeHeartbeat(env, heartbeat, { now });
  return Object.freeze({ ok: true, published: true, snapshot, heartbeat, snapshotWritten: snapshotChanged, heartbeatWritten: heartbeatWrite.written, heartbeatWrittenAt: heartbeatWrite.writtenAt || null, heartbeatWriteReason: heartbeatWrite.reason });
}

// v60.46: quote publication follows the same market clock as the browser's quote polling (src/app/refresh-session-policy.js):
// every 5-minute slot while a US session (04:00-20:00 ET; the futures, FX and VIX in the set trade pre/post) or a KRX
// session is open, otherwise one slot per 30 minutes for BTC/ETH, the set's 24/7 rows (the other rows come back unchanged,
// so the revision no-op skips their KV write). /quotes keeps serving the last snapshot, each quote with its own observedAt.
// The workflow dispatches in scheduled() keep every 5-minute slot.
export function quotePublishDue(scheduledTime) {
  const at = Number(scheduledTime);
  if (!Number.isFinite(at)) return true;
  return at % refreshIntervalMs('quotes', SCHEDULE_INTERVAL_MS, at) < SCHEDULE_INTERVAL_MS;
}

// Fixed-length digest comparison (same style as the proxy Worker's token checks): timing does not depend on
// where the supplied cron token first differs.
async function constantTimeSecretEquals(expected, supplied) {
  if (typeof expected !== 'string' || !expected || typeof supplied !== 'string' || !supplied) return false;
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return false;
  const encoder = new TextEncoder();
  const [left, right] = (await Promise.all([subtle.digest('SHA-256', encoder.encode(expected)), subtle.digest('SHA-256', encoder.encode(supplied))])).map(digest => new Uint8Array(digest));
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) difference |= left[index] ^ right[index];
  return difference === 0;
}

// /health reads five KV keys; KV reads and requests are account-wide on the free plan, so a client polling it in a loop
// could spend the reads /quotes and the cron need. Each isolate reuses one read set for 15 s (the KV colo cache adds up
// to 30 s more), keyed by the KV binding so a different namespace never sees another's state.
export const HEALTH_CACHE_TTL_MS = 15_000;
const healthCache = new WeakMap();
async function readHealthState(env, now = Date.now()) {
  const kv = env?.AIO_QUOTES_KV;
  const cached = kv && typeof kv === 'object' ? healthCache.get(kv) : null;
  if (cached && now - cached.at < HEALTH_CACHE_TTL_MS) return cached.state;
  const [heartbeat, current, receipt, screenerReceipt, auth] = await Promise.all(['quotes:heartbeat', 'quotes:current', 'scheduler:dispatch', SCREENER_DISPATCH_POLICY.kvKey, DISPATCH_AUTH_KV_KEY].map((key) => readPublicJson(env, key)));
  const state = { heartbeat, current, receipt, screenerReceipt, auth };
  if (kv && typeof kv === 'object') healthCache.set(kv, { at: now, state });
  return state;
}

// RATE_LIMIT_DATA_PLANE (worker/wrangler.example.toml) bounds each client address; a runtime without the binding
// (local fixtures, a Worker deployed before the binding) serves unlimited, as before.
async function rateLimited(request, env) {
  const limiter = env?.RATE_LIMIT_DATA_PLANE;
  if (typeof limiter?.limit !== 'function') return false;
  try { return (await limiter.limit({ key: request.headers.get('cf-connecting-ip') || 'unknown' }))?.success === false; }
  catch (_) { return false; }
}

export default {
  async fetch(request, env) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    const url = new URL(request.url);
    if (await rateLimited(request, env)) return jsonResponse({ ok: false, error: 'rate_limited' }, request, env, 429, { 'Retry-After': '60' });
    // The write route keeps its own POST + cron-token gate and is dispatched first.
    if (url.pathname === '/admin/run' && request.method === 'POST') {
      const supplied = request.headers.get('X-AIO-Cron-Token') || '';
      if (!env?.AIO_CRON_SECRET || !await constantTimeSecretEquals(env.AIO_CRON_SECRET, supplied)) return jsonResponse({ ok: false, error: 'unauthorized' }, request, env, 401);
      const result = await publishQuotes({ env });
      return jsonResponse(result, request, env, result.ok ? 200 : 503);
    }
    // v56: the read routes below used to run for ANY method, so `POST /quotes` skipped the CDN
    // cache and performed a KV read on every request — an unauthenticated, unmetered read
    // amplifier against the namespace. Public quotes need no write verb.
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return jsonResponse({ ok: false, error: 'method_not_allowed' }, request, env, 405);
    }
    if (url.pathname === '/health') {
      const { heartbeat, current, receipt, screenerReceipt, auth } = await readHealthState(env);
      // P1578: report whether the refresh dispatcher can run (never the token itself), so the
      // watchdog can tell "GitHub schedule only" from a working 30-minute driver.
      // v57.61: the screener backup dispatcher writes its own receipt; report it beside the refresh one so a
      // stalled screener slot is visible from /health without reading KV. auth: each workflow's last HTTP class and the token expiry.
      const schedulerDispatch = { configured: !!env?.GITHUB_DISPATCH_TOKEN, workflow: REFRESH_DISPATCH_POLICY.workflow, slotMinutes: REFRESH_DISPATCH_POLICY.slotMinutes, lastObservation: receipt || null,
        screenerDispatch: { workflow: SCREENER_DISPATCH_POLICY.workflow, slotTimesUtc: SCREENER_DISPATCH_POLICY.slotTimesUtc, lastObservation: screenerReceipt || null },
        auth: auth || null };
      return jsonResponse({ ok: !!current, heartbeat, revision: current?.revision || null, sourceSha: env?.AIO_SOURCE_SHA || null, coverage: current?.coverage || null, schedulerDispatch }, request, env, current ? 200 : 503);
    }
    if (url.pathname === '/quotes') {
      const current = await readPublicJson(env, 'quotes:current');
      if (!current) return jsonResponse({ ok: false, error: 'quotes_unavailable', status: 'UNAVAILABLE' }, request, env, 503);
      return jsonResponse(current, request, env, 200, { ETag: `"${current.revision}"` });
    }
    return jsonResponse({ ok: false, error: 'not_found' }, request, env, 404);
  },

  async scheduled(controller, env, ctx) {
    if (quotePublishDue(controller?.scheduledTime ?? Date.now())) ctx.waitUntil(publishQuotes({ env }));
    // External subrequests per invocation (free plan: 50): Yahoo 16 instruments x at most 2 hosts = 32, plus per dispatcher in
    // its slot one runs listing and one POST, plus one jobs read for refresh-data when a run is active. Busiest minute :25
    // (event-briefs 2 + screener 2) = 36; :20/:50 (refresh-data 3) = 35, was 34 before the jobs read.
    const settle = (pending) => pending.catch(() => ({ dispatched: false, reason: 'dispatch-error' }));
    const dispatches = [
      settle(dispatchRefreshData({ env, scheduledTime: controller?.scheduledTime ?? Date.now() })),
      settle(dispatchRefreshScreener({ env, scheduledTime: controller?.scheduledTime ?? Date.now() })),
      settle(dispatchEventBriefs({ env, scheduledTime: controller?.scheduledTime ?? Date.now() })),
      settle(dispatchWatchdog({ env, scheduledTime: controller?.scheduledTime ?? Date.now() }))
    ];
    ctx.waitUntil(Promise.all(dispatches).then((results) => recordDispatchAuth(env, results)).catch(() => ({ written: false, reason: 'record-error' })));
  }
};
