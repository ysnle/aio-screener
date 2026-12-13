// What a chart is drawn on, the one owner every chart reader asks: a stock, an index (the ^ tickers and the funds that
// track one), or a rate, currency, commodity or coin. The kind comes from the instrument table (market-instruments.js),
// so a symbol a question can name is read as the same kind on the chart. Kept out of that table's module, which is in
// the boot set; the chart readers that use this load later.
import { instrumentKindOf } from '../instruments/market-instruments.js';
import { INDEX_FUNDS } from '../content/display-names.js';

export const SUBJECT_WORDS = Object.freeze({ stock: '종목', index: '지수', rate: '금리', fx: '환율', commodity: '원자재', crypto: '코인' });

/**
 * 'stock' | 'index' | 'rate' | 'fx' | 'commodity' | 'crypto' for a chart symbol. VIX reads as an index, and so does a
 * fund that tracks one (display-names.js INDEX_FUNDS: SPY, VOO, IVV, SPYM, RSP, SMH ...): it has no single company's
 * setup. By the tables' symbols only, never typed words: GOLD and WTI are listed companies, not 금 and 유가.
 */
export function chartSubjectOf(symbol) {
  const sym = String(symbol || '').trim().toUpperCase();
  const kind = instrumentKindOf(sym);
  if (kind === 'volatility') return 'index';
  if (kind && kind !== 'listing') return kind;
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
