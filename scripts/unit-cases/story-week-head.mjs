// v60.86 (12/4 replay, 시장 상태 › 시나리오와 전망): 무슨 일이 있었나 opened on its bars and a rate clause with no head, and a
// 24-hour asset's row said "종가 뒤 지금 -12.3% (… 관측)" with no close date and "지금" at any age.
export default async function run({ load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(msg); };
  const { storyWeekHead } = await load('src/ui/components/market-story.js');
  const story = { sessions: 5, asOf: '2026-12-04', bars: [
    { id: 'ndx', label: '나스닥 100', pct: 0.6 }, { id: 'spx', label: 'S&P 500', pct: 0.02 }, { id: 'kospi', label: '코스피', pct: 6.6, asOf: '2026-12-04' }, { id: 'btc', label: '비트코인', pct: -24.2 }] };
  const head = storyWeekHead(story);
  // Words only (the bars carry the figures): a head of four numbers read as a table.
  ok(head === '최근 5거래일 나스닥 100은 올랐지만 S&P 500은 제자리였습니다. 가장 크게 움직인 것은 비트코인의 하락입니다.', `v60.86 the week head: US first, then the largest row, in words (${head})`);
  ok(storyWeekHead({ ...story, bars: story.bars.map((row) => ({ ...row, pct: Math.max(0.4, Math.abs(row.pct)) })) }) === '최근 5거래일 나스닥 100과 S&P 500은 모두 올랐습니다. 가장 크게 움직인 것은 비트코인의 상승입니다.', 'v60.86 the week head: one word for both US indexes moving one way');
  ok(storyWeekHead({ sessions: 5, bars: [{ id: 'btc', label: '비트코인', pct: -3 }] }) === '', 'v60.86 no head without a US index row');
  const { quoteIsNow } = await load('src/domain/market/session/quote-now.js');
  const sat = Date.parse('2026-12-05T10:00:00Z');
  ok(quoteIsNow('2026-12-05T09:50:00Z', { nowMs: sat, allDay: true }) && !quoteIsNow('2026-12-05T09:50:00Z', { nowMs: sat }), 'v60.86 a 24-hour asset is live on the weekend; a futures or FX print is not');
  ok(!quoteIsNow('2026-12-04T22:00:00Z', { nowMs: sat, allDay: true }), 'v60.86 an old crypto print is not "지금"');
}
