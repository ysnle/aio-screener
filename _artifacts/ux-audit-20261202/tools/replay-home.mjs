// Replay 오늘 / 브리핑 / 뉴스(주요·발표·시황·전체) on a full published data root at frozen clocks.
// node replay-home.mjs --data <dir with the whole public-data tree> [--clock 2250,0830] [--vp desktop,phone] [--only key,...] [--noshots] [--dark] [--out replay-1203b]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { startLocalServer } from '../../../scripts/lib/browser-gate.mjs';
import { mutationCounterScript, settle, warm, outline, fullShot, scrollTop, VIEWPORTS } from './lib.mjs';

const argv = process.argv.slice(2);
const opt = (n, d = null) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : d);
const DATA = resolve(opt('--data'));
const CLOCKS = { 2250: '2026-12-03T13:50:00Z', '0830': '2026-12-03T23:30:00Z' };
const clocks = (opt('--clock', '2250,0830')).split(',');
const vps = (opt('--vp', 'desktop,phone')).split(',');
const ONLY = (opt('--only', '') || '').split(',').filter(Boolean);
const SHOTS = !argv.includes('--noshots');
const DARK = argv.includes('--dark');
const OUT = join(import.meta.dirname, '..', 'shots-after', opt('--out', 'replay-1203b'));
mkdirSync(join(OUT, 'text'), { recursive: true });

const view = (v) => async (page) => page.evaluate((val) => { const el = document.querySelector(`.page.active > .page-views > [data-view="${val}"]`); if (el) { el.click(); return true; } return false; }, v);
const S = [['home', '#home'], ['briefing', '#briefing']];
for (const v of ['main', 'releases', 'timeline', 'feed']) S.push([`news-${v}`, '#market-news', view(v)]);

const server = await startLocalServer(0, { label: 'replay-home', timeoutMs: 30000, env: { AIO_BROWSER_DATA_ROOT: DATA } });
const base = `http://127.0.0.1:${server.port}`;
const browser = await chromium.launch();
const heights = {};
try {
  for (const ck of clocks) for (const vp of vps) {
    const phone = vp === 'phone';
    const context = await browser.newContext({ viewport: VIEWPORTS[vp], deviceScaleFactor: 1, isMobile: phone, hasTouch: phone, locale: 'ko-KR', timezoneId: 'Asia/Seoul', serviceWorkers: 'block', colorScheme: DARK ? 'dark' : 'light' });
    await context.clock.setFixedTime(new Date(CLOCKS[ck]));
    await context.addInitScript(mutationCounterScript);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message.slice(0, 200)));
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_|CORS/.test(m.text())) errors.push(m.text().slice(0, 200)); });
    await page.route('**/*', (route) => { const u = route.request().url(); if (u.startsWith(base) && route.request().method() !== 'POST') return route.continue().catch(() => {}); if (/cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com/.test(u)) return route.continue().catch(() => {}); return route.abort().catch(() => {}); });
    await page.goto(`${base}/index.html#home`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => typeof window.showPage === 'function' && document.querySelector('.page.active'), null, { timeout: 60000 });
    await settle(page, null, { maxMs: 25000 });
    for (const [key, hash, act] of S) {
      if (ONLY.length && !ONLY.includes(key)) continue;
      errors.length = 0;
      try {
        await page.evaluate(() => { location.hash = '#guide'; });
        await page.waitForTimeout(300);
        await page.evaluate((h) => { location.hash = h; }, hash);
        await page.waitForTimeout(900);
        await settle(page, null, { maxMs: 15000 });
        if (act) { await act(page); await page.waitForTimeout(1000); await settle(page, null, { maxMs: 15000 }); }
        await warm(page); await scrollTop(page); await page.waitForTimeout(300);
        const o = await outline(page);
        const meta = await page.evaluate(() => {
          const pg = document.querySelector('.page.active');
          const chip = [...document.querySelectorAll('[id*="quote-status"], .quote-status, [data-quote-status]')].filter((e) => e.getBoundingClientRect().width > 0).map((e) => e.innerText.trim()).slice(0, 3);
          return { height: pg ? Math.round(pg.getBoundingClientRect().height) : 0, chip };
        });
        const name = `${key}-${vp}-${DARK ? 'dark' : 'light'}-${ck}`;
        heights[name] = meta.height;
        const lines = [`# ${name} route=${o.route} hash=${o.hash} docOverflowX=${o.docOverflowX} blocks=${o.blocks.length} height=${meta.height} screens=${(meta.height / VIEWPORTS[vp].height).toFixed(2)} chip=${JSON.stringify(meta.chip)}`, ...errors.map((e) => `! ${e}`)];
        for (const b of o.blocks) lines.push(`[${b.kind}${b.folded ? ' FOLDED' : ''} n=${b.numbers} y=${b.screen}] ${b.sel} :: ${b.full}`);
        writeFileSync(join(OUT, 'text', `${name}.txt`), lines.join('\n'));
        if (SHOTS) { await page.screenshot({ path: join(OUT, `${name}-fold.png`) }); await fullShot(page, join(OUT, `${name}.png`), VIEWPORTS[vp]).catch(() => {}); }
        console.log(name, o.blocks.length, meta.height, errors.length ? errors.slice(0, 2) : '');
      } catch (e) { console.log(key, vp, 'FAILED', e.message.slice(0, 200)); }
    }
    await context.close();
  }
} finally { await browser.close(); server.kill(); }
