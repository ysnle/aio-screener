// The one previous-close rule for FX pairs: the hourly close at the latest completed 23:00Z (KST 08:00) cut of a
// weekday session. The producer (scripts/producer/quotes.mjs fxCloseAtCut, ~322) applies it to market-snapshot.json and
// history.json; the browser applied Yahoo's previous close, so one KRW=X print read −0.4% live, −0.6% in history and
// +0.1% in the snapshot (12/1). Pure: the caller fetches the hourly bars.
import { nyParts } from './market-calendar.js';

const HOUR = 3600000;
const weekdaySessionEndingAt = (boundary) => { const day = new Date(boundary - 1).getUTCDay(); return day >= 1 && day <= 5; };

// FX trades Sunday 22:00Z to Friday ~21:00Z; Saturday/Sunday (UTC) keep the provider's daily path (a Friday close).
export function fxWeekdaySession(nowMs) {
  const day = new Date(nowMs).getUTCDay();
  return day >= 1 && day <= 5;
}

/** The latest completed 23:00Z cut that closed a weekday session (ms), or null. */
export function fxCutBoundary(nowMs) {
  const now = new Date(nowMs);
  let boundary = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), 23);
  if (boundary > nowMs) boundary -= 24 * HOUR;
  for (let guard = 0; guard < 4 && !weekdaySessionEndingAt(boundary); guard += 1) boundary -= 24 * HOUR;
  return weekdaySessionEndingAt(boundary) ? boundary : null;
}

/**
 * The last non-null hourly close in the four hours before the cut (bar open timestamps in seconds); its observation
 * time is the bar's end, never after the cut. Null when no bar qualifies — never a guess.
 */
export function fxCloseAtCut(timestamps = [], closes = [], nowMs = Date.now()) {
  const boundary = fxCutBoundary(nowMs);
  if (boundary == null) return null;
  let best = null;
  for (let i = 0; i < timestamps.length; i += 1) {
    const openMs = Number(timestamps[i]) * 1000;
    const close = Number(closes[i]);
    if (!Number.isFinite(openMs) || closes[i] == null || !Number.isFinite(close) || close <= 0) continue;
    if (openMs >= boundary || openMs < boundary - 4 * HOUR) continue;
    if (!best || openMs > best.openMs) best = { openMs, close };
  }
  if (!best) return null;
  let previous = boundary - 24 * HOUR;
  for (let guard = 0; guard < 4 && !weekdaySessionEndingAt(previous); guard += 1) previous -= 24 * HOUR;
  return {
    close: best.close,
    observedAt: new Date(Math.min(best.openMs + HOUR, boundary)).toISOString(),
    boundary: new Date(boundary).toISOString(),
    previousBoundary: new Date(previous).toISOString(),
  };
}

/** The quote fields the cut close replaces (the producer's block at quotes.mjs ~193-202, plus the absolute change). */
export function fxCutFields(price, cut) {
  const value = Number(price);
  if (!cut || !(cut.close > 0) || !(value > 0)) return null;
  return {
    regularMarketPreviousClose: cut.close,
    chartPreviousClose: cut.close,
    regularMarketChange: value - cut.close,
    regularMarketChangePercent: ((value - cut.close) / cut.close) * 100,
    regularMarketPreviousCloseObservedAt: cut.observedAt,
    previousBarOpenedAt: cut.previousBoundary,
    // The New York trading day of the cut, so a later read of the same cut is the same session.
    previousCloseSessionDate: nyParts(Date.parse(cut.observedAt)).date,
    _pctSource: 'fx-hourly-cut-close',
    previousCloseApproximate: false,
  };
}
