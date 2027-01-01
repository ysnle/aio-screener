import { lazy, Suspense } from 'react';
import { useSearchParams } from 'react-router-dom';
import type {
  ColumnarHistory,
  DailyBrief,
  ScreenerSnapshot,
  SnapshotManifest,
  ThemesSnapshot,
} from '@aio/contracts';
import type { DataResource } from '@/data/hooks';
import type { ChartAiContextPayload } from '@/components/charts/chart-workbench-types';
import { pagePanel, pageTab } from '@/components/page-tabs';
import { QuoteStrip } from '@/components/QuoteStrip';
import { DataBoundary } from '@/components/DataBoundary';
import { useMarketMetrics } from './market/use-market-metrics';
import { MarketRegimeTab } from './market/MarketRegimeTab';
import type { ThemeSubTab } from './market/MarketThemesTab';

const MarketMacroTab = lazy(() => import('./market/MarketMacroTab').then((m) => ({ default: m.MarketMacroTab })));
const MarketThemesTab = lazy(() => import('./market/MarketThemesTab').then((m) => ({ default: m.MarketThemesTab })));
const MarketBreadthSection = lazy(() => import('@/components/MarketBreadthSection').then((m) => ({ default: m.MarketBreadthSection })));
const IndexChartsSection = lazy(() => import('@/components/IndexChartsSection').then((m) => ({ default: m.IndexChartsSection })));
const MarketTemperatureCard = lazy(() => import('@/components/MarketTemperatureCard').then((m) => ({ default: m.MarketTemperatureCard })));
const PsychologyNarrativeSection = lazy(() => import('@/components/PsychologyNarrativeSection').then((m) => ({ default: m.PsychologyNarrativeSection })));

function MarketTabFallback() {
  return (
    <div className="flex flex-col gap-4">
      <div className="aio-skeleton h-40" />
      <div className="aio-skeleton h-56" />
    </div>
  );
}

type MarketTab = 'regime' | 'sentiment' | 'breadth' | 'macro' | 'themes' | 'indices';

interface MarketPageProps {
  readonly manifest?: SnapshotManifest | null;
  readonly briefResource: DataResource<DailyBrief>;
  readonly historyResource: DataResource<ColumnarHistory>;
  readonly themesResource: DataResource<ThemesSnapshot>;
  readonly screenerResource?: DataResource<{ readonly core: ScreenerSnapshot; readonly prev: ScreenerSnapshot | null; readonly prevKr: ScreenerSnapshot | null }>;
  readonly onAskAi?: (section?: string, prompt?: string, extra?: ChartAiContextPayload) => void;
}

export function MarketPage({
  manifest = null,
  briefResource,
  historyResource,
  themesResource,
  screenerResource,
  onAskAi,
}: MarketPageProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const activeTab: MarketTab =
    rawTab === 'sentiment' ||
    rawTab === 'breadth' ||
    rawTab === 'macro' ||
    rawTab === 'themes' ||
    rawTab === 'indices'
      ? rawTab
      : 'regime';

  const rawThemeSub = searchParams.get('sub');
  const themeSub: ThemeSubTab =
    rawThemeSub === 'ai-chain' ? 'ai-chain' : rawThemeSub === 'korea' ? 'korea' : 'map';

  const setTab = (tab: MarketTab) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', tab);
    next.delete('focus');
    // Keep the user's subview and time window while comparing tabs.
    setSearchParams(next, { replace: true });
  };

  const selectView = (key: 'period' | 'reading', value: string) => {
    const next = new URLSearchParams(searchParams);
    next.set(key, value);
    setSearchParams(next, { replace: true });
  };

  const selectThemeSub = (sub: ThemeSubTab) => {
    const next = new URLSearchParams(searchParams);
    next.set('tab', 'themes');
    if (sub === 'map') next.delete('sub');
    else next.set('sub', sub);
    setSearchParams(next, { replace: true });
  };

  const history = historyResource.data;
  const brief = briefResource.data;
  const themes = themesResource.data;
  const macroMetrics = useMarketMetrics(brief, history);

  return (
    <div className="flex flex-col">
      <div className="aio-tabbar" role="tablist" aria-label="시장 분석 탭">
        {(
          [
            ['regime', '시장 상태'],
            ['sentiment', '심리·내러티브'],
            ['breadth', '시장 폭'],
            ['macro', '매크로'],
            ['themes', '테마·섹터'],
            ['indices', '지수 차트'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            {...pageTab(id, activeTab)}
            onClick={() => setTab(id)}
            className="aio-tab-btn"
          >
            <span className="sm:hidden" aria-hidden="true">{{regime:'상태',sentiment:'심리',breadth:'시장 폭',macro:'거시',themes:'테마',indices:'지수'}[id]}</span>
            <span className="max-sm:sr-only">{label}</span>
          </button>
        ))}
      </div>

      <div {...pagePanel(activeTab)} className="mx-auto w-full max-w-[1440px] p-4 sm:p-5">
        {activeTab === 'regime' && <QuoteStrip />}
        {activeTab === 'regime' ? (
          <DataBoundary
            status={briefResource.status}
            error={briefResource.error}
            asOf={briefResource.asOf}
            partialNote={briefResource.partialNote}
            retry={briefResource.retry}
            skeletonCards={3}
            skeletonHeight={180}
          >
            {brief ? (
              <MarketRegimeTab
                brief={brief}
                history={history}
                macroMetrics={macroMetrics}
                onOpenBreadth={() => setTab('breadth')}
                onOpenSentiment={() => setTab('sentiment')}
                onAskAi={onAskAi}
              />
            ) : null}
          </DataBoundary>
        ) : null}

        {activeTab === 'sentiment' ? (
          <DataBoundary
            status={briefResource.status}
            error={briefResource.error}
            asOf={briefResource.asOf}
            retry={briefResource.retry}
            skeletonCards={3}
            skeletonHeight={220}
          >
            <Suspense fallback={<MarketTabFallback />}>
              <div className="flex flex-col gap-4">
                {brief?.marketTemperature ? (
                  <MarketTemperatureCard board={brief.marketTemperature} />
                ) : null}
                <PsychologyNarrativeSection
                  pulse={brief?.psychologyPulse}
                  reading={brief?.screenReadings?.sentiment}
                  onAskAi={onAskAi ? (p) => onAskAi('sentiment', p) : undefined}
                />
              </div>
            </Suspense>
          </DataBoundary>
        ) : null}

        {activeTab === 'breadth' ? (
          <DataBoundary
            status={briefResource.status}
            error={briefResource.error}
            asOf={briefResource.asOf}
            retry={briefResource.retry}
            skeletonCards={3}
            skeletonHeight={220}
          >
            <Suspense fallback={<MarketTabFallback />}>
              <MarketBreadthSection
                breadth={brief?.marketBreadth}
                krSession={brief?.krSession}
                history={history}
                reading={brief?.screenReadings?.breadth}
                breadthAxis={brief?.marketRegime.axes.find((a) => a.axis === 'breadth')}
                krFlows={brief?.krInvestorFlows}
                screenerRows={screenerResource?.data?.core.rows ?? []}
                onAskAi={onAskAi ? (p) => onAskAi('breadth', p) : undefined}
              />
            </Suspense>
          </DataBoundary>
        ) : null}

        {activeTab === 'macro' ? (
          <DataBoundary
            status={historyResource.status}
            error={historyResource.error}
            asOf={historyResource.asOf}
            retry={historyResource.retry}
            skeletonCards={2}
            skeletonHeight={220}
          >
            <Suspense fallback={<MarketTabFallback />}>
              <MarketMacroTab
                macroReadingView={searchParams.get('reading') === 'fxbond' ? 'fxbond' : 'macro'}
                setMacroReadingView={(reading) => selectView('reading', reading)}
                brief={brief}
                history={history}
                macroMetrics={macroMetrics}
                onAskAi={onAskAi}
              />
            </Suspense>
          </DataBoundary>
        ) : null}

        {activeTab === 'themes' ? (
          <DataBoundary
            status={themesResource.status}
            error={themesResource.error}
            asOf={themesResource.asOf}
            retry={themesResource.retry}
            skeletonCards={2}
            skeletonHeight={260}
          >
            {themes ? (
              <Suspense fallback={<MarketTabFallback />}>
                <MarketThemesTab
                  themeHorizon={searchParams.get('period') === '20d' ? '20d' : '5d'}
                  setThemeHorizon={(period) => selectView('period', period)}
                  brief={brief}
                  themes={themes}
                  themeSub={themeSub}
                  onSelectThemeSub={selectThemeSub}
                  onAskAi={onAskAi}
                />
              </Suspense>
            ) : null}
          </DataBoundary>
        ) : null}

        {activeTab === 'indices' ? (
          <DataBoundary
            status={briefResource.status}
            error={briefResource.error}
            asOf={briefResource.asOf}
            retry={briefResource.retry}
            skeletonCards={4}
            skeletonHeight={180}
          >
            {brief ? (
              <Suspense fallback={<MarketTabFallback />}>
                <IndexChartsSection
                  selectedSymbol={searchParams.get('index')}
                  onSelectSymbol={(sym) => {
                    const next = new URLSearchParams(searchParams);
                    next.set('tab', 'indices');
                    next.set('index', sym);
                    setSearchParams(next, { replace: true });
                  }}
                  indexCards={brief.indexCards}
                  history={history}
                  manifest={manifest}
                  screenerRows={screenerResource?.data?.core.rows ?? []}
                  reading={brief.screenReadings?.charts}
                  onAskAi={onAskAi}
                />
              </Suspense>
            ) : null}
          </DataBoundary>
        ) : null}
      </div>
    </div>
  );
}
