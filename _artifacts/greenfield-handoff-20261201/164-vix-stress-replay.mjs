import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [root, sources, output] = process.argv.slice(2);
const load = (file) => import(pathToFileURL(resolve(root, file)).href);
const [yahoo, stress, bands, historyModule, close, vol, rebound, sentiment, facts, marketRead, opts, screen, tools, previous] = await Promise.all([
  load('scripts/lib/yahoo-chart.mjs'), load('src/domain/market/signal/stress-outcomes.js'),
  load('src/domain/market/signal/vix-band-record.js'), load('src/domain/market/indices/history-rows.js'),
  load('src/domain/market/session/close-series.js'), load('src/domain/market/sentiment/volatility-state.js'),
  load('src/domain/market/story/rebound.js'), load('src/domain/market/sentiment/sentiment-model.js'),
  load('src/ai/context/record-fact-lines.js'), load('src/domain/briefing/market-read.js'),
  load('scripts/build-stress-outcomes.mjs'), load('scripts/lib/screen-reading.mjs'),
  load('src/ai/tools/market-tools.js'), load('.cache/greenfield-audit-e4a17715d/src/domain/market/sentiment/sentiment-model.js')
]);
const hashes = {};
function read(name, dir = sources) {
  const bytes = readFileSync(resolve(dir, name + '.json'));
  hashes[name] = createHash('sha256').update(bytes).digest('hex');
  return JSON.parse(bytes);
}
const deployment = read('pages-deployment');
const published = read('pages-public-data-stress-outcomes');
const history = historyModule.readHistoryRows(read('pages-public-data-history'));
const local = read('stress-outcomes', resolve(root, 'public-data'));
read('history', resolve(root, 'public-data'));
assert.equal(hashes['pages-public-data-history'], hashes.history);
assert.equal(hashes['pages-public-data-stress-outcomes'], hashes['stress-outcomes']);
assert.equal(deployment.appRevision, 'v60.85');
assert.equal(deployment.sourceSha, '8ea50e45e7fc7920e2c064e3e18199c354e07702');
const provider = (id) => yahoo.positiveCloseRows(yahoo.dailyBarsFromChart(read(id).chart.result[0]))
  .filter(([date]) => date < published.generatedAt.slice(0, 10));
const spx = provider('GSPC'), vix = provider('VIX');
const calculated = stress.buildStressOutcomes(spx, vix);
for (const [key, value] of Object.entries(calculated)) assert.deepEqual(value, published[key], key);
assert.deepEqual(local, published);

// Independent outcome arithmetic, using source rows keyed by exact date.
const spread = [15, 20, 25, 30, 40], ids = ['calm','normal','elevated','high','stress','panic'];
const vixMap = new Map(vix), spxMap = new Map(spx);
assert.equal(vixMap.size, vix.length);
assert.equal(spxMap.size, spx.length);
const pickBand = (value) => ids[spread.filter((edge) => value >= edge).length];
const round = (value, digits = 2) => Number(value.toFixed(digits));
const after = (start, end) => (spx[end][1] / spx[start][1] - 1) * 100;
const events = spx.flatMap(([date], i) => vixMap.has(date) ? [{ date, index: i, band: pickBand(vixMap.get(date)) }] : []);
const groups = Object.fromEntries(ids.map((id) => [id, events.filter((event) => event.band === id)]));
const outcomesAt = (group, h) => group.filter((event) => event.index + h < spx.length).map(({ index }) => ({
  index, ret: after(index, index + h),
  dd: Math.min(0, ...spx.slice(index + 1, index + h + 1).map((_, k) => after(index, index + k + 1)))
}));
const quantile = (a, p) => {
  const j = (a.length - 1) * p, lower = Math.floor(j), upper = Math.ceil(j);
  return a[lower] + (j - lower) * (a[upper] - a[lower]);
};
function allWindows(rows, h) {
  const a = rows.map((row) => row.ret).sort((a, b) => a - b), n = a.length;
  const mean = a.reduce((sum, value) => sum + value, 0) / n;
  const sd = Math.sqrt(a.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (n - 1));
  return { n, mean: round(mean), median: round(quantile(a, .5)), hitRate: round(a.filter((value) => value > 0).length / n * 100, 1) ,
    p10: round(quantile(a, .1)), p90: round(quantile(a, .9)), sd: round(sd), nEff: round(n / h, 1),
    se: round(sd / Math.sqrt(Math.max(1, n / h))) };
}
function nonOverlap(rows, horizon, initial = -Infinity) {
  const selected = [];
  let previous = initial - horizon;
  for (const row of rows) {
    if (row.index < previous + horizon) continue;
    selected.push(row);
    previous = row.index;
  }
  return selected;
}
function riskStats(rows, selected) {
  const values = selected.map((row) => row.ret).sort((a, b) => a - b);
  const count = (predicate) => selected.filter(predicate).length;
  const drawdownCases = count((row) => row.dd <= -5), upCases = count((row) => row.ret > 0);
  return { horizon: 21, drawdownAtPct: -5, days: rows.length, cases: selected.length, drawdownCases,
    drawdownShare: round(drawdownCases / selected.length * 100, 1), upCases, upShare: round(upCases / selected.length * 100, 1),
    median: round(quantile(values, .5)), p05: round(quantile(values, .05)) };
}
function runLengths(group) {
  const runs = [];
  for (const event of group) {
    const run = runs.at(-1);
    if (run && event.index - run.last === 1) { run.length += 1; run.last = event.index; }
    else runs.push({ first: event.index, last: event.index, length: 1 });
  }
  return { episodes: runs.length, clusters: runs.filter((run, i) => i === 0 || run.first - runs[i - 1].last > 21).length,
    shortRuns: runs.filter((run) => run.length <= 3).length };
}
const comparisons = {};
for (const [id, group] of Object.entries({ all: events, ...groups })) {
  const one = outcomesAt(group, 21), three = outcomesAt(group, 63);
  const selected = nonOverlap(one, 21);
  const overlapping = { 21: allWindows(one, 21), 63: allWindows(three, 63) };
  const risk = riskStats(one, selected);
  const reference = id === 'all' ? { horizons: published.all, risk: published.allRisk } : published.bands.find((row) => row.id === id);
  assert.deepEqual(overlapping, reference.horizons, id + ' overlapping');
  assert.deepEqual(risk, reference.risk, id + ' disjoint');
  const runs = id === 'all' ? null : runLengths(group);
  if (runs) for (const [key, value] of Object.entries(runs)) assert.equal(value, reference[key], id + ' ' + key);
  const offsetResults = Array.from({ length: 21 }, (_, offset) => riskStats(one, nonOverlap(one, 21, one[0].index + offset)));
  const span = (key) => [Math.min(...offsetResults.map((row) => row[key])), Math.max(...offsetResults.map((row) => row[key]))];
  comparisons[id] = { overlapping, risk, runs, shiftedFirstStart: { drawdownShare: span('drawdownShare'), upShare: span('upShare'), cases: span('cases') },
    firstThree: selected.slice(0, 3).map((row) => ({ from: spx[row.index][0], through: spx[row.index + 21][0], dd: round(row.dd), ret: round(row.ret) })) };
}
assert.equal(events.length, 9295);
assert.equal(comparisons.normal.risk.cases, 236);
assert.equal(comparisons.normal.risk.drawdownCases, 38);
assert.equal(comparisons.all.risk.cases, 442);
assert.equal(comparisons.panic.risk.drawdownCases, 11);

// Boundary counterexamples use no live user data or requests.
const dates = spx.slice(-90).map(([date]) => date);
const onlyCalm = (positions) => positions.map((index) => [dates[index], 12]);
const short = dates.slice(0, 40).map((day, i) => [day, 100 + i]);
const missingVix = stress.buildStressOutcomes(short, onlyCalm([0, 1, 3, 4]));
assert.equal(missingVix.bands[0].episodes, 1);
assert.equal(missingVix.bands[0].shortRuns, 0);
const duplicated = stress.buildStressOutcomes([short[0], ...short], onlyCalm([0]));
assert.equal(duplicated.days, 2);
assert.equal(duplicated.bands[0].risk.days, 2);
assert.equal(duplicated.bands[0].risk.cases, 1);
const shortened = short.filter(([date]) => date !== dates[4]);
const missingSpx = stress.buildStressOutcomes(shortened, onlyCalm([0]));
assert.equal(missingSpx.bands[0].horizons['21'].mean, 22);
const wrongStatus = { ...published, status: 'unavailable', schemaVersion: 'unused.v0' };
assert.equal(bands.vixBandRecord(wrongStatus, 18.46).state, 'current');
const futureRecord = { ...published, generatedAt: '2026-12-27T00:00:00Z' };
assert.equal(opts.skipRebuild(futureRecord, Date.parse('2026-12-04T12:10:00Z')), true);
const nearThreshold = bands.vixBandRiskLine(bands.vixBandRecord(published, 19.97));
assert.match(nearThreshold.text, /VIX 20\.0\(15~20 구간\)/);
const closeBasis = close.closeBasis(history);
const today = vol.volatilityState(history);
assert.equal(closeBasis, '2026-12-03');
assert.equal(today.level.value, 18.46);
const latestRecord = bands.vixBandRecord(published, today.level.value);
const todayLine = bands.vixBandRiskLine(latestRecord);
assert.match(todayLine.text, /236개 중 38개, 평소 16%/);
const rootInput = { _aioHistory: history, _aioStressOutcomes: published, fetch: async () => { throw new Error('offline replay'); } };
const tool = tools.MARKET_TOOLS.find((item) => item.name === 'scenario_record');
const usedTool = await tool.run({ id: 'vix' }, { root: rootInput });
assert.match(usedTool.text, /236번 중 38번, 평소 16%/);
const noVixOn = (list, start) => list.map((row) => row.date >= start ? { ...row, vix: null } : row);
const oldVixHistory = noVixOn(history, '2026-11-30');
assert.equal(vol.volatilityState(oldVixHistory), null);
const selection = close.buildCloseSeries(oldVixHistory, 'vix', { through: close.closeBasis(oldVixHistory) }).at(-1);
assert.equal(selection.date, '2026-11-27');
const oldVixTool = await tool.run({ id: 'vix' }, { root: { ...rootInput, _aioHistory: oldVixHistory } });
assert.match(oldVixTool.text, /2026-11-27 종가/);

// Recreate all cutoffs present in the published close history and compare the episode filter between product versions.
const spxHistory = close.buildCloseSeries(history, 'spx', { through: closeBasis });
const vixHistory = new Map(close.buildCloseSeries(history, 'vix', { through: closeBasis }).map((row) => [row.date, row.value]));
let retestCount = 0, filteredCount = 0, noVix = 0;
const changes = [];
for (const item of spxHistory) {
  const date = item.date;
  const available = history.filter((row) => row.date <= date);
  const interim = vol.volatilityState(available, { through: date });
  if (!interim) { noVix += 1; continue; }
  if (!interim.retest) continue;
  retestCount += 1;
  const low = rebound.episodeLowOf(available, date);
  const filtered = rebound.currentRetest(interim.retest, low?.date);
  if (!filtered) filteredCount += 1;
  const old = previous.buildSentimentModel({ history: available, now: Date.parse(date + 'T22:30:00Z') }).cards.find((row) => row.id === 'term').retest;
  const next = sentiment.buildSentimentModel({ history: available, now: Date.parse(date + 'T22:30:00Z') }).cards.find((row) => row.id === 'term').retest;
  if (old?.date !== next?.date) changes.push({ date, low: low?.date, old: old?.date, latest: next?.date ?? null });
}
assert.equal(today.retest.date, '2026-11-17');
assert.equal(today.retest.refuted.date, '2026-11-19');
assert.equal(rebound.episodeLowOf(history, closeBasis).date, '2026-11-20');
const input = { history, now: Date.parse('2026-12-04T12:10:00Z') };
const currentSentiment = sentiment.buildSentimentModel(input);
const oldSentiment = previous.buildSentimentModel(input);
const modelRegime = marketRead.buildMarketRegime(input);
const screenFacts = screen.buildScreenPacket('sentiment', { inputs: input, regime: modelRegime });
assert.equal(oldSentiment.cards.find((row) => row.id === 'term').retest.date, '2026-11-17');
assert.equal(currentSentiment.cards.find((row) => row.id === 'term').retest, null);
assert.ok(screenFacts && !screenFacts.lines.some((line) => line.startsWith('S&P 500 저점 재시험')));
const equalLow = dates.slice(0, 70).map((date, i) => ({ date, spx: i === 69 ? 99 : i === 50 || i === 68 ? 100 : 110,
  vix: i === 50 ? 30 : i === 68 ? 35 : i === 69 ? 25 : 20 }));
const equalRetest = vol.volatilityState(equalLow).retest;
assert.equal(equalRetest.date, equalLow[69].date);
assert.equal(equalRetest.priorLow.date, equalLow[50].date);
assert.equal(equalRetest.state, 'unconfirmed');

const result = { codeRevision: '26ef8ce40fb057d454fc5e9f8db15242877c725c', observedGit: '9b828d6531ff32dcb8c92f891fc5ab53887a75a2',
  deployment: { appRevision: deployment.appRevision, sourceSha: deployment.sourceSha, deployedAt: deployment.deployedAt, deploymentRunId: deployment.deploymentRunId },
  hashes, source: { spx: spx.length, vix: vix.length, matched: events.length, from: events[0].date, to: events.at(-1).date,
    vixOnly: vix.filter(([date]) => !spxMap.has(date)).map(([date]) => date) },
  comparisons, today: { date: closeBasis, level: today.level, bandRisk: todayLine, lede: bands.vixBandLedeSaid(latestRecord).text,
    frequencyLines: facts.vixBandFrequencyLines(latestRecord, { date: closeBasis }), scenarioTool: usedTool },
  retests: { spxDates: spxHistory.length, vixDates: vixHistory.size, cutoffsWithRetest: retestCount,
    cutoffsNotCurrent: filteredCount, missingVix: noVix, v60_84To85: { count: changes.length, first: changes.slice(0, 4), last: changes.slice(-4) },
    latestRaw: today.retest, latestEpisodeLow: rebound.episodeLowOf(history, closeBasis), latestShown: currentSentiment.cards.find((row) => row.id === 'term').retest },
  counterexamples: { missingVixRun: { day: dates[2], reportedEpisodes: missingVix.bands[0].episodes,
    reportedShortRuns: missingVix.bands[0].shortRuns, expectedContiguousEpisodes: 2 },
    duplicateDate: { joinedDays: duplicated.days, risk: duplicated.bands[0].risk },
    missingSpx: { day: dates[4], end: dates[22], reportedReturn: missingSpx.bands[0].horizons['21'].mean, requestedSessions: 21, observedSessions: 22 },
    mismatchedStatus: { input: wrongStatus.status, inputSchema: wrongStatus.schemaVersion, admitted: bands.vixBandRecord(wrongStatus, 18.46).state },
    futurePublisherClock: futureRecord.generatedAt, roundedBand: nearThreshold, oldVix: { indexBasis: closeBasis, selection, tool: oldVixTool },
    equalLow: { selected: equalRetest, mostRecentEqualLow: equalLow[68].date, recentGap: 1 } }
};
writeFileSync(output, JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ version: deployment.appRevision, matches: events.length, retest: result.retests,
  selectionSensitivity: Object.fromEntries(Object.entries(comparisons).map(([id, row]) => [id, row.shiftedFirstStart])) }));
