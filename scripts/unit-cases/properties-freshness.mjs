// Properties of the freshness grades over generated clocks and session bases (registered NYSE/KRX years 2025-2027): an
// older basis is never fresher, time never makes a value fresher, the latest completed session is current and N sessions
// behind is graded by N (not by calendar days, not by the fetch clock), and a missing clock is never current.
// Oracle: the registered calendar (resolveMarketCalendarSession) on a wall clock computed here.
// src/data/quality/quote-cross-source.js is network and globals only (fetch, setTimeout, window.AIO); it has no pure part
// to state a property on, so it is not covered here.
import { exhaust, forAll, gen, report } from '../lib/property.mjs';
import { resolveMarketCalendarSession, observationSessionState, sessionLagGrade, isSessionCurrent, MARKET_CALENDAR_REGISTRY } from '../../src/domain/market/session/market-calendar.js';
import { freshnessState, livenessState, sessionLagState, unchangedArtifactUsable } from '../../src/data/contracts/artifact-freshness.js';
import { FRESHNESS_POLICY } from '../../src/domain/shared/freshness-policy.js';
import { describeQuoteCurrentness } from '../../src/domain/market/session/quote-currentness.js';

// Real defects found on the current code (name, input, observed, expected); recorded instead of failing.
export const counterexamples = [];

const MIN = 60000;
const HOUR = 3600000;
const DAY = 86400000;
const RANK = { current: 0, late: 1, stale: 2 };
const ZONE = { US: 'America/New_York', KR: 'Asia/Seoul' };
const FORMAT = Object.fromEntries(Object.entries(ZONE).map(([m, timeZone]) => [m, new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })]));
const OFFSET = { US: new Map(), KR: new Map() };
function local(market, ms) {
  const hour = Math.floor(ms / HOUR);
  let offset = OFFSET[market].get(hour);
  if (offset === undefined) {
    const p = {};
    for (const part of FORMAT[market].formatToParts(new Date(hour * HOUR))) p[part.type] = part.value;
    offset = Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - hour * HOUR) / MIN);
    OFFSET[market].set(hour, offset);
  }
  return new Date(ms + offset * MIN).toISOString().slice(0, 10);
}
function closeInstant(market, date, hhmm) {
  if (market === 'KR') return Date.parse(`${date}T${hhmm}:00+09:00`);
  for (const offset of ['-05:00', '-04:00']) {
    const ms = Date.parse(`${date}T${hhmm}:00${offset}`);
    if (local('US', ms) === date && new Intl.DateTimeFormat('en-US', { timeZone: ZONE.US, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ms)) === hhmm) return ms;
  }
  throw new Error(`no instant for ${date} ${hhmm}`);
}
const addDays = (date, n) => new Date(Date.parse(`${date}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const registered = (market, date) => !!MARKET_CALENDAR_REGISTRY[market === 'KR' ? 'KRX' : 'NYSE'][date.slice(0, 4)];
const SESSIONS = {};
const INDEX = {};
for (const market of ['US', 'KR']) {
  SESSIONS[market] = []; INDEX[market] = new Map();
  for (let date = '2025-01-01'; date <= '2027-12-31'; date = addDays(date, 1)) {
    const s = resolveMarketCalendarSession({ market, date });
    if (s.status !== 'open') continue;
    INDEX[market].set(date, SESSIONS[market].length);
    SESSIONS[market].push({ date, closeMs: closeInstant(market, date, s.close) });
  }
}
function oracleLatest(market, ms) {
  if (!registered(market, local(market, ms))) return null;
  const list = SESSIONS[market];
  let lo = 0, hi = list.length - 1, found = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (list[mid].closeMs <= ms) { found = mid; lo = mid + 1; } else hi = mid - 1; }
  return found < 0 ? null : list[found];
}
/** Sessions after `basis` through the latest completed one (0 when the basis is on or after it). */
function oracleLag(market, basis, latest) {
  if (basis >= latest.date) return 0;
  let n = 0;
  for (let i = INDEX[market].get(latest.date); i >= 0 && SESSIONS[market][i].date > basis; i -= 1) n += 1;
  return n;
}
const NOW_LO = Date.parse('2025-02-01T00:00:00Z');
const NOW_HI = Date.parse('2027-12-30T00:00:00Z');

// ---- broken variants ----
// P2788: the grade from the fetch/check clock alone (a producer re-confirming two-sessions-old content read 'current').
const variantFetchClockOnly = (row, now) => livenessState(row, now);
// P2219 class: a one-behind value excused over a weekend (current again on Saturday after reading late on Friday night).
const variantWeekendExcuse = (row, now) => {
  const got = sessionLagState(row, now);
  if (got?.state === 'late' && [0, 6].includes(new Date(now - 5 * HOUR).getUTCDay())) return { ...got, state: 'current' };
  return got;
};
// P2055 class: a basis that is not itself a session (holiday/weekend date) is skipped, so the row grades current by default.
const variantSkipNonSessionBasis = (row, now) => {
  const [market, day] = Object.entries(row.basisSession)[0];
  return INDEX[market].has(day) ? sessionLagState(row, now) : null;
};
// P1090/P1065: age in calendar days against a day budget instead of sessions (a Monday read of Friday's close went stale).
const variantCalendarDays = (row, now) => {
  const [market, day] = Object.entries(row.basisSession)[0];
  const ageDays = (Date.parse(`${local(market, now)}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / DAY;
  return { state: ageDays <= 1 ? 'current' : ageDays <= 2 ? 'late' : 'stale', lagByMarket: { [market]: ageDays } };
};

const rankOf = (graded) => (graded == null ? 0 : RANK[graded.state ?? graded]);

export default async function run({ fail }) {
  const results = [];

  // 1. Monotone in the basis (P2788/P2055): at a fixed now, an older basis session is never graded fresher, nor given a
  // smaller lag, than a newer one.
  const basisGen = gen.record({ market: gen.pick(['US', 'KR']), now: gen.int(NOW_LO, NOW_HI), a: gen.int(0, 25), b: gen.int(0, 25) });
  const basisMonotone = (lagState) => ({ market, now, a, b }) => {
    const today = local(market, now);
    const older = addDays(today, -Math.max(a, b)), newer = addDays(today, -Math.min(a, b));
    const o = lagState({ basisSession: { [market]: older } }, now), n = lagState({ basisSession: { [market]: newer } }, now);
    if (rankOf(o) < rankOf(n)) return `${market} ${older} graded ${o?.state ?? 'none'} fresher than ${newer} ${n?.state ?? 'none'}`;
    if (o && n && o.lagByMarket[market] < n.lagByMarket[market]) return `lag ${o.lagByMarket[market]} for ${older} < ${n.lagByMarket[market]} for ${newer}`;
    return true;
  };
  results.push(forAll('older basis never fresher', basisGen, basisMonotone(sessionLagState), { runs: 1500 }));

  // 2. Monotone in time (P1090/P2219): a fixed basis and check clock never become fresher as now advances, for the
  // session grade, the liveness grade and their combination.
  const timeGen = gen.record({ market: gen.pick(['US', 'KR']), now: gen.int(NOW_LO, NOW_HI), back: gen.int(0, 12), checkedBack: gen.int(0, 30 * 60), step: gen.int(1, 6 * 24 * 60) });
  const timeMonotone = (lagState, grade) => ({ market, now, back, checkedBack, step }) => {
    const row = { basisSession: { [market]: addDays(local(market, now), -back) }, checkedAt: new Date(now - checkedBack * MIN).toISOString(), expectedEveryMinutes: 30, staleAfterMinutes: 12 * 60 };
    const later = now + step * MIN;
    // Past the registered years the session grade is null by contract (callers fall back to the day budget); not a regression.
    if (!registered(market, local(market, later))) return true;
    if (rankOf(lagState(row, later)) < rankOf(lagState(row, now))) return `session grade ${lagState(row, now)?.state} -> ${lagState(row, later)?.state} after ${step} minutes`;
    if (RANK[livenessState(row, later)] < RANK[livenessState(row, now)]) return 'liveness got fresher';
    return RANK[grade(row, later)] >= RANK[grade(row, now)] || `grade ${grade(row, now)} -> ${grade(row, later)}`;
  };
  results.push(forAll('time never makes a value fresher', timeGen, timeMonotone(sessionLagState, freshnessState), { runs: 1500 }));

  // 3. The grade follows the session count (P2788/P2055): basis on the latest completed session is current; N sessions
  // behind reports lag N, stale for N > maxLag, and for N = 1 current only while the latest close is under the grace.
  const { maxLag, graceMs } = FRESHNESS_POLICY.factorSession;
  const lagGen = gen.record({ market: gen.pick(['US', 'KR']), now: gen.int(NOW_LO, NOW_HI), behind: gen.int(0, 8) });
  const lagProp = (grade) => ({ market, now, behind }) => {
    const latest = oracleLatest(market, now);
    const i = INDEX[market].get(latest.date) - behind;
    if (i < 0) return true;
    const basis = SESSIONS[market][i].date;
    const row = { basisSession: { [market]: basis }, checkedAt: new Date(now - 10 * MIN).toISOString(), expectedEveryMinutes: 30, staleAfterMinutes: 12 * 60 };
    const want = behind === 0 ? 'current' : behind > maxLag ? 'stale' : now - latest.closeMs <= graceMs ? 'current' : 'late';
    const got = grade(row, now);
    if (got.state !== want) return `${market} ${basis} is ${behind} behind ${latest.date} at ${new Date(now).toISOString()}: ${got.state} vs ${want}`;
    return got.lagByMarket?.[market] === undefined || got.lagByMarket[market] === behind || `lag ${got.lagByMarket[market]} vs ${behind}`;
  };
  results.push(forAll('grade follows the session count', lagGen, lagProp(sessionLagState), { runs: 1500 }));
  results.push(forAll('combined grade follows the session count', lagGen, lagProp((row, now) => ({ state: freshnessState(row, now) })), { runs: 600 }));

  // 4. Weekends and holidays alone never age a value (P2595/P1090): a basis on the latest completed session stays
  // current at every instant until the next session closes — every gap of the registered calendars, swept hourly.
  const gaps = [];
  for (const market of ['US', 'KR']) {
    const list = SESSIONS[market];
    for (let i = 0; i < list.length - 1; i += 1) if (list[i + 1].closeMs - list[i].closeMs > 30 * HOUR) gaps.push({ market, i });
  }
  const closedGapProp = (lagState) => ({ market, i }) => {
    const { date, closeMs } = SESSIONS[market][i];
    for (let now = closeMs; now < SESSIONS[market][i + 1].closeMs; now += HOUR) {
      const got = lagState({ basisSession: { [market]: date } }, now);
      if (got?.state !== 'current') return `${market} ${date} graded ${got?.state} at ${new Date(now).toISOString()} with no session closed since`;
    }
    return true;
  };
  results.push(exhaust('weekends and holidays alone never age a value', gaps, closedGapProp(sessionLagState)));

  // 5. A missing or unparsable clock is never current (P2788): liveness and the combined grade are 'unknown', the
  // observation state is null and isSessionCurrent is not true; a quote set without a dated observation is 'none'.
  const GARBAGE = [undefined, null, '', 'abc', 'NaN', 'undefined', '2026-13-01', 'T10:00', {}, [], NaN, Infinity];
  const missingProp = ({ clock, basis, market, now }) => {
    const row = { checkedAt: clock, producedAt: clock, expectedEveryMinutes: 30, staleAfterMinutes: 720, basisSession: { [market]: '2026-06-01' } };
    if (livenessState(row, now) !== 'unknown') return `liveness ${livenessState(row, now)} for ${String(clock)}`;
    if (freshnessState(row, now) !== 'unknown') return `freshness ${freshnessState(row, now)} for ${String(clock)}`;
    if (observationSessionState({ market, sessionDate: basis, observedAt: clock, now }) !== null) return `observation state for ${String(basis)}/${String(clock)}`;
    if (isSessionCurrent({ market, sessionDate: basis, observedAt: clock, now }) === true) return 'isSessionCurrent true without a clock';
    if (sessionLagState({ basisSession: { [market]: basis } }, now)?.state === 'current' && basis != null && typeof basis === 'string' && basis.length) return `basis ${basis} graded current`;
    return describeQuoteCurrentness({ observations: [{ symbol: '^GSPC', observedMs: Date.parse(clock) }], nowMs: now }).state === 'none' || 'quote currentness without a clock';
  };
  results.push(forAll('missing clock is never current', gen.record({ clock: gen.pick(GARBAGE), basis: gen.pick(GARBAGE), market: gen.pick(['US', 'KR']), now: gen.int(NOW_LO, NOW_HI) }), missingProp, { runs: 400 }));

  // 6. Quote currentness (P1326/P2788): at a fixed now an older newest observation is never described fresher, and the
  // description follows the observation clock, not the fetch clock (a fetch now of last night's close is not LIVE).
  const QUOTE_RANK = { live: 0, delayed: 1, close: 1, stale: 2, none: 3 };
  const quoteGen = gen.record({ now: gen.int(NOW_LO, NOW_HI), a: gen.int(0, 4 * 24 * 60), b: gen.int(0, 4 * 24 * 60) });
  const quoteProp = (describe) => ({ now, a, b }) => {
    const at = (minutes) => describe({ observations: [{ symbol: '^GSPC', observedMs: now - minutes * MIN }, { symbol: 'XLK', observedMs: now }], nowMs: now }).state;
    const older = at(Math.max(a, b)), newer = at(Math.min(a, b));
    if (QUOTE_RANK[older] < QUOTE_RANK[newer]) return `older ${older} fresher than newer ${newer}`;
    const latest = oracleLatest('US', now);
    const observed = now - Math.max(a, b) * MIN;
    if (latest && observed < latest.closeMs - 5 * MIN && (older === 'live' || older === 'close')) return `an observation before the ${latest.date} close described ${older}`;
    return true;
  };
  results.push(forAll('quote currentness follows the observation clock', quoteGen, quoteProp(describeQuoteCurrentness), { runs: 1200 }));

  // 7. A future clock (contract question, recorded not failed): observationSessionState calls a future observation
  // 'invalid' (v59.52), but livenessState grades a check clock days ahead of now as 'current', and a basis session after
  // the market's own today is skipped by sessionLagState, so freshnessState falls back to liveness and reads 'current'.
  {
    const now = Date.parse('2026-11-20T15:00:00Z');
    const row = { checkedAt: '2026-11-27T15:00:00Z', expectedEveryMinutes: 30, staleAfterMinutes: 720 };
    if (livenessState(row, now) === 'current') counterexamples.push({ name: 'future check clock graded current', input: { row, now: new Date(now).toISOString() }, observed: 'current', expected: "not 'current' (invalid or unknown, as observationSessionState grades future evidence)", cause: 'src/data/contracts/artifact-freshness.js:188-194 livenessState (no age < 0 guard)' });
    const future = { checkedAt: new Date(now - 5 * MIN).toISOString(), expectedEveryMinutes: 30, staleAfterMinutes: 720, basisSession: { US: '2026-11-25' } };
    if (freshnessState(future, now) === 'current') counterexamples.push({ name: 'future basis session graded current', input: { row: future, now: new Date(now).toISOString() }, observed: `sessionLagState ${JSON.stringify(sessionLagState(future, now))}, freshnessState 'current'`, expected: "not 'current' (the session state is 'invalid')", cause: "src/data/contracts/artifact-freshness.js:206 (state === 'invalid' -> continue) and :221 (null -> 'current')" });
  }
  // unchangedArtifactUsable never accepts a stale grade, and with an unknown grade only a parsable own clock in range.
  results.push(forAll('unchanged artifact usable only on a usable grade', gen.record({ state: gen.pick(['current', 'late', 'stale', 'blocked', 'unknown']), clock: gen.pick([...GARBAGE, '2026-11-19T00:00:00Z', '2026-11-25T00:00:00Z']) }), ({ state, clock }) => {
    const now = Date.parse('2026-11-20T00:00:00Z');
    const ok = unchangedArtifactUsable(state, clock, now, 3 * DAY);
    if (state === 'stale' || state === 'blocked') return ok === false || `${state} usable`;
    if (state === 'unknown' && !Number.isFinite(Date.parse(clock || ''))) return ok === false || `unknown grade with clock ${String(clock)} usable`;
    if (state === 'unknown' && Date.parse(clock) > now) return ok === false || 'future own clock usable';
    return true;
  }, { runs: 200 }));

  // sessionLagGrade itself: monotone in lag and in the time since the latest close.
  results.push(exhaust('session lag grade monotone', [0, 1, 2, 3].flatMap((lag) => [0, HOUR, 11 * HOUR, 12 * HOUR, 12 * HOUR + 1, 3 * DAY].map((since) => ({ lag, since }))), ({ lag, since }) => {
    const g = (l, s) => RANK[sessionLagGrade({ lag: l, sinceLatestCloseMs: s })];
    return (g(lag, since) <= g(lag + 1, since) && g(lag, since) <= g(lag, since + HOUR)) || `lag ${lag} since ${since}`;
  }));

  // ---- variants ----
  const variants = [
    ['basis that is not a session skipped (graded current)', () => forAll('v', basisGen, basisMonotone(variantSkipNonSessionBasis), { runs: 1500 })],
    ['weekend excuse for a late value', () => forAll('v', timeGen, timeMonotone(variantWeekendExcuse, (row, now) => { const s = variantWeekendExcuse(row, now)?.state || 'current'; const l = livenessState(row, now); return RANK[s] > RANK[l] ? s : l; }), { runs: 1500 })],
    ['fetch clock only', () => forAll('v', lagGen, lagProp((row, now) => ({ state: variantFetchClockOnly(row, now) })), { runs: 600 })],
    ['calendar-day age', () => exhaust('v', gaps, closedGapProp(variantCalendarDays))],
    ['fetch time as the observation time', () => forAll('v', quoteGen, quoteProp(({ observations, nowMs }) => describeQuoteCurrentness({ observations: observations.map((row) => ({ ...row, observedMs: nowMs })), nowMs })), { runs: 1200 })],
    ['unparsable clock read as epoch 0', () => forAll('v', gen.record({ clock: gen.pick(GARBAGE), basis: gen.pick(GARBAGE), market: gen.pick(['US', 'KR']), now: gen.int(NOW_LO, NOW_HI) }), (input) => {
      const at = Date.parse(input.clock ?? '');
      return missingProp({ ...input, clock: Number.isFinite(at) ? input.clock : new Date(input.now - MIN).toISOString() });
    }, { runs: 400 })]
  ];
  for (const [label, check] of variants) if (!check()) fail(`variant "${label}" not caught`);

  report(fail, results);
}
