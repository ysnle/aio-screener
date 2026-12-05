// The tokenizer, sentence rule and ratchet of scripts/lib/screen-structure.mjs (scripts/ci-screen-structure-check.mjs), and
// the rendered-name scan of src/domain/content/display-names.js.
export default async function run({ load, fail }) {
  const { numberTokens, countNumbers, segmentsOf, sentencesOf, ratchetWorse, hardLimits, crossRouteDuplicates } = await load('scripts/lib/screen-structure.mjs');
  const { renderedNameHits, seriesName, factorTallyName, reboundStageName } = await load('src/domain/content/display-names.js');
  const kinds = (text) => numberTokens(text).map((t) => `${t.text}:${t.kind}`).join(' ');
  const eq = (got, want, msg) => { if (got !== want) fail(`screen-structure ${msg}: got ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };

  // Numbers count; dates, clock times, names and codes do not.
  eq(countNumbers('12/1 반도체(SOX) +4.7%, 나스닥 100 +1.7%, S&P 500 +0.8%, 동일가중 +0.4%.'), 4, 'the headline counts four moves, not the date or the index names');
  eq(kinds('12/10(목) 04:00 KST'), '12/10:date 04:00:date', 'a day and a clock time are dates');
  eq(kinds('2026-12-01 19:22 수집, 2026년 3분기, 12월 1일 10시'), '2026-12-01 19:22:date 2026년:date 3분기:date 12월 1일:date 10시:date', 'ISO, Korean dates, fiscal quarters and clock hours are dates');
  eq(countNumbers('72시간 16건'), 2, '72시간 is a duration, not a clock hour');
  eq(kinds('반등 단계 3/6: 확인 상승일'), '3/6:number', 'a stage fraction after 단계 is a number');
  eq(kinds('5/5개 확인'), '5/5:number', 'a fraction before a counter word is a number');
  eq(kinds('11/20 저점'), '11/20:date', 'month/day is a date');
  eq(kinds('13/40'), '13/40:number', 'a slash pair that cannot be a date is a number');
  eq(kinds('H100 GB200 FY2026 Q3 13F 10-K 005930'), 'H100:code GB200:code FY2026:code Q3:code 13:code 10-K:code 005930:code', 'model names, fiscal labels, filing forms and KRX codes are codes');
  eq(kinds('13bp 2.3x -6.1% 1,234.5 D-3'), '13:number 2.3:number -6.1:number 1,234.5:number -3:number', 'units (bp, x) stay with their number');
  eq(kinds('러셀2000 0.54%, 미 10년 금리 13bp, 10년물 5.05%, 200일선 위'), '러셀2000:name 0.54:number 10년:name 13:number 10년물:name 5.05:number 200일선:name', 'index names, bond tenors and moving averages are names');
  eq(countNumbers(''), 0, 'empty text has no numbers');

  // Sentences end in . ! ? or a predicate ending, carry Hangul and are at least 12 characters; labels are fragments.
  eq(sentencesOf('주도주가 시장 전체보다 더 올랐습니다. 광통신/포토닉스 상승 금리 칩').length, 1, 'a label after a sentence is a fragment');
  eq(sentencesOf('10년 금리는 중립이라 보태지 않았다').length, 1, 'a predicate ending without a period is a sentence');
  eq(segmentsOf('VIX 22.0').every((s) => !s.sentence), true, 'a short Latin strip is not a sentence');
  eq(sentencesOf('S&P 500 +0.8%, 나스닥 100 +1.7%, 동일가중 +0.4%.').length, 1, 'a number line ending in a period is a sentence');

  // Ratchet: counts exact, layout measures with tolerance; hard limits; duplicates across routes only.
  const base = { blocks: 7, screens: 3, charsAbove: 1000, longSentences: 2, navLayers: 2 };
  eq(ratchetWorse(base, { ...base, screens: 3.2, charsAbove: 1029 }).length, 0, 'small layout drift is inside the tolerance');
  eq(ratchetWorse(base, { ...base, blocks: 8, longSentences: 3 }).map((w) => w.measure).join(), 'blocks,longSentences', 'a count that rises is worse');
  const limits = hardLimits({ blocks: 8, headlineNumbers: 2, longSentences: 0, navLayers: 3, hScrollBlocks: 1 }, 'phone');
  eq(limits.filter((r) => !r.met).length, 3, 'blocks, nav layers and phone h-scroll fail their limits');
  eq(hardLimits({ blocks: 1, headlineNumbers: 0, longSentences: 0, navLayers: 1, hScrollBlocks: 4 }, 'desktop').every((r) => r.met), true, 'h-scroll is judged on phone only');
  const s = '같은 문장이 두 화면에 그대로 나오면 한 화면만 소유해야 합니다 그리고 다른 화면은 링크합니다.';
  eq(crossRouteDuplicates([{ key: 'home', route: 'home', segments: [s] }, { key: 'signal-now', route: 'signal', segments: [s] }]).length, 1, 'one sentence on two routes is one duplicate');
  eq(crossRouteDuplicates([{ key: 'ticker-A', route: 'ticker', segments: [s] }, { key: 'ticker-B', route: 'ticker', segments: [s] }]).length, 0, 'the same route under two subjects is not a duplicate');

  // The ratchet compares only on the pinned data the baseline was measured on.
  const { sameBaselineData } = await load('scripts/lib/screen-structure.mjs');
  const pin = 'b9beb9a8df683c64d9bdab092e8dac4b59cebae6';
  eq(sameBaselineData(`pinned fixture ${pin}`, pin), true, 'the same pinned commit keeps the ratchet');
  eq(sameBaselineData(`pinned fixture ${pin}`, null), false, 'working-tree data (no pin) skips the ratchet');
  eq(sameBaselineData(`pinned fixture ${pin}`, '0'.repeat(40)), false, 'another pin skips the ratchet');
  eq(sameBaselineData('pinned commit not in clone; working-tree public-data', null), false, 'a baseline measured on unpinned data never ratchets');

  // A closed fold's body is not face content (Chromium keeps boxes for it); its summary is; an open fold's body is.
  const { foldedOut } = await load('scripts/lib/screen-structure.mjs');
  const node = (tagName, parentElement = null, open = false) => ({ tagName, parentElement, open });
  const page = node('DIV');
  const closed = node('DETAILS', page, false);
  const closedSummary = node('SUMMARY', closed);
  const closedBody = node('DIV', closed);
  const deep = node('SPAN', node('TD', node('TABLE', closedBody)));
  const inSummary = node('SPAN', closedSummary);
  const open = node('DETAILS', page, true);
  const openBody = node('P', open);
  const nestedClosed = node('DETAILS', openBody, false);
  eq(foldedOut(closedBody), true, 'the body of a closed fold is folded out');
  eq(foldedOut(deep), true, 'a cell deep inside a closed fold is folded out');
  eq(foldedOut(closedSummary) || foldedOut(inSummary), false, 'the summary of a closed fold (and its text) is on the face');
  eq(foldedOut(closed), false, 'a closed fold itself shows (its summary line)');
  eq(foldedOut(openBody), false, 'the body of an open fold is on the face');
  eq(foldedOut(node('B', node('DIV', nestedClosed))), true, 'a closed fold inside an open one still folds its body');

  // Empty states: a short line saying nothing is there; a line carrying a figure, or a table cell, is not one.
  const { emptyStateText } = await load('scripts/lib/screen-structure.mjs');
  eq(emptyStateText('발표된 실적이 아직 없습니다'), true, 'a no-content line is an empty state');
  eq(emptyStateText('12/3 이후 공시 없음'), true, 'a date does not make an empty line a reading');
  eq(emptyStateText('11/18 종가 기준 일봉 값 없음'), true, 'a dated no-value line is an empty state');
  eq(emptyStateText('불러오는 중'), true, 'a loading line is an empty state');
  eq(emptyStateText('다음 분기 매출 가이던스 8.1억~8.2억 달러, 이번 분기 대비 +4.5%, 시장 예상과 비교 자료 없음'), false, 'a reading with figures that names one missing comparison is not an empty state');
  eq(emptyStateText('미국 종목만, 순위와 21거래일 뒤 수익률의 순위상관, 0 = 관계 없음'), false, 'a legend with a figure is not an empty state');
  eq(emptyStateText('규모(과거 발행주식 수 자료 없음)', true), false, 'a table cell is the row\'s value, not an empty state');
  eq(emptyStateText('상위 20% 종목'), false, 'a line without an empty word is not an empty state');

  // Display names.
  eq(seriesName('sox'), '반도체(SOX)', 'the SOX index is named 반도체(SOX)');
  eq(seriesName('soxx'), 'SOXX(ETF)', 'a fund is named by its symbol and ETF');
  eq(factorTallyName('매크로', 6, 3), '매크로 요인 6개 중 부담 3개', 'a tally names subject and list size');
  eq(reboundStageName(3, 6, '확인 상승일'), '반등 단계 3/6: 확인 상승일', 'the rebound stage name');
  const hits = renderedNameHits({ texts: ['나스닥100 +1.7%', '반도체(SOXX) +5.0%', '매크로 6요인 중', 'SOXX +5.0%', '반도체(SOX) +4.7%'], headings: ['AI 조사', 'AI 읽기'] });
  eq(hits.map((h) => h.id).join(), 'ndx-spacing,index-name-on-fund,bare-factor-count,ai-block-name', 'each retired spelling is found once, the registry names are not');

  // v60.86 head rank: the [data-headline] element holds one sentence; the head-rank split cuts where the harness counts.
  const { faceWordFailures } = await load('scripts/lib/screen-structure.mjs');
  const two = '12/2 미국 정규장은 주도주만 내렸습니다. 다음 확인은 12/4 고용보고서입니다.';
  eq(faceWordFailures({ heads: [two], terms: {} }).map((f) => f.rule).join(), 'd-one-sentence', 'a head-rank element with two sentences fails');
  eq(faceWordFailures({ heads: ['12/2 미국 정규장은 주도주만 내렸습니다.'], terms: {} }).length, 0, 'one sentence passes');
  eq(faceWordFailures({ heads: ['예상을 넘긴 실적 14건 중 13건이 발표 뒤 첫 거래일에 내려, 숫자가 좋아도 주가가 받쳐지지 않는 실적 시즌입니다.'], terms: {} }).map((f) => f.rule).join(), 'e-head-length', 'v60.86 a head sentence over 45 characters fails (the reason belongs in the lede)');
  eq(faceWordFailures({ heads: ["지금 가장 가까운 시나리오는 '달러 급등'입니다(조건 4개 중 3개)."], terms: {} }).length, 0, 'a closing parenthetical after the predicate is part of the sentence');
  eq(faceWordFailures({ heads: ['나스닥 100 -0.6%, S&P 500 -0.04% (12/2)'], terms: {} }).map((f) => f.rule).join(), 'c-rule-head', 'a figure strip is not a rule sentence');
  const { firstSentenceEnd } = await load('src/ui/behaviors/head-rank.js');
  const at = firstSentenceEnd(two);
  eq(sentencesOf(two.slice(0, at)).length === 1 && sentencesOf(two.slice(at)).length === 1, true, 'the split leaves one sentence at head rank and the rest for the lede');
  eq(firstSentenceEnd('S&P 500 +0.8%. 나스닥 100 +1.7%'), -1, 'no split before a Hangul sentence of 12 characters');
  eq(firstSentenceEnd('금리 3.1%로 올랐고 부담이 커졌습니다.'), -1, 'a decimal point is not a sentence end; one sentence is not split');
}
