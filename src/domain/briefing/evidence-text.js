// Evidence ids stay in the evidence store, not in the reader's text. X20: short ledger ids ([90b7eec7], [regime-context]);
// Evidence ids and raw ISO stamps; Whole citation brackets incl. headline URLs; codex audit F11 (2026-10-15,
// P1847): a comma list "[market.index.spx, market.index.kospi]" survived because only one id per bracket was matched.
// Ordinary brackets and parentheses (Korean words, "(S&P 500)", "(node.js)") are kept. The legacy analysis sink reads this
// through the compatibility layer (src/app/compatibility-globals.js), which installs it as the legacy global.
const ID = '(?:[0-9a-f]{8}|[a-z][a-z0-9]*(?:[-_.][a-z0-9]+)+(?::[0-9a-f]{8})?)';
const DOTTED = '[a-z][a-z0-9]*(?:\\.[a-z0-9_-]+){2,}';
// ";" separates ids as often as ",", and a slot can be empty once an earlier id was dropped
// ("[; regime-context]", "[a:1234abcd; ; b]") — live briefing 2026-11-08.
const ID_LIST = new RegExp(`[ \\t]*\\[\\s*(?:[;,]\\s*)*${ID}(?:\\s*[;,]\\s*(?:${ID})?)*\\s*\\](?!\\()`, 'g');
const DOTTED_LIST = new RegExp(`[ \\t]*\\(\\s*${DOTTED}(?:\\s*,\\s*${DOTTED})*\\s*\\)`, 'g');

// A particle written after the id ("금리 [regime-context] 는") belongs to the word before the id: each removal leaves a
// mark where a spaced particle follows, and the particle is joined to that word, or dropped when no word precedes it.
// "이" also opens a phrase ("이 흐름은"), so it is joined only after a final consonant and never dropped.
const PARTICLE = '(?:은|는|이|가|을|를|의|도|와|과|에서|에|으로|로)';
const MARK = '\u0001';
const PARTICLE_AFTER = new RegExp(`^[ \\t]+${PARTICLE}(?=[\\s.,;!?]|$)`);
const cut = (match, offset, whole) => (PARTICLE_AFTER.test(whole.slice(offset + match.length)) ? MARK : '');
const MARKED_PARTICLE = new RegExp(`(^|[\\s\\S])${MARK}+[ \\t]+(${PARTICLE})(?=[\\s.,;!?]|$)([ \\t]*)`, 'gu');
const hasFinalConsonant = (ch) => /[가-힣]/.test(ch) && (ch.charCodeAt(0) - 0xac00) % 28 !== 0;
function attachParticle(match, before, particle, space) {
  const word = /[\p{L}\p{N}%)\]]/u.test(before);
  if (particle === '이' && !(word && (!/[가-힣]/.test(before) || hasFinalConsonant(before)))) return `${before}${/\S/.test(before) ? ' ' : ''}${particle}${space}`;
  if (word) return `${before}${particle}${space}`;
  return /\S/.test(before) ? `${before}${space}` : before;
}

export function stripEvidenceIds(text) {
  return String(text || '')
    .replace(/\s*\[[^\]\n]*(?:headline:|market-analysis:|[a-z]+(?:[.-][a-z0-9]+)+:[0-9a-f]{8})[^\]\n]*\]/gi, cut)
    .replace(/\s*\(?\b(?:market-analysis:[^\s,)]+|[a-z]+(?:[.-][a-z0-9]+)+:[0-9a-f]{8})\b\)?/gi, cut)
    .replace(/\s*\(\d{4}-\d{2}-\d{2}T[\d:.]+Z\)/g, cut)
    .replace(ID_LIST, cut)
    .replace(DOTTED_LIST, cut)
    // "-1.21%([market.index.spx:75cea69c])" left an empty "()" once the bracketed id was removed.
    .replace(/[ \t]*\(\s*\)/g, cut)
    // "[[regime-context]]" and "[[regime-context];]" left "[]" and "[;]" behind.
    .replace(/[ \t]*\[[\s;,]*\](?!\()/g, cut)
    // A packet section named as a source ("[향후 시나리오]") and the tail of a bracket whose opening was already
    // removed (".; regime-context]", ".;]", ".]") are citation debris too.
    .replace(/[ \t]*\[(?:향후|테마|중심|반대)?\s?시나리오\]/g, cut)
    .replace(/^([^\[\n]*?)[ \t]*[;,]?[ \t]*(?:[a-z][a-z0-9-]*)?\](?=\s*$)/gm, '$1')
    .replace(MARKED_PARTICLE, attachParticle)
    .split(MARK).join('')
    .replace(/[ \t]{2,}/g, ' ').replace(/[ \t]+([.,;])/g, '$1');
}
