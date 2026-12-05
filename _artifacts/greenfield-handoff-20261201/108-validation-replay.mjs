import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [root, overlay, scratch, browserPath, output] = process.argv.slice(2);
const from = (path) => import(pathToFileURL(resolve(root, path)).href);
const [archiveOps, reader, scoreOps, gates, fp, validation] = await Promise.all([
  from('scripts/lib/candidate-archive.mjs'), from('src/domain/screener/candidate-record.js'), from('scripts/backtest-trading-score.mjs'),
  from('scripts/build-validation-gates.mjs'), from('src/domain/screener/model-fingerprint.js'), from('src/ui/components/screener-validation.js')
]);
const hashes = {};
const bytes = (name) => {
  const path = existsSync(join(overlay, name)) ? join(overlay, name) : join(root, 'public-data', name);
  const value = readFileSync(path);
  hashes[name] = createHash('sha256').update(value).digest('hex');
  return value;
};
const load = (name) => JSON.parse(bytes(`${name}.json`));
const checks = [];
const check = (family, id, expected, actual, evidence = null) => checks.push({ family, id, expected, actual, pass: JSON.stringify(expected) === JSON.stringify(actual), evidence });
const r = (x, d) => Number(x.toFixed(d)) || 0;
const mean = (values) => values.reduce((s, n) => s + n, 0) / values.length;
const meanT = (values) => {
  const average = mean(values);
  const variance = values.reduce((s, x) => s + (x - average) ** 2, 0) / (values.length - 1);
  return average / Math.sqrt(variance / values.length);
};
const near = (x, y, error) => Math.abs(x - y) <= error + 1e-9;
const sc = load('screener'), historical = load('backtest-history'), archive = load('screener-candidate-archive');
const backtest = sc.backtest;
const browser = JSON.parse(readFileSync(browserPath, 'utf8'));
const dateSeries = backtest.dateAlignment.calendarDates;
const points = [];
for (const [index, date] of backtest.spreadDates.entries()) {
  const top = backtest.topQuintileMeanByDate[index], bottom = backtest.bottomQuintileMeanByDate[index];
  const gross = backtest.quantileSpreadByDate[index], net = backtest.quantileSpreadNetByDate[index], cost = backtest.transactionCostByDate[index];
  const after = dateSeries[dateSeries.indexOf(date) + backtest.fwdDays];
  check('retrospective-point', date, { gross: true, net: true, nextOpen: true }, { gross: near(top - bottom, gross, 0.015), net: near(gross - cost, net, 0.011), nextOpen: typeof after === 'string' }, { top, bottom, gross, net, cost, after });
  points.push({ date, top, bottom, gross, net, cost, after });
}
const net = points.map((p) => p.net), stressed = points.map((p) => p.gross - 2 * p.cost);
const final = historical.at(-1);
const signed = (x) => `${x > 0 ? '+' : ''}${x.toFixed(2)}%p`;
check('retrospective-summary', 'public-means-and-wins', { gross: backtest.quantileSpread, net: backtest.quantileSpreadNet, winRate: backtest.netHitRate, cost: backtest.transactionCostPct },
  { gross: r(mean(points.map((p) => p.gross)), 2), net: r(mean(net), 2), winRate: r(net.filter((x) => x > 0).length / net.length * 100, 1), cost: r(mean(points.map((p) => p.cost)), 3) });
check('retrospective-summary', 'history-latest-summary', { date: sc.factorSessionDateByMarket.US, fingerprint: backtest.modelFingerprint, spread: backtest.quantileSpreadNet }, { date: final.session, fingerprint: final.modelFingerprint, spread: final.quantileSpreadNet });
check('retrospective-summary', 'nonoverlap-on-reference-calendar', true, points.slice(1).every((p, i) => p.date >= points[i].after), { horizons: points.map(({ date, after }) => [date, after]) });
const archivedIdentities = Map.groupBy(historical, (row) => row.modelFingerprint || null);
for (const [index, row] of historical.entries()) {
  let identity = null;
  try { if (row.modelFingerprint) identity = JSON.parse(row.modelFingerprint); } catch { identity = false; }
  check('retrospective-history-entry', row.date, { chronological: true, identityReadable: true, feasible: true },
    { chronological: /^\d{4}-\d{2}-\d{2}$/.test(row.date) && (index === 0 || row.date > historical[index - 1].date), identityReadable: identity === null || Array.isArray(identity?.activeFactors),
      feasible: Number.isInteger(row.n) && row.n >= 0 && Number.isInteger(row.dates) && row.dates >= 0 && (row.netHitRate == null || row.netHitRate >= 0 && row.netHitRate <= 100) },
    { fingerprint: row.modelFingerprint || null, marketSession: row.session || null, rebalances: row.dates, stocks: row.n, spread: row.quantileSpreadNet ?? null });
}
const measuredBrowser = browser.observations.map(({ viewport, initial, validation: panel }) => {
  const rendered = panel.panels.filter(({ visible }) => visible).map(({ text }) => text).join('\n');
  const expectedTokens = [`${points.length}회 시점`, signed(mean(net)), signed(mean(stressed)), '판단 불가'];
  check('browser-validation', `${viewport.width}px`, { view: 'validation', display: true }, { view: panel.view, display: expectedTokens.every((token) => `${rendered} ${initial.bannerTitle}`.includes(token)) }, { expectedTokens, banner: initial.bannerTitle, rendered });
  return { viewport, shownOmittedWeights: /40(?:\.0)?%|가치|수익성/.test(rendered), label: initial.banner, rendered };
});

const rankedRoot = join(scratch, 'rerank');
mkdirSync(join(rankedRoot, 'public-data'), { recursive: true });
for (const name of ['screener.json', 'screener-universe.json', 'model-validation-status.json']) writeFileSync(join(rankedRoot, 'public-data', name), bytes(name));
const latest = archive.entries.at(-1);
const { ranking, metadata } = await archiveOps.rankPublishedScreener({ root: pathToFileURL(resolve(rankedRoot) + '/'), now: Date.parse(latest.recordedAt) });
const current = archiveOps.buildCandidateEntry({ ranking, sessionDates: latest.sessionDates, recordedAt: latest.recordedAt });
for (const key of ['identity', 'ranked', 'quintile', 'top', 'bottom', 'universe']) {
  check('forward-current-rerank', key, latest[key], current?.[key]);
}
const liveWeights = ranking.byMarket.US.appliedFactorWeights;
const usIdentity = JSON.parse(JSON.parse(latest.identity).byMarket.US);
const krIdentity = JSON.parse(JSON.parse(latest.identity).byMarket.KR);
const studyIdentity = JSON.parse(backtest.modelFingerprint);
const omitted = fp.backtestFactorCoverage(liveWeights);
const gate = load('screener-validation-gate');
const banner = validation.readValidationState({ metadata: { ...metadata, backtest, ranking: ranking.byMarket.US }, root: { _aioScreenerValidationGate: gate } });
check('model-identity', 'exact-live-US-same-model', false, banner.modelMatch, { liveFactors: usIdentity.activeFactors, backtestFactors: studyIdentity.activeFactors, omitted });
const editions = Map.groupBy(archive.entries, (entry) => entry.identity);
const allMeasured = archive.entries.filter((entry) => entry.outcome);
for (const entry of archive.entries) {
  const list = (key) => String(entry[key] || '').split(',').filter(Boolean);
  const top = list('top'), bottom = list('bottom'), universe = list('universe');
  const out = entry.outcome;
  const actual = { ordered: !out || out.forwardDate > entry.date,
    membership: (!top.length || top.length === entry.quintile) && (!bottom.length || bottom.length === entry.quintile) && (!universe.length || universe.length === entry.ranked),
    uniqueAndDisjoint: top.length === new Set(top).size && bottom.length === new Set(bottom).size && top.every((sym) => !bottom.includes(sym)),
    arithmetic: !out || near(out.topPct - out.bottomPct, out.spreadPct, 0.002) && near(out.topPct - out.universePct, out.topVsUniversePct, 0.002),
    coverage: !out || ['top', 'bottom'].every((leg) => out.measured[leg] / out.listed[leg] >= 0.8) };
  check('forward-archive-entry', entry.date, { ordered: true, membership: true, uniqueAndDisjoint: true, arithmetic: true, coverage: true }, actual, { outcomes: !!out, top: top.length, bottom: bottom.length, universe: universe.length, sessionDates: entry.sessionDates });
}
check('forward-archive-summary', 'identity-separated', { recorded: archive.summary.recorded, sameModel: archive.summary.sameModelRecorded, sameMeasured: archive.summary.measured },
  { recorded: archive.entries.length, sameModel: editions.get(latest.identity).length, sameMeasured: allMeasured.filter(({ identity }) => identity === latest.identity).length },
  { identityGroups: editions.size, olderMeasured: allMeasured.length - archive.summary.measured });
check('forward-archive-summary', 'repeated-KR-days', archive.repeatedKoreanSessions,
  archive.entries.filter((entry, i, entries) => i > 0 && entry.sessionDates.KR === entries[i - 1].sessionDates.KR && entry.sessionDates.KR).map(({ date }) => date));
for (const { viewport, rendered } of measuredBrowser) {
  check('forward-archive-copy', `${viewport.width}px`, { suggestsNoMatureRecordAcrossAllDates: false },
    { suggestsNoMatureRecordAcrossAllDates: allMeasured.length > 0 && rendered.includes(`${archive.summary.firstDate}부터 ${archive.summary.recorded}일 기록 중 — 아직 21거래일이 지난 기록이 없어`) },
    { olderMeasured: allMeasured.length, currentMeasured: archive.summary.measured, currentFirst: editions.get(latest.identity)[0].date });
}
const synthetic = [{ date: '2026-10-01', sessionDates: { US: '2026-10-01', KR: '2026-10-02' }, outcome: { forwardDate: '2026-11-02' }, hypotheticalKrEnd: '2026-11-04' },
  { date: '2026-11-02', sessionDates: { US: '2026-11-02', KR: '2026-11-02' }, outcome: { forwardDate: '2026-12-02' } }];
const chosen = reader.independentEvidence(synthetic);
check('boundary-fixture', 'pooled-KR-window-overlap', 1, chosen.n, { synthetic, chosen, meaning: 'A pooled count should keep only one interval when a Korean leg overlaps' });
const almostTwo = backtest.spreadDates.map((date, i) => ({ date, gross: points[i].gross, cost: points[i].cost }));
check('boundary-fixture', 'cost-stress-linear', { samples: points.length, wins: stressed.filter((x) => x > 0).length, mean: r(mean(stressed), 5) },
  { samples: banner.costStress.samples, wins: banner.costStress.wins, mean: r(banner.costStress.mean, 5) }, { points: almostTwo, tNet: meanT(net), tStress: meanT(stressed) });

const publishedScore = load('score-backtest-history');
const scoreInput = join(scratch, 'history.json');
writeFileSync(scoreInput, bytes('history.json'));
const score = await scoreOps.runBacktest(scoreInput, join(scratch, 'replayed-score.json'));
for (const key of ['n5d', 'n21d', 'nEff5d', 'nEff21d', 'corr5d', 'corr21d', 'corr5dLag1', 'corr21dLag1', 'significanceStatus', 'statisticallyMeaningful']) {
  check('market-score-replay', key, publishedScore.summary[key], score.summary[key]);
}
const matchingScoreDates = new Map(score.records.map((record) => [record.date, record]));
for (const row of publishedScore.records) {
  const rebuilt = matchingScoreDates.get(row.date);
  if (!rebuilt) continue;
  const values = ({ reconstructedScore, fwd5dReturn, fwd21dReturn, fwd5dReturnLag1, fwd21dReturnLag1 }) => ({ reconstructedScore, fwd5dReturn, fwd21dReturn, fwd5dReturnLag1, fwd21dReturnLag1 });
  check('market-score-record', row.date, values(row), values(rebuilt));
}
const fullScores = scoreOps.buildTradingDaySeries(JSON.parse(bytes('history.json')).rows);
const positions = new Map(fullScores.map((row, index) => [row.date, index]));
const calcReturn = (i, days, lag) => {
  const base = fullScores[i + lag]?.spx, future = fullScores[i + lag + days]?.spx;
  return Number.isFinite(base) && Number.isFinite(future) ? (future / base - 1) * 100 : null;
};
for (const entry of publishedScore.records) {
  const i = positions.get(entry.date);
  if (!Number.isInteger(i)) continue;
  const keys = [[5, 0, 'fwd5dReturn'], [21, 0, 'fwd21dReturn'], [5, 1, 'fwd5dReturnLag1'], [21, 1, 'fwd21dReturnLag1']];
  const correct = keys.every(([h, lag, key]) => {
    const expected = calcReturn(i, h, lag), actual = entry[key];
    return expected === null ? actual === null : Number.isFinite(actual) && near(expected, actual, 1e-9);
  });
  check('market-score-independent-returns', entry.date, true, correct, { spx: fullScores[i].spx });
}

const criteria = JSON.parse(readFileSync(join(root, 'architecture', 'validation-gate-criteria.json'), 'utf8'));
const factorStudy = load('factor-backtest-longrun');
const leanStudy = load('market-lean-backtest'), drawdownStudy = load('market-lean-risk');
const publishedModelStatus = load('model-validation-status');
const built = gates.buildValidationGates({ criteria, backtest: factorStudy, leanBacktest: leanStudy, leanRisk: drawdownStudy, nowIso: gate.observedAt });
check('published-validation-gate', 'screener-blockers', gate.blockers, built.screenerGate.blockers, { status: gate.status, generatedAt: factorStudy.generatedAt });
check('published-validation-gate', 'screener-evidence-model', gate.evidenceModelMatchesLive, built.screenerGate.evidenceModelMatchesLive, { stored: gate.evidenceModel, live: gate.liveModel });
const subset = (x) => ({ status: x?.status, directions: x?.directions, risk: x?.risk?.status });
check('published-validation-gate', 'market-lean-direction-and-risk', subset(publishedModelStatus.marketLean), subset(built.modelValidation.marketLean), {
  learned: built.modelValidation.marketLean, directionGeneratedAt: leanStudy.generatedAt, riskGeneratedAt: drawdownStudy.generatedAt });

const limitations = { gateStatus: gate.status, listedBlockers: gate.blockers, shortStudyContract: sc.rankingContract.validationReadiness,
  studyIdentity, usIdentity, krIdentity, uiModelMatch: banner.modelMatch, uncoveredLiveShare: omitted, browser: measuredBrowser, currentRankedByMarket: Object.fromEntries(Object.entries(ranking.byMarket).map(([market, row]) => [market, row.rows.filter(({ rank }) => Number.isFinite(rank)).length])), scoreSource: publishedScore.inputs,
  historicalValidation: { records: historical.length, recognizedIdentities: archivedIdentities.size - Number(archivedIdentities.has(null)), withoutIdentity: archivedIdentities.get(null)?.length || 0 },
  scoreSummary: publishedScore.summary, recomputed: score.summary };
const counts = {};
for (const { family, pass } of checks) {
  counts[family] ??= { match: 0, difference: 0 };
  counts[family][pass ? 'match' : 'difference'] += 1;
}
writeFileSync(output, `${JSON.stringify({ hashes, counts, checks, limitations }, null, 2)}\n`);
console.log(JSON.stringify({ counts, differences: checks.filter(({ pass }) => !pass).map(({ family, id }) => [family, id]) }));
