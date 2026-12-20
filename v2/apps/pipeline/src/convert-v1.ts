import { existsSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DailyBriefSchema,
  LatestPointerSchema,
  SNAPSHOT_SCHEMA_VERSION,
  SnapshotManifestSchema,
  asIsoDay,
  type CalendarEvent,
  type CatalystItem,
  type ColumnarHistory,
  type IndexCard,
  type IsoDay,
  type LatestPointer,
  type SnapshotFileEntry,
  type SnapshotManifest,
} from '@aio/contracts';
import { classifyMarketRegime, gradeClose, latestCompletedSession } from '@aio/domain';
import {
  koreanTickerNames,
  readClassicLiteral,
  readKrStockDb,
  readKrThemeMap,
  readRrgSectors,
  readScreenerDb,
  readThemeMap,
  readTickerNameRegistry,
} from '../../../../scripts/lib/classic-registries.mjs';
import { buildDailyBriefFacts, buildDeterministicSynthesis } from './batch-ai';
import {
  convertColumnarHistory,
  latestValid,
  mergeMacroHistorySeries,
  pctChangeSessionsBack,
  pctFromRollingHigh,
  recentValidPoints,
  smaValid,
  type V1HistoryInput,
  type V1MacroHistoryInput,
} from './history-converter';
import { buildStockDossiers, type V1EventBriefsFile, type V1SecFiscalHistoryFile, type V1SecSummaryFile } from './lib/dossiers-builder';
import {
  finiteOrNull,
  isRecord,
  nonEmptyStringOrNull,
  readJsonFile,
  readOptionalJsonFile,
  roundTo,
  validHttpUrlOrUndefined,
  writeJsonFile,
} from './lib/fs-utils';
import {
  buildLibraryBundle,
  type V1AtlasFoundations,
  type V1AtlasPlayerRegistry,
  type V1LessonLibrary,
  type V1MastersHoldingsSummary,
  type V1MastersIndex,
  type V1PrinciplesCatalog,
  type V1RelationshipGuides,
} from './lib/library-builder';
import { buildScreenerSnapshots, type V1ScreenerFile } from './lib/screener-builder';
import {
  buildThemesSnapshot,
  type V1RotationDetailFile,
  type V1RotationItem,
  type V1Sp500WeightsFile,
} from './lib/themes-builder';
import { catalystTime } from './lib/catalyst-time';
import { classifySourceTier, filterAndDedupeCatalysts } from './noise-filter';
import { compressGzip, computeSha256Hex } from './r2-publish';

interface V1DataFile {
  readonly meta?: { readonly generatedAt?: string };
  readonly macro?: Readonly<Record<string, unknown>>;
  readonly news?: readonly Record<string, unknown>[];
  readonly newsIntraday?: readonly Record<string, unknown>[];
  readonly rotationHistory?: {
    readonly items?: Readonly<Record<string, V1RotationItem>>;
  };
}

interface V1MarketDayFile {
  readonly generatedAt?: string;
  readonly sessions?: { readonly us?: string; readonly kr?: string };
  readonly facts?: readonly Record<string, unknown>[];
}

interface V1TodayVerdictFile {
  readonly asOf?: string;
  readonly heroLine?: string;
}

interface V1MacroHistoryFile {
  readonly series?: Readonly<Record<string, { readonly observations?: readonly (readonly [string, number | null])[] }>>;
}

interface V1MacroCalendarFile {
  readonly schedules?: Readonly<Record<string, readonly string[]>>;
  readonly events?: readonly Record<string, unknown>[];
}

interface V1EarningsCalendarFile {
  readonly earnings?: readonly Record<string, unknown>[];
}

interface V1StaticCalendarFile {
  readonly calendarId?: string;
  readonly dates?: readonly string[];
}

function fileSizeSafe(filePath: string): number {
  return existsSync(filePath) ? statSync(filePath).size : 0;
}

function formatKb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function latestObsPair(
  macroHistory: V1MacroHistoryFile | null,
  seriesKey: string,
  lookbackOffset = 0,
): { value: number; date: IsoDay } | null {
  const obs = macroHistory?.series?.[seriesKey]?.observations;
  if (!Array.isArray(obs)) return null;
  const valid: Array<{ value: number; date: IsoDay }> = [];
  for (const pair of obs) {
    const date = asIsoDay(pair[0]);
    const value = typeof pair[1] === 'number' && Number.isFinite(pair[1]) ? pair[1] : null;
    if (date && value !== null) valid.push({ value, date });
  }
  const idx = valid.length - 1 - lookbackOffset;
  return idx >= 0 ? (valid[idx] ?? null) : null;
}

function rangePosition252(macroHistory: V1MacroHistoryFile | null, seriesKey: string): number | null {
  const obs = macroHistory?.series?.[seriesKey]?.observations;
  if (!Array.isArray(obs)) return null;
  const vals = obs
    .map((p) => p[1])
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v))
    .slice(-252);
  const curr = vals.at(-1);
  if (vals.length < 20 || curr === undefined) return null;
  const lo = Math.min(...vals);
  const hi = Math.max(...vals);
  return hi > lo ? (curr - lo) / (hi - lo) : null;
}

function buildIndexCards(history: ColumnarHistory, session: IsoDay): IndexCard[] {
  const specs: readonly {
    readonly key: string;
    readonly symbol: string;
    readonly name: string;
    readonly referenceProduct: string;
  }[] = [
    { key: 'spx', symbol: '^GSPC', name: 'S&P 500', referenceProduct: 'SPX 지수 (Yahoo)' },
    { key: 'ndx', symbol: '^NDX', name: 'NASDAQ 100', referenceProduct: 'NDX 지수 (Yahoo)' },
    { key: 'sox', symbol: '^SOX', name: 'PHLX 반도체', referenceProduct: 'SOX 지수 (Yahoo)' },
    { key: 'rut', symbol: '^RUT', name: 'Russell 2000', referenceProduct: 'RUT 지수 (Yahoo)' },
  ];

  const cards: IndexCard[] = [];
  for (const spec of specs) {
    const latest = latestValid(history, spec.key, session);
    if (!latest) continue;
    const d1 = pctChangeSessionsBack(history, spec.key, 1, latest.asOf);
    const d5 = pctChangeSessionsBack(history, spec.key, 5, latest.asOf);
    const d20 = pctChangeSessionsBack(history, spec.key, 20, latest.asOf);
    const fromHigh = pctFromRollingHigh(history, spec.key, 252, latest.asOf);
    const sparkline = recentValidPoints(history, spec.key, 20, latest.asOf).map((p) => roundTo(p.value, 2));

    cards.push({
      symbol: spec.symbol,
      name: spec.name,
      market: 'US',
      referenceProduct: spec.referenceProduct,
      asOf: latest.asOf,
      close: roundTo(latest.value, 2),
      change1dPct: d1 !== null ? roundTo(d1, 2) : null,
      change5dPct: d5 !== null ? roundTo(d5, 2) : null,
      change20dPct: d20 !== null ? roundTo(d20, 2) : null,
      pctFrom52wHigh: fromHigh !== null ? roundTo(fromHigh, 2) : null,
      sparkline,
    });
  }
  return cards;
}

const NON_STOCK_CATALYST_TOKENS = new Set<string>([
  'KOSDAQ', 'KOSPI', 'SPX', 'NDX', 'SOX', 'RUT', 'DOW', 'VIX', 'DXY',
  'FED', 'FOMC', 'DOJ', 'SEC', 'US', 'KR', 'AI',
]);

const KR_SOURCE_RE = /연합뉴스|한국경제|매일경제|서울경제|머니투데이|이데일리|조선비즈|파이낸셜뉴스|헤럴드경제|아시아경제|뉴스1|뉴시스|\byonhap\b/i;
const KR_SINGLE_STOCK_HEADLINE_RE = /^\[특징주\]|코스닥|코스피|신규\s*상장/;

function buildCatalysts(
  marketDay: V1MarketDayFile | null,
  dataFile: V1DataFile,
  knownSymbols: ReadonlySet<string>,
): CatalystItem[] {
  const candidates: Array<{ item: CatalystItem; priority: number }> = [];
  const cleanSymbols = (raw: readonly string[]): string[] =>
    [...new Set(raw.map((s) => s.trim().toUpperCase()).filter((s) => knownSymbols.has(s) && !NON_STOCK_CATALYST_TOKENS.has(s)))];
  const isKrCatalyst = (headline: string, source: string, category: string): boolean =>
    category.toLowerCase() === 'kr' || KR_SOURCE_RE.test(source) || KR_SINGLE_STOCK_HEADLINE_RE.test(headline);

  for (const fact of marketDay?.facts ?? []) {
    if (fact.kind !== 'headline') continue;
    const titleKo = nonEmptyStringOrNull(fact.titleKo);
    const titleEn = nonEmptyStringOrNull(fact.title);
    const headline = titleKo ?? titleEn;
    if (!headline) continue;
    const src = isRecord(fact.src) ? fact.src : null;
    const source = nonEmptyStringOrNull(src?.source) ?? 'Market Wire';
    const rawTier = typeof fact.tier === 'number' ? fact.tier : null;
    // Check both Korean and original English headline so translated clickbait never slips past the filter.
    const tierEn = titleEn ? classifySourceTier(titleEn, source, rawTier) : 'secondary';
    const tierKo = classifySourceTier(headline, source, rawTier);
    if (tierEn === 'noise' || tierKo === 'noise') continue;

    const qualityTier = tierEn === 'primary' || tierKo === 'primary' ? 'primary' : 'secondary';
    const rankLabel = fact.rank === 'lead' ? 'lead' : fact.rank === 'major' ? 'major' : 'minor';
    const subjects = Array.isArray(fact.subjects)
      ? cleanSymbols(fact.subjects.filter((s): s is string => typeof s === 'string' && s.trim().length > 0))
      : [];
    const topics = Array.isArray(fact.topics)
      ? fact.topics.filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
      : [];
    const category = topics[0] ?? 'market';
    const materiality = typeof fact.materiality === 'number' ? fact.materiality : 0;
    // US-first ordering: keep KR headlines secondary while preserving them in the full list.
    const krPenalty = isKrCatalyst(headline, source, category) ? -1500 : 0;

    candidates.push({
      priority: (qualityTier === 'primary' ? 1000 : 200) + materiality + krPenalty,
      item: {
        id: nonEmptyStringOrNull(fact.id) ?? `md-${candidates.length}`,
        rank: 1,
        tier: rankLabel,
        headline,
        category,
        symbols: subjects,
        source,
        sourceUrl: validHttpUrlOrUndefined(src?.link),
        ...catalystTime(fact, 'ledger'),
        verified: qualityTier === 'primary',
      },
    });
  }

  for (const row of [...(dataFile.news ?? []), ...(dataFile.newsIntraday ?? [])]) {
    const titleKo = nonEmptyStringOrNull(row.titleKo);
    const titleEn = nonEmptyStringOrNull(row.title);
    const headline = titleKo ?? titleEn;
    if (!headline) continue;
    const source = nonEmptyStringOrNull(row.source) ?? 'Wire';
    const rawTier = typeof row.tier === 'number' ? row.tier : null;
    const tierEn = titleEn ? classifySourceTier(titleEn, source, rawTier) : 'secondary';
    const tierKo = classifySourceTier(headline, source, rawTier);
    if (tierEn === 'noise' || tierKo === 'noise') continue;

    const qualityTier = tierEn === 'primary' || tierKo === 'primary' ? 'primary' : 'secondary';
    const score = typeof row.score === 'number' ? row.score : 0;
    const seed = nonEmptyStringOrNull(row.tickerSeed);
    const rawSymbols = seed
      ? seed
          .split('|')
          .slice(1)
          .map((s) => s.trim().toUpperCase())
          .filter((s) => /^[A-Z0-9.\-]{1,10}$/.test(s))
      : [];
    const symbols = cleanSymbols(rawSymbols);
    const category = nonEmptyStringOrNull(row.topic) ?? 'market';
    const krPenalty = isKrCatalyst(headline, source, category) ? -1500 : 0;

    candidates.push({
      priority: (qualityTier === 'primary' ? 1000 : 200) + score + krPenalty,
      item: {
        id: `news-${candidates.length}`,
        rank: 1,
        tier: score >= 75 ? 'lead' : score >= 55 ? 'major' : 'minor',
        headline,
        category,
        symbols,
        source,
        sourceUrl: validHttpUrlOrUndefined(row.link),
        ...catalystTime(row, 'article'),
        verified: qualityTier === 'primary',
      },
    });
  }

  candidates.sort((a, b) => b.priority - a.priority);
  return filterAndDedupeCatalysts(candidates.map((c) => c.item), 40);
}

const CALENDAR_LABELS: Readonly<Record<string, { readonly title: string; readonly kind: CalendarEvent['kind']; readonly market: CalendarEvent['market']; readonly importance: CalendarEvent['importance'] }>> = {
  'us-fomc': { title: 'FOMC 금리 결정', kind: 'central_bank', market: 'US', importance: 'high' },
  'us-cpi': { title: '미국 CPI 발표', kind: 'macro', market: 'US', importance: 'high' },
  'us-pce': { title: '미국 PCE 물가 발표', kind: 'macro', market: 'US', importance: 'high' },
  'us-ppi': { title: '미국 PPI 발표', kind: 'macro', market: 'US', importance: 'medium' },
  'us-nfp': { title: '미국 비농업 고용(NFP)', kind: 'macro', market: 'US', importance: 'high' },
  'us-retail': { title: '미국 소매판매', kind: 'macro', market: 'US', importance: 'medium' },
  'us-ism-mfg': { title: 'ISM 제조업 PMI', kind: 'macro', market: 'US', importance: 'medium' },
  'us-ism-svc': { title: 'ISM 서비스업 PMI', kind: 'macro', market: 'US', importance: 'medium' },
  'kr-bok': { title: '한국은행 기준금리 결정', kind: 'central_bank', market: 'KR', importance: 'high' },
};

export function buildCalendarAhead(params: {
  readonly session: IsoDay;
  readonly macroCalendar: V1MacroCalendarFile | null;
  readonly earningsCalendar: V1EarningsCalendarFile | null;
  readonly staticCalendarDir: string;
  readonly knownSymbols: ReadonlySet<string>;
}): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  const seen = new Set<string>();

  const pushEvent = (evt: CalendarEvent): void => {
    if (evt.date < params.session) return;
    const key = `${evt.kind}:${evt.date}:${evt.title}`;
    if (seen.has(key)) return;
    seen.add(key);
    events.push(evt);
  };

  // A pinned annual decision list is an allowlist, never a source of actual results.
  const policyDates = new Map<string, Set<string>>();
  for (const id of ['kr-bok', 'us-fomc']) {
    const cal = readOptionalJsonFile<V1StaticCalendarFile>(join(params.staticCalendarDir, id + '-2027.json'));
    if (cal?.calendarId === id && Array.isArray(cal.dates)) policyDates.set(id, new Set(cal.dates));
  }
  // Reconcile both sources before sorting. Older artifacts still call the strategy meeting a decision.
  const addDate = (id: string, raw: unknown, source: 'macro' | 'static') => {
    const date = asIsoDay(raw);
    const calId = id === 'us-fed-rate' ? 'us-fomc' : id;
    if (!date || calId === 'us-fomc-strategy') return;
    if (date.startsWith('2027-')) {
      const official = policyDates.get(calId);
      if (official && !official.has(date)) return;
      if (calId === 'us-fomc' && /^2027-(10|12)-/.test(date)) return;
      if (calId === 'kr-bok' && /^2027-(03|06|09|12)-/.test(date)) return;
    }
    const spec = CALENDAR_LABELS[calId] ?? {
      title: calId, kind: 'macro' as const, market: calId.startsWith('kr-') ? 'KR' as const : 'US' as const, importance: 'medium' as const,
    };
    const tentative = calId === 'us-fomc' && date.startsWith('2027-');
    pushEvent({ id: source + ':' + calId + ':' + date, date, ...spec, title: spec.title + (tentative ? ' (잠정)' : '') });
  };
  for (const row of params.macroCalendar?.events ?? []) {
    const id = nonEmptyStringOrNull(row.calendarId);
    if (id) addDate(id, row.date, 'macro');
  }
  for (const id of ['us-fomc', 'us-fed-rate', 'kr-bok']) {
    for (const date of params.macroCalendar?.schedules?.[id] ?? []) addDate(id, date, 'macro');
  }
  if (existsSync(params.staticCalendarDir)) {
    for (const fileName of readdirSync(params.staticCalendarDir)) {
      if (!fileName.endsWith('.json')) continue;
      const cal = readOptionalJsonFile<V1StaticCalendarFile>(join(params.staticCalendarDir, fileName));
      const id = nonEmptyStringOrNull(cal?.calendarId);
      if (!id || !Array.isArray(cal?.dates)) continue;
      for (const date of cal.dates) addDate(id, date, 'static');
    }
  }

  const universeEarnings = (params.earningsCalendar?.earnings ?? [])
    .filter((row) => {
      const sym = nonEmptyStringOrNull(row.symbol)?.toUpperCase();
      return sym !== undefined && params.knownSymbols.has(sym);
    })
    .slice(0, 40);

  for (const row of universeEarnings) {
    const date = asIsoDay(row.date);
    const symbol = nonEmptyStringOrNull(row.symbol)?.toUpperCase();
    if (!date || !symbol) continue;
    const epsEst = finiteOrNull(row.epsEstimate);
    const epsAct = finiteOrNull(row.epsActual);
    const weight = finiteOrNull(row.indexWeight);
    pushEvent({
      id: `earn:${symbol}:${date}`,
      date,
      market: 'US',
      kind: 'earnings',
      title: `${symbol} 실적 발표`,
      importance: weight !== null && weight >= 0.3 ? 'high' : 'medium',
      consensus: epsEst !== null ? `EPS ${epsEst.toFixed(2)}` : null,
      actual: epsAct !== null ? `EPS ${epsAct.toFixed(2)}` : null,
    });
  }

  const impRank = (imp: CalendarEvent['importance']): number => (imp === 'high' ? 0 : imp === 'medium' ? 1 : 2);
  const ordered = events.sort((a, b) => a.date.localeCompare(b.date) || impRank(a.importance) - impRank(b.importance));
  // Reserve space for the next decision in each market even during earnings season.
  const next = new Set(['US', 'KR'].map(m => ordered.find(e => e.kind === 'central_bank' && e.market === m)).filter(Boolean));
  const others = ordered.filter(e => !next.has(e)).slice(0, 40 - next.size);
  return ordered.filter(e => next.has(e) || others.includes(e));
}

function main(): void {
  const scriptDir = dirname(fileURLToPath(import.meta.url));
  const repoRoot = resolve(scriptDir, '../../../..');
  const publicDataDir = join(repoRoot, 'public-data');
  const outRoot = resolve(scriptDir, '../../web/public/data');
  const generatedAt = new Date().toISOString();

  console.log(`[pipeline] Reading v1 real artifacts from ${publicDataDir}`);

  // 1. Read v1 artifacts & classic registries.
  const v1History = readJsonFile<V1HistoryInput>(join(publicDataDir, 'history.json'));
  const v1Data = readJsonFile<V1DataFile>(join(publicDataDir, 'data.json'));
  const v1Screener = readJsonFile<V1ScreenerFile>(join(publicDataDir, 'screener.json'));
  const v1MarketDay = readOptionalJsonFile<V1MarketDayFile>(join(publicDataDir, 'market-day.json'));
  const v1TodayVerdict = readOptionalJsonFile<V1TodayVerdictFile>(join(publicDataDir, 'today-verdict.json'));
  const v1MacroHistory = readOptionalJsonFile<V1MacroHistoryFile>(join(publicDataDir, 'macro-history.json'));
  const v1MacroCalendar = readOptionalJsonFile<V1MacroCalendarFile>(join(publicDataDir, 'macro-calendar.json'));
  const v1EarningsCalendar = readOptionalJsonFile<V1EarningsCalendarFile>(join(publicDataDir, 'earnings-calendar.json'));
  const v1RotationDetail = readOptionalJsonFile<V1RotationDetailFile>(join(publicDataDir, 'rotation-detail.json'));
  const v1Sp500Weights = readOptionalJsonFile<V1Sp500WeightsFile>(join(publicDataDir, 'sp500-weights.json'));
  const v1SecSummary = readOptionalJsonFile<V1SecSummaryFile>(join(publicDataDir, 'sec-fundamentals-summary.json'));
  const v1SecFiscalHistory = readOptionalJsonFile<V1SecFiscalHistoryFile>(join(publicDataDir, 'sec-fiscal-history.json'));
  const v1EventBriefs = readOptionalJsonFile<V1EventBriefsFile>(join(publicDataDir, 'event-briefs.json'));

  const screenerDb = readScreenerDb({ rootDir: repoRoot });
  const krStockDb = readKrStockDb({ rootDir: repoRoot });
  const themeMap = readThemeMap({ rootDir: repoRoot });
  const krThemeMap = readKrThemeMap({ rootDir: repoRoot });
  const rrgSectors = readRrgSectors({ rootDir: repoRoot });
  const tickerRegistry = readTickerNameRegistry({ rootDir: repoRoot });
  const koreanNames = koreanTickerNames(tickerRegistry);
  const rawGlossary = readClassicLiteral('GLOSSARY', { file: 'js/aio-glossary.js', rootDir: repoRoot });

  // 2. Columnar history (strips 91%+ fieldMeta bloat; merges macro series cleanly; handles Saturday nulls via latestValid).
  const baseHistory = convertColumnarHistory(v1History);
  const history = mergeMacroHistorySeries(baseHistory, v1MacroHistory as V1MacroHistoryInput | null, v1Data.macro);

  // Resolve latest completed trading sessions (never blindly pick Saturday row).
  const spxLatest = latestValid(history, 'spx');
  const breadthLatest = latestValid(history, 'breadth50');
  const usSession: IsoDay =
    asIsoDay(v1MarketDay?.sessions?.us) ??
    asIsoDay(v1Screener.factorSessionDateByMarket?.US) ??
    breadthLatest?.asOf ??
    spxLatest?.asOf ??
    history.asOf;
  const krSession: IsoDay | null =
    asIsoDay(v1MarketDay?.sessions?.kr) ??
    asIsoDay(v1Screener.factorSessionDateByMarket?.KR) ??
    latestValid(history, 'kospi')?.asOf ??
    null;

  // 3. Compute market regime via `@aio/domain` `classifyMarketRegime` using `latestValid`.
  const vixLatest = latestValid(history, 'vix', usSession);
  const vix3mLatest = latestValid(history, 'vix3m', usSession);
  const spxAtSession = latestValid(history, 'spx', usSession);
  const sma50 = smaValid(history, 'spx', 50, usSession);
  const sma200 = smaValid(history, 'spx', 200, usSession);
  const sma50Prev = recentValidPoints(history, 'spx', 70, usSession);
  const sma50SlopePositive =
    sma50 !== null && sma50Prev.length >= 60
      ? sma50 >= (sma50Prev.slice(0, 50).reduce((s, p) => s + p.value, 0) / 50)
      : null;

  const hyLatest = latestObsPair(v1MacroHistory, 'hyOas', 0);
  const hyPrev5 = latestObsPair(v1MacroHistory, 'hyOas', 5);
  const hyPrev20 = latestObsPair(v1MacroHistory, 'hyOas', 20);
  const cccLatest = latestObsPair(v1MacroHistory, 'cccOas', 0);
  const cccPrev60 = latestObsPair(v1MacroHistory, 'cccOas', 60);
  const hyPrev60 = latestObsPair(v1MacroHistory, 'hyOas', 60);
  const dgs10Latest = latestObsPair(v1MacroHistory, 'dgs10', 0);
  const dgs10Prev20 = latestObsPair(v1MacroHistory, 'dgs10', 20);

  const macroObj = v1Data.macro ?? {};
  const hyOasBp =
    hyLatest !== null
      ? roundTo(hyLatest.value * 100, 1)
      : finiteOrNull(macroObj.hyOAS) !== null
        ? roundTo((macroObj.hyOAS as number) * 100, 1)
        : null;
  const hyOasAsOf = hyLatest?.date ?? asIsoDay(macroObj._asOf_hyOAS);
  const hyDelta5dBp =
    hyLatest !== null && hyPrev5 !== null
      ? roundTo((hyLatest.value - hyPrev5.value) * 100, 1)
      : finiteOrNull(macroObj.hyOASDelta5) !== null
        ? roundTo((macroObj.hyOASDelta5 as number) * 100, 1)
        : null;
  const hyDelta20dBp =
    hyLatest !== null && hyPrev20 !== null ? roundTo((hyLatest.value - hyPrev20.value) * 100, 1) : null;
  const cccGap60dBp =
    cccLatest !== null && cccPrev60 !== null && hyLatest !== null && hyPrev60 !== null
      ? roundTo(((cccLatest.value - cccPrev60.value) - (hyLatest.value - hyPrev60.value)) * 100, 1)
      : null;

  const us10yDelta20dBp =
    dgs10Latest !== null && dgs10Prev20 !== null
      ? roundTo((dgs10Latest.value - dgs10Prev20.value) * 100, 1)
      : null;

  const soxx5d = pctChangeSessionsBack(history, 'soxx', 5, usSession);
  const rsp5d = pctChangeSessionsBack(history, 'rsp', 5, usSession);
  const soxx1d = pctChangeSessionsBack(history, 'soxx', 1, usSession);
  const soxFrom52wHighPct = pctFromRollingHigh(history, 'sox', 252, usSession);
  const spx20d = pctChangeSessionsBack(history, 'spx', 20, usSession);
  const vix5d = pctChangeSessionsBack(history, 'vix', 5, usSession);
  const us10yLevelPct =
    dgs10Latest?.value ?? finiteOrNull(macroObj.dgs10) ?? latestValid(history, 'tnx', usSession)?.value ?? null;

  const marketRegime = classifyMarketRegime({
    asOf: usSession,
    trend: {
      spxClose: spxAtSession?.value ?? null,
      sma50,
      sma200,
      sma50SlopePositive,
    },
    breadth: {
      pctAbove50: latestValid(history, 'breadth50', usSession)?.value ?? null,
    },
    volatility: {
      vix: vixLatest?.value ?? null,
      vix3m: vix3mLatest?.value ?? null,
      vix5dChangePct: vix5d,
    },
    credit: {
      asOf: hyOasAsOf,
      hyOasBp,
      hyDelta5dBp,
      hyDelta20dBp,
      cccGap60dBp,
    },
    rates: {
      us10yDelta20dBp,
      us10yRangePosition: rangePosition252(v1MacroHistory, 'dgs10'),
      us10yLevelPct,
      spx20dPct: spx20d,
    },
    leadership: {
      semisVsRsp5dPp: soxx5d !== null && rsp5d !== null ? roundTo(soxx5d - rsp5d, 2) : null,
      advanceRatio: latestValid(history, 'advanceRatio', usSession)?.value ?? null,
      distributionDays: latestValid(history, 'distributionDays', usSession)?.value ?? null,
      soxx1dPct: soxx1d,
      soxFrom52wHighPct: soxFrom52wHighPct !== null ? roundTo(soxFrom52wHighPct, 2) : null,
    },
  });

  // 4. Build brief artifacts.
  const indexCards = buildIndexCards(history, usSession);
  const knownSymbols = new Set<string>([
    ...screenerDb.map((r) => r.sym.toUpperCase()),
    ...Object.keys(v1Screener.data ?? {}).map((s) => s.toUpperCase()),
  ]);
  const allCatalysts = buildCatalysts(v1MarketDay, v1Data, knownSymbols);
  const topCatalysts = allCatalysts.slice(0, 12);
  const calendarAhead = buildCalendarAhead({
    session: usSession,
    macroCalendar: v1MacroCalendar,
    earningsCalendar: v1EarningsCalendar,
    staticCalendarDir: join(repoRoot, 'content', 'calendar'),
    knownSymbols,
  });

  const usdKrwLatest = latestValid(history, 'usdkrw', usSession);
  const facts = buildDailyBriefFacts({
    session: usSession,
    marketRegime,
    indexCards,
    macro: {
      us10yPct: dgs10Latest?.value ?? finiteOrNull(macroObj.dgs10),
      us10yAsOf: dgs10Latest?.date ?? asIsoDay(macroObj._asOf_dgs10),
      hyOasBp,
      hyOasAsOf,
      corePceYoyPct: finiteOrNull(macroObj.corePce),
      corePceAsOf: asIsoDay(macroObj._asOf_corePce),
      coreCpiYoyPct: finiteOrNull(macroObj.coreCpi),
      coreCpiAsOf: asIsoDay(macroObj._asOf_coreCpi),
      usdKrw: usdKrwLatest?.value ?? null,
      usdKrwAsOf: usdKrwLatest?.asOf ?? null,
    },
  });

  let batchAiSynthesis = buildDeterministicSynthesis({
    session: usSession,
    marketRegime,
    indexCards,
    facts,
    generatedAt,
    v1Headline: v1TodayVerdict?.asOf === usSession ? v1TodayVerdict.heroLine ?? null : null,
  });
  if (batchAiSynthesis.status !== 'verified') {
    batchAiSynthesis = buildDeterministicSynthesis({
      session: usSession,
      marketRegime,
      indexCards,
      facts,
      generatedAt,
      v1Headline: null,
    });
  }

  // An intraday rebuild can change values without changing the row counts.
  const expectedSession = latestCompletedSession('US', Date.parse(generatedAt))?.date ?? null;
  const snapshotSeed = computeSha256Hex(Buffer.from(`${generatedAt}:${process.env.GITHUB_SHA ?? usSession}`)).slice(0, 16);
  const snapshotId = `${usSession}-${snapshotSeed}`;
  const snapshotDir = join(outRoot, 'snapshots', snapshotId);

  const brief = DailyBriefSchema.parse({
    schemaVersion: SNAPSHOT_SCHEMA_VERSION,
    snapshotId,
    session: usSession,
    krSession,
    generatedAt,
    freshness: gradeClose('US', spxAtSession?.asOf ?? null, expectedSession),
    marketRegime,
    indexCards,
    topCatalysts,
    calendarAhead,
    batchAiSynthesis,
    facts,
  });

  // 5. Publish only the observed screener.
  const screenerBundle = buildScreenerSnapshots({
    snapshotId,
    screenerFile: v1Screener,
    registries: { screenerDb, krStockDb, themeMap, krThemeMap, koreanNames },
    fallbackAsOf: usSession,
    expectedSession,
  });

  // 6. Themes snapshot.
  const themes = buildThemesSnapshot({
    snapshotId,
    asOf: usSession,
    screenerRows: screenerBundle.core.rows,
    themeMap,
    krThemeMap,
    krStockDb,
    rrgSectors,
    rotationItems: v1Data.rotationHistory?.items ?? {},
    rotationDetail: v1RotationDetail,
    sp500Weights: v1Sp500Weights,
  });

  // 7. Library snapshot + per-manager shards.
  const libraryBundle = buildLibraryBundle({
    repoRoot,
    asOf: usSession,
    principlesCatalog: readOptionalJsonFile<V1PrinciplesCatalog>(join(publicDataDir, 'principles', 'catalog.json')),
    lessonLibrary: readOptionalJsonFile<V1LessonLibrary>(join(publicDataDir, 'principles', 'lesson-library.json')),
    atlasFoundations: readOptionalJsonFile<V1AtlasFoundations>(join(publicDataDir, 'atlas', 'foundations.json')),
    atlasPlayers: readOptionalJsonFile<V1AtlasPlayerRegistry>(join(publicDataDir, 'atlas', 'player-product-registry.json')),
    relationshipGuides: readOptionalJsonFile<V1RelationshipGuides>(join(publicDataDir, 'knowledge', 'relationship-guides.json')),
    mastersIndex: readOptionalJsonFile<V1MastersIndex>(join(publicDataDir, 'masters', 'index.json')),
    holdingsSummary: readOptionalJsonFile<V1MastersHoldingsSummary>(join(publicDataDir, 'masters', 'holdings-summary.json')),
    rawGlossary,
  });

  // 8. On-demand stock dossiers (top 80 US/KR including all priority symbols).
  const dossiers = buildStockDossiers({
    publicDataDir,
    asOf: usSession,
    generatedAt,
    screenerRows: screenerBundle.core.rows,
    expandedBySymbol: screenerBundle.expandedBySymbol,
    secSummary: v1SecSummary,
    secFiscalHistory: v1SecFiscalHistory,
    eventBriefs: v1EventBriefs,
    allCatalysts,
    targetCount: 80,
  });

  // 9. Write all validated snapshot files and compute exact SHA-256 + raw/gzip sizes.
  const manifestFiles: Record<string, SnapshotFileEntry> = {};
  const recordFile = (relPath: string, data: unknown, required: boolean): { raw: number; gz: number } => {
    const absPath = join(snapshotDir, relPath);
    const buf = writeJsonFile(absPath, data);
    const gz = compressGzip(buf);
    manifestFiles[relPath] = {
      path: `snapshots/${snapshotId}/${relPath}`,
      sha256: computeSha256Hex(buf),
      bytes: buf.byteLength,
      gzipBytes: gz.byteLength,
      required,
      contentType: 'application/json; charset=utf-8',
    };
    return { raw: buf.byteLength, gz: gz.byteLength };
  };

  const histStats = recordFile('history.json', history, true);
  const briefStats = recordFile('brief.json', brief, true);
  const screenerStats = recordFile('screener-core.json', screenerBundle.core, true);
  const themesStats = recordFile('themes.json', themes, true);
  const libraryStats = recordFile('library.json', libraryBundle.library, true);

  let dossierRawTotal = 0;
  let dossierGzTotal = 0;
  for (const [symbol, dossier] of dossiers.entries()) {
    const st = recordFile(`stocks/${symbol}.json`, dossier, false);
    dossierRawTotal += st.raw;
    dossierGzTotal += st.gz;
  }

  let masterRawTotal = 0;
  let masterGzTotal = 0;
  for (const [managerId, shard] of libraryBundle.masterShards.entries()) {
    const st = recordFile(`masters/${managerId}.json`, shard, false);
    masterRawTotal += st.raw;
    masterGzTotal += st.gz;
  }

  const manifest: SnapshotManifest = SnapshotManifestSchema.parse({
    schemaVersion: SNAPSHOT_SCHEMA_VERSION,
    snapshotId,
    publishedAt: generatedAt,
    usSession,
    krSession,
    files: manifestFiles,
  });
  const manifestBuf = writeJsonFile(join(snapshotDir, 'manifest.json'), manifest);

  const pointer: LatestPointer = LatestPointerSchema.parse({
    schemaVersion: SNAPSHOT_SCHEMA_VERSION,
    snapshotId,
    publishedAt: generatedAt,
    usSession,
    krSession,
    manifestPath: `snapshots/${snapshotId}/manifest.json`,
    previousSnapshotId: null,
  });
  const pointerBuf = writeJsonFile(join(outRoot, 'latest.json'), pointer);

  // 10. Compression report vs v1 sources.
  const v1HistoryBytes = fileSizeSafe(join(publicDataDir, 'history.json'));
  const v1BriefBytes = fileSizeSafe(join(publicDataDir, 'data.json')) + fileSizeSafe(join(publicDataDir, 'market-day.json'));
  const v1ScreenerBytes = fileSizeSafe(join(publicDataDir, 'screener.json'));

  const pctSaved = (orig: number, next: number): string =>
    orig > 0 ? `${(((orig - next) / orig) * 100).toFixed(1)}%` : 'n/a';

  console.log(`\n[pipeline] Snapshot generated: ${snapshotId}`);
  console.log(`[pipeline] Output dir: ${outRoot}`);
  console.log(`[pipeline] Sessions: US=${usSession}, KR=${krSession ?? 'n/a'} | Regime=${marketRegime.verdict} (breadth=${marketRegime.axes.find((a) => a.axis === 'breadth')?.value ?? 'null'}% @ ${marketRegime.axes.find((a) => a.axis === 'breadth')?.asOf ?? 'null'})`);
  console.log(`[pipeline] Counts: history=${history.dates.length}d x ${Object.keys(history.series).length} series, screener=${screenerBundle.core.rows.length} (ranked=${screenerBundle.core.funnel.ranked}), themes=${themes.usThemes.length} US / ${themes.krThemes.length} KR / ${themes.sectors.length} sectors / ${themes.aiSupplyChain.length} AI layers, dossiers=${dossiers.size}, masters=${libraryBundle.library.masters.length}, principles=${libraryBundle.library.principles.length}, glossary=${libraryBundle.library.glossary.length}`);
  console.log(`[pipeline] Batch AI synthesis status: ${batchAiSynthesis.status}`);
  console.log('\n[pipeline] Size comparison (v1 raw → v2 raw / v2 gzip):');
  console.log(`  history.json      : ${formatKb(v1HistoryBytes)} → ${formatKb(histStats.raw)} (${pctSaved(v1HistoryBytes, histStats.raw)}) / gz ${formatKb(histStats.gz)} (${pctSaved(v1HistoryBytes, histStats.gz)})`);
  console.log(`  brief.json        : ${formatKb(v1BriefBytes)} → ${formatKb(briefStats.raw)} (${pctSaved(v1BriefBytes, briefStats.raw)}) / gz ${formatKb(briefStats.gz)} (${pctSaved(v1BriefBytes, briefStats.gz)})`);
  console.log(`  screener-core.json: ${formatKb(v1ScreenerBytes)} → ${formatKb(screenerStats.raw)} (${pctSaved(v1ScreenerBytes, screenerStats.raw)}) / gz ${formatKb(screenerStats.gz)} (${pctSaved(v1ScreenerBytes, screenerStats.gz)})`);
  console.log(`  themes.json       : — → ${formatKb(themesStats.raw)} / gz ${formatKb(themesStats.gz)}`);
  console.log(`  library.json      : — → ${formatKb(libraryStats.raw)} / gz ${formatKb(libraryStats.gz)}`);
  console.log(`  stocks/*.json (${dossiers.size}): — → ${formatKb(dossierRawTotal)} / gz ${formatKb(dossierGzTotal)}`);
  console.log(`  masters/*.json (${libraryBundle.masterShards.size}): — → ${formatKb(masterRawTotal)} / gz ${formatKb(masterGzTotal)}`);
  console.log(`  manifest.json     : ${formatKb(manifestBuf.byteLength)} | latest.json: ${formatKb(pointerBuf.byteLength)}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
