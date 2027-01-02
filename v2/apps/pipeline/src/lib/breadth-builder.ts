import {
  MarketBreadthSnapshotSchema,
  asIsoDay,
  type BreadthContributorItem,
  type BreadthIndexCard,
  type ColumnarHistory,
  type IsoDay,
  type MarketBreadthSnapshot,
  type ScreenerSnapshot,
} from '@aio/contracts';
import { finiteOrNull, roundTo } from './fs-utils';
import { detectMarket, expandRowDefaults, type V1ScreenerFile } from './screener-builder';
import type { V1Sp500WeightsFile } from './themes-builder';

export interface V1ScreenerExtendedFile extends V1ScreenerFile {
  readonly tradingHalts?: ScreenerSnapshot['tradingHalts'];
  readonly shortHistories?: Readonly<Record<string, { sessions: number; through: string }>>;
  readonly identity?: readonly {
    readonly sym?: string;
    readonly name?: string;
    readonly sector?: string | null;
    readonly sic?: string | null;
    readonly membership?: readonly string[];
  }[];
  readonly coreMembership?: Readonly<Record<string, readonly string[] | { readonly membership?: readonly string[] }>>;
  readonly data?: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
}

// Keep membership and notices intact, but never let a vendor's repeated flat
// bars on a suspended listing enter breadth, theme returns or breakout lists.
export function tradableExtended(file: V1ScreenerExtendedFile | null) {
  const excluded = new Set(file?.tradingHalts?.rows.map(row => row.symbol));
  if (!file || !excluded.size) return file;
  return {
    ...file,
    data: Object.fromEntries(Object.entries(file.data ?? {}).filter(([symbol]) => !excluded.has(symbol))),
    shortHistories: Object.fromEntries(Object.entries(file.shortHistories ?? {}).filter(([symbol]) => !excluded.has(symbol))),
  };
}

export interface V1BreadthContributorsFile {
  readonly sessions?: readonly {
    readonly date?: string;
    readonly signals?: {
      readonly up4?: readonly { readonly symbol?: string; readonly dayChangePct?: number }[];
      readonly down4?: readonly { readonly symbol?: string; readonly dayChangePct?: number }[];
      readonly newHighs?: readonly { readonly symbol?: string; readonly dayChangePct?: number }[];
      readonly newLows?: readonly { readonly symbol?: string; readonly dayChangePct?: number }[];
      readonly high52?: readonly { readonly symbol?: string; readonly dayChangePct?: number }[];
      readonly low52?: readonly { readonly symbol?: string; readonly dayChangePct?: number }[];
    };
  }[];
}

interface RawRowLike {
  readonly pctSma20?: unknown;
  readonly pctSma50?: unknown;
  readonly pctSma200?: unknown;
  readonly ret1d?: unknown;
  readonly ret3m?: unknown;
  readonly pctFrom52wHigh?: unknown;
  readonly vcpScore?: unknown;
}

function getSeriesDelta(
  history: ColumnarHistory,
  key: string,
  sessionsBack: number,
  through: IsoDay,
): number | null {
  const col = history.series[key];
  if (!col) return null;
  const end = history.dates.indexOf(through);
  if (end < 0 || !Number.isFinite(col[end])) return null;
  const pts: number[] = [];
  for (let i = history.dates.length - 1; i >= 0 && pts.length < sessionsBack + 1; i -= 1) {
    const d = history.dates[i];
    if (!d || d > through) continue;
    const v = col[i];
    if (Number.isFinite(history.series.spx?.[i]) && !Number.isFinite(v)) return null;
    if (typeof v === 'number' && Number.isFinite(v)) pts.push(v);
  }
  if (pts.length < sessionsBack + 1) return null;
  return roundTo(pts[0]! - pts[sessionsBack]!, 1);
}

function getSeriesRange12m(
  history: ColumnarHistory,
  key: string,
  through: IsoDay,
): { min: number; minDate: IsoDay; max: number; maxDate: IsoDay } | null {
  const col = history.series[key];
  if (!col) return null;
  const pts: Array<{ date: IsoDay; value: number }> = [];
  for (let i = history.dates.length - 1; i >= 0 && pts.length < 252; i -= 1) {
    const d = history.dates[i];
    if (!d || d > through) continue;
    const v = col[i];
    if (typeof v === 'number' && Number.isFinite(v)) pts.push({ date: d, value: v });
  }
  if (pts.length < 10) return null;
  let minPt = pts[0]!;
  let maxPt = pts[0]!;
  for (const pt of pts) {
    if (pt.value < minPt.value) minPt = pt;
    if (pt.value > maxPt.value) maxPt = pt;
  }
  return {
    min: roundTo(minPt.value, 1),
    minDate: minPt.date,
    max: roundTo(maxPt.value, 1),
    maxDate: maxPt.date,
  };
}

function computeIndexBreadth(params: {
  readonly id: BreadthIndexCard['id'];
  readonly name: string;
  readonly universeLabel: string;
  readonly symbols: ReadonlySet<string>;
  readonly allRows: ReadonlyMap<string, RawRowLike>;
  readonly hasHistorySeries: boolean;
  readonly sessionMetadata?: unknown;
  readonly history?: ColumnarHistory;
  readonly asOf?: IsoDay;
}): BreadthIndexCard {
  let e20 = 0;
  let a20 = 0;
  let e50 = 0;
  let a50 = 0;
  let e200 = 0;
  let a200 = 0;
  let eBoth = 0;
  let aBoth = 0;
  let advances = 0;
  let declines = 0;
  let up4Count = 0;
  let down4Count = 0;
  let hasRet = false;

  for (const sym of params.symbols) {
    const row = params.allRows.get(sym);
    if (!row) continue;
    const s20 = finiteOrNull(row.pctSma20);
    if (s20 !== null) {
      e20 += 1;
      if (s20 > 0) a20 += 1;
    }
    const s50 = finiteOrNull(row.pctSma50);
    if (s50 !== null) {
      e50 += 1;
      if (s50 > 0) a50 += 1;
    }
    const s200 = finiteOrNull(row.pctSma200);
    if (s200 !== null) {
      e200 += 1;
      if (s200 > 0) a200 += 1;
    }
    if (s50 !== null && s200 !== null) {
      eBoth += 1;
      if (s50 > 0 && s200 > 0) aBoth += 1;
    }
    const r1 = finiteOrNull(row.ret1d);
    if (r1 !== null) {
      hasRet = true;
      if (r1 > 0) advances += 1;
      else if (r1 < 0) declines += 1;
      if (r1 >= 4) up4Count += 1;
      else if (r1 <= -4) down4Count += 1;
    }
  }

  const advDenom = advances + declines;
  // History owns both the percentage and its window-specific denominator.
  // A watchlist fallback cannot be presented as S&P constituents.
  const windowAtClose = (key: string, above: number, count: number) => {
    const local = { pct: count ? roundTo(100 * above / count, 1) : null, eligible: count, series: false };
    if (!params.hasHistorySeries || !params.history || !params.asOf) return local;
    const meta = (params.sessionMetadata as Record<string, {universeScope?:string; eligible?:number}> | undefined)?.[key];
    const value = params.history.series[key]?.[params.history.dates.indexOf(params.asOf)];
    if (meta?.universeScope !== 'sp500-members-not-official-index-breadth'
      || !Number.isInteger(meta.eligible) || !(meta.eligible! > 0)
      || typeof value !== 'number' || !(value >= 0 && value <= 100)) return local;
    return { pct: value, eligible: meta.eligible!, series: true };
  };
  const short = windowAtClose('breadth20', a20, e20);
  const medium = windowAtClose('breadth50', a50, e50);
  const long = windowAtClose('breadth200', a200, e200);
  const sma20Delta1dPp =
    short.series && params.history && params.asOf
      ? getSeriesDelta(params.history, 'breadth20', 1, params.asOf)
      : null;
  const sma50Delta1dPp =
    medium.series && params.history && params.asOf
      ? getSeriesDelta(params.history, 'breadth50', 1, params.asOf)
      : null;
  const sma200Delta1dPp =
    long.series && params.history && params.asOf
      ? getSeriesDelta(params.history, 'breadth200', 1, params.asOf)
      : null;
  const sma50Delta5dPp =
    medium.series && params.history && params.asOf
      ? getSeriesDelta(params.history, 'breadth50', 5, params.asOf)
      : null;
  const sma50Range12m =
    medium.series && params.history && params.asOf
      ? getSeriesRange12m(params.history, 'breadth50', params.asOf)
      : null;

  return {
    id: params.id,
    name: params.name,
    universeLabel: params.universeLabel,
    memberCount: params.symbols.size,
    sma20Pct: short.pct,
    sma50Pct: medium.pct,
    sma200Pct: long.pct,
    sma20Delta1dPp,
    sma50Delta1dPp,
    sma200Delta1dPp,
    sma50Delta5dPp,
    sma50Range12m,
    advanceRatioPct: hasRet && advDenom > 0 ? roundTo((advances / advDenom) * 100, 1) : null,
    advances: hasRet ? advances : null,
    declines: hasRet ? declines : null,
    up4Count: hasRet ? up4Count : null,
    down4Count: hasRet ? down4Count : null,
    eligible20: short.eligible,
    eligible50: medium.eligible,
    eligible200: long.eligible,
    hasHistorySeries: medium.series,
    bothSma50And200Pct: eBoth > 0 ? roundTo((aBoth / eBoth) * 100, 1) : null,
    eligibleBoth50And200: eBoth,
  };
}

function mapContributors(
  list: readonly { readonly symbol?: string; readonly dayChangePct?: number }[] | undefined,
  limit = 8,
): BreadthContributorItem[] {
  if (!Array.isArray(list)) return [];
  const out: BreadthContributorItem[] = [];
  for (const item of list) {
    const sym = typeof item.symbol === 'string' ? item.symbol.trim().toUpperCase() : '';
    const pct = finiteOrNull(item.dayChangePct);
    if (!sym || pct === null) continue;
    out.push({ symbol: sym, changePct: roundTo(pct, 2) });
    if (out.length >= limit) break;
  }
  return out;
}

/**
 * Computes full constituent-level SMA 20/50/200 market breadth across
 * S&P 500, NASDAQ Composite common stocks, and Russell 2000 (IWM).
 */
export function buildMarketBreadthSnapshot(params: {
  readonly asOf: IsoDay;
  readonly krSession: IsoDay | null;
  readonly sessionMetadata?: unknown;
  readonly history: ColumnarHistory;
  readonly screenerFile: V1ScreenerFile;
  readonly screenerExtended: V1ScreenerExtendedFile | null;
  readonly sp500Weights: V1Sp500WeightsFile | null;
  readonly breadthContributors: V1BreadthContributorsFile | null;
}): MarketBreadthSnapshot {
  const allRows = new Map<string, RawRowLike>();
  for (const [sym, row] of Object.entries(params.screenerExtended?.data ?? {})) {
    allRows.set(sym.toUpperCase(), row);
  }
  // Use the screener's observation basis. A held core row must not re-enter via extended data.
  const krSyms = new Set<string>();
  for (const [sym, raw] of Object.entries(params.screenerFile.data ?? {})) {
    const upper = sym.trim().toUpperCase();
    if (!upper || !raw || typeof raw !== 'object') continue;
    const row = expandRowDefaults(raw, params.screenerFile);
    const market = detectMarket(upper, row);
    if (!market) { allRows.delete(upper); continue; }
    const session = market === 'KR' ? params.krSession : params.asOf;
    const day = (market === 'KR' ? asIsoDay(row.observedAt) : null) ??
      asIsoDay(row.factorSessionDate) ?? asIsoDay(params.screenerFile.factorSessionDateByMarket?.[market]);
    if (!session || (day && day !== session)) {
      allRows.delete(upper);
      continue;
    }
    if (market === 'KR') krSyms.add(upper);
    allRows.set(upper, raw);
  }

  const sp500Syms = new Set<string>();
  for (const row of params.sp500Weights?.rows ?? []) {
    if (typeof row.sym === 'string' && row.sym.trim().length > 0) {
      sp500Syms.add(row.sym.trim().toUpperCase());
    }
  }

  const nasdaqSyms = new Set<string>();
  const r2kSyms = new Set<string>();

  for (const info of params.screenerExtended?.identity ?? []) {
    const sym = typeof info.sym === 'string' ? info.sym.trim().toUpperCase() : '';
    if (!sym) continue;
    const mem = Array.isArray(info.membership) ? info.membership : [];
    if (mem.includes('NASDAQ')) nasdaqSyms.add(sym);
    if (mem.includes('RUSSELL2000')) r2kSyms.add(sym);
  }

  for (const [sym, rawMem] of Object.entries(params.screenerExtended?.coreMembership ?? {})) {
    const upper = sym.trim().toUpperCase();
    const arr = Array.isArray(rawMem)
      ? rawMem
      : (rawMem as { readonly membership?: readonly string[] } | undefined)?.membership ?? [];
    if (arr.includes('NASDAQ')) nasdaqSyms.add(upper);
    if (arr.includes('RUSSELL2000')) r2kSyms.add(upper);
  }

  const indices: BreadthIndexCard[] = [
    computeIndexBreadth({
      id: 'sp500',
      name: 'S&P 500',
      universeLabel: '구성 종목',
      symbols: sp500Syms,
      allRows,
      hasHistorySeries: true,
      sessionMetadata: params.sessionMetadata,
      history: params.history,
      asOf: params.asOf,
    }),
    computeIndexBreadth({
      id: 'nasdaq',
      name: '나스닥 종합',
      universeLabel: '보통주 유니버스',
      symbols: nasdaqSyms,
      allRows,
      hasHistorySeries: false,
    }),
    computeIndexBreadth({
      id: 'russell2000',
      name: 'IWM · 러셀 2000',
      universeLabel: '소형주 보유 종목',
      symbols: r2kSyms,
      allRows,
      hasHistorySeries: false,
    }),
    ...(krSyms.size > 0
      ? [
          computeIndexBreadth({
            id: 'korea',
            name: '한국 핵심 유니버스',
            universeLabel: 'KOSPI·KOSDAQ 대표 종목',
            symbols: krSyms,
            allRows,
            hasHistorySeries: false,
          }),
        ]
      : []),
  ];

  const lastSession = params.breadthContributors?.sessions?.at(-1);
  const contributors = lastSession
    ? {
        date: asIsoDay(lastSession.date),
        up4: mapContributors(lastSession.signals?.up4, 8),
        down4: mapContributors(lastSession.signals?.down4, 8),
        newHighs: mapContributors(lastSession.signals?.newHighs ?? lastSession.signals?.high52, 8),
        newLows: mapContributors(lastSession.signals?.newLows ?? lastSession.signals?.low52, 8),
      }
    : undefined;

  // Minervini-style leader traction across US core universe (strong 3M RS or VCP >= 60).
  let leaderEligible = 0;
  let leaderAboveBoth = 0;
  let leaderNearHigh = 0;
  let leaderVcpReady = 0;
  for (const [symbol, raw] of Object.entries(params.screenerFile.data ?? {})) {
    if (!raw || typeof raw !== 'object') continue;
    if (!allRows.has(symbol.trim().toUpperCase())) continue;
    const row = expandRowDefaults(raw as Record<string, unknown>, params.screenerFile);
    if (detectMarket(symbol.toUpperCase(), row) !== 'US') continue;
    const r3 = finiteOrNull(row.ret3m);
    const vcp = finiteOrNull(row.vcpScore);
    const isCandidate = (r3 !== null && r3 >= 10) || (vcp !== null && vcp >= 60);
    if (!isCandidate) continue;
    leaderEligible += 1;
    const s50 = finiteOrNull(row.pctSma50);
    const s200 = finiteOrNull(row.pctSma200);
    if (s50 !== null && s200 !== null && s50 > 0 && s200 > 0) leaderAboveBoth += 1;
    const hiGap = finiteOrNull(row.pctFrom52wHigh);
    if (hiGap !== null && hiGap >= -10) leaderNearHigh += 1;
    if (vcp !== null && vcp >= 70 && s50 !== null && s50 > 0) leaderVcpReady += 1;
  }
  const leaderAboveBothPct = leaderEligible > 0 ? roundTo((leaderAboveBoth / leaderEligible) * 100, 1) : null;
  const leaderNearHighPct = leaderEligible > 0 ? roundTo((leaderNearHigh / leaderEligible) * 100, 1) : null;
  const leaderSummary =
    leaderEligible === 0
      ? '주도주 표본이 부족해 견인력을 산출할 수 없습니다.'
      : leaderAboveBothPct !== null && leaderAboveBothPct >= 65
        ? `주도주 후보 ${leaderEligible}종목 중 ${leaderAboveBothPct}%가 50·200일선을 모두 지키며 견인력이 양호합니다.`
        : leaderAboveBothPct !== null && leaderAboveBothPct >= 40
          ? `주도주 후보 ${leaderEligible}종목 중 ${leaderAboveBothPct}%가 50·200일선 위에 있어 선별적 돌파만 유효한 구간입니다.`
          : `주도주 후보 ${leaderEligible}종목 중 ${leaderAboveBothPct ?? 0}%만 50·200일선 위에 있어 추격 돌파보다 확인이 우선입니다.`;

  return MarketBreadthSnapshotSchema.parse({
    asOf: params.asOf,
    indices,
    ...(contributors ? { contributors } : {}),
    leaderTraction: {
      eligible: leaderEligible,
      above50And200Count: leaderAboveBoth,
      above50And200Pct: leaderAboveBothPct,
      near52wHighCount: leaderNearHigh,
      near52wHighPct: leaderNearHighPct,
      vcpReadyCount: leaderVcpReady,
      summary: leaderSummary,
    },
  });
}
