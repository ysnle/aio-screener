// The rebound as one ladder of stages (proposal 2026-11-29 § 시장 상태; 2032423231362314290, 2124875682576531796): 하락 →
// 랠리 시도(일수) → 확인 상승일 → 폭 확산 → 재진입 조건 → 지속. The first three are the follow-through count's own
// (rally-attempt.js rallyAttemptRead, Nasdaq Composite); the rest are 2032423231362314290's rules on the S&P 500 closes and
// the member breadth history.json already carries:
//   폭 확산   the 10-session advancers over decliners above 2:1 (Zweig) on some session since the low;
//   재진입    all three of its re-entry rules at once — a month-end close over the 10-month average, the 21-session realised
//            volatility under 1.0× its 12-month median, more than 50% of members over their 200-day line;
//   지속      more than 60% of members over the 200-day line once re-entry holds.
// The two price rules exit and return on different lines, and the state carries that: realised volatility goes out over
// 1.5× its median and back under 1.0× (judged at month-ends, the source's schedule); the 10-month average goes out after two
// month-end closes under it and back after one over it. A rule never seen crossing either line inside the record has no
// state (null), never a guessed one. The 10:1 up-volume days of 2124875682576531796 need up and down volume, which AIO does
// not collect: that stage is not built. A stage is a state of the record, not an order. Pure.
import { verdict } from '../../shared/verdict.js';
import { readNumber, median } from '../../shared/number.js';
import { buildCloseSeries } from '../session/close-series.js';
import { openSessionDatesBetween } from '../session/market-calendar.js';
import { rallyAttemptRead, RALLY_INDEX_LABEL } from './rally-attempt.js';
import { shortDate as md } from '../../content/date-labels.js';
import { digitsApart } from '../../shared/claim.js';
import { FOLLOW_THROUGH_WORDS } from '../../content/rebound-words.js';

// 2032423231362314290 (Quant Decoded, 2026-03-13; reread C-macro.jsonl): every number below is the article's.
export const RALLY_STAGE_RULES = Object.freeze({
  volSessions: 21, volMedianSessions: 252, volOutMultiple: 1.5, volBackMultiple: 1.0,
  smaMonths: 10, smaOutMonths: 2, smaBackMonths: 1,
  b200ReentryAbove: 50, b200PersistAbove: 60,
  thrustSessions: 10, thrustRatio: 2
});
const R = RALLY_STAGE_RULES;
export const RALLY_STAGE_WORDS = Object.freeze({ met: '충족', unmet: '미충족', out: '이탈 구간', in: '정상 구간', none: '기록 안에서 기준을 넘은 적 없음' });
export const RALLY_STAGE_NAMES = Object.freeze({ decline: '하락', attempt: '랠리 시도', confirmed: '확인 상승일', thrust: '폭 확산', reentry: '재진입 조건', persist: '지속' });

const fmt = (value, digits = 0) => Number(value).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const monthEndOf = (date) => { const [y, m] = date.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };

/** Each session's 21-session realised volatility (standard deviation of daily log returns) over its trailing 252-value median. */
export function volatilityRatios(closes) {
  const logs = closes.map((point, i) => (i ? Math.log(point.value / closes[i - 1].value) : null));
  const vols = [];
  for (let i = R.volSessions; i < closes.length; i += 1) {
    const rets = logs.slice(i - R.volSessions + 1, i + 1);
    const mean = rets.reduce((sum, value) => sum + value, 0) / rets.length;
    vols.push({ date: closes[i].date, value: Math.sqrt(rets.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (rets.length - 1)) });
  }
  const out = [];
  for (let i = R.volMedianSessions - 1; i < vols.length; i += 1) {
    const base = median(vols.slice(i - R.volMedianSessions + 1, i + 1).map((point) => point.value));
    if (base > 0) out.push({ date: vols[i].date, value: vols[i].value / base });
  }
  return out;
}

/** The last close of each completed month; the basis's month counts only when no session of it is left. */
export function monthEndCloses(closes, basis) {
  const byMonth = new Map();
  for (const point of closes) byMonth.set(point.date.slice(0, 7), point);
  const out = [...byMonth.values()];
  const last = out.at(-1);
  if (last && last.date === basis && openSessionDatesBetween(basis, monthEndOf(basis)).length) out.pop();
  else if (last && last.date !== basis && last.date.slice(0, 7) === String(basis).slice(0, 7)) out.pop();
  return out;
}

/** A latched rule over dated points: `out` enters 'out' (이탈), `back` enters 'in' (정상); otherwise the state holds. */
function latched(points, out, back) {
  let state = null, since = null;
  for (let i = 0; i < points.length; i += 1) {
    const next = out(points, i) ? 'out' : back(points, i) ? 'in' : state;
    if (next !== state) { state = next; since = points[i].date; }
  }
  return { state, since };
}

function stage(id, met, value = '', waiting = '') {
  const known = met === true || met === false;
  return Object.freeze({ ...verdict({ id, name: RALLY_STAGE_NAMES[id], label: known ? (met ? RALLY_STAGE_WORDS.met : RALLY_STAGE_WORDS.unmet) : '확인 불가', tone: 'neutral', known, waiting }), met: known ? met : null, value });
}

/** The two exit/return rules on the S&P 500 closes through `basis`, each { state, since, now, text }. */
export function exitReturnRules(history, basis) {
  const spx = buildCloseSeries(history, 'spx', { through: basis }).filter((point) => point.value > 0);
  const ratios = volatilityRatios(spx);
  const ends = monthEndCloses(spx, basis);
  const ratioAt = new Map(ratios.map((point) => [point.date, point.value]));
  const monthRatios = ends.filter((point) => ratioAt.has(point.date)).map((point) => ({ date: point.date, value: ratioAt.get(point.date) }));
  const vol = ratios.length ? { ...latched(monthRatios, (p, i) => p[i].value > R.volOutMultiple, (p, i) => p[i].value < R.volBackMultiple), now: ratios.at(-1) } : null;
  const smaPoints = ends.map((point, i) => (i + 1 >= R.smaMonths ? { date: point.date, close: point.value, sma: ends.slice(i + 1 - R.smaMonths, i + 1).reduce((sum, row) => sum + row.value, 0) / R.smaMonths } : null)).filter(Boolean);
  const below = (p, i, n) => i + 1 >= n && p.slice(i + 1 - n, i + 1).every((row) => row.close < row.sma);
  const above = (p, i, n) => i + 1 >= n && p.slice(i + 1 - n, i + 1).every((row) => row.close > row.sma);
  const sma = smaPoints.length ? { ...latched(smaPoints, (p, i) => below(p, i, R.smaOutMonths), (p, i) => above(p, i, R.smaBackMonths)), now: smaPoints.at(-1) } : null;
  const word = (rule) => (rule.state === 'out' ? RALLY_STAGE_WORDS.out : rule.state === 'in' ? RALLY_STAGE_WORDS.in : RALLY_STAGE_WORDS.none);
  // The close and its average print at the digits that keep their order (7,344.7 under 7,344.8, not "7,345 · 7,345").
  const smaDigits = sma ? digitsApart(sma.now.close, sma.now.sma, 0) : 0;
  return {
    vol: vol && Object.freeze({ ...vol, word: word(vol), name: `S&P 500 ${R.volSessions}거래일 실현 변동성 ÷ 12개월 중앙값`,
      rule: `월말 ${R.volOutMultiple.toFixed(1)}배 넘으면 이탈, ${R.volBackMultiple.toFixed(1)}배 아래면 복귀`,
      text: `${md(vol.now.date)} ${vol.now.value.toFixed(2)}배${vol.state ? ` · ${word(vol)}(${md(vol.since)} 월말부터)` : monthRatios.length ? ` · ${word(vol)}` : ' · 월말 판정 기록 전'}` }),
    sma: sma && Object.freeze({ ...sma, word: word(sma), name: `S&P 500 월말 종가 대 ${R.smaMonths}개월 평균`,
      rule: `월말 종가가 ${R.smaOutMonths}개월 연속 아래면 이탈, ${R.smaBackMonths}번 위면 복귀`,
      text: `${md(sma.now.date)} 월말 ${fmt(sma.now.close, smaDigits)} · ${R.smaMonths}개월 평균 ${fmt(sma.now.sma, smaDigits)}${sma.state ? ` · ${word(sma)}(${md(sma.since)} 월말부터)` : ''}` })
  };
}

/** The latest 10-session advancers ÷ decliners through `basis`, and the highest one on a session after `from` (the low). */
function thrustOf(history, basis, from) {
  const ratio = buildCloseSeries(history, 'advanceRatio', { through: basis, includeProvenance: true });
  const net = new Map(buildCloseSeries(history, 'advanceDecline', { through: basis }).map((point) => [point.date, point.value]));
  // advanceRatio is advancers ÷ judged members (fieldMeta eligible), advanceDecline advancers − decliners on the same rows.
  const days = ratio.filter((point) => net.has(point.date) && readNumber(point.eligible) > 0).map((point) => {
    const share = point.value <= 1 ? point.value : point.value / 100;
    const up = share * point.eligible;
    return { date: point.date, up, down: up - net.get(point.date) };
  }).filter((day) => day.down >= 0);
  const windows = [];
  for (let i = R.thrustSessions - 1; i < days.length; i += 1) {
    const span = days.slice(i + 1 - R.thrustSessions, i + 1);
    const down = span.reduce((sum, day) => sum + day.down, 0);
    if (down > 0) windows.push({ date: days[i].date, value: span.reduce((sum, day) => sum + day.up, 0) / down });
  }
  if (!windows.length) return null;
  const since = windows.filter((point) => !from || point.date > from);
  const best = since.reduce((top, point) => (!top || point.value > top.value ? point : top), null);
  return { now: windows.at(-1), best };
}

/**
 * The ladder of a rebound through `through`, or null outside a follow-through episode.
 * @returns {null | { asOf, stages, at, rules: { vol, sma }, b200 }} — `stages` in ladder order; `at` the last stage met
 *   while every stage before it is met (the ladder's position).
 */
export function rallyStages(history = [], { through = null, rally = undefined } = {}) {
  const rows = Array.isArray(history) ? history : [];
  const read = rally === undefined ? rallyAttemptRead(rows, { through }) : rally;
  if (!read) return null;
  const basis = through || buildCloseSeries(rows, 'spx').at(-1)?.date || null;
  if (!basis) return null;
  const rules = exitReturnRules(rows, basis);
  const b200 = buildCloseSeries(rows, 'breadth200', { through: basis }).at(-1) || null;
  const thrust = thrustOf(rows, basis, read.lowDate);
  const confirmed = read.phase === 'confirmed';
  // The follow-through's gain given back (rally-attempt.js `eroded`): the method fails a follow-through only on a close
  // under the rally's low (RALLY_COUNT_RULE), so the ladder keeps 확인 상승일 and carries the giveback on the stage's own
  // name, the one the head sentence and the stage bar both read (rallyStageName).
  const eroded = confirmed && !!read.eroded;
  const conditions = [
    rules.sma?.state ? rules.sma.state === 'in' : null,
    rules.vol?.state ? rules.vol.state === 'in' : null,
    b200 ? b200.value > R.b200ReentryAbove : null
  ];
  const reentry = conditions.some((value) => value == null) ? null : conditions.every(Boolean);
  const stages = [
    stage('decline', true, `${RALLY_INDEX_LABEL} 저점 ${md(read.lowDate)}${read.lowClose != null ? `(종가 ${fmt(read.lowClose, 2)})` : ''}`),
    stage('attempt', read.day >= 1, read.day >= 1 ? `저점 뒤 ${read.day}일째` : '새 저점, 다음 거래일부터 셈'),
    stage('confirmed', confirmed, confirmed && read.ftdDate ? `${md(read.ftdDate)} 확인 상승일${eroded ? ` · ${FOLLOW_THROUGH_WORDS.eroded}(${md(read.erodedOn)} 종가가 신호 전날 종가 아래)` : ''}` : '아직 없음'),
    stage('thrust', thrust ? !!thrust.best && thrust.best.value > R.thrustRatio : null,
      thrust ? `${R.thrustSessions}거래일 상승 ÷ 하락 종목 ${thrust.now.value.toFixed(2)}(${md(thrust.now.date)})${thrust.best && thrust.best.date !== thrust.now.date ? `, 저점 뒤 최고 ${thrust.best.value.toFixed(2)}(${md(thrust.best.date)})` : ''} · 기준 ${R.thrustRatio}:1 초과` : '',
      '상승·하락 종목 수와 판정 종목 수 10거래일'),
    stage('reentry', reentry, [
      rules.sma ? `${R.smaMonths}개월 평균: ${rules.sma.word}` : '', rules.vol ? `변동성 ${rules.vol.now.value.toFixed(2)}배(기준 ${R.volBackMultiple.toFixed(1)}배 아래)` : '',
      b200 ? `200일선 위 ${b200.value.toFixed(0)}%(기준 ${R.b200ReentryAbove}% 초과)` : ''].filter(Boolean).join(' · '),
    '월말 종가 10개월, 변동성 1년 이상 기록, 200일선 위 비율'),
    stage('persist', reentry == null || !b200 ? null : reentry && b200.value > R.b200PersistAbove, b200 ? `200일선 위 ${b200.value.toFixed(0)}%(기준 ${R.b200PersistAbove}% 초과)` : '', '200일선 위 종목 비율')
  ];
  let at = null;
  for (const row of stages) { if (row.met === true) at = row.id; else break; }
  return Object.freeze({ asOf: basis, stages: Object.freeze(stages), at, eroded, rules, b200 });
}

/** The ladder's current stage as the face names it: "확인 상승일", or "확인 상승일(상승분 반납)" once its gain is given back. */
export function rallyStageName(ladder) {
  if (!ladder?.at) return '';
  return `${RALLY_STAGE_NAMES[ladder.at]}${ladder.eroded ? `(${FOLLOW_THROUGH_WORDS.eroded})` : ''}`;
}

/**
 * The 시장 상태 head's stage sentence, the session's ladder `now` against the session before's `then`: a stage that held
 * with its gain given back is not "그대로" (12/10: "반등 단계는 확인 상승일(3/6) 그대로입니다. 확인 상승일 뒤 오른 폭은
 * 모두 내줬습니다."); it is said as the stage kept by the rule with the giveback beside it. '' without a stage.
 */
export function rallyStageChangeSaid(now, then = null) {
  if (!now?.at) return '';
  const pos = (ladder) => ladder.stages.findIndex((row) => row.id === ladder.at) + 1;
  const k = pos(now), n = now.stages.length, name = RALLY_STAGE_NAMES[now.at];
  const keep = '저점 종가 아래로 마감하기 전까지 단계는 유지됩니다.';
  if (now.eroded) {
    const fresh = !then?.eroded || then.at !== now.at;
    return `반등 단계는 ${name}(${n}단계 중 ${k}단계)이지만 ${now.at === 'confirmed' ? '그' : `${RALLY_STAGE_NAMES.confirmed}`} 뒤 오른 폭을 ${fresh ? '이번에' : '이미'} 모두 내줬습니다. ${keep}`;
  }
  if (!then?.at) return `반등 단계는 ${name}(${n}단계 중 ${k}단계)입니다.`;
  const b = pos(then);
  return k === b ? `반등 단계는 ${name}(${n}단계 중 ${k}단계) 그대로입니다.` : `반등 단계는 ${RALLY_STAGE_NAMES[then.at]}에서 ${name}(${n}단계 중 ${k}단계)로 ${k > b ? '올라섰습니다' : '내려왔습니다'}.`;
}
