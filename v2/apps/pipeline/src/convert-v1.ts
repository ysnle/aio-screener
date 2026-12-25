import { existsSync, readdirSync, rmSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DailyBriefSchema,
  LatestPointerSchema,
  NewsArchiveSnapshotSchema,
  SNAPSHOT_SCHEMA_VERSION,
  SnapshotManifestSchema,
  asIsoDay,
  type CalendarEvent,
  type CatalystItem,
  type ColumnarHistory,
  type DailyMoverItem,
  type IndexCard,
  type IsoDay,
  type LatestPointer,
  type MarketCommentary,
  type NewsArchiveSnapshot,
  type ScenarioStateSnapshot,
  type ScreenReading,
  type SnapshotFileEntry,
  type SnapshotManifest,
} from '@aio/contracts';
import { classifyMarketRegime, resolveMarketCalendarSession, gradeClose, latestCompletedSession } from '@aio/domain';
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
import {
  buildMarketBreadthSnapshot,
  type V1BreadthContributorsFile,
  type V1ScreenerExtendedFile,
} from './lib/breadth-builder';
import {
  buildCheckpoints,
  buildCrossAssetDivergence,
  buildGlobalFxBoard,
  buildPsychologyPulse,
  buildRallyTracking,
  buildResearchReference,
} from './lib/market-pulse-builder';
import {
  buildMarketTemperatureBoard,
  buildNewsArchiveSnapshot,
  type V1TelegramDigestFile,
} from './lib/news-archive-builder';
import {
  buildKrInvestorFlows,
  buildLiveSessionPulse,
  buildMarketFlowMap,
  enrichScenarioSnapshot,
  type V1KrInvestorFlowsFile,
  type V1MarketSnapshotFile,
} from './lib/market-flow-builder';
import {
  buildStockDossiers,
  type V1ConsensusEstimatesFile,
  type V1EventBriefsFile,
  type V1SecFiscalHistoryFile,
  type V1SecSummaryFile,
} from './lib/dossiers-builder';
import {
  buildMacroBoardSnapshot,
  type V1FearGreed,
  type V1MarketSurveys,
  type V1PolicyRates,
  type V1TreasuryAuctionsFile,
} from './lib/macro-board-builder';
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
  filterSessionAlignedScreenReadings,
  reconcileNotableMovers,
} from './lib/brief-coherence';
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
  readonly policyRates?: V1PolicyRates;
  readonly fearGreed?: V1FearGreed;
  readonly marketSurveys?: V1MarketSurveys;
  readonly news?: readonly Record<string, unknown>[];
  readonly newsIntraday?: readonly Record<string, unknown>[];
  readonly marketAnalysis?: {
    readonly status?: string;
    readonly generatedAt?: string;
    readonly model?: string;
    readonly oneLine?: string;
    readonly summary?: string;
  };
  readonly screenReadings?: {
    readonly readings?: Readonly<
      Record<
        string,
        {
          readonly status?: string;
          readonly text?: string;
          readonly basis?: string;
          readonly generatedAt?: string;
          readonly model?: string;
        }
      >
    >;
  };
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
  readonly story?: {
    readonly diagnosis?: string;
    readonly lines?: readonly { readonly id?: string; readonly label?: string; readonly text?: string }[];
  };
}

interface V1ScenarioStateFile {
  readonly crossroads?: {
    readonly asOf?: string;
    readonly headline?: string;
    readonly leadId?: string | null;
    readonly nextEvent?: {
      readonly id?: string;
      readonly name?: string;
      readonly date?: string;
      readonly when?: string;
    } | null;
    readonly pathsDown?: readonly { readonly id?: string; readonly label?: string; readonly ok?: boolean | null }[];
    readonly items?: readonly {
      readonly id?: string;
      readonly title?: string;
      readonly met?: number;
      readonly total?: number;
      readonly known?: number;
      readonly fit?: string;
      readonly conditions?: readonly (readonly [string, boolean | null])[];
      readonly implication?: string | null;
    }[];
  };
}

interface V1MacroHistoryFile {
  readonly series?: Readonly<Record<string, { readonly observations?: readonly (readonly [string, number | null])[] }>>;
}

interface V1MacroCalendarFile {
  readonly events?: readonly Record<string, unknown>[];
  readonly schedules?: Readonly<Record<string, readonly string[]>>;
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

function buildIndexCards(
  history: ColumnarHistory,
  usSession: IsoDay,
  krSession: IsoDay | null = null,
): IndexCard[] {
  const specs: readonly {
    readonly key: string;
    readonly symbol: string;
    readonly name: string;
    readonly market: 'US' | 'KR';
    readonly referenceProduct: string;
  }[] = [
    { key: 'spx', symbol: '^GSPC', name: 'S&P 500', market: 'US', referenceProduct: 'SPX 지수 (Yahoo)' },
    { key: 'ndx', symbol: '^NDX', name: 'NASDAQ 100', market: 'US', referenceProduct: 'NDX 지수 (Yahoo)' },
    { key: 'nasdaq', symbol: '^IXIC', name: '나스닥 종합', market: 'US', referenceProduct: 'IXIC 지수 (Yahoo)' },
    { key: 'dow', symbol: '^DJI', name: '다우존스 30', market: 'US', referenceProduct: 'DJI 지수 (Yahoo)' },
    { key: 'sox', symbol: '^SOX', name: 'PHLX 반도체', market: 'US', referenceProduct: 'SOX 지수 (Yahoo)' },
    { key: 'rut', symbol: '^RUT', name: 'Russell 2000', market: 'US', referenceProduct: 'RUT 지수 (Yahoo)' },
    { key: 'rsp', symbol: 'RSP', name: 'S&P 500 동일가중', market: 'US', referenceProduct: 'RSP ETF (Invesco)' },
    { key: 'kospi', symbol: '^KS11', name: 'KOSPI', market: 'KR', referenceProduct: 'KOSPI 지수 (KRX/Yahoo)' },
    { key: 'kosdaq', symbol: '^KQ11', name: 'KOSDAQ', market: 'KR', referenceProduct: 'KOSDAQ 지수 (KRX/Yahoo)' },
  ];

  const cards: IndexCard[] = [];
  for (const spec of specs) {
    const targetSession = spec.market === 'KR' && krSession ? krSession : usSession;
    const latest = latestValid(history, spec.key, targetSession);
    if (!latest) continue;
    const d1 = pctChangeSessionsBack(history, spec.key, 1, latest.asOf);
    const d5 = pctChangeSessionsBack(history, spec.key, 5, latest.asOf);
    const d20 = pctChangeSessionsBack(history, spec.key, 20, latest.asOf);
    const fromHigh = pctFromRollingHigh(history, spec.key, 252, latest.asOf);
    const sparkline = recentValidPoints(history, spec.key, 20, latest.asOf).map((p) => roundTo(p.value, 2));

    cards.push({
      symbol: spec.symbol,
      name: spec.name,
      market: spec.market,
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
    const isKr = isKrCatalyst(headline, source, category);
    // US-first ordering: keep KR headlines secondary while preserving them in the full list.
    const krPenalty = isKr ? -1500 : 0;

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
        market: isKr ? 'KR' : 'US',
        eventKind: 'news',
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
    const isKr = isKrCatalyst(headline, source, category);
    const krPenalty = isKr ? -1500 : 0;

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
        market: isKr ? 'KR' : 'US',
        eventKind: 'news',
      },
    });
  }

  const usCandidates = candidates.filter((c) => c.item.market !== 'KR').sort((a, b) => b.priority - a.priority);
  // Sort KR catalysts with newest session first (recency day bucket + priority) so today's KR session
  // headlines always surface ahead of yesterday's KRX close headlines.
  const krCandidates = candidates
    .filter((c) => c.item.market === 'KR')
    .sort((a, b) => {
      const dayA = a.item.publishedAt ? a.item.publishedAt.slice(0, 10) : '';
      const dayB = b.item.publishedAt ? b.item.publishedAt.slice(0, 10) : '';
      if (dayA !== dayB) return dayB.localeCompare(dayA);
      return b.priority - a.priority;
    });
  const usDeduped = filterAndDedupeCatalysts(usCandidates.map((c) => c.item), 52);
  const krDeduped = filterAndDedupeCatalysts(krCandidates.map((c) => c.item), 10);
  return [...usDeduped, ...krDeduped].map((item, idx) => ({ ...item, rank: idx + 1 }));
}

const CALENDAR_LABELS: Readonly<Record<string, { readonly title: string; readonly kind: CalendarEvent['kind']; readonly market: CalendarEvent['market']; readonly importance: CalendarEvent['importance'] }>> = {
  'us-fomc': { title: 'FOMC 금리 결정', kind: 'central_bank', market: 'US', importance: 'high' },
  'us-cpi': { title: '미국 CPI 발표', kind: 'macro', market: 'US', importance: 'high' },
  'us-pce': { title: '미국 PCE 물가 발표', kind: 'macro', market: 'US', importance: 'high' },
  'us-gdp': { title: '미국 GDP 성장률 발표', kind: 'macro', market: 'US', importance: 'high' },
  'us-ppi': { title: '미국 PPI 발표', kind: 'macro', market: 'US', importance: 'medium' },
  'us-nfp': { title: '미국 비농업 고용(NFP)', kind: 'macro', market: 'US', importance: 'high' },
  'us-retail': { title: '미국 소매판매', kind: 'macro', market: 'US', importance: 'medium' },
  'us-ism-mfg': { title: 'ISM 제조업 PMI', kind: 'macro', market: 'US', importance: 'medium' },
  'us-ism-svc': { title: 'ISM 서비스업 PMI', kind: 'macro', market: 'US', importance: 'medium' },
  'kr-bok': { title: '한국은행 기준금리 결정', kind: 'central_bank', market: 'KR', importance: 'high' },
};

const MACRO_DETAIL_HINT: Readonly<Record<string, string>> = {
  'us-pce': '연준 공식 물가 목표(2.0%) 기준 지표 · 금리·성장주 밸류에이션 직결',
  'us-gdp': '미국 실질 GDP 성장률 및 개인소비(PCE) 기여도 점검',
  'us-cpi': '소비자 물가 및 주거비/슈퍼코어 추세 확인',
  'us-ppi': '생산자 물가 · PCE 구성 항목 선행 점검',
  'us-nfp': '비농업 일자리 증감·실업률·시간당 임금 동시 발표',
  'us-retail': '미국 소비 경기 및 실질 수요 탄력 점검',
  'us-fomc': '기준금리 결정 및 연준 의장 기자회견',
  'us-ism-mfg': '제조업 신규주문·가격·고용 지수(50 기준 확장/위축)',
  'us-ism-svc': '서비스업 경기 및 임금·물가 압력 점검',
  'kr-bok': '한국은행 기준금리 및 통화정책방향 결정',
};

const HOLIDAY_NAMES_KO: Readonly<Record<'US' | 'KR', Readonly<Record<string, string>>>> = {
  US: {
    '2026-01-01': '신정', '2026-01-19': '마틴 루서 킹 데이', '2026-02-16': '대통령의 날', '2026-04-03': '성금요일',
    '2026-05-25': '메모리얼 데이', '2026-06-19': '준틴스', '2026-07-03': '독립기념일 대체휴일', '2026-09-07': '노동절',
    '2026-11-26': '추수감사절', '2026-12-25': '성탄절',
    '2027-01-01': '신정', '2027-01-18': '마틴 루서 킹 데이', '2027-02-15': '대통령의 날', '2027-03-26': '성금요일',
    '2027-05-31': '메모리얼 데이', '2027-06-18': '준틴스 대체휴일', '2027-07-05': '독립기념일 대체휴일', '2027-09-06': '노동절',
    '2027-11-25': '추수감사절', '2027-12-24': '성탄절 대체휴일',
    '2028-01-17': '마틴 루서 킹 데이', '2028-02-21': '대통령의 날', '2028-04-14': '성금요일', '2028-05-29': '메모리얼 데이',
    '2028-06-19': '준틴스', '2028-07-04': '독립기념일', '2028-09-04': '노동절', '2028-11-23': '추수감사절', '2028-12-25': '성탄절',
  },
  KR: {
    '2026-01-01': '신정', '2026-02-16': '설 연휴', '2026-02-17': '설 연휴', '2026-02-18': '설 연휴', '2026-03-02': '삼일절 대체휴일',
    '2026-05-01': '근로자의 날', '2026-05-05': '어린이날', '2026-05-25': '부처님오신날 대체휴일', '2026-06-03': '지방선거',
    '2026-07-17': '제헌절', '2026-08-17': '광복절 대체휴일', '2026-09-24': '추석 연휴', '2026-09-25': '추석 연휴',
    '2026-10-05': '개천절 대체휴일', '2026-10-09': '한글날', '2026-12-25': '성탄절', '2026-12-31': '연말 휴장',
    '2027-01-01': '신정', '2027-02-08': '설 연휴', '2027-02-09': '설 대체휴일', '2027-03-01': '삼일절', '2027-05-03': '근로자의 날 대체휴일',
    '2027-05-05': '어린이날', '2027-05-13': '부처님오신날', '2027-07-19': '제헌절 대체휴일', '2027-08-16': '광복절 대체휴일',
    '2027-09-14': '추석 연휴', '2027-09-15': '추석 연휴', '2027-09-16': '추석 연휴', '2027-10-04': '개천절 대체휴일',
    '2027-10-11': '한글날 대체휴일', '2027-12-27': '성탄절 대체휴일', '2027-12-31': '연말 휴장',
  },
};

function halfDayTitleKo(iso: IsoDay): string {
  const mmdd = iso.slice(5);
  if (mmdd === '12-24') return '미국 증시 조기 마감 (성탄절 이브 반일장)';
  if (mmdd === '07-03') return '미국 증시 조기 마감 (독립기념일 전일 반일장)';
  if (mmdd.startsWith('11-')) return '미국 증시 조기 마감 (추수감사절 익일 반일장)';
  return '미국 증시 조기 마감 (반일장)';
}

function isUsDstDate(iso: IsoDay): boolean {
  const probe = new Date(`${iso}T17:00:00Z`);
  const nyHour = Number(
    new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', hour: '2-digit', hourCycle: 'h23' }).format(probe),
  );
  return nyHour === 13; // 17:00Z = 13:00 EDT (UTC-4) vs 12:00 EST (UTC-5)
}

function standingReleaseTimeKst(calId: string, iso: IsoDay): string | null {
  if (calId === 'kr-bok') return '10:00 KST';
  const dst = isUsDstDate(iso);
  if (calId === 'us-pce' || calId === 'us-gdp' || calId === 'us-cpi' || calId === 'us-ppi' || calId === 'us-nfp' || calId === 'us-retail') {
    return dst ? '21:30 KST' : '22:30 KST';
  }
  if (calId === 'us-ism-mfg' || calId === 'us-ism-svc') {
    return dst ? '23:00 KST' : '익일 00:00 KST';
  }
  if (calId === 'us-fomc') {
    return dst ? '익일 03:00 KST' : '익일 04:00 KST';
  }
  return null;
}

function addDaysIso(iso: IsoDay, days: number): IsoDay {
  const dt = new Date(`${iso}T12:00:00Z`);
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10) as IsoDay;
}

function formatRevCompact(rev: number | null): string | null {
  if (rev === null || !Number.isFinite(rev) || rev <= 0) return null;
  if (rev >= 1e9) return `매출 $${(rev / 1e9).toFixed(2)}B`;
  if (rev >= 1e6) return `매출 $${(rev / 1e6).toFixed(0)}M`;
  return null;
}

export function buildCalendarAhead(params: {
  readonly session: IsoDay;
  readonly macroCalendar: V1MacroCalendarFile | null;
  readonly earningsCalendar: V1EarningsCalendarFile | null;
  readonly scenarioState: V1ScenarioStateFile | null;
  readonly marketDay: V1MarketDayFile | null;
  readonly staticCalendarDir: string;
  readonly knownSymbols: ReadonlySet<string>;
  readonly extendedSymbols: ReadonlySet<string>;
  readonly macroObj: Readonly<Record<string, unknown>>;
}): CalendarEvent[] {
  const events: CalendarEvent[] = [];
  const seen = new Set<string>();
  const cutoff14 = addDaysIso(params.session, 14);
  const cutoff45 = addDaysIso(params.session, 45);

  const nextScenarioEvt = params.scenarioState?.crossroads?.nextEvent ?? null;
  const macroPreviousHint = (calId: string): string | null => {
    const m = params.macroObj;
    if (calId === 'us-pce' && finiteOrNull(m.corePce) !== null) return `근원 ${(m.corePce as number).toFixed(1)}%`;
    if (calId === 'us-cpi' && finiteOrNull(m.coreCpi) !== null) return `근원 ${(m.coreCpi as number).toFixed(1)}%`;
    if (calId === 'us-nfp' && finiteOrNull(m.unemployment) !== null) return `실업률 ${(m.unemployment as number).toFixed(1)}%`;
    return null;
  };

  const pushEvent = (evt: CalendarEvent): void => {
    if (evt.date < params.session || (evt.kind !== 'central_bank' && evt.date > cutoff45)) return;
    const key = `${evt.kind}:${evt.date}:${evt.symbol ?? evt.title}`;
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
    const isScenarioNext = nextScenarioEvt?.id === calId && nextScenarioEvt?.date === date;
    const whenMatch = isScenarioNext && nextScenarioEvt?.when ? /(\d{2}:\d{2}\s*KST)/.exec(nextScenarioEvt.when) : null;
    pushEvent({ previous: macroPreviousHint(calId), timeKst: whenMatch?.[1] ?? standingReleaseTimeKst(calId, date), detail: MACRO_DETAIL_HINT[calId] ?? null,
      id: source + ':' + calId + ':' + date, date, ...spec, title: spec.title + (tentative ? ' (잠정)' : '') });
  };
  for (const row of params.macroCalendar?.events ?? []) {
    const id = nonEmptyStringOrNull(row.calendarId);
    if (id) addDate(id, row.date, 'macro');
  }
  for (const id of Object.keys(params.macroCalendar?.schedules ?? {})) {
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

  // 4. US & KR market holidays / half-days in the next 45 days
  for (let offset = 0; offset <= 45; offset += 1) {
    const d = addDaysIso(params.session, offset);
    const usCal = resolveMarketCalendarSession('US', d);
    const dayOfWeek = new Date(`${d}T12:00:00Z`).getUTCDay();
    if (dayOfWeek !== 0 && dayOfWeek !== 6) {
      if (usCal.status === 'closed') {
        const holidayName = HOLIDAY_NAMES_KO.US[d];
        const reasonKo = holidayName ? ` (${holidayName})` : '';
        pushEvent({
          id: `holiday:US:${d}`,
          date: d,
          market: 'US',
          kind: 'holiday',
          title: `미국 증시 휴장${reasonKo}`,
          importance: 'high',
          timeKst: '전일 휴장',
          detail: 'NYSE·Nasdaq 정규장 및 애프터마켓 휴장',
        });
      } else if (usCal.status === 'open' && usCal.halfDay) {
        const closeKst = isUsDstDate(d) ? '익일 02:00 KST 마감' : '익일 03:00 KST 마감';
        pushEvent({
          id: `halfday:US:${d}`,
          date: d,
          market: 'US',
          kind: 'holiday',
          title: halfDayTitleKo(d),
          importance: 'high',
          timeKst: closeKst,
          detail: '13:00 ET 조기 마감 · 거래량 축소에 따른 변동성·FTD 판단 유의',
        });
      }
    }
    const krCal = resolveMarketCalendarSession('KR', d);
    if (dayOfWeek !== 0 && dayOfWeek !== 6 && krCal.status === 'closed') {
      const holidayName = HOLIDAY_NAMES_KO.KR[d];
      const reasonKo = holidayName ? ` (${holidayName})` : '';
      pushEvent({
        id: `holiday:KR:${d}`,
        date: d,
        market: 'KR',
        kind: 'holiday',
        title: `한국 증시 휴장${reasonKo}`,
        importance: 'high',
        timeKst: '전일 휴장',
        detail: 'KRX 정규장 휴장 · 해외 증시 변동은 익거래일 일괄 반영',
      });
    }
  }

  // 5. Upcoming Earnings (core + extended + any with analyst estimates within 14d, prioritized by weight & revenue)
  const earnCandidates = (params.earningsCalendar?.earnings ?? [])
    .flatMap((row) => {
      const date = asIsoDay(row.date);
      const symbol = nonEmptyStringOrNull(row.symbol)?.toUpperCase();
      if (!date || !symbol || date < params.session || date > cutoff45) return [];
      const inCore = params.knownSymbols.has(symbol);
      const inExt = params.extendedSymbols.has(symbol);
      const epsEst = finiteOrNull(row.epsEstimate);
      const revEst = finiteOrNull(row.revenueEstimate);
      const weight = finiteOrNull(row.indexWeight);
      if (!inCore && !(date <= cutoff14 && (inExt || epsEst !== null || revEst !== null))) return [];
      const hourRaw = nonEmptyStringOrNull(row.hour)?.toLowerCase();
      const score = (weight ?? 0) * 100 + (inCore ? 40 : 0) + (revEst ? Math.log10(Math.max(1, revEst)) : 0);
      return [{ date, symbol, epsEst, revEst, epsAct: finiteOrNull(row.epsActual), weight, hourRaw, score }];
    })
    .sort((a, b) => b.score - a.score || a.date.localeCompare(b.date))
    .slice(0, 30);

  for (const row of earnCandidates) {
    const timeKst = row.hourRaw === 'bmo' ? '장 시작 전(BMO)' : row.hourRaw === 'amc' ? '장 마감 후(AMC)' : null;
    pushEvent({
      id: `earn:${row.symbol}:${row.date}`,
      date: row.date,
      market: 'US',
      kind: 'earnings',
      title: `${row.symbol} 실적 발표`,
      symbol: row.symbol,
      importance: (row.weight !== null && row.weight >= 0.3) || (row.revEst !== null && row.revEst >= 1e9) ? 'high' : 'medium',
      consensus: row.epsEst !== null ? `EPS $${row.epsEst.toFixed(2)}` : null,
      actual: row.epsAct !== null ? `EPS $${row.epsAct.toFixed(2)}` : null,
      timeKst,
      detail: formatRevCompact(row.revEst),
    });
  }

  // 6. Recent major company events / filings / regulatory / conferences from market-day.json
  const corpEvents = (params.marketDay?.facts ?? [])
    .filter((f) => f.kind === 'company-event' && typeof f.materiality === 'number' && f.materiality >= 35)
    .sort((a, b) => ((b.materiality as number) || 0) - ((a.materiality as number) || 0))
    .slice(0, 8);
  for (const ev of corpEvents) {
    const date = asIsoDay(ev.date);
    const label = nonEmptyStringOrNull(ev.label);
    const subj = Array.isArray(ev.subjects) && typeof ev.subjects[0] === 'string' ? ev.subjects[0].toUpperCase() : null;
    const evType = nonEmptyStringOrNull(ev.event) ?? 'corporate';
    if (!date || !label) continue;
    const kindKo =
      evType === 'results'
        ? '실적 결과'
        : evType === 'filing'
          ? `${nonEmptyStringOrNull(ev.topic) ?? 'SEC'} 공시`
          : evType === 'regulatory'
            ? '규제·소송 이슈'
            : evType === 'conference'
              ? '컨퍼런스'
              : evType === 'deal'
                ? '계약·딜'
                : '주요 이벤트';
    const filingObj = isRecord(ev.filing) ? ev.filing : null;
    const chg = finiteOrNull(ev.change);
    pushEvent({
      id: nonEmptyStringOrNull(ev.id) ?? `corp:${subj ?? label}:${date}`,
      date,
      market: 'US',
      kind: evType === 'filing' ? 'filing' : evType === 'conference' ? 'conference' : 'corporate',
      title: `${label}${subj ? ` (${subj})` : ''} ${kindKo}`,
      symbol: subj,
      importance: ((ev.materiality as number) || 0) >= 42 ? 'high' : 'medium',
      timeKst: '최근 확정',
      detail: chg !== null ? `당일 변동 ${chg > 0 ? '+' : ''}${chg.toFixed(2)}%` : null,
      url: validHttpUrlOrUndefined(filingObj?.url),
    });
  }

  const kindRank = (kind: CalendarEvent['kind']): number => {
    if (kind === 'central_bank') return 0;
    if (kind === 'macro') return 1;
    if (kind === 'holiday') return 2;
    if (kind === 'auction') return 3;
    if (kind === 'corporate' || kind === 'conference' || kind === 'filing') return 4;
    return 5;
  };
  const impRank = (imp: CalendarEvent['importance']): number => (imp === 'high' ? 0 : imp === 'medium' ? 1 : 2);
  const ordered = events.sort(
    (a, b) => a.date.localeCompare(b.date) || kindRank(a.kind) - kindRank(b.kind) || impRank(a.importance) - impRank(b.importance),
  );
  // Reserve space for the next decision in each market even during earnings season.
  const next = new Set(['US', 'KR'].map(m => ordered.find(e => e.kind === 'central_bank' && e.market === m)).filter(Boolean));
  const others = ordered.filter(e => !next.has(e)).slice(0, 100 - next.size);
  return ordered.filter(e => next.has(e) || others.includes(e));

}

function buildMarketCommentary(
  dataFile: V1DataFile,
  todayVerdict: V1TodayVerdictFile | null,
): MarketCommentary | undefined {
  const ma = dataFile.marketAnalysis;
  const observed = catalystTime({ publishedAt: ma?.generatedAt }, 'article').publishedAt;
  const verified = !!observed && ma?.status === 'verified';
  const summaryText = verified ? nonEmptyStringOrNull(ma?.summary) : null;
  const paragraphs = summaryText
    ? summaryText
        .split(/\n+/)
        .map((p) => p.trim())
        .filter((p) => p.length > 0)
    : [];
  const oneLine = nonEmptyStringOrNull(ma?.oneLine) ?? nonEmptyStringOrNull(todayVerdict?.heroLine);
  const diagnosis = nonEmptyStringOrNull(todayVerdict?.story?.diagnosis);
  const sessionLines = (todayVerdict?.story?.lines ?? [])
    .flatMap((line) => {
      const text = nonEmptyStringOrNull(line.text);
      if (!text) return [];
      return [{ id: nonEmptyStringOrNull(line.id) ?? 'line', label: line.label ?? '', text }];
    });

  if (!oneLine && paragraphs.length === 0 && sessionLines.length === 0) return undefined;
  return {
    status: verified && paragraphs.length > 0 ? 'verified' : 'unavailable',
    generatedAt: verified ? observed : null,
    model: nonEmptyStringOrNull(ma?.model),
    oneLine,
    paragraphs,
    diagnosis,
    sessionLines: sessionLines.length > 0 ? sessionLines : undefined,
  };
}

function buildScreenReadingsMap(dataFile: V1DataFile): Record<string, ScreenReading> | undefined {
  const rawReadings = dataFile.screenReadings?.readings;
  if (!rawReadings) return undefined;
  const out: Record<string, ScreenReading> = {};
  for (const [key, val] of Object.entries(rawReadings)) {
    const text = nonEmptyStringOrNull(val?.text);
    const observed = catalystTime({ publishedAt: val?.generatedAt }, 'article').publishedAt;
    if (!observed || !text || val?.status !== 'verified') continue;
    out[key] = {
      status: 'verified',
      text,
      basis: nonEmptyStringOrNull(val?.basis),
      generatedAt: observed,
      model: nonEmptyStringOrNull(val?.model),
    };
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function buildScenarioSnapshot(raw: V1ScenarioStateFile | null): ScenarioStateSnapshot | undefined {
  const cr = raw?.crossroads;
  if (!cr || !Array.isArray(cr.items) || cr.items.length === 0) return undefined;
  const items = cr.items.flatMap((it) => {
    const id = nonEmptyStringOrNull(it.id);
    const title = nonEmptyStringOrNull(it.title);
    if (!id || !title) return [];
    const conditions = (it.conditions ?? []).flatMap((pair: readonly [string, boolean | null]) => {
      if (!Array.isArray(pair) || typeof pair[0] !== 'string') return [];
      return [{ label: pair[0], met: typeof pair[1] === 'boolean' ? pair[1] : null }];
    });
    return [
      {
        id,
        title,
        met: typeof it.met === 'number' ? Math.round(it.met) : 0,
        total: typeof it.total === 'number' ? Math.round(it.total) : conditions.length,
        known: typeof it.known === 'number' ? Math.round(it.known) : conditions.filter((c: { met: boolean | null }) => c.met !== null).length,
        fit: nonEmptyStringOrNull(it.fit) ?? '',
        conditions,
        implication: nonEmptyStringOrNull(it.implication),
      },
    ];
  });
  if (items.length === 0) return undefined;
  const nextEvt = cr.nextEvent;
  const nextDate = asIsoDay(nextEvt?.date);
  return {
    asOf: asIsoDay(cr.asOf),
    headline: nonEmptyStringOrNull(cr.headline) ?? '',
    leadId: nonEmptyStringOrNull(cr.leadId),
    nextEvent:
      nextEvt && nextDate && nonEmptyStringOrNull(nextEvt.id) && nonEmptyStringOrNull(nextEvt.name)
        ? {
            id: nextEvt.id!,
            name: nextEvt.name!,
            date: nextDate,
            when: nonEmptyStringOrNull(nextEvt.when),
          }
        : null,
    pathsDown: (cr.pathsDown ?? []).flatMap((p) => {
      if (!p.id || !p.label) return [];
      return [{ id: p.id, label: p.label, ok: typeof p.ok === 'boolean' ? p.ok : null }];
    }),
    items,
  };
}

function buildNotableMovers(marketDay: V1MarketDayFile | null): DailyMoverItem[] {
  return (marketDay?.facts ?? [])
    .filter((f) => f.kind === 'stock-move')
    .sort((a, b) => ((b.materiality as number) || 0) - ((a.materiality as number) || 0))
    .slice(0, 10)
    .flatMap((f) => {
      const sym = Array.isArray(f.subjects) && typeof f.subjects[0] === 'string' ? f.subjects[0].toUpperCase() : null;
      const chg = finiteOrNull(f.change);
      if (!sym || chg === null) return [];
      const whyArr = Array.isArray(f.why) ? f.why.filter((x): x is string => typeof x === 'string') : [];
      return [
        {
          symbol: sym,
          name: nonEmptyStringOrNull(f.label) ?? sym,
          changePct: roundTo(chg, 2),
          weekPct: finiteOrNull(f.week) !== null ? roundTo(f.week as number, 2) : null,
          rvol: finiteOrNull(f.rvol) !== null ? roundTo(f.rvol as number, 2) : null,
          indexBp: finiteOrNull(f.indexBp) !== null ? roundTo(f.indexBp as number, 1) : null,
          sector: nonEmptyStringOrNull(f.sector),
          reasonTag: whyArr[0] ?? (nonEmptyStringOrNull(f.rank) === 'lead' ? '핵심' : null),
        },
      ];
    });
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
  const v1ScreenerExtended = readOptionalJsonFile<V1ScreenerExtendedFile>(join(publicDataDir, 'screener-extended.json'));
  const v1BreadthContributors = readOptionalJsonFile<V1BreadthContributorsFile>(join(publicDataDir, 'breadth-contributors.json'));
  const v1TreasuryAuctions = readOptionalJsonFile<V1TreasuryAuctionsFile>(join(publicDataDir, 'treasury-auctions.json'));
  const v1ScenarioState = readOptionalJsonFile<V1ScenarioStateFile>(join(publicDataDir, 'scenario-state.json'));
  const v1ConsensusEstimates = readOptionalJsonFile<V1ConsensusEstimatesFile>(join(publicDataDir, 'consensus-estimates.json'));
  const v1TwMonthlyRevenue = readOptionalJsonFile<Record<string, unknown>>(join(publicDataDir, 'tw-monthly-revenue.json'));
  const v1BigtechCashflow = readOptionalJsonFile<Record<string, unknown>>(join(publicDataDir, 'bigtech-cashflow.json'));
  const v1ResearchReference = readOptionalJsonFile<Record<string, unknown>>(join(publicDataDir, 'research-reference.json'));
  const v1MarketSnapshot = readOptionalJsonFile<V1MarketSnapshotFile>(join(publicDataDir, 'market-snapshot.json'));
  const v1KrInvestorFlows = readOptionalJsonFile<V1KrInvestorFlowsFile>(join(publicDataDir, 'kr-investor-flows.json'));
  const v1TelegramDigest = readOptionalJsonFile<V1TelegramDigestFile>(join(publicDataDir, 'telegram-digest.json'));
  const v1MarketTemperature = readOptionalJsonFile<Record<string, unknown>>(join(publicDataDir, 'market-temperature.json'));

  let previousNewsArchive: NewsArchiveSnapshot | null = null;
  const prevPointer = readOptionalJsonFile<LatestPointer>(join(outRoot, 'latest.json'));
  if (prevPointer?.snapshotId) {
    const rawPrevArchive = readOptionalJsonFile<unknown>(join(outRoot, 'snapshots', prevPointer.snapshotId, 'news-archive.json'));
    if (rawPrevArchive) {
      const parsedPrev = NewsArchiveSnapshotSchema.safeParse(rawPrevArchive);
      if (parsedPrev.success) previousNewsArchive = parsedPrev.data;
    }
  }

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

  // Compute 60-session hysteresis latches from cleaned trading-session history
  let breadthLatchedWeak = false;
  for (const pt of recentValidPoints(history, 'breadth50', 60, usSession)) {
    if (pt.value < 40) breadthLatchedWeak = true;
    else if (pt.value >= 45) breadthLatchedWeak = false;
  }
  let volLatchedStress = false;
  for (const pt of recentValidPoints(history, 'vix', 60, usSession)) {
    if (pt.value >= 25) volLatchedStress = true;
    else if (pt.value < 19) volLatchedStress = false;
  }
  let hy20StressLatched = false;
  const hyObsAll = (v1MacroHistory?.series?.hyOas?.observations ?? [])
    .map((pair) => ({ date: asIsoDay(pair[0]), value: finiteOrNull(pair[1]) }))
    .filter((p): p is { date: IsoDay; value: number } => p.date !== null && p.value !== null);
  const hyStart = Math.max(20, hyObsAll.length - 60);
  for (let i = hyStart; i < hyObsAll.length; i += 1) {
    const d20Bp = (hyObsAll[i]!.value - hyObsAll[i - 20]!.value) * 100;
    if (d20Bp >= 50) hy20StressLatched = true;
    else if (d20Bp < 25) hy20StressLatched = false;
  }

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
      latchedWeak: breadthLatchedWeak,
    },
    volatility: {
      vix: vixLatest?.value ?? null,
      vix3m: vix3mLatest?.value ?? null,
      vix5dChangePct: vix5d,
      latchedStress: volLatchedStress,
    },
    credit: {
      asOf: hyOasAsOf,
      hyOasBp,
      hyDelta5dBp,
      hyDelta20dBp,
      hy20StressLatched,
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
  const indexCards = buildIndexCards(history, usSession, krSession);
  const knownSymbols = new Set<string>([
    ...screenerDb.map((r) => r.sym.toUpperCase()),
    ...Object.keys(v1Screener.data ?? {}).map((s) => s.toUpperCase()),
  ]);
  const extendedSymbols = new Set<string>(
    Object.keys(v1ScreenerExtended?.data ?? {}).map((s) => s.toUpperCase()),
  );
  const allCatalysts = buildCatalysts(v1MarketDay, v1Data, knownSymbols);
  const allRawHeadlines = allCatalysts.flatMap(c => c.publishedAt ? [{ headline: c.headline, source: c.source, date: c.publishedAt.slice(0, 10), url: c.sourceUrl }] : []);
  // Reserve up to 4 US slots for extreme macro/FX (BOJ/yen/DXY) and surging theme (cyber/AI hacking) headlines
  const COVERAGE_RE = /해킹|사이버|보안|파로알토|팔로알토|cyber|hack|palo alto|crowdstrike|fortinet|\bboj\b|일본은행|엔화|달러\s*인덱스|dxy/i;
  const topKr = allCatalysts.filter((c) => c.market === 'KR').slice(0, 10);
  const usPool = allCatalysts.filter((c) => c.market !== 'KR');
  const usCap = Math.max(0, 50 - topKr.length);
  const topUs = usPool.slice(0, usCap);
  const existingKeys = new Set([...topUs, ...topKr].map((c) => c.headline.toLowerCase().slice(0, 42)));
  const bonusItems: CatalystItem[] = [];
  for (const h of usPool.slice(usCap)) {
    if (bonusItems.length >= 4) break;
    if (
      COVERAGE_RE.test(h.headline) &&
      !/코스피|코스닥|한국은행|금통위|삼성전자|SK하이닉스|원\/달러|국내\s*증시/i.test(h.headline) &&
      !existingKeys.has(h.headline.toLowerCase().slice(0, 42))
    ) {
      existingKeys.add(h.headline.toLowerCase().slice(0, 42));
      bonusItems.push(h);
    }
  }
  const trimmedUs = bonusItems.length > 0 ? [...topUs.slice(0, Math.max(0, usCap - bonusItems.length)), ...bonusItems] : topUs;
  const topCatalysts = [...trimmedUs, ...topKr].map((item, idx) => ({ ...item, rank: idx + 1 }));
  const calendarAhead = buildCalendarAhead({
    session: usSession,
    macroCalendar: v1MacroCalendar,
    earningsCalendar: v1EarningsCalendar,
    scenarioState: v1ScenarioState,
    marketDay: v1MarketDay,
    staticCalendarDir: join(repoRoot, 'content', 'calendar'),
    knownSymbols,
    extendedSymbols,
    macroObj,
  });

  const matchesClose = (ts: string | null | undefined) => !!ts && ts <= generatedAt &&
    latestCompletedSession('US', Date.parse(ts))?.date === usSession;
  const commentary = buildMarketCommentary(v1Data, v1TodayVerdict);
  const marketCommentary = matchesClose(commentary?.generatedAt) ? commentary : undefined;
  const screenReadings = Object.fromEntries(Object.entries(buildScreenReadingsMap(v1Data) ?? {})
    .filter(([, item]) => matchesClose(item.generatedAt)));
  const scenarios = enrichScenarioSnapshot({
    base: buildScenarioSnapshot(v1ScenarioState),
    rawScenarioFile: v1ScenarioState as Record<string, unknown> | null,
    calendarAhead,
    macroObj,
    history,
    session: usSession,
  });
  const liveSessionPulse = buildLiveSessionPulse(v1MarketSnapshot, history);
  const krInvestorFlows = buildKrInvestorFlows(v1KrInvestorFlows);
  const notableMovers = buildNotableMovers(v1MarketDay);
  const marketBreadth = buildMarketBreadthSnapshot({
    krSession,
    asOf: usSession,
    history,
    screenerFile: v1Screener,
    screenerExtended: v1ScreenerExtended,
    sp500Weights: v1Sp500Weights,
    breadthContributors: v1BreadthContributors,
  });
  const macroBoard = buildMacroBoardSnapshot({
    session: usSession,
    macroObj,
    policyRates: v1Data.policyRates ?? null,
    macroHistory: v1MacroHistory,
    macroCalendar: { schedules: {
      ...v1MacroCalendar?.schedules,
      'us-fomc': calendarAhead.filter(e => e.id.includes(':us-fomc:')).map(e => e.date),
    } },
    treasuryAuctions: v1TreasuryAuctions,
    marketSurveys: v1Data.marketSurveys ?? null,
    fearGreed: v1Data.fearGreed ?? null,
  });

  const rallyTracking = buildRallyTracking(v1History, usSession);
  const crossAssetDivergence = buildCrossAssetDivergence(history, macroObj, usSession);
  const checkpoints = buildCheckpoints({
    session: usSession,
    history,
    rallyTracking,
    breadth: marketBreadth,
    crossAsset: crossAssetDivergence,
    calendarAhead,
  });
  const psychologyPulse = buildPsychologyPulse({
    v1Data: v1Data as Record<string, unknown>,
    v1MarketDay: v1MarketDay as { readonly facts?: readonly Record<string, unknown>[] } | null,
    history,
    session: usSession,
  });
  const researchReference = buildResearchReference(v1ResearchReference, usSession);
  const globalFxBoard = buildGlobalFxBoard({
    history,
    v1MacroHistory: v1MacroHistory as Record<string, unknown> | null,
    v1Data: v1Data as Record<string, unknown>,
    v1MarketDay: v1MarketDay as { readonly facts?: readonly Record<string, unknown>[] } | null,
    session: usSession,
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

  // 5. Publish only the observed screener (hydrate verified history closes, SEC FCF margin, consensus Fwd P/E).
  const historyCloseFallback = new Map<string, number>();
  for (const [seriesKey, sym] of [
    ['soxx', 'SOXX'],
    ['smh', 'SMH'],
    ['rsp', 'RSP'],
    ['tlt', 'TLT'],
  ] as const) {
    const pt = latestValid(history, seriesKey, usSession);
    if (pt && pt.asOf === usSession && Number.isFinite(pt.value) && pt.value > 0) {
      historyCloseFallback.set(sym, roundTo(pt.value, 2));
    }
  }
  const screenerBundle = buildScreenerSnapshots({
    snapshotId,
    screenerFile: v1Screener,
    registries: { screenerDb, krStockDb, themeMap, krThemeMap, koreanNames },
    fallbackAsOf: usSession,
    expectedSession,
    historyCloseFallback,
    secFiscalHistoryData: v1SecFiscalHistory?.data,
    consensusRows: v1ConsensusEstimates?.rows,
  });

  // 6. Themes snapshot (pass KOSPI 5d/20d returns so KR themes get real relative strength states).
  const kospiCard = indexCards.find((c) => c.symbol === '^KS11');
  const themes = buildThemesSnapshot({
    snapshotId,
    asOf: usSession,
    screenerRows: screenerBundle.core.rows.filter(row => row.asOf === (row.market === 'KR' ? krSession : usSession)),
    themeMap,
    krThemeMap,
    krStockDb,
    rrgSectors,
    rotationItems: v1Data.rotationHistory?.items ?? {},
    rotationDetail: v1RotationDetail,
    sp500Weights: v1Sp500Weights,
    rawScreenerData: v1Screener.data ?? null,
    consensusEstimates: v1ConsensusEstimates,
    twMonthlyRevenue: v1TwMonthlyRevenue,
    bigtechCashflow: v1BigtechCashflow,
    hyOasBp,
    us10yPct: us10yLevelPct,
    kospiRet5d: kospiCard?.change5dPct ?? null,
    kospiRet20d: kospiCard?.change20dPct ?? null,
    screenerExtended: v1ScreenerExtended,
    headlines: allRawHeadlines,
  });

  const marketFlowMap = buildMarketFlowMap({
    usSession,
    krSession,
    indexCards,
    marketRegime,
    rallyTracking,
    crossAsset: crossAssetDivergence,
    breadth: marketBreadth,
    psychology: psychologyPulse,
    livePulse: liveSessionPulse,
    krFlows: krInvestorFlows,
    themes,
  });

  const newsArchive = buildNewsArchiveSnapshot({
    snapshotId,
    usSession,
    krSession,
    topCatalysts,
    marketDayFacts: v1MarketDay?.facts as readonly Record<string, unknown>[] | undefined,
    dataNews: v1Data.news as readonly Record<string, unknown>[] | undefined,
    dataNewsIntraday: v1Data.newsIntraday as readonly Record<string, unknown>[] | undefined,
    telegramDigest: v1TelegramDigest,
    eventBriefs: v1EventBriefs as { readonly briefs?: readonly Record<string, unknown>[] } | null,
    previousArchive: previousNewsArchive,
    knownSymbols,
  });
  const marketTemperature = buildMarketTemperatureBoard(v1MarketTemperature, usSession);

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
    ...(marketCommentary ? { marketCommentary } : {}),
    ...(screenReadings ? { screenReadings } : {}),
    ...(scenarios ? { scenarios } : {}),
    marketBreadth,
    macroBoard,
    ...(notableMovers.length > 0 ? { notableMovers } : {}),
    rallyTracking,
    checkpoints,
    crossAssetDivergence,
    psychologyPulse,
    ...(researchReference.length > 0 ? { researchReference } : {}),
    globalFxBoard,
    ...(liveSessionPulse ? { liveSessionPulse } : {}),
    ...(krInvestorFlows ? { krInvestorFlows } : {}),
    marketFlowMap,
    ...(newsArchive.trendKeywords.length > 0 ? { trendKeywords: newsArchive.trendKeywords } : {}),
    ...(newsArchive.picks.length > 0 ? { aioPicks: newsArchive.picks } : {}),
    ...(marketTemperature ? { marketTemperature } : {}),
    newsArchiveSummary: {
      totalCount: newsArchive.totalCount,
      windowStart: newsArchive.windowStart,
      windowEnd: newsArchive.windowEnd,
      pickCount: newsArchive.picks.length,
    },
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
    consensusEstimates: v1ConsensusEstimates,
    allCatalysts,
    retDatesByMarket: screenerBundle.core.retDatesByMarket,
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
  const newsArchiveStats = recordFile('news-archive.json', newsArchive, false);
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

  // Prune stale local snapshot directories so repeated conversions never bloat Vite dist/.
  const snapshotsRoot = join(outRoot, 'snapshots');
  if (existsSync(snapshotsRoot)) {
    for (const entry of readdirSync(snapshotsRoot, { withFileTypes: true })) {
      if (entry.isDirectory() && entry.name !== snapshotId) {
        rmSync(join(snapshotsRoot, entry.name), { recursive: true, force: true });
      }
    }
  }

  // 10. Compression report vs v1 sources.
  const v1HistoryBytes = fileSizeSafe(join(publicDataDir, 'history.json'));
  const v1BriefBytes = fileSizeSafe(join(publicDataDir, 'data.json')) + fileSizeSafe(join(publicDataDir, 'market-day.json'));
  const v1ScreenerBytes = fileSizeSafe(join(publicDataDir, 'screener.json'));

  const pctSaved = (orig: number, next: number): string =>
    orig > 0 ? `${(((orig - next) / orig) * 100).toFixed(1)}%` : 'n/a';

  console.log(`\n[pipeline] Snapshot generated: ${snapshotId}`);
  console.log(`[pipeline] Output dir: ${outRoot}`);
  console.log(`[pipeline] Sessions: US=${usSession}, KR=${krSession ?? 'n/a'} | Regime=${marketRegime.verdict} (breadth=${marketRegime.axes.find((a) => a.axis === 'breadth')?.value ?? 'null'}% @ ${marketRegime.axes.find((a) => a.axis === 'breadth')?.asOf ?? 'null'})`);
  console.log(`[pipeline] Counts: history=${history.dates.length}d x ${Object.keys(history.series).length} series, news=${topCatalysts.length}, calendar=${calendarAhead.length}, breadth=${marketBreadth.indices.map((i) => `${i.id}:${i.sma50Pct ?? 'n/a'}%/${i.memberCount}`).join(', ')}, screener=${screenerBundle.core.rows.length} (ranked=${screenerBundle.core.funnel.ranked}), themes=${themes.usThemes.length} US / ${themes.krThemes.length} KR / ${themes.sectors.length} sectors / sp500Map=${themes.sp500Map?.length ?? 0} / ${themes.aiSupplyChain.length} AI layers, dossiers=${dossiers.size}, masters=${libraryBundle.library.masters.length}, principles=${libraryBundle.library.principles.length}, glossary=${libraryBundle.library.glossary.length}`);
  console.log(`[pipeline] Batch AI synthesis status: ${batchAiSynthesis.status}`);
  console.log('\n[pipeline] Size comparison (v1 raw → v2 raw / v2 gzip):');
  console.log(`  history.json      : ${formatKb(v1HistoryBytes)} → ${formatKb(histStats.raw)} (${pctSaved(v1HistoryBytes, histStats.raw)}) / gz ${formatKb(histStats.gz)} (${pctSaved(v1HistoryBytes, histStats.gz)})`);
  console.log(`  brief.json        : ${formatKb(v1BriefBytes)} → ${formatKb(briefStats.raw)} (${pctSaved(v1BriefBytes, briefStats.raw)}) / gz ${formatKb(briefStats.gz)} (${pctSaved(v1BriefBytes, briefStats.gz)})`);
  console.log(`  news-archive.json : — → ${formatKb(newsArchiveStats.raw)} / gz ${formatKb(newsArchiveStats.gz)} (${newsArchive.totalCount} items, ${newsArchive.windowStart}..${newsArchive.windowEnd})`);
  console.log(`  screener-core.json: ${formatKb(v1ScreenerBytes)} → ${formatKb(screenerStats.raw)} (${pctSaved(v1ScreenerBytes, screenerStats.raw)}) / gz ${formatKb(screenerStats.gz)} (${pctSaved(v1ScreenerBytes, screenerStats.gz)})`);
  console.log(`  themes.json       : — → ${formatKb(themesStats.raw)} / gz ${formatKb(themesStats.gz)}`);
  console.log(`  library.json      : — → ${formatKb(libraryStats.raw)} / gz ${formatKb(libraryStats.gz)}`);
  console.log(`  stocks/*.json (${dossiers.size}): — → ${formatKb(dossierRawTotal)} / gz ${formatKb(dossierGzTotal)}`);
  console.log(`  masters/*.json (${libraryBundle.masterShards.size}): — → ${formatKb(masterRawTotal)} / gz ${formatKb(masterGzTotal)}`);
  console.log(`  manifest.json     : ${formatKb(manifestBuf.byteLength)} | latest.json: ${formatKb(pointerBuf.byteLength)}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
