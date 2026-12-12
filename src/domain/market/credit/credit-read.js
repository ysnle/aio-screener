// The high-yield credit reading every surface shares: the 20-session OAS change on US close sessions, the one HY
// observation, the widening record with its hysteresis, the slower 60-observation split, and the verdict with its cause,
// the 양호 conditions a 중립 misses and the release condition of a 부담. Thresholds are RULES.credit.
import { finite, isCloseSessionDate, sessionPointBack, RECORD_FULL_YEAR, recordPercentile } from '../session/close-series.js';
import { seriesStats, bp, recordEnterLine } from '../session/session-stats.js';
import { isIsoDay } from '../../shared/session-date.js';
import { latchedState } from '../../shared/latch.js';
import { signedText } from '../../shared/number.js';
import { RULES } from '../../rules/thresholds.js';
import { lagWindow, lagWindowLabel } from '../session/lag-span.js';
import { percentileOf } from '../../shared/percentile.js';
import { spreadBp, spreadMoveBp } from './credit-units.js';

// T05 (expert review 2026-10-13): the credit axis read only the level and the 5-day change, so +44bp in 20 sessions to the
// top of the one-year range still read '양호·안정'. The 20-session change comes from the published daily HY OAS series.
// every screen's 20-session spread change
// is this one reading — the FRED observations on US close sessions, 20 of them back — so 매크로 and the paired readings
// quote the same number as the credit axis. `id` is any OAS series (hyOas, igOas, cccOas).
export function oasDelta20Bp(macroHistory, id = 'hyOas', through = null) {
  const byDate = new Map();
  for (const row of macroHistory?.series?.[id]?.observations || []) {
    const date = String(Array.isArray(row) ? row[0] : row?.date || '').slice(0, 10);
    const value = finite(Array.isArray(row) ? row[1] : row?.value);
    if (value != null && isIsoDay(date) && (!through || date <= through) && isCloseSessionDate(date, 'US')) byDate.set(date, value);
  }
  const stat = seriesStats([...byDate.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, value]) => ({ date, value })));
  return stat?.d20 != null ? { value: bp(stat.value, stat.d20), date: stat.date, from: stat.d20Date, level: stat.value, d5: bp(stat.value, stat.d5) } : null;
}

/** Five-observation real-yield and breakeven change on their common dates, or null. */
export function commonDateSplit(macroHistory, through = null) {
  const read = (id) => new Map((macroHistory?.series?.[id]?.observations || []).map((row) => [String(row[0]).slice(0, 10), finite(row[1])]));
  const real = read('realYield10'), bei = read('breakeven10');
  const dates = [...real.keys()].filter((d) => real.get(d) != null && bei.get(d) != null && (!through || d <= through)).sort();
  const last = dates.at(-1), base = dates.at(-6);
  return base ? { date: last, from: base, real5: real.get(last) - real.get(base), breakeven5: bei.get(last) - bei.get(base),
    label: lagWindowLabel({ kind: 'observations', sessions: 5, fromDate: base, toDate: last }) } : null;
}

/** A HY change's face name with its own observation dates (lag-span.js): "5거래일(11/19 → 11/27)"; bare when undated. */
export const hyWindowName = (obs, sessions) => obs?.[`window${sessions}`]?.label || `${sessions}거래일`;

export function hyDelta20Bp(macroHistory, through = null) {
  return oasDelta20Bp(macroHistory, 'hyOas', through);
}

/**
 * The one HY spread observation every credit reader takes its level and its changes from: { level, change5, change20,
 * asOf, source } (bp), all from one dated observation. The published daily OAS series (macro-history) wins; the snapshot
 * (`credit`: hyBp, hyDelta5Bp, hyDelta20Bp, hyAsOf) is read only when the series has no 20-session reading. The level
 * from data.json beside a 5-session change from macro-history disagreed by one observation on 11-10 and split 오늘 from 매크로.
 */
export function hyObservation({ macroHistory = null, credit = null, through = null } = {}) {
  const series = hyDelta20Bp(macroHistory, through);
  // Each change carries its own window (lag-span.js): the face prints its from → to observation dates with the name.
  if (series) return { level: series.level * 100, change5: series.d5 ?? null, change20: series.value, asOf: series.date, source: 'macro-history',
    window5: lagWindow(macroHistory, 'hyOas', { sessions: 5, through }), window20: lagWindow(macroHistory, 'hyOas', { sessions: 20, through }) };
  const level = finite(credit?.hyBp);
  if (level == null) return null;
  return { level, change5: finite(credit.hyDelta5Bp), change20: finite(credit.hyDelta20Bp), asOf: credit.hyAsOf || null, source: 'snapshot' };
}

// HY +40bp in 20 sessions was the 96th percentile of its own 20-session changes, yet the credit
// axis could not go past 중립. The 20-session changes are measured against the series' own record (last 252); a change at
// or above its 90th percentile (or 2 x widen20dBp while the record is short) enters 부담, and the state holds until the
// 20-session change is back under widen20dBp (and the five-session change is under widenWatch5dBp).
export function hyWidening20Record(macroHistory, through = null) {
  const byDate = new Map();
  for (const row of macroHistory?.series?.hyOas?.observations || []) {
    const date = String(Array.isArray(row) ? row[0] : row?.date || '').slice(0, 10);
    const value = finite(Array.isArray(row) ? row[1] : row?.value);
    if (value != null && isIsoDay(date) && (!through || date <= through) && isCloseSessionDate(date, 'US')) byDate.set(date, value * 100);
  }
  const series = [...byDate.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([date, value]) => ({ date, value }));
  const rule = RULES.credit;
  const keep = RECORD_FULL_YEAR + rule.latchSessions;
  const changes = [];
  for (let index = Math.max(20, series.length - keep); index < series.length; index += 1) {
    const base = sessionPointBack(series.slice(Math.max(0, index - 40), index + 1), 20);
    const base5 = sessionPointBack(series.slice(Math.max(0, index - 12), index + 1), 5);
    if (base) changes.push({ date: series[index].date, value: series[index].value - base.value, d5: base5 ? series[index].value - base5.value : null });
  }
  const last = changes.at(-1);
  if (!last) return null;
  // each session is judged on the record it had then — today's line moved the start (10/30 → 11/3).
  const enterAt = (end) => recordEnterLine(changes, end, rule.stress20dPct, rule.recordMin, rule.widen20dBp, rule.stress20dMultiple * rule.widen20dBp);
  const enterBp = enterAt(changes.length);
  const from = Math.max(0, changes.length - rule.latchSessions);
  // released only when the five-session change is also under widenWatch5dBp (a spiked base is not an easing).
  const latch = latchedState(changes.slice(from).map((point, i) => ({ ...point, enter: enterAt(from + i + 1) })), (point) => point.value >= point.enter,
    (point) => point.value < rule.widen20dBp && !(point.d5 != null && point.d5 >= rule.widenWatch5dBp));
  const rank = recordPercentile(changes.slice(-RECORD_FULL_YEAR), last.value);
  return { value: last.value, date: last.date, enterBp, pct: rank.pct, n: rank.n, highest: rank.highest, stress: latch.on, since: latch.since };
}

// Where a spread level sits in its own kept record (every observation, about three years), the
// percentile 매크로's range picture draws (macro-chain.js spreadRange computes the same number for every tier). The HY
// level stood at the 95th percentile while the verdict read 중립 with no sentence saying why — the verdict's lines are
// fixed (RULES.credit), the record is not; the reading (credit-reading.js) now says both. null under 120 observations.
/** The kept observations of a spread tier ([day, value in %] each, oldest first) on or before `through`. */
export function oasLevelRows(macroHistory, id = 'hyOas', through = null) {
  return (macroHistory?.series?.[id]?.observations || [])
    .map((row) => [String(Array.isArray(row) ? row[0] : row?.date || '').slice(0, 10), finite(Array.isArray(row) ? row[1] : row?.value)])
    .filter(([day, value]) => value != null && isIsoDay(day) && (!through || day <= through));
}
export function oasLevelRecord(macroHistory, id = 'hyOas', through = null, rows = oasLevelRows(macroHistory, id, through)) {
  if (rows.length < 120) return null;
  const now = rows.at(-1)[1];
  return { bp: now * 100, pct: Math.round(percentileOf(rows.map(([, value]) => value), now)), since: rows[0][0], date: rows.at(-1)[0], n: rows.length };
}

// the slower credit split — HY over 60 sessions against CCC and investment grade over the same span. Returned
// only when HY widened RULES.credit.widen60dBp or more, or CCC widened faster than HY by RULES.credit.cccGap60dBp.
export function creditDispersion(macroHistory, through = null) {
  const C = RULES.credit;
  const obs = (key) => (macroHistory?.series?.[key]?.observations || [])
    .map((row) => ({ date: String(Array.isArray(row) ? row[0] : row?.date || '').slice(0, 10), value: finite(Array.isArray(row) ? row[1] : row?.value) }))
    .filter((row) => row.value != null && (!through || row.date <= through));
  const change = (key, n) => { const rows = obs(key); if (rows.length <= n) return null; const now = rows.at(-1), then = rows.at(-1 - n); return { now: now.value * 100, then: then.value * 100, from: then.date, bp: (now.value - then.value) * 100 }; };
  const n = C.dispersionSessions;
  const hy = change('hyOas', n), ccc = change('cccOas', n), ig = change('igOas', n);
  if (!hy) return null;
  const lowerRated = ccc != null && ccc.bp - hy.bp >= C.cccGap60dBp;
  if (hy.bp < C.widen60dBp && !lowerRated) return null;
  // Both ends carry the unit (credit-units.js), so a face's faceUnits turns "376bp → 365bp" into "3.76%p → 3.65%p"; the
  // bare "376→365bp" became "376→3.65%p".
  const parts = [`하이일드 ${spreadMoveBp(hy.bp)}(${spreadBp(hy.then)} → ${spreadBp(hy.now)})`];
  if (ccc) parts.push(`CCC ${spreadMoveBp(ccc.bp)}`);
  if (ig) parts.push(`투자등급 ${spreadMoveBp(ig.bp)}(${spreadBp(ig.now)})`);
  const igCalm = ig != null && ig.bp < C.widen20dBp;
  return { sessions: n, from: hy.from, hyBp: hy.bp, cccBp: ccc?.bp ?? null, igBp: ig?.bp ?? null, igCalm, lowerRated, row: parts.join(' / ') };
}

// C01/C02/D01: one credit judgement for every surface (market-state axis, briefing, scenarios, sentiment).
// 'favorable' = low level, not widening over 5 days or 20 sessions; 'burden' = stress level or a
// fast 5-day widening, or a 20-session widening in the top of its own record (hy20Stress, with hysteresis);
// everything else is 'neutral'. Callers must not re-derive "calm" from the level alone.
// the Cboe put/call condition is gone with its source (Cboe terms forbid storing it).
// 양호 also needs the lowest grade not to be pulling away — CCC widening RULES.credit.cccGap60dBp more than HY over
// 60 sessions (lowerRated, creditDispersion) holds the verdict at 중립. In 500 sessions it bound on six, all 10/27-11/12,
// when the axis read 양호 beside its own 'CCC +284bp' caveat.
export function creditState({ hyBp = null, hy5 = null, hy20 = null, hy20Stress = false, lowerRated = false } = {}) {
  if (finite(hyBp) == null) return 'unknown';
  if (hyBp >= RULES.credit.stressAtBp || (hy5 != null && hy5 >= RULES.credit.widen5dBp) || hy20Stress) return 'burden';
  const widening20 = hy20 != null && hy20 >= RULES.credit.widen20dBp;
  if (hyBp < RULES.credit.tightBelowBp && hy5 != null && hy5 <= RULES.credit.calm5dBp && !widening20 /* a 5-day change of 0 sits inside the noise (IQR -6~+6bp) */ && !lowerRated) return 'favorable';
  return 'neutral';
}

// The basis of a credit verdict (credit-reading.js CREDIT_BASIS_WORDS names each): the one input that decided it.
export function creditBasis(j) {
  const C = RULES.credit;
  if (!j || j.state === 'unknown' || !Number.isFinite(j.hyBp)) return 'unknown';
  if (j.state === 'burden') {
    if (j.cause?.level) return 'level';
    if (j.cause?.fast5) return 'fast5';
    return j.record?.enterBp != null && j.hy20 != null && j.hy20 < j.record.enterBp ? 'held20' : 'record20';
  }
  if (j.state === 'favorable') return 'calm';
  if (j.hy20 != null && j.hy20 >= C.widen20dBp) return 'widen20';
  const quiet = creditState({ hyBp: j.hyBp, hy5: j.hy5, hy20: j.hy20, hy20Stress: false, lowerRated: false }) === 'favorable';
  return j.lowerRated && quiet ? 'lowerRated' : 'edge';
}

/**
 * The typed credit judgement from inputs already read — the level and the 5-/20-session changes in bp, the 20-session
 * record (hyWidening20Record) and the lower-rated leg. credit-reading.js creditJudgement reads them from the OAS history;
 * the 시장 상태 credit axis (market-read.js) from its session-aligned observation. Both get state, cause and basis here,
 * so neither re-derives them. `hy20Stress`: the 20-session latch (the record's, else stress20dMultiple x widen20dBp).
 */
export function creditJudgementOf({ hyBp = null, hy5 = null, hy20 = null, record = null, lowerRated = false } = {}) {
  const C = RULES.credit;
  const hy20Stress = record ? !!record.stress : (hy20 != null && hy20 >= C.widen20dBp && hy20 >= C.stress20dMultiple * C.widen20dBp);
  const state = creditState({ hyBp, hy5, hy20, hy20Stress, lowerRated });
  const out = { state, lowerRated, cause: creditCause({ hyBp, hy5, hy20Record: hy20Stress ? { stress: true } : null }), hyBp, hy5, hy20, record, hy20Stress };
  out.basis = creditBasis(out);
  return out;
}

// Codex audit F06 (2026-10-15): which input made the credit verdict a 부담 — the level, a fast 5-session widening or a
// 20-session widening at the top of its own record. The macro chain sentence and gauge said "수준이 부담" for a 316bp
// (neutral) level whose 20-session +40bp widening (96th percentile) was the real trigger. One owner, many readers.
export function creditCause({ hyBp = null, hy5 = null, hy20Record = null } = {}) {
  const level = finite(hyBp) != null && hyBp >= RULES.credit.stressAtBp;
  const fast5 = finite(hy5) != null && hy5 >= RULES.credit.widen5dBp;
  const wide20 = hy20Record?.stress === true;
  const primary = level ? 'level' : fast5 ? 'fast5' : wide20 ? 'wide20' : null;
  return { level, fast5, wide20, primary };
}

// Which 양호 conditions of creditState a 중립 reading misses, each with its value and the line it misses. A 중립 sentence
// names these instead of guessing a cause — a CCC gap alone holds 중립 while the level and 20-session change are quiet.
export function creditNeutralCause({ hyBp = null, hy5 = null, hy20 = null, lowerRated = false, cccGapBp = null } = {}) {
  const C = RULES.credit;
  const bp = (value) => signedText(value, 0, 'bp');
  const misses = [];
  if (finite(hyBp) != null && hyBp >= C.tightBelowBp) misses.push(`수준 ${Math.round(hyBp)}bp(양호는 ${C.tightBelowBp}bp 미만)`);
  // 양호 needs a 5-session change (creditState), so a missing one is a miss to name too.
  if (finite(hy5) == null) misses.push(`5거래일 변화 기록 없음(양호는 +${C.calm5dBp}bp 이하 확인 필요)`);
  else if (hy5 > C.calm5dBp) misses.push(`5거래일 ${bp(hy5)}(양호는 +${C.calm5dBp}bp 이하)`);
  if (finite(hy20) != null && hy20 >= C.widen20dBp) misses.push(`20거래일 ${bp(hy20)}(양호는 +${C.widen20dBp}bp 미만)`);
  if (lowerRated) misses.push(`CCC와 하이일드의 60관측 확대 차이${finite(cccGapBp) != null ? ` ${Math.round(cccGapBp)}bp` : ''}(양호는 ${C.cccGap60dBp}bp 미만)`);
  return misses;
}

// The one release condition of a credit 부담, naming only the legs still to clear. While the 20-session widening latch
// holds (hy20Stress) it lets go only with the 20-session change under +25bp and five sessions under +15bp; without the
// latch the 부담 comes from the level or a five-session widening of +25bp, so those are the legs (creditState).
/**
 * The release legs still open, each `{ subject, line, when, must, now }`: "하이일드 스프레드" · "350bp 아래로" · "내려오고" ·
 * "내려와야" · "(지금 +22bp)" — the joined condition (creditReleaseText) and one sentence per leg (creditFlip) read them.
 */
export function creditReleaseLegs({ hyBp = null, hy5 = null, hy20 = null, latched = false } = {}) {
  const C = RULES.credit;
  const legs = [];
  const fiveLimit = latched ? C.widenWatch5dBp : C.widen5dBp;
  const now = (value) => (finite(value) != null ? `(지금 ${signedText(value, 0, 'bp')})` : '');
  if (finite(hyBp) == null || hyBp >= C.stressAtBp) legs.push({ subject: '하이일드 스프레드', line: `${C.stressAtBp}bp 아래로`, when: '내려오고', must: '내려와야', now: '' });
  if (finite(hy5) == null || hy5 >= fiveLimit) legs.push({ subject: '5거래일 확대', line: `+${fiveLimit}bp 아래로`, when: '줄고', must: '줄어야', now: now(hy5) });
  if (latched && (finite(hy20) == null || hy20 >= C.widen20dBp)) legs.push({ subject: '20거래일 확대', line: `+${C.widen20dBp}bp 아래로`, when: '줄고', must: '줄어야', now: now(hy20) });
  return legs;
}

export function creditReleaseText({ hyBp = null, hy5 = null, hy20 = null, latched = false } = {}) {
  const legs = creditReleaseLegs({ hyBp, hy5, hy20, latched }).map((leg) => `${leg.subject}가 ${leg.line} ${leg.when}${leg.now}`);
  if (!legs.length) return '해제 조건은 모두 충족 — 다음 종가에서 중립으로 바뀜';
  const text = legs.join(' ').replace(/고(\([^)]*\))?$/, '면$1');
  return `${text} 중립`;
}
