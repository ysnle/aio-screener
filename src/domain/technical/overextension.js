// The one overextension rule and the words it speaks, apart from definitions.js so the boot set (which reads the
// indicator maths there) does not carry the chart surfaces' verdict.
import { RULES } from '../rules/thresholds.js';
import { finiteNumber as finite } from '../shared/number.js';
import { extensionStateFor } from './definitions.js';

const T = RULES.technical;

export const EXTENSION_WORDS = Object.freeze({ below: '50일선 아래', 'near-base': '기준선 부근', normal: '보통', extended: '확장', stretched: '크게 확장', hot: '과열' });
// The cards' funds and the index tickers: an index subject for the overextension line.
const INDEX_FUNDS = Object.freeze(['SPY', 'QQQ', 'SOXX', 'IWM', 'DIA']);
export const isIndexSymbol = (symbol) => { const sym = String(symbol || '').toUpperCase(); return sym.startsWith('^') || INDEX_FUNDS.includes(sym); };

/**
 * The one overextension rule every surface reads — index cards, the stock cards, the analysis slot, the setup
 * checklist, the 종목 page's points and the AI blocks. `multiple` is extensionMultiple (the 50-day distance in average
 * daily ranges). The band is extensionStateFor over the line and 'below' under it (the index card read a close several
 * ranges under the line as 기준선 부근). 과열 (`hot`) is the multiple at or over the subject's line — a stock at
 * RULES.technical.extension.extended (4×), an index at indexHot (6×): the reread source 1996636957129281701 (a stock is
 * not entered past 4×, an index at 6–7× is overheated). The source measures in ATR%; AIO measures in the ADR% the screener
 * publishes, so the same multiple reads a little higher here. Null without a multiple.
 * @returns {null | { multiple: number, subject: 'stock'|'index', state: string, hot: boolean, hotAt: number, word: string }}
 */
export function overextension(multiple, { subject = 'stock' } = {}) {
  const value = finite(multiple);
  if (value == null) return null;
  const kind = subject === 'index' ? 'index' : 'stock';
  const hotAt = kind === 'index' ? T.extension.indexHot : T.extension.extended;
  const state = value < 0 ? 'below' : extensionStateFor(value);
  const hot = value >= hotAt;
  return Object.freeze({ multiple: value, subject: kind, state, hot, hotAt, word: hot ? EXTENSION_WORDS.hot : EXTENSION_WORDS[state] });
}
