// A moment's Korean-time stamp, for the lazy readers of a moving price or an estimate's collection time (the boot set
// reads date-labels.js only for its day and month words, so these two live apart from it).
import { isIsoDay } from '../shared/session-date.js';
import { shortDate } from './date-labels.js';

// A print's moment in Korean time, "12/1 21:05" — the stamp two readings of one moving price carry so they read apart.
export function kstMinute(iso) {
  const ms = Date.parse(iso || '');
  if (!Number.isFinite(ms)) return '';
  const kst = new Date(ms + 9 * 3600000);
  return `${kst.getUTCMonth() + 1}/${kst.getUTCDate()} ${kst.toISOString().slice(11, 16)}`;
}

// A stamp's Korean day as M/D (a 22:30Z fetch is the next day in Korea); a bare YYYY-MM-DD stays that day.
export const kstShortDate = (iso) => (isIsoDay(iso) ? shortDate(iso) : kstMinute(iso).split(' ')[0]);
