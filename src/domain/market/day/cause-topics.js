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
export const CAUSE_TOPICS = Object.freeze([
  // 12/4: "Bitcoin tumbles below $50,000 as AI advances spread anxiety about the security of cryptocurrencies" and
  // "Bitcoin Continues Slide on Mounting Encryption-Security Concerns" matched no topic and left bitcoin −14% unexplained.
  // The AI-security case first: its headlines name security, not quantum ("Encryption-Security" also names encryption).
  ['crypto-security', /security of (?:crypto|bitcoin|blockchain)|encryption[- ]security|(?:crypto|bitcoin)(?:currency|currencies)?['’]?s?\s+security|암호\s?보안/i, '암호화폐 보안 우려', 'AI 발전이 암호화폐의 보안을 무너뜨릴 수 있다는 우려', Object.freeze(['theme:crypto']), -1],
  ['quantum', /quantum|post-quantum|encryption|crack(?:s|ing)?\s+(?:crypto|bitcoin|encryption)|양자|암호\s?(?:해독|위험)/i, '양자 암호 위험', '양자 컴퓨터가 암호를 풀 수 있다는 우려', Object.freeze(['theme:crypto']), -1],
  ['guidance-weak', /\b(?:weak|soft|disappointing|cuts?|lowers?|below)\b[^.]{0,40}\b(?:forecast|guidance|outlook)\b|\b(?:forecast|guidance|outlook)\b[^.]{0,30}\b(?:disappoints?|misses|falls short|below)\b|전망[^.]{0,10}(?:부진|하향|실망)/i, '다음 분기 전망 부진', '다음 분기 전망이 기대에 못 미침', Object.freeze([]), -1],
  ['guidance-strong', /\b(?:raises?|lifts?|boosts?|hikes?|strong)\b[^.]{0,40}\b(?:forecast|guidance|outlook|view)\b|전망[^.]{0,10}상향/i, '전망 상향', '회사가 앞으로의 매출 전망을 올림', Object.freeze([]), 1],
  // A report that a large customer of the AI chain sells less than expected (12/4: "WSJ reports OpenAI fourth-quarter
  // revenue weakness", "OpenAI Reportedly Fell Short of Its Sales Target", "OpenAI Slowdown Hits Tech Sentiment"): a
  // report on its revenue, not a results release.
  ['ai-revenue', /\b(?:openai|anthropic)\b[^.]{0,60}\b(?:revenue|sales)\b[^.]{0,30}\b(?:weak(?:ness)?|worr(?:y|ies)|short(?:fall)?|miss(?:es)?|slow(?:down|ing)?|decline)|\b(?:openai|anthropic)\b[^.]{0,30}\b(?:slowdown|fell short|falls short)|\b(?:openai|anthropic)\b\s+revenue\b|오픈\s?AI[^.]{0,20}(?:매출|실적)[^.]{0,10}(?:부진|둔화|감소|미달)|오픈\s?AI[^.]{0,10}둔화/i, '오픈AI 매출 부진', '오픈AI 매출이 기대에 못 미친다는 보도', Object.freeze(['theme:ai_infra', 'theme:semiconductor']), -1],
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
/** The side a topic pushes the prices it touches: -1, +1, or 0 (either way); 0 for an unknown topic. */
export const topicSide = (topic) => topicRow(topic)?.[5] || 0;
/** Whether a topic's side contradicts a move of `change` (a down topic under a rise is no reason of it). */
export const topicAgainst = (topic, change) => { const side = topicSide(topic); return !!side && Number.isFinite(change) && change !== 0 && Math.sign(change) !== side; };

/**
 * The linked headlines' topic: { topic, word, plainKo, groups, headline } (the headline the row's 보도 link opens), or null
 * when none names one. The quantum headline 12/3 also names Anthropic: the topic most headlines share wins, table order on
 * a tie. A generic topic is never a cause; with `change`, a topic whose side contradicts the move is passed over.
 */
export function causeTopicOf(headlines, { change = null, kind = null } = {}) {
  const rows = (Array.isArray(headlines) ? headlines : []).filter((row) => row?.title || row?.titleKo);
  const hits = CAUSE_TOPICS.map(([topic, re, word, plainKo, groups, , generic, kinds], order) => ({ topic, word, plainKo, groups, generic, kinds, order, rows: rows.filter((row) => re.test(textOf(row))) }))
    .filter((hit) => hit.rows.length && !hit.generic && !topicAgainst(hit.topic, change) && (!hit.kinds || !kind || hit.kinds.includes(kind)));
  const top = hits.sort((a, b) => b.rows.length - a.rows.length || a.order - b.order)[0];
  if (!top) return null;
  const headline = [...top.rows].sort((a, b) => (b.materiality || 0) - (a.materiality || 0) || String(b.at || '').localeCompare(String(a.at || '')))[0];
  return { topic: top.topic, word: top.word, plainKo: top.plainKo, groups: top.groups, headline };
}

// A report can explain a session's move only when it came out before that session's next one opened: a Korean close
// (06:30Z) is not explained by a US story of the same date, and a recap after the US close still tells that close.
const KR_CLOSE_UTC = 'T06:30:00Z';
const KR_ASSETS = new Set(['kospi', 'kosdaq', 'usdkrw']);
/** The latest publication time a report can have and still be a reason of `fact`'s move (ms), or null for no limit. */
export function causeDeadline(fact) {
  if (!fact?.date) return null;
  const kr = KR_ASSETS.has(fact.asset) || /\.K[SQ]$/.test(String(fact.subjects?.[0] || ''));
  if (kr) return Date.parse(`${fact.date}${KR_CLOSE_UTC}`);
  // US close and its evening recaps: until the next US session's open (13:30Z the next day).
  return Date.parse(`${fact.date}T13:30:00Z`) + 24 * 3600000;
}
export const inTime = (row, deadline) => { const at = Date.parse(row?.at || ''); return deadline == null || !Number.isFinite(at) || at <= deadline; };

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
  const headlines = (Array.isArray(facts) ? facts : []).filter((row) => row?.kind === 'headline' && linked.has(row.id) && inTime(row, deadline));
  const found = causeTopicOf(headlines, { change: Number.isFinite(fact.change) ? fact.change : null, kind: fact.kind });
  if (!found) return null;
  const re = topicRow(found.topic)[1];
  const naming = headlines.filter((row) => re.test(textOf(row)));
  const tickers = [...new Set([...(fact.subjects || []), ...naming.flatMap((row) => row.subjects || [])])].filter((sym) => !String(sym).startsWith('@'));
  return { topic: found.topic, word: found.word, plainKo: found.plainKo, reportId: found.headline.id, tickers, groups: [...found.groups] };
}

/** A move fact's cause: the one the ledger stamped (not a generic topic an older ledger stamped), else the record its links give. */
export const causeOf = (day, fact) => {
  const stamped = fact?.cause;
  if (stamped && !topicRow(stamped.topic)?.[6] && !topicAgainst(stamped.topic, fact?.change)) return stamped;
  return causeRecord(fact, day?.facts, day?.links);
};
