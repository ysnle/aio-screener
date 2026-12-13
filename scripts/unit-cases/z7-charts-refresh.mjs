// Charts and the refresh run. Facts:
//   1. a refresh task reports one outcome (adopted | kept | skipped | failed); the run's line says 최신화 완료 only when
//      something was adopted, 갱신된 자료 없음 when nothing new arrived, and names the provider that did not answer;
//   2. one instrument table decides what is chartable, what kind it is and its unit (router, chart subject, AI visual);
//   3. an observation never overwrites a newer one (stored quote, market snapshot stamped in the future);
//   4. a missing value is whitespace in a chart, never 0 or a carried close without a mark;
//   5. return windows are checked against the market calendar; a week ending on a Friday holiday ends on Thursday;
//   6. a status word (위/아래/같음, 확산/좁아짐/유지, 0 위/아래/선) is three-way and silent without its input.
import { readFileSync } from 'node:fs';
import path from 'node:path';

export default async function run({ root, load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${detail})` : ''}`); };
  const section = async (id, fn) => { try { await fn(); } catch (error) { fail(`z7 charts-refresh section ${id} threw: ${error.stack || error.message}`); } };

  // 1. Refresh outcomes and the reader line.
  await section('1', async () => {
    const sch = { ...(await load('src/app/refresh-scheduler.js')), ...(await load('src/data/refresh-outcome.js')) };
    const prog = await load('src/ui/components/refresh-progress.js');
    const policy = await load('src/app/refresh-session-policy.js');
    ok(sch.taskOutcomeOf({ ok: true, updated: false }) === 'kept', 'an answered task that wrote nothing newer is kept, not adopted');
    ok(sch.taskOutcomeOf({ ok: true }) === 'adopted' && sch.taskOutcomeOf({ ok: false, skipped: true }) === 'skipped' && sch.taskOutcomeOf({ ok: false }) === 'failed', 'adopted / skipped / failed outcomes');
    ok(sch.refreshRunStatus([{ ok: false, skipped: true }, { ok: false, skipped: true }]) === 'skipped', 'a run where no task made a call is skipped, not ok');
    ok(sch.refreshRunStatus([{ ok: true }, { ok: false }]) === 'warn', 'a run with a failed task is warn');
    const empty = Object.assign([], { attempted: 4, answered: 0 });
    const failed = sch.krDynamicOutcome([{ status: 'fulfilled', value: empty }]);
    ok(failed.outcome === 'failed' && failed.ok === false && /0\/4/.test(failed.error), 'the Korean collector answering no rows is a failure, not full coverage', JSON.stringify(failed));
    ok(sch.krDynamicOutcome([{ status: 'fulfilled', value: [{ sym: '005930.KS' }] }]).outcome === 'kept', 'Korean rows received but not written are kept');
    const none = prog.refreshRunReadout([{ key: 'quotes', ok: true, updated: false }, { key: 'news', ok: true, updated: false }]);
    ok(none.title === '갱신된 자료 없음' && none.button === '변동 없음', 'nothing new arrived reads 갱신된 자료 없음, not 최신화 완료', JSON.stringify(none));
    const done = prog.refreshRunReadout([{ key: 'quotes', ok: true }, { key: 'news', ok: true, updated: false }]);
    ok(done.title === '최신화 완료' && done.current === '1개 항목 새 자료 반영', 'one adopted task reads 최신화 완료 with its count', JSON.stringify(done));
    const bad = prog.refreshRunReadout([{ key: 'quotes', ok: true }, { key: 'news', ok: false }]);
    ok(bad.title === '일부만 최신화 - 확인 필요' && bad.current === '뉴스 제공처 응답 없음', 'a failed task is named in plain words', JSON.stringify(bad));
    ok(prog.refreshTaskStatus('news', {}, { news: { ok: true, updated: false } }) === '변동 없음', 'a kept task row reads 변동 없음, not 완료');
    ok(policy.krAfterCloseMinutes() === 65, 'the Korean after-close window covers one jittered 30-minute interval plus settle time', policy.krAfterCloseMinutes());
  });

  // 2. One instrument table.
  await section('2', async () => {
    const { parseRouteDeepLink } = await load('src/app/router.js');
    const { priceUnitOf, instrumentKindOf } = await load('src/domain/instruments/market-instruments.js');
    const { chartSubjectOf } = await load('src/domain/technical/chart-subject.js');
    const { benchmarkFieldFor } = await load('src/domain/technical/chart-analysis.js');
    ok(parseRouteDeepLink('#charts?sym=%5EGSPC')?.chartSymbol === '^GSPC', 'an index address opens the index chart');
    ok(parseRouteDeepLink('#charts?sym=^TNX')?.chartSymbol === '^TNX', 'a rate address opens the rate chart');
    ok(parseRouteDeepLink('#charts?sym=KRW%3DX')?.chartSymbol === 'KRW=X', 'an FX address opens the FX chart');
    ok(parseRouteDeepLink('#charts?sym=<b>')?.chartSymbol == null, 'a non-symbol is refused');
    ok(chartSubjectOf('VOO') === 'index' && chartSubjectOf('RSP') === 'index' && chartSubjectOf('SPLG') === 'index', 'index funds read as an index, not a company');
    ok(chartSubjectOf('NVDA') === 'stock', 'a company stays a stock');
    ok(priceUnitOf('^VIX3M') === 'pt' && priceUnitOf('^IRX') === '%' && priceUnitOf('^SKEW') === 'pt', 'volatility and rate symbols carry their own unit');
    ok(priceUnitOf('005930.KS', 'USD') === 'KRW', 'a Korean listing is in won');
    ok(instrumentKindOf('EURUSD=X') === 'fx' && instrumentKindOf('BTC-USD') === 'crypto' && instrumentKindOf('GC=F') === 'commodity', 'shape rules for FX, crypto, futures');
    ok(benchmarkFieldFor('SPYM') === null, 'an S&P 500 fund (SPYM) is not compared with the S&P 500');
  });

  // 3. Newer observations win.
  await section('3', async () => {
    const { setLiveData } = await load('src/data/price-store.js');
    const fake = { _aioStrictFinite: (v) => (typeof v === 'number' && Number.isFinite(v) ? v : null), _aioExplicitDecisionUse: () => false, _aioDecisionQualityReady: () => false, _liveData: {} };
    ok(setLiveData('AAA', { price: 101, observedAt: '2026-12-11T21:00:00Z' }, { source: 'snapshot' }, fake) === true, 'first write accepted');
    ok(setLiveData('AAA', { price: 99, observedAt: '2026-12-11T20:00:00Z' }, { source: 'snapshot' }, fake) === false && fake._liveData.AAA.price === 101, 'an older observation does not overwrite a newer stored price');
    ok(setLiveData('AAA', { price: 98 }, { source: 'snapshot' }, fake) === false && fake._liveData.AAA.price === 101, 'an untimed write does not overwrite a timed stored price');
    fake._liveData.AAA.quoteEnvelope = { observedAt: '2026-12-11T21:00:00Z', price: 101 };
    ok(setLiveData('AAA', { price: 102, observedAt: '2026-12-11T22:00:00Z' }, { source: 'snapshot' }, fake) === true && fake._liveData.AAA.price === 102 && !fake._liveData.AAA.quoteEnvelope, 'a newer write replaces the price and drops the stale envelope');

    const { createMarketSnapshotLoader } = await load('src/data/market-snapshot-loader.js');
    const base = JSON.parse(readFileSync(path.join(root, 'public-data/market-snapshot.json'), 'utf8'));
    const nowMs = Date.parse('2026-12-12T08:00:00Z');
    const stamp = (minutes) => new Date(nowMs + minutes * 60000).toISOString();
    const loader = (minutes) => createMarketSnapshotLoader({
      httpClient: { requestJson: async () => ({ ok: true, data: { ...base, attemptedAt: stamp(minutes), generatedAt: stamp(minutes) } }) },
      clock: { iso: () => new Date(nowMs).toISOString() }
    });
    const future = await loader(60).load();
    ok(future.ok === false && /snapshot_from_future/.test(future.error), 'a snapshot stamped an hour ahead is refused', future.error);
    ok((await loader(-30).load()).ok === true, 'a snapshot from half an hour ago is read');
  });

  // 4. Gaps stay gaps.
  await section('4', async () => {
    const layers = await load('src/ui/components/stock-chart-layers.js');
    const bars = [{ time: 'a', open: 1, close: 2, volume: 10 }, { time: 'b', open: 2, close: 1, volume: null }, { time: 'c', open: 1, close: 1, volume: 0 }];
    const vol = layers.volumePoints(bars, 'U', 'D');
    ok(vol.length === 3 && vol[0].color === 'U' && vol[1].value === undefined && vol[2].value === 0, 'a missing volume is whitespace, a 0 volume a 0 bar', JSON.stringify(vol));
    const pts = layers.seriesPoints(bars, [1, null, NaN]);
    ok(pts.length === 3 && pts[1].value === undefined && pts[2].value === undefined, 'a pane keeps one point per bar with whitespace for missing values');
    const calls = [];
    const target = (name, values) => ({ chart: { setCrosshairPosition: (v) => calls.push(`${name}:${v}`), clearCrosshairPosition: () => calls.push(`${name}:clear`) }, series: {}, valueAt: (i) => values[i] });
    layers.mirrorCrosshair({ logical: 1, time: 'b' }, [target('main', [5, 6]), target('rsi', [40, null])]);
    ok(calls.join() === 'main:6,rsi:clear', 'the crosshair moves to the same bar on every pane and clears where there is no value', calls.join());

    const cmp = await load('src/domain/technical/chart-compare.js');
    const day = (i) => new Date(Date.UTC(2026, 10, 2 + i)).toISOString().slice(0, 10);
    const own = Array.from({ length: 10 }, (_, i) => ({ time: day(i), close: 100 + i }));
    const other = own.filter((_, i) => i !== 5 && i !== 9).map((bar) => ({ time: bar.time, close: bar.close * 2 }));
    const line = cmp.rebasedLine(own, other, 10);
    ok(line && line.points[5].value === undefined && line.points[9].value === undefined, 'a day the compared symbol did not trade is whitespace, not its earlier close');
    ok(line && line.end === day(8) && Math.abs(line.endPct - (108 / 100 - 1) * 100) < 1e-9, 'the end change is read from its last same-day close', JSON.stringify({ end: line?.end, pct: line?.endPct }));
    const end = cmp.alignedEnd(own, other);
    ok(end?.carried === true && end.date === day(8), 'the carried end is marked with its own date');
    const compare = await load('src/ui/components/stock-chart-compare.js');
    ok(compare.compareRowName('SPY', end) === `SPY (11/10 종가)`, 'the compare table names a carried close with its date', compare.compareRowName('SPY', end));
    const t = compare.pickTickets();
    const first = t.issue('SPY'); t.issue('SPY'); // removed, then added again while the first request was pending
    ok(!t.current('SPY', first), 'a stale bars request for a re-added pick does not draw a second line');

    const { intervalBars, intervalSpec } = await load('src/ui/components/stock-chart.js');
    const at = (h, m) => Date.parse(`2026-12-08T${String(h + 5).padStart(2, '0')}:${String(m).padStart(2, '0')}:00Z`) / 1000; // EST = UTC-5
    const hours = [[9, 30], [10, 30], [12, 30], [13, 30], [14, 30], [15, 30]];
    const payload = { meta: { exchangeTimezoneName: 'America/New_York' }, timestamps: hours.map(([h, m]) => at(h, m)), opens: hours.map((_, i) => 10 + i), highs: hours.map((_, i) => 11 + i), lows: hours.map((_, i) => 9 + i), closes: hours.map((_, i) => 10.5 + i), volumes: [1, 1, null, 1, 1, 1] };
    const four = intervalBars(payload, intervalSpec('4h'));
    ok(four.length === 2 && four[0].close === 12.5 && four[1].open === 13, 'a missing hourly bar leaves its 4-hour window short instead of shifting later bars', JSON.stringify(four.map((bar) => [bar.open, bar.close])));
    ok(four[0].volume === null && four[1].volume === 3, 'a 4-hour bar with a missing member volume has no volume, not a partial sum');

    const { barsFromYahoo, completedBars } = await load('src/data/chart-bars.js');
    const t0 = Date.parse('2026-12-10T14:30:00Z') / 1000, t1 = t0 + 86400;
    const fromQuote = barsFromYahoo({ timestamps: [t0, t1], opens: [10, 11], highs: [12, 13], lows: [9, 10], closes: [11, null], volumes: [1, 1], meta: { exchangeTimezoneName: 'America/New_York', regularMarketPrice: 14, regularMarketTime: t1 + 3600 } });
    ok(fromQuote.at(-1)?.close === 14 && fromQuote.at(-1).high === 14, 'a close taken from the quote widens the bar to hold it', JSON.stringify(fromQuote.at(-1)));
    const future = completedBars([{ time: '2026-12-10', close: 1 }, { time: '2026-12-14', close: 2 }], { meta: { exchangeTimezoneName: 'America/New_York' } }, Date.parse('2026-12-12T15:00:00Z'));
    ok(future.bars.length === 1 && future.bars[0].time === '2026-12-10', 'a bar dated after the exchange day is dropped');
    const yesterdayEnd = Date.parse('2026-12-10T21:00:00Z') / 1000;
    const live = completedBars([{ time: '2026-12-11', close: 1 }], { meta: { exchangeTimezoneName: 'America/New_York', currentTradingPeriod: { regular: { end: yesterdayEnd } } } }, Date.parse('2026-12-11T16:00:00Z'));
    ok(live.droppedLive === true && live.bars.length === 0, "a cached meta holding yesterday's session end does not mark today's moving bar complete");

    const { settleBarsToCloses, closeBasisLine } = await load('src/data/settled-daily-bars.js');
    const five = settleBarsToCloses([{ time: '2026-12-10', open: 100, high: 101, low: 99, close: 100 }], [{ date: '2026-12-10', value: 105 }], 'spx');
    ok(five.bars[0].close === 105 && five.bars[0].rangeToClose === true && five.basis.widened === 1, 'a recorded close exactly 5% away is used and its widened range is marked', JSON.stringify(five));
    ok(/고가·저가를 그 종가까지 넓혔다/.test(closeBasisLine(five.basis)), 'the basis line says when a range was widened');

    const { yearLineHeld, yearLineLabel, YEAR_LINE_RETRY_MS } = await load('src/ui/components/ticker-year-line.js');
    ok(yearLineHeld({ sym: 'X', failedAt: 0 }, 'X', YEAR_LINE_RETRY_MS + 1) === false && yearLineHeld({ sym: 'X', failedAt: null }, 'X', 1) === true, 'a failed year line is read again after a minute');
    ok(yearLineLabel('X', new Array(120)) === 'X 최근 120거래일 종가' && yearLineLabel('X', new Array(250)) === 'X 1년 종가', 'the line is named by the span it draws');

    const { parseLinePrice } = await load('src/ui/components/stock-chart-drawings.js');
    ok(parseLinePrice('1,234.5') === 1235 && parseLinePrice('98.104') === 98.1 && parseLinePrice('abc') === null && parseLinePrice('-3') === null, 'a typed line price is parsed and rounded like a clicked one');
  });

  // 5. Calendar windows.
  await section('5', async () => {
    const { completedPeriodBars } = await load('src/data/chart-period-bars.js');
    // Good Friday 2026-04-03: the week of 03-30 ends Thursday 04-02.
    const week = [{ time: '2026-03-23', close: 1 }, { time: '2026-03-30', close: 2 }];
    const kept = completedPeriodBars(week, { meta: { exchangeTimezoneName: 'America/New_York' } }, '1wk', Date.parse('2026-04-03T16:00:00Z'));
    ok(kept.length === 2, 'a week whose Friday is a holiday is complete on that Friday');

    const pf = await load('src/domain/screener/price-factors.js');
    const calendar = Array.from({ length: 30 }, (_, i) => `2026-01-${String(i + 1).padStart(2, '0')}`);
    const dates = calendar.filter((date) => date !== '2026-01-09');
    const series = dates.map((_, i) => 100 + i);
    const w = pf.calendarWindowFactors({ dates, series, calendar });
    ok(w.ret1m === null, 'a one-month return whose start session is missing is held', JSON.stringify(w));
    ok(w.ret5d === pf.round((series.at(-1) / series[dates.indexOf(calendar[24])] - 1) * 100, 2), 'a short return starts at the calendar session n back');
    ok(Object.keys(pf.calendarWindowFactors({ dates, series, calendar: ['2025-01-01'] })).length === 0, 'without the last date in the calendar nothing is changed');
    const flat = Array.from({ length: 65 }, () => 100);
    ok(pf.breakoutAgoOf(flat, flat, flat, flat.map(() => 1000)) === null, 'a history too short to scan all ten sessions has no breakout count');

    const { emaSeries } = await load('src/domain/technical/definitions.js');
    const e = emaSeries([null, null, 1, 2, 3], 3);
    ok(e[2] === null && e[4] === 2, 'the EMA seed is the mean of the first finite values, not a sum with nulls as 0', JSON.stringify(e));
  });

  // 6. Three-way status words.
  await section('6', async () => {
    const cl = await load('src/domain/technical/chart-layers.js');
    ok(cl.sideWord(100, 100) === '같음' && cl.sideWord(101, 100) === '위' && cl.sideWord(null, 100) === null, 'side words are three-way and silent without input');
    const ma = { 5: [100], 10: [99], 20: [98], 50: [97], 100: [96], 200: [95] };
    const align = cl.maAlignment(ma, 100);
    ok(align.close5 === '같음' && align.closeAbove5 === null && /종가 5선 같음/.test(align.text.join ? align.text.join(' ') : String(align.text)), 'a close equal to the 5-day line reads 같음, not 아래', JSON.stringify(align));
    const width = Array.from({ length: 30 }, () => 0.1);
    ok(cl.bandWord({ bands: { width }, squeezes: [] }, 29) === '밴드 폭 유지', 'an unchanged band width is 유지, not 확산');
    ok(cl.bandWord({ bands: { width: [...width.slice(0, 29), 0.05] }, squeezes: [] }, 29) === '밴드 좁아짐', 'a narrowing band is 좁아짐');
    ok(cl.bandWord({ bands: { width: [...width.slice(0, 29), null] }, squeezes: [] }, 29) === null, 'no band word without a width');
    const bars = Array.from({ length: 80 }, (_, i) => ({ time: i, open: 100, high: 101, low: 99, close: 100 }));
    bars[70] = { time: 70, open: 100, high: 120, low: 80, close: 100 };
    ok(cl.fibonacciLevels(bars).available === false, 'a high and low on one flat bar give no direction');
    bars[70] = { time: 70, open: 90, high: 120, low: 80, close: 110 };
    ok(cl.fibonacciLevels(bars).available === true, 'a high and low on one rising bar read as an up move');
  });
}
