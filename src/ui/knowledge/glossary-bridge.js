// The glossary and the learning screens share one concept source, and a glossary search
// also finds the frames, lessons and industry-map nodes that explain the term.
//  1. The concept merge, the screen lookup and the entry parts live in glossary-merge.js with the concept data, and
//     load when js/aio-glossary.js arrives (installGlossaryBridge below), so that data stays out of the boot set.
//  2. installGlossaryBridge: the entry parts and screen/concept buttons of the glossary modal. v59.70: the cross-surface
//     search moved to the command search; loadKnowledgeSearch / openKnowledgeResult (below) are what it reads, with
//     public-data/knowledge/search-index.json and the ranker (knowledge-search.js) loaded on its first query.
import { registerActions } from '../actions/registry.js';
import { knowledgeRouteHref, navigateKnowledgeRoute } from '../navigation/knowledge-route-state.js';

// The name key of the glossary merge (which legacy entry a concept replaces) and the screen-name match. A reader's query
// is read by search-query.js instead (question endings, P/E, ROIC/WACC, bracket names).
export const normalize = (text) => String(text || '').toLowerCase().replace(/\(.*?\)/g, ' ').replace(/[·/,]/g, ' ').replace(/\s+/g, ' ').trim();

// The parts of a definition are cut from the entry's own text (sentences), never written here: a sentence that computes
// (an "=" and an arithmetic operator between two operands) is the formula line, a later sentence that states a limit or
// a caution goes under 한계, the rest is the definition. "선도=…, 개선=…" or "Bid=매수 희망가" names things with "=" and
// stays in the definition. An entry's own `formula` (text or list), when the data carries one, is used as written.
const LIMIT_WORDS = /않|아닙|아니|없습|없고|다를|달라|다릅|주의|한계|왜곡|민감|보장|빗나|착각|오해|과장|함께 봐|함께 봅|별도|단정/;
const COMPUTES = /[\w가-힣)\]%]\s*[÷×*+−]\s*[\w가-힣(]/;
export const isFormulaSentence = (sentence) => /=/.test(sentence) && sentence.length <= 160 && COMPUTES.test(sentence);
export function splitDefinition(def, formula = null) {
  const sentences = String(def || '').trim().split(/(?<=[.!?])\s+(?=[^\d\s])/).filter(Boolean);
  const parts = { lead: [], formulas: [], limits: [] };
  const given = (Array.isArray(formula) ? formula : formula ? [formula] : []).map((line) => String(line).trim()).filter(Boolean);
  sentences.forEach((sentence, index) => {
    if (given.includes(sentence)) return;
    if (!given.length && isFormulaSentence(sentence)) parts.formulas.push(sentence);
    else if (index > 0 && parts.lead.length && LIMIT_WORDS.test(sentence)) parts.limits.push(sentence);
    else parts.lead.push(sentence);
  });
  parts.formulas.push(...given);
  if (!parts.lead.length && parts.formulas.length) parts.lead.push(parts.formulas.shift());
  return parts;
}

// One address builder (knowledgeRouteHref, the route's hash query). On the page already open the hash change
// fires popstate, and the page re-reads its selection from the address.
function routeUrl(root, route) {
  return knowledgeRouteHref({ root, page: route.page, params: route.params || {} });
}

export function installGlossaryBridge({ root = globalThis, documentRef = root.document } = {}) {
  if (!documentRef || root._aioGlossaryBridgeInstalled) return;
  root._aioGlossaryBridgeInstalled = true;
  // js/aio-glossary.js loads after boot (src/app/classic-loader.js), so the merge runs when GLOSSARY arrives.
  // v59.70 (post-boot budget): when GLOSSARY arrives only the screen terms that term marks underline join it (the marked
  // set is in the boot set), then the concept merge and the deferred terms, so the marks and their popovers are as before;
  // classic-loader waits for this before aio:glossaryReady. The other screen-term additions (~21 KB) join on real glossary
  // use (_aioGlossaryFull: the glossary or command search opens, a term mark is hovered or focused). That rebuilds GLOSSARY
  // from the copy taken on arrival in the original sequence (every addition, the concept merge, the deferred terms), so
  // the result is the same list, entry for entry, as before the split.
  let arrived = null;
  const appendMarked = (glossary, entries) => {
    const key = (text) => String(text || '').toLowerCase().replace(/\s*\(.*$/, '').replace(/\s+/g, '');
    const known = new Set(glossary.map((entry) => key(entry?.term)));
    for (const entry of entries) if (!known.has(key(entry.term))) { glossary.push({ ...entry }); known.add(key(entry.term)); }
  };
  const deferred = () => import('../../domain/knowledge/deferred-screen-terms.js').then(({ DEFERRED_SCREEN_TERMS }) => DEFERRED_SCREEN_TERMS);
  // The concept data and its merge arrive with the glossary. The glossary modal renders each entry from
  // _aioGlossaryEntryParts synchronously, so it is installed here, before the augment settles and aio:glossaryReady fires.
  let mergeLoad = null;
  const merge = () => mergeLoad || (mergeLoad = import('./glossary-merge.js').then((module) => {
    root._aioGlossaryEntryParts = (entry) => module.glossaryEntryParts(entry, root.GLOSSARY_FIGURE_SOURCES || null);
    return module;
  }, (error) => { mergeLoad = null; throw error; }));
  root._aioGlossaryAugment = () => {
    if (!Array.isArray(root.GLOSSARY) || root._aioGlossaryAugmented) return root._aioGlossaryAugmented || Promise.resolve();
    arrived = root.GLOSSARY.map((entry) => ({ ...entry }));
    return (root._aioGlossaryAugmented = merge().then(({ SCREEN_TERM_MARKED, mergeConceptCore }) => {
      try { appendMarked(root.GLOSSARY, SCREEN_TERM_MARKED); mergeConceptCore(root.GLOSSARY); } catch (_) { /* legacy glossary absent */ }
      return deferred();
    }).then((terms) => { if (!root._aioGlossaryFullDone) appendMarked(root.GLOSSARY, terms); }).catch(() => {}));
  };
  root._aioGlossaryFull = () => {
    if (!Array.isArray(root.GLOSSARY)) return Promise.resolve();
    if (root._aioGlossaryFullLoad) return root._aioGlossaryFullLoad;
    return (root._aioGlossaryFullLoad = Promise.all([import('../../domain/knowledge/screen-term-additions.js'), deferred(), merge(), root._aioGlossaryAugment()])
      .then(([{ appendScreenTerms }, terms, { mergeConceptCore }]) => {
        if (!arrived) return;
        root.GLOSSARY.splice(0, root.GLOSSARY.length, ...arrived.map((entry) => ({ ...entry })));
        appendScreenTerms(root.GLOSSARY);
        mergeConceptCore(root.GLOSSARY);
        appendScreenTerms(root.GLOSSARY, terms);
        root._aioGlossaryFullDone = true;
      }).catch(() => {}));
  };
  root._aioGlossaryAugment();
  // The classic renderer (js/aio-ui.js renderGlossaryItems) lays each entry out from _aioGlossaryEntryParts (installed by merge()).
  // Its "이 개념이 쓰이는 화면" buttons (data-action) close the glossary, then open the screen or the concept document.
  registerActions({
    _aioGlossaryOpenScreen: (route) => {
      if (typeof root._aioCloseGlossary === 'function') root._aioCloseGlossary();
      root.showPage?.(route);
    },
    _aioGlossaryOpenConcept: (conceptId) => {
      if (typeof root._aioCloseGlossary === 'function') root._aioCloseGlossary();
      const route = { page: 'principles', params: { mode: 'concept', node: conceptId } };
      if (root.AIO?.state?.activePage === 'principles' || typeof root.showPage !== 'function') { root.location.assign(routeUrl(root, route)); return; }
      navigateKnowledgeRoute({ root, page: route.page, params: route.params });
    },
  }, root);
}

// v59.70 (wave2-f S23): the glossary's own search box and its cross-surface section (research notes, "지금 값을 보는 화면")
// left for the one command search (src/ui/navigation/command-search.js); these two helpers are what it reads.
let knowledgeLoad = null;
/** The generated knowledge index and its ranker (knowledge-search.js, bundle E): { index, search }; a failed fetch settles
 * to { index: null, search, failed: true } so the caller can say so instead of waiting. */
export function loadKnowledgeSearch(root = globalThis) {
  try { root.AIO?.loadGlossaryFull?.(); } catch (_) { /* the glossary rows are optional here */ }
  if (knowledgeLoad) return knowledgeLoad;
  // loadKnowledgeIndex(root) reads search-index.json once through the data layer and rejects on failure, so the command
  // search shows the failure with a retry instead of "no result". A ranker module that did not load is a failed load that
  // a later query retries too.
  const fetchIndex = (module) => (typeof module?.loadKnowledgeIndex === 'function'
    ? module.loadKnowledgeIndex(root)
    : Promise.reject(new Error('knowledge-search unavailable')));
  knowledgeLoad = import('./knowledge-search.js').catch(() => null).then((module) => Promise.all([
    Promise.resolve().then(() => fetchIndex(module)).then((json) => ({ json })).catch((error) => ({ error })), module
  ])).then(([loaded, module]) => {
    const search = module?.searchKnowledgeIndex || (() => []);
    if (loaded.error || !Array.isArray(loaded.json?.entries)) { knowledgeLoad = null; return { index: null, search, failed: true }; } // a retry may fetch again
    return { index: loaded.json, search, failed: false };
  });
  return knowledgeLoad;
}

/** Opens one knowledge index entry where it lives (the page re-reads its selection from the URL). */
export function openKnowledgeResult(root, entry) {
  if (!entry?.route) return;
  // A different page mounts on showPage; the page already on screen gets the new address (a hash step, popstate) and re-reads the selection.
  const samePage = root.AIO?.state?.activePage === entry.route.page;
  if (samePage || typeof root.showPage !== 'function') { root.location.assign(routeUrl(root, entry.route)); return; }
  // pushState + showPage lost the selection (showPage strips the knowledge keys); keep it as the pending URL.
  navigateKnowledgeRoute({ root, page: entry.route.page, params: entry.route.params || {} });
}
