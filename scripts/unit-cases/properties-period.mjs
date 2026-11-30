// Properties of the period and as-of rules: two figures are compared only on one fiscal period or one common date, and
// a window back is counted in quarters or sessions, never in rows. Generated fiscal records, quarter series with gaps and
// jitter, and dated series with random gaps and different end dates. Each property also runs on a broken variant that
// reproduces the historical defect; a variant that survives is reported through fail().
import { cartesian, exhaust, forAll, gen, report } from '../lib/property.mjs';
import {
  sameFiscalPeriod, isQuarterSpan, isQuarterGap, isPriorAnnualPeriod, fundamentalPeriodTooOld, FUNDAMENTAL_MAX_PERIOD_AGE_DAYS,
  annualFilingStatus, ANNUAL_FILING_GRACE_DAYS, fiscalYearLabel, fiscalYearShortLabel, secQuarterLabel, quarterLabel
} from '../../src/domain/fundamental/period.js';
import { buildQuarterRead } from '../../src/domain/fundamental/quarter-read.js';
import { trailingQuarters, buildTrailingYearRead } from '../../src/domain/fundamental/trailing-year.js';
import { commonDateSplit, oasDelta20Bp } from '../../src/domain/market/credit/credit-read.js';
import { alignInput } from '../../src/domain/market/session/close-series.js';
import { resolveMarketCalendarSession, countOpenSessionsBetween } from '../../src/domain/market/session/market-calendar.js';

// Real defects found on the current code (name, input, observed, expected); recorded instead of failing.
export const counterexamples = [];

const DAY = 86400000;
const addDays = (date, n) => new Date(Date.parse(`${date}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10);
const daysBetween = (a, b) => (Date.parse(b) - Date.parse(a)) / DAY;
const NY_DATE = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' });
const OPEN = new Map();
const usOpen = (date) => { if (!OPEN.has(date)) OPEN.set(date, resolveMarketCalendarSession({ market: 'US', date }).status === 'open'); return OPEN.get(date); };
const usSessionsAfter = (from, to) => { let n = 0; for (let d = addDays(from, 1); d <= to; d = addDays(d, 1)) if (usOpen(d)) n += 1; return n; };

// Quarter series: about 91 days apart with a few days of jitter (52/53-week years), some quarters missing.
const quarterGen = gen.record({ start: gen.isoDate('2020-03-31', 400), count: gen.int(2, 14), drop: gen.float(0, 0.3), jitter: gen.int(0, 6), seed: gen.int(1, 1e6) });
function buildQuarters({ start, count, drop, jitter, seed }) {
  let x = seed;
  const rand = () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const end = addDays(start, i * 91 + Math.round((rand() * 2 - 1) * jitter));
    if (i > 0 && i < count - 1 && rand() < Math.abs(drop)) continue;
    out.push({ periodEnd: end, revenue: 1000 + i * 37 + Math.round(rand() * 100), netIncome: 50 + i });
  }
  return out;
}

// Variants
// P2632 class: one fiscal period by its end date alone (a 10-K year and its Q4 share the end).
const sameByEndOnly = (a, b) => !!(a?.periodEnd || a?.end) && (a?.periodEnd || a?.end) === (b?.periodEnd || b?.end);
// P2766 class: the year-ago quarter taken four rows back, whatever is missing between.
function quarterReadByRows(quarters) {
  const rows = [...quarters].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
  return { rows: rows.map((q, i) => ({ ...q, revenueYoy: rows[i - 4] ? (q.revenue / rows[i - 4].revenue - 1) * 100 : null })) };
}
// P2453 class: the split read on each series' own last date (mixed as-of dates).
function splitOnOwnLast(macroHistory) {
  const last = (id) => macroHistory.series[id].observations.filter((row) => row[1] != null).slice(-6);
  const real = last('realYield10'), bei = last('breakeven10');
  if (real.length < 6 || bei.length < 6) return null;
  return { date: real[5][0], from: real[0][0], real5: real[5][1] - real[0][1], breakeven5: bei[5][1] - bei[0][1] };
}

export default async function run({ fail }) {
  const results = [];

  // 1. sameFiscalPeriod (P2632/P1782): reflexive on a record with a parsable end, symmetric everywhere, and never true
  // for two records whose explicit starts differ (a fiscal year and its fourth quarter end on the same day).
  // Narrowed by contract: a record without a start matches any record with the same end (period.js:16 `!leftStart ||
  // !rightStart`), so the relation is not transitive and a start-less fact can join a quarter and a year.
  const records = cartesian({ key: ['periodEnd', 'end'], end: ['2026-06-30', '2026-06-30T00:00:00Z', '2025-06-30', '', null, 'garbage'], start: [undefined, '2026-04-01', '2025-07-01', ''] })
    .map(({ key, end, start }) => ({ [key]: end, ...(start === undefined ? {} : { [key === 'end' ? 'start' : 'periodStart']: start }) }));
  const pairs = records.flatMap((a) => records.map((b) => ({ a, b })));
  const sameProp = (same) => ({ a, b }) => {
    const endA = a.periodEnd ?? a.end;
    if (a === b && endA && Number.isFinite(Date.parse(endA)) && !same(a, a)) return 'not reflexive';
    if (same(a, b) !== same(b, a)) return 'not symmetric';
    const startA = a.periodStart ?? a.start, startB = b.periodStart ?? b.start;
    if (startA && startB && startA !== startB && same(a, b)) return `different starts ${startA} / ${startB} joined`;
    if (same(a, b) && (a.periodEnd ?? a.end) !== (b.periodEnd ?? b.end)) return 'different ends joined';
    return true;
  };
  results.push(exhaust('same fiscal period is reflexive, symmetric, start-aware', pairs, sameProp(sameFiscalPeriod)));

  // 2. A quarter span is never an annual span (P2632): no duration is both, and isQuarterGap holds every quarter span.
  const spanDays = Array.from({ length: 801 }, (_, d) => d);
  const spanProp = (quarterSpan) => (days) => {
    const annual = isPriorAnnualPeriod({ periodEnd: addDays('2026-01-01', days) }, { periodEnd: '2026-01-01' });
    if (quarterSpan(days) && annual) return `${days} days is both a quarter and a year`;
    return !quarterSpan(days) || isQuarterGap(days) || `${days}-day quarter is not a quarter gap`;
  };
  results.push(exhaust('quarter span is never annual', spanDays, spanProp(isQuarterSpan)));

  // 3. isPriorAnnualPeriod (P2453): irreflexive and antisymmetric — a period is never its own prior year, and of two
  // periods at most one is the other's prior year.
  const annualGen = gen.record({ a: gen.isoDate('2024-06-30', 900), b: gen.isoDate('2024-06-30', 900), keyA: gen.pick(['periodEnd', 'end']), keyB: gen.pick(['periodEnd', 'end']) });
  const annualProp = (prior) => ({ a, b, keyA, keyB }) => {
    const x = { [keyA]: a }, y = { [keyB]: b };
    if (prior(x, x)) return `${a} is its own prior year`;
    if (prior(x, y) && prior(y, x)) return `${a} and ${b} are each other's prior year`;
    return !prior(x, y) || (daysBetween(b, a) >= 300 && daysBetween(b, a) <= 400) || `${b} called the prior year of ${a}`;
  };
  results.push(forAll('prior annual period is irreflexive and antisymmetric', annualGen, annualProp(isPriorAnnualPeriod), { runs: 1500 }));

  // 4. fundamentalPeriodTooOld (P1652): monotone in the session (once too old, every later session too), on the
  // 456-day line exactly, and an unreadable date never ages a period.
  const ageGen = gen.record({ end: gen.isoDate('2025-06-30', 500), age: gen.int(-30, 900), more: gen.int(0, 400), bad: gen.pick([null, '', 'x', undefined]) });
  const ageProp = (tooOld) => ({ end, age, more, bad }) => {
    const session = addDays(end, age);
    if (tooOld(end, session) !== (age > FUNDAMENTAL_MAX_PERIOD_AGE_DAYS)) return `age ${age} days graded ${tooOld(end, session)}`;
    if (tooOld(end, session) && !tooOld(end, addDays(session, more))) return 'a later session made it current again';
    return (!tooOld(bad, session) && !tooOld(end, bad)) || 'a missing date aged the period';
  };
  results.push(forAll('fundamental period age is monotone on its line', ageGen, ageProp(fundamentalPeriodTooOld), { runs: 1500 }));

  // 5. annualFilingStatus: due exactly one year plus the 90-day grace after the end; overdue is monotone in asOf.
  results.push(forAll('annual filing due date and monotone overdue', gen.record({ end: gen.isoDate('2025-06-30', 700), a: gen.int(0, 900), b: gen.int(0, 900) }), ({ end, a, b }) => {
    const [y, m, d] = end.split('-').map(Number);
    const due = new Date(Date.UTC(y + 1, m - 1, d) + ANNUAL_FILING_GRACE_DAYS * DAY).toISOString().slice(0, 10);
    const early = annualFilingStatus(end, addDays(end, Math.min(a, b))), late = annualFilingStatus(end, addDays(end, Math.max(a, b)));
    if (early.nextDueBy !== due) return `due ${early.nextDueBy} vs ${due}`;
    return !early.overdue || late.overdue || 'overdue went away later';
  }, { runs: 800 }));

  // 6. The fiscal-year label names the end's own year, or the year before only for an end in the first week of January
  // (52/53-week years); the short label is the same year.
  results.push(exhaust('fiscal year label', Array.from({ length: 800 }, (_, i) => addDays('2025-01-01', i)), (end) => {
    const [y, m, d] = end.split('-').map(Number);
    const want = `FY${m === 1 && d <= 7 ? y - 1 : y}`;
    return (fiscalYearLabel(end) === want && fiscalYearShortLabel(end) === `FY${want.slice(-2)}`) || `${end}: ${fiscalYearLabel(end)} / ${fiscalYearShortLabel(end)}`;
  }));

  // 7. secQuarterLabel (P2778): the label of the SEC quarter nearest the month's end within 45 days, else null —
  // never a quarter further away, never the source month echoed without a quarter behind it.
  const labelGen = gen.record({ q: quarterGen, monthShift: gen.int(-8, 8) });
  const labelProp = (label) => ({ q, monthShift }) => {
    const quarters = buildQuarters(q);
    const ref = quarters[Math.floor(quarters.length / 2)].periodEnd;
    const [y, m] = ref.split('-').map(Number);
    const anchorMs = Date.UTC(y, m - 1 + monthShift, 1);
    const month = new Date(anchorMs).toISOString().slice(0, 7);
    const monthEnd = Date.UTC(+month.slice(0, 4), +month.slice(5, 7), 0);
    const ranked = quarters.map((row) => ({ row, gap: Math.abs(Date.parse(`${row.periodEnd}T00:00:00Z`) - monthEnd) / DAY })).filter((c) => c.gap <= 45).sort((a, b) => a.gap - b.gap);
    const got = label(month, quarters);
    if (!ranked.length) return got === null || `${month} labelled ${got} with no quarter within 45 days`;
    return got === quarterLabel(ranked[0].row.periodEnd) || ranked.some((c) => c.gap === ranked[0].gap && quarterLabel(c.row.periodEnd) === got) || `${month}: ${got} vs nearest ${ranked[0].row.periodEnd}`;
  };
  results.push(forAll('consensus month maps to the nearest SEC quarter', labelGen, labelProp(secQuarterLabel), { runs: 800 }));

  // 8. buildQuarterRead (P2766): a quarter's year-over-year change is against a quarter about a year earlier
  // (365 +- 20 days), never four rows back across a missing quarter, and is absent when no such quarter exists.
  const yoyProp = (read) => (input) => {
    const quarters = buildQuarters(input);
    const out = read(quarters);
    for (const row of out.rows || []) {
      const base = out.rows.find((other) => Math.abs(daysBetween(other.periodEnd, row.periodEnd) - 365) <= 20);
      if (!base) { if (row.revenueYoy != null) return `${row.periodEnd} has a yoy without a year-ago quarter`; continue; }
      const want = (row.revenue / base.revenue - 1) * 100;
      if (row.revenueYoy == null || Math.abs(row.revenueYoy - want) > 1e-9) return `${row.periodEnd} yoy ${row.revenueYoy} vs ${want} against ${base.periodEnd}`;
    }
    return true;
  };
  results.push(forAll('quarter yoy compares the year-ago quarter', quarterGen, yoyProp(buildQuarterRead), { runs: 800 }));

  // 9. trailingQuarters / buildTrailingYearRead (P2766/P2632): the trailing four are the latest four, consecutive
  // (quarter gaps), else null; the prior span is the four directly before them, consecutive too.
  const ttmProp = (trailing) => (input) => {
    const quarters = buildQuarters(input);
    const span = trailing(quarters, 4);
    const sorted = [...quarters].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
    const last4 = sorted.slice(-4);
    const consecutive = (rows) => rows.length >= 2 && rows.every((q, i) => i === 0 || isQuarterGap(daysBetween(rows[i - 1].periodEnd, q.periodEnd)));
    if (!span) return !(last4.length === 4 && consecutive(last4)) || 'consecutive latest four refused';
    if (span.length !== 4 || span.at(-1).periodEnd !== sorted.at(-1).periodEnd) return 'not the latest four';
    if (!consecutive(span)) return `non-consecutive span ${span.map((q) => q.periodEnd).join(',')}`;
    const read = buildTrailingYearRead(quarters);
    if (read?.revenueYoy != null) {
      const prior = sorted.slice(-8, -4);
      if (prior.length !== 4 || !consecutive(sorted.slice(-8))) return 'prior span not the four directly before';
    }
    return true;
  };
  results.push(forAll('trailing four quarters are the latest consecutive four', quarterGen, ttmProp(trailingQuarters), { runs: 800 }));

  // 10. commonDateSplit (P2453/P2778): the real-yield and breakeven changes are read on one common date and one common
  // base date (both series observed on each, through `through`), never each series on its own last date.
  const splitGen = gen.record({ start: gen.isoDate('2026-03-02', 200), length: gen.int(3, 40), gapReal: gen.float(0, 0.3), gapBei: gen.float(0, 0.3), endReal: gen.int(0, 3), endBei: gen.int(0, 3), cut: gen.int(0, 6), seed: gen.int(1, 1e6) });
  const buildSplit = ({ start, length, gapReal, gapBei, endReal, endBei, seed }) => {
    let x = seed;
    const rand = () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
    const real = [], bei = [];
    for (let i = 0; i < length; i += 1) {
      const date = addDays(start, i);
      if (i < length - endReal && rand() >= Math.abs(gapReal)) real.push([date, 1.5 + i * 0.01 + rand() * 0.02]);
      if (i < length - endBei && rand() >= Math.abs(gapBei)) bei.push([date, rand() < 0.05 ? null : 2.2 + i * 0.005]);
    }
    return { series: { realYield10: { observations: real }, breakeven10: { observations: bei } } };
  };
  const splitProp = (split) => (input) => {
    const macroHistory = buildSplit(input);
    const through = addDays(input.start, input.length - 1 - input.cut);
    const real = new Map(macroHistory.series.realYield10.observations), bei = new Map(macroHistory.series.breakeven10.observations);
    const common = [...real.keys()].filter((d) => bei.get(d) != null && d <= through).sort();
    const got = split === commonDateSplit ? split(macroHistory, through) : split(macroHistory, through);
    if (common.length < 6) return got === null || `split on ${got?.date} with ${common.length} common dates`;
    if (!got) return 'refused with six common dates';
    if (got.date !== common.at(-1) || got.from !== common.at(-6)) return `dates ${got.from}..${got.date} vs common ${common.at(-6)}..${common.at(-1)}`;
    const want = { real5: real.get(got.date) - real.get(got.from), breakeven5: bei.get(got.date) - bei.get(got.from) };
    return (Math.abs(got.real5 - want.real5) < 1e-12 && Math.abs(got.breakeven5 - want.breakeven5) < 1e-12) || 'values not from the reported dates';
  };
  results.push(forAll('real and breakeven split on one common date', splitGen, splitProp(commonDateSplit), { runs: 1000 }));

  // 11. alignInput (P2778/P1782): an observation is dated by its New York session day (a date-only value as written),
  // its lag is the number of US sessions after it through the basis, 'aligned' only at lag 0, 'ahead' after the basis.
  const alignGen = gen.record({ basis: gen.isoDate('2026-06-15', 450), back: gen.int(-3, 15), hour: gen.int(0, 23), form: gen.pick(['date', 'utc', 'offset']) });
  const alignProp = (align) => ({ basis, back, hour, form }) => {
    const d = addDays(basis, -back);
    const stamp = form === 'date' ? d : form === 'utc' ? `${d}T${String(hour).padStart(2, '0')}:30:00Z` : `${d}T${String(hour).padStart(2, '0')}:30:00+09:00`;
    const day = form === 'date' ? d : NY_DATE.format(new Date(Date.parse(stamp)));
    const got = align(stamp, basis);
    if (got.date !== day) return `${stamp} dated ${got.date} vs New York ${day}`;
    if (day > basis) return got.status === 'ahead' || `${day} after ${basis} is ${got.status}`;
    const lag = usSessionsAfter(day, basis);
    const want = lag === 0 ? 'aligned' : lag <= 2 ? 'lagged' : 'stale';
    return (got.lag === lag && got.status === want) || `${day} vs ${basis}: ${got.status}/${got.lag} vs ${want}/${lag}`;
  };
  results.push(forAll('alignment counts US sessions on the New York day', alignGen, alignProp(alignInput), { runs: 1500 }));

  // 12. oasDelta20Bp (P2778/P2784): the 20-session spread change runs from a session at least 20 and at most 23 sessions
  // before the last observation (the sessionPointBack slack), counted on the calendar, never 20 rows back; holiday
  // and weekend rows never count as observations.
  const oasGen = gen.record({ start: gen.isoDate('2026-03-02', 250), length: gen.int(25, 70), gap: gen.float(0, 0.25), seed: gen.int(1, 1e6) });
  const buildOas = ({ start, length, gap, seed }) => {
    let x = seed;
    const rand = () => { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; };
    const rows = [];
    for (let i = 0; i < length; i += 1) {
      const date = addDays(start, i);
      if (i === length - 1 || rand() >= Math.abs(gap)) rows.push([date, 3 + i * 0.01]);
    }
    return { series: { hyOas: { observations: rows } } };
  };
  const oasProp = (delta) => (input) => {
    const macro = buildOas(input);
    const got = delta(macro);
    const sessions = macro.series.hyOas.observations.filter(([d]) => usOpen(d));
    if (!got) return true;
    if (!usOpen(got.date) || !usOpen(got.from)) return `read on a non-session ${got.from}..${got.date}`;
    if (got.date !== sessions.at(-1)[0]) return `ends ${got.date}, last session observation ${sessions.at(-1)[0]}`;
    const n = countOpenSessionsBetween(got.from, got.date, 'US');
    return (n >= 20 && n <= 23) || `${got.from}..${got.date} spans ${n} sessions`;
  };
  results.push(forAll('20-session spread change spans 20 sessions', oasGen, oasProp(oasDelta20Bp), { runs: 600 }));

  // ---- variants ----
  const variants = [
    ['same period by end date only', () => exhaust('v', pairs, sameProp(sameByEndOnly))],
    ['quarter span up to 400 days', () => exhaust('v', spanDays, spanProp((d) => d >= 77 && d <= 400))],
    ['prior annual by absolute distance', () => forAll('v', annualGen, annualProp((c, p) => { const days = Math.abs(daysBetween(p.periodEnd || p.end, c.periodEnd || c.end)); return days >= 300 && days <= 400; }), { runs: 1500 })],
    ['fundamental age by 365 days', () => forAll('v', ageGen, ageProp((end, session) => !!end && !!session && daysBetween(end, session) > 365), { runs: 1500 })],
    ['nearest SEC quarter by the same month string', () => forAll('v', labelGen, labelProp((month, quarters) => (quarters.some((q) => q.periodEnd.slice(0, 7) === month) ? month : null)), { runs: 800 })],
    ['year-ago quarter four rows back', () => forAll('v', quarterGen, yoyProp(quarterReadByRows), { runs: 800 })],
    ['trailing four without the gap check', () => forAll('v', quarterGen, ttmProp((quarters, count) => [...quarters].sort((a, b) => a.periodEnd.localeCompare(b.periodEnd)).slice(-count)), { runs: 800 })],
    ['split on each series own last date', () => forAll('v', splitGen, splitProp(splitOnOwnLast), { runs: 1000 })],
    ['alignment by UTC date', () => forAll('v', alignGen, alignProp((stamp, basis) => { const day = String(stamp).slice(0, 10); if (day > basis) return { status: 'ahead', date: day, lag: 0 }; const lag = usSessionsAfter(day, basis); return { status: lag === 0 ? 'aligned' : lag <= 2 ? 'lagged' : 'stale', date: day, lag }; }), { runs: 1500 })],
    ['20 rows back (holiday rows included)', () => forAll('v', oasGen, oasProp((macro) => { const rows = macro.series.hyOas.observations; return rows.length > 20 ? { date: rows.at(-1)[0], from: rows.at(-21)[0] } : null; }), { runs: 600 })]
  ];
  for (const [label, check] of variants) if (!check()) fail(`variant "${label}" not caught`);

  report(fail, results);
}
