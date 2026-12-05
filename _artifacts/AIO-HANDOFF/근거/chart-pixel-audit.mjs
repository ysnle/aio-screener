import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCloseSeries, closeBasis } from '../../../src/domain/market/session/close-series.js';

const file = (relative) => fileURLToPath(new URL(relative, import.meta.url));
const repo = resolve(file('../../../'));
const historyBytes = readFileSync(file('../../../public-data/history.json'));
const history = JSON.parse(historyBytes).rows;
const fiscalBytes = readFileSync(file('../../../public-data/sec-fiscal-history.json'));
const fiscal = JSON.parse(fiscalBytes);
const summaryBytes = readFileSync(file('../../../public-data/sec-fundamentals-summary.json'));
const summary = JSON.parse(summaryBytes);
const library = readFileSync(file('../../entity-quality-20261012/browser-lightweight-charts.js'));
const sha = (bytes) => createHash('sha256').update(bytes).digest('hex');
if (createHash('sha384').update(library).digest('base64') !== 'OK7vELvjHdhUFi31JYioPIcRHTROLdcDa6ZsNWgvgLaKj+9JqhU0Ad8g4wz3CXjA') {
  throw new Error('Chart library SRI mismatch');
}
const session = Date.parse('2026-11-18T14:30:00Z') / 1000;
const end = session + 6.5 * 3600;
const bases = { SPY: [730, 15], QQQ: [659, 23], SOXX: [141, 13], IWM: [270, 31], AAPL: [210, 11] };
const fixture = (symbol, interval) => {
  const [base, wave] = bases[symbol];
  const timestamps = interval === '5m' ? Array.from({ length: 79 }, (_, i) => session + 300 * i)
    : Array.from({ length: 731 }, (_, i) => session - (730 - i) * 86400)
      .filter((t) => ![0, 6].includes(new Date(t * 1000).getUTCDay()) && (interval === '1d' || new Date(t * 1000).getUTCDay() === 3));
  const values = timestamps.map((_, i) => {
    if (symbol === 'SPY' && interval === '5m' && i > 13 && i < 78) return { open: null, high: null, low: null, close: null, volume: null };
    const close = +(base * (1 + (interval === '5m' ? 0 : i * 0.0006) + 0.035 * Math.sin(i / wave))).toFixed(2);
    const open = +(close * (Math.floor(i / 3) % 2 ? 1.007 : 0.993)).toFixed(2);
    return { open, high: +(Math.max(open, close) * 1.003).toFixed(2), low: +(Math.min(open, close) * 0.996).toFixed(2), close, volume: 1e6 + (i % 7) * 1e5 };
  });
  const meta = { symbol, currency: 'USD', exchangeTimezoneName: 'America/New_York', chartPreviousClose: base * 1.001,
    regularMarketTime: end, currentTradingPeriod: { regular: { start: session, end } } };
  const quote = Object.fromEntries(['open', 'high', 'low', 'close', 'volume'].map((key) => [key, values.map((row) => row[key])]));
  return { chart: { error: null, result: [{ meta, timestamp: timestamps, indicators: { quote: [quote] } }] } };
};
const supplied = {};
for (const symbol of Object.keys(bases)) for (const interval of ['5m', '1d', '1wk']) supplied[`${symbol} ${interval}`] = fixture(symbol, interval);
const inputBars = (key) => {
  const row = supplied[key].chart.result[0];
  const quote = row.indicators.quote[0];
  return row.timestamp.map((timestamp, i) => ({ timestamp, date: new Date(timestamp * 1000).toISOString().slice(0, 10),
    ...Object.fromEntries(Object.keys(quote).map((field) => [field, quote[field][i]])) }));
};

const used = new Map();
const errors = [];
const presets = {
  desktop: { width: 1440, height: 1000, deviceScaleFactor: 2, colorScheme: 'light', isMobile: false, hasTouch: false },
  phone: { width: 390, height: 844, deviceScaleFactor: 3, colorScheme: 'light', isMobile: true, hasTouch: true },
  tablet: { width: 768, height: 1024, deviceScaleFactor: 2, colorScheme: 'light', isMobile: true, hasTouch: true }
};
const preset = process.argv[2] || 'desktop';
if (!Object.hasOwn(presets, preset)) throw new Error(`Unknown viewport: ${preset}`);
const suffix = preset === 'desktop' ? '' : `-${preset}`;
const result = { version: JSON.parse(readFileSync(file('../../../version.json'))).version,
  head: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repo, encoding: 'utf8' }).trim(),
  runUtc: new Date().toISOString(), controlledNowUtc: '2026-11-20T06:00:00Z', historySha256: sha(historyBytes), fiscalSha256: sha(fiscalBytes),
  summarySha256: sha(summaryBytes), librarySha256: sha(library),
  viewport: presets[preset], errors };

function inspectHome(card, { bars, previous }) {
  const svg = card.querySelector('svg');
  const matrix = svg.getScreenCTM();
  const near = (a, b) => Math.abs(a - b) <= 0.01;
  const valid = bars.filter((bar) => bar.close !== null);
  const lo = Math.min(previous, ...valid.map((bar) => bar.low));
  const hi = Math.max(previous, ...valid.map((bar) => bar.high));
  const y = (value) => 4 + (hi - value) * 112 / (hi - lo);
  const screen = (x, y) => { const point = new DOMPoint(x, y).matrixTransform(matrix); return [point.x - matrix.e, point.y - matrix.f]; };
  const wicks = [...svg.querySelectorAll('.home-index-wick')];
  const bodies = [...svg.querySelectorAll('.home-index-body')];
  const line = svg.querySelector('.home-index-prev');
  const maxError = [];
  const points = valid.map((bar, i) => {
    const slot = (bar.timestamp - bars[0].timestamp) / 300;
    const expected = [300 * (slot + 0.5) / 79, y(bar.high), y(bar.low), y(Math.max(bar.open, bar.close)), y(Math.min(bar.open, bar.close))];
    expected[4] = Math.max(expected[3] + 0.8, expected[4]);
    const body = bodies[i].getBBox();
    const actual = [wicks[i].x1.baseVal.value, wicks[i].y1.baseVal.value, wicks[i].y2.baseVal.value, body.y, body.y + body.height];
    const expectedCss = [screen(expected[0], expected[1]), screen(expected[0], expected[2]), screen(expected[0], expected[3]), screen(expected[0], expected[4])];
    const actualCss = [screen(actual[0], actual[1]), screen(actual[0], actual[2]), screen(body.x + body.width / 2, actual[3]), screen(body.x + body.width / 2, actual[4])];
    maxError.push(...actualCss.flatMap((point, j) => point.map((axis, k) => Math.abs(axis - expectedCss[j][k]))));
    return { slot, ...bar, expectedCss, actualCss, tone: bodies[i].classList.contains('is-up') ? 'up' : 'down' };
  });
  return { plotted: points.length, omitted: bars.length - valid.length, maxErrorCssPx: Math.max(...maxError),
    expectedPreviousCssY: screen(0, y(previous))[1], actualPreviousCssY: screen(0, line.y1.baseVal.value)[1],
    pass: wicks.length === valid.length && bodies.length === valid.length && Math.max(...maxError) <= 0.01 && near(line.y1.baseVal.value, y(previous))
      && points.every((point) => point.tone === (point.close >= point.open ? 'up' : 'down')), points };
}

function inspectCandle(host, { bars, slot }) {
  const instance = slot ? window.__aioStockChartInstance : host.__aioChart;
  const timeScale = instance.chart.timeScale();
  const canvas = [...host.querySelectorAll('table tr:first-child td:nth-child(2) canvas')][0];
  const paint = window.__chartAuditPaint.get(canvas) || [];
  const rect = canvas.getBoundingClientRect();
  const ctx = canvas.getContext('2d');
  const rgba = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const sx = canvas.width / rect.width;
  const sy = canvas.height / rect.height;
  const format = document.createElement('canvas').getContext('2d');
  const color = (css) => { format.clearRect(0, 0, 1, 1); format.fillStyle = css; format.fillRect(0, 0, 1, 1); return [...format.getImageData(0, 0, 1, 1).data].slice(0, 3); };
  const candleData = instance.candles.data();
  const last = candleData.at(-1).time;
  const options = instance.candles.options();
  const barSpacing = timeScale.options().barSpacing;
  const visible = bars.filter((bar) => { const x = timeScale.timeToCoordinate(bar.date); return x != null && x > barSpacing && x < rect.width - barSpacing; });
  const sampled = visible.filter((_, index) => index % Math.max(1, Math.floor(visible.length / 6)) === 0 || index === visible.length - 1);
  const points = sampled.map((bar) => {
    const x = timeScale.timeToCoordinate(bar.date);
    const rgb = color(bar.close >= bar.open ? options.upColor : options.downColor);
    const expected = Object.fromEntries(['open', 'high', 'low', 'close'].map((field) => [field, instance.candles.priceToCoordinate(bar[field])]));
    const topBody = Math.min(expected.open, expected.close);
    const bottomBody = Math.max(expected.open, expected.close);
    const px = Math.round(x * sx);
    const hits = [];
    for (let yy = Math.max(0, Math.floor(expected.high * sy - 4)); yy <= Math.min(canvas.height - 1, Math.ceil(expected.low * sy + 4)); yy++) {
      let width = 0;
      for (let xx = Math.max(0, px - Math.floor(barSpacing * sx / 2)); xx <= Math.min(canvas.width - 1, px + Math.floor(barSpacing * sx / 2)); xx++) {
        const at = 4 * (yy * canvas.width + xx);
        if (rgba[at + 3] === 255 && rgb.every((channel, k) => rgba[at + k] === channel)) width++;
      }
      if (width >= 1) hits.push({ yy, width });
    }
    const widest = Math.max(0, ...hits.map(({ width }) => width));
    const body = hits.filter(({ width }) => width >= widest * 0.75);
    const actualCss = { high: hits[0]?.yy / sy, low: hits.at(-1)?.yy / sy, bodyTop: body[0]?.yy / sy, bodyBottom: body.at(-1)?.yy / sy };
    const expectedCss = { high: expected.high, low: expected.low, bodyTop: topBody, bodyBottom: bottomBody };
    const exactRasterEdgeErrorCssPx = Math.max(...Object.entries(expectedCss).map(([key, value]) => Math.abs(actualCss[key] - value)));
    const cssColor = `#${rgb.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
    const columnPaint = paint.filter(([color, x, , w, h]) => color === cssColor && w > 0 && h > 0 && x <= px && px < x + w);
    const barPaint = [
      [expected.high * sy, topBody * sy - 1], [topBody * sy, bottomBody * sy], [bottomBody * sy + 1, expected.low * sy]
    ].map(([start, end]) => {
      // Body borders may be separate rectangles. Test both end rows against the command trace.
      const edge = (expectedY) => {
        const candidates = columnPaint.flatMap((rect) => [rect[2], rect[2] + rect[4] - 1]);
        return candidates.reduce((best, y) => best == null || Math.abs(expectedY - y) < Math.abs(expectedY - best) ? y : best, null);
      };
      const actual = [edge(start), edge(end)];
      return { expected: [start / sy, end / sy], actual: actual.map((row) => row === null ? null : row / sy),
        maxErrorCssPx: actual.includes(null) ? null : Math.max(Math.abs(actual[0] - start), Math.abs(actual[1] - end)) / sy };
    });
    const maxDrawErrorCssPx = Math.max(...barPaint.map((part) => part.maxErrorCssPx ?? Infinity));
    const expectedRows = Math.round(expected.low * sy) - Math.round(expected.high * sy) + 1;
    const exactRasterRows = hits.filter(({ yy }) => yy >= Math.round(expected.high * sy) && yy <= Math.round(expected.low * sy)).length;
    return { ...bar, x, rgb, expectedCss, actualCss, exactRasterEdgeErrorCssPx, maxDrawErrorCssPx, exactRasterRows, expectedRows, barPaint,
      pass: maxDrawErrorCssPx <= 0.51 && exactRasterRows >= expectedRows * 0.5 && widest > 1 };
  });
  const match = bars.every((bar, i) => { const drawn = candleData[i]; return drawn && drawn.time === bar.date
    && ['open', 'high', 'low', 'close'].every((field) => bar[field] === drawn[field]); });
  return { count: bars.length, renderedCount: candleData.length, visibleCount: visible.length, last, plotCss: [rect.width, rect.height],
    plotPixels: [canvas.width, canvas.height], barSpacing, pass: match && bars.length === candleData.length && points.length >= 5 && points.every((point) => point.pass), points };
}

function inspectTrend(svg, { series, guide50 = [], guide200 = [], unit }) {
  const w = svg.viewBox.baseVal.width;
  const m = svg.getScreenCTM();
  const grid = [...svg.querySelectorAll('.trend-chart-grid')];
  const axis = [...svg.querySelectorAll('.trend-chart-axis')].filter((node) => node.getAttribute('text-anchor') === 'end').map((node) => ({
    y: Number(node.getAttribute('y')) - 4, value: Number(node.textContent.replaceAll(',', '').replace(unit, ''))
  }));
  const left = Number(grid[0]?.getAttribute('x1'));
  const first = axis[0], last = axis.at(-1);
  const slope = (last.value - first.value) / (last.y - first.y);
  const y = (amount) => first.y + (amount - first.value) / slope;
  const x = (day) => left + (w - 16 - left) * (Date.parse(day) - Date.parse(series[0].date)) / (Date.parse(series.at(-1).date) - Date.parse(series[0].date));
  const projected = (x, y) => { const point = new DOMPoint(x, y).matrixTransform(m); return [point.x - m.e, point.y - m.f]; };
  const paths = [['close', '.trend-chart-line', series], ['MA50', '.trend-chart-guide:not(.is-long)', guide50], ['MA200', '.trend-chart-guide.is-long', guide200]]
    .filter(([, , input]) => input.length > 1).map(([name, selector, input]) => {
      const d = svg.querySelector(selector).getAttribute('d');
      const actual = [...d.matchAll(/[ML]([\d.-]+),([\d.-]+)/g)].map((match) => match.slice(1).map(Number));
      const points = input.map(({ date, value }, i) => {
        const expectedCss = projected(x(date), y(value));
        const actualCss = projected(...actual[i]);
        const maxErrorCssPx = Math.max(...expectedCss.map((axis, j) => Math.abs(axis - actualCss[j])));
        return { date, value, expectedCss, actualCss, maxErrorCssPx };
      });
      const maxErrorCssPx = Math.max(...points.map((point) => point.maxErrorCssPx));
      return { name, count: actual.length, maxErrorCssPx, pass: actual.length === input.length && maxErrorCssPx <= 0.10, points };
    });
  const dot = svg.querySelector('.trend-chart-dot:not([visibility])');
  const final = series.at(-1);
  const dotExpected = projected(x(final.date), y(final.value));
  const dotActual = projected(dot.cx.baseVal.value, dot.cy.baseVal.value);
  const dotError = Math.max(...dotActual.map((axis, j) => Math.abs(axis - dotExpected[j])));
  return { axis, label: svg.getAttribute('aria-label'), paths, final, dotExpected, dotActual, dotError, pass: dotError <= 0.10 && paths.every((path) => path.pass) };
}

function inspectFiscal(bars, rows) {
  const values = rows.flatMap((row) => [row.revenue, row.netIncome]).filter(Number.isFinite);
  const lo = Math.min(0, ...values);
  const hi = Math.max(0, ...values);
  const cols = [...bars.querySelectorAll('.fiscal-col')];
  const points = rows.flatMap((row, i) => {
    const col = cols[i];
    const stack = col.querySelector('.fiscal-stack').getBoundingClientRect();
    const actualDate = col.querySelector('.fiscal-year').title.split(' ').at(-1);
    return ['revenue', 'netIncome'].map((field) => {
      const mark = col.querySelector(`.fiscal-bar.is-${field === 'revenue' ? 'revenue' : 'income'}`);
      const bar = mark?.getBoundingClientRect();
      const value = row[field];
      const expected = [stack.height * (hi - Math.max(0, value)) / (hi - lo), stack.height * Math.abs(value) / (hi - lo)];
      const actual = bar ? [bar.top - stack.top, bar.height] : null;
      const error = actual ? Math.max(...actual.map((point, j) => Math.abs(point - expected[j]))) : null;
      return { ...row, field, actualDate, expected, actual, error, pass: actualDate === row.date && (Number.isFinite(value) ? stack.height > 0 && error !== null && error <= 0.04 : !mark) };
    });
  });
  return { points, maxErrorCssPx: Math.max(...points.map((point) => point.error ?? 0)), pass: cols.length === rows.length && points.every((point) => point.pass) };
}

let browser;
try {
  browser = await chromium.launch({ headless: true });
  result.browser = browser.version();
  const { width, height, ...contextOptions } = result.viewport;
  const page = await browser.newPage({ ...contextOptions, viewport: { width, height }, serviceWorkers: 'block' });
  await page.addInitScript(() => {
    const paint = new WeakMap();
    window.__chartAuditPaint = paint;
    const original = CanvasRenderingContext2D.prototype.fillRect;
    CanvasRenderingContext2D.prototype.fillRect = function (x, y, w, h) {
      const rows = paint.get(this.canvas) || [];
      rows.push([this.fillStyle, x, y, w, h]);
      if (rows.length > 24000) rows.splice(0, 12000);
      paint.set(this.canvas, rows);
      return original.call(this, x, y, w, h);
    };
    const clear = CanvasRenderingContext2D.prototype.clearRect;
    CanvasRenderingContext2D.prototype.clearRect = function (x, y, w, h) {
      if (x === 0 && y === 0 && w >= this.canvas.width && h >= this.canvas.height) paint.delete(this.canvas);
      return clear.call(this, x, y, w, h);
    };
  });
  await page.clock.setFixedTime(new Date(result.controlledNowUtc));
  page.on('pageerror', (err) => errors.push(err.message));
  const base = 'http://127.0.0.1:8765';
  const headers = { 'Access-Control-Allow-Origin': '*' };
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
  await page.route('**/*', (route) => {
    const url = route.request().url();
    if (url === 'https://unpkg.com/lightweight-charts@4.2.0/dist/lightweight-charts.standalone.production.js') return route.fulfill({ contentType: 'application/javascript', headers, body: library });
    let decoded = url;
    for (let i = 0; i < 3; i++) { try { decoded = decodeURIComponent(decoded); } catch { break; } }
    const match = decoded.match(/query[12]\.finance\.yahoo\.com\/v8\/finance\/chart\/([^?&#]+)\?[^#]*?interval=(\w+)/i);
    if (match) {
      const key = `${match[1]} ${match[2]}`;
      if (supplied[key]) { used.set(key, supplied[key]); return route.fulfill({ json: supplied[key], headers }); }
      return route.fulfill({ status: 404, json: { chart: { result: null, error: { code: 'Not Found' } } }, headers });
    }
    if (url.startsWith(`${base}/`)) {
      const path = resolve(repo, `.${decodeURIComponent(new URL(url).pathname)}`);
      if (path.startsWith(`${repo}${sep}`) && existsSync(path) && statSync(path).isFile()) return route.fulfill({ contentType: types[extname(path)] || 'application/octet-stream', headers, body: readFileSync(path) });
      return route.fulfill({ status: 404, headers });
    }
    if (url.startsWith('data:')) return route.continue();
    return route.abort();
  });
  await page.goto(`${base}/index.html#home`, { waitUntil: 'domcontentloaded' });
  const ack = page.getByRole('button', { name: '확인했습니다', exact: true });
  await page.waitForFunction(() => window.showPage && document.querySelector('#page-home.active'));
  if (await ack.isVisible()) await ack.click();
  await page.locator('#home-index-strip[data-models="live"] .home-index-body').first().waitFor({ timeout: 30000 });
  result.home = {};
  for (const symbol of ['SPY', 'QQQ', 'SOXX', 'IWM']) {
    const key = `${symbol} 5m`;
    result.home[symbol] = await page.locator(`#home-index-strip [data-sym="${symbol}"]`).evaluate(inspectHome, { bars: inputBars(key), previous: supplied[key].chart.result[0].meta.chartPreviousClose });
  }
  await page.locator('#home-index-strip [data-sym="SPY"]').click();
  await page.waitForFunction(() => document.querySelectorAll('#charts-index-grid .charts-candle-card .tv-lightweight-charts').length === 4);
  await page.waitForFunction(() => [...document.querySelectorAll('#charts-index-grid .trend-chart-line')].length === 2);
  await page.waitForTimeout(600);
  result.candles = {};
  for (const symbol of ['SPY', 'QQQ', 'SOXX', 'IWM']) {
    result.candles[symbol] = await page.locator(`#charts-index-grid [data-symbol="${symbol}"] .charts-candle-canvas`).evaluate(inspectCandle, { bars: inputBars(`${symbol} 1d`), slot: false });
  }
  result.history = {};
  for (const field of ['kospi', 'kosdaq']) {
    const closes = buildCloseSeries(history, field);
    const series = closes.slice(-252);
    const moving = (period) => closes.map(({ date }, i) => ({ date, value: i + 1 >= period ? closes.slice(i + 1 - period, i + 1).reduce((sum, row) => sum + row.value, 0) / period : null }))
      .filter(({ date, value }) => value !== null && date >= series[0].date);
    result.history[field] = await page.locator(`#charts-index-grid [data-index="${field}"] .trend-chart`).evaluate(inspectTrend, { series, guide50: moving(50), guide200: moving(200), unit: '' });
  }
  await page.goto(`${base}/index.html#technical?sym=AAPL`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('#page-charts.active') && window.__aioStockChartInstance?.candles?.data()?.length > 100);
  await page.waitForTimeout(600);
  result.candles['AAPL 1d'] = await page.locator('#stock-chart-canvas').evaluate(inspectCandle, { bars: inputBars('AAPL 1d'), slot: true });
  result.route = { hash: new URL(page.url()).hash, title: await page.locator('#stock-chart-section h2').first().textContent().catch(() => '') };
  await page.locator('#stock-chart-intervals [data-interval="1wk"]').click();
  await page.waitForFunction(() => window.__aioStockChartInstance?.candles?.data()?.length === 105);
  await page.waitForTimeout(600);
  result.candles['AAPL 1wk'] = await page.locator('#stock-chart-canvas').evaluate(inspectCandle, { bars: inputBars('AAPL 1wk'), slot: true });
  await page.goto(`${base}/index.html#fxbond`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelectorAll('#rates-fx-grid .trend-chart-line').length === 3);
  await page.waitForTimeout(300);
  for (const [field, unit] of [['dxy', ''], ['usdkrw', '원'], ['usdjpy', '엔']]) {
    const series = buildCloseSeries(history, field, { through: closeBasis(history) }).slice(-126);
    result.history[field] = await page.locator(`#rates-fx-grid [data-metric="${field}"] .trend-chart`).evaluate(inspectTrend, { series, unit });
  }
  await page.goto(`${base}/index.html#fundamental?sym=AAPL`, { waitUntil: 'domcontentloaded' });
  await page.locator('#fund-flow .fiscal-view-annual .fiscal-bars').waitFor({ timeout: 30000 });
  const decodeFiscal = (text) => text.split(';').map((row) => {
    const [date, revenue, netIncome, basis] = row.split(':');
    const usd = (amount) => amount?.trim() && Number.isFinite(Number(amount)) ? Number(amount) * 1e6 : null;
    return { date, revenue: usd(revenue), netIncome: usd(netIncome), derived: basis === 'd' };
  });
  const annual = decodeFiscal(fiscal.data.AAPL).filter((row) => row.revenue !== null);
  const filing = { ...summary.recordDefaults, ...summary.data.AAPL };
  if (filing.periodType === 'FY' && filing.observedAt === annual.at(-1).date) {
    const last = annual.at(-1);
    for (const field of ['revenue', 'netIncome']) if (Number.isFinite(filing[field])) last[field] = filing[field];
  }
  const quarterly = decodeFiscal(fiscal.quarters.AAPL).slice(-8);
  result.fiscal = { annual: await page.locator('#fund-flow .fiscal-view-annual .fiscal-bars').evaluate(inspectFiscal, annual) };
  await page.locator('#fund-flow .fiscal-view-seg [data-view="quarter"]').click();
  result.fiscal.quarterly = await page.locator('#fund-flow .fiscal-quarters .fiscal-bars').evaluate(inspectFiscal, quarterly);
} catch (err) {
  result.exception = err.stack;
  console.error(err);
} finally {
  await browser?.close();
  result.fixtureKeys = [...used.keys()].sort();
  if (preset === 'desktop') writeFileSync(file('./chart-pixel-fixtures.json'), `${JSON.stringify(Object.fromEntries([...used.entries()].sort()))}\n`);
  writeFileSync(file(`./chart-pixel-results${suffix}.json`), `${JSON.stringify(result, null, 2)}\n`);
  const compact = (group) => Object.fromEntries(Object.entries(group || {}).map(([name, info]) => [name, { pass: info.pass, plotted: info.plotted, samples: info.points?.length, max: info.maxErrorCssPx ?? (info.points ? Math.max(...info.points.map((p) => p.maxDrawErrorCssPx ?? 0)) : info.paths?.map((p) => p.maxErrorCssPx)) }]));
  console.log(JSON.stringify({ home: compact(result.home), candles: compact(result.candles), history: compact(result.history), fiscal: compact(result.fiscal), errors, exception: result.exception }));
  if (result.exception || errors.length || [result.home, result.candles, result.history, result.fiscal].some((group) => !group || Object.values(group).some((item) => !item.pass))) process.exitCode = 1;
}
