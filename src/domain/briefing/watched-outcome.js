// One owner for a watched item's life: upcoming → awaiting its result → result. A report, a registered hearing or a
// macro release that was on the week list (market-story.js weekAhead) does not vanish when its time passes: it stays,
// as a result row, until the close of the first US session that trades on it (the next session for an after-close
// report or an intraday event; the same session for one before the open). Between the moment and the result it reads
// the awaiting wording (earnings-schedule.js awaitingText). Every reader — 오늘 다음 일정, 시장 상태's week list, 브리핑's
// schedule and the chat's week block — prints these words; none composes its own. Only what the brief, the registry
// or the release board holds is said: no guidance direction the release did not state, no segment figure it lacks.
// MRVL 12/1: the 다음 일정 row ("맞춤형 AI 칩 가이던스가 …") left 오늘 at 16:05 ET and the result was never said there.
import { say, sayJoin } from '../shared/claim.js';
import { etWallClockToMs } from './et-clock.js';
import { openSessionDatesBetween } from '../market/session/market-calendar.js';
import { resultSaid } from './reaction-read.js';
import { provisionalWaiting } from './brief-read.js';
// The parts are the earnings summary's (earnings-summary.js), so this line and the summary never word a report twice.
import { filledBrief, guidanceSaid, reactionSaid, growthSaid } from './earnings-summary.js';
import { RELEASE_NAMES } from './schedule.js';
import { awaitingText } from '../fundamental/earnings-schedule.js';
import { isIsoDay } from '../shared/session-date.js';

const DAY = 86400000;
// An awaiting item carries no waiting tag on the face (DESIGN §6.1-8): it reads as the fact ("발표됨") until its result.
export const OUTCOME_WORDS = Object.freeze({ awaiting: '', result: '결과' });

/**
 * The close (16:00 ET) of the first US session that trades on a moment: the moment's own session when it falls before
 * that day's open, else the next open session. NaN without a moment.
 */
export function resultUntilMs(atMs, usDate) {
  if (!Number.isFinite(atMs) || !isIsoDay(usDate)) return NaN;
  const prev = new Date(Date.parse(`${usDate}T12:00:00Z`) - DAY).toISOString().slice(0, 10);
  const sameDay = openSessionDatesBetween(prev, usDate).includes(usDate) && atMs < etWallClockToMs(usDate, [9, 30]);
  const session = sameDay ? usDate : openSessionDatesBetween(usDate, new Date(Date.parse(`${usDate}T12:00:00Z`) + 10 * DAY).toISOString().slice(0, 10))[0];
  return session ? etWallClockToMs(session, [16, 0]) : NaN;
}

/** 'upcoming' before the moment, 'passed' until resultUntilMs, else null (the item has left every list). */
export function watchedPhase(atMs, usDate, nowMs = Date.now()) {
  if (!Number.isFinite(atMs)) return null;
  if (atMs > nowMs) return 'upcoming';
  return nowMs < resultUntilMs(atMs, usDate) ? 'passed' : null;
}

/**
 * A report's outcome after its moment: { phase: 'result', said } once its brief is in (the result against the estimate,
 * the guidance, the reaction), else { phase: 'awaiting', said } in the awaiting wording.
 */
export function earningsOutcome({ symbol, date, hour = null }, { briefs = null, afterHours = null, calendar = null } = {}) {
  const sym = String(symbol || '').toUpperCase();
  const stored = (Array.isArray(briefs?.briefs) ? briefs.briefs : []).find((row) => row?.kind === 'earnings' && row.symbol === sym && row.eventDate === date) || null;
  if (!stored || !['complete', 'provisional'].includes(stored.status) || provisionalWaiting(stored)) return { phase: 'awaiting', said: say(awaitingText({ date, session: hour })) };
  // A brief assembled before its calendar estimate was read is compared with it here, by the producer's own rule.
  const brief = filledBrief(stored, calendar);
  const said = sayJoin([resultSaid(brief, { asOf: date }), growthSaid(brief), guidanceSaid(brief), reactionSaid(brief, afterHours, sym, date)].filter((part) => part.text), ', ');
  return { phase: 'result', said: said.text ? said : say('실적 발표됨') };
}

/** A registered event (scheduled-events.js) after its moment, from the registry's own fields: it happened, and its record. */
export function eventOutcome(event) {
  if (event?.access === 'closed') return { phase: 'result', said: say('진행됨, 발언 기록 없음(비공개)') };
  if (event?.access === 'public') return { phase: 'result', said: say('진행됨, 발언은 영상과 증언문 원문으로 확인') };
  return { phase: 'result', said: say('진행됨') };
}

/**
 * A macro release after its moment, from the release board's read (macro-releases.js recentMacroReleases rows): its
 * printed items, else the awaiting wording. null when the board does not read this release (FOMC: its brief is 브리핑's).
 */
export function releaseOutcome({ id, date }, releases = []) {
  const row = (Array.isArray(releases) ? releases : []).find((item) => item?.id === id && item.date === date) || null;
  if (!row) return Object.hasOwn(RELEASE_NAMES, id) ? { phase: 'awaiting', said: say('발표 시각 경과 · 수치 확인 중') } : null;
  if (row.pending || !row.items?.length) return { phase: 'awaiting', said: say('발표 시각 경과 · 수치 확인 중') };
  return { phase: 'result', said: sayJoin(row.items.slice(0, 2).map((item) => say('{l} {v}', { l: item.label, v: item.valueText })), ', ') };
}

/** "결과 · …" / "… 발표됨": the one line every reader prints for a passed watched item. '' without an outcome. */
// Takes an outcome ({ phase, said }) or a week item carrying one ({ phase, outcome }).
export function outcomeLine(item) {
  const text = (item?.said || item?.outcome)?.text;
  if (!text || !(item.phase in OUTCOME_WORDS)) return '';
  return OUTCOME_WORDS[item.phase] ? `${OUTCOME_WORDS[item.phase]} · ${text}` : text;
}
