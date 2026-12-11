// The session's top reported story for 브리핑's face: the highest-ranked story of the important-news pick (news-picks.js
// pickImportantNews over the rolling pool, the same pick and order 뉴스's 중요 뉴스 reads) that the day ledger ties to one
// of the session's lead moves (leadLinkedNews: a headline fact linked to a lead price, stock or group move by subject or
// member). Shown once, as a report with its date, never as the fact of why. 12/10: the Nvidia / chips / financing-worries
// report, tied to the lead NVDA move. Pure; loads with 브리핑's report chunk.
import { rollingNewsPool, pickImportantNews, leadLinkedNews, weightedSubjectNews, newsSubjectOf, ledgerHeadlinesOf } from './news-picks.js';
import { groupNewsStories } from '../news/stories.js';

/**
 * `news`: the completed bundle (data.json news), `later`: the scored articles after its cut, `day`: market-day.json,
 * `asOf`: the US session. { title, date, link, source } or null when the ledger is of another session or ties none.
 */
export function topCitedStory({ news = [], later = [], day = null, asOf = null } = {}) {
  if (!day || !asOf || day.sessions?.us !== asOf) return null;
  const linked = leadLinkedNews(day);
  const picks = pickImportantNews(groupNewsStories(rollingNewsPool(news, later)), 5, { linked, weighted: weightedSubjectNews(day), subject: newsSubjectOf(day) });
  const top = picks.find((story) => linked(story));
  if (!top) return null;
  const fact = ledgerHeadlinesOf(day)(top).find((row) => row?.date) || null;
  const title = String(fact?.titleKo || top.titleKo || top.title || '').trim();
  return title ? { title, original: top.title || '', date: fact?.date || asOf, link: top.link || null, source: top.source || null } : null;
}
