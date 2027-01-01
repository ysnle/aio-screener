import { expect, it } from 'vitest';
import { resultPopulation } from './result-population';
import type { JoinedScreenerRow } from './screener-columns';

it('does not combine positive operating income with positive net income', () => {
  const rows = [
    {stock:{opMargin:20,netMargin:-5,fcfMargin:null}},
    {stock:{opMargin:null,netMargin:10,fcfMargin:0}},
    {stock:{opMargin:5,netMargin:null,fcfMargin:6}},
  ] as JoinedScreenerRow[];
  expect(resultPopulation(rows,false).qualityBreadth).toMatchObject({
    measured:2,profitable:1,lossMaking:1,operatingPositive:2,operatingMeasured:2,fcfPositive:1,fcfMeasured:2,
  });
  const filtered = resultPopulation(rows,true);
  expect(filtered.joinedRows).toEqual([rows[1]]);
  expect(filtered.qualityBreadth).toMatchObject({measured:1,profitable:1,operatingMeasured:0,fcfPositive:0});
  expect(resultPopulation(rows.slice(2),true).joinedRows).toHaveLength(0);
});
