// The book's 실질 분산: the effective number of holdings (1 / Σw² over the valued holdings, lots of one ticker merged), the
// S&P 500 look-through when the index weights are loaded, and the 점검 criterion read on them. The 포트폴리오 lens cards,
// the criteria list and the chat's holdings facts read this one result.
import { bookWeights } from './stress-sensitivity.js';
import { assetClassOf } from './asset-class.js';
import { lookThrough, SP500_TRACKERS } from './look-through.js';
import { EFFECTIVE_N_LINE, HOLDING_REFERENCE_PCT } from './concentration-bands.js';

/**
 * @param {{ surface: object|null, sp500?: object|null, checks?: object|null }} input
 *   checks: derivePortfolioChecks' result, whose type breakdown says how much of the book is in ETFs.
 */
export function portfolioSpread({ surface = null, sp500 = null, checks = null } = {}) {
  const all = Array.isArray(surface?.rows) ? surface.rows : [];
  const rows = all.filter((row) => Number(row?.value) > 0);
  const total = rows.reduce((sum, row) => sum + Number(row.value), 0);
  if (!rows.length || !(total > 0) || surface?.currencyState === 'mixed-without-conversion') return { available: false };
  const weights = bookWeights(rows.map((row) => ({ symbol: row.symbol, value: row.value })));
  const effectiveN = 1 / weights.reduce((sum, item) => sum + item.w * item.w, 0);
  const unpriced = all.filter((row) => !(Number(row?.value) > 0)).map((row) => String(row?.symbol || '').toUpperCase()).filter((symbol) => SP500_TRACKERS.includes(symbol));
  const look = lookThrough({ rows, sp500, isBond: (symbol) => !!assetClassOf(symbol), unpriced });
  // An ETF that is not expanded still counts as one line, so a book that falls short only with such a fund in it is
  // left unjudged instead of failed.
  const n = look.available ? look.effectiveN : effectiveN;
  const expanded = (row) => look.available && look.trackers.includes(String(row.symbol || '').toUpperCase());
  const etfValue = checks?.breakdowns?.types?.find?.((type) => type.name === 'ETF')?.value ?? rows.filter((row) => row.sector === 'ETF').reduce((sum, row) => sum + Number(row.value), 0);
  const unexpandedEtf = etfValue - rows.filter(expanded).reduce((sum, row) => sum + Number(row.value), 0) > total * 1e-9;
  const ok = n >= EFFECTIVE_N_LINE ? true : unexpandedEtf ? null : false;
  const value = `실질 종목 수 ${n.toFixed(1)}개${look.available ? `(${look.trackers.join('·')} 속 종목까지 펼침), 상위 10종목 ${look.top10Pct.toFixed(0)}%` : `(보유 ${rows.length}종목)`}`;
  const basis = `실질 종목 수 ${EFFECTIVE_N_LINE}개 이상(종목당 ${HOLDING_REFERENCE_PCT}%씩 고르게 든 계좌와 같은 수준)`;
  return { available: true, holdings: rows.length, effectiveN, lookThrough: look.available ? look : null, n, ok, held: ok == null ? 'ETF 구성 미확인' : null, value, basis };
}

/** The state word of one 점검 criterion: inside its line, outside it, or the reason it is held. */
export const criterionStateWord = (ok, held = null) => (ok == null ? held || '확인 불가' : ok ? '기준 이내' : '기준 밖');
