import { atReadTime } from '@aio/domain';
import { observedPrevious } from './observed-sessions';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  createSharedAiTransport,
  probeSharedAiHealth,
  resolveSharedAiEndpoint,
  type ResolvedSharedAiEndpoint,
  type SharedAiHealth,
  type SharedTransport,
} from './shared-ai';
import type {
  ColumnarHistory,
  DailyBrief,
  FreshnessStatus,
  IsoDay,
  LibrarySnapshot,
  NewsArchiveSnapshot,
  ScreenerSnapshot,
  StockDossier,
  ThemesSnapshot,
} from '@aio/contracts';
import {
  clearSnapshotCache,
  loadBootstrap,
  loadBrief,
  loadHistory,
  loadLatestPointer,
  loadLibrary,
  loadMasterShard,
  loadNewsArchive,
  loadScreenerCore,
  loadStockDossier,
  loadStockLookup,
  loadThemes,
  SnapshotLoadError,
  type BootstrapSnapshot,
  type MasterShard,
} from './snapshot-client';
import {
  fetchMultiYearChartHistory,
  type ChartHistoryPayload,
  type ChartHistoryPreset,
} from './chart-history';

export type BoundaryState = 'loading' | 'ready' | 'partial' | 'stale' | 'error';

export interface DataResource<T> {
  readonly status: BoundaryState;
  readonly data: T | null;
  readonly error: string | null;
  readonly asOf: IsoDay | null;
  readonly partialNote?: string;
  readonly retry: () => void;
}

function useAsyncSnapshot<T>(
  key: string | null,
  loader: (signal: AbortSignal) => Promise<T>,
  metaPicker?: (data: T) => { asOf: IsoDay | null; freshness?: FreshnessStatus; partialNote?: string },
): DataResource<T> {
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{
    status: BoundaryState;
    data: T | null;
    error: string | null;
    asOf: IsoDay | null;
    partialNote?: string;
  }>({ status: 'loading', data: null, error: null, asOf: null });

  const retry = useCallback(() => {
    clearSnapshotCache();
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!key) {
      setState({ status: 'loading', data: null, error: null, asOf: null });
      return;
    }
    const controller = new AbortController();
    setState({ status: 'loading', data: null, error: null, asOf: null });

    loader(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
        setLoadedKey(key);
        const meta = metaPicker ? metaPicker(data) : { asOf: null };
        const status: BoundaryState =
          meta.freshness === 'delayed' || meta.freshness === 'missing'
            ? 'stale'
            : meta.partialNote
              ? 'partial'
              : 'ready';
        setState({
          status,
          data,
          error: null,
          asOf: meta.asOf,
          partialNote: meta.partialNote,
        });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        if (err instanceof SnapshotLoadError && err.kind === 'aborted') return;
        setLoadedKey(key);
        setState({
          status: 'error',
          data: null,
          error: err instanceof Error ? err.message : '데이터를 불러오는 중 오류가 발생했습니다.',
          asOf: null,
        });
      });

    return () => {
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, attempt]);

  if (!key || loadedKey !== key) return { status: 'loading', data: null, asOf: null, error: null, retry };
  return { ...state, retry };
}

export function useBootstrapData(): DataResource<BootstrapSnapshot> {
  return useAsyncSnapshot('bootstrap', loadBootstrap, (boot) => ({
    asOf: boot.pointer.usSession ?? boot.pointer.krSession ?? null,
  }));
}

export function useBriefData(snapshotId: string | null): DataResource<DailyBrief> {
  return useAsyncSnapshot(
    snapshotId ? `brief:${snapshotId}` : null,
    (signal) => loadBrief(snapshotId as string, signal),
    (brief) => ({
      asOf: brief.session,
      freshness: atReadTime(brief.freshness, brief.session, Date.now()),
      partialNote: brief.marketRegime.counts.unknown > 0 ? `시장 판정 ${brief.marketRegime.counts.unknown}개 축 자료 부족` : undefined,
    }),
  );
}

export function useNewsArchiveData(snapshotId: string | null): DataResource<NewsArchiveSnapshot | null> {
  return useAsyncSnapshot(
    snapshotId ? `news-archive:${snapshotId}` : null,
    (signal) => loadNewsArchive(snapshotId as string, signal),
    (archive) => ({ asOf: archive?.asOf ?? null }),
  );
}

export function useHistoryData(snapshotId: string | null): DataResource<ColumnarHistory> {
  return useAsyncSnapshot(
    snapshotId ? `history:${snapshotId}` : null,
    (signal) => loadHistory(snapshotId as string, signal),
    (history) => ({ asOf: history.asOf }),
  );
}

export interface ScreenerPair {
  readonly core: ScreenerSnapshot;
  readonly prev: ScreenerSnapshot | null;
  readonly prevKr: ScreenerSnapshot | null;
}

export function useScreenerData(snapshotId: string | null): DataResource<ScreenerPair> {
  return useAsyncSnapshot(
    snapshotId ? `screener:${snapshotId}` : null,
    async (signal) => {
      const core = await loadScreenerCore(snapshotId as string, signal);
      const now = Date.now();
      const [prev, prevKr] = await Promise.all([
        observedPrevious(core, 'US', now), observedPrevious(core, 'KR', now),
      ]);
      return { core, prev, prevKr };
    },
    (pair) => ({
      asOf: pair.core.asOf,
      freshness: atReadTime(pair.core.freshness, pair.core.asOf, Date.now()),
    }),
  );
}

export function useStockLookup(snapshotId: string | null): DataResource<ScreenerSnapshot> {
  return useAsyncSnapshot(snapshotId ? 'lookup:' + snapshotId : null,
    (signal) => loadStockLookup(snapshotId as string, signal),
    (result) => ({ asOf: result.asOf }));
}

export function useThemesData(snapshotId: string | null): DataResource<ThemesSnapshot> {
  return useAsyncSnapshot(
    snapshotId ? `themes:${snapshotId}` : null,
    (signal) => loadThemes(snapshotId as string, signal),
    (themes) => ({ asOf: themes.asOf }),
  );
}

export function useLibraryData(snapshotId: string | null): DataResource<LibrarySnapshot> {
  return useAsyncSnapshot(
    snapshotId ? `library:${snapshotId}` : null,
    (signal) => loadLibrary(snapshotId as string, signal),
    (library) => ({ asOf: library.asOf }),
  );
}

export function useStockDossier(
  snapshotId: string | null,
  symbol: string | null,
): DataResource<StockDossier> {
  return useAsyncSnapshot(
    snapshotId && symbol ? `stock:${snapshotId}:${symbol.toUpperCase()}` : null,
    (signal) => loadStockDossier(snapshotId as string, symbol as string, signal),
    (dossier) => ({
      asOf: dossier.asOf,
    }),
  );
}

export function useMasterShard(
  snapshotId: string | null,
  shardPath: string | null,
): DataResource<MasterShard> {
  return useAsyncSnapshot(
    snapshotId && shardPath ? `master:${snapshotId}:${shardPath}` : null,
    (signal) => loadMasterShard(snapshotId as string, shardPath as string, signal),
    (shard) => ({
      asOf: (shard.latestFilingDate ?? shard.reportDate ?? null) as IsoDay | null,
    }),
  );
}

const SNAPSHOT_POLL_BASE_MS = 5 * 60_000;
const SNAPSHOT_POLL_MAX_BACKOFF_MS = 30 * 60_000;
const VISIBILITY_RECHECK_MIN_GAP_MS = 3 * 60_000;

/**
 * Visibility-aware, backoff-safe snapshot pointer watcher for continuous auto-operation.
 * Detects newly published GitHub Actions snapshots without hard page reloads or hidden-tab polling.
 */
export function useSnapshotFreshnessWatcher(
  currentSnapshotId: string | null,
  onReloadBootstrap: () => void,
): { readonly pendingSnapshotId: string | null; readonly applyUpdate: () => void } {
  const [pendingSnapshotId, setPendingSnapshotId] = useState<string | null>(null);
  const lastCheckAtRef = useRef<number>(Date.now());
  const failCountRef = useRef<number>(0);

  useEffect(() => {
    setPendingSnapshotId(null);
    lastCheckAtRef.current = Date.now();
    failCountRef.current = 0;
  }, [currentSnapshotId]);

  useEffect(() => {
    if (!currentSnapshotId) return;
    let cancelled = false;
    let timer: number | undefined;

    const scheduleNext = () => {
      if (cancelled) return;
      const delay = Math.min(
        SNAPSHOT_POLL_MAX_BACKOFF_MS,
        SNAPSHOT_POLL_BASE_MS * 2 ** Math.min(failCountRef.current, 3),
      );
      timer = window.setTimeout(() => {
        void checkNow();
      }, delay);
    };

    const checkNow = async () => {
      if (cancelled) return;
      if (typeof document !== 'undefined' && document.hidden) {
        scheduleNext();
        return;
      }
      lastCheckAtRef.current = Date.now();
      try {
        const ptr = await loadLatestPointer();
        if (cancelled) return;
        failCountRef.current = 0;
        if (ptr.snapshotId && ptr.snapshotId !== currentSnapshotId) {
          setPendingSnapshotId(ptr.snapshotId);
        }
      } catch {
        failCountRef.current += 1;
      }
      scheduleNext();
    };

    const onVisibility = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        if (Date.now() - lastCheckAtRef.current >= VISIBILITY_RECHECK_MIN_GAP_MS) {
          if (timer !== undefined) window.clearTimeout(timer);
          void checkNow();
        }
      }
    };

    scheduleNext();
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [currentSnapshotId]);

  const applyUpdate = useCallback(() => {
    setPendingSnapshotId(null);
    onReloadBootstrap();
  }, [onReloadBootstrap]);

  return { pendingSnapshotId, applyUpdate };
}

/**
 * Resolves the allowlisted shared AI Worker transport (production Pages origin or explicit env)
 * and probes non-billable `/health` lazily when the AI drawer is opened.
 */
export function useSharedAiConnection(drawerOpen: boolean): {
  readonly resolving: boolean;
  readonly transport: SharedTransport | undefined;
  readonly health: SharedAiHealth | null;
} {
  const [resolving, setResolving] = useState(true);
  const [endpoint, setEndpoint] = useState<ResolvedSharedAiEndpoint | null>(null);
  const [transport, setTransport] = useState<SharedTransport | undefined>(undefined);
  const [health, setHealth] = useState<SharedAiHealth | null>(null);

  useEffect(() => {
    let active = true;
    void resolveSharedAiEndpoint().then((resolved) => {
      if (!active) return;
      setResolving(false);
      if (!resolved) return;
      setEndpoint(resolved);
      setTransport(() => createSharedAiTransport(resolved.workerUrl));
    }).catch(() => { if (active) setResolving(false); });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!drawerOpen || !endpoint) return;
    let active = true;
    void probeSharedAiHealth(endpoint.healthUrl).then((res) => {
      if (active) setHealth(res);
    });
    return () => {
      active = false;
    };
  }, [drawerOpen, endpoint]);

  return { transport, health, resolving };
}

export interface ChartHistoryResource {
  readonly status: 'idle' | 'loading' | 'ready' | 'unavailable';
  readonly data: ChartHistoryPayload | null;
  readonly retry: () => void;
}

/**
 * Lazily fetches multi-year real OHLCV history via allowlisted `aio-proxy` (Yahoo Finance chart API).
 * Returns `unavailable` cleanly in offline/local environments without proxy so UI falls back to snapshot bars.
 */
export function useChartHistory(
  symbol: string | null,
  preset: ChartHistoryPreset,
  enabled = true,
): ChartHistoryResource {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{
    readonly key: string | null;
    readonly status: ChartHistoryResource['status'];
    readonly data: ChartHistoryPayload | null;
  }>({ key: null, status: 'idle', data: null });

  const normalized = symbol ? symbol.trim().toUpperCase() : null;
  const reqKey = enabled && normalized ? `${normalized}:${preset}:${attempt}` : null;

  const retry = useCallback(() => {
    setAttempt((n) => n + 1);
  }, []);

  useEffect(() => {
    if (!reqKey || !normalized) {
      setState({ key: null, status: 'idle', data: null });
      return;
    }
    const controller = new AbortController();
    setState({ key: reqKey, status: 'loading', data: null });

    void fetchMultiYearChartHistory(normalized, preset, { signal: controller.signal }).then((payload) => {
      if (controller.signal.aborted) return;
      if (payload && payload.bars.length > 0) {
        setState({ key: reqKey, status: 'ready', data: payload });
      } else {
        setState({ key: reqKey, status: 'unavailable', data: null });
      }
    });

    return () => {
      controller.abort();
    };
  }, [normalized, preset, reqKey]);

  if (!reqKey) return { status: 'idle', data: null, retry };
  if (state.key !== reqKey) return { status: 'loading', data: null, retry };
  return { status: state.status, data: state.data, retry };
}
