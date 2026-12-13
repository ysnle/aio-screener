// Knowledge search ranker shared by the glossary modal, the research library and the command search (S23).
// It reads only the generated index (public-data/knowledge/search-index.json, rebuilt by
// scripts/build-knowledge-search-index.mjs and held equal by ci-knowledge-generated-parity-check), so a search
// no longer pulls learning-core and the rest of the research modules into the route (S17~S19).
import { bestFormScore, foldText, nameForms, queryForms } from './search-query.js';
import { loadArtifact } from '../../data/artifact-registry.js';

let cached = null;
// One fetch per page while it succeeds. A failed load rejects and is forgotten, so the caller shows the failure and the
// next query fetches again (an empty index cached for the tab read as "nothing matches" until a reload).
export function loadKnowledgeIndex(root = globalThis) {
  if (cached) return cached;
  // Read through the data layer (src/data/artifact-registry.js), not a fetch of its own.
  const load = Promise.resolve().then(() => loadArtifact(root, 'knowledge/search-index.json')).then((json) => {
    if (!json || !Array.isArray(json.entries)) throw new Error('knowledge index unreadable');
    return json;
  });
  cached = load;
  load.catch(() => { if (cached === load) cached = null; });
  return load;
}

// Ranked matches: exact title 110 > exact key or bracket name 100 > title prefix 80 > title contains 60 > key contains 50
// > text contains 20, each read through the shared query forms (search-query.js).
// Returns [{ id, surface, surfaceLabel, title, text, group, keys, route: { page, params }, score }].
export function searchKnowledgeIndex(index, query, limit = 8) {
  const forms = queryForms(query);
  if (!forms.length) return [];
  const scored = [];
  for (const entry of index?.entries || []) {
    const titles = nameForms(entry.title);
    const title = titles[0] || '';
    const keys = (entry.keys || []).flatMap(nameForms);
    let text = null;
    const score = bestFormScore(forms, (q) => {
      if (title === q) return 110;
      if (titles.includes(q) || keys.includes(q)) return 100;
      if (title.startsWith(q)) return 80;
      if (title.includes(q)) return 60;
      if (keys.some((key) => key.includes(q))) return 50;
      if (text === null) text = foldText(entry.text);
      return text.includes(q) ? 20 : 0;
    });
    if (score) scored.push({ entry, score: score + (entry.surface === 'frame' || entry.surface === 'column' ? 5 : 0) });
  }
  return scored.sort((a, b) => b.score - a.score || a.entry.title.localeCompare(b.entry.title)).slice(0, limit).map((item) => ({ ...item.entry, score: item.score }));
}
