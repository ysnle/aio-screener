// One owner for the researched company stories (public-data/company-profiles/). The index is small and shared;
// each story (~15 KB) is fetched only when its stock page opens and kept for the tab's life.
import { refreshSharedArtifact } from './shared-artifacts.js';
import { announceInput } from './input-landed.js';
import { keyedLoadBusy, keyedSlot, loadJsonArtifact, loadKeyed, stableFetcher } from './artifact-cache.js';
// The story helpers and the renderer load with the first story, not at boot (architecture/boot-budget.json).
const storyHelpers = () => import('../domain/entity/company-story.js');

import { COMPANY_PROFILE_INDEX, artifactFamilyUrl, artifactUrl } from './artifact-registry.js';

const storeOf = (root) => { const store = (root.__aioCompanyStories ||= { rows: {}, context: {} }); store.entries ||= {}; store.slots ||= {}; return store; };

/** The index row for a symbol, or null when it has no researched story (or the index has not arrived). */
export function companyProfileEntry(root, symbol) {
  const id = String(symbol || '').toUpperCase();
  return (root?.[COMPANY_PROFILE_INDEX.key]?.profiles || []).find((row) => String(row?.symbol || '').toUpperCase() === id) || null;
}

/** The loaded story for a symbol, or null. */
export function companyStoryFor(root, symbol) {
  return root ? storeOf(root).rows[String(symbol || '').toUpperCase()] || null : null;
}

/** True when a loaded story is the one the index row describes (research date, period, content hash when present). */
export function storyMatchesEntry(story, entry, read = null) {
  if (!story || !entry) return false;
  if (story.researchedAt !== entry.researchedAt) return false;
  if (read && (read.period !== entry.period || read.file !== entry.file)) return false;
  return entry.contentHash == null || read?.contentHash === entry.contentHash;
}

/** Loads the index, then this symbol's story; onChange runs once the story (or a newer index) arrives. */
export function requestCompanyStory(root, symbol, onChange) {
  const id = String(symbol || '').toUpperCase();
  if (!root || !id) return;
  refreshSharedArtifact(root, COMPANY_PROFILE_INDEX).then(({ changed }) => {
    const entry = companyProfileEntry(root, id);
    const store = storeOf(root);
    const have = store.rows[id];
    // v59.45 (pipeline review P25-STORY-02): a story withdrawn from the index leaves the store (and the AI context) too,
    // and a kept story must match the index row's research date, period and — once the index carries it — content hash;
    // the research date alone did not see a same-day correction.
    if (!entry || !entry.file) { if (store.rows[id]) { delete store.rows[id]; delete store.context[id]; delete store.entries[id]; onChange?.(); } else if (changed) onChange?.(); return; }
    const slot = keyedSlot(store.slots, id);
    // Only the caller that starts the read hears that it arrived; one that finds it running hears of a newer index only.
    if ((have && storyMatchesEntry(have, entry, store.entries[id])) || keyedLoadBusy(slot)) { if (changed) onChange?.(); return; }
    loadKeyed(slot, {
      read: () => Promise.all([loadJsonArtifact(stableFetcher(root), artifactFamilyUrl('company-profile', entry.file), { maxAgeMs: 0, force: true, maxBytes: 256 * 1024 }), storyHelpers()]),
      accept: ([payload, { isCompanyStory, companyStoryContext }]) => {
        if (!isCompanyStory(payload, id)) throw new Error('shape');
        // The AI context reads the story as text from the store, so its boot module imports none of this.
        // The index row it was read against travels with it; a newer index arriving mid-read is checked on the next call.
        store.rows[id] = payload; store.entries[id] = { ...entry }; store.context[id] = companyStoryContext(payload); announceInput(root, '_aioCompanyStory'); onChange?.();
      }
    });
  }).catch(() => {});
}

// The company graph (who pays whom across the stories) and the AI map's dated capital deals, each fetched once
// when the first company overview renders and kept for the tab's life. A failed read is retried after a minute; the
// overview renders without it.
const SIDE_ARTIFACTS = Object.freeze({
  graph: { url: artifactUrl('company-profiles/graph.json'), maxBytes: 512 * 1024, valid: (p) => p?.schemaVersion === 'company-graph.v1' && p.nodes && Array.isArray(p.edges) },
  capital: { url: artifactUrl('atlas/capital-flows.json'), maxBytes: 256 * 1024, valid: (p) => p?.schemaVersion === 'ai-capital-flows.v1' && p.nodes && Array.isArray(p.edges) }
});

/** The loaded side artifact ('graph' | 'capital'), or null; onChange runs once when it arrives. */
export function companySideArtifact(root, name, onChange) {
  const spec = SIDE_ARTIFACTS[name];
  if (!root || !spec) return null;
  const store = (root.__aioCompanySide ||= { rows: {}, slots: {}, waiting: {} });
  if (store.rows[name]) return store.rows[name];
  if (onChange) (store.waiting[name] ||= new Set()).add(onChange);
  loadKeyed(keyedSlot(store.slots, name), {
    read: () => loadJsonArtifact(stableFetcher(root), spec.url, { maxAgeMs: 12 * 60 * 60 * 1000, maxBytes: spec.maxBytes }),
    accept: (payload) => {
      if (!spec.valid(payload)) throw new Error('shape');
      store.rows[name] = payload;
      const waiting = [...(store.waiting[name] || [])]; store.waiting[name] = new Set();
      for (const fn of waiting) { try { fn(); } catch (_) { /* a closed page */ } }
    }
  });
  return null;
}
