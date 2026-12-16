// One head per view on 종목 / 재무 공시 / 스크리너 / 포트폴리오 (DESIGN of _artifacts/ux-audit-20261202 §6.1-1): two
// sentences and two figures at most, in plain words; labels on the face are Korean.
export default async function run({ load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(msg); };
  const sentences = (text) => String(text || '').split(/(?<=[가-힣)]\.)\s+(?=\S)/).filter(Boolean).length;
  const figures = (text) => (String(text || '').match(/[+-]?\d[\d,.]*\s*(?:%|배|번)/g) || []).length;

  // ── 종목 머리 ──
  const { stockHead, holdingWhySentence } = await load('src/domain/entity/stock-read-lead.js');
  const plainMove = stockHead({ symbol: 'MU', session: '2026-11-23', move: 19.04 });
  ok(plainMove?.text === '11/23 +19.0% 올랐습니다.', `v60.86 a head with nothing else known states the move as a sentence (${plainMove?.text})`);
  const flat = stockHead({ symbol: 'SPY', session: '2026-12-02', move: -0.03 });
  ok(flat?.text === '12/2 0.0% 보합이었습니다.', `v60.86 a move that prints 0.0% is 보합, not 내렸습니다 (${flat?.text})`);
  const caused = stockHead({ symbol: 'NVDA', session: '2026-12-02', move: -3.2, cause: { kind: 'ledger', text: '의회 청문회' }, theme: { label: '반도체', change: -1.0 }, index: { label: '나스닥 100', change: -0.5 } });
  ok(caused && /^12\/2 -3\.2%, 의회 청문회 소식에 내렸습니다\./.test(caused.text) && sentences(caused.text) <= 2 && figures(caused.text) <= 2, `v60.86 a ledger cause leads the head, two sentences and two figures at most (${caused?.text})`);
  ok(holdingWhySentence('NVDA', { kind: 'ledger', text: '의회 청문회' }) === 'NVDA는 의회 청문회 소식이 있었습니다.', 'v60.86 포트폴리오 head names why the top holding moved');
  ok(holdingWhySentence('NVDA', { kind: 'headline', text: 'x' }) === '', 'v60.86 a matched headline is the row\'s link, not the head');

  // ── The identity line under the name: the industry word, then the main reported segments ──
  const { storyIdentityLine } = await load('src/domain/entity/company-story.js');
  const nvda = { earnings: { segments: [{ name: 'Data Center', revenue: 115 }, { name: 'Edge Computing', revenue: 30 }, { name: 'Services', revenue: 4 }] } };
  ok(storyIdentityLine(nvda, '반도체') === '반도체 · 데이터센터·엣지 컴퓨팅', `v60.86 the identity line says the industry and the main segments (${storyIdentityLine(nvda, '반도체')})`);
  ok(storyIdentityLine({}, '반도체') === '반도체 업종' && storyIdentityLine({}, '') === '', 'v60.86 without segments the identity line is the industry word alone');
  ok(storyIdentityLine(nvda, '반도체').length <= 24, 'v60.86 the identity line stays within 24 characters');

  // ── Labels on the face ──
  const { metricFaceName } = await load('src/domain/content/display-names.js');
  ok(metricFaceName('희석 EPS, 비GAAP') === '주당순이익(일회성 항목 제외)', `v60.86 비GAAP 희석 EPS reads as a Korean label (${metricFaceName('희석 EPS, 비GAAP')})`);
  const { segmentKoreanName } = await load('src/domain/entity/segment-names.js');
  for (const name of ['Agentforce Apps', 'DS', 'DX']) ok(/[가-힣]/.test(segmentKoreanName({ name })), `v60.86 segment ${name} has a Korean name (${segmentKoreanName({ name })})`);

  // ── 재무 공시 and 개요: the verdicts in one sentence, the peer place with what it means ──
  const { verdictHead, fundamentalVerdicts } = await load('src/domain/fundamental/verdicts.js');
  const cashRead = (net, fcf, balance, shortTermInvestments = null) => fundamentalVerdicts({ symbol: 'TEST', marginCash: {
    state: 'ready', periodEnd: '2025-12-31', label: 'FY2025', ladder: [{ id: 'net', value: net }], capital: { fcf }, cash: { net: balance, shortTermInvestments }
  } })[0]?.said.text;
  ok([-1e8, 0, 1e8].every((gap) => cashRead(15, 1e8, gap, 2e8).includes('단기투자자산')), 'The comparison includes short-term investments on either side of net debt');
  const even = cashRead(0, 0, 0);
  ok(even && !/적자|많습니다|적습니다/.test(even), 'Zero earnings, cash flow and debt gap are not losses or imbalances: ' + even);
  ok(!cashRead(15, 1e8, -1e8).includes('보다 적습니다'), 'Net debt exactly equal to annual cash flow is not less');
  ok(/설비투자/.test(cashRead(15, 1e8, 2e8)) && /설비투자/.test(cashRead(-1, -1e8, -2e8)), 'Both signs explain the comparable cash-flow calculation');
  ok(verdictHead([]) === '', 'v60.86 no verdict, no head sentence (never a "cannot" line)');
  const { peerValuationWord } = await load('src/domain/fundamental/stock-lens.js');
  const fact = { id: 'fwdPe', vsMedian: -1, rank: 5, n: 9, tied: false };
  const heavy = peerValuationWord({ facts: [fact], strengths: [] });
  ok(/5번째로 높아, 이익에 비해 가격 부담이 무거운 편입니다\.$/.test(heavy || ''), `v60.86 above the median the place counts from the top and says the burden (${heavy})`);

  // ── 사후 검증 head: what the record means for using the list ──
  const { validationConclusion } = await load('src/ui/components/screener-validation.js');
  const head = validationConclusion({ samples: 11, wins: 5, distinguishable: false, state: 'neutral' });
  ok(/후보 목록은/.test(head) && sentences(head) <= 2 && figures(head) <= 2, `v60.86 사후 검증 head says how to use the list, two sentences (${head})`);

  // ── 스크리너 preset head: plain words, no factor jargon ──
  const { presetMarketTie } = await load('src/domain/screener/preset-lessons.js');
  ok(presetMarketTie({ favours: 'favorable' }, { available: false }) === '', 'v60.86 no market verdict, no tie sentence');
}
