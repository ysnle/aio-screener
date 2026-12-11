// 기술적 분석 verdicts: the line a close last crossed (attempt, acceptance, failure, support turned resistance, false
// break), the five US indexes against their prior swing highs and lows, the index card's three lines (자리 → 확인 → 무효)
// from the slot's own function, the oversold bounce, the follow-through under distribution and the leaders after it, the crash-day event
// table's non-overlapping cases, and the one fact table the life cycle, the checklist and the style lenses read.
// Facts in, fixed state word out.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export default async function run({ load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(msg); };
  const { boundaryState, crossConfirmation, bounceRead, crashDayEvents, INDEX_READ_RULES } = await load('src/domain/technical/index-read.js');
  const { barsChartReading } = await load('src/domain/technical/market-charts.js');
  const { analyzeChart } = await load('src/domain/technical/chart-analysis.js');
  const { leaderConfirmation } = await load('src/domain/market/regime/rally-attempt.js');
  const { setupFacts, setupLifecycle, breakoutChecklist } = await load('src/domain/technical/setup-coach.js');
  const { strategyLenses } = await load('src/domain/technical/chart-strategies.js');
  const { resolveMarketCalendarSession } = await load('src/domain/market/session/market-calendar.js');

  // 1. The line: a resistance at 100 over a 10-session window.
  const flat = Array(12).fill(98);
  const state = (tail) => boundaryState([...flat, ...tail], 100)?.state ?? null;
  ok(state([101, 102]) === 'attempt', `a close over a resistance with no pullback is a breakout attempt: ${state([101, 102])}`);
  ok(state([101, 103, 102]) === 'accepted', 'a down close that stays over the line accepts the breakout');
  ok(state([101, 103, 99]) === 'failed', 'a close back under the line after crossing it is a failed breakout');
  ok(![[101, 102, 101.5, 104], [101, 100.5, 102]].some((tail) => state(tail) === 'failed'), 'a series that never closed back under the line is never a failed breakout');
  const high = Array(12).fill(103);
  const support = (tail) => boundaryState([...high, ...tail], 100)?.state ?? null;
  ok(support([99, 97, 98]) === 'flipped', 'a rebound that stays under a broken support turns it into resistance');
  ok(support([99, 101]) === 'false-break', 'a close back over a broken support is a false break');
  ok(support([99, 98]) === 'breakdown', 'a support crossed down with no rebound yet is a breakdown');
  ok(state(Array(5).fill(99)) === null, 'no crossing, no state');

  // 2. Cross confirmation on five indexes: only one past its prior swing high is a divergence, not a confirmation.
  const days = [];
  for (let t = Date.parse('2026-01-05T12:00:00Z'); days.length < 120; t += 86400000) {
    const date = new Date(t).toISOString().slice(0, 10);
    if (resolveMarketCalendarSession({ market: 'US', date }).status === 'open') days.push(date);
  }
  // A wave with a swing high at session 90 (value 110) and a swing low at session 100 (value 95); the last close is set.
  const wave = (last) => days.map((_, i) => (i === days.length - 1 ? last : i === 90 ? 110 : i === 100 ? 95 : 100 + (i % 2)));
  const historyOf = (lasts) => days.map((date, i) => Object.fromEntries([['date', date], ...Object.entries(lasts).map(([field, last]) => [field, wave(last)[i]])]));
  const fields = ['spx', 'ndx', 'dow', 'rut', 'rsp'];
  const split = crossConfirmation(historyOf(Object.fromEntries(fields.map((field) => [field, field === 'ndx' ? 112 : 100]))));
  ok(split?.state === 'split' && split.above.length === 1, `one index over its prior swing high is 미확인 괴리: ${split?.state} ${split?.above}`);
  const all = crossConfirmation(historyOf(Object.fromEntries(fields.map((field) => [field, 112]))));
  ok(all?.state === 'up' && all.word === '상승 확인', `all five over their prior swing highs confirm: ${all?.state}`);
  const down = crossConfirmation(historyOf(Object.fromEntries(fields.map((field) => [field, 90]))));
  ok(down?.state === 'down' && down.rows.filter((row) => row.weakest).length === 1, 'all under their prior swing lows confirm a decline, one row marked weakest');

  // 3. The index card reads the slot's function: one extension multiple and one stage for the same bars.
  const bars = Array.from({ length: 320 }, (_, i) => {
    const close = 100 + i * 0.2 + Math.sin(i / 5) * 2;
    return { time: new Date(Date.parse('2025-06-02T12:00:00Z') + i * 86400000).toISOString().slice(0, 10), open: close - 0.3, high: close + 1, low: close - 1, close, volume: 1e6 + (i % 7) * 1e5 };
  });
  const card = barsChartReading({ bars, field: 'spx', label: 'S&P 500', symbol: 'SPY', history: [] });
  const slot = analyzeChart(bars);
  ok(card?.extension === slot.adrFrom50 && card.stage?.stage === slot.weinstein?.stage, `the card and the slot say one extension and one stage: ${card?.extension} / ${slot.adrFrom50}`);
  const lineOf = (reading, key) => reading?.lines?.find((line) => line.key === key) || null;
  const rowOf = (reading, key, label) => lineOf(reading, key)?.rows.find(([name]) => name === label)?.[1] ?? null;
  ok(card.lines.map((line) => line.key).join() === 'place,confirm,invalid', `v60.71 the card reads in three lines, 자리 → 확인 → 무효: ${card.lines.map((line) => line.key)}`);
  ok(rowOf(card, 'place', '50일선 대비 변동폭 배수') && rowOf(card, 'confirm', '30주 단계') && lineOf(card, 'invalid')?.head && !lineOf(card, 'invalid').rows.some(([label]) => label !== '기준'),
    'v60.71 the extension is a note of 자리, the stage a row of 확인, and the lower price the one 무효 head');
  ok(lineOf(card, 'place').head === (card.boundary?.word || card.trendWord) && (!card.boundary || rowOf(card, 'place', '이동평균') === card.trendWord), 'v60.71 the boundary state is the 자리 head word and the trend word its note');
  ok(!card.numbers.some(([label]) => /스윙|약화 가격/.test(label)) && card.numbers.some(([label]) => label === '위 확인 가격'), 'v60.71 the raw table does not repeat the levels the lines name; the upper price stays raw');
  const closesCard = barsChartReading({ bars: bars.map(({ time, close }) => ({ time, close })), field: 'kospi', label: '코스피', positionOnly: true, history: [] });
  ok(!closesCard.support || /스윙 저점/.test(rowOf(closesCard, 'invalid', '기준')), 'v60.71 a closes-only card names its nearest swing low as the 무효 price');

  // 4. An oversold bounce: a big up day under a falling 10-day line on less volume.
  const falling = Array.from({ length: 20 }, (_, i) => ({ time: `d${i}`, close: 100 - i * 1.5, volume: 2e6 }));
  const bounce = (volume) => bounceRead([...falling, { time: 'd20', close: falling.at(-1).close * 1.03, volume }]);
  ok(bounce(1e6)?.state === 'oversold', `a 3% day under a falling 10-day line on lighter volume is 과매도 반등: ${bounce(1e6)?.state}`);
  ok(bounce(3e6)?.state === 'pending', 'the same day on heavier volume is not an oversold bounce');
  ok(bounceRead([...falling, { time: 'd20', close: falling.at(-1).close * 1.005, volume: 1e6 }]) === null, 'a small up day is no bounce reading');

  // 5. A follow-through under distribution: the Nasdaq card tags it; without heavy distribution it does not.
  const sessions = bars.map((bar) => bar.time);
  const rallyRows = (confirmed) => sessions.map((date, i) => {
    const k = i - (sessions.length - 8);
    if (k < 0) return { date, rallyPhase: 0 };
    return { date, nasdaq: 100 + k, rallyPhase: confirmed && k >= 5 ? 2 : 1, rallyDay: k, followThroughDay: confirmed && k === 5 ? 1 : 0 };
  });
  const heavyBars = bars.map((bar, i) => (i < bars.length - 25 ? bar : { ...bar, close: bars[bars.length - 26].close * (1 - 0.003 * (i - bars.length + 26)) * (i % 2 ? 1.001 : 1), volume: 1e6 * (1 + (i - bars.length + 26) * 0.05) }));
  const tagged = barsChartReading({ bars: heavyBars, field: 'ndx', label: '나스닥100', symbol: 'QQQ', history: rallyRows(true) });
  const ftdRow = (reading) => lineOf(reading, 'confirm')?.rows.find(([name]) => /^FTD \(/.test(name))?.[1] || '';
  ok(tagged.volume?.heavy === true && /분배 우세 중 FTD/.test(ftdRow(tagged)) && !('tags' in tagged), `v60.71 a follow-through with distribution days at the warning line says 분배 우세 중 FTD on its 확인 row, not as a tag: ${tagged.volume?.distribution?.count} ${ftdRow(tagged)}`);
  const noFtd = barsChartReading({ bars: heavyBars, field: 'ndx', label: '나스닥100', symbol: 'QQQ', history: rallyRows(false) });
  ok(!/분배 우세 중 FTD/.test(ftdRow(noFtd)), 'without a follow-through there is no follow-through note');

  // 6. Leaders after a follow-through: counted from per-session columns; missing columns are not zero.
  const rally = { phase: 'confirmed', ftdDate: '2026-11-10', since: 3 };
  const rowsWith = (values) => ['2026-11-10', '2026-11-11', '2026-11-12', '2026-11-13'].map((date, i) => ({ date, rallyPhase: 2, ...(values ? { setupBreakouts: values[i], setupBreakoutsFailed: 0 } : {}) }));
  ok(leaderConfirmation({ phase: 'attempt' }, { history: rowsWith([1, 1, 1, 1]) }) === null, 'no follow-through, no leader reading');
  ok(leaderConfirmation(rally, { history: rowsWith(null) })?.state === 'waiting', 'without the per-session columns the state waits, never counts zero');
  ok(leaderConfirmation(rally, { history: rowsWith([0, 0, 0, 0]) })?.state === 'pending', 'no breakout yet inside the window is pending');
  ok(leaderConfirmation({ ...rally, since: 20 }, { history: rowsWith([0, 0, 0, 0]) })?.state === 'weak', 'no breakout once the window has passed is a weak follow-through');
  ok(leaderConfirmation(rally, { history: rowsWith([0, 2, 0, 1]) })?.breakouts === 3, 'breakouts are summed per session since the follow-through');

  // 7. Crash days: cases at least the 60-session window apart; under ten complete cases only the count.
  const closes = [];
  for (let i = 0; i < 300; i += 1) closes.push(100);
  closes.push(88); for (let i = 0; i < 29; i += 1) closes.push(89); closes.push(84); for (let i = 0; i < 70; i += 1) closes.push(85);
  const crash = crashDayEvents(closes.map((value, i) => ({ date: `s${i}`, value })));
  ok(crash.count === 1 && crash.cases[0].date === 's300', `two crash days 30 sessions apart are one non-overlapping case: ${crash.count}`);
  ok(crash.summary === null && crash.cases[0].reBreak === true, 'under ten complete cases the table has no shares; the case records its re-break');
  ok(INDEX_READ_RULES.crash.horizon === 60 && INDEX_READ_RULES.crash.dropPct === 5, 'the event rule is the post\'s -5% day and 60-session window');

  // 8. One fact table: the checklist, the style lens and the life cycle read the same drying and pivot facts.
  const analysis = { ...slot, dryUp: 0.79 };
  const facts = setupFacts(analysis);
  const checklist = breakoutChecklist(analysis, { facts });
  const lens = strategyLenses(analysis, null, { rsi: 50 })[0];
  ok(facts.dryUp.dry === true && checklist.items.find((item) => item.id === 'dryup').met === true && lens.conditions.find(([label]) => /마름/.test(label))[1] === true,
    'drying at 79% is one fact the checklist and the breakout lens both read as met');
  const pivotBars = [...Array(12).fill(98), 101, 103, 102].map((close, i) => ({ close }));
  const accepted = setupLifecycle({ available: true, state: 'none', brokeOut: true, pivot: 100, last: { close: 102 }, bars: pivotBars, breakoutIndex: null, vcp: { contractions: [], valid: true } },
    { ...setupFacts({ available: true, pivot: 100, vcp: { valid: true }, bars: pivotBars, templateChecks: [] }) });
  ok(accepted?.stage === 'follow' && accepted.boundary?.state === 'accepted', `a pullback held over the pivot is the follow-through stage, read off the same line state: ${accepted?.stage}`);

  // 9. One overextension rule (definitions.js overextension): 과열 at 4× for a stock and 6× for an index (source
  // 1996636957129281701), a band under the line that is not 기준선 부근, and every surface reading the same object.
  const { overextension } = await load('src/domain/technical/overextension.js');
  const { chartSubjectOf } = await load('src/domain/technical/chart-subject.js');
  const { extensionBand } = await load('src/domain/technical/bands.js');
  ok(overextension(4, { subject: 'stock' }).hot && !overextension(3.9).hot && overextension(4).word === '과열', 'v60.72 a stock is 과열 from 4× its daily range over the 50-day line');
  ok(!overextension(5, { subject: 'index' }).hot && overextension(5, { subject: 'index' }).word === '확장' && overextension(6, { subject: 'index' }).hot, 'v60.72 an index is 과열 from 6×; at 5× it is only 확장');
  ok(overextension(-3).state === 'below' && overextension(-3).word === '50일선 아래' && extensionBand(-3) === 'below' && overextension(null) === null,
    'v60.72 a close three ranges under the line is 50일선 아래, not 기준선 부근 (the index card said 부근)');
  ok(chartSubjectOf('SPY') === 'index' && chartSubjectOf('^GSPC') === 'index' && chartSubjectOf('NVDA') === 'stock', 'v60.72 the index funds and ^ tickers read the index line');
  const hotBars = Array.from({ length: 260 }, (_, i) => {
    const close = i < 230 ? 100 : 100 * 1.012 ** (i - 229);
    return { time: new Date(Date.parse('2025-06-02T12:00:00Z') + i * 86400000).toISOString().slice(0, 10), open: close * 0.997, high: close * 1.004, low: close * 0.996, close, volume: 1e6 };
  });
  const hotChart = analyzeChart(hotBars);
  const hotIndex = analyzeChart(hotBars, { subject: 'index' });
  ok(hotChart.overextension?.hot === true && hotChart.events.some((event) => event.kind === 'extended' && /^과열 \d/.test(event.text)),
    `v60.72 the chart's 과열 marker is the 50-day rule, not the 8-day EMA's own line: ${hotChart.overextension?.multiple} ${hotChart.events.filter((event) => event.kind === 'extended').map((event) => event.text)}`);
  ok(!hotChart.evidence.some(([label, value]) => label === '8일 EMA 대비 거리' && /과열/.test(value)), 'v60.72 the 8-day EMA row states the distance, not a second 과열');
  ok(hotIndex.overextension?.subject === 'index' && hotIndex.overextension.hotAt === 6, 'v60.72 the slot opened on an index fund reads the index line');
  const hotFacts = setupFacts(hotChart);
  ok(hotFacts.extension.extended === hotChart.overextension.hot && breakoutChecklist(hotChart, { facts: hotFacts }).items.find((item) => item.id === 'extension').met === false, 'v60.72 the checklist reads the same 과열');
  const hotCard = barsChartReading({ bars: hotBars, field: 'spx', label: 'S&P 500', symbol: 'SPY', history: [] });
  ok(hotCard.overextension?.subject === 'index' && rowOf(hotCard, 'place', '50일선 대비 변동폭 배수')?.includes(hotCard.overextension.word), `v60.72 the index card's 자리 note is the same word: ${rowOf(hotCard, 'place', '50일선 대비 변동폭 배수')}`);

  // 9b. The chart subject comes from the instrument table (chart-subject.js): a currency, commodity or coin is not a stock,
  // reads no setup, template, pivot or relative strength, and keeps the readings any price series has. Old code read
  // KRW=X, CL=F, GC=F and BTC-USD as stocks (isIndexSymbol knew only ^ tickers and five funds) and measured them
  // against the S&P 500.
  const { benchmarkFieldFor, chartReading, chartConclusion, STOCK_PATTERN_EVIDENCE } = await load('src/domain/technical/chart-analysis.js');
  const kinds = { 'KRW=X': 'fx', 'CL=F': 'commodity', 'GC=F': 'commodity', 'BTC-USD': 'crypto', '^TNX': 'rate', '^VIX': 'index', '^GSPC': 'index', NVDA: 'stock', GOLD: 'stock', WTI: 'stock' };
  const wrongKinds = Object.entries(kinds).filter(([sym, kind]) => chartSubjectOf(sym) !== kind).map(([sym]) => `${sym}=${chartSubjectOf(sym)}`);
  ok(!wrongKinds.length, `B1 the chart subject is the instrument table's kind by symbol (GOLD, WTI stay listed companies): ${wrongKinds}`);
  ok(['KRW=X', 'CL=F', 'GC=F', 'BTC-USD'].every((sym) => benchmarkFieldFor(sym) === null) && benchmarkFieldFor('NVDA') === 'spx' && benchmarkFieldFor('^IXIC') === 'spx',
    'B1 a currency, commodity or coin is not measured against the S&P 500; a stock and an index still are');
  const stockWords = /셋업|피벗|템플릿|돌파|종목|변동성 수축|상대강도/;
  for (const sym of ['KRW=X', 'CL=F', 'GC=F', 'BTC-USD']) {
    const read = analyzeChart(bars, { subject: chartSubjectOf(sym) });
    const reading = chartReading(read);
    const said = [read.stateLabel, reading.headline, reading.state, reading.why, reading.flip].filter(Boolean).join(' / ');
    const leaked = read.evidence.filter(([label]) => STOCK_PATTERN_EVIDENCE.includes(label) || /상대강도|대비 6개월/.test(label)).map(([label]) => label);
    ok(read.available && !leaked.length && !read.templateChecks.length && read.templatePass === null && read.pivot == null && ['downtrend', 'none'].includes(read.state),
      `B1 ${sym} reads no setup, template, pivot or relative strength: ${read.state} ${leaked}`);
    ok(!stockWords.test(said) && /추세/.test(read.stateLabel) && /^지금은 /.test(reading.headline), `B1 ${sym}'s reading has no stock words: ${said}`);
    ok(['일봉 이동평균', '주봉 추세 (10·30주)', '50일선 대비 일평균 변동폭 배수', `${read.rangeLabel} 장중 고점 대비`].every((label) => read.evidence.some(([name]) => name === label)),
      `B1 ${sym} keeps the trend, moving-average, distance and range rows`);
  }
  ok(overextension(6, { subject: 'fx' }).hot && !overextension(5, { subject: 'commodity' }).hot && overextension(6, { subject: 'crypto' }).hotAt === 6,
    'B1 a currency, commodity or coin reads the index 과열 line (6×), not the stock line (4×)');
  const fxHot = analyzeChart(hotBars, { subject: 'fx' });
  ok(!fxHot.evidence.some(([, value]) => /종목 \d배 이상/.test(value)), `B1 a currency's 과열 note names no 종목: ${fxHot.evidence.find(([label]) => label.startsWith('50일선 대비'))?.[1]}`);
  // B2. An index is not a stock either (subjectReads): no template, contractions, pivot, setup state or past-signal row;
  // it keeps trend, averages, distance, range and stage. Strength against the S&P 500 stays for another index (^IXIC)
  // and is gone for the S&P 500 itself (^GSPC, SPY), where it compared the index with itself. Old code read ^GSPC, ^IXIC
  // and SPY with the stock's template, VCP, pivot and setup words on the chart screen while the chat dropped them.
  const { subjectReads } = await load('src/domain/technical/chart-subject.js');
  const { chartLevelMap } = await load('src/domain/technical/chart-coach-read.js');
  const { PATTERN_LEVEL_KINDS } = await load('src/domain/technical/price-levels.js');
  const { technicalBlock } = await load('src/ai/context/technical-lines.js');
  const benchHistory = bars.map((bar, i) => ({ date: bar.time, spx: 100 + i * 0.1 }));
  const benchFor = (sym) => (benchmarkFieldFor(sym) ? benchHistory.map((row) => ({ date: row.date, value: row.spx })) : []);
  const readOf = (sym) => analyzeChart(bars, { subject: chartSubjectOf(sym), benchmark: benchFor(sym), benchmarkLabel: 'S&P 500' });
  const stockRead = readOf('NVDA');
  ok(subjectReads('stock').setup && !subjectReads('index').setup && subjectReads('index').relative && !subjectReads('fx').relative, 'B2 one predicate: only a stock takes the setup readings; an index keeps relative strength, a price series does not');
  ok(['^GSPC', 'SPY', '^VIX', '^KS11'].every((sym) => benchmarkFieldFor(sym) === null) && benchmarkFieldFor('^IXIC') === 'spx' && benchmarkFieldFor('QQQ') === 'spx', 'B2 the S&P 500 and its fund are not measured against themselves; the Nasdaq is');
  const indexWords = /셋업|피벗|템플릿|돌파|종목|변동성 수축|VCP/;
  for (const sym of ['^GSPC', '^IXIC', 'SPY']) {
    const read = readOf(sym);
    const reading = chartReading(read);
    const said = [read.stateLabel, reading.headline, reading.state, reading.why, reading.flip].filter(Boolean).join(' / ');
    const rows = read.evidence.map(([label]) => label);
    const leaked = rows.filter((label) => STOCK_PATTERN_EVIDENCE.includes(label));
    const levelKinds = chartLevelMap(read).above.concat(chartLevelMap(read).below).flatMap((level) => level.kinds).filter((kind) => PATTERN_LEVEL_KINDS.includes(kind));
    ok(read.subject === 'index' && read.available && !leaked.length && !read.templateChecks.length && read.templatePass === null && read.pivot == null && !read.vcp.contractions.length && ['downtrend', 'none'].includes(read.state) && !levelKinds.length,
      `B2 ${sym} reads no template, contractions, pivot or pattern level: ${read.state} ${leaked} ${levelKinds}`);
    ok(!indexWords.test(said) && /추세/.test(read.stateLabel) && /^지금은 /.test(reading.headline) && reading.state === null, `B2 ${sym}'s reading has no stock words: ${said}`);
    ok(['일봉 이동평균', '주봉 추세 (10·30주)', 'Weinstein 단계 (30주선)', '50일선 대비 일평균 변동폭 배수', `${read.rangeLabel} 장중 고점 대비`].every((label) => rows.includes(label)),
      `B2 ${sym} keeps the trend, moving-average, stage, distance and range rows`);
    const flippedUp = chartConclusion({ ...read, state: 'none', longTrendUp: true }), flippedFlat = chartConclusion({ ...read, state: 'none', longTrendUp: false });
    ok(flippedUp !== flippedFlat && chartConclusion({ ...read, state: 'none', longTrendUp: true, templatePass: 0 }) === flippedUp, `B2 ${sym}'s trend head reads the line order, not a template count`);
    const strength = rows.filter((label) => /상대강도|대비 6개월/.test(label));
    if (sym === '^IXIC') {
      ok(strength.join() === 'S&P 500 대비 6개월,상대강도선 (지수 ÷ S&P 500)' && read.rs != null && /S&P 500보다/.test(reading.why) && /\(지수 /.test(read.evidence.find(([label]) => label === 'S&P 500 대비 6개월')[1]),
        `B2 the Nasdaq keeps its six-month gap and strength line against the S&P 500, named as an index: ${strength} / ${reading.why}`);
    } else ok(!strength.length && read.rs == null && !/S&P 500보다/.test(reading.why), `B2 ${sym} is not measured against itself: ${strength}`);
  }
  // The chat says the same: an index fund is read like the index (trend, no setup lines), the Nasdaq carries the same
  // strength rows the screen shows.
  const spyChat = technicalBlock({ symbol: 'SPY', bars, history: benchHistory, setup: true });
  const ixicChat = technicalBlock({ symbol: '^IXIC', bars, history: benchHistory, setup: false });
  ok(spyChat.includes('추세 읽기') && !/셋업 읽기|돌파 전 점검표|미너비니|변동성 수축|피벗|S&P 500 대비 6개월/.test(spyChat), `B2 the chat reads SPY as an index: ${spyChat.split('\n').slice(1, 4).join(' / ')}`);
  ok(ixicChat.includes('S&P 500 대비 6개월') && ixicChat.includes('상대강도선 (지수 ÷ S&P 500)') && !/미너비니|변동성 수축|피벗/.test(ixicChat), 'B2 the chat carries the Nasdaq strength rows the screen shows');
  // Control: a stock is unchanged.
  ok(stockRead.subject === 'stock' && stockRead.templateChecks.length === 8 && stockRead.templatePass != null && STOCK_PATTERN_EVIDENCE.filter((label) => label !== '마지막 수축 저점' || stockRead.vcp.contractions.length).every((label) => stockRead.evidence.some(([name]) => name === label))
    && stockRead.evidence.some(([label]) => label === '상대강도선 (종목 ÷ 지수)') && /\(종목 /.test(stockRead.evidence.find(([label]) => label === 'S&P 500 대비 6개월')[1]) && !/추세$/.test(stockRead.stateLabel),
    `B2 a stock keeps its template, pattern rows, strength rows and setup state word: ${stockRead.stateLabel}`);
  const stockFlip = (patch) => chartConclusion({ ...stockRead, state: 'none', ...patch });
  ok(stockFlip({ templatePass: 0 }) !== stockFlip({ templatePass: 8 }) && stockFlip({ templatePass: 8, longTrendUp: false }) === stockFlip({ templatePass: 8, longTrendUp: true }), 'B2 a stock\'s trend head still reads the template');
  // The 측정 이동폭 target method is a stock-pattern read: the rendered level section lists it for a stock only.
  const { createFakeDocument } = await load('scripts/lib/fake-dom.mjs');
  const { priceLevelSection } = await load('src/ui/components/stock-chart-coach.js');
  const methodTitles = (sym) => {
    const doc = createFakeDocument();
    const section = priceLevelSection(doc, doc.body, sym, chartLevelMap(readOf(sym)), 'USD', null, () => null);
    const titles = [];
    const walk = (node) => { if (node.tagName === 'H4') titles.push(node.textContent); (node.children || []).forEach(walk); };
    walk(section);
    return titles;
  };
  const measured = (sym) => methodTitles(sym).some((title) => title.startsWith('측정 이동폭'));
  ok(measured('NVDA') && !['^GSPC', 'SPY', 'KRW=X', 'BTC-USD', '^TNX'].some(measured),
    `B2 the measured-move target shows for a stock only: ${['NVDA', '^GSPC', 'KRW=X'].map((sym) => `${sym} ${methodTitles(sym).join('|')}`).join(' / ')}`);

  // 10. Weekly and monthly chart bars: the open period is drawn, not read (P2777's class beyond weeklyCloses).
  const { completedPeriodBars } = await load('src/data/chart-period-bars.js');
  const ny = { meta: { exchangeTimezoneName: 'America/New_York' } };
  const weeks = [{ time: '2026-11-16', close: 1 }, { time: '2026-11-23', close: 2 }];
  const at = (iso) => Date.parse(iso);
  ok(completedPeriodBars(weeks, ny, '1wk', at('2026-11-25T18:00:00Z')).length === 1, 'v60.72 a week still open on Wednesday is left out of the weekly reading');
  ok(completedPeriodBars(weeks, ny, '1wk', at('2026-11-27T17:00:00Z')).length === 1 && completedPeriodBars(weeks, ny, '1wk', at('2026-11-27T22:00:00Z')).length === 2, 'v60.72 the week counts once its Friday session has closed');
  ok(completedPeriodBars(weeks, ny, '1wk', at('2026-11-28T15:00:00Z')).length === 2 && completedPeriodBars(weeks, ny, '1d', at('2026-11-25T18:00:00Z')) === weeks, 'v60.72 a finished week stays; other intervals pass through');
  ok(completedPeriodBars([{ time: '2026-10-01', close: 1 }, { time: '2026-11-01', close: 2 }], ny, '1mo', at('2026-11-25T18:00:00Z')).length === 1, 'v60.72 the month in progress is left out of the monthly reading');

  // 11. 돌파 대기 거래량: the column and the "평소보다 많아" count read the last session's volume over its 20-session mean
  // (rvol20); the base's later-half/earlier-half ratio (vcpVolumeRatio) only drives the drying check.
  const { rowSetup } = await load('src/domain/technical/setup-board.js');
  const { SETUP_BOARD_WORDS } = await load('src/domain/content/setup-board-words.js');
  const setupRow = rowSetup({ sym: 'VOL', pctSma50: 5, pctSma150: 10, pctSma200: 15, sma200Rise21Pct: 2, pctFrom52wLow: 60, pctFrom52wHigh: -5, ret6m: 20, rsBenchmarkRet6m: 5,
    currency: 'USD', lastVolume: 1000, dollarVolume: 97000, vcpPivot: 100, vcpDepths: [20, 10, 6], vcpVolumeRatio: 0.9, rvol20: 1.4 });
  ok(setupRow.volumeRatio === 1.4 && setupRow.baseVolumeRatio === 0.9 && setupRow.reasons.includes('volumeNotDry'),
    `v61 the setup volume is the last day's relative volume, the base ratio stays the drying check: ${JSON.stringify([setupRow.volumeRatio, setupRow.baseVolumeRatio, setupRow.reasons])}`);
  ok(/20일 평균/.test(SETUP_BOARD_WORDS.volume), `v61 the setup volume column names its basis: ${SETUP_BOARD_WORDS.volume}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  await run({ root, load: (rel) => import(pathToFileURL(path.join(root, rel)).href), fail: (msg) => { throw new Error(msg); } });
  console.log('unit-cases technical: PASS');
}
