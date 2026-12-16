// The page is the lifecycle; the RRG view, the sector board and the theme detail live in src/ui/pages/themes/.
import { createResourceBag } from '../../platform/lifecycle.js';
import { consumeResearchHandoff } from '../navigation/research-handoff.js';
import { coalescedRepaint } from '../behaviors/coalesced-repaint.js';
import { renderKnowledgeArrival } from '../components/knowledge-arrival.js';
import { OPENING_INPUTS, onRouteInputs } from '../route-inputs.js';
import { renderThemeStrength } from '../components/theme-strength.js';
import { renderThemePlaybook, renderThemeDetailPlaybook, pickTheme } from '../components/theme-playbook-view.js';
import { renderSectorMap } from '../components/sector-map.js';
import { renderScreenReading } from '../components/screen-reading.js';
import { openingLine } from '../components/market-story.js';
import { koreaSessionLink } from '../../domain/market/korea/korea-session-link.js';
import { koreaThemeTie } from '../../domain/themes/korea-theme-tie.js';
import { requestKrInvestorFlows, krInvestorFlowView } from '../../data/kr-investor-flows.js';
import { themePlaybookForRoot } from '../components/theme-playbook.js';
import { createSuppliedMaterialBridge } from '../knowledge/supplied-material-bridge.js';
import { applyLegacyThemeDetailAddress, selectThemeDetail, takePendingThemeDetail } from '../navigation/theme-detail.js';
import { krCloseSession, renderRRGStatus, renderRRGCanvas, syncVerdictView } from './themes/rrg.js';
import { renderThemeDaySplits, renderKrThemeArtifact, krDetailPanelOf, syncKrLiveBlocks, renderKrCloseDetail, renderThemePerformanceBars, themeDetailDeepLink, renderThemes } from './themes/sectors.js';
import { themeCriteriaSummary, renderThemeDetailTeach, renderThemeDetailSummary, renderThemeDetailComposition, renderThemeDetailLeaders } from './themes/detail.js';
import { dirColor } from './themes/shared.js';
import { signedText } from '../../domain/shared/number.js';

export { themeDayLine } from './themes/detail.js';

// The quote cells ([data-quote-sym]: a sector chip's day move, a member chip's, the ETF beside the theme head) from the
// themes slice — the one repaint a quote tick makes.
function paintThemeQuotes(page, themes) {
  const pctOf = new Map();
  for (const item of themes?.items || []) if (item?.symbol != null && Number.isFinite(item.pct)) pctOf.set(String(item.symbol), item.pct);
  for (const [sym, quote] of Object.entries(themes?.selectedDetail?.quotes || {})) if (Number.isFinite(quote?.pct)) pctOf.set(sym, quote.pct);
  for (const cell of page?.querySelectorAll?.('[data-quote-sym]') || []) {
    const pct = pctOf.get(cell.dataset.quoteSym);
    const text = pct == null ? null : `${cell.dataset.quotePrefix || ''}${signedText(pct, 2)}%`;
    if (text != null && cell.textContent !== text) { cell.textContent = text; cell.style.color = dirColor(pct, 2); }
  }
}

export function createThemesPage({ root = globalThis, documentRef, store, route = 'themes' } = {}) {
  return {
    route,
    mount() {
      const bag = createResourceBag();
      const page = documentRef?.getElementById(`page-${route}`);
      if (!page) return () => bag.dispose();
      const suppliedMaterialBridge = createSuppliedMaterialBridge(documentRef, {
        routeId: route,
        heading: route === 'theme-detail' ? '테마 상세, AI 수요·운영·현금 전환' : '테마, AI 가치사슬·qualification·운영 검증'
      });
      page.appendChild(suppliedMaterialBridge);
      bag.add(() => suppliedMaterialBridge.remove());
      page.dataset.aioArchitectureRoute = route;
      page.dataset.aioArchitectureSlice = 'themes';
      // What a research document sent the reader here to check, and the way back.
      renderKnowledgeArrival({ documentRef, root, routeId: route });
      if (route === 'themes') {
        page.dataset.aioArchitectureRenderer = 'native';
        const container = documentRef.getElementById('rrg-quadrant-cards');
        const rrgStatusHost = documentRef.getElementById('rrg-chart-status');
        const rrgCanvasHost = documentRef.getElementById('rrg-canvas');
         const performanceBarsHost = documentRef.getElementById('sector-perf-bars');
         const detailPanel = documentRef.getElementById('theme-detail-panel');
        // Every native host in the panel (the summary, composition, the day hosts and the closing links) empties
        // and hides on close and on unmount.
        const clearDetailHosts = () => {
          for (const node of detailPanel?.querySelectorAll?.('[data-aio-theme-detail-surface], #theme-detail-native-next') || []) {
            if (node.tagName === 'DETAILS') node.hidden = true; else { node.replaceChildren(); node.hidden = true; }
          }
        };
         const requestThemeDetail = (themeId) => {
           const id = String(themeId || '').trim();
           if (!id) return;
           selectThemeDetail(root, id);
           if (typeof root.showThemeDetail === 'function') {
             root.showThemeDetail(id);
             return;
           }
           eventTarget?.dispatchEvent?.(new CustomEvent('aio:themeDetailShown', { detail: { themeId: id } }));
         };
        if (container) container.dataset.aioThemesRenderer = 'native';
        if (rrgStatusHost) rrgStatusHost.dataset.aioRrgStatusRenderer = 'native';
        if (rrgCanvasHost) rrgCanvasHost.dataset.aioRrgChartRenderer = 'native';
         if (performanceBarsHost) performanceBarsHost.dataset.aioThemePerformanceBarsRenderer = 'native';
         if (detailPanel) detailPanel.dataset.aioThemeDetailPanelRenderer = 'native';
        // v57.54 (CI flake, 1 in ~12 under 4x CPU): a refresh/store re-render right after the detail panel closes can
        // replace the trigger the close handler just focused, dropping focus to <body>. Re-focus its replacement after render.
        let restoreDetailFocus = null;
        let stopCloseFollow = null; // one at a time; ends when focus moves on, on reopen, after 60s, or on unmount
        bag.add(() => stopCloseFollow?.());
        // An open theme is a view of its own. The page carries data-theme-detail="open" while the
        // panel shows a theme, and themes-page.css steps the list sections aside (the list stayed rendered around the panel:
        // ~25,600 px on a phone).
        const syncStandalone = () => {
          const open = !!detailPanel && detailPanel.style.display === 'block' && !!detailPanel.dataset.currentTheme;
          if (open) page.dataset.themeDetail = 'open'; else delete page.dataset.themeDetail;
        };
        bag.add(() => { delete page.dataset.themeDetail; });
        const verdictTabs = documentRef.getElementById('themes-verdict-tabs');
        const onVerdictTab = (event) => {
          const view = event.target?.closest?.('button[data-view]')?.dataset.view;
          if (!view) return;
          root._aioThemesVerdictView = view;
          syncVerdictView(documentRef, root);
          // The scatter was sized while hidden; redraw it at the visible frame width.
          if (view === 'rrg') { renderRRGStatus({ documentRef, root, store, route }); renderRRGCanvas({ documentRef, root, store, route }); }
        };
        verdictTabs?.addEventListener('click', onVerdictTab);
        bag.add(() => verdictTabs?.removeEventListener('click', onVerdictTab));
        // v57.61 (perf): the detail renderers only fill hosts inside #theme-detail-panel. While the panel is
        // closed the close handler has emptied them, so they are skipped; opening the panel renders them once.
        const renderDetail = () => {
          if (detailPanel && detailPanel.style.display !== 'block') return;
          renderThemeDetailSummary({ documentRef, root, store });
          renderThemeDetailComposition({ documentRef, root, store });
          renderThemeDetailLeaders({ documentRef, root, store });
          renderThemeDetailTeach({ documentRef, root, store }); // v58.75 (persona review, A-3·4·6)
        };
        // v57.61 (perf): event-driven renders coalesce into one per animation frame (one aio:liveQuotes tick used to
        // render here and again after bootstrap's syncThemes store update). Store-slice renders stay synchronous and
        // cancel a pending frame, so the store path remains the single renderer for that tick.
        let pendingFrame = null;
        const cancelScheduledRender = () => {
          if (!pendingFrame) return;
          const view = documentRef.defaultView;
          if (pendingFrame.raf != null) view?.cancelAnimationFrame?.(pendingFrame.raf);
          if (pendingFrame.timer != null) view?.clearTimeout?.(pendingFrame.timer);
          pendingFrame = null;
        };
        // The AI readings of 요약 (US theme stages) and 한국 (Korean theme stages), each on the close its stages are read on.
        // 한국 opens on the US semiconductor session, the KOSPI session after it and foreign net buying; the flows file is
        // lazy, so its arrival repaints that tie.
        // Every paint joins the pending flows load, so its arrival repaints once, not once per paint made meanwhile.
        const koreaTieLater = coalescedRepaint(root, 'themes-korea-tie', () => { try { paintKoreaTie(); } catch (_) { /* a tie never takes the themes route down */ } });
        const paintKoreaTie = () => {
          requestKrInvestorFlows(root, koreaTieLater);
          // 한국's own tie: the US semiconductor session, the KOSPI session after it and foreign flows. The session's US index
          // sentence is 오늘's, so this block links there instead of repeating it. It is the view's head: the day's story
          // comes before the stage list and the AI reading.
          const anchor = documentRef.getElementById('kr-themes-artifact-read') || documentRef.getElementById('korea-screen-reading');
          if (!anchor) return;
          let host = documentRef.getElementById('korea-story');
          if (!host) { host = documentRef.createElement('section'); host.id = 'korea-story'; host.className = 'story-tie'; host.setAttribute('aria-label', '미국장과 한국장'); }
          if (host.nextElementSibling !== anchor) anchor.insertAdjacentElement('beforebegin', host);
          // The session pair and the flows are 시장 상태 › 한국's (one owner per fact): this view says the same US session from
          // the theme list's seat (korea-theme-tie.js) — whether the stages under it carry it yet — and links there.
          const lines = koreaThemeTie(koreaSessionLink({ history: root._aioHistory || [], flows: krInvestorFlowView(root) }), krCloseSession(store?.getState?.()?.screener?.rows || [])).map((line) => openingLine(documentRef, line));
          if (lines.length) {
            const link = documentRef.createElement('button');
            link.type = 'button'; link.className = 'flow-next-link'; Object.assign(link.dataset, { action: 'showPage', arg: 'signal', view: 'korea' }); link.textContent = '미국장과 한국장은 시장 상태에서 →';
            lines.at(-1).append(' ', link);
          }
          // The day comes first on 한국 (DESIGN §4): the session pair is the view's head; the
          // theme block under it opens with its own reading (sectors.js renderKrThemeArtifact) and no longer heads.
          if (lines.length) lines[0].dataset.headline = '';
          documentRef.getElementById('kr-themes-artifact-read')?.querySelectorAll?.('[data-headline]').forEach((node) => { if (lines.length) delete node.dataset.headline; });
          host.replaceChildren(...lines);
          host.hidden = !lines.length;
        };
        const paintScreenReadings = () => {
          const { playbook } = themePlaybookForRoot(root, store);
          // 요약 opens on where the money went: block 1 (the day) and block 2 (groups × windows), a lazy chunk. They are this
          // screen's answer, so the story tie's "오른 곳" line is not painted here.
          import('../components/themes-rotation.js').then(({ renderThemesRotation }) => renderThemesRotation({ documentRef, root })).catch(() => {});
          paintKoreaTie();
          renderScreenReading({ documentRef, root, screen: 'themes', shownBasis: playbook.asOfByMarket?.US || null });
          renderScreenReading({ documentRef, root, screen: 'korea', shownBasis: playbook.asOfByMarket?.KR || null });
        };
        const renderNow = () => {
          cancelScheduledRender();
           renderThemes({ documentRef, root, store, route });
          renderRRGStatus({ documentRef, root, store, route });
          renderRRGCanvas({ documentRef, root, store, route });
           renderThemePerformanceBars({ documentRef, root, store, route });
           renderKrThemeArtifact({ documentRef, root, store });
          renderDetail();
           renderThemeStrength({ documentRef, root, store }); // P1417
          // The sector template bars and the theme 200-day tiles (a lazy chunk, technical/setup-board.js).
          // The AI supply chain card (a lazy chunk) paints into its static #themes-ai-chain slot; creating the host here
          // raced aio-core's verdict-after-header reorder. The 요약 tab opens on the rotation block's day sentence (themes-rotation.js).
          if (route === 'themes') import('../components/setup-board-view.js').then(({ renderThemesSetup }) => renderThemesSetup({ documentRef, root, rows: store?.getState?.()?.screener?.rows || [] })).catch(() => {});
          if (route === 'themes') import('../components/ai-chain-flow.js').then(({ paintThemesAiChain }) => paintThemesAiChain(documentRef, root)).catch(() => {});
           try { renderThemePlaybook({ documentRef, root, store }); renderThemeDetailPlaybook({ documentRef, root }); if (detailPanel?.style.display === 'block') renderThemeDetailTeach({ documentRef, root, store }); } catch (_) { /* the forward read never takes the themes route down */ } // P1743; v58.75 the teach block reads the playbook just built
           try { paintScreenReadings(); } catch (_) { /* a reading never takes the themes route down */ }
           try { renderSectorMap({ documentRef, root, store }); renderThemeDaySplits({ documentRef, root, store }); } catch (_) { /* the map never takes the themes route down */ } // 2026-10-13 S&P 500 map; v59.51 day splits
           syncVerdictView(documentRef, root);
           syncStandalone();
           restoreDetailFocus?.();
         };
        const scheduleRender = () => {
          if (pendingFrame) return;
          const view = documentRef.defaultView;
          const run = () => { if (pendingFrame) renderNow(); };
          pendingFrame = {};
          // A hidden tab never runs rAF; the timer bounds the wait so a background refresh still lands.
          if (typeof view?.requestAnimationFrame === 'function') pendingFrame.raf = view.requestAnimationFrame(run);
          pendingFrame.timer = typeof view?.setTimeout === 'function' ? view.setTimeout(run, 250) : null;
          if (pendingFrame.raf == null && pendingFrame.timer == null) { pendingFrame = null; renderNow(); }
        };
        bag.add(() => cancelScheduledRender());
        // v58.75 (persona review): the AI chat reads one theme's criteria, reasons, roles and scenarios through this global
        // ({ headline, items: [{ label, met, value, principle }], ... }). It stays after unmount — the store is the app's one.
        root._aioThemeCriteriaFor = (themeId) => { try { return themeCriteriaSummary(root, store, themeId); } catch (_) { return null; } };
        renderNow();
        // The scatter redraws when its frame changes width (rotation, sidebar, window resize). Height changes
        // from the redraw itself are ignored, so the observer cannot loop.
        const rrgFrame = documentRef.getElementById('rrg-canvas-frame');
        const FrameObserver = documentRef.defaultView?.ResizeObserver;
        if (rrgFrame && typeof FrameObserver === 'function') {
          let lastFrameWidth = rrgFrame.clientWidth;
          const frameObserver = new FrameObserver(() => {
            const frameWidth = rrgFrame.clientWidth;
            if (!frameWidth || frameWidth === lastFrameWidth) return;
            lastFrameWidth = frameWidth;
            renderRRGCanvas({ documentRef, root, store, route });
          });
          frameObserver.observe(rrgFrame);
          bag.add(() => frameObserver.disconnect());
        }
        // A link that asked for a section (국내 테마 from the KR screener) opens and shows it once.
        const handoff = consumeResearchHandoff({ root, routeId: 'themes' });
        const anchorId = handoff?.context?.anchor ? String(handoff.context.anchor) : '';
        if (/^[a-z0-9-]+$/i.test(anchorId)) {
          const section = documentRef.getElementById(anchorId);
          const fold = section?.closest?.('details');
          if (fold) fold.open = true;
          if (section) root._aioShowViewOf?.(section); // the section's view (page-views.js)
          section?.scrollIntoView?.({ block: 'start' });
        }
        // Not settling (audit 12/2: the DOM kept changing every 20–35 s): bootstrap re-normalizes the themes slice on every
        // aio:liveQuotes tick and this subscription rebuilt the whole page each time. A themes change whose shape (items,
        // rotation points, the open theme and its members) is unchanged now repaints only the quote cells; a new screener
        // slice or a changed shape still renders the page.
        const shapeOf = (themes) => JSON.stringify([(themes?.items || []).map((item) => [item?.id, item?.quadrant, item?.rsRatio, item?.rsMomentum]),
          themes?.selectedDetail?.id || null, themes?.selectedDetail?.leaders || null, themes?.selectedDetail?.quoteBasis?.session || null]);
        let lastScreener = store?.getState?.()?.screener, lastThemes = store?.getState?.()?.themes, lastShape = shapeOf(lastThemes);
        const unsubscribe = store?.subscribe?.((state) => {
          if (state?.screener !== lastScreener) { lastScreener = state?.screener; lastThemes = state?.themes; lastShape = shapeOf(lastThemes); renderNow(); return; }
          if (state?.themes === lastThemes) return;
          lastThemes = state?.themes;
          const shape = shapeOf(lastThemes);
          if (shape !== lastShape) { lastShape = shape; renderNow(); } else paintThemeQuotes(page, lastThemes);
        });
        if (typeof unsubscribe === 'function') bag.add(unsubscribe);
        const eventTarget = documentRef || root;
        ['aio:themesViewChanged', 'aio:refresh:done', 'aio:colorThemeChanged'].forEach((eventName) => {
          eventTarget?.addEventListener?.(eventName, scheduleRender);
          bag.add(() => eventTarget?.removeEventListener?.(eventName, scheduleRender));
        });
        // The refresh scheduler announces on window; the document registration above stays.
        if (typeof root?.addEventListener === 'function' && root !== eventTarget) {
          root.addEventListener('aio:refresh:done', scheduleRender);
          bag.add(() => root.removeEventListener?.('aio:refresh:done', scheduleRender));
        }
        // Every input the page and its detail read repaints through the one landing signal (src/ui/route-inputs.js): the
        // playbook's stage history and macro tie (data.json, macro-history), member quotes (live quotes, screener rows).
        bag.add(onRouteInputs(root, 'themes', [...OPENING_INPUTS, '_aioHistory', 'serverData', 'rotationHistory', 'screenerRows', '_aioMacroHistory', '_aioScenarioState', '_aioEarningsCalendarArtifact', '_aioConsensusEstimates', '_aioKrInvestorFlows', '_aioMarketTemperature', '_aioMarketDay'], scheduleRender));
        // Live quotes touch their own cells and the Korean live fold only.
        bag.add(onRouteInputs(root, 'themes', ['liveQuotes'], () => { paintThemeQuotes(page, store?.getState?.()?.themes); syncKrLiveBlocks(documentRef, root); }));
        const onThemeDetailShown = (event) => {
          // The native detail surfaces consume the normalized store selection;
          // the legacy event payload remains a compatibility notification only.
          if (deepLinkHint) deepLinkHint.hidden = true;
          stopCloseFollow?.(); // a reopened detail ends the close-focus follow
          if (detailPanel) {
            detailPanel.style.display = 'block';
            if (event?.detail?.themeId) detailPanel.dataset.currentTheme = String(event.detail.themeId);
          }
          syncStandalone();
          renderDetail();
          // Needs the theme id set above; each render has its own guard so a failure in one still draws the other.
          try { renderThemeDetailPlaybook({ documentRef, root }); } catch (error) { root?._aioLog?.('warn', 'themes', `테마 상세 플레이북 렌더 실패: ${error?.message || error}`); }
          try { renderThemeDetailTeach({ documentRef, root, store }); } catch (error) { root?._aioLog?.('warn', 'themes', `테마 상세 읽기 렌더 실패: ${error?.message || error}`); }
          // The architecture listener synchronously refreshes the store before this
          // compatibility event reaches the mounted page. The store subscription is
          // the sole detail renderer; this listener owns visibility only.
        };
        // A quadrant chip can sit in the 사분면별 섹터 fold, which closes itself once quadrants render; returning
        // focus opens the fold first, since a node inside a closed <details> cannot take focus.
        const revealTrigger = (node) => { const fold = node?.closest?.('details'); if (fold && !fold.open) fold.open = true; };
        const onThemeDetailClosed = () => {
          delete page.dataset.themeDetail; // the list comes back first, so the trigger can take focus and be scrolled to
          const trigger = currentDetailTrigger();
          revealTrigger(trigger);
          trigger?.setAttribute?.('aria-expanded', 'false');
          trigger?.scrollIntoView?.({ block: 'center' });
          trigger?.focus?.({ preventScroll: true });
          const closedAt = Date.now();
          // CI still lost focus when the replacing render came from a host outside renderNow (or after 3s under
          // CPU throttling), so a short-lived observer on the page also retries.
          // It stopped after the first successful re-focus and after 10s, so a second replacing render (or
          // one after 10s under 4x CPU) still dropped focus to <body> (main CI, #62, #73). It now follows the focused
          // trigger: whenever that node is removed while focus sits on <body>, the current trigger for the same theme
          // takes focus. It stops once the reader moves focus elsewhere (a blur onto <body> while the trigger is still
          // mounted is the reader's own click), when a detail opens again, or after 60s.
          stopCloseFollow?.();
          let observer = null;
          let focused = documentRef.activeElement === trigger ? trigger : null;
          // A blur of a still-mounted trigger (checked after the event, since a removal may also report focusout) is
          // the reader leaving; a later replacing render must not pull focus back.
          const onFocusOut = (event) => {
            if (event.target !== focused) return;
            documentRef.defaultView?.queueMicrotask?.(() => { if (focused?.isConnected && documentRef.activeElement !== focused) stop(); });
          };
          const stop = () => { restoreDetailFocus = null; observer?.disconnect?.(); observer = null; stopCloseFollow = null; documentRef.removeEventListener?.('focusout', onFocusOut, true); };
          stopCloseFollow = stop;
          documentRef.addEventListener?.('focusout', onFocusOut, true);
          restoreDetailFocus = () => {
            if (Date.now() - closedAt > 60000) { stop(); return; }
            const active = documentRef.activeElement;
            // The panel's own close button keeps focus while hidden until something else takes it; that is not the reader moving on.
            if (active && active !== documentRef.body && !detailPanel?.contains?.(active)) {
              const id = active.dataset?.arg || active.dataset?.themeId;
              if (active === focused || (id && id === detailTriggerId && page?.contains?.(active))) { focused = active; return; }
              stop();
              return;
            }
            if (focused && documentRef.contains(focused) && !detailPanel?.contains?.(active)) { stop(); return; } // the reader blurred a still-mounted trigger
            const next = currentDetailTrigger();
            if (!next) return;
            revealTrigger(next);
            next.setAttribute?.('aria-expanded', 'false');
            next.focus?.({ preventScroll: true });
            // A replacement still hidden mid-render refuses focus; keep watching until focus actually lands.
            if (documentRef.activeElement === next) focused = next;
          };
          const Observer = documentRef.defaultView?.MutationObserver;
          if (Observer && page) { observer = new Observer(() => restoreDetailFocus?.()); observer.observe(page, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'style', 'open', 'class'] }); }
          documentRef.defaultView?.setTimeout?.(() => { if (stopCloseFollow === stop) stop(); }, 60500);
          if (detailPanel) {
            detailPanel.style.display = 'none';
            delete detailPanel.dataset.currentTheme;
          }
          clearDetailHosts();
        };
        // The trigger the reader clicked (sector cards, sub-theme ranking, CAPEX flow, stage table) is kept so
        // closing the detail returns to that row. v59.51: the detail is a view of its own, so the panel no longer moves
        // under the clicked section.
        let detailTrigger = null;
        let detailTriggerKey = null;
        let detailTriggerId = '';
        let deepLinkHint = null;
        const currentDetailTrigger = () => detailTrigger && documentRef.contains(detailTrigger) ? detailTrigger
          : [...(page?.querySelectorAll?.('[data-action="showThemeDetail"], [data-theme-id]') || [])]
            .find((node) => !detailPanel?.contains?.(node) && JSON.stringify([node.dataset.action, node.dataset.arg, node.dataset.themeId, node.getAttribute('aria-label')]) === detailTriggerKey)
          // A re-render may refresh the label (numbers in it); the theme id alone still names the same trigger.
          || (detailTriggerId ? [...(page?.querySelectorAll?.('[data-action="showThemeDetail"], [data-theme-id]') || [])]
            .find((node) => !detailPanel?.contains?.(node) && (node.dataset.arg || node.dataset.themeId) === detailTriggerId) : null);
        const onThemeTriggerClick = (event) => {
          const trigger = event?.target?.closest?.('[data-action="showThemeDetail"], [data-theme-id]');
          if (!trigger || !page?.contains?.(trigger) || detailPanel?.contains?.(trigger)) return;
          detailTrigger = trigger;
          detailTriggerKey = JSON.stringify([trigger.dataset.action, trigger.dataset.arg, trigger.dataset.themeId, trigger.getAttribute('aria-label')]);
          detailTriggerId = trigger.dataset.arg || trigger.dataset.themeId || '';
          trigger.setAttribute('aria-controls', 'theme-detail-panel');
          trigger.setAttribute('aria-expanded', 'true');
        };
        documentRef?.addEventListener?.('click', onThemeTriggerClick, true);
        bag.add(() => documentRef?.removeEventListener?.('click', onThemeTriggerClick, true));
        const ensureReturnButton = () => {
          if (!detailPanel || detailPanel.querySelector('.theme-detail-return')) return;
          const back = documentRef.createElement('button');
          back.type = 'button';
          back.className = 'flow-next-link theme-detail-return';
          back.textContent = '← 테마 목록으로';
          // The way back closes the detail; the close handler reopens the trigger's fold, scrolls to it and focuses it.
          back.addEventListener('click', () => {
            if (typeof root.closeThemeDetail === 'function') root.closeThemeDetail();
            else eventTarget?.dispatchEvent?.(new CustomEvent('aio:themeDetailClosed'));
          });
          // The way back and the close button share one head row (one row of chrome, not two blocks).
          const bar = documentRef.createElement('div');
          bar.className = 'thp-detail-head';
          bar.append(back);
          const close = detailPanel.querySelector(':scope > .btn-close');
          if (close) bar.append(close);
          detailPanel.prepend(bar);
        };
        const onDetailShownPlacement = () => {
          ensureReturnButton();
          const trigger = currentDetailTrigger(); trigger?.setAttribute?.('aria-controls', 'theme-detail-panel'); trigger?.setAttribute?.('aria-expanded', 'true');
          detailPanel?.scrollIntoView?.({ block: 'start' });
        };
        eventTarget?.addEventListener?.('aio:themeDetailShown', onDetailShownPlacement);
        bag.add(() => eventTarget?.removeEventListener?.('aio:themeDetailShown', onDetailShownPlacement));
        eventTarget?.addEventListener?.('aio:themeDetailShown', onThemeDetailShown);
        eventTarget?.addEventListener?.('aio:themeDetailClosed', onThemeDetailClosed);
        bag.add(() => eventTarget?.removeEventListener?.('aio:themeDetailShown', onThemeDetailShown));
        bag.add(() => eventTarget?.removeEventListener?.('aio:themeDetailClosed', onThemeDetailClosed));
        const legacyAddress = applyLegacyThemeDetailAddress(root); // An old #theme-detail/<id> keeps its id
        const pendingThemeId = takePendingThemeDetail(root);
        if (pendingThemeId) queueMicrotask(() => requestThemeDetail(pendingThemeId));
        // v58.75 (persona review): every way into the Korean theme detail (artifact rows, legacy cards, other screens via
        // openKrThemeDetail) goes through window.showKrThemeDetail; while 테마 is mounted it also fills the completed-close
        // member table and keeps the (otherwise hidden) live fold visible around the open panel.
        const originalShowKr = typeof root?.showKrThemeDetail === 'function' && !root.showKrThemeDetail.__aioCloseDetail ? root.showKrThemeDetail : null;
        if (originalShowKr) {
          const wrappedShowKr = function showKrThemeDetailWithClose(themeId, ...rest) {
            const liveFold = documentRef.getElementById('kr-themes-live');
            if (liveFold) liveFold.hidden = false;
            // An open US theme is a view of its own that covers 한국 and keeps its id in the address, so a Korean theme
            // opened over it closes it first (without the close's return to the US trigger).
            if (detailPanel?.style.display === 'block' && detailPanel.dataset.currentTheme) {
              if (typeof root.closeThemeDetail === 'function') root.closeThemeDetail(); else onThemeDetailClosed();
              stopCloseFollow?.();
            }
            const out = originalShowKr.call(this, themeId, ...rest);
            try { renderKrCloseDetail({ documentRef, root, store, themeId }); } catch (_) { /* the close table never blocks the live detail */ }
            pickTheme(documentRef, root, 'KR', `KR:${themeId}`); // the 한국 theme list follows the opened theme
            return out;
          };
          wrappedShowKr.__aioCloseDetail = true;
          root.showKrThemeDetail = wrappedShowKr;
          bag.add(() => { if (root.showKrThemeDetail === wrappedShowKr) root.showKrThemeDetail = originalShowKr; });
        }
        const krPanel = krDetailPanelOf(documentRef);
        const PanelObserver = documentRef.defaultView?.MutationObserver;
        if (krPanel && typeof PanelObserver === 'function') {
          const panelObserver = new PanelObserver(() => syncKrLiveBlocks(documentRef, root));
          panelObserver.observe(krPanel, { attributes: true, attributeFilter: ['style'] });
          bag.add(() => panelObserver.disconnect());
        }
        const pendingKrThemeId = String(root?._aioOpenKrThemeDetailOnThemes || '').trim();
        if (pendingKrThemeId) {
          delete root._aioOpenKrThemeDetailOnThemes;
          // After this mount's own renders (they reset the Korean theme fold), so the opened detail stays open.
          const openTimer = root?.setTimeout?.(() => root.openKrThemeDetail?.(pendingKrThemeId, { settle: true }), 0);
          bag.add(() => root?.clearTimeout?.(openTimer));
        }
        const deepLink = legacyAddress?.named ? { ...legacyAddress, themeId: null } : themeDetailDeepLink(root?.location?.hash, root); // a named id already opened above
        const deepLinkId = String(deepLink?.themeId || '').trim();
        if (deepLinkId) queueMicrotask(() => requestThemeDetail(deepLinkId));
        if (deepLink?.requested && !deepLink.unknown && !store?.getState?.()?.themes?.selectedDetail && detailPanel) {
          deepLinkHint = documentRef.createElement('p');
          deepLinkHint.className = 'theme-detail-deep-link-hint';
          deepLinkHint.textContent = deepLinkId
            ? '주소의 테마 상세를 열지 못하면 위 섹터 카드나 세부 테마 순위에서 같은 테마를 골라 주세요.'
            : '테마 상세 — 주소에 테마가 지정되지 않았습니다. 위 섹터 카드나 세부 테마 순위에서 테마를 고르면 여기에 상세가 열립니다.';
          detailPanel.appendChild(deepLinkHint);
          detailPanel.style.display = 'block';
          bag.add(() => deepLinkHint?.remove?.());
        }
        bag.add(() => {
          if (page.dataset.aioArchitectureRenderer === 'native') delete page.dataset.aioArchitectureRenderer;
          if (container?.dataset.aioThemesRenderer === 'native') delete container.dataset.aioThemesRenderer;
          if (rrgStatusHost?.dataset.aioRrgStatusRenderer === 'native') delete rrgStatusHost.dataset.aioRrgStatusRenderer;
          if (rrgCanvasHost?.dataset.aioRrgChartRenderer === 'native') delete rrgCanvasHost.dataset.aioRrgChartRenderer;
            if (performanceBarsHost?.dataset.aioThemePerformanceBarsRenderer === 'native') delete performanceBarsHost.dataset.aioThemePerformanceBarsRenderer;
           if (detailPanel?.dataset.aioThemeDetailPanelRenderer === 'native') {
             detailPanel.style.display = 'none';
             delete detailPanel.dataset.aioThemeDetailPanelRenderer;
             delete detailPanel.dataset.currentTheme;
           }
          clearDetailHosts();
        });
      }
      bag.add(() => {
        if (page.dataset.aioArchitectureRoute === route) delete page.dataset.aioArchitectureRoute;
        if (page.dataset.aioArchitectureSlice === 'themes') delete page.dataset.aioArchitectureSlice;
      });
      return () => bag.dispose();
    }
  };
}
