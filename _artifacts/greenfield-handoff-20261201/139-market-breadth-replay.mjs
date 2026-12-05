import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [root, data, output] = process.argv.slice(2);
const load = (file) => import(pathToFileURL(resolve(root, file)).href);
const [historyContract, producer, snap, breadth, signals, movers, overview, boards, ai, marker, close, screenerContract] = await Promise.all([
  load('src/domain/market/indices/history-rows.js'), load('scripts/producer/screener-breadth.mjs'),
  load('src/domain/market/breadth/breadth-snapshot.js'), load('src/domain/market/breadth/screener-breadth.js'),
  load('src/domain/market/breadth/breadth-signals.js'), load('src/domain/market/breadth/movers.js'),
  load('src/domain/briefing/market-read.js'), load('src/ui/components/breadth-board.js'), load('src/ai/context/market-content.js'),
  load('src/domain/market/breadth/breadth-markers.js'), load('src/domain/market/session/close-series.js'),
  load('src/data/screener-extended.js')
]);
const docs = new Map();
const read = (name) => {
  const bytes = readFileSync(resolve(data, name + '.json'));
  docs.set(name, createHash('sha256').update(bytes).digest('hex'));
  return JSON.parse(bytes);
};
const now = Date.parse('2026-12-04T00:27:00Z');
const h = historyContract.readHistoryRows(read('history'));
const c = read('breadth-contributors'), s = read('screener'), sp = read('sp500-weights');
const hByDate = new Map(h.map((row) => [row.date, row]));
const fields = { up4: 'breadthUp4', down4: 'breadthDown4', newHigh: 'breadthNewHighs', newLow: 'breadthNewLows' };
const frozen = (date) => now - Date.parse(`${date}T00:00:00Z`) > producer.BREADTH_REVISION_DAYS * 86400000;
const publicPairs = c.sessions.flatMap((session) => Object.entries(fields).map(([key, field]) => {
  const row = hByDate.get(session.date);
  const meta = row?.fieldMeta?.[field];
  const own = key.endsWith('4') ? session.eligible.movers : session.eligible.highLow;
  const listCount = session.signals[key].length;
  return { date: session.date, key, history: row?.[field] ?? null, contributor: session.counts[key], historyEligible: meta?.eligible ?? null,
    contributorEligible: own, listCount, sameScope: meta?.universeScope === session.universeScope, outsideRevisionWindow: frozen(session.date) };
}));
const mismatches = publicPairs.filter((p) => p.history !== p.contributor);
const eligibilityMismatches = publicPairs.filter((p) => p.historyEligible !== p.contributorEligible);
assert.equal(publicPairs.length, 80);
assert.equal(mismatches.length, 10);
assert.equal(new Set(mismatches.map((p) => p.date)).size, 8);
assert.equal(eligibilityMismatches.length, 56);
assert.ok(eligibilityMismatches.every((p) => p.outsideRevisionWindow));
assert.ok(mismatches.every((p) => p.outsideRevisionWindow && p.sameScope));
assert.ok(publicPairs.every((p) => p.listCount === Math.min(p.contributor, 80)));
const current = s.breadth.segments.sp500;
const currentHistory = hByDate.get(c.sessions.at(-1).date);
const basis = close.closeBasis(h);
const f = {
  sp500Constituents: sp.rows.length,
  scopedUniverse: current.universe,
  windows: [[20, current.above20, current.eligibleByWindow.d20], [50, current.above50, current.eligibleByWindow.d50],
    [200, current.above200, current.eligibleByWindow.d200]].map(([n, pct, eligible]) => ({
      n, pct, eligible, historyValue: currentHistory[`breadth${n}`], historyEligible: currentHistory.fieldMeta[`breadth${n}`].eligible,
      candidateNumerators: Array.from({ length: eligible + 1 }, (_, count) => count).filter((count) => Number((count / eligible * 100).toFixed(1)) === pct)
    })),
  direction: { advances: current.advances, declines: current.declines, unchanged: current.unchanged, compared: current.advances + current.declines,
    ratio: current.advanceRatio, aiEligible: snap.buildBreadthSnapshot(h).cards.find((item) => item.id === 'advance').eligible },
  currentContributors: c.sessions.at(-1).counts, generateTime: c.generatedAt,
  snapshot: snap.buildBreadthSnapshot(h), axis: overview.buildMarketRegime({ history: h }).axes.find((row) => row.id === 'breadth'),
  publicAiContext: ai.buildMarketContentContext({ query: '시장 폭과 신고가', history: h }).split('\n').slice(0, 10)
};
assert.equal(basis, '2026-12-03');
assert.ok(f.windows.every((w) => w.pct === w.historyValue && w.eligible === w.historyEligible && w.candidateNumerators.length === 1));
assert.equal(Number((f.direction.advances / f.direction.compared).toFixed(4)), f.direction.ratio);
assert.equal(f.direction.aiEligible - f.direction.compared, f.direction.unchanged);

const registry = read('screener-universe');
const memberSymbols = new Set(sp.rows.map((row) => row.sym));
const secondary = registry.universe.filter((row) => memberSymbols.has(row.sym) && row.shareClassOf);
const secondarySymbols = new Set(secondary.map((row) => row.sym));
const marketRows = Object.entries(screenerContract.expandScreenerArtifact(s).data).filter(([symbol, row]) =>
  memberSymbols.has(symbol) && !secondarySymbols.has(symbol) && row.factorSessionDate === basis);
const rowCounts = (key) => {
  const eligible = marketRows.filter(([, row]) => Number.isFinite(row[key]));
  return { eligible: eligible.length, up: eligible.filter(([, row]) => row[key] > 0).length,
    down: eligible.filter(([, row]) => row[key] < 0).length,
    same: eligible.filter(([, row]) => row[key] === 0).length,
    missing: marketRows.filter(([, row]) => !Number.isFinite(row[key])).map(([symbol]) => symbol) };
};
const factors = Object.fromEntries(['pctSma20', 'pctSma50', 'pctSma200', 'ret1d'].map((key) => [key, rowCounts(key)]));
const sndkRow = marketRows.find(([symbol]) => symbol === 'SNDK')[1];
const sndkUp = c.sessions.at(-1).signals.up4.find((row) => row.symbol === 'SNDK');
assert.deepEqual([...secondarySymbols], ['GOOG', 'FOX', 'NWS']);
assert.equal(marketRows.length, current.eligible);
assert.deepEqual([20, 50, 200].map((n) => factors[`pctSma${n}`].up), [302, 319, 306]);
assert.deepEqual(factors.ret1d, { eligible: 498, up: 257, down: 237, same: 4, missing: ['SNDK'] });
assert.equal(sndkRow.ret1d, null);
assert.equal(sndkRow.providerMissingSessions.length, 8);
assert.equal(sndkUp.dayChangePct, 7.13);
f.factorRows = { secondary: secondary.map(({ sym, shareClassOf }) => [sym, shareClassOf]), counts: factors,
  priceLevelBasis: 'raw-close per priceLevelFactors', breadthBasis: 'adjusted-close per computeScreenerBreadth',
  sndk: { factorSessionDate: sndkRow.factorSessionDate, ret1d: sndkRow.ret1d, providerMissingSessions: sndkRow.providerMissingSessions, up4: sndkUp } };

const usa = producer.AIO_US_SCOPE, names = producer.SP500_SCOPE;
const md = (scope, eligible, universe, observationRelation) => ({ universeScope: scope, eligible, universe, observationRelation });
const lagged = [
  { date: '2026-11-30', spx: 100, breadth50: 30, breadthNewHighs: 10, breadthNewLows: 5, fieldMeta: { breadth50: md(names, 450, 500) } },
  { date: '2026-12-01', spx: 101, breadth50: 80, fieldMeta: { breadth50: md(usa, 800, 850, 'provisional-session-close') } }
];
const laggedSnap = snap.buildBreadthSnapshot(lagged), laggedScope = breadth.breadthScopeOf(lagged);
const laggedAi = ai.buildMarketContentContext({ query: '시장 폭', history: lagged });
assert.equal(laggedSnap.asOf, '2026-11-30');
assert.equal(laggedSnap.laggingFrom, '2026-12-01');
assert.equal(laggedScope.sp500, false);
assert.match(laggedAi, /AIO 미국 수집 표본의 시장 폭.*2026-11-30/);
assert.match(laggedAi, /판정 450개 \/ 대상 500개/);
const crossedScope = [
  { date: '2026-11-30', spx: 100, breadth50: 70, fieldMeta: { breadth50: md(names, 450, 500) } },
  { date: '2026-12-01', spx: 101, breadth50: 80, breadth200: 65, fieldMeta: { breadth50: md(usa, 800, 850, 'provisional-session-close'), breadth200: md(names, 440, 500) } }
];
const crossedAi = ai.buildMarketContentContext({ query: '시장 폭', history: crossedScope });
assert.match(crossedAi, /AIO 미국 수집 표본의 시장 폭.*2026-12-01/);
assert.match(crossedAi, /판정 440개 \/ 대상 500개/);
const mixedDate = [
  { date: '2026-11-30', spx: 100, breadth200: 65, breadthNewLows: 2, breadthNewHighs: 10 },
  { date: '2026-12-01', spx: 101, breadth50: 65, breadthNewHighs: 20 }
];
const mixedAxis = overview.buildMarketRegime({ history: mixedDate }).axes.find((row) => row.id === 'breadth');
const mixedCard = boards.buildBreadthCards(mixedDate).find((item) => item.id === 'hl');
assert.equal(mixedAxis.state, 'favorable');
assert.equal(mixedAxis.basisStatus, 'aligned');
assert.equal(mixedCard.series.at(-1).date, '2026-11-30');
assert.equal(mixedCard.series.at(-1).value, 8);
assert.equal(mixedCard.latest, '신고가 20, 신저가 2');
const bState = (values) => overview.buildMarketRegime({
  history: values.map(([b50, b200], i) => ({ date: ['2026-11-30', '2026-12-01'][i],
    spx: 100 + i, breadth50: b50, breadth200: b200 }))
}).axes.find((row) => row.id === 'breadth').state;
const breadthBoundaries = { exactBroad: bState([[60, 60]]), justBelowBroad: bState([[59.9, 60]]), exactWeak: bState([[40, 40]]),
  justBelowWeak: bState([[39.9, 40]]), holdFromWeak: bState([[39, 39], [44.9, 48]]), releaseAt45: bState([[39, 39], [45, 45]]) };
assert.deepEqual(breadthBoundaries, { exactBroad: 'favorable', justBelowBroad: 'neutral', exactWeak: 'neutral',
  justBelowWeak: 'burden', holdFromWeak: 'burden', releaseAt45: 'neutral' });

const missingDay = { sym: 'AAPL', dates: ['2026-11-30', '2026-12-02'], adjCloses: [100, 105], closes: [100, 105], volumes: [90000, 120000] };
const gapped = producer.computeScreenerBreadthHistory(['AAPL'], [missingDay], 252, now).at(-1);
assert.equal(gapped.us.advances, 1);
assert.equal(gapped.us.breadthUp4, 1);
const duplicated = producer.computeScreenerBreadthHistory(['AAPL'], [missingDay, missingDay], 252, now).at(-1);
assert.equal(duplicated.us.eligible, 2);
assert.equal(duplicated.us.coveragePct, 200);
const withETF = producer.computeScreenerBreadthHistory(['SPY', 'AAPL'], [missingDay, { ...missingDay, sym: 'SPY' }], 252, now,
  (symbol) => symbol === 'SPY' ? 'ETF' : 'STOCK', new Set(['AAPL'])).at(-1);
assert.equal(withETF.us.universe, 1);
assert.equal(withETF.sp500.eligible, 1);

const days = ['2026-11-24', '2026-11-25', '2026-11-27', '2026-11-30', '2026-12-01', '2026-12-02'];
const moverHistory = days.map((date, i) => ({ date, spx: 100 + i, ...(i === 3 ? {} : { breadthUp4: 2, breadthDown4: 1 }) }));
const moverRead = movers.moverRatios(moverHistory);
assert.equal(moverRead.windows[0].value, 2);
assert.equal(movers.moverCounts(moverHistory)[0].date, '2026-11-24');
assert.equal(movers.moverCounts(moverHistory).length, 5);
const exactSignal = signals.evaluateSymbolSignals({ closes: [100, 104], adjCloses: [100, 104], volumes: [99999, 100000] }).at(-1);
assert.equal(exactSignal.mover, 'up');
const noVolume = signals.evaluateSymbolSignals({ closes: [100, 104], adjCloses: [100, 104], volumes: [99999, null] }).at(-1);
assert.equal(noVolume.moverEligible, false);
assert.equal(movers.moverRatioSeries([{ date: days[0], up: 20, down: 0 }], 1)[0].value, null);
const currentMarkers = marker.breadthMarkers(h);
const existingUnitCases = ['breadth-markers', 'volatility-breadth'];
for (const name of existingUnitCases) {
  const { default: run } = await load(`scripts/unit-cases/${name}.mjs`);
  await run({ load, fail: (message) => assert.fail(message) });
}
writeFileSync(output, JSON.stringify({
  codeRevision: 'e4a17715db36dc9db2528dcdc3b3509af013ee09', dataRevision: '4dd8a6e8f3e92fd5910608c2cd9e7366043e8269',
  clock: new Date(now).toISOString(), sha256: Object.fromEntries(docs), publicEvidence: {
    basis, historyRows: h.length, countsCompared: publicPairs.length, datesCompared: c.sessions.length,
    mismatches, eligibilityMismatches, allPairs: publicPairs, current: f,
    marker: { state: currentMarkers.state, word: currentMarkers.word, count: marker.breadthMarkerCount(currentMarkers) }
  },
  controlled: {
    breadthBoundaries, existingUnitCases,
    scope: { laggedSnap, laggedScope, laggedAi, crossedAi }, mixedDate: { axis: mixedAxis, headline: mixedCard.latest, latestPairedPoint: mixedCard.series.at(-1) },
    producer: { gapDates: missingDay.dates, gapAdvances: gapped.us.advances, gapUp4: gapped.us.breadthUp4, duplicateCoverage: duplicated.us.coveragePct,
      stockOnlyUniverse: withETF.us.universe, stockOnlyEligible: withETF.sp500.eligible },
    movers: { days, pairedDates: movers.moverCounts(moverHistory).map((p) => p.date), used: moverRead.windows[0], exactSignal, noVolume }
  }
}, null, 2) + '\n');
