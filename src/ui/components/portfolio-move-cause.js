// 포트폴리오: under a held stock's row, the one short line that says why it moved — "12/2 -3.2% 젠슨 황 깜짝 등장에 …"
// (the basis session, the move, at most REASON_MAX characters of the event, the link on the phrase only). The phrase is
// the report about that move by the rule the 종목 header uses (move-news.js), told in Korean (untranslated-title.js
// koreanFaceTitle). No report about the move, no line: a move with an unrelated headline beside it reads as a cause it is
// not. A company report after the session is what happened since and is the line in 종목 머리's wording
// (stock-report-tie.js reportCause: "12/2 장 마감 뒤 실적, 장전 -9.0%(12/3 22:05 체결)"); a headline published after
// that close is about the report, not the move (holding-moves.js holdingReason).
// Holdings never leave this call: nothing is logged, cached or written.
import { el } from './dom.js';
import { companyMoveRow, safeUrl } from './move-news.js';
import { headlineText } from '../../state/selectors/company-move.js';
import { afterCloseReport, holdingReason } from '../../domain/portfolio/holding-moves.js';
import { latestReportFor, reportCause } from '../../domain/entity/stock-report-tie.js';
import { koreanFaceTitle } from '../../domain/news/untranslated-title.js';
import { signedText } from '../../domain/shared/number.js';
import { EVENT_BRIEFS, EARNINGS_CALENDAR, MARKET_DAY } from '../../data/artifact-registry.js';

/** The event phrase is cut to this many characters (the full title is the link's hover). */
export const REASON_MAX = 40;
const cut = (text) => (text.length > REASON_MAX ? `${text.slice(0, REASON_MAX - 1).trim()}…` : text);

/** The table row for `move` (holding-moves.js) of `symbol`, or null when there is nothing to say. */
export function holdingCauseRow(doc, root, store, { symbol, move, colSpan }) {
  if (!doc || !symbol) return null;
  const day = root?.[MARKET_DAY.key] || null;
  const calendar = root?.[EARNINGS_CALENDAR.key] || null;
  const session = move?.date || day?.sessions?.[/\.K[SQ]$/i.test(symbol) ? 'kr' : 'us'] || null;
  const report = session ? reportCause(latestReportFor(root?.[EVENT_BRIEFS.key] || null, symbol), session, { calendar, afterHours: root?._aioAfterHours || null }) : null;
  const cell = el(doc, 'td');
  cell.colSpan = colSpan;
  if (report?.after) cell.append(el(doc, 'span', report.text, 'pfp-cause-title'));
  else if (move) {
    const head = el(doc, 'span', `${companyMoveRow(root, store, { symbol, name: move.label, move: move.change, session: move.date }).label} ${signedText(move.change, 1, '%')}`, 'pfp-cause-move');
    // The move and the phrase are spaced by the stylesheet (.pfp-cause-move margin), so the cell holds elements only.
    if (report) cell.append(head, el(doc, 'span', report.text, 'pfp-cause-title'));
    else {
      const hit = holdingReason(companyMoveRow(root, store, { symbol, name: move.label, move: move.change, session: move.date }).headline, afterCloseReport(root?.[EVENT_BRIEFS.key] || null, symbol, move.date, { calendar }));
      if (!hit) return null;
      const href = safeUrl(hit.kind === 'telegram' ? hit.row?.url : hit.row?.link || hit.row?.url);
      const full = koreanFaceTitle(headlineText(root, hit), { day, item: hit.row, issuers: [symbol] });
      if (!/[가-힣]/.test(full)) return null; // an English title with no Korean event stays off the face (종목 머리's rule)
      const phrase = el(doc, href ? 'a' : 'span', cut(full), 'pfp-cause-title');
      if (href) { phrase.href = href; phrase.target = '_blank'; phrase.rel = 'noopener noreferrer'; }
      phrase.title = [hit.kind === 'telegram' ? '텔레그램 공개 채널, 앱이 확인한 사실이 아닙니다' : hit.row?.source, full !== headlineText(root, hit) ? hit.row?.title : full].filter(Boolean).join(', ');
      cell.append(head, phrase);
    }
  } else return null;
  const tr = el(doc, 'tr', null, 'pfp-cause');
  tr.dataset.causeFor = symbol;
  tr.append(cell);
  return tr;
}
