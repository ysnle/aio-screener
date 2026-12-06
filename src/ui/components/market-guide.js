// Owner 2026-10-19 ("시나리오·대응 가이드와 학습"): 시장 상태's guide card — which way to lean across the live scenarios
// (the reading of the choice tally, the opportunity cost if it is wrong, what to lean toward and avoid; the tally itself is
// a raw table) and the principles today's data touches, one line each that opens the principle in the library's 참여 원칙,
// where the full set lives. The guide's headline is not drawn: it restated the 시나리오 lead above it (the closest scenario,
// the next release) and the tally reading below.
// Reads the guide stage of the shared interpretation.
import { marketInterpretation } from '../../data/selectors/interpretation.js';
import { coalescedRepaint } from '../behaviors/coalesced-repaint.js';
import { ALL_LESSONS, LESSON_KINDS } from '../../domain/guide/lessons.js';
import { navigateKnowledgeRoute } from '../navigation/knowledge-route-state.js';
import { el } from './dom.js';
import { kindFold, rawTable } from './indicator-face.js';
import { refreshScenarioArtifacts } from './scenario-nav.js';
import { CHOICE_WORDS } from '../../domain/content/choice-words.js';
import { withRebound, guideConditionRows } from '../../domain/guide/market-guide.js';

// A principle today's data touches: its title, which opens it in 리서치 라이브러리 › 참여 원칙 (the principle and its
// mechanism are written there); today's reason is the link's hover.
function lessonItem(doc, root, lesson) {
  const item = el(doc, 'li', null, 'mg-lesson-line');
  item.dataset.kind = lesson.kind;
  item.dataset.lessonId = lesson.id;
  const button = el(doc, 'button', `${lesson.title} →`, 'flow-next-link');
  button.type = 'button';
  button.title = `${LESSON_KINDS[lesson.kind]}. 근거: ${lesson.reason}`;
  button.addEventListener('click', () => navigateKnowledgeRoute({ root, page: 'principles', params: { mode: 'rules', node: lesson.id } }));
  item.append(button);
  return item;
}

function stance(doc, stanceModel, note) {
  if (!stanceModel?.pursue?.length && !stanceModel?.avoid?.length) return null;
  const box = el(doc, 'div', null, 'mg-stance');
  for (const [title, rows, cls] of [['기울일 쪽', stanceModel.pursue || [], 'is-pursue'], ['피할 쪽', stanceModel.avoid || [], 'is-avoid']]) {
    if (!rows.length) continue;
    const col = el(doc, 'div', null, `mg-stance__col ${cls}`);
    const h = el(doc, 'h4', title, 'mg-stance__title');
    if (note) h.title = note;
    const list = el(doc, 'ul');
    for (const text of rows) list.append(el(doc, 'li', text));
    col.append(h, list);
    box.append(col);
  }
  return box;
}

function choiceTable(doc, direction) {
  const table = el(doc, 'table', null, 'mg-choices');
  table.append(el(doc, 'caption', '선택지별 집계 — 선두와 조건이 절반 이상 맞는 시나리오마다 적힌 비용 비교를 센 것(확률 아님)', 'mg-caption'));
  const head = el(doc, 'tr');
  for (const label of ['선택지', CHOICE_WORDS.favoredState, CHOICE_WORDS.costlyState]) { const th = el(doc, 'th', label); th.scope = 'col'; head.append(th); }
  const thead = el(doc, 'thead'); thead.append(head);
  const body = el(doc, 'tbody');
  for (const row of direction.tally) {
    const tr = el(doc, 'tr');
    if (row.key === direction.robust) tr.dataset.robust = 'true';
    const name = el(doc, 'th', row.label); name.scope = 'row';
    const list = (names) => (names.length ? `${names.length}, ${names.map((n) => `'${n}'`).join(' ')}` : '0');
    tr.append(name, el(doc, 'td', list(row.favoredIn)), el(doc, 'td', list(row.costlyIn)));
    body.append(tr);
  }
  table.append(thead, body);
  return table;
}

// The guide's face (DESIGN 2026-12-02 §4 시나리오 2): at most three rows of 조건 → 대응 — the rebound's stance, what holds
// while today's conditions hold, and what it costs if the market turns toward the next scenario.
const ROWS_MAX = 3;
function conditionRows(doc, guide) {
  const rows = guideConditionRows(guide);
  const list = el(doc, 'dl', null, 'mg-conds');
  for (const [when, then] of rows.slice(0, ROWS_MAX)) list.append(el(doc, 'dt', when, 'mg-conds__when'), el(doc, 'dd', then, 'mg-conds__then'));
  return { list, rest: rows.slice(ROWS_MAX) };
}

/** Renders (or hides) #home-guide after `anchor`; returns the model so callers and tests can read it. */
// `rebound`: the opening's rebound (market-story.js), handed in once the closes are read; a repaint without it keeps the last.
export function renderHomeGuide({ documentRef: doc, root, store = null, anchor = null, nowMs = Date.now(), rebound } = {}) {
  if (!doc || !anchor) return null;
  let box = doc.getElementById('home-guide');
  if (!box) { box = el(doc, 'section', null, 'xr-section mg-guide'); box.id = 'home-guide'; box.setAttribute('aria-labelledby', 'home-guide-title'); }
  if (rebound !== undefined) box.__aioRebound = rebound;
  const guide = withRebound(marketInterpretation(root, { store, nowMs }).guide || { available: false }, box.__aioRebound);
  if (box.previousElementSibling !== anchor && typeof anchor.insertAdjacentElement === 'function') anchor.insertAdjacentElement('afterend', box);
  box.hidden = !guide.available;
  // The long-history outcomes and the per-refresh state can land after first paint; the guide is rebuilt with them.
  if (!box.dataset.aioScenarioLoad) { box.dataset.aioScenarioLoad = 'on'; refreshScenarioArtifacts(root, coalescedRepaint(box, 'home-guide', () => renderHomeGuide({ documentRef: doc, root, store, anchor, nowMs: Date.now() }))); } // two files can land in one tick
  if (!guide.available) return guide;
  const title = el(doc, 'h2', '조건별 대응', 'xr-h3'); title.id = 'home-guide-title';
  title.title = `${guide.note} 세부 종목 선택은 차트·기업·테마·스크리너에서 직접 합니다.`;
  const d = guide.direction;
  const conds = conditionRows(doc, guide);
  const lean = stance(doc, guide.stance, guide.note);
  const today = guide.lessons.filter((lesson) => lesson.reason).slice(0, 3); // the rest are in the library list linked below
  const lessons = today.length ? el(doc, 'ul', null, 'mg-lessons') : null;
  today.forEach((lesson) => lessons.append(lessonItem(doc, root, lesson)));
  const library = el(doc, 'button', `참여 원칙 전체 ${ALL_LESSONS.length}개 → 리서치 라이브러리`, 'flow-next-link mg-library-link');
  library.type = 'button';
  library.addEventListener('click', () => navigateKnowledgeRoute({ root, page: 'principles', params: { mode: 'rules' } }));
  const tallyOpen = !!box.querySelector('.mg-choices-fold')?.open;
  // The raw table: the choice tally, the rows past the first three, the whole stance and the past-sample conflicts.
  // 12/3 replay: the tally paragraph opened the block with three lines of counts; it is the raw table's lead now, and
  // the face keeps the three conditional rows.
  const tally = kindFold(doc, 'raw-table', '선택지별 집계와 기울일 쪽·피할 쪽', [el(doc, 'p', d.text, 'xr-reading'), choiceTable(doc, d), ...(conds.rest.length ? [rawTable(doc, conds.rest, '그 밖의 조건')] : []), ...(lean ? [lean] : []),
    ...(guide.pastConflicts || []).map((text) => el(doc, 'p', `과거 표본과 어긋남: ${text}`, 'xr-reading mg-past-conflict'))]);
  tally.className += ' mg-choices-fold';
  tally.open = tallyOpen;
  box.replaceChildren(title, conds.list, tally, ...(lessons ? [lessons] : []), library);
  box.dataset.aioMarketGuide = guide.version;
  return guide;
}
