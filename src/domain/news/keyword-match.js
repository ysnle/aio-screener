// The one keyword rule for every news list (scoring, topics, exclusion, relevance, Telegram). Lists used to
// pick their own rule — plain substring in most, word boundaries in some — so 'nfl' sat inside 'inflation',
// 'tax' inside 'taxi', 'rate' inside 'corporate', while '금리' missed '금리가' where a particle followed.
// - Printable ASCII keywords match whole words, plus a plural -s/-es (or the `suffix` given); a boundary is checked only
//   at an edge that is a letter or digit, so 'could reach $' still matches 'could reach $100'. Spaces match any run of
//   whitespace.
// - Other keywords (Korean, Japanese, mixed) match as substrings: Korean attaches particles to the word. A single
//   syllable ('금', '은', '핵') would hit inside most sentences, so it must stand alone ('금리' does not hit '금').
//   A substring keyword skips a hit that sits inside a longer word listed in SUBSTRING_EXCLUSIONS.
// Text is lower-cased by the caller (the matcher functions below do it themselves).
import { escapeRegExp } from '../shared/regexp.js';

const DEFAULT_SUFFIX = 'e?s';
const ASCII_RE = /^[\x20-\x7e]+$/;
const EDGE_RE = /[a-z0-9]/;
const PATTERNS = new Map();
// Longer words a substring keyword must not match inside: '위기' (crisis) sits inside '분위기' (mood).
const SUBSTRING_EXCLUSIONS = { '위기': ['분위기'], '부도': ['부도덕'], '상향': ['상향식'], '하향': ['하향식'] };

// Each excluded word with the offsets where the keyword sits inside it, so a hit can be checked in place.
function exclusionsFor(raw) {
  return (SUBSTRING_EXCLUSIONS[raw] || []).flatMap((word) => {
    const spots = [];
    for (let at = word.indexOf(raw); at >= 0; at = word.indexOf(raw, at + 1)) spots.push({ word, at });
    return spots;
  });
}

// True when some occurrence of `needle` in `text` is not part of an excluded word at that position.
function substringHit(text, needle, exclusions) {
  for (let i = text.indexOf(needle); i >= 0; i = text.indexOf(needle, i + 1)) {
    if (!exclusions.some(({ word, at }) => i >= at && text.startsWith(word, i - at))) return true;
  }
  return false;
}

function compile(keyword, suffix) {
  // Two levels (suffix, then keyword): one joined key per lookup was a string built for every keyword of every article.
  let bySuffix = PATTERNS.get(suffix);
  if (!bySuffix) PATTERNS.set(suffix, bySuffix = new Map());
  let entry = bySuffix.get(keyword);
  if (entry) return entry;
  const raw = String(keyword ?? '').toLowerCase();
  if (ASCII_RE.test(raw)) {
    const k = raw.trim();
    if (!k) entry = { never: true };
    else {
      const body = escapeRegExp(k).replace(/\s+/g, '\\s+');
      const head = EDGE_RE.test(k[0]) ? '(?:^|[^a-z0-9])' : '';
      const tail = EDGE_RE.test(k[k.length - 1]) ? `(?:${suffix})?(?![a-z0-9])` : '';
      entry = { needle: k.split(/\s+/)[0], re: new RegExp(head + body + tail) };
    }
  } else if (raw.length === 1) {
    entry = { needle: raw, re: new RegExp('(?:^|[^\\p{L}\\p{N}])' + escapeRegExp(raw) +'(?=$|[^\\p{L}\\p{N}])', 'u') };
  } else if (raw) {
    const exclusions = exclusionsFor(raw);
    entry = exclusions.length ? { needle: raw, exclusions } : { needle: raw };
  } else entry = { never: true };
  bySuffix.set(keyword, entry);
  return entry;
}

/** True when `keyword` occurs in lower-cased `text` under the rule above. */
export function keywordHit(text, keyword, { suffix = DEFAULT_SUFFIX } = {}) {
  return entryHit(text, compile(keyword, suffix));
}
function entryHit(text, entry) {
  if (entry.never || text.indexOf(entry.needle) < 0) return false;
  if (entry.exclusions) return substringHit(text, entry.needle, entry.exclusions);
  return entry.re ? entry.re.test(text) : true;
}

/** The keywords of `list` that occur in `text`, in list order. */
export function matchedKeywords(text, list, options) {
  const t = String(text ?? '').toLowerCase();
  return (list || []).filter((keyword) => keywordHit(t, keyword, options));
}

/** How many keywords of `list` occur in `text`. */
export function countKeywords(text, list, options) {
  return matchedKeywords(text, list, options).length;
}

/** A predicate: does any keyword of `list` occur in the text? */
const MATCHER_MEMO_LIMIT = 2000;
export function keywordMatcher(list, options) {
  // The list is compiled once, and an answer is kept per text: every news surface asks about the same articles again
  // on each rebuild (the exclusion list alone was several hundred keyword lookups per article per build).
  const entries = (list || []).map((keyword) => compile(keyword, options?.suffix ?? DEFAULT_SUFFIX)).filter((entry) => !entry.never);
  const answers = new Map();
  return (text) => {
    const raw = String(text ?? '');
    let hit = answers.get(raw);
    if (hit === undefined) {
      const lower = raw.toLowerCase();
      hit = entries.some((entry) => entryHit(lower, entry));
      if (answers.size >= MATCHER_MEMO_LIMIT) answers.clear();
      answers.set(raw, hit);
    }
    return hit;
  };
}
