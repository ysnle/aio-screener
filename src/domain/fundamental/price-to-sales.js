// PSR (owner 2026-12-01): a loss-making company has no PER, so price against the last four filed quarters' revenue is its
// valuation reading. The cap is the one the 종목 시총 line prints (quotedMarketCap, the single owner of that choice) and the
// revenue is the 재무 한눈에 four-quarter sum (trailing-year.js), so the three can never disagree. Nothing is annualised:
// fewer than four consecutive quarters, a non-USD listing or no cap gives null.
import { readRowNumber } from '../../data/contracts/screener.js';
import { buildTrailingYearRead } from './trailing-year.js';
import { multipleText, PE_MEANINGFUL_MAX } from './consensus-read.js';
import { unfiledReportMark, ymd, UNFILED_REPORT_DAYS } from '../entity/company-overview.js';

const DAY_MS = 86400000;
// A quarter run that ended this long ago is from an issuer that stopped filing quarters (a 20-F switch, a deregistration):
// two quarters plus the slowest 10-K lag, so a normal filer's previous run is never dropped while its next filing is due.
export const PS_REVENUE_MAX_AGE_DAYS = 2 * UNFILED_REPORT_DAYS + 16;
// Above this the revenue is too small for the multiple to read as a valuation (pre-revenue biotech); PER uses the same 200.
export const PS_MEANINGFUL_MAX = 200;

/**
 * The cap the 시총 line prints, with its basis and date: a displayable live quote cap (dated by its quote time), else the
 * reference cap (SEC cover shares × the factor session's valuation close, dated by that session). USD rows only: a KRW
 * listing has no share-count source. Returns { billions, basis: 'live'|'reference', date } or null.
 */
export function quotedMarketCap(row) {
  if (!row || String(row.currency || 'USD').toUpperCase() !== 'USD') return null;
  const live = readRowNumber(row, 'mcap', 'display');
  if (live != null && live > 0) return { billions: live, basis: 'live', date: row._mcapObservedAt || null };
  const reference = Number(row.referenceMarketCap?.billions);
  return reference > 0 ? { billions: reference, basis: 'reference', date: row.factorSessionDate || null } : null;
}

/**
 * { ps, cap, revenueTtm: { usd, through, quarters: 4 }, unfiled } or null. `quarters` is the parsed SEC quarter series
 * (quarter-read.js parseQuarterHistory, USD); `reportDay` the latest earnings report's day (stock-report-tie.js
 * latestReportDay): a report after the last filed quarter carries 재무 한눈에's "M/D 발표 분기 미반영" mark.
 */
export function priceToSalesView(row, quarters, { reportDay = null, nowMs = Date.now() } = {}) {
  const cap = quotedMarketCap(row);
  if (!cap) return null;
  const read = buildTrailingYearRead(Array.isArray(quarters) ? quarters : []);
  if (!read || !(read.revenue > 0)) return null;
  if (Number.isFinite(nowMs) && nowMs - Date.parse(read.through) > PS_REVENUE_MAX_AGE_DAYS * DAY_MS) return null;
  return {
    ps: cap.billions * 1e9 / read.revenue,
    cap,
    revenueTtm: { usd: read.revenue, through: read.through, quarters: 4 },
    unfiled: unfiledReportMark(reportDay, read.through) || null
  };
}

/**
 * Round 8 (owner): whether PSR is the 종목 head's multiple — only when no trailing PER can be printed there: a loss (no
 * positive PER) or every trailing PER above PE_MEANINGFUL_MAX. 재무 한눈에, the peer table and the chat keep PSR for every
 * company; this predicate decides the head and what the chat leads with.
 * @param {Array<number|null>} trailingPes the trailing PERs the line would print (adjusted, filed TTM or fiscal-year)
 */
export const psrLeadsHead = (trailingPes = []) => !(Array.isArray(trailingPes) ? trailingPes : [trailingPes])
  .some((pe) => Number.isFinite(pe) && pe > 0 && pe <= PE_MEANINGFUL_MAX);

/** The multiple alone ("12.3배"), for tables that name the basis in their caption. */
export const psMultipleText = (ps) => multipleText(ps, { max: PS_MEANINGFUL_MAX, what: '매출' });

/** "PSR 12.3배(최근 4개 분기 매출, 2026.7.31까지)" with the unfiled mark when there is one; '' without a view. */
export function priceToSalesText(view) {
  if (!view) return '';
  return `PSR ${psMultipleText(view.ps)}(최근 4개 분기 매출, ${ymd(view.revenueTtm.through)}까지${view.unfiled ? `, ${view.unfiled}` : ''})`;
}
