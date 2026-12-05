import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [root, data, output] = process.argv.slice(2);
const load = (path) => import(pathToFileURL(resolve(root, path)).href);
const loadPortfolio = (name) => load('src/domain/portfolio/' + name + '.js');
const [fx, cash, state, look, spread, chart, attribution, merge, backup, market, audit, weightsProducer, ledger, risk] = await Promise.all([
  loadPortfolio('fx'), loadPortfolio('cash'), loadPortfolio('surface'), loadPortfolio('look-through'),
  loadPortfolio('spread'), load('src/ui/components/portfolio-value-trend.js'), loadPortfolio('attribution'),
  loadPortfolio('holding-merge'), load('src/data/portfolio-backup.js'), load('src/domain/market/session/close-series.js'),
  load('scripts/unit-cases/portfolio-trend.mjs'), load('scripts/fetch-sp500-weights.mjs'),
  load('src/data/portfolio-ledger.js'), loadPortfolio('risk')
]);
const dataRevision = 'a85b4eb5b59f210387daf032087facf533821275';
const codeRevision = 'e4a17715db36dc9db2528dcdc3b3509af013ee09';
const now = Date.parse('2026-12-03T14:54:00Z');
const read = (name) => readFileSync(resolve(data, name));
const historyBytes = read('history.json'), weightsBytes = read('sp500-weights.json');
const history = JSON.parse(historyBytes).rows, weights = JSON.parse(weightsBytes);
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
const actualFx = cash.appUsdKrwClose(history, { now });
const settledUsdKrw = market.buildCloseSeries(history, 'usdkrw', { through: market.closeBasis(history), includeProvenance: true }).slice(-3);
assert.ok(actualFx.rate > 0);
assert.equal(actualFx.date, settledUsdKrw.at(-1).date);
assert.equal(actualFx.rate, settledUsdKrw.at(-1).value);
const readWeights = weights.rows.reduce((sum, row) => sum + row.weight, 0);
assert.equal(weights.count, weights.rows.length);
assert.ok(Math.abs(readWeights - weights.totalWeight) <= 0.005);
const csvRows = Array.from({ length: 450 }, (_, index) => `S${index % 449},Name ${index},Technology,Equity,0.222`);
const csvHeader = 'Ticker,Name,Sector,Asset Class,Market Weight';
const producerDuplicate = weightsProducer.parseHoldings(['Fund Holdings as of,', csvHeader, ...csvRows].join('\n'));
const producerDated = weightsProducer.parseHoldings(['Fund Holdings as of,"Dec 01, 2026"', csvHeader,
  'BRKB,"BERKSHIRE HATHAWAY, INC",Financials,Equity,1.2', 'USD,Cash,Cash,Cash,0.1'].join('\n'));
const producerFileGuard = ({ rows }) => rows.length >= 450 && rows.reduce((sum, row) => sum + row.weight, 0) >= 90
  && rows.reduce((sum, row) => sum + row.weight, 0) <= 105;
assert.equal(producerDated.asOfDate, '2026-12-01');
assert.deepEqual(producerDated.rows.map((row) => row.sym), ['BRK-B']);
assert.equal(producerDuplicate.asOfDate, null);
assert.equal(producerFileGuard(producerDuplicate), true);
assert.equal(new Set(producerDuplicate.rows.map((row) => row.sym)).size, 449);

const leg = (from, to, rate, observedAt, source = 'fixture') => ({ from, to, rate, observedAt, source });
const same = fx.resolveFxRate([], { from: 'USD', to: 'USD', asOfMs: now });
const inverse = fx.resolveFxRate([
  leg('USD', 'KRW', 1200, '2026-11-28'), leg('KRW', 'USD', 1 / 1300, '2026-12-02', 'previous'),
  leg('USD', 'KRW', 2000, '2026-12-04', 'future')
], { from: 'USD', to: 'KRW', asOfMs: now });
assert.equal(same.rate, 1);
assert.equal(inverse.rate, 1300);
assert.equal(inverse.leg.source, 'previous');
assert.equal(inverse.inverted, true);
const atEdge = new Date(now - fx.FX_LEG_MAX_AGE_MS).toISOString();
const tooOld = new Date(now - fx.FX_LEG_MAX_AGE_MS - 1).toISOString();
assert.ok(fx.resolveFxRate([leg('USD', 'KRW', 1300, atEdge)], { from: 'USD', to: 'KRW', asOfMs: now }).ok);
assert.equal(fx.resolveFxRate([leg('USD', 'KRW', 1300, tooOld)], { from: 'USD', to: 'KRW', asOfMs: now }).reason, 'rate-stale');
assert.equal(fx.resolveFxRate([leg('USD', 'JPY', 150, atEdge), leg('JPY', 'KRW', 9, atEdge)], { from: 'USD', to: 'KRW', asOfMs: now }).reason, 'rate-not-declared');
const booleanRate = fx.normalizeFxLegs([leg('USD', 'KRW', true, atEdge)]);
const blankAmount = fx.convertWithDeclaredRates({ value: '   ', from: 'USD', to: 'USD', asOfMs: now });
assert.equal(booleanRate[0].rate, 1);
assert.equal(blankAmount.value, 0);
const futureHistory = [{ date: '2026-12-03', spx: 7400, usdkrw: 1300 }, { date: '2026-12-04', spx: 7500, usdkrw: 1700 }];
const futureFx = cash.appUsdKrwClose(futureHistory, { now });
assert.equal(futureFx.date, '2026-12-04');
const atSevenAndHalf = Date.parse('2026-12-11T12:00:00Z');
const lateFx = cash.appUsdKrwClose(futureHistory, { now: atSevenAndHalf });
assert.equal(lateFx.date, '2026-12-04');
const staleFx = cash.appUsdKrwClose(futureHistory, { now: Date.parse('2026-12-12T01:00:00Z') });
assert.equal(staleFx, null);

const holding = (symbol, shares, price, extra = {}) => ({ symbol, shares, price, ...extra });
const surface = (holdings, extra = {}, cashFx = actualFx) => state.derivePortfolioSurface({
  now, cashFx, state: { readState: 'ready', baseCurrency: 'KRW', cashKnown: true, cashBalances: [], holdings, ...extra }
});
const position = [holding('AAPL', 1, 100)];
const cashRows = [{ currency: 'USD', amount: 100 }];
const usdOnly = surface(position, { cashBalances: cashRows });
const withUnknownCost = surface([holding('AAPL', 1, 100, { avgCost: 9000, costCurrency: 'JPY' })], { cashBalances: cashRows });
const withExplicitYen = surface([holding('AAPL', 1, 100, { avgCost: 9000, costCurrency: 'JPY' })], {
  cashBalances: cashRows, fxLegs: [leg('JPY', 'KRW', 9, atEdge)]
});
assert.equal(usdOnly.currencyState, 'converted-with-declared-rates');
assert.ok(Math.abs(usdOnly.totalAssets - actualFx.rate * 200) < 1e-8);
assert.equal(withUnknownCost.totalAssets, null);
assert.equal(withUnknownCost.currencyState, 'mixed-without-conversion');
assert.equal(withUnknownCost.cash, actualFx.rate * 100);
assert.equal(withExplicitYen.totalAssets, usdOnly.totalAssets);
assert.equal(withExplicitYen.totalCost, 81000);
const costCase = surface([holding('AAPL', 1, 100, { avgCost: 100, costCurrency: 'USD' })]);
assert.equal(costCase.totalPnlPct, 0);
const costs = (row) => ({ valuation: row.positionValue, paid: row.totalCost, pnl: row.totalPnl, cash: row.cash, assets: row.totalAssets, currencyState: row.currencyState });

const current = [{ symbol: 'SPYM', sector: 'ETF', value: 100 }, { symbol: 'NVDA', sector: 'Information Technology', value: 100 }];
const old = current.map((row) => row.symbol === 'SPYM' ? { ...row, symbol: 'SPLG' } : row);
const isoOld = look.lookThrough({ rows: old, sp500: weights });
const isoCurrent = look.lookThrough({ rows: current, sp500: weights });
const currentSpread = spread.portfolioSpread({ surface: { rows: current }, sp500: weights });
const blended = look.lookThrough({ rows: [...current, { symbol: 'SPY', sector: 'ETF', value: 100 }], sp500: weights });
assert.equal(isoOld.available, true);
assert.equal(isoCurrent.available, false);
assert.ok(blended.unexpanded.includes('SPYM'));
assert.equal(currentSpread.ok, null);
const valueDistributed = isoOld.exposures.reduce((sum, row) => sum + row.via, 0);
assert.ok(Math.abs(valueDistributed - 100) < 0.01);
const sample = weights.rows.find((row) => row.sym === 'NVDA');
const oldNvda = isoOld.overlap.find((row) => row.symbol === 'NVDA');
assert.ok(Math.abs(oldNvda.via - (100 * sample.weight / weights.totalWeight)) < 1e-12);

const hh = [{ date: '2026-11-10', spx: 100 }, { date: '2026-11-11', spx: 101 }, { date: '2026-11-12', spx: 102 }, { date: '2026-11-13', spx: 103 }];
const benchmark = { factorSessionDate: '2026-11-13', ret1d: 5 };
const book = { rows: [{ symbol: 'AAA', value: 100, currency: 'USD' }], valuationCurrency: 'USD' };
const trend = (row, inputHistory = hh) => chart.portfolioValueTrend({ surface: book, rowOf: (symbol) => symbol === 'SPY' ? benchmark : row, history: inputHistory });
const undated = trend({ ret1d: 10 });
const datedBehind = trend({ factorSessionDate: '2026-11-12', ret1d: 10 });
const datedSame = trend({ factorSessionDate: '2026-11-13', ret1d: 10 });
assert.equal(undated.available, true);
assert.equal(datedBehind.reason, 'session-date');
assert.equal(datedSame.available, true);
assert.equal(undated.points.at(-1).bookPct, datedSame.points.at(-1).bookPct);
const asOfNotInIndex = trend({ factorSessionDate: '2026-11-13', ret1d: 10 }, hh.slice(0, -1));
assert.equal(asOfNotInIndex.available, true);
assert.equal(asOfNotInIndex.from, '2026-11-11');

const sourceRow = { symbol: 'AAA', factorSessionDate: '2026-11-13', ret3m: 10 };
const attr = (key) => attribution.buildAttribution({
  holdings: [{ symbol: 'AAA', value: 100, convertedFrom: 'USD' }],
  baseCurrency: 'KRW', rowFor: () => sourceRow, marketReturnFor: () => ({ asOf: '2026-11-13', ret3m: 5, label: 'SPY' }),
  usdkrwReturnPct: 10, ...key
});
const unstampedAttribution = attr({});
const nullStampAttribution = attr({ usdkrwAsOf: null });
const alignedAttribution = attr({ usdkrwAsOf: '2026-11-13' });
assert.equal(unstampedAttribution.totalPct, 21);
assert.equal(nullStampAttribution.available, false);
assert.equal(alignedAttribution.totalPct, 21);
assert.equal(alignedAttribution.components.reduce((sum, row) => sum + row.pct, 0), 21);

const imported = backup.sanitizePositions([{ ticker: 'AAPL', qty: 1, cost: 100, costCurrency: 'USD' },
  { ticker: 'aapl', qty: 2, cost: 130000, costCurrency: 'KRW' }]);
const blendedCost = merge.mergeDuplicatePositions(imported, { now });
assert.equal(blendedCost.positions[0].qty, 3);
assert.equal(blendedCost.positions[0].cost, undefined);
const ledgerBase = { currency: 'USD', flowTiming: 'end-of-period',
  coverage: Object.fromEntries(ledger.LEDGER_COVERAGE_INPUTS.map((row) => [row.id, true])),
  valuations: [{ date: '2026-01-01', amount: 100 }, { date: '2026-02-01', amount: 160 }],
  transactions: [{ date: '2026-01-15', kind: 'deposit', amount: 50 }] };
const account = (raw) => risk.assessAccountPerformance({ ledger: ledger.normalizeLedger(raw) });
const approximation = account(ledgerBase);
const intermediate = ledger.appendLedgerValuation(ledgerBase, { date: '2026-01-15', amount: 150 });
const exact = account(intermediate.ledger);
assert.equal(approximation.twrExact, false);
assert.ok(Math.abs(approximation.twr - 0.1) < 1e-9);
assert.equal(exact.twrExact, true);
assert.ok(Math.abs(exact.twr - (160 / 150 - 1)) < 1e-9);
const replacement = ledger.appendLedgerValuation(intermediate.ledger, { date: '2026-01-15', amount: 155 });
assert.deepEqual(replacement.ledger.valuations.map((row) => row.amount), [100, 155, 160]);
const secondDeposit = ledger.appendLedgerTransaction(ledgerBase, { date: '2026-01-15', kind: 'deposit', amount: 25 });
assert.deepEqual(secondDeposit.ledger.transactions.map((row) => row.amount), [50, 25]);
const closed = { ...ledgerBase, transactions: [], valuations: [{ date: '2026-01-01', amount: 100 }, { date: '2026-02-01', amount: 0 }] };
assert.equal(account(closed).code, 'account-input-incomplete');
assert.equal(ledger.normalizeLedger(closed).valuations.length, 1);
const overFlow = account({ ...ledgerBase, valuations: [{ date: '2026-01-01', amount: 100 }, { date: '2026-02-01', amount: 40 }],
  transactions: [{ date: '2026-02-01', kind: 'deposit', amount: 200 }] });
assert.equal(overFlow.status, 'ready');
assert.equal(overFlow.twr, -2.6);
const previousUnitCases = [];
await audit.default({ load, fail: (message) => previousUnitCases.push(message) });
assert.deepEqual(previousUnitCases, []);
writeFileSync(output, JSON.stringify({
  codeRevision, dataRevision, clock: new Date(now).toISOString(),
  publicEvidence: { sourceHash: { history: hash(historyBytes), indexWeights: hash(weightsBytes) }, historyRows: history.length,
    settledUsdKrw, appFx: actualFx, weightRows: weights.rows.length, weightAsOf: weights.asOf, weightSum: readWeights,
    fundObservedWeight: sample.weight },
  controls: { inverse, edgeHours: fx.FX_LEG_MAX_AGE_MS / 3600000, mixedCostImport: blendedCost, olderTrendUnitFailures: previousUnitCases },
  replay: { malformedFx: { booleanRate, blankAmount }, fxDate: { futureFx, lateFx, staleFx },
    holdingsFeed: { date: producerDuplicate.asOfDate, listedRows: producerDuplicate.rows.length,
      uniqueTickers: new Set(producerDuplicate.rows.map((row) => row.sym)).size, visiblePreflightWouldPass: producerFileGuard(producerDuplicate),
      checkedPublishedUniqueTickers: new Set(weights.rows.map((row) => row.sym)).size, datedControl: producerDated },
    valuation: { usdOnly: costs(usdOnly), withUnknownCost: costs(withUnknownCost), withExplicitYen: costs(withExplicitYen), costCase: costs(costCase) },
    etf: { previousTicker: { available: isoOld.available, viaApplied: valueDistributed, overlap: oldNvda, effectiveN: isoOld.effectiveN },
      currentTicker: isoCurrent, currentSpread: { ok: currentSpread.ok, held: currentSpread.held, n: currentSpread.n },
      recognizedAlongsideCurrent: { trackers: blended.trackers, unexpanded: blended.unexpanded } },
    trend: { undated, datedBehind, datedSame, asOfNotInIndex },
    attribution: { unstampedAttribution, nullStampAttribution, alignedAttribution },
    accountLedger: {
      approximation: { twr: approximation.twr, exact: approximation.twrExact, convention: approximation.conventions.returnBasis },
      markedFlow: { twr: exact.twr, exact: exact.twrExact, convention: exact.conventions.returnBasis },
      zeroFinalBalance: { retainedMarks: ledger.normalizeLedger(closed).valuations.length, code: account(closed).code },
      endDateDepositOverEndingAssets: { twr: overFlow.twr, status: overFlow.status, periods: overFlow.periods }
    } }
}, null, 2) + '\n');
