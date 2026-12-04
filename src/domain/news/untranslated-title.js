// A headline the producer could not translate (titleKoFailed) on a Korean face: told as the day ledger's event of its
// company within a day and a half of it ("AMD 웨이모 계약·제휴", company-events.js EVENT_WORDS), else as the event the
// reader already knows it is about (`fallback`, e.g. "세일즈포스 실적 발표"). The original stays on the hover. The same
// rule as 뉴스's card title (news.js ledgerEventTitle), here for the components that cannot import a page.
import { EVENT_WORDS, COMPANY_EVENT_KIND, companyEventKind } from '../market/day/company-events.js';

const EVENT_REACH_MS = 36 * 3600 * 1000;
const HANGUL = /[가-힣]/;

/** The ledger's event title for an untranslated `item` of one of `issuers`, or ''. */
export function ledgerEventTitle(day, item, issuers = []) {
  if (!day || !item?.titleKoFailed || HANGUL.test(item?.titleKo || '')) return '';
  const at = Date.parse(item.pubDate || item.publishedAt || '');
  const fact = (Array.isArray(day.facts) ? day.facts : []).find((row) => row?.kind === COMPANY_EVENT_KIND && issuers.includes(row.subjects?.[0])
    && (!Number.isFinite(at) || Math.abs(Date.parse(`${row.date}T21:00:00Z`) - at) <= EVENT_REACH_MS));
  if (!fact || !EVENT_WORDS[fact.event]) return '';
  return `${fact.label} ${fact.counterparty?.name ? `${fact.counterparty.name}${fact.unconfirmed ? '(미확인)' : ''} ` : ''}${EVENT_WORDS[fact.event]}`;
}

/**
 * The title a Korean face prints: `shown` when it reads Korean, else the ledger's event, else `fallback`, else the
 * headline's detected kind (company-events.js) on its named companies ("메타 계약·제휴 보도"; `names` symbol → Korean
 * name), else the companies or `topic` with "해외 보도", else `shown`. The card keeps the original under it.
 */
export function koreanFaceTitle(shown, { day = null, item = null, issuers = [], fallback = '', names = {}, topic = '' } = {}) {
  if (HANGUL.test(shown || '')) return shown;
  const ledger = ledgerEventTitle(day, { ...item, titleKoFailed: true }, issuers) || fallback;
  if (ledger) return ledger;
  const who = issuers.map((symbol) => names?.[symbol]).filter(Boolean).slice(0, 2).join('·');
  const kind = companyEventKind({ title: item?.title || shown });
  if (who) return `${who} ${kind && EVENT_WORDS[kind] ? `${EVENT_WORDS[kind]} ` : '관련 해외 '}보도`;
  return topic ? `${topic} 해외 보도` : shown;
}
