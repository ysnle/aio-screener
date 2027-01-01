import type { JoinedScreenerRow } from './screener-columns';

export function resultPopulation(rows: JoinedScreenerRow[], profitableOnly: boolean) {
  const visible = profitableOnly ? rows.filter(({stock}) => {
    const margin = stock.netMargin;
    return typeof margin === 'number' && Number.isFinite(margin) && margin > 0;
  }) : rows;
  return { joinedRows: visible, qualityBreadth: summarize(visible) };
}

function summarize(rows: JoinedScreenerRow[]) {
  let measured = 0;
  let profitable = 0;
  let lossMaking = 0;
  let fcfMeasured = 0;
  let fcfPositive = 0;
  let operatingMeasured = 0;
  let operatingPositive = 0;
  for (const r of rows) {
    if (Number.isFinite(r.stock.opMargin)) {
      operatingMeasured++;
      if (r.stock.opMargin! > 0) operatingPositive++;
    }
    const margin = r.stock.netMargin;
    if (margin != null && Number.isFinite(margin)) {
      measured += 1;
      if (margin > 0) profitable += 1;
      else if (margin < 0) lossMaking += 1;
    }
    const fcf = r.stock.fcfMargin;
    if (typeof fcf === 'number' && Number.isFinite(fcf)) {
      fcfMeasured += 1;
      if (fcf > 0) fcfPositive += 1;
    }
  }
  const profitablePct = measured > 0 ? Math.round((profitable / measured) * 1000) / 10 : null;
  const lossPct = measured > 0 ? Math.round((lossMaking / measured) * 1000) / 10 : null;
  return { measured, profitable, lossMaking, profitablePct, lossPct, fcfMeasured, fcfPositive, operatingMeasured, operatingPositive };
}
