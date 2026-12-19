import type { WorkerEnv } from './env';
import { isPlainRecord } from './http';

export interface Tier0Instrument {
  readonly instrumentId: string;
  readonly metricId: string;
  readonly unit: string;
  readonly valueKind: 'index' | 'rate' | 'fx' | 'price';
}

export const TIER_0_INSTRUMENTS: readonly Tier0Instrument[] = Object.freeze([
  { instrumentId: '^GSPC', metricId: 'market.index.spx', unit: 'index', valueKind: 'index' },
  { instrumentId: '^IXIC', metricId: 'market.index.nasdaq', unit: 'index', valueKind: 'index' },
  { instrumentId: '^DJI', metricId: 'market.index.dow', unit: 'index', valueKind: 'index' },
  { instrumentId: '^RUT', metricId: 'market.index.russell2000', unit: 'index', valueKind: 'index' },
  { instrumentId: '^VIX', metricId: 'market.volatility.vix', unit: 'index', valueKind: 'index' },
  { instrumentId: '^VIX3M', metricId: 'market.volatility.vix3m', unit: 'index', valueKind: 'index' },
  { instrumentId: '^KS11', metricId: 'market.index.kospi', unit: 'index', valueKind: 'index' },
  { instrumentId: '^KQ11', metricId: 'market.index.kosdaq', unit: 'index', valueKind: 'index' },
  { instrumentId: 'KRW=X', metricId: 'market.fx.usdkrw', unit: 'KRW/USD', valueKind: 'fx' },
  { instrumentId: '^TNX', metricId: 'market.rates.us10y', unit: 'percent', valueKind: 'rate' },
  { instrumentId: '^IRX', metricId: 'market.rates.us13w', unit: 'percent', valueKind: 'rate' },
  { instrumentId: 'DX-Y.NYB', metricId: 'market.fx.dxy', unit: 'index', valueKind: 'index' },
  { instrumentId: 'CL=F', metricId: 'market.commodity.wti', unit: 'USD/barrel', valueKind: 'price' },
  { instrumentId: 'GC=F', metricId: 'market.commodity.gold', unit: 'USD/oz', valueKind: 'price' },
  { instrumentId: 'BTC-USD', metricId: 'market.crypto.btc', unit: 'USD', valueKind: 'price' },
  { instrumentId: 'ETH-USD', metricId: 'market.crypto.eth', unit: 'USD', valueKind: 'price' },
]);

export const FAST_QUOTE_FRESH_FLOOR = 12;
const YAHOO_HOSTS = ['https://query1.finance.yahoo.com', 'https://query2.finance.yahoo.com'] as const;
const MAX_QUOTE_AGE_MS = 24 * 60 * 60 * 1000;
const HEARTBEAT_WRITE_INTERVAL_MS = 15 * 60 * 1000;
const KV_TTL_SECONDS = 7 * 24 * 60 * 60;
const QUOTE_FETCH_TIMEOUT_MS = 9_000;

export type QuoteQuality = 'CURRENT' | 'CLOSED_CURRENT' | 'DELAYED' | 'STALE' | 'UNAVAILABLE';

export interface FastQuoteRow {
  readonly evidenceId: string;
  readonly metricId: string;
  readonly instrumentId: string;
  readonly value: number;
  readonly previousValue: number | null;
  readonly changePct: number | null;
  readonly unit: string;
  readonly valueKind: Tier0Instrument['valueKind'];
  readonly source: 'Yahoo chart';
  readonly observedAt: string | null;
  readonly fetchedAt: string;
  readonly session: string;
  readonly quality: QuoteQuality;
  readonly delayedByMs: number | null;
  readonly venue: string | null;
}

export interface FastQuoteSnapshot {
  readonly schemaVersion: 'fast-quotes-v2';
  readonly status: 'published' | 'failed';
  readonly revision: string;
  readonly generatedAt: string | null;
  readonly attemptedAt: string;
  readonly source: 'cloudflare-cron:yahoo-chart';
  readonly coverage: {
    readonly required: number;
    readonly observed: number;
    readonly freshObserved: number;
    readonly freshFloor: number;
  };
  readonly retainedInstruments: readonly string[];
  readonly errors: readonly string[];
  readonly quotes: readonly FastQuoteRow[];
}

export interface PublishQuotesResult {
  readonly ok: boolean;
  readonly published: boolean;
  readonly snapshotWritten: boolean;
  readonly snapshot: FastQuoteSnapshot;
}

interface QuoteFetchError {
  readonly instrumentId: string;
  readonly error: string;
}

function isQuoteFetchError(value: FastQuoteRow | QuoteFetchError): value is QuoteFetchError {
  return 'error' in value;
}

function fnv1aHex(value: unknown): string {
  let hash = 2166136261;
  const input = JSON.stringify(value);
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function gradeQuote(
  observedAt: string | null,
  session: string,
  nowMs: number,
): { quality: QuoteQuality; ageMs: number | null } {
  if (!observedAt) return { quality: 'UNAVAILABLE', ageMs: null };
  const parsed = Date.parse(observedAt);
  if (!Number.isFinite(parsed)) return { quality: 'UNAVAILABLE', ageMs: null };
  const ageMs = Math.max(0, nowMs - parsed);
  const quality: QuoteQuality =
    session === 'REGULAR' && ageMs <= 10 * 60 * 1000
      ? 'CURRENT'
      : session === 'CLOSED' && ageMs <= MAX_QUOTE_AGE_MS
        ? 'CLOSED_CURRENT'
        : ageMs <= 2 * 60 * 60 * 1000
          ? 'DELAYED'
          : 'STALE';
  return { quality, ageMs };
}

async function fetchYahooQuote(
  instrument: Tier0Instrument,
  nowMs: number,
  timeoutMs: number,
): Promise<FastQuoteRow | QuoteFetchError> {
  let lastError = 'provider_unavailable';
  for (const host of YAHOO_HOSTS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const url = `${host}/v8/finance/chart/${encodeURIComponent(instrument.instrumentId)}?interval=1d&range=5d`;
      const response = await fetch(url, {
        method: 'GET',
        redirect: 'manual',
        headers: { accept: 'application/json', 'user-agent': 'AIO-Screener-v2-data-plane/1.0' },
        signal: controller.signal,
      });
      if (!response.ok) {
        lastError = `http_${response.status}`;
        continue;
      }
      const payload: unknown = await response.json();
      if (!isPlainRecord(payload) || !isPlainRecord(payload['chart'])) {
        lastError = 'invalid_payload';
        continue;
      }
      const results = payload['chart']['result'];
      const resultList: readonly unknown[] = Array.isArray(results) ? results : [];
      const firstCandidate: unknown = resultList[0];
      const first = isPlainRecord(firstCandidate) ? firstCandidate : null;
      const meta = first && isPlainRecord(first['meta']) ? first['meta'] : null;
      if (!meta) {
        lastError = 'chart_result_missing';
        continue;
      }
      const value = Number(meta['regularMarketPrice']);
      if (!Number.isFinite(value) || value <= 0) {
        lastError = 'quote_value_missing';
        continue;
      }

      const indicators = first && isPlainRecord(first['indicators']) ? first['indicators'] : null;
      const quoteList: readonly unknown[] =
        indicators && Array.isArray(indicators['quote']) ? indicators['quote'] : [];
      const firstQuoteCandidate: unknown = quoteList[0];
      const firstQuote = isPlainRecord(firstQuoteCandidate) ? firstQuoteCandidate : null;
      const rawCloses: readonly unknown[] =
        firstQuote && Array.isArray(firstQuote['close']) ? firstQuote['close'] : [];
      const closes = rawCloses.filter(
        (item): item is number => typeof item === 'number' && Number.isFinite(item) && item > 0,
      );
      const fallbackPrev = Number(meta['chartPreviousClose'] ?? meta['previousClose']);
      const priorClose = closes.length >= 2 ? closes[closes.length - 2] : undefined;
      const previousValue =
        priorClose !== undefined && Number.isFinite(priorClose)
          ? priorClose
          : Number.isFinite(fallbackPrev) && fallbackPrev > 0
            ? fallbackPrev
            : null;
      const marketTime = Number(meta['regularMarketTime']);
      const observedAt = Number.isFinite(marketTime) && marketTime > 0
        ? new Date(marketTime * 1000).toISOString()
        : null;
      const fetchedAt = new Date(nowMs).toISOString();
      const session = String(meta['marketState'] ?? 'UNKNOWN').toUpperCase();
      const { quality, ageMs } = gradeQuote(observedAt, session, nowMs);
      const venueRaw = meta['fullExchangeName'] ?? meta['exchangeName'];

      return {
        evidenceId: `${instrument.metricId}:${fnv1aHex({ value, observedAt })}`,
        metricId: instrument.metricId,
        instrumentId: instrument.instrumentId,
        value,
        previousValue,
        changePct:
          previousValue !== null && previousValue > 0
            ? ((value - previousValue) / previousValue) * 100
            : null,
        unit: instrument.unit,
        valueKind: instrument.valueKind,
        source: 'Yahoo chart',
        observedAt,
        fetchedAt,
        session,
        quality,
        delayedByMs: ageMs,
        venue: typeof venueRaw === 'string' && venueRaw ? venueRaw : null,
      };
    } catch (error) {
      lastError = error instanceof Error ? error.message.slice(0, 80) : 'fetch_failed';
    } finally {
      clearTimeout(timer);
    }
  }
  return { instrumentId: instrument.instrumentId, error: lastError };
}

async function readSnapshotFromKv(env: Partial<WorkerEnv>, key: string): Promise<Record<string, unknown> | null> {
  const raw = await env.AIO_QUOTES_KV?.get(key, 'json');
  return isPlainRecord(raw) ? raw : null;
}

async function writeHeartbeatIfDue(
  env: Partial<WorkerEnv>,
  payload: Record<string, unknown>,
  nowMs: number,
): Promise<void> {
  const kv = env.AIO_QUOTES_KV;
  if (!kv) return;
  const previous = await readSnapshotFromKv(env, 'quotes:heartbeat');
  const prevWrittenAt = typeof previous?.['writtenAt'] === 'string' ? Date.parse(previous['writtenAt']) : NaN;
  const statusChanged = previous?.['status'] !== payload['status'];
  const due = !Number.isFinite(prevWrittenAt) || nowMs - prevWrittenAt >= HEARTBEAT_WRITE_INTERVAL_MS;
  if (!statusChanged && !due) return;
  await kv.put(
    'quotes:heartbeat',
    JSON.stringify({ ...payload, writtenAt: new Date(nowMs).toISOString() }),
    { expirationTtl: KV_TTL_SECONDS },
  );
}

/** Fetches Tier-0 Yahoo quotes and publishes to KV only when fresh coverage meets the fail-closed floor. */
export async function publishFastQuotes(
  env: Partial<WorkerEnv>,
  nowMs = Date.now(),
  timeoutMs = QUOTE_FETCH_TIMEOUT_MS,
): Promise<PublishQuotesResult> {
  const attemptedAt = new Date(nowMs).toISOString();
  const results = await Promise.all(
    TIER_0_INSTRUMENTS.map((instrument) => fetchYahooQuote(instrument, nowMs, timeoutMs)),
  );
  const fresh: FastQuoteRow[] = [];
  const failed: QuoteFetchError[] = [];
  for (const result of results) {
    if (isQuoteFetchError(result)) failed.push(result);
    else fresh.push(result);
  }

  const previousSnapshot =
    failed.length > 0 && fresh.length >= FAST_QUOTE_FRESH_FLOOR
      ? await readSnapshotFromKv(env, 'quotes:current')
      : null;
  const previousQuotes = Array.isArray(previousSnapshot?.['quotes'])
    ? (previousSnapshot['quotes'] as unknown[])
    : [];

  const carried: FastQuoteRow[] = [];
  for (const failure of failed) {
    const prior = previousQuotes.find(
      (entry): entry is FastQuoteRow =>
        isPlainRecord(entry) &&
        entry['instrumentId'] === failure.instrumentId &&
        typeof entry['value'] === 'number' &&
        Number.isFinite(entry['value']) &&
        entry['value'] > 0,
    );
    if (!prior) continue;
    const { quality, ageMs } = gradeQuote(prior.observedAt, prior.session, nowMs);
    carried.push({ ...prior, quality, delayedByMs: ageMs });
  }

  const quotes = [...fresh, ...carried];
  const uniqueIds = new Set(quotes.map((quote) => quote.instrumentId));
  const complete =
    fresh.length >= FAST_QUOTE_FRESH_FLOOR && uniqueIds.size === TIER_0_INSTRUMENTS.length;
  const revision = `fast-quotes:${fnv1aHex(
    quotes.map((q) => [q.instrumentId, q.value, q.observedAt, q.previousValue, q.session, q.quality]),
  )}`;

  const snapshot: FastQuoteSnapshot = {
    schemaVersion: 'fast-quotes-v2',
    status: complete ? 'published' : 'failed',
    revision,
    generatedAt: complete ? attemptedAt : null,
    attemptedAt,
    source: 'cloudflare-cron:yahoo-chart',
    coverage: {
      required: TIER_0_INSTRUMENTS.length,
      observed: uniqueIds.size,
      freshObserved: fresh.length,
      freshFloor: FAST_QUOTE_FRESH_FLOOR,
    },
    retainedInstruments: carried.map((quote) => quote.instrumentId),
    errors: failed.map((item) => `${item.instrumentId}:${item.error}`),
    quotes,
  };

  const kv = env.AIO_QUOTES_KV;
  if (!complete || !kv) {
    await writeHeartbeatIfDue(
      env,
      {
        schemaVersion: 'fast-quotes-heartbeat.v2',
        checkedAt: attemptedAt,
        status: kv ? 'failed' : 'operator_required',
        coverage: snapshot.coverage,
        errors: snapshot.errors,
      },
      nowMs,
    );
    return { ok: false, published: false, snapshotWritten: false, snapshot };
  }

  const current = previousSnapshot ?? (await readSnapshotFromKv(env, 'quotes:current'));
  const snapshotWritten = current?.['revision'] !== snapshot.revision;
  if (snapshotWritten) {
    await kv.put('quotes:current', JSON.stringify(snapshot), { expirationTtl: KV_TTL_SECONDS });
  }
  await writeHeartbeatIfDue(
    env,
    {
      schemaVersion: 'fast-quotes-heartbeat.v2',
      checkedAt: attemptedAt,
      publishedAt: snapshotWritten
        ? attemptedAt
        : typeof current?.['generatedAt'] === 'string'
          ? current['generatedAt']
          : null,
      status: 'published',
      revision: snapshot.revision,
      coverage: snapshot.coverage,
    },
    nowMs,
  );
  return { ok: true, published: true, snapshotWritten, snapshot };
}
