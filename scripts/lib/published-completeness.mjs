// What the published day is missing, read from the artifacts a reader's screens are built from (never fixtures). The
// gates before this checked shapes and fixtures; on 2026-12-06 the live ledger carried no cause for any move of the 12/4
// session, no bitcoin price fact, Oracle -9.4% without a reason and no result for the 12/1 and 12/3 ISM releases, and
// nothing reported it. Pure: the watchdog (ci-external-pipeline-check.mjs) feeds it the fetched artifacts.
import { ASSETS } from '../../src/domain/market/day/facts.js';
import { latestCompletedKrSession, latestCompletedUsSession } from '../../src/domain/market/session/market-calendar.js';
import { releaseAtMs } from '../../src/domain/briefing/schedule.js';
import { readNumber } from '../../src/domain/shared/number.js';
import { missingUpcomingMacroDates } from './official-calendars.mjs';

const HOUR = 3600000;
const DAY = 24 * HOUR;
const RANKED = new Set(['lead', 'major']);
// A scheduled release and the words a result of it carries (a ledger release fact's label or id, or a headline).
export const RELEASE_RESULT_WORDS = Object.freeze({
  'us-cpi': /\bCPI\b|consumer price|소비자물가/i,
  'us-nfp': /payroll|jobs report|unemployment rate|고용보고서|비농업|실업률/i,
  'us-pce': /\bPCE\b|개인소비지출/i,
  'us-retail': /retail sales|소매판매/i,
  'us-ism-mfg': /ISM[^.]{0,40}(manufactur|제조)|manufactur[^.]{0,30}\bPMI\b|제조업 (PMI|지수)/i,
  'us-ism-svc': /ISM[^.]{0,40}(servic|서비스)|servic[^.]{0,30}\bPMI\b|서비스업 (PMI|지수)/i
});
// A release's result is expected this long after its day began (UTC), and looked for while the day ledger still spans it.
export const RELEASE_RESULT_DUE_MS = 30 * HOUR;
export const RELEASE_RESULT_WINDOW_MS = 4 * DAY;
// A session's causes are expected once this many ranked moves exist and this long has passed since the ledger's session date began.
export const CAUSE_MIN_MOVES = 3;
export const UNEXPLAINED_LARGE_PCT = 8;
// A closed session is on the ledger this long after its close. Refreshes run every 30 minutes (95% of the gaps between
// two data commits are within 60 minutes); on 2026-12-07 the US close reached the ledger six hours late and the only
// alarm was the 360-minute age of the whole file, three hours after that.
export const SESSION_REFLECT_GRACE_MS = 150 * 60000;

const textOf = (fact) => `${fact?.id || ''} ${fact?.label || ''} ${fact?.title || ''} ${fact?.titleKo || ''}`;
const PREVIEW_WORDS = /\b(?:preview|what to (?:expect|watch)|ahead of|due out|will be released|expected (?:at|to)|forecast calls for)\b|발표\s?(?:예정|앞두고|전망)|관전\s?포인트/i;
const RESULT_WORDS = /\b(?:rose|rises?|fell|falls?|increased?|decreased?|unchanged|came in|printed|hit|at|added|lost)\b|상승|하락|증가|감소|보합|기록|집계|발표했다/i;
const RESULT_VALUE = /\d[\d.,]*\s*(?:%|[kK]\b|\bpoints?\b|포인트|만\s?명)|\d{1,3}(?:,\d{3})+\b|\b\d{2}\.\d\b/i;

/**
 * @param {{ day: object, macroCalendar?: object, data?: object, now?: number }} input market-day.json, macro-calendar.json, data.json
 * @returns {{ failures: string[], warnings: string[], pending: string[], counts: object }}
 *   failures: a whole class is absent (no cause on any ranked move of the session past the grace; a price asset without a fact).
 *   warnings: single gaps (a large move without a reason, a past release without a result), and each pending line.
 *   pending: a class not there yet but still inside SESSION_REFLECT_GRACE_MS after the session's close.
 */
export function publishedCompleteness({ day = null, macroCalendar = null, data = null, now = Date.now() } = {}) {
  const failures = []; const warnings = [];
  const facts = Array.isArray(day?.facts) ? day.facts : [];
  const session = day?.sessions?.us || null;
  if (!facts.length || !session) return { failures: ['market-day.json has no facts or no US session'], warnings, pending: [], counts: {} };

  // 0. The ledger stands at the latest closed session of each market (holidays and weekends by the exchange calendar).
  const closed = { us: latestCompletedUsSession(now, { requirePrevious: false }), kr: latestCompletedKrSession(now) };
  for (const [market, last] of Object.entries(closed)) {
    const held = day?.sessions?.[market];
    if (!last || !held || now - last.closeMs <= SESSION_REFLECT_GRACE_MS || held >= last.date) continue;
    failures.push(`${market.toUpperCase()} session ${last.date} closed ${Math.round((now - last.closeMs) / 60000)} minutes ago and the ledger still stands at ${held}`);
  }

  // 1. Every ledger asset has a price fact (a 24-hour instrument included, on a weekend too).
  const priced = new Set(facts.filter((fact) => fact.kind === 'price').map((fact) => fact.asset));
  const missingAssets = ASSETS.map((asset) => asset.field).filter((field) => !priced.has(field));
  if (missingAssets.length) failures.push(`price facts missing for ${missingAssets.join(', ')}`);

  // 2. The session's ranked moves: with CAUSE_MIN_MOVES or more, at least one carries a cause.
  const moves = facts.filter((fact) => (fact.kind === 'stock-move' || fact.kind === 'group-move') && fact.date === session && RANKED.has(fact.rank));
  const caused = moves.filter((fact) => fact.cause?.word);
  // News providers lag the close: inside the session ledger's grace after the session closed (SESSION_REFLECT_GRACE_MS,
  // the one wait this module already allows a closed session) no cause yet is pending, after it a failure.
  const sessionCloseMs = closed.us?.date === session ? closed.us.closeMs : null;
  const causePending = (closed.us?.date && session > closed.us.date) || (sessionCloseMs != null && now - sessionCloseMs <= SESSION_REFLECT_GRACE_MS);
  const pending = [];
  if (moves.length >= CAUSE_MIN_MOVES && !caused.length) {
    const line = `none of the ${moves.length} ranked moves of ${session} carries a cause`;
    if (causePending) { pending.push(line); warnings.push(`pending (inside the ${SESSION_REFLECT_GRACE_MS / 60000}-minute grace after the close): ${line}`); }
    else failures.push(line);
  }
  // A single large stock move with neither a cause nor a report of its own.
  const unexplained = facts.filter((fact) => fact.kind === 'stock-move' && fact.date === session && RANKED.has(fact.rank) && Math.abs(Number(fact.change) || 0) >= UNEXPLAINED_LARGE_PCT
    && !fact.cause?.word && !fact.reportReaction && !(fact.explainedBy || []).includes('subject'));
  for (const fact of unexplained) warnings.push(`large move without a reason: ${fact.subjects?.[0]} ${Number(fact.change).toFixed(1)}% (${session})`);

  // 3. A result needs a dated numeric release or a result headline published after the scheduled print.
  const releases = facts.filter((fact) => fact.kind === 'release' && readNumber(fact.actual) != null);
  const articles = (rows) => Array.isArray(rows) ? rows : [];
  const headlines = [...facts.filter((fact) => fact.kind === 'headline'), ...articles(data?.news), ...articles(data?.newsIntraday)];
  const pastReleases = [];
  if (macroCalendar?.schedules) for (const event of missingUpcomingMacroDates(macroCalendar.schedules, now)) warnings.push(`schedule without a future date: ${event}`);
  for (const [event, re] of Object.entries(RELEASE_RESULT_WORDS)) {
    for (const date of Array.isArray(macroCalendar?.schedules?.[event]) ? macroCalendar.schedules[event] : []) {
      const at = Date.parse(`${date}T00:00:00Z`);
      if (!Number.isFinite(at) || now < at + RELEASE_RESULT_DUE_MS || now > at + RELEASE_RESULT_WINDOW_MS) continue;
      pastReleases.push(event);
      const releasedAt = releaseAtMs(event, date);
      const hasRelease = releases.some((fact) => fact.date === date && re.test(textOf(fact)));
      const hasReport = headlines.some((fact) => {
        const publishedAt = Date.parse(fact?.at || fact?.eventTime || fact?.pubDate || '');
        const title = textOf(fact);
        return publishedAt >= releasedAt && publishedAt <= Math.min(now, releasedAt + 2 * DAY) && re.test(title)
          && !PREVIEW_WORDS.test(title) && RESULT_WORDS.test(title) && RESULT_VALUE.test(title);
      });
      if (!hasRelease && !hasReport) warnings.push(`release without a result: ${event} ${date}`);
    }
  }
  return { failures, warnings, pending, counts: { assets: ASSETS.length, missingAssets: missingAssets.length, rankedMoves: moves.length, causedMoves: caused.length, unexplainedLarge: unexplained.length, pastReleases: pastReleases.length } };
}
