// A headline the producer could not translate (titleKoFailed) on a Korean face: told as the day ledger's event of its
// company within a day and a half of it ("AMD 웨이모 계약·제휴", company-events.js EVENT_WORDS), else as the event the
// reader already knows it is about (`fallback`, e.g. "세일즈포스 실적 발표"). The original stays on the hover. The same
// rule as 뉴스's card title (news.js ledgerEventTitle), here for the components that cannot import a page.
import { EVENT_WORDS, COMPANY_EVENT_KIND, companyEventKind } from '../market/day/company-events.js';
import { causeTopicOf } from '../market/day/cause-topics.js';

const EVENT_REACH_MS = 36 * 3600 * 1000;
const HANGUL = /[가-힣]/;
const FALL = /\b(?:falls?|fell|slides?|slid|slumps?|tumbles?|sinks?|sank|drops?|dropped|plunges?|plunged|sell-?off|retreats?)\b/i;
const RISE = /\b(?:rises?|rose|jumps?|jumped|surges?|surged|soars?|soared|rall(?:y|ies|ied)|climbs?|climbed)\b/i;

/** The ledger's event title for an untranslated `item` of its lead issuer (`issuers[0]`, the company its title names
 * first), or ''. A partner it also names is not the event's company (Snowflake's results read as 마이크로소프트's, 12/3). */
export function ledgerEventTitle(day, item, issuers = []) {
  if (!day || !item?.titleKoFailed || HANGUL.test(item?.titleKo || '')) return '';
  const at = Date.parse(item.pubDate || item.publishedAt || '');
  // Only the event the headline itself is about (its detected kind): 12/4 "Nvidia shares slide as OpenAI revenue worries
  // hit chip stocks" printed as "엔비디아 아마존 계약·제휴", the company's other event of the day.
  const kind = companyEventKind({ title: item.title || '' });
  if (!kind) return '';
  const fact = (Array.isArray(day.facts) ? day.facts : []).find((row) => row?.kind === COMPANY_EVENT_KIND && row.subjects?.[0] === issuers[0] && row.event === kind
    && (!Number.isFinite(at) || Math.abs(Date.parse(`${row.date}T21:00:00Z`) - at) <= EVENT_REACH_MS));
  if (!fact || !EVENT_WORDS[fact.event]) return '';
  return `${fact.label} ${fact.counterparty?.name ? `${fact.counterparty.name}${fact.unconfirmed ? '(미확인)' : ''} ` : ''}${EVENT_WORDS[fact.event]}`;
}

/**
 * The title a Korean face prints: `shown` when it reads Korean, else the ledger's event, else `fallback`, else the
 * headline's detected kind (company-events.js) on its named companies ("메타 계약·제휴 보도"; `names` symbol → Korean
 * name) or what it reports ("반도체·AI 주가 하락 보도"), else `shown` — the original, which the face marks untranslated.
 * A title that would say only its kind ("반도체·AI 해외 보도", "엔비디아 관련 해외 보도") is a placeholder, never a headline
 * (reason-text.js isKindOnlyReason, the rule a reason cell prints by): 12/11 뉴스 › 속보 printed it twice as headlines.
 */
export function koreanFaceTitle(shown, { day = null, item = null, issuers = [], fallback = '', names = {}, topic = '' } = {}) {
  if (HANGUL.test(shown || '')) return shown;
  const ledger = ledgerEventTitle(day, { ...item, titleKoFailed: true }, issuers) || fallback;
  if (ledger) return ledger;
  const who = issuers.map((symbol) => names?.[symbol]).filter(Boolean).slice(0, 2).join('·');
  const title = item?.title || shown;
  const kind = companyEventKind({ title });
  // What the headline reports, in the ledger's topic words (cause-topics.js: "오픈AI 매출 부진"), else the way its price went.
  const about = causeTopicOf([{ title }])?.word || (FALL.test(title) ? '주가 하락' : RISE.test(title) ? '주가 상승' : '');
  const what = kind && EVENT_WORDS[kind] ? EVENT_WORDS[kind] : about;
  if (!what) return shown;
  return who ? `${who} ${what} 보도` : `${topic ? `${topic} ` : ''}${about || what} 보도`;
}
