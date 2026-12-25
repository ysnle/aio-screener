import { LatestPointerSchema } from '@aio/contracts';
import {
  AI_MODEL,
  AI_PROVIDER,
  aiBudgetMode,
  aiDailyBackstops,
  aiMonthlyBudgetMicroUsd,
  paidWebSearchEnabled,
  quotaInteger,
  AI_MAX_OUTPUT_TOKENS_LIMIT,
} from './budget';
import type { WorkerEnv } from './env';
import {
  SECURITY_HEADERS,
  enforceRateLimit,
  errorResponse,
  getCorsHeaders,
  jsonResponse,
  resolveAllowedOrigin,
} from './http';
import { getQuotaStub } from './quota-do';
import { FAST_QUOTE_FRESH_FLOOR, TIER_0_INSTRUMENTS, type FastQuoteRow, type FastQuoteSnapshot } from './quotes-cron';

const HEALTH_RATE_LIMIT_PER_MINUTE = 60;
const healthRateLimitMap = new Map<string, { count: number; resetTime: number }>();
const CLOSED_SESSION_STATES = new Set(['CLOSED', 'POST', 'POSTPOST', 'PRE', 'PREPRE']);
const CLOSED_QUOTE_MAX_AGE_MS = 96 * 60 * 60 * 1000;
let healthDoMemo: {
  dayKey: string;
  authorityReady: boolean;
  budgetWarningLevel: string | null;
  expiresAtMs: number;
} | null = null;

export const LATEST_CACHE_CONTROL = 'public, max-age=30, must-revalidate';
export const SNAPSHOT_IMMUTABLE_CACHE_CONTROL = 'public, max-age=31536000, immutable';
export const QUOTES_CACHE_CONTROL = 'public, max-age=30, stale-while-revalidate=120';
const SNAPSHOTS_ROUTE_PREFIX = '/data/snapshots/';
const SNAPSHOT_SEGMENT_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
const SNAPSHOT_MAX_DEPTH = 6;
const SNAPSHOT_MAX_KEY_LENGTH = 256;
const UNSAFE_KEY_CHARS_RE = /[\\\u0000-\u001f\u007f?#%]/;
const WINDOWS_DRIVE_RE = /^[A-Za-z]:/;

/** Validates a raw `/data/snapshots/*` pathname before R2 lookup, preventing traversal and encoded escapes. */
export function validateSnapshotKey(rawPathname: string): string | null {
  if (!rawPathname.startsWith(SNAPSHOTS_ROUTE_PREFIX)) return null;
  const relative = rawPathname.slice(SNAPSHOTS_ROUTE_PREFIX.length);
  if (!relative || relative.length > SNAPSHOT_MAX_KEY_LENGTH) return null;
  if (UNSAFE_KEY_CHARS_RE.test(relative)) return null;
  if (relative.startsWith('/') || relative.endsWith('/') || relative.includes('//')) return null;
  if (WINDOWS_DRIVE_RE.test(relative)) return null;

  const segments = relative.split('/');
  if (segments.length < 1 || segments.length > SNAPSHOT_MAX_DEPTH) return null;
  for (const segment of segments) {
    if (!segment || segment === '.' || segment === '..') return null;
    if (!SNAPSHOT_SEGMENT_RE.test(segment)) return null;
  }
  return `snapshots/${segments.join('/')}`;
}

function guardOriginAndMethod(
  request: Request,
  origin: string,
  env: Partial<WorkerEnv>,
): Response | null {
  if (origin && !resolveAllowedOrigin(origin, env)) {
    return errorResponse('Origin not allowed', 403, origin, env);
  }
  if (request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: { ...getCorsHeaders(origin, env), ...SECURITY_HEADERS } });
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return errorResponse('GET or HEAD required', 405, origin, env);
  }
  return null;
}

function inferContentType(key: string, r2ContentType: string | undefined): string {
  if (r2ContentType) return r2ContentType;
  if (key.endsWith('.json')) return 'application/json; charset=utf-8';
  if (key.endsWith('.gz')) return 'application/gzip';
  return 'application/octet-stream';
}

function formatEtag(httpEtag: string | undefined, etag: string | undefined): string | null {
  if (httpEtag) return httpEtag;
  if (etag) return `"${etag}"`;
  return null;
}

async function readPublicKvJson(env: Partial<WorkerEnv>, key: string): Promise<unknown> {
  const kv = env.AIO_QUOTES_KV;
  if (!kv) return null;
  try {
    return (await kv.get(key, { type: 'json', cacheTtl: 30 })) ?? null;
  } catch {
    return (await kv.get(key, 'json')) ?? null;
  }
}

export async function handleLatestPointer(
  request: Request,
  env: Partial<WorkerEnv>,
  origin: string,
): Promise<Response> {
  const blocked = guardOriginAndMethod(request, origin, env);
  if (blocked) return blocked;
  const bucket = env.AIO_DATA_R2;
  if (!bucket) return errorResponse('data store unavailable', 503, origin, env);

  const object = await bucket.get('latest.json');
  if (!object) return errorResponse('latest snapshot pointer not found', 404, origin, env);

  const etag = formatEtag(object.httpEtag, object.etag);
  const headers: Record<string, string> = {
    'Content-Type': inferContentType('latest.json', object.httpMetadata?.contentType),
    'Cache-Control': LATEST_CACHE_CONTROL,
    ...SECURITY_HEADERS,
    ...getCorsHeaders(origin, env),
  };
  if (etag) headers['ETag'] = etag;
  if (etag && request.headers.get('If-None-Match') === etag) {
    return new Response(null, { status: 304, headers });
  }
  const body = request.method === 'HEAD' ? null : (object.body ?? (await object.text()));
  return new Response(body, { status: 200, headers });
}

export async function handleSnapshotObject(
  request: Request,
  rawPathname: string,
  env: Partial<WorkerEnv>,
  origin: string,
): Promise<Response> {
  const blocked = guardOriginAndMethod(request, origin, env);
  if (blocked) return blocked;
  const r2Key = validateSnapshotKey(rawPathname);
  if (!r2Key) {
    return errorResponse('invalid snapshot path', 400, origin, env, {}, 'invalid_snapshot_path');
  }
  const bucket = env.AIO_DATA_R2;
  if (!bucket) return errorResponse('data store unavailable', 503, origin, env);

  const object = await bucket.get(r2Key);
  if (!object) return errorResponse('snapshot object not found', 404, origin, env);

  const etag = formatEtag(object.httpEtag, object.etag);
  const headers: Record<string, string> = {
    'Content-Type': inferContentType(r2Key, object.httpMetadata?.contentType),
    'Cache-Control': SNAPSHOT_IMMUTABLE_CACHE_CONTROL,
    ...SECURITY_HEADERS,
    ...getCorsHeaders(origin, env),
  };
  if (etag) headers['ETag'] = etag;
  if (etag && request.headers.get('If-None-Match') === etag) {
    return new Response(null, { status: 304, headers });
  }
  const body = request.method === 'HEAD' ? null : (object.body ?? (await object.text()));
  return new Response(body, { status: 200, headers });
}

function isQuoteSnapshot(value: unknown): value is FastQuoteSnapshot {
  return (
    typeof value === 'object' &&
    value !== null &&
    Array.isArray((value as { quotes?: unknown }).quotes) &&
    typeof (value as { revision?: unknown }).revision === 'string'
  );
}

function evaluateQuotesStaleness(snapshot: FastQuoteSnapshot, nowMs: number) {
  const referenceIso = snapshot.generatedAt ?? snapshot.attemptedAt;
  const referenceMs = referenceIso ? Date.parse(referenceIso) : NaN;
  const snapshotAgeMs = Number.isFinite(referenceMs) ? Math.max(0, nowMs - referenceMs) : null;
  let staleCount = 0;
  let delayedCount = 0;
  const perQuote = snapshot.quotes.map((quote: FastQuoteRow) => {
    const obsMs = quote.observedAt ? Date.parse(quote.observedAt) : NaN;
    const ageMs = Number.isFinite(obsMs) ? Math.max(0, nowMs - obsMs) : null;
    const isClosedLike = CLOSED_SESSION_STATES.has(quote.session.toUpperCase());
    const maxAge = isClosedLike ? CLOSED_QUOTE_MAX_AGE_MS : 24 * 60 * 60 * 1000;
    const stale = ageMs === null || ageMs > maxAge || quote.quality === 'STALE' || quote.quality === 'UNAVAILABLE';
    const delayed = !stale && (quote.quality === 'DELAYED' || (quote.session === 'REGULAR' && ageMs > 10 * 60 * 1000));
    if (stale) staleCount += 1;
    else if (delayed) delayedCount += 1;
    return {
      instrumentId: quote.instrumentId,
      observedAt: quote.observedAt,
      ageMs,
      quality: quote.quality,
      stale,
    };
  });

  const snapshotStale = snapshotAgeMs === null || snapshotAgeMs > 24 * 60 * 60 * 1000;
  const status =
    snapshot.quotes.length === 0
      ? 'UNAVAILABLE'
      : snapshotStale || staleCount > 0
        ? 'STALE'
        : delayedCount > 0
          ? 'DELAYED'
          : snapshot.quotes.some((q) => q.session === 'REGULAR')
            ? 'CURRENT'
            : 'CLOSED_CURRENT';

  return {
    evaluatedAt: new Date(nowMs).toISOString(),
    snapshotAgeMs,
    stale: status === 'STALE' || status === 'UNAVAILABLE',
    status,
    freshFloor: FAST_QUOTE_FRESH_FLOOR,
    observed: snapshot.quotes.length,
    required: TIER_0_INSTRUMENTS.length,
    staleCount,
    delayedCount,
    perQuote,
  };
}

export async function handleQuotes(
  request: Request,
  env: Partial<WorkerEnv>,
  origin: string,
  nowMs = Date.now(),
): Promise<Response> {
  const blocked = guardOriginAndMethod(request, origin, env);
  if (blocked) return blocked;
  const raw = await readPublicKvJson(env, 'quotes:current');
  if (!isQuoteSnapshot(raw)) {
    return errorResponse('quotes_unavailable', 503, origin, env, {}, 'UNAVAILABLE');
  }
  const staleness = evaluateQuotesStaleness(raw, nowMs);
  const etag = `"${raw.revision}"`;
  const headers: Record<string, string> = {
    'Cache-Control': QUOTES_CACHE_CONTROL,
    ETag: etag,
    ...getCorsHeaders(origin, env),
  };
  if (request.headers.get('If-None-Match') === etag) {
    return new Response(null, { status: 304, headers: { ...SECURITY_HEADERS, ...headers } });
  }
  if (request.method === 'HEAD') {
    return new Response(null, { status: 200, headers: { 'Content-Type': 'application/json; charset=utf-8', ...SECURITY_HEADERS, ...headers } });
  }
  return jsonResponse({ ...raw, staleness }, 200, headers);
}

export async function handleHealth(
  request: Request,
  env: Partial<WorkerEnv>,
  origin: string,
  nowMs = Date.now(),
): Promise<Response> {
  const blocked = guardOriginAndMethod(request, origin, env);
  if (blocked) return blocked;
  const clientIp = request.headers.get('cf-connecting-ip') ?? 'unknown';
  if (
    !(await enforceRateLimit(
      env.RATE_LIMIT_DATA,
      healthRateLimitMap,
      HEALTH_RATE_LIMIT_PER_MINUTE,
      clientIp,
      nowMs,
    ))
  ) {
    return errorResponse('Too many health checks', 429, origin, env, { 'Retry-After': '60' }, 'rate_limit');
  }

  let r2Status: Record<string, unknown> = { bound: Boolean(env.AIO_DATA_R2), ok: false };
  if (env.AIO_DATA_R2) {
    try {
      const obj = await env.AIO_DATA_R2.get('latest.json');
      if (obj) {
        const parsed = LatestPointerSchema.safeParse(await obj.json<unknown>());
        r2Status = parsed.success
          ? {
              bound: true,
              ok: true,
              schemaVersion: parsed.data.schemaVersion,
              snapshotId: parsed.data.snapshotId,
              publishedAt: parsed.data.publishedAt,
              usSession: parsed.data.usSession,
              krSession: parsed.data.krSession,
            }
          : { bound: true, ok: false, reason: 'invalid_latest_pointer' };
      } else {
        r2Status = { bound: true, ok: false, reason: 'latest_pointer_missing' };
      }
    } catch {
      r2Status = { bound: true, ok: false, reason: 'r2_read_failed' };
    }
  }

  let quotesStatus: Record<string, unknown> = { bound: Boolean(env.AIO_QUOTES_KV), ok: false };
  if (env.AIO_QUOTES_KV) {
    try {
      const [currentRaw, heartbeatRaw] = await Promise.all([
        readPublicKvJson(env, 'quotes:current'),
        readPublicKvJson(env, 'quotes:heartbeat'),
      ]);
      const current = isQuoteSnapshot(currentRaw) ? currentRaw : null;
      const heartbeat =
        typeof heartbeatRaw === 'object' && heartbeatRaw !== null
          ? (heartbeatRaw as Record<string, unknown>)
          : null;
      const ageMs =
        current?.generatedAt && Number.isFinite(Date.parse(current.generatedAt))
          ? Math.max(0, nowMs - Date.parse(current.generatedAt))
          : null;
      quotesStatus = {
        bound: true,
        ok: current !== null,
        revision: current?.revision ?? null,
        generatedAt: current?.generatedAt ?? null,
        ageMs,
        coverage: current?.coverage ?? null,
        heartbeatStatus: typeof heartbeat?.['status'] === 'string' ? heartbeat['status'] : null,
      };
    } catch {
      quotesStatus = { bound: true, ok: false, reason: 'kv_read_failed' };
    }
  }

  const aiKeyConfigured = Boolean(env.ANTHROPIC_API_KEY);
  const quotaBound = Boolean(env.AIO_QUOTA_DO);
  const killSwitch = String(env.AI_KILL_SWITCH ?? '').trim() === '1';
  let configurationValid = false;
  let monthlyCapMicroUsd = 20_000_000;
  try {
    monthlyCapMicroUsd = aiMonthlyBudgetMicroUsd(env);
    quotaInteger(env.AI_DAILY_CAP, 300);
    quotaInteger(env.AI_MAX_OUTPUT_TOKENS, 4_000, AI_MAX_OUTPUT_TOKENS_LIMIT);
    aiDailyBackstops(env);
    configurationValid = true;
  } catch {
    configurationValid = false;
  }

  let budgetWarningLevel: string | null = null;
  let authorityReady = false;
  if (quotaBound && env.AIO_QUOTA_DO) {
    const dayKey = `claude:${new Date(nowMs).toISOString().slice(0, 10)}`;
    if (healthDoMemo && healthDoMemo.dayKey === dayKey && nowMs < healthDoMemo.expiresAtMs) {
      authorityReady = healthDoMemo.authorityReady;
      budgetWarningLevel = healthDoMemo.budgetWarningLevel;
    } else {
      try {
        const stub = getQuotaStub(env);
        const [healthRes, statusRes] = await Promise.all([
          stub.fetch('https://aio-authority.internal/health'),
          stub.fetch('https://aio-quota.internal/status', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify({ dayKey, monthlyCapMicroUsd }),
          }),
        ]);
        if (healthRes.ok) {
          const healthBody = (await healthRes.json()) as { ready?: unknown };
          authorityReady = healthBody.ready === true;
        }
        if (statusRes.ok) {
          const statusBody = (await statusRes.json()) as { budget?: { warningLevel?: unknown } };
          if (typeof statusBody.budget?.warningLevel === 'string') {
            budgetWarningLevel = statusBody.budget.warningLevel;
          }
        }
        healthDoMemo = {
          dayKey,
          authorityReady,
          budgetWarningLevel,
          expiresAtMs: nowMs + (authorityReady ? 20_000 : 5_000),
        };
      } catch {
        authorityReady = false;
        healthDoMemo = { dayKey, authorityReady: false, budgetWarningLevel: null, expiresAtMs: nowMs + 5_000 };
      }
    }
  }

  const payload = {
    schemaVersion: 'aio-worker-health.v2',
    ok: true,
    service: 'aio-screener-v2-worker',
    revision: env.AIO_APP_REVISION ?? null,
    sourceSha: env.AIO_SOURCE_SHA ?? null,
    r2: r2Status,
    quotes: quotesStatus,
    ai: {
      provider: AI_PROVIDER,
      model: AI_MODEL,
      configured: aiKeyConfigured,
      quotaBound,
      authorityReady,
      configurationValid,
      killSwitch,
      ready: aiKeyConfigured && quotaBound && configurationValid && !killSwitch,
      automationConfigured:
        typeof env.AIO_AUTOMATION_TOKEN === 'string' && env.AIO_AUTOMATION_TOKEN.length >= 32,
      paidWebSearchEnabled: paidWebSearchEnabled(env),
      budgetMode: aiBudgetMode(env),
      warningLevel: budgetWarningLevel,
    },
  };

  const headers: Record<string, string> = {
    'Cache-Control': 'no-store',
    ...getCorsHeaders(origin, env),
  };
  if (request.method === 'HEAD') {
    return new Response(null, {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8', ...SECURITY_HEADERS, ...headers },
    });
  }
  return jsonResponse(payload, 200, headers);
}
