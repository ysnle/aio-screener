import { isFiniteNumber, type IsoDay } from '@aio/contracts';
import { THRESHOLDS } from '../rules/thresholds';

export type GrowthDirection = 'solid' | 'slowdown' | 'unknown';
export type InflationDirection = 'rising' | 'cooling' | 'mixed' | 'unknown';
export type MacroQuadrant =
  | 'goldilocks'      // 견조 + 둔화
  | 'reflation'       // 견조 + 상승
  | 'disinflationary_slowdown' // 둔화 + 둔화
  | 'stagflation'     // 둔화 + 상승
  | 'unplotted';

export interface MacroQuadrantInputs {
  readonly asOf: IsoDay | null;
  readonly sahmGapPp: number | null;
  readonly payroll3mAvgK: number | null;
  readonly payrollPrior3mAvgK: number | null;
  readonly corePceYoyPct: number | null;
  readonly corePce3mAnnPct: number | null;
  readonly coreCpiYoyPct: number | null;
  readonly coreCpi3mAnnPct: number | null;
  readonly priorInflationLatch?: 'rising' | 'cooling' | null;
}

export interface MacroQuadrantResult {
  readonly asOf: IsoDay | null;
  readonly growth: GrowthDirection;
  readonly inflation: InflationDirection;
  readonly inflationLevel: 'at_target' | 'above_target' | 'high' | 'unknown';
  readonly quadrant: MacroQuadrant;
  readonly label: string;
  readonly boundaryWarnings: readonly string[];
}

function classifySingleInflationPace(
  yoy: number | null,
  ann3m: number | null,
  priorLatch: 'rising' | 'cooling' | null,
): 'rising' | 'cooling' | 'hold' | 'unknown' {
  const I = THRESHOLDS.inflation;
  if (!isFiniteNumber(yoy) || !isFiniteNumber(ann3m)) return 'unknown';
  const diff = ann3m - yoy;
  if (diff >= I.reaccelPp) return 'rising';
  if (diff <= -I.reaccelPp) return 'cooling';
  if (priorLatch === 'rising' && diff > I.holdPp) return 'rising';
  if (priorLatch === 'cooling' && diff < -I.holdPp) return 'cooling';
  return 'hold';
}

/**
 * Pure Growth × Inflation 2×2 quadrant classifier.
 * Never guesses a quadrant inside dead bands or when either axis is unresolved ('unplotted').
 */
export function classifyMacroQuadrant(inputs: MacroQuadrantInputs): MacroQuadrantResult {
  const G = THRESHOLDS.growth;
  const I = THRESHOLDS.inflation;
  const warnings: string[] = [];

  // Growth axis
  let growth: GrowthDirection = 'unknown';
  const sahm = isFiniteNumber(inputs.sahmGapPp) ? inputs.sahmGapPp : null;
  const pay3 = isFiniteNumber(inputs.payroll3mAvgK) ? inputs.payroll3mAvgK : null;
  const payPrev = isFiniteNumber(inputs.payrollPrior3mAvgK) ? inputs.payrollPrior3mAvgK : null;
  const payrollDrop = pay3 !== null && payPrev !== null ? payPrev - pay3 : null;
  const nearPayrollCut =
    payrollDrop !== null && Math.abs(payrollDrop - G.payrollSlowdownK) < G.payrollSlowdownK / 2;

  if (nearPayrollCut) warnings.push('payroll_near_slowdown_cut');

  if (sahm !== null && sahm >= G.sahmWatchAt) {
    growth = 'slowdown';
  } else if (pay3 !== null && pay3 < G.payrollStallK) {
    growth = 'slowdown';
  } else if (payrollDrop !== null && payrollDrop > G.payrollSlowdownK && !nearPayrollCut) {
    growth = 'slowdown';
  } else if (
    !nearPayrollCut &&
    sahm !== null &&
    sahm < G.sahmWatchAt &&
    payrollDrop !== null &&
    payrollDrop <= G.payrollSlowdownK &&
    pay3 !== null &&
    pay3 >= G.payrollSolidK
  ) {
    growth = 'solid';
  }

  // Inflation level
  const pceYoy = isFiniteNumber(inputs.corePceYoyPct) ? inputs.corePceYoyPct : null;
  const inflationLevel: MacroQuadrantResult['inflationLevel'] =
    pceYoy === null
      ? 'unknown'
      : pceYoy >= I.missPct
        ? 'high'
        : pceYoy > I.nearTargetPct
          ? 'above_target'
          : 'at_target';

  // Inflation pace (both Core PCE and Core CPI must agree)
  const priorLatch = inputs.priorInflationLatch ?? null;
  const pcePace = classifySingleInflationPace(pceYoy, inputs.corePce3mAnnPct, priorLatch);
  const cpiPace = classifySingleInflationPace(inputs.coreCpiYoyPct, inputs.coreCpi3mAnnPct, priorLatch);

  if (pceYoy !== null && isFiniteNumber(inputs.corePce3mAnnPct)) {
    const gap = Math.abs(Math.abs(inputs.corePce3mAnnPct - pceYoy) - I.reaccelPp);
    if (gap < I.edgePp) warnings.push('pce_near_edge');
  }
  if (isFiniteNumber(inputs.coreCpiYoyPct) && isFiniteNumber(inputs.coreCpi3mAnnPct)) {
    const gap = Math.abs(Math.abs(inputs.coreCpi3mAnnPct - inputs.coreCpiYoyPct) - I.reaccelPp);
    if (gap < I.edgePp) warnings.push('cpi_near_edge');
  }

  let inflation: InflationDirection = 'unknown';
  if (pcePace === 'rising' && cpiPace === 'rising') inflation = 'rising';
  else if (pcePace === 'cooling' && cpiPace === 'cooling') inflation = 'cooling';
  else if ((pcePace === 'rising' && cpiPace === 'cooling') || (pcePace === 'cooling' && cpiPace === 'rising')) {
    inflation = 'mixed';
  }

  let quadrant: MacroQuadrant = 'unplotted';
  let label = '판정 보류';
  if (growth === 'solid' && inflation === 'cooling') {
    quadrant = 'goldilocks';
    label = '성장 견조 · 물가 둔화';
  } else if (growth === 'solid' && inflation === 'rising') {
    quadrant = 'reflation';
    label = '성장 견조 · 물가 상승';
  } else if (growth === 'slowdown' && inflation === 'cooling') {
    quadrant = 'disinflationary_slowdown';
    label = '성장 둔화 · 물가 둔화';
  } else if (growth === 'slowdown' && inflation === 'rising') {
    quadrant = 'stagflation';
    label = '성장 둔화 · 물가 상승';
  }

  return {
    asOf: inputs.asOf,
    growth,
    inflation,
    inflationLevel,
    quadrant,
    label,
    boundaryWarnings: warnings,
  };
}

export interface CrossAssetInputs {
  readonly us10yDelta20dBp: number | null;
  readonly hyOasDelta20dBp: number | null;
  readonly oilDelta20dPct: number | null;
  readonly dxyDelta20dPct: number | null;
  readonly usdKrwDelta20dPct: number | null;
  readonly spxDelta20dPct?: number | null;
}

export type SignalTone = 'favorable' | 'neutral' | 'burden' | 'unknown';

export interface CrossAssetSignalItem {
  readonly id: 'us10y' | 'credit_oas' | 'oil' | 'dxy' | 'usdkrw';
  readonly value: number | null;
  readonly unit: 'bp' | 'pct';
  readonly tone: SignalTone;
  readonly summary: string;
}

export interface CrossAssetEvaluation {
  readonly signals: readonly CrossAssetSignalItem[];
  readonly regimeTag: 'risk_off' | 'inflation_pressure' | 'growth_scare' | 'benign' | 'mixed' | 'insufficient';
}

export function evaluateCrossAssetSignals(inputs: CrossAssetInputs): CrossAssetEvaluation {
  const X = THRESHOLDS.crossAsset;
  const C = THRESHOLDS.credit;
  const O = THRESHOLDS.oil;
  const D = THRESHOLDS.dollar;
  const F = THRESHOLDS.fx;

  const y10 = isFiniteNumber(inputs.us10yDelta20dBp) ? inputs.us10yDelta20dBp : null;
  const oas = isFiniteNumber(inputs.hyOasDelta20dBp) ? inputs.hyOasDelta20dBp : null;
  const oil = isFiniteNumber(inputs.oilDelta20dPct) ? inputs.oilDelta20dPct : null;
  const dxy = isFiniteNumber(inputs.dxyDelta20dPct) ? inputs.dxyDelta20dPct : null;
  const krw = isFiniteNumber(inputs.usdKrwDelta20dPct) ? inputs.usdKrwDelta20dPct : null;
  const spx = isFiniteNumber(inputs.spxDelta20dPct) ? inputs.spxDelta20dPct : null;

  const signals: CrossAssetSignalItem[] = [
    {
      id: 'us10y',
      value: y10,
      unit: 'bp',
      tone: y10 === null ? 'unknown' : y10 >= THRESHOLDS.rates.move20dBp ? 'burden' : Math.abs(y10) <= X.rate20dBp ? 'favorable' : 'neutral',
      summary: y10 === null ? '자료 없음' : y10 >= THRESHOLDS.rates.move20dBp ? '20거래일 급등' : y10 <= -X.rate20dBp ? '20거래일 하락' : '변동 제한',
    },
    {
      id: 'credit_oas',
      value: oas,
      unit: 'bp',
      tone:
        oas === null
          ? 'unknown'
          : oas >= C.widen20dBp * C.stress20dMultiple
            ? 'burden'
            : oas >= C.widen20dBp
              ? 'neutral'
              : oas <= -C.calm5dBp
                ? 'favorable'
                : 'neutral',
      summary: oas === null ? '자료 없음' : oas >= C.widen20dBp ? '스프레드 확대' : oas <= -C.calm5dBp ? '스프레드 축소' : '안정',
    },
    {
      id: 'oil',
      value: oil,
      unit: 'pct',
      tone: oil === null ? 'unknown' : oil >= O.rise20dPct ? 'burden' : oil <= O.fall20dPct ? 'favorable' : 'neutral',
      summary: oil === null ? '자료 없음' : oil >= O.rise20dPct ? '원가·물가 압력' : oil <= O.fall20dPct ? '하락 안정' : '보합권',
    },
    {
      id: 'dxy',
      value: dxy,
      unit: 'pct',
      tone: dxy === null ? 'unknown' : dxy >= D.rise20dPct ? 'burden' : dxy <= D.fall20dPct ? 'favorable' : 'neutral',
      summary: dxy === null ? '자료 없음' : dxy >= D.rise20dPct ? '달러 강세' : dxy <= D.fall20dPct ? '달러 약세' : '횡보',
    },
    {
      id: 'usdkrw',
      value: krw,
      unit: 'pct',
      tone: krw === null ? 'unknown' : krw >= F.krwMove20dPct ? 'burden' : Math.abs(krw) <= F.krwFlatPct ? 'favorable' : 'neutral',
      summary: krw === null ? '자료 없음' : krw >= F.krwMove20dPct ? '원화 약세(환율↑)' : krw <= -F.krwMove20dPct ? '원화 강세(환율↓)' : '안정',
    },
  ];

  const knownCount = signals.filter((s) => s.tone !== 'unknown').length;
  if (knownCount < 3) return { signals, regimeTag: 'insufficient' };

  const riskOff = (oas !== null && oas >= C.widen20dBp) && (dxy !== null && dxy >= X.dollar20dPct);
  const inflationPressure = (oil !== null && oil >= X.oil20dPct) && (y10 !== null && y10 >= X.rate20dBp);
  const growthScare = (y10 !== null && y10 <= -X.rate20dBp) && (spx !== null && spx <= THRESHOLDS.rates.growthScareSpx20dPct);
  const burdens = signals.filter((s) => s.tone === 'burden').length;
  const favorables = signals.filter((s) => s.tone === 'favorable').length;

  let regimeTag: CrossAssetEvaluation['regimeTag'] = 'mixed';
  if (growthScare) regimeTag = 'growth_scare';
  else if (riskOff) regimeTag = 'risk_off';
  else if (inflationPressure) regimeTag = 'inflation_pressure';
  else if (burdens === 0 && favorables >= 2) regimeTag = 'benign';

  return { signals, regimeTag };
}
