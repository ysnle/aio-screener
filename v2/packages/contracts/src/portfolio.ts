import { z } from 'zod';
import { CurrencyCodeSchema, IsoDaySchema, IsoTimestampSchema, MarketCodeSchema } from './observation';
import { SavedScreenSchema } from './screener';

export const TRADE_REASONS = [
  'trend',
  'breakout',
  'pullback',
  'value',
  'earnings',
  'theme',
  'rebalance',
  'stop',
  'target',
  'other',
] as const;
export const TradeReasonSchema = z.enum(TRADE_REASONS);
export type TradeReason = z.infer<typeof TradeReasonSchema>;

export const TRADE_MOODS = ['plan', 'fomo', 'fear', 'revenge', 'bored'] as const;
export const TradeMoodSchema = z.enum(TRADE_MOODS);
export type TradeMood = z.infer<typeof TradeMoodSchema>;

export const TradeSideSchema = z.enum(['buy', 'sell']);
export type TradeSide = z.infer<typeof TradeSideSchema>;

const CLOCK_RE = /^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/;

export const TradeRecordSchema = z.object({
  id: z.string().min(1),
  date: IsoDaySchema,
  time: z.string().regex(CLOCK_RE).nullable(),
  seq: z.number().int().positive().nullable(),
  symbol: z.string().trim().min(1).max(15).regex(/^[A-Z0-9.\-^=]+$/i),
  side: TradeSideSchema,
  qty: z.number().finite().positive(),
  price: z.number().finite().positive(),
  fee: z.number().finite().nonnegative(),
  currency: CurrencyCodeSchema,
  reason: TradeReasonSchema,
  mood: TradeMoodSchema.nullable(),
  stop: z.number().finite().positive().nullable(),
  target: z.number().finite().positive().nullable(),
  note: z.string().max(1000),
});
export type TradeRecord = z.infer<typeof TradeRecordSchema>;

export const FxLegSchema = z.object({
  from: CurrencyCodeSchema,
  to: CurrencyCodeSchema,
  rate: z.number().finite().positive(),
  observedAt: IsoTimestampSchema,
  source: z.string().min(1).max(64),
});
export type FxLeg = z.infer<typeof FxLegSchema>;

export const HoldingPositionSchema = z.object({
  symbol: z.string().min(1),
  market: MarketCodeSchema.nullable(),
  currency: CurrencyCodeSchema,
  qty: z.number().finite().nonnegative(),
  avgCost: z.number().finite().nonnegative().nullable(),
  costBasis: z.number().finite().nonnegative(),
  currentPrice: z.number().finite().nonnegative().nullable(),
  marketValue: z.number().finite().nonnegative().nullable(),
  unrealizedPnl: z.number().finite().nullable(),
  unrealizedPnlPct: z.number().finite().nullable(),
  weightPct: z.number().finite().min(0).max(100).nullable(),
  asOf: IsoDaySchema.nullable(),
  openLotsCount: z.number().int().nonnegative(),
});
export type HoldingPosition = z.infer<typeof HoldingPositionSchema>;

export const CashBalanceSchema = z.object({
  currency: CurrencyCodeSchema,
  amount: z.number().finite().nonnegative(),
  asOf: IsoDaySchema.nullable(),
});
export type CashBalance = z.infer<typeof CashBalanceSchema>;

export const ThesisNoteSchema = z.object({
  id: z.string().min(1),
  symbol: z.string().min(1),
  createdAt: IsoTimestampSchema,
  updatedAt: IsoTimestampSchema,
  snapshotId: z.string().nullable(),
  capturedMetrics: z.record(z.string(), z.union([z.number().finite(), z.string(), z.null()])),
  hypothesis: z.string().min(1).max(2000),
  falsificationCriteria: z.string().max(2000),
  nextCheckDate: IsoDaySchema.nullable(),
  status: z.enum(['active', 'validated', 'invalidated', 'archived']),
});
export type ThesisNote = z.infer<typeof ThesisNoteSchema>;

export const WatchlistSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).max(80),
  symbols: z.array(z.string().min(1)),
  createdAt: IsoTimestampSchema,
  updatedAt: IsoTimestampSchema,
});
export type Watchlist = z.infer<typeof WatchlistSchema>;

export const PortfolioRulesSchema = z.object({
  maxPositionPct: z.number().finite().gt(0).lte(100).nullable(),
  minCashPct: z.number().finite().gt(0).lte(100).nullable(),
  stopLossPct: z.number().finite().gt(0).lte(90).nullable(),
  maxPositions: z.number().int().min(1).max(200).nullable(),
});
export type PortfolioRules = z.infer<typeof PortfolioRulesSchema>;

export const UserVaultBackupV2Schema = z.object({
  schemaVersion: z.literal('aio-vault.v2'),
  exportedAt: IsoTimestampSchema,
  trades: z.array(TradeRecordSchema),
  cashBalances: z.array(CashBalanceSchema).refine(items =>
    new Set(items.map(item => item.currency)).size === items.length, '통화별 잔액은 하나만 허용됩니다.'),
  fxLegs: z.array(FxLegSchema),
  thesisNotes: z.array(ThesisNoteSchema),
  watchlists: z.array(WatchlistSchema),
  savedScreens: z.array(SavedScreenSchema),
  rules: PortfolioRulesSchema,
  scraps: z.array(z.object({
    id: z.string().min(1), kind: z.enum(['news', 'research', 'filing', 'principle']),
    headline: z.string(), summaryLines: z.array(z.string()).optional(), source: z.string(),
    sourceUrl: z.string().regex(/^https?:\/\//i).optional(), date: z.string(),
    symbols: z.array(z.string()), savedAt: IsoTimestampSchema,
  })).max(120).optional(),
  personalEvents: z.array(z.object({
    id: z.string().min(1), date: IsoDaySchema, title: z.string().trim().min(1),
    symbol: z.string().optional(), memo: z.string().optional(), createdAt: IsoTimestampSchema,
  })).max(100).optional(),
  preferences: z
    .object({
      theme: z.enum(['light', 'dark', 'system']).optional(),
      colorConvention: z.enum(['kr', 'us']).optional(),
      baseCurrency: CurrencyCodeSchema.optional(),
    })
    .optional(),
});
export type UserVaultBackupV2 = z.infer<typeof UserVaultBackupV2Schema>;

/** Compatibility schema for importing legacy v1 JSON backup blobs (flat or aio-backup wrapped). */
const V1SectionFieldsSchema = z.object({
  journal: z
    .union([
      z.object({
        trades: z.array(z.record(z.string(), z.unknown())).optional(),
        rules: z.record(z.string(), z.unknown()).optional(),
      }),
      z.array(z.record(z.string(), z.unknown())),
    ])
    .optional(),
  trades: z
    .union([
      z.array(z.record(z.string(), z.unknown())),
      z.object({
        trades: z.array(z.record(z.string(), z.unknown())).optional(),
        rules: z.record(z.string(), z.unknown()).optional(),
      }),
    ])
    .optional(),
  rules: z.record(z.string(), z.unknown()).optional(),
  cash: z.union([z.number(), z.string(), z.record(z.string(), z.unknown()), z.array(z.record(z.string(), z.unknown()))]).optional(),
  cashBalances: z.union([z.array(z.record(z.string(), z.unknown())), z.record(z.string(), z.unknown())]).optional(),
  fxLegs: z.array(z.record(z.string(), z.unknown())).optional(),
  watchlist: z.array(z.string()).optional(),
  watchlists: z.array(z.record(z.string(), z.unknown())).optional(),
  notes: z.union([z.record(z.string(), z.unknown()), z.array(z.record(z.string(), z.unknown()))]).optional(),
  positions: z.array(z.record(z.string(), z.unknown())).optional(),
});

export const V1VaultBackupRawSchema = V1SectionFieldsSchema.extend({
  format: z.string().optional(),
  version: z.union([z.number(), z.string()]).optional(),
  exportedAt: z.string().optional(),
  contents: V1SectionFieldsSchema.optional(),
});
export type V1VaultBackupRaw = z.infer<typeof V1VaultBackupRawSchema>;
