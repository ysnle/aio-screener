// Properties over generated inputs for text parsing, substring and keyword rules, escaping and the address grammar: the
// defect class "a string rule that looked right on the examples it was written for" (P2367, P2126, P2506, P2058, P1939,
// P558, P2174). Each property is a function of the implementation, run on the real one and on a broken variant that
// reproduces the historical defect; the variant must fail. A failure prints the seed and the smallest input
// (scripts/lib/property.mjs).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { cartesian, exhaust, forAll, gen, report } from '../lib/property.mjs';
import { stripEvidenceIds } from '../../src/domain/briefing/evidence-text.js';
import { keywordHit } from '../../src/domain/news/keyword-match.js';
import { escapeHtml, stripPictographs } from '../../src/ui/html.js';
import { escapeRegExp } from '../../src/domain/shared/regexp.js';
import { parseRouteDeepLink, routeDeepLinkHash } from '../../src/app/router.js';
import { ROUTE_IDS } from '../../src/app/routes.js';
import { isChartSymbol } from '../../src/domain/instruments/market-instruments.js';

// Real behaviour that looks like a defect, kept out of the asserting domains and reported instead of failing the run.
export const counterexamples = [];

const SRC = (path) => readFileSync(fileURLToPath(new URL(`../../${path}`, import.meta.url)), 'utf8');
// The exclusion table is module-private; read it from the source so the test follows the code's own list.
const EXCLUSIONS = (() => {
  const match = SRC('src/domain/news/keyword-match.js').match(/const SUBSTRING_EXCLUSIONS = (\{[^\n]*\});/);
  return match ? JSON.parse(match[1].replace(/'/g, '"')) : null;
})();

// ---- evidence-id strip -----------------------------------------------------------------------------------------------
const IDS = ['[90b7eec7]', '[regime-context]', '[market.index.spx:75cea69c]', '(market.fx.dxy.close)', '[market.index.spx, market.index.kospi]',
  '([market.index.spx:75cea69c])', '(2026-11-27T21:00:00Z)', '[headline:abc123]', '[; regime-context]', '[향후 시나리오]', '[[regime-context]]', '[market-analysis:x1]',
  '[regime-context; market.index.spx:75cea69c]', '(market.index.spx, market.index.ndx)'];
const WORDS = ['금리가', '올랐다', '-1.21%', '(S&P 500)', '(node.js)', '[중요]', '하락했다.', 'NVDA', '달러', '강세', '약세,', '이유는', '(미국)', '시장', '봅니다.', '2026-11-27', '[참고]'];
const PARTICLES = ['는', '은', '이', '가', '를', '을', '도'];
const ID_TEXT = /[0-9a-f]{8}\]|regime-context|market\.(?:index|fx)|headline:|market-analysis:|T21:00:00Z|시나리오\]/;
// A sentence of words with ids dropped in: glued to the previous token, after a space, or at the start.
const stripInput = gen.map(gen.array(gen.tuple(gen.pick(WORDS), gen.pick(IDS), gen.int(0, 3)), 1, 8), (parts) => parts.map(([word, id, mode]) => (
  mode === 0 ? word : mode === 1 ? `${word} ${id}` : mode === 2 ? `${word}${id}` : `${id} ${word}`)).join(' '));
const cleanText = gen.map(gen.array(gen.pick(WORDS), 1, 10), (words) => words.join(' '));

// The strip leaves no debris (empty brackets, doubled spaces, a space before punctuation), removes every id, is
// idempotent, and leaves text already in normal form untouched (P2506, P1847).
const stripDebris = (strip) => (text) => {
  const out = strip(text);
  if (/\(\s*\)|\[[\s;,]*\]/.test(out)) return `empty bracket left: "${out}"`;
  if (/[ \t]{2,}/.test(out)) return `doubled space: "${out}"`;
  if (/[ \t][.,;]/.test(out)) return `space before punctuation: "${out}"`;
  if (ID_TEXT.test(out)) return `an id survived: "${out}"`;
  return strip(out) === out || `not idempotent: "${out}" -> "${strip(out)}"`;
};
// Contract note: the space clean-up runs over the whole text, so "a  b" and "a ." are normalised even without ids. The
// unchanged-text property is stated for text already in that normal form.
const stripKeepsPlain = (strip) => (text) => strip(text) === text || `plain text changed: "${text}" -> "${strip(text)}"`;
// Particle remnant (P2506): a particle written after an id ("금리 [regime-context] 는") joins the word before the id
// without guessing its form ("금리는"), and is dropped when no word precedes it. "이" also opens a phrase ("이 흐름은"):
// it joins only a word ending in a final consonant or in a letter, digit or bracket that is not Hangul, and is never dropped.
const NOUNS = ['금리', '달러', '시장', '반도체', '강세', '원화', 'NVDA', '-1.21%', '(S&P 500)', '유가'];
const ALL_PARTICLES = ['은', '는', '이', '가', '을', '를', '의', '도', '와', '과', '에서', '에', '으로', '로'];
const RESTS = ['', '올랐다', '시장 흐름', '봅니다.', '강세,'];
const particleInput = gen.record({ noun: gen.pick(NOUNS), id: gen.pick(IDS), mode: gen.pick(['spaced', 'glued', 'start']), particle: gen.pick(ALL_PARTICLES), rest: gen.pick(RESTS) });
const finalConsonant = (ch) => /[가-힣]/.test(ch) && (ch.charCodeAt(0) - 0xac00) % 28 !== 0;
const particleProp = (strip) => ({ noun, id, mode, particle, rest }) => {
  const tail = rest ? ` ${rest}` : '';
  const text = mode === 'start' ? `${id} ${particle}${tail}` : `오늘 ${noun}${mode === 'spaced' ? ' ' : ''}${id} ${particle}${tail}`;
  const last = noun.at(-1);
  const opens = particle === '이' && /[가-힣]/.test(last) && !finalConsonant(last);
  const want = mode === 'start' ? (particle === '이' ? `이${tail}` : rest) : `오늘 ${noun}${opens ? ' ' : ''}${particle}${tail}`;
  const out = strip(text);
  return out === want || `"${text}" -> "${out}", expected "${want}"`;
};
// Broken strip (the pre-fix behaviour): the id goes and the particle stays standing alone ("금리 는").
const particleBlindStrip = (text) => text.replace(/[ \t]*(?:\[+[^\]\n]*\]+|\((?=[^)]*[.:])[^)\s]*(?:,\s*[^)\s]*)*\)+)/g, '').replace(/[ \t]{2,}/g, ' ').trim();

// Broken strip (pre-v58.48 shape): removes what is inside the brackets but leaves "()" and only the first id of a list.
const brokenStrip = (text) => String(text).replace(/\[[a-z0-9.:-]+(?=[,\]])/i, '[').replace(/[a-z]+(?:[.-][a-z0-9]+)+:[0-9a-f]{8}/gi, '').replace(/[ \t]{2,}/g, ' ');

// ---- keyword rule ------------------------------------------------------------------------------------------------------
const ASCII_KEYS = ['ai', 'rate', 'tax', 'nfl', 'meta', 'fed', 'oil', 'arm', 'cut', 'price target'];
const ALNUM = 'abcdefghijklmnopqrstuvwxyz0123456789';
const FILLER = ['the', 'market', 'closed', 'higher', '—', ',', '.', 'on', 'news', '주가', '시장'];
// An ASCII keyword glued to letters or digits on its left, or on its right by anything that is not a plural -s/-es,
// is not a hit; the bare word, its plural and the word inside punctuation are (P2126 'ai' in 'said', 'nfl' in 'inflation').
const insideWord = gen.record({ key: gen.pick(ASCII_KEYS), left: gen.text(ALNUM, 3), right: gen.text(ALNUM, 3), filler: gen.array(gen.pick(FILLER), 0, 4) });
const keywordAsciiProp = (hit) => ({ key, left, right, filler }) => {
  const plural = /^e?s$/.test(right);
  const glued = left.length > 0 || (right.length > 0 && !plural);
  const word = `${left}${key}${right}`;
  const text = [...filler, word, ...filler].join(' ').toLowerCase();
  if (filler.some((f) => f.includes(key.split(' ')[0]))) return true;
  const expected = !glued;
  return hit(text, key) === expected || `"${word}" in "${text}" for "${key}": hit ${hit(text, key)}, expected ${expected}`;
};
const keywordPunct = cartesian({ key: ASCII_KEYS, wrap: [['', ''], ['(', ')'], ['"', '"'], ['', '.'], ['', ','], ['$', ''], ['', 's'], ['', 'es'], ['#', '!']], filler: [[], ['news', '—']] });
const keywordPunctProp = (hit) => ({ key, wrap: [a, b], filler }) => {
  const text = [...filler, `${a}${key.toUpperCase()}${b}`, ...filler].join(' ').toLowerCase();
  return hit(text, key) || `"${text}" misses "${key}"`;
};
// Korean: a keyword followed by a particle hits; a one-syllable keyword hits only standing alone; an excluded longer word
// never hits its inner keyword, but the keyword alone in the same sentence still does (P2367 '위기' in '분위기').
const KOREAN = ['금리', '위기', '반도체', '관세', '부도', '상향'];
const KOREAN_PARTICLES = ['', '가', '는', '를', '의', '에서', '도', '로'];
const SYLLABLES = [['금', ['금리', '저금', '금융']], ['핵', ['핵심', '결핵']], ['은', ['은행', '은퇴']]];
function koreanCases() {
  const cases = [];
  for (const key of KOREAN) for (const particle of KOREAN_PARTICLES) cases.push({ text: `오늘 ${key}${particle} 문제`, key, expected: true });
  for (const [key, words] of SYLLABLES) {
    for (const word of words) cases.push({ text: `오늘 ${word} 문제`, key, expected: false });
    for (const around of [['', ''], ['(', ')'], ['', ','], ['', '.']]) cases.push({ text: `오늘 ${around[0]}${key}${around[1]} 문제`, key, expected: true });
  }
  for (const [key, words] of Object.entries(EXCLUSIONS || {})) {
    for (const word of words) {
      for (const particle of KOREAN_PARTICLES) cases.push({ text: `시장 ${word}${particle} 좋다`, key, expected: false });
      cases.push({ text: `시장 ${word}가 좋다, ${key}는 아니다`, key, expected: true });
      cases.push({ text: `${key} ${word}`, key, expected: true });
    }
  }
  return cases;
}
const keywordKoreanProp = (hit) => ({ text, key, expected }) => hit(text.toLowerCase(), key) === expected || `"${text}" for "${key}": hit ${!expected}, expected ${expected}`;
const naiveHit = (text, key) => text.includes(String(key).toLowerCase()); // the pre-v59.97 rule
const boundaryHit = (text, key) => new RegExp(`\\b${escapeRegExp(key)}\\b`).test(text); // word boundary, no plural, no Hangul

// ---- HTML escape -------------------------------------------------------------------------------------------------------
const HTML_ALPHABET = ['<', '>', '&', '"', "'", '`', '/', '=', 'a', 'Z', ' ', '가', 'é', '\u0000', '\n', '😀', '↗', '&amp;', '&lt;', '&#39;', '©'];
const htmlInput = gen.map(gen.array(gen.pick(HTML_ALPHABET), 0, 24), (parts) => parts.join(''));
const unescape = (text) => text.replace(/&(amp|lt|gt|quot|#39);/g, (_, name) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[name]);
// The output carries none of < > " ' and an & only as one of the five entities; decoding gives the input back
// (pictographs aside: the contract drops them); null and undefined print empty (P1939, P558).
const escapeProp = (escape) => (text) => {
  const out = escape(text);
  if (/[<>"']/.test(out)) return `unescaped character in "${out}"`;
  if (/&(?!(?:amp|lt|gt|quot|#39);)/.test(out)) return `bare & in "${out}"`;
  if (unescape(out) !== stripPictographs(text)) return `round trip lost text: "${text}" -> "${out}"`;
  // Not idempotent by design: escaping an escaped string escapes its & again. It is idempotent exactly on text with no
  // special character, which is the case a double call must not change.
  const special = /[&<>"']/.test(stripPictographs(text));
  return (escape(out) === out) === !special || `idempotence on "${text}" is ${escape(out) === out}, expected ${!special}`;
};
const escapeEmpty = (escape) => escape(null) === '' && escape(undefined) === '' && escape(0) === '0';
const legacyEscape = (value) => (value == null ? '' : stripPictographs(value).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch])); // escHtml without '

// ---- regular-expression escape -----------------------------------------------------------------------------------------
const RE_ALPHABET = 'ab.*+?^${}()|[]\\/-';
const regexInput = gen.record({ s: gen.text(RE_ALPHABET, 5), t: gen.text(RE_ALPHABET, 10), plant: gen.bool(), at: gen.int(0, 10) });
// new RegExp(escape(s)).test(t) answers exactly t.includes(s), for every s and t (a name matched literally).
const regexProp = (escape) => ({ s, t, plant, at }) => {
  const text = plant ? `${t.slice(0, at)}${s}${t.slice(at)}` : t;
  let pattern;
  try { pattern = new RegExp(escape(s)); } catch (error) { return `escape("${s}") is not a pattern: ${error.message}`; }
  return pattern.test(text) === text.includes(s) || `"${s}" in "${text}": regex ${pattern.test(text)}, includes ${text.includes(s)}`;
};
const looseRegExp = (value) => String(value).replace(/[*+?^${}()|[\]\\]/g, '\\$&'); // forgets '.'

// ---- route address -----------------------------------------------------------------------------------------------------
const ENTITY_ROUTES = ['ticker', 'fundamental'];
const PLAIN_ROUTES = ROUTE_IDS.filter((id) => !['theme-detail', 'technical'].includes(id));
const SYM_HEAD = 'ABCXYZ019abc';
const SYM_TAIL = 'ABZ09.-=abz';
const symbol = gen.map(gen.tuple(gen.pick([...SYM_HEAD]), gen.text(SYM_TAIL, 8)), ([head, tail]) => `${head}${tail}`);
const viewName = gen.map(gen.tuple(gen.pick([...'abmo']), gen.text('abz09-', 10)), ([head, tail]) => `${head}${tail}`);
const themeId = gen.map(gen.tuple(gen.pick([...'aZ0']), gen.text('azAZ09_.-', 12)), ([head, tail]) => `${head}${tail}`);
const routeInput = gen.record({
  route: gen.pick(PLAIN_ROUTES), sym: symbol, view: gen.oneOf(viewName, gen.constant('')), theme: gen.oneOf(themeId, gen.constant('')),
  start: gen.pick(['', '#', '#home', '#ticker?x=1', '#ticker/NVDA', '#charts?sym=SPY&view=analysis', '#themes?theme=old&keep=yes', '#fundamental?']),
  order: gen.int(0, 2)
});
// Writing a subject, a view and a theme into the address in any order reads back the same values (sym upper-cased, an
// empty value removing its key), and the written hash is well formed (P2174 sym lost, P2058 a doubled '?').
const routeRoundTrip = (write, parse) => ({ route, sym, view, theme, start, order }) => {
  const steps = [['sym', [...ENTITY_ROUTES, 'charts'].includes(route) ? sym : ''], ['view', view], ['theme', route === 'themes' ? theme : '']];
  const ordered = [...steps.slice(order), ...steps.slice(0, order)];
  let hash = start;
  for (const [key, value] of ordered) hash = write(hash, route, key, value);
  if (!/^#[a-z-]+(?:\?[^?&=]+=[^?&]*(?:&[^?&=]+=[^?&]*)*)?$/.test(hash)) return `malformed hash "${hash}"`;
  const link = parse(hash);
  if (!link || link.routeId !== route) return `"${hash}" parses to ${link?.routeId}`;
  const wantSym = steps[0][1] ? sym.toUpperCase() : null;
  if (ENTITY_ROUTES.includes(route) && link.entityId !== wantSym) return `"${hash}" entity ${link.entityId}, expected ${wantSym}`;
  // The chart takes only what the instrument table can chart: a ticker, or an '=' in the FX (=X) and futures (=F) shapes.
  if (route === 'charts' && link.chartSymbol !== (wantSym && isChartSymbol(wantSym) ? wantSym : null)) return `"${hash}" chart ${link.chartSymbol}, expected ${wantSym}`;
  if (link.view !== (view || null)) return `"${hash}" view ${link.view}, expected ${view || null}`;
  if (route === 'themes' && link.themeId !== (theme || null)) return `"${hash}" theme ${link.themeId}, expected ${theme || null}`;
  return true;
};
// Other keys survive a rewrite on the same route and are dropped when the address moves to another route (the contract
// of routeDeepLinkHash: "keeping the other keys" of the route it rewrites); a path subject (#ticker/NVDA) stays the subject.
const routeKeepsKeys = (write, parse) => ({ route, view }) => {
  const same = write(`#${route}?keep=1`, route, 'view', view || 'x');
  if (!/[?&]keep=1(?:&|$)/.test(same)) return `same-route rewrite dropped keep=1: "${same}"`;
  const other = PLAIN_ROUTES.find((id) => id !== route);
  if (/keep=/.test(write(`#${route}?keep=1`, other, 'view', 'x'))) return 'a key crossed to another route';
  for (const entity of ENTITY_ROUTES) {
    const link = parse(write(`#${entity}/NVDA`, entity, 'view', view || 'x'));
    if (link?.entityId !== 'NVDA') return `path subject lost on #${entity}/NVDA: ${link?.entityId}`;
  }
  return true;
};
// A subject outside the id grammar ([A-Z0-9][A-Z0-9.-=]*: Korean, a caret, a space) is refused as null, never garbled.
const routeRefusesOdd = (parse) => (sym) => {
  const link = parse(`#ticker?sym=${encodeURIComponent(sym)}`);
  const valid = /^[A-Z0-9][A-Z0-9.\-=]*$/.test(sym.normalize('NFKC').trim().toUpperCase());
  return valid ? link?.entityId === sym.normalize('NFKC').trim().toUpperCase() || `valid "${sym}" read as ${link?.entityId}` : link?.entityId === null || `odd "${sym}" read as ${link?.entityId}`;
};
// Broken writer (P2058/P2174 shape): appends "?key=value" to whatever is there and forgets the path subject.
const naiveWrite = (hash, routeId, key, value) => {
  const base = String(hash || '').startsWith(`#${routeId}`) ? String(hash).replace(/\/[^?]*/, '') : `#${routeId}`;
  return value ? `${base}${base.includes('?') ? '&' : '?'}${key}=${value}` : `${base}?`;
};

export default async function run({ fail }) {
  const results = [];
  const mustFail = (name, message) => { if (!message) fail(`variant ${name} not caught`); else if (process.env.PROPERTY_DEBUG) console.log(`caught ${name}: ${message.slice(0, 220)}`); };

  // Evidence ids: no debris, idempotent, every id gone (P2506, P1847, X20).
  results.push(forAll('strip leaves no debris', stripInput, stripDebris(stripEvidenceIds), { runs: 1500 }));
  mustFail('strip leaves ()', forAll('strip leaves no debris (broken)', stripInput, stripDebris(brokenStrip), { runs: 1500 }));
  results.push(forAll('strip keeps plain text', cleanText, stripKeepsPlain(stripEvidenceIds), { runs: 500 }));
  mustFail('strip that eats text', forAll('strip keeps plain text (broken)', cleanText, stripKeepsPlain((text) => brokenStrip(text).replace(/\(미국\)/g, '')), { runs: 500 }));
  results.push(forAll('a particle after an id joins the word before it', particleInput, particleProp(stripEvidenceIds), { runs: 1500 }));
  mustFail('particle left alone', forAll('particle after an id (blind)', particleInput, particleProp(particleBlindStrip), { runs: 1500 }));

  // Keyword rule (P2367, P2126).
  results.push(forAll('keyword inside a word never hits', insideWord, keywordAsciiProp(keywordHit), { runs: 2500 }));
  mustFail('naive substring', forAll('keyword inside a word (naive)', insideWord, keywordAsciiProp(naiveHit), { runs: 2500 }));
  results.push(exhaust('keyword hits through punctuation and plurals', keywordPunct, keywordPunctProp(keywordHit)));
  mustFail('word boundary without plural', exhaust('keyword punctuation (boundary)', keywordPunct, keywordPunctProp(boundaryHit)));
  if (!EXCLUSIONS || !Object.keys(EXCLUSIONS).length) fail('SUBSTRING_EXCLUSIONS could not be read from keyword-match.js');
  results.push(exhaust('Korean keyword rule', koreanCases(), keywordKoreanProp(keywordHit)));
  mustFail('naive substring (Korean)', exhaust('Korean keyword rule (naive)', koreanCases(), keywordKoreanProp(naiveHit)));

  // HTML escape (P1939, P558).
  results.push(forAll('escapeHtml is safe and reversible', htmlInput, escapeProp(escapeHtml), { runs: 1500 }));
  if (!escapeEmpty(escapeHtml)) results.push('escapeHtml: null/undefined/0 not printed as "", "", "0"');
  mustFail('escape without the quote', forAll('escapeHtml (legacy)', htmlInput, escapeProp(legacyEscape), { runs: 1500 }));

  // Regular-expression escape.
  results.push(forAll('escapeRegExp matches literally', regexInput, regexProp(escapeRegExp), { runs: 3000 }));
  mustFail('escape forgets "."', forAll('escapeRegExp (loose)', regexInput, regexProp(looseRegExp), { runs: 3000 }));

  // Route address (P2174, P2058).
  results.push(forAll('route address round trip', routeInput, routeRoundTrip(routeDeepLinkHash, parseRouteDeepLink), { runs: 1500 }));
  mustFail('naive writer', forAll('route address round trip (naive)', routeInput, routeRoundTrip(naiveWrite, parseRouteDeepLink), { runs: 1500 }));
  results.push(forAll('route rewrite keeps the route\'s keys', routeInput, routeKeepsKeys(routeDeepLinkHash, parseRouteDeepLink), { runs: 300 }));
  mustFail('naive writer keeps keys', forAll('route keys (naive)', routeInput, routeKeepsKeys(naiveWrite, parseRouteDeepLink), { runs: 300 }));
  results.push(forAll('route refuses odd subjects', gen.oneOf(symbol, gen.text('삼성^ A가.-=９', 8)), routeRefusesOdd(parseRouteDeepLink), { runs: 800 }));
  mustFail('parser that keeps any subject', forAll('route odd subjects (loose)', gen.text('삼성^ A가.-=', 8), routeRefusesOdd((hash) => ({ entityId: decodeURIComponent(hash.split('sym=')[1] || '') || null })), { runs: 300 }));

  report(fail, results);
}
