// 시장 상태 · 시장 폭 · 투자 심리 faces (DESIGN §6.1-5/8): the factor cells say their distance in plain words with %p on
// the face, the verdict's factors carry one name on every screen, and no cell or head says what the screen does not count.
export default async function run({ load, fail }) {
  const ok = (cond, msg, detail) => { if (!cond) fail(detail === undefined ? msg : `${msg}: ${JSON.stringify(detail)}`); };
  const regime = await load('src/ui/components/market-regime.js');
  const names = await load('src/domain/content/display-names.js');

  // A factor cell's distance: the size and the side in words, bp shown as %p, a VIX point named (12/3: "부담까지 +30bp",
  // "양호까지 -0.4pt", "중립까지 -2%p" on the face).
  const d = (value, text, towardLabel, extra = {}) => ({ value, text, towardLabel, label: `${towardLabel}까지 ${text}`, ...extra });
  ok(regime.distanceFace(d(30, '+30bp', '부담')) === '0.30%p 더 오르면 부담', 'v60.86 a credit distance in %p with its side in words', regime.distanceFace(d(30, '+30bp', '부담')));
  // `short` is the line ("VIX 18"), the subject names the index: 12/3 printed "VIX 18 0.4 더 내리면 양호".
  const vix = d(-0.4, '-0.4pt', '양호', { short: 'VIX 18', subject: 'VIX가' });
  ok(regime.distanceFace(vix) === 'VIX 0.4 더 내리면 양호', 'v60.86 a VIX distance names the index, not its line', regime.distanceFace(vix));
  ok(regime.distanceFace(d(-2, '-2%p', '중립')) === '2%p 더 내리면 중립', 'v60.86 a breadth distance in words');
  ok(regime.distanceFace(d(-8, '-8bp', '중립')) === '0.08%p 더 내리면 중립', 'v60.86 a 10-year distance in %p');
  ok(regime.distanceFace(null) === '', 'v60.86 no distance, no words');

  // One name for the verdict's factor count on 시장 상태 and 오늘 (12/3: "시장 상태 요인 …" beside "미국 요인 …").
  ok(names.verdictTallyName(6, 3) === '판정 요인 6개 중 부담 3개', 'v60.86 the verdict tally names its factors once', names.verdictTallyName(6, 3));

  // Foreign investors' KOSPI flow, both windows in one owner (12/2: +6.0조 over five sessions, -5.4조 over twenty; 환율 said
  // "20거래일 순매도" while 시나리오·한국 said "외국인은 사고 있어").
  const { foreignFlowRead } = await load('src/domain/market/korea/foreign-flow-read.js');
  const view = (sum5, sum20) => ({ state: 'ok', markets: [{ id: 'kospi', date: '2026-12-02', stale: false, rows: [{ id: 'foreign', value: 10000 }], trends: [{ id: 'foreign', sum5, sum20 }] }] });
  const turned = foreignFlowRead(view(60000, -54000));
  ok(turned?.clause === '외국인은 최근 5거래일 코스피를 순매수했지만 20거래일로는 순매도' && turned.turnNote === '다만 최근 5거래일은 순매수로 돌아섰습니다.', 'v60.86 the foreign read names both windows', turned);
  ok(turned.short.length <= 20, 'v60.86 the foreign link state is at most 20 characters', turned.short);
  ok(foreignFlowRead(view(5, 9))?.clause === '외국인은 최근 5거래일과 20거래일 모두 코스피를 순매수' && foreignFlowRead(view(5, 9)).turnNote === '', 'v60.86 one side over both windows says so once');
  ok(foreignFlowRead({ state: 'loading' }) === null, 'v60.86 no flows, no foreign read');

  // A bridge sentence stands on its owner screen only; the other screen gets its own clause and a link line (12/3: the
  // dollar-against-Korea sentence stood verbatim on 시나리오 and 한국, the leaders-breadth one on 오늘 and 시장 폭).
  const { bridgesFor } = await load('src/domain/market/story/bridges.js');
  const input = { leadScenario: 'dollarsurge', wonStrong: true, foreignBuy: true, foreign: turned };
  const korea = bridgesFor('signal-korea', input).find((row) => row.id === 'dollar-korea');
  const story = bridgesFor('signal-story', input).find((row) => row.id === 'dollar-korea');
  // The 한국 head line (koreaHeadWhy) states both windows; the bridge under it does not repeat them (12/3 replay: twice).
  ok(/외국인 5거래일 순매수로, 달러 급등 시나리오의 한국 쪽 고리/.test(korea?.said || '') && !/20거래일/.test(korea.said) && !korea.link, 'v60.86 한국 owns the dollar-against-Korea sentence, without repeating the head\'s windows', korea);
  ok(story && story.said !== korea.said && story.link?.route === 'signal' && story.link.view === 'korea' && /^한국: 외국인 5일 순매수·20일 순매도 →$/.test(story.link.label), 'v60.86 시나리오 says its own clause and links to 한국', story);
  const breadth = bridgesFor('breadth', { shapeKey: 'split-up', advanceRatio: 0.6 })[0];
  const home = bridgesFor('home', { shapeKey: 'split-up', advanceRatio: 0.6 }).find((row) => row.id === 'leaders-breadth');
  ok(breadth?.said && !breadth.link && home?.link?.route === 'breadth' && home.said !== breadth.said, 'v60.86 시장 폭 owns the leaders-breadth sentence; 오늘 links to it', { breadth, home });

  // 한국 head's lede is korea-session-read.js's (scripts/unit-cases/korea-session-read.mjs): the day's flow first.

  // KR exports: a yoy over +50% reads as a multiple, with the working-day caveat (12/3: "+120.4%" alone).
  const { exportChangeWords } = await load('src/domain/market/korea/korea-policy.js');
  ok(/약 2\.2배/.test(exportChangeWords(120.4)) && /조업일수/.test(exportChangeWords(120.4)), 'v60.86 a big export yoy reads as a multiple', exportChangeWords(120.4));

  // 시장 폭: flows' count in words (no "조건 충족 1/3, 아직 성립 아님"), the share distance by side, the session's share.
  const { countWords } = await load('src/ui/components/market-structure.js');
  ok(countWords({ met: 1, total: 3, fit: '관찰' }) === '조건 3개 중 1개', 'v60.86 a flow count in words', countWords({ met: 1, total: 3 }));
  const board = await load('src/ui/components/breadth-board.js');
  ok(board.sessionShareText(0.64, '2026-12-02', { sp500: true }) === '12/2 하루 오른 종목은 S&P 500 종목의 64%로 절반 안팎입니다.' && board.sessionShareText(null, '2026-12-02') === '', 'v60.86 시장 폭 names the day\'s advance share', board.sessionShareText(0.64, '2026-12-02', { sp500: true }));

  // 투자 심리: a small move is not 0.0%, the rank window in months, ranks in words, the fund flows' so-what, the verdict link.
  const temp = await load('src/ui/components/market-temperature.js');
  ok(temp.dayChangeText(-0.04) === '-0.04%' && temp.dayChangeText(0) === '보합' && temp.rankWords(72) === '최근 3년 중 72%의 날보다 높음', 'v60.86 temperature tile and rank words', [temp.dayChangeText(-0.04), temp.rankWords(72)]);
  const senti = await load('src/ui/components/sentiment-board.js');
  ok(senti.sampleWords(164) === '최근 약 8개월' && senti.sampleWords(252) === '최근 1년', 'v60.86 the rank window in months, not sessions', senti.sampleWords(164));
  const { fundFlowRead } = await load('src/domain/market/sentiment/fund-flow-read.js');
  const flow = (label, value) => ({ label, asOf: '2026-11-18', value: { claims: [{ figures: [{ value }] }] } });
  const flows = fundFlowRead([flow('글로벌 주식형 펀드 주간 자금', 592), flow('글로벌 머니마켓펀드 주간 자금', -139), flow('채권형 펀드 주간 자금', -32)]);
  ok(flows === '11/18까지 한 주, 들어온 곳은 글로벌 주식형, 빠진 곳은 글로벌 머니마켓·채권형입니다. 앱 판단: 주식형에 들어오고 현금성·채권형에서 빠진, 위험을 더 지는 쪽의 한 주입니다.', 'v61.05 the fund flows say where money went; the lean never says money moved between funds', flows);
  const old = fundFlowRead([flow('글로벌 주식형 펀드 주간 자금', 592), flow('글로벌 머니마켓펀드 주간 자금', -139)].map((row) => ({ ...row, stale: true })));
  ok(old === '11/18까지 한 주, 들어온 곳은 글로벌 주식형, 빠진 곳은 글로벌 머니마켓이었습니다. 이후 주간 자료는 아직 없습니다.', 'v60.93 a week past its refresh window is told as that week', old);
  const { sentimentVerdictLink } = await load('src/domain/market/sentiment/sentiment-link.js');
  // The count is the verdict's tally (6), not the axes list (12/3 replay printed "요인 7개" beside "판정 요인 6개").
  const link = sentimentVerdictLink({ available: true, overall: '부담 우세', counts: { favorable: 1, neutral: 2, burden: 3 }, axes: [{ id: 'breadth', state: 'favorable', verdictLabel: '양호 · 빠르게 개선' }, {}, {}, {}, {}, {}, {}] }, { stateLabel: '중립' });
  const { sentimentNextCheck } = await load('src/domain/market/sentiment/sentiment-link.js');
  const nextCheck = sentimentNextCheck({ state: 'neutral', overheated: false, ready: 6, fear: 2 });
  ok(nextCheck === '심리가 중립인 이유는 공포 쪽이 6개 중 2개로 절반을 넘지 않아서이고, 4개가 되는지가 다음 확인입니다.' && sentimentNextCheck({ state: 'burden', ready: 6, fear: 4 }) === '공포 쪽이 6개 중 4개라 심리는 부담이고, 3개 이하로 줄어드는지가 다음 확인입니다.', 'v60.86 투자 심리 says why it is 중립 and what turns it; v61.00 부담 says what turns it back', nextCheck);
  const greedCheck = sentimentNextCheck({ state: 'neutral', overheated: true, ready: 6, fear: 0, greed: 4 });
  ok(greedCheck === '과열 쪽이 6개 중 4개라 심리가 들뜬 구간이고, 3개 이하로 식는지가 다음 확인입니다.', 'v61.18 투자 심리 overheated state keeps next check', greedCheck);
  const { sentimentMoveSaid } = await load('src/domain/market/sentiment/sentiment-link.js');
  const fgRows = [{ date: '2026-12-09', spx: 6800, fg: 28.6 }, { date: '2026-12-10', spx: 6602, fg: 24.2 }];
  ok(sentimentMoveSaid(fgRows, '2026-12-10') === '공포·탐욕 지수가 29에서 24로 내려간 것은 그날 S&P 500이 2.9% 내린 하락 때문입니다.' && sentimentMoveSaid(fgRows.map((row) => ({ ...row, fg: 30 })), '2026-12-10') === '', 'v61.00 투자 심리 head says why the gauge moved that session', sentimentMoveSaid(fgRows, '2026-12-10'));
  ok(link ==="심리 '중립'은 시장 상태 판정(요인 6개)에 넣지 않고 함께 보는 지표입니다. 판정은 '부담 우세', 그 요인 중 시장 폭은 '양호'입니다.", 'v60.86 투자 심리 ties to the verdict and 시장 폭', link);
}
