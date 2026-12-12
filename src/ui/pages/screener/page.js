// Screener page lifecycle: state that outlives a visit, the mount, the render pass and event dispatch. The controllers
// (filters, views, workbench, inspector, validation, quotes) each own their nodes and actions; this file only wires them.
import { createResourceBag } from '../../../platform/lifecycle.js';
import { consumeResearchHandoff } from '../../navigation/research-handoff.js';
import { createSuppliedMaterialBridge } from '../../knowledge/supplied-material-bridge.js';
import { renderKnowledgeArrival } from '../../components/knowledge-arrival.js';
import { subscribeToSlices } from '../../../state/memoize.js';
import { onRouteInputs } from '../../route-inputs.js';
import { refreshSharedArtifact } from '../../../data/shared-artifacts.js';
import { readUniverseScope } from '../../../data/screener-extended.js';
import { SCREENER_COLUMN_REGISTRY } from './model.js';
import { mergeThemeAliases } from '../../../domain/screener/theme-aliases.js';
import { themeMembersFor } from '../../../data/selectors/theme-flow.js';
import { syncRankFilterLabels, installCustomConditions, createFiltersController } from './filters.js';
import { render, createQuoteRequester } from './table.js';
import { createValidationController } from './validation-tab.js';
import { createInspectorController } from './inspector.js';
import { createViewsController } from './views.js';
import { createWorkbenchController } from './workbench.js';
import { screenerRuntime } from './model.js';
import { columnSetKey, fitColumns } from './column-fit.js';
import { SCENARIO_STATE } from '../../../data/artifact-registry.js';
import { splitRouteHash } from '../../../platform/route-hash.js';

// The theme scope is a public selection, so the address carries it (#screener?theme=<id>, &market=KR for a Korean
// theme) the way #themes?theme= does; the member list and the chip's words are rebuilt from the theme maps.
export function themeScopeFromAddress(root) {
  const params = splitRouteHash(root?.location?.hash)?.params;
  const themeId = params?.get('theme') || '';
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]{0,63}$/.test(themeId)) return null;
  const themeMarket = params.get('market') === 'KR' ? 'KR' : 'US';
  const themeLabel = themeMarket === 'KR' ? root?.AIO_KR_THEME_LABELS?.[themeId] : (root?.THEME_MAP || []).find((theme) => theme?.id === themeId)?.nameKr;
  return { themeId, themeMarket, themeLabel: themeLabel || themeId };
}

export function writeThemeScopeAddress(root, scope) {
  const location = root?.location;
  const history = root?.history;
  const parts = splitRouteHash(location?.hash);
  if (typeof history?.replaceState !== 'function' || parts?.route !== 'screener') return;
  const { params } = parts;
  if (scope?.id) params.set('theme', scope.id); else params.delete('theme');
  if (scope?.id && scope.market === 'KR') params.set('market', 'KR'); else params.delete('market');
  const next = `#screener${params.size ? `?${params}` : ''}`;
  if (next !== location.hash) try { history.replaceState(history.state ?? null, '', `${location.pathname}${location.search}${next}`); } catch (_) { /* sandboxed history */ }
}

// Back/forward or a hand-edited address on the screener: the theme the address names now, when it differs from the
// scope on screen (undefined = no change, null = no theme). Another screen's address is never read.
export function themeAddressChange(root, current) {
  if (splitRouteHash(root?.location?.hash)?.route !== 'screener') return undefined;
  const link = themeScopeFromAddress(root);
  const same = link ? current?.id === link.themeId && current?.market === link.themeMarket : !current;
  return same ? undefined : link;
}

export function createScreenerPage({ documentRef, store, root = globalThis, workbench = {}, onProfileChange, onUniverseScopeChange, onTicker, onWatchlistToggle, readWatchlist, readAliases, readLiveData } = {}) {
  // Use the selected screen's declared order until the user selects another metric.
  // Review (8n, 3-person consult): the first view is ordered by market cap. The preset's own rank lost its validation
  // check (GME·AMC led the list), so it is applied when a reader picks a preset, not as the default reading.
  // One object carries what outlives a visit (selection, active screen, the row a reader came back from) and what the
  // controllers share during one; each controller adds its functions to it.
  const ctx = {
    documentRef, store, root, workbench, onProfileChange, onUniverseScopeChange, onWatchlistToggle,
    sortState: { column: 'mcap', ascending: false },
    visibleLimit: { value: 12 },
    columnState: { preset: 'overview', custom: [] },
    selectedSymbols: new Set(),
    compareSymbols: new Set(),
    activeRows: null,
    activeResult: null,
    // 실행 전 미리보기 결과(선택한 정의, 같은 snapshot). 실행하면 activeResult가 대신한다.
    activePreview: null,
    activePreviewKey: null,
    activeDefinition: null,
    activeScreenId: null,
    activeRow: null,
    returnView: null,
    renderNow: () => {}
  };
  // Every path that sets or clears the theme scope (the link, the chip, 전체 초기화, a market switch) moves the address.
  // While the scope follows the address (back/forward), the address is the source and is not rewritten.
  let themeScope = null;
  let followingAddress = false;
  Object.defineProperty(ctx, 'themeScope', { enumerable: true, get: () => themeScope, set: (scope) => { themeScope = scope || null; if (!followingAddress) writeThemeScopeAddress(root, themeScope); } });
  const scopeFor = (link) => {
    const market = link?.themeMarket === 'KR' ? 'KR' : 'US';
    const symbols = link?.themeId ? new Set(themeMembersFor(root, store, market, link.themeId).map((member) => member.sym)) : null;
    return symbols?.size ? { id: link.themeId, market, label: link.themeLabel || link.themeId, symbols } : null;
  };
  let mounted = false;
  return {
    route: 'screener',
    mount() {
      const bag = createResourceBag();
      ctx.mountActive = true;
      bag.add(() => { ctx.mountActive = false; });
      const page = documentRef?.getElementById('page-screener');
      if (!page) return () => {};
      Object.assign(ctx, { page, bag, actions: [], inputs: [] });
      screenerRuntime.customPanel = installCustomConditions(documentRef);
      bag.add(() => { screenerRuntime.customPanel?.dispose(); screenerRuntime.customPanel = null; });
      ctx.liveReader = readLiveData || (() => root?._liveData || {});
      ctx.watchlistReader = readWatchlist || (() => root?._aioWatchlistGet?.() || []);
      // The hand-written keyword aliases plus every THEME_MAP theme's constituents (union, aliases kept).
      let themeAliasCache = { themes: null, aliases: null, merged: {} };
      ctx.aliasReader = () => {
        const aliases = readAliases?.() || root?.SCR_KEYWORD_ALIASES || {};
        const themes = Array.isArray(root?.THEME_MAP) ? root.THEME_MAP : [];
        if (themeAliasCache.themes !== themes || themeAliasCache.aliases !== aliases) themeAliasCache = { themes, aliases, merged: mergeThemeAliases(aliases, themes) };
        return themeAliasCache.merged;
      };
      ctx.profileReader = () => root?._aioGetActiveProfile?.() || 'balanced';
      createFiltersController(ctx);
      // P1449 (검토판 9): a link that came here with its own 조사 맥락 (e.g. 같은 섹터에서 비교)
      // fills the display search/scope from that context once, instead of surfacing whatever
      // query/sector chips the previous visit left behind.
      const handoff = consumeResearchHandoff({ root, routeId: 'screener' });
      // A KRX ticker's sector is a Korean-market sector — compare it inside the KR listing.
      if (/\.K[SQ]$/i.test(String(handoff?.context?.ticker || '')) && handoff?.context?.sector) root._aioScreenerListingMarket = 'KR';
      // A theme link carries the theme itself: its market is selected and the table is scoped to its member list
      // (the same list the 테마 screens count), shown as a removable chip. A reload or a copied link reads it from the address.
      ctx.themeScope = scopeFor(handoff?.context?.themeId ? handoff.context : themeScopeFromAddress(root));
      if (ctx.themeScope) root._aioScreenerListingMarket = ctx.themeScope.market;
      documentRef.getElementById('scr-listing-market').value = root._aioScreenerListingMarket === 'KR' ? 'KR' : 'US';
      // The sector arrives as the artifact's own value (Technology) or a sector ETF code (XLK); it is
      // applied to the 섹터 select once that select has been filled with this market's sectors (fillControls).
      ctx.pendingSector = handoff?.context?.sector ? String(handoff.context.sector) : null;
      if (handoff?.context) {
        const value = handoff.context.q;
        const field = value != null && value !== '' ? documentRef?.getElementById('scr-text-search') : null;
        if (field) field.value = String(value);
        // A sector comparison starts from that sector alone, not from the previous visit's search word.
        const search = ctx.pendingSector && handoff.context.q == null ? documentRef.getElementById('scr-text-search') : null;
        if (search) search.value = '';
        // v58.75 (persona review): '이 테마 종목을 스크리너에서 보기' asks for the theme's members — with 실행 통과만 on, 3 of 33
        // semiconductor rows showed. A search handoff opens on every matching row; the status line says how many passed.
        const passedOnly = handoff.context.q || ctx.themeScope ? documentRef.getElementById('scr-passed-only') : null;
        if (passedOnly) passedOnly.checked = false;
      }
      // What a research document sent the reader here to check, and the way back.
      renderKnowledgeArrival({ documentRef, root, routeId: 'screener' });
      createValidationController(ctx);
      // 2026-10-14 audit #5: theme stage rows for the reading's "상위권의 테마 단계" (nothing renders until status is ok).
      // The table's 테마 단계 column reads the same state, so the table redraws too.
      refreshSharedArtifact(root, SCENARIO_STATE).then(({ changed }) => { if (changed && ctx.mountActive) { ctx.readSignature = ''; ctx.renderRead(); ctx.renderNow(); } }).catch(() => {});
      let suppliedMaterialBridge = page.querySelector('[data-aio-supplied-material-route="screener"]');
      if (!suppliedMaterialBridge) {
        suppliedMaterialBridge = createSuppliedMaterialBridge(documentRef, {
          routeId: 'screener',
          heading: '스크리너, 시장 확인·구조·노출·AI 용량 정렬'
        });
        page.appendChild(suppliedMaterialBridge);
        bag.add(() => suppliedMaterialBridge.remove());
      }
      syncRankFilterLabels(documentRef);
      createQuoteRequester(ctx);
      createWorkbenchController(ctx);
      createInspectorController(ctx);
      createViewsController(ctx);
      ctx.rerender = () => { ctx.setProfileButtons(); ctx.renderNow(); };
      ctx.tickerHandler = (symbol) => {
        ctx.returnView = { symbol, scrollTop: documentRef.querySelector('.content')?.scrollTop || 0 };
        return (onTicker || ((value) => root?.showTicker?.(value)))?.(symbol);
      };
      ctx.renderNow = () => {
        const whyFocus = ctx.whyDrawerNode?.contains(documentRef.activeElement) ? documentRef.activeElement : null;
        const preview = ctx.ensurePreview();
        ctx.syncColumnControls();
        const renderArgs = { documentRef, root, store, readLiveData: ctx.liveReader, readWatchlist: ctx.watchlistReader, readAliases: ctx.aliasReader, themeScope: ctx.themeScope, sortState: ctx.sortState, visibleLimit: ctx.visibleLimit, onExplain: ctx.explainRow, onCompare: (row) => ctx.toggleCompare(row?.sym || row?.symbol), onVisibleSymbols: ctx.requestVisibleQuotes, quoteRequestState: ctx.quoteRequestState, selectedSymbols: ctx.selectedSymbols, compareSymbols: ctx.compareSymbols, columnPreset: ctx.columnState.preset, customColumns: ctx.columnState.custom, onWatchlistToggle: (symbol) => { (onWatchlistToggle || root?._aioWLToggle)?.(symbol); ctx.rerender(); ctx.syncWhyWatchlist(ctx.activeRow?.sym || ctx.activeRow?.symbol || ''); }, rowsOverride: ctx.activeRows || preview?.rows || null, workbenchResult: ctx.activeResult, previewResult: preview, onDataChange: () => ctx.renderNow(), onOpenTicker: ctx.tickerHandler, onRetry: () => { Promise.resolve(onUniverseScopeChange?.(readUniverseScope(root))).catch(() => {}); }, sessionMarks: ctx.sessionCompare?.marks() || null, sessionFocus: ctx.sessionCompare?.focusSet() || null };
        render(renderArgs);
        const released = ctx.refreshInspector();
        // 개편 v2 (3c): the first wide render selects the first row for the inspector, then marks it in the table once.
        if (ctx.autoInspect() || released) render(renderArgs);
        ctx.syncPreviewStatus(preview);
        ctx.sessionCompare?.sync(preview);
        ctx.renderCompareTray();
        ctx.syncWhyCompare(ctx.activeRow?.sym || ctx.activeRow?.symbol || '');
        ctx.placeWhyDrawer();
        if (whyFocus && documentRef.activeElement !== whyFocus && ctx.whyDrawerNode?.contains(whyFocus)) whyFocus.focus?.({ preventScroll: true });
      };
      const handleClick = (event) => {
        const actionNode = event.target.closest?.('[data-aio-screener-action]');
        const header = event.target.closest?.('[data-scr-sort]');
        if (!actionNode && !header) return;
        event.preventDefault();
        event.stopPropagation();
        if (header) {
          const { sortState } = ctx;
          const column = header.dataset.scrSort;
          if (sortState.column === column) sortState.ascending = !sortState.ascending;
          // A name or a low multiple starts at the top of the alphabet or the scale.
          else { sortState.column = column; sortState.ascending = column === 'sym' || column === 'sector' || column === 'fwdPe'; }
          const orderSelect = documentRef.getElementById('scr-order');
          if (orderSelect) {
            let option = [...orderSelect.options].find(item => item.value === column);
            if (!option) { option = documentRef.createElement('option'); option.value = column; orderSelect.append(option); }
            option.textContent = `${SCREENER_COLUMN_REGISTRY.find(item => item.key === column)?.label || column} ${sortState.ascending ? '오름차순' : '내림차순'}`; orderSelect.value = column;
          }
          // Sorting reorders the same rows — keep what the reader already expanded.
          ctx.renderNow();
          // WCAG 2.4.3: the header row is rebuilt on render — return focus to the same column's sort button.
          [...page.querySelectorAll('[data-scr-sort]')].find((node) => node.dataset.scrSort === column)?.focus?.();
          return;
        }
        const action = actionNode.dataset.aioScreenerAction;
        const argument = actionNode.dataset.aioScreenerArg;
        if (action === 'load-more') { ctx.visibleLimit.value += 12; ctx.renderNow(); return; }
        for (const handle of ctx.actions) if (handle(action, argument, actionNode)) return;
      };
      const handleInput = (event) => {
        if (!event.target.closest?.('#page-screener')) return;
        for (const handle of ctx.inputs) if (handle(event)) return;
      };
      ctx.searchTimer = null;
      bag.add(() => { if (ctx.searchTimer) clearTimeout(ctx.searchTimer); ctx.searchTimer = null; });
      const renderWithControls = () => { ctx.fillControls(); ctx.renderWorkbench(); ctx.rerender(); ctx.renderRead(); };
      page.addEventListener('click', handleClick);
      page.addEventListener('input', handleInput);
      page.addEventListener('change', handleInput);
      bag.add(() => page.removeEventListener('click', handleClick));
      bag.add(() => page.removeEventListener('input', handleInput));
      bag.add(() => page.removeEventListener('change', handleInput));
      bag.add(subscribeToSlices(store, ['screener'], renderWithControls));
      const eventTarget = documentRef || root;
      const onDataEvent = () => renderWithControls();
      // Quotes and the history repaint through the one landing signal; a new history invalidates the read signature.
      bag.add(onRouteInputs(root, 'screener', ['liveQuotes', '_aioHistory', '_aioConsensusEstimates', SCENARIO_STATE.key], (landed) => {
        if (landed?.has?.('_aioHistory')) ctx.readSignature = '';
        renderWithControls();
      }));
      ['aio:refresh:done'].forEach((eventName) => {
        eventTarget?.addEventListener?.(eventName, onDataEvent);
        bag.add(() => eventTarget?.removeEventListener?.(eventName, onDataEvent));
      });
      // The refresh scheduler announces on window; the document registration above stays.
      if (typeof root?.addEventListener === 'function' && root !== eventTarget) {
        root.addEventListener('aio:refresh:done', onDataEvent);
        bag.add(() => root.removeEventListener?.('aio:refresh:done', onDataEvent));
      }
      // Back/forward or an edited address while staying here: the same reader as the mount sets the scope, and a theme
      // of the other market switches the listing market first (that switch's own handler runs as on a manual pick).
      const followThemeAddress = () => {
        const link = themeAddressChange(root, ctx.themeScope);
        if (link === undefined || !ctx.mountActive) return;
        followingAddress = true;
        try {
          const select = documentRef.getElementById('scr-listing-market');
          if (link && select && select.value !== link.themeMarket) {
            select.value = link.themeMarket;
            select.dispatchEvent(new (root.Event || Event)('change', { bubbles: true }));
          }
          ctx.themeScope = scopeFor(link);
        } finally { followingAddress = false; }
        ctx.visibleLimit.value = 12;
        ctx.renderNow();
      };
      for (const eventName of ['hashchange', 'popstate']) {
        root?.addEventListener?.(eventName, followThemeAddress);
        bag.add(() => root?.removeEventListener?.(eventName, followThemeAddress));
      }
      // The default view's columns fit the table's width (column-fit.js): the inspector, the AI panel or a rotation narrows
      // the table without a viewport change, so the scroll host is watched and the page re-renders only when the fitted
      // set changes.
      const tableHost = documentRef.getElementById('screener-results-table')?.closest?.('.aio-table-scroll');
      const Observer = root?.ResizeObserver;
      if (tableHost && typeof Observer === 'function') {
        let frame = null;
        const refit = () => {
          frame = null;
          const fit = screenerRuntime.columnFit;
          if (!ctx.mountActive || !fit?.fitted) return;
          if (columnSetKey(fitColumns(fit.columns, tableHost.clientWidth)) !== fit.key) ctx.renderNow();
        };
        const observer = new Observer(() => { if (frame == null) frame = root.requestAnimationFrame ? root.requestAnimationFrame(refit) : (refit(), null); });
        observer.observe(tableHost);
        bag.add(() => { observer.disconnect(); if (frame != null) root.cancelAnimationFrame?.(frame); });
      }
      mounted = true;
      ctx.setView('rank');
      renderWithControls();
      ctx.renderCompareTray();
      // 지난 세션 비교 loads after the table has painted, so neither boot nor the route's first render carries it.
      const loadSessionCompare = () => import('./session-compare.js').then(({ createSessionCompare }) => {
        if (ctx.mountActive && !ctx.sessionCompare && createSessionCompare(ctx)) ctx.renderNow();
      }).catch(() => {});
      const idle = root?.requestIdleCallback ? root.requestIdleCallback(loadSessionCompare, { timeout: 3000 }) : setTimeout(loadSessionCompare, 0);
      bag.add(() => (root?.cancelIdleCallback && root?.requestIdleCallback ? root.cancelIdleCallback(idle) : clearTimeout(idle)));
      if (ctx.returnView) {
        const view = ctx.returnView;
        ctx.returnView = null;
        const restore = () => {
          if (!mounted) return;
          const row = [...page.querySelectorAll('[data-aio-screener-ticker]')].find((node) => node.dataset.aioScreenerTicker === view.symbol);
          row?.focus?.({ preventScroll: true });
          const content = documentRef.querySelector('.content');
          if (content) content.scrollTop = view.scrollTop;
        };
        if (root?.requestAnimationFrame) {
          const frame = root.requestAnimationFrame(restore);
          bag.add(() => root.cancelAnimationFrame?.(frame));
        } else restore();
      }
      return () => {
        if (!mounted) return;
        mounted = false;
        bag.dispose();
        if (page.dataset.aioArchitectureRoute === 'screener') delete page.dataset.aioArchitectureRoute;
        if (page.dataset.aioArchitectureSlice === 'screener') delete page.dataset.aioArchitectureSlice;
        if (page.dataset.aioArchitectureRenderer === 'native') delete page.dataset.aioArchitectureRenderer;
      };
    }
  };
}
