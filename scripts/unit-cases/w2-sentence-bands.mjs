// v61.02 review A-03 / A-12 / A-05 (stream w2-sentence-bands): a face word that sizes a share, a level's side or a range
// position is chosen from the value it describes (src/domain/content/value-bands.js), never fixed in the template; the
// app's own reading carries the app-reading label. Cases are the 12/10 sentences and the bands around them.
import { readFileSync } from 'node:fs';
import path from 'node:path';

export default async function run({ root, load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${detail})` : ''}`); };
  const vb = await load('src/domain/content/value-bands.js');
  const { claim, say } = await load('src/domain/shared/claim.js');

  // 1. Share words by threshold: 94% / 55% / 20% of members.
  ok(vb.shareWord(94) === '대부분' && vb.shareWord(55) === '절반 안팎' && vb.shareWord(20) === '일부' && vb.shareWord(97) === '거의 전부' && vb.shareWord(null) === '',
    'v61.02 a share word is the band of its value (94 대부분, 55 절반 안팎, 20 일부, 97 거의 전부)', [94, 55, 20, 97].map(vb.shareWord).join(','));
  ok(vb.shareSubject(94) === '종목 대부분이' && vb.shareSubject(97) === '거의 모든 종목이' && vb.shareOf(20) === '일부 종목' && vb.shareSubject(55) === '종목 절반 안팎이',
    'v61.02 a share as members takes its own particle', vb.shareSubject(94));

  // 2. A level held is watched for holding, a level lost for being taken back.
  ok(vb.lineWatch('SOXX', '50일선', 128.74, 156.23) === 'SOXX가 50일선을 되찾는지' && vb.lineWatch('SOXX', '50일선', 160, 156.23) === 'SOXX가 50일선 위를 지키는지'
    && vb.lineWatch('SOXX', '50일선', null, 156.23) === '', 'v61.02 the check on a line follows the side the value is on (12/10 SOXX -17.6% under its 50-day)', vb.lineWatch('SOXX', '50일선', 128.74, 156.23));
  ok(vb.rangeWord(48) === '가운데쯤' && vb.rangeWord(72) === '위쪽' && vb.rangeWord(20) === '아래쪽', 'v61.02 a range position reads by thirds');

  // 3. 시장 폭: the members that fell are sized from the advancing share — 6% up is 94% down, never "절반 이상".
  const words = await load('src/domain/content/screen-tie-words.js');
  const { creditRead } = await load('src/domain/macro/macro-chain.js');
  const expired = creditRead({ state: 'burden', research: { rows: [{ label: 'Sample CDS', record: '사상 최고', stale: true }] } });
  ok(!expired.names.length && !expired.text.includes('Sample'), 'a stale issuer observation must not be described as current');
  // A missing pair or small Nasdaq move says nothing about the magnitude of the S&P 500 move.
  for (const [screen, templates] of Object.entries(words.SCREEN_TIE_WORDS)) {
    for (const [key, text] of Object.entries(templates)) if (key.startsWith('flat:')) {
      ok(!/잔잔|크게 움직이지 않/.test(text), 'unclassified session must not imply quiet indexes', screen + key);
    }
  }
  const share = (value, label) => claim({ subject: 'breadth', measure: label, asOf: '2026-12-10', figures: [{ value, unit: 'share', basis: label, label }] });
  const breadthSaid = (key, up, above) => {
    const slots = { a: share(up, '상승 종목'), b: share(above, '50일선 위 종목') };
    return say(words.SCREEN_TIE_WORDS.breadth[key], { ...slots, ...words.screenTieWordSlots('breadth', slots) }).text;
  };
  ok(breadthSaid('down:neutral', 6, 43) === '종목 대부분이 함께 내린 날입니다(오른 종목 6%). 50일선 위 종목은 43%로 절반 안팎입니다.',
    'v61.02 the 12/10 시장 폭 head sizes 94% of members falling as 대부분', breadthSaid('down:neutral', 6, 43));
  ok(breadthSaid('down:neutral', 45, 43).startsWith('종목 절반 안팎이 함께 내린') && breadthSaid('down:narrow-neutral', 80, 50).startsWith('하락은 일부 종목에 몰렸습니다'),
    'v61.02 55% and 20% falling read 절반 안팎 and 일부', breadthSaid('down:narrow-neutral', 80, 50));
  ok(breadthSaid('flat:neutral', 50, 75).includes('75%로 대부분입니다') && !/절반 이상|절반 안팎입니다/.test(breadthSaid('flat:neutral', 50, 75)),
    'v61.02 a neutral axis with 75% above the 50-day line is not called 절반 안팎', breadthSaid('flat:neutral', 50, 75));
  ok(breadthSaid('up:narrow-favorable', 38, 64) === '상승이 일부 종목에 몰렸습니다(오른 종목 38%). 50일선 위 종목은 64%로 많습니다.'
    && breadthSaid('up:narrow-neutral', 45, 50).includes('45%') && !breadthSaid('up:narrow-neutral', 49, 42).includes('몰렸'), 'v61.02 a narrow day names its share (12/1 sentence unchanged)', breadthSaid('up:narrow-neutral', 45, 50));
  const fixed = Object.entries(words.SCREEN_TIE_WORDS.breadth).filter(([, text]) => /절반 이상|절반 안팎|일부|소수|전반|반쯤|절반쯤|\{b\}뿐|\{b\}로 적/.test(text)).map(([key]) => key);
  ok(!fixed.length, 'v61.02 no 시장 폭 sentence fixes a share word or sizes {b} without reading it', fixed.join(','));

  // 4. 금리: a neutral 10-year says its month and, near the top of its year, its level.
  ok(words.rateNeutralWords(-7, 0.7185) === '조금 내려왔지만 1년 범위 위쪽에 머뭅니다' && words.rateNeutralWords(20, 0.3) === '조금 올랐지만 부담 기준 아래입니다'
    && words.rateNeutralWords(2, null) === '한 달 새 거의 그대로입니다', 'v61.02 the neutral rates words follow the 20-session change and the year-range third', words.rateNeutralWords(-7, 0.7185));
  ok(!Object.values(words.SCREEN_TIE_WORDS.fxbond).some((text) => /부담은 없습니다|보태거나 덜지 않/.test(text)), 'v61.02 no neutral rates sentence declares no burden without reading the level');

  // 5. The 12/10 heads through the screen's reader (screen-tie.js passes the word slots and the axis position).
  const tie = await load('src/domain/market/story/screen-tie.js');
  const fixture = (name) => JSON.parse(readFileSync(path.join(root, 'scripts/fixtures/session-events-20261210', name), 'utf8'));
  // The fixture's closes and advance ratio; the 50-day share (43%) and the axes are the 12/10 regime's.
  const history = fixture('history.json').rows.filter((row) => row.date <= '2026-12-10').map((row) => (row.date === '2026-12-10' ? { ...row, breadth50: 43 } : row));
  const opening = { available: true, asOf: '2026-12-10', rows: { ndx: { moves: [null, -3.25] }, rsp: { moves: [null, -2.1] } } };
  const regime = { available: true, asOf: '2026-12-10', axes: [{ id: 'breadth', state: 'neutral' }, { id: 'rates', state: 'neutral', decidedBy: { position: 0.7185 } }], watchAxes: [] };
  const breadth = tie.screenTieOf('breadth', { opening, regime, history });
  ok(breadth?.said.text.startsWith('종목 대부분이 함께 내린 날입니다(오른 종목 6%).'), 'v61.02 12/10 시장 폭 head from the fixture', breadth?.said.text);
  const rates = tie.screenTieOf('fxbond', { opening, regime, history });
  ok(rates?.said.text.startsWith('주가는 내렸고 장기 금리는 조금 내려왔지만 1년 범위 위쪽에 머뭅니다.'), 'v61.02 12/10 금리 head from the fixture', rates?.said.text);

  // 6. 가격 온도: the cooling bridge reads the range third; 48% is 가운데쯤, never 위쪽.
  const { bridgesOf } = await load('src/domain/market/story/bridges.js');
  const cooling = (pos) => bridgesOf({ temperature: 'cold', rangePosition: pos }).find((row) => row.id === 'cooling-range')?.said || '';
  ok(/가운데쯤/.test(cooling(48)) && !/위쪽/.test(cooling(48)) && /위쪽/.test(cooling(72)) && cooling(20) === '',
    'v61.02 the cooling bridge says the 12/10 range (48%) as 가운데쯤', cooling(48));

  // 7. Theme stages: the month half reads the month (A-12).
  const stage = await load('src/domain/content/theme-stage-words.js');
  ok(stage.stagePlainClause('weak', 'US', { relative: { recent: 3.48, recentBand: 4.3 } }) === '6개월은 지수보다 뒤처져 있고 최근 한 달은 지수와 비슷합니다'
    && stage.stagePlainClause('weak', 'US') === '6개월과 최근 한 달 모두 지수보다 뒤처져 있습니다',
    'v61.02 a 후행 stage whose month is inside the band says the month is even (12/10 US 방산 +3.5%p)', stage.stagePlainClause('weak', 'US', { relative: { recent: 3.48, recentBand: 4.3 } }));
  ok(stage.stagePlainClause('rebound', 'US', { relative: { recent: 6, recentBand: 4.3 }, ret1m: -2 }).endsWith('최근 한 달은 지수보다 덜 내렸습니다')
    && stage.stagePlainModifier('leading', 'KR', { relative: { recent: -1, recentBand: 4.3 } }) === '3개월은 지수보다 앞서고 최근 한 달은 지수와 비슷한',
    'v61.02 개선 시도 with its own month down says it fell less, not that it rose');
  ok(stage.stageConditionPlain('조정이 무너지지 않음 (50일선 위 종목 60% 이상) 미충족') === '구성 종목 60% 이상이 50일선 위'
    && stage.stageConditionPlain('조정이 무너지지 않음 (50일선 위 종목 50% 이상) 미충족') === '구성 종목 절반 이상이 50일선 위', 'v61.02 the 50-day condition reads its own line');

  // 8. The app's reading is labelled (A-05).
  const { fundFlowRead } = await load('src/domain/market/sentiment/fund-flow-read.js');
  const flow = (label, value) => ({ label, asOf: '2026-12-03', value: { claims: [{ figures: [{ value }] }] } });
  const flows = fundFlowRead([flow('글로벌 주식형 펀드 주간 자금', 592), flow('글로벌 머니마켓펀드 주간 자금', -139)]);
  ok(flows.endsWith(`${vb.APP_READING}: 주식형에 들어오고 현금성·채권형에서 빠진, 위험을 더 지는 쪽의 한 주입니다.`), 'v61.02 the fund-flow lean is the app reading', flows);
  const tr = await load('src/domain/themes/theme-read.js');
  const read = tr.themeReadSaid({ subject: 'theme:US:x', ret1m: -4, asOf: '2026-12-10', revisions: { up: 1, down: 6, dir: 'down' } }).text;
  ok(read.endsWith(`. ${vb.APP_READING}: 실적이 꺾이는 하락입니다.`), 'v61.02 a theme month read as earnings is the app reading', read);
  ok(tr.themeRevisionRead({ up: 2, down: 9 }).includes(`. ${vb.APP_READING}: 실적 전망이 꺾이고`), 'v61.02 the revisions reading of the price is the app reading');
}
