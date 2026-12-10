// Executable /data-refresh closure: 22 durable snapshot categories plus the
// separately reported Korean dynamic pipeline checks. This is a freshness and
// lineage audit, not a claim that unavailable/licensed data exists.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { TIER_0_INSTRUMENTS } from '../src/data/contracts/market-snapshot.js';
import { readHistoryRows } from '../src/domain/market/indices/history-rows.js';
import { latestFedStatementRate } from './lib/official-calendars.mjs';
import { releaseAtMs } from '../src/domain/briefing/schedule.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const json = (file) => JSON.parse(read(file));
const MARKET_SNAPSHOT_MAX_AGE_DAYS = 0.5;
const MARKET_SNAPSHOT_MAX_AGE_MS = MARKET_SNAPSHOT_MAX_AGE_DAYS * 86400000;
const BOK_POLICY_MAX_AGE_DAYS = 60;
// A policy meeting passes before anyone can record its result (the value is a hand-kept official reference). The audit
// gates every 30-minute refresh, so an overdue meeting is a warning for this many days and blocks only after them; otherwise
// the whole pipeline would stop on the meeting day with nobody to update the value.
const BOK_MEETING_GRACE_DAYS = 14;
const DAY_MS = 86400000;
// A read of the official rate table confirms a meeting's decision only once the table had time to change after the
// 10:00 KST announcement (same day 18:00 KST).
const BOK_TABLE_SETTLE_MS = 8 * 3600000;

function assessPublishedSnapshot({ dataArtifact, snapshotArtifact, statusArtifact }) {
  const publishedAt = publishedSnapshotAt(snapshotArtifact);
  const publishedRevision = snapshotArtifact?.revision || statusArtifact?.lastKnownGoodRevision || null;
  const statusRevisionMatches = Boolean(
    publishedRevision
    && publishedAt
    && statusArtifact?.lastKnownGoodRevision === publishedRevision
    && Date.parse(statusArtifact?.lastSuccessfulAt || '') === Date.parse(publishedAt || '')
  );
  const statusIsSuccessful = statusArtifact?.schemaVersion === 'market-snapshot-status-v1'
    && statusArtifact?.attemptStatus === 'published'
    && (!Array.isArray(statusArtifact?.errors) || statusArtifact.errors.length === 0);
  const dataCycleIsPublished = dataArtifact?.meta?.cycleStatus === 'PUBLISHED'
    && dataArtifact?.meta?.marketSnapshotPublished === true
    && dataArtifact?.meta?.cycleComponents?.marketSnapshotPublished === true;
  const snapshotIsPublished = snapshotArtifact?.status === 'published'
    && (!Array.isArray(snapshotArtifact?.errors) || snapshotArtifact.errors.length === 0)
    && Number(snapshotArtifact?.coverage?.tier0Observed) === Number(snapshotArtifact?.coverage?.tier0Required);
  return {
    publishedAt,
    publishedRevision,
    attemptedRevision: dataArtifact?.meta?.marketSnapshotRevision || statusArtifact?.attemptedAt || null,
    attemptStatus: statusArtifact?.attemptStatus || 'unknown',
    currentCyclePublished: statusIsSuccessful && statusRevisionMatches && dataCycleIsPublished && snapshotIsPublished
  };
}

const TIER0_IDS = new Set(TIER_0_INSTRUMENTS.map((instrument) => instrument.instrumentId));
const SNAPSHOT_QUALITIES = new Set(['CURRENT', 'CLOSED_CURRENT', 'DELAYED', 'STALE', 'UNAVAILABLE', 'QUARANTINED']);
const SNAPSHOT_SESSIONS = new Set([
  'CURRENT_SESSION', 'DELAYED_IN_SESSION', 'MARKET_CLOSED', 'PREVIOUS_CLOSE_EXPECTED',
  'PREMARKET', 'AFTER_HOURS', 'STALE_UNEXPECTED', 'SOURCE_UNAVAILABLE'
]);
const MAX_DIAGNOSTIC_ERRORS = 128;
const MAX_BLOCKED_INSTRUMENTS = 16;

function boundedCount(value) {
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? Math.min(9999, Math.floor(number)) : null;
}

function normalizedIso(value) {
  const time = Date.parse(value || '');
  return Number.isFinite(time) ? new Date(time).toISOString() : null;
}

function boundedAgeHours(value, nowMs = Date.now()) {
  const observedMs = Date.parse(value || '');
  if (!Number.isFinite(observedMs)) return null;
  const hours = Math.round((nowMs - observedMs) / 360000) / 10;
  return Math.max(-9999, Math.min(9999, hours));
}

function classifySnapshotFreshness(value, nowMs = Date.now()) {
  const publishedMs = Date.parse(value || '');
  if (!Number.isFinite(publishedMs)) return 'MISSING';
  const ageMs = nowMs - publishedMs;
  if (ageMs < 0) return 'FUTURE';
  return ageMs <= MARKET_SNAPSHOT_MAX_AGE_MS ? 'CURRENT' : 'STALE';
}

function ageDaysAt(value, nowMs) {
  const observedMs = Date.parse(value || '');
  return Number.isFinite(observedMs) ? (nowMs - observedMs) / DAY_MS : null;
}

function statusForAt(observedAt, cadence, forced, maxAgeDays, nowMs) {
  const age = ageDaysAt(observedAt, nowMs);
  if (age == null) {
    if (forced && forced !== 'OK') return forced;
    return forced === 'OK' ? 'INVALID' : 'SKIPPED';
  }
  if (age < 0) return 'FUTURE';
  if (forced && forced !== 'OK') return forced;
  if (forced) return forced;
  const limit = Number.isFinite(maxAgeDays)
    ? maxAgeDays
    : cadence === 'daily' ? 2 : cadence === 'weekly' ? 8 : cadence === 'monthly' ? 35 : 120;
  return age <= limit ? 'OK' : age <= limit * 2 ? 'STALE' : 'CRITICAL';
}

function utcDateMs(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const ms = Date.parse(`${value}T00:00:00.000Z`);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === value ? ms : null;
}

// BOK confirmation (2026-12-10): the official rate table lists CHANGES only, so its latest change date says nothing
// about a later HOLD meeting. Confirmation is the latest decision meeting (from the official meeting schedule) whose
// result is on record: a read of the rate table made after that meeting confirms the rate for it, hold or change.
// The meeting dates are verified apart from the change table (AIO_MACRO_OFFICIAL_SCHEDULES['kr-bok'], bok.or.kr
// 통화정책방향 결정회의 일정, plus the artifact's verified next meeting).
function latestBokMeetingAt(meetings, atMs, settleMs = 0) {
  return [...new Set((Array.isArray(meetings) ? meetings : []).filter((date) => utcDateMs(date) != null))]
    .filter((date) => releaseAtMs('kr-bok', date) + settleMs <= atMs).sort().at(-1) || null;
}

function assessProducedBokEvidence(produced, meetings, { nowMs = Date.now() } = {}) {
  const reasons = [];
  const warnings = [];
  if (!(produced?.status === 'verified' && produced.sourceKind === 'official-primary'
    && /^https:\/\/www\.bok\.or\.kr\/portal\/singl\/baseRate\/list\.do\?/.test(produced.sourceUrl || '')
    && !!produced.verifiedQuote && typeof produced.value === 'number' && produced.value >= 0 && produced.value <= 10)) reasons.push('artifact-unverified');
  const effective = utcDateMs(produced?.effectiveDate) != null ? produced.effectiveDate : null;
  if (!effective) reasons.push('effective-date-missing');
  const readMs = Date.parse(produced?.verifiedAt || '');
  if (!Number.isFinite(readMs) || readMs > nowMs) reasons.push('verified-read-missing-or-future');
  else if ((nowMs - readMs) / DAY_MS > BOK_POLICY_MAX_AGE_DAYS) reasons.push('verified-read-stale');
  const schedule = [...(Array.isArray(meetings) ? meetings : []), produced?.nextMeetingStatus === 'verified' ? produced.nextMeeting : null];
  const confirmedMeeting = Number.isFinite(readMs) ? latestBokMeetingAt(schedule, readMs, BOK_TABLE_SETTLE_MS) : null;
  const confirmedThrough = [effective, confirmedMeeting].filter(Boolean).sort().at(-1) || null;
  const due = latestBokMeetingAt(schedule, nowMs);
  if (due && (!confirmedThrough || confirmedThrough < due)) {
    ((nowMs - releaseAtMs('kr-bok', due)) / DAY_MS <= BOK_MEETING_GRACE_DAYS ? warnings : reasons).push('latest-meeting-unconfirmed');
  }
  return { valid: reasons.length === 0, value: typeof produced?.value === 'number' ? produced.value : null, asOf: confirmedThrough, confirmedMeeting, due, reasons, warnings };
}

function assessBokPolicyEvidence(policy, calendar, { snapshotWired = false, nowMs = Date.now(), meetings = [] } = {}) {
  const reasons = [];
  const warnings = [];
  const asOfMs = utcDateMs(policy?.asOf);
  const nextMs = utcDateMs(policy?.next);
  const ageDays = asOfMs == null ? null : (nowMs - asOfMs) / DAY_MS;
  // asOf is the latest decision meeting the value is confirmed for; a meeting on the official schedule after it that
  // has already happened needs recording (warning within the grace window, blocking after it).
  const dueAfterAsOf = latestBokMeetingAt(meetings, nowMs);
  if (asOfMs != null && dueAfterAsOf && dueAfterAsOf > policy.asOf && dueAfterAsOf !== policy?.next) {
    if ((nowMs - releaseAtMs('kr-bok', dueAfterAsOf)) / DAY_MS > BOK_MEETING_GRACE_DAYS) reasons.push('next-meeting-passed-beyond-grace');
    else warnings.push('next-meeting-passed-update-needed');
  }
  if (!policy || typeof policy !== 'object') reasons.push('policy-missing');
  const rateQuarterUnits = Number(policy?.value) * 4;
  if (typeof policy?.value !== 'number' || !Number.isFinite(policy.value) || policy.value < 0 || policy.value > 10
    || Math.abs(rateQuarterUnits - Math.round(rateQuarterUnits)) > 1e-8) reasons.push('value-missing-or-invalid');
  if (!['인상', '인하', '동결'].includes(policy?.status)) reasons.push('decision-status-missing-or-invalid');
  if (policy?.source !== 'Bank of Korea' || policy?.sourceKind !== 'official-primary'
    || policy?.operationalUse !== 'reference-only'
    || policy?.sourceUrl !== 'https://www.bok.or.kr/portal/singl/baseRate/list.do?menuNo=200643') {
    reasons.push('official-source-contract-invalid');
  }
  if (asOfMs == null) reasons.push('as-of-missing-or-invalid');
  else if (ageDays < 0) reasons.push('as-of-future');
  else if (ageDays > BOK_POLICY_MAX_AGE_DAYS + (nextMs != null && nextMs <= nowMs && (nowMs - nextMs) / DAY_MS <= BOK_MEETING_GRACE_DAYS ? BOK_MEETING_GRACE_DAYS : 0)) reasons.push('as-of-stale');
  // next is null while BOK has not published the following meeting (일정 확인 필요); then the value is bounded by its age.
  if (policy?.next != null && (nextMs == null || nextMs <= asOfMs)) reasons.push('next-meeting-missing-or-invalid');
  else if (nextMs != null && nextMs <= nowMs) {
    if ((nowMs - nextMs) / DAY_MS > BOK_MEETING_GRACE_DAYS) reasons.push('next-meeting-passed-beyond-grace');
    else warnings.push('next-meeting-passed-update-needed');
  }
  if (!calendar || calendar.lastRelease !== policy?.asOf || (calendar.nextRelease ?? null) !== (policy?.next ?? null)
    || typeof calendar.sourceUrl !== 'string' || !/^https:\/\/www\.bok\.or\.kr\//.test(calendar.sourceUrl)) {
    reasons.push('calendar-mismatch-or-unofficial');
  }
  if (snapshotWired !== true) reasons.push('data-snapshot-reference-missing');
  return {
    valid: reasons.length === 0,
    asOf: asOfMs == null ? null : policy.asOf,
    value: typeof policy?.value === 'number' && Number.isFinite(policy.value) ? policy.value : null,
    ageDays,
    reasons,
    warnings
  };
}

function officialFedStatementDate(value) {
  const match = /^https:\/\/www\.federalreserve\.gov\/newsevents\/pressreleases\/monetary(\d{4})(\d{2})(\d{2})a\.htm$/.exec(value || '');
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
}

function officialFedCalendarSources(calendarFomc, calendarRate) {
  const canonicalUrl = 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm';
  return calendarFomc?.sourceUrl === canonicalUrl && calendarRate?.sourceUrl === canonicalUrl;
}

function policyRatesEligible(fomcRegistryAligned, bokPolicyEvidence) {
  return fomcRegistryAligned === true && bokPolicyEvidence?.valid === true;
}

function extractManualReference(coreRuntime) {
  const start = coreRuntime.indexOf('const AIO_MANUAL_REFERENCE = Object.freeze({');
  const end = coreRuntime.indexOf('\n});', start);
  if (start < 0 || end <= start) return null;
  const sandbox = { window: {} };
  try {
    runInNewContext(`${coreRuntime.slice(start, end + 4)}\nwindow.AIO_MANUAL_REFERENCE = AIO_MANUAL_REFERENCE;`, sandbox, { timeout: 1000 });
    return sandbox.window.AIO_MANUAL_REFERENCE || null;
  } catch (_) {
    return null;
  }
}

function hasBokSnapshotWiring(coreRuntime) {
  const start = coreRuntime.indexOf('const DATA_SNAPSHOT = {');
  const end = coreRuntime.indexOf('\n};', start);
  if (start < 0 || end <= start) return false;
  const block = coreRuntime.slice(start, end);
  const fieldTimes = block.match(/_fieldTs\s*:\s*\{([^}]*)\}/)?.[1] || '';
  return /\bbok_rate\s*:\s*AIO_MANUAL_REFERENCE\.bokPolicy\.asOf/.test(fieldTimes)
    && /\bbokRate\s*:\s*AIO_MANUAL_REFERENCE\.bokPolicy\.value/.test(block);
}

function shouldCaptureSnapshotDiagnostic({ marketFetchOutcome, attemptStatus, currentCyclePublished, snapshotFreshness }) {
  return marketFetchOutcome === 'failure'
    || attemptStatus !== 'published'
    || !currentCyclePublished
    || snapshotFreshness !== 'CURRENT';
}

function snapshotPromotionReady(snapshotAudit, nowMs = Date.now()) {
  return snapshotAudit?.currentCyclePublished === true
    && classifySnapshotFreshness(snapshotAudit.publishedAt, nowMs) === 'CURRENT';
}

function publishedSnapshotAt(snapshotArtifact) {
  // P1300/R649: status-side lastSuccessfulAt cannot substitute for the
  // published artifact's own generatedAt when deciding freshness/promotion.
  return snapshotArtifact?.generatedAt || null;
}

// `errors` is generated from provider-derived rows. Keep only registry symbols,
// internal quality/session enums, and bounded counts; never echo arbitrary text.
function summarizeSnapshotErrors(errors) {
  const source = Array.isArray(errors) ? errors : [];
  const blocked = new Map();
  const coverageFailures = [];
  let tier0QualityCount = 0;
  let tier0CoverageCount = 0;
  let unclassifiedCount = 0;
  let blockedInstrumentsTruncated = false;

  for (const error of source.slice(0, MAX_DIAGNOSTIC_ERRORS)) {
    if (typeof error !== 'string') {
      unclassifiedCount += 1;
      continue;
    }
    const qualityMatch = /^tier0_quality:([^:]{1,32}):([^:]{1,32}):([^:]{1,32})$/.exec(error);
    if (qualityMatch
      && TIER0_IDS.has(qualityMatch[1])
      && SNAPSHOT_QUALITIES.has(qualityMatch[2])
      && SNAPSHOT_SESSIONS.has(qualityMatch[3])) {
      tier0QualityCount += 1;
      const key = `${qualityMatch[1]}\u0000${qualityMatch[2]}\u0000${qualityMatch[3]}`;
      if (blocked.has(key)) {
        blocked.get(key).count += 1;
      } else if (blocked.size < MAX_BLOCKED_INSTRUMENTS) {
        blocked.set(key, { instrumentId: qualityMatch[1], quality: qualityMatch[2], session: qualityMatch[3], count: 1 });
      } else {
        blockedInstrumentsTruncated = true;
      }
      continue;
    }
    const coverageMatch = /^tier0_coverage:(\d{1,4})\/(\d{1,4})$/.exec(error);
    if (coverageMatch) {
      tier0CoverageCount += 1;
      if (coverageFailures.length < 4) {
        coverageFailures.push({ observed: boundedCount(coverageMatch[1]), required: boundedCount(coverageMatch[2]) });
      }
      continue;
    }
    unclassifiedCount += 1;
  }

  return {
    total: Math.min(source.length, 9999),
    totalCapped: source.length > 9999,
    tier0QualityCount,
    blockedInstruments: [...blocked.values()],
    blockedInstrumentsTruncated,
    tier0CoverageCount,
    coverageFailures,
    unclassifiedCount,
    truncated: source.length > MAX_DIAGNOSTIC_ERRORS
  };
}

function assertSnapshotDiagnosticRedaction() {
  const knownId = TIER_0_INSTRUMENTS[0]?.instrumentId;
  const secretMarker = 'DIAGNOSTIC-REDACTION-SENTINEL';
  const summary = summarizeSnapshotErrors([
    `tier0_quality:${knownId}:STALE:STALE_UNEXPECTED`,
    'tier0_coverage:0/16',
    `provider_failure:${secretMarker}:raw-provider-payload`,
    `tier0_quality:${knownId}:STALE:STALE_UNEXPECTED:${secretMarker}`
  ]);
  const serialized = JSON.stringify(summary);
  const oversized = summarizeSnapshotErrors(Array.from({ length: MAX_DIAGNOSTIC_ERRORS + 1 }, () =>
    `tier0_quality:${knownId}:STALE:STALE_UNEXPECTED`));
  const fixedNow = Date.parse('2026-09-27T00:00:00.000Z');
  const futureGeneratedAt = new Date(fixedNow + 1).toISOString();
  const recentGeneratedAt = new Date(fixedNow - 60 * 60 * 1000).toISOString();

  // P1289/R639 + P1290/R640: diagnostics stay redacted, and a stale LKG never passes promotion.
  if (!knownId
    || summary.total !== 4
    || summary.tier0QualityCount !== 1
    || summary.tier0CoverageCount !== 1
    || summary.unclassifiedCount !== 2
    || summary.blockedInstruments.length !== 1
    || summary.blockedInstruments[0]?.instrumentId !== knownId
    || summary.coverageFailures[0]?.observed !== 0
    || summary.coverageFailures[0]?.required !== 16
    || serialized.includes(secretMarker)
    || !oversized.truncated
    || oversized.blockedInstruments.length > MAX_BLOCKED_INSTRUMENTS
    || classifySnapshotFreshness('2026-09-26T11:59:59.999Z', fixedNow) !== 'STALE'
    || classifySnapshotFreshness('2026-09-26T12:00:00.000Z', fixedNow) !== 'CURRENT'
    || classifySnapshotFreshness('2026-09-27T00:00:00.001Z', fixedNow) !== 'FUTURE'
    || classifySnapshotFreshness(null, fixedNow) !== 'MISSING'
    || ageDaysAt(futureGeneratedAt, fixedNow) >= 0
    || statusForAt(futureGeneratedAt, 'daily', null, MARKET_SNAPSHOT_MAX_AGE_DAYS, fixedNow) !== 'FUTURE'
    || statusForAt(futureGeneratedAt, 'daily', 'OK', MARKET_SNAPSHOT_MAX_AGE_DAYS, fixedNow) !== 'FUTURE'
    || statusForAt(recentGeneratedAt, 'daily', null, MARKET_SNAPSHOT_MAX_AGE_DAYS, fixedNow) !== 'OK'
    || !snapshotPromotionReady({ currentCyclePublished: true, publishedAt: '2026-09-26T12:00:00.000Z' }, fixedNow)
    || snapshotPromotionReady({ currentCyclePublished: true, publishedAt: '2026-09-26T11:59:59.999Z' }, fixedNow)
    || snapshotPromotionReady({ currentCyclePublished: false, publishedAt: '2026-09-26T23:59:59.999Z' }, fixedNow)
    || boundedAgeHours('2000-01-01T00:00:00.000Z', fixedNow) !== 9999
    || boundedAgeHours('invalid', fixedNow) !== null
    || !shouldCaptureSnapshotDiagnostic({ marketFetchOutcome: 'success', attemptStatus: 'failed', currentCyclePublished: false, snapshotFreshness: 'CURRENT' })
    || !shouldCaptureSnapshotDiagnostic({ marketFetchOutcome: 'failure', attemptStatus: 'published', currentCyclePublished: true, snapshotFreshness: 'CURRENT' })
    || !shouldCaptureSnapshotDiagnostic({ marketFetchOutcome: 'success', attemptStatus: 'published', currentCyclePublished: true, snapshotFreshness: 'STALE' })
    || shouldCaptureSnapshotDiagnostic({ marketFetchOutcome: 'success', attemptStatus: 'published', currentCyclePublished: true, snapshotFreshness: 'CURRENT' })) {
    throw new Error('P1289/R639 snapshot diagnostics redaction/freshness contract failed');
  }
}

function assertPublishedSnapshotGeneratedAtRequired() {
  const recentGeneratedAt = '2026-09-26T23:00:00.000Z';
  const snapshotArtifact = {
    status: 'published',
    revision: 'fixture-revision',
    generatedAt: null,
    lastSuccessfulAt: recentGeneratedAt,
    coverage: { tier0Required: TIER0_IDS.size, tier0Observed: TIER0_IDS.size },
    errors: []
  };
  const audit = assessPublishedSnapshot({
    dataArtifact: { meta: {
      cycleStatus: 'PUBLISHED',
      marketSnapshotPublished: true,
      cycleComponents: { marketSnapshotPublished: true }
    } },
    snapshotArtifact,
    statusArtifact: {
      schemaVersion: 'market-snapshot-status-v1',
      attemptStatus: 'published',
      lastSuccessfulAt: recentGeneratedAt,
      lastKnownGoodRevision: 'fixture-revision',
      errors: []
    }
  });
  const fixedNow = Date.parse('2026-09-27T00:00:00.000Z');
  const freshness = classifySnapshotFreshness(publishedSnapshotAt(snapshotArtifact), fixedNow);
  if (audit.publishedAt !== null
    || audit.currentCyclePublished
    || snapshotPromotionReady(audit, fixedNow)
    || freshness !== 'MISSING'
    || !shouldCaptureSnapshotDiagnostic({
      marketFetchOutcome: 'success',
      attemptStatus: 'published',
      currentCyclePublished: audit.currentCyclePublished,
      snapshotFreshness: freshness
    })) {
    throw new Error('P1300/R649/QA-DATA-43 missing published generatedAt must block promotion and trigger diagnostics');
  }
}

function workflowStep(workflow, name) {
  const normalized = workflow.replace(/\r\n/g, '\n');
  const marker = `      - name: ${name}\n`;
  const start = normalized.indexOf(marker);
  if (start < 0 || normalized.indexOf(marker, start + marker.length) >= 0) return null;
  const end = normalized.indexOf('\n      - name:', start + marker.length);
  return normalized.slice(start, end < 0 ? undefined : end);
}

function assertSnapshotDiagnosticWorkflowContract(source = read('.github/workflows/refresh-data.yml')) {
  const workflow = source.replace(/\r\n/g, '\n');
  const capture = workflowStep(workflow, 'Capture redacted market snapshot diagnostics') || '';
  const upload = workflowStep(workflow, 'Upload failed market snapshot diagnostics') || '';
  const reconciliation = workflowStep(workflow, 'Validate evidence-derived 22-category reconciliation') || '';
  const promotion = workflowStep(workflow, 'Fail-closed promotion candidate gate before push') || '';
  const failures = [];
  const check = (ok, message) => { if (!ok) failures.push(message); };
  const fetchAt = workflow.indexOf('      - name: Fetch market data\n');
  const captureAt = workflow.indexOf('      - name: Capture redacted market snapshot diagnostics\n');
  const uploadAt = workflow.indexOf('      - name: Upload failed market snapshot diagnostics\n');

  // Keep the run-scoped diagnostic upload wired after fetch and fail closed.
  check(fetchAt >= 0 && fetchAt < captureAt && captureAt < uploadAt, 'capture/upload order after market fetch');
  check(/^\s+id:\s*snapshot-diagnostic\s*$/m.test(capture), 'capture step exposes the snapshot-diagnostic output id');
  check(/if:\s*\$\{\{\s*always\(\)\s*&&\s*!cancelled\(\)\s*\}\}/.test(capture), 'capture runs after failed fetch steps');
  check(/AIO_MARKET_FETCH_OUTCOME:\s*\$\{\{\s*steps\.fetch-market\.outcome\s*\}\}/.test(capture), 'capture records market fetch outcome');
  check(/run:\s*node scripts\/ci-data-refresh-audit\.mjs --write-snapshot-diagnostic "\$RUNNER_TEMP\/market-snapshot-diagnostic\.json"/.test(capture), 'capture writes the runner-temp diagnostic');
  check(/if:\s*\$\{\{\s*always\(\)\s*&&\s*!cancelled\(\)\s*&&\s*steps\.snapshot-diagnostic\.outputs\.capture\s*==\s*'true'\s*\}\}/.test(upload), 'upload runs only for a captured diagnostic');
  // The invariant is an immutable pin, not one specific SHA. Hard-coding the SHA here failed every
  // Dependabot github-actions bump PR (3 of 28 CI failures in the last 100 runs); the bump is reviewed on the PR.
  check(/uses:\s*actions\/upload-artifact@[0-9a-f]{40}(?:\s|$)/.test(upload), 'v57.54 artifact action is pinned to an immutable full commit SHA');
  check(/name:\s*market-snapshot-diagnostic-\$\{\{\s*github\.run_id\s*\}\}/.test(upload), 'artifact name is run scoped');
  check(/path:\s*\$\{\{\s*runner\.temp\s*\}\}\/market-snapshot-diagnostic\.json/.test(upload), 'upload path matches the captured file');
  check(/if-no-files-found:\s*error\b/.test(upload), 'missing diagnostic file fails the upload step');
  check(/retention-days:\s*7\b/.test(upload), 'diagnostic retention is limited to seven days');

  const auditAt = refreshAuditPosition(reconciliation);
  const recordAt = reconciliation.indexOf('node scripts/verify-refresh-candidate.mjs --record');
  check(auditAt >= 0 && recordAt > auditAt, 'full freshness audit remains before candidate recording');
  check(/node scripts\/verify-refresh-candidate\.mjs --expect "\$RUNNER_TEMP\/aio-refresh-data-candidate\.json"/.test(promotion), 'fail-closed promotion candidate check remains wired');

  if (failures.length) throw new Error(`P1289/R639/QA-DATA-32 diagnostic workflow contract failed: ${failures.join('; ')}`);
}

// The producer runs this audit either directly or as part of the CI data QA group (qa-runner --group data), whose
// manifest must then still list it.
function refreshAuditPosition(step) {
  const direct = step.indexOf('node scripts/ci-data-refresh-audit.mjs');
  if (direct >= 0) return direct;
  const groupAt = step.indexOf('node scripts/qa-runner.mjs --group data');
  if (groupAt < 0) return -1;
  const manifest = JSON.parse(read('architecture/qa-pipeline.json'));
  return (manifest?.groups?.data?.gates || []).some((gate) => gate.script === 'scripts/ci-data-refresh-audit.mjs') ? groupAt : -1;
}

function assertSnapshotDiagnosticWorkflowNegativeControl() {
  const workflow = read('.github/workflows/refresh-data.yml');
  const brokenWorkflow = workflow.replace(/retention-days:\s*7\b/, 'retention-days: 8');
  const captureIdLine = '      - name: Capture redacted market snapshot diagnostics\n        id: snapshot-diagnostic';
  const brokenCaptureId = workflow.replace(captureIdLine, captureIdLine.replace('id: snapshot-diagnostic', 'id: renamed-diagnostic'));
  const rejectedFor = (source, reason) => {
    try { assertSnapshotDiagnosticWorkflowContract(source); }
    catch (error) { return String(error.message).includes(reason); }
    return false;
  };
  if (!rejectedFor(brokenWorkflow, 'retention is limited to seven days')
    || !rejectedFor(brokenCaptureId, 'capture step exposes the snapshot-diagnostic output id')) {
    throw new Error('P1289/R639/QA-DATA-32 retention or diagnostic output-id negative control was accepted');
  }
}

function assertRefreshCandidateSelfTestWiring(source = read('.github/workflows/refresh-data.yml')) {
  const reconciliation = workflowStep(source, 'Validate evidence-derived 22-category reconciliation') || '';
  const selfTestAt = reconciliation.indexOf('node scripts/verify-refresh-candidate.mjs --self-test');
  const auditAt = refreshAuditPosition(reconciliation);
  // A valid >1 MiB staged/commit blob must be exercised on every data refresh.
  if (selfTestAt < 0 || auditAt < 0 || selfTestAt >= auditAt) {
    throw new Error('P1299/QA-DATA-42 candidate helper self-test must run before the refresh data audit');
  }
}

function assertRefreshCandidateSelfTestWiringNegativeControl() {
  const workflow = read('.github/workflows/refresh-data.yml');
  const brokenWorkflow = workflow.replace('node scripts/verify-refresh-candidate.mjs --self-test', 'node scripts/verify-refresh-candidate.mjs --help');
  let rejected = false;
  try { assertRefreshCandidateSelfTestWiring(brokenWorkflow); }
  catch (error) { rejected = String(error.message).includes('P1299/QA-DATA-42'); }
  if (!rejected) throw new Error('P1299/QA-DATA-42 self-test wiring negative control was accepted');
}

function assertBokPolicyFixtures() {
  const fixedNow = Date.parse('2026-09-27T00:00:00.000Z');
  const currentPolicy = {
    value: 3.00,
    status: '인상',
    asOf: '2026-08-27',
    next: '2026-10-22',
    source: 'Bank of Korea',
    sourceKind: 'official-primary',
    sourceUrl: 'https://www.bok.or.kr/portal/singl/baseRate/list.do?menuNo=200643',
    operationalUse: 'reference-only'
  };
  const currentCalendar = {
    lastRelease: '2026-08-27',
    nextRelease: '2026-10-22',
    sourceUrl: 'https://www.bok.or.kr/eng/bbs/E0000627/view.do?menuNo=400022&nttId=10094301'
  };
  const valid = assessBokPolicyEvidence(currentPolicy, currentCalendar, { snapshotWired: true, nowMs: fixedNow });
  const stale = assessBokPolicyEvidence(
    { ...currentPolicy, asOf: '2026-07-27' },
    { ...currentCalendar, lastRelease: '2026-07-27' },
    { snapshotWired: true, nowMs: fixedNow }
  );
  const missing = assessBokPolicyEvidence(
    { ...currentPolicy, value: null, asOf: null },
    { ...currentCalendar, lastRelease: null },
    { snapshotWired: false, nowMs: fixedNow }
  );
  const future = assessBokPolicyEvidence(
    { ...currentPolicy, asOf: '2026-09-28' },
    { ...currentCalendar, lastRelease: '2026-09-28' },
    { snapshotWired: true, nowMs: fixedNow }
  );
  const unofficial = assessBokPolicyEvidence(
    { ...currentPolicy, sourceUrl: 'https://example.invalid/rate' },
    currentCalendar,
    { snapshotWired: true, nowMs: fixedNow }
  );
  const implausible = assessBokPolicyEvidence(
    { ...currentPolicy, value: 25 },
    currentCalendar,
    { snapshotWired: true, nowMs: fixedNow }
  );
  // The day after the meeting is a warning (the result is still being recorded), three weeks after it blocks again.
  const meetingMs = Date.parse('2026-10-22T00:00:00.000Z');
  const dayAfter = assessBokPolicyEvidence(currentPolicy, currentCalendar, { snapshotWired: true, nowMs: meetingMs + 86400000 });
  const beyondGrace = assessBokPolicyEvidence(currentPolicy, currentCalendar, { snapshotWired: true, nowMs: meetingMs + 20 * 86400000 });
  if (!dayAfter.valid || !dayAfter.warnings.includes('next-meeting-passed-update-needed')
    || beyondGrace.valid || !beyondGrace.reasons.includes('next-meeting-passed-beyond-grace')
    || valid.warnings.length !== 0) {
    throw new Error('P1556 BOK meeting grace window fixtures failed');
  }
  if (!valid.valid
    || valid.ageDays !== 31
    || stale.valid
    || !stale.reasons.includes('as-of-stale')
    || missing.valid
    || !missing.reasons.includes('value-missing-or-invalid')
    || !missing.reasons.includes('as-of-missing-or-invalid')
    || !missing.reasons.includes('data-snapshot-reference-missing')
    || future.valid
    || !future.reasons.includes('as-of-future')
    || unofficial.valid
    || !unofficial.reasons.includes('official-source-contract-invalid')
    || implausible.valid
    || !implausible.reasons.includes('value-missing-or-invalid')
    || !policyRatesEligible(true, valid)
    || policyRatesEligible(true, missing)
    || policyRatesEligible(false, valid)
    || !officialFedCalendarSources(
      { sourceUrl: 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm' },
      { sourceUrl: 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm' }
    )
    || officialFedCalendarSources(
      { sourceUrl: 'https://federalreserve.gov.evil.example/monetarypolicy/fomccalendars.htm' },
      { sourceUrl: 'https://www.federalreserve.gov/monetarypolicy/fomccalendars.htm' }
    )
    || officialFedStatementDate('https://www.federalreserve.gov/newsevents/pressreleases/monetary20260916a.htm') !== '2026-09-16'
    || officialFedStatementDate('https://www.federalreserve.gov/newsevents/pressreleases/monetary20260826a.htm') === '2026-09-16') {
    throw new Error('P1293/R643 Fed+BOK joint policy evidence fixtures failed');
  }
  // A HOLD meeting confirms the rate: the change table still ends at its last change (8/27) after the 10/22 hold, so
  // confirmation is the latest decision meeting read after its announcement, verified apart from the change table.
  const meetings2026 = ['2026-01-15', '2026-02-26', '2026-04-10', '2026-05-28', '2026-07-16', '2026-08-27', '2026-10-22', '2026-11-26'];
  const heldArtifact = { status: 'verified', sourceKind: 'official-primary', sourceUrl: 'https://www.bok.or.kr/portal/singl/baseRate/list.do?dataSeCd=01&menuNo=200643',
    verifiedQuote: '2026 08월 27일 3.00', value: 3.00, effectiveDate: '2026-08-27', verifiedAt: '2026-10-23T03:00:00.000Z', nextMeeting: null, nextMeetingStatus: 'unverified' };
  const atNov10 = Date.parse('2026-11-10T00:00:00.000Z');
  const afterHold = assessProducedBokEvidence(heldArtifact, meetings2026, { nowMs: atNov10 });
  const readBeforeHold = (nowMs) => assessProducedBokEvidence({ ...heldArtifact, verifiedAt: '2026-10-21T00:00:00.000Z' }, meetings2026, { nowMs });
  const readMorningOfHold = assessProducedBokEvidence({ ...heldArtifact, verifiedAt: '2026-10-22T02:00:00.000Z' }, meetings2026, { nowMs: atNov10 });
  // Long after the last change, with only holds since: still confirmed by a fresh read (old rule: change date > 60 days = BLOCKED).
  const longHold = assessProducedBokEvidence({ ...heldArtifact, effectiveDate: '2025-05-29', value: 2.5, verifiedAt: '2026-10-23T03:00:00.000Z' }, meetings2026, { nowMs: atNov10 });
  const staleRead = assessProducedBokEvidence(heldArtifact, meetings2026, { nowMs: Date.parse('2027-01-05T00:00:00.000Z') });
  if (!afterHold.valid || afterHold.asOf !== '2026-10-22' || afterHold.confirmedMeeting !== '2026-10-22'
    || !readBeforeHold(Date.parse('2026-10-23T00:00:00.000Z')).valid || !readBeforeHold(Date.parse('2026-10-23T00:00:00.000Z')).warnings.includes('latest-meeting-unconfirmed')
    || readBeforeHold(atNov10).valid || !readBeforeHold(atNov10).reasons.includes('latest-meeting-unconfirmed')
    || readMorningOfHold.valid || readMorningOfHold.confirmedMeeting !== '2026-08-27'
    || !longHold.valid || longHold.asOf !== '2026-10-22'
    || staleRead.valid || !staleRead.reasons.includes('verified-read-stale')) {
    throw new Error(`BOK hold-confirmation fixtures failed: ${JSON.stringify({ afterHold, readMorningOfHold, longHold, staleRead })}`);
  }
  // The manual reference with no published next meeting (2027 schedule not out) is valid while its meeting is confirmed;
  // a later scheduled meeting that passed without a record warns, then blocks after the grace window.
  const manualNoNext = { ...currentPolicy, value: 3.25, asOf: '2026-11-26', next: null };
  const calendarNoNext = { ...currentCalendar, lastRelease: '2026-11-26', nextRelease: null };
  const noNext = assessBokPolicyEvidence(manualNoNext, calendarNoNext, { snapshotWired: true, nowMs: Date.parse('2026-12-10T00:00:00.000Z'), meetings: meetings2026 });
  const unrecorded = (nowMs) => assessBokPolicyEvidence({ ...manualNoNext, asOf: '2026-10-22' }, { ...calendarNoNext, lastRelease: '2026-10-22' }, { snapshotWired: true, nowMs, meetings: meetings2026 });
  if (!noNext.valid || noNext.warnings.length
    || !unrecorded(Date.parse('2026-11-30T00:00:00.000Z')).warnings.includes('next-meeting-passed-update-needed')
    || unrecorded(Date.parse('2026-12-20T00:00:00.000Z')).valid || !unrecorded(Date.parse('2026-12-20T00:00:00.000Z')).reasons.includes('next-meeting-passed-beyond-grace')) {
    throw new Error(`BOK manual reference without a published next meeting failed: ${JSON.stringify({ noNext, late: unrecorded(Date.parse('2026-12-20T00:00:00.000Z')) })}`);
  }
}

// Future publication timestamps are visible as FUTURE and cannot
// become A1 OK through a forced result or enter structural promotion.
function assertFutureSnapshotFixtures() {
  const fixedNow = Date.parse('2026-09-27T00:00:00.000Z');
  const future = '2026-09-27T00:00:00.001Z';
  if (statusForAt(future, 'daily', 'OK', MARKET_SNAPSHOT_MAX_AGE_DAYS, fixedNow) !== 'FUTURE'
    || statusForAt(future, 'daily', 'BLOCKED', MARKET_SNAPSHOT_MAX_AGE_DAYS, fixedNow) !== 'FUTURE'
    || statusForAt('malformed', 'daily', 'OK', MARKET_SNAPSHOT_MAX_AGE_DAYS, fixedNow) !== 'INVALID'
    || snapshotPromotionReady({ currentCyclePublished: true, publishedAt: future }, fixedNow)
    || snapshotPromotionReady({ currentCyclePublished: true, publishedAt: 'invalid' }, fixedNow)) {
    throw new Error('P1292/R642 + P1297/R647 future/malformed snapshot status fixtures failed');
  }
}

assertSnapshotDiagnosticRedaction();
assertPublishedSnapshotGeneratedAtRequired();
assertSnapshotDiagnosticWorkflowContract();
assertSnapshotDiagnosticWorkflowNegativeControl();
assertRefreshCandidateSelfTestWiring();
assertRefreshCandidateSelfTestWiringNegativeControl();
assertBokPolicyFixtures();
assertFutureSnapshotFixtures();

if (process.argv[2] === '--self-test-snapshot-diagnostics') {
  console.log('P1289/R639/QA-DATA-32, P1299/QA-DATA-42, and P1300/R649/QA-DATA-43 snapshot/candidate workflow fixtures OK');
  process.exit(0);
}

function optionalJson(file) {
  try { return json(file); } catch (_) { return null; }
}

function buildSnapshotDiagnostic() {
  const statusArtifact = optionalJson('public-data/market-snapshot-status.json');
  const snapshotArtifact = optionalJson('public-data/market-snapshot.json');
  const dataArtifact = optionalJson('public-data/data.json');
  const marketFetchOutcome = ['success', 'failure', 'cancelled', 'skipped'].includes(process.env.AIO_MARKET_FETCH_OUTCOME)
    ? process.env.AIO_MARKET_FETCH_OUTCOME
    : 'unknown';
  const recognizedStatus = statusArtifact?.schemaVersion === 'market-snapshot-status-v1';
  const attemptStatus = recognizedStatus && ['published', 'failed'].includes(statusArtifact?.attemptStatus)
    ? statusArtifact.attemptStatus
    : 'unknown';
  const currentCyclePublished = assessPublishedSnapshot({ dataArtifact, snapshotArtifact, statusArtifact }).currentCyclePublished;
  const attemptedRevision = dataArtifact?.meta?.marketSnapshotAttemptRevision;
  const lastKnownGoodRevision = statusArtifact?.lastKnownGoodRevision;
  const ageHours = boundedAgeHours(statusArtifact?.lastSuccessfulAt);
  const snapshotAt = publishedSnapshotAt(snapshotArtifact);
  const snapshotFreshness = classifySnapshotFreshness(snapshotAt);
  const snapshotAgeHours = boundedAgeHours(snapshotAt);
  const statusCoverage = statusArtifact?.coverage || {};
  const snapshotCoverage = snapshotArtifact?.coverage || {};
  const dataCycle = dataArtifact?.meta || {};
  const capture = shouldCaptureSnapshotDiagnostic({ marketFetchOutcome, attemptStatus, currentCyclePublished, snapshotFreshness });

  return {
    schemaVersion: 'market-snapshot-diagnostic-v1',
    diagnosticState: !statusArtifact ? 'status-unavailable' : recognizedStatus ? 'available' : 'status-schema-unrecognized',
    capture,
    marketFetchOutcome,
    attemptStatus,
    currentCyclePublished,
    snapshotFreshness,
    snapshotAgeHours,
    attemptedAt: normalizedIso(statusArtifact?.attemptedAt),
    lastSuccessfulAt: normalizedIso(statusArtifact?.lastSuccessfulAt),
    lastKnownGoodPresent: typeof lastKnownGoodRevision === 'string' && lastKnownGoodRevision.length > 0,
    lastKnownGoodAgeHours: ageHours,
    attemptedRevisionDiffersFromLastKnownGood: typeof attemptedRevision === 'string'
      && typeof lastKnownGoodRevision === 'string'
      ? attemptedRevision !== lastKnownGoodRevision
      : null,
    coverage: {
      tier0Observed: boundedCount(statusCoverage.tier0Observed ?? statusCoverage.observed ?? snapshotCoverage.tier0Observed ?? snapshotCoverage.observed),
      tier0Required: boundedCount(statusCoverage.tier0Required ?? statusCoverage.required ?? snapshotCoverage.tier0Required ?? snapshotCoverage.required)
    },
    snapshotArtifactStatus: ['published', 'failed'].includes(snapshotArtifact?.status) ? snapshotArtifact.status : 'unknown',
    dataCycle: {
      status: ['PUBLISHED', 'DEGRADED', 'PENDING'].includes(dataCycle.cycleStatus) ? dataCycle.cycleStatus : 'unknown',
      marketSnapshotPublished: typeof dataCycle.marketSnapshotPublished === 'boolean' ? dataCycle.marketSnapshotPublished : null,
      componentMarketSnapshotPublished: typeof dataCycle.cycleComponents?.marketSnapshotPublished === 'boolean'
        ? dataCycle.cycleComponents.marketSnapshotPublished
        : null
    },
    errors: summarizeSnapshotErrors(statusArtifact?.errors)
  };
}

if (process.argv[2] === '--write-snapshot-diagnostic') {
  const outputPath = process.argv[3];
  if (!outputPath || !path.isAbsolute(outputPath)) throw new Error('snapshot diagnostic output path must be absolute');
  const diagnostic = buildSnapshotDiagnostic();
  fs.writeFileSync(outputPath, `${JSON.stringify(diagnostic, null, 2)}\n`, { mode: 0o600 });
  if (process.env.GITHUB_OUTPUT) fs.appendFileSync(process.env.GITHUB_OUTPUT, `capture=${diagnostic.capture ? 'true' : 'false'}\n`);
  console.log(`Market snapshot diagnostic captured=${diagnostic.capture ? 'true' : 'false'} state=${diagnostic.diagnosticState} errors=${diagnostic.errors.total}`);
  process.exit(0);
}

const now = Date.now();
const data = json('public-data/data.json');
const snapshot = json('public-data/market-snapshot.json');
const snapshotStatus = json('public-data/market-snapshot-status.json');
const screener = json('public-data/screener.json');
const history = readHistoryRows(json('public-data/history.json'));
const dataRuntime = read('js/aio-data.js') + '\n' + read('src/data/server-data-loader.js');
const coreRuntime = (read('js/aio-core.js') + String.fromCharCode(10) + read('js/aio-qa-audits.js')) /* P1329: audits live in the QA bundle */;
const rows = [];

function ageDays(value) {
  return ageDaysAt(value, now);
}

function statusFor(observedAt, cadence, forced = null, maxAgeDays = null) {
  return statusForAt(observedAt, cadence, forced, maxAgeDays, now);
}

function add(id, category, observedAt, cadence, detail, forced = null, maxAgeDays = null) {
  rows.push({ id, category, observedAt: observedAt || null, ageDays: ageDays(observedAt), cadence, status: statusFor(observedAt, cadence, forced, maxAgeDays), detail });
}

// Regression fixture: a failed new attempt must not promote its attempted
// timestamp/revision over the older last-known-good published artifact.
const failedAttemptFixture = assessPublishedSnapshot({
  dataArtifact: { meta: { marketSnapshotRevision: 'attempted-revision', marketSnapshotPublished: false, cycleStatus: 'DEGRADED', cycleComponents: { marketSnapshotPublished: false } } },
  snapshotArtifact: { status: 'published', revision: 'lkg-revision', generatedAt: '2026-09-11T02:36:03.988Z', coverage: { tier0Required: 16, tier0Observed: 16 }, errors: [] },
  statusArtifact: { schemaVersion: 'market-snapshot-status-v1', attemptedAt: '2026-09-12T15:16:10.361Z', attemptStatus: 'failed', lastSuccessfulAt: '2026-09-11T02:36:03.988Z', lastKnownGoodRevision: 'lkg-revision', errors: ['tier0_quality:^KS11:STALE:STALE_UNEXPECTED'] }
});
if (failedAttemptFixture.publishedAt !== '2026-09-11T02:36:03.988Z'
  || failedAttemptFixture.publishedRevision !== 'lkg-revision'
  || failedAttemptFixture.currentCyclePublished) {
  throw new Error('snapshot lineage regression: failed attempt was promoted over the published LKG artifact');
}

// P1069/R591: mirror the runtime publication gate with a fixed fixture. A
// fresh generatedAt plus complete *attempted* coverage is still not eligible
// when the producer reports DEGRADED/marketSnapshotPublished=false.
const cycleFixture = json('architecture/fixtures/data-cycle-freshness.json');
// Legacy unification: the fixtures run the runtime's own market-cycle gate (src/data/server-data.js), not a copy.
const { assessServerCycle } = await import('../src/data/server-data.js');
function assessRuntimeCycle(fixture) {
  const cycle = assessServerCycle({ generatedAt: fixture.generatedAt, cycleStatus: fixture.cycleStatus, marketSnapshotPublished: fixture.marketSnapshotPublished, marketSnapshotCoverage: fixture.coverage, marketCycleFreshnessSlaHours: fixture.marketCycleFreshnessSlaHours }, Date.parse(fixture.now || ''));
  return { marketCyclePublished: cycle.published, liveCoreEligible: cycle.eligible, snapshotClockAdvances: cycle.eligible };
}
for (const name of ['failedAttempt', 'publishedCycle', 'futurePublishedCycle', 'extendedMetadataSlaCycle', 'exactTwelveHourBoundary']) {
  const assessed = assessRuntimeCycle(cycleFixture[name]);
  const expected = cycleFixture[name].expected;
  if (assessed.marketCyclePublished !== expected.marketCyclePublished
    || assessed.liveCoreEligible !== expected.liveCoreEligible
    || assessed.snapshotClockAdvances !== expected.snapshotClockAdvances) {
    throw new Error(`runtime cycle fixture mismatch (${name}): ${JSON.stringify(assessed)}`);
  }
}
{
  const assessed = assessRuntimeCycle(cycleFixture.staleWeekendCycle);
  const expected = cycleFixture.staleWeekendCycle.expected;
  if (assessed.marketCyclePublished !== expected.marketCyclePublished
    || assessed.liveCoreEligible !== expected.liveCoreEligible
    || assessed.snapshotClockAdvances !== expected.snapshotClockAdvances) {
    throw new Error(`runtime cycle fixture mismatch (staleWeekendCycle): ${JSON.stringify(assessed)}`);
  }
}
if (!/var _liveCoreEligible = window\._serverDataMeta\.liveCoreEligible/.test(dataRuntime)
  || !/if \(_liveCoreEligible && \(!isFinite\(_existingSnapshotMs\)/.test(dataRuntime)) {
  throw new Error('runtime cycle regression: loader publication/clock gate is missing');
}

const quote = (symbol) => (snapshot.quotes || []).find((row) => row.instrumentId === symbol) || null;
const macro = data.macro || {};
const snapshotAudit = assessPublishedSnapshot({ dataArtifact: data, snapshotArtifact: snapshot, statusArtifact: snapshotStatus });
const snapshotReadyForPromotion = snapshotPromotionReady(snapshotAudit, now);

// The 22 durable categories defined by the data-refresh contract. A1 uses the
// published artifact's generatedAt/revision; data.meta values describe the
// latest refresh attempt and must not renew an older LKG snapshot.
// P1290/R640: closed-session quotes never waive the generated artifact's 12h age budget.
add('A1', 'DATA_SNAPSHOT / durable market artifact', snapshotAudit.publishedAt, 'daily', `revision=${snapshotAudit.publishedRevision || '—'} attemptedRevision=${snapshotAudit.attemptedRevision || '—'} attempt=${snapshotAudit.attemptStatus}; SLA=12h`, null, MARKET_SNAPSHOT_MAX_AGE_DAYS);
add('A2', 'Fear & Greed', data.fearGreed?.asOf || data.meta?.generatedAt, 'daily', `score=${data.fearGreed?.score ?? '—'} source=${data.fearGreed?._source || 'unknown'}`);
add('A3', 'VIX + HY OAS shared evidence', quote('^VIX')?.observedAt || macro._asOf_hyOAS, 'daily', `vix=${quote('^VIX')?.value ?? '—'} hyOAS=${macro.hyOAS ?? '—'} hyAsOf=${macro._asOf_hyOAS || '—'}; session=${quote('^VIX')?.session || 'missing'}`, ageDays(macro._asOf_hyOAS) != null && ageDays(macro._asOf_hyOAS) > 3 ? 'STALE' : null);
const surveys = data.marketSurveys || {};
const aaii = surveys.aaii || {};
const aaiiComplete = aaii.status === 'current-reference'
  && ['bullish', 'neutral', 'bearish'].every((field) => Number.isFinite(Number(aaii[field])));
add('B1', 'AAII sentiment', aaii.observedAt, 'weekly', aaiiComplete
  ? `bull=${aaii.bullish}% neutral=${aaii.neutral}% bear=${aaii.bearish}% source=${aaii.source || 'AAII'}; public current observation, reference-only`
  : 'BLOCKED: no complete current official public observation; exact percentage synthesis forbidden', aaiiComplete ? null : 'BLOCKED', 9);
const naaim = surveys.naaim || {};
add('B2', 'NAAIM exposure', naaim.observedAt, 'weekly', `BLOCKED_CURRENT: latest/API access is subscription-based; retained public reference=${naaim.exposure ?? '—'} observed=${naaim.observedAt || '—'} and must not be relabeled current`, 'BLOCKED');
add('B3', 'Investor Intelligence bull/bear', null, 'weekly', 'BLOCKED: current publisher numeric values require subscriber access; no extrapolated value promoted', 'BLOCKED');
add('B4', 'Put/Call ratio', data.putCall?.asOf || data.meta?.putCallAsOf, 'daily', `total=${data.putCall?.totalPutCall ?? '—'} equity=${data.putCall?.equityPutCall ?? '—'} source=${data.putCall?._source || 'Cboe Daily Market Statistics'}`, Number.isFinite(Number(data.putCall?.totalPutCall)) ? null : 'SKIPPED');
add('C1', 'US breadth / labels', screener.breadth?.segments?.us?.observedAt || screener.factorObservedAt, 'daily', `coverage=${screener.breadth?.segments?.us?.coveragePct ?? '—'}%`);
add('C2', 'NDX breadth', screener.breadth?.segments?.us?.observedAt || screener.factorObservedAt, 'daily', 'uses AIO universe contract; official exchange breadth remains separate');
const aioBreadthHistory = history.filter((row) => Number.isFinite(Number(row?.breadth50)) && row?.breadth50 != null);
const latestAioBreadthHistory = aioBreadthHistory[aioBreadthHistory.length - 1] || null;
add('C3', 'AIO breadth history / official McClellan boundary', latestAioBreadthHistory?.fieldMeta?.breadth50?.observedAt || latestAioBreadthHistory?.date, 'daily', aioBreadthHistory.length >= 60 ? `AIO-universe history=${aioBreadthHistory.length} rows; official exchange A/D and McClellan remain unavailable` : 'SKIPPED: AIO history producer has not completed 60 rows; official A/D remains unavailable', aioBreadthHistory.length >= 60 ? null : 'SKIPPED');
add('C4', 'Weinstein stage', screener.factorObservedAt || snapshot.generatedAt, 'daily', 'DYNAMIC: computed from selected runtime OHLCV/30-week evidence; not an external refresh category', 'DYNAMIC');
add('D1', 'HY OAS', macro._asOf_hyOAS || quote('HYG')?.observedAt, 'daily', `value=${macro.hyOAS ?? '—'} observed=${macro._asOf_hyOAS || '—'}; FRED/ICE publication-lag budget=3d; stale points remain reference-only`, Number.isFinite(Number(macro.hyOAS)) ? null : 'SKIPPED', 3);
add('D2', 'Treasury yield fallback', quote('^TNX')?.observedAt, 'daily', `10Y=${quote('^TNX')?.value ?? '—'} session=${quote('^TNX')?.session || 'missing'}`);
add(
  'D3',
  '10Y-2Y spread',
  macro._asOf_t10y2y,
  'daily',
  Number.isFinite(Number(macro.t10y2y))
    ? `value=${macro.t10y2y}%p source=${macro._source_t10y2y || 'unknown'}; official observation date retained`
    : 'SKIPPED: official spread is unavailable; do not infer from a single 10Y quote',
  Number.isFinite(Number(macro.t10y2y)) ? null : 'SKIPPED'
);
const officialMacroFetchAt = data.meta?.blsLastSuccessfulAt || data.meta?.generatedAt;
const bea = macro._bea || {};
const pceReleaseAt = bea.releasedAt || data.meta?.beaReleaseAt || null;
const pceForced = bea.status === 'ok' && macro._source_pce === 'bea-official-primary'
  ? null
  : (pceReleaseAt && ageDays(pceReleaseAt) <= 35 ? 'CRITICAL' : 'SKIPPED');
const cpiGap = macro._bls?.comparatorGaps?.find((row) => row.metricId === 'cpi');
const cpiObservation = macro._bls?.series?.cpi?.observedAt;
const cpiComparisonBlocked = cpiGap && cpiObservation && (!macro._asOf_cpi || cpiObservation > macro._asOf_cpi);
add('E1', 'CPI / PCE', pceReleaseAt, 'monthly', `CPI=${macro.cpi ?? '—'} (obs ${macro._asOf_cpi || '—'}, ${macro._freshness_cpi || 'unknown'}${cpiComparisonBlocked ? `; ${cpiObservation} year-over-year comparison unavailable: no ${cpiGap.missingPeriod} observation` : ''}) PCE=${macro.pce ?? '—'} (obs ${macro._asOf_pce || '—'}) corePCE=${macro.corePce ?? '—'} BEA=${bea.status || 'unavailable'} source=${macro._source_pce || macro._source || 'unknown'}`, pceForced || (cpiComparisonBlocked ? 'BLOCKED' : null));
add('E2', 'Employment / wages / retail / housing', officialMacroFetchAt, 'monthly', `unemployment=${macro.unemployment ?? '—'} wage=${macro.usWageGrowth ?? '—'}; observation period is retained separately from fetch freshness`);
// Derive the audit from the user-visible FOMC registry. A copied July
// date made E3/E4 report STALE after the September decision was already shown.
const eventStart = coreRuntime.indexOf('window.AIO_EVENT_FRESHNESS_REGISTRY = {');
const eventEnd = coreRuntime.indexOf('\n};', eventStart);
let fomc = null;
if (eventStart >= 0 && eventEnd > eventStart) {
  const sandbox = { window: {} };
  runInNewContext(coreRuntime.slice(eventStart, eventEnd + 3), sandbox, { timeout: 1000 });
  fomc = sandbox.window.AIO_EVENT_FRESHNESS_REGISTRY?.fomc || null;
}
const calendarFomc = coreRuntime.match(/'us-fomc':\s*\{[^}]*lastRelease:\s*'([^']+)'\s*,\s*nextRelease:\s*'([^']+)'[^}]*?sourceUrl:\s*'([^']+)'/);
const calendarRate = coreRuntime.match(/'us-fed-rate':\s*\{[^}]*lastRelease:\s*'([^']+)'\s*,\s*nextRelease:\s*'([^']+)'[^}]*?sourceUrl:\s*'([^']+)'/);
const calendarBokMatch = coreRuntime.match(/'kr-bok':\s*\{[^}]*lastRelease:\s*'([^']+)'\s*,\s*nextRelease:\s*(?:'([^']+)'|null)[^}]*sourceUrl:\s*'([^']+)'/);
const calendarBok = calendarBokMatch
  ? { lastRelease: calendarBokMatch[1], nextRelease: calendarBokMatch[2] ?? null, sourceUrl: calendarBokMatch[3] }
  : null;
// The official BOK meeting schedule (hand table, bok.or.kr) — decision dates, kept apart from the rate change table.
const bokMeetings = (() => {
  const start = coreRuntime.indexOf('window.AIO_MACRO_OFFICIAL_SCHEDULES = {');
  const end = start < 0 ? -1 : coreRuntime.indexOf('\n};', start);
  if (start < 0 || end < 0) return [];
  const sandbox = { window: {} };
  try { runInNewContext(coreRuntime.slice(start, end + 3), sandbox, { timeout: 1000 }); } catch (_) { return []; }
  return Array.isArray(sandbox.window.AIO_MACRO_OFFICIAL_SCHEDULES?.['kr-bok']) ? sandbox.window.AIO_MACRO_OFFICIAL_SCHEDULES['kr-bok'] : [];
})();
const manualReference = extractManualReference(coreRuntime);
const bokPolicy = manualReference?.bokPolicy || null;
const legacyBokEvidence = assessBokPolicyEvidence(bokPolicy, calendarBok, {
  snapshotWired: hasBokSnapshotWiring(coreRuntime),
  nowMs: now,
  meetings: bokMeetings
});
const producedBok = json('public-data/official-references.json').items?.bokBaseRate;
const producedBokEvidence = assessProducedBokEvidence(producedBok, bokMeetings, { nowMs: now });
const verifiedBok = producedBokEvidence.valid;
const bokPolicyEvidence = verifiedBok ? producedBokEvidence : legacyBokEvidence;
const decisionDates = json('public-data/macro-calendar.json').schedules?.['us-fomc'] || [];
const officialFed = latestFedStatementRate(json('public-data/event-briefs.json'), decisionDates, now);
const fomcSourceDate = officialFedStatementDate(fomc?.sourceUrl);
const fomcSourceOfficial = fomcSourceDate != null;
const fomcRegistryAligned = Boolean(fomc?.eventDate && fomc?.policyRange && fomc?.result?.includes(fomc.policyRange)
  && fomcSourceOfficial && fomcSourceDate === fomc.eventDate && calendarFomc?.[1] === fomc.eventDate && calendarRate?.[1] === fomc.eventDate
  && calendarFomc?.[2] === calendarRate?.[2]
  && officialFedCalendarSources({ sourceUrl: calendarFomc?.[3] }, { sourceUrl: calendarRate?.[3] })
  && Date.parse(calendarFomc?.[2]) > Date.parse(fomc.eventDate));
const fedDate = officialFed?.asOf || (fomcRegistryAligned ? fomc.eventDate : null);
const nextMeeting = officialFed ? decisionDates.filter((date) => date > fedDate).sort()[0] : fomcRegistryAligned ? calendarFomc[2] : null;
const eventBudgetDays = nextMeeting ? (Date.parse(nextMeeting) - Date.parse(fedDate)) / DAY_MS + 1 : null;
const fedCurrent = !!officialFed || !!(nextMeeting && now < releaseAtMs('us-fomc', nextMeeting));
const policyRatesValid = policyRatesEligible(fedCurrent, bokPolicyEvidence);
const policyObservationDates = [fedDate, bokPolicyEvidence.asOf]
  .filter((date) => utcDateMs(date) != null)
  .sort((left, right) => utcDateMs(left) - utcDateMs(right));
const policyObservedAt = policyObservationDates[0] || null;
add('E3', 'FOMC calendar', fedDate, 'event-driven',
  fedDate ? `official result=${officialFed?.sourceUrl || fomc.sourceUrl}; next meeting=${nextMeeting || 'unknown'}` : 'BLOCKED: missing official statement or aligned reference',
  fedCurrent ? null : fedDate ? 'STALE' : 'BLOCKED', eventBudgetDays);
add('E4', 'Fed + BOK policy rates', policyObservedAt, 'event-driven',
  `Fed=${officialFed ? `${officialFed.lower}–${officialFed.upper}%` : fomc?.policyRange || '—'} (asOf=${fedDate || '—'}, ${officialFed ? 'statement' : fedCurrent ? 'manual reference' : 'stale or blocked'}); BOK=${bokPolicyEvidence.value ?? '—'}% (asOf=${bokPolicyEvidence.asOf || '—'}, ${verifiedBok ? 'official artifact' : bokPolicyEvidence.valid ? 'manual reference' : `blocked:${bokPolicyEvidence.reasons.join(',') || 'invalid'}`})`,
  policyRatesValid ? null : 'BLOCKED', BOK_POLICY_MAX_AGE_DAYS);
add('F1', '24h news / HOME_WEEKLY_NEWS', data.meta?.generatedAt, 'daily', `count=${data.meta?.newsCount ?? data.news?.length ?? 0} cycle=${data.meta?.newsCyclePolicy || 'unknown'}`);
add('G1', 'Commodities / FX', quote('CL=F')?.observedAt || quote('DX-Y.NYB')?.observedAt, 'daily', `WTI=${quote('CL=F')?.value ?? '—'} DXY=${quote('DX-Y.NYB')?.value ?? '—'}`);
add('G2', 'Global indices', quote('^GSPC')?.observedAt, 'daily', `SPX=${quote('^GSPC')?.value ?? '—'}; global non-tier history remains reference-only`);
add('G3', 'Crypto', quote('BTC-USD')?.observedAt, 'daily', `BTC=${quote('BTC-USD')?.value ?? '—'} ETH=${quote('ETH-USD')?.value ?? '—'}`);

const sourceChecks = {
  fetchKrNaverQuotes: /async function fetchKrNaverQuotes\(/.test(read('src/data/providers/naver-kr.js')),
  renderKrThemePerfBars: /renderKrThemePerfBars/.test(read('js/aio-kr-data.js')),
  themeCatalystRetired: /KR_THEME_CATALYSTS_META[\s\S]{0,120}status:'unavailable'/.test(read('js/aio-kr-data.js'))
};
const unknownSessions = (snapshot.quotes || []).filter((row) => !row.session || row.session === 'UNKNOWN');
const dynamicOk = Object.values(sourceChecks).every(Boolean);
const auditState = Object.fromEntries(rows.map((row) => [row.id, row.status]));
// v59.70 (Actions failure ledger 10/28~11/04): a weekly survey or a hand-kept event value that had aged used to refuse the
// whole refresh — E3 after the 10/28 FOMC meeting (30 runs, ~14 h) and B1 when the AAII page did not parse (9 runs). The
// refusal never made those values fresher; it froze every price beside them. Only the rows below block publication; the
// reference rows block only under --reference-strict (the watchdog), which keeps them red until someone records them.
const BLOCKING_ROW_STATES = Object.freeze({ A1: 'OK', B2: 'BLOCKED', B3: 'BLOCKED', C4: 'DYNAMIC' });
const REFERENCE_ROW_IDS = Object.freeze(['B1', 'E3', 'E4']);
function publicationVerdict(state, { strict = false } = {}) {
  const blockingOk = Object.entries(BLOCKING_ROW_STATES).every(([id, expected]) => state[id] === expected);
  const referenceStale = REFERENCE_ROW_IDS.filter((id) => state[id] !== 'OK');
  return { publish: blockingOk && (!strict || referenceStale.length === 0), referenceStale };
}
// Exhaustive fixture: every row in every status. A reference or advisory row never decides publication by default.
{
  const ids = ['A1', 'A2', 'A3', 'B1', 'B2', 'B3', 'B4', 'C1', 'C2', 'C3', 'C4', 'D1', 'D2', 'D3', 'E1', 'E2', 'E3', 'E4', 'F1', 'G1', 'G2', 'G3'];
  const healthy = Object.fromEntries(ids.map((id) => [id, BLOCKING_ROW_STATES[id] || 'OK']));
  for (const id of ids) for (const status of ['OK', 'STALE', 'CRITICAL', 'BLOCKED', 'SKIPPED', 'INVALID', 'FUTURE', 'DYNAMIC']) {
    const state = { ...healthy, [id]: status };
    const expected = !(id in BLOCKING_ROW_STATES) || status === BLOCKING_ROW_STATES[id];
    const strictExpected = expected && (!REFERENCE_ROW_IDS.includes(id) || status === 'OK');
    if (publicationVerdict(state).publish !== expected || publicationVerdict(state, { strict: true }).publish !== strictExpected) {
      throw new Error(`publication verdict regression: ${id}=${status} default=${publicationVerdict(state).publish} strict=${publicationVerdict(state, { strict: true }).publish}`);
    }
  }
}
const referenceStrict = process.argv.includes('--reference-strict');
const verdict = publicationVerdict(auditState, { strict: referenceStrict });
const structuralOk = rows.length === 22 && snapshotReadyForPromotion && auditState.A1 === 'OK' && Number(snapshot.coverage?.observed) >= Number(snapshot.coverage?.required) && unknownSessions.length === 0
  && verdict.publish;

console.log('| # | Category | Observed | Age(d) | Cadence | Status | Detail |');
console.log('|---|---|---|---:|---|---|---|');
for (const row of rows) console.log(`| ${row.id} | ${row.category} | ${row.observedAt || '—'} | ${row.ageDays == null ? '—' : row.ageDays.toFixed(2)} | ${row.cadence} | ${row.status} | ${row.detail} |`);
console.log(`H-dynamic | ${dynamicOk ? 'PASS' : 'FAIL'} | ${JSON.stringify(sourceChecks)}`);
if (bokPolicyEvidence.warnings.length) console.log(`WARN | BOK policy: ${bokPolicyEvidence.warnings.join(', ')} — record the latest decision in AIO_MANUAL_REFERENCE.bokPolicy (value, status, asOf, next) and the us-/kr- calendar entry within ${BOK_MEETING_GRACE_DAYS} days of the meeting.`);
// Retain useful rejected-row context while keeping provider-derived error text bounded and redacted.
const snapshotErrorSummary = summarizeSnapshotErrors(snapshotStatus.errors);
console.log(`D1-structural | ${structuralOk ? 'yes' : 'no'} | rows=${rows.length} unknownSessions=${unknownSessions.length} tier0=${snapshot.coverage?.observed}/${snapshot.coverage?.required} snapshotFreshness=${classifySnapshotFreshness(snapshotAudit.publishedAt, now)} attempt=${snapshotStatus.attemptStatus || 'unknown'} snapshotErrors=${JSON.stringify(snapshotErrorSummary)} policyStates=${JSON.stringify({ A1: auditState.A1, B1: auditState.B1, B2: auditState.B2, B3: auditState.B3, C4: auditState.C4, E3: auditState.E3, E4: auditState.E4 })}`);

if (verdict.referenceStale.length) {
  const stale = verdict.referenceStale.map((id) => `${id}=${auditState[id]}`).join(', ');
  console.log(referenceStrict
    ? `D1-reference | FAIL | ${stale} — record the value (AAII weekly survey, FOMC result, policy rate); publication is not refused for it`
    : `::warning::D1-reference | ${stale} is published as-is and shown with its own date; the upkeep issue lists it until it is recorded`);
}

// 2026-10-19 cadence: the six-hour market slots are judged against the artifact's own clock (scripts/lib/market-timeline.mjs).
const { auditMarketTimeline } = await import('./lib/market-timeline.mjs');
const timelineAudit = auditMarketTimeline(data);
console.log(`F1-timeline | ${timelineAudit.failures.length ? 'FAIL' : timelineAudit.present ? 'PASS' : 'NOT-YET-PUBLISHED'} | slots=${timelineAudit.slots ?? 0} failures=${JSON.stringify(timelineAudit.failures)} warnings=${JSON.stringify(timelineAudit.warnings)}`);

if (!structuralOk || !dynamicOk || timelineAudit.failures.length) process.exit(1);
