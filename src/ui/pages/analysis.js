import { createResourceBag } from '../../platform/lifecycle.js';
import { selectTechnical, selectSignal, selectHomeSummary } from '../../state/selectors/analysis.js';
import { subscribeToSlices } from '../../state/memoize.js';
import { OPENING_INPUTS, onRouteInputs } from '../route-inputs.js';
import { createSuppliedMaterialBridge } from '../knowledge/supplied-material-bridge.js';
import { renderHomeRegime } from '../components/home-regime.js';
import { createLiveQuoteSinks } from '../components/live-quote-sinks.js';
import { renderDailyLoop } from '../components/daily-loop.js';
import { parseKnowledgeTargetContext } from '../navigation/knowledge-route-state.js';
import { renderScreenReading } from '../components/screen-reading.js';

// The stock chart is a route-only chunk. Like createLazyPage, a failed load (GitHub Pages 429, a
// chunk missing after a deploy) is retried twice with a growing pause; after that the section says so instead of
// keeping an empty canvas and 판정 대기. Only the import is caught: an error inside installStockChart still surfaces.
// The 시장 상태 board is the signal route's own code (src/app/bootstrap.js loads it with that route). The import edge stays
// in this lazy chunk: from the boot entry it re-split the shared chunks and added ~8 KB to the boot module set.
let regimeBoardModule = null;
export function loadRegimeBoard() {
  return (regimeBoardModule ||= import('../components/market-regime.js').catch((error) => { regimeBoardModule = null; throw error; }));
}

// The stock chart and the 차트 tab's 시장 상태 one-line summary left this slice — the chart is the
// analysis slot on 기술적 분석 (src/ui/pages/charts.js), and `technical` is a derived view of that route.

// RM-01: home and technical secondary/chart surfaces remain compatibility
// boundaries. P785 transferred the technical market-health primary surface, P786 transferred
// the signal score/decision hero, and P787 transfers only the home score/decision summary.
// RSI/MACD/Weinstein/MTF/chart/narrative and home detail surfaces remain compatibility
// boundaries. P820 transferred the home Fear & Greed score and P821 transfers the quality
// meter as a fail-closed surface because the legacy implementation was incorrectly reusing
// the trading score under a different title. P822 transfers only the technical chart title/
// metadata; the canvas and indicator calculations remain compatibility-owned.

// The score hero, adjustment rows and home score summary were retired; the 시장 상태 board is rendered by
// ../components/market-regime.js, which the signal route's loader hands in (renderRegimePage), and the home hero by
// ../components/home-regime.js. A static import of the board put its whole tree (axis rows, radar, crossroads, guide,
// deep dives) in 오늘 and 차트 as well.

// The Fear & Greed and VIX chips (T09/T11) are on 투자 심리, which owns them, not on 오늘.

function render({ root, documentRef, store, route, renderRegimePage }) {
  const technical = selectTechnical(store.getState());
  const signal = selectSignal(store.getState());
  const home = selectHomeSummary(store.getState());
  const page = documentRef?.getElementById(`page-${route}`);
  if (page) {
    // Reference quotes remain useful even when the decision score is blocked.
    // Reuse the shared writer when snapshot hydration completes after first paint.
    createLiveQuoteSinks(root).applyLiveDataToDom({ pageId: route });
    page.dataset.aioArchitectureRoute = route;
    page.dataset.aioArchitectureSlice = 'analysis';
    page.dataset.aioArchitectureStatus = (route === 'home' ? home?.status : route === 'signal' ? signal?.status : technical?.status) || 'unavailable';
    if (route === 'home') {
      page.dataset.aioArchitectureRenderer = 'native';
      page.dataset.aioHomeRenderer = 'native';
      // Perf: one market-input read per home render; the daily loop reuses the regime home just computed. The VIX, F&G and
      // dollar chips left 오늘 (투자 심리 and 금리와 환율 own them); the day's investigation is 브리핑's 해설.
      const homeRegime = renderHomeRegime({ documentRef, root, store });
      renderDailyLoop({ documentRef, root, store, regime: homeRegime }); // P1432
    }
    if (route === 'signal') {
      page.dataset.aioArchitectureRenderer = 'native';
      page.dataset.aioSignalRenderer = 'native';
      renderRegimePage?.({ documentRef, root, store });
      renderScreenReading({ documentRef, root, screen: 'signal' }); // the AI reading under the hero
      // The day's investigation is 브리핑's 해설; 시장 상태 does not repeat its verdict line.
      // The participation and flows blocks live in the 한국 view only: their code loads when that view is shown
      // (G, 12/3: ~16 KB the 지금 landing never paints).
      if (KOREA_VIEWS.has(page.dataset.view)) loadKoreaParticipation().then(({ renderKoreaParticipation }) => {
        if (page.dataset.aioSignalRenderer === 'native') renderKoreaParticipation({ documentRef, root, store });
      }).catch(() => {});
    }
  }
}

const KOREA_VIEWS = new Set(['korea', 'all']); // src/ui/styles/page-views.css shows .mk-korea in these views
let koreaParticipationModule = null;
function loadKoreaParticipation() {
  return (koreaParticipationModule ||= import('../components/korea-participation.js').catch((error) => { koreaParticipationModule = null; throw error; }));
}

export function createAnalysisPage({ root = globalThis, documentRef, store, route = 'home', renderRegimePage = null } = {}) {
  return {
    route,
    mount() {
      const bag = createResourceBag();
      const renderNow = () => render({ root, documentRef, store, route, renderRegimePage });
      renderNow();
      bag.add(subscribeToSlices(store, ['analysis', 'sentiment', 'marketSnapshot'], renderNow));
      const eventTarget = documentRef || globalThis;
      eventTarget?.addEventListener?.('aio:refresh:done', renderNow);
      bag.add(() => eventTarget?.removeEventListener?.('aio:refresh:done', renderNow));
      // Every input the verdict, its folds and the 오늘 blocks read repaints through the one landing signal.
      bag.add(onRouteInputs(root, route, [...OPENING_INPUTS, 'liveQuotes', 'serverData', '_aioHistory', '_aioMacroHistory', 'screenerRows', 'rotationHistory', '_aioStressOutcomes', '_aioMarketTemperature', '_aioMarketDay', '_aioBreadthContributors', '_aioIndexLongrun', '_aioEventBriefs', '_aioMacroCalendar', '_aioScenarioState'], renderNow));
      // The refresh scheduler announces on window; the document registration above stays.
      if (typeof root?.addEventListener === 'function' && root !== eventTarget) {
        root.addEventListener('aio:refresh:done', renderNow);
        bag.add(() => root.removeEventListener?.('aio:refresh:done', renderNow));
      }
      const page = documentRef?.getElementById(`page-${route}`);
      if (route === 'signal') {
        const onView = (event) => { if (event?.detail?.page === page?.id && KOREA_VIEWS.has(event.detail.view)) renderNow(); };
        documentRef?.addEventListener?.('aio:pageViewChanged', onView);
        bag.add(() => documentRef?.removeEventListener?.('aio:pageViewChanged', onView));
      }
      // A research document that links here (#signal?metric=… / #technical?metric=…) names what the reader
      // came to check; the note leaves with the route. The note and its metric words (knowledge-arrival.js,
      // route-metrics.js) load only when an address names this screen, so a plain visit does not fetch them; once
      // loaded, the note module follows later route changes itself.
      let mounted = true;
      const named = (context) => !!(context?.active && context.routeId === route && (context.metric || context.knowledgeNode));
      const showArrival = () => import('../components/knowledge-arrival.js')
        .then(({ renderKnowledgeArrival }) => { if (mounted) renderKnowledgeArrival({ documentRef, root, routeId: route }); }).catch(() => {});
      if (named(parseKnowledgeTargetContext({ root }))) showArrival();
      const onKnowledgeContext = (event) => { if (named(event?.detail)) showArrival(); };
      root?.addEventListener?.('aio:knowledgeRouteContext', onKnowledgeContext);
      bag.add(() => {
        mounted = false;
        root?.removeEventListener?.('aio:knowledgeRouteContext', onKnowledgeContext);
        page?.querySelector?.(':scope > .aio-knowledge-arrival')?.remove?.();
      });
      let suppliedMaterialBridge = page?.querySelector?.(`[data-aio-supplied-material-route="${route}"]`) || null;
      if (page && !suppliedMaterialBridge) {
        suppliedMaterialBridge = createSuppliedMaterialBridge(documentRef, {
          routeId: route,
          heading: route === 'home' ? '홈, 시장 확인과 거시 시차' : route === 'signal' ? '시장 상태, 확인 증거와 리스크 과정' : '기술, 가격 우선과 다중 시계열'
        });
        page.appendChild(suppliedMaterialBridge);
        bag.add(() => suppliedMaterialBridge?.remove?.());
      }
      // 시장 상태 has no section index: its hub tabs and view tabs are the two navigation layers (DESIGN 2026-12-02 §1.8).
      bag.add(() => {
        if (page?.dataset.aioArchitectureSlice === 'analysis') delete page.dataset.aioArchitectureSlice;
        if (route === 'signal' && page?.dataset.aioSignalRenderer === 'native') {
          delete page.dataset.aioSignalRenderer;
          delete page.dataset.aioArchitectureRenderer;
        }
        if (route === 'home' && page?.dataset.aioHomeRenderer === 'native') {
          delete page.dataset.aioHomeRenderer;
          delete page.dataset.aioArchitectureRenderer;
        }
      });
      return () => bag.dispose();
    }
  };
}
