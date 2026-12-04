// One repaint registration per route (round 11, arrival-order independence). A block declares the input keys it reads
// (src/data/input-landed.js keys) and its render; when a beat of inputs lands, the active route's renders whose keys
// intersect run once each. A render registered for '*' runs on every route (the 데이터 출처 fold of each page).
//
// A repaint must not disturb the reader: each run keeps the focused element, the scroll position, every open fold
// (<details open>, matched by its summary text) and every tab the reader chose (a trusted click; a tab a render selected
// by default is the data's choice and is left to the render, or the final view would depend on what landed first).
import { ARTIFACTS } from '../data/artifact-registry.js';

// Listens for src/data/input-landed.js beats: fn(Set of keys). Returns the stop function.
export function onInputsLanded(root, fn) {
  if (!root || typeof root.addEventListener !== 'function') return () => {};
  const handler = (event) => fn(new Set(event?.detail?.keys || []));
  root.addEventListener('aio:inputsLanded', handler);
  return () => root.removeEventListener('aio:inputsLanded', handler);
}

const registries = new WeakMap();

const activeRoute = (root) => String(root?.document?.querySelector?.('.page.active')?.id || '').replace(/^page-/, '');

// A stable address for an element inside the page: its id, else the nearest id-bearing ancestor plus the child path.
function addressOf(el, page) {
  if (el.id) return `#${el.id}`;
  const path = [];
  let node = el;
  while (node && node !== page && !node.id) {
    const parent = node.parentElement;
    if (!parent) break;
    path.unshift([...parent.children].indexOf(node));
    node = parent;
  }
  return `${node?.id ? `#${node.id}` : ''}>${path.join('>')}`;
}
function resolve(address, doc, page) {
  const [head, rest] = address.split('>', 2).length === 1 ? [address, ''] : [address.slice(0, address.indexOf('>')), address.slice(address.indexOf('>') + 1)];
  let node = head ? doc.getElementById(head.slice(1)) : page;
  for (const i of String(rest || '').split('>').filter((x) => x !== '')) node = node?.children?.[Number(i)] || null;
  return node || null;
}

const summaryOf = (fold) => [...(fold?.children || [])].find((child) => child.tagName === 'SUMMARY')?.textContent || '';
// The tabs the reader selected (trusted clicks), per root; recorded by the listener registryOf installs.
const chosenTabs = new WeakMap();

/** Reader state of the active page: focus, scroll, open folds, reader-chosen tabs. */
export function readerState(root) {
  const doc = root?.document;
  const page = doc?.querySelector?.('.page.active');
  if (!page) return null;
  const focus = doc.activeElement && doc.activeElement !== doc.body && page.contains(doc.activeElement) ? doc.activeElement : null;
  const chosen = chosenTabs.get(root);
  return {
    focus,
    focusAddress: focus ? addressOf(focus, page) : null,
    scrollY: root.scrollY ?? 0,
    open: [...page.querySelectorAll('details[open]')].map((el) => ({ el, address: addressOf(el, page), summary: summaryOf(el) })),
    tabs: [...page.querySelectorAll('[role="tab"][aria-selected="true"]')].filter((el) => chosen?.has(el)).map((el) => ({ el, address: addressOf(el, page), text: el.textContent }))
  };
}

/** Puts the reader state back after a repaint: only what the repaint rebuilt, and only onto the same fold or tab. */
export function restoreReaderState(root, state) {
  const doc = root?.document;
  const page = doc?.querySelector?.('.page.active');
  if (!state || !page) return;
  for (const { el: before, address, summary } of state.open) {
    if (page.contains(before)) continue; // not rebuilt: whatever closed it was not the repaint
    const el = resolve(address, doc, page);
    if (el && el.tagName === 'DETAILS' && !el.open && summaryOf(el) === summary) el.open = true;
  }
  for (const { el: before, address, text } of state.tabs) {
    if (page.contains(before)) continue;
    const el = resolve(address, doc, page);
    if (el && el.getAttribute('role') === 'tab' && el.textContent === text && el.getAttribute('aria-selected') !== 'true' && typeof el.click === 'function') {
      el.click();
      chosenTabs.get(root)?.add(el);
    }
  }
  if (state.focus) {
    // The focused control itself if the repaint kept it, else the rebuilt one at the same place.
    const target = page.contains(state.focus) ? state.focus : resolve(state.focusAddress, doc, page);
    if (target && doc.activeElement !== target) try { target.focus?.({ preventScroll: true }); } catch (_) { /* not focusable */ }
  }
  if (Number.isFinite(state.scrollY) && root.scrollY !== state.scrollY && typeof root.scrollTo === 'function') root.scrollTo(root.scrollX || 0, state.scrollY);
}

function registryOf(root) {
  let reg = registries.get(root);
  if (reg) return reg;
  reg = { entries: new Set(), stop: null };
  registries.set(root, reg);
  const chosen = new WeakSet();
  chosenTabs.set(root, chosen);
  root.document?.addEventListener?.('click', (event) => { const tab = event?.isTrusted ? event.target?.closest?.('[role="tab"]') : null; if (tab) chosen.add(tab); }, true);
  reg.stop = onInputsLanded(root, (landed) => runLanded(root, landed));
  return reg;
}

/** Runs the active route's renders whose keys intersect `landed` (a Set of keys), once each. Exported for tests. */
export function runLanded(root, landed) {
  const reg = registries.get(root);
  if (!reg) return 0;
  const route = activeRoute(root);
  const due = [];
  for (const entry of reg.entries) {
    if (entry.route !== '*' && entry.route !== route) continue;
    if (!entry.keys.some((key) => landed.has(key))) continue;
    if (!due.includes(entry.render)) due.push(entry.render);
  }
  if (!due.length) return 0;
  const state = readerState(root);
  for (const render of due) {
    try { const out = render(landed); if (out && typeof out.then === 'function') out.then(() => restoreReaderState(root, state), () => {}); } catch (_) { /* one block's failure stays its own */ }
  }
  restoreReaderState(root, state);
  return due.length;
}

/**
 * Register `render(landedKeys)` for `routeId` ('*' = every route) on the input `keys` it reads. Registering again
 * with the same render, or the same `id` (a painter that passes a fresh closure each paint), replaces the earlier entry.
 * Returns the stop function.
 */
export function onRouteInputs(root, routeId, keys, render, id = null) {
  if (!root || typeof render !== 'function') return () => {};
  const reg = registryOf(root);
  for (const entry of reg.entries) if (entry.route === routeId && (entry.render === render || (id && entry.id === id))) reg.entries.delete(entry);
  const entry = { route: String(routeId), keys: [...new Set((Array.isArray(keys) ? keys : [keys]).map(String))], render, id };
  reg.entries.add(entry);
  return () => reg.entries.delete(entry);
}

/** The registered (route, keys) pairs, for the static check and tests. */
export const registeredRouteInputs = (root) => [...(registries.get(root)?.entries || [])].map(({ route, keys, id }) => ({ route, keys, id }));

// The inputs the opening read and the market story read (src/ui/components/market-story.js readMarketOpening /
// readMarketStory) plus every shared artifact a screen's blocks may read (artifact-registry.js descriptors: the
// temperature, stress and scenario outcomes, the macro history...): every screen that paints them registers on these keys.
// One list, so a block that starts reading another shared artifact repaints on it without a new registration.
export const OPENING_INPUTS = Object.freeze([...new Set(['_aioHistory', 'serverData', 'screenerRows', '_aioMacroHistory', '_aioIndexLongrun', '_aioMarketDay',
  '_aioEventBriefs', '_aioEarningsCalendarArtifact', '_aioConsensusEstimates', '_aioKrInvestorFlows', '_aioSessionPath', 'rotationHistory', '_aioMacroReleases',
  ...Object.values(ARTIFACTS).map((entry) => entry.key).filter(Boolean)])]);

// The shell's own registrations (app/bootstrap.js loads this chunk after boot): the 데이터 출처 fold of every page, on the
// inputs page-sources.js lensInputs reads, and the store projections that read the screener rows (theme member quotes,
// the entity hero), and 오늘's quote row with its caption (home-kpi-trend.js, quote-strip-caption.js: the live chip's
// observation time, the history closes). Each renders once on attach, so an input that landed before the chunk counts.
export function attachShellInputs(root, repaintSources, syncRowProjections, syncHomeQuoteRow) {
  const stops = [
    onRouteInputs(root, 'home', ['_aioHistory', 'liveQuotes', 'serverData'], syncHomeQuoteRow),
    onRouteInputs(root, '*', ['_aioHistory', '_aioMacroHistory', 'screenerRows', 'serverData', '_aioEventBriefs', '_aioConsensusEstimates', '_aioScenarioState'], repaintSources),
    onRouteInputs(root, '*', ['screenerRows'], syncRowProjections)
  ];
  repaintSources();
  if (activeRoute(root) === 'home') syncHomeQuoteRow();
  return () => stops.forEach((stop) => stop());
}
