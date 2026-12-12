// the face of an indicator screen and its only kinds of fold. The face
// is never folded — each indicator is one row: its title, a state chip (a word, so the state is not told by colour alone),
// the headline value with the distance to the next state, and at most ROW_LINES_MAX short lines under it (why it holds its
// state, what would change it). What may fold is the raw table behind the rows, the method, the data sources and, under an
// AI reading, the evidence list it was checked against (its clues, the documents and what it could not confirm — the
// reading's verdict and paragraphs stay on the face), each marked with data-fold-kind so scripts/ci-fold-kind-check.mjs
// can tell a permitted fold from a hidden section.
// Styles: src/ui/styles/regime-quality.css (.ind-row, .ind-fold, .ind-raw).
import { el } from './dom.js';
import { fillOnOpen } from './lazy-fold.js';

export const FOLD_KINDS = Object.freeze({ 'raw-table': '원자료 표', method: '계산 방법', sources: '데이터 출처', evidence: '근거와 확인하지 못한 것' });
export const ROW_LINES_MAX = 2;

// The face value as tokens that never break inside: a pair (label and value, the value's unit and date) is one unit; a label
// longer than PAIR_LABEL_MAX characters keeps only its last word with the value, so a line breaks between pairs or inside a
// long name, never between a figure and its unit, its date or a short name (12/11: 'WTI / 81.91달러'). The
// tokens' text is the value's text unchanged. A part without a figure is plain text, and a value longer than PAIR_VALUE_MAX
// keeps only its first word (the figure with its unit) in the token, so no token is wider than a phone column.
const PAIR_LABEL_MAX = 10;
const PAIR_VALUE_MAX = 16;
export function faceValueNodes(doc, parts) {
  return parts.flatMap(({ label = '', value = '' }, i) => {
    const sep = i ? [doc.createTextNode(', ')] : [];
    if (!value) return [...sep, doc.createTextNode(label)];
    const words = label ? label.split(' ') : [];
    const head = label.length > PAIR_LABEL_MAX && words.length > 1 ? `${words.slice(0, -1).join(' ')} ` : '';
    const space = value.length > PAIR_VALUE_MAX ? value.indexOf(' ') : -1;
    const [figure, tail] = space > 0 ? [value.slice(0, space), value.slice(space)] : [value, ''];
    const unit = el(doc, 'span', [head ? words.at(-1) : label, figure].filter(Boolean).join(' '), 'ind-row__fig');
    return [...sep, ...(head ? [doc.createTextNode(head)] : []), unit, ...(tail ? [doc.createTextNode(tail)] : [])];
  });
}

// A figure word: a number with its unit glued on ("3.65%p", "+4.7만", "81.91달러", "7,046.57"); "10년물", "3개월" and
// "20거래일" are names, not figures.
const FIGURE_HEAD = /^[+\-−]?\$?\d[\d,.]*/;
const FIGURE_UNITS = Object.freeze(['%p', '%', 'bp', '만', '억', '조', '달러', '원', '배', '명']);
const isFigureWord = (word) => {
  const head = word.match(FIGURE_HEAD)?.[0];
  if (!head) return false;
  let rest = word.slice(head.length).replace(/[,)]+$/, '');
  while (rest) { const unit = FIGURE_UNITS.find((u) => rest.startsWith(u)); if (!unit) return false; rest = rest.slice(unit.length); }
  return true;
};
/**
 * A face value written as one string ("VIX 17.2, VIX / 3개월 0.91") as the pairs faceValueNodes takes: split at the ', '
 * outside parentheses, each part's label the words before its first figure word. A part without one is all label.
 */
export function valueParts(text) {
  const parts = [];
  let depth = 0, cur = '';
  const source = String(text || '');
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    if (!depth && ch === ',' && source[i + 1] === ' ') { parts.push(cur); cur = ''; i += 1; continue; }
    cur += ch;
  }
  parts.push(cur);
  return parts.filter((part) => part !== '').map((part) => {
    const words = part.split(' ');
    const at = words.findIndex(isFigureWord);
    return at < 0 ? { label: part, value: '' } : { label: words.slice(0, at).join(' '), value: words.slice(at).join(' ') };
  });
}

/** The line of dated marks under a row's value (an off-close basis, a change chip): made on first use, one per row. */
export function rowMarks(doc, card) {
  let marks = card.querySelector(':scope > .ind-row__body > .ind-row__marks');
  if (!marks) { marks = el(doc, 'p', null, 'ind-row__marks'); card.querySelector(':scope > .ind-row__body')?.append(marks); }
  return marks;
}

/**
 * One indicator row. `value` is the face value: a string, or `parts` ([{ label, value }]); either way it is drawn as
 * faceValueNodes tokens, so no row breaks a figure from its unit or name. `marks` are nodes for the row's marks line
 * (rowMarks) — chips never go in the head, which holds the title and state only. `lines` is [[kind, text], …] (kind names
 * the line, e.g. 'reason' or 'flip'); empty lines drop out and only the first ROW_LINES_MAX are drawn. The caller adds its
 * own class and dataset (the 시장 상태 board marks data-axis).
 */
export function indicatorRow(doc, { title = '', stateLabel = '', tone = 'neutral', value = '', parts = null, distance = '', distanceTitle = '', lines = [], marks = [], level = 'h3' } = {}) {
  const row = el(doc, 'article', null, 'ind-row');
  const head = el(doc, 'div', null, 'ind-row__head');
  head.append(el(doc, level, title, 'ind-row__title'), el(doc, 'span', stateLabel, `sx-chip sx-chip--sm sx-chip--${tone} ind-row__state`));
  const body = el(doc, 'div', null, 'ind-row__body');
  const figure = el(doc, 'p', null, 'ind-row__value');
  const num = el(doc, 'span', null, 'ind-row__num');
  const tokens = parts?.length ? parts : value ? valueParts(value) : [];
  if (tokens.length) num.append(...faceValueNodes(doc, tokens));
  else num.textContent = '최신 관측 없음';
  figure.append(num);
  if (distance) {
    const dist = el(doc, 'span', distance, 'ind-row__dist');
    if (distanceTitle) dist.title = distanceTitle;
    figure.append(dist);
  }
  body.append(figure);
  for (const [kind, text] of lines.filter(([, text]) => text).slice(0, ROW_LINES_MAX)) body.append(el(doc, 'p', text, `ind-row__line is-${kind}`));
  row.append(head, body);
  const shown = (marks || []).filter(Boolean);
  if (shown.length) { const line = el(doc, 'p', null, 'ind-row__marks'); line.append(...shown); body.append(line); }
  return row;
}

/** Marks a fold another renderer built as one of the permitted kinds; an unknown kind is a programming error. */
export function markFold(fold, kind) {
  if (!FOLD_KINDS[kind]) throw new Error(`fold kind '${kind}' is not one of ${Object.keys(FOLD_KINDS).join(', ')}`);
  if (fold?.dataset) fold.dataset.foldKind = kind;
  return fold;
}

/**
 * A permitted fold: the summary names its kind, then what is inside. `body` is a node list, or a function that returns
 * one — then the body is built the first time the fold opens (lazy-fold.js).
 */
/**
 * The summary of a fold: its kind first ("원자료 표"), then what it holds — so the reader knows what opening it shows.
 * A space between the two keeps the summary's text (its accessible name, and what a fold not styled as .ind-fold shows)
 * "계산 방법 두 묶음…", never glued; inside the .ind-fold flex row a whitespace-only text node does not render.
 */
export function foldSummary(doc, kind, what) {
  if (!FOLD_KINDS[kind]) throw new Error(`fold kind '${kind}' is not one of ${Object.keys(FOLD_KINDS).join(', ')}`);
  const summary = el(doc, 'summary', null, 'ind-fold__summary');
  summary.append(el(doc, 'span', FOLD_KINDS[kind], 'ind-fold__kind'));
  if (what) summary.append(doc.createTextNode(' '), el(doc, 'span', what, 'ind-fold__what'));
  return summary;
}

export function kindFold(doc, kind, what, body = []) {
  const fold = markFold(el(doc, 'details', null, `ind-fold ind-fold--${kind}`), kind);
  const summary = foldSummary(doc, kind, what);
  fold.append(summary);
  if (typeof body === 'function') fillOnOpen(fold, body);
  else fold.append(...[].concat(body).filter(Boolean));
  return fold;
}

/**
 * The folds a reader opened under `host`, for a repaint that builds them again: call before the repaint, then call the
 * returned function once the new nodes are in. A fold is the same one when its summary reads the same.
 */
export function keepOpenFolds(host) {
  const open = new Set([...(host?.querySelectorAll?.('details[open] > summary') || [])].map((summary) => summary.textContent));
  return (painted = host) => {
    if (!open.size) return;
    for (const summary of painted?.querySelectorAll?.('details:not([open]) > summary') || []) if (open.has(summary.textContent)) summary.parentElement.open = true;
  };
}

/** Replaces a fold's body (everything after its summary), keeping the summary and the reader's open state. */
export function setFoldBody(fold, nodes) {
  for (const child of [...(fold?.children || [])]) if (child.tagName?.toLowerCase?.() !== 'summary') child.remove();
  fold?.append(...[].concat(nodes).filter(Boolean));
  return fold;
}

/** A two-column raw table (label, value) for the raw-table fold. */
export function rawTable(doc, rows, caption = '') {
  const table = el(doc, 'table', null, 'ind-raw');
  if (caption) table.append(el(doc, 'caption', caption, 'sr-only'));
  const body = el(doc, 'tbody');
  for (const [label, value] of rows) {
    if (value == null || value === '') continue;
    const tr = el(doc, 'tr');
    const th = el(doc, 'th', label);
    th.setAttribute('scope', 'row');
    tr.append(th, el(doc, 'td', String(value)));
    body.append(tr);
  }
  table.append(body);
  return table;
}
