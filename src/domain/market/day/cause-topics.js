// What a move's linked reports are about, as ledger data: one topic of a fixed table, said in plain words, with the report
// that names it and the stocks and groups it touches. The ledger's builder (facts.js buildMarketDay) stamps it on a move
// fact as `cause: { topic, word, plainKo, reportId, tickers, groups }`; a reader of an older ledger derives the same
// record from the links (causeOf). The topic is the one most of the linked headlines name, table order on a tie; a move
// whose headlines name none carries no cause. 12/3: bitcoin −12.3% under "Bitcoin Tumbles on Fears AI Could Crack Crypto"
// and "Anthropic, others support US post-quantum encryption guidance" → 양자 암호 위험; 12/4 bitcoin −14% under "AI advances
// spread anxiety about the security of cryptocurrencies" → 암호화폐 보안 우려; Salesforce under "sinks 10% on weak
// earnings and revenue forecast" → 다음 분기 전망 부진.
// Each topic carries the side it pushes the prices it touches (`side`: -1 down, +1 up, 0 either way): a topic never
// explains a move the other way (12/4: "AI 업계 소식" named the reason of NVDA −7.8% and of the S&P 500 alike). A
// generic topic (`generic`: "AI 기업들의 새 소식") is a subject the wires ran on, never the reason of a move.

// [id, pattern, short word (a row's reason), plain clause (the narrative's), groups the topic touches, side, generic,
//  kinds (the move facts a company's own topic explains; every move kind when absent)]
import { withAndParticle } from '../../content/korean-particle.js';
import { resolveMarketCalendarSession } from '../session/market-calendar.js';
import { etWallClockToMs } from '../../briefing/et-clock.js';

export const CAUSE_TOPICS = Object.freeze([
  // 12/4: "Bitcoin tumbles below $50,000 as AI advances spread anxiety about the security of cryptocurrencies" and
  // "Bitcoin Continues Slide on Mounting Encryption-Security Concerns" matched no topic and left bitcoin −14% unexplained.
  // The AI-security case first: its headlines name security, not quantum ("Encryption-Security" also names encryption).
  ['crypto-security', /security of (?:crypto|bitcoin|blockchain)|encryption[- ]security|(?:crypto|bitcoin)(?:currency|currencies)?['’]?s?\s+security|암호\s?보안/i, '암호화폐 보안 우려', 'AI 발전이 암호화폐의 보안을 무너뜨릴 수 있다는 우려', Object.freeze(['theme:crypto']), -1],
  ['quantum', /quantum|post-quantum|encryption|crack(?:s|ing)?\s+(?:crypto|bitcoin|encryption)|양자|암호\s?(?:해독|위험)/i, '양자 암호 위험', '양자 컴퓨터가 암호를 풀 수 있다는 우려', Object.freeze(['theme:crypto']), -1],
  ['guidance-weak', /\b(?:weak|soft|disappointing|cuts?|lowers?|below)\b[^.]{0,40}\b(?:forecast|guidance|outlook)\b|\b(?:forecast|guidance|outlook)\b[^.]{0,30}\b(?:disappoints?|misses|falls short|below)\b|전망[^.]{0,10}(?:부진|하향|실망)/i, '다음 분기 전망 부진', '다음 분기 전망이 기대에 못 미침', Object.freeze([]), -1],
  // 12/10: S&P 500 −2.9% the session after a Fed hike, on a firm CPI and AI funding fears ("Nvidia stock sinks 5% as chips,
  // neoclouds take a hit amid hawkish Fed, financing worries", "U.S. Stocks Slide on Inflation, Nvidia, AI Funding Fears",
  // "Caterpillar Shares Drop as Nscale Pause Raises AI Trade Fears") matched no topic: NVDA carried no cause and the indices
  // took the one topic a mover had (양자 암호 위험, from the crypto group). The market-wide reasons are topics of their own;
  // a rate or inflation topic pushes stocks down and the dollar and yields up (RATE_SIDE_UP below).
  ['ai-funding', /\b(?:AI|data[- ]cent(?:er|re)s?)\s+(?:financing|funding)\b|\b(?:financing|funding)\s+(?:fears?|worr(?:y|ies)|concerns?|risks?|strains?|stress)\b|\b(?:paus(?:es?|ed|ing)|halts?|halted|cancels?|cancell?ed|delays?|delayed)\b[^.]{0,40}\bdata[- ]cent(?:er|re)|\bdata[- ]cent(?:er|re)s?\b[^.]{0,40}\b(?:pause|halt|cancel|delay)|\bNscale\b|자금\s?조달\s?(?:우려|불안|위험)|데이터\s?센터[^.]{0,20}(?:중단|취소|연기)/i, 'AI 자금 조달 우려', 'AI 설비 투자에 들어갈 돈을 구하기 어려워진다는 우려', Object.freeze(['theme:ai_infra', 'theme:semiconductor']), -1],
  ['rate-hike', /\brate[- ]hikes?\b|\bhawkish\b|\b(?:fed|fomc)\b[^.]{0,30}\b(?:hikes?|raises? rates|tighten\w*)\b|\bhigher[- ]for[- ]longer\b|금리\s?인상|매파|긴축\s?(?:우려|기조)/i, '금리 인상 우려', '연준이 금리를 더 올릴 수 있다는 우려', Object.freeze([]), -1],
  ['inflation', /\bCPI\b|\b(?:sticky|hot|firm|stubborn)\b[^.]{0,20}\binflation\b|\binflation\b[^.]{0,30}\b(?:fears?|worr(?:y|ies)|concerns?|weighs?|rattles?|angst)\b|\b(?:slide|fall|drop|tumble)s?\b[^.]{0,20}\bon inflation\b|물가\s?(?:우려|부담|충격)|인플레이션\s?(?:우려|부담)/i, '물가 우려', '물가가 쉽게 내려오지 않는다는 우려', Object.freeze([]), -1],
  ['guidance-strong', /\b(?:raises?|lifts?|boosts?|(?<!rate[- ])hikes?|strong)\b[^.]{0,40}\b(?:forecast|guidance|outlook|view)\b|전망[^.]{0,10}상향/i, '전망 상향', '회사가 앞으로의 매출 전망을 올림', Object.freeze([]), 1],
  // A report that a large customer of the AI chain sells less than expected (12/4: "WSJ reports OpenAI fourth-quarter
  // revenue weakness", "OpenAI Reportedly Fell Short of Its Sales Target", "OpenAI Slowdown Hits Tech Sentiment"): a
  // report on its revenue, not a results release.
  ['ai-revenue', /\b(?:openai|anthropic)\b[^.]{0,60}\b(?:revenue|sales)\b[^.]{0,30}\b(?:weak(?:ness)?|worr(?:y|ies)|short(?:fall)?|miss(?:es)?|slow(?:down|ing)?|decline)|\b(?:openai|anthropic)\b[^.]{0,30}\b(?:slowdown|fell short|falls short)|오픈\s?AI[^.]{0,20}(?:매출|실적)[^.]{0,10}(?:부진|둔화|감소|미달)|오픈\s?AI[^.]{0,10}둔화/i, '오픈AI 매출 부진', '오픈AI 매출이 기대에 못 미친다는 보도', Object.freeze(['theme:ai_infra', 'theme:semiconductor']), -1],
  // A company's own credit stress (12/4: "Oracle's five-year CDS widens to new peak, bond yield hits record high").
  ['credit-stress', /\bCDS\b|credit[- ]default swaps?|\bbond (?:yields?|spreads?)\b[^.]{0,30}\b(?:record|peak|widen\w*|soar\w*|jump\w*)|신용부도스와프|부도\s?위험/i, '신용 위험 확대', '회사의 부도 위험 지표가 높아졌다는 보도', Object.freeze([]), -1, false, Object.freeze(['stock-move'])],
  ['export-control', /export (?:control|curb|ban)s?|chip (?:curbs?|exports?) to china|수출\s?(?:통제|규제)/i, '중국 수출 통제', '중국으로의 AI 칩 수출 통제', Object.freeze(['theme:semiconductor']), -1],
  ['ai-industry', /\banthropic\b|\bopenai\b|trainium|\bchatgpt\b|\bclaude\b|앤스로픽|앤트로픽|오픈AI/i, 'AI 업계 소식', 'AI 기업들의 새 소식', Object.freeze(['theme:ai_infra']), 0, true],
  ['liquidation', /liquidat|leverag(?:e|ed) (?:unwind|flush)|청산/i, '레버리지 청산', '빚을 낸 매수 포지션이 한꺼번에 정리됨', Object.freeze([]), -1],
  ['etf-flows', /\betfs?\b[^.]{0,40}\b(?:outflows?|inflows?|redemptions?)\b|ETF[^.]{0,20}(?:유출|유입)/i, 'ETF 자금 유출입', 'ETF로 드나든 자금', Object.freeze([]), 0],
  ['regulation', /\bsec\b|regulat|crackdown|\bban\b|규제|단속/i, '규제', '규제 소식', Object.freeze([]), -1],
  ['hack', /\bhack(?:ed|ers?)?\b|exploit|stolen|해킹|탈취/i, '해킹', '해킹 소식', Object.freeze([]), -1]
]);

const textOf = (row) => `${row?.title || ''} ${row?.titleKo || ''}`;
const topicRow = (topic) => CAUSE_TOPICS.find(([id]) => id === topic) || null;

// The words of the other polarity around a topic's own words. A headline that says the opposite of the topic's side
// ("OpenAI revenue hits a new record", "inflation cools", "Fed signals rate cut") does not name that worry, and a
// headline that says both ("record sales, slower growth") is held: it names no one direction, so it is no cause.
// Read on the original English title only: a translation is the thing being checked, not the evidence.
const AGAINST_WORDS = Object.freeze({
  'ai-revenue': /\b(?:revenue|sales)\b[^.]{0,40}\b(?:records?|beats?|tops?|surg\w*|soar\w*|jump\w*|doubl\w*|tripl\w*|rises?|rising|climb\w*|strong|new high)\b|\b(?:record|strong|surging|soaring)\b[^.]{0,20}\b(?:revenue|sales)\b/i,
  'guidance-weak': /\b(?:raises?|lifts?|boosts?|strong|above)\b[^.]{0,30}\b(?:forecast|guidance|outlook)\b|\b(?:forecast|guidance|outlook)\b[^.]{0,30}\b(?:beats?|tops?|above)\b/i,
  'guidance-strong': /\b(?:weak|soft|disappointing|cuts?|lowers?|below)\b[^.]{0,40}\b(?:forecast|guidance|outlook)\b|\b(?:forecast|guidance|outlook)\b[^.]{0,30}\b(?:disappoints?|misses|falls short|below)\b/i,
  inflation: /\b(?:cool(?:er|ing|s)?|soft(?:er)?|eas(?:es|ing)|slow(?:s|ing|er)|tame|benign)\b[^.]{0,25}\b(?:inflation|CPI)\b|\b(?:inflation|CPI)\b[^.]{0,30}\b(?:cool\w*|eases?|easing|slows?|slowing|fades?|softer|tame|below (?:forecasts?|expectations|estimates))\b/i,
  'rate-hike': /\brate[- ]cuts?\b|\bdovish\b|\b(?:hikes?|hawkish)\b[^.]{0,20}\b(?:fears?|bets?|worr(?:y|ies))\s+(?:ease|fade|recede)/i
});
/** Whether `row` names `topic`: its pattern matches and no word of the other polarity stands around it. */
export function namesTopic(topic, row) {
  const entry = topicRow(topic);
  if (!entry || !entry[1].test(textOf(row))) return false;
  const against = AGAINST_WORDS[topic];
  return !(against && against.test(String(row?.title || '')));
}
/** The side a topic pushes the prices it touches: -1, +1, or 0 (either way); 0 for an unknown topic. */
export const topicSide = (topic) => topicRow(topic)?.[5] || 0;
/** Whether a topic's side contradicts a move of `change` (a down topic under a rise is no reason of it). */
// The prices a rate or inflation worry pushes up while it pushes stocks down: the dollar and yields.
const RATE_TOPICS = new Set(['rate-hike', 'inflation']);
const RATE_SIDE_UP = new Set(['dxy', 'usdjpy', 'usdkrw', 'tnx', 'us2y', 'us10y', 'us30y']);
export const topicAgainst = (topic, change, asset = null) => {
  const side = topicSide(topic) * (asset && RATE_TOPICS.has(topic) && RATE_SIDE_UP.has(asset) ? -1 : 1);
  return !!side && Number.isFinite(change) && change !== 0 && Math.sign(change) !== side;
};

/**
 * The linked headlines' topic: { topic, word, plainKo, groups, headline } (the headline the row's 보도 link opens), or null
 * when none names one. The quantum headline 12/3 also names Anthropic: the topic most headlines share wins, table order on
 * a tie. A generic topic is never a cause; with `change`, a topic whose side contradicts the move is passed over.
 */
export function causeTopicOf(headlines, { change = null, kind = null, asset = null } = {}) {
  const rows = onePerStory((Array.isArray(headlines) ? headlines : []).filter((row) => row?.title || row?.titleKo));
  const hits = CAUSE_TOPICS.map(([topic, , word, plainKo, groups, , generic, kinds], order) => ({ topic, word, plainKo, groups, generic, kinds, order, rows: rows.filter((row) => namesTopic(topic, row)) }))
    .filter((hit) => hit.rows.length && !hit.generic && !topicAgainst(hit.topic, change, asset) && (!hit.kinds || !kind || hit.kinds.includes(kind)));
  // The topic the heaviest reports name: each naming headline counts by its news score (a wire's market recap outweighs
  // a stock note), the count and then table order on a tie. 12/10: one headline each named 양자 암호 위험, 금리 인상 우려
  // and AI 자금 조달 우려 under the S&P 500, and table order alone made the first the reason of a −2.9% session.
  const weightOf = (hit) => hit.rows.reduce((sum, row) => sum + (Number(row.score) || Number(row.materiality) || 1), 0);
  for (const hit of hits) hit.weight = weightOf(hit);
  const [top, second] = hits.sort((a, b) => b.weight - a.weight || b.rows.length - a.rows.length || a.order - b.order);
  if (!top) return null;
  const byWeight = (a, b) => (Number(b.score) || 0) - (Number(a.score) || 0) || (b.materiality || 0) - (a.materiality || 0) || String(b.at || '').localeCompare(String(a.at || ''));
  const headline = [...top.rows].sort(byWeight)[0];
  // A second topic the same leading report names beside the first ("amid hawkish Fed, financing worries") is said with
  // it: the report gave two reasons and the record keeps both (`also`), the first deciding groups and side.
  const paired = second && second.rows.includes(headline) ? second : null;
  return { topic: top.topic, word: paired ? `${withAndParticle(top.word)} ${paired.word}` : top.word, plainKo: top.plainKo, groups: top.groups, headline, ...(paired ? { also: paired.topic } : {}) };
}

// A report can explain a session's move only when it came out before that session closed: a Korean close (06:30Z) is not
// explained by a US story of the same date, and a recap written after the US close retells the move rather than causing
// it (it stays linked to the move as a related report, never as its cause). The US close is the calendar's, early closes
// included (13:00 ET the day after Thanksgiving); an asset that trades all day closes at the end of its UTC date.
const KR_CLOSE_UTC = 'T06:30:00Z';
const KR_ASSETS = new Set(['kospi', 'kosdaq', 'usdkrw']);
const ALL_DAY_ASSETS = new Set(['btc', 'eth']);
/** The latest publication time a report can have and still be a reason of `fact`'s move (ms), or null for no limit. */
export function causeDeadline(fact) {
  if (!fact?.date || !Number.isFinite(Date.parse(`${fact.date}T12:00:00Z`))) return null;
  const kr = KR_ASSETS.has(fact.asset) || /\.K[SQ]$/.test(String(fact.subjects?.[0] || ''));
  if (kr) return Date.parse(`${fact.date}${KR_CLOSE_UTC}`);
  if (ALL_DAY_ASSETS.has(fact.asset)) return Date.parse(`${fact.date}T00:00:00Z`) + 24 * 3600000;
  const session = resolveMarketCalendarSession({ market: 'US', date: fact.date });
  const [hour, minute] = String(session.status === 'open' ? session.close : '16:00').split(':').map(Number);
  return etWallClockToMs(fact.date, [hour, minute]);
}
// …and only when it came out after the session before had closed: 12/10's S&P 500 (−2.9%) was linked to a 12/9 report of
// a crypto rally. The weekday before (a holiday is not walked: that only narrows the window by a day), at that market's close.
const US_CLOSE_UTC = 'T20:00:00Z';
/** The earliest publication time a report can have and still be a reason of `fact`'s move (ms), or null for no limit. */
export function causeOpening(fact) {
  if (!fact?.date || !Number.isFinite(Date.parse(`${fact.date}T12:00:00Z`))) return null;
  let cursor = Date.parse(`${fact.date}T12:00:00Z`) - 86400000;
  while ([0, 6].includes(new Date(cursor).getUTCDay())) cursor -= 86400000;
  const kr = KR_ASSETS.has(fact.asset) || /\.K[SQ]$/.test(String(fact.subjects?.[0] || ''));
  return Date.parse(`${new Date(cursor).toISOString().slice(0, 10)}${kr ? KR_CLOSE_UTC : US_CLOSE_UTC}`);
}
// A report with no known publication time is never a cause: it could be weeks old or written after the close. A
// date-only stamp (a company memo's "[12-11]") stands for that whole day, so it is in time only when the whole day is.
export const inTime = (row, deadline, opening = null) => {
  const at = Date.parse(row?.at || '');
  if (!Number.isFinite(at)) return false;
  const last = row?.dateOnly ? at + 24 * 3600000 - 1 : at;
  return (deadline == null || last <= deadline) && (opening == null || at >= opening);
};

// One story counts once: the same address (query and fragment aside) or the same title carried twice — a fresh row and
// the held copy of it, or one wire syndicated under two feeds — is one report, the first kept.
const storyKey = (row) => {
  const link = String(row?.src?.link || row?.link || '').trim().toLowerCase().replace(/[?#].*$/, '').replace(/\/+$/, '');
  return link || String(row?.title || row?.titleKo || '').trim().toLowerCase().replace(/\s+/g, ' ');
};
export function onePerStory(rows) {
  const seenLinks = new Set(), seenTitles = new Set();
  return (Array.isArray(rows) ? rows : []).filter((row) => {
    const link = storyKey({ src: row?.src, link: row?.link });
    const title = String(row?.title || '').trim().toLowerCase().replace(/\s+/g, ' ');
    if ((link && seenLinks.has(link)) || (title && seenTitles.has(title))) return false;
    if (link) seenLinks.add(link);
    if (title) seenTitles.add(title);
    return true;
  });
}

/**
 * The cause record of one move fact from the ledger's headlines linked to it (`links`: { from, to }), or null. `tickers`
 * are the move's own subjects and the companies the naming headlines name; `groups` the topic's. A headline published
 * after the move's session (causeDeadline) and a topic against the move's side are not its cause.
 */
export function causeRecord(fact, facts, links) {
  if (!fact?.id) return null;
  const linked = new Set((Array.isArray(links) ? links : []).filter((link) => link?.to === fact.id).map((link) => link.from));
  if (!linked.size) return null;
  const deadline = causeDeadline(fact);
  const headlines = (Array.isArray(facts) ? facts : []).filter((row) => row?.kind === 'headline' && linked.has(row.id) && inTime(row, deadline, causeOpening(fact)));
  const found = causeTopicOf(headlines, { change: Number.isFinite(fact.change) ? fact.change : null, kind: fact.kind, asset: fact.asset || null });
  if (!found) return null;
  const naming = onePerStory(headlines).filter((row) => namesTopic(found.topic, row));
  const tickers = [...new Set([...(fact.subjects || []), ...naming.flatMap((row) => row.subjects || [])])].filter((sym) => !String(sym).startsWith('@'));
  return { topic: found.topic, word: found.word, plainKo: found.plainKo, reportId: found.headline.id, tickers, groups: [...found.groups], ...(found.also ? { also: found.also } : {}) };
}

/** A move fact's cause: the one the ledger stamped (not a generic topic an older ledger stamped), else the record its links give. */
export const causeOf = (day, fact) => {
  const stamped = fact?.cause;
  if (stamped && !topicRow(stamped.topic)?.[6] && !topicAgainst(stamped.topic, fact?.change)) return stamped;
  return causeRecord(fact, day?.facts, day?.links);
};

const INDEX_CAUSE_ASSETS = Object.freeze(['spx', 'ndx']);
/**
 * The session's index cause, the one every screen quotes (오늘, 브리핑, 종목, 한국, 뉴스): the S&P 500's ledger cause, else
 * the Nasdaq 100's — { word, topic, change, asset } or null when the ledger names none.
 */
export function sessionIndexCause(day, asOf = day?.sessions?.us) {
  const facts = Array.isArray(day?.facts) ? day.facts : [];
  for (const asset of INDEX_CAUSE_ASSETS) {
    const fact = facts.find((row) => row?.kind === 'price' && row.asset === asset && row.date === asOf && Number.isFinite(row.change));
    const cause = fact ? causeOf(day, fact) : null;
    if (cause?.word) return { word: cause.word, topic: cause.topic || null, change: fact.change, asset };
  }
  return null;
}
