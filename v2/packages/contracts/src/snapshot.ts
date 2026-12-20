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
});
export type CatalystItem = z.infer<typeof CatalystItemSchema>;

export const CalendarEventSchema = z.object({
  id: z.string().min(1),
  date: IsoDaySchema,
  market: MarketCodeSchema,
  kind: z.enum(['macro', 'earnings', 'central_bank', 'holiday', 'auction', 'other']),
  title: z.string().min(1),
  importance: z.enum(['high', 'medium', 'low']),
  consensus: z.string().nullable().optional(),
  previous: z.string().nullable().optional(),
  actual: z.string().nullable().optional(),
});
export type CalendarEvent = z.infer<typeof CalendarEventSchema>;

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
  pctFrom52wHigh: z.number().finite().nullable().optional(),
  pctFromCloseHigh52w: z.number().finite().nullable().optional(),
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
  freshness: FreshnessStatusSchema,
  funnel: ScreenerFunnelSchema,
  rows: z.array(ScreenerStockRowSchema),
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
  }),
  valueChain: z.object({
    layer: z.string().nullable(),
    upstream: z.array(z.string()),
    downstream: z.array(z.string()),
    peers: z.array(z.string()),
  }),
  catalysts: z.array(CatalystItemSchema),
  thesisAngles: z.object({
    bull: z.array(z.string()),
    bear: z.array(z.string()),
    issues: z.array(z.string()),
  }),
  financials: z.object({
    currency: CurrencyCodeSchema,
    reportingBasis: z.enum(['US-GAAP', 'IFRS', 'K-IFRS', 'unknown']),
    ttm: FinancialPeriodSchema.nullable(),
    annual: z.array(FinancialPeriodSchema),
    quarterly: z.array(FinancialPeriodSchema),
    scaleVerified: z.boolean(),
    anomalies: z.array(z.string()),
  }),
  reverseDcfInputs: ReverseDcfInputsSnapshotSchema,
  dupont: DupontSnapshotSchema,
  filings: z.array(FilingRecordSchema),
  recentBars: z.array(OhlcvBarSchema),
});
export type StockDossier = z.infer<typeof StockDossierSchema>;

export const RrgPointSchema = z.object({
  date: IsoDaySchema,
  rsRatio: z.number().finite(),
  rsMomentum: z.number().finite(),
});
export type RrgPoint = z.infer<typeof RrgPointSchema>;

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
});
export type ThemeSummary = z.infer<typeof ThemeSummarySchema>;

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
});
export type SectorMetric = z.infer<typeof SectorMetricSchema>;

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

export const ThemesSnapshotSchema = z.object({
  schemaVersion: z.literal(SNAPSHOT_SCHEMA_VERSION),
  snapshotId: z.string().min(1),
  asOf: IsoDaySchema,
  usThemes: z.array(ThemeSummarySchema),
  krThemes: z.array(ThemeSummarySchema),
  sectors: z.array(SectorMetricSchema),
  aiSupplyChain: z.array(AiSupplyLayerSchema),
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
});
export type LibrarySnapshot = z.infer<typeof LibrarySnapshotSchema>;
