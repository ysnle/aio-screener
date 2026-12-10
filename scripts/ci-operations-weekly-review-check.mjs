// Weekly operator review — token expiry, repository size and AI month status, offline.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { collectWeeklyReview, WEEKLY_REVIEW_MARKER } from './build-operations-weekly-review.mjs';
import { evaluateWeeklyReview, parseGithubTokenExpiration, renderWeeklyReviewMarkdown } from './lib/operations-weekly-review.mjs';

const NOW = '2026-11-02T10:00:00.000Z';
const status = (review, id) => review.findings.find((finding) => finding.id === id).status;

assert.equal(parseGithubTokenExpiration('2026-11-20 00:00:00 UTC'), '2026-11-20T00:00:00.000Z', 'v58.84 GitHub UTC expiry header');
assert.equal(parseGithubTokenExpiration('2026-11-20 09:00:00 +0900'), '2026-11-20T00:00:00.000Z', 'v58.84 GitHub offset expiry header');
assert.equal(parseGithubTokenExpiration('next tuesday'), null, 'v58.84 unparseable expiry header');

{
  const review = evaluateWeeklyReview({
    now: NOW,
    githubDispatchToken: { configured: true, valid: true, expiresAt: '2026-11-20T00:00:00.000Z' },
    cloudflareToken: { configured: true, valid: true, expiresAt: null },
    repoSizeKb: 742_000,
    aiUsage: { configured: true, monthlyReservedMicroUsd: 17_000_000, monthlyBudgetMicroUsd: 20_000_000 }
  });
  assert.equal(status(review, 'github-dispatch-token'), 'WARN', 'v58.84 expiry within 30 days warns');
  assert.equal(status(review, 'cloudflare-token'), 'CLEAR', 'v58.84 a token without expiry is clear');
  assert.equal(status(review, 'repo-size'), 'CLEAR', 'v58.84 725 MB is under the 900 MB warning');
  assert.equal(status(review, 'ai-monthly-budget'), 'WARN', 'v58.84 85% of the month warns');
  const overTarget = evaluateWeeklyReview({ now: NOW, aiUsage: { configured: true, monthlyReservedMicroUsd: 23_000_000, monthlyBudgetMicroUsd: 20_000_000 } });
  const overFinding = overTarget.findings.find(finding => finding.id === 'ai-monthly-budget');
  assert.ok(overFinding.status === 'WARN' && /목표 예산을 넘었습니다/.test(overFinding.note) && /계속 동작/.test(overFinding.note) && !/\d+%/.test(overFinding.note), 'v59.27 a month past its $20 target warns that AI keeps answering, without the amount');
  assert.ok(/선불 잔액/.test(overFinding.note) && /선불 잔액/.test(review.findings.find(finding => finding.id === 'ai-monthly-budget').note), 'v60.19 the 80% and over-target notes tell the operator to check the provider prepaid balance (11/10 credit_balance_exhausted)');
  assert.equal(review.needsAction, true, 'v58.84 a warning needs action');
  const body = renderWeeklyReviewMarkdown(review, WEEKLY_REVIEW_MARKER);
  assert.ok(body.startsWith(WEEKLY_REVIEW_MARKER), 'v58.84 the issue body carries the marker');
  assert.ok(!/17[,.]?000|\$1[0-9]|micro/i.test(body), 'v58.84 R658: the public issue never carries the AI amount');
}

{
  const review = evaluateWeeklyReview({
    now: NOW,
    githubDispatchToken: { configured: true, valid: false, httpStatus: 401 },
    cloudflareToken: { configured: true, valid: true, expiresAt: '2026-10-30T00:00:00Z' },
    repoSizeKb: 2_200_000,
    aiUsage: { configured: false }
  });
  assert.equal(status(review, 'github-dispatch-token'), 'ALERT', 'v58.84 a rejected token alerts');
  assert.equal(status(review, 'cloudflare-token'), 'ALERT', 'v58.84 a past expiry alerts');
  assert.equal(status(review, 'repo-size'), 'ALERT', 'v58.84 over 2 GB alerts');
  assert.equal(status(review, 'ai-monthly-budget'), 'NOT_CONFIGURED', 'v58.84 no operator token is not configured');
}

{
  const review = evaluateWeeklyReview({ now: NOW, githubDispatchToken: { configured: false }, cloudflareToken: { configured: false }, repoSizeKb: null, aiUsage: { configured: false } });
  assert.equal(review.needsAction, false, 'v58.84 missing evidence never opens an action issue on its own');
  assert.equal(status(review, 'repo-size'), 'UNKNOWN', 'v58.84 unreadable size is unknown');
}

{
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url: String(url), auth: init.headers.Authorization || init.headers['X-AIO-Operator-Token'] });
    if (String(url).includes('/user/tokens/verify')) return new Response(JSON.stringify({ success: false }), { status: 401 });
    if (String(url).includes('/accounts/acct/tokens/verify')) return Response.json({ success: true, result: { status: 'active', expires_on: '2027-06-01T00:00:00Z' } });
    if (String(url).includes('/_ops/ai-usage')) return Response.json({ monthlyReservedMicroUsd: 1_000_000, monthlyBudgetMicroUsd: 20_000_000 });
    const headers = init.headers.Authorization === 'Bearer pat' ? { 'github-authentication-token-expiration': '2027-03-01 00:00:00 UTC' } : {};
    return Response.json({ size: 742_000 }, { headers });
  };
  const review = await collectWeeklyReview({
    fetchImpl, now: NOW,
    env: { GITHUB_REPOSITORY: 'o/r', GITHUB_TOKEN: 'gh', AIO_REFRESH_DISPATCH_TOKEN: 'pat', CLOUDFLARE_API_TOKEN: 'cf', CLOUDFLARE_ACCOUNT_ID: 'acct', AIO_OPERATOR_TOKEN: 'op' }
  });
  assert.equal(status(review, 'github-dispatch-token'), 'CLEAR', 'v58.84 a far expiry is clear');
  assert.equal(status(review, 'cloudflare-token'), 'CLEAR', 'v58.84 an account-owned token verifies at the account path');
  assert.equal(status(review, 'ai-monthly-budget'), 'CLEAR', 'v58.84 5% of the month is clear');
  assert.equal(review.needsAction, false, 'v58.84 a clear week needs nothing');
  for (const call of calls) {
    if (call.url.startsWith('https://api.cloudflare.com/')) assert.equal(call.auth, 'Bearer cf', 'v58.84 the Cloudflare token goes only to Cloudflare');
    if (call.url.includes('/_ops/ai-usage')) assert.equal(call.auth, 'op', 'v58.84 the operator token goes only to the Worker');
  }
}

{
  // With no AIO_OPERATOR_TOKEN the review reads the month with the automation token, sent only to the Worker.
  const seen = [];
  const fetchImpl = async (url, init) => {
    seen.push({ url: String(url), headers: init.headers });
    if (String(url).includes('/_ops/ai-usage')) return Response.json({ monthlyReservedMicroUsd: 1_000_000, monthlyBudgetMicroUsd: 20_000_000 });
    return Response.json({ size: 742_000 });
  };
  const review = await collectWeeklyReview({ fetchImpl, now: NOW, env: { GITHUB_REPOSITORY: 'o/r', GITHUB_TOKEN: 'gh', AIO_AUTOMATION_TOKEN: 'auto' } });
  assert.equal(status(review, 'ai-monthly-budget'), 'CLEAR', 'v59.27 the automation token reads the month when no operator token exists');
  const usageCall = seen.find(call => call.url.includes('/_ops/ai-usage'));
  assert.ok(usageCall?.headers['X-AIO-Automation-Token'] === 'auto' && !usageCall.headers['X-AIO-Operator-Token'], 'v59.27 the automation fallback uses its own header');
  assert.ok(seen.filter(call => !call.url.includes('/_ops/ai-usage')).every(call => !Object.values(call.headers || {}).includes('auto')), 'v59.27 the automation token goes only to the Worker');
}

{
  // v60.96: one section that throws (a collector bug, an unexpected body) must not take the review or its issue down.
  const fetchImpl = async (url) => {
    if (String(url).includes('/_ops/ai-usage')) return Response.json({ monthlyReservedMicroUsd: 1_000_000, monthlyBudgetMicroUsd: 20_000_000 });
    if (String(url).includes('api.cloudflare.com')) throw new TypeError('fixture collector bug');
    return { ok: true, status: 200, headers: { get: () => { throw new Error('fixture header bug'); } }, json: async () => ({ size: 742_000 }) };
  };
  let review = null;
  try {
    review = await collectWeeklyReview({ fetchImpl, now: NOW, env: { GITHUB_REPOSITORY: 'o/r', GITHUB_TOKEN: 'gh', AIO_REFRESH_DISPATCH_TOKEN: 'pat', CLOUDFLARE_API_TOKEN: 'cf', AIO_OPERATOR_TOKEN: 'op' } });
  } catch (error) { assert.fail(`v60.96 a throwing section must not abort the review: ${error.message}`); }
  assert.equal(status(review, 'github-dispatch-token'), 'ALERT', 'v60.96 a dispatch-token section that throws is an ALERT');
  assert.equal(status(review, 'repo-size'), 'CLEAR', 'v60.96 the other sections still report');
  assert.equal(status(review, 'ai-monthly-budget'), 'CLEAR', 'v60.96 the AI section still reports');
  assert.equal(review.needsAction, true, 'v60.96 a failed section opens the issue');
  const thrown = evaluateWeeklyReview({ now: NOW, repoSizeKb: { collectorFailed: 'boom' } });
  assert.equal(status(thrown, 'repo-size'), 'ALERT', 'v60.96 a failed collector is an ALERT');
  const workflow = readFileSync(new URL('../.github/workflows/operations-weekly-review.yml', import.meta.url), 'utf8');
  const issueStep = workflow.slice(workflow.indexOf('- name: Open, update or close the review issue'));
  assert.ok(/continue-on-error: true/.test(workflow.slice(workflow.indexOf('- name: Build weekly review'), workflow.indexOf('- name: Open, update or close the review issue')))
    && /^\s+if: always\(\)/m.test(issueStep.split('\n').slice(0, 3).join('\n')) && /BUILD_OUTCOME/.test(issueStep) && /needs_action=true/.test(issueStep),
    'v60.96 the issue step runs after a failed build and reports the failure itself');
}

console.log('ci-operations-weekly-review-check: PASS');
