import {
  asIsoDay,
  type DailyMoverItem,
  type IsoDay,
  type ScreenReading,
  type ScreenerStockRow,
} from '@aio/contracts';
import { finiteOrNull, nonEmptyStringOrNull, roundTo, toIsoTimestampOrFallback } from './fs-utils';

export interface RawMarketDayForMovers {
  readonly sessions?: { readonly us?: string; readonly kr?: string };
  readonly facts?: readonly Record<string, unknown>[];
}

export interface RawScreenReadingEntry {
  readonly status?: string;
  readonly text?: string;
  readonly basis?: string;
  readonly generatedAt?: string;
  readonly model?: string;
}

/**
 * Reconciles `brief.notableMovers` strictly to `usSession` so daily movers never carry
 * a stale prior-session return (`NVDA +4.36%` from D-1) alongside a newer `screener-core.json`
 * (`NVDA +0.72%` on D). When `market-day.json` lacks same-session `stock-move` facts, falls
 * back to material US movers directly from `screenerRows` for `usSession`.
 */
export function reconcileNotableMovers(params: {
  readonly marketDay: RawMarketDayForMovers | null;
  readonly screenerRows: readonly ScreenerStockRow[];
  readonly usSession: IsoDay;
  readonly limit?: number;
}): DailyMoverItem[] {
  const { marketDay, screenerRows, usSession, limit = 10 } = params;
  const sameSessionBySymbol = new Map<string, ScreenerStockRow>();
  for (const row of screenerRows) {
    if (row.market === 'US' && row.asOf === usSession && row.ret1d !== null) {
      sameSessionBySymbol.set(row.symbol.toUpperCase(), row);
    }
  }

  const dayUsSession = asIsoDay(marketDay?.sessions?.us);
  const fromMarketDay = (marketDay?.facts ?? [])
    .filter((f) => {
      if (f.kind !== 'stock-move') return false;
      const factDate = asIsoDay(f.date);
      if (factDate !== null) return factDate === usSession;
      return dayUsSession === usSession;
    })
    .sort((a, b) => ((b.materiality as number) || 0) - ((a.materiality as number) || 0))
    .slice(0, limit)
    .flatMap((f): DailyMoverItem[] => {
      const sym = Array.isArray(f.subjects) && typeof f.subjects[0] === 'string' ? f.subjects[0].toUpperCase() : null;
      const rawChg = finiteOrNull(f.change);
      if (!sym || rawChg === null) return [];
      const row = sameSessionBySymbol.get(sym);
      const diverged = row !== undefined && row.ret1d !== null && Math.abs(row.ret1d - rawChg) > 0.25;
      const changePct = diverged && row?.ret1d !== null ? roundTo(row.ret1d, 2) : roundTo(rawChg, 2);
      const weekPct =
        diverged && row?.ret1w !== null
          ? roundTo(row.ret1w, 2)
          : finiteOrNull(f.week) !== null
            ? roundTo(f.week as number, 2)
            : row?.ret1w !== null && row?.ret1w !== undefined
              ? roundTo(row.ret1w, 2)
              : null;
      const rvol =
        diverged && row?.rvol20 !== null && row?.rvol20 !== undefined
          ? roundTo(row.rvol20, 2)
          : finiteOrNull(f.rvol) !== null
            ? roundTo(f.rvol as number, 2)
            : row?.rvol20 !== null && row?.rvol20 !== undefined
              ? roundTo(row.rvol20, 2)
              : null;
      const whyArr = Array.isArray(f.why) ? f.why.filter((x): x is string => typeof x === 'string') : [];
      return [
        {
          symbol: sym,
          name: nonEmptyStringOrNull(f.label) ?? row?.name ?? sym,
          changePct,
          weekPct,
          rvol,
          indexBp: !diverged && finiteOrNull(f.indexBp) !== null ? roundTo(f.indexBp as number, 1) : null,
          sector: nonEmptyStringOrNull(f.sector) ?? row?.sector ?? null,
          reasonTag: whyArr[0] ?? (nonEmptyStringOrNull(f.rank) === 'lead' ? '핵심' : null),
        },
      ];
    });

  if (fromMarketDay.length > 0) return fromMarketDay;

  return Array.from(sameSessionBySymbol.values())
    .filter((row) => row.ret1d !== null && row.mcap !== null && row.mcap > 0)
    .sort((a, b) => {
      const scoreA = Math.abs(a.ret1d ?? 0) * Math.log10(Math.max(10, (a.mcap ?? 0) / 1e8));
      const scoreB = Math.abs(b.ret1d ?? 0) * Math.log10(Math.max(10, (b.mcap ?? 0) / 1e8));
      return scoreB - scoreA;
    })
    .slice(0, Math.min(limit, 8))
    .map((row) => ({
      symbol: row.symbol,
      name: row.name,
      changePct: roundTo(row.ret1d!, 2),
      weekPct: row.ret1w !== null ? roundTo(row.ret1w, 2) : null,
      rvol: row.rvol20 !== null && row.rvol20 !== undefined ? roundTo(row.rvol20, 2) : null,
      indexBp: null,
      sector: row.sector,
      reasonTag: Math.abs(row.ret1d!) >= 4 ? '급변동' : '대형주 움직임',
    }));
}

/**
 * Keeps only verified screen readings whose `basis` date is not older than the snapshot's
 * corresponding completed session (`krSession` for `korea`, `usSession` for US screens).
 */
export function filterSessionAlignedScreenReadings(
  rawReadings: Readonly<Record<string, RawScreenReadingEntry>> | undefined,
  params: { readonly usSession: IsoDay; readonly krSession: IsoDay | null },
): Record<string, ScreenReading> | undefined {
  if (!rawReadings) return undefined;
  const out: Record<string, ScreenReading> = {};
  for (const [key, val] of Object.entries(rawReadings)) {
    const text = nonEmptyStringOrNull(val?.text);
    if (!text || val?.status !== 'verified') continue;
    const basis = nonEmptyStringOrNull(val?.basis);
    const basisDay = asIsoDay(basis);
    if (basis !== null && basisDay === null) continue;
    if (basisDay !== null) {
      const requiredSession = key === 'korea' ? params.krSession : params.usSession;
      if (requiredSession !== null && basisDay < requiredSession) continue;
    }
    out[key] = {
      status: 'verified',
      text,
      basis,
      generatedAt: val?.generatedAt ? toIsoTimestampOrFallback(val.generatedAt, new Date().toISOString()) : null,
      model: nonEmptyStringOrNull(val?.model),
    };
  }
  return Object.keys(out).length > 0 ? out : undefined;
}
