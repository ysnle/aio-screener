export interface RebalanceHoldingInput {
  readonly symbol: string;
  readonly currentValue: number;
  readonly currentPriceDisplay: number | null;
}

export interface RebalanceRowResult {
  readonly symbol: string;
  readonly currentValue: number;
  readonly currentWeightPct: number;
  readonly targetWeightPct: number;
  readonly deltaWeightPp: number;
  readonly deltaAmount: number;
  readonly estimatedShares: number | null;
}

export interface RebalanceCalculation {
  readonly totalEquity: number;
  readonly targetSumPct: number;
  readonly remainingPct: number;
  readonly isValidSum: boolean;
  readonly rows: readonly RebalanceRowResult[];
  readonly cashCurrentPct: number;
  readonly cashTargetPct: number;
  readonly cashDeltaAmount: number;
}

/**
 * Pure arithmetic calculator for user-entered target portfolio weights.
 * Computes exact currency and approximate share deltas from current equity without making recommendations.
 */
export function computeTargetWeightRebalance(params: {
  readonly totalEquity: number;
  readonly cashBase: number;
  readonly items: readonly RebalanceHoldingInput[];
  readonly targetWeightsPct: Readonly<Record<string, number>>;
  readonly targetCashPct: number;
}): RebalanceCalculation | null {
  const { totalEquity, cashBase, items, targetWeightsPct, targetCashPct } = params;
  if (!(totalEquity > 0) || !Number.isFinite(totalEquity)) return null;

  const safeCash = Number.isFinite(cashBase) && cashBase >= 0 ? cashBase : 0;
  const safeCashTarget = Number.isFinite(targetCashPct) && targetCashPct >= 0 ? targetCashPct : 0;
  let targetSum = safeCashTarget;

  const rows: RebalanceRowResult[] = items.map((item) => {
    const val = Number.isFinite(item.currentValue) && item.currentValue >= 0 ? item.currentValue : 0;
    const currentWeightPct = (val / totalEquity) * 100;
    const rawTarget = targetWeightsPct[item.symbol];
    const targetWeightPct =
      typeof rawTarget === 'number' && Number.isFinite(rawTarget) && rawTarget >= 0
        ? rawTarget
        : currentWeightPct;
    targetSum += targetWeightPct;
    const deltaWeightPp = targetWeightPct - currentWeightPct;
    const targetAmount = (targetWeightPct / 100) * totalEquity;
    const deltaAmount = targetWeightPct === currentWeightPct ? 0 : targetAmount - val;
    const estimatedShares =
      item.currentPriceDisplay !== null && item.currentPriceDisplay > 0
        ? deltaAmount / item.currentPriceDisplay
        : null;
    return {
      symbol: item.symbol,
      currentValue: val,
      currentWeightPct: Math.round(currentWeightPct * 10) / 10,
      targetWeightPct: Math.round(targetWeightPct * 10) / 10,
      deltaWeightPp: Math.round(deltaWeightPp * 10) / 10,
      deltaAmount,
      estimatedShares,
    };
  });

  const cashCurrentPct = (safeCash / totalEquity) * 100;
  const cashDeltaAmount = safeCashTarget === cashCurrentPct ? 0 : (safeCashTarget / 100) * totalEquity - safeCash;
  const roundedSum = Math.round(targetSum * 10) / 10;
  const remainingPct = Math.round((100 - roundedSum) * 10) / 10;

  return {
    totalEquity,
    targetSumPct: roundedSum,
    remainingPct,
    isValidSum: Math.abs(100 - targetSum) < 1e-8,
    rows,
    cashCurrentPct: Math.round(cashCurrentPct * 10) / 10,
    cashTargetPct: Math.round(safeCashTarget * 10) / 10,
    cashDeltaAmount,
  };
}
