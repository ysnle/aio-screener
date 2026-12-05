// node crawl.mjs [desktop|phone] [--live] [--only=key1,key2]
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { openBrowser, openPage, boot, go, warm, settle, outline, fullShot, scrollTop, VIEWPORTS } from './lib.mjs';

const vp = process.argv[2] || 'desktop';
const LIVE = process.argv.includes('--live');
const ONLY = (process.argv.find((a) => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const base = LIVE ? 'https://ysnle.github.io/aio-screener' : 'http://127.0.0.1:8765';
const OUT = join(import.meta.dirname, '..');
const tag = (LIVE ? 'live-' : '') + (process.env.AUDIT_SCHEME === 'dark' ? 'dark-' : '');
mkdirSync(join(OUT, 'shots'), { recursive: true }); mkdirSync(join(OUT, 'outlines'), { recursive: true });

const view = (v) => async (page) => page.evaluate((val) => { const el = document.querySelector(`.page.active > .page-views > [data-view="${val}"]`); if (el) { el.click(); return true; } return false; }, v);
const tab = (label) => async (page) => page.evaluate((l) => { const el = [...document.querySelectorAll('.page.active [role=tab]')].find((e) => e.textContent.trim().startsWith(l)); if (el) { el.click(); return true; } return false; }, label);
const clickTheme = (key) => async (page) => page.evaluate((k) => { const el = document.querySelector(`.page.active [data-theme="${k}"]`) || [...document.querySelectorAll('.page.active [data-theme]')].find((e) => e.dataset.theme === k); if (el) { el.scrollIntoView(); el.click(); return true; } return false; }, key);

const S = [];
const add = (key, hash, opts = {}) => S.push({ key, hash, ...opts });
add('home', '#home');
add('briefing', '#briefing');
for (const v of ['main', 'releases', 'timeline', 'feed']) add(`news-${v}`, '#market-news', { act: view(v) });
for (const v of ['now', 'story', 'korea']) add(`signal-${v}`, '#signal', { act: view(v) });
add('breadth', '#breadth');
add('sentiment', '#sentiment');
for (const v of ['summary', 'topics', 'releases']) add(`macro-${v}`, '#macro', { act: view(v) });
for (const v of ['rates', 'fx', 'assets']) add(`fxbond-${v}`, '#fxbond', { act: view(v) });
for (const v of ['indexes', 'stocks', 'analysis']) add(`charts-${v}`, '#charts?sym=NVDA', { act: view(v) });
for (const v of ['summary', 'map', 'rank', 'scenario', 'ai', 'korea']) add(`themes-${v}`, '#themes', { act: view(v) });
add('theme-semiconductor', '#themes?theme=semiconductor', { extra: ['#theme-detail-panel'] });
add('theme-software', '#themes?theme=software', { extra: ['#theme-detail-panel'] });
add('theme-kr-semi', '#themes', { act: async (p) => { await p.evaluate(() => { (window.closeThemeDetail || window._aioCloseThemeDetailPanel || (() => {}))(); }); await view('korea')(p); await p.waitForTimeout(1200); return p.evaluate(() => { window.openKrThemeDetail('semi', { settle: true }); return !!document.getElementById('kr-theme-detail-panel'); }); } });
for (const sym of ['NVDA', 'MRVL', 'CRM', '005930']) {
  add(`ticker-${sym}-overview`, `#ticker?sym=${sym}`, { act: view('overview') });
  add(`ticker-${sym}-outlook`, `#ticker?sym=${sym}`, { act: view('outlook') });
  add(`fundamental-${sym}`, `#fundamental?sym=${sym}`);
}
add('screener-rank', '#screener', { act: tab('순위') });
add('screener-validation', '#screener', { act: tab('사후 검증') });
add('portfolio-empty', '#portfolio');
add('portfolio-seeded', '#portfolio', { seed: ['NVDA', 'MRVL', '005930.KS'] });
add('principles', '#principles');
add('atlas', '#atlas');
add('masters', '#masters');
add('ai-panel', '#home', { act: async (p) => { await p.click('#topbar-ai-btn').catch(() => p.evaluate(() => window.toggleAIPanel && window.toggleAIPanel())); return true; }, extra: ['#ai-panel'], panel: true });

const b = await openBrowser();
const h = await openPage(b, vp);
await boot(h, base);
const index = [];
for (const st of S) {
  if (ONLY.length && !ONLY.includes(st.key)) continue;
  const name = `${tag}${st.key}-${vp}`;
  h.net.errors.length = 0;
  let ok = true; let note = '';
  try {
    if (st.seed) {
      await go(h, '#portfolio');
      for (const [i, sym] of st.seed.entries()) {
        const open = h.page.locator('#page-portfolio button[data-action="_aioTogglePortfolioEntry"]:visible').first();
        if (!(await h.page.locator('#pf-entry-section.is-open #pf-add-ticker').isVisible().catch(() => false)) && await open.count()) await open.click();
        await h.page.waitForSelector('#pf-entry-section.is-open #pf-add-ticker', { state: 'visible', timeout: 8000 });
        await h.page.fill('#pf-add-ticker', sym); await h.page.fill('#pf-add-qty', String(3 + i)); await h.page.fill('#pf-add-cost', /\.K[SQ]$/.test(sym) ? '50000' : '100');
        await h.page.click('#page-portfolio button[data-action="addPortfolioPosition"]');
        await h.page.waitForTimeout(1500);
      }
      // close the entry form so the screen reads as a holder sees it
      const close = h.page.locator('#page-portfolio button[data-action="_aioTogglePortfolioEntry"]:visible').first();
      if (await h.page.locator('#pf-entry-section.is-open').count() && await close.count()) await close.click().catch(() => {});
    }
    const s = await go(h, st.hash);
    note = s.settled ? `settled ${s.ms}ms` : `NOT settled after ${s.ms}ms`;
    if (st.act) { const r = await st.act(h.page); if (!r) { ok = false; note += '; switch not found'; } await h.page.waitForTimeout(900); const s2 = await settle(h.page, h.net); note += s2.settled ? `; switch settled ${s2.ms}ms` : `; switch NOT settled ${s2.ms}ms`; }
    if (st.extra) await h.page.waitForFunction((sel) => { const el = document.querySelector(sel); return el && el.getBoundingClientRect().width > 0 && el.innerText.trim().length > 40; }, st.extra[0], { timeout: 15000 }).catch(() => { note += `; ${st.extra[0]} not shown`; });
    await warm(h.page);
    await scrollTop(h.page); await h.page.waitForTimeout(300);
    const o = await outline(h.page, st.extra || []);
    o.key = st.key; o.vp = vp; o.note = note; o.ok = ok; o.consoleErrors = [...new Set(h.net.errors)].filter((e) => !/CORS|ERR_FAILED|Failed to load resource/.test(e)); o.networkErrorsCount = h.net.errors.length;
    o.base = base; o.capturedAt = new Date().toISOString();
    writeFileSync(join(OUT, 'outlines', `${name}.json`), JSON.stringify(o, null, 1));
    await h.page.screenshot({ path: join(OUT, 'shots', `${name}-fold.png`) });
    await fullShot(h.page, join(OUT, 'shots', `${name}.png`), VIEWPORTS[vp]).catch((e) => { note += '; fullpage failed ' + e.message.slice(0, 80); });
    index.push({ key: st.key, vp, ok, note, blocks: o.blocks.length, pageHeight: o.pageHeight, errors: o.consoleErrors.length });
    console.log(name, note, 'blocks', o.blocks.length, 'h', o.pageHeight, o.consoleErrors.slice(0, 2));
  } catch (e) { console.log(name, 'FAILED', e.message.slice(0, 200)); index.push({ key: st.key, vp, ok: false, note: 'FAILED ' + e.message.slice(0, 200) }); }
  if (st.panel) await h.page.click('#topbar-ai-btn').catch(() => {});
}
writeFileSync(join(OUT, 'outlines', `_index-${tag}${vp}.json`), JSON.stringify(index, null, 1));
await b.close();
