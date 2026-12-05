import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { discreteQuarterSeries, trailingFourQuarters, secPeEarnings, anchorConcept, SEC_COMMON_INCOME_CONCEPT, SEC_FIELD_CONCEPT_PREFERENCE } from '../src/domain/fundamental/sec-earnings.js';
import { selectSecFundamentalsAsOf } from '../src/domain/fundamental/sec-report.js';
import { fiscalHistory, quarterlyHistory, fiscalDebtBasis, fiscalDebtCurrent } from '../scripts/lib/sec-fiscal-history.mjs';
import { readSecStore } from '../scripts/lib/sec-ledger-store.mjs';
import { compactSecRecords, expandSecRecords } from '../src/data/contracts/sec-projection.js';
import { assessAccountPerformance } from '../src/domain/portfolio/risk.js';
import { normalizeLedger, appendLedgerTransaction, appendLedgerValuation, LEDGER_COVERAGE_INPUTS } from '../src/data/portfolio-ledger.js';
import { parsePortfolioBackup } from '../src/data/portfolio-backup.js';
import { normalizeAtomicQuote, selectAtomicQuotes } from '../src/data/quality/atomic-quote.js';
import { writeEntityQuote, setLiveData } from '../src/data/price-store.js';
import { evaluateQuoteContract } from '../src/data/providers/quote-contract.js';
import { completedBars } from '../src/data/chart-bars.js';
import { completedPeriodBars } from '../src/data/chart-period-bars.js';

const sourceCommit = 'e4a17715db36dc9db2528dcdc3b3509af013ee09';
const [repository, out, dataCommit = sourceCommit, storeCommit = 'd51a7a4c69cc868efb65d6a7076d4cb8b0b44d5d', storeRepository = repository] = process.argv.slice(2);
const MS = 86400000;
const results = [];
function check(id, unit, input, expected, compute) {
  try {
    const actual = compute();
    results.push({ id, unit, input, expected, actual, match: isDeepStrictEqual(actual, expected) });
  } catch (error) {
    results.push({ id, unit, input, expected, error: String(error), match: false });
  }
}
const git = (repo, object) => execFileSync('git', ['-C', repo, 'show', object], { maxBuffer: 40 * 1024 * 1024, windowsHide: true });
const read = (name) => JSON.parse(dataCommit === sourceCommit ? readFileSync(new URL(`../public-data/${name}.json`, import.meta.url), 'utf8') : git(repository, `${dataCommit}:public-data/${name}.json`));
const netConcept = 'NetIncomeLoss';
const n = (value) => Number.isFinite(value) ? +value.toFixed(8) : value;
const fact = (periodStart, periodEnd, value, fields = {}) => ({ periodStart, periodEnd, value, concept: netConcept, filedAt: '2026-02-20', ...fields });
const fiscal = fact('2025-01-01', '2025-12-31', 530_000_000, { fiscalPeriod: 'FY' });
const normal = [fact('2025-01-01', '2025-03-31', 100_000_000), fact('2025-04-01', '2025-06-30', 120_000_000), fact('2025-07-01', '2025-09-30', 140_000_000)];
const malformed = [{ ...normal[0], periodStart: '2025-01-11' }, { ...normal[1], periodStart: '2025-03-22' }, normal[2]];
const q4 = fact('2025-10-01', '2025-12-31', 170_000_000);
const quarter = (rows, year) => discreteQuarterSeries(rows, [year]).find((row) => row.periodEnd === year.periodEnd);
check('SEC-01', 'sec-earnings:discreteQuarterSeries', '530 − 100 − 120 − 140 with contiguous periods, in USD million', [170_000_000, true], () => { const r = quarter(normal, fiscal); return [r.value, r.derived]; });
check('SEC-02', 'sec-earnings:discreteQuarterSeries', 'Jan 11 to Mar 31, Mar 22 to Jun 30, Jul 1 to Sep 30, against calendar year', null, () => quarter(malformed, fiscal)?.value ?? null);
check('SEC-03', 'sec-earnings:trailingFourQuarters', 'offsetting 10-day gap and overlap, exactly 365 summed days', null, () => trailingFourQuarters(discreteQuarterSeries([...malformed, q4]))?.length ?? null);
check('SEC-04', 'sec-earnings:secPeEarnings', 'same offsetting gap and overlap through Dec 31', null, () => secPeEarnings({ observedAt: '2024-12-31', reportingCurrency: 'USD', pit: { observations: { netIncomeQ: [...malformed, q4] } } })?.value ?? null);
check('SEC-05', 'sec-earnings:secPeEarnings', 'ordinary contiguous four quarters through Dec 31', 530_000_000, () => secPeEarnings({ observedAt: '2024-12-31', reportingCurrency: 'USD', pit: { observations: { netIncomeQ: [...normal, q4] } } })?.value ?? null);
check('SEC-06', 'sec-fiscal-history:quarterlyHistory', 'FY consolidated ProfitLoss 570m minus three 360m NetIncomeLoss quarters', [], () => (quarterlyHistory({ netIncomeQ: normal, netIncome: [{ ...fiscal, concept: 'ProfitLoss', value: 570_000_000 }] }) || '').split(';').filter((row) => row.startsWith('2025-12-31:')));
const corrected = { ...normal[0], value: 82_000_000, acceptedAt: '2026-02-20T22:00:00Z' };
const original = { ...normal[0], acceptedAt: '2026-02-20T16:00:00Z' };
check('SEC-07', 'sec-earnings:discreteQuarterSeries', 'same filed date, later accession acceptance revises 100m to 82m; both input orders', [82_000_000, 82_000_000], () => [[original, corrected], [corrected, original]].map((rows) => discreteQuarterSeries(rows)[0].value));
const revenueFact = (value, options) => fact('2025-01-01', '2025-12-31', value, { concept: 'Revenues', fiscalPeriod: 'FY', ...options });
const asOf = (revenue, at, additional = {}) => selectSecFundamentalsAsOf({ reportingCurrency: 'USD', pit: { observations: { revenue, ...additional } } }, at);
check('SEC-08', 'sec-report:selectSecFundamentalsAsOf', 'same-day accepted 16:00Z and 22:00Z, before/within/after', [null, 100, 82], () => ['15:59', '19:00', '22:00'].map((time) => asOf([revenueFact(100, { acceptedAt: original.acceptedAt }), revenueFact(82, { acceptedAt: corrected.acceptedAt })], `2026-02-20T${time}:00Z`)?.revenue ?? null));
check('SEC-09', 'sec-report:selectSecFundamentalsAsOf', 'filed day only, requested just after UTC midnight of filing date', null, () => asOf([revenueFact(100)], '2026-02-20T00:01:00Z')?.pointInTimeStatus ?? null);
check('SEC-10', 'sec-report:selectSecFundamentalsAsOf', 'FY revenue and incompatible start for net income with same end date', [100, null], () => { const r = asOf([revenueFact(100, { acceptedAt: original.acceptedAt })], '2026-02-21T03:00:00Z', { netIncome: [fact('2025-10-01', '2025-12-31', 20, { acceptedAt: original.acceptedAt })] }); return [r.revenue, r.netIncome]; });
check('SEC-11', 'sec-projection:compactSecRecords/expandSecRecords', 'compress common metadata; preserve independent nested values and explicit null', [true, false], () => { const data = { A: { observedAt: 'a', form: { x: 1 }, value: null }, B: { observedAt: 'b', form: { x: 1 }, value: null } }; const result = expandSecRecords(compactSecRecords(data)); return [isDeepStrictEqual(result, data), result.A.form === result.B.form]; });

const account = (valuations, transactions = [], flowTiming = 'end-of-period') => ({ currency: 'USD', dayCount: 'actual-365', coverage: Object.fromEntries(LEDGER_COVERAGE_INPUTS.map(({ id }) => [id, true])), flowTiming, valuations: valuations.map(([date, amount]) => ({ date, amount })), transactions: transactions.map(([date, kind, amount]) => ({ date, kind, amount })) });
const years = ['2021-01-01', '2022-01-01', '2023-01-01', '2024-01-01'];
const perf = (ledger) => assessAccountPerformance({ ledger });
const positions = (vals, txs) => account(vals, txs);
check('RET-01', 'portfolio/risk:assessAccountPerformance', 'ordinary 100 → 110 over 365 days', [0.1, 0.1], () => { const r = perf(positions([[years[0], 100], [years[1], 110]])); return [n(r.twr), n(r.mwr)]; });
const multipleIrr = positions([[years[0], 100], [years[1], 20], [years[2], 460], [years[3], 171.6]], [[years[1], 'withdrawal', 360], [years[2], 'deposit', 431]]);
check('RET-02', 'portfolio/risk:assessAccountPerformance', 'cashflows −100, +360, −431, +171.6 at years 0,1,2,3', { zeroNpvAt: [0, 0, 0], publishedIrr: null }, () => ({ zeroNpvAt: [0.1, 0.2, 0.3].map((rate) => { const residual = -100 + 360 / (1 + rate) - 431 / (1 + rate) ** 2 + 171.6 / (1 + rate) ** 3; return Math.abs(residual) < 1e-9 ? 0 : n(residual); }), publishedIrr: n(perf(multipleIrr).mwr) }));
check('RET-03', 'portfolio/risk:assessAccountPerformance', '100 → 160 with +50 midperiod deposit and no valuation then', [0.1, false, 1], () => { const r = perf(positions([[years[0], 100], [years[1], 160]], [['2021-06-01', 'deposit', 50]])); return [n(r.twr), r.twrExact, r.interiorFlowCount]; });
check('RET-04', 'portfolio/risk:assessAccountPerformance', 'invalid interior valuation date with otherwise valid endpoint days', 'blocked', () => perf(positions([[years[0], 100], ['2021-06-31', 110], [years[1], 120]])).status);
check('RET-05', 'portfolio/risk:assessAccountPerformance', 'end valuation 50 after a deposit 200, from positive starting valuation 100', 'blocked', () => perf(positions([[years[0], 100], [years[1], 50]], [[years[1], 'deposit', 200]])).status);
check('RET-06', 'data/portfolio-ledger:normalizeLedger', 'false June 31 deposit invalidates declared flow coverage', [0, false], () => { const r = normalizeLedger(positions([[years[0], 100], [years[1], 110]], [['2021-06-31', 'deposit', 10]])); return [r.transactions.length, r.coverage['deposits-withdrawals'] === true]; });
check('RET-07', 'data/portfolio-ledger:appendLedgerTransaction/appendLedgerValuation', 'same-day append two flows, replace one mark', [[10, 20], [130]], () => { const empty = positions([], []); const f1 = appendLedgerTransaction(empty, { date: years[0], kind: 'deposit', amount: 10 }).ledger; const f2 = appendLedgerTransaction(f1, { date: years[0], kind: 'deposit', amount: 20 }).ledger; const v1 = appendLedgerValuation(f2, { date: years[0], amount: 100 }).ledger; const v2 = appendLedgerValuation(v1, { date: years[0], amount: 130 }).ledger; return [v2.transactions.map((row) => row.amount), v2.valuations.map((row) => row.amount)]; });
check('RET-08', 'portfolio-backup:parsePortfolioBackup→portfolio/risk:assessAccountPerformance', 'v1 stored boolean deposit true, two valid valuations and full coverage', [1, 'blocked', 'account-input-incomplete'], () => { const ledger = positions([[years[0], 100], [years[1], 110]], [[years[1], 'deposit', true]]); const r = parsePortfolioBackup(JSON.stringify({ format: 'aio-backup', version: 1, contents: { ledger } }), { normalizeLedger }); const value = perf(r.contents.ledger); return [r.adjustments.ledgerDropped, value.status, value.code ?? null]; });

const at = '2026-12-01T20:45:00Z';
const obs = '2026-12-01T20:30:00Z';
const latest = { symbol: 'MSFT', regularMarketPrice: 100.1, regularMarketPreviousClose: 100, regularMarketTime: Date.parse(obs) / 1000, _source: 'live:yahoo-v7-batch' };
check('QT-01', 'quality/atomic-quote:normalizeAtomicQuote', '100→100.1, provider pct -0.1 within a 0.25-point tolerance', [0.1, 0.1], () => { const q = normalizeAtomicQuote({ ...latest, regularMarketChangePercent: -.1 }, Date.parse(at)); return [n(q.regularMarketChange), n(q.regularMarketChangePercent)]; });
check('QT-02', 'quality/atomic-quote:normalizeAtomicQuote', 'positive rounded change, large disagreement, KOSPI quote without its prior', [0.09, 0.1, null], () => [normalizeAtomicQuote({ ...latest, regularMarketChangePercent: .09 }, Date.parse(at)).regularMarketChangePercent, n(normalizeAtomicQuote({ ...latest, regularMarketChangePercent: 8 }, Date.parse(at)).regularMarketChangePercent), normalizeAtomicQuote({ symbol: '^KS11', regularMarketPrice: 5000, regularMarketChangePercent: 1 }, Date.parse(at)).regularMarketChangePercent]);
check('QT-03', 'quality/atomic-quote:selectAtomicQuotes', 'old high-ranked source vs newer lower-ranked; both input orders', [101, 101], () => { const later = { ...latest, _source: 'live:stooq', regularMarketPrice: 101, regularMarketTime: latest.regularMarketTime + 60 }; return [[latest, later], [later, latest]].map((rows) => selectAtomicQuotes(rows, Date.parse(at))[0].regularMarketPrice); });
check('QT-04', 'quality/atomic-quote:selectAtomicQuotes', 'same observation, source, completeness; different collection times and prices', [101, 101], () => { const first = { ...latest, fetchedAt: '2026-12-01T20:31:00Z' }; const second = { ...latest, fetchedAt: '2026-12-01T20:35:00Z', regularMarketPrice: 101 }; return [[first, second], [second, first]].map((rows) => selectAtomicQuotes(rows, Date.parse(at))[0].regularMarketPrice); });
check('QT-05', 'quality/atomic-quote:normalizeAtomicQuote', 'unrepresentable finite UTC epoch', null, () => normalizeAtomicQuote({ ...latest, observedAt: 9e15 }, Date.parse(at)));
check('QT-06', 'providers/quote-contract:evaluateQuoteContract', 'known listing, contradictory currencies both explicitly declared', [false, null], () => { const q = evaluateQuoteContract({ quote: { price: 10, currency: 'JPY', observedAt: obs }, artifact: { currency: 'USD' }, identityProof: true }); return [q.admissible, q.currency]; });
check('QT-07', 'providers/quote-contract:evaluateQuoteContract', 'currency omitted, with/without explicit identity proof', ['USD', null], () => [true, false].map((identityProof) => evaluateQuoteContract({ quote: { price: 10, observedAt: obs }, artifact: { currency: 'USD' }, identityProof }).currency));
const quoteRoot = () => ({ _aioStrictFinite: (value) => typeof value === 'number' ? value : null, _aioMetricTs: (value) => Date.parse(value), _aioExplicitDecisionUse: () => false, _aioDecisionQualityReady: () => true });
check('QT-08', 'price-store:writeEntityQuote/setLiveData', 'new entity quote followed by prior snapshot in separate write path', [101, obs], () => { const root = quoteRoot(); writeEntityQuote(root, 'MSFT', { price: 101, observedAt: obs }); setLiveData('MSFT', { price: 99, observedAt: '2026-12-01T19:00:00Z' }, { source: 'snapshot' }, root); const row = root._liveData.MSFT; return [row.price, row.observedAt]; });
check('QT-09', 'price-store:writeEntityQuote', 'new entity quote followed by older entity quote', [101, obs], () => { const root = {}; writeEntityQuote(root, 'MSFT', { price: 101, observedAt: obs }); writeEntityQuote(root, 'MSFT', { price: 99, observedAt: '2026-12-01T19:00:00Z' }); const row = root._liveData.MSFT; return [row.price, row.observedAt]; });

const clock = (s) => Date.parse(s + 'Z');
const bars = [{ time: '2026-11-27', open: 100, high: 101, low: 99, close: 100.1 }];
const ny = { meta: { exchangeTimezoneName: 'America/New_York' } };
const nyEarly = { meta: { ...ny.meta, currentTradingPeriod: { regular: { end: clock('2026-11-27T18:00:00') / 1000 } } } };
check('BAR-01', 'chart-bars:completedBars', 'day bar on NY early close with provider end; 19 vs 20 minutes after', [0, 1], () => ['18:19:00', '18:20:00'].map((time) => completedBars(bars, nyEarly, clock(`2026-11-27T${time}`)).bars.length));
check('BAR-02', 'chart-bars:completedBars', 'same early close, missing provider end, available calendar', 1, () => completedBars(bars, ny, clock('2026-11-27T18:20:00')).bars.length);
const july = [{ time: '2026-06-29', close: 101 }];
check('BAR-03', 'chart-period-bars:completedPeriodBars', 'Thursday July 2 post-close with Friday July 3 holiday', 1, () => completedPeriodBars(july, ny, '1wk', clock('2026-07-02T21:00:00')).length);
check('BAR-04', 'chart-period-bars:completedPeriodBars', 'weekly and monthly just before and after their rollover', [0, 1, 0, 1], () => [completedPeriodBars([{ time: '2026-06-22' }], ny, '1wk', clock('2026-06-25T21:00:00')).length, completedPeriodBars([{ time: '2026-06-22' }], ny, '1wk', clock('2026-06-26T21:00:00')).length, completedPeriodBars([{ time: '2026-06-01' }], ny, '1mo', clock('2026-06-30T21:00:00')).length, completedPeriodBars([{ time: '2026-06-01' }], ny, '1mo', clock('2026-07-01T04:00:00')).length]);

const manifest = read('sec-fundamentals-summary.manifest');
const storeIndex = JSON.parse(git(storeRepository, `${storeCommit}:sec-fundamentals.index.json`));
const { buffer, layout, error } = readSecStore((name) => git(storeRepository, `${storeCommit}:${name}`));
if (!buffer || error || layout !== 'parts' || buffer.length !== manifest.sourceBytes || manifest.sourceSha256 !== storeIndex.sourceSha256) throw new Error(`Cannot identify the pinned SEC ledger: ${error}`);
const source = JSON.parse(buffer.toString('utf8'));
const projection = read('sec-fiscal-history');
const runtime = expandSecRecords(read('sec-fundamentals-summary'));
const compare = { fiscal: { count: 0, mismatches: [] }, quarterly: { count: 0, mismatches: [] }, debtBasis: { count: 0, mismatches: [] }, debtCurrent: { count: 0, mismatches: [] } };
const filedAtDayOnly = { issuers: 0, rows: 0 };
const sameFiledAt = [];
const intervals = [];
let ttm = 0;
let ttmExactRuntime = 0;
let ttmInventoryNotCertain = 0;

function projected(field, symbol, expected, output) {
  const d = compare[field];
  d.count++;
  if ((expected ?? null) !== (output ?? null)) d.mismatches.push(symbol);
}
function matchingPeriods(series, raw, annual) {
  const recovered = [];
  for (const q of series) {
    const end = q.periodEnd;
    if (q.derived) {
      const start = Date.parse(end) - q.days * MS;
      if (!annual.some((row) => row.periodEnd === end) || !Number.isFinite(start)) return null;
      recovered.push({ start: new Date(start).toISOString().slice(0, 10), end, value: q.value, derived: true });
      continue;
    }
    const candidates = raw.filter((row) => row.periodEnd === end && row.value === q.value && (row.acceptedAt || row.effectiveAt || row.filedAt) === q.availableAt);
    const starts = [...new Set(candidates.map((row) => row.periodStart))];
    if (starts.length !== 1 || !starts[0]) return null;
    recovered.push({ start: starts[0], end, value: q.value, derived: false });
  }
  return recovered;
}

for (const [symbol, row] of Object.entries(source.data)) {
  const observations = row.pit?.observations || {};
  if ((row.reportingCurrency || row.pit?.currency || 'USD') === 'USD') {
    projected('fiscal', symbol, projection.data[symbol], fiscalHistory(observations));
    projected('quarterly', symbol, projection.quarters[symbol], quarterlyHistory(observations));
    projected('debtBasis', symbol, projection.debtBasis[symbol], fiscalDebtBasis(observations));
    projected('debtCurrent', symbol, projection.debtCurrent[symbol], fiscalDebtCurrent(observations));
  }
  const eligible = (observations.revenue || []).filter((obs) => obs.filedAt && !obs.acceptedAt);
  if (eligible.length) { filedAtDayOnly.issuers++; filedAtDayOnly.rows += eligible.length; }
  for (const field of ['revenueQ', 'netIncomeQ', 'netIncomeCommonQ']) {
    const bucket = new Map();
    for (const q of observations[field] || []) {
      if (!q.acceptedAt || !q.filedAt || !q.periodStart || !q.periodEnd) continue;
      const key = `${q.periodStart}|${q.periodEnd}|${q.concept}|${q.filedAt}`;
      const list = bucket.get(key) || [];
      list.push(q);
      bucket.set(key, list);
    }
    for (const group of bucket.values()) {
      const ordered = [...group].sort((a, b) => Date.parse(b.acceptedAt) - Date.parse(a.acceptedAt));
      if (ordered[0].value !== group[0].value && ordered[0].acceptedAt !== group[0].acceptedAt) {
        const sample = (q) => ({ value: q.value, acceptedAt: q.acceptedAt, accession: q.accession ?? null });
        sameFiledAt.push({ symbol, field, periodEnd: group[0].periodEnd, first: sample(group[0]), latest: sample(ordered[0]) });
      }
    }
  }
  const earnings = secPeEarnings(row);
  if (earnings?.basis !== 'ttm') continue;
  ttm++;
  const publicEarnings = runtime[symbol]?.peEarnings;
  const matchesPublished = publicEarnings?.basis === earnings.basis && publicEarnings?.through === earnings.through && publicEarnings?.value === earnings.value;
  if (matchesPublished) ttmExactRuntime++;
  const isCommon = earnings.concept === 'common';
  const candidates = observations[isCommon ? 'netIncomeCommonQ' : 'netIncomeQ'] || [];
  const concept = anchorConcept(candidates, isCommon ? [SEC_COMMON_INCOME_CONCEPT] : SEC_FIELD_CONCEPT_PREFERENCE.netIncome);
  const raw = candidates.filter((q) => q.concept === concept);
  const annual = (observations[isCommon ? 'netIncomeCommon' : 'netIncome'] || []).filter((q) => q.concept === concept);
  const four = trailingFourQuarters(discreteQuarterSeries(raw, annual));
  const periods = four && matchingPeriods(four, raw, annual);
  if (!periods) { ttmInventoryNotCertain++; continue; }
  const discontinuities = periods.slice(1).map((current, i) => (Date.parse(current.start) - Date.parse(periods[i].end)) / MS - 1);
  if (discontinuities.some((n) => n !== 0)) intervals.push({ symbol, concept, published: matchesPublished, through: earnings.through, value: earnings.value, discontinuities, periods });
}

const totals = { cases: results.length, matched: results.filter((row) => row.match).length, mismatched: results.filter((row) => !row.match).length };
const screen = read('screener');
const a = source.data.AEHR;
const aRows = a?.pit?.observations?.netIncomeQ || [];
const transition = {
  reported: -2743000,
  sourceAccession: '0001654954-26-009601',
  foundInNetIncomeQuarterFacts: aRows.filter((r) => r.periodEnd === '2026-06-26').map(({ periodStart, periodEnd, value, concept, accession }) => ({ periodStart, periodEnd, value, concept, accession })),
  runtimeEarnings: runtime.AEHR?.peEarnings ?? null,
  screener: Object.fromEntries(['price', 'pe', 'pb', 'fiscalPeriodEnd', 'observedAt'].map((name) => [name, screen.data?.AEHR?.[name] ?? null])),
};
const audit = { sourceCommit, storeCommit, dataCommit, totals, results, actualSec: { bytes: buffer.length, sourceDigest: storeIndex.sourceSha256, records: Object.keys(source.data).length, compare, filedAtDayOnly, sameFiledAt, ttm, ttmExactRuntime, ttmInventoryNotCertain, intervals, transition } };
if (out) writeFileSync(out, JSON.stringify(audit, null, 2) + '\n');
console.log(JSON.stringify({ totals, differences: results.filter((row) => !row.match), actualSec: { records: audit.actualSec.records, compare, filedAtDayOnly, relativeSameDay: sameFiledAt.length, ttm, ttmExactRuntime, ttmInventoryNotCertain, nonContiguous: intervals.length, sample: intervals.slice(0, 3) } }, null, 2));
