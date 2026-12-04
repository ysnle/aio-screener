// The report that named a company on the session of its move (news-picks.js headlineForCompany), over every report the
// page holds for that session: the news store, the intraday feed, the six-hour slots and the channel posts. One reader for
// 종목 머리, 오늘·브리핑's movers, 포트폴리오 and the chat's 연결 block, so they name the same headline. Moved unchanged from
// src/ui/components/move-news.js.
import { headlineForCompany } from '../../domain/briefing/news-picks.js';
import { selectNewsItems } from './news.js';
import { fixKoreanTerms } from '../../domain/briefing/headline-terms.js';

// Symbol → company name, rebuilt when SCREENER_DB arrives or changes — an empty map cached before the
// universe loaded kept name matching off for the whole session.
export function symbolNames(root) {
  const db = Array.isArray(root?.SCREENER_DB) ? root.SCREENER_DB : null;
  if (root?._aioSymNamesFor === db && root?._aioSymNames) return root._aioSymNames;
  const names = Object.fromEntries((db || []).filter((row) => row?.sym && row?.name).map((row) => [row.sym, row.name]));
  if (root) { root._aioSymNames = names; root._aioSymNamesFor = db; }
  return names;
}

// Every report a session's move can be matched against: the news store, the intraday feed and the six-hour slots.
export function sessionReports(root, store) {
  const timeline = root?._serverMarketTimeline || {};
  return {
    news: [...selectNewsItems(store?.getState?.() || {}), ...(Array.isArray(root?._serverNewsIntraday) ? root._serverNewsIntraday : []),
      ...(timeline.current?.headlines || []), ...(Array.isArray(timeline.slots) ? timeline.slots : []).flatMap((slot) => slot?.headlines || [])],
    telegram: Array.isArray(root?.AIO_TELEGRAM_CURRENT_ITEMS) ? root.AIO_TELEGRAM_CURRENT_ITEMS : [], signals: root?.AIO_TELEGRAM_SIGNALS || [],
    // The matcher a reader of these reports uses (earnings-summary.js reactionGap), handed with them.
    match: headlineForCompany
  };
}
export const aliasesOf = (root) => (sym) => [root?.AIO_TICKER_NAME_REGISTRY?.entries?.[sym]?.kr];

/** The headline's text as the screens print it: the channel fact, else the Korean display title with the fixed terms. */
export function headlineText(root, hit) {
  if (!hit) return '';
  if (hit.kind === 'telegram') return hit.text || '';
  let text = '';
  try { text = typeof root?.getDisplayTitle === 'function' ? root.getDisplayTitle(hit.row) : ''; } catch (_) { text = ''; }
  if (!/[가-힣]/.test(text) && /[가-힣]/.test(hit.row?.titleKo || hit.row?.ko_title || '')) text = hit.row.titleKo || hit.row.ko_title;
  return fixKoreanTerms(hit.row?.title, text || hit.row?.title || '');
}

/** The headline about one company's move on `session`, or null. */
export function companyMoveHeadline(root, store, { symbol, name = '', move, session }) {
  return headlineForCompany({ symbol, name: name || symbolNames(root)[symbol] || '', move, aliases: aliasesOf(root)(symbol) }, { session, ...sessionReports(root, store) });
}
