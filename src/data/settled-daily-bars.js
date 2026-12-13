// One close per market instrument and day. The screens read an index, rate, currency, commodity or coin from the app's
// close history (history.json, the close the producer recorded at that market's settle); the chart provider's daily
// bars cut the day at another hour. On 2026-11-30 the two gave 원/달러 1,325.47 and 1,331.47, with the month's direction
// opposite, and every currency answer reported the conflict. Here the bars keep their highs and lows and take the
// recorded close on every day the history holds. completedDailyBars (daily-chart-bars.js) applies it, so the 차트
// screen, 종목's header and year line and the chat's bar tools all state the close the other screens show. A day the
// history does not hold keeps the chart's close; the result says from which day the closes are the recorded ones. A
// listed company or fund has no history field and passes through unchanged.
import { barsFromYahoo, completedBars } from './chart-bars.js';
import { buildCloseSeries } from '../domain/market/session/close-series.js';
import { marketInstrument } from '../domain/instruments/market-instruments.js';

// A recorded close further than this from the bar's own close is another instrument or a bad print, not another cut hour.
// Compared in whole basis points: 105/100 is exactly 5% and stays in (as a float it read 5.0000000000000044%).
const MAX_BASIS_GAP_BP = 500;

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
  let widened = 0;
  const settled = list.map((bar) => {
    const close = closes.get(bar.time);
    if (close == null || !(bar.close > 0)) return bar;
    if (Math.round(Math.abs(close / bar.close - 1) * 10000) > MAX_BASIS_GAP_BP) { apart += 1; return bar; }
    days.push(bar.time);
    if (close === bar.close) return bar;
    // A recorded close outside the chart's high-low (another cut hour) widens that day's range to it; the bar says so
    // (rangeToClose) and the basis counts it, so the high or low is not read as a traded extreme of the chart's day.
    const outside = close > bar.high || close < bar.low;
    if (outside) widened += 1;
    return { ...bar, close, high: Math.max(bar.high, close), low: Math.min(bar.low, close), ...(outside ? { rangeToClose: true } : {}) };
  });
  return { bars: settled, basis: days.length ? { field, from: days[0], to: days.at(-1), days: days.length, apart, widened } : null };
}

/** A symbol's completed bars settled to the app's close history when it is an instrument the history records. */
export function settleInstrumentBars(root, symbol, bars) {
  const field = marketInstrument(String(symbol || '').toUpperCase())?.field || null;
  if (!field || !bars?.length) return { bars: bars || [], basis: null };
  return settleBarsToCloses(bars, buildCloseSeries(root?._aioHistory || [], field), field);
}

/**
 * The completed daily bars of a provider payload, settled: the one way a screen or a tool turns a daily payload into bars.
 * @returns {{ bars: object[], droppedLive: boolean, basis: object|null }}
 */
export function completedSettledBars(root, symbol, payload) {
  const result = completedBars(barsFromYahoo(payload), payload);
  return { ...result, ...settleInstrumentBars(root, symbol, result.bars) };
}

/** The line a tool prints under bars whose closes were settled ('' when none were). */
export function closeBasisLine(basis) {
  if (!basis) return '';
  return `종가 기준: ${basis.from}~${basis.to}의 ${basis.days}거래일은 화면과 같은 앱 종가 기록이다(그 시장의 마감 시각 기준). 그 밖의 날짜와 고가·저가는 차트 일봉이라 마감 시각이 다를 수 있다.${basis.widened ? ` 그중 ${basis.widened}거래일은 기록 종가가 차트 일봉의 고가·저가 밖이라 고가·저가를 그 종가까지 넓혔다.` : ''}`;
}
