// One record per screener row for what the table row and the inspector both say about it (review A-13, A-09):
//   - the lead score: the factor percentile (0–100) and the set it is a percentile of — the market's ranked rows;
//   - the overall order and what it is ordered by (the unrounded composite, i.e. the percentile's own order), which is a
//     different list from the table's current sort;
//   - the caution count: the model contrary checks of a row the top-pick gate holds (top-pick-gate.js — under its 200-day
//     line, a five-session break, or those two unchecked). A row the gate does not hold has no caution count; its checks
//     are listed in the inspector's detail as checks, not counted as 주의 신호;
//   - the rank's evidence share: the weighted share of the factors the composite actually used (factor-ranks.js
//     factorCoverage), the one coverage figure the screen quotes.
// The row cell and the inspector read this record, so the two cannot print different counts or coverage for one stock.
import { topPickGate } from './top-pick-gate.js';
import { MARKET_LABELS, screenerMarket } from '../instruments/listing-market.js';
import { finiteNumber as finite } from '../shared/number.js';

const unrankedStatus = (row) => row?.screenStatus === 'unavailable' || row?.screenStatus === 'rejected';

/** { percentile, ordinal, rankedCount, market, marketLabel, caution: { held, count, hits, reasons }, evidencePct }. */
export function screenerRowRecord(row, { rankedCount = null, hold = false } = {}) {
  const gate = topPickGate(row || {});
  const market = screenerMarket(row);
  const ranked = !hold && !unrankedStatus(row);
  const coverage = finite(row?.factorCoverage);
  const count = gate.held ? gate.contraryCount : 0;
  return Object.freeze({
    percentile: ranked ? finite(row?.rank) : null,
    ordinal: ranked ? finite(row?.overallRank) : null,
    rankedCount: finite(rankedCount),
    market,
    marketLabel: MARKET_LABELS[market] || market || '',
    caution: Object.freeze({ held: gate.held, count, hits: count ? gate.hits : Object.freeze([]), reasons: gate.reasons }),
    evidencePct: coverage == null ? null : Math.round(Math.max(0, Math.min(1, coverage)) * 100)
  });
}

/** The rank basis in one phrase: "백분위 97 · 미국 819종목 중 22위" — the score, then the set and the place in it. */
export function rankBasisText(record) {
  if (!record || record.percentile == null) return '순위 계산 보류';
  const place = record.ordinal == null ? '' : record.rankedCount ? ` · ${record.marketLabel} ${record.rankedCount}종목 중 ${record.ordinal}위` : ` · ${record.marketLabel} ${record.ordinal}위`;
  return `백분위 ${Math.round(record.percentile)}${place}`;
}

/** "주의 신호 N개" for a held row with checks, else ''. */
export function cautionText(record) {
  return record?.caution?.count > 0 ? `주의 신호 ${record.caution.count}개` : '';
}

/** "순위 근거 N%" — the share of the weighted factor evidence the composite used, else ''. */
export function evidenceText(record) {
  return record?.evidencePct == null ? '' : `순위 근거 ${record.evidencePct}%`;
}

/** The factor bars' weighted average and each bar's part of it: { average, parts: [{ key, score, share, part }] }.
 *  This is the 0–100 bars averaged by the applied weights — an intermediate figure, not the percentile: the percentile is
 *  the place of the (z-score) composite among the market's ranked rows. */
export function weightedFactorAverage(factorScores = {}, weights = {}) {
  const scored = Object.entries(factorScores || {}).filter(([, value]) => finite(value) != null);
  const weightSum = scored.reduce((sum, [key]) => sum + (finite(weights?.[key]) ?? 0), 0);
  const parts = scored.map(([key, value]) => {
    const weight = finite(weights?.[key]);
    const share = weight != null && weightSum > 0 ? weight / weightSum : null;
    return Object.freeze({ key, score: value, weight, share, part: share == null ? null : value * share });
  });
  const average = weightSum > 0 ? parts.reduce((sum, item) => sum + (item.part ?? 0), 0) : null;
  return Object.freeze({ average, parts: Object.freeze(parts) });
}
