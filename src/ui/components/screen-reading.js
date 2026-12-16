// The screen's AI reading (owner 2026-11-18, text architecture) — one or two open paragraphs right under its first verdict, with a small
// "AI 읽기" tag and the close it was written on. Shown only when the producer verified it and its basis is the close the
// screen shows now. Without one the place holds the day narrative's rule clauses for the screen (`rule`, day-narrative.js
// through story-tie.js), untagged — the screen still says what the day meant when the AI reading is empty — or, with
// none, the host is emptied and hidden. Text goes in as text.
import { serverScreenReading } from '../../data/server-screen-readings.js';
import { marketInterpretation } from '../../data/selectors/interpretation.js';
import { shortDate as md } from '../../domain/content/date-labels.js';
import { isPageClose, pendingCloseText } from '../../domain/market/session/page-close.js';
import { aiReadingParagraph } from './ai-reading-text.js';


/** Paints `#<screen>-screen-reading`. `shownBasis` defaults to the close the shared interpretation is on (the 시장 상태,
 * 시장 폭 and 매크로 verdicts all read that regime's asOf). `basisLabel` names what the date is when it is not a close
 * (뉴스: the 08:00 cut). Returns whether a reading is shown. */
export function renderScreenReading({ documentRef: doc, root, screen, shownBasis = undefined, basisLabel = '종가 기준', rule = [] } = {}) {
  const host = doc?.getElementById?.(`${screen}-screen-reading`);
  if (!host) return false;
  const reading = serverScreenReading(root, screen);
  let basis = shownBasis;
  if (basis === undefined && reading) { try { basis = marketInterpretation(root).regime?.asOf || null; } catch (_) { basis = null; } }
  // The chat hands over a screen's reading only on the close the screen shows (daily-readings.js reads this record).
  if (root && basis) { try { root._aioScreenReadingBasis = { ...(root._aioScreenReadingBasis || {}), [screen]: basis }; } catch (_) { /* a frozen root keeps the default test */ } }
  if (!reading || !basis || reading.basis !== basis) {
    const lines = (Array.isArray(rule) ? rule : []).filter(Boolean).map((text) => aiReadingParagraph(doc, text, 'screen-reading__text screen-reading__text--rule'));
    host.replaceChildren(...lines);
    host.hidden = !lines.length;
    return false;
  }
  // The tag row is the block's heading (h3), so the reading is one block with its paragraphs, not a paragraph per block.
  const head = doc.createElement('h3');
  head.className = 'screen-reading__head';
  const tag = doc.createElement('span');
  tag.className = 'screen-reading__tag';
  tag.textContent = 'AI 읽기';
  head.append(tag);
  // One date per page: the topbar names the close and 뉴스's subtitle its window, so the date stands here only when it
  // is a different close.
  if (basisLabel === '종가 기준' && !isPageClose(reading.basis)) {
    const when = doc.createElement('span');
    when.className = 'screen-reading__basis';
    // A close still arriving is named beside the older date (page-close.js pendingCloseText).
    when.textContent = [`${md(reading.basis)} ${basisLabel}`, pendingCloseText(root?._aioHistory)].filter(Boolean).join(' · ');
    head.append(when);
  }
  // The model's text is a face: its spreads and rate changes print in %p (ai-reading-text.js, one painter for AI blocks).
  const blocks = (reading.blocks || [reading.text]).map((text) => aiReadingParagraph(doc, text));
  if (blocks.length > 1) {
    const more = doc.createElement('details');
    more.dataset.foldKind = 'evidence';
    more.className = 'screen-reading__more';
    more.open = host.querySelector?.('.screen-reading__more')?.open === true;
    const summary = doc.createElement('summary');
    summary.textContent = 'AI 해석의 근거와 추가 설명';
    more.append(summary, ...blocks.slice(1));
    host.replaceChildren(head, blocks[0], more);
  } else host.replaceChildren(head, ...blocks);
  host.hidden = false;
  return true;
}
