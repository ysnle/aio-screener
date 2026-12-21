// v60.79: the chat's `week` (macro tool) reads the screens' schedule owners with the screens' inputs, so the chat and
// 오늘 / 시장 상태 / 브리핑 cannot list different weeks; a named company carries its own hearings and next report; a frequency
// a market tool prints survives the answer filter when the model repeats it; the opening names a pending session.
export default async function run({ load, fail }) {
  const { readFileSync } = await import('node:fs');
  const { fileURLToPath } = await import('node:url');
  const data = (name) => JSON.parse(readFileSync(fileURLToPath(new URL(`../../public-data/${name}`, import.meta.url)), 'utf8'));
  const { readHistoryRows } = await load('src/domain/market/indices/history-rows.js');
  const reg = await load('src/data/artifact-registry.js');
  const { buildMarketStory, buildMarketOpening } = await load('src/domain/market/story/market-story.js');
  const { buildBriefingSchedule } = await load('src/domain/briefing/schedule.js');
  const { leaderAheadItems } = await load('src/domain/briefing/leader-earnings.js');
  const { nextEarningsFor, whenText } = await load('src/domain/fundamental/earnings-schedule.js');
  const { latestReportDay } = await load('src/domain/entity/stock-report-tie.js');
  const { SCHEDULED_EVENTS } = await load('src/domain/briefing/scheduled-events.js');
  const { MARKET_MOVERS } = await load('src/domain/briefing/market-movers.js');
  const { marketInterpretation } = await load('src/data/selectors/interpretation.js');
  const { marketStoryInput } = await load('src/data/selectors/schedule-inputs.js');
  const { briefingScheduleInput } = await load('src/data/selectors/briefing-schedule-input.js');
  const week = await load('src/ai/context/week-schedule.js');
  const registry = await load('src/ai/tools/registry.js');
  const { withToolReference } = await load('src/ai/tools/loop.js');
  const { extractAnswerFallbackResult } = await load('src/ai/response/publication.js');
  const { openingContextLines } = await load('src/ai/context/opening-context.js');

  const calendar = data('earnings-calendar.json');
  const macroCalendar = data('macro-calendar.json');
  // The data's own clock: the calendar's collection time, so the week holds the rows the committed files were made for.
  const nowMs = Date.parse(calendar.generatedAt);
  const today = new Date(nowMs).toISOString().slice(0, 10);
  const releases = {};
  for (const [id, dates] of Object.entries(macroCalendar.schedules || {})) { const next = (dates || []).find((date) => date >= today); if (next) releases[id] = { name: id, nextRelease: next }; }
  const rootFor = () => {
    const root = { _aioHistory: readHistoryRows(data('history.json')), _aioMacroHistory: data('macro-history.json'), DATA_SNAPSHOT: {},
      AIO_MACRO_CALENDAR: { releases }, AIO_MACRO_OFFICIAL_SCHEDULES: macroCalendar.schedules,
      [reg.EARNINGS_CALENDAR.key]: calendar, [reg.EVENT_BRIEFS.key]: data('event-briefs.json'), [reg.MARKET_DAY.key]: data('market-day.json'),
      [reg.SCENARIO_OUTCOMES.key]: data('scenario-outcomes.json'), [reg.SCENARIO_STATE.key]: data('scenario-state.json'), [reg.STRESS_OUTCOMES.key]: data('stress-outcomes.json') };
    root.__aioSharedArtifacts = Object.fromEntries([reg.EARNINGS_CALENDAR, reg.EVENT_BRIEFS, reg.MARKET_DAY, reg.SCENARIO_OUTCOMES, reg.STRESS_OUTCOMES].map((artifact) => [artifact.key, { loadedAt: nowMs, failedAt: 0, inFlight: null }]));
    return root;
  };

  // The owners, called as the screens call them (readMarketStory, home-ahead, renderBriefingRead) for the same clock.
  const root = rootFor();
  const paired = { status: 'current-reference', weekEnd: '2026-12-07',
    earnings: ['MSFT', 'MU'].map((symbol, i) => ({ symbol, date: '2026-12-01', hour: 'amc', epsEstimate: i + 1 })),
    upcoming: { MSFT: '2026-12-01|amc', MU: '2026-12-01|amc' } };
  const grouped = week.weekSchedule({ [reg.EARNINGS_CALENDAR.key]: paired, _aioSp500Names: { MSFT: 'Microsoft', MU: 'Micron' } }, { nowMs: Date.parse('2026-11-30T16:00:00Z') });
  const reports = grouped.rows.filter(r => r.kind === 'earnings');
  if (reports.length !== 1 || !reports[0].last?.includes('MSFT EPS 예상 1.00') || !reports[0].last.includes('MU EPS 예상 2.00')) fail('issuer attribution: ' + JSON.stringify(reports));
  const interpretation = marketInterpretation(root, { nowMs });
  const story = buildMarketStory({ ...marketStoryInput(root, interpretation, { briefs: root[reg.EVENT_BRIEFS.key], calendar, day: root[reg.MARKET_DAY.key] }), nowMs });
  const schedule = buildBriefingSchedule(briefingScheduleInput(root, { nowMs, earnings: calendar }));
  const leaders = leaderAheadItems(calendar, { nowMs });
  const view = week.weekSchedule(root, { nowMs });
  const tool = await registry.runTool('macro', '{"topic":"week"}', { root, now: nowMs });
  const ownWeek = view.rows.filter((row) => row.source === 'week');
  const storyItems = story.available ? story.week : [];
  if (ownWeek.length !== storyItems.length || storyItems.some((item, index) => ownWeek[index].title !== item.title || ownWeek[index].why !== item.why || ownWeek[index].usWhen !== item.when)) {
    fail(`v60.79 the chat's week list is 시장 상태's, item for item: ${JSON.stringify(storyItems.map((item) => item.title))} vs ${JSON.stringify(ownWeek.map((row) => row.title))}`);
  }
  if (!tool.ok || storyItems.filter((item) => item.kind !== 'daily').some((item) => !tool.text.includes(item.why))) fail(`v60.79 every dated week item reaches the tool text with its why: ${tool.text}`);
  for (const item of leaders) {
    const expected = item.symbols.filter(sym => !ownWeek.some(row => row.kind === 'earnings' && row.date === item.date && row.symbols.includes(sym)));
    if (expected.length && !view.rows.some(row => row.source === 'leaders' && row.date === item.date && row.why === item.why && row.symbols.join() === expected.join())) fail(`오늘's remaining reports ${expected.join()} (${item.date}) belong in the chat's week`);
  }
  const { remainingLeaderReports } = await load('src/domain/briefing/leader-earnings.js');
  const slot = { kind: 'earnings', date: '2026-01-08', symbols: ['AMD', 'MU'], names: 'AMD · 마이크론', title: 'AMD · 마이크론 실적' };
  const [remainder] = remainingLeaderReports([{ ...slot, symbols: ['AMD'] }, { ...slot, kind: 'event' }], [slot]);
  if (remainder?.symbols.join() !== 'MU' || remainder.title !== '마이크론 실적') fail('an unrelated hearing must not hide earnings and the title must match the surviving issuer');
  for (const row of schedule.filter((entry) => !entry.passed)) {
    if (!view.rows.some((own) => own.kstWhen === row.when && (own.title === row.label || own.source !== 'schedule'))) fail(`v60.79 the briefing schedule row ${row.label} (${row.when}) is in the chat's week at its Korean time`);
  }
  if (!storyItems.length && !leaders.length && !schedule.length) fail('v60.79 the committed data at its own clock gives the week owners no row to compare');

  // A named company: a registered hearing that names it (while the registry holds one) and its next report.
  const hearing = SCHEDULED_EVENTS.find((event) => event.subjects?.length);
  if (hearing) {
    const at = Date.parse(hearing.atKst) - 86400000;
    const lines = week.symbolEventLines(rootFor(), [hearing.subjects[0]], { nowMs: at }).join('\n');
    if (!lines.includes(hearing.label) || !lines.includes(hearing.why)) fail(`v60.79 a named ${hearing.subjects[0]} carries its registered hearing: ${lines}`);
  }
  const leaderSyms = new Set(MARKET_MOVERS.map((row) => row.sym));
  const [sym, next] = Object.entries(calendar.upcoming || {}).map(([symbol, value]) => [symbol, String(value).split('|')[0]])
    .filter(([, date]) => date > today).sort(([a], [b]) => Number(leaderSyms.has(b)) - Number(leaderSyms.has(a)))[0] || [];
  // Always exercise both states, including weeks when the provider returned no dates.
  const testAt = Date.parse('2026-11-30T16:00:00Z');
  const testRoot = { [reg.EARNINGS_CALENDAR.key]: paired };
  const dated = week.symbolEventLines(testRoot, ['MU'], { nowMs: testAt });
  const expected = nextEarningsFor(paired, 'MU', { nowMs: testAt });
  if (!expected || dated.length !== 1 || !dated[0].startsWith('- MU ') ||
      !dated[0].includes('다음 실적 발표 ' + whenText(expected))) fail('named MU report: ' + dated);
  const empty = { ...paired, earnings: [], upcoming: {} };
  if (week.symbolEventLines({ [reg.EARNINGS_CALENDAR.key]: empty }, ['MU'], { nowMs: testAt }).length) fail('empty calendar invented a report');
  if (sym) {
    const report = nextEarningsFor(calendar, sym, { nowMs, reportDay: latestReportDay(data('event-briefs.json'), sym, { nowMs }) });
    const lines = week.symbolEventLines(rootFor(), [sym], { nowMs });
    if (!report || lines.length !== 1 || !lines[0].includes(`다음 실적 발표 ${whenText(report)}`) || !lines[0].startsWith(`- ${sym} `)) fail(`v60.79 a named ${sym} (${next}) gets its next report line: ${lines.join(' / ')}`);
  }
  if (week.symbolEventLines(rootFor(), ['ZZZQ'], { nowMs }).length) fail('v60.79 a company with no event gets no line');

  // The frequency a market tool prints, repeated by the model, survives the real answer filter: counts in 번/회 are a
  // TIMES-unit figure; the same counts in 개 are not (the line printed before v60.79).
  const vix = await registry.runTool('scenario_record', '{"id":"vix"}', { root: rootFor(), now: nowMs });
  const counts = vix.text.match(/사례 (\d+)번 중 (\d+)번/);
  if (!vix.ok || !counts) fail(`v60.79 the VIX record writes its counts in 번: ${vix.text}`);
  else {
    const answer = `과거 같은 VIX 구간이던 날 뒤에는 ${counts[1]}번 중 ${counts[2]}번 지수가 올랐습니다.`;
    const filter = (text) => extractAnswerFallbackResult(answer, true, { evidenceCount: 0, evidenceRows: [], referenceText: withToolReference([{ ok: true, text }]), today: nowMs });
    const kept = filter(vix.text);
    const before = filter(vix.text.replace(/사례 (\d+)번 중 (\d+)번/g, '사례 $1개 중 $2개'));
    if (!kept.text.includes(answer.slice(0, -1)) || kept.removedNumericSentences !== 0) fail(`v60.79 the repeated frequency survives the answer filter: ${JSON.stringify(kept)}`);
    if (before.removedNumericSentences !== 1) fail(`v60.79 the same counts written in 개 are not backed (the filter tells the two apart): ${JSON.stringify(before)}`);
  }

  // The opening's pending session leads the chat's opening block, with the date the lines are read at.
  const opening = buildMarketOpening({ history: root._aioHistory, macroHistory: root._aioMacroHistory });
  if (opening.available) {
    const pending = openingContextLines({ ...opening, pendingSession: '2099-01-02' });
    if (!/^최근 세션 1\/2의 주도 지수/.test(pending[0]) || !pending[0].includes('종가 기준') || pending.length !== openingContextLines({ ...opening, pendingSession: null }).length + 1) fail(`v60.79 a pending session leads the opening block: ${pending[0]}`);
  }
  // Round 8 (1a): the consensus tool's next-report line is reportDueFor's, in the owner wording (earnings-moment.js) with
  // both zones once. At KST 12/2 06:10 (21:10 UTC 12/1) a 12/1 amc report's time has passed with no result: awaiting.
  {
    const { nextEarningsLine } = await load('src/ai/tools/stock-tools.js');
    const cal = { status: 'current-reference', weekEnd: '2026-12-07', earnings: [{ symbol: 'MRVL', date: '2026-12-01', hour: 'amc', epsEstimate: 0.73 }], upcoming: { MRVL: '2026-12-01|amc' } };
    const root = { [reg.EARNINGS_CALENDAR.key]: cal };
    const after = nextEarningsLine(root, 'MRVL', Date.parse('2026-12-01T21:10:00Z'), null);
    if (after !== 'MRVL 실적 12/1(화) 장 마감 후 · 한국 12/2(수) 아침 발표됨') fail(`1a nextEarningsLine at KST 12/2 06:10 reads the awaiting state in the owner wording: ${after}`);
    const before = nextEarningsLine(root, 'MRVL', Date.parse('2026-12-01T15:00:00Z'), null);
    if (before !== 'MRVL 다음 실적 발표 12/1(화) 장 마감 후 · 한국 12/2(수) 아침, 예상 EPS $0.73 (일정은 바뀔 수 있음)') fail(`1a nextEarningsLine before the time names the US day once and the Korean day once: ${before}`);
    if (/미국 시간 12\/1|\(미국 동부\)/.test(before + after)) fail('1a no second zone wording');
  }
}
