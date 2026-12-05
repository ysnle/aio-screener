import { chromium } from 'playwright';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport:{width:1440,height:900}, locale:'ko-KR', timezoneId:'Asia/Seoul', serviceWorkers:'block' });
const p = await ctx.newPage();
const errs=[]; p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,200))}); p.on('pageerror',e=>errs.push('PE '+e.message.slice(0,200)));
await p.goto('http://127.0.0.1:8765/index.html#home',{waitUntil:'domcontentloaded'});
await p.waitForFunction(()=>typeof window.showPage==='function'&&document.querySelector('.page.active'),null,{timeout:45000});
await p.waitForTimeout(8000);
const out = await p.evaluate(()=>{
  const root=document.querySelector('.page.active');
  const d=(el,depth)=>{ if(depth>4) return ''; let s=''; for(const c of el.children){ const r=c.getBoundingClientRect(); if(r.height<2) continue; const h=c.querySelector('h1,h2,h3,h4'); s+='  '.repeat(depth)+c.tagName.toLowerCase()+(c.id?'#'+c.id:'')+'.'+String(c.className).split(' ').slice(0,3).join('.')+' y='+Math.round(r.top+scrollY)+' h='+Math.round(r.height)+' "'+(c.innerText||'').replace(/\s+/g,' ').slice(0,70)+'"\n'; s+=d(c,depth+1);} return s;};
  return root.id+'\n'+d(root,0);
});
console.log(out.slice(0,9000)); console.log(errs);
await b.close();
