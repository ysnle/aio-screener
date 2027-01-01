import { asIsoDay, type FinancialPeriod } from '@aio/contracts';

export function parseMillions(token: string | undefined): number | null {
  if (!token || token.trim() === '') return null;
  const n = Number(token);
  return Number.isFinite(n) ? n * 1_000_000 : null;
}

export function parseAnnualHistory(
  raw: string | undefined,
  debtBasisRaw: string | undefined,
  debtCurrentRaw: string | undefined,
): FinancialPeriod[] {
  if (!raw) return [];
  const debtBasis =
    debtBasisRaw === 'lease-inclusive'
      ? ('lease-inclusive' as const)
      : debtBasisRaw === 'long-term'
        ? ('long-term' as const)
        : null;
  const debtCurrent =
    debtCurrentRaw === 'excluded'
      ? ('excluded' as const)
      : debtCurrentRaw === 'included'
        ? ('included' as const)
        : null;

  const periods: FinancialPeriod[] = [];
  for (const chunk of raw.split(';')) {
    const parts = chunk.split(':');
    const periodEnd = asIsoDay(parts[0]);
    if (!periodEnd) continue;
    const rawShares = parseMillions(parts[7]);
    const shares = rawShares !== null && rawShares > 0 ? rawShares : null;
    periods.push({
      periodEnd,
      periodType: 'FY',
      fiscalLabel: `FY${periodEnd.slice(0, 4)}`,
      filedAt: null,
      revenue: parseMillions(parts[1]),
      netIncome: parseMillions(parts[2]),
      equity: parseMillions(parts[3]),
      operatingCashFlow: parseMillions(parts[4]),
      capex: parseMillions(parts[5]),
      longTermDebt: parseMillions(parts[6]),
      shares,
      totalAssets: parseMillions(parts[8]),
      rd: parseMillions(parts[9]),
      grossProfit: parseMillions(parts[10]),
      operatingIncome: parseMillions(parts[11]),
      cash: parseMillions(parts[12]),
      shortTermInvestments: parseMillions(parts[13]),
      sbc: parseMillions(parts[14]),
      buybacks: parseMillions(parts[15]),
      dividends: parseMillions(parts[16]),
      debtBasis,
      debtCurrent,
    });
  }
  return periods.sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
}
