import { z } from 'zod';
import { TIER_0_INSTRUMENTS } from '@aio/contracts';

const legacy = 'https://aio-screener-data-plane.zmfhd007.workers.dev';
const isolated = 'https://aio-screener-v2-worker.zmfhd007.workers.dev';
const ALLOWED_PRODUCTION_ORIGINS = new Set(['https://ysnle.github.io']);

export function quoteEndpoint(input?: string) {
  const base = input?.replace(/\/+$/, '');
  return base === legacy || base === isolated ? base + '/quotes' : null;
}

const fastConfigSchema = z.object({
  marketData: z
    .object({
      fastQuotes: z
        .object({
          baseUrl: z.string().optional(),
          enabled: z.boolean().optional(),
        })
        .optional(),
    })
    .optional(),
});

/**
 * Resolves the allowlisted fast-quotes endpoint from explicit `VITE_QUOTES_WORKER_URL`,
 * or on the production GitHub Pages origin from `public-config.json`. Fails closed locally.
 */
export async function resolveFastQuotesEndpoint(options?: {
  readonly explicitUrl?: string;
  readonly origin?: string;
  readonly fetcher?: typeof fetch;
}): Promise<string | null> {
  const direct = quoteEndpoint(options?.explicitUrl);
  if (direct) return direct;
  const origin = options?.origin ?? (typeof window !== 'undefined' ? window.location.origin : '');
  if (!ALLOWED_PRODUCTION_ORIGINS.has(origin)) return null;
  const fetcher = options?.fetcher ?? fetch;
  try {
    const res = await fetcher('public-config.json', { credentials: 'omit', cache: 'no-store' });
    if (!res.ok) return null;
    const parsed = fastConfigSchema.safeParse(await res.json());
    if (!parsed.success || parsed.data.marketData?.fastQuotes?.enabled !== true) return null;
    return quoteEndpoint(parsed.data.marketData.fastQuotes.baseUrl);
  } catch {
    return null;
  }
}

const metadata = z.object({
  freshObserved: z.number().int().min(12).max(16),
  retainedInstruments: z.array(z.string()).max(4),
});
const row = z.object({
  instrumentId: z.string(), metricId: z.string(), unit: z.string(), valueKind: z.string(),
  value: z.number().finite().positive(), observedAt: z.string().datetime().nullable(),
  quality: z.string(), session: z.string(),
});
const snapshot = z.object({
  status: z.literal('published'), generatedAt: z.string().datetime(),
  coverage: z.object({ required: z.literal(16), observed: z.literal(16) }),
  quotes: z.array(row).length(16),
});
const schema = z.discriminatedUnion('schemaVersion', [
  snapshot.extend({ schemaVersion: z.literal('market-snapshot-v2'), quality: metadata }),
  snapshot.extend({
    schemaVersion: z.literal('fast-quotes-v2'),
    coverage: snapshot.shape.coverage.extend({ freshObserved: metadata.shape.freshObserved }),
    retainedInstruments: metadata.shape.retainedInstruments,
  }),
]);

// Intraday reference only. Never merge a quote into a completed-session score.
export function adaptQuotes(input: unknown, now: number) {
  const data = schema.parse(input);
  const meta = data.schemaVersion === 'market-snapshot-v2' ? data.quality
    : { freshObserved: data.coverage.freshObserved, retainedInstruments: data.retainedInstruments };
  const rows = new Map(data.quotes.map(q => [q.instrumentId, q]));
  const carried = new Set(meta.retainedInstruments);
  const age = now - Date.parse(data.generatedAt);
  if (rows.size !== 16 || carried.size !== meta.retainedInstruments.length ||
      carried.size + meta.freshObserved !== 16 || [...carried].some(id => !rows.has(id)) ||
      age < -60_000 || age > 86400_000) throw new Error('invalid quote snapshot');
  return TIER_0_INSTRUMENTS.map(def => {
    const q = rows.get(def.instrumentId);
    if (!q || q.metricId !== def.metricId || q.unit !== def.unit || q.valueKind !== def.valueKind)
      throw new Error('quote registry mismatch');
    const elapsed = q.observedAt ? now - Date.parse(q.observedAt) : Infinity;
    const missing = elapsed < -60_000 || elapsed > 86400_000 ||
      !['CURRENT', 'CLOSED_CURRENT', 'DELAYED'].includes(q.quality);
    const status = missing ? '없음' : carried.has(q.instrumentId) ? '지연'
      : q.session === 'CLOSED' && q.quality === 'CLOSED_CURRENT' ? '참고'
      : q.session === 'REGULAR' && q.quality === 'CURRENT' && elapsed <= 600_000 && age <= 600_000 ? '최신' : '지연';
    return { id: q.instrumentId, value: missing ? null : q.value, observedAt: q.observedAt, status };
  });
}

const pending = new Map<string, Promise<unknown>>();

// A tab switch can remount the strip before its first response. Share that
// bounded read, but let every consumer grade the result against its own clock.
export function readQuotes(url: string, request: typeof fetch = fetch): Promise<unknown> {
  if (url !== quoteEndpoint(legacy) && url !== quoteEndpoint(isolated)) throw new Error('quote endpoint');
  const hit = pending.get(url);
  if (hit) return hit;
  const result = request(url, {
    signal: AbortSignal.timeout(8000), credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
  }).then(res => {
    if (!res.ok) throw new Error('quotes');
    return res.json() as Promise<unknown>;
  }).finally(() => pending.delete(url));
  pending.set(url, result);
  return result;
}
