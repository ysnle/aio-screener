import { openBrowser, openPage, boot } from './lib.mjs';
const b = await openBrowser();
for (const vp of ['desktop','phone']) { const h = await openPage(b, vp); await boot(h);
console.log(vp, await h.page.evaluate(()=>[...document.querySelectorAll('*')].filter(e=>{const cs=getComputedStyle(e);return /auto|scroll/.test(cs.overflowY)&&e.scrollHeight>e.clientHeight+50}).map(e=>e.tagName+'#'+e.id+'.'+String(e.className).slice(0,40)+' '+e.clientHeight+'/'+e.scrollHeight).join('\n'))); }
await b.close();
