import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const [root, overlay, output] = process.argv.slice(2);
const load = (path) => import(pathToFileURL(resolve(root, path)).href);
const [{ startLocalServer, closeAll }, { answerEnvelopeText }] = await Promise.all([
  load('scripts/lib/browser-gate.mjs'), load('scripts/lib/answer-envelope-fixture.mjs')
]);
const sourceRevision = 'e4a17715db36dc9db2528dcdc3b3509af013ee09';
const overlayRevision = '01f1b3dfced727fe7928f37cfafc887505246b5d';
const clock = '2026-12-03T01:10:00Z';
const evidence = { sourceRevision, overlayRevision, clock, ai: [], storage: null, errors: [] };
const workerBase = 'https://fixture-worker.invalid';
const trials = [
  { id: 'positive', query: 'RSI 45 이하 종목 찾아줘', answer: '스크리너 조건: RSI 45 이하', condition: 'rsi-max', expectedState: 'applied' },
  { id: 'genuine-zero', query: '조건으로 종목 찾아줘', answer: '스크리너 조건: 1개월 수익률 500% 이상', condition: 'ret1m-min', expectedState: 'empty' },
  { id: 'unsupported', query: 'PER 높은 종목 찾아줘', answer: '스크리너 조건: PER 40 이상', expectedState: 'unparsed' },
  { id: 'unsupported-or-context', query: 'PER 10 이하 또는 RSI 30 이하 종목 찾아줘', answer: '스크리너 조건: PER 10 이하 또는 RSI 30 이하', expectedState: 'unparsed' },
  { id: 'failed-source', query: '포워드 PER 기준으로 종목 찾아줘', answer: '스크리너 조건: Forward PER 25 이하', condition: 'fwdpe-max', failConsensus: true },
  { id: 'korean-scope-and-existing-condition', query: '한국 종목 중 RSI 45 이하 찾아줘', answer: '스크리너 조건: 한국 RSI 45 이하', condition: 'rsi-max', existing: 'PER 20 이하' },
  { id: 'strict-term-lost', query: '거래량이 평소 두 배보다 큰 종목 찾아줘', answer: '스크리너 조건: 거래량 2배 초과', condition: 'rvol' },
  { id: 'mobile-failed-source', query: '포워드 PER 기준으로 종목 찾아줘', answer: '스크리너 조건: Forward PER 25 이하', condition: 'fwdpe-max', failConsensus: true, mobile: true },
  { id: 'mobile-korean-scope', query: '한국 종목 중 RSI 45 이하 찾아줘', answer: '스크리너 조건: 한국 RSI 45 이하', condition: 'rsi-max', mobile: true }
];
let browser, server;
try {
  server = await startLocalServer(0, { label: 'greenfield-ai-archive', env: { AIO_BROWSER_CLOCK_AT: clock, AIO_BROWSER_DATA_ROOT: resolve(overlay) } });
  const origin = 'http://127.0.0.1:' + server.port;
  const cors = { 'access-control-allow-origin': origin, 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS' };
  const config = JSON.parse(readFileSync(resolve(root, 'public-config.json'), 'utf8'));
  config.ai = { ...config.ai, workerUrl: workerBase, provider: 'openai', model: 'gpt-6-luna', serverMode: 'shared-worker-only', chatPolicy: 'shared-worker-only', routeStatus: 'PUBLISHED' };
  browser = await chromium.launch();

  const readTable = () => {
    const body = document.getElementById('screener-results-body');
    const status = document.getElementById('screener-result-count')?.innerText || '';
    return { market: document.getElementById('scr-listing-market')?.value || null, status,
      state: body?.querySelector('[data-scr-state]')?.dataset.scrState || null,
      visibleRows: body?.querySelectorAll('[data-aio-screener-ticker]').length || 0,
      conditions: JSON.parse(document.getElementById('scr-custom-conditions')?.value || '[]'),
      chips: [...document.querySelectorAll('#scr-active-filter-chips .scr-custom-chip')].map((node) => node.textContent.trim()),
      sourceChip: document.querySelector('#scr-active-filter-chips [data-chip^="fwdpe-max"]')?.textContent.trim() || null,
      nameQuery: document.getElementById('scr-text-search')?.value || '',
      event: window.__auditScreenerFilterEvents?.at(-1) || null,
      sourcePendingSeen: window.__auditScreenerFilterEvents?.some((entry) => entry.pending === true) || false };
  };
  const openOrigin = async (trial, context) => {
    const page = await context.newPage();
    let streamed = 0;
    let comparisonSampleInRequest = false;
    const sourceResponses = [];
    const pageErrors = [];
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await context.addInitScript(() => localStorage.setItem('aio_disclaimer_ack_v1', '1'));
    await page.route('**/*', async (route) => {
      const req = route.request();
      const url = new URL(req.url());
      if (url.origin === origin) {
        if (url.pathname === '/public-config.json') return route.fulfill({ json: config });
        if (trial.failConsensus && url.pathname.endsWith('/consensus-estimates.json')) {
          sourceResponses.push(503);
          return route.fulfill({ status: 503, json: { error: 'fixture source unavailable' } });
        }
        return route.continue();
      }
      if (url.origin !== workerBase) return route.abort();
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      if (url.pathname === '/health') return route.fulfill({ headers: cors, json: { schemaVersion: 'aio-worker-health.v1', ok: true,
        revision: 'fixture', ai: { configured: true, quotaConfigured: true, authorityReady: true, authorityJurisdiction: 'us', ready: true, provider: 'openai', model: 'gpt-6-luna', maxTokens: 1500 } } });
      if (url.pathname !== '/openai') return route.abort();
      const requestBody = JSON.parse(req.postData() || '{}');
      if (requestBody.stream === false) return route.fulfill({ headers: cors, json: { status: 'completed',
        output: [{ type: 'message', content: [{ type: 'output_text', text: '[]' }] }], usage: { input_tokens: 1, output_tokens: 1 } } });
      streamed += 1;
      comparisonSampleInRequest ||= JSON.stringify(requestBody).includes('AIO 종목 DB 분산 샘플링');
      const plan = answerEnvelopeText({ summary: '조건 화면 제안입니다.', claims: [], sections: [{ title: '조건', body: trial.answer }], citations: [], followUps: [] });
      const lines = [{ type: 'response.output_text.delta', delta: plan },
        { type: 'response.completed', response: { status: 'completed', usage: { input_tokens: 12, output_tokens: 80 } } }];
      return route.fulfill({ headers: { ...cors, 'content-type': 'text/event-stream', 'x-aio-max-tokens': '1500' },
        body: lines.map((line) => 'data: ' + JSON.stringify(line) + '\n\n').join('') });
    });
    await page.goto(origin + '/index.html#screener', { waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.locator('#screener-results-body [data-aio-screener-ticker]').first().waitFor({ timeout: 30000 });
    await page.waitForFunction(() => document.getElementById('scr-run-history')?.dataset.archiveLoaded === 'true');
    await page.evaluate(() => {
      window.__auditScreenerFilterEvents = [];
      document.addEventListener('aio:screener-filtered', (event) => window.__auditScreenerFilterEvents.push(event.detail));
    });
    if (trial.existing) {
      await page.locator('#scr-add-condition').click();
      const field = page.locator('#scr-custom .scr-custom-row input[type=text]').first();
      await field.fill(trial.existing);
      await page.getByRole('button', { name: '문장으로 적용', exact: true }).click();
      await page.waitForFunction(() => JSON.parse(document.getElementById('scr-custom-conditions')?.value || '[]').some((item) => item.id === 'pe-max'));
      await page.locator('#scr-add-condition').click();
    }
    const before = await page.evaluate(readTable);
    await page.locator('#topbar-ai-btn').click();
    await page.locator('#ai-panel[aria-hidden=false]').waitFor();
    await page.locator('#ai-panel-inp').fill(trial.query);
    await page.locator('#ai-panel-inp').press('Enter');
    const card = await page.waitForSelector('#ai-panel-msgs .aio-answer-screen[data-state]', { timeout: 25000 });
    const pullCard = (node) => ({ state: node.dataset.state, from: node.dataset.from,
      text: node.textContent.replace(/\s+/g, ' ').trim(), button: !!node.querySelector('button') });
    const proposed = await card.evaluate(pullCard);
    if (trial.condition) {
      await card.$eval('button', (node) => node.scrollIntoView({ block: 'center' }));
      await card.$('button').then((button) => button.click());
      await card.evaluate((node) => new Promise((resolve) => {
        const started = performance.now();
        const tick = () => {
          if ((node.dataset.state !== 'ready' && !node.querySelector('button')?.disabled) || performance.now() - started > 12000) resolve();
          else setTimeout(tick, 100);
        };
        tick();
      }));
      await page.waitForFunction((id) => JSON.parse(document.getElementById('scr-custom-conditions')?.value || '[]').some((item) => item.id === id), trial.condition);
    }
    const settled = await card.evaluate(pullCard);
    const after = await page.evaluate(readTable);
    if (trial.expectedState) assert.equal(settled.state, trial.expectedState, trial.id);
    assert.equal(streamed, 1, trial.id);
    assert.deepEqual(pageErrors, [], trial.id);
    const overlappingApply = trial.id === 'positive' ? await page.evaluate(async () => {
      const { applyToScreener } = await import('/src/ui/components/screener-ai-conditions.js');
      const conditions = [[{ id: 'ret1m-min', value: 500 }], [{ id: 'rsi-max', value: 45 }]];
      window.__auditScreenerFilterEvents = [];
      const returned = await Promise.all(conditions.map((items) => applyToScreener({ documentRef: document, root: window, conditions: items })));
      return { conditions, returned, appliedEvents: window.__auditScreenerFilterEvents, lastConditions: JSON.parse(document.getElementById('scr-custom-conditions').value) };
    }) : null;
    return { id: trial.id, viewport: page.viewportSize(), query: trial.query, answer: trial.answer, before, proposed, settled, after, sourceResponses, fixtureStreams: streamed, comparisonSampleInRequest, overlappingApply };
  };

  for (const trial of trials) {
    const viewport = trial.mobile ? { width: 390, height: 844 } : { width: 1440, height: 950 };
    const context = await browser.newContext({ locale: 'ko-KR', viewport, isMobile: !!trial.mobile, hasTouch: !!trial.mobile, serviceWorkers: 'block' });
    try { evidence.ai.push(await openOrigin(trial, context)); }
    catch (error) { evidence.errors.push({ trial: trial.id, error: error.stack }); }
    finally { await context.close(); }
  }

  const context = await browser.newContext({ serviceWorkers: 'block' });
  const dataUrl = origin + '/public-config.json';
  try {
    const page = await context.newPage();
    const other = await context.newPage();
    await page.goto(dataUrl);
    await other.goto(dataUrl);
    const createArchiveOnPage = async () => {
      const { createScreenerRunArchive } = await import('/src/storage/screener-runs.js');
      const { createScreenDefinition } = await import('/src/data/contracts/screener.js');
      const { captureScreenRun, replayScreenRun } = await import('/src/domain/screener/screen-engine.js');
      const definition = createScreenDefinition({ screenId: 'audit-storage', name: '조건 기록 검증' });
      window.auditArchive = createScreenerRunArchive({ indexedDB, limit: 3 });
      window.auditRecord = (label) => captureScreenRun({ definition, rows: [{ sym: label, rank: 42 }], snapshotId: label,
        startedAt: '2026-12-03T01:10:00Z', completedAt: '2026-12-03T01:10:00Z' });
      window.auditReplay = replayScreenRun;
    };
    await Promise.all([page.evaluate(createArchiveOnPage), other.evaluate(createArchiveOnPage)]);
    const records = await Promise.all(['A', 'B', 'C', 'D', 'E', 'F'].map((label, index) =>
      (index % 2 ? page : other).evaluate(async (symbol) => {
        const record = window.auditRecord(symbol);
        const value = await window.auditArchive.put(record);
        return { symbol, id: value.id, status: value.status };
      }, label)));
    const base = await page.evaluate(async () => {
      const records = await window.auditArchive.list();
      return records.map(({ id, run }) => ({ id, symbol: run.snapshotId }));
    });
    const mirrors = await other.evaluate(async () => (await window.auditArchive.list()).map((record) => record.id));
    assert.equal(base.length, 3);
    assert.deepEqual(mirrors, base.map((entry) => entry.id));
    const oldest = base.at(-1);
    const checked = await other.evaluate(async ({ id, symbol }) => {
      const valid = await window.auditArchive.get(id);
      const initialReplay = window.auditReplay(valid).run.snapshotId;
      // A record with internally inconsistent content is accepted by storage and checked when replayed.
      const altered = { ...valid, metadata: { changedAfterCapture: true } };
      const alteredPut = await window.auditArchive.put(altered);
      let alteredReplay;
      try { window.auditReplay(await window.auditArchive.get(id)); } catch (error) { alteredReplay = error.message; }
      await window.auditArchive.put(window.auditRecord(symbol));
      const recovered = window.auditReplay(await window.auditArchive.get(id)).run.snapshotId;
      const promoted = (await window.auditArchive.list()).map((item) => item.id);
      await window.auditArchive.remove(id);
      return { initialReplay, alteredPut: alteredPut.status, alteredReplay, recovered, promoted,
        removedLookup: await window.auditArchive.get(id), remaining: (await window.auditArchive.list()).length };
    }, oldest);
    assert.equal(checked.initialReplay, oldest.symbol);
    assert.equal(checked.recovered, oldest.symbol);
    assert.equal(checked.alteredReplay, 'SCREEN_REPLAY_CONTENT_MISMATCH');
    assert.equal(checked.promoted[0], oldest.id);
    assert.equal(checked.removedLookup, null);
    assert.equal(checked.remaining, 2);
    await other.close();
    const reloaded = await context.newPage();
    await reloaded.goto(dataUrl);
    await reloaded.evaluate(createArchiveOnPage);
    const reloadedIds = await reloaded.evaluate(async () => (await window.auditArchive.list()).map((entry) => entry.id));
    assert.deepEqual(reloadedIds, base.filter((entry) => entry.id !== oldest.id).map((entry) => entry.id));
    const futureSchema = await reloaded.evaluate(async () => {
      const db = await new Promise((resolve, reject) => {
        const request = indexedDB.open('aio-screener-runs', 2);
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
        request.onblocked = () => reject(new Error('Connection did not close during upgrade'));
      });
      const version = db.version;
      db.close();
      let readError = null;
      try { await window.auditArchive.list(); } catch (error) { readError = error.name; }
      return { upgraded: version, readError };
    });
    assert.deepEqual(futureSchema, { upgraded: 2, readError: 'VersionError' });
    evidence.storage = { realIndexedDb: true, contexts: 'one context, two tabs and a reopened tab', records, retained: base, checked, reloadedIds, futureSchema };
  } catch (error) {
    evidence.errors.push({ trial: 'archive', error: error.stack });
  } finally {
    await context.close();
  }

  const counts = new Map(evidence.ai.map((item) => [item.id, item]));
  if (counts.size === trials.length) {
    const failed = counts.get('failed-source');
    const korean = counts.get('korean-scope-and-existing-condition');
    const strict = counts.get('strict-term-lost');
    evidence.findings = {
      failedSourceShownAsZero: failed.sourceResponses.includes(503) && failed.settled.state === 'empty' && Boolean(failed.after.sourceChip?.includes('자료 못 받음')),
      lostMarket: korean.after.market === 'US' && !korean.proposed.text.includes('한국'),
      replacedCustomCondition: korean.before.conditions.some((item) => item.id === 'pe-max') && !korean.after.conditions.some((item) => item.id === 'pe-max'),
      strictCollapsed: strict.proposed.text.includes('2배 이상') && strict.after.conditions.some((item) => item.id === 'rvol' && !item.strict) && strict.after.nameQuery === '',
      rejectedOrInjectedBroadSample: counts.get('unsupported-or-context').comparisonSampleInRequest,
      overlappingApplyUsesLaterCount: counts.get('positive').overlappingApply.returned.every((count) => count > 0) &&
        counts.get('positive').overlappingApply.returned[0] === counts.get('positive').overlappingApply.returned[1]
    };
  }
} catch (error) {
  evidence.errors.push({ trial: 'setup', error: error.stack });
} finally {
  writeFileSync(output, JSON.stringify(evidence, null, 2) + '\n');
  await closeAll({ browser, server });
}
if (evidence.errors.length) process.exitCode = 1;

