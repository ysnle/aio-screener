#!/usr/bin/env node
// Live Chromium Playwright verification for the v2 React SPA against the local
// built bundle (`v2/apps/web/dist`) and converted snapshot (`v2/apps/web/public/data`).
// --live checks the public Pages release with isolated storage, blocking off-site AI requests.
// Runs desktop (1440x900, light+dark), tablet (820x1180) and phone (390x844) journeys,
// asserting zero uncaught page errors, zero unexpected console errors, zero local 4xx/5xx,
// and zero horizontal overflow across all 6 routes and interactive panels.
import http from 'node:http';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(root, 'v2', 'apps', 'web', 'dist');
const live = process.argv.includes('--live');
const proofArg = process.argv.indexOf('--out');
const outDir = proofArg > 0 && process.argv[proofArg + 1] ? path.resolve(process.argv[proofArg + 1]) : null;
if (outDir) fs.mkdirSync(outDir, { recursive: true });

if (!live && !fs.existsSync(path.join(distDir, 'index.html'))) {
  console.error('[verify-v2-browser] Missing v2/apps/web/dist/index.html — run `npm --prefix v2 run build` first.');
  process.exit(2);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.woff2': 'font/woff2',
};

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const safePath = path.posix.normalize(urlPath).replace(/^\/+/, '');
      let filePath = path.join(distDir, safePath);

      if (safePath.startsWith('data/') && !fs.existsSync(filePath)) {
        res.writeHead(404).end('Missing snapshot');
        return;
      } else if (!safePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        if (/\.[a-z0-9]+$/i.test(safePath)) {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        filePath = path.join(distDir, 'index.html');
      }

      if (!fs.existsSync(filePath)) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${port}` });
    });
  });
}

const results = [];
let hasFailure = false;

async function record(name, fn) {
  const t0 = Date.now();
  try {
    const detail = await fn();
    results.push({ name, status: 'PASS', ms: Date.now() - t0, detail: detail || '' });
    console.log(`[PASS] ${name} (${Date.now() - t0}ms)${detail ? ` — ${detail}` : ''}`);
  } catch (err) {
    hasFailure = true;
    results.push({ name, status: 'FAIL', ms: Date.now() - t0, error: String(err.message || err) });
    console.error(`[FAIL] ${name} (${Date.now() - t0}ms): ${err.stack || err.message || err}`);
  }
}

async function shot(page, name) {
  if (outDir) await page.screenshot({ path: path.join(outDir, name) });
}

function attachTrackers(page, baseUrl) {
  const pageErrors = [];
  const consoleErrors = [];
  const localHttpErrors = [];
  page.on('pageerror', (err) => pageErrors.push(String(err.message || err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      if (!/aio-proxy|workers\.dev|fonts\.gstatic|ERR_NAME_NOT_RESOLVED|Failed to fetch|net::ERR_BLOCKED/i.test(txt)) {
        consoleErrors.push(txt);
      }
    }
  });
  page.on('response', (res) => {
    const url = res.url();
    if (url.startsWith(baseUrl) && res.status() >= 400) {
      localHttpErrors.push(`${res.status()} ${url}`);
    }
  });
  return { pageErrors, consoleErrors, localHttpErrors };
}

async function checkNoOverflow(page, label) {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return { scrollW: doc.scrollWidth, clientW: doc.clientWidth, diff: doc.scrollWidth - doc.clientWidth };
  });
  if (overflow.diff > 4) {
    throw new Error(`${label} horizontal overflow: scrollWidth=${overflow.scrollW} > clientWidth=${overflow.clientWidth}`);
  }
  return overflow;
}

const { server, baseUrl } = live
  ? { server: null, baseUrl: 'https://ysnle.github.io/aio-screener' }
  : await startStaticServer();
const browser = await chromium.launch({ headless: true });

try {
  // === 1. DESKTOP (1440x900) FULL INTERACTIVE JOURNEY ===
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  await ctx.route('**/*', (r) => r.request().url().startsWith(baseUrl + '/') ? r.continue() : r.abort('blockedbyclient'));
  const page = await ctx.newPage();
  const trackers = attachTrackers(page, baseUrl);
  const briefResponse = page.waitForResponse(r => r.url().startsWith(baseUrl + '/') && /\/brief\.json(?:\?|$)/.test(r.url()), { timeout: 30000 })
    .then(r => r.json()).catch(() => null);
  page.setDefaultTimeout(10000);
  const go = (p, route) => p.goto(`${baseUrl}/#${route}`, { waitUntil: 'networkidle' });

  await record('isolated: backup validation, cancellation, persisted recovery and currency filters', async () => {
    const isolated = await browser.newContext({viewport:{width:1440,height:900},serviceWorkers:'block'});
    try {
      await isolated.route('**/*', r => r.request().url().startsWith(baseUrl + '/') ? r.continue() : r.abort());
      const p = await isolated.newPage();
      p.setDefaultTimeout(9000);
      await go(p, '/portfolio');
      let confirmed = 0;
      p.on('dialog', async dialog => {
        if (++confirmed === 1) await dialog.accept();
        else await dialog.dismiss();
      });
      const importFile = raw => p.locator('input[type=file]').first().setInputFiles({
        name: 'audit.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(raw)),
      });
      const sample = {version:1, trades:[{id:'audit',date:'2026-01-20',symbol:'MSFT',qty:2,price:100,currency:'USD',side:'buy'}]};
      await importFile(sample);
      await p.getByText(/백업을 복원했습니다/).first().waitFor();
      await p.getByText('복원 전 사본 내려받기').waitFor();
      await importFile({version:1});
      await p.getByText(/변환할 수 없는 백업/).waitFor();
      await importFile({version:1,watchlist:['NVDA']});
      await p.getByText(/복원을 취소했습니다/).waitFor();
      assert.equal(confirmed, 2);
      await p.reload({waitUntil:'networkidle'});
      await p.getByText(/매매일지.*1/).first().waitFor();
      assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('aio-v2-vault')).state.trades[0].symbol),'MSFT');
      const download = async label => {
        const ready = p.waitForEvent('download');
        await p.getByRole('button',{name:label,exact:true}).click();
        const file = await ready;
        return JSON.parse(fs.readFileSync(await file.path(), 'utf8'));
      };
      const exported = await download('백업 내보내기');
      assert.equal(exported.trades.length,1);
      assert.equal((await download('복원 전 사본 내려받기')).trades.length,0);
      const savedAt = '2026-12-18T12:00:00.000Z';
      exported.scraps = [{id:'test',kind:'news',headline:'기록 검증',source:'test',date:'2026-12-18',symbols:[],savedAt}];
      exported.personalEvents = [{id:'test',date:'2026-12-18',title:'일정 검증',createdAt:savedAt}];
      p.removeAllListeners('dialog');
      p.once('dialog', d => d.accept());
      await importFile(exported);
      await p.getByText(/백업을 복원했습니다/).first().waitFor();
      await p.reload({waitUntil:'networkidle'});
      const roundTrip = await download('백업 내보내기');
      assert.deepEqual(roundTrip.scraps,exported.scraps);
      assert.deepEqual(roundTrip.personalEvents,exported.personalEvents);
      assert.equal((await download('복원 전 사본 내려받기')).trades.length,1);
      await go(p, '/screener');
      const box = p.getByLabel('자연어 조건 입력');
      await box.fill('RSI 30 이하');
      await box.press('Enter');
      await p.getByText('RSI ≤ 30',{exact:true}).first().waitFor();
      await box.fill('시총 1조원 이상');
      await box.press('Enter');
      await p.getByText(/미국 시총은 억 달러/).waitFor();
      assert.ok(await p.getByText('RSI ≤ 30',{exact:true}).first().isVisible());
      assert.equal(await p.getByRole('button',{name:'통과',exact:true}).getAttribute('aria-pressed'),'true');
      await shot(p, 'currency-protection.png');
    } finally { await isolated.close(); }
  });

  await record('desktop: TodayPage (/) loads with real snapshot data', async () => {
    await go(page, '/');
    await page.waitForSelector('main', { timeout: 10000 });
    await page.waitForFunction(() => !document.body.innerText.includes('불러오는 중') && document.body.innerText.length > 300, { timeout: 10000 });
    const bodyText = await page.evaluate(() => document.body.innerText);
    if (!/시장|브리핑|종가/.test(bodyText)) throw new Error('TodayPage missing core Korean headings');
    await checkNoOverflow(page, 'desktop TodayPage');
    const loaded = await page.evaluate(async () => {
      const faces = await document.fonts.load('14px "Pretendard Variable"', '시장 브리핑');
      return faces.length > 0 && faces.every((face) => face.status === 'loaded');
    });
    assert.ok(loaded, 'Local Korean typeface did not load');
    await shot(page, 'desktop-today.png');
    return `textLen=${bodyText.length}`;
  });

  await record('briefing: switch horizon, jump to evidence, retain context on Back', async () => {
    const group = page.getByRole('group', { name: '지수 등락 기준' });
    const option = group.getByRole('button', { name: '20일', exact: true });
    const target = page.locator('.bench-line').nth(2);
    const indexName = await target.locator('strong').innerText();
    await option.click();
    await page.waitForURL(/horizon=change20dPct/);
    await group.getByRole('button', { name: '20일', exact: true, pressed: true }).waitFor();
    assert.equal(await option.getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('.bench-line').count(), 6);
    await page.getByRole('button', { name: '주요 보도' }).click();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'brief-news');
    await page.getByRole('button', { name: /주요 일정/ }).click();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'brief-calendar');
    await target.click();
    await page.waitForURL(/tab=indices/);
    const chart = page.locator('[aria-label="대표 지수 차트"] article h3').first();
    await chart.waitFor();
    assert.equal((await chart.innerText()).trim(), indexName);
    await page.goBack();
    await group.getByRole('button', { name: '20일', exact: true, pressed: true }).waitFor();
    assert.equal(await option.getAttribute('aria-pressed'), 'true');
    await shot(page, 'desktop-horizon.png');
    const scenarios = page.getByRole('link', { name: /시나리오별 근거 보기/ });
    const brief = await briefResponse;
    assert.ok(brief, 'Expected the actual V2 briefing snapshot');
    const hasScenarios = Boolean(brief.scenarios?.items?.length);
    assert.equal(await scenarios.count(), hasScenarios ? 1 : 0);
    if (hasScenarios) {
      const direct = await ctx.newPage();
      try {
        await direct.goto(await scenarios.evaluate(link => link.href));
        await direct.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === '시장 시나리오와 근거');
      } finally {
        await direct.close();
      }
      await scenarios.click();
      const board = page.getByRole('region', { name: '시장 시나리오와 근거' });
      await board.waitFor();
      await page.waitForFunction(() => document.activeElement?.getAttribute('aria-label') === '시장 시나리오와 근거');
      const fold = board.locator('button[aria-expanded]').first();
      const prior = await fold.getAttribute('aria-expanded');
      await fold.click();
      assert.equal(await fold.getAttribute('aria-expanded'), prior === 'true' ? 'false' : 'true');
      await page.goBack();
      await group.getByRole('button', { name: '20일', exact: true, pressed: true }).waitFor();
    }
  });

  await record('desktop: MarketPage (/market) all 6 tabs & theme subtabs', async () => {
    await go(page, '/market');
    await page.waitForSelector('[role="tablist"]', { timeout: 10000 });
    await page.waitForFunction(() => document.body.innerText.includes('종합 판정'), { timeout: 10000 });
    await shot(page, 'desktop-market-regime.png');
    const evidence = page.getByRole('button', { name: /판정 기준과 근거/ });
    assert.equal(await evidence.getAttribute('aria-expanded'), 'false');
    await evidence.click();
    assert.equal(await evidence.getAttribute('aria-expanded'), 'true');
    const guidance = page.getByText(/일부 판정은 여러 조건을 함께 봅니다/);
    await guidance.waitFor({ state: 'visible' });
    const axes = page.locator('[aria-label="6축 판정판"]');
    assert.equal(await axes.locator(':scope > div').count(), 6);
    assert.ok((await axes.innerText()).includes('50일선 위 종목 비율'));
    assert.equal(await axes.locator('[style*="width: 78%"],[style*="width: 24%"]').count(), 0);
    await shot(page, 'desktop-market-evidence.png');
    await evidence.click();
    assert.equal(await evidence.getAttribute('aria-expanded'), 'false');
    await guidance.waitFor({ state: 'hidden' });
    await page.getByRole('link', { name: /반등 확인.*분배일/ }).first().click();
    assert.equal(await page.evaluate(() => document.activeElement.id), 'market-rally');
    await page.getByRole('button', { name: '시장 폭 자세히' }).click();
    await page.waitForURL(/tab=breadth/);

    for (const tabLabel of ['심리·내러티브', '시장 폭', '매크로', '테마·섹터', '지수 차트']) {
      await page.getByRole('tab', { name: tabLabel }).click();
      await page.waitForTimeout(250);
      if (tabLabel === '매크로') {
        await page.waitForFunction(() => document.body.innerText.includes('성장 × 물가 사분면'), { timeout: 5000 });
        await shot(page, 'desktop-market-macro.png');
      }
      if (tabLabel === '테마·섹터') {
        await page.getByRole('button', { name: 'AI 공급망 대시보드' }).click();
        await page.waitForTimeout(200);
        await page.getByRole('button', { name: '한국 테마' }).click();
        await page.waitForTimeout(200);
        await page.getByRole('button', { name: 'S&P 500 MAP · 미국 테마' }).click();
        await page.waitForTimeout(200);
        await shot(page, 'desktop-market-themes.png');
      }
    }
    await checkNoOverflow(page, 'desktop MarketPage');
    return '6 tabs + 3 theme subtabs verified';
  });

  await record('market: keep the return period, restore briefing at the top', async () => {
    const select = (name) => page.getByRole('tab', { name }).click();
    await select('테마·섹터');
    await page.getByRole('group', { name: '테마 수익률 기간' }).getByRole('button', { name: '1개월', exact: true }).click();
    await select('시장 폭');
    await select('테마·섹터');
    const chart = page.getByText(/테마 중앙값 등락.*1달/).first();
    await chart.waitFor();
    await chart.scrollIntoViewIfNeeded();
    assert.ok(await page.evaluate(() => window.scrollY > 0));
    await page.locator('nav a[href="#/today"]:visible').first().click();
    await page.getByRole('tab', { name: /브리핑/ }).waitFor();
    assert.equal(await page.evaluate(() => window.scrollY), 0);
  });

  await record('desktop: ScreenerPage (/screener) table, inspector, builder drawer, compare modal', async () => {
    await go(page, '/screener');
    await page.waitForSelector('[role="table"]', { timeout: 10000 });
    await page.waitForFunction(() => document.querySelectorAll('[role="table"] [role="row"]').length > 2, { timeout: 10000 });

    await page.getByRole('button', { name: /조건/ }).first().click();
    await page.waitForSelector('[aria-label="조건 빌더"]', { timeout: 5000 });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('[aria-label="조건 빌더"]'), { timeout: 5000 });

    await page.locator('[role="table"] [role="row"]').nth(1).click();
    await page.waitForSelector('[aria-label="종목 근거 인스펙터"]', { timeout: 5000 });
    await shot(page, 'desktop-screener-split.png');

    await page.locator('[aria-label="종목 근거 인스펙터"]').getByRole('button', { name: '비교' }).click();
    await page.waitForSelector('[aria-label="종목 비교함"]', { timeout: 5000 });
    await page.getByRole('button', { name: '비교함 닫기' }).click();
    await page.waitForFunction(() => !document.querySelector('[aria-label="종목 비교함"]'), { timeout: 5000 });

    const compare = page.locator('[aria-label="종목 근거 인스펙터"]').getByRole('button', { name: '비교' });
    await compare.click();
    assert.equal(await page.getByRole('button', { name: /비교 제외$/ }).count(), 1);
    await page.getByRole('button', { name: '비교함 닫기' }).click();
    await page.getByRole('button', { name: '한국', exact: true }).click();
    await page.waitForTimeout(300);
    await page.getByRole('button', { name: '미국', exact: true }).click();
    await page.waitForTimeout(300);
    await checkNoOverflow(page, 'desktop ScreenerPage');
    return 'inspector + builder + compare + US/KR switch verified';
  });

  await record('desktop: StockPage (/stock/NVDA, /stock/005930.KS, screener fallback & missing symbol)', async () => {
    await go(page, '/stock/NVDA');
    await page.waitForFunction(() => document.body.innerText.includes('NVDA') && document.body.innerText.includes('개요'), { timeout: 10000 });
    await page.locator('main').getByText('재무 건전성', { exact: true }).first().waitFor({ timeout: 10000 });
    await shot(page, 'desktop-stock-nvda.png');

    for (const tabName of ['차트 & 기술적 분석', '재무·공시 & 밸류에이션', '내 논지 & 복기']) {
      await page.getByRole('tab', { name: tabName }).click();
      await page.waitForTimeout(250);
    }
    await page.locator('textarea').first().fill('테스트 투자 가설: AI 데이터센터 수요 지속');
    const fields = page.locator('main textarea,main input[type=date]');
    await fields.nth(1).fill('테스트 반증 조건');
    await fields.nth(2).fill('2020-01-15');
    await page.getByRole('tab', { name: /차트/ }).click();
    await fields.first().waitFor({ state: 'detached' });
    const periods = page.getByRole('group', { name: '차트 기간', exact: true });
    const frames = page.getByRole('group', { name: '차트 주기', exact: true });
    await periods.getByRole('button', { name: '최대 · 월봉', exact: true }).click();
    await frames.getByRole('button', { name: '월봉', exact: true, pressed: true }).waitFor();
    await frames.getByRole('button', { name: '일봉', exact: true }).click();
    await periods.getByRole('button', { name: '5년', exact: true, pressed: true }).waitFor();
    const tools = page.getByRole('navigation', { name: '원클릭 차트 도구' });
    await tools.getByRole('button', { name: '기간 채널', exact: true }).click();
    for (const [frame, first, middle] of [['일봉', '3개월', '6개월'], ['주봉', '6개월', '1년'], ['월봉', '18개월', '2년']]) {
      await frames.getByRole('button', { name: frame, exact: true }).click();
      await tools.getByRole('button', { name: middle, exact: true, pressed: true }).waitFor();
      await tools.getByRole('button', { name: first, exact: true }).waitFor();
      await checkNoOverflow(page, 'channel ' + frame);
    }
    await frames.getByRole('button', { name: '일봉', exact: true }).click();
    for (const name of ['자동 채널', '상승선', '하락선', 'MACD', '볼린저', '구름', '매물대']) {
      const tool = tools.getByRole('button', { name, exact: true });
      await tool.click();
      assert.equal(await tool.getAttribute('aria-pressed'), 'true', name);
    }
    await page.locator('[aria-label="기술적 분석 차트"] canvas').first().waitFor();
    assert.doesNotMatch(await page.locator('main').innerText(), /NaN|undefined|Infinity/);
    await shot(page, 'desktop-workbench.png');
    await tools.getByRole('button', { name: '선 지우기' }).click();
    assert.equal(await tools.getByRole('button', { name: '자동 채널' }).getAttribute('aria-pressed'), 'false');
    await page.getByRole('tab', { name: /논지/ }).click();
    await fields.nth(2).waitFor();
    assert.deepEqual(await fields.evaluateAll((nodes) => nodes.map((n) => n.value)),
      ['테스트 투자 가설: AI 데이터센터 수요 지속', '테스트 반증 조건', '2020-01-15']);
    await page.getByRole('button', { name: /논지 저장/ }).click();
    await page.waitForFunction(() => document.body.innerText.includes('테스트 투자 가설'), { timeout: 5000 });

    // Private text must not appear in the global selection-to-AI action.
    await page.evaluate(() => {
      const note = [...document.querySelectorAll('main article')].find(n => n.textContent?.includes('테스트 투자 가설'));
      if (!note) throw new Error('missing saved thesis');
      const selection = window.getSelection();
      selection.removeAllRanges();
      const range = document.createRange();
      range.selectNodeContents(note);
      selection.addRange(range);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    assert.equal(await page.getByRole('toolbar', { name: '선택 텍스트 빠른 작업' }).count(), 0);
    await go(page, '/stock/005930.KS');
    await page.waitForFunction(() => document.body.innerText.includes('005930.KS'), { timeout: 10000 });

    await go(page, '/stock/ALL');
    await page.waitForFunction(() => document.body.innerText.includes('ALL'), { timeout: 10000 });

    await go(page, '/stock/UNKNOWN_ZZZ_999');
    await page.waitForFunction(() => document.body.innerText.includes('이번 자료에서 종목을 확인할 수 없습니다'), { timeout: 5000 });
    await checkNoOverflow(page, 'desktop StockPage');
    return 'NVDA 4 tabs + thesis save + KR stock + fallback view + missing state verified';
  });

  await record('briefing: reopen a saved KR screen and inspect a due thesis', async () => {
    await go(page, '/screener?market=KR');
    await page.getByRole('button', { name: /조건/ }).first().click();
    const builder = page.locator('[aria-label="조건 빌더"]');
    await builder.getByLabel('최소값').first().fill('81');
    await builder.getByRole('button', { name: '저장', exact: true }).click();
    await page.keyboard.press('Escape');
    await page.getByRole('table').waitFor();
    const count = await page.locator('main strong').evaluateAll(nodes =>
      nodes.find(el => el.parentElement.textContent.trim().startsWith('통과 '))?.textContent);
    assert.match(count ?? '', /^\d+$/);
    await go(page, '/');
    const nav = page.getByRole('navigation', { name: '브리핑에서 이어보기' });
    const link = nav.getByRole('link', { name: /한국 직접 설정/ });
    await link.waitFor();
    assert.ok((await link.innerText()).includes(count + '종목 통과'));
    await link.click();
    await page.waitForURL(/market=KR.*preset=saved-.*diff=pass/);
    await page.getByRole('button', { name: '통과', exact: true, pressed: true }).waitFor();
    await page.getByRole('button', { name: /조건/ }).first().click();
    assert.equal(await builder.getByLabel('최소값').first().inputValue(), '81');
    await page.keyboard.press('Escape');
    await page.goBack();
    await nav.getByRole('link', { name: /점검일이 된 논지 1건/ }).click();
    await page.getByText(/점검일 도래/).waitFor();
    await page.getByText(/판단을 바꿀 조건 · 테스트 반증 조건/).waitFor();
    await shot(page, 'desktop-review.png');
  });

  await record('desktop: PortfolioPage (/portfolio) preview, 3 tabs, USD/KRW toggle, TradeEntryModal + Escape', async () => {
    await go(page, '/portfolio');
    await page.waitForFunction(() => document.body.innerText.includes('포트폴리오'), { timeout: 10000 });
    await page.getByRole('tab', { name: /논지 · 관심/ }).click();
    await page.getByText('테스트 투자 가설: AI 데이터센터 수요 지속', { exact: true }).first().waitFor();
    await page.getByRole('tab', { name: '보유 현황' }).click();
    await page.getByRole('button', { name: '예시 포트폴리오 미리보기' }).click();
    await page.waitForFunction(() => document.body.innerText.includes('보유 종목'), { timeout: 5000 });
    const xraySec = page.locator('[aria-label="포트폴리오 팩터 DNA 및 스트레스 X-Ray"]');
    await xraySec.waitFor({ timeout: 5000 });
    await xraySec.locator('[aria-label="포트폴리오 5축 팩터 DNA 레이더 차트"]').waitFor({ timeout: 5000 });
    const xrayText = await xraySec.innerText();
    assert.ok(xrayText.includes('핵심 시장 중앙값 대비'), 'PortfolioXRay must benchmark volatility against core universe');
    assert.ok(xrayText.includes('종목 간 분산 미반영'), 'PortfolioXRay must disclose undiversified weighted volatility');
    const ratioMatch = xrayText.match(/핵심 시장 중앙값 대비\s+(\d+\.\d+)x/);
    assert.ok(ratioMatch && Number(ratioMatch[1]) >= 1.3, `expected core-universe vol ratio >= 1.3x for high-beta preview portfolio, got: ${ratioMatch?.[0]}`);
    await xraySec.scrollIntoViewIfNeeded();
    await shot(page, 'desktop-portfolio-xray.png');
    await page.evaluate(() => window.scrollTo(0, 0));
    await shot(page, 'desktop-portfolio.png');

    await page.getByRole('button', { name: 'KRW', exact: true }).click();
    await page.waitForTimeout(150);
    await page.getByRole('button', { name: 'USD', exact: true }).click();

    await page.getByRole('tab', { name: /매매일지/ }).click();
    await page.waitForFunction(() => document.body.innerText.includes('선입선출(FIFO)'), { timeout: 5000 });
    await page.getByRole('tab', { name: /논지 · 관심/ }).click();
    await page.waitForFunction(() => document.body.innerText.includes('기록한 투자 논지'), { timeout: 5000 });

    await page.getByRole('button', { name: '거래 기록' }).click();
    await page.waitForSelector('[aria-label="거래 기록 추가"]', { timeout: 5000 });
    await page.locator('[aria-label="거래 기록 추가"] input').first().fill('NVDA');
    await page.waitForTimeout(200);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('[aria-label="거래 기록 추가"]'), { timeout: 5000 });
    await checkNoOverflow(page, 'desktop PortfolioPage');
    return 'preview + 3 tabs + currency toggle + TradeEntryModal + Escape verified';
  });

  await record('portfolio: keep drafts and reject blank balances, allow explicit zero', async () => {
    await page.getByRole('button', { name: '거래 기록', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: '거래 기록 추가' });
    assert.equal(await dialog.locator('input').first().inputValue(), 'NVDA');
    const numbers = dialog.locator('input[type=number]');
    await numbers.nth(0).fill('1');
    await numbers.nth(1).fill('100');
    await dialog.locator('[type=submit]').click();
    await page.getByRole('tab', { name: '보유 현황' }).click();
    const amount = page.getByLabel('현금 금액');
    const currency = page.getByLabel('현금 통화');
    const apply = page.getByRole('button', { name: '적용', exact: true });
    await amount.fill('123');
    await apply.click();
    await page.getByText(/현금 \$123\.00/).first().waitFor();
    assert.ok(await apply.isDisabled());
    await currency.selectOption('KRW');
    await amount.fill('10000');
    await page.getByRole('tab', { name: /매매일지/ }).click();
    await amount.waitFor({ state: 'detached' });
    await page.getByRole('tab', { name: '보유 현황' }).click();
    assert.equal(await currency.inputValue(), 'KRW');
    assert.equal(await amount.inputValue(), '10000');
    await shot(page, 'cash-draft.png');
    await page.reload();
    await page.getByText(/현금 \$123\.00/).first().waitFor();
    await amount.fill('0');
    await apply.click();
    await page.getByText(/현금 \$0\.00/).first().waitFor();
  });

  await record('desktop: LibraryPage (/library) MastersExplorer filter, compare panel, holdings table', async () => {
    await go(page, '/library');
    await page.waitForSelector('[role="tablist"]', { timeout: 10000 });
    await page.getByRole('tab', { name: /대가|13F/ }).click();
    await page.waitForFunction(() => document.body.innerText.includes('월가 대가·기관 13F'), { timeout: 10000 });
    await page.waitForFunction(() => document.body.innerText.includes('핵심 상위 10종목 비중 차트'), { timeout: 10000 });

    await page.getByRole('button', { name: '다른 대가와 비교' }).click();
    await page.waitForFunction(() => document.body.innerText.includes('두 대가의 공통 보유 종목 비교'), { timeout: 10000 });
    await shot(page, 'desktop-library-masters.png');

    await page.getByLabel('보유 종목 검색').fill('AAPL');
    await page.waitForTimeout(150);
    for (const [tabRe, shotName] of [
      [/원리/, 'desktop-library-principles.png'],
      [/생태계/, 'desktop-library-ecosystem.png'],
      [/전망/, 'desktop-library-outlooks.png'],
      [/용어/, 'desktop-library-glossary.png'],
    ]) {
      await page.getByRole('tab', { name: tabRe }).click();
      await page.waitForTimeout(200);
      await checkNoOverflow(page, `desktop LibraryPage ${shotName}`);
      await shot(page, shotName);
    }
    await checkNoOverflow(page, 'desktop LibraryPage');
    return 'MastersExplorer + ComparePanel + HoldingsTable verified';
  });

  await record('desktop: v2 UX flows (6-axis history, cohort rail + J/K, quick trade, map highlight, compare, Ctrl+K & selection AI, URL filters)', async () => {
    // 1. Market 6-axis interactive history chart & What-If Regime Simulator
    await go(page, '/market');
    await page.locator('[aria-label="6축 판정판"] > div').nth(1).click();
    await page.locator('[aria-label="시장 폭 최근 추이 차트"] svg path').first().waitFor({ timeout: 5000 });
    await page.getByRole('button', { name: '축 추이 닫기' }).click();

    await page.getByRole('button', { name: /전환 조건 시뮬레이터 열기/ }).click();
    const simSec = page.locator('[aria-label="6축 시장 판정 전환 시뮬레이터"]');
    await simSec.waitFor({ timeout: 5000 });
    await simSec.getByRole('button', { name: '신용·변동성 충격' }).click();
    assert.ok((await simSec.innerText()).includes('부담'), 'credit-stress preset must produce 부담 verdict');
    await shot(page, 'desktop-regime-simulator.png');
    await simSec.getByRole('button', { name: '원래 종가로' }).click();
    await simSec.getByRole('button', { name: '접기' }).click();

    // 1b. Macro Cross-Asset 60D vs 1Y Correlation Matrix + Rolling Sparkline + US->KR Lag-1 Transmission
    await go(page, '/market?tab=macro');
    const corrSec = page.locator('[aria-label="교차자산 60일 vs 1년 상관관계 매트릭스"]');
    await corrSec.waitFor({ timeout: 8000 });
    await corrSec.scrollIntoViewIfNeeded();
    assert.ok((await corrSec.locator('tbody tr').count()) >= 6, 'correlation matrix must render asset rows');
    await corrSec.locator('[aria-label="60일 이동 상관계수 추이"]').waitFor({ timeout: 5000 });
    const lagStrip = corrSec.locator('[aria-label="미국장 전일 → 한국장 익일 전이 상관계수"]');
    await lagStrip.waitFor({ timeout: 5000 });
    assert.ok((await lagStrip.innerText()).includes('S&P 500 (전일)'), 'lag-1 US->KR transmission cards must render');
    await lagStrip.getByRole('button', { name: /반도체 SOX \(전일\)/ }).first().click();
    await corrSec.getByText('1거래일 시차 전이', { exact: true }).waitFor({ timeout: 3000 });
    await shot(page, 'desktop-macro-corr-lag.png');
    await lagStrip.getByRole('button', { name: /반도체 SOX \(전일\)/ }).first().click();
    await corrSec.getByRole('button', { name: '구조 변화 (Δ)' }).click();
    await corrSec.getByRole('button', { name: '최근 60일' }).click();
    await shot(page, 'desktop-macro-corr.png');

    // 2. S&P 500 Map held-stock highlight toggle (NVDA was recorded in the portfolio test above)
    await go(page, '/market?tab=themes');
    const highlightBtn = page.getByRole('button', { name: /내 종목 강조/ });
    await highlightBtn.waitFor({ timeout: 5000 });
    await highlightBtn.click();
    assert.equal(await highlightBtn.getAttribute('aria-pressed'), 'true');
    await highlightBtn.click();

    // 3. Screener URL query params (?sector=xlk -> Technology, ?own=held -> NVDA)
    await go(page, '/screener?market=US&sector=xlk');
    await page.waitForSelector('[role="table"]', { timeout: 10000 });
    assert.equal(await page.getByLabel('섹터 필터').inputValue(), 'Technology');
    await go(page, '/screener?market=US&own=held');
    assert.equal(await page.getByLabel('보유 여부 필터').inputValue(), 'held');

    // 4. Compare modal -> Cohort walk -> J/K keyboard stepping -> Stock pre-filled TradeEntryModal
    await go(page, '/screener');
    await page.waitForFunction(() => document.querySelectorAll('[role="table"] [role="row"]').length > 3, { timeout: 10000 });
    const row1 = page.locator('[role="table"] [role="row"]').nth(1);
    const row2 = page.locator('[role="table"] [role="row"]').nth(2);
    const cb1 = row1.locator('input[type="checkbox"]');
    const cb2 = row2.locator('input[type="checkbox"]');
    if (!(await cb1.isChecked())) await cb1.click();
    if (!(await cb2.isChecked())) await cb2.click();
    await page.getByRole('button', { name: /비교함 열기/ }).click();
    const cmpDlg = page.getByRole('dialog', { name: '종목 비교함' });
    await cmpDlg.waitFor({ timeout: 5000 });
    await cmpDlg.getByRole('button', { name: 'AI 비교 분석' }).waitFor();
    await cmpDlg.getByRole('button', { name: '연속 탐색' }).click();
    const rail = page.locator('[aria-label="연속 탐색 목록"]');
    await rail.waitFor({ timeout: 5000 });
    assert.match(await rail.innerText(), /1 \/ \d+/);
    await page.keyboard.press('j');
    await page.waitForFunction(() => document.querySelector('[aria-label="연속 탐색 목록"]')?.textContent?.includes('2 / '), { timeout: 5000 });
    await page.keyboard.press('k');
    await page.waitForFunction(() => document.querySelector('[aria-label="연속 탐색 목록"]')?.textContent?.includes('1 / '), { timeout: 5000 });

    const quickTradeBtn = page.getByRole('button', { name: /거래 기록 추가$/ });
    await quickTradeBtn.click();
    const stockTradeDlg = page.getByRole('dialog', { name: '거래 기록 추가' });
    await stockTradeDlg.waitFor({ timeout: 5000 });
    const tradeUrl = page.url();
    await stockTradeDlg.getByRole('heading').click();
    await page.keyboard.press('j');
    assert.equal(page.url(), tradeUrl, 'cohort hotkey must stop inside the trade dialog');
    const unitPrice = stockTradeDlg.getByLabel('거래 단가', { exact: true });
    await unitPrice.fill('123');
    await stockTradeDlg.locator('input').first().fill('005930.KS');
    assert.equal(await unitPrice.inputValue(), '');
    await unitPrice.fill('456');
    await stockTradeDlg.getByRole('button', { name: /USD/ }).click();
    assert.equal(await unitPrice.inputValue(), '');
    assert.ok((await stockTradeDlg.locator('input').first().inputValue()).length > 0);
    await page.keyboard.press('Escape');
    await stockTradeDlg.waitFor({ state: 'detached', timeout: 5000 });
    await page.getByRole('button', { name: '연속 탐색 닫기' }).click();

    // 5. CommandPalette held zero-query, in-place glossary peek, & AI query handoff
    await page.keyboard.press('Control+k');
    const pal = page.getByRole('dialog', { name: '통합 검색' });
    await pal.waitFor({ timeout: 5000 });
    assert.ok((await pal.innerText()).includes('내 보유 · 관심 종목'));
    const beforeGlossaryUrl = page.url();
    await pal.locator('input').fill('PCE');
    const glossHit = pal.getByRole('button', { name: /바로 보기/ }).first();
    await glossHit.waitFor({ timeout: 5000 });
    await glossHit.click();
    const peekCard = pal.locator('[aria-label="용어 빠른 보기"]');
    await peekCard.waitFor({ timeout: 5000 });
    assert.ok((await peekCard.innerText()).includes('PCE'), 'exact glossary term PCE must rank first');
    assert.equal(page.url(), beforeGlossaryUrl, 'in-place glossary peek must not navigate away from current screen');
    await shot(page, 'desktop-palette-glossary.png');
    await peekCard.getByRole('button', { name: '검색 결과로' }).click();
    await pal.locator('input').fill('반도체 약세 원인');
    await pal.getByText(/AI에게 "반도체 약세 원인" 묻기/).click();
    await page.locator('[aria-label="AI 리서치 도우미"]').waitFor({ timeout: 5000 });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('[aria-label="AI 리서치 도우미"]'), { timeout: 5000 });

    // 6. Global SelectionAiPopover (sentence + short glossary term) & held-stock news filter
    await go(page, '/today');
    await page.evaluate(() => {
      const p = document.querySelector('.briefing-story p');
      if (!p || !p.firstChild) return;
      const range = document.createRange();
      range.setStart(p.firstChild, 0);
      range.setEnd(p.firstChild, Math.min(28, (p.textContent || '').length));
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });
    const selBar = page.getByRole('toolbar', { name: '선택 텍스트 빠른 작업' });
    await selBar.waitFor({ timeout: 5000 });
    await page.keyboard.press('Escape');
    await selBar.waitFor({ state: 'detached', timeout: 2000 });
    await page.evaluate(() => document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true })));
    await selBar.waitFor({ timeout: 5000 });
    await selBar.getByRole('button', { name: 'AI에게 묻기' }).click();
    await page.locator('[aria-label="AI 리서치 도우미"]').waitFor({ timeout: 5000 });
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('[aria-label="AI 리서치 도우미"]'), { timeout: 5000 });

    // Short glossary term selection inside public analysis shows instant definition & stays inside viewport
    const termSelected = await page.evaluate(async () => {
      const roots = Array.from(document.querySelectorAll('main [data-public-analysis]'));
      const targets = ['SOX', 'PCE', 'VIX', '50일선', '200일선', '하이일드', 'FTD'];
      for (const root of roots) {
        const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
        let node = walker.nextNode();
        while (node) {
          const text = node.textContent || '';
          for (const term of targets) {
            const idx = text.indexOf(term);
            if (idx >= 0) {
              node.parentElement?.scrollIntoView({ block: 'center', behavior: 'instant' });
              await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
              const range = document.createRange();
              range.setStart(node, idx);
              range.setEnd(node, idx + term.length);
              const rect = range.getBoundingClientRect();
              if (rect.width > 0 && rect.height > 0 && rect.top >= 0 && rect.bottom <= window.innerHeight) {
                const sel = window.getSelection();
                sel?.removeAllRanges();
                sel?.addRange(range);
                document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
                return term;
              }
            }
          }
          node = walker.nextNode();
        }
      }
      return null;
    });
    assert.ok(termSelected, 'expected a visible glossary term inside main [data-public-analysis]');
    await selBar.waitFor({ timeout: 5000 });
    assert.ok((await selBar.innerText()).length > 20, `expected instant glossary summary for ${termSelected}`);
    const selBox = await selBar.boundingBox();
    const vp = page.viewportSize();
    assert.ok(selBox && vp && selBox.y >= 0 && selBox.y + selBox.height <= vp.height, 'glossary popover must remain inside viewport');
    await shot(page, 'desktop-selection-glossary.png');
    await page.keyboard.press('Escape');
    await selBar.waitFor({ state: 'detached', timeout: 2000 });

    // Held-only stock (NVDA) must be recognized by NewsArchive '★ 내 종목' filter
    await page.getByRole('tab', { name: /주간 뉴스/ }).click();
    await page.getByRole('button', { name: '★ 내 종목' }).waitFor({ timeout: 8000 });
    await shot(page, 'desktop-today-news.png');
    await page.getByRole('button', { name: '★ 내 종목' }).click();
    await page.waitForTimeout(150);
    assert.ok(!(await page.locator('main').innerText()).includes('보유하거나 등록한 관심 종목이 아직 없습니다.'), 'held NVDA must count as my stock in news filter');

    // Inline thesis review on /portfolio?tab=theses + private text stays blocked from SelectionAiPopover
    await go(page, '/portfolio?tab=theses');
    const validateBtn = page.getByRole('button', { name: '검증 완료로 표시' }).first();
    await validateBtn.waitFor({ timeout: 5000 });
    await page.evaluate(() => {
      const p = document.querySelector('main p');
      if (!p || !p.firstChild) return;
      const range = document.createRange();
      range.setStart(p.firstChild, 0);
      range.setEnd(p.firstChild, Math.min(24, (p.textContent || '').length));
      const sel = window.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
      document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
    });
    await page.waitForTimeout(150);
    assert.equal(await selBar.count(), 0, 'private thesis text must never trigger SelectionAiPopover');
    await validateBtn.click();
    const reactivateBtn = page.getByRole('button', { name: '다시 점검 중으로 전환' }).first();
    await reactivateBtn.waitFor({ timeout: 5000 });
    await reactivateBtn.click();
    await validateBtn.waitFor({ timeout: 5000 });

    await checkNoOverflow(page, 'desktop v2 UX flows');
    return '6-axis chart + map highlight + URL filters + cohort J/K + quick trade + in-place Ctrl+K/selection glossary + held news + inline thesis review verified';
  });

  await record('desktop: AiDrawer open, offline verified reply, wide-mode toggle, dark theme, Escape close', async () => {
    await go(page, '/');
    await page.getByRole('button', { name: /AI/i }).first().click();
    await page.waitForSelector('[aria-label="AI 리서치 도우미"]', { timeout: 5000 });

    if (live) await page.getByText('Worker 연결 점검', { exact: true }).waitFor();
    // Selection AI may have already started a briefing conversation in this same tab.
    const newChat = page.getByRole('button', { name: '새 대화 시작' });
    if (await newChat.isVisible()) {
      await newChat.click();
      await newChat.waitFor({ state: 'hidden' });
    }
    await page.locator('[aria-label="AI 리서치 도우미"] button').filter({ hasText: /화두|온도|일정/ }).first().click();
    // The live app resolves a published transport. A blocked request offers the
    // user a local summary explicitly; localhost starts in local-only mode.
    if (live) await page.getByRole('button', { name: '원장 기반 검증 요약 보기' }).click();
    await page.waitForFunction(() => {
      const dlg = document.querySelector('[aria-label="AI 리서치 도우미"]');
      return dlg && dlg.textContent && dlg.textContent.includes('복사');
    }, { timeout: 5000 });
    await shot(page, 'desktop-ai-drawer.png');

    await page.getByRole('button', { name: '넓은 리서치 보기' }).click();
    await page.waitForTimeout(150);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('[aria-label="AI 리서치 도우미"]'), { timeout: 5000 });

    await page.getByRole('button', { name: '다크 모드로 전환' }).click();
    await page.locator('html[data-theme="dark"]').waitFor();
    const darkBtnBg = await page.getByRole('button', { name: 'AI 도우미 열기' }).evaluate((el) => getComputedStyle(el).backgroundColor);
    assert.notEqual(darkBtnBg, 'rgb(255, 255, 255)', 'Dark mode toggle left topbar button stuck in light white background');
    await shot(page, 'desktop-today-dark.png');

    // Dark-mode visual coverage for Regime Simulator, Correlation Matrix, and Portfolio X-Ray
    await go(page, '/market');
    await page.getByRole('button', { name: /전환 조건 시뮬레이터 열기/ }).click();
    await page.locator('[aria-label="6축 시장 판정 전환 시뮬레이터"]').waitFor({ timeout: 5000 });
    await checkNoOverflow(page, 'dark regime simulator');
    await shot(page, 'desktop-regime-simulator-dark.png');

    await go(page, '/market?tab=macro');
    const darkCorr = page.locator('[aria-label="교차자산 60일 vs 1년 상관관계 매트릭스"]');
    await darkCorr.waitFor({ timeout: 8000 });
    await darkCorr.scrollIntoViewIfNeeded();
    await checkNoOverflow(page, 'dark macro correlation');
    await shot(page, 'desktop-macro-corr-dark.png');

    await go(page, '/portfolio');
    const previewBtn = page.getByRole('button', { name: '예시 포트폴리오 미리보기' });
    if (await previewBtn.isVisible()) await previewBtn.click();
    const darkXray = page.locator('[aria-label="포트폴리오 팩터 DNA 및 스트레스 X-Ray"]');
    await darkXray.waitFor({ timeout: 5000 });
    await darkXray.scrollIntoViewIfNeeded();
    await checkNoOverflow(page, 'dark portfolio xray');
    await shot(page, 'desktop-portfolio-xray-dark.png');
    return 'AiDrawer + offline reply + wide toggle + Escape + dark mode engines verified';
  });

  await record('desktop: zero pageErrors, consoleErrors, localHttpErrors', async () => {
    if (trackers.pageErrors.length || trackers.consoleErrors.length || trackers.localHttpErrors.length) {
      throw new Error(JSON.stringify(trackers));
    }
    return '0 pageErrors, 0 consoleErrors, 0 local 4xx/5xx';
  });
  await ctx.close();

  // === 2. TABLET (820x1180 iPad portrait) ===
  const tabCtx = await browser.newContext({ viewport: { width: 820, height: 1180 }, serviceWorkers: 'block' });
  await tabCtx.route('**/*', (r) => r.request().url().startsWith(baseUrl + '/') ? r.continue() : r.abort('blockedbyclient'));
  const tabPage = await tabCtx.newPage();
  const tabTrackers = attachTrackers(tabPage, baseUrl);

  await record('tablet (820x1180): all 6 routes render cleanly with zero overflow/errors', async () => {
    for (const route of ['/', '/market', '/screener', '/stock/NVDA', '/portfolio', '/library']) {
      await tabPage.goto(`${baseUrl}/#${route}`, { waitUntil: 'networkidle' });
      await tabPage.waitForTimeout(300);
      await checkNoOverflow(tabPage, `tablet ${route}`);
    }
    await tabPage.goto(`${baseUrl}/#/screener`, { waitUntil: 'networkidle' });
    await tabPage.waitForSelector('[role="table"]', { timeout: 10000 });
    await shot(tabPage, 'tablet-screener.png');
    if (tabTrackers.pageErrors.length || tabTrackers.consoleErrors.length || tabTrackers.localHttpErrors.length) {
      throw new Error(JSON.stringify(tabTrackers));
    }
    return '6 routes, 0 overflow, 0 errors';
  });
  await tabCtx.close();

  // === 3. PHONE (390x844) ===
  const mobCtx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await mobCtx.route('**/*', (r) => r.request().url().startsWith(baseUrl + '/') ? r.continue() : r.abort('blockedbyclient'));
  const mobPage = await mobCtx.newPage();
  const mobTrackers = attachTrackers(mobPage, baseUrl);

  await record('phone (390x844): all 6 routes + mobile screener card list & inspector, zero overflow/errors', async () => {
    for (const route of ['/', '/market', '/stock/NVDA', '/portfolio', '/library']) {
      await mobPage.goto(`${baseUrl}/#${route}`, { waitUntil: 'networkidle' });
      await mobPage.waitForTimeout(300);
      await checkNoOverflow(mobPage, `phone ${route}`);
    }
    await mobPage.goto(`${baseUrl}/#/screener`, { waitUntil: 'networkidle' });
    await mobPage.waitForSelector('[aria-label="모바일 스크리너 종목 목록"]', { timeout: 10000 });
    await checkNoOverflow(mobPage, 'phone /screener');
    await shot(mobPage, 'phone-screener.png');

    await mobPage.locator('[aria-label="모바일 스크리너 종목 목록"] [role="listitem"]').first().click();
    await mobPage.waitForSelector('[aria-label="종목 근거 인스펙터"]', { timeout: 5000 });
    await shot(mobPage, 'phone-screener-inspector.png');

    // Phone visual & overflow coverage for Regime Simulator, Correlation Matrix, and Portfolio X-Ray
    await mobPage.goto(`${baseUrl}/#/market`, { waitUntil: 'networkidle' });
    await mobPage.getByRole('button', { name: /전환 조건 시뮬레이터 열기/ }).click();
    await mobPage.locator('[aria-label="6축 시장 판정 전환 시뮬레이터"]').waitFor({ timeout: 5000 });
    await checkNoOverflow(mobPage, 'phone regime simulator');
    await shot(mobPage, 'phone-regime-simulator.png');

    await mobPage.goto(`${baseUrl}/#/market?tab=macro`, { waitUntil: 'networkidle' });
    const mobCorr = mobPage.locator('[aria-label="교차자산 60일 vs 1년 상관관계 매트릭스"]');
    await mobCorr.waitFor({ timeout: 8000 });
    await mobCorr.scrollIntoViewIfNeeded();
    await checkNoOverflow(mobPage, 'phone macro correlation');
    await shot(mobPage, 'phone-macro-corr.png');

    await mobPage.goto(`${baseUrl}/#/portfolio`, { waitUntil: 'networkidle' });
    await mobPage.getByRole('button', { name: '예시 포트폴리오 미리보기' }).click();
    const mobXray = mobPage.locator('[aria-label="포트폴리오 팩터 DNA 및 스트레스 X-Ray"]');
    await mobXray.waitFor({ timeout: 5000 });
    await mobXray.scrollIntoViewIfNeeded();
    await checkNoOverflow(mobPage, 'phone portfolio xray');
    await shot(mobPage, 'phone-portfolio-xray.png');

    if (mobTrackers.pageErrors.length || mobTrackers.consoleErrors.length || mobTrackers.localHttpErrors.length) {
      throw new Error(JSON.stringify(mobTrackers));
    }
    return '6 routes + mobile virtualized cards + inspector, 0 overflow, 0 errors';
  });
  await record('small phone (320x568): expanded criteria and trends leave results reachable', async () => {
    await mobPage.setViewportSize({ width: 320, height: 568 });
    await mobPage.goto(baseUrl + '/#/screener', { waitUntil: 'networkidle' });
    await mobPage.reload({ waitUntil: 'networkidle' });
    const criteria = mobPage.locator('.aio-screener summary').first();
    await criteria.click({ timeout: 5000 });
    const expand = mobPage.getByRole('button', { name: /추이 패널 펼치기/ });
    if (await expand.isVisible()) await expand.click();
    const list = mobPage.getByRole('list', { name: '모바일 스크리너 종목 목록' });
    const first = list.getByRole('listitem').first();
    await first.waitFor({ timeout: 5000 });
    assert.ok(await list.evaluate(el => el.clientHeight >= 160), 'Mobile results list collapsed');
    await first.scrollIntoViewIfNeeded();
    await checkNoOverflow(mobPage, 'small phone /screener');
    await shot(mobPage, 'small-phone-expanded.png');
    await first.click({ timeout: 5000 });
    await mobPage.waitForSelector('[aria-label="종목 근거 인스펙터"]', { timeout: 5000 });
    if (Object.values(mobTrackers).some(errors => errors.length)) throw new Error(JSON.stringify(mobTrackers));
  });
  await record('compact AI drawer keeps close and focused input visible', async () => {
    await go(mobPage, '/');
    for (const [width, height] of [[320, 205], [640, 410]]) {
      await mobPage.setViewportSize({ width, height });
      await mobPage.getByRole('button', { name: 'AI 도우미 열기' }).click();
      const input = mobPage.getByRole('textbox', { name: '분석 질문' });
      const close = mobPage.getByRole('button', { name: 'AI 도우미 닫기' });
      await input.focus();
      await mobPage.evaluate(() => document.fonts.ready);
      for (const control of [input, close]) {
        const box = await control.boundingBox();
        assert.ok(box && box.y >= 0 && box.y + box.height <= height && box.x >= 0 && box.x + box.width <= width,
          `AI drawer clipped a control at ${width}x${height}: ${JSON.stringify(box)}`);
      }
      await close.click();
    }
  });
  await mobCtx.close();
} finally {
  await browser.close();
  server?.close();
}

if (outDir) {
  fs.writeFileSync(path.join(outDir, 'summary.json'), `${JSON.stringify({ ok: !hasFailure, target: live ? baseUrl : 'local', results }, null, 2)}\n`);
}
console.log(`\nLIVE BROWSER SUMMARY: ${results.filter((r) => r.status === 'PASS').length}/${results.length} PASS`);
if (hasFailure) process.exit(1);
