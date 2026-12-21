import type { ColumnarHistory, IsoDay } from '@aio/contracts';

export interface ValidSeriesPoint {
  readonly value: number;
  readonly asOf: IsoDay;
  readonly index: number;
}

/**
 * Returns the latest valid (finite, non-null) observation and its true trading date.
 * Never indexes `.at(-1)` blindly (weekend/UTC boundary rows often hold nulls).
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
    if (!date) continue;
    if (through && date > through) continue;
    const val = values[i];
    if (typeof val === 'number' && Number.isFinite(val)) {
      const observed = history.meta[key]?.asOf;
      return { value: val, asOf: observed && observed < date ? observed : date, index: i };
    }
  }
  return null;
}

/** Returns a value `lookback` valid observations before `latestValid`. */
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
    if (!date) continue;
    if (through && date > through) continue;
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
): number | null {
  const cur = latestValid(history, key);
  const prev = previousValid(history, key, lookbackSessions);
  if (!cur || !prev) return null;
  if (mode === 'pct') {
    if (prev.value === 0) return null;
    return ((cur.value - prev.value) / Math.abs(prev.value)) * 100;
  }
  if (mode === 'bp') {
    return (cur.value - prev.value) * 100;
  }
  return cur.value - prev.value;
}

export function extractSeriesTail(
  history: ColumnarHistory | null | undefined,
  key: string,
  count = 20,
): Array<{ readonly date: IsoDay; readonly value: number }> {
  if (!history) return [];
  const values = history.series[key];
  if (!values) return [];
  const out: Array<{ readonly date: IsoDay; readonly value: number }> = [];
  for (let i = values.length - 1; i >= 0 && out.length < count; i -= 1) {
    const date = history.dates[i];
    const val = values[i];
    if (date && typeof val === 'number' && Number.isFinite(val)) {
      out.push({ date, value: val });
    }
  }
  return out.reverse();
}

export function seriesRangePosition(
  history: ColumnarHistory | null | undefined,
  key: string,
  lookback = 252,
): number | null {
  const tail = extractSeriesTail(history, key, lookback);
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
