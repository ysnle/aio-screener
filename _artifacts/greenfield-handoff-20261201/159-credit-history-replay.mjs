import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [root, data, output] = process.argv.slice(2);
const load = (file) => import(pathToFileURL(resolve(root, file)).href);
const [credit, read, close, calendar, historyModule, regimeModule, inputs, chapter, macro, ratesFx, evidence, reading, rules] = await Promise.all([
  load('src/domain/market/credit/credit-read.js'), load('src/domain/briefing/credit-reading.js'),
  load('src/domain/market/session/close-series.js'), load('src/domain/market/session/market-calendar.js'),
  load('src/domain/market/indices/history-rows.js'), load('src/domain/briefing/market-read.js'),
  load('src/domain/market/interpretation/inputs.js'), load('src/domain/macro/macro-chapters.js'),
  load('src/domain/macro/macro-read.js'), load('src/domain/macro/rates-fx.js'),
  load('src/ai/context/close-basis-evidence.js'), load('scripts/lib/screen-reading.mjs'),
  load('src/domain/rules/thresholds.js')
]);
const hashes = {};
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
function parseFile(file) {
  const bytes = readFileSync(resolve(data, file + '.json'));
  hashes[file] = sha(bytes);
  return JSON.parse(bytes);
}
const h = parseFile('macro-history');
const d = parseFile('data');
const history = historyModule.readHistoryRows(parseFile('history'));
const ids = ['hyOas', 'cccOas', 'bOas', 'bbOas', 'igOas'];
const C = rules.RULES.credit;
const clock = '2026-12-04T01:54:00Z';
const nowMs = Date.parse(clock);
const makeInput = (options = {}) => inputs.regimeMarketInput({ macro: d.macro, fearGreed: d.fearGreed,
  aaii: d.marketSurveys?.aaii, history, macroHistory: h, nowMs, ...options });

const raw = Object.fromEntries(ids.map((id) => [id, h.series[id].observations]));
const from = raw.hyOas[0][0], through = raw.hyOas.at(-1)[0];
const days = [];
const resolved = {};
for (let t = Date.parse(from); t <= Date.parse(through); t += 86400000) {
  const day = new Date(t).toISOString().slice(0, 10);
  const status = calendar.resolveMarketCalendarSession({ date: day, market: 'US' }).status;
  resolved[day] = status;
  if (status === 'open' || (status === 'unknown' && ![0, 6].includes(new Date(t).getUTCDay()))) days.push(day);
}
const dayIndex = new Map(days.map((day, i) => [day, i]));
assert.equal(new Set(days).size, days.length);
const equityRows = Object.fromEntries(ids.map((id) => [id, raw[id].filter(([day]) => dayIndex.has(day))]));
const bp = (value) => Math.round(value * 100);

function spans(rows, lookback, sessions = days, index = dayIndex) {
  const values = new Map(rows);
  return rows.map(([end, value]) => {
    const slack = Math.max(2, Math.ceil(0.15 * lookback));
    const target = index.get(end) - lookback;
    for (let i = target; i >= Math.max(0, target - slack); i -= 1) {
      const start = sessions[i];
      if (values.has(start)) return { date: end, from: start, span: index.get(end) - i, integer: bp(value) - bp(values.get(start)),
        floating: value * 100 - values.get(start) * 100, rawDifference: (value - values.get(start)) * 100 };
    }
    return null;
  });
}

function tail(values, p, interpolate) {
  const a = [...values].sort((x, y) => x - y);
  const i = (a.length - 1) * p;
  return interpolate ? a[Math.floor(i)] + (i - Math.floor(i)) * (a[Math.ceil(i)] - a[Math.floor(i)]) : a[Math.floor(i)];
}

const width5 = spans(equityRows.hyOas, 5);
const width20 = spans(equityRows.hyOas, 20);
const recordWarmup = width20.slice(0, 20).filter(Boolean).map((point) => ({
  date: point.date, haveChange: credit.oasDelta20Bp(h, 'hyOas', point.date) != null,
  haveRecord: credit.hyWidening20Record(h, point.date) != null
}));
const moves = width20.flatMap((point, i) => point && i >= 20 ? [{ ...point, d5: width5[i] }] : []);
function update(state, point, line, field) {
  if (point[field] >= line) return state ?? point.date;
  if (point[field] < C.widen20dBp && (point.d5?.[field] ?? -Infinity) < C.widenWatch5dBp) return null;
  return state;
}
function entries(field, points = moves) {
  return points.map((move, i) => {
    const sample = points.slice(Math.max(0, i - 251), i + 1).map((point) => point[field]);
    const cap = C.stress20dMultiple * C.widen20dBp;
    const line = sample.length < C.recordMin ? cap : Math.min(cap, Math.max(C.widen20dBp, tail(sample, C.stress20dPct / 100, true)));
    return { move, line };
  });
}
const floating = entries('floating');
const integers = entries('integer');
let allFloat = null, allInteger = null;
const archive = { rollDifferences: [], continuousDifferences: [], fixedPointDifferences: [], releases: [], entries: [], inheritedOutsideOwnTail: [], belowDecileWithCap: [], inflatedSpans: [] };
const counts = { available: 0, burden: 0, neutral: 0, favorable: 0, latchOn: 0, stateMatchesJudgement: 0 };
const statesByDate = new Map();
const hyLevels = new Map(equityRows.hyOas);
function independentCreditState(level, five, twenty, stress, split) {
  if (!Number.isFinite(level)) return 'unknown';
  if (level >= 450 || (five != null && five >= 25) || stress) return 'burden';
  return level < 350 && five != null && five <= 5 && !(twenty >= 25) && !split ? 'favorable' : 'neutral';
}
function comparableSplit(date) {
  const difference = (id) => {
    const prefix = raw[id].filter(([day]) => day <= date);
    return prefix.length > 60 ? bp(prefix.at(-1)[1]) - bp(prefix.at(-61)[1]) : null;
  };
  const hi = difference('hyOas'), ccc = difference('cccOas');
  return hi != null && ccc != null && ccc - hi >= 150;
}
let prior = null;

for (const [i, { move, line }] of floating.entries()) {
  const previousInteger = allInteger;
  allFloat = update(allFloat, move, line, 'floating');
  allInteger = update(allInteger, move, integers[i].line, 'integer');
  const actual = credit.hyWidening20Record(h, move.date);
  const from = Math.max(0, i - C.latchSessions + 1);
  const bounded = floating.slice(from, i + 1).reduce((state, row) => update(state, row.move, row.line, 'floating'), null);
  const judgement = read.creditJudgement(h, move.date);
  const checkedOas = credit.oasDelta20Bp(h, 'hyOas', move.date);
  assert.equal(checkedOas.value, move.integer);
  assert.equal(checkedOas.from, move.from);
  assert.equal(checkedOas.d5, move.d5?.integer ?? null);
  assert.equal(actual.date, move.date);
  assert.ok(Math.abs(actual.enterBp - line) < 1e-8);
  const sample = { date: move.date, from: move.from, d5: move.d5?.integer, d20: move.integer,
    line: Number(line.toFixed(4)), reportedPct: actual.pct, state: judgement.state, reason: judgement.cause.primary,
    fiveFrom: move.d5?.from, currentSince: actual.since, continuousSince: allFloat, integerSince: allInteger };
  if (bounded !== actual.since) archive.rollDifferences.push({ ...sample, bounded });
  if (!!actual.since !== !!allFloat) archive.continuousDifferences.push(sample);
  if (!!allFloat !== !!allInteger) archive.fixedPointDifferences.push({ ...sample, floating5: move.d5?.floating, floating20: move.floating, integerPreviouslySince: previousInteger });
  if (actual.since && allFloat && actual.since !== allFloat) archive.inheritedOutsideOwnTail.push(sample);
  if (move.floating >= line && line === 50 && actual.n >= C.recordMin && actual.pct < 90) archive.belowDecileWithCap.push(sample);
  if (move.span !== 20 || move.d5?.span !== 5) archive.inflatedSpans.push({ ...sample, span20: move.span, span5: move.d5?.span });
  if (actual.stress && !prior?.stress) archive.entries.push(sample);
  if (!actual.stress && prior?.stress) archive.releases.push({ ...sample, previousSince: prior.since });
  prior = actual;
  counts.available += 1;
  counts[judgement.state] += 1;
  statesByDate.set(move.date, { state: judgement.state, d20: move.integer, d5: move.d5?.integer, from: move.from, fiveFrom: move.d5?.from });
  if (actual.stress) counts.latchOn += 1;
  if (independentCreditState(bp(hyLevels.get(move.date)), move.d5?.integer, move.integer, !!bounded, comparableSplit(move.date)) === judgement.state) counts.stateMatchesJudgement += 1;
}
assert.equal(counts.available, counts.stateMatchesJudgement);

// Independent NYSE 2023/24 scheduled closures for the unregistered part of the app calendar.
const nyseClosures = ['2023-12-25', '2024-01-01', '2024-01-15', '2024-02-19', '2024-03-29',
  '2024-05-27', '2024-06-19', '2024-07-04', '2024-09-02', '2024-11-28', '2024-12-25'];
const correctedDays = days.filter((day) => !nyseClosures.includes(day));
const correctedIndex = new Map(correctedDays.map((day, i) => [day, i]));
const correctedRows = raw.hyOas.filter(([day]) => correctedIndex.has(day));
const official5 = spans(correctedRows, 5, correctedDays, correctedIndex);
const officialMoves = spans(correctedRows, 20, correctedDays, correctedIndex)
  .flatMap((point, i) => point && i >= 20 ? [{ ...point, d5: official5[i] }] : []);
const corrected = entries('floating', officialMoves);
const correctedLevels = new Map(correctedRows);
const officialCalendarReplay = { appWeekdayClosures: nyseClosures.map((date) => ({ date, app: resolved[date],
  oasObserved: raw.hyOas.some(([day]) => day === date) })), dates: correctedDays.length, compared: 0, changedState: [], changedWindows: 0 };
for (const [i, { move }] of corrected.entries()) {
  const current = statesByDate.get(move.date);
  if (!current) continue;
  const since = corrected.slice(Math.max(0, i - C.latchSessions + 1), i + 1)
    .reduce((state, row) => update(state, row.move, row.line, 'floating'), null);
  const next = credit.creditState({ hyBp: correctedLevels.get(move.date) * 100, hy5: move.d5?.integer, hy20: move.integer,
    hy20Stress: !!since, lowerRated: credit.creditDispersion(h, move.date)?.lowerRated === true });
  officialCalendarReplay.compared += 1;
  if (current.from !== move.from || current.fiveFrom !== move.d5?.from) officialCalendarReplay.changedWindows += 1;
  if (current.state !== next) officialCalendarReplay.changedState.push({
    date: move.date, app: current, withCalendar: { state: next, from: move.from, fiveFrom: move.d5?.from, d5: move.d5?.integer, d20: move.integer }
  });
}

const dispersion = {}, contagion = {};
function bump(counts, key) { counts[key] = (counts[key] || 0) + 1; }
const dispersionWindows = { reported: 0, lowerRated: 0, unequalDates: 0, statusDisagreement: 0, example: [] };
const contagionWindows = { absent: 0, compared: 0, samePrecisionCalendarDisagreement: 0, stageDisagreement: 0, examples: [] };
const byEquity = Object.fromEntries(ids.map((id) => [id, new Map(spans(equityRows[id], 20).filter(Boolean).map((x) => [x.date, x]))]));
for (const day of days) {
  const emitted = credit.creditDispersion(h, day);
  if (emitted) {
    const perLeg = Object.fromEntries(['hyOas', 'cccOas', 'igOas'].map((id) => {
      const points = raw[id].filter(([date]) => date <= day);
      const a = points.at(-61), b = points.at(-1);
      return [id, a ? { from: a[0], to: b[0], delta: bp(b[1]) - bp(a[1]) } : null];
    }));
    const availableLegs = Object.values(perLeg).filter(Boolean);
    const shared = raw.hyOas.filter(([date]) => date <= day && ['cccOas', 'igOas'].every((id) => raw[id].some(([d]) => d === date)));
    const [a, b] = [shared.at(-61), shared.at(-1)];
    const look = (id, day) => bp(raw[id].find(([date]) => date === day)[1]);
    const compare = a && b ? ['hyOas', 'cccOas'].map((id) => look(id, b[0]) - look(id, a[0])) : null;
    const sameDateFlag = compare ? compare[1] - compare[0] >= C.cccGap60dBp : null;
    const equalDates = new Set(availableLegs.map((leg) => leg.from + '|' + leg.to)).size === 1;
    if (!equalDates && dispersionWindows.example.length < 5) dispersionWindows.example.push({ day, perLeg, shared: a ? { from: a[0], to: b[0], lowerRated: sameDateFlag } : null, reported: emitted.lowerRated });
    dispersionWindows.reported += 1;
    dispersionWindows.lowerRated += Number(emitted.lowerRated);
    dispersionWindows.unequalDates += Number(!equalDates);
    dispersionWindows.statusDisagreement += Number(sameDateFlag != null && sameDateFlag !== emitted.lowerRated);
    const valuation = read.creditJudgement(h, day);
    if (valuation?.lowerRated && valuation.state === 'neutral') bump(dispersion, valuation.hyBp < C.tightBelowBp && valuation.hy5 != null && valuation.hy5 <= C.calm5dBp && valuation.hy20 < C.widen20dBp ? 'onlyCcc' : 'multiConditionNeutral');
  }
  const reach = read.creditContagion(h, day);
  if (!reach) { contagionWindows.absent += 1; continue; }
  bump(contagion, reach.state);
  contagionWindows.compared += 1;
  const legs = {};
  for (const [key, id] of [['ig','igOas'], ['bb','bbOas'], ['b','bOas'], ['ccc','cccOas']]) {
    const points = [...byEquity[id].values()].filter((row) => row.date <= reach.date).slice(-252);
    const floor = key === 'ccc' ? C.stress20dMultiple * C.widen20dBp : 0;
    const consistent = (field) => points.length >= C.recordMin ? Math.max(floor, tail(points.map((row) => row[field]), C.stress20dPct / 100, false)) : floor;
    const equityFloat = consistent('rawDifference'), equityFixed = consistent('integer');
    legs[key] = { current: reach.bp[key], ownObservations: read.tierTailLine(h, id, 20, floor, day),
      equityWindows: equityFixed, samePrecision: reach.bp[key] > 0 && reach.bp[key] >= equityFloat,
      equityFloating: equityFloat, alternative: reach.bp[key] > 0 && reach.bp[key] >= equityFixed };
  }
  const classify = (field) => legs.bb[field] && legs.b[field] ? (legs.ig[field] ? 'broad' : 'contagion') : legs.ccc[field] ? 'selective' : 'quiet';
  const next = classify('alternative'), samePrecision = classify('samePrecision');
  if (samePrecision !== reach.state) contagionWindows.samePrecisionCalendarDisagreement += 1;
  if (next !== reach.state) {
    contagionWindows.stageDisagreement += 1;
    if (contagionWindows.examples.length < 6) contagionWindows.examples.push({ day, window: [reach.from, reach.date], production: reach.state, samePrecision, alternative: next, legs });
  }
}

// Separate close-date replay from what the published Git records contained on a known day.
const versions = ['8a642bfcf', '051c784b5', '3056f7a1f', '42b760b79', '6c11e1369', '57893000a', '7046e93f'];
const asPublished = versions.map((ref) => {
  const file = (name) => execFileSync('git', ['show', ref + ':public-data/' + name + '.json'], { maxBuffer: 15 * 1024 * 1024 });
  const bytes = file('macro-history'), snapshotBytes = file('data'), historyBytes = file('history');
  const published = JSON.parse(bytes), snapshot = JSON.parse(snapshotBytes), historyAt = historyModule.readHistoryRows(JSON.parse(historyBytes));
  const committed = execFileSync('git', ['show', '-s', '--format=%H %cI', ref], { encoding: 'utf8' }).trim();
  const [shaId, when] = committed.split(' ');
  const market = makeInput({ macro: snapshot.macro, history: historyAt, macroHistory: published, nowMs: Date.parse(when) });
  const built = regimeModule.buildMarketRegime(market), axis = built.axes?.find((row) => row.id === 'credit');
  return { revision: shaId, when, generatedAt: published.generatedAt, artifacts: { macro: sha(bytes), data: sha(snapshotBytes), history: sha(historyBytes) },
    latest: Object.fromEntries(ids.map((id) => [id, published.series[id].observations.at(-1)[0]])),
    state: axis?.state ?? null, observed: axis?.observation ?? null, marketBasis: built.asOf, snapshotDate: snapshot.macro?._asOf_hyOAS };
});

const input = makeInput();
const regime = regimeModule.buildMarketRegime(input);
const axis = regime.axes.find((row) => row.id === 'credit');
const macroRead = macro.buildMacroRead({ macro: d.macro, macroHistory: h, history, regime, nowMs });
const chapterRead = chapter.buildMacroChapters({ macroHistory: h, history, axes: macroRead.axes, nowMs }).chapters.find((row) => row.id === 'credit');
const fx = ratesFx.buildRatesFx({ macro: d.macro, macroHistory: h, history });
const ai = evidence.buildCloseBasisEvidence(input).find((item) => item.metric === 'close.hy_oas');
const aiScreen = reading.buildScreenPacket('macro', { inputs: input, regime }, { data: d, macroRead });
assert.equal(regime.asOf, '2026-12-03');
assert.equal(axis.observation.asOf, '2026-12-02');
assert.equal(axis.observation.level, 348);
assert.equal(chapterRead.state, axis.state);
assert.equal(ai.value, axis.observation.level);
const levelBoundary = [377, 377.9, 378].map((level) => {
  const fixture = structuredClone(h);
  fixture.series.hyOas.observations.at(-1)[1] = level / 100;
  const { state, hy20, record } = read.creditJudgement(fixture, regime.asOf);
  return { level, state, hy20, recomputedEntry: record.enterBp };
});
assert.deepEqual(levelBoundary.map((row) => row.state), ['neutral', 'neutral', 'burden']);

const futureSnapshot = credit.hyObservation({ macroHistory: { series: {} }, credit: { hyBp: 488, hyAsOf: '2026-12-04' }, through: regime.asOf });
assert.equal(futureSnapshot.asOf, '2026-12-04');
const delayed = structuredClone(h);
for (const id of ids) delayed.series[id].observations = delayed.series[id].observations.filter(([date]) => date <= '2026-11-25');
const delayedRegime = regimeModule.buildMarketRegime(makeInput({ macroHistory: delayed }));
const delayedAxis = delayedRegime.axes.find((row) => row.id === 'credit');
const delayedChapter = chapter.buildMacroChapters({ macroHistory: delayed, history, nowMs }).chapters.find((row) => row.id === 'credit');
assert.equal(delayedAxis.state, 'unknown');
assert.notEqual(delayedChapter.state, 'unknown');
const gradeGap = structuredClone(h);
gradeGap.series.cccOas.observations = gradeGap.series.cccOas.observations.filter(([date]) => date !== through);
const gradeGapChapter = chapter.buildMacroChapters({ macroHistory: gradeGap, history, nowMs }).chapters.find((row) => row.id === 'credit');
assert.equal(read.creditContagion(gradeGap, through), null);
assert.ok(gradeGapChapter.viz.points.some((point) => point.x === 'CCC'));
const stateAfterCccRecovers = credit.creditState({ hyBp: 361, hy5: 0, hy20: 8, lowerRated: false });
const contradictoryFlip = read.creditFlip({ state: 'neutral', lowerRated: true });
assert.match(contradictoryFlip, /줄면 양호/);
assert.equal(stateAfterCccRecovers, 'neutral');
const providerStatus = structuredClone(h);
providerStatus.series.hyOas.stale = true;
assert.equal(credit.hyObservation({ macroHistory: providerStatus, through: regime.asOf }).level, axis.observation.level);
const memoryRows = days.slice(0, 480).map((day, i) => [day,
  (60 + Math.max(0, Math.min(60, i - 300)) * 3 + Math.floor(Math.max(0, i - 360) * 1.5)) / 100]);
const memoryHistory = { series: { hyOas: { observations: memoryRows } } };
const synthetic5 = spans(memoryRows, 5);
const syntheticMoves = spans(memoryRows, 20).flatMap((move, i) => move ? [{ ...move, d5: synthetic5[i] }] : []);
let memorySince = null;
for (const [i, move] of syntheticMoves.entries()) {
  const sample = syntheticMoves.slice(Math.max(0, i - 251), i + 1).map((row) => row.integer);
  const line = sample.length < C.recordMin ? 50 : Math.max(25, Math.min(50, tail(sample, .9, true)));
  memorySince = update(memorySince, move, line, 'integer');
}
const memory = credit.hyWidening20Record(memoryHistory);
assert.equal(memory.stress, false);
assert.ok(memorySince && dayIndex.get(memory.date) - dayIndex.get(memorySince) > C.latchSessions);
assert.equal(Math.round(memory.value), 30);
assert.equal(read.creditJudgement(memoryHistory).state, 'neutral');

const result = {
  codeRevision: 'e4a17715db36dc9db2528dcdc3b3509af013ee09', dataRevision: '901152b43631555e9e4b06ad72108927b18b3c35', clock, hashes,
  series: Object.fromEntries(ids.map((id) => [id, { sourceId: h.series[id].id, originalCount: raw[id].length, equityCount: equityRows[id].length,
    from: raw[id][0][0], to: raw[id].at(-1)[0], duplicateDates: raw[id].length - new Set(raw[id].map(([date]) => date)).size, removedByEquityCalendar: raw[id].length - equityRows[id].length }])),
  calendar: { dates: days.length, unknown: Object.values(resolved).filter((status) => status === 'unknown').length },
  counts, recordWarmup, officialCalendarReplay,
  archive: Object.fromEntries(Object.entries(archive).map(([key, rows]) => [key, { count: rows.length, samples: key === 'entries' || key === 'releases' ? rows : rows.slice(0, 12) }])),
  dispersion: { ...dispersionWindows, states: dispersion }, contagion: { ...contagionWindows, stages: contagion }, asPublished,
  latest: { axis, macroAxis: macroRead.axes.find((row) => row.id === 'credit'), chapter: chapterRead,
    ratesFx: fx.credit, ai, levelBoundary, aiText: evidence.renderCloseBasisEvidenceContext([ai]), screenAi: aiScreen?.lines.filter((line) => /하이일드|신용/.test(line)) },
  counterexamples: { futureSnapshot, delayed: { axis: delayedAxis, chapterState: delayedChapter.state, chapterLine: delayedChapter.now },
    gradeGap: { removed: through, viz: gradeGapChapter.viz, caption: gradeGapChapter.viz.caption },
    incorrectFlip: { condition: contradictoryFlip, stateAfterCccRecovers },
    longMemory: { observed: memory, continuousSince: memorySince, closeCount: memoryRows.length },
    changedCollectionStatus: 'accepted at consumer despite stale source metadata' }
};
writeFileSync(output, JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ dates: days.length, counts, differences: Object.fromEntries(Object.entries(archive).map(([key, rows]) => [key, rows.length])),
  dispersion: { ...dispersionWindows, example: undefined, states: dispersion }, contagion: { ...contagionWindows, examples: undefined, stages: contagion } }));
