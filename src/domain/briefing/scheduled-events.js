// Scheduled non-economic events — elections and similar dates fixed in advance by law or
// an official body — in one registry. v58.74 kept two elections inside schedule.js and showed them only inside the
// schedule's own window, so on 10/28 the home list (3 days) could not show the 11/3 US midterm. Each entry now says:
// - atKst: when the market-relevant moment happens (polls close, the count starts), in KST;
// - leadDays: how many days before it the schedules list it, beyond their own window;
// - expiresAt: after this the entry is dropped everywhere (stale entries do not linger), and the registry check warns
//   so the row is removed;
// - source and reviewedAt: the official source and the day it was last checked. A moved date is corrected here.
// Dates are added only from a named source; none is inferred. `basis` says which kind: 'official' (a law, or the body's
// own notice) or 'report' (press reports of a meeting the body does not announce, such as a closed interview).
// A hearing or interview also says how it can be checked:
// - access: 'public' (the record is the webcast and the written testimony) or 'closed' (no record is published, so what
//   is reported from it is second-hand until the body or the company states it);
// - clock: 'unknown' when only the day is known (atKst is then that day's US open, for ordering only);
// - topics / subjects: which part of the market it touches (the day-facts and week-ahead readers use them);
// - checks: what to look at afterwards, in the order to look.
// eventCaution() turns access and basis into the one line every screen prints, so no entry writes its own warning.
import { isIsoDay } from '../shared/session-date.js';
export const SCHEDULED_EVENTS = Object.freeze([
  Object.freeze({ id: 'nvda-house-interview-20261201', kind: 'hearing', access: 'closed', basis: 'report', clock: 'unknown',
    atKst: '2026-12-01T23:30:00+09:00', label: '엔비디아 젠슨 황, 하원 3개 위원회 비공개 조사 (12/1)',
    why: '중국향 AI 칩 수출통제 준수 조사. 12/2에는 엔비디아 법무 책임자가 같은 형식으로 출석',
    source: 'The Hill 2026-11-23, CNBC 2026-11-17 (press reports; no committee notice for a closed interview)', reviewedAt: '2026-11-30',
    leadDays: 4, expiresAt: '2026-12-03', major: true, topics: Object.freeze(['ai-semis', 'policy']), subjects: Object.freeze(['NVDA']),
    checks: Object.freeze(['위원회나 엔비디아의 공식 발표', '엔비디아 8-K 공시', '엔비디아와 반도체 지수의 그날 종가']),
    marketDate: '2026-12-01', storyTitle: '젠슨 황 하원 비공개 조사', storyWhy: '수출통제 조사의 첫 자리입니다. 새 규제나 중국 매출 제한으로 번지는지가 반도체 값에 걸려 있습니다.' }),
  Object.freeze({ id: 'nvda-senate-hearing-20261203', kind: 'hearing', access: 'public', basis: 'official',
    atKst: '2026-12-04T00:00:00+09:00', label: '엔비디아 젠슨 황, 상원 은행위 공개 청문회 (12/3 10:00 ET)',
    why: '수출통제 감독 청문회, 단독 증인. 의회에서 하는 첫 공개 증언',
    source: 'U.S. Senate Committee on Banking, Housing, and Urban Affairs hearing notice (2026-12-03 10:00, open session, Dirksen 106)', reviewedAt: '2026-11-30',
    leadDays: 5, expiresAt: '2026-12-05', major: true, topics: Object.freeze(['ai-semis', 'policy']), subjects: Object.freeze(['NVDA']),
    checks: Object.freeze(['중국향 매출과 제3국 경유 물량에 대한 답변', '추가 수출 규제나 입법 언급', '엔비디아와 반도체 지수의 그날 종가']),
    marketDate: '2026-12-03', storyTitle: '젠슨 황 상원 공개 청문회', storyWhy: '수출통제를 두고 처음 공개로 답합니다. 중국 매출과 추가 규제에 대한 답이 AI 반도체 실적 전망에 바로 닿습니다.' }),
  Object.freeze({ id: 'us-midterm-2026', kind: 'election', atKst: '2026-11-04T09:00:00+09:00', label: '미국 중간선거 (11/3, 동부 투표 마감)',
    why: '의회 다수당에 따라 재정·관세·규제 기대와 금리가 바뀔 수 있음. 개표 결과는 11/4 오전부터',
    source: '2 U.S.C. 7 (U.S. general election, 2026-11-03)', reviewedAt: '2026-10-29', leadDays: 10, expiresAt: '2026-11-10', major: true,
    // The US market day and the 시장 상태 week-ahead line (market-story.js read its own copy of this date before).
    marketDate: '2026-11-03', storyTitle: '미국 중간선거', storyWhy: '의회 구성이 정해집니다. 결과 전에는 변동성이 커지기 쉽고, 결과 뒤 되돌림이 나오는지 봅니다.' })
]);

const ACCESS_CAUTION = Object.freeze({
  closed: '비공개라 발언 기록이 나오지 않습니다. 참석자 전언 보도는 확인 전 내용으로 봅니다.',
  public: '생중계되므로 발언은 영상과 증언문 원문으로 확인합니다.'
});
/** How far what is said about the event can be trusted, from its access and the basis of its date; '' for a plain date. */
export function eventCaution(event) {
  const access = ACCESS_CAUTION[event?.access] || '';
  return [event?.basis === 'report' ? '일정은 보도 기준입니다.' : '', access].filter(Boolean).join(' ');
}

const DAY = 86400000;
const expiryMs = (event) => Date.parse(`${event.expiresAt}T23:59:59+09:00`);

/** Entries not yet expired whose lead window has opened (or that fall inside `days`). */
export function activeScheduledEvents({ nowMs = Date.now(), days = 7, registry = SCHEDULED_EVENTS } = {}) {
  return registry.filter((event) => {
    const atMs = Date.parse(event.atKst);
    if (!Number.isFinite(atMs) || nowMs > expiryMs(event) || atMs < nowMs - 6 * 3600000) return false;
    return atMs <= nowMs + Math.max(days, event.leadDays || 0) * DAY;
  });
}

/** Registry problems: missing source/review, an expiry before the event, an entry already past its expiry. */
export function scheduledEventProblems({ nowMs = Date.now(), registry = SCHEDULED_EVENTS } = {}) {
  const problems = [];
  const ids = new Set();
  for (const event of registry) {
    if (!event.source || !isIsoDay(event.reviewedAt || '')) problems.push({ id: event.id, level: 'error', reason: 'source and reviewedAt required' });
    // v59.45 (pipeline review P26 기타): a review date cannot be later than today, and an id is listed once.
    else if (Date.parse(`${event.reviewedAt}T00:00:00+09:00`) > nowMs) problems.push({ id: event.id, level: 'error', reason: `reviewedAt ${event.reviewedAt} is in the future` });
    if (event.kind === 'hearing' && (!ACCESS_CAUTION[event.access] || !['official', 'report'].includes(event.basis) || !event.checks?.length)) problems.push({ id: event.id, level: 'error', reason: 'a hearing needs access, basis and checks' });
    if (ids.has(event.id)) problems.push({ id: event.id, level: 'error', reason: 'duplicate id' });
    ids.add(event.id);
    if (!Number.isFinite(Date.parse(event.atKst)) || !(expiryMs(event) >= Date.parse(event.atKst))) problems.push({ id: event.id, level: 'error', reason: 'expiresAt must be on or after the event' });
    if (nowMs > expiryMs(event)) problems.push({ id: event.id, level: 'warn', reason: `expired ${event.expiresAt}; remove the row` });
  }
  return problems;
}
