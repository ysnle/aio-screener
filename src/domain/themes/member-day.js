// A theme basket's latest session against the basket's own recent sessions: the members' median one-session return,
// sized on the day ledger's tiers (move-size.js) with the sd of the basket's median daily return over the sessions before
// it (the members' `rets`, the last 20 daily returns ending on their session). A member list's head leads with that
// session when it is large (lead or major tier) and tells the week after it — 12/4: 한국 반도체 members fell 6-8% while
// the head said "이번 주 중간값 +4.1% 반등했습니다".
import { RULES } from '../rules/thresholds.js';
import { materialityRank } from '../market/session/move-size.js';
import { median, stdev } from '../shared/number.js';

/** At least this many members with a return of the same session, and this many earlier basket sessions for the sd. */
export const MEMBER_DAY_MIN = 4;
const SD_MIN_SESSIONS = RULES.moveMateriality.minSteps;

/**
 * @param {Array<{d1:number|null, rets?:number[]|null, date:string|null}>} members
 * @returns {null|{date:string, median:number, rank:'lead'|'major'|'minor'|'context', large:boolean, count:number}}
 */
export function memberDayMove(members = []) {
  const rows = (Array.isArray(members) ? members : []).filter((row) => Number.isFinite(row?.d1) && row.date);
  if (!rows.length) return null;
  // The latest session the members share; a member still on an older session is left out.
  const date = rows.map((row) => row.date).sort().at(-1);
  const same = rows.filter((row) => row.date === date);
  if (same.length < MEMBER_DAY_MIN) return null;
  const move = median(same.map((row) => row.d1));
  // The basket's earlier sessions: per session index the members' median return (the last index is this session).
  const series = same.map((row) => (Array.isArray(row.rets) ? row.rets.map(Number) : [])).filter((rets) => rets.length > SD_MIN_SESSIONS);
  if (series.length < MEMBER_DAY_MIN) return null;
  const length = Math.min(...series.map((rets) => rets.length));
  const basket = [];
  for (let back = length; back >= 2; back -= 1) {
    const values = series.map((rets) => rets[rets.length - back]).filter(Number.isFinite);
    if (values.length >= MEMBER_DAY_MIN) basket.push(median(values));
  }
  const sd = basket.length >= SD_MIN_SESSIONS ? stdev(basket) : null;
  if (!(sd > 0)) return null;
  const rank = materialityRank(Math.abs(move) / sd * RULES.moveMateriality.pointsPerSd);
  return { date, median: move, rank, large: rank === 'lead' || rank === 'major', count: same.length };
}

/** Whether the latest session leads a member head over the week (`week`: the members' five-session median): a large
 * session, or a material one (minor tier or above) that went against the week. */
export const dayLeadsWeek = (day, week) => !!day && (day.large || (day.rank !== 'context' && Math.sign(day.median) !== Math.sign(Number(week) || 0)));
