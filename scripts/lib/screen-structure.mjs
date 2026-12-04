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
  for (const u of face) for (const seg of segmentsOf(u.text)) {
    if (!seg.sentence) continue;
    const n = countNumbers(seg.text);
    sentences.push(seg.text);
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
  return { metrics: m, detail: { headline, long, badFolds: raw.badFolds, nav: raw.nav, blocks: raw.blocks.map((b) => `${b.sel}${b.links ? '' : ' [no link]'}${b.hscroll ? ' [h-scroll]' : ''}${b.emptyNoAction ? ' [empty, no action]' : ''}`), nameHits }, segments: face.flatMap((u) => segmentsOf(u.text).map((s) => s.text)) };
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
  const take = (el, depth) => {
    const k = kids(el).filter((c) => !headOnly(c) && !allowedFold(c));
    if (depth === 0) { k.forEach((c) => take(c, 1)); return; }
    const boxes = boxKids(el);
    const pureWrapper = el.tagName !== 'DETAILS' && !ownText(el) && boxes.length >= 2 && !kids(el).some((c) => /^H[1-4]$/.test(c.tagName));
    const tallCard = el.tagName !== 'DETAILS' && el.getBoundingClientRect().height > vh * 1.5 && boxes.length >= 3;
    if (depth < 3 && (pureWrapper || tallCard)) { boxes.forEach((c) => take(c, depth + 1)); return; }
    blocks.push(el);
  };
  roots.forEach((r) => take(r, 0));
  const blockOf = (el) => blocks.findIndex((b) => b === el || b.contains(el));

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
  const walk = (el) => {
    if (isChrome(el) || el.closest('svg') || !rendered(el)) return;
    if (!INLINE.test(getComputedStyle(el).display)) {
      const text = inlineText(el).replace(/\s+/g, ' ').trim();
      if (text) {
        const r = el.getBoundingClientRect();
        units.push({ text, above: r.top < vh, block: blockOf(el), tag: el.tagName.toLowerCase() });
        if (headline == null && el.matches('[data-headline]')) headline = el.innerText.replace(/\s+/g, ' ').trim();
      }
    }
    if (el.matches('h1,h2,h3,h4,summary,[class*="title"],[class*="head"],[class*="kicker"],[class*="label"]')) { const t = (el.innerText || '').replace(/\s+/g, ' ').trim(); if (t && t.length <= 40) headings.push(t); }
    for (const c of el.children) walk(c);
  };
  roots.forEach((r) => { for (const c of r.children) walk(c); });

  // Links, empty states, sideways scroll per block.
  const EMPTY = /(없습니다|없어요|없음|비어 있|아직 .{0,20}(않|없)|불러오는 중|대기 중|준비 중|확인 중)/;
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
  return { vw, vh, pageHeight, docOverflowX, blocks: blockInfo, units, headline, headings, nav: { hub, views, anchors }, badFolds };
}
