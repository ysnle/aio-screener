// Replay 종목 / 포트폴리오 / 스크리너 / 테마와 섹터 on a full published data root at a frozen clock.
// node replay-me.mjs --data <dir with the whole public-data tree> [--vp desktop,phone] [--only key,...] [--noshots] [--dark] [--out replay-1203b]
// The data root must hold every file the screens read (screener.json, company-profiles/, ...): a missing file falls
// through to the working tree's public-data, which is how the earlier live1203 shots showed 12/1 prices.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { startLocalServer } from '../../../scripts/lib/browser-gate.mjs';
import { mutationCounterScript, settle, warm, outline, fullShot, scrollTop, VIEWPORTS } from './lib.mjs';

const argv = process.argv.slice(2);
const opt = (n, d = null) => (argv.includes(n) ? argv[argv.indexOf(n) + 1] : d);
const DATA = resolve(opt('--data'));
const AT = opt('--at', '2026-12-03T13:50:00Z');
const vps = (opt('--vp', 'desktop,phone')).split(',');
const ONLY = (opt('--only', '') || '').split(',').filter(Boolean);
const SHOTS = !argv.includes('--noshots');
const DARK = argv.includes('--dark');
const OUT = join(import.meta.dirname, '..', 'shots-after', opt('--out', 'replay-1203b'));
mkdirSync(join(OUT, 'text'), { recursive: true });

const view = (v) => async (page) => page.evaluate((val) => { const el = document.querySelector(`.page.active > .page-views > [data-view="${val}"]`); if (el) { el.click(); return true; } return false; }, v);
const tab = (label) => async (page) => page.evaluate((l) => { const el = [...document.querySelectorAll('.page.active [role=tab]')].find((e) => e.textContent.trim().startsWith(l)); if (el) { el.click(); return true; } return false; }, label);
const S = [];
const add = (key, hash, o = {}) => S.push({ key, hash, ...o });
for (const sym of ['CRM', 'NVDA', 'PATH', 'MDB', 'KO', 'SNOW', 'BF-B', 'AAPL', 'S', '005930.KS']) {
  for (const v of ['overview', 'outlook', 'business']) add(`ticker-${sym}-${v}`, `#ticker?sym=${sym}`, { act: view(v) });
  add(`fundamental-${sym}`, `#fundamental?sym=${sym}`);
}
// Every preset through the condition select (the select's change handler re-runs the screen).
const preset = (id) => async (page) => { await tab('후보')(page); return page.evaluate((v) => { const s = document.getElementById('scr-screen-select'); if (!s || ![...s.options].some((o) => o.value === v)) return false; s.value = v; s.dispatchEvent(new Event('change', { bubbles: true })); return true; }, id); };
for (const id of ['preset-balanced', 'preset-momentum', 'preset-trend', 'preset-lowvol', 'preset-quality', 'preset-pivot-quiet', 'preset-breakout-volume']) add(`screener-${id.replace('preset-', '')}`, '#screener', { act: preset(id) });
add('screener-validation', '#screener', { act: tab('사후 검증') });
if (argv.includes('--themes')) {
  for (const v of ['summary', 'map', 'rank', 'scenario', 'ai', 'korea']) add(`themes-${v}`, '#themes', { act: view(v) });
  add('theme-software', '#themes?theme=software', { extra: ['#theme-detail-panel'] });
  add('theme-semiconductor', '#themes?theme=semiconductor', { extra: ['#theme-detail-panel'] });
}
const openFolds = (...ids) => async (page) => page.evaluate((list) => { for (const id of list) { const d = document.getElementById(id); if (d) d.open = true; } return true; }, ids);
add('portfolio-empty', '#portfolio');
add('portfolio-usd', '#portfolio', { seed: [['NVDA', 3, 100], ['CRM', 4, 250]] });
add('portfolio-seeded', '#portfolio', { seed: [['NVDA', 3, 100], ['CRM', 4, 250], ['005930.KS', 5, 50000]] });
add('portfolio-folds', '#portfolio', { act: openFolds('pf-records-fold', 'pf-check-fold', 'pf-settings-fold') });
// The two-currency state with a base chosen: the settings input converts the mixed holdings at the app's close.
add('portfolio-krw-base', '#portfolio', { act: async (page) => page.evaluate(() => { const d = document.getElementById('pf-settings-fold'); if (d) d.open = true; const i = document.getElementById('pf-base-currency-input'); if (!i) return false; i.value = 'KRW'; i.dispatchEvent(new Event('change', { bubbles: true })); return true; }) });
for (const r of ['principles', 'masters', 'atlas', 'guide']) add(`library-${r}`, `#${r}`);
const panel = async (page) => { await page.evaluate(() => { const p = document.getElementById('ai-panel'); if (p && p.getAttribute('aria-hidden') !== 'false') (document.getElementById('topbar-ai-btn') || {}).click?.(); }); await page.waitForTimeout(900); return true; };
for (const [k, h] of [['home', '#home'], ['ticker-CRM', '#ticker?sym=CRM'], ['ticker-005930', '#ticker?sym=005930.KS'], ['fundamental-NVDA', '#fundamental?sym=NVDA'], ['screener', '#screener'], ['portfolio', '#portfolio'], ['signal', '#signal'], ['themes', '#themes'], ['macro', '#macro'], ['principles', '#principles']]) add(`ai-panel-${k}`, h, { act: panel, extra: ['#ai-panel'] });
add('glossary', '#home', { act: async (page) => page.evaluate(() => { const b = document.querySelector('[data-action="openGlossary"]'); b?.click(); return !!b; }), extra: ['#glossary-modal'] });

const server = await startLocalServer(0, { label: 'replay-me', timeoutMs: 30000, env: { AIO_BROWSER_DATA_ROOT: DATA } });
const base = `http://127.0.0.1:${server.port}`;
const browser = await chromium.launch();
try {
  for (const vp of vps) {
    const phone = vp === 'phone';
    const context = await browser.newContext({ viewport: VIEWPORTS[vp], deviceScaleFactor: 1, isMobile: phone, hasTouch: phone, locale: 'ko-KR', timezoneId: 'Asia/Seoul', serviceWorkers: 'block', colorScheme: DARK ? 'dark' : 'light' });
    await context.clock.setFixedTime(new Date(AT));
    await context.addInitScript(mutationCounterScript);
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message.slice(0, 200)));
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|ERR_|CORS/.test(m.text())) errors.push(m.text().slice(0, 200)); });
    await page.route('**/*', (route) => { const u = route.request().url(); if (u.startsWith(base) && route.request().method() !== 'POST') return route.continue().catch(() => {}); if (/cdn\.jsdelivr\.net|unpkg\.com|cdnjs\.cloudflare\.com/.test(u)) return route.continue().catch(() => {}); return route.abort().catch(() => {}); });
    await page.goto(`${base}/index.html#home`, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForFunction(() => typeof window.showPage === 'function' && document.querySelector('.page.active'), null, { timeout: 60000 });
    await settle(page, null, { maxMs: 25000 });
    for (const st of S) {
      if (ONLY.length && !ONLY.includes(st.key)) continue;
      errors.length = 0;
      try {
        if (st.seed) {
          await page.evaluate(() => { location.hash = '#portfolio'; }); await page.waitForTimeout(1200); await settle(page, null, { maxMs: 12000 });
          await page.evaluate(async () => { if (typeof window.savePortfolioData === 'function') { await window.savePortfolioData([], { replace: true }); window.renderPortfolio?.(); } });
          await page.waitForTimeout(800);
          for (const [sym, qty, cost] of st.seed) {
            const open = page.locator('#page-portfolio button[data-action="_aioTogglePortfolioEntry"]:visible').first();
            if (!(await page.locator('#pf-entry-section.is-open #pf-add-ticker').isVisible().catch(() => false)) && await open.count()) await open.click();
            await page.waitForSelector('#pf-entry-section.is-open #pf-add-ticker', { state: 'visible', timeout: 8000 });
            await page.fill('#pf-add-ticker', sym); await page.fill('#pf-add-qty', String(qty)); await page.fill('#pf-add-cost', String(cost));
            await page.click('#page-portfolio button[data-action="addPortfolioPosition"]');
            await page.waitForTimeout(1500);
          }
          const close = page.locator('#page-portfolio button[data-action="_aioTogglePortfolioEntry"]:visible').first();
          if (await page.locator('#pf-entry-section.is-open').count() && await close.count()) await close.click().catch(() => {});
        }
        await page.evaluate(() => { location.hash = '#home'; });
        await page.waitForTimeout(300);
        await page.evaluate((h) => { location.hash = h; }, st.hash);
        await page.waitForTimeout(900);
        await settle(page, null, { maxMs: 15000 });
        if (st.act) { await st.act(page); await page.waitForTimeout(1000); await settle(page, null, { maxMs: 15000 }); }
        if (st.extra) await page.waitForFunction((sel) => { const el = document.querySelector(sel); return el && el.getBoundingClientRect().width > 0 && el.innerText.trim().length > 40; }, st.extra[0], { timeout: 15000 }).catch(() => {});
        await warm(page); await scrollTop(page); await page.waitForTimeout(300);
        const o = await outline(page, st.extra || []);
        const name = `${st.key}-${vp}-${DARK ? 'dark' : 'light'}`;
        const lines = [`# ${name} route=${o.route} hash=${o.hash} docOverflowX=${o.docOverflowX} blocks=${o.blocks.length}`, ...errors.map((e) => `! ${e}`)];
        for (const b of o.blocks) lines.push(`[${b.kind}${b.folded ? ' FOLDED' : ''} n=${b.numbers} y=${b.screen}] ${b.sel} :: ${b.full}`);
        writeFileSync(join(OUT, 'text', `${name}.txt`), lines.join('\n'));
        if (SHOTS) { await page.screenshot({ path: join(OUT, `${name}-fold.png`) }); await fullShot(page, join(OUT, `${name}.png`), VIEWPORTS[vp]).catch(() => {}); }
        console.log(name, o.blocks.length, errors.length ? errors.slice(0, 2) : '');
      } catch (e) { console.log(st.key, vp, 'FAILED', e.message.slice(0, 200)); }
    }
    await context.close();
  }
} finally { await browser.close(); server.kill(); }
