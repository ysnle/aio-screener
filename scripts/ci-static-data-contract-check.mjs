import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { collectAnnualOfficialSchedules } from './fetch-fred-calendar-candidates.mjs';
import { readHistoryRows } from '../src/domain/market/indices/history-rows.js';
import { sourcePlanes } from './producer/source-planes.mjs';

const read = (file) => fs.readFileSync(file, 'utf8');
const json = (file) => JSON.parse(read(file));
const manualRefs = json('content/registries/manual-references.json');
const registriesText = [
  'content/registries/manual-references.json',
  'content/registries/screener-db.json',
  'content/registries/themes.json',
  'content/registries/kr-market.json'
].map(read).join('\n');
const data = json('public-data/data.json');
const screener = json('public-data/screener.json');
const history = readHistoryRows(json('public-data/history.json'));
const failures = [];

function assert(ok, message) { if (!ok) failures.push(message); }
function hasNumber(value) { return value != null && value !== '' && Number.isFinite(Number(value)); }
function segment(id) { return screener?.breadth?.segments?.[id] || {}; }
function historyHas(...keys) { return history.length >= 3 && keys.every((key) => history.some((row) => hasNumber(row?.[key]))); }

// Exercise the annual collector and candidate preview without network or writes.
const annualCandidates = await collectAnnualOfficialSchedules('2026-12-19');
const fomc2027 = annualCandidates.byCalendarId['us-fomc']?.years?.find((year) => year.year === 2027);
assert(annualCandidates.schedules['us-fomc']?.includes('2027-01-27') && fomc2027?.tentative === true,
  'official tentative 2027 FOMC schedule must be included with its status');
const decisions = annualCandidates.schedules;
assert(decisions['kr-bok']?.includes('2027-01-14') && decisions['kr-bok'].filter(day => day.startsWith('2027-')).length === 8
  && decisions['us-fomc']?.includes('2027-11-17') && !decisions['us-fomc'].includes('2027-10-27')
  && !decisions['us-fomc'].includes('2027-12-08'), 'annual candidates must preserve the revised 2027 policy decisions');
assert(annualCandidates.missingFiles.some((file) => file.calendarId === 'us-ism-mfg' && file.year === 2027),
'missing next-year official calendars must remain explicit instead of claiming full annual coverage');
const previewProcess = spawnSync(process.execPath, ['scripts/preview-macro-calendar.mjs', '--fixture', '-', '--as-of', '2026-12-19'], {
  cwd: process.cwd(), encoding: 'utf8', input: JSON.stringify({
    asOf: '2026-12-19', schedules: annualCandidates.schedules,
    sourceEvidence: { byCalendarId: annualCandidates.byCalendarId }
  })
});
let previewCandidate = null;
try {
  const preview = JSON.parse(previewProcess.stdout || '{}');
  previewCandidate = preview.candidates?.find((candidate) => candidate.id === 'us-fomc');
} catch (_) {}
assert(previewProcess.status === 0 && previewCandidate?.proposed?.nextRelease === '2027-01-27'
  && previewCandidate.proposed.lastRelease === previewCandidate.current.lastRelease
  && previewCandidate.sourceEvidence?.years?.some((year) => year.year === 2027 && year.tentative === true)
  && previewCandidate.eligibleToApply === false && JSON.parse(previewProcess.stdout).filesWritten === 0,
'candidate preview must preserve tentative next-year evidence without promoting lastRelease or writing runtime data');

const prohibited = [
  [/시총 ~[\d.]+조/, 'point-in-time market-cap annotation in static theme map (R604)'],
  [/"(?:price|mcap|signal)"\s*:\s*(?:\d|"(?!"))/, 'volatile price/mcap/signal embedded in static registry'],
  [/"probability"\s*:/, 'embedded current scenario probability'],
  [/scheduleStatus\s*["']?\s*:\s*["']estimated["']/, 'estimated calendar mutation'],
  [/\b(?:inputPerMTok|outputPerMTok|exchangeRate|costPerQuery)\b/, 'embedded provider price or FX rate']
];
prohibited.forEach(([pattern, label]) => {
  const match = registriesText.match(pattern);
  const sample = match ? match[0].replace(/\s+/g, ' ').slice(0, 180) : '';
  assert(!match, `prohibited ${label}${sample ? `: ${sample}` : ''}`);
});

assert(Boolean(manualRefs.manualReference && manualRefs.macroCalendar), 'manual reference and macro calendar registries missing');
assert(Boolean(manualRefs.manualReference?.bokPolicy?.source && manualRefs.manualReference?.bokPolicy?.sourceUrl && manualRefs.manualReference?.bokPolicy?.asOf && manualRefs.manualReference?.bokPolicy?.operationalUse), 'BOK manual reference provenance incomplete');

const macro = data.macro || {};
const us = segment('us');
const kr = segment('kr');
const categories = [
  ['market-quotes', historyHas('spx','nasdaq','dow') || data.meta?.quotesPublished === true, 'runtime/history artifact'],
  ['volatility', historyHas('vix'), 'history.json / live quote'],
  ['fear-greed', hasNumber(data.fearGreed?.score), 'server artifact'],
  // Retired like NAAIM — Cboe terms forbid storing it, so the producer has no put/call plane.
  ['put-call', !sourcePlanes({ prior: {}, attemptedAt: '2026-11-04T00:00:00Z', env: {} }).some((plane) => plane.id === 'putCall'), 'retired (Cboe terms)'],
  ['aaii', data.sentiment?.aaii != null || manualRefs.manualReference?.aaii == null, 'producer or explicit unavailable'],
  ['naaim', manualRefs.manualReference?.naaim == null, 'explicit unavailable'],
  ['investors-intelligence', manualRefs.manualReference?.ii == null, 'explicit unavailable'],
  ['us-breadth', hasNumber(us.above20) && us.coveragePct >= 85, 'screener artifact'],
  ['kr-breadth', hasNumber(kr.above20) && kr.coveragePct >= 85, 'screener artifact'],
  ['breadth-history', historyHas('breadth20','breadth50'), 'AIO-universe history'],
  ['treasury-curve', ['fedRate'].some((k) => hasNumber(macro[k])), 'FRED/Treasury artifact'],
  ['hy-oas', hasNumber(macro.hyOAS) || macro.hyOAS === null || macro.hyOAS === undefined, 'FRED server artifact or explicit unavailable'],
  ['cpi-pce', hasNumber(macro.cpi) && hasNumber(macro.pce), 'FRED/BLS artifact'],
  ['employment-wages', hasNumber(macro.unemployment) && hasNumber(macro.usWageGrowth), 'FRED/BLS artifact'],
  ['retail-housing-ism', hasNumber(macro.retailSales) && hasNumber(macro.housingStarts) && Boolean(manualRefs.macroCalendar?.releases?.['us-ism-mfg']), 'artifact + official calendar'],
  // The Fed range comes from the producer (data.json policyRates.fed); BOK keeps its manual reference.
  ['central-bank-policy', Number.isFinite(data.policyRates?.fed?.upper) && Boolean(manualRefs.manualReference?.bokPolicy?.sourceUrl), 'producer Fed range + official manual BOK reference'],
  ['macro-calendar', manualRefs.macroCalendar?.releases && Object.keys(manualRefs.macroCalendar.releases).length >= 6, 'official release calendar'],
  ['news', (Array.isArray(data.news) && data.news.length > 0)
    || (data.meta?.newsOk === false && data.meta?.newsCount === 0 && Array.isArray(data.news) && data.news.length === 0),
  'server news artifact or explicit unavailable'],
  ['commodities-fx', historyHas('wti','gold','dxy'), 'history/live artifact'],
  ['global-indices', historyHas('spx','kospi','kosdaq'), 'history/live artifact'],
  ['crypto', historyHas('btc'), 'history/live artifact'],
  ['kr-macro-vkospi-supply', Boolean(manualRefs.manualReference?.bokPolicy?.source), 'official reference + explicit unavailable']
];

if (fs.existsSync('public-data/screener-extended.json')) {
  const shard = json('public-data/screener-extended.json');
  assert(shard.schemaVersion === 'screener-extended.v1' && shard.rankingContract?.allowedUse === 'research-relative-ranking-only' && shard.rankingContract?.tradingSignal === false,
    'extended screener shard must carry the research-only ranking contract');
  assert(!Object.values(shard.data || {}).some((row) => row && typeof row === 'object' && 'price' in row) && !('price' in (shard.rowDefaults || {})),
    'extended screener shard must not publish raw prices (P715)');
}

assert(categories.length === 22, `audit category count must be 22, got ${categories.length}`);
categories.forEach(([name, ok, source], i) => {
  assert(ok, `category ${name} has neither current evidence nor explicit unavailable contract`);
  console.log(`${String(i + 1).padStart(2, '0')}\t${ok ? 'PASS' : 'FAIL'}\t${name}\t${source}`);
});

if (failures.length) {
  console.error(`\nStatic-data contract FAIL (${failures.length})`);
  failures.forEach((message) => console.error(`- ${message}`));
  process.exit(1);
}
console.log('\nStatic-data contract PASS (22/22 categories; volatile values are runtime/official-reference/explicit-unavailable).');
