// The researched company story for the ~100 most traded listings — technology and moat →
// design → who makes it → who buys it → how the money flows in → earnings → use of cash → AI value chain → competition
// → roadmap → what to watch. Curated static JSON under public-data/company-profiles/ (schema in
// _artifacts/company-profile-pilot-20261028/SCHEMA-v2.md); this module only reads it. Every number carries a dated
// source in the file; nothing here estimates a missing value.
import { readNumber as finite } from '../shared/number.js';
import { isIsoDay, hasLeadingIsoDay } from '../shared/session-date.js';
import { debateContextLines } from './company-debate.js';
import { datedStory } from '../fundamental/research-text.js';
import { latestEarningsDay } from '../briefing/event-briefs.js';
import { consensusReportDay } from '../fundamental/consensus-read.js';
import { segmentFaceName } from './segment-names.js';

export const AI_LAYERS = Object.freeze([
  ['power-energy', '전력·에너지'], ['cooling-electrical', '냉각·전기 설비'], ['data-center-real-estate', '데이터센터 부동산'],
  ['semicap-foundry', '장비·파운드리'], ['memory', '메모리'], ['chips-compute', '연산 칩'], ['networking', '네트워크'],
  ['cloud-infrastructure', '클라우드'], ['models-platforms', '모델·플랫폼'], ['software-applications', '소프트웨어·앱'],
  ['devices', '기기'], ['ai-adopter', 'AI를 쓰는 기업'], ['ai-exposed', 'AI 영향권'], ['limited', 'AI 관련 적음']
]);
const LAYER_NAME = Object.freeze(Object.fromEntries(AI_LAYERS));
export const layerLabel = (layer) => LAYER_NAME[layer] || null;

export const POSITION_LABEL = Object.freeze({ leader: '선두', challenger: '도전자', niche: '틈새', follower: '추격' });
export const CASH_USE_LABEL = Object.freeze({ 'R&D': '연구개발', capex: '설비 투자', acquisitions: '인수', buybacks: '자사주 매입', dividends: '배당', 'debt repayment': '부채 상환', 'customer financing': '고객 금융·투자', other: '기타' });

const trimZero = (text) => text.replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1');

// Currencies the stories report in. A code not listed stays as written rather than being read as dollars.
const CURRENCY_WORD = Object.freeze({ USD: '달러', EUR: '유로', TWD: '대만달러', JPY: '엔', CNY: '위안', GBP: '파운드' });
export const STORY_UNITS = Object.freeze(['KRW tn', 'KRW bn', ...Object.keys(CURRENCY_WORD).flatMap((code) => [`${code} bn`, `${code} mn`])]);

// 1억 = 10,000만; a figure that rounds to 0만 keeps no minus sign.
const manText = (sign, eok, word) => { const man = Math.round(eok * 10000); return `${man ? sign : ''}${man.toLocaleString('ko-KR')}만 ${word}`; };

/** A reported amount in the reader's units: USD bn/mn → 억·조 달러 (EUR·TWD… likewise), KRW tn/bn → 조·억 원. Unknown units stay as written. */
export function moneyText(value, unit) {
  const v = finite(value);
  if (v == null) return null;
  const u = String(unit || '');
  const sign = v < 0 ? '-' : '';
  const a = Math.abs(v);
  if (/KRW/i.test(u)) {
    const eok = /tn/i.test(u) ? a * 10000 : /bn/i.test(u) ? a * 10 : null; // 1조 = 10,000억, 1 bn KRW = 10억
    if (eok == null) return `${v.toLocaleString('ko-KR')} ${u}`;
    if (eok > 0 && eok < 1) return manText(sign, eok, '원');
    return eok >= 10000 ? `${sign}${trimZero((eok / 10000).toFixed(2))}조 원` : `${sign}${Math.round(eok).toLocaleString('ko-KR')}억 원`;
  }
  const word = CURRENCY_WORD[(u.match(/^[A-Z]{3}/i)?.[0] || '').toUpperCase()];
  const bn = /bn/i.test(u) ? a : /mn/i.test(u) ? a / 1000 : null;
  if (bn == null || !word) return `${v.toLocaleString('ko-KR')} ${u}`.trim();
  const eok = bn * 10; // 1 bn = 10억 of the same currency
  // v59.45 (pipeline review P25-STORY-03): under 1억 the 억 figure rounded to "0억 달러" (1 USD mn is 100만 달러).
  if (eok > 0 && eok < 1) return manText(sign, eok, word);
  return eok >= 10000 ? `${sign}${trimZero((eok / 10000).toFixed(2))}조 ${word}`
    : eok >= 100 ? `${sign}${Math.round(eok).toLocaleString('ko-KR')}억 ${word}` : `${sign}${trimZero(eok.toFixed(1))}억 ${word}`;
}

/** The amount in one comparable scale (bn of the stated currency) for bar and share widths. */
export function amountScale(value, unit) {
  const v = finite(value);
  if (v == null) return null;
  const u = String(unit || '');
  return /tn/i.test(u) ? v * 1000 : /mn/i.test(u) ? v / 1000 : v;
}

/**
 * Segment shares of consolidated revenue that add past 100% (half a point of rounding allowed) because segment revenue
 * counts sales between segments the consolidated figure eliminates: the rounded sum, else null. Every share must be
 * known, and the segments' revenue (scaled) must exceed the company's when that is given.
 */
export function segmentShareOverflow(shares, segmentScale = null, revenueScale = null) {
  if (!Array.isArray(shares) || !shares.length || shares.some((share) => finite(share) == null)) return null;
  const sum = shares.reduce((total, share) => total + finite(share), 0);
  if (!(sum > 100.5) || (revenueScale != null && !(segmentScale > revenueScale))) return null;
  return Math.round(sum);
}

export const pctText = (value) => { const v = finite(value); return v == null ? null : Number(v.toFixed(1)) === 0 ? '0%' : `${trimZero(v.toFixed(1))}%`; };

/** The last day of the period the story's `earnings` describe: the explicit `periodEnd`, else the end day in the
 * period text ('FY2026 (ended 2026-01-25)'). Null when neither says it ('Q3 2026 (2026-07~09, 3개월)'). */
export function storyPeriodEnd(profile) {
  const e = profile?.earnings || {};
  if (isIsoDay(String(e.periodEnd || ''))) return e.periodEnd;
  // The day after 'ended' or a range's '~' is the period's end; a later date in the text is a filing or report day
  // ('FY2026 (ended 2026-06-30; 10-K filed 2026-08-31)').
  const text = String(e.period || '');
  return text.match(/(?:\bended\b|~)\s*(20\d\d-\d\d-\d\d)/i)?.[1] || text.match(/20\d\d-\d\d-\d\d/)?.[0] || null;
}

const DAY_MS = 86400000;
/**
 * The report rows storyFreshness reads, one list from every record that a company has reported: the earnings
 * calendar's week rows (with results or a past date count), its `largeCapCoverage.recentlyReported` (SEC 8-K 2.02 days,
 * weeks back), the day of the symbol's newest earnings brief (event-briefs.js latestEarningsDay) and the consensus row's
 * last report day (`consensus`: its consensus-estimates.json row). The week rows
 * alone missed BRK-B's 11/9 report after its 11/7 research day. `calendar`: earnings-calendar.json; `eventBriefs`:
 * event-briefs.json. A recorded report is `{ symbol, date, reported: true }`.
 */
export function companyReports(symbol, { calendar = null, eventBriefs = null, consensus = null, nowMs = Date.now() } = {}) {
  const sym = String(symbol || '').toUpperCase();
  const recent = calendar?.largeCapCoverage?.recentlyReported;
  // The newest earnings brief with no age window (a report stays reported), and the consensus row's last report
  // day, which 재무 공시's schedule already counts as the last report (ZS 11/23 after its 10/30 research day).
  const brief = eventBriefs ? latestEarningsDay(eventBriefs, sym, { nowMs }) : null;
  // The row's day only when the calendar does not contradict it (consensus-read.js consensusReportDay: ZS's 11/23).
  const row = consensusReportDay(consensus, { calendar, briefDay: brief, symbol: sym, nowMs });
  const consensusDay = row && row.state !== 'contradicted' ? row.day : null;
  return [
    ...(Array.isArray(calendar?.earnings) ? calendar.earnings : []),
    ...(Array.isArray(recent) ? recent : []).map((row) => ({ symbol: row?.symbol, date: row?.date, reported: true })),
    ...(brief ? [{ symbol: sym, date: brief, reported: true }] : []),
    ...(consensusDay ? [{ symbol: sym, date: consensusDay, reported: true }] : [])
  ];
}

/**
 * The day storyFreshness compares report rows with: the UTC date of `nowMs`. One rule for the 종목 screen (company-overview.js,
 * the default) and the chat (stock-connections.js, stock-tools.js), so the two never call the same story stale and current.
 */
export function storyToday(nowMs = Date.now()) {
  return new Date(Number.isFinite(nowMs) ? nowMs : Date.now()).toISOString().slice(0, 10);
}
/**
 * Whether the story still describes the latest report. A profile is researched on one date; once the company has
 * reported again after that date, the story is the older quarter's (cadence-relative freshness, AGENTS Freshness).
 * v59.45 (pipeline review P25-STORY-01): no report found is not proof of current — without a research date or with no
 * report rows at all (not loaded / failed) the state is 'unknown', so a consumer cannot read it as checked.
 * Two records count, each a fact that a report is out: a row of `reports` (companyReports: a calendar row with actuals
 * or a past date, or a recorded report), and an SEC quarter that ends after the story's own period (`quarters`, the
 * sec-fiscal-history string for this symbol) — the last one also catches a story whose numbers were already a fiscal
 * year old when it was written.
 * @returns {{ state: 'current'|'stale'|'unknown', researchedAt: string|null, newReport: string|null, newQuarterEnd: string|null }}
 */
export function storyFreshness(profile, reports = [], today = storyToday(), { quarters = '' } = {}) {
  const researchedAt = isIsoDay(profile?.researchedAt || '') ? profile.researchedAt : null;
  const symbol = String(profile?.symbol || '').toUpperCase();
  const calendar = Array.isArray(reports) ? reports : [];
  const periodEnd = storyPeriodEnd(profile);
  // A quarter whose end is more than two weeks past the story's period (fiscal calendars end a few days apart).
  const newQuarterEnd = periodEnd ? String(quarters || '').split(';').map((part) => part.split(':')[0]).filter((end) => isIsoDay(end)
    && Date.parse(end) - Date.parse(periodEnd) > 15 * DAY_MS && end <= today).sort().at(-1) || null : null;
  if (!researchedAt || (!calendar.length && !(periodEnd && String(quarters || '').trim()))) return { state: 'unknown', researchedAt, newReport: null, newQuarterEnd: null };
  const dates = calendar.filter((row) => String(row?.symbol || '').toUpperCase() === symbol && hasLeadingIsoDay(row?.date || ''))
    // Already reported: a recorded report, the calendar's actual figures, or a report day that is over. A row dated today
    // with no actuals has not been released yet (AMZN 2026-10-29 after the close).
    .filter((row) => row.reported === true || row.epsActual != null || row.revenueActual != null || String(row.date).slice(0, 10) < today)
    .map((row) => String(row.date).slice(0, 10));
  const newer = dates
    // On or after the research day. The calendar gives the US report date and stories are researched in KST, so a
    // report dated on the research day (MSFT/GOOGL 2026-10-28, after the close) is not in it.
    .filter((date) => researchedAt && date >= researchedAt && date <= today)
    .sort()
    .at(-1) || null;
  return { state: newer || newQuarterEnd ? 'stale' : 'current', researchedAt, newReport: newer, newQuarterEnd };
}

// Reports come about a quarter apart, so a story's earnings item dated within half a quarter after a report made since
// the research day is that report (RBRK's "2026-12 (회사 미공지) Q3 FY2027 실적" after its 11/30 release).
const HALF_QUARTER_DAYS = 45;
const EARNINGS_EVENT = /실적|earnings/i;
/**
 * The story's calendar items still ahead (trading.calendar shape { date, event }): a full day before `today` is past, a
 * month-only date ('2026-11 하순') before today's month is past, and an earnings item within HALF_QUARTER_DAYS after
 * `reportDay` (the newest report, storyFreshness newReport) is that report when it came after `researchedAt`. Undated items
 * ('분기마다', '2026 H2') stay.
 */
export function upcomingStoryItems(items, { today, reportDay = null, researchedAt = null } = {}) {
  const day = isIsoDay(String(today || '')) ? today : null;
  const reported = isIsoDay(String(reportDay || '')) && isIsoDay(String(researchedAt || '')) && reportDay > researchedAt;
  const covered = reported ? new Date(Date.parse(`${reportDay}T00:00:00Z`) + HALF_QUARTER_DAYS * DAY_MS).toISOString().slice(0, 10) : null;
  return (Array.isArray(items) ? items : []).filter((item) => {
    const text = String(item?.date || '').trim();
    if (!String(item?.event || '').trim()) return false;
    const full = hasLeadingIsoDay(text) ? text.slice(0, 10) : null;
    const month = full ? full.slice(0, 7) : /^(\d{4}-\d{2})(?![\d-])/.exec(text)?.[1] || null;
    if (day && (full ? full < day : month && month < day.slice(0, 7))) return false;
    // A month-only date is read at month grain against the window's end.
    return !(covered && month && EARNINGS_EVENT.test(item.event) && (full ? full <= covered : month <= covered.slice(0, 7)));
  });
}

/**
 * What the company is, in one short line under its name (DESIGN §4 종목 개요; owner 2026-11-19: the first screen says what
 * the company is): its industry word (`kind`: the stock's primary theme, else its sector), then the researched story's
 * reported segments by revenue share, each at least a sixth of revenue, in their Korean face names (segment-names.js) —
 * "반도체 · 데이터센터·게이밍" — at most IDENTITY_MAX characters (the second segment, then the industry word, gives way).
 * The industry word alone ("반도체 업종") without segments; '' with neither.
 */
export const IDENTITY_MAX = 24;
export function storyIdentityLine(story, kind = '') {
  const all = storySegmentNames(story);
  // A segment that already says the industry ("반도체(DS)" under 반도체) leaves the word out rather than repeat it.
  const word = all.some((name) => name.includes(String(kind || '').trim())) ? '' : String(kind || '').trim();
  const names = all;
  if (!names.length) return word ? `${word} 업종` : '';
  const line = (list) => (word ? `${word} · ${list.join('·')}` : `${list.join('·')} 사업`);
  for (const list of [names, names.slice(0, 1)]) if (line(list).length <= IDENTITY_MAX) return line(list);
  const bare = `${names[0]} 사업`;
  return bare.length <= IDENTITY_MAX ? bare : '';
}

// The reported segments worth naming under the name: the largest, then any other of at least a sixth of revenue (two at most).
function storySegmentNames(story) {
  const segments = (Array.isArray(story?.earnings?.segments) ? story.earnings.segments : [])
    .map((segment) => ({ name: segmentFaceName(segment), revenue: finite(segment?.revenue), share: finite(segment?.share) }))
    .filter((segment) => segment.name && segment.name !== '기타' && (segment.share ?? segment.revenue) > 0);
  if (!segments.length) return [];
  const total = segments.reduce((sum, segment) => sum + (segment.revenue || 0), 0);
  const shareOf = (segment) => segment.share ?? (total > 0 ? (segment.revenue / total) * 100 : 0);
  const ranked = segments.sort((a, b) => shareOf(b) - shareOf(a));
  return [ranked[0].name, ...ranked.slice(1).filter((segment) => shareOf(segment) >= 100 / 6).slice(0, 1).map((segment) => segment.name)];
}

/** True when the file is a usable story for this symbol (shape checked by scripts/ci-company-profile-contract-check.mjs). */
export function isCompanyStory(profile, symbol) {
  return !!profile && typeof profile === 'object' && String(profile.symbol || '').toUpperCase() === String(symbol || '').toUpperCase()
    && typeof profile.oneLine === 'string' && profile.oneLine.trim() !== '' && Array.isArray(profile.sources) && profile.sources.length > 0;
}

/** The story as AI context (src/ai/context/market-content.js, the company_story tool): the screen's dated prose in order. */
export function companyStoryContext(stored) {
  if (!stored?.symbol) return '';
  const story = datedStory(stored);
  const e = story.earnings || {}, ai = story.aiChain || {}, st = story.strategy || {}, w = story.watch || {};
  const lines = [
    `${story.symbol} 기업 이해(AIO 조사 ${story.researchedAt || '날짜 미상'}, ${e.period || '기간 미상'} 실적 기준, 공시·IR·실적발표 출처):`,
    story.oneLine,
    story.moat?.text ? `기술·해자: ${story.moat.text}` : null,
    (story.moneyFlow?.steps || []).length ? `돈의 흐름: ${story.moneyFlow.steps.map((h) => `${h.from}→${h.to}(${h.what})`).join(' / ')}` : null,
    e.revenue ? `실적: 매출 ${moneyText(e.revenue.value, e.revenue.unit)}${e.revenue.yoy != null ? `(전년 대비 ${e.revenue.yoy}%)` : ''}, 영업이익률 ${pctText(e.operatingMargin) || '미확인'}. 사업부: ${(e.segments || []).map((s) => `${segmentFaceName(s)} ${moneyText(s.revenue, s.unit) || '미확인'}`).join(', ')}` : null,
    ai.layer ? `AI 밸류체인: ${layerLabel(ai.layer) || ai.layer}. ${ai.position || ''}` : null,
    (story.competition?.arenas || []).length ? `경쟁: ${story.competition.arenas.map((a) => `${a.arena}(${POSITION_LABEL[a.position] || a.position || '위치 미상'}; ${(a.rivals || []).join(', ')})`).join(' / ')}` : null,
    (st.roadmap || []).length ? `로드맵: ${st.roadmap.map((m) => `${m.when} ${m.what}`).join(' / ')}` : null,
    (story.guidance?.latest || []).length ? `회사 가이던스: ${story.guidance.latest.map((g) => `${g.period} ${g.metric} ${g.value}(${g.givenOn || '날짜 미상'})`).join(' / ')}` : null,
    (w.confirms || []).length ? `맞아가는 신호: ${w.confirms.join(' / ')}` : null,
    (w.breaks || []).length ? `어긋나는 신호: ${w.breaks.join(' / ')}` : null,
    // The issue the stock turns on, both readings, and the structures under the numbers.
    ...debateContextLines(story),
    '이 조사 이후 새 실적이 나왔으면 그 내용이 우선한다. 매매 지시 없이 조건으로 답할 것.'
  ];
  return lines.filter(Boolean).join('\n');
}
