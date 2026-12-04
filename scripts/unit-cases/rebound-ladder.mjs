// 반등 추적's line ladder (v60.85): each tracked index against its 20-, 50- and 200-session lines with the session after the
// low that last crossed each (회복/이탈), lines on one side without a crossing sharing a clause (위/아래), the up-streak and
// the up sessions since the low. The 20-session line is the house's short one (session-stats.js seriesStats ma20).
export default async function run({ load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(msg); };
  const { ladderLinesSaid, reboundLadderOf, REBOUND_LADDER_LINES } = await load('src/domain/market/story/rebound-track.js');
  const { episodeOf } = await load('src/domain/market/story/rebound.js');
  const { seriesStats } = await load('src/domain/market/session/session-stats.js');
  const { resolveMarketCalendarSession } = await load('src/domain/market/session/market-calendar.js');

  ok(REBOUND_LADDER_LINES.join() === '20,50,200', 'v60.85 ladder lines are 20, 50 and 200 sessions');
  // Each word of the vocabulary, and the grouping.
  const line = (n, over, since = null) => ({ n, over, since, gap: 0 });
  const cases = [
    [[line(20, true, '2026-12-01'), line(50, false), line(200, false)], '20일선 회복(12/1), 50일선·200일선 아래'],
    [[line(20, false, '2026-12-01'), line(50, true), line(200, true)], '20일선 이탈(12/1), 50일선·200일선 위'],
    [[line(20, true), line(50, true), line(200, true)], '20일선·50일선·200일선 위'],
    [[line(20, true), line(50, false), line(200, true)], '20일선 위, 50일선 아래, 200일선 위'],
    [[line(20, true, '2026-11-27'), line(50, true, '2026-11-25'), line(200, false)], '20일선 회복(11/27), 50일선 회복(11/25), 200일선 아래']
  ];
  for (const [lines, want] of cases) { const got = ladderLinesSaid(lines).text; ok(got === want, `v60.85 ladder words: ${got} ≠ ${want}`); }

  // A record: 240 flat sessions, a fall to a low, a rebound over the 20-session line, a dip back under it, then two up closes.
  const days = [];
  for (let t = Date.parse('2025-09-01T12:00:00Z'); days.length < 260; t += 86400000) {
    const date = new Date(t).toISOString().slice(0, 10);
    if (resolveMarketCalendarSession({ market: 'US', date }).status === 'open') days.push(date);
  }
  const path = [...Array(240).fill(100), 98, 95, 92, 90, 88, 86, 84, 82, 80, 79, 84, 88, 92, 95, 93, 89, 91, 94, 96, 97];
  const series = days.map((date, i) => ({ date, value: path[i] }));
  const history = series.map(({ date, value }) => ({ date, ndx: value }));
  const lowDate = days[249];
  const asOf = days.at(-1);
  const rows = { ndx: { id: 'ndx', label: '나스닥 100', asOf, episode: episodeOf(series, days[0]) } };
  ok(rows.ndx.episode.low.date === lowDate, `v60.85 the fixture's low is the 79 close: ${rows.ndx.episode.low.date}`);
  const ladder = reboundLadderOf({ history, rows, low: { date: lowDate }, asOf, indexes: [{ id: 'ndx', label: '나스닥 100' }] });
  const row = ladder?.rows?.[0];
  ok(row, 'v60.85 a ladder row for the index');
  // The 20-session line is seriesStats' ma20 at every session; brute force the last crossing since the low.
  const over20 = (i) => series[i].value > seriesStats(series.slice(0, i + 1)).ma20;
  let since = null;
  for (let i = 250; i < series.length; i += 1) if (over20(i) !== over20(i - 1)) since = days[i];
  const l20 = row.lines.find((item) => item.n === 20);
  ok(l20.over === over20(series.length - 1) && l20.since === since, `v60.85 the 20-day side and crossing are seriesStats ma20's: ${JSON.stringify(l20)} vs ${since}`);
  ok(Math.abs(l20.gap - (series.at(-1).value / seriesStats(series).ma20 - 1) * 100) < 1e-9, 'v60.85 the 20-day distance is the close against seriesStats ma20');
  // Up-streak: 91, 94, 96, 97 after the 89 dip — four up closes; after the low: 84, 88, 92, 95 up, 93, 89 down, then four up.
  ok(row.streak === 4 && row.upDays === 8 && row.sessions === 10, `v60.85 streak and up sessions since the low: ${row.streak} ${row.upDays}/${row.sessions}`);
  ok(/^나스닥 100: .* · 4일 연속 상승\(저점 뒤 10일 중 8일 상승\)$/.test(row.said.text), `v60.85 ladder sentence: ${row.said.text}`);
  // A session that closed down says its fall instead of a 0-session streak.
  const down = [...path.slice(0, -1), 90];
  const dSeries = days.map((date, i) => ({ date, value: down[i] }));
  const dRow = reboundLadderOf({ history: dSeries.map(({ date, value }) => ({ date, ndx: value })), rows: { ndx: { ...rows.ndx, episode: episodeOf(dSeries, days[0]) } },
    low: { date: lowDate }, asOf, indexes: [{ id: 'ndx', label: '나스닥 100' }] }).rows[0];
  ok(dRow.streak === 0 && dRow.streakSaid.text.startsWith(`${Number(asOf.slice(5, 7))}/${Number(asOf.slice(8))} 하락 마감`), `v60.85 a down close: ${dRow.streakSaid.text}`);
  // crossedOn names an index only for a crossing on the session itself.
  ok(ladder.crossedOn.includes('ndx') === row.lines.some((item) => item.since === asOf), 'v60.85 crossedOn is a crossing on asOf');
  // No low, no ladder; an index of another session is left out.
  ok(reboundLadderOf({ history, rows, low: null, asOf }) === null, 'v60.85 no low, no ladder');
  ok(reboundLadderOf({ history, rows: { ndx: { ...rows.ndx, asOf: days.at(-2) } }, low: { date: lowDate }, asOf, indexes: [{ id: 'ndx', label: '나스닥 100' }] }) === null, 'v60.85 another session\'s row is not read');
}
