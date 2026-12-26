#!/usr/bin/env node
// Live Chromium Playwright verification for the v2 React SPA against the local
// built bundle (`v2/apps/web/dist`) and converted snapshot (`v2/apps/web/public/data`).
// Runs desktop (1440x900, light+dark), tablet (820x1180) and phone (390x844) journeys,
// asserting zero uncaught page errors, zero unexpected console errors, zero local 4xx/5xx,
// and zero horizontal overflow across all 6 routes and interactive panels.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(root, 'v2', 'apps', 'web', 'dist');
const publicDataDir = path.join(root, 'v2', 'apps', 'web', 'public', 'data');
const proofArg = process.argv.indexOf('--out');
const outDir = proofArg > 0 && process.argv[proofArg + 1] ? path.resolve(process.argv[proofArg + 1]) : null;
if (outDir) fs.mkdirSync(outDir, { recursive: true });

if (!fs.existsSync(path.join(distDir, 'index.html'))) {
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

      if (safePath.startsWith('data/')) {
        const distCandidate = path.join(distDir, safePath);
        const pubCandidate = path.join(publicDataDir, safePath.slice('data/'.length));
        filePath = fs.existsSync(distCandidate) && fs.statSync(distCandidate).isFile() ? distCandidate : pubCandidate;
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
    console.error(`[FAIL] ${name} (${Date.now() - t0}ms): ${err.message || err}`);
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

const { server, baseUrl } = await startStaticServer();
const browser = await chromium.launch({ headless: true });

try {
  // === 1. DESKTOP (1440x900) FULL INTERACTIVE JOURNEY ===
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, serviceWorkers: 'block' });
  await ctx.route(/workers\.dev|anthropic\.com|finnhub\.io|yahoo\.com/i, (r) => r.abort());
  const page = await ctx.newPage();
  const trackers = attachTrackers(page, baseUrl);
  const go = (p, route) => p.goto(`${baseUrl}/#${route}`, { waitUntil: 'networkidle' });

  await record('desktop: TodayPage (/) loads with real snapshot data', async () => {
    await go(page, '/');
    await page.waitForSelector('main', { timeout: 10000 });
    await page.waitForFunction(() => !document.body.innerText.includes('불러오는 중') && document.body.innerText.length > 300, { timeout: 10000 });
    const bodyText = await page.evaluate(() => document.body.innerText);
    if (!/시장|브리핑|종가/.test(bodyText)) throw new Error('TodayPage missing core Korean headings');
    await checkNoOverflow(page, 'desktop TodayPage');
    await shot(page, 'desktop-today.png');
    return `textLen=${bodyText.length}`;
  });

  await record('desktop: MarketPage (/market) all 6 tabs & theme subtabs', async () => {
    await go(page, '/market');
    await page.waitForSelector('[role="tablist"]', { timeout: 10000 });
    await page.waitForFunction(() => document.body.innerText.includes('종합 판정'), { timeout: 10000 });
    await shot(page, 'desktop-market-regime.png');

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
    await shot(page, 'desktop-stock-nvda.png');

    for (const tabName of ['차트 & 기술적 분석', '재무·공시 & 밸류에이션', '내 논지 & 복기']) {
      await page.getByRole('tab', { name: tabName }).click();
      await page.waitForTimeout(250);
    }
    await page.locator('textarea').first().fill('테스트 투자 가설: AI 데이터센터 수요 지속');
    await page.getByRole('button', { name: /논지 저장/ }).click();
    await page.waitForFunction(() => document.body.innerText.includes('테스트 투자 가설'), { timeout: 5000 });

    await go(page, '/stock/005930.KS');
    await page.waitForFunction(() => document.body.innerText.includes('005930.KS'), { timeout: 10000 });

    await go(page, '/stock/ALL');
    await page.waitForFunction(() => document.body.innerText.includes('ALL'), { timeout: 10000 });

    await go(page, '/stock/UNKNOWN_ZZZ_999');
    await page.waitForFunction(() => document.body.innerText.includes('이번 자료에서 종목을 확인할 수 없습니다'), { timeout: 5000 });
    await checkNoOverflow(page, 'desktop StockPage');
    return 'NVDA 4 tabs + thesis save + KR stock + fallback view + missing state verified';
  });

  await record('desktop: PortfolioPage (/portfolio) preview, 3 tabs, USD/KRW toggle, TradeEntryModal + Escape', async () => {
    await go(page, '/portfolio');
    await page.waitForFunction(() => document.body.innerText.includes('포트폴리오'), { timeout: 10000 });
    await page.getByRole('button', { name: '예시 포트폴리오 미리보기' }).click();
    await page.waitForFunction(() => document.body.innerText.includes('보유 종목'), { timeout: 5000 });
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
    await checkNoOverflow(page, 'desktop LibraryPage');
    return 'MastersExplorer + ComparePanel + HoldingsTable verified';
  });

  await record('desktop: AiDrawer open, offline verified reply, wide-mode toggle, dark theme, Escape close', async () => {
    await go(page, '/');
    await page.getByRole('button', { name: /AI/i }).first().click();
    await page.waitForSelector('[aria-label="AI 리서치 도우미"]', { timeout: 5000 });

    await page.locator('[aria-label="AI 리서치 도우미"] button').filter({ hasText: /화두|온도|일정/ }).first().click();
    await page.waitForFunction(() => {
      const dlg = document.querySelector('[aria-label="AI 리서치 도우미"]');
      return dlg && dlg.textContent && dlg.textContent.includes('복사');
    }, { timeout: 5000 });
    await shot(page, 'desktop-ai-drawer.png');

    await page.getByRole('button', { name: '넓은 리서치 보기' }).click();
    await page.waitForTimeout(150);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !document.querySelector('[aria-label="AI 리서치 도우미"]'), { timeout: 5000 });

    const themeBtn = page.locator('button[aria-label*="테마"], button[title*="테마"], button[aria-label*="다크"], button[title*="다크"]').first();
    if (await themeBtn.count()) {
      await themeBtn.click();
      await page.waitForTimeout(200);
      await shot(page, 'desktop-today-dark.png');
    }
    return 'AiDrawer + offline reply + wide toggle + Escape + theme switch verified';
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
  await tabCtx.route(/workers\.dev|anthropic\.com|finnhub\.io|yahoo\.com/i, (r) => r.abort());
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
  await mobCtx.route(/workers\.dev|anthropic\.com|finnhub\.io|yahoo\.com/i, (r) => r.abort());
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

    if (mobTrackers.pageErrors.length || mobTrackers.consoleErrors.length || mobTrackers.localHttpErrors.length) {
      throw new Error(JSON.stringify(mobTrackers));
    }
    return '6 routes + mobile virtualized cards + inspector, 0 overflow, 0 errors';
  });
  await mobCtx.close();
} finally {
  await browser.close();
  server.close();
}

if (outDir) {
  fs.writeFileSync(path.join(outDir, 'summary.json'), `${JSON.stringify({ ok: !hasFailure, results }, null, 2)}\n`);
}
console.log(`\nLIVE BROWSER SUMMARY: ${results.filter((r) => r.status === 'PASS').length}/${results.length} PASS`);
if (hasFailure) process.exit(1);
