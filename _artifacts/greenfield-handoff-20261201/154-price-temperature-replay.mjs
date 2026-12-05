import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [code, data, suppliers, output] = process.argv.slice(2);
const load = (file) => import(pathToFileURL(resolve(code, file)).href);
const [temperature, producer, yahoo, kr, calendar, historyContract, close, lean, freshness, regimeReader, adapter] = await Promise.all([
  load('src/domain/market/sentiment/market-temperature.js'), load('scripts/build-market-temperature.mjs'),
  load('scripts/lib/yahoo-chart.mjs'), load('scripts/producer/kr-exchange.mjs'),
  load('src/domain/market/session/market-calendar.js'), load('src/domain/market/indices/history-rows.js'),
  load('src/domain/market/session/close-series.js'), load('src/domain/market/regime/market-lean.js'),
  load('src/data/contracts/artifact-freshness.js'), load('src/domain/briefing/market-read.js'), load('src/domain/market/interpretation/inputs.js')
]);
const digests = { data: {}, suppliers: {} };
function read(dir, file, decoded = true) {
  const bytes = readFileSync(resolve(dir, file));
  digests[dir === data ? 'data' : 'suppliers'][file] = createHash('sha256').update(bytes).digest('hex');
  return decoded ? JSON.parse(bytes) : bytes.toString('utf8');
}
const published = read(data, 'market-temperature.json');
const ledger = read(data, 'freshness/refresh-data.json');
const validation = read(data, 'model-validation-status.json');
const stress = read(data, 'stress-outcomes.json');
const recentHistory = historyContract.readHistoryRows(read(data, 'history.json'));
const publicData = read(data, 'data.json');
const macroHistory = read(data, 'macro-history.json');
const clock = '2026-12-04T01:27:00Z';
const now = Date.parse(clock), cutoff = Date.parse(published.generatedAt);
const grade = freshness.ledgerFileState('market-temperature.json', ledger, now);
const marketViews = temperature.TEMPERATURE_MARKETS.map((def) => ({ ...published.markets[def.id], id: def.id, region: def.region }));
assert.deepEqual([...temperature.staleMarketIds(published, marketViews, now, { producer: grade })], []);

function sourceRows(id, suffix = '') {
  const response = read(suppliers, id + '-yahoo' + suffix + '.json').chart.result[0];
  const rows = yahoo.dailyBarsFromChart(response).map(({ date, close }) => [date, close > 0 ? close : null]);
  const last = rows.at(-1);
  const { regularMarketPrice, regularMarketTime, exchangeTimezoneName } = response.meta;
  const usedQuote = last[1] == null && regularMarketPrice > 0 && yahoo.chartSessionDate(regularMarketTime, response.meta) === last[0];
  if (usedQuote) last[1] = regularMarketPrice;
  return { rows, usedQuote, exchangeTimezoneName, regularMarketTime, regularMarketPrice };
}

// Fresh arithmetic over a supplied price vector. Only source parsing and session admission use the project modules.
const rounding = (value, digits = 2) => value == null ? null : Number(value.toFixed(digits));
const sum = (values) => values.reduce((total, value) => total + value, 0);
const mean = (values) => sum(values) / values.length;
function computeRaw(prices) {
  const raw = { trend: [], range: [], rsi: [], calm: [], ret20: [] };
  const changes = prices.map((price, i) => i ? price - prices[i - 1] : 0);
  const logMoves = prices.map((price, i) => i ? Math.log(price / prices[i - 1]) : 0);
  let averageGain = 0, averageLoss = 0;
  for (const [i, price] of prices.entries()) {
    const trendWindow = i < 124 ? [] : prices.slice(i - 124, i + 1);
    const rangeWindow = i < 251 ? [] : prices.slice(i - 251, i + 1);
    const hi = Math.max(...rangeWindow), lo = Math.min(...rangeWindow);
    raw.trend.push(trendWindow.length ? price / mean(trendWindow) - 1 : null);
    raw.range.push(rangeWindow.length && hi > lo ? (price - lo) / (hi - lo) : null);
    const gain = Math.max(changes[i], 0), loss = Math.max(-changes[i], 0);
    if (i >= 1 && i <= 14) { averageGain += gain / 14; averageLoss += loss / 14; }
    else if (i > 14) { averageGain = (13 * averageGain + gain) / 14; averageLoss = (13 * averageLoss + loss) / 14; }
    raw.rsi.push(i < 14 ? null : averageLoss ? 100 - 100 / (1 + averageGain / averageLoss) : averageGain ? 100 : 50);
    const volatilityWindow = i < 20 ? [] : logMoves.slice(i - 19, i + 1);
    const center = mean(volatilityWindow);
    raw.calm.push(volatilityWindow.length ? -Math.sqrt(mean(volatilityWindow.map((move) => (move - center) ** 2))) : null);
    raw.ret20.push(i >= 20 ? price / prices[i - 20] - 1 : null);
  }
  return raw;
}

function rankWindow(values, index, rules) {
  const candidate = values[index];
  if (candidate == null) return null;
  let less = 0, equal = 0, size = 0;
  for (let i = Math.max(0, index - rules.rankWindow + 1); i < index; i += 1) {
    const value = values[i];
    if (value == null) continue;
    size += 1;
    if (value < candidate) less += 1;
    if (value === candidate) equal += 1;
  }
  return size + 1 >= rules.minRankSample ? Math.round((less + 0.5 * equal) / size * 1000) / 10 : null;
}

function describe(values, effectiveN = values.length) {
  const n = values.length;
  if (!n) return { n: 0 };
  const sorted = [...values].sort((a, b) => a - b), center = mean(values);
  const q = (p) => {
    const position = p * (n - 1), lower = Math.floor(position);
    return sorted[lower] + (position - lower) * (sorted[Math.ceil(position)] - sorted[lower]);
  };
  const sd = n > 1 ? Math.sqrt(sum(values.map((value) => (value - center) ** 2)) / (n - 1)) : null;
  return { n, mean: rounding(center), median: rounding(q(0.5)), p10: rounding(q(0.1)),
    hitRate: Math.round(values.filter((value) => value > 0).length / n * 100), sd: rounding(sd),
    se: sd == null ? null : rounding(sd / Math.sqrt(Math.max(1, effectiveN))) };
}

function reconstruct(rows, rules) {
  const prices = rows.map((row) => row[1]), raw = computeRaw(prices);
  const ranked = rows.map((row, index) => Object.fromEntries(Object.entries(raw).map(([id, values]) => [id, rankWindow(values, index, rules)])));
  const hits = (ranks, test) => Object.values(ranks).filter(test).length;
  const stateCounts = ranked.map((ranks) => Object.values(ranks).some((v) => v == null) ? null : {
    cold: hits(ranks, (v) => v <= rules.coldAtOrBelow), hot: hits(ranks, (v) => v >= rules.hotAtOrAbove),
    coldPaths: [['trend', 'range'], ['rsi', 'ret20'], ['calm']].filter((ids) => ids.every((id) => ranks[id] <= rules.coldAtOrBelow)).length,
    hotPaths: [['trend', 'range'], ['rsi', 'ret20'], ['calm']].filter((ids) => ids.every((id) => ranks[id] >= rules.hotAtOrAbove)).length
  });
  const state = (count, usePaths = false) => {
    if (!count) return null;
    const [cold, hot] = usePaths ? [count.coldPaths, count.hotPaths] : [count.cold, count.hot];
    const threshold = usePaths ? 2 : rules.extremeMinComponents;
    return cold >= threshold ? 'cold' : hot >= threshold ? 'hot' : 'none';
  };
  const states = stateCounts.map((count) => state(count));
  const grouped = (kind, series) => {
    const hits = series.flatMap((value, i) => value === kind ? [i] : []);
    return hits.filter((i, pos) => pos === 0 || i - hits[pos - 1] > rules.clusterGapSessions);
  };
  const starts = Object.fromEntries(['cold', 'hot'].map((kind) => [kind, grouped(kind, states)]));
  const start = states.findIndex((item) => item != null);
  const gained = (i, h) => (prices[i + h] / prices[i] - 1) * 100;
  const outcomes = { cold: {}, hot: {}, all: {} }, spanWindows = {};
  for (const kind of ['cold', 'hot']) {
    const clusterStarts = starts[kind];
    outcomes[kind].clusters = clusterStarts.length;
    outcomes[kind].lastStart = rows[clusterStarts.at(-1)]?.[0] ?? null;
    spanWindows[kind] = {};
    for (const h of rules.horizons) {
      const retained = [];
      for (const i of clusterStarts) {
        if (i + h < prices.length && (!retained.length || i - retained.at(-1) >= h)) retained.push(i);
      }
      outcomes[kind]['h' + h] = { ...describe(retained.map((i) => gained(i, h))), spells: clusterStarts.length, nonOverlapping: true };
      spanWindows[kind]['h' + h] = { kept: retained.map((i) => [rows[i][0], rows[i + h][0]]), immature: clusterStarts.filter((i) => i + h >= prices.length).map((i) => rows[i][0]) };
    }
  }
  const sensitivity = {};
  for (const h of rules.horizons) {
    const periods = states.slice(start, states.length - h).map((item, idx) => gained(idx + start, h));
    outcomes.all['h' + h] = describe(periods, periods.length / h);
    const phaseMeans = Array.from({ length: h }, (_, phase) => mean(periods.filter((_, i) => i % h === phase)));
    sensitivity['h' + h] = { overlapping: periods.length, effectiveN: rounding(periods.length / h), phaseMeanMin: rounding(Math.min(...phaseMeans)), phaseMeanMax: rounding(Math.max(...phaseMeans)) };
  }
  const ranks = ranked.at(-1);
  return {
    history: stateCounts.slice(-rules.historySessions).map((c, j) => {
      const [date, price] = rows[j + rows.length - rules.historySessions];
      return [date, rounding(price), c?.cold ?? null, c?.hot ?? null];
    }),
    from: rows[start][0], outcomes, spanWindows, sensitivity, latest: stateCounts.at(-1),
    ranks, raw: Object.fromEntries(Object.entries(raw).map(([id, values]) => [id, rounding(values.at(-1), 6)])),
    firstIndex: start, unrankedAfterStart: states.slice(start).filter((item) => item == null).length,
    pathVsComponent: {
      differentDays: stateCounts.filter((count) => state(count) !== state(count, true)).length,
      state: state(stateCounts.at(-1), true),
      componentClusters: Object.fromEntries(['cold','hot'].map((kind) => [kind, starts[kind].length])),
      pathClusters: Object.fromEntries(['cold','hot'].map((kind) => [kind, grouped(kind, stateCounts.map((c) => state(c, true))).length]))
    }
  };
}

function changedFields(a, b, keys) {
  return keys.filter((key) => JSON.stringify(a[key]) !== JSON.stringify(b[key]));
}

const markets = {};
const ids = temperature.TEMPERATURE_MARKETS.map((def) => def.id);
const keys = ['asOf', 'close', 'change1d', 'state', 'streak', 'components', 'from', 'outcomes', 'month', 'week', 'history', 'gaps'];
const nikkeiOfficial = { date: '2026-12-03', close: 61609.90, url: 'https://indexes.nikkei.co.jp/en/nkave/archives/data?list=daily' };
let spxCloses;
for (const id of ids) {
  const p = published.markets[id], long = sourceRows(id), short = sourceRows(id, '-short');
  const inShort = new Map(short.rows.filter(([, price]) => price != null));
  const fills = long.rows.filter(([date, price]) => price == null && inShort.has(date)).map(([date]) => date);
  const raw = long.rows.map(([date, price]) => [date, price ?? inShort.get(date) ?? null]);
  const exchange = ['kospi','kosdaq'].includes(id) ? kr.parseKrDailySeries(read(suppliers, id + '-naver.txt', false)).map(({ date, close }) => [date, close]) : [];
  const rawMerge = producer.mergeSessions(raw, exchange, id, cutoff);
  const providerOnly = { ...temperature.buildMarketTemperature(rawMerge.rows), gaps: rawMerge.gaps };
  const providerDifferences = changedFields(p, providerOnly, keys);
  const officialUsed = id === 'nikkei' && rawMerge.gaps.includes(nikkeiOfficial.date);
  const { rows, gaps } = officialUsed ?
    producer.mergeSessions(raw, [[nikkeiOfficial.date, nikkeiOfficial.close]], id, cutoff) : rawMerge;
  if (id === 'spx') spxCloses = rows;
  const rebuilt = { ...temperature.buildMarketTemperature(rows), gaps };
  const matches = changedFields(p, rebuilt, keys);
  const independent = reconstruct(rows, published.rules);
  const independentCompared = {
    componentRankDifferences: rebuilt.components.filter(({ id, score }) => independent.ranks[id] !== score).map(({ id }) => id),
    componentRawDifferences: rebuilt.components.filter(({ id, raw }) => independent.raw[id] !== raw).map(({ id }) => id),
    historyDifferences: rebuilt.history.filter((row, i) => row.join() !== independent.history[i].join()).length,
    outcomeDifferences: Object.fromEntries(['cold','hot','all'].map((kind) => [kind, changedFields(rebuilt.outcomes[kind], independent.outcomes[kind], Object.keys(rebuilt.outcomes[kind]))]))
  };
  assert.equal(independent.from, rebuilt.from);
  const screen = new Map(close.buildCloseSeries(recentHistory, id, { includeProvenance: true }).map((point) => [point.date, point]));
  const matched = p.history.filter(([date]) => screen.has(date));
  const providerByDate = new Map(rows);
  const differences = matched.filter(([date, price]) => Math.abs(screen.get(date).value - price) > 0.011)
    .map(([date, price]) => ({ date, temperature: price, supplier: providerByDate.get(date), history: screen.get(date) }));
  markets[id] = { published: { asOf: p.asOf, close: p.close, state: p.state, cold: p.cold, hot: p.hot, coldPaths: p.coldPaths, hotPaths: p.hotPaths, streak: p.streak, components: p.components, outcomes: p.outcomes },
    supplier: { exchangeTimezoneName: long.exchangeTimezoneName, bars: raw.length, usedQuote: long.usedQuote, shortQuote: short.usedQuote,
      sourceTail: long.rows.slice(-4), shortTail: short.rows.slice(-4), usedShortDates: fills, unresolvedEmpty: raw.filter((row) => row[1] == null).length,
      providerOnly: { last: rawMerge.rows.at(-1), gaps: rawMerge.gaps, differingFields: providerDifferences },
      officialAdded: officialUsed ? nikkeiOfficial : null, observed: rows.length, first: rows[0][0], latest: rows.at(-1),
      exchangeCount: exchange.length, gaps, differingFields: matches },
    independentCompared, from: independent.from, unrankedAfterStart: independent.unrankedAfterStart,
    sensitivity: independent.sensitivity, pathVsComponent: independent.pathVsComponent, spanWindows: independent.spanWindows,
    crossHistory: { compared: matched.length, differences: differences.length, tail: differences.slice(-4) }
  };
}
assert.equal(Object.values(markets).reduce((count, row) => count + row.supplier.observed, 0), 41475);
assert.equal(Object.values(markets).reduce((count, row) => count + row.crossHistory.compared, 0), 1140);
assert.equal(Object.values(markets).reduce((count, row) => count + row.crossHistory.differences, 0), 1);
for (const [id, market] of Object.entries(markets)) {
  assert.deepEqual(market.supplier.differingFields, [], id);
  assert.deepEqual(market.independentCompared, { componentRankDifferences: [], componentRawDifferences: [], historyDifferences: 0,
    outcomeDifferences: { cold: [], hot: [], all: [] } }, id);
}

// History and presentation boundary cases, without modifying source or public files.
const spx = published.markets.spx;
const admitted = producer.mergeSessions([['2026-11-27', 100], ['2026-11-28', 102], ['2026-12-01', null], ['2026-12-02', 104]], [], 'spx', now);
assert.deepEqual(admitted.rows.map(([date]) => date), ['2026-11-27', '2026-11-28', '2026-12-02']);
assert.notEqual(calendar.resolveMarketCalendarSession({ market: 'US', date: '2026-11-28' }).status, 'open');
const noRollback = producer.nextMarketBody({ asOf: '2026-12-02' }, spx);
assert.equal(noRollback.body, spx);
assert.equal(noRollback.retained, true);
const sameDayReplacement = producer.nextMarketBody({ asOf: spx.asOf, close: 1 }, spx);
assert.equal(sameDayReplacement.retained, false);
const spxGap = producer.mergeSessions(spxCloses.slice(-1200).map(([date, price]) => [date, date === '2026-12-02' ? null : price]), [], 'spx', cutoff);
const spxGapModel = temperature.buildMarketTemperature(spxGap.rows);
assert.deepEqual(spxGap.gaps, ['2026-12-02']);
assert.equal(spxGapModel.change1d, 0.024);
const flatPatchRows = spxCloses.slice(-1300).map(([date, price], index, source) =>
  [date, index >= 600 && index < 930 ? source[599][1] : price]);
const flatPatch = temperature.buildMarketTemperature(flatPatchRows);
const flatPatchReplay = reconstruct(flatPatchRows, published.rules);
const rankMissing = flatPatchReplay.unrankedAfterStart;
assert.ok(rankMissing > 0);
assert.equal(flatPatch.outcomes.all.h63.n, 1300 - flatPatchReplay.firstIndex - 63);
const staleUs = { ...marketViews.find((x) => x.id === 'spx'), asOf: '2026-12-01' };
const atLiveGrade = (fixture, views = marketViews) => [...temperature.staleMarketIds(fixture, views, now, { producer: 'current' })];
assert.ok(!atLiveGrade(published, [staleUs, ...marketViews.slice(1)]).includes('spx'));
assert.deepEqual(atLiveGrade({ ...published, retained: ['spx'] }, [staleUs, ...marketViews.slice(1)]), ['spx']);
const future = { ...published, markets: { ...published.markets, spx: { ...spx, asOf: '2026-12-04' } } };
const regime = regimeReader.buildMarketRegime(adapter.regimeMarketInput({ history: recentHistory, macroHistory, nowMs: now,
  macro: publicData.macro, fearGreed: publicData.fearGreed, aaii: publicData.marketSurveys?.aaii }));
assert.equal(regime.asOf, '2026-12-03');
const currentLean = lean.buildMarketLean({ regime, stress, temperature: published, vix: 18.46, validation });
const futureLean = lean.buildMarketLean({ regime, temperature: future, vix: 18.46, validation });
const futureSpx = futureLean.us.items.find((row) => row.id === 'temp-spx');
assert.match(futureSpx.text, /12\/4 기준/);
const fallback = lean.buildMarketLean({ regime, temperature: published, validation });
assert.match(fallback.us.read, /1990년 이후/);
assert.equal(spx.from, '1991-12-26');
const datedRisk = new Date('2026-12-04T07:00:00Z').toISOString();
const japaneseDateShift = atLiveGrade({ ...published, retained: ['nikkei'], generatedAt: datedRisk },
  marketViews.map((item) => item.id === 'kospi' || item.id === 'kosdaq' ? { ...item, asOf: '2026-12-04' } : item));
assert.deepEqual(japaneseDateShift, ['nikkei']);

const evidence = { codeRevision: 'e4a17715db36dc9db2528dcdc3b3509af013ee09',
  dataRevision: '7046e93fc25e3ee2164dbfb7530d074773c27f2f', clock, generatedAt: published.generatedAt, grade,
  ledger: ledger.artifacts['market-temperature.json'], digests, markets,
  direction: { current: currentLean.us, currentAiContext: lean.renderMarketLeanContext(currentLean), futureSpx, fallback: fallback.us.read, fallbackFrom: spx.from },
  cases: { admitted, noRollback: { asOf: noRollback.body.asOf, retained: noRollback.retained }, sameDayReplacement, staleUs: staleUs.asOf,
    missingPrior: { gaps: spxGap.gaps, from: spxGap.rows.at(-2)[0], to: spxGapModel.asOf, displayedAsOneDay: spxGapModel.change1d, publishedOneDay: spx.change1d },
    unrankedIncluded: { missingRank: rankMissing, allStarts: flatPatch.outcomes.all.h63.n, from: flatPatch.from },
    unretainedStale: atLiveGrade(published, [staleUs, ...marketViews.slice(1)]), japaneseDateShift }
};
writeFileSync(output, JSON.stringify(evidence, null, 2) + '\n');
console.log(JSON.stringify(Object.fromEntries(ids.map((id) => [id, {
  observed: markets[id].supplier.observed, date: markets[id].supplier.latest[0], officialSubset: markets[id].supplier.exchangeCount,
  differences: markets[id].supplier.differingFields, independent: markets[id].independentCompared, pathVsComponent: markets[id].pathVsComponent
}]))));
