import type { DailyBrief, FreshnessStatus, IsoDay, MarketCode } from '@aio/contracts';
import { latestCompletedSession, resolveMarketCalendarSession } from './sessions';

/** A build time, a calendar day and a completed market session are different facts. */
export function gradeClose(
  market: MarketCode, observed: IsoDay | null, expected: IsoDay | null,
): FreshnessStatus {
  if (!observed) return 'missing';
  if (!expected) return 'reference';
  if (observed > expected) return 'missing';
  if (observed < expected) return 'delayed';
  return resolveMarketCalendarSession(market, observed).status === 'open' ? 'fresh' : 'reference';
}

export function atReadTime(
  status: FreshnessStatus, observed: IsoDay, now: number, market: MarketCode = 'US',
): FreshnessStatus {
  const current = gradeClose(market, observed, latestCompletedSession(market, now)?.date ?? null);
  if (current === 'missing' || status === 'missing') return 'missing';
  return current === 'fresh' ? status : current;
}

/** The producer sets UTC epoch milliseconds only on time-sensitive commentary. */
export function readingIsCurrent(
  item: { readonly eventKey?: string; readonly validUntil?: number }, nowMs: number,
): boolean {
  if (item.eventKey === undefined && item.validUntil === undefined) return true;
  return typeof item.eventKey === 'string' && item.eventKey.trim().length > 0
    && typeof item.validUntil === 'number' && Number.isSafeInteger(item.validUntil) && item.validUntil > nowMs;
}

export function currentBrief(brief: DailyBrief, nowMs: number): DailyBrief {
  const entries = Object.entries(brief.screenReadings ?? {});
  const current = entries.filter(([, item]) => readingIsCurrent(item, nowMs));
  return current.length === entries.length ? brief : { ...brief, screenReadings: Object.fromEntries(current) };
}
