// Round 11 (arrival-order independence): the one landing signal (src/data/input-landed.js) and the route registration
// (src/ui/route-inputs.js). Inputs announced in one task arrive as one beat; only the active route's renders on those keys
// run, each once; and a repaint that rebuilds its host keeps the four things the reader set: focus, scroll position, an
// open fold and a tab the reader chose — while a tab a render picked by default stays the render's (data's) choice.
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export default async function run({ root, load, fail }) {
  const { createFakeDocument } = await import(pathToFileURL(path.join(root, 'scripts/lib/fake-dom.mjs')).href);
  const { announceInput } = await load('src/data/input-landed.js');
  const { onRouteInputs, attachShellInputs } = await load('src/ui/route-inputs.js');
  const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

  const doc = createFakeDocument();
  const make = doc.createElement.bind(doc);
  doc.createElement = (tag) => {
    const node = make(tag);
    node.focus = function focus() { doc.activeElement = this; };
    if (tag === 'details') Object.defineProperty(node, 'open', { get() { return this.getAttribute('open') != null; }, set(v) { if (v) this.setAttribute('open', ''); else this.removeAttribute('open'); }, configurable: true });
    return node;
  };
  const listeners = new Map();
  const win = {
    document: doc, scrollX: 0, scrollY: 0, CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init?.detail; } },
    queueMicrotask: (fn) => queueMicrotask(fn),
    scrollTo(x, y) { this.scrollY = y; },
    addEventListener(type, fn) { listeners.set(type, [...(listeners.get(type) || []), fn]); },
    removeEventListener(type, fn) { listeners.set(type, (listeners.get(type) || []).filter((f) => f !== fn)); },
    dispatchEvent(event) { (listeners.get(event.type) || []).forEach((fn) => fn(event)); return true; }
  };
  const pageOf = (id, active) => { const page = doc.createElement('section'); page.id = `page-${id}`; page.className = active ? 'page active' : 'page'; doc.body.append(page); return page; };
  const home = pageOf('home', true);
  pageOf('signal', false);
  const host = doc.createElement('div'); host.id = 'ri-host'; home.append(host);

  // The block rebuilds everything it owns on each run: a closed fold, the first tab selected, a new input, scroll to top.
  let runs = 0;
  let text = '';
  const build = () => {
    runs += 1;
    const fold = doc.createElement('details');
    const summary = doc.createElement('summary'); summary.textContent = '근거'; fold.append(summary);
    const body = doc.createElement('p'); body.textContent = `값 ${win.value ?? '대기'}`; fold.append(body);
    const tabs = doc.createElement('div'); tabs.setAttribute('role', 'tablist');
    for (const [i, name] of ['미국', '한국'].entries()) {
      const tab = doc.createElement('button'); tab.setAttribute('role', 'tab'); tab.setAttribute('aria-selected', i === 0 ? 'true' : 'false'); tab.textContent = name;
      tab.click = function click() { for (const other of tabs.children) other.setAttribute('aria-selected', other === this ? 'true' : 'false'); };
      tabs.append(tab);
    }
    const input = doc.createElement('input');
    host.replaceChildren(fold, tabs, input);
    win.scrollTo(0, 0);
    text = body.textContent;
  };
  build();
  const signalRuns = { n: 0 };
  onRouteInputs(win, 'home', ['_aioHistory', 'serverData'], build);
  onRouteInputs(win, 'signal', ['_aioHistory'], () => { signalRuns.n += 1; });

  // The reader opens the fold, picks the second tab, focuses the input and scrolls down.
  host.children[0].open = true;
  const pick = host.children[1].children[1];
  pick.click();
  doc.dispatchEvent({ type: 'click', isTrusted: true, target: pick });
  host.children[2].focus();
  win.scrollY = 640;
  win.value = '1,325.5';
  announceInput(win, '_aioHistory');
  announceInput(win, 'serverData');
  announceInput(win, '_aioHistory');
  await tick();
  if (runs !== 2) fail(`route-inputs: two keys announced in one task run the block once (ran ${runs - 1})`);
  if (signalRuns.n !== 0) fail('route-inputs: a render registered for an inactive route does not run');
  if (text !== '값 1,325.5') fail(`route-inputs: the repaint reads the landed value (got ${text})`);
  if (!host.children[0].open) fail('route-inputs: a repaint keeps the fold the reader opened open');
  if (host.children[1].children[1].getAttribute('aria-selected') !== 'true') fail('route-inputs: a repaint keeps the tab the reader selected');
  if (doc.activeElement !== host.children[2]) fail('route-inputs: a repaint gives focus back to the rebuilt control at the same place');
  if (win.scrollY !== 640) fail(`route-inputs: a repaint keeps the scroll position (got ${win.scrollY})`);

  // A tab nobody clicked is the render's: a later render that selects another one by default is not overridden.
  const second = doc.createElement('div'); second.id = 'ri-default'; home.append(second);
  let defaultIndex = 0;
  const paintDefault = () => {
    const list = doc.createElement('div'); list.setAttribute('role', 'tablist');
    for (const [i, name] of ['요약', '상세'].entries()) { const tab = doc.createElement('button'); tab.setAttribute('role', 'tab'); tab.setAttribute('aria-selected', i === defaultIndex ? 'true' : 'false'); tab.textContent = name; tab.click = () => fail('route-inputs: a default tab was clicked back'); list.append(tab); }
    second.replaceChildren(list);
  };
  paintDefault();
  onRouteInputs(win, 'home', ['_aioMarketDay'], () => { defaultIndex = 1; paintDefault(); });
  announceInput(win, '_aioMarketDay');
  await tick();
  if (second.children[0].children[1].getAttribute('aria-selected') !== 'true') fail('route-inputs: a render-chosen default tab follows the data');

  // Idempotent: the same data again paints the same text; an unrelated key runs nothing.
  const before = text;
  announceInput(win, 'serverData');
  await tick();
  if (text !== before || runs !== 3) fail('route-inputs: a repeat landing repaints the same text');
  announceInput(win, '_aioEventBriefs');
  await tick();
  if (runs !== 3) fail('route-inputs: a key the block does not read does not repaint it');

  // One entry per id: a painter that registers a fresh closure each paint keeps one registration.
  let idRuns = 0;
  for (let i = 0; i < 3; i += 1) onRouteInputs(win, 'home', ['liveQuotes'], () => { idRuns += 1; }, 'painter');
  announceInput(win, 'liveQuotes');
  await tick();
  if (idRuns !== 1) fail(`route-inputs: one registration per id (ran ${idRuns})`);

  // The shell registration renders the fold once on attach, so an input that landed before the chunk counts.
  let sources = 0;
  const stop = attachShellInputs(win, () => { sources += 1; }, () => {}, () => {});
  if (sources !== 1) fail('route-inputs: attachShellInputs paints the 데이터 출처 fold once on attach');
  announceInput(win, '_aioMacroHistory');
  await tick();
  if (sources !== 2) fail('route-inputs: the 데이터 출처 fold repaints when macro-history lands');
  stop();
  announceInput(win, '_aioMacroHistory');
  await tick();
  if (sources !== 2) fail('route-inputs: a stopped registration stays quiet');
}
