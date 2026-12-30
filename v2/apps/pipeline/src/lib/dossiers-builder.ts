import { supplementClinicalAI } from './clinical-ai';
import { researchDetails } from './research-details';
import { inconsistentRevenue, quarterEvidence } from './quarter-evidence';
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

export interface KrIssuers {
  readonly companies?: Record<string, {
    symbol: string; name: string; industry?: string; products?: string; listed?: string; asOf: string;
    statement?: { receipt: string; periodEnd: string; asOf: string; revenue?: number; operatingIncome?: number;
      netIncome?: number; assets?: number; equity?: number; liabilities?: number };
  }>;
}

export interface V1SecSummaryFile {
  readonly issuerSic?: Record<string, { sic?: string; description?: string }>;
  readonly recordDefaults?: Readonly<Record<string, unknown>>;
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

interface V1CompanyProfile extends Record<string, unknown> {
  readonly symbol?: string;
  readonly name?: string;
  readonly oneLine?: string;
  readonly aiChain?: {
    readonly layer?: string;
    readonly dependsOn?: readonly string[];
    readonly sellsTo?: readonly string[];
  };
  readonly debate?: {
    readonly question?: string;
    readonly bull?: string | readonly string[];
    readonly bear?: string | readonly string[];
    readonly decides?: unknown;
  };
  readonly watch?: {
    readonly keyNumbers?: readonly unknown[];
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
  const shares = scaleVerified ? latest?.shares ?? positiveOrNull(secSummary?.sharesOutstanding) : null;
  const sharesBasis: ReverseDcfInputsSnapshot['sharesBasis'] = !shares ? null : latest?.shares
    ? 'sec-cover'
    : positiveOrNull(secSummary?.sharesOutstanding)
      ? 'screener-row'
      : null;
  const marketValue = !scaleVerified ? null : price !== null && shares !== null ? price * shares : row.mcap;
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
  } else if (!latest) {
    state = 'missing';
    reason = '연간 현금흐름 자료가 없습니다.';
  } else if (fcf === null) {
    state = 'missing';
    reason = '영업현금흐름과 설비투자가 함께 확인되지 않아 역DCF를 계산하지 않았습니다.';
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

// Preserve editorial research as dated, cited narrative. No profile number enters a model.
function researchNotes(profile: V1CompanyProfile | null): StockDossier['research'] {
  const asOf = asIsoDay(profile?.researchedAt);
  if (!profile || !asOf || !Array.isArray(profile.sources)) return;
  const sources = profile.sources.flatMap((source) => {
    if (!isRecord(source)) return [];
    const id = nonEmptyStringOrNull(source.id);
    const url = validHttpUrlOrUndefined(source.url);
    const title = nonEmptyStringOrNull(source.title) ?? nonEmptyStringOrNull(source.publisher);
    return id && title && url ? [{ id, title, url }] : [];
  });
  const ids = new Set(sources.map((s) => s.id));
  const sections = ['moneyFlow', 'moat', 'sell', 'competition', 'strategy', 'governance', 'bull', 'bear',
    'earnings', 'useOfCash', 'design', 'make', 'aiChain'].flatMap((key) => {
    const item: unknown = key === 'bull' || key === 'bear' ? profile.debate?.[key] : profile[key];
    if (!isRecord(item)) return [];
    const text = nonEmptyStringOrNull(item.text ?? item.line);
    const references = toStringArray(item.src).filter((id) => ids.has(id));
    if (!text || !references.length) return [];
    const insight = key === 'aiChain' ? {
      position: nonEmptyStringOrNull(item.position),
      exposure: nonEmptyStringOrNull(item.aiRevenue),
      upside: nonEmptyStringOrNull(item.upside),
      risk: nonEmptyStringOrNull(item.risk),
    } : undefined;
    return [{ key, text, references, ...(insight ? { insight } : {}) }];
  });
  if (!sections.length) return;
  const question = isRecord(profile.debate) ? nonEmptyStringOrNull(profile.debate.question) : null;
  const watch = isRecord(profile.watch) && Array.isArray(profile.watch.keyNumbers)
    ? profile.watch.keyNumbers.flatMap(item => {
        if (!isRecord(item)) return [];
        const name = nonEmptyStringOrNull(item.name);
        const why = nonEmptyStringOrNull(item.why);
        return name && why ? [{ name, why }] : [];
      }) : [];
  return { asOf, watch, ...(question ? { question } : {}), details: researchDetails(profile, ids), sections, sources, caveats: toStringArray(profile.unverified) };
}

// The TWSE feed reports thousands of TWD. Keep native observations separate from USD ratios.
function monthlySales(symbol: string, feed?: Record<string, unknown> | null) {
  if (symbol !== 'TSM' || feed?.status !== 'ok' || feed.unit !== '천 대만달러(仟元)' || !Array.isArray(feed.companies)) return;
  const row = feed.companies.find((item) => isRecord(item) && item.code === '2330');
  if (!isRecord(row)) return;
  const tableDate = asIsoDay(row.tableDate);
  const revenue = positiveOrNull(row.revenue);
  const month = nonEmptyStringOrNull(row.month);
  if (!tableDate || !revenue || !month || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month > tableDate.slice(0, 7)) return;
  return { month, tableDate, revenueTwd: revenue * 1000, yoyPct: finiteOrNull(row.yoyPct),
    momPct: finiteOrNull(row.momPct), ytdYoyPct: finiteOrNull(row.ytdYoyPct) };
}

/** One lazy file per registry entry, including issuers without US financial statements. */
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
  readonly krIssuers?: KrIssuers;
  readonly referenceOnly?: boolean;
  readonly twMonthlyRevenue?: Record<string, unknown> | null;
}): Map<string, StockDossier> {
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

  for (const row of params.screenerRows) {
    const symbol = row.symbol;
    if (!/^[A-Z0-9][A-Z0-9.-]*$/.test(symbol) || dossiers.has(symbol)) throw new Error('Invalid stock key: ' + symbol);
    const expanded = params.expandedBySymbol.get(symbol);
    const kr = params.krIssuers?.companies?.[symbol];
    const krIssuer = row.market === 'KR' && kr?.symbol === symbol ? kr : undefined;
    const raw = params.secSummary?.data?.[symbol];
    const secSum = raw ? { ...params.secSummary?.recordDefaults, ...raw } : undefined;
    const profilePath = join(params.publicDataDir, 'company-profiles', `${symbol}.json`);
    const profile = readOptionalJsonFile<V1CompanyProfile>(profilePath);
    const researchDay = asIsoDay(profile?.researchedAt);
    const profileData = profile?.symbol === symbol && researchDay && researchDay <= row.asOf ? profile : null;
    const sic = params.secSummary?.issuerSic?.[symbol];
    const sicRaw = params.secFiscalHistory?.issuerSic?.[symbol] ??
      (sic?.sic ? sic.sic + '|' + (sic.description ?? '') : undefined);
    const financialKind = inferFinancialKind(sicRaw, row.sector);

    const annual = parseAnnualHistory(
      params.secFiscalHistory?.data?.[symbol],
      params.secFiscalHistory?.debtBasis?.[symbol],
      params.secFiscalHistory?.debtCurrent?.[symbol],
    );
    // Extended SEC rows store one FY, with no cash-flow series. Never invent cash or shares.
    const fy = asIsoDay(secSum?.fiscalPeriodEnd);
    if (params.referenceOnly && fy && fy <= row.asOf && secSum?.reportingCurrency === 'USD'
        && (finiteOrNull(secSum.revenue) !== null || finiteOrNull(secSum.netIncome) !== null)) {
      const [period] = parseAnnualHistory(fy, undefined, undefined);
      if (period) annual.push({ ...period, revenue: finiteOrNull(secSum.revenue), netIncome: finiteOrNull(secSum.netIncome),
        equity: finiteOrNull(secSum.equity), filedAt: asIsoDay(secSum.filedAt) });
    }
    const history = params.secFiscalHistory?.quarters?.[symbol] ??
      (params.referenceOnly && secSum?.reportingCurrency === 'USD' ? nonEmptyStringOrNull(secSum.quarterHistory) ?? undefined : undefined);
    const unitsSuspect = inconsistentRevenue(history);
    const held = unitsSuspect || !!secSum?.marginHeld || (isRecord(secSum?.revGrowthHeld) && secSum.revGrowthHeld.reason === 'revenue-subtotal');
    const quarterly = parseQuarterlyHistory(history);
    if (held) {
      for (const period of quarterly) period.revenue = null;
      for (const period of annual) {
        // Only keep a machine-sourced annual field independently reconciled to the
        // issuer release. A subsequent filing, amendment or changed amount must requalify.
        const reconciled = symbol === 'PLXS' && secSum?.cik === '0000785786' &&
          secSum.accession === '0000785786-26-000067' && period.periodEnd === '2026-10-03' &&
          period.revenue === 4_964_957_000 && secSum.reportingCurrency === 'USD' && !secSum.marginHeld;
        if (!reconciled) period.revenue = null;
      }
    }
    const latestAnnual = annual.at(-1) ?? null;

    const reportingCurrency = row.market === 'KR' ? 'KRW' : 'USD';
    const form = nonEmptyStringOrNull(secSum?.form);
    const currency = nonEmptyStringOrNull(secSum?.reportingCurrency);
    const amounts = isRecord(secSum?.reportedAmounts) ? secSum.reportedAmounts : null;
    const periodEnd = asIsoDay(secSum?.fiscalPeriodEnd);
    const stale = (isRecord(secSum?.quality) && secSum.quality.stale === true) ||
      (!!periodEnd && Date.parse(row.asOf) - Date.parse(periodEnd) > 550 * 86400000);
    const reported = amounts && periodEnd && currency && amounts.currency === currency && /^[A-Z]{3}$/.test(currency)
      ? { currency, periodEnd, stale, revenue: held ? null : finiteOrNull(amounts.revenue),
          netIncome: finiteOrNull(amounts.netIncome), equity: finiteOrNull(amounts.equity) }
      : undefined;
    const scaleCheck = checkSecScale({
      reportingCurrency: currency ?? reportingCurrency,
      form,
      sharesCheckFlag: nonEmptyStringOrNull(secSum?.sharesCheck),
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
    const accession = nonEmptyStringOrNull(secSum?.accession);
    const filedAt = asIsoDay(secSum?.filedAt);
    if (form && filedAt && accession && /^\d{10}-\d{2}-\d{6}$/.test(accession)
        && !filings.some((item) => item.accession === accession)) {
      filings.push(...parseFilings([[filedAt, form, '', accession].join('|')], cikRaw, symbol));
      filings.sort((a, b) => b.filedAt.localeCompare(a.filedAt));
    }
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
    const peers = !myThemes.size && !row.sector ? [] : params.screenerRows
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

    const rawExchange = expanded?.listingMarket === 'INTL' && expanded.currency === 'JPY' ? '일본 · 달러 환산'
      : expanded?.listingMarket === 'INTL' && expanded.currency === 'TWD' ? '대만 · 달러 환산'
      : row.market === 'KR' ? (symbol.endsWith('.KQ') ? 'KOSDAQ' : 'KRX') : 'US';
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
      ...(Array.isArray(profileData?.debate?.decides) ? profileData.debate.decides.flatMap((item) => {
        if (!isRecord(item) || !nonEmptyStringOrNull(item.what)) return [];
        return [[nonEmptyStringOrNull(item.when), item.what].filter(Boolean).join(' · ')];
      }) : []),
      ...toStringArray(profileData?.trading?.conditions),
    ].slice(0, 6);

    const anomalies = secSum ? [...scaleCheck.issues] : [];
    const staleAnnual = latestAnnual && (latestAnnual.periodEnd > row.asOf ||
      Date.parse(row.asOf) - Date.parse(latestAnnual.periodEnd) > 550 * 86400000 ||
      (!!periodEnd && periodEnd > latestAnnual.periodEnd));
    if (held) anomalies.push(unitsSuspect ? 'revenue_scale' : 'revenue_subtotal');
    if (stale || staleAnnual) anomalies.push('stale_statement');
    const verified = !held && !params.referenceOnly && !!secSum && row.market === 'US' && !!latestAnnual && !stale && !staleAnnual && scaleCheck.scaleVerified;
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
        secCik: cikRaw && /^\d{1,10}$/.test(cikRaw) ? cikRaw.padStart(10, '0') : undefined,
        sic: sicRaw ? (nonEmptyStringOrNull(sicRaw.split('|')[0]) ?? null) : null,
      },
      valueChain: {
        layer: nonEmptyStringOrNull(profileData?.aiChain?.layer),
        upstream: toStringArray(profileData?.aiChain?.dependsOn).slice(0, 8),
        downstream: toStringArray(profileData?.aiChain?.sellsTo).slice(0, 8),
        peers,
      },
      catalysts,
      krIssuer,
      referenceOnly: params.referenceOnly,
      research: researchNotes(profileData),
      thesisAngles: {
        bull: bullAngles,
        bear: bearAngles,
        issues: issuesAngles,
      },
      financials: {
        currency: reportingCurrency,
        reportingBasis: secSum?.accountingStandard === 'IFRS' ? 'IFRS'
          : secSum?.accountingStandard === 'US-GAAP' ? 'US-GAAP' : 'unknown',
        reported,
        monthlySales: monthlySales(symbol, params.twMonthlyRevenue),
        ttm: null,
        trailing: !held && row.market === 'US' && (!currency || currency === 'USD')
          ? quarterEvidence(history, symbol, row.asOf, latestAnnual?.periodEnd ?? periodEnd) : undefined,
        annual,
        quarterly,
        scaleVerified: verified,
        anomalies,
      },
      reverseDcfInputs: buildReverseDcfInputs({
        row,
        annual,
        financialKind,
        scaleVerified: verified,
        secSummary: secSum,
      }),
      dupont: buildDupontSnapshot(annual),
      filings,
      recentBars,
      ...(buildConsensusSnapshot(params.consensusEstimates?.rows?.[symbol])
        ? { consensus: buildConsensusSnapshot(params.consensusEstimates?.rows?.[symbol]) }
        : {}),
    });

    supplementClinicalAI(dossier);
    dossiers.set(symbol, dossier);
  }

  return dossiers;
}
