import { createResourceBag } from '../../platform/lifecycle.js';
import { listingCompletedClose } from '../../domain/market/session/listing-close.js';
import { heroBasisText, portfolioDayMoves, portfolioHeroTotals } from '../../domain/portfolio/hero-totals.js';
import { claim, say } from '../../domain/shared/claim.js';
import { otherCloseLabel, pendingClose, pendingCloseText } from '../../domain/market/session/page-close.js';
import { onRouteInputs } from '../route-inputs.js';
import { screenerRowsState, refreshSharedArtifact } from '../../data/shared-artifacts.js';
import { MACRO_HISTORY, MARKET_DAY, EVENT_BRIEFS, EARNINGS_CALENDAR } from '../../data/artifact-registry.js';
import { selectPortfolioState } from '../../state/selectors/portfolio.js';
import { subscribeToSlices } from '../../state/memoize.js';
import { derivePortfolioSurface } from '../../domain/portfolio/surface.js';
import { appUsdKrwClose } from '../../domain/portfolio/cash.js';
import { derivePortfolioChecks, checkLookups, checksHoldText, CHECK_STATE_WORD, portfolioRiskLine } from '../../domain/portfolio/checks.js';
import { HOLDING_BAND_BASIS } from '../../domain/portfolio/concentration-bands.js';
import { renderPortfolioRead, renderPortfolioLens, portfolioReadInput, loadedSp500Weights } from '../components/portfolio-read.js';
import { renderPortfolioCriteria, renderThesisCheck } from '../components/portfolio-checklist.js';
import { portfolioRowsForAI, portfolioSectorLabel, buildPortfolioRead } from '../../domain/portfolio/portfolio-read.js';
import { clearKnowledgeArrival, renderKnowledgeArrival } from '../components/knowledge-arrival.js';
import { createSuppliedMaterialBridge } from '../knowledge/supplied-material-bridge.js';
import { renderTradeJournal, installTradeJournal, readJournal } from '../panels/portfolio-trade-journal.js';
import { realizeTrades } from '../../domain/portfolio/trade-journal.js';
import { renderPortfolioValueTrend } from '../components/portfolio-value-trend.js';
import { installPlanCheck } from '../components/portfolio-plan-check.js';
import { paintCashBox } from '../panels/portfolio-cash-entry.js';
import { paintRiskFreeFill } from '../panels/portfolio-rf-fill.js';
import { marketInterpretation, readMarketRegime } from '../../data/selectors/interpretation.js';
import { signedText, signMark, directionColor, readNumber as finite } from '../../domain/shared/number.js';
import { isIsoDay } from '../../domain/shared/session-date.js';
import { holdingMoveFacts } from '../../domain/portfolio/holding-moves.js';
import { holdingCauseRow } from '../components/portfolio-move-cause.js';
import { stockCauseLine, holdingWhySentence } from '../../domain/entity/stock-read-lead.js';
import { indexSessionMove, relationStem } from '../../domain/entity/stock-session-tie.js';
import { withAndParticle } from '../../domain/content/korean-particle.js';

const SPX_INDEX = Object.freeze({ id: 'spx', label: 'S&P 500', market: 'US' });
import { WATCHLISTS_KEY } from '../../data/watchlist-store.js';

// RM-01: this module used to fully repaint pf-total-value/pf-total-pnl/etc. and
// replaceChildren() the pf-positions-tbody table with a 5-column row, while legacy
// (js/aio-ui.js liveEls + an inline index.html script at :12742/:12928-:12952) kept writing the
// same ids/table with the real column set. That is the highest-severity contested container in
// F-03/route-owners.json: whichever writer runs last wins the race, and native losing means the
// table silently shrinks. P780 transfers only the independently owned pf-analysis-status
// readiness text. P810 adds a bounded native hero projection for total value and total P/L;
// P830 transfers the Vault-backed nine-column holdings table. Prices, risk, AI workbench,
// and chart surfaces remain separately legacy-owned.
export function renderPortfolioStatus(documentRef, state, surface, { pricesLoading = false, history = null } = {}) {
  const element = documentRef?.getElementById('pf-analysis-status');
  if (!element) return;
  element.title = '';
  const readState = surface?.readState || state?.readState || 'unavailable';
  const valuation = surface?.valuationState || 'unavailable';
  if (readState === 'locked') {
    element.textContent = '포트폴리오 잠김 — 잠금 해제 후 금액을 표시합니다.';
  } else if (readState === 'loading') {
    element.textContent = '포트폴리오 불러오는 중...';
  } else if (readState === 'failed') {
    element.textContent = '포트폴리오 읽기 실패 — 입력 유무를 단정하지 않습니다. 재시도해 주세요.';
  } else if (valuation === 'cash-only') {
    element.textContent = surface?.totalAssets == null ? '현금만 보유 중입니다, 환율 자료가 없어 통화별 금액만 표시합니다' : '현금만 보유 중입니다, 총자산 = 현금';
  } else if (valuation === 'empty') {
    element.textContent = '포트폴리오 등록 후 자동 계산됩니다.';
  } else if ((valuation === 'partial' || valuation === 'unavailable') && pricesLoading && (surface?.holdingCount ?? 0) > 0) {
    // v58.80 (first-users bundle 3): on slow 3G the close list had not arrived and the row read "가격 없음" beside a known 10/23 close.
    element.textContent = `${surface?.valuedHoldingCount ?? 0}/${surface?.holdingCount ?? 0}종목 평가, 나머지 종목의 종가를 불러오는 중입니다. 받으면 총자산과 손익을 계산합니다`;
  } else if (valuation === 'partial') {
    // Round 11 (C3): the hero totals the priced holdings (hero-totals.js); this line names the basis and every holding left out.
    const totals = portfolioHeroTotals(surface);
    element.textContent = `${surface?.valuedHoldingCount ?? 0}/${surface?.holdingCount ?? 0}종목 평가${heroTotalsNote(totals, history)}`; // Same words as the row state
    element.title = excludedReasons(totals);
  } else if (valuation === 'mixed-currency') {
    // Each unit's own total, never one sum across units; the base currency setting adds them up.
    const appFxCovers = (surface.currencySubtotals || []).every((row) => row.currency === 'USD' || row.currency === 'KRW');
    const totals = portfolioHeroTotals(surface);
    element.textContent = `통화별 합계${heroTotalsNote(totals, history)}${appFxCovers ? '' : ', 기준 통화와 환율을 정하면 합산합니다'}`;
    element.title = excludedReasons(totals);
  } else if (valuation === 'unavailable' && readState === 'ready' && (surface?.holdingCount ?? 0) > 0) {
    // Every holding is on 가격 없음 (no quote and no close yet), so no total is shown rather than a partial one.
    element.textContent = `${surface.holdingCount}종목 모두 가격 없음, 가격을 받으면 총자산과 손익을 계산합니다`;
  } else if (valuation === 'complete') {
    element.textContent = `${surface?.holdingCount ?? 0}종목 평가 완료${surface?.cash == null && !surface?.cashHeld ? ', 현금 미입력 — 총자산은 주식 평가액' : ''}${closeNote(surface)}`;
  } else {
    element.textContent = '포트폴리오 데이터 수신 대기';
  }
  // The line sits in the hero now (the 리스크 분석 shell that hid it with an empty portfolio is gone); with no
  // holdings the table's empty state stays the one message, so the readiness line is hidden.
  element.hidden = readState === 'ready' && valuation === 'empty';
  element.setAttribute('data-source-kind', valuation === 'complete' || valuation === 'cash-only' ? 'portfolio-state' : 'unavailable');
  element.setAttribute('data-source-label', valuation === 'complete' || valuation === 'cash-only' ? 'native-portfolio-slice' : 'portfolio-state-unavailable');
  element.setAttribute('data-operational-use', 'reference-only');
  element.setAttribute('data-read-state', readState);
  element.setAttribute('data-valuation-state', valuation);
  element.setAttribute('data-decision-eligible', surface?.decisionEligible === true ? 'true' : 'false');
  element.setAttribute('data-promotion-status', surface?.promotionBlocked === false ? 'eligible' : 'blocked');
  if (state?.updatedAt) element.setAttribute('data-observed-at', state.updatedAt);
  else element.removeAttribute('data-observed-at');
}

// The basis and the holdings left out of a per-unit hero total: ", 미국 11/30 종가 · 한국 12/1 종가 기준, 제외 1종목: 005930.KS(가격 없음)".
// A US close in the basis older than the close still arriving names it (page-close.js pendingCloseText), as every face
// header dated an older close does: "11/30 종가 기준 · 12/1 종가 반영 중(…)".
function closeArriving(basis, history) {
  const pending = Array.isArray(history) && history.length ? pendingClose(history) : null;
  return pending && (basis || []).some((item) => item.kind === 'close' && item.market === 'US' && String(item.date) < pending.date) ? pendingCloseText(history) : '';
}
function heroTotalsNote(totals, history = null) {
  if (!totals) return '';
  const arriving = closeArriving(totals.basis, history);
  const basis = [heroBasisText(totals.basis), arriving].filter(Boolean).join(' · ');
  // Which holdings are left out is the face's; why (가격 없음, 통화 미확인) is the line's hover (excludedReasons).
  const left = totals.excluded.length ? `, 합계에서 제외 ${totals.excluded.length}종목: ${totals.excluded.map((row) => row.symbol).join(', ')}` : '';
  return `${basis ? `, ${basis}` : ''}${left}`;
}
const excludedReasons = (totals) => (totals?.excluded || []).map((row) => `${row.symbol}: ${row.reason === '가격 없음' ? '종가가 아직 들어오지 않음' : row.reason}`).join(', ');

// The totals are in the surface's base currency (the same rule as the holdings table: an
// undeclared single basis is shown as USD, and the currency note says it was assumed).
const CURRENCY_WORD = Object.freeze({ USD: '달러', KRW: '원화', JPY: '엔화', EUR: '유로' });
// The units the holdings are in; declaredCurrencies alone was empty and printed "통화 혼합()".
export const heldCurrencyList = (surface) => [...new Set([...(surface?.declaredCurrencies || []), ...(surface?.heldCurrencies || [])])].join('/');
export function formatMoney(value, currency = 'USD') {
  if (value == null) return '—';
  const code = String(currency || 'USD').trim().toUpperCase();
  const amount = Math.abs(value).toLocaleString('en-US', { maximumFractionDigits: 0 });
  return code === 'USD' ? `$${amount}` : code === 'KRW' ? `₩${amount}` : `${amount} ${code}`;
}

// A book in several units prints one line per unit ("달러 보유 $1,085"), never two values joined with "·"; the value keeps
// its sign and unit on one line (.pf-split__value nowraps).
function paintSplit(element, rows, valueOf, colorOf = null) {
  const doc = element.ownerDocument;
  element.replaceChildren(...rows.map((row) => {
    const line = doc.createElement('span');
    line.className = 'pf-split';
    const label = doc.createElement('span');
    label.className = 'pf-split__label';
    label.textContent = `${CURRENCY_WORD[row.unit] || row.unit} 보유`;
    const value = doc.createElement('span');
    value.className = 'pf-split__value';
    value.textContent = valueOf(row);
    if (colorOf) value.style.color = colorOf(row);
    line.append(label, value);
    return line;
  }));
}

function renderPortfolioHero(documentRef, surface) {
  const valueElement = documentRef?.getElementById('pf-total-value');
  const pnlElement = documentRef?.getElementById('pf-total-pnl');
  if (!valueElement && !pnlElement) return;
  // v57.86 (live review): with no cash entered the total is the holdings' value (the status line says so) — P&L showed beside "—".
  const totalValue = surface.valuationState === 'cash-only' || surface.valuationState === 'complete' ? surface.totalAssets ?? (surface.valuationState === 'complete' && surface.cash == null && !surface.cashHeld ? surface.positionValue ?? null : null) : null;
  const totalPnl = surface.valuationState === 'complete' ? surface.totalPnl : null;
  // Round 11 (C3): a mixed or partly priced book totals each unit on its own from the priced holdings (live quote, else the
  // dated completed close); the status line under it names the basis per market and every holding left out.
  const split = totalValue == null && (surface.valuationState === 'partial' || surface.valuationState === 'mixed-currency') ? portfolioHeroTotals(surface)?.units || [] : [];
  const splitValue = split.length ? split.map((row) => formatMoney(row.value, row.unit)).join(' / ') : null;
  const pnlOf = (row) => `${signMark(row.pnl, 0)}${formatMoney(row.pnl, row.unit)}`;
  const splitPnl = split.length && split.every((row) => row.pnl != null) ? split.map(pnlOf).join(' / ') : null;
  const splitTone = split.length && split.every((row) => row.pnl != null) ? split.reduce((sum, row) => sum + Math.sign(row.pnl), 0) : null;
  if (valueElement) {
    valueElement.textContent = splitValue ?? formatMoney(totalValue, surface.valuationCurrency || surface.declaredBaseCurrency || 'USD');
    if (split.length > 1) paintSplit(valueElement, split, (row) => formatMoney(row.value, row.unit));
    valueElement.setAttribute('data-aio-portfolio-hero-renderer', 'native');
    valueElement.setAttribute('data-source-kind', totalValue == null && !splitValue ? 'unavailable' : 'portfolio-state');
    valueElement.setAttribute('data-source-label', totalValue == null ? 'portfolio-value-unavailable' : 'native-portfolio-totals');
    valueElement.setAttribute('data-operational-use', 'reference-only');
  }
  if (pnlElement) {
    pnlElement.textContent = totalPnl == null ? splitPnl ?? '—' : `${signMark(totalPnl, 0)}${formatMoney(totalPnl, surface.valuationCurrency || surface.declaredBaseCurrency || 'USD')}`;
    pnlElement.style.color = totalPnl == null ? (splitTone ? directionColor(splitTone, 0) : 'var(--color-text-secondary)') : directionColor(totalPnl, 0);
    if (totalPnl == null && splitPnl && split.length > 1) paintSplit(pnlElement, split, pnlOf, (row) => directionColor(row.pnl, 0));
    pnlElement.setAttribute('data-aio-portfolio-hero-renderer', 'native');
    pnlElement.setAttribute('data-source-kind', totalPnl == null ? 'unavailable' : 'portfolio-state');
    pnlElement.setAttribute('data-source-label', totalPnl == null ? 'portfolio-pnl-unavailable' : 'native-portfolio-totals');
    pnlElement.setAttribute('data-operational-use', 'reference-only');
  }
}

// 오늘 변화 (DESIGN §4): one sentence — the day move and the holding that moved it most — and one bar per holding of its
// contribution in percentage points (hero-totals.js portfolioDayMoves). Not drawn while the book mixes units.
function renderPortfolioDay(documentRef, surface, history = null, root = null) {
  const host = documentRef?.getElementById('pf-day');
  if (!host) return;
  const day = surface?.readState === 'ready' ? portfolioDayMoves(surface) : null;
  host.hidden = !day;
  // The hero is 오늘 변화 when the day can be read in one unit; a mixed book shows its totals only.
  const title = documentRef.getElementById('pf-hero-title');
  if (title) title.textContent = day ? '오늘 변화' : '합계';
  if (!day) { host.replaceChildren(); return; }
  const closes = (portfolioHeroTotals(surface)?.basis || []).filter((item) => item.kind === 'close');
  const asOf = closes.length === 1 && !(portfolioHeroTotals(surface)?.basis || []).some((item) => item.kind === 'quote') ? closes[0].date : null;
  const pct = claim({ subject: 'portfolio:book', measure: 'dayReturn', asOf, figures: [{ value: day.pct, unit: 'pct', digits: 1 }] });
  const top = claim({ subject: `portfolio:${day.top.symbol}`, measure: 'dayContribution', asOf, figures: [{ value: day.top.points, unit: 'pp', digits: 1 }] });
  // A day read over part of the book (another unit, or a holding with no quote) says what it covers.
  const partial = day.rows.length < (surface.holdingCount || 0) || surface.valuationState === 'mixed-currency';
  // The scope opens the lede so the head stays the move alone (head-sentence.js HEAD_MAX_CHARS).
  const scope = partial ? `${CURRENCY_WORD[day.unit] || day.unit} 보유 종목 기준이고, ` : '';
  // A book read on one completed close is that session's move, dated, never "오늘"; the header is the dated-label owner's
  // (otherCloseLabel: empty when the topbar's close is this one, else the date and any close still arriving).
  const basis = asOf ? otherCloseLabel(asOf, '종가 기준', undefined, history) : '';
  // The book against S&P 500 on the same close, in words (its value is 시장 상태's): "S&P 500보다 더 내렸고".
  const spx = asOf && day.unit === 'USD' ? indexSessionMove(history || root?._aioHistory || [], SPX_INDEX, asOf) : null;
  const stem = spx ? relationStem(day.pct, spx.change) : '';
  const versus = spx ? `로 ${stem.startsWith('와') ? `${withAndParticle(SPX_INDEX.label)}${stem.slice(1)}` : `${SPX_INDEX.label}${stem}`}습니다.` : '입니다.';
  // The book's move is the head's one sentence (head-rank.js keeps one sentence at head rank); the holding that moved it
  // and the dated basis follow as the lede.
  const said = say(`${asOf ? '{pct.date} 하루' : '오늘'} {pct}${versus} ${scope}가장 크게 ${day.top.points >= 0 ? '끌어올린' : '끌어내린'} 종목은 {sym}({top})입니다.`, { pct, sym: day.top.symbol, top });
  // Why that holding moved, in 종목 머리's words (stock-read-lead.js topHoldingWhy): the head's second sentence.
  const why = topHoldingWhy(root, day.top.symbol, asOf);
  const lead = documentRef.createElement('p');
  lead.className = 'pf-day__lead';
  lead.dataset.headline = ''; // the portfolio's head sentence (DESIGN §6.1-1)
  lead.textContent = [said.text, why, basis ? `(${basis})` : ''].filter(Boolean).join(' ');
  const bars = documentRef.createElement('div');
  bars.className = 'pf-day__bars';
  bars.setAttribute('role', 'img');
  bars.setAttribute('aria-label', `종목별 기여: ${day.rows.map((row) => `${row.symbol} ${signedText(row.points, 1, '%p')}`).join(', ')}`);
  const max = Math.max(...day.rows.map((row) => Math.abs(row.points)), 0.01);
  for (const row of day.rows) {
    const line = documentRef.createElement('div');
    line.className = 'pf-day__row';
    const name = documentRef.createElement('span');
    name.className = 'pf-day__name';
    name.textContent = row.symbol;
    const track = documentRef.createElement('span');
    track.className = 'pf-day__track';
    const fill = documentRef.createElement('span');
    fill.className = `pf-day__fill ${row.points >= 0 ? 'is-up' : 'is-down'}`;
    fill.style.width = `${((Math.abs(row.points) / max) * 100).toFixed(1)}%`;
    track.append(fill);
    const value = documentRef.createElement('span');
    value.className = 'pf-day__value';
    value.textContent = `${signedText(row.points, 1, '%p')} (${signMark(row.pnl, 0)}${formatMoney(row.pnl, day.unit)})`;
    value.style.color = directionColor(row.points, 1);
    line.append(name, track, value);
    bars.append(line);
  }
  host.replaceChildren(lead, bars);
}

// The cause of the holding that moved the book most, as one sentence without figures (its row carries the move): the
// report after the session, else the ledger's cause; a matched headline stays on its row. '' without a cause.
function topHoldingWhy(root, symbol, asOf) {
  if (!root || !symbol) return '';
  const day = root[MARKET_DAY.key] || null;
  const session = asOf || day?.sessions?.[/\.K[SQ]$/i.test(symbol) ? 'kr' : 'us'] || null;
  const cause = session ? stockCauseLine({ symbol, session, briefs: root[EVENT_BRIEFS.key] || null, calendar: root[EARNINGS_CALENDAR.key] || null, ledger: day, afterHours: root._aioAfterHours || null }) : null;
  return cause ? holdingWhySentence(symbol, cause) : '';
}

// P1449 (LC-45 residual): surface writers stopped hard-coding `$`. A KRW cash or KRW daily
// change labeled with a dollar sign is a lie about its unit, not a formatting choice; the
// surface's DECLARED currency is the unit those amounts are denominated in — even while a
// mixed-currency conversion is held (the hold blocks the total, not the unit of each number).
function formatSurfaceMoney(value, currency = 'USD') {
  if (value == null) return '—';
  const code = String(currency || 'USD').trim().toUpperCase();
  const sign = value < 0 ? '-' : '';
  const amount = Math.abs(value).toLocaleString('en-US', { maximumFractionDigits: 0 });
  return code === 'USD' ? `${sign}$${amount}` : code === 'KRW' ? `${sign}₩${amount}` : `${sign}${amount} ${code}`;
}

function markSurfaceElement(element, value, sourceKind, sourceLabel, observedAt) {
  if (!element) return;
  element.dataset.aioPortfolioSurfaceRenderer = 'native';
  element.dataset.sourceKind = value == null ? 'unavailable' : sourceKind;
  element.dataset.sourceLabel = value == null ? 'portfolio-surface-unavailable' : sourceLabel;
  element.dataset.operationalUse = 'reference-only';
  if (observedAt) element.dataset.observedAt = observedAt;
  else delete element.dataset.observedAt;
}

function setSurfaceText(documentRef, id, text, value, surface, color = null) {
  const element = documentRef?.getElementById(id);
  if (!element) return;
  element.textContent = text;
  if (color) element.style.color = color;
  markSurfaceElement(element, value, surface.sourceKind, surface.sourceLabel, surface.observedAt);
}

// The sector of a holding comes from the same screener row the 포트폴리오 해석 reads.
// The latest completed close per symbol (canonical screener row), so holdings without a live quote
// are still valued — and the status line says which date that close is.
// Review (B4-F5) + v59.54: a Korean holding is stored as its six digits while quotes, charts and screener rows key it
// with the exchange suffix (105560 -> 105560.KS). The portfolio reader resolves that listing symbol once and the surface rows
// carry it, so this page looks every row up by row.listingSymbol instead of resolving the code again.
// Perf: one symbol map per render, shared by the close and sector lookups (each built its own from a fresh
// bridge read). A non-empty native store set is read in place; an empty one defers to the bridge, which owns the
// pre-publication fallback (screener-row-policy, same rule as scenario-outlook), then the bundled DB as before.
// First-users run 4: every row source is read and a row with a close wins (an edit fell back to a close-less source).
const closeField = (row) => finite(row?._valuationPrice ?? row?._valuationPePrice ?? row?._valuationPbPrice ?? row?.valuationPrice ?? row?.pePrice);
function screenerRowsBySymbol(root, store) {
  const sources = [];
  try { sources.push(store?.getState?.()?.screener?.rows); } catch (_) { /* unreadable store */ }
  try { sources.push(typeof root?._aioGetCanonicalScreenerRows === 'function' ? root._aioGetCanonicalScreenerRows() : null); } catch (_) { /* legacy reader failed */ }
  sources.push(root?.SCREENER_DB);
  const map = new Map();
  for (const rows of sources) {
    if (!Array.isArray(rows)) continue;
    for (const row of rows) {
      const key = String(row?.sym || '').toUpperCase();
      if (!key) continue;
      const held = map.get(key);
      if (!held || (!(closeField(held) > 0) && closeField(row) > 0)) map.set(key, row);
    }
  }
  return map;
}
// A holding that is a US listing outside the screener universe is read on demand (session cache, the reader's
// two-at-a-time cap, at most eight new requests per render) and joins the symbol map with its own row; missing inputs
// stay missing (the listing carries no sector, so none is invented). The record's arrival re-renders ('aio:onDemandSymbol').
const ON_DEMAND_HOLDING_REQUESTS = 8;
function withOnDemandHoldings(root, bySymbol, holdings) {
  const records = new Map();
  if (typeof root?._aioOnDemandSymbol !== 'function') return records;
  let requested = 0;
  for (const holding of Array.isArray(holdings) ? holdings : []) {
    const symbol = String(holding?.symbol || holding?.ticker || '').trim().toUpperCase();
    if (!symbol || records.has(symbol) || bySymbol.has(symbol) || /^(?:\d{6}|.*\.K[SQ])$/.test(symbol)) continue;
    const record = root._aioOnDemandSymbol(symbol);
    if (record?.status === 'ready' && record.row) { records.set(symbol, record); bySymbol.set(symbol, record.row); }
    else if (!record && requested < ON_DEMAND_HOLDING_REQUESTS && typeof root._aioRequestOnDemandSymbol === 'function') {
      requested += 1;
      Promise.resolve(root._aioRequestOnDemandSymbol(symbol)).catch(() => {});
    }
  }
  return records;
}
function screenerCloseOf(root, bySymbol, onDemand = new Map()) {
  return (symbol) => {
    const id = String(symbol || '').toUpperCase();
    const row = bySymbol.get(id);
    // v58.63 (SCR03): the canonical valuation close first, as every other close reader does.
    const price = closeField(row);
    const own = onDemand.get(id)?.lastClose;
    if ((price == null || price <= 0) && own) return { price: own.price, date: own.date };
    if (price != null && price > 0) return { price, date: row?.factorSessionDate || null, changePct: finite(row?.ret1d) };
    // Round 11 (C3): any other completed close the page holds — an ETF's close in the market history, a KRX close held as
    // a quote (the daily-bar fallback) — through the one listing-close reader the 종목 hero uses.
    const close = listingCompletedClose({ symbol: id, row, history: root?._aioHistory || [], quote: root?._liveData?.[id] || null });
    return close ? { price: close.value, date: close.date } : null;
  };
}
// Holdings outside the ~30 market symbols never asked for a quote, so P&L stayed "—" (the screener
// already asks for its visible rows the same way). Throttled per symbol set; the close fallback covers the wait.
let holdingQuoteSignature = '';
let holdingQuoteRequestedAt = 0;
// v57.86 (live review): the request fired while another quotes run was in flight — the scheduler skipped it ("already in
// flight") or fetchLiveQuotes returned at once and reported ok — and the 55-second throttle kept it from retrying, so
// Korean holdings stayed 가격 없음. A run that leaves a requested symbol without a quote retries.
const unquoted = (root, symbols) => symbols.filter((symbol) => !(Number(root?._liveData?.[symbol]?.price) > 0));
let portfolioMounted = false;
let rerenderPortfolio = null; // The empty state's preview buttons repaint the mounted page
// A second tab kept showing the old holdings until its next action. Holdings may be held
// decrypted in this tab's memory, so a change from another tab is announced with a reload button rather than merged.
let crossTabChanged = false;
let crossTabListening = false;
function paintCrossTabNotice(documentRef, root) {
  const page = documentRef?.getElementById('page-portfolio');
  if (!crossTabChanged || !page || documentRef.getElementById('pf-crosstab-note')) return;
  const note = documentRef.createElement('div');
  note.id = 'pf-crosstab-note';
  note.className = 'pf-crosstab-note';
  note.setAttribute('role', 'status');
  const button = documentRef.createElement('button');
  button.type = 'button';
  button.className = 'aio-btn-table';
  button.textContent = '다시 불러오기';
  button.addEventListener('click', () => root?.location?.reload?.());
  note.append(documentRef.createTextNode('다른 탭에서 포트폴리오가 바뀌었습니다. 이 탭에 반영하려면 다시 불러오세요. '), button);
  page.prepend(note);
}
function listenCrossTab(documentRef, root) {
  if (crossTabListening || typeof root?.addEventListener !== 'function') return;
  crossTabListening = true;
  root.addEventListener('storage', (event) => {
    const key = String(event?.key || '');
    if (key === WATCHLISTS_KEY) { try { root.refreshWatchlistUI?.(); } catch (_) {} return; }
    if (!key.startsWith('aio_portfolio_') || key === 'aio_portfolio_vault_optout') return;
    crossTabChanged = true;
    if (portfolioMounted) paintCrossTabNotice(documentRef, root);
  });
}
function requestHoldingQuotes(root, rows, attempt = 0) { // attempt > 0: a retry, which alone passes the throttle
  const symbols = [...new Set((rows || []).filter((row) => row?.sourceKind !== 'live-quote').map((row) => row?.listingSymbol || row?.symbol).filter(Boolean))].slice(0, 60);
  if (!symbols.length) return;
  symbols.forEach((symbol) => root?.AIO?.registerLiveSymbol?.(symbol, { reason: 'portfolio-holding' }));
  const signature = symbols.join('|');
  const nowMs = Date.now();
  if (!attempt && signature === holdingQuoteSignature && nowMs - holdingQuoteRequestedAt < 55_000) return;
  if (root?._aioBootPhase?.quoteReady === false || typeof root?.AIO?.runScheduledRefresh !== 'function') return;
  holdingQuoteSignature = signature;
  holdingQuoteRequestedAt = nowMs;
  Promise.resolve(root.AIO.runScheduledRefresh({ keys: ['quotes'], symbols, pageId: 'portfolio', reason: 'portfolio-holding-quotes' }))
    // A retry is dropped once the page has unmounted.
    .then(() => { if (attempt < 3 && unquoted(root, symbols).length) setTimeout(() => { if (portfolioMounted) requestHoldingQuotes(root, rows, attempt + 1); }, 4000); })
    .catch(() => {});
}
const closeNote = (surface) => {
  const n = surface?.closeValuedCount || 0;
  const date = String(surface?.closeDate || '');
  const md = isIsoDay(date) ? `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))} ` : '';
  const delayed = surface?.delayedValuedCount || 0;
  // v59.45 (P23-FRESHNESS-01): the latest close date alone hid holdings valued on a close more than a week old.
  const stale = surface?.staleCloseCount || 0;
  const oldest = String(surface?.oldestCloseDate || '');
  const oldMd = isIsoDay(oldest) ? `${Number(oldest.slice(5, 7))}/${Number(oldest.slice(8, 10))} ` : '';
  // Every holding on the close: the count is already at the head of the line, so it is not said twice.
  const all = n > 0 && n === surface?.holdingCount;
  return `${n ? (all ? `, 모두 ${md}종가 기준` : `, ${n}종목은 실시간 시세 대신 ${md}종가 기준`) : ''}${stale ? `, 이 중 ${stale}종목은 일주일 넘은 ${oldMd}종가` : ''}${delayed ? `, ${delayed}종목은 지연 시세(참고) 기준` : ''}`;
};

function screenerSectorOf(bySymbol) {
  return (symbol) => bySymbol.get(String(symbol || '').toUpperCase())?.sector || null;
}

// Cash is one balance per currency. Each box shows its own currency's amount; the hero shows the total in the
// unit the surface converted to (with the rate basis below the boxes), or each balance when no rate exists.
function renderCashBalances(documentRef, surface) {
  const balances = Array.isArray(surface?.cashBalances) ? surface.cashBalances : [];
  const amountOf = (code) => balances.find((row) => row.currency === code)?.amount;
  // A box being typed in or saved, or holding a refused amount, is the reader's and is left alone.
  for (const [id, code] of [['pf-cash-krw-input', 'KRW'], ['pf-cash-usd-input', 'USD']]) paintCashBox(documentRef?.getElementById(id), amountOf(code));
  const conversion = surface?.cashConversion || {};
  const each = balances.filter((row) => row.amount > 0).map((row) => formatSurfaceMoney(row.amount, row.currency || conversion.target || surface.declaredBaseCurrency));
  const unit = conversion.target || surface.declaredCashCurrency || surface.declaredBaseCurrency;
  const heroText = surface.cash != null ? formatSurfaceMoney(surface.cash, unit) : each.length ? `${each.join(', ')}, 합계 보류` : '입력 안 함'; // first-users run 4: '—' twice read as missing data
  setSurfaceText(documentRef, 'pf-cash-hero', heroText, surface.cash, surface);
  const line = documentRef?.getElementById('pf-cash-total');
  if (!line) return;
  const rateText = conversion.basisLabel || '';
  let text = '';
  if (surface.cashInvalidCount > 0) {
    // v59.45 (P23-CASH-01): an unreadable balance holds the total; it is not a missing exchange rate.
    text = `읽을 수 없는 현금 잔액 ${surface.cashInvalidCount}건이 있어 합계를 계산하지 않았습니다`;
  } else if (surface.cashHeld) {
    const names = (conversion.held || []).map((code) => ({ KRW: '원화', USD: '달러' }[code] || code)).join('·');
    // A USD/KRW mix with no base currency is held for the base choice, not for a missing rate (the app close converts it).
    text = surface.baseChoiceConverts
      ? `${names ? `${names} ` : ''}현금은 통화별로 표시`
      : `환율 자료가 없어 합계를 계산하지 않았습니다, ${names ? `${names} 현금은 ` : ''}통화별 금액만 표시`;
  } else if (surface.cash != null && conversion.converted) {
    const undeclared = !surface.declaredBaseCurrency && !surface.holdingCount ? ', 기준 통화 미선언이라 달러로 표시' : '';
    text = `합계 ${formatSurfaceMoney(surface.cash, unit)}, ${rateText}${undeclared}`;
  }
  line.textContent = text;
  line.title = conversion.appRate ? `원/달러 ${conversion.appRate.toLocaleString('en-US', { maximumFractionDigits: 2 })}원` : '';
  line.dataset.cashBasis = surface.cashHeld ? 'held' : conversion.converted ? 'converted' : balances.length ? 'single-unit' : 'empty';
}

function renderPortfolioSurface(documentRef, page, surface) {
  if (!page) return;
  page.dataset.aioPortfolioSurface = 'native';
  page.dataset.aioPortfolioSurfaceModel = surface.modelVersion;
  page.dataset.aioPortfolioSurfaceUse = surface.allowedUse || 'reference-only';
  page.dataset.aioPortfolioPromotion = surface.promotionBlocked === false ? 'eligible' : 'blocked';
  // With no holdings and no cash the strip read as eight '—' placeholders; it collapses to one line.
  const heroEmpty = surface.readState === 'ready' && surface.valuationState === 'empty';
  documentRef?.getElementById('pf-hero')?.classList.toggle('is-empty', heroEmpty);
  const heroEmptyLine = documentRef?.getElementById('pf-hero-empty');
  if (heroEmptyLine) heroEmptyLine.hidden = !heroEmpty;
  // An empty portfolio said '넣으면 계산합니다' above the table's own empty state and still offered
  // 시세 갱신 and 전체 삭제; the page keeps the table's one empty state and only the add action.
  page.classList.toggle('pf-is-empty', heroEmpty);
  setSurfaceText(documentRef, 'pf-holding-count', surface.holdingCount ? `${surface.holdingCount}종목` : '—', surface.holdingCount || null, surface);
  // A per-unit hero total (hero-totals.js) carries its own return per unit.
  const splitPct = surface.totalPnlPct == null && (surface.valuationState === 'partial' || surface.valuationState === 'mixed-currency') ? (portfolioHeroTotals(surface)?.units || []) : [];
  const splitPctText = splitPct.length && splitPct.every((row) => row.pnlPct != null) ? splitPct.map((row) => `${signedText(row.pnlPct, 1)}%`).join(' / ') : null;
  setSurfaceText(documentRef, 'pf-total-pnl-pct', surface.totalPnlPct == null ? splitPctText ?? '—' : `${signedText(surface.totalPnlPct, 1)}%`, surface.totalPnlPct ?? (splitPctText ? splitPct[0].pnlPct : null), surface, surface.totalPnl == null ? (splitPctText ? (splitPct.every((row) => row.pnl >= 0) ? 'var(--color-data-up)' : splitPct.every((row) => row.pnl < 0) ? 'var(--color-data-down)' : 'var(--color-text-secondary)') : 'var(--color-text-secondary)') : surface.totalPnl >= 0 ? 'var(--color-data-up)' : 'var(--color-data-down)');
  const pctElement = documentRef?.getElementById('pf-total-pnl-pct');
  if (pctElement && surface.totalPnlPct == null && splitPctText && splitPct.length > 1) paintSplit(pctElement, splitPct, (row) => `${signedText(row.pnlPct, 1)}%`, (row) => directionColor(row.pnl, 0));
  setSurfaceText(documentRef, 'pf-daily-chg', formatSurfaceMoney(surface.dailyChange, surface.declaredBaseCurrency), surface.dailyChange, surface, surface.dailyChange == null ? 'var(--color-text-secondary)' : surface.dailyChange >= 0 ? 'var(--color-data-up)' : 'var(--color-data-down)');
  setSurfaceText(documentRef, 'pf-daily-pct', surface.dailyPct == null ? '—' : `${signedText(surface.dailyPct, 2)}%`, surface.dailyPct, surface, surface.dailyChange == null ? 'var(--color-text-secondary)' : surface.dailyChange >= 0 ? 'var(--color-data-up)' : 'var(--color-data-down)');
  // First-users run 4: with no day move yet the line read '1 종목, 오늘 — (—)'; it hides until a move exists.
  const dailyLine = documentRef?.getElementById('pf-daily-line');
  if (dailyLine) dailyLine.hidden = surface.dailyChange == null;
  renderCashBalances(documentRef, surface);
  setSurfaceText(documentRef, 'pf-cash-pct-hero', surface.cashPct == null ? (surface.cash == null ? '' : '—') : `${surface.cashPct.toFixed(1)}%`, surface.cashPct, surface);
  // 통화 상태를 표시에 드러낸다 — 혼합 통화는 환산근거가 없어 합계를 만들지
  // 않았고, 그 이유를 화면이 말해야 '값 소실'과 '의도된 보류'를 구분할 수 있다.
  // A USD/KRW conversion may use the app's own close instead of a declared leg; the note names which.
  const fxSources = new Set((surface.conversion?.legs || []).map((leg) => leg.source === 'app-close' ? 'app' : 'declared'));
  const fxBasisLabel = fxSources.has('app') ? (fxSources.has('declared') ? '입력한 환율·앱의 달러/원 종가' : '앱의 달러/원 종가') : '입력한 환율';
  const currencyNoteBase = surface.readState !== 'ready' || !surface.holdingCount
    ? '—'
    : surface.currencyState === 'converted-with-declared-rates'
      ? `${CURRENCY_WORD[String(surface.baseCurrency || '').toUpperCase()] || surface.baseCurrency}로 환산(${fxBasisLabel})`
      : surface.currencyState === 'mixed-without-conversion'
        ? surface.currencyHeldReason === 'unknown-unit' ? `시세 통화 미확인 ${surface.unknownCurrencyCount}종목 — 합계 보류`
          // One line beside its button; what choosing does is the button's own hover (currencyControl).
          : surface.baseChoiceConverts ? `${heldCurrencyList(surface).split('/').map((code) => CURRENCY_WORD[code] || code).join('·')} 종목은 통화별로 더합니다`
            : `통화 혼합(${heldCurrencyList(surface)}) — 환산 없어 합계 보류`
        : surface.currencyState === 'declared-single' ? `통화 ${surface.baseCurrency}`
          // One market's currency, nothing to convert: the unit, not how it was chosen.
          : `${CURRENCY_WORD[String(surface.baseCurrency || surface.valuationCurrency || 'USD').toUpperCase()] || surface.baseCurrency || '달러'} 기준`;
  // 원가/시세 불일치는 이제 두 갈래다 — 선언된 leg로 환산됐으면 P&L이 성립하고, 근거가
  // 없으면 예전처럼 보류한다. 화면이 둘을 구분해야 "값 소실"과 "의도된 보류"가 구분된다.
  // Expert review #23: a converted cost uses today's declared rate, not the rate on the purchase date —
  // the P&L then leaves out the currency move since purchase, and the note says so.
  const currencyHeld = (surface.costCurrencyState === 'cost-price-mismatch-held' ? ', 원가/시세 불일치 — P&L 보류'
    : surface.costCurrencyState === 'cost-price-mismatch-converted' ? `, 원가/시세 불일치 — ${fxBasisLabel}로 환산` : '')
    + (surface.conversion?.costApplied ? ', 원가도 지금 환율로 바꿔 매수 이후 환율 변화는 손익에 들어 있지 않습니다' : '');
  const currencyHeldActive = (surface.currencyState === 'mixed-without-conversion' || surface.costCurrencyState === 'cost-price-mismatch-held') && surface.readState === 'ready' && !!surface.holdingCount;
  setSurfaceText(documentRef, 'pf-currency-note', currencyNoteBase === '—' ? '—' : currencyNoteBase + currencyHeld, surface.holdingCount || null, surface, currencyHeldActive ? 'var(--color-text-warning)' : 'var(--color-text-secondary)');
  // DESIGN §3 포트폴리오: the currency notice is said once, here, with the control that settles it; the readiness line, the cash
  // line and the value chart only name the held total.
  const note = documentRef?.getElementById('pf-currency-note');
  if (note && currencyHeldActive && surface.baseChoiceConverts) note.append(' ', currencyControl(documentRef));
}

function currencyControl(documentRef) {
  const button = documentRef.createElement('button');
  button.type = 'button';
  button.className = 'aio-btn-table pf-currency-pick';
  button.textContent = '기준 통화 고르기 ›';
  button.title = '기준 통화를 고르면 원/달러 종가로 환산해 합산합니다';
  button.addEventListener('click', () => {
    const fold = documentRef.getElementById('pf-settings-fold');
    if (fold) fold.open = true;
    const input = documentRef.getElementById('pf-base-currency-input');
    input?.scrollIntoView?.({ block: 'center' });
    input?.focus?.();
  });
  return button;
}

function tableCell(documentRef, headerId, value, className = 'pfp-cell') {
  const cell = documentRef.createElement('td');
  cell.setAttribute('headers', headerId);
  cell.className = className;
  cell.textContent = value;
  // v58.80 (first-users bundle 5): on a phone each row is a card and every value carries its column name (CSS ::before).
  const label = documentRef.getElementById?.(headerId)?.textContent?.trim();
  if (label) cell.dataset.label = label;
  return cell;
}

// Ten columns (오늘 joined). At ≥1280px the table is compact — 종목 · 손익 · 수익률 · 오늘 · 비중 —
// and 수량·매수 단가·현재가·목표가·관리 open in a per-row disclosure (CSS hides those cells there; every cell stays in the
// DOM with its `headers` id, so readers and the vault e2e still find them). Below 1280px the full table is unchanged.
const PORTFOLIO_TABLE_COLUMNS = 10;
const expandedHoldings = new Set();
function holdingDetailRow(documentRef, { symbol, holding, items, detailId, expanded }) {
  const row = documentRef.createElement('tr');
  row.className = 'pfp-detail';
  row.id = detailId;
  row.hidden = !expanded;
  const cell = documentRef.createElement('td');
  cell.colSpan = PORTFOLIO_TABLE_COLUMNS;
  const list = documentRef.createElement('dl');
  list.className = 'pfp-detail-list';
  for (const [label, value] of items) {
    const item = documentRef.createElement('div');
    const term = documentRef.createElement('dt');
    term.textContent = label;
    const desc = documentRef.createElement('dd');
    desc.textContent = value;
    item.append(term, desc);
    list.append(item);
  }
  if (holding?.memo) {
    const memo = documentRef.createElement('p');
    memo.className = 'pfp-detail-memo';
    memo.textContent = `메모, ${holding.memo}`;
    cell.append(list, memo);
  } else cell.append(list);
  const actions = documentRef.createElement('div');
  actions.className = 'pfp-detail-actions';
  [['차트', '_aioTechnicalTicker'], ['수정', '_aioEditPosition'], ['삭제', '_aioRemovePosition']].forEach(([label, action]) => {
    const button = documentRef.createElement('button');
    button.type = 'button';
    button.setAttribute('data-action', action);
    button.setAttribute('data-arg', symbol);
    button.setAttribute('data-stop', '1');
    button.setAttribute('aria-label', `${symbol} ${label}`);
    button.className = 'pfp-manage-btn';
    button.textContent = label;
    actions.append(button);
  });
  cell.append(actions);
  row.append(cell);
  return row;
}

function renderPortfolioTable(documentRef, page, state, surface, { preview = false, root = null, store = null } = {}) {
  const tbody = page?.querySelector?.('#pf-positions-tbody');
  if (!tbody) return;
  const holdings = Array.isArray(state?.holdings) ? state.holdings : [];
  const sourceHoldings = holdings.filter((entry) => entry?.symbol || entry?.ticker);
  const rows = surface.rows.map((item, index) => {
    const holding = sourceHoldings[index];
    const { value, cost: costValue } = item;
    const sameUnit = !item.valueUnit || !item.costUnit || item.valueUnit === item.costUnit;
    const pnl = value != null && costValue != null && sameUnit ? value - costValue : null;
    const pnlPct = pnl != null && costValue > 0 ? pnl / costValue * 100 : null;
    return { ...item, holding, costValue, pnl, pnlPct };
  });
  const totalValue = surface.positionValue;
  // A book in two currencies has no one total until it is converted: each holding's weight is then its share of the
  // holdings priced in the same currency (named in the cell), instead of waiting on a total that never comes.
  const unitTotals = new Map();
  // A converted book with a holding still unpriced (no total yet) weighs the priced holdings among themselves, said so.
  const partialBook = !(totalValue > 0) && surface.valuationState === 'partial';
  if (!(totalValue > 0) && (surface.valuationState === 'mixed-currency' || partialBook)) {
    for (const item of rows) if (item.value != null && item.valueUnit) unitTotals.set(item.valueUnit, (unitTotals.get(item.valueUnit) || 0) + item.value);
  }
  const moves = holdingMoveFacts(root?.[MARKET_DAY.key] || null, rows.map((item) => item.listingSymbol || item.symbol));
  // Each holding's session change on its screener row (ret1d on factorSessionDate): the dated move an unpriced holding shows.
  const screenedMoves = new Map();
  if (root) for (const [key, row] of screenerRowsBySymbol(root, store)) {
    const day = String(row?.factorSessionDate || '').slice(0, 10);
    const pct = finite(row?.ret1d);
    if (isIsoDay(day) && pct != null) screenedMoves.set(key, { day, pct });
  }
  tbody.replaceChildren();
  tbody.dataset.aioPortfolioTableRenderer = 'native';
  tbody.setAttribute('data-source-kind', rows.length ? 'portfolio-state' : 'unavailable');
  tbody.setAttribute('data-source-label', rows.length ? 'native-portfolio-slice' : 'portfolio-state-unavailable');
  tbody.setAttribute('data-operational-use', 'reference-only');
  // Nothing to delete, so the destructive control is not offered as active.
  const clearAll = documentRef.querySelector?.('[data-action="clearAllPositions"]');
  if (clearAll) { clearAll.disabled = !rows.length; clearAll.style.opacity = rows.length ? '' : '0.4'; }
  if (!rows.length) {
    const row = documentRef.createElement('tr');
    row.className = 'pf-empty-state';
    const cell = documentRef.createElement('td');
    cell.colSpan = PORTFOLIO_TABLE_COLUMNS;
    cell.className = 'pfp-empty';
    // DESIGN §3 and §6.1-1: one head — what is missing and what the page shows once a holding is in — then the one main
    // action. The head is the title itself, so nothing above it outranks it.
    const heading = documentRef.createElement('div');
    heading.className = 'pfp-empty-title';
    heading.dataset.headline = '';
    heading.textContent = '포트폴리오가 비어 있습니다. 종목을 넣으면 오늘 손익과 비중, S&P 500 대비 흐름을 계산합니다.';
    const addButton = documentRef.createElement('button');
    addButton.className = 'aio-btn-table primary pfp-add';
    addButton.setAttribute('data-action', '_aioTogglePortfolioEntry');
    addButton.textContent = '첫 종목 추가';
    // The storage/privacy note left the empty state — the page header's 보안 설정 says it.
    // v58.75 (persona review): the empty state's three ways in — add, import a backup, or a memory-only sample preview.
    const importButton = documentRef.createElement('button');
    importButton.type = 'button';
    importButton.className = 'aio-btn-table pfp-add';
    importButton.setAttribute('data-action', '_aioTriggerPortfolioImport');
    importButton.textContent = '백업 가져오기';
    const previewButton = documentRef.createElement('button');
    previewButton.type = 'button';
    previewButton.className = 'aio-btn-table pfp-add';
    previewButton.textContent = '예시로 미리 보기 (저장 안 함)';
    previewButton.addEventListener('click', () => { if (root) root.__aioPortfolioPreview = true; rerenderPortfolio?.(); });
    // One wrapping block, so the phone rule (portfolio-page.css: each direct child sticky within the viewport) wraps the buttons.
    const actions = documentRef.createElement('div');
    actions.className = 'pfp-empty-actions';
    actions.append(addButton, importButton, previewButton);
    cell.append(heading, actions);
    row.appendChild(cell);
    tbody.appendChild(row);
    return;
  }
  rows.forEach((rowData) => {
    const { holding, symbol, shares, avgCost, price, value, pnl, pnlPct } = rowData;
    const row = documentRef.createElement('tr');
    row.className = 'pfp-row';
    row.setAttribute('data-action', 'showTicker');
    row.setAttribute('data-arg', symbol);
    row.dataset.holding = symbol;
    const tickerCell = documentRef.createElement('td');
    tickerCell.setAttribute('headers', 'pf-th-ticker');
    tickerCell.className = 'pfp-ticker';
    const ticker = documentRef.createElement('b');
    ticker.textContent = symbol;
    ticker.style.color = 'var(--color-text-primary)';
    tickerCell.appendChild(ticker);
    if (holding?.memo) {
      const memo = documentRef.createElement('div');
      memo.textContent = String(holding.memo);
      memo.className = 'pfp-memo';
      tickerCell.appendChild(memo);
      // The compact desktop table shows a quiet 메모 mark; the text is in the row's 상세.
      const memoChip = documentRef.createElement('span');
      memoChip.className = 'sx-chip sx-chip--sm sx-chip--neutral pfp-memo-chip';
      memoChip.textContent = '메모';
      memoChip.title = String(holding.memo);
      tickerCell.appendChild(memoChip);
    }
    const detailId = `pf-detail-${String(symbol).replace(/[^A-Za-z0-9_-]/g, '_')}`;
    const expanded = expandedHoldings.has(symbol);
    const more = documentRef.createElement('button');
    more.type = 'button';
    more.className = 'pfp-more';
    more.textContent = '상세';
    more.setAttribute('aria-expanded', String(expanded));
    more.setAttribute('aria-controls', detailId);
    more.setAttribute('aria-label', `${symbol} 수량·단가·관리 보기`);
    more.addEventListener('click', (event) => {
      event.stopPropagation(); // the row itself opens the stock page
      const open = !expandedHoldings.has(symbol);
      if (open) expandedHoldings.add(symbol); else expandedHoldings.delete(symbol);
      more.setAttribute('aria-expanded', String(open));
      const detail = documentRef.getElementById(detailId);
      if (detail) detail.hidden = !open;
    });
    tickerCell.appendChild(more);
    row.appendChild(tickerCell);
    // LC-45: the table printed `$` for every row while the domain already declares each row's price
    // and cost currency. Print the declared code instead, so a KRW/mixed row is not relabelled as USD.
    const baseCurrency = String(surface?.valuationCurrency || (surface?.currencyHeldReason === 'unknown-unit' ? '통화 미확인' : 'USD')).trim().toUpperCase();
    // Codex browser audit H49: the P&L column is summed in the base currency; its header names it.
    // An unconverted mix has no one P&L unit: each row prints in its own (valueUnit), and the header says so.
    const rowUnits = [...new Set(rows.map((entry) => entry.valueUnit).filter(Boolean))];
    const pnlHeader = documentRef.getElementById('pf-th-pnl');
    if (pnlHeader) pnlHeader.textContent = rowUnits.length > 1 ? '손익 (보유 통화)' : `손익 (${baseCurrency})`;
    const pnlCurrency = rowUnits.length > 1 ? String(rowData.valueUnit || '').toUpperCase() || baseCurrency : baseCurrency;
    const priceCurrency = String(holding?.currency || rowData.listingCurrency || '').trim().toUpperCase() || null;
    const costCurrency = String(holding?.costCurrency || holding?.currency || rowData.listingCurrency || '').trim().toUpperCase() || null;
    const money = (amount, currency) => (amount == null
      ? '—'
      : `${currency === 'USD' ? '$' : currency === 'KRW' ? '₩' : currency ? `${currency} ` : '통화 미확인 '}${Math.abs(amount).toLocaleString('en-US', currency === 'KRW' ? { maximumFractionDigits: 0 } : { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`); // B4-F14: won has no decimals
    row.appendChild(tableCell(documentRef, 'pf-th-qty', shares == null ? '—' : String(shares)));
    const costCell = tableCell(documentRef, 'pf-th-cost', money(avgCost, costCurrency));
    costCell.title = costCurrency ? `원가 통화 ${costCurrency}${holding?.costCurrency ? '' : '(상장 시장 기준)'}` : '원가 통화 미확인';
    row.appendChild(costCell);
    // One failure state for a holding whose quote and close both came back empty (any listed symbol is requested).
    // An unpriced holding is no apology on the face (DESIGN §6.1-8): a quiet mark, the reason on the hover, and the day
    // move its screener row holds, dated (the 하루 등락 cell).
    const priceCellNode = tableCell(documentRef, 'pf-th-price', price == null ? (root && screenerRowsState(root) === 'loading' ? '가격 불러오는 중' : '—') : money(price, priceCurrency));
    priceCellNode.style.color = price == null ? 'var(--color-text-secondary)' : 'var(--color-text-primary)';
    const closeDated = rowData.sourceKind === 'completed-close' && rowData.closeDate ? `, 실시간 시세 대신 ${rowData.closeDate} 종가` : '';
    priceCellNode.title = price == null ? '시세와 종가를 받지 못했습니다, 총자산과 손익 합계에서 뺐습니다' : `시세 통화 ${priceCurrency || '미확인'}${closeDated}`;
    if (price == null) priceCellNode.dataset.priceState = 'missing';
    row.appendChild(priceCellNode);
    // v59.51 (first-users run-6 #9): a bare '—' read as a missing calculation; an empty cell names why it is empty.
    const heldText = avgCost == null ? '매수가 없음' : price == null ? '—' : '보류';
    const pnlCell = tableCell(documentRef, 'pf-th-pnl', pnl == null ? heldText : `${signMark(pnl, 2)}${money(Math.abs(pnl), pnlCurrency)}`, 'pfp-cell is-bold');
    if (pnl == null) pnlCell.title = price == null ? '종가가 아직 들어오지 않아 손익을 계산하지 않았습니다' : '손익 보류, 원가/시세 통화 불일치';
    pnlCell.style.color = pnl == null ? 'var(--color-text-secondary)' : directionColor(pnl, 2);
    row.appendChild(pnlCell);
    const pctCell = tableCell(documentRef, 'pf-th-pct', pnlPct == null ? heldText : `${signedText(pnlPct, 1)}%`, 'pfp-cell is-bold');
    pctCell.style.color = pnlPct == null ? 'var(--color-text-secondary)' : directionColor(pnlPct, 1);
    row.appendChild(pctCell);
    // today's move of the holding — only from a live quote with a stated basis (the hero's 오늘 uses the same rule).
    // A holding valued on a close shows that close's own session change, dated, instead of a phrase.
    const dayPct = rowData.dailyPctEligible && Number.isFinite(rowData.dailyPct) ? rowData.dailyPct : null;
    const closeDay = dayPct == null && rowData.sourceKind === 'completed-close' && isIsoDay(String(rowData.closeDate || '')) ? rowData.closeDate : null;
    // Without a quote or a valued close, the session change of the holding's screener row (its close day), dated.
    const screened = dayPct == null && closeDay == null ? screenedMoves.get(String(rowData.listingSymbol || symbol).toUpperCase()) || null : null;
    const moveDay = closeDay || screened?.day || null;
    const closePct = closeDay && Number.isFinite(rowData.closeChangePct) ? rowData.closeChangePct : screened?.pct ?? null;
    const shownPct = dayPct ?? closePct;
    const dayCell = tableCell(documentRef, 'pf-th-day', shownPct == null ? '—' : `${signedText(shownPct, 2)}%${closePct != null ? ` (${Number(moveDay.slice(5, 7))}/${Number(moveDay.slice(8, 10))})` : ''}`, 'pfp-cell');
    dayCell.style.color = shownPct == null ? 'var(--color-text-secondary)' : directionColor(shownPct, 2);
    if (dayPct == null) dayCell.title = moveDay ? `${moveDay} 종가의 전 거래일 대비 변화 — 오늘 변화는 실시간 시세를 받으면 표시합니다` : '실시간 시세와 종가를 받으면 표시합니다';
    row.appendChild(dayCell);
    // P1176 (22 PFR01): `finite(0)`은 0이라 미설정 표시를 통과하지 못했다. legacy 테이블은 이미
    // `target > 0`을 "설정됨"으로 정의하므로(js/aio-workspace.js), native도 같은 정의를 쓴다 —
    // 저장된 0은 옛 "빈 칸" sentinel이고, $0.00 + -100% 잠재수익으로 그리지 않는다.
    const targetValue = finite(holding?.target);
    const targetSet = targetValue != null && targetValue > 0 ? targetValue : null;
    // The target is entered in the position's own currency (cost currency when declared,
    // price currency otherwise) — a KRW target must not print with `$`.
    const targetCurrency = costCurrency || priceCurrency;
    const targetCell = tableCell(documentRef, 'pf-th-target', targetSet == null ? '미설정' : money(targetSet, targetCurrency));
    if (targetSet != null && price != null && price > 0 && targetCurrency === priceCurrency) {
      const upside = (targetSet - price) / price * 100;
      const upsideNode = documentRef.createElement('div');
      upsideNode.textContent = `${signedText(upside, 1)}%`;
      upsideNode.className = 'pfp-upside';
      upsideNode.style.color = upside >= 0 ? 'var(--color-data-up)' : 'var(--color-data-down)';
      targetCell.appendChild(upsideNode);
    }
    row.appendChild(targetCell);
    // 개편 v2 (3g): the weight reads as a bar beside its number (same share of the stock part).
    const unitTotal = totalValue > 0 ? null : unitTotals.get(rowData.valueUnit) || null;
    const weightPct = value == null ? null : totalValue > 0 ? value / totalValue * 100 : unitTotal > 0 ? value / unitTotal * 100 : null;
    const weightCell = tableCell(documentRef, 'pf-th-weight', '', 'pfp-cell is-bold is-sans');
    // A priced holding's weight waits on the others' prices (the total); only an unpriced row is 가격 없음 itself.
    // The wait itself is no face word (DESIGN §6.1-8): an empty mark, the reason on hover.
    if (weightPct == null) { weightCell.textContent = '–'; weightCell.title = value == null ? '종가가 들어오면 비중을 계산합니다' : '다른 보유 종목 가격이 들어오면 비중을 계산합니다'; }
    else {
      const wrap = documentRef.createElement('span');
      wrap.className = 'pf-weight-cell';
      const bar = documentRef.createElement('span');
      bar.className = 'pf-weight-bar';
      bar.setAttribute('aria-hidden', 'true');
      const fill = documentRef.createElement('span');
      fill.style.width = `${Math.max(1, Math.min(100, weightPct)).toFixed(1)}%`;
      bar.append(fill);
      const unitWord = !unitTotal ? '' : partialBook ? '가격 받은 종목' : CURRENCY_WORD[String(rowData.valueUnit).toUpperCase()] || rowData.valueUnit;
      wrap.append(bar, documentRef.createTextNode(`${weightPct.toFixed(1)}%${unitWord ? ` (${unitWord} 안)` : ''}`));
      weightCell.append(wrap);
      weightCell.title = !unitWord ? '주식 평가액 중 비중' : partialBook ? '가격을 받은 보유 종목 평가액 중 비중(가격이 없는 종목은 합계에서 뺐습니다)' : `${unitWord} 보유 종목 평가액 중 비중(통화가 달라 전체 합계는 환산 뒤 계산)`;
    }
    row.appendChild(weightCell);
    const manageCell = documentRef.createElement('td');
    manageCell.setAttribute('headers', 'pf-th-manage');
    manageCell.className = 'pfp-manage';
    (preview ? [['차트', '_aioTechnicalTicker']] : [['차트', '_aioTechnicalTicker'], ['수정', '_aioEditPosition'], ['삭제', '_aioRemovePosition']]).forEach(([label, action]) => {
      const button = documentRef.createElement('button');
      button.setAttribute('data-action', action);
      button.setAttribute('data-arg', symbol);
      button.setAttribute('data-stop', '1');
      button.setAttribute('aria-label', `${symbol} ${label}`);
      button.title = label;
      button.className = 'pfp-manage-btn';
      button.textContent = label;
      manageCell.appendChild(button);
    });
    row.appendChild(manageCell);
    tbody.appendChild(row);
    const listing = String(rowData.listingSymbol || symbol).toUpperCase();
    const cause = holdingCauseRow(documentRef, root, store, { symbol: listing, move: moves.get(listing), change: shownPct, session: closeDay || rowData.closeDate || null, colSpan: PORTFOLIO_TABLE_COLUMNS });
    if (cause) tbody.appendChild(cause);
    tbody.appendChild(holdingDetailRow(documentRef, {
      symbol, holding, detailId, expanded,
      items: [
        ['수량', shares == null ? '—' : String(shares)],
        ['매수 단가', money(avgCost, costCurrency)],
        ['현재가', `${price == null ? '가격 없음' : money(price, priceCurrency)}${closeDated ? ` (${rowData.closeDate} 종가)` : ''}`],
        ['목표가(내 메모)', targetSet == null ? '미설정' : money(targetSet, targetCurrency)]
      ]
    }));
  });
  // run-5 (phone #9): after 추가 / 업데이트 the form folded and the page sat at the top with the new row two swipes
  // down. The legacy add path names the holding (root._aioRevealHolding); its row is brought into view and marked briefly.
  const reveal = !preview && root?._aioRevealHolding;
  const added = reveal ? [...tbody.querySelectorAll('tr[data-holding]')].find((item) => item.dataset.holding === reveal) : null;
  if (added) {
    root._aioRevealHolding = null;
    added.classList.add('is-just-added');
    added.scrollIntoView?.({ block: 'center' });
    root.setTimeout?.(() => added.classList.remove('is-just-added'), 2400);
  }
}

function render({ root, documentRef, store }) {
  const state = selectPortfolioState(store.getState());
  const page = documentRef?.getElementById('page-portfolio');
  if (page) {
    page.dataset.aioArchitectureRoute = 'portfolio';
    page.dataset.aioArchitectureSlice = 'portfolio';
    page.dataset.aioArchitectureStatus = state?.status || 'unavailable';
    page.dataset.aioArchitectureRenderer = 'native';
  }
  const liveData = root?._liveData || {};
  const bySymbol = screenerRowsBySymbol(root, store);
  // Cash balances in other currencies convert with the app's own published USD/KRW close (date in the label).
  const cashFx = appUsdKrwClose(root?._aioHistory || globalThis._aioHistory || []);
  const onDemand = withOnDemandHoldings(root, bySymbol, state?.holdings);
  if (root) root._aioPortfolioOnDemandRows = [...onDemand.values()].map((record) => record.row); // 포트폴리오 해석 rows
  const surface = derivePortfolioSurface({ state, liveData, vix: liveData?.['^VIX'] || null, sectorOf: screenerSectorOf(bySymbol), closeOf: screenerCloseOf(root, bySymbol, onDemand), cashFx });
  // v58.75 (persona review): an empty portfolio offers 종목 추가 · 가져오기 · 예시로 미리 보기 only. The preview is a memory-only
  // state rendered through the same surface (never written to the store, storage or the root hand-offs the AI and legacy
  // panels read), with no cost basis, so it shows weights and links but no invented P&L.
  const empty = surface.readState === 'ready' && surface.valuationState === 'empty';
  if (!empty && root) root.__aioPortfolioPreview = false;
  const preview = empty && root?.__aioPortfolioPreview === true;
  // The day ledger loads on first view, for the example as for real holdings; its arrival repaints the table's 움직인 이유 lines.
  // The briefs and the calendar tell a report after the close from a reason inside the session (portfolio-move-cause.js).
  for (const artifact of [MARKET_DAY, EVENT_BRIEFS, EARNINGS_CALENDAR]) {
    if (root && !root[artifact.key] && (preview || surface.rows.length)) refreshSharedArtifact(root, artifact).then(({ changed } = {}) => { if (changed) rerenderPortfolio?.(); }).catch(() => {});
  }
  if (preview) {
    const shownState = previewPortfolioState();
    const shown = derivePortfolioSurface({ state: shownState, liveData: {}, vix: liveData?.['^VIX'] || null, sectorOf: screenerSectorOf(bySymbol), closeOf: screenerCloseOf(root, bySymbol), cashFx });
    renderPortfolioSurface(documentRef, page, shown);
    renderPortfolioHero(documentRef, shown);
    renderPortfolioDay(documentRef, shown, root?._aioHistory);
    renderPortfolioStatus(documentRef, shownState, shown, { pricesLoading: screenerRowsState(root) === 'loading', history: root?._aioHistory });
    renderPortfolioTable(documentRef, page, shownState, shown, { preview: true, root, store });
    const shownChecks = renderPortfolioChecks(documentRef, root, shown);
    renderRiskLine(documentRef, root, shown, shownChecks);
    renderPortfolioLens({ documentRef, root, surface: shown, checks: shownChecks, sectorLabel: portfolioSectorLabel });
    renderPortfolioRead({ documentRef, root, surface: shown });
    renderFirstScreen(documentRef, root, shown, bySymbol);
    renderPortfolioCriteria({ documentRef, root, surface: shown, checks: shownChecks, sectorLabel: portfolioSectorLabel });
    renderThesisCheck({ documentRef, root, surface: shown, holdings: shownState.holdings, bySymbol });
    syncEmptyState(documentRef, root, page, { empty: true, preview: true });
    return;
  }
  requestHoldingQuotes(root, surface.rows);
  if (root) root._aioPortfolioSurface = surface; // Legacy exposure/stress panels share these base-currency values
  if (root) root._aioPortfolioSectorLabel = portfolioSectorLabel; // R1: one sector vocabulary for the legacy exposure panel
  // #12: the legacy AI workbench sends these rows (ticker·sector·weight·return in the base currency, with the date).
  if (root) root._aioPortfolioAiRows = () => portfolioRowsForAI(root._aioPortfolioSurface, { sectorOf: (symbol) => (Array.isArray(root.SCREENER_DB) ? root.SCREENER_DB : []).find((row) => String(row?.sym || '').toUpperCase() === symbol)?.sector || null });
  // The chat's holdings facts (src/ai/context/portfolio-check-lines.js) recompute 점검 from this surface and read the
  // 내 포트폴리오와 시장 read built from this screen's own inputs; the example preview never reaches it.
  if (root) root._aioPortfolioScreenFacts = () => ({ surface: root._aioPortfolioSurface || null, sp500: loadedSp500Weights(), read: buildPortfolioRead(portfolioReadInput({ root, surface: root._aioPortfolioSurface || null })) });
  renderPortfolioSurface(documentRef, page, surface);
  renderPortfolioHero(documentRef, surface);
  renderPortfolioDay(documentRef, surface, root?._aioHistory, root);
  renderPortfolioStatus(documentRef, state, surface, { pricesLoading: screenerRowsState(root) === 'loading', history: root?._aioHistory });
  renderPortfolioTable(documentRef, page, state, surface, { root, store });
  const checks = renderPortfolioChecks(documentRef, root, surface);
  renderRiskLine(documentRef, root, empty ? null : surface, checks);
  renderPortfolioLens({ documentRef, root, surface, checks, sectorLabel: portfolioSectorLabel }); // 개편 v2 (3g)
  renderPortfolioRead({ documentRef, root, surface }); // P1438
  renderFirstScreen(documentRef, root, surface, bySymbol);
  // Criteria met (a count, not a score) and the per-holding state (trend, thesis, plan against the journal's open buys).
  renderPortfolioCriteria({ documentRef, root, surface, checks, sectorLabel: portfolioSectorLabel });
  renderThesisCheck({ documentRef, root, surface: empty ? null : surface, holdings: state?.holdings || [], bySymbol, closeOf: screenerCloseOf(root, bySymbol, onDemand),
    openLots: realizeTrades(readJournal(root).trades).open, rerender: () => rerenderPortfolio?.() });
  renderTradeJournal({ documentRef, root, surface }); // v58.52
  renderRiskFreeFill(documentRef, root);
  syncEmptyState(documentRef, root, page, { empty, preview: false });
}

// The risk-free box offers the published short rate (SOFR, the shared macro reading's cash rate) as a one-click
// entry; the macro history is asked for when stale and the button appears once it arrives.
function renderRiskFreeFill(documentRef, root, { request = true } = {}) {
  let cash = null;
  try { readMarketRegime(root, () => rerenderPortfolio?.()); cash = marketInterpretation(root).crossroads?.cash || null; } catch (_) { cash = null; }
  paintRiskFreeFill({ documentRef, cash, save: (id, value) => root?.savePortfolioAssumption?.(id, value) });
  // The rate comes from the macro history, which this route does not otherwise load: ask once and paint the button alone.
  if (!cash && request) refreshSharedArtifact(root, MACRO_HISTORY).then(() => renderRiskFreeFill(documentRef, root, { request: false })).catch(() => {});
}

// v58.75 (persona review): six large caps from different sectors of the screener universe (ETFs carry no published
// valuation close there), valued at their published closes; shares only (no cost), so no return is shown. A preview of
// the screen, not a suggested allocation.
const PREVIEW_HOLDINGS = Object.freeze([['MSFT', 10], ['NVDA', 20], ['JPM', 12], ['XOM', 20], ['JNJ', 15], ['PG', 20]]);
function previewPortfolioState() {
  return { status: 'ready', readState: 'ready', holdingsKnown: true, cashKnown: true, cashBalances: [], holdings: PREVIEW_HOLDINGS.map(([symbol, shares]) => ({ symbol, shares })) };
}

// 시장 대비: the chart from the surface the table reads (the chart's returns and dates from the screener rows and the close
// history; no client price calls). The 노출 bar left the screen (2026-12-03): its largest holding is the table's 비중 column
// and its sector split is 내 포트폴리오와 시장's sector bars.
function renderFirstScreen(documentRef, root, surface, bySymbol) {
  renderPortfolioValueTrend({ documentRef, root, surface, rowOf: (symbol) => bySymbol.get(String(symbol || '').toUpperCase()) || null });
}

// 거래와 현금 기록은 첫 보유 종목을 추가하기 전에도 쓸 수 있다.
const EMPTY_HIDDEN_IDS = Object.freeze(['pf-freshness-strip', 'pf-check-fold', 'pf-value-trend']);
const PREVIEW_SHOWN = new Set(['pf-value-trend']);
function syncEmptyState(documentRef, root, page, { empty, preview }) {
  if (!page || !documentRef) return;
  page.dataset.pfEmpty = String(empty);
  // Keep real trading and cash forms out of the unsaved example.
  documentRef.getElementById('pf-records-fold')?.toggleAttribute('hidden', preview);
  for (const id of EMPTY_HIDDEN_IDS) {
    const node = documentRef.getElementById(id);
    if (!node) continue;
    // The example preview shows the first screen it fills (chart, exposure) like a real book.
    const hide = empty && !(preview && PREVIEW_SHOWN.has(id));
    if (hide) { if (!node.hidden) { node.hidden = true; node.dataset.pfEmptyHidden = '1'; } } else if (node.dataset.pfEmptyHidden) { node.hidden = false; delete node.dataset.pfEmptyHidden; }
  }
  const section = documentRef.getElementById('pf-holdings-table-section');
  let note = documentRef.getElementById('pf-preview-note');
  if (!preview) { note?.remove(); return; }
  if (!note && section) {
    note = documentRef.createElement('div');
    note.id = 'pf-preview-note';
    note.className = 'briefing-empty';
    note.setAttribute('role', 'status');
    section.prepend(note);
  }
  if (!note) return;
  const stop = documentRef.createElement('button');
  stop.type = 'button';
  stop.className = 'aio-btn-table';
  stop.textContent = '미리 보기 끝내기';
  stop.addEventListener('click', () => { root.__aioPortfolioPreview = false; rerenderPortfolio?.(); });
  note.replaceChildren(documentRef.createTextNode(`예시 미리 보기 — ${PREVIEW_HOLDINGS.map(([symbol]) => symbol).join(', ')}를 최근 종가로 평가한 화면입니다. 저장되지 않고, 추천 구성이 아니며, 매수가가 없어 손익은 비워 둡니다. `), stop);
}

// The hero's risk sentence (checks.js portfolioRiskLine) under 오늘 변화, on the face; the 점검 fold holds the cards.
function renderRiskLine(documentRef, root, surface, checks) {
  const hero = documentRef?.getElementById('pf-hero');
  if (!hero) return;
  let line = documentRef.getElementById('pf-risk-line');
  const risk = portfolioRiskLine({ surface, checks, sectorOf: checkLookups(root?.SCREENER_DB).sectorOf });
  if (!risk) { if (line) line.hidden = true; return; }
  if (!line) {
    line = documentRef.createElement('p');
    line.id = 'pf-risk-line';
    const day = documentRef.getElementById('pf-day');
    if (day?.parentElement === hero) day.after(line); else hero.append(line);
  }
  line.className = `pf-risk-line is-${risk.tone}`;
  line.textContent = `위험: ${risk.text}`;
  line.hidden = false;
}

// 점검 — only rules with a published default carry a verdict; the rest are shares.
const CHECK_TONE = Object.freeze({ ok: [CHECK_STATE_WORD.ok, 'favorable'], attention: [CHECK_STATE_WORD.attention, 'burden'], info: [CHECK_STATE_WORD.info, 'neutral'], unknown: [CHECK_STATE_WORD.unknown, 'unknown'] });
function renderPortfolioChecks(documentRef, root, surface) {
  const host = documentRef?.getElementById('pf-checks');
  if (!host) return null;
  const result = derivePortfolioChecks({ surface, ...checkLookups(root?.SCREENER_DB, (symbol) => root?._aioOnDemandSymbol?.(symbol)) });
  const el = (tag, text, className) => { const node = documentRef.createElement(tag); if (text != null) node.textContent = text; if (className) node.className = className; return node; };
  host.replaceChildren(el('h2', '포트폴리오 점검', 'briefing-h2'));
  host.dataset.aioPortfolioChecksRenderer = 'native';
  // An empty portfolio shows one empty state (the holdings table); a currency hold is still explained.
  const currencyHold = checksHoldText(result, surface);
  host.hidden = result.status !== 'current' && !currencyHold;
  if (result.status !== 'current') {
    host.append(el('p', currencyHold || '평가액이 있는 포지션을 추가하면 점검이 표시됩니다.', 'briefing-empty'));
    return result;
  }
  // v58.75 (persona review, spec F4): the criteria list (portfolio-checklist.js) leads; the share cards fold under it.
  const fold = el('details', null, 'pf-checks-fold');
  fold.dataset.userFold = '';
  // v59.51 (two layers): one expert fold under the criteria — the criteria's thresholds and reasons (portfolio-checklist.js),
  // the share cards below, then the effective-N / index / bond cards (portfolio-read.js renderPortfolioLens).
  fold.append(el('summary', '자세히, 점검 기준 · 비중 세부 · 지수와의 관계 · 채권 완충'));
  fold.append(el('p', `투자금 ${result.currency ? `${result.currency} ` : ''}기준 비중${result.excluded ? `, 평가액이 없는 ${result.excluded}종목 제외` : ''}, 한 종목은 앱 점검선(${HOLDING_BAND_BASIS}), 한 통화는 공개 기본값으로 판정하고 나머지는 참고 비중으로 표시. 점검선은 쏠림을 세는 선이며 권장 비중이 아닙니다`, 'theme-strength-basis'));
  const list = el('div', null, 'pf-checks-list');
  for (const check of result.checks) {
    const card = el('section', null, 'pf-check');
    card.dataset.check = check.id;
    if (check.source) card.title = check.source; // #25: product/rule reference on hover, not in the body
    const head = el('div', null, 'pf-check-head');
    const tone = CHECK_TONE[check.status] || CHECK_TONE.info;
    head.append(el('span', check.label, 'pf-check-label'), el('span', tone[0], `regime-state is-${tone[1]}`));
    card.append(head, el('div', check.value, 'pf-check-value'), el('p', check.detail, 'pf-check-detail'), el('span', check.basis, 'pf-check-basis'));
    list.append(card);
  }
  fold.append(list);
  host.append(fold);
  return result;
}

export function createPortfolioPage({ root = globalThis, documentRef, store } = {}) {
  return {
    route: 'portfolio',
    mount() {
      const bag = createResourceBag();
      portfolioMounted = true;
      bag.add(() => { portfolioMounted = false; });
      const renderNow = () => render({ root, documentRef, store });
      rerenderPortfolio = renderNow;
      // A row reveal belongs to the visit its holding was added in: one still pending when the reader leaves (the add's
      // own render had already drawn the row) scrolled the page on the next visit (v60.86 screen-structure 583/705).
      bag.add(() => { if (rerenderPortfolio === renderNow) rerenderPortfolio = null; if (root) { root.__aioPortfolioPreview = false; root._aioRevealHolding = null; } });
      renderNow();
      listenCrossTab(documentRef, root);
      paintCrossTabNotice(documentRef, root);
      bag.add(installTradeJournal({ documentRef, root, getSurface: () => root?._aioPortfolioSurface || null }));
      bag.add(installPlanCheck({ documentRef, root }));
      // What a research document sent the reader here to check (each entry to this route mounts again).
      renderKnowledgeArrival({ documentRef, root, routeId: 'portfolio' });
      bag.add(() => clearKnowledgeArrival({ documentRef, routeId: 'portfolio' }));
      bag.add(subscribeToSlices(store, ['portfolio'], renderNow));
      const eventTarget = documentRef || globalThis;
      // Quotes, the history (the USD/KRW close the cash total converts with) and the rows repaint through the one landing signal.
      bag.add(onRouteInputs(root, 'portfolio', ['liveQuotes', '_aioHistory', 'serverData', 'screenerRows'], renderNow));
      // 개편 v2 (3g): β waits for the holdings' price records the legacy stress panel gathers.
      root?.addEventListener?.('aio:portfolioStressInput', renderNow);
      bag.add(() => root?.removeEventListener?.('aio:portfolioStressInput', renderNow));
      // An out-of-universe holding's on-demand row arrives after the first render.
      const onOnDemand = (event) => { const symbol = String(event?.detail?.symbol || '').toUpperCase(); if ((selectPortfolioState(store.getState())?.holdings || []).some((holding) => String(holding?.symbol || holding?.ticker || '').toUpperCase() === symbol)) renderNow(); };
      eventTarget?.addEventListener?.('aio:onDemandSymbol', onOnDemand);
      bag.add(() => eventTarget?.removeEventListener?.('aio:onDemandSymbol', onOnDemand));
      const page = documentRef?.getElementById('page-portfolio');
      let suppliedMaterialBridge = page?.querySelector?.('[data-aio-supplied-material-route="portfolio"]') || null;
      if (page && !suppliedMaterialBridge) {
        suppliedMaterialBridge = createSuppliedMaterialBridge(documentRef, {
          routeId: 'portfolio',
          heading: '포트폴리오, 노출·기관 시차·AI 자본구조'
        });
        page.appendChild(suppliedMaterialBridge);
        bag.add(() => suppliedMaterialBridge?.remove?.());
      }
      const table = page?.querySelector?.('#pf-positions-tbody');
      if (page) page.dataset.aioPortfolioSurface = 'native';
      if (table) table.dataset.aioPortfolioTableRenderer = 'native';
      ['pf-total-value', 'pf-total-pnl'].forEach((id) => {
        const element = documentRef?.getElementById(id);
        if (element) element.setAttribute('data-aio-portfolio-hero-renderer', 'native');
      });
      bag.add(() => {
        if (table?.dataset.aioPortfolioTableRenderer === 'native') delete table.dataset.aioPortfolioTableRenderer;
        ['pf-total-value', 'pf-total-pnl'].forEach((id) => {
          const element = documentRef?.getElementById(id);
          if (element?.dataset.aioPortfolioHeroRenderer === 'native') delete element.dataset.aioPortfolioHeroRenderer;
        });
        if (page?.dataset.aioArchitectureRenderer === 'native') delete page.dataset.aioArchitectureRenderer;
        if (page?.dataset.aioArchitectureSlice === 'portfolio') delete page.dataset.aioArchitectureSlice;
        if (page?.dataset.aioPortfolioSurface === 'native') delete page.dataset.aioPortfolioSurface;
        if (page?.dataset.aioPortfolioSurfaceModel) delete page.dataset.aioPortfolioSurfaceModel;
        if (page?.dataset.aioPortfolioSurfaceUse) delete page.dataset.aioPortfolioSurfaceUse;
        if (page?.dataset.aioPortfolioPromotion) delete page.dataset.aioPortfolioPromotion;
        page?.querySelectorAll?.('[data-aio-portfolio-surface-renderer="native"], [data-aioPortfolioSurfaceRenderer="native"]')?.forEach((element) => {
          delete element.dataset.aioPortfolioSurfaceRenderer;
          delete element.dataset.sourceKind;
          delete element.dataset.sourceLabel;
          delete element.dataset.operationalUse;
          delete element.dataset.observedAt;
        });
      });
      return () => bag.dispose();
    }
  };
}
