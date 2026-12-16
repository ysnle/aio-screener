// 매크로's chapters (domain/macro/macro-chapters.js): one factor is one chapter. Its head is the verdict of the axis it owns
// (the factor row: state, reason, the condition that changes it, its gauge); the chapter's own rule judgements are the
// bridges under it; then one small picture, the latest numbers, the next release and the numbers behind it — the axis
// observations and the official-release cards are the chapter's raw table. The 요약 view lists every chapter head in the
// order of the screen's question (#macro-axes); each row opens its topic.
import { signedText } from '../../domain/shared/number.js';
import { coalescedRepaint } from '../behaviors/coalesced-repaint.js';
import { faceUnits, faceCreditTerms } from '../../domain/content/face-terms.js';
import { spreadFace } from '../../domain/market/credit/credit-units.js';
import { WATCH_NAME } from '../../domain/content/display-names.js';
import { buildMacroChapters, topicName } from '../../domain/macro/macro-chapters.js';
import { earningsTiltOf } from '../../domain/macro/cross-asset-breaks.js';
import { latestMarketInterpretation } from '../../data/selectors/interpretation.js';
import { STATE_LABELS } from '../../domain/shared/market-vocabulary.js';
import { axisRawGroup, axisRow, indicatorCards, paintMacroHead } from './macro-board.js';
import { markFrame } from './section-frame.js';
import { el } from './dom.js';
import { keepOpenFolds, kindFold } from './indicator-face.js';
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
    for (const { label, value } of chapter.yields) rows.append(el(doc, 'dt', label), el(doc, 'dd', faceUnits(value)));
    nodes.push(el(doc, 'h4', '금리(수익률)', 'mx-ch__more-title'), rows);
  }
  const block = research ? researchReferenceBlock(doc, research, { compact: true, id: `mx-ch-research-${chapter.id}` }) : null;
  if (block) nodes.push(block);
  // Credit is one link of the AI funding chain (테마와 섹터); the chapter keeps its own rows and points there in one line.
  const pointer = chapter.id === 'credit' ? fundingChainPointer(doc, funding) : null;
  if (pointer) nodes.push(pointer);
  return nodes;
}

// The face speaks %p (DESIGN §6.1-5): a bp picture is drawn in %p, its caption renamed with it.
const faceViz = (viz) => (viz?.unit !== 'bp' ? viz : { ...viz, unit: '%p', caption: faceUnits(String(viz.caption || '').replace('(bp)', '(%p)')),
  lines: (viz.lines || []).map((value) => value / 100), points: viz.points.map((point) => ({ ...point, value: point.value / 100 })) });

function miniBars(doc, rawViz) {
  const viz = faceViz(rawViz);
  const box = el(doc, 'figure', null, 'mx-ch__viz');
  // A threshold line (viz.lines, positive values) is on the same scale as the bars, drawn across each column's upper half.
  const lines = (viz.lines || []).filter((value) => value > 0);
  const max = Math.max(...viz.points.map((point) => Math.abs(point.value)), ...lines, 0.0001);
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
    for (const value of lines) {
      const mark = el(doc, 'span', null, 'mx-ch__mark');
      mark.style.bottom = `${(value / max * 100).toFixed(1)}%`;
      up.append(mark);
    }
    col.append(value, up, down, el(doc, 'span', point.x, 'mx-ch__x'));
    plot.append(col);
  }
  box.append(plot, el(doc, 'figcaption', viz.caption, 'mx-ch__cap'));
  return box;
}

// v59.70 (X bookmarks #4): credit tiers in their own recorded range — the 10~90th percentile band, the median tick and
// today's dot, each row on its own scale (CCC sits near 9%, investment grade under 1%). A credit tier's level is a spread
// (FRED OAS in percent): it prints in the face unit through credit-units.js spreadFace ("3.65%p"), never as "3.65%".
const rangeNow = (range) => (range.display ? range.now.toFixed(1) : spreadFace(range.now * 100));
function rangeBands(doc, model) {
  const box = el(doc, 'figure', null, 'mx-ch__range');
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', `${model.label || '스프레드 기록 범위'}, ${model.since}: ${model.ranges.map((range) => `${range.label} ${rangeNow(range)} (기록의 ${range.pct}% 위치)`).join(', ')}`);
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
    row.append(el(doc, 'span', range.label, 'mx-ch__range-label'), track, el(doc, 'span', range.display || `${rangeNow(range)} · ${range.pct}%`, 'mx-ch__range-val'));
    box.append(row);
  }
  box.append(el(doc, 'figcaption', `${model.since} 기록, 띠는 하위 10%~상위 10%, 세로선은 중간값`, 'mx-ch__cap'));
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

// The three tanks behind the funding gauge on one scale (the largest level): reserves, the Treasury account and the
// reverse repo, each with its date and four-week change; a tank the producer has not published reads 수집 대기.
function tankBars(doc, tanks) {
  const box = el(doc, 'figure', null, 'mx-ch__tanks');
  const max = Math.max(...tanks.map((tank) => tank.value || 0), 0.0001);
  box.setAttribute('role', 'img');
  box.setAttribute('aria-label', `자금 탱크: ${tanks.map((tank) => `${tank.label} ${tank.text}${tank.change ? `, ${tank.change}` : ''}`).join('; ')}`);
  for (const tank of tanks) {
    const row = el(doc, 'div', null, `mx-ch__tank${tank.low ? ' is-low' : ''}${tank.value == null ? ' is-waiting' : ''}`);
    const track = el(doc, 'span', null, 'mx-ch__tank-track');
    const fill = el(doc, 'span', null, 'mx-ch__tank-fill');
    fill.style.width = `${tank.value == null ? 0 : Math.max(1, tank.value / max * 100).toFixed(1)}%`;
    track.append(fill);
    row.append(el(doc, 'span', tank.label, 'mx-ch__tank-label'), track, el(doc, 'span', `${tank.text}${tank.change ? ` · ${tank.change}` : ''}`, 'mx-ch__tank-val'));
    box.append(row);
  }
  box.append(el(doc, 'figcaption', '준비금 · TGA · 역레포 잔액 (같은 눈금)', 'mx-ch__cap'));
  return box;
}

// The release and leading-indicator cards behind a chapter, built when its raw-table fold first opens.
function cardsFold(doc, chapter, cards) {
  const makers = (chapter.indicators || []).map((id) => cards?.get(id)).filter(Boolean);
  if (!makers.length) return null;
  const fold = kindFold(doc, 'raw-table', `발표 지표 ${makers.length}개 — 발표값과 추이`, () => { const grid = el(doc, 'div', null, 'macro-stat-grid'); grid.append(...makers.map((make) => make())); return [grid]; });
  fold.classList.add('macro-group-fold');
  fold.dataset.fold = chapter.id;
  return fold;
}

function chapterCard(doc, root, chapter, { research = null, funding = null, oilNote = null, cards = null } = {}) {
  const card = el(doc, 'article', null, 'mx-ch');
  card.dataset.chapter = chapter.id;
  const head = el(doc, 'div', null, 'mx-ch__head');
  head.append(el(doc, 'h3', chapter.title, 'mx-ch__title'), el(doc, 'span', chapter.question, 'mx-ch__q'));
  card.append(head);
  // What to watch next is the chapter's own next release (or 매일 for a market gauge), under its name.
  // The owner writes spreads in bp; the face prints them in %p (face-terms.js faceCreditTerms).
  // A chapter's own watch (a release of its topic or a cadence, macro-chapters.js `next`): not the day's one 다음 확인.
  if (chapter.next) card.append(el(doc, 'p', `${WATCH_NAME}: ${faceCreditTerms(chapter.next)}`, 'mx-ch__watch'));
  // The factor's verdict: the axis row itself (state, reason, flip, gauge, the 시장 상태 chart and the branches it tests).
  for (const axis of chapter.heads || []) {
    const row = axisRow(doc, axis, root);
    row.classList.add('mx-ch__axis');
    card.append(row);
  }
  // What the state means for stocks: credit's one reconciling sentence, else the chapter's clause (state word first when
  // the chapter has no axis row of its own).
  const said = chapter.read || chapter.soWhat;
  if (said) {
    const chip = !chapter.heads?.length && chapter.chip ? headWords(chapter)[0] : null;
    const line = el(doc, 'p', null, 'mx-ch__sowhat');
    if (chip) line.append(el(doc, 'span', chip.text, `sx-chip sx-chip--sm sx-chip--${chip.tone}`), doc.createTextNode(' '));
    line.append(doc.createTextNode(faceCreditTerms(said)));
    card.append(line);
  }
  // Why the credit verdict is what it is (credit-reading.js creditReading: a level at the top of its record that is still
  // 중립 says so), the sentence 시장 이야기 prints for the same judgement.
  if (chapter.reading && chapter.reading !== said) card.append(el(doc, 'p', faceCreditTerms(chapter.reading), 'mx-ch__reading'));
  // The chapter's own rule judgements are the bridges under the head.
  const chips = verdictChips(doc, (chapter.verdicts || []).map((verdict) => ({ ...verdict, label: faceUnits(verdict.label) })));
  if (chips) {
    if (chapter.heads?.length) chips.prepend(el(doc, 'span', '판정 이유', 'mx-ch__bridge-label'));
    card.append(chips);
  }
  const body = el(doc, 'div', null, 'mx-ch__body');
  const text = el(doc, 'div', null, 'mx-ch__text');
  // 안 A: the latest numbers, not the sentence the chapter assembles on them (chapter.mean); the condition that changes the
  // read stays below as 바뀌는 조건.
  text.append(el(doc, 'p', faceCreditTerms(chapter.now), 'mx-ch__now'));
  // today's move of this chapter's gauges and what moved with it (market-day ledger).
  if (chapter.today?.text) {
    const today = el(doc, 'p', null, `mx-ch__today is-${chapter.today.rank}`);
    today.append(el(doc, 'strong', `${chapter.today.label || '최근 거래일'} `), doc.createTextNode(faceCreditTerms(chapter.today.text)));
    text.append(today);
  }
  if (chapter.ladder) text.append(ladderBar(doc, chapter.ladder));
  if (chapter.tanks) text.append(tankBars(doc, chapter.tanks));
  if (chapter.relations) {
    const go = el(doc, 'button', `${chapter.relations.label} →`, 'flow-next-link');
    go.type = 'button';
    Object.assign(go.dataset, { action: 'showPage', arg: chapter.relations.page, view: chapter.relations.view });
    text.append(go);
  }
  body.append(miniBars(doc, chapter.viz), text);
  const next = el(doc, 'dl', null, 'mx-ch__next');
  if (chapter.calendar) next.append(el(doc, 'dt', '겹치는 날'), el(doc, 'dd', chapter.calendar));
  // The rule that flips the chapter's judgement is a rule paragraph (DESIGN §4 매크로: "규칙 설명문은 방법 폴드"): the
  // method fold under the next release, titled for what it holds.
  const flipFold = chapter.flip ? kindFold(doc, 'method', chapter.heads?.length ? '근거가 바뀌는 조건' : '판정이 바뀌는 조건', () => [el(doc, 'p', chapter.flip, 'ind-method__text')]) : null;
  if (flipFold) flipFold.classList.add('mx-ch__flip');
  // One topic shows at a time (이전/다음 and the 요약 rows pick it), so its numbers are on the face instead of behind a fold.
  const fold = el(doc, 'div', null, 'mx-ch__more');
  const rows = el(doc, 'dl', null, 'mx-ch__detail');
  for (const [label, value] of chapter.detail) rows.append(el(doc, 'dt', label), el(doc, 'dd', faceCreditTerms(value)));
  if (chapter.today?.report) rows.append(el(doc, 'dt', '관련 보도'), el(doc, 'dd', `${chapter.today.report.title} (${chapter.today.report.date.slice(5).replace('-', '/')})`));
  fold.append(el(doc, 'h4', '숫자', 'mx-ch__more-title'));
  if (chapter.ranges) fold.append(el(doc, 'p', faceUnits(chapter.ranges.line), 'mx-ch__range-line'), rangeBands(doc, chapter.ranges));
  fold.append(rows, ...chapterResearch(doc, chapter, research, funding));
  // The head axis's whole observation table and the official cards are the chapter's raw table.
  // Its 판정 기준 row is a rule paragraph, so the table is a raw-table fold, not face text.
  for (const axis of chapter.heads || []) fold.append(kindFold(doc, 'raw-table', `${axis.title} 관측값과 판정 기준`, () => [axisRawGroup(doc, axis, axis.id === 'commodities' && oilNote ? [['브렌트·WTI 비교', oilNote]] : [])]));
  // A judgement still waiting on its series is a raw-table row, never a face line.
  if (chapter.waitingRows?.length) {
    fold.append(kindFold(doc, 'raw-table', '아직 판정에 쓰지 않는 자료', () => {
      const list = el(doc, 'dl', null, 'mx-ch__detail mx-ch__waiting');
      for (const [label, value] of chapter.waitingRows) list.append(el(doc, 'dt', label), el(doc, 'dd', value));
      return [list];
    }));
  }
  const cardFold = cardsFold(doc, chapter, cards);
  if (cardFold) fold.append(cardFold);
  card.append(body, ...(chapter.calendar ? [next] : []), ...(flipFold ? [flipFold] : []), fold);
  return card;
}

// The 요약 view's list of chapter heads, grouped by the screen's question: each chapter's name, the state word of the axis it
// owns (or its own rule judgement when it owns no axis) and why — the axis's reason row, or the chapter's latest numbers
// when it owns no axis; a row opens its topic.
// The chips a head row shows: its axes' states, else its own first rule judgement. The page headline counts these rows.
const TONE = Object.freeze({ favorable: 'good', burden: 'warn' });
// A chain word (oil, dollar) leads even where the chapter also owns an axis row, so the chip and its clause agree.
const headWords = (chapter) => (chapter.chip ? [{ text: `${chapter.chip.label} ${STATE_LABELS[chapter.chip.state] || STATE_LABELS.unknown}`, tone: TONE[chapter.chip.state] || 'neutral' }]
  : chapter.heads?.length ? chapter.heads.map((axis) => ({ text: `${axis.title} ${axis.stateLabel || STATE_LABELS.unknown}`, tone: TONE[axis.state] || 'neutral' }))
  : chapter.verdicts?.length ? chapter.verdicts.slice(0, 1).map((verdict) => ({ text: `${verdict.name} ${verdict.label}`, tone: verdict.tone || 'neutral' }))
    : chapter.waiting ? [{ text: '판정 수집 대기', tone: 'neutral' }] : []);

// The name a burden row takes in the headline's list: the topic, or — when the row shows a neutral chip beside the
// burden one (금리: "금리 중립" and "통화정책 부담") — the burden chip's own subject, so the list does not call a
// neutral axis a burden ("…물가·금리·달러가 증시에 부담" above a card reading "금리 중립").
function burdenName(chapter) {
  const words = headWords(chapter);
  const warn = words.filter((word) => word.tone === 'warn');
  if (warn.length && warn.length < words.length) return warn[0].text.replace(/\s+\S+$/, '');
  return topicName(chapter.title).split(' · ')[0];
}

function headList(doc, model, open) {
  const nodes = [];
  for (const group of model.groups) {
    const chapters = model.chapters.filter((chapter) => chapter.group === group.id);
    if (!chapters.length) continue;
    const list = el(doc, 'ul', null, 'mx-heads');
    for (const chapter of chapters) {
      const item = el(doc, 'li');
      const button = el(doc, 'button', null, 'mx-heads__row');
      button.type = 'button';
      button.dataset.chapter = chapter.id;
      button.append(el(doc, 'span', topicName(chapter.title), 'mx-heads__name'));
      for (const word of headWords(chapter)) button.append(el(doc, 'span', word.text, `sx-chip sx-chip--sm sx-chip--${word.tone}`));
      // State + one clause (DESIGN §1.2): what the state means for stocks; the value behind it is the row's hover and the
      // topic view's (a figure per row put 20 numbers on the 요약 face).
      const reasons = (chapter.heads || []).map((axis) => [axis.title, axis.headline || '']).filter(([, value]) => value);
      const value = reasons.length ? reasons.map(([title, text]) => (reasons.length > 1 ? `${title} ${text}` : text)).join(' · ') : String(chapter.now || '').split(' · ')[0];
      const why = chapter.soWhat || value;
      if (why) button.append(el(doc, 'span', why, 'mx-heads__reason'));
      if (chapter.soWhat && value) button.title = value;
      button.addEventListener('click', () => open(chapter.id));
      item.append(button);
      list.append(item);
    }
    nodes.push(el(doc, 'h3', group.title, 'mx-heads__group'), list);
  }
  return nodes;
}

export function renderMacroChapters({ documentRef: doc, root, events = [] }) {
  const top = doc?.querySelector?.('#page-macro .mk-macro-top');
  if (!top) return null;
  let section = doc.getElementById('macro-chapters');
  const day = root?.[MARKET_DAY.key] || null;
  // Every render hands this to four loads; their arrivals fold into one repaint of the newest render.
  const again = coalescedRepaint(top, 'macro-chapters', () => renderMacroChapters({ documentRef: doc, root, events }));
  if (root && !day) refreshSharedArtifact(root, MARKET_DAY).then(({ changed }) => { if (changed) again(); }).catch(() => {});
  // The heads read the interpretation the screen already built (macro read axes, the 시장 상태 volatility axis, the index
  // revisions); before it exists the chapters show without heads.
  const interpretation = root ? latestMarketInterpretation(root) : null;
  const axes = [...(interpretation?.macroRead?.axes || []), interpretation?.macroRead?.volatilityHead].filter(Boolean);
  const nowMs = Date.now();
  // The funding chain's request covers the researched rows too (one joined request per artifact).
  if (root) requestFundingChain(root, again);
  const funding = root ? fundingChainFor(root) : null;
  const research = Object.fromEntries(Object.entries(CHAPTER_RESEARCH).map(([id, groups]) => [id, researchReferenceView(root, { groups })]));
  // The oil and dollar words are the transmission chain's (macro-board.js builds it before the chapters).
  const chain = root?.__aioMacroChain || null;
  const model = buildMacroChapters({ macroHistory: root?._aioMacroHistory || null, history: root?._aioHistory || [], events, day, axes, earnings: earningsTiltOf(interpretation?.indexEarnings), nowMs, chain, research: research.credit || null, schedules: root?.AIO_MACRO_OFFICIAL_SCHEDULES || {} });
  if (!model.available) { section?.remove(); return null; }
  const key = [root?._aioMacroHistory?.generatedAt, chain?.lead || '', day?.generatedAt, (root?._aioHistory || []).at?.(-1)?.date, events.map((event) => `${event.id}:${event.date}`).join(','),
    ...Object.values(research).map(researchSignature), funding?.said?.text || '', axes.map((axis) => `${axis.id}:${axis.state}:${axis.asOf || ''}`).join(','),
    interpretation?.indexEarnings?.asOf || '', root?._aioServerMacro?.generatedAt || root?._aioServerMacro?._generatedAt || '',
    new Date(nowMs).toISOString().slice(0, 10)].join('|');
  const headsHost = doc.getElementById('macro-axes');
  if (section?.dataset.signature === key) return section;
  if (!section) {
    section = el(doc, 'section', null, 'briefing-block macro-section mx-chapters');
    section.id = 'macro-chapters';
    section.setAttribute('aria-labelledby', 'macro-chapters-title');
    top.after(section);
  }
  const grid = el(doc, 'div', null, 'mx-chapters__grid is-single');
  // 2026-12-02 (DESIGN §1.8): no chip row of topics (it ran sideways on a phone). The 요약 rows open a topic here; inside,
  // a topic steps to the one before and after it.
  const names = model.chapters.map((chapter) => topicName(chapter.title));
  const pick = (id, { focus = false } = {}) => {
    root.__aioMacroTopic = id;
    [...grid.children].forEach((card) => { card.hidden = card.dataset.chapter !== id; if (!card.hidden && focus) card.querySelector('.mx-ch__title')?.focus?.({ preventScroll: true }); });
  };
  root.__aioMacroTopicPick = (id) => pick(id);
  const cards = root ? indicatorCards(doc, root) : null;
  const oilNote = interpretation?.macroRead?.oil?.sentence || null;
  model.chapters.forEach((chapter, index) => {
    const card = chapterCard(doc, root, chapter, { research: research[chapter.id] || null, funding, oilNote, cards });
    card.querySelector('.mx-ch__title')?.setAttribute('tabindex', '-1');
    card.querySelector('.mx-ch__head')?.append(el(doc, 'span', `${index + 1}/${model.chapters.length}`, 'mx-ch__pos'));
    // The topic before and after, so a reader goes through them in order.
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
  const title = el(doc, 'h2', '주제별로 보기', 'sr-only');
  title.id = 'macro-chapters-title';
  const reopen = keepOpenFolds(section);
  section.replaceChildren(title, grid);
  reopen();
  pick(model.chapters.some((chapter) => chapter.id === root.__aioMacroTopic) ? root.__aioMacroTopic : model.chapters[0].id);
  // 요약: the heads in question order; a row switches to 주제별 on that topic. The headline counts the same rows: a row is a
  // burden when any chip it shows is (DESIGN §3, "매크로 요인 n개 중 부담 m개").
  if (headsHost) {
    const open = (id) => {
      doc.querySelector('#page-macro > .page-views > [data-view="topics"]')?.click?.();
      pick(id, { focus: true });
      section.scrollIntoView?.({ block: 'start' });
    };
    headsHost.classList.remove('regime-quality-board');
    headsHost.replaceChildren(...headList(doc, model, open));
    const shown = model.chapters.filter((chapter) => model.groups.some((group) => group.id === chapter.group));
    const burden = shown.filter((chapter) => headWords(chapter).some((word) => word.tone === 'warn'));
    root.__aioMacroTally = { total: shown.length, burden: burden.length, names: burden.map(burdenName) };
    const heading = doc.getElementById('macro-axes-title');
    if (heading) heading.textContent = `증시에 주는 영향 — 매크로 요인 ${shown.length}개`;
    paintMacroHead(doc, root);
  }
  markFrame(section, 'macro.chapters');
  section.dataset.signature = key;
  return section;
}
