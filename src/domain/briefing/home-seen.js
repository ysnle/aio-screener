// The snapshot 오늘 keeps between visits for its "지난 방문 뒤 바뀐 것" line (home-since.js reads two of them). Small and
// static, so a first visit (no stored snapshot) never loads the comparison. Pure.
import { isIsoDay } from '../shared/session-date.js';

export const HOME_SEEN_VERSION = 1;
export const SEEN_STATES = Object.freeze(['favorable', 'neutral', 'burden']);
export const seenItemKey = (item) => `${item?.day || item?.date || ''}|${item?.title || ''}`;

/**
 * The snapshot kept between visits: the close the verdict is on, each tallied axis's state, the dated schedule items shown
 * and the last date the list reached (an item dated past it had not come into view yet, so it is not "new").
 * @param {{regime?: object, items?: Array<{day?: string, date?: string, title?: string}>, nowMs?: number}} input
 */
export function homeSeenSnapshot({ regime = null, items = [], nowMs = Date.now() } = {}) {
  const axes = Object.fromEntries((regime?.axes || []).filter((row) => row?.id && row.id !== 'korea' && SEEN_STATES.includes(row.state)).map((row) => [row.id, row.state]));
  const dated = (Array.isArray(items) ? items : []).filter((item) => isIsoDay(String(item?.day || item?.date || '')) && item.title);
  return { v: HOME_SEEN_VERSION, at: nowMs, asOf: regime?.asOf || null, axes, items: dated.map(seenItemKey), horizon: dated.map((item) => item.day || item.date).sort().at(-1) || null };
}

/** A stored snapshot read back, or null when it is missing, of another version or malformed. */
export function parseHomeSeen(text) {
  try {
    const value = JSON.parse(String(text || ''));
    return value?.v === HOME_SEEN_VERSION && value.axes && typeof value.axes === 'object' && Array.isArray(value.items) ? value : null;
  } catch (_) { return null; }
}
