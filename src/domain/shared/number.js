export function finiteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

export function readNumber(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string' || !value.trim()) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export function isFiniteNumber(value) {
  return typeof value === 'number' && Number.isFinite(value);
}

export function signedText(value, digits = 1, unit = '', { plus = true } = {}) {
  const number = readNumber(value);
  if (number == null) return '—';
  const text = Math.abs(number).toFixed(digits);
  return `${Number(text) === 0 ? '' : number > 0 ? (plus ? '+' : '') : '-'}${text}${unit}`;
}

/**
 * The one percent-change form (review C-09: the 종목 head read '▼ 5.46%' where every other screen read '-5.5%'):
 * a sign on every non-zero change, CHANGE_DIGITS decimals, '%'. A change that prints as zero has no sign. An arrow, a
 * colour or a word may sit beside it; none replaces the sign. A missing input prints '—'.
 */
export const CHANGE_DIGITS = 1;
export const changeText = (value) => signedText(value, CHANGE_DIGITS, '%');
/** The direction of a change as changeText prints it ('up' | 'down' | null for a printed zero or no number). */
export const changeDirection = (value) => directionOf(value, CHANGE_DIGITS);
/** A percent as a screen prints a span change (one decimal), for telling ties apart: two groups at -5.5% are one band. */
export const displayedPct = (value) => Math.round(Number(value) * 10 + 1e-9) / 10;

// one per-share dollar style, sign before the dollar — "-$0.07", never "$-0.07" or "$(0.07)".
// Shared by the consensus read and the earnings cells.
/** An index or price level: whole numbers from 1,000, two decimals under it. */
// A missing input (readNumber's contract) prints '—'.
export const levelText = (input) => { const value = readNumber(input); return value == null ? '—' : value.toLocaleString('en-US', { maximumFractionDigits: Math.abs(value) >= 1000 ? 0 : 2 }); };
// A consensus of half a cent keeps its third decimal: "$2.52" beside an actual $2.68 read +6.3% where the stored surprise
// against $2.525 is +6.1%. A missing input prints '—'.
export function usdPerShareText(input, digitsArg) {
  const value = readNumber(input);
  if (value == null) return '—';
  const digits = digitsArg !== undefined ? digitsArg : (Math.abs(Math.abs(value) * 100 - Math.round(Math.abs(value) * 100)) > 0.04 ? 3 : 2);
  return `${value < 0 && Number(Math.abs(value).toFixed(digits)) !== 0 ? '-' : ''}$${Math.abs(value).toFixed(digits)}`;
}

/**
 * Decimals for a value printed beside thresholds the code judges against the raw value. Starting at `digits`, one more
 * decimal at a time up to `maxDigits`, until the printed number is on the same side of every threshold as the raw value:
 * it lands on a threshold only when the value equals it (within 1e-9), and never crosses one. A distance passes [0], so a
 * non-zero distance never prints as zero. Rounding is toFixed's (half away from zero), the one signedText prints with.
 * "+2.0%로 기준(+2%) 안쪽" at +1.95%, "50% 미만 50%" at 49.6% and "부담까지 0.0%" at 0.04% were this defect.
 */
export function thresholdDigits(value, thresholds = [0], digits = 1, maxDigits = digits + 2) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return digits;
  const lines = (Array.isArray(thresholds) ? thresholds : [thresholds]).filter((line) => typeof line === 'number' && Number.isFinite(line));
  const side = (x, line) => (Math.abs(x - line) <= 1e-9 * Math.max(1, Math.abs(line)) ? 0 : x > line ? 1 : -1);
  const off = (shown) => { const printed = Number(value.toFixed(shown)); return lines.some((line) => side(printed, line) !== side(value, line)); };
  let shown = digits;
  while (shown < maxDigits && off(shown)) shown += 1;
  return shown;
}

/**
 * The value as text beside those thresholds, at thresholdDigits' decimals: `sign` prints through signedText
 * (+/-, no sign on a printed zero), otherwise plain toFixed; `unit` is appended.
 */
export function thresholdText(value, thresholds = [0], { digits = 1, maxDigits = digits + 2, unit = '', sign = false } = {}) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  const shown = thresholdDigits(value, thresholds, digits, maxDigits);
  // No sign on a printed zero in either mode ("-0.000" for -1e-7 against a line of 0).
  return sign ? signedText(value, shown, unit) : `${(Number(value.toFixed(shown)) === 0 ? 0 : value).toFixed(shown)}${unit}`;
}

/**
 * The percent change from `then` to `now`, snapped to 1e-9 %: `(now / then - 1) * 100` carries binary rounding, so
 * 100→115 gave 14.999999999999991 and 100→93 gave -6.999999999999995, and a `>= 15` / `<= -7` rule missed the
 * exact boundary. Prices carry far fewer than nine significant decimals of percent, so the snap only removes that
 * noise and a threshold test on the result is exact at the boundary. Null unless both are finite and then > 0.
 */
export function pctChange(now, then) {
  if (typeof now !== 'number' || typeof then !== 'number' || !Number.isFinite(now) || !Number.isFinite(then) || !(then > 0)) return null;
  const pct = ((now - then) * 100) / then;
  const snapped = Math.round(pct * 1e9) / 1e9;
  return snapped === 0 ? 0 : snapped;
}

/** `now - then` snapped the same way (4.10 - 3.85 is 0.24999999999999956, so a 25bp rule missed it). Null on a non-number. */
export function levelChange(now, then) {
  if (typeof now !== 'number' || typeof then !== 'number' || !Number.isFinite(now) || !Number.isFinite(then)) return null;
  const snapped = Math.round((now - then) * 1e9) / 1e9;
  return snapped === 0 ? 0 : snapped;
}

export function directionOf(value, digits = 1) {
  const number = readNumber(value);
  if (number == null || Number(Math.abs(number).toFixed(digits)) === 0) return null;
  return number > 0 ? 'up' : 'down';
}

// The sign printed before an amount formatted elsewhere (money): nothing for a value that rounds to zero.
export const signMark = (value, digits = 1) => ({ up: '+', down: '-' })[directionOf(value, digits)] || '';
export const directionColor = (value, digits = 1, neutral = 'var(--color-text-primary)') => ({ up: 'var(--color-data-up)', down: 'var(--color-data-down)' })[directionOf(value, digits)] || neutral;

export function peopleText(thousands, { sign = false } = {}) {
  if (typeof thousands !== 'number' || !Number.isFinite(thousands)) return '—';
  const abs = Math.abs(thousands);
  // The unit follows the printed number: 9.6 thousand is "1만 명", not "10천 명".
  const body = Math.round(abs) < 10 ? `${Math.round(abs)}천 명` : `${Number((abs / 10).toFixed(1)).toLocaleString('en-US')}만 명`;
  const prefix = thousands < 0 && Math.round(abs) !== 0 ? '-' : sign && thousands > 0 && Math.round(abs) !== 0 ? '+' : '';
  return `${prefix}${body}`;
}

/** 억원 as Korean market news prints it, signed by the printed amount: +1,234억, -5,678억, -1.8조, 0억. */
export function eokText(input) {
  // The sign and the unit both follow the printed size: -0.5 is "-1억" (Math.round(-0.5) is -0 and dropped the sign
  // beside a printed 1), and 9,999.6 is "1.0조", not "10,000억". A missing input prints '—'.
  const value = readNumber(input);
  if (value == null) return '—';
  const abs = Math.abs(value), whole = Math.round(abs), sign = whole === 0 ? '' : value > 0 ? '+' : '-';
  return whole >= 1e4 ? `${sign}${(abs / 1e4).toFixed(whole >= 1e5 ? 0 : 1)}조` : `${sign}${whole.toLocaleString('en-US')}억`;
}

/** 억원 printed in 조 whatever its size ("+0.3조"), for an amount read beside a larger one. */
export function eokAsJoText(input) {
  const value = readNumber(input);
  if (value == null) return '—';
  // eokText's own digits: one decimal under 10조, none from there.
  const size = Math.abs(value), body = (size / 1e4).toFixed(size >= 99999.5 ? 0 : 1);
  return `${+body ? (value > 0 ? '+' : '-') : ''}${body}조`;
}
/**
 * Amounts read against each other share a unit: 조 once one of them reaches it and the smallest still prints a digit
 * (12/4: "한 주 합 +4.6조, 한 달 합 +2,792억" read at a glance as a month smaller than its week by a unit, not by size).
 */
export const eokSharesJo = (values) => {
  const sizes = (Array.isArray(values) ? values : []).map(readNumber).filter((value) => value != null).map(Math.abs);
  return sizes.length > 1 && Math.max(...sizes) >= 1e4 && Math.min(...sizes) >= 500;
};

const USD_FORMATS = [];
export function usdKoreanText(value, { precise = false } = {}) {
  const number = readNumber(value);
  if (number == null) return '—';
  const abs = Math.abs(number);
  const fmt = (n, digits) => (USD_FORMATS[digits] ||= new Intl.NumberFormat('en-US', { maximumFractionDigits: digits })).format(Number(n.toFixed(digits)));
  // [scale, unit, decimals]. The unit follows the printed number: 99,999,999.9996 is "1억 달러", not "10,000만 달러".
  const steps = precise
    ? [[1, '달러', 2], [1e4, '만 달러', 2], [1e8, '억 달러', 4]]
    : [[1, '달러', 0], [1e4, '만 달러', 0], [1e8, '억 달러', abs >= 1e10 ? 0 : 1], [1e12, '조 달러', 2]];
  let at = 0;
  while (at + 1 < steps.length && abs >= steps[at + 1][0]) at += 1;
  while (at + 1 < steps.length && Number((abs / steps[at][0]).toFixed(steps[at][2])) >= steps[at + 1][0] / steps[at][0]) at += 1;
  const [scale, unit, digits] = steps[at];
  const body = `${fmt(abs / scale, digits)}${unit}`;
  return `${number < 0 && body !== '0달러' ? '-' : ''}${body}`;
}

/**
 * v59.70 (step 1, one move one number): an actual's surprise against its estimate in percent of the estimate's size,
 * rounded to 0.1. Earnings briefs, the market-day facts, the news card and the fundamental read each wrote this formula
 * with their own rounding and guards; they read this one. A missing value or a zero estimate is null.
 */
export function surprisePct(actual, estimate) {
  const a = readNumber(actual), e = readNumber(estimate);
  if (a == null || e == null || e === 0) return null;
  return Math.round(((a - e) / Math.abs(e)) * 1000) / 10;
}

/**
 * A dollar amount in the English release form at the
 * scale that keeps its digits — billions from 1e9, millions below, thousands under a million. Null for no number.
 */
export function usdScaleWords(value, digits = 2) {
  const n = readNumber(value);
  if (n == null) return null;
  const abs = Math.abs(n);
  // The scale follows the printed number ("$1000.00 million" just under a billion), and a printed zero has no sign.
  const fits = (scale) => abs >= scale || Number((abs / (scale / 1e3)).toFixed(digits)) >= 1000;
  const [scale, word] = fits(1e9) ? [1e9, 'billion'] : fits(1e6) ? [1e6, 'million'] : [1e3, 'thousand'];
  const body = (abs / scale).toFixed(digits);
  return `${n < 0 && Number(body) !== 0 ? '-' : ''}$${body} ${word}`;
}

// The one mean and standard deviation (ADR-0003). Callers keep their own guards (minimum samples, what an empty input
// returns); the arithmetic is shared so a population and a sample deviation are never confused by a local copy.

/** Arithmetic mean of finite numbers already filtered by the caller; null for an empty list. */
export function mean(values) {
  if (!Array.isArray(values) || !values.length) return null;
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

/** Median of a list the caller has already filtered to numbers (the input is not reordered); null for an empty list. */
export function median(values) {
  if (!Array.isArray(values) || !values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

/** Linear-interpolated quantile (q in 0..1) of the finite values; null when there are none. */
export const quantile = (values, q) => quantileSorted(values.filter(Number.isFinite).sort((a, b) => a - b), q);

// The R7 quantile of an ascending list (linear interpolation between the two neighbours; the lower one alone made the
// median of an even count the lower-middle case). The scenario outcome stamps fingerprint this exact source text.
export const quantileSorted = (sorted, p) => { if (!sorted.length) return null; const at = p * (sorted.length - 1), lo = Math.floor(at); return sorted[lo] + (at - lo) * ((sorted[lo + 1] ?? sorted[lo]) - sorted[lo]); };

/**
 * Pearson correlation of two equal-length lists of numbers; null when they differ in length, hold fewer than two pairs,
 * or either side is (numerically) constant. Callers keep their own minimum sample and what a missing value prints.
 */
export function pearson(xs, ys) {
  const n = Array.isArray(xs) && Array.isArray(ys) && xs.length === ys.length ? xs.length : 0;
  if (n < 2) return null;
  const mx = mean(xs), my = mean(ys);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i += 1) { const dx = xs[i] - mx, dy = ys[i] - my; sxy += dx * dy; sxx += dx * dx; syy += dy * dy; }
  return sxx < 1e-12 || syy < 1e-12 ? null : sxy / Math.sqrt(sxx * syy);
}

/**
 * Standard deviation. Population (÷ n) by default; `sample: true` divides by n − 1 (returns, test statistics).
 * null when there are too few values (none, or one for a sample deviation).
 */
export function stdev(values, { sample = false } = {}) {
  const n = Array.isArray(values) ? values.length : 0;
  if (n < (sample ? 2 : 1)) return null;
  const m = mean(values);
  return Math.sqrt(values.reduce((sum, value) => sum + (value - m) ** 2, 0) / (sample ? n - 1 : n));
}
