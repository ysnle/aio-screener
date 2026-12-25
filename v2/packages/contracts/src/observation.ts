import { z } from 'zod';

export declare const isoDayBrand: unique symbol;
export declare const isoTimestampBrand: unique symbol;
export declare const symbolIdBrand: unique symbol;

/** Real calendar date formatted YYYY-MM-DD (round-trip validated, rejects e.g. 2026-02-30). */
export type IsoDay = string & { readonly [isoDayBrand]: true };

/** ISO-8601 timestamp string. */
export type IsoTimestamp = string & { readonly [isoTimestampBrand]: true };

/** Normalized uppercase market ticker/instrument identifier. */
export type SymbolId = string & { readonly [symbolIdBrand]: true };

export const SUPPORTED_CURRENCIES = ['USD', 'KRW', 'JPY', 'EUR', 'GBP', 'HKD', 'TWD', 'CNY'] as const;
export const CurrencyCodeSchema = z.enum(SUPPORTED_CURRENCIES);
export type CurrencyCode = z.infer<typeof CurrencyCodeSchema>;

export const MarketCodeSchema = z.enum(['US', 'KR']);
export type MarketCode = z.infer<typeof MarketCodeSchema>;

export const UNIT_KINDS = [
  'usd',
  'krw',
  'pct',
  'pp',
  'bp',
  'ratio',
  'multiple',
  'shares',
  'count',
  'years',
  'months',
  'days',
  'sessions',
  'index',
  'score',
  'price',
  'volume',
  'unknown',
] as const;
export const UnitKindSchema = z.enum(UNIT_KINDS);
export type UnitKind = z.infer<typeof UnitKindSchema>;

export const MISSING_REASONS = [
  'unavailable',
  'stale',
  'unreported',
  'not_applicable',
  'future_dated',
  'scale_mismatch',
  'calendar_unknown',
  'non_numeric',
  'negative_denominator',
  'coverage_below_threshold',
  'currency_mismatch',
  'ambiguous_order',
  'blocked',
] as const;
export const MissingReasonSchema = z.enum(MISSING_REASONS);
export type MissingReason = z.infer<typeof MissingReasonSchema>;

export const FreshnessStatusSchema = z.enum(['fresh', 'delayed', 'reference', 'missing']);
export type FreshnessStatus = z.infer<typeof FreshnessStatusSchema>;

const ISO_DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31] as const;

export function isIsoDay(value: unknown): value is IsoDay {
  if (typeof value !== 'string' || !ISO_DAY_RE.test(value)) return false;
  const year = Number(value.slice(0, 4));
  const month = Number(value.slice(5, 7));
  const day = Number(value.slice(8, 10));
  if (month < 1 || month > 12 || day < 1) return false;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const maxDay = month === 2 && leap ? 29 : MONTH_DAYS[month - 1] ?? 0;
  return day <= maxDay;
}

export function asIsoDay(value: unknown): IsoDay | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().slice(0, 10);
  return isIsoDay(trimmed) ? trimmed : null;
}

export function asSymbolId(value: unknown): SymbolId | null {
  if (typeof value !== 'string') return null;
  const cleaned = value.trim().toUpperCase().replace(/\s+/g, '');
  if (!/^[A-Z0-9.\-^=]{1,15}$/.test(cleaned)) return null;
  return cleaned as SymbolId;
}

const ISO_TIMESTAMP_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,6})?)?(?:Z|[+-]\d{2}:\d{2})$/;

export function isIsoTimestamp(value: unknown): value is IsoTimestamp {
  return (
    typeof value === 'string' &&
    ISO_TIMESTAMP_RE.test(value) &&
    isIsoDay(value.slice(0, 10)) &&
    Number.isFinite(Date.parse(value))
  );
}

export const IsoDaySchema = z.string().refine(isIsoDay, {
  message: 'Expected a valid calendar date in YYYY-MM-DD format',
});

export const IsoTimestampSchema = z.string().refine(isIsoTimestamp, {
  message: 'Expected a valid ISO-8601 timestamp',
});

export const SymbolIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(15)
  .regex(/^[A-Z0-9.\-^=]+$/i)
  .transform((value) => value.toUpperCase() as SymbolId);

/** Strictly checks finite JS number (never coerces null, '', boolean, array). */
export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

/**
 * Parses a finite numeric value without JS coercion traps:
 * Number(null) === 0, Number('') === 0, Number(' ') === 0, Number(false) === 0, Number([]) === 0.
 */
export function parseFiniteNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (trimmed === '') return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export interface OkObservation<T> {
  readonly kind: 'ok';
  readonly value: T;
  readonly asOf: IsoDay;
  readonly unit: UnitKind;
  readonly source?: string;
  readonly period?: string;
}

export interface MissingObservation {
  readonly kind: 'missing';
  readonly reason: MissingReason;
  readonly detail?: string;
}

export type Observation<T> = OkObservation<T> | MissingObservation;

export function ok<T>(
  value: T,
  meta: { asOf: IsoDay; unit: UnitKind; source?: string; period?: string },
): OkObservation<T> {
  return {
    kind: 'ok',
    value,
    asOf: meta.asOf,
    unit: meta.unit,
    ...(meta.source !== undefined ? { source: meta.source } : {}),
    ...(meta.period !== undefined ? { period: meta.period } : {}),
  };
}

/** Fail-closed numeric constructor: null, undefined, NaN, Infinity, non-numeric become missing. */
export function okNumber(
  value: unknown,
  meta: { asOf: IsoDay | null; unit: UnitKind; source?: string; period?: string },
): Observation<number> {
  if (value === null || value === undefined || value === '') {
    return missing('unavailable');
  }
  const num = parseFiniteNumber(value);
  if (num === null) return missing('non_numeric');
  if (!meta.asOf) return missing('calendar_unknown', 'asOf date missing or invalid');
  return ok(num, {
    asOf: meta.asOf,
    unit: meta.unit,
    ...(meta.source !== undefined ? { source: meta.source } : {}),
    ...(meta.period !== undefined ? { period: meta.period } : {}),
  });
}

export function missing(reason: MissingReason, detail?: string): MissingObservation {
  return detail !== undefined ? { kind: 'missing', reason, detail } : { kind: 'missing', reason };
}

export function isOk<T>(obs: Observation<T>): obs is OkObservation<T> {
  return obs.kind === 'ok';
}

export function isMissing<T>(obs: Observation<T>): obs is MissingObservation {
  return obs.kind === 'missing';
}

export function unwrapOrNull<T>(obs: Observation<T>): T | null {
  return obs.kind === 'ok' ? obs.value : null;
}

export function mapObservation<T, U>(obs: Observation<T>, fn: (value: T) => U): Observation<U> {
  if (obs.kind === 'missing') return obs;
  return {
    kind: 'ok',
    value: fn(obs.value),
    asOf: obs.asOf,
    unit: obs.unit,
    ...(obs.source !== undefined ? { source: obs.source } : {}),
    ...(obs.period !== undefined ? { period: obs.period } : {}),
  };
}

/** Enforces Invariant 2: combined or compared observations must share the same session date. */
export function requireSameAsOf<A, B>(
  a: Observation<A>,
  b: Observation<B>,
):
  | { readonly ok: true; readonly asOf: IsoDay; readonly a: OkObservation<A>; readonly b: OkObservation<B> }
  | { readonly ok: false; readonly reason: MissingReason; readonly detail: string } {
  if (a.kind === 'missing') return { ok: false, reason: a.reason, detail: a.detail ?? 'left observation missing' };
  if (b.kind === 'missing') return { ok: false, reason: b.reason, detail: b.detail ?? 'right observation missing' };
  if (a.asOf !== b.asOf) {
    return { ok: false, reason: 'stale', detail: `asOf mismatch: ${a.asOf} vs ${b.asOf}` };
  }
  return { ok: true, asOf: a.asOf, a, b };
}

/** Enforces Invariant 3: numeric arithmetic requires matching unit kind. */
export function requireSameUnit(
  a: Observation<number>,
  b: Observation<number>,
):
  | { readonly ok: true; readonly unit: UnitKind }
  | { readonly ok: false; readonly reason: MissingReason; readonly detail: string } {
  if (a.kind === 'missing') return { ok: false, reason: a.reason, detail: a.detail ?? 'left observation missing' };
  if (b.kind === 'missing') return { ok: false, reason: b.reason, detail: b.detail ?? 'right observation missing' };
  if (a.unit !== b.unit) {
    return { ok: false, reason: 'scale_mismatch', detail: `unit mismatch: ${a.unit} vs ${b.unit}` };
  }
  return { ok: true, unit: a.unit };
}

export function observationSchema<T extends z.ZodTypeAny>(valueSchema: T) {
  return z.discriminatedUnion('kind', [
    z.object({
      kind: z.literal('ok'),
      value: valueSchema,
      asOf: IsoDaySchema,
      unit: UnitKindSchema,
      source: z.string().min(1).optional(),
      period: z.string().min(1).optional(),
    }),
    z.object({
      kind: z.literal('missing'),
      reason: MissingReasonSchema,
      detail: z.string().optional(),
    }),
  ]);
}

export const NumericObservationSchema = observationSchema(z.number().finite());
export type NumericObservation = z.infer<typeof NumericObservationSchema>;

export const FactValueSchema = z.union([z.number().finite(), z.string(), z.boolean()]);
export const ObservationFactSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  symbol: z.string().optional(),
  observation: observationSchema(FactValueSchema),
  /** Optional flags marking a fact as a verified historical rate (not an invented forecast probability). */
  isHistoricalRate: z.boolean().optional(),
  sampleSize: z.number().int().nonnegative().optional(),
  baseRatePct: z.number().finite().optional(),
});
export type ObservationFact = z.infer<typeof ObservationFactSchema>;
