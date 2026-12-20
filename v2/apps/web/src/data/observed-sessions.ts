import { ScreenerSnapshotSchema, type MarketCode, type ScreenerSnapshot } from '@aio/contracts';
import { latestCompletedSession } from '@aio/domain';

// Only public rows go into this cache. Neither a reconstructed return series nor an old
// screener-prev document proves a previous observation. Missing browser storage is OK.
export async function observedPrevious(
  core: ScreenerSnapshot, market: MarketCode, now: number, storage?: CacheStorage,
): Promise<ScreenerSnapshot | null> {
  const session = latestCompletedSession(market, now);
  if (!session?.previousDate || !session.eodConfirmed || (market === 'US' && (core.asOf !== session.date || core.freshness !== 'fresh'))) return null;
  const rows = core.rows.filter(row => row.market === market && row.asOf === session.date);
  if (!rows.length) return null;
  try {
    const cache = await (storage ?? globalThis.caches).open('aio-screener-observed-v1-' + market);
    const key = (day: string) => new URL('./observed/' + market + '/' + day, location.href).href;
    const priorKey = key(session.previousDate);
    const currentKey = key(session.date);
    const prior = await cache.match(priorKey);
    const current = { ...core, market, asOf: session.date, rows, previousAsOf: null };
    await cache.put(currentKey, Response.json(current));
    for (const entry of await cache.keys()) {
      if (entry.url !== priorKey && entry.url < currentKey) await cache.delete(entry);
    }
    if (!prior) return null;
    const parsed = ScreenerSnapshotSchema.safeParse(await prior.json());
    if (!parsed.success) return null;
    const prev = parsed.data;
    if (prev.asOf !== session.previousDate || prev.market !== market || prev.modelVersion !== core.modelVersion ||
        prev.snapshotId === core.snapshotId || !prev.rows.length ||
        prev.rows.some(row => row.market !== market || row.asOf !== session.previousDate)) return null;
    return prev;
  } catch {
    return null;
  }
}
