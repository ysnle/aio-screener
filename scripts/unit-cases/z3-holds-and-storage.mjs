// Held values and local storage (handoff verification pass, stream z3). Each block is one class:
//   1. a threshold on a percent change is exact at its boundary (100 -> 115 is +15%, 100 -> 93 is -7%), through one
//      shared helper used by the corrections count, the branch analogs and the long-history producer;
//   2. an account return that cannot be one figure is held with its reason (TWR below -100%, MWR with several roots);
//   3. a trailing four quarters spans one calendar year (a fiscal transition period between quarters is not a TTM);
//   4. portfolio inputs: a cash amount is a number (true is not $1), a legacy amount with no currency is held, the app's
//      USD/KRW close is never dated after today, an undated holding is not on the index date, attribution without an FX
//      date holds a converted holding, SPYM is an S&P 500 tracker, the AI rows take the sector the surface used;
//   5. filings: operating cash flow and capex join on the same period, a CUSIP mapped to two tickers is not exact,
//      '-$-0.12' is not a figure and a missing won amount is not 0원, a share-count step against the split record,
//      runway with no cash, RPO without revenue, operating income of exactly 0;
//   6. storage: the vault envelope of a large value, a corrupt saved screener run, two research captures at once;
//   7. freshness: a reconciliation report of 22 empty rows or 48 hours old, a declared basis with a blank market, and the
//      investigation key across a provisional and a settled close.
import { fakeIndexedDB } from './y11-session-diff.mjs';

export default async function run({ load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${detail})` : ''}`); };
  const section = async (id, fn) => { try { await fn(); } catch (error) { fail(`z3 section ${id} threw: ${error.stack || error.message}`); } };

  await section('exact-threshold', async () => {
    const { pctChange, levelChange } = await load('src/domain/shared/number.js');
    ok(pctChange(115, 100) === 15 && pctChange(92, 80) === 15 && pctChange(93, 100) === -7 && pctChange(80, 100) === -20,
      'v61.05 pctChange: a change that is exactly on a whole percent is that percent', JSON.stringify([pctChange(115, 100), pctChange(92, 80), pctChange(93, 100), pctChange(80, 100)]));
    ok(pctChange(92.99, 100) < -7 && pctChange(93.01, 100) > -7 && pctChange(1, 0) === null && pctChange(1, -2) === null && pctChange(null, 1) === null,
      'v61.05 pctChange: either side of the boundary stays on its side, and no base is no change');
    ok(levelChange(4.10, 3.85) === 0.25 && levelChange(3.85, 4.10) === -0.25 && levelChange(null, 1) === null, 'v61.05 levelChange: 3.85 -> 4.10 is exactly 25bp', String(levelChange(4.10, 3.85)));

    const { analogScan, BRANCH_ANALOGS } = await load('src/domain/scenarios/analogs.js');
    const rows = (wtiAt20, tnxAt20 = 3.85) => Array.from({ length: 45 }, (_, i) => ({ date: `2026-01-${String(i + 1).padStart(2, '0')}`, spx: 100, wti: i === 20 ? wtiAt20 : 100, tnx: i === 20 ? tnxAt20 : 3.85, vix: 15 }));
    ok(analogScan(rows(115), BRANCH_ANALOGS.oilshock).cases.includes(20), 'v61.05 oilshock analog: WTI 100 -> 115 over 20 sessions counts as "15% 이상"');
    ok(!analogScan(rows(114.99), BRANCH_ANALOGS.oilshock).cases.includes(20), 'v61.05 oilshock analog: 114.99 stays under 15%');
    ok(analogScan(rows(100, 4.10), BRANCH_ANALOGS.reheat).cases.includes(20), 'v61.05 reheat analog: 10-year 3.85 -> 4.10 counts as "25bp 이상"');

    const { correctionEpisodes, correctionReading } = await load('src/domain/scenarios/correction-base-rates.js');
    const day = (i) => `2000-01-${String(i + 1).padStart(2, '0')}`;
    const ep = correctionEpisodes([100, 95, 93, 90, 80, 101].map((close, i) => [day(i), close]));
    ok(ep.episodes.length === 1 && ep.episodes[0].startDate === day(2) && ep.episodes[0].bear === true,
      'v61.05 corrections: a close exactly 7% under the record opens the correction and exactly 20% under is a bear market', JSON.stringify(ep.episodes));
    const rates = { n: 10, bear: 2, fastN: 5, fastBear: 1, from: '1986-01-02', high: { date: '2026-01-01', close: 100 }, rule: { depthPct: 7, bearPct: 20, fastSessions: 28 }, events: [], open: null };
    ok(correctionReading(rates, { close: 93 })?.inCorrection === true, 'v61.05 corrections: the reading of a close 7% under the record says 조정 (in correction)');

    const { windowDrawdown } = await load('src/domain/scenarios/outcome-history.js');
    ok(windowDrawdown([100, 95], 0, 1) === -5, 'v61.05 outcome drawdown: 100 -> 95 is exactly -5% (the 5% drawdown count)', String(windowDrawdown([100, 95], 0, 1)));
  });

  await section('account-performance', async () => {
    const { assessAccountPerformance } = await load('src/domain/portfolio/risk.js');
    const coverage = Object.fromEntries(['trades', 'deposits-withdrawals', 'dividends-splits', 'fees-taxes', 'fx', 'valuation-cuts'].map((key) => [key, true]));
    const ledger = (valuations, transactions) => ({ ledger: { coverage, currency: 'USD', dayCount: 'actual-365', flowTiming: 'end-of-period', valuations, transactions } });
    const multi = assessAccountPerformance(ledger([{ date: '2020-01-01', amount: 1 }, { date: '2022-12-31', amount: 6 }],
      [{ kind: 'withdrawal', date: '2020-12-31', amount: 6 }, { kind: 'deposit', date: '2021-12-31', amount: 11 }]));
    ok(multi.status === 'ready' && multi.mwr === null && multi.mwrShown === null && multi.mwrHold === 'account-irr-multiple-roots' && multi.warnings.some((line) => /답이 \d개/.test(line)),
      'v61.05 account MWR: flows -1, +6, -11, +6 (zero at 0%, 100% and 200%) are held with the reason, not one root', JSON.stringify({ mwr: multi.mwr, hold: multi.mwrHold }));
    const single = assessAccountPerformance(ledger([{ date: '2020-01-01', amount: 100 }, { date: '2021-01-01', amount: 160 }], [{ kind: 'deposit', date: '2020-07-01', amount: 50 }]));
    ok(single.status === 'ready' && single.mwr != null && single.mwrHold === null, 'v61.05 account MWR: an ordinary deposit ledger still has its one rate');
    const loss = assessAccountPerformance(ledger([{ date: '2020-01-01', amount: 100 }, { date: '2020-12-31', amount: 10 }], [{ kind: 'deposit', date: '2020-06-30', amount: 150 }]));
    ok(loss.status === 'blocked' && loss.code === 'account-period-return-below-total-loss' && loss.twr === null && /-100%/.test(loss.message),
      'v61.05 account TWR: a period below -100% is held as a ledger gap, never 계산 완료', JSON.stringify({ status: loss.status, code: loss.code, twr: loss.twr }));
  });

  await section('trailing-four', async () => {
    const { trailingFourQuarters } = await load('src/domain/fundamental/sec-earnings.js');
    const q = (periodEnd, days) => ({ periodEnd, days, value: 1 });
    // AEHR: the quarter ending 9/26 starts 6/28, after a 28-day transition period that follows the 5/30 quarter.
    ok(trailingFourQuarters([q('2024-11-29', 90), q('2025-02-28', 90), q('2025-05-30', 90), q('2025-09-26', 90)]) === null,
      'v61.05 SEC TTM: four quarters with a 28-day transition period between them span 392 days and are not a trailing year');
    ok(trailingFourQuarters([q('2024-12-31', 91), q('2025-03-31', 89), q('2025-06-30', 90), q('2025-09-30', 91)])?.length === 4, 'v61.05 SEC TTM: four calendar quarters still are');
    ok(trailingFourQuarters([q('2024-12-01', 83), q('2025-02-23', 83), q('2025-05-18', 83), q('2025-09-07', 111)])?.length === 4, 'v61.05 SEC TTM: a 12-12-12-16 week year still is');
  });

  await section('portfolio-inputs', async () => {
    const { normalizeCashBalances, readCashBalances, legacyCashCurrency } = await load('src/data/portfolio-cash.js');
    ok(normalizeCashBalances({ USD: true }).length === 0 && normalizeCashBalances({ USD: '0x10' }).length === 0 && normalizeCashBalances({ USD: '12.5', KRW: 1000 }).length === 2,
      'v61.05 cash: {"USD":true} and "0x10" are not amounts; a decimal string and a number are', JSON.stringify(normalizeCashBalances({ USD: true })));
    const storage = (map) => ({ getItem: (key) => (key in map ? map[key] : null) });
    const legacy = readCashBalances(storage({ aio_portfolio_cash: '100' }));
    ok(legacy.balances.length === 0 && legacy.known === false && legacy.source === 'legacy-undeclared' && legacy.held?.amount === 100 && legacy.held.reason === 'cash-currency-undeclared',
      'v61.05 cash: an old single amount with no declared currency is held with its reason, not read as USD', JSON.stringify(legacy));
    ok(legacyCashCurrency({}) === null && readCashBalances(storage({ aio_portfolio_cash: '100', aio_portfolio_cash_currency: 'KRW' })).balances[0]?.currency === 'KRW',
      'v61.05 cash: a declared currency still carries the legacy amount');

    const { appUsdKrwClose } = await load('src/domain/portfolio/cash.js');
    const history = [{ date: '2026-12-09', spx: 6000, usdkrw: 1400 }, { date: '2026-12-10', spx: 6010, usdkrw: 1401 }, { date: '2026-12-11', spx: 6020, usdkrw: 1402 }];
    ok(appUsdKrwClose(history, { now: Date.parse('2026-12-10T12:00:00Z') }) === null, 'v61.05 app FX: a close dated after today is not a rate');
    ok(appUsdKrwClose(history, { now: Date.parse('2026-12-11T23:00:00Z') })?.rate === 1402 && appUsdKrwClose(history, { now: Date.parse('2026-12-18T23:00:00Z') })?.rate === 1402,
      'v61.05 app FX: the same day and seven days on, the close is the rate');
    ok(appUsdKrwClose(history, { now: Date.parse('2026-12-19T12:00:00Z') }) === null, 'v61.05 app FX: eight calendar days on it is not', String(appUsdKrwClose(history, { now: Date.parse('2026-12-19T12:00:00Z') })?.rate));

    const { portfolioValueTrend } = await load('src/ui/components/portfolio-value-trend.js');
    // A year of weekday closes so the trend's windows resolve; AAA's row has returns but no close date.
    const year = [];
    for (let ms = Date.parse('2025-12-01T00:00:00Z'); ms <= Date.parse('2026-12-11T00:00:00Z'); ms += 86400000) {
      const date = new Date(ms).toISOString().slice(0, 10);
      if (![0, 6].includes(new Date(ms).getUTCDay())) year.push({ date, spx: 6000 + year.length });
    }
    const returns = { ret12m: 4, ret6m: 3, ret3m: 2, ret1m: 1, ret5d: 0.5, ret1d: 0.1 };
    const trend = portfolioValueTrend({ surface: { rows: [{ symbol: 'AAA', value: 100 }] }, rowOf: (symbol) => (symbol === 'SPY' ? { sym: 'SPY', factorSessionDate: '2026-12-11', ...returns } : { sym: symbol, ...returns }), history: year });
    ok(Array.isArray(trend.offDate) && trend.offDate.some(([symbol, date]) => symbol === 'AAA' && date === null),
      'v61.05 value trend: a holding with no close date is left out and named, not counted as on the index date', JSON.stringify(trend));

    const { buildAttribution } = await load('src/domain/portfolio/attribution.js');
    const rows = { AAA: { sym: 'AAA', ret3m: 10, factorSessionDate: '2026-12-11', sector: 'Technology' } };
    const attribution = buildAttribution({ holdings: [{ symbol: 'AAA', value: 600, convertedFrom: 'USD' }], baseCurrency: 'KRW', rowFor: (s) => rows[s],
      marketReturnFor: () => ({ ret3m: 5, asOf: '2026-12-11', label: 'S&P 500' }), usdkrwReturnPct: 2 });
    ok(attribution.skipped?.some((row) => row.symbol === 'AAA' && row.reason === 'fx-basis-mismatch'), 'v61.05 attribution: a converted holding with no FX date is held out, not assumed aligned', JSON.stringify(attribution.skipped));

    const { SP500_TRACKERS } = await load('src/domain/portfolio/look-through.js');
    ok(SP500_TRACKERS.includes('SPYM') && SP500_TRACKERS.includes('SPLG'), 'v61.05 look-through: SPLG renamed SPYM; both expand as S&P 500 trackers');

    const { portfolioAiRows } = await load('src/data/selectors/portfolio-surface.js');
    const root = { SCREENER_DB: [], _aioGetCanonicalScreenerRows: () => [{ sym: 'AAA', sector: 'Energy', price: 10 }] };
    const ai = portfolioAiRows(root, { totalAssets: 100, rows: [{ symbol: 'AAA', value: 100 }] });
    ok(ai.rows?.[0]?.sector === 'Energy', 'v61.05 portfolio AI rows: the sector comes from the rows the surface read, not SCREENER_DB alone', JSON.stringify(ai.rows));
  });

  await section('filings', async () => {
    const { cashflowQuarters } = await load('src/domain/fundamental/quarterly-cashflow.js');
    const fact = (start, end, val) => ({ start, end, val, form: '10-Q', filed: '2025-08-01' });
    const facts = (ocf, capex) => ({ facts: { 'us-gaap': { NetCashProvidedByUsedInOperatingActivities: { units: { USD: ocf } }, PaymentsToAcquirePropertyPlantAndEquipment: { units: { USD: capex } } } } });
    const joined = cashflowQuarters(facts([fact('2025-04-01', '2025-06-30', 100)], [fact('2025-04-01', '2025-06-30', 30)]));
    const apart = cashflowQuarters(facts([fact('2025-04-01', '2025-06-30', 100)], [fact('2025-03-29', '2025-06-30', 30)]));
    ok(joined.length === 1 && joined[0].fcf === 70 && apart.length === 0, 'v61.05 quarterly cash flow: operating cash flow and capex join on the same start and end, not the end alone', JSON.stringify(apart));

    const { buildReferenceTickerMap } = await load('src/domain/instruments/ticker-exact.js');
    const map = buildReferenceTickerMap({ records: [{ cusipNormalized: '123456789', tickerReference: 'AAA', issuerCanonical: 'A Inc' }, { cusipNormalized: '123456789', tickerReference: 'BBB', issuerCanonical: 'B Inc' }, { cusipNormalized: '987654321', tickerReference: 'CCC', issuerCanonical: 'C Inc' }] });
    ok(!map.has('123456789') && map.get('987654321')?.ticker === 'CCC', 'v61.05 reference tickers: a CUSIP mapped to two tickers is dropped, not last-wins');

    const { parseUsdPerShare } = await load('src/domain/briefing/brief-read.js');
    ok(parseUsdPerShare('-$-0.12') === null && parseUsdPerShare('-$0.12') === -0.12 && parseUsdPerShare('$-0.12') === -0.12 && parseUsdPerShare('$(0.12)') === -0.12,
      'v61.05 per-share parse: two minus signs are not a figure; one is', String(parseUsdPerShare('-$-0.12')));
    const { formatKrw } = await load('src/domain/briefing/event-briefs.js');
    ok(formatKrw(null) === null && formatKrw('') === null && formatKrw(undefined) === null && formatKrw(0) === '0원' && formatKrw(104615483, 1e6) === '104.62조원',
      'v61.05 formatKrw: a missing amount is null, not 0원', String(formatKrw(null)));

    const { shareCountSteps, shareSplitBreaks } = await load('src/domain/fundamental/fiscal-read.js');
    const years = [{ periodEnd: '2023-12-31', shares: 100, revenue: 10, equity: 100, netIncome: 5 }, { periodEnd: '2024-12-31', shares: 200, revenue: 12, equity: 300, netIncome: 5 }];
    ok(shareCountSteps(years, { splits: [] })[0]?.kind === 'issuance' && shareSplitBreaks(years, { splits: [{ date: '2024-06-10', ratio: 2 }] }).join() === '2024-12-31'
      && shareCountSteps(years)[0]?.assumed === true,
      'v61.05 share steps: with the split record a doubling without a split event is an issuance; without the record it is a split marked assumed');
    const { dilutionRead, runwayRead, commitmentRead } = await load('src/domain/fundamental/cash-chain.js');
    const issued = dilutionRead(years, 'AAA', { splits: [] });
    ok(Math.round(issued?.change) === 100, 'v61.05 dilution: a share issuance confirmed by the split record reads +100%, not 0%', String(issued?.change));
    const runway = runwayRead([{ periodEnd: '2025-12-31', netIncome: -10, operatingCashFlow: -5, capex: 1, cash: -1 }], 'AAA');
    ok(runway?.held === 'no-liquid' && runway.years === null, 'v61.05 runway: cash at or below zero is held, not "약 -0.1년"', JSON.stringify(runway));
    const { buildEarningsQuality } = await load('src/domain/fundamental/earnings-quality.js').catch(() => ({}));
    void buildEarningsQuality;
    const commitment = commitmentRead([{ periodEnd: '2025-12-31', revenue: 0, operatingIncome: 0, remainingPerformanceObligation: 50, interestExpense: 2, commitmentChain: true }], 'AAA');
    const rpo = commitment.rows.find((row) => row.id === 'rpo');
    const interest = commitment.rows.find((row) => row.id === 'interest');
    ok(rpo && /매출이 없어 비율 없음/.test(rpo.value.text), 'v61.05 commitment: RPO with no revenue is still a row, without the ratio', JSON.stringify(commitment.rows.map((row) => row.id)));
    ok(interest && /영업이익 0이라/.test(interest.value.text) && !/영업손실/.test(interest.value.text), 'v61.05 commitment: operating income of exactly 0 is not read as 영업손실', interest?.value?.text);
  });

  await section('storage', async () => {
    const { packVaultEnvelope, parseVaultEnvelope, bytesToBinary } = await load('src/storage/vault-crypto.js');
    const magic = new Uint8Array([65, 73, 79, 50]);
    const big = new Uint8Array(400 * 1024).map((_, i) => i % 251);
    let packed = null;
    try { packed = packVaultEnvelope(magic, new Uint8Array(12).fill(1), new Uint8Array(16).fill(2), big.buffer); } catch (_) { packed = null; }
    const back = packed && parseVaultEnvelope(packed, [...magic]);
    ok(back?.isV2 && back.ciphertext.length === big.length && back.ciphertext[300000] === big[300000], 'v61.05 vault: a 400 KB value packs without RangeError and reads back');
    ok(bytesToBinary(new Uint8Array([72, 105])) === 'Hi', 'v61.05 vault: the chunked byte string is the same string');

    const { createScreenerRunArchive } = await load('src/storage/screener-runs.js');
    const indexedDB = fakeIndexedDB();
    const archive = createScreenerRunArchive({ indexedDB });
    await archive.put({ run: { runId: 'r1' }, contentHash: 'h', definition: { name: '첫 실행' } });
    indexedDB.databases.get('aio-screener-runs').stores.get('runs').set('bad', { id: 'bad', record: null });
    indexedDB.databases.get('aio-screener-runs').stores.get('runs').set('noname', { id: 'noname', sequence: 5, record: { run: { runId: 'noname' } } });
    const listed = await archive.list().catch((error) => error);
    ok(Array.isArray(listed) && listed.map((row) => row.id).join() === 'noname,r1' && listed[0].name === '이름 없는 조건',
      'v61.05 saved screener runs: one corrupt row is skipped and a nameless one is listed, the list does not fail', Array.isArray(listed) ? JSON.stringify(listed) : String(listed));
    const second = await archive.put({ run: { runId: 'r2' }, contentHash: 'h2', definition: { name: '둘째' } }).catch((error) => error);
    ok(second?.status === 'persisted', 'v61.05 saved screener runs: saving beside a corrupt row still works', String(second));

    const { createResearchSnapshots } = await load('src/data/research-snapshots.js');
    const store = new Map();
    const storage = { getItem: (key) => (store.has(key) ? store.get(key) : null), setItem: (key, value) => store.set(key, String(value)) };
    let n = 0;
    const digest = async (value) => { await new Promise((resolve) => setTimeout(resolve, 5)); return (n += 1, value.length.toString(16).padStart(8, '0') + String(n).padStart(56, '0')); };
    const tabA = createResearchSnapshots({ storage, digest });
    const tabB = createResearchSnapshots({ storage, digest });
    await Promise.all([tabA.capture({ kind: 'stock', symbol: 'AAA', note: 'a' }), tabB.capture({ kind: 'stock', symbol: 'BBB', note: 'b' })]);
    const saved = JSON.parse(store.get('aio:research-snapshots:v1')).records.map((row) => row.content.symbol).sort().join();
    ok(saved === 'AAA,BBB', 'v61.05 research snapshots: two tabs saving at once keep both records', saved);
  });

  await section('freshness', async () => {
    const { readReconciliationState, buildServerDataMeta } = await load('src/data/server-data.js');
    const now = Date.parse('2026-12-12T10:00:00Z');
    const rows = (status = 'MATCH') => Array.from({ length: 22 }, (_, i) => ({ categoryId: `c${i}`, status }));
    const payload = (extra) => ({ schemaVersion: 'reconciliation-status-v2', generatedAt: '2026-12-12T09:30:00Z', categories: rows(), closure: { sourceRevision: 'rev' }, ...extra });
    ok(readReconciliationState(payload(), 'rev', now).status === 'ready', 'v61.05 reconciliation: a current report of 22 categories on the same revision is ready');
    ok(readReconciliationState(payload({ categories: Array.from({ length: 22 }, () => ({})) }), 'rev', now).status === 'unavailable', 'v61.05 reconciliation: 22 empty rows are not a report');
    ok(readReconciliationState(payload({ categories: Array.from({ length: 22 }, () => ({ categoryId: 'same', status: 'MATCH' })) }), 'rev', now).status === 'unavailable', 'v61.05 reconciliation: one category 22 times is not a report');
    // A report on the same revision is as old as that snapshot: past the live-core window it is not 'ready'.
    const meta = (generatedAt) => ({ meta: { generatedAt, cycleStatus: 'PUBLISHED', marketSnapshotPublished: true, marketSnapshotCoverage: { tier0Required: 16, tier0Observed: 16 } } });
    const reconciliation = readReconciliationState(payload({ generatedAt: '2026-12-10T10:00:00Z' }), 'rev', now);
    const old = buildServerDataMeta(meta('2026-12-10T10:00:00Z'), { reconciliation, now }).reconciliation;
    const fresh = buildServerDataMeta(meta('2026-12-12T09:40:00Z'), { reconciliation: readReconciliationState(payload(), 'rev', now), now }).reconciliation;
    ok(old.status === 'stale' && /live-core/.test(old.detail) && fresh.status === 'ready', 'v61.05 reconciliation: a report on a 48-hour-old snapshot is not ready; a current one is', JSON.stringify([old.status, old.detail, fresh.status]));

    const { freshnessState } = await load('src/data/contracts/artifact-freshness.js');
    const row = (basisSession) => ({ checkedAt: '2026-12-12T09:50:00Z', expectedEveryMinutes: 30, basisSession });
    ok(freshnessState(row({ US: null }), now) === 'unknown' && freshnessState(row({}), now) === 'unknown', 'v61.05 freshness: a declared basis with no session for a market grades unknown, not current');
    ok(freshnessState(row(null), now) === 'current', 'v61.05 freshness: a row that declares no basis keeps its liveness grade');

    const { selectLeads } = await load('src/domain/market/investigation/leads.js');
    const day = (fact) => ({ sessions: { us: '2026-12-11' }, facts: [{ id: 'price:wti:2026-12-11', kind: 'price', asset: 'wti', label: 'WTI', date: '2026-12-11', materiality: 99, change: -3.09, topics: [], ...fact }] });
    const provisional = selectLeads({ day: day({ provisional: true }) });
    const settled = selectLeads({ day: day({ change: -3.17 }) });
    const again = selectLeads({ day: day({ change: -3.17 }) });
    ok(provisional.leads.length === 1 && provisional.keySource !== settled.keySource && settled.keySource === again.keySource,
      'v61.05 investigation key: a provisional close and the settled close are different leads; the same settled close reuses', JSON.stringify([provisional.keySource, settled.keySource]));
  });
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop())) {
  const path = await import('node:path');
  const { fileURLToPath, pathToFileURL } = await import('node:url');
  const root = fileURLToPath(new URL('../../', import.meta.url));
  let failed = 0;
  await run({ root, load: (rel) => import(pathToFileURL(path.join(root, rel)).href), fail: (msg) => { failed += 1; console.error(`FAIL ${msg}`); } });
  if (failed) { console.error(`unit-cases z3-holds-and-storage: ${failed} failed`); process.exit(1); }
  console.log('unit-cases z3-holds-and-storage: PASS');
}
