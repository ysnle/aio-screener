// Roadmap item 11 (legacy decomposition, screen 용어 사전): the glossary modal had three classic owners — the opener and
// the category/entry renderers in js/aio-ui.js (openGlossary, renderGlossaryCats, renderGlossaryItems, filterGlossary,
// _glossaryCat, _GLOSSARY_GROUPS, _glossaryPreviousFocus) and the close, category and search handlers in js/aio-core.js
// (_aioCloseGlossary, _aioGlossaryCat, _aioFilterGlossary). They moved here unchanged, so every writer of #glossary-modal,
// #glossary-cats and #glossary-body sits in one place (AG-DOM-WRITER). The entry parts and the cross-surface search stay in
// glossary-bridge.js; the registry stays in js/aio-glossary.js (root.GLOSSARY); HTML escaping is src/ui/html.js, which also strips
// pictographs.
import { escapeHtml as esc } from '../html.js';
import { queryForms, termRank } from './search-query.js';

// 28 raw categories mixed subject, industry and difficulty on four rows; seven reader groups replace them
// (each item keeps its own category tag).
export const GLOSSARY_GROUPS = [
  ['기초·회계', ['기초', '금융수학·통계', '회계·재무제표']],
  ['매크로·금리·외환', ['경제', '경제 기본', '거시·돈', '거시', '외환', '채권']],
  ['시장·차트·전략', ['기술적분석', '기술', '전략', '시장·밸류에이션']],
  ['옵션', ['옵션']],
  ['한국', ['한국시장', '한국 기업·시장']],
  ['산업', ['은행', '보험', '부동산·리츠', '소비·유통', '소프트웨어·플랫폼', '바이오·의료', '에너지·화학·소재', '운송·물류', '농업·식품', '반도체·AI 인프라']],
  ['배경·심화', ['배경지식', '심화']]
];

// v59.70 (screen review #36, owner: the screen and its labels are 매크로): the registry's own tags stay as data; the shown tag
// uses the screen's name.
const TAG_LABEL = { 거시: '매크로', '거시·돈': '매크로·돈' };
export const glossaryTagLabel = (cat) => TAG_LABEL[cat] || cat;

/** The one sentence a category choice reads out: which list is shown and how many terms it holds. */
export function glossaryCountText(category, count) {
  return `${category === 'all' ? '전체' : category} 용어 ${Number(count) || 0}개`;
}

export function glossaryGroupOf(cat) {
  for (const [group, cats] of GLOSSARY_GROUPS) if (cats.includes(cat)) return group;
  return '기타';
}

const HANGUL_START = /^[가-힣ㄱ-ㆎ]/;
/** Korean names first in 가나다 order, then the rest (Latin abbreviations) alphabetically. */
export function byName(a, b) {
  const ka = HANGUL_START.test(a.term) ? 0 : 1;
  const kb = HANGUL_START.test(b.term) ? 0 : 1;
  return ka - kb || String(a.term).localeCompare(String(b.term), 'ko');
}

// The list for a query: every entry the shared query reading (search-query.js) finds, the full term itself first, then
// a bracket name, a name starting with it, containing it, an alias, the definition. Equal ranks keep 가나다 order.
export function glossaryMatches(all, query) {
  const forms = queryForms(query, { minLength: 1 });
  if (!forms.length) return [...all].sort(byName);
  return all.map((entry) => ({ entry, rank: termRank(entry, forms, { definitionMinLength: 1 }) }))
    .filter((row) => row.rank > 0)
    .sort((a, b) => b.rank - a.rank || byName(a.entry, b.entry))
    .map((row) => row.entry);
}

export function createGlossaryModal({ root = globalThis, documentRef = root.document } = {}) {
  let category = 'all';
  let previousFocus = null;
  let shownQuery = ''; // The term the command search opened the modal on (the modal has no search box of its own)
  const entries = () => (Array.isArray(root.GLOSSARY) ? root.GLOSSARY : []);

  // The category buttons are kept across a choice: only aria-pressed and the label change, so the button a reader pressed
  // keeps focus (innerHTML dropped it to BODY). A changed set of categories rebuilds the row and focus goes to the chosen one.
  function renderCats() {
    const all = entries();
    const counts = {};
    all.forEach((entry) => { const group = glossaryGroupOf(entry.cat); counts[group] = (counts[group] || 0) + 1; });
    const cats = ['all', ...GLOSSARY_GROUPS.map((row) => row[0]), '기타'].filter((c) => c === 'all' || counts[c]);
    const host = documentRef.getElementById('glossary-cats');
    if (!host) return;
    const had = host.contains?.(documentRef.activeElement);
    const kept = [...(host.children || [])];
    const same = kept.length === cats.length && kept.every((node, at) => node.dataset?.arg === cats[at]);
    const buttons = same ? kept : cats.map((c) => {
      const button = documentRef.createElement('button');
      button.type = 'button';
      button.className = 'lu-gl-cat';
      button.setAttribute('data-action', '_aioGlossaryCat');
      button.setAttribute('data-arg', c);
      return button;
    });
    buttons.forEach((button, at) => {
      const c = cats[at];
      const label = `${c === 'all' ? '전체' : c} ${c === 'all' ? all.length : counts[c]}`;
      if (button.textContent !== label) button.textContent = label;
      button.setAttribute('aria-pressed', String(c === category));
    });
    if (!same) host.replaceChildren(...buttons);
    if (had && !same) buttons[cats.indexOf(category)]?.focus?.();
  }

  function entryHtml(entry, open) {
    // 개편 v2 (3h): each entry is a disclosure row (term · 분류 · 첫 문장); opened, it reads definition →
    // formula → 한계 → "이 개념이 쓰이는 화면" (parts from glossary-bridge.js, cut from the entry's own text).
    let parts = null;
    try { parts = typeof root._aioGlossaryEntryParts === 'function' ? root._aioGlossaryEntryParts(entry) : null; } catch (_e) { parts = null; }
    const lead = parts && parts.lead.length ? parts.lead.join(' ') : entry.def;
    let html = `<details class="aio-glossary-item"${open ? ' open' : ''}>`;
    html += '<summary class="lu-gl-head">';
    html += `<span class="aio-glossary-term">${esc(entry.term)}</span>`;
    html += `<span class="lu-gl-tag">${esc(glossaryTagLabel(entry.cat))}</span>`;
    html += `<span class="lu-gl-first">${esc(lead)}</span>`;
    html += '</summary>';
    html += '<div class="lu-gl-def">';
    html += `<p class="lu-gl-lead">${esc(lead)}</p>`;
    if (parts) {
      parts.formulas.forEach((f) => { html += `<div class="lu-gl-formula">${esc(f)}</div>`; });
      if (parts.limits.length) html += `<p class="lu-gl-limits"><b>한계, 주의</b> ${esc(parts.limits.join(' '))}</p>`;
      if (parts.screens.length || parts.conceptId) {
        html += '<div class="lu-gl-used"><span class="lu-gl-used-label">이 개념이 쓰이는 화면</span>';
        parts.screens.forEach((s) => { html += `<button type="button" class="lu-gl-route" data-action="_aioGlossaryOpenScreen" data-arg="${esc(s.route)}">${esc(s.label)}</button>`; });
        if (parts.conceptId) html += `<button type="button" class="lu-gl-route" data-action="_aioGlossaryOpenConcept" data-arg="${esc(parts.conceptId)}">리서치, 개념 사전</button>`;
        html += '</div>';
      }
      if (parts.basis) html += `<p class="lu-gl-basis">근거, ${esc(parts.basis)}</p>`;
    }
    html += '</div></details>';
    return html;
  }

  function renderItems(query) {
    shownQuery = String(query || '').trim();
    const q = shownQuery;
    const all = entries();
    // With no query the list is 가나다 order, Korean names first, then Latin ones (RRG, OAS, …).
    const ranked = glossaryMatches(all, q);
    let filtered = ranked.filter((g) => category === 'all' || glossaryGroupOf(g.cat) === category);
    // Say that the search runs inside the chosen category, and widen to every category when it finds nothing there.
    let scopeNote = '';
    if (q && category !== 'all') {
      if (filtered.length === 0) {
        const global = ranked;
        if (global.length > 0) {
          scopeNote = `‘${category}’ 분류에서 0건이라 전체에서 검색한 결과입니다.`;
          category = 'all';
          renderCats();
          filtered = global;
        } else {
          scopeNote = `‘${category}’ 분류와 전체 모두에서 0건입니다.`;
        }
      } else {
        scopeNote = `‘${category}’ 분류 안에서 검색 중입니다 — 전체 검색은 ‘전체’를 선택하세요.`;
      }
    }
    let html = scopeNote ? `<div role="status" class="lu-gl-scope">${esc(scopeNote)}</div>` : '';
    // A list narrowed to one searched term has one way back to the whole list.
    if (q) html += `<div class="lu-gl-scope"><button type="button" class="lu-gl-route" data-action="_aioGlossaryShowAll">전체 용어 보기</button></div>`;
    if (filtered.length === 0) html += '<div class="lu-gl-empty">검색 결과가 없습니다</div>';
    else filtered.forEach((g, index) => { html += entryHtml(g, Boolean(q) && index === 0); });
    const body = documentRef.getElementById('glossary-body');
    if (!body) return filtered.length;
    body.innerHTML = html;
    if (!body._aioSingleOpen) {
      body._aioSingleOpen = true;
      // Single-open accordion: opening one entry folds the others (toggle does not bubble, so listen in capture).
      body.addEventListener('toggle', (event) => {
        const item = event.target;
        if (!item || !item.open || !item.classList || !item.classList.contains('aio-glossary-item')) return;
        body.querySelectorAll('details.aio-glossary-item[open]').forEach((other) => { if (other !== item) other.open = false; });
      }, true);
    }
    return filtered.length;
  }

  // A screen change closes the glossary with { navigated: true }: the new screen's heading takes focus, not the opener.
  function close(how) {
    const modal = documentRef.getElementById('glossary-modal');
    if (modal) {
      modal.style.display = 'none';
      if (modal._aioTrapCleanup) { modal._aioTrapCleanup(); modal._aioTrapCleanup = null; }
    }
    const focusTarget = how?.navigated === true ? null : previousFocus;
    previousFocus = null;
    if (focusTarget && documentRef.contains(focusTarget) && !focusTarget.disabled) { try { focusTarget.focus(); } catch (_) { /* detached */ } }
  }

  // v59.70 (wave2-f S23): open(term) shows that term's entry open (a term mark, a research result or the command search);
  // open() the whole list. Searching is the command search's '용어' scope (the 검색 button in the head).
  function open(term = '') {
    const modal = documentRef.getElementById('glossary-modal');
    if (!modal) return;
    const active = documentRef.activeElement;
    if (modal.style.display === 'none') previousFocus = root._aioFocusOrigin?.() || null;
    if (modal._aioTrapCleanup) modal._aioTrapCleanup();
    modal.style.display = '';
    category = 'all';
    renderCats();
    // The full term: '이동평균 (50일선 · 200일선)' opens that entry, not the first entry starting with '이동평균'.
    renderItems(typeof term === 'string' ? term : '');
    const title = documentRef.querySelector('#glossary-modal h2');
    if (title) title.textContent = `투자 용어 사전, ${entries().length}개`;
    modal._aioTrapCleanup = typeof root._aioModalTrap === 'function' ? root._aioModalTrap(modal, close) : null;
    const first = shownQuery ? documentRef.querySelector('#glossary-body details[open] > summary') : documentRef.getElementById('glossary-search-open');
    try { (first || documentRef.querySelector('#glossary-modal button'))?.focus(); } catch (_) { /* detached */ }
  }

  // A category that finds nothing for the query falls back to 전체 (renderItems): focus follows the selection there, and
  // the count of the list now shown is read out once.
  function selectCategory(cat) {
    category = cat;
    renderCats();
    const count = renderItems(shownQuery);
    const host = documentRef.getElementById('glossary-cats');
    const chosen = host ? [...host.children].find((node) => node.dataset?.arg === category) : null;
    if (chosen && host.contains?.(documentRef.activeElement) && documentRef.activeElement !== chosen) chosen.focus?.();
    root._aioAnnounce?.(glossaryCountText(category, count));
  }

  // The Escape key (js/aio-ui.js) closes the glossary first when it is showing.
  function isOpen() {
    const modal = documentRef.getElementById('glossary-modal');
    return Boolean(modal && modal.style.display !== 'none');
  }

  return { open, close, isOpen, renderCats, renderItems, selectCategory };
}

// The window names the markup (data-action / data-on-input), the keyboard shortcuts, term marks, the research shell and
// js/aio-tests.js call. Installed with the lazy screen bridges (src/app/legacy-screen-bridges.js); an open asked before
// they loaded (root._aioGlossaryPending, set by the stub in src/app/compatibility-globals.js) is shown now.
export function installGlossaryModal(root, documentRef) {
  const modal = createGlossaryModal({ root, documentRef });
  // An open before js/aio-glossary.js has arrived waits for it instead of showing an empty list.
  // v59.70 (post-boot budget): and for the screen terms that join on real use (AIO.loadGlossaryFull).
  root.openGlossary = (...args) => {
    const load = root.AIO?.loadGlossaryFull || root.AIO?.loadGlossary;
    if (typeof load !== 'function' || root._aioGlossaryFullDone) return modal.open(...args);
    return load().then(() => modal.open(...args), () => modal.open(...args));
  };
  root._aioCloseGlossary = modal.close;
  root._aioGlossaryIsOpen = modal.isOpen;
  root.renderGlossaryCats = modal.renderCats;
  root.renderGlossaryItems = modal.renderItems;
  root.filterGlossary = (value) => modal.renderItems(value);
  // The close/category/show-all actions are registered once by the lazy screen bridges and delegate to this modal.
  if (root._aioGlossaryPending) { const term = root._aioGlossaryPending; root._aioGlossaryPending = false; modal.open(typeof term === 'string' ? term : ''); }
  return modal;
}
