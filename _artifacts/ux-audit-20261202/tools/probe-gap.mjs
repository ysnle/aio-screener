// Probe: what occupies the space above the page head at a frozen clock.
import { chromium } from 'playwright';
import { resolve } from 'node:path';
import { startLocalServer } from '../../../scripts/lib/browser-gate.mjs';
import { mutationCounterScript, settle } from './lib.mjs';
const [data, at, hash, script] = process.argv.slice(2);
const server = await startLocalServer(0, { label: 'probe', timeoutMs: 30000, env: { AIO_BROWSER_DATA_ROOT: resolve(data) } });
const base = `http://127.0.0.1:${server.port}`;
const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: process.env.PHONE ? { width: 390, height: 844 } : { width: 1440, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul', serviceWorkers: 'block' });
  await context.clock.setFixedTime(new Date(at));
  await context.addInitScript(mutationCounterScript);
  const page = await context.newPage();
  await page.route('**/*', (r) => (r.request().url().startsWith(base) && r.request().method() !== 'POST' ? r.continue() : r.abort()).catch(() => {}));
  await page.goto(`${base}/index.html${hash}`, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => document.querySelector('.page.active'), null, { timeout: 60000 });
  await settle(page, null, { maxMs: 20000 });
  const out = await page.evaluate(script || `(() => { const p = document.querySelector('.page.active'); const walk = (el, d) => [...el.children].slice(0, 30).map((c) => { const r = c.getBoundingClientRect(); return ' '.repeat(d) + c.tagName + '#' + c.id + '.' + String(c.className).slice(0, 40) + ' top=' + Math.round(r.top) + ' h=' + Math.round(r.height) + (d < 2 && r.height > 300 ? '\\n' + walk(c, d + 1) : ''); }).join('\\n'); return walk(p, 0); })()`);
  console.log(typeof out === 'string' ? out : JSON.stringify(out, null, 1));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
} finally { await browser.close(); server.kill(); }
