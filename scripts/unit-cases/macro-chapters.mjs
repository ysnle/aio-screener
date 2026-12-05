// 매크로 chapter rules: the funding plumbing (SOFR − IORB, the Treasury account's source), the labour slowdown ladder and
// the unemployment-rate split, the inflation-expectations anchor, the credit spread's reach down the rating ladder and the
// oil-and-rates shock kind. Facts in, fixed state word out; the sentences are the AI reading's.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export default async function run({ load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(msg); };
  const { resolveMarketCalendarSession } = await load('src/domain/market/session/market-calendar.js');
  const sessions = (from, n) => {
    const out = [];
    for (let t = Date.parse(`${from}T12:00:00Z`); out.length < n; t += 86400000) {
      const date = new Date(t).toISOString().slice(0, 10);
      if (resolveMarketCalendarSession({ market: 'US', date }).status === 'open') out.push(date);
    }
    return out;
  };
  const mhOf = (series) => ({ schemaVersion: 'macro-history.v1', series });
  const obs = (dates, fn, unit = 'percent') => ({ unit, observations: dates.map((date, i) => [date, fn(i, dates.length - 1)]) });

  // ── Funding plumbing ──
  const { plumbingRead, tgaSource } = await load('src/domain/macro/funding-plumbing.js');
  const days = sessions('2026-09-01', 30);
  const gauge = (tail) => plumbingRead(mhOf({ sofr: obs(days, (i, last) => 3.9 + (tail[i - (last - tail.length + 1)] ?? 0) / 100), iorb: obs(days, () => 3.9) }));
  ok(gauge([1, 2]).state === 'tension', 'plumbing: SOFR above IORB two observations in a row is 긴장');
  ok(gauge([6, 6]).state === 'stress', 'plumbing: 5bp or more two observations in a row is 스트레스');
  ok(gauge([0, 6]).state === 'calm', 'plumbing: a one-day spike is not held (안정)');
  const noIorb = plumbingRead(mhOf({ sofr: obs(days, () => 4.05), fedTargetUpper: obs(days, () => 4), fedTargetLower: obs(days, () => 3.75) }));
  ok(noIorb.state === 'unknown' && noIorb.spread === null, 'plumbing: without a same-date IORB the gauge is 확인 불가, never inferred from the target range');
  const offDate = plumbingRead(mhOf({ sofr: obs(days, (i, last) => (i === last ? 4.2 : 3.9)), iorb: obs(days.slice(0, -1), () => 3.9) }));
  ok(offDate.spread.date === days.at(-2) && offDate.spread.bp === 0, 'plumbing: SOFR − IORB pairs only same-date observations');

  const weeks = Array.from({ length: 6 }, (_, i) => new Date(Date.UTC(2026, 8, 2) + i * 7 * 86400000).toISOString().slice(0, 10));
  const tank = (tga, rrp, reserves) => mhOf({ treasuryAccount: obs(weeks, (i, last) => (i === last ? tga : 800) * 1000, 'usd-millions'),
    reverseRepo: obs(weeks, (i, last) => (i === last ? rrp : 600), 'usd-billions'), reserves: obs(weeks, (i, last) => (i === last ? reserves : 3000) * 1000, 'usd-millions') });
  // 2023 refill (TGA +501, RRP −505, reserves −39 $bn) is a swap, not an absorption.
  ok(tgaSource(tank(1301, 95, 2961)).kind === 'swap', 'TGA source: a build paid by the reverse repo is 자리바꿈');
  ok(tgaSource(tank(1300, 590, 2550)).kind === 'absorb', 'TGA source: a build paid by reserves is 흡수');
  ok(tgaSource(tank(850, 590, 2950)).kind === null, 'TGA source: a build inside the net-liquidity flat band has no source word');
  const risk = (rrpLevel) => plumbingRead(mhOf({ treasuryAccount: obs(weeks, (i, last) => (i === last ? 950 : 800) * 1000, 'usd-millions'), reverseRepo: obs(sessions('2026-09-01', 40), () => rrpLevel, 'usd-billions') })).riskWeek;
  ok(risk(5) === true && risk(50) === false, 'plumbing: a $150bn Treasury-account week is a risk week only with the reverse repo under $10bn');
  // State-dependent: the same surge is 완충 없이 급증 with the reverse repo held at its floor, 역레포가 받친 급증 above it.
  const rrpDays = sessions('2026-09-01', 40);
  const bufferOf = (level, lastLevel = level) => plumbingRead(mhOf({ treasuryAccount: obs(weeks, (i, last) => (i === last ? 950 : 800) * 1000, 'usd-millions'), reverseRepo: obs(rrpDays, (i, last) => (i === last ? lastLevel : level), 'usd-billions') }));
  ok(bufferOf(5).buffer === 'empty' && bufferOf(5).surge === 'bare' && bufferOf(50).buffer === 'present' && bufferOf(50).surge === 'cushioned', 'v60.72 plumbing: a $150bn TGA week weighs as 완충 없이 급증 only with the reverse repo held at or under $10bn');
  ok(bufferOf(50, 5).buffer === 'present' && bufferOf(10).buffer === 'empty', 'v60.72 plumbing: one print at the floor is not a held empty buffer; $10bn itself is the floor');
  const { fundingCalendar } = await load('src/domain/macro/funding-plumbing.js');
  const cal = fundingCalendar(Date.parse('2026-11-29T03:00:00Z'));
  ok(cal.map((row) => `${row.kind}:${row.date}`).join() === 'expiry:2026-12-18,quarter-end:2026-12-31', 'v60.72 funding calendar: the third-Friday expiry and the quarter-end within the coming weeks, in date order');
  ok(fundingCalendar(NaN).length === 0, 'v60.72 funding calendar: no clock, no calendar');

  // ── Oil: monthly average × months held ──
  const { oilSustain } = await load('src/domain/macro/oil-sustain.js');
  const oilDays = sessions('2026-08-01', 80); // August to mid-November: November is the month in progress
  const oilOf = (byMonth) => oilSustain(oilDays.map((date) => ({ date, brent: byMonth[date.slice(5, 7)] ?? 80 })));
  ok(oilOf({ '08': 105, '09': 105, 10: 90 }).state === 'below' && oilOf({ '09': 105, 10: 110 }).state === 'drag' && oilOf({ '09': 105, 10: 110 }).held === 2, 'v60.72 oil: Brent averaging $100 or more two completed months in a row is 성장 감속; a month back under it resets');
  ok(oilOf({ '09': 150, 10: 150 }).state === 'recession' && oilOf({ '09': 90, 10: 90, 11: 150 }).state === 'below', 'v60.72 oil: $140 held two months is 침체 위험; the month in progress is never counted');

  // ── Labour ladder and unemployment split ──
  const { laborLadder, unemploymentSplit } = await load('src/domain/macro/labor-ladder.js');
  const months = Array.from({ length: 26 }, (_, i) => new Date(Date.UTC(2024, 8 + i, 1)).toISOString().slice(0, 10));
  const monthly = (fn) => ({ unit: 'thousands', observations: months.map((date, i) => [date, fn(i)]) });
  const base = { jobOpenings: monthly((i) => 8000 - i * 20), hourlyEarnings: monthly((i) => 30 * 1.004 ** Math.min(i, 13) * 1.002 ** Math.max(0, i - 13)), jobHires: monthly((i) => 5500 - i * 10), jobLayoffs: monthly(() => 1600) };
  ok(laborLadder(mhOf(base)).stage === 3, 'ladder: openings, hiring and wage growth down with layoffs flat is stage 3');
  ok(laborLadder(mhOf({ ...base, jobOpenings: monthly((i) => 7000 + i * 20) })).stage === 0, 'ladder: wage growth slowing while openings rise is before stage 1 (steps run in order)');
  ok(laborLadder(mhOf({ ...base, jobLayoffs: monthly((i) => 1500 + i * 15) })).stage === 5, 'ladder: JOLTS layoffs rising on the year is stage 5');
  ok(laborLadder(mhOf({})).state === 'unknown', 'ladder: no series, no stage');
  // The ladder's 5단계 is the 성장 axis's burden leg: the 고용 chapter's stage and the axis it heads cannot part.
  const { buildMacroRead } = await load('src/domain/macro/macro-read.js');
  const payrolls = { unit: 'thousands', observations: months.map((date, i) => [date, 150000 + i * 150]) };
  const unemployment = { unit: 'percent', observations: months.map((date) => [date, 4.1]) };
  const growthOf = (extra) => buildMacroRead({ macroHistory: mhOf({ payrolls, unemployment, ...extra }) }).axes.find((axis) => axis.id === 'growth');
  const surging = { ...base, jobLayoffs: monthly((i) => 1500 + i * 15) };
  ok(growthOf(base).state === 'favorable' && growthOf(surging).state === 'burden' && laborLadder(mhOf(surging)).stage === 5, 'v60.71 JOLTS layoffs up on the year: ladder 5단계 and the 성장 axis 부담 together');
  ok(/해고 급증/.test(growthOf(surging).evidence[0][1]), 'v60.71 the 성장 burden names 해고 급증 as its reason');

  const pair = (a, b) => ({ observations: [[months.at(-2), a], [months.at(-1), b]] });
  const split = unemploymentSplit(mhOf({ unemployed: pair(7000, 7300), laborForce: pair(170000, 171500), unemployment: pair(4.1, 4.3), reentrants: pair(1500, 1600) }));
  const exact = (7300 / 171500 - 7000 / 170000) * 100;
  ok(Math.abs(split.numeratorPp + split.denominatorPp - exact) < 1e-9 && Math.abs(split.changePp - split.publishedPp) <= 0.1 + 1e-9, 'split: the two legs add up to the rate change of the same two months (published rates round to 0.1)');
  ok(split.kind === 'entry', 'split: a rise with the labour force and re-entrants up is 참여 늘며 상승');
  ok(unemploymentSplit(mhOf({ unemployed: pair(7300, 7000), laborForce: pair(171500, 170000) })).kind === 'exit', 'split: a fall with the labour force shrinking is 이탈하며 하락');
  ok(unemploymentSplit(mhOf({ unemployed: pair(7000, 7300), laborForce: { observations: [[months.at(-3), 170000], [months.at(-2), 171500]] } })) === null, 'split: legs of different months are not split');

  // ── Expectations anchor ──
  const { expectationsAnchor } = await load('src/domain/macro/expectations-anchor.js');
  const daily = sessions('2026-08-03', 30);
  const market = (b) => obs(daily, (i, last) => (i >= last - 20 ? 2.3 + (b / 100) * (i - (last - 20)) / 20 : 2.3));
  const surveyRows = (pre, before, now) => ({ observations: [['2017-06-01', pre], ['2026-07-01', before], ['2026-08-01', now]] });
  ok(expectationsAnchor(mhOf({ fiveYearForward: market(15), michInflation5y: surveyRows(2.6, 3.2, 3.4) })).state === 'watch', 'anchor: market and survey both rising is 탈앵커링 감시');
  ok(expectationsAnchor(mhOf({ fiveYearForward: market(15), michInflation5y: surveyRows(2.6, 3.4, 3.3) })).state === 'one', 'anchor: the market leg alone is not 감시');
  ok(expectationsAnchor(mhOf({ breakeven10: market(2), michInflation5y: surveyRows(2.6, 2.3, 2.5) })).state === 'anchored', 'anchor: a survey rise inside its pre-pandemic range does not count');
  ok(expectationsAnchor(mhOf({ fiveYearForward: market(15) })).state === 'unknown', 'anchor: without the survey there is no anchor state');

  // ── Credit reach down the ladder ──
  const { creditContagion } = await load('src/domain/briefing/credit-reading.js');
  const oas = sessions('2026-08-03', 30);
  const tier = (a, moveBp, dates = oas) => ({ observations: dates.map((date, i) => [date, i >= dates.length - 21 ? a + moveBp / 100 * (i - (dates.length - 21)) / 20 : a]) });
  const ladder = (moves, igDates) => creditContagion(mhOf({ igOas: tier(0.9, moves.ig, igDates), bbOas: tier(2, moves.bb), bOas: tier(3.2, moves.b), cccOas: tier(9, moves.ccc) }));
  ok(ladder({ ig: 0, bb: 0, b: 0, ccc: 120 }).state === 'selective', 'credit: CCC widening alone is 선별');
  ok(ladder({ ig: 0, bb: 20, b: 40, ccc: 120 }).state === 'contagion', 'credit: B and BB following is 전염');
  ok(ladder({ ig: 10, bb: 20, b: 40, ccc: 120 }).state === 'broad', 'credit: investment grade joining is 시장 전체');
  ok(ladder({ ig: 0, bb: 0, b: 0, ccc: 30 }).state === 'quiet', 'credit: CCC under its floor is 조용');
  ok(ladder({ ig: 0, bb: 0, b: 0, ccc: 120 }, oas.slice(0, -1)) === null, 'credit: a tier on another end date gives no state');

  // ── Oil and rates rising together ──
  const { oilShockKind, buildMacroChapters } = await load('src/domain/macro/macro-chapters.js');
  ok(oilShockKind({ oil20: 8, ten20Bp: 15, be20Bp: 2, coreUp: false, laborStage: 1 }) === 'supply', 'oil: core steady, breakeven fixed, labour slowing is 공급 충격');
  ok(oilShockKind({ oil20: 8, ten20Bp: 15, be20Bp: 12, laborStage: 1 }) === 'spread' && oilShockKind({ oil20: 8, ten20Bp: 15, be20Bp: 0, coreUp: true }) === 'spread', 'oil: breakeven past the line or core re-accelerating is 물가 확산');
  ok(oilShockKind({ oil20: 8, ten20Bp: 5, be20Bp: 0, laborStage: 3 }) === null, 'oil: the rule reads only oil and the 10-year rising together');

  // ── Structure: the liquidity cards are the 자금 배관 chapter; the ladder notes left the scenario reference text ──
  const { buildLiquidityGrowthGroups } = await load('src/domain/macro/liquidity-growth.js');
  const mh = mhOf({ sofr: obs(days, () => 3.95), reverseRepo: obs(days, () => 0.4, 'usd-billions'), fedBalanceSheet: obs(weeks, () => 6.7e6, 'usd-millions'), treasuryAccount: obs(weeks, () => 9e5, 'usd-millions') });
  const chapter = buildMacroChapters({ macroHistory: mh }).chapters.find((row) => row.id === 'plumbing');
  ok(chapter && !chapter.verdicts.some((item) => item.id === 'plumbing') && chapter.waitingRows?.some(([label]) => label === '단기 자금 금리 차(SOFR − IORB) 판정') && !buildLiquidityGrowthGroups(mh).some((group) => group.id === 'liquidity'), 'structure: 자금 배관 chapter with a verdict replaces the liquidity card group');
  ok(chapter.tanks?.map((tank) => tank.id).join() === 'reserves,tga,rrp' && chapter.tanks[0].text === '수집 대기' && chapter.tanks[2].low === true, 'v60.71 자금 배관 draws the three tanks; reserves unpublished wait, a reverse repo under the risk-week line is the empty buffer');
  // One factor, one chapter: the head is the axis row, the chapters run risk → hold → direction, the release cards belong to a chapter.
  const axisRows = [{ id: 'credit', title: '신용', state: 'neutral', stateLabel: '중립' }, { id: 'growth', title: '성장', state: 'favorable', stateLabel: '양호' }, { id: 'policy', title: '통화정책', state: 'neutral', stateLabel: '중립' }];
  const { CHAPTER_GROUPS, CHAPTER_INDICATORS, macroVerdictLines } = await load('src/domain/macro/macro-chapters.js');
  const order = CHAPTER_GROUPS.flatMap((group) => group.chapters);
  ok(order.slice(0, 3).join() === 'credit,plumbing,volatility' && order.indexOf('labor') < order.indexOf('inflation'), 'v60.71 chapters follow the question: risk (credit, plumbing, volatility), then hold, then direction');
  const headed = buildMacroChapters({ macroHistory: mh, axes: axisRows });
  ok(headed.chapters.every((row) => (row.heads || []).every((axis) => axisRows.includes(axis))) && headed.chapters.map((row) => row.id).join() === order.filter((id) => headed.chapters.some((row) => row.id === id)).join(), 'v60.71 every head is the axis row itself, chapters in question order');
  // A chapter's 다음 확인 names a release or an event; a bare cadence word ("매일") is not a condition and is left out.
  const hyDays = sessions('2026-08-03', 30);
  const creditChapter = buildMacroChapters({ macroHistory: mhOf({ hyOas: obs(hyDays, (i) => 3 + i / 100) }) }).chapters.find((row) => row.id === 'credit');
  ok(creditChapter && (creditChapter.next == null || /는지$/.test(creditChapter.next)), `v60.86 the credit chapter's next check is a condition, not a cadence word: ${creditChapter?.next}`);
  ok(headed.chapters.every((row) => !/^(매일|매주|매월)$/.test(String(row.next || '').trim())), 'v60.86 no chapter next check is a bare cadence word');
  const allIds = Object.values(CHAPTER_INDICATORS).flat();
  ok(new Set(allIds).size === allIds.length, 'v60.71 each release card belongs to one chapter');
  ok(macroVerdictLines({ chapters: [{ title: '고용 — 둔화 단계', heads: [axisRows[1]], verdicts: [{ name: '노동', label: '1단계 전' }], now: 'x' }] })[0].includes('성장 양호 · 근거 노동 1단계 전'), 'v60.71 the AI line carries the head axis and the bridge words');
  // The contagion stage is the one CCC reading in the credit sentence.
  const { creditReading } = await load('src/domain/briefing/credit-reading.js');
  const calm = { state: 'neutral', hyBp: 300, hy5: 0, hy20: 5, cause: {}, lowerRated: true };
  ok(!/CCC/.test(creditReading(calm)) && creditReading(calm, { reach: { state: 'selective', label: '선별' } }).endsWith('등급별 번짐: 선별.'), 'v60.71 the CCC tail and 60-observation sentences are gone; the contagion stage speaks');
  const { BRANCH_NOTES } = await load('src/domain/scenarios/macro-crossroads.js');
  ok(!BRANCH_NOTES.slowdown.checks.some((text) => /노동 둔화 단계|재진입자/.test(text)), 'structure: the ladder is a rule, not a scenario reference note');

  // ── One topic at a time: 이전/다음 step through the topics and a repaint keeps the chosen one ──
  // v60.85 (DESIGN §1.8): the sideways topic tab row is gone; the 요약 rows and each topic's 이전/다음 pick the topic.
  const { createFakeDocument } = await load('scripts/lib/fake-dom.mjs');
  const { renderMacroChapters } = await load('src/ui/components/macro-chapters.js');
  const doc = createFakeDocument();
  const make = doc.createElement;
  const focusCalls = [];
  doc.createElement = (tag) => { const node = make(tag); node.focus = (options) => { focusCalls.push(options); doc.activeElement = node; }; return node; };
  const top = doc.createElement('div'); top.className = 'mk-macro-top';
  doc.getElementById('page-macro').append(top);
  const chapterRoot = { _aioMacroHistory: { ...mh, generatedAt: 'a' }, _aioMarketDay: null, fetch: () => Promise.reject(new Error('offline')) };
  renderMacroChapters({ documentRef: doc, root: chapterRoot });
  const section = () => doc.getElementById('macro-chapters');
  const shownCards = () => (section().querySelector('.mx-chapters__grid')?.children || []).filter((card) => !card.hidden);
  ok(!section().querySelectorAll('[role="tab"]').length && shownCards().length === 1, `v60.85 no topic tab row; one topic card shows: ${shownCards().length}`);
  // The fixture builds one topic, so its 이전/다음 are both hidden (no step to a topic that is not there).
  const chosen = chapterRoot.__aioMacroTopic;
  const steps = shownCards()[0]?.querySelector('.mx-ch__step')?.children || [];
  ok(chosen && shownCards()[0]?.dataset.chapter === chosen && steps.length === 2 && steps.every((button) => button.hidden), `v60.85 the shown topic is the chosen one; a single topic has no 이전/다음: ${chosen}`);
  chapterRoot._aioMacroHistory = { ...mh, generatedAt: 'b' };
  renderMacroChapters({ documentRef: doc, root: chapterRoot });
  ok(shownCards().length === 1 && shownCards()[0].dataset.chapter === chosen && !focusCalls.length, 'v60.85 a repaint keeps the chosen topic and leaves focus alone');
  await new Promise((resolve) => setTimeout(resolve, 0));

  // v60.85 매크로 › 금리 printed 2년 +8bp (10/29→11/27, the real-yield cut) beside 금리와 환율's +18bp (10/30→11/30): only the
  // 10-year split shares a cut; the 2-year reads its own last date, the same 20-session move as the curve.
  {
    const { buildMacroChapters: build } = await load('src/domain/macro/macro-chapters.js');
    const { curveDynamics } = await load('src/domain/macro/rates-fx.js');
    const span = sessions('2026-10-01', 30);
    const legs = span.slice(0, -1);
    const twoMh = mhOf({ dgs10: obs(legs, (i) => 4 + i / 200), realYield10: obs(legs, (i) => 1.8 + i / 300), breakeven10: obs(legs, (i) => 2.2 + i / 600),
      dgs2: obs(span, (i) => 3.5 + i / 100) });
    const chapter = build({ macroHistory: twoMh }).chapters?.find?.((row) => row.id === 'rates') ?? build({ macroHistory: twoMh }).find?.((row) => row.id === 'rates');
    const bar = chapter?.viz?.points?.find((point) => point.x === '2년')?.value;
    const curve = curveDynamics(twoMh);
    const row = chapter?.detail?.find(([label]) => label === '2년 (FRED)')?.[1] || '';
    const last = span.at(-1);
    ok(curve && Math.round(bar) === curve.shortBp && row.includes(`(${Number(last.slice(5, 7))}/${Number(last.slice(8, 10))})`),
      `v60.85 the rates chapter's 2-year reads its own last date and the curve's 20-session move: ${JSON.stringify({ bar, curve: curve?.shortBp, row })}`);
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  await run({ root, load: (rel) => import(pathToFileURL(path.join(root, rel)).href), fail: (msg) => { throw new Error(msg); } });
  console.log('unit-cases macro-chapters: PASS');
}
