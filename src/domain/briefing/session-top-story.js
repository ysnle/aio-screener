// The session's top reported story for 브리핑's face: the highest-ranked story of the important-news pick (news-picks.js
// pickImportantNews over the rolling pool, the same pick and order 뉴스's 중요 뉴스 reads) that the day ledger ties to one
// of the session's lead moves (leadLinkedNews: a headline fact linked to a lead price, stock or group move by subject or
// member). 뉴스 owns the story's headline; 브리핑 says the move it is tied to in the ledger's cause words (a stock's
// move-reason.js moveReason, the words 움직인 것 prints; another move's cause stamp, cause-topics.js causeOf; else the cause
// model's reason word, day-cause.js causeReasonWord) and links there. 12/10:
// the Nvidia / chips / financing-worries report, tied to the lead NVDA move. Pure; loads with 브리핑's report chunk.
import { rollingNewsPool, pickImportantNews, leadLinkedNews, weightedSubjectNews, newsSubjectOf, ledgerHeadlinesOf } from './news-picks.js';
import { groupNewsStories } from '../news/stories.js';
import { dayCause, causeReasonWord } from '../market/day/day-cause.js';
import { moveReason } from '../market/day/move-reason.js';
import { causeOf } from '../market/day/cause-topics.js';
import { groupShortName, groupSubjectName } from '../themes/group-name.js';

const MOVE_KINDS = new Set(['price', 'stock-move', 'group-move']);
/**
 * The lead move a ledger headline is tied to (subject or member link) and the ledger's words for why: { label, change,
 * word } or null.
 */
export function storyCause(day, headline) {
  if (!headline?.id) return null;
  const facts = new Map((Array.isArray(day?.facts) ? day.facts : []).map((fact) => [fact?.id, fact]));
  const move = (Array.isArray(day?.links) ? day.links : []).filter((link) => link.from === headline.id && (link.basis === 'subject' || link.basis === 'member'))
    .map((link) => facts.get(link.to)).find((fact) => fact && fact.rank === 'lead' && MOVE_KINDS.has(fact.kind));
  if (!move) return null;
  const row = dayCause(day, move.date).candidates.find((candidate) => candidate.id === headline.id);
  const stock = move.kind === 'stock-move' ? moveReason(day, move.subjects?.[0], { session: move.date, change: move.change }).word : '';
  const word = stock || causeOf(day, move)?.word || (row ? causeReasonWord(row) : '');
  return word ? { label: move.kind === 'group-move' ? groupSubjectName(move.label) : groupShortName(move.label || move.subjects?.[0]), change: Number.isFinite(move.change) ? move.change : null, word } : null;
}

/**
 * `news`: the completed bundle (data.json news), `later`: the scored articles after its cut, `day`: market-day.json,
 * `asOf`: the US session. { title, original, date, link, source, cause } or null when the ledger is of another session or
 * ties none; `cause` is storyCause's.
 */
export function topCitedStory({ news = [], later = [], day = null, asOf = null } = {}) {
  if (!day || !asOf || day.sessions?.us !== asOf) return null;
  const linked = leadLinkedNews(day);
  const picks = pickImportantNews(groupNewsStories(rollingNewsPool(news, later)), 5, { linked, weighted: weightedSubjectNews(day), subject: newsSubjectOf(day) });
  const top = picks.find((story) => linked(story));
  if (!top) return null;
  const fact = ledgerHeadlinesOf(day)(top).find((row) => row?.date) || null;
  const title = String(fact?.titleKo || top.titleKo || top.title || '').trim();
  return title ? { title, original: top.title || '', date: fact?.date || asOf, link: top.link || null, source: top.source || null, cause: storyCause(day, fact) } : null;
}
