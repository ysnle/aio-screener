// The reason of one stock's move on one session, decided once: every screen that says why a stock moved (오늘's 왜 rows,
// 브리핑, 뉴스's 사건, 종목 머리, 포트폴리오, 기술적 분석's session line, 테마 상세) reads this owner. 12/4 NVDA −7.8% read
// "아마존 계약·제휴 소식에 내렸습니다" on seven screens: a channel-relayed deal was taken as the reason of a fall while the
// chips fell together (반도체 median −6.4%, 96% of members down) under the reports of weak OpenAI revenue.
// The rule, in order (a report of the company's own results is its caller's first: why-rows.js and stock-report-tie.js):
//   1. A reason never points against the move: an event or a reported topic has a side (a deal or a launch lifts, a
//      probe or a hearing weighs; cause-topics.js topicSide) and one that contradicts the move is only "같은 날 소식".
//      A reason fits the session too: a company event about a hearing the ledger dates to an earlier session is that
//      session's story.
//   2. When the stock's group moved the same way that session (a theme's group move: median past 2% with 70% of members
//      the same way; for a Korean listing its index past RULES.largeMove.attributionKospiPct), the reason is the group's
//      move and the group's cause (the ledger stamps it, cause-topics.js), unless the company's own reported story is
//      another topic and the stock moved at least as far as the group (12/4 Oracle −9.4%: its own CDS report).
//   3. Without a group move: the company's own reported topic, else its own events of the session.
//   4. Nothing: kind 'none' — no generic word stands in for a reason.
// Pure; figures stay with the callers' claims.
import { RULES } from '../../rules/thresholds.js';
import { moveVerb } from '../session/move-size.js';
import { marketOfSymbol } from '../session/session-time.js';
import { sectorLabel } from '../../screener/sector-label.js';
import { groupShortName, groupSubjectName, groupStocksName } from '../../themes/group-name.js';
import { withAndParticle } from '../../content/korean-particle.js';
import { directionOf } from '../../shared/number.js';
import { causeOf, topicAgainst } from './cause-topics.js';
import { COMPANY_EVENT_KIND, EVENT_WORDS, EVENT_TOPICS, eventShown } from './company-event-words.js';

/** The side each company event kind pushes its company's price: +1 up, -1 down, 0 either way. */
export const EVENT_SIDE = Object.freeze({ deal: 1, product: 1, regulatory: -1, results: 0, capital: 0, statement: 0, research: 0 });
/** Whether an expected side contradicts a move. */
export const sideAgainst = (side, change) => !!side && Number.isFinite(change) && change !== 0 && Math.sign(change) !== side;

const EVENT_ORDER = Object.freeze(['results', 'deal', 'product', 'capital', 'regulatory', 'statement', 'research']);
// An event is on a face when an article or a filing carries it or two independent channels repeat it (eventShown).
const shown = eventShown;
const upper = (sym) => String(sym || '').toUpperCase();
const RANK_GRADE = Object.freeze({ lead: 'large', major: 'ordinary', minor: 'ordinary', context: 'small' });
/** A group's or an index's name in a sentence: "AI 인프라/데이터센터" → "AI 인프라"; a sector in Korean; an asset-named group
 *  as its stocks ("크립토 관련주", themes/group-name.js). An index keeps its own label. */
const groupLabel = (fact) => (fact.kind === 'group-move' && String(fact.group || '').startsWith('sector:') ? sectorLabel(String(fact.group).slice(7)) : fact.label);
const shortName = (fact) => (fact.kind === 'group-move' ? groupSubjectName(groupLabel(fact)) : groupShortName(fact.label));
const HEARING = EVENT_TOPICS.find(([id]) => id === 'hearing')[1];

/**
 * The group a stock moved with on `session`: its theme's group move first (in the stock's own theme order), another theme
 * it is a member of, its sector; a Korean listing's index. Same way as `change` only. { fact, label, change, verb, relation }
 * or null. `relation`: 'more' | 'less' | 'about' (within RULES.sessionRead.partGapPp).
 */
export function groupOf(day, sym, change, session) {
  if (!Number.isFinite(change) || change === 0 || !session) return null;
  const facts = Array.isArray(day?.facts) ? day.facts : [];
  const way = Math.sign(change);
  const key = upper(sym);
  let fact = null;
  if (marketOfSymbol(key) === 'KR') {
    const asset = /\.KQ$/.test(key) ? 'kosdaq' : 'kospi';
    const index = facts.find((row) => row?.kind === 'price' && row.asset === asset && row.date === session && Number.isFinite(row.change));
    fact = index && Math.sign(index.change) === way && Math.abs(index.change) >= RULES.largeMove.attributionKospiPct ? index : null;
  } else {
    const own = facts.find((row) => row?.kind === 'stock-move' && upper(row.subjects?.[0]) === key && row.date === session);
    const groups = facts.filter((row) => row?.kind === 'group-move' && row.date === session && Number.isFinite(row.change) && Math.sign(row.change) === way && (row.members || []).map(upper).includes(key));
    const themeOrder = (own?.themes || []).map((id) => `theme:${id}`);
    const rank = (row) => { const at = themeOrder.indexOf(row.group); return at >= 0 ? at : String(row.group).startsWith('theme:') ? themeOrder.length : themeOrder.length + 1; };
    fact = groups.sort((a, b) => rank(a) - rank(b) || (b.materiality || 0) - (a.materiality || 0))[0] || null;
  }
  if (!fact) return null;
  const gap = Math.abs(change) - Math.abs(fact.change);
  const relation = Math.abs(gap) < RULES.sessionRead.partGapPp ? 'about' : gap > 0 ? 'more' : 'less';
  return { fact, id: fact.id, label: shortName(fact), stocks: fact.kind === 'group-move' ? groupStocksName(groupLabel(fact)) : shortName(fact), change: fact.change, verb: moveVerb(fact.change, RANK_GRADE[fact.rank] || 'ordinary'), relation };
}

/**
 * Why a group moved on `session`: the ledger's group move of `group` ('theme:ai_infra', 'sector:Technology') that went the
 * way `change` points, with the cause the ledger stamps on it — the fact and cause groupOf and moveReason give its members,
 * so 테마 요약, 테마 상세, 오늘 and 브리핑 name one cause for one group. { fact, cause, word } or null (no such move, or
 * one without a cause: the caller then says only what a member's own reason is, as that member's).
 */
export function groupReason(day, group, { session = day?.sessions?.us, change = null } = {}) {
  if (!group || !session || !Number.isFinite(change) || change === 0) return null;
  const fact = (Array.isArray(day?.facts) ? day.facts : []).find((row) => row?.kind === 'group-move' && row.group === group && row.date === session && Number.isFinite(row.change) && Math.sign(row.change) === Math.sign(change)) || null;
  const cause = fact ? causeOf(day, fact) : null;
  return cause?.word ? { fact, cause, word: cause.word } : null;
}

/**
 * Whether the whole US market moved the way `change` points on `session`: the S&P 500 split (indexSplit) went that way
 * with at least RULES.leadership.broadSectorCount of its sectors printing the same side (market-flow.js '업종 전반 하락').
 * 12/10: 11 of 11 sectors down after the Fed's hike — a chip's group move that day was the market's, not a chip story.
 */
export function marketWide(day, change, session = day?.sessions?.us) {
  const split = day?.indexSplit;
  if (!split || split.date !== session || !Number.isFinite(change) || change === 0 || !Number.isFinite(split.total) || Math.sign(split.total) !== Math.sign(change)) return false;
  const way = change > 0 ? 'up' : 'down';
  const same = (Array.isArray(split.sectors) ? split.sectors : []).filter((row) => directionOf(row?.change, 1) === way).length;
  return same >= RULES.leadership.broadSectorCount;
}

/**
 * Why a ledger price fact (an index, a rate, bitcoin) moved, as a sentence: its stamped or linked cause ("암호화폐 보안 우려
 * 보도에 내렸습니다."), the cause 브리핑's 왜 row gives the same fact. '' without one or with one against the move.
 */
export function factReasonSaid(day, fact) {
  if (!fact || !Number.isFinite(fact.change) || fact.change === 0) return '';
  const cause = causeOf(day, fact);
  if (!cause?.word || topicAgainst(cause.topic, fact.change, fact.asset)) return '';
  const way = fact.change < 0 ? '내렸' : '올랐';
  // A Korean index carrying the US session's cause (facts.js inheritCauses `follows`) is said as following that session.
  if (fact.cause?.follows?.market === 'us') return `${cause.word} 보도로 ${fact.change < 0 ? '하락' : '상승'}한 미국장을 따라 ${way}습니다.`;
  return `${cause.word} 보도에 ${way}습니다.`;
}

/**
 * The company's own events of the session as reason items, each with its side, in the face's words (the scheduled event's
 * label, else the counterparty and the event word, else the topic and the word): [{ label, who, side, stale }].
 */
export function eventItems(day, sym, session) {
  const facts = Array.isArray(day?.facts) ? day.facts : [];
  const key = upper(sym);
  const scheduled = facts.filter((row) => row?.kind === 'event' && upper(row.subjects?.[0]) === key && row.label);
  const today = scheduled.filter((row) => row.date === session);
  // A hearing the ledger holds as a scheduled event of an earlier session: the reports of it on this date retell it.
  const earlierHearing = scheduled.some((row) => row.date < session && HEARING.test(row.label));
  const kinds = new Map();
  for (const fact of facts) {
    if (fact?.kind !== COMPANY_EVENT_KIND || fact.date !== session || upper(fact.subjects?.[0]) !== key || !shown(fact)) continue;
    const row = kinds.get(fact.event) || { named: [], unnamed: false, topics: new Set(), stale: true };
    // An unconfirmed counterparty stays in the evidence (the ledger, 종목's 회사 소식), not on the face.
    if (fact.counterparty?.name && !fact.unconfirmed) row.named.push(fact.counterparty.name);
    else if (!fact.counterparty?.name) row.unnamed = true;
    const topic = EVENT_TOPICS.find(([id]) => id === fact.topic)?.[2];
    if (topic) row.topics.add(topic);
    const hearing = fact.topic === 'hearing' || fact.counterparty?.id === 'Congress';
    row.stale = row.stale && earlierHearing && hearing;
    kinds.set(fact.event, row);
  }
  const items = today.map((row) => ({ label: row.label, side: 0, stale: false }));
  // A scheduled event of the company (the hearing) stands for its regulatory company event, which reports the same thing.
  if (today.length) kinds.delete('regulatory');
  for (const kind of EVENT_ORDER.filter((name) => kinds.has(name))) {
    const row = kinds.get(kind);
    const side = EVENT_SIDE[kind] || 0;
    if (!row.named.length && !row.unnamed) continue;
    if (!row.named.length) {
      const about = [...row.topics].join('·');
      items.push({ label: about ? `${about} ${kind === 'regulatory' ? '규제·조사' : EVENT_WORDS[kind]}` : EVENT_WORDS[kind], kind, side, stale: row.stale });
      continue;
    }
    for (const name of [...new Set(row.named)]) items.push({ label: `${name} ${EVENT_WORDS[kind]}`, who: name, kind, side, stale: row.stale });
  }
  return items;
}

/**
 * Why `sym` moved `change` on `session`. `attributed`: the ledger's attributed report of the move with a Korean title
 * (day-cause.js moverCauses' entry: { title, word, said }), the company's own reported story when it has one.
 * @returns {{ kind: 'own'|'event'|'group'|'none', word: string, cause: object|null, group: object|null, items: object[], also: string[], attributed: object|null }}
 *   `word`: the reason in a few words ("신용 위험 확대 보도", "의회 청문회 규제·조사", "오픈AI 매출 부진 보도에 반도체 동반 급락");
 *   `items`: the event items that are the reason (kind 'event'); `also`: the session's other events, said as 같은 날 소식.
 */
export function moveReason(day, sym, { session = day?.sessions?.us, change = null, attributed = null } = {}) {
  const key = upper(sym);
  const facts = Array.isArray(day?.facts) ? day.facts : [];
  const move = facts.find((row) => row?.kind === 'stock-move' && upper(row.subjects?.[0]) === key && row.date === session) || null;
  const delta = Number.isFinite(change) ? change : move?.change;
  const empty = { kind: 'none', word: '', cause: null, group: null, items: [], also: [], attributed: null };
  if (!session || !Number.isFinite(delta)) return empty;
  // The company's own reported topic (not one it carries from its group: `via`), the side it points matching the move.
  const stamped = move ? causeOf(day, move) : null;
  const ownTopic = stamped && !stamped.via && !topicAgainst(stamped.topic, delta) ? stamped : null;
  const items = marketOfSymbol(key) === 'KR' ? [] : eventItems(day, key, session);
  const fits = items.filter((item) => !item.stale && !sideAgainst(item.side, delta));
  const group = groupOf(day, key, delta, session);
  const groupCause = group ? causeOf(day, group.fact) : null;
  const labels = (list) => list.map((item) => item.label);
  // An attributed report whose event points against the move (a deal under a fall) is no reason either.
  const reported = attributed?.word && !sideAgainst(EVENT_SIDE[attributed.event] || 0, delta) ? attributed : null;
  attributed = reported;
  const own = reported ? { word: reported.word, title: reported.title, reported: true } : ownTopic ? { word: `${ownTopic.word} 보도`, topic: ownTopic.topic } : null;
  if (group) {
    const distinct = own && (!groupCause || !own.topic || own.topic !== groupCause.topic) && Math.abs(delta) >= Math.abs(group.change);
    if (distinct) return { kind: 'own', word: own.word, cause: ownTopic, group, items: [], also: labels(items), attributed };
    // What the group move is said under (`lead`), never "뚜렷한 개별 소식 없이" over a fitting event of the stock's own
    // (12/10 NVDA -5.5% had a congressional probe and two financings) nor on a session the whole market moved together
    // (marketWide). The fitting event is named first, a side-matching one before a neutral one.
    const fit = fits.find((item) => item.side) || fits[0] || null;
    const wide = marketOfSymbol(key) !== 'KR' && marketWide(day, delta, session);
    const causes = [fit ? `${fit.label} 소식` : '', !groupCause && wide ? `시장 전반 ${delta < 0 ? '하락' : '상승'}` : ''].filter(Boolean);
    const lead = groupCause ? `${groupCause.word} 보도에` : causes.length ? `${causes.join('과 ')}에` : '뚜렷한 개별 소식 없이';
    const word = `${lead} ${group.label} 동반 ${group.verb}`;
    const rest = fit ? items.filter((item) => item !== fit) : items;
    return { kind: 'group', word, lead, market: wide, cause: groupCause, group, items: fit ? [fit] : [], also: labels(rest), attributed: null };
  }
  if (own) return { kind: 'own', word: own.word, cause: ownTopic, group: null, items: [], also: labels(items), attributed };
  // A neutral event (financing, a statement) or one of this side is the session's reason when nothing larger moved.
  // The first in the face's order is the reason; the others are the session's other items (외 n건).
  if (fits.length) return { kind: 'event', word: fits[0].label, cause: null, group: null, items: [fits[0]], also: labels(items.filter((item) => item !== fits[0])), attributed: null };
  return { ...empty, also: labels(items) };
}

/**
 * The reason as the clause a stock's head sentence ends with, after the session and the move ("12/4 -7.8%, …"):
 *   group  — "오픈AI 매출 부진 보도에 반도체 종목들과 함께 내렸습니다." / "뚜렷한 개별 소식 없이 코스피와 함께 내렸습니다."
 *   own    — "신용 위험 확대 보도에 내렸습니다."
 *   event  — "의회 청문회 규제·조사 소식에 내렸습니다."
 * '' for none. `way`: '내렸' | '올랐' | '보합이었'.
 */
export function reasonClause(reason, way) {
  if (!reason || reason.kind === 'none' || !way) return '';
  if (reason.kind === 'group') {
    // With the group, more or less than it (RULES.sessionRead.partGapPp): "반도체 종목들보다 더 내렸습니다".
    const name = reason.group.stocks || (reason.group.fact.kind === 'price' ? reason.group.label : `${reason.group.label} 종목들`);
    const how = reason.group.relation === 'more' ? `${name}보다 더 ${way}` : reason.group.relation === 'less' ? `${name}보다 덜 ${way}` : `${withAndParticle(name)} 함께 ${way}`;
    const lead = reason.lead || (reason.cause ? `${reason.cause.word} 보도에` : '뚜렷한 개별 소식 없이');
    return `${lead} ${how}습니다.`;
  }
  if (reason.kind === 'own') return `${reason.word}에 ${way}습니다.`;
  return `${reason.word} 소식에 ${way}습니다.`;
}
