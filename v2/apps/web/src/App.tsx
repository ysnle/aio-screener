import { Component, Suspense, lazy, useEffect, useState, type ErrorInfo, type ReactNode } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import {
  useBootstrapData,
  useBriefData,
  useHistoryData,
  useLibraryData,
  useScreenerData,
  useSharedAiConnection,
  useSnapshotFreshnessWatcher,
  useThemesData,
  type DataResource,
} from '@/data/hooks';
import { atReadTime } from '@aio/domain';
import { AppShell } from '@/components/AppShell';
import { CommandPalette } from '@/components/CommandPalette';
import { AiDrawer, type AiOpenRequest } from '@/components/AiDrawer';
import { TodayPage } from '@/pages/TodayPage';
import { applyDocumentPreferences, useVaultStore } from '@/store/vault';

const MarketPage = lazy(() => import('@/pages/MarketPage').then((m) => ({ default: m.MarketPage })));
const ScreenerPage = lazy(() => import('@/pages/ScreenerPage').then((m) => ({ default: m.ScreenerPage })));
const StockPage = lazy(() => import('@/pages/StockPage').then((m) => ({ default: m.StockPage })));
const PortfolioPage = lazy(() => import('@/pages/PortfolioPage').then((m) => ({ default: m.PortfolioPage })));
const LibraryPage = lazy(() => import('@/pages/LibraryPage').then((m) => ({ default: m.LibraryPage })));

function RouteFallback() {
  return (
    <div className="mx-auto max-w-[1440px] p-5">
      <div className="aio-skeleton h-8 w-48" />
      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="aio-skeleton h-48" />
        <div className="aio-skeleton h-48" />
      </div>
    </div>
  );
}

interface ErrorBoundaryState {
  readonly hasError: boolean;
  readonly message: string;
}

class AppErrorBoundary extends Component<{ readonly children: ReactNode }, ErrorBoundaryState> {
  override state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message };
  }

  override componentDidCatch(_error: Error, _info: ErrorInfo): void {
    // Error is rendered in the fallback UI below.
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-dvh items-center justify-center bg-[var(--bg-canvas)] p-6">
          <div className="aio-card max-w-[460px] space-y-3 p-6 text-center">
            <h1 className="m-0 text-[18px] font-bold text-[var(--text-primary)]">화면 표시 중 오류가 발생했습니다</h1>
            <p className="m-0 text-[13px] text-[var(--text-secondary)]">
              {this.state.message || '페이지를 새로고침해 주세요.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="h-9 cursor-pointer rounded-[var(--radius-control)] border-0 bg-[var(--accent)] px-4 text-[13px] font-semibold text-[var(--accent-ink)]"
            >
              새로고침
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function mergeBootstrapError<T>(
  boot: DataResource<unknown>,
  resource: DataResource<T>,
): DataResource<T> {
  if (boot.status === 'error') {
    return {
      status: 'error',
      data: null,
      error: boot.error,
      asOf: null,
      retry: boot.retry,
    };
  }
  return resource;
}

function WorkspaceRouter() {
  const bootstrap = useBootstrapData();
  const snapshotId = bootstrap.data?.pointer.snapshotId ?? null;

  const { pathname, search } = useLocation();
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => { if (!document.hidden) setNow(Date.now()); };
    const timer = window.setInterval(tick, 60_000);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, []);

  const market = pathname === '/market';
  const briefRaw = useBriefData(snapshotId);
  const historyRaw = useHistoryData(market || pathname === '/portfolio' || pathname === '/screener' ? snapshotId : null);
  const screenerRaw = useScreenerData(snapshotId);
  const themesRaw = useThemesData(market ? snapshotId : null);
  const libraryRaw = useLibraryData(paletteOpen || pathname === '/library' ? snapshotId : null);

  const briefResource = mergeBootstrapError(bootstrap, briefRaw);
  const historyResource = mergeBootstrapError(bootstrap, historyRaw);
  const screenerResource = mergeBootstrapError(bootstrap, screenerRaw);
  const themesResource = mergeBootstrapError(bootstrap, themesRaw);
  const libraryResource = mergeBootstrapError(bootstrap, libraryRaw);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiRequest, setAiRequest] = useState<AiOpenRequest | null>(null);
  const aiConnection = useSharedAiConnection(aiOpen);
  const snapshotUpdater = useSnapshotFreshnessWatcher(snapshotId, bootstrap.retry);

  const openAiWithContext = (section?: string, prompt?: string) => {
    setAiRequest({ section, prompt, nonce: Date.now() });
    setAiOpen(true);
  };

  const theme = useVaultStore((s) => s.theme);
  const dirPalette = useVaultStore((s) => s.dirPalette);

  useEffect(() => {
    applyDocumentPreferences(theme, dirPalette);
  }, [theme, dirPalette]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const usePrices = ['/screener', '/portfolio', '/stock'].includes('/' + pathname.split('/')[1]);
  const selected = pathname.startsWith('/stock/') ? pathname.split('/')[2]?.toUpperCase() : null;
  const row = selected ? screenerResource.data?.core.rows.find(r => r.symbol === selected) : null;
  const kr = row?.market === 'KR' || (pathname === '/screener' && new URLSearchParams(search).get('market') === 'KR');
  const core = screenerResource.data?.core;
  const brief = briefResource.data;
  const resource = usePrices ? screenerResource : briefResource;
  const observedKrAsOf = (() => {
    if (!core) return null;
    let latest: typeof core.asOf | null = null;
    for (const r of core.rows) {
      if (r.market === 'KR' && (!latest || r.asOf > latest)) latest = r.asOf;
    }
    return latest;
  })();
  const asOf = selected
    ? row?.asOf ?? null
    : kr
      ? observedKrAsOf ?? bootstrap.data?.pointer.krSession ?? null
      : resource.asOf;
  const hasError = resource.status === 'error';
  const source = kr
    ? (observedKrAsOf ? 'fresh' : 'missing')
    : usePrices
      ? core?.freshness
      : brief?.freshness;
  const freshness = hasError ? 'missing' : resource.status === 'loading' ? 'reference'
    : source && asOf ? atReadTime(source, asOf, now, kr ? 'KR' : 'US') : 'missing';

  return (
    <>
      <AppShell
        asOf={asOf}
        freshness={freshness}
        hasError={hasError}
        pendingUpdate={Boolean(snapshotUpdater.pendingSnapshotId)}
        onApplyUpdate={snapshotUpdater.applyUpdate}
        screenerRows={screenerResource.data?.core.rows ?? []}
        onOpenSearch={() => setPaletteOpen(true)}
        onOpenAi={() => { setAiRequest(null); setAiOpen(true); }}
      >
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<Navigate to="/today" replace />} />
            <Route
              path="/today"
              element={
                <TodayPage
                  briefResource={briefResource}
                  screenerResource={screenerResource}
                  onAskAi={openAiWithContext}
                />
              }
            />
            <Route
              path="/market"
              element={
                <MarketPage
                  briefResource={briefResource}
                  historyResource={historyResource}
                  themesResource={themesResource}
                  onAskAi={openAiWithContext}
                />
              }
            />
            <Route
              path="/screener"
              element={
                <ScreenerPage
                  krSession={bootstrap.data?.pointer.krSession ?? null}
                  screenerResource={screenerResource}
                  historyResource={historyResource}
                  briefResource={briefResource}
                  onAskAi={openAiWithContext}
                />
              }
            />
            <Route
              path="/stock"
              element={<StockPage key={pathname} manifest={bootstrap.data?.manifest ?? null} screenerResource={screenerResource} onAskAi={openAiWithContext} />}
            />
            <Route
              path="/stock/:symbol"
              element={<StockPage key={pathname} manifest={bootstrap.data?.manifest ?? null} screenerResource={screenerResource} onAskAi={openAiWithContext} />}
            />
            <Route
              path="/portfolio"
              element={
                <PortfolioPage now={now}
                  screenerResource={screenerResource}
                  briefResource={briefResource}
                  historyResource={historyResource}
                />
              }
            />
            <Route
              path="/library"
              element={
                <LibraryPage
                  snapshotId={snapshotId}
                  libraryResource={libraryResource}
                  spxClose={brief?.indexCards.find((c) => c.symbol === '^GSPC')?.close ?? null}
                  onAskAi={openAiWithContext}
                />
              }
            />
            <Route path="*" element={<Navigate to="/today" replace />} />
          </Routes>
        </Suspense>
      </AppShell>

      <CommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        stocks={screenerResource.data?.core.rows ?? []}
        library={libraryResource.data}
      />

      <AiDrawer
        key={snapshotId ?? 'boot'}
        stocks={screenerResource.data?.core.rows ?? []}
        transport={aiConnection.transport}
        health={aiConnection.health}
        open={aiOpen}
        onClose={() => { setAiRequest(null); setAiOpen(false); }}
        brief={briefResource.data}
        request={aiRequest}
      />
    </>
  );
}

export function App() {
  return (
    <AppErrorBoundary>
      <HashRouter>
        <WorkspaceRouter />
      </HashRouter>
    </AppErrorBoundary>
  );
}
