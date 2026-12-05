import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [code, source, revision, output] = process.argv.slice(2);
assert.ok(code && source && revision && output, 'usage: node <script> <frozen code root> <data root> <revision> <result file>');
const locate = (file) => import(pathToFileURL(resolve(code, file)));
const { interpretationFromArtifacts } = await locate('scripts/lib/market-interpretation-inputs.mjs');
const { buildScenarioState, loadThemeMaps, mergeThemeHistory } = await locate('scripts/build-scenario-state.mjs');
const { buildConsensusRow } = await locate('scripts/fetch-consensus-estimates.mjs');
const { buildThemeEvidence, buildSectorEvidence, themeEvidenceFactLine, sectorEvidenceFactLine, priceEstimateCell } = await locate('src/domain/themes/sector-evidence.js');
const { groupRevisions } = await locate('src/domain/themes/group-revisions.js');
const { revisionCounts, themeCriteria, upcomingEarnings } = await locate('src/domain/scenarios/theme-criteria.js');
const { earningsMoment } = await locate('src/domain/fundamental/earnings-moment.js');
const { buildIndexEarnings } = await locate('src/domain/market/indices/index-earnings.js');
const { latestCompletedUsSession, openSessionDatesBetween } = await locate('src/domain/market/session/market-calendar.js');
const { scenarioBasisCurrent, scenarioStateCurrent, themeStagesFor } = await locate('src/domain/scenarios/theme-stage.js');
const { stageHistoryOf, recentStageChange, stageRun } = await locate('src/domain/scenarios/theme-stage-history.js');
const { readHistoryRows } = await locate('src/domain/market/indices/history-rows.js');
const { expandScreenerArtifact } = await locate('src/data/screener-extended.js');
const { readRowNumber } = await locate('src/data/contracts/screener.js');

const result = { code: '8ea50e45e7fc7920e2c064e3e18199c354e07702', revision, files: {} };
function load(file) {
  const name = `${file}.json`;
  const bytes = readFileSync(resolve(source, name));
  result.files[name] = { sha256: createHash('sha256').update(bytes).digest('hex'), bytes: bytes.length };
  return JSON.parse(bytes);
}

const clock = Date.parse('2026-12-04T12:40:00Z');
const calendar = load('earnings-calendar');
const scenario = load('scenario-state');
const backfill = load('theme-stage-history');
const consensus = load('consensus-estimates');
const weights = load('sp500-weights');
const data = load('data');
const history = readHistoryRows(load('history'));
const macroHistory = load('macro-history'), macroCalendar = load('macro-calendar');
const outcomes = load('scenario-outcomes');
const screener = load('screener');
const session = screener.factorSessionDateByMarket.US;
assert.equal(scenario.basis.screenerComputedAt, screener.factorComputedAt);
const rows = Object.entries(expandScreenerArtifact(screener).data).map(([sym, row]) => ({ sym, ...row }));
const themeMaps = loadThemeMaps(code);
const themes = themeMaps.usThemes;
const canonical = { GOOG: 'GOOGL', FOX: 'FOXA', NWS: 'NWSA' };
const universe = Object.keys(consensus.rows);
const exchangeClose = latestCompletedUsSession(clock).closeMs;
const oneDay = 24 * 60 * 60 * 1000;

function independentRevisions(symbols, now) {
  const unique = new Set(symbols);
  const result = { listed: 0, flat: 0, up: 0, down: 0, measured: 0, oldest: null, newest: null, afterUsClose: 0, missing: [] };
  for (const symbol of unique) {
    if (Object.hasOwn(canonical, symbol) && unique.has(canonical[symbol])) continue;
    result.listed += 1;
    const record = consensus.rows[symbol] ?? consensus.rows[symbol.replace('-', '.')] ?? consensus.rows[symbol.replace('.', '-')];
    const asOf = Date.parse(record?.asOf);
    const up = record?.fwd?.up4w, down = record?.fwd?.down4w;
    if (record?.unavailable || !Number.isFinite(asOf) || now - asOf > 21 * oneDay || asOf - now > oneDay || (!Number.isFinite(up) && !Number.isFinite(down))) {
      result.missing.push(symbol);
      continue;
    }
    result.measured += 1;
    result.afterUsClose += asOf > exchangeClose ? 1 : 0;
    result[(up ?? 0) - (down ?? 0) >= 2 ? 'up' : (down ?? 0) - (up ?? 0) >= 2 ? 'down' : 'flat'] += 1;
    result.oldest = result.oldest == null ? asOf : Math.min(asOf, result.oldest);
    result.newest = result.newest == null ? asOf : Math.max(asOf, result.newest);
  }
  for (const key of ['oldest', 'newest']) if (result[key] != null) result[key] = new Date(result[key]).toISOString();
  return result;
}

const compareCount = (measured, actual) => {
  assert.deepEqual([actual.measured, actual.up, actual.down, actual.flat], [measured.measured, measured.up, measured.down, measured.flat]);
  if (Object.hasOwn(actual, 'listed')) assert.equal(actual.listed, measured.listed);
};
const symbolsOf = (theme) => [...new Set(theme.subThemes.flatMap((part) => part.tickers).filter((sym) => !/\.K[SQ]$/.test(sym)))];
const bySymbol = new Map(rows.filter((row) => row.factorSessionDate === session).map((row) => [row.sym, row]));
const spy = readRowNumber(bySymbol.get('SPY'), 'ret1m', 'calculation');
const prices = buildThemeEvidence({ themes, rows, session, consensus, now: clock });
const index = buildIndexEarnings({ rows, weights, consensus, now: clock });
const sectors = buildSectorEvidence({ weights, rows, session, revisions: index.sectors });
const scope = { data, history, macroHistory, calendar: macroCalendar, outcomes, previous: scenario, screener, themeMaps, consensus, nowMs: Date.parse(scenario.generatedAt) };
const fresh = interpretationFromArtifacts(scope);
const published = buildScenarioState({ ...scope, themeBackfill: backfill });
const stageKey = ({ market, id }) => `${market}:${id}`;
const byStage = new Map(published.themes.map((row) => [stageKey(row), row]));
assert.equal(published.themes.length, scenario.themes.length);

const themesReviewed = prices.themes.map((item) => {
  const theme = themes.find((row) => row.id === item.id);
  const symbols = symbolsOf(theme);
  const evidence = independentRevisions(symbols, clock);
  compareCount(evidence, groupRevisions({ symbols, consensus, now: clock }));
  if (item.revision) compareCount(evidence, item.revision);
  const ret1m = symbols.map((sym) => readRowNumber(bySymbol.get(sym), 'ret1m', 'calculation')).filter(Number.isFinite).sort((a, b) => a - b);
  const median = (array) => (array[(array.length - 1) >> 1] + array[array.length >> 1]) / 2;
  assert.equal(item.ret1m, ret1m.length >= 10 ? median(ret1m) : null);
  const live = fresh.playbook.themes.find((row) => row.market === 'US' && row.id === item.id);
  const members = symbols.map((sym) => ({ sym, row: bySymbol.get(sym) })).filter((member) => member.row);
  const legacy = revisionCounts(consensus, members.map((member) => member.sym));
  const newer = groupRevisions({ symbols: members.map((member) => member.sym), consensus, now: clock, minMeasured: 3 });
  const benchmark = fresh.playbook.benchmarks.US;
  const criteria = themeCriteria({ row: live, members, benchmark, consensus, calendar, after: benchmark?.asOf ?? null });
  return { id: item.id, label: item.label, consensus: evidence, legacy, detailedMemberMeasure: newer, criteria: criteria?.items?.filter(({ id }) => ['revisions', 'catalyst'].includes(id)),
    price: { median: item.ret1m, differential: item.rel1m, side: item.priceSide, cell: item.cell, samples: ret1m.length, extremes: item.extremes }, priceStage: live?.state ?? null };
});

const sectorReviewed = sectors.sectors.map((item) => {
  const { sector, symbol } = item;
  const weightSymbols = weights.rows.filter((row) => (row.sector === 'Communication Services' ? 'Communication' : row.sector) === sector).map((row) => row.sym);
  assert.ok(weightSymbols.length, sector);
  const lookedUp = independentRevisions(weightSymbols, clock);
  if (item.revision) compareCount(lookedUp, item.revision);
  const members = weightSymbols.map((sym) => bySymbol.get(sym)).filter(Boolean);
  const extremes = members.filter((row) => Number.isFinite(readRowNumber(row, 'pctFromCloseHigh52w', 'calculation')));
  assert.equal(item.extremes.measured, extremes.length);
  return { sector, symbol, priced: members.length, revision: lookedUp, extremes: item.extremes,
    measuredWithoutLow: extremes.filter((row) => readRowNumber(row, 'pctFrom52wLow', 'calculation') == null).map((row) => row.sym), priceSide: item.priceSide, gap: item.rel1m, cell: item.cell };
});

const stageMismatches = [];
const historyPopulation = { 'US-only': 0, 'KR-only': 0, both: 0, recomputed: 0 };
const comparisonByType = {}, stageExamples = [];
const backfillByDate = new Map(backfill.history.map((day) => [day.date, day.themes]));
for (const day of scenario.themeHistory) {
  const keys = Object.keys(day.themes), us = keys.some((sym) => sym.startsWith('US:')), kr = keys.some((sym) => sym.startsWith('KR:'));
  historyPopulation[us && kr ? 'both' : us ? 'US-only' : 'KR-only'] += 1;
  if (day.recomputed) historyPopulation.recomputed += 1;
  for (const [key, [value, state]] of Object.entries(day.themes)) {
    const alternative = backfillByDate.get(day.date)?.[key];
    if (!alternative) continue;
    const market = key.split(':')[0];
    const bucket = comparisonByType[`${day.recomputed ? 'recomputed' : 'forward'} ${market}`] ??= { compared: 0, changedReturn: 0, changedStage: 0 };
    bucket.compared += 1;
    if (value !== alternative[0]) bucket.changedReturn += 1;
    if (state !== alternative[1]) {
      bucket.changedStage += 1;
      if (stageExamples.filter((row) => row.market === market && row.recomputed === (day.recomputed === true)).length < 6) stageExamples.push({ date: day.date, key, market, recomputed: day.recomputed === true, published: [value, state], alternate: alternative });
    }
  }
}
const historyRead = scenario.themes.map((row) => {
  const rebuilt = byStage.get(stageKey(row));
  const different = ['state', 'basis', 'benchmark', 'ret1m', 'ret3m', 'ret6m', 'above50'].filter((field) => !Object.is(row[field], rebuilt?.[field]));
  if (different.length) stageMismatches.push({ key: stageKey(row), differences: different.map((key) => [key, row[key], rebuilt?.[key]]) });
  const raw = stageHistoryOf(scenario.themeHistory, row, 120);
  const validDates = new Set(openSessionDatesBetween(raw[0].date, row.basis, { market: row.market, unknownYear: 'reject' }));
  validDates.add(raw[0].date);
  const marketOnly = raw.filter((day) => validDates.has(day.date));
  const rendered = raw.slice(-10);
  return { key: stageKey(row), state: row.state, basis: row.basis, benchmark: row.benchmark,
    otherMarketNonSessions: raw.filter((day) => !validDates.has(day.date)).map((day) => day.date),
    rendered, renderedRun: stageRun(rendered), recentChange: recentStageChange(raw), marketOnlyChange: recentStageChange(marketOnly) };
});

const stable = { status: 'current', playbookVersion: scenario.playbookVersion, basis: { themeAsOfByMarket: { US: session } }, themes: [{ market: 'US', id: 'test', basis: 'bad-date', state: 'leading' }] };
assert.equal(scenarioBasisCurrent('bad-date', 'US', clock), true);
assert.equal(scenarioStateCurrent(stable, { nowMs: clock }), true);
assert.equal(themeStagesFor({ _aioScenarioState: stable }, { themeIds: ['test'], nowMs: clock }).length, 1);
const disagreement = [{ date: '2026-11-25', state: 'weak' }, { date: '2026-11-26', state: undefined }, { date: '2026-11-27', state: 'leading' }, { date: '2026-11-30', state: 'leading' }, { date: '2026-12-01', state: 'leading' }];
assert.equal(recentStageChange(disagreement), null);
assert.equal(recentStageChange(disagreement.filter((day) => day.date !== '2026-11-26')).date, '2026-11-27');
const fromModelA = { schemaVersion: 'theme-stage-history.v1', rule: backfill.rule, history: [{ date: '2026-11-25', themes: { 'US:test': [0, 'weak'] } }] };
const fromModelB = { ...fromModelA, history: [{ date: '2026-11-25', themes: { 'US:test': [0, 'leading'] } }] };
const merged = mergeThemeHistory(mergeThemeHistory([], fromModelA), fromModelB);
assert.equal(merged[0].themes['US:test'][1], 'weak');

const syntheticConsensus = { rows: Object.fromEntries(Array.from({ length: 8 }, (_, index) => [`T${index}`, { asOf: new Date(clock).toISOString(), fwd: index ? { up4w: 2, down4w: 0 } : { up4w: 3 } }])) };
const syntheticWeights = { rows: Object.keys(syntheticConsensus.rows).map((sym) => ({ sym, sector: 'Information Technology', weight: 1 })) };
const partial = groupRevisions({ symbols: Object.keys(syntheticConsensus.rows), consensus: syntheticConsensus, now: clock, minMeasured: 8 });
const partialIndex = buildIndexEarnings({ weights: syntheticWeights, consensus: syntheticConsensus, now: clock });
assert.equal(partial.up, 8);
assert.equal(partialIndex.sectors.length, 0);
assert.equal(priceEstimateCell('behind', 'even'), 'neither');
const asOf = new Date(clock).toISOString();
const projectedQuarters = ['Jan 2027', 'Apr 2027', 'Jul 2027', 'Oct 2027'].map((fiscalEnd) => ({ fiscalEnd, consensusEPSForecast: 2, noOfEstimates: 5 }));
const reportedQuarters = ['Jan 2026', 'Apr 2026', 'Jul 2026', 'Oct 2026'].map((fiscalQtrEnd) => ({ fiscalQtrEnd, eps: 1 }));
const reported = { earningsSurpriseTable: { rows: reportedQuarters } };
const missingRevision = buildConsensusRow({ quarterlyForecast: { rows: projectedQuarters } }, reported, asOf);
const duplicatedQuarter = buildConsensusRow({ quarterlyForecast: { rows: [projectedQuarters[0], ...projectedQuarters] } }, reported, asOf);
assert.deepEqual([missingRevision.fwd.up4w, missingRevision.fwd.down4w], [0, 0]);
assert.equal(groupRevisions({ symbols: ['SYNTH'], consensus: { rows: { SYNTH: missingRevision } }, now: clock }).flat, 1);
assert.equal(duplicatedQuarter.fwd.to, '2027-07');
const amc = calendar.earnings.find((row) => row.symbol === 'MRVL' && row.date === '2026-12-01');
const amcFilterAt = earningsMoment(amc).atMs;
assert.equal(new Date(amcFilterAt).toISOString(), '2026-12-01T21:05:00.000Z');
const earlier = upcomingEarnings(calendar, ['MRVL'], { after: '2026-11-30' });
const afterClose = upcomingEarnings(calendar, ['MRVL'], { after: '2026-12-01' });
assert.equal(earlier.length, 1);
assert.equal(afterClose.length, 0);

result.consensus = { generatedAt: consensus.generatedAt, asOf: prices.revisionsAsOf, artifactCoverage: consensus.coverage, session, spy, clock: new Date(clock).toISOString(),
  universe: independentRevisions(universe, clock), themes: themesReviewed, sectors: sectorReviewed,
  factLines: { sectors: sectorEvidenceFactLine(sectors), themes: themeEvidenceFactLine(prices) },
  fixtures: { singleSide: { group: partial, indexSectorCount: partialIndex.sectors.length }, evenAndBehind: priceEstimateCell('behind', 'even'),
    noOriginalRevisionCounts: missingRevision.fwd, duplicateQuarter: duplicatedQuarter.fwd,
    sameDayAfterClose: { symbol: amc.symbol, usDay: amc.date, basedOnCalendarReceivedLater: true, probeAt: '2026-12-01T21:02:00Z', sessionFilterAt: new Date(amcFilterAt).toISOString(),
      reportedUpcomingFromNov30: earlier.length, reportedUpcomingFromDec1: afterClose.length } } };
result.scenario = { asOf: scenario.basis, generatedAt: scenario.generatedAt, states: scenario.themes.length, recomputedStates: published.themes.length,
  stageMismatches, historyPopulation, comparisonByType, stageExamples, history: historyRead,
  fixtures: { malformedBasisAccepted: true, mixedSession: { union: recentStageChange(disagreement), usOnly: recentStageChange(disagreement.filter((day) => day.date !== '2026-11-26')) }, priorBackfillWinsNewBackfill: merged[0] } };

writeFileSync(output, `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify({ themes: themesReviewed.length, sectors: sectorReviewed.length, stageRows: scenario.themes.length, stageMismatches: stageMismatches.length, output }));
