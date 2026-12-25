import { z } from 'zod';
import { IsoDaySchema, IsoTimestampSchema, ObservationFactSchema } from './observation';

export const AiRoleSchema = z.enum([
  'batch_brief',
  'contextual_analyst',
  'screener_compiler',
  'translate',
]);
export type AiRole = z.infer<typeof AiRoleSchema>;

export const AiRequestContextSchema = z.object({
  role: AiRoleSchema,
  workspace: z.enum(['today', 'market', 'screener', 'stock', 'portfolio', 'library']),
  symbol: z.string().min(1).nullable().optional(),
  sessionDate: IsoDaySchema.nullable().optional(),
  facts: z.array(ObservationFactSchema),
  includePortfolio: z.boolean(),
  excludedFields: z.array(z.string()),
  portfolioSummary: z.string().max(1500).nullable().optional(),
  maxSearches: z.number().int().min(0).max(2).default(0),
});
export type AiRequestContext = z.infer<typeof AiRequestContextSchema>;

/** Enforces R681: shared UTC-month AI budget warns at 80%/100% and never hard-blocks user requests. */
export const AiBudgetStatusSchema = z.object({
  monthUtc: z.string().regex(/^\d{4}-\d{2}$/),
  spentUsd: z.number().finite().nonnegative(),
  limitUsd: z.number().finite().positive(),
  remainingUsd: z.number().finite(),
  warningLevel: z.enum(['ok', 'warn_80', 'warn_100']),
  blocked: z.literal(false),
});
export type AiBudgetStatus = z.infer<typeof AiBudgetStatusSchema>;

export const AiClaimIssueKindSchema = z.enum([
  'unmatched_number',
  'unit_mismatch',
  'sign_mismatch',
  'unmatched_date',
  'unmatched_symbol',
  'trade_order',
  'invented_odds',
  'missing_citation',
]);
export type AiClaimIssueKind = z.infer<typeof AiClaimIssueKindSchema>;

export const AiVerifiedClaimSchema = z.object({
  claimText: z.string().min(1),
  kind: z.enum(['number', 'date', 'symbol', 'statement']),
  citedFactId: z.string().min(1).nullable(),
  verified: z.boolean(),
  issue: AiClaimIssueKindSchema.nullable(),
  detail: z.string().nullable(),
});
export type AiVerifiedClaim = z.infer<typeof AiVerifiedClaimSchema>;

export const AiResponseEnvelopeSchema = z.object({
  schemaVersion: z.literal('ai-envelope.v2'),
  role: AiRoleSchema,
  model: z.string().min(1),
  generatedAt: IsoTimestampSchema,
  content: z.string(),
  claims: z.array(AiVerifiedClaimSchema),
  verified: z.boolean(),
  rejectedIssues: z.array(AiVerifiedClaimSchema),
  budget: AiBudgetStatusSchema,
  searchCount: z.number().int().min(0).max(2),
});
export type AiResponseEnvelope = z.infer<typeof AiResponseEnvelopeSchema>;
