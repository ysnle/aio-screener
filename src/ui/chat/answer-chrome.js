// The app-drawn parts around an AI answer, so an answer reads as a screen: the 읽기 줄 on top (what the app read — the
// subjects, the period, the answer's shape), 화면 연결 under it (the screens that show the same facts, through the route
// hashes the router reads), 이어서 물을 것 (three follow-ups from the shape, sent as questions without a model call) and
// the glossary marks of the terms the screens mark (the same span the document-level term handlers open, first use only).
// Everything here is deterministic: the shape registry (src/domain/ai/answer-shapes.js) and the question frame decide it.
import { followUpQuestions, readingLine, screenLinks } from '../../domain/ai/answer-shapes.js';
import { marketInstrument } from '../../domain/instruments/market-instruments.js';
import { krThemeLabel } from '../../domain/themes/kr-themes.js';
import { TERM_MARKS } from '../components/term-marks.js';

const key = (text) => String(text || '').toLowerCase().replace(/\s+/g, '');

/** The theme a sector question names, by the 테마 screen's names (US themes first, then the Korean groups); null when none. */
export function questionTheme(root, query) {
  const text = key(query);
  if (!text) return null;
  const korea = /한국|국내|코스피|코스닥/.test(String(query || ''));
  const us = (Array.isArray(root?.THEME_MAP) ? root.THEME_MAP : []).map((theme) => ({ id: String(theme?.id || ''), label: String(theme?.nameKr || theme?.id || ''), market: 'US' }));
  const kr = Object.keys(root?.KR_THEME_MAP || {}).map((id) => ({ id, label: krThemeLabel(id) || id, market: 'KR' }));
  const names = (theme) => [theme.label, ...theme.label.split(/[/·]/)].map(key).filter((name) => name.length >= 2);
  for (const list of korea ? [kr, us] : [us, kr]) {
    const hit = list.find((theme) => theme.id && names(theme).some((name) => text.includes(name)));
    if (hit) return hit;
  }
  return null;
}

/**
 * The chrome's content for one answer.
 * @param {object} root the page root (symbol names, theme maps)
 * @param {{ frame: object|null, query?: string, label?: (symbol: string) => string }} input `frame`: the turn's question frame
 * @returns {{ shape: string|null, reading: string, links: Array<{label:string, hash:string}>, followUps: string[] }}
 */
export function answerChromeModel(root, { frame = null, query = '', label = (symbol) => symbol } = {}) {
  if (!frame?.shape) return { shape: null, reading: '', links: [], followUps: [] };
  const symbols = frame.subjects?.length ? frame.subjects : frame.carried || [];
  const subjects = symbols.map((symbol) => {
    const instrument = marketInstrument(symbol);
    return { symbol, name: instrument ? instrument.label : (label(symbol) || symbol), company: !instrument, instrument: instrument || null };
  });
  const theme = frame.sector ? questionTheme(root, query) : null;
  const read = { subjects, theme, span: frame.span || null, marketWide: !!frame.marketWide };
  return { shape: frame.shape, reading: readingLine(frame.shape, read), links: screenLinks(frame.shape, read), followUps: followUpQuestions(frame.shape, { name: subjects[0]?.name || '' }) };
}

/** The live quote's moment a tool result printed ("12/1 21:05 KST 관측"), for the 기준 줄; '' when no quote line was read. */
export function quoteMomentOf(referenceText) {
  const match = /지금 시세[^\n]*?\((\d{1,2}\/\d{1,2} \d{2}:\d{2}) KST 관측/.exec(String(referenceText || ''));
  return match ? match[1] : '';
}

/** Draws the 읽기 줄 at the top of `parent` and 화면 연결 before `before`; returns the nodes added. */
export function renderAnswerChrome(doc, { parent, before = null, model } = {}) {
  if (!doc || !parent || !model) return [];
  const added = [];
  if (model.reading) {
    const line = doc.createElement('p');
    line.className = 'ai-answer-read';
    const head = doc.createElement('span');
    head.className = 'ai-answer-read__label';
    head.textContent = '질문 읽기';
    line.append(head, doc.createTextNode(` ${model.reading}`));
    parent.insertBefore(line, parent.firstChild);
    added.push(line);
  }
  if (model.links?.length) {
    const nav = doc.createElement('nav');
    nav.className = 'ai-answer-links';
    nav.setAttribute('aria-label', '이 답의 사실을 보여 주는 화면');
    const head = doc.createElement('span');
    head.className = 'ai-answer-links__head';
    head.textContent = '화면에서 보기';
    nav.append(head);
    for (const link of model.links) {
      const anchor = doc.createElement('a');
      anchor.className = 'ai-answer-link';
      anchor.href = link.hash;
      anchor.textContent = link.label;
      nav.append(anchor);
    }
    parent.insertBefore(nav, before && before.parentNode === parent ? before : null);
    added.push(nav);
  }
  return added;
}

/**
 * 이어서 물을 것: the model's own follow-ups first (the answer plan's followUps, asked to continue this answer's levels,
 * dates and opposite case), each kept only when it reads as one short question, then the shape's templates up to three.
 */
export function mergeFollowUps(modelFollowUps, shapeFollowUps, limit = 3) {
  const out = [];
  const seen = new Set();
  const take = (text) => {
    const value = String(text ?? '').trim();
    const k = key(value).replace(/[?？.]$/, '');
    if (out.length >= limit || !k || seen.has(k) || value.length < 4 || value.length > 80 || /\n|https?:\/\/|\p{Extended_Pictographic}/u.test(value)) return;
    seen.add(k);
    out.push(value);
  };
  for (const text of Array.isArray(modelFollowUps) ? modelFollowUps : []) take(text);
  for (const text of Array.isArray(shapeFollowUps) ? shapeFollowUps : []) take(text);
  return out;
}

/** The follow-up chips' HTML for the panel's chip row (the same buttons and action the row already uses). */
export function followUpChipsHtml(followUps, escape) {
  return (Array.isArray(followUps) ? followUps : []).map((text) => `<button type="button" class="ai-chip" data-action="aiChipClick" data-pass-el="1">${escape(text)}</button>`).join('');
}

/**
 * With an answer shape, 이어서 물을 것 is the model's follow-ups then the shape's (mergeFollowUps), written into the
 * panel's chip row. Returns true when it painted the row, so the panel skips its older chip readers.
 */
export function paintShapeFollowUps(doc, { model, modelFollowUps, escape } = {}) {
  const chips = model?.followUps?.length ? mergeFollowUps(modelFollowUps, model.followUps) : [];
  if (!chips.length) return false;
  const row = doc?.getElementById?.('ai-panel-chips');
  if (row) row.innerHTML = followUpChipsHtml(chips, escape);
  return true;
}

/**
 * The app-drawn parts around one answer: the 읽기 줄 on top and 화면 연결 above the source line (renderAnswerChrome),
 * then the glossary marks of the screens' terms in the answer text. Either failing leaves the answer as it is.
 */
export function attachAnswerChrome(doc, { parent, before = null, model, glossary = null } = {}) {
  try { renderAnswerChrome(doc, { parent, before, model }); } catch { /* the answer stands without them */ }
  try { const bubble = parent?.querySelector('.ai-bubble'); if (bubble) markAnswerTerms(bubble, glossary, doc); } catch { /* text stays unmarked */ }
}

// Inside the answer, never a heading, a table cell, a link, code, a button or an existing mark.
const SKIP = 'a, code, pre, button, th, td, h1, h2, h3, h4, h5, h6, .aio-term, .ai-answer-read, .ai-answer-links';
const patternFor = (text) => new RegExp(/^[A-Za-z]/.test(text) ? `(?<![A-Za-z])${text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![A-Za-z])` : text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

/**
 * The first use of each term the screens mark (term-marks.js TERM_MARKS) in the answer `bubble` becomes the same mark
 * (role=button span, data-glossary-term), so the document's term handlers open its meaning. Returns how many were marked.
 * `glossary`: the loaded GLOSSARY (a term without an entry is skipped); before it loads the fixed list is trusted, as on screens.
 */
export function markAnswerTerms(bubble, glossary = null, doc = bubble?.ownerDocument) {
  if (!bubble || !doc || typeof doc.createTreeWalker !== 'function') return 0;
  const entries = Array.isArray(glossary) ? new Set(glossary.map((entry) => entry?.term)) : null;
  const pending = TERM_MARKS.filter(([, term]) => !entries || entries.has(term));
  const nodes = [];
  const walker = doc.createTreeWalker(bubble, 4 /* NodeFilter.SHOW_TEXT */);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) if (node.parentElement && !node.parentElement.closest(SKIP)) nodes.push(node);
  const done = new Set();
  let added = 0;
  for (const [text, term] of pending) {
    if (done.has(term)) continue;
    const pattern = patternFor(text);
    const index = nodes.findIndex((node) => pattern.test(node.nodeValue));
    if (index < 0) continue;
    const node = nodes[index];
    const at = node.nodeValue.search(pattern);
    const target = node.splitText(at);
    const after = target.splitText(text.length);
    nodes.splice(index, 1, node, after);
    const mark = doc.createElement('span');
    mark.setAttribute('role', 'button');
    mark.tabIndex = 0;
    mark.className = 'aio-term';
    mark.dataset.term = text;
    mark.dataset.glossaryTerm = term;
    mark.setAttribute('aria-haspopup', 'dialog');
    mark.setAttribute('aria-expanded', 'false');
    mark.textContent = target.nodeValue;
    target.replaceWith(mark);
    done.add(term);
    added += 1;
  }
  return added;
}
