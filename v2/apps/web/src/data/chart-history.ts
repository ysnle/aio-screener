import { isoWeekBucketKey } from '@aio/domain';
import { z } from 'zod';
import { asIsoDay, type IsoDay, type OhlcvBar } from '@aio/contracts';

const ALLOWED_DATA_PROXIES = new Set([
  'https://aio-proxy.zmfhd007.workers.dev',
]);
const ALLOWED_PRODUCTION_ORIGINS = new Set(['https://ysnle.github.io']);

/** Strict exact ticker format: US/KR equities, ETFs, class shares, and indices (never free-text guessing). */
const VALID_EXACT_TICKER_RE = /^[A-Z0-9^][A-Z0-9.^=-]{0,14}$/;

export type ChartHistoryPreset = '5y_1d' | '10y_1wk' | 'max_1mo';

export interface ChartHistoryMeta {
  readonly symbol: string;
  readonly name: string | null;
  readonly exchange: string | null;
  readonly currency: string | null;
  readonly timezone: string | null;
  readonly regularMarketPrice: number | null;
  readonly asOf: IsoDay;
  readonly source: 'Yahoo Finance';
  readonly preset: ChartHistoryPreset;
}

export interface ChartHistoryPayload {
  readonly bars: readonly OhlcvBar[];
  readonly meta: ChartHistoryMeta;
}

const publicConfigSchema = z.object({
  marketData: z
    .object({
      workerUrl: z.string().optional(),
      routeStatus: z.string().optional(),
    })
    .optional(),
});

export function isValidExactTicker(input: string | null | undefined): boolean {
  if (!input) return false;
  return VALID_EXACT_TICKER_RE.test(input.trim().toUpperCase());
}

export function allowlistedDataProxyBase(input?: string | null): string | null {
  if (!input) return null;
  const clean = input.trim().replace(/\/+$/, '');
  return ALLOWED_DATA_PROXIES.has(clean) ? clean : null;
}

/**
 * Resolves the allowlisted `aio-proxy` base URL for on-demand multi-year OHLCV charts.
 * Active on production GitHub Pages (via `public-config.json`) or explicit `VITE_DATA_PROXY_URL`.
 * Fails closed on local/CI previews unless opted in, so offline tests never trigger live external requests.
 */
export async function resolveChartProxyBase(options?: {
  readonly origin?: string;
  readonly explicitUrl?: string;
  readonly fetcher?: typeof fetch;
  readonly signal?: AbortSignal;
}): Promise<string | null> {
  const explicit = allowlistedDataProxyBase(
    options?.explicitUrl ?? (import.meta.env?.VITE_DATA_PROXY_URL as string | undefined),
  );
  if (explicit) return explicit;
  const origin = options?.origin ?? (typeof window !== 'undefined' ? window.location.origin : '');
  if (!ALLOWED_PRODUCTION_ORIGINS.has(origin)) return null;
  const fetcher = options?.fetcher ?? globalThis.fetch;
  if (typeof fetcher !== 'function') return null;
  try {
    const res = await fetcher('./public-config.json', {
      signal: options?.signal ? AbortSignal.any([options.signal, AbortSignal.timeout(4_000)]) : AbortSignal.timeout(4_000),
      credentials: 'omit',
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return null;
    const parsed = publicConfigSchema.safeParse(await res.json());
    if (!parsed.success) return null;
    return allowlistedDataProxyBase(parsed.data.marketData?.workerUrl);
  } catch {
    return null;
  }
}

export function buildYahooChartUrl(symbol: string, preset: ChartHistoryPreset): string {
  const sym = symbol.trim().toUpperCase();
  if (!VALID_EXACT_TICKER_RE.test(sym)) {
    throw new Error('유효한 티커 형식이 아닙니다.');
  }
  const [range, interval] =
    preset === 'max_1mo'
      ? ['max', '1mo']
      : preset === '10y_1wk'
        ? ['10y', '1wk']
        : ['5y', '1d'];
  return `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?range=${range}&interval=${interval}&includeAdjustedClose=true`;
}

function formatEpochInTimezone(epochSeconds: number, timeZone: string | null): IsoDay | null {
  if (!Number.isFinite(epochSeconds) || epochSeconds <= 0) return null;
  const date = new Date(epochSeconds * 1000);
  if (Number.isNaN(date.getTime())) return null;
  if (timeZone) {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', {
        timeZone,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
      }).formatToParts(date);
      const y = parts.find((p) => p.type === 'year')?.value;
      const m = parts.find((p) => p.type === 'month')?.value;
      const d = parts.find((p) => p.type === 'day')?.value;
      if (y && m && d) return asIsoDay(`${y}-${m}-${d}`);
    } catch {
      // Fallback to UTC below if timezone identifier is unrecognized
    }
  }
  return asIsoDay(date.toISOString().slice(0, 10));
}

/** Parses Yahoo Finance v8 `/chart/` JSON into clean, timezone-normalized OHLCV bars. */
export function parseYahooChartResponse(
  raw: unknown,
  fallbackSymbol: string,
  preset: ChartHistoryPreset,
): ChartHistoryPayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const chart = (raw as { chart?: { result?: unknown[]; error?: unknown } }).chart;
  if (!chart || chart.error || !Array.isArray(chart.result) || chart.result.length === 0) {
    return null;
  }
  const first = chart.result[0] as {
    meta?: Record<string, unknown>;
    timestamp?: unknown[];
    indicators?: { quote?: Array<Record<string, unknown[]>> };
  };
  const timestamps = Array.isArray(first?.timestamp) ? first.timestamp : [];
  const quote = Array.isArray(first?.indicators?.quote) ? first.indicators?.quote[0] : null;
  if (!quote || timestamps.length === 0) return null;

  const opens = Array.isArray(quote.open) ? quote.open : [];
  const highs = Array.isArray(quote.high) ? quote.high : [];
  const lows = Array.isArray(quote.low) ? quote.low : [];
  const closes = Array.isArray(quote.close) ? quote.close : [];
  const volumes = Array.isArray(quote.volume) ? quote.volume : [];

  const metaObj = first.meta ?? {};
  const tz = typeof metaObj.exchangeTimezoneName === 'string' ? metaObj.exchangeTimezoneName : null;
  const currency = typeof metaObj.currency === 'string' ? metaObj.currency : null;
  const symbol = typeof metaObj.symbol === 'string' ? metaObj.symbol.trim().toUpperCase() : '';
  if (!symbol || symbol !== fallbackSymbol.trim().toUpperCase()) return null;
  const resolution = { '5y_1d': '1d', '10y_1wk': '1wk', max_1mo: '1mo' }[preset];
  if (metaObj.dataGranularity && metaObj.dataGranularity !== resolution) return null;
  const name =
    (typeof metaObj.longName === 'string' && metaObj.longName.trim()) ||
    (typeof metaObj.shortName === 'string' && metaObj.shortName.trim()) ||
    null;
  const exchange =
    (typeof metaObj.fullExchangeName === 'string' && metaObj.fullExchangeName.trim()) ||
    (typeof metaObj.exchangeName === 'string' && metaObj.exchangeName.trim()) ||
    null;
  const regularMarketPrice =
    typeof metaObj.regularMarketPrice === 'number' && Number.isFinite(metaObj.regularMarketPrice)
      ? metaObj.regularMarketPrice
      : null;

  const deduped = new Map<IsoDay, OhlcvBar>();
  for (let i = 0; i < timestamps.length; i += 1) {
    const ts = timestamps[i];
    const c = closes[i];
    if (typeof ts !== 'number' || typeof c !== 'number' || !Number.isFinite(c) || c <= 0) continue;
    const iso = formatEpochInTimezone(ts, tz);
    if (!iso) continue;
    const open = opens[i], high = highs[i], low = lows[i], volume = volumes[i];
    if (typeof open !== 'number' || typeof high !== 'number' || typeof low !== 'number' || typeof volume !== 'number'
      || ![open, high, low, volume].every(Number.isFinite) || low <= 0 || volume < 0
      || high < Math.max(open, c) || low > Math.min(open, c)) continue;
    deduped.set(iso, { time: iso, open, high, low, close: c, volume });
  }

  const bars = Array.from(deduped.values()).sort((a, b) => a.time.localeCompare(b.time));
  // Yahoo can append the latest daily quote after the in-progress weekly or
  // monthly candle. The period candle already includes that print and its volume.
  if (preset !== '5y_1d' && bars.length > 1) {
    const tail = bars.at(-1)!;
    const period = bars.at(-2)!;
    const key = (day: IsoDay) => preset === '10y_1wk' ? isoWeekBucketKey(day) : day.slice(0, 7);
    if (key(period.time) === key(tail.time)) {
      if (period.close !== tail.close || tail.high > period.high || tail.low < period.low) return null;
      bars.splice(-2, 2, { ...period, time: tail.time });
    }
  }
  const last = bars.at(-1);
  if (!last) return null;

  return {
    bars,
    meta: {
      symbol,
      name,
      exchange,
      currency,
      timezone: tz,
      regularMarketPrice,
      asOf: last.time,
      source: 'Yahoo Finance',
      preset,
    },
  };
}

interface CacheEntry {
  readonly payload: ChartHistoryPayload;
  readonly cachedAt: number;
}

const CACHE_TTL_MS = 10 * 60_000;
const MAX_CACHE_ENTRIES = 60;
const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<ChartHistoryPayload | null>>();

export function clearChartHistoryCache(): void {
  cache.clear();
  inflight.clear();
}

export async function fetchMultiYearChartHistory(
  symbol: string,
  preset: ChartHistoryPreset,
  options?: {
    readonly proxyBase?: string | null;
    readonly fetcher?: typeof fetch;
    readonly signal?: AbortSignal;
    readonly nowMs?: number;
  },
): Promise<ChartHistoryPayload | null> {
  const sym = symbol.trim().toUpperCase();
  if (!isValidExactTicker(sym)) return null;

  const now = options?.nowMs ?? Date.now();
  const key = `${sym}:${preset}`;
  const hit = cache.get(key);
  if (hit && now - hit.cachedAt < CACHE_TTL_MS) {
    return hit.payload;
  }

  const pending = inflight.get(key);
  if (pending) return pending;

  const proxyBase =
    options?.proxyBase !== undefined
      ? allowlistedDataProxyBase(options.proxyBase)
      : await resolveChartProxyBase({ fetcher: options?.fetcher, signal: options?.signal });
  if (!proxyBase || options?.signal?.aborted) return null;
  // Config lookup can yield while another chart starts the same request.
  const started = inflight.get(key);
  if (started) return started;

  const fetcher = options?.fetcher ?? globalThis.fetch;
  if (typeof fetcher !== 'function') return null;

  const yahooUrl = buildYahooChartUrl(sym, preset);
  const proxyUrl = `${proxyBase}/?url=${encodeURIComponent(yahooUrl)}`;

  const task = (async () => {
    try {
      const res = await fetcher(proxyUrl, {
        method: 'GET',
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        // A shared download outlives its first subscriber. Each hook cancels its own render.
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) return null;
      const json = (await res.json().catch(() => null)) as unknown;
      const parsed = parseYahooChartResponse(json, sym, preset);
      if (parsed) {
        if (cache.size >= MAX_CACHE_ENTRIES) {
          const oldestKey = cache.keys().next().value;
          if (oldestKey !== undefined) cache.delete(oldestKey);
        }
        cache.set(key, { payload: parsed, cachedAt: Date.now() });
      }
      return parsed;
    } catch {
      return null;
    } finally {
      inflight.delete(key);
    }
  })();

  inflight.set(key, task);
  return task;
}
