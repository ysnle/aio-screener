// 종목 머리: a year of daily closes under the name and price — the line with its 200-day line, the year's
// highest and lowest close, and one state line (the last close, 고점 대비, 200일선 대비). The bars are the ones 기술적 분석
// reads (daily-chart-bars.js: the same transport and completed-session rule) and the numbers come from market-charts.js
// yearCloseRead. No bars, nothing drawn. Chart analysis lives on 기술적 분석, so the line is a way there:
// it opens the symbol in that screen's 종목 분석 view.
import { loadCompletedDailyBars } from '../../data/daily-chart-bars.js';
import { yearCloseRead } from '../../domain/technical/market-charts.js';
import { extremeWord } from '../../domain/technical/definitions.js';
import { changeText } from '../../domain/shared/number.js';
import { shortDate, shortDateAgainst } from '../../domain/content/date-labels.js';
import { createTrendChart } from './trend-chart.js';
import { priceUnitOf } from '../../domain/instruments/market-instruments.js';
import { RULES } from '../../domain/rules/thresholds.js';
import { el } from './dom.js';

const drawn = new WeakMap(); // host → { sym, live, read, money, root, outside, failedAt }
// A failed or empty read is asked again on a later repaint, but not on every one.
export const YEAR_LINE_RETRY_MS = 60_000;

/** Whether a repaint for `sym` reuses what the host holds (true) or reads the bars again (false). */
export function yearLineHeld(held, sym, nowMs = Date.now()) {
  if (held?.sym !== sym) return false;
  return held.failedAt == null || nowMs - held.failedAt < YEAR_LINE_RETRY_MS;
}

/** The line's name by the span it draws: a full year (240+ closes) is 1년, a shorter history says its session count. */
export function yearLineLabel(symbol, series) {
  const n = Array.isArray(series) ? series.length : 0;
  return n >= RULES.technical.fullYearSessions ? `${symbol} 1년 종가` : `${symbol} 최근 ${n}거래일 종가`;
}

// The marks are completed closes; the header's live price is not mixed in. When it has gone past either mark, neither is
// named the year's high or low: both read as the close they are.
const outsideOf = (read, live) => Number.isFinite(live) && live > 0 && (live < read.low.value || live > read.high.value);

function paint(doc, host, view) {
  const { root, sym: symbol, read, money } = view;
  view.outside = outsideOf(read, view.live);
  const pct = (value) => changeText(value);
  const mark = (row, word) => `${view.outside ? '종가 기준' : word} ${money(row.value)} (${shortDateAgainst(row.date, read.asOf)})`;
  const chart = createTrendChart(doc, {
    series: read.series, format: money, label: yearLineLabel(symbol, read.series), height: 140,
    longGuide: { series: read.ma200Series },
    // The marks are closes and the distance line is from the intraday high: each says which (extremeWord).
    marks: [{ ...read.high, side: 'above', label: mark(read.high, extremeWord({ side: 'high' })) }, { ...read.low, side: 'below', label: mark(read.low, extremeWord({ side: 'low' })) }]
  });
  // The hero above prints the price; this line keeps only what the year
  // adds, and the close it reads is in the card's name for screen readers.
  const closeText = `${shortDate(read.asOf)} 종가 ${money(read.close)}`;
  const state = el(doc, 'p', [read.fromHigh == null ? null : `${extremeWord({ basis: 'intraday' })} 대비 ${pct(read.fromHigh)}`,
    read.s200 == null ? null : `200일선(점선) 대비 ${pct(read.s200)}`].filter(Boolean).join(' · '), 'ticker-year-state');
  host.replaceChildren(chart, state);
  const open = () => root?.aioOpenMarketChart?.(symbol);
  host.onclick = open;
  host.onkeydown = (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); } };
  host.setAttribute('role', 'button');
  host.tabIndex = 0;
  host.title = `${symbol} 기술적 분석에서 보기`;
  host.setAttribute('aria-label', `${yearLineLabel(symbol, read.series)}, ${[closeText, state.textContent].filter(Boolean).join(' · ')}. 기술적 분석에서 보기`);
  host.hidden = false;
}

/**
 * Draws `symbol`'s year line in `host` once per symbol; a repaint with the same symbol only redraws the mark captions when
 * the live price `live` crosses either mark. Hidden until the bars arrive and without them. `money(value, currency)` writes
 * a price in the listing's currency.
 */
export function renderTickerYearLine(doc, host, { root, symbol, money, live = null }) {
  if (!host) return;
  const sym = String(symbol || '').trim().toUpperCase();
  const held = drawn.get(host);
  if (yearLineHeld(held, sym)) {
    held.live = live;
    if (held.read && outsideOf(held.read, live) !== held.outside) paint(doc, host, held);
    return;
  }
  const view = { sym, live, read: null, money: null, root, outside: false, failedAt: null };
  drawn.set(host, view);
  host.dataset.symbol = sym;
  host.hidden = true;
  host.replaceChildren();
  if (!sym) return;
  // The loader shares one request per symbol with the header's summary (data/entity-summary.js).
  loadCompletedDailyBars(root, sym).catch(() => ({ bars: [], payload: null })).then(({ bars, payload }) => {
    if (drawn.get(host) !== view) return;
    const read = yearCloseRead(bars);
    if (!read) { view.failedAt = Date.now(); return; }
    const currency = priceUnitOf(sym, payload?.meta?.currency || null);
    Object.assign(view, { read, money: (value) => money(value, currency) });
    paint(doc, host, view);
  });
}
