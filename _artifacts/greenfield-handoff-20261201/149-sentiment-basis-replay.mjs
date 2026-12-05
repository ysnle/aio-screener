import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [root, data, output] = process.argv.slice(2);
const load = (file) => import(pathToFileURL(resolve(root, file)).href);
const [historyRows, close, volatility, metrics, model, composite, briefing, adapter, reading, producer, credit] = await Promise.all([
  load('src/domain/market/indices/history-rows.js'), load('src/domain/market/session/close-series.js'),
  load('src/domain/market/sentiment/volatility-state.js'), load('src/domain/market/sentiment/metrics.js'),
  load('src/domain/market/sentiment/sentiment-model.js'), load('src/domain/market/sentiment/composite-fear-greed.js'),
  load('src/domain/briefing/market-read.js'), load('src/domain/market/interpretation/inputs.js'),
  load('scripts/lib/screen-reading.mjs'), load('scripts/lib/macro-sources.mjs'),
  load('src/domain/market/credit/credit-read.js')
]);
const hashes = {};
const read = (name) => {
  const bytes = readFileSync(resolve(data, name + '.json'));
  hashes[name] = createHash('sha256').update(bytes).digest('hex');
  return JSON.parse(bytes);
};
const published = read('data');
const history = historyRows.readHistoryRows(read('history'));
const macroHistory = read('macro-history');
const clock = '2026-12-04T01:07:00Z';
const nowMs = Date.parse(clock);
const survey = published.marketSurveys.aaii;
const inputs = adapter.regimeMarketInput({ history, macroHistory, nowMs, macro: published.macro, fearGreed: published.fearGreed, aaii: survey });
const regime = briefing.buildMarketRegime(inputs);
const watch = regime.watchAxes.find((axis) => axis.id === 'sentiment');
const creditAxis = regime.axes.find((axis) => axis.id === 'credit');
const view = model.buildSentimentModel(inputs);
const card = (id, v = view) => v.cards.find((row) => row.id === id);
const closePoints = (field) => close.buildCloseSeries(history, field);
const state = volatility.volatilityState(history);
const direction = briefing.sentimentReadOf(history, macroHistory);
const packet = reading.buildScreenPacket('sentiment', { inputs, regime });
assert.equal(view.asOf, '2026-12-03');
assert.equal(packet.basis, view.asOf);
assert.equal(card('fg').value, '47');
assert.match(card('fg').change, /전일 대비 \+4/);
assert.deepEqual(card('fg').series.slice(-2), [{ date: '2026-12-02', value: 43.2 }, { date: '2026-12-03', value: 47.17 }]);
assert.equal(card('term').value, '0.91');
assert.equal(card('term').state.label, '정상');
assert.deepEqual(closePoints('spx').slice(-2).map((row) => row.value), [7401.26, 7405.98]);
assert.ok(Math.abs(state.range.move - (7405.98 / 7401.26 - 1) * 100) < 1e-9);
assert.equal(state.range.priorVix, 18.38);
assert.equal(state.range.sd, 18.38 / Math.sqrt(252));
assert.equal(state.range.state, 'inside');
assert.deepEqual(card('aaii').parts.map((part) => part.text), ['42.7%', '22.6%', '34.7%']);
assert.equal(card('aaii').surveyDate, '2026-12-02');
assert.equal(survey.allowedUse, 'reference-only');
assert.equal(direction.ready.length, 6);
assert.equal(direction.fear.length, 2);
assert.equal(direction.greed.length, 1);
assert.equal(watch.state, 'neutral');
assert.equal(watch.faceValue, '공포 쪽 2/6');
assert.equal(watch.change5, '3 → 2');
assert.ok(!regime.axes.some((axis) => axis.id === 'sentiment'));
const component = (c, id) => c.components.find((row) => row.id === id);
const junk = component(direction.composite, 'junkBond');
assert.equal(junk.asOf, '2026-12-02');
assert.equal(junk.raw, 2.54);
assert.ok(packet.lines.some((line) => line.includes('AAII 개인 설문') && !line.includes('12/2') && !line.includes('12.02')));
const hy = credit.hyObservation({ macroHistory, through: view.asOf, credit: inputs.credit });
assert.deepEqual(hy, { level: 348, change5: -24, change20: 8, asOf: '2026-12-02', source: 'macro-history' });
assert.deepEqual(creditAxis.observation, hy);
assert.equal(creditAxis.state, 'neutral');
const oasWindows = Object.fromEntries(['hyOas', 'cccOas', 'igOas'].map((id) => {
  const points = macroHistory.series[id].observations.filter(([date]) => date <= view.asOf);
  return [id, { first: points.at(-61), last: points.at(-1), deltaBp: Math.round((points.at(-1)[1] - points.at(-61)[1]) * 100) }];
}));
assert.equal(oasWindows.cccOas.deltaBp - oasWindows.hyOas.deltaBp, 205);
assert.equal(creditAxis.dispersion.lowerRated, true);
const cccMissingLatest = structuredClone(macroHistory);
cccMissingLatest.series.cccOas.observations = cccMissingLatest.series.cccOas.observations.filter(([date]) => date !== hy.asOf);
const mismatchedCredit = credit.creditDispersion(cccMissingLatest, view.asOf);
assert.ok(mismatchedCredit?.row.includes('CCC'));
assert.equal(mismatchedCredit.from, oasWindows.hyOas.first[0]);

// Compare independently observed start dates for every paired 20-observation return.
const pairs = (rows, field) => {
  const points = close.buildCloseSeries(rows, field);
  return new Map(points.slice(20).map((point, i) => [point.date, { from: points[i].date, value: point.value / points[i].value - 1 }]));
};
const overlap = (rows) => {
  const spx = pairs(rows, 'spx');
  const tlt = pairs(rows, 'tlt');
  return [...spx].filter(([date]) => tlt.has(date)).map(([date, series]) => ({ date, spx: series, tlt: tlt.get(date) }));
};
const observed = overlap(history);
const sample = observed.slice(-252);
const mismatch = sample.filter((row) => row.spx.from !== row.tlt.from);
const holeDate = '2026-12-02';
const tltMissing = history.map((row) => row.date === holeDate ? { ...row, tlt: null } : row);
const brokenOverlap = overlap(tltMissing).at(-1);
assert.equal(brokenOverlap.date, view.asOf);
assert.notEqual(brokenOverlap.spx.from, brokenOverlap.tlt.from);
const brokenBondRank = component(composite.computeCompositeFearGreed({ history: tltMissing, macroHistory }), 'safeHaven');
assert.equal(brokenBondRank.status, 'ok');
assert.ok(Math.abs(brokenBondRank.raw - (brokenOverlap.spx.value - brokenOverlap.tlt.value)) < 0.00005);

// A historical replay receives current macro history. Compare it with the point-in-time cutoff.
const replayThrough = closePoints('spx').at(-6).date;
const priorHistory = history.filter((row) => row.date <= replayThrough);
const priorMacro = structuredClone(macroHistory);
for (const key of ['hyOas', 'igOas']) {
  priorMacro.series[key].observations = priorMacro.series[key].observations.filter(([date]) => date <= replayThrough);
}
const previousAsCalled = briefing.sentimentReadOf(priorHistory, macroHistory);
const previousWithCutoff = briefing.sentimentReadOf(priorHistory, priorMacro);
assert.equal(component(previousAsCalled.composite, 'junkBond').status, 'stale');
assert.equal(component(previousWithCutoff.composite, 'junkBond').status, 'ok');
const noSp = history.map((row) => row.date === holeDate ? { ...row, spx: null } : row);
const gap = volatility.volatilityState(noSp).range;
assert.equal(gap.priorDate, '2026-12-01');
assert.equal(gap.date, '2026-12-03');
assert.equal(gap.priorVix, closePoints('vix').find((row) => row.date === gap.priorDate).value);
const invertedRound = card('term', model.buildSentimentModel({ ...inputs, history: history.map((row) => row.date === view.asOf
  ? { ...row, vix: 19.92, vix3m: 20, vix9d: 19 } : row) }));
assert.equal(invertedRound.value, '1.00');
assert.equal(invertedRound.state.label, '평탄');
const zeroTerm = metrics.vixTermStructure({ vix: 20, vix3m: 0 });
assert.deepEqual([zeroTerm.blocked, zeroTerm.state, zeroTerm.ratio], [false, 'inverted', null]);

// Both dates and percentages belong to the same survey observation.
const badSurveyView = model.buildSentimentModel({ ...inputs, aaii: { bullish: 65, bearish: 42, neutral: 10, observedAt: '2026-11-18' } });
const badSurvey = card('aaii', badSurveyView);
assert.equal(badSurvey.surveyDate, '2026-12-02');
assert.equal(badSurvey.parts.reduce((sum, row) => sum + row.value, 0), 107);
assert.equal(producer.parseAaiiSentimentText('Dec 2 65% 10% 42%', clock), null);
const parser = {
  rollingDay: producer.parseAaiiSentimentText('Nov 31 42.7% 22.6% 34.7%', clock),
  futureDate: producer.parseAaiiSentimentText('Dec 9 42.7% 22.6% 34.7%', clock),
  roundedParts: producer.parseAaiiSentimentText('Nov 18 33.3% 24.4% 42.2%', clock)
};
assert.equal(parser.rollingDay.observedAt, '2026-12-01');
assert.equal(parser.futureDate.observedAt, '2026-12-09');
const officialNeutral = card('aaii', model.buildSentimentModel(adapter.regimeMarketInput({ history, nowMs, aaii: parser.roundedParts })));
assert.equal(parser.roundedParts.neutral, 24.4);
assert.equal(officialNeutral.parts[1].text, '24.5%');
const staleSurvey = card('aaii', model.buildSentimentModel(adapter.regimeMarketInput({
  history, nowMs, aaii: { ...survey, status: 'stale-reference', failureReason: 'fixture source timeout' }
})));
assert.equal(staleSurvey.basisStatus, card('aaii').basisStatus);
const strengthMismatchRows = history.map((row) => row.date === view.asOf ? {
  ...row, fieldMeta: { ...row.fieldMeta, breadthNewLows: { ...row.fieldMeta?.breadthNewLows, eligible: 10, universeScope: 'different-audit-population' } }
} : row);
const strengthMismatch = component(composite.computeCompositeFearGreed({ history: strengthMismatchRows, macroHistory }), 'strength');
assert.deepEqual(strengthMismatch, component(direction.composite, 'strength'));
const extraUnitCases = [];
for (const name of ['sentiment-contributions', 'volatility-breadth']) {
  const failures = [];
  await (await load('scripts/unit-cases/' + name + '.mjs')).default({ load, fail: (message) => failures.push(message) });
  assert.deepEqual(failures, []);
  extraUnitCases.push({ name, result: 'pass' });
}
const result = {
  codeRevision: 'e4a17715db36dc9db2528dcdc3b3509af013ee09',
  dataRevision: '8bcb7c9b96522c2dc8470957b8f475c8fc0a9404', clock, hashes, extraUnitCases,
  published: { watch, credit: creditAxis, volatility: state, oasWindows,
    indices: { ...Object.fromEntries(['spx', 'vix', 'vix9d', 'vix3m'].map((field) => [field, closePoints(field).slice(-2)])),
      fearGreed: card('fg').series.slice(-2) },
    survey, contributions: direction.composite, cards: view.cards.map(({ series, format, ...rest }) => rest), packet },
  safeHaven: { observed: observed.length, sample: sample.length, mismatch, latest: observed.at(-1), removed: holeDate, brokenOverlap, brokenBondRank },
  historicalReplay: { through: replayThrough,
    asCalled: { junk: component(previousAsCalled.composite, 'junkBond'), ready: previousAsCalled.ready.length, fear: previousAsCalled.fear.length },
    withCutoff: { junk: component(previousWithCutoff.composite, 'junkBond'), ready: previousWithCutoff.ready.length, fear: previousWithCutoff.fear.length } },
  counterexamples: { gap, invertedRound: { value: invertedRound.value, state: invertedRound.state, distance: invertedRound.distance },
    zeroTerm, badSurvey: { sourceDate: '2026-11-18', displayedDate: badSurvey.surveyDate, parts: badSurvey.parts }, strengthMismatch,
    parser, officialNeutral: { published: parser.roundedParts.neutral, shown: officialNeutral.parts[1].text },
    staleSurvey: { sourceStatus: 'stale-reference', basisStatus: staleSurvey.basisStatus, label: staleSurvey.basis, state: staleSurvey.state },
    mismatchedCredit: { ...mismatchedCredit, removedCccDate: hy.asOf, latestCccDate: cccMissingLatest.series.cccOas.observations.filter(([date]) => date <= view.asOf).at(-1)[0] } }
};
writeFileSync(output, JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ basis: view.asOf, watch: watch.faceValue, sample: sample.length, mismatchedStarts: mismatch.length,
  historicalReplay: result.historicalReplay, gap, extraUnitCases }));
