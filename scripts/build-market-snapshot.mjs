import { readFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { createMarketSnapshot, EVIDENCE_TIER_INSTRUMENTS, TIER_0_INSTRUMENTS, tier0Coverage, validateMarketSnapshot } from '../src/data/contracts/market-snapshot.js';
import { atomicWriteFile } from './lib/atomic-write.mjs';
import { isLatestUsRegularClose, latestCompletedKrSession, latestCompletedUsSession, nyParts } from '../src/ai/time/market-session.js';
import { US_CASH_INDEX, US_SESSION_FUND, US_EXTENDED_INDEX } from '../src/domain/market/session/market-calendar.js';
import { countOpenSessionsBetween, dateInTimezone, resolveMarketCalendarSession } from '../src/domain/market/session/market-calendar.js';
import { buildCloseSeries } from '../src/domain/market/session/close-series.js';

export const MARKET_SNAPSHOT_OUT = new URL('../public-data/market-snapshot.json', import.meta.url);
export const MARKET_SNAPSHOT_STATUS_OUT = new URL('../public-data/market-snapshot-status.json', import.meta.url);
const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;
const MAX_CLOCK_SKEW_MS = 5 * MINUTE_MS;
const PUBLISHABLE_QUALITIES = new Set(['CURRENT', 'CLOSED_CURRENT', 'DELAYED']);
// How old the previous close may be while a venue is CONFIRMED closed. The venue schedule
// (`scheduledSession`) has already decided the venue is shut, so this is not "how fresh is the
// data" — it is "how long can a venue legitimately stay shut". 24h assumed a daily session and
// therefore classified every weekend as unexpected staleness: a Friday close read on Sunday is
// ~46h old, so Korean indices and FX/futures/commodities (KOSPI, KOSDAQ, DXY, WTI, gold) were
// rejected as STALE_UNEXPECTED, the Tier-0 quality gate failed, and public-data/market-snapshot.json
// stopped publishing for the whole weekend. US indices escaped that only because
// `isLatestUsRegularClose` returns MARKET_CLOSED before any age check — an asymmetry, not a policy.
// Three days: a weekend is the longest closure this bound is meant to cover (Friday close to
// Sunday is ~46h). It is deliberately NOT longer. A four-day window was tried first and
// ci-data-lineage-audit's own self-test rejected it — a Korean index observed Thursday and
// audited the following Monday is ~82h old, and Korea traded on the Monday in between, so
// accepting it as "venue closed" would have hidden a genuinely missing session. Without a KR/FX
// holiday calendar the honest bound is "one weekend"; a longer closure still fails closed and
// costs freshness, which is the safe direction.
const CLOSED_VENUE_MAX_AGE_MS = 3 * DAY_MS;

// The KR holiday calendar now exists as a registry (src/domain/market/session/market-calendar.js),
// so the Korean-index closed-venue bound is calendar-derived instead of a fixed window. A venue
// holiday adjacent to a weekend (한글날 Fri 2026-10-09 + 주말 → no KRX session between the Thu 10/8 close and the Mon 10/12 open)
// pushed a legitimate Wednesday close past the 72h leash and the snapshot attempt failed closed
// (STALE_UNEXPECTED on ^KS11/^KQ11), which blocked refresh-data publication. The calendar-aware
// rule: for a KR index on a confirmed-closed venue, the observation is the expected completed
// close when it is at or after the last scheduled KRX session close — and it stays
// STALE_UNEXPECTED when the venue traded after the observation (a genuinely missing session).
// When the calendar is unavailable the previous 3-day leash still applies, failing closed.
function observedAtOrAfterLastKrSessionClose(symbol, observedMs, nowMs) {
  if (!/^\^(KS11|KQ11)$/.test(String(symbol || ''))) return false;
  const session = latestCompletedKrSession(nowMs);
  return session?.closeMs != null && Number.isFinite(observedMs) && observedMs >= session.closeMs;
}

// v59.60 (market-session model check): both KRX indices arrive 20 minutes late, so from the open they still hold the previous
// session's close. After a weekend or holiday that close is over 24 h old and the open-session leash called it
// STALE_UNEXPECTED (Monday 09:00-09:20 KST) — the KR twin of the ^RUT case. The previous completed KRX close is the expected one.
function previousCloseExpected(ageMs, symbol, observedMs, nowMs) {
  return ageMs <= DAY_MS || observedAtOrAfterLastKrSessionClose(symbol, observedMs, nowMs);
}

function stableHash(value) {
  const source = JSON.stringify(value);
  let hash = 2166136261;
  for (let i = 0; i < source.length; i += 1) {
    hash ^= source.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

function iso(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function zoneParts(value, timeZone) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', { timeZone, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(value));
    const map = Object.fromEntries(parts.map((part) => [part.type, part.value]));
    return { weekday: map.weekday, hour: Number(map.hour), minute: Number(map.minute) };
  } catch (_) { return null; }
}

function minuteOfDay(parts) { return parts ? parts.hour * 60 + parts.minute : null; }

function isWeekday(weekday) { return !['Sat', 'Sun'].includes(weekday); }

function isContinuousInstrument(symbol) {
  return /(?:=X$|(?:CL|BZ|GC|SI|ES|NQ)=F$|DX-Y\.NYB$)/i.test(symbol);
}

// Evidence tier: SOXX (SMH before v59.74) trades the US regular session; Tokyo and Hong Kong indices keep their own venue
// hours (no holiday calendar — a holiday fails toward a missing evidence row, never toward a mislabelled close).
const ASIA_VENUE_SESSIONS = Object.freeze({
  '^N225': { zone: 'Asia/Tokyo', open: 9 * 60, close: 15 * 60 + 30 },
  '^HSI': { zone: 'Asia/Hong_Kong', open: 9 * 60 + 30, close: 16 * 60 + 10 }
});

// A Thursday close before a Friday Christmas/New Year remains the last print
// until Sunday 18:00 ET. Only the final 15 minutes of these CME sessions qualify.
// CME holiday calendar https://www.cmegroup.com/trading-hours
export function heldCmeHolidayClose(symbol, observedMs, nowMs) {
  if (!['CL=F', 'GC=F'].includes(symbol) || !(nowMs - observedMs > CLOSED_VENUE_MAX_AGE_MS)
    || nowMs - observedMs >= 78 * HOUR_MS) return false;
  const zone = 'America/New_York';
  const now = zoneParts(nowMs, zone), observed = zoneParts(observedMs, zone);
  if (now?.weekday !== 'Sun' || minuteOfDay(now) >= 18 * 60 || observed?.weekday !== 'Thu') return false;
  const day = dateInTimezone(observedMs, zone);
  const holiday = new Date(Date.parse(day) + DAY_MS).toISOString().slice(0, 10);
  if (!['12-25', '01-01'].includes(holiday.slice(5))
    || resolveMarketCalendarSession({ market: 'US', date: holiday })?.reason !== 'holiday') return false;
  const closeMinute = holiday.endsWith('12-25') ? 13 * 60 + 45 : 17 * 60;
  const minute = minuteOfDay(observed);
  return minute >= closeMinute - 15 && minute <= closeMinute;
}

// A Friday New Year closure begins on Thursday evening in New York.
// Only bridge the final timestamp window of the holiday eve. A later print
// goes through normal classification. FX and DXY history still use
// requiresPreviousClose for evening prints, never a synthetic settlement.
function heldNewYearObservation(symbol, observedMs, nowMs) {
  const age = nowMs - observedMs;
  if (!(age > 2 * HOUR_MS && age < 78 * HOUR_MS)) return false;
  const isFuture = symbol === 'CL=F' || symbol === 'GC=F';
  if (!isFuture && symbol !== 'DX-Y.NYB' && symbol !== 'KRW=X') return false;
  const zone = 'America/New_York';
  const day = dateInTimezone(observedMs, zone);
  if (!day.endsWith('-12-31') || zoneParts(observedMs, zone)?.weekday !== 'Thu') return false;
  const holiday = new Date(Date.parse(day) + DAY_MS).toISOString().slice(0, 10);
  if (resolveMarketCalendarSession({ market: 'US', date: holiday })?.reason !== 'holiday') return false;
  const minute = minuteOfDay(zoneParts(observedMs, zone));
  if (isFuture ? minute < 16 * 60 + 45 || minute > 17 * 60
    : minute < 17 * 60 || minute >= 19 * 60) return false;
  const now = zoneParts(nowMs, zone);
  // The age limit can extend into Monday for a late FX observation.
  return ['Thu', 'Fri', 'Sat'].includes(now.weekday)
    || (now.weekday === 'Sun' && minuteOfDay(now) < (symbol === 'KRW=X' ? 17 : 18) * 60);
}

function scheduledSession(symbol, observedMs, nowMs) {
  const isKorea = /^\^(KS11|KQ11)$/.test(symbol);
  const isUsSession = US_CASH_INDEX.test(symbol) || US_EXTENDED_INDEX.test(symbol) || US_SESSION_FUND.test(symbol);
  const asia = ASIA_VENUE_SESSIONS[symbol] || null;
  if (isContinuousInstrument(symbol)) {
    const nowUtc = zoneParts(nowMs, 'UTC');
    // v59.49 (refresh-data 10-25 21:20-23:50Z, 9 runs): FX reopens 17:00 ET and CME futures 18:00 ET on Sunday, still a
    // UTC weekend day. The new week's prints were labelled MARKET_CLOSED, so the snapshot called a live print the
    // completed close and the history gate (holding Friday's close) refused every refresh until Monday UTC. A Sunday
    // print taken after 17:00 ET is the new week's session; the provider timestamp, not a fixed hour, says it reopened.
    const observedNy = zoneParts(observedMs, 'America/New_York');
    const reopened = observedNy?.weekday === 'Sun' && minuteOfDay(observedNy) >= 17 * 60 && nowMs - observedMs <= 24 * 3600000;
    const sunday = zoneParts(nowMs, 'America/New_York');
    const openMinute = symbol.endsWith('=X') ? 17 * 60 : 18 * 60;
    if (sunday?.weekday === 'Sun' && minuteOfDay(sunday) >= openMinute && !reopened) return null;
    if (nowUtc && !isWeekday(nowUtc.weekday) && !reopened) return 'MARKET_CLOSED';
    // v58.74 (refresh-data 10/23 23:50Z): FX and CME futures close for the week at 17:00 ET Friday. A Friday-evening
    // read (still a UTC weekday) was labelled DELAYED_IN_SESSION, so the history check compared the completed close
    // with the previous day's and refused the refresh.
    const nowNy = zoneParts(nowMs, 'America/New_York');
    if (nowNy?.weekday === 'Fri' && minuteOfDay(nowNy) >= 17 * 60) return 'MARKET_CLOSED';
    // US futures and DXY (CME/ICE) close all day on full US exchange holidays (Christmas Day, New Year's Day,
    // Good Friday) and halt early (~13:00-13:45 ET) on NYSE half-days (Christmas Eve, Black Friday). A print
    // within 2h is an active Globex/reopen print and stays live; once prints stop for >2h on a holiday or after a
    // half-day early halt, treat the venue as MARKET_CLOSED so CLOSED_VENUE_MAX_AGE_MS validates the prior close
    // instead of failing closed as STALE_UNEXPECTED.
    const isUsFuturesOrDxy = /(?:(?:CL|BZ|GC|SI|ES|NQ)=F$|DX-Y\.NYB$)/i.test(symbol);
    if (isUsFuturesOrDxy) {
      const nowDateNy = dateInTimezone(nowMs, 'America/New_York');
      const usToday = resolveMarketCalendarSession({ market: 'US', date: nowDateNy });
      if (usToday?.reason === 'holiday' && nowMs - observedMs > 2 * HOUR_MS) return 'MARKET_CLOSED';
      if (usToday?.halfDay && nowNy && minuteOfDay(nowNy) >= 13 * 60 + 30 && nowMs - observedMs > 2 * HOUR_MS) {
        if (dateInTimezone(observedMs, 'America/New_York') === nowDateNy && observedNy && minuteOfDay(observedNy) >= 12 * 60 + 30) {
          return 'MARKET_CLOSED';
        }
      }
    }
    return null;
  }
  if (!isKorea && !isUsSession && !asia) return null;
  const zone = asia ? asia.zone : isKorea ? 'Asia/Seoul' : 'America/New_York';
  const observedLocal = zoneParts(observedMs, zone);
  const nowLocal = zoneParts(nowMs, zone);
  // A KRX day with moved hours (수능 10:00-16:30) takes them from the calendar.
  const krToday = isKorea ? resolveMarketCalendarSession({ market: 'KR', date: dateInTimezone(nowMs, 'Asia/Seoul') }) : null;
  const hhmm = (text) => Number(text.slice(0, 2)) * 60 + Number(text.slice(3, 5));
  const openMinutes = asia ? asia.open : krToday?.status === 'open' ? hhmm(krToday.open) : isKorea ? 9 * 60 : 9 * 60 + 30;
  const closeMinutes = asia ? asia.close : krToday?.status === 'open' ? hhmm(krToday.close) : isKorea ? 15 * 60 + 30 : 16 * 60;
  const nowMinute = minuteOfDay(nowLocal);
  const observedMinute = minuteOfDay(observedLocal);
  if (!nowLocal || !isWeekday(nowLocal.weekday)) return 'MARKET_CLOSED';
  // A weekday KRX holiday (설·추석 runs) is a closed venue, not an open session with a 24h previous-close leash —
  // 10:00 KST on the second day of 설날 2027 (02-09) read the Fri 02-05 close as STALE_UNEXPECTED.
  if (krToday?.reason === 'holiday') return 'MARKET_CLOSED';
  if (nowMinute != null && nowMinute >= openMinutes && nowMinute < closeMinutes) {
    // v59.60 (market-session model check): an observation is judged against the hours of the day it was taken. On 수능
    // (10:00-16:30) yesterday's 15:30 close fell inside today's window by minute of day and was judged an 18-hour-old
    // in-session print (STALE_UNEXPECTED); an intraday print from an earlier day stays in-session (and so stale), never a close.
    const observedDate = dateInTimezone(observedMs, zone);
    const krObserved = isKorea && observedDate !== dateInTimezone(nowMs, zone) ? resolveMarketCalendarSession({ market: 'KR', date: observedDate }) : krToday;
    const ownOpen = asia ? asia.open : krObserved?.status === 'open' ? hhmm(krObserved.open) : isKorea ? 9 * 60 : 9 * 60 + 30;
    const ownClose = asia ? asia.close : krObserved?.status === 'open' ? hhmm(krObserved.close) : isKorea ? 15 * 60 + 30 : 16 * 60;
    if (observedLocal && isWeekday(observedLocal.weekday) && observedMinute != null && observedMinute >= ownOpen && observedMinute < ownClose) {
      return 'IN_SESSION';
    }
    return 'PREVIOUS_CLOSE_EXPECTED';
  }
  return 'MARKET_CLOSED';
}

/**
 * Convert provider-specific marketState values and the observed timestamp
 * into a user-facing session contract. A fresh fetch is not automatically a
 * current observation: a prior close during a closed session is expected,
 * while an old value during an open session is unexpected stale data.
 */
export function deriveMarketSession({ instrumentId, observedAt, providerSession = null, now = Date.now() } = {}) {
  const symbol = String(instrumentId || '');
  const observedMs = Date.parse(observedAt || '');
  const nowMs = Number(now);
  if (!Number.isFinite(observedMs) || !Number.isFinite(nowMs) || observedMs - nowMs > MAX_CLOCK_SKEW_MS) return 'SOURCE_UNAVAILABLE';
  const ageMs = Math.max(0, nowMs - observedMs);
  const provider = String(providerSession || '').toUpperCase();
  if (heldCmeHolidayClose(symbol, observedMs, nowMs)) return 'MARKET_CLOSED';
  if (heldNewYearObservation(symbol, observedMs, nowMs)) return 'MARKET_CLOSED';
  if (isLatestUsRegularClose({ instrumentId: symbol, observedAt, now: nowMs })) return 'MARKET_CLOSED';
  // v59.49 (session sweep): once a session opens, a delayed cash-index feed still holds the previous session's final print
  // (^RUT, 15 minutes). After a weekend that print is 65 h old and the 24 h leash below called it STALE_UNEXPECTED on
  // Monday 09:30-09:45 ET; the previous completed session's close is exactly the expected previous close.
  // v59.60 (market-session model check): SOXX (then SMH) takes the same NYSE calendar. Its fixed 09:30-16:00 weekday schedule read
  // the 11-27 13:00 half-day close as in session, and a holiday's previous close as STALE_UNEXPECTED after 24 h.
  if (US_CASH_INDEX.test(symbol) || US_SESSION_FUND.test(symbol)) {
    const last = latestCompletedUsSession(nowMs, { requirePrevious: false });
    const observed = nyParts(observedMs);
    if (last && observed.date === last.date && observed.minute >= nyParts(last.closeMs).minute - 5) {
      if (last.inSession) return 'PREVIOUS_CLOSE_EXPECTED';
      if (US_SESSION_FUND.test(symbol)) return 'MARKET_CLOSED';
    }
  }
  // Evidence tier (SOXX, Tokyo, Hong Kong): the chart meta keeps the regular-session price and flags PRE/POST outside
  // the session, so the venue schedule — not the extended-hours flag — decides whether it is a completed close.
  if ((US_SESSION_FUND.test(symbol) || ASIA_VENUE_SESSIONS[symbol]) &&['PREPRE', 'PRE', 'POST', 'POSTPOST'].includes(provider)) {
    const scheduled = scheduledSession(symbol, observedMs, nowMs);
    if (scheduled === 'MARKET_CLOSED') return ageMs <= CLOSED_VENUE_MAX_AGE_MS ? 'MARKET_CLOSED' : 'STALE_UNEXPECTED';
    if (scheduled === 'PREVIOUS_CLOSE_EXPECTED') return ageMs <= DAY_MS ? 'PREVIOUS_CLOSE_EXPECTED' : 'STALE_UNEXPECTED';
  }
  if (provider === 'PRE') return 'PREMARKET';
  if (provider === 'POST' || provider === 'POSTPOST') return 'AFTER_HOURS';
  // v57.50 (CI on the 10/13 08:03Z data commit): ^VIX prints in Cboe global trading hours. A 03:46 ET value (15.53) was
  // labelled MARKET_CLOSED beside the 10/12 completed close (15.21), so the snapshot, the history close and the
  // commentary prompt disagreed. A US index observation outside its regular window that is not the latest regular
  // close is an extended-hours print, not a completed close.
  // ^TNX/^IRX print before the cash open too (10/13 09:05 ET 5.206 beside the 5.24 completed close).
  // v59.49 (refresh-data 10-30 13:36Z): a cash index has no extended hours, and Yahoo stamps ^RUT's close at 16:30 ET.
  // Once the next session opened, that close was read as an after-hours print (until the delayed feed caught up) and
  // the history gate wanted the close before it. A post-close cash-index print stays the completed close.
  if (US_CASH_INDEX.test(symbol) || US_EXTENDED_INDEX.test(symbol)) {
    const observedLocal = zoneParts(observedMs, 'America/New_York');
    const minute = minuteOfDay(observedLocal);
    const closeMinute = /^\^VIX/.test(symbol) ? 16 * 60 + 15 : 16 * 60;
    const postClosePrintIsExtended = !US_CASH_INDEX.test(symbol);
    if (observedLocal && isWeekday(observedLocal.weekday) && minute != null && (minute < 9 * 60 + 30 || (postClosePrintIsExtended && minute > closeMinute + 5)) && ageMs <= 24 * 60 * 60 * 1000) return 'AFTER_HOURS';
  }
  if (provider === 'REGULAR') {
    // Yahoo can retain REGULAR after the venue has closed (especially across
    // weekends). Resolve the provider hint against the instrument schedule
    // before allowing it to promote an old completed close to a live value.
    const scheduled = scheduledSession(symbol, observedMs, Number(now));
    if (scheduled === 'MARKET_CLOSED') return ageMs <= CLOSED_VENUE_MAX_AGE_MS || observedAtOrAfterLastKrSessionClose(symbol, observedMs, Number(now)) ? 'MARKET_CLOSED' : 'STALE_UNEXPECTED';
    if (scheduled === 'PREVIOUS_CLOSE_EXPECTED') return previousCloseExpected(ageMs, symbol, observedMs, nowMs) ? 'PREVIOUS_CLOSE_EXPECTED' : 'STALE_UNEXPECTED';
    if (scheduled === 'IN_SESSION') return ageMs <= 10 * 60 * 1000 ? 'CURRENT_SESSION' : ageMs <= 2 * 60 * 60 * 1000 ? 'DELAYED_IN_SESSION' : 'STALE_UNEXPECTED';
    return ageMs <= 10 * 60 * 1000 ? 'CURRENT_SESSION' : ageMs <= 2 * 60 * 60 * 1000 ? 'DELAYED_IN_SESSION' : 'STALE_UNEXPECTED';
  }
  if (provider === 'CLOSED') {
    // A provider that says CLOSED is agreeing with the venue schedule, so it must not be given a
    // shorter leash than the schedule itself. Returning PREVIOUS_CLOSE_EXPECTED on a bare 24h made
    // this branch bypass the schedule entirely and re-introduce the weekend rejection.
    const scheduled = scheduledSession(symbol, observedMs, Number(now));
    if (scheduled === 'MARKET_CLOSED') return ageMs <= CLOSED_VENUE_MAX_AGE_MS || observedAtOrAfterLastKrSessionClose(symbol, observedMs, Number(now)) ? 'MARKET_CLOSED' : 'STALE_UNEXPECTED';
    return previousCloseExpected(ageMs, symbol, observedMs, nowMs) ? 'PREVIOUS_CLOSE_EXPECTED' : 'STALE_UNEXPECTED';
  }

  // Even when a provider omits marketState, the venue schedule still defines
  // whether a recent observation is a valid completed close or an unexpected
  // stale point. This keeps the fallback path consistent with provider hints.
  const scheduled = scheduledSession(symbol, observedMs, Number(now));
  if (scheduled === 'MARKET_CLOSED') return ageMs <= CLOSED_VENUE_MAX_AGE_MS || observedAtOrAfterLastKrSessionClose(symbol, observedMs, Number(now)) ? 'MARKET_CLOSED' : 'STALE_UNEXPECTED';
  if (scheduled === 'PREVIOUS_CLOSE_EXPECTED') return previousCloseExpected(ageMs, symbol, observedMs, nowMs) ? 'PREVIOUS_CLOSE_EXPECTED' : 'STALE_UNEXPECTED';
  if (scheduled === 'IN_SESSION') return ageMs <= 10 * 60 * 1000 ? 'CURRENT_SESSION' : ageMs <= 2 * 60 * 60 * 1000 ? 'DELAYED_IN_SESSION' : 'STALE_UNEXPECTED';

  if (/-USD$/i.test(symbol)) return ageMs <= 10 * 60 * 1000 ? 'CURRENT_SESSION' : ageMs <= 2 * 60 * 60 * 1000 ? 'DELAYED_IN_SESSION' : 'STALE_UNEXPECTED';
  const isKorea = /^\^(KS11|KQ11)$/.test(symbol);
  const isUsSession = US_CASH_INDEX.test(symbol) || US_EXTENDED_INDEX.test(symbol);
  const observedLocal = zoneParts(observedMs, isKorea ? 'Asia/Seoul' : 'America/New_York');
  const nowLocal = zoneParts(Number(now), isKorea ? 'Asia/Seoul' : 'America/New_York');
  const openMinutes = isKorea ? 9 * 60 : 9 * 60 + 30;
  const closeMinutes = isKorea ? 15 * 60 + 30 : 16 * 60;
  const nowMinute = minuteOfDay(nowLocal);
  const observedMinute = minuteOfDay(observedLocal);
  if ((isKorea || isUsSession) && isWeekday(nowLocal?.weekday)) {
    if (nowMinute != null && nowMinute >= openMinutes && nowMinute < closeMinutes) {
      if (observedLocal && isWeekday(observedLocal.weekday) && observedMinute != null && observedMinute >= openMinutes && observedMinute < closeMinutes) {
        return ageMs <= 10 * 60 * 1000 ? 'CURRENT_SESSION' : ageMs <= 2 * 60 * 60 * 1000 ? 'DELAYED_IN_SESSION' : 'STALE_UNEXPECTED';
      }
      return ageMs <= 24 * 60 * 60 * 1000 ? 'PREVIOUS_CLOSE_EXPECTED' : 'STALE_UNEXPECTED';
    }
    return ageMs <= 24 * 60 * 60 * 1000 ? 'MARKET_CLOSED' : 'STALE_UNEXPECTED';
  }
  // FX, index futures, and commodities are treated as continuously quoted,
  // but still carry a delay gate rather than being labelled current forever.
  return ageMs <= 10 * 60 * 1000 ? 'CURRENT_SESSION' : ageMs <= 2 * 60 * 60 * 1000 ? 'DELAYED_IN_SESSION' : 'STALE_UNEXPECTED';
}

function quoteQuality(raw, nowMs, session = null) {
  const observedMs = Date.parse(raw?.observedAt || '');
  if (!Number.isFinite(observedMs) || !Number.isFinite(Number(nowMs))) return 'UNAVAILABLE';
  if (observedMs - Number(nowMs) > MAX_CLOCK_SKEW_MS) return 'QUARANTINED';
  const ageMs = Math.max(0, nowMs - observedMs);
  if (session === 'CURRENT_SESSION' && ageMs <= 10 * MINUTE_MS) return 'CURRENT';
  if (session === 'DELAYED_IN_SESSION' && ageMs <= 2 * HOUR_MS) return 'DELAYED';
  // Same reasoning as CLOSED_VENUE_MAX_AGE_MS above, one layer down: a venue the schedule has
  // CONFIRMED closed keeps its closed-current label through the whole closure. With a bare DAY_MS
  // the session classifier and this quality mapper disagreed — the session said MARKET_CLOSED but
  // the quality fell through to STALE, which is not in PUBLISHABLE_QUALITIES, so the snapshot was
  // still rejected (the caller only forces CLOSED_CURRENT for US instruments via
  // isLatestUsRegularClose, which is the same asymmetry).
  if (session === 'MARKET_CLOSED' && ageMs <= CLOSED_VENUE_MAX_AGE_MS) return 'CLOSED_CURRENT';
  if (['PREVIOUS_CLOSE_EXPECTED', 'PREMARKET', 'AFTER_HOURS'].includes(session) && ageMs <= DAY_MS) return 'CLOSED_CURRENT';
  if (ageMs <= 2 * HOUR_MS) return 'DELAYED';
  if (ageMs <= 7 * DAY_MS) return 'STALE';
  return 'STALE';
}

// The previous value of a quote is the venue's previous regular close. For a while after an exchange opens the
// provider's previous daily bar has no close: quotes.mjs then stands in the last hourly close (previousCloseApproximate),
// which misses the closing auction (^N225 11/26 read 57117.11 against the 57011.62 close), or sends none (KOSPI and
// KOSDAQ carried no change, the Korea line left the page). Neither is that close. The published history holds the
// completed close of every index it records; it is the previous value when it is the session right before the
// observation on the venue's own calendar. An index history does not record keeps its change missing in that window.
export const COMPLETED_CLOSE_FIELDS = Object.freeze({
  '^KS11': { field: 'kospi', market: 'KR', timeZone: 'Asia/Seoul' }, '^KQ11': { field: 'kosdaq', market: 'KR', timeZone: 'Asia/Seoul' },
  '^GSPC': { field: 'spx', market: 'US', timeZone: 'America/New_York' }, '^IXIC': { field: 'nasdaq', market: 'US', timeZone: 'America/New_York' },
  '^NDX': { field: 'ndx', market: 'US', timeZone: 'America/New_York' }, '^DJI': { field: 'dow', market: 'US', timeZone: 'America/New_York' },
  '^RUT': { field: 'rut', market: 'US', timeZone: 'America/New_York' }
});
/** { '^KS11': { date, value } } — the last completed close of each field in history rows. */
export function completedClosesFrom(historyRows = []) {
  const out = {};
  for (const [instrumentId, { field }] of Object.entries(COMPLETED_CLOSE_FIELDS)) {
    const last = buildCloseSeries(historyRows, field).at(-1);
    if (last?.date && last.value > 0) out[instrumentId] = { date: last.date, value: last.value };
  }
  return out;
}

export function buildMarketSnapshot({ quotes = [], attemptedAt = new Date().toISOString(), source = 'github-actions', now = Date.now(), completedCloses = null } = {}) {
  const bySymbol = new Map((Array.isArray(quotes) ? quotes : []).map((quote) => [String(quote?.symbol || quote?.instrumentId || ''), quote]));
  const toRow = (instrument) => {
    const raw = bySymbol.get(instrument.instrumentId);
    if (!raw) return null;
    const value = Number(raw.regularMarketPrice ?? raw.value ?? raw.price);
    if (!Number.isFinite(value) || value <= 0) return null;
    const observedAt = iso(raw.observedAt || raw.regularMarketTime && new Date(Number(raw.regularMarketTime) * 1000));
    if (!observedAt) return null;
    const fetchedAt = iso(raw.fetchedAt) || iso(attemptedAt);
    const session = deriveMarketSession({ instrumentId: instrument.instrumentId, observedAt, providerSession: raw.marketSession || raw.marketState, now });
    // The closed-current promotion must match the session layer's calendar rule. Forcing it
    // for US instruments only (isLatestUsRegularClose) left KR indices on the 3-day age leash one
    // layer down, so a venue holiday adjacent to a weekend produced session=MARKET_CLOSED but
    // quality=STALE and the snapshot was still rejected.
    const quality = session === 'MARKET_CLOSED'
      && (isLatestUsRegularClose({ instrumentId: instrument.instrumentId, observedAt, now })
        || heldNewYearObservation(instrument.instrumentId, Date.parse(observedAt), now)
        || heldCmeHolidayClose(instrument.instrumentId, Date.parse(observedAt), now)
        || observedAtOrAfterLastKrSessionClose(instrument.instrumentId, Date.parse(observedAt), now))
      ? 'CLOSED_CURRENT' : quoteQuality({ ...raw, observedAt }, now, session);
    // A provider field sent as null is missing, not zero (Number(null) === 0 published previousValue 0).
    const present = (value) => (value == null || value === '' ? NaN : Number(value));
    // An hourly stand-in is not the previous close, and the change the provider row computed from it is not either.
    const approximate = raw.previousCloseApproximate === true;
    const providerPreviousValue = approximate ? NaN : present(raw.regularMarketPreviousClose ?? raw.chartPreviousClose ?? raw.previousValue);
    const hasProviderPreviousValue = Number.isFinite(providerPreviousValue);
    const venue = COMPLETED_CLOSE_FIELDS[instrument.instrumentId];
    const own = !hasProviderPreviousValue && venue && ['CURRENT_SESSION', 'DELAYED_IN_SESSION'].includes(session) ? completedCloses?.[instrument.instrumentId] : null;
    const ownPreviousValue = own?.value > 0 && countOpenSessionsBetween(own.date, dateInTimezone(Date.parse(observedAt), venue.timeZone), venue.market) === 1 ? own.value : null;
    const providerChange = approximate ? NaN : present(raw.regularMarketChangePercent ?? raw.changePct ?? raw.pct);
    return {
      evidenceId: `${instrument.metricId}:${stableHash({ value, observedAt, source })}`,
      metricId: instrument.metricId,
      instrumentId: instrument.instrumentId,
      value,
      previousValue: hasProviderPreviousValue
        ? providerPreviousValue
        : ownPreviousValue,
      changePct: Number.isFinite(providerChange) ? providerChange : ownPreviousValue ? (value / ownPreviousValue - 1) * 100 : null,
      unit: instrument.unit,
      // Identity fields come from the registry the validator checks
      // against — valueKind travels with metricId/unit instead of being re-derived
      // (or silently dropped) at the boundary.
      valueKind: instrument.valueKind,
      source: String(raw.source || raw._source || source),
      sourceKind: String(raw.sourceKind || raw.sourceTier || 'public-information-service'),
      observedAt,
      fetchedAt,
      lastSuccessfulAt: observedAt || fetchedAt,
      session,
      quality,
      // Explicitly distinguish an intraday/provider previous-value change from
      // the completed daily close used by history.json. Consumers can now
      // compare chart deltas without silently treating unlike bases as equal.
      changeBasis: String(raw.changeBasis || (hasProviderPreviousValue ? 'provider-previous-value' : 'completed-daily-close')),
      valueBasis: String(raw.valueBasis || 'provider-current-value'),
      allowedUse: ['CURRENT_SESSION', 'DELAYED_IN_SESSION'].includes(session) ? 'current-with-session-and-delay-gate' : 'reference-only',
      delayedByMs: Number.isFinite(Number(raw.delayedByMs)) ? Number(raw.delayedByMs) : null,
      venue: raw.venue || raw.fullExchangeName || null
    };
  };
  const rows = TIER_0_INSTRUMENTS.map(toRow).filter(Boolean);
  // Evidence tier: only publishable observations are kept, and none of them decides `complete` (Tier 0 alone does).
  const evidenceRows = EVIDENCE_TIER_INSTRUMENTS.map(toRow).filter((row) => row && PUBLISHABLE_QUALITIES.has(row.quality));

  const coverage = tier0Coverage(rows);
  const blockedRows = rows.filter((row) => !PUBLISHABLE_QUALITIES.has(row.quality));
  const complete = coverage.observed === coverage.required && blockedRows.length === 0;
  const generatedAt = iso(attemptedAt) || new Date(now).toISOString();
  const revision = `market-snapshot:${generatedAt}:${stableHash(rows.map((row) => [row.instrumentId, row.value, row.observedAt]))}`;
  const snapshot = createMarketSnapshot({
    status: complete ? 'published' : 'failed',
    revision,
    generatedAt: complete ? generatedAt : null,
    attemptedAt: generatedAt,
    lastSuccessfulAt: complete ? generatedAt : null,
    source,
    coverage: {
      required: coverage.required,
      observed: coverage.observed,
      tier0Required: coverage.required,
      tier0Observed: coverage.observed,
      tier1Required: EVIDENCE_TIER_INSTRUMENTS.length,
      tier1Observed: evidenceRows.length
    },
    quality: { gate: complete ? 'QG-01_PASS' : 'QG-01_BLOCKED', maxAgeMs: DAY_MS },
    errors: complete ? [] : [
      ...(coverage.observed === coverage.required ? [] : [`tier0_coverage:${coverage.observed}/${coverage.required}`]),
      ...blockedRows.map((row) => `tier0_quality:${row.instrumentId}:${row.quality}:${row.session}`)
    ],
    quotes: rows,
    evidenceQuotes: evidenceRows
  });
  const validation = validateMarketSnapshot(snapshot);
  if (!validation.ok) throw new Error(`MARKET_SNAPSHOT_INVALID:${validation.errors.join(',')}`);
  return Object.freeze({ snapshot, validation, complete, coverage });
}

async function readExistingSnapshot() {
  try { return JSON.parse(await readFile(MARKET_SNAPSHOT_OUT, 'utf8')); } catch (_) { return null; }
}

export async function publishMarketSnapshot(options = {}) {
  const result = buildMarketSnapshot(options);
  const existing = await readExistingSnapshot();
  const now = new Date().toISOString();
  const existingLastSuccessfulAt = existing?.lastSuccessfulAt || null;
  const existingRevision = existing?.revision || null;
  const statusPayload = {
    schemaVersion: 'market-snapshot-status-v1',
    attemptedAt: result.snapshot.attemptedAt,
    attemptStatus: result.complete ? 'published' : 'failed',
    coverage: result.snapshot.coverage,
    errors: result.snapshot.errors,
    lastSuccessfulAt: result.complete ? result.snapshot.lastSuccessfulAt : existingLastSuccessfulAt,
    lastKnownGoodRevision: result.complete ? result.snapshot.revision : existingRevision,
    updatedAt: now
  };
  await atomicWriteFile(MARKET_SNAPSHOT_STATUS_OUT, `${JSON.stringify(statusPayload, null, 2)}\n`);
  if (!result.complete) {
    return Object.freeze({ ...result, published: false, retainedRevision: existingRevision });
  }
  await atomicWriteFile(MARKET_SNAPSHOT_OUT, `${JSON.stringify(result.snapshot, null, 2)}\n`);
  return Object.freeze({ ...result, published: true });
}

if (process.argv[1] && new URL(`file://${process.argv[1].replaceAll('\\', '/')}`).href === import.meta.url) {
  const result = await publishMarketSnapshot({
    quotes: JSON.parse(await readFile(new URL('../public-data/data.json', import.meta.url), 'utf8')).quotes || [],
    source: 'standalone-data-artifact'
  });
  console.log(JSON.stringify({ published: result.published, coverage: result.coverage, revision: result.snapshot.revision }));
}
