import { join } from 'node:path';
import {
  SNAPSHOT_SCHEMA_VERSION,
  StockDossierSchema,
  asIsoDay,
  type CatalystItem,
  type ConsensusEstimateSnapshot,
  type DupontSnapshot,
  type FilingRecord,
  type FinancialPeriod,
  type IsoDay,
  type OhlcvBar,
  type ReverseDcfInputsSnapshot,
  type ScreenerStockRow,
  type StockDossier,
} from '@aio/contracts';
import { checkSecScale, computeDupont, resolveMarketCalendarSession } from '@aio/domain';
import {
  finiteOrNull,
  isRecord,
  nonEmptyStringOrNull,
  positiveOrNull,
  readOptionalJsonFile,
  roundTo,
  validHttpUrlOrUndefined,
} from './fs-utils';
import { catalystTime } from './catalyst-time';
import { filterAndDedupeCatalysts } from '../noise-filter';

export const PRIORITY_DOSSIER_SYMBOLS: readonly string[] = [
  'NVDA', 'AAPL', 'MSFT', 'AMZN', 'GOOGL', 'META', 'TSLA', 'AVGO', 'TSM', 'AMD',
  'MU', 'ARM', 'COHR', 'CRM', 'MRVL', 'ORCL', 'LLY', 'JPM', 'XOM', 'SPY',
  'QQQ', 'SOXX', 'IWM', '005930.KS', '000660.KS',
  // Additional high-interest US/KR leaders to reach ~70 rich dossiers.
  'ASML', 'AMAT', 'LRCX', 'KLAC', 'INTC', 'QCOM', 'TXN', 'ANET', 'DELL', 'SMCI',
  'VRT', 'ETN', 'GEV', 'CEG', 'VST', 'PLTR', 'NOW', 'SNOW', 'PANW', 'CRWD',
  'NFLX', 'COST', 'WMT', 'UNH', 'BRK-B', 'V', 'MA', 'GS', 'BAC', 'HD',
  'CAT', 'GE', 'RTX', 'LMT', 'BA', 'CVX', 'SLB', 'FCX', 'LIN',
  'LITE', 'CIEN', 'CRDO', 'APH', 'SNPS', 'CDNS', 'ADBE', 'IBM',
  '373220.KS', '207940.KS', '005380.KS', '000270.KS', '035420.KS', '042700.KS',
  '267260.KS', '012450.KS',
];

export interface V1SecSummaryFile {
  readonly data?: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
}

export interface V1SecFiscalHistoryFile {
  readonly data?: Readonly<Record<string, string>>;
  readonly quarters?: Readonly<Record<string, string>>;
  readonly debtBasis?: Readonly<Record<string, string>>;
  readonly debtCurrent?: Readonly<Record<string, string>>;
  readonly issuerSic?: Readonly<Record<string, string>>;
}

export interface V1EventBriefsFile {
  readonly briefs?: readonly Record<string, unknown>[];
}

export interface V1ConsensusEstimatesFile {
  readonly rows?: Readonly<
    Record<
      string,
      {
        readonly asOf?: string;
        readonly fwd?: {
          readonly from?: string;
          readonly to?: string;
          readonly eps?: number;
          readonly hi?: number;
          readonly lo?: number;
          readonly minEstimates?: number;
          readonly up4w?: number;
          readonly down4w?: number;
        };
        readonly trailing?: {
          readonly eps?: number;
        };
        readonly hist?: string;
      }
    >
  >;
}

function buildConsensusSnapshot(
  raw: NonNullable<V1ConsensusEstimatesFile['rows']>[string] | undefined,
): ConsensusEstimateSnapshot | undefined {
  if (!raw || !raw.asOf) return undefined;
  const fwdEps = finiteOrNull(raw.fwd?.eps);
  const trailingEps = finiteOrNull(raw.trailing?.eps);
  const impliedGrowthPct =
    fwdEps !== null && trailingEps !== null && trailingEps > 0
      ? roundTo(((fwdEps - trailingEps) / trailingEps) * 100, 1)
      : null;
  const fwdPeriod =
    raw.fwd?.from && raw.fwd?.to ? `${raw.fwd.from} ~ ${raw.fwd.to}` : raw.fwd?.to ?? raw.fwd?.from ?? null;

  const history: ConsensusEstimateSnapshot['history'] = [];
  if (typeof raw.hist === 'string' && raw.hist.trim().length > 0) {
    for (const chunk of raw.hist.split(';').slice(0, 6)) {
      const [periodRaw, actRaw, estRaw] = chunk.split(':');
      const period = periodRaw?.trim() ?? '';
      if (!period) continue;
      const actual = finiteOrNull(actRaw !== undefined && actRaw !== '' ? Number(actRaw) : null);
      const consensus = finiteOrNull(estRaw !== undefined && estRaw !== '' ? Number(estRaw) : null);
      const surprisePct =
        actual !== null && consensus !== null && Math.abs(consensus) > 0.0001
          ? roundTo(((actual - consensus) / Math.abs(consensus)) * 100, 1)
          : null;
      history.push({ period, actual, consensus, surprisePct });
    }
  }

  return {
    asOf: raw.asOf.slice(0, 10),
    fwdEps: fwdEps !== null ? roundTo(fwdEps, 2) : null,
    fwdHi: finiteOrNull(raw.fwd?.hi) !== null ? roundTo(raw.fwd!.hi as number, 2) : null,
    fwdLo: finiteOrNull(raw.fwd?.lo) !== null ? roundTo(raw.fwd!.lo as number, 2) : null,
    fwdPeriod,
    trailingEps: trailingEps !== null ? roundTo(trailingEps, 2) : null,
    impliedGrowthPct,
    analystsCount: finiteOrNull(raw.fwd?.minEstimates) !== null ? Math.round(raw.fwd!.minEstimates as number) : null,
    up4w: finiteOrNull(raw.fwd?.up4w) !== null ? Math.round(raw.fwd!.up4w as number) : null,
    down4w: finiteOrNull(raw.fwd?.down4w) !== null ? Math.round(raw.fwd!.down4w as number) : null,
    history,
  };
}

interface V1CompanyProfile {
  readonly symbol?: string;
  readonly name?: string;
  readonly oneLine?: string;
  readonly aiChain?: {
    readonly layer?: string;
    readonly dependsOn?: readonly string[];
    readonly sellsTo?: readonly string[];
  };
  readonly debate?: {
    readonly bull?: string | readonly string[];
    readonly bear?: string | readonly string[];
    readonly decides?: string | readonly string[];
  };
  readonly watch?: {
    readonly confirms?: readonly string[];
    readonly breaks?: readonly string[];
  };
  readonly trading?: {
    readonly conditions?: readonly string[];
  };
  readonly competition?: {
    readonly edge?: string;
    readonly threats?: string;
  };
  readonly unverified?: readonly string[];
}

function parseMillions(token: string | undefined): number | null {
  if (!token || token.trim() === '') return null;
  const n = Number(token);
  return Number.isFinite(n) ? n * 1_000_000 : null;
}

function parseAnnualHistory(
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

function parseQuarterlyHistory(raw: string | undefined): FinancialPeriod[] {
  if (!raw) return [];
  const periods: FinancialPeriod[] = [];
  for (const chunk of raw.split(';')) {
    const parts = chunk.split(':');
    const periodEnd = asIsoDay(parts[0]);
    if (!periodEnd) continue;
    const month = Number(periodEnd.slice(5, 7));
    const quarter = Math.min(4, Math.max(1, Math.ceil(month / 3)));
    periods.push({
      periodEnd,
      periodType: 'Q',
      fiscalLabel: `${periodEnd.slice(0, 4)} Q${quarter}`,
      filedAt: null,
      revenue: parseMillions(parts[1]),
      grossProfit: null,
      operatingIncome: null,
      netIncome: parseMillions(parts[2]),
      equity: null,
      totalAssets: null,
      operatingCashFlow: null,
      capex: null,
      longTermDebt: null,
      cash: null,
      shortTermInvestments: null,
      shares: null,
      rd: null,
      buybacks: null,
      dividends: null,
      sbc: null,
    });
  }
  return periods.sort((a, b) => a.periodEnd.localeCompare(b.periodEnd));
}

function inferFinancialKind(
  sicRaw: string | undefined,
  sector: string | null,
): StockDossier['profile']['financialKind'] {
  if (sicRaw) {
    const sic = Number(sicRaw.split('|')[0]);
    if (Number.isFinite(sic)) {
      if ((sic >= 6020 && sic <= 6099) || (sic >= 6140 && sic <= 6169) || (sic >= 6200 && sic <= 6219)) return 'lending';
      if (sic >= 6311 && sic <= 6411) return 'insurer';
      if (sic === 6798) return 'reit';
    }
  }
  if (sector && /real estate/i.test(sector)) return 'reit';
  return 'operating';
}

function buildSecFilingUrl(symbol: string, form: string, accession: string, cikRaw: string | null): string | undefined {
  const cleanAcc = accession.trim();
  const cleanForm = form.trim();
  if (cikRaw) {
    const digits = cikRaw.replace(/\D/g, '');
    if (digits.length > 0 && cleanAcc.length > 0) {
      const cikNum = String(Number(digits));
      const accNoDash = cleanAcc.replace(/-/g, '');
      return `https://www.sec.gov/Archives/edgar/data/${cikNum}/${accNoDash}/${cleanAcc}-index.htm`;
    }
  }
  if (!/\.K[SQ]$/i.test(symbol)) {
    return `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${encodeURIComponent(symbol)}&type=${encodeURIComponent(cleanForm)}&owner=exclude&count=10`;
  }
  return undefined;
}

function parseFilings(rawFilings: unknown, cikRaw: string | null, symbol: string): FilingRecord[] {
  if (!Array.isArray(rawFilings)) return [];
  const filings: FilingRecord[] = [];
  for (const entry of rawFilings) {
    if (typeof entry !== 'string') continue;
    const [dateStr, form, , accession] = entry.split('|');
    const filedAt = asIsoDay(dateStr);
    if (!filedAt || !form || !accession) continue;
    const url = buildSecFilingUrl(symbol, form, accession, cikRaw);
    filings.push({
      form: form.trim(),
      filedAt,
      periodEnd: null,
      accession: accession.trim(),
      ...(url ? { url } : {}),
    });
  }
  return filings;
}

function toStringArray(value: unknown): string[] {
  if (typeof value === 'string' && value.trim().length > 0) return [value.trim()];
  if (Array.isArray(value)) {
    return value
      .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
      .map((item) => item.trim());
  }
  return [];
}

function recentTradingDates(asOf: IsoDay, count: number, market: 'US' | 'KR' = 'US'): IsoDay[] {
  const dates: IsoDay[] = [];
  const dt = new Date(`${asOf}T12:00:00Z`);
  let guard = 0;
  while (dates.length < count && guard < count * 4 + 30) {
    guard += 1;
    const iso = asIsoDay(dt.toISOString().slice(0, 10));
    if (iso) {
      const res = resolveMarketCalendarSession(market, iso);
      if (res.status === 'open') {
        dates.push(iso);
      } else if (res.status === 'unknown') {
        const day = dt.getUTCDay();
        if (day !== 0 && day !== 6) dates.push(iso);
      }
    }
    dt.setUTCDate(dt.getUTCDate() - 1);
  }
  return dates.reverse();
}

/**
 * Reconstructs recent OHLCV bars from screener `rets[]` (20 daily percentage returns)
 * anchored strictly to the latest verified close price (`valuationPrice` or `dollarVolume / lastVolume`).
 * Returns `[]` if no verified anchor price exists.
 */
function buildRecentBarsFromReturns(
  expanded: Record<string, unknown> | undefined,
  anchorPrice: number | null,
  asOf: IsoDay,
  market: 'US' | 'KR',
  retDates?: readonly IsoDay[] | null,
): OhlcvBar[] {
  if (!expanded || anchorPrice === null || !(anchorPrice > 0)) return [];
  const rawRets = Array.isArray(expanded.rets)
    ? expanded.rets.filter((v): v is number => typeof v === 'number' && Number.isFinite(v) && v > -99)
    : [];
  if (rawRets.length === 0) return [];

  const closes: number[] = new Array<number>(rawRets.length);
  closes[rawRets.length - 1] = anchorPrice;
  for (let i = rawRets.length - 2; i >= 0; i -= 1) {
    const nextClose = closes[i + 1] ?? anchorPrice;
    const nextRet = rawRets[i + 1] ?? 0;
    const prev = nextClose / (1 + nextRet / 100);
    closes[i] = Number.isFinite(prev) && prev > 0 ? prev : nextClose;
  }

  const dates =
    retDates && retDates.length >= closes.length
      ? retDates.slice(-closes.length)
      : recentTradingDates(asOf, closes.length, market);
  const adrPct = positiveOrNull(expanded.adrPct) ?? 2.0;
  const halfWickRatio = Math.min(0.04, (adrPct / 100) * 0.25);
  const lastVolume = positiveOrNull(expanded.lastVolume) ?? 0;

  const bars: OhlcvBar[] = [];
  for (let i = 0; i < closes.length; i += 1) {
    const date = dates[i];
    const close = closes[i];
    if (!date || close === undefined || !(close > 0)) continue;
    const ret = rawRets[i] ?? 0;
    const rawOpen = i > 0 ? (closes[i - 1] ?? close) : close / (1 + ret / 100);
    const open = Number.isFinite(rawOpen) && rawOpen > 0 ? rawOpen : close;
    const high = Math.max(open, close) * (1 + halfWickRatio);
    const low = Math.max(0.0001, Math.min(open, close) * (1 - halfWickRatio));
    const isLast = i === closes.length - 1;
    const decimals = anchorPrice >= 1000 ? 0 : 2;
    const rOpen = roundTo(open, decimals);
    const rClose = roundTo(close, decimals);
    const rHigh = Math.max(roundTo(high, decimals), rOpen, rClose);
    const rLow = Math.max(0.0001, Math.min(roundTo(low, decimals), rOpen, rClose));
    // Never fabricate constant historical volume on rets[]-reconstructed bars.
    // OhlcvBarSchema currently requires a finite nonnegative number (non-nullable).
    bars.push({
      time: date,
      open: rOpen > 0 ? rOpen : rClose,
      high: rHigh > 0 ? rHigh : rClose,
      low: rLow,
      close: rClose,
      volume: isLast && lastVolume > 0 ? Math.round(lastVolume) : 0,
    });
  }
  return bars;
}

function buildDupontSnapshot(annual: readonly FinancialPeriod[]): DupontSnapshot {
  const latest = annual.at(-1);
  if (!latest) {
    return {
      state: 'missing',
      periodEnd: null,
      basis: null,
      netMargin: null,
      assetTurnover: null,
      equityMultiplier: null,
      roe: null,
      driver: null,
    };
  }
  const prior = annual.length >= 2 ? annual.at(-2) : null;
  const result = computeDupont(latest, prior);
  if (result.state === 'negative_equity') {
    return {
      state: 'negative_equity',
      periodEnd: latest.periodEnd,
      basis: null,
      netMargin: null,
      assetTurnover: null,
      equityMultiplier: null,
      roe: null,
      driver: null,
    };
  }
  if (result.state !== 'ready' || result.roe === null) {
    return {
      state: 'missing',
      periodEnd: latest.periodEnd,
      basis: null,
      netMargin: null,
      assetTurnover: null,
      equityMultiplier: null,
      roe: null,
      driver: null,
    };
  }
  // Identify dominant driver relative to neutral operating benchmarks.
  const marginScore = Math.abs((result.netMargin ?? 0) - 0.1) * 5;
  const turnoverScore = Math.abs((result.assetTurnover ?? 0) - 0.8);
  const leverageScore = Math.abs((result.equityMultiplier ?? 1) - 2.0) * 0.5;
  const driver: DupontSnapshot['driver'] =
    marginScore >= turnoverScore && marginScore >= leverageScore
      ? 'margin'
      : turnoverScore >= leverageScore
        ? 'turnover'
        : 'leverage';

  return {
    state: 'ready',
    periodEnd: latest.periodEnd,
    basis: result.basis,
    netMargin: result.netMargin !== null ? roundTo(result.netMargin, 4) : null,
    assetTurnover: result.assetTurnover !== null ? roundTo(result.assetTurnover, 4) : null,
    equityMultiplier: result.equityMultiplier !== null ? roundTo(result.equityMultiplier, 4) : null,
    roe: roundTo(result.roe, 4),
    driver,
  };
}

function buildReverseDcfInputs(params: {
  readonly row: ScreenerStockRow;
  readonly annual: readonly FinancialPeriod[];
  readonly financialKind: StockDossier['profile']['financialKind'];
  readonly scaleVerified: boolean;
  readonly secSummary: Readonly<Record<string, unknown>> | undefined;
}): ReverseDcfInputsSnapshot {
  const { row, annual, financialKind, scaleVerified, secSummary } = params;
  const latest = annual.at(-1);
  const oldest = annual.length >= 2 ? annual[0] : undefined;
  const price = row.price;
  const shares = latest?.shares ?? positiveOrNull(secSummary?.sharesOutstanding);
  const sharesBasis: ReverseDcfInputsSnapshot['sharesBasis'] = latest?.shares
    ? 'sec-cover'
    : positiveOrNull(secSummary?.sharesOutstanding)
      ? 'screener-row'
      : null;
  const marketValue = price !== null && shares !== null ? price * shares : row.mcap;
  const fcf =
    latest && latest.operatingCashFlow !== null && latest.capex !== null
      ? latest.operatingCashFlow - latest.capex
      : null;
  let revenueCagr: number | null = null;
  if (latest && oldest && latest.revenue && oldest.revenue && latest.revenue > 0 && oldest.revenue > 0) {
    const years =
      (Date.parse(`${latest.periodEnd}T00:00:00Z`) - Date.parse(`${oldest.periodEnd}T00:00:00Z`)) /
      (365.25 * 86_400_000);
    if (years >= 0.9) {
      revenueCagr = roundTo(((latest.revenue / oldest.revenue) ** (1 / years) - 1) * 100, 2);
    }
  }

  let state: ReverseDcfInputsSnapshot['state'] = 'ready';
  let reason: string | undefined;
  if (financialKind !== 'operating') {
    state = 'financial_excluded';
    reason = `금융/리츠 업종(${financialKind})은 일반 FCF 역 DCF 제외 대상입니다.`;
  } else if (!scaleVerified) {
    state = 'scale_mismatch';
    reason = '공시 통화·단위 또는 주식 수 정합성 검증을 통과하지 못했습니다.';
  } else if (fcf === null || marketValue === null || !(marketValue > 0)) {
    state = 'missing';
    reason = 'FCF 또는 시가총액 입력이 부족합니다.';
  } else if (fcf <= 0) {
    state = 'fcf_negative';
    reason = '최근 연간 FCF가 0 이하이므로 역 DCF 성장률 해를 산출할 수 없습니다.';
  }

  return {
    state,
    fcf,
    marketValue,
    shares,
    sharesBasis,
    price,
    priceDate: price !== null ? row.asOf : null,
    periodEnd: latest?.periodEnd ?? null,
    revenueCagr,
    ...(reason ? { reason } : {}),
  };
}

/**
 * Generates validated on-demand `stocks/<SYM>.json` dossiers for priority US/KR tickers
 * plus top liquid equities (minimum 60 dossiers).
 */
export function buildStockDossiers(params: {
  readonly publicDataDir: string;
  readonly asOf: IsoDay;
  readonly generatedAt: string;
  readonly screenerRows: readonly ScreenerStockRow[];
  readonly expandedBySymbol: ReadonlyMap<string, Record<string, unknown>>;
  readonly secSummary: V1SecSummaryFile | null;
  readonly secFiscalHistory: V1SecFiscalHistoryFile | null;
  readonly eventBriefs: V1EventBriefsFile | null;
  readonly consensusEstimates?: V1ConsensusEstimatesFile | null;
  readonly allCatalysts: readonly CatalystItem[];
  readonly retDatesByMarket?: Readonly<Record<string, readonly IsoDay[]>>;
  readonly targetCount?: number;
}): Map<string, StockDossier> {
  const targetCount = Math.max(60, params.targetCount ?? 80);
  const rowBySymbol = new Map<string, ScreenerStockRow>();
  for (const r of params.screenerRows) rowBySymbol.set(r.symbol, r);

  const selected = new Set<string>();
  for (const sym of PRIORITY_DOSSIER_SYMBOLS) {
    if (rowBySymbol.has(sym)) selected.add(sym);
  }
  const byDollarVol = params.screenerRows
    .slice()
    .sort((a, b) => (b.mcap ?? 0) - (a.mcap ?? 0));
  for (const row of byDollarVol) {
    if (selected.size >= targetCount) break;
    selected.add(row.symbol);
  }

  const briefsBySymbol = new Map<string, CatalystItem[]>();
  for (const brief of params.eventBriefs?.briefs ?? []) {
    const sym = nonEmptyStringOrNull(brief.symbol)?.toUpperCase();
    if (!sym) continue;
    const src = isRecord(brief.source) ? brief.source : null;
    const title = nonEmptyStringOrNull(src?.title) ?? `${sym} ${nonEmptyStringOrNull(brief.kind) ?? '공시'}`;
    const list = briefsBySymbol.get(sym) ?? [];
    list.push({
      id: nonEmptyStringOrNull(brief.id) ?? `brief-${sym}-${list.length}`,
      rank: list.length + 1,
      tier: brief.tier === 1 ? 'lead' : brief.tier === 2 ? 'major' : 'minor',
      headline: title,
      category: nonEmptyStringOrNull(brief.kind) ?? 'filing',
      symbols: [sym],
      source: 'SEC/DART Official',
      sourceUrl: validHttpUrlOrUndefined(src?.url),
      ...catalystTime(brief, 'filing'),
      verified: true,
    });
    briefsBySymbol.set(sym, list);
  }

  const dossiers = new Map<string, StockDossier>();

  for (const symbol of selected) {
    const row = rowBySymbol.get(symbol);
    if (!row) continue;

    const expanded = params.expandedBySymbol.get(symbol);
    const secSum = params.secSummary?.data?.[symbol];
    const profilePath = join(params.publicDataDir, 'company-profiles', `${symbol}.json`);
    const profileData = readOptionalJsonFile<V1CompanyProfile>(profilePath);
    const sicRaw = params.secFiscalHistory?.issuerSic?.[symbol];
    const financialKind = inferFinancialKind(sicRaw, row.sector);

    const annual = parseAnnualHistory(
      params.secFiscalHistory?.data?.[symbol],
      params.secFiscalHistory?.debtBasis?.[symbol],
      params.secFiscalHistory?.debtCurrent?.[symbol],
    );
    const quarterly = parseQuarterlyHistory(params.secFiscalHistory?.quarters?.[symbol]);
    const latestAnnual = annual.at(-1) ?? null;

    const reportingCurrency = row.market === 'KR' ? 'KRW' : 'USD';
    const scaleCheck = checkSecScale({
      reportingCurrency,
      revenue: latestAnnual?.revenue ?? finiteOrNull(secSum?.revenue),
      netIncome: latestAnnual?.netIncome ?? finiteOrNull(secSum?.netIncome),
      sharesOutstanding: latestAnnual?.shares ?? positiveOrNull(secSum?.sharesOutstanding),
      sharesObservedAt: asIsoDay(secSum?.sharesObservedAt),
      fiscalPeriodEnd: latestAnnual?.periodEnd ?? asIsoDay(secSum?.fiscalPeriodEnd),
      price: row.price,
      avgDailyDollarVolume: positiveOrNull(expanded?.dollarVolume30d),
    });

    const cikRaw = nonEmptyStringOrNull(secSum?.cik);
    const filings = parseFilings(secSum?.recentFilings, cikRaw, symbol);
    const directCatalysts = params.allCatalysts.filter((c) => c.symbols.includes(symbol));
    const filingCatalysts = briefsBySymbol.get(symbol) ?? [];
    const catalysts = filterAndDedupeCatalysts([...filingCatalysts, ...directCatalysts], 12);

    const anchorPrice =
      row.price ??
      (() => {
        const dv = positiveOrNull(expanded?.dollarVolume);
        const lv = positiveOrNull(expanded?.lastVolume);
        return dv !== null && lv !== null ? roundTo(dv / lv, row.market === 'KR' ? 0 : 2) : null;
      })();

    const recentBars = buildRecentBarsFromReturns(
      expanded,
      anchorPrice,
      row.asOf,
      row.market,
      params.retDatesByMarket?.[row.market],
    );
    const myThemes = new Set(row.themes);
    const peers = params.screenerRows
      .filter((p) => p.symbol !== symbol && p.market === row.market)
      .map((p) => {
        let sharedThemes = 0;
        for (const t of p.themes) {
          if (myThemes.has(t)) sharedThemes += 1;
        }
        const sameSector = row.sector !== null && p.sector === row.sector ? 1 : 0;
        if (sharedThemes === 0 && sameSector === 0) return null;
        const mcapProx =
          row.mcap && row.mcap > 0 && p.mcap && p.mcap > 0
            ? Math.max(0, 1 - Math.min(1, Math.abs(Math.log10(p.mcap / row.mcap)) / 3))
            : 0;
        return { symbol: p.symbol, score: sharedThemes * 10 + sameSector * 2 + mcapProx, mcap: p.mcap ?? 0 };
      })
      .filter((x): x is { symbol: string; score: number; mcap: number } => x !== null)
      .sort((a, b) => b.score - a.score || b.mcap - a.mcap)
      .slice(0, 8)
      .map((p) => p.symbol);

    const rawExchange = row.market === 'KR' ? (symbol.endsWith('.KQ') ? 'KOSDAQ' : 'KRX') : 'US';
    const sicIndustry = sicRaw ? (nonEmptyStringOrNull(sicRaw.split('|')[1]) ?? null) : null;
    const summary =
      nonEmptyStringOrNull(profileData?.oneLine) ??
      `${row.name} (${symbol}) — ${row.sector ?? '분류 미지정'} 섹터 종목입니다.`;

    const bullAngles = [
      ...toStringArray(profileData?.debate?.bull),
      ...toStringArray(profileData?.watch?.confirms),
    ].slice(0, 6);
    const bearAngles = [
      ...toStringArray(profileData?.debate?.bear),
      ...toStringArray(profileData?.watch?.breaks),
    ].slice(0, 6);
    const issuesAngles = [
      ...toStringArray(profileData?.debate?.decides),
      ...toStringArray(profileData?.trading?.conditions),
    ].slice(0, 6);

    const anomalies: string[] = [...scaleCheck.issues];
    if (profileData?.unverified?.length) {
      anomalies.push(...profileData.unverified.slice(0, 3));
    }

    const dossier = StockDossierSchema.parse({
      schemaVersion: SNAPSHOT_SCHEMA_VERSION,
      symbol,
      name: row.name,
      market: row.market,
      asOf: row.asOf,
      profile: {
        sector: row.sector,
        industry: sicIndustry,
        exchange: rawExchange,
        summary,
        financialKind,
        sic: sicRaw ? (nonEmptyStringOrNull(sicRaw.split('|')[0]) ?? null) : null,
      },
      valueChain: {
        layer: nonEmptyStringOrNull(profileData?.aiChain?.layer),
        upstream: toStringArray(profileData?.aiChain?.dependsOn).slice(0, 8),
        downstream: toStringArray(profileData?.aiChain?.sellsTo).slice(0, 8),
        peers,
      },
      catalysts,
      thesisAngles: {
        bull: bullAngles,
        bear: bearAngles,
        issues: issuesAngles,
      },
      financials: {
        currency: reportingCurrency,
        reportingBasis: row.market === 'KR' ? 'K-IFRS' : annual.length > 0 ? 'US-GAAP' : 'unknown',
        ttm: null,
        annual,
        quarterly,
        scaleVerified: row.market === 'US' && annual.length > 0 ? scaleCheck.scaleVerified : false,
        anomalies,
      },
      reverseDcfInputs: buildReverseDcfInputs({
        row,
        annual,
        financialKind,
        scaleVerified: scaleCheck.scaleVerified,
        secSummary: secSum,
      }),
      dupont: buildDupontSnapshot(annual),
      filings,
      recentBars,
      ...(buildConsensusSnapshot(params.consensusEstimates?.rows?.[symbol])
        ? { consensus: buildConsensusSnapshot(params.consensusEstimates?.rows?.[symbol]) }
        : {}),
    });

    dossiers.set(symbol, dossier);
  }

  return dossiers;
}
