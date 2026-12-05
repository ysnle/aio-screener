import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const [root, data, output] = process.argv.slice(2);
const { startLocalServer, closeAll } = await import(pathToFileURL(resolve(root, 'scripts/lib/browser-gate.mjs')).href);
const report = { revision: 'e4a17715db36dc9db2528dcdc3b3509af013ee09', data: 'a85b4eb5b59f210387daf032087facf533821275',
  simulatedClock: '2026-12-03T14:54:00Z', views: [], renderer: null, errors: [] };
let browser, server;
try {
  server = await startLocalServer(0, { label: 'greenfield-portfolio-valuation', env: { AIO_BROWSER_CLOCK_AT: report.simulatedClock, AIO_BROWSER_DATA_ROOT: resolve(data) } });
  browser = await chromium.launch();
  const origin = 'http://127.0.0.1:' + server.port;
  for (const viewport of [{ width: 1440, height: 950 }, { width: 390, height: 844 }]) {
    for (const costCurrency of ['USD', 'JPY']) {
      const context = await browser.newContext({ viewport, locale: 'ko-KR', serviceWorkers: 'block', hasTouch: viewport.width < 500 });
      try {
        await context.addInitScript((currency) => {
          localStorage.setItem('aio_disclaimer_ack_v1', '1');
          localStorage.setItem('aio_portfolio_vault_optout', '1');
          localStorage.setItem('aio_portfolio_base_currency', 'KRW');
          localStorage.setItem('aio_portfolio_cash_balances', JSON.stringify([{ currency: 'USD', amount: 100 }]));
          localStorage.setItem('aio_portfolio_data', JSON.stringify([{ ticker: 'AAPL', qty: 1, cost: currency === 'JPY' ? 9000 : 100,
            currency: 'USD', costCurrency: currency }]));
        }, costCurrency);
        const page = await context.newPage();
        const pageErrors = [];
        page.on('pageerror', (error) => pageErrors.push(error.message));
        await page.route('**/*', (route) => route.request().url().startsWith(origin + '/') ? route.continue() : route.abort());
        await page.goto(origin + '/index.html#portfolio', { waitUntil: 'domcontentloaded', timeout: 20000 });
        await page.waitForFunction(() => {
          const surface = window._aioPortfolioSurface;
          return surface?.rows?.[0]?.price > 0 && surface?.appFxDate === '2026-12-02' && surface?.cash > 0;
        }, null, { timeout: 30000 });
        const observed = await page.evaluate(() => {
          const surface = window._aioPortfolioSurface;
          const row = surface.rows[0];
          const read = (id) => document.getElementById(id)?.innerText || null;
          const holding = document.querySelector('tr[data-holding="AAPL"]');
          return { route: location.hash, renderer: document.getElementById('page-portfolio')?.dataset.aioArchitectureRenderer,
            hero: read('pf-total-value'), cashHero: read('pf-cash-hero'), currencyText: read('pf-currency-note'), pnlText: read('pf-total-pnl-pct'),
            trendText: read('pf-value-trend'), table: holding?.innerText || null, cash: surface.cash,
            valuation: surface.positionValue, assets: surface.totalAssets, cost: surface.totalCost, pnl: surface.totalPnl,
            row: { symbol: row.symbol, price: row.price, value: row.value, unit: row.valueUnit, date: row.closeDate, source: row.sourceKind },
            valuationState: surface.valuationState, currencyState: surface.currencyState };
        });
        assert.equal(observed.renderer, 'native');
        assert.equal(observed.row.symbol, 'AAPL');
        assert.equal(observed.cash, 132748);
        if (costCurrency === 'USD') {
          assert.equal(observed.row.unit, 'KRW');
          assert.ok(Math.abs(observed.valuation - observed.row.price * 1327.48) < 1e-6);
          assert.ok(Math.abs(observed.assets - observed.valuation - observed.cash) < 1e-6);
        } else {
          assert.equal(observed.row.unit, 'USD');
          assert.equal(observed.valuation, null);
          assert.equal(observed.assets, null);
          assert.match(observed.currencyText, /환산 없어 합계 보류/);
        }
        assert.deepEqual(pageErrors, []);
        report.views.push({ viewport, costCurrency, observed });

        if (viewport.width === 1440 && costCurrency === 'USD') {
          await page.waitForFunction(async () => !!(await import('/src/ui/components/portfolio-read.js')).loadedSp500Weights(), null, { timeout: 15000 });
          report.renderer = await page.evaluate(async () => {
            const { renderPortfolioLens, loadedSp500Weights } = await import('/src/ui/components/portfolio-read.js');
            const { portfolioCheckLines, portfolioCheckModel } = await import('/src/ai/context/portfolio-check-lines.js');
            const draw = (symbol) => {
              const doc = document.implementation.createHTMLDocument('portfolio ETF');
              doc.body.innerHTML = '<section id="pf-checks"><div class="pf-checks-fold"></div></section>';
              const surface = { rows: [{ symbol, value: 100, sector: 'ETF' }, { symbol: 'NVDA', value: 100, sector: 'Information Technology' }] };
              const lens = renderPortfolioLens({ documentRef: doc, root: window, surface });
              const cards = [...doc.querySelectorAll('.pf-reading-card')].map((node) => node.textContent);
              const chat = portfolioCheckModel({ SCREENER_DB: [{ sym: symbol, sector: 'ETF', index: 'ETF' },
                { sym: 'NVDA', sector: 'Information Technology' }],
                _aioPortfolioScreenFacts: () => ({ surface, sp500: loadedSp500Weights() }) });
              const aiEtfLine = portfolioCheckLines(chat).find((line) => line.startsWith('- ETF 속 겹침'));
              return { available: lens.available, lookThrough: lens.lookThrough?.trackers || null,
                overlapCard: cards.find((card) => card.includes('ETF 속까지 본 상위 종목')) || null,
                aiEtfLine };
            };
            return { weightsDate: loadedSp500Weights().asOf, SPLG: draw('SPLG'), SPYM: draw('SPYM') };
          });
          assert.ok(report.renderer.SPLG.overlapCard);
          assert.equal(report.renderer.SPYM.overlapCard, null);
          assert.match(report.renderer.SPLG.aiEtfLine, /53\.0%/);
          assert.match(report.renderer.SPYM.aiEtfLine, /보유하지 않았다/);
        }
      } catch (error) {
        report.errors.push({ viewport, costCurrency, error: error.stack });
      } finally {
        await context.close();
      }
    }
  }
} catch (error) {
  report.errors.push({ error: error.stack });
} finally {
  writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
  await closeAll({ browser, server });
}
if (report.errors.length) process.exitCode = 1;
