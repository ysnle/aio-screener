// 반등 단계 (v60.72): the ladder 하락 → 랠리 시도 → 확인 상승일 → 폭 확산 → 재진입 조건 → 지속, and the two exit/return rules
// of 2032423231362314290 with their asymmetric lines (volatility out over 1.5×, back under 1.0×; the 10-month average out
// after two month-ends under it, back after one over it). A rule that never crossed a line has no state.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export default async function run({ load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(msg); };
  const { rallyStages, exitReturnRules, monthEndCloses, RALLY_STAGE_RULES: R } = await load('src/domain/market/regime/rally-stages.js');
  const { rallyStageFactLines } = await load('src/ai/context/record-fact-lines.js');
  const { resolveMarketCalendarSession } = await load('src/domain/market/session/market-calendar.js');
  const days = [];
  for (let t = Date.parse('2026-01-02T12:00:00Z'); t <= Date.parse('2027-06-30T12:00:00Z'); t += 86400000) {
    const date = new Date(t).toISOString().slice(0, 10);
    if (resolveMarketCalendarSession({ market: 'US', date }).status === 'open') days.push(date);
  }
  ok(R.volOutMultiple === 1.5 && R.volBackMultiple === 1.0 && R.smaOutMonths === 2 && R.smaBackMonths === 1 && R.b200ReentryAbove === 50 && R.b200PersistAbove === 60,
    'v60.72 the exit/return lines are the source\'s (1.5× out, 1.0× back; two month-ends out, one back; 50% re-entry, 60% persistence)');

  // Month-ends: the basis's month counts only once it has no session left.
  const flat = days.map((date) => ({ date, value: 100 }));
  const mid = monthEndCloses(flat.filter((p) => p.date <= '2027-06-15'), '2027-06-15');
  ok(mid.at(-1).date.slice(0, 7) === '2027-05', `v60.72 an unfinished month is not a month-end: ${mid.at(-1).date}`);
  ok(monthEndCloses(flat, days.at(-1)).at(-1).date === days.at(-1), 'v60.72 the month\'s last session is its month-end');

  // The 10-month average: a steady rise, then two month-ends under the average (out), then one over it (back).
  const month = (date) => date.slice(0, 7);
  const level = (date) => (month(date) <= '2027-02' ? 100 + days.indexOf(date) * 0.1 : month(date) <= '2027-04' ? 90 : 160);
  const smaRows = days.map((date) => ({ date, spx: level(date) }));
  const at = (through) => exitReturnRules(smaRows, through).sma;
  ok(at('2027-03-31')?.state === 'in', `v60.72 one month-end under the 10-month average is not an exit: ${at('2027-03-31')?.state}`);
  ok(at('2027-04-30')?.state === 'out' && at('2027-04-30').since === '2027-04-30', `v60.72 two month-ends under it is the exit: ${JSON.stringify(at('2027-04-30'))}`);
  ok(at('2027-05-28')?.state === 'in', `v60.72 one month-end over it is the return: ${at('2027-05-28')?.state}`);

  // Realised volatility: calm, then a wild month (out over 1.5×), then a middling month that stays out (asymmetric).
  const swing = (date) => (month(date) === '2027-04' ? 0.03 : month(date) === '2027-05' ? 0.008 : 0.005);
  let close = 100;
  const volRows = days.map((date, i) => { close *= 1 + (i % 2 ? 1 : -1) * swing(date); return { date, spx: close }; });
  const vol = (through) => exitReturnRules(volRows, through).vol;
  ok(vol('2027-03-31')?.state == null, `v60.72 a ratio that never crossed a line has no state: ${vol('2027-03-31')?.state}`);
  ok(vol('2027-04-30')?.state === 'out', `v60.72 a month-end ratio over 1.5× is the exit: ${JSON.stringify(vol('2027-04-30')?.now)}`);
  const may = vol('2027-05-28');
  ok(may?.state === 'out' && may.now.value >= R.volBackMultiple, `v60.72 under 1.5× but not under 1.0× stays out: ${may?.state} ${may?.now?.value}`);

  // The ladder needs a follow-through episode; with one, the stages run in order and the position is the last reached.
  ok(rallyStages(smaRows) === null, 'v60.72 no follow-through episode, no ladder');
  const last = days.indexOf('2027-06-30');
  const episode = smaRows.map((row, i) => ({ ...row, nasdaq: 20000, rallyPhase: i >= last - 5 ? 1 : 0, rallyDay: i >= last - 5 ? i - (last - 5) : null, followThroughDay: 0, breadth200: 55 }));
  const ladder = rallyStages(episode);
  ok(ladder?.stages.map((row) => row.id).join(',') === 'decline,attempt,confirmed,thrust,reentry,persist', 'v60.72 the ladder runs in the proposal\'s order');
  ok(ladder.at === 'attempt' && ladder.stages.find((row) => row.id === 'confirmed').met === false, `v60.72 day 5 without a follow-through stands at 랠리 시도: ${ladder.at}`);
  ok(ladder.stages.find((row) => row.id === 'thrust').known === false, 'v60.72 the thrust stage waits on its advancers/decliners series');
  const lines = rallyStageFactLines(ladder);
  ok(lines[0].startsWith('반등 단계') && !lines.some((line) => /매수|매도/.test(line)), 'v60.72 the AI line names the stage and gives no order');

  // 12/10: the 11/30 follow-through's gain given back (rally-attempt.js `eroded`). The method fails it only under the low,
  // so the stage stays 확인 상승일, but the head sentence and the stage bar both carry the giveback; never "그대로".
  const { rallyStageName, rallyStageChangeSaid } = await load('src/domain/market/regime/rally-stages.js');
  const ftd = { phase: 'confirmed', day: 8, lowDate: '2027-06-18', lowClose: 20000, ftdDate: '2027-06-24', since: 4 };
  const held = rallyStages(episode, { rally: ftd });
  const gave = rallyStages(episode, { rally: { ...ftd, eroded: true, erodedOn: '2027-06-30' } });
  ok(held.at === 'confirmed' && gave.at === 'confirmed' && gave.eroded === true && held.eroded === false, `v61.00 a giveback keeps the stage the rule names: ${gave.at}/${gave.eroded}`);
  ok(rallyStageName(gave) === '확인 상승일(상승분 반납)' && rallyStageName(held) === '확인 상승일', `v61.00 the stage bar names the giveback: ${rallyStageName(gave)}`);
  const said = rallyStageChangeSaid(gave, held);
  ok(!/그대로/.test(said) && said.includes('확인 상승일(6단계 중 3단계)') && /모두 내줬습니다/.test(said) && /저점 종가 아래로 마감하기 전까지/.test(said), `v61.00 a stage whose gain was given back is not 그대로: ${said}`);
  ok(rallyStageChangeSaid(held, held) === '반등 단계는 확인 상승일(6단계 중 3단계) 그대로입니다.' && gave.stages[2].value.includes('상승분 반납'), 'v61.00 a held stage keeps its words; the stage value carries the giveback');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  await run({ root, load: (rel) => import(pathToFileURL(path.join(root, rel)).href), fail: (msg) => { throw new Error(msg); } });
  console.log('unit-cases rally-stages: PASS');
}
