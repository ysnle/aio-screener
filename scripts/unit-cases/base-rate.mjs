// Base-rate records: a figure needs its sample count and its outcome definition, or there is no record; the rally stages
// carry only records that pass, and a reading's stage picks them.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export default async function run({ load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(msg); };
  const { baseRate, baseRateRow, baseRateFactLine } = await load('src/domain/shared/base-rate.js');
  const { RALLY_STAGE_BASE_RATES, rallyStageBaseRates, rallyBaseRateFactLines } = await load('src/domain/market/regime/rally-base-rates.js');

  const vix = { id: '2111350526986313813', event: 'VIX 하루 +20% 이상 급등', outcome: '다음 거래일 S&P 500 시가→장중 고가 +0.5% 이상(종가 아님)', period: '1996~2026-06', cases: 117, sharePct: 75, subperiods: [{ period: '2020년 이후', cases: 36, sharePct: 86 }] };
  ok(baseRate(vix)?.subperiods.length === 1, 'v60.71 a record with sample, outcome and period stands, its sub-period beside it');
  ok(baseRate({ ...vix, cases: undefined }) === null, 'v60.71 a share without its sample count is no record');
  ok(baseRate({ ...vix, outcome: '' }) === null, 'v60.71 a share without its outcome definition is no record');
  ok(baseRate({ ...vix, subperiods: [{ period: '2020년 이후', sharePct: 86 }] }) === null, 'v60.71 a sub-period without its own sample count drops the record');
  ok(baseRate({ ...vix, sharePct: undefined, hits: 140 }) === null, 'v60.71 more hits than cases is no record');
  const row = baseRateRow(baseRate(vix));
  ok(/117회 중 75% \(1996~2026-06\)/.test(row[1]) && /2020년 이후 36회 중 86%/.test(row[1]) && /종가 아님/.test(row[1]), `v60.71 the row says the outcome, both samples and periods: ${row[1]}`);
  ok(/^기저율\(원문 집계, 판정에 쓰지 않음\)/.test(baseRateFactLine(baseRate(vix))), 'v60.71 the AI fact line says the figure is the source count and not the verdict');

  const all = Object.values(RALLY_STAGE_BASE_RATES).flat();
  ok(all.length >= 4 && all.every((record) => record.cases > 0 && record.outcome && record.period), 'v60.71 every stage record carries a sample, an outcome and a period');
  ok(rallyStageBaseRates({ phase: 'attempt' }).length === RALLY_STAGE_BASE_RATES.attempt.length && rallyStageBaseRates(null).length === 0, 'v60.71 the reading\'s stage picks its records; none outside a rally reading');
  ok(rallyBaseRateFactLines({ phase: 'confirmed' }).length === 0, 'v60.71 a stage with no counted record says nothing');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  await run({ root, load: (rel) => import(pathToFileURL(path.join(root, rel)).href), fail: (msg) => { throw new Error(msg); } });
  console.log('unit-cases base-rate: PASS');
}
