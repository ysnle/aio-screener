// Exhaustive time sweep of the producer's market-session classifier (scripts/build-market-snapshot.mjs) for FX and CME
// futures. The history gate (ci-history-field-time-contract-check.mjs) compares the history row with the snapshot's value
// when the session is a completed close and with previousValue when it is in session, so every print must land in the
// right one of those two sets. Example fixtures caught one boundary at a time (Friday 17:00 ET); the live failure that
// remained was the next boundary (the Sunday 17:00/18:00 ET reopen, 9 runs). This walks two weeks — one with the 11-01 DST
// change — every 10 minutes and derives, from the weekly schedule alone, which print a provider holds and which set it
// belongs to. The cash indices are swept against the exchange calendars in ci-market-session-model-check.mjs.

const IN_SESSION = new Set(['CURRENT_SESSION', 'DELAYED_IN_SESSION']);
const COMPLETED = new Set(['MARKET_CLOSED', 'PREVIOUS_CLOSE_EXPECTED']);
const NY = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const MIN = 60000;

function ny(ms) {
  const p = Object.fromEntries(NY.formatToParts(new Date(ms)).map((part) => [part.type, part.value]));
  return { weekday: p.weekday, date: `${p.year}-${p.month}-${p.day}`, minute: Number(p.hour) * 60 + Number(p.minute) };
}
// The UTC instant of a New York wall-clock minute on `date` (DST aware: start at UTC-5 and correct once).
function nyInstant(date, minute) {
  let guess = Date.parse(`${date}T00:00:00Z`) + (minute + 300) * MIN;
  const seen = ny(guess);
  const drift = (seen.date === date ? seen.minute : seen.minute + (seen.date > date ? 1440 : -1440)) - minute;
  return guess - drift * MIN;
}

// FX and CME futures: closed Fri 17:00 ET to the Sunday reopen; a Mon-Thu 17:00-18:00 ET break is skipped (not a weekly close).
function continuousCase(nowMs, { reopen }) {
  const now = ny(nowMs);
  const fridayClose = 17 * 60;
  const weekend = (now.weekday === 'Fri' && now.minute >= fridayClose) || now.weekday === 'Sat' || (now.weekday === 'Sun' && now.minute < reopen);
  if (weekend) {
    let date = now.date;
    for (let i = 0; i <= 3 && ny(nyInstant(date, 720)).weekday !== 'Fri'; i += 1) date = ny(nyInstant(now.date, 720) - (i + 1) * 86400000).date;
    return { observedMs: nyInstant(date, fridayClose - 1), expect: COMPLETED };
  }
  if (now.weekday !== 'Sun' && now.minute >= 17 * 60 && now.minute < 18 * 60) return null;
  if (now.weekday === 'Sun' && now.minute < reopen + 1) return null; // first print in flight
  return { observedMs: nowMs - MIN, expect: IN_SESSION };
}

export const SWEEP_INSTRUMENTS = Object.freeze([
  { id: 'KRW=X', reopen: 17 * 60 },
  { id: 'CL=F', reopen: 18 * 60 },
  { id: 'GC=F', reopen: 18 * 60 },
  { id: 'DX-Y.NYB', reopen: 18 * 60 }
]);

/** Sweep [startIso, endIso) every `stepMinutes`; returns the mismatches (instrument, now, print, got, expected set). */
export function sweepMarketSessions(deriveMarketSession, { startIso = '2026-10-24T00:00:00Z', endIso = '2026-11-08T00:00:00Z', stepMinutes = 10, instruments = SWEEP_INSTRUMENTS } = {}) {
  const mismatches = [];
  let checked = 0;
  for (let nowMs = Date.parse(startIso); nowMs < Date.parse(endIso); nowMs += stepMinutes * MIN) {
    for (const instrument of instruments) {
      const sample = continuousCase(nowMs, instrument);
      if (!sample) continue;
      checked += 1;
      const got = deriveMarketSession({ instrumentId: instrument.id, observedAt: new Date(sample.observedMs).toISOString(), providerSession: 'REGULAR', now: nowMs });
      if (!sample.expect.has(got)) mismatches.push({ id: instrument.id, now: new Date(nowMs).toISOString(), observedAt: new Date(sample.observedMs).toISOString(), got, expected: [...sample.expect].join('|') });
    }
  }
  return { checked, mismatches };
}
