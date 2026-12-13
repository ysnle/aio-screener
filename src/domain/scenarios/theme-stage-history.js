// A theme's recorded stage per session, and the readings the 테마와 섹터 strips and 바뀌는 중 take from it.
// Source: scenario-state.json themeHistory, the forward record that files each market's themes under that market's own
// session (US 11/30 and KR 12/1 on 12/1 evening). theme-stage-history.json is producer input only — recomputed over US
// session dates from closes, without the live withholding checks — and reaches screens solely through that merge,
// for days and themes the record lacks.
import { resolveMarketCalendarSession } from '../market/session/market-calendar.js';
import { isoDay } from '../shared/session-date.js';

/**
 * The last `limit` recorded sessions of a theme (a theme row, not a screener row), the live stage standing in for its own
 * basis date. The record files both markets' days together, so a day the theme's own exchange was closed (the other
 * market's holiday or a weekend row) is dropped: kept, it took a position in the three-position change window and pushed
 * a real change out of it. A basis that is not an ISO date is not a session and never stands in as the current day.
 */
export function stageHistoryOf(history, theme, limit = 10) {
  const key = `${theme.market}:${theme.id}`;
  const basis = isoDay(theme.basis);
  const market = String(theme.market || 'US').toUpperCase() === 'KR' ? 'KR' : 'US';
  const ownSession = (date) => resolveMarketCalendarSession({ market, date }).status !== 'closed';
  const days = (Array.isArray(history) ? history : []).filter((day) => isoDay(day?.date) && (!basis || day.date < basis) && ownSession(day.date))
    .map((day) => ({ date: day.date, state: Array.isArray(day.themes?.[key]) ? day.themes[key][1] ?? null : undefined, ret1m: Array.isArray(day.themes?.[key]) ? day.themes[key][0] : null, recomputed: day.recomputed === true }));
  if (basis) days.push({ date: basis, state: theme.state ?? null, ret1m: theme.ret1m, live: true });
  return days.slice(-limit);
}

/** The stage days of a theme row from the published scenario state (one selector for every theme screen). */
export const themeStageDays = (scenarioState, theme, limit) => stageHistoryOf(scenarioState?.themeHistory || [], theme, limit);

/**
 * The latest stage change within the last three session positions, or null: `date` is the first session of the new stage
 * (not the last day of the old one, which made 소재 weak 11/27 → inline 11/30 read "11/27에 바뀜").
 * Positions, not records: an unrecorded day inside the window does not reach an older change.
 */
export function recentStageChange(days) {
  const list = Array.isArray(days) ? days : [];
  const last = list.length - 1;
  const now = list[last];
  if (!now || now.state === undefined) return null;
  let firstNew = last;
  for (let i = last - 1; i >= Math.max(0, last - 3); i -= 1) {
    if (list[i].state === undefined) continue;
    if (list[i].state !== now.state) return { from: list[i].state, date: list[firstNew].date, to: now.state, latest: i === last - 1 };
    firstNew = i;
  }
  return null;
}

/** The current stage, how many recorded sessions it has held, and the stage before it (its last day). */
export function stageRun(days) {
  const known = (Array.isArray(days) ? days : []).filter((day) => day.state !== undefined);
  const now = known.at(-1);
  if (!now) return null;
  let sessions = 0, from = null;
  for (let i = known.length - 1; i >= 0; i -= 1) { if (known[i].state === now.state) sessions += 1; else { from = { state: known[i].state, date: known[i].date }; break; } }
  return { state: now.state, sessions, from, atLeast: !from };
}
