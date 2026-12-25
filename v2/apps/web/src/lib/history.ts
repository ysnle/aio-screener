import type { ColumnarHistory, IsoDay } from '@aio/contracts';

export interface ValidSeriesPoint {
  readonly value: number;
  readonly asOf: IsoDay;
  readonly index: number;
}

const CRYPTO_KEYS = new Set<string>(['btc', 'eth', 'btcUsd', 'ethUsd']);

function isWeekendIsoDay(date: IsoDay): boolean {
  const dow = new Date(`${date}T12:00:00Z`).getUTCDay();
  return dow === 0 || dow === 6;
}

function isUsableDate(key: string, date: IsoDay, through?: IsoDay): boolean {
  if (through && date > through) return false;
  if (!CRYPTO_KEYS.has(key) && isWeekendIsoDay(date)) return false;
  return true;
}

/**
 * Returns the latest valid (finite, non-null) observation on a real trading weekday.
 * Never indexes `.at(-1)` blindly (weekend/carried-forward rows distort deltas & dates).
 */
export function latestValid(
  history: ColumnarHistory | null | undefined,
  key: string,
  through?: IsoDay,
): ValidSeriesPoint | null {
  if (!history) return null;
  const values = history.series[key];
  if (!values || values.length === 0) return null;
  for (let i = values.length - 1; i >= 0; i -= 1) {
    const date = history.dates[i];
    if (!date || !isUsableDate(key, date, through)) continue;
    const val = values[i];
    if (typeof val === 'number' && Number.isFinite(val)) {
      const observed = history.meta[key]?.asOf;
      return { value: val, asOf: observed && observed < date ? observed : date, index: i };
    }
  }
  return null;
}

/** Returns a value `lookback` valid trading-day observations before `latestValid`. */
export function previousValid(
  history: ColumnarHistory | null | undefined,
  key: string,
  lookback = 1,
  through?: IsoDay,
): ValidSeriesPoint | null {
  if (!history || lookback < 1) return null;
  const values = history.series[key];
  if (!values || values.length === 0) return null;
  let seen = 0;
  for (let i = values.length - 1; i >= 0; i -= 1) {
    const date = history.dates[i];
    if (!date || !isUsableDate(key, date, through)) continue;
    const val = values[i];
    if (typeof val === 'number' && Number.isFinite(val)) {
      if (seen === lookback) {
        return { value: val, asOf: date, index: i };
      }
      seen += 1;
    }
  }
  return null;
}

export function seriesDelta(
  history: ColumnarHistory | null | undefined,
  key: string,
  lookbackSessions: number,
  mode: 'abs' | 'pct' | 'bp' = 'abs',
  through?: IsoDay,
): number | null {
  const cur = latestValid(history, key, through);
  const prev = previousValid(history, key, lookbackSessions, through);
  if (!cur || !prev) return null;
  if (mode === 'pct') {
    if (prev.value === 0) return null;
    return ((cur.value - prev.value) / Math.abs(prev.value)) * 100;
  }
  if (mode === 'bp') {
    const unit = history?.meta[key]?.unit;
    return unit === 'bp' ? cur.value - prev.value : (cur.value - prev.value) * 100;
  }
  return cur.value - prev.value;
}

export function extractSeriesTail(
  history: ColumnarHistory | null | undefined,
  key: string,
  count = 20,
  through?: IsoDay,
): Array<{ readonly date: IsoDay; readonly value: number }> {
  if (!history) return [];
  const values = history.series[key];
  if (!values) return [];
  const out: Array<{ readonly date: IsoDay; readonly value: number }> = [];
  for (let i = values.length - 1; i >= 0 && out.length < count; i -= 1) {
    const date = history.dates[i];
    if (!date || !isUsableDate(key, date, through)) continue;
    const val = values[i];
    if (typeof val === 'number' && Number.isFinite(val)) {
      out.push({ date, value: val });
    }
  }
  return out.reverse();
}

export function seriesRangePosition(
  history: ColumnarHistory | null | undefined,
  key: string,
  lookback = 252,
  through?: IsoDay,
): number | null {
  const tail = extractSeriesTail(history, key, lookback, through);
  if (tail.length < 10) return null;
  let min = Infinity;
  let max = -Infinity;
  for (const pt of tail) {
    if (pt.value < min) min = pt.value;
    if (pt.value > max) max = pt.value;
  }
  const last = tail[tail.length - 1];
  if (!last || max <= min) return null;
  return (last.value - min) / (max - min);
}
