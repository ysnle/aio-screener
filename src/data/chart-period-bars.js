// Weekly and monthly bars a reading may use; apart from chart-bars.js, which the boot set loads.
import { completedBars } from './chart-bars.js';
import { resolveMarketCalendarSession } from '../domain/market/session/market-calendar.js';

/**
 * The weekly or monthly bars a reading may use — the last bar is left out while its period is
 * still open (a week until its Friday session has closed, a month until the next month begins), so the weekly chip and
 * the read line do not change on a close that is not the period's. The chart still draws the open bar. Other intervals
 * pass through.
 */
export function completedPeriodBars(bars, payload, id, nowMs = Date.now()) {
  const last = bars?.at?.(-1);
  if (!last || (id !== '1wk' && id !== '1mo') || typeof last.time !== 'string') return bars;
  const zone = payload?.meta?.exchangeTimezoneName || 'America/New_York';
  const today = new Date(nowMs).toLocaleDateString('en-CA', { timeZone: zone });
  if (id === '1mo') return today.slice(0, 7) > last.time.slice(0, 7) ? bars : bars.slice(0, -1);
  const d = new Date(`${last.time}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) + 4);
  // The week's last session by the market calendar: a Friday holiday (Good Friday, a KRX closure) ends it on Thursday,
  // so the week reads as done once Thursday has closed, not only on Saturday.
  const market = zone === 'Asia/Seoul' ? 'KR' : 'US';
  for (let back = 0; back < 4 && resolveMarketCalendarSession({ market, date: d.toISOString().slice(0, 10) }).status === 'closed'; back += 1) d.setUTCDate(d.getUTCDate() - 1);
  const lastSession = d.toISOString().slice(0, 10);
  if (today > lastSession) return bars;
  if (today < lastSession) return bars.slice(0, -1);
  // The last session itself: the week is done once that session has closed (completedBars' rule for the day bar).
  const daily = completedBars([{ ...last, time: today }], payload, nowMs);
  return daily.droppedLive ? bars.slice(0, -1) : bars;
}
