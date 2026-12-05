import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { isCloseSessionDate } from '../../../src/domain/market/session/close-series.js';
import { reconstructScore } from '../../../scripts/backtest-trading-score.mjs';
import { OUTCOME_STAMPS } from '../../../src/domain/scenarios/outcome-stamps.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../../../public-data/${name}.json`, import.meta.url), 'utf8'));
const mean = (values) => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
const positivePct = (values) => values.length ? 100 * values.filter((x) => x > 0).length / values.length : null;
const pct = (from, to) => Number.isFinite(from) && Number.isFinite(to) && from > 0 ? (to / from - 1) * 100 : null;
const finite = Number.isFinite;
const round = (value) => finite(value) ? Math.round(value * 1e6) / 1e6 : null;
const groups = (values, key) => Map.groupBy(values, key);
const tally = (values, key) => Object.fromEntries([...groups(values, key)].map(([name, list]) => [name, list.length]));
const git = (args, input) => execFileSync('git', args, { encoding: 'utf8', input, maxBuffer: 32 * 1024 * 1024 });
const latestTradingDay = (rows) => rows.at(-1).date;
const nyTime = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: '2-digit', hourCycle: 'h23', timeZoneName: 'shortOffset' });
const usClose = (day) => {
  const sample = new Date(`${day}T17:00:00Z`);
  const offset = Number(nyTime.formatToParts(sample).find((part) => part.type === 'timeZoneName').value.replace('GMT', ''));
  // This archive covers 2026-10-05 to 2026-11-19, with no exchange early closes.
  return Date.parse(`${day}T16:00:00Z`) - offset * 3600000;
};

function midranks(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const positions = new Map();
  sorted.forEach((value, i) => {
    const p = positions.get(value) ?? [i, i];
    p[1] = i;
    positions.set(value, p);
  });
  return values.map((value) => mean(positions.get(value)));
}

function spearman(pairs) {
  if (pairs.length < 3) return null;
  const a = midranks(pairs.map(({ score }) => score));
  const b = midranks(pairs.map(({ result }) => result));
  const center = (pairs.length - 1) / 2;
  const squared = (v) => v.reduce((sum, x) => sum + (x - center) ** 2, 0);
  const norm = Math.sqrt(squared(a) * squared(b));
  return norm ? a.reduce((sum, x, i) => sum + (x - center) * (b[i] - center), 0) / norm : null;
}

function greedy(rows, start, end) {
  const picked = [];
  for (const row of rows) {
    if (start(row) == null || end(row) == null) continue;
    if (!picked.length || start(row) >= end(picked.at(-1))) picked.push(row);
  }
  return picked;
}

function tradingRows(rows) {
  const seen = new Set();
  return rows.filter((row) => {
    const meta = row.fieldMeta?.spx;
    if (!finite(row.spx) || !isCloseSessionDate(row.date, 'US') || meta?.observationRelation === 'carried-forward') return false;
    const session = meta?.sessionDate || row.date;
    if (seen.has(session)) return false;
    seen.add(session);
    return true;
  });
}

const originalHistory = read('history').rows;
const trading = tradingRows(originalHistory);
const marketCloses = new Map(trading.map(({ date, spx }) => [date, spx]));
function reconstruct(rows) { return rows.map((row, i) => {
  const ma = (n) => i + 1 < n ? null : mean(rows.slice(i + 1 - n, i + 1).map(({ spx }) => spx));
  const model = reconstructScore({ ...row, spxPrice: row.spx, spx50ma: ma(50), spx200ma: ma(200), mode: 'default' });
  return { date: row.date, score: model.total, coverage: model.componentCoveragePct };
}); }
const scores = reconstruct(trading);
const publishedScore = read('score-backtest-history');
const scoreVintageCommit = git(['log', '-1', '--format=%h', '--', 'public-data/score-backtest-history.json']).trim();
const vintageTrading = tradingRows(JSON.parse(git(['show', `${scoreVintageCommit}:public-data/history.json`])).rows);
const vintageScores = reconstruct(vintageTrading);
const def = [[5, 0, 'fwd5dReturn'], [21, 0, 'fwd21dReturn'], [5, 1, 'fwd5dReturnLag1'], [21, 1, 'fwd21dReturnLag1']];
const scorePairs = (scored, rows, h, lag) => scored.map((row, i) => {
  const end = rows[i + lag + h]?.date;
  return { ...row, start: rows[i + lag]?.date, end, result: end ? pct(rows[i + lag]?.spx, rows[i + lag + h]?.spx) : null };
}).filter((row) => finite(row.score) && finite(row.result));
const score = {
  span: [trading[0].date, latestTradingDay(trading)],
  scoreVintageCommit,
  vintageSpan: [vintageTrading[0].date, latestTradingDay(vintageTrading)],
  rawRows: originalHistory.length,
  exchangeRows: trading.length,
  presentCoverage: tally(scores, (row) => row.coverage),
  publishedRecordCount: publishedScore.records.length,
  publishedSummary: publishedScore.summary,
  scoreMismatchesInPublished180: publishedScore.records.filter((row) => scores.find((check) => check.date === row.date)?.score !== row.reconstructedScore).map((row) => row.date),
  vintageScoreMismatchesInPublished180: publishedScore.records.filter((row) => vintageScores.find((check) => check.date === row.date)?.score !== row.reconstructedScore).map((row) => row.date),
  checks: def.map(([h, lag, field]) => {
    const vintage = scorePairs(vintageScores, vintageTrading, h, lag);
    const latest = scorePairs(scores, trading, h, lag);
    const byDay = new Map(vintage.map((row) => [row.date, row.result]));
    const independentlyCheckedReturns = publishedScore.records.filter((row) => finite(row[field]));
    return {
      h, lag, recordsWithReturn: independentlyCheckedReturns.length,
      returnMismatches: independentlyCheckedReturns.filter((row) => !finite(byDay.get(row.date)) || Math.abs(row[field] - byDay.get(row.date)) > 1e-8).map((row) => row.date),
      vintage: { n: vintage.length, disjointN: greedy(vintage, (r) => r.start, (r) => r.end).length, rho: round(spearman(vintage)), basePositivePct: round(positivePct(vintage.map((r) => r.result))) },
      latest: { n: latest.length, disjointN: greedy(latest, (r) => r.start, (r) => r.end).length, rho: round(spearman(latest)) }
    };
  })
};

const screener = read('screener');
const backtest = screener.backtest;
const calendar = backtest.dateAlignment.calendarDates;
const rebalanceRows = backtest.spreadDates.map((start, i) => {
  const end = calendar[calendar.indexOf(start) + backtest.fwdDays];
  const krSessions = [];
  for (const date = new Date(`${start}T00:00:00Z`); date.toISOString().slice(0, 10) < end; date.setUTCDate(date.getUTCDate() + 1)) {
    const next = new Date(date.getTime() + 86400000).toISOString().slice(0, 10);
    if (isCloseSessionDate(next, 'KR')) krSessions.push(next);
  }
  const top = backtest.topQuintileMeanByDate[i];
  const bottom = backtest.bottomQuintileMeanByDate[i];
  const cost = backtest.transactionCostByDate[i];
  const gross = top - bottom;
  const spx = pct(marketCloses.get(start), marketCloses.get(end));
  return {
    start, end, krSessions: krSessions.length, top, bottom, cost,
    gross: round(gross), net: round(gross - cost), spx: round(spx),
    ic: backtest.icByDate.composite[i],
    icUS: backtest.icByMarket.US.icByDate.composite[i],
    icKR: backtest.icByMarket.KR.icByDate.composite[i]
  };
});
const factorHistory = read('backtest-history');
const publishedFactor = {
  generated: screener.asOf, latestHistory: factorHistory.at(-1),
  priceOnlyLatestRows: factorHistory.filter((row) => row.modelFingerprint === backtest.modelFingerprint).map((row) => row.date),
  historyRows: factorHistory.length,
  historyByFingerprint: [...groups(factorHistory, (row) => row.modelFingerprint || 'unknown')].map(([id, rows]) => ({ id, n: rows.length, from: rows[0].date, to: rows.at(-1).date, windowCount: [...new Set(rows.map((row) => row.dates))] })),
  localReported: { ic: backtest.ic, gross: backtest.quantileSpread, net: backtest.quantileSpreadNet, cost: backtest.transactionCostPct, hit: backtest.hitRate, netHit: backtest.netHitRate, oneSessionLag: backtest.executionLag, missingRebalanceRows: backtest.missingRebalanceRows, missingForwardRows: backtest.missingForwardRows },
  recalc: { n: rebalanceRows.length, disjointN: greedy(rebalanceRows, (r) => r.start, (r) => r.end).length, ic: round(mean(rebalanceRows.map((r) => r.ic))), icUS: round(mean(rebalanceRows.map((r) => r.icUS))), icKR: round(mean(rebalanceRows.map((r) => r.icKR))), gross: round(mean(rebalanceRows.map((r) => r.gross))), net: round(mean(rebalanceRows.map((r) => r.net))), cost: round(mean(rebalanceRows.map((r) => r.cost))), hit: round(positivePct(rebalanceRows.map((r) => r.gross))), netHit: round(positivePct(rebalanceRows.map((r) => r.net))), spxMatchedN: rebalanceRows.filter((r) => finite(r.spx)).length, spxMean: round(mean(rebalanceRows.map((r) => r.spx).filter(finite))) },
  rebalanceRows
};

const archive = read('screener-candidate-archive');
const entries = archive.entries;
const candidate = {
  generatedAt: archive.generatedAt,
  records: entries.length,
  measuredAcrossModels: entries.filter((row) => row.outcome).length,
  beforeAnchorUsClose: entries.filter((row) => Date.parse(row.recordedAt) < usClose(row.sessionDates.US)).map((row) => row.date),
  afterNextUsClose: entries.filter((row) => {
    const index = calendar.indexOf(row.sessionDates.US);
    return index >= 0 && calendar[index + 1] && Date.parse(row.recordedAt) > usClose(calendar[index + 1]);
  }).map((row) => row.date),
  krLaterThanUs: entries.filter((row) => row.sessionDates?.KR > row.sessionDates?.US).map((row) => row.date),
  repeatedKoreanSessions: entries.filter((row, i) => i > 0 && row.sessionDates.KR === entries[i - 1].sessionDates.KR).map((row) => row.date),
  byModel: [...groups(entries, (day) => day.identity)].map(([identity, rows]) => {
    const measured = rows.filter((row) => row.outcome);
    const selected = greedy(measured, (row) => row.date, (row) => row.outcome.forwardDate);
    const sum = (list, field) => round(mean(list.map((row) => row.outcome[field]).filter(finite)));
    return {
      identity: JSON.parse(identity), from: rows[0].date, to: rows.at(-1).date,
      recorded: rows.length, measured: measured.length, independentUSDateWindows: selected.map((row) => row.date),
      meanTop: sum(measured, 'topPct'), meanBottom: sum(measured, 'bottomPct'), meanUniverse: sum(measured, 'universePct'),
      meanSpread: sum(measured, 'spreadPct'), meanTopVsUniverse: sum(measured, 'topVsUniversePct'),
      dates: measured.map((row) => ({ date: row.date, sessionDates: row.sessionDates, recordedAt: row.recordedAt, ...row.outcome }))
    };
  }),
  shadow: [...groups(entries.filter((row) => row.shadow), (row) => row.shadow.identity)].map(([identity, rows]) => ({
    model: rows[0].shadow.model, identity, from: rows[0].date, to: rows.at(-1).date,
    n: rows.length, measured: rows.filter((row) => row.shadow.outcome).length
  })),
  publishedSummary: archive.summary
};

const verdictFile = 'public-data/today-verdict.json';
const commitRows = git(['log', '--format=%h %aI', '--', verdictFile]).trim().split('\n').map((row) => row.trim().split(' '));
// Line-based output is sufficient for this one-line artifact, including the empty/missing case.
const verdictsFromGit = git(['cat-file', '--batch'], commitRows.map(([commit]) => `${commit}:${verdictFile}`).join('\n') + '\n')
  .split('\n').filter((line) => line.startsWith('{')).map((line, i) => {
    const row = JSON.parse(line);
    const [commit, authoredAt] = commitRows[i];
    const availableAt = new Date(Math.max(Date.parse(authoredAt), Date.parse(row.generatedAt) || 0)).toISOString();
    return { ...row, commit, availableAt };
  });
const verdictFirstPostClose = [...groups(verdictsFromGit.filter((row) => row.asOf && row.generatedAt && Date.parse(row.generatedAt) >= usClose(row.asOf)), (row) => row.asOf).values()]
  .map((rows) => rows.sort((a, b) => a.generatedAt.localeCompare(b.generatedAt))[0]).sort((a, b) => a.asOf.localeCompare(b.asOf));
const firstByDay = verdictFirstPostClose.map((row) => {
  const position = trading.findIndex((day) => day.date === row.asOf);
  const firstCloseAfterCommit = trading.findIndex((day) => usClose(day.date) > Date.parse(row.availableAt));
  const outcomes = {};
  for (const horizon of [1, 5, 21]) {
    const value = (lag) => position < 0 ? null : pct(trading[position + lag]?.spx, trading[position + lag + horizon]?.spx);
    const afterCommit = firstCloseAfterCommit < 0 ? null : pct(trading[firstCloseAfterCommit]?.spx, trading[firstCloseAfterCommit + horizon]?.spx);
    outcomes[`h${horizon}`] = { sameClose: round(value(0)), nextClose: round(value(1)), afterCommit: round(afterCommit) };
  }
  return { date: row.asOf, generatedAt: row.generatedAt, commit: row.commit, availableAt: row.availableAt, firstCloseAfterCommit: trading[firstCloseAfterCommit]?.date ?? null, model: row.model ?? null, overall: row.overall, counts: row.counts, outcomes };
});
const verdict = {
  snapshots: verdictsFromGit.length,
  uniquePostCloseDates: firstByDay.length,
  selectedModelTally: tally(firstByDay, (row) => row.model || 'unstamped'),
  sameSessionLabelDisagreements: [...groups(verdictsFromGit.filter((row) => row.asOf && row.generatedAt && Date.parse(row.generatedAt) >= usClose(row.asOf)), (row) => row.asOf)]
    .filter(([, rows]) => new Set(rows.map((row) => row.overall)).size > 1)
    .map(([date, rows]) => ({ date, labels: [...new Set(rows.map((row) => row.overall))] })),
  settled: [1, 5, 21].map((h) => ({
    h, sameClose: firstByDay.filter((r) => finite(r.outcomes[`h${h}`].sameClose)).length,
    nextClose: firstByDay.filter((r) => finite(r.outcomes[`h${h}`].nextClose)).length,
    afterCommit: firstByDay.filter((r) => finite(r.outcomes[`h${h}`].afterCommit)).length
  })),
  firstByDay
};
const lean = read('market-lean-backtest');
const risk = read('market-lean-risk');
const scenario = read('scenario-outcomes');
const stress = read('stress-outcomes');
const status = read('model-validation-status');
const aggregateChecks = {
  lean: { span: lean.span, coverage: lean.methodology.axisCoverage, h21: Object.fromEntries(Object.entries(lean.horizons.h21).map(([name, v]) => [name, { spread: v.spreadBuyMinusDefend, base: v.base, approximateBuyEdge: round(v.labels.buy.dailyMean - v.base.dailyMean), approximateDefendEdge: round(v.labels.defend.dailyMean - v.base.dailyMean) }])), publishedVerdict: status.marketLean },
  risk: { verdict: risk.verdict, heldOutBurden: risk.horizons.h21.heldOut.burden, heldOutDiff: risk.horizons.h21.heldOut.diffHighMinusLow },
  analogs: {
    fingerprintChecks: { branches: scenario.fingerprints.branches === OUTCOME_STAMPS.branches, themes: scenario.fingerprints.themes === OUTCOME_STAMPS.themeStage, corrections: scenario.fingerprints.corrections === OUTCOME_STAMPS.corrections, stress: stress.fingerprint === OUTCOME_STAMPS.stress },
    branches: Object.fromEntries(Object.entries(scenario.branches).map(([name, b]) => [name, { n: b.n, up: b.up, rate: round(100 * b.up / b.n), basePct: b.baseUpPct, baseN: b.baseN }])),
    themes: { xluDefensive: scenario.themes.utilities.defensive, smhLeading: scenario.themes.semiconductor.leading },
    corrections: { n: scenario.corrections.n, bear: scenario.corrections.bear, events: scenario.corrections.events.length },
    stress: { all: stress.all[21], bands: stress.bands.map((b) => ({ label: b.label, values: b.horizons[21] })) }
  }
};
console.log(JSON.stringify({ score, factor: publishedFactor, candidate, verdict, aggregateChecks }, null, 2));
