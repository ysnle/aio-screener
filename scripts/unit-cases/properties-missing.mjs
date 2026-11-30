// Ledger class "a missing value is read as 0, neutral, pass or none" (P2155, P2133, P915, P2764, P2141 and ~180 more) as
// properties over generated inputs. Two layers: the shared number readers/formatters on every awkward input, then the
// pure judges (a record of metrics in, a state out) with each numeric field knocked out to each missing value.
//
// Every property runs on the real implementation and on a broken variant defined here that reproduces the historical
// defect; a variant that survives is a failure. A property the real code fails, where that looks like a real defect, is
// recorded in `counterexamples` (filled when run() executes) instead of failing, and the rest of its domain still runs.
import { forAll, exhaust, gen, report } from '../lib/property.mjs';
import * as num from '../../src/domain/shared/number.js';
import { holdingBand, sectorBand, holdingTierText } from '../../src/domain/portfolio/concentration-bands.js';
import { moveGrade, annualVolMoveGrade } from '../../src/domain/market/session/move-size.js';
import { overextension } from '../../src/domain/technical/overextension.js';
import { trendTemplateChecks, trendTemplateFromDistances } from '../../src/domain/technical/trend-template.js';
import { classifyMovingAverageStructure, classifyDailyTrend } from '../../src/domain/technical/stage.js';
import { breakoutChecklist } from '../../src/domain/technical/setup-coach.js';
import { policyLean, layoffSurge } from '../../src/domain/macro/macro-read.js';
import { costStressRead, meanTStat, summarizeValidation } from '../../src/domain/screener/validation-summary.js';
import { liveScreenerModelFingerprint } from '../../src/domain/screener/model-fingerprint.js';
import { buildSurpriseRead } from '../../src/domain/fundamental/analysis-read.js';
import { consensusView, priceVersusRevisions } from '../../src/domain/fundamental/consensus-read.js';
import { memberRevision } from '../../src/domain/fundamental/consensus-limits.js';
import { growthTrend } from '../../src/domain/fundamental/stock-lens.js';
import { cashRatioOf } from '../../src/domain/fundamental/earnings-quality.js';

/** Real-code failures that look like defects: { name, observed, expected, cause }. Filled by run(). */
export const counterexamples = [];

const show = (value) => { try { return JSON.stringify(value, (_, v) => (typeof v === 'number' && !Number.isFinite(v) ? String(v) : v === undefined ? 'undefined' : v)) ?? String(value); } catch (_) { return String(value); } };
const key = show;
const BAD = /null|undefined|NaN|Infinity/;
const texts = (value, out = []) => {
  if (typeof value === 'string') out.push(value);
  else if (value && typeof value === 'object') for (const item of Object.values(value)) texts(item, out);
  return out;
};
const reason = (property, input) => {
  try { const out = property(input); return out === false ? 'returned false' : typeof out === 'string' ? out : null; } catch (error) { return `threw ${error?.message || error}`; }
};
/** A generator's first `runs` draws (same seeds and sizes forAll uses), so every property runs as an exhaust over them. */
const draw = (generator, runs, seed = 20261130) => { const out = []; forAll('draw', generator, (input) => { out.push(input); return true; }, { runs, seed }); return out; };

/**
 * Runs prop(real) over `inputs`, minus the ones a `known` entry claims (those are recorded as counterexamples when they
 * fail), then requires every variant to fail on the same inputs.
 */
function verify(results, { name, inputs, prop, real, variants, known = [] }) {
  const claimed = (input) => known.some((entry) => entry.when(input));
  const open = inputs.filter((input) => !claimed(input));
  if (open.length) { const message = exhaust(name, open, prop(real)); if (message) results.push(message); }
  for (const entry of known) {
    const hits = [];
    for (const input of inputs) if (entry.when(input)) { const why = reason(prop(real), input); if (why) hits.push({ input, why }); }
    if (hits.length) counterexamples.push({ name, input: hits.map((hit) => show(hit.input)).join(' '), observed: `${hits.length} input(s); ${hits.map((hit) => hit.why).join(' | ')}`, expected: entry.expected, cause: entry.cause });
  }
  for (const [label, impl] of Object.entries(variants)) {
    if (!exhaust(name, open.length ? open : inputs, prop(impl))) results.push(`variant ${label} not caught by "${name}"`);
  }
}

// ---------------------------------------------------------------------------------------------------------------------
// Layer 1: readers and formatters on every awkward input.
const ARRAY = [], OBJECT = {};
const INPUTS = [null, undefined, '', ' ', '—', '-', 'N/A', NaN, Infinity, -Infinity, ARRAY, OBJECT, true, false, '0', 0, -0, '1,234', '12%'];
const isZero = (value) => value === 0 || value === '0';

// Readers: the documented contract is "numbers and non-blank numeric strings only" (readNumber, finiteFact), numbers only
// (finiteNumber), null for a missing side (surprisePct), null for no direction (directionOf). '1,234' and '12%' are not
// numeric strings by that contract. A zero input must read as 0. Generalises P2141, P2155, P2133.
const READERS = {
  readNumber: { fn: num.readNumber, missing: (out) => out === null, zero: (out) => out === 0, stringZero: true },
  finiteNumber: { fn: num.finiteNumber, missing: (out) => out === null, zero: (out) => out === 0, stringZero: false },
  isFiniteNumber: { fn: num.isFiniteNumber, missing: (out) => out === false, zero: (out) => out === true, stringZero: false },
  'surprisePct(x, 2)': { fn: (x) => num.surprisePct(x, 2), missing: (out) => out === null, zero: (out) => out === -100, stringZero: true },
  'surprisePct(2, x)': { fn: (x) => num.surprisePct(2, x), missing: (out) => out === null, zero: (out) => out === null, stringZero: true },
  directionOf: { fn: num.directionOf, missing: (out) => out === null, zero: (out) => out === null, stringZero: true }
};
const readerProp = (impls) => ({ reader, x }) => {
  const spec = READERS[reader];
  const out = impls[reader](x);
  if (isZero(x) && (spec.stringZero || typeof x === 'number')) return spec.zero(out) || `${reader}(${show(x)}) = ${show(out)}, not the zero reading`;
  return spec.missing(out) || `${reader}(${show(x)}) = ${show(out)}: a missing/non-numeric input read as a value`;
};
const readerInputs = Object.keys(READERS).flatMap((reader) => INPUTS.map((x) => ({ reader, x })));
const realReaders = Object.fromEntries(Object.entries(READERS).map(([name, spec]) => [name, spec.fn]));

// Formatters: a missing input never prints as a zero (it prints the same as every other missing input, and differently
// from 0), and no output carries 'null', 'undefined', 'NaN' or 'Infinity'. signMark/directionColor print no number, so
// only the token and sameness rules apply. Generalises P2764 ("null%"), P2133 ("$0.00"), P915.
const FORMATTERS = {
  signedText: { fn: (x) => num.signedText(x), prints: true },
  'signedText(%)': { fn: (x) => num.signedText(x, 1, '%'), prints: true },
  thresholdText: { fn: (x) => num.thresholdText(x, [0, 2], { sign: true, unit: '%' }), prints: true },
  usdKoreanText: { fn: (x) => num.usdKoreanText(x), prints: true },
  peopleText: { fn: (x) => num.peopleText(x), prints: true },
  usdScaleWords: { fn: (x) => num.usdScaleWords(x), prints: true },
  eokText: { fn: (x) => num.eokText(x), prints: true },
  usdPerShareText: { fn: (x) => num.usdPerShareText(x), prints: true },
  levelText: { fn: (x) => num.levelText(x), prints: true },
  signMark: { fn: (x) => num.signMark(x), prints: false },
  directionColor: { fn: (x) => num.directionColor(x), prints: false }
};
const formatterProp = (impls) => ({ formatter, x }) => {
  if (isZero(x)) return true;
  const f = impls[formatter];
  const out = f(x);
  const text = out == null ? '' : String(out);
  if (BAD.test(text)) return `${formatter}(${show(x)}) prints "${text}"`;
  const asMissing = f(NaN);
  if (show(out) !== show(asMissing)) return `${formatter}(${show(x)}) = ${show(out)} but a missing value prints ${show(asMissing)}`;
  if (FORMATTERS[formatter].prints && show(out) === show(f(0))) return `${formatter}(${show(x)}) prints ${show(out)}, the same as 0`;
  return true;
};
const formatterInputs = Object.keys(FORMATTERS).flatMap((formatter) => INPUTS.map((x) => ({ formatter, x })));
const realFormatters = Object.fromEntries(Object.entries(FORMATTERS).map(([name, spec]) => [name, spec.fn]));

// ---------------------------------------------------------------------------------------------------------------------
// Layer 2: judges. Each spec: a base-record generator, the knockable fields, how to set/remove a field, and what a
// knocked-out field must read as. The judge property (P2155, P2133, P915, P2141): for every field and every missing value
//   (1) the verdict equals the verdict with the field absent entirely (null ≡ undefined ≡ '' ≡ ' ' ≡ '—' ≡ 'N/A' ≡ NaN),
//   (2) the verdict is the unknown state where the field is required (or at least not a pass state),
//   (3) no output string carries 'null' / 'undefined' / 'NaN' / 'Infinity'.
const MISSING = [null, undefined, '', ' ', '—', 'N/A', NaN];
const setField = (rec, field, value) => ({ ...rec, [field]: value });
const dropField = (rec, field) => { const copy = { ...rec }; delete copy[field]; return copy; };
const judgeProp = (spec, only = () => true) => (impl) => (rec) => {
  const view = spec.view || ((out) => out);
  const knock = spec.knock || setField, drop = spec.drop || dropField;
  for (const field of spec.fields) {
    const absent = view(impl(drop(rec, field)));
    for (const missing of MISSING) {
      if (!only(field, missing)) continue;
      const out = view(impl(knock(rec, field, missing)));
      if (key(out) !== key(absent)) return `${field}=${show(missing)} gives ${key(out).slice(0, 240)} but the field absent gives ${key(absent).slice(0, 240)}`;
      if (spec.unknown && !spec.unknown(out, field, rec)) return `${field}=${show(missing)} reads as ${key(out).slice(0, 240)}, not unknown`;
      if (spec.positive && spec.positive(out, field)) return `${field}=${show(missing)} reads as a pass: ${key(out).slice(0, 240)}`;
      const bad = texts(out).find((text) => BAD.test(text));
      if (bad) return `${field}=${show(missing)} prints "${bad.slice(0, 200)}"`;
    }
  }
  return true;
};
function verifyJudge(results, spec) {
  const { name, real, variants, known = [] } = spec;
  const inputs = draw(spec.base, spec.runs || 60);
  const claimed = (field, missing) => known.some((entry) => entry.when(field, missing));
  const open = (field, missing) => !claimed(field, missing);
  const anyOpen = spec.fields.some((field) => MISSING.some((missing) => open(field, missing)));
  if (anyOpen) { const message = exhaust(name, inputs, judgeProp(spec, open)(real)); if (message) results.push(message); }
  for (const entry of known) {
    const property = judgeProp(spec, entry.when)(real);
    const hits = [];
    for (const rec of inputs) { const why = reason(property, rec); if (why) hits.push({ rec, why }); }
    if (hits.length) counterexamples.push({ name, input: show(hits[0].rec), observed: `${hits.length}/${inputs.length} records; ${hits[0].why}`, expected: entry.expected, cause: entry.cause });
  }
  for (const [label, impl] of Object.entries(variants)) {
    if (!exhaust(name, inputs, judgeProp(spec, anyOpen ? open : () => true)(impl))) results.push(`variant ${label} not caught by "${name}"`);
  }
}
/** The historical defect: every present field read through Number(x) || 0 (a blank or missing figure becomes 0). */
const zeroFill = (impl, fields) => (rec) => impl(Object.fromEntries(Object.entries(rec).map(([k, v]) => [k, fields.includes(k) ? Number(v) || 0 : v])));
const presentOnly = (rec, keys) => Object.fromEntries(keys.filter((k) => k in rec).map((k) => [k, rec[k]]));

// Trend-template checks each field feeds (a missing input leaves exactly these unknown).
const TEMPLATE_DEPS = {
  close: ['aboveLongLines', 'above50', 'offLow', 'nearHigh'], sma50: ['line50OverLong', 'above50'], sma150: ['aboveLongLines', 'line150Over200', 'line50OverLong'],
  sma200: ['aboveLongLines', 'line150Over200', 'line200Rising', 'line50OverLong'], sma200Then: ['line200Rising'], low52: ['offLow'], high52: ['nearHigh'], rs: ['relativeStrength']
};
const DISTANCE_DEPS = {
  pctSma50: TEMPLATE_DEPS.sma50, pctSma150: TEMPLATE_DEPS.sma150, pctSma200: TEMPLATE_DEPS.sma200, sma200Rise21Pct: ['line200Rising'],
  pctFrom52wLow: ['offLow', 'nearHigh'], pctFrom52wHigh: ['offLow', 'nearHigh'], rs6m: ['relativeStrength']
};
const checksById = (checks) => Object.fromEntries(checks.map((check) => [check.id, check.ok]));

const NOW = Date.parse('2026-11-30T00:00:00Z');
const FINGERPRINT = liveScreenerModelFingerprint(null);

function judges() {
  const float = gen.float;
  const out = [];

  // A share with no number has no band: 'ok' for a missing share is the P1252/P915 "missing = 0" class.
  out.push({ name: 'holdingBand: missing share has no band', base: gen.record({ pct: float(0, 100) }), fields: ['pct'],
    real: (r) => holdingBand(r.pct), unknown: (v) => v === null, variants: { zeroFill: zeroFill((r) => holdingBand(r.pct), ['pct']) } });
  out.push({ name: 'sectorBand: missing share has no band', base: gen.record({ pct: float(0, 100) }), fields: ['pct'],
    real: (r) => sectorBand(r.pct), unknown: (v) => v === null, variants: { zeroFill: zeroFill((r) => sectorBand(r.pct), ['pct']) } });
  // The tier sentence must not say "가장 큰 종목도 … 이하입니다" (all clear) without a share.
  out.push({ name: 'holdingTierText: missing share is not the all-clear sentence', base: gen.record({ pct: float(0, 100) }), fields: ['pct'],
    real: (r) => holdingTierText(r.pct), positive: (v) => /이하입니다/.test(v),
    variants: { zeroFill: zeroFill((r) => holdingTierText(r.pct), ['pct']) } });

  // Move size: no change or no sd claims no size (P2141: Number(null) === 0 read as a "small" move).
  out.push({ name: 'moveGrade: missing change or sd claims no size', base: gen.record({ change: float(-8, 8), sd: float(0.3, 3) }), fields: ['change', 'sd'],
    real: (r) => moveGrade(r.change, r.sd, 1), unknown: (v) => v === null, variants: { zeroFill: zeroFill((r) => moveGrade(r.change, r.sd, 1), ['change', 'sd']) } });
  out.push({ name: 'annualVolMoveGrade: missing change or vol claims no size', base: gen.record({ change: float(-8, 8), vol: float(8, 90) }), fields: ['change', 'vol'],
    real: (r) => annualVolMoveGrade(r.change, r.vol, 1), unknown: (v) => v === null, variants: { zeroFill: zeroFill((r) => annualVolMoveGrade(r.change, r.vol, 1), ['change', 'vol']) } });

  out.push({ name: 'overextension: missing multiple has no state', base: gen.record({ multiple: float(-3, 9), subject: gen.pick(['stock', 'index']) }), fields: ['multiple'],
    real: (r) => overextension(r.multiple, { subject: r.subject }), unknown: (v) => v === null,
    variants: { zeroFill: zeroFill((r) => overextension(r.multiple, { subject: r.subject }), ['multiple']) } });

  // The template's own rule: "A check whose input is missing is unknown (null), never unmet".
  const level = float(40, 160);
  const templateReal = (r) => checksById(trendTemplateChecks({ ...r, fullYear: true }));
  out.push({ name: 'trendTemplateChecks: a missing level leaves its checks unknown',
    base: gen.record({ close: level, sma50: level, sma150: level, sma200: level, sma200Then: level, low52: level, high52: level, rs: float(-30, 30) }),
    fields: Object.keys(TEMPLATE_DEPS), real: templateReal, unknown: (v, field) => TEMPLATE_DEPS[field].every((id) => v[id] === null),
    variants: { zeroFill: zeroFill(templateReal, Object.keys(TEMPLATE_DEPS)) } });
  const distanceReal = (r) => checksById(trendTemplateFromDistances(r));
  out.push({ name: 'trendTemplateFromDistances: a missing distance leaves its checks unknown',
    base: gen.record({ pctSma50: float(-30, 40), pctSma150: float(-30, 40), pctSma200: float(-30, 40), sma200Rise21Pct: float(-5, 5), pctFrom52wLow: float(0, 150), pctFrom52wHigh: float(-60, 0), rs6m: float(-30, 30) }),
    fields: Object.keys(DISTANCE_DEPS), real: distanceReal, unknown: (v, field) => DISTANCE_DEPS[field].every((id) => v[id] === null),
    // A blank/NaN 52-week distance reads as below a full year (trend-template.js fullYear once tested only `!= null`).
    variants: { zeroFill: zeroFill(distanceReal, Object.keys(DISTANCE_DEPS)) } });

  // A missing close (or 50/200-day line) never reads as an advance (the DELL "정배열" read, stage.js comment).
  const stack = gen.map(gen.record({ p: float(50, 500), j: gen.array(float(0.97, 1.03), 8, 8) }), ({ p, j }) => ({
    sma5: p * 0.98 * j[0], sma10: p * 0.96 * j[1], sma20: p * 0.93 * j[2], sma50: p * 0.9 * j[3], sma100: p * 0.85 * j[4], sma200: p * 0.8 * j[5], sma50Prior: p * 0.88 * j[6], lastClose: p * j[7] }));
  const stackView = (v) => ({ trendState: v.trendState, stage: v.stageEstimate, short: v.shortMAState, long: v.longMAState, full: v.fullMAState, rising: v.sma50Rising });
  const BULL = ['UPTREND', 'TOPPING', 'PULLBACK'];
  out.push({ name: 'classifyMovingAverageStructure: a missing close or line never reads as an advance', base: stack,
    fields: ['lastClose', 'sma50', 'sma200', 'sma5', 'sma10', 'sma20', 'sma100', 'sma50Prior'], real: classifyMovingAverageStructure, view: stackView,
    positive: (v, field) => ['lastClose', 'sma50', 'sma200'].includes(field) && BULL.includes(v.trendState),
    // The old read: the close fell back to the nearest average when it was missing.
    variants: { closeFallsBackToSma5: (r) => classifyMovingAverageStructure({ ...r, lastClose: num.finiteNumber(r.lastClose) ?? r.sma5 }) } });

  out.push({ name: 'classifyDailyTrend: a missing day change is pending', base: gen.record({ gain: float(-3, 3) }), fields: ['gain'],
    real: (r) => classifyDailyTrend(r.gain), unknown: (v) => v === 'pending', variants: { zeroFill: zeroFill((r) => classifyDailyTrend(r.gain), ['gain']) } });
  out.push({ name: 'policyLean: a missing gap is unknown, not hold', base: gen.record({ pricing: float(-1, 1) }), fields: ['pricing'],
    real: (r) => policyLean(r.pricing), unknown: (v) => v === 'unknown', variants: { zeroFill: zeroFill((r) => policyLean(r.pricing), ['pricing']) } });

  // "true, false, or null when no leg is published": a leg whose number is missing must not vote "no surge".
  const legsReal = (r) => layoffSurge({ layoffs: 'layoffsDir' in r ? { dir: r.layoffsDir } : null, claims: 'claimsAboveLow' in r ? { aboveLow: r.claimsAboveLow } : null, sahm: 'sahm' in r ? { value: r.sahm } : null });
  const someLegs = gen.map(gen.record({ dir: gen.pick(['up', 'down']), claims: float(0, 30), sahm: float(0, 1), mask: gen.int(0, 7) }), ({ dir, claims, sahm, mask }) => ({
    ...(mask & 1 ? { layoffsDir: dir } : {}), ...(mask & 2 ? { claimsAboveLow: claims } : {}), ...(mask & 4 ? { sahm } : {}) }));
  out.push({ name: 'layoffSurge: a leg with a missing number does not vote', base: someLegs, fields: ['layoffsDir', 'claimsAboveLow', 'sahm'], runs: 80, real: legsReal,
    variants: { zeroFill: zeroFill(legsReal, ['claimsAboveLow', 'sahm']) } });

  // Validation: a point missing gross or cost leaves the series (P7-UI-01: a missing rebalance entered the t as a real 0).
  const points = gen.map(gen.array(gen.record({ gross: float(-2, 3), cost: float(0, 0.5) }), 12, 18), (rows) => ({ points: rows.map((row, i) => ({ date: `2026-${String(1 + Math.floor(i / 2)).padStart(2, '0')}-${i % 2 ? '15' : '01'}`, ...row })) }));
  const pointKnock = (rec, field, value) => { const [i, f] = field.split('.'); return { points: rec.points.map((p, k) => (k === Number(i) ? { ...p, [f]: value } : p)) }; };
  const pointDrop = (rec, field) => { const [i, f] = field.split('.'); return { points: rec.points.map((p, k) => { if (k !== Number(i)) return p; const copy = { ...p }; delete copy[f]; return copy; }) }; };
  const stressReal = (r) => costStressRead(r.points);
  out.push({ name: 'costStressRead: a point missing gross or cost leaves the series', base: points, fields: ['0.gross', '0.cost', '5.gross', '5.cost'], knock: pointKnock, drop: pointDrop, real: stressReal,
    variants: { zeroFill: (r) => costStressRead(r.points.map((p) => ({ ...p, ...('gross' in p ? { gross: Number(p.gross) || 0 } : {}), ...('cost' in p ? { cost: Number(p.cost) || 0 } : {}) }))) } });

  const series = gen.record({ values: gen.array(float(-3, 3), 3, 15) });
  out.push({ name: 'meanTStat: a missing value leaves the sample', base: series, fields: ['0', '2'], real: (r) => meanTStat(r.values),
    knock: (rec, field, value) => ({ values: rec.values.map((v, i) => (i === Number(field) ? value : v)) }),
    drop: (rec, field) => ({ values: rec.values.filter((_, i) => i !== Number(field)) }),
    variants: { zeroFill: (r) => meanTStat(r.values.map((v) => Number(v) || 0)) } });

  // The record's verdict and tone (pass-through raw fields spreadNet/rebalances/stocks/costPct are the caller's to print
  // and are left out of the comparison). With no spread there is no 앞섬/뒤처짐 claim; no "null번".
  const history = gen.map(gen.record({ spread: float(0.3, 3), dates: gen.int(12, 30), hit: float(40, 70), byDate: gen.array(float(0.4, 2.5), 12, 20) }), ({ spread, dates, hit, byDate }) => ({
    quantileSpreadNet: spread, dates, netHitRate: hit, byDate }));
  const validationReal = (r) => summarizeValidation([{ date: '2026-11-27', modelFingerprint: FINGERPRINT, n: 300, quantileSpreadNetByDate: r.byDate, ...presentOnly(r, ['quantileSpreadNet', 'dates', 'netHitRate']) }], null, null);
  const validationView = (v) => ({ tone: v.tone, wins: v.wins, distinguishable: v.distinguishable, verdict: v.verdict, tStat: v.tStat, series: v.series });
  out.push({ name: 'summarizeValidation: a missing spread or count makes no claim and prints no null', base: history, fields: ['quantileSpreadNet', 'dates', 'netHitRate'],
    real: validationReal, view: validationView,
    unknown: (v, field) => field !== 'quantileSpreadNet' || (v.tone === 'unknown' && !/앞섰|뒤처졌/.test(v.verdict)),
    variants: { zeroFill: zeroFill(validationReal, ['quantileSpreadNet', 'dates', 'netHitRate']) } });

  // Beat/miss counts only rows with both an actual and an estimate (P2133: missing EPS → $0.00 and a Miss).
  const surpriseRows = gen.map(gen.array(gen.record({ eps: float(-1, 4), est: float(0.1, 4) }), 2, 6), (rows) => ({ rows: rows.map((row, i) => ({ month: `2025-${String(1 + i * 2).padStart(2, '0')}`, ...row })) }));
  const histOf = (rows, cell = (v) => String(v)) => rows.filter((row) => 'eps' in row && 'est' in row).map((row) => `${row.month}:${cell(row.eps)}:${cell(row.est)}`).join(';');
  const rowKnock = (rec, field, value) => { const [i, f] = field.split('.'); const at = i === 'last' ? rec.rows.length - 1 : Number(i); return { rows: rec.rows.map((row, k) => (k === at ? { ...row, [f]: value } : row)) }; };
  const rowDrop = (rec, field) => { const [i, f] = field.split('.'); const at = i === 'last' ? rec.rows.length - 1 : Number(i); return { rows: rec.rows.map((row, k) => { if (k !== at) return row; const copy = { ...row }; delete copy[f]; return copy; }) }; };
  out.push({ name: 'buildSurpriseRead: a quarter missing EPS or estimate is not a beat or a miss', base: surpriseRows, fields: ['0.eps', '0.est', 'last.eps', 'last.est'],
    knock: rowKnock, drop: rowDrop, real: (r) => buildSurpriseRead({ hist: histOf(r.rows) }),
    variants: { zeroFill: (r) => buildSurpriseRead({ hist: histOf(r.rows, (v) => String(Number(v) || 0)) }) } });

  // Consensus: no price or no EPS on either side is no view (P2133); a missing revision count is "not collected".
  const consensus = gen.record({ price: float(20, 500), fwdEps: float(0.5, 20), trailingEps: float(0.5, 20), up4w: gen.int(0, 8), down4w: gen.int(0, 8), hi: float(5, 25), lo: float(0.5, 5) });
  const consensusReal = (r) => consensusView({ ...presentOnly({ _valuationPrice: r.price }, 'price' in r ? ['_valuationPrice'] : []), factorSessionDate: '2026-11-27' }, {
    asOf: '2026-11-28', fwd: { from: '2026-12', to: '2027-09', ...presentOnly({ ...r, eps: r.fwdEps }, ['up4w', 'down4w', 'hi', 'lo', ...('fwdEps' in r ? ['eps'] : [])]) },
    trailing: 'trailingEps' in r ? { eps: r.trailingEps } : {} }, { now: NOW });
  out.push({ name: 'consensusView: missing price or EPS is no view; missing counts stay unknown', base: consensus, fields: ['price', 'fwdEps', 'trailingEps', 'up4w', 'down4w', 'hi', 'lo'],
    real: consensusReal, unknown: (v, field) => !['price', 'fwdEps', 'trailingEps'].includes(field) || v === null,
    variants: { zeroFill: zeroFill(consensusReal, ['price', 'fwdEps', 'trailingEps', 'up4w', 'down4w', 'hi', 'lo']) } });
  const pvr = gen.record({ ret1m: float(-15, 15), up4w: gen.int(0, 6), down4w: gen.int(0, 6) });
  const pvrReal = (r) => priceVersusRevisions(presentOnly(r, ['ret1m']), { up4w: r.up4w, down4w: r.down4w });
  out.push({ name: 'priceVersusRevisions: a missing month return has no price direction', base: pvr, fields: ['ret1m'], real: pvrReal,
    unknown: (v) => v.month === null && v.priceDir === null, variants: { zeroFill: zeroFill(pvrReal, ['ret1m']) } });

  // One listing's revision: "Both counts absent is 'not collected', not 'no change'".
  const revision = gen.map(gen.record({ up: gen.int(0, 6), down: gen.int(0, 6), mask: gen.int(0, 3) }), ({ up, down, mask }) => ({ ...(mask & 1 ? { up4w: up } : {}), ...(mask & 2 ? { down4w: down } : {}) }));
  const revisionReal = (r) => memberRevision({ asOf: '2026-11-28', fwd: presentOnly(r, ['up4w', 'down4w']) }, NOW);
  out.push({ name: 'memberRevision: a blank count is not collected, not flat', base: revision, fields: ['up4w', 'down4w'], real: revisionReal,
    unknown: (v, field, rec) => (field === 'up4w' ? 'down4w' : 'up4w') in rec || v === null,
    variants: { noAbsentCheck: (r) => { const { up4w, down4w } = r; const net = (Number(up4w) || 0) - (Number(down4w) || 0); return Math.abs(net) >= 2 ? (net > 0 ? 'up' : 'down') : 'flat'; } } });

  // Setup checklist: "Each fact is null where the analysis has no value" — a missing ratio is unknown, never 충족.
  const analysis = gen.map(gen.record({ dryUp: float(0.4, 1.2), adr: float(-2, 8), rsFromHigh: float(-20, -0.5), rsAtHigh: gen.bool(), close: float(50, 200) }), ({ dryUp, adr, rsFromHigh, rsAtHigh, close }) => ({
    dryUp, adrFrom50: adr, rsFromHigh, rsAtHigh, close }));
  const checklistReal = (r) => {
    const pivot = r.close * 0.98;
    const a = { available: true, templateChecks: [['a', true], ['b', true], ['c', null]], ...presentOnly(r, ['dryUp', 'adrFrom50', 'rsFromHigh']), rsAtHigh: r.rsAtHigh, rsLeadsPrice: false,
      overextension: overextension(r.adrFrom50), pivot, vcp: { valid: true, contractions: [1, 2] }, bars: [{ close: r.close * 0.97 }, { close: r.close }], last: { close: r.close }, state: 'setup', asOf: '2026-11-27', brokeOut: false };
    return breakoutChecklist(a, {});
  };
  const checklistView = (v) => ({ items: v.items.map((item) => [item.id, item.met, item.value]), met: v.met, known: v.known, headline: v.headline });
  const itemOf = (v, id) => v.items.find(([itemId]) => itemId === id);
  out.push({ name: 'breakoutChecklist: a missing volume or RS ratio is unknown, never met', base: analysis, fields: ['dryUp', 'rsFromHigh', 'adrFrom50'], real: checklistReal, view: checklistView,
    unknown: (v, field) => (field === 'dryUp' ? itemOf(v, 'dryup')[1] === null : field === 'rsFromHigh' ? itemOf(v, 'rs')[1] === null : true),
    variants: { zeroFill: zeroFill(checklistReal, ['dryUp', 'rsFromHigh', 'adrFrom50']) } });

  // Growth trend: a missing piece falls back to the longer pair, exactly as when it is absent.
  const growth = gen.record({ quarter: float(-50, 200), trailing: float(-50, 200), fiscal: float(-50, 200) });
  const growthReal = (r) => growthTrend(r.quarter, r.trailing, r.fiscal);
  out.push({ name: 'growthTrend: a missing piece equals an absent one', base: growth, fields: ['quarter', 'trailing', 'fiscal'], real: growthReal,
    variants: { zeroFill: zeroFill(growthReal, ['quarter', 'trailing', 'fiscal']) } });

  // Cash conversion: a missing operating cash flow or income has no ratio (P915: missing = 0).
  const cash = gen.record({ netIncome: float(1, 100), operatingCashFlow: float(1, 100) });
  out.push({ name: 'cashRatioOf: a missing side has no ratio', base: cash, fields: ['netIncome', 'operatingCashFlow'], real: cashRatioOf, unknown: (v) => v === null,
    variants: { missingCashAsZero: (y) => (y.netIncome > 0 ? (Number(y.operatingCashFlow) || 0) / y.netIncome : null) } });

  return out;
}

export default async function run({ fail }) {
  counterexamples.length = 0;
  const results = [];

  // Readers: a missing or non-numeric input never reads as a number (P2141, P2155, P2133).
  verify(results, { name: 'readers never turn a missing input into a number', inputs: readerInputs, prop: readerProp, real: realReaders,
    variants: {
      numberOrZero: { ...realReaders, readNumber: (v) => Number(v) || 0 },
      nullOnlyGuard: { ...realReaders, readNumber: (v) => { if (v == null) return null; const n = +v; return n === n && Math.abs(n) !== Infinity ? n : null; } },
      surpriseMissingAsZero: { ...realReaders, 'surprisePct(x, 2)': (x) => Math.round(((Number(x) || 0) - 2) / 2 * 1000) / 10 },
      directionAtZeroBoundary: { ...realReaders, directionOf: (v) => (Number(v) >= 0 ? 'up' : 'down') }
    } });

  // Formatters: a missing input prints as missing, never as 0 and never as null/NaN text (P2764, P2133, P915).
  verify(results, { name: 'formatters never print a missing input as a number or as null/NaN', inputs: formatterInputs, prop: formatterProp, real: realFormatters,
    variants: {
      numberOrZero: { ...realFormatters, signedText: (v) => num.signedText(Number(v) || 0) },
      rawTemplate: { ...realFormatters, 'signedText(%)': (v) => `${v}%` },
      // P2141: a null/'' guard before Number() — " ", [], false read as 0 and true as 1.
      nullOnlyGuard: { ...realFormatters, signedText: (v) => num.signedText(v == null || v === '' ? NaN : Number(v)) },
      // No missing guard at all (eokText/usdPerShareText/levelText before the readNumber contract).
      eokUnguarded: { ...realFormatters, eokText: (v) => { const abs = Math.abs(v), whole = Math.round(abs); return `${whole === 0 ? '' : v > 0 ? '+' : '-'}${whole.toLocaleString('en-US')}억`; } }
    } });

  for (const spec of judges()) verifyJudge(results, spec);

  report(fail, results);
}
