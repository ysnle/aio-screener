import type { ColumnarHistory, IsoDay } from '@aio/contracts';

export interface CorrelationAssetDef {
  readonly id: string;
  readonly keys: readonly string[];
  readonly label: string;
  readonly shortLabel: string;
  readonly mode: 'pct' | 'diff';
}

export const CORRELATION_ASSETS: readonly CorrelationAssetDef[] = [
  { id: 'spx', keys: ['spx', 'SPX', '^GSPC'], label: 'S&P 500', shortLabel: 'S&P', mode: 'pct' },
  { id: 'sox', keys: ['sox', 'SOX', '^SOX'], label: '반도체(SOX)', shortLabel: '반도체', mode: 'pct' },
  { id: 'tlt', keys: ['tlt', 'TLT'], label: '미국채(TLT)', shortLabel: '미국채', mode: 'pct' },
  { id: 'dgs10', keys: ['dgs10', 'us10y', 'tnx'], label: '미 10Y 금리', shortLabel: '10Y금리', mode: 'diff' },
  { id: 'dxy', keys: ['dxy', 'DXY'], label: '달러(DXY)', shortLabel: '달러', mode: 'pct' },
  { id: 'wti', keys: ['wti', 'WTI'], label: 'WTI 유가', shortLabel: '유가', mode: 'pct' },
  { id: 'kospi', keys: ['kospi', 'KOSPI', '^KS11'], label: '코스피', shortLabel: '코스피', mode: 'pct' },
  { id: 'usdkrw', keys: ['usdkrw', 'USDKRW'], label: '원/달러', shortLabel: '원/달러', mode: 'pct' },
];

export interface CorrelationCell {
  readonly rowId: string;
  readonly colId: string;
  readonly r60: number | null;
  readonly r252: number | null;
  readonly n60: number;
  readonly n252: number;
  readonly delta: number | null;
  readonly isShift: boolean;
}

export interface CorrelationShiftHighlight {
  readonly rowId: string;
  readonly colId: string;
  readonly rowLabel: string;
  readonly colLabel: string;
  readonly r60: number;
  readonly r252: number;
  readonly delta: number;
  readonly n60: number;
  readonly n252: number;
  readonly reading: string;
}

export interface RollingCorrelationPoint {
  readonly date: IsoDay;
  readonly value: number;
}

export interface LaggedTransmissionItem {
  readonly id: string;
  readonly usId: string;
  readonly krId: string;
  readonly usLabel: string;
  readonly krLabel: string;
  readonly r60: number | null;
  readonly r252: number | null;
  readonly delta: number | null;
  readonly n60: number;
  readonly n252: number;
  readonly isShift: boolean;
}

export interface CrossAssetCorrelationMatrixData {
  readonly asOf: IsoDay;
  readonly assets: readonly CorrelationAssetDef[];
  readonly cells: readonly (readonly CorrelationCell[])[];
  readonly topShifts: readonly CorrelationShiftHighlight[];
  readonly usToKrTransmission: readonly LaggedTransmissionItem[];
}

function isWeekday(date: IsoDay): boolean {
  const dow = new Date(`${date}T12:00:00Z`).getUTCDay();
  return dow !== 0 && dow !== 6;
}

/** Extracts raw valid weekday levels from the first key containing >= 2 usable observations <= through. */
function buildLevelMap(
  history: ColumnarHistory,
  asset: CorrelationAssetDef,
  through: IsoDay,
): Map<IsoDay, number> {
  for (const k of asset.keys) {
    const series = history.series[k];
    if (!series || series.length === 0) continue;
    const out = new Map<IsoDay, number>();
    for (let i = 0; i < history.dates.length; i += 1) {
      const d = history.dates[i];
      if (!d || d > through || !isWeekday(d)) continue;
      const v = series[i];
      if (typeof v === 'number' && Number.isFinite(v)) out.set(d, v);
    }
    if (out.size >= 2) return out;
  }
  return new Map<IsoDay, number>();
}

/** Computes exact same-interval returns across dates where BOTH assets have valid levels. */
function buildAlignedIntervalReturns(
  mapA: ReadonlyMap<IsoDay, number>,
  modeA: 'pct' | 'diff',
  mapB: ReadonlyMap<IsoDay, number>,
  modeB: 'pct' | 'diff',
): { readonly dates: IsoDay[]; readonly xs: number[]; readonly ys: number[] } {
  const commonDates: IsoDay[] = [];
  for (const d of mapA.keys()) {
    if (mapB.has(d)) commonDates.push(d);
  }
  commonDates.sort((x, y) => x.localeCompare(y));
  const dates: IsoDay[] = [];
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 1; i < commonDates.length; i += 1) {
    const prevD = commonDates[i - 1]!;
    const curD = commonDates[i]!;
    const a0 = mapA.get(prevD)!;
    const a1 = mapA.get(curD)!;
    const b0 = mapB.get(prevD)!;
    const b1 = mapB.get(curD)!;
    const retA = modeA === 'diff' ? a1 - a0 : a0 > 0 ? (a1 - a0) / a0 : null;
    const retB = modeB === 'diff' ? b1 - b0 : b0 > 0 ? (b1 - b0) / b0 : null;
    if (retA !== null && retB !== null && Number.isFinite(retA) && Number.isFinite(retB)) {
      dates.push(curD);
      xs.push(retA);
      ys.push(retB);
    }
  }
  return { dates, xs, ys };
}

function buildSingleAssetReturns(
  map: ReadonlyMap<IsoDay, number>,
  mode: 'pct' | 'diff',
): Array<{ readonly date: IsoDay; readonly ret: number }> {
  const dates = Array.from(map.keys()).sort((a, b) => a.localeCompare(b));
  const out: Array<{ readonly date: IsoDay; readonly ret: number }> = [];
  for (let i = 1; i < dates.length; i += 1) {
    const prev = map.get(dates[i - 1]!)!;
    const cur = map.get(dates[i]!)!;
    const ret = mode === 'diff' ? cur - prev : prev > 0 ? (cur - prev) / prev : null;
    if (ret !== null && Number.isFinite(ret)) out.push({ date: dates[i]!, ret });
  }
  return out;
}

const DAY_MS = 86_400_000;

function buildLaggedPairs(
  usLevels: ReadonlyMap<IsoDay, number>,
  usMode: 'pct' | 'diff',
  krLevels: ReadonlyMap<IsoDay, number>,
  krMode: 'pct' | 'diff',
): { readonly dates: IsoDay[]; readonly xs: number[]; readonly ys: number[] } {
  const usRets = buildSingleAssetReturns(usLevels, usMode);
  const krRets = buildSingleAssetReturns(krLevels, krMode);
  const dates: IsoDay[] = [];
  const xs: number[] = [];
  const ys: number[] = [];
  let krIdx = 0;
  for (let u = 0; u < usRets.length; u += 1) {
    const uItem = usRets[u]!;
    const uMs = Date.parse(`${uItem.date}T12:00:00Z`);
    while (krIdx < krRets.length && krRets[krIdx]!.date <= uItem.date) {
      krIdx += 1;
    }
    if (krIdx >= krRets.length) break;
    const kItem = krRets[krIdx]!;
    const gapDays = (Date.parse(`${kItem.date}T12:00:00Z`) - uMs) / DAY_MS;
    const nextUsDate = usRets[u + 1]?.date;
    if (gapDays >= 1 && gapDays <= 5 && (!nextUsDate || nextUsDate >= kItem.date)) {
      dates.push(kItem.date);
      xs.push(uItem.ret);
      ys.push(kItem.ret);
    }
  }
  return { dates, xs, ys };
}

/**
 * Pairs each US session return `T_us` with the immediately following Korean session return `T_kr > T_us`
 * (within 1..5 calendar days so long holiday gaps never cross-pair), measuring overnight US -> KR transmission.
 */
function computeUsToKrTransmission(
  levelMapById: ReadonlyMap<string, ReadonlyMap<IsoDay, number>>,
  modeById: ReadonlyMap<string, 'pct' | 'diff'>,
): LaggedTransmissionItem[] {
  const pairs: readonly {
    readonly id: string;
    readonly usId: string;
    readonly usLabel: string;
    readonly krId: string;
    readonly krLabel: string;
  }[] = [
    { id: 'spx-kospi', usId: 'spx', usLabel: 'S&P 500 (전일)', krId: 'kospi', krLabel: '코스피 (익일)' },
    { id: 'sox-kospi', usId: 'sox', usLabel: '반도체 SOX (전일)', krId: 'kospi', krLabel: '코스피 (익일)' },
    { id: 'sox-usdkrw', usId: 'sox', usLabel: '반도체 SOX (전일)', krId: 'usdkrw', krLabel: '원/달러 (익일)' },
    { id: 'dgs10-usdkrw', usId: 'dgs10', usLabel: '미 10Y 금리 (전일)', krId: 'usdkrw', krLabel: '원/달러 (익일)' },
  ];

  const out: LaggedTransmissionItem[] = [];
  for (const p of pairs) {
    const usLevels = levelMapById.get(p.usId);
    const krLevels = levelMapById.get(p.krId);
    if (!usLevels || !krLevels) continue;
    const { xs, ys } = buildLaggedPairs(
      usLevels,
      modeById.get(p.usId) ?? 'pct',
      krLevels,
      modeById.get(p.krId) ?? 'pct',
    );

    const tail60X = xs.slice(-60);
    const tail60Y = ys.slice(-60);
    const tail252X = xs.slice(-252);
    const tail252Y = ys.slice(-252);
    const r60 = tail60X.length >= 30 ? pearson(tail60X, tail60Y) : null;
    const r252 = tail252X.length >= 90 ? pearson(tail252X, tail252Y) : null;
    const delta = r60 !== null && r252 !== null ? Math.round((r60 - r252) * 100) / 100 : null;
    out.push({
      id: p.id,
      usId: p.usId,
      krId: p.krId,
      usLabel: p.usLabel,
      krLabel: p.krLabel,
      r60,
      r252,
      delta,
      n60: tail60X.length,
      n252: tail252X.length,
      isShift: delta !== null && Math.abs(delta) >= 0.25,
    });
  }
  return out;
}

/**
 * Computes trailing rolling Pearson correlation series for 1-session lagged US(T-1) -> KR(T) pairs.
 */
export function computeLaggedRollingCorrelationSeries(
  history: ColumnarHistory,
  through: IsoDay,
  usId: string,
  krId: string,
  window = 60,
  maxPoints = 120,
  assets: readonly CorrelationAssetDef[] = CORRELATION_ASSETS,
): readonly RollingCorrelationPoint[] {
  const us = assets.find((x) => x.id === usId);
  const kr = assets.find((x) => x.id === krId);
  if (!us || !kr) return [];
  const mapUs = buildLevelMap(history, us, through);
  const mapKr = buildLevelMap(history, kr, through);
  const { dates, xs, ys } = buildLaggedPairs(mapUs, us.mode, mapKr, kr.mode);
  if (dates.length < window) return [];
  const pts: RollingCorrelationPoint[] = [];
  const start = Math.max(window - 1, dates.length - maxPoints);
  for (let i = start; i < dates.length; i += 1) {
    const r = pearson(xs.slice(i - window + 1, i + 1), ys.slice(i - window + 1, i + 1));
    if (r !== null) pts.push({ date: dates[i]!, value: r });
  }
  return pts;
}

/**
 * Computes trailing rolling Pearson correlation series (`window` sessions, default 60)
 * between two asset IDs on joint-date aligned returns for visual trend sparklines.
 */
export function computeRollingCorrelationSeries(
  history: ColumnarHistory,
  through: IsoDay,
  rowId: string,
  colId: string,
  window = 60,
  maxPoints = 120,
  assets: readonly CorrelationAssetDef[] = CORRELATION_ASSETS,
): readonly RollingCorrelationPoint[] {
  if (rowId === colId) return [];
  const a = assets.find((x) => x.id === rowId);
  const b = assets.find((x) => x.id === colId);
  if (!a || !b) return [];
  const mapA = buildLevelMap(history, a, through);
  const mapB = buildLevelMap(history, b, through);
  const { dates, xs, ys } = buildAlignedIntervalReturns(mapA, a.mode, mapB, b.mode);
  if (dates.length < window) return [];
  const pts: RollingCorrelationPoint[] = [];
  const start = Math.max(window - 1, dates.length - maxPoints);
  for (let i = start; i < dates.length; i += 1) {
    const r = pearson(xs.slice(i - window + 1, i + 1), ys.slice(i - window + 1, i + 1));
    if (r !== null) pts.push({ date: dates[i]!, value: r });
  }
  return pts;
}

function pearson(xs: readonly number[], ys: readonly number[]): number | null {
  const n = xs.length;
  if (n < 2 || ys.length !== n) return null;
  let sumX = 0;
  let sumY = 0;
  for (let i = 0; i < n; i += 1) {
    sumX += xs[i]!;
    sumY += ys[i]!;
  }
  const meanX = sumX / n;
  const meanY = sumY / n;
  let cov = 0;
  let varX = 0;
  let varY = 0;
  for (let i = 0; i < n; i += 1) {
    const dx = xs[i]! - meanX;
    const dy = ys[i]! - meanY;
    cov += dx * dy;
    varX += dx * dx;
    varY += dy * dy;
  }
  const denom = Math.sqrt(varX * varY);
  if (!(denom > 1e-12)) return null;
  const r = Math.max(-1, Math.min(1, cov / denom));
  return Math.round(r * 100) / 100;
}

function formatSigned(v: number): string {
  if (Math.abs(v) < 0.005) return '0.00';
  return `${v > 0 ? '+' : ''}${v.toFixed(2)}`;
}

export function describeCorrelationPair(
  rowLabel: string,
  colLabel: string,
  r60: number | null,
  r252: number | null,
): string {
  if (r60 === null) return `${rowLabel} · ${colLabel}: 최근 60거래일 공통 표본이 부족해 상관계수를 보류합니다.`;
  const abs = Math.abs(r60);
  const strength =
    abs >= 0.6
      ? r60 > 0
        ? '강한 동조(+)'
        : '강한 역행(−)'
      : abs >= 0.3
        ? r60 > 0
          ? '완만한 동조(+)'
          : '완만한 역행(−)'
        : '뚜렷한 방향성 없음(독립 흐름)';
  const baseText =
    r252 !== null
      ? ` · 1년 기준선 ${formatSigned(r252)} 대비 ${formatSigned(r60 - r252)}`
      : '';
  return `${rowLabel} ↔ ${colLabel}: 최근 60거래일 ${strength} (r=${formatSigned(r60)}${baseText})`;
}

/**
 * Computes point-in-time 60-session vs 252-session Pearson correlations on strictly
 * joint-date aligned intervals `[d_{k-1}, d_k]` so market holidays never cross-pair
 * 1-day returns against multi-day returns.
 */
export function computeCrossAssetCorrelations(
  history: ColumnarHistory,
  through: IsoDay,
  assets: readonly CorrelationAssetDef[] = CORRELATION_ASSETS,
): CrossAssetCorrelationMatrixData {
  const levelMaps = assets.map((a) => buildLevelMap(history, a, through));
  const cells: CorrelationCell[][] = [];
  const shiftCandidates: CorrelationShiftHighlight[] = [];

  for (let i = 0; i < assets.length; i += 1) {
    const row: CorrelationCell[] = [];
    for (let j = 0; j < assets.length; j += 1) {
      const a = assets[i]!;
      const b = assets[j]!;
      if (i === j) {
        row.push({
          rowId: a.id,
          colId: b.id,
          r60: 1,
          r252: 1,
          n60: 0,
          n252: 0,
          delta: 0,
          isShift: false,
        });
        continue;
      }

      const { xs, ys } = buildAlignedIntervalReturns(levelMaps[i]!, a.mode, levelMaps[j]!, b.mode);
      const tail60X = xs.slice(-60);
      const tail60Y = ys.slice(-60);
      const tail252X = xs.slice(-252);
      const tail252Y = ys.slice(-252);

      const r60 = tail60X.length >= 30 ? pearson(tail60X, tail60Y) : null;
      const r252 = tail252X.length >= 90 ? pearson(tail252X, tail252Y) : null;
      const delta = r60 !== null && r252 !== null ? Math.round((r60 - r252) * 100) / 100 : null;
      const isShift = delta !== null && Math.abs(delta) >= 0.25;

      row.push({
        rowId: a.id,
        colId: b.id,
        r60,
        r252,
        n60: tail60X.length,
        n252: tail252X.length,
        delta,
        isShift,
      });

      const isTrivialBondYield =
        (a.id === 'tlt' && b.id === 'dgs10') || (a.id === 'dgs10' && b.id === 'tlt');
      if (j > i && !isTrivialBondYield && r60 !== null && r252 !== null && delta !== null) {
        shiftCandidates.push({
          rowId: a.id,
          colId: b.id,
          rowLabel: a.label,
          colLabel: b.label,
          r60,
          r252,
          delta,
          n60: tail60X.length,
          n252: tail252X.length,
          reading: describeCorrelationPair(a.label, b.label, r60, r252),
        });
      }
    }
    cells.push(row);
  }

  shiftCandidates.sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

  const levelMapById = new Map<string, ReadonlyMap<IsoDay, number>>();
  const modeById = new Map<string, 'pct' | 'diff'>();
  assets.forEach((a, idx) => {
    levelMapById.set(a.id, levelMaps[idx]!);
    modeById.set(a.id, a.mode);
  });
  const usToKrTransmission = computeUsToKrTransmission(levelMapById, modeById);

  return {
    asOf: through,
    assets,
    cells,
    topShifts: shiftCandidates.slice(0, 3),
    usToKrTransmission,
  };
}
