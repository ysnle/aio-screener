// 투자 심리 (v60.72): the 심리 verdict shown as its contributions — each component's one-year rank and the side it adds to
// the count — from the same read the verdict is decided on (market-read.js sentimentReadOf). No weight, no average.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export default async function run({ load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(msg); };
  const { buildSentimentModel, sentimentContributions } = await load('src/domain/market/sentiment/sentiment-model.js');
  const { sentimentReadOf } = await load('src/domain/briefing/market-read.js');
  const { resolveMarketCalendarSession } = await load('src/domain/market/session/market-calendar.js');
  const days = [];
  for (let t = Date.parse('2026-01-02T12:00:00Z'); days.length < 300; t += 86400000) {
    const date = new Date(t).toISOString().slice(0, 10);
    if (resolveMarketCalendarSession({ market: 'US', date }).status === 'open') days.push(date);
  }
  // A long rise, then a sharp fall on rising VIX: momentum, volatility and the safe-haven spread sit at their lows.
  const rows = days.map((date, i) => {
    const fall = i >= 280;
    return { date, spx: fall ? 6000 * (1 - (i - 279) * 0.02) : 5000 + i * 3.5, vix: fall ? 20 + (i - 279) * 2 : 14 + Math.sin(i / 7), tlt: fall ? 90 + (i - 279) : 90 + Math.sin(i / 5), advanceRatio: fall ? 0.2 : 0.5 + Math.sin(i / 9) * 0.1 };
  });
  const model = buildSentimentModel({ history: rows });
  const card = model.cards.find((row) => row.id === 'composite');
  const read = sentimentReadOf(rows);
  ok(model.cards[0].id === 'composite', 'v60.72 the verdict\'s contributions are the first card');
  // The verdict row (market-read.js sentimentAxis) prints `공포 쪽 ${fear}/${ready}` from this same read.
  ok(card.value.startsWith(`공포 쪽 ${read.fear.length}/${read.ready.length}`), `v60.72 the card counts from the verdict's read: ${card.value}`);
  const c = sentimentContributions(read);
  ok(c.rows.filter((row) => row.side === 'fear').length === read.fear.length && c.rows.filter((row) => row.side === 'greed').length === read.greed.length,
    'v60.72 each component\'s side is the verdict\'s rank line (fear at or under 20, greed at or over 80)');
  ok(!('score' in c) && !('weight' in c), 'v60.72 no average score and no weight beside the count');
  ok(read.state === 'burden' && card.state.label === '공포 쪽 쏠림', `v60.72 the card's word follows the verdict's state: ${read.state} ${card.state?.label}`);
  ok(buildSentimentModel({}).cards.find((row) => row.id === 'composite').value === '—', 'v60.72 no components, no count');

  // v61.00 (12/10): one caption "최근 약 8개월" stood over six components ranked over 164 to 252 sessions. Each row carries
  // its own window and the caption says the true range.
  ok(c.rows.every((row) => row.side == null || Number.isFinite(row.sample)), 'v61.00 each ranked component carries its own window');
  const { sampleRangeWords } = await load('src/ui/components/sentiment-board.js');
  ok(sampleRangeWords([164, 252, 238, 239, 252, 252]) === '최근 약 8개월~1년', `v61.00 mixed windows read as their range: ${sampleRangeWords([164, 252, 238])}`);
  ok(sampleRangeWords([252, 300]) === '최근 1년' && sampleRangeWords([164, 165]) === '최근 약 8개월' && sampleRangeWords([null]) === '최근 1년', 'v61.00 one shared window reads once');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  await run({ root, load: (rel) => import(pathToFileURL(path.join(root, rel)).href), fail: (msg) => { throw new Error(msg); } });
  console.log('unit-cases sentiment-contributions: PASS');
}
