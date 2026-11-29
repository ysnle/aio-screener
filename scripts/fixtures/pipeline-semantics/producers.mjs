// scripts/fixtures/pipeline-semantics/producers.mjs — v59.45 pipeline review regressions (producer checks owned centrally)
import assert from 'node:assert/strict';

const now = Date.parse('2026-10-25T00:00:00Z');
const yieldsFor = async (load, quarters) => {
  const { signedYields } = await load('scripts/lib/candidate-archive.mjs');
  return signedYields('X', { price: 10, shares: 1e6 }, { quarters: { X: quarters.map(([date, value]) => `${date}:1:${value}:r`).join(';') }, data: {} }, now);
};

export const cases = [
  { id: 'v59.52', name: 'scenario transitions compare the complete leader set, including entering and leaving ties without an id swap', run: async ({ load }) => {
    const { diffSnapshots } = await load('scripts/build-scenario-state.mjs');
    const items = ['a', 'b', 'c'].map((id) => ({ id, title: `Scenario ${id}`, met: 2, total: 4 }));
    const states = [[], ['a'], ['b'], ['a', 'b'], ['a', 'c']];
    const snap = (ids, reverse = false) => ({ crossroads: { leadId: (reverse ? ids.at(-1) : ids[0]) || null, altId: 'c', tiedIds: ids.length > 1 ? ids : [], items } });
    for (const before of states) for (const after of states) {
      const changes = diffSnapshots(snap(before), snap(after), 'T').filter((row) => row.kind === 'lead');
      assert.equal(changes.length, JSON.stringify(before) === JSON.stringify(after) ? 0 : 1, `${before} -> ${after}`);
      if (changes.length && after.length > 1) {
        assert.match(changes[0].text, /동률/);
        for (const id of after) assert.ok(changes[0].text.includes(`Scenario ${id}`));
      }
    }
    assert.equal(diffSnapshots(snap(['a', 'b']), snap(['b', 'a'], true), 'T').filter((row) => row.kind === 'lead').length, 0);
  } },
  { id: 'RUN6-TIE-01', name: 'a lead swap between two tied branches is not logged as a scenario change; leaving the tie is', run: async ({ load }) => {
      const { diffSnapshots } = await load('scripts/build-scenario-state.mjs');
      const items = [{ id: 'aibust', title: 'AI 투자 꺾임 — x', met: 3, total: 4 }, { id: 'oilshock', title: '유가 충격 — y', met: 3, total: 4 }];
      const snap = (leadId, tiedIds) => ({ crossroads: { leadId, altId: null, tiedIds, items } });
      assert.ok(!diffSnapshots(snap('aibust', ['aibust', 'oilshock']), snap('oilshock', ['aibust', 'oilshock']), 'T').some((row) => row.kind === 'lead'));
      assert.ok(diffSnapshots(snap('aibust', ['aibust', 'oilshock']), snap('oilshock', []), 'T').some((row) => row.kind === 'lead'));
  } },
  { id: 'P4-DATA-09', name: 'an empty quarterly net income leaves the TTM earnings yield missing, not 0', run: async ({ load }) => {
      const out = await yieldsFor(load, [['2025-12-31', -1], ['2026-03-31', -1], ['2026-06-30', -1], ['2026-09-30', '']]);
      assert.equal(out.earningsYieldTtm, null);
  } },
  { id: 'P4-DATA-09', name: 'four non-consecutive quarters are not a trailing year', run: async ({ load }) => {
      const out = await yieldsFor(load, [['2025-06-30', 1], ['2025-12-31', 1], ['2026-03-31', 1], ['2026-06-30', 1]]);
      assert.equal(out.earningsYieldTtm, null);
      const ok = await yieldsFor(load, [['2025-09-30', 1], ['2025-12-31', 1], ['2026-03-31', 1], ['2026-06-30', 1]]);
      assert.equal(ok.earningsYieldTtm, 0.4);
  } },
  { id: 'P4-DATA-10', name: 'a stale BLS collection does not pass the employment current-release check', run: async ({ load }) => {
      const { buildReconciliationStatus } = await load('scripts/build-reconciliation-status.mjs');
      const series = (status) => ({ status, series: Object.fromEntries(['unemployment', 'nonfarmPayroll', 'averageHourlyEarnings'].map((key) => [key, { value: 1, observedAt: '2026-09-01' }])) });
      const category = (status) => buildReconciliationStatus({ now: new Date(now).toISOString(), data: { macro: { _bls: series(status) } } }).categories.find((row) => row.categoryId === 'employment-wages');
      assert.notEqual(category('stale').status, 'MATCH');
      assert.equal(category('cached-fresh').status, 'MATCH');
  } },
  { id: 'R3-05', name: 'an unfetched US name keeps its recent row with its own close date; a row older than 7 days is not carried', run: async ({ load }) => {
      const { retainUnfetchedRows } = await load('scripts/producer/screener.mjs');
      const { encodeScreenerArtifact, expandScreenerArtifact } = await load('src/data/screener-extended.js');
      const data = { AAPL: { factorSessionDate: '2026-10-30', ret1m: 2 } };
      const previous = { asOf: '2026-10-29T22:00:00Z', data: { MSFT: { factorSessionDate: '2026-10-29', ret1m: 1 }, OLD: { factorSessionDate: '2026-10-20', ret1m: 9, retainedFrom: '2026-10-21T22:00:00Z' }, '005930.KS': { factorSessionDate: '2026-10-30' } } };
      const kept = retainUnfetchedRows({ data, syms: ['AAPL', 'MSFT', 'OLD', '005930.KS'], previous, market: 'US', sessionDate: '2026-10-30' });
      assert.deepEqual(kept.symbols, ['MSFT']);
      assert.equal(data.MSFT.retainedFrom, '2026-10-29T22:00:00Z');
      assert.equal(data.MSFT.factorSessionDate, '2026-10-29');
      assert.equal(data.OLD, undefined);
      assert.equal(data['005930.KS'], undefined);
      assert.equal(retainUnfetchedRows({ data: {}, syms: ['MSFT'], previous, sessionDate: null }), null);
      const round = expandScreenerArtifact(encodeScreenerArtifact({ asOf: 'x', data }));
      assert.equal(round.data.MSFT.retainedFrom, '2026-10-29T22:00:00Z');
  } },
  { id: 'v59.59', name: 'collector HTTP policy: `HTTP <status>` with a status field, no retry on a definitive 4xx, retry on 5xx, deadline covers the body read', run: async ({ load }) => {
      const { fetchJsonWithDeadline, withRetry } = await load('scripts/lib/http-fetch.mjs');
      let calls = 0;
      const answering = (status) => async () => { calls += 1; return { ok: status < 400, status, json: async () => ({ ok: true }) }; };
      const retryFast = { tries: 3, delayMs: () => 0 };
      calls = 0;
      await assert.rejects(withRetry(() => fetchJsonWithDeadline('x', { fetchImpl: answering(404) }), retryFast), (error) => error.message === 'HTTP 404' && error.status === 404);
      assert.equal(calls, 1, 'a 404 is not retried');
      calls = 0;
      await assert.rejects(withRetry(() => fetchJsonWithDeadline('x', { fetchImpl: answering(503) }), retryFast), { message: 'HTTP 503' });
      assert.equal(calls, 3, 'a 503 is retried');
      calls = 0;
      await assert.rejects(withRetry(() => fetchJsonWithDeadline('x', { fetchImpl: answering(429) }), retryFast));
      assert.equal(calls, 3, 'a 429 is retried');
      const stalledBody = async (url, { signal }) => ({ ok: true, status: 200, json: () => new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' })))) });
      await assert.rejects(fetchJsonWithDeadline('x', { timeoutMs: 20, fetchImpl: stalledBody }), { name: 'AbortError' });
  } },
  { id: 'v60.73', name: 'collector HTTP options: statusMessage names a non-2xx, onRetry runs before each injected wait, a stalled request ends at the deadline with the abort reason', run: async ({ load }) => {
      const { fetchWithDeadline, fetchJsonWithDeadline, withRetry } = await load('scripts/lib/http-fetch.mjs');
      const answer500 = async () => ({ ok: false, status: 500, json: async () => ({}) });
      await assert.rejects(fetchJsonWithDeadline('x', { fetchImpl: answer500, statusMessage: (status) => `upstream ${status}` }), (error) => error.message === 'upstream 500' && error.status === 500);
      await assert.rejects(fetchJsonWithDeadline('x', { fetchImpl: answer500 }), (error) => error.message === 'HTTP 500' && error.status === 500);
      let tasks = 0;
      const retries = [];
      const waits = [];
      const failing = async (attempt) => { tasks += 1; throw Object.assign(new Error(`HTTP 503 #${attempt}`), { status: 503 }); };
      await assert.rejects(withRetry(failing, { tries: 3, onRetry: (error, attempt) => retries.push([error.message, attempt]), wait: async (ms) => { waits.push(ms); } }), { message: 'HTTP 503 #2' });
      assert.equal(tasks, 3, 'three tries');
      assert.deepEqual(retries, [['HTTP 503 #0', 0], ['HTTP 503 #1', 1]], 'onRetry before each wait, not after the last try');
      assert.deepEqual(waits, [600, 1200], 'the injected wait receives the default delays');
      tasks = 0;
      const late = await withRetry(async (attempt) => { tasks += 1; if (attempt < 1) throw new Error('flaky'); return 'ok'; }, { tries: 3, wait: async () => {} });
      assert.equal(late, 'ok');
      assert.equal(tasks, 2, 'a success stops retrying');
      let seenSignal = null;
      const stalledHeaders = async (url, { signal }) => { seenSignal = signal; return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(signal.reason))); };
      const started = Date.now();
      await assert.rejects(fetchWithDeadline('x', { timeoutMs: 20, fetchImpl: stalledHeaders }), { name: 'AbortError' });
      assert.ok(seenSignal?.aborted && seenSignal.reason?.name === 'AbortError', 'the deadline aborts the request signal with an AbortError reason');
      assert.ok(Date.now() - started < 2000, 'the request ends near its deadline');
  } },
  { id: 'v60.73', name: 'Yahoo chart session date: the IANA exchange zone (New York, Seoul, London), else gmtoffset (also for a zone abbreviation), else the UTC day', run: async ({ load }) => {
      const { chartSessionDate } = await load('scripts/lib/yahoo-chart.mjs');
      const at = (iso) => Date.parse(iso) / 1000;
      assert.equal(chartSessionDate(at('2026-07-02T02:00:00Z'), { exchangeTimezoneName: 'America/New_York' }), '2026-07-01', 'New York evening is the same session, not the next UTC day');
      assert.equal(chartSessionDate(at('2026-06-30T23:00:00Z'), { exchangeTimezoneName: 'Asia/Seoul' }), '2026-07-01', 'Seoul morning is that Seoul day');
      assert.equal(chartSessionDate(at('2026-07-01T23:00:00Z'), { exchangeTimezoneName: 'Europe/London', gmtoffset: 0 }), '2026-07-02', 'a London-zoned bar at 00:00 BST is the next session');
      assert.equal(chartSessionDate(at('2026-01-01T23:00:00Z'), { exchangeTimezoneName: 'Europe/London' }), '2026-01-01', 'London in winter is the UTC day');
      assert.equal(chartSessionDate(at('2026-07-01T23:00:00Z'), { exchangeTimezoneName: 'GMT', gmtoffset: 3600 }), '2026-07-02', 'a zone abbreviation falls back to gmtoffset');
      assert.equal(chartSessionDate(at('2026-06-30T23:00:00Z'), { gmtoffset: 32400 }), '2026-07-01', 'no zone name: gmtoffset');
      assert.equal(chartSessionDate(at('2026-06-30T23:00:00Z'), { exchangeTimezoneName: 'Not/AZone', gmtoffset: 32400 }), '2026-07-01', 'an unknown zone: gmtoffset');
      assert.equal(chartSessionDate(at('2026-06-30T23:00:00Z'), null), '2026-06-30', 'no meta: the UTC day');
      assert.equal(chartSessionDate(Number.NaN, { exchangeTimezoneName: 'Asia/Seoul' }), null);
  } },
  { id: 'v60.73', name: 'Yahoo daily bars: a failing host falls to the next, accept can reject a host, a null close stays null, non-positive closes leave the outcome rows', run: async ({ load }) => {
      const { fetchDailyBars, positiveCloseRows, closesByDate } = await load('scripts/lib/yahoo-chart.mjs');
      const at = (iso) => Date.parse(iso) / 1000;
      const chart = (closes) => ({ chart: { result: [{ meta: { exchangeTimezoneName: 'America/New_York' }, timestamp: closes.map((_, i) => at(`2026-07-0${i + 1}T13:30:00Z`)), indicators: { quote: [{ close: closes, open: closes, volume: closes.map(() => 1) }] } }] } });
      const transport = (answers) => {
        const calls = [];
        const fetchImpl = async (url, init) => { calls.push({ url, init }); const body = answers[calls.length - 1]; return typeof body === 'number' ? { ok: false, status: body, json: async () => ({}) } : { ok: true, status: 200, json: async () => body }; };
        return { calls, fetchImpl };
      };
      const hosts = ['https://h1.test', 'https://h2.test'];
      const failover = transport([500, chart([10, null, 0, -1, 12])]);
      const got = await fetchDailyBars('^GSPC', { query: 'range=5d', hosts, fetchImpl: failover.fetchImpl });
      assert.equal(got?.host, 'https://h2.test', 'an HTTP 500 host is skipped');
      assert.deepEqual(failover.calls.map((call) => call.url), ['https://h1.test/v8/finance/chart/%5EGSPC?interval=1d&range=5d', 'https://h2.test/v8/finance/chart/%5EGSPC?interval=1d&range=5d']);
      assert.equal(failover.calls[0].init.headers['User-Agent'], 'Mozilla/5.0');
      assert.deepEqual(got.bars.map((bar) => bar.close), [10, null, 0, -1, 12], 'every stamp keeps its bar, an empty close as null');
      assert.equal(got.bars[1].open, null);
      assert.deepEqual(got.bars.map((bar) => bar.date), ['2026-07-01', '2026-07-02', '2026-07-03', '2026-07-04', '2026-07-05']);
      assert.deepEqual(positiveCloseRows(got.bars), [['2026-07-01', 10], ['2026-07-05', 12]], 'outcome rows keep positive closes only');
      assert.deepEqual([...closesByDate(got.bars).keys()], ['2026-07-01', '2026-07-03', '2026-07-04', '2026-07-05'], 'the backtest map drops only the missing close');
      const picky = transport([chart([1, 2]), chart([1, 2, 3])]);
      const accepted = await fetchDailyBars('SPY', { query: 'range=5d', hosts, fetchImpl: picky.fetchImpl, accept: (bars) => bars.length >= 3 });
      assert.equal(accepted?.host, 'https://h2.test', 'a host whose bars accept rejects is skipped');
      assert.equal(accepted.bars.length, 3);
      assert.equal(await fetchDailyBars('SPY', { query: 'range=5d', hosts, fetchImpl: transport([chart([null, null]), 404]).fetchImpl }), null, 'all-empty closes fail the default accept; no host answered is null');
  } },
  { id: 'v59.59', name: 'a missing reading is not a zero: null quote value/change and null estimates stay missing in producers', run: async ({ load }) => {
      const { buildMarketSlotMarks } = await load('scripts/lib/market-timeline.mjs');
      const marks = buildMarketSlotMarks({ quotes: [
        { metricId: 'market.index.spx', value: null, observedAt: '2026-10-30T20:00:00Z' },
        { metricId: 'market.index.nasdaq', value: 100, changePct: null, observedAt: '2026-10-30T20:00:00Z' },
        { metricId: 'market.fx.usdkrw', value: '1400.5', changePct: '-0.2', observedAt: '2026-10-30T20:00:00Z' }
      ] });
      assert.equal(marks['market.index.spx'], undefined, 'a null value is not a 0 mark');
      assert.equal('changePct' in marks['market.index.nasdaq'], false, 'a null change is not 0%');
      assert.equal(marks['market.fx.usdkrw'].value, 1400.5);
      assert.equal(marks['market.fx.usdkrw'].changePct, -0.2);
      const { isObservedNumber } = await load('scripts/lib/refresh-continuity.mjs');
      assert.deepEqual([null, '', ' ', false, '1.5', 0].map(isObservedNumber), [false, false, false, false, true, true]);
      const { tickerCikMap } = await load('scripts/lib/sec-results-filings.mjs');
      const map = tickerCikMap({ 0: { ticker: 'AAA', cik_str: null }, 1: { ticker: 'BBB', cik_str: 320193 } });
      assert.equal(map.has('AAA'), false, 'a null CIK is not CIK 0');
      assert.equal(map.get('BBB'), 320193);
  } },
];
