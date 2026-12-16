// What the published day is missing, read from the artifacts a reader's screens are built from (never fixtures). The
// gates before this checked shapes and fixtures; on 2026-12-06 the live ledger carried no cause for any move of the 12/4
// session, no bitcoin price fact, Oracle -9.4% without a reason and no result for the 12/1 and 12/3 ISM releases, and
// nothing reported it. Pure: the watchdog (ci-external-pipeline-check.mjs) feeds it the fetched artifacts.
import { ASSETS } from '../../src/domain/market/day/facts.js';
import { latestCompletedKrSession, latestCompletedUsSession } from '../../src/domain/market/session/market-calendar.js';
import { releaseAtMs } from '../../src/domain/briefing/schedule.js';
import { readNumber } from '../../src/domain/shared/number.js';
import { RULES } from '../../src/domain/rules/thresholds.js';
import { missingUpcomingMacroDates } from './official-calendars.mjs';

const HOUR = 3600000;
const DAY = 24 * HOUR;
const RANKED = new Set(['lead', 'major']);
// A scheduled release and the words a result of it carries (a ledger release fact's label or id, or a headline).
export const RELEASE_RESULT_WORDS = Object.freeze({
  'us-ppi': /\bPPI\b|producer price|생산자물가/i,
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
// A session's ranked moves are judged by the share that carries a cause, from one move up: a share of zero is the class
// absent (12/8: 0 of 2 passed while the floor was three moves). A share above zero passes; on 12/10 one of fourteen (the
// crypto group's 양자 암호 위험) carried the session while the briefing named the reported reason.
export const UNEXPLAINED_LARGE_PCT = 8;
// A Korean index session this large carries a cause line on its price fact: the briefing's own large-move line for the
// KOSPI (RULES.largeMove.attributionKospiPct), applied to the KOSDAQ as well (12/4: KOSPI -5.0%, KOSDAQ -5.9%, no cause).
export const KOREA_CAUSE_PCT = RULES.largeMove.attributionKospiPct;
const KOREA_INDEXES = Object.freeze(['kospi', 'kosdaq']);
// A closed session is on the ledger this long after its close. Refreshes run every 30 minutes (95% of the gaps between
// two data commits are within 60 minutes); on 2026-12-07 the US close reached the ledger six hours late and the only
// alarm was the 360-minute age of the whole file, three hours after that.
export const SESSION_REFLECT_GRACE_MS = 150 * 60000;
// A price fact older than this before the ledger's US session is not today's price (a FRED series lags a day or two; a
// week covers a holiday week); a 24-hour instrument is judged against the clock.
export const PRICE_FACT_MAX_AGE_DAYS = 7;
export const ALL_DAY_MAX_AGE_DAYS = 3;
const ALL_DAY_ASSETS = new Set(['btc', 'eth']);

const textOf = (fact) => `${fact?.id || ''} ${fact?.label || ''} ${fact?.title || ''} ${fact?.titleKo || ''}`;
const PREVIEW_WORDS = /\b(?:preview|what to (?:expect|watch)|ahead of|due out|will be released|expected (?:at|to)|forecast calls for)\b|발표\s?(?:예정|앞두고|전망)|관전\s?포인트/i;
const RESULT_WORDS = /\b(?:rose|rises?|fell|falls?|increased?|decreased?|unchanged|came in|printed|hit|at|added|lost)\b|상승|하락|증가|감소|보합|기록|집계|발표했다/i;
const RESULT_VALUE = /\d[\d.,]*\s*(?:%|[kK]\b|\bpoints?\b|포인트|만\s?명)|\d{1,3}(?:,\d{3})+\b|\b\d{2}\.\d\b/i;

/**
 * @param {{ day: object, macroCalendar?: object, data?: object, now?: number }} input market-day.json, macro-calendar.json, data.json
 * @returns {{ failures: string[], warnings: string[], pending: string[], counts: object }}
 *   failures: a whole class is absent (no cause on any ranked move of the session, or on a large Korean index session,
 *     past the grace; a price asset without a fact).
 *   warnings: single gaps (a large move without a reason, a past release without a result, the day's top event missing
 *     from the 브리핑 reading), and each pending line.
 *   pending: a class not there yet but still inside SESSION_REFLECT_GRACE_MS after its market's close.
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

  // 1. Every ledger asset has a price fact (a 24-hour instrument included, on a weekend too) that a screen can print: a
  // finite level and change, dated within PRICE_FACT_MAX_AGE_DAYS of the ledger's US session (a 24-hour instrument within
  // ALL_DAY_MAX_AGE_DAYS of now). A bitcoin fact with a null change or last week's date used to count as present.
  const usableDate = (fact) => {
    const at = Date.parse(`${fact.date}T12:00:00Z`);
    if (!Number.isFinite(at)) return false;
    if (ALL_DAY_ASSETS.has(fact.asset)) return now - at <= ALL_DAY_MAX_AGE_DAYS * DAY;
    return Date.parse(`${session}T12:00:00Z`) - at <= PRICE_FACT_MAX_AGE_DAYS * DAY;
  };
  const usablePrice = (fact) => readNumber(fact.value) != null && readNumber(fact.change) != null && usableDate(fact);
  const priced = new Set(facts.filter((fact) => fact.kind === 'price' && usablePrice(fact)).map((fact) => fact.asset));
  const present = new Set(facts.filter((fact) => fact.kind === 'price').map((fact) => fact.asset));
  const missingAssets = ASSETS.map((asset) => asset.field).filter((field) => !priced.has(field));
  const absent = missingAssets.filter((field) => !present.has(field));
  const unusable = missingAssets.filter((field) => present.has(field));
  if (absent.length) failures.push(`price facts missing for ${absent.join(', ')}`);
  if (unusable.length) failures.push(`price facts without a usable value, change or date for ${unusable.join(', ')}`);
  // A cause counts only when the report it names is on the ledger (cause.reportId); a stamped word whose report is gone
  // is a cause no screen can show.
  const ids = new Set(facts.map((fact) => fact.id));
  const hasCause = (fact) => !!fact.cause?.word && (!fact.cause.reportId || ids.has(fact.cause.reportId));

  // 2. The session's ranked moves, from one up: the share with a cause is above zero.
  const moves = facts.filter((fact) => (fact.kind === 'stock-move' || fact.kind === 'group-move') && fact.date === session && RANKED.has(fact.rank));
  const caused = moves.filter(hasCause);
  // News providers lag the close: inside the session ledger's grace after the session closed (SESSION_REFLECT_GRACE_MS,
  // the one wait this module already allows a closed session) no cause yet is pending, after it a failure.
  const pending = [];
  // The failures that are a gap in what the day says (a move without a cause), apart from a ledger that is missing or
  // behind: the watchdog reports these as held checks and does not turn red on them (the site is up and current).
  const content = [];
  const inGrace = (market, date) => {
    const last = closed[market];
    return (last?.date && date > last.date) || (last?.date === date && now - last.closeMs <= SESSION_REFLECT_GRACE_MS);
  };
  const judge = (line, market, date) => {
    if (inGrace(market, date)) { pending.push(line); warnings.push(`pending (inside the ${SESSION_REFLECT_GRACE_MS / 60000}-minute grace after the close): ${line}`); }
    else { failures.push(line); content.push(line); }
  };
  if (moves.length && !caused.length) judge(`none of the ${moves.length} ranked moves of ${session} carries a cause (0/${moves.length})`, 'us', session);
  // A Korean index session at or past the large-move line without a cause line on its price fact.
  const krSession = day?.sessions?.kr || null;
  const krLarge = facts.filter((fact) => fact.kind === 'price' && KOREA_INDEXES.includes(fact.asset) && fact.date === krSession && Math.abs(Number(fact.change) || 0) >= KOREA_CAUSE_PCT);
  const krUncaused = krLarge.filter((fact) => !hasCause(fact));
  if (krUncaused.length) judge(`Korean index move without a cause: ${krUncaused.map((fact) => `${fact.asset} ${Number(fact.change).toFixed(1)}%`).join(', ')} (${krSession})`, 'kr', krSession);
  // A single large stock move with neither a cause nor a report of its own.
  const unexplained = facts.filter((fact) => fact.kind === 'stock-move' && fact.date === session && RANKED.has(fact.rank) && Math.abs(Number(fact.change) || 0) >= UNEXPLAINED_LARGE_PCT
    && !hasCause(fact) && !fact.reportReaction && !(fact.explainedBy || []).includes('subject'));
  for (const fact of unexplained) warnings.push(`large move without a reason: ${fact.subjects?.[0]} ${Number(fact.change).toFixed(1)}% (${session})`);

  // 2b. The day's top event — the lead of the ledger's heaviest thread of the session — is named in the 브리핑 reading
  // (12/4: the reading led with a SiTime split while NVDA -7.8% led the ledger). Judged on a verified reading written
  // after the session closed; a reading is a model's text, so a miss is a warning, never a failure.
  const topEvent = topEventInBriefing({ day, facts, session, analysis: data?.marketAnalysis, closeMs: closed.us?.date === session ? closed.us.closeMs : null });
  if (topEvent.state === 'missing') warnings.push(`top event not in the briefing: ${topEvent.lead} (${session}) — the reading names none of ${topEvent.names.join(', ')}`);

  // 3. A result needs a dated numeric release or a result headline published after the scheduled print.
  const releases = facts.filter((fact) => fact.kind === 'release' && readNumber(fact.actual) != null);
  const articles = (rows) => Array.isArray(rows) ? rows : [];
  const headlines = [...facts.filter((fact) => fact.kind === 'headline'), ...articles(data?.news), ...articles(data?.newsIntraday)];
  const pastReleases = [];
  if (macroCalendar?.schedules) for (const event of missingUpcomingMacroDates(macroCalendar.schedules, now)) warnings.push(`schedule without a future date: ${event}`);
  // Without the schedules no release can be judged: said, so a missing calendar does not read as no release due.
  else warnings.push('macro-calendar.json has no schedules: release results not judged');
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
  return { failures, content, warnings, pending, counts: { assets: ASSETS.length, missingAssets: missingAssets.length, unusableAssets: unusable.length, rankedMoves: moves.length, causedMoves: caused.length, unexplainedLarge: unexplained.length, pastReleases: pastReleases.length,
    koreaLarge: krLarge.length, koreaUncaused: krUncaused.length, topEvent: topEvent.state } };
}

const GENERIC_NAME = /^(?:ETF|지수|테마|섹터|업종)$/i;
/** The words a reader would see for a ledger fact: its label and the label's parts, its tickers and leaders, its cause. */
export function factNames(fact) {
  const label = String(fact?.label || '').trim();
  const parts = label.split(/[\/()·,]+/).map((part) => part.trim()).filter((part) => part.length >= 2 && !GENERIC_NAME.test(part));
  return [...new Set([label, ...parts, ...(fact?.subjects || []), ...(fact?.leaders || []).map((lead) => lead.sym), fact?.cause?.word].filter(Boolean))];
}

/**
 * The heaviest thread's lead of the session against the 브리핑 reading (data.json marketAnalysis).
 * @returns {{ state: 'in'|'missing'|'not-judged', lead?: string, names?: string[] }}
 */
export function topEventInBriefing({ day = null, facts = [], session = null, analysis = null, closeMs = null } = {}) {
  const thread = [...(Array.isArray(day?.threads) ? day.threads : [])].sort((a, b) => (Number(b.weight) || 0) - (Number(a.weight) || 0))[0];
  const lead = facts.find((fact) => fact.id === thread?.lead);
  if (!lead || lead.date !== session) return { state: 'not-judged' };
  const writtenAt = Date.parse(analysis?.generatedAt || '');
  if (analysis?.status !== 'verified' || closeMs == null || !(writtenAt >= closeMs)) return { state: 'not-judged' };
  const text = `${analysis.summary || ''}\n${analysis.full || ''}`;
  const names = factNames(lead);
  const named = names.some((name) => (/^[A-Z.]+$/.test(name) ? new RegExp(`(?<![A-Za-z])${name.replace('.', '\\.')}(?![A-Za-z])`).test(text) : text.includes(name)));
  return { state: named ? 'in' : 'missing', lead: lead.id, names };
}
