// Invariants the code relied on without stating them, checked over a whole finite domain (scripts/lib/property.mjs
// `exhaust`): a pass is a proof over that domain, a failure prints the first counterexample. The first three had a
// counterexample when this file was written; the fix is in the module, the domain stays here.
import { exhaust, report } from '../lib/property.mjs';
import { digitsApart } from '../../src/domain/shared/claim.js';
import { fundingCalendar } from '../../src/domain/macro/funding-plumbing.js';
import { derivePortfolioChecks, SINGLE_CURRENCY_MAX } from '../../src/domain/portfolio/checks.js';
import { RULES } from '../../src/domain/rules/thresholds.js';

const DAY = 86400000;
const iso = (ms) => new Date(ms).toISOString().slice(0, 10);

/** The third Friday of a UTC month (the listed monthly expiry before any holiday shift). */
function thirdFriday(year, monthIndex) {
  const first = new Date(Date.UTC(year, monthIndex, 1)).getUTCDay();
  return iso(Date.UTC(year, monthIndex, 1 + ((5 - first + 7) % 7) + 14));
}

function* calendarInstants() {
  for (let day = Date.parse('2026-01-01T00:00:00Z'); day < Date.parse('2029-01-01T00:00:00Z'); day += DAY) {
    for (const hour of [0, 13, 23]) yield day + hour * 3600000;
  }
}

function* valuesAgainstLines() {
  for (const line of [0, 0.6, 1, 5, 25, 40, 50, 100]) {
    for (const digits of [0, 1, 2]) {
      for (let step = -150; step <= 150; step += 1) {
        if (step === 0) continue;
        yield { value: Number((line + step / 100).toFixed(2)), line, digits };
      }
    }
  }
}

function* currencySplits() {
  for (let usd = 4900; usd <= 5100; usd += 1) yield { usd, krw: 10000 - usd };
}

export default async function run({ fail }) {
  report(fail, [
    // The funding calendar lists every monthly expiry whose date falls in [today, today + 45 days]. It missed 41 of
    // 2,192 instants: the schedule looked two calendar months ahead, and cut an instant window where this one cuts dates.
    exhaust('funding calendar covers every third Friday in its window', calendarInstants(), (nowMs) => {
      const rows = fundingCalendar(nowMs);
      const today = iso(nowMs), until = iso(nowMs + 45 * DAY);
      const from = new Date(nowMs);
      for (let ahead = 0; ahead < 3; ahead += 1) {
        const date = thirdFriday(from.getUTCFullYear() + Math.floor((from.getUTCMonth() + ahead) / 12), (from.getUTCMonth() + ahead) % 12);
        if (date < today || date > until) continue;
        // A third Friday that is a holiday expires on the session before (at most three days back).
        const listed = rows.some((row) => row.kind === 'expiry' && row.date <= date && Date.parse(date) - Date.parse(row.date) <= 3 * DAY);
        // The shifted session may already be yesterday.
        const shiftedOut = iso(Date.parse(date) - DAY) < today && !rows.some((row) => row.kind === 'expiry' && row.date === date) && date === today;
        if (!listed && !shiftedOut) return `no expiry row for ${date} at ${new Date(nowMs).toISOString()}`;
      }
      for (let index = 1; index < rows.length; index += 1) if (rows[index - 1].date > rows[index].date) return 'rows out of date order';
      return rows.every((row) => row.date >= today && row.date <= until) || 'a row outside the window';
    }),
    // A value printed beside a line stays on its own side of it: 0.55 under 0.6 printed "1" at 0 digits.
    exhaust('digitsApart never prints a value on or across its line', valuesAgainstLines(), ({ value, line, digits }) => {
      const places = digitsApart(value, line, digits);
      if (places < digits || places > digits + 2) return `places ${places}`;
      const printed = Number(value.toFixed(places));
      return (value < line ? printed < line : printed > line) || `${value} against ${line} printed ${value.toFixed(places)}`;
    }),
    // The currency card's number and its status read the same side of the 50% line (50.4% printed "50%" with 주의).
    exhaust('currency share text agrees with its status at the line', currencySplits(), ({ usd, krw }) => {
      const surface = { baseCurrency: 'EUR', rows: [{ symbol: 'AAA', value: usd, currency: 'USD' }, { symbol: 'BBB', value: krw, currency: 'KRW' }] };
      const check = derivePortfolioChecks({ surface }).checks.find((row) => row.id === 'single-currency');
      if (!check) return 'no single-currency check';
      const printed = Number(String(check.value).replace(/[^0-9.]/g, ''));
      const line = SINGLE_CURRENCY_MAX * 100;
      const over = check.status !== 'ok';
      if (usd === krw) return !over || 'an even split read as over the line';
      return (over ? printed > line : printed <= line) || `${check.value} with status ${check.status}`;
    }),
    // Every ladder in RULES that code reads by position is strictly ascending, so a band lookup cannot skip a tier.
    exhaust('rule ladders ascend', [
      ['portfolio.holdingPct', RULES.portfolio.holdingPct],
      ['portfolio.sector', [RULES.portfolio.sectorNear, RULES.portfolio.sectorOver]],
      ['fearGreed', [RULES.fearGreed.extremeFearBelow, RULES.fearGreed.fearBelow, RULES.fearGreed.greedAbove, RULES.fearGreed.extremeGreedAbove]],
      ['pricedIn.highPct', [RULES.pricedIn.farFromHighPct, RULES.pricedIn.nearHighPct]]
    ], ([name, ladder]) => ladder.every((value, index) => Number.isFinite(value) && (index === 0 || ladder[index - 1] < value)) || `${name} is not ascending: ${ladder.join(',')}`)
  ]);
}
