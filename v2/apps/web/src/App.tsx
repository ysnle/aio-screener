import { Component, Suspense, lazy, useLayoutEffect, useEffect, useMemo, useState, type ErrorInfo, type ReactNode } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation, useNavigationType } from 'react-router-dom';
import {
  useBootstrapData,
  useBriefData,
  useHistoryData,
  useLibraryData,
  useNewsArchiveData,
  useScreenerData,
  useStockLookup,
  useSharedAiConnection,
  useSnapshotFreshnessWatcher,
  useThemesData,
  type DataResource,
} from '@/data/hooks';
import { currentBrief } from '@aio/domain';
import { quoteStatus } from '@/lib/quote-status';
import { AppShell } from '@/components/AppShell';
import type { AiOpenRequest } from '@/components/AiDrawer';
import { SelectionAiPopover } from '@/components/SelectionAiPopover';
import type { ChartAiContextPayload } from '@/components/charts/chart-workbench-types';
import { TodayPage } from '@/pages/TodayPage';
import { applyDocumentPreferences, useVaultStore } from '@/store/vault';

const CommandPalette = lazy(() => import('@/components/CommandPalette').then((m) => ({ default: m.CommandPalette })));
const AiDrawer = lazy(() => import('@/components/AiDrawer').then((m) => ({ default: m.AiDrawer })));
const ScrapsDrawer = lazy(() => import('@/components/ScrapsDrawer').then((m) => ({ default: m.ScrapsDrawer })));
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
  const navigation = useNavigationType();
  useLayoutEffect(() => {
    // Let history restore Back/Forward positions. Filters only replace the query.
    if (navigation === 'PUSH') {
      window.scrollTo({ top: 0, behavior: 'instant' });
      document.querySelector('main')?.focus({ preventScroll: true });
    }
  }, [pathname, navigation]);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [libraryLoadedOnce, setLibraryLoadedOnce] = useState(false);
  useEffect(() => {
    if (paletteOpen || pathname === '/library') setLibraryLoadedOnce(true);
  }, [paletteOpen, pathname]);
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
  const onToday = pathname === '/' || pathname === '/today';
  const [scrapsOpen, setScrapsOpen] = useState(false);
  const [creditBlocked, setCreditBlocked] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const briefRaw = useBriefData(snapshotId);
  const newsArchiveRaw = useNewsArchiveData(onToday || aiOpen ? snapshotId : null);
  const historyRaw = useHistoryData(market || pathname === '/portfolio' || pathname === '/screener' ? snapshotId : null);
  const screenerRaw = useScreenerData(snapshotId);
  const themesRaw = useThemesData(market || aiOpen ? snapshotId : null);
  const libraryRaw = useLibraryData(libraryLoadedOnce || paletteOpen || pathname === '/library' ? snapshotId : null);

  // A cached close can outlive an event. Wake at the earliest deadline as well
  // as on the normal clock and visibility ticks, without fetching a new snapshot.
  const liveBrief = briefRaw.data && currentBrief(briefRaw.data, Date.now());
  const deadline = Math.min(...Object.values(liveBrief?.screenReadings ?? {}).map(item => item.validUntil ?? Infinity));
  useEffect(() => {
    if (!Number.isFinite(deadline)) return;
    const timer = window.setTimeout(() => setNow(Date.now()), Math.min(2_147_483_647, Math.max(0, deadline - Date.now())));
    return () => window.clearTimeout(timer);
  }, [deadline]);
  const briefResource = mergeBootstrapError(bootstrap, { ...briefRaw, data: liveBrief });
  const newsArchiveResource = mergeBootstrapError(bootstrap, newsArchiveRaw);
  const historyResource = mergeBootstrapError(bootstrap, historyRaw);
  const screenerResource = mergeBootstrapError(bootstrap, screenerRaw);
  // Search and company pages can inspect the wider universe without mixing it into core ranks.
  const hasLookup = !!bootstrap.data?.manifest.files['screener-lookup.json'];
  const wantLookup = hasLookup && (pathname.startsWith('/stock') || pathname === '/portfolio' || paletteOpen || aiOpen);
  const lookup = useStockLookup(wantLookup ? snapshotId : null);
  const combined = useMemo(() => {
    const main = screenerResource.data?.core;
    const extra = lookup.data;
    return main && extra?.snapshotId === main.snapshotId ? [...main.rows, ...extra.rows] : main?.rows ?? [];
  }, [screenerResource.data?.core, lookup.data]);
  const companyResource = screenerResource.data ? {
    ...screenerResource, data: { ...screenerResource.data, core: { ...screenerResource.data.core, rows: combined } },
  } : screenerResource;
  const themesResource = mergeBootstrapError(bootstrap, themesRaw);
  const libraryResource = mergeBootstrapError(bootstrap, libraryRaw);
  const [aiRequest, setAiRequest] = useState<AiOpenRequest | null>(null);
  const aiConnection = useSharedAiConnection(aiOpen);
  const snapshotUpdater = useSnapshotFreshnessWatcher(snapshotId, bootstrap.retry);

  const openAiWithContext = (section?: string, prompt?: string, extra?: ChartAiContextPayload) => {
    setAiRequest({
      section,
      prompt,
      extraFacts: extra?.extraFacts,
      extraContext: extra?.extraContext,
      nonce: Date.now(),
    });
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
  const row = selected ? combined.find(r => r.symbol === selected) : null;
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
  const short = selected && !row ? core?.shortHistories?.find(item => item.symbol === selected) : null;
  const asOf = selected
    ? row?.asOf ?? short?.through ?? null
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
    : source && asOf ? quoteStatus(source, asOf, now, kr ? 'KR' : 'US', row) : 'missing';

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
        onOpenScraps={() => setScrapsOpen(true)}
        onOpenAi={() => { setAiRequest(null); setAiOpen(true); }}
      >
        <Suspense fallback={<RouteFallback />}>
          <Routes>
            <Route path="/" element={<Navigate to="/today" replace />} />
            <Route
              path="/today"
              element={
                <TodayPage now={now}
                  briefResource={briefResource}
                  newsArchiveResource={newsArchiveResource}
                  screenerResource={screenerResource}
                  onAskAi={openAiWithContext}
                />
              }
            />
            <Route
              path="/market"
              element={
                <MarketPage
                  manifest={bootstrap.data?.manifest ?? null}
                  briefResource={briefResource}
                  historyResource={historyResource}
                  themesResource={themesResource}
                  screenerResource={screenerResource}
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
              element={
                <StockPage
                  key={pathname}
                  manifest={bootstrap.data?.manifest ?? null}
                  screenerResource={companyResource}
                  lookup={wantLookup ? lookup : null}
                  calendarAhead={brief?.calendarAhead ?? []}
                  referenceSession={brief?.session ?? null}
                  onAskAi={openAiWithContext}
                />
              }
            />
            <Route
              path="/stock/:symbol"
              element={
                <StockPage
                  key={pathname}
                  manifest={bootstrap.data?.manifest ?? null}
                  screenerResource={companyResource}
                  lookup={wantLookup ? lookup : null}
                  calendarAhead={brief?.calendarAhead ?? []}
                  referenceSession={brief?.session ?? null}
                  onAskAi={openAiWithContext}
                />
              }
            />
            <Route
              path="/portfolio"
              element={
                <PortfolioPage now={now}
                  screenerResource={companyResource}
                  coreRows={screenerResource.data?.core.rows ?? []}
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

      <SelectionAiPopover
        glossary={libraryResource.data?.glossary ?? null}
        onNeedGlossary={() => setLibraryLoadedOnce(true)}
        onAskAi={(prompt) => openAiWithContext(undefined, prompt)}
      />

      {paletteOpen ? (
        <Suspense fallback={null}>
          <CommandPalette
            open={paletteOpen}
            onClose={() => setPaletteOpen(false)}
            stocks={combined}
            library={libraryResource.data}
            brief={briefResource.data}
            onAskAi={(prompt) => openAiWithContext(undefined, prompt)}
          />
        </Suspense>
      ) : null}

      {scrapsOpen ? (
        <Suspense fallback={null}>
          <ScrapsDrawer open={scrapsOpen} onClose={() => setScrapsOpen(false)} />
        </Suspense>
      ) : null}

      {aiOpen ? (
        <Suspense fallback={null}>
          <AiDrawer
            key={[snapshotId, pathname, search].join('|')}
            snapshotId={snapshotId}
            manifest={bootstrap.data?.manifest ?? null}
            stocks={combined}
            creditBlocked={creditBlocked}
            setCreditBlocked={setCreditBlocked}
            transport={aiConnection.transport}
            health={aiConnection.health}
            open={aiOpen}
            onClose={() => { setAiRequest(null); setAiOpen(false); }}
            brief={briefResource.data}
            newsArchive={newsArchiveResource.data}
            themes={themesResource.data}
            request={aiRequest}
            library={libraryResource.data}
            onConsumed={() => setAiRequest(null)}
            preparing={aiConnection.resolving || screenerResource.status === 'loading' ||
              (wantLookup && lookup.status === 'loading') || themesResource.status === 'loading' ||
              newsArchiveResource.status === 'loading' || (pathname === '/library' && libraryResource.status === 'loading')}
          />
        </Suspense>
      ) : null}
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
