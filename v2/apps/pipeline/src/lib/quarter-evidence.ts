import { buildWorkingCapitalRead, oneOffQuarters, parseQuarterHistory } from '../../../../../src/domain/fundamental/quarter-read.js';
import { buildTrailingYearRead } from '../../../../../src/domain/fundamental/trailing-year.js';
import { SEC_MARGIN_HOLD_ABOVE_PCT } from '../../../../../src/domain/fundamental/sec-bounds.js';

const margin = (n: number | null) => n != null && n <= SEC_MARGIN_HOLD_ABOVE_PCT ? n : null;

// A derived quarter orders of magnitude larger than every direct observation
// can indicate inconsistent units. Hold the series rather than rescale by guess.
export function inconsistentRevenue(raw?: string) {
  if (!raw) return false;
  const rows = parseQuarterHistory(raw);
  const direct = rows.flatMap(q => !q.derived && q.revenue != null ? [Math.abs(q.revenue)] : []);
  return direct.length >= 3 && rows.some(q => q.derived && q.revenue != null
    && Math.abs(q.revenue) > 100 * Math.max(1_000_000, ...direct));
}

export function quarterEvidence(raw: string | undefined, symbol: string, asOf: string, fiscalEnd?: string | null) {
  const rows = parseQuarterHistory(raw).sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
  const year = buildTrailingYearRead(rows);
  if (!year || year.through > asOf || (fiscalEnd && year.through < fiscalEnd) || year.revenue <= 0 || margin(year.margin) == null) return;
  // Even four plausible individual gaps must span comparable fiscal years.
  const sameSeason = rows.length >= 5 && rows.slice(-4).every((q, index) => {
    const prior = rows.at(index - 8);
    if (!prior) return true;
    const days = (Date.parse(q.periodEnd) - Date.parse(prior.periodEnd)) / 86400000;
    return days >= 350 && days <= 380;
  });
  const wc = sameSeason ? buildWorkingCapitalRead(rows, { symbol }).yoy : null;
  const unusual = oneOffQuarters(rows).filter(q => q.periodEnd >= rows.at(-4)!.periodEnd).map(q => q.periodEnd);
  return {
    through: year.through, revenue: year.revenue, netIncome: year.netIncome, margin: margin(year.margin),
    revenueYoy: sameSeason ? year.revenueYoy : null, priorMargin: sameSeason ? margin(year.priorMargin) : null,
    hasDerived: year.hasDerived, unusual,
    ...(wc?.revenue && (wc.inventory || wc.receivables) ? { workingCapital: {
      inventory: wc.inventory?.pct ?? null, receivables: wc.receivables?.pct ?? null, revenue: wc.revenue.pct,
    } } : {}),
  };
}
