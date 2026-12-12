// What scale a press-release figure is stated in, and which body figures its quote and exhibit vouch for.
//
// Without this the brief verifier would drop a release's core rows (MRVL) — net revenue, operating
// income, capex and both segment rows ("데이터센터 $2,650.4 million; 전년 대비 75%, 전분기 대비 22%") — because a
// results table states its unit once, in a caption ("(In millions)"), while the row the model quoted reads "Data center
// $ 2,650.4 $ 2,171.5 $ 1,517.9 75 % 22 %". The scale check compared "2650.4 million" with a quote that carried no scale
// word (unit-not-in-quote), and a growth or margin figure the release prints in another column or sentence was dropped
// because it was not inside the quote (number-not-in-source). Of the 559 rows dropped across the 98 stored briefs, 495
// were these two reasons.
//
// The rule, still exact digits and no tolerance:
//  - a quote's bare amounts take the scale of the table caption they sit under (the nearest "(in thousands|millions|
//    billions …)" before the quote, with no prose sentence between the caption and the quote); an amount with its own
//    scale word keeps it;
//  - every amount is compared in units (2,650.4 million = 2.6504 billion = 2,650,400 thousand), so the body may restate
//    the quote's amount at another scale;
//  - a body amount stated more precisely than the quote ("$3,155.2 million" beside "$3.155 billion") stands when its digits
//    are in the exhibit and it rounds to the quote's amount at the quote's own precision (at least three significant
//    digits and one decimal there);
//  - a percent stands when the quote prints it, or when the exhibit prints it in the same sentence or table row as a number
//    equal to one of the quote's amounts (a 52% margin printed elsewhere does not vouch for "매출 52% 증가"), or when it is
//    the signed change between the quote's first amount and another amount of the quote and the body reads it the same
//    way (sign or direction word) — then the value is ours (the item's `computed`), not the model's.
// A figure the exhibit does not hold at an equivalent scale is still dropped.
import { BARE_AMOUNT_RE, isBareAmount } from './brief-figures.js';

const EXP_OF = Object.freeze({ trillion: 12, tn: 12, 조: 12, billion: 9, bn: 9, b: 9, 십억: 9, 억: 8, million: 6, mn: 6, m: 6, 백만: 6, 만: 4, thousand: 3, k: 3, 천: 3 });
const SCALED_RE = /(\d[\d,]*(?:\.\d+)?)\s*(trillion|billion|million|thousand|(?<![a-z])(?:tn|bn|mn)(?![a-z])|조|십억|억|백만|천|만|[bmk](?![a-z]))/gi;
const NUMBER_RE = /\d[\d,]*(?:\.\d+)?/g;
const PERCENT_RE = /(\d[\d,]*(?:\.\d+)?)\s*\)?\s*(?:%|퍼센트|percent\b|per\s+cent\b)/gi;
// "(In millions, except per share amounts)", "(in thousands)", "($ in millions)", "(Amounts in millions of U.S. dollars)".
const CAPTION_RE = /\([^()]{0,40}?\bin\s+(thousands|millions|billions)\b[^()]{0,80}\)/gi;
const CAPTION_EXP = Object.freeze({ thousands: 3, millions: 6, billions: 9 });
// Prose between a caption and the quote ends the table: a word, a full stop, then a capitalised word.
const SENTENCE_BREAK_RE = /[a-z]{2,}[.!?]["”’]?\s+["“(]?[A-Z][a-z]/;
const TABLE_REACH = 8000;

const plain = (token) => String(token).replace(/,/g, '');

/** `digits` × 10^exp as an exact decimal string ("2650.4", 6 → "2650400000"). */
export function shiftDecimal(digits, exp) {
  const raw = plain(digits);
  if (!/^\d+(?:\.\d+)?$/.test(raw)) return null;
  let [int, frac = ''] = raw.split('.');
  if (exp >= 0) {
    const pad = frac.padEnd(exp, '0');
    int += pad.slice(0, exp);
    frac = pad.slice(exp);
  } else {
    const n = -exp;
    const padded = int.padStart(n + 1, '0');
    frac = padded.slice(padded.length - n) + frac;
    int = padded.slice(0, padded.length - n);
  }
  int = int.replace(/^0+(?=\d)/, '');
  frac = frac.replace(/0+$/, '');
  return frac ? `${int}.${frac}` : int;
}

const decimalsOf = (token) => (plain(token).split('.')[1] || '').length;
const significantDigits = (token) => plain(token).replace('.', '').replace(/^0+/, '').length;

/** The table caption `index` sits under: { text, exp, end } (end = where the caption closes), or null for prose or no caption. */
function captionAt(source, index) {
  if (!(index >= 0)) return null;
  const from = Math.max(0, index - TABLE_REACH);
  const before = source.slice(from, index);
  let last = null;
  for (const m of before.matchAll(CAPTION_RE)) last = m;
  if (!last) return null;
  // The quote's first letters count: a quote that opens a sentence ("income. Headcount was") is prose.
  const between = before.slice(last.index + last[0].length) + source.slice(index, index + 3);
  if (SENTENCE_BREAK_RE.test(between)) return null;
  const exp = CAPTION_EXP[last[1].toLowerCase()];
  return exp == null ? null : { text: last[0], exp, end: from + last.index + last[0].length };
}

/** The scale (10^exp) of the table caption `index` sits under, or null when the quote is prose or no caption is near. */
export function captionExpAt(source, index) {
  return captionAt(source, index)?.exp ?? null;
}

// A value copied from a table row keeps the row's digits and loses the caption's scale: Ciena's 12/10 operating income
// was shown as "$237,024" (dollars) from a table in thousands. The value is restated with the caption's own scale word,
// so every reader converts the same amount. A value that already carries a scale, or a quote in prose, is left alone.
const CAPTION_WORD = Object.freeze({ 3: 'thousand', 6: 'million', 9: 'billion' });
export { isBareAmount };
export function captionScaledValue(value, quote, source) {
  const m = String(value ?? '').match(BARE_AMOUNT_RE);
  if (!m) return null;
  const index = String(source || '').toLowerCase().indexOf(String(quote || '').toLowerCase());
  const exp = captionExpAt(String(source || ''), index);
  const word = CAPTION_WORD[exp];
  if (!word || !quoteAmounts(quote, exp).some((amount) => amount.exp === exp && amount.token === plain(m[1]))) return null;
  return `${String(value).trim()} ${word}`;
}

// The table a quoted row sits in, kept with the row because the stored quote has no header: which period the value's
// column is (a results table prints the quarter beside the year to date, "Three Months Ended … Nine Months Ended …")
// and the currency the caption names. Only the header group nearest the row counts (a caption may cover several tables).
const PERIOD_HEAD_RE = /\b(?:(three|six|nine|twelve)\s+months|(quarter|fiscal\s+year|year))\s+ended\b|\byear[-\s]to[-\s]date\b/gi;
const HEAD_GAP = 200;
const periodOfHead = (m) => {
  const months = (m[1] || '').toLowerCase();
  if (months === 'three' || /^quarter/i.test(m[2] || '')) return 'quarter';
  if (months === 'six' || months === 'nine' || !m[1] && !m[2]) return 'cumulative';
  return 'annual';
};
const CAPTION_CURRENCY = [[/Canadian|C\$/i, 'CAD'], [/New\s+Taiwan|NT\$/i, 'TWD'], [/\beuros?\b|€/i, 'EUR'], [/\byen\b/i, 'JPY'], [/\bU\.?S\.?\s*dollars|\bUSD\b|\$/i, 'USD']];
/** { period?, currency? } of the table a value's quoted row sits in, or null when the row is not under a caption. */
export function quoteTable(value, quote, source) {
  const text = String(source || '');
  const index = text.toLowerCase().indexOf(String(quote || '').toLowerCase());
  const caption = captionAt(text, index);
  // The value as stored, or as captionScaledValue restated it ("$170,054 thousand").
  const m = String(value ?? '').replace(/\s*\b(?:thousand|million|billion)\s*$/i, '').match(BARE_AMOUNT_RE);
  if (!caption || !m) return null;
  const amounts = quoteAmounts(quote, caption.exp).filter((a) => a.exp === caption.exp && isAnchorAmount(a));
  const column = amounts.findIndex((a) => a.token === plain(m[1]));
  const heads = [...text.slice(caption.end, index).matchAll(PERIOD_HEAD_RE)];
  let group = [];
  heads.forEach((head, i) => { if (i && head.index - heads[i - 1].index > HEAD_GAP) group = []; group.push(periodOfHead(head)); });
  const kinds = group.filter((kind, i) => kind !== group[i - 1]);
  const period = column >= 0 && kinds.length && amounts.length % kinds.length === 0 ? kinds[Math.floor(column / (amounts.length / kinds.length))] : null;
  const currency = (CAPTION_CURRENCY.find(([re]) => re.test(caption.text)) || [])[1] || null;
  return period || currency ? { ...(period ? { period } : {}), ...(currency ? { currency } : {}) } : null;
}

/** The amounts of a quote: { token, exp (null = unscaled), units (exact string or null) }. Percent values left out. */
export function quoteAmounts(quote, captionExp = null) {
  const text = String(quote || '');
  const out = [];
  const taken = [];
  for (const m of text.matchAll(SCALED_RE)) {
    const exp = EXP_OF[m[2].toLowerCase()];
    if (exp == null) continue;
    out.push({ token: plain(m[1]), exp, units: shiftDecimal(m[1], exp), at: m.index });
    taken.push([m.index, m.index + m[0].length]);
  }
  const percentSpans = [...text.matchAll(PERCENT_RE)].map((m) => [m.index, m.index + m[0].length]);
  for (const m of text.matchAll(NUMBER_RE)) {
    const span = [m.index, m.index + m[0].length];
    const inside = (spans) => spans.some(([a, b]) => span[0] >= a && span[0] < b);
    if (inside(taken) || inside(percentSpans)) continue;
    out.push({ token: plain(m[0]).replace(/\.$/, ''), exp: captionExp, units: captionExp == null ? null : shiftDecimal(m[0].replace(/\.$/, ''), captionExp), at: m.index });
  }
  return out.sort((a, b) => a.at - b.at);
}

/** The percent values a text prints ("75 %", "(9 )%", "52 percent"), commas dropped, trailing zeros also without. */
export function percentTokens(text) {
  const set = new Set();
  for (const m of String(text || '').matchAll(PERCENT_RE)) {
    const token = plain(m[1]);
    set.add(token);
    if (/\.\d*0$/.test(token)) set.add(token.replace(/0+$/, '').replace(/\.$/, ''));
  }
  return set;
}

/** A body's scaled amounts: { token, exp, units }. */
export function bodyScaledAmounts(body) {
  return [...String(body || '').matchAll(SCALED_RE)].map((m) => {
    const exp = EXP_OF[m[2].toLowerCase()];
    return exp == null ? null : { token: plain(m[1]), exp, units: shiftDecimal(m[1], exp) };
  }).filter(Boolean);
}

/** Whether `units` restates the quote amount `amount` at a finer precision (rounds to it at its displayed precision). */
function roundsTo(units, amount) {
  if (amount.exp == null || !amount.units || decimalsOf(amount.token) < 1 || significantDigits(amount.token) < 3) return false;
  const atScale = shiftDecimal(units, -amount.exp);
  if (atScale == null) return false;
  return Number(atScale).toFixed(decimalsOf(amount.token)) === Number(amount.token).toFixed(decimalsOf(amount.token));
}

/** The signed change between the quote's first amount and another of its amounts whose size prints as `token`, or null. */
function recomputedPercent(token, amounts) {
  const target = plain(token);
  const d = decimalsOf(target);
  const values = amounts.filter((a) => a.units != null || a.exp == null).map((a) => ({ token: a.token, value: Number(a.units ?? a.token) })).filter((a) => Number.isFinite(a.value) && a.value !== 0);
  if (values.length < 2 || values.length > 6) return null;
  const [current, ...others] = values;
  for (const other of others) {
    const change = (current.value / other.value - 1) * 100;
    if (Math.abs(change).toFixed(d) === Number(target).toFixed(d)) return { value: change.toFixed(d), basis: 'change', from: [current.token, other.token] };
  }
  return null;
}

/**
 * The sign the body gives a percent: negative when the token is printed as "(9)%", "-9%" or "−9%", otherwise the body's
 * direction words (the verifier's directionOf: 'down' → negative, 'up' → positive); a bare percent with no words reads
 * as a rise.
 */
function bodySign(body, token, direction) {
  const text = String(body || '');
  const escaped = token.replace(/\./g, '\\.');
  if (new RegExp(`\\(\\s*${escaped}\\s*\\)|[-−]\\s*${escaped}`).test(text.replace(/,/g, ''))) return -1;
  return direction && direction(text) === 'down' ? -1 : 1;
}

// A sentence ends at "word. Capital"; a table row ends where a figure ("…75 %", "…$ 1,517.9", "…(12)") is followed by the
// next row's capitalised label ("Total Net Revenue", "Non-GAAP gross margin", "GAAP operating expenses").
const SEGMENT_BREAK_RE = /[a-z]{2,}[.!?]["”’]?\s+(?=["“(]?[A-Z][a-z])|[\d%)][.]?\s+(?=[A-Z][A-Za-z])/g;
const SEGMENT_MAX = 600;
const isAnchorAmount = (a) => !(a.exp == null && (/^(?:19|20)\d\d$/.test(a.token) || Number(a.token) < 10));

/** The exhibit cut into sentences and table rows: { at, text }. */
export function exhibitSegments(source) {
  const text = String(source || '');
  const cuts = [0];
  for (const m of text.matchAll(SEGMENT_BREAK_RE)) cuts.push(m.index + m[0].length);
  cuts.push(text.length);
  const out = [];
  for (let i = 0; i < cuts.length - 1; i += 1) {
    if (cuts[i + 1] > cuts[i]) out.push({ at: cuts[i], text: text.slice(cuts[i], Math.min(cuts[i + 1], cuts[i] + SEGMENT_MAX)) });
  }
  return out;
}

/** Whether a segment prints a number equal to one of the quote's amounts (same units at any scale, or rounding to it). */
function segmentHoldsAmount(segment, source, anchors) {
  const seg = quoteAmounts(segment.text, captionExpAt(source, segment.at));
  return seg.some((s) => anchors.some((q) => (q.units && s.units && (q.units === s.units || roundsTo(s.units, q) || roundsTo(q.units, s)))
    || (q.exp == null && s.token === q.token)));
}

/** The exhibit percents tied to the quote: printed in a sentence or table row that also prints one of its amounts. */
export function localPercents(source, quote, amounts, segments = null) {
  const anchors = amounts.filter(isAnchorAmount);
  const quotePercents = percentTokens(quote);
  const out = new Set();
  for (const segment of segments || exhibitSegments(source)) {
    const printed = percentTokens(segment.text);
    if (!printed.size) continue;
    const tied = anchors.length ? segmentHoldsAmount(segment, source, anchors) : [...quotePercents].some((p) => printed.has(p));
    if (tied) for (const p of printed) out.add(p);
  }
  return out;
}

/**
 * What a quote and its exhibit vouch for in an item's body. `source` is the normalized exhibit text (case kept),
 * `numbers` its number set (event-briefs.js sourceNumberSet).
 * @returns {{ covered: Set<string>, wrongScale: string[], derived: object[] }} body tokens settled by scale or percent rule,
 *   body amounts whose scale the quote does not hold (as "2650.4m"-style labels), percents we computed
 */
export function scaleEvidence(body, quote, { source = '', numbers = new Set(), segments = null, direction = null } = {}) {
  const lowerSource = source.toLowerCase();
  const lowerQuote = String(quote || '').toLowerCase();
  const index = lowerSource.length === source.length ? lowerSource.indexOf(lowerQuote) : -1;
  const amounts = quoteAmounts(quote, captionExpAt(source, index));
  const quoteUnits = new Set(amounts.map((a) => a.units).filter(Boolean));
  const percents = localPercents(source, quote, amounts, segments);
  const quotePercents = percentTokens(quote);
  const covered = new Set();
  const wrongScale = [];
  const derived = [];
  const SHORT = { 12: 't', 9: 'b', 8: 'e', 6: 'm', 4: 'w', 3: 'k' };
  for (const amount of bodyScaledAmounts(body)) {
    // Finer than the quote ("$3,155.2 million" beside "$3.155 billion") or coarser ("$3.155 billion" beside the table's
    // "3,155.2" in millions): either way the body's own digits are in the exhibit and one rounds to the other.
    const inExhibit = numbers.has(amount.token) || numbers.has(amount.token.replace(/\.0+$/, ''));
    const ok = quoteUnits.has(amount.units)
      || (inExhibit && amounts.some((q) => roundsTo(amount.units, q) || (q.units && roundsTo(q.units, amount))));
    if (ok) covered.add(amount.token);
    else wrongScale.push(`${Number(amount.token)}${SHORT[amount.exp] || ''}`);
  }
  for (const token of percentTokens(body)) {
    if (quotePercents.has(token) || percents.has(token)) { covered.add(token); continue; }
    const computed = recomputedPercent(token, amounts);
    // The change we computed carries its sign; the body must read the same way ("감소"/"(34)%" for a fall).
    if (computed && Math.sign(Number(computed.value)) * bodySign(body, token, direction) >= 0) { covered.add(token); derived.push(computed); }
  }
  return { covered, wrongScale, derived };
}
