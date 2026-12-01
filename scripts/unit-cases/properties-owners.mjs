// Differential properties for the class "the same metric judged by two owners" (P2780 overheat split across four rules,
// P2170 two values on one screen, P1509 one change two rules, P1691 one credit state judged on different lines, P625 two
// hard-coded copies). For each pair the shared inputs are generated across the whole range, crowding every threshold, and
// both owners must give the same state under an explicit vocabulary map. Each property is a function of the
// implementations; a broken variant reproducing the historical split must fail it. Pairs whose real code disagrees are
// recorded in `counterexamples` (the asserting domain stays clear of them) and re-checked at run time.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exhaust, forAll, gen, report } from '../lib/property.mjs';
import { RULES } from '../../src/domain/rules/thresholds.js';
import { thresholdDigits, finiteNumber, readNumber } from '../../src/domain/shared/number.js';
import { digitsApart } from '../../src/domain/shared/claim.js';
import { meanTStat } from '../../src/domain/screener/validation-summary.js';
import { creditState, creditCause, creditNeutralCause, creditReleaseText } from '../../src/domain/market/credit/credit-read.js';
import { vixBand } from '../../src/domain/market/sentiment/narrative.js';
import { renderHomeVix } from '../../src/ui/components/home-vix.js';
import { holdingBand, holdingTierText, sectorBand, HOLDING_LINE_PCT, SECTOR_LINE_PCT } from '../../src/domain/portfolio/concentration-bands.js';
import { concentrationPenaltyForWeight } from '../../src/domain/portfolio/concentration.js';
import { deriveExposurePanel } from '../../src/domain/portfolio/exposure-panel.js';
import { SINGLE_CURRENCY_MAX } from '../../src/domain/portfolio/checks.js';
import { overextension } from '../../src/domain/technical/overextension.js';
import { extensionBand, EXTENSION_BANDS, NEAR_LINE_ADR } from '../../src/domain/technical/bands.js';
import { extensionMultiple } from '../../src/domain/technical/definitions.js';
import { deriveScreenerSetupProfile } from '../../src/domain/screener/setup-profile.js';
import { TAYLOR_INFLATION_TARGET } from '../../src/domain/macro/macro-read.js';
import { KOREA_MOVE_MENTION_PCT, LARGE_MOVE_ATTRIBUTION_PCT } from '../../scripts/lib/market-analysis-validate.mjs';

export const counterexamples = [];

// ---- 1. a value printed beside a line: claim.js digitsApart against number.js thresholdDigits --------------------------------
const LINES = [0, 0.5, 0.6, 0.75, 1, 1.25, 1.5, 2, 2.5, 4.5, 18, 20, 25, 40, 45, 50, 60, 70, 350, 450];
const sideInput = gen.record({ line: gen.pick(LINES), offset: gen.pick([0, 1e-9, -1e-9, 0.004, -0.004, 0.04, -0.04, 0.049, -0.05, 0.051, 0.06, -0.06, 0.26, -0.24, 0.45, -0.45, 0.5, 0.51, -0.51, 0.7, 3.3]), digits: gen.int(0, 2) });
// Both owners pick the decimals that keep a value apart from the line a word places it against; they must pick the same
// number of decimals, so the claim composer and the thresholdText readers print one figure (P2791, P2170).
// Narrowed: thresholdDigits counts a value within 1e-9 (relative) of the line as on it (float noise), digitsApart compares
// exactly; that sliver is a stated tolerance of the one rule, not a split, and is skipped. A value exactly on the line is
// skipped too: digitsApart serves strict words only (market-read.js:53 strictLine), which a value on its line never takes
// (there it prints 4.5 as "5" where thresholdDigits prints "4.5").
const sideAgree = (apart, threshold) => ({ line, offset, digits }) => {
  const value = line + offset;
  if (Math.abs(value - line) <= 1e-9 * Math.max(1, Math.abs(line))) return true;
  const a = apart(value, line, digits), b = threshold(value, [line], digits, digits + 2);
  return a === b || `value ${value} at line ${line} from ${digits} digits: digitsApart ${a} (${value.toFixed(a)}), thresholdDigits ${b} (${value.toFixed(b)})`;
};
// The pre-fix digitsApart: it only stepped when rounding landed exactly on the line, so 0.55 under 0.6 printed "1".
const landingOnlyApart = (value, line, digits) => { let places = digits; while (places < digits + 2 && value !== line && Number(value.toFixed(places)) === line) places += 1; return places; };

// ---- 2. one name, one number reader ----------------------------------------------------------------------------------------
const NUMBERISH = [0, -0, 1.5, -2, NaN, Infinity, -Infinity, '12', ' 7 ', '', ' ', 'abc', '1e3', null, undefined, true, false, [], {}, [3], new Number(4)];
// Each reader name has one definition, in src/domain/shared/number.js: a local copy under a shared name (or the retired
// finiteOrNull, once both a numbers-only and a numeric-string reader) lets a caller move between two contracts unseen.
const READER_NAMES = ['finiteOrNull', 'finiteNumber', 'readNumber', 'isFiniteNumber'];
const READER_DEF = new RegExp(String.raw`(?:^|[^\w.$])(?:function\s+(${READER_NAMES.join('|')})\s*\(|(?:const|let|var)\s+(${READER_NAMES.join('|')})\s*=)`, 'gm');
const READER_OWNER = 'src/domain/shared/number.js';
function productSources() {
  const out = [];
  const collect = (dir) => { for (const name of readdirSync(dir)) { const path = join(dir, name); if (statSync(path).isDirectory()) collect(path); else if (path.endsWith('.js')) out.push({ file: relative(ROOT, path).replace(/\\/g, '/'), text: readFileSync(path, 'utf8') }); } };
  for (const dir of ['src', 'js']) collect(join(ROOT, dir));
  return out;
}
const oneReaderOwner = ({ file, text }) => {
  if (file === READER_OWNER) return true;
  const names = [...text.matchAll(READER_DEF)].map((m) => m[1] || m[2]);
  return !names.length || `${file} defines ${names.join(', ')} (import it from ${READER_OWNER})`;
};
// The pre-fix definitions: two finiteOrNull contracts and a readNumber copy named finiteNumber.
const PRE_FIX_SOURCES = [
  { file: 'src/ui/pages/themes/shared.js', text: "export const finiteOrNull =(value) => (typeof value === 'number' && Number.isFinite(value) ? value : null);" },
  { file: 'src/domain/screener/validation-summary.js', text: 'export const finiteOrNull = readNumber;' },
  { file: 'src/domain/market/signal/trading-score.js', text: 'function finiteNumber(value) {\n  return null;\n}' }
];
// The validation summary reads published backtest numbers with readNumber's contract: a numeric string is its number.
const readsLikeReadNumber = (stat) => (value) => {
  const got = stat([value, 1, 2, 4]), want = meanTStat([readNumber(value), 1, 2, 4]);
  return Object.is(got, want) || `${JSON.stringify(value)}: t ${got}, readNumber reading ${want}`;
};

// ---- 3. VIX band: the narrative band against the home card's colour ------------------------------------------------------------
const V = RULES.volatility;
const vixInput = gen.near([V.calmBelow, V.stressAt, V.highAt, 0.01, 60], { spread: 8 });
const COLOUR_OF_LABEL = { '고변동 구간': 'var(--color-text-error)', '변동성 경계 구간': 'var(--color-text-warning)', '통상 범위': 'var(--color-text-secondary)', '저변동 구간': 'var(--color-text-success)' };
function homeCard(value) {
  const element = () => ({ style: {}, textContent: '', title: '' });
  const nodes = { 'home-vix-value': element(), 'home-vix-status': element() };
  renderHomeVix({ documentRef: { getElementById: (id) => nodes[id] }, root: { _liveData: { '^VIX': { price: value } }, _aioHistory: [] } });
  return { colour: nodes['home-vix-value'].style.color, status: nodes['home-vix-status'].textContent };
}
// The home card's colour and status word are the narrative band for every positive level (P625, P1509: two copies of 18/25/32).
const vixAgree = (band, card) => (value) => {
  if (!(value > 0)) return true;
  const label = band(value).label;
  const { colour, status } = card(value);
  if (colour !== COLOUR_OF_LABEL[label]) return `VIX ${value}: band "${label}" but colour ${colour}`;
  return status.startsWith(label) || `VIX ${value}: band "${label}" but status "${status}"`;
};
// The legacy regime alert's own copy: 16 / 35 edges and strict comparisons.
const legacyBand = (value) => ({ label: value > 35 ? '고변동 구간' : value > 25 ? '변동성 경계 구간' : value > 16 ? '통상 범위' : '저변동 구간' });

// ---- 4. portfolio concentration ----------------------------------------------------------------------------------------------
const [TIER1, TIER2, TIER3] = RULES.portfolio.holdingPct;
const weightInput = gen.near([TIER1, TIER2, TIER3, 0, 100], { spread: 6 });
const TEXT_BAND = (text) => (text.includes(`${TIER3}%를 넘습니다 —`) ? 'attention' : text.includes('를 넘습니다(참고 구간)') ? 'info' : text.includes('이하입니다') ? 'ok' : `unread: ${text}`);
// The band word and the tier sentence of a holding share are one judgement.
const holdingAgree = (band, text) => (pct) => {
  if (!(pct >= 0)) return true;
  return band(pct) === TEXT_BAND(text(pct)) || `${pct}%: band ${band(pct)}, sentence "${text(pct)}"`;
};
const PENALTY_BAND = (points) => (points >= 18 ? 'attention' : points > 0 ? 'info' : 'ok');
// The heat-score penalty tier and the band agree for every share, exactly on a tier line included (both read "over").
const penaltyAgree = (band, penalty) => (pct) => {
  if (!(pct >= 0)) return true;
  return band(pct) === PENALTY_BAND(penalty(pct)) || `${pct}%: band ${band(pct)}, penalty ${penalty(pct)}`;
};
// The pre-fix ladder: a tier counted from `weight >= line`, so 25% took the top penalty while the band said 참고.
const inclusivePenalty = (weight) => [5, 10, 18][[TIER1, TIER2, TIER3].filter((line) => weight >= line).length - 1] || 0;
const TIER_LINES = [0, TIER1, TIER2, TIER3, 100].flatMap((line) => [line - 1e-9, line, line + 1e-9]).filter((pct) => pct >= 0);
const inclusiveBand = (pct) => (pct >= TIER3 ? 'attention' : pct >= TIER1 ? 'info' : 'ok'); // an inclusive reading of the lines
// The exposure panel warns on a sector exactly when the sector band says 'over', and the share it prints is over the line
// it names (thresholdText, as the 점검 card prints it: 40.3% is "40.3%", never "40%" beside ">40%").
const sectorInput = gen.near([RULES.portfolio.sectorNear, RULES.portfolio.sectorOver, 50], { spread: 10 });
const exposureAgree = (panel) => (pct) => {
  if (!(pct > 0 && pct < 100)) return true;
  const rest = (100 - pct) / 2;
  const rows = [{ sym: 'AAA', value: pct, stock: { sector: 'Technology' } }, { sym: 'BBB', value: rest, stock: { sector: 'Energy' } }, { sym: 'CCC', value: rest, stock: { sector: 'Utilities' } }];
  const model = panel({ rows, total: 100, posSum: 100 });
  const lead = Math.max(pct, rest);
  const warned = model.warnings.some((line) => line.includes('섹터'));
  if (warned !== (sectorBand(lead) === 'over')) return `lead ${lead}%: band ${sectorBand(lead)}, warned ${warned}`;
  const printed = Number((model.warnings.find((line) => line.includes('섹터')) || '').match(/(\d+(?:\.\d+)?)% 집중/)?.[1]);
  // Narrowed to what thresholdText's widest print (two decimals) can show: a lead within 0.005 of the line prints on it.
  if (warned && lead >= SECTOR_LINE_PCT + 0.005 && !(printed > SECTOR_LINE_PCT)) return `lead ${lead}% prints ${printed}%`;
  return true;
};
const strictlyOverOnly = ({ rows, total }) => { const lead = Math.max(...rows.map((r) => r.value / total * 100)); return { warnings: lead >= 50 ? [`섹터 ${Math.round(lead)}% 집중`] : [] }; }; // an old 50% line

// ---- 5. credit: one state, its cause, its 중립 misses and its release ----------------------------------------------------------
const C = RULES.credit;
const creditInput = gen.record({
  hyBp: gen.oneOf(gen.near([C.tightBelowBp, C.stressAtBp], { spread: 60 }), gen.constant(null)),
  hy5: gen.oneOf(gen.near([C.calm5dBp, C.widenWatch5dBp, C.widen5dBp, 0], { spread: 12 }), gen.constant(null)),
  hy20: gen.oneOf(gen.near([C.widen20dBp, 0], { spread: 30 }), gen.constant(null)),
  hy20Stress: gen.bool(), lowerRated: gen.bool()
});
// 부담 exactly when creditCause names a primary leg (hy20Stress ⇔ hy20Record.stress); 양호 exactly when the 중립 misses are
// empty, a missing 5-session change included (it is a named miss). Without the 20-session latch, the release text names
// a leg exactly when the state is 부담. (P1691, C01/C02/D01)
const creditAgree = (state) => ({ hyBp, hy5, hy20, hy20Stress, lowerRated }) => {
  const s = state({ hyBp, hy5, hy20, hy20Stress, lowerRated });
  if (hyBp == null) return s === 'unknown' || `no level but ${s}`;
  const cause = creditCause({ hyBp, hy5, hy20Record: hy20Stress ? { stress: true } : null });
  if ((s === 'burden') !== (cause.primary != null)) return `state ${s}, cause ${cause.primary}`;
  if (s !== 'burden') {
    const misses = creditNeutralCause({ hyBp, hy5, hy20, lowerRated });
    if ((s === 'favorable') !== (misses.length === 0)) return `state ${s}, misses ${JSON.stringify(misses)}`;
  }
  if (!hy20Stress && hy5 != null) {
    const allMet = creditReleaseText({ hyBp, hy5, hy20, latched: false }).startsWith('해제 조건은 모두 충족');
    if ((s === 'burden') === allMet) return `state ${s}, release "${creditReleaseText({ hyBp, hy5, hy20, latched: false })}"`;
  }
  return true;
};
// P1691: "calm" re-derived from the level alone.
const levelOnlyCredit = ({ hyBp }) => (hyBp == null ? 'unknown' : hyBp >= C.stressAtBp ? 'burden' : hyBp < C.tightBelowBp ? 'favorable' : 'neutral');

// ---- 6. overextension: the one rule against its band reader and the screener profile ------------------------------------------
const E = RULES.technical.extension;
const extInput = gen.record({ pct: gen.near([0, -5, 5, 10, 20, 30], { spread: 25 }), adr: gen.pick([0.8, 1.5, 2, 3, 4.5, 7]) });
// The band of the one rule (overextension) is the band extensionBand prints, and the screener profile's extension state,
// for every 50-day distance with a positive ADR (P2780), a negative multiple (close under the 50-day line, 'below') included.
const extensionAgree = (profileState) => ({ pct, adr }) => {
  const multiple = extensionMultiple(pct, adr);
  if (multiple == null) return true;
  const one = overextension(multiple)?.state;
  if (extensionBand(multiple) !== one) return `multiple ${multiple}: band ${extensionBand(multiple)} vs rule ${one}`;
  const profile = profileState(pct, adr);
  return profile === one || `pct ${pct}, adr ${adr} (multiple ${multiple}): profile ${profile} vs rule ${one}`;
};
const realProfileState = (pct, adr) => deriveScreenerSetupProfile({ pctSma50: pct, adrPct: adr }).extension.state;
const oldProfileState = (pct, adr) => { const m = extensionMultiple(pct, adr); return m >= 7 ? 'stretched' : m >= 5 ? 'extended' : m <= 2 ? 'near-base' : 'normal'; }; // a private 5× line

// ---- 7. RULES literals ---------------------------------------------------------------------------------------------------------
// Numeric literals in comparisons under src/domain that equal a RULES value of the same subject without reading RULES.
// Read-only; listed under PROPERTY_DEBUG and in the report. Only the sure cases are asserted below.
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export function shadowLiterals() {
  const leaves = [];
  const walk = (node, path) => { for (const [key, value] of Object.entries(node)) { if (typeof value === 'number') leaves.push([`${path}${key}`, value]); else if (Array.isArray(value)) value.forEach((item, i) => typeof item === 'number' && leaves.push([`${path}${key}[${i}]`, item])); else if (value && typeof value === 'object') walk(value, `${path}${key}.`); } };
  walk(RULES, '');
  const SUBJECT = { volatility: /vix/i, credit: /\bhy|oas|ccc/i, technical: /rsi|extension|adr|sma200|stretch/i, breadth: /breadth|advance/i, fearGreed: /fear|greed|\bfg\b/i, growth: /sahm|payroll|claims/i, rates: /tnx|us10y/i, portfolio: /weight|sector|holding|currency/i, inflation: /cpi|pce|inflation|target/i };
  const files = [];
  const collect = (dir) => { for (const name of readdirSync(dir)) { const path = join(dir, name); if (statSync(path).isDirectory()) collect(path); else if (path.endsWith('.js')) files.push(path); } };
  collect(join(ROOT, 'src/domain'));
  const found = [];
  for (const file of files) {
    if (/thresholds\.js$|[\\/](?:research|knowledge|content)[\\/]/.test(file)) continue;
    readFileSync(file, 'utf8').split('\n').forEach((line, index) => {
      if (/^\s*(?:\/\/|\*)/.test(line) || /RULES\./.test(line)) return;
      for (const match of line.matchAll(/(?:>=|<=|(?<![=>-])>(?!=)|(?<![<=])<(?!=))\s*(-?\d+(?:\.\d+)?)(?![\d.\w])/g)) {
        const value = Number(match[1]);
        if ([0, 1, 2, 3, 4, 5, 10, 100].includes(Math.abs(value))) continue;
        const keys = leaves.filter(([key, leaf]) => leaf === value && SUBJECT[key.split('.')[0]]?.test(line)).map(([key]) => key);
        if (keys.length) found.push({ at: `${relative(ROOT, file).replace(/\\/g, '/')}:${index + 1}`, literal: match[0].trim(), shadows: keys });
      }
    });
  }
  return found;
}

export default async function run({ fail }) {
  const results = [];
  const mustFail = (name, message) => { if (!message) fail(`variant ${name} not caught`); else if (process.env.PROPERTY_DEBUG) console.log(`caught ${name}: ${message.slice(0, 220)}`); };

  results.push(forAll('digitsApart and thresholdDigits print one figure', sideInput, sideAgree(digitsApart, thresholdDigits), { runs: 2000 }));
  mustFail('landing-only digitsApart', forAll('side (landing only)', sideInput, sideAgree(landingOnlyApart, thresholdDigits), { runs: 2000 }));

  results.push(exhaust('each number reader has one owner', productSources(), oneReaderOwner));
  for (const source of PRE_FIX_SOURCES) mustFail(`local reader in ${source.file}`, exhaust('reader owner (pre-fix)', [source], oneReaderOwner));
  results.push(exhaust('validation summary reads numbers with readNumber', NUMBERISH, readsLikeReadNumber(meanTStat)));
  mustFail('numbers-only reader in the validation summary', exhaust('validation reader (finiteNumber)', NUMBERISH, readsLikeReadNumber((values) => meanTStat(values.map(finiteNumber)))));

  results.push(forAll('VIX band and home card agree', vixInput, vixAgree(vixBand, homeCard), { runs: 600 }));
  mustFail('legacy 16/35 VIX copy', forAll('VIX (legacy)', vixInput, vixAgree(legacyBand, homeCard), { runs: 600 }));

  results.push(forAll('holding band and tier sentence agree', weightInput, holdingAgree(holdingBand, holdingTierText), { runs: 1500 }));
  mustFail('inclusive holding band', forAll('holding (inclusive)', weightInput, holdingAgree(inclusiveBand, holdingTierText), { runs: 1500 }));
  results.push(forAll('penalty tier and band agree', weightInput, penaltyAgree(holdingBand, concentrationPenaltyForWeight), { runs: 1500 }));
  results.push(exhaust('penalty tier and band agree on the lines', TIER_LINES, penaltyAgree(holdingBand, concentrationPenaltyForWeight)));
  mustFail('penalty on a private ladder', forAll('penalty (private)', weightInput, penaltyAgree(holdingBand, (w) => (w > 30 ? 18 : w > 12 ? 5 : 0)), { runs: 1500 }));
  mustFail('inclusive penalty ladder (>= line)', exhaust('penalty (inclusive)', TIER_LINES, penaltyAgree(holdingBand, inclusivePenalty)));
  results.push(forAll('exposure warning follows the sector band', sectorInput, exposureAgree(deriveExposurePanel), { runs: 800 }));
  mustFail('exposure on a 50% line', forAll('exposure (50%)', sectorInput, exposureAgree(strictlyOverOnly), { runs: 800 }));

  results.push(forAll('credit state, cause, misses and release agree', creditInput, creditAgree(creditState), { runs: 3000 }));
  mustFail('level-only credit', forAll('credit (level only)', creditInput, creditAgree(levelOnlyCredit), { runs: 3000 }));

  results.push(forAll('overextension has one band', extInput, extensionAgree(realProfileState), { runs: 1200 }));
  mustFail('private extension ladder', forAll('extension (private)', extInput, extensionAgree(oldProfileState), { runs: 1200 }));

  // RULES literals that are sure to be the same threshold: exported constants and one behavioural edge.
  const pins = [
    ['TAYLOR_INFLATION_TARGET (macro-read.js:75, a literal 2)', TAYLOR_INFLATION_TARGET, RULES.inflation.targetPct],
    ['HOLDING_LINE_PCT', HOLDING_LINE_PCT, RULES.portfolio.holdingPct[2]], ['SECTOR_LINE_PCT', SECTOR_LINE_PCT, RULES.portfolio.sectorOver],
    ['SINGLE_CURRENCY_MAX', SINGLE_CURRENCY_MAX, RULES.portfolio.currencyMax], ['NEAR_LINE_ADR', NEAR_LINE_ADR, RULES.technical.nearLineAdr],
    ['EXTENSION_BANDS', EXTENSION_BANDS, RULES.technical.extension], ['KOREA_MOVE_MENTION_PCT', KOREA_MOVE_MENTION_PCT, RULES.largeMove.attributionKospiPct],
    ['LARGE_MOVE_ATTRIBUTION_PCT', LARGE_MOVE_ATTRIBUTION_PCT, RULES.largeMove.attributionUsPct]
  ];
  for (const [name, actual, rule] of pins) if (actual !== rule) results.push(`${name} is ${JSON.stringify(actual)}, RULES says ${JSON.stringify(rule)}`);
  // setup-profile.js:54 `pctSma200 >= 70` is the follow-through climax line (RULES.technical.followThrough.climaxStretch200Pct).
  const climax = RULES.technical.followThrough.climaxStretch200Pct;
  results.push(exhaust('setup climax edge is the follow-through line', [climax - 0.01, climax, climax + 0.01], (pct) => {
    const stretched = deriveScreenerSetupProfile({ pctSma200: pct }).stretch200;
    return stretched === (pct >= climax) || `pctSma200 ${pct}: stretch200 ${stretched}, follow-through line ${climax}`;
  }));
  if (overextension(E.indexHot, { subject: 'index' })?.hot !== true || overextension(E.extended)?.hot !== true) results.push('overextension hot lines moved off RULES.technical.extension');

  // The three fixed cases, asserted on their original inputs.
  if (/(^|[^\d.])40% 집중/.test(deriveExposurePanel({ rows: [{ sym: 'A', value: 40.3, stock: { sector: 'Technology' } }, { sym: 'B', value: 59.7, stock: null }], total: 100, posSum: 100 }).warnings.join(' '))) results.push('exposure warning prints 40.3% as "40%" beside ">40%"');
  if (creditState({ hyBp: 300, hy5: null }) === 'neutral' && creditNeutralCause({ hyBp: 300, hy5: null }).length === 0) results.push('credit 중립 with a missing 5-session change names no miss');
  if (realProfileState(-10, 3) !== 'below') results.push(`setup profile reads a close 10% under the 50-day line as ${realProfileState(-10, 3)}, not below`);
  if (process.env.PROPERTY_DEBUG) for (const row of shadowLiterals()) console.log(`shadow ${row.at} ${row.literal} ~ ${row.shadows.join(',')}`);

  report(fail, results);
}
