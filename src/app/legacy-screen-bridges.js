import { getNewsSurfaceControls } from '../ui/components/news-controls.js';
import { createFundamentalSearch } from '../ui/components/fundamental-search.js';
import { bindRefreshProgress, createGlobalRefresh } from '../ui/components/refresh-progress.js';
import { renderPipelineStatus } from '../ui/components/pipeline-status.js';
import { registerActions } from '../ui/actions/registry.js';

export function installLegacyScreenBridges(root, documentRef) {
  // The 한국 거시 기준일 badges (_aioRenderKrMacroFreshnessBadges) left with the 한국 거시 fold.
  const at = { documentRef, root };
  // 뉴스: collection progress; loads on first non-empty progress state so non-news landings do not pay for it.
  let newsProgressLoader = null;
  root._aioRenderNewsProgress = (state, d) => {
    if (!state) return;
    (newsProgressLoader ||= import('../ui/components/news-progress.js').catch((err) => { newsProgressLoader = null; throw err; }))
      .then((m) => m.renderNewsProgress({ documentRef: d || documentRef, state }))
      .catch(() => {});
  };
  if (root._aioNewsProgressState) root._aioRenderNewsProgress(root._aioNewsProgressState);
  // 뉴스: the filter panel's state, read by the news selection entry points (news.js sets it).
  root.AIO = root.AIO || {};
  root.AIO.getNewsSurfaceControls = getNewsSurfaceControls;
  // 테마 · 섹터: the RRG view pills (themes.js draws the scatter); the handler loads with the first press.
  registerActions({ setRRGView: (mode, el) => import('../ui/components/rrg-view.js').then((m) => m.setRRGView(mode, el, at)).catch(() => {}) }, root);
  // 테마 · 섹터: the 한국 테마 '테마 더 보기' toggle (initKoreaThemes calls it; idempotent). It loads with the themes page:
  // the install-time run is for a themes page that was initialised first, so it runs only when that page is showing.
  root._aioEnsureKrThemeProgressive = () => import('../ui/components/kr-theme-progressive.js').then((m) => m.ensureKrThemeProgressive(at)).catch(() => {});
  if (documentRef.getElementById('page-themes')?.classList?.contains('active')) root._aioEnsureKrThemeProgressive();
  // 테마 · 섹터: the 한국 테마 cards' price caption (initKoreaThemes calls it after each paint; lazy, off the boot set).
  root._aioPaintKrThemeQuoteCaption = () => import('../ui/components/quote-strip-caption.js')
    .then((m) => m.paintKrThemeQuoteCaption({ documentRef, root })).catch(() => null);
  // 포트폴리오 (백테스트 랩, 리스크 지표, 익스포저·스트레스, 관심 종목): only that route draws them, so their renderers (with
  // the risk readout and the return statistics) install from their own chunk when it is shown, or at once for automated
  // browsers, as the AI panel and the glossary do. A refresh asked before that is marked pending and repeated on install.
  let portfolioBridges = null;
  const loadPortfolioBridges = () => (portfolioBridges ||= import('./portfolio-screen-bridges.js')
    .then((m) => m.installPortfolioScreenBridges(root, documentRef))
    .catch(() => { portfolioBridges = null; }));
  if ((root.navigator?.webdriver && !root.__aioUserBoot) || documentRef.getElementById('page-portfolio')?.classList?.contains('active')) loadPortfolioBridges();
  // 도움말: the chapter layout (guide.js runs it on mount; the headless T869 test calls this name); it loads with the call.
  root._aioOrganizeGuideChapters = () => { const page = documentRef.getElementById('page-guide'); if (page) return import('../ui/components/guide-chapters.js').then((m) => m.organizeGuideChapters(documentRef, page)).catch(() => {}); };
  // 오늘: the 데이터 파이프라인 상태 bar (src/ui/components/pipeline-status.js).
  // The server data loader calls _aioRenderPipelineStatus after each data.json apply; a load before this install is
  // painted now from the stored meta.
  const staleDaysFallback = (d) => Math.floor((Date.now() - new Date(d).getTime()) / 86400000);
  root._aioRenderPipelineStatus = () => {
    const meta = root._serverDataMeta || null;
    let universeStale = false;
    try { universeStale = root.AIO_ARCH?.getScreenerState?.('metadata.universeFreshnessStatus') === 'stale'; } catch (_) { universeStale = false; }
    renderPipelineStatus({
      documentRef, meta, universeStale,
      fieldTs: root.DATA_SNAPSHOT?._fieldTs || null,
      staleDays: typeof root._aioStaleDays === 'function' ? root._aioStaleDays : staleDaysFallback,
      log: typeof root._aioLog === 'function' ? root._aioLog : null
    });
    if (meta) {
      // The 스크리너 재무 팩터 coverage note reads the same meta.
      root._aioScreenerFmpMeta = meta;
      root._aioRenderScreenerFmpStatus?.(meta);
    }
  };
  // showPage dispatches aio:pageShown on the document without bubbling (js/aio-core.js), so a window listener never ran.
  documentRef.addEventListener?.('aio:pageShown', (e) => {
    const detail = e && e.detail;
    const pageId = typeof detail === 'string' ? detail : detail && (detail.pageId || detail.id || detail.route);
    if (pageId === 'portfolio') { loadPortfolioBridges(); root._aioLoadTechnicalEngine?.().catch(() => {}); } // its renderers and the risk engine load as 포트폴리오 opens
    if (pageId === 'screener' && root._aioScreenerFmpMeta) root._aioRenderScreenerFmpStatus(root._aioScreenerFmpMeta);
  });
  if (root._serverDataMeta) root._aioRenderPipelineStatus();
  // 스크리너: the 재무 팩터 coverage note (_aioRenderPipelineStatus calls it; the last meta is painted now). The note sits
  // on the 스크리너 page, so its renderer loads and paints when that page is showing; the page's show paints the last meta.
  const screenerShowing = () => !!documentRef.getElementById('page-screener')?.classList?.contains('active');
  root._aioRenderScreenerFmpStatus = (meta) => (screenerShowing()
    ? import('../ui/components/screener-fmp-status.js').then((m) => m.renderScreenerFmpStatus(meta, at)).catch(() => {}) : undefined);
  if (root._aioScreenerFmpMeta) root._aioRenderScreenerFmpStatus(root._aioScreenerFmpMeta);
  // v59.12 → v59.52: the native entity slice consumes this selection hand-off; a request made before loading runs now.
  // The hand-off is a few lines and publishes the selection in the same task: loaded on its first call, the 재무 route
  // painted '종목 선택 전' beside the open company until the import landed.
  root.fundamentalSearch = createFundamentalSearch(at);
  if (root._aioFundSearchPending) { root._aioFundSearchPending = false; root.fundamentalSearch(); }
  // Roadmap 11 용어 사전: the modal opener, its renderers and the close/category/search handlers (js/aio-ui.js, js/aio-core.js).
  // The modal module loads on the first open or render call, not in 오늘's first seconds (post-boot lazy budget); until
  // then the modal is closed, so close is a no-op and isOpen is false. installGlossaryModal replaces these names.
  let glossary = null;
  const glossaryModal = () => (glossary ||= import('../ui/knowledge/glossary-modal.js')
    .then((m) => m.installGlossaryModal(root, documentRef))
    .catch((error) => { glossary = null; throw error; }));
  const viaModal = (call) => (...args) => glossaryModal().then((modal) => call(modal, ...args));
  root.openGlossary = viaModal((_modal, ...args) => root.openGlossary(...args));
  root._aioCloseGlossary = () => {};
  root._aioGlossaryIsOpen = () => false;
  root.renderGlossaryCats = viaModal((modal, ...args) => modal.renderCats(...args));
  root.renderGlossaryItems = viaModal((modal, ...args) => modal.renderItems(...args));
  root.filterGlossary = viaModal((modal, value) => modal.renderItems(value));
  registerActions({
    _aioCloseGlossary: (...args) => root._aioCloseGlossary(...args),
    _aioGlossaryCat: viaModal((modal, ...args) => modal.selectCategory(...args)),
    _aioGlossaryShowAll: viaModal((modal) => modal.renderItems(''))
  }, root);
  if (root._aioGlossaryPending) glossaryModal().catch(() => {});
  // Roadmap 11 shell: the refresh progress panel and topbar button text (js/aio-ui.js); every scheduler event carries the
  // whole run state, so events before this install are not needed.
  bindRefreshProgress({ root, documentRef });
  root.globalRefresh = createGlobalRefresh({ root, documentRef });
  // Roadmap 11 종목 · 실적 일정: the weekly earnings calendar and its 이전/이번주/다음 buttons (js/aio-pages.js). Its renderer
  // loads with the first call (the 재무 route's show), not in the first seconds of 오늘 (post-boot lazy budget);
  // load() was already async, so its callers are unchanged.
  let earningsCalendar = null;
  const calendar = () => (earningsCalendar ||= import('../ui/components/earnings-calendar.js')
    .then(({ createEarningsCalendar }) => createEarningsCalendar({ root, documentRef }))
    .catch((error) => { earningsCalendar = null; throw error; }));
  root.loadEarningsCalendar = () => calendar().then((cal) => cal.load()).catch(() => {});
  registerActions({ _aioEarnCalWeekShift: (offset) => calendar().then((cal) => cal.shiftWeek(offset)).catch(() => {}) }, root);
  if (root._aioEarnCalPending) { root._aioEarnCalPending = false; root.loadEarningsCalendar(); }
}
