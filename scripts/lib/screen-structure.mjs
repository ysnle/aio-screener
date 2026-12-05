// The measures of scripts/ci-screen-structure-check.mjs (promoted from _artifacts/ux-audit-20261202/tools): what a reader
// meets on one screen state — how many top-level blocks, how many screens of height, how much text and how many numbers
// above the first fold and in total, which sentences carry more than three numbers, how many in-page navigation layers,
// which phone blocks scroll sideways, which folds hide face content, which blocks lead nowhere. The node half (tokenizer,
// sentence rule, metrics, ratchet) is pure and unit-tested in scripts/unit-cases/screen-structure.mjs; the browser half
// (collectStructure) is serialized into the page by the check.
//
// Number tokenizer (numberTokens): every digit run is classified once, leftmost match first, in this priority:
//   date   2026-12-01 (with an optional time), 04:00 / 22:30:15, 2026년, 12월, 12월 1일, 12/1 (month 1-12 / day 1-31, not a
//          fraction: not after "단계" and not before a counter word), 10시 (a clock hour, not 10시간), 3분기
//   name   a number that is part of a name: S&P 500, 나스닥 100, 러셀 2000, 닛케이 225, 코스피 200, 코스닥 150 (spaced or not),
//          a bond tenor (10년물, 2년 국채, 10년 금리), a moving average (200일선, 50일 이동평균, 20일 이평)
//   code   glued after a Latin letter (H100, GB200, FY2026, Q3, M2) or before one that is not a unit (13F); a filing form
//          (10-K, 10-Q); a six-digit code with a leading zero (005930)
//   number everything else, with its sign and decimals: +4.7%, −13bp, 1,234, 2.3배, 3/6 단계, 20거래일, D-3
// Only `number` tokens count. Units are not tokens (13bp is one number; 2.3x is one number; B/M/K/T/pt/bp/x after a digit
// are units, any other Latin letter makes the run a code).
//
// Sentence rule (sentencesOf): a unit's text is split after . ! ? 。 followed by space; a segment is a sentence when it
// has a Hangul letter, is at least 12 characters, and ends with . ! ? or a predicate ending (다 요 음 됨 함 임 까 죠).
// Other segments are fragments (labels, chips, number strips) and are not held to the sentence budget.

import { HEAD_MAX_CHARS, headLength } from '../../src/domain/content/head-sentence.js';

export const LIMITS = Object.freeze({ blocks: 7, headlineNumbers: 2, sentenceNumbers: 3, navLayers: 2, phoneHScroll: 0 });
export const DUPLICATE_MIN_CHARS = 40;

const NAMED = String.raw`S&P\s?500|나스닥\s?100|러셀\s?2000|닛케이\s?225|코스피\s?200|코스닥\s?150|\d{1,2}년물|\d{1,2}년(?=\s?(?:국채|금리|만기))|\d{1,3}일\s?(?:선|이동평균|이평)`;
const TOKEN = new RegExp([
  String.raw`(?<iso>\d{4}[-./]\d{1,2}[-./]\d{1,2}(?:[T ]\d{1,2}:\d{2}(?::\d{2})?(?:\.\d+)?Z?)?)`,
  String.raw`(?<clock>\d{1,2}:\d{2}(?::\d{2})?)`,
  String.raw`(?<kdate>(?:\d{4}년\s*)?\d{1,2}월(?:\s*\d{1,2}일)?|\d{4}년)`,
  String.raw`(?<hour>\d{1,2}시(?!간)|\d분기)`,
  String.raw`(?<slash>\d{1,2}/\d{1,2})(?![\d/])`,
  `(?<name>${NAMED})`,
  String.raw`(?<filing>\d+-[A-Z](?![A-Za-z]))`,
  String.raw`(?<lcode>[A-Za-z]+\d[\d.]*[A-Za-z\d]*)`,
  String.raw`(?<num>[+\-−±]?\d+(?:,\d{3})*(?:\.\d+)?)`
].join('|'), 'g');
const UNIT_AFTER = /^(?:bp|pt|x|X|B|M|K|T)(?![A-Za-z])/;
const COUNTER_AFTER = /^\s*(?:개|건|곳|명|종목|단계|칸|점|위|회)/;

/** Every digit-bearing token of `text`: { text, index, kind: 'number' | 'date' | 'name' | 'code' }. */
export function numberTokens(text) {
  const s = String(text || '');
  const out = [];
  for (const m of s.matchAll(TOKEN)) {
    const g = m.groups;
    const at = m.index;
    let kind;
    if (g.iso || g.clock || g.kdate || g.hour) kind = 'date';
    else if (g.name) kind = 'name';
    else if (g.filing || g.lcode) kind = /\d/.test(m[0]) ? 'code' : null;
    else if (g.slash) {
      const [a, b] = g.slash.split('/').map(Number);
      const fraction = /단계\s*:?\s*$/.test(s.slice(Math.max(0, at - 5), at)) || COUNTER_AFTER.test(s.slice(at + m[0].length));
      kind = !fraction && a >= 1 && a <= 12 && b >= 1 && b <= 31 ? 'date' : 'number';
    } else if (g.num) {
      const after = s.slice(at + m[0].length);
      kind = /^[A-Za-z]/.test(after) && !UNIT_AFTER.test(after) ? 'code' : /^[+\-−±]?0\d{5}$/.test(g.num) ? 'code' : 'number';
    }
    if (kind) out.push({ text: m[0], index: at, kind });
  }
  return out;
}

/** How many `number` tokens `text` carries (dates, names and codes excluded). */
export const countNumbers = (text) => numberTokens(text).filter((t) => t.kind === 'number').length;

const PREDICATE_END = /(?:다|요|음|됨|함|임|까|죠)[.!?]?["'”’)\]]*$/;
/** The segments of `text` with their sentence verdict: [{ text, sentence: boolean }]. */
export function segmentsOf(text) {
  return String(text || '').replace(/\s+/g, ' ').trim().split(/(?<=[.!?。])\s+/).map((t) => t.trim()).filter(Boolean)
    .map((t) => ({ text: t, sentence: /[가-힣]/.test(t) && t.length >= 12 && (/[.!?。]["'”’)\]]*$/.test(t) || PREDICATE_END.test(t)) }));
}
export const sentencesOf = (text) => segmentsOf(text).filter((s) => s.sentence).map((s) => s.text);

/**
 * Turn one collected state (collectStructure's result) into the measures. `names` is the display-name registry's rendered
 * scan (src/domain/content/display-names.js renderedNameHits); it is passed in so this module stays dependency-free.
 */
export function measureState(raw, { names = null } = {}) {
  const face = raw.units;
  const above = face.filter((u) => u.above);
  const sum = (list, f) => list.reduce((n, u) => n + f(u), 0);
  const long = [];
  const sentences = [];
  // The sentences with where they stand (the block's selector, the opened fold's kind), for crossViewDuplicates.
  const readings = [];
  for (const u of face) for (const seg of segmentsOf(u.text)) {
    if (!seg.sentence) continue;
    const n = countNumbers(seg.text);
    sentences.push(seg.text);
    readings.push({ text: seg.text, block: raw.blocks[u.block]?.sel ?? null, fold: u.fold ?? null });
    if (n > LIMITS.sentenceNumbers) long.push({ n, text: seg.text.slice(0, 200), block: u.block });
  }
  const headline = raw.headline != null ? raw.headline : (face.map((u) => sentencesOf(u.text)[0]).find(Boolean) || '');
  const nameHits = names ? names({ texts: face.map((u) => u.text), headings: raw.headings }) : [];
  const m = {
    blocks: raw.blocks.length,
    screens: Math.round((raw.pageHeight / raw.vh) * 10) / 10,
    charsAbove: sum(above, (u) => u.text.length),
    charsTotal: sum(face, (u) => u.text.length),
    numbersAbove: sum(above, (u) => countNumbers(u.text)),
    numbersTotal: sum(face, (u) => countNumbers(u.text)),
    longSentences: long.length,
    headlineNumbers: countNumbers(headline),
    navLayers: raw.nav.hub + raw.nav.views + raw.nav.anchors,
    hScrollBlocks: raw.blocks.filter((b) => b.hscroll).length + (raw.docOverflowX > 0 ? 1 : 0),
    badFolds: raw.badFolds.length,
    deadBlocks: raw.blocks.filter((b) => !b.links).length,
    emptyNoAction: raw.blocks.filter((b) => b.emptyNoAction).length,
    nameHits: nameHits.length
  };
  return { metrics: m, detail: { headline, long, badFolds: raw.badFolds, nav: raw.nav, blocks: raw.blocks.map((b) => `${b.sel}${b.links ? '' : ' [no link]'}${b.hscroll ? ' [h-scroll]' : ''}${b.emptyNoAction ? ' [empty, no action]' : ''}`), nameHits },
    segments: face.flatMap((u) => segmentsOf(u.text).map((s) => s.text)), sentences, readings, firstScreen: [raw.chromeHead || '', ...above.map((u) => u.text)].filter(Boolean).join(' ') };
}

/**
 * Same reading sentence (>= DUPLICATE_MIN_CHARS, whitespace collapsed) on two different views — a view is a state key, so
 * two views of one route count (시장 상태 › 시나리오 and › 한국). The policy (DESIGN §6.1-2): a screen never repeats another
 * screen's sentence as its own reading; it quotes the neighbour's state in a short labelled link line. `allow`: view-key
 * pairs whose shared sentence is one owner's deliberate quote ([[a, b]]).
 * `states`: [{ key, route?, view?, entity?, sentences: [text | { text, block, fold }] }]. What one view is:
 *   (i)   `view` names the view a state shows (route + view tab); states of one route with other parameters (another
 *         ticker, theme or preset) share it and are one view. Without `view` the key is the view.
 *   (ii)  `entity` names the subject a state shows (route + ticker); a sentence standing in the same block (`block`, the
 *         block's selector) on two views of one entity is that entity's chrome (the ticker hero above 개요/사업/쟁점),
 *         counted once — and once per route (`route`), by (i), whatever the entity.
 *   (iii) a sentence inside an opened method or sources fold (`fold`) is a fixed note, not a reading.
 * Returns [{ text, views }] (the state keys) for every sentence on two or more views outside an allowed pair.
 */
export const NOT_READING_FOLDS = Object.freeze(['method', 'sources']);
export function crossViewDuplicates(states, { allow = [] } = {}) {
  const rows = [];
  for (const st of states) for (const raw of st.sentences || []) {
    const item = typeof raw === 'string' ? { text: raw } : raw || {};
    const text = String(item.text || '').replace(/\s+/g, ' ').trim();
    if (text.length < DUPLICATE_MIN_CHARS || NOT_READING_FOLDS.includes(item.fold)) continue;
    rows.push({ text, key: st.key, view: st.view || st.key, chrome: st.entity && item.block ? `${st.entity}\u0000${item.block}` : null, slot: `${st.route || st.entity}\u0000${item.block}` });
  }
  // A chrome slot is (entity, block, text) seen on two or more views of that entity.
  const chromeViews = new Map();
  for (const row of rows) if (row.chrome) { const id = `${row.chrome}\u0000${row.text}`; if (!chromeViews.has(id)) chromeViews.set(id, new Set()); chromeViews.get(id).add(row.view); }
  const by = new Map();
  for (const row of rows) {
    const slot = row.chrome && chromeViews.get(`${row.chrome}\u0000${row.text}`).size > 1 ? `chrome:${row.slot}` : `view:${row.view}`;
    if (!by.has(row.text)) by.set(row.text, { ids: new Set(), keys: new Set() });
    by.get(row.text).ids.add(slot);
    by.get(row.text).keys.add(row.key);
  }
  const allowed = (views) => allow.some((pair) => views.every((view) => pair.includes(view)));
  return [...by].filter(([, seen]) => seen.ids.size > 1 && !allowed([...seen.keys])).map(([text, seen]) => ({ text, views: [...seen.keys].sort() }));
}

/**
 * DESIGN §6.2 C5, the head's four elements on the first screen with the AI reading emptied: what (a head sentence), why (a
 * cause word: 때문·이유·뒤에는·보도·이끌·눌렀·받쳐…), so-what (a consequence or state word: 판정·부담·쪽·구간·국면·유리·덜었…)
 * and next (다음·확인·갈림길·지켜·…는지). Word classes over the rendered first-screen text; returns the missing elements.
 */
export const HEAD_ELEMENTS = Object.freeze({
  why: /때문|이유|뒤에는|보도|이끌|눌렀|누르|받쳐|받치|밀렸|빠져|에 내렸|에 올랐|힘은|탓|덕분|영향|주도|끌어/,
  soWhat: /판정|부담|쪽입니다|쪽이|구간|국면|유리|불리|덜었|덜어|키울|커질|어렵|버틴|우세|뜻입니다|가깝|조심|약세장|강세장|기대/,
  next: /다음|확인|갈림길|지켜|볼 것|는지|남은|기다/
});
export function headElementsMissing(firstScreen, head) {
  const text = String(firstScreen || '').replace(/\s+/g, ' ');
  const missing = [];
  if (!headSentence(head)) missing.push('what');
  for (const [id, re] of Object.entries(HEAD_ELEMENTS)) if (!re.test(text)) missing.push(id);
  return missing;
}

// A measure may not rise above its baseline. Layout-derived measures get a small tolerance (fonts and late images move a
// few pixels between runs); counts are exact.
export const RATCHET = Object.freeze({
  blocks: 0, screens: 0.3, charsAbove: (b) => Math.max(40, b * 0.03), charsTotal: (b) => Math.max(40, b * 0.03),
  numbersAbove: (b) => Math.max(3, b * 0.03), numbersTotal: (b) => Math.max(3, b * 0.03), longSentences: 0, headlineNumbers: 0,
  navLayers: 0, hScrollBlocks: 0, badFolds: 0, deadBlocks: 0, emptyNoAction: 0, nameHits: 0
});

/** The measures of `now` that are worse than `base`: [{ measure, base, now }]. */
export function ratchetWorse(base, now) {
  const out = [];
  for (const [k, tol] of Object.entries(RATCHET)) {
    if (base?.[k] == null || now?.[k] == null) continue;
    const allow = typeof tol === 'function' ? tol(base[k]) : tol;
    if (now[k] > base[k] + allow + 1e-9) out.push({ measure: k, base: base[k], now: now[k] });
  }
  return out;
}

/**
 * True when the run read the data the baseline was measured on: the baseline's `data` names a pinned commit and the run's
 * data root is that pin. The counts move with the data (a headline's figures, a news line's "자료 없음"), so the ratchet
 * compares only on the same data; on other data (live data in watchdog-browser, a clone without the pin) only the hard
 * limits of `rebuilt` states judge.
 */
export function sameBaselineData(baselineData, runSha) {
  const pinned = String(baselineData || '').match(/\b[0-9a-f]{40}\b/)?.[0];
  return !!pinned && pinned === String(runSha || '');
}

/** DESIGN.md §1 hard limits for one state at one viewport: [{ limit, value, met }]. Phone h-scroll is judged on phone only. */
export function hardLimits(m, viewport) {
  const rows = [
    { limit: `top-level blocks <= ${LIMITS.blocks}`, value: m.blocks, met: m.blocks <= LIMITS.blocks },
    { limit: `headline numbers <= ${LIMITS.headlineNumbers}`, value: m.headlineNumbers, met: m.headlineNumbers <= LIMITS.headlineNumbers },
    { limit: `sentences with > ${LIMITS.sentenceNumbers} numbers = 0`, value: m.longSentences, met: m.longSentences === 0 },
    { limit: `navigation layers <= ${LIMITS.navLayers}`, value: m.navLayers, met: m.navLayers <= LIMITS.navLayers }
  ];
  if (viewport === 'phone') rows.push({ limit: 'phone horizontal scroll = 0', value: m.hScrollBlocks, met: m.hScrollBlocks <= LIMITS.phoneHScroll });
  return rows;
}

/**
 * Same sentence (>= DUPLICATE_MIN_CHARS, whitespace collapsed) on two different routes. `states`: [{ key, route, segments }].
 * Only text inside a route's page root is collected, so the shell's chrome (top bar, sidebar, hub tabs, footer, AI panel)
 * is outside by structure; inside the root the page head, view tabs, navigation rows and the data-source fold are skipped.
 */
export function crossRouteDuplicates(states) {
  const by = new Map();
  for (const st of states) for (const raw of st.segments) {
    const text = raw.replace(/\s+/g, ' ').trim();
    if (text.length < DUPLICATE_MIN_CHARS) continue;
    if (!by.has(text)) by.set(text, new Map());
    const routes = by.get(text);
    if (!routes.has(st.route)) routes.set(st.route, new Set());
    routes.get(st.route).add(st.key);
  }
  const pairs = [];
  for (const [text, routes] of by) {
    if (routes.size < 2) continue;
    pairs.push({ text, routes: [...routes.keys()].sort(), states: [...routes.values()].flatMap((s) => [...s]).sort() });
  }
  return pairs.sort((a, b) => b.routes.length - a.routes.length || b.text.length - a.text.length);
}

/**
 * True when `el` sits inside a closed <details> (its own summary excepted): a fold's body is not on the face, whatever
 * boxes the browser keeps for it. Pure over { tagName, open, parentElement }; the check installs it in the page as
 * window.__ssFoldedOut (an init script, so the page's CSP does not apply), where collectStructure reads it.
 */
export function foldedOut(el) {
  let child = null;
  for (let node = el; node; child = node, node = node.parentElement) {
    if (node !== el && node.tagName === 'DETAILS' && !node.open && !(child && child.tagName === 'SUMMARY' && child.parentElement === node)) return true;
  }
  return false;
}

/**
 * True when a line of text reads as an empty state ("없습니다", "아직 … 않", "불러오는 중"): short, carries an empty word, sits
 * outside a table cell (a cell's "자료 없음" is that row's value) and carries no figure other than dates (a line with a figure,
 * "가이던스 8.1억 달러, 시장 예상과 비교 자료 없음" or a legend "0 = 관계 없음", is a reading naming one missing input, not a
 * block without content). Pure; the check installs it in the page as window.__ssEmptyText, where collectStructure reads it.
 */
export function emptyStateText(text, inCell = false) {
  const line = String(text || '').replace(/\s+/g, ' ').trim();
  if (!line || line.length > 80 || inCell) return false;
  if (!/(없습니다|없어요|없음|비어 있|아직 .{0,20}(않|없)|불러오는 중|대기 중|준비 중|확인 중)/.test(line)) return false;
  return !/\d/.test(line.replace(/\d{1,2}\/\d{1,2}|\d{1,2}:\d{2}|\d+\s?(년|월|일|분기|시)(?![가-힣])/g, ''));
}

/**
 * Runs in the page (serialized by page.evaluate). The face words of DESIGN §6.2 for one view: its head sentences (the
 * rendered `[data-headline]` elements outside folds) and, per term of src/domain/content/face-terms.js FACE_TERMS, the
 * face occurrences (folded text, the view tabs, navigation and the data-source fold are not face) with whether each is
 * glossed: inside a term mark (.aio-term), followed by a parenthetical gloss, or itself the parenthesis after a plain name.
 * Returns { heads: [text], terms: { id: { count, glossed, first } } }.
 */
export function collectFaceWords({ rootSelectors = null, terms = [] }) {
  const roots = rootSelectors ? rootSelectors.map((s) => document.querySelector(s)).filter(Boolean) : [document.querySelector('.page.active')].filter(Boolean);
  const SKIP = '.page-views, nav, details.page-sources, script, style, template, noscript, svg, [aria-hidden="true"], .sr-only, .aio-term-pop';
  const folded = window.__ssFoldedOut || (() => false);
  const shown = (el) => !folded(el) && !el.closest(SKIP) && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
  const heads = [];
  for (const r of roots) for (const el of [r, ...r.querySelectorAll('[data-headline]')]) if (el.matches('[data-headline]') && shown(el)) { const t = (el.innerText || '').replace(/\s+/g, ' ').trim(); if (t) heads.push(t); }
  const nodes = [];
  for (const r of roots) {
    const walker = document.createTreeWalker(r, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n.nodeValue.trim() && n.parentElement && shown(n.parentElement)) nodes.push(n);
  }
  // The text after a node up to 24 characters, across inline siblings ("cRPO" + "(1년 안 …)" split by a mark).
  const after = (i, end) => (nodes[i].nodeValue.slice(end) + (nodes[i + 1]?.nodeValue || '')).replace(/^\s+/, '').slice(0, 24);
  const before = (i, start) => ((nodes[i - 1]?.nodeValue || '') + nodes[i].nodeValue.slice(0, start)).replace(/\s+$/, '').slice(-2);
  // Inside a parenthesis the term is itself the gloss of the plain words before it ("단기 자금 금리 차(SOFR − IORB)").
  const inParen = (i, start) => { const text = nodes[i].nodeValue.slice(0, start); return text.lastIndexOf('(') > text.lastIndexOf(')'); };
  // Link and button text is a title that leads elsewhere (a news headline, a library entry), not a sentence of the view.
  const titled = (node) => !!node.parentElement.closest('a, button');
  const out = {};
  for (const term of terms) {
    const re = new RegExp(term.pattern, 'g');
    let count = 0; let glossed = 0; let first = null;
    nodes.forEach((n, i) => {
      if (titled(n)) return;
      re.lastIndex = 0;
      let m;
      while ((m = re.exec(n.nodeValue))) {
        count += 1;
        const marked = !!n.parentElement.closest('.aio-term');
        const paren = /^[(（]/.test(after(i, m.index + m[0].length)) || /[(（]$/.test(before(i, m.index)) || inParen(i, m.index);
        if (marked || paren) glossed += 1;
        if (!first) first = { text: n.nodeValue.slice(Math.max(0, m.index - 30), m.index + 40).replace(/\s+/g, ' '), glossed: marked || paren };
        if (!m[0]) re.lastIndex += 1;
      }
    });
    if (count) out[term.id] = { count, glossed, first };
  }
  return { heads, terms: out };
}

/** A head is a rule sentence: it ends as a sentence ("…다." / "…요." / "…니다") and says something (15+ characters). */
// A closing parenthetical after the predicate is part of the sentence ("…입니다(조건 4개 중 3개).").
export const headSentence = (text) => String(text || '').replace(/\s+/g, ' ').trim().length >= 15 && /(다|요|니다)(\([^)]*\))?[.!?]?(\s|$)/.test(String(text || ''));


/**
 * Judges one view's face words: [{ rule, detail }] for (a) a term on the face with no gloss anywhere on the view,
 * (b) a view with no head sentence or more than one, (c) a head that is not a rule sentence (run with the AI reading
 * emptied, so the sentence is the rule's).
 */
export function faceWordFailures(face) {
  const out = [];
  if (!face) return [{ rule: 'b-head', detail: 'not measured' }];
  if (face.heads.length !== 1) out.push({ rule: 'b-head', detail: `${face.heads.length} head sentences${face.heads.length ? `: ${face.heads.map((h) => h.slice(0, 50)).join(' | ')}` : ''}` });
  if (!face.heads.length) out.push({ rule: 'c-rule-head', detail: 'no head carries a rule sentence while the AI reading is empty' });
  else if (!headSentence(face.heads[0])) out.push({ rule: 'c-rule-head', detail: `head is not a sentence: ${face.heads[0].slice(0, 80)}` });
  // (d) the head-rank element holds one sentence; what follows it is the lede (src/ui/behaviors/head-rank.js).
  for (const head of face.heads) if (sentencesOf(head).length > 1) out.push({ rule: 'd-one-sentence', detail: `head holds ${sentencesOf(head).length} sentences: ${head.slice(0, 120)}` });
  // (e) the head is a conclusion short enough to read at a glance; the reason and its numbers are the lede's.
  // It measures the first sentence, so a two-sentence head is (d)'s failure alone.
  for (const head of face.heads) {
    const first = sentencesOf(head)[0] || head;
    if (headLength(first) > HEAD_MAX_CHARS) out.push({ rule: 'e-head-length', detail: `head runs ${headLength(first)} > ${HEAD_MAX_CHARS} characters: ${head.slice(0, 120)}` });
  }
  for (const [id, t] of Object.entries(face.terms || {})) if (!t.glossed) out.push({ rule: 'a-term', detail: `${id} ×${t.count} unglossed, first: ${t.first?.text}` });
  return out;
}

/**
 * Runs in the page (serialized by page.evaluate). Measures the route root (`.page.active`) or the given roots instead.
 * Returns { vw, vh, pageHeight, docOverflowX, blocks, units, headline, headings, nav, badFolds }.
 */
export function collectStructure({ rootSelectors = null, allowedFoldKinds = [], allowedFoldNames = [], routeIds = [] }) {
  const vw = innerWidth;
  const vh = innerHeight;
  const roots = rootSelectors ? rootSelectors.map((s) => document.querySelector(s)).filter(Boolean) : [document.querySelector('.page.active')].filter(Boolean);
  const CHROME = '.page-head, .page-views, nav, details.page-sources, script, style, template, noscript';
  const isChrome = (el) => el.matches(CHROME);
  // Folded content is never face content: Chromium may still give it boxes (content-visibility based <details> folding),
  // so the closed-fold test (foldedOut, installed by the check) comes before any layout test.
  const folded = window.__ssFoldedOut || (() => false);
  const rendered = (el) => {
    if (folded(el)) return false;
    if (typeof el.checkVisibility === 'function' && !el.checkVisibility({ contentVisibilityAuto: true, checkVisibilityCSS: true })) return false;
    if (!el.getClientRects().length) return false;
    const r = el.getBoundingClientRect();
    if (r.width <= 1 && r.height <= 1) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) > 0.05;
  };
  const kids = (el) => [...el.children].filter((c) => !isChrome(c) && rendered(c));
  const ownText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  const BOXES = /^(SECTION|ARTICLE|DIV|DETAILS|ASIDE|FIGURE|UL|OL|TABLE|FORM|P)$/;
  const classWords = (el) => String(el.className || '').split(/[\s_-]+/).filter(Boolean);
  const HEAD_WORDS = new Set(['head', 'title', 'kicker']);
  const headOnly = (el) => /^H[1-4]$/.test(el.tagName) || (classWords(el).some((w) => HEAD_WORDS.has(w)) && el.getBoundingClientRect().height < 80 && (el.innerText || '').trim().length < 60);
  // An allowed fold is never a box: not a block inside an opened wrapper, and not a reason to open a card (round 14-4;
  // only the root's folds were skipped before).
  const boxKids = (el) => kids(el).filter((c) => BOXES.test(c.tagName) && !headOnly(c) && !allowedFold(c) && c.getBoundingClientRect().height >= 40);
  const allowedFold = (el) => el.tagName === 'DETAILS' && (allowedFoldKinds.includes(el.dataset.foldKind) || allowedFoldNames.some((n) => (el.querySelector(':scope > summary')?.innerText || '').trim().startsWith(n)));
  // Top-level blocks: the rendered children of the root (chrome, heading-only rows and the allowed method/raw-table/source
  // folds are not blocks). A child is opened into its box children when it is a pure wrapper (no text of its own, no
  // heading child, two or more box children) or when it is taller than 1.5 viewports with three or more box children
  // (one card holding a whole screen); to depth 3.
  const blocks = [];
  // A head's lede (head-rank.js: the head's sentences after the first) is the head's own block, never a block of its own.
  const ledeHead = (el) => (el.matches('[data-head-lede]') && el.previousElementSibling?.matches('[data-headline]') ? el.previousElementSibling : null);
  const take = (el, depth) => {
    if (depth > 0 && ledeHead(el)) return;
    const k = kids(el).filter((c) => !headOnly(c) && !allowedFold(c));
    if (depth === 0) { k.forEach((c) => take(c, 1)); return; }
    const boxes = boxKids(el);
    const pureWrapper = el.tagName !== 'DETAILS' && !ownText(el) && boxes.length >= 2 && !kids(el).some((c) => /^H[1-4]$/.test(c.tagName));
    const tallCard = el.tagName !== 'DETAILS' && el.getBoundingClientRect().height > vh * 1.5 && boxes.length >= 3;
    if (depth < 3 && (pureWrapper || tallCard)) { boxes.forEach((c) => take(c, depth + 1)); return; }
    blocks.push(el);
  };
  roots.forEach((r) => take(r, 0));
  const blockOf = (el) => {
    const lede = el.closest?.('[data-head-lede]');
    const at = (lede && ledeHead(lede)) || el;
    return blocks.findIndex((b) => b === at || b.contains(at));
  };

  // Text units: each rendered non-inline element's own inline text (inline children folded in, svg/canvas skipped).
  const INLINE = /^(inline|inline-block|inline-flex|inline-grid|contents)$/;
  const inlineText = (el) => {
    let t = '';
    for (const n of el.childNodes) {
      if (n.nodeType === 3) t += n.textContent;
      else if (n.nodeType === 1) {
        if (/^(SVG|CANVAS|svg)$/.test(n.tagName) || n.closest('svg') || isChrome(n) || !rendered(n)) continue;
        if (INLINE.test(getComputedStyle(n).display)) t += inlineText(n);
        else t += ' ';
      }
    }
    return t;
  };
  const units = [];
  const headings = [];
  let headline = null;
  const mainScroller = document.getElementById('main-content');
  const scrolledFor = (el) => (mainScroller?.contains(el) ? mainScroller.scrollTop : 0) + (window.scrollY || 0);
  const walk = (el) => {
    if (isChrome(el) || el.closest('svg') || !rendered(el)) return;
    if (!INLINE.test(getComputedStyle(el).display)) {
      const text = inlineText(el).replace(/\s+/g, ' ').trim();
      if (text) {
        const r = el.getBoundingClientRect();
        // The kind of an opened fold the text sits in (method, sources, raw-table; 'details' for an untyped fold).
        const fold = el.closest('details');
        const named = fold && !fold.dataset.foldKind ? allowedFoldNames.findIndex((n) => (fold.querySelector(':scope > summary')?.innerText || '').trim().startsWith(n)) : -1;
        // The fold is the first screen at scroll 0, whatever the page's scroll is when the read runs: a route's remembered
        // position restored after a hash change (scroll-memory.js) put portfolio-seeded at 417px in some runs and every
        // unit "above" (583 → 705).
        units.push({ text, above: r.top + scrolledFor(el) < vh, block: blockOf(el), tag: el.tagName.toLowerCase(), fold: fold ? (fold.dataset.foldKind || allowedFoldKinds[named] || 'details') : null });
        if (headline == null && el.matches('[data-headline]')) headline = el.innerText.replace(/\s+/g, ' ').trim();
      }
    }
    if (el.matches('h1,h2,h3,h4,summary,[class*="title"],[class*="head"],[class*="kicker"],[class*="label"]')) { const t = (el.innerText || '').replace(/\s+/g, ' ').trim(); if (t && t.length <= 40) headings.push(t); }
    for (const c of el.children) walk(c);
  };
  roots.forEach((r) => { for (const c of r.children) walk(c); });
  // A head inside the page head (chrome, e.g. 매크로's #macro-board-basis) is still the view's head, and the lede the
  // head-rank split put after it (src/ui/behaviors/head-rank.js) is its rest: both are the first screen's head text.
  let chromeHead = '';
  for (const r of roots) {
    const head = [r, ...r.querySelectorAll('[data-headline]')].find((el) => el.matches('[data-headline]') && rendered(el));
    if (!head) continue;
    if (headline == null) headline = head.innerText.replace(/\s+/g, ' ').trim();
    if (head.closest(CHROME)) {
      const lede = head.nextElementSibling?.matches('[data-head-lede]') && rendered(head.nextElementSibling) ? head.nextElementSibling : null;
      chromeHead = `${head.innerText} ${lede ? lede.innerText : ''}`.replace(/\s+/g, ' ').trim();
    }
    break;
  }

  // Links, empty states, sideways scroll per block.
  // "아직 없지만, …" is a reading that goes on (a signal not seen yet, then what to watch), not an empty state.
  const EMPTY = /(없습니다|없어요|없음|비어 있|아직 .{0,20}(않|없)(?!지만)|불러오는 중|대기 중|준비 중|확인 중)/;
  const emptyText = window.__ssEmptyText || ((t) => !!t && t.length <= 80 && EMPTY.test(t));
  // A button navigates when a word of its action name says so (showPage, openTicker, _aioOpenThemeDetail, goToRoute).
  const NAV_WORDS = new Set(['show', 'open', 'go', 'nav', 'navigate', 'ticker', 'route', 'theme', 'page', 'jump', 'link']);
  const navAction = (name) => String(name || '').replace(/([a-z])([A-Z])/g, '$1 $2').toLowerCase().split(/[^a-z]+/).some((w) => NAV_WORDS.has(w));
  const ROUTES = new Set(routeIds);
  const blockInfo = blocks.map((b) => {
    const page = roots.find((r) => r.contains(b)) || roots[0];
    const outgoing = [...b.querySelectorAll('a[href], [data-route], [data-sym], [data-symbol], [data-ticker], [data-open-route], button[data-action], [role=link]')].filter((el) => {
      if (!rendered(el) && !el.closest('details:not([open])')) return false;
      if (el.matches('a[href]')) { const h = el.getAttribute('href') || ''; if (!h || h === '#') return false; if (/^#[\w-]+$/.test(h) && page.querySelector(h) && !ROUTES.has(h.slice(1))) return false; return true; }
      if (el.matches('button[data-action]')) return navAction(el.dataset.action);
      return true;
    }).length;
    const empties = [b, ...b.querySelectorAll('*')].filter((el) => rendered(el) && (classWords(el).includes('empty') || emptyText(inlineText(el).replace(/\s+/g, ' ').trim(), !!el.closest('td, th'))));
    const actions = b.querySelectorAll('a[href], button, [role=button], [role=link]').length;
    const hscroll = [b, ...b.querySelectorAll('*')].some((el) => { if (!rendered(el)) return false; const ox = getComputedStyle(el).overflowX; return (ox === 'auto' || ox === 'scroll') && el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 4; });
    const cls = String(b.className || '').trim().split(/\s+/).filter(Boolean).slice(0, 2).join('.');
    return { sel: b.tagName.toLowerCase() + (b.id ? `#${b.id}` : '') + (cls ? `.${cls}` : ''), links: outgoing, emptyNoAction: empties.length > 0 && actions === 0, hscroll };
  });

  // Navigation layers: hub tabs, view tabs (the page's view row or a tablist in its head), anchor rows (the section index
  // and any row of three or more links to ids inside the page).
  const tabsShown = (el) => el && rendered(el) && [...el.querySelectorAll('[role=tab], [data-view], button, a')].filter(rendered).length >= 2;
  const page = roots[0];
  const hub = tabsShown(document.getElementById('aio-hub-tabs')) ? 1 : 0;
  const views = page && (tabsShown(page.querySelector(':scope > .page-views')) || [...page.querySelectorAll('.page-head [role=tablist]')].some(tabsShown)) ? 1 : 0;
  let anchors = 0;
  const anchorRows = new Set();
  if (page) {
    for (const nav of page.querySelectorAll('nav.section-index')) if (rendered(nav)) anchorRows.add(nav);
    for (const a of page.querySelectorAll('a[href^="#"]')) {
      const h = a.getAttribute('href');
      if (!/^#[\w-]+$/.test(h) || !rendered(a)) continue;
      let target = null; try { target = page.querySelector(h); } catch (_) { /* not an id */ }
      if (!target) continue;
      const row = a.parentElement?.closest('nav, ul, ol, div, p') || a.parentElement;
      if (row && [...row.querySelectorAll('a[href^="#"]')].filter((x) => rendered(x)).length >= 3 && ![...anchorRows].some((r) => r.contains(row))) anchorRows.add(row);
    }
    anchors = anchorRows.size;
  }

  // Folds on the face whose kind is not one of the allowed (raw table, method, sources).
  const badFolds = [];
  for (const r of roots) for (const d of r.querySelectorAll('details')) {
    if (d.matches('.page-sources') || !rendered(d)) continue;
    const summary = (d.querySelector(':scope > summary')?.innerText || '').replace(/\s+/g, ' ').trim();
    if (allowedFoldKinds.includes(d.dataset.foldKind) || allowedFoldNames.some((n) => summary.startsWith(n))) continue;
    badFolds.push(`${d.dataset.foldKind || '-'} | ${summary.slice(0, 60) || '(no summary)'}`);
  }

  const main = document.getElementById('main-content');
  const pageHeight = rootSelectors ? Math.max(...roots.map((r) => r.scrollHeight), 0) : (main ? main.scrollHeight + main.getBoundingClientRect().top : document.documentElement.scrollHeight);
  const docOverflowX = Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - vw;
  return { vw, vh, pageHeight, docOverflowX, blocks: blockInfo, units, headline, chromeHead, headings, nav: { hub, views, anchors }, badFolds };
}
