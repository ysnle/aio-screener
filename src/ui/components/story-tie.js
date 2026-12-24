// A screen's tie to the market story, right above its AI reading: the screen's own sentence (screen-tie.js, its verdict
// beside the session's shape, or an opening line the screen owns — screen-story.js SCREEN_FACE) and the bridge clauses
// that join its blocks when they read against each other (bridges.js). The day's other clauses are the day narrative's
// (day-narrative.js); they fill the AI reading's place while it is empty (screen-reading.js `rule`), never this line.
import { screenFaceLine } from '../../domain/market/story/screen-story.js';
import { screenTieOf } from '../../domain/market/story/screen-tie.js';
import { dayNarrative, narrativeFor } from '../../domain/market/story/day-narrative.js';
import { bridgesFor } from '../../domain/market/story/bridges.js';
import { sessionAdvanceRatio } from '../../domain/market/story/session-shape.js';
import { headShareInputs, marketInterpretation } from '../../data/selectors/interpretation.js';
import { bridgeLinkButton, openingLine, readMarketOpening } from './market-story.js';
import { el } from './dom.js';
import { faceUnits } from '../../domain/content/face-terms.js';
import { MARKET_DAY, EVENT_BRIEFS, EARNINGS_CALENDAR } from '../../data/artifact-registry.js';

/**
 * Paints `#<screen>-story` (made on first use, before `#<screen>-screen-reading`). Returns { shown, rule }: whether a line
 * is shown, and the day narrative's clauses for the screen (the caller hands them to renderScreenReading as `rule`).
 * `context`: what only the page holds — `playbook` (테마와 섹터, 한국), `readings` (the index cards 기술적 분석 draws), `extra`
 * (lines of the screen's own, { id, label, said }, painted after its line), `bridge` (bridges.js inputs the page holds),
 * `headBefore` (an element id: the screen's line is the view's head sentence, DESIGN §6.1-1 — marked [data-headline] and
 * the block placed before that element, at the top of the view, instead of above the AI reading), `head` (the line is the
 * view's head and the page moves the block itself).
 */
export function renderStoryTie({ documentRef: doc, root, screen, context = {}, nowMs = Date.now() }) {
  const headAt = context.headBefore ? doc?.getElementById?.(context.headBefore) : null;
  const anchor = headAt || doc?.getElementById?.(`${screen}-screen-reading`);
  if (!anchor) return { shown: false, rule: [] };
  let host = doc.getElementById(`${screen}-story`);
  if (!host) {
    host = el(doc, 'section', null, 'story-tie');
    host.id = `${screen}-story`;
    host.setAttribute('aria-label', '시장 이야기');
    anchor.insertAdjacentElement('beforebegin', host);
  }
  let interpretation = null;
  try { interpretation = marketInterpretation(root); } catch (_) { interpretation = null; }
  const opening = readMarketOpening(root, interpretation);
  const inputs = interpretation?.inputs || {};
  const history = inputs.history || root?._aioHistory || [];
  const day = root?.[MARKET_DAY.key] || null;
  const tie = screenTieOf(screen, { opening, regime: interpretation?.regime || null, history,
    macroHistory: inputs.macroHistory || root?._aioMacroHistory || null, playbook: context.playbook || null, readings: context.readings || null, day });
  const face = screenFaceLine(screen, { opening, tie });
  const narrative = dayNarrative({ opening, day, regime: interpretation?.regime || null, briefs: root?.[EVENT_BRIEFS.key] || null, calendar: root?.[EARNINGS_CALENDAR.key] || null,
    nowMs, advanceRatio: opening?.available ? sessionAdvanceRatio(history, opening.asOf) : null, ...headShareInputs(root), bridge: context.bridge || {} });
  // `context.elsewhere`: bridge ids another block of the screen prints as its own reading (투자 심리's cooling clause is the
  // 가격 온도 block's line) — left out here unless it would leave the head empty.
  const held = bridgesFor(screen, narrative.input);
  const kept = held.filter((row) => !(context.elsewhere || []).includes(row.id));
  // A pair owned by another screen comes as its clause plus a link line to the owner (bridges.js owner/link).
  const bridges = (kept.length || face?.line ? kept : held).map((row) => {
    const line = el(doc, 'p', row.said, 'opening-line story-tie__bridge');
    const go = row.link ? bridgeLinkButton(doc, row.link) : null;
    if (go) line.append(doc.createTextNode(' '), go);
    return line;
  });
  // A screen with no line of its own (뉴스) heads with its first day clause; that clause then leaves the reading's stand-in.
  const clauses = narrativeFor(screen, narrative);
  const head = face?.line || (headAt && clauses.length ? { id: 'narrative', label: '', said: { text: clauses[0] } } : null);
  // The face reads rate moves in %p, not bp (face-terms.js faceUnits), head or not (매크로's tie printed "+29bp" with no
  // gloss); the claim keeps its bp figure for the AI.
  const shownHead = head ? { ...head, said: { ...head.said, text: faceUnits(head.said.text) } } : head;
  const faceNode = shownHead ? openingLine(doc, shownHead) : null;
  // `head`: the line is the view's head where the page places the block itself (금리와 환율 › 금리, market.js).
  // A short history can leave both the day narrative and the bridges empty.
  if (screen === 'breadth' && headAt && !faceNode && !bridges.length) {
    const axis = interpretation?.regime?.axes?.find((row) => row.id === 'breadth');
    const text = axis?.verdictLabel && axis.state !== 'unknown'
      ? `이동평균선 위 종목 비율로 본 시장 폭 판정은 ${axis.verdictLabel}입니다.`
      : '종목별 기록이 부족해 시장 폭을 판단하기 어렵습니다.';
    bridges.push(el(doc, 'p', text + ' 지수 흐름을 여러 종목이 받치는지 확인합니다.', 'opening-line'));
  }
  const lines = [...(faceNode ? [faceNode] : []), ...bridges, ...(context.extra || []).map((line) => openingLine(doc, line))];
  // Without a face line or a day clause (시장 폭 on a quiet day), the first bridge is the view's head.
  if (lines.length && (headAt || context.head)) lines[0].dataset.headline = '';
  // The line and its bridges are one block of the view (DESIGN §1 counts blocks): one body inside the host, so a bridge
  // never stands as a block of its own beside the head (시장 폭 on a phone measured 8 blocks with the bridge apart).
  // The host itself stays the static, height-held element (.page > .story-tie:empty).
  const body = lines.length ? el(doc, 'div', null, 'story-tie__body') : null;
  if (body) body.append(...lines);
  host.replaceChildren(...(body ? [body] : []));
  host.hidden = !lines.length;
  // The session the screen's own tie sentence reads (its day figures), so a line elsewhere that repeats them can step back.
  if (face?.line?.id === 'tie' && opening?.asOf) host.dataset.tieAsOf = opening.asOf; else delete host.dataset.tieAsOf;
  return { shown: !host.hidden, rule: !face && head ? clauses.slice(1) : clauses };
}
