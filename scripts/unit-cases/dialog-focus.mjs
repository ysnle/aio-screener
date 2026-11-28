// Where focus goes when a dialog or a redraw takes the control the reader used: Back closes every modal-trap dialog
// (glossary, shortcut sheet) and focus lands on the new screen's heading, not the old opener; the glossary opened from
// the phone drawer returns to the control that opened the drawer; the shelf's 더 보기 hands focus to the first spine it
// showed.
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export default async function run({ root, load, fail }) {
  const { createFakeDocument } = await import(pathToFileURL(path.join(root, 'scripts/lib/fake-dom.mjs')).href);
  // Focus moves activeElement; an element is drawn unless it sits in a closed dialog (display none or not .active).
  const focusDoc = () => {
    const doc = createFakeDocument();
    const make = doc.createElement.bind(doc);
    const drawn = (node) => { for (let n = node; n; n = n.parentNode) if (n.style?.display === 'none' || (n.id === 'kbd-shortcuts-modal' && !n.classList.contains('active'))) return false; return true; };
    doc.createElement = (tag) => Object.assign(make(tag), { focus() { doc.activeElement = this; }, getClientRects() { return drawn(this) ? [1] : []; } });
    doc.contains = () => true;
    return doc;
  };
  const fakeWindow = (doc) => {
    const listeners = new Map();
    const win = { document: doc, setTimeout: (fn) => fn(), clearTimeout() {}, addEventListener: (type, fn) => { listeners.set(type, [...(listeners.get(type) || []), fn]); }, removeEventListener() {},
      back() { for (const type of ['popstate', 'hashchange']) (listeners.get(type) || []).forEach((fn) => fn({ type })); } };
    doc.defaultView = win;
    return win;
  };
  const withScreen = (doc) => {
    const screen = doc.createElement('section'); screen.id = 'page-home'; screen.className = 'page active';
    const heading = doc.createElement('h1'); heading.className = 'page-title'; screen.append(heading);
    doc.body.append(screen);
    return heading;
  };
  const escape = (doc) => doc.dispatchEvent({ type: 'keydown', key: 'Escape', defaultPrevented: false, preventDefault() { this.defaultPrevented = true; } });
  const { installLayers, openLayerCount } = await load('src/ui/behaviors/layers.js');
  const { createGlossaryModal } = await load('src/ui/knowledge/glossary-modal.js');
  const { createKeyboardHelp } = await load('src/ui/navigation/screen-shortcuts.js');
  const glossaryNodes = (doc) => {
    const modal = doc.createElement('div'); modal.id = 'glossary-modal'; modal.style.display = 'none';
    const first = doc.createElement('button'); first.id = 'glossary-search-open';
    modal.append(first); doc.body.append(modal);
    return modal;
  };

  // 1. Back closes the glossary and the shortcut sheet (both open through _aioModalTrap) and the new screen's heading
  // takes focus; Escape still returns focus to the opener.
  {
    const doc = focusDoc();
    const win = fakeWindow(doc);
    const heading = withScreen(doc);
    installLayers({ root: win });
    glossaryNodes(doc);
    const opener = doc.createElement('button'); doc.body.append(opener);
    const glossary = createGlossaryModal({ root: win, documentRef: doc });
    opener.focus(); glossary.open();
    if (!glossary.isOpen() || openLayerCount(doc) !== 1) fail('v60.70 the glossary opens as one modal layer in the test shell');
    win.back();
    if (glossary.isOpen() || openLayerCount(doc) !== 0 || doc.activeElement !== heading) fail(`v60.70 Back closes the glossary and focuses the new screen's heading, not the old opener (open ${glossary.isOpen()}, layers ${openLayerCount(doc)})`);
    opener.focus(); glossary.open(); escape(doc);
    if (glossary.isOpen() || doc.activeElement !== opener) fail('v60.70 Escape still closes the glossary back to its opener');

    const sheet = doc.createElement('div'); sheet.id = 'kbd-shortcuts-modal';
    const sheetClose = doc.createElement('button'); sheet.append(sheetClose); doc.body.append(sheet);
    const help = createKeyboardHelp({ root: win, documentRef: doc });
    opener.focus(); help.open();
    win.back();
    if (help.isOpen() || openLayerCount(doc) !== 0 || doc.activeElement !== heading) fail(`v60.70 Back closes the shortcut sheet and focuses the new screen's heading (open ${help.isOpen()}, layers ${openLayerCount(doc)})`);
    const source = (await import('node:fs')).readFileSync(path.join(root, 'src/ui/behaviors/layers.js'), 'utf8');
    if (!/_aioModalTrap = \(rootEl, onDismiss\) => openLayer\(\{[^}]*onNavigate/.test(source)) fail('v60.70 every _aioModalTrap layer closes on navigation by default (onNavigate in the trap itself)');
  }

  // 3. The glossary opened from the phone drawer returns focus to the control that opened the drawer (the 더보기 tab).
  {
    const { installResponsiveShell } = await load('src/ui/components/responsive-shell.js');
    const doc = focusDoc();
    const win = Object.assign(fakeWindow(doc), {
      matchMedia: () => ({ matches: true, addEventListener() {}, removeEventListener() {} }),
      MutationObserver: class { observe() {} disconnect() {} },
      requestAnimationFrame: () => 0, cancelAnimationFrame() {}, getComputedStyle: () => ({ visibility: 'visible' })
    });
    withScreen(doc);
    installLayers({ root: win });
    const sidebar = doc.createElement('nav'); sidebar.id = 'aio-navigation'; sidebar.className = 'sidebar'; doc.body.append(sidebar);
    const main = doc.createElement('div'); main.id = 'main-content'; main.className = 'main'; doc.body.append(main);
    const toggle = doc.createElement('button'); toggle.id = 'sidebar-toggle-btn'; doc.body.append(toggle);
    const tabbar = doc.createElement('nav'); tabbar.id = 'aio-tabbar'; doc.body.append(tabbar);
    const moreTab = doc.createElement('button'); moreTab.setAttribute('data-tab', 'more'); tabbar.append(moreTab);
    const glossaryItem = doc.createElement('button'); glossaryItem.setAttribute('data-action', 'openGlossary'); sidebar.append(glossaryItem);
    glossaryNodes(doc);
    const glossary = createGlossaryModal({ root: win, documentRef: doc });
    const dispose = installResponsiveShell(win, doc);
    const click = (target) => doc.dispatchEvent({ type: 'click', target, preventDefault() {}, stopImmediatePropagation() {} });
    moreTab.focus(); click(moreTab);
    if (!doc.body.classList.contains('aio-navigation-open')) fail('v60.70 the drawer opens from the 더보기 tab in the test shell');
    glossaryItem.focus(); click(glossaryItem); glossary.open();
    escape(doc);
    if (glossary.isOpen() || doc.activeElement !== moreTab) fail('v60.70 the glossary opened from the drawer returns focus to the 더보기 tab that opened the drawer, not the top menu button');
    dispose();
  }

  // 4. 더 보기 on the shelf replaces itself; focus moves to the first spine it showed and that spine is the tab stop.
  {
    const { loadKnowledgeIndex } = await load('src/ui/knowledge/knowledge-search.js');
    const { createResearchShell } = await load('src/ui/knowledge/research-shell.js');
    const entries = Array.from({ length: 90 }, (_, i) => ({ id: `doc-${i}`, surface: 'principles-lesson', surfaceLabel: '원칙', group: 'A', title: `문서 ${i}`, text: '', route: { page: 'principles', params: { lesson: `l${i}` } } }));
    const doc = focusDoc();
    const win = Object.assign(fakeWindow(doc), { location: { search: '', hash: '#principles' },
      fetch: async () => new Response(JSON.stringify({ entries }), { status: 200, headers: { 'content-type': 'application/json' } }) });
    const index = await loadKnowledgeIndex(win);
    if (index.entries.length !== entries.length) { fail('v60.70 shelf focus case needs its own knowledge index (the index was loaded earlier in this run)'); return; }
    const { shell: top } = createResearchShell(doc, { root: win, route: 'principles', libraryTools: false });
    doc.body.append(top);
    await new Promise((resolve) => setTimeout(resolve, 0));
    const find = (node, cls, out = []) => { for (const child of node.children || []) { if (child.classList?.contains(cls)) out.push(child); find(child, cls, out); } return out; };
    const more = find(top, 'rl-shelf-more')[0];
    const shownBefore = find(top, 'rl-spine').length;
    if (!more || !shownBefore) { fail(`v60.70 the shelf shows a 더 보기 button over ${entries.length} documents (spines ${shownBefore})`); return; }
    more.dispatchEvent({ type: 'click' });
    const spines = find(top, 'rl-spine');
    const target = spines[shownBefore];
    if (!target || doc.activeElement !== target || target.tabIndex !== 0 || spines.filter((spine) => spine.tabIndex === 0).length !== 1) fail(`v60.70 더 보기 moves focus to the first spine it showed, the shelf's one tab stop (focus on ${doc.activeElement?.tagName} ${doc.activeElement?.dataset?.entry || ''})`);
  }
}
