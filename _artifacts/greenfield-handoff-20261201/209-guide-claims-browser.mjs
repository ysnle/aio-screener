import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const [reference, output] = process.argv.slice(2);
assert.ok(reference && output, 'usage: node <script> <Git-reference> <output>');
const origin = 'https://ysnle.github.io';
const site = `${origin}/aio-screener`;
const mockWorker = 'https://fixture-worker.invalid';
const app = (hash) => `${site}/?audit=${Date.now()}#${hash}`;
const cfg = JSON.parse(execFileSync('git', ['show', `${reference}:public-config.json`], { encoding: 'utf8' }));
cfg.ai = { ...cfg.ai, workerUrl: mockWorker, provider: 'openai', model: 'gpt-6-luna', serverMode: 'shared-worker-only', chatPolicy: 'shared-worker-only', routeStatus: 'PUBLISHED' };
const cors = { 'access-control-allow-origin': origin, 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS' };
const report = { reference, network: 'actual Pages GETs; all AI responses and private records are simulated', views: [] };
const browser = await chromium.launch();
const memo = 'PRIVATE-MEMO-TEST-7';
const cost = 197.8739;
const qty = 3.8173;
const amount = 111.8341;
const consentKey = 'aio_portfolio_ai_consent_v1';

function inspectRequest(request) {
  const body = JSON.parse(request.postData() || '{}');
  const payload = JSON.stringify(body);
  return { stream: body.stream ?? null, store: body.store ?? null, containsHoldingsBlock: payload.includes('사용자 보유 종목(비식별'),
    includesNoHoldings: payload.includes('사용자의 보유·관심 종목이 전송되지 않았다'), containsChecks: payload.includes('PORTFOLIO_CHECKS'),
    containsSymbol: payload.includes('AAPL'), rawMemo: payload.includes(memo), rawCost: payload.includes(String(cost)), rawQty: payload.includes(String(qty)), rawCash: payload.includes(String(amount)),
    cashDerived: /비중은 현금 포함 총자산 대비, 현금 [\d.]+%/.test(payload), includesCurrentQuery: /내 포트폴리오/.test(payload),
    includesRelatedPrivateText: payload.includes('FIXTURE-REPLAY-MEMORY-93') };
}

async function configure(page, view) {
  page.on('pageerror', (e) => view.errors.push(e.message));
  await page.route('**/*', (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (request.method() === 'GET' && request.url().startsWith(`${site}/`)) {
      if (url.pathname.endsWith('/public-config.json')) return route.fulfill({ json: cfg });
      return route.continue();
    }
    if (url.origin !== mockWorker) return route.abort();
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (url.pathname === '/health') return route.fulfill({ headers: cors, json: { schemaVersion: 'aio-worker-health.v1', ok: true,
      revision: 'guide-claims-fixture', ai: { configured: true, quotaConfigured: true, authorityReady: true, authorityJurisdiction: 'us', ready: true, provider: 'openai', model: 'gpt-6-luna', maxTokens: 1500, budgetState: 'ok' } } });
    if (url.pathname !== '/openai' || request.method() !== 'POST') return route.abort();
    const arrived = inspectRequest(request);
    view.requests.push(arrived);
    if (arrived.stream === false) return route.fulfill({ headers: cors, json: { status: 'completed',
      output: [{ type: 'message', content: [{ type: 'output_text', text: '[]' }] }], usage: { input_tokens: 1, output_tokens: 1 } } });
    const answer = { summary: '보유 위험의 확인 순서를 설명합니다.', claims: [], sections: [{ title: '확인할 항목', body: '업종 집중과 수익률의 계산 기준을 읽어 확인합니다.' }], citations: [], followUps: [] };
    const events = [{ type: 'response.output_text.delta', delta: JSON.stringify(answer) },
      { type: 'response.completed', response: { status: 'completed', usage: { input_tokens: 12, output_tokens: 45 } } }];
    return route.fulfill({ headers: { ...cors, 'content-type': 'text/event-stream', 'x-aio-max-tokens': '1500' }, body: events.map((row) => `data: ${JSON.stringify(row)}\n\n`).join('') });
  });
}

async function storageState(page) {
  return page.evaluate((key) => ({ consent: window.AIO?.hasPortfolioAIConsent?.() ?? null, savedGrant: localStorage.getItem(key),
    positions: window.getPortfolioData?.()?.length ?? null, privateRowInLocalStorage: (localStorage.getItem('aio_portfolio_data') || '').includes('PRIVATE-MEMO-TEST-7'),
    savedChat: localStorage.getItem('aio_chat_history_enabled') }), consentKey);
}

try {
  for (const viewport of [{ width: 1440, height: 950 }, { width: 390, height: 844 }]) {
    const view = { viewport, stage: 'init', requests: [], errors: [] };
    report.views.push(view);
    const context = await browser.newContext({ viewport, hasTouch: viewport.width < 500, locale: 'ko-KR', serviceWorkers: 'block', extraHTTPHeaders: { 'cache-control': 'no-cache' } });
    try {
      await context.addInitScript(({ memo, cost, qty, amount }) => {
        localStorage.setItem('aio_disclaimer_ack_v1', '1');
        localStorage.setItem('aio_portfolio_vault_optout', '1');
        localStorage.setItem('aio_portfolio_base_currency', 'USD');
        localStorage.setItem('aio_portfolio_cash_balances', JSON.stringify([{ currency: 'USD', amount }]));
        localStorage.setItem('aio_chat_history_enabled', '0');
        localStorage.setItem('aio_portfolio_data', JSON.stringify([{ ticker: 'AAPL', qty, cost, currency: 'USD', costCurrency: 'USD', memo }]));
      }, { memo, cost, qty, amount });
      const page = await context.newPage();
      await configure(page, view);
      const { sourceSha, appRevision, deploymentRunId } = await (await page.request.get(`${site}/deployment.json?audit=${Date.now()}`)).json();
      view.deployment = { sourceSha, appRevision, deploymentRunId };
      await page.goto(app('guide'), { waitUntil: 'domcontentloaded', timeout: 27000 });
      await page.locator('#page-guide[data-aio-architecture-route="guide"]').waitFor({ timeout: 15000 });
      view.stage = 'policy-dom';
      view.guide = await page.locator('#page-guide').evaluate((guide) => {
        const text = (id) => guide.querySelector(id)?.textContent.replace(/\s+/g, ' ').trim() || '';
        const cards = [...guide.querySelectorAll('#guide-faq .sh-raised-panel')].map((n) => n.textContent.replace(/\s+/g, ' ').trim());
        const policy = guide.querySelector('#guide-public-policy');
        return { data: text('#guide-api'), faq: cards, policies: [...policy.querySelectorAll('p')].map((n) => n.textContent.trim()),
          issueLink: policy.querySelector('a')?.getAttribute('href'), claimCount: guide.querySelectorAll('[data-aio-capability-claim]').length };
      });
      await page.goto(app('portfolio'), { waitUntil: 'domcontentloaded', timeout: 27000 });
      await page.waitForFunction(() => window.getPortfolioData?.().length === 1 && typeof window.AIO?.hasPortfolioAIConsent === 'function', undefined, { timeout: 20000 });
      view.stage = 'chat-denial';
      const before = await storageState(page);
      assert.equal(before.positions, 1);
      assert.equal(before.consent, false);
      const send = async (tag) => {
        const input = page.locator('#ai-panel-inp');
        await input.fill(`내 포트폴리오 위험을 설명해줘. ${tag}`);
        if (viewport.width < 500) await page.locator('#ai-panel-btn').tap();
        else await input.press('Enter');
      };
      const done = () => page.waitForFunction(() => !document.getElementById('ai-panel-loading') && !document.getElementById('ai-panel-btn')?.disabled &&
        document.getElementById('ai-panel-btn')?.textContent.trim() === '전송', undefined, { timeout: 15000 });
      await page.locator('#topbar-ai-btn').click();
      await page.locator('#ai-panel[aria-hidden=false]').waitFor({ timeout: 12000 });
      const buttons = page.getByRole('group', { name: '보유 종목 전송 동의' }).last();
      const stream = () => view.requests.filter((row) => row.stream === true);
      await send('사례 하나');
      await buttons.getByRole('button', { name: '보유 종목 없이 답하기' }).waitFor({ timeout: 16000 });
      view.beforeDenial = { ...before, calls: view.requests.length };
      assert.equal(view.requests.length, 0);
      const denialPost = page.waitForRequest((request) => request.url().startsWith(`${mockWorker}/openai`) && inspectRequest(request).stream === true);
      await buttons.getByRole('button', { name: '보유 종목 없이 답하기' }).click();
      await denialPost;
      await done();
      view.denied = { ...await storageState(page), request: stream().at(-1) };
      assert.equal(view.denied.request.includesNoHoldings, true);
      assert.equal(view.denied.request.containsHoldingsBlock, false);
      view.stage = 'chat-approval';
      await send('사례 둘');
      await page.locator('#ai-panel-msgs .ai-msg.user[data-aio-unsent]').filter({ hasText: '사례 둘' }).waitFor({ timeout: 15000 });
      await buttons.getByRole('button', { name: '동의하고 답하기' }).waitFor({ timeout: 15000 });
      const grantPost = page.waitForRequest((request) => request.url().startsWith(`${mockWorker}/openai`) && inspectRequest(request).stream === true);
      const accept = buttons.getByRole('button', { name: '동의하고 답하기' });
      if (viewport.width < 500) await accept.tap();
      else await accept.click();
      await grantPost;
      await done();
      view.allowed = { ...await storageState(page), request: stream().at(-1) };
      assert.equal(view.allowed.request.containsHoldingsBlock, true);
      assert.equal(view.allowed.request.containsSymbol, true);
      assert.equal(view.allowed.savedGrant, '1');
      assert.ok(view.requests.every((row) => !row.rawMemo && !row.rawCost && !row.rawQty && !row.rawCash));
      view.stage = 'revocation-two-tabs';
      const other = await context.newPage();
      await configure(other, view);
      await other.goto(app('home'), { waitUntil: 'domcontentloaded', timeout: 27000 });
      await other.waitForFunction(() => typeof window.AIO?.setPortfolioAIConsent === 'function', undefined, { timeout: 18000 });
      view.otherTabBefore = await storageState(other);
      await other.evaluate(() => window.AIO.setPortfolioAIConsent(false));
      view.afterRevoke = { originalTab: await storageState(page), revokedTab: await storageState(other) };
      view.stage = 'request-after-revoke';
      const revokedPost = page.waitForRequest((request) => request.url().startsWith(`${mockWorker}/openai`) && inspectRequest(request).stream === true);
      await send('교차 탭 철회 뒤');
      await revokedPost;
      view.afterRevoke.requestFromOriginal = stream().at(-1);
      assert.equal(view.afterRevoke.requestFromOriginal.containsHoldingsBlock, true);
      await done();
      view.stage = 'pin-protection-scope';
      view.pinProtection = await page.evaluate(async ({ memo, amount }) => {
        const cashKey = 'aio_portfolio_cash_balances';
        const holdingKey = 'aio_portfolio_data';
        const prior = localStorage.getItem(cashKey);
        const candidate = document.querySelector('#pf-pin-input');
        if (!candidate || typeof window.unlockPortfolio !== 'function') throw new Error('portfolio PIN inputs are unavailable');
        candidate.value = '61473580';
        await window.unlockPortfolio();
        const holding = localStorage.getItem(holdingKey) || '';
        const cash = localStorage.getItem(cashKey) || '';
        return { encryptedHolding: holding.startsWith('aio_enc::'), holdingContainsRawMemo: holding.includes(memo), cashChanged: prior !== cash,
          clearCashAmount: JSON.parse(cash || '[]').some((row) => row.amount === amount), saltCreated: Boolean(localStorage.getItem('aio_vault_salt')) };
      }, { memo, amount });
      assert.equal(view.pinProtection.encryptedHolding, true);
      assert.equal(view.pinProtection.holdingContainsRawMemo, false);
      assert.equal(view.pinProtection.clearCashAmount, true);
      view.stage = 'done';
    } catch (error) {
      view.failure = error.message;
      const page = context.pages()[0];
      if (page) view.uiAtFailure = await page.locator('#ai-panel-msgs').innerText({ timeout: 3000 }).then((text) => text.slice(-1000)).catch(() => null);
    }
    finally { await context.close(); }
  }
} finally {
  await browser.close();
  writeFileSync(output, `${JSON.stringify(report, null, 2)}\n`);
}

assert.ok(report.views.every((view) => view.stage === 'done' && view.errors.length === 0), JSON.stringify(report.views.map(({ viewport, stage, errors, failure }) => ({ viewport, stage, errors, failure }))));
console.log(JSON.stringify({ views: report.views.length, output }));
