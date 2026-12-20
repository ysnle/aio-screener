import type { ExecutionContextLike, ScheduledControllerLike, WorkerEnv } from './env';
import { enforceRateLimit, getCorsHeaders, jsonResponse, resolveAllowedOrigin, SECURITY_HEADERS } from './http';
import { publishFastQuotes, TIER_0_INSTRUMENTS, type FastQuoteSnapshot } from './quotes-cron';

type Env = Pick<WorkerEnv, 'AIO_QUOTES_KV' | 'AIO_DEV_ORIGINS' | 'RATE_LIMIT_DATA'>;
const clients: Parameters<typeof enforceRateLimit>[1] = new Map();
const reads = new WeakMap<NonNullable<Env['AIO_QUOTES_KV']>, Map<string, { until: number; value: Promise<unknown> }>>();

function cachedRead(kv: NonNullable<Env['AIO_QUOTES_KV']>, key: string) {
  const cache = reads.get(kv) ?? new Map<string, { until: number; value: Promise<unknown> }>();
  reads.set(kv, cache);
  const hit = cache.get(key);
  if (hit && hit.until > Date.now()) return hit.value;
  const value = kv.get(key, { type: 'json', cacheTtl: 60 });
  cache.set(key, { value, until: Date.now() + 15_000 });
  return value;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const origin = request.headers.get('Origin') ?? '';
    const headers = {
      ...SECURITY_HEADERS, ...getCorsHeaders(origin, env),
      'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Cache-Control': 'no-store',
    };
    const reply = (body: unknown, status: number) => request.method === 'HEAD'
      ? new Response(null, { status, headers }) : jsonResponse(body, status, headers);
    if (origin && !resolveAllowedOrigin(origin, env)) return reply({ error: 'origin' }, 403);
    const { pathname } = new URL(request.url);
    if (pathname !== '/health' && pathname !== '/quotes') return reply({ error: 'not_found' }, 404);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (!['HEAD', 'GET'].includes(request.method)) return reply({ error: 'method' }, 405);
    if (!await enforceRateLimit(env.RATE_LIMIT_DATA, clients, 60, request.headers.get('cf-connecting-ip') ?? 'unknown')) {
      return reply({ error: 'rate_limited' }, 429);
    }
    const kv = env.AIO_QUOTES_KV;
    if (!kv) return reply({ error: 'kv_unbound' }, 503);
    try {
      const read = (key: string) => cachedRead(kv, key);
      const current = await read('quotes:current') as FastQuoteSnapshot | null;
      const valid = current?.schemaVersion === 'fast-quotes-v2' && current.status === 'published'
        && Array.isArray(current.quotes) && current.quotes.length === TIER_0_INSTRUMENTS.length
        && current.coverage?.observed === TIER_0_INSTRUMENTS.length;
      if (pathname === '/quotes') {
        if (!valid) return reply({ error: 'quotes_unavailable' }, 503);
        headers['Cache-Control'] = 'public, max-age=30, must-revalidate';
        return reply(current, 200);
      }
      // A successful snapshot doubles as the heartbeat. No second write in the same invocation.
      const heartbeat = await read('quotes:heartbeat') as { writtenAt: string; status: string } | null;
      const checkedAt = heartbeat && (!valid || heartbeat.writtenAt > current.attemptedAt)
        ? heartbeat.writtenAt : current?.attemptedAt;
      const heartbeatStatus = heartbeat && checkedAt === heartbeat.writtenAt ? heartbeat.status : valid ? 'published' : 'unavailable';
      const age = Date.now() - Date.parse(checkedAt ?? '');
      const ok = valid && heartbeatStatus === 'published' && age >= -60_000 && age <= 25 * 60_000;
      return reply({ ok, quotes: { ok, checkedAt, heartbeatStatus, coverage: current?.coverage } }, ok ? 200 : 503);
    } catch {
      return reply({ error: 'quotes_unavailable' }, 503);
    }
  },
  async scheduled(controller: ScheduledControllerLike, env: Env, ctx: ExecutionContextLike) {
    if (env.AIO_QUOTES_KV && controller.cron === '*/5 * * * *') {
      const kv = env.AIO_QUOTES_KV;
      ctx.waitUntil(publishFastQuotes(env, controller.scheduledTime).finally(() => reads.delete(kv)));
    }
  },
};
