// What a chart is drawn on, the one owner every chart reader asks: a stock, an index (the ^ tickers and the funds that
// track one), or a rate, currency, commodity or coin. The kind comes from the instrument table (market-instruments.js),
// so a symbol a question can name is read as the same kind on the chart. Kept out of that table's module, which is in
// the boot set; the chart readers that use this load later.
import { MARKET_INSTRUMENTS } from '../instruments/market-instruments.js';

// The cards' funds: read as the index they track.
const INDEX_FUNDS = Object.freeze(['SPY', 'QQQ', 'SOXX', 'IWM', 'DIA']);
export const SUBJECT_WORDS = Object.freeze({ stock: '종목', index: '지수', rate: '금리', fx: '환율', commodity: '원자재', crypto: '코인' });

/**
 * 'stock' | 'index' | 'rate' | 'fx' | 'commodity' | 'crypto' for a chart symbol. VIX reads as an index. By the table's
 * symbol only, never its typed words: GOLD and WTI are listed companies, not 금 and 유가.
 */
export function chartSubjectOf(symbol) {
  const sym = String(symbol || '').trim().toUpperCase();
  const kind = MARKET_INSTRUMENTS.find((item) => item.symbol === sym)?.kind;
  if (kind) return kind === 'volatility' ? 'index' : kind;
  return sym.startsWith('^') || INDEX_FUNDS.includes(sym) ? 'index' : 'stock';
}

// Which readings a subject takes. `setup`: a single company's breakout reading (trend template, contractions, pivot,
// setup coach, breakout styles, its own past signals, its 종목 screen). `relative`: strength against a stock index, which
// an index has only against another one (benchmarkFieldFor gives the S&P 500 itself none). Everything else (trend,
// moving averages, distance, range, weekly stage) every subject keeps.
const READS = Object.freeze({
  stock: Object.freeze({ setup: true, relative: true }),
  index: Object.freeze({ setup: false, relative: true }),
  series: Object.freeze({ setup: false, relative: false })
});
/** { setup, relative } for a chartSubjectOf kind; a rate, currency, commodity or coin takes neither. */
export const subjectReads = (subject) => READS[subject || 'stock'] || READS.series;
