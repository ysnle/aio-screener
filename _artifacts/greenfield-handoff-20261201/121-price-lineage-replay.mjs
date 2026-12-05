import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [root, latest, previous, output] = process.argv.slice(2);
const load = (path) => import(pathToFileURL(resolve(root, path)).href);
const [p, sec, od, fx, chart, bars, kr, encoding, rets, ranks, session, provider, normalizer, contracts] = await Promise.all([
  load('src/domain/screener/price-factors.js'), load('src/domain/fundamental/sec-row-fields.js'),
  load('src/data/on-demand-symbol.js'), load('scripts/lib/out-of-universe-fixtures.mjs'),
  load('src/data/providers/yahoo-chart.js'), load('scripts/lib/yahoo-chart.mjs'),
  load('scripts/producer/kr-exchange.mjs'), load('src/data/screener-extended.js'),
  load('src/domain/market/day/recent-returns.js'), load('src/domain/screener/factor-ranks.js'),
  load('src/domain/market/session/market-calendar.js'), load('src/data/providers/screener.js'),
  load('src/data/normalize/screener.js'), load('src/data/contracts/screener.js')
]);
const unit = {};
const findings = {};
const hash = (content) => createHash('sha256').update(content).digest('hex');
const parse = (dir, name) => {
  const content = readFileSync(resolve(dir, name));
  return { hash: hash(content), data: JSON.parse(content) };
};
const stamp = (day, time = '14:30:00Z') => Date.parse(day + 'T' + time) / 1000;
const now = '2026-12-03T04:00:00Z';
const coreRevision = '44d5d11cd9c19023491682990634365f2b80031e';
const asChart = ({ symbol = 'TEST', zone = 'America/New_York', currency = 'USD', timestamp, close, adjusted, events }) => ({
  meta: { symbol, currency, exchangeTimezoneName: zone, dataGranularity: '1d' }, timestamp,
  indicators: { quote: [{ close, open: close, high: close.map((x) => x == null ? null : x * 1.01), low: close.map((x) => x == null ? null : x * 0.99), volume: close.map((x) => x == null ? null : 300000) }],
    ...(adjusted ? { adjclose: [{ adjclose: adjusted }] } : {}) }, ...(events ? { events } : {})
});
const historyFor = (raw, options = {}) => {
  const rows = p.dailyRowsFromYahooChart(raw, { fetchedAt: now, dividendEvents: true });
  return p.priceHistoryFromRows(raw.meta.symbol, rows, { nowMs: Date.parse(now), providerMeta: rows.meta, nullCloseDates: rows.nullCloseDates, ...options });
};

const usSessionBefore = '2026-11-27T18:14:59Z';
const dateCases = [
  ['US normal before', '2026-12-02', 'us', '2026-12-02T21:14:59Z', false],
  ['US normal at', '2026-12-02', 'us', '2026-12-02T21:15:00Z', true],
  ['US half-day before', '2026-11-27', 'us', usSessionBefore, false],
  ['US half-day at', '2026-11-27', 'us', '2026-11-27T18:15:00Z', true],
  ['KR before', '2026-12-02', 'kr', '2026-12-02T06:44:59Z', false],
  ['KR at', '2026-12-02', 'kr', '2026-12-02T06:45:00Z', true],
  ['JP before', '2026-12-02', 'jp', '2026-12-02T06:44:59Z', false],
  ['TW at', '2026-12-02', 'tw', '2026-12-02T05:45:00Z', true],
  ['future US', '2026-12-03', 'us', '2026-12-02T22:00:00Z', false]
];
unit.completionBoundaries = dateCases.map(([id, day, segment, evaluatedAt, expected]) => {
  const actual = p.isSessionComplete(day, segment, Date.parse(evaluatedAt));
  assert.equal(actual, expected, id);
  return { id, day, segment, evaluatedAt, expected, actual };
});
const holidayRows = ['2026-11-26', '2026-11-28', '2026-11-29'].map((day) => ({
  day, calendar: session.resolveMarketCalendarSession({ market: 'US', date: day }).status, acceptsAsComplete: p.isSessionComplete(day, 'us', Date.parse(now))
}));
findings.closedSessionAccepted = { reproduced: holidayRows.every((item) => item.calendar === 'closed' && item.acceptsAsComplete), observations: holidayRows };

const londonStamp = stamp('2024-07-01', '23:00:00Z');
const fxChart = asChart({ zone: 'Europe/London', currency: 'EUR', timestamp: [londonStamp], close: [1.15441], adjusted: [1.15441] });
const domainDate = p.dailyRowsFromYahooChart(fxChart, { closeDigits: 4 })[0].date;
const libDate = bars.dailyBarsFromChart(fxChart)[0].date;
findings.utcDayDiffersFromExchangeDay = { reproduced: domainDate === '2024-07-01' && libDate === '2024-07-02', observations: { domainDate, libDate, zone: fxChart.meta.exchangeTimezoneName } };
assert.equal(p.dailyRowsFromYahooChart(fxChart, { closeDigits: 4 })[0].close, 1.1544);
const disordered = asChart({ timestamp: [stamp('2026-12-01'), stamp('2026-11-30'), stamp('2026-12-01')], close: [10, 11, 10.5], adjusted: [10, 11, 10.5] });
const disorderedHistory = historyFor(disordered);
findings.outOfOrderDuplicateBars = { reproduced: disorderedHistory.dates.join(',') === '2026-12-01,2026-11-30,2026-12-01' && disorderedHistory.adjustedCloseStatus === 'complete',
  observations: { dates: disorderedHistory.dates, status: disorderedHistory.adjustedCloseStatus, closes: disorderedHistory.closes } };
const unaligned = asChart({ symbol: 'TEST', timestamp: [stamp('2026-11-30'), stamp('2026-12-01'), stamp('2026-12-02')], close: [10], adjusted: [10, 11, 12] });
const unalignedReply = await chart.fetchYahooChartData('TEST', '1mo', '1d', {}, { fetchViaProxy: async () => ({ chart: { result: [unaligned] } }) });
findings.browserParallelLengths = { reproduced: unalignedReply.adjustedCloseStatus === 'complete', observations: {
  adjustedCloseStatus: unalignedReply.adjustedCloseStatus, backtestEligible: unalignedReply.backtestEligible, dates: unalignedReply.timestamps.length,
  raw: unalignedReply.closes.length, adjusted: unalignedReply.adjustedCloses.length } };

const gapIndex = 66;
const calendar = [];
for (let t = Date.parse('2026-07-15T00:00:00Z'); calendar.length < 83; t += 86400000) {
  const day = new Date(t).toISOString().slice(0, 10);
  if (session.resolveMarketCalendarSession({ market: 'US', date: day }).status === 'open') calendar.push(day);
}
const fullRaw = calendar.map((_, index) => 100 + index);
const fullAdjusted = fullRaw.slice();
const rawMissing = fullRaw.slice();
rawMissing[gapIndex] = null;
const missingClose = historyFor(asChart({ timestamp: calendar.map((day) => stamp(day)), close: rawMissing, adjusted: fullAdjusted }));
const control = historyFor(asChart({ timestamp: calendar.map((day) => stamp(day)), close: fullRaw, adjusted: fullAdjusted }));
const noStamp = historyFor(asChart({ timestamp: calendar.filter((_, i) => i !== gapIndex).map((day) => stamp(day)),
  close: fullRaw.filter((_, i) => i !== gapIndex), adjusted: fullAdjusted.filter((_, i) => i !== gapIndex) }));
const nearTerm = [...fullRaw];
nearTerm[calendar.length - 2] = null;
const missingBeforeLast = historyFor(asChart({ timestamp: calendar.map((day) => stamp(day)), close: nearTerm, adjusted: fullAdjusted }));
const evaluate = (h) => p.priceFactorRow(h, { computedAt: now, sessionCalendars: new Map([['US', calendar]]) });
const a = evaluate(control), b = evaluate(missingClose), c = evaluate(noStamp), d = evaluate(missingBeforeLast);
const referenceReturn = (n) => Math.round((fullRaw.at(-1) / fullRaw.at(-1 - n) - 1) * 10000) / 100;
const compare = (row) => Object.fromEntries(['ret1d','ret5d','ret10d','ret1m','ret3m','vol','pctSma20','rsi'].map((key) => [key, row[key]]));
assert.equal(a.ret1m, referenceReturn(21));
assert.equal(a.ret3m, referenceReturn(63));
assert.equal(a.rets.length, 20);
assert.equal(d.ret1d, null);
assert.equal(d.ret5d, null);
assert.equal(d.ret10d, null);
assert.equal(d.rets.at(-1), null);
findings.longWindowSpansMissingDay = { reproduced: b.ret1m !== a.ret1m && b.ret3m !== a.ret3m && b.vol !== a.vol && b.rets.includes(null) && b.ret1m === c.ret1m,
  observations: { missing: calendar[gapIndex], providerGapList: missingClose.nullCloseDates, factorSessionDate: a.factorSessionDate, complete: compare(a), knownGap: compare(b), absentStamp: compare(c),
    knownGapRetPositions: b.rets.flatMap((value, i) => value == null ? [i] : []), recentGap: { day: calendar.at(-2), ...compare(d) } } };
assert.equal(p.closesToFactors(fullRaw.slice(0, 29)), null);
assert.equal(p.closesToFactors(fullRaw.slice(0, 30)).ret3m, null);
assert.equal(p.closesToFactors(fullRaw.slice(0, 60)).vol, null);
assert.ok(Number.isFinite(p.closesToFactors(fullRaw.slice(0, 61)).vol));
const lookback = p.withFullFactorLookback({ ret12m: 20, pctSma50: 10, pctSma200: 2, vol: 3, kalmanVel: 5 }, 60);
assert.deepEqual([lookback.ret12m, lookback.pctSma50, lookback.pctSma200, lookback.vol, lookback.kalmanVel], [null, null, null, null, null]);
assert.equal(p.withFullFactorLookback({ ret12m: 20, pctSma50: 10, pctSma200: 2, vol: 3, kalmanVel: 5 }, 253).ret12m, 20);
const failedAdjusted = fullAdjusted.slice();
failedAdjusted[4] = null;
const partial = evaluate(historyFor(asChart({ timestamp: calendar.map((day) => stamp(day)), close: fullRaw, adjusted: failedAdjusted })));
assert.deepEqual([partial.priceBasis, partial.adjustedCloseStatus, partial.backtestEligible], ['raw-close-partial-no-adjusted-series', 'partial', false]);
const basisInput = [a, partial, { ...partial, adjustedCloseStatus: undefined }].map((row, i) => ({ ...row, sym: 'T' + i }));
const rankGate = ranks.computeFactorRanks({ rows: basisInput, now: Date.parse(now) }).inputAudit;
assert.deepEqual([rankGate.inputRows, rankGate.eligibleRows, rankGate.rawBasisRows], [3, 2, 1]);
unit.basisAndLookback = { partial: { status: partial.adjustedCloseStatus, priceBasis: partial.priceBasis, eligible: partial.backtestEligible }, rankGate, fullAdjustedRet1m: a.ret1m };
const emptyRanges = fullRaw.map(() => null);
const breakout = p.breakoutAgoOf(fullRaw, emptyRanges, emptyRanges, emptyRanges);
findings.breakoutMissingEvidenceReadsAsNone = { reproduced: breakout === 10, observations: { breakout, bars: fullRaw.length, availableOhlv: 0, noScanUnderSixty: p.breakoutAgoOf(fullRaw.slice(0, 59), [], [], []) } };
const notional = p.dailyNotionalAverage([10, 20, 30, 40], [100, null, 300, 400], { window: 4, divisors: [2, 2, null, 4], minObservations: 2 });
assert.deepEqual(notional, { value: 2250, observations: 2, windowSessions: 4 });
assert.equal(p.fxRateOnOrBefore([{ date: '2026-11-27', close: 1400 }], '2026-12-01'), 1400);
assert.equal(p.fxRateOnOrBefore([{ date: '2026-11-27', close: 1400 }], '2026-12-02'), null);

const divDates = ['2026-11-26','2026-11-27','2026-11-30'];
const dividend = [{ date: '2026-11-27', amount: 1 }];
assert.deepEqual(p.completeDividendAdjustment(divDates, [100, 99, 101], [100, 99, 101], dividend), { adjCloses: [99, 99, 101], filled: ['2026-11-27'] });
assert.deepEqual(p.completeDividendAdjustment(divDates, [100, 99, 101], [99, 99, 101], dividend), { adjCloses: [99, 99, 101], filled: [] });
const outsideConfirmedDates = p.completeDividendAdjustment(['2026-11-25','2026-11-30'], [100, 101], [100, 101], dividend);
const partialDividend = p.dividendFacts({ dates: ['2026-11-01','2026-11-30'], closes: [100, 100], dividends: dividend, dividendEventsRequested: true });
const completeZero = p.dividendFacts({ dates: ['2025-11-30','2026-11-30'], closes: [100, 100], dividendEventsRequested: true });
assert.deepEqual(p.dividendFacts({ dates: ['2026-11-01','2026-11-30'], closes: [100, 100], dividendEventsRequested: true }), {});
assert.equal(completeZero.dividendYieldPct, 0);
findings.dividendAppliesWithoutExactExBar = { reproduced: outsideConfirmedDates.filled.length === 1, observations: outsideConfirmedDates };
findings.shortDividendHistoryPublishesTtm = { reproduced: partialDividend.dividendTtm === 1 && partialDividend.dividendYieldPct === 1, observations: { daysCovered: 29, ...partialDividend } };
unit.fxAndDividendWindows = { notional, completeZero, currentVolumeBasis: p.LATEST_SESSION_VOLUME_BASIS };

const exchange = kr.parseKrDailySeries('[["20260909",100,106,99,104,1000],["20260910",104,111,103,109,1100],["20260911",110,113,109,112,1100],["20260914",113,116,112,115,1100],["20260931",113,116,112,115,1100],["20260910",1,1,1,1,1]]');
assert.deepEqual(exchange.map((row) => row.date), ['2026-09-09', '2026-09-10', '2026-09-11', '2026-09-14']);
const krBase = [
  { date: '2026-09-09', close: 104, adjClose: 104, volume: 1000 },
  { date: '2026-09-11', close: 111, adjClose: 111, volume: 1100 }
];
const krGaps = ['2026-09-10','2026-09-14'];
const reconciled = kr.reconcileKrExchangeCloses(krBase, exchange, { nullCloseDates: krGaps, nowMs: Date.parse(now), fetchedAt: now });
assert.deepEqual(reconciled.report.filledDates, ['2026-09-10']);
assert.deepEqual(reconciled.nullCloseDates, ['2026-09-14']);
assert.equal(reconciled.rows.find((row) => row.date === '2026-09-11').close, 111);
const mismatched = kr.reconcileKrExchangeCloses(krBase, exchange.map((row) => ({ ...row, close: row.close * 2 })), { nowMs: Date.parse(now) });
assert.equal(mismatched.report.reason, 'adjustment-basis-mismatch');
const step = kr.reconcileKrExchangeCloses([krBase[0], { ...krBase[1], adjClose: 110 }], exchange, { nullCloseDates: krGaps, nowMs: Date.parse(now) });
assert.deepEqual(step.report.filledDates, []);
unit.krReconciliation = { fill: reconciled.report, incompatible: mismatched.report, adjustmentStep: step.report };

const officialEvents = [
  { symbol: 'NVDA', date: '2024-06-10', ratio: 10, source: 'https://www.sec.gov/Archives/edgar/data/1045810/000104581024000144/nvda-20240607.htm' },
  { symbol: 'WMT', date: '2024-02-26', ratio: 3, source: 'https://corporate.walmart.com/news/2024/01/30/walmart-announces-3-for-1-stock-split' }
];
const historicProvider = officialEvents.map(({ symbol, date, ratio, source }) => {
  const read = parse(latest, symbol + '-historical-yahoo.json');
  const payload = read.data.chart.result[0];
  const parsed = p.dailyRowsFromYahooChart(payload, { dividendEvents: true, fetchedAt: now });
  const i = parsed.findIndex((item) => item.date === date);
  assert.ok(i > 0);
  assert.ok(parsed.splits.some((item) => item.date === date && item.ratio === ratio));
  const before = parsed[i-1], after = parsed[i];
  const unrounded = bars.dailyBarsFromChart(payload);
  assert.ok(unrounded.every((item, k) => item.date === parsed[k].date));
  const dividendProjection = p.completeDividendAdjustment(parsed.map((item) => item.date), parsed.map((item) => item.close), parsed.map((item) => item.adjClose), parsed.dividends);
  return { symbol, official: { date, ratio, source }, provider: { sha256: read.hash, barCount: parsed.length, splits: parsed.splits, dividends: parsed.dividends, before, after,
    displayedPriceReturn: Math.round((after.close / before.close - 1) * 10000) / 100,
    adjustedReturn: Math.round((after.adjClose / before.adjClose - 1) * 10000) / 100,
    dividedPreviousPriceAgainReturn: Math.round((after.close / (before.close / ratio) - 1) * 10000) / 100,
    dividendRepairDates: dividendProjection.filled } };
});
const fixtureNow = Date.parse('2026-10-21T13:00:00Z');
const fixtureSymbol = 'UFPT';
const splitDate = '2026-09-17';
const fixtureChart = fx.chartFixture(fixtureSymbol, { nowMs: fixtureNow, start: 25 }).chart.result[0];
fixtureChart.events = { splits: { split: { date: stamp(splitDate), numerator: 4, denominator: 1 } } };
const onDemand = od.buildOnDemandArtifactRow(fixtureSymbol, fixtureChart, {
  secFacts: fx.companyFactsFixture({ cik: '914156', name: 'UFP reference', shares: 30000000 }),
  secSubmissions: fx.submissionsFixture({ cik: '914156', name: 'UFP reference', ticker: fixtureSymbol }), nowMs: fixtureNow
});
assert.equal(onDemand.history.splits[0].ratio, 4);
const expectedSplit = sec.splitAdjustedShares(onDemand.sec, onDemand.history.splits, onDemand.raw.factorSessionDate);
const passedSplit = sec.secFundamentalRowFields(onDemand.sec, { price: onDemand.history.adjCloses.at(-1), dollarVolume30d: onDemand.raw.dollarVolume30d,
  factorSessionDate: onDemand.raw.factorSessionDate, nowMs: fixtureNow, splits: onDemand.history.splits });
assert.equal(expectedSplit.ratio, 4);
findings.onDemandSplitUnused = { reproduced: onDemand.raw.valuationSplitRatio == null && passedSplit?.valuationSplitRatio === 4,
  observations: { knownSplit: onDemand.history.splits[0], returnedProperties: { pe: onDemand.raw.pe, pb: onDemand.raw.pb, shares: onDemand.raw.valuationSharesOutstanding, valuationSplitRatio: onDemand.raw.valuationSplitRatio ?? null },
    withSplitPassed: { pe: passedSplit?.pe, pb: passedSplit?.pb, shares: passedSplit?.valuationSharesOutstanding, valuationSplitRatio: passedSplit?.valuationSplitRatio } } };

const validNumber = (value) => typeof value === 'number' && Number.isFinite(value);
const count = (obj, key) => { obj[key] = (obj[key] || 0) + 1; };
const compose = (values, epsilon = 0) => (values.reduce((product, value) => product * (1 + (value + epsilon) / 100), 1) - 1) * 100;
const rowSample = (rows, keys) => Object.fromEntries(keys.filter((symbol) => rows[symbol]).map((symbol) => [symbol, Object.fromEntries([
  'listingMarket','factorSessionDate','priceBasis','adjustedCloseStatus','backtestEligible','ret1d','ret5d','ret10d','ret1m','ret3m',
  'valuationPrice','valuationSplitRatio','valuationSplitDate','dividendYieldPct','providerMissingSessions',
].map((key) => [key, rows[symbol][key] ?? null]))]));
function screenArtifact(dir, name) {
  const { hash: sha256, data: encoded } = parse(dir, name);
  const artifact = encoding.expandScreenerArtifact(encoded);
  const stats = { markets: {}, basis: {}, basisAndStatus: {}, marketWithRets: {}, eligible: 0, datesConsistent: {}, retainedByMarket: {}, rowErrorCounts: {}, barsAfterFactorComputedAt: 0,
    publishedPriceFields: 0, retainedUnalignedRets: 0, splitEvents: [], rawExamples: [] };
  const checks = Object.fromEntries([1, 5, 10].map((n) => [n, { numeric: 0, checkedAgainstVec: 0, valueMismatch: [], nullVecWithHorizon: [], reasonableRounding: 0, missingHorizonWithFullVec: [], invalidRets: 0 }]));
  for (const [symbol, row] of Object.entries(artifact.data)) {
    const market = row.listingMarket || 'UNKNOWN';
    count(stats.markets, market);
    count(stats.basis, row.priceBasis || 'UNKNOWN');
    count(stats.basisAndStatus, [row.priceBasis, row.adjustedCloseStatus, row.backtestEligible].join('|'));
    if (row.backtestEligible === true) stats.eligible += 1;
    if (row.factorSessionDate === artifact.factorSessionDateByMarket?.[market]) count(stats.datesConsistent, market);
    else count(stats.retainedByMarket, market);
    if (Date.parse(row.factorBarStart) > Date.parse(row.factorComputedAt)) stats.barsAfterFactorComputedAt += 1;
    if (Object.hasOwn(row, 'price')) stats.publishedPriceFields += 1;
    if (row.valuationSplitRatio != null) stats.splitEvents.push({ symbol, factor: row.valuationSplitRatio, day: row.valuationSplitDate });
    if (row.adjustedCloseStatus !== 'complete' && stats.rawExamples.length < 12) stats.rawExamples.push(symbol);
    const vec = rets.readRecentReturns(row.rets);
    if (vec) {
      count(stats.marketWithRets, market);
      if (!rets.alignedReturns(row.rets, row.factorSessionDate, artifact.retDatesByMarket?.[market])) stats.retainedUnalignedRets += 1;
    }
    for (const n of [1, 5, 10]) {
      const horizon = row[`ret${n}d`];
      const ledger = checks[n];
      if (validNumber(horizon)) ledger.numeric += 1;
      if (!vec) { if (row.rets !== undefined) ledger.invalidRets += 1; continue; }
      const segment = vec.slice(-n);
      if (!segment.every(validNumber)) {
        if (validNumber(horizon)) ledger.nullVecWithHorizon.push({ symbol, market, date: row.factorSessionDate, horizon, segment });
        continue;
      }
      if (!validNumber(horizon)) {
        ledger.missingHorizonWithFullVec.push({ symbol, market, date: row.factorSessionDate, segment });
        continue;
      }
      ledger.checkedAgainstVec += 1;
      const low = compose(segment, -0.005) - 0.005 - 1e-9;
      const high = compose(segment, 0.005) + 0.005 + 1e-9;
      if (horizon < low || horizon > high) ledger.valueMismatch.push({ symbol, market, date: row.factorSessionDate, horizon, compounded: compose(segment), roundingInterval: [low, high] });
      else ledger.reasonableRounding += 1;
    }
  }
  const recentDatesErrors = rets.recentReturnDatesErrors(artifact.retDatesByMarket);
  assert.deepEqual(recentDatesErrors, []);
  return { name, sha256, asOf: artifact.asOf, computedAt: artifact.factorComputedAt, total: Object.keys(artifact.data).length, declaredUniverse: artifact.universe,
    declaredOk: artifact.ok, sessions: artifact.factorSessionDateByMarket, retMarkets: Object.keys(artifact.retDatesByMarket || {}),
    stats, checks, observed: rowSample(artifact.data, ['NVDA','WMT','XOM','SNDK','000660.KS','005930.KS']) };
}
const snapshots = { previousCore: screenArtifact(previous, 'screener.json'), latestCore: screenArtifact(latest, 'screener.json'), latestExtended: screenArtifact(latest, 'screener-extended.json') };
assert.ok(snapshots.latestCore.total > 1000);
assert.ok(snapshots.latestExtended.total > 3500);
const liveFiles = new Map(['screener.json','screener-extended.json','screener-universe.json','screener-extended-universe.json']
  .map((name) => [name, parse(latest, name)]));
const archives = Object.fromEntries(['backtest-history.json','screener-candidate-archive.json'].map((name) => {
  const { hash: sha256, data } = parse(latest, name);
  const rows = Array.isArray(data) ? data : data.entries;
  const last = rows.at(-1);
  return [name, { sha256, count: rows.length, date: last.date, lastCount: last.n ?? last.ranked,
    fieldNames: Object.keys(last), hasPriceInput: Object.keys(last).some((key) => /^(?:price|prices|close|closes|adjCloses|bars)$/.test(key)) }];
}));
const scoringTime = '2026-12-03T01:10:00Z';
const publishedInput = provider.createScreenerProvider({
  httpClient: { async requestJson(url) {
    const name = String(url).split('?')[0].split('/').at(-1);
    const file = liveFiles.get(name);
    return file ? { ok: true, data: file.data } : { ok: false, error: 'audit-no-input' };
  } },
  readUniverseScope: () => 'extended', yieldImpl: () => Promise.resolve(),
  clock: { now: () => Date.parse(scoringTime), iso: () => scoringTime }
});
const received = await publishedInput.readCurrent();
const normalized = normalizer.normalizeScreener(received);
const coreFactorRows = encoding.expandScreenerArtifact(liveFiles.get('screener.json').data).data;
const extFactorRows = encoding.expandScreenerArtifact(liveFiles.get('screener-extended.json').data).data;
const originallyPublished = { ...coreFactorRows, ...extFactorRows };
const originalCalcRows = normalized.rows.map(contracts.calculationRow);
const withBasis = originalCalcRows.map((row) => ({ ...row, adjustedCloseStatus: originallyPublished[row.sym]?.adjustedCloseStatus ?? null }));
const rerank = (rows) => ranks.computeFactorRanks({ rows, now: Date.parse(scoringTime), inputVersion: normalized.revision, fmpOk: normalized.metadata.fmpOk,
  fundamentalCoveragePct: normalized.metadata.fundamentalCoveragePct, weightsPolicy: 'model-default' });
const projection = (row) => row == null ? null : Object.fromEntries(['priceBasis','adjustedCloseStatus','backtestEligible','ret1m','ret3m','rank','rankingEligibility','populationExclusion'].map((key) => [key, row[key] ?? null]));
const liveRerank = rerank(originalCalcRows);
const fixedRerank = rerank(withBasis);
const partialSymbol = snapshots.latestExtended.stats.rawExamples[0];
const locate = (rows) => rows.find((row) => row.sym === partialSymbol);
const changedRanks = new Map(fixedRerank.rows.map((row) => [row.sym, row.rank]));
const baselineRanked = liveRerank.rows.find((row) => Number.isFinite(row.rank) && row.rankingMarket === 'US');
const eligibilityControlSymbol = baselineRanked.sym;
const controlReclassified = rerank(originalCalcRows.map((row) => row.sym === eligibilityControlSymbol ? { ...row, adjustedCloseStatus: 'partial' } : row));
const controlResult = controlReclassified.rows.find((row) => row.sym === eligibilityControlSymbol);
assert.equal(controlResult?.rank ?? null, null);
const projectionEvidence = {
  actualRowCount: normalized.rows.length, scope: received.metadata.universeScope, symbol: partialSymbol,
  published: projection(originallyPublished[partialSymbol]), provider: projection(locate(received.rows)), normalized: projection(locate(normalized.rows)),
  rankedAsShipped: projection(locate(liveRerank.rows)), rankedWithPublishedStatus: projection(locate(fixedRerank.rows)),
  rawBasisRowsAsShipped: liveRerank.inputAudit.rawBasisRows ?? null, rawBasisRowsWithPublishedStatus: fixedRerank.inputAudit.rawBasisRows ?? null,
  rankedAsShippedCount: liveRerank.ranked, rankedWithPublishedStatusCount: fixedRerank.ranked,
  sharedRowsWithDifferentRank: liveRerank.rows.filter((row) => changedRanks.has(row.sym) && row.rank !== changedRanks.get(row.sym)).length,
  inputs: Object.fromEntries([...liveFiles].map(([name, file]) => [name, file.hash])),
  sameInputsWithOnlyStatusReclassified: { exampleSymbol: eligibilityControlSymbol, previousRank: baselineRanked.rank, rankWithPartial: controlResult?.rank ?? null,
    rankedBefore: liveRerank.ranked, rankedAfter: controlReclassified.ranked, successfulInputAuditReportsRawBasisRows: Object.hasOwn(controlReclassified.inputAudit, 'rawBasisRows') }
};
findings.runtimeDropsAdjustedCloseContract = { observations: projectionEvidence, reproduced: projectionEvidence.published.adjustedCloseStatus !== 'complete' &&
  projectionEvidence.normalized.adjustedCloseStatus === null && Number.isFinite(baselineRanked.rank) && controlResult?.rank == null };
const publishedSndk = snapshots.latestCore.observed.SNDK;
const sandiskResponse = parse(latest, 'SNDK-current-yahoo.json');
const originalChart = sandiskResponse.data.chart.result[0];
const officialSandisk = { date: '2026-11-20', ratio: 8, source: 'https://investor.sandisk.com/static-files/91c17135-5e20-4671-820e-736c80b4765c#page=2' };
const currentSndk = historyFor(originalChart);
assert.ok(currentSndk.splits.some((item) => item.date === officialSandisk.date && item.ratio === officialSandisk.ratio));
const matching = new Set(publishedSndk.providerMissingSessions);
const rerunGap = structuredClone(originalChart);
const later = bars.dailyBarsFromChart(originalChart);
for (const [index, item] of later.entries()) if (matching.has(item.date)) rerunGap.indicators.quote[0].close[index] = null;
const rerunSndk = historyFor(rerunGap);
const fieldsToCompare = ['ret1d','ret5d','ret10d','ret1m','ret3m'];
const take = (row) => Object.fromEntries(fieldsToCompare.map((key) => [key, row[key]]));
const fullSndk = take(p.priceFactorRow(currentSndk, { computedAt: now }));
const simulatedSndk = take(p.priceFactorRow(rerunSndk, { computedAt: now }));
const indexResponse = parse(latest, 'KS11-current-yahoo.json');
const indexChart = indexResponse.data.chart.result[0];
const originalComputedAt = snapshots.latestCore.computedAt;
const indexHistory = historyFor(indexChart, { nowMs: Date.parse(originalComputedAt) });
const detail = {
  SNDK: { official: officialSandisk, nowProviderSha256: sandiskResponse.hash, published: take(publishedSndk), nowProvider: fullSndk, removePublishedGaps: simulatedSndk,
    knownGapDatesNowPresent: later.filter((row) => matching.has(row.date) && validNumber(row.close)).map(({ date, close }) => ({ date, close })),
    subsetMatchesPublished: fieldsToCompare.filter((key) => simulatedSndk[key] === publishedSndk[key]),
    basisDates: [1, 5, 10, 21, 63].map((window) => ({ window, dateInCurrent: currentSndk.dates.at(-1 - window), dateWithPublishedGaps: rerunSndk.dates.at(-1 - window) })) },
  KOSPI: { nowProviderSha256: indexResponse.hash, originalComputedAt, completedDatesAtOriginalCutoff: indexHistory.dates.slice(-20),
    parsedLastDate: bars.dailyBarsFromChart(indexChart).at(-1).date, publishedCalendar: snapshots.latestCore.retMarkets }
};
assert.equal(detail.SNDK.knownGapDatesNowPresent.length, matching.size);
assert.deepEqual(rerunSndk.nullCloseDates.filter((day) => matching.has(day)), publishedSndk.providerMissingSessions);
writeFileSync(output, JSON.stringify({ code: 'e4a17715db36dc9db2528dcdc3b3509af013ee09', latestRevision: coreRevision,
  previousRevision: '01f1b3dfced727fe7928f37cfafc887505246b5d', fixtureClock: now, unit, historicalProvider: historicProvider, findings, snapshots, archives, providerRecheck: detail }, null, 2) + '\n');
