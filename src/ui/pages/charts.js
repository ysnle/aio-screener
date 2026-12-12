// 기술적 분석 — a screen of its own, like 매크로. "기술적 분석에서는 시장 지수와
// 대표 종목/대장주들을 분석해서 하나하나 보여줘야" — the screen holds the one chart analysis slot (#stock-chart-section,
// stock-chart.js) that the 종목 screen's 차트 tab used to hold. Three views: 시장 지수 (one card per index) and 대표 종목
// (the largest S&P 500 weights and the day's material movers, with the screener's fields as the raw table under them),
// both the same card part (market-candles.js, each card read from the bars it draws), and 종목 분석, the slot alone
// (2026-11-20: under both card views it made each over 10,000px tall on a phone). The page's search, a card or a row
// opens its symbol there.
import { createResourceBag } from '../../platform/lifecycle.js';
import { clearKnowledgeArrival, renderKnowledgeArrival } from '../components/knowledge-arrival.js';
import { refreshSharedArtifact, screenerRowsState } from '../../data/shared-artifacts.js';
import { subscribeToSlices } from '../../state/memoize.js';
import { OPENING_INPUTS, onRouteInputs } from '../route-inputs.js';
import { chartsConclusion, chartsHeaderBasis, chartsLeadLine, confirmationLine, coreStockRows, indexChartReadings, stockGroupLabels, stockGroupSaid, stockTableSessionBehind } from '../../domain/technical/market-charts.js';
import { crossConfirmation } from '../../domain/technical/index-read.js';
import { marketInterpretation } from '../../data/selectors/interpretation.js';
import { buildSetupBoard } from '../../domain/technical/setup-board.js';
import { sessionChipText } from '../components/session-lag.js';
import { levelText, signedText } from '../../domain/shared/number.js';
import { installStockChart, showChartSubject } from '../components/stock-chart.js';
import { hasChartRequest, takeChartRequest } from '../components/chart-request.js';
import { createChartCards, INDEX_CARD_PRICE_PX } from '../components/market-candles.js';
import { el } from '../components/dom.js';
import { kindFold } from '../components/indicator-face.js';
import { renderIndexStandings, renderReboundLink } from '../components/market-story.js';
import { shortDate } from '../../domain/content/date-labels.js';
import { otherCloseLabel } from '../../domain/market/session/page-close.js';
import { historyWaitText, renderDataState } from '../components/data-state.js';
import { MARKET_DAY } from '../../data/artifact-registry.js';
import { renderScreenReading } from '../components/screen-reading.js';
import { renderStoryTie } from '../components/story-tie.js';

// The screener carries the S&P 500 weights column-encoded ({columns, rows}); the published file carries objects.
function weightRows(meta) {
  if (Array.isArray(meta)) return meta;
  if (!Array.isArray(meta?.rows) || !Array.isArray(meta?.columns)) return [];
  return meta.rows.map((row) => (Array.isArray(row) ? Object.fromEntries(meta.columns.map((column, index) => [column, row[index]])) : row));
}

function screenerOf(root, store) {
  const state = store?.getState?.() || {};
  let rows = state.screener?.rows;
  if (!Array.isArray(rows) || !rows.length) { try { rows = root?._aioGetCanonicalScreenerRows?.() || []; } catch (_) { rows = []; } }
  return { screener: { data: Object.fromEntries(rows.filter((row) => row?.sym).map((row) => [row.sym, row])) }, universe: rows, indexWeights: weightRows(state.screener?.metadata?.indexWeights) };
}

// The screener's own fields for the same stocks, the raw table under the cards. The trend word is the card's (read from
// the bars it draws), so the table carries numbers only.
function stockTable(doc, rows, asOf, open, current, GROUPS) {
  const table = el(doc, 'table', null, 'charts-table');
  // rows from an earlier session than the header's index close say their own session, with the
  // same words as 테마와 섹터 ("11/16 종가 기준, 11/17 반영 전").
  const behind = stockTableSessionBehind(rows, asOf);
  if (behind) table.append(el(doc, 'caption', sessionChipText(behind, String(asOf).slice(0, 10)), 'charts-table__session'));
  const head = el(doc, 'tr');
  const NAMES = ['종목', '1일', '50일선', '200일선', '장중 고점 대비', 'RSI'];
  for (const name of NAMES) head.append(el(doc, 'th', name));
  table.append(el(doc, 'thead'), el(doc, 'tbody'));
  table.tHead.append(head);
  const pct = (value) => (Number.isFinite(value) ? `${signedText(value, 1)}%` : '—');
  // A group row names each part (S&P 500 비중 상위, 11/20 크게 움직인 종목) where the table note used to.
  let group = null;
  for (const pick of rows) {
    if (pick.group !== group) {
      group = pick.group;
      const label = el(doc, 'tr', null, 'charts-group');
      const cell = el(doc, 'th', GROUPS[group] || '', 'charts-group__label');
      cell.colSpan = 6;
      cell.scope = 'colgroup';
      label.append(cell);
      table.tBodies[0].append(label);
    }
    const line = el(doc, 'tr', null, 'charts-stock-row');
    line.dataset.group = pick.group;
    line.dataset.symbol = pick.sym;
    if (pick.sym === current) line.setAttribute('aria-current', 'true');
    const nameCell = el(doc, 'td');
    const button = el(doc, 'button', pick.sym, 'charts-stock');
    button.type = 'button';
    button.title = `${pick.name} 차트 분석 열기`;
    button.addEventListener('click', (event) => { event.stopPropagation(); open(pick.sym); });
    nameCell.append(button, el(doc, 'span', pick.name === pick.sym ? '' : pick.name, 'charts-stock-name'));
    // The whole row opens the slot; the symbol button stays the keyboard and screen-reader control.
    line.addEventListener('click', () => open(pick.sym));
    // Each value cell names its column, so the phone layout stacks a row without the header (chart-quality.css).
    const cells = [pct(pick.ret1d), pct(pick.vs50), pct(pick.vs200), pct(pick.fromHigh), Number.isFinite(pick.rsi) ? pick.rsi.toFixed(0) : '—']
      .map((text, i) => { const cell = el(doc, 'td', text); cell.dataset.label = NAMES[i + 1]; return cell; });
    line.append(nameCell, ...cells);
    table.tBodies[0].append(line);
  }
  return table;
}

// The cross-confirmation table under the opening line: one row per index, the side of its prior swing high and low.
function confirmationTable(doc, confirmation) {
  const table = el(doc, 'table', null, 'charts-table charts-confirm');
  const names = ['지수', '직전 고점', '직전 저점', '50일선'];
  const head = el(doc, 'tr');
  for (const name of names) head.append(el(doc, 'th', name));
  table.append(el(doc, 'thead'), el(doc, 'tbody'));
  table.tHead.append(head);
  const swing = (point, past, word, held) => (point ? `${past ? word : held} · ${levelText(point.value)} (${shortDate(point.date)})` : '—');
  for (const row of confirmation.rows) {
    const line = el(doc, 'tr');
    // A row closed on another session than the line's date says its own. Each cell names its column (data-label): under
    // 600px the rows stack as cards (responsive.css), so a 390px phone never scrolls the table sideways.
    const cells = [swing(row.swingHigh, row.aboveHigh, '넘음', '못 넘음'), swing(row.swingLow, row.belowLow, '깨짐', '지킴'), `${row.s50 == null ? '—' : `${signedText(row.s50, 1)}%`}${row.weakest ? ' · 가장 약함' : ''}`]
      .map((text, index) => { const cell = el(doc, 'td', text); cell.dataset.label = names[index + 1]; return cell; });
    line.append(el(doc, 'th', `${row.label}${row.asOf !== confirmation.asOf ? ` (${shortDate(row.asOf)})` : ''}`), ...cells);
    table.tBodies[0].append(line);
  }
  return table;
}

// A card's raw-table row: "직전 고점 7,757(10/21) 못 넘음 · 저점 6,910(11/20) 지킴" (the card's reading line says what it means).
function swingLine(row) {
  const side = (point, past, word, held, name) => (point ? `${name} ${levelText(point.value)}(${shortDate(point.date)}) ${past ? word : held}` : '');
  return [side(row.swingHigh, row.aboveHigh, '넘음', '못 넘음', '직전 고점'), side(row.swingLow, row.belowLow, '깨짐', '지킴', '저점')].filter(Boolean).join(' · ');
}

const STOCK_GROUPS = Object.freeze(['weight', 'mover']);
// The view that holds the analysis slot (page-views.css); stock-chart.js opens it by the slot itself (showViewOf).
const SLOT_VIEW = 'analysis';

function renderBasis(documentRef, root, asOf) {
  const node = documentRef.getElementById('charts-basis');
  // One date per page: the topbar names the close; the subtitle keeps only a different close.
  if (node) node.textContent = asOf ? otherCloseLabel(asOf, '종가', undefined, root?._aioHistory) : historyWaitText(root);
}

function render(documentRef, root, store, page, cards, stockCards, basis) {
  const history = root?._aioHistory || [];
  const readings = indexChartReadings(history);
  const set = (id, text) => { const node = documentRef.getElementById(id); if (node) node.textContent = text; };
  const grid = documentRef.getElementById('charts-index-grid');
  if (grid && !readings.length && root?.__aioHistoryLoadState === 'failed') {
    grid.dataset.state = 'failed';
    set('charts-conclusion', historyWaitText(root));
  } else if (grid) delete grid.dataset.state;
  // The opening line and the table under it read the five US indexes against one another (crossConfirmation).
  const confirmation = crossConfirmation(history);
  let table = documentRef.getElementById('charts-confirm');
  // The check table sits under the charts (chart first, then the check row), above the rebound line and the past falls.
  if (!table && grid) { table = el(documentRef, 'div', null, 'charts-confirm-host aio-table-scroll'); table.id = 'charts-confirm'; grid.after(table); }
  // Each index card carries its own check line (swingLine); the table of every confirming index (다우
  // and 동일가중 have no card) is the raw-table fold under the cards.
  if (table) {
    table.hidden = !confirmation;
    const wasOpen = !!table.querySelector('details')?.open;
    const fold = confirmation ? kindFold(documentRef, 'raw-table', '지수별 직전 고점·저점 확인', [confirmationTable(documentRef, confirmation)]) : null;
    if (fold) fold.open = wasOpen;
    table.replaceChildren(...(fold ? [fold] : []));
  }
  const keyed = (confirmation?.rows || []).filter((row) => row.field || row.id);
  const swing = Object.fromEntries(keyed.map((row) => [row.field || row.id, swingLine(row)]));
  const swingRows = Object.fromEntries(keyed.map((row) => [row.field || row.id, row]));
  const screened = screenerOf(root, store);
  // The index grid dates itself (basisOf) and reports the date to the header before the stock parts read it. The Nasdaq
  // card's leader check reads the screener's breakout count of its session.
  cards.update(history, null, { leaders: buildSetupBoard(screened.universe).breakouts, swing, swingRows });
  // Under the index cards, one line for the rebound 시장 상태 tracks (hidden without one), then this fall among each
  // index's past falls (the long-run tables; hidden without them).
  if (grid) {
    let standings = documentRef.getElementById('charts-fall-standings');
    if (!standings) { standings = el(documentRef, 'div', null, 'charts-standings'); standings.id = 'charts-fall-standings'; standings.hidden = true; (documentRef.getElementById('charts-screen-reading') || grid).after(standings); }
    let track = documentRef.getElementById('charts-rebound-track');
    if (!track) { track = el(documentRef, 'div', null, 'charts-rebound'); track.id = 'charts-rebound-track'; track.hidden = true; (documentRef.getElementById('charts-screen-reading') || grid).after(track); }
    renderReboundLink({ documentRef, root, host: track });
    renderIndexStandings({ documentRef, root, host: standings });
  }
  const asOf = basis();
  const day = root?.[MARKET_DAY.key] || null;
  const rows = coreStockRows({ ...screened, day });
  const labels = stockGroupLabels(day);
  // The 대표 종목 view's head sentence (stockGroupSaid) sits under its title.
  const stocksTitle = documentRef.getElementById('charts-stocks-title');
  if (stocksTitle) {
    let lead = documentRef.getElementById('charts-stocks-lead');
    if (!lead) { lead = el(documentRef, 'p', '', 'charts-lead'); lead.id = 'charts-stocks-lead'; lead.dataset.headline = ''; stocksTitle.insertAdjacentElement('afterend', lead); }
    lead.textContent = stockGroupSaid(rows);
    lead.hidden = !lead.textContent;
  }
  for (const group of STOCK_GROUPS) {
    const list = rows.filter((row) => row.group === group);
    stockCards[group].setSpecs(list.map((row) => ({ key: row.sym, label: row.name, symbol: row.sym, group })));
    stockCards[group].update(history, asOf, { recent: day?.recent || null, vs50: Object.fromEntries(list.map((row) => [row.sym, row.vs50])) });
    const box = documentRef.getElementById(`charts-stock-${group}`);
    if (box) box.hidden = !list.length && (group === 'mover' || rows.length > 0);
    const title = box?.querySelector?.('.charts-group-title');
    if (title) title.textContent = labels[group];
  }
  const host = documentRef.getElementById('charts-stock-table');
  const raw = documentRef.getElementById('charts-stock-raw');
  if (raw) raw.hidden = !rows.length;
  if (host && rows.length) {
    const open = (sym) => showChartSubject({ documentRef, root, symbol: sym, byReader: true, scroll: true });
    host.replaceChildren(stockTable(documentRef, rows, asOf, open, root?._aioChartSubject || '', labels));
  } else {
    const grid = documentRef.getElementById('charts-weight-grid');
    if (grid) renderDataState(grid, screenerRowsState(root) === 'failed' ? { state: 'error', text: '종목 지표를 받지 못했습니다' } : { state: 'loading', lines: 5 });
  }
  page.dataset.aioChartsRendered = String(readings.length);
}

export function createChartsPage({ root = globalThis, documentRef, store, route = 'charts' } = {}) {
  return {
    route,
    mount() {
      const bag = createResourceBag();
      const page = documentRef?.getElementById(`page-${route}`);
      if (!page) return () => bag.dispose();
      page.dataset.aioArchitectureRoute = route;
      page.dataset.aioArchitectureRenderer = 'native';
      // What a research document sent the reader here to check (#charts?metric=…, also from the retired #technical).
      renderKnowledgeArrival({ documentRef, root, routeId: route });
      bag.add(() => clearKnowledgeArrival({ documentRef, routeId: route }));
      let alive = true;
      bag.add(() => { alive = false; });
      const open = (sym) => showChartSubject({ documentRef, root, symbol: sym, byReader: true, scroll: true });
      // The header, the conclusion and the stock parts follow the index cards' own close date; a card's bars arriving on
      // another session re-renders the stock parts once (the nested report inside a render only records the date).
      // `ready`: the grid reports once while it is built, before the render below exists.
      let basis = null, rendering = false, ready = false, readings = null;
      // The story tie reads more than the cards (the screener rows, data.json's session, the long-run tables), so it is
      // painted on every render from the cards' last readings, not only when the cards report.
      const paintStory = () => { if (readings) renderStoryTie({ documentRef, root, screen: 'charts', context: { readings } }); };
      const onIndexReadings = (list, asOf) => {
        readings = list;
        const node = documentRef.getElementById('charts-conclusion');
        // One plain sentence on what the cards agree on (chartsLeadLine); the label form stays the AI packet's.
        const confirmation = crossConfirmation(root?._aioHistory || []);
        let overall = null;
        try { overall = marketInterpretation(root)?.regime?.overall || null; } catch (_) { /* the lead stands without the verdict */ }
        if (node) {
          node.textContent = chartsLeadLine(list, confirmation, overall) || confirmationLine(confirmation) || chartsConclusion(list, confirmation);
          // The verdict the sentence ends on is 시장 상태's: the head leads there.
          if (overall && node.textContent) {
            const next = el(documentRef, 'button', '시장 상태 판정 보기 →', 'flow-next-link charts-lead__next');
            next.type = 'button';
            Object.assign(next.dataset, { action: 'showPage', arg: 'signal' });
            node.append(' ', next);
          }
        }
        paintStory();
        renderScreenReading({ documentRef, root, screen: 'charts', shownBasis: asOf || null }); // the AI reading on the cards' close
        renderBasis(documentRef, root, asOf);
        if (asOf === basis) return;
        basis = asOf;
        if (ready && !rendering) renderNow();
      };
      const cards = createChartCards({ documentRef, root, host: documentRef.getElementById('charts-index-grid'), pricePx: INDEX_CARD_PRICE_PX, onOpen: open, onReadings: onIndexReadings,
        basisOf: (list) => chartsHeaderBasis(list, root?._aioHistory) });
      bag.add(() => cards.dispose());
      // 대표 종목: the same card part, one grid per group; its bars load once its view is shown (a hidden view's never do).
      const stockCards = Object.fromEntries(STOCK_GROUPS.map((group) => [group, createChartCards({ documentRef, root, host: documentRef.getElementById(`charts-${group}-grid`), specs: [], lazy: true, onOpen: open })]));
      bag.add(() => Object.values(stockCards).forEach((grid) => grid.dispose()));
      const renderNow = () => {
        if (!alive || rendering) return;
        rendering = true;
        try { render(documentRef, root, store, page, cards, stockCards, () => basis); paintStory(); } finally { rendering = false; }
      };
      ready = true;
      renderNow();
      // The analysis slot (종목 분석 view): a request another screen handed over (openMarketChart, an old #technical link)
      // opens it at once and shows that view; otherwise it draws when its view is first shown — the symbol it showed last,
      // else SPY — so the other views load no analysis chart.
      const installSlot = () => installStockChart({ documentRef, root });
      const onRequest = () => { if (!hasChartRequest(root)) return; const sym = takeChartRequest(root); if (sym) open(sym); };
      // A request set while this screen is already open (an old caller that sets the request, then showPage('technical'),
      // lands here without a remount) is read when the screen is shown again.
      const onShown = (event) => { if (event?.detail === route) onRequest(); };
      const onView = (event) => { if (event?.detail?.page === page.id && event.detail.view === SLOT_VIEW) installSlot(); };
      for (const [eventName, handler] of [['aio:chartRequested', onRequest], ['aio:pageShown', onShown], ['aio:pageViewChanged', onView]]) {
        documentRef.addEventListener?.(eventName, handler);
        bag.add(() => documentRef.removeEventListener?.(eventName, handler));
      }
      if (hasChartRequest(root) || page.dataset.view === SLOT_VIEW) installSlot();
      const markRow = (event) => {
        const sym = event?.detail?.symbol || '';
        documentRef.querySelectorAll?.('#charts-stock-table tr[data-symbol]').forEach((row) => { if (row.dataset.symbol === sym) row.setAttribute('aria-current', 'true'); else row.removeAttribute('aria-current'); });
      };
      documentRef.addEventListener?.('aio:chartSubjectChanged', markRow);
      bag.add(() => documentRef.removeEventListener?.('aio:chartSubjectChanged', markRow));
      refreshSharedArtifact(root, MARKET_DAY).catch(() => {});
      const unsubscribe = store && subscribeToSlices(store, ['screener'], renderNow);
      if (unsubscribe) bag.add(unsubscribe);
      // Every input the cards, the standings and the story tie read repaints through the one landing signal.
      bag.add(onRouteInputs(root, route, [...OPENING_INPUTS, '_aioHistory', 'serverData', 'screenerRows', 'liveQuotes', MARKET_DAY.key, '_aioIndexLongrun', '_aioMacroHistory', '_aioBreadthContributors', '_aioEventBriefs'], renderNow));
      documentRef?.addEventListener?.('aio:refresh:done', renderNow);
      bag.add(() => documentRef?.removeEventListener?.('aio:refresh:done', renderNow));
      // The refresh scheduler announces on window; the document registration above stays.
      if (typeof root?.addEventListener === 'function' && root !== documentRef) {
        root.addEventListener('aio:refresh:done', renderNow);
        bag.add(() => root.removeEventListener?.('aio:refresh:done', renderNow));
      }
      bag.add(() => {
        delete page.dataset.aioArchitectureRoute;
        delete page.dataset.aioArchitectureRenderer;
      });
      return () => bag.dispose();
    }
  };
}
