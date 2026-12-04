// One state, one shot: open a hash at a frozen clock on the replay data, run an action, screenshot an element (or the page).
// node shot-el.mjs --data <dir> --hash '#market-news' [--at ISO] [--vp desktop|phone] [--dark] [--act 'js'] [--sel css] --out <png>
//   [--text] prints the element's innerText.
import { resolve } from 'node:path';
import { chromium } from 'playwright';
import { startLocalServer } from '../../../scripts/lib/browser-gate.mjs';
import { mutationCounterScript, settle, warm, fullShot, VIEWPORTS } from './lib.mjs';

const argv = process.argv.slice(2);
const opt = (n, d = null) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : d);
const vp = opt('--vp', 'desktop'); const phone = vp === 'phone';
const server = await startLocalServer(0, { label: 'shot-el', timeoutMs: 30000, env: { AIO_BROWSER_DATA_ROOT: resolve(opt('--data')) } });
const base = `http://127.0.0.1:${server.port}`;
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: VIEWPORTS[vp], deviceScaleFactor: 1, isMobile: phone, hasTouch: phone, locale: 'ko-KR', timezoneId: 'Asia/Seoul', serviceWorkers: 'block', colorScheme: argv.includes('--dark') ? 'dark' : 'light' });
  await context.clock.setFixedTime(new Date(opt('--at', '2026-12-03T13:50:00Z')));
  await context.addInitScript(mutationCounterScript);
  const page = await context.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', e.message.slice(0, 200)));
  await page.route('**/*', (route) => { const u = route.request().url(); if (u.startsWith(base) && route.request().method() !== 'POST') return route.continue().catch(() => {}); if (/cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com/.test(u)) return route.continue().catch(() => {}); return route.abort().catch(() => {}); });
  await page.goto(`${base}/index.html#home`, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => typeof window.showPage === 'function' && document.querySelector('.page.active'), null, { timeout: 60000 });
  await settle(page, null, { maxMs: 25000 });
  await page.evaluate((h) => { location.hash = h; }, opt('--hash', '#home'));
  await page.waitForTimeout(900); await settle(page, null, { maxMs: 15000 });
  if (opt('--act')) { await page.evaluate(opt('--act')); await page.waitForTimeout(1200); await settle(page, null, { maxMs: 15000 }); }
  await warm(page);
  const sel = opt('--sel');
  if (sel && argv.includes('--text')) console.log(await page.locator(sel).first().innerText());
  if (sel && !argv.includes('--full')) {
    const loc = page.locator(sel).first();
    await loc.scrollIntoViewIfNeeded();
    await loc.screenshot({ path: opt('--out') });
  } else await fullShot(page, opt('--out'), VIEWPORTS[vp]);
} finally { await browser.close(); server.kill(); }
