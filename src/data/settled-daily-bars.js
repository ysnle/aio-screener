// One close per market instrument and day. The screens read an index, rate, currency, commodity or coin from the app's
// close history (history.json, the close the producer recorded at that market's settle); the chat's bar tools read the
// chart provider's daily bars, whose day is cut at another hour. On 2026-11-30 the two gave 원/달러 1,325.47 and
// 1,331.47, with the month's direction opposite, and every currency answer reported the conflict. Here the bars keep
// their highs and lows and take the recorded close on every day the history holds, so a tool and a screen state the
// same close. A day the history does not hold keeps the chart's close; the result says from which day the closes are
// the recorded ones. A listed company or fund has no history field and passes through unchanged.
import { loadCompletedDailyBars } from './daily-chart-bars.js';
import { buildCloseSeries } from '../domain/market/session/close-series.js';
import { marketInstrument } from '../domain/instruments/market-instruments.js';

// A recorded close further than this from the bar's own close is another instrument or a bad print, not another cut hour.
const MAX_BASIS_GAP = 0.05;

/**
 * Bars with the recorded close on each day the series holds.
 * @returns {{ bars: object[], basis: null | { field: string, from: string, to: string, days: number, apart: number } }}
 */
export function settleBarsToCloses(bars, series, field) {
  const list = Array.isArray(bars) ? bars : [];
  const closes = new Map((Array.isArray(series) ? series : []).filter((point) => point?.date && point.value > 0).map((point) => [point.date, point.value]));
  if (!list.length || !closes.size) return { bars: list, basis: null };
  const days = [];
  let apart = 0;
  const settled = list.map((bar) => {
    const close = closes.get(bar.time);
    if (close == null || !(bar.close > 0)) return bar;
    if (Math.abs(close / bar.close - 1) > MAX_BASIS_GAP) { apart += 1; return bar; }
    days.push(bar.time);
    return close === bar.close ? bar : { ...bar, close, high: Math.max(bar.high, close), low: Math.min(bar.low, close) };
  });
  return { bars: settled, basis: days.length ? { field, from: days[0], to: days.at(-1), days: days.length, apart } : null };
}

/** loadCompletedDailyBars with an instrument's closes settled to the app's close history (`basis` null when none applies). */
export async function loadSettledDailyBars(root, symbol, options = {}) {
  const data = await loadCompletedDailyBars(root, symbol, options);
  const field = marketInstrument(symbol)?.field || null;
  if (!field || !data?.bars?.length) return { ...data, basis: null };
  return { ...data, ...settleBarsToCloses(data.bars, buildCloseSeries(root?._aioHistory || [], field), field) };
}

/** The line a tool prints under bars whose closes were settled ('' when none were). */
export function closeBasisLine(basis) {
  if (!basis) return '';
  return `종가 기준: ${basis.from}~${basis.to}의 ${basis.days}거래일은 화면과 같은 앱 종가 기록이다(그 시장의 마감 시각 기준). 그 밖의 날짜와 고가·저가는 차트 일봉이라 마감 시각이 다를 수 있다.`;
}
