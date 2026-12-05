import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const [output] = process.argv.slice(2);
assert.ok(output, 'usage: node <script> <output>');
const site = 'https://ysnle.github.io/aio-screener';
const audited = ['market-quotes', 'volatility', 'fear-greed', 'put-call', 'naaim', 'hy-oas', 'cpi-pce', 'news'];
const report = { views: [], artifacts: {} };
const browser = await chromium.launch();
const suffix = () => `?audit=${Date.now()}`;

async function get(context, path) {
  const response = await context.request.get(`${site}/${path}${suffix()}`, { headers: { 'cache-control': 'no-cache' }, timeout: 20000 });
  if (!response.ok()) return { status: response.status(), digest: null, data: null };
  const body = await response.body();
  return { status: response.status(), digest: createHash('sha256').update(body).digest('hex'), data: JSON.parse(body) };
}

async function read(page, name, match) {
  const scope = `#page-${name}`;
  await page.goto(`${site}/${suffix()}#${name}`, { waitUntil: 'domcontentloaded', timeout: 25000 });
  await page.locator(`${scope}.active`).waitFor({ state: 'visible', timeout: 25000 });
  await page.waitForFunction(({ scope, match }) => {
    const element = document.querySelector(scope);
    return !!element && new RegExp(match, 'i').test(element.innerText);
  }, { scope, match }, { timeout: 20000 });
  return page.locator(scope).evaluate((element) => {
    const expressions = [/(하이일드|크레딧|공포·탐욕|공포.탐욕|풋.콜|판정 보류|권리|참고 지표|종가 기준|ICE BofA|FRED|CNN|출처|비재배포)/i,
      /(credit|hy.oas|fear.?greed|latest|source)/i];
    const lines = [...new Set(element.innerText.split('\n').map((line) => line.trim()).filter(Boolean))];
    const sections = [...element.querySelectorAll('[data-axis], [data-regime-axis], [data-macro-axis], [data-series], .regime-card, .sentiment-card')];
    return { hash: location.hash, width: [document.documentElement.clientWidth, document.documentElement.scrollWidth],
      lines: lines.filter((line) => expressions[0].test(line)).slice(0, 90),
      cards: sections.map((node) => node.innerText.trim()).filter((line) => expressions.some((re) => re.test(line))).map((v) => v.slice(0, 2500)).slice(0, 18),
      notices: [...element.querySelectorAll('summary')].map((node) => node.textContent.trim()).filter((line) => expressions[0].test(line)).slice(0, 22) };
  });
}

try {
  for (const viewport of [{ width: 1440, height: 950 }, { width: 390, height: 844 }]) {
    const context = await browser.newContext({ viewport, hasTouch: viewport.width < 500, locale: 'ko-KR', serviceWorkers: 'block', extraHTTPHeaders: { 'cache-control': 'no-cache' } });
    const view = { viewport, errors: [], stage: 'init' };
    report.views.push(view);
    try {
      await context.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
      const page = await context.newPage();
      page.on('pageerror', (e) => view.errors.push(e.message));
      await page.route('**/*', (route) => route.request().method() === 'GET' && route.request().url().startsWith(`${site}/`) ? route.continue() : route.abort());
      const { data: { sourceSha, appRevision, deploymentRunId, deployedAt } } = await get(context, 'deployment.json');
      view.deployment = { sourceSha, appRevision, deploymentRunId, deployedAt };
      if (!Object.keys(report.artifacts).length) {
        for (const name of ['reconciliation-status', 'operations-status', 'market-snapshot', 'data', 'macro-history']) {
          const { status, digest, data } = await get(context, `public-data/${name}.json`);
          const row = { status, digest, asOf: data?.generatedAt || data?.meta?.generatedAt || null };
          if (name === 'reconciliation-status' && data) row.categories = data.categories.filter(({ categoryId }) => audited.includes(categoryId)).map(({ categoryId, status, evidence }) => ({ categoryId, status, rights: evidence.rights, promotable: evidence.promotable }));
          if (name === 'operations-status' && data) row.reconciliation = data.reconciliation;
          if (name === 'market-snapshot' && data) row.instrumentUses = [...data.quotes, ...data.evidenceQuotes].map(({ instrumentId, allowedUse, rightsId }) => ({ instrumentId, allowedUse, rightsId: rightsId ?? null }));
          if (name === 'data' && data) row.indicators = { hy: data.macro?.hyOAS ?? null, hyDate: data.macro?._asOf_hyOAS ?? null, fearGreed: data.fearGreed?.score ?? null };
          if (name === 'macro-history' && data) row.iceSeries = Object.entries(data.series || {}).filter(([id]) => ['hyOas', 'igOas', 'bbOas', 'bOas', 'cccOas'].includes(id)).map(([id, spec]) => ({ id, count: spec.observations?.length || 0, latest: spec.observations?.at(-1)?.[0] || null }));
          report.artifacts[name] = row;
        }
      }
      view.stage = 'sentiment';
      view.sentiment = await read(page, 'sentiment', '하이일드|공포.탐욕');
      view.stage = 'signal';
      view.signal = await read(page, 'signal', '하이일드|신용');
      view.stage = 'macro';
      view.macro = await read(page, 'macro', '하이일드|신용');
      view.stage = 'done';
    } catch (error) { view.failure = error.message; }
    finally { await context.close(); }
  }
} finally {
  await browser.close();
  writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
}

assert.ok(report.views.every((row) => row.stage === 'done' && row.errors.length === 0), JSON.stringify(report.views.map(({ viewport, stage, errors, failure }) => ({ viewport, stage, errors, failure }))));
console.log(JSON.stringify({ views: report.views.length, artifacts: Object.keys(report.artifacts).length, output }));
