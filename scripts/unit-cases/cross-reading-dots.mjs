// 시장 상태's pair maps (src/domain/market/regime/cross-readings.js): the dot and the sentence read one rule. 12/10 the
// 한국 증시와 원화 dot split at 0 (won +0.996% in 5 sessions sat in '원화 약세 동반 하락') while the sentence, on a ±1%
// cut-off, said "원화는 차분해" beside the printed "+1.0%". An axis inside the sentence's neutral band puts the dot on the
// middle line, the lit cell is the sentence's (`cell`), and the cut-offs test the printed one-decimal moves.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export default async function run({ load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(msg); };
  const { crossReadings } = await load('src/domain/market/regime/cross-readings.js');
  const { isCloseSessionDate } = await load('src/domain/market/session/close-series.js');
  const days = [];
  for (let t = Date.parse('2026-10-01T12:00:00Z'); days.length < 30; t += 86400000) {
    const date = new Date(t).toISOString().slice(0, 10);
    if (isCloseSessionDate(date, 'US') && isCloseSessionDate(date, 'KR')) days.push(date);
  }
  // A 5-session KOSPI move `k` and won move `w` (%), spread evenly so no single day reaches the daily read's 2.5%.
  const korea = (k, w) => crossReadings({ history: days.map((date, i) => {
    const step = Math.max(0, i - (days.length - 6));
    return { date, kospi: 3000 * (1 + (k / 100) * step / 5), usdkrw: 1400 * (1 + (w / 100) * step / 5) };
  }) }).find((row) => row.id === 'korea-won');
  const middle = (value) => Math.abs(value - 0.5) < 1e-9;

  const calm = korea(-4, 0.7);
  ok(/원화는 차분해/.test(calm?.face) && middle(calm.map.y) && calm.map.cell === 0, `korea-won: a won move inside ±1% sits on the middle line and lights the sentence's cell: ${calm?.face} ${JSON.stringify(calm?.map)}`);
  const edge = korea(-3, 0.996);
  ok(/\+1\.0%/.test(edge?.face) && /원화 약세와 주가 하락/.test(edge.face) && edge.map.cell === 2 && edge.map.y > 0.5, `korea-won: a printed +1.0% is past the 1% line, text and dot alike: ${edge?.face}`);
  const flat = korea(-1, 0.2);
  ok(/큰 쏠림은 없습니다/.test(flat?.face) && middle(flat.map.x) && middle(flat.map.y) && flat.map.cell === null, `korea-won: no lean on either axis is the middle and no lit cell: ${JSON.stringify(flat?.map)}`);

  // 금리와 신용: a 10-year +15bp with the spread +20bp (under the 25bp widening line) reads "신용은 차분" — never the 확대 half.
  const macroHistory = (spreadBp) => ({ series: { hyOas: { observations: days.map((date, i) => [date, 3.2 + (i >= days.length - 21 ? (spreadBp / 100) * (i - (days.length - 21)) / 20 : 0)]) } } });
  const rates = (yieldBp, spreadBp) => crossReadings({ history: days.map((date, i) => ({ date, tnx: 4 + (i >= days.length - 21 ? (yieldBp / 100) * (i - (days.length - 21)) / 20 : 0) })), macroHistory: macroHistory(spreadBp) })
    .find((row) => row.id === 'rates-credit');
  const mild = rates(15, 20);
  ok(/신용은 차분/.test(mild?.face) && mild.map.y <= 0.5 && mild.map.cell === 1, `rates-credit: a spread under the widening line never draws in the 확대 half: ${mild?.face} ${JSON.stringify(mild?.map)}`);
  const only = rates(5, 40);
  ok(/스프레드만 벌어져/.test(only?.face) && middle(only.map.x) && only.map.cell === null, `rates-credit: a 10-year inside ±10bp sits on the middle line: ${JSON.stringify(only?.map)}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  await run({ root, load: (rel) => import(pathToFileURL(path.join(root, rel)).href), fail: (msg) => { throw new Error(msg); } });
  console.log('unit-cases cross-reading-dots: PASS');
}
