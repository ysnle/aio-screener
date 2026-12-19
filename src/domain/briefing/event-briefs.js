// The market's biggest scheduled events — the FOMC decision and the earnings of a fixed
// market-mover list — each get a short brief built in Actions (scripts/fetch-event-briefs.mjs) from the primary source:
// the Fed statement, the company's 8-K/6-K Ex.99.1 on EDGAR, the DART 공정공시. This module is shared by the producer
// and the screens: the mover list, the number check that drops any figure the fetched source text does not contain,
// the DART preliminary-results table parser, and the selectors 오늘 and 종목 read.
export const EVENT_BRIEFS_SCHEMA = 'event-briefs.v1';

import { surprisePct } from '../shared/number.js';
import { MARKET_MOVERS, MOVER_BY_SYMBOL } from './market-movers.js';
import { isCloseSessionDate } from '../market/session/close-series.js';
import { shortDate } from '../content/date-labels.js';
import { kstMinute } from '../content/kst-stamp.js';
import { isIsoDay, hasLeadingIsoDay } from '../shared/session-date.js';
import { scaleEvidence, exhibitSegments, captionScaledValue, quoteTable } from './quote-scale.js';
import { provisionalWaiting, PROVISIONAL_WAITING } from './brief-read.js';
// The brief readers the session faces load on their own (brief-read.js); every existing import of them keeps working.
export { provisionalWaiting, revenueAmount, parseUsdAmount, parseUsdPerShare, FOREIGN_ISSUER_FORM, statedReportingCurrency, consensusComparable, epsComparisonBasis, figurePeriod, CONSENSUS_PERIOD, figureScope, consensusQuantityMatches, figureWithEstimate, figureSurprise, koreanReleaseText, RELEASE_QUALIFIER_LEFT, releaseSession, latestTradeWord, reportReaction, reportMoment, weekdayBefore } from './brief-read.js';

/** How many times a call or press-conference summary (or a report's reasons) is searched for before it is left as not found. */
export const CALL_SEARCH_MAX_ATTEMPTS = 4;
// v60.85 (owner 2026-12-02, MRVL 12/1): two searches 20 minutes apart, 1-2 hours after an after-close release, ran before the
// wires had written the call or the move up; both came back empty and nothing searched again. A search that finds nothing
// is retried on later runs of the 20-minute schedule after these gaps (3 h, then 6 h, then 12 h): four tries over about
// 23 hours after the first one, the last of them the next Korean morning.
export const SEARCH_RETRY_GAPS_MS = Object.freeze([3 * 3600000, 6 * 3600000, 12 * 3600000]);
/** Whether a search record ({ attempts, searchedAt, done }) is due for another try at `nowMs`. */
export function searchRetryDue(record, nowMs) {
  const attempts = record?.attempts || 0;
  if (record?.done || attempts >= CALL_SEARCH_MAX_ATTEMPTS) return false;
  const failedAt = Date.parse(record?.failedAt || '');
  if (Number.isFinite(failedAt) && nowMs < failedAt + 3600000) return false;
  if (attempts === 0) return true;
  const last = Date.parse(record?.searchedAt || '');
  return !Number.isFinite(last) || nowMs >= last + SEARCH_RETRY_GAPS_MS[Math.min(attempts, SEARCH_RETRY_GAPS_MS.length) - 1];
}
/**
 * A call (or press-conference) point that only says the call could not be read is not a point: MRVL 12/1 stored "확인 가능한
 * 회사 자료는 … 컨퍼런스콜 개최 예정만 안내하고 있어 … 확인할 수 없습니다" and "… 정리할 근거가 없습니다" as its two call points.
 */
export const isNoAnswerPoint = (text) => isNoReasonText(text) || /(확인할 수 없|확인 가능한[^.]{0,60}(?:없|만 안내)|개최 예정만|단정(?:해|할)[^.]{0,30}(?:근거|수 없))/.test(String(text || ''));
/** A stored search record without its non-answer points; `done` only while a real point is left. */
export function withoutNoAnswerPoints(record) {
  if (!record || !Array.isArray(record.points)) return record;
  const points = record.points.filter((point) => !isNoAnswerPoint(point?.text));
  if (points.length === record.points.length) return record;
  return { ...record, points, done: points.length > 0, status: points.length ? record.status : 'not-found',
    dropped: [...(record.dropped || []), ...record.points.filter((point) => isNoAnswerPoint(point?.text)).map((point) => ({ reason: 'no-answer', text: String(point.text || '').slice(0, 120) }))].slice(-6) };
}

export { MARKET_MOVERS, MOVER_BY_SYMBOL };

// A calendar-only brief said "원문 요약 정리 중" until its filing was summarised, with no
// limit, so a report whose filing the SEC lane never reads (NU, NVMI, CAMT on 6-K; OKLO) kept the promise for days (NU from
// 11/12 21:05Z, CAMT from 11/04). An issuer's release is on EDGAR the day it reports; a day later the wait is closed: the
// brief keeps the provider's figures and says so, and a filing that still turns up inside the watch window replaces it.
export const PROVISIONAL_SUMMARY_WAIT_MS = 24 * 3600000; // 72 runs of the 20-minute event-briefs schedule
const PROVISIONAL_CLOSED = '제공처 집계';
/** The headline of a calendar-only brief: waiting for the filing, or (after the wait) the provider's figures only. */
export function provisionalHeadline(nameKo, publishedAt, nowMs = null) {
  const closed = Number.isFinite(nowMs) && nowMs - (Date.parse(publishedAt || '') || nowMs) > PROVISIONAL_SUMMARY_WAIT_MS;
  return `${nameKo} 실적 발표: ${closed ? PROVISIONAL_CLOSED : PROVISIONAL_WAITING}`;
}
/** A brief still promising a summary past the wait, as of `atMs` (the artifact gate and tests). */
export function overdueProvisional(brief, atMs) {
  return provisionalWaiting(brief) && atMs - (Date.parse(brief.publishedAt || '') || atMs) > PROVISIONAL_SUMMARY_WAIT_MS;
}

/** 1 = shown in full on 오늘 (FOMC, the core movers); 2 = one line (other movers and the story names). */
// v59.44 (owner 2026-10-30, "현재 AI 시장에서 중요한 종목"): weight comes from where a name sits on the AI chain and how
// hard the market took its report, not from its index weight. The company-story layers outside the chain are folded.
export const NON_AI_LAYERS = Object.freeze(['ai-adopter', 'ai-exposed', 'limited']);
export const MARKET_MOVING_PCT = 8; // a post-report move this large puts an AI-chain name on the face as a card

/** The move after the report: the latest trade before any session closed on it, else the first session's close. */
export function reactionPct(brief) {
  const reaction = brief?.reaction;
  const value = reaction?.basis === 'latest-trade' ? reaction.extendedPct : reaction?.firstPct;
  return Number.isFinite(value) ? value : null;
}

/**
 * 1 = a card (FOMC, the core movers, an AI-chain name that moved MARKET_MOVING_PCT or more); 2 = a line with its summary
 * folded (the other AI-chain names and listed movers); 3 = only in the 30-day fold (story names outside the AI chain).
 */
export function briefTier(brief) {
  if (brief?.kind === 'fomc') return 1;
  if (Number(brief?.tier) === 1 || MOVER_BY_SYMBOL[brief?.symbol]?.tier === 1) return 1;
  if (!MOVER_BY_SYMBOL[brief?.symbol] && NON_AI_LAYERS.includes(brief?.layer)) return 3;
  return Math.abs(reactionPct(brief) ?? 0) >= MARKET_MOVING_PCT ? 1 : 2;
}

// Wires and business news allowed beside the issuer's own pages when a call or press conference is summarised from
// reports (the transcript comes later or never as free text).
export const NEWS_REPORT_DOMAINS = Object.freeze(['reuters.com', 'apnews.com', 'cnbc.com', 'bloomberg.com', 'wsj.com', 'ft.com', 'marketwatch.com', 'yna.co.kr']);
// v59.44 (first live run: 3 of 4 searches found nothing behind the paywalled wires): why a stock moved is also read
// from open market desks and the Korean economic press (ten domains, the search body's limit). Company IR is left out:
// a release does not report the reaction.
export const REACTION_REPORT_DOMAINS = Object.freeze(['reuters.com', 'apnews.com', 'cnbc.com', 'marketwatch.com', 'finance.yahoo.com', 'investing.com',
  'barrons.com', 'yna.co.kr', 'hankyung.com', 'mk.co.kr']);
// A watch line is an item to check, not an instruction; the producer and the renderer share it.
export { watchItem } from '../content/reader-duty.js';

// A line that only says the reason was not found is not a reason.
export const isNoReasonText = (text) => /(찾지 못|확인하지 못|확인할 근거|뒷받침되지 않|확인되지 않|알 수 없|정리할 수 없|근거가 없|확인해 ?주지)/.test(String(text || ''));
// v59.44 (10/30 live data): a reason stored before the outlet list changed can point at the company's own IR page or a
// paywalled outlet ("회사 자료는 … 확인해 주지는 않습니다"); a stored reason is kept only from the current outlets.
export function onReportDomain(url, domains = REACTION_REPORT_DOMAINS) {
  let host = '';
  try { host = new URL(String(url || '')).hostname.toLowerCase(); } catch { return false; }
  return domains.some((domain) => host === domain || host.endsWith(`.${domain}`));
}

/** A reason clause is at most this many characters. */
export const REACTION_REASON_MAX = 60;
/**
 * The one reason the reports give for the price's reaction, as a clause the screens print inside "보도는 …고 전합니다":
 * Korean, no figures (the numbers are the brief's own), ends in 다, from a current outlet. `{ clause, url }` or null. The
 * event-briefs stage stores it as `reactionReason`; 종목 머리, 포트폴리오 and the chat read it (stock-report-tie.js).
 */
export function acceptReactionReason(reason, { domains = REACTION_REPORT_DOMAINS } = {}) {
  const clause = String(reason?.clause || '').replace(/\s+/g, ' ').trim().replace(/[.。]+$/, '');
  if (!clause || clause.length > REACTION_REASON_MAX || !/[가-힣]/.test(clause) || !/다$/.test(clause) || /\d/.test(clause) || isNoReasonText(clause) || isNoAnswerPoint(clause)) return null;
  return onReportDomain(reason?.url, domains) ? { clause, url: String(reason.url) } : null;
}
/** The stored reason of a brief, read through the same check (a stored one from before an outlet change is dropped). */
export const reactionReasonOf = (brief) => acceptReactionReason(brief?.reactionReason);

// ---- the number check ---------------------------------------------------------------------------------------------
// A figure counts as present when its digits (commas dropped) stand as a whole number in the source. Quarter ordinals
// (Q3, 3분기) are words, not figures, and are not checked.
const NUMBER_RE = /\d[\d,]*(?:\.\d+)?/g;
const ORDINAL_RE = /(?:\bQ[1-4]\b|[1-4]\s*분기|\b[1-4](?:st|nd|rd|th)\b|\bFY\s?\d{2,4}\b|\bH[12]\b|[12]\s*반기)/gi;

export function normalizeSourceText(text) {
  return String(text ?? '')
    .replace(/[‘’‛′]/g, "'").replace(/[“”″]/g, '"').replace(/[‐-―−]/g, '-')
    .replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
}

// v59.56 (X bookmarks 11/01 pipeline review): 289 items of the 59 briefs were dropped as number-not-in-source, and 129 of
// them only for a period label — the year of a guidance line ("2026년 4분기 전망", "Q1 2027"), "3Q", or a reporting window
// ("최근 12개월", "첫 9개월") the source writes in words ("trailing twelve months", "nine months ended"). Amazon's TTM free
// cash flow (-$42.4B) and Intel's Q4 margin guidance were among them. A period label names when, not how much: a bare
// year (no $, comma or decimal around it, no unit after it), nQ, and 3/6/9/12-month windows are skipped like Q3.
const PERIOD_RE = /(?:(?<![\d,.$₩])(?:19|20)\d{2}(?![\d,.]|\s*(?:%|퍼센트|percent|bp|million|billion|trillion|억|조|만|천|백만|십억|달러|원|명|개|주|건|대|톤|kgU|lb)))|\b[1-4]Q\b|(?:최근|첫|지난|직전)\s*(?:3|6|9|12)\s*개월|(?<![\d.])(?:3|6|9|12)\s*개월(?=\s*(?:누계|기준|간|동안|합계|[$₩(,]))|\b(?:3|6|9|12)[- ]months?\b|\bTTM\b/gi;

/** The numeric tokens of `text` (commas removed), quarter ordinals and period labels skipped. */
export function numberTokens(text) {
  const cleaned = String(text ?? '').replace(/\bFQ[1-4]-(?:20)?\d{2}\b(?![.%\d]|\s*(?:million|billion|달러|억|조|원|%))/gi, ' ').replace(ORDINAL_RE, ' ').replace(PERIOD_RE, ' ');
  return [...cleaned.matchAll(NUMBER_RE)].map((m) => m[0].replace(/,/g, '').replace(/\.$/, '')).filter((token) => token !== '');
}

// Call points written in Korean units ("2,200억 달러", "285억~335억 달러") were dropped against an English source
// ("$220 billion", "$28.5 billion"). A dollar amount in 억 or 조 also counts as its billion form (억 ÷ 10, 조 × 1,000).
// Only when the text names 달러, so a 억원 figure is never matched against a dollar one.
function koreanDollarForms(text) {
  const forms = new Map();
  const raw = String(text ?? '');
  if (!/달러/.test(raw)) return forms;
  for (const m of raw.matchAll(/(\d[\d,]*(?:\.\d+)?)\s*(억|조)/g)) {
    const value = Number(m[1].replace(/,/g, ''));
    if (!Number.isFinite(value)) continue;
    const billion = m[2] === '억' ? value / 10 : value * 1000;
    forms.set(m[1].replace(/,/g, ''), String(Number(billion.toFixed(3))));
  }
  return forms;
}
const hasToken = (numbers, token) => numbers.has(token) || numbers.has(token.replace(/\.0+$/, ''));

/** An index of the source's numbers for repeated checks. */
export function sourceNumberSet(sourceText) {
  return new Set(numberTokens(normalizeSourceText(sourceText)).flatMap((token) => {
    // "104.60" also stands for "104.6"; "3.50" for "3.5".
    const out = [token];
    if (/\.\d*0$/.test(token)) out.push(token.replace(/0+$/, '').replace(/\.$/, ''));
    return out;
  }));
}

/** The tokens of `text` the source does not contain. Empty = every figure is in the source. */
export function unverifiedNumbers(text, numbers) {
  const forms = koreanDollarForms(text);
  return numberTokens(text).filter((token) => !hasToken(numbers, token) && !(forms.has(token) && hasToken(numbers, forms.get(token))));
}

const squash = (text) => normalizeSourceText(text).toLowerCase();

// v59.45 (pipeline review P21-NUMBER-01): the digits alone let "$5 million … declined 5 percent" stand behind "$5 billion,
// 매출이 5% 증가". An amount's scale word and a change's direction must also agree with the quote. Still a check that the
// item says what its quote says — not a parse of the accounts (period, GAAP basis and line item stay the model's reading).
const UP_RE = /\b(?:increase[sd]?|increasing|rose|rise[sn]?|grew|grow(?:th|s)?|up|gain(?:ed|s)?|higher|jump(?:ed|s)?|surge[sd]?)\b|증가|상승|늘(?=[어었])|성장|개선|확대/i;
const DOWN_RE = /\b(?:decrease[sd]?|decreasing|declin(?:e|ed|es|ing)|fell|fall(?:s|en)?|down|drop(?:ped|s)?|lower|loss(?:es)?|shr[ai]nk|contract(?:ed|ion)?)\b|감소|하락|줄(?=[어었])|축소|악화|적자/i;
function directionOf(text) {
  const up = UP_RE.test(text), down = DOWN_RE.test(text);
  return up && !down ? 'up' : down && !up ? 'down' : null;
}

/**
 * Keeps an AI item only when its quote is found in the source and every figure in its text appears in that quote and in
 * the source. Returns { kept, dropped } with the drop reason for the ledger.
 */
export function verifyQuotedItems(items, sourceText, { textKeys = ['label', 'value', 'text'] } = {}) {
  const source = squash(sourceText);
  const cased = normalizeSourceText(sourceText);
  const numbers = sourceNumberSet(sourceText);
  const segments = exhibitSegments(cased);
  const kept = [];
  const dropped = [];
  for (const item of Array.isArray(items) ? items : []) {
    const quote = String(item?.quote || '');
    const body = textKeys.map((key) => item?.[key]).filter((value) => typeof value === 'string').join(' ');
    if (!quote || !source.includes(squash(quote))) { dropped.push({ reason: 'quote-not-in-source', text: body.slice(0, 120) }); continue; }
    const quoteNumbers = sourceNumberSet(quote);
    // v60.85: amounts at the scale of the quote's table caption, percents the exhibit prints beside one of the quote's
    // amounts, and signed changes we recompute whose sign the body's direction words agree with (directionOf below) are
    // settled in quote-scale.js; every other figure is still in the quote and in the source, digit for digit.
    const evidence = scaleEvidence(body, normalizeSourceText(quote), { source: cased, numbers, segments, direction: directionOf });
    const missing = unverifiedNumbers(body, numbers).concat(unverifiedNumbers(body, quoteNumbers)).filter((token) => !evidence.covered.has(token));
    if (missing.length) { dropped.push({ reason: 'number-not-in-source', numbers: [...new Set(missing)].slice(0, 6), text: body.slice(0, 120) }); continue; }
    if (evidence.wrongScale.length) { dropped.push({ reason: 'unit-not-in-quote', numbers: evidence.wrongScale.slice(0, 6), text: body.slice(0, 120) }); continue; }
    const said = directionOf(body), quoted = directionOf(quote);
    if (said && quoted && said !== quoted) { dropped.push({ reason: 'direction-not-in-quote', text: body.slice(0, 120) }); continue; }
    const scaledValue = typeof item.value === 'string' ? captionScaledValue(item.value, normalizeSourceText(quote), cased) : null;
    // The stored quote is one table row; the period of the value's column and the caption's currency go with it.
    const table = typeof item.value === 'string' ? quoteTable(item.value, normalizeSourceText(quote), cased) : null;
    const settled = scaledValue || table ? { ...item, ...(scaledValue ? { value: scaledValue } : {}), ...(table ? { table } : {}) } : item;
    kept.push(evidence.derived.length ? { ...settled, computed: evidence.derived } : settled);
  }
  return { kept, dropped };
}

/** Free text (a call or press-conference point) is kept only when each figure appears in the fetched source. */
export function verifyFreeText(points, sourceText) {
  const numbers = sourceNumberSet(sourceText);
  const kept = [];
  const dropped = [];
  for (const point of Array.isArray(points) ? points : []) {
    const missing = unverifiedNumbers(point?.text, numbers);
    if (missing.length) dropped.push({ reason: 'number-not-in-source', numbers: [...new Set(missing)].slice(0, 6), text: String(point?.text || '').slice(0, 120) });
    else kept.push(point);
  }
  return { kept, dropped };
}

// ---- DART 연결재무제표기준영업(잠정)실적(공정공시) ---------------------------------------------------------------------
// The filing is a fixed form: unit line ("단위 : 백만원, %"), then per account a 당해실적 row with current, previous
// quarter, QoQ %, (turn flag), year-ago, YoY %. Parsed directly — no AI touches these numbers.
const DART_ACCOUNTS = Object.freeze([['revenue', '매출액'], ['operatingIncome', '영업이익'], ['pretaxIncome', '법인세비용차감전계속사업이익'], ['netIncome', '당기순이익']]);
// Samsung files in 조원 with decimals ("195.25"); the table was read as integers in 백만원 only.
const DART_UNITS = Object.freeze({ '원': 1, '천원': 1e3, '백만원': 1e6, '십억원': 1e9, '억원': 1e8, '조원': 1e12 });
const DART_AMOUNT = '-?[\\d,]+(?:\\.\\d+)?';

export function parseDartPreliminaryResults(text) {
  const t = normalizeSourceText(text);
  const unitLabel = (t.match(/단위\s*:\s*(백만원|천원|십억원|조원|억원|원)/) || [])[1] || null;
  const period = t.match(/당기실적\s*(\d{4}-\d{2}-\d{2})\s*~\s*(\d{4}-\d{2}-\d{2})/);
  // Samsung heads the columns "(26.3Q) (26.2Q)": the first is the current quarter.
  const short = t.match(/\(\s*'?(\d{2})\.([1-4])Q\s*\)/);
  const quarterLabel = short ? [`20${short[1]}`, short[2]] : (t.match(/\((\d{4})년\s*([1-4])분기\)/) || []).slice(1);
  if (!unitLabel || !period) return null;
  const num = (value) => (value == null || value === '-' ? null : Number(String(value).replace(/,/g, '')));
  const accounts = {};
  for (const [key, name] of DART_ACCOUNTS) {
    // "매출액 당해실적 104,615,483 79,318,746 31.9 - 24,448,929 327.9 -"
    const re = new RegExp(`(?:^|\\s)${name}\\s+당해실적\\s+(${DART_AMOUNT})\\s+(${DART_AMOUNT}|-)\\s+(-?[\\d.]+|-)\\s+(\\S+)\\s+(${DART_AMOUNT}|-)\\s+(-?[\\d.]+|-)`);
    const m = t.match(re);
    if (!m) continue;
    accounts[key] = { label: name, current: num(m[1]), previous: num(m[2]), qoqPct: num(m[3]), yearAgo: num(m[5]), yoyPct: num(m[6]), raw: m[0].trim() };
  }
  if (!accounts.revenue && !accounts.operatingIncome) return null;
  return { unitLabel, unit: DART_UNITS[unitLabel], periodStart: period[1], periodEnd: period[2], quarter: quarterLabel.length ? `${quarterLabel[0]}년 ${quarterLabel[1]}분기` : null, accounts };
}

/** 104,615,483 백만원 → "104.62조원" (a unit conversion of the filed figure; the raw figure stays in `raw`). */
export function formatKrw(value, unit = 1) {
  // A missing figure is not 0원: Number(null) and Number('') are 0.
  if (value == null || (typeof value === 'string' && !value.trim()) || typeof value === 'boolean') return null;
  const won = Number(value) * unit;
  if (!Number.isFinite(won)) return null;
  const abs = Math.abs(won);
  const sign = won < 0 ? '-' : '';
  if (abs >= 1e12) return `${sign}${(abs / 1e12).toFixed(2)}조원`;
  if (abs >= 1e8) return `${sign}${Math.round(abs / 1e8).toLocaleString('en-US')}억원`;
  return `${sign}${Math.round(abs).toLocaleString('en-US')}원`;
}

// The formula lives in shared/number.js; re-exported here for the producer and existing imports.
export { surprisePct };

// The calendar's estimateLastSeenAt is the last run before the provider posted an actual, which can be after the
// company's release (RGTI released 21:05Z, the estimate was last seen 22:26Z). A pre-report mark is a sighting at or before
// the release: the last one when it is, else the first sighting of the same estimate pair, else none.
/** The latest known sighting of the estimate at or before `publishedAt`, or null. */
export function preReportSeenAt({ estimateFirstSeenAt = null, estimateLastSeenAt = null } = {}, publishedAt) {
  const release = Date.parse(publishedAt || '');
  if (!Number.isFinite(release)) return null;
  return [estimateLastSeenAt, estimateFirstSeenAt].find((iso) => Date.parse(iso || '') <= release) || null;
}
/** A stored estimate's pre-report mark, or null when it is missing or later than the release (an older stored mark). */
export function estimateSeenBeforeReport(estimate, publishedAt) {
  return preReportSeenAt({ estimateLastSeenAt: estimate?.seenBeforeReportAt }, publishedAt);
}
// ---- cost ------------------------------------------------------------------------------------------------------------
// The shared Worker's rate card (worker/ai-budget.mjs, Claude Haiku 5.5): input $0.10/M, output $0.50/M, $0.01 per search call.
export const AI_RATE_CARD = Object.freeze({ inputUsdPerToken: 0.1e-6, outputUsdPerToken: 0.5e-6, searchUsdPerCall: 0.01 });
export function estimateAiCostUsd({ inputTokens = 0, outputTokens = 0, searchCalls = 0 } = {}) {
  const usd = inputTokens * AI_RATE_CARD.inputUsdPerToken + outputTokens * AI_RATE_CARD.outputUsdPerToken + searchCalls * AI_RATE_CARD.searchUsdPerCall;
  return Math.round(usd * 1e5) / 1e5;
}

// ---- selectors for 오늘 and 종목 --------------------------------------------------------------------------------------
const DAY = 86400000;
// The trademark, registered and service-mark signs (U+2122, U+00AE, U+2120) of a company's
// release ('Scorpio', 'PCIe' in the 11/3 briefs) fall in Extended_Pictographic and can
// draw as emoji glyphs; the producer drops them from every shown field, and a brief written before that is read the same way.
const TRADE_MARKS = /[\u2122\u00AE\u2120]/g;
export function withoutTradeMarks(value) {
  if (typeof value === 'string') return value.replace(TRADE_MARKS, '');
  if (Array.isArray(value)) return value.map(withoutTradeMarks);
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, withoutTradeMarks(item)]));
  return value;
}
const shownBriefs = new WeakMap();
const briefsOf = (artifact) => {
  if (!(artifact?.schemaVersion === EVENT_BRIEFS_SCHEMA && Array.isArray(artifact.briefs))) return [];
  if (!shownBriefs.has(artifact.briefs)) shownBriefs.set(artifact.briefs, artifact.briefs.map(({ checkText, ...brief }) => ({ ...withoutTradeMarks(brief), ...(checkText ? { checkText } : {}) })));
  return shownBriefs.get(artifact.briefs);
};
const publishedMs = (brief) => Date.parse(brief?.publishedAt || brief?.eventDate || '') || 0;

/** The briefs 오늘 lists: published within `days`, newest first. */
export function recentBriefs(artifact, { nowMs = Date.now(), days = 3, limit = 4 } = {}) {
  return briefsOf(artifact).filter((brief) => brief.status !== 'pending' && publishedMs(brief) <= nowMs + 3600000 && nowMs - publishedMs(brief) <= days * DAY)
    .sort((a, b) => publishedMs(b) - publishedMs(a)).slice(0, limit);
}

/** The latest brief for one symbol (종목 page), within ~one quarter. */
export function latestBriefFor(artifact, symbol, { nowMs = Date.now(), days = 100 } = {}) {
  const key = String(symbol || '').toUpperCase();
  // v59.45 (pipeline review P21-TIME-01): the same gate as 오늘 — no pending brief, nothing published in the future.
  return briefsOf(artifact).filter((brief) => String(brief.symbol || '').toUpperCase() === key && brief.status !== 'pending'
    && publishedMs(brief) <= nowMs + 3600000 && nowMs - publishedMs(brief) <= days * DAY)
    .sort((a, b) => publishedMs(b) - publishedMs(a))[0] || null;
}

/**
 * The day (YYYY-MM-DD) of the symbol's newest earnings report on file, published by `nowMs`, or null. A report day is a
 * fact that never expires: latestBriefFor's quarter window is the brief card's, so a reader of "the last report" that
 * went through it fell back to an older date once the brief aged out (v60.85 sweep: NNE 8/12 after its 11/30 brief).
 * A pending brief counts: it is the results filing found with its summary not yet written (PATH and S on 12/3, the
 * summary provider out of credit), so the report happened on its day although no card shows it yet.
 */
export function latestEarningsDay(artifact, symbol, { nowMs = Date.now() } = {}) {
  const key = String(symbol || '').toUpperCase();
  return briefsOf(artifact).filter((brief) => String(brief.symbol || '').toUpperCase() === key && brief.kind === 'earnings'
    && hasLeadingIsoDay(String(brief.eventDate || '')) && publishedMs(brief) <= nowMs + 3600000)
    .map((brief) => String(brief.eventDate).slice(0, 10)).sort().at(-1) || null;
}

/**
 * v59.44: 오늘 by weight. `core` = tier 1 of the last three days, in full; `notable` = tier 2 of the last five days, one line
 * each; `rest` = every other brief of the last 30 days, folded, so nothing published is out of reach.
 */
export function homeBriefTiers(artifact, { nowMs = Date.now(), coreLimit = 4, notableLimit = 8, restLimit = 24 } = {}) {
  const live = briefsOf(artifact).filter((brief) => brief.status !== 'pending' && publishedMs(brief) <= nowMs + 3600000)
    .sort((a, b) => publishedMs(b) - publishedMs(a))
    // One company's results filed twice on one day (two 6-K exhibits) are one event: the later filing stands.
    .filter((brief, index, list) => brief.kind !== 'earnings' || !brief.symbol
      || list.findIndex((other) => other.kind === 'earnings' && other.symbol === brief.symbol && other.eventDate === brief.eventDate) === index);
  const within = (brief, days) => nowMs - publishedMs(brief) <= days * DAY;
  // v59.44 (first live earnings week: 17 tier-1 lines): FOMC first; then the listed core names and moves of 15% or more,
  // newest first (INTC -23% after hours ahead of a two-day-old GOOGL); then the other tier-1 reports by the size of the move.
  const rank = (brief) => (brief.kind === 'fomc' ? 0
    : Number(brief.tier) === 1 || MOVER_BY_SYMBOL[brief.symbol]?.tier === 1 || Math.abs(reactionPct(brief) ?? 0) >= 15 ? 1 : 2);
  // v60.85: the latest report day first (세일즈포스 12/2 above a Rubrik 12/1 with the larger move), the same order as
  // 브리핑's 실적 table; inside a day the rank, then the size of the move.
  const day = (brief) => String(brief.eventDate || '').slice(0, 10);
  const tier1 = live.filter((brief) => briefTier(brief) === 1 && within(brief, 3))
    .sort((a, b) => (Number(b.kind === 'fomc') - Number(a.kind === 'fomc')) || day(b).localeCompare(day(a)) || (rank(a) - rank(b)) || (rank(a) === 2 ? Math.abs(reactionPct(b) ?? 0) - Math.abs(reactionPct(a) ?? 0) : 0) || (publishedMs(b) - publishedMs(a)));
  const core = tier1.slice(0, coreLimit);
  // A tier-1 report past the card limit stays on the face as a line, ahead of tier 2; the face holds notableLimit lines.
  const notable = [...tier1.slice(coreLimit), ...live.filter((brief) => briefTier(brief) === 2 && within(brief, 5))].slice(0, notableLimit);
  const shown = new Set([...core, ...notable]);
  const rest = live.filter((brief) => !shown.has(brief) && within(brief, 30));
  return { core, notable, rest: rest.slice(0, restLimit), restTotal: rest.length };
}

// ---- the price after the report ----------------------------------------------------------------------------------
const pctOf = (close, base) => Math.round((close / base - 1) * 1000) / 10;

/** The exchange's first regular session that could trade on a release (the release day itself when it came before the open). */
function firstSessionAfter(session) {
  let at = Date.parse(`${session?.releaseDate}T12:00:00Z`);
  if (!Number.isFinite(at)) return null;
  if (session.afterClose) at += 86400000;
  for (let i = 0; i < 14; i += 1, at += 86400000) {
    const date = new Date(at).toISOString().slice(0, 10);
    if (isCloseSessionDate(date, session.market === 'KR' ? 'KR' : 'US')) return date;
  }
  return null;
}

/**
 * Closes around a report: the last close before it, the first session that could trade on it, and the latest close.
 * `bars` are daily [{ date: 'YYYY-MM-DD', close }] in exchange dates. Settled once five sessions have traded on it.
 */
export function earningsReaction(bars, session, { settleSessions = 5, extended = null, releaseMs = null } = {}) {
  if (!session?.releaseDate) return null;
  const rows = (Array.isArray(bars) ? bars : []).filter((row) => isIsoDay(row?.date || '') && Number(row.close) > 0)
    .sort((a, b) => a.date.localeCompare(b.date));
  const beforeOrOn = (row) => (session.afterClose ? row.date <= session.releaseDate : row.date < session.releaseDate);
  const base = rows.filter(beforeOrOn).at(-1);
  const after = rows.filter((row) => !beforeOrOn(row));
  if (!base) return null;
  // Until a regular session after the report has closed, the latest trade (extended hours or a session still open) is all
  // there is.
  if (!after.length) {
    const atMs = Number(extended?.atMs);
    if (!(Number(extended?.price) > 0) || !Number.isFinite(atMs) || (Number.isFinite(releaseMs) && atMs < releaseMs)) return null;
    return { basis: 'latest-trade', baseDate: base.date, baseClose: base.close, extendedPct: pctOf(extended.price, base.close), extendedAt: new Date(atMs).toISOString(), sessions: 0, settled: false };
  }
  const first = after[0];
  const latest = after.at(-1);
  // The first session is the exchange calendar's, not whichever bar comes next: with that bar missing (11/27 after an
  // 11/25 release and the 11/26 holiday) the next bar is a later day, and only the move through it can be stated.
  const expectedFirst = firstSessionAfter(session);
  if (expectedFirst && first.date > expectedFirst) {
    return { basis: 'close', baseDate: base.date, baseClose: base.close, firstMissing: expectedFirst,
      latestDate: latest.date, latestPct: pctOf(latest.close, base.close), sessions: after.length, settled: after.length >= settleSessions };
  }
  // v59.71 (owner 11/07 '거래량'): the first session's volume over the mean of up to 20 sessions before the report (rvol20's
  // definition; at least 10 with a volume), so a 5% move on three times the usual turnover reads differently from one on
  // ordinary volume. Null when the bars carry no volume.
  const prior = rows.filter(beforeOrOn).slice(-20).map((row) => Number(row.volume)).filter((v) => v > 0);
  const firstVolumeRatio = Number(first.volume) > 0 && prior.length >= 10 ? Math.round(first.volume / (prior.reduce((a, b) => a + b, 0) / prior.length) * 10) / 10 : null;
  return { basis: 'close', baseDate: base.date, baseClose: base.close, firstDate: first.date, firstPct: pctOf(first.close, base.close), firstVolumeRatio,
    latestDate: latest.date, latestPct: pctOf(latest.close, base.close), sessions: after.length, settled: after.length >= settleSessions };
}

/** "발표 후 첫 거래일 -7.9%, 3거래일 누적 -5.1%" or "발표 후 최근 체결가 -21.0%(10/30 06:05 체결, 직전 종가 대비)" — prices only. */
export function reactionText(reaction) {
  const signedPct = (value) => `${value > 0 ? '+' : ''}${value.toFixed(1)}%`;
  // The latest trade keeps moving: its moment is printed, so 브리핑's after-hours last print (session-read.js, its own
  // moment) and this later trade off the same close read as two times (RBRK 11/30: -15.2% at 09:59, -17.5% at 21:05 KST).
  if (reaction?.basis === 'latest-trade' && Number.isFinite(reaction.extendedPct)) {
    const at = kstMinute(reaction.extendedAt);
    return `발표 후 최근 체결가 ${signedPct(reaction.extendedPct)}(${at ? `${at} 체결, ` : ''}직전 종가 대비)`;
  }
  if (reaction?.firstMissing && Number.isFinite(reaction.latestPct)) return `발표 후 첫 거래일(${shortDate(reaction.firstMissing)}) 종가 없음, ${shortDate(reaction.latestDate)}까지 ${signedPct(reaction.latestPct)}`;
  if (!reaction || !Number.isFinite(reaction.firstPct)) return null;
  const first = `발표 후 첫 거래일 ${signedPct(reaction.firstPct)}`;
  if (!(reaction.sessions > 1)) return first;
  // v59.44 (X bookmarks 10/30, "3-day rule"): from the third session on, whether the move kept going after the first day
  // or gave part of it back — the path, not a buy or sell signal.
  const gap = reaction.latestPct - reaction.firstPct;
  const path = reaction.sessions >= 3 && Math.abs(reaction.firstPct) >= 3 && Math.abs(gap) >= 1
    ? (Math.sign(gap) === Math.sign(reaction.firstPct) ? `, 첫날 뒤에도 더 ${reaction.firstPct < 0 ? '내림' : '오름'}` : `, 첫날 ${reaction.firstPct < 0 ? '낙폭' : '상승'} 일부 되돌림`) : '';
  return `${first}, ${reaction.sessions}거래일 누적 ${signedPct(reaction.latestPct)}${path}`;
}

// ---- headline --------------------------------------------------------------------------------------------------------
/** A headline reads as Korean when it holds at least two Hangul syllables (the rule the headline-translation gate checks). */
export function isKoreanHeadline(text) {
  return (String(text || '').match(/[가-힣]/g) || []).length >= 2;
}

/**
 * A Korean headline, or one built from the first checked figure. An English title copied from the release, or a line
 * with a figure the source does not hold, is replaced (P2137: GOOGL showed its English press-release title and MSFT the
 * bare "실적 발표").
 */
export function briefHeadline(text, { nameKo, figures = [], sourceNumbers = null } = {}) {
  const value = String(text || '').trim();
  const generic = `${nameKo} 실적 발표`;
  // v59.44 (first live run): a release title left in English inside a Korean line ("Fiscal First Quarter 2027 실적
  // 발표") or an amount kept in the filing's thousands ("$1,902,418천") is rebuilt from the figures as well.
  const english = /[A-Za-z]{2,}(?:[\s-]+[A-Za-z]{2,}){2,}/.test(value);
  const rawUnit = /\$[\d,]+\s*천/.test(value);
  if (value && isKoreanHeadline(value) && value !== generic && !english && !rawUnit && (!sourceNumbers || !unverifiedNumbers(value, sourceNumbers).length)) return value;
  const lead = figures.find((figure) => figure?.metric === 'revenue') || figures[0];
  return lead?.value ? `${nameKo} 실적: ${String(lead.label || '').trim()} ${lead.value}`.replace(/\s+/g, ' ').trim() : generic;
}

export const BRIEF_BASIS_WORDS = Object.freeze({
  'primary-source': '원문 공시 기준',
  'news-report': '보도 기준(녹취록 확인 전)',
  'transcript': '녹취록 기준',
  'pending': '아직 정리 전',
  'provider': '제공처 집계, 원문 확인 전'
});
