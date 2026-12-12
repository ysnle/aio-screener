// Read of the forward candidate record (public-data/screener-candidate-archive.json), shared by
// the producer (which stores it as the artifact's summary) and the page. Only measured entries of
// the latest ranking identity are averaged, so a model change starts a new record.
import { mean } from '../shared/number.js';
import { countOpenSessionsBetween, openSessionDatesBetween } from '../market/session/market-calendar.js';
const isNum = (value) => typeof value === 'number' && Number.isFinite(value);
const round = (value, digits = 4) => (isNum(value) ? Math.round(value * 10 ** digits) / 10 ** digits : null);

// Small read for the page (also used by the gate): counts and averages over measured entries that
// share the latest identity, so a model change starts a new record instead of mixing two models.
export function summarizeCandidateArchive(archive) {
  const entries = Array.isArray(archive?.entries) ? archive.entries : [];
  const latest = entries[entries.length - 1] || null;
  const identity = latest?.identity || null;
  const measured = entries.filter((entry) => entry.outcome && entry.identity === identity);
  const sameModel = entries.filter((entry) => entry.identity === identity);
  const spread = measured.map((entry) => entry.outcome.spreadPct).filter(isNum);
  const vsUniverse = measured.map((entry) => entry.outcome.topVsUniversePct).filter(isNum);
  return {
    recorded: entries.length,
    sameModelRecorded: sameModel.length,
    measured: measured.length,
    // The three scopes the page says apart: the whole archive, earlier models' outcomes, the latest model's days.
    previousModelMeasured: entries.filter((entry) => entry.outcome && entry.identity !== identity).length,
    sameModelFirstDate: sameModel[0]?.date || null,
    firstOutcome: measured.length ? null : firstOutcomeSchedule(sameModel[0] || null, latest),
    firstDate: entries[0]?.date || null,
    latestDate: latest?.date || null,
    meanSpreadPct: round(mean(spread), 3),
    meanTopVsUniversePct: round(mean(vsUniverse), 3),
    topBeatUniverse: vsUniverse.filter((value) => value > 0).length,
    identity,
    independent: independentEvidence(measured),
    ...shadowSummary(entries)
  };
}

// When the latest model's first entry can first be measured: per market, the CANDIDATE_FWD_SESSIONS-th open session after
// its ranking session on that market's calendar, and the open sessions from the latest entry's session to it. The outcome
// is written when every market's window has closed, so the later market sets the date.
export const CANDIDATE_FWD_SESSIONS = 21;
export function firstOutcomeSchedule(first, latest, fwd = CANDIDATE_FWD_SESSIONS) {
  if (!first) return null;
  const markets = {};
  for (const market of ['US', 'KR']) {
    const start = first.sessionDates?.[market] || (market === 'US' ? first.date : null);
    if (!start) continue;
    const ahead = openSessionDatesBetween(start, new Date(Date.parse(`${start}T12:00:00Z`) + (fwd * 2 + 20) * 86400000).toISOString().slice(0, 10), { market });
    const due = ahead[fwd - 1] || null;
    const now = latest?.sessionDates?.[market] || (market === 'US' ? latest?.date : null);
    markets[market] = { from: start, due, sessionsLeft: due && now ? Math.max(0, countOpenSessionsBetween(now, due, market)) : null };
  }
  const dues = Object.values(markets).map((row) => row.due).filter(Boolean).sort();
  if (!dues.length) return null;
  const last = Object.entries(markets).find(([, row]) => row.due === dues[dues.length - 1]);
  return { date: last[1].due, market: last[0], sessionsLeft: last[1].sessionsLeft, markets };
}

// Daily entries held 21 sessions overlap, so twenty consecutive entries are about one
// independent observation and their average t-statistic is badly inflated. Evidence uses only entries that start on
// or after the previous chosen entry's forward date. The decision rule is fixed before the data: fewer than
// INDEPENDENT_MIN independent entries is 'insufficient'; otherwise the rank is 'supported' only when the mean US rank
// IC is positive with t >= 2, else 'not-supported'.
export const INDEPENDENT_MIN = 12;
// Each market's window of an entry: its ranking session to its last measured forward bar. Records written before the
// per-market windows carry only the US end (outcome.forwardDate); their Korean window is unknown and they join no Korean
// or pooled set (counted as undated).
function windowOf(entry, market) {
  const stored = entry?.outcome?.windows?.[market];
  if (stored?.from && stored?.to) return stored;
  if (market !== 'US') return null;
  const to = entry?.outcome?.forwardDate;
  return to ? { from: entry.sessionDates?.US || entry.date, to } : null;
}
function nonOverlapping(measured, markets) {
  const chosen = [];
  let undated = 0;
  for (const entry of measured) {
    const windows = markets.map((market) => windowOf(entry, market));
    if (windows.some((window) => !window)) { undated += 1; continue; }
    const last = chosen[chosen.length - 1];
    if (!last || markets.every((market, index) => windows[index].from >= windowOf(last, market).to)) chosen.push(entry);
  }
  return { chosen, undated };
}
export function independentEvidence(measured) {
  const us = nonOverlapping(measured, ['US']);
  const kr = nonOverlapping(measured, ['KR']);
  const both = nonOverlapping(measured, ['US', 'KR']);
  const stat = (values) => {
    const list = values.filter(isNum);
    if (list.length < 2) return { n: list.length, mean: list.length ? round(list[0], 4) : null, t: null };
    const m = mean(list);
    const sd = Math.sqrt(list.reduce((sum, value) => sum + (value - m) ** 2, 0) / (list.length - 1));
    return { n: list.length, mean: round(m, 4), t: sd > 0 ? round(m / (sd / Math.sqrt(list.length)), 2) : null };
  };
  const icUS = stat(us.chosen.map((entry) => entry.outcome.rankIc?.US?.ic));
  const icKR = stat(kr.chosen.map((entry) => entry.outcome.rankIc?.KR?.ic));
  // The pooled figure mixes both markets' names, so it is taken only from entries non-overlapping in both.
  const topVsUniverse = stat(both.chosen.map((entry) => entry.outcome.topVsUniversePct));
  const decision = us.chosen.length < INDEPENDENT_MIN || icUS.n < INDEPENDENT_MIN ? 'insufficient' : icUS.mean > 0 && icUS.t >= 2 ? 'supported' : 'not-supported';
  return {
    n: us.chosen.length, dates: us.chosen.map((entry) => entry.date), icUS, icKR, topVsUniverse, decision, min: INDEPENDENT_MIN,
    byMarket: {
      US: { n: us.chosen.length, undated: us.undated },
      KR: { n: kr.chosen.length, dates: kr.chosen.map((entry) => entry.date), undated: kr.undated },
      both: { n: both.chosen.length, dates: both.chosen.map((entry) => entry.date), undated: both.undated }
    }
  };
}

// The candidate model recorded beside the default ranking (entry.shadow), averaged over its own latest
// identity on the same dates. Absent until the producer has written a shadow record.
function shadowSummary(entries) {
  const withShadow = entries.filter((entry) => entry?.shadow?.identity);
  const identity = withShadow[withShadow.length - 1]?.shadow.identity || null;
  if (!identity) return {};
  const same = withShadow.filter((entry) => entry.shadow.identity === identity);
  const measured = same.filter((entry) => entry.shadow.outcome);
  const vsUniverse = measured.map((entry) => entry.shadow.outcome.topVsUniversePct).filter(isNum);
  return {
    shadow: {
      model: same[same.length - 1].shadow.model || null,
      identity,
      recorded: same.length,
      measured: measured.length,
      meanSpreadPct: round(mean(measured.map((entry) => entry.shadow.outcome.spreadPct).filter(isNum)), 3),
      meanTopVsUniversePct: round(mean(vsUniverse), 3),
      topBeatUniverse: vsUniverse.filter((value) => value > 0).length
    }
  };
}

// Measured entries of the latest identity, oldest first, for the page's bars.
export function measuredCandidateEntries(archive, limit = 30) {
  const entries = Array.isArray(archive?.entries) ? archive.entries : [];
  const identity = entries[entries.length - 1]?.identity || null;
  return entries.filter((entry) => entry.outcome && entry.identity === identity).slice(-limit);
}
