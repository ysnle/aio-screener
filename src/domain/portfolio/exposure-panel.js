// ADR-0003 S4: the 익스포저 · 집중도 panel's reading — sector shares, the top-three share, the weighted quant rank, the mean
// pairwise correlation and the warnings — computed here from the panel's base-currency rows; the panel only renders it.
// The lines are RULES.portfolio (the same sector line the 점검 criteria and the sector card state).
//
// An ETF (screener index/sector 'ETF', the rule the native 점검 uses for topIsEtf) is many companies and a holding without
// a screener sector is unclassified — neither is a sector. SPY 40 + QQQ 25 once read 'ETF 섹터 65% 집중', the opposite of
// the 점검 card on the same screen. Both stay on the list, named, but only real sectors are counted and warned on. A
// sector ETF keeps its sector (instrument type and sector exposure are separate axes).
import { RULES } from '../rules/thresholds.js';
import { sectorBand } from './concentration-bands.js';
import { thresholdText } from '../shared/number.js';
import { holdingListingKey } from './fx.js';

const BANDS = RULES.portfolio;

/** The legacy positions on the surface's base-currency values; an unconverted currency mix is refused, unpriced ones counted. */
export function baseValueRows(surface, positions = []) {
  const list = Array.isArray(positions) ? positions : [];
  if (surface && surface.currencyState === 'mixed-without-conversion') return { blocked: true, rows: [], excluded: list.length };
  const byTicker = new Map();
  for (const row of Array.isArray(surface?.rows) ? surface.rows : []) {
    const key = String(row?.symbol || row?.ticker || '').toUpperCase();
    const value = Number(row?.value);
    if (key && Number.isFinite(value) && value > 0) byTicker.set(key, value);
  }
  const rows = list.map((position) => ({ sym: position.ticker, value: byTicker.get(String(position.ticker || '').toUpperCase()) ?? null }));
  const valued = rows.filter((row) => row.value != null);
  return { blocked: false, rows: valued, excluded: rows.length - valued.length, currency: surface?.valuationCurrency || null };
}

/**
 * The panel's input: the base-value rows (baseValueRows) joined to their screener rows by the listing the portfolio reader
 * resolved, and the denominator (total assets with cash when known and not below the positions, else the position sum).
 */
export function exposurePanelInput({ surface = null, base = null, screenerRows = [] } = {}) {
  if (!base || base.blocked) return { base, blocked: true };
  const surf = surface || {};
  const db = Array.isArray(screenerRows) ? screenerRows : [];
  const listingOf = new Map((Array.isArray(surf.rows) ? surf.rows : []).map((row) => [String(row?.symbol || '').toUpperCase(), holdingListingKey(row)]));
  const find = (sym) => {
    const listing = listingOf.get(String(sym || '').toUpperCase()) || sym;
    return db.find((row) => row.sym === sym || row.sym === listing) || null;
  };
  const rows = (Array.isArray(base.rows) ? base.rows : []).map((r) => ({ sym: r.sym, value: r.value, stock: find(r.sym) }));
  const posSum = rows.reduce((s, r) => s + (r.value || 0), 0);
  const total = surf.totalAssets != null && Number.isFinite(surf.totalAssets) && surf.totalAssets >= posSum && surf.totalAssets > 0 ? surf.totalAssets : posSum;
  return { base, blocked: false, rows, posSum, total, basisNote: total === posSum ? '주식 부분 중' : '현금 포함 총자산 대비' };
}

const isEtf = (row) => !!row.stock && (row.stock.index === 'ETF' || row.stock.sector === 'ETF');
const kindOf = (row) => (row.stock?.sector && row.stock.sector !== 'ETF' ? 'sector' : isEtf(row) ? 'etf' : 'none');

/** Mean of the finite off-diagonal cells of the risk panel's correlation matrix (one return basis for every cell). */
function meanPairwiseCorrelation(matrix) {
  let sum = 0; let count = 0;
  if (Array.isArray(matrix)) {
    for (let a = 0; a < matrix.length; a++) for (let b = a + 1; b < matrix.length; b++) {
      const c = matrix[a]?.[b];
      if (typeof c === 'number' && Number.isFinite(c)) { sum += c; count++; }
    }
  }
  return count > 0 ? sum / count : null;
}

/**
 * @param {{ rows: Array<{sym:string, value:number, stock:object|null}>, total: number, posSum: number,
 *   corrMatrix?: number[][]|null, sectorLabel?: (s:string)=>string }} input
 *   rows carry base-currency values; total is the panel's denominator (total assets with cash when known, else posSum).
 */
export function deriveExposurePanel({ rows = [], total, posSum, corrMatrix = null, sectorLabel = (s) => s } = {}) {
  const weighted = rows.map((row) => ({ ...row, w: row.value / total }));
  const bySector = new Map();
  for (const row of weighted) {
    const kind = kindOf(row);
    const name = kind === 'etf' ? 'ETF(여러 업종 묶음)' : kind === 'none' ? '미분류' : sectorLabel(row.stock.sector);
    const entry = bySector.get(name) || { name, kind, share: 0 };
    entry.share += row.w;
    entry.kind = kind;
    bySector.set(name, entry);
  }
  const sectors = [...bySector.values()].sort((a, b) => b.share - a.share)
    .map((entry) => ({ ...entry, band: entry.kind === 'sector' ? sectorBand(entry.share * 100) : null }));
  const realSectors = sectors.filter((entry) => entry.kind === 'sector');
  const top3Rows = weighted.slice().sort((a, b) => b.w - a.w).slice(0, 3);
  const top3 = top3Rows.reduce((sum, row) => sum + row.w, 0);
  const top3Etf = top3Rows.filter(isEtf).length;
  const top3Over = top3 * 100 > BANDS.top3Over;
  // The rank average is over the ranked holdings only; its coverage of the holdings is printed beside it.
  const ranked = weighted.filter((row) => row.stock && typeof row.stock.rank === 'number');
  const rankWeight = ranked.reduce((sum, row) => sum + row.w, 0);
  const avgRank = rankWeight > 0 ? Math.round(ranked.reduce((sum, row) => sum + row.stock.rank * row.w, 0) / rankWeight) : null;
  const rankCoverage = posSum > 0 ? Math.round(ranked.reduce((sum, row) => sum + (row.value || 0), 0) / posSum * 100) : null;
  // The risk panel's matrix is on one basis (daily, or 5-session for a Korea+US book), so the mean never mixes the two.
  const avgCorr = meanPairwiseCorrelation(corrMatrix);
  const corrOver = avgCorr != null && avgCorr > BANDS.corrOver;
  const warnings = [];
  const lead = realSectors[0];
  if (lead && lead.band === 'over') warnings.push(`${lead.name} 섹터 ${thresholdText(lead.share * 100, [BANDS.sectorOver], { digits: 0, unit: '%' })} 집중(>${BANDS.sectorOver}%)`);
  if (top3Over) warnings.push(`상위 3종목 ${thresholdText(top3 * 100, [BANDS.top3Over], { digits: 0, unit: '%' })} 집중(>${BANDS.top3Over}%${top3Etf ? `, ETF ${top3Etf}개 포함` : ''})`);
  if (corrOver) warnings.push(`평균 상관 ${avgCorr.toFixed(2)} — 분산효과 약함(>${BANDS.corrOver.toFixed(2)})`);
  return {
    sectors, sectorCount: realSectors.length, holdings: weighted.length,
    top3, top3Over, avgRank, rankCoverage, avgCorr, warnings,
    clearNote: '집중도·상관 한도 내'
  };
}
