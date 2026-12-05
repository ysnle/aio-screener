import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { buildCloseSeries, sessionPointBack } from '../../../../src/domain/market/session/close-series.js';

const file = (relative) => fileURLToPath(new URL(relative, import.meta.url));
const repo = resolve(file('../../../../'));
const source = (relative) => readFileSync(resolve(repo, relative));
const json = (relative) => JSON.parse(source(relative));
const inputs = ['public-data/history.json', 'public-data/data.json', 'public-data/macro-history.json', '_artifacts/AIO-HANDOFF/근거/chart-pixel-fixtures.json', 'public-data/rotation-detail.json', 'public-data/screener.json'];
const history = json(inputs[0]).rows;
const treasury = json(inputs[1]).macro._treasury;
const macroHistory = json(inputs[2]);
const fixtures = json(inputs[3]);
const library = source('_artifacts/entity-quality-20261012/browser-lightweight-charts.js');
const origin = 'http://127.0.0.1:8765';
const out = { version: json('version.json').version, controlledUtc: '2026-11-21T06:00:00Z',
  sha256: Object.fromEntries(inputs.map((input) => [input, createHash('sha256').update(source(input)).digest('hex')])), runs: [] };
assert.equal(createHash('sha384').update(library).digest('base64'), 'OK7vELvjHdhUFi31JYioPIcRHTROLdcDa6ZsNWgvgLaKj+9JqhU0Ad8g4wz3CXjA');

const hook = `;(() => {
  const draw = CanvasRenderingContext2D.prototype;
  for (const name of ['clearRect', 'fillText', 'arc']) {
    const original = draw[name];
    draw[name] = function (...args) {
      if (this.canvas?.id === 'rrg-canvas') {
        if (name === 'clearRect') this.canvas.__auditDraw = [];
        else this.canvas.__auditDraw?.push([name, ...args]);
      }
      return original.apply(this, args);
    };
  }
  window.__paneCharts = new WeakMap();
  let instrumented;
  Object.defineProperty(window, 'LightweightCharts', { configurable: true, get: () => instrumented, set(original) {
    instrumented = { ...original, createChart(host, options) {
    const chart = original.createChart(host, options);
    if (!host.classList.contains('stock-chart-pane')) return chart;
    const series = [];
    window.__paneCharts.set(host, { chart, series });
    for (const [key, add] of [['line', 'addLineSeries'], ['hist', 'addHistogramSeries']]) {
      const create = chart[add].bind(chart);
      chart[add] = (opts) => {
        const plotted = create(opts);
        series.push({ key, plotted });
        return plotted;
      };
    }
    return chart;
    } };
  } });
})();`;

const closeSeries = (field) => buildCloseSeries(history, field).slice(-252);
const tenors = [['dgs1mo', 1 / 12], ['dgs3mo', 1 / 4], ['dgs6mo', 0.5], ['dgs1', 1], ['dgs2', 2], ['dgs3', 3], ['dgs5', 5], ['dgs7', 7], ['dgs10', 10], ['dgs20', 20], ['dgs30', 30]];
const current = tenors.map(([id, years]) => ({ id, years, value: treasury.values[id] }));
const extended = process.argv.includes('--extended');
const names = ['desktop-dark', 'phone-touch'];
const browser = await chromium.launch();
out.browser = browser.version();
try {
  for (const name of names) {
    const phone = name === 'phone-touch';
    const view = phone ? { width: 390, height: 844 } : { width: 1440, height: 1000 };
    const run = { name, view, pageErrors: [], quoteRequests: [] };
    out.runs.push(run);
    const page = await browser.newPage({ viewport: view, hasTouch: phone, isMobile: phone, deviceScaleFactor: phone ? 3 : 2, serviceWorkers: 'block' });
    await page.addInitScript(hook);
    await page.clock.setFixedTime(new Date(out.controlledUtc));
    page.on('pageerror', (err) => run.pageErrors.push(err.message));
    let allowFixture = false;
    await page.route('**/*', (route) => {
      const url = route.request().url();
      if (url === 'https://unpkg.com/lightweight-charts@4.2.0/dist/lightweight-charts.standalone.production.js') {
        return route.fulfill({ contentType: 'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' }, body: library });
      }
      let decoded = url;
      for (let i = 0; i < 3; i++) { try { decoded = decodeURIComponent(decoded); } catch { break; } }
      const quote = decoded.match(/query[12]\.finance\.yahoo\.com\/v8\/finance\/chart\/([^?&#]+)\?[^#]*?interval=(\w+)/i);
      if (quote) {
        const key = `${quote[1]} ${quote[2]}`;
        const fixture = allowFixture && fixtures[key];
        run.quoteRequests.push({ key, fixture: Boolean(fixture) });
        return fixture ? route.fulfill({ json: fixture, headers: { 'Access-Control-Allow-Origin': '*' } }) : route.abort();
      }
      if (!url.startsWith(`${origin}/`)) return url.startsWith('data:') ? route.continue() : route.abort();
      const path = resolve(repo, `.${decodeURIComponent(new URL(url).pathname)}`);
      const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
      if (path.startsWith(`${repo}${sep}`) && existsSync(path) && statSync(path).isFile()) return route.fulfill({ contentType: types[extname(path)] || 'application/octet-stream', body: readFileSync(path) });
      return route.fulfill({ status: 404 });
    });
    await page.goto(`${origin}/index.html#home`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => window.showPage && document.querySelector('#page-home.active'));
    const ack = page.getByRole('button', { name: '확인했습니다', exact: true });
    if (await ack.isVisible()) await ack.click();
    if (!phone && !await page.locator('body').evaluate((body) => body.classList.contains('dark-theme'))) await page.locator('#sidebar-theme-btn').click();
    if (extended) {
      await relatedCharts(page, run, name);
      await page.close();
      continue;
    }
    await page.locator('#home-index-strip [data-sym="SPY"]').click();
    await page.getByRole('tab', { name: '시장 지수' }).click();
    const fallback = page.locator('#charts-index-grid [data-source="closes"][data-symbol] .trend-chart');
    await page.waitForFunction(() => document.querySelectorAll('#charts-index-grid [data-source="closes"][data-symbol] .trend-chart').length === 4);
    run.fallback = [];
    const observations = await page.evaluate((selector) => [...document.querySelectorAll(selector)].map((node) => {
        const path = node.querySelector('.trend-chart-line').getAttribute('d');
        const dot = node.querySelector('.trend-chart-dot:not([visibility])');
        const card = node.closest('[data-index]');
        return { field: card.dataset.index, points: [...path.matchAll(/[ML]([\d.-]+),([\d.-]+)/g)].length,
          title: card.querySelector('.charts-candle-title').textContent, close: card.querySelector('.charts-candle-close').textContent,
          source: card.querySelector('.charts-candle-name').textContent, dot: [Number(dot.getAttribute('cx')), Number(dot.getAttribute('cy'))],
          range: node.getAttribute('aria-label'), candles: card.querySelectorAll('canvas').length };
      }), '#charts-index-grid [data-source="closes"][data-symbol] .trend-chart');
    for (const observed of observations) {
      const expected = closeSeries(observed.field);
      const last = expected.at(-1);
      const [, month, day] = last.date.split('-').map(Number);
      assert.equal(observed.points, 252);
      assert.equal(observed.close, `${month}/${day} ${Math.round(last.value).toLocaleString('en-US')}`);
      assert.equal(observed.candles, 0);
      run.fallback.push({ ...observed, last });
    }
    run.fallbackAccessibility = await fallback.nth(1).ariaSnapshot();
    const spxCard = page.locator('#charts-index-grid [data-index="spx"][data-source="closes"]');
    await spxCard.evaluate((node) => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
    await capture(fallback.nth(1), `audit-close-${name}`);
    await capture(spxCard, `audit-close-card-${name}`);
    run.theme = await page.locator('body').evaluate((body) => body.classList.contains('dark-theme') ? 'dark' : 'light');

    await page.goto(`${origin}/index.html#fxbond`, { waitUntil: 'domcontentloaded' });
    const curve = page.locator('svg.rates-curve');
    await curve.locator('.rates-curve-prev').waitFor({ timeout: 20000 });
    const snapshot = await page.waitForFunction(() => {
      const svg = document.querySelector('svg.rates-curve');
      if (!svg?.querySelector('.rates-curve-prev')) return false;
      const points = (path) => path.getAttribute('points').split(' ').map((pair) => pair.split(',').map(Number));
      return { viewBox: svg.viewBox.baseVal.width, height: svg.viewBox.baseVal.height, label: svg.getAttribute('aria-label'),
        dates: [...svg.parentElement.querySelectorAll('.rates-curve-key')].map((node) => node.textContent),
        now: points(svg.querySelector('.trend-chart-line')), previous: points(svg.querySelector('.rates-curve-prev')),
        dots: [...svg.querySelectorAll('.rates-curve-dot')].map((dot) => [dot.cx.baseVal.value, dot.cy.baseVal.value]),
        tenors: [...svg.querySelectorAll('.rates-curve-tenor')].map((node) => node.textContent) };
    });
    run.curve = await snapshot.jsonValue();
    const previousDate = '2026-10-22';
    const previous = tenors.map(([id, years]) => {
      const series = macroHistory.series[id];
      const row = series.observations?.find(([date]) => date === previousDate);
      assert.ok(row, `${id}: ${Object.keys(series).join()}`);
      return { id, years, value: row[1] };
    });
    const range = [...current, ...previous].map((point) => point.value);
    const bottom = Math.floor((Math.min(...range) - 0.1) * 10) / 10;
    const top = Math.ceil((Math.max(...range) + 0.1) * 10) / 10;
    const { viewBox, height } = run.curve;
    const projection = ({ years, value }) => [54 + (Math.log(years / (1 / 12)) / Math.log(30 / (1 / 12))) * (viewBox - 78),
      height - 34 - (value - bottom) / (top - bottom) * (height - 52)];
    const error = (actual, points) => {
      assert.equal(actual.length, points.length);
      return Math.max(...points.flatMap((point, i) => projection(point).map((value, axis) => Math.abs(value - actual[i][axis]))));
    };
    run.curve.reference = { currentDate: treasury.observedAt, previousDate, current, previous };
    run.curve.maxViewBoxErrors = [error(run.curve.now, current), error(run.curve.previous, previous), error(run.curve.dots, current)];
    assert.ok(Math.max(...run.curve.maxViewBoxErrors) < 0.001);
    run.curveAccessibility = await curve.ariaSnapshot();
    await capture(curve, `audit-rates-${name}`);
    await furtherStudies(page, run, name, () => { allowFixture = true; });
    await page.close();
  }
} catch (err) {
  out.exception = err.stack;
  process.exitCode = 1;
} finally {
  await browser.close();
  writeFileSync(file(extended ? './rotation-portfolio-results.json' : './remaining-chart-results.json'), `${JSON.stringify(out, null, 2)}\n`);
  console.log(out.exception || out.runs.map(({ name, fallback, curve, studies, rotation, portfolio, pageErrors }) => ({
    name, fallback: fallback?.length, curve: curve?.maxViewBoxErrors, studies: studies?.length,
    rotation: rotation?.map((view) => view.maxError), portfolio: portfolio?.maxError, pageErrors
  })));
}

function exponential(values, period) {
  const first = values.findIndex(Number.isFinite);
  const index = first + period - 1;
  const result = Array(values.length).fill(null);
  result[index] = values.slice(first, index + 1).reduce((sum, value) => sum + value, 0) / period;
  for (let i = index + 1; i < result.length; i++) result[i] = result[i - 1] + (values[i] - result[i - 1]) * 2 / (period + 1);
  return result;
}

async function capture(locator, name) {
  for (let attempt = 0; attempt < 4; attempt++) {
    try { await locator.screenshot({ path: file(`./${name}.png`), timeout: 5000 }); return; }
    catch (err) { if (attempt === 3) throw err; }
  }
}

function relativeIndex(values) {
  const changes = values.slice(1).map((value, i) => value - values[i]);
  const gains = changes.map((v) => Math.max(0, v));
  const losses = changes.map((v) => Math.max(0, -v));
  const average = (series) => series.slice(0, 14).reduce((sum, value) => sum + value, 0) / 14;
  let gain = average(gains), loss = average(losses);
  const result = Array(14).fill(null);
  for (let i = 13; i < changes.length; i++) {
    if (i > 13) { gain += (gains[i] - gain) / 14; loss += (losses[i] - loss) / 14; }
    result.push(gain + loss === 0 ? 50 : 100 * gain / (gain + loss));
  }
  return result;
}

function at(value, anchors) {
  const [[value0, coordinate0], [value1, coordinate1]] = anchors;
  return coordinate0 + (value - value0) * (coordinate1 - coordinate0) / (value1 - value0);
}

async function relatedCharts(page, run, name) {
  await page.goto(`${origin}/index.html#themes`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('#page-themes.active') && /선도 \d/.test(document.querySelector('#rrg-chart-status').textContent));
  await page.locator('#themes-verdict-tabs [data-view="rrg"]').click();
  const chart = page.locator('#rrg-canvas');
  const sectors = ['XLK', 'XLF', 'XLE', 'XLV', 'XLI', 'XLY', 'XLP', 'XLRE', 'XLB', 'XLU', 'XLC'];
  const snapshot = json(inputs[1]).rotationHistory;
  const detail = json(inputs[4]);
  run.rotation = [];
  for (const [trailControl, sessions] of [['off', 0], ['long', 10]]) {
    await page.locator(`#rrg-trail-tabs [data-trail="${trailControl}"]`).click();
    await page.waitForFunction(() => document.querySelector('#rrg-canvas')?.__auditDraw?.filter(([command, , , radius]) => command === 'arc' && radius >= 5).length === 11);
    const drawn = await chart.evaluate((node) => {
      const ticks = node.__auditDraw.filter(([method, value]) => method === 'fillText' && /^\d+(\.\d+)?$/.test(value));
      const yAxisX = ticks.reduce((left, [, , x]) => Math.min(left, x), Infinity);
      return {
        xAxis: ticks.filter(([, , x]) => x !== yAxisX).map(([, value, x]) => [Number(value), x]),
        yAxis: ticks.filter(([, , x]) => x === yAxisX).map(([, value, , y]) => [Number(value), y - 3]),
        dots: node.__auditDraw.filter(([command, , , radius]) => command === 'arc' && radius >= 5).map(([, x, y]) => [x, y]),
        firstTrail: node.__auditDraw.filter(([command, , , radius]) => command === 'arc' && radius === 2).map(([, x, y]) => [x, y]),
      };
    });
    const data = sectors.map((symbol) => {
      const current = snapshot.items[symbol];
      const firstTrail = sessions ? detail.items[symbol].trail.filter((point) => point.sessionDate < current.sessionDate).slice(-sessions)[0] : null;
      return { symbol, current: [current.rsRatio, current.rsMomentum], firstTrail: firstTrail ? [firstTrail.rsRatio, firstTrail.rsMomentum] : null };
    });
    const distances = [];
    for (const [field, observed] of [['current', drawn.dots], ['firstTrail', drawn.firstTrail]]) {
      const expected = data.filter((sector) => sector[field]);
      assert.equal(observed.length, expected.length, field);
      const unmatched = [...observed];
      for (const sector of expected) {
        const [x, y] = sector[field];
        const point = [at(x, drawn.xAxis), at(y, drawn.yAxis)];
        const index = unmatched.findIndex(([ox, oy]) => Math.hypot(point[0] - ox, point[1] - oy) < 0.01);
        assert.ok(index >= 0, `${field} ${sector.symbol} expected ${point}`);
        const [match] = unmatched.splice(index, 1);
        distances.push(Math.hypot(point[0] - match[0], point[1] - match[1]));
      }
    }
    run.rotation.push({ trailControl, sessions, asOf: snapshot.latestCompletedSession, drawn, data,
      maxError: Math.max(...distances), accessibility: await chart.ariaSnapshot() });
  }
  await chart.evaluate((node) => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await capture(chart, `audit-rrg-${name}`);

  await page.goto(`${origin}/index.html#portfolio`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('#page-portfolio.active[data-pf-empty="true"]'));
  await page.locator('#page-portfolio button[data-action="_aioTogglePortfolioEntry"]:visible').first().click();
  await page.locator('#pf-add-ticker').fill('AAPL');
  await page.locator('#pf-add-qty').fill('3');
  await page.locator('#pf-add-cost').fill('200');
  await page.locator('#page-portfolio button[data-action="addPortfolioPosition"]').click();
  const trend = page.locator('#pf-value-trend .trend-chart');
  await trend.waitFor();
  const sourceRows = json(inputs[5]);
  const basisDay = sourceRows.data.SPY.factorSessionDate || sourceRows.factorSessionDateByMarket.US;
  const closes = buildCloseSeries(history, 'spx', { through: basisDay });
  const windows = [['ret12m', 252], ['ret6m', 126], ['ret3m', 63], ['ret1m', 21], ['ret5d', 5], ['ret1d', 1]];
  const expected = [...windows.map(([key, n]) => ({
    date: sessionPointBack(closes, n)?.date,
    book: 100 * ((1 + sourceRows.data.AAPL.ret12m / 100) / (1 + sourceRows.data.AAPL[key] / 100) - 1),
    index: 100 * ((1 + sourceRows.data.SPY.ret12m / 100) / (1 + sourceRows.data.SPY[key] / 100) - 1)
  })), { date: basisDay, book: sourceRows.data.AAPL.ret12m, index: sourceRows.data.SPY.ret12m }];
  const rendered = await trend.evaluate((svg) => {
    const points = (selector) => [...svg.querySelector(selector).getAttribute('d').matchAll(/[ML]([\d.-]+),([\d.-]+)/g)].map((match) => match.slice(1).map(Number));
    const baseline = svg.querySelector('.trend-chart-baseline');
    return {
      x: ['x1', 'x2'].map((axis) => Number(baseline.getAttribute(axis))),
      y: [...svg.querySelectorAll('.trend-chart-axis')].filter((axis) => axis.getAttribute('text-anchor') === 'end')
        .map((axis) => [Number.parseFloat(axis.textContent.replace('−', '-')), Number(axis.getAttribute('y')) - 4]),
      book: points('.trend-chart-line'), index: points('.trend-chart-guide'),
      lead: svg.closest('#pf-value-trend').querySelector('.pf-trend-lead').innerText
    };
  });
  const xAnchors = [[Date.parse(expected[0].date), rendered.x[0]], [Date.parse(basisDay), rendered.x[1]]];
  const distances = [];
  for (const key of ['book', 'index']) {
    assert.equal(rendered[key].length, expected.length);
    for (const [i, { date, [key]: value }] of expected.entries()) {
      const [x, y] = rendered[key][i];
      distances.push(Math.abs(x - at(Date.parse(date), xAnchors)), Math.abs(y - at(value, rendered.y)));
    }
  }
  const maxError = Math.max(...distances);
  assert.ok(maxError < 0.06, `portfolio expected plot coordinates, maxError=${maxError}`);
  run.portfolio = { basisDay, expected, rendered, maxError, accessibility: await trend.ariaSnapshot() };
  await page.locator('.aio-toast').filter({ hasText: 'AAPL 포지션 추가 완료' }).waitFor({ state: 'hidden' });
  await trend.evaluate((node) => node.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await capture(trend, `audit-portfolio-${name}`);
  assert.deepEqual(run.pageErrors, []);
}

async function furtherStudies(page, run, name, enableFixtures) {
  enableFixtures();
  await page.goto(`${origin}/index.html?auditStudy=1#technical?sym=AAPL`, { waitUntil: 'domcontentloaded' });
  for (const id of ['rsi', 'macd']) await page.locator(`#stock-chart-layers [data-layer="${id}"]`).click();
  const panes = page.locator('.stock-chart-pane');
  await panes.nth(1).waitFor();
  const direct = fixtures['AAPL 1d'].chart.result[0];
  const values = direct.indicators.quote[0].close;
  const dates = direct.timestamp.map((second) => new Date(second * 1000).toISOString().slice(0, 10));
  const fast = exponential(values, 12), slow = exponential(values, 26);
  const line = slow.map((value, i) => value == null ? null : fast[i] - value);
  const signal = exponential(line, 9);
  const hist = signal.map((value, i) => value == null ? null : line[i] - value);
  const rsi = relativeIndex(values);
  const actual = await panes.evaluateAll((nodes) => nodes.map((node) => {
    const { series } = window.__paneCharts.get(node);
    return { label: node.querySelector('.stock-chart-pane-label').textContent, canvases: node.querySelectorAll('canvas').length,
      series: series.map(({ key, plotted }) => ({ key, points: plotted.data().map(({ time, value }) => ({ time, value })) })) };
  }));
  const expectedFor = [[rsi], [hist, line, signal]];
  run.studies = actual.flatMap((pane, index) => pane.series.map(({ key, points }, seriesIndex) => {
    const expected = expectedFor[index][seriesIndex].flatMap((value, i) => value == null ? [] : [{ time: dates[i], value }]);
    assert.equal(points.length, expected.length);
    assert.ok(points.every((point, i) => point.time === expected[i].time));
    const maxError = Math.max(...points.map(({ value }, i) => Math.abs(value - expected[i].value)));
    assert.ok(maxError < 1e-9);
    return { label: pane.label, canvases: pane.canvases, key, points: points.length, first: points[0], last: points.at(-1), maxError };
  }));
  for (const [index, id] of ['rsi', 'macd'].entries()) {
    const pane = panes.nth(index);
    await pane.scrollIntoViewIfNeeded();
    const painted = await page.waitForFunction((i) => {
      const node = document.querySelectorAll('.stock-chart-pane')[i];
      const colors = new Map();
      for (const canvas of node.querySelectorAll('canvas')) {
        if (!canvas.width || !canvas.height) continue;
        const image = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
        for (let pixel = 0; pixel < image.length; pixel += 4) {
          const [red, green, blue, alpha] = [image[pixel], image[pixel + 1], image[pixel + 2], image[pixel + 3]];
          if (alpha === 255 && Math.max(red, green, blue) - Math.min(red, green, blue) >= 75) {
            const color = [red, green, blue].join(',');
            colors.set(color, 1 + (colors.get(color) || 0));
          }
        }
      }
      const counts = [...colors].filter(([, count]) => count >= 25).sort((a, b) => b[1] - a[1]);
      return counts.length ? counts.slice(0, 8) : false;
    }, index);
    (run.painted ??= {})[id] = await painted.jsonValue();
    await capture(pane, `audit-${id}-${name}`);
  }
  run.accessibilityTree = await page.locator('#stock-chart-section').ariaSnapshot();
  const rsiButton = page.locator('#stock-chart-layers [data-layer="rsi"]');
  assert.equal(await rsiButton.getAttribute('aria-pressed'), 'true');
  await rsiButton.click();
  assert.equal(await rsiButton.getAttribute('aria-pressed'), 'false');
  assert.equal(await panes.count(), 1);
  run.rsiOff = true;
  assert.deepEqual(run.pageErrors, []);
}
