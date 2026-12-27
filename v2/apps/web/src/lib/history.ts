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

/**
 * Computes the empirical 1-year percentile (0..100) of the latest valid observation over the
 * trailing 252 trading sessions. Returns null when fewer than 60 valid observations exist.
 */
export function seriesPercentile1Y(
  history: ColumnarHistory | null | undefined,
  key: string,
  through?: IsoDay,
): number | null {
  const tail = extractSeriesTail(history, key, 252, through);
  if (tail.length < 60) return null;
  const latest = tail[tail.length - 1]!.value;
  let le = 0;
  for (const pt of tail) {
    if (pt.value <= latest) le += 1;
  }
  return Math.round((le / tail.length) * 1000) / 10;
}

export interface IndexMaStreak {
  readonly above50: boolean;
  readonly days: number;
  readonly asOf: IsoDay;
}

/** Counts consecutive recent US sessions where SPX closed above or below its 50-day SMA. */
export function computeSpx50Streak(
  history: ColumnarHistory | null | undefined,
  through?: IsoDay,
): IndexMaStreak | null {
  const key = history ? ['spx', 'SPX', '^GSPC', 'spy'].find((k) => Boolean(history.series[k])) : null;
  if (!history || !key) return null;
  const tail = extractSeriesTail(history, key, 260, through);
  if (tail.length < 55) return null;
  const states: Array<{ readonly date: IsoDay; readonly above: boolean }> = [];
  for (let i = 49; i < tail.length; i += 1) {
    let sum = 0;
    for (let k = i - 49; k <= i; k += 1) sum += tail[k]!.value;
    const ma50 = sum / 50;
    states.push({ date: tail[i]!.date, above: tail[i]!.value >= ma50 });
  }
  const latest = states.at(-1);
  if (!latest) return null;
  let days = 0;
  for (let i = states.length - 1; i >= 0; i -= 1) {
    if (states[i]!.above === latest.above) days += 1;
    else break;
  }
  return { above50: latest.above, days, asOf: latest.date };
}

export interface IndexMaPosition {
  readonly id: 'sox' | 'ndx' | 'spx' | 'rut' | 'rsp';
  readonly label: string;
  readonly value: number;
  readonly asOf: IsoDay;
  readonly ret5d: number | null;
  readonly ret20d: number | null;
  readonly vs20: number | null;
  readonly vs50: number | null;
}

export type SemiLeadershipState =
  | 'semi_leading'
  | 'semi_lagging_divergence'
  | 'broad_aligned'
  | 'broad_weak'
  | 'mixed';

export interface SemiLeadershipCheck {
  readonly asOf: IsoDay;
  readonly state: SemiLeadershipState;
  readonly headline: string;
  readonly detail: string;
  readonly spread5dPp: number | null;
  readonly spread20dPp: number | null;
  readonly soxAbove20: boolean | null;
  readonly soxAbove50: boolean | null;
  readonly ndxAbove50: boolean | null;
  readonly indices: readonly IndexMaPosition[];
}

function resolveKey(history: ColumnarHistory, candidates: readonly string[]): string | null {
  return candidates.find((k) => Boolean(history.series[k])) ?? null;
}

function buildIndexPosition(
  history: ColumnarHistory,
  id: IndexMaPosition['id'],
  label: string,
  candidates: readonly string[],
  through?: IsoDay,
): IndexMaPosition | null {
  const key = resolveKey(history, candidates);
  if (!key) return null;
  const tail = extractSeriesTail(history, key, 65, through);
  if (tail.length < 21) return null;
  const last = tail[tail.length - 1]!;
  const p5 = tail.length >= 6 ? tail[tail.length - 6]!.value : null;
  const p20 = tail.length >= 21 ? tail[tail.length - 21]!.value : null;
  const ret5d = p5 && p5 > 0 ? ((last.value - p5) / p5) * 100 : null;
  const ret20d = p20 && p20 > 0 ? ((last.value - p20) / p20) * 100 : null;
  const ma20 =
    tail.length >= 20
      ? tail.slice(-20).reduce((acc, pt) => acc + pt.value, 0) / 20
      : null;
  const ma50 =
    tail.length >= 50
      ? tail.slice(-50).reduce((acc, pt) => acc + pt.value, 0) / 50
      : null;
  return {
    id,
    label,
    value: last.value,
    asOf: last.date,
    ret5d: ret5d !== null ? Math.round(ret5d * 10) / 10 : null,
    ret20d: ret20d !== null ? Math.round(ret20d * 10) / 10 : null,
    vs20: ma20 && ma20 > 0 ? Math.round(((last.value - ma20) / ma20) * 1000) / 10 : null,
    vs50: ma50 && ma50 > 0 ? Math.round(((last.value - ma50) / ma50) * 1000) / 10 : null,
  };
}

/**
 * Deterministic semiconductor (SOX) vs Nasdaq-100 (NDX) leadership & 20D/50D MA recovery order check.
 * Highlights factual leadership divergence without directive orders or invented probability claims.
 */
export function computeSemiLeadershipCheck(
  history: ColumnarHistory | null | undefined,
  through?: IsoDay,
): SemiLeadershipCheck | null {
  if (!history) return null;
  const specs: readonly (readonly [IndexMaPosition['id'], string, readonly string[]])[] = [
    ['sox', '반도체 (SOX)', ['sox', 'SOX', '^SOX']],
    ['ndx', '나스닥 100 (NDX)', ['ndx', 'NDX', '^NDX', 'nasdaq']],
    ['spx', 'S&P 500', ['spx', 'SPX', '^GSPC']],
    ['rut', '러셀 2000', ['rut', 'RUT', '^RUT']],
    ['rsp', '동일가중 (RSP)', ['rsp', 'RSP']],
  ];
  const indices: IndexMaPosition[] = [];
  for (const [id, label, keys] of specs) {
    const pos = buildIndexPosition(history, id, label, keys, through);
    if (pos) indices.push(pos);
  }
  const sox = indices.find((p) => p.id === 'sox');
  const ndx = indices.find((p) => p.id === 'ndx');
  if (!sox || !ndx) return null;

  const spread5dPp =
    sox.ret5d !== null && ndx.ret5d !== null
      ? Math.round((sox.ret5d - ndx.ret5d) * 10) / 10
      : null;
  const spread20dPp =
    sox.ret20d !== null && ndx.ret20d !== null
      ? Math.round((sox.ret20d - ndx.ret20d) * 10) / 10
      : null;
  const soxAbove20 = sox.vs20 !== null ? sox.vs20 >= 0 : null;
  const soxAbove50 = sox.vs50 !== null ? sox.vs50 >= 0 : null;
  const ndxAbove50 = ndx.vs50 !== null ? ndx.vs50 >= 0 : null;

  let state: SemiLeadershipState = 'mixed';
  let headline = '반도체·나스닥 혼조 · 단기 회복 순서 확인 구간';
  let detail =
    '반도체(SOX)와 나스닥 100(NDX)의 단기 이평선 위치가 엇갈려 있어 20·50일선 동반 안착 여부를 함께 확인해야 합니다.';

  if (
    (ndxAbove50 === true && soxAbove50 === false) ||
    (ndxAbove50 === true && spread20dPp !== null && spread20dPp <= -4)
  ) {
    state = 'semi_lagging_divergence';
    headline = '주도주-지수 괴리 주의 · 나스닥 대비 반도체 상대 약세';
    detail =
      '나스닥 100은 50일선 위를 유지하지만 선행 성격이 강한 반도체(SOX)가 50일선 아래이거나 20일 상대수익률이 크게 뒤처져 있습니다. 과거 주요 조정 직전에도 유사한 괴리가 나타난 사례가 있으나 예외 구간도 존재해 거래량·신용 지표와 함께 확인해야 합니다.';
  } else if (soxAbove50 === true && soxAbove20 === true && (spread20dPp === null || spread20dPp >= 1.5)) {
    state = 'semi_leading';
    headline = '반도체(SOX) 선행 회복 · 주도력 우위 유지';
    detail =
      '반도체 지수가 20·50일선 위에 자리 잡고 나스닥 100 대비 상대 강도를 유지하고 있습니다. 지수 반등의 질이 주도 업종 동반으로 뒷받침되는 흐름입니다.';
  } else if (soxAbove50 === true && ndxAbove50 === true) {
    state = 'broad_aligned';
    headline = '반도체·나스닥 50일선 동반 상회';
    detail =
      '반도체와 나스닥 모두 50일 이동평균선 위에서 동조 흐름을 보이고 있습니다. 동일가중(RSP)·중소형(RUT) 확산 여부를 함께 점검하세요.';
  } else if (soxAbove50 === false && ndxAbove50 === false) {
    state = 'broad_weak';
    headline = '반도체·나스닥 모두 50일선 하회 · 회복 순서 관찰';
    detail =
      '주요 지수가 50일선 아래에 머물러 있습니다. 조정 이후에는 반도체·소프트웨어 등 주도군의 20일선 먼저 회복 여부가 반등 신뢰도의 단서가 됩니다.';
  }

  return {
    asOf: sox.asOf >= ndx.asOf ? sox.asOf : ndx.asOf,
    state,
    headline,
    detail,
    spread5dPp,
    spread20dPp,
    soxAbove20,
    soxAbove50,
    ndxAbove50,
    indices,
  };
}
