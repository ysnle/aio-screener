// 시장 상태 reads its indicators in pairs (owner 2026-11-03). "시장 폭만 본다고 해서 의미가 없듯이 다른 구조와
//같이 봐야 의미가 생긴다" — breadth means something against the index's own trend, sentiment against volatility and
// positioning, rates against credit, Korea against the won. Each pair prints its numbers and one fixed word for the
// combination (the volatility pair reads the shared volatility state), from closes and published series only (history.json, macro-history.json, market-day.json positioning).
import { readNumber, signedText } from '../../shared/number.js';
import { RULES } from '../../rules/thresholds.js';
import { sessionCloses } from '../indices/index-levels.js';
import { hyDelta20Bp, hyWindowName } from '../credit/credit-read.js';
import { fearGreedBand } from '../sentiment/metrics.js';
import { depthReadout } from './depth-readouts.js';
import { creditJudgement } from '../../briefing/credit-reading.js';
import { volatilityState } from '../sentiment/volatility-state.js';
import { buildCloseSeries } from '../session/close-series.js';
import { shortDate as md } from '../../content/date-labels.js';
import { equalWeightGap } from '../breadth/equal-weight-gap.js';
import { lagWindow } from '../session/lag-span.js';
import { faceUnits } from '../../content/face-terms.js';
import { fxLiveParts } from '../../macro/fx-live-line.js';

const pct = (value, digits = 1) => signedText(value, digits, '%');
const unit = (value) => Math.max(0.04, Math.min(0.96, value));
// Each pair is also a 2×2 map — x and y run 0..1 (left→right, bottom→top), the four cells name what that
// combination means, and the dot is where the latest closes sit. cells are [bottom-left, bottom-right, top-left, top-right].
// `cell` (index into cells, or null) is the cell the pair's sentence reads, decided by the same cut-offs as the sentence;
// an axis whose value sits inside the sentence's neutral band puts the dot on the middle line (12/10: the won +0.7% in
// 5 sessions drew the dot in '원화 약세 동반 하락' while the sentence said "원화는 차분해").
const quad = (x, y, xAxis, yAxis, cells, cell) => ({ x: unit(x), y: unit(y), xAxis, yAxis, cells, ...(cell === undefined ? {} : { cell }) });
/** A dot coordinate on one axis: the middle line inside the neutral band (low, high), else 0.5 + value / scale. */
const banded = (value, low, high, scale) => (value > low && value < high ? 0.5 : 0.5 + value / scale);
const bp = (value) => signedText(value, 0, 'bp');
const WINDOW = 20;

function lastValue(history, field) {
  for (let i = (history?.length || 0) - 1; i >= 0; i -= 1) {
    const value = readNumber(history[i]?.[field]);
    if (value !== null) return value;
  }
  return null;
}
function change(closes, n) {
  if (closes.length <= n) return null;
  const end = closes.at(-1).value; const start = closes.at(-1 - n).value;
  return start ? (end / start - 1) * 100 : null;
}

// The equal-weight gap reads with the direction of both indexes. "동일가중이 앞섰다" meant "상승이 넓어졌다"
// only in a rise; on 11/20 (S&P 500 -9.4%, 동일가중 -4.2%) it meant the fall was heavier in the large caps.
// Each pair prints its numbers and one fixed word per rule (its map cell where one applies); what the combination means
// in a sentence is the screen's AI reading.
const GAP_PP = 3;
export const EQUAL_WEIGHT_WORDS = Object.freeze({
  broadRise: '동일가중 우위 상승', capFall: '대형주 낙폭 큼', capOnlyDown: '대형주만 하락',
  capRise: '대형주 쏠림 상승', broadFall: '대형주 밖 낙폭 큼', capOnlyUp: '대형주만 상승'
});
// The equal-weight gap reads with the direction of both indexes: 동일가중 ahead meant 상승 확산 only in a rise (11/20:
// S&P 500 -9.4%, 동일가중 -4.2% was the larger fall in the large caps). It is the shared gap on the pair's own close.
function equalWeightGapText(history, asOf) {
  const gap = equalWeightGap(history);
  if (!gap || gap.asOf !== asOf || Math.abs(gap.gapPp) < GAP_PP) return '';
  const { cap, equal } = gap;
  const rise = cap >= 0 && equal >= 0; const fall = cap < 0 && equal < 0;
  const W = EQUAL_WEIGHT_WORDS;
  const word = equal > cap ? (rise ? W.broadRise : fall ? W.capFall : W.capOnlyDown) : (rise ? W.capRise : fall ? W.broadFall : W.capOnlyUp);
  return ` 20거래일 S&P 500 ${pct(cap)}, 동일가중 ${pct(equal)} — ${word}.`;
}

export const TREND_BREADTH_WORDS = Object.freeze({ narrowPullback: '좁은 조정', broadFall: '넓은 하락', narrowRise: '좁은 상승', broadRise: '넓은 상승', middle: '폭 방향 미정' });
// Each cell in words, without its figures (시장 상태 › 지금's face line; the figures are `text`, its raw fold).
const TREND_BREADTH_FACE = Object.freeze({ '좁은 조정': '지수는 50일선 아래지만 종목 다수는 선 위에 있습니다.', '넓은 하락': '지수도 종목 다수도 50일선 아래입니다.',
  '좁은 상승': '지수는 50일선 위지만 선 위 종목은 소수입니다.', '넓은 상승': '지수와 종목 다수가 함께 50일선 위입니다.', '폭 방향 미정': '종목 참여가 어느 쪽으로도 기울지 않았습니다.' });
function trendAndBreadth(history) {
  const spx = sessionCloses(history, 'spx');
  const breadth = lastValue(history, 'breadth50');
  if (spx.length < 50 || breadth === null) return null;
  const ma50 = spx.slice(-50).reduce((sum, row) => sum + row.value, 0) / 50;
  const vs50 = (spx.at(-1).value / ma50 - 1) * 100;
  const b = Math.round(breadth);
  const below = vs50 < 0;
  const { broadAbovePct, narrowBelowPct } = RULES.breadthCross;
  const W = TREND_BREADTH_WORDS;
  const word = b >= broadAbovePct ? (below ? W.narrowPullback : W.broadRise) : b < narrowBelowPct ? (below ? W.broadFall : W.narrowRise) : W.middle;
  let text = `S&P 500 50일선 대비 ${pct(vs50)}, 50일선 위 종목 ${b}% — ${word}(50일선 위 종목 ${broadAbovePct}% 이상이면 다수 종목이 선 위, ${narrowBelowPct}% 미만이면 소수만 선 위).`;
  // A member above a falling 50-day line is a bounce, not participation: the share on rising lines is printed beside it.
  const rising = lastValue(history, 'breadth50Rising');
  if (rising !== null && b - rising >= 15) text += ` 50일선 위 ${b}% 중 오르는 선 위 ${Math.round(rising)}%.`;
  text += equalWeightGapText(history, spx.at(-1).date);
  const map = quad(0.5 + vs50 / 10, b / 100, ['지수 50일선 아래', '50일선 위'], ['종목 참여 적음', '종목 참여 많음'], [W.broadFall, W.narrowRise, W.narrowPullback, W.broadRise]);
  return { id: 'trend-breadth', title: '추세와 시장 폭', axes: ['trend', 'breadth'], asOf: spx.at(-1).date || null, word, text, face: `${word} — ${TREND_BREADTH_FACE[word]}`, map };
}

// The credit leg of a stressed, fearful pair: the credit judgement of the same close, as its word and HY moves.
function creditSpread(macroHistory, through) {
  const credit = macroHistory ? creditJudgement(macroHistory, through) : null;
  if (!credit) return '';
  const moves = [credit.hy5 != null ? `${hyWindowName(credit, 5)} ${bp(credit.hy5)}` : '', credit.hy20 != null ? `${hyWindowName(credit, 20)} ${bp(credit.hy20)}` : ''].filter(Boolean).join(', ');
  return ` 하이일드 스프레드 ${credit.state === 'burden' ? '부담' : '부담 아님'}${moves ? `(${moves})` : ''}.`;
}

export const VOL_SENTIMENT_WORDS = Object.freeze({ capitulation: '투매형 공포', stressOnly: '변동성 높음, 심리 극단 아님', fearOnly: '겁만 난 상태', complacent: '과열', middle: '중간 범위' });
function volatilityAndSentiment(history, day, macroHistory) {
  // Level and term structure are the shared volatility state of the last VIX close (the 투자 심리 card reads the same one).
  const vol = volatilityState(history, { through: buildCloseSeries(history, 'vix').at(-1)?.date || null });
  if (!vol) return null;
  const vix = vol.level.value, vixAt = vol.asOf;
  const fg = lastValue(history, 'fg');
  const V = RULES.volatility, W = VOL_SENTIMENT_WORDS;
  const inverted = vol.term?.state === 'inverted';
  const stressed = inverted || vix >= V.stressAt;
  // Extreme fear is the gauge's own band (published whole number under RULES.fearGreed.extremeFearBelow).
  const fearful = fg !== null && fearGreedBand(fg).label === '극단 공포';
  const word = stressed && fearful ? W.capitulation : stressed ? W.stressOnly : fearful ? W.fearOnly : fg !== null && fg > RULES.fearGreed.extremeGreedAbove ? W.complacent : W.middle;
  const numbers = [`VIX ${vix.toFixed(1)}`, vol.term ? `기간 구조 ${vol.term.label}` : null, fg !== null ? `공포·탐욕 지수 ${Math.round(fg)}` : null].filter(Boolean);
  const retail = (day?.facts || []).find((fact) => fact.kind === 'positioning' && fact.side === 'buy' && Number.isFinite(fact.leveragedLongShare));
  const crowd = retail && retail.leveragedLongShare >= 40 ? ` 서학개미 순매수 중 레버리지 상품 ${Math.round(retail.leveragedLongShare)}%.` : '';
  const map = fg === null ? null : quad((vix - 12) / 24, 1 - fg / 100, ['VIX 낮음', 'VIX 높음'], ['심리 탐욕', '심리 공포'], [W.complacent, '흔들리는 강세', W.fearOnly, W.capitulation]);
  return { id: 'volatility-sentiment', title: '변동성과 투자 심리', axes: ['volatility'], asOf: vixAt, word,
    text: `${numbers.join(', ')} — ${word}.${word === W.capitulation ? creditSpread(macroHistory, vixAt) : ''}${crowd}`, map };
}

function ratesAndCredit(history, macroHistory) {
  const tnx = sessionCloses(history, 'tnx');
  if (tnx.length <= WINDOW || !macroHistory) return null;
  const end = tnx.at(-1); const start = tnx.at(-1 - WINDOW);
  const yieldBp = (end.value - start.value) * 100;
  // The credit axis's own 20-session HY change (one reading for every screen), through the same close.
  const spreadBp = hyDelta20Bp(macroHistory, end.date)?.value ?? null;
  if (spreadBp === null) return null;
  const widening = spreadBp >= RULES.credit.widen20dBp;
  // Each leg names its own window: the 10-year's closes, the spread's own observations (lag-span.js).
  const hyWindow = lagWindow(macroHistory, 'hyOas', { sessions: WINDOW, through: end.date });
  const numbers = `미국 10년 금리 ${WINDOW}거래일(${md(start.date)} → ${md(end.date)}) ${bp(yieldBp)}, 하이일드 스프레드 ${hyWindow?.label || `${WINDOW}거래일`} ${bp(spreadBp)}.`;
  // The read is face text on its own (faceUnits below): it names its window, so "금리는 올랐지만" never sits unlabelled beside
  // a day the 10-year fell (12/4: -6bp on the day, +18bp over 20 sessions).
  const span = `${WINDOW}거래일 동안`;
  let read;
  if (yieldBp <= -10 && widening) read = `${span} 국채 금리는 내리고 회사채 스프레드는 벌어진, 성장 걱정과 맞는 조합입니다. 금리 하락이 호재로 읽히지 않는 이유입니다.`;
  else if (yieldBp <= -10) read = `${span} 금리와 신용이 함께 안정돼, 돈 빌리는 비용이 전반적으로 낮아지는 완화형 조합입니다.`;
  else if (yieldBp >= 10 && widening) read = `${span} 금리와 스프레드가 함께 올라, 긴축 부담이 위험자산으로 번지는 조합입니다.`;
  else if (yieldBp >= 10) read = `${span} 금리는 올랐지만 신용은 차분해, 금리 부담이 위험자산으로 번지지는 않았습니다.`;
  else if (widening) read = `${span} 금리는 크게 움직이지 않았는데 스프레드만 벌어져, 신용 쪽 경계가 따로 커지고 있습니다.`;
  else read = `${WINDOW}거래일로는 금리와 신용 모두 큰 변화가 없습니다.`;
  const weekBp = tnx.length > 5 ? (end.value - tnx.at(-6).value) * 100 : null;
  if (weekBp != null && Math.abs(weekBp) >= RULES.rates.move20dBp / 2 && Math.abs(weekBp) > Math.abs(yieldBp)) read += ` 다만 최근 5거래일에만 10년 금리가 ${bp(weekBp)} 움직여, 변화는 이번 주에 몰려 있습니다.`;
  // The last session against the window, when it went the other way by a visible amount (one-day line: rate-direction.js).
  const dayBp = (end.value - tnx.at(-2).value) * 100;
  if (Math.abs(yieldBp) >= 10 && Math.abs(dayBp) >= 3 && Math.sign(dayBp) !== Math.sign(yieldBp)) read += ` 마지막 거래일(${md(end.date)}) 하루는 ${bp(dayBp)}로 반대였습니다.`;
  // The dot on the sentence's own lines: the 10-year inside ±10bp is the middle; a spread under the widening line reads
  // 차분 (never the 확대 half). The cell is the sentence's; none when only one leg moved.
  const yieldSide = yieldBp <= -10 ? -1 : yieldBp >= 10 ? 1 : 0;
  const cell = yieldSide === 0 ? null : (widening ? 2 : 0) + (yieldSide > 0 ? 1 : 0);
  const map = quad(banded(yieldBp, -10, 10, 80), widening ? 0.5 + spreadBp / 80 : Math.min(0.5, 0.5 + spreadBp / 80), ['금리 하락', '금리 상승'], ['스프레드 축소', '스프레드 확대'], ['완화', '경기·물가', '성장 걱정', '긴축 부담'], cell);
  // The face reads rate moves in %p (face-terms.js); the text keeps bp for the raw table and the AI.
  return { id: 'rates-credit', title: '금리와 신용', axes: ['rates', 'credit'], asOf: end.date || null, text: `${numbers} ${read}`, face: faceUnits(read), map };
}

// The pair reads both series through the last date they share. On 11/23 the KOSPI close (-3.3%) was
// paired with the won's 11/20 New York close (+0.9%) and called "함께 나온 하락"; a later KOSPI session is named on its own.
// One basis per block (12/11 replay, D6): the 한국 view stood on the 12/11 KOSPI close (-5.4%) while this pair judged
// "원화는 차분해, 업종 요인" from a five-session window that ended 12/10, because the won's close lags one session. A
// KOSPI session past the won's last close is read on that session with the won quote observed that day (the 원/달러
// card's own quote, fx-live-line.js fxLiveParts, its time named), else it is not judged against the won at all.
const kstDay = (ms) => new Date(ms + 9 * 3600000).toISOString().slice(0, 10);
const printed = (value) => Math.round(value * 10) / 10;
const DAY_CUTS = Object.freeze({ kDown: -2.5, wWeak: 0.5, kScale: 8, wScale: 2 });
const WEEK_CUTS = Object.freeze({ kDown: -3, wWeak: 1, kScale: 10, wScale: 4 });
// The pair's read and its dot, from the printed one-decimal moves (12/10 printed "원/달러 +1.0%" (+0.996) beside "원화는
// 차분해"); `w5` (the won's five sessions) only over the pair's own sessions. The dot sits on the sentence's lines.
function pairRead(k, w, cuts, w5 = null) {
  const { kDown, wWeak } = cuts;
  let read, cell = null;
  if (k <= kDown && w >= wWeak) { read = '원화 약세와 주가 하락이 함께 나온, 환율이 같이 밀린 하락입니다.'; cell = 2; }
  else if (k <= kDown) { read = '원화는 차분해, 환율보다 업종(반도체 등) 요인이 큰 하락입니다.'; cell = 0; }
  else if (k >= -kDown && w <= -wWeak) { read = '원화 강세와 함께 오른 상승입니다.'; cell = 1; }
  else if (w5 != null && w5 >= 1.5) { read = '주가보다 원화 약세가 먼저 움직이고 있어, 환율이 다음 부담이 될 수 있습니다.'; cell = k >= -kDown ? 3 : null; }
  else read = '주가와 환율 모두 큰 쏠림은 없습니다.';
  const map = quad(banded(k, kDown, -kDown, cuts.kScale), banded(w, -wWeak, wWeak, cuts.wScale), ['코스피 하락', '코스피 상승'], ['원화 강세', '원화 약세'], ['업종 요인 하락', '원화 강세 속 상승', '원화 약세 동반 하락', '환율 부담 속 상승'], cell);
  return { read, map };
}
function laterSession(later, anchor, k1Later, krwClose, wonQuote) {
  const won = wonQuote ? fxLiveParts('usdkrw', wonQuote, anchor) : null;
  const w1 = won && kstDay(won.observedMs) === later.date && krwClose > 0 ? (won.price / krwClose - 1) * 100 : null;
  if (w1 == null) {
    const face = `${md(later.date)} 코스피는 하루 ${pct(k1Later)}였고, 원/달러는 ${md(anchor)} 종가까지만 있어 이날 움직임을 환율과 묶어 판정하지 않습니다.`;
    return { face, text: face, map: null };
  }
  const { read, map } = pairRead(printed(k1Later), printed(w1), DAY_CUTS);
  const face = `${md(later.date)} 하루 코스피 ${pct(k1Later)}·원/달러 ${pct(w1)}(${won.when} 관측), ${read}`;
  return { face, text: face, map };
}

function koreaAndWon(history, wonQuote = null) {
  const kospiAll = sessionCloses(history, 'kospi'); const krwAll = sessionCloses(history, 'usdkrw');
  const krwDates = new Set(krwAll.map((row) => row.date));
  const anchor = kospiAll.filter((row) => krwDates.has(row.date)).at(-1)?.date || null;
  if (!anchor) return null;
  const kospi = kospiAll.filter((row) => row.date <= anchor); const krw = krwAll.filter((row) => row.date <= anchor);
  const later = kospiAll.at(-1).date > anchor ? kospiAll.at(-1) : null;
  const k5 = change(kospi, 5); const w5 = change(krw, 5);
  if (!Number.isFinite(k5) || !Number.isFinite(w5)) return null;
  // A day as large as a week (11/3: -3.6% inside a flat week) is read on the day; otherwise on the week.
  const k1 = change(kospi, 1); const w1 = change(krw, 1);
  const daily = Number.isFinite(k1) && Number.isFinite(w1) && Math.abs(k1) >= 2.5;
  const [k, w] = daily ? [printed(k1), printed(w1)] : [printed(k5), printed(w5)];
  const numbers = daily ? `코스피 하루 ${pct(k1)}, 원/달러 ${pct(w1)}(5거래일 ${pct(k5)}, ${pct(w5)}).` : `5거래일 동안 코스피 ${pct(k5)}, 원/달러 ${pct(w5)}.`;
  const base = { id: 'korea-won', title: '한국 증시와 원화', axes: ['korea'], asOfLabel: null, pairAsOf: anchor };
  if (later) {
    // The later session is the block's one basis; the shared window's figures stay in the raw table, unjudged.
    const k1Later = change(kospiAll, 1);
    if (!Number.isFinite(k1Later)) return null;
    const read = laterSession(later, anchor, k1Later, krw.at(-1)?.value, wonQuote);
    return { ...base, asOf: later.date, text: `${read.text} ${md(anchor)}까지: ${numbers}`, face: read.face, map: read.map };
  }
  const { read, map } = pairRead(k, w, daily ? DAY_CUTS : WEEK_CUTS, w5);
  // The face is one sentence over the pair's own date (three figures at most).
  const face = `${md(anchor)}${daily ? ' 하루' : '까지 5거래일'} 코스피 ${pct(k)}·원/달러 ${pct(w)}, ${read}`;
  return { ...base, asOf: anchor, text: `${numbers} ${read}`, face, map };
}

/**
 * The pairs that have their inputs, in reading order; each carries asOf, its last close's session. `wonQuote`: the
 * 원/달러 quote the 한국 view's card prints (root._liveData['KRW=X']), read for a KOSPI session past the won's last close.
 */
export function crossReadings({ history = [], macroHistory = null, day = null, wonQuote = null } = {}) {
  return [trendAndBreadth(history), volatilityAndSentiment(history, day, macroHistory), ratesAndCredit(history, macroHistory), koreaAndWon(history, wonQuote), depthReadout({ history, macroHistory })].filter(Boolean);
}
