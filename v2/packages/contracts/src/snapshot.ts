import { z } from 'zod';
import {
  CurrencyCodeSchema,
  FreshnessStatusSchema,
  IsoDaySchema,
  IsoTimestampSchema,
  MarketCodeSchema,
  ObservationFactSchema,
  UnitKindSchema,
} from './observation';

export const SNAPSHOT_SCHEMA_VERSION = 'v2.0' as const;

export const LatestPointerSchema = z.object({
  schemaVersion: z.literal(SNAPSHOT_SCHEMA_VERSION),
  snapshotId: z.string().min(1),
  publishedAt: IsoTimestampSchema,
  usSession: IsoDaySchema.nullable(),
  krSession: IsoDaySchema.nullable(),
  manifestPath: z.string().min(1),
  previousSnapshotId: z.string().min(1).nullable().optional(),
});
export type LatestPointer = z.infer<typeof LatestPointerSchema>;

export const SnapshotFileEntrySchema = z.object({
  path: z.string().min(1),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  bytes: z.number().int().nonnegative(),
  gzipBytes: z.number().int().nonnegative().optional(),
  required: z.boolean(),
  contentType: z.string().min(1).optional(),
});
export type SnapshotFileEntry = z.infer<typeof SnapshotFileEntrySchema>;

export const SnapshotManifestSchema = z.object({
  schemaVersion: z.literal(SNAPSHOT_SCHEMA_VERSION),
  snapshotId: z.string().min(1),
  publishedAt: IsoTimestampSchema,
  usSession: IsoDaySchema.nullable(),
  krSession: IsoDaySchema.nullable(),
  files: z.record(z.string(), SnapshotFileEntrySchema),
});
export type SnapshotManifest = z.infer<typeof SnapshotManifestSchema>;

export const SeriesMetaSchema = z.object({
  unit: UnitKindSchema,
  label: z.string().min(1),
  source: z.string().min(1),
  frequency: z.enum(['daily', 'weekly', 'monthly', 'quarterly', 'event']),
  market: MarketCodeSchema.optional(),
  decimals: z.number().int().min(0).max(6).optional(),
  asOf: IsoDaySchema.optional(),
});
export type SeriesMeta = z.infer<typeof SeriesMetaSchema>;

export const ColumnarHistorySchema = z
  .object({
    schemaVersion: z.literal(SNAPSHOT_SCHEMA_VERSION),
    asOf: IsoDaySchema,
    dates: z.array(IsoDaySchema),
    series: z.record(z.string(), z.array(z.number().finite().nullable())),
    meta: z.record(z.string(), SeriesMetaSchema),
  })
  .superRefine((data, ctx) => {
    const expectedLen = data.dates.length;
    for (const [key, values] of Object.entries(data.series)) {
      if (values.length !== expectedLen) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['series', key],
          message: `Series "${key}" length (${values.length}) does not match dates length (${expectedLen})`,
        });
      }
      if (!Object.prototype.hasOwnProperty.call(data.meta, key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['meta', key],
          message: `Missing SeriesMeta entry for series "${key}"`,
        });
      }
    }
    for (let i = 1; i < data.dates.length; i += 1) {
      const prev = data.dates[i - 1];
      const curr = data.dates[i];
      if (prev !== undefined && curr !== undefined && curr <= prev) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['dates', i],
          message: `dates must be strictly ascending (${prev} >= ${curr})`,
        });
        break;
      }
    }
  });
export type ColumnarHistory = z.infer<typeof ColumnarHistorySchema>;

export const RegimeAxisIdSchema = z.enum([
  'trend',
  'breadth',
  'volatility',
  'credit',
  'rates',
  'leadership',
]);
export type RegimeAxisId = z.infer<typeof RegimeAxisIdSchema>;

export const AxisStateSchema = z.enum(['favorable', 'neutral', 'burden', 'unknown']);
export type AxisState = z.infer<typeof AxisStateSchema>;

export const MarketVerdictSchema = z.enum(['우호', '중립', '다소 부담', '부담', '판정 보류']);
export type MarketVerdict = z.infer<typeof MarketVerdictSchema>;

export const AxisAssessmentSchema = z.object({
  axis: RegimeAxisIdSchema,
  state: AxisStateSchema,
  label: z.string().min(1),
  decidedBy: z.string().min(1),
  value: z.number().finite().nullable(),
  threshold: z.number().finite().nullable(),
  distanceToFlip: z.number().finite().nullable(),
  unit: UnitKindSchema,
  asOf: IsoDaySchema.nullable(),
  detail: z.string().optional(),
});
export type AxisAssessment = z.infer<typeof AxisAssessmentSchema>;

export const RegimeSummarySchema = z.object({
  verdict: MarketVerdictSchema,
  counts: z.object({
    favorable: z.number().int().nonnegative(),
    neutral: z.number().int().nonnegative(),
    burden: z.number().int().nonnegative(),
    unknown: z.number().int().nonnegative(),
  }),
  axes: z.array(AxisAssessmentSchema),
  asOf: IsoDaySchema.nullable(),
  sufficient: z.boolean(),
});
export type RegimeSummary = z.infer<typeof RegimeSummarySchema>;

export const IndexCardSchema = z.object({
  symbol: z.string().min(1),
  name: z.string().min(1),
  market: MarketCodeSchema,
  referenceProduct: z.string().min(1),
  asOf: IsoDaySchema,
  close: z.number().finite(),
  change1dPct: z.number().finite().nullable(),
  change5dPct: z.number().finite().nullable(),
  change20dPct: z.number().finite().nullable(),
  pctFrom52wHigh: z.number().finite().nullable(),
  sparkline: z.array(z.number().finite().nullable()).optional(),
});
export type IndexCard = z.infer<typeof IndexCardSchema>;

export const CatalystItemSchema = z.object({
  id: z.string().min(1),
  rank: z.number().int().positive(),
  tier: z.enum(['lead', 'major', 'minor']),
  headline: z.string().min(1),
  category: z.string().min(1),
  symbols: z.array(z.string().min(1)),
  source: z.string().min(1),
  sourceUrl: z.string().url().optional(),
  // Old snapshots may contain a synthetic 21:00Z. No basis means unconfirmed.
  publishedAt: IsoTimestampSchema.nullable(),
  timeBasis: z.enum(['article', 'record', 'sec-acceptance', 'unknown']).optional(),
  verified: z.boolean(),
  market: MarketCodeSchema.optional(),
  summary: z.string().nullable().optional(),
  eventKind: z.enum(['news', 'company_event', 'filing', 'analyst']).optional(),
});
export type CatalystItem = z.infer<typeof CatalystItemSchema>;

export const CalendarEventSchema = z.object({
  id: z.string().min(1),
  date: IsoDaySchema,
  market: MarketCodeSchema,
  kind: z.enum(['macro', 'earnings', 'central_bank', 'holiday', 'auction', 'conference', 'corporate', 'filing', 'other']),
  title: z.string().min(1),
  importance: z.enum(['high', 'medium', 'low']),
  consensus: z.string().nullable().optional(),
  previous: z.string().nullable().optional(),
  actual: z.string().nullable().optional(),
  timeKst: z.string().nullable().optional(),
  symbol: z.string().nullable().optional(),
  detail: z.string().nullable().optional(),
  url: z.string().url().optional(),
});
export type CalendarEvent = z.infer<typeof CalendarEventSchema>;

export const ScreenReadingSchema = z.object({
  eventKey: z.string().min(1).optional(),
  validUntil: z.number().int().positive().optional(),
  status: z.enum(['verified', 'unavailable']),
  text: z.string(),
  basis: z.string().nullable().optional(),
  generatedAt: IsoTimestampSchema.nullable().optional(),
  model: z.string().nullable().optional(),
});
export type ScreenReading = z.infer<typeof ScreenReadingSchema>;

export const MarketCommentarySchema = z.object({
  status: z.enum(['verified', 'unavailable']),
  generatedAt: IsoTimestampSchema.nullable().optional(),
  model: z.string().nullable().optional(),
  oneLine: z.string().nullable(),
  paragraphs: z.array(z.string()),
  diagnosis: z.string().nullable().optional(),
  sessionLines: z
    .array(
      z.object({
        id: z.string(),
        label: z.string(),
        text: z.string(),
      }),
    )
    .optional(),
});
export type MarketCommentary = z.infer<typeof MarketCommentarySchema>;

export const ScenarioConditionSchema = z.object({
  label: z.string(),
  met: z.boolean().nullable(),
});
export type ScenarioCondition = z.infer<typeof ScenarioConditionSchema>;

export const ScenarioItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  met: z.number().int(),
  total: z.number().int(),
  known: z.number().int(),
  fit: z.string(),
  conditions: z.array(ScenarioConditionSchema),
  implication: z.string().nullable().optional(),
  likelihoodWord: z.string().nullable().optional(),
  transmission: z.string().nullable().optional(),
  invalidation: z.string().nullable().optional(),
  favoredApproach: z.string().nullable().optional(),
});
export type ScenarioItem = z.infer<typeof ScenarioItemSchema>;

export const ScenarioEventBranchItemSchema = z.object({
  id: z.string(),
  outcomeLabel: z.string(),
  trigger: z.string(),
  tone: z.enum(['good', 'warn', 'bad']),
  ratesFxImpact: z.string(),
  equitySectorImpact: z.string(),
  krImpact: z.string(),
  watchMetric: z.string(),
  generalStance: z.string(),
});
export type ScenarioEventBranchItem = z.infer<typeof ScenarioEventBranchItemSchema>;

export const ScenarioEventBranchSchema = z.object({
  eventId: z.string(),
  eventTitle: z.string(),
  date: IsoDaySchema,
  timeKst: z.string().nullable(),
  baselineContext: z.string(),
  branches: z.array(ScenarioEventBranchItemSchema),
});
export type ScenarioEventBranch = z.infer<typeof ScenarioEventBranchSchema>;

export const ScenarioGuideSummarySchema = z.object({
  headline: z.string(),
  robust: z.string().nullable(),
  favoredActionLabel: z.string().nullable(),
  situation: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      text: z.string(),
    }),
  ),
});
export type ScenarioGuideSummary = z.infer<typeof ScenarioGuideSummarySchema>;

export const ScenarioStateSnapshotSchema = z.object({
  asOf: IsoDaySchema.nullable(),
  headline: z.string(),
  leadId: z.string().nullable(),
  altId: z.string().nullable().optional(),
  nextEvent: z
    .object({
      id: z.string(),
      name: z.string(),
      date: IsoDaySchema,
      when: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
  pathsDown: z
    .array(
      z.object({
        id: z.string(),
        label: z.string(),
        ok: z.boolean().nullable(),
      }),
    )
    .optional(),
  guide: ScenarioGuideSummarySchema.optional(),
  eventBranches: z.array(ScenarioEventBranchSchema).optional(),
  items: z.array(ScenarioItemSchema),
});
export type ScenarioStateSnapshot = z.infer<typeof ScenarioStateSnapshotSchema>;

export const BreadthIndexCardSchema = z.object({
  id: z.enum(['sp500', 'nasdaq', 'russell2000', 'korea']),
  name: z.string(),
  universeLabel: z.string(),
  memberCount: z.number().int().nonnegative(),
  sma20Pct: z.number().finite().nullable(),
  sma50Pct: z.number().finite().nullable(),
  sma200Pct: z.number().finite().nullable(),
  sma20Delta1dPp: z.number().finite().nullable(),
  sma50Delta1dPp: z.number().finite().nullable(),
  sma200Delta1dPp: z.number().finite().nullable(),
  sma50Delta5dPp: z.number().finite().nullable(),
  sma50Range12m: z
    .object({
      min: z.number().finite(),
      minDate: IsoDaySchema,
      max: z.number().finite(),
      maxDate: IsoDaySchema,
    })
    .nullable(),
  advanceRatioPct: z.number().finite().nullable(),
  advances: z.number().int().nonnegative().nullable(),
  declines: z.number().int().nonnegative().nullable(),
  up4Count: z.number().int().nonnegative().nullable(),
  down4Count: z.number().int().nonnegative().nullable(),
  eligible20: z.number().int().nonnegative(),
  eligible50: z.number().int().nonnegative(),
  eligible200: z.number().int().nonnegative(),
  hasHistorySeries: z.boolean(),
  bothSma50And200Pct: z.number().finite().nullable().optional(),
  eligibleBoth50And200: z.number().int().nonnegative().optional(),
});
export type BreadthIndexCard = z.infer<typeof BreadthIndexCardSchema>;

export const BreadthContributorItemSchema = z.object({
  symbol: z.string(),
  changePct: z.number().finite(),
});
export type BreadthContributorItem = z.infer<typeof BreadthContributorItemSchema>;

export const LeaderTractionSchema = z.object({
  eligible: z.number().int().nonnegative(),
  above50And200Count: z.number().int().nonnegative(),
  above50And200Pct: z.number().finite().nullable(),
  near52wHighCount: z.number().int().nonnegative(),
  near52wHighPct: z.number().finite().nullable(),
  vcpReadyCount: z.number().int().nonnegative(),
  summary: z.string(),
});
export type LeaderTraction = z.infer<typeof LeaderTractionSchema>;

export const MarketBreadthSnapshotSchema = z.object({
  asOf: IsoDaySchema,
  indices: z.array(BreadthIndexCardSchema),
  contributors: z
    .object({
      date: IsoDaySchema.nullable(),
      up4: z.array(BreadthContributorItemSchema),
      down4: z.array(BreadthContributorItemSchema),
      newHighs: z.array(BreadthContributorItemSchema),
      newLows: z.array(BreadthContributorItemSchema),
    })
    .optional(),
  leaderTraction: LeaderTractionSchema.optional(),
});
export type MarketBreadthSnapshot = z.infer<typeof MarketBreadthSnapshotSchema>;

export const MacroIndicatorCardSchema = z.object({
  id: z.string(),
  label: z.string(),
  valueText: z.string(),
  deltaText: z.string().nullable(),
  targetOrExpectation: z.string().nullable(),
  trendText: z.string().nullable(),
  periodLabel: z.string().nullable(),
  nextRelease: z.string().nullable(),
  source: z.string().nullable(),
  note: z.string(),
  sparkline: z.array(z.number().finite()),
});
export type MacroIndicatorCard = z.infer<typeof MacroIndicatorCardSchema>;

export const MacroBoardSnapshotSchema = z.object({
  groups: z.array(
    z.object({
      id: z.enum(['policy', 'inflation', 'labor', 'activity']),
      title: z.string(),
      fact: z.string(),
      items: z.array(MacroIndicatorCardSchema),
    }),
  ),
  marketExpectations: z
    .object({
      fedTargetRange: z.string().nullable(),
      us2yVsFedBp: z.number().finite().nullable(),
      bei10yPct: z.number().finite().nullable(),
      fiveYearForwardPct: z.number().finite().nullable(),
      mich1yPct: z.number().finite().nullable(),
      sepLongRunFedPct: z.number().finite().nullable(),
      real10yPct: z.number().finite().nullable(),
    })
    .optional(),
  recentAuctions: z
    .array(
      z.object({
        date: IsoDaySchema,
        tenor: z.number().int().positive(),
        highYield: z.number().finite(),
        bidToCover: z.number().finite(),
        indirectPct: z.number().finite(),
        btcGap: z.number().finite().nullable(),
        read: z.string(),
      }),
    )
    .optional(),
  surveys: z
    .object({
      aaii: z
        .object({
          asOf: z.string(),
          bullish: z.number().finite(),
          neutral: z.number().finite(),
          bearish: z.number().finite(),
          spread: z.number().finite(),
        })
        .nullable(),
      fearGreed: z
        .object({
          score: z.number().finite(),
          rating: z.string(),
          previousScore: z.number().finite().nullable(),
          previousWeek: z.number().finite().nullable(),
          asOf: z.string(),
        })
        .nullable(),
    })
    .optional(),
});
export type MacroBoardSnapshot = z.infer<typeof MacroBoardSnapshotSchema>;

export const DailyMoverItemSchema = z.object({
  // Optional for old snapshots. A reader must not date an undated move by the file date.
  asOf: IsoDaySchema.optional(),
  source: z.enum(['market-day', 'screener']).optional(),
  symbol: z.string(),
  name: z.string(),
  changePct: z.number().finite(),
  weekPct: z.number().finite().nullable(),
  rvol: z.number().finite().nullable(),
  indexBp: z.number().finite().nullable(),
  sector: z.string().nullable(),
  reasonTag: z.string().nullable(),
});
export type DailyMoverItem = z.infer<typeof DailyMoverItemSchema>;

export const RallyTrackingSchema = z.object({
  phase: z.enum(['none', 'attempt', 'confirmed']),
  phaseLabel: z.string(),
  rallyDay: z.number().int().nonnegative().nullable(),
  distributionDays: z.number().int().nonnegative().nullable(),
  lastFtdDate: IsoDaySchema.nullable(),
  baseLowDate: IsoDaySchema.nullable(),
  asOf: IsoDaySchema.nullable(),
  summary: z.string(),
});
export type RallyTracking = z.infer<typeof RallyTrackingSchema>;

export const MarketCheckpointSchema = z.object({
  id: z.string(),
  label: z.string(),
  category: z.string(),
  currentValue: z.string(),
  threshold: z.string(),
  status: z.enum(['pass', 'watch', 'alert', 'missing']),
  detail: z.string(),
  linkTo: z.string(),
});
export type MarketCheckpoint = z.infer<typeof MarketCheckpointSchema>;

export const CrossAssetDivergenceSchema = z.object({
  status: z.enum(['aligned', 'diverging', 'stressed']),
  headline: z.string(),
  summary: z.string(),
  signals: z.array(
    z.object({
      id: z.string(),
      label: z.string(),
      valueText: z.string(),
      delta5dText: z.string().nullable(),
      delta20dText: z.string().nullable(),
      tone: z.enum(['good', 'warn', 'bad', 'muted']),
      reading: z.string(),
    }),
  ),
  oilToYieldChain: z
    .object({
      wti: z.number().finite().nullable(),
      brent: z.number().finite().nullable(),
      bei10y: z.number().finite().nullable(),
      fiveYearForward: z.number().finite().nullable(),
      termPremium10: z.number().finite().nullable(),
      us10y: z.number().finite().nullable(),
      wtiChg20dPct: z.number().finite().nullable(),
      us10yChg20dBp: z.number().finite().nullable(),
      tpChg20dBp: z.number().finite().nullable(),
      chainVerdict: z.string(),
    })
    .optional(),
});
export type CrossAssetDivergence = z.infer<typeof CrossAssetDivergenceSchema>;

export const NarrativeSampleSchema = z.object({
  headline: z.string(),
  source: z.string(),
  date: IsoDaySchema.nullable(),
  category: z.string(),
  url: z.string().url().optional(),
});
export type NarrativeSample = z.infer<typeof NarrativeSampleSchema>;

export const InvestorFocusItemSchema = z.object({
  id: z.string(),
  topic: z.string(),
  mentionCount: z.number().int().nonnegative(),
  sharePct: z.number().finite().min(0).max(100),
  bullCase: z.string(),
  bearCase: z.string(),
  nextTrigger: z.string(),
  tone: z.enum(['positive', 'mixed', 'caution']),
});
export type InvestorFocusItem = z.infer<typeof InvestorFocusItemSchema>;

export const PsychologyPulseSchema = z.object({
  fearGreed: z
    .object({
      score: z.number().finite(),
      rating: z.string(),
      asOf: z.string(),
      previousScore: z.number().finite().nullable(),
      previousWeek: z.number().finite().nullable(),
      history: z.array(z.object({ date: IsoDaySchema, score: z.number().finite() })),
    })
    .nullable(),
  aaii: z
    .object({
      asOf: z.string(),
      bullish: z.number().finite(),
      neutral: z.number().finite(),
      bearish: z.number().finite(),
      spread: z.number().finite(),
    })
    .nullable(),
  volStructure: z.object({
    vix: z.number().finite().nullable(),
    vix9d: z.number().finite().nullable(),
    vix3m: z.number().finite().nullable(),
    vvix: z.number().finite().nullable(),
    move: z.number().finite().nullable(),
    skew: z.number().finite().nullable().optional(),
    termState: z.enum(['contango', 'flat', 'backwardation', 'unknown']),
    termLabel: z.string(),
  }),
  narrativeBalance: z.object({
    corpusCount: z.number().int().nonnegative(),
    positiveCount: z.number().int().nonnegative(),
    negativeCount: z.number().int().nonnegative(),
    neutralCount: z.number().int().nonnegative(),
    positivePct: z.number().finite(),
    negativePct: z.number().finite(),
    neutralPct: z.number().finite(),
    balanceScore: z.number().finite(),
    stanceLabel: z.string(),
    positiveSamples: z.array(NarrativeSampleSchema),
    negativeSamples: z.array(NarrativeSampleSchema),
  }),
  investorFocus: z.array(InvestorFocusItemSchema),
});
export type PsychologyPulse = z.infer<typeof PsychologyPulseSchema>;

export const ResearchReferenceRowSchema = z.object({
  id: z.string(),
  label: z.string(),
  entity: z.string().nullable(),
  displayValue: z.string(),
  asOf: z.string().nullable(),
  period: z.string().nullable(),
  record: z.string().nullable(),
  note: z.string(),
  stale: z.boolean(),
  sourceName: z.string().nullable(),
  sourceUrl: z.string().url().optional(),
});
export type ResearchReferenceRow = z.infer<typeof ResearchReferenceRowSchema>;

export const ResearchReferenceGroupSchema = z.object({
  id: z.string(),
  title: z.string(),
  checkedAt: z.string().nullable(),
  rows: z.array(ResearchReferenceRowSchema),
});
export type ResearchReferenceGroup = z.infer<typeof ResearchReferenceGroupSchema>;

export const GlobalFxItemSchema = z.object({
  id: z.string(),
  label: z.string(),
  value: z.number().finite(),
  decimals: z.number().int().min(0).max(4),
  asOf: IsoDaySchema,
  chg5dPct: z.number().finite().nullable(),
  chg20dPct: z.number().finite().nullable(),
  chg60dPct: z.number().finite().nullable(),
  range1yMin: z.number().finite().nullable(),
  range1yMax: z.number().finite().nullable(),
  range1yPct: z.number().finite().min(0).max(100).nullable(),
  rangeObservations: z.number().int().positive().optional(),
  isNearExtreme: z.enum(['high', 'low', 'mid']),
  sparkline: z.array(z.number().finite()),
  note: z.string(),
});
export type GlobalFxItem = z.infer<typeof GlobalFxItemSchema>;

export const SovereignRateItemSchema = z.object({
  id: z.string(),
  country: z.string(),
  label: z.string(),
  valuePct: z.number().finite(),
  asOf: IsoDaySchema,
  delta3mBp: z.number().finite().nullable(),
  frequency: z.enum(['daily', 'monthly']).optional(),
});
export type SovereignRateItem = z.infer<typeof SovereignRateItemSchema>;

export const CentralBankHeadlineSchema = z.object({
  headline: z.string(),
  source: z.string(),
  date: IsoDaySchema.nullable(),
  bank: z.enum(['Fed', 'BOJ', 'ECB', 'BOK', 'Global']),
  url: z.string().url().optional(),
});
export type CentralBankHeadline = z.infer<typeof CentralBankHeadlineSchema>;

export const GlobalFxBoardSchema = z.object({
  currencies: z.array(GlobalFxItemSchema),
  sovereignRates: z.array(SovereignRateItemSchema),
  spreadMonth: IsoDaySchema.optional(),
  usJpSpreadBp: z.number().finite().nullable(),
  usKrSpreadBp: z.number().finite().nullable(),
  centralBankHeadlines: z.array(CentralBankHeadlineSchema),
  summary: z.string(),
});
export type GlobalFxBoard = z.infer<typeof GlobalFxBoardSchema>;

export const BatchAiSynthesisSchema = z.object({
  status: z.enum(['verified', 'rejected', 'unavailable']),
  generatedAt: IsoTimestampSchema.nullable(),
  model: z.string().nullable(),
  headline: z.string().nullable(),
  whySummary: z.string().nullable(),
  regimeNarrative: z.string().nullable(),
  citedFactIds: z.array(z.string().min(1)),
  rejectedReasons: z.array(z.string()),
});
export type BatchAiSynthesis = z.infer<typeof BatchAiSynthesisSchema>;

export const LiveSessionQuoteSchema = z.object({
  id: z.string(),
  label: z.string(),
  market: z.enum(['US', 'KR', 'GLOBAL']),
  value: z.number().finite(),
  priorClose: z.number().finite().nullable(),
  changePct: z.number().finite().nullable(),
  asOf: IsoDaySchema,
  observedAt: IsoTimestampSchema.nullable(),
  quality: z.string(),
  session: z.string(),
  statusLabel: z.enum(['최신', '지연', '참고']),
  isIntraday: z.boolean(),
});
export type LiveSessionQuote = z.infer<typeof LiveSessionQuoteSchema>;

export const LiveSessionPulseSchema = z.object({
  generatedAt: IsoTimestampSchema,
  source: z.string(),
  quotes: z.array(LiveSessionQuoteSchema),
});
export type LiveSessionPulse = z.infer<typeof LiveSessionPulseSchema>;

export const KrInvestorFlowBucketSchema = z.object({
  asOf: IsoDaySchema,
  foreign1d: z.number().finite().nullable(),
  institution1d: z.number().finite().nullable(),
  individual1d: z.number().finite().nullable(),
  foreign5d: z.number().finite().nullable(),
  institution5d: z.number().finite().nullable(),
  individual5d: z.number().finite().nullable(),
  foreign20d: z.number().finite().nullable(),
  institution20d: z.number().finite().nullable(),
  individual20d: z.number().finite().nullable(),
});
export type KrInvestorFlowBucket = z.infer<typeof KrInvestorFlowBucketSchema>;

export const KrInvestorFlowSummarySchema = z.object({
  asOf: IsoDaySchema,
  source: z.string(),
  unit: z.string(),
  kospi: KrInvestorFlowBucketSchema.nullable(),
  kosdaq: KrInvestorFlowBucketSchema.nullable(),
  summary: z.string(),
});
export type KrInvestorFlowSummary = z.infer<typeof KrInvestorFlowSummarySchema>;

export const MarketFlowNodeSchema = z.object({
  id: z.enum(['us-close', 'macro-transmission', 'kr-pulse', 'leadership-rotation']),
  step: z.number().int().positive(),
  title: z.string(),
  badge: z.string(),
  tone: z.enum(['good', 'warn', 'bad', 'accent', 'muted']),
  headline: z.string(),
  bullets: z.array(z.string()),
  linkTo: z.string(),
  linkLabel: z.string(),
});
export type MarketFlowNode = z.infer<typeof MarketFlowNodeSchema>;

export const MarketFlowMapSchema = z.object({
  usSession: IsoDaySchema,
  krSession: IsoDaySchema.nullable(),
  krLiveAsOf: IsoDaySchema.nullable(),
  headline: z.string(),
  nodes: z.array(MarketFlowNodeSchema),
});
export type MarketFlowMap = z.infer<typeof MarketFlowMapSchema>;

export const NewsSourceKindSchema = z.enum(['wire', 'telegram', 'filing', 'kr']);
export type NewsSourceKind = z.infer<typeof NewsSourceKindSchema>;

export const NewsArchiveItemSchema = z.object({
  id: z.string().min(1),
  localDateKst: IsoDaySchema,
  weekdayKo: z.enum(['일', '월', '화', '수', '목', '금', '토']),
  publishedAt: IsoTimestampSchema.nullable(),
  timeBasis: z.enum(['article', 'record', 'sec-acceptance', 'unknown']).optional(),
  headline: z.string().min(1),
  summaryLines: z.array(z.string().min(1)).max(4).optional(),
  source: z.string().min(1),
  sourceKind: NewsSourceKindSchema,
  sourceUrl: z.string().url().optional(),
  category: z.string().min(1),
  symbols: z.array(z.string().min(1)),
  market: MarketCodeSchema,
  tier: z.enum(['lead', 'major', 'minor']),
  verified: z.boolean(),
  isPick: z.boolean(),
  pickReason: z.string().nullable().optional(),
  importanceScore: z.number().finite(),
});
export type NewsArchiveItem = z.infer<typeof NewsArchiveItemSchema>;

export const TrendKeywordItemSchema = z.object({
  rank: z.number().int().positive(),
  keyword: z.string().min(1),
  query: z.string().min(1),
  count: z.number().int().positive(),
  category: z.string().min(1),
  linkedSymbols: z.array(z.string().min(1)).max(5),
});
export type TrendKeywordItem = z.infer<typeof TrendKeywordItemSchema>;

export const NewsArchiveDaySummarySchema = z.object({
  date: IsoDaySchema,
  weekdayKo: z.enum(['일', '월', '화', '수', '목', '금', '토']),
  inCurrentWeek: z.boolean(),
  count: z.number().int().nonnegative(),
  pickCount: z.number().int().nonnegative(),
});
export type NewsArchiveDaySummary = z.infer<typeof NewsArchiveDaySummarySchema>;

export const NewsArchiveSnapshotSchema = z.object({
  schemaVersion: z.literal(SNAPSHOT_SCHEMA_VERSION),
  snapshotId: z.string().min(1),
  asOf: IsoDaySchema,
  windowStart: IsoDaySchema,
  windowEnd: IsoDaySchema,
  currentWeekStart: IsoDaySchema,
  currentWeekEnd: IsoDaySchema,
  totalCount: z.number().int().nonnegative(),
  days: z.array(NewsArchiveDaySummarySchema),
  picks: z.array(NewsArchiveItemSchema),
  trendKeywords: z.array(TrendKeywordItemSchema),
  items: z.array(NewsArchiveItemSchema),
});
export type NewsArchiveSnapshot = z.infer<typeof NewsArchiveSnapshotSchema>;

export const MarketTempComponentSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  score: z.number().finite(),
  raw: z.number().finite().nullable(),
});
export type MarketTempComponent = z.infer<typeof MarketTempComponentSchema>;

export const MarketTempOutcomeBucketSchema = z.object({
  n: z.number().int().nonnegative(),
  mean: z.number().finite().nullable(),
  median: z.number().finite().nullable(),
  p10: z.number().finite().nullable(),
  hitRate: z.number().finite().nullable(),
});
export type MarketTempOutcomeBucket = z.infer<typeof MarketTempOutcomeBucketSchema>;

export const MarketTempMarketSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  symbol: z.string().min(1),
  region: z.enum(['us', 'kr', 'jp']),
  asOf: IsoDaySchema,
  close: z.number().finite().nullable(),
  change1dPct: z.number().finite().nullable(),
  tempScore: z.number().finite().min(0).max(100),
  state: z.enum(['cold', 'hot', 'none']),
  stateLabel: z.string().min(1),
  coldSignals: z.number().int().nonnegative(),
  hotSignals: z.number().int().nonnegative(),
  streakDays: z.number().int().nonnegative(),
  components: z.array(MarketTempComponentSchema),
  weekAgo: z
    .object({
      date: IsoDaySchema,
      state: z.enum(['cold', 'hot', 'none']),
      coldSignals: z.number().int().nonnegative(),
      hotSignals: z.number().int().nonnegative(),
    })
    .nullable()
    .optional(),
  monthAgo: z
    .object({
      date: IsoDaySchema,
      state: z.enum(['cold', 'hot', 'none']),
      coldSignals: z.number().int().nonnegative(),
      hotSignals: z.number().int().nonnegative(),
    })
    .nullable()
    .optional(),
  historyStart: IsoDaySchema.nullable().optional(),
  outcomes: z
    .object({
      cold21: MarketTempOutcomeBucketSchema.nullable(),
      cold63: MarketTempOutcomeBucketSchema.nullable(),
      hot21: MarketTempOutcomeBucketSchema.nullable(),
      hot63: MarketTempOutcomeBucketSchema.nullable(),
      base21: MarketTempOutcomeBucketSchema.nullable(),
      base63: MarketTempOutcomeBucketSchema.nullable(),
    })
    .nullable()
    .optional(),
});
export type MarketTempMarket = z.infer<typeof MarketTempMarketSchema>;

export const MarketTemperatureBoardSchema = z.object({
  asOf: IsoDaySchema,
  sourceLabel: z.string().min(1),
  formulaNote: z.string().min(1),
  markets: z.array(MarketTempMarketSchema),
});
export type MarketTemperatureBoard = z.infer<typeof MarketTemperatureBoardSchema>;

export const DailyBriefSchema = z.object({
  schemaVersion: z.literal(SNAPSHOT_SCHEMA_VERSION),
  snapshotId: z.string().min(1),
  session: IsoDaySchema,
  krSession: IsoDaySchema.nullable().optional(),
  generatedAt: IsoTimestampSchema,
  freshness: FreshnessStatusSchema,
  marketRegime: RegimeSummarySchema,
  indexCards: z.array(IndexCardSchema),
  topCatalysts: z.array(CatalystItemSchema),
  calendarAhead: z.array(CalendarEventSchema),
  batchAiSynthesis: BatchAiSynthesisSchema,
  facts: z.array(ObservationFactSchema),
  marketCommentary: MarketCommentarySchema.optional(),
  screenReadings: z.record(z.string(), ScreenReadingSchema).optional(),
  scenarios: ScenarioStateSnapshotSchema.optional(),
  marketBreadth: MarketBreadthSnapshotSchema.optional(),
  macroBoard: MacroBoardSnapshotSchema.optional(),
  notableMovers: z.array(DailyMoverItemSchema).optional(),
  rallyTracking: RallyTrackingSchema.optional(),
  checkpoints: z.array(MarketCheckpointSchema).optional(),
  crossAssetDivergence: CrossAssetDivergenceSchema.optional(),
  psychologyPulse: PsychologyPulseSchema.optional(),
  researchReference: z.array(ResearchReferenceGroupSchema).optional(),
  globalFxBoard: GlobalFxBoardSchema.optional(),
  liveSessionPulse: LiveSessionPulseSchema.optional(),
  krInvestorFlows: KrInvestorFlowSummarySchema.optional(),
  marketFlowMap: MarketFlowMapSchema.optional(),
  trendKeywords: z.array(TrendKeywordItemSchema).optional(),
  aioPicks: z.array(NewsArchiveItemSchema).optional(),
  marketTemperature: MarketTemperatureBoardSchema.optional(),
  newsArchiveSummary: z
    .object({
      totalCount: z.number().int().nonnegative(),
      windowStart: IsoDaySchema,
      windowEnd: IsoDaySchema,
      pickCount: z.number().int().nonnegative(),
    })
    .optional(),
});
export type DailyBrief = z.infer<typeof DailyBriefSchema>;

export const FactorScoresSchema = z.object({
  momentum: z.number().finite().min(0).max(100).nullable(),
  trend: z.number().finite().min(0).max(100).nullable(),
  lowvol: z.number().finite().min(0).max(100).nullable(),
  value: z.number().finite().min(0).max(100).nullable(),
  quality: z.number().finite().min(0).max(100).nullable(),
  size: z.number().finite().min(0).max(100).nullable(),
  kalman: z.number().finite().min(0).max(100).nullable().optional(),
});
export type FactorScores = z.infer<typeof FactorScoresSchema>;

export const ScreenerStockRowSchema = z.object({
  referenceOnly: z.boolean().optional(),
  symbol: z.string().min(1),
  name: z.string().min(1),
  market: MarketCodeSchema,
  sector: z.string().nullable(),
  themes: z.array(z.string()),
  price: z.number().finite().nullable(),
  ret1d: z.number().finite().nullable(),
  ret1w: z.number().finite().nullable(),
  ret1m: z.number().finite().nullable(),
  ret3m: z.number().finite().nullable(),
  ret6m: z.number().finite().nullable().optional(),
  ret12m: z.number().finite().nullable(),
  vs50: z.number().finite().nullable(),
  vs200: z.number().finite().nullable(),
  range52: z.number().finite().min(0).max(100).nullable(),
  high52w: z.number().finite().positive().nullable().optional(),
  low52w: z.number().finite().positive().nullable().optional(),
  pctFrom52wHigh: z.number().finite().nullable().optional(),
  pctFromCloseHigh52w: z.number().finite().nullable().optional(),
  heavyDownDays25: z.number().int().nonnegative().nullable().optional(),
  rsi: z.number().finite().min(0).max(100).nullable(),
  adrPct: z.number().finite().nonnegative().nullable().optional(),
  volatility: z.number().finite().nonnegative().nullable().optional(),
  rvol20: z.number().finite().nonnegative().nullable().optional(),
  mcap: z.number().finite().positive().nullable(),
  pe: z.number().finite().nullable(),
  fpe: z.number().finite().nullable(),
  pb: z.number().finite().nullable().optional(),
  roe: z.number().finite().nullable().optional(),
  opMargin: z.number().finite().nullable(),
  netMargin: z.number().finite().nullable().optional(),
  revGrowth: z.number().finite().nullable(),
  fcfMargin: z.number().finite().nullable(),
  vcpScore: z.number().finite().min(0).max(100).nullable().optional(),
  vcpStage: z.string().nullable().optional(),
  breakoutAgo: z.number().int().nonnegative().nullable().optional(),
  factorScores: FactorScoresSchema,
  rankPercentile: z.number().finite().min(0).max(100).nullable(),
  cautionFlags: z.array(z.string()),
  asOf: IsoDaySchema,
  rets: z.array(z.number().finite()).max(20).optional(),
  adjustedCloseStatus: z.enum(['complete', 'partial', 'raw']).optional(),
  fundamentalPeriodEnd: IsoDaySchema.nullable().optional(),
  peOneOff: z.boolean().optional(),
  peLoss: z.boolean().optional(),
  pbDeficit: z.boolean().optional(),
});
export type ScreenerStockRow = z.infer<typeof ScreenerStockRowSchema>;

export const ScreenerFunnelSchema = z
  .object({
    totalUniverse: z.number().int().nonnegative(),
    evaluable: z.number().int().nonnegative(),
    passed: z.number().int().nonnegative(),
    rejected: z.number().int().nonnegative(),
    unknown: z.number().int().nonnegative(),
    ranked: z.number().int().nonnegative(),
  })
  .superRefine((f, ctx) => {
    if (f.passed + f.rejected + f.unknown !== f.totalUniverse) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Funnel mismatch: passed(${f.passed}) + rejected(${f.rejected}) + unknown(${f.unknown}) !== totalUniverse(${f.totalUniverse})`,
      });
    }
    if (f.evaluable !== f.passed + f.rejected) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Funnel mismatch: evaluable(${f.evaluable}) !== passed(${f.passed}) + rejected(${f.rejected})`,
      });
    }
    if (f.ranked > f.passed) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: `Funnel mismatch: ranked(${f.ranked}) > passed(${f.passed})`,
      });
    }
  });
export type ScreenerFunnel = z.infer<typeof ScreenerFunnelSchema>;

export const ScreenerSnapshotSchema = z.object({
  schemaVersion: z.literal(SNAPSHOT_SCHEMA_VERSION),
  snapshotId: z.string().min(1),
  market: MarketCodeSchema,
  asOf: IsoDaySchema,
  previousAsOf: IsoDaySchema.nullable(),
  modelVersion: z.string().min(1),
  activeFactors: z.object({
    US: z.array(FactorScoresSchema.keyof()),
    KR: z.array(FactorScoresSchema.keyof()),
  }).optional(),
  freshness: FreshnessStatusSchema,
  funnel: ScreenerFunnelSchema,
  retDatesByMarket: z.record(z.string(), z.array(IsoDaySchema)).optional(),
  rows: z.array(ScreenerStockRowSchema),
  tradingHalts: z.object({
    retained: z.boolean().optional(),
    checkedAt: IsoTimestampSchema,
    rows: z.array(z.object({ symbol: z.string().min(1), since: IsoDaySchema })),
  }).nullable().optional(),
  shortHistories: z.array(z.object({
    symbol: z.string().min(1), through: IsoDaySchema, sessions: z.number().int().positive().max(29),
  })).optional(),
});
export type ScreenerSnapshot = z.infer<typeof ScreenerSnapshotSchema>;

export const FinancialPeriodSchema = z.object({
  periodEnd: IsoDaySchema,
  periodType: z.enum(['FY', 'Q', 'TTM']),
  fiscalLabel: z.string().min(1),
  filedAt: IsoDaySchema.nullable().optional(),
  revenue: z.number().finite().nullable(),
  grossProfit: z.number().finite().nullable(),
  operatingIncome: z.number().finite().nullable(),
  netIncome: z.number().finite().nullable(),
  equity: z.number().finite().nullable(),
  totalAssets: z.number().finite().nullable(),
  operatingCashFlow: z.number().finite().nullable(),
  capex: z.number().finite().nullable(),
  longTermDebt: z.number().finite().nullable(),
  cash: z.number().finite().nullable(),
  shortTermInvestments: z.number().finite().nullable(),
  shares: z.number().finite().positive().nullable(),
  rd: z.number().finite().nullable(),
  buybacks: z.number().finite().nullable(),
  dividends: z.number().finite().nullable(),
  sbc: z.number().finite().nullable(),
  debtBasis: z.enum(['long-term', 'lease-inclusive']).nullable().optional(),
  debtCurrent: z.enum(['included', 'excluded']).nullable().optional(),
});
export type FinancialPeriod = z.infer<typeof FinancialPeriodSchema>;

export const OhlcvBarSchema = z
  .object({
    time: IsoDaySchema,
    open: z.number().finite().positive(),
    high: z.number().finite().positive(),
    low: z.number().finite().positive(),
    close: z.number().finite().positive(),
    volume: z.number().finite().nonnegative(),
  })
  .refine((bar) => bar.high >= bar.low, {
    message: 'OHLCV bar high must be >= low',
  });
export type OhlcvBar = z.infer<typeof OhlcvBarSchema>;

export const FilingRecordSchema = z.object({
  form: z.string().min(1),
  filedAt: IsoDaySchema,
  periodEnd: IsoDaySchema.nullable(),
  accession: z.string().min(1),
  url: z.string().url().optional(),
  summary: z.string().optional(),
});
export type FilingRecord = z.infer<typeof FilingRecordSchema>;

export const ReverseDcfInputsSnapshotSchema = z.object({
  state: z.enum(['ready', 'missing', 'stale', 'fcf_negative', 'financial_excluded', 'scale_mismatch']),
  fcf: z.number().finite().nullable(),
  marketValue: z.number().finite().nullable(),
  shares: z.number().finite().nullable(),
  sharesBasis: z.enum(['screener-row', 'sec-cover']).nullable(),
  price: z.number().finite().nullable(),
  priceDate: IsoDaySchema.nullable(),
  periodEnd: IsoDaySchema.nullable(),
  revenueCagr: z.number().finite().nullable(),
  reason: z.string().optional(),
});
export type ReverseDcfInputsSnapshot = z.infer<typeof ReverseDcfInputsSnapshotSchema>;

export const DupontSnapshotSchema = z.object({
  state: z.enum(['ready', 'missing', 'stale', 'negative_equity']),
  periodEnd: IsoDaySchema.nullable(),
  basis: z.enum(['average', 'year-end']).nullable(),
  netMargin: z.number().finite().nullable(),
  assetTurnover: z.number().finite().nullable(),
  equityMultiplier: z.number().finite().nullable(),
  roe: z.number().finite().nullable(),
  driver: z.enum(['margin', 'turnover', 'leverage']).nullable(),
});
export type DupontSnapshot = z.infer<typeof DupontSnapshotSchema>;

export const ConsensusEstimateSnapshotSchema = z.object({
  asOf: z.string(),
  fwdEps: z.number().finite().nullable(),
  fwdHi: z.number().finite().nullable(),
  fwdLo: z.number().finite().nullable(),
  fwdPeriod: z.string().nullable(),
  trailingEps: z.number().finite().nullable(),
  impliedGrowthPct: z.number().finite().nullable(),
  analystsCount: z.number().int().nonnegative().nullable(),
  up4w: z.number().int().nonnegative().nullable(),
  down4w: z.number().int().nonnegative().nullable(),
  history: z.array(
    z.object({
      period: z.string(),
      actual: z.number().finite().nullable(),
      consensus: z.number().finite().nullable(),
      surprisePct: z.number().finite().nullable(),
    }),
  ),
});
export type ConsensusEstimateSnapshot = z.infer<typeof ConsensusEstimateSnapshotSchema>;

export const StockDossierSchema = z.object({
  schemaVersion: z.literal(SNAPSHOT_SCHEMA_VERSION),
  symbol: z.string().min(1),
  name: z.string().min(1),
  market: MarketCodeSchema,
  asOf: IsoDaySchema,
  profile: z.object({
    sector: z.string().nullable(),
    industry: z.string().nullable(),
    exchange: z.string().nullable(),
    summary: z.string(),
    financialKind: z.enum(['operating', 'lending', 'insurer', 'reit']),
    sic: z.string().nullable().optional(),
    secCik: z.string().optional(),
  }),
  valueChain: z.object({
    layer: z.string().nullable(),
    upstream: z.array(z.string()),
    downstream: z.array(z.string()),
    peers: z.array(z.string()),
  }),
  catalysts: z.array(CatalystItemSchema),
  referenceOnly: z.boolean().optional(),
  krIssuer: z.object({
    name: z.string(), symbol: z.string(), industry: z.string().optional(), products: z.string().optional(),
    listed: z.string().optional(), asOf: IsoDaySchema,
    statement: z.object({
      receipt: z.string().regex(/^\d{14}$/), periodEnd: IsoDaySchema, asOf: IsoDaySchema,
      revenue: z.number().finite().optional(), operatingIncome: z.number().finite().optional(),
      netIncome: z.number().finite().optional(), assets: z.number().finite().optional(),
      equity: z.number().finite().optional(), liabilities: z.number().finite().optional(),
    }).optional(),
  }).optional(),
  research: z.object({
    asOf: IsoDaySchema,
    question: z.string().optional(),
    watch: z.array(z.object({ name: z.string(), why: z.string() })).optional(),
    links: z.array(z.object({
      kind: z.enum(['buyers', 'suppliers', 'partners', 'rivals']),
      symbol: z.string(), name: z.string(), by: z.string(), asOf: IsoDaySchema,
      context: z.string(), sources: z.array(z.object({ title: z.string(), url: z.string().url().regex(/^https?:\/\//) })).min(1),
    })).optional(),
    details: z.array(z.object({
      group: z.enum(['partners', 'customers', 'payments', 'pricing', 'rivals', 'roadmap', 'drivers', 'metrics', 'guidance', 'segments']),
      label: z.string().min(1),
      body: z.string().min(1),
      references: z.array(z.string()).min(1),
    })).optional(),
    sections: z.array(z.object({
      key: z.string(),
      text: z.string(),
      references: z.array(z.string()),
      insight: z.object({
        position: z.string().nullable(),
        exposure: z.string().nullable(),
        upside: z.string().nullable(),
        risk: z.string().nullable(),
      }).optional(),
    })),
    sources: z.array(z.object({
      id: z.string(), title: z.string(), url: z.string().url().regex(/^https?:\/\//),
    })),
    caveats: z.array(z.string()),
  }).optional(),
  thesisAngles: z.object({
    bull: z.array(z.string()),
    bear: z.array(z.string()),
    issues: z.array(z.string()),
  }),
  financials: z.object({
    currency: CurrencyCodeSchema,
    reported: z.object({
      currency: z.string().regex(/^[A-Z]{3}$/),
      periodEnd: IsoDaySchema,
      revenue: z.number().finite().nullable(),
      netIncome: z.number().finite().nullable(),
      equity: z.number().finite().nullable(),
      stale: z.boolean(),
    }).optional(),
    monthlySales: z.object({
      month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/),
      tableDate: IsoDaySchema,
      revenueTwd: z.number().positive(),
      yoyPct: z.number().finite().nullable(),
      momPct: z.number().finite().nullable(),
      ytdYoyPct: z.number().finite().nullable(),
    }).optional(),
    reportingBasis: z.enum(['US-GAAP', 'IFRS', 'K-IFRS', 'unknown']),
    ttm: FinancialPeriodSchema.nullable(),
    trailing: z.object({
      comparison: z.object({
        count: z.number().int().min(5), margin: z.number().finite(),
        growth: z.number().finite(), examples: z.array(z.string()),
      }).optional(),
      through: IsoDaySchema, revenue: z.number().finite(), netIncome: z.number().finite(),
      revenueYoy: z.number().finite().nullable(), margin: z.number().finite().nullable(),
      priorMargin: z.number().finite().nullable(), hasDerived: z.boolean(),
      unusual: z.array(IsoDaySchema),
      workingCapital: z.object({
        revenue: z.number().finite(), inventory: z.number().finite().nullable(),
        receivables: z.number().finite().nullable(),
      }).optional(),
    }).optional(),
    annual: z.array(FinancialPeriodSchema),
    quarterly: z.array(FinancialPeriodSchema),
    scaleVerified: z.boolean(),
    anomalies: z.array(z.string()),
  }),
  reverseDcfInputs: ReverseDcfInputsSnapshotSchema,
  dupont: DupontSnapshotSchema,
  filings: z.array(FilingRecordSchema),
  recentBars: z.array(OhlcvBarSchema),
  consensus: ConsensusEstimateSnapshotSchema.optional(),
});
export type StockDossier = z.infer<typeof StockDossierSchema>;

export const RrgPointSchema = z.object({
  date: IsoDaySchema,
  rsRatio: z.number().finite(),
  rsMomentum: z.number().finite(),
});
export type RrgPoint = z.infer<typeof RrgPointSchema>;

export const ThemeMemberRowSchema = z.object({
  symbol: z.string(),
  name: z.string(),
  market: MarketCodeSchema,
  price: z.number().finite().nullable(),
  ret1d: z.number().finite().nullable(),
  ret5d: z.number().finite().nullable(),
  ret20d: z.number().finite().nullable(),
  vs50: z.number().finite().nullable(),
  rsi: z.number().finite().nullable(),
  pe: z.number().finite().nullable(),
  opMargin: z.number().finite().nullable(),
  mcap: z.number().finite().nullable(),
});
export type ThemeMemberRow = z.infer<typeof ThemeMemberRowSchema>;

export const SubThemeSummarySchema = z.object({
  name: z.string(),
  symbols: z.array(z.string()),
  medianRet5d: z.number().finite().nullable(),
  medianRet20d: z.number().finite().nullable(),
});
export type SubThemeSummary = z.infer<typeof SubThemeSummarySchema>;

export const ThemeSummarySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  market: MarketCodeSchema,
  memberCount: z.number().int().nonnegative(),
  leaders: z.array(z.string()),
  ret1dMedian: z.number().finite().nullable(),
  ret5dMedian: z.number().finite().nullable(),
  ret20dMedian: z.number().finite().nullable(),
  pctAbove50d: z.number().finite().min(0).max(100).nullable(),
  strengthState: z.enum(['leading', 'improving', 'weakening', 'lagging', 'unknown']),
  rrgTrail: z.array(RrgPointSchema),
  etf: z.string().nullable().optional(),
  members: z.array(ThemeMemberRowSchema).optional(),
  subThemes: z.array(SubThemeSummarySchema).optional(),
  strongestSymbol: z.string().nullable().optional(),
  weakestSymbol: z.string().nullable().optional(),
  spread5dPp: z.number().finite().nullable().optional(),
});
export type ThemeSummary = z.infer<typeof ThemeSummarySchema>;

export const SectorTopMemberSchema = z.object({
  symbol: z.string(),
  name: z.string(),
  weightPct: z.number().finite().nullable(),
  ret1d: z.number().finite().nullable(),
  ret5d: z.number().finite().nullable(),
  ret20d: z.number().finite().nullable(),
});
export type SectorTopMember = z.infer<typeof SectorTopMemberSchema>;

export const SectorMetricSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  etf: z.string().min(1),
  weightPct: z.number().finite().nonnegative().nullable(),
  ret1d: z.number().finite().nullable(),
  ret5d: z.number().finite().nullable(),
  ret20d: z.number().finite().nullable(),
  vs50: z.number().finite().nullable(),
  fwdPe: z.number().finite().nullable(),
  coveragePct: z.number().finite().min(0).max(100),
  rrgTrail: z.array(RrgPointSchema),
  topMembers: z.array(SectorTopMemberSchema).optional(),
});
export type SectorMetric = z.infer<typeof SectorMetricSchema>;

export const Sp500MapItemSchema = z.object({
  symbol: z.string(),
  name: z.string(),
  sector: z.string(),
  sectorKo: z.string(),
  weightPct: z.number().finite().nonnegative(),
  price: z.number().finite().nullable(),
  ret1d: z.number().finite().nullable(),
  ret5d: z.number().finite().nullable(),
  ret20d: z.number().finite().nullable(),
  ret3m: z.number().finite().nullable().optional(),
  mcap: z.number().finite().nullable(),
});
export type Sp500MapItem = z.infer<typeof Sp500MapItemSchema>;

export const AiSupplyLayerSchema = z.object({
  id: z.string().min(1),
  order: z.number().int().positive(),
  name: z.string().min(1),
  description: z.string(),
  symbols: z.array(z.string()),
  medianRet20d: z.number().finite().nullable(),
  medianMargin: z.number().finite().nullable(),
});
export type AiSupplyLayer = z.infer<typeof AiSupplyLayerSchema>;

export const AiChainLayerDetailSchema = z.object({
  id: z.string(),
  order: z.number().int().positive(),
  name: z.string(),
  description: z.string(),
  ret1d: z.number().finite().nullable(),
  ret5d: z.number().finite().nullable(),
  ret20d: z.number().finite().nullable(),
  medianMargin: z.number().finite().nullable(),
  revisionsUp: z.number().int().nonnegative(),
  revisionsDown: z.number().int().nonnegative(),
  revisionsMeasured: z.number().int().nonnegative(),
  beatCount: z.number().int().nonnegative(),
  beatMeasured: z.number().int().nonnegative(),
  trailingPeMedian: z.number().finite().nullable(),
  forwardPeMedian: z.number().finite().nullable(),
  statusTag: z.enum(['compression', 'damage', 'confirmed', 'expected', 'neutral']),
  statusLabel: z.string(),
  members: z.array(
    z.object({
      symbol: z.string(),
      name: z.string(),
      market: MarketCodeSchema,
      ret1d: z.number().finite().nullable(),
      ret5d: z.number().finite().nullable(),
      ret20d: z.number().finite().nullable(),
      vs50: z.number().finite().nullable(),
      vs200: z.number().finite().nullable(),
      pe: z.number().finite().nullable(),
      fpe: z.number().finite().nullable(),
    }),
  ),
});
export type AiChainLayerDetail = z.infer<typeof AiChainLayerDetailSchema>;

export const AiBellwetherSchema = z.object({
  symbol: z.string(),
  name: z.string(),
  role: z.string(),
  price: z.number().finite().nullable(),
  ret1d: z.number().finite().nullable(),
  ret5d: z.number().finite().nullable(),
  ret20d: z.number().finite().nullable(),
  vs50: z.number().finite().nullable(),
  vs200: z.number().finite().nullable(),
  pctFrom52wHigh: z.number().finite().nullable(),
  supportNote: z.string().nullable(),
  statusTone: z.enum(['good', 'warn', 'bad', 'muted']),
  statusLabel: z.string(),
});
export type AiBellwether = z.infer<typeof AiBellwetherSchema>;

export const AiSupplyChainDashboardSchema = z.object({
  verdictTitle: z.string(),
  verdictTone: z.enum(['good', 'warn', 'bad', 'neutral']),
  verdictSummary: z.string(),
  upLayers20d: z.number().int().nonnegative(),
  downLayers20d: z.number().int().nonnegative(),
  totalLayers: z.number().int().nonnegative(),
  fundingNote: z.string().nullable(),
  taiwanRevenue: z
    .object({
      latestMonth: z.string(),
      tableDate: z.string().nullable(),
      source: z.string().nullable(),
      groups: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
          codes: z.array(z.string()),
          avgYoyPct: z.number().finite().nullable(),
          avgMomPct: z.number().finite().nullable(),
        }),
      ),
      companies: z.array(
        z.object({
          code: z.string(),
          name: z.string(),
          industry: z.string(),
          month: z.string(),
          momPct: z.number().finite().nullable(),
          yoyPct: z.number().finite().nullable(),
          ytdYoyPct: z.number().finite().nullable(),
        }),
      ),
    })
    .optional(),
  bigtechCapex: z
    .object({
      summary: z.string(),
      members: z.array(z.string()),
      endRange: z.array(z.string()),
      capexUsdBn: z.number().finite().nullable(),
      ocfUsdBn: z.number().finite().nullable(),
      fcfUsdBn: z.number().finite().nullable(),
      capexToOcfPct: z.number().finite().nullable(),
      yearAgoCapexToOcfPct: z.number().finite().nullable(),
      capexYoyPct: z.number().finite().nullable(),
      issuers: z.array(
        z.object({
          symbol: z.string(),
          name: z.string(),
          endDate: z.string().nullable(),
          capexUsdBn: z.number().finite().nullable(),
          ocfUsdBn: z.number().finite().nullable(),
          fcfUsdBn: z.number().finite().nullable(),
          capexToOcfPct: z.number().finite().nullable(),
        }),
      ),
    })
    .optional(),
  bellwethers: z.array(AiBellwetherSchema),
  layers: z.array(AiChainLayerDetailSchema),
});
export type AiSupplyChainDashboard = z.infer<typeof AiSupplyChainDashboardSchema>;

export const SubThemeBreakoutItemSchema = z.object({
  parentThemeId: z.string(),
  parentThemeName: z.string(),
  subThemeName: z.string(),
  market: MarketCodeSchema,
  memberCount: z.number().int().nonnegative(),
  medianRet5d: z.number().finite().nullable(),
  medianRet20d: z.number().finite().nullable(),
  topSymbols: z.array(z.string()),
});
export type SubThemeBreakoutItem = z.infer<typeof SubThemeBreakoutItemSchema>;

export const LeadingStockItemSchema = z.object({
  symbol: z.string(),
  name: z.string(),
  market: MarketCodeSchema,
  sector: z.string().nullable(),
  themes: z.array(z.string()),
  price: z.number().finite().nullable(),
  ret1d: z.number().finite().nullable(),
  ret5d: z.number().finite().nullable(),
  ret20d: z.number().finite().nullable(),
  ret3m: z.number().finite().nullable(),
  vs50: z.number().finite().nullable(),
  vs200: z.number().finite().nullable(),
  pctFrom52wHigh: z.number().finite().nullable(),
  rvol: z.number().finite().nullable(),
  mcap: z.number().finite().nullable(),
  classified: z.boolean(),
  sourceUniverse: z.enum(['core', 'extended']),
  roleHint: z.string().nullable().optional(),
});
export type LeadingStockItem = z.infer<typeof LeadingStockItemSchema>;

export const BreakoutCatalystSchema = z.object({
  headline: z.string(),
  source: z.string(),
  date: z.string(),
  tag: z.string(),
  url: z.string().url().optional(),
});
export type BreakoutCatalyst = z.infer<typeof BreakoutCatalystSchema>;

export const BreakoutRadarSchema = z.object({
  subThemeMovers: z.array(SubThemeBreakoutItemSchema),
  leadingStocksUs: z.array(LeadingStockItemSchema),
  leadingStocksKr: z.array(LeadingStockItemSchema),
  unclassifiedBreakouts: z.array(LeadingStockItemSchema),
  relatedCatalysts: z.array(BreakoutCatalystSchema),
});
export type BreakoutRadar = z.infer<typeof BreakoutRadarSchema>;

export const ThemesSnapshotSchema = z.object({
  schemaVersion: z.literal(SNAPSHOT_SCHEMA_VERSION),
  snapshotId: z.string().min(1),
  asOf: IsoDaySchema,
  usThemes: z.array(ThemeSummarySchema),
  krThemes: z.array(ThemeSummarySchema),
  sectors: z.array(SectorMetricSchema),
  aiSupplyChain: z.array(AiSupplyLayerSchema),
  sp500Map: z.array(Sp500MapItemSchema).optional(),
  aiSupplyChainDashboard: AiSupplyChainDashboardSchema.optional(),
  breakoutRadar: BreakoutRadarSchema.optional(),
});
export type ThemesSnapshot = z.infer<typeof ThemesSnapshotSchema>;

export const PrincipleEntrySchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  category: z.string().min(1),
  summary: z.string().min(1),
  bodyMarkdown: z.string().min(1),
  verifiedAt: IsoDaySchema,
  sources: z.array(z.string()),
});
export type PrincipleEntry = z.infer<typeof PrincipleEntrySchema>;

export const AtlasNodeSchema = z.object({
  id: z.string().min(1),
  layer: z.number().int().min(1),
  label: z.string().min(1),
  symbols: z.array(z.string()),
  role: z.string(),
});
export type AtlasNode = z.infer<typeof AtlasNodeSchema>;

export const AtlasEdgeSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  kind: z.enum(['supply', 'capex', 'revenue', 'funding', 'dependency']),
  label: z.string().optional(),
});
export type AtlasEdge = z.infer<typeof AtlasEdgeSchema>;

export const MasterManagerSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  firm: z.string().min(1),
  cik: z.string().nullable(),
  latestFilingDate: IsoDaySchema.nullable(),
  totalValueUsd: z.number().finite().nonnegative().nullable(),
  holdingCount: z.number().int().nonnegative(),
  shardPath: z.string().min(1),
});
export type MasterManager = z.infer<typeof MasterManagerSchema>;

export const GlossaryTermSchema = z.object({
  term: z.string().min(1),
  aliases: z.array(z.string()),
  category: z.string().min(1),
  definition: z.string().min(1),
  example: z.string().optional(),
});
export type GlossaryTerm = z.infer<typeof GlossaryTermSchema>;

export const AiSupplyPairSchema = z.object({
  supplier: z.string(),
  supplierName: z.string(),
  supplierPrivate: z.boolean(),
  buyer: z.string(),
  buyerName: z.string(),
  buyerPrivate: z.boolean(),
  supplierLayer: z.number().int().min(1).max(7),
  buyerLayer: z.number().int().min(1).max(7),
  note: z.string().nullable(),
});
export type AiSupplyPair = z.infer<typeof AiSupplyPairSchema>;

export const AiEcosystemAtlasSchema = z.object({
  valueChainLayers: z.array(
    z.object({
      layer: z.number().int().min(1).max(7),
      title: z.string(),
      description: z.string(),
      symbols: z.array(z.string()),
      nodeCount: z.number().int().nonnegative(),
    }),
  ),
  supplyPairs: z.array(AiSupplyPairSchema),
  supplyTotal: z.number().int().nonnegative(),
  datacenter: z.object({
    capexAsOf: z.string(),
    capexSource: z.string(),
    leadTimesAsOf: z.string(),
    leadTimesSource: z.string(),
    stages: z.array(
      z.object({
        id: z.string(),
        label: z.string(),
        capexShare: z.number().finite(),
        capexParts: z.string(),
        leadTimes: z.array(z.object({ item: z.string(), minWeeks: z.number(), maxWeeks: z.number() })),
        nextLabel: z.string().nullable(),
        criticality: z.string().nullable(),
      }),
    ),
    capexLayers: z.array(z.object({ id: z.string(), label: z.string(), share: z.number().finite(), parts: z.string() })),
    leadTimes: z.array(z.object({ item: z.string(), minWeeks: z.number(), maxWeeks: z.number(), layer: z.string(), balanced: z.boolean().optional() })),
  }),
  capitalFlows: z.object({
    reviewedAt: z.string(),
    boundary: z.string(),
    nodes: z.array(z.object({ id: z.string(), name: z.string(), listed: z.boolean(), role: z.string() })),
    edges: z.array(
      z.object({
        id: z.string(),
        from: z.string(),
        to: z.string(),
        kind: z.string(),
        kindKo: z.string(),
        what: z.string(),
        amount: z.number().finite().nullable(),
        unit: z.string().nullable(),
        announced: z.string().nullable(),
        status: z.string().nullable(),
        sourceName: z.string().nullable(),
        sourceUrl: z.string().url().optional(),
      }),
    ),
  }),
});
export type AiEcosystemAtlas = z.infer<typeof AiEcosystemAtlasSchema>;

export const InstitutionalOutlookReportSchema = z.object({
  id: z.string(),
  institution: z.string(),
  title: z.string(),
  publishedAt: z.string(),
  url: z.string().url(),
  categories: z.array(z.enum(['ai', 'rates', 'diversification', 'private'])),
  sp500Target: z.string().nullable(),
  epsForecast: z.string().nullable(),
  ratesView: z.string(),
  gdpInflationView: z.string(),
  aiView: z.string(),
  positioningTags: z.array(z.string()),
  keyTakeaways: z.array(z.string()),
  accessNote: z.string().nullable().optional(),
});
export type InstitutionalOutlookReport = z.infer<typeof InstitutionalOutlookReportSchema>;

export const InstitutionalOutlooks2027Schema = z.object({
  curatedAt: z.string(),
  curatorNote: z.string(),
  consensusThemes: z.array(z.object({ title: z.string(), countLabel: z.string(), summary: z.string() })),
  divergences: z.array(z.object({ topic: z.string(), sideA: z.string(), sideB: z.string() })),
  reports: z.array(InstitutionalOutlookReportSchema),
});
export type InstitutionalOutlooks2027 = z.infer<typeof InstitutionalOutlooks2027Schema>;

export const LibrarySnapshotSchema = z.object({
  schemaVersion: z.literal(SNAPSHOT_SCHEMA_VERSION),
  asOf: IsoDaySchema,
  principles: z.array(PrincipleEntrySchema),
  atlas: z.object({
    nodes: z.array(AtlasNodeSchema),
    edges: z.array(AtlasEdgeSchema),
  }),
  masters: z.array(MasterManagerSchema),
  glossary: z.array(GlossaryTermSchema),
  aiEcosystem: AiEcosystemAtlasSchema.optional(),
  institutionalOutlooks2027: InstitutionalOutlooks2027Schema.optional(),
});
export type LibrarySnapshot = z.infer<typeof LibrarySnapshotSchema>;
