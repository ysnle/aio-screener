// "지금" for a 24-hour asset's live observation (facts.js liveObservations: basis 'live', measured from the close of
// `closeDate`) only while the observation is inside the ledger's own age limit; past it the observation names its moment.
// 12/3 08:30 KST still printed "12/2 종가 대비 지금, 22:40 관측" for a print ten hours old.
import { shortDate } from '../../content/date-labels.js';
import { kstMinute } from '../../content/kst-stamp.js';

/** The age a live observation is "now" for — the same limit the ledger takes an observation under (facts.js). */
export const LIVE_NOW_MAX_AGE_MS = 6 * 3600000;

/**
 * { fresh, close, at, text }: `close` "12/2 종가 대비", `at` the observation's time ("22:40" while fresh, "12/3 22:40" after),
 * `text` the whole basis ("12/2 종가 대비 지금, 22:40 관측" / "12/2 종가 대비, 12/3 22:40 관측").
 */
export function liveBasis(fact, nowMs = Date.now()) {
  const ms = Date.parse(fact?.observedAt || '');
  const stamp = kstMinute(fact?.observedAt);
  const fresh = Number.isFinite(ms) && nowMs >= ms && nowMs - ms <= LIVE_NOW_MAX_AGE_MS;
  const close = fact?.closeDate ? `${shortDate(fact.closeDate)} 종가 대비` : '';
  const at = fresh ? stamp.split(' ')[1] || '' : stamp;
  const text = !at ? close : fresh ? `${close} 지금, ${at} 관측` : `${close}, ${at} 관측`;
  return { fresh, close, at, text };
}
