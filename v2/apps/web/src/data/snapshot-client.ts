import { z } from 'zod';
import {
  ColumnarHistorySchema,
  DailyBriefSchema,
  LatestPointerSchema,
  LibrarySnapshotSchema,
  NewsArchiveSnapshotSchema,
  ScreenerSnapshotSchema,
  SnapshotManifestSchema,
  StockDossierSchema,
  ThemesSnapshotSchema,
  type ColumnarHistory,
  type DailyBrief,
  type LatestPointer,
  type LibrarySnapshot,
  type NewsArchiveSnapshot,
  type ScreenerSnapshot,
  type SnapshotManifest,
  type StockDossier,
  type ThemesSnapshot,
} from '@aio/contracts';

const DATA_BASE_URL = (import.meta.env.VITE_DATA_BASE_URL as string | undefined)?.replace(/\/+$/, '') || './data';

export type SnapshotErrorKind = 'network' | 'schema' | 'missing' | 'aborted';

export class SnapshotLoadError extends Error {
  readonly kind: SnapshotErrorKind;
  readonly path: string;
  readonly statusCode?: number;

  constructor(kind: SnapshotErrorKind, path: string, message: string, statusCode?: number) {
    super(message);
    this.name = 'SnapshotLoadError';
    this.kind = kind;
    this.path = path;
    this.statusCode = statusCode;
  }
}

export const MasterHoldingRowSchema = z
  .object({
    rank: z.number().int().positive().optional(),
    symbol: z.string().optional(),
    ticker: z.string().optional(),
    name: z.string().optional(),
    issuer: z.string().optional(),
    cusip: z.string().optional(),
    shares: z.number().finite().nullable().optional(),
    valueUsd: z.number().finite().nullable().optional(),
    value: z.number().finite().nullable().optional(),
    weightPct: z.number().finite().nullable().optional(),
    weight: z.number().finite().nullable().optional(),
    changePct: z.number().finite().nullable().optional(),
    deltaPct: z.number().finite().nullable().optional(),
    status: z.string().optional(),
    activity: z.string().optional(),
    action: z.string().optional(),
    putCall: z.enum(['Call', 'Put']).optional(),
    shareType: z.string().optional(),
  })
  .passthrough();

export const MasterShardSchema = z
  .object({
    id: z.string().optional(),
    managerId: z.string().optional(),
    name: z.string().optional(),
    firm: z.string().optional(),
    cik: z.string().nullable().optional(),
    profileType: z.string().optional(),
    latestFilingDate: z.string().nullable().optional(),
    reportDate: z.string().nullable().optional(),
    totalValueUsd: z.number().finite().nullable().optional(),
    holdingCount: z.number().int().nonnegative().optional(),
    holdings: z.array(MasterHoldingRowSchema).default([]),
    topHoldings: z.array(MasterHoldingRowSchema).default([]),
  })
  .passthrough();
export type MasterShard = z.infer<typeof MasterShardSchema>;

const cache = new Map<string, unknown>();
const inFlight = new Map<string, Promise<unknown>>();
let cacheEpoch = 0;

function resolveUrl(relPath: string): string {
  const clean = relPath.replace(/^\/+/, '');
  return `${DATA_BASE_URL}/${clean}`;
}

function raceWithAbort<T>(promise: Promise<T>, signal: AbortSignal | undefined, relPath: string): Promise<T> {
  if (!signal) return promise;
  if (signal.aborted) {
    return Promise.reject(new SnapshotLoadError('aborted', relPath, '요청이 취소되었습니다.'));
  }
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => {
      reject(new SnapshotLoadError('aborted', relPath, '요청이 취소되었습니다.'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
    promise.then(
      (val) => {
        signal.removeEventListener('abort', onAbort);
        resolve(val);
      },
      (err) => {
        signal.removeEventListener('abort', onAbort);
        reject(err);
      },
    );
  });
}

async function fetchValidatedJson<T>(
  cacheKey: string,
  relPath: string,
  schema: z.ZodType<T, unknown>,
  options: { readonly signal?: AbortSignal; readonly allowMissing?: boolean; readonly bypassCache?: boolean } = {},
): Promise<T | null> {
  if (!options.bypassCache && cache.has(cacheKey)) {
    return cache.get(cacheKey) as T;
  }

  const existing = inFlight.get(cacheKey);
  if (existing) {
    return raceWithAbort(existing as Promise<T | null>, options.signal, relPath);
  }

  const startEpoch = cacheEpoch;
  const run = async (): Promise<T | null> => {
    const url = resolveUrl(relPath);
    let response: Response;
    try {
      response = await fetch(url, {
        ...(options.bypassCache ? { cache: 'no-cache' as const } : {}),
        headers: { Accept: 'application/json' },
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new SnapshotLoadError('aborted', relPath, '요청이 취소되었습니다.');
      }
      throw new SnapshotLoadError(
        'network',
        relPath,
        err instanceof Error ? err.message : '네트워크 연결을 확인해 주세요.',
      );
    }

    if (response.status === 404) {
      if (options.allowMissing) return null;
      throw new SnapshotLoadError('missing', relPath, '요청한 데이터 파일이 아직 준비되지 않았습니다.', 404);
    }
    if (!response.ok) {
      throw new SnapshotLoadError(
        'network',
        relPath,
        `데이터를 불러오지 못했습니다 (HTTP ${response.status}).`,
        response.status,
      );
    }

    const contentType = (response.headers.get('content-type') ?? '').toLowerCase();
    if (contentType.includes('text/html')) {
      // SPA host fallback returned index.html with HTTP 200 instead of 404.
      if (options.allowMissing) return null;
      throw new SnapshotLoadError('missing', relPath, '요청한 데이터 파일이 아직 준비되지 않았습니다.', 404);
    }

    let rawText: string;
    try {
      rawText = await response.text();
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new SnapshotLoadError('aborted', relPath, '요청이 취소되었습니다.');
      }
      throw new SnapshotLoadError('network', relPath, '응답 데이터를 읽는 중 오류가 발생했습니다.');
    }

    const trimmed = rawText.trimStart();
    if (trimmed.startsWith('<')) {
      if (options.allowMissing) return null;
      throw new SnapshotLoadError('missing', relPath, '요청한 데이터 파일이 아직 준비되지 않았습니다.', 404);
    }

    let raw: unknown;
    try {
      raw = JSON.parse(rawText);
    } catch {
      throw new SnapshotLoadError('schema', relPath, '데이터 형식을 해석할 수 없습니다. 잠시 후 다시 시도해 주세요.');
    }

    const parsed = schema.safeParse(raw);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0];
      const where = firstIssue ? `${firstIssue.path.join('.')}: ${firstIssue.message}` : 'unknown issue';
      console.error(`[AIO] Schema validation failed for ${relPath}: ${where}`);
      throw new SnapshotLoadError('schema', relPath, '데이터 형식이 최신 규격과 맞지 않습니다. 새로고침 후 다시 시도해 주세요.');
    }

    if (!options.bypassCache && startEpoch === cacheEpoch) {
      cache.set(cacheKey, parsed.data);
    }
    return parsed.data;
  };

  const promise = run().finally(() => {
    if (inFlight.get(cacheKey) === promise) {
      inFlight.delete(cacheKey);
    }
  });
  inFlight.set(cacheKey, promise);
  return raceWithAbort(promise, options.signal, relPath);
}

export function clearSnapshotCache(key?: string): void {
  if (key) {
    cache.delete(key);
    inFlight.delete(key);
    return;
  }
  cacheEpoch += 1;
  cache.clear();
  inFlight.clear();
}

export async function loadLatestPointer(signal?: AbortSignal): Promise<LatestPointer> {
  const res = await fetchValidatedJson('latest', 'latest.json', LatestPointerSchema, { signal, bypassCache: true });
  if (!res) throw new SnapshotLoadError('missing', 'latest.json', 'latest.json 포인터가 없습니다.');
  return res;
}

export async function loadManifest(pointer: LatestPointer, signal?: AbortSignal): Promise<SnapshotManifest> {
  const path = pointer.manifestPath;
  if (!/^[\w-]+$/.test(pointer.snapshotId) || path !== 'snapshots/' + pointer.snapshotId + '/manifest.json') {
    throw new SnapshotLoadError('schema', 'latest.json', '스냅샷 경로를 확인할 수 없습니다.');
  }
  const res = await fetchValidatedJson(`manifest:${pointer.snapshotId}`, path, SnapshotManifestSchema, { signal });
  if (!res) throw new SnapshotLoadError('missing', path, '매니페스트 파일이 없습니다.');
  return res;
}

export interface BootstrapSnapshot {
  readonly pointer: LatestPointer;
  readonly manifest: SnapshotManifest;
}

export async function loadBootstrap(signal?: AbortSignal): Promise<BootstrapSnapshot> {
  const pointer = await loadLatestPointer(signal);
  const manifest = await loadManifest(pointer, signal);
  if (manifest.snapshotId !== pointer.snapshotId || manifest.usSession !== pointer.usSession ||
      manifest.krSession !== pointer.krSession || manifest.publishedAt !== pointer.publishedAt) {
    clearSnapshotCache();
    throw new SnapshotLoadError('schema', 'latest.json', '서로 다른 시점의 자료입니다. 다시 불러와 주세요.');
  }
  return { pointer, manifest };
}

function snapshotRelPath(snapshotId: string, relPath: string): string {
  const clean = relPath.replace(/^\/+/, '').replace(/^data\//, '');
  if (clean.startsWith('snapshots/')) return clean;
  return `snapshots/${encodeURIComponent(snapshotId)}/${clean}`;
}

export async function loadBrief(snapshotId: string, signal?: AbortSignal): Promise<DailyBrief> {
  const relPath = snapshotRelPath(snapshotId, 'brief.json');
  const res = await fetchValidatedJson(`brief:${snapshotId}`, relPath, DailyBriefSchema, { signal });
  if (!res) throw new SnapshotLoadError('missing', relPath, '브리핑 데이터가 아직 준비되지 않았습니다.');
  if (res.snapshotId !== snapshotId) throw new SnapshotLoadError('schema', relPath, '자료 시점이 일치하지 않습니다.');
  return res;
}

export async function loadNewsArchive(snapshotId: string, signal?: AbortSignal): Promise<NewsArchiveSnapshot | null> {
  const relPath = snapshotRelPath(snapshotId, 'news-archive.json');
  const res = await fetchValidatedJson(`news-archive:${snapshotId}`, relPath, NewsArchiveSnapshotSchema, {
    signal,
    allowMissing: true,
  });
  if (!res) return null;
  if (res.snapshotId !== snapshotId) return null;
  return res;
}

export async function loadHistory(snapshotId: string, signal?: AbortSignal): Promise<ColumnarHistory> {
  const relPath = snapshotRelPath(snapshotId, 'history.json');
  const res = await fetchValidatedJson(`history:${snapshotId}`, relPath, ColumnarHistorySchema, { signal });
  if (!res) throw new SnapshotLoadError('missing', relPath, '시계열 스냅샷이 없습니다.');
  return res;
}

export async function loadScreenerCore(snapshotId: string, signal?: AbortSignal): Promise<ScreenerSnapshot> {
  const relPath = snapshotRelPath(snapshotId, 'screener-core.json');
  const res = await fetchValidatedJson(`screener-core:${snapshotId}`, relPath, ScreenerSnapshotSchema, { signal });
  if (!res) throw new SnapshotLoadError('missing', relPath, '스크리너 스냅샷이 없습니다.');
  if (res.snapshotId !== snapshotId) throw new SnapshotLoadError('schema', relPath, '자료 시점이 일치하지 않습니다.');
  return res;
}

export async function loadStockLookup(snapshotId: string, signal?: AbortSignal): Promise<ScreenerSnapshot> {
  const relPath = snapshotRelPath(snapshotId, 'screener-lookup.json');
  const res = await fetchValidatedJson('lookup:' + snapshotId, relPath, ScreenerSnapshotSchema, { signal });
  if (!res || res.snapshotId !== snapshotId) throw new SnapshotLoadError('schema', relPath, '확장 종목의 자료 시점이 일치하지 않습니다.');
  return res;
}

export async function loadThemes(snapshotId: string, signal?: AbortSignal): Promise<ThemesSnapshot> {
  const relPath = snapshotRelPath(snapshotId, 'themes.json');
  const res = await fetchValidatedJson(`themes:${snapshotId}`, relPath, ThemesSnapshotSchema, { signal });
  if (!res) throw new SnapshotLoadError('missing', relPath, '테마 스냅샷이 없습니다.');
  return res;
}

export async function loadLibrary(snapshotId: string, signal?: AbortSignal): Promise<LibrarySnapshot> {
  const relPath = snapshotRelPath(snapshotId, 'library.json');
  const res = await fetchValidatedJson(`library:${snapshotId}`, relPath, LibrarySnapshotSchema, { signal });
  if (!res) throw new SnapshotLoadError('missing', relPath, '리서치 라이브러리 스냅샷이 없습니다.');
  return res;
}

export async function loadStockDossier(
  snapshotId: string,
  symbol: string,
  signal?: AbortSignal,
): Promise<StockDossier> {
  const norm = symbol.trim().toUpperCase();
  const relPath = snapshotRelPath(snapshotId, `stocks/${encodeURIComponent(norm)}.json`);
  const res = await fetchValidatedJson(`stock:${snapshotId}:${norm}`, relPath, StockDossierSchema, { signal });
  if (!res) throw new SnapshotLoadError('missing', relPath, `${norm} 종목 상세 파일이 없습니다.`);
  if (res.symbol !== norm) throw new SnapshotLoadError('schema', relPath, '종목이 일치하지 않습니다.');
  return res;
}

export async function loadMasterShard(
  snapshotId: string,
  shardPath: string,
  signal?: AbortSignal,
): Promise<MasterShard> {
  const relPath = snapshotRelPath(snapshotId, shardPath);
  const res = await fetchValidatedJson(`master:${snapshotId}:${relPath}`, relPath, MasterShardSchema, { signal });
  if (!res) throw new SnapshotLoadError('missing', relPath, '운용사 13F 샤드를 찾을 수 없습니다.');
  return res;
}
