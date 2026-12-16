// v59.69 (owner 2026-11-03, "좋은 실적에도 왜 떨어지지?"): why a stock moved the way it did after its report, read as a
// short ladder of checks a reader would run — did the numbers beat, what did guidance say, how far had the price run
// into the report, did the market or its group move the same way, and what the reports name (spending, execution,
// management). Each rung is measured from the brief, the closes or the reported reasons; the conclusion is the first
// rung that explains the move, and a move nothing explains says so instead of guessing.
import { readNumber } from '../shared/number.js';
import { figureSurprise } from './brief-read.js';
import { claim, say, sayJoin, NOTHING } from '../shared/claim.js';

const GUIDE_WEAK = /(?:전망|가이던스|guidance|outlook)[^.]{0,40}(?:못 미|밑돌|하회|하향|낮|신중|보수|부진|우려|실망)/i;
// Step 4: "매출총이익률 전망은 시장 기대보다 낮아" (AAPL) is an outlook below the estimate, not only 신중.
const GUIDE_BELOW = /(?:전망|가이던스|guidance|outlook)[^.]{0,40}(?:못 미|밑돌|하회|(?:기대|예상|컨센서스)(?:보다|에)?\s*(?:낮|못))/i;
const GUIDE_STRONG = /(?:전망|가이던스|guidance|outlook)[^.]{0,40}(?:상향|높|웃돌|상회|올려|올렸)/i;

// The same comparison the briefing line prints (figureSurprise) — not the stored percentage on its own.
const firstSurprise = (figures, metric, provisional) => {
  for (const figure of figures || []) {
    if (figure?.metric !== metric) continue;
    const read = figureSurprise(figure, figures, { provisional });
    if (Number.isFinite(read?.pct)) return read.pct;
  }
  return null;
};

/** Beat, miss or in line on revenue and EPS, on the basis the briefing line prints. */
export function resultVerdict(figures = [], { provisional = false } = {}) {
  const revenuePct = firstSurprise(figures, 'revenue', provisional);
  const epsPct = firstSurprise(figures, 'eps_diluted', provisional);
  return { revenue: surpriseSide(revenuePct), eps: surpriseSide(epsPct), revenuePct, epsPct };
}

export const SIDE_WORD = Object.freeze({ beat: '상회', miss: '하회', inline: '부합' });
// The per-side rule every reader of a surprise follows: beat at +1% or more, miss at -1% or less, else in line; the
// percentage is printed only between 0.05% and 100% (beyond, an estimate near zero; below, it reads as 0.0%).
export const surpriseSide = (pct) => (pct == null ? null : pct >= 1 ? 'beat' : pct <= -1 ? 'miss' : 'inline');
export const printsPct = (pct) => pct != null && Math.abs(pct) <= 100 && Math.abs(pct) >= 0.05;
// A surprise beyond ±100% (an estimate near zero) reads as the word; one that rounds to 0.0% is the word too ('예상 대비
// 0.0%' read as a missing figure).
function sideSaid(label, side, pct, subject, measure, asOf) {
  if (!side) return NOTHING;
  if (!printsPct(pct)) return say('{label} 예상 {word}', { label, word: SIDE_WORD[side] });
  return say('{label} 예상 대비 {p}', { label, p: claim({ subject, measure, asOf, figures: [{ value: pct, unit: 'pct', basis: measure, label }] }) });
}

/**
 * A report's result against the estimate in the one wording every screen and the chat print: "매출 예상 대비 +5.1%, EPS
 * 예상 상회", "(잠정)" after it for a provisional brief. Per side (resultVerdict, the same metric for the same word): a
 * percentage only between 0.05% and 100%, else the word. 브리핑's after-hours line took the first figure carrying any
 * surprise and called it EPS (RBRK: the revenue +5.1% printed as "EPS 예상 대비 +5.1%", EPS was +222%).
 * @returns {{ text: string, claims: object[] }} NOTHING when neither side is compared
 */
export function resultSaid(brief, { asOf = null } = {}) {
  const day = asOf || String(brief?.eventDate || '').slice(0, 10) || null;
  const subject = `stock:${String(brief?.symbol || '').toUpperCase()}`;
  const result = resultVerdict(brief?.figures || [], { provisional: brief?.status === 'provisional' });
  const compared = sayJoin([sideSaid('매출', result.revenue, result.revenuePct, subject, 'revenueSurprise', day),
    sideSaid('EPS', result.eps, result.epsPct, subject, 'epsSurprise', day)], ', ');
  // A provisional brief's figures are the provider's tally before the filing is read.
  return compared.text && brief?.status === 'provisional' ? say('{n}(잠정)', { n: compared }) : compared;
}

/**
 * Raised, weak or none: the release's own guidance rows first, then what the reports said about the outlook. A kept
 * outlook is not weak on its own; `guidanceLabel` names which weak it was — the company cut its own range, the reports
 * set it below the estimate, or they only called it cautious.
 */
export function guidanceTone(brief) {
  const own = (brief?.guidance || []).map((row) => `${row.label || ''} ${row.text || ''}`).join(' ');
  if (/하향|낮춰|낮췄|\blowered\b|\bcut\b/i.test(own)) return 'weak';
  const reported = (brief?.reasons?.points || []).map((point) => point.text).join(' ');
  if (GUIDE_WEAK.test(reported)) return 'weak';
  if (/상향|높여|높였|\braised\b/i.test(own) || GUIDE_STRONG.test(reported)) return 'raised';
  return own ? 'given' : null;
}

// A guidance amount's midpoint: "$3.900 billion +/- 5%" → 3.9e9; "$3.241 billion to $3.245 billion" → 3.243e9.
const SCALE = { billion: 1e9, bn: 1e9, b: 1e9, million: 1e6, mn: 1e6, m: 1e6 };
const PLUS_MINUS = /plus or minus|\+\/-|±/i;
const FULL_YEAR = /연간|회계연도 매출|full[- ]year|annual|\bFY\b/i;
/** This quarter's reported revenue row: a full-year row is not the quarter a next-quarter guide follows (PLAB listed 연간 매출 first). */
export const quarterRevenueFigure = (brief) => (brief?.figures || []).find((row) => row?.metric === 'revenue' && !FULL_YEAR.test(String(row.label || ''))) || null;
export function guidanceMidpoint(value) {
  // "$1.85 billion plus or minus $50 million" is centred on its first amount, not on the mean of the two amounts.
  const centred = String(value || '').split(PLUS_MINUS);
  if (centred.length > 1) return guidanceMidpoint(centred[0]);
  const amounts = [...String(value || '').replace(/,/g, '').matchAll(/\$\s*(\d+(?:\.\d+)?)\s*(billion|million|(?<![a-z])(?:bn|mn)|b|m)\b/gi)].map((m) => Number(m[1]) * SCALE[m[2].toLowerCase()]);
  if (!amounts.length || amounts.length > 2) return null;
  return amounts.length === 2 ? (amounts[0] + amounts[1]) / 2 : amounts[0];
}
// Only period and accounting qualifiers may precede consolidated revenue. A product or region is a different metric.
export const isRevenueGuide = (row) => /^(?:\s|FY|Q[1-4]|\d|년|회계연도|연간|분기|다음|이번|예상|가이던스|전망|GAAP|비|연결|전사|전체|총|순|total|net|consolidated)*(?:매출(?:액)?|revenues?)(?=$|\s|\(|성장률)/i.test(row?.label || '') && !/총이익|이익률|마진|margin/i.test(row.label);

/**
 * The next quarter's revenue guidance row and the expectation it can be held against: { row, mid, estimate, vsPct } —
 * `estimate` the calendar's revenue estimate for the company's next report after this one (null when the calendar has
 * none: the consensus artifact carries EPS only), `vsPct` the midpoint against it. null without a quarter revenue guide.
 */
export function nextQuarterGuide(brief, calendar = null) {
  const row = (Array.isArray(brief?.guidance) ? brief.guidance : []).find((item) => isRevenueGuide(item) && /[1-4]\s*분기|\bQ[1-4]\b|다음 분기/i.test(item.label));
  if (!row) return null;
  const day = String(brief?.eventDate || '').slice(0, 10);
  const mid = guidanceMidpoint(row.value);
  const next = (Array.isArray(calendar?.earnings) ? calendar.earnings : []).concat(Array.isArray(calendar?.upcoming) ? calendar.upcoming : [])
    .filter((item) => item?.symbol === brief.symbol && String(item.date || '') > day && readNumber(item.revenueEstimate) != null).sort((a, b) => a.date.localeCompare(b.date))[0];
  const estimate = next ? Number(next.revenueEstimate) : null;
  return { row, mid, estimate, vsPct: mid && estimate ? (mid / estimate - 1) * 100 : null };
}
/**
 * The guide against the market's expectation: the difference when there is an estimate, else nothing — a missing estimate
 * is a collection fact, not face text (DESIGN §6.1-8).
 */
export function expectationSaid(next, subject, asOf) {
  if (!next || next.vsPct == null) return NOTHING;
  return say('다음 분기 컨센서스 대비 {p}', { p: claim({ subject, measure: 'guidanceMidVsConsensus', asOf, figures: [{ value: next.vsPct, unit: 'pct', basis: 'guidanceMidVsConsensus', label: '가이던스 중간값 / 다음 분기 매출 컨센서스' }] }) });
}

// v60.85 (CRM 12/2: "가이던스 상향" beside -9%): a raise is the company's own range moved against its own earlier range, not
// a verdict on what the market expected. The word names the period, the line item, the midpoint and that basis
// ("연간 매출 전망 중간값 상향(회사 기준)"); a raise only the reports state is "전망 상향 보도".
const OWN_RAISE = /상향|높여|높였|\braised\b/i;
function ownRaiseWord(brief) {
  const row = (brief?.guidance || []).find((item) => OWN_RAISE.test(`${item?.label || ''} ${item?.text || ''}`));
  if (!row) return null;
  const label = String(row.label || '');
  const period = /[1-4]\s*분기|\bQ[1-4]\b|다음 분기/i.test(label) ? '분기' : /\bFY(?![A-Za-z])|연간|회계연도|\d{4}\s*년/i.test(label) ? '연간' : '';
  const item = label.replace(/\([^)]*\)/g, '').replace(/[1-4]\s*분기|\bQ[1-4]\b|다음 분기|\bFY\s*\d{0,4}\b|\d{4}\s*(?:회계)?(?:연도|년)|연간|회계연도|가이던스|전망/gi, ' ').replace(/\s+/g, ' ').trim();
  const mid = /중간값|midpoint/i.test(`${row.text || ''} ${row.quote || ''}`) ? ' 중간값' : '';
  return `${[period, item, '전망'].filter(Boolean).join(' ')}${mid} 상향(회사 기준)`;
}

export function guidanceLabel(brief) {
  const tone = guidanceTone(brief);
  if (tone === 'raised') return ownRaiseWord(brief) || '전망 상향 보도';
  if (tone !== 'weak') return null;
  const own = (brief?.guidance || []).map((row) => `${row.label || ''} ${row.text || ''}`).join(' ');
  if (/하향|낮춰|낮췄|\blowered\b|\bcut\b/i.test(own)) return '가이던스 하향';
  return GUIDE_BELOW.test((brief?.reasons?.points || []).map((point) => point.text).join(' ')) ? '가이던스 하회' : '전망 신중';
}
