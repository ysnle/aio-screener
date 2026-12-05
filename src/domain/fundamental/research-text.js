// Researched company text is frozen at its research day while the tables beside it are collected live, so its "now" is
// the research day's: "현재/지금" beside a quantity renders as that day, and an undated estimate revision count is dated.
// The profile sync warns on the same words; the stored text is never rewritten.

import { stampDay } from '../shared/session-date.js';

// "현재" or "지금(은/는/의)" with a quantity (a figure and its unit, not a year) within ten characters of the same clause.
const NOW_BESIDE_NUMBER = /(현재|지금)(은|는|의)?\s+(?=[^,.;·\n]{0,10}?\d[\d,.]*\s*(?:%|건|배|달러|억|조|원|명|개|bp))/g;
// Analyst estimate revision counts: the figure the weekly consensus table owns.
const REVISION_COUNT = /(?:최근\s*4주\s*)?(?:상향|하향)\s*\d+\s*건/;
// A clause already dated ("2026-10-27 기준", "10/28", "조사 당시") keeps its own date.
const DATED = /20\d\d-\d\d-\d\d|\d{1,2}\/\d{1,2}|조사 당시/;

export const researchDayLabel = (researchedAt) => {
  const day = stampDay(researchedAt);
  return day ? `${Number(day.slice(5, 7))}/${Number(day.slice(8, 10))} 조사 당시` : '조사 당시';
};

/** Every "현재/지금" beside a number and every undated revision count in one researched text (warn-only findings). */
export function researchTextWarnings(text) {
  const value = String(text || '');
  const out = [];
  for (const match of value.matchAll(NOW_BESIDE_NUMBER)) out.push({ kind: 'now-beside-number', word: match[1], excerpt: value.slice(match.index, match.index + 24) });
  const hit = value.match(REVISION_COUNT);
  if (hit && !DATED.test(value)) out.push({ kind: 'undated-revision-count', word: hit[0], excerpt: value.slice(Math.max(0, hit.index - 8), hit.index + hit[0].length) });
  return out;
}

/**
 * One researched text as it renders: "현재/지금" beside a number becomes the research day, and a text that counts
 * estimate revisions without any date of its own gets the research day before its first count.
 */
export function datedResearchText(text, researchedAt) {
  if (typeof text !== 'string' || !text) return text;
  const tag = researchDayLabel(researchedAt);
  // "지금의 10배" keeps its particle ("조사 당시의 10배"); "지금은/현재" is replaced whole.
  const noNow = text.replace(NOW_BESIDE_NUMBER, (_, __, particle) => `${tag}${particle === '의' ? '의' : ''} `);
  const hit = noNow.match(REVISION_COUNT);
  return hit && !DATED.test(noNow) ? `${noNow.slice(0, hit.index)}${tag} ${noNow.slice(hit.index)}` : noNow;
}

// A researched note that a value was not found ("업체명은 이번 조사에서 미확인", "점유율은 확인하지 못했다") says nothing on
// the face: the values the research could not find are listed once, in the sources fold (story.unverified). Removed in
// this order: a bracketed note, a dashed tail, a comma clause, then the whole sentence; what is left of the text stays.
const UNFOUND = /미확인|확인하지 못|미공시/;
const UNFOUND_PAREN = /\s*\([^()]*(?:미확인|미공시|확인하지 못)[^()]*\)/g;
const UNFOUND_TAIL = /\s+[-–]\s+[^-–]*?(?:미확인|확인하지 못(?:했다|함))\.?\s*$/;
const UNFOUND_CLAUSE = /,\s*[^,.!?]*(?:미확인|확인하지 못(?:했다|함))(?=[.!?]|$)/g;
const UNFOUND_SENTENCE = /[^.!?]*(?:미확인|확인하지 못(?:했다|함))[^.!?]*(?:[.!?]+|$)\s*/g;

/** One researched text without its not-found notes ('' when the text was only such a note). */
export function withoutUnfound(text) {
  if (typeof text !== 'string' || !UNFOUND.test(text)) return text;
  return text.replace(UNFOUND_PAREN, '').replace(UNFOUND_TAIL, '').replace(UNFOUND_CLAUSE, '').replace(UNFOUND_SENTENCE, '').trim();
}

// Fields that are not researched prose: dates, names, links and the source list.
const NOT_PROSE = new Set(['symbol', 'name', 'researchedAt', 'fiscalYearEnd', 'sources', 'url', 'date', 'when', 'givenOn', 'period', 'unit']);
// Fields that are about what was not found: they keep their words (the sources fold lists them; 시장 예상 reads them).
const UNFOUND_KEPT = new Set(['unverified', 'estimates']);

/** Every warning in a story's prose, with the field path (the producer's warn-only validation). */
export function storyResearchWarnings(story) {
  const out = [];
  const walk = (value, path, key) => {
    if (NOT_PROSE.has(key)) return;
    if (typeof value === 'string') { for (const finding of researchTextWarnings(value)) out.push({ path, ...finding }); return; }
    if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) walk(v, path ? `${path}.${k}` : k, Array.isArray(value) ? null : k);
  };
  walk(story, '', null);
  return out;
}

/**
 * The story with every prose string dated by its research day and without its not-found notes (a copy; the stored
 * story is not changed). A list item that was only such a note is dropped.
 */
export function datedStory(story) {
  if (!story || typeof story !== 'object') return story;
  const day = stampDay(story.researchedAt);
  const walk = (value, key, kept) => {
    if (NOT_PROSE.has(key)) return value;
    if (typeof value === 'string') { const dated = datedResearchText(value, day); return kept ? dated : withoutUnfound(dated); }
    if (Array.isArray(value)) return value.map((item) => walk(item, null, kept)).filter((item) => item !== '');
    if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v, k, kept || UNFOUND_KEPT.has(k))]));
    return value;
  };
  return walk(story, null, false);
}
