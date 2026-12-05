import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [code, revision, output] = process.argv.slice(2);
assert.ok(code && revision && output, 'usage: node <script> <frozen-code> <Git-revision> <output>');
const load = (file) => import(pathToFileURL(resolve(code, file)));
const { guideRuleRows } = await load('src/ui/pages/guide.js');
const { buildMarketRegime } = await load('src/domain/briefing/market-read.js');
const { buildMacroRead, coreInflationRead, sahmGap } = await load('src/domain/macro/macro-read.js');
const { creditState } = await load('src/domain/market/credit/credit-read.js');
const { fearGreedBand } = await load('src/domain/market/sentiment/metrics.js');
const { latestCompletedUsSession, resolveMarketCalendarSession } = await load('src/domain/market/session/market-calendar.js');
const { readHistoryRows } = await load('src/domain/market/indices/history-rows.js');
const { regimeMarketInput } = await load('src/domain/market/interpretation/inputs.js');

const ids = ['trend', 'breadth', 'volatility', 'rates', 'credit', 'commodities', 'korea', 'growth', 'inflation', 'policy', 'fearGreed'];
const rows = guideRuleRows();
assert.equal(rows.length, ids.length);
const table = Object.fromEntries(rows.map((row, i) => [ids[i], row]));
const dates = [];
const stop = Date.parse('2026-10-08T12:00:00Z');
for (let ms = Date.parse('2025-09-01T12:00:00Z'); ms <= stop; ms += 86_400_000) {
  const date = new Date(ms).toISOString().slice(0, 10);
  const day = new Date(ms).getUTCDay();
  if (day !== 0 && day !== 6 && resolveMarketCalendarSession({ market: 'US', date }).status !== 'closed') dates.push(date);
}
const last = dates.length - 1;
const seed = dates.map((date, i) => ({ date, spx: 6000 + i * 6, soxx: 250 + i * .4, rut: 2000 + i * 2, breadth50: 65, breadth200: 68,
  vix: 14, vix3m: 23, tnx: 4.10, wti: 80, brent: 86, dxy: 100, usdkrw: 1400, usdjpy: 145 }));
const field = (history, key, fn) => history.map((row, i) => ({ ...row, [key]: fn(i, row[key]) }));
const tail = (history, key, final) => field(history, key, (i, value) => i === last ? final : value);
const through = dates.at(-1);
const at = Date.parse(`${through}T22:00:00Z`);
const evidence = ({ id, state, evidence: observed, basis, basisStatus, verdictLabel }) => ({ id, state, observed, basis, basisStatus, verdictLabel });
const cases = [];
const market = (axis, name, history, values, implication, expected) => {
  const read = buildMarketRegime({ history, now: at, credit: { hyBp: 300, hyAsOf: through, hyDelta5Bp: -10 } });
  const result = read.axes.find(({ id }) => id === axis);
  assert.ok(result, `${axis}/${name} missing`);
  cases.push({ axis, name, input: values, guideImplication: implication, ...evidence(result) });
  if (expected) assert.equal(result.state, expected, `${axis}/${name}`);
};

market('trend', 'rising', seed, { spx: 'rising linear' }, 'favorable', 'favorable');
market('trend', 'line-hold', tail(seed, 'spx', seed.at(-50).spx + 150), { spx: 'close returns to the rising 50-session line after entering' }, 'favorable via hold', 'favorable');
market('trend', 'leadership-cap', tail(tail(seed, 'soxx', seed.at(-6).soxx * .92), 'rut', seed.at(-1).rut * .89),
  { soxx5: -8, rutUnder200: true, spx: 'unchanged favorable path' }, 'no cap in favorable column', 'neutral');
const cut = field(seed, 'spx', (i) => 8000 - i * 6);
const average200BeforeClose = cut.slice(-200, -1).reduce((sum, row) => sum + row.spx, 0);
const exactlyBelowLong = average200BeforeClose * .99 / (200 - .99);
market('trend', 'negative-control', tail(cut, 'spx', exactlyBelowLong * .9999), { spx: 'falling; close just beyond 1% under the 200-session line' }, 'burden', 'burden');
market('trend', 'missing-long-average', seed.slice(-110), { sessions: 110 }, 'no explicit missing-data rule', 'unknown');

market('breadth', 'entry-broad', tail(tail(seed, 'breadth50', 60), 'breadth200', 60), { breadth50: 60, breadth200: 60 }, 'favorable', 'favorable');
const priorBreadthBurden = field(seed, 'breadth50', (i, value) => i === last - 2 ? 37 : i === last - 1 ? 42 : value);
market('breadth', 'exit-not-yet', tail(priorBreadthBurden, 'breadth50', 42), { breadth50: [37, 42, 42], breadth200: 68 }, 'burden trigger no longer shown', 'burden');
market('breadth', 'release', tail(priorBreadthBurden, 'breadth50', 45), { breadth50: [37, 42, 45], breadth200: 68 }, 'neutral', 'neutral');
market('breadth', 'missing-pair', field(field(seed, 'breadth50', () => null), 'breadth200', () => null), {}, 'no explicit missing-data rule', 'unknown');

market('volatility', 'plain-low', seed, { vix: 14, vix3m: 23 }, 'favorable', 'favorable');
market('volatility', 'acceleration-under-17', tail(seed, 'vix', 16), { vix5Back: 14, level: 16, vix3m: 23 }, 'favorable', 'neutral');
market('volatility', 'still-inverted-under-20', tail(tail(seed, 'vix', 19), 'vix3m', 19), { vix: 19, vix3m: 19 }, 'burden via ratio', 'burden');
const stressedVix = field(seed, 'vix', (i, value) => i === last - 1 ? 26 : value);
market('volatility', 'recovery-composite', tail(stressedVix, 'vix', 18), { previous: 26, now: 18, vix5Back: 14, vix3m: 23 }, 'only lists return under 20', 'burden');
market('volatility', 'missing-vix', field(seed, 'vix', () => null), { vix: null }, 'no explicit missing-data rule', 'unknown');

market('rates', 'fall-no-stock-stress', tail(seed, 'tnx', 3.85), { tnx20: -25, spx20: 'positive' }, 'favorable', 'favorable');
const stockShock = tail(seed, 'spx', seed.at(-21).spx * .955);
market('rates', 'fall-with-stock-stress', tail(stockShock, 'tnx', 3.85), { tnx20: -25, spx20: -4.5 }, 'favorable', 'neutral');
market('rates', 'entry-boundary', tail(seed, 'tnx', 4.35), { tnx20: 25 }, 'burden', 'burden');
market('rates', 'missing-20', seed.slice(-15), { rows: 15 }, 'no explicit missing-data rule', 'unknown');

for (const [name, values, implication, expected] of [
  ['calm-positive-boundary', { hyBp: 340, hy5: 5, hy20: 10 }, 'favorable requirement not met', 'favorable'],
  ['twenty-day-widening', { hyBp: 340, hy5: -1, hy20: 25 }, 'favorable', 'neutral'],
  ['lower-rated-dispersion', { hyBp: 340, hy5: -1, hy20: 10, lowerRated: true }, 'favorable', 'neutral'],
  ['stress-level-boundary', { hyBp: 450, hy5: 0 }, 'burden', 'burden'],
  ['missing-level', { hyBp: null, hy5: 40 }, 'no explicit missing-data rule', 'unknown']]) {
  const state = creditState(values);
  cases.push({ axis: 'credit', name, input: values, guideImplication: implication, state });
  assert.equal(state, expected, name);
}

const oilPath = (historic, value) => tail(tail(seed, 'wti', historic), 'brent', value);
market('commodities', 'flat-dollar', oilPath(74, 79), { wti20: -7.5, brent20: -8.14, dxy20: 0 }, 'requires falling DXY', 'favorable');
market('commodities', 'split-crudes', oilPath(74, 93), { wti20: -7.5, brent20: 8.14, dxy20: 0 }, 'no Brent confirmation rule', 'neutral');
market('commodities', 'dollar-crosses-buffer', tail(seed, 'dxy', 103), { dxy20: 3 }, 'burden', 'burden');
market('commodities', 'missing-legs', field(field(seed, 'wti', () => null), 'dxy', () => null), {}, 'no explicit missing-data rule', 'unknown');

const wonStrength = field(seed, 'usdkrw', (i) => i <= last - 20 ? 1400 : 1400 - 2.1 * (i - last + 20));
market('korea', 'confirmed-strength', wonStrength, { usdkrw20: -3, usdjpy20: 0 }, 'favorable', 'favorable');
market('korea', 'only-the-endpoint', tail(seed, 'usdkrw', 1358), { usdkrw20: -3, remainder: 'flat' }, 'favorable', 'neutral');
market('korea', 'strong-yen-overrides', tail(wonStrength, 'usdjpy', 140), { usdkrw20: -3, usdjpy20: -3.45 }, 'both shown without precedence', 'burden');
market('korea', 'missing-legs', field(field(seed, 'usdkrw', () => null), 'usdjpy', () => null), {}, 'no explicit missing-data rule', 'unknown');

const months = Array.from({ length: 26 }, (_, i) => new Date(Date.UTC(2024, 8 + i, 1)).toISOString().slice(0, 10));
const monthly = (read, unit) => ({ unit, observations: months.map((date, i) => [date, read(i)]) });
const payrolls = monthly((i) => 150000 + i * 150, 'thousands');
const unemployment = monthly(() => 4.1, 'percent');
const macro = (axis, name, input, values, implication, expected) => {
  const data = { nowMs: Date.parse('2026-11-30T12:00:00Z'), ...input };
  const read = buildMacroRead(data);
  const result = read.axes.find(({ id }) => id === axis);
  assert.ok(result, `${axis}/${name} missing`);
  cases.push({ axis, name, input: values, guideImplication: implication, ...evidence(result) });
  if (expected) assert.equal(result.state, expected, `${axis}/${name}`);
};
const schema = (series) => ({ schemaVersion: 'macro-history.v1', series });
const jobs = (series) => ({ macroHistory: schema(series) });
macro('growth', 'solid-employment', jobs({ payrolls, unemployment }), { sahm: 0, avg3K: 150 }, 'favorable', 'favorable');
const upUnemployment = monthly((i) => i > months.length - 4 ? 4.7 : 4.1, 'percent');
const sahm = sahmGap(upUnemployment.observations.map(([date, value]) => ({ date, value })))?.value;
macro('growth', 'sahm-above-line-alone', jobs({ payrolls, unemployment: upUnemployment }), { sahm, avg3K: 150 }, 'burden', 'burden');
macro('growth', 'layoffs-alternate', jobs({ payrolls, unemployment, jobLayoffs: monthly((i) => 1500 + i * 15, 'thousands') }), { sahm: 0, avg3K: 150, joltsLayoffs: 'rising' }, 'favorable', 'burden');
macro('growth', 'no-labor-inputs', {}, {}, 'no explicit missing-data rule', 'unknown');

macro('inflation', 'level-threshold', { macro: { corePce: 3.1 } }, { yoy: 3.1, acceleration: null }, 'burden', 'burden');
macro('inflation', 'level-below-threshold', { macro: { corePce: 3.099 } }, { yoy: 3.099, acceleration: null }, 'neutral', 'neutral');
const priceIndex = (base, pace) => monthly((i) => 100 * (1 + base / 100) ** (Math.min(i, 22) / 12) * (1 + pace / 100) ** (Math.max(i - 22, 0) / 12), 'index');
const inflationGrowth = schema({ corePceIndex: priceIndex(2.2, 5.5), coreCpiIndex: priceIndex(2.3, 4.9) });
const twoLegged = coreInflationRead({ mh: inflationGrowth });
macro('inflation', 'two-measures-speed-up', { macroHistory: inflationGrowth }, { yoy: twoLegged.yoy, pace: twoLegged.pace?.value, direction: twoLegged.direction.dir }, 'burden', 'burden');
const inflationPceOnly = schema({ corePceIndex: priceIndex(2.2, 5.5) });
const oneLeg = coreInflationRead({ mh: inflationPceOnly });
macro('inflation', 'one-published-measure', { macroHistory: inflationPceOnly }, { yoy: oneLeg.yoy, pace: oneLeg.pace?.value, direction: oneLeg.direction.dir, single: oneLeg.direction.single }, 'both PCE and CPI must reaccelerate', 'burden');
macro('inflation', 'lower-level-snapshot-fallback', { macro: { corePce: 2.4, corePceDelta: -.1 } }, { yoy: 2.4, pace: null, lastChange: -.1 }, 'needs 3-month pace', 'favorable');
macro('inflation', 'no-price-pair', { macro: { corePce: 2.4 } }, { yoy: 2.4, pace: null }, 'no explicit missing leg rule', 'neutral');

const policy = { fedTargetLower: 3.50, fedTargetUpper: 3.75, _asOf_fedTargetLower: '2026-10-29', _asOf_fedTargetUpper: '2026-10-29', dgs2: 3.125, corePce: 2.4 };
macro('policy', 'cuts-priced', { macro: policy }, { pricing: -.5, real: 1.225 }, 'favorable', 'favorable');
macro('policy', 'cuts-with-inflation-burden', { macro: { ...policy, corePce: 3.2 } }, { pricing: -.5, inflation: 'burden' }, 'favorable', 'neutral');
macro('policy', 'cuts-with-growth-burden', { macro: policy, ...jobs({ unemployment, payrolls: monthly((i) => 150000 - i * 20, 'thousands') }) }, { pricing: -.5, growth: 'burden' }, 'favorable', 'neutral');
macro('policy', 'mismatched-target-range', { macro: { ...policy, _asOf_fedTargetUpper: '2026-10-30' } }, { lowerDate: '2026-10-29', upperDate: '2026-10-30' }, 'no explicit date gate', 'unknown');

for (const value of [24.99, 25, 44.99, 45, 55, 55.01, 56, 75, 75.01, 76, null, 101]) {
  cases.push({ axis: 'fearGreed', name: 'threshold-and-domain', input: { value }, legend: rows.at(-1).at(-1), display: fearGreedBand(value) });
}
const perAxis = Object.fromEntries(ids.map((axis) => [axis, cases.filter((item) => item.axis === axis).length]));
const observed = ['8ea50e45', revision].map((ref) => {
  const [commit, when] = execFileSync('git', ['show', '-s', '--format=%H %cI', ref], { encoding: 'utf8' }).trim().split(' ');
  const hashes = {};
  const get = (file) => {
    const bytes = execFileSync('git', ['show', `${commit}:public-data/${file}.json`], { maxBuffer: 25 * 1024 * 1024 });
    hashes[file] = createHash('sha256').update(bytes).digest('hex');
    return JSON.parse(bytes);
  };
  const data = get('data');
  const history = readHistoryRows(get('history'));
  const macroHistory = get('macro-history');
  const nowMs = Date.parse(when);
  const regimeInput = regimeMarketInput({ macro: data.macro, fearGreed: data.fearGreed, aaii: data.marketSurveys?.aaii, history, macroHistory, nowMs });
  const regime = buildMarketRegime(regimeInput);
  const macroRead = buildMacroRead({ macro: data.macro, macroHistory, history, regime, nowMs });
  const marketAxes = regime.axes.map(evidence);
  const macroAxes = macroRead.axes.filter(({ id }) => ['growth', 'inflation', 'policy'].includes(id)).map(evidence);
  const totals = Object.values(regime.counts || {}).reduce((sum, n) => sum + n, 0);
  assert.equal(totals, 6, commit);
  assert.deepEqual(new Set([...marketAxes, ...macroAxes].map(({ id }) => id)), new Set(ids.slice(0, -1)));
  return { commit, when, hashes, historyRows: history.length, asOf: regime.asOf, latestCompletedUsSession: latestCompletedUsSession(nowMs, { requirePrevious: false })?.date,
    staleBasis: regime.staleBasis, holdReason: regime.holdReason,
    counts: regime.counts, marketAxes, macroAxes, fearGreed: fearGreedBand(data.fearGreed?.score ?? data.fearGreed?.value ?? data.fearGreed) };
});
const report = { revision, sessions: dates.length, through, table, perAxis, cases, observed };
writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
console.log(JSON.stringify({ rows: rows.length, cases: cases.length, perAxis, output }));
