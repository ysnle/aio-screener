import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const [output] = process.argv.slice(2);
assert.ok(output, 'usage: node <script> <output>');
const site = 'https://ysnle.github.io/aio-screener';
const report = { capturedAt: new Date().toISOString(), artifacts: {}, views: [] };
const browser = await chromium.launch();
const digest = (body) => createHash('sha256').update(body).digest('hex');
const shape = (data) => ({ revision: data?.revision || null, generatedAt: data?.generatedAt || null,
  quotes: data?.quotes?.length ?? null, evidenceQuotes: data?.evidenceQuotes?.length ?? null, quality: data?.quality || null });
const routes = {
  home: { required: '정규장|종가|코스피', find: '원/달러|WTI|코스피|코스닥|S&P 500|선물|정규장|종가|관측' },
  briefing: { required: '브리핑|변화', find: 'WTI|코스피|코스닥|S&P 500|선물|정규장|종가|관측|거래 중' },
  signal: { required: '신용|변동성', find: '변동성|VIX|10년|정규장|종가' },
  fxbond: { required: '국채|환율', find: '국채|달러|환율|시장 종가|10년|원화' },
  charts: { required: '나스닥|코스피|S&P', find: '나스닥|코스피|코스닥|러셀|S&P|SOXX|종가|확정' },
};

async function get(context, file) {
  const response = await context.request.get(`${site}/${file}?quoteAudit=${Date.now()}`, { timeout: 18000 });
  assert.equal(response.status(), 200, file);
  const body = await response.body();
  return { status: response.status(), digest: digest(body), row: JSON.parse(body) };
}

try {
  for (const viewport of [{ width: 1440, height: 950 }, { width: 390, height: 844 }]) {
    for (const mode of ['production-route', 'durable-at-fixed-clock']) {
      const context = await browser.newContext({ viewport, locale: 'ko-KR', hasTouch: viewport.width < 500,
        serviceWorkers: 'block', extraHTTPHeaders: { 'cache-control': 'no-cache' } });
      const view = { viewport, mode, stage: 'setup', requests: [], errors: [], routes: {} };
      report.views.push(view);
      try {
        await context.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
        const { row: config } = await get(context, 'public-config.json');
        const fast = config.marketData.fastQuotes;
        const fastUrl = new URL(fast.quotesPath, fast.baseUrl).href;
        const { row: deployment } = await get(context, 'deployment.json');
        view.deployment = { sourceSha: deployment.sourceSha, appRevision: deployment.appRevision, run: deployment.deploymentRunId };
        if (!report.artifacts.durable) {
          const { row, ...meta } = await get(context, 'public-data/market-snapshot.json');
          report.artifacts.durable = { ...meta, ...shape(row) };
          const state = await get(context, 'public-data/market-snapshot-status.json');
          report.artifacts.status = { status: state.status, digest: state.digest, ...state.row };
          report.artifacts.fastConfig = fast;
        }
        const page = await context.newPage();
        if (mode === 'durable-at-fixed-clock') await page.clock.setFixedTime(new Date('2026-12-05T06:26:04Z'));
        page.on('pageerror', (error) => view.errors.push(error.message));
        page.on('response', async (response) => {
          const url = response.url();
          const key = url.startsWith(fastUrl) ? 'fast' : url.includes('/public-data/market-snapshot.json') ? 'durable' : null;
          if (!key) return;
          const item = { key, status: response.status() };
          view.requests.push(item);
          try { const body = await response.body(); Object.assign(item, { digest: digest(body), ...shape(JSON.parse(body)) }); } catch { /* non-JSON or aborted response */ }
        });
        await page.route('**/*', (route) => {
          const { method, url } = { method: route.request().method(), url: route.request().url() };
          if (method === 'GET' && (url.startsWith(`${site}/`) || (mode === 'production-route' && url.startsWith(fastUrl)))) return route.continue();
          if (url.startsWith(fastUrl)) view.requests.push({ key: 'fast', status: 'deliberately-offline' });
          return route.abort();
        });
        view.stage = 'boot';
        await page.goto(`${site}/?quoteAudit=${Date.now()}#home`, { waitUntil: 'domcontentloaded', timeout: 28000 });
        await page.waitForFunction(() => window.AIO_ARCH?.getMarketSnapshot?.()?.quotes?.length === 16, null, { timeout: 25000 });
        await page.waitForFunction(() => !!window.AIO_ARCH?.getRuntimeObservationCatalog?.()['market.^GSPC'], null, { timeout: 20000 });
        view.runtime = await page.evaluate(async () => {
          const arch = window.AIO_ARCH;
          const current = arch.getMarketSnapshot();
          const catalog = arch.getRuntimeObservationCatalog();
          const quotes = [...current.quotes, ...current.evidenceQuotes];
          return { clock: new Date().toISOString(), revision: current.revision, generatedAt: current.generatedAt, snapshotMeta: window._aioMarketSnapshotMeta || null,
            instruments: quotes.map(({ instrumentId: id, metricId, value, valueBasis, observedAt, quality, changePct, session }) => {
              const item = catalog[`market.${id}`];
              const live = window._liveData?.[id];
              const ev = arch.getEvidence(metricId);
              const pick = (row) => row ? { price: row.price ?? row.value, pct: row.pct, source: row.source, observedAt: row.observedAt,
                decisionEligible: row.decisionEligible, valueBasis: row.valueBasis, rawIdentityMismatch: row.rawIdentityMismatch, revision: row.revision } : null;
              return { id, metricId, value, valueBasis, observedAt, quality, changePct, session, runtime: pick(item), live: pick(live), evidence: pick(ev) };
            }) };
        });
        for (const [id, check] of Object.entries(routes)) {
          view.stage = id;
          await page.evaluate((route) => { if (location.hash !== `#${route}`) location.hash = route; }, id);
          await page.waitForFunction(({ id, required }) => {
            const section = document.querySelector(`#page-${id}.active`);
            return section?.getBoundingClientRect().width > 0 && new RegExp(required, 'i').test(section.innerText || '');
          }, { id, required: check.required }, { timeout: 20000 });
          view.routes[id] = await page.locator(`#page-${id}`).evaluate((section, find) => {
            const match = new RegExp(find, 'i');
            const lines = (text) => [...new Set(text.split('\n').map((line) => line.trim()).filter(Boolean))].filter((line) => match.test(line));
            return { width: [document.documentElement.clientWidth, document.documentElement.scrollWidth], lines: lines(section.innerText).slice(0, 80),
              targeted: [...section.querySelectorAll('#home-index-strip, #home-cross-assets, .session-bridge, .regime-card, [data-index-card], [data-instrument]')].slice(0, 20)
                .map((node) => ({ id: node.id, visible: !!node.getClientRects().length, text: (node.innerText || '').trim().slice(0, 750) })) };
          }, check.find);
          if (id === 'home') view.sessionContext = await page.evaluate(() => window.__aioMarketNowContext?.('지금 한국과 미국 선물') || null);
        }
        view.stage = 'done';
      } catch (error) { view.failure = error.message; }
      finally { await context.close(); }
    }
  }
} finally {
  await browser.close();
  writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
}
assert.ok(report.views.every(({ stage, errors }) => stage === 'done' && errors.length === 0),
  JSON.stringify(report.views.map(({ viewport, mode, stage, errors, failure }) => ({ viewport, mode, stage, errors, failure }))));
assert.ok(report.views.filter(({ mode }) => mode === 'durable-at-fixed-clock').every(({ runtime }) => runtime.revision === report.artifacts.durable.revision));
console.log(JSON.stringify({ views: report.views.length, routes: report.views.reduce((sum, item) => sum + Object.keys(item.routes).length, 0), output }));
