// 브리핑's 자산 row for the KOSPI: the same basis rule 오늘's 한국장 cells read (daily-loop.js koreaQuoteChip — the live
// quote while it is newer than the close and agrees with it, else the completed close with its date). 12/11 09:20 KST the
// row printed "코스피 +1.7%" (the 12/10 close) under the US 12/10 close while the Korean 12/11 session ran about -4%:
// a close older than a Korean session that has since opened names its date, or gives way to the intraday value. Pure.
import { resolveMarketCalendarSession } from '../market/session/market-calendar.js';
import { shortDate } from '../content/date-labels.js';
import { isIsoDay } from '../shared/session-date.js';

const KST_MS = 9 * 3600000;
const minuteOf = (hhmm) => { const [h, m] = String(hhmm || '').split(':').map(Number); return Number.isFinite(h) ? h * 60 + (m || 0) : null; };

/** True when a Korean regular session later than `closeDate` has opened by `nowMs` (its open passed, KST). */
export function koreaSessionOpenedSince(closeDate, nowMs = Date.now()) {
  if (!isIsoDay(closeDate) || !Number.isFinite(nowMs)) return false;
  const kst = new Date(nowMs + KST_MS);
  const date = kst.toISOString().slice(0, 10);
  if (date <= closeDate) return false;
  const day = resolveMarketCalendarSession({ market: 'KR', date });
  const open = minuteOf(day?.open);
  return day?.status === 'open' && open != null && kst.getUTCHours() * 60 + kst.getUTCMinutes() >= open;
}

/**
 * The 자산 row of a Korean index on the chip's basis: the live chip's change with its time ("장중 09:01"), else the
 * close's own date ("12/10 종가") once a later Korean session has opened; otherwise the row as it was. `row`: a briefing
 * move row ({ label, asOf, d1, ... }); `chip`: koreaQuoteChip's model.
 */
export function koreaAssetMove(row, chip, nowMs = Date.now()) {
  if (!row || !chip) return row;
  if (chip.basis === 'live' && Number.isFinite(chip.pct)) return { ...row, asOf: chip.date, d1: chip.pct, basis: `장중 ${chip.time}` };
  const date = chip.date || row.asOf;
  const d1 = Number.isFinite(chip.pct) && chip.date ? chip.pct : row.d1;
  return koreaSessionOpenedSince(date, nowMs) ? { ...row, asOf: date, d1, basis: `${shortDate(date)} 종가` } : row;
}
