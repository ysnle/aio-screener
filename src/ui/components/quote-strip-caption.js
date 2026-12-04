// The face caption of 오늘's quote strip (#home-cross-assets): the moment its values are, from the same sources the rows
// were painted with (each price cell's data-source-ts, the stored quote's source) beside the index cards' close date
// (close-series.js closeBasis; each row's own close through its data-close-measure history field). The wording is
// quote-strip-basis.js's. Loaded lazily by home-kpi-trend.js syncHomeQuoteRow, which runs on every live-quote event and
// route show, so the caption repaints whenever the painter repaints the values.
import { quoteStripBasis } from '../../domain/market/session/quote-strip-basis.js';
import { buildCloseSeries, closeBasis } from '../../domain/market/session/close-series.js';
import { latestCompletedKrSession } from '../../domain/market/session/market-calendar.js';

const msOf = (raw) => { const n = Number(raw); return Number.isFinite(n) && n > 0 ? (n < 1e12 ? n * 1000 : n) : Date.parse(raw || '') || null; };

/** Paints the caption; returns the basis it printed (or null without the strip). */
export function paintQuoteStripCaption({ documentRef: doc, root, nowMs = Date.now() }) {
  const strip = doc?.getElementById?.('home-cross-assets');
  const host = doc?.getElementById?.('home-cross-assets-basis');
  if (!strip || !host) return null;
  const history = Array.isArray(root?._aioHistory) ? root._aioHistory : [];
  const closeDate = closeBasis(history);
  const rows = [];
  for (const chip of strip.querySelectorAll('.sh-baseline-row')) {
    const cell = chip.querySelector('[data-live-price]');
    if (!cell || chip.hidden) continue;
    const symbol = cell.getAttribute('data-live-price');
    const value = Number(root?._liveData?.[symbol]?.price);
    if (!(value > 0)) continue;
    const measure = chip.getAttribute('data-close-measure');
    const close = measure && closeDate ? buildCloseSeries(history, measure, { through: closeDate }).at(-1) : null;
    const source = String(cell.getAttribute('data-source-label') || root?._dataSource?.[symbol]?.source || '');
    rows.push({ label: chip.querySelector('.sh-muted-text')?.textContent?.trim() || symbol, value, close: close?.date === closeDate ? close.value : null,
      observedMs: msOf(cell.getAttribute('data-source-ts')), live: /^live/i.test(source) });
  }
  const basis = quoteStripBasis({ rows, closeDate, nowMs });
  host.textContent = basis.text;
  host.hidden = !basis.text;
  host.dataset.basisKind = basis.kind;
  return basis;
}

// A KRX price read from the daily-bar fallback (or a quote whose value basis is the close) is that session's close.
const isKrClose = (quote) => /sise|close/i.test(String(quote?.source || '')) || /close/i.test(String(quote?.valueBasis || ''));

/**
 * 테마 · 섹터 한국 테마 cards: the member pills print live or fallback prices with no moment on the face. One caption above
 * the cards, the same owner wording as 오늘's strip: a fallback close is the latest completed KRX session's close, a quote is
 * 실시간 / 지난 시세 at its own KST time. Returns the basis it printed (or null without the cards).
 */
export function paintKrThemeQuoteCaption({ documentRef: doc, root, nowMs = Date.now(), closeDate = null }) {
  const container = doc?.getElementById?.('kr-theme-container');
  if (!container) return null;
  let host = doc.getElementById('kr-theme-quote-basis');
  if (!host) {
    host = doc.createElement('div');
    host.id = 'kr-theme-quote-basis';
    host.className = 'sh-soft-text kr-theme-quote-basis';
    container.parentNode?.insertBefore(host, container);
  }
  const seen = new Set();
  const rows = [];
  for (const cell of container.querySelectorAll('[data-live-price]')) {
    const symbol = cell.getAttribute('data-live-price');
    if (!symbol || seen.has(symbol)) continue;
    seen.add(symbol);
    const quote = root?._liveData?.[symbol];
    const value = Number(quote?.price);
    if (!(value > 0)) continue;
    const stamp = quote.observedAt || quote.ts || root?._dataSource?.[symbol]?.ts;
    rows.push({ label: symbol, value, close: isKrClose(quote) ? value : null, observedMs: msOf(stamp), live: /^live/i.test(String(quote.source || '')) });
  }
  const basis = quoteStripBasis({ rows, closeDate: closeDate || latestCompletedKrSession(nowMs)?.date || null, digits: 0, nowMs });
  // The strip names its close rows; on the cards the members are too many to list, so the close part is said once.
  const text = basis.kind === 'close' ? basis.text : basis.text.replace(/ · ([^:]+) 종가: .*$/, ' · 일부 $1 종가');
  host.textContent = text ? `구성 종목 시세: ${text}` : '';
  host.hidden = !text;
  host.dataset.basisKind = basis.kind;
  return { ...basis, text };
}
