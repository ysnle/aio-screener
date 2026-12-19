import type { WorkerEnv } from './env';

export const PRODUCTION_ORIGINS = ['https://ysnle.github.io'] as const;
const DEV_ORIGIN_RE = /^http:\/\/(?:localhost|127\.0\.0\.1):\d+$/;

export const SECURITY_HEADERS: Readonly<Record<string, string>> = Object.freeze({
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-XSS-Protection': '1; mode=block',
});

export const AI_HEADERS = Object.freeze({
  appToken: 'X-AIO-App-Token',
  operatorToken: 'X-AIO-Operator-Token',
  automationToken: 'X-AIO-Automation-Token',
  idempotencyKey: 'X-AIO-Idempotency-Key',
  requestId: 'X-AIO-Request-Id',
  maxTokens: 'X-AIO-Max-Tokens',
  budgetWarning: 'X-AIO-Budget-Warning',
  budgetMonth: 'X-AIO-Budget-Month',
  budgetSpentUsd: 'X-AIO-Budget-Spent-Usd',
  budgetLimitUsd: 'X-AIO-Budget-Limit-Usd',
  budgetBlocked: 'X-AIO-Budget-Blocked',
  budgetMode: 'X-AIO-Budget-Mode',
  clientLimit: 'X-AIO-Client-Limit',
  clientRemaining: 'X-AIO-Client-Remaining',
  clientReset: 'X-AIO-Client-Reset',
});

export function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function onlyKeys(value: unknown, allowed: readonly string[]): value is Record<string, unknown> {
  if (!isPlainRecord(value)) return false;
  return Object.keys(value).every((key) => allowed.includes(key));
}

export function normalizeOrigin(value: string | null | undefined): string {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  try {
    const parsed = new URL(raw);
    if (parsed.pathname !== '/' && parsed.pathname !== '') return '';
    return parsed.origin;
  } catch {
    return '';
  }
}

export function getAllowedOrigins(env: Partial<WorkerEnv>): readonly string[] {
  const configuredDev = String(env.AIO_DEV_ORIGINS ?? '')
    .split(',')
    .map(normalizeOrigin)
    .filter((origin) => DEV_ORIGIN_RE.test(origin));
  return [...PRODUCTION_ORIGINS, ...new Set(configuredDev)];
}

export function resolveAllowedOrigin(requestOrigin: string | null | undefined, env: Partial<WorkerEnv>): string | null {
  const normalized = normalizeOrigin(requestOrigin);
  if (!normalized) return null;
  return getAllowedOrigins(env).includes(normalized) ? normalized : null;
}

export function getCorsHeaders(
  requestOrigin: string | null | undefined,
  env: Partial<WorkerEnv>,
  exposeHeaders: readonly string[] = [],
): Record<string, string> {
  const allowedOrigin = resolveAllowedOrigin(requestOrigin, env);
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS, POST',
    'Access-Control-Allow-Headers': [
      'Content-Type',
      'Authorization',
      AI_HEADERS.appToken,
      AI_HEADERS.operatorToken,
      AI_HEADERS.automationToken,
      AI_HEADERS.idempotencyKey,
      AI_HEADERS.requestId,
    ].join(', '),
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (allowedOrigin !== null) {
    headers['Access-Control-Allow-Origin'] = allowedOrigin;
  }
  if (exposeHeaders.length > 0) {
    headers['Access-Control-Expose-Headers'] = exposeHeaders.join(', ');
  }
  return headers;
}

export function jsonResponse(
  payload: unknown,
  status: number,
  extraHeaders: Readonly<Record<string, string>> = {},
): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      ...SECURITY_HEADERS,
      ...extraHeaders,
    },
  });
}

export function errorResponse(
  message: string,
  status: number,
  requestOrigin: string | null | undefined,
  env: Partial<WorkerEnv>,
  extraHeaders: Readonly<Record<string, string>> = {},
  code?: string,
): Response {
  const payload = code !== undefined ? { error: message, code, status } : { error: message, status };
  return jsonResponse(payload, status, {
    'Cache-Control': 'no-store',
    ...getCorsHeaders(requestOrigin, env),
    ...extraHeaders,
  });
}

export async function constantTimeTokenEquals(
  expected: string | null | undefined,
  supplied: string | null | undefined,
): Promise<boolean> {
  if (typeof expected !== 'string' || !expected || typeof supplied !== 'string' || !supplied) {
    return false;
  }
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return false;
  const encoder = new TextEncoder();
  const [expectedDigest, suppliedDigest] = await Promise.all([
    subtle.digest('SHA-256', encoder.encode(expected)),
    subtle.digest('SHA-256', encoder.encode(supplied)),
  ]);
  const left = new Uint8Array(expectedDigest);
  const right = new Uint8Array(suppliedDigest);
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) {
    diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  }
  return diff === 0;
}

export async function matchesStrongToken(
  expected: string | null | undefined,
  supplied: string | null | undefined,
): Promise<boolean> {
  if (typeof expected !== 'string' || expected.length < 32) return false;
  if (typeof supplied !== 'string' || supplied.length < 32) return false;
  return constantTimeTokenEquals(expected, supplied);
}

export function normalizeClientAddress(value: string | null | undefined): string {
  const raw = String(value ?? '').trim().toLowerCase();
  if (!raw) return 'unknown';
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(raw);
  if (mapped && mapped[1]) return mapped[1];
  if (!raw.includes(':')) return raw;
  const halves = raw.split('::');
  const left = halves[0] ? halves[0].split(':') : [];
  const right = halves.length > 1 && halves[1] ? halves[1].split(':') : [];
  const pad = halves.length > 1 ? Math.max(0, 8 - left.length - right.length) : 0;
  const groups = [...left, ...Array<string>(pad).fill('0'), ...right];
  return `${groups.slice(0, 4).map((group) => (parseInt(group, 16) || 0).toString(16)).join(':')}::/64`;
}

export async function deriveClientKey(
  env: Partial<WorkerEnv>,
  address: string,
  day: string,
): Promise<string | null> {
  const secret = String(env.AI_CLIENT_KEY_SALT ?? env.ANTHROPIC_API_KEY ?? '').trim();
  const subtle = globalThis.crypto?.subtle;
  if (!secret || !subtle || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
  const encoder = new TextEncoder();
  const key = await subtle.importKey(
    'raw',
    encoder.encode(`aio-client-key-v1|${secret}`),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await subtle.sign('HMAC', key, encoder.encode(`${day}|${normalizeClientAddress(address)}`));
  return Array.from(new Uint8Array(signature).slice(0, 16), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

export class BoundedBodyError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'BoundedBodyError';
    this.status = status;
  }
}

export async function readBoundedBody(request: Request, maximumBytes: number): Promise<string> {
  const declared = request.headers.get('Content-Length');
  if (declared !== null) {
    if (!/^\d+$/.test(declared)) throw new BoundedBodyError('Invalid Content-Length', 400);
    if (Number(declared) > maximumBytes) throw new BoundedBodyError('Request body too large', 413);
  }
  if (!request.body) return '';
  const reader = request.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let bytes = 0;
  let text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > maximumBytes) {
        try {
          await reader.cancel('Request body byte limit exceeded');
        } catch {
          // ignore cancel errors after breaching limit
        }
        throw new BoundedBodyError('Request body too large', 413);
      }
      text += decoder.decode(value, { stream: true });
    }
    return text + decoder.decode();
  } finally {
    reader.releaseLock();
  }
}

export function extractRawPathname(requestUrl: string): string {
  const afterScheme = requestUrl.indexOf('://');
  const authorityStart = afterScheme === -1 ? 0 : afterScheme + 3;
  const pathStart = requestUrl.indexOf('/', authorityStart);
  if (pathStart === -1) return '/';
  const queryStart = requestUrl.indexOf('?', pathStart);
  const hashStart = requestUrl.indexOf('#', pathStart);
  let pathEnd = requestUrl.length;
  if (queryStart !== -1 && queryStart < pathEnd) pathEnd = queryStart;
  if (hashStart !== -1 && hashStart < pathEnd) pathEnd = hashStart;
  return requestUrl.slice(pathStart, pathEnd);
}

export function nextUtcDayStartMs(nowMs = Date.now()): number {
  const date = new Date(nowMs);
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + 1);
}

const RATE_LIMIT_MAP_MAX_KEYS = 5_000;

interface RateLimitEntry {
  count: number;
  resetTime: number;
}

export async function enforceRateLimit(
  binding: WorkerEnv['RATE_LIMIT_AI'],
  fallbackMap: Map<string, RateLimitEntry>,
  limit: number,
  clientKeyInput: string,
  nowMs = Date.now(),
): Promise<boolean> {
  const bucket = normalizeClientAddress(clientKeyInput);
  if (binding && typeof binding.limit === 'function') {
    try {
      const result = await binding.limit({ key: bucket });
      if (result.success === false) return false;
      if (result.success === true) return true;
    } catch {
      // Fall back to isolate-local limiter on binding error.
    }
  }
  if (!fallbackMap.has(bucket) && fallbackMap.size >= RATE_LIMIT_MAP_MAX_KEYS) {
    for (const [key, entry] of fallbackMap) {
      if (nowMs > entry.resetTime) fallbackMap.delete(key);
    }
    if (fallbackMap.size >= RATE_LIMIT_MAP_MAX_KEYS) fallbackMap.clear();
  }
  const existing = fallbackMap.get(bucket);
  if (!existing || nowMs > existing.resetTime) {
    fallbackMap.set(bucket, { count: 1, resetTime: nowMs + 60_000 });
    return true;
  }
  if (existing.count >= limit) return false;
  existing.count += 1;
  return true;
}
