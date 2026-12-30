declare module '*src/domain/fundamental/quarter-read.js' {
  export interface Quarter {
    periodEnd: string; revenue: number | null; netIncome: number | null; derived: boolean;
    inventory?: number | null; receivables?: number | null;
  }
  export function parseQuarterHistory(raw?: string): Quarter[];
  export function oneOffQuarters(rows: Quarter[]): { periodEnd: string }[];
  export function buildWorkingCapitalRead(rows: Quarter[], options: { symbol: string }): {
    yoy?: Record<'inventory' | 'receivables' | 'revenue', { pct: number } | null> | null;
  };
}
declare module '*src/domain/fundamental/trailing-year.js' {
  export function buildTrailingYearRead(rows: { periodEnd: string }[]): {
    through: string; revenue: number; netIncome: number; margin: number | null;
    revenueYoy: number | null; priorMargin: number | null; hasDerived: boolean;
  } | null;
}
declare module '*src/domain/fundamental/sec-bounds.js' {
  export const SEC_MARGIN_HOLD_ABOVE_PCT: number;
}
