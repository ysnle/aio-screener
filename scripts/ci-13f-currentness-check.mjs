import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertNoPlaceholderSecUserAgents, parse13fAmendmentMetadata, recentOwnershipRows, recentSubmissionRows, select13fFilings } from './lib/sec-edgar.mjs';
import { is13FFilingSeason, slimDiscoveryManager } from './lib/13f-discovery.mjs';
import { failureMarker, inRetryBackoff, retryBackoffHours, persistentLaneFailure, laneAlertState, PERSISTENT_FAILURES } from './daily-lane-age.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const fail = (message) => { throw new Error(`[13f-currentness] ${message}`); };

for (const file of ['scripts/collect-13f-discovery.mjs', 'scripts/collect-13f-reference.mjs', 'scripts/collect-13f-history-index.mjs', 'scripts/collect-13f-history-rows.mjs', 'scripts/resolve-13f-prior-filings.mjs', 'index.html']) {
  assertNoPlaceholderSecUserAgents(read(file), file);
}

const fixture = {
  filings: { recent: {
    form: ['SC 13G/A', '13F-NT', '13F-HR/A', 'SC 13G', '13F-HR', '13F-HR'],
    accessionNumber: ['0000000001-26-000006', '0000000001-26-000004', '0000000001-26-000003', '0000000001-26-000005', '0000000001-26-000002', '0000000001-25-000001'],
    filingDate: ['2026-08-15', '2026-08-14', '2026-08-13', '2026-08-12', '2026-08-10', '2025-11-14'],
    reportDate: ['2026-08-15', '2026-06-30', '2026-06-30', '2026-08-12', '2026-06-30', '2025-09-30'],
    primaryDocument: ['ownership-a.xml', 'notice.xml', 'amendment.xml', 'ownership.xml', 'primary.xml', 'primary.xml']
  } }
};
if (recentSubmissionRows(fixture).length !== 4) fail('fixture form discovery failed');
const ownershipRows = recentOwnershipRows(fixture);
if (ownershipRows.length !== 2 || ownershipRows[0].form !== 'SC 13G/A') fail('Schedule 13D/G ownership-event discovery failed');
// Structured Schedules filed since 2024-12-18 carry the full 'SCHEDULE 13G' form name.
const structuredOwnership = recentOwnershipRows({ filings: { recent: { form: ['SCHEDULE 13G/A', 'SCHEDULE 13D', 'SC 13G'], accessionNumber: ['0000000002-26-000003', '0000000002-26-000002', '0000000002-24-000001'], filingDate: ['2026-10-20', '2026-09-30', '2024-12-10'] } } });
if (structuredOwnership.map((row) => row.form).join('|') !== 'SCHEDULE 13G/A|SCHEDULE 13D|SC 13G') fail('structured SCHEDULE 13D/G forms must be discovered');
// A lagging manager's newer-period 13F-NT does not take the holdings amendment's original out of its period group.
const lagging = select13fFilings({ filings: { recent: { form: ['13F-NT', '13F-HR/A', '13F-HR'], accessionNumber: ['0000000003-26-000003', '0000000003-26-000002', '0000000003-26-000001'], filingDate: ['2026-08-14', '2026-07-01', '2026-05-15'], reportDate: ['2026-06-30', '2026-03-31', '2026-03-31'] } } });
if (lagging.latestPeriodSubmissions.map((row) => row.form).join('|') !== '13F-HR/A|13F-HR') fail('latest holdings period group must be keyed on the holdings period, not a newer notice');
const selected = select13fFilings(fixture);
if (selected.latestSubmission.form !== '13F-NT') fail('latest notice must outrank same-period holdings by filed date');
if (selected.latestHoldings.form !== '13F-HR/A') fail('latest holdings amendment must be retained');
if (selected.priorHoldings.periodOfReport !== '2025-09-30') fail('prior holdings must use the adjacent older report period');
if (selected.latestPeriodSubmissions.length !== 3 || selected.priorPeriodSubmissions.length !== 1) fail('same-period original/amendment/notice groups are incomplete');
if (!is13FFilingSeason('2026-02-14') || is13FFilingSeason('2026-02-18') || !is13FFilingSeason('2026-11-14')) fail('45-day quarterly 13F filing window is inconsistent');
// A deadline on a weekend/holiday rolls to the next business day (SEC Rule 0-3): the Monday imports after a Saturday or
// Sunday deadline stay in season (2027-02-15 Presidents' Day rolls the Q4 deadline to 02-16; 05-15 and 08-14 are Saturdays).
for (const [day, inSeason] of [['2026-02-17', true], ['2027-02-15', true], ['2027-02-16', true], ['2027-02-17', false], ['2027-05-17', true], ['2027-05-18', false], ['2027-08-16', true], ['2027-08-17', false], ['2027-11-15', true], ['2027-11-16', false]]) {
  if (is13FFilingSeason(day) !== inSeason) fail(`13F season must run through the rolled business-day deadline: ${day} expected ${inSeason}`);
}

const restatementCover = '<table summary="Amendment Information"><tr><td class="FormText">Check here if Amendment</td><td class="CheckBox"><span class="FormData">X</span></td><td class="FormText">Amendment Number:</td><td>1</td></tr><tr><td>This Amendment</td><td class="CheckBox"><span>X</span></td><td class="FormText">is a restatement.</td></tr><tr><td></td><td class="CheckBox"></td><td class="FormText">adds new holdings entries.</td></tr></table>';
const newHoldingsCover = '<table summary="Amendment Information"><tr><td class="FormText">Check here if Amendment</td><td class="CheckBox"><span>X</span></td><td class="FormText">Amendment Number:</td><td>2</td></tr><tr><td>This Amendment</td><td class="CheckBox"></td><td class="FormText">is a restatement.</td></tr><tr><td></td><td class="CheckBox"><span class="FormData">X</span></td><td class="FormText">adds new holdings entries.</td></tr></table>';
const restatementMetadata = parse13fAmendmentMetadata(restatementCover);
const newHoldingsMetadata = parse13fAmendmentMetadata(newHoldingsCover);
if (!restatementMetadata.isAmendment || restatementMetadata.amendmentType !== 'RESTATEMENT' || restatementMetadata.amendmentNumber !== 1) fail(`HTML restatement cover parsing failed: ${JSON.stringify(restatementMetadata)}`);
if (!newHoldingsMetadata.isAmendment || newHoldingsMetadata.amendmentType !== 'NEW HOLDINGS' || newHoldingsMetadata.amendmentNumber !== 2) fail(`HTML new-holdings cover parsing failed: ${JSON.stringify(newHoldingsMetadata)}`);

const workflow = read('.github/workflows/refresh-data.yml');
if (!/collect-13f-discovery\.mjs/.test(workflow) || !/SEC_USER_AGENT/.test(workflow)) fail('scheduled workflow lacks SEC 13F/13D/G discovery and configured user agent');
const mastersWorkflowStep = workflow.match(/      - name: Refresh weekly SEC 13F and daily 13D-G discovery[\s\S]*?(?=\n      - name: )/)?.[0] || '';
const full13fChain = mastersWorkflowStep.match(/run_full_13f\(\)\s*\{([\s\S]*?)\n\s*\}/)?.[1] || '';
if ((workflow.match(/name: Refresh weekly SEC 13F and daily 13D-G discovery/g) || []).length !== 1
  || !/cron: '33 7 \* \* \*'/.test(workflow)
  || !/steps\.daily-lane\.outputs\.due == 'true'/.test(mastersWorkflowStep)
  || !/daily-lane-age\.mjs/.test(workflow)
  // The restored marker is also written and saved after a published daily poll
  || !/daily-lane-age\.mjs --write-marker/.test(workflow) || !/name: Save daily-lane poll marker[\s\S]*?actions\/cache\/save@[\s\S]*?path: \.cache\/daily-lane/.test(workflow)
  || !/MASTERS_MODE.*operator/.test(mastersWorkflowStep)
  || !/collect-13f-discovery\.mjs --ownership-only/.test(mastersWorkflowStep)
  || !/pending_13f_hr.*-gt 0/.test(mastersWorkflowStep)
  || !/in_filing_season.*true/.test(mastersWorkflowStep)
  || !/date -u \+%u/.test(mastersWorkflowStep)
  || !full13fChain.includes('collect-13f-discovery.mjs')
  || !full13fChain.includes('collect-13f-reference.mjs')
  || !full13fChain.includes('collect-13f-history-rows.mjs')
  || !full13fChain.includes('build-masters-runtime-artifacts.mjs')
  || !/else[\s\S]*run_full_13f/.test(mastersWorkflowStep)
  || !/steps\.masters\.outcome == 'success' \|\| steps\.masters\.outcome == 'skipped'/.test(workflow)) {
  fail('P1309/R654/QA-DATA-51 must keep daily ownership-only polling and run full 13F rows during filing-season Mondays, for unconnected HR/HR-A filings, or by explicit dispatch');
}
const mastersPage = read('src/ui/pages/masters.js') + read('src/ui/pages/masters-views.js'); // View builders split out of the page
// The 13D/G list keeps an as-of label ("… 확인 기준") in reader language instead of the artifact wording.
if (!mastersPage.includes('${ownershipAsOf} 확인 기준') || mastersPage.includes('SEC 온라인 현재성 발견')) {
  fail('P1309/R654/QA-DATA-51 must label last published SEC artifacts with an as-of date instead of claiming a fresh online poll');
}
const secClient = read('scripts/lib/sec-edgar.mjs');
if (!/requestQueue/.test(secClient)) fail('SEC client requests are not serialized under the fair-access rate limit');
const referenceCollector = read('scripts/collect-13f-reference.mjs');
if (!/ORIGINAL_PLUS_NEW_HOLDINGS/.test(referenceCollector) || !/LATEST_RESTATEMENT_ROWS/.test(referenceCollector) || !/STALE_LAST_KNOWN_GOOD/.test(referenceCollector)) fail('amendment semantics or last-known-good preservation is missing');
// ── P1449: history lane composes amendments with the same shared policy, and the composition
// policy itself is pinned (no silently published partial amendment quarters).
const historyRowsCollector = read('scripts/collect-13f-history-rows.mjs');
if (!/lib\/13f-compose\.mjs/.test(historyRowsCollector) || !/parse13fAmendmentMetadata/.test(historyRowsCollector) || !/REVIEW_REQUIRED/.test(historyRowsCollector)) fail('the 13F history lane must classify amendments and fail closed (REVIEW_REQUIRED) via the shared composition policy');
const composePolicy = await import('./lib/13f-compose.mjs');
{
  const bundle = (accession, form, rows, cover) => ({ filing: { accession, form, isAmendment: form.includes('/A') }, rows, cover });
  const originalRows = [{ cusip: '002064030', value: 100, shares: 10 }];
  const addRows = [{ cusip: '02665W108', value: 1106550356, shares: 388 }];
  const composed = composePolicy.composeAmendmentChain([
    bundle('acc-1', '13F-HR', originalRows, { tableEntryTotal: 1, tableValueTotal: 100 }),
    bundle('acc-2', '13F-HR/A', addRows, { tableEntryTotal: 1, tableValueTotal: 1106550356, amendmentType: 'NEW HOLDINGS' })
  ]);
  if (composed.rows.length !== 2 || composed.cover.tableValueTotal !== 1106550456 || composed.cover.tableEntryTotal !== 2) fail('13F composition policy must append NEW HOLDINGS rows and sum the covers');
  if (composed.rowProvenance[1].role !== 'NEW_HOLDINGS_ADD' || composed.rowProvenance[1].accession !== 'acc-2') fail('13F composition policy must tag each composed row with its filing role');
  const restated = composePolicy.composeAmendmentChain([
    bundle('acc-1', '13F-HR', originalRows, { tableEntryTotal: 1, tableValueTotal: 100 }),
    bundle('acc-2', '13F-HR/A', addRows, { tableEntryTotal: 1, tableValueTotal: 1106550356, amendmentType: 'NEW HOLDINGS' }),
    bundle('acc-3', '13F-HR/A', [{ cusip: '999999999', value: 5, shares: 5 }], { tableEntryTotal: 1, tableValueTotal: 5, amendmentType: 'RESTATEMENT' })
  ]);
  if (restated.rows.length !== 1 || restated.rowProvenance[0].role !== 'RESTATEMENT') fail('13F composition policy must replace entirely on a RESTATEMENT');
  let unclassifiedFailed = false;
  try {
    composePolicy.composeAmendmentChain([
      bundle('acc-1', '13F-HR', originalRows, { tableEntryTotal: 1, tableValueTotal: 100 }),
      bundle('acc-4', '13F-HR/A', [{ cusip: 'x', value: 1, shares: 1 }], { tableEntryTotal: 1 })
    ]);
  } catch { unclassifiedFailed = true; }
  if (!unclassifiedFailed) fail('13F composition policy must fail closed on an unclassified amendment');
}
const mastersGate = read('scripts/ci-masters-contract-check.mjs');
if (!/filing-discovery\.json/.test(mastersGate)) fail('masters gate does not consume filing discovery');
const tickerIndexBuilder = read('scripts/build-13f-reference-ticker-index.mjs');
if (!/build-13f-reference-ticker-index\.mjs/.test(workflow) || !/REFERENCE_ONLY_TICKER_LOOKUP/.test(tickerIndexBuilder) || !/Absence from this bounded index does not prove absence/.test(tickerIndexBuilder)) fail('reference-only 13F ticker lookup is not part of the refresh boundary');
// filing-discovery.json carries only accession references for the 13F blocks (filings.json
// holds the full blocks and URLs); 13D/G events are kept whole because the masters page reads them there.
const slimmed = slimDiscoveryManager({ managerId: 'm', status: 'DISCOVERED', latestSubmission: { accession: 'a', form: '13F-HR', periodOfReport: '2026-06-30', indexUrl: 'https://x' }, latestHoldings: { accession: 'a', form: '13F-HR', informationTableXml: 'https://x' }, priorHoldings: { accession: 'b' }, latestPeriodSubmissions: [{}], priorPeriodSubmissions: [{}], ownershipEvents: [{ accession: 'e', indexUrl: 'https://x' }] });
if (slimmed.latestSubmission.indexUrl || slimmed.latestHoldings.informationTableXml || slimmed.latestHoldings.accession !== 'a' || 'priorHoldings' in slimmed || 'latestPeriodSubmissions' in slimmed || 'priorPeriodSubmissions' in slimmed || slimmed.ownershipEvents[0].indexUrl !== 'https://x') fail('filing discovery must keep accession references and whole 13D/G events only');
if ((read('scripts/collect-13f-discovery.mjs').match(/writeAtomic\(discoveryPath, slimDiscoveryArtifact\(artifact\)/g) || []).length !== 2) fail('both discovery writers must slim the artifact');
// A failed lane backs off 1, 2, 4, max 8 h instead of re-running every 30-minute cycle.
const lastFailure = Date.parse('2026-10-26T10:00:00Z');
const marker3 = failureMarker(failureMarker(failureMarker({ polledAt: '2026-10-25T09:00:00Z' }, lastFailure), lastFailure), lastFailure);
if (marker3.failures !== 3 || marker3.polledAt !== '2026-10-25T09:00:00Z' || retryBackoffHours(3) !== 4 || retryBackoffHours(9) !== 8 || retryBackoffHours(0) !== 0
  || !inRetryBackoff({ marker: marker3, now: lastFailure + 3.9 * 3600000 }) || inRetryBackoff({ marker: marker3, now: lastFailure + 4 * 3600000 }) || inRetryBackoff({ marker: { polledAt: '2026-10-25T09:00:00Z' }, now: lastFailure })) fail('daily-lane failure backoff is wrong');
// A degradable lane that keeps failing must reach the operations alert (11/06-11/15 failed with warnings only).
// Exhaustive over 0..6 consecutive failures, plus the step that turns the count into a red run without continue-on-error.
for (let n = 0; n <= 6; n += 1) {
  let m = { polledAt: '2026-10-25T09:00:00Z' };
  for (let i = 0; i < n; i += 1) m = failureMarker(m, lastFailure);
  if (Boolean(persistentLaneFailure(m)) !== (n >= PERSISTENT_FAILURES)) fail(`v60.18 ${n} consecutive 13F lane failures ${n >= PERSISTENT_FAILURES ? 'do not raise' : 'raise'} the persistent-failure alert`);
}
if (persistentLaneFailure({ polledAt: '2026-11-15T00:00:00Z' })) fail('v60.18 a published poll does not clear the persistent 13F failure');
// Review v60.19 B1: the persistent failure is an alert signal (one open issue), not a red refresh run.
{
  const read = workflow.match(/- name: Read the 13F lane alert state\n([\s\S]*?)(?=\n\s*- name:|\n\S|\n {2}\w)/);
  const saveAt = workflow.indexOf('name: Save daily-lane poll marker');
  const job = workflow.split(/\n(?=  [a-z][\w-]*:\n)/).find((part) => part.startsWith('\n  daily-lane-alert:') || part.startsWith('  daily-lane-alert:')) || '';
  if (!read || !/daily-lane-age\.mjs --alert-state/.test(read[1]) || !/continue-on-error: true/.test(read[1]) || workflow.indexOf('name: Read the 13F lane alert state') < saveAt || /--raise-persistent/.test(workflow)
    || !/issues: write/.test(job) || !/continue-on-error: true/.test(job) || !/aio-daily-lane-failure/.test(job) || !/gh issue create/.test(job) || !/gh issue close/.test(job) || !/lane_alert == 'clear'/.test(job))
    fail('review v60.19 a persisting 13F lane failure keeps one issue open (daily-lane-alert job) and never ends the refresh run red');
  for (const [marker, state] of [[{ polledAt: '2026-10-25T09:00:00Z', failures: 3 }, 'open'], [{ polledAt: '2026-11-15T00:00:00Z' }, 'clear'], [{ failures: 2 }, 'unchanged'], [{}, 'unchanged']]) {
    if (laneAlertState(marker).state !== state) fail(`review v60.19 13F lane alert state for ${JSON.stringify(marker)} is ${laneAlertState(marker).state}, want ${state}`);
  }
}
if (!/daily-lane-age\.mjs --record-failure/.test(workflow) || !/age_hours" == "backoff"/.test(workflow) || !/steps\.daily-lane-failure-write\.outcome == 'success'/.test(workflow)) fail('refresh workflow does not back off a failed 13F lane');
console.log(JSON.stringify({ ok: true, fixture13FForms: 4, ownershipEvents: ownershipRows.length, notice: selected.latestSubmission.form, holdings: selected.latestHoldings.form, priorPeriod: selected.priorHoldings.periodOfReport }));
