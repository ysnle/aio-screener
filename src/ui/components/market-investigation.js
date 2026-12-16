// The market investigation on the face (src/data/server-investigation.js admits it). 오늘 owns it: the verdict first, then
// the model's few short paragraphs; the leads it followed, the documents behind each cause and what it could not confirm
// sit in one evidence fold (indicator-face.js FOLD_KINDS). 시장 상태 carries the verdict line and a link to 오늘. Shown only for the close the screen shows; otherwise the
// host is emptied and hidden (an empty place, no stand-in text). Text goes in as text.
import { serverInvestigation } from '../../data/server-investigation.js';
import { shortDate as md } from '../../domain/content/date-labels.js';
import { isPageClose, pendingCloseText } from '../../domain/market/session/page-close.js';
import { foldSummary, markFold } from './indicator-face.js';
import { AI_BLOCK_NAME } from '../../domain/content/display-names.js';
import { safeExternalHref } from '../knowledge/safe-external-link.js';
import { aiReadingParagraph } from './ai-reading-text.js';

const KIND_LABEL = Object.freeze({ price: '가격 자료', official: '공식 발표', news: '보도', inference: '추론' });

function el(doc, tag, className, textContent) {
  const node = doc.createElement(tag);
  if (className) node.className = className;
  if (textContent != null) node.textContent = textContent;
  return node;
}

function head(doc, investigation, history = null) {
  const row = el(doc, 'p', 'screen-reading__head');
  row.append(el(doc, 'span', 'screen-reading__tag', AI_BLOCK_NAME)); // one name for every AI block (display-names.js)
  // One date per page: the close shows only when it is not the one the topbar names; a kept earlier version always says so.
  const dated = !isPageClose(investigation.session.us);
  if (dated || investigation.retained) row.append(el(doc, 'span', 'screen-reading__basis', [dated ? `${md(investigation.session.us)} 종가 기준` : '', dated ? pendingCloseText(history) : '', investigation.retained ? '직전 검증본' : ''].filter(Boolean).join(' · ')));
  return row;
}

function evidenceFold(doc, investigation) {
  const fold = markFold(el(doc, 'details', 'aio-note-fold investigation__evidence'), 'evidence');
  fold.append(foldSummary(doc, 'evidence'));
  const list = el(doc, 'ul', 'aio-note-fold__text investigation__list');
  for (const lead of investigation.leads) list.append(el(doc, 'li', null, `단서: ${lead}`));
  for (const cause of investigation.causes) {
    const item = el(doc, 'li', null, `${KIND_LABEL[cause.kind]}${cause.outlet ? ` · ${cause.outlet}` : ''}${cause.date ? ` ${md(cause.date)}` : ''}: ${cause.claim}`);
    const causeHref = safeExternalHref(cause.url);
    if (causeHref) {
      const link = el(doc, 'a', null, ' 원문');
      link.setAttribute('aria-label', [cause.outlet, cause.claim, '원문 열기'].filter(Boolean).join(' · '));
      link.href = causeHref;
      link.rel = 'noopener noreferrer';
      link.target = '_blank';
      item.append(link);
    }
    list.append(item);
  }
  for (const unknown of investigation.unknowns) list.append(el(doc, 'li', null, `확인하지 못함: ${unknown}`));
  fold.append(list);
  return fold;
}

// 오늘's confirmed verdict line is read beside the admission rule (server-investigation.js confirmedVerdict).
export { confirmedVerdict } from '../../data/server-investigation.js';

/**
 * Paints `#briefing-investigation` (브리핑's 해설) for the close `basis`. Returns whether something is shown.
 * (There is no one-line 시장 상태 mode: no page carries a #signal-investigation host.)
 */
export function renderMarketInvestigation({ documentRef: doc, root, basis = null } = {}) {
  const host = doc?.getElementById?.('briefing-investigation');
  if (!host) return false;
  const investigation = basis ? serverInvestigation(root, { basis }) : null;
  if (!investigation) {
    host.replaceChildren();
    host.hidden = true;
    return false;
  }
  if (investigation.status === 'quiet') {
    host.replaceChildren(head(doc, investigation, root?._aioHistory), el(doc, 'p', 'screen-reading__text', `${md(investigation.session.us)} 미국 종가에서는 평소 변동 범위를 벗어난 움직임이나 바뀐 판정이 없어 따로 조사하지 않았습니다.`));
  } else {
    // The verdict and paragraphs are a face (ai-reading-text.js: %p, not bp); the evidence fold keeps the sources' words.
    host.replaceChildren(head(doc, investigation, root?._aioHistory), aiReadingParagraph(doc, investigation.verdict, 'screen-reading__text investigation__verdict'),
      ...investigation.paragraphs.map((text) => aiReadingParagraph(doc, text, 'screen-reading__text investigation__paragraph')), evidenceFold(doc, investigation));
  }
  host.hidden = false;
  return true;
}
