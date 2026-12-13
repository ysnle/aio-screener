// The concept data the glossary joins when js/aio-glossary.js arrives: the canonical concepts, the screen terms that
// term marks underline and the concept-to-screen map. glossary-bridge.js imports this module when the glossary loads,
// so the data stays out of the boot module set.
import { CONCEPT_CORE } from '../../domain/knowledge/concept-core.js';
import { SCREEN_TERM_MARKED } from '../../domain/knowledge/screen-term-marked.js';
import { CONCEPT_SURFACES, SCREEN_TERMS, SCREEN_ROUTE_LABELS, screenRoutesFor } from '../../domain/knowledge/concept-surfaces.js';
import { normalize, splitDefinition } from './glossary-bridge.js';

export { SCREEN_TERM_MARKED };

// Canonical concepts replace a legacy glossary entry of the same term/alias, or are added: one definition per concept
// across the product.
export function mergeConceptCore(glossary, concepts = CONCEPT_CORE) {
  if (!Array.isArray(glossary)) return { replaced: 0, added: 0 };
  let replaced = 0;
  let added = 0;
  for (const concept of concepts) {
    const names = new Set([concept.term, ...concept.aliases, ...(concept.covers || [])].map(normalize).filter(Boolean));
    const existing = glossary.find((entry) => entry && (names.has(normalize(entry.term)) || names.has(normalize(String(entry.term).replace(/\s*\(.*$/, '')))));
    // Synonyms decide which legacy entry is replaced (names above); related names only help search find it.
    const alias = [...concept.aliases, ...(concept.covers || []), ...(concept.related || [])].join(' ');
    if (existing) {
      existing.def = concept.def;
      existing.alias = [existing.alias, alias].filter(Boolean).join(' ');
      existing.conceptId = concept.id;
      replaced += 1;
    } else {
      glossary.push({ term: concept.term, cat: concept.cat, def: concept.def, alias, conceptId: concept.id });
      added += 1;
    }
  }
  return { replaced, added };
}

// A term that a screen measures (HY 스프레드 → 투자 심리, RSI → 기술적 분석) also offers that screen. An entry
// resolves by its concept id, else by one of its own whole names (the term before its bracket, its parts around '/',
// the names inside the bracket) equal to a declared name: SCREEN_TERMS, or a canonical concept's term and aliases.
// Never by part of a word: 프리미엄 is not 기간 프리미엄.
const screens = (conceptId) => screenRoutesFor(conceptId).filter((route) => SCREEN_ROUTE_LABELS[route]).map((route) => ({ route, label: SCREEN_ROUTE_LABELS[route] }));
let screenConceptByName = null;
export function screenConceptForName(name) {
  if (!screenConceptByName) {
    screenConceptByName = new Map();
    const concepts = new Map(CONCEPT_CORE.map((concept) => [concept.id, concept]));
    for (const id of Object.keys(CONCEPT_SURFACES)) {
      if (!screens(id).length) continue;
      const concept = concepts.get(id);
      for (const key of SCREEN_TERMS[id] || (concept ? [concept.term, ...concept.aliases] : [])) screenConceptByName.set(normalize(key), id);
    }
  }
  return screenConceptByName.get(normalize(name)) || null;
}

export function entryNames(term) {
  const text = String(term || '');
  const head = text.replace(/\s*\(.*$/, '');
  return [head, ...head.split('/'), ...[...text.matchAll(/\(([^)]*)\)/g)].flatMap((match) => match[1].split(/[·,/]/))].map(normalize).filter(Boolean);
}

export function screensForEntry(entry) {
  if (!entry) return [];
  const own = entry.conceptId ? screens(entry.conceptId) : [];
  if (own.length) return own;
  const id = entryNames(entry.term).map(screenConceptForName).find(Boolean);
  return id ? screens(id) : [];
}

// A glossary entry reads as definition → formula → limits → "이 개념이 쓰이는 화면" (splitDefinition cuts the parts from
// the entry's own text). A figure-source row (GLOSSARY_FIGURE_SOURCES) adds its condition to the limits and its source as
// the evidence line.
export function glossaryEntryParts(entry, figureSources = null) {
  const parts = splitDefinition(entry?.def, entry?.formula);
  const figure = figureSources?.[entry?.term] || null;
  if (figure?.cond) parts.limits.push(`수치 기준: ${figure.cond}`);
  return { ...parts, basis: figure ? [figure.kind, figure.src].filter(Boolean).join(', ') : null, screens: screensForEntry(entry), conceptId: entry?.conceptId || null };
}
