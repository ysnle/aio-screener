// 자금 배관: the short-term funding market read as three tanks and one pressure gauge. The gauge is SOFR − IORB on one date;
// the tanks are the overnight reverse repo (the buffer), the Treasury General Account and bank reserves. A Treasury-account
// build is read by where it was paid from — reserves (흡수) or the reverse repo (자리바꿈). Facts and fixed state words only.
import { seriesOf } from './macro-read.js';
import { NET_LIQUIDITY_FLAT_BN } from './liquidity-growth.js';
import { STATE_LABELS } from '../shared/market-vocabulary.js';
import { marketStructureEvents } from '../briefing/schedule.js';

export const PLUMBING_RULES = Object.freeze({
  // 2032065889739448796: SOFR − IORB above 0bp held for days is 긴장, 5bp or more in a row is 스트레스. The post gives no day
  // count; two observations in a row is the least that is "held", and it keeps a one-day month-end print out
  // (1987829668813099258: a print that normalises at once is friction, not shortage).
  tensionAboveBp: 0, stressAtBp: 5, heldObservations: 2,
  // Same post: ON RRP at or under $10bn held is no buffer, and a Treasury-account rise of more than $100bn in one week is
  // the shock to check. State-dependent (the post's IMF 2025 citation): the same build moves SOFR − IORB 2~3 times as far
  // when the reverse repo is at its floor, so a surge weighs as 위험 only without the buffer. "Held" is the gauge's two
  // observations; the post gives no day count.
  rrpDepletedBn: 10, tgaWeekSurgeBn: 100, bufferlessImpact: '2~3배',
  // 2042175804541718760: a four-week Treasury-account rise past the net-liquidity flat band is 흡수 when reserves fell more
  // than the reverse repo, 자리바꿈 when the reverse repo paid more of it (2023: TGA +501, RRP −505, reserves −39 $bn).
  sourceDays: 28, legLagDays: 7
});
export const PLUMBING_WORDS = Object.freeze({ calm: '안정', tension: '긴장', stress: '스트레스', unknown: STATE_LABELS.unknown });
export const TGA_SOURCE_WORDS = Object.freeze({ absorb: '준비금 흡수', swap: '역레포 자리바꿈' });
export const BUFFER_WORDS = Object.freeze({ empty: '완충 없음', present: '완충 있음' });
// A Treasury-account week past the surge line, weighed by the buffer under it.
export const TGA_SURGE_WORDS = Object.freeze({ bare: '완충 없이 급증', cushioned: '역레포가 받친 급증' });

const DAY_MS = 86400000;
const BN_PER_UNIT = Object.freeze({ 'usd-millions': 1 / 1000, 'usd-billions': 1 });
const billions = (macroHistory, id) => {
  const per = BN_PER_UNIT[macroHistory?.series?.[id]?.unit];
  return per ? seriesOf(macroHistory, id).map((row) => ({ date: row.date, value: row.value * per })) : [];
};
const atOrBefore = (rows, date) => { let found = null; for (const row of rows) { if (row.date <= date) found = row; else break; } return found; };
const daysBetween = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / DAY_MS);
// A run of observations "held" is a run of consecutive business-day prints: a gap longer than a long weekend ends it (two
// prints 30 days apart read as two days in a row).
const RUN_GAP_DAYS = 4;
const trailing = (rows, test) => {
  let n = 0;
  for (let i = rows.length - 1; i >= 0 && test(rows[i]); i -= 1) {
    if (n > 0 && daysBetween(rows[i].date, rows[i + 1].date) > RUN_GAP_DAYS) break;
    n += 1;
  }
  return n;
};

/** SOFR − IORB (bp) for every date both were published; never an IORB inferred from the target range. */
export function sofrIorbSpreads(macroHistory) {
  const iorb = new Map(seriesOf(macroHistory, 'iorb').map((row) => [row.date, row.value]));
  return seriesOf(macroHistory, 'sofr').filter((row) => iorb.has(row.date))
    .map((row) => ({ date: row.date, sofr: row.value, iorb: iorb.get(row.date), bp: Math.round((row.value - iorb.get(row.date)) * 1000) / 10 }));
}

/** Where a four-week Treasury-account change came from: each leg on or before the account's two dates (within a week). */
export function tgaSource(macroHistory) {
  const R = PLUMBING_RULES;
  const tga = billions(macroHistory, 'treasuryAccount');
  const end = tga.at(-1);
  if (!end) return null;
  const start = atOrBefore(tga, new Date(Date.parse(end.date) - R.sourceDays * DAY_MS).toISOString().slice(0, 10));
  if (!start) return null;
  const legOf = (rows) => {
    const [a, b] = [atOrBefore(rows, start.date), atOrBefore(rows, end.date)];
    return a && b && daysBetween(a.date, start.date) <= R.legLagDays && daysBetween(b.date, end.date) <= R.legLagDays ? b.value - a.value : null;
  };
  const tgaBn = end.value - start.value;
  const rrpBn = legOf(billions(macroHistory, 'reverseRepo'));
  const reservesBn = legOf(billions(macroHistory, 'reserves'));
  // The build is paid from a tank that fell: 흡수 when reserves fell more, 자리바꿈 when the reverse repo did. A tank that
  // rose paid nothing (TGA, RRP and reserves all up read as 자리바꿈).
  const paidReserves = reservesBn != null && reservesBn < 0 ? -reservesBn : 0, paidRrp = rrpBn != null && rrpBn < 0 ? -rrpBn : 0;
  const kind = tgaBn >= NET_LIQUIDITY_FLAT_BN && rrpBn != null && reservesBn != null && (paidReserves > 0 || paidRrp > 0) ? (paidReserves >= paidRrp ? 'absorb' : 'swap') : null;
  // TGA↑ = RRP↓ + reserves↓ + the rest (the Fed's own assets and other liabilities).
  const otherBn = rrpBn != null && reservesBn != null ? tgaBn + rrpBn + reservesBn : null;
  return { from: start.date, to: end.date, tgaBn, rrpBn, reservesBn, otherBn, kind, label: kind ? TGA_SOURCE_WORDS[kind] : null };
}

/**
 * The funding-plumbing judgement: 안정 / 긴장 / 스트레스 from the SOFR − IORB gauge (확인 불가 without a same-date IORB),
 * the risk-week flag, and each tank's latest dated level. Null when none of the series is published.
 */
export function plumbingRead(macroHistory) {
  const R = PLUMBING_RULES;
  const spreads = sofrIorbSpreads(macroHistory);
  const rrpRows = billions(macroHistory, 'reverseRepo');
  const tga = billions(macroHistory, 'treasuryAccount');
  const reserves = billions(macroHistory, 'reserves');
  const sofr = seriesOf(macroHistory, 'sofr').at(-1) || null;
  if (!spreads.length && !rrpRows.length && !tga.length && !sofr) return null;
  const heldAbove = trailing(spreads, (row) => row.bp > R.tensionAboveBp);
  const heldStress = trailing(spreads, (row) => row.bp >= R.stressAtBp);
  const state = !spreads.length ? 'unknown' : heldStress >= R.heldObservations ? 'stress' : heldAbove >= R.heldObservations ? 'tension' : 'calm';
  const depleted = (row) => row.value <= R.rrpDepletedBn;
  const heldLow = trailing(rrpRows, depleted);
  const buffer = rrpRows.length ? (heldLow >= R.heldObservations ? 'empty' : 'present') : null;
  const [before, last] = tga.slice(-2);
  const tgaWeek = before && last && daysBetween(before.date, last.date) <= R.legLagDays ? { from: before.date, date: last.date, level: last.value, changeBn: last.value - before.value } : null;
  const weekRrp = tgaWeek ? rrpRows.filter((row) => row.date > tgaWeek.from && row.date <= tgaWeek.date) : [];
  // The surge week is weighed by the buffer under it that week: reverse-repo prints at the floor held (two or more, all at
  // it) is 완충 없이 급증 (the risk week), any print above it is a surge the reverse repo cushioned; one floor print alone
  // does not show the buffer held empty.
  const surgeWeek = !!tgaWeek && tgaWeek.changeBn > R.tgaWeekSurgeBn;
  const surge = !surgeWeek || !weekRrp.length ? null : !weekRrp.every(depleted) ? 'cushioned' : weekRrp.length >= R.heldObservations ? 'bare' : null;
  return { state, label: PLUMBING_WORDS[state], spread: spreads.at(-1) || null, recent: spreads.slice(-10), heldAbove, heldStress, sofr,
    rrp: rrpRows.at(-1) || null, buffer, bufferLabel: buffer ? BUFFER_WORDS[buffer] : null, heldLow,
    tga: tga.at(-1) || null, tgaWeek, surge, surgeLabel: surge ? TGA_SURGE_WORDS[surge] : null, riskWeek: surge === 'bare',
    reserves: reserves.at(-1) || null, source: tgaSource(macroHistory) };
}

// The funding calendar (same post: check whether a surge's settlement falls on a quarter-end or a monthly options expiry).
// Quarter-ends are the last calendar day of March, June, September and December; the US monthly expiry is the schedule's
// own third-Friday rule (marketStructureEvents). Coupon settlement dates are not collected, so they are not drawn.
const QUARTER_END_MONTHS = Object.freeze([3, 6, 9, 12]);
const CALENDAR_DAYS = 45;
export function fundingCalendar(nowMs, { days = CALENDAR_DAYS } = {}) {
  if (!Number.isFinite(nowMs)) return [];
  const today = new Date(nowMs).toISOString().slice(0, 10);
  const until = new Date(nowMs + days * DAY_MS).toISOString().slice(0, 10);
  const year = Number(today.slice(0, 4));
  const quarterEnds = [year, year + 1].flatMap((y) => QUARTER_END_MONTHS.map((m) => new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)))
    .filter((date) => date >= today && date <= until).map((date) => ({ id: `quarter-end-${date}`, kind: 'quarter-end', date, label: '분기말' }));
  // One more day than the date window: the window below is whole dates, the schedule's is an instant, and an expiry at
  // 16:00 New York on the last date falls after `nowMs + days` when the call is made earlier in the day.
  const expiries = marketStructureEvents({ nowMs, days: days + 1 }).filter((event) => event.id.startsWith('us-expiry-'))
    .map((event) => ({ id: event.id, kind: 'expiry', date: event.id.slice('us-expiry-'.length), label: event.label }))
    .filter((row) => row.date >= today && row.date <= until);
  return [...quarterEnds, ...expiries].sort((a, b) => a.date.localeCompare(b.date));
}
