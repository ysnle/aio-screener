import { openBrowser, openPage, boot, go, discoverSwitches } from './lib.mjs';
const b = await openBrowser(); const h = await openPage(b, 'desktop'); await boot(h);
const hashes = ['#home','#briefing','#market-news','#signal','#breadth','#sentiment','#macro','#fxbond','#charts?sym=NVDA','#themes','#themes?theme=semiconductor','#ticker?sym=NVDA','#fundamental?sym=NVDA','#screener','#portfolio','#principles','#atlas','#masters'];
for (const x of hashes) { const s = await go(h, x); const sw = await discoverSwitches(h.page); const act = await h.page.evaluate(()=>document.querySelector('.page.active')?.id); console.log(x, act, JSON.stringify(s), JSON.stringify(sw).slice(0,1500)); }
// KR theme links
await go(h,'#themes'); console.log(await h.page.evaluate(()=>[...document.querySelectorAll('.page.active [data-theme], .page.active a[href*="theme"], .page.active [data-kr-theme], .page.active button[data-action*="heme"]')].slice(0,80).map(e=>(e.dataset.theme||e.getAttribute('href')||e.dataset.action)+'='+e.textContent.trim().slice(0,20)).join(' | ')));
console.log(await h.page.evaluate(()=>[...document.querySelectorAll('button,[role=button]')].filter(e=>/AI|도우미|채팅/.test(e.textContent+e.getAttribute('aria-label'))).map(e=>e.id+':'+e.textContent.trim().slice(0,20)+':'+e.getBoundingClientRect().width).join(' | ')));
await b.close();
