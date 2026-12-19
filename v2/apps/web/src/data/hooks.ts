import { useCallback, useEffect, useState } from 'react';
import type {
  ColumnarHistory,
  DailyBrief,
  FreshnessStatus,
  IsoDay,
  LibrarySnapshot,
  ScreenerSnapshot,
  StockDossier,
  ThemesSnapshot,
} from '@aio/contracts';
import {
  clearSnapshotCache,
  loadBootstrap,
  loadBrief,
  loadHistory,
  loadLibrary,
  loadMasterShard,
  loadScreenerCore,
  loadScreenerPrev,
  loadStockDossier,
  loadThemes,
  SnapshotLoadError,
  type BootstrapSnapshot,
  type MasterShard,
} from './snapshot-client';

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
    setState((prev) => ({ ...prev, status: 'loading', error: null }));

    loader(controller.signal)
      .then((data) => {
        if (controller.signal.aborted) return;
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
      freshness: brief.freshness,
      partialNote: brief.marketRegime.counts.unknown > 0 ? `시장 판정 ${brief.marketRegime.counts.unknown}개 축 자료 부족` : undefined,
    }),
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
}

export function useScreenerData(snapshotId: string | null): DataResource<ScreenerPair> {
  return useAsyncSnapshot(
    snapshotId ? `screener:${snapshotId}` : null,
    async (signal) => {
      const [core, prev] = await Promise.all([
        loadScreenerCore(snapshotId as string, signal),
        loadScreenerPrev(snapshotId as string, signal),
      ]);
      return { core, prev };
    },
    (pair) => ({
      asOf: pair.core.asOf,
      freshness: pair.core.freshness,
      partialNote: pair.prev ? undefined : '직전 세션 스냅샷이 없어 신규/이탈 비교는 보류됩니다.',
    }),
  );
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
      partialNote: !dossier.financials.scaleVerified ? '공시 배율·통화 검증 주의 항목이 있습니다.' : undefined,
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
