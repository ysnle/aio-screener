import { Component, Suspense, lazy, useEffect, useState, type ErrorInfo, type ReactNode } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import {
  useBootstrapData,
  useBriefData,
  useHistoryData,
  useLibraryData,
  useScreenerData,
  useThemesData,
  type DataResource,
} from '@/data/hooks';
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

  const briefRaw = useBriefData(snapshotId);
  const historyRaw = useHistoryData(snapshotId);
  const screenerRaw = useScreenerData(snapshotId);
  const themesRaw = useThemesData(snapshotId);
  const libraryRaw = useLibraryData(snapshotId);

  const briefResource = mergeBootstrapError(bootstrap, briefRaw);
  const historyResource = mergeBootstrapError(bootstrap, historyRaw);
  const screenerResource = mergeBootstrapError(bootstrap, screenerRaw);
  const themesResource = mergeBootstrapError(bootstrap, themesRaw);
  const libraryResource = mergeBootstrapError(bootstrap, libraryRaw);

  const [paletteOpen, setPaletteOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiRequest, setAiRequest] = useState<AiOpenRequest | null>(null);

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

  const asOf =
    bootstrap.data?.pointer.usSession ??
    briefResource.data?.session ??
    bootstrap.data?.pointer.krSession ??
    null;

  const hasBriefError = bootstrap.status === 'error' || briefResource.status === 'error';
  const freshness = hasBriefError
    ? 'missing'
    : briefResource.data?.freshness ?? (bootstrap.status === 'loading' ? 'reference' : 'fresh');

  return (
    <>
      <AppShell
        asOf={asOf}
        freshness={freshness}
        hasError={hasBriefError}
        screenerRows={screenerResource.data?.core.rows ?? []}
        onOpenSearch={() => setPaletteOpen(true)}
        onOpenAi={() => setAiOpen(true)}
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
              element={<ScreenerPage screenerResource={screenerResource} onAskAi={openAiWithContext} />}
            />
            <Route
              path="/stock"
              element={
                <StockPage
                  snapshotId={snapshotId}
                  screenerResource={screenerResource}
                  onAskAi={openAiWithContext}
                />
              }
            />
            <Route
              path="/stock/:symbol"
              element={
                <StockPage
                  snapshotId={snapshotId}
                  screenerResource={screenerResource}
                  onAskAi={openAiWithContext}
                />
              }
            />
            <Route
              path="/portfolio"
              element={
                <PortfolioPage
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
        open={aiOpen}
        onClose={() => setAiOpen(false)}
        brief={briefResource.data}
        asOf={asOf}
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
