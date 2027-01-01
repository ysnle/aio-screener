import { connectCompanies, lookupIssuers } from './lib/company-context';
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
  type IsoDay,
  type LatestPointer,
  type NewsArchiveSnapshot,
  type SnapshotFileEntry,
  type SnapshotManifest,
} from '@aio/contracts';
import { gradeClose, kstWallClock, latestCompletedSession } from '@aio/domain';
import {
  koreanTickerNames,
  readGlossary,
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
  type V1HistoryInput,
  type V1MacroHistoryInput,
} from './history-converter';
import {
  buildMarketBreadthSnapshot,
  tradableExtended,
  type V1BreadthContributorsFile,
  type V1ScreenerExtendedFile,
} from './lib/breadth-builder';
import {
  buildCatalysts,
  buildIndexCards,
  buildMarketCommentary,
  buildScenarioSnapshot,
  selectTopCatalysts,
  type V1DataFile,
  type V1EarningsCalendarFile,
  type V1MacroCalendarFile,
  type V1MacroHistoryFile,
  type V1MarketDayFile,
  type V1ScenarioStateFile,
  type V1TodayVerdictFile,
} from './lib/brief-sections-builder';
import { filterSessionAlignedScreenReadings, reconcileNotableMovers } from './lib/brief-coherence';
import { buildCalendarAhead } from './lib/calendar-ahead-builder';
import {
  buildStockDossiers,
  type KrIssuers,
  type V1ConsensusEstimatesFile,
  type V1EventBriefsFile,
  type V1SecFiscalHistoryFile,
  type V1SecSummaryFile,
} from './lib/dossiers-builder';
import { finiteOrNull, readJsonFile, readOptionalJsonFile, roundTo, writeJsonFile } from './lib/fs-utils';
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
import { buildMacroBoardSnapshot, type V1TreasuryAuctionsFile } from './lib/macro-board-builder';
import {
  buildKrInvestorFlows,
  buildLiveSessionPulse,
  buildMarketFlowMap,
  enrichScenarioSnapshot,
  type V1KrInvestorFlowsFile,
  type V1MarketSnapshotFile,
} from './lib/market-flow-builder';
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
import { buildMarketRegimeContext } from './lib/regime-inputs-builder';
import { buildScreenerSnapshots, type V1ScreenerFile } from './lib/screener-builder';
import {
  buildThemesSnapshot,
  type V1RotationDetailFile,
  type V1Sp500WeightsFile,
} from './lib/themes-builder';
import { compressGzip, computeSha256Hex } from './r2-publish';

export { buildCalendarAhead } from './lib/calendar-ahead-builder';

function fileSizeSafe(filePath: string): number {
  return existsSync(filePath) ? statSync(filePath).size : 0;
}

function formatKb(bytes: number): string {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function main(): void {
  const scriptDir = dirname(fileURLToPath(import.meta.url));
  const repoRoot = resolve(scriptDir, '../../../..');
  const publicDataDir = join(repoRoot, 'public-data');
  const outRoot = resolve(scriptDir, '../../web/public/data');
  const generatedAt = new Date().toISOString();

  console.log(`[pipeline] Reading v1 real artifacts from ${publicDataDir}`);

  // 1. Read v1 artifacts & canonical registries.
  const v1History = readJsonFile<V1HistoryInput>(join(publicDataDir, 'history.json'));
  const v1Data = readJsonFile<V1DataFile>(join(publicDataDir, 'data.json'));
  const v1Screener = readJsonFile<V1ScreenerFile & { krIssuers?: KrIssuers }>(join(publicDataDir, 'screener.json'));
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
  const rawExtended = readOptionalJsonFile<V1ScreenerExtendedFile>(join(publicDataDir, 'screener-extended.json'));
  const v1ScreenerExtended = tradableExtended(rawExtended);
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
  const rawGlossary = readGlossary({ rootDir: repoRoot });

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

  // 3. Compute market regime via `@aio/domain` `classifyMarketRegime` using `latestValid` + 60-session latches.
  const macroObj = v1Data.macro ?? {};
  const {
    marketRegime,
    spxAsOf,
    dgs10Latest,
    hyOasBp,
    hyOasAsOf,
    us10yLevelPct,
  } = buildMarketRegimeContext({ history, v1MacroHistory, macroObj, usSession });

  // 4. Build brief artifacts.
  const indexCards = buildIndexCards(history, usSession, krSession);
  const knownSymbols = new Set<string>([
    ...screenerDb.map((r) => r.sym.toUpperCase()),
    ...Object.keys(v1Screener.data ?? {}).map((s) => s.toUpperCase()),
  ]);
  const extendedSymbols = new Set<string>(
    Object.keys(rawExtended?.data ?? {}).map((s) => s.toUpperCase()),
  );
  const allCatalysts = buildCatalysts(v1MarketDay, v1Data, knownSymbols, generatedAt);
  const allRawHeadlines = allCatalysts.flatMap((c) =>
    c.publishedAt ? [{ headline: c.headline, source: c.source, date: c.publishedAt.slice(0, 10), url: c.sourceUrl }] : [],
  );
  const topCatalysts = selectTopCatalysts(allCatalysts);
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

  const matchesClose = (ts: string | null | undefined) =>
    !!ts && ts <= generatedAt && latestCompletedSession('US', Date.parse(ts))?.date === usSession;
  const commentary = buildMarketCommentary(v1Data, v1TodayVerdict);
  const marketCommentary = matchesClose(commentary?.generatedAt) ? commentary : undefined;
  const screenReadings = Object.fromEntries(
    Object.entries(filterSessionAlignedScreenReadings(
      v1Data.screenReadings?.readings, { usSession, krSession, nowMs: Date.parse(generatedAt) },
    ) ?? {}).filter(([key, item]) => {
      if (!item.generatedAt || item.generatedAt > generatedAt || !item.basis) return false;
      if (key === 'korea') return item.basis === krSession &&
        latestCompletedSession('KR', Date.parse(item.generatedAt))?.date === krSession;
      return matchesClose(item.generatedAt) && (key === 'news'
        ? item.basis <= kstWallClock(Date.parse(item.generatedAt)).date
        : item.basis === usSession);
    }),
  );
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
  const marketBreadth = buildMarketBreadthSnapshot({
    sessionMetadata: v1History.rows?.find(row => row.date === usSession)?.fieldMeta,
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
    macroCalendar: {
      schedules: {
        ...v1MacroCalendar?.schedules,
        'us-fomc': calendarAhead.filter((e) => e.id.includes(':us-fomc:')).map((e) => e.date),
      },
    },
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
      us10yPct: dgs10Latest?.value ?? null,
      us10yAsOf: dgs10Latest?.date ?? null,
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
    shortHistories: v1ScreenerExtended?.shortHistories,
    tradingHalts: v1ScreenerExtended?.tradingHalts,
    snapshotId,
    screenerFile: v1Screener,
    registries: { screenerDb, krStockDb, themeMap, krThemeMap, koreanNames },
    fallbackAsOf: usSession,
    expectedSession,
    historyCloseFallback,
    secQuality: v1SecSummary?.data,
    secQuarters: v1SecFiscalHistory?.quarters,
    secFiscalHistoryData: v1SecFiscalHistory?.data,
    consensusRows: v1ConsensusEstimates?.rows,
  });

  const notableMovers = reconcileNotableMovers({
    marketDay: v1MarketDay, usSession, screenerRows: screenerBundle.core.rows,
  });

  // 6. Themes snapshot (pass KOSPI 5d/20d returns so KR themes get real relative strength states).
  const kospiCard = indexCards.find((c) => c.symbol === '^KS11');
  const themes = buildThemesSnapshot({
    snapshotId,
    asOf: usSession,
    screenerRows: screenerBundle.core.rows.filter((row) => row.asOf === (row.market === 'KR' ? krSession : usSession)),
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

  // Include computed themes (e.g. cybersecurity) in the same navigation index as registry themes.
  const memberships = new Map<string, Set<string>>();
  for (const theme of themes.usThemes) {
    for (const member of theme.members ?? []) {
      const ids = memberships.get(member.symbol) ?? new Set<string>();
      ids.add(theme.id);
      memberships.set(member.symbol, ids);
    }
  }
  for (const row of screenerBundle.core.rows) {
    const ids = memberships.get(row.symbol);
    if (ids && row.market === 'US') row.themes = [...new Set([...row.themes, ...ids])];
  }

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
    dataNewsIntraday: [...(v1Data.newsIntraday ?? []), ...(v1Data.marketTimeline?.current?.headlines ?? [])],
    asOf: generatedAt,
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
    freshness: gradeClose('US', spxAsOf, expectedSession),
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

  // 8. On-demand stock dossiers (one file per registered symbol).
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
    twMonthlyRevenue: v1TwMonthlyRevenue,
    krIssuers: v1Screener.krIssuers,
  });

  // Expanded listings are available to search and company pages only. Keep every ranking,
  // benchmark and breadth denominator on its own original universe.
  const reference = v1ScreenerExtended?.factorSessionDateByMarket?.US ? v1ScreenerExtended : null;
  const identities = lookupIssuers(reference, dossiers);
  const lookup = reference && identities.length ? buildScreenerSnapshots({
    snapshotId, fallbackAsOf: usSession, referenceOnly: true,
    screenerFile: { ...reference, data: Object.fromEntries(identities.map(({ sym }) => [sym, reference.data?.[sym] ?? {}])) },
    registries: { screenerDb: identities, krStockDb, themeMap, krThemeMap, koreanNames },
    consensusRows: v1ConsensusEstimates?.rows,
  }) : null;
  if (lookup) {
    const extra = buildStockDossiers({
      publicDataDir, asOf: usSession, generatedAt, referenceOnly: true,
      screenerRows: lookup.core.rows, expandedBySymbol: lookup.expandedBySymbol,
      secSummary: readOptionalJsonFile<V1SecSummaryFile>(join(publicDataDir, 'sec-fundamentals-extended.json')),
      secFiscalHistory: null, eventBriefs: v1EventBriefs, consensusEstimates: v1ConsensusEstimates, allCatalysts,
    });
    for (const [symbol, dossier] of extra) dossiers.set(symbol, dossier);
  }

  connectCompanies(dossiers, readOptionalJsonFile<unknown>(join(publicDataDir, 'company-profiles', 'graph.json')));

  for (const row of [...screenerBundle.core.rows, ...(lookup?.core.rows ?? [])]) {
    const flags = dossiers.get(row.symbol)?.financials.anomalies;
    if (flags?.includes('revenue_scale') || flags?.includes('revenue_subtotal')) {
      row.revGrowth = row.netMargin = row.opMargin = row.fcfMargin = null;
    }
  }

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
  if (lookup) recordFile('screener-lookup.json', lookup.core, false);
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
