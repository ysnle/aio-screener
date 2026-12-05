import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(process.argv[2] ?? '.cache/greenfield-refresh-stalled-84bb7530');
const output = process.argv[3] ?? fileURLToPath(new URL('./248-opening-claim-results.json', import.meta.url));
const load = (path) => import(pathToFileURL(join(root, path)).href);
const read = (path) => readFile(join(root, 'public-data', path));
const files = ['history.json', 'macro-history.json', 'market-day.json'];
const inputs = await Promise.all(files.map(read));
const [historyArtifact, macroHistory, day] = inputs.map((data) => JSON.parse(data));
const [{ readHistoryRows }, { buildMarketOpening, openingFacts: openingAiFacts }, { buildMarketRegime },
  { marketInputsAt }, { openingFacts }, { saidIssues, claimIssues }, { buildCloseSeries, isCloseSessionDate },
  { countOpenSessionsBetween, resolveMarketCalendarSession }, { koreaBigMoveSaid },
  { reboundQualityOf }, { crossMarketRows }, { dailyBarSessionDate }, { sessionReadOf }, { claim: marketClaim }] = await Promise.all([
  load('src/domain/market/indices/history-rows.js'), load('src/domain/market/story/market-story.js'),
  load('src/domain/briefing/market-read.js'), load('scripts/lib/replay-inputs.mjs'), load('scripts/lib/claim-facts.mjs'),
  load('scripts/lib/claim-validate.mjs'), load('src/domain/market/session/close-series.js'), load('src/domain/market/session/market-calendar.js'),
  load('src/domain/market/korea/korea-session-link.js'), load('src/domain/market/story/rebound-quality.js'),
  load('src/domain/market/story/cross-market.js'), load('src/domain/market/session/history-session.js'),
  load('src/domain/market/story/session-read.js'), load('src/domain/shared/claim.js'),
]);
const rows = readHistoryRows(historyArtifact);
const pct = (base, current) => (current / base - 1) * 100;
const finite = Number.isFinite;
const increase = (counts, id) => { counts[id] = (counts[id] ?? 0) + 1; };
const equal = (a, b) => finite(a) && finite(b) && Math.abs(a - b) < 1e-8 * Math.max(1, Math.abs(b));
const lastMaximum = (points) => points.reduce((best, point) => point.value >= best.value ? point : best);
const firstMinimum = (points) => points.reduce((best, point) => point.value < best.value ? point : best);
const firstMaximum = (points) => points.reduce((best, point) => point.value > best.value ? point : best);
const dayAfter = (date, n) => new Date(Date.parse(date) + n * 86400000).toISOString().slice(0, 10);
const latestOpenBefore = (date, market) => {
  for (let n = -1; n > -15; n -= 1) if (isCloseSessionDate(dayAfter(date, n), market)) return dayAfter(date, n);
  return null;
};
const dated = (point) => point && { date: point.date, value: point.value };
const claimFigures = (claim) => claim.figures.map(({ value, basis, unit, period, against }) => ({ value, basis, unit, period, against }));
const previousStep = (series, endDate, market) => {
  const last = series.find(({ date }) => date === endDate);
  const prior = series.find(({ date }) => date === latestOpenBefore(endDate, market));
  return last && prior && { last, prior, move: (last.value - prior.value) / prior.value * 100 };
};
function episode(series) {
  const high = lastMaximum(series);
  const low = firstMinimum(series.filter(({ date }) => date >= high.date));
  const peak = firstMaximum(series.filter(({ date }) => date >= low.date));
  const close = series.at(-1);
  return { high, low, peak, close, rise: (peak.value - low.value) / low.value * 100,
    givenBack: (peak.value - close.value) / (peak.value - low.value) * 100 };
}
const hyRows = macroHistory.series.hyOas.observations.map(([date, value]) => ({ date, value: value * 100 }))
  .filter(({ date, value }) => isCloseSessionDate(date, 'US') && finite(value));
const report = {
  snapshot: '84bb753048e5eb03c08058f806733ec6f0e19658',
  verifiedMainAtStart: '39e1b15fa3c72483fbf0fe6a3bd56e86754ee5b1',
  hashes: Object.fromEntries(files.map((name, i) => [name, createHash('sha256').update(inputs[i]).digest('hex')])),
  totalHistoryRows: rows.length, openingDays: 0, existing: { byPart: {}, byReason: {}, errors: [] },
  reference: { figures: {}, mismatches: [], examples: {} },
  cross: { days: 0, rows: 0, flags: {}, laggedHyDays: [], dateMetadata: { claim: 0, perFigure: 0 }, excludedTallies: 0, tallyStates: {} },
  korea: { claimRows: {}, uniqueClaims: {}, fxTiming: {}, fxSamples: {}, olderSemis: [] },
  session: { days: [], differentLow: [], matchesLow: [] },
  controls: {}, boundaries: {},
};
const koreanKeys = new Set();
const onlyIssues = (part, where, said, facts) => {
  for (const issue of saidIssues(said, facts)) {
    if (issue.check === 'unlinked') {
      increase(report.existing.byPart, part);
      increase(report.existing.byReason, issue.message.replace(/: no fact for.*$/, ': no fact for the printed value'));
    } else if (issue.level === 'error') report.existing.errors.push({ where, part, ...issue });
  }
};
function compare(part, where, claim, expected, expectedDate) {
  if (!expected) {
    report.reference.mismatches.push({ part, where, subject: claim.subject, issue: 'reference absent' });
    return;
  }
  let expectedCount = 0;
  for (const e of Object.values(expected)) if (e != null) expectedCount += 1;
  if (expectedCount !== claim.figures.length) report.reference.mismatches.push({ part, where, subject: claim.subject, issue: 'figure count', expected, actual: claimFigures(claim) });
  if (claim.asOf !== expectedDate) report.reference.mismatches.push({ part, where, subject: claim.subject, issue: 'claim date', expectedDate, actual: claim.asOf });
  for (const figure of claim.figures) {
    increase(report.reference.figures, part);
    if (!equal(figure.value, expected[figure.basis])) report.reference.mismatches.push({ part, where, subject: claim.subject, figure, expected });
  }
}

for (const { date } of rows) {
  const input = marketInputsAt(rows, macroHistory, date);
  const opening = buildMarketOpening({ history: input.history, macroHistory, through: date, regime: buildMarketRegime(input) });
  if (!opening.available) continue;
  report.openingDays += 1;
  const facts = openingFacts(input.history, macroHistory);
  const from = opening.rebound?.low.date;
  const available = new Map();
  const closes = (field, through = date) => {
    const key = `${field}/${through ?? 'all'}`;
    if (!available.has(key)) available.set(key, buildCloseSeries(input.history, field, { through, includeProvenance: true }));
    return available.get(key);
  };
  const at = (field, when) => closes(field).find((candidate) => candidate.date === when) ?? null;

  const crossLines = opening.lines.filter(({ id }) => id === 'cross');
  if (crossLines.length) {
    report.cross.days += 1;
    report.cross.rows += crossLines.length;
    const distinctFrom = episode(closes('ndx')).low.date;
    if (distinctFrom !== from) report.reference.mismatches.push({ part: 'cross', where: date, from, distinctFrom });
    const crossInput = (field) => field === 'hy' ? [hyRows.find((point) => point.date === from), hyRows.findLast((point) => point.date > from && point.date <= date)]
      : [at(field, from), at(field, date)];
    const [hyLow, hyNow] = crossInput('hy');
    if (hyNow?.date < date) report.cross.laggedHyDays.push({ date, actual: hyNow.date });
    const [vixLow, vixNow] = crossInput('vix');
    const [b50Low, b50Now] = crossInput('breadth50');
    const [rspLow, rspNow] = crossInput('rsp');
    const vix3m = at('vix3m', date);
    const comparison = (a, b, predicate) => a && b ? predicate(a.value, b.value) : null;
    const down = ([a, b]) => comparison(a, b, (first, last) => last < first);
    const up = ([a, b]) => comparison(a, b, (first, last) => last > first);
    const both = (a, b) => a == null || b == null ? null : a && b;
    const flags = {
      credit: down([hyLow, hyNow]), dollar: down(crossInput('dxy')),
      volatility: both(down([vixLow, vixNow]), comparison(vixNow, vix3m, (vix, term) => vix < term)),
      breadth: both(up([b50Low, b50Now]), up([rspLow, rspNow])), crypto: up(crossInput('btc')),
      crossAsset: both(down(crossInput('wti')), down(crossInput('tnx'))),
    };
    const known = Object.values(flags).filter((flag) => typeof flag === 'boolean');
    const met = known.filter(Boolean).length;
    const state = known.length < 3 ? 'thin' : met / known.length >= 0.75 ? 'confirmed'
      : met / known.length >= 0.5 ? 'mixed' : met > 0 ? 'weak' : 'index-only';
    if (opening.rebound.quality.state !== state || opening.rebound.quality.known !== known.length || opening.rebound.quality.met !== met) {
      report.reference.mismatches.push({ part: 'cross', where: date, issue: 'tally', met, known: known.length, state });
    }
    if (opening.lines.some(({ id }) => id === 'cross-head')) report.cross.excludedTallies += 1;
    increase(report.cross.tallyStates, state);
    for (const line of crossLines) {
      onlyIssues('cross', date, line.said, facts);
      increase(report.cross.flags, `${line.key}/${line.state}`);
      const expectedFlag = flags[line.key] == null ? 'unknown' : flags[line.key] ? 'met' : 'unmet';
      if (line.state !== expectedFlag) report.reference.mismatches.push({ part: 'cross', where: date, issue: 'status', expectedFlag, actual: line.state });
      for (const claim of line.said.claims) {
        const field = claim.subject.split(':').at(-1);
        const [low, latest] = crossInput(field);
        const expected = field === 'rsp' ? { fromLow: low && latest ? pct(low.value, latest.value) : null }
          : field === 'vix3m' ? { atLatest: latest?.value }
            : { atLow: low?.value, atLatest: latest?.value };
        compare('cross', date, claim, expected, latest?.date ?? date);
        report.cross.dateMetadata.claim += 1;
        report.cross.dateMetadata.perFigure += claim.figures.filter((figure) => figure.period || figure.asOf || figure.against).length;
        report.reference.examples[field] ??= { openingDate: date, low: dated(low), latest: dated(latest), said: line.said.text, figures: claimFigures(claim) };
        if (!report.controls[field]) {
          const corrupted = { ...claim, figures: claim.figures.map((figure, i) => i ? figure : { ...figure, value: figure.value * 2 + 50 }) };
          const expectedFact = { [claim.subject]: { asOf: claim.asOf, values: expected } };
          report.controls[field] = { date, subject: claim.subject, original: claimIssues(claim, expectedFact).map(({ check }) => check),
            existingCorrupted: claimIssues(corrupted, facts).map(({ check }) => check),
            addedFactCorrupted: claimIssues(corrupted, expectedFact).map(({ check }) => check) };
          if (field === 'hy') {
            const original = line.said.text;
            const changedDate = original.replace(/\(\d+\/\d+\)/, '(1/1)');
            report.controls[field].alteredBaseDate = { original, changedDate, issues: saidIssues({ ...line.said, text: changedDate }, expectedFact) };
          }
        }
      }
    }
  }

  if (opening.korea?.text) {
    onlyIssues('korea', date, opening.korea, facts);
    const krDate = opening.rows.kospi.asOf;
    for (const claim of opening.korea.claims.filter(({ subject }) => subject === 'usdkrw' || subject === 'sox:before-kr')) {
      const field = claim.subject === 'usdkrw' ? claim.subject : 'sox';
      const series = closes(field, null);
      const expectedEnd = field === 'usdkrw' ? krDate : series.findLast((point) => point.date < krDate)?.date;
      const step = previousStep(series, expectedEnd, 'US');
      compare('korea', date, claim, step && { change1d: step.move }, expectedEnd);
      increase(report.korea.claimRows, field);
      const key = `${field}/${expectedEnd}/${krDate}`;
      if (koreanKeys.has(key) || !step) continue;
      koreanKeys.add(key);
      increase(report.korea.uniqueClaims, field);
      const sample = { openingDate: date, krDate, basis: step.prior.date, asOf: step.last.date, observedAt: step.last.observedAt,
        value: step.last.value, prior: step.prior.value, move: step.move, text: opening.korea.text };
      if (field === 'sox') {
        const expected = latestOpenBefore(krDate, 'US');
        if (expectedEnd !== expected) report.korea.olderSemis.push({ ...sample, expected, openSessions: countOpenSessionsBetween(expectedEnd, expected, 'US') });
      } else {
        const raw = input.history.find((candidate) => candidate.usdkrw === step.last.value && candidate.fieldMeta?.usdkrw?.observedAt === step.last.observedAt);
        const meta = raw?.fieldMeta?.usdkrw;
        const close = resolveMarketCalendarSession({ market: 'KR', date: krDate });
        const closeAt = close.status === 'open' && close.close ? Date.parse(`${krDate}T${close.close}:00+09:00`) : NaN;
        const time = Date.parse(step.last.observedAt);
        const timing = dailyBarSessionDate(meta, field) ? 'bar-open-stamp' : !meta || !step.last.observedAt.includes('T') ? 'missing-time'
          : !finite(closeAt) ? 'missing-close' : time > closeAt ? 'stamp-after-kr-close' : 'stamp-at-or-before-kr-close';
        const receiptTime = Date.parse(meta?.fetchedAt ?? meta?.lastSuccessfulAt);
        increase(report.korea.fxTiming, timing);
        if (finite(receiptTime) && finite(closeAt) && receiptTime > closeAt) increase(report.korea.fxTiming, 'recorded-after-kr-close');
        if (finite(receiptTime) && receiptTime > input.now) increase(report.korea.fxTiming, 'recorded-after-replay-cut');
        report.korea.fxSamples[timing] ??= { ...sample, meta, closeAt: finite(closeAt) ? new Date(closeAt).toISOString() : null };
      }
    }
  }

  const session = opening.lines.find(({ id }) => id === 'session');
  if (session) {
    onlyIssues('session', date, session.said, facts);
    const affected = session.said.claims.filter(({ measure }) => measure === 'reboundRise' || measure === 'reboundGivenBack');
    if (!affected.length) continue;
    report.session.days.push(date);
    for (const field of new Set(affected.map(({ subject }) => subject))) {
      const span = episode(closes(field));
      for (const claim of affected.filter(({ subject }) => subject === field)) {
        const expected = claim.measure === 'reboundRise' ? { reboundRise: span.rise } : { reboundGivenBack: span.givenBack };
        compare('session', date, claim, expected, date);
      }
      const evidence = { date, field, namedLow: from, actualLow: dated(span.low), peak: dated(span.peak), close: dated(span.close),
        rise: span.rise, giveBack: span.givenBack, said: session.said.text };
      report.session[span.low.date === from ? 'matchesLow' : 'differentLow'].push(evidence);
    }
  }
}

const syntheticDay = '2026-11-25';
const priorDay = '2026-11-24';
const fxMeta = (observedAt, sessionDate) => ({ observedAt, sessionDate, observationRelation: 'latest-completed-close', observedAtSource: 'fixed-fixture' });
const syntheticFx = (time) => koreaBigMoveSaid({ kr: { date: syntheticDay, move: 3.2 }, history: [
  { date: priorDay, usdkrw: 1400, fieldMeta: { usdkrw: fxMeta(`${priorDay}T06:30:00Z`, priorDay) } },
  { date: syntheticDay, usdkrw: 1414, fieldMeta: { usdkrw: fxMeta(`${syntheticDay}T${time}Z`, syntheticDay) } },
] });
const staleSox = koreaBigMoveSaid({ kr: { date: syntheticDay, move: 3.2 }, history: [
  { date: '2026-11-19', sox: 100 }, { date: '2026-11-20', sox: 104 },
] });
const koreaThreshold = Object.fromEntries([2.999, 3, -3, -2.999].map((move) => [move,
  Boolean(koreaBigMoveSaid({ kr: { date: syntheticDay, move }, history: [{ date: '2026-11-23', sox: 100 }, { date: priorDay, sox: 104 }] }).text),
]));
const suppliedFull = buildMarketOpening({ history: rows, macroHistory, through: '2026-08-24' });
const suppliedCut = buildMarketOpening({ history: rows.filter((row) => row.date <= '2026-08-24'), macroHistory, through: '2026-08-24' });
const calledQuality = reboundQualityOf({ state: 'attempt', low: { date: '2026-11-24' } }, {
  history: [{ date: '2026-11-24', vix: 30, dxy: 100, btc: 80 }, { date: '2026-11-25', vix: 20, vix3m: 20, btc: 80 }],
  through: syntheticDay,
});
const regime = { available: true, asOf: syntheticDay, axes: [] };
const crossRegime = [null, { ...regime, asOf: priorDay }, regime].map((item) => crossMarketRows({ asOf: syntheticDay, regime: item }).length);
const makeIndex = (id, label, lowDate, peak, close, move) => ({
  id, label, asOf: syntheticDay, moves: { 1: move },
  episode: { low: { date: lowDate, value: 100 }, peak: { date: priorDay, value: peak }, close },
  claims: { 1: marketClaim({ subject: id, measure: 'change1d', asOf: syntheticDay, figures: [{ basis: 'change1d', unit: 'pct', value: move, label }] }) },
});
const makeSession = ({ semisClose = 110, semisMove = -1, ndxClose = 107.5, ndxMove = -0.4, state = 'attempt' } = {}) =>
  sessionReadOf({ asOf: syntheticDay, rebound: { low: { date: '2026-11-20' }, state },
    rows: { sox: makeIndex('sox', '반도체(SOX)', '2026-11-19', 120, semisClose, semisMove),
      ndx: makeIndex('ndx', '나스닥 100', '2026-11-20', 110, ndxClose, ndxMove) } }).said;
const affectedClaims = (outputSaid) => outputSaid.claims.filter(({ measure }) => measure === 'reboundGivenBack');
const twoLows = makeSession();
const separateDrivers = makeSession({ semisMove: -0.4, ndxMove: -1 });
const lagged = reboundQualityOf({ state: 'attempt', low: { date: '2026-04-06' } }, { history: rows,
  macroHistory: { ...macroHistory, series: { hyOas: { observations: macroHistory.series.hyOas.observations.filter(([date]) => date < '2026-04-09') } } },
  through: '2026-04-09',
});
const ledgerSession = day.sessions.us;
const ledgerOpening = buildMarketOpening({ history: rows, macroHistory, through: ledgerSession, day });
report.boundaries = {
  fxAtKrClose: syntheticFx('06:30:00'), fxAfterKrClose: syntheticFx('12:51:00'), staleSox, koreaThreshold,
  replayExtent: { requestedUs: suppliedFull.asOf, withFullHistoryKorea: suppliedFull.rows.kospi?.asOf,
    withAsKnownHistoryKorea: suppliedCut.rows.kospi?.asOf, withFullHistorySaid: suppliedFull.korea?.text,
    withFullHistoryAi: openingAiFacts(suppliedFull).filter(({ text }) => text.startsWith('한국: ')).map(({ text }) => text) },
  incompleteAndEqual: { known: calledQuality.known, met: calledQuality.met, state: calledQuality.state,
    checks: calledQuality.checks.map(({ id, met, said }) => ({ id, met, said: said.text })) },
  crossRegime, delayedHy: lagged.checks.find(({ id }) => id === 'credit')?.said,
  publishedLedger: { session: ledgerSession, openingThrough: ledgerOpening.asOf,
    bitcoinPriceFacts: day.facts.filter(({ kind, asset }) => kind === 'price' && asset === 'btc')
      .map(({ date, value, basis, observedAt, closeDate }) => ({ date, value, basis, observedAt, closeDate })),
    bitcoinCheck: ledgerOpening.rebound?.quality?.checks.find(({ id }) => id === 'crypto')?.said?.text ?? null },
  giveBack: { differentLows: { ndxLow: '2026-11-20', soxLow: '2026-11-19', said: twoLows },
    counts: {
      on25and50: affectedClaims(twoLows).length, justUnder25: affectedClaims(makeSession({ ndxClose: 107.51 })).length,
      justUnder50: affectedClaims(makeSession({ semisClose: 110.01 })).length,
      justUnderOneDayMove: affectedClaims(makeSession({ semisMove: -0.999 })).length,
      triggerFromDifferentIndexes: affectedClaims(separateDrivers).length,
      failed: affectedClaims(makeSession({ state: 'failed' })).length,
    },
  },
};
await writeFile(output, `${JSON.stringify(report, null, 2)}\n`);
assert.equal(report.openingDays, 283);
assert.equal(report.cross.rows, 336);
assert.deepEqual(report.existing.byPart, { korea: 175, cross: 504, session: 22 });
assert.deepEqual(report.existing.errors, []);
assert.deepEqual(report.reference.mismatches, []);
assert.ok(Object.values(report.controls).every(({ existingCorrupted, addedFactCorrupted }) => existingCorrupted.includes('unlinked')
  && !existingCorrupted.includes('value') && addedFactCorrupted.includes('value')));
assert.deepEqual(report.boundaries.crossRegime, [0, 0, 5]);
assert.equal(report.boundaries.fxAfterKrClose.text, report.boundaries.fxAtKrClose.text);
assert.ok(report.boundaries.staleSox.text.includes('11/20'));
assert.ok(suppliedFull.rows.kospi.asOf > suppliedFull.asOf);
assert.ok(report.boundaries.replayExtent.withFullHistoryAi.some((line) => line.includes('12/4')));
assert.ok(affectedClaims(twoLows).some(({ subject }) => subject === 'sox') && twoLows.text.includes('11/20 저점'));
assert.deepEqual(report.boundaries.giveBack.counts, { on25and50: 2, justUnder25: 1, justUnder50: 0, justUnderOneDayMove: 0, triggerFromDifferentIndexes: 2, failed: 0 });
assert.equal(report.controls.hy.alteredBaseDate.issues.length, 0);
console.log(JSON.stringify({ openings: report.openingDays, missing: report.existing.byPart, compared: report.reference.figures,
  mismatches: report.reference.mismatches.length, splitDates: report.session.differentLow.length, fxTiming: report.korea.fxTiming }));
