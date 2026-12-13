// The one query reading shared by the command search (용어, 리서치), the research library search and the glossary list.
// A reader types the way they ask ('HBM이 뭐야', 'ROIC/WACC', 'P/E'), so a query is read as a short list of forms, tried
// in order: the text as typed, the text without its question ending, then each side of a long slash pair. A name (a
// glossary term, an index title or key) is read as its full text, its head before the bracket and each name inside the
// bracket ('PER (P/E Ratio)' answers to 'per' and to 'p/e ratio'). An exact match of the text as typed always ranks
// first; a derived form scores a little lower, never higher.

// Slash pairs whose sides are this short stay one word (P/E, P/B, Q/Q); longer pairs (ROIC/WACC) are two words.
const SHORT_SLASH_SIDE = 2;
// Question endings stacked deeper than this ('뭐야??' twice over) are not peeled further.
const MAX_QUESTION_ENDINGS = 4;

/** Lower case, brackets and separators to spaces, short slash pairs kept whole. */
export function foldText(text) {
  return String(text ?? '').normalize('NFKC').toLowerCase()
    .replace(/[()[\]{}]/g, ' ')
    .replace(/[·,]/g, ' ')
    .split(/\s+/)
    .map((token) => (token.includes('/') && !token.split('/').every((side) => side.length > 0 && side.length <= SHORT_SLASH_SIDE) ? token.replace(/\//g, ' ') : token))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const HANGUL = /[가-힣]/;
const hasFinal = (ch) => HANGUL.test(ch) && (ch.charCodeAt(0) - 0xac00) % 28 !== 0;
const QUESTION_END = /(?:\s*[?？!.~]+|\s*(?:뭐야|뭐예요|뭐에요|뭔가요|뭔데|뭐지|뭐임|무엇인가요|무엇인가|무엇이야|무엇|뜻은?|의미는?|알려\s*줘|알려\s*주세요|알려\s*줄래|설명해\s*줘|설명해\s*주세요|설명\s*좀))\s*$/;
const PARTICLE_END = /(?:은|는|이|가|을|를)$/;

/** The query without its question ending ('HBM이 뭐야' → 'HBM', 'HBM이란?' → 'HBM'); the text itself when nothing is left. */
export function stripQuestion(raw) {
  const text = String(raw ?? '').trim();
  let rest = text;
  let asked = false;
  for (let guard = 0; guard < MAX_QUESTION_ENDINGS; guard += 1) {
    const next = rest.replace(QUESTION_END, '').trim();
    if (next === rest) break;
    rest = next; asked = true;
  }
  // '이란' after a closed syllable or a Latin/digit end, '란' after an open syllable: the topic ending of a question.
  const ran = rest.match(/^(.*?)(이?란)$/);
  if (ran && ran[1].length >= 2) {
    const before = ran[1].slice(-1);
    const latin = /[A-Za-z0-9)]/.test(before);
    if ((ran[2] === '이란' && (latin || hasFinal(before))) || (ran[2] === '란' && (latin || (HANGUL.test(before) && !hasFinal(before))))) { rest = ran[1].trim(); asked = true; }
  }
  if (asked && PARTICLE_END.test(rest) && rest.length >= 3) rest = rest.slice(0, -1).trim();
  return rest || text;
}

/**
 * The forms a query is tried as: [{ text, weight }] — weight 0 the text as typed, 1 without its question ending or one
 * of its bracket names, 2 one side of a long slash pair. Empty and one-character forms are dropped.
 */
export function queryForms(raw, { minLength = 2 } = {}) {
  const typed = String(raw ?? '').trim();
  const base = stripQuestion(typed);
  const out = [];
  const add = (text, weight) => { if (text.length >= minLength && !out.some((form) => form.text === text)) out.push({ text, weight }); };
  add(foldText(typed), 0);
  for (const name of nameForms(base)) add(name, 1);
  for (const token of base.split(/\s+/)) {
    if (!token.includes('/')) continue;
    const sides = token.split('/').map(foldText).filter(Boolean);
    if (sides.every((side) => side.length <= SHORT_SLASH_SIDE)) continue;
    sides.forEach((side) => add(side, 2));
  }
  return out;
}

/** A name read whole, before its bracket and inside its bracket: [full, head, ...bracket names], folded, unique. */
export function nameForms(name) {
  const text = String(name ?? '');
  const forms = [foldText(text), foldText(text.replace(/\s*[(（].*$/, ''))];
  for (const match of text.matchAll(/[(（]([^)）]*)[)）]/g)) forms.push(foldText(match[1]), ...match[1].split(/[·,]/).map(foldText));
  return [...new Set(forms.filter(Boolean))];
}

/**
 * The best score of any form under `score(text)`, less the form's weight; a query split on a slash adds 2 for each
 * further side the same row also matches (a row naming both ROIC and WACC leads one naming only ROIC).
 */
export function bestFormScore(forms, score) {
  let best = 0;
  let sides = 0;
  for (const form of forms) {
    const value = score(form.text);
    if (!(value > 0)) continue;
    if (form.weight === 2) sides += 1;
    best = Math.max(best, value - form.weight);
  }
  return best > 0 ? best + Math.max(0, sides - 1) * 2 : 0;
}

// termRank bands a name match (alias and above) and an exact-or-head name match start at, less a derived form's weight.
export const TERM_RANK_NAME = 18;
export const TERM_RANK_EXACT = 48;

/**
 * A glossary entry's rank for a query (higher first, 0 none): 60 the full term, 50 its head or a bracket name,
 * 40 a name starting with the query, 30 a name containing it, 20 an alias containing it, 10 the definition containing a
 * query of at least `definitionMinLength` characters.
 */
export function termRank(entry, forms, { definitionMinLength = 3 } = {}) {
  if (!entry?.term) return 0;
  const names = nameForms(entry.term);
  const head = foldText(String(entry.term).replace(/\s*[(（].*$/, ''));
  // Inside the head any part counts ('금리' in '장단기 금리차'); a bracket name counts from a word start only, so
  // 'per' does not find 'Operating Income' or 'Tapering'.
  const wordStart = (name, q) => name.startsWith(q) || name.includes(` ${q}`);
  const alias = foldText(entry.alias);
  let def = null;
  return bestFormScore(forms, (q) => {
    if (names[0] === q) return 60;
    if (names.includes(q)) return 50;
    if (names.some((name) => name.startsWith(q))) return 40;
    if (head.includes(q) || names.some((name) => wordStart(name, q))) return 30;
    if (alias && alias.includes(q)) return 20;
    if (q.length < definitionMinLength) return 0;
    if (def === null) def = foldText(entry.def);
    return def.includes(q) ? 10 : 0;
  });
}
