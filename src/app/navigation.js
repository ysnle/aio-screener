// The 종목 selection: which company the 종목 screen shows, the screen it was opened from, and the openers the screener
// and portfolio rows use. installTickerSelection puts showTicker on window (classic scripts and src/ui call it by name)
// and registers the markup actions. The screen switch itself (showPage, back/forward) is js/aio-core.js: js/aio-ui.js
// paints the address's screen with it before the module graph runs.
import { registerActions } from '../ui/actions/registry.js';

// Company names for the symbols opened most often, used until the listing name arrives (the chat context and the
// loading line read _currentTickerName).
const TICKER_NAMES = {
  NVDA: 'NVIDIA Corporation',
  AAPL: 'Apple Inc.',
  MSFT: 'Microsoft Corp.',
  TSLA: 'Tesla Inc.',
  AMD: 'Advanced Micro Devices',
  AVGO: 'Broadcom Inc.',
  TSM: 'TSMC',
  INTC: 'Intel Corp.',
  GOOGL: 'Alphabet Inc.',
  META: 'Meta Platforms',
  AMZN: 'Amazon.com Inc.',
  PLTR: 'Palantir Technologies',
  ARM: 'ARM Holdings',
  COIN: 'Coinbase Global',
  CEG: 'Constellation Energy',
  CRWD: 'CrowdStrike Holdings',
  PANW: 'Palo Alto Networks',
  MU: 'Micron Technology',
  IONQ: 'IonQ Inc.',
  RKLB: 'Rocket Lab USA',
};

// A row on another screen opens the company there; that screen is the one the 종목 screen's "← origin" link returns to.
export function openTickerFrom(root, origin, sym) {
  if (typeof root.prevPage !== 'undefined') root.prevPage = origin;
  if (typeof root.showTicker === 'function') root.showTicker(sym);
}

export function createTickerSelection(root = globalThis, documentRef = root.document) {
  // The 종목 screen's "← origin" link returns to the outer screen it was opened from (its own tabs keep that origin).
  function recordTickerOrigin() { var page = documentRef.querySelector('.page.active'), route = page && page.id.replace(/^page-/, ''); if (root.AIO && root.AIO.state && route && !/^(ticker|technical|fundamental)$/.test(route)) root.AIO.state.tickerReturnRoute = route === 'theme-detail' ? 'themes' : route; }

  // The 종목 search is the command search's 종목 scope (src/ui/navigation/command-search.js), which checks a typed
  // symbol with _aioAcceptSymbol.
  function showTicker(tkr) {
    // Capture origin before showPage updates the legacy prevPage projection.
    // Entity switches within ticker retain that origin; the native renderer owns navigation.
    recordTickerOrigin();
    var _rawTicker = tkr; tkr = typeof root._aioNormalizeTickerInput === 'function' ? root._aioNormalizeTickerInput(tkr) : String(tkr || '').trim().toUpperCase(); // 005930/삼성전자 → 005930.KS
    if (!/^[A-Z0-9.\-]{1,12}$/.test(tkr)) {
      if (typeof root._aioTickerSearchMiss === 'function') root._aioTickerSearchMiss(_rawTicker); else if (typeof root.showToast === 'function') root.showToast('올바른 티커를 입력하세요.'); // Persistent message + candidates
      return;
    }
    root._aioTickerSelectionEpoch = (root._aioTickerSelectionEpoch || 0) + 1;
    // The entry-quality form reset (#eq-price/#eq-ema20/#eq-rsi, #entry-quality-result) left with its absent DOM.
    // The company the 요약 screen has loaded (the router skips a reload of it); _currentTickerId below is the AI-context
    // entity, which 재무 공시 also sets, so the two can differ.
    if (root.AIO && root.AIO.state) root.AIO.state._currentTickerSym = tkr;
    // 채팅 컨텍스트가 활성 종목 라이브 가격을 자동 주입하도록 전역 마커
    // CHAT_CONTEXTS['ticker'].system() / CHAT_CONTEXTS.fundamental.system()이 읽음
    root._currentTickerId = tkr;
    root._currentTickerName = TICKER_NAMES[tkr] || (typeof root._aioTickerDisplayName === 'function' && root._aioTickerDisplayName(tkr)) || tkr;
    try { documentRef.dispatchEvent(new root.CustomEvent('aio:entityChanged', { detail: { id: tkr, source: 'ticker-selection' } })); } catch (_) {}
    root.showPage('ticker', null);
    documentRef.querySelectorAll('.nav-item').forEach(n=>n.classList.remove('active'));
    try { documentRef.dispatchEvent(new root.CustomEvent('aio:tickerViewReset', { detail: { id: tkr } })); } catch (_) {}
  }

  return Object.freeze({ showTicker, portfolioTicker: (sym) => openTickerFrom(root, 'portfolio', sym) });
}

export function installTickerSelection(root = globalThis, documentRef = root.document) {
  const selection = createTickerSelection(root, documentRef);
  root.showTicker = selection.showTicker;
  registerActions({ showTicker: selection.showTicker, _aioPortfolioTicker: selection.portfolioTicker }, root);
  return selection;
}
