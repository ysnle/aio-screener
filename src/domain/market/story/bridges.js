// The link clauses between neighbouring blocks whose verdicts read against each other (DESIGN §6.1-4): a fixed table of
// conflict pairs, each with the two states it joins, the screens that show both, the test that both hold, and the one
// sentence that says how they fit. 12/3 replay: "약화 신호 없음" sat above "'동반 약세 전환 확인 중'에 가장 가까움",
// "강한 냉각"(now "빠른 냉각") beside "52주 범위 72%", "공포·탐욕 35 공포" under "심리 판정 중립", each with nothing between them.
// ci-narrative-bridges-check.mjs fires every pair on its own fixture and checks each screen it names paints it.
import { withSubjectParticle, withTopicParticle } from '../../content/korean-particle.js';
import { TEMPERATURE_STATE_WORDS } from '../sentiment/market-temperature.js';
import { rangeBand } from '../../content/value-bands.js';

const up = (key) => /-(?:up)$/.test(String(key || '')) || key === 'leaders-down' || key === 'split-up';
const burdened = (overall) => overall === '부담 우세' || overall === '다소 부담';
// The dollar-korea pair's two halves: the dollar's 20-session state against its day, and the foreign side of the day and week.
function dollarSaid(x) {
  const day = Number.isFinite(x.dollarDay) ? Math.round(x.dollarDay * 10) / 10 : null;
  return day == null ? '달러 지수는 한 달 흐름으로 올랐습니다.' : day > 0 ? '달러 지수는 한 달 흐름에 이어 이날도 올랐습니다.' : '달러 지수는 한 달 흐름으로는 올랐지만 이날은 오르지 않았습니다.';
}
function foreignKoreaSaid(x) {
  const f = x.foreign;
  if (!f?.clause) return x.foreignBuy === true ? '외국인은 사고 있어, 달러 급등 시나리오의 한국 쪽 고리(외국인 자금 유출)는 아직 나타나지 않았습니다.' : '';
  if (f.dayAgainst && f.daySide === '매도') return '외국인은 5거래일로는 순매수지만 마지막 거래일 하루는 순매도라, 달러 급등 시나리오의 한국 쪽 고리(외국인 자금 유출)가 다시 나타나는지가 다음 확인입니다.';
  return f.side5 === '매수' ? '외국인 5거래일 순매수로, 달러 급등 시나리오의 한국 쪽 고리(외국인 자금 유출)는 최근에는 멈춰 있습니다.'
    : '외국인 순매도가 이어져, 달러 급등 시나리오의 한국 쪽 고리(외국인 자금 유출)는 이어지고 있습니다.';
}
const burdenNames = (regime) => (Array.isArray(regime?.axes) ? regime.axes : []).filter((row) => row?.id !== 'korea' && row.state === 'burden' && row.title).map((row) => row.title);

/**
 * The pairs. Input fields each pair reads (all optional; a missing field never fires a pair):
 * shapeKey, advanceRatio (0-1), regime { overall, axes }, ratesKind ('real-up' …), creditCalm, leadScenario, wonStrong,
 * foreignBuy, breadthSignalsOn, structureLead, temperature ('cold'|'hot'), rangePosition (0-100), fearGreedBand,
 * sentimentState, ma200 ([{ label, above }]).
 */
export const CONFLICT_PAIRS = Object.freeze([
  Object.freeze({ id: 'leaders-breadth', a: '주도주 하락(지수)', b: '종목 다수 상승(시장 폭)', screens: Object.freeze(['home', 'breadth']),
    when: (x) => ['split-up', 'leaders-down'].includes(x.shapeKey) && x.advanceRatio > 0.5,
    said: () => '위험 회피보다는 자리 바꿈에 가깝습니다. 지수를 누른 것은 주도주였고 나머지 종목은 넓게 올랐습니다.',
    owner: 'breadth', clause: () => '주도주가 지수를 눌렀지만 종목 다수는 올랐습니다.', link: () => ({ route: 'breadth', view: null, label: '시장 폭: 자리 바꿈 →' }) }),
  Object.freeze({ id: 'day-verdict', a: '하루는 버팀', b: '판정 부담 쪽', screens: Object.freeze(['home']),
    when: (x) => up(x.shapeKey) && burdened(x.regime?.overall) && burdenNames(x.regime).length > 0,
    said: (x) => `하루는 버텼지만 판정은 '${x.regime.overall}'입니다. ${withSubjectParticle(burdenNames(x.regime).join('·'))} 부담입니다.` }),
  Object.freeze({ id: 'rates-quadrant', a: '금리 상승·신용 차분(금리와 신용)', b: '실질금리 상승 = 긴축 부담(시장 이야기)', screens: Object.freeze(['signal-story']),
    when: (x) => x.ratesKind === 'real-up' && x.creditCalm === true,
    said: () => '금리 상승은 대부분 물가를 뺀 실질금리 쪽이라 성장주에 부담입니다. 신용은 차분해 경기 걱정으로 번지지는 않았습니다.' }),
  Object.freeze({ id: 'dollar-korea', a: "선두 시나리오 '달러 급등'", b: '원화 강세·외국인 순매수(한국)', screens: Object.freeze(['signal-story', 'signal-korea']),
    when: (x) => x.leadScenario === 'dollarsurge' && (x.wonStrong === true || x.foreignBuy === true),
    // The foreign side names both windows (foreign-flow-read.js), so 한국 and 환율 cannot read against each other.
    // The dollar is the scenario's 20-session state; the day's DXY move (dollarDay, %) is said beside it, so a -0.1% day
    // never reads "달러가 올랐습니다" (12/4). A foreign selling day inside a buying week is said as such (dayAgainst).
    said: (x) => `${dollarSaid(x)}${x.wonStrong === true ? ' 원화는 5거래일 강세입니다.' : ''} ${foreignKoreaSaid(x)}`.trim(),
    owner: 'signal-korea', clause: (x) => `달러 급등 시나리오의 한국 쪽 고리(외국인 자금 유출)는 ${x.foreign?.dayAgainst && x.foreign.daySide === '매도' ? '5거래일 순매수 속 하루 매도로 다시 보였습니다' : x.foreign?.side5 === '매도' ? '이어지고 있습니다' : '최근에는 멈춰 있습니다'}.`,
    link: (x) => ({ route: 'signal', view: 'korea', label: `한국: ${x.foreign?.short || (x.wonStrong ? '원화 강세' : '외국인 순매수')} →` }) }),
  Object.freeze({ id: 'breadth-structure', a: '약화 신호 없음', b: "시장 구조 '동반 약세 전환 확인 중'", screens: Object.freeze(['breadth']),
    when: (x) => x.breadthSignalsOn === 0 && /동반 약세/.test(String(x.structureLead || '')),
    said: () => '약화 신호는 지수가 오르는 동안에만 켜져, 지금 0개가 건강하다는 뜻은 아닙니다. 주도주가 꺾인 뒤 약세가 시장 전체로 번지는지가 다음 확인입니다.' }),
  // 투자 심리's head is the verdict against the gauge, so its pair comes first; the cooling pair is the 가격 온도 block's line.
  Object.freeze({ id: 'fear-greed-verdict', a: '공포·탐욕 지수 공포', b: '심리 판정 중립', screens: Object.freeze(['sentiment']),
    when: (x) => /공포/.test(String(x.fearGreedBand || '')) && x.sentimentState === 'neutral',
    said: () => '공포·탐욕 지수는 공포 쪽이지만 심리 판정은 중립입니다. 다른 심리 지표가 그만큼 겁먹지 않았습니다.' }),
  // The range side is the position's band (value-bands.js thirds), not a fixed "위쪽": 12/10 the S&P 500 sat at 48% and the
  // 가격 온도 block said "가격이 1년 범위 위쪽이어도". In the bottom third price and pace agree, so no bridge.
  Object.freeze({ id: 'cooling-range', a: TEMPERATURE_STATE_WORDS.cold, b: '52주 범위 가운데 이상', screens: Object.freeze(['sentiment']),
    when: (x) => x.temperature === 'cold' && ['upper', 'middle'].includes(rangeBand(x.rangePosition)?.id),
    said: (x) => (rangeBand(x.rangePosition).id === 'upper' ? '가격은 1년 범위 위쪽인데 오름 속도는 평소보다 낮습니다. 주가는 버티고 속도만 식었습니다.'
      : '가격은 1년 범위 가운데쯤이라 바닥 근처는 아닙니다. 식은 것은 가격 위치보다 최근 오름 속도입니다.') }),
  // The 12/4 jobs report: a release whose headline components read against each other (payrolls '급랭', unemployment
  // below forecast). The reading is 매크로 › 발표's (release-reading.js); 오늘 gets its 20-character clause and the link.
  // Input `release`: leadReleaseReading(releaseInputsOf(root)) from src/domain/macro/release-reading.js.
  Object.freeze({ id: 'release-mixed', a: '일자리 급랭(고용보고서)', b: '실업률 하락(같은 보고서)', screens: Object.freeze(['home']),
    when: (x) => x.release?.kind === 'mixed' && !!x.release.clause,
    said: (x) => `${x.release.read}.`,
    owner: 'macro', clause: (x) => x.release.clause, link: (x) => ({ route: 'macro', view: 'releases', label: `${x.release.clause} →` }) }),
  Object.freeze({ id: 'ma200-split', a: '200일선 회복 조건(두 지수)', b: '표의 회복 표시(한 지수)', screens: Object.freeze(['signal']),
    when: (x) => Array.isArray(x.ma200) && x.ma200.some((row) => row.above === true) && x.ma200.some((row) => row.above === false),
    said: (x) => `${withTopicParticle(x.ma200.filter((row) => row.above).map((row) => row.label).join('·'))} 200일선 위로 올라섰고, ${withTopicParticle(x.ma200.filter((row) => row.above === false).map((row) => row.label).join('·'))} 아직 아래입니다.` })
]);

/** The pairs that hold for `input`: [{ id, said }] in table order. */
export function bridgesOf(input = {}) {
  return CONFLICT_PAIRS.filter((pair) => { try { return !!pair.when(input); } catch (_) { return false; } }).map((pair) => ({ id: pair.id, said: pair.said(input) }));
}

/**
 * The bridge sentences a screen shows: the holding pairs that name it. A sentence stands on one screen only (its pair's
 * `owner`, else every screen it names); another screen gets the pair's own short clause and `link` — the owner's state in
 * at most 20 characters and where it is read ({ route, view, label }).
 */
export const bridgesFor = (screen, input = {}) => bridgesOf(input).flatMap((row) => {
  const pair = CONFLICT_PAIRS.find((item) => item.id === row.id);
  if (!pair.screens.includes(screen)) return [];
  if (!pair.owner || pair.owner === screen) return [row];
  return [{ id: row.id, said: pair.clause(input), link: pair.link(input), owner: pair.owner }];
});
