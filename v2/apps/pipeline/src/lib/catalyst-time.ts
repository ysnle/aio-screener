import { isIsoDay, type CatalystItem, type IsoTimestamp } from '@aio/contracts';

// Require an explicit zone. Date.parse alone also accepts bare days and local times.
function instant(value: unknown): IsoTimestamp | null {
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  const iso = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})$/i.test(raw);
  const rss = /^(?:[A-Z]{3}, )?\d{1,2} [A-Z]{3} \d{4} \d{2}:\d{2}:\d{2} (?:GMT|UTC|[+-]\d{4})$/i.test(raw);
  if (!(iso && isIsoDay(raw.slice(0, 10))) && !rss) return null;
  const ms = Date.parse(raw);
  return Number.isFinite(ms) ? new Date(ms).toISOString() as IsoTimestamp : null;
}

type Clock = Pick<CatalystItem, 'publishedAt' | 'timeBasis'>;
const unknown = { publishedAt: null, timeBasis: 'unknown' } as const;
export function catalystTime(row: Record<string, unknown>, kind: 'article' | 'ledger' | 'filing'): Clock {
  if (row.dateOnly || row.publishedDateOnly) return unknown;
  if (kind === 'filing') {
    // calendar-session is a scheduled proxy. SEC receipt can also follow the actual announcement.
    const accepted = instant(row.secAcceptedAt) ??
      (row.publishedBasis === 'sec-acceptance' ? instant(row.publishedAt) : null);
    return accepted ? { publishedAt: accepted, timeBasis: 'sec-acceptance' } : unknown;
  }
  const publishedAt = instant(row.publishedAt) ?? instant(row.pubDate);
  if (publishedAt) return { publishedAt, timeBasis: 'article' };
  const at = kind === 'ledger' ? instant(row.at) : instant(row.datetime) ?? instant(row.eventTime);
  return at ? { publishedAt: at, timeBasis: 'record' } : unknown;
}
