// The rebound as a process rather than one session: which session after the low this is, each session's close against
// that low's close for the leaders and the broad market (반도체 · 나스닥 100 · S&P 500 · 동일가중), and what would confirm
// or fail it. The state and the low are rebound.js's (the Nasdaq-100's low the rebound rose from); the confirmation is
// the follow-through count (rally-attempt.js, Nasdaq Composite closes and volume), the failure the low's own check
// (market-story.js reboundChecks). Sessions are the Nasdaq-100's closes after the low; an index with no close on the low's
// session or on a session is 자료 없음 for that cell, never filled from a neighbouring session.
import { RULES } from '../../rules/thresholds.js';
import { claim, say, sayJoin, NOTHING } from '../../shared/claim.js';
import { shortDate } from '../../content/date-labels.js';
import { readNumber } from '../../shared/number.js';
import { buildCloseSeries } from '../session/close-series.js';
import { FOLLOW_THROUGH_WORDS as FTD } from '../../content/rebound-words.js';
import { volatilityState } from '../sentiment/volatility-state.js';
import { currentRetest } from './rebound.js';

export const REBOUND_TRACK_WORDS = Object.freeze({ title: '반등 추적', confirm: '확인 조건', fail: '실패 조건', missing: '자료 없음', met: '확인', broke: '실패', retest: '저점 재시험',
  reclaim: '회복', lost: '이탈', above: '위', below: '아래', streak: '연속 상승' });
/**
 * The lines of the ladder: the 20-session average (the house's short line, session-stats.js seriesStats ma20) and the
 * 50- and 200-session ones (RULES.trend), every one a simple mean of closes, as rebound.js episodeOf computes them.
 */
export const REBOUND_LADDER_LINES = Object.freeze([20, 50, 200]);
/** The tracker's columns, leaders first. */
export const REBOUND_TRACK_INDEXES = Object.freeze(['sox', 'ndx', 'spx', 'rsp']);

const closesOf = (history, id, through) => new Map(buildCloseSeries(history, id, { through })
  .filter((point) => readNumber(point.value) > 0).map((point) => [point.date, Number(point.value)]));

/** The follow-through condition while it has not happened, on the count's own rule (RULES.rallyAttempt). */
function pendingSaid(asOf) {
  const R = RULES.rallyAttempt;
  return say(`${FTD.index}이 저점 뒤 {m}일째부터 하루 {g} 이상 오르고 거래량이 전날보다 많으면 ${FTD.name}`, { m: String(R.minDay),
    g: claim({ subject: 'rally-rule', measure: 'gainPct', asOf, figures: [{ value: R.gainPct, unit: 'pct', digits: 2, basis: 'gainPct', label: '하루' }] }) });
}

/**
 * The last retest of the S&P 500 low against the VIX spike of that low (volatility-state.js), as one dated line, or NOTHING:
 * "11/17 S&P 500 7,341 < 11/5 저점 7,354, VIX 25.46 < 11/5 고점 28.18 — VIX 비확인; 11/19 VIX 28.44 고점 넘음".
 */
export function retestSaid(retest) {
  if (!retest) return NOTHING;
  const close = (subject, value, digits, date, label) => claim({ subject, measure: 'close', asOf: date, figures: [{ value, unit: 'level', digits, basis: 'close', label }] });
  const head = say('{d} S&P 500 {s} {r1} {pd} 저점 {p}, VIX {v} {r2} {hd} 고점 {h} — {w}', {
    d: shortDate(retest.date), s: close('spx', retest.spx, 0, retest.date, 'S&P 500'), r1: '<', pd: shortDate(retest.priorLow.date), p: close('spx', retest.priorLow.value, 0, retest.priorLow.date, 'S&P 500'),
    v: close('vix', retest.vix, 2, retest.date, 'VIX'), r2: retest.state === 'unconfirmed' ? '<' : '≥', hd: shortDate(retest.spikeHigh.date), h: close('vix', retest.spikeHigh.value, 2, retest.spikeHigh.date, 'VIX'), w: retest.word });
  return retest.refuted ? sayJoin([head, say('{d} VIX {v} {w}', { d: shortDate(retest.refuted.date), v: close('vix', retest.refuted.value, 2, retest.refuted.date, 'VIX'), w: retest.refuted.word })], '; ') : head;
}

/**
 * One index's place on its lines at `asOf` and the session since the low (after `lowDate`) on which it last crossed each:
 * { n, over, since, gap } per line (`since` null when the close stayed on the same side since the low; `gap` the close's
 * distance from the line, %), from the row's episode (rebound.js episodeOf). A line without its sessions is left out.
 */
function linesOf(row, lowDate, asOf) {
  const e = row?.episode;
  if (!e?.lines?.has(asOf)) return [];
  const dates = [...e.lines.keys()].filter((date) => date >= lowDate && date <= asOf).sort();
  return REBOUND_LADDER_LINES.filter((n) => Number.isFinite(e[`ma${n}`])).map((n) => {
    const key = `over${n}`;
    let since = null;
    for (let i = 1; i < dates.length; i += 1) if (e.lines.get(dates[i])[key] !== e.lines.get(dates[i - 1])[key]) since = dates[i];
    return { n, over: e.lines.get(asOf)[key], since, gap: (e.close / e[`ma${n}`] - 1) * 100 };
  });
}

/** The up-streak at `asOf` (sessions closing over the session before, back from the latest) and the up sessions after the low. */
function streakOf(closes, lowDate) {
  const dates = [...closes.keys()].sort();
  const up = (i) => i > 0 && closes.get(dates[i]) > closes.get(dates[i - 1]);
  let streak = 0;
  for (let i = dates.length - 1; up(i); i -= 1) streak += 1;
  const after = dates.map((date, i) => ({ date, i })).filter(({ date }) => date > lowDate);
  return { streak, upDays: after.filter(({ i }) => up(i)).length, sessions: after.length };
}

/** "20일선 회복(12/1), 50일선·200일선 아래": a crossing names its session; lines on the same side without one share a clause. */
export function ladderLinesSaid(lines) {
  const W = REBOUND_TRACK_WORDS;
  const groups = [];
  for (const line of lines) {
    const key = line.since ? (line.over ? 'reclaim' : 'lost') : (line.over ? 'above' : 'below');
    const last = groups.at(-1);
    if (last && !line.since && last.key === key) last.ns.push(line.n);
    else groups.push({ key, ns: [line.n], since: line.since });
  }
  return sayJoin(groups.map((group) => (group.since
    ? say('{n}일선 {w}({d})', { n: String(group.ns[0]), w: W[group.key], d: shortDate(group.since) })
    : say('{ns} {w}', { ns: group.ns.map((n) => `${n}일선`).join('·'), w: W[group.key] }))), ', ');
}

/** "3일 연속 상승(저점 뒤 6일 중 5일 상승)", or the latest session's fall when the streak is 0. */
function streakSaid({ streak, upDays, sessions }, asOf) {
  const since = sessions ? say('저점 뒤 {s}일 중 {u}일 상승', { s: String(sessions), u: String(upDays) }) : NOTHING;
  // One up session is that session's close, not a run ("1일 연속 상승").
  const head = streak > 1 ? say('{k}일 {w}', { k: String(streak), w: REBOUND_TRACK_WORDS.streak }) : say(streak ? '{d} 상승 마감' : '{d} 하락 마감', { d: shortDate(asOf) });
  return since.text ? say('{h}({s})', { h: head, s: since }) : head;
}

/**
 * Each tracked index on its 20-, 50- and 200-session lines since the rebound's low, with its up-streak, or null.
 * @returns {{rows: Array<{id, label, lines, streak, upDays, sessions, said, linesSaid, cells}>, said: object, count: object, crossedOn: string[]}|null}
 *   `crossedOn`: the ids that crossed a line on `asOf` itself (the lede says their ladder that session); `count`: how many
 *   indexes close over each line.
 */
export function reboundLadderOf({ history = [], rows = {}, low = null, asOf = null, indexes = [] } = {}) {
  if (!low?.date || !asOf) return null;
  const out = indexes.filter((spec) => rows[spec.id]?.asOf === asOf).map((spec) => {
    const lines = linesOf(rows[spec.id], low.date, asOf);
    if (!lines.length) return null;
    const streak = streakOf(closesOf(history, spec.id, asOf), low.date);
    const linesSaid = ladderLinesSaid(lines);
    // One cell per ladder line (자료 없음 where the record is too short for it), so every row has the same columns.
    const cells = REBOUND_LADDER_LINES.map((n) => lines.find((line) => line.n === n) || { n, over: null, since: null, gap: null }).map((line) => (line.gap == null
      ? { n: line.n, over: null, since: null, said: say(REBOUND_TRACK_WORDS.missing) } : { n: line.n, over: line.over, since: line.since,
      said: say(line.since ? '{w} {d} · {g}' : '{w} {g}', { w: REBOUND_TRACK_WORDS[line.since ? (line.over ? 'reclaim' : 'lost') : (line.over ? 'above' : 'below')], d: line.since ? shortDate(line.since) : '',
        g: claim({ subject: `rebound-ladder:${spec.id}`, measure: `vsMa${line.n}`, asOf, figures: [{ value: line.gap, unit: 'pct', basis: `vsMa${line.n}`, label: `${spec.label} ${line.n}일선` }] }) }) }));
    return { id: spec.id, label: spec.label, lines, ...streak, linesSaid, streakSaid: streakSaid(streak, asOf), cells,
      said: say('{lab}: {l} · {s}', { lab: spec.label, l: linesSaid, s: streakSaid(streak, asOf) }) };
  }).filter(Boolean);
  if (!out.length) return null;
  const count = Object.fromEntries(REBOUND_LADDER_LINES.map((n) => [n, out.filter((row) => row.lines.some((line) => line.n === n && line.over)).length]));
  return { rows: out, said: sayJoin(out.map((row) => row.said), '; '), count,
    read: say('{d} 종가 기준 {t}개 지수 가운데 20일선 위 {a}개, 50일선 위 {b}개, 200일선 위 {c}개입니다.', { d: shortDate(asOf), t: String(out.length), a: String(count[20]), b: String(count[50]), c: String(count[200]) }),
    crossedOn: out.filter((row) => row.lines.some((line) => line.since === asOf)).map((row) => row.id) };
}

/**
 * The tracker of an opening's rebound, or null without one.
 * @param {{history: object[], rows: object, rebound: object|null, asOf: string, indexes: Array<{id:string, label:string}>, ftd?: object}} input
 *   `rebound`: rebound.js's state with its `checks` (market-story.js); `ftd`: the follow-through sentence once it happened
 *   after the low (empty otherwise); `indexes`: the columns' specs in REBOUND_TRACK_INDEXES order.
 * @returns {{state:string, word:string, low:object, day:number, columns:Array<{id:string,label:string}>,
 *   rows:Array<{date:string, day:number, cells:Array<{id:string, value:number|null, said:object}>, said:object}>,
 *   head:object, confirm:{met:boolean, said:object}|null, fail:{met:boolean, said:object}, said:object}|null}
 *   `rows`: the last RULES.reboundTrack.sessionsMax sessions after the low, oldest first; `said`: the whole as one line;
 *   `ladder`: reboundLadderOf's lines and streaks (passed in when the caller already read it).
 */
export function reboundTrackOf({ history = [], rows = {}, rebound = null, asOf = null, indexes = [], ftd = NOTHING, ftdEroded = false, ladder = undefined } = {}) {
  if (!rebound?.low?.date || !asOf || !rows.ndx) return null;
  const low = rebound.low;
  const closes = Object.fromEntries(indexes.map((spec) => [spec.id, closesOf(history, spec.id, asOf)]));
  const sessions = [...closes.ndx.keys()].filter((date) => date > low.date).sort();
  if (!sessions.length) return null;
  const cell = (spec, date) => {
    const base = closes[spec.id].get(low.date), now = closes[spec.id].get(date);
    const value = base && now ? (now / base - 1) * 100 : null;
    return { id: spec.id, value, said: value == null ? say(REBOUND_TRACK_WORDS.missing)
      : say('{c}', { c: claim({ subject: `rebound-track:${spec.id}`, measure: 'fromReboundLow', asOf: date, figures: [{ value, unit: 'pct', basis: 'fromReboundLow', label: spec.label }] }) }) };
  };
  const shown = sessions.slice(-RULES.reboundTrack.sessionsMax);
  const first = sessions.length - shown.length + 1;
  const trackRows = shown.map((date, i) => {
    const cells = indexes.map((spec) => cell(spec, date));
    const list = sayJoin(cells.map((item, k) => say('{lab} {v}', { lab: indexes[k].label, v: item.said })), ', ');
    return { date, day: first + i, cells, said: say('{d}({k}일째) {list}', { d: shortDate(date), k: String(first + i), list }) };
  });
  const head = say('{d} 저점 뒤 {n}일째', { d: shortDate(low.date), n: String(sessions.length) });
  const failed = rebound.state === 'failed';
  const confirm = failed ? null : ftd?.text ? { met: true, eroded: !!ftdEroded, said: ftd } : { met: false, said: pendingSaid(asOf) };
  const fail = failed
    ? { met: true, said: say('{lab}이 {d} 종가 {low} 아래로 마감해 반등 실패', { lab: rows.ndx.label, d: shortDate(low.date),
      low: claim({ subject: 'ndx', measure: 'reboundFrom', asOf, figures: [{ value: low.value, unit: 'level', digits: 0, basis: 'reboundFrom', label: rows.ndx.label }] }) }) }
    : { met: false, said: rebound.checks?.said?.[0] || NOTHING };
  const said = sayJoin([
    say('{head}({w}).', { head, w: rebound.word }),
    say('{r}.', { r: sayJoin(trackRows.map((row) => row.said), '; ') }),
    // The follow-through sentence ends itself; the conditions are clauses.
    confirm ? say(confirm.met ? '{lab}: {c}' : '{lab}: {c}.', { lab: REBOUND_TRACK_WORDS.confirm, c: confirm.said }) : NOTHING,
    fail.said.text ? say('{lab}: {c}.', { lab: REBOUND_TRACK_WORDS.fail, c: fail.said }) : NOTHING
  ], ' ');
  // Only a retest on or after the low the tracker counts from is this rebound's (rebound.js currentRetest, 심리 reads it too).
  const retest = currentRetest(volatilityState(history, { through: asOf })?.retest, low.date);
  return { state: rebound.state, word: rebound.word, low, day: sessions.length, columns: indexes.map(({ id, label }) => ({ id, label })), rows: trackRows, head, confirm, fail, said,
    ladder: ladder === undefined ? reboundLadderOf({ history, rows, low, asOf, indexes }) : ladder,
    retest: retest ? { ...retest, said: retestSaid(retest) } : null };
}
