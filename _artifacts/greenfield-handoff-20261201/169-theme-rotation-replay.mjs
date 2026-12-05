import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [source, output, code, codeRevision, snapshot] = process.argv.slice(2);
assert.ok(source && output && code && codeRevision && snapshot, 'usage: node <script> <artifact directory> <result file> <extracted code root> <code SHA> <artifact SHA>');
const from = (file) => import(pathToFileURL(resolve(code, file)));
const { readThemeMap, readKrThemeMap } = await from('scripts/lib/classic-registries.mjs');
const { openSessionDatesBetween } = await from('src/domain/market/session/market-calendar.js');
const { narrativeOf, rotationFacts, rotationPlainSaid, rotationReadOf, rotationState, ROTATION_RULES } = await from('src/domain/market/rotation/rotation-read.js');
const { rotationDaySaid, rotationPairLead, rotationWindowsSaid } = await from('src/domain/market/rotation/rotation-pairs.js');
const { mergeRotationDetail, rotationDetailPending } = await from('src/domain/themes/rotation-detail.js');
const { currentRotationItems, selectProducedRotation } = await from('src/domain/themes/produced-rotation.js');
const { recentReturnDatesErrors, recentReturnsLedger } = await from('src/domain/market/day/recent-returns.js');
const { expandScreenerArtifact } = await from('src/data/screener-extended.js');
const { rrgZone } = await from('src/domain/themes/recent-check.js');
const evidence = { codeRevision, snapshot, files: {}, checks: {} };
function load(name) {
  const bytes = readFileSync(join(source, name));
  evidence.files[name] = { bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
  return JSON.parse(bytes);
}
const market = load('market-day.json');
const { rotationHistory: summary } = load('data.json');
const detail = load('rotation-detail.json');
const screener = expandScreenerArtifact(load('screener.json'));
const themes = readThemeMap({ rootDir: code });
const recent = market.recent;
const dates = recent.dates.US;
const asOf = market.sessions.us;
const low = '2026-11-20'; // deliberately selected date for the optional low-window function
const clock = Date.parse('2026-12-04T12:25:00Z');
const set = (values) => [...new Set(values)];
const byTheme = Object.fromEntries(themes.map((theme) => [theme.id, theme]));
const stocks = (id) => set([...byTheme[id].leaders, ...byTheme[id].subThemes.flatMap((sub) => sub.tickers)]);
const software = Object.fromEntries(byTheme.software.subThemes.map((sub) => [sub.name, sub.tickers]));
const registered = set(themes.flatMap((theme) => stocks(theme.id)));
const marketRows = Object.keys(recent.rows).filter((symbol) => !symbol.endsWith('.KS') && !symbol.endsWith('.KQ'));
const groups = {
  market: marketRows,
  semis: stocks('semiconductor'),
  aiInfra: stocks('ai_infra').filter((symbol) => !stocks('semiconductor').includes(symbol)),
  security: set(software['사이버보안']),
  saas: set(software['엔터프라이즈 SaaS']),
  appSoftware: set(Object.entries(software).filter(([key]) => !['사이버보안', '엔터프라이즈 SaaS', '클라우드 인프라', 'IT 서비스'].includes(key)).flatMap(([, values]) => values))
};
groups.softwareEx = set([...groups.saas, ...groups.appSoftware]);
groups.ai = set([...groups.semis, ...groups.aiInfra]);
const pairGroups = { 'security-software': ['security', 'softwareEx'], 'semis-software': ['semis', 'softwareEx'], 'ai-market': ['ai', 'market'] };
const reproducedLedger = recentReturnsLedger(screener, { themes, krThemeMap: readKrThemeMap({ rootDir: code }) });
assert.deepEqual(reproducedLedger, recent);

const round = (value) => Math.round(value * 100) / 100;
const percentile = (numbers, p) => {
  const at = p * (numbers.length - 1), bottom = Math.floor(at);
  return numbers[bottom] + (at - bottom) * (numbers[Math.ceil(at)] - numbers[bottom]);
};
function independentCell(members, targetDates) {
  const values = [];
  for (const symbol of members) {
    const returns = targetDates.map((date) => recent.rows[symbol]?.[dates.indexOf(date)]);
    if (!returns.every(Number.isFinite)) continue;
    let value = 100;
    for (const dailyReturn of returns) value *= 1 + dailyReturn / 100;
    values.push(value - 100);
  }
  values.sort((first, second) => first - second);
  if (values.length < 3) return null;
  return {
    median: round(percentile(values, 0.5)),
    up: Math.round(100 * values.filter((value) => value > 0).length / values.length),
    spread: round(percentile(values, 0.75) - percentile(values, 0.25)),
    n: values.length
  };
}

const calendar = openSessionDatesBetween('2026-10-30', asOf, { unknownYear: 'reject' });
const ranges = { d1: calendar.slice(-1), s5: calendar.slice(-5), s20: calendar.slice(-20), low: calendar.filter((date) => date > low) };
const read = rotationReadOf({ themes, recent, asOf, low });
assert.deepEqual(read.windows.map((win) => win.id), Object.keys(ranges));
for (const win of read.windows) {
  const datesInWindow = ranges[win.id];
  assert.deepEqual(dates.slice(win.start, win.end + 1), datesInWindow);
  assert.equal(win.from, win.id === 's20' ? null : calendar[calendar.indexOf(datesInWindow[0]) - 1]);
  for (const [group, members] of Object.entries(groups)) assert.deepEqual(win.cells[group], independentCell(members, datesInWindow), `${win.id}/${group}`);
  for (const pair of win.pairs) {
    const [left, right] = pairGroups[pair.id];
    const gap = round(win.cells[left].median - win.cells[right].median);
    assert.deepEqual([pair.gap, pair.diverges], [gap, Math.abs(gap) >= win.gapPp]);
  }
}

const headlines = market.facts.filter((fact) => fact.kind === 'headline');
const narrative = narrativeOf(headlines.flatMap((fact) => [fact.title, fact.titleKo]));
const fixtureNarrative = narrativeOf(['SaaS prices unchanged after annual renewal', 'SaaS prices unchanged after annual renewal']);
assert.equal(fixtureNarrative?.count, 2);
const withoutDate = '2026-12-01';
const missingDateIndex = dates.indexOf(withoutDate);
const compressedRecent = {
  dates: { ...recent.dates, US: [calendar[calendar.indexOf(dates[0]) - 1], ...dates.filter((date) => date !== withoutDate)] },
  rows: Object.fromEntries(Object.entries(recent.rows).map(([symbol, returns]) => [symbol, [null, ...returns.filter((_, index) => index !== missingDateIndex)]]))
};
assert.deepEqual(recentReturnDatesErrors(compressedRecent.dates), []);
const compressed = rotationReadOf({ themes, recent: compressedRecent, asOf }).windows.find(({ id }) => id === 's5');
assert.equal(compressed.sessions, 5);
assert.notEqual(compressed.first, read.windows.find(({ id }) => id === 's5').first);

const boundaryGroups = { market: { median: 0.61 }, semis: { median: 2.11 }, saas: { median: 0.11 }, softwareEx: { median: 0.11 } };
const boundaryRule = ROTATION_RULES.windows[0];
const boundaryLead = boundaryGroups.semis.median - boundaryGroups.market.median;
const boundaryPair = boundaryGroups.semis.median - boundaryGroups.softwareEx.median;
assert.equal(boundaryLead, boundaryRule.leadPp);
assert.equal(round(boundaryPair), boundaryRule.gapPp);
assert.ok(boundaryPair < boundaryRule.gapPp);
assert.equal(rotationState(boundaryGroups, boundaryRule), 'none');
const shiftDay = (shift) => ({
  ...read,
  windows: read.windows.map((window) => window.id !== 'd1' ? window : {
    ...window, cells: Object.fromEntries(Object.entries(window.cells).map(([id, cell]) => [id, { ...cell, median: cell.median + shift }]))
  })
});
const down = shiftDay(-15);
assert.ok(Object.values(down.windows[0].cells).every((cell) => cell.median < 0));
assert.match(rotationPlainSaid(down).text, /돈은 .*몰렸고/);

evidence.checks.priceWindows = {
  asOf, suppliedLow: low, productionDateStart: dates[0], sourceSessions: market.sessions, screenerRowsReplayed: Object.keys(reproducedLedger.rows).length,
  universe: { registered: registered.length, rowCount: marketRows.length, marketOutsideRegistryCount: marketRows.filter((symbol) => !registered.includes(symbol)).length,
    marketOutsideRegistryExamples: marketRows.filter((symbol) => !registered.includes(symbol)).slice(0, 20), registryWithoutRow: registered.filter((symbol) => !marketRows.includes(symbol)) },
  registeredGroupSizes: Object.fromEntries(Object.entries(groups).map(([key, members]) => [key, members.length])),
  comparisons: { cellCalculations: read.windows.length * Object.keys(groups).length, pairCalculations: read.windows.flatMap((win) => win.pairs).length },
  windows: read.windows.map(({ id, sessions, first, from, to, state, cells, leaders, laggards, pairs }) => ({ id, sessions, first, from, trueStartClose: calendar[calendar.indexOf(first) - 1], to, state, cells, registeredOnlyMarket: independentCell(marketRows.filter((symbol) => registered.includes(symbol)), ranges[id]), leaders, laggards, pairs,
    excluded: Object.fromEntries(Object.entries(groups).map(([key, members]) => [key, members.filter((symbol) => ranges[id].some((date) => !Number.isFinite(recent.rows[symbol]?.[dates.indexOf(date)])))])) })),
  copy: { main: rotationDaySaid(read).text, windows: rotationWindowsSaid(read).text, detail: Object.fromEntries(['semiconductor', 'software', 'ai_infra'].map((id) => [id, rotationPairLead(read, id).text])), facts: rotationFacts(read, { narrative }) },
  fixtures: { missingOpenSession: { removed: withoutDate, dateValidatorErrors: recentReturnDatesErrors(compressedRecent.dates), reportedSessions: compressed.sessions, expected: ranges.s5, measured: compressedRecent.dates.US.slice(compressed.start, compressed.end + 1), median: compressed.cells.market.median },
    centiPercentagePointBoundary: { lead: boundaryLead, visualPairGap: round(boundaryPair), classificationPairGap: boundaryPair, requiredPairGap: boundaryRule.gapPp, state: rotationState(boundaryGroups, boundaryRule) },
    allNegative: { medians: Object.fromEntries(Object.entries(down.windows[0].cells).map(([id, cell]) => [id, cell.median])), said: rotationPlainSaid(down).text },
    headlineCounter: { inputWasSameHarmlessTitleTwice: true, result: fixtureNarrative } }
};

assert.equal(detail.modelVersion, summary.modelVersion);
assert.equal(detail.latestCompletedSession, summary.latestCompletedSession);
const joined = mergeRotationDetail(summary, detail);
assert.equal(rotationDetailPending(joined), false);
const points = currentRotationItems(joined, clock);
assert.equal(Object.keys(points).length, 42);
const allEtfs = [];
for (const [symbol, row] of Object.entries(points)) {
  const relative = row.relativeStrength;
  assert.equal(relative.length, row.alignedSessionCount);
  assert.equal(relative[0].value, 100);
  assert.equal(relative.at(-1).sessionDate, row.sessionDate);
  assert.deepEqual(relative.map((point) => point.sessionDate), set(relative.map((point) => point.sessionDate)).sort());
  const indexed = relative.map((point) => point.value);
  const divideByLocalMean = (last) => indexed[last] * 5000 / indexed.slice(last - 49, last + 1).reduce((sum, number) => sum + number, 0);
  const x = divideByLocalMean(indexed.length - 1);
  const y = x / divideByLocalMean(indexed.length - 11) * 100;
  const rawQuadrant = x >= 100 ? y >= 100 ? 'Leading' : 'Weakening' : y >= 100 ? 'Improving' : 'Lagging';
  assert.equal(row.trail.length, 20);
  const errors = row.trail.map((point, index) => {
    const last = indexed.length - row.trail.length + index;
    const trailX = divideByLocalMean(last);
    const trailY = trailX / divideByLocalMean(last - 10) * 100;
    assert.equal(relative[last].sessionDate, point.sessionDate);
    const error = Math.max(Math.abs(trailX - point.rsRatio), Math.abs(trailY - point.rsMomentum));
    assert.ok(error < 0.000051, `${symbol} ${point.sessionDate}`);
    return error;
  });
  const zone = rrgZone(row.rsRatio, row.rsMomentum, { trail: row.trail });
  allEtfs.push({ symbol, count: relative.length, maxHeadError: Math.max(Math.abs(x - row.rsRatio), Math.abs(y - row.rsMomentum)), maxTrailError: Math.max(...errors), summaryPoint: [row.rsRatio, row.rsMomentum], detailDerivedPoint: [x, y], summaryQuadrant: row.quadrant, detailDerivedQuadrant: rawQuadrant, stabilized: zone, daily: row.dailyPct, weekly: row.weeklyPct });
}
assert.ok(allEtfs.every((row) => row.maxTrailError < 0.000051 && row.maxHeadError < 1e-7 && row.summaryQuadrant === row.detailDerivedQuadrant));
assert.notEqual(detail.generatedAt, summary.generatedAt, 'The pinned public artifacts exhibit the mismatched-generation finding');

const wrongVersion = structuredClone(detail);
wrongVersion.modelVersion = 'rrg.fixture';
wrongVersion.generatedAt = '2026-12-03T22:00:00.000Z';
wrongVersion.items.XLK.relativeStrength.at(-1).value = 800;
wrongVersion.items.XLK.trail.at(-1).rsRatio = 800;
const wrongJoined = mergeRotationDetail(summary, wrongVersion);
const wrongSelected = selectProducedRotation(wrongJoined, 'XLK', clock);
assert.equal(wrongSelected.relativeStrength.at(-1).value, 800);
assert.equal(wrongSelected.trail.at(-1).rsRatio, 800);
assert.equal(rotationDetailPending(wrongJoined), false);
const wrongDate = structuredClone(detail);
wrongDate.items.XLK.sessionDate = '2026-12-02';
const dateHeld = mergeRotationDetail(summary, wrongDate);
assert.equal(rotationDetailPending(dateHeld), true);
assert.equal(dateHeld.items.XLK.trail, undefined);
const clockCases = Object.fromEntries(['2026-12-04T21:04:59Z', '2026-12-04T21:05:00Z', '2026-12-07T21:05:00Z'].map((timestamp) => {
  const time = Date.parse(timestamp);
  return [timestamp, { strict: selectProducedRotation(joined, 'XLK', time)?.sessionDate ?? null, oneSessionLag: selectProducedRotation(joined, 'XLK', time, { lagSessions: 1 })?.lagging ?? null }];
}));
assert.deepEqual(Object.values(clockCases), [{ strict: '2026-12-03', oneSessionLag: false }, { strict: null, oneSessionLag: true }, { strict: null, oneSessionLag: null }]);

evidence.checks.etfRelative = { artifactSession: summary.latestCompletedSession, summaryGeneratedAt: summary.generatedAt, detailGeneratedAt: detail.generatedAt, rights: summary.rightsStatus,
  clock: new Date(clock).toISOString(), rows: allEtfs, pointsChecked: allEtfs.length, trailPointsChecked: allEtfs.length * 20,
  maxHeadError: Math.max(...allEtfs.map((row) => row.maxHeadError)), maxTrailError: Math.max(...allEtfs.map((row) => row.maxTrailError)),
  differentCoordinates: allEtfs.filter((row) => row.maxHeadError >= 1e-7).map((row) => row.symbol), differentQuadrants: allEtfs.filter((row) => row.summaryQuadrant !== row.detailDerivedQuadrant).map((row) => row.symbol),
  wrongVersion: { summaryRatio: wrongSelected.rsRatio, attachedTrailRatio: wrongSelected.trail.at(-1).rsRatio, attachedRelativeStrength: wrongSelected.relativeStrength.at(-1).value, pending: rotationDetailPending(wrongJoined) },
  wrongSession: { pending: rotationDetailPending(dateHeld), attached: !!dateHeld.items.XLK.trail }, clockCases };

writeFileSync(output, JSON.stringify(evidence, null, 2) + '\n');
console.log(JSON.stringify({ windows: evidence.checks.priceWindows.comparisons, etfs: allEtfs.length, trail: evidence.checks.etfRelative.trailPointsChecked, output }));
