// scripts/fixtures/pipeline-semantics/producers.mjs — v59.45 pipeline review regressions (producer checks owned centrally)
import assert from 'node:assert/strict';

const now = Date.parse('2026-10-25T00:00:00Z');
const yieldsFor = async (load, quarters) => {
  const { signedYields } = await load('scripts/lib/candidate-archive.mjs');
  return signedYields('X', { price: 10, shares: 1e6 }, { quarters: { X: quarters.map(([date, value]) => `${date}:1:${value}:r`).join(';') }, data: {} }, now);
};

export const cases = [
  { id: 'v61.22', name: 'KIND and OpenDART join only exact market and issuer with one receipt and won amounts', run: async ({ load }) => {
    const { parseListings, parseComparisons, comparisonQueue } = await load('scripts/lib/kr-issuer-reference.mjs');
    const listing = '<tr><td>샘플</td><td>유가</td><td>000001</td><td>식품</td><td>음료</td></tr>';
    const registry = parseListings(listing);
    const page = '<th>회사명</th><th>매출액</th><th>자산총계</th><tr><td><span class="tagCom_kospi"></span><span onclick="openCorpInfo(\'12345678\')">샘플</span>(원,12월결산)</td>' +
      ['1,000','0'].map(value => '<td><a onclick="openReportViewerDetail(\'20260315000001\')">' + value + '</a></td>').join('') +
      '</tr><div class="page_info">[1/1]</div>';
    const records = (html, map = registry) => parseComparisons(html, map, 2025).records;
    assert.deepEqual(records(page), [{ symbol: '000001.KS', receipt: '20260315000001', periodEnd: '2025-12-31', revenue: 1000, assets: 0 }]);
    for (const variant of [page.replace('kospi', 'kosdaq'), page.replace('원,', '백만원,'), page.replace('12월', '03월'),
        page.replace('샘플', '샘플A'), page.replace('20260315000001', '20260315000002')]) assert.equal(records(variant).length, 0);
    assert.equal(records(page, parseListings(listing + listing)).length, 0);
    assert.throws(() => records('service error'));
    const partial = { complete: false, progress: { year: 2025, total: 5, started: '2026-12-28', pages: [1, 5] } };
    const pending = (previous, date = '2026-12-29') => comparisonQueue(5, previous, 2025, date).pending;
    assert.deepEqual(pending(null), [2, 3, 4, 5]);
    assert.deepEqual(pending(partial), [4, 3, 2]);
    assert.deepEqual(pending(partial, '2027-01-10'), [5, 4, 3, 2]);
    assert.deepEqual(comparisonQueue(4, partial, 2025, '2026-12-29').pending, [4, 3, 2]);
    assert.deepEqual(comparisonQueue(5, partial, 2026, '2026-12-29').pending, [5, 4, 3, 2]);
  } },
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
  { id: 'HTTP-RETRY-AFTER', name: 'a 429 waits its Retry-After (seconds or HTTP date) and never sleeps past the caller deadline; caller headers keep the bot User-Agent', run: async ({ load }) => {
      const { fetchJsonWithDeadline, withRetry, retryAfterMs } = await load('scripts/lib/http-fetch.mjs');
      const { withBotHeaders, UA } = await load('scripts/lib/producer-http.mjs');
      const t0 = Date.parse('2026-12-10T00:00:00Z');
      assert.equal(retryAfterMs('7', t0), 7000);
      assert.equal(retryAfterMs('Thu, 10 Dec 2026 00:00:05 GMT', t0), 5000);
      assert.equal(retryAfterMs('', t0), null);
      const limited = (after) => async () => ({ ok: false, status: 429, headers: { get: (name) => (name.toLowerCase() === 'retry-after' ? after : null) }, json: async () => ({}) });
      let clock = t0;
      const waits = [];
      const wait = async (ms) => { waits.push(ms); clock += ms; };
      await assert.rejects(withRetry(() => fetchJsonWithDeadline('x', { fetchImpl: limited('4') }), { tries: 3, wait, now: () => clock, deadlineAt: t0 + 60000 }), { message: 'HTTP 429' });
      assert.deepEqual(waits, [4000, 4000], 'Retry-After 4 s replaces the 600/1200 ms backoff');
      waits.length = 0; clock = t0;
      await assert.rejects(withRetry(() => fetchJsonWithDeadline('x', { fetchImpl: limited('4') }), { tries: 3, wait, now: () => clock, deadlineAt: t0 + 6000 }), { message: 'HTTP 429' });
      assert.deepEqual(waits, [4000], 'the second wait would end past the deadline: thrown instead of slept');
      waits.length = 0; clock = t0;
      await assert.rejects(withRetry(() => fetchJsonWithDeadline('x', { fetchImpl: limited('3600') }), { tries: 3, wait, now: () => clock }), { message: 'HTTP 429' });
      assert.deepEqual(waits, [], 'without a deadline an hour-long Retry-After is not slept');
      assert.equal(withBotHeaders({ headers: { accept: 'application/json' } }).headers['User-Agent'], UA['User-Agent'], 'an Accept header does not drop the bot UA');
      assert.equal(withBotHeaders({ headers: { accept: 'application/json' } }).headers.accept, 'application/json');
  } },
  { id: 'KR-SERIES-COLUMNS', name: 'the KR exchange series is read by its header names; a disagreeing index close keeps the provider value marked unconfirmed', run: async ({ load }) => {
      const { readKrDailySeries, parseKrDailySeries } = await load('scripts/producer/kr-exchange.mjs');
      const { mergeSessions, KR_INDEX_CLOSE_TOLERANCE_PCT } = await load('scripts/build-market-temperature.mjs');
      const body = `\n["20261209", 5241.31, 5309.76, 5227.81, 5260.88, 202342, 0.0],\n["20261210", 5424.23, 5445.97, 5292.49, 5351.09, 260332, 0.0]\n]`;
      const live = ` [['날짜', '시가', '고가', '저가', '종가', '거래량', '외국인소진율'],${body}`;
      assert.deepEqual(readKrDailySeries(live).rows.map((row) => [row.date, row.close]), [['2026-12-09', 5260.88], ['2026-12-10', 5351.09]]);
      // Open and close swapped in the answer: positional reading published the open (5424.23, inside low..high) as the close.
      const swapped = ` [['날짜', '종가', '고가', '저가', '시가', '거래량', '외국인소진율'],${body}`;
      assert.deepEqual(parseKrDailySeries(swapped).map((row) => row.close), [5241.31, 5424.23], 'the column named 종가 is the close');
      assert.equal(readKrDailySeries(` [['날짜', '시작', '고가', '저가', '마감', '거래량'],${body}`).shape, 'columns-changed');
      assert.deepEqual(readKrDailySeries(body), { rows: [], shape: 'header-missing' }, 'rows without the header are a changed answer, not a series');
      assert.equal(KR_INDEX_CLOSE_TOLERANCE_PCT, 0.1);
      const now = Date.parse('2026-12-10T12:00:00Z');
      const merged = mergeSessions([['2026-12-08', 5328.41], ['2026-12-09', 5260.88], ['2026-12-10', null]], [['2026-12-08', 5328.4101], ['2026-12-09', 5241.31], ['2026-12-10', 5351.09]], 'kospi', now);
      assert.deepEqual(merged.rows, [['2026-12-08', 5328.4101], ['2026-12-09', 5260.88], ['2026-12-10', 5351.09]], 'agreeing close replaced, disagreeing close kept from the provider, empty session filled');
      assert.deepEqual(merged.unconfirmed, [{ date: '2026-12-09', close: 5260.88, exchangeClose: 5241.31, deviationPct: 0.372 }]);
  } },
  { id: 'SEC-UA-GUARD', name: 'SEC fundamentals use the shared contact guard: a placeholder contact is no User-Agent', run: async ({ load }) => {
      const { secUserAgentOrEmpty } = await load('scripts/fetch-sec-fundamentals.mjs');
      assert.equal(secUserAgentOrEmpty({ SEC_USER_AGENT: 'AIO Screener contact@example.com' }), '', 'the old /\\S+@\\S+\\.\\S+/ test passed a placeholder');
      assert.equal(secUserAgentOrEmpty({}), '');
      assert.equal(secUserAgentOrEmpty({ SEC_USER_AGENT: 'AIO Screener ops@aio-screener.org' }), 'AIO Screener ops@aio-screener.org');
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
  { id: 'v60.74', name: 'classic tables: every reader returns a non-empty table with the fields its consumers read', run: async ({ load }) => {
      const tables = await load('scripts/lib/classic-registries.mjs');
      const db = tables.readScreenerDb();
      assert.ok(db.length >= 100 && db.every((row) => typeof row?.sym === 'string' && row.sym && typeof row.name === 'string'), 'SCREENER_DB rows carry sym and name');
      assert.ok(tables.readScreenerDbMeta().lastBulkUpdate, 'SCREENER_DB_META carries lastBulkUpdate');
      const themes = tables.readThemeMap();
      assert.ok(themes.length >= 15 && themes.every((theme) => theme.id && theme.nameKr && Array.isArray(theme.subThemes) && theme.subThemes.every((sub) => sub.name && Array.isArray(sub.tickers))), 'THEME_MAP themes carry id, nameKr and subThemes with tickers');
      assert.ok(tables.readSubThemes().every((sub) => sub.id && Array.isArray(sub.tickers)), 'SUB_THEMES rows carry id and tickers');
      assert.ok(tables.readRrgSectors().length && tables.readRrgSubsectors().every((row) => row.sym), 'RRG rows carry sym');
      const kr = tables.readKrThemeMap();
      assert.ok(Object.keys(kr).length >= 20 && Object.values(kr).every((rows) => Array.isArray(rows) && rows.every((row) => /^\d{6}$/.test(row.code))), 'KR_THEME_MAP members carry six-digit codes');
      const stocks = tables.readKrStockDb();
      assert.ok(Object.keys(stocks).length >= 100 && Object.entries(stocks).every(([code, row]) => /^\d{6}$/.test(code) && row.name), 'KR_STOCK_DB is keyed by code with a name');
      const names = tables.koreanTickerNames(tables.readTickerNameRegistry());
      assert.equal(names.NVDA, '엔비디아');
      assert.ok(Object.keys(names).length >= 100 && !Object.keys(names).some((ticker) => /_dup$/i.test(ticker)), 'registry Korean names leave out placeholders');
  } },
  { id: 'v60.74', name: 'classic tables: a missing, unevaluable or empty declaration throws with the table name; window and minified assignments are found', run: async ({ load }) => {
      const { readClassicLiteral, readThemeMap, readKrThemeMap, readTickerNameRegistry } = await load('scripts/lib/classic-registries.mjs');
      assert.throws(() => readThemeMap({ source: 'var OTHER_MAP = [{ id: 1 }];' }), /THEME_MAP: assignment not found/);
      assert.throws(() => readThemeMap({ source: 'var THEME_MAP = [];' }), /THEME_MAP: empty/);
      assert.throws(() => readKrThemeMap({ source: 'var KR_THEME_MAP = {};' }), /KR_THEME_MAP: empty/);
      assert.throws(() => readThemeMap({ source: 'var THEME_MAP = [{ id: makeId() }];' }), /THEME_MAP: literal .* does not evaluate/);
      assert.throws(() => readTickerNameRegistry({ source: "window.AIO_TICKER_NAME_REGISTRY = { version: 'x', entries: {} };" }), /AIO_TICKER_NAME_REGISTRY: entries empty/);
      assert.throws(() => readClassicLiteral('NO_SUCH_TABLE'), /NO_SUCH_TABLE: no source file known/);
      const source = "foo.THEME_MAP = [{ id: 'wrong' }];\nvar THEME_MAP = [{ id: 'a', note: 'a ] in text', /* ] */ x: [1] }];\nvar NEXT = [2];";
      assert.deepEqual(JSON.parse(JSON.stringify(readThemeMap({ source }))), [{ id: 'a', note: 'a ] in text', x: [1] }], 'a property assignment is skipped; brackets in strings and comments do not end the literal');
      assert.deepEqual(Object.keys(readKrThemeMap({ source: "var a=1,KR_THEME_MAP={semi:[{code:'005930'}]};" })), ['semi'], 'the minified form is found');
      assert.equal(readTickerNameRegistry({ source: "window.AIO_TICKER_NAME_REGISTRY = { entries: { NVDA: { en: 'NVIDIA', kr: '엔비디아' } } };" }).entries.NVDA.kr, '엔비디아');
  } },
  { id: 'v60.74', name: 'classic tables: a name with an escaped apostrophe is read whole', run: async ({ load }) => {
      const { readScreenerDb, readTickerNameRegistry, koreanTickerNames } = await load('scripts/lib/classic-registries.mjs');
      const rows = readScreenerDb({ source: "var SCREENER_DB = [{sym:'MCD', name:'McDonald\\'s'}, {sym:'ORLY', name:'O\\'Reilly Automotive'}];" });
      assert.deepEqual(Array.from(rows, (row) => row.name), ["McDonald's", "O'Reilly Automotive"]);
      const names = koreanTickerNames(readTickerNameRegistry({ source: "window.AIO_TICKER_NAME_REGISTRY = { entries: { 'LOW': { en: 'Lowe\\'s', kr: '로우스' } } };" }));
      assert.equal(names.LOW, '로우스', 'an entry whose English name has an apostrophe keeps its Korean name');
  } },
  { id: 'v60.74', name: 'classic tables: a registry with a repeated key yields the last value, as the app reads it', run: async ({ load }) => {
      const { readTickerNameRegistry, koreanTickerNames } = await load('scripts/lib/classic-registries.mjs');
      const source = "window.AIO_TICKER_NAME_REGISTRY = { entries: {\n  'NEE': { en: 'NextEra Energy', kr: '넥스테라에너지' },\n  'NEE': { en: 'NextEra Energy', kr: '넥스트에라' },\n} };";
      assert.equal(koreanTickerNames(readTickerNameRegistry({ source })).NEE, '넥스트에라');
  } },
  { id: 'v60.74', name: 'AIO_TICKER_NAME_REGISTRY: no ticker key is written twice (the evaluated object keeps only the last)', run: async ({ load }) => {
      const { classicSource, literalText } = await load('scripts/lib/classic-registries.mjs');
      // An entry is one line, `'TICKER': { en: …, kr: …, alt: […] },`, so each entry key starts its line.
      const repeated = (text) => {
        const seen = new Set();
        const dups = new Set();
        for (const m of String(text).matchAll(/^\s*(?:'([^']+)'|"([^"]+)"|([A-Za-z_$][\w$.]*))\s*:\s*\{/gm)) {
          const key = m[1] || m[2] || m[3];
          if (seen.has(key)) dups.add(key); else seen.add(key);
        }
        return [...dups];
      };
      assert.deepEqual(repeated("{ entries: {\n  'SMR': { en: 'NuScale' },\n  NVDA: { en: 'NVIDIA' },\n  'SMR': { en: 'NuScale Power' },\n} }"), ['SMR'], 'the scan finds a synthetic repeat');
      const raw = classicSource('AIO_TICKER_NAME_REGISTRY');
      const text = literalText(raw, 'AIO_TICKER_NAME_REGISTRY') || raw;
      assert.ok(text && text.length > 1000, 'the registry source is found');
      assert.deepEqual(repeated(text), [], 'repeated registry keys (delete the earlier line; JSON/object keeps only the last)');
  } },
];
