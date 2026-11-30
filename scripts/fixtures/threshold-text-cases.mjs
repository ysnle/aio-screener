// A value printed beside a threshold the code judges against the raw value never prints on (or across) that threshold
// unless it equals it, and a non-zero distance never prints as zero (src/domain/shared/number.js thresholdDigits /
// thresholdText). Runnable alone: `node scripts/fixtures/threshold-text-cases.mjs` exits non-zero on the first failure.
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const load = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);

export async function run(check = assert) {
  const { thresholdDigits, thresholdText } = await load('src/domain/shared/number.js');
  const { RULES } = await load('src/domain/rules/thresholds.js');

  // Just under a threshold that rounds onto it: one more decimal.
  check.equal(thresholdText(1.96, [2]), '1.96', 'just under 2 at one decimal prints 1.96, not 2.0');
  check.equal(thresholdText(49.6, [50], { digits: 0, unit: '%' }), '49.6%', 'just under 50 at whole numbers prints 49.6%');
  check.equal(thresholdText(1.996, [2], { digits: 2 }), '1.996', 'just under 2 at two decimals prints 1.996');
  // Just over: landing on the line from above is also widened.
  check.equal(thresholdText(2.04, [2]), '2.04', 'just over 2 prints 2.04');
  // Rounding that would cross a line not representable at the digits (0.55 → "1" over 0.6).
  check.equal(thresholdText(0.55, [0.6], { digits: 0 }), '0.55', 'a value under 0.6 never prints as 1');
  // Exact equality stays at the starting digits.
  check.equal(thresholdText(2, [2]), '2.0', 'exactly on the line prints the line');
  check.equal(thresholdText(50, [50], { digits: 0, unit: '%' }), '50%', 'exactly 50 prints 50%');
  check.equal(thresholdDigits(0.1 + 0.2, [0.3], 1), 1, 'float noise on the line counts as equal (no 0.300)');
  // Far from every line: the starting digits.
  check.equal(thresholdText(1.234, [2, -2]), '1.2', 'far from the line keeps one decimal');
  // Negative values, both sides.
  check.equal(thresholdText(-1.96, [-2, 2], { sign: true, unit: '%' }), '-1.96%', 'just inside -2 prints -1.96%');
  check.equal(thresholdText(-2.04, [-2, 2], { sign: true, unit: '%' }), '-2.04%', 'just outside -2 prints -2.04%');
  check.equal(thresholdText(-0.04, [0], { sign: true, unit: '%' }), '-0.04%', 'a small negative distance is not -0.0%');
  // A tiny non-zero distance: widened up to the cap (digits + 2), and printed without a sign once it rounds to zero.
  check.equal(thresholdText(0.04, [0], { sign: true, unit: '%' }), '+0.04%', 'a 0.04 distance is +0.04%, not 0.0%');
  check.equal(thresholdText(0.0004, [0], { sign: true, unit: '%' }), '0.000%', 'past the cap the widening stops at digits + 2');
  check.equal(thresholdText(0, [0], { sign: true, unit: '%' }), '0.0%', 'a zero distance prints zero');
  check.equal(thresholdText(Number.NaN, [0]), '—', 'no number prints a dash');

  // Real call site 1 — the briefing's flip distance (market-read flipDistanceSearch): 달러 0.04% from 부담 reads +0.04%.
  const { flipDistanceSearch } = await load('src/domain/briefing/market-read.js');
  const dollarFlip = flipDistanceSearch({
    state: 'neutral',
    levers: [{ key: 'dxy', current: 2.46, typical: 0.3, points: [{ at: 2.5, subject: '달러 20거래일', mark: '+2.5%', short: '달러', show: (at, current) => [at - current, '%', 1] }] }],
    stateAt: (values) => (values.dxy >= 2.5 ? 'burden' : 'neutral')
  });
  const dollarText = dollarFlip?.primary?.text ?? dollarFlip?.all?.[0]?.text;
  check.equal(dollarText, '+0.04%', `the 달러 distance 0.04% prints +0.04%, not +0.0% (${JSON.stringify(dollarFlip?.primary ?? dollarFlip)})`);

  // Real call site 2 — 시장 폭 50%: 49.6% reads 49.6% under 50% 미만 with a +0.4%p distance.
  const { measureFace } = await load('src/domain/market/breadth/breadth-face.js');
  const half = measureFace('adv', 49.6);
  check.deepEqual(half, { band: '50% 미만', distance: '50%까지 +0.4%p', exact: '49.6%' }, '시장 폭 49.6% beside the 50% line');
  check.equal(measureFace('adv', 49.98).exact, '49.98%', '시장 폭 49.98% does not read 50.0%');
  check.equal(measureFace('adv', 49.98).distance, '50%까지 +0.02%p', 'a 0.02%p gap is not 0.0%p');
  check.equal(measureFace('adv', 50).exact, '', 'exactly 50% needs no exact value');
  check.equal(measureFace('adv', 47).exact, '', '47% is far from the line');
  check.equal(measureFace('b40', 80.3).exact, '80.3%', '80.3% under 80% 초과 does not print 80%');
  check.equal(measureFace('mv', 0.496).exact, '0.496', 'a 0.496 ratio under 0.5 미만 does not print 0.50');

  // Real call site 3 — 달러 20거래일 +1.96%: "+2.0%로 부담 기준(+2%) 안쪽" was the defect.
  const D = RULES.dollar;
  const dollarLines = [D.fall20dPct, D.rise20dPct, D.rise20dPct + D.bufferPct];
  check.equal(thresholdText(1.96, dollarLines, { sign: true, unit: '%' }), '+1.96%', '달러 20거래일 +1.96% beside the +2% line');
  check.equal(thresholdText(-1.96, dollarLines, { sign: true, unit: '%' }), '-1.96%', '달러 -1.96% inside the -2% line');
  check.equal(thresholdText(1.7, dollarLines, { sign: true, unit: '%' }), '+1.7%', '달러 +1.7% keeps one decimal');
  check.equal(thresholdText(2.46, dollarLines, { sign: true, unit: '%' }), '+2.46%', '달러 +2.46% under the +2.5% 부담 line');
  // Swept sites: gold inside ±2%, the won inside the 2% 환율 edge.
  const { buildMacroChapters, goldRead } = await load('src/domain/macro/macro-chapters.js');
  check.ok(goldRead({ pct: 1.96 }, null, null).includes('20거래일 +1.96%로'), `gold +1.96% inside ±2%: ${goldRead({ pct: 1.96 }, null, null)}`);
  const { wonMoveSentence } = await load('src/domain/macro/rates-fx.js');
  const won = wonMoveSentence(-1.96, { grade: 'medium' });
  check.ok(won.includes('원/달러 -1.96%, 환율 기준 2% 미만'), `won -1.96% under the 2% edge: ${won}`);
  const { resolveMarketCalendarSession } = await load('src/domain/market/session/market-calendar.js');
  const days = [];
  for (let t = Date.parse('2026-09-01T12:00:00Z'); days.length < 30; t += 86400000) {
    const date = new Date(t).toISOString().slice(0, 10);
    if (resolveMarketCalendarSession({ market: 'US', date }).status === 'open') days.push(date);
  }
  const history = days.map((date, index) => ({ date, spx: 6000 + index, vix: 15, tnx: 4.2, dxy: index === days.length - 1 ? 101.96 : 100, gold: 4000, wti: 70 }));
  const dollar = buildMacroChapters({ history }).chapters.find((row) => row.id === 'dollar');
  check.ok(dollar, 'the dollar chapter builds from a 30-session history');
  check.ok(dollar.mean.includes('20거래일 +1.96%로 부담 기준(+2%) 안쪽'), `the dollar chapter reads +1.96%, not +2.0%: ${dollar.mean}`);
  check.ok(dollar.now.includes('(20거래일 +1.96%)'), `the dollar row prints +1.96%: ${dollar.now}`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  run().then(() => console.log('threshold-text-cases: ok'), (error) => { console.error(error.message); process.exitCode = 1; });
}
