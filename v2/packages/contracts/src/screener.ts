import { z } from 'zod';
import { IsoDaySchema, IsoTimestampSchema, MarketCodeSchema } from './observation';
import { ScreenerFunnelSchema } from './snapshot';

export const NullPolicySchema = z.enum(['unknown', 'pass', 'reject']);
export type NullPolicy = z.infer<typeof NullPolicySchema>;

export const AdmissionStateSchema = z.enum(['pass', 'fail', 'unknown']);
export type AdmissionState = z.infer<typeof AdmissionStateSchema>;

export interface RangeConditionNode {
  readonly type: 'range';
  readonly field: string;
  readonly min?: number | null;
  readonly max?: number | null;
  readonly inclusive?: boolean;
  readonly nullPolicy?: NullPolicy;
}

export interface EnumConditionNode {
  readonly type: 'enum';
  readonly field: string;
  readonly values: readonly string[];
  readonly nullPolicy?: NullPolicy;
}

export interface ExistsConditionNode {
  readonly type: 'exists';
  readonly field: string;
  readonly nullPolicy?: NullPolicy;
}

export interface AndConditionNode {
  readonly type: 'and';
  readonly children: readonly ScreenConditionNode[];
}

export interface OrConditionNode {
  readonly type: 'or';
  readonly children: readonly ScreenConditionNode[];
}

export interface NotConditionNode {
  readonly type: 'not';
  readonly child: ScreenConditionNode;
}

export type ScreenConditionNode =
  | RangeConditionNode
  | EnumConditionNode
  | ExistsConditionNode
  | AndConditionNode
  | OrConditionNode
  | NotConditionNode;

export const RangeConditionNodeSchema = z.object({
  type: z.literal('range'),
  field: z.string().min(1),
  min: z.number().finite().nullable().optional(),
  max: z.number().finite().nullable().optional(),
  inclusive: z.boolean().optional(),
  nullPolicy: NullPolicySchema.optional(),
});

export const EnumConditionNodeSchema = z.object({
  type: z.literal('enum'),
  field: z.string().min(1),
  values: z.array(z.string()).min(1),
  nullPolicy: NullPolicySchema.optional(),
});

export const ExistsConditionNodeSchema = z.object({
  type: z.literal('exists'),
  field: z.string().min(1),
  nullPolicy: NullPolicySchema.optional(),
});

export const ScreenConditionNodeSchema: z.ZodType<ScreenConditionNode> = z.lazy(() =>
  z.discriminatedUnion('type', [
    z.object({
      type: z.literal('and'),
      children: z.array(ScreenConditionNodeSchema),
    }),
    z.object({
      type: z.literal('or'),
      children: z.array(ScreenConditionNodeSchema),
    }),
    z.object({
      type: z.literal('not'),
      child: ScreenConditionNodeSchema,
    }),
    RangeConditionNodeSchema,
    EnumConditionNodeSchema,
    ExistsConditionNodeSchema,
  ]),
);

export const ScreenRankingSpecSchema = z.object({
  field: z.string().min(1),
  direction: z.enum(['asc', 'desc']),
});
export type ScreenRankingSpec = z.infer<typeof ScreenRankingSpecSchema>;

export const ScreenDefinitionSchema = z.object({
  screenId: z.string().min(1),
  version: z.number().int().positive(),
  name: z.string().min(1),
  market: MarketCodeSchema.optional(),
  nullPolicy: NullPolicySchema.default('unknown'),
  filtersAST: ScreenConditionNodeSchema,
  hardGates: z.array(ScreenConditionNodeSchema).optional(),
  requiredFields: z.array(z.string().min(1)).optional(),
  ranking: ScreenRankingSpecSchema,
  minCoverage: z.number().finite().min(0).max(1).optional(),
});
export type ScreenDefinition = z.infer<typeof ScreenDefinitionSchema>;

export const SavedScreenSchema = z.object({
  id: z.string().min(1),
  definition: ScreenDefinitionSchema,
  pinned: z.boolean().default(false),
  createdAt: IsoTimestampSchema,
  updatedAt: IsoTimestampSchema,
});
export type SavedScreen = z.infer<typeof SavedScreenSchema>;

export const LeafTraceSchema = z.object({
  field: z.string().min(1),
  type: z.enum(['range', 'enum', 'exists']),
  negated: z.boolean(),
  verdict: AdmissionStateSchema,
  actualValue: z.union([z.number().finite(), z.string(), z.boolean(), z.null()]),
  reason: z.string().nullable(),
  missingPolicy: NullPolicySchema.nullable(),
  min: z.number().finite().nullable().optional(),
  max: z.number().finite().nullable().optional(),
  inclusive: z.boolean().optional(),
  values: z.array(z.string()).optional(),
});
export type LeafTrace = z.infer<typeof LeafTraceSchema>;

export const RowEvaluationSchema = z.object({
  symbol: z.string().min(1),
  state: AdmissionStateSchema,
  rank: z.number().int().positive().nullable(),
  score: z.number().finite().nullable(),
  rankingState: z.enum(['ranked', 'unavailable', 'not_requested']),
  decidingReason: z.string().nullable(),
  missingRequiredFields: z.array(z.string()),
  trace: z.array(LeafTraceSchema),
  // Present only if a missing value was explicitly accepted or rejected for display.
  observed: z.object({ state: AdmissionStateSchema, decidingReason: z.string().nullable() }).optional(),
});
export type RowEvaluation = z.infer<typeof RowEvaluationSchema>;

export const ScreenRunResultSchema = z.object({
  screenId: z.string().min(1),
  definitionHash: z.string().min(1),
  modelFingerprint: z.string().min(1),
  engineVersion: z.string().min(1),
  snapshotId: z.string().min(1),
  market: MarketCodeSchema,
  asOf: IsoDaySchema,
  status: z.enum(['completed', 'partial', 'unavailable', 'blocked']),
  funnel: ScreenerFunnelSchema,
  resultHash: z.string().min(1),
  evaluations: z.array(RowEvaluationSchema),
});
export type ScreenRunResult = z.infer<typeof ScreenRunResultSchema>;

export const SessionDiffFlipSchema = z.object({
  field: z.string().min(1),
  fromValue: z.union([z.number().finite(), z.string(), z.boolean(), z.null()]),
  toValue: z.union([z.number().finite(), z.string(), z.boolean(), z.null()]),
  fromVerdict: AdmissionStateSchema,
  toVerdict: AdmissionStateSchema,
});
export type SessionDiffFlip = z.infer<typeof SessionDiffFlipSchema>;

export const SessionDiffEntrySchema = z.object({
  symbol: z.string().min(1),
  fromState: AdmissionStateSchema,
  toState: AdmissionStateSchema,
  reason: z.string().nullable(),
  flips: z.array(SessionDiffFlipSchema),
});
export type SessionDiffEntry = z.infer<typeof SessionDiffEntrySchema>;

export const SessionDiffResultSchema = z.discriminatedUnion('comparable', [
  z.object({
    comparable: z.literal(false),
    why: z.enum(['missing', 'definition', 'model', 'market', 'not_session', 'same_session', 'older_session']),
  }),
  z.object({
    comparable: z.literal(true),
    prevSession: IsoDaySchema,
    curSession: IsoDaySchema,
    entered: z.array(SessionDiffEntrySchema),
    left: z.array(SessionDiffEntrySchema),
    toUnknown: z.array(SessionDiffEntrySchema),
    fromUnknown: z.array(SessionDiffEntrySchema),
    kept: z.array(z.string().min(1)),
    universeAdded: z.array(z.string().min(1)),
    universeRemoved: z.array(z.string().min(1)),
  }),
]);
export type SessionDiffResult = z.infer<typeof SessionDiffResultSchema>;
