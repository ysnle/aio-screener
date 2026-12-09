// 기술적 분석's chart cards (owner 2026-11-19: "시장 지수와 대표 종목/대장주들을 분석해서 하나하나 보여줘야"). One card part for
// both views: 시장 지수 passes the six indexes, 대표 종목 the stocks of one group. A card with a chart source draws its daily
// candles with the base layers the stock chart carries: a fund's bars for a US index, the index's own bars for a Korean
// one (it has no fund to open, so the card has no open button). An index card whose bars did not arrive draws the
// published closes as a line; a stock card without bars says so in one line and draws nothing. Whatever the
// card draws is what it reads: its verdict, facts and raw table come from market-charts.js barsChartReading over those same
// bars, the function and classifier the analysis slot uses when the card is opened there.
import { drawChart, ensureChartLibrary } from './stock-chart.js';
import { attachChartLayers, recentLogicalRange } from './stock-chart-layers.js';
import { buildChartLayers } from '../../domain/technical/chart-layers.js';
import { completedSettledBars } from '../../data/settled-daily-bars.js';
import { CHART_INDEXES, barsChartReading, cardReadLine, indexChartReading, latestBreadth, recentCloseSeries, stockCardLine } from '../../domain/technical/market-charts.js';
import { createTrendChart } from './trend-chart.js';
import { kindFold, rawTable, setFoldBody } from './indicator-face.js';
import { chartPalette } from './color-theme.js';
import { el } from './dom.js';
import { signedText, directionOf } from '../../domain/shared/number.js';
import { shortDate } from '../../domain/content/date-labels.js';
import { otherCloseLabel } from '../../domain/market/session/page-close.js';

// The stock grids keep the compact card; the six index cards are the page's main read and get the taller plot.
const CARD_PRICE_PX = 260;
export const INDEX_CARD_PRICE_PX = 380;
const CLOSES_SESSIONS = 130;
// A Korean index has no fund on the page; its own daily bars draw the card, so it reads like the fund cards beside it
// (a 14-month closes line with one y tick did not).
const INDEX_BARS = Object.freeze({ kospi: '^KS11', kosdaq: '^KQ11' });
const whole = (value) => Math.round(value).toLocaleString('en-US');
const isKorean = (symbol) => /\.K[SQ]$/i.test(String(symbol || ''));
const priceOf = (symbol) => (isKorean(symbol) ? (value) => `₩${whole(value)}` : (value) => `$${value.toFixed(2)}`);
// An index drawn from its own bars is read in index points; a fund or a stock in its currency.
const moneyOf = (spec) => (spec.chart && !spec.symbol ? whole : priceOf(spec.symbol));

/** The 시장 지수 cards: [field, label, fund] → card specs; `closes` names the history field a card can fall back to. */
export const INDEX_CARD_SPECS = Object.freeze(CHART_INDEXES.map(([field, label, symbol]) => Object.freeze({ key: field, label, symbol, chart: symbol || INDEX_BARS[field] || null, closes: field })));

// Daily bars for every card on the page go through one queue: at most four requests in flight, whichever view asked.
const MAX_LOADS = 4;
let inFlight = 0;
const waiting = [];
function queued(task) {
  return new Promise((resolve, reject) => {
    const run = () => {
      inFlight += 1;
      Promise.resolve().then(task).then(resolve, reject).finally(() => { inFlight -= 1; waiting.shift()?.(); });
    };
    if (inFlight < MAX_LOADS) run(); else waiting.push(run);
  });
}

function shell(doc, spec, pricePx) {
  const card = el(doc, 'section', null, 'charts-card charts-index-card');
  if (spec.closes) card.dataset.index = spec.key; else card.dataset.stock = spec.key;
  if (spec.symbol) card.dataset.symbol = spec.symbol;
  const head = el(doc, 'div', null, 'charts-candle-head');
  const title = el(doc, 'h3', spec.label, 'charts-candle-title');
  const source = el(doc, 'span', '', 'charts-candle-name');
  const verdict = el(doc, 'span', '불러오는 중', 'charts-trend');
  const close = el(doc, 'span', '', 'charts-candle-close');
  head.append(title, source, verdict, close);
  const facts = el(doc, 'p', '', 'charts-card-conclusion');
  // DESIGN §6.1: the card's one reading line (what its level means for the verdict) comes before the chart, then the
  // price that changes the verdict (paintVerdict); the distances, the prior high and low, the confirmation checks and the
  // 자리 notes are the card's raw table.
  const volume = el(doc, 'div', null, 'charts-card-volume');
  const chips = el(doc, 'div', null, 'stock-chart-layer-read charts-candle-chips');
  const chart = el(doc, 'div', null, 'charts-index-chart');
  chart.style.minHeight = `${pricePx}px`;
  const fold = kindFold(doc, 'raw-table', '확인 지표와 이 카드의 수치', []);
  // Every card keeps its seven children (the row's shared tracks, chart-quality.css subgrid); a Korean index card's open
  // slot is an empty placeholder, since its index has no fund to open.
  const open = spec.symbol ? el(doc, 'button', `${spec.symbol} 분석 열기`, 'charts-open') : el(doc, 'span', null, 'charts-open-none');
  if (spec.symbol) open.type = 'button';
  card.append(head, facts, chart, volume, chips, fold, open);
  return { card, source, verdict, close, facts, volume, chips, chart, fold, open };
}

/**
 * A grid of chart cards. `specs` is [{ key, label, symbol, closes? }]; `setSpecs` replaces the list (a card already drawn
 * for a key is kept). `lazy` loads nothing while the grid is not drawn (a hidden view, an inactive screen); once it is,
 * every card's bars load through the queue. Loading each card as it scrolled into view left the cards a
 * reader had not reached, or jumped past, at "불러오는 중" without a request.
 * `update(history, asOf)` re-reads every card from the history the page holds; `onReadings(readings, asOf)` hears the
 * settled readings in card order and the close date the cards were marked against. `basisOf(readings)`, when given,
 * dates the grid from its own settled readings and the `asOf` passed to update is ignored.
 */
export function createChartCards({ documentRef: doc, root, host, specs = INDEX_CARD_SPECS, lazy = false, onOpen = () => {}, onReadings = () => {}, basisOf = null, pricePx = CARD_PRICE_PX }) {
  if (!host) return { update: () => {}, setSpecs: () => {}, dispose: () => {} };
  const chartOf = (spec) => spec.chart || spec.symbol || null;
  let alive = true;
  let history = [];
  let context = {};
  let asOf = null;
  let cards = [];
  // A grid gets a box when its view is shown; the observer hears that change (and the first measure).
  const drawn = () => host.getClientRects().length > 0;
  const Watcher = lazy ? root?.ResizeObserver : null;
  // The start paints the cards, which resizes the observed grid; painting inside the callback re-entered the observer in
  // the same frame ("ResizeObserver loop completed with undelivered notifications", 24 on 차트 › 종목), so it runs next frame.
  let startQueued = false;
  const startShown = () => { startQueued = false; if (alive && drawn()) cards.forEach(start); };
  const watcher = Watcher ? new Watcher(() => {
    if (startQueued || !drawn()) return;
    startQueued = true;
    (typeof root?.requestAnimationFrame === 'function' ? root.requestAnimationFrame.bind(root) : (fn) => setTimeout(fn, 16))(startShown);
  }) : null;

  const readingOf = (card) => {
    const { key, label, symbol, closes } = card.spec;
    const breadth = closes === 'spx' ? latestBreadth(history) : null;
    const leaders = closes === 'ndx' ? context.leaders || null : null;
    if (card.state === 'bars') return barsChartReading({ bars: card.bars, field: closes || key, label, symbol, positionOnly: false, history: closes ? history : [], breadth, leaders, money: moneyOf(card.spec) });
    if (card.state === 'closes') return indexChartReading(history, closes, label, { breadth, leaders });
    return null;
  };

  // The face keeps one price (market-charts cardVerdict): the close under which the verdict weakens, while it is near
  // (CARD_LINE_RULES.farPct). The head word is the card's verdict chip (paint); the line the close last crossed (경계선), a
  // far weakening price, the 확인 checks and the 자리 notes are rows of the raw table (rawRows).
  const paintVerdict = (host, reading) => {
    const invalid = reading?.lines?.find((line) => line.key === 'invalid');
    if (!invalid?.head || invalid.far) { host.replaceChildren(); return; }
    const list = el(doc, 'dl', null, 'charts-card-lines');
    const value = el(doc, 'dd');
    value.append(el(doc, 'b', Number.isFinite(invalid.pct) ? `${invalid.price}(지금보다 ${signedText(invalid.pct, 1, '%')})` : invalid.head, 'charts-card-lines__head is-tone-down'));
    list.append(el(doc, 'dt', '아래로 마감하면 약화'), value);
    host.replaceChildren(list);
  };
  const rawRows = (reading, key) => [...(reading.facts ? [['위치', reading.facts]] : []), ...(context?.swing?.[key] ? [['직전 고점·저점', context.swing[key]]] : []),
    ...reading.numbers, ...reading.lines.flatMap((line) => [
    ...(line.key === 'invalid' && line.far ? [[`${line.label} · 약화 가격`, line.head]] : []),
    ...line.rows.map(([label, text]) => [`${line.label} · ${label}`, text])])];

  const paintCloses = (card, reading) => {
    const { chart } = card.parts;
    if (!reading) { chart.replaceChildren(el(doc, 'p', '종가 기록을 불러오는 중입니다.', 'briefing-empty')); return; }
    const refs = [reading.support?.value ?? reading.doubleTop?.neck?.value].filter(Number.isFinite);
    const levelName = Number.isFinite(reading.support?.value) ? '지지' : '목선';
    // The fallback line covers the span the candle cards show (it drew the whole 14-month history beside 90-session cards).
    const recent = (series) => (Array.isArray(series) ? series.slice(-CLOSES_SESSIONS) : series);
    const from = recent(reading.series)?.[0]?.date || '';
    const since = (series) => (Array.isArray(series) ? series.filter((point) => point.date >= from) : series);
    const svg = createTrendChart(doc, { series: recent(reading.series), refLines: refs, format: whole, refLabel: (value) => `${levelName} ${whole(value)}`, label: `${reading.label} 종가`, guide: { series: since(reading.ma50Series), label: '50일선' }, longGuide: { series: since(reading.ma200Series), label: '200일선' } });
    chart.style.minHeight = ''; // the candle canvas's reserved height; the closes line takes its own
    card.parts.card.classList.remove('charts-candle-card');
    chart.replaceChildren(svg);
  };

  const paint = (card) => {
    const { parts, spec } = card;
    const reading = readingOf(card);
    card.reading = reading;
    parts.card.classList.toggle('charts-candle-card', card.state === 'bars');
    parts.card.dataset.source = card.state;
    parts.source.textContent = card.state === 'bars' ? (spec.symbol ? `${spec.symbol} 일봉` : '일봉') : card.state === 'closes' ? '종가' : spec.closes ? '' : spec.symbol;
    // The head word is the 자리 line's (the boundary state, else the trend word); the line under it carries its notes.
    const place = reading?.lines?.find((line) => line.key === 'place') || null;
    // An index card's sentence reads the standing swing high (cardReadLine `own`). A crossing of an older, lower line
    // ("돌파 수용", "돌파 시도") over a close still under that high read against the sentence below it (러셀 2000, 12/8:
    // "돌파 수용" over "직전 고점(2,859)을 넘어야 추세가 돌아섭니다"), so the head falls back to the trend word.
    const ownSwing = reading?.source === 'closes' ? context?.swingRows?.[spec.key] || null : null;
    const headAgainstLine = !!ownSwing && !ownSwing.aboveHigh && ['accepted', 'attempt'].includes(reading?.boundary?.state);
    if (headAgainstLine) { parts.verdict.textContent = reading.trendWord; parts.verdict.className = `charts-trend is-tone-${reading.tone}`; }
    else parts.verdict.textContent = reading ? place?.head || reading.trendWord : card.state === 'missing' ? '값 없음' : card.state === 'closes' ? '판단 보류' : '불러오는 중';
    if (!headAgainstLine) parts.verdict.className = `charts-trend${reading ? ` is-tone-${place?.tone || reading.tone}` : ''}`;
    parts.card.dataset.trend = reading?.trend || '';
    // An index card reads its level against the prior high and low (context.swingRows, charts.js from crossConfirmation);
    // a stock card reads its 50-day side for the index (a weight) or for its own trend (a mover).
    const stockVs50 = Number.isFinite(reading?.s50) ? reading.s50 : context?.vs50?.[spec.key];
    const line = spec.closes
      ? cardReadLine(reading, { swing: context?.swingRows?.[spec.key] || null, money: card.state === 'bars' ? moneyOf(spec) : whole })
      : stockCardLine(stockVs50, spec.group);
    // A card on another session already dates itself in its head (the close chip), so the line carries no date. A stock
    // card's line ends on the way to that stock's screen, which owns its read (the head's reason and next check).
    parts.facts.textContent = line || '';
    if (line && !spec.closes && spec.symbol) {
      const to = el(doc, 'button', '종목 화면 →', 'flow-next-link charts-card-to');
      to.type = 'button';
      to.dataset.action = 'showTicker';
      to.dataset.arg = spec.symbol;
      to.title = `${spec.label} 종목 화면`;
      parts.facts.append(' ', to);
    }
    paintVerdict(parts.volume, reading);
    if (card.state === 'bars') {
      const last = card.bars.at(-1), prev = card.bars.at(-2);
      const change = (last.close / prev.close - 1) * 100;
      parts.close.textContent = `${last.time.slice(5).replace('-', '/')} ${moneyOf(spec)(last.close)} ${signedText(change, 2, '%')}`;
      const direction = directionOf(change, 2);
      parts.close.className = `charts-candle-close${direction ? ` is-${direction === 'up' ? 'up' : 'down'}` : ''}`;
    } else {
      parts.close.textContent = reading ? `${shortDate(reading.asOf)} ${whole(reading.close)}` : '';
      parts.close.className = 'charts-candle-close';
      if (card.state === 'closes') paintCloses(card, reading);
      // A stock without daily bars draws no empty chart: one line says there is no value, dated by the close label owner
      // (otherCloseLabel: no date when the topbar's close is this one). No history is passed: its "종가 반영 중" note names
      // the index closes still arriving, which says nothing about this stock and split the date from "일봉 값 없음".
      // With market-day's recent returns for the stock, the card draws that close line instead (recentCloseSeries).
      if (card.state === 'missing') {
        parts.chart.style.minHeight = '';
        const line = recentCloseSeries(context?.recent, spec.key);
        if (line) {
          parts.verdict.textContent = `최근 ${line.sessions}거래일`;
          parts.close.textContent = `${shortDate(line.asOf)}까지 ${signedText(line.change, 1, '%')}`;
          parts.close.className = `charts-candle-close${line.change > 0 ? ' is-up' : line.change < 0 ? ' is-down' : ''}`;
          parts.chart.replaceChildren(createTrendChart(doc, { series: line.series, format: (value) => value.toFixed(0), label: `${spec.label} 최근 ${line.sessions}거래일 종가 흐름(시작=100)` }));
        } else {
          const basis = asOf ? otherCloseLabel(asOf, '종가 기준') : '';
          parts.chart.replaceChildren(el(doc, 'p', `${basis ? `${basis} ` : ''}일봉 값 없음`, 'charts-card-missing'));
        }
      }
    }
    setFoldBody(parts.fold, reading ? rawTable(doc, rawRows(reading, spec.key), `${spec.label} 수치`) : []);
    parts.fold.style.visibility = reading ? '' : 'hidden';
  };

  // With `basisOf`, the grid's close date is read from what it draws: each settled card (its bars arriving, a fallback to
  // closes) re-reads it, and a changed date repaints the cards that now sit on another session.
  const report = () => {
    const settled = cards.filter((card) => !['loading', 'waiting'].includes(card.state)).map((card) => card.reading).filter(Boolean);
    if (basisOf) {
      const next = basisOf(settled) || null;
      if (next !== asOf) { asOf = next; cards.forEach(paint); }
    }
    onReadings(settled, asOf);
  };

  const drawBars = (card, LWC) => {
    const { chart, chips } = card.parts;
    const canvas = el(doc, 'div', null, 'charts-candle-canvas');
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', `${card.spec.symbol || card.spec.label} 일봉 캔들과 거래량, 이동평균, 매물대, 추세 구간`);
    canvas.style.height = `${pricePx}px`;
    const legend = el(doc, 'div', null, 'stock-chart-legend charts-card-legend');
    chart.replaceChildren(canvas, legend);
    if (!LWC) return false;
    const instance = drawChart(root, canvas, { bars: card.bars }, null, false);
    if (!instance) return false;
    // The library's logo sat over the card's bottom-left candles; the page's 데이터 출처 fold carries the attribution.
    instance.chart.applyOptions({ handleScroll: false, handleScale: false, layout: { attributionLogo: false }, timeScale: { barSpacing: 4, minBarSpacing: 2, rightOffset: 2 } });
    // An index drawn from its own bars reads in whole points on the axis (it read "8000.00").
    if (!card.spec.symbol) instance.chart.applyOptions({ localization: { priceFormatter: whole } });
    // About 90 sessions at 2 px or more on a ~240 px plot; a longer span was clamped by minBarSpacing from the left.
    const range = () => instance.chart.timeScale().setVisibleLogicalRange(recentLogicalRange(card.bars.length, 90));
    range();
    (root.requestAnimationFrame || setTimeout)(range);
    card.instance = instance;
    canvas.__aioChart = instance; // the chart-scale gate reads the drawn geometry (layers.geometry) from the card
    attachChartLayers({ doc, root, instance, layers: buildChartLayers(card.bars), compact: true, readHost: chips, legendHost: legend, pricePx, price: moneyOf(card.spec) });
    return true;
  };

  const fallback = (card) => (card.spec.closes ? 'closes' : 'missing');
  const load = async (card) => {
    const sym = chartOf(card.spec);
    const [payload, LWC] = await Promise.all([queued(() => root._aioFetchYahooChartData?.(sym, '2y', '1d')).catch(() => null), ensureChartLibrary(root)]);
    if (!alive || card.gone) return;
    const { bars } = completedSettledBars(root, sym, payload);
    if (LWC && bars.length >= 60) {
      card.bars = bars;
      card.state = 'bars';
      if (!drawBars(card, LWC)) card.state = fallback(card);
    } else card.state = fallback(card);
    paint(card);
    report();
  };
  function start(card) {
    if (card.state !== 'waiting') return;
    card.state = 'loading';
    paint(card);
    load(card).catch(() => { card.state = fallback(card); paint(card); report(); });
  }

  const disposeCard = (card) => {
    card.gone = true;
    try { card.instance?.layers?.dispose?.(); } catch (_) {}
    try { card.instance?.chart.remove(); } catch (_) {}
  };
  const setSpecs = (list) => {
    const next = (Array.isArray(list) ? list : []).filter((spec) => spec?.key);
    const kept = new Map(cards.map((card) => [card.spec.key, card]));
    cards = next.map((spec) => {
      const old = kept.get(spec.key);
      if (old) { kept.delete(spec.key); return old; }
      return { spec, parts: shell(doc, spec, pricePx), state: chartOf(spec) ? 'waiting' : fallback({ spec }), bars: null, instance: null };
    });
    kept.forEach(disposeCard);
    host.replaceChildren(...cards.map((card) => card.parts.card));
    for (const card of cards) {
      if (card.bound) continue;
      card.bound = true;
      if (card.spec.symbol) card.parts.open.addEventListener('click', () => onOpen(card.spec.symbol));
      paint(card);
      if (card.state === 'waiting' && (!watcher || drawn())) start(card);
    }
    report();
  };

  setSpecs(specs);
  watcher?.observe(host);
  const recolor = () => { const next = chartPalette(root); cards.forEach((card) => card.instance?.applyTheme?.(next)); };
  doc.addEventListener?.('aio:colorThemeChanged', recolor);

  return {
    update(nextHistory, pageAsOf, nextContext = {}) {
      history = Array.isArray(nextHistory) ? nextHistory : [];
      context = nextContext || {};
      if (!basisOf) asOf = pageAsOf || null;
      cards.forEach(paint);
      report();
    },
    setSpecs,
    dispose() {
      alive = false;
      watcher?.disconnect?.();
      doc.removeEventListener?.('aio:colorThemeChanged', recolor);
      cards.forEach(disposeCard);
    }
  };
}
