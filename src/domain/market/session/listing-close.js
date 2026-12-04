// The completed close a listing shows when its current quote did not arrive (종목 head: "M/D 종가" beside "현재 시세 받지
// 못함"). Round 8: NVDA had one and KR listings, ETFs and most ADRs had none, because the only close the published
// screener row carries is the valuation close (pePrice / valuationPrice), written for SEC-valued US filers; the producer
// publishes no other raw price. Every loaded record that holds a completed close is read here, newest first:
//   - the listing's daily bars (the chart's OHLCV, once loaded),
//   - the screener row's valuation close, dated by its factor session,
//   - the market history's own close series for the ETFs it carries (history.json: TLT, SMH, SOXX, RSP, XLP, XLU, XLV),
//   - a KRX close the page already holds as a quote (the daily-bar fallback, source "…sise…"), dated by the latest
//     completed KRX session at its observation.
// Never a current price, never an estimate. Pure.
import { buildCloseSeries } from './close-series.js';
import { latestCompletedKrSession } from './market-calendar.js';
import { isIsoDay } from '../../shared/session-date.js';

/** The ETFs whose completed closes the market history carries, by listing symbol. */
export const HISTORY_CLOSE_FIELDS = Object.freeze({ TLT: 'tlt', SMH: 'smh', SOXX: 'soxx', RSP: 'rsp', XLP: 'xlp', XLU: 'xlu', XLV: 'xlv' });
export const historyCloseFieldOf = (symbol) => HISTORY_CLOSE_FIELDS[String(symbol || '').trim().toUpperCase()] || null;

const positive = (value) => { const n = Number(value); return Number.isFinite(n) && n > 0 ? n : null; };
const dayOfMs = (ms) => (Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 10) : null);
const msOf = (raw) => { const n = Number(raw); return Number.isFinite(n) && n > 0 ? (n < 1e12 ? n * 1000 : n) : Date.parse(raw || '') || null; };

/**
 * @param {{ symbol: string, bars?: Array<{close:number, epochMs?:number, date?:string}>, row?: object|null, history?: object[],
 *   quote?: object|null, nowMs?: number }} input `bars` the listing's daily bars (last one is the latest), `row` its screener
 *   row, `history` history.json rows, `quote` the page's held quote record for the symbol (root._liveData[symbol]).
 * @returns {{ value: number, date: string, currency: string|null, source: 'bars'|'screener'|'history'|'krx-close' }|null}
 */
export function listingCompletedClose({ symbol, bars = [], row = null, history = [], quote = null, nowMs = Date.now() } = {}) {
  const id = String(symbol || '').trim().toUpperCase();
  const candidates = [];
  const last = Array.isArray(bars) ? bars.filter((bar) => positive(bar?.close) != null).at(-1) : null;
  const lastDay = last ? (isIsoDay(String(last.date || '').slice(0, 10)) ? String(last.date).slice(0, 10) : dayOfMs(Number(last.epochMs))) : null;
  if (last && lastDay) candidates.push({ value: positive(last.close), date: lastDay, currency: null, source: 'bars' });
  const rowClose = positive(row?._valuationPrice ?? row?._valuationPePrice ?? row?.valuationPrice);
  const rowDate = String(row?.factorSessionDate || '').slice(0, 10);
  if (rowClose != null && isIsoDay(rowDate)) candidates.push({ value: rowClose, date: rowDate, currency: String(row.instrumentRef?.currency || row.currency || '').trim().toUpperCase() || null, source: 'screener' });
  const field = historyCloseFieldOf(id);
  const close = field && Array.isArray(history) && history.length ? buildCloseSeries(history, field).at(-1) : null;
  if (close && positive(close.value) != null && isIsoDay(close.date)) candidates.push({ value: close.value, date: close.date, currency: 'USD', source: 'history' });
  if (/\.K[SQ]$/.test(id) && ['sise', 'close'].some((part) => String(quote?.source || '').toLowerCase().includes(part)) && positive(quote?.price) != null) {
    const date = latestCompletedKrSession(msOf(quote.observedAt || quote.ts) || nowMs)?.date;
    if (isIsoDay(String(date || ''))) candidates.push({ value: positive(quote.price), date, currency: 'KRW', source: 'krx-close' });
  }
  return candidates.sort((a, b) => b.date.localeCompare(a.date))[0] || null;
}
