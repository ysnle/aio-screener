// The reads of a stored brief that the session faces print (오늘's why rows and report rows, 시장 상태's session read,
// 브리핑's 실적 table): the figures against the provider consensus, the release text in Korean units, the price after the
// report and when the report came out against its session. Split from event-briefs.js so 오늘 loads these
// without the producer's number check, the brief tiers and the 종목 card selectors; event-briefs.js re-exports them.
import { surprisePct, readNumber, usdPerShareText } from '../shared/number.js';
import { resolveMarketCalendarSession } from '../market/session/market-calendar.js';
import { hasLeadingIsoDay } from '../shared/session-date.js';
export const PROVISIONAL_WAITING = '원문 요약 정리 중';

/** A calendar-only brief whose headline still promises the filing's summary ("정리 중"). */
export const provisionalWaiting = (brief) => brief?.status === 'provisional' && String(brief.headline || '').endsWith(PROVISIONAL_WAITING);

// ---- vs expectations -------------------------------------------------------------------------------------------------
// A reported figure is compared with the provider estimate only when its text parses to one amount.
// The whole text must be one amount — "$5 million to $6 million", a negative or
// a bracketed loss, or an unknown unit is not compared (null). "bn"/"B", "mn"/"M", "tn"/"T", "K" are the usual short units.
const USD_SCALE = Object.freeze({ trillion: 1e12, tn: 1e12, t: 1e12, billion: 1e9, bn: 1e9, b: 1e9, million: 1e6, mn: 1e6, mm: 1e6, m: 1e6, thousand: 1e3, k: 1e3, '': 1 });
/**
 * A revenue figure's amount: its value, or the first of the value's restatements ("$3.155 billion; $3,155.2 million",
 * MRVL — the same amount twice) when the first one reads as one amount.
 */
export function revenueAmount(value) {
  return parseUsdAmount(value) ?? parseUsdAmount(String(value ?? '').split(/;\s*/)[0]);
}

export function parseUsdAmount(value) {
  const m = String(value ?? '').replace(/,/g, '').trim().match(/^(?:US)?\$\s*(\d+(?:\.\d+)?)\s*([A-Za-z]*)\.?$/);
  if (!m) return null;
  const scale = USD_SCALE[m[2].toLowerCase()];
  // A table figure without its unit ("$1,902,418" from a thousands column, "$ 173.0" from a millions column) is not
  // one amount either: the published -99.9% / -100% "예상 대비" lines came from those.
  return scale && m[2] !== '' ? Number(m[1]) * scale : null;
}

/** "$1.23" / "-$0.12" / "$(0.12)" → a per-share amount; anything else (a range, text, a unit) → null. */
export function parseUsdPerShare(value) {
  const text = String(value ?? '').replace(/,/g, '').trim();
  const bracket = text.match(/^\$?\s*\(\s*\$?\s*(\d+(?:\.\d+)?)\s*\)$/);
  if (bracket) return -Number(bracket[1]);
  const m = text.match(/^(-)?\s*\$?\s*(-)?\s*(\d+(?:\.\d+)?)$/);
  // One minus sign, before or after the dollar: '-$-0.12' has two and is not a figure (it read as -0.12).
  if (!m || (m[1] && m[2])) return null;
  return (m[1] || m[2] ? -1 : 1) * Number(m[3]);
}

// A foreign private issuer's release (6-K / 40-F / 20-F exhibit) is often in its
// home currency. Cameco's 'Revenue 619' is C$619 million; compared with the provider's USD-based consensus it printed
// '예상 대비 −14.6%' under a reported "revenue beat". A domestic filing (8-K) is compared as before (its text may mention
// the euro or the yen as an exposure); a foreign issuer's release is compared only when it is shown to be in US dollars:
// a stated presentation currency, else US$-prefixed amounts outnumbering other-currency ones.
export const FOREIGN_ISSUER_FORM = /\b(?:6-K|40-F|20-F)\b/;
const CURRENCY_NAME = '(U\\.?S\\.?|United States|Canadian|Australian|New Taiwan|Hong Kong|Singapore|New Zealand)\\s+dollars?|euros?|Japanese yen|Swiss francs?|pounds sterling|renminbi';
const PRESENTATION = new RegExp(`(?:\\b(?:in|of)\\s+(?:millions|thousands|billions)\\s+of|amounts?\\s+(?:are\\s+)?(?:in|expressed\\s+in|stated\\s+in|reported\\s+in|presented\\s+in))\\s+(?:${CURRENCY_NAME})`, 'i');
const US_PREFIX = /\bUS\$\s?\d|\bU\.S\.\s?\$\s?\d|\bUSD\s?\d/g;
const OTHER_PREFIX = /(?:\b(?:C|CA|A|AU|NT|HK|S|NZ)\$|€|£|¥|\b(?:EUR|GBP|JPY|CHF|TWD|HKD|CNY|RMB|CAD|AUD)\s?)\s?\d/g;
/** 'USD', 'other' or null (not shown) for a results release text. */
export function statedReportingCurrency(text) {
  const head = String(text || '').slice(0, 30000);
  const stated = head.match(PRESENTATION);
  if (stated) return /U\.?S\.?|United States/i.test(stated[0]) ? 'USD' : 'other';
  const us = (head.match(US_PREFIX) || []).length;
  const other = (head.match(OTHER_PREFIX) || []).length;
  if (us > other) return 'USD';
  if (other > us) return 'other';
  return null;
}
/** Whether a release's figures may be compared with the provider's (USD-based) consensus. */
export function consensusComparable({ form = '', currency = null } = {}) {
  return !FOREIGN_ISSUER_FORM.test(String(form || '')) || currency === 'USD';
}

// Which per-share amount the provider's EPS consensus (adjusted / non-GAAP by convention) is compared with.
// The report's own "GAAP 기준" line beside an adjusted line printed two comparisons (LLY, EME), and a GAAP value whose
// note named the adjusted amount was compared as is (INTC GAAP $0.60 read +50.2% against a $0.40 adjusted consensus;
// the adjusted $0.52 is +30.1%). One rule: the brief's adjusted line if it has one (only that line is compared); else
// an adjusted amount the line's own note names; a GAAP-labelled line alone is not compared; an unlabelled line (issuers
// that report GAAP only, AMZN, GOOGL) is compared and says it is the reported basis. "조정 전" is the unadjusted figure.
const ADJUSTED_RE = /non-?GAAP|비\s*GAAP|조정(?!\s*전)|adjusted/i;
const GAAP_RE = /\bGAAP\b|보고 기준|reported|조정\s*전/i;
const perShareValue = (value) => parseUsdPerShare(String(value ?? '').replace(/\s*per\s+(?:fully\s+)?(?:diluted\s+)?(?:common\s+)?share\b.*$/i, ''));
const isAdjustedLine = (figure) => ADJUSTED_RE.test(figure?.label || '') || ADJUSTED_RE.test(String(figure?.text || '').split(/[.。]/)[0]) && !GAAP_RE.test(String(figure?.text || '').split(/[.。]/)[0].replace(/non-?GAAP|비\s*GAAP/gi, ' '));
export function epsComparisonBasis(figure, figures = []) {
  if (figure?.metric !== 'eps_diluted') return null;
  const own = () => { const actual = perShareValue(figure.value); return actual == null ? null : { actual, basis: 'adjusted' }; };
  if (ADJUSTED_RE.test(figure.label || '')) return own();
  // A value carrying both bases ("$0.75 GAAP; $1.11 non-GAAP", MRVL 12/1) names its adjusted amount itself.
  const inValue = String(figure.value ?? '').match(/(\$\s*\(?\s*-?\d+(?:\.\d+)?\s*\)?)\s*(?:non-?GAAP|비\s*GAAP|adjusted|조정(?!\s*전))/i);
  if (inValue) { const actual = perShareValue(inValue[1]); if (actual != null) return { actual, basis: 'adjusted' }; }
  if (figures.some((other) => other !== figure && other?.metric === 'eps_diluted' && isAdjustedLine(other))) return null;
  // The note's own adjusted amount first: "조정 희석 EPS는 $5.91" beside a $4.94 value (HUBB) names a different figure.
  const note = `${figure.text || ''} ${figure.quote || ''}`;
  // A prior-period amount in the note ("전년 동기의 $0.76보다") is the comparison base, not this quarter's figure.
  const named = note.match(/(?:non-?GAAP|비\s*GAAP|조정(?!\s*전)|adjusted)(?:(?!전년|작년|prior|year[-\s]ago|last\s+year)[^$]){0,40}?(\$\s*\(?\s*-?\d+(?:\.\d+)?\s*\)?)/i);
  if (named) { const actual = perShareValue(named[1]); if (actual != null && actual !== perShareValue(figure.value)) return { actual, basis: 'adjusted-in-note', amount: named[1].replace(/\s+/g, '') }; }
  if (isAdjustedLine(figure)) return own();
  if (GAAP_RE.test(`${figure.label || ''} ${note}`.replace(/non-?GAAP|비\s*GAAP/gi, ' '))) return null;
  const actual = perShareValue(figure.value);
  return actual == null ? null : { actual, basis: 'reported' };
}

// One surprise per report: the briefing line, the reaction read and the 오늘 earnings story
// each derived the surprise their own way. AAPL read EPS +3.6% (GAAP $2.10, briefing) beside +1.1% (오늘), its annual
// $479B revenue read +314.1% against the quarter's estimate, and TLN's GAAP $2.88 read −68.3% where the provider's
// same-basis actual is −37.9%. One reader now: an annual line is not compared with a quarterly estimate; the EPS line
// is chosen by epsComparisonBasis; the provider's own actual (the calendar row market-day facts read, stamped by the
// producer as estimate.providerActual) is the compared amount when present, else the brief's.
// The period test once covered annual revenue only — POWL's 연간 희석 EPS read +40.3% and RGTI's 첫 9개월 매출 −60.7%
// beside the quarter's estimate. One classification for every metric: the label decides, else the quoted sentence when it
// names one period only. A row that names no period is the release's headline period, the quarter.
const CUMULATIVE_RE = /누적|반기|(?:첫|처음)\s*(?:6|9|여섯|아홉)\s*개월|(?:^|[^\d])[69]\s*개월|\bYTD\b|\byear[-\s]?(?<![A-Za-z])to(?![A-Za-z])[-\s]?date\b|(?:\bfirst\s+)?\b(?:six|nine|6|9)\s+months\b|\b(?:first|second)\s+half\b|\b[H][12]\b|\b9M\b/i;
const QUARTER_RE = /분기|quarter|\bQ[1-4]\b|\b[1-4]Q\b|three\s+months|(?:^|[^\d])3\s*개월|13\s+weeks/i;
const ANNUAL_RE = /연간|통년|회계연도|full[-\s]?year|annual|fiscal\s+year|twelve\s+months|(?:^|[^\d])12\s*개월|year\s+ended|\bFY\s?'?\d{0,4}\b/i;
const periodIn = (text) => [CUMULATIVE_RE.test(text) && 'cumulative', QUARTER_RE.test(text) && 'quarter', ANNUAL_RE.test(text) && 'annual'].filter(Boolean);
/** 'quarter', 'annual', 'cumulative' (9개월·누적·반기·YTD) or null when the row names no period. */
export function figurePeriod(figure) {
  const label = periodIn(String(figure?.label || ''));
  // "2026 회계연도 4분기" is the quarter; "4분기 누적" is cumulative.
  if (label.length) return label.includes('cumulative') ? 'cumulative' : label.includes('quarter') ? 'quarter' : 'annual';
  // A table cell's column header, kept by the producer (quote-scale.js quoteTable), before the row's own words.
  if (['quarter', 'annual', 'cumulative'].includes(figure?.table?.period)) return figure.table.period;
  const quoted = periodIn(String(figure?.quote || ''));
  return quoted.length === 1 ? quoted[0] : null;
}
// The provider consensus (calendar/earnings) is the quarter's estimate of the whole company's revenue and EPS. A revenue
// row for a part of it (APPN 전문 서비스 매출 read −78.8%, CEVA 로열티 매출 −12.9%) is another quantity. Briefs carry no
// scope field, so the label decides: once its period and year words are removed, only a total-revenue name is the whole
// ("매출", "총매출", "순매출", "매출 및 수익", "Total revenue", "Net sales"); any other qualifier is a part and is not compared.
export const CONSENSUS_PERIOD = 'quarter';
const PERIOD_WORDS = /\d{2,4}\s*년|\d{4}|회계연도|연간|통년|\d\s*분기|분기|누적|반기|(?:첫|처음)\s*\d+\s*개월|\d+\s*개월|\bQ[1-4]\b|\b[1-4]Q\b|\bFY\s?'?\d{0,4}\b|\b(?:fiscal|full[-\s]?year|quarter(?:ly)?|annual)\b/gi;
const TOTAL_REVENUE = /^(?:(?:총|순|전체|연결)\s*)?(?:매출액?|수익|영업수익)(?:\s*및\s*(?:기타\s*)?수익)?$|^(?:(?:total|net|consolidated)\s+)*\b(?:revenues?|sales)$/i;
/** 'total' when a revenue row is the company's whole revenue, 'part' for a segment or line; EPS is always 'total'. */
export function figureScope(figure) {
  if (figure?.metric !== 'revenue') return 'total';
  const name = String(figure?.label || '').replace(PERIOD_WORDS, ' ').replace(/[()·,:—-]/g, ' ').replace(/\s+/g, ' ').trim();
  return TOTAL_REVENUE.test(name) ? 'total' : 'part';
}
/** Whether a brief row is the consensus's quantity: the quarter (a row naming no period is the quarter) and the whole. */
export function consensusQuantityMatches(figure) {
  const period = figurePeriod(figure);
  return (period == null || period === CONSENSUS_PERIOD) && figureScope(figure) === 'total';
}
/**
 * A brief figure with the provider consensus (`estimate`: the earnings-calendar row) attached when the figure is the
 * consensus's quantity: total revenue, or the EPS line epsComparisonBasis picks (its basis named on the estimate). The
 * producer attaches it when it assembles a brief; a reader fills a brief assembled without it (the calendar row arrived
 * later) the same way. The figure unchanged when it is not compared or already carries an estimate.
 */
export function figureWithEstimate(figure, figures = [], estimate = null) {
  // An annual or cumulative (9개월) row is not compared with the quarter's consensus.
  if (!estimate || figure?.estimate || !consensusQuantityMatches(figure)) return figure;
  const stamp = { source: estimate.source || 'Finnhub', basis: 'provider-consensus-reference', seenBeforeReportAt: estimate.estimateLastSeenAt || null };
  if (figure.metric === 'revenue' && readNumber(estimate.revenueEstimate) != null) {
    const pct = surprisePct(revenueAmount(figure.value), Number(estimate.revenueEstimate));
    if (pct != null) return { ...figure, estimate: { value: Number(estimate.revenueEstimate), surprisePct: pct, ...stamp } };
  }
  if (figure.metric === 'eps_diluted' && readNumber(estimate.epsEstimate) != null) {
    // One per-share amount, its sign kept ("$(0.12)" is a loss), or no comparison.
    const comparison = epsComparisonBasis(figure, figures);
    const pct = comparison ? surprisePct(comparison.actual, Number(estimate.epsEstimate)) : null;
    if (pct != null) return { ...figure, estimate: { value: Number(estimate.epsEstimate), surprisePct: pct, ...stamp, actualBasis: comparison.basis, ...(comparison.amount ? { comparedAmount: comparison.amount } : {}) } };
  }
  return figure;
}

/** { pct, note, basis } for a brief figure against the provider consensus, or null when it is not compared. */
export function figureSurprise(figure, figures = [], { provisional = false } = {}) {
  const estimate = figure?.estimate;
  if (estimate?.surprisePct == null) return null;
  if (!consensusQuantityMatches(figure)) return null;
  const provider = readNumber(estimate.providerActual);
  const consensus = !estimate.basis || estimate.basis === 'provider-consensus-reference';
  if (provisional || !consensus || (figure.metric !== 'eps_diluted' && figure.metric !== 'revenue')) return { pct: estimate.surprisePct, note: '', basis: 'stored' };
  if (figure.metric === 'revenue') {
    const pct = provider != null ? surprisePct(provider, Number(estimate.value)) : estimate.surprisePct;
    return pct == null ? null : { pct, note: '', basis: provider != null ? 'provider' : 'stored' };
  }
  const basis = epsComparisonBasis(figure, figures);
  if (!basis) return null;
  if (provider != null) {
    const pct = surprisePct(provider, Number(estimate.value));
    return pct == null ? null : { pct, note: provider !== basis.actual ? `(조정 ${usdPerShareText(provider)} 기준)` : '', basis: 'provider' };
  }
  const pct = surprisePct(basis.actual, Number(estimate.value));
  if (pct == null) return null;
  return { pct, note: basis.basis === 'adjusted-in-note' ? `(조정 ${basis.amount} 기준)` : basis.basis === 'reported' ? '(보고 기준)' : '', basis: basis.basis };
}

// Release amounts and phrases copied in English ("$16.5 billion", "up 21%", "$1.89 per diluted share",
// "3-3/4 to 4 percent") read in Korean units on screen. Display only — the stored figure keeps the source text the
// parsers and gates read. Idempotent: a Korean string passes through unchanged.
const trimZero = (text) => text.replace(/\.0$/, '');
// A plain count in Korean scale words (1조 / 165억 / 25.2억 / 7,710만); `digits` widens the 억 decimals for a range.
function scaleKorean(value, digits = 1) {
  const eok = value / 1e8;
  if (eok >= 10000) return `${trimZero((eok / 10000).toFixed(1))}조`;
  if (eok >= 100) return `${Math.round(eok).toLocaleString('en-US')}억`;
  if (eok >= 1) return `${eok.toFixed(digits).replace(/(\.\d*[1-9])0+$|\.0+$/, '$1')}억`;
  return `${Math.round(value / 1e4).toLocaleString('en-US')}만`;
}
function usdKorean(usd) { return `${scaleKorean(usd)} 달러`; }
// Both ends of a range in one scale — '2.2억 to 2.2억' rounded two different figures to one.
function scalePair(a, b) {
  for (const digits of [1, 2]) {
    const left = scaleKorean(a, digits), right = scaleKorean(b, digits);
    if (left !== right) return `${left}~${right}`;
  }
  return scaleKorean(a, 2);
}
const USD_WORD_SCALE = { thousand: 1e3, million: 1e6, billion: 1e9, trillion: 1e12 };
const fraction = (whole, num, den) => Number(whole) + Number(num) / Number(den);
const num = (text) => Number(String(text).replace(/,/g, ''));
const NUM = String.raw`(\d[\d,]*(?:\.\d+)?)`;
const UNIT = String.raw`(thousand|million|billion|trillion)`;
const SEP = String.raw`\s*(?:\bto\b|\band\b|~|–|-)\s*`;
const BASIS = { 'Y/Y': '전년 대비 ', 'Q/Q': '전분기 대비 ' };
const OBJECT_AFTER_DALLAR = { 을: '를', 이: '가', 은: '는', 과: '와', 으로: '로' };

export function koreanReleaseText(text) {
  return String(text ?? '')
    // an accountant's "$(0.12)" and a "$-0.12" read "-$0.12", the sign style of usdPerShareText.
    .replace(new RegExp(String.raw`\$\s*(?:\(\s*${NUM}\s*\)|-\s*${NUM})`, 'g'), (m, a, b) => `-$${a || b}`)
    .replace(/(\d+)-(\d)\/(\d)\s*(?:\bto\b|~|–|-)\s*(\d+)(?:-(\d)\/(\d))?\s*percent/gi, (m, a, b, c, d, e, f) => `${fraction(a, b, c)}~${e ? fraction(d, e, f) : Number(d)}%`)
    .replace(/(\d+(?:\.\d+)?)\s*(?:\bto\b|~|–)\s*(\d+(?:\.\d+)?)\s*percent/gi, '$1~$2%')
    .replace(/\bbetween\s+(?=[$\d])/gi, '')
    .replace(/\b(?:approximately|approx\.|about|roughly|around)\s+(?=[$\d])/gi, '약 ')
    .replace(/(^|[\s(])~\s*(?=[$\d])/g, '$1약 ')
    // A table's range with its unit in a trailing note: '$2,825 - $2,875 (단위: 백만 달러)' (Synopsys, 12/8).
    .replace(new RegExp(String.raw`\$\s*${NUM}${SEP}\$\s*${NUM}\s*\(\s*단위\s*:\s*(천|백만|십억)\s*달러\s*\)`, 'g'), (m, a, b, unit) => {
      const scale = { 천: 1e3, 백만: 1e6, 십억: 1e9 }[unit];
      return `${scalePair(num(a) * scale, num(b) * scale)} 달러`;
    })
    // Money ranges: '$2.684 and $2.72 billion', '$91 to $92 billion', '$220 million to $225 million'.
    .replace(new RegExp(String.raw`\$\s*${NUM}\s*${UNIT}?${SEP}\$\s*${NUM}\s*${UNIT}\b(\s*달러)?`, 'gi'), (m, a, ua, b, ub) => {
      const scale = USD_WORD_SCALE[(ua || ub).toLowerCase()], scaleB = USD_WORD_SCALE[ub.toLowerCase()];
      return `${scalePair(num(a) * scale, num(b) * scaleB)} 달러`;
    })
    // Bare-unit ranges: '19.5 million~20.5 million pounds'.
    .replace(new RegExp(String.raw`${NUM}\s*${UNIT}${SEP}${NUM}\s*${UNIT}\b`, 'gi'), (m, a, ua, b, ub) => scalePair(num(a) * USD_WORD_SCALE[ua.toLowerCase()], num(b) * USD_WORD_SCALE[ub.toLowerCase()]))
    // '($2,047) million' is a loss.
    .replace(new RegExp(String.raw`\(\$?\s*${NUM}\)\s*${UNIT}\b`, 'gi'), (m, n, unit) => `-${usdKorean(num(n) * USD_WORD_SCALE[unit.toLowerCase()])}`)
    .replace(new RegExp(String.raw`(-)?\$\s*${NUM}\s*${UNIT}\b(\s*달러)?`, 'gi'), (m, sign, n, unit) => `${sign ? '-' : ''}${usdKorean(num(n) * USD_WORD_SCALE[unit.toLowerCase()])}`)
    // '15.4 billion 달러' (no $) and a bare '604.9 million'.
    .replace(new RegExp(String.raw`${NUM}\s*${UNIT}\s*달러`, 'gi'), (m, n, unit) => usdKorean(num(n) * USD_WORD_SCALE[unit.toLowerCase()]))
    .replace(new RegExp(String.raw`${NUM}\s*${UNIT}\b`, 'gi'), (m, n, unit) => scaleKorean(num(n) * USD_WORD_SCALE[unit.toLowerCase()]))
    .replace(/\bpounds\b/gi, '파운드')
    .replace(/\bU\s?3\s?O\s?8\b/g, 'U3O8')
    // A range already in Korean units: '150억 달러 to 160억 달러' → '150억~160억 달러'.
    .replace(/(\d[\d,.]*(?:조|억|만))\s*달러\s*(?:\bto\b|\band\b|~|–|-)\s*(\d[\d,.]*(?:조|억|만))\s*달러/g, '$1~$2 달러')
    // Percent ranges, with the Y/Y · Q/Q basis in front: '35% 증가 to 40% Y/Y' → '전년 대비 35~40% 증가'.
    .replace(/(?:\b(up|increased?|rose|grew|down|decreased?|fell|declined?)\s+)?(\d[\d,]*(?:\.\d+)?)%\s*(증가|감소)?\s*(?:\bto\b|~|–|\s-\s)\s*(\d[\d,]*(?:\.\d+)?)%(?:\s*(Y\/Y|Q\/Q))?/gi,
      (m, verb, a, dir, b, basis) => `${basis ? BASIS[basis.toUpperCase()] : ''}${a}~${b}%${dir ? ` ${dir}` : verb ? (/^(?:up|increase|rose|grew)/i.test(verb) ? ' 증가' : ' 감소') : ''}`)
    .replace(/(\d+(?:\.\d+)?)\s+-\s+(\d+(?:\.\d+)?)%/g, '$1~$2%')
    .replace(/\b(?:up|increased?|rose|grew)\s+(?:by\s+)?(약 )?(\d[\d,]*(?:\.\d+)?)\s*(?:%|percent)/gi, '$1$2% 증가')
    .replace(/\b(?:down|decreased?|fell|declined?)\s+(?:by\s+)?(약 )?(\d[\d,]*(?:\.\d+)?)\s*(?:%|percent)/gi, '$1$2% 감소')
    .replace(/(\d[\d,]*(?:\.\d+)?%(?:~\d[\d,]*(?:\.\d+)?%)?)\s*(Y\/Y|Q\/Q)/gi, (m, value, basis) => `${BASIS[basis.toUpperCase()]}${value}`)
    .replace(/\bY\/Y\b/gi, '전년 대비').replace(/\bQ\/Q\b/gi, '전분기 대비')
    .replace(/\b(?:up|increased?|rose)\s+(\d+(?:\.\d+)?)\s*ppts?\b/gi, '$1%p 상승')
    .replace(/\b(?:down|decreased?|fell)\s+(\d+(?:\.\d+)?)\s*ppts?\b/gi, '$1%p 하락')
    .replace(/(\d+(?:\.\d+)?)\s*ppts?\b/gi, '$1%p')
    .replace(/(\d+(?:\.\d+)?)\s*percent\b/gi, '$1%')
    .replace(/\s*per\s+(?:fully\s+)?(?:diluted\s+)?(?:common\s+)?share\b/gi, '')
    .replace(/\$\s+(\(?\d)/g, '$$$1')
    // Per-share ranges: '$1.13 to $1.16' → '$1.13~$1.16'.
    .replace(/(\$\d[\d,]*(?:\.\d+)?)\s*(?:\bto\b|\band\b|–)\s*(\$\d[\d,]*(?:\.\d+)?)/gi, '$1~$2')
    .replace(/\bnon-(?=GAAP\b)/gi, '비')
    // The model wrote the particle for 'million'; after conversion it follows '달러'.
    .replace(/달러(으로|을|이|은|과)(?=[\s.,·)]|$)/g, (m, particle) => `달러${OBJECT_AFTER_DALLAR[particle]}`)
    .replace(/(표결\s*)(\d+)\s*-\s*(\d+)|(\d+)\s*-\s*(\d+)(?=\s*표결)/g, (m, pre, a, b, c, d) => (pre ? `${pre}${a}대 ${b}` : `${c}대 ${d}`)) // FOMC vote "10 - 2"
    .replace(/(\d)\s*bps?\b/gi, '$1bp')
    .replace(QUALIFIER_RE, (m, ...groups) => QUALIFIER_WORDS.find((rule) => rule.re.test(m)).to(groups.find((g) => typeof g === 'string' && /\d/.test(g)) || ''))
    // A bound that leads its amount reads the same before any noun ("최소 100 net new employees", "최대 2.5 GW").
    .replace(/\b(?:at least|a minimum of|no less than)\s+(?=[$\d])/gi, '최소 ')
    .replace(/\b(?:up to|as much as|a maximum of|no more than)\s+(?=[$\d])/gi, '최대 ')
    .replace(/\+\/-\s*|\bplus or minus\s+/gi, '±')
    .replace(/(\d[\d,.]*%(?:\s*(?:초과|미만|약간 상회|약간 하회))?)\s*year[- ]over[- ]year/gi, '전년 대비 $1')
    .replace(/(\d[\d,.]*%(?:\s*(?:초과|미만|약간 상회|약간 하회))?)\s*quarter[- ]over[- ]quarter/gi, '전분기 대비 $1')
    .replace(/\b(low|mid|high)[- ](single|double)[- ]digits?(?:\s*(?:percent|%))?/gi, (m, at, size) => `${size.toLowerCase() === 'single' ? '한' : '두'} 자릿수 ${{ low: '초반', mid: '중반', high: '후반' }[at.toLowerCase()]}`)
    .replace(/\b(single|double)[- ]digits?\b/gi, (m, size) => `${size.toLowerCase() === 'single' ? '한' : '두'} 자릿수`)
    .replace(/(자릿수(?: 초반| 중반| 후반)?)\s+(?:revenue\s+)?growth\b/gi, '$1 성장');
}

// Guidance qualifiers (CRM "FY27 구독 및 지원 매출 성장률 · Slightly above 12%"): the producer keeps a guidance value in the
// release's own notation (event-brief-prompts.js), and this reader turned only its numbers into Korean, so a qualifier
// around the number stayed English on the face. The qualifiers a release puts on a guided number, in Korean: the amount
// keeps its place and the comparison word follows it ("12% 약간 상회", "40% 초과") or leads it ("최소 7.5억 달러").
const AMOUNT = String.raw`(-?\$?\d[\d,.]*(?:조|억|만)?(?:~-?\$?\d[\d,.]*(?:조|억|만)?)?(?:\s*(?:%p|%|달러|배|bp))?)`;
const QUALIFIER_WORDS = Object.freeze([
  { re: /^slightly\s+(?:above|over|higher than|more than)/i, to: (n) => `${n} 약간 상회` },
  { re: /^slightly\s+(?:below|under|lower than|less than)/i, to: (n) => `${n} 약간 하회` },
  { re: /^(?:more than|greater than|over|above|exceeding|in excess of)/i, to: (n) => `${n} 초과` },
  { re: /^(?:at least|a minimum of|no less than)/i, to: (n) => `최소 ${n}` },
  { re: /^(?:up to|as much as|a maximum of|no more than)/i, to: (n) => `최대 ${n}` },
  { re: /^(?:less than|fewer than|below|under)/i, to: (n) => `${n} 미만` }
]);
const QUALIFIER_RE = new RegExp(String.raw`\b(?:slightly\s+(?:above|over|higher than|more than|below|under|lower than|less than)|more than|greater than|over|above|exceeding|in excess of|at least|a minimum of|no less than|up to|as much as|a maximum of|no more than|less than|fewer than|below|under)\s+(?:약\s+)?((?:(?:전년|전분기) 대비 )?${AMOUNT})(?![\d%가-힣A-Za-z]|[.,]\d|\s*달러|\s+(?!(?:year|quarter)[- ]over)[A-Za-z])`, 'gi');
/** The qualifier phrases koreanReleaseText turns into Korean; one left on a face value is a reader defect (ci-event-briefs-check). */
export const RELEASE_QUALIFIER_LEFT = /\b(?:slightly|more than|greater than|at least|up to|less than|plus or minus|year[- ]over[- ]year|bps|single[- ]digits?|double[- ]digits?)\b/i;

const EXCHANGE_ZONE = Object.freeze({ US: ['America/New_York', 16], KR: ['Asia/Seoul', 15.5] });

/**
 * The exchange date of a release and whether it came after that day's close (a date-only filing counts as before).
 * A date-only stamp is the filed date as written (EDGAR and DART dates are exchange
 * dates; "2026-10-29T00:00:00Z" read in New York was 10/28), and the close is that day's registered close (13:00 on a
 * half day), not always 16:00.
 */
export function releaseSession(publishedAt, { market = 'US', dateOnly = false } = {}) {
  const ms = Date.parse(publishedAt || '');
  if (!Number.isFinite(ms)) return null;
  const exchange = market === 'KR' ? 'KR' : 'US'; // the session carries its exchange, so its first trading day reads that calendar
  if (dateOnly && hasLeadingIsoDay(String(publishedAt))) return { releaseDate: String(publishedAt).slice(0, 10), afterClose: false, market: exchange };
  const defaultClose = (EXCHANGE_ZONE[market] || EXCHANGE_ZONE.US)[1];
  const { date: releaseDate, hour, day } = exchangeClock(ms, market);
  const closeHour = day.status === 'open' && /^\d{2}:\d{2}$/.test(day.close || '') ? Number(day.close.slice(0, 2)) + Number(day.close.slice(3)) / 60 : defaultClose;
  return { releaseDate, afterClose: !dateOnly && hour >= closeHour, market: exchange };
}

/** The exchange date, the hour (decimal) and that day's registered session for a moment. */
export function exchangeClock(ms, market = 'US') {
  const [zone] = EXCHANGE_ZONE[market] || EXCHANGE_ZONE.US;
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(ms)).map((part) => [part.type, part.value]));
  const date = `${parts.year}-${parts.month}-${parts.day}`;
  return { date, hour: Number(parts.hour) + Number(parts.minute) / 60, hm: `${parts.hour}:${parts.minute}`, day: resolveMarketCalendarSession({ market: market === 'KR' ? 'KR' : 'US', date }) };
}

/**
 * the word for a latest-trade reaction — '장중' when the trade fell inside that exchange
 * day's regular session (a session still open), '장전' when it fell in that day's pre-market (04:00 to the open),
 * otherwise '시간외' (after the close, overnight).
 */
export function latestTradeWord(reaction, { market = 'US' } = {}) {
  const ms = Date.parse(reaction?.extendedAt || '');
  if (!Number.isFinite(ms)) return '시간외';
  const { hm, day } = exchangeClock(ms, market);
  if (day.status === 'open' && day.open && day.close && hm >= day.open && hm < day.close) return '장중';
  // A trade before that day's open is the pre-market's (CRM 08:05 ET after the previous evening's report).
  return day.status === 'open' && day.open && hm >= '04:00' && hm < day.open ? '장전' : '시간외';
}

/**
 * The one reaction of a report, for every reader (브리핑's after-hours line, 종목 머리, 재무 공시's reaction cell, the
 * chat). Two records read the same thing — the price after the report against the last regular close: the brief's own
 * latest trade (reaction basis 'latest-trade', extendedPct at extendedAt) and the after-hours artifact's row
 * (data.json afterHours: changePct at observedAt, with the session's extremes). 브리핑 printed RBRK -15.2% at 12/1 09:59
 * and 종목 머리 -17.5% at 21:05 for one reaction. Rule: once a regular session has closed on the report, that close (the
 * brief's reaction as is) everywhere; before it, the later-observed of the two prints, with its moment. The artifact's
 * extremes (highPct/lowPct) ride along only beside a print off the same close; whether "한때" is said is the reader's
 * threshold against the chosen print.
 * @param {object|null} reaction brief.reaction
 * @param {object|null} afterHours data.json afterHours ({ sessionDate, rows })
 * @param {string} symbol
 * @param {{ reportDay?: string|null }} [options] the report's day, the session whose close a brief without a reaction is read off
 * @returns {object|null} a reaction in the brief's shape (basis 'close' | 'latest-trade'), `source` 'brief' | 'after-hours'
 */
export function reportReaction(reaction, afterHours, symbol, { reportDay = null } = {}) {
  if (reaction && (Number.isFinite(readNumber(reaction.firstPct)) || reaction.firstMissing)) return reaction;
  const sym = String(symbol || '').toUpperCase();
  const base = reaction?.baseDate || reportDay;
  const row = afterHours && afterHours.sessionDate === base && Array.isArray(afterHours.rows)
    ? afterHours.rows.find((item) => String(item?.symbol || '').toUpperCase() === sym && readNumber(item.changePct) != null) || null : null;
  const own = reaction?.basis === 'latest-trade' && Number.isFinite(readNumber(reaction.extendedPct)) ? reaction : null;
  if (!row) return own ? { ...own, source: 'brief' } : reaction || null;
  const extremes = { highPct: readNumber(row.highPct), lowPct: readNumber(row.lowPct), highAt: row.highAt || null, lowAt: row.lowAt || null };
  const rowMs = Date.parse(row.observedAt || '');
  // The brief's print wins only when it is the later one; an untimed brief print loses to a timed row.
  // The row's extremes are percents off the row's regular close: beside the brief's print they ride along only when the
  // brief measured off that same close (same session, same price), else "한때 -17%" would sit against another base.
  const ownClose = readNumber(own?.baseClose), rowClose = readNumber(row.regularClose);
  const sameBase = own && own.baseDate === afterHours.sessionDate && ownClose != null && rowClose != null && Math.abs(ownClose - rowClose) <= 1e-6 * Math.abs(rowClose);
  if (own && Date.parse(own.extendedAt || '') > (Number.isFinite(rowMs) ? rowMs : -Infinity)) return { ...own, ...(sameBase ? extremes : {}), source: 'brief' };
  return { ...(reaction || {}), basis: 'latest-trade', baseDate: afterHours.sessionDate, baseClose: readNumber(row.regularClose), extendedPct: readNumber(row.changePct),
    extendedAt: Number.isFinite(rowMs) ? new Date(rowMs).toISOString() : null, sessions: 0, settled: false, ...extremes, source: 'after-hours' };
}

// When a report came out against its session, for the screens that order a report against a
// move (why-rows.js, 브리핑's 실적 table).
// Minutes after New York midnight of an instant, and its New York date.
function newYork(ms) {
  try {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(ms)).map((part) => [part.type, part.value]));
    return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
  } catch { return null; }
}
const OPEN_MIN = 9 * 60 + 30;
const CLOSE_MIN = 16 * 60;

/**
 * When a report came out against its day's regular session: 'bmo' (before the open), 'during', 'amc' (after the close)
 * or null. The brief's publication time on its own New York day decides; else the calendar's hour (bmo / amc).
 */
export function reportMoment(brief, calendar = null, { symbol = brief?.symbol, date = String(brief?.eventDate || '').slice(0, 10) } = {}) {
  const at = newYork(Date.parse(brief?.publishedAt || ''));
  if (at && at.date === date) return at.minutes < OPEN_MIN ? 'bmo' : at.minutes < CLOSE_MIN ? 'during' : 'amc';
  const row = (Array.isArray(calendar?.earnings) ? calendar.earnings : []).find((item) => item?.symbol === symbol && item.date === date);
  return row?.hour === 'bmo' || row?.hour === 'amc' ? row.hour : null;
}

/** The weekday before `date` (the session before it, holidays aside). */
export function weekdayBefore(date) {
  const t = new Date(`${date}T12:00:00Z`);
  do t.setUTCDate(t.getUTCDate() - 1); while ([0, 6].includes(t.getUTCDay()));
  return t.toISOString().slice(0, 10);
}

