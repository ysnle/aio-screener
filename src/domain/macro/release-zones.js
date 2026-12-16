// v59.69 (owner 2026-11-03, "사용자가 어떻게 해석하고 판단해야 하는지 기준"): how to read each scheduled release —
// the value bands that are good, neutral, a burden or bad for stocks, and the latest value placed in its band.
// The cut points are the scenario triggers' own (macro-crossroads.js: softland core MoM <= 0.2, reheat >= 0.4,
// payrolls 7.5만~20만 softland, 5만~7.5만 cooling, < 5만 + 실업률 +0.2%p slowdown, >= 20만 hot, retail >= +0.5% hot),
// so the band a number lands in and the scenario it moves agree.
//
// "Bad news is good news" holds only while inflation is the constraint: with core PCE above 2.5% a hot jobs report
// delays cuts (a burden); once inflation is near target the same report is growth, read as good. Too cold is bad in
// both regimes — a cut that arrives because earnings are falling does not lift stocks.
import { monthChangeAt, seriesOf, yoySeries } from './macro-read.js';
import { releaseActuals } from '../scenarios/macro-crossroads.js';
import { policyCycle } from './macro-signals.js';
import { RULES } from '../rules/thresholds.js';

const INFLATION_FIRST_ABOVE = 2.5; // core PCE YoY, %

// the reads follow the policy cycle (macro-signals policyCycle, the 물가 chapter and axis read the
// same one). After the 9/17 hike the CPI and PCE bands still printed '끈적함 · 인하 기대가 줄어듭니다'; in a hiking cycle the
// question a hot print answers is how high and how long, not how soon a cut comes. Bands and tones are unchanged.
const PRICE_ZONES = (hiking = false) => [
  { below: 0.2, tone: 'good', label: '둔화', read: hiking ? '추가 인상 압력이 줄어듭니다' : '금리 인하 여지가 커집니다' },
  { below: 0.3, tone: 'neutral', label: '조금 높음', read: '목표보다 조금 높아 금리 경로는 그대로입니다' },
  { below: 0.4, tone: 'burden', label: '끈적함', read: hiking ? '높은 금리가 더 오래 갑니다' : '인하 기대가 줄어듭니다' },
  { below: Infinity, tone: 'bad', label: '재가속', read: hiking ? '추가 인상 압력이 커집니다' : '금리가 다시 오를 수 있습니다' }
];

// The payroll cut points are the registry's one-month print lines (RULES.payrollPrintK), not literals of their own.
const JOB = RULES.payrollPrintK;
const JOB_ZONES = (inflationFirst, hiking = false) => [
  { below: JOB.cold, tone: 'bad', label: '급랭', read: hiking ? '긴축이 끝날 수 있어도 이익 걱정이 앞섭니다(경기 침체 경계)' : '인하는 빨라져도 이익 걱정이 앞섭니다(경기 침체 경계)' },
  { below: JOB.slow, tone: 'neutral', label: '둔화', read: hiking ? '추가 인상 압력은 줄지만 둔화가 이어지는지 봐야 합니다' : '인하 기대는 커지지만 둔화가 이어지는지 봐야 합니다' },
  { below: JOB.hot, tone: 'good', label: '완만', read: '물가 부담 없이 경기가 버티는 구간입니다' },
  inflationFirst
    ? { below: Infinity, tone: 'burden', label: '과열', read: hiking ? '물가가 목표보다 높은 동안에는 추가 인상 압력이 커져 부담입니다' : '물가가 목표보다 높은 동안에는 인하가 늦어져 부담입니다' }
    : { below: Infinity, tone: 'good', label: '강함', read: '물가가 목표 부근이라 강한 고용은 성장으로 읽힙니다' }
];

const RETAIL_HOT = 0.5;
const RETAIL_ZONES = (_inflationFirst, hiking = false) => [
  { below: -0.5, tone: 'bad', label: '소비 위축', read: '소비 관련 기업의 매출에 부담이 될 수 있습니다' },
  { below: -0.05, tone: 'neutral', label: '감소', read: '한 달 감소만으로 소비 위축이 이어진다고 보기는 어렵습니다' },
  { below: 0.05, tone: 'neutral', label: '보합', read: '판매액은 전월과 비슷합니다. 물가 변화가 포함돼 실제 구매량이 같았다는 뜻은 아닙니다' },
  { below: RETAIL_HOT, tone: 'good', label: '증가', read: '판매액이 늘었습니다. 가격 상승과 판매량 증가를 구분해야 합니다' },
  { below: Infinity, tone: 'burden', label: '과열', read: hiking ? '수요 물가로 번지면 높은 금리가 더 오래 갑니다' : '수요 물가로 번지면 인하가 늦어집니다' }
];

const RELEASES = Object.freeze({
  'us-cpi': { name: '소비자물가(CPI)', measure: '근원 CPI 전월 대비', unit: '%', digits: 2, range: [-0.1, 0.6], value: (a) => a.coreMoM, zones: (_first, hiking) => PRICE_ZONES(hiking) },
  'us-pce': { name: 'PCE 물가', measure: '근원 PCE 전월 대비', unit: '%', digits: 2, range: [-0.1, 0.6], value: (a) => a.coreMoM, zones: (_first, hiking) => PRICE_ZONES(hiking) },
  'us-nfp': { name: '고용보고서', measure: '비농업 일자리 증감', unit: '천 명', digits: 0, range: [-50, 300], value: (a) => a.payroll, zones: JOB_ZONES },
  'us-retail': { name: '소매판매', measure: '소매판매 전월 대비 (명목)', unit: '%', digits: 1, range: [-1.5, 1.5], value: (a) => a.mom, zones: RETAIL_ZONES }
});

/** Core PCE year over year, and whether inflation is the constraint the market reads every release through. */
export function inflationRegime(macroHistory) {
  const yoy = yoySeries(seriesOf(macroHistory, 'corePceIndex'));
  const latest = yoy[yoy.length - 1] || null;
  if (!latest) return null;
  return { corePceYoY: latest.value, date: latest.date, inflationFirst: latest.value > INFLATION_FIRST_ABOVE };
}

const zoneOf = (zones, value) => zones.find((zone) => value < zone.below) || zones[zones.length - 1];

/**
 * One release's reading frame: its bands (with their numeric edges inside the drawn range), the latest value and the
 * band it fell in. A jobs report whose unemployment rate rose 0.2%p or more reads as 급랭 when payrolls are also under
 * the slow line; with solid payrolls the payroll band stays and the read names the rise.
 */
export function releaseZones(id, macroHistory, { actuals = null, regime = undefined } = {}) {
  const spec = RELEASES[id];
  if (!spec) return null;
  const frame = regime === undefined ? inflationRegime(macroHistory) : regime;
  const inflationFirst = frame ? frame.inflationFirst : true;
  const hiking = policyCycle(seriesOf(macroHistory, 'fedTargetUpper')).hiking;
  const zones = spec.zones(inflationFirst, hiking);
  const [lo, hi] = spec.range;
  let from = lo;
  const bands = zones.map((zone) => {
    const to = Math.min(hi, zone.below);
    const band = { ...zone, from, to };
    from = to;
    return band;
  }).filter((band) => band.to > band.from);
  const actual = (actuals || releaseActuals(macroHistory))[id] || null;
  const raw = actual && spec.value(actual) != null ? Number(spec.value(actual)) : NaN;
  const value = Number.isFinite(raw) ? raw : null;
  let now = value == null ? null : zoneOf(zones, value);
  // The slowdown trigger needs both halves (macro-crossroads: payrolls under the cold line and unemployment +0.2%p);
  // the band is 급랭 only when the print is under the slow line too, else the payroll band stays and names the rate.
  if (id === 'us-nfp' && now && actual?.unempDelta != null && actual.unempDelta >= 0.2 - 1e-9) {
    now = value < JOB.slow ? zones[0] : { ...now, read: `${now.read} — 다만 실업률이 ${actual.unempDelta.toFixed(1)}%p 올라 다음 달 일자리와 함께 봅니다` };
  }
  // a nominal retail print in 과열 that is mostly price (same-month headline CPI) says so — +0.8%
  // with CPI +0.65% is about +0.1% real, not demand overheating.
  if (id === 'us-retail' && now?.label === '과열' && actual?.period) {
    // The previous calendar month only: with a month missing the change would span two months.
    const cpiMoM = monthChangeAt(seriesOf(macroHistory, 'cpiIndex'), actual.period);
    if (cpiMoM != null && value - cpiMoM < RETAIL_HOT) now = { ...now, read: `명목으로는 과열 구간이지만 같은 달 소비자물가(+${cpiMoM.toFixed(2)}%)를 빼면 실질 약 ${value - cpiMoM >= 0 ? '+' : ''}${(value - cpiMoM).toFixed(1)}%라 수요 과열보다 가격 효과가 큽니다` };
  }
  return {
    id, name: spec.name, measure: spec.measure, unit: spec.unit, digits: spec.digits, range: spec.range, bands,
    latest: value == null ? null : { value, period: actual.period, tone: now.tone, label: now.label, read: now.read },
    regime: frame
  };
}
