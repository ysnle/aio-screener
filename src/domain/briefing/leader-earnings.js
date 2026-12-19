// The next reports of the market's leading names: the companies of the market-mover list (market-movers.js, the list
// 시장 상태's week calls 주도주 목록) with a US report in the earnings calendar inside the next LEADER_EARNINGS_SESSIONS
// US sessions. Two readers: 오늘's 다음 일정 (items shaped like buildMarketStory().week's) and the opening's AI fact lines.
// Each company's next report is the one finder's (fundamental/earnings-schedule.js nextEarningsFor). No row, no item.
import { MARKET_MOVERS } from './market-movers.js';
import { earningsMoment, nextEarningsFor, whenText } from '../fundamental/earnings-schedule.js';

export const LEADER_EARNINGS_SESSIONS = 10;
export const LEADER_EARNINGS_PREFIX = '다음 주도주 실적: ';
const LEADERS = MARKET_MOVERS.filter((row) => row.market !== 'KR');

/**
 * The leaders' next reports, earliest first: [{ symbol, name, date, session }] (`name` the Korean name the list carries).
 * @param {object|null} calendar earnings-calendar.json
 * @param {{ nowMs?: number, sessions?: number }} [options]
 */
export function leaderEarnings(calendar, { nowMs = Date.now(), sessions = LEADER_EARNINGS_SESSIONS } = {}) {
  const out = [];
  for (const leader of LEADERS) {
    const next = nextEarningsFor(calendar, leader.sym, { nowMs, sessions });
    if (next) out.push({ symbol: leader.sym, name: leader.nameKo || leader.sym, date: next.date, session: next.session });
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || a.symbol.localeCompare(b.symbol));
}

/**
 * 오늘's 다음 일정 items: one per report session (the same date and hour join), shaped like the week list's earnings
 * items ({ kind, date, when, names, title, why }) plus `symbols`.
 */
export function leaderAheadItems(calendar, options = {}) {
  const sessions = new Map();
  for (const row of leaderEarnings(calendar, options)) {
    const key = `${row.date}|${row.session || ''}`;
    if (!sessions.has(key)) sessions.set(key, []);
    sessions.get(key).push(row);
  }
  return [...sessions.values()].map((rows) => {
    const names = rows.map((row) => row.name).join(' · ');
    const moment = earningsMoment(rows[0]);
    // `day`: the Korean day the list sorts and groups by, as the week list's events carry it.
    return { kind: 'earnings', date: rows[0].date, day: moment?.day || rows[0].date, slot: moment?.slot ?? 1, when: moment?.text || '', names, title: `${names} 실적`, symbols: rows.map((row) => row.symbol),
      why: '주도주 실적이라 결과가 같은 업종과 지수의 다음 방향에 바로 들어옵니다.' };
  });
}

// A hearing or another day's report never consumes an earnings slot. Keep labels and symbols aligned.
export function remainingLeaderReports(week, leaders) {
  const shown = new Set();
  const labels = new Set();
  for (const row of week) {
    if (row.kind !== 'earnings') continue;
    if (row.symbols?.length) {
      for (const sym of row.symbols) shown.add(row.date + ':' + sym);
    } else {
      // Display-only rows in earlier week lists have no issuer ID. Never infer one from a label.
      for (const label of String(row.names || '').split(' · ')) labels.add(label);
    }
  }
  const remaining = [];
  for (const item of leaders) {
    const names = item.names.split(' · ');
    const keep = names.map((name, i) => !labels.has(name) && !labels.has(item.symbols?.[i]) &&
      !shown.has(item.date + ':' + item.symbols?.[i]));
    if (keep.every(Boolean)) remaining.push(item);
    else if (keep.some(Boolean)) {
      const rest = names.filter((_, i) => keep[i]).join(' · ');
      remaining.push({ ...item, names: rest, title: rest + ' 실적', symbols: item.symbols?.filter((_, i) => keep[i]) });
    }
  }
  return remaining;
}

/** How far ahead 오늘's "오늘 밤" reads the calendar: the next US session's reports, both sides of its close. */
export const TONIGHT_HOURS = 24;
/**
 * 오늘's 오늘 밤 line: the S&P 500 members (index weight above zero) reporting inside the next TONIGHT_HOURS, heaviest first,
 * at most `limit`, as one item shaped like leaderAheadItems' ({ kind, date, day, when, names, title, symbols }). A report the
 * week list leaves out for its weight (CRM 0.26% on 12/2) is still tonight's. `names`: Korean or listed names by symbol.
 */
export function tonightReports(calendar, { nowMs = Date.now(), names = {}, limit = 1 } = {}) {
  const until = nowMs + TONIGHT_HOURS * 3600000;
  const rows = (Array.isArray(calendar?.earnings) ? calendar.earnings : [])
    .filter((row) => row?.symbol && Number(row.indexWeight) > 0 && row.epsActual == null)
    .map((row) => ({ row, moment: earningsMoment(row) }))
    .filter(({ moment }) => Number.isFinite(moment?.atMs) && moment.atMs > nowMs && moment.atMs <= until)
    .sort((a, b) => Number(b.row.indexWeight) - Number(a.row.indexWeight)).slice(0, limit);
  if (!rows.length) return null;
  const nameOf = (sym) => MARKET_MOVERS.find((row) => row.sym === sym)?.nameKo || names[sym] || sym;
  const label = rows.map(({ row }) => nameOf(row.symbol)).join(' · ');
  const first = rows.sort((a, b) => a.moment.atMs - b.moment.atMs)[0];
  return { kind: 'earnings', date: first.row.date, day: first.moment.day, slot: first.moment.slot, when: first.moment.text, names: label, title: `${label} 실적`, symbols: rows.map(({ row }) => row.symbol) };
}

// The Korean minute an item prints: its "HH:MM KST" clock, else its slot (a Korean-morning report, a day item, a night one).
const SLOT_MINUTE = [6 * 60, 12 * 60, 22 * 60];
export const aheadKey = (item) => {
  const m = String(item?.when || '').match(/(\d{1,2}):(\d{2}) KST/);
  return `${item?.day || item?.date || ''}|${String(m ? Number(m[1]) * 60 + Number(m[2]) : SLOT_MINUTE[item?.slot ?? 1] ?? 720).padStart(4, '0')}`;
};
/**
 * "오늘 밤"'s one item: tonight's heaviest report or the first dated item of the week list (`next`, in time order),
 * whichever comes first — on 12/3 the Huang Senate hearing at 00:00 KST, not the Veeva report the next morning.
 */
export function tonightLead(tonight, next = []) {
  const first = (Array.isArray(next) ? next : []).find((item) => item?.when) || null;
  if (!tonight) return first;
  return first && aheadKey(first) < aheadKey(tonight) ? first : tonight;
}

/** The opening's AI fact line: one line naming each leader's next report, or none (";" between reports: the moment wording uses " · "). */
export function leaderEarningsFactLines(calendar, options = {}) {
  const rows = leaderEarnings(calendar, options);
  return rows.length ? [`${LEADER_EARNINGS_PREFIX}${rows.map((row) => `${row.name}(${row.symbol}) ${whenText(row)}`).join('; ')}`] : [];
}
