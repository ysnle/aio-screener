import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [root, data, output] = process.argv.slice(2);
const load = (file) => import(pathToFileURL(resolve(root, file)).href);
const [producer, flow, link, cal, close, historyContract, participation, screener, marketRead] = await Promise.all([
  load('scripts/fetch-kr-investor-flows.mjs'), load('src/domain/market/korea/kr-investor-flows.js'),
  load('src/domain/market/korea/korea-session-link.js'), load('src/domain/market/session/market-calendar.js'),
  load('src/domain/market/session/close-series.js'), load('src/domain/market/indices/history-rows.js'),
  load('src/domain/market/korea/korea-participation.js'), load('src/data/screener-extended.js'),
  load('src/domain/briefing/market-read.js')
]);
const now = Date.parse('2026-12-04T00:47:00Z');
const hashes = {};
const read = (name) => {
  const bytes = readFileSync(resolve(data, name + '.json'));
  hashes[name] = createHash('sha256').update(bytes).digest('hex');
  return JSON.parse(bytes);
};
const source = read('kr-investor-flows'), history = historyContract.readHistoryRows(read('history'));
const view = flow.buildKrInvestorFlowView(source, { nowMs: now });
const artifact = screener.expandScreenerArtifact(read('screener'));
const rowList = Object.entries(artifact.data).map(([sym, row]) => ({ ...row, sym }));
const actualIndex = marketRead.koreaMoveRecord(history, { now });
const model = participation.buildKoreaParticipation({ rows: rowList, nowMs: now, index: actualIndex ? { date: actualIndex.date, d1: actualIndex.d1, d5: actualIndex.d5 } : null });
assert.equal(view.state, 'ok');
assert.equal(model.date, '2026-12-03');
assert.equal(model.observed, 239);
const publicCoverage = view.markets.flatMap((market) => Object.entries(source.markets[market.id].investors).map(([id, item]) => {
  const dates = item.series.map((point) => point.date);
  const expected = cal.openSessionDatesBetween(dates[0], dates.at(-1), { market: 'KR' });
  const trend = market.trends.find((tr) => tr.id === id);
  const sum = (points) => points.reduce((total, point) => total + point.value, 0);
  assert.equal(dates.length, 45);
  assert.deepEqual(dates.slice(1), expected);
  assert.equal(cal.resolveMarketCalendarSession({ market: 'KR', date: dates[0] }).status, 'open');
  assert.equal(trend.sum5, sum(item.series.slice(-5)));
  assert.equal(trend.sum20, sum(item.series.slice(-20)));
  return { market: market.id, id, observations: dates.length, from: dates[0], through: dates.at(-1),
    last: item.series.at(-1).value, sum5: trend.sum5, sum20: trend.sum20 };
}));
const liveNaver = ['KOSPI', 'KOSDAQ'].flatMap((market) => ['20261202', '20261203'].map((ymd) => {
  const date = `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6)}`;
  const parsed = producer.parseNaverTrend(read(`naver-${market}-${ymd}`), date);
  const amounts = Object.fromEntries(Object.entries(source.markets[market.toLowerCase()].investors).map(([id, item]) =>
    [id, item.series.find((point) => point.date === date).value]));
  assert.deepEqual(parsed, { date, ...amounts });
  return { date, market, amounts };
}));
const readClose = (field) => close.buildCloseSeries(history, field, { includeProvenance: true }).find((item) => item.date === model.date);
const publishedLink = link.koreaSessionLink({ history, flows: view });
const kospiForeign = source.markets.kospi.investors.foreign.series;
const trailingForeignWeek = [0, 1, 2, 3].map((lag) => ({
  date: kospiForeign.at(-1 - lag).date,
  amount: kospiForeign.slice(kospiForeign.length - lag - 5, kospiForeign.length - lag).reduce((sum, point) => sum + point.value, 0)
}));
const daysForeign = kospiForeign.slice(-20);
const foreignActivity = { buys: daysForeign.filter((p) => p.value > 0).length, sales: daysForeign.filter((p) => p.value < 0).length,
  trailingForeignWeek, statement: publishedLink.factLines.find((line) => line.startsWith('외국인 수급')) };
assert.equal(foreignActivity.buys, 9);
assert.equal(foreignActivity.sales, 11);
assert.ok(trailingForeignWeek.every((point) => point.amount > 0));
assert.match(foreignActivity.statement, /순매수로 돌아서.*20거래일 이어진 매도/);
const big = link.koreaBigMoveSaid({ history, flows: view, kr: { date: actualIndex.date, move: actualIndex.d1 } });
const valuation = { fx: readClose('usdkrw'), krCloseCut: '2026-12-03T06:30:00Z', localIndex: readClose('kospi'),
  fullWindow: big.text, claims: big.claims };
assert.ok(actualIndex.d1 > 3);
assert.ok(Date.parse(valuation.fx.observedAt) > Date.parse(valuation.krCloseCut));
assert.match(big.text, /원\/달러/);
assert.match(big.text, /외국인/);
assert.equal(publishedLink.state, 'pending');

const before = producer.sessionsToRead(source, Date.parse('2026-12-04T08:59:59Z'));
const after = producer.sessionsToRead(source, Date.parse('2026-12-04T09:00:00Z'));
assert.ok(!before.includes('2026-12-04'));
assert.ok(after.includes('2026-12-04'));
const datedHole = structuredClone(source);
for (const item of Object.values(datedHole.markets.kosdaq.investors)) item.series = item.series.filter((p) => p.date !== '2026-11-06');
const missingMarketPlan = producer.sessionsToRead(datedHole, now);
assert.ok(!missingMarketPlan.includes('2026-11-06'));
const missingInBoth = structuredClone(datedHole);
for (const item of Object.values(missingInBoth.markets.kospi.investors)) item.series = item.series.filter((p) => p.date !== '2026-11-06');
assert.ok(producer.sessionsToRead(missingInBoth, now).includes('2026-11-06'));

const partial = producer.buildKrInvestorFlows({ previous: source, rowsByMarket: { kospi: [{ date: '2026-12-04', individual: 2, foreign: -3, institution: 1 }] },
  errors: ['kosdaq 2026-12-04: HTTP 503'], generatedAt: '2026-12-04T09:10:00Z' });
const partialView = flow.buildKrInvestorFlowView(partial, { nowMs: Date.parse('2026-12-04T09:10:00Z') });
assert.equal(partial.status, 'ok');
assert.equal(partialView.markets[1].date, '2026-12-03');
assert.equal(partialView.markets[1].stale, false);
const stale = producer.buildKrInvestorFlows({ previous: source, errors: ['all failed'], generatedAt: '2026-12-04T09:10:00Z' });
const staleView = flow.buildKrInvestorFlowView(stale, { nowMs: now });
const staleLink = link.koreaSessionLink({ history, flows: staleView });
assert.ok(staleView.sourceStale && staleView.markets.every((item) => item.stale));
assert.deepEqual(staleLink.factLines, publishedLink.factLines);

const gap = structuredClone(source);
const foreign = gap.markets.kospi.investors.foreign;
foreign.series = foreign.series.filter((p) => p.date !== '2026-12-02');
const gapTrend = flow.buildKrInvestorFlowView(gap, { nowMs: now }).markets[0].trends.find((item) => item.id === 'foreign');
assert.equal(gapTrend.sum5, foreign.series.slice(-5).reduce((sum, item) => sum + item.value, 0));
const traceStartGap = foreign.series.slice(-5).map((p) => p.date);
assert.equal(1 + cal.openSessionDatesBetween(traceStartGap[0], traceStartGap.at(-1), { market: 'KR' }).length, 6);
const future = structuredClone(source);
future.markets.kospi.latestDate = '2026-12-07';
const futureMarket = flow.buildKrInvestorFlowView(future, { nowMs: now }).markets[0];
assert.equal(futureMarket.rows[0].value, null);
assert.equal(futureMarket.stale, false);
assert.equal(futureMarket.ageDays, -3);
const parsedZero = producer.parseNaverTrend({ bizdate: '20261203', personalValue: '0', foreignValue: '0', institutionalValue: '0' }, '2026-12-03');
assert.equal(parsedZero, null);
const parsedFailed = producer.parseNaverTrend({ bizdate: '20261203', personalValue: '1', foreignValue: '-', institutionalValue: '0' }, '2026-12-03');
assert.equal(parsedFailed.error, 'field:foreignValue');

const lockedCalc = { ...rowList.find((row) => row.sym === '005930.KS'), sym: '005930.KS',
  factorSessionDate: '2026-12-03', pctSma50: 50, pctSma200: 60, ret1d: 8 };
const compact = [{ ...lockedCalc, sym: '005930.KS' }, { ...lockedCalc, sym: '000660.KS', pctSma50: null, pctSma200: -2 }];
const thinModel = participation.buildKoreaParticipation({ rows: compact, nowMs: now });
assert.equal(thinModel.observed, 2);
assert.equal(thinModel.breadth50.count, 1);
assert.match(thinModel.headline, /2개 중 50일선 위 100/);

writeFileSync(output, JSON.stringify({
  codeRevision: 'e4a17715db36dc9db2528dcdc3b3509af013ee09', dataRevision: 'a8990c996a4fa2dc165a46341bb5d1188d6fb530',
  clock: new Date(now).toISOString(), hashes,
  verified: { source: source.source, sourceStatus: source.status, publicCoverage, liveNaver, valuation, foreignActivity, korea: {
    ...model, evidence: participation.koreaParticipationContext(model), index: actualIndex, sequence: publishedLink.factLines } },
  synthetic: { generationCut: { before, after }, unilateralGap: { date: '2026-11-06', scheduled: missingMarketPlan },
    partial: { dataStatus: partial.status, evidenceLevel: partial.allowedUse, marketDate: partialView.markets[1].date, marketShownAsDelayed: partialView.markets[1].stale },
    stale: { dataStatus: stale.status, allowedUse: stale.allowedUse, factLines: staleLink.factLines }, gap: { actualDates: traceStartGap, sum5: gapTrend.sum5 },
    future: { date: futureMarket.date, ageDays: futureMarket.ageDays, shownAsDelayed: futureMarket.stale, dayFigures: futureMarket.rows.map((row) => row.value) },
    parsedZero, parsedFailed, thinModel: { observed: thinModel.observed, breadth50: thinModel.breadth50, headline: thinModel.headline } }
}, null, 2) + '\n');
