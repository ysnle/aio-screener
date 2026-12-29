import type { FreshnessStatus, IsoDay, MarketCode } from '@aio/contracts';
import { atReadTime } from '@aio/domain';

// The US/KR calendar cannot certify a Tokyo or Taipei close. Keep a dated
// reference, rejecting future local days and missing or invalid quotes.
export function quoteStatus(source: FreshnessStatus, date: IsoDay, now: number, market: MarketCode,
  listing?: { symbol: string; price: number | null } | null): FreshnessStatus {
  const offset = listing?.symbol.endsWith('.TW') ? 8 : listing?.symbol.endsWith('.T') ? 9 : null;
  if (offset === null) return atReadTime(source, date, now, market);
  if (source === 'missing' || !listing?.price || listing.price <= 0 || !Number.isFinite(listing.price) || !Number.isFinite(now)) return 'missing';
  const day = new Date(now + offset * 3600000).toISOString().slice(0, 10);
  return date <= day ? 'reference' : 'missing';
}
