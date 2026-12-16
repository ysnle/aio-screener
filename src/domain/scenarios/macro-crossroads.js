// The forward view as a general engine, not a set of named examples.
//   signals  — every macro/market observation the branches can test, computed once from published artifacts
//   BRANCHES — a registry of macro paths; each is data: rule conditions, a cause→effect chain, exposure tags it
//              strengthens/weakens (themes inherit these through src/domain/scenarios/exposures.js), release
//              triggers that can be scored automatically when the data lands, a market-pricing line, and the
//              reader's four choices with their opportunity cost and the relatively favoured one.
// Likelihood has three evidence lines only (AGENTS 2026-10-13): met-condition count, the direction market prices
// lean, and past frequency (long history from scenario-outcomes.json when published, else AIO's own closes) with its
// sample size. Never a probability percentage, a price, a size, a date to act or a named stock.
import { CHOICE_WORDS } from '../content/choice-words.js';
import { withSubjectParticle } from '../content/korean-particle.js';
import { dollarRiseBurden } from '../briefing/market-read.js';
import { buildCloseSeries, sessionPointBack } from '../market/session/close-series.js';
import { releaseAtMs, eventWhen } from '../briefing/schedule.js';
import { seriesOf, yoySeries, annualised3m, realYoyLatest, policyLean } from '../macro/macro-read.js';
import { RULES } from '../rules/thresholds.js';
import { changeBand, bandDirection, changeOverDays, inflationDirection, oilDivergence, sentimentRank, MACRO_SIGNAL_RULES, OIL_PATH_WORDS } from '../macro/macro-signals.js';
import { BRANCH_ANALOGS, analogOutcome, frequencyText, BASE_RATE_SE, pastEvidence } from './analogs.js';
import { EXPOSURE_TAGS } from './exposures.js';
import { currentScenarioOutcomes } from './outcome-fingerprints.js';
import { signedText, finiteNumber as finite, pctChange } from '../shared/number.js';
import { crossAssetVerdicts } from '../macro/cross-asset-relations.js';
import { isoDay } from '../shared/session-date.js';
import { shortDate as md } from '../content/date-labels.js';
import { fitsHead } from '../content/head-sentence.js';

export const MACRO_CROSSROADS_VERSION = 'macro-crossroads.v2';

const G = RULES.growth;
const JOB = RULES.payrollPrintK; // one month's print lines, shared with the release bands (macro/release-zones.js)
const L = RULES.leadership;
const last = (series) => series.length ? series[series.length - 1] : null;
// "20거래일" counts open sessions like 시장 상태 and 매크로 (sessionPointBack), not array slots — a gap
// in the record made WTI read -7.2% here and -11.4% there on the same day.
const changeOver = (series, n) => { const back = sessionPointBack(series, n); return back ? series[series.length - 1].value - back.value : null; };
const pctOver = (series, n) => { const back = sessionPointBack(series, n); return back?.value ? pctChange(series[series.length - 1].value, back.value) : null; };
// A − B over 20 sessions on date-paired closes ({ date, a, b }); the pair must end on `endDate`, else held with both dates.
function pairedGap(pairs, endDate, kind) {
  const end = last(pairs);
  if (!end || !endDate) return { value: null, held: null };
  if (end.date !== endDate) return { value: null, held: { date: end.date, basis: endDate } };
  const back = sessionPointBack(pairs, 20);
  if (!back || (kind === 'pct' && !(back.a && back.b))) return { value: null, held: null };
  const value = kind === 'pct' ? (end.a / back.a - end.b / back.b) * 100 : (end.a - back.a) - (end.b - back.b);
  return { value, held: null };
}
const fmt = (value, digits = 1) => value == null ? '—' : value.toFixed(digits);
const signed = (value, digits = 1, unit = '') => signedText(value, digits, unit);
// A change in a yield or a yield spread is written in bp everywhere (briefing already did: 10년물 +28bp).
const bpChange = (value) => value == null ? '—' : signed(value * 100, 0, 'bp');
// Event dates use one time base, the schedule's KST clock (FOMC 10/28 14:00 ET is 10/29 03:00 KST);
// an id without a known release time keeps its calendar date.
export function eventWhenText(event) {
  if (!event?.date) return '';
  return eventWhen({ atMs: releaseAtMs(event.id, event.date) })?.label || md(event.date);
}
const has = (value) => value != null;
const all = (...values) => values.every(has);

export const CHOICES = Object.freeze({
  wait: '관망 (현금, 단기채)',
  stage: '분할 접근',
  hold: '보유 유지',
  defend: '방어 전환'
});

// Which present structure (src/domain/market/regime/regime-scenarios.js) a branch tends to push the market toward — the bridge
// from "지금 구조" to "향후 시나리오".
// One count word list for 매크로 and 홈 ("두 시나리오" was hard-coded beside "시나리오가 셋").
export const COUNT_WORDS = Object.freeze(['', '하나', '둘', '셋', '넷', '다섯', '여섯', '일곱', '여덟']);

// FRED dates a target-range change by its effective day, the session after the FOMC decision
// ('연준 9/17 인상' for the 9/16 decision); the reading names the decision day.
export function fomcDecisionDate(effectiveDate) {
  const at = Date.parse(`${String(effectiveDate || '').slice(0, 10)}T00:00:00Z`);
  return Number.isFinite(at) ? new Date(at - 86400000).toISOString().slice(0, 10) : effectiveDate || null;
}
export const EVENT_NAMES = Object.freeze({ 'us-ppi': '생산자물가(PPI)', 'us-cpi': 'CPI (소비자물가)', 'us-nfp': '고용보고서', 'us-pce': 'PCE (연준 기준 물가)', 'us-fed-rate': 'FOMC 회의', 'us-retail': '소매판매', 'us-ism-mfg': 'ISM 제조업' });

/** Upcoming official releases: the published schedule first, the curated calendar for the rest. */
export function upcomingMacroEvents({ releases = {}, schedules = {}, nowMs = Date.now(), horizonDays = 45 } = {}) {
  const today = new Date(nowMs).toISOString().slice(0, 10);
  const horizon = new Date(nowMs + horizonDays * 86400000).toISOString().slice(0, 10);
  const alias = { 'us-fomc': 'us-fed-rate' }; // the official FOMC page and the policy-rate release share one date set
  // Codex audit F07: a release later today is still next; one whose release time has passed is not.
  const notYet = (id, date) => { const at = releaseAtMs(id, date); return Number.isFinite(at) ? at > nowMs : date >= today; };
  const out = new Map();
  for (const [rawId, dates] of Object.entries(schedules || {})) {
    const id = alias[rawId] || rawId;
    if (out.has(id)) continue;
    const next = (Array.isArray(dates) ? dates : []).filter((date) => isoDay(date) && notYet(id, date)).sort()[0];
    if (next) out.set(id, next);
  }
  for (const [id, row] of Object.entries(releases || {})) {
    const date = String(row?.nextRelease || '').slice(0, 10);
    if (!out.has(id) && isoDay(date) && notYet(id, date)) out.set(id, date);
  }
  return [...out].filter(([id, date]) => EVENT_NAMES[id] && date <= horizon).map(([id, date]) => ({ id, name: EVENT_NAMES[id], date })).sort((a, b) => a.date.localeCompare(b.date));
}

/** The latest published value of each scorable release (what the producer compares against the branch triggers). */
export function releaseActuals(macroHistory) {
  const mom = (field) => { const s = seriesOf(macroHistory, field); return s.length > 1 && s[s.length - 2].value ? { date: last(s).date, value: pctChange(last(s).value, s[s.length - 2].value) } : null; };
  const out = {};
  const core = mom('coreCpiIndex'), head = mom('cpiIndex');
  if (core) { const headMoM = head?.date === core.date ? head.value : null; out['us-cpi'] = { period: core.date, coreMoM: core.value, headMoM, missing: headMoM == null ? ['cpiIndex'] : [] }; }
  const payrolls = seriesOf(macroHistory, 'payrolls'), unemployment = seriesOf(macroHistory, 'unemployment'), wages = mom('hourlyEarnings');
  if (payrolls.length > 1) {
    const u = unemployment.length > 1 && last(unemployment).date === last(payrolls).date ? last(unemployment).value - unemployment[unemployment.length - 2].value : null;
    const wageMoM = wages?.date === last(payrolls).date ? wages.value : null;
    out['us-nfp'] = { period: last(payrolls).date, payroll: last(payrolls).value - payrolls[payrolls.length - 2].value, unempDelta: u, wageMoM,
      // A part of the same report not yet in the history keeps the release pending (scored when it arrives).
      missing: [u == null ? 'unemployment' : null, wageMoM == null ? 'hourlyEarnings' : null].filter(Boolean) };
  }
  const pce = mom('corePceIndex');
  if (pce) out['us-pce'] = { period: pce.date, coreMoM: pce.value };
  const retail = seriesOf(macroHistory, 'retailSales');
  if (retail.length > 2) { const m = (i) => pctChange(retail[i].value, retail[i - 1].value); out['us-retail'] = { period: last(retail).date, mom: m(retail.length - 1), prevMom: m(retail.length - 2) }; }
  const fed = seriesOf(macroHistory, 'fedTargetUpper');
  // The target range is a daily series: the "release" is the last change, dated by the day it took effect.
  if (fed.length > 1) { let i = fed.length - 1; while (i > 0 && fed[i - 1].value === fed[i].value) i -= 1; if (i > 0) out['us-fed-rate'] = { period: fed[i].date, upperDelta: fed[i].value - fed[i - 1].value }; }
  return out;
}

// Wording audit: payrolls arrive in thousands and read in 만 명 (51 -> +5.1만 명), like briefing/schedule.js.
const manPeople = (thousands, sign = false) => { if (!has(thousands)) return '—'; const v = Number((Math.abs(thousands) / 10).toFixed(1)); return thousands === 0 ? '0명' : `${thousands < 0 ? '-' : sign ? '+' : ''}${v.toLocaleString('en-US')}만 명`; };
const ACTUAL_TEXT = {
  'us-cpi': (a) => `근원 CPI 전월 대비 ${signed(a.coreMoM, 2, '%')}${a.headMoM != null ? `, 전체 CPI ${signed(a.headMoM, 2, '%')}` : ''}`,
  'us-nfp': (a) => `일자리 ${manPeople(a.payroll, true)}${a.unempDelta != null ? `, 실업률 ${signed(a.unempDelta, 1, '%p')}` : ''}${a.wageMoM != null ? `, 시간당 임금 ${signed(a.wageMoM, 2, '%')}` : ''}`,
  'us-pce': (a) => `근원 PCE 전월 대비 ${signed(a.coreMoM, 2, '%')}`,
  'us-retail': (a) => `소매판매 전월 대비 ${signed(a.mom, 1, '%')} (직전 달 ${signed(a.prevMom, 1, '%')})`,
  'us-fed-rate': (a) => `연준 상단 금리 ${bpChange(a.upperDelta)}`
};
export const actualText = (id, actual) => (ACTUAL_TEXT[id] && actual ? ACTUAL_TEXT[id](actual) : '');

export function buildScenarioSignals({ read = null, macroHistory = null, history = [] } = {}) {
  const axis = (id) => read?.axes?.find((row) => row.id === id) || null;
  const growth = axis('growth')?.detail || {}, inflation = axis('inflation')?.detail || {}, policy = axis('policy')?.detail || {};
  const close = (field) => buildCloseSeries(history, field);
  const wti = close('wti'), tnx = close('tnx'), spx = close('spx'), dxy = close('dxy'), krw = close('usdkrw'), vix = close('vix'), vix3m = close('vix3m'), soxx = close('soxx');
  const mh = (field) => seriesOf(macroHistory, field);
  const ccc = mh('cccOas'), b = mh('bOas');
  const bByDate = new Map(b.map((row) => [row.date, row.value]));
  const gap = ccc.filter((row) => bByDate.has(row.date)).map((row) => ({ date: row.date, value: (row.value - bByDate.get(row.date)) * 100 }));
  const nfci = mh('financialConditions');
  const hy = mh('hyOas');
  const pricing = finite(policy.pricing);
  const vixLast = last(vix), vix3mLast = last(vix3m);
  const oil20 = pctOver(wti, 20);
  const oilVsYear = wti.length >= 120 ? pctChange(last(wti).value, wti.slice(-250).reduce((sum, p) => sum + p.value, 0) / Math.min(250, wti.length)) : null;
  const hy20 = changeOver(hy, 20);
  // 10y − 2y paired by date (bear steepening); SOXX against the S&P 500 is
  // the AI-leadership measure (it was the Nasdaq-100, with SMH beside it).
  const d2ByDate = new Map(mh('dgs2').map((row) => [row.date, row.value]));
  const curve2s10s = mh('dgs10').filter((row) => d2ByDate.has(row.date)).map((row) => ({ date: row.date, value: row.value - d2ByDate.get(row.date) }));
  const spx20 = pctOver(spx, 20);
  // Brent beside WTI (buildMacroRead().oil → brentWtiCheck): an abnormal same-day gap is never compared.
  const oilCheck = read?.oil && !read.oil.abnormal ? read.oil : null;
  // One Brent/WTI rule for every oil read — a held pair makes every WTI-based condition 확인 불가.
  const oilDiv = read?.oil ? oilDivergence(read.oil, { wti20: finite(read.oil.wti20) ?? oil20 }) : { held: false, kind: null, text: null };
  const bothOil = (test) => { const b20 = finite(oilCheck?.brent20); if (!has(oil20) || b20 == null) return null; const a = test(oil20); return a === test(b20) ? a : null; };
  const oilYear = last(wti) ? wti.filter((row) => Date.parse(row.date) >= Date.parse(last(wti).date) - 365 * 86400000).map((row) => row.value) : [];
  const wtiPosition = oilYear.length > 20 ? (last(wti).value - Math.min(...oilYear)) / ((Math.max(...oilYear) - Math.min(...oilYear)) || 1) : null;
  // A "rose / widened" condition counts only past 0.5 sd of that series' own n-period changes.
  const spxByDate = new Map(spx.map((row) => [row.date, row.value]));
  const soxxRatio = soxx.filter((row) => spxByDate.get(row.date)).map((row) => ({ date: row.date, value: row.value / spxByDate.get(row.date) }));
  // A difference of two moves is read on one set of dates ending at the S&P 500's (or 10y's) last close — a side a session
  // behind is withheld, not compared against the other side's newer close.
  const soxxRel = pairedGap(soxx.filter((row) => spxByDate.get(row.date)).map((row) => ({ date: row.date, a: row.value, b: spxByDate.get(row.date) })), last(spx)?.date, 'pct');
  const beByDate = new Map(mh('breakeven10').map((row) => [row.date, row.value]));
  const tnxOverBreakeven = pairedGap(tnx.filter((row) => beByDate.has(row.date)).map((row) => ({ date: row.date, a: row.value, b: beByDate.get(row.date) })), last(tnx)?.date, 'level');
  const bands = {
    breakeven20: changeBand(mh('breakeven10'), 20)?.band, termPremium20: changeBand(mh('termPremium10'), 20)?.band,
    curve20: changeBand(mh('t10y3m'), 20)?.band, curve2s10s20: changeBand(curve2s10s, 20)?.band, realYield20: changeBand(mh('realYield10'), 20)?.band,
    hy20: changeBand(hy, 20, { scale: 100 })?.band, cccGap20: changeBand(gap, 20)?.band, tnx20: changeBand(tnx, 20)?.band,
    nfci4: changeBand(nfci, 4, { window: 52 })?.band, soxxRel20: changeBand(soxxRatio, 20, { kind: 'pct' })?.band
  };
  // The shared PCE·CPI direction from the 매크로 inflation axis (same flag as the quadrant).
  const inflationDir = inflation.direction || null;
  // The core CPI pace pairs with the year-over-year rate of its own month; a missing year-ago row leaves the pair empty.
  const coreCpiPaceRow = annualised3m(mh('coreCpiIndex'));
  const coreCpiYoyRow = coreCpiPaceRow ? yoySeries(mh('coreCpiIndex')).find((row) => row.date === coreCpiPaceRow.date) : null;
  return {
    sahm: finite(growth.sahm?.value), payroll3: finite(growth.payroll?.avg3), payrollPrior3: finite(growth.payroll?.prior3), claimsUp: finite(growth.claims?.aboveLow),
    coreYoy: finite(inflation.yoy), corePace: finite(inflation.pace?.value), accelerating: inflation.accelerating ?? null, inflationDir,
    coreCpiPace: finite(coreCpiPaceRow?.value), coreCpiYoy: coreCpiYoyRow ? finite(coreCpiYoyRow.value) : null,
    wageYoy: finite(last(yoySeries(mh('hourlyEarnings')))?.value), retailYoy: finite(last(yoySeries(mh('retailSales')))?.value), retailRealYoy: finite(realYoyLatest(mh('retailSales'), mh('cpiIndex'))?.value),
    sentiment: finite(last(mh('consumerSentiment'))?.value), sentimentRank: sentimentRank(mh('consumerSentiment')),
    breakeven20: changeOver(mh('breakeven10'), 20), termPremium: mh('termPremium10'), termPremium20: changeOver(mh('termPremium10'), 20),
    curve20: changeOver(mh('t10y3m'), 20), curve2s10s20: changeOver(curve2s10s, 20), realYield20: changeOver(mh('realYield10'), 20), hy20: hy20 == null ? null : hy20 * 100,
    cccGap20: changeOver(gap, 20), nfci: finite(last(nfci)?.value), hyBp: finite(last(hy)?.value) == null ? null : last(hy).value * 100, nfci4: changeOverDays(nfci, MACRO_SIGNAL_RULES.nfciWindowDays)?.value ?? null, bands,
    // A rate kept from a failed refresh (stale) is not the cost of cash now: the cash leg says it has no figure.
    cash: macroHistory?.series?.sofr?.stale === true ? null : last(mh('sofr')), oil20, oilVsYear, brent20: finite(oilCheck?.brent20), brentBasis: oilCheck?.basis || null, oilHeld: oilDiv.held, oilHeldKind: oilDiv.kind, oilHeldText: oilDiv.text, wtiPosition,
    // A held pair still answers a test both 20-session moves pass — only a split answer is 확인 불가.
    oilSurging: oilDiv.held ? (bothOil((v) => v >= RULES.oil.rise20dPct) === true ? true : null) : oil20 == null ? null : oil20 >= RULES.oil.rise20dPct || (oilVsYear != null && oilVsYear >= RULES.oil.aboveYearAvgPct),
    tnx: last(tnx), tnx20: changeOver(tnx, 20), spx5: pctOver(spx, 5), spx20, soxxRel20: soxxRel.value, soxxRelHeld: soxxRel.held, tnxOverBreakeven20: tnxOverBreakeven.value, dxy20: pctOver(dxy, 20), dxy1: pctOver(dxy, 1), dxyDate: last(dxy)?.date || null, krw20: pctOver(krw, 20),
    vix: vixLast?.value ?? null, vixRatio: vixLast && vix3mLast && vixLast.date === vix3mLast.date && vix3mLast.value ? vixLast.value / vix3mLast.value : null,
    pricing, mid: finite(policy.mid), lean: policyLean(pricing),
    credit: axis('credit')?.state || 'unknown', growthState: axis('growth')?.state || 'unknown',
    // The policy path — last target change and the 3-month bill (10y − (10y-3m)) against the range.
    policy: (() => {
      const fed = mh('fedTargetUpper'), d10 = mh('dgs10'), c = mh('t10y3m');
      if (fed.length < 2) return null;
      let i = fed.length - 1; while (i > 0 && fed[i - 1].value === fed[i].value) i -= 1;
      const cByDate = new Map(c.map((row) => [row.date, row.value]));
      const pair = [...d10].reverse().find((row) => cByDate.has(row.date));
      // The lower bound is read, not assumed 25bp below the upper.
      const lowerRow = last(mh('fedTargetLower'));
      return { upper: last(fed).value, lower: lowerRow?.value ?? last(fed).value - 0.25, changeDate: i > 0 ? fomcDecisionDate(fed[i].date) : null, change: i > 0 ? fed[i].value - fed[i - 1].value : 0,
        bill: pair ? pair.value - cByDate.get(pair.date) : null, billDate: pair?.date || null };
    })(),
    commodities: axis('commodities')?.state || 'unknown', breadth: read?.breadthState ?? null,
    // 2026-10-19 screen audit: the regime's leadership break (trend axis, briefing headline) — null when the read carries none.
    leadershipBreak: read?.leadership?.available ? !!read.leadership.break : null,
    asOf: [growth.sahm?.date, inflation.pace?.date, last(tnx)?.date].filter(Boolean).sort().at(-1) || null
  };
}

// The proxy caveat is said once, in the rate hub (rateHub.pricingNote); each branch keeps one short line.
export const PRICING_NOTE = '2년물과 기준금리 중간값의 차이는 시장 예상을 2년물로 어림한 값이라, 금리에 섞인 기간·위험 보상(프리미엄) 때문에 실제 정책 예상과 다를 수 있습니다.';
const leanPricing = (want, note = '') => (s) => {
  if (s.lean === 'unknown') return { tone: 'unknown', text: '2년물·기준금리 자료가 없어 시장 가격 방향을 보류합니다.' };
  const tone = s.lean === want ? 'same' : s.lean === 'hold' ? 'neutral' : 'against';
  return { tone, text: `2년물−기준금리 ${signed(s.pricing, 2, '%p')} (${s.lean === 'hike' ? '금리 상단 쪽' : s.lean === 'cut' ? '금리 하단 쪽' : '동결 부근'}${note && s.lean === want ? note : ''})` };
};
// A market move inside its dead zone (0.5 sd of the series' own n-period changes) is 중립, not a direction.
const bandText = (band, unit, digits) => (band == null ? '' : unit === '%p→bp' ? `±${Math.round(band * 100)}bp` : `±${band.toFixed(digits)}${unit}`);
const deltaPricing = (key, label, unit, digits, wantUp) => (s) => {
  const value = s[key];
  if (value == null) return { tone: 'unknown', text: `${label} 기록이 없어 시장 가격 방향을 보류합니다.` };
  const band = s.bands?.[key] ?? null;
  const direction = bandDirection(value, band);
  const valueText = unit === '%p→bp' ? bpChange(value) : signed(value, digits, unit);
  if (direction === 'flat') return { tone: 'neutral', text: `${label} ${valueText} — 평소 변동(${bandText(band, unit, digits)}) 안이라 시장 가격의 방향으로 보지 않음` };
  const up = direction === 'up';
  return { tone: up === wantUp ? 'same' : 'against', text: `${label} ${valueText} — ${up === wantUp ? '시장 가격도 이 시나리오 쪽으로 움직임' : '시장 가격은 이 시나리오와 반대로 움직임'}` };
};
// Dead-zone tests for the ">0" conditions: true only past the band, false otherwise, null without a value.
const rose = (s, key) => (has(s[key]) ? bandDirection(s[key], s.bands?.[key]) === 'up' : null);
const RATES_RISE = RULES.rates.move20dBp / 100; // the 시장 상태 rates axis threshold (25bp), in % units
// Condition labels print the RULES value they test, so a label cannot drift from its rule.
const OIL_SURGE_LABEL = `유가 급등 (WTI 20거래일 +${RULES.oil.rise20dPct}% 이상 또는 1년 평균 대비 +${RULES.oil.aboveYearAvgPct}% 이상)`;
const V = RULES.volatility;

// 물가 둔화 needs both core measures (PCE, a month behind CPI, and CPI) at or below their own 1-year pace; either one
// accelerating is not disinflation.
// Both branches and the 매크로 quadrant read one flag — core PCE and core CPI must agree past the 0.5pp step,
// each on its newest release (macro-signals inflationDirection). Signals without the read derive it from the same fields.
const inflationOf = (s) => s.inflationDir || inflationDirection({ pce: all(s.corePace, s.coreYoy) ? { pace: s.corePace, yoy: s.coreYoy } : null, cpi: all(s.coreCpiPace, s.coreCpiYoy) ? { pace: s.coreCpiPace, yoy: s.coreCpiYoy } : null });
const inflationIs = (want) => (s) => { const d = inflationOf(s); return d.state === 'unknown' ? null : d.dir === want; };
// One published measure decides when the other is missing; the condition then says
// which one it read instead of "PCE·CPI 모두" (one measure was shown as a two-measure cross-check).
const inflationLabel = (word, pace) => (s) => {
  const d = inflationOf(s);
  const only = d.single ? (d.pce ? '근원 PCE' : '근원 CPI') : null;
  return only ? `근원 물가 ${word} (${only}만 비교 가능 — 3개월 속도가 1년치보다 ${RULES.inflation.reaccelPp}%p 이상 ${pace})`
    : `근원 물가 ${word} (근원 PCE·CPI 모두 3개월 속도가 1년치보다 ${RULES.inflation.reaccelPp}%p 이상 ${pace})`;
};
const disinflating = inflationIs('down');

// Per branch, what to check next and what would show the reading is
// wrong. Reference text only — no condition, gate, count or ranking reads it; it travels with the item to the AI context.
export const BRANCH_NOTES = Object.freeze({
  reheat: { checks: ['메모리·전자기기 가격 급등이 상품 물가로 번지는지(인하를 늦추는 경로)', '생산성 기대가 실현 전에 지출을 늘려 수요 물가를 먼저 만드는지 — 생산성 지표가 실제로 확인되는지', '은행 대출·광의통화 가속과 유가 충격이 겹치는지(1970년대형 조합)'],
    invalidation: ['장기 기대인플레가 안정되고 유가가 빠르게 되돌림', '설비투자발 가격 상승이 서비스·임금으로 번지지 않음(공급 효과 우세)'] },
  softland: { checks: ['설비투자의 공급 효과(생산성·공급능력)가 물가 둔화로 확인되는지', 'AI 생산성 이득이 서비스 가격 하락으로 전달돼 실질소득이 오르는지'],
    invalidation: ['생산성이 확인되기 전 인하로 기대인플레가 다시 오름', '고용 둔화가 해고 증가로 바뀜(완만에서 급랭으로)'] },
  // The slowdown stage and the unemployment-rate split are 매크로 고용 장's rules now (labor-ladder.js).
  slowdown: { checks: ['채용도 해고도 적은 시장에서는 일자리 둔화를 바로 침체로 읽지 않고 해고율·계속 실업수당과 함께 봄', '연준이 물가 위험을 먼저 보며 대응이 늦어지는지(해고는 후행 신호)'],
    invalidation: ['실업률 상승이 노동 공급 회복으로 설명되고 해고는 늘지 않음', '해고 증가 없이 채용이 다시 늘어남'] },
  oilshock: { checks: ['해협 통과 선박 수·전쟁보험료·실제 선적량 — 헤드라인보다 물량', '현물-근월 선물 괴리와 대서양-아시아 벤치마크 차이가 평시로 돌아오는지', '고유가가 몇 주 이상 이어지는지 — 차질 전 선적분이 소진된 뒤의 재고 부족', '생산자물가에서 소비자물가로 전가되는지(2~3개월 시차), 디젤 마진이 원유보다 크게 오르는 정제 병목형인지', '장기금리·유가·지수 낙폭이 정책 후퇴 압력이 커지는 수준에 가까워지는지', '저장이 안 되는 LNG의 차질과 화물 회항', '레짐 순서 — 금리 경로 걱정, 인플레이션, 연준 대응, 침체 확인(연준 고금리와 물가 둔화가 함께) — 침체라는 이름만으로 다음 단계를 앞당기지 않음'],
    invalidation: ['통항 회복과 보험료·운임 안정이 확인됨(꼬리 위험 축소)', '유가 상승과 장기채 강세가 같이 가며 우려가 성장 쪽으로 옮겨 감 — 이때는 고용 급랭 시나리오와 함께 읽음'] },
  creditstress: { checks: ['만기 도래 물량의 차환 — 알려진 악재도 재조달이 막힐 때 가격 충격이 됨', 'BDC 배당 삭감·신규 채권 스프레드 확대·사모 펀드 환매 제한이 같은 시기에 겹치는지', '등급 하향 건수의 가속', '투자등급 장기 조달금리(테크 기업 조달 맥박)'],
    invalidation: ['환매 제한이 개별 펀드에 그치고 스프레드가 안정됨', '중앙은행 스왑라인·담보 대출 창구가 일찍 나와 차환을 받침'] },
  dollarsurge: { checks: ['위기 때 달러와 주식이 함께 빠지면 해외 투자자의 환헤지 확대로 달러가 더 약해질 수 있음', '일본 금리가 오르는데도 엔이 약한지(값싼 자금 축소 경로)'],
    invalidation: ['금리는 오르는데 달러가 약해지는 조합이 이어짐 — 달러 급등이 아니라 달러 신뢰 의심 국면'] },
  reflation: { checks: ['설비가동률 상승이 생산 확대·설비투자를 동반하는지, 특정 병목의 가격 급등인지'],
    invalidation: ['가동률 상승과 함께 근원 물가·임금이 넓게 가속함(물가 재가속 시나리오 쪽)'] },
  aibust: { checks: ['토큰을 전력으로 환산한 수요 대 발표된 데이터센터 파이프라인 × 실제 전환율', '분산·혼합 세대 학습의 상용 채택과 대형 수요자의 부지·계획 축소', '금리 하락이 설비투자 삭감·주문 감소·신용 스트레스와 함께 오는지(나쁜 금리 하락)', 'AI 연계 회사채 스프레드와 공급자-고객 지분 순환 비중', '좋은 실적 뒤 업종 급락이 반복되는지',
      // The 10/30 authors read the drop as "who funds AI capex, on what terms" — four gauges together.
      '네 계기판이 같은 쪽인지 — 이익 추정치 상향·하향 종목 수, 하이일드·CCC의 60거래일 분화(투자등급은 그대로인데 하위 등급만 넓어지는지), 빅테크 설비투자 ÷ 영업현금흐름, 이익 없는 상장과 상장 첫날 수익률'],
    invalidation: ['토큰 단가 하락보다 사용량 증가가 빨라 총지출이 늘어남', 'AI는 성공하지만 투자가 가벼워지는 경로 — 꺾임이 아니라 하드웨어에서 소프트웨어로 주도 이동', '가격이 무너져도 남은 인프라가 생산성을 올리는 생산적 버블 경로', '제도 관성과 정책 대응이 노동 대체 속도를 늦춤',
      '이익 전망 하향이 넓어지지 않고 하이일드가 안정되며 동일가중 지수가 버팀 — 강세장의 끝이 아니라 주도주가 다른 업종으로 넘어가는 중'] },
  fiscalsteep: { checks: ['국채 순발행·차환 물량 대비 증분 매수자(해외·중앙은행·가계·MMF)와 이자 상환액 ÷ 세수', '단기채 발행 비중 — 커질수록 차환 위험과 이자비용 변동성', '매파 발언 뒤 2년물이 오르고 30년물이 내리는지(곡선 관리 성공), 장기금리가 위로 뚫리는지(실패)', '해외(일본 등) 장기금리 상승과 통화 약세의 동시 진행'],
    invalidation: ['생산성 붐으로 소득이 부채 부담보다 빠르게 늘거나 재정 긴축', '장기물 수요 회복으로 기간 프리미엄 하락'] },
  volshock: { checks: ['반등이 헤지 청산·숏커버인지 넓은 참여인지 — 200일선·사건 전 수준 회복으로 지속성 확인', '지수 신고점 근처의 VIX 곡선 역전 조짐과 VIX − 3개월 VIX 차이의 기울기', 'RSI 30 아래 종목 비율이 과거 투매 바닥 수준에 닿았는지'],
    invalidation: ['같은 악재에 대한 반응이 시간이 지나며 약해지고 유동성 공급이 재개됨', '하방 헤지가 과하게 쌓인 상태에서 새 악재가 멈추면 헤지 청산이 반등을 만듦'] }
});

/** The branch registry. Add a branch by adding data here; screens, AI context, the producer and gates follow.
 *  axes — the 매크로 six-axis cards whose observations the conditions test (each card links to these branches).
 *  costly — the choices whose own text in this branch names a large opportunity cost (the mirror of favored); the
 *           market guide counts favored/costly across live branches (src/domain/guide/market-guide.js). */
export const BRANCHES = Object.freeze([
  { id: 'reheat', shape: 'concentration', axes: ['inflation', 'policy'], title: '물가 재가속 — 금리가 더 오르는 시나리오',
    gate: [0], conditions: [[inflationLabel('재가속', '빠름'), inflationIs('up')], [OIL_SURGE_LABEL, (s) => s.oilSurging], ['임금 상승률 전년 대비 3.5% 이상', (s) => has(s.wageYoy) ? s.wageYoy >= 3.5 : null], [`고용 견조 (Sahm ${G.sahmWatchAt}%p 미만 + 일자리 3개월 평균 ${G.payrollSolidK / 10}만 명 이상)`, (s) => s.growthState === 'unknown' ? null : s.growthState === 'favorable']],
    chain: ['물가 재가속', '연준 인상·동결 연장 기대', '2년·10년 금리 상승', '할인율 상승 → 고PER 성장주 압박', '달러 강세, 자금 조달 비용 상승'],
    firmer: ['energy', 'financials'], weaker: ['growth', 'yield', 'liquidity', 'consumer'],
    triggers: [['us-cpi', '근원 CPI 전월 대비 0.4% 이상 (연율 약 5%)', (a) => a.coreMoM >= 0.4], ['us-nfp', '일자리 25만 명 이상 + 시간당 임금 전월 대비 0.4% 이상', (a) => (has(a.wageMoM) ? a.payroll >= 250 && a.wageMoM >= 0.4 : null)], ['us-pce', '근원 PCE 전월 대비 0.3% 이상', (a) => a.coreMoM >= 0.3], ['us-fed-rate', '기준금리 인상', (a) => a.upperDelta > 0]],
    pricing: leanPricing('hike'),
    choices: { wait: '현금성 자산의 이자가 기다림의 비용을 줄여 줍니다. 금리가 오르는 동안에는 기다리는 쪽이 놓치는 것이 상대적으로 작습니다.', stage: '분할 접근은 가능하지만 금리가 오르는 동안 밸류에이션이 더 낮아질 수 있어 서두를 이유가 작습니다. 나눠 들어가는 득실은 금리 상승이 멈추는 신호 전후로 갈립니다.', hold: '추세가 살아 있는 보유 종목은 유지하되, 이익보다 기대에 기대는 고PER·적자 성장주 비중이 큰지 점검합니다.', defend: '에너지·현금성 비중이 금리 상승 구간의 충격을 덜어 줍니다. 다만 물가가 바로 꺾이면 방어의 기회비용이 커집니다.' },
    favored: ['wait', 'defend'], favoredWhy: '금리 상승이 이어지는 시나리오에서는 기다림의 비용(놓친 상승 − 현금 이자)이 작고, 성급한 매수의 비용(밸류에이션 추가 하락)이 큽니다.',
    costly: ['stage'],
    explore: [['fxbond', '금리와 환율', '10년물·2년물과 달러가 실제로 오르는지'], ['themes', '테마와 섹터', '에너지·금융의 상대강도']] },
  { id: 'softland', shape: 'expansion', axes: ['inflation', 'growth'], title: '물가 둔화 + 고용 완만 — 금리가 내려갈 여지가 생기는 시나리오',
    gate: [0], conditions: [[inflationLabel('둔화', '느림'), disinflating], [`고용 완만 (Sahm ${G.sahmWatchAt}%p 미만 + 일자리 3개월 평균 증가)`, (s) => all(s.sahm, s.payroll3) ? s.sahm < G.sahmWatchAt && s.payroll3 > 0 : null] /* 0.3–0.5 is 고용 급랭's 주의 band, so 완만 ends at 0.3 */, [`유가 안정 (WTI 20거래일 +${MACRO_SIGNAL_RULES.oilDirectionPct}% 미만, 1년 평균 대비 +10% 미만)`, (s) => { const calm = (v) => v < MACRO_SIGNAL_RULES.oilDirectionPct; if (!has(s.oil20)) return null; /* WTI 24% above its year average read 유가 안정 off a 20-session start on a spike */ if (has(s.oilVsYear) && s.oilVsYear >= 10) return false; if (!s.oilHeld) return calm(s.oil20); return has(s.brent20) && calm(s.oil20) === calm(s.brent20) ? calm(s.oil20) : null; }], ['신용 안정 (하이일드 스프레드 양호)', (s) => s.credit === 'unknown' ? null : s.credit === 'favorable']],
    chain: ['물가 둔화', '금리 인하 기대', '2년·10년 금리 하락', '할인율 하락 → 밸류에이션 지지', '참여 확산 (중소형·후행 업종)'],
    firmer: ['growth', 'yield', 'consumer', 'liquidity', 'cyclical'], weaker: ['energy', 'defensive'],
    triggers: [['us-cpi', '근원 CPI 전월 대비 0.2% 이하 (연율 약 2.4%, 목표 부근)', (a) => a.coreMoM <= 0.2], ['us-nfp', `일자리 ${JOB.slow / 10}만~${JOB.hot / 10}만 명 + 실업률 보합~+0.1%p`, (a) => (has(a.unempDelta) ? a.payroll >= JOB.slow && a.payroll <= JOB.hot && a.unempDelta >= -1e-9 && a.unempDelta <= 0.1 + 1e-9 : null)] /* An unpublished rate is unknown, and 보합~+0.1%p excludes a fall */, ['us-pce', '근원 PCE 전월 대비 0.2% 이하', (a) => a.coreMoM <= 0.2], ['us-fed-rate', '기준금리 인하 (신용이 안정된 상태에서)', (a) => a.upperDelta < 0]],
    pricing: leanPricing('cut'),
    choices: { wait: '금리 하락은 발표 직후 가격에 먼저 반영되는 경향이 있어, 확인을 끝까지 기다리는 동안의 기회비용이 커지는 시나리오입니다.', stage: '발표마다 확인 신호가 나올 때 나눠 들어가면, 한 번에 들어가는 타이밍 위험을 줄이면서 놓치는 상승도 줄일 수 있습니다.', hold: '보유 유지가 자연스러운 시나리오입니다. 시장 폭이 넓어지면 후행 업종으로 기회가 퍼지는지 함께 봅니다.', defend: '방어 전환의 기회비용이 큰 시나리오입니다 — 방어 업종은 금리 하락과 참여 확산 국면에서 상대적으로 뒤처지는 경향이 있습니다.' },
    favored: ['stage', 'hold'], favoredWhy: '금리가 내려갈 여지가 확인되는 시나리오에서는 기다림의 기회비용이 커지고, 나눠 들어가는 쪽이 타이밍 위험과 놓친 상승을 함께 줄입니다.',
    costly: ['wait', 'defend'],
    explore: [['themes', '테마와 섹터', '성장·중소형 업종이 개선으로 넘어오는지'], ['screener', '스크리너', '추세가 살아 있는 후보를 직접 고르기']] },
  { id: 'slowdown', shape: 'weakness', axes: ['growth', 'credit'], title: '고용 급랭 — 금리는 내려도 이익이 꺾이는 시나리오',
    gate: [0, 1], conditions: [[`실업률 상승 주의 (Sahm ${G.sahmWatchAt}%p 이상)`, (s) => has(s.sahm) ? s.sahm >= G.sahmWatchAt : null], [`일자리 3개월 평균 ${G.payrollStallK / 10}만 명 미만`, (s) => has(s.payroll3) ? s.payroll3 < G.payrollStallK : null], [`실업수당 청구 4주 평균이 1년 저점보다 ${G.claimsRiseAbovePct}% 이상 높음`, (s) => has(s.claimsUp) ? s.claimsUp >= G.claimsRiseAbovePct : null], ['신용 부담 (하이일드 스프레드 확대)', (s) => s.credit === 'unknown' ? null : s.credit === 'burden']],
    chain: ['고용 급랭', '소비 둔화', '기업 이익 추정치 하향', '금리는 내려도 주가는 이익을 따라 하락', '신용 스프레드 확대'],
    firmer: ['defensive', 'yield'], weaker: ['cyclical', 'financials', 'consumer', 'liquidity', 'energy'],
    triggers: [['us-nfp', `일자리 ${JOB.cold / 10}만 명 미만 + 실업률 0.2%p 이상 상승`, (a) => (has(a.unempDelta) ? a.payroll < JOB.cold && a.unempDelta >= 0.2 - 1e-9 : null)], ['us-retail', '소매판매 두 달 연속 감소', (a) => a.mom < 0 && a.prevMom < 0], ['us-fed-rate', '경기 우려를 이유로 한 인하 (주식에 좋은 신호가 아닐 수 있음)', (a) => a.upperDelta < 0]],
    pricing: leanPricing('cut', ', 경기 악화 때문일 수 있음'),
    choices: { wait: '신용 스프레드 확대가 멈출 때까지 기다리는 비용이 작은 시나리오입니다. 현금성 자산의 이자도 그 사이를 메워 줍니다.', stage: '"금리 하락 = 호재"라는 등식이 깨지는 시나리오입니다. 분할 접근의 비용은 신용 스프레드가 안정되기 전에 큽니다.', hold: '보유는 이익이 꺾이기 쉬운 경기민감·소형주 비중부터 점검합니다.', defend: '방어 업종과 장기 국채가 상대적으로 버티는 시나리오입니다.' },
    favored: ['defend', 'wait'], favoredWhy: '이 시나리오에서는 이익 하향이 금리 하락의 효과를 압도하는 경향이 있어, 확인 후 접근과 방어 쪽이 손실을 줄입니다.',
    costly: ['stage'],
    explore: [['signal', '시장 상태', '하이일드 스프레드와 시장 폭이 함께 나빠지는지'], ['themes', '테마와 섹터', '방어 업종의 상대강도']] },
  { id: 'oilshock', shape: 'concentration', axes: ['commodities'], title: '유가 충격 — 물가와 성장이 함께 부담받는 시나리오',
    // The oil surge is the gate; each condition is its own channel — the shared 유가·달러 state (fired by the
    // dollar) became the WTI 1-year range, breakevens count past their dead zone, and the survey is ranked on its own record.
    gate: [0], conditions: [[OIL_SURGE_LABEL, (s) => s.oilSurging], ['10년 기대인플레이션 20회 관측 상승 (평소 변동 범위 밖)', (s) => rose(s, 'breakeven20')],
      [(s) => `소비자심리가 최근 3년 기록의 하위 ${MACRO_SIGNAL_RULES.sentimentLowPct}%${s.sentimentRank ? ` (${s.sentimentRank.month} ${s.sentimentRank.value.toFixed(1)}${s.sentimentRank.percentile == null ? '' : `, 하위 ${Math.round(s.sentimentRank.percentile)}%`})` : ''}`, (s) => s.sentimentRank?.percentile == null ? null : s.sentimentRank.percentile <= MACRO_SIGNAL_RULES.sentimentLowPct],
      [`유가가 1년 범위 상단 (WTI 1년 범위 ${RULES.oil.rangeHighAt * 100}% 이상)`, (s) => s.oilHeld || !has(s.wtiPosition) ? null : s.wtiPosition >= RULES.oil.rangeHighAt]],
    chain: ['유가 급등', '헤드라인 물가 상승 + 소비 여력 감소', '연준 딜레마 (물가 대응 vs 성장)', '금리 하락이 막히고 이익은 압박', '원유 수입국(한국) 원화 부담'],
    firmer: ['energy'], weaker: ['consumer', 'cyclical', 'growth'], mixed: ['dollar'],
    triggers: [['us-cpi', '헤드라인 CPI가 근원보다 전월 대비 0.2%p 이상 높음 (에너지발 물가)', (a) => a.headMoM != null && a.headMoM - a.coreMoM >= 0.2]],
    pricing: deltaPricing('breakeven20', '10년 기대인플레이션 20회 관측', '%p→bp', 0, true), pricingInConditions: true,
    choices: { wait: '유가 상승이 멈추는 신호(20거래일 변화가 마이너스로 전환)를 기다리는 비용이 작은 시나리오입니다.', stage: '분할 접근의 득실은 에너지 비용을 가격에 넘길 수 있는 영역과 그렇지 못한 영역에서 다릅니다.', hold: '보유 종목 중 연료·물류비 비중이 큰 업종을 점검합니다.', defend: '에너지 업종 비중이 유가 충격을 일부 상쇄합니다. 유가가 급반락하면 이 기회비용이 커집니다.' },
    favored: ['wait'], favoredWhy: '유가 충격은 물가와 성장을 함께 누르므로, 유가가 꺾이는 것을 확인하기 전 서두르는 쪽의 비용이 큽니다.',
    costly: ['stage'],
    explore: [['fxbond', '금리와 환율', '기대인플레이션과 10년물이 유가를 따라 오르는지'], ['themes', '테마와 섹터', '에너지 업종의 상대강도']] },
  { id: 'creditstress', shape: 'weakness', axes: ['credit'], title: '신용 경색 — 돈줄이 마르는 시나리오',
    // The gate is the level alone — the 부담 axis also fires on a fast 20-session move, so 325bp led '돈줄이 마르는'.
    gate: [1], conditions: [['신용 지표 부담 (하이일드 스프레드 높음 또는 빠른 확대)', (s) => s.credit === 'unknown' ? null : s.credit === 'burden'], [`스프레드 수준이 부담 구간 (하이일드 ${RULES.credit.stressAtBp}bp 이상 또는 금융여건지수 0 초과)`, (s) => has(s.hyBp) || has(s.nfci) ? (has(s.hyBp) && s.hyBp >= RULES.credit.stressAtBp) || (has(s.nfci) && s.nfci > 0) : null] /* The +50bp 20-session test implied condition 0, so one move counted twice and 325bp with NFCI -0.5 read 4/4 '돈줄이 마르는' */, ['가장 약한 등급(CCC)과 B 등급 격차 20회 관측 확대 (평소 변동 범위 밖)', (s) => rose(s, 'cccGap20')], ['금융여건지수(NFCI) 4주 전보다 긴축 방향 (평소 변동 범위 밖)', (s) => rose(s, 'nfci4')]],
    chain: ['신용 스프레드 확대', '약한 기업부터 차환·조달 곤란', '투자·고용 축소', '이익 하향 + 위험 회피', '주가 하락이 신용 위험으로 번짐'],
    firmer: ['defensive'], weaker: ['financials', 'liquidity', 'cyclical', 'growth', 'consumer'],
    triggers: [['us-fed-rate', '긴급 유동성 공급·인하 (신용 불안 대응)', (a) => a.upperDelta < 0]],
    pricing: deltaPricing('hy20', '하이일드 스프레드 20회 관측', 'bp', 0, true), pricingInConditions: true,
    choices: { wait: '신용이 흔들리는 동안 기다리는 비용이 가장 작은 시나리오입니다 — 확대가 멈추는 것을 먼저 확인합니다.', stage: '분할 접근의 비용은 스프레드 확대가 멈추고 줄어들기 시작하기 전에 큽니다. 그 전의 "싸 보임"은 근거가 약합니다.', hold: '차입 비중이 크거나 자금 조달이 잦은 기업 비중부터 점검합니다.', defend: '현금흐름이 안정적인 방어 업종과 우량 채권이 상대적으로 버팁니다.' },
    favored: ['wait', 'defend'], favoredWhy: '신용 경색은 주가보다 늦게 끝나는 경향이 있어, 확대가 멈춘 것을 확인하기 전의 매수는 비용이 큽니다.',
    costly: ['stage'],
    explore: [['signal', '시장 상태', '하이일드·CCC 격차와 시장 폭'], ['sentiment', '투자 심리', 'VIX와 신용이 같은 쪽인지']] },
  { id: 'dollarsurge', shape: 'concentration', axes: ['commodities', 'rates', 'policy'], title: '달러 급등 — 해외 자금이 빠지기 쉬운 시나리오',
    gate: [0], conditions: [[`달러 지수 20거래일 +${RULES.dollar.rise20dPct + RULES.dollar.bufferPct}% 이상`, (s) => has(s.dxy20) ? dollarRiseBurden(s.dxy20) : null] /* The 시장 axis's buffered dollar rule */, [`원/달러 20거래일 +${RULES.fx.krwMove20dPct}% 이상 (원화 약세)`, (s) => has(s.krw20) ? s.krw20 >= RULES.fx.krwMove20dPct : null], ['시장 가격이 금리 상단 쪽 (2년물이 기준금리 위)', (s) => s.lean === 'unknown' ? null : s.lean === 'hike'], ['10년물 20거래일 상승 (평소 변동 범위 밖)', (s) => rose(s, 'tnx20')]],
    chain: ['미국 금리 우위, 안전자산 선호', '달러 강세', '신흥국·한국에서 외국인 자금 유출', '원자재 가격 하락 압력, 해외 매출 환산 감소', '수출 기업은 환율 이익, 내수·수입 기업은 부담'],
    firmer: [], weaker: ['liquidity', 'energy'], mixed: ['dollar'],
    triggers: [['us-fed-rate', '기준금리 인상', (a) => a.upperDelta > 0], ['us-cpi', '근원 CPI 전월 대비 0.4% 이상', (a) => a.coreMoM >= 0.4]],
    // The flow link is checked by the won's condition, not by investor flows (not an input here): the note names the won.
    pricing: leanPricing('hike'), pricingInConditions: true, chainNeeds: { 2: { condition: 1, shows: '원화 약세' } },
    choices: { wait: '달러가 오르는 동안 원화 자산을 서둘러 늘릴 이유가 작습니다. 달러 현금성 자산은 환율 이익도 줍니다.', stage: '분할 접근의 득실은 환율 상승이 멈추는 신호 전후로 갈립니다.', hold: '수출 비중이 큰 보유 종목은 환율 이익이 일부 상쇄합니다. 내수·수입 의존 종목을 점검합니다.', defend: '달러 자산과 수출 기업 비중이 원화 약세의 충격을 덜어 줍니다.' },
    favored: ['wait', 'hold'], favoredWhy: '달러 급등기에는 외국인 수급이 약해지기 쉬워 서두를 이유가 작고, 수출 기업 보유는 환율로 일부 상쇄됩니다.',
    costly: ['stage'],
    explore: [['fxbond', '금리와 환율', '달러·원화·엔화 추이'], ['themes', '테마와 섹터', '한국 수출 테마의 상대강도']] },
  { id: 'reflation', shape: 'expansion', axes: ['growth', 'rates'], title: '성장 재가속 — 금리와 이익이 함께 오르는 시나리오',
    gate: [0], conditions: [[`일자리 3개월 평균 ${G.payrollSolidK / 10}만 명 이상이며 그 전 3개월보다 많음`, (s) => all(s.payroll3, s.payrollPrior3) ? s.payroll3 >= G.payrollSolidK && s.payroll3 > s.payrollPrior3 : null], [`소매판매 전년 대비 ${G.retailRealYoyPct}% 이상 (물가 반영)`, (s) => has(s.retailRealYoy) ? s.retailRealYoy >= G.retailRealYoyPct : null], ['10년물 상승 + 장단기 금리차 확대, 기간 프리미엄은 오르지 않음 (성장 기대형 금리 상승, 각각 평소 변동 범위 밖)', (s) => all(s.tnx20, s.curve20, s.termPremium20) ? rose(s, 'tnx20') && rose(s, 'curve20') && !rose(s, 'termPremium20') : null] /* An unmeasured term premium is unknown, not "did not rise" */, ['시장 폭 양호', (s) => s.breadth == null ? null : s.breadth === 'favorable']],
    chain: ['고용·소비 재가속', '이익 추정치 상향', '성장 기대로 금리 상승', '경기민감·금융 이익 개선', '방어·배당주 상대 부진'],
    firmer: ['cyclical', 'financials', 'energy', 'consumer'], weaker: ['defensive', 'yield'],
    triggers: [['us-nfp', `일자리 ${JOB.hot / 10}만 명 이상`, (a) => a.payroll >= JOB.hot], ['us-retail', '소매판매 전월 대비 +0.5% 이상', (a) => a.mom >= 0.5]],
    pricing: deltaPricing('curve20', '10년-3개월 금리차 20회 관측', '%p→bp', 0, true), pricingInConditions: true,
    choices: { wait: '이익이 함께 오르는 시나리오에서는 기다림의 기회비용이 큽니다.', stage: '금리 상승이 이익 개선을 동반하는지 확인하며 나눠 들어가는 쪽이 자연스럽습니다.', hold: '경기민감·금융 업종의 이익이 늘기 쉬운 시나리오라 보유의 비용이 작습니다.', defend: '방어 전환의 기회비용이 큰 시나리오입니다.' },
    favored: ['hold', 'stage'], favoredWhy: '금리 상승이 성장 기대 때문이라면 이익이 함께 늘어 주가가 버티는 경향이 있습니다 — 물가 때문인 금리 상승과 구분합니다.',
    costly: ['wait', 'defend'],
    explore: [['themes', '테마와 섹터', '경기민감·금융 업종 개선'], ['screener', '스크리너', '이익 추정이 오르는 후보']] },
  // The AI-capex branch: semiconductor, AI infra, photonics and KR memory read here, not only through growth/cyclical
  // tags. SOXX lagging the S&P 500 by
  // RULES.leadership.aiLagSemis20dPp over 20 sessions is the measured AI-leadership test (the Nasdaq-100 3pp and SMH 8pp lags before).
  // 2026-10-19 screen audit: so does the regime's leadership break — the briefing named the AI-leader correction the central
  // variable while this gate (20-session lags only) stayed shut and the home and AI text led with the 2/4 oil branch.
  { id: 'aibust', shape: 'weakness', axes: ['growth', 'credit'], title: 'AI 투자 꺾임 — 이익과 고용이 함께 식는 시나리오',
    gate: [0], conditions: [[`SOXX가 S&P 500보다 20거래일 ${L.aiLagSemis20dPp}%p 이상 뒤처짐, 또는 시장 상태의 주도 영역 이탈 확인 (AI 주도 약화)`, (s) => s.leadershipBreak === true || (has(s.soxxRel20) && s.soxxRel20 <= -L.aiLagSemis20dPp) ? true : has(s.soxxRel20) || s.leadershipBreak === false ? false : null], ['일자리 3개월 평균이 그 전 3개월보다 적음', (s) => all(s.payroll3, s.payrollPrior3) ? s.payroll3 < s.payrollPrior3 : null], [`하이일드 스프레드 20회 관측 +${RULES.credit.widen20dBp}bp 이상 확대`, (s) => has(s.hy20) ? s.hy20 >= RULES.credit.widen20dBp : null], [`실업수당 청구 4주 평균이 1년 저점보다 ${G.claimsWatchAbovePct}% 이상 높음`, (s) => has(s.claimsUp) ? s.claimsUp >= G.claimsWatchAbovePct : null]],
    chain: ['AI 설비투자 기대 후퇴', '반도체·데이터센터 이익 하향', '투자·고용 둔화', '금리 인하 압력 + 신용 스프레드 확대', '정책 대응은 연쇄를 막아도 이익 전망은 못 바꿈'],
    firmer: ['defensive'], weaker: ['aicapex', 'growth', 'liquidity', 'cyclical'], mixed: ['yield'],
    triggers: [['us-nfp', `일자리 ${JOB.cold / 10}만~${JOB.slow / 10}만 명 (채용 둔화)`, (a) => a.payroll >= JOB.cold && a.payroll < JOB.slow]],
    pricing: (s) => s.soxxRelHeld ? { tone: 'unknown', text: `SOXX 종가가 ${md(s.soxxRelHeld.date)}로 S&P 500(${md(s.soxxRelHeld.basis)})보다 늦어 SOXX − S&P 500 20거래일 비교를 보류합니다.` } : deltaPricing('soxxRel20', 'SOXX − S&P 500 20거래일', '%p', 1, false)(s), pricingInConditions: true, /* The pricing series is one of the conditions, so it is not independent confirmation */
    choices: { wait: 'AI 투자 기대가 꺾이는 동안 기다리는 비용은 작습니다. 이익 하향은 몇 분기에 걸쳐 확인되는 경향이 있어 서둘러 놓치는 것이 적습니다.', stage: '분할 접근의 비용은 하이일드 스프레드 확대가 멈추고 빅테크 설비투자 지침이 확인되기 전에 큽니다. 그 전의 "싸 보임"은 이익이 더 내려갈 수 있다는 점을 놓칩니다.', hold: '보유는 AI 설비투자에 매출이 직접 걸린 반도체·데이터센터·광통신 비중부터 점검합니다.', defend: '방어 업종이 상대적으로 버팁니다. 다만 금리 민감 배당주는 장기 금리가 함께 오르면 기대만큼 지켜 주지 못합니다.' },
    favored: ['wait', 'defend'], favoredWhy: 'AI 투자 꺾임은 이익 하향이 늦게 끝나는 경향이 있어, 확인 전 진입은 하향이 이어질 때의 하락을 떠안고 기다림의 비용(현금 이자로 일부 상쇄)은 작습니다.',
    costly: ['stage'],
    explore: [['themes', '테마와 섹터', '반도체·AI 인프라 테마의 단계와 약화 신호'], ['signal', '시장 상태', '하이일드 스프레드와 시장 폭이 함께 나빠지는지']] },
  // The owner's US chain (recession → cuts and deficit spending → long rates up) as a measurable branch —
  // the 10-year rising on term premium and real yield, not on inflation expectations, with the 2s10s widening.
  { id: 'fiscalsteep', shape: 'weakness', axes: ['rates', 'policy'], title: '장기 금리 상승 — 정책이 받쳐도 할인율이 오르는 시나리오',
    // "10년물 상승" uses the 시장 상태 rates threshold (RULES.rates, 25bp) — +18bp read 충족 here and 중립 there.
    gate: [0], conditions: [[`10년물 20거래일 +${RULES.rates.move20dBp}bp 이상(시장 상태 금리 기준), 기대인플레이션 변화보다 10bp 이상 더 오름`, (s) => all(s.tnx20, s.tnxOverBreakeven20) ? s.tnx20 >= RATES_RISE && s.tnxOverBreakeven20 >= 0.10 : null], ['10년 기간 프리미엄 20회 관측 상승 (평소 변동 범위 밖)', (s) => rose(s, 'termPremium20')], ['10년-2년 금리차 20회 관측 확대 (장기 쪽이 더 오름, 평소 변동 범위 밖)', (s) => rose(s, 'curve2s10s20')], ['정책금리는 오르지 않음 (마지막 변경이 인하·동결이거나 시장 가격이 인하 쪽)', (s) => s.policy ? s.policy.change <= 0 || s.lean === 'cut' : null]],
    chain: ['경기 대응 재정 지출, 국채 발행 증가', '기간 프리미엄 상승', '정책금리는 그대로거나 내려도 10년물 상승', '할인율 상승 → 이익이 그대로여도 가치 하락', '고PER 성장주·배당주 부담'],
    firmer: [], weaker: ['growth', 'yield', 'liquidity', 'consumer'], mixed: ['financials', 'dollar'],
    triggers: [['us-fed-rate', '기준금리 인하 (장기 금리도 함께 내리는지 확인)', (a) => a.upperDelta < 0]],
    // The real yield is the 10-year less the breakeven (FRED: identical on all 267 common dates), which condition 0 tests.
    pricing: deltaPricing('realYield20', '10년 실질금리 20회 관측', '%p→bp', 0, true), pricingInConditions: true,
    choices: { wait: '단기 금리가 장기 금리보다 덜 오르는 동안 현금성 자산의 이자가 기다림의 비용을 줄여 줍니다. 할인율이 오르는 동안의 성급한 매수는 이익이 그대로여도 가치가 낮아질 수 있습니다.', stage: '분할 접근의 득실은 10년물 상승이 멈추거나 기간 프리미엄이 줄어드는 시점 전후로 갈립니다.', hold: '현금흐름이 크고 차입이 적은 보유 종목은 유지하되, 먼 미래 이익에 기대는 고PER·적자 성장주와 배당주 비중을 점검합니다.', defend: '장기 국채와 금리 민감 배당주는 이 시나리오에서 방어가 되지 않을 수 있습니다. 정책이 장기 금리까지 끌어내리면 방어의 기회비용이 커집니다.' },
    favored: ['wait', 'hold'], favoredWhy: '정책 대응이 연쇄는 막아도 장기 금리 상승이 할인율을 올리는 시나리오에서는 기다림의 비용이 작고, 장기 채권·배당주로의 방어는 대가가 큽니다.',
    costly: ['defend'],
    explore: [['fxbond', '금리와 환율', '10년물·2년물과 실질금리 추이'], ['themes', '테마와 섹터', '성장주와 배당주의 상대강도']] },
  { id: 'volshock', shape: 'weakness', axes: ['credit'], title: '변동성 충격 — 공포가 가격을 앞지르는 시나리오',
    gate: [0, 1], conditions: [[`VIX ${V.stressAt} 이상`, (s) => has(s.vix) ? s.vix >= V.stressAt : null], ['VIX 단기 불안 비율 역전 (단기 ≥ 3개월)', (s) => has(s.vixRatio) ? s.vixRatio >= V.invertedRatioAt : null], ['S&P 500 5거래일 -4% 이하', (s) => has(s.spx5) ? s.spx5 <= -4 : null], ['시장 폭 부담', (s) => s.breadth == null ? null : s.breadth === 'burden']],
    chain: ['급락, 변동성 급등', '위험 축소(레버리지 청산)', '좋은 종목까지 함께 매도', '신용이 버티면 되돌림, 신용이 무너지면 장기화', '변동성 진정 후 주도주 재편'],
    firmer: ['defensive'], weaker: ['liquidity', 'growth', 'cyclical'],
    triggers: [],
    pricing: (s) => s.vixRatio == null ? { tone: 'unknown', text: 'VIX 단기 불안 비율 기록이 없어 보류합니다.' } : { tone: s.vixRatio >= V.invertedRatioAt ? 'same' : 'against', text: `VIX / 3개월 VIX ${s.vixRatio.toFixed(2)} — ${s.vixRatio >= V.invertedRatioAt ? '단기 공포가 중기보다 큼(역전)' : '정상 구조(단기 공포가 중기보다 작음)'}` }, pricingInConditions: true,
    choices: { wait: 'VIX 단기 불안 비율 역전이 풀릴 때까지 기다리는 쪽은 바닥 근처를 놓칠 수 있지만, 신용이 함께 무너지는 경우의 손실을 피합니다.', stage: '신용이 버티는 공포라면 나눠 들어가는 쪽이 바닥을 놓치는 비용과 더 내릴 때의 손실을 함께 줄입니다 — 위 과거 빈도와 신용 지표로 확인합니다.', hold: '보유는 레버리지·변동성이 큰 종목 비중부터 점검합니다.', defend: '방어 전환은 급락 뒤에 하면 반등을 놓치는 기회비용이 커집니다.' },
    favored: ['stage', 'wait'], favoredWhy: '신용이 버티면 분할 접근, 신용도 무너지면 기다림 — 갈림 조건은 하이일드 스프레드입니다.',
    costly: ['defend'],
    explore: [['sentiment', '투자 심리', 'VIX·단기 불안 비율·심리 지표'], ['signal', '시장 상태', '신용 지표가 버티는지']] }
]);

// Audit D2 (owner 2026-10-17, option 1): the analogs test daily market moves, not the branch's gate conditions (macro
// series are monthly and the long record carries only spx/tnx/vix/wti/dxy), so every frequency line says so once.
function pastFor(branchId, { history, outcomes }) {
  const analog = BRANCH_ANALOGS[branchId];
  if (!analog) return { text: '과거 비교 기준이 정의되지 않았습니다.', n: 0 };
  const long = outcomes?.branches?.[branchId];
  if (long && long.n >= 3) return { ...long, text: `${frequencyText(long, analog.label, { source: outcomes.sourceLabel || '장기 일봉 기록' })}`, source: 'long' };
  const fields = ['spx', 'tnx', 'vix', 'wti', 'dxy'];
  const maps = Object.fromEntries(fields.map((field) => [field, new Map(buildCloseSeries(history, field).map((p) => [p.date, p.value]))]));
  const rows = [...maps.spx].map(([date, spx]) => Object.fromEntries([['date', date], ['spx', spx], ...fields.slice(1).filter((f) => maps[f].has(date)).map((f) => [f, maps[f].get(date)])]));
  const local = analogOutcome(rows, analog);
  return { ...(local || { n: 0 }), text: frequencyText(local, analog.label), source: 'local' };
}

// When the past-frequency line points the other way from the favoured choices (stocks mostly rose after the same
// conditions, yet the branch favours waiting), one sentence says what the conclusion is measured against.
const DEFENSIVE_CHOICES = new Set(['wait', 'defend']);
// Korean particles follow the last Hangul syllable (quotes and brackets after it are skipped).
const lastBatchim = (text) => { const syllables = String(text || '').match(/[가-힣]/g); if (!syllables) return false; return (syllables.at(-1).charCodeAt(0) - 0xac00) % 28 !== 0; };
const subjectParticle = (text) => (lastBatchim(text) ? '이' : '가');
const andParticle = (text) => (lastBatchim(text) ? '과' : '와');
// The favoured branch stays, and a conflict with the past frequency is named beside it. The favoured choices lean
// one way — all wait/defend expects a weaker tape than usual, none of them a stronger one; a mixed pair leans neither way.
// The past frequency conflicts when its up-share sits on the other side of the record's base rate by more than two binomial
// standard errors of that base rate at the branch's sample size (BASE_RATE_SE, shared with frequencyText so the two never
// disagree; 56% against a 64% base over 73 cases is sampling noise, not a contradiction). Needs the app-wide floor of 10
// non-overlapping cases.
const PAST_CONFLICT_SE = BASE_RATE_SE;
/** Which way a set of favoured choices leans: 'defensive' (all wait/defend), 'risky' (none of them), else null. */
export const favoredLean = (favored) => (!favored?.length ? null : favored.every((key) => DEFENSIVE_CHOICES.has(key)) ? 'defensive' : favored.every((key) => !DEFENSIVE_CHOICES.has(key)) ? 'risky' : null);
export function pastConflict(branch, past) {
  if (!past || !(past.n >= 10) || !Number.isFinite(past.up) || !Number.isFinite(past.baseUpPct)) return null;
  const lean = favoredLean(branch.favored);
  if (!lean) return null;
  const defensive = lean === 'defensive';
  const share = past.up / past.n;
  const base = past.baseUpPct / 100;
  const margin = PAST_CONFLICT_SE * Math.sqrt(base * (1 - base) / past.n);
  const conflict = defensive ? share > base + margin : share < base - margin;
  return conflict ? { lean: defensive ? 'defensive' : 'risky', sharePct: Math.round(share * 100), basePct: past.baseUpPct, n: past.n, horizon: past.horizon || 20 } : null;
}

function pastBridge(branch, past) {
  const conflict = pastConflict(branch, past);
  if (!conflict) return null;
  const path = branch.title.split(' — ')[1] || '이 시나리오';
  const conclusion = branch.favored.map((key) => CHOICES[key].split(' (')[0]).join('·');
  // The rates themselves are already in the past-frequency line beside it; the bridge names the conflict and what the conclusion is measured against.
  return `과거 표본과 어긋남 — 비슷한 때 이후 ${conflict.horizon}거래일 주가가 오른 비율이 같은 기록 전체 거래일보다 ${conflict.lean === 'defensive' ? '높았습니다' : '낮았습니다'}. 이 시나리오의 결론(${conclusion})은 '${path}'${subjectParticle(path)} 실제로 이어질 때의 비용 기준${past.n < 30 ? '이며, 표본이 작습니다' : '입니다'}.`;
}

/**
 * @param {object} input
 * @param {object} input.read     buildMacroRead() result (+ optional breadthState from the market regime)
 * @param {object} input.macroHistory published macro-history.v1
 * @param {Array}  input.history  daily close history
 * @param {Array}  input.events   upcomingMacroEvents()
 * @param {object} [input.outcomes] published scenario-outcomes.v1 (long-history analogs)
 * @param {object} [input.signals] Observed values that replace the computed ones (fixtures and what-if checks)
 */
export function buildMacroCrossroads({ read = null, macroHistory = null, history = [], events: rawEvents = [], outcomes: published = null, previousLeadId = null, signals = null } = {}) {
  const outcomes = currentScenarioOutcomes(published); // branch records from another definition are not used
  const events = (rawEvents || []).map((event) => ({ ...event, when: eventWhenText(event), atMs: releaseAtMs(event.id, event.date) }));
  const computed = buildScenarioSignals({ read, macroHistory, history });
  const s = signals ? { ...computed, ...signals, bands: { ...computed.bands, ...(signals.bands || {}) } } : computed;
  const when = (id) => { const row = events.find((e) => e.id === id); return row ? `${row.when} ${row.name}` : null; };
  const cashText = s.cash ? `현금성 자산의 이자(SOFR ${s.cash.value.toFixed(2)}%, ${md(s.cash.date)})` : null;
  const items = BRANCHES.map((branch) => {
    const conditions = branch.conditions.map(([label, test]) => { let ok = null; try { ok = test(s); } catch (_) { ok = null; } let text = label; if (typeof label === 'function') { try { text = label(s); } catch (_) { text = ''; } } return [text, ok == null ? null : !!ok]; });
    const known = conditions.filter(([, ok]) => ok != null);
    const met = known.filter(([, ok]) => ok).length;
    // The core condition (gate). A branch whose gate is not met cannot rank first or lead the home card.
    const gateIdx = new Set(branch.gate || []);
    const gateResults = [...gateIdx].map((index) => conditions[index]?.[1] ?? null);
    const gateMet = !gateIdx.size ? true : gateResults.some((ok) => ok === true) ? true : gateResults.every((ok) => ok === false) ? false : null;
    const fit = known.length < 2 ? '판단 보류' : `조건 충족 ${met}/${conditions.length}${known.length < conditions.length ? `, 확인 가능 ${known.length}개` : ''}`;
    const status = known.length < 2 || gateMet === true ? fit : gateMet === false ? `${fit}, 핵심 조건 미충족` : `${fit}, 핵심 조건 확인 불가`;
    const choices = { ...branch.choices };
    if (cashText) choices.wait = choices.wait.replace('현금성 자산의 이자', cashText);
    const mixed = (branch.mixed || []).map((tag) => EXPOSURE_TAGS[tag]).join(', ');
    const past = pastFor(branch.id, { history, outcomes });
    // A chain link whose checking condition is unmet this time says so, naming what that condition measures: 12/9 read
    // "외국인 자금 유출 (이번엔 나타나지 않음)" from the won's 20-session condition while foreigners had sold KOSPI -2.9조
    // over 5 and 20 sessions — the note spoke of flows it never read.
    const chain = branch.chain.map((text, index) => {
      const need = branch.chainNeeds?.[index];
      return need && conditions[need.condition]?.[1] === false ? `${text} (${need.shows}${lastBatchim(need.shows) ? '은' : '는'} 이번엔 나타나지 않음)` : text;
    });
    return { id: branch.id, shape: branch.shape || null, axes: branch.axes || [], title: branch.title, chain, conditions, pricingInConditions: !!branch.pricingInConditions, choices, favored: branch.favored, favoredWhy: branch.favoredWhy, costly: branch.costly || [],
      firmer: branch.firmer, weaker: branch.weaker, mixed: branch.mixed || [],
      // A branch with only a split exposure (달러: 수출은 이익, 수입은 부담) is not "no beneficiary" — the split is named.
      impact: { firmer: branch.firmer.map((tag) => EXPOSURE_TAGS[tag]).join(', ') || (mixed ? '한쪽으로 뚜렷하게 강해지는 영역은 없음' : '뚜렷한 수혜 영역 없음'), weaker: branch.weaker.map((tag) => EXPOSURE_TAGS[tag]).join(', ') || '—', mixed },
      met, total: conditions.length, known: known.length, fit, status,
      gate: { met: gateMet, labels: [...gateIdx].map((index) => conditions[index]?.[0]).filter(Boolean) },
      basis: conditions.map(([label, ok], index) => `${gateIdx.has(index) ? '핵심 조건 ' : ''}${label} ${ok == null ? '확인 불가' : ok ? '충족' : '미충족'}`),
      pricing: branch.pricing(s),
      past, pastBridge: pastBridge(branch, past), pastConflict: pastConflict(branch, past),
      triggers: branch.triggers.map(([id, text]) => ({ id, when: when(id), text })).filter((row) => row.when),
      explore: branch.explore.map(([route, label, why]) => ({ route, label, why })),
      checks: BRANCH_NOTES[branch.id]?.checks || [], invalidation: BRANCH_NOTES[branch.id]?.invalidation || [] };
  });
  const ratio = (item) => item.known < 2 ? -1 : item.met / item.total;
  // A branch whose conditions already count 2y − midpoint does not get the same gauge again as a tie-break.
  const pricedSame = (item) => item.pricing.tone === 'same' && !item.pricingInConditions;
  // A tie keeps the previous refresh's lead (10/14 flipped oilshock → softland within an hour on a level count).
  const kept = (item) => item.id === previousLeadId;
  // Only a branch whose core condition is met can lead, tie or be the alternative; the rest keep their
  // count and read "조건 일부 충족 · 핵심 조건 미충족".
  const gated = (item) => (item.gate.met === true && item.known >= 2 ? 1 : 0);
  const ranked = [...items].sort((a, b) => gated(b) - gated(a) || ratio(b) - ratio(a) || kept(b) - kept(a) || pricedSame(b) - pricedSame(a));
  const lead = ranked[0];
  const held = !lead || !gated(lead) || ratio(lead) <= 0;
  // The alternative is the next branch by fit — conditions met, then a met core
  // condition, then market pricing — and one whose core condition is not met carries that tag (altTag) wherever it is named.
  const others = items.filter((item) => item !== lead && item.known >= 2 && item.met > 0).sort((a, b) => ratio(b) - ratio(a) || gated(b) - gated(a) || pricedSame(b) - pricedSame(a));
  // Branches level with the lead on met conditions are a tie, not a lead and a runner-up: the headline says so.
  const tied = held ? [] : ranked.filter((item) => gated(item) && ratio(item) === ratio(lead));
  const partial = items.filter((item) => item.gate.met !== true && item.known >= 2 && item.met > 0).sort((a, b) => ratio(b) - ratio(a))[0] || null;
  const alt = held ? null : tied[1] || others[0] || null;
  const altTag = alt && !gated(alt) ? `핵심 조건 ${alt.gate.met === false ? '미충족' : '확인 불가'}` : null;
  // nextEvent is the next release that tests any branch; decidingEvent is the one that
  // tests the branches in play, named apart only when it is a later release (see nextDecidingEvent).
  const inPlay = tied.length >= 2 ? tied.map((item) => item.id) : [lead, alt].filter((item) => item && !held).map((item) => item.id);
  const nextEvent = nextDecidingEvent(events);
  const deciding = nextDecidingEvent(events, inPlay, { inPlayOnly: true });
  const decidingEvent = deciding && nextEvent && deciding.id !== nextEvent.id ? deciding : null;

  // The rate hub: why higher rates hurt, what would have to happen for them to fall, and which release shows it.
  // Oil falling is read on WTI and Brent together: opposite 20-session signs on the same futures basis are 혼재, not
  // "유가 하락 진행 중". European spot Brent (no futures record yet) is quoted for reference only.
  // The same held verdict as the 매크로 chain and the scenario conditions (macro-signals oilDivergence).
  const oilSplit = !!s.oilHeld;
  // Audit D4: "falling" uses the transmission chain's own threshold (RULES.oil.fall20dPct), not any decline below zero.
  const oilFalling = has(s.oil20) && s.oil20 <= RULES.oil.fall20dPct;
  const p = s.policy;
  const policyLine = p ? `연준 ${p.changeDate ? `${md(p.changeDate)} ${p.change > 0 ? '인상' : '인하'}(${bpChange(p.change)}) 뒤 ` : ''}상단 ${fmt(p.upper, 2)}%${p.bill != null ? `, 3개월물 ${fmt(p.bill, 2)}%(${md(p.billDate)}) — ${p.bill > p.upper ? `목표 범위 상단보다 ${Math.round((p.bill - p.upper) * 100)}bp 높게 거래` : p.bill < p.lower ? `목표 범위 하단보다 ${Math.round((p.lower - p.bill) * 100)}bp 낮게 거래` : '목표 범위 안에서 거래'}${p.bill > p.upper || p.bill < p.lower ? '(국채 수급도 섞인 관측값이라 정책 예상으로 단정하지 않음)' : ''}` : ''}` : null;
  // Preserve the release instant across the year boundary. The Korean label omits the year.
  const calendar = (ids, recurring = '') => {
    const releases = events.filter((event) => ids.includes(event.id) && Number.isFinite(event.atMs))
      .sort((a, b) => a.atMs - b.atMs)
      .map(({ when, name, atMs }) => ({ label: when + ' ' + name, atMs }));
    return { nextRelease: releases[0] || null, next: [...releases.map((row) => row.label), recurring].filter(Boolean).join(', ') };
  };
  const rateHub = {
    policy: policyLine,
    now: s.tnx ? `미 10년물 ${fmt(s.tnx.value, 2)}% (20거래일 ${bpChange(s.tnx20)})${s.pricing != null ? `, 2년물 − 기준금리 중간값 ${signed(s.pricing, 2, '%p')}` : ''}` : null,
    pricingNote: s.pricing != null ? `${PRICING_NOTE.replace('기준금리 중간값', `기준금리 중간값(${fmt(s.mid, 2)}%)`)} 아래 각 시나리오의 '시장 가격'도 같은 추정값입니다.` : null,
    whyHigherHurts: '금리가 더 오르면 미래 이익을 오늘 가치로 바꾸는 할인율이 높아져 PER이 높은 성장주부터 눌리고, 기업·가계의 차입 비용이 올라 이익과 투자가 둔화하며, 달러 강세가 해외 매출과 신흥국 자금을 압박합니다.',
    pathsDown: [
      { id: 'disinflation', label: '물가 둔화', ok: disinflating(s),
        stateText: inflationOf(s).state === 'mixed' ? '엇갈림' : null,
        evidence: has(s.corePace) ? `근원 PCE 3개월 속도 ${fmt(s.corePace)}%, 1년 전 대비 ${fmt(s.coreYoy)}%${s.coreCpiPace != null ? `, 근원 CPI 3개월 속도 ${fmt(s.coreCpiPace)}%${s.coreCpiYoy != null ? `, 1년 전 대비 ${fmt(s.coreCpiYoy)}%` : ''}` : ''}${inflationOf(s).state === 'mixed' ? ` — ${[inflationOf(s).pce, inflationOf(s).cpi].map((row) => `${row.name}${row.month ? `(${row.month})` : ''} ${row.dir === 'up' ? '재가속' : '둔화'}`).join(', ')}: 두 지표가 엇갈려 둔화로 보지 않습니다` : ''}` : '물가 기록 대기', ...calendar(['us-cpi', 'us-pce']) },
      { id: 'oil', label: '유가 하락', ok: oilSplit ? null : has(s.oil20) ? oilFalling && !(s.oilVsYear >= 10) : null, stateText: oilSplit ? OIL_PATH_WORDS.held.word : oilFalling && s.oilVsYear >= 10 ? OIL_PATH_WORDS.highAfterFall.word : has(s.oil20) && s.oil20 < 0 && !oilFalling ? OIL_PATH_WORDS.shallow.word : null,
        evidence: has(s.oil20) ? `WTI 20거래일 ${signed(s.oil20, 1, '%')}${has(s.brent20) ? `, 브렌트${s.brentBasis === 'futures' ? '' : ' 현물'} ${signed(s.brent20, 1, '%')}` : ''}${s.oilVsYear != null ? `, WTI 1년 평균 대비 ${signed(s.oilVsYear, 0, '%')}` : ''}${oilSplit ? (s.oilHeldKind === 'unconfirmed' ? ' — 브렌트가 WTI 움직임을 따라가지 않아 하락으로 보지 않습니다' : s.oilHeldKind === 'abnormal' ? ' — 같은 날 두 유가의 차이가 비정상이라 하락으로 보지 않습니다' : ' — 두 유가의 방향이 달라 하락으로 보지 않습니다') : s.oil20 < 0 && !oilFalling ? ` — 하락 폭이 전달 경로 기준(${RULES.oil.fall20dPct}%)에 못 미쳐 하락 진행으로 보지 않습니다` : oilFalling && s.oilVsYear >= 10 ? ' — 최근엔 내렸지만 1년 평균보다 아직 높아 물가 부담이 풀렸다고 보지 않습니다' : ''}` : '유가 기록 대기', next: '매일 유가 종가' },
      { id: 'cooling', label: '고용·경기 둔화', ok: s.growthState === 'unknown' ? null : s.growthState === 'burden' ? true : s.growthState === 'favorable' ? false : null,
        stateText: s.growthState === 'neutral' ? '채용만 둔화' : null,
        evidence: has(s.sahm) ? `Sahm ${fmt(s.sahm, 2)}%p, 일자리 3개월 평균 ${s.payroll3 == null ? '—' : manPeople(s.payroll3)}${s.growthState === 'neutral' ? ' — 채용은 기준 아래지만 실업률은 아직 오르지 않았습니다(고용 축 중립)' : ''}` : '고용 기록 대기', ...calendar(['us-nfp'], '매주 목요일 실업수당 청구') }
    ],
    tension: null,
    caveat: '고용·경기 둔화로 금리가 내려가는 시나리오는 이익 둔화가 함께 오기 때문에 주식에 늘 좋은 것은 아닙니다 — 물가 둔화로 내려가는 시나리오와 구분해서 봅니다.'
  };
  // When the conditions for lower rates and the actual move in long rates disagree, that gap is the story.
  const verdicts = crossAssetVerdicts(history, macroHistory);
  rateHub.rateFall = { state: verdicts.rateFall.state, label: verdicts.rateFall.label, asOf: verdicts.asOf };
  const downPaths = rateHub.pathsDown.filter((path) => path.ok).length;
  if (downPaths >= 2 && s.tnx20 != null && s.tnx20 >= RATES_RISE) {
    rateHub.tension = `금리를 낮출 조건 ${downPaths}개가 보이는데도${p?.change > 0 ? ` 연준은 ${md(p.changeDate)}에 올렸고` : ''} 10년물은 20거래일 ${bpChange(s.tnx20)} 올랐습니다${s.termPremium20 != null ? ` (10년 기간 프리미엄 ${bpChange(s.termPremium20)}, ${md(last(s.termPremium).date)})` : ''}. 물가·경기 밖의 요인(국채 공급, 기간 프리미엄, 해외 금리)이 금리를 올리고 있을 수 있어, ${nextEvent ? `${nextEvent.when} ${nextEvent.name} 발표가` : '다음 물가 발표가'} 이 괴리를 어느 쪽으로 푸는지가 핵심입니다.`;
  } else if (downPaths === 0 && s.tnx20 != null && s.tnx20 <= -RATES_RISE) {
    // Which kind of fall it was (피난·성장 우려·완화) is the cross-asset rule's verdict on the same 20 sessions.
    rateHub.tension = `금리를 낮출 조건 없이 10년물 20거래일 ${bpChange(s.tnx20)}${rateHub.rateFall.label ? ` · ${rateHub.rateFall.label}` : ''}`;
  }
  const short = (item) => item.title.split(' — ')[0];
  // A branch whose conditions already test its own price gauge cannot be "confirmed" by it again.
  const tone = (item) => item.pricingInConditions && item.pricing.tone === 'same' ? '' : item.pricing.tone === 'same' ? '시장 가격도 같은 방향' : item.pricing.tone === 'against' ? '시장 가격은 반대' : item.pricing.tone === 'neutral' ? '시장 가격은 중립' : '';
  const sameFit = tied.every((item) => item.met === lead.met && item.total === lead.total);
  // The headline listed a tie as 'AI 투자 꺾임'과 '유가 충격' while the cards and the market guide
  // list it in registry order; the lead-keeping order decides leadId, not the order a tie is written in.
  const registryIndex = (item) => BRANCHES.findIndex((branch) => branch.id === item.id);
  const tiedText = [...tied].sort((a, b) => registryIndex(a) - registryIndex(b)).map((item) => { const extra = [sameFit ? '' : item.fit, tone(item)].filter(Boolean).join(', '); return `'${short(item)}'${extra ? `(${extra})` : ''}`; });
  const headline = held ? (partial ? `핵심 조건이 충족된 시나리오가 없어 중심 시나리오를 정하지 않습니다 — 조건이 가장 많이 맞는 '${short(partial)}'도 핵심 조건(${partial.gate.labels[0].split(' (')[0]})은 ${partial.gate.met === false ? '충족하지 못했습니다' : '확인할 수 없습니다'}.${nextEvent ? ` 다음 발표: ${nextEvent.when} ${nextEvent.name}.` : ''}` : '조건을 확인할 관측이 부족하거나 뚜렷하게 맞는 시나리오가 없어 판단을 보류합니다.')
    : tied.length >= 2 ? `조건 충족이 같은${sameFit ? `(${lead.met}/${lead.total})` : ''} 시나리오가 ${COUNT_WORDS[tied.length] || `${tied.length}개`}입니다 — ${tiedText.slice(0, -1).join(', ')}${andParticle(tiedText.at(-2))} ${tiedText.at(-1)}. ${(decidingEvent || nextEvent) ? `${(decidingEvent || nextEvent).when} ${(decidingEvent || nextEvent).name} 발표가 ${tied.length === 2 ? '둘을' : '이 시나리오들을'} 가릅니다.${decidingEvent ? ` 그 전에 ${nextEvent.when} ${withSubjectParticle(nextEvent.name)} 조건 수를 바꿀 수 있습니다.` : ''}` : '다음 발표가 이 시나리오들을 가릅니다.'}`
    : `지금 조건이 가장 많이 맞는 시나리오는 '${short(lead)}'(${lead.fit})입니다.${lead.pricing.tone === 'same' && !lead.pricingInConditions ? ' 시장 가격도 같은 방향입니다.' : lead.pricing.tone === 'against' ? ' 다만 시장 가격은 반대 방향입니다.' : ''}${alt ? ` 대안 시나리오: '${short(alt)}'(${alt.fit}${altTag ? `, ${altTag}` : ''}${pricedSame(alt) ? ', 시장 가격은 이쪽' : ''}).` : ''}${nextEvent ? ` 다음 발표: ${nextEvent.when} ${nextEvent.name}.` : ''}`;
  // Which record the items' past lines are read from: the published long record (by its build time) or AIO's own closes.
  // A screen that drew the branch frames before the long record arrived repaints when this changes.
  const pastRecord = `${[...new Set(items.map((item) => item.past.source || 'none'))].sort().join('+')}${outcomes?.branches ? `@${outcomes.generatedAt || ''}` : ''}`;
  // The face's lead (12/3 replay: the headline carried 11 numbers): the leading scenario and the release that decides next.
  // The alternative, the pricing tone and a tie's detail stay the headline's (the AI packet and the cards read it).
  const facing = decidingEvent || nextEvent;
  // What the scenario means in its own words ("해외 자금이 빠지기 쉬운 '달러 급등'"); the condition count is the list's.
  const what = String(lead?.title || '').split(' — ')[1]?.replace(/\s*시나리오$/, '') || '';
  // The first sentence is the conclusion (HEAD_MAX_CHARS); the names and the deciding release are the sentence after it.
  // The head says how many conditions match, and a scenario read on a 20-session state says when
  // its own gauge did not move that way on the day (12/4: '달러 급등' led while the dollar index was -0.1%). State vs day.
  const count = Number.isFinite(lead?.met) && Number.isFinite(lead?.total) ? `(조건 ${lead.total}개 중 ${lead.met}개)` : '';
  const named = `조건이 가장 많이 맞는 시나리오는 '${short(lead)}'${count}입니다.`;
  const leadDay = held || tied.length >= 2 ? null : scenarioDayAgainst(lead?.id, s);
  const face = held ? (partial ? `핵심 조건이 충족된 시나리오가 없어 판단을 보류합니다. ${headline.split(' — ')[1] || ''}`.trim() : headline)
    : tied.length >= 2 ? `조건 충족이 같은 시나리오가 ${COUNT_WORDS[tied.length] || `${tied.length}개`}입니다. ${headline.split(' — ')[1] || ''}`.trim()
      : `${fitsHead(named) ? named : `조건이 가장 많이 맞는 시나리오는 '${short(lead)}'입니다.`}${what ? ` ${what} 시나리오입니다.` : ''}${leadDay ? ` ${leadDay.text}` : ''}${facing ? ` ${facing.when} ${facing.name} 발표가 다음 갈림길입니다.` : ''}`;
  return { available: items.some((item) => item.known >= 2), version: MACRO_CROSSROADS_VERSION, asOf: s.asOf, pastRecord, held, headline, face, leadDay,
    leadId: held ? null : lead.id, altId: alt?.id || null, altTag, tiedIds: tied.length >= 2 ? tied.map((item) => item.id) : [], items, rateHub, events, nextEvent, decidingEvent, cash: s.cash ? { value: s.cash.value, date: s.cash.date } : null };
}

// A scenario whose gate is a 20-session state, and the one-session gauge of that state with the way it must move.
const SCENARIO_DAY_GAUGE = Object.freeze({ dollarsurge: Object.freeze({ change: 'dxy1', date: 'dxyDate', name: '달러 지수', way: 1 }) });
/**
 * The lead scenario's gauge on its last session when it did not move the scenario's way: { change, date, text } or null.
 * "12/4 하루 달러 지수는 -0.1%로 오르지 않았습니다." (a printed 0.0% is not a move either way).
 */
export function scenarioDayAgainst(id, s) {
  const gauge = SCENARIO_DAY_GAUGE[id];
  const change = gauge ? finite(s?.[gauge.change]) : null;
  if (change == null || !s?.[gauge.date]) return null;
  const printed = Number(change.toFixed(1));
  if (Math.sign(printed) === gauge.way) return null;
  return { change, date: s[gauge.date], text: `${md(s[gauge.date])} 하루 ${gauge.name}는 ${signed(change, 1, '%')}로 ${gauge.way > 0 ? '오르지' : '내리지'} 않았습니다.` };
}

// MERGED #13 (run-6): the next release had three answers on one day (11/6 고용 on 시장 상태, 11/10 CPI on the lead's
// choices, 11/3 ISM on the 매크로 header). The one selector: the earliest release that tests a branch in play (the tied set,
// else the lead and the alternative), else the earliest that tests any branch. A release no branch reads (ISM) decides
// no scenario and is never "다음 갈림길".
// Preferring the branches in play skipped an earlier release that tests another branch
// — on 11/7 the tie (성장 재가속·AI 투자 꺾임·변동성 충격) made 11/17 소매판매 the "다음 주요 발표" over the 11/10 CPI, the
// 시장 상태 week list (8 days) then held no release, and the 매크로 header contradicted its own CPI card. A release that tests any
// branch moves the condition counts, so the shared selector is now the earliest such release; the in-play pick
// (inPlayOnly) is published apart as crossroads.decidingEvent, for the sentences that say which release settles a tie.
export function nextDecidingEvent(events, branchIds = [], { inPlayOnly = false } = {}) {
  const list = Array.isArray(events) ? events : [];
  const tests = (event, pool) => BRANCHES.some((branch) => (!pool || pool.has(branch.id)) && branch.triggers.some(([id]) => id === event.id));
  const pool = branchIds.length ? new Set(branchIds) : null;
  if (inPlayOnly) return pool ? list.find((event) => tests(event, pool)) || null : null;
  return list.find((event) => tests(event, null)) || null;
}

// The macro auto-log (변화 기록) is the scenario record: lead, alternative, condition count, market pricing, the rate
// tension and the choice tally. Theme stages, the rotation leader and newly relevant traps have their own screens.
const OFF_MACRO_KINDS = new Set(['theme', 'rotation', 'lesson']);
export const macroTransitions = (state) => (Array.isArray(state?.transitions) ? state.transitions : []).filter((row) => !OFF_MACRO_KINDS.has(row?.kind));

/** Score a published release against every branch trigger (used by the producer when new data lands). */
export function scoreRelease(eventId, actual) {
  const matched = [];
  for (const branch of BRANCHES) for (const [id, text, test] of branch.triggers) {
    if (id !== eventId) continue;
    let ok = false; try { ok = test(actual) === true; } catch (_) { ok = false; }
    if (ok) matched.push({ branchId: branch.id, title: branch.title.split(' — ')[0], rule: text });
  }
  return matched;
}

/**
 * The AI context: the same branches the screens show, in a compact block. `frameText(item)` (the lazy AI context
 * builder passes src/domain/scenarios/decision-frame.js) replaces the lead and alternative lines' past frequency and
 * favoured side with the decision frame; this boot module does not import the frame. `relationLines` (relationContextLines
 * of src/domain/macro/cross-asset-breaks.js and macroVerdictLines of src/domain/macro/macro-chapters.js, built by the same
 * callers) are the rule verdicts the screens show, one line each.
 */
export function renderMacroCrossroadsContext(model, { state = null, frameText = null, relationLines = [] } = {}) {
  if (!model?.available) return '';
  const lines = [`【향후 시나리오 — 매크로 시나리오(${model.asOf || '기준일 미확인'} 관측 기준, 예측 아님)】`, model.headline,
    `금리 허브: ${model.rateHub.now || '금리 기록 대기'}. ${model.rateHub.whyHigherHurts}${model.rateHub.pricingNote ? ` ${model.rateHub.pricingNote}` : ''}`];
  if (model.rateHub.tension) lines.push(`괴리: ${model.rateHub.tension}`);
  const fallLabel = model.rateHub.rateFall?.label;
  if (fallLabel && !model.rateHub.tension?.includes(fallLabel)) lines.push(`10년물 하락 유형(${model.rateHub.rateFall.asOf || '기준일 미확인'} 종가, 20거래일): ${fallLabel}`);
  lines.push(...relationLines);
  lines.push(`금리가 내려가려면: ${model.rateHub.pathsDown.map((p) => `${p.label} ${p.stateText || (p.ok == null ? '확인 불가' : p.ok ? '진행 중' : '아직 아님')} (${p.evidence}${p.next ? `; 확인: ${p.next}` : ''})`).join(' / ')}. ${model.rateHub.caveat}`);
  const rank = (item) => (item.id === model.leadId ? 2 : item.id === model.altId ? 1 : 0);
  const ordered = [...model.items].sort((a, b) => rank(b) - rank(a) || b.met / b.total - a.met / a.total);
  // A one-line branch whose long-record frequency is within sampling noise of the base rate
  // repeated the same 150-character sentence (record span, base rate, "방향을 말할 수 없습니다") for up to ten branches.
  // When those branches share one record, span, horizon and base, the shared part is said once and each line keeps its
  // own label and case count. A small sample (< 30) or an informative frequency keeps its full screen text.
  const pastKey = (past) => `${past.source}|${past.from}|${past.to}|${past.horizon}|${past.baseUpPct}`;
  const plain = ordered.filter((item) => rank(item) === 0 && item.past?.source === 'long' && pastEvidence(item.past).informative === false && !pastEvidence(item.past).small);
  const sharedKey = plain.length >= 2 && plain.every((item) => pastKey(item.past) === pastKey(plain[0].past)) ? pastKey(plain[0].past) : null;
  const compactPast = new Set(sharedKey ? plain.map((item) => item.id) : []);
  if (sharedKey) {
    const [, from, to, horizon, base] = sharedKey.split('|');
    const toYm = String(to).slice(0, 7).split('-').map(Number);
    lines.push(`과거 빈도 공통 기준(아래 "평소와 구별 안 됨" 줄): 장기 일봉 기록(${String(from).slice(0, 4)}년~${toYm[0]}년${toYm[1] ? ` ${toYm[1]}월` : ''})의 서로 겹치지 않는 사례, 이후 ${horizon}거래일 흐름을 평소(같은 기록 전체 거래일의 ${base}% 상승)와 비교해 표본 오차 안에서 구별되지 않았다 — 그 조건만으로는 방향을 말할 수 없다.`);
  }
  const pastLine = (item) => (compactPast.has(item.id)
    ? `${BRANCH_ANALOGS[item.id]?.label || '같은 조건'}: 사례 ${item.past.n}번, 평소와 구별 안 됨`
    : item.past?.n ? item.past.text : '비교 표본 없음');
  for (const item of ordered) {
    const detailed = rank(item) > 0; // lead and alternative in full; the rest stay one line so themes fit the same budget
    const frame = detailed && frameText ? frameText(item) : '';
    const evidence = frame ? `판단 틀: ${frame}.` : `과거 빈도: ${item.past.text}${item.pastBridge ? ` ${item.pastBridge}` : ''}`;
    const side = frame ? '' : ` 이 시나리오에서 ${CHOICE_WORDS.favored}(비용 가설 — 과거 성과로 검증한 우위 아님): ${item.favored.map((key) => CHOICES[key]).join(', ')} (${item.favoredWhy})${item.pastConflict ? ` [과거 표본과 어긋남: 비슷한 때 ${item.pastConflict.sharePct}% 상승, 전체 ${item.pastConflict.basePct}%]` : ''}`;
    lines.push(detailed
      ? `- ${item.title}: ${item.status || item.fit} [${item.basis.join(', ')}]. 인과: ${item.chain.join(' → ')}. 강해지는 쪽: ${item.impact.firmer}; 약해지는 쪽: ${item.impact.weaker}${item.impact.mixed ? `; 혼재: ${item.impact.mixed}` : ''}. 시장 가격: ${item.pricing.text.replace(/\.$/, '')}. ${evidence} 확인 일정: ${item.triggers.map((t) => `${t.when} — ${t.text}`).join('; ') || '일정 없음(시장 지표로 확인)'}. 선택지: ${Object.entries(item.choices).map(([key, text]) => `${CHOICES[key]} — ${text}`).join(' / ')}${side}${item.checks?.length ? ` 더 확인할 것(참고): ${item.checks.join('; ')}.` : ''}${!frame && item.invalidation?.length ? ` 이 읽기가 빗나가는 조건: ${item.invalidation.join('; ')}.` : ''}`
      // The one-line branches carried no past frequency, so the reading said "과거 빈도와 표본 수는
      // 제공되지 않아" while the screen showed 138 cases — the count line is kept short but present.
      : `- ${item.title}: ${item.status || item.fit}. 인과: ${item.chain.join(' → ')}. 과거 빈도: ${pastLine(item)}. 시장 가격: ${item.pricing.tone === 'same' ? '이 시나리오 쪽' : item.pricing.tone === 'against' ? '반대쪽' : item.pricing.tone === 'neutral' ? '중립' : '보류'}. 이 시나리오라면 ${CHOICE_WORDS.favored}(비용 가설): ${item.favored.map((key) => CHOICES[key]).join(', ')}${item.pastConflict ? ' (과거 표본과 어긋남)' : ''}`);
  }
  const macroLog = macroTransitions(state);
  if (macroLog.length) lines.push(`최근 변화(자동 기록): ${macroLog.slice(-6).map((t) => `${String(t.at).slice(5, 10)} ${t.text}`).join(' / ')}`);
  if (state?.eventOutcomes?.length) lines.push(`지난 발표 판정(자동): ${state.eventOutcomes.slice(-4).map((e) => `${e.name} ${e.period}: ${e.actualText} → ${e.matched.length ? `${e.matched.map((m) => m.title).join('·')} 기준 충족` : '어느 시나리오의 기준도 아님'}`).join(' / ')}`);
  lines.push('규칙: 조건 충족 수와 축 상태는 지금 상태의 묘사이지 가능성·우위의 근거가 아니다. 가능성이나 우위를 말할 때 근거는 기저율·표본 수가 붙은 과거 빈도, 시장 가격 방향, 이름을 밝힌 비용 가설뿐이며 %·확률 숫자를 만들지 마라. 선택지별 기회비용과 ' + CHOICE_WORDS.favored + '은 말하되, 가격·수량·시점·특정 종목 매매 지시는 하지 말고 세부 선별은 차트·기업·테마·스크리너 화면에서 사용자가 하도록 안내하라.');
  return lines.join('\n');
}
