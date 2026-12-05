// The screener's validation line under doubled cost: the principles article's rejection step (an edge that disappears
// when the cost is doubled is unlikely to survive), read from the same per-rebalance record the 사후 검증 tab draws.
// Invented rebalances only.
export default async function run({ load, fail }) {
  const { costStressRead, COST_STRESS_MULTIPLIER } = await load('src/domain/screener/validation-summary.js');
  const { readValidationState } = await load('src/ui/components/screener-validation.js');

  if (COST_STRESS_MULTIPLIER !== 2) fail(`v60.72 the stress multiplier is the article's two, got ${COST_STRESS_MULTIPLIER}`);
  // gross − 2 × cost per rebalance: 1.0 − 0.4 = 0.6, −0.5 − 0.6 = −1.1, 0.2 − 0.4 = −0.2.
  const points = [
    { date: '2026-03-02', gross: -0.5, cost: 0.3 },
    { date: '2026-02-02', gross: 1.0, cost: 0.2 },
    { date: '2026-04-01', gross: 0.2, cost: 0.2 }
  ];
  const read = costStressRead(points, { costBps: 20 });
  if (read.from !== '2026-02-02' || read.to !== '2026-04-01' || read.samples !== 3) fail(`v60.72 the stress read names its own sample and period in date order: ${JSON.stringify(read)}`);
  if (Math.abs(read.mean - (0.6 - 1.1 - 0.2) / 3) > 1e-9 || read.wins !== 1) fail(`v60.72 the doubled-cost spread is gross − 2 × that date's cost: ${read.mean}, wins ${read.wins}`);
  if (read.costBps !== 40) fail(`v60.72 the doubled one-way cost is 2 × the record's bps: ${read.costBps}`);
  if (read.distinguishable || read.leads !== null) fail('v60.72 three rebalances cannot decide a lead under doubled cost');
  if (costStressRead([{ date: '2026-02-02', gross: 1 }]) !== null) fail('v60.72 without a per-date cost there is no doubled-cost read');

  // Twelve rebalances that all lead by far after doubled cost pass the same |t| rule and read 앞섬 유지.
  const steady = Array.from({ length: 12 }, (_, i) => ({ date: `2026-${String(i + 1).padStart(2, '0')}-01`, gross: 3 + (i % 3) * 0.1, cost: 0.3 }));
  const strong = costStressRead(steady);
  if (!strong.distinguishable || strong.leads !== true) fail(`v60.72 a steady lead over 12 rebalances survives doubled cost: ${JSON.stringify(strong)}`);

  // The validation state carries it and its sentence states the period, the sample and 판단 불가 below the rule.
  const backtest = {
    rebalancesCounted: 3, quantileSpreadNet: 0.03, netHitRate: 66.7, executionModel: { transactionCostBps: 20 },
    spreadDates: points.map((p) => p.date), quantileSpreadByDate: points.map((p) => p.gross), transactionCostByDate: points.map((p) => p.cost),
    quantileSpreadNetByDate: points.map((p) => p.gross - p.cost), topQuintileMeanByDate: [1, 1, 1], bottomQuintileMeanByDate: [0, 0, 0]
  };
  const state = readValidationState({ metadata: { backtest }, root: {} });
  if (state.costStress?.samples !== 3 || !/비용 두 배\(편도 0\.4%\)면 2026-02-02~2026-04-01 3회 시점 평균 -0\.23%p, 상위가 앞선 것 1회, 판단 불가/.test(state.sentence)) fail(`v60.72 the validation sentence carries the doubled-cost line: ${state.sentence}`);
}
