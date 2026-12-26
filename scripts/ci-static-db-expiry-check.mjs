// Static-database expiry gate.
// Hand-curated configuration (universe membership, theme constituents, official
// calendars, manual policy references) lives in content/registries/*.json.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildUniverseReview, formatUniverseReviewIssue } from './build-universe-review.mjs';
import { readManualReferences } from './lib/manual-reference-expiry.mjs';
import { readKrThemeMap } from './lib/classic-registries.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(root, path), 'utf8');
const errors = [];
const warnings = [];
const check = (label, condition, detail = '') => { if (!condition) errors.push(label + (detail ? `: ${detail}` : '')); };
const warn = (label, condition, detail = '') => { if (!condition) warnings.push(label + (detail ? `: ${detail}` : '')); };

const nowMs = Date.now();
const ageDays = (iso) => {
  const ms = Date.parse(String(iso || ''));
  return Number.isFinite(ms) ? (nowMs - ms) / 86400000 : null;
};

const manualRefs = readManualReferences({ rootDir: root });
const krThemeMap = readKrThemeMap({ rootDir: root });
const universe = JSON.parse(read('public-data/screener-universe.json'));
const meta = universe.meta || {};

const reviewFixture = {
  meta: { lastBulkUpdate: '2026-01-01', staleAfterDays: 30, replaceAfterDays: 90 },
  universe: [{ sym: 'AAA' }, { sym: 'AAA' }, { sym: 'BBB' }],
};
const reviewDue = buildUniverseReview(reviewFixture, { now: '2026-02-01T00:00:00.000Z' });
const reviewSameMonth = buildUniverseReview(reviewFixture, { now: '2026-02-28T00:00:00.000Z' });
const reviewExpired = buildUniverseReview(reviewFixture, { now: '2026-04-02T00:00:00.000Z' });
const dueIssue = formatUniverseReviewIssue(reviewDue);
const sameMonthIssue = formatUniverseReviewIssue(reviewSameMonth);
const expiredIssue = formatUniverseReviewIssue(reviewExpired);
check('P1081/R605/QA-DATA-45 static-db:monthly-review-counts', reviewDue.recordCount === 3 && reviewDue.uniqueCount === 2 && reviewDue.duplicateCount === 1,
  'monthly review must report rows, unique symbols, and duplicates from the source array');
check('P1081/R605/QA-DATA-45 static-db:monthly-review-threshold-dedup-and-no-membership', reviewDue.reviewThresholdPassed && !reviewDue.hardBoundaryPassed
  && dueIssue.includes('<!-- aio-screener-universe-review:2026-02 -->')
  && sameMonthIssue.includes('<!-- aio-screener-universe-review:2026-02 -->')
  && !dueIssue.includes('AAA') && !dueIssue.includes('BBB'),
'review threshold must use existing 30-day boundary, dedupe by UTC month, and omit constituent recommendations');
check('P1081/R605/QA-DATA-45 static-db:monthly-review-preserves-hard-boundary', reviewExpired.hardBoundaryPassed
  && expiredIssue.includes('Hard boundary exceeded') && expiredIssue.includes('fail-closed'),
'monthly review must continue to disclose the existing 90-day hard expiry');
const currentUniverseReview = buildUniverseReview(universe, { now: new Date(nowMs) });
check('P1081/R605/QA-DATA-45 static-db:monthly-review-reflects-generated-mirror', currentUniverseReview.recordCount === Number(meta.recordCount)
  && currentUniverseReview.uniqueCount === Number(meta.uniqueSymbols)
  && currentUniverseReview.duplicateCount === Number(meta.duplicateSymbols),
'review counts must match the generated screener-universe mirror');

const lastBulk = meta.lastBulkUpdate || null;
const staleAfter = Number(meta.staleAfterDays ?? 30);
const replaceAfter = Number(meta.replaceAfterDays ?? 90);
const bulkAge = ageDays(lastBulk ? `${lastBulk}T00:00:00Z` : null);
check('static-db:universe-lastBulkUpdate-parseable', bulkAge != null, `lastBulkUpdate=${lastBulk}`);
if (bulkAge != null) {
  warn('static-db:universe-within-staleAfterDays', !(Number.isFinite(staleAfter) && bulkAge > staleAfter), `age=${bulkAge.toFixed(1)}d > staleAfterDays=${staleAfter} (R605: review membership)`);
  warn('static-db:universe-within-replaceAfterDays', !(Number.isFinite(replaceAfter) && bulkAge > replaceAfter), `age=${bulkAge.toFixed(1)}d > replaceAfterDays=${replaceAfter} (R605: replace limit passed)`);
}

check('static-db:universe-meta-present', typeof meta.source === 'string' && meta.source.length > 0, 'screener-universe.json meta.source missing');
check('static-db:universe-record-count', Number(meta.recordCount) >= 100, `recordCount=${meta.recordCount}`);

const todayIso = new Date(nowMs).toISOString().slice(0, 10);
const releases = manualRefs.macroCalendar?.releases || {};
const schedules = manualRefs.macroOfficialSchedules || {};
const officialNext = (key) => (Array.isArray(schedules[key]) ? schedules[key] : []).find((date) => date >= todayIso) || null;
const SCHEDULE_LEAD_WARN_DAYS = 21;
const SCHEDULE_GRACE_DAYS = 14;
const lastScheduled = (key) => {
  const list = Array.isArray(schedules[key]) ? [...schedules[key]].sort() : [];
  return list.pop() || null;
};
const dayDiff = (a, b) => Math.round((Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400000);
const calendarRows = Object.entries(releases)
  .filter(([, row]) => typeof row?.nextRelease === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(row.nextRelease))
  .map(([key, row]) => [key, row.nextRelease]);
const staleNext = calendarRows
  .filter(([key, date]) => date < todayIso && !officialNext(key))
  .filter(([key]) => { const last = lastScheduled(key); return !last || dayDiff(todayIso, last) > SCHEDULE_GRACE_DAYS; })
  .map(([key, date]) => `${key}=${date}`);
warn('static-db:calendar-no-past-nextRelease', staleNext.length === 0, `schedule exhausted for more than ${SCHEDULE_GRACE_DAYS} days: ${staleNext.join(', ')} (R650: advance the schedule without inferring a completed result)`);
const runningOut = [...new Set(calendarRows.map(([key]) => key))]
  .map((key) => ({ key, last: lastScheduled(key) }))
  .filter(({ last }) => last && dayDiff(last, todayIso) < SCHEDULE_LEAD_WARN_DAYS)
  .map(({ key, last }) => `${key} (last scheduled date ${last}, ${dayDiff(last, todayIso)}d left)`);
warn('static-db:calendar-schedule-lead', runningOut.length === 0, `official schedule runs out soon: ${runningOut.join(', ')} (run the macro-calendar review workflow and add the published dates)`);

const events = manualRefs.eventFreshnessRegistry || {};
const staleEvents = Object.entries(events)
  .filter(([, ev]) => ev && typeof ev.eventDate === 'string' && Number.isFinite(Number(ev.maxClaimAgeDays)))
  .map(([id, ev]) => ({ id, ageDays: (nowMs - Date.parse(`${ev.eventDate}T00:00:00+09:00`)) / 86400000, maxAge: Number(ev.maxClaimAgeDays) }))
  .filter((row) => Number.isFinite(row.ageDays) && row.ageDays > row.maxAge + 60)
  .map((row) => `${row.id}(${Math.floor(row.ageDays)}d > claim ${row.maxAge}d + 60d window)`);
warn('static-db:events-beyond-interest-window-removed', staleEvents.length === 0, `expired events still registered: ${staleEvents.join(', ')} (R605: remove explicitly in data-refresh)`);

for (const key of ['bokPolicy']) {
  const entry = manualRefs.manualReference?.[key];
  check(`static-db:manual-ref-${key}-has-asOf`, Boolean(entry?.asOf || entry?.observation || entry?.publishedAt), `${key} provenance missing`);
  check(`static-db:manual-ref-${key}-has-sourceUrl`, typeof entry?.sourceUrl === 'string' && /^https?:\/\//.test(entry.sourceUrl), `${key} sourceUrl missing`);
}

const krThemeText = JSON.stringify(krThemeMap);
check('static-db:theme-map-present', Object.keys(krThemeMap).length > 0, 'KR_THEME_MAP missing');
check('static-db:theme-map-no-market-cap-annotation', !/시총 ~[\d.]+조/.test(krThemeText), 'point-in-time market-cap annotation in KR_THEME_MAP (R604)');

if (warnings.length) {
  console.warn('Static-db expiry warnings:');
  warnings.forEach((warning) => console.warn(` - ${warning}`));
}
if (errors.length) {
  console.error('Static-db expiry check failed:');
  errors.forEach((error) => console.error(` - ${error}`));
  process.exit(1);
}
console.log(`Static-db expiry OK: universe age=${bulkAge == null ? 'unknown' : bulkAge.toFixed(1) + 'd'}, past-nextRelease=${staleNext.length}, warnings=${warnings.length}.`);
