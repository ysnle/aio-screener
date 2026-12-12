// A row's return against its benchmark fund over one window, said with the fund named. The screener's 근거 drawer read
// "S&P 500보다 +8.8%p" for AAPL's 3 months: the base was SPY, a fund that tracks the index (dividends in its close), and the
// gap was taken from the display-rounded returns. The gap here is the unrounded difference, rounded once when printed.
import { ETF_TRACKS, INDEX_NAMES } from '../content/display-names.js';
import { readRowNumber } from '../../data/contracts/screener.js';
import { signedText } from '../shared/number.js';

/** "S&P 500 추종 ETF(SPY)" — a fund named by the index it tracks and its own symbol; else the symbol. */
export function benchmarkFundName(symbol) {
  const sym = String(symbol || '').toUpperCase();
  const index = INDEX_NAMES[ETF_TRACKS[sym]];
  return index ? `${index} 추종 ETF(${sym})` : sym;
}

/**
 * The gap of `row` against `benchmark` (a screener row of the fund) on `key` ('ret3m'): { value (unrounded %p), name,
 * text: "S&P 500 추종 ETF(SPY) 대비 +8.8%p" } or null when either return is missing or the two close on different sessions.
 */
export function benchmarkGap(row, benchmark, key) {
  const day = (value) => String(value || '').slice(0, 10);
  if (!row || !benchmark || !day(row.factorSessionDate) || day(row.factorSessionDate) !== day(benchmark.factorSessionDate)) return null;
  const own = readRowNumber(row, key, 'calculation'), base = readRowNumber(benchmark, key, 'calculation');
  if (own == null || base == null) return null;
  const value = own - base;
  const name = benchmarkFundName(benchmark.sym || benchmark.symbol);
  return { value, name, text: `${name} 대비 ${signedText(value, 1, '%p')}` };
}
