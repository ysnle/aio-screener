import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { alignCloses, attachMonthlyRate, windowDrawdown, summariseOutcomes } from '../src/domain/scenarios/outcome-history.js';
import { analogScan, BRANCH_ANALOGS, THEME_STAGE_RULE } from '../src/domain/scenarios/analogs.js';
import { scenarioBasisCurrent, themeStagesFor, THEME_PLAYBOOK_VERSION } from '../src/domain/scenarios/theme-stage.js';
import { loadThemeMaps, mergeThemeHistory } from '../scripts/build-scenario-state.mjs';
import { skipRebuild } from '../scripts/build-scenario-outcomes.mjs';
import { buildGroupStrength } from '../src/domain/themes/group-strength.js';
import { groupRevisions } from '../src/domain/themes/group-revisions.js';
import { relativeRotationTrail, computeRelativeRotation } from '../src/domain/themes/rrg.js';
import { mergeRotationDetail } from '../src/domain/themes/rotation-detail.js';
import { selectProducedRotation } from '../src/domain/themes/produced-rotation.js';
import { expandScreenerArtifact } from '../src/data/screener-extended.js';
import { buildTreasuryCurveSpread } from '../src/domain/macro/treasury-curve.js';
import { inflationDirection, bandDirection, brentWtiFromSeries } from '../src/domain/macro/macro-signals.js';
import { memberRevision } from '../src/domain/fundamental/consensus-limits.js';

const source = 'e4a17715db36dc9db2528dcdc3b3509af013ee09';
const previous = 'fff0a3f7a166899ef75255de98c877eeea391bb5';
const current = '6a1bfab4f269b7dd07788dc795e876967eca9e90';
const [repo, output] = process.argv.slice(2);
const checks = [];
function check(id, unit, input, expected, run) {
  try { const actual = run(); checks.push({ id, unit, input, expected, actual, match: isDeepStrictEqual(expected, actual) }); }
  catch (error) { checks.push({ id, unit, input, expected, error: String(error), match: false }); }
}
const git = (...args) => execFileSync('git', ['-C', repo, ...args], { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024, windowsHide: true }).trim();
const read = (commit, file) => JSON.parse(git('show', `${commit}:public-data/${file}.json`));
const dec = (x, p = 8) => x == null ? null : +Number(x).toFixed(p);
const day = (i) => new Date(Date.UTC(2026, 6, 1 + i)).toISOString().slice(0, 10);
const now = Date.parse('2026-12-01T16:00:00Z'); // US still open, previous completed close 11/30

check('ANALOG-01', 'scenarios/analogs:analogScan', 'WTI 100→115 is exactly the inclusive 15% change after 20 observations', [20], () => analogScan(Array.from({ length: 43 }, (_, i) => ({ date: day(i), spx: 100 + i, wti: i < 20 ? 100 : 115 })), BRANCH_ANALOGS.oilshock)?.cases);
check('ANALOG-02', 'scenarios/analogs:analogScan', 'WTI 114.99, 115.01; 20 later closes available', [[], [20]], () => [114.99, 115.01].map((newOil) => analogScan(Array.from({ length: 43 }, (_, i) => ({ date: day(i), spx: 100 + i, wti: i < 20 ? 100 : newOil })), BRANCH_ANALOGS.oilshock)?.cases));
check('ANALOG-03', 'scenarios/analogs:analogScan', 'all days hit: testable windows and separate non-overlap population', [10, [2, 6, 10]], () => { const out = analogScan(Array.from({ length: 15 }, (_, i) => ({ date: day(i), spx: 100 + i })), { needs: [], test: () => true }, { lookback: 2, horizon: 3 }); return [out.base.length, out.cases]; });
check('ANALOG-04', 'scenarios/outcome-history:alignCloses', 'one valid join; no forward fill for missing VIX', [{ date: day(0), spx: 100 }, { date: day(1), spx: 101, vix: 22 }], () => alignCloses({ spx: [[day(0), 100], [day(1), 101]], vix: [[day(1), 22]] }));
check('ANALOG-05', 'scenarios/outcome-history:attachMonthlyRate', 'month-end period rate has no own daily availability; sourced as approximation only', [5, null], () => attachMonthlyRate([{ date: '2026-07-02' }, { date: '2026-08-01' }], [['2026-07', 5]]).map((r) => r.cash ?? null));
check('ANALOG-06', 'scenarios/outcome-history:windowDrawdown/summariseOutcomes', 'recover after an exact five-percent drawdown; plus one non-drawdown case', [-5, 1, 50], () => { const dd = windowDrawdown([100, 95, 105], 0, 2); const out = summariseOutcomes([5, 2], {}, { drawdowns: [dd, 0], base: { outcomes: [5, 2], drawdowns: [dd, 0] } }); return [dec(dd), out.dd5, out.baseDd5Pct]; });

const state = (overrides = {}) => ({ status: 'current', playbookVersion: THEME_PLAYBOOK_VERSION, basis: { themeAsOfByMarket: { US: '2026-11-30' } }, themes: [{ id: 'sector', market: 'US', state: 'leading', basis: '2026-11-30' }], ...overrides });
const stages = (snapshot) => themeStagesFor({ _aioScenarioState: snapshot }, { nowMs: now, themeIds: ['sector'], market: 'US' });
check('STATE-MKT-01', 'scenarios/theme-stage:scenarioBasisCurrent', 'latest, prior exact calendar day, old, future, malformed', [true, true, false, false, false], () => ['2026-11-30', '2026-11-27', '2026-11-20', '2026-12-01', 'no-date'].map((s) => scenarioBasisCurrent(s, 'US', now)));
check('STATE-MKT-02', 'scenarios/theme-stage:themeStagesFor', 'current payload with no row date and no market-basis date', 0, () => stages(state({ basis: {}, themes: [{ id: 'sector', market: 'US', state: 'leading' }] })).length);
check('STATE-MKT-03', 'scenarios/theme-stage:themeStagesFor', 'missing or wrong model, and aligned current one', [0, 0, 1], () => [state({ playbookVersion: null }), state({ playbookVersion: 'other' }), state()].map((s) => stages(s).length));
check('STATE-MKT-04', 'scripts/build-scenario-state:mergeThemeHistory', 'prior recomputed row can be filled; originally recorded later row does not backfill unknown new group', [{ a: 1, b: 2 }, { a: 1 }], () => mergeThemeHistory([{ date: day(0), themes: { a: 1 }, recomputed: true }, { date: day(1), themes: { a: 1 } }], { schemaVersion: 'theme-stage-history.v1', rule: THEME_STAGE_RULE, history: [{ date: day(0), themes: { a: 2, b: 2 } }, { date: day(1), themes: { b: 2 } }] }).map((row) => row.themes));

const curve = (a, b, metric, cut = 'x') => buildTreasuryCurveSpread({ twoY: 3.5, tenY: 4, officialSpread: metric, officialSpreadMeta: { cutId: cut, observedAt: a }, legs: { twoY: { cutId: 'x', observedAt: a }, tenY: { cutId: 'x', observedAt: b } } });
check('MACRO-LINK-01', 'macro/treasury-curve:buildTreasuryCurveSpread', 'normal same date and returned curve points', [true, 0.5], () => { const r = curve(day(0), day(0), null); return [r.comparable, r.spread]; });
check('MACRO-LINK-02', 'macro/treasury-curve:buildTreasuryCurveSpread', 'same cut string but explicit dates disagree', [false, null], () => { const r = curve(day(0), day(1), null); return [r.comparable, r.spread]; });
check('MACRO-LINK-03', 'macro/treasury-curve:buildTreasuryCurveSpread', 'matched cut and date: official 0.20 pp while verified legs yield 0.50 pp', [false, null], () => { const r = curve(day(0), day(0), .2); return [r.comparable, r.spread]; });
check('MACRO-LINK-04', 'macro/macro-signals:bandDirection/inflationDirection', 'on boundaries; absent values; PCE reaccelerates while CPI decelerates', ['flat', 'flat', null, 'mixed'], () => [bandDirection(0.25, 0.25), bandDirection(-0.25, 0.25), bandDirection(null, 0.25), inflationDirection({ pce: { date: day(0), pace: 4, yoy: 3 }, cpi: { date: day(0), pace: 2, yoy: 3 } }).state]);
check('MACRO-LINK-05', 'macro/macro-signals:brentWtiFromSeries', 'quoted $60/$50 final pair, Brent +20%, WTI flat, same dates', [10, 20, 0, true], () => { const wti = Array.from({ length: 21 }, (_, i) => ({ date: day(i), value: 50 })); const r = brentWtiFromSeries({ wti, brent: wti.map((p, i) => ({ ...p, value: i === 20 ? 60 : 50 })) }); return [r.spread, dec(r.brent20), r.wti20, r.held]; });

const theme = { id: 'G', nameKr: '비교', subThemes: [{ name: '혼합', tickers: ['AAA','BBB','CCC','DDD'] }] };
const groupRows = (dates) => ['AAA','BBB','CCC','DDD'].map((sym, i) => ({ sym, factorSessionDate: dates[i], ret3m: i + 1, ret1m: i + 1, pctSma50: i > 1 ? 5 : -5 }));
check('THEME-GRAIN-01', 'themes/group-strength:buildGroupStrength', 'four names, two closing days; same-day return and participation share held', [false, null, null], () => { const g = buildGroupStrength({ themes: [theme], rows: groupRows([day(0),day(0),day(1),day(1)]) }).groups[0]; return [g.comparisonAligned, g.ret3m, g.above50Pct]; });
check('THEME-GRAIN-02', 'themes/group-strength:buildGroupStrength', 'same inputs with one common closing day', [2.5, 50, 1], () => { const g = buildGroupStrength({ themes: [theme], rows: groupRows(Array(4).fill(day(0))) }).groups[0]; return [g.ret3m, g.above50Pct, g.rank]; });
const assigned = (name) => ({ ...theme, id: name });
check('THEME-GRAIN-03', 'themes/group-strength:buildGroupStrength', 'equal median among two distinct groups; permute group input order', [[1, 1], [1, 1]], () => [[assigned('A'), assigned('B')], [assigned('B'), assigned('A')]].map((themes) => buildGroupStrength({ themes, rows: groupRows(Array(4).fill(day(0))) }).groups.sort((a,b) => a.id.localeCompare(b.id)).map((g) => g.rank)));
const estimates = { rows: { 'BRK-B': { asOf: '2026-11-30', fwd: { up4w: 2, down4w: 0 } } } };
check('THEME-GRAIN-04', 'themes/group-revisions:groupRevisions', 'one Berkshire listing presented in dash and dot punctuation', [1, 1, 1], () => { const g = groupRevisions({ symbols: ['BRK-B', 'BRK.B'], consensus: estimates, now }); return [g.up, g.measured, g.listed]; });
check('THEME-GRAIN-05', 'fundamental/consensus-limits:memberRevision', 'upward count present and downward count missing, versus explicitly confirmed zero', [null, 'up'], () => [{ up4w: 3 }, { up4w: 3, down4w: 0 }].map((fwd) => memberRevision({ asOf: '2026-11-30', fwd }, now)));

const rebase = Array.from({ length: 80 }, (_, i) => 100 + i + i * i * 0.08);
const neutral = (m) => [dec(m.rsRatio), dec(m.rsMomentum ?? m.rsMom)];
check('RRG-01', 'themes/rrg:relativeRotationTrail', 'shorter asset is exactly 2× same latest 60 benchmark sessions', [100, 100], () => neutral(relativeRotationTrail({ history: rebase.slice(-60).map((x) => 2*x), benchmarkHistory: rebase, sessions: 1 })[0]));
check('RRG-02', 'themes/rrg:computeRelativeRotation', 'same shorter asset matching benchmark tail; single-point primitive aligns it', [100, 100], () => neutral(computeRelativeRotation({ history: rebase.slice(-60).map((x) => 2*x), benchmarkHistory: rebase })));

const reports = [];
for (const rev of [source, previous, current]) {
  const marketData = read(rev, 'data'), detail = read(rev, 'rotation-detail'), scenario = read(rev, 'scenario-state'), consensus = read(rev, 'consensus-estimates');
  const screen = expandScreenerArtifact(read(rev, 'screener'));
  const rows = Object.entries(screen.data).map(([sym, row]) => ({ ...row, sym, market: row.listingMarket || (/\.K[SQ]$/.test(sym) ? 'KR' : 'US') }));
  const { usThemes } = loadThemeMaps();
  const groupRead = buildGroupStrength({ themes: usThemes, rows });
  const groups = groupRead.groups;
  const joint = mergeRotationDetail(marketData.rotationHistory, detail);
  const comparison = { positions: 0, points: 0, absentSource: [], errors: [], directions: 0 };
  for (const [symbol, point] of Object.entries(joint?.items || {})) {
    const sourceSeries = point.relativeStrength || [];
    const values = sourceSeries.map((r) => r.value);
    if (sourceSeries.length < 30 || !Array.isArray(point.trail)) { comparison.absentSource.push(symbol); continue; }
    const independent = (end) => {
      const length = Math.min(50, end - 10);
      const area = (stop) => 100 * values[stop - 1] / (values.slice(stop - length, stop).reduce((sum, v) => sum + v, 0) / length);
      const ratio = area(end); return [ratio, 100*ratio/area(end - 10)];
    };
    const assertPair = (period, actual, expected) => {
      if (Math.max(...actual.map((v, i) => Math.abs(v - expected[i]))) > 0.00011) comparison.errors.push({ symbol, period, actual, expected: expected.map((x) => dec(x, 4)) });
    };
    comparison.positions++;
    assertPair(point.sessionDate, [point.rsRatio, point.rsMomentum], independent(values.length));
    const q = point.rsRatio >= 100 ? point.rsMomentum >= 100 ? 'Leading' : 'Weakening' : point.rsMomentum >= 100 ? 'Improving' : 'Lagging';
    if (point.quadrant === q) comparison.directions++;
    for (const entry of point.trail) {
      const index = sourceSeries.findIndex((row) => row.sessionDate === entry.sessionDate);
      if (index < 29) continue;
      comparison.points++;
      assertPair(entry.sessionDate, [entry.rsRatio, entry.rsMomentum], independent(index + 1));
    }
  }
  const singleCount = Object.entries(consensus.rows).filter(([, row]) => { const f = row.fwd || {}; return (f.up4w == null) !== (f.down4w == null); });
  const revisions = singleCount.map(([symbol, row]) => ({ symbol, asOf: row.asOf, kind: memberRevision(row, Date.parse(consensus.generatedAt)), fwd: { up4w: row.fwd.up4w ?? null, down4w: row.fwd.down4w ?? null } }));
  const tiedRank = (key) => {
    const comparable = groups.filter((g) => g.current && !g.smallSample && g[key] != null);
    return new Map(comparable.map((g) => [g.id, 1 + comparable.filter((other) => other[key] > g[key]).length]));
  };
  const ranks = ['ret1m', 'ret3m'].map(tiedRank);
  const band = Math.max(3, Math.round(Math.min(...ranks.map((entry) => entry.size)) * 0.15));
  const rankEffects = groups.flatMap((g) => {
    const [one, three] = ranks.map((map) => map.get(g.id) ?? null);
    const shift = one != null && three != null ? three - one : null;
    const direction = shift == null ? null : shift >= band ? 'improving' : shift <= -band ? 'weakening' : 'steady';
    return (g.rank1m === one && g.rank3m === three && g.direction === direction) ? [] : [{ id: g.id, publishedAlgorithm: [g.rank1m, g.rank3m, g.direction], sharedTie: [one, three, direction] }];
  });
  const treasury = marketData.macro._treasury;
  const v = treasury?.values || {};
  reports.push({ rev, rotation: { summaryGeneratedAt: marketData.rotationHistory?.generatedAt, detailGeneratedAt: detail.generatedAt, comparison }, group: { total: groups.length, rankEffects, mixedWithPercent: groups.filter((g) => !g.comparisonAligned && g.above50Pct != null).map((g) => ({ id: g.id, above50Pct: g.above50Pct, memberBasis: [...new Set(g.rankedMembers.filter((r) => r.included).map((r) => r.basis))] })) }, revisions, scenario: { total: scenario.themes.length, unstamped: scenario.themes.filter((row) => row.state && !row.basis && !scenario.basis?.themeAsOfByMarket?.[row.market]).length, status: scenario.status, playbookVersion: scenario.playbookVersion }, treasury: { asOf: treasury?.observedAt, two: v.dgs2, ten: v.dgs10, spread: v.t10y2y, discrepancyPp: v.t10y2y != null ? dec(v.t10y2y - (v.dgs10 - v.dgs2)) : null } });
}

const base = read(source, 'data').rotationHistory;
const oldDetail = read(source, 'rotation-detail');
const aRow = Object.entries(base.items).find(([, row]) => Array.isArray(oldDetail.items[row.symbol]?.trail)) || Object.entries(base.items).find(([symbol]) => oldDetail.items[symbol]?.trail?.length);
const sampleSymbol = aRow[0], sample = aRow[1], sampleTime = Date.parse(base.generatedAt);
check('RRG-03', 'themes/rotation-detail:mergeRotationDetail', 'earlier model detail contains the same listing and closing day', null, () => mergeRotationDetail(base, { ...oldDetail, modelVersion: 'rrg.v2' }).items[sampleSymbol].trail?.length ?? null);
check('RRG-04', 'themes/rotation-detail:mergeRotationDetail', 'same model, shifted day for one listing', [null, 'rotation-detail.json'], () => { const a = mergeRotationDetail(base, { ...oldDetail, items: { ...oldDetail.items, [sampleSymbol]: { ...oldDetail.items[sampleSymbol], sessionDate: day(0) } } }); return [a.items[sampleSymbol].trail ?? null, a.detailFile]; });
check('RRG-05', 'themes/produced-rotation:selectProducedRotation', 'valid same-session row, then same row with missing aligned-session count', [true, false], () => [base, { ...base, items: { ...base.items, [sampleSymbol]: { ...sample, alignedSessionCount: undefined } } }].map((o) => !!selectProducedRotation(o, sampleSymbol, sampleTime)));
const outcome = read(source, 'scenario-outcomes');
check('STATE-MKT-05', 'scripts/build-scenario-outcomes:skipRebuild', 'skip fresh callable outcome; future generatedAt date must never extend the freshness window', [true, false], () => [skipRebuild(outcome, Date.parse(outcome.generatedAt) + 1000), skipRebuild({ ...outcome, generatedAt: '2027-03-01T00:00:00Z' }, now)]);

const ranges = [source, ...git('log', '--reverse', '--format=%H', `${source}..${current}`, '--', 'public-data/data.json').split(/\r?\n/).filter(Boolean)];
const rotationWindows = ranges.map((rev) => {
  const board = read(rev, 'data').rotationHistory;
  const data = read(rev, 'rotation-detail');
  let sessionMatched = 0, differentAxis = 0, detailsWithTrail = 0;
  for (const [symbol, row] of Object.entries(board.items || {})) {
    const detailRow = data.items[symbol];
    if (!detailRow || detailRow.sessionDate !== row.sessionDate) continue;
    sessionMatched++;
    const last = detailRow.trail?.at(-1);
    if (!last) continue;
    detailsWithTrail++;
    if (Math.abs(last.rsRatio - row.rsRatio) > 0.00011 || Math.abs(last.rsMomentum - row.rsMomentum) > 0.00011) differentAxis++;
  }
  return { rev, boardAt: board.generatedAt, dataAt: data.generatedAt, sameModel: board.modelVersion === data.modelVersion, sessionMatched, detailsWithTrail, differentAxis };
});

const totals = { cases: checks.length, match: checks.filter((row) => row.match).length, differing: checks.filter((row) => !row.match).length };
const result = { source, current, totals, checks, reports, rotationWindows };
if (output) writeFileSync(output, JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ totals, differing: checks.filter((row) => !row.match), rotationWindows: { total: rotationWindows.length, differentModel: rotationWindows.filter((x) => !x.sameModel).length, anyAxisDrift: rotationWindows.filter((x) => x.differentAxis > 0).length, differentProductionTime: rotationWindows.filter((x) => x.boardAt !== x.dataAt).length, examples: rotationWindows.filter((x) => x.differentAxis > 0).slice(0, 2) }, reports: reports.map((r) => ({ ...r, revisions: { count: r.revisions.length, examples: r.revisions.slice(0, 5) }, rotation: { ...r.rotation, comparison: { ...r.rotation.comparison, errors: { count: r.rotation.comparison.errors.length, examples: r.rotation.comparison.errors.slice(0, 3) } } } })) }, null, 2));
