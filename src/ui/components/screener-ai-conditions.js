// The AI panel is the one place a reader makes screener conditions. An answer that carries a line starting with
// '스크리너 조건:' (the screener context asks the model for it, in the parser's words) — or, when the model wrote none,
// a question that asks for a screen — becomes a card under the answer: the conditions the app read, what it could not
// read and why, how they meet the conditions already on the screener, and the apply buttons. Applying writes
// #scr-custom-conditions (the same JSON the + 조건 panel keeps), sets the market the answer named, opens 스크리너 and
// reports the table's count back on the card — 0 only when the data behind it arrived. The parser loads lazily.
import { conditionLabel, normalizeConditions, parseConditionValue } from '../../domain/screener/custom-conditions.js';

export const ANSWER_CONDITION_LINE = /^\s*(?:[-*•]\s*)?(?:\*\*)?\s*스크리너\s*조건\s*(?:\*\*)?\s*[:：]\s*(?:\*\*)?\s*(.+)$/;
const SCREEN_REQUEST = /(?:종목|주식|스크린|스크리너|조건)[^?\n]{0,40}(?:찾|골라|추려|보여|걸러|뽑)|(?:찾|골라|추려|걸러|뽑)[^?\n]{0,20}(?:종목|주식)/;
const REASONS = { or: "조건은 모두 '그리고'로 묶입니다('또는'은 지원하지 않습니다)", inverted: '반대 방향(예: PER 이상)은 목록에 없는 조건입니다', won: '거래대금은 달러 백만 단위로 적습니다' };
// A label line that tells the reader not to use it, or that sits inside quotation marks, is an example, not the answer.
const NEGATED = /(?:쓰지|하지|적지|넣지|사용하지|적용하지|따르지)\s*(?:마|말|않)|말고|아닙니다|아니다|금지/;
const QUOTE_MARKS = /["“”‘’「」『』]/;

/**
 * The text the conditions come from: the answer's last line that starts with the 스크리너 조건 label (not a quoted
 * line, not one that says not to use it), else a question that asks for a screen. `quoted` lists text the answer
 * shows as a quotation (its blockquotes), whose lines never count.
 */
export function conditionSource({ question = '', answer = '', quoted = [] } = {}) {
  const quotes = (Array.isArray(quoted) ? quoted : []).map((item) => String(item || '').trim()).filter(Boolean);
  let fence = false;
  let label = null;
  for (const raw of String(answer || '').split(/\r?\n/)) {
    if (/^\s*```/.test(raw)) { fence = !fence; continue; }
    if (fence || /^\s*>/.test(raw)) continue;
    const match = raw.match(ANSWER_CONDITION_LINE);
    if (match) label = { raw: raw.trim(), text: match[1].trim() };
  }
  const usable = label && !NEGATED.test(label.raw) && !QUOTE_MARKS.test(label.text) && !quotes.some((quote) => quote.includes(label.raw) || label.raw.includes(quote));
  if (usable) return { text: label.text.replace(/\*\*/g, '').replace(/[.。]\s*$/, ''), from: 'answer' };
  const asked = String(question || '');
  return SCREEN_REQUEST.test(asked) ? { text: asked, from: 'question' } : null;
}

/** The listing market a text names (한국 or 미국), or null when it names none or both. */
export function namedMarket(text) {
  const value = String(text || '');
  const kr = /한국|국내|코스피|코스닥|(?<![a-z])(?:KOSPI|KOSDAQ|KRX)(?![a-z])/i.test(value);
  const us = /미국|뉴욕|나스닥|S&P|(?<![a-z])(?:NYSE|NASDAQ)(?![a-z])|다우/i.test(value);
  return kr && !us ? 'KR' : us && !kr ? 'US' : null;
}

/** Pure read of a parse result into what the card shows. */
export function describeParsed(parsed) {
  const conditions = normalizeConditions(parsed?.conditions || []);
  const unsupported = parsed?.unsupported || [];
  const why = (parsed?.reasons || []).map((key) => REASONS[key]).filter(Boolean);
  return { conditions, labels: conditions.map(conditionLabel).filter(Boolean), unsupported, why };
}

/** Whether the card is drawn: always when a condition was read, otherwise only when the question asked for a screen. */
export function showsCard(parsed, question = '') {
  return !!parsed?.labels?.length || SCREEN_REQUEST.test(String(question || ''));
}

/**
 * How the card's conditions meet those already on the screener: `kept` stay untouched, `added` are new, `changed`
 * replace a condition of the same kind ({ from, to }). `merged` is the add-to result (the default apply), `replaced`
 * the card's conditions alone (only when the reader picks it).
 */
export function planConditionApply(existing, incoming) {
  const before = normalizeConditions(existing);
  const next = normalizeConditions(incoming);
  const byId = new Map(before.map((condition) => [condition.id, condition]));
  const added = [];
  const changed = [];
  const same = [];
  for (const condition of next) {
    const prior = byId.get(condition.id);
    if (!prior) added.push(condition);
    else if (prior.value !== condition.value || !!prior.strict !== !!condition.strict) changed.push({ from: prior, to: condition });
    else same.push(condition);
  }
  const touched = new Set(next.map((condition) => condition.id));
  return { kept: before.filter((condition) => !touched.has(condition.id)), added, changed, same, merged: normalizeConditions([...before, ...next]), replaced: next };
}

/** The card's status sentence for an apply result (applyToScreener) and the card state it sets. */
export function applyOutcome(result) {
  if (result?.superseded) return { state: 'superseded', text: '뒤이은 적용이 있어 이 결과는 표시하지 않습니다.' };
  if (!result) return { state: 'unknown', text: '적용했습니다. 표가 아직 준비되지 않았습니다.' };
  if (result.state === 'failed') return { state: 'failed', text: `적용했습니다. ${(result.failed || []).join(', ') || '자료를 받지 못했습니다'} — 조건을 판정하지 못했습니다.` };
  if (result.count === 0 && result.noData?.length) {
    return { state: 'nodata', text: `적용했습니다. 이 시장 종목에 ${result.noData.map((id) => conditionLabel({ id })).filter(Boolean).join(', ')} 자료가 없어 판정하지 못했습니다.` };
  }
  if (result.count === 0) return { state: 'empty', text: '적용했습니다. 조건에 맞는 종목이 없습니다 — 스크리너 칩에서 조건을 빼거나 바꿀 수 있습니다.' };
  return { state: 'applied', text: `적용했습니다. 표에 ${result.count}종목.` };
}

const el = (doc, tag, className, text) => { const node = doc.createElement(tag); if (className) node.className = className; if (text != null) node.textContent = text; return node; };
let applySequence = 0;

/**
 * Writes the conditions (and the named market) to the screener and opens it. Resolves to the table's answer for this
 * apply — { count, state, failed, noData } — or { superseded: true } when a later apply overwrote it, or null when the
 * table did not answer in time.
 */
export async function applyToScreener({ documentRef: doc, root, conditions, market = null, timeoutMs = 8000 }) {
  const wait = () => new Promise((resolve) => root.setTimeout(resolve, 150));
  const until = Date.now() + timeoutMs;
  root?.showPage?.('screener');
  // The value goes in once the screener has mounted its condition panel, through the same change event the + 조건
  // panel fires, so the table re-filters exactly as when a reader adds a chip there.
  while (!doc.querySelector('#scr-custom .scr-custom-row') && Date.now() < until) await wait();
  const input = doc.getElementById('scr-custom-conditions');
  if (!input || !doc.querySelector('#scr-custom .scr-custom-row')) throw new Error('스크리너가 열리지 않았습니다');
  const marketSelect = market ? doc.getElementById('scr-listing-market') : null;
  if (marketSelect && marketSelect.value !== market && [...(marketSelect.options || [])].some((option) => option.value === market)) {
    marketSelect.value = market;
    marketSelect.dispatchEvent(new Event('change', { bubbles: true }));
  }
  // The count comes from the table's own render after this change (aio:screener-filtered) for THIS apply: the event
  // carries the apply id and the written conditions, so a second apply never reads the first one's result.
  const applyId = `ai-apply-${Date.now().toString(36)}-${(applySequence += 1)}`;
  const written = JSON.stringify(normalizeConditions(conditions));
  let latest = null;
  const onFiltered = (event) => {
    const detail = event?.detail || {};
    // A render for an earlier apply (or none) says nothing about this one; a later apply rewrites the input's id.
    if (detail.applyId !== applyId || detail.conditions !== written) return;
    latest = detail.pending ? null : detail;
  };
  doc.addEventListener('aio:screener-filtered', onFiltered);
  try {
    input.dataset.applyId = applyId;
    input.value = written;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    while (Date.now() < until) {
      await wait();
      if (input.dataset.applyId !== applyId) return { superseded: true };
      const body = doc.getElementById('screener-results-body');
      if (!body || !latest) continue;
      const state = body.querySelector('[data-scr-state]')?.dataset.scrState;
      if (latest.state === 'failed' || state === 'error') return latest.state === 'failed' ? latest : { ...latest, state: 'failed', failed: latest.failed?.length ? latest.failed : ['스크리너 자료를 받지 못했습니다'] };
      if (latest.count === 0 && state === 'empty') return latest;
      if (latest.count > 0 && body.querySelector('[data-aio-screener-ticker]')) return latest;
    }
    return null;
  } finally {
    doc.removeEventListener('aio:screener-filtered', onFiltered);
  }
}

// The answer's own lines. The rendered text keeps one block per line (innerText) but folds a newline inside a paragraph;
// textContent keeps that newline but joins blocks. A label line is looked for in the first, then the second.
function answerTextOf(parent) {
  const inner = typeof parent?.innerText === 'string' ? parent.innerText : '';
  return {
    texts: [inner, String(parent?.textContent || '')].filter((text) => text.trim()),
    quoted: [...(parent?.querySelectorAll?.('blockquote, q') || [])].map((node) => String(node.textContent || '').trim()).filter(Boolean)
  };
}

const MARKET_WORDS = { KR: '한국', US: '미국' };

/** Card under an answer; nothing when the turn holds no screen. */
export async function attachScreenerConditions({ documentRef: doc = globalThis.document, root = globalThis, parent, before = null, query = '', answer = '' } = {}) {
  if (!doc || !parent) return null;
  const read = answer ? { texts: [String(answer)], quoted: [] } : answerTextOf(parent);
  const source = read.texts.map((text) => conditionSource({ answer: text, quoted: read.quoted })).find(Boolean)
    || conditionSource({ question: query });
  if (!source) return null;
  const answerText = read.texts[0] || '';
  let parsed;
  try {
    const { parseConditionText } = await import('../../domain/screener/condition-text-parser.js');
    parsed = describeParsed(parseConditionText(source.text));
  } catch (_) {
    parsed = null;
  }
  // A card that reads nothing is said only to a reader who asked for a screen; under a theme or stock answer whose text
  // happened to carry a 스크리너 조건 line it is noise ("요즘 뜨는 테마 뭐야?" drew "읽은 것이 없습니다").
  if (!showsCard(parsed, query)) return null;
  const card = el(doc, 'section', 'aio-answer-screen');
  card.setAttribute('aria-label', '스크리너 조건');
  card.dataset.from = source.from;
  parent.insertBefore(card, before && before.parentNode === parent ? before : null);
  if (!parsed) {
    card.append(el(doc, 'p', 'aio-answer-screen-note is-error', '조건 해석을 불러오지 못했습니다. 스크리너의 조건 추가에서 골라 주세요.'));
    card.dataset.state = 'error';
    return card;
  }
  const head = el(doc, 'p', 'aio-answer-screen-head', parsed.labels.length ? `스크리너 조건 ${parsed.labels.length}개` : '스크리너 조건으로 읽은 것이 없습니다');
  card.append(head);
  if (parsed.labels.length) {
    const list = el(doc, 'ul', 'aio-answer-screen-list');
    parsed.labels.forEach((label) => list.append(el(doc, 'li', null, label)));
    card.append(list);
  }
  if (parsed.unsupported.length) card.append(el(doc, 'p', 'aio-answer-screen-note', `적용하지 않은 표현: '${parsed.unsupported.join("', '")}'${parsed.why.length ? ` — ${parsed.why.join(', ')}` : ''}.`));
  if (!parsed.labels.length || parsed.unsupported.length) {
    // An unsupported phrase applies nothing (as the + 조건 panel does), so the screen never silently differs from the words.
    card.dataset.state = 'unparsed';
    if (!parsed.unsupported.length) card.append(el(doc, 'p', 'aio-answer-screen-note', '스크리너의 조건 추가에서 직접 고를 수 있습니다.'));
    return card;
  }
  // The market the condition line names, else the one the answer (or the asked question) names.
  const market = namedMarket(source.text) || namedMarket(source.from === 'answer' ? answerText : query);
  // What applying does to the conditions already on the screener, said before the reader applies.
  const existing = parseConditionValue(doc.getElementById('scr-custom-conditions')?.value);
  const plan = planConditionApply(existing, parsed.conditions);
  const lines = [
    market ? `시장: ${MARKET_WORDS[market]}` : '',
    plan.kept.length ? `그대로 둠: ${plan.kept.map(conditionLabel).join(', ')}` : '',
    plan.added.length && existing.length ? `추가: ${plan.added.map(conditionLabel).join(', ')}` : '',
    plan.changed.length ? `바뀜: ${plan.changed.map(({ from, to }) => `${conditionLabel(from)} → ${conditionLabel(to)}`).join(', ')}` : ''
  ].filter(Boolean);
  if (lines.length) card.append(el(doc, 'p', 'aio-answer-screen-note', lines.join(' · ')));
  const status = el(doc, 'p', 'aio-answer-screen-note');
  status.setAttribute('role', 'status');
  const button = el(doc, 'button', 'aio-btn-table aio-answer-screen-apply', plan.kept.length ? '더해서 적용' : '스크리너에 적용');
  button.type = 'button';
  const replace = plan.kept.length ? el(doc, 'button', 'aio-btn-table aio-answer-screen-replace', '이 조건으로 바꾸기') : null;
  if (replace) replace.type = 'button';
  const run = async (mode) => {
    button.disabled = true;
    if (replace) replace.disabled = true;
    status.textContent = '스크리너에 적용하는 중입니다.';
    try {
      // The plan is read again at the click: conditions the reader changed meanwhile stay unless 바꾸기 was picked.
      const now = planConditionApply(parseConditionValue(doc.getElementById('scr-custom-conditions')?.value), parsed.conditions);
      const result = await applyToScreener({ documentRef: doc, root, conditions: mode === 'replace' ? now.replaced : now.merged, market });
      const outcome = applyOutcome(result);
      card.dataset.state = outcome.state;
      status.textContent = outcome.text;
    } catch (error) {
      card.dataset.state = 'error';
      status.textContent = `적용하지 못했습니다: ${error.message}`;
    } finally {
      button.disabled = false;
      if (replace) replace.disabled = false;
    }
  };
  button.addEventListener('click', () => run('merge'));
  replace?.addEventListener('click', () => run('replace'));
  card.dataset.state = 'ready';
  card.append(...[button, replace, status].filter(Boolean));
  return card;
}
