// One window per block, each leg on its own market (v60.85). A block dated "11/20 종가 → 11/30 종가" read its HY leg on the
// axis's five observations (3.52 → 3.68%, +16bp; the window was 3.76 → 3.68%, -8bp), cut KRX fields at the US date (코스피
// +7.2% beside the 한국 tab's +5.6% to 12/1), counted 90 history rows (weekends included) for the gold peak, printed a
// retest older than the rebound's low, headed this week's items "다음 주", dated the FOMC by its ET day on two screens and
// in KST on 브리핑, rounded a close under its 10-month average onto it, and listed an 11/27 FRED spread among 11/30 movers.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export default async function run({ load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(msg); };
  const { resolveMarketCalendarSession } = await load('src/domain/market/session/market-calendar.js');
  const { fieldWindowChange } = await load('src/domain/market/session/market-windows.js');
  const { windowPeak } = await load('src/domain/market/session/window-peak.js');
  const { buildMarketStory, weekWordOf, weekAhead } = await load('src/domain/market/story/market-story.js');
  const { koreaMoveRecord } = await load('src/domain/briefing/market-read.js');
  const krIndexMoveRecord = (rows, field, { now }) => koreaMoveRecord(rows, { now, field }); // one record owner (v60.85)
  // The briefing read through the shared interpretation (ci-interpretation-boundary-check), not a second assembly.
  const { interpretationFromArtifacts } = await load('scripts/lib/market-interpretation-inputs.mjs');
  const { movesLine, movesStripItems } = await load('src/ui/components/briefing-read.js');
  const { eventWhen, buildBriefingSchedule } = await load('src/domain/briefing/schedule.js');
  const { dayOnlyOf } = await load('src/domain/briefing/scheduled-events.js');
  const { reboundTrackOf } = await load('src/domain/market/story/rebound-track.js');
  const { exitReturnRules } = await load('src/domain/market/regime/rally-stages.js');
  const { buildDayAccount } = await load('src/domain/briefing/day-account.js');
  const { buildAssetPerformance } = await load('src/ui/components/macro-board.js');

  const open = (market, date) => resolveMarketCalendarSession({ market, date }).status === 'open';
  const days = [];
  for (let t = Date.parse('2026-04-01T12:00:00Z'); t <= Date.parse('2026-12-01T12:00:00Z'); t += 86400000) days.push(new Date(t).toISOString().slice(0, 10));
  const us = days.filter((date) => date <= '2026-11-30' && open('US', date));
  const kr = days.filter((date) => open('KR', date));
  const nowMs = Date.parse('2026-12-01T09:00:00Z'); // KRX 12/1 closed, the last US close is 11/30
  // Every calendar day is a row (weekend rows carry nothing new); US fields on US sessions, KRX fields on KRX sessions.
  const gold = (i) => (i === us.length - 110 ? 200 : 100 + (i % 7)); // the six-month peak 110 sessions back, outside 90 rows
  const history = days.map((date) => {
    const row = { date };
    const i = us.indexOf(date);
    if (i >= 0) Object.assign(row, { spx: 6000 + i, ndx: 20000 + 3 * i, rsp: 180 + i / 100, soxx: 200 + i / 10, vix: 20, fg: 50, dxy: 100, usdkrw: 1300 + i, tnx: 4, gold: gold(i), wti: 70 });
    const k = kr.indexOf(date);
    if (k >= 0) Object.assign(row, { kospi: 3000 + 10 * k + (k % 3) * 7, kosdaq: 900 + 2 * k });
    return row;
  });
  const hyObs = [['2026-11-17', 3.4], ['2026-11-18', 3.47], ['2026-11-19', 3.52], ['2026-11-20', 3.76], ['2026-11-23', 3.63], ['2026-11-24', 3.72], ['2026-11-25', 3.77], ['2026-11-26', 3.77], ['2026-11-27', 3.68]];
  const macroHistory = { series: { hyOas: { observations: hyObs } } };
  const story = buildMarketStory({ history, macroHistory, nowMs });
  ok(story.available && story.start === '2026-11-20' && story.asOf === '2026-11-30', `v60.85 the fixture story spans 11/20 → 11/30: ${story.start} → ${story.asOf}`);

  // Items 1: the credit leg is the story's window, dated by its own last observation.
  const credit = story.checks.find((row) => row.id === 'credit')?.value || '';
  // Round 8: the window's name is lag-window.js's — "이야기 구간(11/20 → 11/27)", never "5거래일" (that name is the axis's
  // five observations, 11/19 → 11/27 +16bp). v61.02: owner text counts the spread in bp (credit-units.js), both ends.
  ok(credit.includes('이야기 구간(11/20 → 11/27) 376bp → 368bp (-8bp)') && !/5거래일/.test(credit), `v60.85 the story's HY leg is 11/20 → 11/27 (-8bp) with its own end date, not the axis's five observations: ${credit}`);
  // Item 2: KRX legs end at their own KRX close, and the 한국 tab reads the same window.
  const kospi = story.moves.kospi;
  const tab = krIndexMoveRecord(history, 'kospi', { now: nowMs });
  ok(kospi?.toDate === '2026-12-01' && tab?.date === '2026-12-01' && Math.abs(kospi.pct - tab.d5) < 1e-9, `v60.85 the story's 코스피 leg and the 한국 tab read one five-KRX-session window to 12/1: ${kospi?.pct} vs ${tab?.d5}`);
  ok(Math.abs(story.moves.kosdaq.pct - krIndexMoveRecord(history, 'kosdaq', { now: nowMs }).d5) < 1e-9, 'v60.85 the story\'s 코스닥 leg is the 한국 tab\'s 5거래일');
  const korea = story.checks.find((row) => row.id === 'korea')?.value || '';
  ok(/코스피 12\/1까지 /.test(korea) && /코스닥 12\/1까지 /.test(korea) && !/원\/달러 \d/.test(korea.replace(/원\/달러 [+-]/, '')), `v60.85 KRX legs print their own end date; the won (US sessions) does not: ${korea}`);
  ok(story.bars.find((bar) => bar.id === 'kospi')?.asOf === '2026-12-01' && story.bars.find((bar) => bar.id === 'spx')?.asOf === '2026-11-30', 'v60.85 each bar carries its own end date');
  ok(fieldWindowChange(history, 'spx', 5, { through: '2026-11-30', nowMs }).to.date === '2026-11-30' && fieldWindowChange(history, 'kospi', 5, { through: '2026-11-30', nowMs }).to.date === '2026-12-01',
    'v60.85 fieldWindowChange ends a US field at the block\'s US close and a KRX field at its own KRX close');
  // 금리와 환율 › 자산군 성과: the KOSPI row is its own KRX close, not the US basis.
  const assetKospi = buildAssetPerformance(history, '2026-11-30', nowMs).rows.find((row) => row.field === 'kospi');
  ok(assetKospi?.last?.date === '2026-12-01', `v60.85 자산군 성과's 코스피 row ends at its own KRX close: ${assetKospi?.last?.date}`);

  // Item 3: the briefing's KRX stat is dated by its own session, and every place the move is named carries that date.
  const read = interpretationFromArtifacts({ history, nowMs }).marketRead;
  const kospiMove = (read.moves || []).find((row) => row.label === '코스피');
  const kHist = history.filter((row) => row.kospi != null);
  const d1 = (kHist.at(-1).kospi / kHist.at(-2).kospi - 1) * 100;
  ok(kospiMove?.asOf === '2026-12-01' && Math.abs(kospiMove.d1 - d1) < 1e-9, `v60.85 the briefing 코스피 move is the 12/1 session with its own date: ${JSON.stringify(kospiMove)}`);
  const strip = movesStripItems([{ label: 'S&P 500', unit: '%', asOf: '2026-11-30', d1: 0.6 }, { label: '코스피', unit: '%', asOf: '2026-12-01', d1: 1.2 }]);
  ok(strip[1].label === '코스피(12/1)' && /코스피\(12\/1\) \+1\.2%/.test(movesLine([{ label: 'S&P 500', unit: '%', asOf: '2026-11-30', d1: 0.6 }, { label: '코스피', unit: '%', asOf: '2026-12-01', d1: 1.2 }])),
    `v60.85 the 섹터와 자산 strip names a row closed on another day with that day, as its sentence does: ${JSON.stringify(strip)}`);

  // Item 4: one six-month peak reader on sessions; the story names the window.
  const peak = windowPeak(history, 'gold', 126, { through: '2026-11-30' });
  ok(peak?.value === 200 && peak.date === us[us.length - 110], `v60.85 the gold peak is the highest of the last 126 US sessions: ${JSON.stringify(peak)}`);
  const goldRow = story.checks.find((row) => row.id === 'gold')?.value || '';
  ok(goldRow.includes('6개월 고점(') && goldRow.includes(`${Number(peak.date.slice(5, 7))}/${Number(peak.date.slice(8, 10))}`), `v60.85 the story's gold row reads the six-month peak and says the window: ${goldRow}`);

  // Item 5: a retest before the rebound's low is not this rebound's.
  const vs = []; // 70 flat sessions, a 90 low with a VIX spike, a 89 retest (unconfirmed), then a deeper 85 low and a rebound
  const path5 = [...Array(70).fill(100), 90, 93, 95, 95, 95, 95, 95, 89, 88, 85, 88, 90, 92];
  const vix5 = path5.map((value, i) => (i === 70 ? 30 : i === 77 ? 25 : 20));
  path5.forEach((value, i) => vs.push({ date: us[us.length - path5.length + i], spx: value, ndx: value * 10, vix: vix5[i] }));
  const lowAt = vs[79];
  const track = (low) => reboundTrackOf({ history: vs, rows: { ndx: { label: '나스닥 100' } }, rebound: { low, state: 'attempt', word: '반등 시도', checks: { said: [] } }, asOf: vs.at(-1).date, indexes: [{ id: 'ndx', label: '나스닥 100' }] });
  ok(track({ date: lowAt.date, value: lowAt.ndx })?.retest === null, 'v60.85 a retest dated before the rebound\'s low is not printed under its tracker');
  ok(track({ date: vs[76].date, value: vs[76].ndx })?.retest?.date === vs[77].date, 'v60.85 a retest on or after the rebound\'s low is printed');

  // Item 6: the list's heading follows its items' week (KST, Monday-first).
  const tue = Date.parse('2026-12-01T03:00:00Z');
  ok(weekWordOf([{ kind: 'event', date: '2026-12-01' }, { kind: 'event', date: '2026-12-03', day: '2026-12-04' }], tue) === '이번 주', 'v60.85 a Tuesday list of this week\'s items is 이번 주');
  ok(weekWordOf([{ kind: 'macro', date: '2026-12-09', day: '2026-12-10' }], tue) === '다음 주', 'v60.85 a list of next week\'s items is 다음 주');
  ok(weekWordOf([{ kind: 'event', date: '2026-12-03' }, { kind: 'macro', date: '2026-12-09', day: '2026-12-10' }], tue) === '이번 주·다음 주', 'v60.85 a list over both weeks says both');

  // Item 7: one event dating — KST date and time for a timed event, the US day for a day-only one, the same on every screen.
  ok(eventWhen({ atMs: Date.parse('2026-12-09T19:00:00Z') }).label === '12/10(목) 04:00 KST', 'v60.85 a timed event prints its KST day and time');
  const registryWhen = (event) => eventWhen({ atMs: Date.parse(event.atKst), dayOnly: dayOnlyOf(event) }).label;
  ok(registryWhen({ atKst: '2026-12-04T00:00:00+09:00', marketDate: '2026-12-03' }) === '12/4(금) 00:00 KST', 'v60.85 a timed registry event prints in KST, not its US day');
  ok(registryWhen({ atKst: '2026-12-01T23:30:00+09:00', clock: 'unknown', marketDate: '2026-12-01' }) === '12/1(화) 미국 시간, 시각 미정', 'v60.85 a day-only registry event stays its US day');
  // 시장 상태's list and 브리핑's schedule print each registered event the same.
  const at = Date.parse('2026-11-30T12:00:00Z');
  const listed = weekAhead({ story: { concentration: { kind: 'flat' }, moves: {} }, nowMs: at }).filter((item) => item.kind === 'event');
  const scheduled = buildBriefingSchedule({ fomcDecisions: [], nowMs: at, days: 7 }).filter((row) => row.eventKind === 'hearing');
  ok(listed.length && listed.every((item) => scheduled.some((row) => row.when === item.when)), `v60.85 a registered event reads the same on 시장 상태 and 브리핑: ${listed.map((item) => item.when)} vs ${scheduled.map((row) => row.when)}`);
  const fomc = { id: 'us-fed-rate', name: 'FOMC 금리 결정', date: '2026-12-09' };
  const week = buildMarketStory({ history, macroHistory, nowMs: Date.parse('2026-12-03T03:00:00Z'), events: [fomc] }).week.find((item) => item.fed);
  const briefing = buildBriefingSchedule({ releases: { 'us-fed-rate': { nextRelease: '2026-12-09' } }, nowMs: Date.parse('2026-12-03T03:00:00Z'), days: 10 }).find((row) => row.kind === 'macro');
  ok(week && briefing && week.when === briefing.when && week.when === '12/10(목) 04:00 KST', `v60.85 시장 상태·오늘 and 브리핑 date the FOMC the same: ${week?.when} vs ${briefing?.when}`);

  // Item 8: a close and its average that round to one number print with the digits that keep their order.
  const year = [];
  for (let t = Date.parse('2025-12-01T12:00:00Z'); t <= Date.parse('2026-11-30T12:00:00Z'); t += 86400000) { const date = new Date(t).toISOString().slice(0, 10); if (open('US', date)) year.push(date); }
  const flat = year.map((date, i) => ({ date, spx: i === year.length - 1 ? 7344.73 : 7344.81 }));
  const sma = exitReturnRules(flat, year.at(-1)).sma;
  ok(sma && /월말 7,344\.7 · 10개월 평균 7,344\.8/.test(sma.text), `v60.85 7,344.73 under 7,344.80 does not print as 7,345 · 7,345: ${sma?.text}`);

  // Item 9: a series last observed before the movers' session is not one of that session's movers.
  const fact = (asset, date, change, label) => ({ id: `price:${asset}:${date}`, kind: 'price', asset, label, date, change, value: 1, unit: 'pct', changeUnit: 'pct', z: 1.4, materiality: 30, rank: 'minor', sizedBy: 'day', topics: [] });
  const account = buildDayAccount({ sessions: { us: '2026-11-30' }, facts: [fact('hyOas', '2026-11-27', -9, '하이일드 스프레드'), fact('dxy', '2026-11-30', 0.35, '달러지수')], links: [] });
  const titles = [...account.stories, ...account.more].map((row) => row.id);
  ok(!titles.some((id) => id.includes('hyOas')) && titles.some((id) => id.includes('dxy')), `v60.85 an 11/27 spread is not an 11/30 mover; the 11/30 dollar is: ${titles.join(',')}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  await run({ root, load: (rel) => import(pathToFileURL(path.join(root, rel)).href), fail: (msg) => { throw new Error(msg); } });
  console.log('unit-cases block-windows: PASS');
}
