// Properties of the exchange-session layer over generated instants and dates (2025-01-01..2027-12-31, the registered
// NYSE/KRX years). The oracle is the registered calendar itself (resolveMarketCalendarSession) read on a wall clock this
// file computes on its own; what is under test is everything derived from it: the latest completed session, session
// counting and windows, the phase machines and their independence from the host time zone.
// Already proved elsewhere (not repeated): scripts/ci-market-session-model-check.mjs sweeps the producer classifier
// deriveMarketSession in four windows; scripts/ci-history-session-model-check.mjs the history.json session lane.
// Each property is a function of the implementation and also runs on a broken variant that reproduces the historical
// defect; a variant that survives is reported through fail().
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { exhaust, forAll, gen, report } from '../lib/property.mjs';
import {
  latestCompletedUsSession, latestCompletedKrSession, latestCompletedSession, isLatestUsRegularClose,
  resolveMarketCalendarSession, countOpenSessionsBetween, openSessionDatesBetween, MARKET_CALENDAR_REGISTRY
} from '../../src/domain/market/session/market-calendar.js';
import { isCloseSessionDate, sessionPointBack, observationSessionsBack } from '../../src/domain/market/session/close-series.js';
import { usSessionPhase, krxSessionPhase } from '../../src/domain/market/session/session-phase.js';

// Real defects found on the current code go here (name, input, observed, expected); the file still passes.
export const counterexamples = [];

const MIN = 60000;
const DAY = 86400000;
const ZONE = { US: 'America/New_York', KR: 'Asia/Seoul' };
const FORMAT = Object.fromEntries(Object.entries(ZONE).map(([market, timeZone]) => [market, new Intl.DateTimeFormat('en-US', {
  timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })]));
// The zone offset is read from Intl once per UTC hour (offsets change only on hour boundaries), then wall time is arithmetic.
const OFFSET = { US: new Map(), KR: new Map() };
function offsetMinutes(market, ms) {
  const hour = Math.floor(ms / 3600000);
  let offset = OFFSET[market].get(hour);
  if (offset === undefined) {
    const p = {};
    for (const part of FORMAT[market].formatToParts(new Date(hour * 3600000))) p[part.type] = part.value;
    offset = Math.round((Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - hour * 3600000) / MIN);
    OFFSET[market].set(hour, offset);
  }
  return offset;
}
function local(market, ms) {
  const shifted = new Date(ms + offsetMinutes(market, ms) * MIN);
  return { date: shifted.toISOString().slice(0, 10), minute: shifted.getUTCHours() * 60 + shifted.getUTCMinutes() };
}
// The UTC instant of a wall-clock minute on `date` in the market's zone (guess, then correct for DST).
function instant(market, date, minute) {
  if (market === 'KR') return Date.parse(`${date}T00:00:00Z`) + (minute - 540) * MIN;
  let guess = Date.parse(`${date}T00:00:00Z`) + (minute + 300) * MIN;
  for (let i = 0; i < 3; i += 1) {
    const seen = local('US', guess);
    guess -= ((seen.date === date ? seen.minute : seen.minute + (seen.date > date ? 1440 : -1440)) - minute) * MIN;
  }
  return guess;
}
const hhmm = (text) => Number(text.slice(0, 2)) * 60 + Number(text.slice(3, 5));
const addDays = (date, n) => new Date(Date.parse(`${date}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const weekday = (date) => new Date(`${date}T12:00:00Z`).getUTCDay();
const registered = (market, date) => !!MARKET_CALENDAR_REGISTRY[market === 'KR' ? 'KRX' : 'NYSE'][date.slice(0, 4)];
const DAY_MEMO = new Map();
const day = (market, date) => {
  const key = market + date;
  let s = DAY_MEMO.get(key);
  if (!s) { s = resolveMarketCalendarSession({ market, date }); DAY_MEMO.set(key, s); }
  return s;
};

// Oracle: every open session of the registered years with its open/close instants, in order.
// The oracle spans every registered year of either exchange (NYSE registers 2028 while KRX stops at 2027; a KRX day of
// an unregistered year resolves unknown and is skipped), so adding a year never leaves the oracle short.
const REGISTERED_YEARS = Object.values(MARKET_CALENDAR_REGISTRY).flatMap((years) => Object.keys(years).map(Number));
const ORACLE_FIRST = `${Math.min(...REGISTERED_YEARS)}-01-01`, ORACLE_LAST = `${Math.max(...REGISTERED_YEARS)}-12-31`;
const SESSIONS = {};
const INDEX = {};
for (const market of ['US', 'KR']) {
  SESSIONS[market] = [];
  INDEX[market] = new Map();
  for (let date = ORACLE_FIRST; date <= ORACLE_LAST; date = addDays(date, 1)) {
    const s = day(market, date);
    if (s.status !== 'open') continue;
    INDEX[market].set(date, SESSIONS[market].length);
    SESSIONS[market].push({ date, open: hhmm(s.open), close: hhmm(s.close), closeMs: instant(market, date, hhmm(s.close)), openMs: instant(market, date, hhmm(s.open)) });
  }
}
/** The latest session whose close is at or before `ms`, or null (none registered, or the market's own day is unregistered). */
function oracleLatest(market, ms) {
  if (!registered(market, local(market, ms).date)) return null;
  const list = SESSIONS[market];
  let lo = 0, hi = list.length - 1, found = -1;
  while (lo <= hi) { const mid = (lo + hi) >> 1; if (list[mid].closeMs <= ms) { found = mid; lo = mid + 1; } else hi = mid - 1; }
  return found < 0 ? null : list[found];
}
const oracleCount = (market, from, to) => {
  // Open sessions after `from` through `to`; an unregistered year counts its weekdays (the documented unknownYear rule).
  let n = 0;
  for (let date = addDays(from, 1); date <= to; date = addDays(date, 1)) {
    if (registered(market, date)) { if (INDEX[market].has(date)) n += 1; } else if (weekday(date) % 6 !== 0) n += 1;
  }
  return n;
};

// The sweep: every day of the registered years at the awkward minutes of both markets (each open and close of that day,
// one minute either side, the KRX 30-minute confirmation, US pre/after edges, midnight UTC/KST/ET, the DST hour).
function sweepInstants() {
  const out = new Set();
  for (let date = ORACLE_FIRST; date <= ORACLE_LAST; date = addDays(date, 1)) {
    for (const utc of [0, 360, 420, 720, 1439]) out.add(Date.parse(`${date}T00:00:00Z`) + utc * MIN);
    for (const market of ['US', 'KR']) {
      const s = day(market, date);
      const marks = [0, 1439];
      if (s.status === 'open') for (const edge of [hhmm(s.open), hhmm(s.close)]) marks.push(edge - 1, edge, edge + 1);
      if (s.status === 'open' && market === 'KR') marks.push(hhmm(s.open) - 30, hhmm(s.close) + 10, hhmm(s.close) + 29, hhmm(s.close) + 30, hhmm(s.close) + 31);
      for (const minute of marks) out.add(instant(market, date, minute));
    }
  }
  return [...out].sort((a, b) => a - b);
}

// ---- broken variants (each reproduces a historical defect) ----
// UTC wall clock read as the exchange clock (P2785/P2213: the host or UTC date stood in for the market's own).
function variantUtcClockUs(ms) {
  const date = new Date(ms).toISOString().slice(0, 10);
  const minute = new Date(ms).getUTCHours() * 60 + new Date(ms).getUTCMinutes();
  for (let d = date, i = 0; i < 12; i += 1, d = addDays(d, -1)) {
    const s = day('US', d);
    if (s.status === 'unknown') return null;
    if (s.status === 'open' && (d < date || minute >= hhmm(s.close))) return d;
  }
  return null;
}
// Weekday counted as a session (P2595/P2773: a registered holiday counted as a trading day).
function variantNoHolidayKr(ms) {
  let date = local('KR', ms).date;
  for (let i = 0; i < 12; i += 1, date = addDays(date, -1)) {
    if (!registered('KR', date)) return null;
    if (weekday(date) % 6 !== 0) {
      const s = day('KR', date);
      const close = s.status === 'open' ? s.close : '15:30';
      if (Date.parse(`${date}T${close}:00+09:00`) <= ms) return date;
    }
  }
  return null;
}
// The regular close on every day (P2777: the half day read as a full day, so its close came three hours late).
function variantNoHalfDayUs(ms) {
  const now = local('US', ms);
  for (let d = now.date, i = 0; i < 12; i += 1, d = addDays(d, -1)) {
    const s = day('US', d);
    if (s.status === 'unknown') return null;
    if (s.status === 'open' && (d < now.date || now.minute >= 960)) return d;
  }
  return null;
}

// P2595/P2784/P2777/P1735/P2773: the latest completed session is the calendar's latest session whose close has passed in
// that market's own clock: an open date (never a weekend or holiday), on or before the market's local date.
const latestProp = (market, impl) => (ms) => {
  const got = impl(ms);
  const want = oracleLatest(market, ms)?.date ?? null;
  if (got != null) {
    const s = day(market, got);
    if (s.status !== 'open') return `${market} answer ${got} is ${s.status} (${s.reason})`;
    if (got > local(market, ms).date) return `${market} answer ${got} after the local date ${local(market, ms).date}`;
  }
  return got === want || `${market} at ${new Date(ms).toISOString()}: ${got} vs calendar ${want}`;
};
// Memoised: the sweep, the monotonicity pass and the variants ask the same instants again.
const memoOf = (fn) => { const memo = new Map(); return (ms) => { let v = memo.get(ms); if (v === undefined) { v = fn(ms); memo.set(ms, v); } return v; }; };
const realUs = memoOf((ms) => latestCompletedSession('US', ms)?.date ?? null);
const realKr = memoOf((ms) => latestCompletedSession('KR', ms)?.date ?? null);

// Monotone in time and no session skipped: over the ordered sweep the answer never goes back, each change moves to the
// next registered session, and every registered session after the first is named at some instant.
function monotoneCheck(market, impl, instants) {
  let prev = null;
  const seen = new Set();
  for (const ms of instants) {
    const got = impl(ms);
    if (got == null) { if (prev != null && registered(market, local(market, ms).date)) return `${market} answer vanished at ${new Date(ms).toISOString()} after ${prev}`; continue; }
    seen.add(got);
    if (prev != null && got < prev) return `${market} went back from ${prev} to ${got} at ${new Date(ms).toISOString()}`;
    if (prev != null && got !== prev && INDEX[market].get(got) !== INDEX[market].get(prev) + 1) return `${market} skipped from ${prev} to ${got} at ${new Date(ms).toISOString()}`;
    prev = got;
  }
  const missed = SESSIONS[market].filter((s) => !seen.has(s.date) && s.date > '2025-01-02');
  return missed.length ? `${market} never named ${missed.slice(0, 3).map((s) => s.date).join(', ')}` : null;
}

// Phases: the legal transitions between consecutive instants, and 'open' exactly on the calendar's regular hours.
const US_LEGAL = new Set(['futures_only>pre', 'pre>open', 'open>after', 'after>futures_only', 'after>closed', 'futures_only>closed', 'closed>futures_only']);
const KR_LEGAL = new Set(['closed>pre', 'pre>open', 'open>closed', 'closed>after', 'after>closed']);
function phaseCheck(market, phaseOf, instants) {
  const legal = market === 'US' ? US_LEGAL : KR_LEGAL;
  let prev = null, prevMs = null;
  for (const ms of instants) {
    const phase = phaseOf(ms);
    const { date, minute } = local(market, ms);
    if (phase === 'unknown') return `${market} unknown inside the registered years at ${new Date(ms).toISOString()}`;
    const s = day(market, date);
    const inHours = s.status === 'open' && minute >= hhmm(s.open) && minute < hhmm(s.close);
    if ((phase === 'open') !== inHours) return `${market} phase ${phase} at ${date} ${minute} while the calendar says ${inHours ? 'regular hours' : 'outside them'}`;
    if (prev != null && prev !== phase && !legal.has(`${prev}>${phase}`)) return `${market} illegal ${prev} -> ${phase} between ${new Date(prevMs).toISOString()} and ${new Date(ms).toISOString()}`;
    prev = phase; prevMs = ms;
  }
  return null;
}
function phaseInstants() {
  const out = new Set();
  const start = Date.parse('2025-01-01T06:00:00Z'), end = Date.parse('2027-12-31T23:00:00Z');
  for (let ms = start; ms < end; ms += 30 * MIN) out.add(ms);
  for (let date = '2025-01-01'; date <= '2027-12-31'; date = addDays(date, 1)) {
    for (const market of ['US', 'KR']) {
      const s = day(market, date);
      const edges = market === 'US' ? [0, 240, 1080, 1200] : [0];
      if (s.status === 'open') edges.push(hhmm(s.open), hhmm(s.close), ...(market === 'KR' ? [hhmm(s.open) - 30, hhmm(s.close) + 10, hhmm(s.close) + 30] : []));
      for (const edge of edges) for (const d of [-1, 0]) out.add(instant(market, date, edge + d));
    }
  }
  return [...out].filter((ms) => ms >= start && ms < end).sort((a, b) => a - b);
}

// The child script for the host-time-zone property: the same instants through the same functions in another TZ.
const CHILD = String.raw`
const [root, list] = [process.argv[2], JSON.parse(process.argv[3])];
const load = (path) => import(new URL(path, root).href);
const cal = await load('src/domain/market/session/market-calendar.js');
const phase = await load('src/domain/market/session/session-phase.js');
const cur = await load('src/domain/market/session/quote-currentness.js');
const series = await load('src/domain/market/session/close-series.js');
const sched = await load('src/domain/briefing/schedule.js');
const real = list.map((ms) => {
  const kst = cal.dateInTimezone(ms, 'Asia/Seoul');
  return [cal.latestCompletedSession('US', ms), cal.latestCompletedSession('KR', ms), cal.latestCompletedUsSession(ms),
    phase.usSessionPhase(ms), phase.krxSessionPhase(ms), cal.nyParts(ms), kst, cal.usWeekendClosed(ms),
    cur.describeQuoteCurrentness({ observations: [{ symbol: '^GSPC', observedMs: ms - (ms % 7) * 600000 }], nowMs: ms }),
    cal.observationSessionState({ market: 'KR', sessionDate: kst, now: ms }), cal.observationSessionState({ market: 'US', observedAt: new Date(ms - 3 * 3600000).toISOString(), now: ms }),
    cal.isLatestUsRegularClose({ instrumentId: '^GSPC', observedAt: new Date(ms - 3600000).toISOString(), now: ms }),
    series.alignInput(new Date(ms).toISOString(), '2026-06-15'), sched.formatKstWhen(ms), sched.releaseAtMs('us-cpi', kst), sched.earningsFilterMs({ date: kst, hour: 'amc' })];
});
// A variant built on local-time getters (the P2785 class): it must differ across zones or this harness proves nothing.
const variant = list.map((ms) => { const d = new Date(ms); return [d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() * 60 + d.getMinutes()].join('-'); });
// Offset-less timestamp strings: ECMAScript parses them in the host zone. Reported, not asserted.
const offsetless = list.slice(0, 40).map((ms) => { const text = new Date(ms).toISOString().slice(0, 19);
  return [cal.observationSessionState({ market: 'US', observedAt: text, now: ms + 2 * 86400000 }), series.alignInput(text, '2026-06-15'), cal.isLatestUsRegularClose({ instrumentId: '^GSPC', observedAt: text, now: ms + 86400000 })]; });
console.log(JSON.stringify({ real, variant, offsetless }));
`;

export default async function run({ fail }) {
  const results = [];
  const instants = sweepInstants();

  // 1. latest completed session = calendar oracle, US and KR, at every sweep instant (and random minutes below).
  results.push(exhaust('latest completed US session', instants, latestProp('US', realUs)));
  results.push(exhaust('latest completed KR session', instants, latestProp('KR', realKr)));
  results.push(forAll('latest completed session at random minutes', gen.record({ ms: gen.int(Date.parse('2025-01-01T00:00:00Z'), Date.parse('2027-12-31T23:59:00Z')), market: gen.pick(['US', 'KR']) }),
    ({ ms, market }) => latestProp(market, market === 'US' ? realUs : realKr)(ms - (ms % MIN)), { runs: 3000 }));
  // the per-market entry points agree with the dispatcher
  results.push(forAll('latestCompletedSession dispatches', gen.int(Date.parse('2025-01-01T00:00:00Z'), Date.parse('2027-12-31T23:59:00Z')), (ms) =>
    (latestCompletedSession('KRX', ms)?.date ?? null) === (latestCompletedKrSession(ms)?.date ?? null)
    && (latestCompletedSession('NYSE', ms)?.date ?? null) === (latestCompletedUsSession(ms, { requirePrevious: false })?.date ?? null) || 'dispatch differs', { runs: 500 }));

  // 2. monotone and gap-free over the ordered sweep.
  results.push(monotoneCheck('US', realUs, instants));
  results.push(monotoneCheck('KR', realKr, instants));

  // 3. the companion fields: previousDate is the session before, inSession is the regular hours, closeMs the registered
  // close instant (half days included), and the KRX close is confirmed exactly 30 minutes after it (P1533).
  results.push(exhaust('latest session fields', instants.filter((_, index) => index % 2 === 0), (ms) => {
    const us = latestCompletedUsSession(ms);
    const want = oracleLatest('US', ms);
    if (us && want) {
      const i = INDEX.US.get(us.date);
      if (us.previousDate !== SESSIONS.US[i - 1]?.date) return `previousDate ${us.previousDate} for ${us.date}`;
      if (us.closeMs !== want.closeMs) return `US closeMs ${new Date(us.closeMs).toISOString()} vs ${new Date(want.closeMs).toISOString()}`;
      const { date, minute } = local('US', ms);
      const today = SESSIONS.US[INDEX.US.get(date)];
      const inSession = !!today && minute >= today.open && minute < today.close;
      if (us.inSession !== inSession) return `inSession ${us.inSession} at ${date} ${minute}`;
    } else if (us && !want) return `US ${us.date} where the calendar has none`;
    const kr = latestCompletedKrSession(ms);
    if (kr && kr.eodConfirmed !== (ms >= kr.closeMs + 30 * MIN)) return `KR eodConfirmed ${kr.eodConfirmed} at ${(ms - kr.closeMs) / MIN} minutes after the close`;
    if (kr && kr.closeMs !== SESSIONS.KR[INDEX.KR.get(kr.date)].closeMs) return `KR closeMs for ${kr.date}`;
    return true;
  }));

  // 4. a half day (or a moved KRX day) is a session that completes at its own close: not one minute before, at it exactly.
  const shortDays = [];
  for (const [key, years] of Object.entries(MARKET_CALENDAR_REGISTRY)) {
    for (const calendar of Object.values(years)) {
      for (const date of [...Object.keys(calendar.halfDays), ...Object.keys(calendar.specialSessions)]) shortDays.push({ market: key === 'KRX' ? 'KR' : 'US', date });
    }
  }
  const halfDayProp = (impl) => ({ market, date }) => {
    const s = day(market, date);
    if (s.status !== 'open') return `${date} is not a session`;
    const close = instant(market, date, hhmm(s.close));
    if (impl(market, close - MIN) === date) return `${market} ${date} counted complete before its ${s.close} close`;
    return impl(market, close) === date || `${market} ${date} not complete at its ${s.close} close (got ${impl(market, close)})`;
  };
  const realBoth = (market, ms) => (market === 'US' ? realUs(ms) : realKr(ms));
  results.push(exhaust('half day is a session closing early', shortDays, halfDayProp(realBoth)));

  // 5. the registered range edge: an instant whose market date lies outside the registered years fails closed (null),
  // even when the last registered session is one day back (2027-12-31 KRX is a holiday; KRX 2028 and NYSE 2029 are unregistered).
  const edgeInstants = [];
  for (let ms = Date.parse('2027-12-30T00:00:00Z'); ms < Date.parse('2028-01-05T00:00:00Z'); ms += 37 * MIN) edgeInstants.push(ms);
  // NYSE registers 2028, so its edge is the 2028 -> 2029 turn.
  for (let ms = Date.parse('2028-12-28T00:00:00Z'); ms < Date.parse('2029-01-04T00:00:00Z'); ms += 37 * MIN) edgeInstants.push(ms);
  for (let ms = Date.parse('2024-12-28T00:00:00Z'); ms < Date.parse('2025-01-03T12:00:00Z'); ms += 37 * MIN) edgeInstants.push(ms);
  results.push(exhaust('outside the registered years the latest session is null', edgeInstants, (ms) => {
    for (const market of ['US', 'KR']) {
      const got = realBoth(market, ms);
      const want = oracleLatest(market, ms)?.date ?? null;
      if (got !== want) return `${market} ${new Date(ms).toISOString()}: ${got} vs ${want}`;
      if (!registered(market, local(market, ms).date) && got !== null) return `${market} named ${got} from an unregistered day`;
    }
    return (resolveMarketCalendarSession({ market: 'US', date: '2029-01-03' }).status === 'unknown' && resolveMarketCalendarSession({ market: 'KR', date: '2028-01-03' }).status === 'unknown') || 'an unregistered year resolved';
  }));

  // 6. session counting: the ordinal fast path equals the day-by-day walk and the oracle, adds up over a split point,
  // and an unregistered year counts weekdays (P1533, P2595).
  const countProp = (count) => ({ market, from, span, cut }) => {
    const to = addDays(from, span);
    const mid = addDays(from, Math.min(cut, span));
    const want = oracleCount(market, from, to);
    const got = count(from, to, market);
    if (got !== want) return `${market} ${from}..${to}: ${got} vs ${want}`;
    if (count(from, mid, market) + count(mid, to, market) !== got && mid > from && mid < to) return `${market} not additive at ${mid}`;
    return openSessionDatesBetween(from, to, { market }).length === got || 'walk differs';
  };
  const countGen = gen.record({ market: gen.pick(['US', 'KR']), from: gen.isoDate('2026-06-15', 1100), span: gen.int(1, 790), cut: gen.int(1, 790) });
  results.push(forAll('session count equals the calendar', countGen, countProp(countOpenSessionsBetween), { runs: 600 }));

  // 7. isCloseSessionDate: an open registered date, or a weekday of an unregistered year; never a weekend or holiday.
  const dates = [];
  for (let date = '2024-12-20'; date <= '2028-01-10'; date = addDays(date, 1)) dates.push(date);
  const closeDateProp = (impl) => (date) => {
    for (const market of ['US', 'KR']) {
      const want = registered(market, date) ? INDEX[market].has(date) : weekday(date) % 6 !== 0;
      if (impl(date, market) !== want) return `${market} ${date}: ${impl(date, market)} vs ${want}`;
    }
    return true;
  };
  results.push(exhaust('close session date is a calendar session', dates, closeDateProp(isCloseSessionDate)));

  // 8. sessionPointBack: on a complete close series the point exactly n sessions back; with random gaps the latest point
  // at least n sessions back when it lies within the slack, else null; never "n rows back" (P2784/P1782 window class).
  const seriesGen = gen.record({ market: gen.pick(['US', 'KR']), end: gen.int(120, SESSIONS.KR.length - 1), length: gen.int(10, 90), drop: gen.float(0, 0.35), seed: gen.int(1, 1e6), n: gen.pick([1, 2, 5, 10, 20, 21, 63]) });
  const buildSeries = ({ market, end, length, drop, seed }) => {
    const list = SESSIONS[market];
    const last = Math.min(end, list.length - 1);
    const out = [];
    let x = seed;
    for (let i = Math.max(0, last - length); i <= last; i += 1) {
      x = (x * 1103515245 + 12345) % 2147483648;
      if (i === last || x / 2147483648 >= Math.abs(drop)) out.push({ date: list[i].date, value: 100 + i });
    }
    return out;
  };
  const pointBackProp = (impl) => (input) => {
    const series = buildSeries(input);
    const { market, n } = input;
    const got = impl(series, n, market);
    const last = series[series.length - 1];
    const slack = n === 1 ? 0 : Math.max(2, Math.ceil(n * 0.15));
    const candidates = series.slice(0, -1).filter((p) => countOpenSessionsBetween(p.date, last.date, market) >= n);
    const nearest = candidates[candidates.length - 1] || null;
    const want = nearest && countOpenSessionsBetween(nearest.date, last.date, market) <= n + slack ? nearest : null;
    if ((got?.date ?? null) !== (want?.date ?? null)) return `${market} n=${n}: ${got?.date ?? null} vs ${want?.date ?? null}`;
    if (input.drop === 0 && series.length > n && got && countOpenSessionsBetween(got.date, last.date, market) !== n) return 'complete series not exactly n back';
    return true;
  };
  results.push(forAll('session point back counts sessions', seriesGen, pointBackProp(sessionPointBack), { runs: 600 }));

  // 9. observationSessionsBack on a series with a row on every calendar day (weekends included): the row on the day
  // exactly n open sessions before the last row's date.
  const obsGen = gen.record({ market: gen.pick(['US', 'KR']), last: gen.isoDate('2026-06-15', 480), n: gen.int(1, 30) }); // the oracle walk stays inside the registered years
  const obsBackProp = (impl) => ({ market, last, n }) => {
    const series = [];
    for (let date = addDays(last, -80); date <= last; date = addDays(date, 1)) series.push({ date, value: 1 });
    const got = impl(series, n, market);
    let target = last, left = n;
    while (left > 0 && target > '2025-01-01') { target = addDays(target, -1); if (INDEX[market].has(target)) left -= 1; }
    return got?.date === target || `${market} ${last} n=${n}: ${got?.date} vs ${target}`;
  };
  results.push(forAll('observation sessions back lands on the nth session', obsGen, obsBackProp(observationSessionsBack), { runs: 400 }));

  // 10. isLatestUsRegularClose (P2416/P2542): an index print from the closing window of the latest completed session,
  // up to that New York evening, certifies the close while no session runs; a print of an earlier session, a print
  // after now, or any print during regular hours never does.
  const closeGen = gen.record({ i: gen.int(2, SESSIONS.US.length - 2), stampAfter: gen.int(-4, 420), nowAfter: gen.int(0, 2000), earlier: gen.bool() });
  const regularCloseProp = (impl) => ({ i, stampAfter, nowAfter, earlier }) => {
    const session = SESSIONS.US[i];
    const observedMs = (earlier ? SESSIONS.US[i - 1].closeMs : session.closeMs) + stampAfter * MIN;
    const nowMs = session.closeMs + nowAfter * MIN;
    const got = impl({ instrumentId: '^GSPC', observedAt: new Date(observedMs).toISOString(), now: nowMs });
    const latest = oracleLatest('US', nowMs);
    const obs = local('US', observedMs);
    const nowLocal = local('US', nowMs);
    const today = SESSIONS.US[INDEX.US.get(nowLocal.date)];
    const running = !!today && nowLocal.minute >= today.open && nowLocal.minute < today.close;
    const want = !running && observedMs <= nowMs && latest && obs.date === latest.date && obs.minute >= local('US', latest.closeMs).minute - 5;
    return got === !!want || `got ${got} want ${!!want}: session ${session.date}, observed ${new Date(observedMs).toISOString()}, now ${new Date(nowMs).toISOString()}`;
  };
  results.push(forAll('regular close certified only for the latest session', closeGen, regularCloseProp(isLatestUsRegularClose), { runs: 1500 }));

  // 11. phase machines (P2785/P1761): legal order over every day, and 'open' exactly on the calendar's regular hours.
  const phaseList = phaseInstants();
  results.push(phaseCheck('US', usSessionPhase, phaseList));
  results.push(phaseCheck('KR', krxSessionPhase, phaseList));

  // ---- variants: each must break its property ----
  const lightInstants = instants.filter((_, index) => index % 3 === 0);
  const variants = [
    ['UTC clock as the NYSE clock', () => exhaust('v', instants, latestProp('US', variantUtcClockUs))],
    ['KRX holiday counted as a session', () => exhaust('v', instants, latestProp('KR', variantNoHolidayKr))],
    ['half day read as a full day', () => exhaust('v', shortDays, halfDayProp((market, ms) => (market === 'US' ? variantNoHalfDayUs(ms) : realKr(ms))))],
    ['latest session that can go back (two days earlier at midnight)', () => monotoneCheck('US', (ms) => realUs(ms + (local('US', ms).minute === 0 ? -2 * DAY : 0)), lightInstants)],
    ['latest session skipping the next session', () => monotoneCheck('KR', (ms) => { const d = realKr(ms); const i = INDEX.KR.get(d); return d && i % 5 === 0 ? SESSIONS.KR[i - 1]?.date ?? d : d; }, lightInstants)],
    ['count by weekdays (holidays ignored)', () => forAll('v', countGen, countProp((from, to) => weekdaysBetween(from, to)), { runs: 600 })],
    ['close-date check ignoring holidays', () => exhaust('v', dates, closeDateProp((date) => weekday(date) % 6 !== 0))],
    ['n rows back instead of n sessions', () => forAll('v', seriesGen, pointBackProp((series, n) => series[series.length - 1 - n] || null), { runs: 600 })],
    ['n weekdays back (holidays ignored)', () => forAll('v', obsGen, obsBackProp((series, n) => { let left = n, d = series.at(-1).date; while (left > 0) { d = addDays(d, -1); if (weekday(d) % 6 !== 0) left -= 1; } return series.filter((p) => p.date <= d).at(-1); }), { runs: 400 })],
    ['close certified by UTC date', () => forAll('v', closeGen, regularCloseProp(({ observedAt, now }) => { const last = latestCompletedUsSession(now, { requirePrevious: false }); return !!last && !last.inSession && observedAt.slice(0, 10) === last.date && Date.parse(observedAt) <= now && Date.parse(observedAt) >= last.closeMs - 5 * MIN; }), { runs: 1500 })],
    ['KRX phase on the UTC clock', () => phaseCheck('KR', (ms) => krxSessionPhase(ms - 9 * 3600000), phaseList)],
    ['NYSE phase blind to half days', () => phaseCheck('US', (ms) => { const p = usSessionPhase(ms); const { date, minute } = local('US', ms); return p === 'after' && minute < 960 && INDEX.US.has(date) ? 'open' : p; }, phaseList)]
  ];
  for (const [label, check] of variants) if (!check()) fail(`variant "${label}" not caught`);

  // 12. host time zone (P2785/P2213/P2416/P1761/P2542): every result above is the same in Seoul, New York, UTC and
  // Kiritimati (UTC+14). The child runs the same instants in each TZ; a local-getter variant must differ.
  const sample = [];
  for (let i = 0; i < 300; i += 1) sample.push(instants[Math.floor((i * 7919) % instants.length)]);
  const dir = mkdtempSync(join(tmpdir(), 'aio-tz-'));
  const script = join(dir, 'tz-child.mjs');
  writeFileSync(script, CHILD);
  const root = pathToFileURL(fileURLToPath(new URL('../../', import.meta.url))).href;
  const outputs = {};
  try {
    for (const tz of ['Asia/Seoul', 'America/New_York', 'UTC', 'Pacific/Kiritimati']) {
      const run = spawnSync(process.execPath, [script, root, JSON.stringify(sample)], { env: { ...process.env, TZ: tz }, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
      if (run.status !== 0) { results.push(`tz child ${tz} failed: ${String(run.stderr).slice(0, 400)}`); break; }
      outputs[tz] = JSON.parse(run.stdout);
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
  const zones = Object.keys(outputs);
  if (zones.length === 4) {
    const base = outputs[zones[0]];
    for (const tz of zones.slice(1)) {
      const index = base.real.findIndex((row, i) => JSON.stringify(row) !== JSON.stringify(outputs[tz].real[i]));
      if (index >= 0) results.push(`host time zone changes a result: ${new Date(sample[index]).toISOString()} ${zones[0]} ${JSON.stringify(base.real[index]).slice(0, 300)} vs ${tz} ${JSON.stringify(outputs[tz].real[index]).slice(0, 300)}`);
    }
    if (zones.every((tz) => JSON.stringify(outputs[tz].variant) === JSON.stringify(base.variant))) fail('variant "local-time getters" not caught: the TZ harness did not change the host zone');
    // Offset-less strings are parsed in the host zone by ECMAScript; recorded for the report, not asserted.
    offsetlessDiffers = zones.some((tz) => JSON.stringify(outputs[tz].offsetless) !== JSON.stringify(base.offsetless));
  }

  report(fail, results);
}

export let offsetlessDiffers = null;
function weekdaysBetween(from, to) {
  let n = 0;
  for (let date = addDays(from, 1); date <= to; date = addDays(date, 1)) if (weekday(date) % 6 !== 0) n += 1;
  return n;
}
