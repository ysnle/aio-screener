// Replay the 12/3 real data at frozen clocks for 시장 상태 / 매크로 / 금리와 환율 / 기술적 분석.
// node replay.mjs --data <overlay dir> [--clock 2250|0830] [--vp desktop,phone] [--only signal-now,...] [--noshots] [--dark] [--out replay-1203b]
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
const OUT = join(import.meta.dirname, '..', 'shots-after', opt('--out', 'replay-1203'));
mkdirSync(join(OUT, 'text'), { recursive: true });

const ROUTES = [['signal', '#signal'], ['breadth', '#breadth'], ['sentiment', '#sentiment'], ['macro', '#macro'], ['fxbond', '#fxbond'], ['charts', '#charts?sym=NVDA']];
const server = await startLocalServer(0, { label: 'replay', timeoutMs: 30000, env: { AIO_BROWSER_DATA_ROOT: DATA } });
const base = `http://127.0.0.1:${server.port}`;
const browser = await chromium.launch();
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
    for (const [rid, hash] of ROUTES) {
      await page.evaluate(() => { location.hash = '#home'; });
      await page.waitForTimeout(300);
      await page.evaluate((h) => { location.hash = h; }, hash);
      await page.waitForTimeout(800);
      await settle(page, null, { maxMs: 15000 });
      const views = await page.evaluate(() => [...document.querySelectorAll('.page.active > .page-views > [data-view]')].map((e) => e.dataset.view));
      const list = (rid === 'signal' || rid === 'macro' || rid === 'fxbond' || rid === 'charts') && views.length ? views : [''];
      // 매크로 › 주제별 shows one chapter at a time: each chapter is its own key (macro-topics-1 … macro-topics-10).
      const expanded = [];
      for (const v of list) {
        if (rid === 'macro' && v === 'topics') {
          await page.evaluate(() => document.querySelector('.page.active > .page-views > [data-view="topics"]')?.click());
          await page.waitForTimeout(900); await settle(page, null, { maxMs: 15000 });
          const ids = await page.evaluate(() => [...document.querySelectorAll('#macro-chapters .mx-ch')].map((e) => e.dataset.chapter));
          ids.forEach((id, i) => expanded.push({ v, chapter: id, key: `macro-topics-${i + 1}` }));
          if (!ids.length) expanded.push({ v, key: 'macro-topics' });
        } else expanded.push({ v, key: v ? `${rid}-${v}` : rid });
      }
      for (const { v, key, chapter } of expanded) {
        if (ONLY.length && !ONLY.includes(key) && !(chapter && ONLY.includes('macro-topics'))) continue;
        errors.length = 0;
        if (v) { await page.evaluate((val) => document.querySelector(`.page.active > .page-views > [data-view="${val}"]`)?.click(), v); await page.waitForTimeout(900); await settle(page, null, { maxMs: 15000 }); }
        if (chapter) { await page.evaluate((id) => { const pick = window.__aioMacroTopicPick || window.AIO?.__aioMacroTopicPick; if (pick) pick(id); else document.querySelectorAll('#macro-chapters .mx-ch').forEach((c) => { c.hidden = c.dataset.chapter !== id; }); }, chapter); await page.waitForTimeout(400); }
        await warm(page); await scrollTop(page); await page.waitForTimeout(300);
        const o = await outline(page);
        const name = `${key}-${vp}-${DARK ? 'dark' : 'light'}-${ck}`;
        const lines = [`# ${name} route=${o.route} hash=${o.hash} docOverflowX=${o.docOverflowX} blocks=${o.blocks.length}`, ...errors.map((e) => `! ${e}`)];
        for (const b of o.blocks) lines.push(`[${b.kind}${b.folded ? ' FOLDED' : ''} n=${b.numbers} y=${b.screen}] ${b.sel} :: ${b.full}`);
        writeFileSync(join(OUT, 'text', `${name}.txt`), lines.join('\n'));
        if (SHOTS) { await page.screenshot({ path: join(OUT, `${name}-fold.png`) }); await fullShot(page, join(OUT, `${name}.png`), VIEWPORTS[vp]).catch(() => {}); }
        console.log(name, o.blocks.length, errors.length ? errors.slice(0, 2) : '');
      }
    }
    await context.close();
  }
} finally { await browser.close(); server.kill(); }
