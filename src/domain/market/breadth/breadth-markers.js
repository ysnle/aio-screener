// 시장 폭 '몇 개 켜졌나' (2118506055659573530): breadth read as warning markers grouped in three axes — participation,
// quality, risk appetite — instead of a list of measures. The source's four markers are the count: the A/D line falling
// while the index rises, new highs shrinking while the index rises, small caps lagging large caps, and one or two
// sectors carrying the index; two or more at once read 겉은 건강, 안은 약화 (BREADTH_MARKER_RULES.litAtLeast). A narrow
// breadth is a reason to manage risk harder, not a sell signal. The share above the 200-day line (70% / 50%, same post)
// and the equal-weight against the cap-weight S&P 500 stand beside the count on their axes. A marker whose series is not
// collected is a verdict({ known:false }) row and is not counted. Directions are the 20-session change; no new number.
import { verdict } from '../../shared/verdict.js';
import { buildCloseSeries } from '../session/close-series.js';

// 2118506055659573530: two or more of the four markers at once read 겉은 건강, 안은 약화; 70% or more of members over the
// 200-day line is a market-wide uptrend, under 50% more than half in a long decline. `window` is the 20-session direction
// the 시장 폭 rows already read (breadth-face A/D line). Kept here, off the boot path, like index-read's INDEX_READ_RULES.
export const BREADTH_MARKER_RULES = Object.freeze({ window: 20, litAtLeast: 2, b200BroadAt: 70, b200NarrowBelow: 50 });
const R = BREADTH_MARKER_RULES;
export const BREADTH_AXES = Object.freeze({ participation: '참여 폭', quality: '질', risk: '위험 선호' });
export const BREADTH_MARKER_WORDS = Object.freeze({ lit: '켜짐', off: '꺼짐', weakInside: '겉은 건강, 안은 약화', some: '표지 일부 켜짐', none: '표지 꺼짐',
  broad: '시장 전체 상승 추세', narrow: '절반 넘게 장기 하락', middle: '중간' });

const lastOf = (series) => series.at(-1) || null;
/** The change over the last `span` sessions of a price series, in percent; null when the series is shorter. */
const changePct = (series, span = R.window) => (series.length > span && series.at(-1 - span).value > 0 ? (series.at(-1).value / series.at(-1 - span).value - 1) * 100 : null);

function marker({ id, axis, name, lit, counted = true, waiting = '' }) {
  const known = lit === true || lit === false;
  return Object.freeze({ ...verdict({ id, name, label: known ? (lit ? BREADTH_MARKER_WORDS.lit : BREADTH_MARKER_WORDS.off) : '확인 불가', tone: lit ? 'burden' : 'neutral', known, waiting }), axis, lit: known ? lit : null, counted });
}

/**
 * @param {Array<object>} history history.json rows
 * @returns {null | { asOf, markers, lit, known, state, word, b200, axes }} — `markers` in axis order; `lit`/`known` count
 *   the source's markers only; `state` 'weak-inside' | 'some' | 'none' | null (fewer than two markers known).
 */
export function breadthMarkers(history = []) {
  const series = (field) => buildCloseSeries(Array.isArray(history) ? history : [], field);
  const spx = series('spx');
  if (spx.length <= R.window) return null;
  const spxUp = (changePct(spx) ?? 0) > 0;
  const ad = series('advanceDecline');
  const adSum = ad.length >= R.window ? ad.slice(-R.window).reduce((sum, point) => sum + point.value, 0) : null;
  const highs = series('breadthNewHighs');
  const highsChange = highs.length > R.window ? highs.at(-1).value - highs.at(-1 - R.window).value : null;
  const spxRet = changePct(spx), rutRet = changePct(series('rut')), rspRet = changePct(series('rsp'));
  const b200 = lastOf(series('breadth200'));
  const markers = [
    marker({ id: 'ad-divergence', axis: 'participation', name: '지수 상승 중 A/D 라인 하락', lit: adSum == null ? null : spxUp && adSum < 0, waiting: '상승-하락 종목 수 20거래일' }),
    marker({ id: 'highs-shrinking', axis: 'participation', name: '지수 상승 중 52주 신고가 수 감소', lit: highsChange == null ? null : spxUp && highsChange < 0, waiting: '52주 신고가 종목 수 20거래일' }),
    marker({ id: 'sector-concentration', axis: 'participation', name: '1~2개 섹터 집중', lit: null, waiting: '섹터별 지수 기여 계열(섹터 ETF 일별 종가)' }),
    marker({ id: 'quality', axis: 'quality', name: '모멘텀 ETF 상대 약세(MTUM/SPY)', lit: null, counted: false, waiting: 'MTUM 일별 종가' }),
    marker({ id: 'small-lag', axis: 'risk', name: '소형주(러셀2000) 대형주 대비 약세', lit: rutRet == null || spxRet == null ? null : rutRet < spxRet, waiting: '러셀2000 종가 20거래일' }),
    marker({ id: 'equal-weight-lag', axis: 'risk', name: '동일가중 S&P 500 시총가중 대비 약세', lit: rspRet == null || spxRet == null ? null : rspRet < spxRet, counted: false, waiting: 'S&P 500 동일가중 종가 20거래일' })
  ];
  const counted = markers.filter((row) => row.counted && row.known);
  const lit = counted.filter((row) => row.lit).length;
  const state = counted.length < R.litAtLeast ? null : lit >= R.litAtLeast ? 'weak-inside' : lit > 0 ? 'some' : 'none';
  const word = state === 'weak-inside' ? BREADTH_MARKER_WORDS.weakInside : state === 'some' ? BREADTH_MARKER_WORDS.some : state === 'none' ? BREADTH_MARKER_WORDS.none : null;
  const level = b200 == null ? null : b200.value >= R.b200BroadAt ? 'broad' : b200.value < R.b200NarrowBelow ? 'narrow' : 'middle';
  const axes = Object.keys(BREADTH_AXES).map((key) => Object.freeze({ key, name: BREADTH_AXES[key], markers: markers.filter((row) => row.axis === key) }));
  return Object.freeze({ asOf: spx.at(-1).date, markers: Object.freeze(markers), lit, known: counted.length, total: markers.filter((row) => row.counted).length, state, word,
    b200: b200 ? Object.freeze({ value: b200.value, date: b200.date, level, word: BREADTH_MARKER_WORDS[level] }) : null, axes: Object.freeze(axes),
    returns: Object.freeze({ spx: spxRet, rut: rutRet, rsp: rspRet }) });
}

/** The count and each known marker as fact lines for the AI packet; markers waiting on data are left out. */
export function breadthMarkerFactLines(read) {
  if (!read?.word) return [];
  const shown = read.markers.filter((row) => row.known);
  return [
    `시장 폭 표지(규칙으로 정함, ${R.window}거래일 방향): ${read.word} — 원문 4표지 중 확인 가능한 ${read.known}개 중 ${read.lit}개 켜짐`,
    ...shown.map((row) => `${BREADTH_AXES[row.axis]} · ${row.name}: ${row.label}${row.counted ? '' : ' (개수에 넣지 않음)'}`),
    read.b200 ? `200일선 위 종목 비율 ${read.b200.value.toFixed(0)}% (${read.b200.word})` : null
  ].filter(Boolean);
}
