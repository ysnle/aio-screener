// 시장 폭 '몇 개 켜졌나' (2118506055659573530): breadth read as warning markers grouped in three axes — participation,
// quality, risk appetite — instead of a list of measures. The source's four markers are the count: the A/D line falling
// while the index rises, new highs shrinking while the index rises, small caps lagging large caps, and one or two
// sectors carrying the index; two or more at once read 겉은 건강, 안은 약화 (BREADTH_MARKER_RULES.litAtLeast). A narrow
// breadth is a reason to manage risk harder, not a sell signal. The share above the 200-day line (70% / 50%, same post)
// and the equal-weight against the cap-weight S&P 500 stand beside the count on their axes. A marker whose series is not
// collected is a verdict({ known:false }) row and is not counted. Directions are the 20-session change; no new number.
// The 시장 폭 tab's head and its AI packet (screen reading and chat) read this one function; each marker names the
// evidence card of the tab that draws its series (`card`, src/ui/components/breadth-board.js buildBreadthCards).
import { verdict } from '../../shared/verdict.js';
import { signedText } from '../../shared/number.js';
import { buildCloseSeries, closeBasis } from '../session/close-series.js';
import { countOpenSessionsBetween } from '../session/market-calendar.js';
import { equalWeightGap } from './equal-weight-gap.js';

// 2118506055659573530: two or more of the four markers at once read 겉은 건강, 안은 약화; 70% or more of members over the
// 200-day line is a market-wide uptrend, under 50% more than half in a long decline. `window` is the 20-session direction
// the 시장 폭 rows already read (breadth-face A/D line). Kept here, off the boot path, like index-read's INDEX_READ_RULES.
export const BREADTH_MARKER_RULES = Object.freeze({ window: 20, litAtLeast: 2, b200BroadAt: 70, b200NarrowBelow: 50 });
const R = BREADTH_MARKER_RULES;
export const BREADTH_AXES = Object.freeze({ participation: '참여 폭', quality: '질', risk: '위험 선호' });
// Face words (src/domain/content/face-terms.js): a marker is 신호 있음 / 신호 없음, never a switch's 켜짐 / 꺼짐.
export const BREADTH_MARKER_WORDS = Object.freeze({ lit: '신호 있음', off: '신호 없음', weakInside: '겉은 건강, 안은 약화', some: '약화 신호 일부 나타남', none: '약화 신호 없음',
  broad: '시장 전체 상승 추세', narrow: '절반 넘게 장기 하락', middle: '중간' });

const pct = (value) => `${signedText(value, 1)}%`;
const count = (value) => Math.round(value).toLocaleString('en-US');

function marker({ id, axis, name, lit, counted = true, waiting = '', card = null, value = '' }) {
  const known = lit === true || lit === false;
  return Object.freeze({ ...verdict({ id, name, label: known ? (lit ? BREADTH_MARKER_WORDS.lit : BREADTH_MARKER_WORDS.off) : '확인 불가', tone: lit ? 'burden' : 'neutral', known, waiting }),
    axis, lit: known ? lit : null, counted, card, value: known ? value : '' });
}

/** The condition that changes the count's word, from the rule's own line (litAtLeast); '' without a state. */
function flipOf(state, lit) {
  if (state === 'weak-inside') return `나타난 신호가 ${R.litAtLeast - 1}개 이하로 줄면 '${BREADTH_MARKER_WORDS.weakInside}'이 풀림 (지금 ${lit}개)`;
  if (state === 'some' || state === 'none') return `나타난 신호가 ${R.litAtLeast}개 이상이면 '${BREADTH_MARKER_WORDS.weakInside}' (지금 ${lit}개)`;
  return '';
}

/**
 * @param {Array<object>} history history.json rows
 * @param {{ through?: string|null }} [options] the close the read stands on (default: the S&P 500's last close)
 * @returns {null | { asOf, markers, lit, known, total, state, word, flip, b200, axes, returns }} — `markers` in axis order;
 *   `lit`/`known` count the source's markers only; `state` 'weak-inside' | 'some' | 'none' | null (fewer than two markers
 *   known); `flip` the condition that changes the word.
 */
export function breadthMarkers(history = [], { through = null } = {}) {
  const rows = Array.isArray(history) ? history : [];
  const basis = through || closeBasis(rows);
  const series = (field) => buildCloseSeries(rows, field, { through: basis });
  const spx = series('spx');
  if (spx.length <= R.window) return null;
  // The index fixes both endpoints. Only a flow needs every intervening observation.
  const start = spx.at(-1 - R.window), end = spx.at(-1);
  if (countOpenSessionsBetween(start.date, end.date, 'US') !== R.window) return null;
  const onDate = (field, date) => series(field).findLast((point) => point.date === date);
  const spxRet = (end.value / start.value - 1) * 100;
  const spxUp = spxRet > 0;
  const ad = series('advanceDecline').filter(({ date }) => start.date < date && date <= end.date);
  const adSum = ad.length === R.window ? ad.reduce((sum, point) => sum + point.value, 0) : null;
  const highsThen = onDate('breadthNewHighs', start.date)?.value;
  const highsNow = onDate('breadthNewHighs', end.date)?.value;
  const highsChange = highsThen == null || highsNow == null ? null : highsNow - highsThen;
  const rutThen = onDate('rut', start.date)?.value, rutNow = onDate('rut', end.date)?.value;
  const rutRet = rutThen && rutNow ? (rutNow / rutThen - 1) * 100 : null;
  const ew = equalWeightGap(rows, { through: end.date, sessions: R.window });
  const rspRet = ew?.equal ?? null;
  const b200 = onDate('breadth200', end.date);
  const index = `S&P 500 ${R.window}거래일 ${pct(spxRet)}`;
  const markers = [
    marker({ id: 'ad-divergence', axis: 'participation', name: '지수 상승 중 상승·하락 종목 누적선(A/D 라인) 하락', lit: adSum == null ? null : spxUp && adSum < 0, waiting: '상승-하락 종목 수 20거래일', card: 'ad',
      value: adSum == null ? '' : `상승-하락 종목 수 ${R.window}거래일 합 ${signedText(adSum, 0)}, ${index}` }),
    marker({ id: 'highs-shrinking', axis: 'participation', name: '지수 상승 중 52주 신고가 수 감소', lit: highsChange == null ? null : spxUp && highsChange < 0, waiting: '52주 신고가 종목 수 20거래일', card: 'hl',
      value: highsChange == null ? '' : `52주 신고가 ${count(highsThen)} → ${count(highsNow)}개, ${index}` }),
    marker({ id: 'sector-concentration', axis: 'participation', name: '1~2개 섹터 집중', lit: null, waiting: '섹터별 지수 기여 계열(섹터 ETF 일별 종가)' }),
    marker({ id: 'quality', axis: 'quality', name: '모멘텀 ETF 상대 약세(MTUM/SPY)', lit: null, counted: false, waiting: 'MTUM 일별 종가' }),
    marker({ id: 'small-lag', axis: 'risk', name: '소형주(러셀 2000) 대형주 대비 약세', lit: rutRet == null || spxRet == null ? null : rutRet < spxRet, waiting: '러셀 2000 종가 20거래일', card: 'rut',
      value: rutRet == null || spxRet == null ? '' : `러셀 2000 ${R.window}거래일 ${pct(rutRet)}, S&P 500 ${pct(spxRet)}` }),
    marker({ id: 'equal-weight-lag', axis: 'risk', name: '동일가중 S&P 500 시총가중 대비 약세', lit: ew ? ew.gapPp < 0 : null, counted: false, waiting: 'S&P 500 동일가중 종가 20거래일', card: 'rsp',
      value: ew ? `${ew.asOf === end.date ? '' : ew.asOf + ' 기준 · '}동일가중 ${R.window}거래일 ${pct(ew.equal)}, 시총가중 ${pct(ew.cap)}` : '' })
  ];
  const counted = markers.filter((row) => row.counted && row.known);
  const lit = counted.filter((row) => row.lit).length;
  const state = counted.length < R.litAtLeast ? null : lit >= R.litAtLeast ? 'weak-inside' : lit > 0 ? 'some' : 'none';
  const word = state === 'weak-inside' ? BREADTH_MARKER_WORDS.weakInside : state === 'some' ? BREADTH_MARKER_WORDS.some : state === 'none' ? BREADTH_MARKER_WORDS.none : null;
  const level = b200 == null ? null : b200.value >= R.b200BroadAt ? 'broad' : b200.value < R.b200NarrowBelow ? 'narrow' : 'middle';
  const axes = Object.keys(BREADTH_AXES).map((key) => Object.freeze({ key, name: BREADTH_AXES[key], markers: markers.filter((row) => row.axis === key) }));
  return Object.freeze({ asOf: spx.at(-1).date, markers: Object.freeze(markers), lit, known: counted.length, total: markers.filter((row) => row.counted).length, state, word, flip: flipOf(state, lit),
    b200: b200 ? Object.freeze({ value: b200.value, date: b200.date, level, word: BREADTH_MARKER_WORDS[level] }) : null, axes: Object.freeze(axes),
    returns: Object.freeze({ spx: spxRet, rut: rutRet, rsp: rspRet }) });
}

/** The head's count line: "자료가 있는 약화 신호 3개 중 2개 해당"; '' without a word. */
export const breadthMarkerCount = (read) => (read?.word ? `자료가 있는 약화 신호 ${read.known}개 중 ${read.lit}개 해당` : '');

/** The count and each known marker as fact lines for the AI packet; markers waiting on data are left out. */
export function breadthMarkerFactLines(read) {
  if (!read?.word) return [];
  const shown = read.markers.filter((row) => row.known);
  return [
    `시장 폭 약화 신호(규칙으로 정함, ${R.window}거래일 방향, 상태어 바꾸지 말 것): ${read.word} — ${breadthMarkerCount(read)}`,
    ...shown.map((row) => `${BREADTH_AXES[row.axis]} · ${row.name}: ${row.label}${row.counted ? '' : ' (개수에 넣지 않음)'}${row.value ? ` — ${row.value}` : ''}`),
    read.b200 ? `200일선 위 종목 비율 ${read.b200.value.toFixed(0)}% (${read.b200.word})` : null,
    read.flip ? `시장 폭 약화 신호가 바뀌는 조건: ${read.flip}` : null
  ].filter(Boolean);
}
