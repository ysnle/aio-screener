import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const [root, overlay, source, output] = process.argv.slice(2);
const { startLocalServer, closeAll } = await import(pathToFileURL(resolve(root, 'scripts/lib/browser-gate.mjs')).href);
const lwc = readFileSync(resolve(root, '_artifacts/entity-quality-20261012/browser-lightweight-charts.js'));
assert.equal(createHash('sha384').update(lwc).digest('base64'), 'OK7vELvjHdhUFi31JYioPIcRHTROLdcDa6ZsNWgvgLaKj+9JqhU0Ad8g4wz3CXjA');
const sndk = JSON.parse(readFileSync(resolve(source, 'SNDK-current-yahoo.json'), 'utf8'));
const evidence = { codeRevision: 'e4a17715db36dc9db2528dcdc3b3509af013ee09', dataRevision: '718807a9fc4dfa1966b47e108d1c999cd303ce07',
  simulatedClock: '2026-12-03T14:24:00Z', views: [], componentCases: {}, errors: [] };
let browser, server;
try {
  server = await startLocalServer(0, { label: 'greenfield-chart-consumers', env: { AIO_BROWSER_CLOCK_AT: evidence.simulatedClock, AIO_BROWSER_DATA_ROOT: resolve(overlay) } });
  const base = 'http://127.0.0.1:' + server.port;
  browser = await chromium.launch();
  const captureView = async (viewport) => {
    const context = await browser.newContext({ viewport, serviceWorkers: 'block', locale: 'ko-KR', hasTouch: viewport.width < 500 });
    const page = await context.newPage();
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    let deliveries = 0;
    await context.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
    await page.route('**/*', (route) => {
      const url = route.request().url();
      if (url.startsWith(base + '/')) return route.continue();
      if (url.startsWith('https://unpkg.com/lightweight-charts@4.2.0/')) return route.fulfill({ contentType: 'text/javascript', body: lwc });
      let decoded = url;
      for (let index = 0; index < 3; index += 1) try { decoded = decodeURIComponent(decoded); } catch { break; }
      if (/finance\.yahoo\.com\/v8\/finance\/chart\/SNDK\?[^#]*?interval=1d\b/i.test(decoded)) {
        deliveries += 1;
        return route.fulfill({ json: sndk, headers: { 'Access-Control-Allow-Origin': '*' } });
      }
      return route.abort();
    });
    try {
      await page.goto(base + '/index.html#charts?sym=SNDK', { waitUntil: 'domcontentloaded', timeout: 20000 });
      await page.waitForFunction(() => document.querySelector('#stock-chart-status')?.innerText.includes('$90.07'), null, { timeout: 25000 });
      await page.waitForFunction(() => document.querySelector('#stock-chart-canvas canvas')?.getBoundingClientRect().width > 0, null, { timeout: 15000 });
      const chart = await page.evaluate(() => {
        const host = document.getElementById('stock-chart-canvas');
        const analysis = window.__aioStockChartAnalysis?.analysis;
        return { title: document.getElementById('stock-chart-title').innerText, status: document.getElementById('stock-chart-status').innerText,
          canvas: { width: host.clientWidth, height: host.clientHeight, count: host.querySelectorAll('canvas').length, label: host.getAttribute('aria-label') },
          asOf: analysis?.asOf || null, close: analysis?.last?.close, previous: analysis?.prev?.close, dayPct: analysis?.dayChangePct };
      });
      assert.match(chart.status, /2026-12-02 종가 \$90\.07 \(-4\.05%\)/);
      const displaySettings = page.locator('#stock-chart-controls-open');
      const controls = page.locator('#stock-chart-controls-panel');
      await page.locator('[data-layer="rsi"]').waitFor({ state: 'attached', timeout: 15000 });
      await displaySettings.focus();
      await displaySettings.press('Enter');
      assert.equal(await displaySettings.getAttribute('aria-expanded'), 'true');
      const studyIds = ['ema821', 'rsi', 'macd', 'divergence', 'fib', 'bands', 'vcp', 'signals', 'rs', 'levels'];
      for (const id of studyIds) {
        const button = controls.locator(`[data-layer="${id}"]`);
        await button.press('Space', { timeout: 15000 });
        assert.equal(await button.getAttribute('aria-pressed'), 'true', id);
      }
      const studiesEnabled = await page.evaluate(() => ({
        controls: [...document.querySelectorAll('#stock-chart-controls-panel [data-layer]')].map((button) => ({
          id: button.dataset.layer, name: button.textContent, pressed: button.getAttribute('aria-pressed')
        })),
        facts: [...document.querySelectorAll('#stock-chart-reads [data-fact]')].map((node) => ({
          id: node.dataset.fact, text: node.textContent, title: node.title
        })),
        studyPanes: [...document.querySelectorAll('.stock-chart-pane')].map((node) => ({
          label: node.querySelector('.stock-chart-pane-label')?.textContent, canvases: node.querySelectorAll('canvas').length
        })),
        canvases: document.querySelectorAll('#stock-chart-canvas canvas').length
      }));
      assert.ok(studiesEnabled.studyPanes.some((pane) => pane.label?.startsWith('RSI 14') && pane.canvases > 0));
      assert.ok(studiesEnabled.studyPanes.some((pane) => pane.label?.startsWith('MACD') && pane.canvases > 0));
      await displaySettings.press('Enter');
      assert.equal(await displaySettings.getAttribute('aria-expanded'), 'false');
      const mirrored = page.locator('#stock-chart-active button').filter({ hasText: /^RSI$/ });
      await mirrored.press('Space');
      assert.equal(await controls.locator('[data-layer="rsi"]').getAttribute('aria-pressed'), 'false');
      const studies = { enabled: studiesEnabled, rsiOffUsingMirror: true, nextFocus: await page.evaluate(() => document.activeElement?.textContent) };
      await page.locator('#stock-chart-context').click({ timeout: 12000 });
      await page.waitForFunction(() => document.querySelector('#ticker-hero-spark')?.getAttribute('aria-label')?.includes('90.07'), null, { timeout: 18000 });
      const ticker = await page.evaluate(() => {
        const hero = document.getElementById('ticker-hero-price');
        const year = document.getElementById('ticker-hero-spark');
        return { hero: hero?.innerText, heroDataset: hero ? { ...hero.dataset } : null, year: year.getAttribute('aria-label'),
          yearWidth: year.clientWidth, role: year.getAttribute('role'), svg: year.querySelector('svg')?.getAttribute('viewBox') };
      });
      assert.match(ticker.year, /SNDK 1년 종가.*90\.07/);
      const ai = await page.evaluate(async () => {
        const { buildPriceVisual } = await import('/src/ui/components/ai-answer-visuals.js');
        const { STOCK_TOOLS } = await import('/src/ai/tools/stock-tools.js');
        const { requestDailyChartPayload } = await import('/src/data/daily-chart-bars.js');
        const { completedSettledBars } = await import('/src/data/settled-daily-bars.js');
        const visual = await buildPriceVisual({ documentRef: document, root: window, symbol: 'SNDK' });
        const direct = await window._aioFetchYahooChartData('SNDK','2y','1d');
        const held = await requestDailyChartPayload(window, 'SNDK');
        const report = (item) => ({ symbol: item?.meta?.symbol || null, stamps: item?.timestamps?.length || 0,
          completed: completedSettledBars(window, 'SNDK', item).bars.length, last: completedSettledBars(window, 'SNDK', item).bars.at(-1)?.time || null });
        const age = STOCK_TOOLS.find((item) => item.name === 'price_history');
        const tool = await age.run({ symbol: 'SNDK', from: '2026-11-02', to: '2026-12-02' }, { root: window, now: Date.now() });
        const usingHeld = await buildPriceVisual({ documentRef: document, root: { _aioFetchYahooChartData: async () => held }, symbol: 'SNDK' });
        return { caption: visual?.querySelector('figcaption')?.innerText || visual?.querySelector('figcaption')?.textContent || null,
          figureRole: visual?.querySelector('svg')?.getAttribute('role'), aria: visual?.querySelector('svg')?.getAttribute('aria-label'),
          toolHeader: tool.text?.split('\n').slice(0, 2), toolError: tool.error || null, asOf: tool.asOf,
          providerType: typeof window._aioFetchYahooChartData, direct: report(direct), shared: report(held),
          captionUsingSharedPayload: usingHeld?.querySelector('figcaption')?.textContent || null };
      });
      assert.ok(deliveries > 0);
      assert.deepEqual(pageErrors, []);
      assert.equal(ai.asOf, '2026-12-02 종가');
      assert.match(ai.captionUsingSharedPayload, /2026-12-02 종가 90\.07/);
      evidence.views.push({ viewport, chart, ticker, ai, studies, priceFixtureDeliveries: deliveries });
      if (viewport.width < 500) return;

      evidence.componentCases = await page.evaluate(async () => {
        const { renderTickerYearLine } = await import('/src/ui/components/ticker-year-line.js');
        const { buildRelativeVisual, buildPriceVisual } = await import('/src/ui/components/ai-answer-visuals.js');
        const { yearCloseRead } = await import('/src/domain/technical/market-charts.js');
        const { completedDailyBars } = await import('/src/data/daily-chart-bars.js');
        const { priceFactorRow, priceHistoryFromRows, dailyRowsFromYahooChart } = await import('/src/domain/screener/price-factors.js');
        const days = [];
        for (let day = Date.parse('2026-07-20T14:30:00Z'); days.length < 83; day += 86400000) if (![0,6].includes(new Date(day).getUTCDay())) days.push(day / 1000);
        const create = (symbol, { base = 100, drift = 0.1, div = 0, holes = [], zone = 'America/New_York' } = {}) => {
          const closes = days.map((_, i) => holes.includes(i) ? null : base + i * drift);
          const highs = closes.map((value) => value == null ? null : value + 1), lows = closes.map((value) => value == null ? null : value - 1);
          const adjusted = closes.map((value, i) => i < 60 && value != null ? value * (1 - div) : value);
          const data = { meta: { symbol, exchangeTimezoneName: zone, currency: zone === 'Asia/Seoul' ? 'KRW' : 'USD' }, timestamps: days, closes,
            opens: closes, highs, lows, volumes: days.map(() => 300000), adjustedCloses: adjusted };
          const history = { meta: data.meta, timestamp: days, indicators: { quote: [{ close: closes, high: highs, low: lows, volume: data.volumes }], adjclose: [{ adjclose: adjusted }] } };
          return { data, history };
        };
        const fixture = create('NVDA', { div: 0.04 });
        const peer = create('WMT', { base: 130, drift: 0.12, holes: [72] });
        const symbolPublic = ['NVDA','WMT'];
        const compareRoot = { _aioFetchYahooChartData: async (symbol) => ({ NVDA: fixture.data, WMT: peer.data })[symbol] };
        const figure = await buildRelativeVisual({ documentRef: document, root: compareRoot, symbols: symbolPublic });
        const left = new Map(fixture.data.timestamps.slice(-64).map((stamp, i) => [stamp, fixture.data.closes.slice(-64)[i]]));
        const right = new Map(peer.data.timestamps.flatMap((stamp, i) => peer.data.closes[i] == null ? [] : [[stamp, peer.data.closes[i]]]).slice(-64));
        const common = [...left.keys()].filter((epoch) => right.has(epoch));
        const rawPair = (left.get(common.at(-1)) / left.get(common[0]) - 1) * 100;
        const producer = priceFactorRow(priceHistoryFromRows('NVDA', dailyRowsFromYahooChart(fixture.history), { nowMs: Date.now() }));
        const relative = { title: figure.querySelector('.aav-head').textContent, caption: figure.querySelector('figcaption').textContent,
          legend: [...figure.querySelector('.aav-legend').children].map((node) => node.textContent),
          commonDates: common.length, rawPair, screenerAdjusted63: producer.ret3m };
        const host = document.createElement('div');
        document.body.append(host);
        let retries = 0, deliver = false;
        const wait = () => new Promise((done) => setTimeout(done, 30));
        const reopenRoot = { _aioFetchYahooChartData: async () => { retries += 1; return deliver ? fixture.data : null; } };
        const render = (symbol) => renderTickerYearLine(document, host, { root: reopenRoot, symbol, money: (value) => String(value) });
        render('NVDA');
        await wait();
        const first = { hidden: host.hidden, reads: retries };
        deliver = true;
        render('NVDA');
        await wait();
        const retrySame = { hidden: host.hidden, reads: retries };
        render('');
        render('NVDA');
        await wait();
        const afterReset = { hidden: host.hidden, reads: retries, label: host.getAttribute('aria-label') };
        host.remove();

        const korean = create('005930.KS', { base: 70000, drift: 50, zone: 'Asia/Seoul' });
        const naver = korean.data.timestamps.map((epoch, i) => ({ date: new Date(epoch * 1000).toISOString().slice(0, 10),
          open: korean.data.opens[i], close: korean.data.closes[i], high: korean.data.highs[i], low: korean.data.lows[i], volume: 300000 }));
        const koreaRoot = { _aioFetchYahooChartData: async () => null, fetchKrDailyCandles: async () => naver };
        const chartResult = await completedDailyBars(koreaRoot, '005930.KS', null);
        const fromKorean = await buildPriceVisual({ documentRef: document, root: koreaRoot, symbol: '005930.KS' });
        const kr = { nativeChartBars: chartResult.bars.length, chartSource: chartResult.payload.transport, aiVisualAvailable: !!fromKorean };
        const report = yearCloseRead(chartResult.bars);
        const { attachChartDrawings } = await import('/src/ui/components/stock-chart-drawings.js');
        const { anchoredVwap } = await import('/src/domain/technical/chart-drawings.js');
        const drawingDocument = document.implementation.createHTMLDocument('AVWAP');
        for (const id of ['stock-chart-controls-draw', 'stock-chart-reads']) {
          const node = drawingDocument.createElement('div');
          node.id = id;
          drawingDocument.body.append(node);
        }
        const drawingBars = Array.from({ length: 25 }, (_, i) => ({
          time: new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10),
          open: 100, high: i === 0 ? 130 : 102, low: 98, close: 100, volume: i === 1 ? null : 100
        }));
        const chartTransport = [];
        const chartMock = { addLineSeries(options) {
          return { setData(points) { chartTransport.push({ title: options.title, points }); } };
        }, removeSeries() {} };
        attachChartDrawings({ doc: drawingDocument, root: {}, sym: 'AIO-SYNTH-STUDY', instance: { chart: chartMock, candles: {} },
          analysis: { bars: drawingBars }, price: (x) => x.toFixed(2) });
        const vwapToggle = [...drawingDocument.querySelectorAll('button')].find((button) => button.textContent === '앵커 VWAP');
        if (vwapToggle.getAttribute('aria-pressed') === 'false') vwapToggle.click();
        const draw = chartTransport.find((row) => row.title === 'AVWAP·고점');
        const avwap = { missingAt: drawingBars[1].time, missingInDomain: anchoredVwap(drawingBars, 0)[1],
          pointsSent: draw.points.slice(0, 2), whitespacePointSent: draw.points.some((point) => point.time === drawingBars[1].time) };
        const { attachChartCompare } = await import('/src/ui/components/stock-chart-compare.js');
        const compareDocument = document.implementation.createHTMLDocument('Comparisons');
        for (const id of ['stock-chart-controls-compare', 'stock-chart-reads']) {
          const node = compareDocument.createElement('div');
          node.id = id;
          compareDocument.body.append(node);
        }
        const peerFixture = create('SPY', { base: 100 }).data;
        const { bars: compareBase } = await completedDailyBars({}, 'AIO-SYNTH-COMPARE', peerFixture);
        const pending = [], series = new Set();
        const compareChart = { addLineSeries(options) {
          const line = { title: options.title, points: [], setData(points) { this.points = points; } };
          series.add(line);
          return line;
        }, removeSeries(line) { series.delete(line); } };
        const deferredCompareRoot = { _aioFetchYahooChartData: () => new Promise((done) => pending.push(done)) };
        attachChartCompare({ doc: compareDocument, root: deferredCompareRoot, sym: 'AIO-SYNTH-COMPARE', instance: { chart: compareChart },
          analysis: { bars: compareBase } });
        const pick = [...compareDocument.querySelectorAll('button')].find((button) => button.textContent === 'SPY');
        const chartState = () => ({
          lines: [...series].map((line) => ({ title: line.title, points: line.points.length })),
          pressed: pick.getAttribute('aria-pressed'),
          tableRows: compareDocument.querySelectorAll('tbody tr').length
        });
        pick.click(); // Add while its read is still pending.
        pick.click(); // Remove before the provider responds.
        pick.click(); // Add the same choice before the first read resolves.
        await wait();
        const requests = pending.length;
        for (const complete of pending) complete(peerFixture);
        await wait();
        const afterReads = chartState();
        pick.click();
        await wait();
        const compareReopen = { requests, afterReads, afterRemove: chartState() };
        return { relative, tickerRecovery: { first, retrySame, afterReset, availableCloses: report.series.length }, krFallback: kr, avwap, compareReopen };
      });
      const cases = evidence.componentCases;
      assert.ok(cases.relative.legend[0].includes(cases.relative.rawPair.toFixed(1)));
      assert.equal(cases.krFallback.nativeChartBars, 83);
      assert.equal(cases.krFallback.aiVisualAvailable, false);
      assert.deepEqual(cases.tickerRecovery.retrySame, cases.tickerRecovery.first);
      assert.equal(cases.tickerRecovery.afterReset.hidden, false);
      assert.equal(cases.avwap.missingInDomain, null);
      assert.equal(cases.avwap.whitespacePointSent, false);
      assert.equal(cases.compareReopen.requests, 2);
      assert.equal(cases.compareReopen.afterReads.lines.length, 2);
      assert.equal(cases.compareReopen.afterRemove.pressed, 'false');
      assert.equal(cases.compareReopen.afterRemove.tableRows, 0);
      assert.equal(cases.compareReopen.afterRemove.lines.length, 1);
    } finally {
      await context.close();
    }
  };
  for (const viewport of [{ width: 1440, height: 950 }, { width: 390, height: 844 }]) {
    try { await captureView(viewport); } catch (error) { evidence.errors.push({ viewport, error: error.stack }); }
  }
} catch (error) {
  evidence.errors.push({ error: error.stack });
} finally {
  writeFileSync(output, JSON.stringify(evidence, null, 2) + '\n');
  await closeAll({ browser, server });
}
if (evidence.errors.length) process.exitCode = 1;
