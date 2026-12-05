import assert from 'node:assert/strict';
import { readFile, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const source = resolve(process.argv[2] ?? '.cache/greenfield-refresh-stalled-84bb7530');
const output = process.argv[3] ?? fileURLToPath(new URL('./243-earnings-quality-claim-results.json', import.meta.url));
const load = (path) => import(pathToFileURL(join(source, path)).href);
const read = async (path) => JSON.parse(await readFile(join(source, 'public-data', path), 'utf8'));
const [{ buildFiscalRead, parseFiscalHistory }, { parseQuarterHistory }, { buildEarningsQuality, cashChainFactLines },
  { buildAccrualRead }, { fcfBridge, dilutionRead, runwayRead, commitmentRead }, { expandSecRecords },
  { createScreenerProvider }, { normalizeScreener }, { expandShardRow }, { filerFacts }, { claimIssues }, { STOCK_TOOLS }] = await Promise.all([
  load('src/domain/fundamental/fiscal-read.js'), load('src/domain/fundamental/quarter-read.js'),
  load('src/domain/fundamental/earnings-quality.js'), load('src/domain/fundamental/analysis-read.js'),
  load('src/domain/fundamental/cash-chain.js'), load('src/data/contracts/sec-projection.js'),
  load('src/data/providers/screener.js'), load('src/data/normalize/screener.js'), load('src/data/screener-extended.js'),
  load('scripts/lib/claim-facts.mjs'), load('scripts/lib/claim-validate.mjs'), load('src/ai/tools/stock-tools.js'),
]);
const [fiscalArtifact, compactSummary, screener] = await Promise.all([
  read('sec-fiscal-history.json'), read('sec-fundamentals-summary.json'), read('screener.json'),
]);
const summary = expandSecRecords(compactSummary);
const provider = createScreenerProvider({
  httpClient: { requestJson: async (url) => {
    try { return { ok: true, data: await read(String(url).split('?')[0].split('/').at(-1)) }; }
    catch { return { ok: false, status: 404 }; }
  } },
  clock: { now: () => Date.parse(screener.asOf), iso: () => screener.asOf },
});
const canonicalRows = new Map(normalizeScreener(await provider.readCurrent()).rows.map((row) => [row.sym, row]));

const count = (map, id) => { map[id] = (map[id] ?? 0) + 1; };
const columns = ['revenue', 'netIncome', 'equity', 'operatingCashFlow', 'capex', 'longTermDebt', 'shares',
  'totalAssets', 'researchAndDevelopment', 'grossProfit', 'operatingIncome', 'cash', 'shortTermInvestments',
  'shareBasedCompensation', 'buybacks', 'dividends', 'remainingPerformanceObligation', 'interestExpense', 'goodwill',
  'depreciationAmortization'];
const exactColumns = columns.slice(0, 6);
const numeric = (value) => value != null && String(value).trim() && Number.isFinite(Number(value)) ? Number(value) : null;
const day = (when) => Date.parse(when) / 86400000;
const fiscalPeriod = (row) => `FY:${row.end}`;
const comparable = (earlier, later) => earlier && day(later.end) - day(earlier.end) >= 300 && day(later.end) - day(earlier.end) <= 400;
const eligible = ['fcf-bridge', 'shares', 'runway', 'rpo', 'depreciation', 'interest', 'goodwill'];
const reported = (value) => Number.isFinite(value);
const sameValue = (left, right) => Number.isFinite(left) && Number.isFinite(right) && Math.abs(left - right) <= Math.max(1e-8, Math.abs(right) * 1e-10);
const fromMillions = (value) => reported(numeric(value)) ? Number(value) * 1e6 : null;

// Independent decoding and formulas. Use the summary expander only for its storage envelope.
function decodeAnnual(text, exact, symbol) {
  const rows = text.split(';').map((line) => line.split(':'))
    .filter(([date]) => /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(day(date)))
    .map(([end, ...values]) => ({
      end, commitment: values.length >= 20,
      ...Object.fromEntries(columns.map((name, position) => [name, fromMillions(values[position])])),
    })).sort((a, b) => a.end.localeCompare(b.end));
  const last = rows.at(-1);
  if (last && exact?.periodType === 'FY' && exact.observedAt === last.end && (!exact.symbol || exact.symbol.toUpperCase() === symbol)) {
    for (const name of exactColumns) if (reported(numeric(exact[name]))) last[name] = Number(exact[name]);
    const coverLag = day(exact.sharesObservedAt) - day(last.end);
    if (coverLag >= 0 && coverLag <= 150 && reported(numeric(exact.sharesOutstanding))) last.shares = Number(exact.sharesOutstanding);
  }
  return rows.filter((row) => reported(row.revenue));
}

function independentFigures(years, { bank, insurer }) {
  const rows = new Map();
  const last = years.at(-1);
  const prior = years.at(-2);
  if (bank || !reported(last?.operatingCashFlow)) return rows;
  const current = fiscalPeriod(last);
  const emit = (id, basis, unit, value, period = current, against = null) => {
    if (!rows.has(id)) rows.set(id, []);
    rows.get(id).push({ basis, unit, value, period, against });
  };
  if (comparable(prior, last) && [prior.operatingCashFlow, prior.capex, last.capex].every(reported)) {
    const previous = fiscalPeriod(prior);
    emit('fcf-bridge', 'fcf', 'usd', last.operatingCashFlow - last.capex);
    emit('fcf-bridge', 'fcf', 'usd', prior.operatingCashFlow - prior.capex, previous);
    emit('fcf-bridge', 'ocfChange', 'usdChange', last.operatingCashFlow - prior.operatingCashFlow, current, previous);
    emit('fcf-bridge', 'capexChange', 'usdChange', last.capex - prior.capex, current, previous);
  }
  const shares = years.filter((row) => row.revenue > 0 && row.shares > 0);
  if (shares.length > 1) {
    const start = shares[0];
    const end = shares.at(-1);
    const duration = (day(end.end) - day(start.end)) / 365.25;
    if (Math.round(duration) >= 1) {
      let adjustedLogChange = 0;
      for (let index = 1; index < shares.length; index += 1) {
        const left = shares[index - 1].shares;
        const right = shares[index].shares;
        const largerRatio = Math.max(left, right) / Math.min(left, right);
        const nearest = Math.round(largerRatio);
        const isInSplitBand = largerRatio >= 1.9 && largerRatio > nearest * 0.94 && largerRatio < nearest * 1.06;
        if (!isInSplitBand) adjustedLogChange += Math.log(right / left);
      }
      const span = `SPAN:${start.end}~${end.end}`;
      emit('shares', 'spanYears', 'years', Math.round(duration), span);
      emit('shares', 'sharesSplitAdjusted', 'pct', Math.expm1(adjustedLogChange) * 100, span);
      emit('shares', 'sharesCagr', 'pct', Math.expm1(adjustedLogChange / duration) * 100, span);
      emit('shares', 'revenuePerShareCagr', 'pct', Math.expm1((Math.log(end.revenue / start.revenue) - adjustedLogChange) / duration) * 100, span);
    }
  }
  const burn = last.capex - last.operatingCashFlow;
  if (last.netIncome < 0 && reported(last.capex) && reported(last.cash) && burn > 0) {
    const liquid = last.cash + (last.shortTermInvestments ?? 0);
    emit('runway', reported(last.shortTermInvestments) ? 'cashAndInvestments' : 'cash', 'usd', liquid);
    emit('runway', 'fcfOutflow', 'usd', burn);
    emit('runway', 'runwayYears', 'years', liquid / burn);
  }
  if (!last.commitment) return rows;
  const backlog = last.remainingPerformanceObligation;
  if (backlog > 0 && last.revenue > 0) {
    emit('rpo', 'remainingPerformanceObligation', 'usd', backlog);
    emit('rpo', 'rpoToRevenue', 'x', backlog / last.revenue);
    if (comparable(prior, last) && prior.commitment && prior.remainingPerformanceObligation > 0) {
      emit('rpo', 'remainingPerformanceObligation', 'pct', (backlog - prior.remainingPerformanceObligation) / prior.remainingPerformanceObligation * 100, current, fiscalPeriod(prior));
    }
  }
  if (last.depreciationAmortization > 0) {
    emit('depreciation', 'depreciationAmortization', 'usd', last.depreciationAmortization);
    if (last.capex > 0) emit('depreciation', 'depreciationToCapex', 'x', last.depreciationAmortization / last.capex);
  }
  if (!insurer && last.interestExpense > 0) {
    emit('interest', 'interestExpense', 'usd', last.interestExpense);
    if (last.operatingIncome > 0) emit('interest', 'interestCoverage', 'x', last.operatingIncome / last.interestExpense);
  }
  if (last.goodwill > 0 && last.totalAssets > 0) {
    emit('goodwill', 'goodwill', 'usd', last.goodwill);
    emit('goodwill', 'goodwillToAssets', 'share', last.goodwill / last.totalAssets * 100);
  }
  return rows;
}

const report = {
  baseline: '84bb753048e5eb03c08058f806733ec6f0e19658',
  scope: { filers: 0, annualRows: 0, insurers: [], banks: [], withoutOperatingCashSurface: [], changedInsurerRows: [] },
  corpus: { gate: {}, screen: {}, emittedExamples: {}, inputEdges: {}, inputEdgeExamples: {}, unlinkedAdjustedShares: [], mismatches: [] },
  ai: { tested: 0, unavailable: [], bankCashChain: [], insurerInterest: [], examples: {} },
  controls: {}, synthetic: {},
};
const summarize = (mode, id) => report.corpus[mode][id] ??= { rows: 0, figures: 0, compared: 0, unlinked: 0, unlinkedBasis: {}, otherIssues: [] };
const controlTargets = { 'fcf-bridge': 'capexChange', shares: 'sharesCagr', runway: 'runwayYears', rpo: 'rpoToRevenue',
  depreciation: 'depreciationToCapex', interest: 'interestCoverage', goodwill: 'goodwillToAssets' };
const simplify = (figure) => ({
  basis: figure.basis, unit: figure.unit, period: figure.period, against: figure.against ?? null, value: figure.value,
});
const fundamentalsTool = STOCK_TOOLS.find(({ name }) => name === 'fundamentals');
const aiRoot = {
  _aioNormalizeTickerInput: (value) => value,
  _aioIsKnownTicker: (value) => canonicalRows.has(value),
  _aioGetCanonicalScreenerRows: () => [...canonicalRows.values()],
  _aioSecFiscalHistory: fiscalArtifact.data,
  AIO: { readPublicFundamentals: async ([symbol]) => ({ [symbol]: summary[symbol] }),
    formatSecResearchEvidence: () => '고정 공개판의 재무 요약' },
};

for (const symbol of Object.keys(fiscalArtifact.data).sort()) {
  report.scope.filers += 1;
  const annual = fiscalArtifact.data[symbol];
  const quarterText = fiscalArtifact.quarters?.[symbol] ?? '';
  const exact = summary[symbol];
  const fiscal = buildFiscalRead({
    symbol, fundamentals: { ...exact, fiscalHistory: parseFiscalHistory(annual) }, row: canonicalRows.get(symbol) ?? null,
    quarters: parseQuarterHistory(quarterText), sic: String(fiscalArtifact.issuerSic?.[symbol] ?? '').split('|')[0] || null,
    debtBasis: fiscalArtifact.debtBasis?.[symbol] === 'lease-inclusive' ? 'lease-inclusive' : 'long-term',
  });
  const bank = fiscal.points.some(({ id }) => id === 'bank');
  const insurer = fiscal.points.some(({ id }) => id === 'insurer');
  if (bank) report.scope.banks.push(symbol);
  if (insurer) report.scope.insurers.push(symbol);
  const qualityInput = { symbol, history: fiscal.history, accrual: buildAccrualRead(fiscal.history) };
  const gate = bank ? null : buildEarningsQuality(qualityInput);
  const screen = insurer && !bank ? buildEarningsQuality({ ...qualityInput, insurer }) : gate;
  if (!bank && !screen) report.scope.withoutOperatingCashSurface.push(symbol);
  if (insurer && gate?.rows.some(({ id }) => id === 'interest')) report.scope.changedInsurerRows.push(symbol);
  if (bank || insurer) {
    if (!canonicalRows.has(symbol)) report.ai.unavailable.push({ symbol, reason: 'outside canonical screener rows' });
    else {
      report.ai.tested += 1;
      const result = await fundamentalsTool.run({ symbol }, { root: aiRoot, now: Date.parse(screener.asOf) });
      if (result.error) report.ai.unavailable.push({ symbol, reason: result.error });
      if (bank && result.text?.includes('【현금 사슬')) report.ai.bankCashChain.push(symbol);
      if (insurer && result.text?.split('\n').some((line) => line.startsWith('이자비용:'))) report.ai.insurerInterest.push(symbol);
      if (['AIG', 'JPM', 'CB'].includes(symbol)) report.ai.examples[symbol] = result;
    }
  }
  const referenceRows = decodeAnnual(annual, exact, symbol);
  report.scope.annualRows += referenceRows.length;
  const last = referenceRows.at(-1);
  if (screen && last?.commitment) {
    const edge = (id) => {
      count(report.corpus.inputEdges, id);
      const list = report.corpus.inputEdgeExamples[id] ??= [];
      if (list.length < 5) list.push(symbol);
    };
    if (last.remainingPerformanceObligation === 0) edge('zeroRpo');
    if (last.remainingPerformanceObligation > 0 && !(last.revenue > 0)) edge('positiveRpoMissingDenominator');
    if (last.goodwill === 0) edge('zeroGoodwill');
    if (last.goodwill > 0 && !(last.totalAssets > 0)) edge('positiveGoodwillMissingDenominator');
    if (last.interestExpense > 0 && last.operatingIncome === 0) edge('zeroOperatingIncome');
  }
  const facts = filerFacts(symbol, { annual, quarters: quarterText, summary: exact, row: expandShardRow(screener, screener.data?.[symbol]) });
  for (const [mode, quality] of [['gate', gate], ['screen', screen]]) {
    const reference = independentFigures(referenceRows, { bank, insurer: mode === 'screen' && insurer });
    for (const id of eligible) {
      const item = quality?.rows.find((candidate) => candidate.id === id);
      const expected = reference.get(id) ?? [];
      const actual = (item?.value.claims ?? []).flatMap(({ figures }) => figures.map(simplify));
      if (actual.length !== expected.length || actual.some((figure, index) => {
        const target = expected[index];
        return !target || figure.basis !== target.basis || figure.unit !== target.unit || figure.period !== target.period
          || figure.against !== target.against || !sameValue(figure.value, target.value);
      })) report.corpus.mismatches.push({ symbol, mode, id, actual, expected });
      if (!item) continue;
      const rowCount = summarize(mode, id);
      rowCount.rows += 1;
      if (mode === 'screen') report.corpus.emittedExamples[id] ??= { symbol, text: item.value.text, figures: actual };
      for (const claim of item.value.claims) {
        for (const figure of claim.figures) {
          const issues = claimIssues({ ...claim, figures: [figure] }, facts);
          const warnings = issues.filter(({ check, message }) => check === 'unlinked' && message.includes('no fact for'));
          rowCount.figures += 1;
          if (warnings.length) {
            rowCount.unlinked += 1;
            count(rowCount.unlinkedBasis, figure.basis);
            if (mode === 'screen' && figure.basis === 'sharesSplitAdjusted') {
              const comparison = facts[claim.subject].periods;
              report.corpus.unlinkedAdjustedShares.push({
                symbol, screenPeriod: figure.period,
                factPeriods: Object.keys(comparison).filter((period) => reported(comparison[period].sharesSplitAdjusted)),
                nonPositiveRevenueYearsWithShares: referenceRows.filter((row) => row.revenue <= 0 && row.shares > 0).map(({ end, revenue }) => ({ end, revenue })),
              });
            }
          } else {
            rowCount.compared += 1;
          }
          const issue = issues.find(({ check }) => ['value', 'shape', 'g-period'].includes(check));
          if (issue) rowCount.otherIssues.push({ symbol, basis: figure.basis, ...issue });
          if (mode !== 'screen' || report.controls[id] || controlTargets[id] !== figure.basis || !warnings.length || figure.value === 0) continue;
          const moved = { ...figure, value: figure.value * 11 + Math.sign(figure.value) };
          const withNoFacts = claimIssues({ ...claim, figures: [moved] }, facts).map(({ check }) => check);
          const referenceFigure = expected.find((entry) => entry.basis === figure.basis);
          const onePeriod = { ...figure, against: null };
          const referenceFact = { [claim.subject]: { periods: { [figure.period]: { [figure.basis]: referenceFigure.value } } } };
          const isolated = { ...claim, figures: [onePeriod] };
          report.controls[id] = {
            symbol, basis: figure.basis, observed: figure.value, moved: moved.value, withNoFacts,
            isolateFinalNumericMatch: {
              trueValue: claimIssues(isolated, referenceFact).map(({ check }) => check),
              changedMagnitude: claimIssues({ ...isolated, figures: [{ ...moved, against: null }] }, referenceFact).map(({ check }) => check),
              reversedSign: claimIssues({ ...isolated, figures: [{ ...onePeriod, value: -onePeriod.value }] }, referenceFact).map(({ check }) => check),
            },
          };
        }
      }
    }
  }
}

const m = 1e6;
const first = { periodEnd: '2024-12-31', revenue: 100 * m, shares: 100 * m, netIncome: -2 * m,
  operatingCashFlow: 10 * m, capex: 4 * m, cash: 5 * m, commitmentChain: true, remainingPerformanceObligation: 25 * m };
const last = { ...first, periodEnd: '2025-12-31', revenue: 120 * m, shares: 200 * m, operatingCashFlow: 12 * m, capex: 2 * m };
const upTie = fcfBridge([first, last], 'FIXTURE');
const downTie = fcfBridge([first, { ...last, operatingCashFlow: 8 * m, capex: 6 * m }], 'FIXTURE');
const flat = fcfBridge([first, { ...last, capex: 6 * m }], 'FIXTURE');
const gap = fcfBridge([first, { ...last, periodEnd: '2026-12-31' }], 'FIXTURE');
const missing = fcfBridge([first, { ...last, capex: null }], 'FIXTURE');
const between = (days) => new Date((day(first.periodEnd) + days) * 86400000).toISOString().slice(0, 10);
const annualBoundary = Object.fromEntries([299, 300, 400, 401].map((days) => [days, Boolean(fcfBridge([first, { ...last, periodEnd: between(days) }], 'FIXTURE'))]));
const doubledIssuance = dilutionRead([first, last], 'FIXTURE');
const splitThreeForTwo = dilutionRead([first, { ...last, shares: 150 * m }], 'FIXTURE');
const loss = { ...last, operatingCashFlow: -5 * m, capex: 5 * m };
const reach = (overrides) => runwayRead([{ ...loss, ...overrides }], 'FIXTURE')?.years ?? null;
const commitments = { ...last, totalAssets: 50 * m, depreciationAmortization: 1 * m, interestExpense: 3 * m,
  operatingIncome: 10 * m, goodwill: 10 * m, remainingPerformanceObligation: 30 * m };
const getCommitment = (earlier, overrides = {}, insurer = false) => commitmentRead([earlier, { ...commitments, ...overrides }], 'FIXTURE', { insurer });
const getRpoCount = (commitment) => commitment.rows.find(({ id }) => id === 'rpo')?.value.claims[0].figures.length ?? 0;
const claim = upTie.claim;
const signedDelta = claim.figures.find(({ basis }) => basis === 'capexChange');
const pair = { [claim.subject]: { periods: { [signedDelta.period]: { capexChange: last.capex }, [signedDelta.against]: { capexChange: first.capex } } } };
report.synthetic = {
  fcf: { states: [upTie.state, downTie.state, flat.state], includedWithGap: Boolean(gap), includedWithoutCapex: Boolean(missing),
    annualBoundary, cashDeltaDollarFact: last.capex - first.capex,
    existingValidatorWithBothPeriodAmounts: claimIssues({ ...claim, figures: [signedDelta] }, pair) },
  shares: { exactDoubleIssuance: { splitSeen: doubledIssuance.splitSeen, shareChange: doubledIssuance.change, state: doubledIssuance.state },
    knownSplitFixtureThreeForTwo: { splitSeen: splitThreeForTwo.splitSeen, shareChange: splitThreeForTwo.change, state: splitThreeForTwo.state } },
  runway: { cashOnly: reach({ shortTermInvestments: null }), withInvestments: reach({ shortTermInvestments: 2 * m }),
    zeroCash: reach({ cash: 0 }), negativeCash: reach({ cash: -1 * m }), missingCash: reach({ cash: null }), zeroIncome: reach({ netIncome: 0 }) },
  commitment: { attachedYoY: getRpoCount(getCommitment(first)), zeroPriorRpo: getRpoCount(getCommitment({ ...first, remainingPerformanceObligation: 0 })),
    missingYear: getRpoCount(getCommitment({ ...first, periodEnd: '2023-12-31' })),
    zeroAndMissingDenominator: getCommitment(first, { revenue: 0, totalAssets: 0, operatingIncome: 0 }),
    reportedZeroBalances: getCommitment(first, { remainingPerformanceObligation: 0, goodwill: 0 }),
    insurerRows: getCommitment(first, {}, true).rows.map(({ id }) => id),
    bankAiLines: cashChainFactLines({ available: true, symbol: 'FIXTURE', history: [first, last], points: [{ id: 'bank' }] }),
  },
};
const missingCount = (values) => Object.values(values).reduce((sum, value) => sum + value.unlinked, 0);
report.corpus.totalUnlinked = { gate: missingCount(report.corpus.gate), screen: missingCount(report.corpus.screen) };
await writeFile(output, `${JSON.stringify(report, null, 2)}\n`);
assert.equal(report.scope.filers, 795);
assert.equal(report.corpus.totalUnlinked.gate, 6583);
assert.deepEqual(report.corpus.mismatches, []);
assert.equal(report.corpus.unlinkedAdjustedShares.length, 3);
assert.equal(Object.keys(report.controls).length, eligible.length);
assert.ok(Object.values(report.controls).every(({ withNoFacts, isolateFinalNumericMatch }) =>
  withNoFacts.includes('unlinked') && !withNoFacts.includes('value') && !isolateFinalNumericMatch.trueValue.length &&
  isolateFinalNumericMatch.changedMagnitude.includes('value')));
assert.deepEqual(report.synthetic.fcf.states, ['capex-cut', 'capex-up', 'flat']);
assert.deepEqual(annualBoundary, { 299: false, 300: true, 400: true, 401: false });
assert.equal(report.synthetic.fcf.existingValidatorWithBothPeriodAmounts[0]?.check, 'value');
assert.equal(report.synthetic.shares.exactDoubleIssuance.splitSeen, true);
assert.equal(report.synthetic.shares.knownSplitFixtureThreeForTwo.splitSeen, false);
assert.ok(report.synthetic.runway.negativeCash < 0);
assert.ok(report.ai.insurerInterest.includes('AIG'));
assert.ok(report.ai.bankCashChain.includes('JPM'));
console.log(JSON.stringify({ scope: report.scope.filers, annual: report.scope.annualRows, rows: eligible.length, unlinked: report.corpus.totalUnlinked, mismatch: report.corpus.mismatches.length, aiTested: report.ai.tested, aiBankCashChain: report.ai.bankCashChain.length, aiInsurerInterest: report.ai.insurerInterest.length }));
