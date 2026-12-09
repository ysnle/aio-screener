// What the published day is missing, read from the artifacts a reader's screens are built from (never fixtures). The
// gates before this checked shapes and fixtures; on 2026-12-06 the live ledger carried no cause for any move of the 12/4
// session, no bitcoin price fact, Oracle -9.4% without a reason and no result for the 12/1 and 12/3 ISM releases, and
// nothing reported it. Pure: the watchdog (ci-external-pipeline-check.mjs) feeds it the fetched artifacts.
import { ASSETS } from '../../src/domain/market/day/facts.js';
import { latestCompletedKrSession, latestCompletedUsSession } from '../../src/domain/market/session/market-calendar.js';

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

/**
 * @param {{ day: object, macroCalendar?: object, data?: object, now?: number }} input market-day.json, macro-calendar.json, data.json
 * @returns {{ failures: string[], warnings: string[], counts: object }}
 *   failures: a whole class is absent (no cause on any ranked move of the session; a price asset without a fact).
 *   warnings: single gaps (a large move without a reason, a past release without a result).
 */
export function publishedCompleteness({ day = null, macroCalendar = null, data = null, now = Date.now() } = {}) {
  const failures = []; const warnings = [];
  const facts = Array.isArray(day?.facts) ? day.facts : [];
  const session = day?.sessions?.us || null;
  if (!facts.length || !session) return { failures: ['market-day.json has no facts or no US session'], warnings, counts: {} };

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
  if (moves.length >= CAUSE_MIN_MOVES && !caused.length) failures.push(`none of the ${moves.length} ranked moves of ${session} carries a cause`);
  // A single large stock move with neither a cause nor a report of its own.
  const unexplained = facts.filter((fact) => fact.kind === 'stock-move' && fact.date === session && RANKED.has(fact.rank) && Math.abs(Number(fact.change) || 0) >= UNEXPLAINED_LARGE_PCT
    && !fact.cause?.word && !fact.reportReaction && !(fact.explainedBy || []).includes('subject'));
  for (const fact of unexplained) warnings.push(`large move without a reason: ${fact.subjects?.[0]} ${Number(fact.change).toFixed(1)}% (${session})`);

  // 3. A scheduled release whose day has passed has a result somewhere a screen reads: a ledger release fact or a headline.
  const haystack = [...facts.filter((fact) => fact.kind === 'release' || fact.kind === 'headline'), ...(Array.isArray(data?.news) ? data.news : []), ...(Array.isArray(data?.newsIntraday) ? data.newsIntraday : [])].map(textOf);
  const pastReleases = [];
  for (const [event, re] of Object.entries(RELEASE_RESULT_WORDS)) {
    for (const date of Array.isArray(macroCalendar?.schedules?.[event]) ? macroCalendar.schedules[event] : []) {
      const at = Date.parse(`${date}T00:00:00Z`);
      if (!Number.isFinite(at) || now < at + RELEASE_RESULT_DUE_MS || now > at + RELEASE_RESULT_WINDOW_MS) continue;
      pastReleases.push(event);
      if (!haystack.some((text) => re.test(text))) warnings.push(`release without a result: ${event} ${date}`);
    }
  }
  return { failures, warnings, counts: { assets: ASSETS.length, missingAssets: missingAssets.length, rankedMoves: moves.length, causedMoves: caused.length, unexplainedLarge: unexplained.length, pastReleases: pastReleases.length } };
}
