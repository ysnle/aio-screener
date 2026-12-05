import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [root, output] = process.argv.slice(2);
const load = (name) => import(pathToFileURL(resolve(root, 'src/domain/technical', name)).href);
const [layers, analysis, compare, drawing, definitions, scenario] = await Promise.all([
  load('chart-layers.js'), load('chart-analysis.js'), load('chart-compare.js'),
  load('chart-drawings.js'), load('definitions.js'), load('chart-scenarios.js')
]);
const bar = (index, close = 100, volume = 100) => ({
  time: new Date(Date.UTC(2026, 0, 1 + index)).toISOString().slice(0, 10),
  open: close, high: close + 2, low: close - 2, close, volume
});
const prefs = layers.resolveLayers({ ma: false, rsi: true, extra: true, macd: 1 });
assert.deepEqual(Object.keys(prefs).filter((id) => prefs[id]), ['profile', 'trend', 'rsi']);
const flat = Array.from({ length: 150 }, (_, i) => bar(i));
const short = layers.buildChartLayers(flat.slice(0, 2));
const full = layers.buildChartLayers(flat);
const shortBands = layers.layerFacts(short, { bands: true }, short.bars);
assert.equal(short.bands.width.at(-1), null);
assert.equal(shortBands[0].text, '밴드 확산');
assert.equal(full.rsi.at(-1), 50);
assert.equal(full.macd.hist.at(-1), 0);
assert.equal(full.bands.width.at(-1), 0);
assert.deepEqual(full.squeezes, [{ from: 145, to: 149 }]);
const flatEvents = analysis.analyzeChart(flat).events.filter((item) => item.kind === 'squeeze');
assert.deepEqual(flatEvents, []);
const equal = layers.layerFacts(full, { ma: true, macd: true, bands: true }, full.bars);
assert.equal(equal.find((chip) => chip.id === 'macd').text, 'MACD 0 위·축소');
assert.match(equal.find((chip) => chip.id === 'ma-short').title, /종가는 5선 아래/);
const minWidth = Array(150).fill(1); minWidth[149] = 1.04;
assert.deepEqual(layers.squeezeSpans(minWidth).at(-1), { from: 145, to: 149 });
assert.equal(definitions.smaSeries([1, 2, null, 4], 3).at(-1), null);
const missingEma = definitions.emaSeries([100, null, 100, 100], 3);
assert.deepEqual(missingEma.slice(0, 3), [null, null, 200 / 3]);
assert.ok(Math.abs(missingEma.at(-1) - 250 / 3) < 1e-9);
const rises = flat.map((row, i) => bar(i, 100 + i));
assert.equal(layers.buildChartLayers(rises).rsi.at(-1), 100);
const move = layers.fibonacciLevels(rises);
assert.equal(move.direction, 'up');
assert.equal(move.levels.find((item) => item.ratio === 0.5).price, (move.high + move.low) / 2);
const simultaneous = flat.map((row, i) => i === 75 ? { ...row, high: 130, low: 70 } : row);
const fib = layers.fibonacciLevels(simultaneous);
assert.equal(fib.highIndex, fib.lowIndex);
assert.equal(fib.direction, 'down');

const profileBars = Array.from({ length: 50 }, (_, i) => bar(i, 100, i < 5 ? null : 100));
const barely = scenario.buildVolumeByPrice(profileBars);
const below = scenario.buildVolumeByPrice(profileBars.map((row, i) => i === 5 ? { ...row, volume: null } : row));
assert.equal(barely.available, true);
assert.equal(below.available, false);
const vol = [bar(0, 100), bar(1, 300, null), bar(2, 400, 0), bar(3, 200)];
const vwap = drawing.anchoredVwap(vol, 0);
assert.deepEqual(vwap, [100, null, 100, 150]);
assert.equal(drawing.anchoredVwap(vol, -1), null);

const base = Array.from({ length: 23 }, (_, i) => bar(i, 100 + i));
const peer = [bar(1, 100), bar(19, 110)];
const drawn = compare.rebasedLine(base, peer);
const table = compare.alignedPeriodReturns(base, peer);
assert.equal(drawn.points.at(-1).time, '2026-01-23');
assert.ok(Math.abs(table['1개월'] - 10) < 1e-9);
assert.equal(compare.alignCloses(base, peer).at(-1), 110);
assert.equal(compare.alignCloses([...base, bar(23)], peer).at(-1), null);
assert.deepEqual(compare.periodReturns(base.map((row, i) => i === 1 ? { ...row, close: null } : row)),
  { '1개월': null, '3개월': null, '6개월': null, '1년': null });
const peers = compare.chartPeers([
  { name: '테마 A', leaders: ['AAA', 'BBB'], subThemes: [{ tickers: ['AAA', 'BBB', 'DDD'] }] },
  { name: '테마 B', leaders: ['CCC'], subThemes: [{ tickers: ['AAA', 'CCC'] }] }
], 'aaa');
assert.deepEqual(peers, { theme: '테마 A', peers: ['CCC', 'BBB', 'DDD'] });

const round = (value) => Number(value.toFixed(6));
writeFileSync(output, JSON.stringify({
  source: 'e4a17715db36dc9db2528dcdc3b3509af013ee09',
  controls: { enabled: Object.keys(prefs).filter((id) => prefs[id]), flatRsi: full.rsi.at(-1), flatMacd: full.macd.hist.at(-1),
    maximumRelativeStrength: layers.buildChartLayers(rises).rsi.at(-1), profileCoverageAvailable: [barely.available, below.available],
    missingSma: definitions.smaSeries([1, 2, null, 4], 3), vwap },
  findings: {
    bands: { short: shortBands[0], flatOverlay: full.squeezes, flatSqueezeEvents: flatEvents, comparisonWidth: 1.04, minimum: 1 },
    equalChips: equal.filter((chip) => chip.id === 'macd' || chip.id === 'ma-short'),
    missingEma,
    simultaneousFibonacci: { index: fib.highIndex, direction: fib.direction, high: fib.high, low: fib.low },
    compareCarry: { lastPeerObservation: peer.at(-1).time, drawnOn: drawn.points.at(-1).time, endPct: round(table['1개월']), dayFour: compare.alignCloses([...base, bar(23)], peer).at(-1) },
    themePeers: peers
  }
}, null, 2) + '\n');
