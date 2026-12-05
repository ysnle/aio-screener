// 포트폴리오: under a held stock's row, the one short line that says why it moved, in 종목 머리's words — the cause owner is
// stock-read-lead.js stockCauseLine (the report, else the ledger's attributed headline, else the ledger's company event in
// 오늘's words, else the Korean headline about the move), so NVDA reads "의회 청문회·AI 칩 규제·조사" here as on 오늘 and 종목.
// The line is the session, the move and at most REASON_MAX characters of the cause, the link on a headline phrase only. A
// headline published after a close the company reported after is about the report, not the move (holding-moves.js).
// Holdings never leave this call: nothing is logged, cached or written.
import { el } from './dom.js';
import { companyMoveRow, safeUrl } from './move-news.js';
import { headlineText } from '../../state/selectors/company-move.js';
import { afterCloseReport, holdingReason } from '../../domain/portfolio/holding-moves.js';
import { stockCauseLine, holdingCauseText } from '../../domain/entity/stock-read-lead.js';
import { koreanFaceTitle } from '../../domain/news/untranslated-title.js';
import { EVENT_BRIEFS, EARNINGS_CALENDAR, MARKET_DAY } from '../../data/artifact-registry.js';

/** The cause phrase is cut to this many characters (the full text is the hover). */
export const REASON_MAX = 40;
const cut = (text) => (text.length > REASON_MAX ? `${text.slice(0, REASON_MAX - 1).trim()}…` : text);

/**
 * The table row of `symbol`'s cause, or null when there is nothing to say. `move`: the ledger's move fact (holding-moves.js),
 * else `change` and `session`: the row's own session change.
 */
export function holdingCauseRow(doc, root, store, { symbol, move = null, change = null, session = null, colSpan }) {
  if (!doc || !symbol) return null;
  const day = root?.[MARKET_DAY.key] || null;
  const briefs = root?.[EVENT_BRIEFS.key] || null, calendar = root?.[EARNINGS_CALENDAR.key] || null;
  const basis = move?.date || session || day?.sessions?.[/\.K[SQ]$/i.test(symbol) ? 'kr' : 'us'] || null;
  const pct = Number.isFinite(move?.change) ? move.change : Number.isFinite(change) ? change : null;
  if (!basis) return null;
  // The headline the page holds about the move, told in Korean (an English title with no Korean event stays off the face).
  const found = pct == null ? null : companyMoveRow(root, store, { symbol, name: move?.label || '', move: pct, session: basis });
  const hit = found ? holdingReason(found.headline, afterCloseReport(briefs, symbol, basis, { calendar })) : null;
  const said = hit ? koreanFaceTitle(headlineText(root, hit), { day, item: hit.row, issuers: [symbol] }) : '';
  const headline = /[가-힣]/.test(said) ? { text: said, href: hit.kind === 'telegram' ? hit.row?.url : hit.row?.link || hit.row?.url, title: hit.kind === 'telegram' ? '텔레그램 공개 채널, 앱이 확인한 사실이 아닙니다' : [hit.row?.source, hit.row?.title].filter(Boolean).join(', ') } : null;
  const cause = stockCauseLine({ symbol, session: basis, move: pct, briefs, calendar, ledger: day, afterHours: root?._aioAfterHours || null, headline });
  const text = holdingCauseText({ session: basis, move: pct, cause });
  if (!text) return null;
  const cell = el(doc, 'td');
  cell.colSpan = colSpan;
  const href = cause.kind === 'headline' ? safeUrl(cause.link?.href || '') : '';
  const phrase = el(doc, href ? 'a' : 'span', cut(text), 'pfp-cause-title');
  if (href) { phrase.href = href; phrase.target = '_blank'; phrase.rel = 'noopener noreferrer'; }
  phrase.title = cause.kind === 'headline' ? [cause.link?.title, text].filter(Boolean).join(', ') : text;
  cell.append(phrase);
  const tr = el(doc, 'tr', null, 'pfp-cause');
  tr.dataset.causeFor = symbol;
  tr.append(cell);
  return tr;
}
