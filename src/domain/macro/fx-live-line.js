// The current-price line of an FX card on 금리·환율 (round 11, item C1). Its own module so the boot set (rates-fx.js is
// in it) carries only the level formatter.
import { fxLevelText } from './rates-fx.js';
import { signedText } from '../shared/number.js';
import { isIsoDay } from '../shared/session-date.js';
import { quoteIsNow } from '../market/session/quote-now.js';

/** The quote symbol behind each FX card. */
export const FX_QUOTE_SYMBOL = Object.freeze({ dxy: 'DX-Y.NYB', usdkrw: 'KRW=X', usdjpy: 'JPY=X' });

/**
 * The current-price line of an FX card: the held quote with its moment, its change on the FX previous-close cut (the
 * 23:00Z = 08:00 한국 시간 close, fx-session-cut.js — the rule the quote providers and the producer apply), and nothing
 * when the quote is not newer than the card's dated close. The card's value stays that close ("M/D 종가"), so the two
 * figures are never mixed undated.
 */
export function fxLiveParts(id, quote, closeDate) {
  const price = Number(quote?.price ?? quote?.quoteEnvelope?.price);
  const observedMs = Date.parse(quote?.quoteEnvelope?.observedAt || quote?.observedAt || '');
  const closeMs = isIsoDay(String(closeDate || '')) ? Date.parse(`${closeDate}T21:00:00Z`) : null;
  if (!fxLevelText(id, 1) || !(price > 0) || !Number.isFinite(observedMs) || closeMs == null || observedMs <= closeMs) return null;
  const at = new Date(observedMs).toLocaleString('sv-SE', { timeZone: 'Asia/Seoul', hour12: false });
  const when = `${Number(at.slice(5, 7))}/${Number(at.slice(8, 10))} ${at.slice(11, 16)}`;
  const rawPct = quote?.pct ?? quote?.quoteEnvelope?.pct;
  const pct = rawPct == null || rawPct === '' ? NaN : Number(rawPct);
  return { price, level: fxLevelText(id, price), when, observedMs, pct: Number.isFinite(pct) ? pct : null };
}

/**
 * "지금" only by the one currentness rule (quote-now.js quoteIsNow: inside the live age limit and not a weekend-shut
 * print); any other quote names its moment only. Its change is always labelled with its own 08:00 cut, so it never reads
 * as the card's close-to-close change.
 */
export function fxLiveLine(id, quote, closeDate, nowMs = Date.now()) {
  const live = fxLiveParts(id, quote, closeDate);
  if (!live) return null;
  const now = quoteIsNow(live.observedMs, { nowMs }) ? '지금 ' : '';
  return `${now}${live.level}, ${live.when} 한국 시간 관측${live.pct != null ? `, 08:00 기준 대비 ${signedText(live.pct, 2, '%')}` : ''}`;
}

