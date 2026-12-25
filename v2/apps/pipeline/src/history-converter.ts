import {
  ColumnarHistorySchema,
  SNAPSHOT_SCHEMA_VERSION,
  asIsoDay,
  type ColumnarHistory,
  type IsoDay,
  type MarketCode,
  type SeriesMeta,
  type UnitKind,
} from '@aio/contracts';
import { resolveMarketCalendarSession } from '@aio/domain';
import { finiteOrNull, isRecord, roundTo } from './lib/fs-utils';

const CRYPTO_24_7_KEYS = new Set<string>(['btc', 'eth', 'btcUsd', 'ethUsd']);
const KR_SERIES_KEYS = new Set<string>(['kospi', 'kosdaq', 'usdkrw']);

export interface V1HistoryInput {
  readonly schemaVersion?: string;
  readonly fieldDictionary?: Readonly<Record<string, unknown>>;
  readonly rows?: readonly Record<string, unknown>[];
}

export interface V1MacroHistoryInput {
  readonly series?: Readonly<Record<string, { readonly observations?: readonly (readonly [string, number | null])[] }>>;
}

const EXCLUDED_ROW_KEYS = new Set<string>([
  'date',
  'fieldMeta',
  'seriesMode',
  'cycleEnd',
  'marketSnapshotRevision',
]);

const SERIES_META_DEFAULTS: Readonly<Record<string, Partial<SeriesMeta>>> = {
  spx: { label: 'S&P 500 지수', unit: 'index', source: 'Yahoo Finance', market: 'US', decimals: 2 },
  nasdaq: { label: 'NASDAQ 종합', unit: 'index', source: 'Yahoo Finance', market: 'US', decimals: 2 },
  ndx: { label: 'NASDAQ 100', unit: 'index', source: 'Yahoo Finance', market: 'US', decimals: 2 },
  dow: { label: 'Dow Jones 산업', unit: 'index', source: 'Yahoo Finance', market: 'US', decimals: 2 },
  rut: { label: 'Russell 2000', unit: 'index', source: 'Yahoo Finance', market: 'US', decimals: 2 },
  sox: { label: 'PHLX 반도체(SOX)', unit: 'index', source: 'Yahoo Finance', market: 'US', decimals: 2 },
  soxx: { label: 'iShares 반도체 ETF(SOXX)', unit: 'price', source: 'Yahoo Finance', market: 'US', decimals: 2 },
  smh: { label: 'VanEck 반도체 ETF(SMH)', unit: 'price', source: 'Yahoo Finance', market: 'US', decimals: 2 },
  rsp: { label: 'S&P 500 동일가중(RSP)', unit: 'price', source: 'Yahoo Finance', market: 'US', decimals: 2 },
  tlt: { label: '미국 장기국채 ETF(TLT)', unit: 'price', source: 'Yahoo Finance', market: 'US', decimals: 2 },
  xlp: { label: '필수소비재 ETF(XLP)', unit: 'price', source: 'Yahoo Finance', market: 'US', decimals: 2 },
  xlu: { label: '유틸리티 ETF(XLU)', unit: 'price', source: 'Yahoo Finance', market: 'US', decimals: 2 },
  xlv: { label: '헬스케어 ETF(XLV)', unit: 'price', source: 'Yahoo Finance', market: 'US', decimals: 2 },
  vix: { label: 'VIX 변동성 지수', unit: 'index', source: 'CBOE / Yahoo Finance', market: 'US', decimals: 2 },
  vix3m: { label: 'VIX 3개월 변동성 지수', unit: 'index', source: 'CBOE / Yahoo Finance', market: 'US', decimals: 2 },
  vix9d: { label: 'VIX 9일 변동성 지수', unit: 'index', source: 'CBOE / Yahoo Finance', market: 'US', decimals: 2 },
  vvix: { label: 'VVIX', unit: 'index', source: 'CBOE / Yahoo Finance', market: 'US', decimals: 2 },
  skew: { label: 'CBOE SKEW 지수', unit: 'index', source: 'CBOE / Yahoo Finance', market: 'US', decimals: 2 },
  move: { label: 'ICE BofA MOVE 지수', unit: 'index', source: 'ICE / Yahoo Finance', market: 'US', decimals: 2 },
  tnx: { label: '미국 10년물 국채금리', unit: 'pct', source: 'US Treasury / Yahoo Finance', market: 'US', decimals: 3 },
  dxy: { label: '달러 인덱스(DXY)', unit: 'index', source: 'ICE / Yahoo Finance', market: 'US', decimals: 2 },
  usdkrw: { label: '원/달러 환율', unit: 'price', source: 'Yahoo Finance', market: 'KR', decimals: 2 },
  usdjpy: { label: '엔/달러 환율', unit: 'price', source: 'Yahoo Finance', decimals: 2 },
  eurusd: { label: '유로/달러 환율', unit: 'price', source: 'Yahoo Finance', decimals: 4 },
  gbpusd: { label: '파운드/달러 환율', unit: 'price', source: 'Yahoo Finance', decimals: 4 },
  usdcny: { label: '위안/달러 환율', unit: 'price', source: 'Yahoo Finance', decimals: 4 },
  audusd: { label: '호주달러/달러 환율', unit: 'price', source: 'Yahoo Finance', decimals: 4 },
  wti: { label: 'WTI 원유 선물', unit: 'usd', source: 'NYMEX / Yahoo Finance', decimals: 2 },
  brent: { label: '브렌트유 선물', unit: 'usd', source: 'ICE / Yahoo Finance', decimals: 2 },
  gold: { label: '금 선물', unit: 'usd', source: 'COMEX / Yahoo Finance', decimals: 2 },
  silver: { label: '은 선물', unit: 'usd', source: 'COMEX / Yahoo Finance', decimals: 2 },
  btc: { label: '비트코인(BTC)', unit: 'usd', source: 'Yahoo Finance', decimals: 0 },
  eth: { label: '이더리움(ETH)', unit: 'usd', source: 'Yahoo Finance', decimals: 0 },
  kospi: { label: 'KOSPI 지수', unit: 'index', source: 'KRX / Yahoo Finance', market: 'KR', decimals: 2 },
  kosdaq: { label: 'KOSDAQ 지수', unit: 'index', source: 'KRX / Yahoo Finance', market: 'KR', decimals: 2 },
  fg: { label: 'CNN 공포·탐욕 지수', unit: 'score', source: 'CNN Business', market: 'US', decimals: 1 },
  breadth20: { label: '20일선 상회 비율', unit: 'pct', source: 'AIO Screener Breadth', market: 'US', decimals: 1 },
  breadth40: { label: '40일선 상회 비율', unit: 'pct', source: 'AIO Screener Breadth', market: 'US', decimals: 1 },
  breadth50: { label: '50일선 상회 비율', unit: 'pct', source: 'AIO Screener Breadth', market: 'US', decimals: 1 },
  breadth200: { label: '200일선 상회 비율', unit: 'pct', source: 'AIO Screener Breadth', market: 'US', decimals: 1 },
  breadth50Rising: { label: '50일선 상회 비율 상승 여부', unit: 'ratio', source: 'AIO Screener Breadth', market: 'US', decimals: 2 },
  breadthUp4: { label: '+4% 이상 상승 종목 수', unit: 'count', source: 'AIO Screener Breadth', market: 'US', decimals: 0 },
  breadthDown4: { label: '-4% 이상 하락 종목 수', unit: 'count', source: 'AIO Screener Breadth', market: 'US', decimals: 0 },
  breadthNewHighs: { label: '52주 신고가 종목 수', unit: 'count', source: 'AIO Screener Breadth', market: 'US', decimals: 0 },
  breadthNewLows: { label: '52주 신저가 종목 수', unit: 'count', source: 'AIO Screener Breadth', market: 'US', decimals: 0 },
  breadthLow20: { label: '20일 신저가 종목 수', unit: 'count', source: 'AIO Screener Breadth', market: 'US', decimals: 0 },
  breadthLow63: { label: '63일 신저가 종목 수', unit: 'count', source: 'AIO Screener Breadth', market: 'US', decimals: 0 },
  advanceDecline: { label: '상승-하락 종목 차', unit: 'count', source: 'AIO Screener Breadth', market: 'US', decimals: 0 },
  advanceRatio: { label: '상승 종목 비율', unit: 'ratio', source: 'AIO Screener Breadth', market: 'US', decimals: 4 },
  distributionDays: { label: '분배일 누적(25일)', unit: 'count', source: 'AIO Screener Regime', market: 'US', decimals: 0 },
  rallyDay: { label: '랠리 시도 경과일', unit: 'days', source: 'AIO Screener Regime', market: 'US', decimals: 0 },
  followThroughDay: { label: '확인 상승일(FTD)', unit: 'count', source: 'AIO Screener Regime', market: 'US', decimals: 0 },
  dgs3mo: { label: '미국 국채 3개월물 금리', unit: 'pct', source: 'US Treasury / FRED', frequency: 'daily', market: 'US', decimals: 2 },
  dgs1: { label: '미국 국채 1년물 금리', unit: 'pct', source: 'US Treasury / FRED', frequency: 'daily', market: 'US', decimals: 2 },
  dgs2: { label: '미국 국채 2년물 금리', unit: 'pct', source: 'US Treasury / FRED', frequency: 'daily', market: 'US', decimals: 2 },
  dgs5: { label: '미국 국채 5년물 금리', unit: 'pct', source: 'US Treasury / FRED', frequency: 'daily', market: 'US', decimals: 2 },
  dgs10: { label: '미국 국채 10년물 금리', unit: 'pct', source: 'US Treasury / FRED', frequency: 'daily', market: 'US', decimals: 2 },
  dgs30: { label: '미국 국채 30년물 금리', unit: 'pct', source: 'US Treasury / FRED', frequency: 'daily', market: 'US', decimals: 2 },
  real10y: { label: '미국 10년 실질금리(TIPS)', unit: 'pct', source: 'US Treasury / FRED', frequency: 'daily', market: 'US', decimals: 2 },
  bei10y: { label: '미국 10년 기대인플레(BEI)', unit: 'pct', source: 'FRED T10YIE', frequency: 'daily', market: 'US', decimals: 2 },
  hyOas: { label: '하이일드 신용 스프레드(HY OAS)', unit: 'bp', source: 'ICE BofA / FRED', frequency: 'daily', market: 'US', decimals: 1 },
  sofrIorb: { label: 'SOFR - IORB 스프레드', unit: 'bp', source: 'NY Fed / FRED', frequency: 'daily', market: 'US', decimals: 1 },
  sahmGap: { label: '샴 법칙 격차', unit: 'pp', source: 'BLS / FRED (derived)', frequency: 'monthly', market: 'US', decimals: 2 },
  corePceYoy: { label: '근원 PCE YoY', unit: 'pct', source: 'BEA / FRED', frequency: 'monthly', market: 'US', decimals: 2 },
  coreCpiYoy: { label: '근원 CPI YoY', unit: 'pct', source: 'BLS / FRED', frequency: 'monthly', market: 'US', decimals: 2 },
  corePce3m: { label: '근원 PCE 3개월 연율', unit: 'pct', source: 'BEA / FRED (derived)', frequency: 'monthly', market: 'US', decimals: 2 },
  coreCpi3m: { label: '근원 CPI 3개월 연율', unit: 'pct', source: 'BLS / FRED (derived)', frequency: 'monthly', market: 'US', decimals: 2 },
  payroll3m: { label: '비농업 고용 3개월 평균(천명)', unit: 'count', source: 'BLS / FRED (derived)', frequency: 'monthly', market: 'US', decimals: 1 },
  payrollPrior3m: { label: '비농업 고용 직전 3개월 평균(천명)', unit: 'count', source: 'BLS / FRED (derived)', frequency: 'monthly', market: 'US', decimals: 1 },
  fiveYearForward: { label: '5Y5Y 기대인플레이션', unit: 'pct', source: 'FRED T5YIFR', frequency: 'daily', market: 'US', decimals: 2 },
  michInflation1y: { label: '미시간 1년 기대인플레이션', unit: 'pct', source: 'UMich / FRED', frequency: 'monthly', market: 'US', decimals: 1 },
  sepLongRunFedFunds: { label: 'FOMC 장기 중립금리(SEP)', unit: 'pct', source: 'Federal Reserve', frequency: 'quarterly', market: 'US', decimals: 2 },
  termPremium10: { label: '10년물 기간 프리미엄(ACM)', unit: 'pct', source: 'NY Fed / FRED', frequency: 'daily', market: 'US', decimals: 2 },
  u6: { label: 'U-6 광의 실업률', unit: 'pct', source: 'BLS / FRED', frequency: 'monthly', market: 'US', decimals: 1 },
  initialClaims: { label: '주간 신규 실업수당 청구', unit: 'count', source: 'DOL / FRED', frequency: 'weekly', market: 'US', decimals: 0 },
};

function inferUnit(rawUnit: unknown): UnitKind {
  if (typeof rawUnit !== 'string') return 'unknown';
  const u = rawUnit.toLowerCase();
  if (u.includes('%p') || u === 'pp') return 'pp';
  if (u.includes('%') || u === 'pct' || u === 'percent') return 'pct';
  if (u.includes('bp')) return 'bp';
  if (u.includes('usd') || u.includes('dollar')) return 'usd';
  if (u.includes('krw')) return 'krw';
  if (u.includes('count') || u.includes('종목')) return 'count';
  if (u.includes('day')) return 'days';
  if (u.includes('score')) return 'score';
  if (u.includes('ratio')) return 'ratio';
  if (u.includes('price')) return 'price';
  if (u.includes('index') || u.includes('pt')) return 'index';
  return 'unknown';
}

function inferMarket(rawKey: string, rawMeta: Record<string, unknown> | null): MarketCode | undefined {
  const defaultMarket = SERIES_META_DEFAULTS[rawKey]?.market;
  if (defaultMarket) return defaultMarket;
  if (rawMeta && typeof rawMeta.market === 'string') {
    const upper = rawMeta.market.toUpperCase();
    if (upper === 'US' || upper === 'KR') return upper;
  }
  return undefined;
}

function buildSeriesMeta(
  key: string,
  values: readonly (number | null)[],
  dates: readonly IsoDay[],
  dictEntry: unknown,
): SeriesMeta {
  const def = SERIES_META_DEFAULTS[key];
  const rawMeta = isRecord(dictEntry) ? dictEntry : null;
  let lastValidAsOf: IsoDay | undefined;
  for (let i = values.length - 1; i >= 0; i -= 1) {
    if (values[i] !== null) {
      lastValidAsOf = dates[i];
      break;
    }
  }
  const labelFromDict =
    rawMeta && typeof rawMeta.label === 'string' && rawMeta.label.trim().length > 0
      ? rawMeta.label.trim()
      : null;
  const sourceFromDict =
    rawMeta && typeof rawMeta.source === 'string' && rawMeta.source.trim().length > 0
      ? rawMeta.source.trim()
      : null;
  const market = inferMarket(key, rawMeta);

  return {
    unit: def?.unit ?? inferUnit(rawMeta?.unit),
    label: def?.label ?? labelFromDict ?? key,
    source: def?.source ?? sourceFromDict ?? 'AIO v1 history.json',
    frequency: def?.frequency ?? 'daily',
    ...(market ? { market } : {}),
    ...(def?.decimals !== undefined ? { decimals: def.decimals } : {}),
    ...(lastValidAsOf ? { asOf: lastValidAsOf } : {}),
  };
}

/**
 * Converts v1 row-oriented `history.json` (with bloated per-cell `fieldMeta`)
 * into a compact, strictly validated v2 `ColumnarHistory`.
 * - Drops `fieldMeta`, `seriesMode`, `cycleEnd`, and `marketSnapshotRevision`.
 * - Deduplicates dates (keeping the latest row occurrence for non-null cells).
 * - Guarantees strictly ascending unique ISO `YYYY-MM-DD` dates.
 * - Drops series containing zero finite numeric observations.
 */
export function convertColumnarHistory(input: V1HistoryInput): ColumnarHistory {
  const rawRows = Array.isArray(input.rows) ? input.rows : [];
  const dict = isRecord(input.fieldDictionary) ? input.fieldDictionary : {};

  // Merge duplicate ISO dates cleanly so later rows update non-null fields without wiping earlier valid values.
  const byDate = new Map<IsoDay, Record<string, number | null>>();
  const candidateKeys = new Set<string>(Object.keys(dict));

  for (const row of rawRows) {
    if (!isRecord(row)) continue;
    const rowDay = asIsoDay(row.date);
    if (!rowDay) continue;
    const fieldMeta = isRecord(row.fieldMeta) ? row.fieldMeta : null;
    for (const [key, value] of Object.entries(row)) {
      if (EXCLUDED_ROW_KEYS.has(key)) continue;
      const num = finiteOrNull(value);
      if (num === null) continue;
      const cellMeta = fieldMeta && isRecord(fieldMeta[key]) ? fieldMeta[key] : null;
      if (
        cellMeta &&
        ((cellMeta.observationRelation === 'carried-forward' && cellMeta.sessionDate !== rowDay) ||
          cellMeta.provisional === true ||
          cellMeta.allowedUse === 'reference-only')
      ) {
        continue;
      }
      const targetDay = (cellMeta ? asIsoDay(cellMeta.sessionDate) : null) ?? rowDay;
      if (!CRYPTO_24_7_KEYS.has(key)) {
        const dow = new Date(`${targetDay}T12:00:00Z`).getUTCDay();
        if (dow === 0 || dow === 6) continue;
        const mkt: MarketCode = KR_SERIES_KEYS.has(key) ? 'KR' : 'US';
        const cal = resolveMarketCalendarSession(mkt, targetDay);
        if (cal.status === 'closed') continue;
      }
      candidateKeys.add(key);
      const bucket = byDate.get(targetDay) ?? {};
      bucket[key] = num;
      byDate.set(targetDay, bucket);
    }
  }

  const dates = Array.from(byDate.entries())
    .filter(([, bucket]) => Object.values(bucket).some((v) => v !== null))
    .map(([d]) => d)
    .sort((a, b) => a.localeCompare(b));
  const lastDate = dates.at(-1);
  if (!lastDate) {
    throw new Error('Cannot convert empty history.json: no valid ISO dates found');
  }

  const series: Record<string, Array<number | null>> = {};
  const meta: Record<string, SeriesMeta> = {};

  for (const key of Array.from(candidateKeys).sort((a, b) => a.localeCompare(b))) {
    const column: Array<number | null> = new Array<number | null>(dates.length);
    let validCount = 0;
    for (let i = 0; i < dates.length; i += 1) {
      const day = dates[i];
      const val = day ? (byDate.get(day)?.[key] ?? null) : null;
      column[i] = val;
      if (val !== null) validCount += 1;
    }
    if (validCount === 0) continue;
    series[key] = column;
    meta[key] = buildSeriesMeta(key, column, dates, dict[key]);
  }

  return ColumnarHistorySchema.parse({
    schemaVersion: SNAPSHOT_SCHEMA_VERSION,
    asOf: lastDate,
    dates,
    series,
    meta,
  });
}

type ObsPoint = { readonly date: IsoDay; readonly value: number };

function extractValidObs(macroInput: V1MacroHistoryInput | null, key: string): ObsPoint[] {
  const raw = macroInput?.series?.[key]?.observations;
  if (!Array.isArray(raw)) return [];
  const byDate = new Map<IsoDay, number>();
  for (const pair of raw) {
    const date = asIsoDay(pair[0]);
    const val = finiteOrNull(pair[1]);
    if (date && val !== null) byDate.set(date, val);
  }
  return Array.from(byDate.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, value]) => ({ date, value }));
}

function alignCarryForward(
  dates: readonly IsoDay[],
  obs: readonly ObsPoint[],
  decimals: number,
  scale = 1,
  daily = false,
): { column: Array<number | null>; asOf: IsoDay | undefined } {
  const column = new Array<number | null>(dates.length).fill(null);
  let p = -1;
  let lastAsOf: IsoDay | undefined;
  for (let i = 0; i < dates.length; i += 1) {
    const d = dates[i]!;
    while (p + 1 < obs.length && obs[p + 1]!.date <= d) {
      p += 1;
    }
    if (p >= 0 && (!daily || obs[p]!.date !== lastAsOf)) {
      column[i] = roundTo(obs[p]!.value * scale, decimals);
      lastAsOf = obs[p]!.date;
    }
  }
  return { column, asOf: lastAsOf };
}

function computeSahmGapObs(unemp: readonly ObsPoint[]): ObsPoint[] {
  if (unemp.length < 15) return [];
  const ma3: Array<number | null> = new Array<number | null>(unemp.length).fill(null);
  for (let i = 2; i < unemp.length; i += 1) {
    ma3[i] = (unemp[i]!.value + unemp[i - 1]!.value + unemp[i - 2]!.value) / 3;
  }
  const out: ObsPoint[] = [];
  for (let i = 14; i < unemp.length; i += 1) {
    const curr = ma3[i];
    if (curr === null || curr === undefined) continue;
    let minPrev12 = Infinity;
    for (let k = i - 12; k < i; k += 1) {
      const v = ma3[k];
      if (v !== null && v !== undefined && v < minPrev12) minPrev12 = v;
    }
    if (Number.isFinite(minPrev12)) {
      out.push({ date: unemp[i]!.date, value: curr - minPrev12 });
    }
  }
  return out;
}

function computeIndexRateObs(indexObs: readonly ObsPoint[], lagMonths: number, annualizeFactor: number): ObsPoint[] {
  const out: ObsPoint[] = [];
  for (let i = lagMonths; i < indexObs.length; i += 1) {
    const target = new Date(indexObs[i]!.date + 'T00:00:00Z');
    target.setUTCMonth(target.getUTCMonth() - lagMonths, 1);
    const month = target.toISOString().slice(0, 7);
    const base = indexObs.find(point => point.date.startsWith(month))?.value;
    if (base === undefined) continue;
    const curr = indexObs[i]!.value;
    if (!(base > 0) || !(curr > 0)) continue;
    const pct = ((curr / base) ** annualizeFactor - 1) * 100;
    if (Number.isFinite(pct)) out.push({ date: indexObs[i]!.date, value: pct });
  }
  return out;
}

function computePayroll3mAvgObs(payrolls: readonly ObsPoint[], endOffset: number): ObsPoint[] {
  const out: ObsPoint[] = [];
  const start = 3 + endOffset;
  for (let i = start; i < payrolls.length; i += 1) {
    const curr = payrolls[i - endOffset]!.value;
    const prev = payrolls[i - endOffset - 3]!.value;
    out.push({ date: payrolls[i]!.date, value: (curr - prev) / 3 });
  }
  return out;
}

function computeSpreadBpObs(a: readonly ObsPoint[], b: readonly ObsPoint[]): ObsPoint[] {
  const lastA = a.at(-1)?.date;
  const lastB = b.at(-1)?.date;
  if (!lastA || !lastB) return [];
  const capDate = lastA < lastB ? lastA : lastB;
  const dates = Array.from(new Set<IsoDay>([...a.map((p) => p.date), ...b.map((p) => p.date)]))
    .filter((d) => d <= capDate)
    .sort((x, y) => x.localeCompare(y));
  let pa = -1;
  let pb = -1;
  const out: ObsPoint[] = [];
  for (const d of dates) {
    while (pa + 1 < a.length && a[pa + 1]!.date <= d) pa += 1;
    while (pb + 1 < b.length && b[pb + 1]!.date <= d) pb += 1;
    if (pa >= 0 && pb >= 0) {
      out.push({ date: d, value: (a[pa]!.value - b[pb]!.value) * 100 });
    }
  }
  return out;
}

/**
 * Merges key FRED/Treasury/BLS/BEA macro series onto `history.dates` using honest
 * carry-forward (null prior to first observation, `meta[key].asOf` set to the real
 * underlying observation date). Stores `hyOas` and `sofrIorb` in basis points.
 */
export function mergeMacroHistorySeries(
  history: ColumnarHistory,
  macroInput: V1MacroHistoryInput | null,
  macroObj?: Readonly<Record<string, unknown>>,
): ColumnarHistory {
  const dates = history.dates;
  const nextSeries: Record<string, Array<number | null>> = { ...history.series };
  const nextMeta: Record<string, SeriesMeta> = { ...history.meta };

  const putSeries = (key: string, obs: readonly ObsPoint[], decimals: number, scale = 1, overwrite = false): void => {
    if (obs.length === 0) return;
    if (!overwrite && nextSeries[key]) return;
    const { column, asOf } = alignCarryForward(dates, obs, decimals, scale, SERIES_META_DEFAULTS[key]?.frequency === 'daily');
    if (!column.some((v) => v !== null)) return;
    nextSeries[key] = column;
    const def = SERIES_META_DEFAULTS[key];
    nextMeta[key] = {
      unit: def?.unit ?? 'unknown',
      label: def?.label ?? key,
      source: def?.source ?? 'FRED / Official Macro',
      frequency: def?.frequency ?? 'daily',
      ...(def?.market ? { market: def.market } : {}),
      ...(def?.decimals !== undefined ? { decimals: def.decimals } : {}),
      ...(asOf ? { asOf } : {}),
    };
  };

  // Yield curve (overwrite absent series only; keep v1 history series if already populated).
  for (const k of ['dgs3mo', 'dgs1', 'dgs2', 'dgs5', 'dgs10', 'dgs30'] as const) {
    putSeries(k, extractValidObs(macroInput, k), 2, 1, true);
  }
  putSeries('real10y', extractValidObs(macroInput, 'realYield10'), 2, 1, true);
  putSeries('bei10y', extractValidObs(macroInput, 'breakeven10'), 2, 1, true);

  // Credit OAS and funding spread in basis points.
  const hyObs = extractValidObs(macroInput, 'hyOas');
  if (hyObs.length > 0) {
    putSeries('hyOas', hyObs, 1, 100, true);
  } else {
    const rawHy = finiteOrNull(macroObj?.hyOAS);
    const asOfHy = asIsoDay(macroObj?._asOf_hyOAS);
    if (rawHy !== null && asOfHy) putSeries('hyOas', [{ date: asOfHy, value: rawHy }], 1, 100, true);
  }

  const sofrObs = extractValidObs(macroInput, 'sofr');
  const iorbObs = extractValidObs(macroInput, 'iorb');
  if (sofrObs.length > 0 && iorbObs.length > 0) {
    putSeries('sofrIorb', computeSpreadBpObs(sofrObs, iorbObs), 1, 1, true);
  }

  // Growth & inflation derived series.
  putSeries('sahmGap', computeSahmGapObs(extractValidObs(macroInput, 'unemployment')), 2, 1, true);

  const pceIdx = extractValidObs(macroInput, 'corePceIndex');
  const cpiIdx = extractValidObs(macroInput, 'coreCpiIndex');
  const pceYoyObs = computeIndexRateObs(pceIdx, 12, 1);
  const cpiYoyObs = computeIndexRateObs(cpiIdx, 12, 1);
  if (pceYoyObs.length > 0) {
    putSeries('corePceYoy', pceYoyObs, 2, 1, true);
  } else {
    const v = finiteOrNull(macroObj?.corePce);
    const d = asIsoDay(macroObj?._asOf_corePce);
    if (v !== null && d) putSeries('corePceYoy', [{ date: d, value: v }], 2, 1, true);
  }
  if (cpiYoyObs.length > 0) {
    putSeries('coreCpiYoy', cpiYoyObs, 2, 1, true);
  } else {
    const v = finiteOrNull(macroObj?.coreCpi);
    const d = asIsoDay(macroObj?._asOf_coreCpi);
    if (v !== null && d) putSeries('coreCpiYoy', [{ date: d, value: v }], 2, 1, true);
  }
  putSeries('corePce3m', computeIndexRateObs(pceIdx, 3, 4), 2, 1, true);
  putSeries('coreCpi3m', computeIndexRateObs(cpiIdx, 3, 4), 2, 1, true);

  const payrollsObs = extractValidObs(macroInput, 'payrolls');
  putSeries('payroll3m', computePayroll3mAvgObs(payrollsObs, 0), 1, 1, true);
  putSeries('payrollPrior3m', computePayroll3mAvgObs(payrollsObs, 3), 1, 1, true);

  // Market expectation & labor slack series.
  putSeries('fiveYearForward', extractValidObs(macroInput, 'fiveYearForward'), 2, 1, true);
  putSeries('michInflation1y', extractValidObs(macroInput, 'michInflation1y'), 1, 1, true);
  putSeries('sepLongRunFedFunds', extractValidObs(macroInput, 'sepLongRunFedFunds'), 2, 1, true);
  putSeries('termPremium10', extractValidObs(macroInput, 'termPremium10'), 2, 1, true);
  putSeries('u6', extractValidObs(macroInput, 'u6'), 1, 1, true);
  putSeries('initialClaims', extractValidObs(macroInput, 'initialClaims'), 0, 1, true);

  // Fill commodities / FX only if missing from price history.
  for (const k of ['brent', 'wti', 'gold', 'dxy', 'usdkrw'] as const) {
    putSeries(k, extractValidObs(macroInput, k), 2, 1, false);
  }

  return ColumnarHistorySchema.parse({
    ...history,
    series: nextSeries,
    meta: nextMeta,
  });
}

export interface ValidPoint {
  readonly value: number;
  readonly asOf: IsoDay;
  readonly index: number;
}

/**
 * Returns the latest valid (non-null, finite) observation and its actual date (`asOf`).
 * Eliminates the Saturday trailing-null bug where `series.at(-1)` silently returns null.
 */
export function latestValid(
  history: ColumnarHistory,
  key: string,
  through?: IsoDay | null,
): ValidPoint | null {
  const column = history.series[key];
  if (!column) return null;
  for (let i = history.dates.length - 1; i >= 0; i -= 1) {
    const day = history.dates[i];
    if (!day) continue;
    if (through && day > through) continue;
    const val = column[i];
    if (typeof val === 'number' && Number.isFinite(val)) {
      const observed = history.meta[key]?.asOf;
      return { value: val, asOf: observed && observed < day ? observed : day, index: i };
    }
  }
  return null;
}

/** Collects the most recent `limit` non-null numeric observations in chronological order. */
export function recentValidPoints(
  history: ColumnarHistory,
  key: string,
  limit: number,
  through?: IsoDay | null,
): ValidPoint[] {
  const column = history.series[key];
  if (!column || limit <= 0) return [];
  const reversed: ValidPoint[] = [];
  for (let i = history.dates.length - 1; i >= 0 && reversed.length < limit; i -= 1) {
    const day = history.dates[i];
    if (!day) continue;
    if (through && day > through) continue;
    const val = column[i];
    if (typeof val === 'number' && Number.isFinite(val)) {
      reversed.push({ value: val, asOf: day, index: i });
    }
  }
  return reversed.reverse();
}

/** Computes percentage change between the latest valid value and `sessionsBack` valid observations prior. */
export function pctChangeSessionsBack(
  history: ColumnarHistory,
  key: string,
  sessionsBack: number,
  through?: IsoDay | null,
): number | null {
  if (sessionsBack <= 0) return null;
  const pts = recentValidPoints(history, key, sessionsBack + 1, through);
  if (pts.length < sessionsBack + 1) return null;
  const base = pts[0]?.value;
  const curr = pts.at(-1)?.value;
  if (base === undefined || curr === undefined || base === 0) return null;
  return ((curr - base) / Math.abs(base)) * 100;
}

/** Computes simple moving average over the most recent `window` valid observations. */
export function smaValid(
  history: ColumnarHistory,
  key: string,
  window: number,
  through?: IsoDay | null,
): number | null {
  const pts = recentValidPoints(history, key, window, through);
  if (pts.length < window) return null;
  let sum = 0;
  for (const pt of pts) sum += pt.value;
  return sum / window;
}

/** Computes drawdown (%) from the rolling `window`-observation high (including latest valid). */
export function pctFromRollingHigh(
  history: ColumnarHistory,
  key: string,
  window = 252,
  through?: IsoDay | null,
): number | null {
  const pts = recentValidPoints(history, key, window, through);
  const curr = pts.at(-1)?.value;
  if (pts.length === 0 || curr === undefined) return null;
  let high = -Infinity;
  for (const pt of pts) {
    if (pt.value > high) high = pt.value;
  }
  if (!(high > 0)) return null;
  return ((curr - high) / high) * 100;
}
