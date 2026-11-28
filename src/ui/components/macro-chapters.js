// v59.55 (owner 11/1; eight since v59.64): 매크로's chapters (domain/macro/macro-chapters.js), right under the quadrant and the six
// factors. Each card is one question: a small two-sided bar picture, the latest numbers, the next release, the condition
// that changes the read, and the numbers behind it.
import { signedText } from '../../domain/shared/number.js';
import { buildMacroChapters } from '../../domain/macro/macro-chapters.js';
import { markFrame } from './section-frame.js';
import { el } from './dom.js';
import { keepOpenFolds } from './indicator-face.js';
import { refreshSharedArtifact } from '../../data/shared-artifacts.js';
import { MARKET_DAY } from '../../data/artifact-registry.js';
import { researchReferenceView } from '../../data/research-reference.js';
import { researchReferenceBlock, researchSignature } from './research-reference.js';
import { fundingChainFor, fundingChainPointer, requestFundingChain } from './ai-funding-chain.js';

// The researched groups each chapter carries beside its automated numbers (credit: single names and the credit market).
const CHAPTER_RESEARCH = Object.freeze({ credit: ['credit-single-name', 'credit-market'] });

// The credit chapter's 금리(수익률) rows (automated) above the researched rows that explain them.
function chapterResearch(doc, chapter, research, funding = null) {
  const nodes = [];
  if (chapter.yields?.length) {
    const rows = el(doc, 'dl', null, 'mx-ch__detail mx-ch__yields');
    rows.setAttribute('aria-label', '금리(수익률)');
    for (const { label, value } of chapter.yields) rows.append(el(doc, 'dt', label), el(doc, 'dd', value));
    nodes.push(el(doc, 'h4', '금리(수익률)', 'mx-ch__more-title'), rows);
  }
  const block = research ? researchReferenceBlock(doc, research, { id: `mx-ch-research-${chapter.id}` }) : null;
  if (block) nodes.push(block);
  // Credit is one link of the AI funding chain (테마와 섹터); the chapter keeps its own rows and points there in one line.
  const pointer = chapter.id === 'credit' ? fundingChainPointer(doc, funding) : null;
  if (pointer) nodes.push(pointer);
  return nodes;
}

function miniBars(doc, viz) {
  const box = el(doc, 'figure', null, 'mx-ch__viz');
  const max = Math.max(...viz.points.map((point) => Math.abs(point.value)), 0.0001);
  const hasNegative = viz.points.some((point) => point.value < 0);
  const plot = el(doc, 'div', null, `mx-ch__plot${hasNegative ? ' has-negative' : ''}`);
  plot.setAttribute('role', 'img');
  plot.setAttribute('aria-label', `${viz.caption}: ${viz.points.map((point) => `${point.x} ${point.value.toFixed(2)}`).join(', ')}`);
  for (const point of viz.points) {
    const col = el(doc, 'div', null, 'mx-ch__col');
    const digits = viz.unit === '%' || viz.unit === '%p' ? (Math.abs(point.value) < 1 ? 2 : 1) : 0;
    const value = el(doc, 'span', signedText(point.value, digits), 'mx-ch__val');
    const up = el(doc, 'span', null, 'mx-ch__half is-up'); const down = el(doc, 'span', null, 'mx-ch__half is-down');
    const bar = el(doc, 'span', null, `mx-ch__bar${point.hot ? ' is-hot' : ''}${point.value < 0 ? ' is-neg' : ''}`);
    bar.style.height = `${Math.max(3, Math.abs(point.value) / max * 100).toFixed(1)}%`;
    (point.value < 0 ? down : up).append(bar);
    col.append(value, up, down, el(doc, 'span', point.x, 'mx-ch__x'));
    plot.append(col);
  }
  box.append(plot, el(doc, 'figcaption', viz.caption, 'mx-ch__cap'));
  return box;
}

// v59.70 (X bookmarks #4): credit tiers in their own recorded range — the 10~90th percentile band, the median tick and
// today's dot, each row on its own scale (CCC sits near 9%, investment grade under 1%).
function rangeBands(doc, model) {
  const box = el(doc, 'figure', null, 'mx-ch__range');
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', `${model.label || '스프레드 기록 범위'}, ${model.since}: ${model.ranges.map((range) => `${range.label} ${range.display ? range.now.toFixed(1) : `${range.now.toFixed(2)}%`} (기록의 ${range.pct}% 위치)`).join(', ')}`);
  for (const range of model.ranges) {
    const span = range.max - range.min || 1;
    const at = (value) => `${((value - range.min) / span * 100).toFixed(1)}%`;
    const row = el(doc, 'div', null, 'mx-ch__range-row');
    const track = el(doc, 'span', null, 'mx-ch__range-track');
    const band = el(doc, 'span', null, 'mx-ch__range-band');
    band.style.left = at(range.p10); band.style.width = `${((range.p90 - range.p10) / span * 100).toFixed(1)}%`;
    const mid = el(doc, 'span', null, 'mx-ch__range-mid'); mid.style.left = at(range.p50);
    const dot = el(doc, 'span', null, 'mx-ch__range-dot'); dot.style.left = at(range.now);
    track.append(band, mid, dot);
    row.append(el(doc, 'span', range.label, 'mx-ch__range-label'), track, el(doc, 'span', range.display || `${range.now.toFixed(2)}% · ${range.pct}%`, 'mx-ch__range-val'));
    box.append(row);
  }
  box.append(el(doc, 'figcaption', `${model.since} 기록, 띠는 하위 10%~상위 10%, 세로선은 중앙값`, 'mx-ch__cap'));
  return box;
}

// The chapter's rule judgements as state chips beside its title (판정 is never folded): '노동 둔화 3단계', 'SOFR − IORB 안정'.
function verdictChips(doc, verdicts = []) {
  if (!verdicts.length) return null;
  const row = el(doc, 'div', null, 'mx-ch__verdicts');
  for (const verdict of verdicts) {
    const chip = el(doc, 'span', `${verdict.name} ${verdict.label}`, `sx-chip sx-chip--sm sx-chip--${verdict.tone || 'neutral'}`);
    chip.dataset.verdict = verdict.id;
    row.append(chip);
  }
  return row;
}

// The labour slowdown ladder: five steps in their order, the ones met tinted, the stage reached marked 지금.
function ladderBar(doc, ladder) {
  const box = el(doc, 'div', null, 'zone-bar mx-ch__ladder');
  const track = el(doc, 'div', null, 'zone-bar__track');
  track.setAttribute('role', 'img');
  track.setAttribute('aria-label', `둔화 단계: ${ladder.rungs.map((rung, index) => `${index + 1} ${rung.label} ${rung.met === true ? '해당' : rung.met === false ? '아님' : '자료 없음'}`).join(', ')}`);
  ladder.rungs.forEach((rung, index) => {
    const now = index + 1 === ladder.stage;
    const tone = rung.met !== true ? 'neutral' : index === ladder.rungs.length - 1 ? 'bad' : 'burden';
    const seg = el(doc, 'span', null, `zone-bar__band is-${tone}${now ? ' is-now' : ''}`);
    seg.style.width = `${(100 / ladder.rungs.length).toFixed(2)}%`;
    seg.title = `${index + 1}. ${rung.label}${rung.met == null ? ' — 자료 없음' : ''}`;
    seg.append(el(doc, 'span', rung.met == null ? `${rung.short}?` : rung.short, 'zone-bar__label'));
    track.append(seg);
  });
  if (ladder.stage > 0) {
    const pin = el(doc, 'span', '지금', 'zone-bar__pin');
    pin.style.left = `${((ladder.stage - 0.5) / ladder.rungs.length * 100).toFixed(2)}%`;
    track.append(pin);
  }
  box.append(track);
  return box;
}

function chapterCard(doc, chapter, research = null, funding = null) {
  const card = el(doc, 'article', null, 'mx-ch');
  card.dataset.chapter = chapter.id;
  const head = el(doc, 'div', null, 'mx-ch__head');
  head.append(el(doc, 'h3', chapter.title, 'mx-ch__title'), el(doc, 'span', chapter.question, 'mx-ch__q'));
  const chips = verdictChips(doc, chapter.verdicts);
  if (chips) head.append(chips);
  const body = el(doc, 'div', null, 'mx-ch__body');
  const text = el(doc, 'div', null, 'mx-ch__text');
  // 안 A: the latest numbers, not the sentence the chapter assembles on them (chapter.mean); the condition that changes the
  // read stays below as 바뀌는 조건.
  text.append(el(doc, 'p', chapter.now, 'mx-ch__now'));
  // today's move of this chapter's gauges and what moved with it (market-day ledger).
  if (chapter.today?.text) {
    const today = el(doc, 'p', null, `mx-ch__today is-${chapter.today.rank}`);
    today.append(el(doc, 'strong', `${chapter.today.label || '최근 거래일'} `), doc.createTextNode(chapter.today.text));
    text.append(today);
  }
  if (chapter.ladder) text.append(ladderBar(doc, chapter.ladder));
  body.append(miniBars(doc, chapter.viz), text);
  const next = el(doc, 'dl', null, 'mx-ch__next');
  next.append(el(doc, 'dt', '다음 발표'), el(doc, 'dd', chapter.next), el(doc, 'dt', '바뀌는 조건'), el(doc, 'dd', chapter.flip));
  // One topic shows at a time (the picker above the cards), so its numbers are on the face instead of behind a fold.
  const fold = el(doc, 'div', null, 'mx-ch__more');
  const rows = el(doc, 'dl', null, 'mx-ch__detail');
  for (const [label, value] of chapter.detail) rows.append(el(doc, 'dt', label), el(doc, 'dd', value));
  if (chapter.today?.report) rows.append(el(doc, 'dt', '관련 보도'), el(doc, 'dd', `${chapter.today.report.title} (${chapter.today.report.date.slice(5).replace('-', '/')})`));
  fold.append(el(doc, 'h4', '숫자', 'mx-ch__more-title'));
  if (chapter.ranges) fold.append(el(doc, 'p', chapter.ranges.line, 'mx-ch__range-line'), rangeBands(doc, chapter.ranges));
  fold.append(rows, ...chapterResearch(doc, chapter, research, funding));
  card.append(head, body, next, fold);
  return card;
}

// "물가 — PCE · CPI" is "물가" in the picker.
export const topicName = (title) => String(title || '').split(/\s[—–-]\s/)[0].trim();

export function renderMacroChapters({ documentRef: doc, root, events = [] }) {
  const top = doc?.querySelector?.('#page-macro .mk-macro-top');
  if (!top) return null;
  let section = doc.getElementById('macro-chapters');
  const day = root?.[MARKET_DAY.key] || null;
  if (root && !day) refreshSharedArtifact(root, MARKET_DAY).then(({ changed }) => { if (changed) renderMacroChapters({ documentRef: doc, root, events }); }).catch(() => {});
  const model = buildMacroChapters({ macroHistory: root?._aioMacroHistory || null, history: root?._aioHistory || [], events, day });
  if (!model.available) { section?.remove(); return null; }
  // The funding chain's request covers the researched rows too (one joined request per artifact).
  if (root) requestFundingChain(root, () => renderMacroChapters({ documentRef: doc, root, events }));
  const funding = root ? fundingChainFor(root) : null;
  const research = Object.fromEntries(Object.entries(CHAPTER_RESEARCH).map(([id, groups]) => [id, researchReferenceView(root, { groups })]));
  const key = [root?._aioMacroHistory?.generatedAt, day?.generatedAt, (root?._aioHistory || []).at?.(-1)?.date, events.map((event) => `${event.id}:${event.date}`).join(','),
    ...Object.values(research).map(researchSignature), funding?.said?.text || ''].join('|');
  if (section?.dataset.signature === key) return section;
  if (!section) {
    section = el(doc, 'section', null, 'briefing-block macro-section mx-chapters');
    section.id = 'macro-chapters';
    section.setAttribute('aria-labelledby', 'macro-chapters-title');
    top.after(section);
  }
  const grid = el(doc, 'div', null, 'mx-chapters__grid is-single');
  const picker = el(doc, 'div', null, 'mx-topics');
  picker.setAttribute('role', 'tablist');
  picker.setAttribute('aria-label', '주제 고르기');
  const names = model.chapters.map((chapter) => topicName(chapter.title));
  const pick = (id, { focus = false } = {}) => {
    root.__aioMacroTopic = id;
    [...grid.children].forEach((card) => { card.hidden = card.dataset.chapter !== id; });
    [...picker.children].forEach((tab) => {
      const on = tab.dataset.chapter === id;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      if (on && focus) tab.focus({ preventScroll: true });
      if (on) tab.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
    });
  };
  model.chapters.forEach((chapter, index) => {
    const card = chapterCard(doc, chapter, research[chapter.id] || null, funding);
    const tab = el(doc, 'button', names[index]);
    tab.type = 'button';
    tab.setAttribute('role', 'tab');
    tab.dataset.chapter = chapter.id;
    tab.addEventListener('click', () => pick(chapter.id));
    picker.append(tab);
    // The topic before and after, so a reader goes through them in order without returning to the picker.
    const step = el(doc, 'div', null, 'mx-ch__step');
    for (const [to, label] of [[index - 1, '이전'], [index + 1, '다음']]) {
      const other = model.chapters[to];
      const button = el(doc, 'button', other ? `${label}: ${names[to]}` : '', 'sx-btn');
      button.type = 'button';
      button.hidden = !other;
      if (other) button.addEventListener('click', () => { pick(other.id, { focus: true }); section.scrollIntoView?.({ block: 'start' }); });
      step.append(button);
    }
    card.append(step);
    grid.append(card);
  });
  const title = el(doc, 'h2', '주제별로 보기', 'briefing-h2');
  title.id = 'macro-chapters-title';
  const reopen = keepOpenFolds(section);
  // A repaint (data arrival, the lazy chunk landing) replaces the tabs; a reader who was inside the section keeps focus on the chosen tab.
  const hadFocus = section.contains?.(doc.activeElement) || false;
  section.replaceChildren(title, picker, grid);
  reopen();
  pick(model.chapters.some((chapter) => chapter.id === root.__aioMacroTopic) ? root.__aioMacroTopic : model.chapters[0].id, { focus: hadFocus });
  markFrame(section, 'macro.chapters');
  section.dataset.signature = key;
  return section;
}
