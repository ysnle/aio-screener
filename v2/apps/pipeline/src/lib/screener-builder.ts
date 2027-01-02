import { inconsistentRevenue } from './quarter-evidence';
import { parseAnnualHistory } from './annual-history';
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
  THRESHOLDS,
  gradeClose,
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
import type { KrIssuers, V1ConsensusEstimatesFile } from './dossiers-builder';
import { mapKrIndustryToSector } from './sector-mapping';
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
  readonly krIssuers?: KrIssuers;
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
  readonly expandedBySymbol: ReadonlyMap<string, Record<string, unknown>>;
}

export function expandRowDefaults(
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

export function detectMarket(symbol: string, expanded: Record<string, unknown>): MarketCode | null {
  if (expanded.listingMarket && !['US', 'KR'].includes(String(expanded.listingMarket))) return null;
  if (/\.(T|TW)$/i.test(symbol) || ['JPY', 'TWD'].includes(String(expanded.currency))) return null;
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
  dates: Record<MarketCode, IsoDay | null>,
) {
  const usInputs: FactorInputRow[] = [];
  const krInputs: FactorInputRow[] = [];

  for (const row of rows) {
    if (row.asOf !== dates[row.market]) continue;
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

  const rankedRows = rows.map((row) => {
    const ranked = rankedMap.get(row.symbol);
    if (!ranked) return row;
    return {
      ...row,
      factorScores: ranked.factorScores,
      rankPercentile: ranked.rankPercentile,
      cautionFlags: [...ranked.cautionFlags],
    };
  });
  return {
    rows: rankedRows,
    activeFactors: { US: usRankResult.activeFactors, KR: krRankResult.activeFactors },
  };
}

export function fiscalMargins(raw: string | undefined, asOf: string, summary?: Readonly<Record<string, unknown>>, quarters?: string) {
  const fy = parseAnnualHistory(raw, undefined, undefined).at(-1);
  const empty = { operating: null, fcf: null };
  const end = asIsoDay(summary?.fiscalPeriodEnd);
  if (summary?.marginHeld || (isRecord(summary?.quality) && summary.quality.stale === true) ||
      (isRecord(summary?.revGrowthHeld) && summary.revGrowthHeld.reason === 'revenue-subtotal') ||
      inconsistentRevenue(quarters) || (end && fy && end > fy.periodEnd)) return empty;
  if (!fy || fy.periodEnd > asOf || Date.parse(asOf) - Date.parse(fy.periodEnd) > 550 * 86400000 ||
      !fy.revenue || fy.revenue <= 0) return empty;
  const { revenue, operatingCashFlow, capex, operatingIncome } = fy;
  const operating = operatingIncome == null ? null : operatingIncome / revenue * 100;
  const fcf = operatingCashFlow === null || capex === null ? null : (operatingCashFlow - capex) / revenue * 100;
  return {
    operating: operating !== null && operating >= -200 && operating <= 100 ? roundTo(operating, 1) : null,
    fcf: fcf !== null && fcf >= -200 && fcf <= 100 ? roundTo(fcf, 1) : null,
  };
}

export interface KrDartDerivedFundamentals {
  readonly opMargin: number | null;
  readonly netMargin: number | null;
  readonly roe: number | null;
  readonly periodEnd: IsoDay | null;
  readonly peLoss: boolean;
  readonly pbDeficit: boolean;
}

/**
 * Derive point-in-time annual profitability & capital-efficiency ratios from
 * official DART statements attached to `screenerFile.krIssuers.companies`.
 * Applies the same 550-day staleness guard and micro-denominator bounds as US SEC.
 */
export function krDartFundamentals(
  krIssuer: NonNullable<KrIssuers['companies']>[string] | undefined,
  rowAsOf: IsoDay,
): KrDartDerivedFundamentals {
  const empty: KrDartDerivedFundamentals = {
    opMargin: null,
    netMargin: null,
    roe: null,
    periodEnd: null,
    peLoss: false,
    pbDeficit: false,
  };
  const st = krIssuer?.statement;
  if (!st) return empty;
  const periodEnd = asIsoDay(st.periodEnd);
  if (!periodEnd || periodEnd > rowAsOf || Date.parse(rowAsOf) - Date.parse(periodEnd) > 550 * 86400000) {
    return empty;
  }
  const revenue = finiteOrNull(st.revenue);
  const operatingIncome = finiteOrNull(st.operatingIncome);
  const netIncome = finiteOrNull(st.netIncome);
  const equity = finiteOrNull(st.equity);
  const rawOpMargin = revenue !== null && revenue > 0 && operatingIncome !== null ? (operatingIncome / revenue) * 100 : null;
  const rawNetMargin = revenue !== null && revenue > 0 && netIncome !== null ? (netIncome / revenue) * 100 : null;
  const rawRoe = equity !== null && equity > 0 && netIncome !== null ? (netIncome / equity) * 100 : null;
  return {
    opMargin: rawOpMargin !== null && rawOpMargin >= -200 && rawOpMargin <= 100 ? roundTo(rawOpMargin, 1) : null,
    netMargin: rawNetMargin !== null && rawNetMargin >= -200 && rawNetMargin <= 100 ? roundTo(rawNetMargin, 1) : null,
    roe: rawRoe !== null && rawRoe >= -300 && rawRoe <= 300 ? roundTo(rawRoe, 1) : null,
    periodEnd,
    peLoss: netIncome !== null && netIncome < 0,
    pbDeficit: equity !== null && equity <= 0,
  };
}

function boundedOrNull(value: number | null, min: number, max: number, minInclusive = true): number | null {
  if (value === null || !Number.isFinite(value)) return null;
  const aboveMin = minInclusive ? value >= min : value > min;
  return aboveMin && value <= max ? value : null;
}

function detectUnadjustedSplitCorruption(
  expanded: Record<string, unknown>,
  volatility: number | null,
  ret1d: number | null,
): { readonly emaDiscontinuity: boolean; readonly corruptVol: boolean; readonly corruptSingleDay: boolean } {
  const ema8 = positiveOrNull(expanded.ema8);
  const ema60 = positiveOrNull(expanded.ema60);
  const emaDiscontinuity =
    ema8 !== null && ema60 !== null && Math.max(ema60 / ema8, ema8 / ema60) >= 20;
  const corruptVol = volatility !== null && volatility > 400;
  const corruptSingleDay = ret1d !== null && Math.abs(ret1d) > 250;
  return { emaDiscontinuity, corruptVol, corruptSingleDay };
}

function buildReferenceCautionFlags(params: {
  readonly peOneOff?: boolean;
  readonly peLoss?: boolean;
  readonly pbDeficit?: boolean;
  readonly pe: number | null;
  readonly pb: number | null;
  readonly roe: number | null;
  readonly netMargin: number | null;
  readonly rsi: number | null;
  readonly vs50: number | null;
  readonly adrPct: number | null;
  readonly ret1w: number | null;
  readonly adjustedCloseStatus?: 'complete' | 'partial' | 'raw';
}): string[] {
  const flags: string[] = [];
  const T = THRESHOLDS.technical;
  if (params.peOneOff) flags.push('pe_one_off');
  if (params.peLoss || (params.pe !== null && params.pe <= 0) || (params.netMargin !== null && params.netMargin < 0)) {
    flags.push('pe_loss');
  }
  if (params.pbDeficit || (params.pb !== null && params.pb <= 0)) flags.push('pb_deficit');
  if (params.rsi !== null && params.rsi >= T.rsi.overbought) flags.push('rsi_overbought');
  if (params.rsi !== null && params.rsi <= T.rsi.oversold) flags.push('rsi_oversold');
  if (params.vs50 !== null && params.adrPct !== null && params.adrPct > 0 && params.vs50 / params.adrPct >= T.extension.extended) {
    flags.push('extended_from_50d');
  }
  if (params.ret1w !== null && params.adrPct !== null && params.adrPct > 0 && params.ret1w < -T.recentDropAdr * params.adrPct) {
    flags.push('recent_drop');
  }
  if (
    params.pe === null &&
    params.pb === null &&
    params.roe === null &&
    !params.peLoss &&
    !params.pbDeficit &&
    params.netMargin === null
  ) {
    flags.push('missing_fundamentals');
  }
  if (params.adjustedCloseStatus !== undefined && params.adjustedCloseStatus !== 'complete') {
    flags.push('unadjusted_price_basis');
  }
  return flags;
}

function latestConsensusFwdEpsBySymbol(
  rawRows: Readonly<Record<string, { readonly fwd?: { readonly eps?: number } }>> | undefined,
): ReadonlyMap<string, number> {
  const out = new Map<string, number>();
  if (!rawRows) return out;
  for (const [sym, row] of Object.entries(rawRows)) {
    const eps = finiteOrNull(row?.fwd?.eps);
    if (eps !== null && eps > 0) out.set(sym.trim().toUpperCase(), eps);
  }
  return out;
}

/** Rank the observed session only. Trailing returns cannot reconstruct yesterday’s factor inputs. */
export function buildScreenerSnapshots(params: {
  readonly snapshotId: string;
  readonly screenerFile: V1ScreenerFile;
  readonly referenceOnly?: boolean;
  readonly registries: ScreenerBuildRegistries;
  readonly tradingHalts?: ScreenerSnapshot['tradingHalts'];
  readonly shortHistories?: Readonly<Record<string, { sessions: number; through: string }>>;
  readonly fallbackAsOf: IsoDay;
  readonly expectedSession?: IsoDay | null;
  readonly historyCloseFallback?: ReadonlyMap<string, number>;
  readonly secQuality?: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  readonly secQuarters?: Readonly<Record<string, string>>;
  readonly secFiscalHistoryData?: Readonly<Record<string, string>>;
  readonly consensusRows?: Readonly<Record<string, { readonly fwd?: { readonly eps?: number } }>>;
}): BuiltScreenerBundle {
  const { snapshotId, screenerFile, registries, fallbackAsOf } = params;
  const fwdEpsBySymbol = latestConsensusFwdEpsBySymbol(params.consensusRows);
  const data = screenerFile.data ?? {};
  const usDbMap = new Map<string, ClassicScreenerDbRow>();
  for (const row of registries.screenerDb) {
    usDbMap.set(row.sym.trim().toUpperCase(), row);
  }
  const { usThemesBySymbol, krThemesByCode } = buildThemeMembershipMaps(registries);

  // A full export timestamp can be Saturday even if the observations are from Friday.
  const observed = asIsoDay(screenerFile.factorSessionDateByMarket?.US) ??
    (screenerFile.asOf?.length === 10 ? asIsoDay(screenerFile.asOf) : null);
  const usSession = observed ?? fallbackAsOf;
  const krSession = asIsoDay(screenerFile.factorSessionDateByMarket?.KR);

  const expandedBySymbol = new Map<string, Record<string, unknown>>();
  const baseRows: ScreenerStockRow[] = [];

  for (const [rawSym, rawRow] of Object.entries(data)) {
    const symbol = rawSym.trim().toUpperCase();
    if (!symbol || !isRecord(rawRow)) continue;

    // Identity-only rows have no quote, no factor defaults and no signal.
    const expanded = params.referenceOnly && !Object.keys(rawRow).length ? {} : expandRowDefaults(rawRow, screenerFile);
    expandedBySymbol.set(symbol, expanded);

    const market = detectMarket(symbol, expanded);
    if (!market) continue;
    const code = market === 'KR' ? symbol.replace(/\.(KS|KQ)$/i, '') : symbol;
    const krEntry = market === 'KR' ? registries.krStockDb[code] : undefined;
    const krRawIssuer = market === 'KR' ? screenerFile.krIssuers?.companies?.[symbol] : undefined;
    const krIssuer = krRawIssuer?.symbol === symbol ? krRawIssuer : undefined;
    const usEntry = market === 'US' ? usDbMap.get(symbol) : undefined;
    const name =
      (market === 'KR' ? krEntry?.name : undefined) ??
      (market === 'KR' ? nonEmptyStringOrNull(krIssuer?.name) : null) ??
      registries.koreanNames[symbol] ??
      usEntry?.name ??
      nonEmptyStringOrNull(expanded.name) ??
      symbol;
    const sector =
      nonEmptyStringOrNull(expanded.sector) ??
      (market === 'KR'
        ? (nonEmptyStringOrNull(krEntry?.sector) ?? mapKrIndustryToSector(krIssuer?.industry))
        : nonEmptyStringOrNull(usEntry?.sector));
    const themes =
      market === 'KR'
        ? (krThemesByCode.get(code) ?? [])
        : (usThemesBySymbol.get(symbol) ?? []);

    const rowAsOf =
      (market === 'KR' ? asIsoDay(expanded.observedAt) : asIsoDay(expanded.factorSessionDate)) ??
      asIsoDay(expanded.factorSessionDate) ??
      (market === 'KR' ? krSession : observed);
    if (!rowAsOf) throw new Error('Missing market observation date for ' + symbol);

    const derivedSessionClose = (() => {
      // Turnover is normalized to USD. Dividing by volume cannot recover KRW.
      if (market !== 'US' || (expanded.currency && expanded.currency !== 'USD')) return null;
      const dv = positiveOrNull(expanded.dollarVolume);
      const lv = positiveOrNull(expanded.lastVolume);
      if (dv === null || lv === null || lv < 100) return null;
      const ratio = dv / lv;
      if (!Number.isFinite(ratio) || ratio <= 0) return null;
      return roundTo(ratio, 2);
    })();
    const price =
      positiveOrNull(expanded.valuationPrice) ??
      positiveOrNull(expanded.price) ??
      positiveOrNull(expanded.lastClose) ??
      positiveOrNull(expanded.close) ??
      positiveOrNull(expanded.p) ??
      (market === 'US' && rowAsOf === usSession ? (params.historyCloseFallback?.get(symbol) ?? null) : null) ??
      derivedSessionClose;
    const rawRet1d = finiteOrNull(expanded.ret1d);
    const ret1w = finiteOrNull(expanded.ret5d);
    const ret1m = finiteOrNull(expanded.ret1m);
    const rawRet3m = finiteOrNull(expanded.ret3m);
    const rawRet6m = finiteOrNull(expanded.ret6m);
    const rawRet12m = finiteOrNull(expanded.ret12m);
    const rawVs50 = finiteOrNull(expanded.pctSma50);
    const rawVs200 = finiteOrNull(expanded.pctSma200);
    const rawPctFrom52wHigh = finiteOrNull(expanded.pctFrom52wHigh);
    const rawPctFrom52wLow = finiteOrNull(expanded.pctFrom52wLow);
    const rawPctFromCloseHigh52w = finiteOrNull(expanded.pctFromCloseHigh52w);
    const rawVolatility = nonNegativeOrNull(expanded.vol);
    const splitCheck = params.referenceOnly
      ? detectUnadjustedSplitCorruption(expanded, rawVolatility, rawRet1d)
      : { emaDiscontinuity: false, corruptVol: false, corruptSingleDay: false };
    const splitCorrupted = splitCheck.emaDiscontinuity || splitCheck.corruptVol || splitCheck.corruptSingleDay;

    const ret1d = splitCheck.corruptSingleDay ? null : rawRet1d;
    const ret3m = splitCheck.emaDiscontinuity ? null : rawRet3m;
    const ret6m = splitCheck.emaDiscontinuity ? null : rawRet6m;
    const ret12m = splitCheck.emaDiscontinuity ? null : rawRet12m;
    const vs50 = splitCheck.emaDiscontinuity ? null : rawVs50;
    const vs200 = splitCheck.emaDiscontinuity ? null : rawVs200;
    const pctFrom52wHigh = splitCheck.emaDiscontinuity ? null : rawPctFrom52wHigh;
    const pctFrom52wLow = splitCheck.emaDiscontinuity ? null : rawPctFrom52wLow;
    const pctFromCloseHigh52w = splitCheck.emaDiscontinuity ? null : rawPctFromCloseHigh52w;
    const high52w = (() => {
      if (splitCheck.emaDiscontinuity) return null;
      const direct = positiveOrNull(expanded.high52w);
      if (direct !== null) return roundTo(direct, market === 'KR' ? 0 : 2);
      if (price !== null && pctFrom52wHigh !== null && pctFrom52wHigh > -99.5) {
        const calc = price / (1 + pctFrom52wHigh / 100);
        if (Number.isFinite(calc) && calc > 0) return roundTo(calc, market === 'KR' ? 0 : 2);
      }
      return null;
    })();
    const low52w = (() => {
      if (splitCheck.emaDiscontinuity) return null;
      const direct = positiveOrNull(expanded.low52w);
      if (direct !== null) return roundTo(direct, market === 'KR' ? 0 : 2);
      if (price !== null && pctFrom52wLow !== null && pctFrom52wLow > -99.5) {
        const calc = price / (1 + pctFrom52wLow / 100);
        if (Number.isFinite(calc) && calc > 0) return roundTo(calc, market === 'KR' ? 0 : 2);
      }
      return null;
    })();
    const rawHeavyDown = finiteOrNull(expanded.heavyDownDays25);
    const heavyDownDays25 = rawHeavyDown !== null && rawHeavyDown >= 0 ? Math.trunc(rawHeavyDown) : null;
    const range52 = (() => {
      if (splitCheck.emaDiscontinuity) return null;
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
    const volatility = splitCorrupted ? null : rawVolatility;
    const rvol20 = nonNegativeOrNull(expanded.rvol20);
    const heldShares = expanded.valuationHeldReason === 'share-class-or-unit-mismatch';
    const mcap = heldShares ? null : computeMarketCap(expanded);
    const rawPe = heldShares ? null : finiteOrNull(expanded.pe);
    const pe = boundedOrNull(rawPe, 0, 1000, false);
    const directFpe = finiteOrNull(expanded.fpe) ?? finiteOrNull(expanded.fwdPe) ?? finiteOrNull(expanded.forwardPe);
    const fwdEps = fwdEpsBySymbol.get(symbol) ?? null;
    const derivedFpe =
      directFpe === null && price !== null && fwdEps !== null && fwdEps > 0
        ? roundTo(price / fwdEps, 2)
        : null;
    const fpe = boundedOrNull(directFpe, 0, 1000, false) ?? (derivedFpe !== null && derivedFpe > 0 && derivedFpe <= 500 ? derivedFpe : null);
    const rawPb = heldShares ? null : finiteOrNull(expanded.pb);
    const pb = boundedOrNull(rawPb, 0, 500, false);
    const krDart = market === 'KR' ? krDartFundamentals(krIssuer, rowAsOf) : null;
    const rawRoe = finiteOrNull(expanded.roe);
    const roe = boundedOrNull(rawRoe, -500, 500) ?? krDart?.roe ?? null;
    const rawMargin = finiteOrNull(expanded.margin);
    const margin = boundedOrNull(rawMargin, -500, 100) ?? krDart?.netMargin ?? null;
    const fiscal = fiscalMargins(market === 'US' ? params.secFiscalHistoryData?.[symbol] : undefined,
      rowAsOf, params.secQuality?.[symbol], params.secQuarters?.[symbol]);
    const rawOpMargin = finiteOrNull(expanded.opMargin);
    const opMargin = boundedOrNull(rawOpMargin, -200, 100) ?? fiscal.operating ?? krDart?.opMargin ?? null;
    const revGrowth = boundedOrNull(finiteOrNull(expanded.revGrowth), -100, 1000);
    const fcfMargin = boundedOrNull(finiteOrNull(expanded.fcfMargin), -200, 100) ?? fiscal.fcf;
    const vcpScore = clampOrNull(expanded.vcpScore, 0, 100);
    const vcpStage = nonEmptyStringOrNull(expanded.vcpStage);
    const rawBreakout = finiteOrNull(expanded.breakoutAgo);
    // In v1, breakoutAgo === 10 (BREAKOUT_SCAN_SESSIONS) is a sentinel for "no breakout in last 10 sessions".
    const breakoutAgo = rawBreakout !== null && rawBreakout >= 0 && rawBreakout < 10 ? Math.trunc(rawBreakout) : null;
    const fundamentalPeriodEnd =
      asIsoDay(expanded.fundamentalPeriodEnd) ??
      asIsoDay(expanded.marginThrough) ??
      asIsoDay(expanded.peEarningsThrough) ??
      asIsoDay(expanded.pbEquityThrough) ??
      asIsoDay(expanded.revGrowthThrough) ??
      krDart?.periodEnd ??
      null;
    const adjustedCloseStatus = splitCorrupted ? 'raw' : deriveAdjustedStatus(expanded.adjustedCloseStatus);

    const peOneOff = expanded.peOneOff === true || undefined;
    const peLoss =
      expanded.peLoss === true ||
      (rawPe !== null && rawPe <= 0) ||
      (rawMargin !== null && rawMargin < 0) ||
      krDart?.peLoss === true ||
      undefined;
    const pbDeficit =
      expanded.pbDeficit === true ||
      (rawPb !== null && rawPb <= 0) ||
      krDart?.pbDeficit === true ||
      undefined;
    const initialCautionFlags = params.referenceOnly
      ? buildReferenceCautionFlags({
          peOneOff,
          peLoss,
          pbDeficit,
          pe,
          pb,
          roe,
          netMargin: margin,
          rsi,
          vs50,
          adrPct,
          ret1w,
          adjustedCloseStatus,
        })
      : [];

    const rawRets = Array.isArray(expanded.rets)
      ? expanded.rets.filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
      : [];
    const recentRets = rawRets.length > 0 ? rawRets.slice(-20).map((v) => roundTo(v, 2)) : undefined;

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
      high52w,
      low52w,
      pctFrom52wHigh,
      pctFromCloseHigh52w,
      heavyDownDays25,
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
      cautionFlags: initialCautionFlags,
      asOf: rowAsOf,
      ...(recentRets ? { rets: recentRets } : {}),
      ...(adjustedCloseStatus ? { adjustedCloseStatus } : {}),
      fundamentalPeriodEnd,
      ...(peOneOff ? { peOneOff } : {}),
      ...(peLoss ? { peLoss } : {}),
      ...(pbDeficit ? { pbDeficit } : {}),
    });
  }

  const ranks = params.referenceOnly ? null : applyRanks(baseRows, expandedBySymbol, { US: observed, KR: krSession });
  const rankedCoreRows = !ranks ? baseRows.map(row => ({ ...row, referenceOnly: true })) : ranks.rows.sort((a, b) => {
    const ar = a.rankPercentile ?? -1;
    const br = b.rankPercentile ?? -1;
    if (ar !== br) return br - ar;
    return a.symbol.localeCompare(b.symbol);
  });

  const retDatesByMarket: Record<string, IsoDay[]> = {};
  for (const [mKey, rawDates] of Object.entries(screenerFile.retDatesByMarket ?? {})) {
    if (!Array.isArray(rawDates)) continue;
    const valid = rawDates.map((d) => asIsoDay(d)).filter((d): d is IsoDay => d !== null).slice(-20);
    if (valid.length > 0) retDatesByMarket[mKey.toUpperCase()] = valid;
  }

  // These dates explain why a listing has no rank. Never add them to the factor universe.
  const shortHistories = Object.entries(params.shortHistories ?? {}).flatMap(([symbol, obs]) => {
    const through = asIsoDay(obs?.through);
    return through && through <= usSession && Number.isInteger(obs.sessions) && obs.sessions > 0 && obs.sessions < 30
      && !screenerFile.data?.[symbol] ? [{ symbol, through, sessions: obs.sessions }] : [];
  });
  const core = ScreenerSnapshotSchema.parse({
    tradingHalts: params.tradingHalts,
    ...(shortHistories.length ? { shortHistories } : {}),
    schemaVersion: SNAPSHOT_SCHEMA_VERSION,
    snapshotId,
    market: 'US',
    asOf: usSession,
    previousAsOf: null,
    modelVersion: FACTOR_RANKS_MODEL_VERSION,
    activeFactors: ranks?.activeFactors,
    freshness: gradeClose('US', observed, params.expectedSession === undefined ? fallbackAsOf : params.expectedSession),
    funnel: buildFunnel(rankedCoreRows),
    ...(Object.keys(retDatesByMarket).length > 0 ? { retDatesByMarket } : {}),
    rows: rankedCoreRows,
  });

  return { core, expandedBySymbol };
}
