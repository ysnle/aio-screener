import fs from 'node:fs';
import { workflowPublishes } from './lib/data-publish-sets.mjs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { repoRoot as root, readJson } from './lib/repo-fs.mjs';
import { createMarketSnapshot, TIER_0_INSTRUMENTS, validateInstrumentRegistry, validateMarketSnapshot, tier0Coverage } from '../src/data/contracts/market-snapshot.js';
import { createMarketSnapshotLoader } from '../src/data/market-snapshot-loader.js';
import { buildMarketSnapshot, completedClosesFrom, deriveMarketSession } from './build-market-snapshot.mjs';
import { isLatestUsRegularClose } from '../src/ai/time/market-session.js';
import { sweepMarketSessions } from './lib/market-session-sweep.mjs';

const fail = (message) => { throw new Error(`[market-snapshot-contract] ${message}`); };

for (const absent of [null, undefined, '', false]) {
  const quote = createMarketSnapshot({ quotes: [{ symbol: '^GSPC', price: 100, previousClose: absent, delayedByMs: absent }] }).quotes[0];
  if (quote.changeBasis !== 'unknown' || quote.delayedByMs !== null) fail('missing baseline/delay was promoted to observed evidence');
}
const zeroDelay = createMarketSnapshot({ quotes: [{ symbol: '^GSPC', price: 100, previousClose: 99, delayedByMs: 0 }] }).quotes[0];
if (zeroDelay.changeBasis !== 'provider-previous-value' || zeroDelay.delayedByMs !== 0) fail('observed baseline/explicit zero delay was lost');

const published = readJson('public-data/market-snapshot.json');
const validation = validateMarketSnapshot(published);
if (!validation.ok) fail(`published artifact invalid: ${validation.errors.join(',')}`);
if (published.status !== 'published') fail(`published artifact is ${published.status}`);
const coverage = tier0Coverage(published.quotes);
if (coverage.observed !== coverage.required) fail(`Tier 0 coverage ${coverage.observed}/${coverage.required}`);
if (published.coverage?.tier0Observed !== coverage.observed) fail('coverage sidecar does not match quote rows');
if (published.quotes.length !== TIER_0_INSTRUMENTS.length) fail('bounded artifact must contain exactly the Tier 0 allowlist');
if (published.quotes.some((quote) => !quote.session || quote.session === 'UNKNOWN')) fail('published artifact contains unknown market session');

const sessionFixtures = [
  ['^GSPC', '2026-07-28T22:00:00.000Z', '2026-07-28T22:05:00.000Z', 'MARKET_CLOSED'],
  ['^GSPC', '2026-07-31T20:00:00.000Z', '2026-08-01T05:53:00.000Z', 'MARKET_CLOSED'],
  ['^GSPC', '2026-07-31T20:00:00.000Z', '2026-08-01T05:53:00.000Z', 'MARKET_CLOSED', 'REGULAR'],
  ['^KS11', '2026-07-28T01:55:00.000Z', '2026-07-28T02:00:00.000Z', 'CURRENT_SESSION'],
  ['KRW=X', '2026-07-28T01:59:00.000Z', '2026-07-28T02:00:00.000Z', 'CURRENT_SESSION'],
  ['BTC-USD', '2026-07-28T01:00:00.000Z', '2026-07-28T03:00:00.000Z', 'DELAYED_IN_SESSION'],
  ['BTC-USD', '2026-07-28T04:00:01.000Z', '2026-07-28T03:00:00.000Z', 'SOURCE_UNAVAILABLE'],
  // A ^VIX global-trading-hours print (03:46 ET) is not the completed close; the 16:15 ET close still is.
  ['^VIX', '2026-10-13T07:46:31.000Z', '2026-10-13T08:01:37.000Z', 'AFTER_HOURS', 'REGULAR'],
  ['^VIX', '2026-10-12T20:15:00.000Z', '2026-10-13T08:01:37.000Z', 'MARKET_CLOSED', 'REGULAR'],
  // A ^TNX pre-open print (09:05 ET) is not the completed close; the 14:59 ET close still is.
  ['^TNX', '2026-10-13T13:05:25.000Z', '2026-10-13T13:20:35.555Z', 'AFTER_HOURS'],
  ['^TNX', '2026-10-09T18:59:00.000Z', '2026-10-09T21:00:00.000Z', 'MARKET_CLOSED'],
  // v59.49 (refresh-data 10-30 13:36Z): Yahoo stamps the ^RUT close 16:30 ET; once the next session opens it is the
  // previous completed close, not an after-hours print (a cash index has no extended hours). ^VIX GTH still is.
  ['^RUT', '2026-10-29T20:30:05.000Z', '2026-10-30T13:37:00.000Z', 'PREVIOUS_CLOSE_EXPECTED', 'REGULAR'],
  ['^GSPC', '2026-10-29T20:47:43.000Z', '2026-10-30T13:37:00.000Z', 'PREVIOUS_CLOSE_EXPECTED', 'REGULAR'],
  ['^VIX', '2026-10-29T20:45:00.000Z', '2026-10-30T13:37:00.000Z', 'AFTER_HOURS', 'REGULAR'],
  // v58.74 (refresh-data 10/23 23:50Z): FX and CME futures are closed for the week after 17:00 ET Friday.
  ['KRW=X', '2026-10-23T22:59:00.000Z', '2026-10-23T23:50:00.000Z', 'MARKET_CLOSED', 'REGULAR'],
  ['CL=F', '2026-10-23T20:59:58.000Z', '2026-10-23T23:50:00.000Z', 'MARKET_CLOSED', 'REGULAR'],
  ['KRW=X', '2026-10-23T19:55:00.000Z', '2026-10-23T20:00:00.000Z', 'CURRENT_SESSION', 'REGULAR'],
  // v59.49 (refresh-data 10-25 21:20-23:50Z): a Sunday print after the 17:00 ET reopen is the new week's session; a
  // Friday print read on Sunday, or a Saturday read, is still the closed week.
  ['KRW=X', '2026-10-25T21:19:00.000Z', '2026-10-25T21:20:42.000Z', 'CURRENT_SESSION', 'REGULAR'],
  ['CL=F', '2026-10-25T22:19:00.000Z', '2026-10-25T22:20:45.000Z', 'CURRENT_SESSION', 'REGULAR'],
  ['CL=F', '2026-10-23T20:59:58.000Z', '2026-10-25T21:20:45.000Z', 'MARKET_CLOSED', 'REGULAR'],
  ['KRW=X', '2026-10-24T10:00:00.000Z', '2026-10-24T12:00:00.000Z', 'MARKET_CLOSED', 'REGULAR'],
  // US exchange holiday (Christmas Day 2026-12-25) & half-day early close (Christmas Eve 2026-12-24 13:45 ET):
  // CME/ICE futures & DXY hold the 12/24 early close as MARKET_CLOSED, stay CURRENT_SESSION on reopen prints,
  // and still fail closed as STALE_UNEXPECTED when older than CLOSED_VENUE_MAX_AGE_MS.
  ['DX-Y.NYB', '2026-12-24T18:44:59.000Z', '2026-12-24T21:50:00.000Z', 'MARKET_CLOSED', 'REGULAR'],
  ['CL=F', '2026-12-24T18:44:59.000Z', '2026-12-25T05:50:00.000Z', 'MARKET_CLOSED', 'REGULAR'],
  ['GC=F', '2026-12-24T18:44:59.000Z', '2026-12-25T05:50:00.000Z', 'MARKET_CLOSED', 'REGULAR'],
  ['DX-Y.NYB', '2026-12-24T18:44:59.000Z', '2026-12-25T05:50:00.000Z', 'MARKET_CLOSED', 'REGULAR'],
  ['CL=F', '2026-11-26T23:18:00.000Z', '2026-11-26T23:20:00.000Z', 'CURRENT_SESSION', 'REGULAR'],
  ['CL=F', '2026-12-20T18:44:59.000Z', '2026-12-25T05:50:00.000Z', 'STALE_UNEXPECTED', 'REGULAR']
];
for (const [instrumentId, observedAt, now, expected, providerSession] of sessionFixtures) {
  const actual = deriveMarketSession({ instrumentId, observedAt, providerSession, now: Date.parse(now) });
  if (actual !== expected) fail(`${instrumentId} session fixture expected ${expected}, got ${actual}`);
}
// FX and CME futures, two weeks (one with the 11-01 DST change) every 10 minutes; each print a provider holds must land
// in the completed-close or in-session set the weekly schedule gives it (scripts/lib/market-session-sweep.mjs). HEAD
// before v59.49 failed on the Sunday reopen. The cash indices (RUT's 16:30 stamp, Monday 09:30-09:45 ET) are swept
// against the exchange calendars in ci-market-session-model-check.mjs.
{
  const sweep = sweepMarketSessions(deriveMarketSession);
  if (sweep.checked < 7500 || sweep.mismatches.length) fail(`market-session sweep: ${sweep.mismatches.length}/${sweep.checked} prints classified outside the schedule: ${JSON.stringify(sweep.mismatches.slice(0, 4))}`);
}

const attemptedAt = '2026-07-18T00:00:00.000Z';
// R447/P1045/P1302, QA-MARKET-CALENDAR/QA-DATA-46: a previous close is current
// only through a registered exchange calendar, including its exact year and close.
const closeFixtures = [
  ['^GSPC', '2026-09-04T20:00:00Z', '2026-09-07T01:30:00Z', true],
  ['^GSPC', '2026-09-04T20:00:00Z', '2026-09-07T16:00:00Z', true],
  ['^GSPC', '2026-09-04T20:00:00Z', '2026-09-08T13:29:00Z', true],
  ['^GSPC', '2026-09-04T20:00:00Z', '2026-09-08T13:30:00Z', false],
  ['^GSPC', '2026-09-03T20:00:00Z', '2026-09-07T16:00:00Z', false],
  ['^GSPC', '2026-09-04T14:00:00Z', '2026-09-07T16:00:00Z', false],
  ['^TNX', '2026-09-04T18:59:54Z', '2026-09-07T16:00:00Z', true],
  ['^GSPC', '2026-11-27T18:00:00Z', '2026-11-29T16:00:00Z', true],
  ['^GSPC', '2026-11-27T16:00:00Z', '2026-11-29T16:00:00Z', false],
  ['^GSPC', '2026-03-06T21:00:00Z', '2026-03-09T13:29:00Z', true],
  ['^GSPC', '2026-03-06T21:00:00Z', '2026-03-09T13:30:00Z', false],
  ['^GSPC', '2027-11-26T18:00:00Z', '2027-11-28T22:00:00Z', true],
  ['^GSPC', '2027-11-26T17:54:00Z', '2027-11-28T22:00:00Z', false],
  ['^GSPC', '2026-12-31T21:00:00Z', '2027-01-02T12:00:00Z', true],
  ['^GSPC', '2027-12-31T21:00:00Z', '2028-01-03T21:00:00Z', false],
  ['BTC-USD', '2026-09-04T20:00:00Z', '2026-09-07T16:00:00Z', false],
  ['^KS11', '2026-09-04T06:30:00Z', '2026-09-07T16:00:00Z', false],
  ['^GSPC', '2026-09-08T20:00:00Z', '2026-09-07T16:00:00Z', false]
];
for (const [instrumentId, observedAt, asOf, expected] of closeFixtures) {
  const now = Date.parse(asOf);
  if (isLatestUsRegularClose({ instrumentId, observedAt, now }) !== expected) fail(`calendar close fixture: ${instrumentId} ${observedAt} at ${asOf}`);
  if (expected) {
    const result = buildMarketSnapshot({ quotes: [{ symbol: instrumentId, value: 100, observedAt, marketState: 'REGULAR' }], now, attemptedAt: asOf });
    const row = result.snapshot.quotes[0];
    if (row?.quality !== 'CLOSED_CURRENT' || row?.session !== 'MARKET_CLOSED') fail('latest completed close did not survive producer quality gate');
  }
}
const fixtureQuotes = TIER_0_INSTRUMENTS.map((instrument, index) => ({
  symbol: instrument.instrumentId,
  regularMarketPrice: index + 100,
  regularMarketChangePercent: index / 10,
  regularMarketPreviousClose: index + 99,
  observedAt: attemptedAt,
  fetchedAt: attemptedAt,
  marketSession: 'CLOSED',
  _source: 'fixture',
  sourceTier: index === 0 ? 'public-api-plan' : 'public-information-service'
}));
const fixture = buildMarketSnapshot({ quotes: fixtureQuotes, attemptedAt, source: 'fixture', now: Date.parse(attemptedAt) });
if (!fixture.complete || !validateMarketSnapshot(fixture.snapshot).ok) fail('complete fixture did not publish');
if (fixture.snapshot.quotes[0].sourceKind !== 'public-api-plan') fail('provider source kind was overwritten by the snapshot builder');
if (fixture.snapshot.quotes.some((row) => row.valueBasis !== 'provider-current-value')) fail('current quote value was mislabeled as its previous-value change basis');
{
  // The Seoul morning of 11/26: KOSPI trades at 09:31 KST and the provider has no previous close yet.
  const at = '2026-11-26T00:51:00.000Z';
  const liveKospi = { symbol: '^KS11', regularMarketPrice: 4804.38, regularMarketPreviousClose: null, regularMarketChangePercent: null, observedAt: '2026-11-26T00:31:00.000Z', fetchedAt: at, marketState: 'REGULAR' };
  const history = [{ date: '2026-11-24', kospi: 5006.03, fieldMeta: { kospi: { sessionDate: '2026-11-24' } } }, { date: '2026-11-25', kospi: 4697.51, fieldMeta: { kospi: { sessionDate: '2026-11-25' } } }];
  const rowOf = (completedCloses) => buildMarketSnapshot({ quotes: [liveKospi], attemptedAt: at, source: 'fixture', now: Date.parse(at), completedCloses }).snapshot.quotes.find((row) => row.instrumentId === '^KS11');
  const filled = rowOf(completedClosesFrom(history));
  if (filled?.previousValue !== 4697.51 || !(Math.abs(filled.changePct - (4804.38 / 4697.51 - 1) * 100) < 1e-9) || filled.changeBasis !== 'completed-daily-close') fail(`v60.58 a live Seoul index without a provider previous close takes the published completed close of the session before: ${JSON.stringify(filled)}`);
  const gap = rowOf(completedClosesFrom(history.slice(0, 1)));
  if (gap?.previousValue !== null || gap.changePct !== null) fail(`v60.58 a completed close that is not the session right before stays unused: ${JSON.stringify(gap)}`);
  const none = rowOf(null);
  if (none?.previousValue !== null || none.changePct !== null) fail('v60.58 without a completed close the change stays missing');
  // Tokyo 11/26 10:06 JST: the provider's 11/25 daily bar had no close yet and quotes.mjs stood in the last hourly close
  // (57117.11), not the 57011.62 close. An hourly stand-in is not a previous close; an index history records is filled
  // from its completed close, the same rule for every venue it holds (here the S&P 500 at the US open).
  const nikkei = { symbol: '^N225', regularMarketPrice: 57997.61, regularMarketPreviousClose: 57117.109375, chartPreviousClose: 57117.109375, regularMarketChangePercent: 1.5416, previousCloseApproximate: true, observedAt: '2026-11-26T01:06:00.000Z', fetchedAt: '2026-11-26T01:21:02.779Z', marketState: 'REGULAR' };
  const tokyo = buildMarketSnapshot({ quotes: [nikkei], attemptedAt: '2026-11-26T01:21:02.779Z', source: 'fixture', now: Date.parse('2026-11-26T01:21:02.779Z') }).snapshot.evidenceQuotes.find((row) => row.instrumentId === '^N225');
  if (!tokyo || (tokyo.previousValue !== null || tokyo.changePct !== null)) fail(`v60.59 an hourly stand-in for the previous close is not published as the previous value: ${JSON.stringify(tokyo)}`);
  const precise = buildMarketSnapshot({ quotes: [{ ...nikkei, previousCloseApproximate: false, regularMarketPreviousClose: 57011.62, chartPreviousClose: 57011.62, regularMarketChangePercent: (57997.61 / 57011.62 - 1) * 100 }], attemptedAt: '2026-11-26T01:21:02.779Z', source: 'fixture', now: Date.parse('2026-11-26T01:21:02.779Z') }).snapshot.evidenceQuotes.find((row) => row.instrumentId === '^N225');
  if (!precise || precise.previousValue !== 57011.62) fail(`v60.59 the provider's daily previous close stays the previous value: ${JSON.stringify(precise)}`);
  const usAt = '2026-11-25T15:00:00.000Z';
  const spxLive = { symbol: '^GSPC', regularMarketPrice: 6700, regularMarketPreviousClose: 6650.5, regularMarketChangePercent: 0.74, previousCloseApproximate: true, observedAt: '2026-11-25T14:59:00.000Z', fetchedAt: usAt, marketState: 'REGULAR' };
  const spxRow = buildMarketSnapshot({ quotes: [spxLive], attemptedAt: usAt, source: 'fixture', now: Date.parse(usAt), completedCloses: completedClosesFrom([{ date: '2026-11-24', spx: 6640.25, fieldMeta: { spx: { sessionDate: '2026-11-24' } } }]) }).snapshot.quotes.find((row) => row.instrumentId === '^GSPC');
  if (spxRow?.previousValue !== 6640.25 || spxRow.changeBasis !== 'completed-daily-close') fail(`v60.59 a US index's hourly stand-in gives way to the published completed close of the session before: ${JSON.stringify(spxRow)}`);
}
const incomplete = buildMarketSnapshot({ quotes: fixtureQuotes.slice(1), attemptedAt, source: 'fixture', now: Date.parse(attemptedAt) });
if (incomplete.complete || incomplete.snapshot.status !== 'failed') fail('incomplete fixture was not fail-closed');
const staleAttemptedAt = '2026-07-28T12:00:00.000Z';
const stale = buildMarketSnapshot({ quotes: fixtureQuotes, attemptedAt: staleAttemptedAt, source: 'fixture', now: Date.parse(staleAttemptedAt) });
if (stale.complete || stale.snapshot.status !== 'failed' || !stale.snapshot.quotes.every((row) => row.quality === 'STALE')) fail('stale Tier-0 rows were promoted by a fresh build timestamp');
if (!stale.snapshot.errors.some((error) => error.startsWith('tier0_quality:'))) fail('stale publish failure omitted row-level quality evidence');
const futureObservedAt = '2026-07-18T01:00:01.000Z';
const futureQuotes = fixtureQuotes.map((row) => ({ ...row, observedAt: futureObservedAt, fetchedAt: attemptedAt }));
const future = buildMarketSnapshot({ quotes: futureQuotes, attemptedAt, source: 'fixture', now: Date.parse(attemptedAt) });
if (future.complete || !future.snapshot.quotes.every((row) => row.quality === 'QUARANTINED' && row.session === 'SOURCE_UNAVAILABLE')) fail('future Tier-0 observations were not quarantined');
const missingObservation = buildMarketSnapshot({ quotes: fixtureQuotes.map((row, index) => index === 0 ? { ...row, observedAt: null } : row), attemptedAt, source: 'fixture', now: Date.parse(attemptedAt) });
if (missingObservation.complete || missingObservation.coverage.observed !== TIER_0_INSTRUMENTS.length - 1) fail('missing observation time did not fail closed as incomplete coverage');

// Publishing is accepted from the MEASURED required set, not the
// payload's self-reported coverage. Each tamper must be rejected, a duplicate can
// never round up declared coverage, and optional Tier-1 gaps must not become a
// Tier-0 failure.
const tamperBase = readJson('public-data/market-snapshot.json');
const tamperCase = (label, mutate, expectedError) => {
  const candidate = JSON.parse(JSON.stringify(tamperBase));
  mutate(candidate);
  const result = validateMarketSnapshot(createMarketSnapshot(candidate));
  if (result.ok) fail(`W03-A tamper "${label}" was accepted`);
  if (expectedError && !result.errors.some((error) => error.includes(expectedError))) fail(`W03-A tamper "${label}" lacked ${expectedError}: ${result.errors.join(',')}`);
};
tamperCase('quotes removed', (candidate) => { candidate.quotes = []; }, 'published_coverage_below_100_percent');
tamperCase('first instrument removed', (candidate) => { candidate.quotes = candidate.quotes.slice(1); }, 'published_tier0_missing');
tamperCase('unit changed', (candidate) => { candidate.quotes[0].unit = 'WRONG_UNIT'; }, 'published_unit_mismatch');
tamperCase('duplicate instrument', (candidate) => { candidate.quotes[1] = { ...candidate.quotes[0] }; }, 'published_tier0_duplicate');
tamperCase('unknown instrument', (candidate) => { candidate.quotes[0].instrumentId = 'NOT-IN-REGISTRY'; }, 'published_instrument_unknown');
tamperCase('declared over ship', (candidate) => { candidate.coverage = { ...candidate.coverage, required: 17, tier0Required: 17 }; }, 'published_declared_coverage_mismatch');
// Metric identity is part of the registry contract. Instrument,
// unit, and value can all look plausible while the quote names a different
// metric entirely, so the validator must reject the mismatch instead of
// letting normalizeQuote's registry fallback hide it — and a swapped pair can
// never count as coverage.
tamperCase('R24-02/P1178 metricId changed to a foreign metric', (candidate) => { candidate.quotes[0].metricId = 'wrong.metric.id'; }, 'quote_metric_mismatch');
tamperCase('R24-02/P1178 metricId removed', (candidate) => { delete candidate.quotes[0].metricId; }, 'quote_metric_id_registry_derived');
{
  const candidate = JSON.parse(JSON.stringify(tamperBase));
  const firstMetric = candidate.quotes[0].metricId;
  const secondMetric = candidate.quotes[1].metricId;
  candidate.quotes[0].metricId = secondMetric;
  candidate.quotes[1].metricId = firstMetric;
  const result = validateMarketSnapshot(createMarketSnapshot(candidate));
  if (result.ok) fail('R24-02/P1178 swapped metricIds were accepted');
  if (result.audit.metricMismatches.length !== 2) fail(`R24-02/P1178 swapped metricIds produced ${result.audit.metricMismatches.length} mismatches, expected 2`);
  if (result.audit.measured.observed !== TIER_0_INSTRUMENTS.length - 2) fail('R24-02/P1178 a swapped metric still counted toward coverage');
}
{
  // Positive control: a quote that legitimately omits metricId round-trips the
  // registry value with an explicit derivation marker, and non-published
  // snapshots tolerate it — only a published identity may not be derived.
  const derived = createMarketSnapshot({ status: 'unavailable', quotes: [{ symbol: '^GSPC', price: 100, observedAt: attemptedAt, fetchedAt: attemptedAt }] }).quotes[0];
  if (derived.metricId !== 'market.index.spx' || derived.metricIdBasis !== 'registry-derived') fail(`R24-02/P1178 registry round-trip broken: ${derived.metricId}/${derived.metricIdBasis}`);
  const supplied = createMarketSnapshot({ quotes: [{ symbol: '^GSPC', metricId: 'market.index.spx', price: 100 }] }).quotes[0];
  if (supplied.metricIdBasis !== 'supplied') fail('R24-02/P1178 a supplied metricId was not recorded as supplied');
  const publishedDerived = JSON.parse(JSON.stringify(tamperBase));
  delete publishedDerived.quotes[0].metricId;
  const result = validateMarketSnapshot(createMarketSnapshot(publishedDerived));
  if (result.ok || !result.errors.some((error) => error.startsWith('quote_metric_id_registry_derived:'))) {
    fail(`R24-02/P1178 a published quote with derived metric identity was not isolated: ${result.errors.join(',')}`);
  }
}
{
  const candidate = JSON.parse(JSON.stringify(tamperBase));
  candidate.quotes[1] = { ...candidate.quotes[0], evidenceId: 'duplicate:two' };
  const audit = validateMarketSnapshot(createMarketSnapshot(candidate)).audit;
  if (audit.measured.observed !== TIER_0_INSTRUMENTS.length - 2 || !audit.duplicates.includes(candidate.quotes[0].instrumentId)) fail('W03-A: a duplicate instrument was counted as distinct coverage');
}
{
  const candidate = JSON.parse(JSON.stringify(tamperBase));
  candidate.coverage = { ...candidate.coverage, tier1Required: 4, tier1Observed: 1 };
  const result = validateMarketSnapshot(createMarketSnapshot(candidate));
  if (!result.ok || result.audit.tier1.complete !== false || result.audit.declaredMatchesMeasured !== true) fail(`W03-A: an optional Tier-1 gap was folded into Tier-0 acceptance: ${JSON.stringify(result)}`);
}
// The quote identity tuple is (instrumentId, metricId, unit, valueKind)
// and the source fields are evidence claims, not cosmetic labels. Normalization used to
// fill 'unknown'/'provider' defaults for a missing source/sourceKind — which made the
// existence loop vacuous — and the registry itself was never validated, so a duplicated
// or malformed 정본 row silently weakened every comparison made against it.
tamperCase('P1183 source removed', (candidate) => { delete candidate.quotes[0].source; }, 'quote_source_missing');
tamperCase('P1183 sourceKind removed', (candidate) => { delete candidate.quotes[0].sourceKind; }, 'quote_sourceKind_missing');
tamperCase('P1183 invented sourceKind', (candidate) => { candidate.quotes[0].sourceKind = 'invented-provider-tier'; }, 'quote_source_kind_unrecognized');
tamperCase('P1183 valueKind contradicts the registry', (candidate) => { candidate.quotes[0].valueKind = 'rate'; }, 'quote_value_kind_mismatch');
{
  const candidate = JSON.parse(JSON.stringify(tamperBase));
  candidate.quotes[0].valueKind = 'price';
  const result = validateMarketSnapshot(createMarketSnapshot(candidate));
  if (result.audit.valueKindMismatches.length !== 1) fail(`P1183 a foreign valueKind produced ${result.audit.valueKindMismatches.length} mismatches, expected 1`);
  if (result.audit.measured.observed !== TIER_0_INSTRUMENTS.length - 1) fail('P1183 a foreign valueKind still counted toward coverage');
}
{
  // Positive controls: artifacts predating valueKind keep counting (kind derived from
  // the registry), a supplied kind is recorded as supplied, and a missing source is
  // left missing instead of being promoted to 'unknown'/'provider'.
  const derived = createMarketSnapshot({ status: 'unavailable', quotes: [{ symbol: '^GSPC', price: 100, observedAt: attemptedAt, fetchedAt: attemptedAt }] }).quotes[0];
  if (derived.valueKind !== 'index' || derived.valueKindBasis !== 'registry-derived') fail(`P1183 valueKind round-trip broken: ${derived.valueKind}/${derived.valueKindBasis}`);
  const supplied = createMarketSnapshot({ quotes: [{ symbol: '^GSPC', valueKind: 'index', price: 100 }] }).quotes[0];
  if (supplied.valueKindBasis !== 'supplied') fail('P1183 a supplied valueKind was not recorded as supplied');
  const stripped = published.quotes.map(({ valueKind, ...row }) => row);
  const strippedCoverage = tier0Coverage(stripped);
  if (strippedCoverage.observed !== strippedCoverage.required) fail('P1183 a pre-valueKind artifact was excluded from coverage instead of deriving the kind from the registry');
  if (derived.source !== '' || derived.sourceKind !== '') fail(`P1183 a missing source was promoted to a value: ${derived.source}/${derived.sourceKind}`);
}
{
  // The registry validates itself first. A duplicated metric or an undeclared
  // valueKind in the 정본 cannot be laundered by quotes that match it.
  if (!validateInstrumentRegistry(TIER_0_INSTRUMENTS).ok) fail('P1183 the shipped Tier-0 registry does not validate');
  const duplicateMetric = TIER_0_INSTRUMENTS.map((row, index) => index === 1 ? { ...row, metricId: TIER_0_INSTRUMENTS[0].metricId } : row);
  const malformedMetric = TIER_0_INSTRUMENTS.map((row, index) => index === 0 ? { ...row, metricId: 'Market.Index.SPX' } : row);
  const badKind = TIER_0_INSTRUMENTS.map((row, index) => index === 0 ? { ...row, valueKind: 'banana' } : row);
  const duplicateInstrument = [...TIER_0_INSTRUMENTS.slice(0, TIER_0_INSTRUMENTS.length - 1), { ...TIER_0_INSTRUMENTS[0] }];
  for (const [label, instruments, expected] of [
    ['duplicate metricId', duplicateMetric, 'registry_metric_duplicate'],
    ['malformed metricId', malformedMetric, 'registry_metric_id_malformed'],
    ['undeclared valueKind', badKind, 'registry_value_kind_invalid'],
    ['duplicate instrumentId', duplicateInstrument, 'registry_instrument_duplicate']
  ]) {
    const result = validateMarketSnapshot(createMarketSnapshot(tamperBase), { instruments });
    if (result.ok || !result.errors.some((error) => error.startsWith('registry_invalid:') && error.includes(expected))) {
      fail(`P1183 a corrupted registry (${label}) was accepted: ${result.errors.join(',')}`);
    }
  }
}
// The loader must accept the published artifact and refuse a tampered one, so a
// bad payload can never replace the consumer's last-good snapshot.
{
  const responseFor = (payload) => ({ requestJson: async () => ({ ok: true, data: payload }) });
  const good = await createMarketSnapshotLoader({ httpClient: responseFor(readJson('public-data/market-snapshot.json')) }).load();
  if (!good.ok) fail('W03-A: the loader rejected the published artifact');
  const badPayload = JSON.parse(JSON.stringify(tamperBase));
  badPayload.quotes[0].unit = 'WRONG_UNIT';
  const bad = await createMarketSnapshotLoader({ httpClient: responseFor(badPayload) }).load();
  if (bad.ok || !String(bad.error).includes('published_unit_mismatch')) fail(`W03-A: the loader accepted a tampered artifact: ${JSON.stringify(bad)}`);
  const badMetricPayload = JSON.parse(JSON.stringify(tamperBase));
  badMetricPayload.quotes[0].metricId = 'wrong.metric.id';
  const badMetric = await createMarketSnapshotLoader({ httpClient: responseFor(badMetricPayload) }).load();
  if (badMetric.ok || !String(badMetric.error).includes('quote_metric_mismatch')) fail(`R24-02/P1178: the loader accepted a foreign metricId: ${JSON.stringify(badMetric)}`);
  const badKindPayload = JSON.parse(JSON.stringify(tamperBase));
  badKindPayload.quotes[0].valueKind = 'rate';
  const badKind = await createMarketSnapshotLoader({ httpClient: responseFor(badKindPayload) }).load();
  if (badKind.ok || !String(badKind.error).includes('quote_value_kind_mismatch')) fail(`W03-C/P1183: the loader accepted a foreign valueKind: ${JSON.stringify(badKind)}`);
  const badSourcePayload = JSON.parse(JSON.stringify(tamperBase));
  delete badSourcePayload.quotes[0].source;
  const badSource = await createMarketSnapshotLoader({ httpClient: responseFor(badSourcePayload) }).load();
  if (badSource.ok || !String(badSource.error).includes('quote_source_missing')) fail(`W03-C/P1183: the loader accepted a quote with no source: ${JSON.stringify(badSource)}`);
}

const loaderSource = fs.readFileSync(path.join(root, 'src/data/market-snapshot-loader.js'), 'utf8');
if (!loaderSource.includes('snapshot_not_published') || !loaderSource.includes('validateMarketSnapshot')) fail('browser loader lacks fail-closed validation');

// A venue that is CONFIRMED closed must not be judged by a 24h "daily session" age. A Friday
// close read on a Sunday is ~46h old, so every Korean index and every FX/futures/commodity
// instrument was classified STALE_UNEXPECTED, the Tier-0 quality gate failed, and
// public-data/market-snapshot.json stopped publishing for the whole weekend — the site then served
// an even older snapshot. US instruments escaped only because isLatestUsRegularClose returns before
// any age check; that asymmetry was the bug, not a policy.
{
  const sunday = Date.parse('2026-09-20T11:00:00Z');
  const fridayClose = new Date('2026-09-18T21:29:48Z').toISOString();
  const freshCrypto = new Date(sunday - 30_000).toISOString();

  // Every confirmed-closed venue keeps the closed label, whatever hint the provider sends.
  for (const instrumentId of ['^KS11', '^KQ11', 'DX-Y.NYB', 'CL=F', 'GC=F']) {
    for (const providerSession of ['REGULAR', 'CLOSED', null]) {
      const session = deriveMarketSession({ instrumentId, observedAt: fridayClose, providerSession, now: sunday });
      if (session !== 'MARKET_CLOSED') fail(`P1160 ${instrumentId} (${providerSession}) on a weekend-closed venue resolved to ${session}`);
    }
  }

  // The outcome that actually decides publication. A session-only assertion would not have caught
  // the second 24h cap in quoteQuality, which mapped MARKET_CLOSED to STALE and blocked the publish
  // anyway — so this asserts the built snapshot, not the intermediate label.
  for (const providerSession of ['REGULAR', 'CLOSED', null]) {
    const quotes = TIER_0_INSTRUMENTS.map((instrument) => ({
      symbol: instrument.instrumentId,
      value: 100,
      observedAt: /-USD$/.test(instrument.instrumentId) ? freshCrypto : fridayClose,
      marketSession: providerSession || undefined,
      regularMarketPreviousClose: 99
    }));
    const built = buildMarketSnapshot({ quotes, attemptedAt: new Date(sunday).toISOString(), now: sunday, source: 'weekend-fixture' });
    if (!built.complete || built.snapshot.quality?.gate !== 'QG-01_PASS' || built.snapshot.errors.length) {
      fail(`P1160 a Sunday snapshot (${providerSession}) did not publish: ${JSON.stringify(built.snapshot.errors)}`);
    }
  }

  // Bounds, not bypasses: a genuinely stale point must stay unexpected, and the closed-venue window
  // does not cover a 24/7 instrument.
  const ancient = new Date(sunday - 10 * 24 * 60 * 60 * 1000).toISOString();
  for (const instrumentId of ['CL=F', '^KS11']) {
    if (deriveMarketSession({ instrumentId, observedAt: ancient, providerSession: 'REGULAR', now: sunday }) !== 'STALE_UNEXPECTED') fail(`P1160 ${instrumentId} accepted a 10-day-old observation as a closed venue`);
  }
  const btc = deriveMarketSession({ instrumentId: 'BTC-USD', observedAt: fridayClose, providerSession: 'REGULAR', now: sunday });
  if (btc !== 'STALE_UNEXPECTED') fail(`P1160 BTC-USD accepted a 2-day-old observation: ${btc}`);
}
// Evidence tier (live 2026-10-21: the reading could not cite semis, US futures or Asia). The tier is published
// beside Tier 0, never decides publication and never enters the Tier-0 quote list the consumers read.
{
  const tier = readJson('scripts/fixtures/market-analysis-evidence-tier-20261021.json');
  const now = Date.parse(tier.nowMs);
  const tier0Raw = fixtureQuotes.map((row) => ({ ...row, observedAt: new Date(now - 60 * 1000).toISOString(), fetchedAt: tier.nowMs }));
  const withTier = buildMarketSnapshot({ quotes: [...tier0Raw, ...tier.quotes], attemptedAt: tier.nowMs, source: 'fixture', now });
  const without = buildMarketSnapshot({ quotes: tier0Raw, attemptedAt: tier.nowMs, source: 'fixture', now });
  const sessions = Object.fromEntries(withTier.snapshot.evidenceQuotes.map((row) => [row.instrumentId, `${row.session}/${row.quality}`]));
  if (!withTier.complete || !without.complete || withTier.snapshot.quotes.length !== TIER_0_INSTRUMENTS.length
    || withTier.snapshot.quotes.some((row) => !TIER_0_INSTRUMENTS.some((item) => item.instrumentId === row.instrumentId))) fail(`v58.62 the evidence tier changed Tier-0 publication or the Tier-0 quote list: ${JSON.stringify(withTier.snapshot.errors)}`);
  if (withTier.snapshot.coverage.tier1Observed !== 4 || withTier.snapshot.coverage.tier1Required !== 5 || without.snapshot.evidenceQuotes.length !== 0) fail(`v58.62 evidence-tier coverage is not declared from the measured rows: ${JSON.stringify(withTier.snapshot.coverage)}`);
  if (sessions.SOXX !== 'MARKET_CLOSED/CLOSED_CURRENT' || sessions['NQ=F'] !== 'DELAYED_IN_SESSION/DELAYED' || sessions['^N225'] !== 'DELAYED_IN_SESSION/DELAYED' || sessions['^HSI'] !== 'DELAYED_IN_SESSION/DELAYED') fail(`v58.62 evidence-tier sessions follow the venue schedule (SMH closed at 22:21 ET; futures, Tokyo and Hong Kong in session): ${JSON.stringify(sessions)}`);
  // SOXX flagged POST after the bell is still its completed regular close; a stale row is dropped, not published.
  if (deriveMarketSession({ instrumentId: 'SOXX', observedAt: '2026-10-20T20:00:00.000Z', providerSession: 'POST', now }) !== 'MARKET_CLOSED') fail('v58.62 SOXX after the bell was labelled an extended-hours print');
  const staleTier = buildMarketSnapshot({ quotes: [...tier0Raw, { ...tier.quotes[1], observedAt: '2026-10-10T02:10:00.000Z' }], attemptedAt: tier.nowMs, source: 'fixture', now });
  if (!staleTier.complete || staleTier.snapshot.evidenceQuotes.length !== 0) fail('v58.62 a stale evidence row was published or blocked Tier 0');
  const tampered = JSON.parse(JSON.stringify(withTier.snapshot));
  tampered.evidenceQuotes[1].metricId = 'market.index.nasdaq';
  tampered.evidenceQuotes.push({ ...tampered.evidenceQuotes[0], instrumentId: 'AAPL' });
  const rejected = validateMarketSnapshot(createMarketSnapshot(tampered));
  if (rejected.ok || !rejected.errors.includes('evidence_quote_identity_mismatch:NQ=F') || !rejected.errors.includes('evidence_quote_unknown:AAPL')) fail(`v58.62 an evidence row with a wrong identity or an unknown symbol was accepted: ${JSON.stringify(rejected.errors)}`);
  // Semis evidence moved SMH → SOXX. A snapshot published before the switch still carries an
  // SMH row; it validates (the row is skipped, not cited) so the loader keeps the rest of the snapshot until the next refresh.
  const legacy = JSON.parse(JSON.stringify(withTier.snapshot));
  legacy.evidenceQuotes = legacy.evidenceQuotes.map((row) => row.instrumentId === 'SOXX' ? { ...row, instrumentId: 'SMH' } : row);
  const legacyCheck = validateMarketSnapshot(createMarketSnapshot(legacy));
  if (!legacyCheck.ok || !withTier.snapshot.evidenceQuotes.some((row) => row.instrumentId === 'SOXX')) fail(`v59.74 a pre-switch SMH evidence row blocked the snapshot or SOXX is not the semis row: ${JSON.stringify(legacyCheck.errors)}`);
}
const bridgeSource = fs.readFileSync(path.join(root, 'src/legacy/market-snapshot-bridge.js'), 'utf8');
if (!bridgeSource.includes("policyKey: 'static_snapshot'") || !bridgeSource.includes('market-snapshot-fallback')) fail('legacy bridge does not preserve snapshot provenance');
// The published close's change stays until a live quote observed after that close arrives. Yahoo
// spark answered DX-Y.NYB -0.001% at 2026-11-13T21:59:59Z — the published close's own time — and the home strip read 0.00%
// over the completed session's +0.23%. The live overwrite (js/aio-data.js applyLiveQuotes) asks PriceStore.publishedChange.
{
  const { installValidationStores } = await import(pathToFileURL(path.join(root, 'src/data/quality/validation-stores.js')).href);
  const { applyMarketSnapshotToLegacy } = await import(pathToFileURL(path.join(root, 'src/legacy/market-snapshot-bridge.js')).href);
  const win = { AIO: {} };
  const { PriceStore } = installValidationStores(win);
  win._aioSetLiveData = () => true;
  applyMarketSnapshotToLegacy(win, { status: 'published', revision: 'r1', generatedAt: '2026-11-15T05:21:06.550Z', quotes: [
    { instrumentId: 'DX-Y.NYB', value: 103.411, previousValue: 103.17, changePct: 0.2336, observedAt: '2026-11-13T21:59:59.000Z', changeBasis: 'provider-previous-value' }
  ] });
  // A late close correction may write and re-announce only the still-current, published snapshot.
  for (const [revision, marketSnapshotPublished, expected] of [['r1', false, 0], ['r2', true, 0], ['r1', true, 1]]) {
    const writes = [], notices = [];
    const isolated = { _liveData: {}, dispatchEvent: (event) => notices.push(event.detail),
      _aioSetLiveData(sym, quote) { writes.push(quote.pct); isolated._liveData[sym] = quote; return true; } };
    applyMarketSnapshotToLegacy(isolated, { status: 'published', revision: 'r1', quotes: [{ instrumentId: 'SPY', value: 101, changePct: 2 }] });
    isolated.AIO = { quoteBasis: { published: () => ({ pct: 1, previousClose: 100 }) } };
    isolated._aioMarketSnapshotMeta = { revision, marketSnapshotPublished };
    isolated._aioReapplyBridgedSnapshot();
    if (writes.length !== expected + 1 || notices.length !== expected + 1 || writes.at(-1) !== (expected ? 1 : 2)) fail('Late snapshot correction crossed the publication boundary');
  }
  const held = PriceStore.publishedChange('DX-Y.NYB', '2026-11-13T21:59:59.000Z');
  if (!held || held.pct !== 0.2336 || held.previousClose !== 103.17) fail(`v60.18 a live quote of the published close's own session replaced its change: ${JSON.stringify(held)}`);
  if (!PriceStore.publishedChange('DX-Y.NYB', null)) fail('v60.18 a live quote with no observation time cannot show it is newer than the published close');
  if (PriceStore.publishedChange('DX-Y.NYB', '2026-11-16T14:35:00.000Z') !== null) fail('v60.18 a live quote of a newer session must replace the published change');
  if (PriceStore.publishedChange('^TNX', '2026-11-13T21:59:59.000Z') !== null) fail('v60.18 a symbol with no published close is not held');
  const rebased = PriceStore.heldCloseQuote({ symbol: 'DX-Y.NYB', _atomicObservedAt: '2026-11-13T21:59:59.000Z', regularMarketChangePercent: -0.001 }, 103.411);
  if (!rebased || rebased.pct !== 0.2336 || rebased.quote.regularMarketPreviousClose !== 103.17 || Math.abs(rebased.quote.regularMarketChange - 0.241) > 1e-9) fail(`v60.18 the held quote is re-based on the published close: ${JSON.stringify(rebased)}`);
  if (PriceStore.heldCloseQuote({ symbol: 'DX-Y.NYB', _atomicObservedAt: '2026-11-16T14:35:00.000Z' }, 104) !== null) fail('v60.18 a newer-session quote is not re-based');
  const live = fs.readFileSync(path.join(root, 'src/data/price-store.js'), 'utf8'); // the quote batch writer
  const apply = live.slice(live.indexOf('export function writeQuoteBatch('), live.indexOf('PriceStore.set(q.symbol, price, pct'));
  if (!/PriceStore\.heldCloseQuote\(q, price\)/.test(apply)) fail('v60.18 applyLiveQuotes must ask PriceStore.heldCloseQuote before it stores and paints a live change');
}
const refresh = fs.readFileSync(path.join(root, '.github/workflows/refresh-data.yml'), 'utf8');
// The staged set is the refresh-data publish set (scripts/lib/data-publish-sets.mjs).
if (!refresh.includes('scripts/publish-data-commit.mjs --set refresh-data') || !workflowPublishes('refresh-data.yml', 'public-data/market-snapshot.json') || !workflowPublishes('refresh-data.yml', 'public-data/market-snapshot-status.json')) fail('refresh workflow does not publish snapshot artifacts');

console.log(JSON.stringify({
  ok: true,
  revision: published.revision,
  status: published.status,
  tier0: coverage,
  fixture: { complete: fixture.complete, incompleteStatus: incomplete.snapshot.status, staleStatus: stale.snapshot.status, futureStatus: future.snapshot.status },
  loader: pathToFileURL(path.join(root, 'src/data/market-snapshot-loader.js')).href
}));
