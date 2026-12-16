// One rule for "does this headline tell what happened?". A question ("Why is Coherent stock surging today?"), a buy
// list, an explainer and an intraday check-in or live page comment on a day; they do not report its event. The news
// ranking marks questions and buy lists down (it keeps check-ins: they are the reading's context); the day ledger's cause
// model holds every one of these forms, so none of them is named a cause of the move.
const QUESTION = /\?(?:\s|$)/;
const LISTICLE_EN = /^\d+\s+.*\b(?:stocks?|picks?|etfs?)\b.*\bto \b(?:buy|own|hold|avoid)\b|\bshould you buy\b|\bis it (?:a good )?time to buy\b/i;
// An English title that opens on an interrogative, or names an intraday check-in, a live page or a watch list ("Stock
// Market Midday, Nov. 27"; a "rare midday statement" is an event and stays a report). A "Markets Wrap" title states the
// session's move and its cause, so it stays a report.
const EXPLAINER_EN = /^\b(?:why|what|how)\b|^here['’]s \b(?:why|what|how)\b|\b(?:stock market|markets?|stocks?) mid-?day\b|\bmid-?day \b(?:update|report|movers|recap|check|wrap)\b|\b(?:stock market today|live updates?|live coverage|(?:biggest|top|major) analyst calls(?=\s*[:：])|stocks? to watch)\b/i;
// A Korean title that asks or explains: "이유는", "왜", a question ending ("…일까", "…할까", "사야 하나"), "중간 점검".
const EXPLAINER_KO = /(?<![가-힣])(?:이유는|왜)(?![가-힣])|(?:일|을|할|릴|될|갈|볼|칠|낼|줄)까\s*[?？]?\s*$|(?<![가-힣])(?:사야|팔아야|해야)\s?하나\s*[?？]?\s*$|(?<![가-힣])중간\s?점검(?![가-힣])/;

/** A question headline: a question mark anywhere a word ends ("Buyer beware? Nvidia's…" too). */
export const isQuestionHeadline = (title) => QUESTION.test(String(title || ''));
/** A buy-list listicle ("5 AI stocks to buy now", "Should you buy…"). */
export const isListicleHeadline = (title) => LISTICLE_EN.test(String(title || ''));

/**
 * A headline that comments on the day rather than reporting an event: a question, a buy list, an explainer or an
 * intraday check-in, read on the English title and on its Korean translation.
 * @param {{title?: string, titleKo?: string}} headline
 */
export function isExplainerHeadline({ title = '', titleKo = '' } = {}) {
  const en = String(title || ''), ko = String(titleKo || '');
  return isQuestionHeadline(en) || isQuestionHeadline(ko) || isListicleHeadline(en) || EXPLAINER_EN.test(en.trim()) || EXPLAINER_KO.test(ko.trim());
}
