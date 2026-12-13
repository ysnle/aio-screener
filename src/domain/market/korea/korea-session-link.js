// The 한국 tab's one flow: the US semiconductor session, the KOSPI session that followed it (or has not yet), and
// foreign investors' net purchases on KOSPI. The US closes about 06:00 KST the next morning, so a Korean session dated k
// follows the US session with the latest date before k; while the latest US session is not before the latest KOSPI
// session, its move has not reached a Korean session yet (pending). Semis are the opening's 반도체 (the SOX close series,
// market-story.js OPENING_INDEXES), read through the same session-keyed close series and one-session step.
// A flow figure keeps its own date: on a day the flows lag the KOSPI session, the line says so by its date and its
// meaning is read against the KOSPI move of that same day, never the session's.
import { buildCloseSeries, sessionPointBack, closeSessionMarket } from '../session/close-series.js';
import { sessionStep, spanStepSd, materialityRank } from '../session/move-size.js';
import { RULES } from '../../rules/thresholds.js';
import { BRIDGE_RULES } from '../session/session-bridge.js';
import { resolveMarketCalendarSession, countOpenSessionsBetween } from '../session/market-calendar.js';
import { claim, say, sayJoin, NOTHING, printedValue } from '../../shared/claim.js';
import { shortDate } from '../../content/date-labels.js';
import { eokSharesJo } from '../../shared/number.js';
import { KOREA_LINK_WORDS as W } from '../../content/korea-link-words.js';

const SEMIS = 'sox';
const KOSPI = 'kospi';

function closes(history, field, market) {
  return buildCloseSeries(history, field, { market }).filter((point) => Number(point.value) > 0).map((point) => ({ date: point.date, value: Number(point.value) }));
}
// The one-session move ending at series[index] (the previous point must be the previous open session of `market`).
function moveAt(series, index, market) {
  if (index < 1) return null;
  const upTo = series.slice(0, index + 1);
  const back = sessionPointBack(upTo, 1, market);
  return back ? { date: upTo.at(-1).date, move: sessionStep('pct', back.value, upTo.at(-1).value) } : null;
}
const moveClaim = (subject, label, at) => claim({ subject, measure: 'change1d', asOf: at.date, figures: [{ value: at.move, unit: 'pct', basis: 'change1d', label }] });
// The printed sign: a move that prints 0.0% has no direction.
const printedSign = (figureClaim) => Math.sign(printedValue(figureClaim.figures[0]));

function pairSaid(us, kr) {
  const m = moveClaim(SEMIS, '반도체(SOX)', us); const k = moveClaim(KOSPI, '코스피', kr);
  const usSign = printedSign(m);
  const kind = Math.abs(printedValue(k.figures[0])) < BRIDGE_RULES.movePct ? 'flat' : !usSign ? null : printedSign(k) === usSign ? 'same' : 'opposite';
  return kind ? say(W.pair[kind], { usDay: shortDate(us.date), krDay: shortDate(kr.date), m, k }) : NOTHING;
}

// "돌아섰다" needs the crossing itself: the 5-session sum positive now and not the session before (`prev5`); a sum that was
// already positive is only "순매수" (12/x: "한 주 합이 순매수로 돌아서" on its third positive day).
export function flowMeaning(day, sum5, sum20, kospiSign, prev5 = null) {
  if (!day || !Number.isFinite(sum20) || !sum20) return null;
  if (day > 0 && sum20 < 0) return Number.isFinite(sum5) ? (sum5 > 0 ? (Number.isFinite(prev5) && prev5 <= 0 ? 'buy-turning' : 'buy-week') : 'buy-early') : null;
  if (day < 0 && sum20 < 0) return kospiSign == null ? null : kospiSign > 0 ? 'sell-up' : 'sell-down';
  return day > 0 ? 'buy-ongoing' : 'sell-holding';
}

function flowsSaid(flows, kospi) {
  const market = flows?.state === 'ok' ? flows.markets.find((item) => item.id === 'kospi') : null;
  const row = market?.rows.find((item) => item.id === 'foreign');
  const trend = market?.trends.find((item) => item.id === 'foreign');
  if (!row || !Number.isFinite(row.value)) return { said: NOTHING, day: NOTHING };
  const at = (value, label, unit = 'eok') => claim({ subject: 'kr-flows:kospi:foreign', measure: label, asOf: market.date, figures: [{ value, unit, basis: 'netPurchase', label }] });
  const v = at(row.value, '외국인');
  // The two sums are read against each other, so they share a unit (number.js eokSharesJo).
  const sumUnit = eokSharesJo([trend?.sum5, trend?.sum20]) ? 'eokAsJo' : 'eok';
  const sums = [[trend?.sum5, '5거래일 합', W.sum5], [trend?.sum20, '20거래일 합', W.sum20]]
    .map(([value, label, words]) => (Number.isFinite(value) ? say(words, { s: at(value, label, sumUnit) }) : NOTHING));
  const sumParts = sayJoin(sums, ', ');
  // The institutions' net of the same day beside it when the source publishes it (12/4: 외국인 -9,958억, 기관 +4,635억).
  const inst = market.rows.find((item) => item.id === 'institution');
  const i = Number.isFinite(inst?.value) ? claim({ subject: 'kr-flows:kospi:institution', measure: '기관', asOf: market.date, figures: [{ value: inst.value, unit: 'eok', basis: 'netPurchase', label: '기관' }] }) : null;
  const daySaid = i ? say(W.flowsWith, { day: shortDate(market.date), v, i }) : say(W.flows, { day: shortDate(market.date), v });
  const figure = sayJoin([daySaid, sumParts.text ? say(W.flowSums, { parts: sumParts }) : NOTHING], ' ');
  // The KOSPI move of the flows' own day (null when that day has no KOSPI close).
  const index = kospi.findIndex((point) => point.date === market.date);
  const kospiMove = index >= 0 ? moveAt(kospi, index, 'KR') : null;
  const kospiSign = kospiMove ? printedSign(moveClaim(KOSPI, '코스피', kospiMove)) : null;
  const printed = (value) => (Number.isFinite(value) ? Math.round(value) : null);
  const meaning = flowMeaning(printed(row.value), printed(trend?.sum5), printed(trend?.sum20), kospiSign, printed(trend?.prevSum5));
  const meant = meaning ? say(W.meaning[meaning]) : NOTHING;
  // `day`: the session's own figure and what it means against the sums, without the sums (the 한국 lede; the flow block draws them).
  return { said: sayJoin([figure, meant], ' '), day: sayJoin([daySaid, meant], ' ') };
}

const WEEKDAY = '일월화수목금토';
/** "12/7(월)": a KRX session date with its weekday. */
export const krDayName = (iso) => `${shortDate(iso)}(${WEEKDAY[new Date(`${iso}T12:00:00Z`).getUTCDay()]})`;
/** The next KRX open session after `date` (null when the calendar does not know the year). */
export function nextKrSession(date) {
  let cursor = date;
  for (let i = 0; i < 12; i += 1) {
    cursor = new Date(Date.parse(`${cursor}T12:00:00Z`) + 86400000).toISOString().slice(0, 10);
    const day = resolveMarketCalendarSession({ market: 'KR', date: cursor });
    if (day.status === 'unknown') return null;
    if (day.status === 'open') return cursor;
  }
  return null;
}

// A KOSPI session this large carries what the data already has around it on the index line.
export const KOREA_BIG_MOVE_PCT = 3;

// The KOSPI's run and the round level it closed over (12/3: 6 sessions up, the first close over 5,500 since 11/4). A round
// level is a multiple of KOSPI_ROUND_STEP; it is said only on the session that crossed it and only when the index had been
// under it for at least KOSPI_LEVEL_AWAY_SESSIONS sessions (a level crossed back and forth all week is not news).
export const KOSPI_ROUND_STEP = 500;
export const KOSPI_LEVEL_AWAY_SESSIONS = 10;
/**
 * The 한국 view's head: "12/3 코스피는 5,500 위에서 마감했습니다. 11/4 이후 처음이고, 6거래일 연속 올랐습니다." — the run of closes in one
 * direction and a round level the session crossed, each left out when it is not there. Every figure is a claim.
 * @returns {{said: object, date: string, run: number, level: number|null}|null}
 */
export function koreaRunSaid(history = []) {
  const kospi = closes(history, KOSPI, 'KR');
  const last = kospi.at(-1), prev = kospi.at(-2);
  if (!last || !prev || last.value === prev.value || countOpenSessionsBetween(prev.date, last.date, 'KR') !== 1) return null;
  const way = Math.sign(last.value - prev.value);
  let run = 0;
  // A run is of consecutive KRX sessions: a missing close in the middle ends it (12/4 missing read "5거래일 연속").
  for (let i = kospi.length - 1; i > 0 && Math.sign(kospi[i].value - kospi[i - 1].value) === way && countOpenSessionsBetween(kospi[i - 1].date, kospi[i].date, 'KR') === 1; i -= 1) run += 1;
  const level = (way > 0 ? Math.floor(last.value / KOSPI_ROUND_STEP) : Math.ceil(last.value / KOSPI_ROUND_STEP)) * KOSPI_ROUND_STEP;
  const crossed = way > 0 ? prev.value < level && last.value >= level : prev.value > level && last.value <= level;
  const at = crossed ? kospi.slice(0, -1).findLastIndex((point) => (way > 0 ? point.value >= level : point.value <= level)) : -1;
  const since = at >= 0 && kospi.length - 1 - at >= KOSPI_LEVEL_AWAY_SESSIONS ? kospi[at] : null;
  const n = claim({ subject: 'kospi', measure: 'runSessions', asOf: last.date, figures: [{ value: run, unit: 'level', digits: 0, label: '연속 거래일' }] });
  const l = claim({ subject: 'kospi', measure: 'roundLevel', asOf: last.date, figures: [{ value: level, unit: 'level', digits: 0, label: '코스피' }] });
  const d = shortDate(last.date);
  const up = way > 0;
  // The level is the head's conclusion; how long it had been away and the run are the sentence after it.
  const said = since
    ? say(`{d} 코스피는 {l} ${up ? '위' : '아래'}에서 마감했습니다. {s} 이후 처음${run >= 2 ? `이고, {n}거래일 연속 ${up ? '올랐습니다' : '내렸습니다'}` : '입니다'}.`, { d, n, s: shortDate(since.date), l })
    : run >= 2 ? say(`{d} 코스피는 {n}거래일 연속 ${up ? '올랐습니다' : '내렸습니다'}.`, { d, n }) : NOTHING;
  return said.text ? { said, date: last.date, run, level: since ? level : null } : null;
}

// The size words of the head, by tier: 0 소폭, 1 none, 2 크게.
const KOREA_SIZE_WORDS = Object.freeze(['소폭 ', '', '크게 ']);
/**
 * The size tier of one KRX index session. A move inside RULES.sessionRead.movePct is 소폭 — the line inside which the US
 * session read calls the index day "뚜렷한 방향 없이 … 1% 안에서 움직인 날" — and a move at or past it never is. Past the
 * line, the move against the index's own recent sessions on the day ledger's tiers (move-size.js): lead or major is 크게
 * (12/4 -5.0% on a 3.2% sd), else no word (12/9 -1.27% on a 3.2% sd); without a measurable sd the fixed big-move line decides.
 */
export function koreaSizeTier(series, move) {
  const size = Math.abs(move);
  if (size < RULES.sessionRead.movePct) return 0;
  const sd = spanStepSd(series, 1);
  const rank = sd ? materialityRank(size / sd * RULES.moveMateriality.pointsPerSd) : null;
  if (rank) return rank === 'lead' || rank === 'major' ? 2 : 1;
  return size >= KOREA_BIG_MOVE_PCT ? 2 : 1;
}

/**
 * The 한국 view's head on a session with no run or level to tell (12/4: -5.0% after five days up): the session in plain
 * words — which way the KOSPI went, with KOSDAQ beside it and which of the two moved more — in one sentence without a
 * figure; the index cards below carry the values. "12/4 코스피가 크게 내렸고, 코스닥은 더 크게 내렸습니다."
 * @returns {{said: object, date: string}|null}
 */
export function koreaQuietSaid(history = []) {
  const kospi = closes(history, KOSPI, 'KR'), kosdaq = closes(history, 'kosdaq', 'KR');
  const ks = moveAt(kospi, kospi.length - 1, 'KR');
  if (!ks || !Number.isFinite(ks.move)) return null;
  const kqLast = kosdaq.length - 1;
  const kq = kqLast >= 0 && kosdaq[kqLast].date === ks.date ? moveAt(kosdaq, kqLast, 'KR') : null;
  const sign = (move) => Math.sign(Number(move.toFixed(1)));
  const way = (move) => (sign(move) > 0 ? '올랐' : sign(move) < 0 ? '내렸' : '보합이었');
  // Each index is sized on one rule (koreaSizeTier) and the smaller move never carries the larger word: 12/9 read
  // "코스피가 소폭 내렸고, 코스닥도 내렸습니다" for -1.27% and -0.67%.
  let ksTier = koreaSizeTier(kospi, ks.move);
  let kqTier = kq && Number.isFinite(kq.move) ? koreaSizeTier(kosdaq, kq.move) : 1;
  if (kq && Number.isFinite(kq.move)) {
    if (Math.abs(kq.move) <= Math.abs(ks.move)) kqTier = Math.min(kqTier, ksTier);
    else ksTier = Math.min(ksTier, kqTier);
  }
  const sized = (move, tier) => `${sign(move) ? KOREA_SIZE_WORDS[tier] : ''}${way(move)}`;
  const ksWord = sized(ks.move, ksTier);
  const d = shortDate(ks.date);
  let text;
  if (!kq || !Number.isFinite(kq.move)) text = `${d} 코스피가 ${ksWord}습니다.`;
  // A comparative takes 은 ("코스닥은 더 크게"); 도 only when the two moved alike (12/4 read "코스닥도 더 크게").
  else if (sign(kq.move) === sign(ks.move) && sign(ks.move) !== 0) text = Math.abs(kq.move) > Math.abs(ks.move) ? `${d} 코스피가 ${ksWord}고, 코스닥은 더 크게 ${way(kq.move)}습니다.` : `${d} 코스피가 ${ksWord}고, 코스닥도 ${sized(kq.move, kqTier)}습니다.`;
  else text = `${d} 코스피는 ${ksWord}고, 코스닥은 ${sized(kq.move, kqTier)}습니다.`;
  return { said: say(text), date: ks.date };
}

/** The 한국 view's head: the run or level when the session has one, else the session in plain words (koreaQuietSaid). */
export function koreaSessionHead(history = []) {
  return koreaRunSaid(history) || koreaQuietSaid(history);
}

const WON = 'usdkrw';
const INVESTORS = Object.freeze([['foreign', '외국인'], ['institution', '기관']]);

/**
 * One sentence for a KOSPI session that moved at least KOREA_BIG_MOVE_PCT: the US semiconductor session before it, the
 * foreign and institutional net purchases of that same KOSPI day, and the won's move of that day — up to three claims,
 * each left out when its figure is missing or of another day. NOTHING for a smaller session.
 * @param {{history?: object[], flows?: object|null, kr: {date: string, move: number}|null}} input `kr`: the KOSPI session
 *   (the opening's row: its asOf and one-session move); `flows`: buildKrInvestorFlowView.
 */
export function koreaBigMoveSaid({ history = [], flows = null, kr = null } = {}) {
  if (!kr?.date || !Number.isFinite(kr.move) || Math.abs(kr.move) < KOREA_BIG_MOVE_PCT) return NOTHING;
  const B = W.bigMove;
  const semis = closes(history, SEMIS, 'US');
  let before = -1;
  for (let index = 0; index < semis.length; index += 1) if (semis[index].date < kr.date) before = index;
  const us = before >= 0 ? moveAt(semis, before, 'US') : null;
  // Its own subject: the opening's 'sox' claims are of the US session the opening reads, this one of the session before KOSPI's.
  const semisClaim = us ? moveClaim(`${SEMIS}:before-kr`, '반도체(SOX)', us) : null;
  const against = us && printedSign(semisClaim) * Math.sign(kr.move) < 0;
  const semisSaid = us ? say(against ? B.semisAgainst : B.semis, { usDay: shortDate(us.date), m: semisClaim }) : NOTHING;
  const market = flows?.state === 'ok' ? flows.markets.find((item) => item.id === 'kospi' && item.date === kr.date) : null;
  const flowParts = INVESTORS.map(([id, who]) => {
    const row = market?.rows.find((item) => item.id === id);
    return row && Number.isFinite(row.value) ? say(B.flowPart, { who, v: claim({ subject: `kr-flows:kospi:${id}`, measure: 'netPurchase', asOf: market.date, figures: [{ value: row.value, unit: 'eok', basis: 'netPurchase', label: who }] }) }) : NOTHING;
  });
  const flowSaid = flowParts.some((piece) => piece.text) ? say(B.flows, { day: shortDate(kr.date), parts: sayJoin(flowParts, '·') }) : NOTHING;
  // The won row dated D is the 08:00 KST cut of D+1, after a KRX session dated D has closed: the move known when the
  // KOSPI session opened is the row before kr.date, said up to its own cut ("11/20 08:00까지 하루"), within a long weekend.
  const wonSeries = closes(history, WON, closeSessionMarket(WON) || 'US');
  const wonIndex = wonSeries.findLastIndex((point) => point.date < kr.date);
  const wonCut = wonIndex >= 0 ? new Date(Date.parse(`${wonSeries[wonIndex].date}T12:00:00Z`) + 86400000).toISOString().slice(0, 10) : null;
  const won = wonCut && wonCut >= new Date(Date.parse(`${kr.date}T12:00:00Z`) - 3 * 86400000).toISOString().slice(0, 10) ? moveAt(wonSeries, wonIndex, closeSessionMarket(WON) || 'US') : null;
  const wonSaid = won ? say(B.won, { w: moveClaim(WON, '원/달러', won), cut: shortDate(wonCut) }) : NOTHING;
  const parts = sayJoin([semisSaid, flowSaid, wonSaid], ', ');
  return parts.text ? say(B.said, { parts }) : NOTHING;
}

/**
 * @param {{history: object[], flows: object|null}} input `history`: history.json rows; `flows`: buildKrInvestorFlowView.
 * @returns {{state: 'pending'|'reflected', us: {date, move}, kr: {date, move}, lines: Array<{id, label, said}>, factLines: string[], pendingQuote: object}|null}
 *   null when either index has no completed one-session move. `pendingQuote`: the pending order as another screen quotes it.
 */
export function koreaSessionLink({ history = [], flows = null, liveDate = null } = {}) {
  const semis = closes(history, SEMIS, 'US');
  const kospi = closes(history, KOSPI, 'KR');
  const usLast = moveAt(semis, semis.length - 1, 'US');
  const krLast = moveAt(kospi, kospi.length - 1, 'KR');
  if (!usLast || !krLast) return null;
  const state = usLast.date >= krLast.date ? 'pending' : 'reflected';
  // The US session the latest KOSPI session followed: the latest one dated before it.
  let before = -1;
  for (let index = 0; index < semis.length; index += 1) if (semis[index].date < krLast.date) before = index;
  // "뒤이은" pairs the KRX session with the US session right before it: when that session's SOX close is missing, an older
  // one is not paired in its place.
  const dayBefore = new Date(Date.parse(`${krLast.date}T12:00:00Z`) - 86400000).toISOString().slice(0, 10);
  const usBefore = before >= 0 && countOpenSessionsBetween(semis[before].date, dayBefore, 'US') === 0 ? moveAt(semis, before, 'US') : null;
  // A pending US session ran after the KRX close (06:00 KST the next morning): the line says which KRX session first
  // trades on it, with the Nasdaq 100 of the same US session beside the semis (12/4: SOX -6.4%, 나스닥 100 -2.6% → 12/7(월)).
  const next = state === 'pending' ? nextKrSession(krLast.date) : null;
  const ndx = state === 'pending' ? closes(history, 'ndx', 'US') : [];
  const ndxIndex = ndx.findIndex((point) => point.date === usLast.date);
  const ndxMove = ndxIndex >= 0 ? moveAt(ndx, ndxIndex, 'US') : null;
  const usSign = state === 'pending' ? printedSign(moveClaim(SEMIS, '반도체(SOX)', usLast)) : 0;
  // `liveDate`: the KRX session trading now (koreaLiveSaid). When it is that next session, it is not "first opening" — it
  // is already trading on the US move (12/11 10:00 read "12/11(금) 한국장이 이 하락 뒤 처음 열립니다" at KOSPI -4%).
  const trading = !!next && next === liveDate;
  const nextSaid = next && usSign ? say(ndxMove ? W.pendingNextWith : W.pendingNext, { nd: krDayName(next), way: usSign < 0 ? '하락' : '상승', ...(ndxMove ? { n: moveClaim('ndx', '나스닥 100', ndxMove) } : {}) }) : NOTHING;
  const pendingM = moveClaim(SEMIS, '반도체(SOX)', usLast);
  const pending = state !== 'pending' ? NOTHING
    : trading ? say(W.pendingTrading, { usDay: shortDate(usLast.date), m: pendingM, nd: krDayName(next) })
      : sayJoin([say(W.pending, { usDay: shortDate(usLast.date), m: pendingM }), nextSaid], ' ');
  const pendingQuote = state === 'pending' && !trading && next && usSign ? say(W.pendingQuote, { nd: krDayName(next), way: usSign < 0 ? '하락' : '상승' }) : NOTHING;
  const flowLine = flowsSaid(flows, kospi);
  const lines = [
    { id: 'korea-pending', label: W.label.session, said: pending },
    { id: 'korea-pair', label: W.label.session, said: usBefore ? pairSaid(usBefore, krLast) : NOTHING },
    { id: 'korea-flows', label: W.label.flows, said: flowLine.said, day: flowLine.day }
  ].filter((line) => line.said.text);
  const factLines = lines.map((line) => `${line.label}: ${line.said.text}`);
  return { state, us: { date: usLast.date, move: usLast.move }, kr: { date: krLast.date, move: krLast.move }, lines, factLines, pendingQuote };
}
