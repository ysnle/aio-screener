import { createCompatibilityEventAdapter } from './compatibility-events.js';
export { createCompatibilityEventAdapter } from './compatibility-events.js';
import { installCompatibilityGlobals } from './compatibility-globals.js';
import { installDataEngineGlobals, applyLiveQuotes } from './data-engine-globals.js';
import { installTickerSelection, openTickerFrom } from './navigation.js';
import { registerActions } from '../ui/actions/registry.js';
import { createClock } from '../platform/clock.js';
import * as financialSecurity from '../storage/financial-security.js';
import * as aiBudgetPolicy from '../ai/policy/budget.js';
import { createHttpClient } from '../platform/http.js';
import { createStore } from '../state/store.js';
import { createInitialSentimentState, sentimentReducer, SENTIMENT_DATA_CLEAR, SENTIMENT_DATA_SET } from '../state/slices/sentiment.js';
import { createInitialNewsState, newsReducer, NEWS_DATA_CLEAR, NEWS_DATA_SET } from '../state/slices/news.js';
import { createInitialThemesState, themesReducer, THEMES_DATA_CLEAR, THEMES_DATA_SET } from '../state/slices/themes.js';
import { createInitialEntityState, entityReducer, ENTITY_DATA_CLEAR, ENTITY_DATA_SET } from '../state/slices/entity.js';
import { createInitialPortfolioState, portfolioReducer, PORTFOLIO_DATA_CLEAR, PORTFOLIO_DATA_SET } from '../state/slices/portfolio.js';
import { createInitialScreenerState, screenerReducer, SCREENER_DATA_CLEAR, SCREENER_DATA_SET } from '../state/slices/screener.js';
import { createSentimentCommands } from './commands/sentiment.js';
import { createNewsCommands } from './commands/news.js';
import { createThemesCommands } from './commands/themes.js';
import { createEntityCommands } from './commands/entity.js';
import { createPortfolioCommands } from './commands/portfolio.js';
import { createScreenerCommands } from './commands/screener.js';
import { selectSentimentSummary } from '../state/selectors/sentiment.js';
import { createEvidenceStore } from '../data/evidence-store.js';
import { clearArtifactCache, loadJsonArtifact, stableFetcher } from '../data/artifact-cache.js';
import { artifactUrl } from '../data/artifact-registry.js';
import { createEvidence } from '../data/contracts/evidence.js';
import { selectForDecision, selectForDisplay, selectLastKnown, selectCompleteness } from '../data/selectors/evidence.js';
import { computeTradingScoreModel } from '../domain/market/signal/trading-score.js';
import { finalizePageDecision } from '../domain/market/signal/page-decision.js';
import { installRouteHubTabs, setStockSubject } from '../ui/navigation/route-hubs.js';
import { registerInterpretationStore } from '../data/selectors/interpretation.js';
import { installScreenShortcuts } from '../ui/navigation/screen-shortcuts.js';
import { applyLegacyThemeDetailAddress } from '../ui/navigation/theme-detail.js';
import { requestChart } from '../ui/components/chart-request.js';
import { installRouteScrollMemory } from '../ui/navigation/scroll-memory.js';
import { installPageViews } from '../ui/navigation/page-views.js';
import { installShellOverlays } from '../ui/components/shell-overlays.js';
import { installLayers } from '../ui/behaviors/layers.js';
import { installColorTheme } from '../ui/components/color-theme.js';
import { installLoadFailureNotice } from '../ui/components/data-state.js';
import { installConnectionPanel } from '../ui/panels/connections.js';
import { installAskPanel } from '../ui/panels/ask-panel.js';
import { applyProducedMacroCalendar } from '../data/macro-calendar.js';
import { installResponsiveShell } from '../ui/components/responsive-shell.js';
import { installChatLoader } from './chat-loader.js'; // Roadmap 11: the AI panel script loads after boot
import { readMarketRegime } from '../data/selectors/interpretation.js';
import { collectMarketInputs } from '../data/selectors/market-inputs.js';
import { alignInput, buildCloseSeries, closeBasis, isUsable } from '../domain/briefing/market-read.js';
import { normalizeSignalScoreMode, describeSignalScoreMode, SIGNAL_SCORE_MODE_STORAGE_KEY } from '../domain/market/signal/mode.js';
import { computeRelativeRotation } from '../domain/themes/rrg.js';
// The legacy snapshot's technical definitions, VCP read and MA classifier left with it
// (src/domain/technical/snapshot.js, installed by the lazy legacy-screen-bridges.js).
import { computeNewsSentimentScore, computeNewsRiskSignals, MIN_NEWS_ANALYSIS_SAMPLE, normalizeNewsSentimentHistory } from '../domain/news/scoring.js';
import { classifyBreadthParticipation } from '../domain/market/breadth/breadth.js';
import { spxMovingAveragesFromHistory } from '../domain/market/indices/moving-average.js';
import { latestCompletedUsSession, latestCompletedKrSession, latestCompletedSession } from '../domain/market/session/market-calendar.js';
import { regimePulse } from '../domain/briefing/regime-pulse.js';
import { deriveTreasuryCurveEvidence } from '../domain/macro/treasury-curve.js';
import { deriveConcentrationRisk } from '../domain/portfolio/concentration.js';
import { computeFactorRanks } from '../domain/screener/factor-ranks.js';
import { deriveFactorWeights } from '../domain/screener/factor-weights.js';
import { createDefaultScreenDefinitions, runScreen } from '../domain/screener/screen-engine.js';
import { createSavedScreenCollection } from '../domain/screener/saved-screens.js';
import { createMarketSnapshotLoader } from '../data/market-snapshot-loader.js';
import { createSentimentOrchestrator } from '../data/orchestrators/sentiment.js';
import { createNewsProvider } from '../data/providers/news.js';
import { createNewsOrchestrator } from '../data/orchestrators/news.js';
import { createNormalizedSync } from '../data/orchestrators/normalized-sync.js';
import { createThemesProvider } from '../data/providers/themes.js';
import { normalizeThemes } from '../data/normalize/themes.js';
import { createEntityProvider } from '../data/providers/entity.js';
import { createEntityOrchestrator } from '../data/orchestrators/entity.js';
import { createPortfolioProvider } from '../data/providers/portfolio.js';
import { normalizePortfolio } from '../data/normalize/portfolio.js';
import { createScreenerProvider } from '../data/providers/screener.js';
import { createScreenerOrchestrator } from '../data/orchestrators/screener.js';
import { announceInput } from '../data/input-landed.js';
import { readUniverseScope } from '../data/screener-extended.js'; // v57.81
import { createRuntimeReaders } from '../data/runtime-readers.js';
import { installTermTooltips } from '../ui/components/term-tooltip.js';
import { installTermMarks } from '../ui/components/term-marks.js';
import { installValueBasis } from '../ui/components/value-basis.js';
import { buildEvidenceContext } from '../ai/context-builder.js';
import { createEvidenceRetriever } from '../ai/retrieval/evidence.js';
// createAIAnswerOrchestrator (../ai/orchestrator/answer-orchestrator.js) loads with the AI panel (v59.70 P4, below), and
// the research evidence floor and conduct policy behind AIO_ARCH load with it.
import { createLazyPage, createRouteRegistry, createLifecycleRouter } from './router.js';
import { splitRouteHash } from '../platform/route-hash.js';
import { syncKnowledgeRouteContext } from '../ui/navigation/knowledge-route-state.js';

// Classic-shell compatibility belongs at the app boundary. Domain modules
// remain pure and reusable in Node/worker contexts without browser globals.
if (typeof window !== 'undefined') {
  installTickerSelection(window, document); // showTicker and the 종목 openers
  installDataEngineGlobals(window); // quote and chart provider names the classic scripts call
  installCompatibilityGlobals(window); // The window.* bridge assignments live in compatibility-globals.js
// src/ui/chat/panel.js loads after boot (src/app/chat-loader.js); the panel's context and session glue
// installs once it has, in the order it used to run at boot. v60.85 (boot budget): the glue itself (saved
// conversations, the masters/guide panel contexts) loads alongside the panel, so it left the boot module set; the
// loader runs onLoaded only after `alongside` settles, so both modules are present when it does.
let chatGlue = null;
installChatLoader(window, document, { onLoaded: () => {
  const { installPanelContexts, installChatSessions } = chatGlue || {};
  try { installPanelContexts(window); } catch (_) { /* masters/guide keep the disabled panel */ }
  try { installChatSessions(window, document, { storage: (() => { try { return window.localStorage; } catch (_) { return null; } })() }); } catch (_) { /* the panel keeps working without saved conversations */ }
}, alongside: () => Promise.all([
  // AI on masters/guide and the saved conversations (read by onLoaded above).
  Promise.all([import('../ai/context/panel-contexts.js'), import('../ui/components/chat-sessions.js')])
    .then(([contexts, sessions]) => { chatGlue = { installPanelContexts: contexts.installPanelContexts, installChatSessions: sessions.installChatSessions }; })
    .catch(() => { /* the panel works without its context and session glue */ }),
  // The answer orchestrator the panel dispatches through. An automated browser loads the panel at boot,
  // before createAIOArchitecture has installed AIO_ARCH, so this waits for it (20 s at most).
  new Promise((resolveArchitecture) => {
    const started = Date.now();
    const tick = () => {
      if (typeof window.AIO_ARCH?.loadAIOrchestrator === 'function') resolveArchitecture(window.AIO_ARCH.loadAIOrchestrator());
      else if (Date.now() - started > 20000) resolveArchitecture(null);
      else setTimeout(tick, 50);
    };
    tick();
  }).catch(() => { /* the panel reports the failed dispatch */ }),
  // The request/response pipeline the chat send waits for (src/app/compatibility-globals.js, loaded on first read).
  window._aioAIPipelineReady,
  // The news impact vector the panel's news lines read (_aioGetNewsTranslation -> calcNewsImpactVector).
  window.AIO?.loadNewsSelection?.().catch(() => { /* the news lines go without the impact vector */ }),
  // The 맞춤 profile and the touch chip fold live in the panel, outside the boot module budget. v59.70 (D1):
  // they load with the panel script, and the queued calls replay after them, so the first question carries the profile.
  import('../ui/components/ai-profile.js').then(({ installAIProfile }) => installAIProfile(window, document, { storage: (() => { try { return window.localStorage; } catch (_) { return null; } })() })).catch(() => { /* answers fall back to the unset-profile line */ }),
  import('../ui/components/ai-chip-fold.js').then(({ installAIChipFold }) => installAIChipFold(window, document)).catch(() => { /* the chips stay open */ })
]) });
}
import { createInitialAnalysisState, analysisReducer, ANALYSIS_DATA_CLEAR, ANALYSIS_DATA_SET } from '../state/slices/analysis.js';
import { createAnalysisCommands } from './commands/analysis.js';
import { normalizeAnalysis } from '../data/normalize/analysis.js';
import { createLegacyFacade, exposeArchitecture } from '../legacy/compatibility-facade.js';
import { applyMarketSnapshotToLegacy } from '../legacy/market-snapshot-bridge.js';
import { ROUTE_IDS } from './routes.js';
import { VERTICAL_SLICE_CONTRACTS, auditVerticalSliceContracts, getVerticalSliceContract } from './vertical-slices.js';
import { PAGE_DATA_TIMELINE_CONTRACTS, auditPageDataTimelines, evaluatePageDataTimeline } from '../data/contracts/page-timeline.js';
import { CAPABILITY_MANIFEST_VERSION, getCapability, getCapabilityManifest, auditCapabilityClaims } from '../domain/content/capability-manifest.js';
import { coalesceMicrotask, createDeferredTaskQueue, yieldToMain } from '../platform/lifecycle.js';
import { renderPageSources } from '../ui/components/page-sources.js';
import { syncHomeQuoteRow } from '../ui/components/home-kpi-trend.js';
import { SUPPLIED_MATERIAL_CLAIM_IDS } from '../domain/research/reference-index.js';
import { loadResearchCorpus } from '../domain/research/corpus-loader.js';
import { coreReadsSettled, createCriticalDataGate, ROWS_FIRST_ROUTES } from './critical-data-gate.js';
import { loadFreshnessLedgers, readArtifactFreshness } from '../data/freshness.js';
import { NATHAN_PREVIOUS_THREADS_FRAMEWORK_IDS, NATHAN_ANALYSIS_PROTOCOL } from '../domain/research/nathan-framework-ids.js';

export const ARCHITECTURE_VERSION = 'AR-01~16.v1';

// Live quotes never wait on the lazy change-basis owner (src/data/quote-basis.js): if its chunk fails to load, the
// parked batch and later ones are applied on the provider's own pair, and the next batch retries the load once.
export function loadQuoteBasis(root, now, load = () => import('../data/quote-basis.js'), applyQuotes = (quotes) => applyLiveQuotes(quotes, root)) {
  let retry = true;
  const attempt = () => load().then((m) => m.installQuoteBasis(root, { now, applyQuotes }), () => {
    root.AIO.quoteBasis = { batch: () => {
      if (retry) { retry = false; attempt(); }
      return (q, price, pct, held) => held || { quote: q, pct };
    } };
    const parked = Object.values({ ...root._aioQuotePending }).map((entry) => entry.quote);
    root._aioQuotePending = {};
    if (parked[0]) applyQuotes(parked);
  });
  return attempt();
}

export function resolveInitialRoute({ root = globalThis, hash = root?.location?.hash } = {}) {
  const rawRoute = splitRouteHash(hash)?.route || ''; // #ticker/NVDA, #theme-detail/<id> are path forms
  const canonicalRoute = root?.AIO_ROUTE_REGISTRY?.canonical?.[rawRoute]
    || (rawRoute === 'theme-detail' ? 'themes' : rawRoute);
  if (rawRoute === 'theme-detail') applyLegacyThemeDetailAddress(root, hash); // pends the address's theme
  return ROUTE_IDS.includes(canonicalRoute) ? canonicalRoute : 'home';
}

function reducer(state, action) {
  if (action.type === SENTIMENT_DATA_SET || action.type === SENTIMENT_DATA_CLEAR) {
    return { ...state, sentiment: sentimentReducer(state.sentiment, action) };
  }
  if (action.type === NEWS_DATA_SET || action.type === NEWS_DATA_CLEAR) {
    return { ...state, news: newsReducer(state.news, action) };
  }
  if (action.type === THEMES_DATA_SET || action.type === THEMES_DATA_CLEAR) {
    return { ...state, themes: themesReducer(state.themes, action) };
  }
  if (action.type === ENTITY_DATA_SET || action.type === ENTITY_DATA_CLEAR) {
    return { ...state, entity: entityReducer(state.entity, action) };
  }
  if (action.type === PORTFOLIO_DATA_SET || action.type === PORTFOLIO_DATA_CLEAR) {
    return { ...state, portfolio: portfolioReducer(state.portfolio, action) };
  }
  if (action.type === SCREENER_DATA_SET || action.type === SCREENER_DATA_CLEAR) {
    return { ...state, screener: screenerReducer(state.screener, action) };
  }
  if (action.type === ANALYSIS_DATA_SET || action.type === ANALYSIS_DATA_CLEAR) {
    return { ...state, analysis: analysisReducer(state.analysis, action) };
  }
  if (action.type === 'market/snapshot') return { ...state, marketSnapshot: action.payload };
  if (action.type === 'route/changed') return { ...state, route: action.payload };
  return state;
}

export function createAIOArchitecture({ root = globalThis, documentRef = root.document, now = () => Date.now(), fetchImpl = root.fetch } = {}) {
  root._aioAnnounceInput = (key) => announceInput(root, key);
  root._aioFinancialSecurity = financialSecurity;
  root._aioAIBudgetPolicy = aiBudgetPolicy;
  const clock = createClock(now);
  const evidenceStore = createEvidenceStore();
  const defaultSavedScreens = createSavedScreenCollection(createDefaultScreenDefinitions().map((definition) => ({ definition })));
  const store = createStore({ initialState: { sentiment: createInitialSentimentState(), news: createInitialNewsState(), themes: createInitialThemesState(), entity: createInitialEntityState(), portfolio: createInitialPortfolioState(), screener: { ...createInitialScreenerState(), savedScreens: defaultSavedScreens }, analysis: createInitialAnalysisState(), route: null, marketSnapshot: null }, reducer });
  const eventTarget = documentRef || root;
  const legacy = createLegacyFacade(root, eventTarget);
  const httpClient = createHttpClient({ fetchImpl, clock });
  // Native data ownership is explicit: route providers read the runtime through
  // the data-layer readers, not through legacy.read* projections.  The legacy
  // facade remains available only for compatibility actions and navigation.
  const runtimeReaders = createRuntimeReaders({ root, now: clock.now });
  // The legacy computeTradingScore wrapper reads the one native score-input path.
  root._aioReadTradingScoreInputs = () => runtimeReaders.readTradingScoreInputs();
  root._aioFinalizePageDecision = (decision) => finalizePageDecision(decision, store.getState()?.analysis?.signal);
  // The facade whitelist never exposed this, so aio-data fell back to () => [] and wiped the saved
  // news-sentiment history on every render.
  root._aioNormalizeNewsSentimentHistory = normalizeNewsSentimentHistory;
  // Codex browser audit H31: legacy readers (the candle-shape observation) need the same completed-session
  // date the chart uses, so an in-progress bar is not classified as a finished candle.
  // Codex browser audit H104: the AI answered from live intraday breadth ("200일선 위 44.") while the screen read
  // the 10/6 close (50% above the 200-day). The chat now receives the same close-basis readings the screen shows,
  // as the first and authoritative block; live values are labelled as live and secondary.
  // The same closes are also registered as typed reference evidence (fixed metric ids, the real
  // close date as asOf, source 'close-basis'), so an answer's VIX/10Y claim binds instead of being dropped as unverified.
  // The chat claim collector adds these rows on both surfaces; a stale live row points at its close substitute.
  // the official macro releases and daily rates the 매크로 screens print (CPI/PCE/payrolls/Fed range/
  // 2-year/real yield/breakeven/same-date 2s10s) join the close rows, so a macro number in an answer binds instead of being
  // stripped by the publication gate or answered "확인 필요".
  // The close-row and release-row modules arrive with the AI panel (src/app/chat-globals.js sets AIO.closeBasisEvidence
  // and AIO.macroReleaseEvidence); only the AI reads them, so they stay out of the boot and post-boot sets. Until then
  // there are no typed rows, and a stale live row has no close substitute.
  let closeReader = null;
  const closeModule = () => root.AIO?.closeBasisEvidence || null;
  const readCloseBasisEvidence = () => {
    const mod = closeModule();
    if (!mod) return [];
    closeReader ||= mod.createCloseBasisEvidenceReader(() => collectMarketInputs(root), { now: () => clock.now() });
    return closeReader();
  };
  let macroReader = null;
  const macroModule = () => root.AIO?.macroReleaseEvidence || null;
  const readMacroReleaseEvidence = () => {
    const mod = macroModule();
    if (!mod) return [];
    macroReader ||= mod.createMacroReleaseEvidenceReader(() => ({ macro: root._aioServerMacro || null, macroHistory: root._aioMacroHistory || null }), { now: () => clock.now() });
    return macroReader();
  };
  const renderMacroReleaseEvidenceContext = (rows) => (macroModule() && rows.length ? macroModule().renderMacroReleaseEvidenceContext(rows) : '');
  root._aioScreenBasisEvidence = () => {
    const close = readCloseBasisEvidence();
    const macro = readMacroReleaseEvidence();
    return macro.length ? Object.freeze([...close, ...macro]) : close;
  };
  root._aioCloseBasisSubstitute = (symbol) => closeModule()?.closeBasisSubstituteFor(symbol, readCloseBasisEvidence())?.evidenceId || null;
  root._aioScreenBasisContext = () => {
    try {
      const regime = readMarketRegime(root);
      if (!regime?.available) return renderMacroReleaseEvidenceContext(readMacroReleaseEvidence()); // releases do not wait on the close basis
      const axes = (regime.axes || []).map((axis) => `- ${axis.title}: ${axis.verdictLabel}${axis.basis ? ` (${axis.basis})` : ''} — ${(axis.evidence || []).map(([label, value]) => `${label} ${value}`).join(', ')}`);
      // The 오늘/국면 판정 screens lead with the leadership break and the bottom-watch line, but
      // the chat on those pages received only the six axes, so "오늘 엇갈리는 신호" was answered without either.
      const lead = regime.leadership?.available ? `- 주도 영역(나스닥 100 · 반도체): ${({ break: '이탈 확인', weak: '약세 · 시장 전반 확산 미확인', holding: '유지', unknown: '판단 보류' })[regime.leadership.state] || '판단 보류'}${regime.leadership.summary ? ` — ${regime.leadership.summary}` : ''}` : null;
      const bottom = regime.bottomWatch?.text ? `- ${regime.bottomWatch.text}` : null;
      const closeRows = readCloseBasisEvidence();
      const typed = closeRows.length ? closeModule().renderCloseBasisEvidenceContext(closeRows) : '';
      const releases = renderMacroReleaseEvidenceContext(readMacroReleaseEvidence());
      return [`Screen basis (identical to what the user sees; use these numbers for current-market facts): US close ${regime.asOf}, overall ${regime.overall}.`, ...axes, lead, bottom, typed, releases].filter(Boolean).join('\n');
    } catch (_) { return ''; }
  };
  // One Fear & Greed reader for the legacy surfaces (AI header, _liveSnap, AIO.marketState).
  // Same rule as the home card (analysis.js renderHomeFearGreed): the completed-close value aligned with the US close
  // basis; a close that is behind the basis is held (null); with no close series yet, the canonical value is used and
  // labelled as such. Callers show '—' for null — never a default number.
  root._aioFgCloseReading = () => {
    try {
      const history = Array.isArray(root._aioHistory) ? root._aioHistory : [];
      const basis = closeBasis(history);
      const point = basis ? buildCloseSeries(history, 'fg', { through: basis }).at(-1) || null : null;
      if (point && Number.isFinite(Number(point.value))) {
        const usable = isUsable(alignInput(point.date, basis));
        return Object.freeze({ value: usable ? Number(point.value) : null, date: point.date, basis: 'close', held: !usable });
      }
      const metric = root.AIO?.getCanonicalMetric?.('fg') || null;
      const value = Number(metric?.value);
      return metric && metric.value != null && Number.isFinite(value)
        ? Object.freeze({ value, date: metric.asOf || metric.observedAt || null, basis: 'canonical', held: false })
        : null;
    } catch (_) { return null; }
  };
  // The legacy AI header names the same overall verdict the 시장 상태 screen shows (not the retired score bands).
  root._aioMarketRegimeSummary = () => {
    try {
      const regime = readMarketRegime(root);
      // The trend axis state and the leadership read travel too, so legacy consumers (cycle model, AI
      // context) read the 시장 상태 trend instead of one session's S&P 500 sign.
      const trend = (regime?.axes || []).find((axis) => axis.id === 'trend')?.state || null;
      return regime ? Object.freeze({ available: !!regime.available, sufficient: regime.sufficient === true, overall: regime.overall || null, asOf: regime.asOf || null, counts: regime.counts || null,
        trend, leadership: regime.leadership?.state || null }) : null;
    } catch (_) { return null; }
  };
  // The top bar read "10/19 마감" all evening after KOSPI closed 10/20 at -3.73%. A Korean close
  // that is already in the daily record is named beside the US close (js/aio-core.js _aioWriteQuoteStatus).
  root._aioWithKrClose = (detail) => {
    const text = String(detail || '');
    if (!/마감/.test(text)) return text;
    const krDate = latestCompletedKrSession(clock.now())?.date || null;
    const recorded = krDate && Array.isArray(root._aioHistory) && root._aioHistory.some((row) => row?.date === krDate && Number(row.kospi) > 0);
    const label = recorded ? `${Number(krDate.slice(5, 7))}/${Number(krDate.slice(8, 10))}` : '';
    if (!label || text.includes(`${label} 마감`)) return text;
    // The count joins with a comma since the v58.7x wording pass (' · 시세' before); either keeps the Korean close beside the US one.
    const count = text.match(/(?: · |, )시세 \d+종$/)?.[0] || '';
    return `${count ? text.slice(0, -count.length) : text} · 한국 ${label} 마감${count}`;
  };
  root._aioRegimePulse = () => regimePulse(root._aioMarketRegimeSummary()); // The top pulse bar's verdict
  root._aioArtifactFreshness = (file) => readArtifactFreshness(file, { root, now: clock.now() }); // One reader for every freshness badge
  // The producer's sentence is the day's question, shown as 오늘의 질문.
  // It sits inside the home verdict card, which carries the verdict it questions, so it repeats no verdict.
  // The Korean close label needs the daily record, which loads after the first top-bar render.
  // 2026-12-03: the chip also says when the daily record has not collected the latest US close ("12/2 미국 종가 수집 지연",
  // src/domain/market/session/page-close.js) — on 12/3 it read "12/2 종가 기준" from the live quotes while 오늘 stood on
  // 12/1 with no word of the stalled collection. Loaded with the record, off the boot path.
  root.addEventListener?.('aio:historyLoaded', () => {
    const repaint = () => { try { root.document?.dispatchEvent(new root.CustomEvent('aio:quoteTopbar', { detail: {} })); } catch (_) {} };
    import('../domain/market/session/page-close.js').then(({ closeCollectionDelayText }) => {
      root._aioCloseCollectionDelay = () => { try { return closeCollectionDelayText(root._aioHistory, clock.now()); } catch (_) { return ''; } };
    }).catch(() => {}).finally(repaint);
  });
  loadQuoteBasis(root, clock.now);
  root._aioLatestCompletedSessionDate = (market = 'US') => latestCompletedSession(market, clock.now())?.date || null;
  // The portfolio stress panel (src/ui/panels/portfolio-stress.js) is imported by its lazy route component
  // (src/ui/components/portfolio-exposure.js), so its model is outside the boot bundle; the unused _aioKrIndexStress hook went.
  // The S&P 500 50/200-day averages come from the committed daily history, on the close basis; this is
  // their only writer (the browser fetches no 1-year S&P 500 chart for them).
  const applyHistoryMa = () => {
    const basis = latestCompletedUsSession(clock.now());
    const ma = spxMovingAveragesFromHistory(root._aioHistory, { asOf: basis?.date });
    if (!ma || !basis || ma.asOf !== basis.date) return;
    root._spxMA = { 50: ma[50], 200: ma[200] };
    root._spxMATs = Date.parse(`${ma.asOf}T00:00:00Z`);
    root._spxMASource = `public-data/history.json daily closes (${ma.asOf})`;
  };
  applyHistoryMa();
  // E2/LC-26: the single writer/reader for the signal score mode. The legacy toggle calls
  // `setSignalScoreMode`; both the native runtime reader and the legacy facade read it back
  // so the pill, the score input and the score hero share one revision. Persisted so a reload
  // does not silently revert a declared day mode to swing.
  let signalScoreMode = null;
  const getSignalScoreMode = () => {
    if (signalScoreMode == null) {
      let stored = null;
      try { stored = root?.localStorage?.getItem(SIGNAL_SCORE_MODE_STORAGE_KEY); } catch (_) {}
      signalScoreMode = normalizeSignalScoreMode(stored);
    }
    return signalScoreMode;
  };
  const setSignalScoreMode = (mode) => {
    signalScoreMode = normalizeSignalScoreMode(mode);
    try { root?.localStorage?.setItem(SIGNAL_SCORE_MODE_STORAGE_KEY, signalScoreMode); } catch (_) {}
    return signalScoreMode;
  };
  // The fast quote plane is evidence-gated upstream (scripts/ci-fast-plane-consumer-gate.mjs
  // derives marketData.fastQuotes.enabled). Read it per load so a promotion takes effect and a
  // revocation stops working without a reload; when it is unset or disabled the loader chain is
  // the durable snapshot alone, exactly as before.
  const snapshotLoader = createMarketSnapshotLoader({
    httpClient,
    clock,
    fastQuotesProvider: () => root?.AIO_PUBLIC_CONFIG?.marketData?.fastQuotes || null
  });
  let marketSnapshot = null;
  const snapshotEvidence = new Map();
  const aiRetriever = createEvidenceRetriever({ evidenceStore });
  // Lazy and cached: no knowledge artifact is fetched during application boot.
  // The compact index is loaded only on the first chat question and always
  // remains REFERENCE, separate from current market evidence.
  // The supplied-materials corpus is a lazy chunk (corpus-loader.js); the retriever awaits it with the index.
  const loadSuppliedMaterials = () => loadResearchCorpus().then((corpus) => corpus.SUPPLIED_MATERIALS_REFERENCE);
  // AIQ-0/AIQ-1: the legacy chat surfaces remain UI adapters, while planning and
  // dispatch ownership lives in one ESM orchestrator. This is deliberately created
  // beside the canonical evidence store so future tool adapters can consume the same
  // state without creating a second chat path.
  // v59.70 (2nd batch A, P4): the orchestrator (planning, research, answer publication) loads with the AI panel
  // (chat-loader.js `alongside` calls AIO_ARCH.loadAIOrchestrator), outside the boot module set. Until then the
  // facades below answer null; the panel's queued calls replay only after it is ready.
  let aiOrchestrator = null;
  let aiOrchestratorPending = null;
  let aiPolicy = null; // research/evidence.js and policy/conduct.js, read by the AIO_ARCH members below
  const loadAIOrchestrator = () => aiOrchestratorPending || (aiOrchestratorPending = Promise.all([
    import('../ai/orchestrator/answer-orchestrator.js'),
    import('../ai/retrieval/knowledge.js'),
    import('../ai/research/evidence.js'),
    import('../ai/policy/conduct.js')
  ]).then(([{ createAIAnswerOrchestrator }, { createAIKnowledgeRetriever }, evidence, conduct]) => {
    aiPolicy = { ...evidence, ...conduct };
    // S5 (ADR-0003): the AI retriever reads the index through the data layer's loader (revalidated: no-cache, and force so
    // the retriever's own retry after a failed or timed-out load really asks again).
    const knowledgeFetch = (url, init) => fetchImpl(url, { ...init, cache: 'no-cache' });
    const loadIndex = ({ signal } = {}) => loadJsonArtifact(knowledgeFetch, artifactUrl('knowledge/ai-retrieval-index.json'), { signal, force: true });
    const knowledgeRetriever = createAIKnowledgeRetriever({ loadIndex, suppliedMaterials: loadSuppliedMaterials });
    aiOrchestrator = createAIAnswerOrchestrator({ root, now: () => clock.now(), knowledgeRetriever, beforeDispatch: () => root?.AIO?.ensureResearchCorpus?.() });
    return aiOrchestrator;
  }).catch((error) => { aiOrchestratorPending = null; throw error; }));

  function ingestSnapshotEvidence(snapshot) {
    snapshotEvidence.clear();
    for (const quote of snapshot?.quotes || []) {
      const evidence = createEvidence({
        evidenceId: quote.evidenceId,
        metric: quote.metricId,
        value: quote.value,
        unit: quote.unit,
        sourceKind: 'market-snapshot',
        source: quote.source,
        observedAt: quote.observedAt,
        fetchedAt: quote.fetchedAt,
        lastSuccessfulAt: quote.lastSuccessfulAt,
        status: quote.quality === 'UNAVAILABLE' ? 'missing' : 'snapshot',
        allowedUse: 'reference',
        metadata: {
          instrumentId: quote.instrumentId,
          quality: quote.quality,
          session: quote.session,
          revision: snapshot.revision
        }
      });
      if (evidence.value != null) {
        evidenceStore.ingest(evidence);
        snapshotEvidence.set(quote.instrumentId, evidence);
      }
      const aliases = { '^VIX': 'vix', '^VIX3M': 'vix3m', '^VIX9D': 'vix9d' };
      const alias = aliases[quote.instrumentId];
      if (alias && evidence.value != null) {
        snapshotEvidence.set(alias, evidence);
        evidenceStore.ingest({ ...evidence, metric: alias });
      }
    }
  }

  const sentimentCommands = createSentimentCommands({ store });
  const syncSentiment = createSentimentOrchestrator({ provider: { readCurrent: runtimeReaders.readSentiment }, evidenceStore, store, commands: sentimentCommands, snapshotEvidence, clock });
  // The cross-route summary projection wrote #fg-score-big/#fg-score-val/#fg-rating-text/#vix-term-regime-text,
  // which no page creates any more (R705 dead-id scan), so the sync no longer paints anything itself.
  const syncSentimentProjection = (patch = null) => syncSentiment.sync(patch);
  const ingestSentiment = (patch = {}) => syncSentimentProjection(patch);
  const newsProvider = createNewsProvider({ read: runtimeReaders.readNews, readMeta: () => root?._serverDataMeta || {}, now: clock.now });
  const newsCommands = createNewsCommands({ store });
  const syncNews = createNewsOrchestrator({ provider: newsProvider, commands: newsCommands });
  const themesCommands = createThemesCommands({ store });
  // Themes data is assembled by the native provider from explicit runtime inputs;
  // legacy.readThemes remains a compatibility facade for non-cut-over consumers only.
  const syncThemes = createNormalizedSync({
    normalize: normalizeThemes,
    provider: createThemesProvider({
      readLiveData: () => root?._liveData || {},
      // v59.70 (data audit R1): no readHistory — the RRG point comes only from the produced rotation artifact.
      readRotationHistory: () => root?._serverDataMeta?.rotationHistory || null,
      readWeeklyPerf: () => root?._sectorWeeklyCache || {},
      readDefinitions: () => ({
        sectors: root?.RRG_SECTORS,
        subsectors: root?.RRG_SUBSECTORS,
        themes: root?.THEME_MAP,
        membershipPolicy: root?.THEME_MEMBERSHIP_POLICY
      }),
      readSelectedId: () => root?._currentThemeId || null,
      readScreenerRows: () => store?.getState?.()?.screener?.rows || [],
      now: clock.now
    }),
    commands: themesCommands
  });
  const entityCommands = createEntityCommands({ store });
  // Entity fundamentals use the bounded SEC current-facts projection; append-only
  // PIT observations stay outside the interactive payload.
  // — see src/data/providers/entity.js. id/quote/options remain legacy.readEntity projections.
  const entityProvider = createEntityProvider({ read: runtimeReaders.readEntity, httpClient, now: clock.now,
    readOnDemand: (symbol) => root?._aioOnDemandSymbol?.(symbol)?.sec || null }); // out-of-universe listings
  // The AI's public-facts reader asks for an out-of-universe US listing on demand (at most three per question,
  // the reader's own two-at-a-time cap) before reading, so a listed name outside the universe is not "no filings".
  if (root?.AIO) root.AIO.readPublicFundamentals = async (symbols = []) => {
    const first = await entityProvider.readFundamentals(symbols);
    const missing = (Array.isArray(symbols) ? symbols : []).map((symbol) => String(symbol || '').trim().toUpperCase())
      .filter((symbol) => symbol && !first[symbol] && !/\.K[SQ]$/.test(symbol)).slice(0, 3);
    if (!missing.length || typeof root?._aioRequestOnDemandSymbol !== 'function') return first;
    await Promise.all(missing.map((symbol) => root._aioRequestOnDemandSymbol(symbol)));
    return entityProvider.readFundamentals(symbols);
  };
  const syncEntity = createEntityOrchestrator({ provider: entityProvider, commands: entityCommands });
  // Only the ticker/fundamental pages read entity state, so boot and broadcast refreshes
  // skip the SEC fundamentals projection until one of them has been shown or a ticker selected.
  let entityConsumerSeen = false;
  // Called only after the router below exists; a deep link can open the ticker before pageShown is heard.
  const syncEntityForConsumers = () => {
    if (!entityConsumerSeen && /^(page-)?(ticker|fundamental)$/.test(String(router.active() || ''))) entityConsumerSeen = true;
    return entityConsumerSeen ? syncEntity.sync() : null;
  };
  const syncEntityOnDemand = (options) => { entityConsumerSeen = true; return syncEntity.sync(options); };
  const portfolioCommands = createPortfolioCommands({ store });
  // Personal holdings are read from the established AES-GCM `_AioVault` path
  // through runtimeReaders. Do not create a second consent-only/plaintext store.
  const syncPortfolio = createNormalizedSync({ provider: createPortfolioProvider({ read: runtimeReaders.readPortfolio }), normalize: normalizePortfolio, commands: portfolioCommands });
  const screenerCommands = createScreenerCommands({ store });
  // The saved-run archive and the run record (capture, replay) serve only the screener's 실행 and its run list, so they
  // load on the first such call, not with the boot bundle.
  let screenerArchive = null;
  const getScreenerArchive = () => screenerArchive || (screenerArchive = import('../storage/screener-runs.js')
    .then(({ createScreenerRunArchive }) => createScreenerRunArchive({ indexedDB: root?.indexedDB }))
    .catch((error) => { screenerArchive = null; throw error; })); // a failed load is tried again on the next call
  const screenRunRecords = () => import('../domain/screener/screen-run-record.js');
  // A definition's 맞춤 조건 are judged by the screener page's evaluator; `prepareRows` (from the page) puts each row's
  // verdicts on it before the run, so the run, its stored record and its replay judge the same verdicts.
  const screenerRunInput = (definition, { prepareRows = null } = {}) => {
    const state = store.getState()?.screener || {};
    const rows = typeof prepareRows === 'function' ? prepareRows(state.rows || []) : state.rows || [];
    return { definition, rows, snapshotId: state.snapshotId || 'unknown', providerSet: state.metadata?.source ? [state.metadata.source] : [], metadata: state.metadata || {} };
  };
  async function runScreenerDefinition(definition, options = {}) {
    const input = screenerRunInput(definition, options);
    const result = runScreen(input);
    const record = (await screenRunRecords()).captureScreenRun(input, result);
    let persistence;
    try { persistence = await (await getScreenerArchive()).put(record); }
    catch (error) { persistence = { status: 'memory-only', reason: error?.message || 'archive-unavailable' }; }
    // The definition travels with the result: the table's condition line reads the run's own conditions after 실행.
    return { ...result, definition, snapshotMetadata: record.metadata, persistence };
  }
  // P1165 (19 스크리너 작업 카드 / 12 U01): 실행 전 미리보기는 **선택한 정의**로 계산한다.
  // 실행(runScreenerDefinition)과 같은 rows·snapshotId를 입력으로 쓰되 capture/persist하지 않는다.
  // 그래야 같은 정의·같은 snapshot에서 preview와 execute의 판정 집합·건수가 같아진다.
  function previewScreenerDefinition(definition, options = {}) {
    const input = screenerRunInput(definition, options);
    const result = runScreen(input);
    return { ...result, snapshotMetadata: input.metadata, definition, preview: true };
  }
  // ARX-10: the native provider/orchestrator feeds the native screener renderer from the
  // published artifact + identity universe. Legacy SCREENER_DB/profile/watchlist helpers remain
  // compatibility boundaries for non-cut-over consumers; the native route does not read legacy
  // DOM projections.
  // The screener's regime label came from the legacy AIO.marketState (riskScore/cyclePhase), so it could
  // call the market '위험회피' while the 시장 상태 screen read '혼조'. The weight resolver now receives the screen's
  // overall verdict, translated onto its existing riskScore scale (one fixed point per verdict; '판정 보류' = no input).
  // The weights stay the fixed neutral model until a promotion record exists — only the candidate label follows.
  const REGIME_RISK_POINT = Object.freeze({ '부담 우세': 65, '다소 부담': 57.5, '혼조': 42.5, '다소 양호': 27.5, '양호 우세': 20 });
  const screenRegimeWeightInput = () => {
    try {
      const regime = readMarketRegime(root);
      const riskScore = regime?.available ? REGIME_RISK_POINT[regime.overall] : undefined;
      return riskScore == null ? null : { riskScore, riskLevel: '', vixBand: '', fgZone: '', cyclePhase: '', source: 'market-regime-overall', overall: regime.overall };
    } catch (_) { return null; }
  };
  root._aioScreenRegimeWeightInput = screenRegimeWeightInput; // the legacy _aioFactorWeights wrapper reads the same input
  const syncScreener = createScreenerOrchestrator({
    // 확장 (Russell 2000 + Nasdaq beyond the core) is the reader's remembered choice; its shard is first fetched
    // only while the screener route is showing, so another screen never pays for the download.
    provider: createScreenerProvider({
      httpClient,
      readLiveData: () => root?._liveData || {},
      readUniverseScope: () => readUniverseScope(root),
      allowExtendedFetch: () => {
        try { return String(store.getState()?.route || router.active() || '').replace(/^page-/, '') === 'screener'; } catch (_) { return false; }
      }
    }),
    commands: { ...screenerCommands, setData: (result, meta) => { const out = screenerCommands.setData(result, meta); announceInput(root, 'screenerRows'); return out; } },
    getState: () => store.getState(),
    ranker: computeFactorRanks,
    rankingContext: () => {
      const profileKey = typeof root?._aioGetActiveProfile === 'function' ? root._aioGetActiveProfile() : 'balanced';
      const profile = profileKey && root?.AIO_TRADER_PROFILES ? root.AIO_TRADER_PROFILES[profileKey] : null;
      const resolved = deriveFactorWeights({ marketState: screenRegimeWeightInput(), profile: profileKey === 'balanced' ? null : profile });
      // An explicit user profile is a requested model; the neutral default is
      // the versioned default model and keeps renormalizing over available factors.
      return { weights: resolved?.weights || null, weightsPolicy: resolved?.source === 'explicit-user-profile' ? 'explicit' : 'model-default', regimeLabel: resolved?.regimeLabel || null, now: clock.now() };
    },
    // The native path discards a dead run the same way the legacy wrapper does — the
    // hold (reason + requested/excluded weights) is published for the screener's hold banner
    // and the window state markers are cleared, so a failed re-rank never leaves the old
    // ranking displayed under the new selection on either surface.
    onRankingResult: (ranking, context) => {
      const profileKey = typeof root?._aioGetActiveProfile === 'function' ? root._aioGetActiveProfile() : null;
      if (ranking && ranking.available === false) {
        root._aioRankingHold = Object.freeze({
          at: Date.now(),
          reason: ranking.rankingUnavailableReason || 'ranking-unavailable',
          requestedProfile: profileKey || null,
          requestedFactorWeights: ranking.requestedFactorWeights || null,
          excludedFactorWeights: ranking.excludedFactorWeights || null,
          requestedWeightCoveragePct: ranking.requestedWeightCoveragePct ?? null,
          weightsPolicy: context?.weightsPolicy || null
        });
      } else {
        delete root._aioRankingHold;
        // The weights this ranking was requested with — the validation views compare the
        // stored model fingerprint against THIS model, so a selected profile never reads as validated.
        if (ranking?.requestedFactorWeights) root._aioRankingWeights = ranking.requestedFactorWeights;
      }
    }
  });
  const analysisCommands = createAnalysisCommands({ store });
  const syncAnalysis = createNormalizedSync({ provider: { readCurrent: runtimeReaders.readAnalysis }, normalize: normalizeAnalysis, commands: analysisCommands });

  const modules = {};
  modules.principles = createLazyPage({
    route: 'principles',
    loader: () => import('../ui/pages/principles.js'),
    factory: ({ createPrinciplesPage }) => createPrinciplesPage({ root, documentRef })
  });
  modules.masters = createLazyPage({
    route: 'masters',
    loader: () => import('../ui/pages/masters.js'),
    factory: ({ createMastersPage }) => createMastersPage({ root, documentRef })
  });
  modules.atlas = createLazyPage({
    route: 'atlas',
    loader: () => import('../ui/pages/atlas.js'),
    factory: ({ createAtlasPage }) => createAtlasPage({ root, documentRef })
  });
  modules.guide = createLazyPage({
    route: 'guide',
    loader: () => import('../ui/pages/guide.js'),
    factory: ({ createGuidePage }) => createGuidePage({ documentRef })
  });
  // The news surface models (AIO.buildNewsSurfaceModel) load beside the page: withNewsSelection() starts that load as the
  // page import starts and the page resolves after both. A failed load leaves the page without them.
  const withNewsSelection = () => { const ready = Promise.resolve(root?.AIO?.loadNewsSelection?.()).catch(() => null); return (page) => ready.then(() => page); };
  modules['market-news'] = createLazyPage({ route: 'market-news', loader: () => import('../ui/pages/news.js').then(withNewsSelection()), factory: ({ createNewsPage }) => createNewsPage({ root, documentRef, store, route: 'market-news' }) });
  modules.briefing = createLazyPage({ route: 'briefing', loader: () => import('../ui/pages/news.js').then(withNewsSelection()), factory: ({ createNewsPage }) => createNewsPage({ root, documentRef, store, route: 'briefing' }) });
  modules.macro = createLazyPage({ route: 'macro', loader: () => import('../ui/pages/market.js'), factory: ({ createMarketSlicePage }) => createMarketSlicePage({ documentRef, store, route: 'macro' }) });
  modules.charts = createLazyPage({ route: 'charts', loader: () => import('../ui/pages/charts.js'), factory: ({ createChartsPage }) => createChartsPage({ root, documentRef, store, route: 'charts' }) }); // 기술적 분석
  modules.fxbond = createLazyPage({ route: 'fxbond', loader: () => import('../ui/pages/market.js'), factory: ({ createMarketSlicePage }) => createMarketSlicePage({ documentRef, store, route: 'fxbond' }) });
  modules.breadth = createLazyPage({ route: 'breadth', loader: () => import('../ui/pages/market.js'), factory: ({ createMarketSlicePage }) => createMarketSlicePage({ documentRef, store, route: 'breadth' }) });
  modules.themes = createLazyPage({ route: 'themes', loader: () => import('../ui/pages/themes.js'), factory: ({ createThemesPage }) => createThemesPage({ documentRef, store, route: 'themes' }) });
  modules['theme-detail'] = createLazyPage({ route: 'theme-detail', loader: () => import('../ui/pages/themes.js'), factory: ({ createThemesPage }) => createThemesPage({ documentRef, store, route: 'theme-detail' }) });
  modules.sentiment = createLazyPage({ route: 'sentiment', loader: () => import('../ui/pages/sentiment.js'), factory: ({ createSentimentPage }) => createSentimentPage({ documentRef, evidenceStore, store }) });
  modules.ticker = createLazyPage({ route: 'ticker', loader: () => import('../ui/pages/entity.js'), factory: ({ createEntityPage }) => createEntityPage({ root, documentRef, store, route: 'ticker' }) });
  modules.fundamental = createLazyPage({ route: 'fundamental', loader: () => import('../ui/pages/entity.js'), factory: ({ createEntityPage }) => createEntityPage({ root, documentRef, store, route: 'fundamental' }) });
  modules.portfolio = createLazyPage({ route: 'portfolio', loader: () => import('../ui/pages/portfolio.js'), factory: ({ createPortfolioPage }) => createPortfolioPage({ root, documentRef, store }) });
  modules.screener = createLazyPage({
    route: 'screener',
    loader: () => import('../ui/pages/screener.js'),
    factory: ({ createScreenerPage }) => createScreenerPage({
      documentRef,
      store,
      root,
      workbench: Object.freeze({
        getDefaultScreens: api.getDefaultScreenerScreens,
        setSavedScreens: api.setScreenerSavedScreens,
        run: api.runScreenerDefinition,
        preview: api.previewScreenerDefinition,
        list: api.listScreenerRuns,
        replay: api.replayScreenerRun,
        remove: api.deleteScreenerRun
      }),
      readLiveData: () => root?._liveData || {},
      readWatchlist: () => root?._aioWatchlistGet?.() || [],
      readAliases: () => root?.SCR_KEYWORD_ALIASES || {},
      onTicker: (symbol) => openTickerFrom(root, 'screener', symbol),
      onWatchlistToggle: (symbol) => root?._aioWLToggle?.(symbol),
      onProfileChange: (profile) => profile ? syncScreenerData() : null,
      onUniverseScopeChange: () => syncScreenerData() // v57.81
    })
  });
  modules.home = createLazyPage({ route: 'home', loader: () => import('../ui/pages/analysis.js'), factory: ({ createAnalysisPage }) => createAnalysisPage({ root, documentRef, store, route: 'home' }) });
  // The 시장 상태 board (market-regime.js and its tree) is the signal route's own code; 오늘 and 차트 do not load it.
  modules.signal = createLazyPage({ route: 'signal', loader: () => import('../ui/pages/analysis.js').then((page) => page.loadRegimeBoard().then((board) => ({ ...page, renderRegimePage: board.renderRegimePage }))), factory: ({ createAnalysisPage, renderRegimePage }) => createAnalysisPage({ root, documentRef, store, route: 'signal', renderRegimePage }) });
  // `technical` is a derived view of 기술적 분석 (AIO_ROUTE_REGISTRY canonical technical → charts); the
  // chart it held is the charts route's analysis slot, so the route has no page module of its own.
  const router = createLifecycleRouter({ root: eventTarget, registry: createRouteRegistry({ modules }), context: { store, evidenceStore, legacy, clock, documentRef, runtimeRoot: root } });

  // Every legacy refresh cycle (aio:refresh:done) used to re-download and re-validate screener.json
  // (2.6 MB) + universe + validation although the artifact changes on a multi-hour cadence. A refresh cycle
  // now re-reads the artifacts only when the cycle was forced, no rows are held (failed/empty read), or the
  // last artifact read is older than the legacy server-data reload interval; otherwise it re-derives rows
  // from the held artifacts plus current live quotes (refresh:false), exactly like the live-quote path.
  const SCREENER_ARTIFACT_RECHECK_MS = 30 * 60 * 1000;
  let screenerArtifactReadAt = null;
  // A quote-only re-derivation rebuilds every row (about 5,000 with the 확장 shard), and a newer sync used to
  // discard an older one only after both had done that work. A refresh:false request that arrives while a sync is
  // running now waits and joins one follow-up run, which still reads the newest live quotes; artifact reads
  // (refresh:true) start at once as before.
  let screenerSyncRunning = null;
  let screenerSyncQueued = null;
  // v58.80 (first-users bundle 3): the screener rows' load state in the shared words (data-state.js). Store status
  // 'unavailable' meant both "not answered yet" and "the read failed", so 테마 read "28개 중 0개" on a slow phone.
  const screenerRowCount = () => { try { return (store.getState()?.screener?.rows || []).length; } catch (_) { return 0; } };
  function startScreenerSync({ scope, refresh, quotesOnly = false }) {
    if (refresh) screenerArtifactReadAt = clock.now();
    if (refresh && !screenerRowCount()) root.__aioScreenerLoadState = 'loading';
    const run = syncScreener.sync({ scope, refresh, quotesOnly }).then((result) => {
      if (refresh || screenerRowCount()) root.__aioScreenerLoadState = screenerRowCount() ? 'ready' : 'failed';
      if (result) {
        eventTarget.dispatchEvent(new CustomEvent('aio:nativeScreenerReady', { detail: result }));
      }
      return result;
    }, (error) => { if (!screenerRowCount()) root.__aioScreenerLoadState = 'failed'; throw error; });
    screenerSyncRunning = run;
    const settle = () => { if (screenerSyncRunning === run) screenerSyncRunning = null; };
    run.then(settle, settle);
    return run;
  }
  // quotesOnly: a live-quote tick, which lets the provider reuse every row whose quote did not change. A joined run
  // stays quotes-only only when every request it stands for was.
  function syncScreenerData({ scope = router.activeScope(), refresh = true, quotesOnly = false } = {}) {
    if (refresh || !screenerSyncRunning) return startScreenerSync({ scope, refresh, quotesOnly: !refresh && quotesOnly });
    if (screenerSyncQueued) {
      screenerSyncQueued.scope = scope;
      screenerSyncQueued.quotesOnly = screenerSyncQueued.quotesOnly && quotesOnly;
      return screenerSyncQueued.promise;
    }
    const queued = { scope, quotesOnly, promise: null };
    screenerSyncQueued = queued;
    queued.promise = (async () => {
      while (screenerSyncRunning) await screenerSyncRunning.then(() => {}, () => {});
      if (screenerSyncQueued === queued) screenerSyncQueued = null;
      return startScreenerSync({ scope: queued.scope, refresh: false, quotesOnly: queued.quotesOnly });
    })();
    return queued.promise;
  }

  const requiredMarketSymbols = Object.freeze([...new Set(Object.values(PAGE_DATA_TIMELINE_CONTRACTS)
    .flat()
    .filter((contract) => contract.required && contract.marketRevision && contract.id.startsWith('market.'))
    .map((contract) => contract.id.slice('market.'.length)))].sort());

  function getRuntimeObservationCatalog() {
    return runtimeReaders.readObservationCatalog(store.getState());
  }

  function getCanonicalMarketRevision(catalog = getRuntimeObservationCatalog()) {
    const browserBatch = root?.AIO?._quoteBatchEpoch || null;
    const batchSymbols = new Set(Array.isArray(browserBatch?.symbols) ? browserBatch.symbols : []);
    const completeBrowserBatch = !!browserBatch?.revision
      && requiredMarketSymbols.every((symbol) => batchSymbols.has(symbol))
      && requiredMarketSymbols.every((symbol) => catalog[`market.${symbol}`]?.revision === browserBatch.revision);
    if (completeBrowserBatch) return browserBatch.revision;
    return marketSnapshot?.revision || root?._serverDataMeta?.marketSnapshotRevision || null;
  }

  function getPageDataTimelineState(route) {
    const catalog = getRuntimeObservationCatalog();
    return evaluatePageDataTimeline(route, catalog, { now: clock.now(), marketRevision: getCanonicalMarketRevision(catalog) });
  }

  function getPageDataTimelineAudit() {
    const catalog = getRuntimeObservationCatalog();
    return auditPageDataTimelines(catalog, { now: clock.now(), marketRevision: getCanonicalMarketRevision(catalog) });
  }

  function start() {
    let disposed = false;
    const stopInterpretationStore = registerInterpretationStore(root, store); // One row source for the shared interpretation
    const stopColorTheme = documentRef?.body && root?.getComputedStyle ? installColorTheme(root, documentRef) : () => {};
    const stopLoadFailureNotice = installLoadFailureNotice(root, documentRef); // history.json / data.json did not arrive
    // Web search is automatic through the shared Worker; drop the old opt-out and retired personal search keys.
    try { ['aio_web_search_enabled', 'aio_google_cse_key', 'aio_google_cse_cx', 'aio_perplexity_key'].forEach((key) => root.localStorage?.removeItem(key)); } catch (_) { /* storage unavailable */ }
    // The personal data-provider keys and the personal AI key are never read; drop their stored values.
    try {
      ['aio_claude_api_key', 'aio_rss2json_key', 'aio_av_key', 'aio_finnhub_key', 'aio_fred_key', 'aio_td_key', 'aio_fmp_key',
        'aio_newsdata_key', 'aio_bok_key', 'aio_kosis_key', 'aio_fred_relay_consent'].forEach((key) => root.localStorage?.removeItem(key));
    } catch (_) { /* storage unavailable */ }
    const stopConnectionPanel = installConnectionPanel(root, documentRef);
    const stopAskPanel = installAskPanel(root, documentRef);
    const stopResponsiveShell = documentRef?.querySelector ? installResponsiveShell(root, documentRef) : () => {};
    const deferredTasks = createDeferredTaskQueue({
      setTimeoutImpl: root?.setTimeout?.bind(root) || globalThis.setTimeout.bind(globalThis),
      clearTimeoutImpl: root?.clearTimeout?.bind(root) || globalThis.clearTimeout.bind(globalThis)
    });
    const compatibilityEvents = createCompatibilityEventAdapter({ root, eventTarget, now: clock.now });
    const currentRouteId = () => { try { return String(store.getState()?.route || router.active() || '').replace(/^page-/, ''); } catch (_) { return ''; } };
    const criticalData = createCriticalDataGate({
      isReady: () => coreReadsSettled(root),
      subscribe: (check) => {
        const stopServer = legacy.on('aio:serverDataLoaded', check);
        const stopHistory = compatibilityEvents.on('aio:historyLoaded', check);
        // A failed read settles the gate too (critical-data-gate.js coreReadsSettled).
        const failedEvents = ['aio:serverDataFailed', 'aio:historyFailed'];
        failedEvents.forEach((name) => root?.addEventListener?.(name, check));
        return () => { stopServer(); stopHistory(); failedEvents.forEach((name) => root?.removeEventListener?.(name, check)); };
      },
      schedule: (task, ms) => deferredTasks.defer(task, ms)
    });
    const syncScreenerAfterCriticalData = () => criticalData.run(() => syncScreenerData(), { now: ROWS_FIRST_ROUTES.has(currentRouteId()) });
    const emitDataTimelineUpdated = coalesceMicrotask((reason = 'state-updated') => {
      try {
        eventTarget.dispatchEvent(new CustomEvent('aio:dataTimelineUpdated', { detail: { reason, audit: getPageDataTimelineAudit() } }));
      } catch (_) {}
    }, { isActive: () => !disposed });
    // The legacy snapshot/DOM shell already provides the first paint.
    // Keep only the small decision-state projections on the critical path;
    // news/entity/themes/portfolio/screener hydration is staged after the
    // interactive boot window so large normalization passes cannot become a
    // single long task before the user can navigate.
    syncSentimentProjection();
    syncAnalysis.sync();
    const deferredStartupSyncs = [
      () => syncNews.sync(),
      () => syncThemes.sync(),
      () => syncEntityForConsumers(),
      () => syncPortfolio.sync(),
      // Server hydration commonly finishes before the staged startup reaches
      // this task. Do not rebuild and refetch that same universe a second time.
      () => store.getState()?.screener?.rows?.length ? null : syncScreenerAfterCriticalData()
      // The AI reference corpus is no longer prefetched here; chat-loader.js asks for it when a pointer
      // or focus reaches an AI control, and the AI dispatch awaits it either way.
    ];
    let deferredStartupIndex = 0;
    const runDeferredStartupSync = () => {
      const task = deferredStartupSyncs[deferredStartupIndex++];
      if (!task) return;
      try {
        const result = task();
        if (result && typeof result.catch === 'function') result.catch(() => {});
      } catch (_) {}
      deferredTasks.defer(runDeferredStartupSync, 0);
    };
    deferredTasks.defer(runDeferredStartupSync, 2300);
    // RM-02: aio:liveQuotes previously ran 6 independent listeners (one dispatch each,
    // any of which could be redundant if quotes ticked again before the previous
    // dispatch's subscribers finished reacting). Coalesce them into one microtask-
    // batched flush: repeated aio:liveQuotes firings before the microtask runs collapse
    // into a single pass over all 6 syncs instead of one pass per firing.
    const flushLiveQuoteSyncs = coalesceMicrotask(async () => {
      await Promise.allSettled([
        Promise.resolve().then(() => syncSentimentProjection()),
        Promise.resolve().then(() => syncThemes.sync()),
        Promise.resolve().then(() => syncEntityForConsumers()),
        Promise.resolve().then(() => syncPortfolio.sync()),
        Promise.resolve().then(() => syncAnalysis.sync())
      ]);
      if (!disposed) emitDataTimelineUpdated('live-quotes');
    }, { isActive: () => !disposed });
    const stopQuotes = legacy.on('aio:liveQuotes', flushLiveQuoteSyncs);
    const stopRefresh = compatibilityEvents.on('aio:refresh:done', syncSentimentProjection);
    const stopHistory = compatibilityEvents.on('aio:historyLoaded', syncSentimentProjection);
    const stopSentiment = legacy.on('aio:sentimentUpdated', syncSentimentProjection);
    const stopNews = legacy.on('aio:newsUpdated', syncNews.sync);
    const stopNewsRefresh = compatibilityEvents.on('aio:refresh:done', syncNews.sync);
    // data.json arrived. The verdict projections run at once; each larger pass then starts in a task of its own.
    // They used to run back to back in one microtask chain, which undid the staging above the moment data.json
    // landed: one task of about a second on a desktop and several on a phone, with no input or paint in between.
    const serverArtifactSyncs = [
      () => syncNews.sync(),
      () => syncThemes.sync(),
      () => syncEntityForConsumers(),
      () => syncPortfolio.sync(),
      () => syncScreenerAfterCriticalData(),
      () => loadFreshnessLedgers(root) // The producer ledgers behind every freshness badge
    ];
    const syncServerArtifactConsumers = coalesceMicrotask(async () => {
      const settle = (run) => { try { return Promise.resolve(run()).catch(() => {}); } catch (_) { return Promise.resolve(); } };
      const pending = [settle(() => syncSentimentProjection()), settle(() => syncAnalysis.sync())];
      for (const run of serverArtifactSyncs) {
        await yieldToMain();
        if (disposed) return;
        pending.push(settle(run));
      }
      await Promise.all(pending);
      if (!disposed) emitDataTimelineUpdated('server-data');
    }, { isActive: () => !disposed });
    const stopServerMarketData = legacy.on('aio:serverDataLoaded', syncServerArtifactConsumers);
    const stopThemesRefresh = compatibilityEvents.on('aio:refresh:done', syncThemes.sync);
    const stopRotationDetail = legacy.on('aio:rotationDetailLoaded', syncThemes.sync); // Series arrived after data.json
    const stopThemeDetail = legacy.on('aio:themeDetailShown', syncThemes.sync);
    const stopEntityRefresh = compatibilityEvents.on('aio:refresh:done', syncEntityForConsumers);
    const stopEntityChanged = legacy.on('aio:entityChanged', syncEntity.sync);
    // A selected ticker outside the core quote list (e.g. most KR names) had no
    // quote request at all, so its page stayed "—" forever. Register it and request it once;
    // when quotes arrive while the ticker route is active, re-derive the entity and overview.
    const requestSelectedTickerQuote = (event) => {
      const id = String(event?.detail?.id || '').trim().toUpperCase();
      if (!id || event?.detail?.source !== 'ticker-selection' || root?._liveData?.[id]?.price != null) return;
      if (typeof root?.AIO?.registerLiveSymbol === 'function') root.AIO.registerLiveSymbol(id, { reason: 'ticker-selection' });
      // The active summary owns one quote + history request through the existing provider.
      if (String(router.active() || '').replace(/^page-/, '') === 'ticker' && typeof root?._aioFetchYahooChartData === 'function') return;
      if (typeof root?.fetchLiveQuotes === 'function') Promise.resolve().then(() => root.fetchLiveQuotes([id])).catch(() => {});
    };
    const stopTickerQuoteRequest = legacy.on('aio:entityChanged', requestSelectedTickerQuote);
    // "?" term tooltips open on hover, focus or tap and stay inside the viewport.
    const stopTermTooltips = installTermTooltips(documentRef, { root });
    const stopValueBasis = installValueBasis(documentRef, { root }); // P1643
    const stopTermMarks = installTermMarks(documentRef, { root }); // Review (2b): first-use term marks in reading text
    const stopTickerQuotes = legacy.on('aio:liveQuotes', () => {
      if (disposed || String(router.active() || '').replace(/^page-/, '') !== 'ticker') return;
      const id = String(root?._currentTickerId || '').trim().toUpperCase();
      if (!id || root?._liveData?.[id]?.price == null) return;
      syncEntity.sync();
    });
    const normalizeShownRoute = (event) => {
      const detail = event?.detail;
      const route = typeof detail === 'string' ? detail : detail?.pageId || detail?.route || router.active();
      return String(route || '').replace(/^page-/, '');
    };
    const onCurrentRouteShown = (routes, sync, { withScope = false } = {}) => (event) => {
      const shownRoute = normalizeShownRoute(event);
      if (!routes.has(shownRoute)) return;
      queueMicrotask(() => {
        if (disposed || router.active() !== shownRoute) return;
        const scope = router.activeScope();
        return withScope ? sync({ scope }) : sync();
      });
    };
    const stopEntityShown = legacy.on('aio:pageShown', onCurrentRouteShown(new Set(['ticker', 'fundamental']), syncEntityOnDemand, { withScope: true }));
    const stopPortfolioShown = legacy.on('aio:pageShown', onCurrentRouteShown(new Set(['portfolio']), syncPortfolio.sync));
    const stopPortfolioChanged = legacy.on('aio:portfolioChanged', syncPortfolio.sync);
    // Perf: the screen re-entry uses the same held/due rule as a refresh cycle, so a revisit inside the
    // 30-minute window re-derives rows from the held artifacts instead of re-downloading screener.json + universe +
    // validation. A forced (manual) refresh cycle still re-reads them through aio:refresh:done below.
    const screenerArtifactReadDue = () => !store.getState()?.screener?.rows?.length
      || screenerArtifactReadAt == null || clock.now() - screenerArtifactReadAt >= SCREENER_ARTIFACT_RECHECK_MS;
    const stopScreenerRefresh = compatibilityEvents.on('aio:refresh:done', (event) => {
      const forced = event?.detail?.forceRefresh === true;
      // A manual refresh also drops the held validation/fiscal artifacts (maxAgeMs up to 6h) so a remounted
      // tab reads the newly published files instead of the pre-refresh copies.
      if (forced && typeof root.fetch === 'function') clearArtifactCache(stableFetcher(root), { abortInFlight: false });
      const due = forced || screenerArtifactReadDue();
      // A quotes-only run (the screener's own visible-row request) re-derives nothing here: quotes that arrived were
      // already announced by aio:liveQuotes below, and a run that got none (offline, unquoted 확장 names) changed
      // nothing. Re-deriving on it rebuilt every row after every visible-row request and its retries.
      const keys = Array.isArray(event?.detail?.keys) ? event.detail.keys : [];
      if (!due && keys.length && keys.every((key) => key === 'quotes')) return null;
      return syncScreenerData({ refresh: due });
    });
    // Live prices reach the table at once through the page's own liveRow overlay; this re-derivation only refreshes the
    // ranking/screen state for rows whose quote changed. Each run re-ranks the whole universe (~5,000 rows in 확장),
    // so ticks inside one window share a single trailing run instead of one run per tick (visible-row requests, their
    // retries and the global refresh land seconds apart).
    const SCREENER_QUOTE_DERIVE_MIN_MS = 10000;
    let screenerQuoteDeriveAt = -Infinity;
    let screenerQuoteDerivePending = false;
    const runScreenerQuoteDerive = () => {
      screenerQuoteDerivePending = false;
      if (String(store.getState()?.route || router.active() || '').replace(/^page-/, '') !== 'screener') return null;
      screenerQuoteDeriveAt = clock.now();
      return syncScreenerData({ refresh: false, quotesOnly: true });
    };
    const stopScreenerQuotes = legacy.on('aio:liveQuotes', () => {
      if (String(store.getState()?.route || router.active() || '').replace(/^page-/, '') !== 'screener' || screenerQuoteDerivePending) return null;
      const wait = screenerQuoteDeriveAt + SCREENER_QUOTE_DERIVE_MIN_MS - clock.now();
      if (wait <= 0) return runScreenerQuoteDerive();
      screenerQuoteDerivePending = true;
      deferredTasks.defer(runScreenerQuoteDerive, wait);
      return null;
    });
    const stopScreenerShown = legacy.on('aio:pageShown', onCurrentRouteShown(new Set(['screener']), ({ scope }) => syncScreenerData({ scope, refresh: screenerArtifactReadDue() }), { withScope: true }));
    // A rows-first screen reads the rows unless held: a read dropped by navigation (its scope ended) left it empty till the next refresh.
    const stopRowsFirstShown = legacy.on('aio:pageShown', onCurrentRouteShown(new Set([...ROWS_FIRST_ROUTES].filter((route) => route !== 'screener')), () => (store.getState()?.screener?.rows?.length ? null : syncScreenerData())));
    const stopAnalysisRefresh = compatibilityEvents.on('aio:refresh:done', syncAnalysis.sync);
    const stopAnalysisChanged = legacy.on('aio:entityChanged', syncAnalysis.sync);
    const stopAnalysisShown = legacy.on('aio:pageShown', onCurrentRouteShown(new Set(['home', 'signal', 'charts']), syncAnalysis.sync));
    // One folded 데이터 출처 note per screen.
    // The index strip on 오늘 loads with the route (lazy chunk; the boot module set stays unchanged).
    const renderIndexStrip = () => import('../ui/components/home-index-strip.js').then(({ renderHomeIndexStrip }) => renderHomeIndexStrip({ documentRef, root })).catch(() => {});
    const stopSourcesShown = legacy.on('aio:pageShown', (event) => { const route = normalizeShownRoute(event); queueMicrotask(() => { if (disposed) return; renderPageSources(documentRef, route); if (route === 'home') { syncHomeQuoteRow({ documentRef, root }); renderIndexStrip(); } }); });
    // Inputs landing repaint the fold and re-derive the row-reading projections (route-inputs.js, lazy: one render on attach).
    let stopSourcesInputs = () => {};
    const repaintSources = () => { if (!disposed) renderPageSources(documentRef, String(router.active() || '').replace(/^page-/, '')); };
    import('../ui/route-inputs.js').then(({ attachShellInputs }) => { if (!disposed) stopSourcesInputs = attachShellInputs(root, repaintSources, () => { syncThemes.sync(); syncEntityForConsumers(); }, () => { if (!disposed) syncHomeQuoteRow({ documentRef, root }); }); }).catch(() => {});
    queueMicrotask(() => { if (disposed) return; const initial = String(router.active() || '').replace(/^page-/, ''); renderPageSources(documentRef, initial); if (initial === 'home') { syncHomeQuoteRow({ documentRef, root }); renderIndexStrip(); } });
    // E2/LC-26: a mode change is a score input change, so re-derive the analysis slice instead of
    // leaving the hero on the previous mode until the next refresh cycle. Deliberately its own
    // event (not `aio:refresh:done`) so toggling the pill does not re-run every route provider.
    const stopAnalysisModeChange = compatibilityEvents.on('aio:signalScoreModeChanged', syncAnalysis.sync);
    // Score inputs that land after boot (history.json MA fallback, F&G / put-call / HY spread) re-derive
    // the analysis slice; otherwise the hero stays 'held' on the boot-time snapshot until the next refresh.
    // The record lands inside the classic loader's json() continuation with its other listeners; on a 4x-slowed phone the
    // 오늘 face painted in that same task (1.2-1.6 s). The re-derivation runs in its own task right after.
    const stopAnalysisHistory = compatibilityEvents.on('aio:historyLoaded', () => { deferredTasks.defer(() => { if (!disposed) { applyHistoryMa(); syncAnalysis.sync(); } }, 0); });
    const stopAnalysisSentiment = legacy.on('aio:sentimentUpdated', syncAnalysis.sync);
    const stopAnalysisSnapshot = legacy.on('aio:marketSnapshot', syncAnalysis.sync); // Late canonical quotes are analysis inputs.
    const stopShown = legacy.on('aio:navigationCommitted', (event) => {
      // The store route follows the router's single committed result, so
      // DOM, router, scope, and canonical state move together on one navigation.
      const committed = event?.detail?.routeId || router.active();
      if (committed) store.dispatch({ type: 'route/changed', payload: committed });
    });
    const stopTimelineStore = store.subscribe(() => emitDataTimelineUpdated('store-updated'));
    // Late history/snapshot inputs update the native reference immediately;
    // re-project the market pulse from that same committed analysis revision too.
    let pulseAnalysis = store.getState()?.analysis;
    let pulseProjectionQueued = false;
    const stopPulseProjection = store.subscribe(() => {
      const analysis = store.getState()?.analysis;
      if (analysis === pulseAnalysis) return;
      pulseAnalysis = analysis;
      if (pulseProjectionQueued) return;
      pulseProjectionQueued = true;
      queueMicrotask(() => {
        pulseProjectionQueued = false;
        if (disposed) return;
        try { root.updateMarketPulse?.(); } catch (_) {}
      });
    });
    const refreshStaleActivePage = () => {
      emitDataTimelineUpdated('freshness-watchdog');
      if (documentRef?.visibilityState === 'hidden') return;
      const route = String(store.getState()?.route || router.active() || '').replace(/^page-/, '');
      if (!route) return;
      const timeline = getPageDataTimelineState(route);
      if ((timeline.status === 'PARTIAL' || timeline.status === 'BLOCKED') && typeof root?._aioRefreshPageData === 'function') {
        try { root._aioRefreshPageData(route); } catch (_) {}
      }
    };
    const timelineWatchdog = setInterval(refreshStaleActivePage, 5 * 60 * 1000);
    const onVisibilityTimelineCheck = () => {
      if (documentRef?.visibilityState !== 'hidden') refreshStaleActivePage();
    };
    documentRef?.addEventListener?.('visibilitychange', onVisibilityTimelineCheck);
    // The skip link moves focus without writing '#main-content' into the route hash — that
    // hash reloaded as a route named 'main-content' and showed an empty page.
    const onSkipLink = (event) => {
      const link = event.target?.closest?.('a.skip-link');
      const target = link && documentRef.getElementById('main-content');
      if (!target) return;
      event.preventDefault();
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.focus();
    };
    documentRef?.addEventListener?.('click', onSkipLink);
    installLayers({ root });
    let stopAfterBoot = () => {};
    let afterBootWanted = true;
    import('./after-boot.js').then(({ installAfterBoot }) => { if (afterBootWanted) stopAfterBoot = installAfterBoot({ root, documentRef }); }).catch(() => {});
    if (root?.location?.hash === '#main-content') {
      try { root.history?.replaceState?.(root.history.state, '', `${root.location.pathname}${root.location.search}`); } catch (_) {}
    }
    // W00-B: the initial route commits through the same typed boundary. router.start()
    // first so observers of aio:navigationCommitted see the very first commit.
    const stopPageViews = installPageViews({ root, documentRef });
    const stopHubTabs = installRouteHubTabs({ root, documentRef, activeRoute: () => router.active(), storage: (() => { try { return root.localStorage; } catch (_) { return null; } })() }); // 8-screen IA
    // v59.68 (owner 2026-11-03, "cut helper text"): the per-screen principles fold left the screens;
    // the lessons stay in 리서치 라이브러리 (domain/guide/lessons.js).
    const stopScrollMemory = installRouteScrollMemory({ root, documentRef, activeRoute: () => router.active() }); // Back restores scroll
    const stopShellOverlays = installShellOverlays({ root, documentRef }); // banner/disclaimer offsets, glossary backdrop
    installScreenShortcuts({ root, documentRef }); // ? help rows and 1..8 keys from ROUTE_HUBS
    // 오늘 index cards → that index's chart in 기술적 분석's analysis slot. v58.75: stock-chart.js loads with the
    // charts route instead of the boot module set; the click imports it (the same chunk the route needs anyway). If the
    // import fails, the request is set the way openMarketChart sets it and the route renders it when it loads.
    root.aioOpenMarketChart = (symbol) => import('../ui/components/stock-chart.js')
      .then(({ openMarketChart }) => openMarketChart(root, symbol))
      .catch(() => { requestChart(root, String(symbol || 'SPY').toUpperCase()); root.showPage?.('charts'); });
    const releaseChartAction = registerActions({ aioOpenMarketChart: root.aioOpenMarketChart }, root);
    // The classic showPage and back/forward handler (js/aio-core.js) call this after each address change.
    root._aioSyncKnowledgeRouteContext = () => syncKnowledgeRouteContext(root);
    root._aioSyncKnowledgeRouteContext();
    const initialRoute = resolveInitialRoute({ root });
    router.start();
    if (!router.active()) {
      router.transition(initialRoute, { source: 'initial-load', directEntry: true });
      if (store.getState()?.route == null) {
        const committedInitial = router.active() || initialRoute;
        if (committedInitial) store.dispatch({ type: 'route/changed', payload: committedInitial });
      }
    }
    if (root?._serverDataMeta) queueMicrotask(syncServerArtifactConsumers);
    let navigation = legacy.installNavigation(router);
    const retryNavigation = () => {
      if (!disposed && !navigation.installed) navigation = legacy.installNavigation(router);
    };
    queueMicrotask(retryNavigation);
    deferredTasks.defer(retryNavigation, 0);
    // A01: the snapshot is (re)loaded whenever the server artifacts announce a different snapshot revision, so a
    // long-open tab moves canonical quotes, evidence and the store to the new producer revision together. Only the
    // newest request commits, and an older snapshot never replaces a newer one.
    let snapshotRequest = 0;
    let snapshotPending = 0;
    const loadSnapshot = () => {
      const ticket = ++snapshotRequest;
      snapshotPending += 1;
      // `adopted`: this read put a newer snapshot on the screens. A superseded read, an older snapshot and the same
      // snapshot again are answers with nothing new, which the refresh line must not call an update.
      return snapshotLoader.load().finally(() => { snapshotPending -= 1; }).then((result) => {
        if (!result.ok) return { ...result, adopted: false };
        if (disposed || ticket !== snapshotRequest) return { ...result, adopted: false, kept: 'superseded' };
        const nextAt = Date.parse(result.snapshot?.generatedAt || '') || 0;
        const currentAt = Date.parse(marketSnapshot?.generatedAt || '') || 0;
        if (marketSnapshot && nextAt && currentAt && nextAt < currentAt) return { ...result, adopted: false, kept: 'older' };
        const newer = !marketSnapshot || !nextAt || !currentAt || nextAt > currentAt;
        commitSnapshot(result);
        return { ...result, adopted: newer, kept: newer ? null : 'same' };
      });
    };
    const reloadSnapshotOnRevision = () => {
      const announced = root?._serverDataMeta?.marketSnapshotRevision || null;
      // v58.77 (pipeline audit RUNTIME-01): a tab whose first snapshot read failed (503) has no snapshot to compare, so it
      // retried never; any announced revision now retries it, one request at a time.
      if (disposed || !announced) return;
      if (marketSnapshot ? announced !== marketSnapshot.revision : snapshotPending === 0) loadSnapshot().catch(() => {});
    };
    const stopSnapshotRevision = legacy.on('aio:serverDataLoaded', reloadSnapshotOnRevision);
    // Extend the official release schedule from the producer artifact (refreshed with each server data load).
    const mergeMacroCalendar = () => { if (!disposed) applyProducedMacroCalendar(root).catch(() => {}); };
    const stopMacroCalendar = legacy.on('aio:serverDataLoaded', mergeMacroCalendar);
    mergeMacroCalendar();
    function commitSnapshot(result) {
      {
        marketSnapshot = result.snapshot;
        ingestSnapshotEvidence(marketSnapshot);
        store.dispatch({ type: 'market/snapshot', payload: marketSnapshot });
        applyMarketSnapshotToLegacy(root, marketSnapshot, { sourceId: result.source });
        syncSentimentProjection();
        syncAnalysis.sync(); // The ready path also works when the host has no event bridge.
        emitDataTimelineUpdated('market-snapshot');
      }
    }
    // The first read waits for public-config.json: the boot fallback config has no marketData.fastQuotes, and nothing
    // else loads the published one before the AI panel opens. A config slower than 3 s does not hold the first snapshot
    // back; the loader resolves its sources per read, so the next read has the fast plane.
    const configLoaded = typeof root?.AIO?.loadPublicConfig === 'function' && !root.AIO_PUBLIC_CONFIG?._loaded ? new Promise((resolve) => {
      const timer = setTimeout(resolve, 3000);
      Promise.resolve(root.AIO.loadPublicConfig()).catch(() => null).then(() => { clearTimeout(timer); resolve(); });
    }) : null;
    const ready = (configLoaded ? configLoaded.then(loadSnapshot) : loadSnapshot()).catch((error) => ({ ok: false, error: error?.message || 'snapshot_loader_failed' }));
    // The scheduler's marketSnapshot task (src/app/refresh-scheduler.js) calls this every 5 minutes while a US or KR
    // session is open and the tab is visible; the fast plane is republished by the Worker on the same cadence.
    root._aioReloadMarketSnapshot = () => loadSnapshot().then((result) => ({
      ok: !!result?.ok, updated: !!result?.ok && result.adopted === true, kept: result?.kept || null,
      status: result?.ok ? 'loaded' : 'failed', error: result?.ok ? '' : (result?.error || 'snapshot_load_failed')
    }));
    const stop = () => {
      if (disposed) return;
      disposed = true;
      stopColorTheme();
      stopLoadFailureNotice();
      stopConnectionPanel();
      stopAskPanel();
      stopResponsiveShell();
      stopPageViews();
      deferredTasks.stop();
      navigation.restore();
      stopQuotes();
      stopRefresh();
      stopHistory();
      stopSentiment();
      stopNews();
      stopNewsRefresh();
      stopServerMarketData();
      stopRowsFirstShown();
      criticalData.dispose();
      stopSnapshotRevision();
      if (root) delete root._aioReloadMarketSnapshot;
      stopMacroCalendar();
      stopThemesRefresh();
      stopRotationDetail();
      stopThemeDetail();
      stopEntityRefresh();
      stopEntityChanged();
      stopTickerQuoteRequest();
      stopTickerQuotes();
      stopTermTooltips();
      stopValueBasis();
      stopTermMarks();
      stopEntityShown();
      stopPortfolioShown();
      stopPortfolioChanged();
      stopScreenerRefresh();
      stopScreenerQuotes();
      stopScreenerShown();
      stopAnalysisRefresh();
      stopAnalysisChanged();
      stopAnalysisShown();
      stopSourcesShown();
      stopSourcesInputs();
      stopAnalysisModeChange();
      stopAnalysisHistory();
      stopAnalysisSentiment();
      stopAnalysisSnapshot();
      stopShown();
      stopTimelineStore();
      stopPulseProjection();
      stopHubTabs();
      stopInterpretationStore();
      stopScrollMemory();
      stopShellOverlays();
      releaseChartAction();
      compatibilityEvents.dispose();
      clearInterval(timelineWatchdog);
      documentRef?.removeEventListener?.('visibilitychange', onVisibilityTimelineCheck);
      documentRef?.removeEventListener?.('click', onSkipLink);
      afterBootWanted = false;
      stopAfterBoot();
      router.dispose();
      // Fable-advisor review: drop any in-flight screener/entity fetch resolution
      // permanently once the app is torn down — see the generation-counter guard in those two
      // orchestrators for the (more common) case of a newer sync() superseding an older one.
      syncScreener.dispose();
      syncEntity.dispose();
      evidenceStore.clear();
      snapshotEvidence.clear();
    };
    stop.ready = ready;
    return stop;
  }

  const api = {
    version: ARCHITECTURE_VERSION,
    start,
    router,
    getState: () => store.getState(),
    getRuntimeObservationCatalog,
    getCanonicalMarketRevision,
    getPageDataTimelineState,
    getPageDataTimelineAudit,
    getPageDataTimelineContracts: () => PAGE_DATA_TIMELINE_CONTRACTS,
    getScreenerState: () => store.getState()?.screener || null,
    getScreenerWorkbench: () => {
      const state = store.getState()?.screener || {};
      return { snapshotId: state.snapshotId, definition: state.screenDefinition, run: state.lastRun, runHistory: state.runHistory || [], readiness: state.readiness, savedScreens: state.savedScreens || [], outcomes: state.outcomes || [], refreshPlan: state.refreshPlan || null, hash: state.workbenchHash || null };
    },
    getDefaultScreenerScreens: () => defaultSavedScreens,
    setScreenerSavedScreens: (savedScreens) => screenerCommands.setSavedScreens(Array.isArray(savedScreens) ? savedScreens : []),
    runScreenerDefinition,
    previewScreenerDefinition,
    listScreenerRuns: () => getScreenerArchive().then((archive) => archive.list()),
    replayScreenerRun: async (id) => {
      const record = await (await getScreenerArchive()).get(id);
      if (!record) throw new Error('SCREEN_ARCHIVE_RECORD_MISSING');
      return { definition: record.definition, ...(await screenRunRecords()).replayScreenRun(record), snapshotMetadata: record.metadata, persistence: { status: 'persisted', id }, replay: true };
    },
    deleteScreenerRun: (id) => getScreenerArchive().then((archive) => archive.remove(id)),
    // ARX-16 compatibility read boundary: non-route consumers may read the
    // canonical native screener rows without reaching into the store shape.
    // Native nulls/readiness are authoritative, including an empty result.
    // Backfilling legacy numeric values here bypassed the provider's checks.
    getScreenerRows: () => store.getState()?.screener?.rows || [],
    getEvidence: (metric) => metric ? evidenceStore.get(metric) : evidenceStore.snapshot(),
    selectForDecision: (source, metric) => selectForDecision(source || evidenceStore.snapshot(), metric),
    selectForDisplay: (source, metric) => selectForDisplay(source || evidenceStore.snapshot(), metric),
    selectLastKnown: (source, metric) => selectLastKnown(source || evidenceStore.snapshot(), metric),
    selectCompleteness: (source, requiredMetrics, purpose) => selectCompleteness(source || evidenceStore.snapshot(), requiredMetrics, purpose),
    getMarketSnapshot: () => marketSnapshot,
    getSentimentSummary: () => selectSentimentSummary(store.getState()),
    ingestSentiment,
    getAIContext: (metrics = ['fearGreed', 'vix']) => buildEvidenceContext({ evidenceStore, metrics, retriever: aiRetriever })
    ,getAIOrchestrator: () => aiOrchestrator
    ,loadAIOrchestrator
    ,planAIQuestion: (input = {}) => aiOrchestrator ? aiOrchestrator.plan(input) : null
     ,executeAIQuestion: (input = {}) => (aiOrchestrator ? Promise.resolve(aiOrchestrator) : loadAIOrchestrator()).then((orchestrator) => orchestrator.execute(input))
      ,analyzeAIQuestion: (questionPlan, inputs = {}) => aiOrchestrator ? aiOrchestrator.analyze(questionPlan, inputs) : null
      ,validateAIResearch: (questionPlan = null) => aiOrchestrator ? aiOrchestrator.validateResearch(questionPlan || aiOrchestrator.getLastPlan()) : null
      ,getAIResearchCapability: (input = {}) => aiOrchestrator ? aiOrchestrator.getResearchCapability(input) : null
      ,validateAIResearchCapability: (capability = null) => aiOrchestrator ? aiOrchestrator.validateResearchCapability(capability) : null
      // The research and conduct members answer once the orchestrator has loaded (null before, like planAIQuestion).
      ,createAIResearchEvidenceDocument: (input = {}) => aiPolicy ? aiPolicy.createEvidenceDocument(input) : null
      ,normalizeAIResearchExecutionResult: (result = {}) => aiPolicy ? aiPolicy.normalizeResearchExecutionResult(result) : null
      ,evaluateAIResearchEvidenceFloor: (input = {}) => aiPolicy ? aiPolicy.evaluateResearchEvidenceFloor(input) : null
      ,parseAIAnswerPlan: (text, options = {}) => aiOrchestrator ? aiOrchestrator.parseAnswerPlanText(text, options) : null
       ,renderAIAnswerPlan: (plan, options = {}) => aiOrchestrator ? aiOrchestrator.renderAnswerPlan(plan, options) : ''
      ,classifyAIConduct: (input) => aiPolicy ? aiPolicy.classifyAIConduct(input) : null
      ,buildScopedConductFallback: (audit) => aiPolicy ? aiPolicy.buildScopedConductFallback(audit) : null
      ,getAIConductPolicy: () => aiPolicy ? aiPolicy.getAIConductPolicy() : null
    ,navigate: (route, ...args) => legacy.navigate(route, ...args)
    // RM-03: single-implementation trading-score model. js/aio-core.js's computeTradingScore
    // wrapper calls this instead of keeping its own copy of the scoring formula (R352/F-03: legacy
    // and native must not diverge into two different models).
    ,computeTradingScoreModel
    // E2/LC-26: signal score mode revision — a calculation input shared by the legacy toggle
    // and the native readers, plus the pure descriptor/normalizer so the UI never invents a
    // mode-dependent threshold the model does not produce.
    ,getSignalScoreMode
    ,setSignalScoreMode
    ,describeSignalScoreMode
    ,normalizeSignalScoreMode
    // RM-03 item 2: same single-implementation pattern for RRG (index.html:calcLiveRS).
    ,computeRelativeRotation
    ,computeNewsSentimentScore
    ,computeNewsRiskSignals
    ,MIN_NEWS_ANALYSIS_SAMPLE
    ,normalizeNewsSentimentHistory
    // P746 follow-up (2026-07-21, Fable-advisor design): breadth page's own participation
    // classifier — deliberately NOT reusing classifyMovingAverageStructure (single-symbol price MA
    // stack, categorically different input) or the RSP/SPY-ratio breadth-signal-val logic.
    ,classifyBreadthParticipation
    // RM-03 continued: single-implementation treasury-curve/2s10s model —
    // js/aio-core.js's getUsTreasuryCurveEvidence wrapper calls this instead of keeping its own
    // copy of the multi-source fallback formula (R352/F-03).
    ,deriveTreasuryCurveEvidence
    // RM-03 continued: concentration-risk slice (the holding technical-risk box it fed is gone).
    ,deriveConcentrationRisk
    // RM-03 continued: the legacy screener ranking wrapper resolves its
    // existing profile/regime inputs and projects this pure model back onto SCREENER_DB; native
    // consumers can use the same implementation without importing legacy globals (R352/F-03).
    ,computeFactorRanks
    ,deriveFactorWeights
    // The legacy bridge (LC-39/P1215 family) needs the same subject continuity the native
    // renders use — the 종목 · 차트 button names the company for the whole 종목 screen.
    ,setStockSubject
    ,getVerticalSliceContract: (route) => getVerticalSliceContract(route)
    ,getVerticalSliceContracts: () => VERTICAL_SLICE_CONTRACTS.slice()
    ,auditVerticalSliceContracts: (routes = ROUTE_IDS) => auditVerticalSliceContracts(routes)
    ,capabilityManifestVersion: CAPABILITY_MANIFEST_VERSION
    ,getCapability: (id) => getCapability(id)
    ,getCapabilityManifest: () => getCapabilityManifest()
    ,auditCapabilityClaims: (options = {}) => auditCapabilityClaims({ documentRef, ...options })
  };
  exposeArchitecture(root, api, { immutableState: true });
  // The legacy chat remains a UI adapter, but its supplied-material context
  // reads this canonical ESM registry instead of maintaining another claim
  // ledger.  Expose a frozen reference snapshot only; no current values enter
  // the runtime signal or ranking stores.
  // The corpus itself loads on demand: ensureResearchCorpus() installs it before a chat prompt is built, and the
  // last staged startup task prefetches it after first paint.
  root.AIO = root.AIO || {};
  root.AIO.SUPPLIED_MATERIAL_CLAIM_IDS = SUPPLIED_MATERIAL_CLAIM_IDS;
  root.AIO.ensureResearchCorpus = () => loadSuppliedMaterials().then((reference) => {
    root.AIO.SUPPLIED_MATERIALS_REFERENCE = reference;
    // The Nathan thread catalogue travels with the corpus (supplied-materials nathanThreads); only the
    // framework ids and the analysis protocol below are boot-time (the frameworks load with the AI planner).
    root.AIO.NATHAN_PREVIOUS_THREADS_REFERENCE = reference?.nathanThreads || root.AIO.NATHAN_PREVIOUS_THREADS_REFERENCE;
    return reference;
  });
  root.AIO.NATHAN_PREVIOUS_THREADS_FRAMEWORK_IDS = NATHAN_PREVIOUS_THREADS_FRAMEWORK_IDS;
  root.AIO.NATHAN_ANALYSIS_PROTOCOL = NATHAN_ANALYSIS_PROTOCOL;
  return Object.freeze({ ...api, store, evidenceStore });
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const boot = () => {
    if (window.__AIO_ARCH_RUNTIME__) return;
    try {
      const runtime = createAIOArchitecture({ root: window, documentRef: document });
      window.__AIO_ARCH_RUNTIME__ = runtime.start();
    } catch (error) {
      document.documentElement.dataset.aioArchitectureFallback = 'legacy';
      console.warn('[AIO] architecture bootstrap deferred to legacy shell', error?.message || error);
    }
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
}
