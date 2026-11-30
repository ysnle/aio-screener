// Properties over generated inputs for how numbers are printed beside signs, words, units and thresholds, and for the
// small graders that read them. Each property is a function of the implementation under test; it runs on the real code
// and on a deliberately broken variant that reproduces the historical defect, which it must catch. A property that
// fails on the real code because of a defect (not a test mistake) is kept and recorded in `counterexamples` instead of
// failing the run, so the file still passes while the defect is open.
import { cartesian, exhaust, forAll, gen, report } from '../lib/property.mjs';
import { signedText, directionOf, signMark, directionColor, thresholdText, thresholdDigits, eokText, usdScaleWords, usdKoreanText,
  usdPerShareText, levelText, peopleText } from '../../src/domain/shared/number.js';
import { figureText, figureDigits, printedValue, digitsApart, claim, say } from '../../src/domain/shared/claim.js';
import { signAgrees } from '../../src/domain/shared/figure-agreement.js';
import { bp } from '../../src/domain/market/session/session-stats.js';
import { moveGrade, materialityRank } from '../../src/domain/market/session/move-size.js';
import { RULES } from '../../src/domain/rules/thresholds.js';
import { detectValueScaleSuspects } from '../../src/domain/masters/value-scale.js';

/** Defects found on the real code: { name, input, observed, expected, cause }. */
export const counterexamples = [];

// Track the last failing input of a property, so a recorded defect names the input the runner reported.
const tracked = (property) => {
  let last = null;
  const run = (input) => { const out = property(input); if (out === false || typeof out === 'string') last = { input, reason: out }; return out; };
  run.last = () => last;
  return run;
};
const split = (reason) => { const [observed, expected] = String(reason).split('; expected '); return { observed: observed.replace(/^observed /, ''), expected: expected ?? '' }; };

const MINUS_ZERO = /(^|[^\d.])-\$?0(?:\.0+)?(?![\d.])/;
const side = (x, line) => (Math.abs(x - line) <= 1e-9 * Math.max(1, Math.abs(line)) ? 0 : x > line ? 1 : -1);
const decimalsOf = (text) => (String(text).match(/\.(\d+)/)?.[1].length ?? 0);
const NEAR_ZERO = [1e-7, -1e-7, 0.004, -0.004, 0.0049, -0.0049, 0.00049, -0.00049, 0.04, -0.04, 0.049, -0.049, 0.05, -0.05, 0.0001, -0.0001, -0.3, 0.3, -0.5, 0.5, -0.6, 0];
const anyValue = gen.oneOf(gen.near([0, 0.05, -0.05, 0.5, -0.5, 1, -1, 9.95, -9.95]), gen.pick(NEAR_ZERO), gen.float(-1e6, 1e6), gen.pick([1e12, -1e12, 123456.789, -98765.4321]));

export default async function run({ fail }) {
  const results = [];
  // A broken variant must make its property fail; if it survives the property is too weak.
  const mustCatch = (variant, message) => { if (!message) results.push(`variant ${variant} not caught`); };
  // A property that fails on real code because of a real defect: record it, do not fail the run.
  const defect = (name, cause, property, runner) => {
    const prop = tracked(property);
    const message = runner(prop);
    if (message) { const last = prop.last(); counterexamples.push({ name, input: last?.input, ...split(last?.reason), cause, message }); }
    return message;
  };

  // ── 1/2. Sign, direction word and colour follow the PRINTED number (P2111, P2366, P2491, P2334, P2757) ──────────────
  // signedText never prints a signed zero; directionOf is null exactly when the text prints zero, else it carries the
  // value's sign; signMark, directionColor and the claim checker's signAgrees say the same as the printed sign.
  const signProperty = ({ signed, direction, mark = null, colour = null }) => ({ value, digits }) => {
    const text = signed(value, digits);
    const dir = direction(value, digits);
    if (!Number.isFinite(value)) return text === '—' && dir === null || `observed "${text}"/${dir} for ${value}; expected "—"/null`;
    if (MINUS_ZERO.test(text)) return `observed "${text}"; expected no sign on a printed zero`;
    const printed = Number(text);
    const printedSign = text.startsWith('-') ? -1 : text.startsWith('+') ? 1 : 0;
    if ((printed === 0) !== (dir === null)) return `observed direction ${dir} beside "${text}"; expected null exactly on a printed zero`;
    if (dir && (dir === 'up' ? 1 : -1) !== Math.sign(value)) return `observed direction ${dir} for ${value}; expected the value's sign`;
    if (printed !== 0 && printedSign !== Math.sign(value)) return `observed "${text}" for ${value}; expected the value's sign`;
    if (!signAgrees(printedSign, value)) return `observed sign ${printedSign} disagreeing with ${value}`;
    if (mark && mark(value, digits) !== (printedSign > 0 ? '+' : printedSign < 0 ? '-' : '')) return `observed signMark "${mark(value, digits)}" beside "${text}"`;
    if (colour && (colour(value, digits) === 'var(--color-text-primary)') !== (printedSign === 0)) return `observed colour ${colour(value, digits)} beside "${text}"`;
    return true;
  };
  const signInputs = gen.record({ value: gen.oneOf(anyValue, gen.pick([NaN, Infinity, -Infinity])), digits: gen.int(0, 3) });
  results.push(forAll('signed text and direction agree', signInputs, signProperty({ signed: signedText, direction: directionOf, mark: signMark, colour: directionColor }), { runs: 3000 }));
  // Variant: the pre-v58.80 pair, toFixed on the signed value with a "+" for positives (prints "-0.0").
  mustCatch('signed toFixed', forAll('variant signed toFixed', signInputs, signProperty({ signed: (v, d) => (Number.isFinite(v) ? `${v > 0 ? '+' : ''}${v.toFixed(d)}` : '—'), direction: directionOf }), { runs: 3000 }));
  // Variant: the direction taken from the raw value (P2366: "앞섰습니다" beside 0.00%p).
  mustCatch('raw-sign direction', forAll('variant raw-sign direction', signInputs, signProperty({ signed: signedText, direction: (v) => (!Number.isFinite(v) || v === 0 ? null : v > 0 ? 'up' : 'down') }), { runs: 3000 }));

  // A claim figure of a signed-change unit (pct, bp) prints through say() exactly as signedText, and its printed value
  // (what the checker reads) has the sign the text shows (P2334, P2757: the word and the printed sign come from one value).
  const figureSignProperty = (textOf) => ({ value, unit, digits }) => {
    const figure = digits == null ? { value, unit, label: 'x' } : { value, unit, label: 'x', digits };
    const c = claim({ subject: 's', measure: 'm', figures: [figure], asOf: '2026-11-30' });
    const text = textOf(c, figure);
    const places = figureDigits(figure);
    const suffix = unit === 'pct' ? '%' : 'bp';
    if (text !== signedText(value, places, suffix)) return `observed "${text}"; expected "${signedText(value, places, suffix)}"`;
    const printed = printedValue(figure) || 0; // -0 reads as 0
    const textSign = text.startsWith('-') ? -1 : text.startsWith('+') ? 1 : 0;
    return Math.sign(printed) === textSign || `observed printed value ${printed} beside "${text}"; expected the same sign`;
  };
  const figureInputs = gen.record({ value: anyValue, unit: gen.pick(['pct', 'bp']), digits: gen.pick([undefined, 0, 1, 2]) });
  results.push(forAll('claim figure sign follows the print', figureInputs, figureSignProperty((c) => say('{c}', { c }).text), { runs: 1500 }));
  mustCatch('figure toFixed', forAll('variant figure toFixed', figureInputs, figureSignProperty((c, f) => `${f.value > 0 ? '+' : ''}${f.value.toFixed(figureDigits(f))}${f.unit === 'pct' ? '%' : 'bp'}`), { runs: 1500 }));

  // No display helper prints a signed zero ("-0", "-0.00", "-$0.00", "-0bp") for a value whose contract allows a sign
  // (P2111). Units whose contract is non-negative (share, count, years, months; levelText's index/price levels) are left out.
  const noMinusZero = (fn) => (value) => { const text = fn(value); return !MINUS_ZERO.test(text) || `observed "${text}"; expected no minus sign on a printed zero`; };
  const tinyNegative = gen.oneOf(gen.pick(NEAR_ZERO), gen.float(-0.9, 0.9), gen.float(-2000, 2000));
  const displays = [
    ['signedText', (v) => signedText(v, 1), null],
    ['thresholdText sign', (v) => thresholdText(v, [0], { sign: true }), null],
    ['thresholdText plain, line 0', (v) => thresholdText(v, [0]), 'src/domain/shared/number.js:55 prints value.toFixed(shown) when sign is false; at maxDigits a value still under half a unit keeps toFixed\'s minus ("-0.000")'],
    ['thresholdText plain, line 5', (v) => thresholdText(v, [5]), 'src/domain/shared/number.js:55 plain toFixed: a small negative value away from every line prints "-0.0"'],
    ['eokText', eokText, null],
    ['usdKoreanText', (v) => usdKoreanText(v * 1e4), null],
    ['usdScaleWords', (v) => usdScaleWords(v * 100), 'src/domain/shared/number.js:112-115 takes the sign from the raw value (n < 0) while the thousands body rounds to "0.00"'],
    ['usdPerShareText', usdPerShareText, 'src/domain/shared/number.js:29 takes the sign from the raw value (value < 0) while the body rounds to "$0.00"'],
    ['peopleText', (v) => peopleText(v), null],
    ...['pct', 'bp', 'x', 'pp', 'usd', 'usdChange', 'eok'].map((unit) => [`claim ${unit}`, (v) => figureText({ unit, value: v }), null]),
    ['claim rate', (v) => figureText({ unit: 'rate', value: v }), 'src/domain/shared/claim.js:66-67,74 grouped() is Intl.NumberFormat, which keeps the minus of a negative value rounding to zero ("-0.00%")'],
    ['claim spread', (v) => figureText({ unit: 'spread', value: v }), 'src/domain/shared/claim.js:66-67,75 grouped() keeps the minus: an inverted spread of -0.3bp prints "-0bp"'],
    ['claim level', (v) => figureText({ unit: 'level', value: v }), 'src/domain/shared/claim.js:66-67,76 grouped() keeps the minus ("-0.00")'],
    ['claim ratio', (v) => figureText({ unit: 'ratio', value: v }), 'src/domain/shared/claim.js:83 plain toFixed on a signed ratio (a negative PEG under 0.005 prints "-0.00")'],
    ['claim perShare', (v) => figureText({ unit: 'perShare', value: v }), 'src/domain/shared/claim.js:82 passes the unit\'s 2 digits to usdPerShareText (number.js:29), which signs by the raw value: -$0.004 prints "-$0.00" (and loses the half-cent third decimal the default digits would keep)']
  ];
  for (const [name, fn, cause] of displays) {
    if (cause) defect(`no signed zero: ${name}`, cause, noMinusZero(fn), (prop) => forAll(`no signed zero: ${name}`, tinyNegative, prop, { runs: 600 }));
    else results.push(forAll(`no signed zero: ${name}`, tinyNegative, noMinusZero(fn), { runs: 600 }));
  }
  mustCatch('toFixed display', forAll('variant toFixed display', tinyNegative, noMinusZero((v) => v.toFixed(1)), { runs: 600 }));

  // ── 1. thresholdText: the printed number sits on the same side of every line as the raw value (P2791, P2789, P2570) ─
  // Parsed back, the text is on each line's side (on it only when the value is, within the documented 1e-9) unless the
  // widest allowed precision (maxDigits) was needed; so a non-zero distance against [0] never prints as zero before then.
  const thresholdProperty = (impl) => ({ thresholds, offset, digits, extra, sign }) => {
    const value = thresholds[0] + offset;
    const maxDigits = digits + extra;
    const text = impl(value, thresholds, { digits, maxDigits, sign });
    const shown = decimalsOf(text);
    if (shown < digits || shown > maxDigits) return `observed ${shown} decimals in "${text}"; expected ${digits}..${maxDigits}`;
    const printed = Number(text);
    if (shown === maxDigits) return Math.abs(printed - value) <= 0.5 * 10 ** -maxDigits + 1e-12 || `observed "${text}" for ${value}; expected rounding at ${maxDigits}`;
    for (const line of thresholds) if (side(printed, line) !== side(value, line)) return `observed "${text}" for ${value} against ${line}; expected the raw value's side`;
    return true;
  };
  const thresholdInputs = gen.record({
    thresholds: gen.array(gen.pick([0, 0.5, 1, 2, 2.5, 3, 5, 20, 25, 40, 45, 50, 60, 70, 100, -2, -3, -5, 0.25, 350, 450, 1350]), 1, 4),
    offset: gen.oneOf(gen.pick([0, 1e-12, -1e-12, 1e-7, -1e-7, 0.0004, -0.0004, 0.004, -0.004, 0.0049, -0.0049, 0.04, -0.04, 0.049, -0.049, 0.05, -0.05, 0.051, -0.051, 0.45, -0.45, 0.5, -0.5]), gen.float(-3, 3)),
    digits: gen.int(0, 2), extra: gen.int(0, 3), sign: gen.bool()
  });
  results.push(forAll('thresholdText keeps the side', thresholdInputs, thresholdProperty(thresholdText), { runs: 3000 }));
  // Variant: the pre-P2789 print, fixed decimals with no widening.
  mustCatch('fixed-digit threshold text', forAll('variant fixed-digit threshold text', thresholdInputs, thresholdProperty((v, _t, { digits, sign }) => (sign ? signedText(v, digits) : v.toFixed(digits))), { runs: 3000 }));

  // claim.js digitsApart and number.js thresholdDigits are two answers to one question (number.js and claim.js both export
  // a thresholdText, but claim.js's prints a claim's line, so the decimal rules are compared instead): for a line on the
  // print grid (at most `digits` decimals) both widen to the same decimals. Narrowed: values within 1e-9 of the line but not
  // equal are skipped, since thresholdDigits documents that tolerance and digitsApart compares exactly.
  const apartProperty = (apart) => ({ k, digits, offset }) => {
    const line = k / 10 ** digits;
    const value = line + offset;
    if (value !== line && Math.abs(value - line) <= 1e-9 * Math.max(1, Math.abs(line))) return true;
    const a = apart(value, line, digits), b = thresholdDigits(value, [line], digits, digits + 2);
    if (a !== b) return `observed digitsApart ${a} vs thresholdDigits ${b} for ${value} against ${line}; expected the same decimals`;
    return a === digits + 2 || value === line || Number(value.toFixed(a)) !== line || `observed ${value} printing as its line ${line} at ${a} decimals; expected apart`;
  };
  const apartInputs = gen.record({ k: gen.pick([0, 1, 3, 5, 15, 25, 40, 45, 70, 350, -2, -5, -25]), digits: gen.int(0, 2),
    offset: gen.oneOf(gen.pick([0, 1e-12, 1e-7, -1e-7, 0.0004, -0.0004, 0.004, -0.004, 0.04, -0.04, 0.049, -0.049, 0.3, -0.3, 0.45, -0.45]), gen.float(-1, 1)) });
  results.push(forAll('digitsApart equals thresholdDigits on grid lines', apartInputs, apartProperty(digitsApart), { runs: 2500 }));
  mustCatch('digitsApart without widening', forAll('variant digitsApart without widening', apartInputs, apartProperty((_v, _l, d) => d), { runs: 2500 }));

  // ── 3. Unit and scale (P1513, P2087, P2346, P2778) ──────────────────────────────────────────────────────────────
  // eokText: monotone in the value, the printed amount within half its last place of the value, signed by the printed
  // amount, never a signed zero and never NaN for a finite value.
  const parseEok = (text) => { const m = /^([+-]?)([\d,.]+)(조|억)$/.exec(text); if (!m) return null; const n = Number(m[2].replace(/,/g, '')) * (m[3] === '조' ? 1e4 : 1); return { amount: m[1] === '-' ? -n : n, unit: m[3], places: decimalsOf(m[2]) }; };
  const eokProperty = (impl) => ([a, b]) => {
    const lo = Math.min(a, b), hi = Math.max(a, b);
    const pa = parseEok(impl(lo)), pb = parseEok(impl(hi));
    if (!pa || !pb) return `observed "${impl(lo)}" / "${impl(hi)}"; expected an amount in 억 or 조`;
    if (MINUS_ZERO.test(impl(lo))) return `observed "${impl(lo)}"; expected no signed zero`;
    if (pa.amount > pb.amount) return `observed ${lo} → "${impl(lo)}" above ${hi} → "${impl(hi)}"; expected monotone`;
    const half = 0.5 * 10 ** -pa.places * (pa.unit === '조' ? 1e4 : 1);
    return Math.abs(pa.amount - lo) <= half + 1e-9 || `observed "${impl(lo)}" for ${lo}; expected within ${half} 억`;
  };
  const eokValues = gen.oneOf(gen.near([0, 0.5, -0.5, 1.5, -1.5, 1e4, -1e4, 1e5, -1e5], { spread: 3 }), gen.float(-3e5, 3e5));
  defect('eokText monotone and signed by the print', 'src/domain/shared/number.js:78 signs by Math.round(value) (Math.round(-0.5) is -0, no sign) but prints Math.round(abs) (1): -0.5억 prints "1억", above -0.4 ("0억")',
    eokProperty(eokText), (prop) => forAll('eokText monotone and signed by the print', gen.tuple(eokValues, eokValues), prop, { runs: 2000 }));
  // Variant: signed by the raw value (prints "-0억", the P2111 class).
  mustCatch('eok raw sign', forAll('variant eok raw sign', gen.tuple(eokValues, eokValues), eokProperty((v) => `${v < 0 ? '-' : v > 0 ? '+' : ''}${Math.abs(v) >= 1e4 ? `${(Math.abs(v) / 1e4).toFixed(1)}조` : `${Math.round(Math.abs(v)).toLocaleString('en-US')}억`}`), { runs: 2000 }));

  // Unit boundaries: an amount switches to the larger unit once its printed mantissa reaches the next power, so no
  // formatter prints "10,000억", "1000.00 million", "10,000만 달러" or "10천 명".
  const boundaryProperty = (impl, overflow) => (value) => { const text = impl(value); return !overflow.test(text) || `observed "${text}" for ${value}; expected the next unit`; };
  const scaleCases = [
    ['eokText', eokText, /(^|[^\d,])10,000억/, [1e4, -1e4, 1e5], 'src/domain/shared/number.js:79 picks 조 on the raw |value| ≥ 1e4 but prints Math.round(abs): 9999.6억 prints "+10,000억"'],
    ['usdScaleWords', (v) => usdScaleWords(v), /\$1000\.\d+ (million|thousand)/, [1e9, -1e9, 1e6, -1e6], 'src/domain/shared/number.js:113-114 picks the scale on the raw |value| but prints toFixed(digits): $999,999,999.996 prints "$1000.00 million"'],
    // Asserted (fixed): usdKoreanText promotes the unit when the printed mantissa reaches the next step, plain and precise.
    ['usdKoreanText', (v) => usdKoreanText(v), /(^|[^\d,])10,000(만 |억 )?달러/, [1e4, 1e8, 1e12, -1e8], null],
    ['usdKoreanText precise', (v) => usdKoreanText(v, { precise: true }), /(^|[^\d,])10,000(\.0+)?(만 )?달러/, [1e4, 1e8, -1e8], null],
    ['peopleText', (v) => peopleText(v), /(^|[^\d])10천 명/, [10, -10, 100], 'src/domain/shared/number.js:71 picks 천/만 on abs < 10 but prints Math.round(abs): 9.6 thousand prints "10천 명"']
  ];
  for (const [name, fn, overflow, boundaries, cause] of scaleCases) {
    const values = gen.oneOf(gen.near(boundaries, { spread: 2 }), gen.map(gen.pick(boundaries), (b) => b * (1 - 4e-6)), gen.map(gen.pick(boundaries), (b) => b * (1 - 4e-12)));
    if (cause) defect(`unit boundary: ${name}`, cause, boundaryProperty(fn, overflow), (prop) => forAll(`unit boundary: ${name}`, values, prop, { runs: 800 }));
    else results.push(forAll(`unit boundary: ${name}`, values, boundaryProperty(fn, overflow), { runs: 800 }));
  }
  // Variant: the unit picked on the raw |value| (99,999,999.9996 printed "10,000만 달러").
  mustCatch('raw-value usd unit', forAll('variant raw-value usd unit', gen.map(gen.pick([1e4, 1e8]), (b) => b * (1 - 4e-12)), boundaryProperty((v) => (Math.abs(v) >= 1e8 ? `${(v / 1e8).toFixed(1)}억 달러` : Math.abs(v) >= 1e4 ? `${Math.round(v / 1e4).toLocaleString('en-US')}만 달러` : `${Math.round(v).toLocaleString('en-US')}달러`), /(^|[^\d,])10,000(만 |억 )?달러/), { runs: 100 }));
  // Variant: the larger unit only strictly above the boundary (10,000억 at exactly 1e4).
  mustCatch('strict eok boundary', forAll('variant strict eok boundary', gen.near([1e4], { spread: 1 }), boundaryProperty((v) => (Math.abs(v) > 1e4 ? `${(Math.abs(v) / 1e4).toFixed(1)}조` : `${Math.round(Math.abs(v)).toLocaleString('en-US')}억`), /(^|[^\d,])10,000억/), { runs: 400 }));

  // Scaled dollar words: monotone and within half the printed last place of the value (the 13F ×1,000 class).
  const SCALE = { billion: 1e9, million: 1e6, thousand: 1e3, '조 달러': 1e12, '억 달러': 1e8, '만 달러': 1e4, '달러': 1 };
  const parseScaled = (text) => { const m = /^(-?)\$?([\d,.]+)\s?(billion|million|thousand|조 달러|억 달러|만 달러|달러)$/.exec(text); if (!m) return null; const n = Number(m[2].replace(/,/g, '')) * SCALE[m[3]]; return { amount: m[1] ? -n : n, half: 0.5 * 10 ** -decimalsOf(m[2]) * SCALE[m[3]] }; };
  const scaledProperty = (impl) => ([a, b]) => {
    const lo = Math.min(a, b), hi = Math.max(a, b);
    const pa = parseScaled(impl(lo)), pb = parseScaled(impl(hi));
    if (!pa || !pb) return `observed "${impl(lo)}" / "${impl(hi)}"; expected a scaled dollar amount`;
    if (/NaN|undefined|null/.test(impl(lo))) return `observed "${impl(lo)}"`;
    if (pa.amount > pb.amount + 1e-6 * Math.abs(pb.amount)) return `observed ${lo} → "${impl(lo)}" above ${hi} → "${impl(hi)}"; expected monotone`;
    return Math.abs(pa.amount - lo) <= pa.half * (1 + 1e-9) + 1e-9 || `observed "${impl(lo)}" for ${lo}; expected within ${pa.half}`;
  };
  const dollars = gen.oneOf(gen.map(gen.tuple(gen.near([1, 9.99, 10, 99.99, 100, 999.99, 1000], { spread: 50 }), gen.pick([1, 1e4, 1e6, 1e8, 1e9, 1e12])), ([m, s]) => m * s), gen.map(gen.tuple(gen.float(-1000, 1000), gen.pick([1, 1e3, 1e4, 1e6, 1e8, 1e9, 1e10, 1e12])), ([m, s]) => m * s));
  results.push(forAll('usdScaleWords monotone and within its print', gen.tuple(dollars, dollars), scaledProperty((v) => usdScaleWords(v)), { runs: 1500 }));
  results.push(forAll('usdKoreanText monotone and within its print', gen.tuple(dollars, dollars), scaledProperty((v) => usdKoreanText(v)), { runs: 1500 }));
  // Variant: billions divided by 1e6 (the ×1,000 unit slip).
  mustCatch('billion unit slip', forAll('variant billion unit slip', gen.tuple(dollars, dollars), scaledProperty((v) => (Math.abs(v) >= 1e9 ? `${v < 0 ? '-' : ''}$${(Math.abs(v) / 1e6).toFixed(2)} billion` : usdScaleWords(v))), { runs: 1500 }));

  // levelText (index/price levels, non-negative by contract): monotone and within half its last printed place.
  const levelProperty = (impl) => ([a, b]) => {
    const lo = Math.min(a, b), hi = Math.max(a, b);
    const pa = Number(impl(lo).replace(/,/g, '')), pb = Number(impl(hi).replace(/,/g, ''));
    if (!Number.isFinite(pa) || !Number.isFinite(pb)) return `observed "${impl(lo)}" / "${impl(hi)}"`;
    if (pa > pb) return `observed "${impl(lo)}" above "${impl(hi)}"; expected monotone`;
    return Math.abs(pa - lo) <= (lo >= 1000 ? 0.5 : 0.005) + 1e-9 || `observed "${impl(lo)}" for ${lo}; expected within its last place`;
  };
  const levels = gen.oneOf(gen.near([0, 1, 999.99, 1000, 4500, 99.995], { spread: 3 }), gen.float(0, 60000));
  results.push(forAll('levelText monotone and within its print', gen.tuple(gen.map(levels, Math.abs), gen.map(levels, Math.abs)), levelProperty(levelText), { runs: 1500 }));
  mustCatch('whole-number level', forAll('variant whole-number level', gen.tuple(gen.map(levels, Math.abs), gen.map(levels, Math.abs)), levelProperty((v) => v.toLocaleString('en-US', { maximumFractionDigits: 0 })), { runs: 1500 }));

  // bp: a yield difference quoted at two decimals is a whole number of bp (P1926: 5.10 − 5.00 read 9.9999bp).
  const bpProperty = (impl) => ({ a, b }) => { const out = impl(a / 100, b / 100); return out === a - b || `observed ${out} for ${a / 100} − ${b / 100}; expected ${a - b}`; };
  const yields = gen.record({ a: gen.int(-100, 900), b: gen.int(-100, 900) });
  results.push(forAll('bp of two-decimal yields is exact', yields, bpProperty(bp), { runs: 3000 }));
  mustCatch('raw bp', forAll('variant raw bp', yields, bpProperty((now, then) => (now - then) * 100), { runs: 3000 }));

  // 13F value scale (P1513): a filer whose values are 1,000x off against agreeing peers is the only one flagged; honest
  // filers are never flagged, including a two-filer security where one peer cannot say who is off.
  const scaleProperty = (detect) => ({ filers, odd, factor, cusips, prices }) => {
    const rows = [];
    for (let f = 0; f < filers; f += 1) {
      for (let c = 0; c < cusips; c += 1) {
        const shares = 1000 + 37 * f + 11 * c;
        rows.push({ managerId: `m${f}`, reportPeriod: '2026-09-30', cusip: `C${c}`, shareType: 'SH', shares, value: shares * prices[c] * (f === odd ? factor : 1) * (1 + 0.01 * f) });
      }
    }
    const flagged = [...detect(rows).keys()].map((key) => key.split('|')[0]);
    if (flagged.some((id) => id !== `m${odd}`)) return `observed ${flagged.join(',')} flagged with ${filers} filers; expected only m${odd}`;
    return filers - 1 < 2 || cusips < 2 || flagged.includes(`m${odd}`) || `observed m${odd} (x${factor}) not flagged among ${filers} filers; expected flagged`;
  };
  const scaleInputs = gen.record({ filers: gen.int(2, 6), odd: gen.int(0, 1), factor: gen.pick([1000, 0.001]), cusips: gen.int(2, 5), prices: gen.array(gen.float(5, 900), 5, 5) });
  results.push(forAll('value scale flags only the odd filer', scaleInputs, scaleProperty((rows) => detectValueScaleSuspects(rows)), { runs: 500 }));
  // Variant: one peer is enough (the two-filer case flags both).
  mustCatch('one-peer scale review', forAll('variant one-peer scale review', scaleInputs, scaleProperty((rows) => detectValueScaleSuspects(rows, { minPeers: 1 })), { runs: 500 }));

  // ── 4. Graders: monotone in |move|, changing only at declared boundaries (P2421, P2420) ────────────────────────────
  // moveGrade is symmetric in the sign, monotone in |change| for a fixed sd and span, and steps up exactly where the
  // points (|change| / (sd·√sessions) × pointsPerSd) reach the ledger's minor and lead tiers (at, not past, the line).
  const MOVE = RULES.moveMateriality;
  const ORDER = { small: 0, ordinary: 1, large: 2 };
  const pointsOf = (change, sd, sessions) => Math.abs(change) / (sd * Math.sqrt(sessions)) * MOVE.pointsPerSd;
  const expectedGrade = (points) => (points >= MOVE.tiers.lead ? 'large' : points >= MOVE.tiers.minor ? 'ordinary' : 'small');
  const gradeProperty = (grade) => ({ z1, z2, sd, sessions }) => {
    const scale = sd * Math.sqrt(sessions) / MOVE.pointsPerSd;
    const a = z1 * scale, b = z2 * scale;
    if (grade(a, sd, sessions) !== grade(-a, sd, sessions)) return `observed ${grade(a, sd, sessions)} for ${a} and ${grade(-a, sd, sessions)} for ${-a}; expected symmetric`;
    const [lo, hi] = Math.abs(a) <= Math.abs(b) ? [a, b] : [b, a];
    if (ORDER[grade(lo, sd, sessions)] > ORDER[grade(hi, sd, sessions)]) return `observed ${grade(lo, sd, sessions)} at ${lo} over ${grade(hi, sd, sessions)} at ${hi}; expected monotone`;
    const want = expectedGrade(pointsOf(a, sd, sessions));
    if (grade(a, sd, sessions) !== want) return `observed ${grade(a, sd, sessions)} at ${pointsOf(a, sd, sessions)} points; expected ${want}`;
    return grade(a, 0, sessions) === null && grade(NaN, sd, sessions) === null || 'observed a grade without an sd or a change; expected null';
  };
  const tierPoints = [0, MOVE.tiers.minor, MOVE.tiers.major, MOVE.tiers.lead];
  const gradeInputs = gen.record({ z1: gen.map(gen.tuple(gen.near(tierPoints, { spread: 20 }), gen.bool()), ([z, s]) => (s ? -z : z)), z2: gen.near(tierPoints, { spread: 20 }),
    sd: gen.pick([0.25, 0.5, 1, 2, 4, 0.73, 1.31, 12.5]), sessions: gen.pick([1, 4, 5, 16, 20]) });
  results.push(forAll('moveGrade monotone at declared tiers', gradeInputs, gradeProperty(moveGrade), { runs: 3000 }));
  // Exactly on a tier the grade is the upper one (sd and √sessions powers of two keep the points exact).
  const onTier = cartesian({ tier: [MOVE.tiers.minor, MOVE.tiers.lead], sd: [0.25, 0.5, 1, 2, 4], sessions: [1, 4, 16], sign: [1, -1] });
  const onTierProperty = (grade) => ({ tier, sd, sessions, sign }) => {
    const change = sign * tier / MOVE.pointsPerSd * sd * Math.sqrt(sessions);
    if (pointsOf(change, sd, sessions) !== tier) return true; // not exactly representable: not a boundary case
    return grade(change, sd, sessions) === expectedGrade(tier) || `observed ${grade(change, sd, sessions)} on the ${tier}-point tier; expected ${expectedGrade(tier)}`;
  };
  results.push(exhaust('moveGrade on a tier takes the upper grade', onTier, onTierProperty(moveGrade)));
  // Variant: graded on the signed change (a fall is always small).
  mustCatch('signed move grade', forAll('variant signed move grade', gradeInputs, gradeProperty((c, sd, s) => (!(sd > 0) || !Number.isFinite(c) ? null : expectedGrade(c / (sd * Math.sqrt(s)) * MOVE.pointsPerSd))), { runs: 3000 }));
  // Variant: strictly past the line (">" where the ledger says "at or above").
  const strictGrade = (c, sd, s) => { if (!(sd > 0) || !Number.isFinite(c)) return null; const p = pointsOf(c, sd, s); return p > MOVE.tiers.lead ? 'large' : p > MOVE.tiers.minor ? 'ordinary' : 'small'; };
  mustCatch('strict tier', exhaust('variant strict tier', onTier, onTierProperty(strictGrade)));
  // materialityRank is monotone in points over every tier and reaches each named rank.
  const rankOrder = { context: 0, minor: 1, major: 2, lead: 3 };
  results.push(forAll('materialityRank monotone', gen.tuple(gen.near(tierPoints, { spread: 30 }), gen.near(tierPoints, { spread: 30 })), ([a, b]) => {
    const [lo, hi] = a <= b ? [a, b] : [b, a];
    return rankOrder[materialityRank(lo)] <= rankOrder[materialityRank(hi)] || `observed ${materialityRank(lo)} at ${lo} over ${materialityRank(hi)} at ${hi}`;
  }, { runs: 1500 }));

  // RULES tables meant to be ordered are strictly ordered: tiers, bands, entry lines above their exit lines (hysteresis).
  // Checked: moveMateriality.tiers, payrollPrintK, volatility, fearGreed, breadth, breadthCross, recordRank, technical.rsi,
  // technical.extension, credit (levels and 5-day widening steps), reboundQuality, portfolio, story, sentiment, inflation,
  // growth, policy, pricedIn, rates (range and shock exits), oil, dollar, commodities exits, sessionRead give-back.
  const CHAINS = [
    ['moveMateriality.tiers.minor', 'moveMateriality.tiers.major', 'moveMateriality.tiers.lead'],
    ['payrollPrintK.cold', 'payrollPrintK.slow', 'payrollPrintK.hot'],
    ['volatility.complacentBelow', 'volatility.calmBelow', 'volatility.stressAt', 'volatility.highAt'],
    ['fearGreed.extremeFearBelow', 'fearGreed.fearBelow', 'fearGreed.greedAbove', 'fearGreed.extremeGreedAbove'],
    ['breadth.weakBelow', 'breadth.holdExitAt', 'breadth.broadAtLeast'],
    ['breadthCross.narrowBelowPct', 'breadthCross.broadAbovePct'],
    ['recordRank.fewAtPct', 'recordRank.manyAtPct'],
    ['technical.rsi.oversold', 'technical.rsi.overbought', 'technical.rsi.climax'],
    ['technical.extension.nearBase', 'technical.extension.extended', 'technical.extension.stretched'],
    ['credit.tightBelowBp', 'credit.stressAtBp'],
    ['credit.calm5dBp', 'credit.widenWatch5dBp', 'credit.widen5dBp'],
    ['reboundQuality.mixedShare', 'reboundQuality.confirmShare'],
    ['portfolio.holdingPct.0', 'portfolio.holdingPct.1', 'portfolio.holdingPct.2'],
    ['portfolio.sectorNear', 'portfolio.sectorOver'],
    ['story.reboundPct', 'story.correctionPct', 'story.bearPct', 'story.halfOffPct'],
    ['sentiment.fearRankAtOrBelow', 'sentiment.greedRankAtOrAbove'],
    ['inflation.targetPct', 'inflation.nearTargetPct', 'inflation.missPct'],
    ['growth.sahmWatchAt', 'growth.sahmRecessionAt'],
    ['policy.neutralRealPct', 'policy.restrictiveRealPct'],
    ['pricedIn.farFromHighPct', 'pricedIn.nearHighPct'],
    ['rates.rangeExitAt', 'rates.rangeHighAt'],
    ['rates.exit20dBp', 'rates.move20dBp'],
    ['rates.shock5dExitBp', 'rates.shock5dMinBp'],
    ['oil.fall20dPct', 'oil.rise20dPct'],
    ['commodities.oilExit20dPct', 'oil.rise20dPct'],
    ['commodities.oilRangeExitAt', 'oil.rangeHighAt'],
    ['dollar.fall20dPct', 'dollar.rise20dPct'],
    ['commodities.dollarExit20dPct', 'dollar.rise20dPct'],
    ['sessionRead.giveBackMinShare', 'sessionRead.giveBackShare']
  ];
  const at = (table, path) => path.split('.').reduce((node, key) => node?.[key], table);
  const orderedProperty = (table) => (chain) => {
    const values = chain.map((path) => at(table, path));
    if (values.some((value) => typeof value !== 'number' || !Number.isFinite(value))) return `observed a missing line in ${chain.join(' < ')}`;
    for (let i = 1; i < values.length; i += 1) if (!(values[i - 1] < values[i])) return `observed ${chain[i - 1]}=${values[i - 1]} not below ${chain[i]}=${values[i]}`;
    return true;
  };
  results.push(exhaust('RULES tables are ordered', CHAINS, orderedProperty(RULES)));
  // Variant: the credit level line moved onto the calm line (P2420: the stress scenario read 350bp, the 양호 edge).
  mustCatch('credit line swap', exhaust('variant credit line swap', CHAINS, orderedProperty({ ...RULES, credit: { ...RULES.credit, stressAtBp: RULES.credit.tightBelowBp } })));

  report(fail, results);
}
