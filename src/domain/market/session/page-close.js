// One date per page (owner 2026-11-30, "Cut taglines, helper text and secondary labels"): the topbar chip names the
// close every screen reads ("11/27 종가 기준"). A line on a screen repeats a close date only when it is a different day
// (an older basis, a stale reading); during the US regular session the topbar shows the live clock, so dates stay.
import { latestCompletedUsSession } from './market-calendar.js';
import { shortDate } from '../../content/date-labels.js';

/** The ISO day the topbar names as the close, or null while the US session is open or the calendar is unknown. */
export function pageCloseDate(nowMs = Date.now()) {
  const session = latestCompletedUsSession(nowMs, { requirePrevious: false });
  return session && !session.inSession ? session.date : null;
}

/** True when `date` (ISO day or timestamp) is the close the topbar already names. */
export function isPageClose(date, nowMs = Date.now()) {
  const page = pageCloseDate(nowMs);
  return !!page && String(date || '').slice(0, 10) === page;
}

/** "11/26 미국 종가 기준" for a close other than the topbar's, '' for the topbar's own close or no date. */
export function otherCloseLabel(date, label = '미국 종가 기준', nowMs = Date.now()) {
  return date && !isPageClose(date, nowMs) && shortDate(date) ? `${shortDate(date)} ${label}` : '';
}
