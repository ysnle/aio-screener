// Browser side of the FX previous-close rule (domain/market/session/fx-session-cut.js): one hourly chart per pair per
// 23:00Z cut, cached until the next cut. Loaded on demand by live-quotes.js so the boot set does not carry it.
import { fxCloseAtCut, fxCutBoundary, fxCutFields, fxWeekdaySession } from '../../domain/market/session/fx-session-cut.js';

const CUTS = new Map(); // symbol -> { boundary, cut }

/** Rewrites each FX quote's previous close to the cut close in place; a failed hourly read keeps the provider's, as the producer does. */
export async function alignFxQuotes(quotes, root, nowMs = Date.now()) {
  if (!fxWeekdaySession(nowMs)) return;
  const boundary = fxCutBoundary(nowMs);
  if (boundary == null) return;
  await Promise.allSettled((quotes || []).filter((quote) => /=X$/.test(quote?.symbol || '')).map(async (quote) => {
    let entry = CUTS.get(quote.symbol);
    if (!entry || entry.boundary !== boundary) {
      const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(quote.symbol)}?interval=60m&range=5d`;
      const raw = await root.fetchViaProxy(url, { parseJson: true, timeout: 6000, totalTimeout: 12000, accept: (payload) => Array.isArray(payload?.chart?.result?.[0]?.timestamp) });
      const res = raw.chart.result[0];
      entry = { boundary, cut: fxCloseAtCut(res.timestamp, res.indicators?.quote?.[0]?.close || [], nowMs) };
      CUTS.set(quote.symbol, entry);
    }
    const fields = fxCutFields(quote.regularMarketPrice, entry.cut);
    if (fields) Object.assign(quote, fields);
  }));
}
