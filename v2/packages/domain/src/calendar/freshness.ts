import type { FreshnessStatus, IsoDay, MarketCode } from '@aio/contracts';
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
