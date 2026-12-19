// 종목 차트 — candles with the evidence drawn on the price (Lightweight Charts, Apache-2.0,
// already loaded by the shell) and an evidence panel with a setup state. No composite grade.
import { TEMPLATE_LABEL, analyzeChart, benchmarkFieldFor, chartReading } from '../../domain/technical/chart-analysis.js';
import { buildCloseSeries } from '../../domain/briefing/market-read.js';
import { maOrder, MA_ORDER_WORD } from '../../domain/technical/ma-order.js';
import { readMarketRegime } from '../../data/selectors/interpretation.js';
import { emptyState } from './empty-state.js';
import { buildChartScenarios, buildVolumeByPrice } from '../../domain/technical/chart-scenarios.js';
import { formatScreenerPrice } from '../../domain/instruments/listing-market.js';
import { priceUnitOf } from '../../domain/instruments/market-instruments.js';
import { normalizeTickerInput } from '../../domain/instruments/ticker-symbol.js';
import { el } from './dom.js';
import { requestChart, takeChartRequest } from './chart-request.js';
import { askRow } from './ask-row.js';
import { CHART_NOTES } from '../../domain/knowledge/theme-research-links.js';
import { attachChartDrawings } from './stock-chart-drawings.js';
import { attachChartCompare } from './stock-chart-compare.js';
import { attachChartLayers, clearChartLayers, recentLogicalRange, volumePoints } from './stock-chart-layers.js';
import { clearChartControls, installChartControls } from './stock-chart-controls.js';
import { markFold } from './indicator-face.js';
import { renderTrendStrip } from './stock-chart-mtf.js';
import { buildChartLayers } from '../../domain/technical/chart-layers.js';
import { strategySection } from './stock-chart-strategies.js';
import { chartReadCards, chartStructureRows } from '../../domain/technical/chart-read.js';
import { navigateKnowledgeRoute } from '../navigation/knowledge-route-state.js';
import { rsiWilder, smaLast } from '../../domain/technical/definitions.js';
import { chartSubjectOf, subjectReads } from '../../domain/technical/chart-subject.js';
import { signedText, changeText } from '../../domain/shared/number.js';
import { setupOf } from '../../domain/technical/setup-board.js';
import { bufferedTrend } from '../../domain/technical/bands.js';
import { withTopicParticle } from '../../domain/content/korean-particle.js';
// The trend checks (trend-template.js) by plain names for the fallback's check rows; the inequality labels stay the
// chart's evidence panel's.
const TREND_CHECK_NAMES = Object.freeze({
  aboveLongLines: '종가가 150·200일선 위', line150Over200: '150일선이 200일선 위', line200Rising: '200일선이 한 달 넘게 오름',
  line50OverLong: '50일선이 150·200일선 위', above50: '종가가 50일선 위', offLow: '52주 저점에서 충분히 올라옴',
  nearHigh: '52주 고점 가까이', relativeStrength: '6개월 수익률이 지수보다 높음'
});
import { SETUP_BOARD_WORDS } from '../../domain/content/setup-board-words.js';
import { whyRows } from '../../domain/market/day/why-rows.js';
import { EARNINGS_CALENDAR, EVENT_BRIEFS, MARKET_DAY } from '../../data/artifact-registry.js';
import { shortDate } from '../../domain/content/date-labels.js';

/**
 * The stock's own event of the session its last bar closes (오늘's 왜 rows, the session's close-to-close move only):
 * "12/2 소식: 엔비디아 의회 청문회·AI 칩 규제·조사, 그날 -3.2%". '' for another session or without one.
 */
export function sessionEventLine(root, sym, asOf) {
  const day = root?.[MARKET_DAY.key] || null;
  if (!day || !asOf || day.sessions?.us !== asOf) return '';
  const want = String(sym || '').toUpperCase();
  const row = whyRows(day, { limit: 500, briefs: root[EVENT_BRIEFS.key] || null, calendar: root[EARNINGS_CALENDAR.key] || null })
    .find((item) => String(item.sym || '').toUpperCase() === want && !item.basis && item.what?.text);
  if (!row) return '';
  // A reported cause or the group's move is the session's reason itself (move-reason.js), not one of its news items.
  if (row.reason?.kind === 'group' || row.reason?.kind === 'own') return `${shortDate(asOf)} ${row.what.text}${Number.isFinite(row.change) ? `, 그날 ${signedText(row.change, 1)}%` : ''}.`;
  return `${shortDate(asOf)} 소식: ${row.what.text}${Number.isFinite(row.change) ? `, 그날 ${signedText(row.change, 1)}%` : ''}${row.moreText ? `, ${row.moreText}` : ''}.`;
}
// The bar helpers live in chart-bars.js so boot-time readers (AI visuals, compatibility globals) can import
// them without pulling the chart module into the boot set; re-exported here for existing importers.
import { barsFromYahoo, completedBars } from '../../data/chart-bars.js';
import { completedPeriodBars } from '../../data/chart-period-bars.js';
import { requestDailyChartPayload, completedDailyBars } from '../../data/daily-chart-bars.js';
import { completedSettledBars } from '../../data/settled-daily-bars.js';
export { barsFromYahoo, completedBars };
import { createTrendChart } from './trend-chart.js';
import { readRowNumber } from '../../data/contracts/screener.js';
const FALLBACK_FIELDS = Object.freeze([['pctSma50', '50일선 대비'], ['pctSma200', '200일선 대비'], ['ret1m', '1개월'], ['ret3m', '3개월']]);
/** The fallback's second line from the trend checks (relativeStrength, above50); '' when neither was judged. */
export function fallbackNextLine(checks = []) {
  const ok = (id) => checks.find((check) => check.id === id)?.ok ?? null;
  const rs = ok('relativeStrength'), above50 = ok('above50');
  const why = rs === true ? '6개월 성적이 지수보다 강해 추세를 받치는 쪽이고' : rs === false ? '6개월 성적이 지수보다 약해 추세를 누르는 쪽이고' : '';
  if (why && above50 != null) return why + (above50 ? ', 50일선을 지키는지가 다음에 볼 것입니다.' : ', 50일선을 되찾는지가 다음에 볼 것입니다.');
  const next = above50 === true ? '50일선 위에서 추세가 힘을 받는 구간이기 때문에 다음에는 이 선을 지키는지 봅니다' : above50 === false ? '50일선 아래에 있는 점이 부담이기 때문에 다음에는 이 선을 회복하는지 봅니다' : '';
  return next ? `${next}.` : '';
}

// The published screener row for a symbol whose quote did not arrive: dated close, 50/200-day position, 1/3-month
// returns and the setup verdict. null when the row is not in the universe or carries none of those.
function screenerFallback(doc, root, sym, held, retry = null) {
  let rows = [];
  try { rows = typeof root?._aioGetCanonicalScreenerRows === 'function' ? root._aioGetCanonicalScreenerRows() || [] : []; } catch (_) { rows = []; }
  const extra = root?._aioOnDemandSymbol?.(sym);
  const found = rows.find((item) => String(item?.sym || '').toUpperCase() === sym)
    || (extra?.row?.sym === sym ? extra.row : null);
  if (!found) return null;
  const md = (date) => date ? `${Number(date.slice(5, 7))}/${Number(date.slice(8, 10))}` : null;
  const cells = [held ? ['마지막 종가', `${formatScreenerPrice(held.value, priceUnitOf(sym, held.currency || 'USD'))} (${md(held.date)})`] : null];
  for (const [key, label] of FALLBACK_FIELDS) {
    const value = readRowNumber(found, key);
    if (value != null) cells.push([label, `${signedText(value, 1)}%`]);
  }
  if (!cells.some((cell) => cell && cell[0] !== '마지막 종가')) return null;
  const box = el(doc, 'div', null, 'stock-chart-fallback');
  const basis = md(found.factorSessionDate || held?.date || null);
  const setup = setupOf(found);
  // The view's head is one conclusion (DESIGN §6.1-1): the long-line side and the trend word it adds up to, then the
  // trend checks met — the indicators below are its reasons, each check a row, never a comma chain.
  const s200 = readRowNumber(found, 'pctSma200');
  const trend = s200 == null ? null : bufferedTrend(found);
  const total = setup?.checks?.length || 0;
  const checks = setup?.state || setup?.checks?.some((check) => check.ok != null) ? setup.checks : [];
  // The count in words (the rows below are the conditions), so the head keeps one figure.
  const metWord = !total ? '' : setup.met === 0 ? '하나도 갖추지 못했습니다' : setup.met === 1 ? '하나만 갖췄습니다' : setup.met === total ? '모두 갖췄습니다'
    : setup.met * 2 < total ? '절반도 갖추지 못했습니다' : setup.met * 2 === total ? '절반을 갖췄습니다' : '절반 넘게 갖췄습니다';
  // The head sentence is the position (HEAD_MAX_CHARS); the close it is read on and the checks met are the sentence after it.
  const metText = setup?.unknown ? '자료가 부족해 상승 추세 판정을 보류합니다'
    : metWord && checks.length ? `${SETUP_BOARD_WORDS.templateLabel}(오르는 종목이 갖춘 가격 조건)은 ${metWord}` : '';
  const second = [basis ? `${basis} 종가 기준` : '', metText].filter(Boolean).join(', ');
  // The head names the company in Korean (the registry's name, else the ticker): "엔비디아는", not "NVDA는".
  const nameKo = root?.AIO_TICKER_NAME_REGISTRY?.entries?.[sym]?.kr || sym;
  const headText = s200 != null
    ? `${withTopicParticle(nameKo)} 200일선(장기 평균선) ${s200 < 0 ? '아래' : '위'}${trend?.label ? `라 ${trend.label}입니다` : '에 있습니다'}.${second ? ` ${second}${metText ? '' : '입니다'}.` : ''}`
    : `${sym}${basis ? ` ${basis} 종가` : ''} 기준 위치입니다.${metText ? ` ${metText}.` : ''}`;
  const head = el(doc, 'p', headText, 'stock-chart-fallback__head');
  head.dataset.headline = '';
  box.append(head);
  // Why and what next, from the same checks: the six-month return against the index backs or presses the trend, and the
  // 50-day line is the next level to hold or win back (no figure; the cells below carry them).
  const said = setup?.unknown ? '' : fallbackNextLine(checks);
  if (said) box.append(el(doc, 'p', said, 'stock-chart-fallback__next'));
  const event = sessionEventLine(root, sym, String(found.factorSessionDate || '').slice(0, 10));
  if (event) box.append(el(doc, 'p', event, 'stock-chart-fallback__event'));
  const unmet = checks.filter((item) => item.ok === false);
  if (unmet.length) {
    // The unmet checks as rows: what keeps the stock out of an uptrend (the head says how many it has).
    const table = el(doc, 'dl', null, 'stock-chart-fallback__checks');
    for (const check of unmet) {
      const row = el(doc, 'div', null, check.ok === true ? 'is-met' : check.ok === false ? 'is-unmet' : 'is-unknown');
      row.append(el(doc, 'dt', TREND_CHECK_NAMES[check.id] || check.label), el(doc, 'dd', check.ok === true ? '충족' : check.ok === false ? '미충족' : '값 없음'));
      table.append(row);
    }
    box.append(table);
  }
  const list = el(doc, 'dl', null, 'stock-chart-fallback__cells');
  for (const [label, value] of cells.filter(Boolean)) { const cell = el(doc, 'div'); cell.append(el(doc, 'dt', label), el(doc, 'dd', value)); list.append(cell); }
  box.append(list);
  if (!retry) {
    box.prepend(el(doc, 'p', `일봉 수신 중 · ${basis ? basis + ' ' : ''}종가 기준`, 'stock-chart-fallback__note'));
    return box;
  }
  const foot = el(doc, 'p', null, 'stock-chart-fallback__foot');
  const again = el(doc, 'button', '일봉 차트 다시 불러오기', 'aio-btn-table');
  again.type = 'button';
  again.addEventListener('click', retry.onClick);
  const overview = el(doc, 'a', '종목 개요', 'stock-chart-fallback__link');
  overview.href = `#ticker?sym=${encodeURIComponent(sym)}`;
  // The basis in one quiet label (the face says which close it reads, not what failed); why the candles are missing is
  // the retry button's hover.
  again.title = '시세 응답이 없어 일봉 대신 발행된 스크리너 값을 보여 줍니다';
  foot.append(el(doc, 'span', `스크리너 종가 기준${basis ? `(${basis})` : ''}`, 'stock-chart-fallback__note'), again, overview);
  box.append(foot);
  return box;
}

// The indexes and index funds whose daily closes history.json keeps: the slot's fallback line when no quote arrives.
// A fund maps to its index's closes, so the line is named for the index (its level, not the fund's price).
const CLOSE_FIELD = Object.freeze({ SPY: 'spx', '^GSPC': 'spx', QQQ: 'ndx', '^NDX': 'ndx', DIA: 'dow', IWM: 'rut', SOXX: 'soxx', TLT: 'tlt', RSP: 'rsp', XLP: 'xlp', XLU: 'xlu', XLV: 'xlv', '^KS11': 'kospi', '^KQ11': 'kosdaq' });
const CLOSE_NAME = Object.freeze({ spx: 'S&P 500 지수', ndx: '나스닥 100 지수', dow: '다우 지수', rut: '러셀 2000 지수', kospi: '코스피', kosdaq: '코스닥' });

// One RSI definition (definitions.rsiWilder); the name stays for existing importers.
export const wilderRsi = rsiWilder;
// The cards' values and verdict words are the domain reading (src/domain/technical/chart-read.js); this only lays them out.
function chartReadCardsView(doc, analysis, currency) {
  const cards = chartReadCards(analysis, { currency }).map((model) => {
    const box = el(doc, 'div', null, 'sx-card v2-chart-read');
    box.append(el(doc, 'span', model.name, 'v2-chart-read__name'), el(doc, 'b', model.value, 'v2-chart-read__value'), el(doc, 'span', model.detail, 'v2-chart-read__detail'), el(doc, 'span', model.ref, 'v2-chart-read__ref'));
    if (model.title) box.title = model.title;
    return box;
  });
  if (!cards.length) return null;
  const row = el(doc, 'div', null, 'v2-chart-reads');
  row.append(...cards);
  return row;
}

const STATE_TONE = Object.freeze({ breakout: 'favorable', setup: 'favorable', extended: 'neutral', none: 'neutral', failed: 'burden', downtrend: 'burden' });

// The chart library is loaded on demand by the shell (window._aioEnsureChartLibrary). The first visit to 차트
// could read window.LightweightCharts before that load finished and print the failure text. Wait for it here, bounded,
// and report the failure only after the wait itself fails.
export async function ensureChartLibrary(root, timeoutMs = 8000) {
  if (root?.LightweightCharts?.createChart) return root.LightweightCharts;
  if (typeof root?._aioEnsureChartLibrary !== 'function') return null;
  let timer = null;
  const timeout = new Promise((resolve) => { timer = setTimeout(() => resolve(null), timeoutMs); });
  await Promise.race([Promise.resolve().then(() => root._aioEnsureChartLibrary('lwc')).catch(() => null), timeout]);
  clearTimeout(timer);
  return root.LightweightCharts?.createChart ? root.LightweightCharts : null;
}

// The unit every price on the chart is written in: the instrument table's own (pt, %, 원), won for a KRX listing, else
// the provider's currency. The provider says USD for ^GSPC, ^TNX and KRW=X, which printed '$' on an index, rate or pair.
export const chartUnit = (sym, payload) => priceUnitOf(sym, payload?.meta?.currency || null);

function cssVar(root, name, fallback) {
  try { return root.getComputedStyle(root.document.body).getPropertyValue(name).trim() || fallback; } catch (_) { return fallback; }
}
// v59.69 (visual audit): the volume bars are the candle colours at 35%, so the theme's candles and volume never drift apart.
function withAlpha(color, alpha) {
  const hex = /^#([0-9a-f]{6})$/i.exec(color);
  if (hex) return `#${hex[1]}${Math.round(alpha * 255).toString(16).padStart(2, '0')}`;
  const rgb = /^rgba?\(([^)]+)\)$/i.exec(color);
  if (rgb) { const [r, g, b] = rgb[1].split(',').map((part) => part.trim()); return `rgba(${r}, ${g}, ${b}, ${alpha})`; }
  return color;
}

// A Korean listing's axis read "400000.00" and the phone's last date tick read "9일" with no month.
// Won prices are whole numbers with separators; a day tick carries its month (M/D).
function chartLocalization(kr) {
  return {
    locale: 'ko-KR',
    priceFormatter: (price) => (kr ? Math.round(price).toLocaleString('ko-KR') : Number(price).toFixed(2))
  };
}
function dayTickFormatter(time, type) {
  if (type !== 2) return null; // year, month and intraday ticks keep the library's labels
  const parts = typeof time === 'string' ? time.split('-').map(Number).slice(1) : typeof time === 'object' && time ? [time.month, time.day]
    : (() => { const d = new Date(Number(time) * 1000); return [d.getUTCMonth() + 1, d.getUTCDate()]; })();
  return parts.every(Number.isFinite) ? `${parts[0]}/${parts[1]}` : null;
}
// v58.75 (persona review): RS line points rebased to 100 at the first comparable session, and the one-year-high sessions of
// the last 130 bars (the range the chart opens on). Fewer than 60 comparable sessions draws nothing.
const RS_LINE_COLOR = '#5b5bd6';
export function rsLineSeries(analysis) {
  const line = Array.isArray(analysis?.rsLine) ? analysis.rsLine : [];
  const base = line.find((value) => value != null && value > 0);
  if (!base || line.filter((value) => value != null).length < 60) return null;
  const points = analysis.bars.map((bar, i) => line[i] == null ? null : { time: bar.time, value: line[i] / base * 100 }).filter(Boolean);
  // A run of consecutive new highs is one dot (its first day) plus the latest bar when it is still a new high, so a steady
  // climb does not bury the line under dots.
  const from = analysis.bars.length - 130;
  const set = new Set(analysis.rsNewHighs || []);
  const last = analysis.bars.length - 1;
  const highs = [...set].filter((i) => i >= from && (!set.has(i - 1) || i === last)).map((i) => analysis.bars[i].time);
  return { points, highs };
}
// One price axis for every candle chart. The axis ticks run the whole pane height (the volume overlay included), and the
// library draws a tick at the pane's bottom edge half outside it ('120.00' cut on NVDA, '660.00' on the SPY card;
// chart-scale 2026-11-19); entireTextOnly keeps only ticks whose whole label fits.
export const PRICE_SCALE = (grid) => ({ borderColor: grid, entireTextOnly: true, scaleMargins: { top: 0.08, bottom: 0.24 } });
export function drawChart(root, host, analysis, previous, kr = false) {
  const LWC = root.LightweightCharts;
  if (previous?.chart) { try { previous.layers?.dispose?.(); } catch (_) {} try { previous.chart.remove(); } catch (_) {} }
  host.replaceChildren();
  if (!LWC?.createChart) { host.append(el(root.document, 'div', '차트 라이브러리를 불러오지 못했습니다.', 'briefing-empty')); return null; }
  const text = cssVar(root, '--text-secondary', '#544f46');
  const grid = cssVar(root, '--border-subtle', '#e8e2d9');
  const up = cssVar(root, '--candle-up', '#dc3e42');
  const down = cssVar(root, '--candle-down', '#2870bd');
  const chart = LWC.createChart(host, {
    autoSize: true,
    layout: { background: { color: 'transparent' }, textColor: text, fontFamily: 'inherit', fontSize: 12 },
    grid: { vertLines: { color: grid }, horzLines: { color: grid } },
    rightPriceScale: PRICE_SCALE(grid),
    timeScale: { borderColor: grid, rightOffset: 4, barSpacing: 7, minBarSpacing: 3, lockVisibleTimeRangeOnResize: true, tickMarkFormatter: dayTickFormatter },
    crosshair: { mode: 0 },
    localization: chartLocalization(kr)
  });
  const candles = chart.addCandlestickSeries({ upColor: up, downColor: down, borderUpColor: up, borderDownColor: down, wickUpColor: up, wickDownColor: down });
  candles.setData(analysis.bars.map(({ time, open, high, low, close }) => ({ time, open, high, low, close })));
  const volume = chart.addHistogramSeries({ priceScaleId: 'volume', priceFormat: { type: 'volume' }, lastValueVisible: false, priceLineVisible: false });
  chart.priceScale('volume').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
  const upVol = withAlpha(up, 0.35), downVol = withAlpha(down, 0.35);
  volume.setData(volumePoints(analysis.bars, upVol, downVol));
  const showRecent = () => chart.timeScale().setVisibleLogicalRange(recentLogicalRange(analysis.bars.length, 130));
  showRecent();
  (root.requestAnimationFrame || setTimeout)(showRecent); // autoSize lays out after the first frame
  const palette = layerPalette(root, { up, down, text, grid });
  const self = { chart, candles, volume, palette, host, setLevels: () => {}, applyTheme: (next) => {
    chart.applyOptions({ layout: { textColor: next.text }, grid: { vertLines: { color: next.grid }, horzLines: { color: next.grid } }, rightPriceScale: { borderColor: next.grid }, timeScale: { borderColor: next.grid } });
    candles.applyOptions({ upColor: next.up, downColor: next.down, borderUpColor: next.up, borderDownColor: next.down, wickUpColor: next.up, wickDownColor: next.down });
    Object.assign(palette, layerPalette(root, next));
    const upV = withAlpha(next.up, 0.35), downV = withAlpha(next.down, 0.35);
    volume.setData(volumePoints(analysis.bars, upV, downV));
    self.layers?.render?.(); // the layer colours follow the theme tokens too
  } };
  return self;
}

// v59.69 (visual audit): the legend's own tokens (the 21-day line was the falling-candle blue); v59.74 adds the layer colours.
function layerPalette(root, { up, down, text, grid }) {
  return {
    up, down, text, grid,
    muted: '#978365',
    // The four averages' tokens (chart-quality.css --chart-ma-*: lightness steps short to long, contrast
    // stated there); verdict marks (trend bands, signals, divergences) take the verdict tones, never the candle colours.
    ma5: cssVar(root, '--chart-ma-5', '#0d9b8a'),
    ma20: cssVar(root, '--chart-ma-20', '#107d98'),
    ma50: cssVar(root, '--chart-ma-50', '#6550b9'),
    ma200: cssVar(root, '--chart-ma-200', '#3b352b'),
    favorable: cssVar(root, '--chart-verdict-favorable', '#218358'),
    burden: cssVar(root, '--chart-verdict-burden', '#ab6400'),
    sma50: cssVar(root, '--brown-11', '#815e46'),
    ema8: cssVar(root, '--pink-11', '#c2298a'),
    ema21x: cssVar(root, '--indigo-11', '#3a5bc7'),
    zone: LEVEL_LINE_COLOR,
    rs: RS_LINE_COLOR,
    rsi: cssVar(root, '--violet-11', '#6550b9'),
    macd: cssVar(root, '--blue-11', '#0d74ce'),
    signal: cssVar(root, '--orange-11', '#cc4e00'),
    band: cssVar(root, '--cyan-11', '#107d98'),
    squeeze: cssVar(root, '--amber-9', '#ffc53d'),
    fib: cssVar(root, '--yellow-11', '#9e6c00')
  };
}

// The teaching sections (stock-chart-coach.js) load once with the first daily chart, not at boot; a failed load
// retries on the next chart.
const LEVEL_LINE_COLOR = '#978365';
let chartToolsPromise = null;
function loadChartTools() {
  if (!chartToolsPromise) chartToolsPromise = import('./stock-chart-coach.js').catch(() => { chartToolsPromise = null; return null; });
  return chartToolsPromise;
}

// 2026-10-14 audit #6: with no bars there is nothing for the legend (8일 EMA …) or the setup chip to describe. The
// empty canvas column and those two hide, and the empty-state card spans the whole width; data restores them.
function setChartEmpty(doc, empty) {
  const section = doc.getElementById('stock-chart-section');
  const layout = section?.querySelector('.stock-chart-layout');
  const canvasColumn = doc.getElementById('stock-chart-canvas')?.parentElement;
  if (layout) layout.style.gridTemplateColumns = empty ? 'minmax(0, 1fr)' : '';
  if (canvasColumn && canvasColumn !== layout) canvasColumn.style.display = empty ? 'none' : '';
  const legend = section?.querySelector('.stock-chart-legend');
  if (legend) legend.style.display = empty ? 'none' : '';
  const badge = doc.getElementById('stock-chart-state');
  if (badge) badge.style.display = empty ? 'none' : '';
  section?.toggleAttribute?.('data-chart-empty', empty);
}

// The bars of one interval for the multi-timeframe strip (the same transforms the chart applies).
async function loadIntervalBars(root, sym, id) {
  const spec = intervalSpec(id);
  const payload = await Promise.resolve().then(() => root._aioFetchYahooChartData?.(sym, spec.range, spec.interval)).catch(() => null);
  if (!payload) return [];
  return spec.id === '1d' ? completedSettledBars(root, sym, payload).bars : completedPeriodBars(intervalBars(payload, spec), payload, spec.id);
}
// The weekly · daily · hourly trend chips under the reading (stock-chart-mtf.js): a state per period, each opening it.
function mountTrendStrip(doc, root, sym, active, bars) {
  const ticket = root.__aioStockChartTicket;
  return renderTrendStrip({ doc, host: doc.getElementById('stock-chart-mtf'), sym, active, bars, load: (id) => loadIntervalBars(root, sym, id),
    onOpen: (id) => renderStockChart({ documentRef: doc, root, symbol: sym, interval: id }), isCurrent: () => ticket === root.__aioStockChartTicket });
}

export async function renderStockChart({ documentRef: doc, root, symbol, interval = null }) {
  const host = doc.getElementById('stock-chart-canvas');
  const panel = doc.getElementById('stock-chart-evidence');
  const readHost = doc.getElementById('stock-chart-read');
  if (!host || !panel || !readHost) return null;
  const sym = String(symbol || '').trim().toUpperCase();
  if (!sym) return null;
  const set = (id, value) => { const node = doc.getElementById(id); if (node) node.textContent = value; return node; };
  const spec = intervalSpec(interval || root.__aioStockChartInterval || '1d');
  const changed = root.__aioStockChartDrawnSymbol !== sym || root.__aioStockChartInterval !== spec.id;
  if (changed || !root.__aioStockChartInstance) {
    setChartEmpty(doc, true);
    set('stock-chart-state', '');
  }
  root.__aioStockChartInterval = spec.id;
  set('stock-chart-title', `${sym} ${spec.label}봉`);
  renderIntervalButtons(doc, root, sym, spec.id);
  doc.getElementById('stock-chart-mtf')?.setAttribute('hidden', ''); // Shown again with the new chart's chips
  // The control rows and reads belong to the chart drawn now; each owner rebuilds its own once the bars are drawn.
  installChartControls(doc);
  clearChartControls(doc);
  clearChartLayers(doc);
  // The slot lives on 기술적 분석; a company's own screen is one step away, an index, rate, currency, commodity or coin has none.
  const subject = chartSubjectOf(sym);
  const title = doc.getElementById('stock-chart-title');
  doc.getElementById('stock-chart-context')?.remove();
  if (title && subjectReads(subject).setup) {
    const toStock = el(doc, 'button', `${sym} 종목 개요`, 'aio-btn-table stock-chart-context');
    toStock.id = 'stock-chart-context';
    toStock.type = 'button';
    toStock.addEventListener('click', () => root.showTicker?.(sym));
    title.insertAdjacentElement('afterend', toStock);
  }
  if (spec.id !== '1d') return renderIntervalChart({ doc, root, sym, spec, ticket: (root.__aioStockChartTicket = (root.__aioStockChartTicket || 0) + 1) });
  set('stock-chart-status', '불러오는 중…');
  // The reading waits on the bars: its place above the chart says so until they arrive, and the evidence under it is emptied.
  readHost.replaceChildren(emptyState(doc, { title: `${sym} 일봉을 불러오는 중입니다`, compact: true }));
  panel.replaceChildren();
  let preview = (changed || !root.__aioStockChartInstance) && screenerFallback(doc, root, sym, null);
  if (preview) readHost.replaceChildren(preview);
  // A slower earlier request must not overwrite the symbol the user asked for last.
  const ticket = (root.__aioStockChartTicket = (root.__aioStockChartTicket || 0) + 1);
  root.__aioStockChartAnalysis = null;
  const pending = requestDailyChartPayload(root, sym);
  let waiting = true;
  if (!preview && /^[A-Z][A-Z0-9.-]{0,9}$/.test(sym)) {
    const update = () => {
      if (!waiting || preview || ticket !== root.__aioStockChartTicket) return;
      preview = screenerFallback(doc, root, sym, null);
      if (preview) readHost.replaceChildren(preview);
    };
    const refresh = (event) => { if (event.detail?.symbol === sym) update(); };
    doc.addEventListener?.('aio:onDemandSymbol', refresh);
    const cleanup = () => doc.removeEventListener?.('aio:onDemandSymbol', refresh);
    Promise.resolve(root._aioRequestOnDemandSymbol?.(sym)).then(update, () => {}).finally(cleanup);
  }
  const library = ensureChartLibrary(root);
  let slowTimer = null;
  const slow = new Promise((resolve) => { slowTimer = setTimeout(() => resolve('__slow__'), 4000); });
  const first = await Promise.race([pending, slow]);
  clearTimeout(slowTimer);
  if (ticket !== root.__aioStockChartTicket) return null;
  if (first === '__slow__' && preview) set('stock-chart-status', '일봉 수신 지연');
  if (first === '__slow__' && !preview) {
    set('stock-chart-status', `${sym} 시세 응답이 늦어 계속 시도 중입니다`);
    if (!root.__aioStockChartInstance || changed) setChartEmpty(doc, true);
    readHost.replaceChildren(emptyState(doc, { title: `${sym} 시세를 아직 받아오지 못했습니다`, reason: '시세 제공처나 AIO 시세 서버 응답이 늦어지고 있습니다.', next: '응답이 오면 차트가 나타납니다.', action: { label: '다시 시도', onClick: () => renderStockChart({ documentRef: doc, root, symbol: sym }) } }));
  }
  let payload = await pending;
  waiting = false;
  if (ticket !== root.__aioStockChartTicket) return null;
  let bars, droppedLive;
  // v59.74 (owner 2026-11-07, no stock left out): a Korean listing Yahoo returns short or empty falls back to the Naver
  // daily series before the chart gives up (src/data/daily-chart-bars.js, the same bars the AI's technical block reads).
  ({ bars, droppedLive, payload } = await completedDailyBars(root, sym, payload));
  if (ticket !== root.__aioStockChartTicket) return null;
  const kr = /\.(KS|KQ)$/.test(sym);
  const benchmarkField = benchmarkFieldFor(sym);
  const benchmark = benchmarkField ? buildCloseSeries(root._aioHistory || [], benchmarkField) : [];
  const analysis = analyzeChart(bars, { benchmark, benchmarkLabel: kr ? (/\.KQ$/.test(sym) ? 'KOSDAQ' : 'KOSPI') : 'S&P 500', subject });
  if (!analysis.available) {
    set('stock-chart-status', '');
    // Say which failure it is — no connection, an unknown ticker, or too little history.
    const retry = { label: '다시 시도', onClick: () => renderStockChart({ documentRef: doc, root, symbol: sym }) };
    // v58.80 (first-users run-4): the failure also says the last close the app already holds (the 요약 header's value).
    let held = null;
    try { held = payload == null ? root?._aioLastPublishedClose?.(sym) || null : null; } catch (_) { held = null; }
    const heldText = held ? `앱에 있는 마지막 종가는 ${Number(held.date.slice(5, 7))}/${Number(held.date.slice(8, 10))} ${formatScreenerPrice(held.value, priceUnitOf(sym, held.currency || 'USD'))}입니다(요약 탭과 같은 값). ` : '';
    // v59.70 (coverage audit S14): the failure states what is missing; the retry button is the next step, not a sentence.
    const state = payload == null
      // With the quote server down the slot was empty while the index cards draw the published closes; an
      // index fund points at them.
      ? emptyState(doc, { title: `${sym} 시세를 받아오지 못했습니다`, reason: '시세 제공처나 AIO 시세 서버가 응답하지 않았습니다.', next: `${heldText}${subject === 'index' ? '발행된 종가로 그린 지수 카드는 시장 지수 보기에 있습니다.' : ''}`.trim(), action: retry })
      : bars.length === 0
        ? emptyState(doc, { title: `${sym}의 일봉이 없습니다`, reason: '시세 제공처에 이 코드의 일봉 기록이 없습니다. 한국 종목은 6자리 코드(예: 005930)로 찾습니다.' })
        : emptyState(doc, { title: `${sym}의 일봉이 ${bars.length}개뿐입니다`, reason: '추세·셋업 분석에는 최소 60거래일이 필요합니다.', next: '상장 직후 종목은 기록이 쌓인 뒤 분석됩니다.' });
    // A short history still gets its chart and the base tier (moving averages that fit, volume,
    // volume profile, trend areas); only the setup analysis waits for 60 sessions.
    if (bars.length >= 2) {
      await library;
      if (ticket !== root.__aioStockChartTicket) return null;
      setChartEmpty(doc, false);
      const badge = doc.getElementById('stock-chart-state');
      if (badge) { badge.textContent = `${bars.length}거래일`; badge.className = 'regime-state is-neutral'; }
      root.__aioStockChartInstance = drawChart(root, host, { bars }, root.__aioStockChartInstance, kr);
      root.__aioStockChartDrawnSymbol = sym;
      attachChartLayers({ doc, root, instance: root.__aioStockChartInstance, layers: buildChartLayers(bars), price: (value) => formatScreenerPrice(value, chartUnit(sym, payload)) });
      mountTrendStrip(doc, root, sym, '1d', bars);
      set('stock-chart-status', `${bars.at(-1).time} 종가 ${formatScreenerPrice(bars.at(-1).close, chartUnit(sym, payload))}`);
      readHost.replaceChildren(state);
      doc.getElementById('stock-chart-section')?.setAttribute('data-symbol', sym);
      return null;
    }
    readHost.replaceChildren(state);
    host.replaceChildren();
    const staleBadge = doc.getElementById('stock-chart-state');
    if (staleBadge) { staleBadge.textContent = ''; staleBadge.className = 'regime-state is-unknown'; }
    if (root.__aioStockChartInstance?.chart) { try { root.__aioStockChartInstance.layers?.dispose?.(); } catch (_) {} try { root.__aioStockChartInstance.chart.remove(); } catch (_) {} }
    root.__aioStockChartInstance = null;
    // 2026-12-02 (DESIGN §4): with no quote, an index or index fund the app keeps daily closes for (history.json) still
    // draws its dated close line in the slot, so the block is never a lone retry button.
    const closes = payload == null && CLOSE_FIELD[sym] ? buildCloseSeries(root._aioHistory || [], CLOSE_FIELD[sym]).slice(-252) : [];
    if (closes.length >= 20) {
      const last = closes.at(-1); const day = `${Number(last.date.slice(5, 7))}/${Number(last.date.slice(8, 10))}`;
      const name = CLOSE_NAME[CLOSE_FIELD[sym]] || sym;
      set('stock-chart-status', `${name} ${day} 종가 기록`);
      host.replaceChildren(createTrendChart(doc, { series: closes, format: (value) => Math.round(value).toLocaleString('en-US'), label: `${name} 종가 1년` }));
      readHost.replaceChildren(emptyState(doc, { title: `${sym} 시세를 받지 못해 ${name} ${day} 종가 기록으로 그렸습니다`, reason: '시세가 오면 일봉과 판정이 이 자리에 다시 그려집니다.', action: retry, compact: true }));
      setChartEmpty(doc, false);
      const legend = doc.querySelector('#stock-chart-section .stock-chart-legend');
      if (legend) legend.style.display = 'none'; // the candle legend does not describe a close line
      return null;
    }
    // 12/3 replay (DESIGN §4): with the quote server down, a stock in the screener universe still shows what the
    // app already holds for it — the published row's last close, moving-average position, returns and setup —
    // and the failure is one muted line under it, with a retry and the way to 종목 개요.
    const fallback = payload == null ? screenerFallback(doc, root, sym, held, retry) : null;
    if (fallback) { readHost.replaceChildren(fallback); setChartEmpty(doc, true); return null; }
    setChartEmpty(doc, true);
    return null;
  }
  setChartEmpty(doc, false);
  const coach = await loadChartTools();
  const tools = coach?.tools || null;
  if (ticket !== root.__aioStockChartTicket) return null;
  // The level map uses the chart's own pivot and contraction low, so the table and the drawn pivot agree.
  const levels = tools ? tools.chartLevelMap(analysis) : { available: false };
  root.__aioStockChartAnalysis = { symbol: sym, analysis, levels, view: tools ? tools.levelMapView(sym, levels) : null };
  // The AI panel reads the same map the screen shows (null for another symbol or before the daily chart loads).
  root._aioPriceLevelsFor = (symbolArg) => {
    const cached = root.__aioStockChartAnalysis;
    const want = String(symbolArg || '').trim().toUpperCase();
    return !cached?.view || (want && want !== cached.symbol) ? null : cached.view;
  };
  set('stock-chart-status', `${analysis.asOf} 종가 ${formatScreenerPrice(analysis.last.close, chartUnit(sym, payload))} (${changeText(analysis.dayChangePct)})${droppedLive ? ', 장중인 오늘 봉은 분석에서 제외' : ''}`);
  const badge = doc.getElementById('stock-chart-state');
  if (badge) { badge.textContent = analysis.stateLabel; badge.className = `regime-state is-${STATE_TONE[analysis.state] || 'neutral'}`; }
  await library;
  if (ticket !== root.__aioStockChartTicket) return null;
  root.__aioStockChartInstance = drawChart(root, host, analysis, root.__aioStockChartInstance, kr);
  root.__aioStockChartDrawnSymbol = sym;
  attachChartDrawings({ doc, root, sym, instance: root.__aioStockChartInstance, analysis, levels, price: (value) => formatScreenerPrice(value, chartUnit(sym, payload)) });
  attachChartCompare({ doc, root, sym, instance: root.__aioStockChartInstance, analysis });
  // The base tier and the opt-in studies, drawn on the same completed daily bars as the analysis.
  const chartLayers = buildChartLayers(analysis.bars);
  attachChartLayers({ doc, root, instance: root.__aioStockChartInstance, layers: chartLayers, analysis, rs: rsLineSeries(analysis), price: (value) => formatScreenerPrice(value, chartUnit(sym, payload)) });
  mountTrendStrip(doc, root, sym, '1d', analysis.bars);
  const regime = readMarketRegime(root); // The same regime reader (and credit history) as 시장 상태
  // The reading above the chart (state → why → flip → market); under the chart two pictures (Weinstein stage, trend
  // template) and the full evidence list folded underneath.
  const reading = chartReading(analysis, regime);
  const read = [el(doc, 'p', reading.headline, 'chart-read-headline')];
  read[0].dataset.headline = ''; // 종목 분석's head sentence (DESIGN §6.1-1)
  if (reading.state) read.push(el(doc, 'p', `${reading.state}.`, 'chart-read-state'));
  // The session's own event for this stock (오늘's 왜 rows), when the chart's last bar is that session.
  const event = sessionEventLine(root, sym, analysis.asOf);
  if (event) read.push(el(doc, 'p', event, 'chart-read-event'));
  if (reading.why) read.push(el(doc, 'p', `근거: ${reading.why}.`, 'chart-read-why'));
  if (reading.flip) read.push(el(doc, 'p', `전환 조건: ${reading.flip}`, 'regime-flip'));
  if (reading.market) read.push(el(doc, 'p', `${reading.market}.`, 'chart-read-market'));
  readHost.replaceChildren(...read);

  // Owner 2026-11-19 (기술적 분석 analysis slot, folds only for raw tables, method and sources): the stage, the setup check,
  // the price levels and the three paths are on the face under the chart; the full evidence list is the raw-table fold
  // and the reading order the method fold.
  const sections = el(doc, 'div', null, 'chart-sections');
  const visuals = el(doc, 'div', null, 'chart-read-visuals');
  const stageVisual = el(doc, 'div', null, 'chart-read-visuals');
  if (analysis.weinstein) {
    const stage = el(doc, 'div', null, 'chart-stage');
    stage.append(el(doc, 'span', 'Weinstein 단계 (30주선)', 'chart-vis-title'));
    const steps = el(doc, 'ol', null, 'chart-stage-steps');
    ['바닥', '상승', '천장', '하락'].forEach((label, index) => {
      const li = el(doc, 'li', `${index + 1} ${label}`, `chart-stage-step${analysis.weinstein.stage === index + 1 ? ' is-current' : ''}`);
      li.dataset.stage = String(index + 1);
      steps.append(li);
    });
    stage.append(steps);
    stageVisual.append(stage);
  }
  const template = el(doc, 'div', null, 'chart-template');
  template.append(el(doc, 'span', `${TEMPLATE_LABEL} ${analysis.templatePass}/8`, 'chart-vis-title'));
  const dots = el(doc, 'ul', null, 'chart-template-dots');
  // Each item reads as one line: the mark (hidden from screen readers), the condition, and its state in words.
  for (const [label, ok] of analysis.templateChecks) {
    const tone = ok === true ? 'is-pass' : ok === false ? 'is-fail' : 'is-unknown';
    const li = el(doc, 'li', null, `chart-template-check ${tone}`);
    const mark = el(doc, 'span', ok === true ? '✓' : ok === false ? '✕' : '–', `chart-template-dot ${tone}`);
    mark.setAttribute('aria-hidden', 'true');
    li.append(mark, el(doc, 'span', label), el(doc, 'span', ok === true ? ' 충족' : ok === false ? ' 미충족' : ' 확인 불가', 'sr-only'));
    dots.append(li);
  }
  template.append(dots);
  // An index, rate, currency, commodity or coin has no trend template, setup reading, breakout styles or stock-only notes.
  const series = !subjectReads(analysis.subject).setup;
  if (!series) visuals.append(template);
  const list = el(doc, 'dl', null, 'regime-evidence');
  // Short 5 > 10 > 20, mid/long 20 > 50 > 200 — the same alignment the chart's layer line states.
  const structureRows = chartStructureRows(chartLayers.alignment);
  for (const [label, value] of [...structureRows, ...analysis.evidence, ['시장 상태', regime.available ? `${regime.overall} (양호 ${regime.counts.favorable}, 부담 ${regime.counts.burden})` : '—']]) list.append(el(doc, 'dt', label), el(doc, 'dd', value));
  const more = markFold(el(doc, 'details', null, 'chart-evidence-more'), 'raw-table');
  more.append(el(doc, 'summary', `원자료 표 · 근거 전체 (${analysis.evidence.length + 3}개)`), list);
  const readCards = chartReadCardsView(doc, analysis, chartUnit(sym, payload));
  const body = el(doc, 'div', null, 'v2-chart-body');
  // Each mark the chart draws links to the research note that teaches it.
  const learn = el(doc, 'div', null, 'xr-explore chart-learn');
  learn.setAttribute('role', 'group');
  learn.setAttribute('aria-label', '차트 표시 배우기'); // v60.75: the links name the marks; the label is the group name
  learn.append(...CHART_NOTES.filter((note) => !(series && note.stock)).map((note) => {
    const button = el(doc, 'button', `${note.mark} →`, 'flow-next-link');
    button.type = 'button';
    button.title = note.title;
    button.addEventListener('click', () => navigateKnowledgeRoute({ root, page: 'principles', params: { mode: 'frames', node: note.id } }));
    return button;
  }));
  // The AI analysis of this chart opens the evidence under the chart (subject-reading.js, loaded with the first chart it reads).
  const aiHost = el(doc, 'section', null, 'screen-reading');
  aiHost.id = 'chart-subject-reading';
  aiHost.hidden = true;
  aiHost.setAttribute('aria-label', 'AI 읽기'); // DESIGN §3 AI_BLOCK_NAME
  body.append(aiHost, visuals, learn);
  // Questions that start from this chart, sent to the shared AI panel.
  const ask = askRow(doc, [
    series ? null : ['셋업 점검', `${sym} 일봉 차트의 지금 셋업(추세 템플릿, 피벗, 변동성 수축)을 읽고 돌파와 실패 조건을 설명해줘`],
    ['손절과 목표가', `${sym} 차트의 지지·저항 레벨로 손절가와 목표가를 정하는 원칙을 설명해줘`],
    ['지금 들어가도 되나', `${sym} 지금 가격에서 살 때와 기다릴 때의 근거를 차트와 시장 상태로 비교해줘`]
  ], 'chart-ask');
  if (ask) body.append(ask);
  panel.replaceChildren(body, sections);
  if (readCards) sections.append(readCards);
  if (stageVisual.childElementCount) sections.append(stageVisual);
  if (tools && !series) sections.append(coach.setupCoachSection(doc, root, sym, analysis, regime, tools, levels.available));
  const forward = buildChartScenarios(analysis, { currency: chartUnit(sym, payload) });
  if (forward.available) {
    const section = el(doc, 'section', null, 'chart-scenarios');
    section.append(el(doc, 'h3', '앞으로 구분할 세 가지 흐름', 'briefing-h2'));
    section.append(el(doc, 'p', `${forward.asOf} 완료 봉의 가격 구조 기준, 조건이 성립했을 때의 해석입니다.`, 'theme-strength-basis'));
    if (forward.nearest) section.append(el(doc, 'p', forward.nearest, 'xr-reading'));
    for (const scenario of forward.scenarios) {
      const card = el(doc, 'div', null, 'chart-scenario'); card.dataset.scenario = scenario.id;
      card.append(el(doc, 'h4', scenario.title), el(doc, 'p', scenario.text)); section.append(card);
    }
    sections.append(section);
  }
  import('./subject-reading.js').then(({ mountSubjectReading }) => mountSubjectReading({ documentRef: doc, root, hostId: aiHost.id, kind: 'chart', input: { symbol: sym, analysis, scenarios: forward } })).catch(() => {});
  const styles = series ? null : strategySection(doc, analysis, levels, wilderRsi(analysis.bars.map((bar) => bar.close)));
  if (styles) sections.append(styles);
  if (levels.available) {
    const currency = chartUnit(sym, payload);
    root.__aioStockChartInstance?.setLevels?.(coach.nearestLevels(levels));
    sections.append(coach.priceLevelSection(doc, root, sym, levels, currency, root.__aioStockChartInstance, tools.checkPricePlan));
    // The screener's '차트·가격 레벨' link lands here once.
    if (root.__aioChartScrollTo === 'chart-levels') { root.__aioChartScrollTo = null; doc.getElementById('chart-levels')?.scrollIntoView?.({ block: 'start' }); }
  }
  const profile = buildVolumeByPrice(analysis.bars);
  if (profile.available) {
    const section = el(doc, 'section', null, 'chart-volume-profile');
    section.append(el(doc, 'h3', '거래 집중 가격대, 일봉 추정', 'briefing-h2'));
    // The same profile the chart draws (24 rows, 130 sessions), with its POC and 70% value area.
    const money = (value) => formatScreenerPrice(value, chartUnit(sym, payload));
    section.append(el(doc, 'p', `${profile.start}~${profile.end}, ${profile.sessions}거래일 · 최대 거래 가격대(POC) ${money(profile.poc.low)}~${money(profile.poc.high)}${profile.valueArea ? ` · 가치 영역(거래의 ${profile.valueArea.share.toFixed(0)}%) ${money(profile.valueArea.low)}~${money(profile.valueArea.high)}` : ''}`, 'theme-strength-basis'));
    const max = Math.max(...profile.zones.map(zone => zone.volume));
    for (const zone of profile.zones) {
      const row = el(doc, 'div', null, 'chart-volume-zone');
      row.append(el(doc, 'span', kr ? `${Math.round(zone.low).toLocaleString('ko-KR')}~${Math.round(zone.high).toLocaleString('ko-KR')}원` : `$${zone.low.toFixed(2)}~$${zone.high.toFixed(2)}`));
      const track = el(doc, 'span', null, 'chart-volume-track'), bar = el(doc, 'span'); bar.style.width = `${zone.volume / max * 100}%`; track.append(bar);
      row.append(track, el(doc, 'span', `${zone.share.toFixed(1)}%`)); section.append(row);
    }
    section.append(el(doc, 'p', '일별 거래량을 그날 저가~고가 범위에 균등 배분한 참고 분포입니다. 실제 가격별 체결량·보유자의 매입단가·매수/매도 우위를 보여주지는 않습니다. 구간은 관찰할 가격대이며 지지·저항을 보장하지 않습니다.', 'theme-strength-basis'));
    sections.append(section);
  }
  sections.append(more);
  const logic = markFold(el(doc, 'details', null, 'chart-analysis-logic'), 'method');
  logic.append(el(doc, 'summary', '계산 방법 · 차트를 읽는 순서와 계산 기준'));
  logic.append(el(doc, 'p', '① 완료된 일봉과 30주선으로 큰 추세를 확인합니다. ② 8·21·50·200일선과 수축 고점/저점으로 현재 가격 구조를 읽습니다. ③ 상승·하락일 거래량과 평균 거래량 대비로 참여를 확인합니다. ④ 같은 시장 지수의 동일 기간 수익률과 비교합니다. ⑤ 가격이 관찰 구간 위·안·아래로 움직일 때 해석을 갱신합니다. 지표 하나만으로 미래 방향을 확정하지 않습니다.'));
  // v58.75 (persona review): how the RS line under the price is computed.
  if (rsLineSeries(analysis)) logic.append(el(doc, 'p', `상대강도선: 각 거래일 종가를 같은 날 ${analysis.benchmarkLabel} 종가로 나눈 값을(지수가 쉰 날은 비워 둠) 첫 비교일 100으로 맞춰 가격 아래 칸에 그립니다. 선이 오르면 지수보다 강했다는 뜻이고, 점은 직전 1년(252거래일, 비교값 240개 이상) 중 가장 높은 값을 새로 쓴 날입니다. 가격이 고점 아래인데 선이 먼저 신고가를 쓰면 지수 대비 강세가 가격보다 앞선 것으로 읽습니다. 지수 기록이 1년에 못 미치면 점은 찍지 않습니다.`));
  sections.append(logic);
  doc.getElementById('stock-chart-section')?.setAttribute('data-symbol', sym);
  return analysis;
}

// One chart, eight bar intervals. The setup analysis (VCP, pivot, trend template) is defined on
// daily bars and stays there; other intervals show candles, moving averages, volume and their own
// short/long moving-average order. Yahoo has no 4-hour bars, so up to four 1-hour bars of the same
// exchange day are combined.
export const CHART_INTERVALS = Object.freeze([
  { id: '5m', label: '5분', interval: '5m', range: '5d', intraday: true },
  { id: '15m', label: '15분', interval: '15m', range: '1mo', intraday: true },
  { id: '30m', label: '30분', interval: '30m', range: '1mo', intraday: true },
  { id: '1h', label: '1시간', interval: '1h', range: '3mo', intraday: true },
  { id: '4h', label: '4시간', interval: '1h', range: '1y', intraday: true, group: 4 },
  { id: '1d', label: '일', interval: '1d', range: '2y' },
  { id: '1wk', label: '주', interval: '1wk', range: '10y' },
  { id: '1mo', label: '월', interval: '1mo', range: 'max' }
]);
export const intervalSpec = (id) => CHART_INTERVALS.find((spec) => spec.id === id) || CHART_INTERVALS[5];

function zoneOffsetSeconds(epochSeconds, zone) {
  try {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
      .formatToParts(new Date(epochSeconds * 1000)).map((part) => [part.type, part.value]));
    return (Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second) / 1000) - epochSeconds;
  } catch (_) { return 0; }
}

export function intervalBars(payload, spec) {
  if (!payload || !Array.isArray(payload.timestamps)) return [];
  const zone = payload.meta?.exchangeTimezoneName || 'America/New_York';
  // A missing volume stays missing (whitespace in the volume strip), never a 0 bar.
  const volumeAt = (i) => { const v = payload.volumes?.[i]; return typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null; };
  const raw = payload.timestamps.map((ts, i) => ({ ts, open: payload.opens?.[i], high: payload.highs?.[i], low: payload.lows?.[i], close: payload.closes?.[i], volume: volumeAt(i) }))
    .filter((bar) => [bar.open, bar.high, bar.low, bar.close].every((v) => typeof v === 'number' && Number.isFinite(v) && v > 0));
  // Intraday times are shifted to exchange-local wall time because the chart library renders UTC.
  const timeOf = (ts) => spec.intraday ? ts + zoneOffsetSeconds(ts, zone) : new Date(ts * 1000).toLocaleDateString('en-CA', { timeZone: zone });
  const dayOf = (ts) => new Date(ts * 1000).toLocaleDateString('en-CA', { timeZone: zone });
  // A grouped bar (4시간) is a clock window from the session open (09:30 New York, 09:00 Seoul), so a missing hourly
  // bar leaves its window short instead of shifting every later bar of the day into the wrong window.
  const openMinute = zone === 'Asia/Seoul' ? 540 : zone === 'America/New_York' ? 570 : 0;
  const windowOf = (ts) => { const local = ts + zoneOffsetSeconds(ts, zone); const minute = Math.floor((((local % 86400) + 86400) % 86400) / 60); return Math.floor(Math.max(0, minute - openMinute) / (60 * spec.group)); };
  const buckets = new Map();
  for (const bar of raw) {
    const key = spec.group ? `${dayOf(bar.ts)}:${windowOf(bar.ts)}` : timeOf(bar.ts);
    const bucket = buckets.get(key);
    if (!bucket || !spec.group) buckets.set(key, { time: bucket?.time ?? timeOf(bar.ts), open: bucket?.open ?? bar.open, high: bar.high, low: bar.low, close: bar.close, volume: bar.volume });
    else { bucket.high = Math.max(bucket.high, bar.high); bucket.low = Math.min(bucket.low, bar.low); bucket.close = bar.close; bucket.volume = bucket.volume == null || bar.volume == null ? null : bucket.volume + bar.volume; }
  }
  return [...buckets.values()].sort((a, b) => (a.time > b.time ? 1 : a.time < b.time ? -1 : 0));
}

// 단기 = 종가>5>10>20, 장기 = 20>50>100>200, on whatever bars are shown.
export function intervalStructure(bars) {
  const closes = bars.map((bar) => bar.close);
  const last = (n) => smaLast(closes, n);
  const order = (values) => MA_ORDER_WORD[maOrder(values)] ?? null;
  return { short: order([closes.at(-1), last(5), last(10), last(20)]), long: order([last(20), last(50), last(100), last(200)]) };
}

async function renderIntervalChart({ doc, root, sym, spec, ticket }) {
  const kr = /\.(KS|KQ)$/.test(sym);
  const host = doc.getElementById('stock-chart-canvas');
  const readHost = doc.getElementById('stock-chart-read');
  const set = (id, value) => { const node = doc.getElementById(id); if (node) node.textContent = value; return node; };
  set('stock-chart-status', '불러오는 중…');
  root.__aioStockChartAnalysis = null;
  readHost.replaceChildren(emptyState(doc, { title: `${sym} ${spec.label}봉을 불러오는 중입니다`, compact: true }));
  doc.getElementById('stock-chart-evidence')?.replaceChildren(); // the setup evidence is the daily chart's
  const library = ensureChartLibrary(root);
  const payload = await Promise.resolve().then(() => root._aioFetchYahooChartData?.(sym, spec.range, spec.interval)).catch(() => null);
  await library;
  if (ticket !== root.__aioStockChartTicket) return null;
  const bars = intervalBars(payload, spec);
  if (root.__aioStockChartInstance?.chart) { try { root.__aioStockChartInstance.layers?.dispose?.(); } catch (_) {} try { root.__aioStockChartInstance.chart.remove(); } catch (_) {} }
  root.__aioStockChartInstance = null;
  host.replaceChildren();
  const badge = doc.getElementById('stock-chart-state');
  if (badge) { badge.textContent = `${spec.label}봉`; badge.className = 'regime-state is-neutral'; }
  doc.getElementById('stock-chart-section')?.setAttribute('data-symbol', sym);
  if (bars.length < 2) {
    set('stock-chart-status', '');
    readHost.replaceChildren(emptyState(doc, { title: `${sym} ${spec.label}봉을 받아오지 못했습니다`, reason: payload == null ? '시세 제공처나 AIO 시세 서버가 응답하지 않았습니다.' : '이 주기의 봉 데이터가 없습니다.', action: { label: '다시 시도', onClick: () => renderStockChart({ documentRef: doc, root, symbol: sym, interval: spec.id }) } }));
    setChartEmpty(doc, true);
    return null;
  }
  setChartEmpty(doc, false);
  const LWC = root.LightweightCharts;
  if (!LWC?.createChart) {
    setChartEmpty(doc,true);
    set('stock-chart-status','');
    readHost.replaceChildren(emptyState(doc, { title: '차트를 불러오지 못했습니다.', action: { label: '다시 시도', onClick: () => renderStockChart({ documentRef:doc, root, symbol:sym, interval:spec.id }) } }));
    return null;
  }
  const text = cssVar(root, '--text-secondary', '#544f46');
  const grid = cssVar(root, '--border-subtle', '#e8e2d9');
  const up = cssVar(root, '--candle-up', '#dc3e42');
  const down = cssVar(root, '--candle-down', '#2870bd');
  const chart = LWC.createChart(host, {
    autoSize: true,
    layout: { background: { color: 'transparent' }, textColor: text, fontFamily: 'inherit', fontSize: 12 },
    grid: { vertLines: { color: grid }, horzLines: { color: grid } },
    rightPriceScale: PRICE_SCALE(grid),
    timeScale: { borderColor: grid, rightOffset: 4, barSpacing: 7, minBarSpacing: 3, lockVisibleTimeRangeOnResize: true, timeVisible: !!spec.intraday, secondsVisible: false, ...(spec.intraday ? {} : { tickMarkFormatter: dayTickFormatter }) },
    crosshair: { mode: 0 },
    localization: chartLocalization(kr)
  });
  const candles = chart.addCandlestickSeries({ upColor: up, downColor: down, borderUpColor: up, borderDownColor: down, wickUpColor: up, wickDownColor: down });
  candles.setData(bars.map(({ time, open, high, low, close }) => ({ time, open, high, low, close })));
  const volume = chart.addHistogramSeries({ priceScaleId: 'volume', priceFormat: { type: 'volume' }, lastValueVisible: false, priceLineVisible: false });
  chart.priceScale('volume').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
  const paintVolume = (upC, downC) => { const upV = withAlpha(upC, 0.35), downV = withAlpha(downC, 0.35); volume.setData(volumePoints(bars, upV, downV)); };
  paintVolume(up, down);
  const showRecent = () => chart.timeScale().setVisibleLogicalRange(recentLogicalRange(bars.length, 130));
  showRecent();
  (root.requestAnimationFrame || setTimeout)(showRecent);
  root.__aioStockChartDrawnSymbol = sym;
  const palette = layerPalette(root, { up, down, text, grid });
  const instance = { chart, candles, volume, palette, host, setLevels: () => {}, applyTheme: (next) => {
    chart.applyOptions({ layout: { textColor: next.text }, grid: { vertLines: { color: next.grid }, horzLines: { color: next.grid } } });
    candles.applyOptions({ upColor: next.up, downColor: next.down, borderUpColor: next.up, borderDownColor: next.down, wickUpColor: next.up, wickDownColor: next.down });
    Object.assign(palette, layerPalette(root, next));
    paintVolume(next.up, next.down);
    instance.layers?.render?.();
  } };
  root.__aioStockChartInstance = instance;
  const chartLayers = buildChartLayers(bars);
  attachChartLayers({ doc, root, instance, layers: chartLayers, price: (value) => formatScreenerPrice(value, chartUnit(sym, payload)) });
  // The weekly or monthly reading uses finished periods only; the open bar is drawn, not read.
  const readBars = completedPeriodBars(bars, payload, spec.id);
  mountTrendStrip(doc, root, sym, spec.id, readBars);
  const lastBar = bars.at(-1), prevBar = bars.at(-2);
  const change = (lastBar.close / prevBar.close - 1) * 100;
  const stamp = spec.intraday ? new Date(lastBar.time * 1000).toISOString().slice(0, 16).replace('T', ' ') : lastBar.time;
  set('stock-chart-status', `${stamp}${spec.intraday ? ' 거래소 현지 시각' : ''} ${formatScreenerPrice(lastBar.close, chartUnit(sym, payload))} (${changeText(change)}, 직전 봉 대비)`);
  const structure = intervalStructure(readBars);
  const align = readBars === bars ? chartLayers.alignment : buildChartLayers(readBars).alignment;
  const headline = el(doc, 'p', `${spec.label}봉 기준 단기 이동평균(5>10>20)은 ${align?.shortLabel || '계산 불가'}${align?.close5 ? `(종가 5선 ${align.close5})` : ''}, 중장기(20>50>200)는 ${align?.longLabel || '기록 부족'}입니다.`, 'chart-read-headline');
  // One line of facts; what an intraday or weekly bar means is the hover.
  headline.dataset.headline = '';
  const note = el(doc, 'p', `${bars.length}봉 · 이평 5·20·50·200${spec.intraday ? ' · 마지막 봉 진행 중' : readBars !== bars ? ' · 진행 중인 마지막 봉은 판정에서 뺌' : ''}`, 'stock-chart-interval-note');
  note.title = `${spec.intraday ? '분·시간봉은 정규장 기준, 짧은 주기는 일봉 추세와 같은 방향인지 함께 봅니다.' : '주·월봉의 마지막 봉은 기간이 끝나기 전까지 바뀝니다.'} 피벗·변동성 수축·추세 템플릿·신호·상대강도·가격 레벨은 일봉 기준입니다.`;
  const toDaily = el(doc, 'button', '일봉 셋업 분석 보기', 'aio-btn-table');
  toDaily.type = 'button';
  toDaily.addEventListener('click', () => renderStockChart({ documentRef: doc, root, symbol: sym, interval: '1d' }));
  readHost.replaceChildren(headline, note, toDaily);
  return { interval: spec.id, bars: bars.length, structure, alignment: align };
}

function renderIntervalButtons(doc, root, sym, active) {
  const group = doc.getElementById('stock-chart-intervals');
  if (!group) return;
  const focused = !!doc.activeElement && group.contains?.(doc.activeElement);
  group.replaceChildren(...CHART_INTERVALS.map((spec) => {
    const button = el(doc, 'button', spec.label);
    button.type = 'button';
    button.dataset.interval = spec.id;
    button.setAttribute('aria-pressed', String(spec.id === active));
    button.addEventListener('click', () => renderStockChart({ documentRef: doc, root, symbol: sym, interval: spec.id }));
    return button;
  }));
  if (focused) group.querySelector('[aria-pressed="true"]')?.focus({ preventScroll:true });
  const legend = doc.querySelector('#stock-chart-section .stock-chart-legend');
  if (legend) {
    if (!legend.__aioDailyLegend) legend.__aioDailyLegend = [...legend.childNodes].map((node) => node.cloneNode(true));
    if (active === '1d') legend.replaceChildren(...legend.__aioDailyLegend.map((node) => node.cloneNode(true)));
  }
}

// The one analysis slot (#stock-chart-section) lives on 기술적 분석 (#charts), as its own view (종목 분석,
// page-views.css). It shows the symbol a reader picked there (an index card, a 대표 종목 row, the page's search) or one
// handed over by another screen through the chart request (chart-request.js: openMarketChart, the old #technical links), and a pick
// opens that view; with neither, the last charted symbol, else SPY. It no longer follows the 종목 screen's company: that
// screen links here with its company instead.
const historyMark = (root) => { const rows = root?._aioHistory; return Array.isArray(rows) && rows.length ? String(rows[rows.length - 1]?.date || '') : ''; };
// E06: the chart uses the same symbol normalization as the 종목 summary (005930 / 삼성전자 → 005930.KS).
const normalizeChartSymbol = (root, value) => normalizeTickerInput(value, { krStockDb: root?.KR_STOCK_DB || {}, krToYahoo: root?.krTickerToYahoo }) || '';

/** Opens `symbol` in the slot; `byReader` marks a selection the address should carry (#charts?sym=). */
export function showChartSubject({ documentRef: doc, root, symbol, byReader = false, scroll = false }) {
  const section = doc?.getElementById('stock-chart-section');
  if (!section) return null;
  const sym = normalizeChartSymbol(root, symbol) || 'SPY';
  section.dataset.aioStockChart = 'installed';
  section.dataset.aioStockChartEntity = sym;
  if (root) root._aioChartSubject = sym; // v58.75 (persona review): the AI panel reads the charted symbol without a DOM lookup
  section.dataset.aioStockChartAt = String(Date.now());
  section.dataset.aioStockChartMark = historyMark(root);
  // A reader's pick opens the slot's view (a history step, like its tab) before the address takes the symbol.
  if (byReader) root?._aioShowViewOf?.(section, { byReader: true });
  if (scroll) section.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
  try { doc.dispatchEvent?.(new CustomEvent('aio:chartSubjectChanged', { detail: { symbol: sym, byReader } })); } catch (_) {}
  return renderStockChart({ documentRef: doc, root, symbol: sym });
}

export function installStockChart({ documentRef: doc, root }) {
  const section = doc.getElementById('stock-chart-section');
  if (!section) return;
  const request = takeChartRequest(root).toUpperCase();
  const target = normalizeChartSymbol(root, request || section.dataset.aioStockChartEntity || '') || 'SPY';
  if (section.dataset.aioStockChart === 'installed') {
    // E04: re-entering with the same symbol redraws when a new close arrived or the chart is older than 5 minutes.
    const age = Date.now() - Number(section.dataset.aioStockChartAt || 0);
    if (target !== section.dataset.aioStockChartEntity || age > 5 * 60 * 1000 || historyMark(root) !== (section.dataset.aioStockChartMark || '')) showChartSubject({ documentRef: doc, root, symbol: target, byReader: !!request, scroll: !!request });
    return;
  }
  showChartSubject({ documentRef: doc, root, symbol: target, byReader: !!request, scroll: !!request });
}

// 오늘's index cards, the 종목 screen's link and the screener open a symbol in the slot on 기술적 분석. An open
// 기술적 분석 hears the request (charts.js); another screen goes there and reads it when shown.
export function openMarketChart(root, symbol) {
  const sym = String(symbol || 'SPY').toUpperCase();
  const doc = root.document;
  requestChart(root, sym);
  if (doc?.getElementById('page-charts')?.classList?.contains('active')) {
    doc.dispatchEvent(new root.CustomEvent('aio:chartRequested', { detail: { symbol: sym } }));
    return;
  }
  if (typeof root.showPage === 'function') root.showPage('charts');
}
