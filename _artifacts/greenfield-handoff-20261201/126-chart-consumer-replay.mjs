import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [root, source, output] = process.argv.slice(2);
const load = (path) => import(pathToFileURL(resolve(root, path)).href);
const [cb, d, s, periods, domain, price, stock, stockChart, calendar] = await Promise.all([
  load('src/data/chart-bars.js'), load('src/data/daily-chart-bars.js'),
  load('src/data/settled-daily-bars.js'), load('src/data/chart-period-bars.js'),
  load('src/domain/technical/chart-analysis.js'), load('src/domain/screener/price-factors.js'),
  load('src/ai/tools/stock-tools.js'), load('src/ui/components/stock-chart.js'),
  load('src/domain/market/session/market-calendar.js')
]);
const checks = {};
const findings = {};
const clock = '2026-12-03T13:20:00Z';
const realNow = Date.now;
Date.now = () => Date.parse(clock);
const ts = (day, time = '14:30:00Z') => Date.parse(day + 'T' + time) / 1000;
const dates = ['2026-11-24','2026-11-25','2026-11-27','2026-11-30','2026-12-01','2026-12-02'];
const makeBars = (days, closes) => days.map((day, i) => ({
  time: day, open: closes[i], high: closes[i] + 1, low: closes[i] - 1, close: closes[i], volume: 200000
}));
const payload = (days, closes, meta = {}) => ({
  timestamps: days.map((day) => ts(day)), closes, opens: closes.map((x) => x ?? 100), highs: closes.map((x) => (x ?? 100) + 1),
  lows: closes.map((x) => (x ?? 100) - 1), volumes: closes.map(() => 200000), meta: { exchangeTimezoneName: 'America/New_York', currency: 'USD', ...meta }
});
const toolsFor = (chartPayload, history = []) => ({
  _aioFetchYahooChartData: async () => chartPayload,
  _aioNormalizeTickerInput: (value) => value.toUpperCase(),
  _aioIsKnownTicker: (value) => ['SNDK','NVDA','005930.KS'].includes(value),
  _aioHistory: history
});
const priceTool = stock.STOCK_TOOLS.find((tool) => tool.name === 'price_history');
const runPrice = (root, args) => priceTool.run(args, { root, now: Date.parse(clock) });

try {
  const sameDay = '2026-12-02';
  const lastToday = makeBars(['2026-12-01', sameDay], [100, 102]);
  const closing = { meta: { exchangeTimezoneName: 'America/New_York', currentTradingPeriod: { regular: { end: ts(sameDay, '21:00:00Z') } } } };
  const closeMargins = ['2026-12-02T21:14:59Z','2026-12-02T21:15:00Z','2026-12-02T21:19:59Z','2026-12-02T21:20:00Z']
    .map((at) => ({ at, producer: price.isSessionComplete(sameDay, 'us', Date.parse(at)),
      visibleDailyChart: !cb.completedBars(lastToday, closing, Date.parse(at)).droppedLive }));
  assert.deepEqual(closeMargins.map((item) => [item.producer, item.visibleDailyChart]), [[false,false],[true,false],[true,false],[true,true]]);
  checks.closeMargins = closeMargins;
  const oldPeriod = { meta: { exchangeTimezoneName: 'America/New_York', currentTradingPeriod: { regular: { end: ts('2026-12-01','21:00:00Z') } } } };
  const tomorrow = makeBars(['2026-12-01','2026-12-03'], [100, 102]);
  const during = Date.parse('2026-12-02T16:00:00Z');
  findings.tradingPeriodDateMismatch = {
    observations: { now: new Date(during).toISOString(), previousDayClose: '2026-12-01T21:00:00Z',
      lastWithStalePeriod: cb.completedBars(lastToday, oldPeriod, during).bars.at(-1).time,
      lastWithFutureBar: cb.completedBars(tomorrow, closing, during).bars.at(-1).time },
    reproduced: cb.completedBars(lastToday, oldPeriod, during).bars.length === 2 && cb.completedBars(tomorrow, closing, during).bars.length === 2
  };
  const barGap = payload(['2026-12-01', sameDay], [90, null], { regularMarketPrice: 105, regularMarketTime: ts(sameDay, '16:00:00Z'), currentTradingPeriod: closing.meta.currentTradingPeriod });
  const priceFromEarlier = cb.completedBars(cb.barsFromYahoo(barGap), barGap, Date.parse('2026-12-02T22:00:00Z')).bars.at(-1);
  findings.intradayPrintPromotedToFinal = { observations: { date: priceFromEarlier.time, reportedClose: priceFromEarlier.close,
    quoteAt: '2026-12-02T16:00:00Z', actualRegularCloseTime: '2026-12-02T21:00:00Z', barHigh: priceFromEarlier.high },
    reproduced: priceFromEarlier.close === 105 && priceFromEarlier.high < priceFromEarlier.close };
  const noMatchingQuote = { ...barGap, meta: { ...barGap.meta, regularMarketTime: ts('2026-12-01','14:30:00Z') } };
  assert.equal(cb.barsFromYahoo(noMatchingQuote).length, 1);

  const oneMonth = makeBars(['2026-10-01', '2026-11-01'], [95, 100]);
  const weekly = makeBars(['2026-03-23', '2026-03-30'], [95, 100]);
  assert.equal(periods.completedPeriodBars(oneMonth, closing, '1mo', Date.parse('2026-11-28T04:00:00Z')).length, 1);
  assert.equal(periods.completedPeriodBars(oneMonth, closing, '1mo', Date.parse('2026-12-01T12:00:00Z')).length, 2);
  const holidayPre = periods.completedPeriodBars(weekly, { meta: { exchangeTimezoneName: 'America/New_York' } }, '1wk', Date.parse('2026-04-03T15:00:00Z'));
  assert.equal(holidayPre.length, 1);
  assert.equal(calendar.resolveMarketCalendarSession({ market: 'US', date: '2026-04-03' }).status, 'closed');
  const holidayLater = periods.completedPeriodBars(weekly, { meta: { exchangeTimezoneName: 'America/New_York' } }, '1wk', Date.parse('2026-04-03T21:00:00Z'));
  assert.equal(holidayLater.length, 2);
  checks.periods = { monthRoll: 'held-until-month-change', weekdayNamed: 'Friday', closedWeekBeforeFridayDefaultClose: holidayPre.length, closedWeekAfterFridayDefaultClose: holidayLater.length };
  const intervalPayload = payload(['2026-11-25','2026-11-25','2026-11-25','2026-11-25','2026-11-25','2026-11-25'], [100,101,null,103,104,105]);
  intervalPayload.timestamps = ['14:30:00Z','15:30:00Z','16:30:00Z','17:30:00Z','18:30:00Z','19:30:00Z'].map((time) => ts('2026-11-25', time));
  intervalPayload.volumes = [100, null, null, 200, 300, 400];
  const singleHour = stockChart.intervalBars(intervalPayload, stockChart.intervalSpec('1h'));
  const grouped = stockChart.intervalBars(intervalPayload, stockChart.intervalSpec('4h'));
  assert.equal(singleHour.length, 5);
  assert.equal(grouped.length, 2);
  assert.equal(grouped[0].close, 104);
  assert.equal(grouped[0].volume, 600);
  assert.deepEqual(stockChart.intervalStructure(singleHour), { short: null, long: null });
  assert.equal(stockChart.intervalSpec('random').id, '1d');
  findings.intradayGroupingCountsObservedBars = { observations: { supported: stockChart.CHART_INTERVALS.map(({ id }) => id),
    expectedWallClockCut: '13:30 ET', missingTime: '11:30 ET', firstGroupClosesWith: '13:30 ET', acceptedHourlyBars: singleHour.length,
    volumeWithMissingData: grouped[0].volume, firstGroup: grouped[0] },
    reproduced: grouped[0].close === 104 && singleHour[1].volume === 0 };

  const raw = makeBars(['2026-11-30','2026-12-01','2026-12-02'], [100,100,100]);
  const aligned = s.settleBarsToCloses(raw, [{ date: raw[0].time, value: 104 }, { date: raw[1].time, value: 106 }, { date: raw[2].time, value: 95 }], 'usdkrw');
  assert.equal(aligned.bars[0].high, 104);
  assert.equal(raw[0].high, 101);
  assert.equal(aligned.bars[1].close, 100);
  const exactPositive = s.settleBarsToCloses([raw[0]], [{ date: raw[0].time, value: 105 }], 'usdkrw');
  const exactNegative = s.settleBarsToCloses([raw[0]], [{ date: raw[0].time, value: 95 }], 'usdkrw');
  findings.mixedBasisAndThreshold = { observations: { bars: aligned.bars, basis: aligned.basis,
    basisText: s.closeBasisLine(aligned.basis), positiveFive: exactPositive.basis, negativeFive: exactNegative.basis },
    reproduced: aligned.basis.apart === 2 && !s.closeBasisLine(aligned.basis).includes('2거래일') && exactPositive.basis === null && exactNegative.basis === null };
  // Both five-percent signs round just outside the binary threshold in this example.
  assert.equal(aligned.basis.apart, 2);

  const stagedFx = payload(dates, [100,100,100,100,100,100], { currency: 'KRW' });
  const rootFx = toolsFor(stagedFx, dates.map((date, index) => ({ date, usdkrw: index === 3 ? 104 : 100 })));
  const priceRange = await runPrice(rootFx, { symbol: 'KRW=X', from: '2026-11-30', to:'2026-12-01' });
  const onlyEnd = await runPrice(rootFx, { symbol: 'KRW=X', sessions: 5, to: '2026-11-27' });
  assert.equal(priceRange.asOf, '2026-12-01 종가');
  assert.match(priceRange.text, /2026-11-30~2026-12-01/);
  findings.periodToolBasisAndSyntheticHigh = { observations: { requested: ['2026-11-30','2026-12-01'], text: priceRange.text, asOf: priceRange.asOf, rawHigh: 101 },
    reproduced: priceRange.text.includes('2026-11-24~2026-12-02') && /구간 고가 104\.00/.test(priceRange.text) };
  findings.endOnlyIgnored = { observations: { to: '2026-11-27', returnedAsOf: onlyEnd.asOf }, reproduced: onlyEnd.asOf === '2026-12-02 종가' };
  assert.match((await runPrice(rootFx, { symbol: 'KRW=X', from: '2026-12-02', to:'2026-12-01' })).error, /시작일/);
  assert.match((await runPrice(rootFx, { symbol: 'FAKE' })).error, /등록되지 않은/);

  const naver = makeBars(['2026-12-01', '2026-12-02'], [70000,71000]).map(({ time, ...bar }) => ({ date: time, ...bar }));
  Date.now = () => Date.parse('2026-12-02T02:00:00Z');
  const krPreviousEnd = { meta: { exchangeTimezoneName: 'Asia/Seoul', currentTradingPeriod: { regular: { end: ts('2026-12-01','06:30:00Z') } } } };
  const krFallback = await d.completedDailyBars({ fetchKrDailyCandles: async () => naver }, '005930.KS', krPreviousEnd);
  const krNoOldClock = await d.completedDailyBars({ fetchKrDailyCandles: async () => naver }, '005930.KS', null);
  findings.fallbackInheritsOldMarketEnd = { observations: { evaluation: new Date(Date.now()).toISOString(),
    previousYahooMarketEnd: '2026-12-01T06:30:00Z', lastWithOldMetadata: krFallback.bars.at(-1).time,
    lastWithoutMetadata: krNoOldClock.bars.at(-1).time, provider: krFallback.payload.transport },
    reproduced: krFallback.bars.at(-1).time === '2026-12-02' && krNoOldClock.bars.at(-1).time === '2026-12-01' };

  Date.now = () => Date.parse(clock);
  const capture = JSON.parse(readFileSync(resolve(source, 'SNDK-current-yahoo.json'), 'utf8')).chart.result[0];
  const transport = { meta: capture.meta, timestamps: capture.timestamp, closes: capture.indicators.quote[0].close, opens: capture.indicators.quote[0].open,
    highs: capture.indicators.quote[0].high, lows: capture.indicators.quote[0].low, volumes: capture.indicators.quote[0].volume };
  const derived = await d.loadCompletedDailyBars(toolsFor(transport), 'SNDK');
  const study = domain.analyzeChart(derived.bars);
  const toolResult = await runPrice(toolsFor(transport), { symbol: 'SNDK', from:'2026-11-02', to:'2026-12-02' });
  assert.equal(study.asOf, '2026-12-02');
  assert.equal(Math.round(study.last.close * 100) / 100, 90.07);
  assert.match(toolResult.text, /변화 -32\.9\d*%|변화 -33\.0%/);
  checks.recoveredSndk = { asOf: study.asOf, last: study.last.close, periodHeadline: toolResult.text.split('\n').slice(0, 2) };
  const publishedGaps = new Set(['2026-11-20','2026-11-23','2026-11-24','2026-11-25','2026-11-27','2026-11-30','2026-12-01']);
  const withGap = structuredClone(transport);
  withGap.closes = withGap.closes.map((value, index) => publishedGaps.has(new Date(withGap.timestamps[index] * 1000).toISOString().slice(0,10)) ? null : value);
  const brokenChart = await d.loadCompletedDailyBars(toolsFor(withGap), 'SNDK');
  const readWithGaps = domain.analyzeChart(brokenChart.bars);
  findings.priorObservedBarUsedAsPreviousSession = { observations: {
    last: readWithGaps.asOf, previousAvailable: readWithGaps.prev.time, gapDates: [...publishedGaps],
    displayDayChangeWithGap: readWithGaps.dayChangePct, displayDayChangeWithAllCloses: study.dayChangePct
  }, reproduced: readWithGaps.prev.time === '2026-11-19' && readWithGaps.dayChangePct !== study.dayChangePct };

  const normal = payload(dates, [100,101,102,103,104,105]);
  const paced = [];
  const root = { _aioFetchYahooChartData: (...args) => new Promise((resolve) => paced.push({ args, resolve })) };
  const abort1 = new AbortController(), abort2 = new AbortController();
  const one = d.requestDailyChartPayload(root, 'NVDA', { signal: abort1.signal });
  const two = d.requestDailyChartPayload(root, 'NVDA', { signal: abort2.signal });
  assert.equal(paced.length, 1);
  abort1.abort();
  assert.equal(await one, null);
  assert.equal(paced[0].args[3].signal.aborted, false);
  paced[0].resolve(normal);
  assert.deepEqual(await two, normal);
  assert.deepEqual(await d.requestDailyChartPayload(root, 'NVDA'), normal);
  assert.equal(paced.length, 1);
  Date.now = () => Date.parse(clock) + 300000;
  const a1 = new AbortController(), a2 = new AbortController();
  const cachedExpired1 = d.requestDailyChartPayload(root, 'NVDA', { signal: a1.signal });
  const cachedExpired2 = d.requestDailyChartPayload(root, 'NVDA', { signal: a2.signal });
  assert.equal(paced.length, 2);
  a1.abort();
  a2.abort();
  assert.equal(await cachedExpired1, null);
  assert.equal(await cachedExpired2, null);
  assert.equal(paced[1].args[3].signal.aborted, true);
  paced[1].resolve(null);
  const fresh = d.requestDailyChartPayload(root, 'NVDA');
  assert.equal(paced.length, 3);
  paced[2].resolve(normal);
  assert.deepEqual(await fresh, normal);
  checks.dailyRequest = { transportCalls: paced.length, sharedWhilePending: true, cancellationOfOne: true, cancellationOfAll: true, cacheBoundaryMs: 300000, retried: true };
} finally {
  Date.now = realNow;
}
writeFileSync(output, JSON.stringify({ source: 'e4a17715db36dc9db2528dcdc3b3509af013ee09', clock, checks, findings }, null, 2) + '\n');
