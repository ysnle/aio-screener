// P1736/P1737 manual-reference expiry gate.
// Every hand-kept value that can go stale (policy rates, official release schedules, exchange holiday
// tables, operator web snapshots) lives in content/registries/manual-references.json and is evaluated by
// scripts/lib/manual-reference-expiry.mjs against the committed producer artifacts.
//
// Structure (registry coverage, fixtures) fails the gate. An expired value does NOT fail it: the data watchdog
// opens/updates one issue from --issue-body. --strict turns expiries into a failure.
//
// Options: --now <ISO>  --json <path>  --issue-body <path>  --github-output  --strict
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MARKET_CALENDAR_REGISTRY } from '../src/domain/market/session/market-calendar.js';
import { mergeProducedMacroCalendar } from '../src/data/macro-calendar.js';
import {
  AIO_MANUAL_REFERENCE_EXPIRY_RULES,
  evaluateManualReferences,
  normalizeProducedReferences,
  readManualReferences,
  resolveProducedFomcEvent,
} from './lib/manual-reference-expiry.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (path) => readFileSync(join(root, path), 'utf8');
const readJson = (path) => (existsSync(join(root, path)) ? JSON.parse(read(path)) : null);
const args = process.argv.slice(2);
const option = (name) => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : null; };
const nowArg = option('--now');
const nowMs = nowArg ? Date.parse(nowArg) : Date.now();
const errors = [];
const check = (label, condition, detail = '') => { if (!condition) errors.push(label + (detail ? `: ${detail}` : '')); };

const reg = readManualReferences({ rootDir: root });
const manualReference = reg.manualReference || {};
const eventFreshnessRegistry = reg.eventFreshnessRegistry || {};
const officialSchedules = reg.macroOfficialSchedules || {};
const officialSchedulesAsOf = reg.macroOfficialSchedulesAsOf || {};

check('P1736 manual-references.json sections present',
  Object.keys(manualReference).length > 0 && Object.keys(eventFreshnessRegistry).length > 0 && Object.keys(officialSchedules).length > 0 && Object.keys(officialSchedulesAsOf).length > 0);

const data = readJson('public-data/data.json') || {};
const officialReferences = readJson('public-data/official-references.json');
const macroCalendar = readJson('public-data/macro-calendar.json');
let produced = normalizeProducedReferences({}, { policyRates: data.policyRates || null });
if (officialReferences && /^official-web-references\.v\d+$/.test(String(officialReferences.schemaVersion || ''))) {
  produced = normalizeProducedReferences(produced, { officialReferences });
}
const merged = macroCalendar?.schedules ? mergeProducedMacroCalendar(officialSchedules, macroCalendar) : { schedules: officialSchedules, producedAt: {} };
const calendarYears = Object.fromEntries(Object.entries(MARKET_CALENDAR_REGISTRY).map(([market, years]) => [market, Object.keys(years).map(Number)]));
const inputFor = (overrides = {}) => ({
  now: nowMs,
  manual: manualReference,
  eventRegistry: eventFreshnessRegistry,
  schedules: merged.schedules,
  scheduleAsOf: officialSchedulesAsOf,
  scheduleProducedAt: merged.producedAt,
  calendarYears,
  produced,
  serverMeta: { krExports: data.officialWebReferences?.krExports || null },
  structuralResearch: readJson('public-data/structural-data-research.json'),
  ...overrides,
});
const audit = evaluateManualReferences(inputFor());

// ── Structure ───────────────────────────────────────────────────────────────
const ids = new Set(audit.items.map((item) => item.id));
for (const key of Object.keys(manualReference)) check(`P1736 every AIO_MANUAL_REFERENCE entry has an expiry rule (${key})`, ids.has(key));
for (const key of Object.keys(officialSchedules)) {
  check(`P1736 every official schedule row has an expiry item (${key})`, ids.has(`schedule:${key}`));
  check(`P1736 every official schedule row records when it was checked (${key})`, /^\d{4}-\d{2}-\d{2}$/.test(String(officialSchedulesAsOf?.[key] || '')));
}
for (const id of ['fomcEvent', 'holidays:KRX', 'holidays:NYSE', 'structuralResearch']) check(`P1736 registry covers ${id}`, ids.has(id));
const webResearchMaxAge = Number(read('scripts/ci-web-research-contract-check.mjs').match(/const MAX_AGE_DAYS = (\d+);/)?.[1]);
check('P1736 the structural research item expires with the 180-day web-research gate', AIO_MANUAL_REFERENCE_EXPIRY_RULES.structuralResearch?.maxAgeDays === webResearchMaxAge, `${AIO_MANUAL_REFERENCE_EXPIRY_RULES.structuralResearch?.maxAgeDays} vs ${webResearchMaxAge}`);
check('P1737 NAAIM is retired: no expiry item', !ids.has('naaim'));
for (const id of Object.keys(eventFreshnessRegistry)) {
  check(`P1736 event registry entry ${id} has an expiry window`, /^\d{4}-\d{2}-\d{2}$/.test(String(eventFreshnessRegistry[id]?.eventDate || '')) && Number.isFinite(Number(eventFreshnessRegistry[id]?.maxClaimAgeDays)));
}
for (const item of audit.items) {
  check(`P1736 ${item.id} has asOf and an expiry (nextExpectedAt/maxAgeDays/coverageEnd)`, item.status !== 'invalid', JSON.stringify({ asOf: item.asOf, expiresAt: item.expiresAt }));
  check(`P1736 ${item.id} names its screen behaviour`, typeof item.screen === 'string' && item.screen.length > 4);
}

// ── Fixtures ────────────────────────────────────────────────────────────────
const fixture = (overrides) => evaluateManualReferences(inputFor(overrides));
const byId = (result, id) => result.items.find((item) => item.id === id) || {};
const dayAfter = (iso, days) => new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86400000).toISOString().slice(0, 10);
const kstNoon = (iso) => Date.parse(`${iso}T03:00:00Z`);

check('v59.70 R7 no manual Fed range or US CPI date remains (producer artifacts only)',
  !('fedPolicy' in manualReference) && !('usCpiCalendar' in manualReference) && !ids.has('fedPolicy') && !ids.has('usCpiCalendar'));
const producedFed = normalizeProducedReferences({}, { policyRates: { fed: { lower: 3.75, upper: 4, asOf: '2026-11-02', status: 'current', decision: '동결', decisionDate: '2026-10-28' } } }).fedPolicy;
check('v59.70 R7 the produced Fed range carries the FOMC decision word and date', producedFed?.decision === '동결' && producedFed?.decisionDate === '2026-10-28' && producedFed?.value === '3.75-4.00', JSON.stringify(producedFed));

const refs = (status) => ({
  officialReferences: {
    schemaVersion: 'official-web-references.v2',
    items: {
      bokBaseRate: { value: 3, unit: '%', effectiveDate: '2026-10-22', nextMeeting: '2026-11-26', status },
      krCpi: { yoy: 2.4, period: '2026-10', publishedAt: '2026-11-03', status },
      krExports: { exportsYoyPct: 5, exportsBillionUsd: 60, period: '2026-10', periodLabel: '2026년 10월', publishedAt: '2026-11-01', status },
    },
  },
});
const verifiedLater = fixture({ now: kstNoon('2026-11-10'), produced: normalizeProducedReferences({}, refs('verified')) });
check('P1737 fixture: verified BOK/exports supersede the manual or data.json copies',
  ['bokPolicy', 'krExports'].every((id) => byId(verifiedLater, id).status === 'superseded'), JSON.stringify(verifiedLater.items.map((item) => [item.id, item.status])));
check('v59.70 S7/I10 no manual KR CPI item remains (the official-reference producer is its only source)', !('krInflation' in manualReference) && !verifiedLater.items.some((item) => item.id === 'krInflation'));

const manualBokExpiry = byId(fixture({ produced: {} }), 'bokPolicy').expiresAt;
check('P1736 the manual BOK value expires even with no published next meeting (age bound)', /^\d{4}-\d{2}-\d{2}$/.test(String(manualBokExpiry || '')), String(manualBokExpiry));
const unverifiedLater = fixture({ now: kstNoon(dayAfter(manualBokExpiry || '2026-01-01', 3)), produced: normalizeProducedReferences({}, refs('unverified')) });
check('P1737 fixture: unverified artifact values never supersede; the expired manual values are held',
  byId(unverifiedLater, 'bokPolicy').held === true);
const neverVerified = fixture({ serverMeta: {}, produced: normalizeProducedReferences({}, { officialReferences: { items: { krExports: { exportsBillionUsd: null, exportsYoyPct: null, publishedAt: null, status: 'unverified', reason: 'value-not-on-page' } } } }) });
check('P1736 fixture: an export item the lane never verified stays listed as unverified and held',
  byId(neverVerified, 'krExports').status === 'unverified' && byId(neverVerified, 'krExports').held === true && neverVerified.expired.includes('krExports'), JSON.stringify(byId(neverVerified, 'krExports')));
const verifiedWithoutFigure = normalizeProducedReferences({}, { officialReferences: { items: { krExports: { exportsBillionUsd: null, status: 'verified' } } } });
check('P1736 fixture: a verified label without a figure is not treated as verified', verifiedWithoutFigure.krExports?.status === 'unverified');
check('P1736 fixture: an exhausted schedule row is held',
  byId(fixture({ now: kstNoon('2027-03-01'), schedules: { 'kr-bok': ['2026-11-26'] }, scheduleProducedAt: {} }), 'schedule:kr-bok').held === true);

const years2027 = { KRX: [2026, 2027], NYSE: [2026, 2027] };
check('P1736 fixture: the holiday tables enter review before the last registered year ends (KRX 180 days, NYSE 365 days) and expire after it',
  byId(fixture({ now: kstNoon('2027-07-05'), calendarYears: years2027 }), 'holidays:KRX').status === 'due'
    && byId(fixture({ now: kstNoon('2027-07-03'), calendarYears: years2027 }), 'holidays:KRX').status === 'current'
    && byId(fixture({ now: kstNoon('2027-01-01'), calendarYears: years2027 }), 'holidays:NYSE').status === 'due'
    && byId(fixture({ now: kstNoon('2028-01-02'), calendarYears: years2027 }), 'holidays:NYSE').held === true);

{
  const LEAD = { NYSE: 365, KRX: 180 };
  const misses = [];
  for (let ms = Date.parse('2025-01-03T03:00:00Z'); ms < Date.parse('2031-01-01T00:00:00Z'); ms += 5 * 86400000) {
    const result = fixture({ now: ms });
    const today = new Date(ms + 9 * 3600000).toISOString().slice(0, 10);
    for (const market of ['NYSE', 'KRX']) {
      const covered = Math.max(...calendarYears[market]);
      const coverageEnd = `${covered}-12-31`;
      const short = dayAfter(today, LEAD[market]) > coverageEnd;
      const item = byId(result, `holidays:${market}`);
      if (short && !(item.status === 'due' || item.held === true)) { misses.push(`${market}@${today}:${item.status || 'missing'}`); break; }
    }
    if (misses.length) break;
  }
  check('exchange calendars cover today + 365 days (NYSE) / + 180 days (KRX), or the expiry registry has opened the review before coverage ends', misses.length === 0, misses.join(', '));
}

{
  const hand = { eventDate: '2026-10-28', label: 'FOMC', result: '동결, 3.75-4.00%', policyRange: '3.75-4.00%', maxClaimAgeDays: 42 };
  const fed = { status: 'current', lower: 4, upper: 4.25, asOf: '2026-12-09', decision: '인상', decisionDate: '2026-12-09', source: 'Federal Reserve FOMC statement', sourceUrl: 'https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm' };
  const resolved = resolveProducedFomcEvent(normalizeProducedReferences({}, { policyRates: { fed } }).fedPolicy, hand, ['2026-10-28', '2026-12-09', '2027-01-27']);
  const older = resolveProducedFomcEvent({ ...fed, decisionDate: '2026-09-16' }, hand, []);
  const none = resolveProducedFomcEvent(null, hand, []);
  const fomcItem = resolved ? byId(fixture({ now: kstNoon('2026-12-10'), eventRegistry: { fomc: resolved } }), 'fomcEvent') : {};
  check('the FOMC event registry takes the produced decision when newer, keeps the hand entry as the dated fallback',
    resolved?.origin === 'produced' && resolved.eventDate === '2026-12-09' && resolved.result === '인상, 4.00-4.25%' && resolved.result.includes(resolved.policyRange)
      && resolved.maxClaimAgeDays === 49 && resolved.nextCheckpoint === '1/27 FOMC' && /monetary20261209a\.htm$/.test(resolved.sourceUrl || '')
      && older === hand && none === hand && fomcItem.status === 'current',
    JSON.stringify({ resolved, olderIsHand: older === hand, fomcItem: fomcItem.status }));
}

{
  const manual = { 'us-fomc': ['2026-09-16', '2026-10-28', '2026-12-09'], 'us-fed-rate': ['2026-09-16', '2026-10-28', '2026-12-09'], 'us-ism-mfg': ['2026-10-01', '2026-11-02'], 'us-cpi': ['2026-10-14'] };
  const payload = (fomcStatus) => ({
    schemaVersion: 'macro-calendar.v1',
    generatedAt: '2026-10-13T00:00:00Z',
    schedules: { 'us-cpi': ['2026-10-14', '2026-11-10'], 'us-fomc': ['2026-10-29', '2026-12-09', '2027-01-27'], 'us-fed-rate': ['2026-10-29', '2026-12-09', '2027-01-27'], 'us-ism-mfg': ['2026-11-03', '2026-12-01'] },
    events: [
      { calendarId: 'us-fomc', date: '2026-10-29', source: 'fed-official', sep: false },
      { calendarId: 'us-fomc', date: '2026-12-09', source: 'fed-official', sep: true },
      { calendarId: 'us-fomc', date: '2027-01-27', source: 'fed-official', sep: false },
      { calendarId: 'us-ism-mfg', date: '2026-11-03', source: 'ism-rule' },
      { calendarId: 'us-ism-mfg', date: '2026-12-01', source: 'ism-rule' },
    ],
    meta: { fomcStatus, fomcFetchedAt: '2026-10-13T00:00:00Z' },
  });
  const ok = mergeProducedMacroCalendar(manual, payload('ok'));
  check('P1737 fed-official FOMC dates replace the manual year (a moved meeting leaves no stale date)', JSON.stringify(ok.schedules['us-fomc']) === JSON.stringify(['2026-10-29', '2026-12-09', '2027-01-27']) && JSON.stringify(ok.schedules['us-fed-rate']) === JSON.stringify(ok.schedules['us-fomc']), JSON.stringify(ok.schedules['us-fomc']));
  check('P1737 SEP flags come only from fed-official events', ok.fomc.accepted === true && ok.fomc.sep['2026-12-09'] === true && ok.fomc.sep['2026-10-29'] === false);
  const stale = mergeProducedMacroCalendar(manual, payload('stale'));
  check('P1737 a stale FOMC calendar keeps the manual dates', JSON.stringify(stale.schedules['us-fomc']) === JSON.stringify(manual['us-fomc']) && stale.fomc.accepted === false && !stale.producedAt['us-fomc']);
  check('P1737 ISM rule dates replace the months they cover, keep the others', JSON.stringify(ok.schedules['us-ism-mfg']) === JSON.stringify(['2026-10-01', '2026-11-03', '2026-12-01']), JSON.stringify(ok.schedules['us-ism-mfg']));
  check('P1654/P1737 FRED rows still extend by union', JSON.stringify(ok.schedules['us-cpi']) === JSON.stringify(['2026-10-14', '2026-11-10']));
}

const announcedAt = Date.parse(data.meta?.officialReferencesCheckedAt || '');
const fileCheckedAt = Date.parse(officialReferences?.checkedAt || '');
check('P1736 data.json never announces an official-references check newer than the file', !officialReferences || !Number.isFinite(announcedAt) || !Number.isFinite(fileCheckedAt) || announcedAt <= fileCheckedAt,
  `${data.meta?.officialReferencesCheckedAt} > ${officialReferences?.checkedAt}`);
const announcementLag = officialReferences && (!Number.isFinite(announcedAt) || (Number.isFinite(fileCheckedAt) && announcedAt < fileCheckedAt));

// ── Report ──────────────────────────────────────────────────────────────────
const md = (iso) => iso || '—';
console.log(`Manual reference registry (today KST ${audit.today}):`);
console.log('| id | status | asOf | expires | where |');
for (const item of audit.items) console.log(`| ${item.id} | ${item.status} | ${md(item.asOf)} | ${md(item.expiresAt)} | ${item.where} |`);
const expired = audit.items.filter((item) => item.held);
const due = audit.items.filter((item) => item.status === 'due');
const digest = [...expired.map((item) => `${item.id}@${item.expiresAt}`), ...due.map((item) => `due:${item.id}@${item.expiresAt}`)].sort().join(',');
if (option('--json')) writeFileSync(option('--json'), JSON.stringify({ ...audit, digest }, null, 2));
if (option('--issue-body')) {
  const lines = [
    '<!-- aio-manual-reference-expiry -->',
    `<!-- aio-manual-reference-expiry-digest:${digest || 'none'} -->`,
    expired.length ? `## Expired manual references (${audit.today} KST)` : `## Manual references due for review (${audit.today} KST)`,
    '',
    'These hand-kept values passed their window. The screen already holds them as "기한 지남"; update the value (or let the producer artifact publish a verified one) and the next watchdog run closes this issue.',
    '',
    '| Item | Where | Checked | Expired after | Screen behaviour | Producer that supersedes it |',
    '|---|---|---|---|---|---|',
    ...expired.map((item) => `| ${item.label} (\`${item.id}\`) | \`${item.where}\` | ${md(item.asOf)} | ${md(item.expiresAt)} | ${item.screen} | ${item.producer ? `\`${item.producer}\`` : '—'} |`),
    '',
    due.length ? `Due for review soon: ${due.map((item) => `\`${item.id}\` (expires ${item.expiresAt})`).join(', ')}` : 'Nothing else is due for review.',
    '',
    'Generated by `node scripts/ci-manual-reference-expiry-check.mjs` (P1736).',
  ];
  writeFileSync(option('--issue-body'), lines.join('\n') + '\n');
}
if (args.includes('--github-output') && process.env.GITHUB_OUTPUT) {
  appendFileSync(process.env.GITHUB_OUTPUT, `expired=${expired.length ? 'true' : 'false'}\nexpired_count=${expired.length}\nalert=${expired.length || due.length ? 'true' : 'false'}\ndigest=${digest || 'none'}\n`);
}
if (expired.length) console.warn(`WARN P1736 expired manual references (held on screen as 기한 지남): ${expired.map((item) => `${item.id}(expired after ${item.expiresAt})`).join(', ')}`);
if (announcementLag) console.warn('WARN P1736 data.json meta.officialReferencesCheckedAt lags public-data/official-references.json by a run (the next refresh announces it)');
if (due.length) console.warn(`WARN P1736 due for review: ${due.map((item) => `${item.id}(expires ${item.expiresAt})`).join(', ')}`);
if (args.includes('--strict') && expired.length) errors.push(`P1736 --strict: ${expired.length} expired manual reference(s)`);

if (errors.length) {
  console.error('Manual reference expiry check failed:');
  errors.forEach((error) => console.error(` - ${error}`));
  process.exit(1);
}
console.log(`Manual reference expiry OK: ${audit.items.length} items, expired=${expired.length}, due=${due.length}.`);
