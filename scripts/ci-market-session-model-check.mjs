// v59.59 (formal inventory D1, 2026-11-02): calendar-aware exhaustive sweep of the producer's market-session classifier
// (scripts/build-market-snapshot.mjs deriveMarketSession). This is the one sweep of the US and Korean cash indices;
// ci-market-snapshot-contract-check sweeps only FX and CME futures with a weekday oracle. The 16 session failures behind
// P2098/P2159/P2162 were each the next calendar boundary.
// This sweep takes its oracle from the exchange calendars (src/domain/market/session/market-calendar.js): a print is in
// session only between that day's registered open and close, and otherwise the provider holds the latest registered
// completed close. Windows: 10-24..11-07 (two ordinary weeks around the 11-01 US DST change),
// 11-16..11-30 (KRX 수능 10:00-16:30, US Thanksgiving, the 11-27 13:00 half day),
// 12-21..01-06 (US Christmas Eve half day and holiday, KRX year-end closure, New Year, KRX 01-04 10:00 open) and
// 2027-02-04..02-13 (설날 weekday holidays). Every 10 minutes, for each instrument and each provider hint the producer can
// pass (REGULAR, CLOSED on a completed close, none).
//
// Invariants:
//   S1 live      — a print taken inside the registered session is CURRENT_SESSION or DELAYED_IN_SESSION.
//   S2 completed — the latest registered completed close is MARKET_CLOSED or PREVIOUS_CLOSE_EXPECTED.
//   S3 stuck     — during a session, a feed stuck on the previous open day's intraday print (same minute) is
//                  STALE_UNEXPECTED, never accepted as a close (v59.60 review: a day-agnostic guard accepted it).
//   S4 holiday   — replay the nine 12/27 failures and both sides of Sunday reopening
//                  through the full CL/GC snapshot. Also replay 01/01 03:20 UTC
//                  with the four previous evening observations and reject older
//                  dates, checking a fresh print and stale Sunday input separately. No old stamp, unrelated market,
//                  or post-reopen stale print may be promoted by this exception.
// The history gate (ci-history-field-time-contract-check) compares a row with previousValue for S1 labels and with the
// value for S2 labels, so a print in the wrong set blocks refresh-data or writes the wrong close.
//
// KNOWN pins findings this check reported on the current code that are not fixed yet; the gate fails on any mismatch
// outside KNOWN and on a KNOWN entry that no longer occurs (then delete it). Self-check: each VARIANT removes one
// calendar guard and must produce mismatches outside KNOWN. When covered code changes: re-read this header against it,
// update the oracle and variants, run, then `--sync` (commit the covered change first).
// v60.85: ^NDX, ^SOX (settled 17:15:59 ET) and RSP joined the sweep with the shared US session lists
// (market-calendar.js US_CASH_INDEX, US_SESSION_FUND); before, they fell to the continuous-quote branch.
// Out of scope: FX/futures/commodities (weekday oracle in scripts/lib/market-session-sweep.mjs; US holiday and
// half-day early-halt closures for CME/ICE futures & DXY are covered by fixtures in ci-market-snapshot-contract-check),
// ^VIX/^TNX/^IRX extended hours, Tokyo/Hong Kong (no holiday calendar by design), PRE/POST provider hints, quoteQuality.
import * as snapshot from './build-market-snapshot.mjs';
import * as calendar from '../src/domain/market/session/market-calendar.js';
import { importVariant, verifyCoverage } from './lib/model-check-kit.mjs';

const GATE = 'market-session-model';
const MODULE = 'scripts/build-market-snapshot.mjs';
const fail = (message) => { throw new Error(`[${GATE}] ${message}`); };
const IN = new Set(['CURRENT_SESSION', 'DELAYED_IN_SESSION']);
const DONE = new Set(['MARKET_CLOSED', 'PREVIOUS_CLOSE_EXPECTED']);
const MIN = 60000;

const fmt = (timeZone) => new Intl.DateTimeFormat('en-US', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const ZONES = { US: fmt('America/New_York'), KR: fmt('Asia/Seoul') };
const localCache = { US: new Map(), KR: new Map() };
function local(market, ms) {
  const cache = localCache[market];
  let hit = cache.get(ms);
  if (hit) return hit;
  const p = Object.fromEntries(ZONES[market].formatToParts(new Date(ms)).map((part) => [part.type, part.value]));
  hit = { date: `${p.year}-${p.month}-${p.day}`, minute: Number(p.hour) * 60 + Number(p.minute) };
  cache.set(ms, hit);
  return hit;
}
// The UTC instant of a wall-clock minute on `date` in the market's zone (DST aware: guess, then correct).
function instant(market, date, minute) {
  let guess = Date.parse(`${date}T00:00:00Z`) + (minute - (market === 'KR' ? 540 : -300)) * MIN;
  for (let i = 0; i < 3; i += 1) {
    const seen = local(market, guess);
    guess -= ((seen.date === date ? seen.minute : seen.minute + (seen.date > date ? 1440 : -1440)) - minute) * MIN;
  }
  return guess;
}
const hhmm = (text) => Number(text.slice(0, 2)) * 60 + Number(text.slice(3, 5));
const sessionCache = { US: new Map(), KR: new Map() };
function session(market, date) {
  const cache = sessionCache[market];
  if (cache.has(date)) return cache.get(date);
  const day = calendar.resolveMarketCalendarSession({ market, date });
  const value = day.status === 'open' ? { open: hhmm(day.open), close: hhmm(day.close) } : null;
  cache.set(date, value);
  return value;
}

// What the provider holds at `nowMs`: a live print `delay` minutes behind inside the session, otherwise the latest
// completed close stamped `stamp` minutes after the registered close. Minutes while the final print is in flight are skipped.
function sample(market, nowMs, { delay, stamp }) {
  const now = local(market, nowMs);
  const today = session(market, now.date);
  if (today && now.minute >= today.open + delay && now.minute < today.close) return { observedMs: nowMs - delay * MIN, live: true, scene: 'session' };
  if (today && now.minute >= today.close && now.minute < today.close + Math.max(delay, stamp) + 1) return null;
  // Before the delayed feed's first print of the day (^RUT 09:30-09:45 ET) it still holds the previous completed close.
  let date = now.date;
  let last = today && now.minute >= today.close ? today : null;
  for (let i = 0; !last && i < 12; i += 1) {
    date = local(market, instant(market, date, 720) - 86400000).date;
    last = session(market, date);
  }
  // The scene names the calendar situation, so a pinned finding masks only the situation it was found in.
  const weekday = (day) => new Date(`${day}T12:00:00Z`).getUTCDay() % 6 !== 0;
  let holidaySince = false;
  for (let day = now.date; day > date; day = local(market, instant(market, day, 720) - 86400000).date) holidaySince ||= weekday(day) && !session(market, day);
  const scene = today && now.minute >= today.open && now.minute < today.open + delay ? 'before-first-delayed-print'
    : (market === 'US' && last.close !== 960) || holidaySince ? 'short-or-holiday' : 'closed';
  return { observedMs: instant(market, date, last.close + stamp), live: false, scene };
}

// The same wall-clock minute on the previous open day, when it was inside that day's session (a feed stuck mid-session).
function stuckPrint(market, nowMs) {
  const now = local(market, nowMs);
  let date = now.date;
  for (let i = 0; i < 12; i += 1) {
    date = local(market, instant(market, date, 720) - 86400000).date;
    const day = session(market, date);
    if (day) return now.minute >= day.open && now.minute < day.close - 5 ? instant(market, date, now.minute) : null;
  }
  return null;
}

const INSTRUMENTS = [
  { id: '^GSPC', market: 'US', delay: 0, stamp: 47 },
  { id: '^IXIC', market: 'US', delay: 0, stamp: 0 },
  { id: '^DJI', market: 'US', delay: 0, stamp: 0 },
  { id: '^RUT', market: 'US', delay: 15, stamp: 30 },
  { id: 'SOXX', market: 'US', delay: 0, stamp: 0 },
  // v60.85 (history.json 11/23–11/30): the provider settles ^NDX and ^SOX at 17:15:59 ET; RSP closes at the bell.
  { id: '^NDX', market: 'US', delay: 0, stamp: 76 },
  { id: '^SOX', market: 'US', delay: 0, stamp: 76 },
  { id: 'RSP', market: 'US', delay: 0, stamp: 0 },
  // Stamps in history.json 11/27–12/03: Cboe 9-day VIX settles 15 minutes after the bell, ICE MOVE about 18, Cboe SKEW
  // 60 (70 on the 11/27 half day); none prints off session.
  { id: '^VIX9D', market: 'US', delay: 0, stamp: 15 },
  { id: '^MOVE', market: 'US', delay: 0, stamp: 18 },
  { id: '^SKEW', market: 'US', delay: 0, stamp: 60 },
  // Both KRX indices arrive 20 minutes late (snapshot 11-02 00:21Z held 00:01Z); the Friday 10-30 close was stamped 20:05 KST.
  { id: '^KS11', market: 'KR', delay: 20, stamp: 0 },
  { id: '^KQ11', market: 'KR', delay: 20, stamp: 275 }
];
const WINDOWS = [['2026-10-24T00:00:00Z', '2026-11-08T00:00:00Z'], ['2026-11-16T00:00:00Z', '2026-12-01T00:00:00Z'], ['2026-12-21T00:00:00Z', '2027-01-07T00:00:00Z'], ['2027-02-04T00:00:00Z', '2027-02-14T00:00:00Z']];

// Findings fixed in v59.60 (first run 2026-11-02): SMH ignored the NYSE calendar on half days and holidays; both KRX
// indices (20 minutes late) read the previous close as STALE_UNEXPECTED from the open after a weekend; on 수능 the previous
// day's 15:30 close fell inside the moved 10:00-16:30 window. Add a row here only for a finding that cannot be fixed yet.
const KNOWN = [];
const knownKey = (row) => `${row.id}|${row.invariant}|${row.scene}`;

const VARIANTS = [
  { label: 'KRX 변경 개장 시간 무시', replacements: [
    ["const openMinutes = asia ? asia.open : krToday?.status === 'open' ? hhmm(krToday.open) : isKorea", 'const openMinutes = asia ? asia.open : isKorea'],
    ["const closeMinutes = asia ? asia.close : krToday?.status === 'open' ? hhmm(krToday.close) : isKorea", 'const closeMinutes = asia ? asia.close : isKorea']
  ] },
  // (Ignoring the weekday KRX holiday is no longer observable here: the previous completed close is accepted either way.)
  { label: '관측일의 KRX 시간 대신 오늘 시간 사용', replacements: [["const krObserved = isKorea && observedDate !== dateInTimezone(nowMs, zone) ? resolveMarketCalendarSession({ market: 'KR', date: observedDate }) : krToday;", 'const krObserved = krToday;']] },
  { label: 'KRX 지연 개장 직전 종가 허용 제거', replacements: [['return ageMs <= DAY_MS || observedAtOrAfterLastKrSessionClose(symbol, observedMs, nowMs);', 'return ageMs <= DAY_MS;']] },
  { label: '다른 날 관측을 날짜만으로 직전 종가 취급(v59.60 리뷰 전)', replacements: [["if (observedLocal && isWeekday(observedLocal.weekday) && observedMinute != null && observedMinute >= ownOpen && observedMinute < ownClose) {", "if (observedDate === dateInTimezone(nowMs, zone) && observedLocal && isWeekday(observedLocal.weekday) && observedMinute != null && observedMinute >= ownOpen && observedMinute < ownClose) {"]] },
  { label: 'SOXX 달력 확정 종가 제거', replacements: [["if (US_SESSION_FUND.test(symbol)) return 'MARKET_CLOSED';", '']] },
  // v60.85: ^NDX/^SOX/RSP were missing from the US session lists and read as continuous quotes for two hours after the close.
  { label: '미국 세션 목록 v60.85 이전(RSP 등 펀드 누락)', replacements: [["import { US_CASH_INDEX, US_SESSION_FUND, US_EXTENDED_INDEX } from '../src/domain/market/session/market-calendar.js';", 'const US_CASH_INDEX = /^\^(GSPC|IXIC|DJI|RUT)$/, US_SESSION_FUND = /^SOXX$/, US_EXTENDED_INDEX = /^\^(VIX|VIX3M|TNX|IRX)$/;']] },
  // ^SKEW/^VIX9D/^MOVE were once missing from US_CASH_INDEX and read as quotes two hours late after their settlement.
  // The calendar's isLatestUsRegularClose reads the same list, so the old list is modelled at its call too.
  { label: '미국 현금 지수 목록 v60.86 이전(SKEW·VIX9D·MOVE 누락)', replacements: [
    ["import { US_CASH_INDEX, US_SESSION_FUND, US_EXTENDED_INDEX } from '../src/domain/market/session/market-calendar.js';", "import { US_SESSION_FUND, US_EXTENDED_INDEX } from '../src/domain/market/session/market-calendar.js'; const US_CASH_INDEX = /^\\^(GSPC|IXIC|NDX|DJI|RUT|SOX)$/;"],
    ["if (isLatestUsRegularClose({ instrumentId: symbol, observedAt, now: nowMs })) return 'MARKET_CLOSED';", "if (!/^\\^(SKEW|VIX9D|MOVE)$/.test(symbol) && isLatestUsRegularClose({ instrumentId: symbol, observedAt, now: nowMs })) return 'MARKET_CLOSED';"]
  ] },
  { label: '개장 직후 지연 지수 종가 분기 제거', replacements: [["if (last.inSession) return 'PREVIOUS_CLOSE_EXPECTED';", '']] }
];

// Precompute oracle samples once across all windows (10-min steps for baseline, every 3rd step = 30-min for variants).
// Every run exercises the exact same (nowMs, instrument, provider) inputs and invariants without redoing calendar math.
const CASES_10 = [];
for (const [from, to] of WINDOWS) {
  for (let stepIdx = 0, nowMs = Date.parse(from); nowMs < Date.parse(to); stepIdx += 1, nowMs += 10 * MIN) {
    const nowIso = new Date(nowMs).toISOString();
    const on30 = stepIdx % 3 === 0;
    for (const instrument of INSTRUMENTS) {
      const print = sample(instrument.market, nowMs, instrument);
      if (!print) continue;
      const observedIso = new Date(print.observedMs).toISOString();
      const stuck = print.live ? stuckPrint(instrument.market, nowMs) : null;
      const stuckIso = stuck == null ? null : new Date(stuck).toISOString();
      CASES_10.push({ id: instrument.id, nowMs, nowIso, observedIso, live: print.live, scene: print.scene, stuckIso, on30 });
    }
  }
}
const CASES_30 = CASES_10.filter((c) => c.on30);
const LIVE_PROVIDERS = ['REGULAR', null];
const CLOSED_PROVIDERS = ['REGULAR', 'CLOSED', null];

function sweep(derive, stepMinutes = 10) {
  const cases = stepMinutes === 30 ? CASES_30 : CASES_10;
  const found = new Map();
  let checked = 0;
  for (const c of cases) {
    const providers = c.live ? LIVE_PROVIDERS : CLOSED_PROVIDERS;
    const expected = c.live ? IN : DONE;
    for (const provider of providers) {
      checked += 1;
      const got = derive({ instrumentId: c.id, observedAt: c.observedIso, providerSession: provider, now: c.nowMs });
      if (expected.has(got)) continue;
      const row = { id: c.id, invariant: c.live ? 'S1' : 'S2', scene: c.scene };
      const key = knownKey(row);
      if (!found.has(key)) found.set(key, { ...row, provider: provider || 'none', got, now: c.nowIso, observedAt: c.observedIso, count: 0 });
      found.get(key).count += 1;
    }
    if (c.stuckIso != null) {
      checked += 1;
      const got = derive({ instrumentId: c.id, observedAt: c.stuckIso, providerSession: 'REGULAR', now: c.nowMs });
      if (got === 'STALE_UNEXPECTED') continue;
      const key = knownKey({ id: c.id, invariant: 'S3', scene: 'session' });
      if (!found.has(key)) found.set(key, { id: c.id, invariant: 'S3', scene: 'session', provider: 'REGULAR', got, now: c.nowIso, observedAt: c.stuckIso, count: 0 });
      found.get(key).count += 1;
    }
  }
  return { checked, found };
}

const current = sweep(snapshot.deriveMarketSession);
if (current.checked < 100000) fail(`only ${current.checked} prints checked — the windows or the calendar shrank`);
const known = new Set(KNOWN.map(knownKey));
const unexpected = [...current.found.values()].filter((row) => !known.has(knownKey(row)));
if (unexpected.length) fail(`prints classified outside the calendar session (shortest first example each):\n  ${unexpected.map((row) => JSON.stringify(row)).join('\n  ')}`);
const gone = KNOWN.filter((row) => !current.found.has(knownKey(row)));
if (gone.length) fail(`KNOWN finding no longer occurs — delete it from KNOWN: ${gone.map(knownKey).join(', ')}`);

const variants = [];
for (const variant of VARIANTS) {
  const mod = await importVariant(MODULE, variant.replacements, variant.label);
  const result = sweep(mod.deriveMarketSession, 30); // 30-minute steps still land on 09:30 ET and the 10:00 KST moved open
  const broke = [...result.found.values()].filter((row) => !known.has(knownKey(row)));
  if (!broke.length) fail(`variant "${variant.label}" broke nothing: the sweep lost the power to fail`);
  variants.push({ label: variant.label, broke: [...new Set(broke.map((row) => `${row.invariant}:${row.id}`))] });
}

function holidayReplay(mod) {
  const attemptedAt = '2027-01-01T03:20:58Z';
  for (const [symbol, time] of [['CL=F','21:59:58'],['GC=F','21:59:55'],['DX-Y.NYB','23:00:03'],['KRW=X','23:18:56']]) {
    const observedAt = '2026-12-31T' + time + 'Z';
    const now = Date.parse(attemptedAt);
    const { snapshot: sample } = mod.buildMarketSnapshot({ now, attemptedAt,
      quotes: [{ symbol, observedAt, value: 100, marketState: 'REGULAR' }] });
    const row = sample.quotes.find(item => item.instrumentId === symbol);
    if (row?.session !== 'MARKET_CLOSED' || row.quality !== 'CLOSED_CURRENT') return false;
    const session = (stamp, at) => mod.deriveMarketSession({ instrumentId: symbol, observedAt: stamp, now: Date.parse(at) });
    if (session('2026-12-30T' + time + 'Z', attemptedAt) !== 'STALE_UNEXPECTED'
      || session('2027-01-01T03:19:00Z', attemptedAt) !== 'CURRENT_SESSION'
      || session(observedAt, '2027-01-03T23:01:00Z') !== 'STALE_UNEXPECTED'
      || session(observedAt, '2027-01-04T05:01:00Z') !== 'STALE_UNEXPECTED') return false;
  }
  for (const [symbol, observedAt] of [['CL=F','2026-12-24T18:44:59Z'], ['GC=F','2026-12-24T18:44:57Z']]) {
    for (const time of ['19:20', '19:50', '20:20', '20:50', '21:02', '21:20', '21:50', '22:20', '22:50', '22:59', '23:00']) {
      const attemptedAt = '2026-12-27T' + time + ':00Z';
      const { snapshot: sample } = mod.buildMarketSnapshot({ now: Date.parse(attemptedAt), attemptedAt,
        quotes: [{ symbol, observedAt, value: 100, marketState: 'REGULAR' }] });
      const row = sample.quotes.find(item => item.instrumentId === symbol);
      if (!row || Date.parse(row.observedAt) !== Date.parse(observedAt)) return false;
      if (time < '23:00' ? row.session !== 'MARKET_CLOSED' || row.quality !== 'CLOSED_CURRENT'
        : row.session !== 'STALE_UNEXPECTED' || row.quality !== 'STALE') return false;
    }
    const at = (stamp, now) => mod.deriveMarketSession({ instrumentId: symbol, observedAt: stamp, now: Date.parse(now) });
    if (at('2026-12-24T18:20:00Z', '2026-12-27T22:30:00Z') !== 'STALE_UNEXPECTED'
      || at('2026-12-17T18:44:59Z', '2026-12-20T22:30:00Z') !== 'STALE_UNEXPECTED'
      || at('2026-12-31T21:59:59Z', '2027-01-03T22:30:00Z') !== 'MARKET_CLOSED'
      || at('2026-12-27T23:03:00Z', '2026-12-27T23:04:00Z') !== 'CURRENT_SESSION') return false;
  }
  return !mod.heldCmeHolidayClose('BTC-USD', Date.parse('2026-12-24T18:44:59Z'), Date.parse('2026-12-27T21:00:00Z'));
}
if (!holidayReplay(snapshot)) fail('S4: holiday close/reopening or snapshot quality mismatch');
const missedClose = await importVariant(MODULE, [["if (heldCmeHolidayClose(symbol, observedMs, nowMs))", "if (false)"]], 'missed CME holiday close');
if (holidayReplay(missedClose)) fail('S4: did not detect a holiday close lost to the weekend limit');
variants.push({ label: 'missed CME holiday close', broke: ['S4:CME'] });

const noNewYear = await importVariant(MODULE, [["if (heldNewYearObservation(symbol, observedMs, nowMs))", "if (false)"]], 'lost New Year close');
if (holidayReplay(noNewYear)) fail('S4: missed lost New Year close');
variants.push({ label: 'lost New Year close', broke: ['S4:NewYear'] });

const exposeScheduled = await importVariant(MODULE, [['function heldNewYearObservation(', 'export function heldNewYearObservation('], ['function scheduledSession(', 'export function scheduledSession(']], 'coverage');
const drift = verifyCoverage(GATE, [
  { module: MODULE, name: 'heldNewYearObservation', fn: exposeScheduled.heldNewYearObservation },
  { module: MODULE, name: 'heldCmeHolidayClose', fn: snapshot.heldCmeHolidayClose },
  { module: MODULE, name: 'deriveMarketSession', fn: snapshot.deriveMarketSession },
  { module: MODULE, name: 'scheduledSession', fn: exposeScheduled.scheduledSession },
  { module: 'src/domain/market/session/market-calendar.js', name: 'isLatestUsRegularClose', fn: calendar.isLatestUsRegularClose },
  { module: 'src/domain/market/session/market-calendar.js', name: 'latestCompletedUsSession', fn: calendar.latestCompletedUsSession },
  { module: 'src/domain/market/session/market-calendar.js', name: 'latestCompletedKrSession', fn: calendar.latestCompletedKrSession }
], { sync: process.argv.includes('--sync') });
if (drift.length) fail(`covered code changed — re-read the oracle in this file's header against it, update it, then rerun with --sync:\n  ${drift.join('\n  ')}`);

console.log(JSON.stringify({ ok: true, gate: GATE, checked: current.checked, known: [...current.found.values()].map(({ id, invariant, scene, count }) => ({ id, invariant, scene, count })), variants }));
