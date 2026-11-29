// 유가 지속: oil read by its monthly average and how many months it has held, not by one day's level
// (2039566211525357791, Oxford Economics 2026-03-13: daily swings do not move the baseline, monthly and quarterly averages
// do — Brent averaging about $100 for two months trims world growth but avoids recession; about $140 for two months tips the
// euro area, the UK and Japan into a mild recession). Completed calendar months of Brent exchange closes only; the month in
// progress is shown, never counted. Facts and fixed state words only.
import { buildCloseSeries } from '../market/session/close-series.js';

export const OIL_SUSTAIN_RULES = Object.freeze({
  benchmark: 'brent', months: 2,
  // Highest line first: the first one the run of months holds names the state.
  lines: Object.freeze([Object.freeze({ usd: 140, state: 'recession' }), Object.freeze({ usd: 100, state: 'drag' })]),
  // A month counts only when its closes start in its first week (the series' first, partial month is not an average).
  monthStartsByDay: 7
});
export const OIL_SUSTAIN_WORDS = Object.freeze({ recession: '침체 위험', drag: '성장 감속', below: '경계 아래' });

/** Brent's calendar-month averages ({ month, avg, n, complete }), oldest first, through `through`. */
export function oilMonthlyAverages(history = [], { through = null } = {}) {
  const rows = buildCloseSeries(history, OIL_SUSTAIN_RULES.benchmark, through ? { through } : {});
  const byMonth = new Map();
  for (const row of rows) {
    const month = row.date.slice(0, 7);
    const bucket = byMonth.get(month) || { month, sum: 0, n: 0, first: row.date };
    bucket.sum += row.value; bucket.n += 1;
    byMonth.set(month, bucket);
  }
  const lastMonth = rows.at(-1)?.date.slice(0, 7) || null;
  return [...byMonth.values()].map(({ month, sum, n, first }) => ({ month, avg: sum / n, n,
    complete: month !== lastMonth && Number(first.slice(8, 10)) <= OIL_SUSTAIN_RULES.monthStartsByDay }));
}

/**
 * The state of the latest run of completed months: 침체 위험 ($140 held the rule's months), 성장 감속 ($100 held), 경계 아래
 * otherwise; `held` is how many completed months in a row sit at or above `line` (the highest line the latest month
 * reaches). Null without a completed month.
 */
export function oilSustain(history = [], options = {}) {
  const R = OIL_SUSTAIN_RULES;
  const months = oilMonthlyAverages(history, options);
  const done = months.filter((row) => row.complete);
  const last = done.at(-1);
  if (!last) return null;
  const run = (usd) => { let n = 0; for (let i = done.length - 1; i >= 0 && done[i].avg >= usd; i -= 1) n += 1; return n; };
  const reached = R.lines.find((line) => last.avg >= line.usd) || null;
  const held = reached ? run(reached.usd) : 0;
  const decided = R.lines.find((line) => run(line.usd) >= R.months) || null;
  const state = decided ? decided.state : 'below';
  const current = months.at(-1) && !months.at(-1).complete ? months.at(-1) : null;
  return { state, label: OIL_SUSTAIN_WORDS[state], line: reached?.usd ?? null, held, last, current, months: done.slice(-6) };
}
