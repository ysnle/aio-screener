import {
  SNAPSHOT_SCHEMA_VERSION,
  ScreenerSnapshotSchema,
  asIsoDay,
  type IsoDay,
  type MarketCode,
  type ScreenerFunnel,
  type ScreenerSnapshot,
  type ScreenerStockRow,
} from '@aio/contracts';
import {
  FACTOR_RANKS_MODEL_VERSION,
  computeFactorRanks,
  type FactorInputRow,
  type RankedFactorRow,
} from '@aio/domain';
import type {
  ClassicKrStockEntry,
  ClassicKrThemeMember,
  ClassicScreenerDbRow,
  ClassicThemeEntry,
} from './registry-types';
import {
  clampOrNull,
  finiteOrNull,
  isRecord,
  nonEmptyStringOrNull,
  nonNegativeOrNull,
  positiveOrNull,
  roundTo,
} from './fs-utils';

export interface V1ScreenerFile {
  readonly asOf?: string;
  readonly factorSessionDateByMarket?: Readonly<Record<string, string>>;
  readonly retDatesByMarket?: Readonly<Record<string, readonly string[]>>;
  readonly rowDefaults?: Readonly<Record<string, unknown>>;
  readonly rowDefaultsWhen?: readonly {
    readonly when: string;
    readonly defaults: Readonly<Record<string, unknown>>;
  }[];
  readonly data?: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
}

export interface ScreenerBuildRegistries {
  readonly screenerDb: readonly ClassicScreenerDbRow[];
  readonly krStockDb: Readonly<Record<string, ClassicKrStockEntry>>;
  readonly themeMap: readonly ClassicThemeEntry[];
  readonly krThemeMap: Readonly<Record<string, readonly ClassicKrThemeMember[]>>;
  readonly koreanNames: Readonly<Record<string, string>>;
}

export interface BuiltScreenerBundle {
  readonly core: ScreenerSnapshot;
  readonly prev: ScreenerSnapshot;
  readonly expandedBySymbol: ReadonlyMap<string, Record<string, unknown>>;
}

function expandRowDefaults(
  raw: Readonly<Record<string, unknown>>,
  file: V1ScreenerFile,
): Record<string, unknown> {
  const expanded: Record<string, unknown> = {};
  if (file.rowDefaults) {
    for (const [k, v] of Object.entries(file.rowDefaults)) {
      expanded[k] = v;
    }
  }
  if (file.rowDefaultsWhen) {
    for (const rule of file.rowDefaultsWhen) {
      if (raw[rule.when] !== undefined && raw[rule.when] !== null) {
        for (const [k, v] of Object.entries(rule.defaults)) {
          expanded[k] = v;
        }
      }
    }
  }
  for (const [k, v] of Object.entries(raw)) {
    expanded[k] = v;
  }
  return expanded;
}

function buildThemeMembershipMaps(registries: ScreenerBuildRegistries): {
  usThemesBySymbol: Map<string, string[]>;
  krThemesByCode: Map<string, string[]>;
} {
  const usThemesBySymbol = new Map<string, Set<string>>();
  const addUs = (sym: string, themeId: string): void => {
    const key = sym.trim().toUpperCase();
    if (!key) return;
    const set = usThemesBySymbol.get(key) ?? new Set<string>();
    set.add(themeId);
    usThemesBySymbol.set(key, set);
  };
  for (const theme of registries.themeMap) {
    for (const sym of theme.leaders ?? []) addUs(sym, theme.id);
    for (const sub of theme.subThemes ?? []) {
      for (const sym of sub.tickers) addUs(sym, theme.id);
    }
  }

  const krThemesByCode = new Map<string, Set<string>>();
  const addKr = (code: string, themeId: string): void => {
    const key = code.trim();
    if (!key) return;
    const set = krThemesByCode.get(key) ?? new Set<string>();
    set.add(themeId);
    krThemesByCode.set(key, set);
  };
  for (const [themeId, members] of Object.entries(registries.krThemeMap)) {
    for (const m of members) addKr(m.code, themeId);
  }
  for (const [code, entry] of Object.entries(registries.krStockDb)) {
    for (const themeId of entry.themes ?? []) addKr(code, themeId);
  }

  return {
    usThemesBySymbol: new Map(Array.from(usThemesBySymbol.entries()).map(([k, v]) => [k, Array.from(v)])),
    krThemesByCode: new Map(Array.from(krThemesByCode.entries()).map(([k, v]) => [k, Array.from(v)])),
  };
}

function detectMarket(symbol: string, expanded: Record<string, unknown>): MarketCode {
  if (/\.(KS|KQ)$/i.test(symbol)) return 'KR';
  if (expanded.listingMarket === 'KR' || expanded.currency === 'KRW') return 'KR';
  return 'US';
}

function deriveAdjustedStatus(raw: unknown): 'complete' | 'partial' | 'raw' | undefined {
  if (raw === 'complete' || raw === 'partial' || raw === 'raw') return raw;
  return undefined;
}

function computeMarketCap(expanded: Record<string, unknown>): number | null {
  const direct = positiveOrNull(expanded.mcap) ?? positiveOrNull(expanded.marketCap);
  if (direct !== null) return direct;
  const price = positiveOrNull(expanded.valuationPrice);
  const shares = positiveOrNull(expanded.valuationSharesOutstanding);
  if (price !== null && shares !== null) return price * shares;
  return null;
}

function compoundReturns(rets: readonly number[]): number | null {
  if (rets.length === 0) return null;
  let acc = 1;
  for (const r of rets) {
    if (!Number.isFinite(r) || r <= -100) return null;
    acc *= 1 + r / 100;
  }
  return roundTo((acc - 1) * 100, 2);
}

function backOutPrevReturn(currentTotalPct: number | null, lastDayPct: number | null): number | null {
  if (currentTotalPct === null || lastDayPct === null || lastDayPct <= -100) return null;
  const prevFactor = (1 + currentTotalPct / 100) / (1 + lastDayPct / 100);
  if (!Number.isFinite(prevFactor)) return null;
  return roundTo((prevFactor - 1) * 100, 2);
}

function toFactorInput(row: ScreenerStockRow, rawExpanded: Record<string, unknown>): FactorInputRow {
  const fundamentalQuality = isRecord(rawExpanded.fundamentalQuality) ? rawExpanded.fundamentalQuality : null;
  const factorQuality = isRecord(rawExpanded.factorQuality) ? rawExpanded.factorQuality : null;
  const peLoss = row.peLoss === true || (row.netMargin != null && row.netMargin < 0);
  return {
    symbol: row.symbol,
    market: row.market,
    sector: row.sector,
    ret1m: row.ret1m,
    ret3m: row.ret3m,
    ret6m: row.ret6m ?? null,
    ret12m: row.ret12m,
    vs50: row.vs50,
    vs200: row.vs200,
    volatility: row.volatility ?? null,
    adrPct: row.adrPct ?? null,
    ret5d: row.ret1w,
    rsi: row.rsi,
    mcap: row.mcap,
    pe: row.pe,
    pb: row.pb ?? null,
    roe: row.roe ?? null,
    netMargin: row.netMargin ?? null,
    revGrowth: row.revGrowth,
    kalmanVel: finiteOrNull(rawExpanded.kalmanVel),
    peOneOff: row.peOneOff,
    peLoss,
    pbDeficit: row.pbDeficit,
    adjustedCloseStatus: row.adjustedCloseStatus,
    fundamentalFresh: fundamentalQuality ? fundamentalQuality.stale !== true : undefined,
    priceFresh: factorQuality ? factorQuality.stale !== true : undefined,
  };
}

function buildFunnel(rows: readonly ScreenerStockRow[]): ScreenerFunnel {
  const totalUniverse = rows.length;
  const passed = rows.filter((r) => r.rankPercentile !== null).length;
  const rejected = 0;
  const unknown = totalUniverse - passed - rejected;
  return {
    totalUniverse,
    evaluable: passed + rejected,
    passed,
    rejected,
    unknown,
    ranked: passed,
  };
}

function applyRanks(
  rows: readonly ScreenerStockRow[],
  expandedBySymbol: ReadonlyMap<string, Record<string, unknown>>,
): ScreenerStockRow[] {
  const usInputs: FactorInputRow[] = [];
  const krInputs: FactorInputRow[] = [];

  for (const row of rows) {
    const expanded = expandedBySymbol.get(row.symbol) ?? {};
    const input = toFactorInput(row, expanded);
    if (row.market === 'KR') krInputs.push(input);
    else usInputs.push(input);
  }

  const usRankResult = computeFactorRanks(usInputs, { market: 'US' });
  const krRankResult = computeFactorRanks(krInputs, { market: 'KR' });

  const rankedMap = new Map<string, RankedFactorRow>();
  for (const r of usRankResult.rows) rankedMap.set(r.symbol, r);
  for (const r of krRankResult.rows) rankedMap.set(r.symbol, r);

  return rows.map((row) => {
    const ranked = rankedMap.get(row.symbol);
    if (!ranked) return row;
    return {
      ...row,
      factorScores: ranked.factorScores,
      rankPercentile: ranked.rankPercentile,
      cautionFlags: [...ranked.cautionFlags],
    };
  });
}

function resolvePreviousAsOf(file: V1ScreenerFile, latestUsSession: IsoDay): IsoDay {
  const dates = file.retDatesByMarket?.US;
  if (Array.isArray(dates) && dates.length >= 2) {
    const candidate = asIsoDay(dates[dates.length - 2]);
    if (candidate && candidate < latestUsSession) return candidate;
  }
  const dt = new Date(`${latestUsSession}T00:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() - 1);
  while (dt.getUTCDay() === 0 || dt.getUTCDay() === 6) {
    dt.setUTCDate(dt.getUTCDate() - 1);
  }
  return asIsoDay(dt.toISOString().slice(0, 10)) ?? latestUsSession;
}

/**
 * Joins v1 `screener.json` with `SCREENER_DB`, `KR_STOCK_DB`, `THEME_MAP`, and `KR_THEME_MAP`,
 * runs `@aio/domain` `computeFactorRanks` separately per market (US vs KR), and reconstructs
 * `screener-prev.json` from the 20-day `rets[]` trail for real 2-session diffing.
 */
export function buildScreenerSnapshots(params: {
  readonly snapshotId: string;
  readonly screenerFile: V1ScreenerFile;
  readonly registries: ScreenerBuildRegistries;
  readonly fallbackAsOf: IsoDay;
}): BuiltScreenerBundle {
  const { snapshotId, screenerFile, registries, fallbackAsOf } = params;
  const data = screenerFile.data ?? {};
  const usDbMap = new Map<string, ClassicScreenerDbRow>();
  for (const row of registries.screenerDb) {
    usDbMap.set(row.sym.trim().toUpperCase(), row);
  }
  const { usThemesBySymbol, krThemesByCode } = buildThemeMembershipMaps(registries);

  const usSession = asIsoDay(screenerFile.factorSessionDateByMarket?.US) ?? asIsoDay(screenerFile.asOf) ?? fallbackAsOf;
  const krSession = asIsoDay(screenerFile.factorSessionDateByMarket?.KR) ?? usSession;
  const previousAsOf = resolvePreviousAsOf(screenerFile, usSession);

  const expandedBySymbol = new Map<string, Record<string, unknown>>();
  const baseRows: ScreenerStockRow[] = [];
  const prevBaseRows: ScreenerStockRow[] = [];

  for (const [rawSym, rawRow] of Object.entries(data)) {
    const symbol = rawSym.trim().toUpperCase();
    if (!symbol || !isRecord(rawRow)) continue;

    const expanded = expandRowDefaults(rawRow, screenerFile);
    expandedBySymbol.set(symbol, expanded);

    const market = detectMarket(symbol, expanded);
    const code = market === 'KR' ? symbol.replace(/\.(KS|KQ)$/i, '') : symbol;
    const krEntry = market === 'KR' ? registries.krStockDb[code] : undefined;
    const usEntry = market === 'US' ? usDbMap.get(symbol) : undefined;
    const name =
      (market === 'KR' ? krEntry?.name : undefined) ??
      registries.koreanNames[symbol] ??
      usEntry?.name ??
      nonEmptyStringOrNull(expanded.name) ??
      symbol;
    const sector =
      nonEmptyStringOrNull(expanded.sector) ??
      (market === 'KR' ? nonEmptyStringOrNull(krEntry?.sector) : nonEmptyStringOrNull(usEntry?.sector));
    const themes =
      market === 'KR'
        ? (krThemesByCode.get(code) ?? [])
        : (usThemesBySymbol.get(symbol) ?? []);

    const rowAsOf =
      (market === 'KR' ? asIsoDay(expanded.observedAt) : asIsoDay(expanded.factorSessionDate)) ??
      asIsoDay(expanded.factorSessionDate) ??
      (market === 'KR' ? krSession : usSession);

    const price =
      positiveOrNull(expanded.valuationPrice) ??
      positiveOrNull(expanded.price) ??
      positiveOrNull(expanded.lastClose) ??
      positiveOrNull(expanded.close) ??
      positiveOrNull(expanded.p);
    const ret1d = finiteOrNull(expanded.ret1d);
    const ret1w = finiteOrNull(expanded.ret5d);
    const ret1m = finiteOrNull(expanded.ret1m);
    const ret3m = finiteOrNull(expanded.ret3m);
    const ret6m = finiteOrNull(expanded.ret6m);
    const ret12m = finiteOrNull(expanded.ret12m);
    const vs50 = finiteOrNull(expanded.pctSma50);
    const vs200 = finiteOrNull(expanded.pctSma200);
    const pctFrom52wHigh = finiteOrNull(expanded.pctFrom52wHigh);
    const pctFrom52wLow = finiteOrNull(expanded.pctFrom52wLow);
    const pctFromCloseHigh52w = finiteOrNull(expanded.pctFromCloseHigh52w);
    const range52 = (() => {
      const high52w = positiveOrNull(expanded.high52w);
      const low52w = positiveOrNull(expanded.low52w);
      if (price !== null && high52w !== null && low52w !== null && high52w > low52w) {
        return clampOrNull(roundTo(((price - low52w) / (high52w - low52w)) * 100, 1), 0, 100);
      }
      // Price cancels algebraically: H/P = 1/(1+pctFrom52wHigh/100), L/P = 1/(1+pctFrom52wLow/100).
      if (pctFrom52wHigh !== null && pctFrom52wLow !== null && pctFrom52wHigh > -100 && pctFrom52wLow > -100) {
        const highRel = 1 / (1 + pctFrom52wHigh / 100);
        const lowRel = 1 / (1 + pctFrom52wLow / 100);
        if (Number.isFinite(highRel) && Number.isFinite(lowRel) && highRel > lowRel) {
          return clampOrNull(roundTo(((1 - lowRel) / (highRel - lowRel)) * 100, 1), 0, 100);
        }
      }
      return null;
    })();

    const rsi = clampOrNull(expanded.rsi, 0, 100);
    const adrPct = nonNegativeOrNull(expanded.adrPct);
    const volatility = nonNegativeOrNull(expanded.vol);
    const rvol20 = nonNegativeOrNull(expanded.rvol20);
    const mcap = computeMarketCap(expanded);
    const pe = finiteOrNull(expanded.pe);
    const fpe = finiteOrNull(expanded.fpe) ?? finiteOrNull(expanded.fwdPe) ?? finiteOrNull(expanded.forwardPe);
    const pb = finiteOrNull(expanded.pb);
    const roe = finiteOrNull(expanded.roe);
    const margin = finiteOrNull(expanded.margin);
    const opMargin = finiteOrNull(expanded.opMargin) ?? margin;
    const revGrowth = finiteOrNull(expanded.revGrowth);
    const fcfMargin = finiteOrNull(expanded.fcfMargin);
    const vcpScore = clampOrNull(expanded.vcpScore, 0, 100);
    const vcpStage = nonEmptyStringOrNull(expanded.vcpStage);
    const rawBreakout = finiteOrNull(expanded.breakoutAgo);
    const breakoutAgo = rawBreakout !== null && rawBreakout >= 0 ? Math.trunc(rawBreakout) : null;
    const fundamentalPeriodEnd = asIsoDay(expanded.fundamentalPeriodEnd);
    const adjustedCloseStatus = deriveAdjustedStatus(expanded.adjustedCloseStatus);

    const peOneOff = expanded.peOneOff === true || undefined;
    const peLoss = expanded.peLoss === true || (margin !== null && margin < 0) || undefined;
    const pbDeficit = expanded.pbDeficit === true || (pb !== null && pb < 0) || undefined;

    const emptyFactors = {
      momentum: null,
      trend: null,
      lowvol: null,
      value: null,
      quality: null,
      size: null,
      kalman: null,
    };

    baseRows.push({
      symbol,
      name,
      market,
      sector,
      themes,
      price,
      ret1d,
      ret1w,
      ret1m,
      ret3m,
      ret6m,
      ret12m,
      vs50,
      vs200,
      range52,
      pctFrom52wHigh,
      pctFromCloseHigh52w,
      rsi,
      adrPct,
      volatility,
      rvol20,
      mcap,
      pe,
      fpe,
      pb,
      roe,
      opMargin,
      netMargin: margin,
      revGrowth,
      fcfMargin,
      vcpScore,
      vcpStage,
      breakoutAgo,
      factorScores: emptyFactors,
      rankPercentile: null,
      cautionFlags: [],
      asOf: rowAsOf,
      ...(adjustedCloseStatus ? { adjustedCloseStatus } : {}),
      fundamentalPeriodEnd,
      ...(peOneOff ? { peOneOff } : {}),
      ...(peLoss ? { peLoss } : {}),
      ...(pbDeficit ? { pbDeficit } : {}),
    });

    // Reconstruct previous completed trading session from `rets[]` (20-day trail ending at latest session).
    const rawRets = Array.isArray(expanded.rets)
      ? expanded.rets.filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
      : [];
    const lastDayRet = rawRets.length > 0 ? (rawRets.at(-1) ?? ret1d) : ret1d;
    const prevRets = rawRets.length >= 2 ? rawRets.slice(0, -1) : [];
    const prevRet1d = prevRets.length > 0 ? (prevRets.at(-1) ?? null) : null;
    const prevRet1w =
      prevRets.length >= 5
        ? compoundReturns(prevRets.slice(-5))
        : backOutPrevReturn(ret1w, lastDayRet);
    const prevRet1m = backOutPrevReturn(ret1m, lastDayRet);
    const prevRet3m = backOutPrevReturn(ret3m, lastDayRet);
    const prevRet6m = backOutPrevReturn(ret6m, lastDayRet);
    const prevRet12m = backOutPrevReturn(ret12m, lastDayRet);
    const prevVs50 = backOutPrevReturn(vs50, lastDayRet);
    const prevVs200 = backOutPrevReturn(vs200, lastDayRet);
    const prevPrice =
      price !== null && lastDayRet !== null && lastDayRet > -100
        ? roundTo(price / (1 + lastDayRet / 100), market === 'KR' ? 0 : 2)
        : price;
    const prevMcap =
      mcap !== null && lastDayRet !== null && lastDayRet > -100
        ? mcap / (1 + lastDayRet / 100)
        : mcap;

    prevBaseRows.push({
      symbol,
      name,
      market,
      sector,
      themes,
      price: prevPrice,
      ret1d: prevRet1d,
      ret1w: prevRet1w,
      ret1m: prevRet1m,
      ret3m: prevRet3m,
      ret6m: prevRet6m,
      ret12m: prevRet12m,
      vs50: prevVs50,
      vs200: prevVs200,
      range52,
      pctFrom52wHigh: backOutPrevReturn(pctFrom52wHigh, lastDayRet),
      pctFromCloseHigh52w: backOutPrevReturn(pctFromCloseHigh52w, lastDayRet),
      rsi,
      adrPct,
      volatility,
      rvol20,
      mcap: prevMcap,
      pe,
      fpe,
      pb,
      roe,
      opMargin,
      netMargin: margin,
      revGrowth,
      fcfMargin,
      vcpScore,
      vcpStage,
      breakoutAgo: breakoutAgo !== null ? breakoutAgo + 1 : null,
      factorScores: emptyFactors,
      rankPercentile: null,
      cautionFlags: [],
      asOf: previousAsOf,
      ...(adjustedCloseStatus ? { adjustedCloseStatus } : {}),
      fundamentalPeriodEnd,
      ...(peOneOff ? { peOneOff } : {}),
      ...(peLoss ? { peLoss } : {}),
      ...(pbDeficit ? { pbDeficit } : {}),
    });
  }

  const rankedCoreRows = applyRanks(baseRows, expandedBySymbol).sort((a, b) => {
    const ar = a.rankPercentile ?? -1;
    const br = b.rankPercentile ?? -1;
    if (ar !== br) return br - ar;
    return a.symbol.localeCompare(b.symbol);
  });

  const rankedPrevRows = applyRanks(prevBaseRows, expandedBySymbol).sort((a, b) => {
    const ar = a.rankPercentile ?? -1;
    const br = b.rankPercentile ?? -1;
    if (ar !== br) return br - ar;
    return a.symbol.localeCompare(b.symbol);
  });

  const core = ScreenerSnapshotSchema.parse({
    schemaVersion: SNAPSHOT_SCHEMA_VERSION,
    snapshotId,
    market: 'US',
    asOf: usSession,
    previousAsOf,
    modelVersion: FACTOR_RANKS_MODEL_VERSION,
    freshness: 'fresh',
    funnel: buildFunnel(rankedCoreRows),
    rows: rankedCoreRows,
  });

  const prev = ScreenerSnapshotSchema.parse({
    schemaVersion: SNAPSHOT_SCHEMA_VERSION,
    snapshotId: `${snapshotId}-prev`,
    market: 'US',
    asOf: previousAsOf,
    previousAsOf: null,
    modelVersion: FACTOR_RANKS_MODEL_VERSION,
    freshness: 'reference',
    funnel: buildFunnel(rankedPrevRows),
    rows: rankedPrevRows,
  });

  return { core, prev, expandedBySymbol };
}
