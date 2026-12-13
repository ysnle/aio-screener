// The 13F currentness rule; the page renders this verdict instead of computing one.
// 13F is due 45 days after each quarter end; a holding set is stale once the following quarter's deadline has passed.
import { dateInTimezone, nextOpenSessionOnOrAfter } from '../market/session/market-calendar.js';

const DAY_MS = 86400000;

// A deadline on a weekend or holiday rolls to the next business day (Exchange Act Rule 0-3): the market calendar's
// nextOpenSessionOnOrAfter, the walk scripts/lib/13f-discovery.mjs uses too. SEC closes on federal holidays; the
// registered NYSE calendar is used. The two differ by Good Friday (NYSE only), Columbus Day and Veterans Day (federal
// only), none of which can fall on or just after a 13F deadline (May 15, Aug 14, Nov 14, Feb 14/15), so the rolled date
// is the same. Presidents' Day (third Monday of February) is the holiday that moves one: Feb 14, 2026 (Saturday) is due
// Tuesday Feb 17. A year the calendar does not register rolls over weekends only.
function nextBusinessDay(ms) {
  const nominal = new Date(ms).toISOString().slice(0, 10);
  const rolled = nextOpenSessionOnOrAfter(nominal, { market: 'US' });
  return rolled ? Date.parse(`${rolled}T00:00:00Z`) : ms;
}

/** The filing deadline (YYYY-MM-DD) of the 13F after the one for `periodOfReport`; null for a date that does not exist
 *  ('2026-02-31' used to roll into March and pass). */
export function thirteenFNextDueDate(periodOfReport) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(periodOfReport || ''));
  if (!match) return null;
  const [year, month, day] = match.slice(1).map(Number);
  const asked = new Date(Date.UTC(year, month - 1, day));
  if (asked.getUTCFullYear() !== year || asked.getUTCMonth() !== month - 1 || asked.getUTCDate() !== day) return null;
  const nextQuarterEnd = Date.UTC(year, month + 3, 0); // month is 1-based: day 0 of month+3 is the last day of month+2
  return new Date(nextBusinessDay(nextQuarterEnd + 45 * DAY_MS)).toISOString().slice(0, 10);
}

// The deadline is a day on EDGAR's clock (New York): the holdings are stale from the start of the next New York day, not
// from midnight UTC (19:00/20:00 the evening before in New York, while filings for that day were still accepted).
export function thirteenFStale(periodOfReport, now = Date.now()) {
  const due = thirteenFNextDueDate(periodOfReport);
  if (!due) return false;
  const today = dateInTimezone(now, 'America/New_York');
  return Boolean(today) && today > due;
}

/**
 * Whether a manager's holdings are past the next deadline, why, and the submission filed after them. `latestSubmission`
 * is the filer's newest SEC submission (the catalog carries it with the page; the discovery artifact repeats it). A later
 * 13F-NT means another filer reports the holdings (Pershing, Oaktree); no later submission means none has arrived (Scion).
 */
export function thirteenFCurrentness({ quarterEnd, holdingsAccession = null, latestSubmission = null, now = Date.now() } = {}) {
  if (!quarterEnd) return null;
  const later = latestSubmission?.filedAt && latestSubmission.accession !== holdingsAccession && String(latestSubmission.periodOfReport || '') > quarterEnd ? latestSubmission : null;
  const stale = thirteenFStale(quarterEnd, now);
  return { stale, reason: !stale ? null : later?.baseForm === '13F-NT' ? 'NOTICE_FILED' : 'NEXT_FILING_DUE', laterSubmission: later };
}
