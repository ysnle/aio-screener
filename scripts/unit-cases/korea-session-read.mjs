// The one Korean-session reading (korea-session-read.js) on the Friday 12/4 values: KOSPI -5.0% (KOSDAQ -5.9%) after the
// 12/3 US session (SOX +3.9%), foreigners -9,958억 on the day after +4.6조 over five sessions, and the 12/4 US session
// (SOX -6.4%, 나스닥 100 -2.6%) after the Korean close. Before v60.86 the lede said "외국인 순매수가 받치는 가운데" and the
// cause line "한 가지 원인이 아니라 여러 요인이 겹친 날"; the order against the US sessions and Monday's open were missing.
export default async function run({ load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(msg); };
  const { koreaSessionRead } = await load('src/domain/market/korea/korea-session-read.js');
  const { unclaimedFigures } = await load('scripts/lib/claim-validate.mjs');
  const rows = [
    { date: '2026-11-27', kospi: 4915.68, kosdaq: 708.99, sox: 9186.71, ndx: 26200 },
    { date: '2026-11-30', kospi: 5221.17, kosdaq: 736.55, sox: 9438.71, ndx: 26500 },
    { date: '2026-12-01', kospi: 5284.58, kosdaq: 731.72, sox: 9883.19, ndx: 27000 },
    { date: '2026-12-02', kospi: 5348.86, kosdaq: 732.2, sox: 9626.8, ndx: 27100 },
    { date: '2026-12-03', kospi: 5518.27, kosdaq: 756.13, sox: 10002.29, ndx: 27610.5 },
    { date: '2026-12-04', kospi: 5241.55, kosdaq: 711.39, sox: 9362.48, ndx: 26895.39 }
  ];
  const flows = (day, sum5, sum20) => ({ state: 'ok', markets: [{ id: 'kospi', label: '코스피', date: '2026-12-04', stale: false,
    rows: [{ id: 'foreign', value: day, date: '2026-12-04' }, { id: 'institution', value: 4635, date: '2026-12-04' }],
    trends: [{ id: 'foreign', sum5, sum20, points: [], sessions: 20 }] }] });
  const pull = { sessionDate: '2026-12-04', candidates: [{ subject: '005930.KS', name: '삼성전자', change: -6.07 }, { subject: '000660.KS', name: 'SK하이닉스', change: -6.28 }, { subject: '402340.KS', name: 'SK스퀘어', change: -6.8 }] };
  const read = koreaSessionRead({ history: rows, flows: flows(-9958, 46000, 2792), pull });
  ok(read?.head?.text === '12/4 코스피가 크게 내렸고, 코스닥은 더 크게 내렸습니다.', `v60.86 head with the size word (${read?.head?.text})`);
  const lede = read?.lede?.text || '';
  ok(lede.startsWith('12/4 코스피 외국인 순매매는 -9,958억, 기관은 +4,635억입니다.'), `v60.86 the lede opens on the day's foreign and institutional flow (${lede})`);
  ok(!/받치/.test(lede) && /하루 순매도/.test(lede), `v60.86 a net-selling day is never read as foreigners holding the market up (${lede})`);
  ok(/코스피를 가장 많이 끌어내린 종목은 삼성전자 -6\.1%, SK하이닉스 -6\.3%, SK스퀘어 -6\.8%입니다\./.test(lede), `v60.86 the cause names the stocks that pulled the index (${lede})`);
  ok(/이유로 연결된 기사나 공시는 아직 없습니다/.test(lede) && !/여러 요인/.test(lede), `v60.86 without a linked cause it says so, not "여러 요인" (${lede})`);
  const linked = koreaSessionRead({ history: rows, flows: flows(-9958, 46000, 2792), pull, cause: 'AI 업계 소식' })?.lede?.text || '';
  ok(/이날 원인으로 연결된 소식은 AI 업계 소식입니다/.test(linked), `v60.86 a linked ledger cause is quoted (${linked})`);
  const order = read?.order?.text || '';
  ok(order.startsWith('12/3 미국 반도체(SOX)는 +3.9%였습니다. 뒤이은 12/4 코스피는 -5.0%로 반대로 움직였습니다.'), `v60.86 the US session the KRX day followed comes first (${order})`);
  ok(/12\/4 미국 반도체\(SOX\) -6\.4%는 아직 한국 장에 반영되지 않았습니다\. 12\/7\(월\) 한국장 개장이 이 하락을 처음 반영합니다\(같은 미국장 나스닥 100 -2\.6%\)\./.test(order), `v60.86 the US session after the close and the Monday open that first faces it (${order})`);
  if (unclaimedFigures) ok([read.head, read.lede, read.order].every((said) => !unclaimedFigures(said).length), 'v60.86 every figure is a claim');
  // A rise is said as a rise; a buying day inside a buying week keeps its reading.
  const up = rows.map((row) => (row.date === '2026-12-04' ? { ...row, sox: 10400 } : row));
  const upOrder = koreaSessionRead({ history: up, flows: flows(5000, 46000, 2792) });
  ok(/이 상승을 처음 반영합니다/.test(upOrder?.order?.text || ''), `v60.86 a pending rise is named a rise (${upOrder?.order?.text})`);
  ok(/외국인 매수가 이어지며 지수를 받치는 쪽입니다/.test(upOrder?.lede?.text || ''), `v60.86 the holding-up reading stays for a buying day (${upOrder?.lede?.text})`);
}
