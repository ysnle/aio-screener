// 오늘 opens with how the four US index ETFs moved through the last New York regular session, before
// any reading — S&P 500 (SPY), Nasdaq 100 (QQQ), semiconductors (SOXX), Russell 2000 (IWM). Each card is the session's
// 5-minute candles against the previous close, with the change from that close. The bars are fetched on the client
// through the app's Yahoo chart path (src/data/providers/yahoo-chart.js), so nothing here is a producer artifact; while the
// session is open the strip re-reads every five minutes. A card opens that ETF on the 차트 screen.
import { el } from './dom.js';
import { fetchYahooChartData } from '../../data/providers/yahoo-chart.js';
import { frameHead, markFrame } from './section-frame.js';
import { changeDirection, changeText, signedText } from '../../domain/shared/number.js';
import { buildCloseSeries, closeSessionMarket, sessionPointBack } from '../../domain/briefing/market-read.js';
import { sessionPathReadOf } from '../../domain/market/story/session-path.js';
import { announceInput } from '../../data/input-landed.js';
import { headClose } from '../../domain/market/session/page-close.js';
import { resolveMarketCalendarSession } from '../../domain/market/session/market-calendar.js';

// The tone follows the printed change (number.js changeText): a change that prints as 0.0% is neither up nor down.
const toneOf = (pct) => ({ up: 'is-up', down: 'is-down' })[changeDirection(pct)] || '';

// `close` is the published daily close a card falls back to when the 5-minute bars cannot be
// read — every first-time user met four empty grey boxes saying "분봉 수신 실패" at the top of 오늘.
export const INDEX_STRIP = Object.freeze([
  // closeChart: what a fallback card opens — SOXX itself, or the ETF that tracks the index (the card says so; run-2 R2-2).
  Object.freeze({ sym: 'SPY', label: 'S&P 500', close: 'spx', closeSym: '지수', closeLabel: 'S&P 500 지수', closeChart: 'SPY' }),
  Object.freeze({ sym: 'QQQ', label: '나스닥 100', close: 'ndx', closeSym: '지수', closeLabel: '나스닥 100 지수', closeChart: 'QQQ' }),
  // run-5 (breaker #2, owner-delegated): the semiconductor card read SOXX live and SMH on the close fallback, under a
  // reading that says 반도체(SMH) — one card, two funds by network luck. One fund: v59.70 made it SOXX, the
  // leadership proxy the verdict reads, so the card and 시장 상태 name the same fund.
  // One name, one value: the card prints the index the head sentence and the ladder name —
  // 반도체(SOX), its close and change from the history; SOXX is only the source of the intraday spark (named in the hover).
  Object.freeze({ sym: 'SOXX', label: '반도체', close: 'sox', closeSym: 'SOX', closeLabel: '필라델피아 반도체 지수(SOX)', closeChart: 'SOXX', spark: 'SOXX' }),
  Object.freeze({ sym: 'IWM', label: '러셀 2000', close: 'rut', closeSym: '지수', closeLabel: '러셀 2000 지수', closeChart: 'IWM' })
]);
const REFRESH_MS = 5 * 60 * 1000;
const W = 300;
const H = 120;
const SVG_NS = 'http://www.w3.org/2000/svg';

let nyFormat = null;
const nyParts = (seconds) => {
  nyFormat = nyFormat || new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', hourCycle: 'h23', weekday: 'short' });
  const parts = nyFormat.formatToParts(new Date(seconds * 1000));
  const get = (type) => parts.find((part) => part.type === type)?.value || '';
  return { year: Number(get('year')), month: Number(get('month')), day: Number(get('day')), hour: Number(get('hour')), minute: Number(get('minute')), weekday: get('weekday') };
};
const WEEKDAY_KO = { Mon: '월', Tue: '화', Wed: '수', Thu: '목', Fri: '금', Sat: '토', Sun: '일' };
const price = (value) => (Number.isFinite(value) ? value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—');

// The 5-minute slot of a bar in the 9:30–16:00 New York session (0 = 9:30, 78 = the 16:00 closing bar).
const slotOf = (seconds) => { const p = nyParts(seconds); return Math.round((p.hour * 60 + p.minute - 570) / 5); };
const isoOf = (p) => `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
const OPEN_MINUTE = 570;
const clock = (minute) => String(Math.floor(minute / 60)).padStart(2, '0') + ':' + String(minute % 60).padStart(2, '0');
// The session's regular close from the exchange calendar (13:00 on an early-close day), in minutes after midnight New York;
// 16:00 when the calendar does not know the day.
function closeMinuteOf(iso) {
  const close = resolveMarketCalendarSession({ market: 'US', date: iso })?.close || '16:00';
  const [h, m] = close.split(':').map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : 960;
}

/** One session of 5-minute bars → candles, the previous close, the change and whether the session is still open. */
export function sessionModel(payload, nowSeconds = Date.now() / 1000) {
  if (!payload || !Array.isArray(payload.timestamps) || !payload.timestamps.length) return null;
  const bars = [];
  // The axis is the session's own: 9:30 to its calendar close (78 slots, or 42 on a 13:00 early close). A bar outside it
  // (pre-market, after hours) is not a regular-session candle and is left out instead of being piled on slot 0.
  const firstValid = payload.timestamps.find((t, i) => [payload.opens?.[i], payload.highs?.[i], payload.lows?.[i], payload.closes?.[i]].every(Number.isFinite));
  if (firstValid == null) return null;
  const dayIso = isoOf(nyParts(firstValid));
  const closeMinute = closeMinuteOf(dayIso);
  const closeSlot = Math.round((closeMinute - OPEN_MINUTE) / 5);
  // Chart-scale 2026-11-19: Yahoo can send a closed session with most bars' OHLC null (SPY 11/18: 64 of 79). Each candle
  // keeps its own time slot, so the missing stretch stays empty instead of the 16:00 bar being drawn beside 10:40.
  payload.timestamps.forEach((t, i) => {
    const o = payload.opens?.[i]; const h = payload.highs?.[i]; const l = payload.lows?.[i]; const c = payload.closes?.[i];
    const slot = slotOf(t);
    if ([o, h, l, c].every(Number.isFinite) && slot >= 0 && slot <= closeSlot && isoOf(nyParts(t)) === dayIso) bars.push({ t, o, h, l, c, slot });
  });
  if (!bars.length) return null;
  const meta = payload.meta || {};
  const previousClose = Number.isFinite(meta.chartPreviousClose) ? meta.chartPreviousClose : Number.isFinite(meta.previousClose) ? meta.previousClose : null;
  const regular = meta.currentTradingPeriod?.regular;
  const open = !!(regular && Number.isFinite(regular.start) && Number.isFinite(regular.end) && nowSeconds >= regular.start && nowSeconds < regular.end
    && bars[bars.length - 1].t >= regular.start);
  // Three states after the run: a settled close (the session's own regular price, stamped at or after its calendar close
  // on that same New York day), else the last observation with its time — bars ending at 11:00 with no close stamp were
  // read as the 종가. A stamp of another day is not this session's.
  const metaAt = Number.isFinite(meta.regularMarketTime) ? meta.regularMarketTime : null;
  const settled = !open && meta.regularMarketPrice > 0 && metaAt != null && isoOf(nyParts(metaAt)) === dayIso && slotOf(metaAt) >= closeSlot;
  const lastBar = bars[bars.length - 1];
  const last = settled ? meta.regularMarketPrice : lastBar.c;
  const lows = bars.map((bar) => bar.l); const highs = bars.map((bar) => bar.h);
  const min = Math.min(...lows, previousClose ?? Infinity); const max = Math.max(...highs, previousClose ?? -Infinity);
  const slots = closeSlot + 1;
  return {
    bars, previousClose, last, open, settled, min, max, slots, closeMinute, iso: dayIso,
    // The last observation's New York time ("11:00"), for a session that ended without a settled close.
    lastAt: clock(Math.min(closeMinute, OPEN_MINUTE + (lastBar.slot + 1) * 5)),
    // Slots that came without prices, up to the last bar while the session runs and up to the calendar close after it
    // (the hover says so; nothing is filled in).
    missing: (open ? lastBar.slot + 1 : slots) - bars.length,
    change: previousClose ? last - previousClose : null,
    changePct: previousClose ? (last / previousClose - 1) * 100 : null,
    session: nyParts(bars[0].t)
  };
}

function svgNode(doc, name, attrs) {
  const node = doc.createElementNS(SVG_NS, name);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}

// Vertical position of a price in the 120-unit chart box (4 units of padding top and bottom).
const yOf = (model, value) => model.max === model.min ? H / 2 : 4 + (1 - (value - model.min) / (model.max - model.min)) * (H - 8);

// 78 five-minute slots make a full 9:30–16:00 session; an open session leaves the rest of the axis empty.
function chartSvg(doc, model) {
  const svg = svgNode(doc, 'svg', { viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', class: 'home-index-chart', 'aria-hidden': 'true', focusable: 'false' });
  const step = W / model.slots;
  const y = (value) => yOf(model, value);
  if (model.previousClose != null) {
    svg.append(svgNode(doc, 'line', { x1: 0, x2: W, y1: y(model.previousClose), y2: y(model.previousClose), class: 'home-index-prev', 'vector-effect': 'non-scaling-stroke' }));
  }
  // All candles of one colour share two paths. Each move starts a fresh subpath, so
  // a missing slot remains empty without creating two DOM elements for every bar.
  for (const up of [true, false]) {
    let wicks = '', bodies = '';
    for (const bar of model.bars) {
      if ((bar.c >= bar.o) !== up) continue;
      const x = (bar.slot + 0.5) * step;
      const top = y(Math.max(bar.o, bar.c));
      const height = Math.max(0.8, y(Math.min(bar.o, bar.c)) - top);
      wicks += `M${x} ${y(bar.h)}V${y(bar.l)}`;
      bodies += `M${x - step * 0.35} ${top}h${step * 0.7}v${height}H${x - step * 0.35}Z`;
    }
    if (!bodies) continue;
    const cls = up ? 'is-up' : 'is-down';
    svg.append(svgNode(doc, 'path', { d: wicks, fill: 'none', class: `home-index-wick ${cls}`, 'vector-effect': 'non-scaling-stroke' }));
    svg.append(svgNode(doc, 'path', { d: bodies, class: `home-index-body ${cls}` }));
  }
  return svg;
}

export const NO_PREVIOUS_CLOSE = '전일 종가 없음';

/** The last two published daily closes of a card's fallback series, or null. */
export function closeFallback(history, spec) {
  const series = Array.isArray(history) && spec?.close ? buildCloseSeries(history, spec.close) : [];
  // The previous session itself (a missing close withholds the change instead of spanning two days).
  const last = series.at(-1), prev = sessionPointBack(series, 1, closeSessionMarket(spec.close) || 'US');
  if (!last) return null;
  const [, m, d] = String(last.date).split('-').map(Number);
  // The week beside the day. On 11/7 the four cards read +0.3%~+3.5% (all up) for a week of S&P 500 -2.7%,
  // SOXX -13.1%; the week lived only on 브리핑 and 시장 상태. Five sessions back, the window of the verdict table's 5일 변화.
  const week = sessionPointBack(series, WEEK_SESSIONS, closeSessionMarket(spec.close) || 'US');
  return { trend: series.slice(-20), date: `${m}/${d}`, iso: last.date, closeLabel: spec.closeLabel, value: last.value, changePct: prev?.value ? (last.value / prev.value - 1) * 100 : null,
    weekPct: week?.value ? (last.value / week.value - 1) * 100 : null };
}

const WEEK_SESSIONS = 5;
function closeTrend(doc, trend) {
  if (trend.length < 2) return null;
  const values = trend.map(point => point.value);
  const low = Math.min(...values), high = Math.max(...values);
  const svg = svgNode(doc, 'svg', { viewBox: '0 0 200 40', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  const points = values.map((value, i) => {
    const y = high === low ? 20 : 37 - 34 * (value - low) / (high - low);
    return (200 * i / (values.length - 1)).toFixed(1) + ',' + y.toFixed(1);
  }).join(' ');
  svg.append(svgNode(doc, 'polyline', { points, fill: 'none', stroke: 'currentColor', 'stroke-width': 2, 'vector-effect': 'non-scaling-stroke' }));
  const plot = el(doc, 'span', null, 'home-close-trend');
  const axis = el(doc, 'span', null, 'home-close-axis');
  axis.append(el(doc, 'span', price(high)), el(doc, 'span', price(low)));
  plot.append(svg, axis);
  return plot;
}

function card(doc, root, spec, model, failed) {
  const node = el(doc, 'button', null, 'home-index-card');
  node.type = 'button';
  const close = model ? null : closeFallback(root?._aioHistory, spec);
  // First-users run 4: the tag and click follow the value shown (intraday ETF, or the close's index/SOXX; none while empty).
  const shown = model ? spec.sym : close ? spec.closeChart || spec.sym : spec.sym;
  node.dataset.sym = shown;
  // A stable focus key: the label carries prices that change on every refresh, so focus is restored by the card's slot.
  node.dataset.focusKey = `index-strip:${spec.sym}`;
  node.addEventListener('click', () => root.aioOpenMarketChart?.(shown));
  const head = el(doc, 'div', null, 'home-index-head');
  const name = el(doc, 'span', null, 'home-index-name');
  // A closed session's card prints the index's own close change from the history (the value the sentences name); the
  // ETF's 5-minute bars stay its spark. While the session runs the ETF's quote is the card's, named by its symbol.
  const indexClose = model && !model.open ? closeFallback(root?._aioHistory, spec) : null;
  const sameSession = !!indexClose && indexClose.date === `${model.session.month}/${model.session.day}`;
  const sym = model ? (sameSession ? spec.closeSym || spec.sym : spec.sym) : close ? spec.closeSym || spec.sym : '';
  // The generic '지수' tag folds away on phones so the day's change stays on the name's line.
  name.append(el(doc, 'strong', spec.label), ' ', el(doc, 'span', sym, `home-index-sym${sym === '지수' ? ' is-generic' : ''}`));
  head.append(name);
  if (!model) {
    if (close) {
      // A close the head's session does not have yet (page-close.js headClose: the S&P 500 and Nasdaq 100 are in, the SOX
      // still carried) waits in its own cell: "대기", the older close greyed with its own date, never as the new session's.
      const head0 = headClose(root?._aioHistory);
      const waiting = !!head0?.landed && close.iso < head0.date;
      const dir = waiting ? '' : toneOf(close.changePct);
      // v59.70 (re-review 7): no one-session change (나스닥100 has no 11/2 close) says so, in the intraday card's words.
      head.append(' ', el(doc, 'span', waiting ? '대기' : close.changePct == null ? NO_PREVIOUS_CLOSE : changeText(close.changePct), `home-index-change ${dir}`));
      if (waiting) node.classList.add('is-waiting');
      const box = el(doc, 'div', null, 'home-index-plot is-empty home-index-fallback');
      // v59.55 (owner 11/1, "쓸모없는 텍스트 다 없애"): the card shows the close and its date; the name repeated the card
      // title, and the missing-intraday note (every weekend, four times) stays in the label for screen readers only.
      const trend = closeTrend(doc, close.trend);
      const start = close.trend[0].date.slice(5).replace('-', '/');
      box.append(el(doc, 'strong', price(close.value), 'home-index-last'));
      if (trend) box.append(trend);
      box.append(el(doc, 'span', (trend ? start + ' – ' : '') + close.date + ' 종가'));
      node.append(head, box);
      node.setAttribute('aria-label', `${spec.label}, ${close.date} 종가 ${price(close.value)}, ${waiting ? '대기' : close.changePct == null ? NO_PREVIOUS_CLOSE : changeText(close.changePct)}${close.weekPct != null ? `, 5거래일 ${changeText(close.weekPct)}` : ''}. ${failed ? '장중 그래프는 받지 못했습니다' : '장중 그래프 불러오는 중'}. 누르면 ${shown} 차트로 이동${shown !== spec.closeSym ? '(이 지수를 따르는 ETF)' : ''}`);
      node.title = `누르면 ${shown} 차트${shown !== spec.closeSym ? ', 이 지수를 따르는 ETF' : ''}`;
      return node;
    }
    head.append(' ', el(doc, 'span', failed ? '장중 그래프 없음' : '불러오는 중', 'home-index-change'));
    node.append(head, el(doc, 'div', null, 'home-index-plot is-empty'));
    node.setAttribute('aria-label', `${spec.label} ${spec.sym}, ${failed ? '장중 그래프를 받지 못했습니다' : '불러오는 중'}. 누르면 차트 화면으로 이동`);
    return node;
  }
  const direction = toneOf(sameSession ? indexClose.changePct : model.changePct);
  const changeLabel = sameSession ? (indexClose.changePct == null ? NO_PREVIOUS_CLOSE : changeText(indexClose.changePct))
    : model.change == null ? NO_PREVIOUS_CLOSE : `${signedText(model.change, 2)} (${changeText(model.changePct)})`;
  if (sameSession) node.title = `${spec.closeLabel} ${indexClose.date} 종가 ${price(indexClose.value)}, 장중 흐름은 ${spec.sym} 5분봉`;
  head.append(' ', el(doc, 'span', changeLabel, `home-index-change ${direction}`));
  const plot = el(doc, 'div', null, 'home-index-plot');
  const axis = el(doc, 'div', null, 'home-index-axis');
  // The close belongs to the header instrument. Only ETF prices share the candle scale.
  head.append(el(doc, 'span', price(sameSession ? indexClose.value : model.last), 'home-index-last'));
  if (model.max === model.min) axis.append(el(doc, 'span', price(model.min)));
  else axis.append(el(doc, 'span', price(model.max)), el(doc, 'span', price(model.min)));
  const canvas = el(doc, 'div', null, 'home-index-canvas');
  canvas.append(chartSvg(doc, model));
  plot.append(canvas, axis);
  const times = el(doc, 'div', null, 'home-index-times');
  times.append(el(doc, 'span', clock(OPEN_MINUTE)), el(doc, 'span', clock(model.closeMinute || 960)), el(doc, 'span', spec.sym + ' $'));
  node.append(head, plot, times);
  // The label names the instrument the card prints: the index and its close on the closed session, the ETF while it runs.
  node.setAttribute('aria-label', sameSession
    ? `${spec.closeLabel}, ${indexClose.date} 종가 ${price(indexClose.value)}, 전일 종가 대비 ${changeLabel}. 장중 흐름은 ${spec.sym} 5분봉. 누르면 ${shown} 차트로 이동${shown !== spec.closeSym ? '(이 지수를 따르는 ETF)' : ''}`
    : `${spec.label} ${spec.sym}, ${model.session.month}/${model.session.day} ${model.open ? '진행 중' : model.settled === false ? `뉴욕 ${model.lastAt} 마지막 관측` : '종가'} ${price(model.last)}, 전일 종가 대비 ${changeLabel}. 누르면 차트 화면으로 이동`);
  return node;
}

/** One card (exported for the unit cases: the printed symbol, value and label name one instrument). */
export const indexCard = (doc, root, spec, model, failed = false) => card(doc, root, spec, model, failed);

/** The cards of one strip share one basis. With every card's 5-minute bars from the same session
 *  the strip is that session's ETFs; otherwise every card draws the published index close — a phone run that read SPY
 *  live (-0.36%) beside three index closes (-1.22%) mixed the ETF and the index in one row. */
export function oneStripBasis(models = []) {
  // The year, the day and the phase: an open session and a closed one of the same month and day are not one basis.
  const day = (model) => (model ? `${model.session.year}-${model.session.month}-${model.session.day}|${model.open ? 'open' : 'closed'}` : null);
  const first = day(models[0]);
  return first && models.every((model) => day(model) === first) ? models : models.map(() => null);
}

/** Fetches the four sessions and draws the strip; returns the models (null where a fetch failed). */
function paintPlaceholder(doc, root, host, failed = false) {
  if (host.childElementCount) return;
  markFrame(host, 'home.index-strip');
  const first = closeFallback(root?._aioHistory, INDEX_STRIP[0]);
  host.replaceChildren(frameHead(doc, { title: '지수 하루 흐름', hiddenTitle: true, asOf: first ? `${first.date} 종가` : '불러오는 중', asOfDetail: first ? '장중 5분봉을 받는 동안 발행된 일간 종가를 먼저 보여줍니다' : '' }), el(doc, 'div', null, 'home-index-grid'));
  host.lastChild.append(...INDEX_STRIP.map((spec) => card(doc, root, spec, null, failed)));
}

// SPY first: when no relay answers, the other three are not tried, so one unreachable chart path does not count four
// failures against the shared proxy health (three flip it to error).
function readModels(root) {
  const read = (spec) => Promise.resolve().then(() => fetchYahooChartData(spec.sym, '1d', '5m', undefined, root)).then((payload) => sessionModel(payload)).catch(() => null);
  return read(INDEX_STRIP[0]).then((first) => (first ? Promise.all(INDEX_STRIP.slice(1).map(read)).then((rest) => [first, ...rest]) : INDEX_STRIP.map(() => null)));
}

// The session's path read from these bars (session-path.js) is an input of the opening's lines on 오늘 and 브리핑 and of
// the chat's 흐름 block: kept on the root and announced (input-landed.js) so the painted faces repaint with it.
function storePath(root, models) {
  const read = sessionPathReadOf(models, INDEX_STRIP);
  if (!root || !read || (root._aioSessionPath?.asOf === read.asOf && root._aioSessionPath.said.text === read.said.text)) return;
  root._aioSessionPath = read;
  announceInput(root, '_aioSessionPath');
}

/** The same bars for a screen without the strip (브리핑): one read per root, the stored path when there is one. */
export function loadSessionPath(root) {
  if (!root) return Promise.resolve(null);
  if (root._aioSessionPath) return Promise.resolve(root._aioSessionPath);
  // A read that found no closed session (or no relay) is not asked again for five minutes by every repaint.
  if (!root._aioSessionPathPending && Date.now() - (root._aioSessionPathTried || 0) < REFRESH_MS) return Promise.resolve(null);
  root._aioSessionPathTried = Date.now();
  root._aioSessionPathPending ||= readModels(root).then((models) => { storePath(root, oneStripBasis(models)); return root._aioSessionPath || null; })
    .finally(() => { root._aioSessionPathPending = null; });
  return root._aioSessionPathPending;
}

export async function renderHomeIndexStrip({ documentRef: doc, root }) {
  const host = doc?.getElementById('home-index-strip');
  if (!host) return null;
  // First-users run 4: paint at once (closes if loaded) and again when the history arrives, until 5-minute bars land.
  paintPlaceholder(doc, root, host);
  if (!host._aioHistoryHook && root?.addEventListener) {
    host._aioHistoryHook = true;
    // A history that lands after the 5-minute bars failed repaints the closes as failed, not as loading again.
    root.addEventListener('aio:historyLoaded', () => { if (host.isConnected && host.dataset.models !== 'live') { host.replaceChildren(); paintPlaceholder(doc, root, host, host.dataset.models === 'fallback'); } });
  }
  if (host._aioIndexPending) return host._aioIndexPending;
  // Section frame: the cards name themselves, so the head is a screen-reader title and one as-of chip; the
  // method (5-minute bars, the dashed previous close, delayed quotes) is the chip's hover.
  const head = (asOf, detail = '') => frameHead(doc, { title: '지수 하루 흐름', hiddenTitle: true, asOf, asOfDetail: detail });
  host._aioIndexPending = readModels(root)
    .then((read) => {
      const models = oneStripBasis(read);
      storePath(root, models);
      const basis = models.find(Boolean);
      const when = basis ? `${basis.session.month}/${basis.session.day}(${WEEKDAY_KO[basis.session.weekday] || ''})` : '';
      const fallback = basis ? null : closeFallback(root?._aioHistory, INDEX_STRIP[0]);
      const chip = basis ? (basis.open ? `${when} 진행 중` : basis.settled === false ? `${when} 뉴욕 ${basis.lastAt}까지` : `${when} 마감`) : fallback ? `${fallback.date} 종가` : '장중 그래프 없음';
      const gaps = models.filter((model) => model?.missing > 0).length;
      const detail = basis ? `뉴욕 정규장 5분봉, 점선은 전일 종가, 시세는 지연될 수 있음${gaps ? ', 시세 제공처가 값 없이 보낸 5분봉 구간은 비워 둠' : ''}${basis.open ? ', 장중에는 5분마다 다시 읽음' : ''}` : '발행된 최근 종가 흐름과 전일 대비 변화입니다. 각 그래프 오른쪽은 해당 기간의 최고·최저 종가입니다.';
      const grid = el(doc, 'div', null, 'home-index-grid');
      grid.append(...INDEX_STRIP.map((spec, i) => card(doc, root, spec, models[i], !models[i])));
      const legend = basis ? [el(doc, 'div', '뉴욕 시간 · ETF 5분봉' + (models.some((m) => m.previousClose != null) ? ' · 점선은 전일 종가' : ''), 'home-index-key')] : [];
      host.replaceChildren(head(chip, detail), ...legend, grid);
      host.dataset.session = basis ? `${basis.session.month}/${basis.session.day}` : '';
      host.dataset.models = basis ? 'live' : 'fallback';
      clearTimeout(host._aioIndexTimer);
      if (read.some((model) => model?.open)) { // a card that missed an open session is retried with the others
        host._aioIndexTimer = setTimeout(() => {
          if (host.isConnected && doc.getElementById('page-home')?.classList.contains('active') && doc.visibilityState !== 'hidden') renderHomeIndexStrip({ documentRef: doc, root });
        }, REFRESH_MS);
      }
      return models;
    })
    .finally(() => { host._aioIndexPending = null; });
  return host._aioIndexPending;
}
