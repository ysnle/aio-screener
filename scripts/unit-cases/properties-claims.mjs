// Properties over generated inputs for the class "a sentence claims more than its evidence" (P2763 a conditional 83%
// probability, P2566 a direction without a base rate, P1645 false change rates passed, P1931 a label beyond its basis,
// P2390 the evidence filter deleted a SUPPORTED number). Both directions are checked: a figure the evidence cannot give is
// withheld (soundness) and a figure it does give is kept (completeness). Each property is a function of the
// implementation, run on the real one and on a broken variant that reproduces the historical defect; the variant must
// fail. A failure prints the seed and the smallest input (scripts/lib/property.mjs).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { cartesian, exhaust, forAll, gen, report } from '../lib/property.mjs';
import { extractAnswerFallbackResult, figuresSupported, splitAnswerSentences, supportedNumbersFromEvidence } from '../../src/ai/response/publication.js';
import { validateAnalysisMetricMentions } from '../../scripts/lib/market-analysis-validate.mjs';
import { unsupportedFigures } from '../../src/ai/reading/reading-core.js';

const TODAY = '2026-11-28';
const NOW = Date.parse(`${TODAY}T00:00:00Z`);

// Real behaviour that looks like a defect. The asserting generators stay out of these inputs; each entry is re-checked at
// run time so it is removed (and the domain widened) once the code changes.
export const counterexamples = [
  {
    name: 'a KRX code in parentheses is read as an unsupported figure and removes a supported sentence',
    input: { sentence: '현재 삼성전자(005930)는 4.15%입니다.', evidence: [{ value: 4.153, unit: 'PERCENT' }] },
    observed: 'withheld (figuresSupported false: "005930" read as the bare figure 5930)',
    expected: 'kept: the only figure, 4.15%, is the evidence 4.153 printed with fewer decimals',
    cause: 'src/ai/response/publication.js:614 NOT_A_FIGURE masks letter+digit codes (US10Y, H100) but not a six-digit KRX code; claimLabelAgrees (line 849) already strips the entity code for typed claims, the prose path does not.'
  },
  {
    name: 'a Treasury code the reader documents as "not a figure" (US10Y) is read as the figure 10',
    input: { sentence: '현재 US10Y 지표는 4.15%입니다.', evidence: [{ value: 4.153, unit: 'PERCENT' }] },
    observed: 'withheld (figuresSupported false); also US2Y',
    expected: 'kept: the comment above NOT_A_FIGURE names "US10Y" as a code with digits that is not a figure',
    cause: 'src/ai/response/publication.js:614 the code alternative (?<![A-Za-z])(?!\\b(?:USD|KRW|US)\\d)[A-Za-z]+\\d… excludes every "US<digit>" code (meant for USD/KRW amounts), so US10Y and US2Y fall through to WRITTEN_FIGURE as a bare 10 / 2.'
  },
  {
    name: 'an invented past frequency ("과거 20번 중 15번") passes without base-rate evidence',
    input: { sentence: '이 신호는 과거 20번 중 15번 반등으로 이어졌습니다.', evidence: [] },
    observed: 'kept (hasCurrentNumericContent is false: 번 is outside every unit list)',
    expected: 'withheld or bound to a base-rate row, per the P2566 lesson (방향·우위 문장은 기저율과 표본 수가 붙은 빈도와 함께만)',
    cause: 'src/ai/response/publication.js:56 and :67 — OBSERVED_PLAIN_NUMBER excludes 번/차례/회 and the count units cover 개/곳/건/명/종목 only. The contract comment (P1525) lists the covered units, so this is a contract gap, not a regression.'
  },
  {
    name: 'validateAnalysisMetricMentions accepts a wrong change when its digits appear anywhere in the prompt text',
    input: { text: 'S&P 500은 -2.5% 하락했습니다.', change: -1.25, context: 'VIX 12.53' },
    observed: '[] (no issue): "2.5" is a substring of "12.53"',
    expected: '["metric-change-mismatch:market.spx"]: the prompt carries no 2.5 figure',
    cause: 'scripts/lib/market-analysis-validate.mjs:322 supported = (digits) => context.includes(digits) — a substring test, so "5" passes against any date ("2026-11-25") and "7" against "17배".'
  }
];

// ---- evidence and printed figures ----------------------------------------------------------------------------------------
// Each evidence unit: the row unit, whether values carry a sign, typical magnitudes (crowding 1,000 and the 1900–2099
// date-looking range) and how a reader prints it.
const UNITS = {
  USD: { family: 'USD', signed: false, sizes: [5, 48, 182.25, 1346, 72000], print: (body, style) => (style ? `$${body}` : `${body}달러`) },
  KRW: { family: 'KRW', signed: false, sizes: [850, 1346.13, 2012, 72000, 455000], print: (body) => `${body}원` },
  PERCENT: { family: 'percent', signed: true, sizes: [0.4, 1.25, 4.153, 12, 83], print: (body) => `${body}%` },
  BP: { family: 'bp', signed: true, sizes: [3, 12, 25, 140], print: (body) => `${body}bp` },
  PP: { family: 'pp', signed: true, sizes: [0.5, 1.2, 3], print: (body, style) => (style ? `${body}%포인트` : `${body}%p`) },
  POINT: { family: 'point', signed: false, sizes: [18.5, 2500, 5432.1, 2012.53], print: (body) => `${body}포인트` },
  X: { family: 'multiple', signed: false, sizes: [0.8, 15.7, 41.2], print: (body) => `${body}배` }
};
const UNIT_KEYS = Object.keys(UNITS);
const decimals = (value) => (String(Math.abs(value)).split('.')[1] || '').length;
const grouped = (body) => body.replace(/^(\d+)/, (int) => int.replace(/\B(?=(\d{3})+(?!\d))/g, ','));

const rowGen = gen.map(gen.record({ unit: gen.pick(UNIT_KEYS), size: gen.int(0, 4), noise: gen.float(-0.3, 0.3), places: gen.int(0, 3), negative: gen.bool() }), ({ unit, size, noise, places, negative }) => {
  const spec = UNITS[unit];
  const base = spec.sizes[size % spec.sizes.length];
  const value = Number((base * (1 + noise)).toFixed(places)) || base;
  return { unit, value: spec.signed && negative ? -value : value };
});
const rowsOf = (list) => list.map((row, index) => ({ id: `e${index}`, status: 'ok', asOf: '2026-11-27', value: row.value, unit: row.unit, metric: 'level' }));

// How one figure is printed: the value (signed), the decimals shown and the reader's styling.
function printFigure({ unit, value, places, comma, plus, approx, style }) {
  const spec = UNITS[unit];
  let body = Math.abs(value).toFixed(places);
  if (comma && Math.abs(value) >= 1000) body = grouped(body);
  const sign = value < 0 ? '-' : plus && spec.signed && value > 0 ? '+' : '';
  return `${approx ? '약 ' : ''}${sign}${spec.print(body, style)}`;
}
// A 1900–2099 decimal level is printed with or without its separator: "2012.53포인트" is a figure, not a year-month date
// (publication.js NOT_A_FIGURE once masked it, so an unsupported level passed unchecked).
const safeComma = (unit, value, places, comma) => comma;

// The sign a figure is printed with: '-' for a negative value, '+' only when asked for on a signed unit, else none.
const printedSign = (figure) => (figure.value < 0 ? -1 : figure.plus && UNITS[figure.unit].signed && figure.value > 0 ? 1 : 0);
// Within reading tolerance: the same unit family, an agreeing sign and a value within half a printed unit.
function loosely(figure, rows) {
  const sign = printedSign(figure);
  return rows.some((row) => UNITS[row.unit].family === UNITS[figure.unit].family
    && (sign === 0 || row.value === 0 || sign === Math.sign(row.value))
    && Math.abs(figure.written - Math.abs(row.value)) <= 0.5 * 10 ** -figure.places + 1e-9);
}

// A case: evidence rows and up to three figures that each come from a row (completeness), or the same with one figure
// changed past its rounding, into another unit, the other sign or a 조/억/만 magnitude (soundness).
const caseGen = gen.map(gen.record({
  rows: gen.array(rowGen, 1, 5), picks: gen.array(gen.record({ at: gen.int(0, 9), drop: gen.int(0, 3), comma: gen.bool(), plus: gen.bool(), approx: gen.int(0, 3), style: gen.bool(), signless: gen.int(0, 3) }), 1, 3),
  mutate: gen.pick(['shift', 'unit', 'sign', 'magnitude']), k: gen.pick([1, -1, 2, -2, 3, 7, -9, 13, 100, -100]), which: gen.int(0, 2)
}), ({ rows, picks, mutate, k, which }) => {
  const figures = picks.map((pick) => {
    const row = rows[pick.at % rows.length];
    const places = Math.max(0, decimals(row.value) - pick.drop);
    const written = Number(Math.abs(row.value).toFixed(places));
    // A figure written without its sign ("1.2%" for -1.2) is allowed: the contract reads the direction from words.
    const signless = pick.signless === 0 && row.value !== 0;
    const shownValue = signless ? Math.abs(row.value) : row.value;
    const comma = safeComma(row.unit, row.value, places, pick.comma);
    return { unit: row.unit, value: shownValue, places, comma, plus: signless ? false : pick.plus, approx: pick.approx === 0, style: pick.style, written };
  });
  const bad = { ...figures[which % figures.length] };
  const direction = bad.value < 0 ? -1 : 1;
  if (mutate === 'shift') {
    let moved = Number((bad.written + k * 10 ** -bad.places).toFixed(bad.places));
    if (moved <= 0) moved = Number((bad.written + Math.abs(k) * 10 ** -bad.places).toFixed(bad.places));
    bad.written = moved; bad.value = direction * moved;
  }
  if (mutate === 'unit') bad.unit = { PERCENT: 'PP', PP: 'PERCENT', BP: 'PERCENT', USD: 'KRW', KRW: 'USD', POINT: 'X', X: 'POINT' }[bad.unit];
  if (mutate === 'sign') {
    if (UNITS[bad.unit].signed && bad.value !== 0) { bad.value = -bad.value; bad.plus = true; }
    else { bad.written += 1000; bad.value = bad.written; }
  }
  bad.comma = safeComma(bad.unit, bad.value, bad.places, bad.comma);
  const magnitude = mutate === 'magnitude';
  return { rows, figures, bad, magnitude, which: which % figures.length };
});
const SUBJECTS = ['이 지표는', '해당 수치는', '관련 값은', '이 항목은'];
const sentenceOf = (texts, subject = SUBJECTS[0]) => `현재 ${subject} ${texts.join(', ')}입니다.`;
const figureText = (figure) => printFigure(figure);
const magnitudeText = (figure) => `${figure.written}억`;

// The figure check as each implementation answers it: (sentence, evidence rows) → supported?
const realCheck = (sentence, rows) => figuresSupported(sentence, supportedNumbersFromEvidence(rowsOf(rows), NOW));
// P2390 inverse: any number whose digits appear anywhere in the evidence is accepted (unit and sign ignored).
const anyNumberCheck = (sentence, rows) => (sentence.match(/\d[\d,]*(?:\.\d+)?/g) || []).every((token) => rows.some((row) => String(Math.abs(row.value)).includes(token.replace(/,/g, ''))));
// P2390 itself: only the exact evidence digits count, so a figure printed with fewer decimals is deleted.
const exactCheck = (sentence, rows) => (sentence.match(/\d[\d,]*(?:\.\d+)?/g) || []).every((token) => rows.some((row) => String(Math.abs(row.value)) === token.replace(/,/g, '')));

// (a) Soundness: one figure that no evidence row gives within its rounding (or a 조/억/만 magnitude, which the contract
// never supports) makes the sentence unsupported. (P1645, P2763)
const soundness = (check) => ({ rows, figures, bad, magnitude, which }) => {
  const texts = figures.map(figureText);
  texts[which] = magnitude ? magnitudeText(bad) : figureText(bad);
  if (!magnitude && loosely(bad, rows)) return true; // the change landed on another row: nothing to test
  const sentence = sentenceOf(texts);
  return !check(sentence, rows) || `kept "${sentence}" against ${JSON.stringify(rows)}`;
};
// (b) Completeness: every figure a row gives (fewer decimals, a thousands separator, a + sign, 약, %p for a point change,
// "$" or 달러) keeps the sentence. (P2390)
const completeness = (check) => ({ rows, figures }) => {
  const sentence = sentenceOf(figures.map(figureText));
  return check(sentence, rows) || `withheld "${sentence}" against ${JSON.stringify(rows)}`;
};

// ---- the published filter ------------------------------------------------------------------------------------------------
// A paragraph of generated sentences, each with the verdict the contract gives it.
const PLAIN_SENTENCES = ['이 흐름은 계속 지켜볼 대목입니다.', '시장 전반의 분위기는 엇갈립니다.', '설명은 아래 근거와 같습니다.'];
const paragraphGen = gen.map(gen.record({ cases: gen.array(caseGen, 1, 4), kinds: gen.array(gen.pick(['supported', 'unsupported', 'rule', 'forecast', 'probability', 'plain']), 2, 6), p: gen.int(51, 97), subject: gen.int(0, 3) }), ({ cases, kinds, p, subject }) => {
  const rows = cases.flatMap((c) => c.rows);
  const pct = { unit: 'PERCENT', sign: 0, written: p, places: 0 };
  const forecastOk = !loosely(pct, rows);
  const sentences = kinds.map((kind, index) => {
    const c = cases[index % cases.length];
    if (kind === 'supported') return { text: sentenceOf(c.figures.map(figureText), SUBJECTS[(subject + index) % 4]), keep: true };
    if (kind === 'unsupported') {
      const texts = c.figures.map(figureText);
      texts[c.which] = c.magnitude ? magnitudeText(c.bad) : figureText(c.bad);
      return { text: sentenceOf(texts, SUBJECTS[(subject + index) % 4]), keep: !c.magnitude && loosely(c.bad, rows) ? null : false };
    }
    // A threshold inside a condition is a rule, whatever its value (the invalidation levels the answer contract asks for).
    if (kind === 'rule') return { text: `이 지표가 ${figureText(c.bad)}를 넘으면 경계 구간으로 봅니다.`, keep: true };
    if (kind === 'forecast') return { text: `연준이 25bp를 인하하면 이 지수의 상승 확률은 ${p}%입니다.`, keep: forecastOk ? false : null };
    if (kind === 'probability') return { text: `이 지수가 ${p}% 확률로 반등합니다.`, keep: forecastOk ? false : null };
    return { text: PLAIN_SENTENCES[index % PLAIN_SENTENCES.length], keep: true };
  });
  return { rows, sentences };
});
const realFilter = (text, rows) => extractAnswerFallbackResult(text, true, { evidenceRows: rowsOf(rows), today: TODAY }).text;
// The filter keeps exactly the sentences the contract keeps (sound and complete at once), never invents text (its
// sentences are a subsequence of the input's) and is idempotent. (P2390, P2763, P1645)
const filterProp = (filter) => ({ rows, sentences }) => {
  if (sentences.some((s) => s.keep === null)) return true; // a collision made one verdict undecidable: skip
  const text = sentences.map((s) => s.text).join(' ');
  const out = filter(text, rows);
  const outSentences = splitAnswerSentences(out);
  const want = sentences.filter((s) => s.keep).map((s) => s.text);
  let at = 0;
  for (const piece of outSentences) { at = sentences.findIndex((s, i) => i >= at && s.text === piece) + 1; if (!at) return `invented or reordered "${piece}"`; }
  if (outSentences.join(' ') !== want.join(' ')) return `kept [${outSentences.join(' | ')}], expected [${want.join(' | ')}] for ${JSON.stringify(rows)}`;
  return filter(out, rows) === out || `not idempotent: "${out}" -> "${filter(out, rows)}"`;
};
// Broken filters: one that drops every sentence carrying a digit, and the pre-P2763 one that exempts every conditional.
const dropNumbers = (text) => splitAnswerSentences(text).filter((s) => !/\d/.test(s)).join(' ');
const exemptConditionals = (text, rows) => splitAnswerSentences(text).filter((s) => /면\s/.test(s) || realFilter(s, rows) === s).join(' ');

// ---- (e) numbers that are not claims ---------------------------------------------------------------------------------------
// The index names and numbers come from the reader's own allow-list (NOT_A_FIGURE in publication.js), read from the source.
const PUBLICATION = readFileSync(fileURLToPath(new URL('../../src/ai/response/publication.js', import.meta.url)), 'utf8');
const INDEX_NAMES = (() => {
  const match = PUBLICATION.match(/\(\?:S&P\|([^()]+?)\|\\b\(\?:([^()]+?)\)\\b\)\\s\*\(\?:([\d|]+)\)/);
  return match ? { names: ['S&P', ...match[1].split('|'), ...match[2].split('|')], numbers: match[3].split('|') } : null;
})();
const WINDOWS = ['10년물', '200일선', '3개월', '52주', '20거래일', '2분기', '5년간'];
// US10Y is the comment's own example but fails (counterexamples[1]); DGS10 is the same kind of code and passes.
const OTHER_NON_FIGURES = ['2026-11-27 기준', '11/27 종가', '11월 27일 기준', '09:30 기준', 'DGS10', '2s10s', 'RSI(14)', 'MACD(12,26,9)', 'H100'];
const nonFigureCases = () => {
  const labels = [...(INDEX_NAMES ? INDEX_NAMES.names.flatMap((name) => INDEX_NAMES.numbers.map((n) => `${name} ${n}`)) : []), ...WINDOWS, ...OTHER_NON_FIGURES];
  return cartesian({ label: labels, figure: [{ unit: 'PERCENT', value: 4.15, rows: [{ unit: 'PERCENT', value: 4.153 }] }, { unit: 'USD', value: 182.3, rows: [{ unit: 'USD', value: 182.25 }] }] });
};
const nonFigureProp = (check) => ({ label, figure }) => {
  const sentence = `현재 ${label} 지표는 ${printFigure({ unit: figure.unit, value: figure.value, places: decimals(figure.value) })}입니다.`;
  return check(sentence, figure.rows) || `"${label}" read as an unsupported figure in "${sentence}"`;
};
// Broken reader: every digit run is a figure that needs a row (the "500" of "S&P 500" included).
const everyDigitCheck = (sentence, rows) => (sentence.match(/\d[\d,]*(?:\.\d+)?/g) || []).every((token) => rows.some((row) => Math.abs(Math.abs(row.value) - Number(token.replace(/,/g, ''))) < 0.06));

// ---- the market-reading change check (validateAnalysisMetricMentions) -------------------------------------------------------
const EVIDENCE = [{ metricId: 'market.spx', evidenceId: 'e1', value: 5432.1, unit: 'index' }];
const moveGen = gen.record({ change: gen.float(-4, 4), mode: gen.pick(['close', 'far']), gap: gen.float(0.3, 3), places: gen.int(1, 2), context: gen.array(gen.float(0, 900), 0, 4) });
// A stated one-session move within 0.15 of the evidence change passes; one further away is flagged unless the prompt
// text carries that figure. The context here never contains the stated digits at all (the substring case is
// counterexamples[3]). (P1645)
const moveProp = (validate) => ({ change, mode, gap, places, context }) => {
  const c = Number(change.toFixed(2)) || 0.37;
  const stated = mode === 'close' ? Number(c.toFixed(1)) : Number((c + Math.sign(c) * gap).toFixed(places));
  if (stated === 0) return true;
  const digits = String(Math.abs(stated));
  const lines = context.map((x) => `지표 ${x.toFixed(2)}`).filter((line) => !line.includes(digits));
  const text = `S&P 500은 ${stated < 0 ? '-' : '+'}${digits}% ${stated < 0 ? '하락' : '상승'}했습니다.`;
  const issues = validate(text, EVIDENCE, new Map([['e1', c]]), { context: lines.join('\n') });
  const flagged = issues.includes('metric-change-mismatch:market.spx');
  return flagged === (Math.abs(stated - c) > 0.15 + 1e-9) || `"${text}" against ${c}: issues ${JSON.stringify(issues)}`;
};
const neverFlag = () => [];
const exactMove = (text, evidence, changes) => { const m = text.match(/([+-])([\d.]+)%/); const v = (m[1] === '-' ? -1 : 1) * Number(m[2]); return v === changes.get('e1') ? [] : ['metric-change-mismatch:market.spx']; };

// ---- the screen-reading figure check (unsupportedFigures) --------------------------------------------------------------------
const FAMILY_UNITS = { pct: '%', bp: 'bp', pp: '%p', plain: '' };
const readingGen = gen.record({ values: gen.array(gen.record({ v: gen.float(-50, 50), places: gen.int(0, 2), family: gen.pick(['pct', 'bp', 'pp', 'plain']) }), 1, 5), pick: gen.int(0, 9), drop: gen.int(0, 2), mode: gen.pick(['own', 'shift', 'family']), k: gen.pick([1, -1, 3, -7, 20]) });
// A figure the packet carries (same unit family for %, %p and bp; rounded as printed; the sign it carries) is not
// reported; a %/bp figure no packet figure of its family gives is. (P1645 false change rates)
const readingProp = (find) => ({ values, pick, drop, mode, k }) => {
  const rows = values.map(({ v, places, family }) => ({ value: Number(v.toFixed(places)), places, family }));
  const lines = rows.map((row) => `지표 ${row.value < 0 ? '-' : '+'}${Math.abs(row.value).toFixed(row.places)}${FAMILY_UNITS[row.family]}`);
  const row = rows[pick % rows.length];
  const places = Math.max(0, row.places - drop);
  let family = row.family, written = Number(Math.abs(row.value).toFixed(places));
  if (mode === 'shift') written = Math.abs(Number((written + k * 10 ** -places).toFixed(places)));
  if (mode === 'family') family = { pct: 'bp', bp: 'pct', pp: 'pct', plain: 'pct' }[family];
  const sign = row.value < 0 ? '-' : '+';
  const text = `지표는 ${sign}${written.toFixed(places)}${FAMILY_UNITS[family]}입니다.`;
  const reported = find(text, { lines, basis: '2026-11-27' }).length > 0;
  const given = rows.some((r) => (family === 'plain' || r.family === family) && Math.abs(Math.abs(r.value) - written) <= 0.5 * 10 ** -places + 1e-9 && (r.value === 0 || Math.sign(r.value) === (sign === '-' ? -1 : 1)));
  const exact = rows.some((r) => (family === 'plain' || r.family === family) && Number(Math.abs(r.value).toFixed(places)) === written && (r.value === 0 || Math.sign(r.value) === (sign === '-' ? -1 : 1)));
  if (exact) return !reported || `reported a carried figure: "${text}" with ${JSON.stringify(lines)}`;
  if (!given && family !== 'plain') return reported || `missed "${text}" with ${JSON.stringify(lines)}`;
  return true;
};
// Broken reader: any figure with the same digits counts, whatever its unit family.
const familyBlind = (text, packet) => { const lines = packet.lines.join(' '); return (text.match(/\d+(?:\.\d+)?/g) || []).filter((d) => !lines.includes(d)); };

export default async function run({ fail }) {
  const results = [];
  const mustFail = (name, message) => { if (!message) fail(`variant ${name} not caught`); else if (process.env.PROPERTY_DEBUG) console.log(`caught ${name}: ${message.slice(0, 240)}`); };

  // (a) and (b) on the figure check.
  results.push(forAll('an unsupported figure is withheld', caseGen, soundness(realCheck), { runs: 1500 }));
  mustFail('any number anywhere in the evidence', forAll('soundness (any number)', caseGen, soundness(anyNumberCheck), { runs: 1500 }));
  results.push(forAll('a supported figure is kept', caseGen, completeness(realCheck), { runs: 1500 }));
  mustFail('exact digits only', forAll('completeness (exact)', caseGen, completeness(exactCheck), { runs: 1500 }));
  mustFail('drop every number', forAll('completeness (drop all)', caseGen, completeness(() => false), { runs: 200 }));

  // (a)–(d) on the published filter, including conditional forecasts and bare probabilities.
  results.push(forAll('the filter keeps exactly the supported sentences', paragraphGen, filterProp(realFilter), { runs: 400 }));
  mustFail('filter drops every number', forAll('filter (drop numbers)', paragraphGen, filterProp(dropNumbers), { runs: 400 }));
  mustFail('filter exempts conditionals', forAll('filter (exempt conditionals)', paragraphGen, filterProp(exemptConditionals), { runs: 400 }));

  // (e) fixed names and windows are not figures.
  if (!INDEX_NAMES || INDEX_NAMES.names.length < 5) fail('could not read the index names from NOT_A_FIGURE in publication.js');
  for (const word of ['년물', '일선', '개월', '거래일']) if (!PUBLICATION.includes(word)) fail(`window "${word}" is no longer in publication.js: update WINDOWS`);
  results.push(exhaust('fixed names are not figures', nonFigureCases(), nonFigureProp(realCheck)));
  mustFail('every digit is a figure', exhaust('fixed names (every digit)', nonFigureCases(), nonFigureProp(everyDigitCheck)));

  // The market-reading validator's change check.
  results.push(forAll('a stated move agrees with the evidence change', moveGen, moveProp(validateAnalysisMetricMentions), { runs: 600 }));
  mustFail('never flags', forAll('move (never)', moveGen, moveProp(neverFlag), { runs: 600 }));
  mustFail('exact change only', forAll('move (exact)', moveGen, moveProp(exactMove), { runs: 600 }));

  // The screen-reading figure check.
  results.push(forAll('screen-reading figures follow the packet', readingGen, readingProp(unsupportedFigures), { runs: 1500 }));
  mustFail('unit-family blind', forAll('reading (family blind)', readingGen, readingProp(familyBlind), { runs: 1500 }));

  // A date-looking level without a separator is a figure: unsupported, it is withheld; supported, it is kept.
  if (realFilter('현재 이 지표는 2012.53포인트입니다.', [{ unit: 'POINT', value: 2500 }]) !== '') fail('"2012.53포인트" against 2500 was kept: a 1900–2099 decimal level read as a date');
  if (!realCheck('현재 이 지표는 2012.53포인트입니다.', [{ unit: 'POINT', value: 2012.53 }])) fail('"2012.53포인트" against 2012.53 was withheld');

  // Each counterexample still reproduces (else it was fixed: widen the asserting domain and delete the entry).
  const reproduces = [
    () => !realCheck(counterexamples[0].input.sentence, [{ unit: 'PERCENT', value: 4.153 }]),
    () => !realCheck(counterexamples[1].input.sentence, [{ unit: 'PERCENT', value: 4.153 }]),
    () => realFilter(counterexamples[2].input.sentence, []) === counterexamples[2].input.sentence,
    () => validateAnalysisMetricMentions(counterexamples[3].input.text, EVIDENCE, new Map([['e1', -1.25]]), { context: counterexamples[3].input.context }).length === 0
  ];
  reproduces.forEach((check, index) => { if (!check()) fail(`counterexample "${counterexamples[index].name}" no longer reproduces: widen the property and remove it`); });

  report(fail, results);
}
