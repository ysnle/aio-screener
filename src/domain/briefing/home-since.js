// 오늘's "지난 방문 뒤 바뀐 것" line (UX-05, the reader who comes back every day): which verdict axes changed state and
// which schedule items were newly added since the reader last opened 오늘. The caller keeps one small snapshot between
// visits (home-seen.js, through the platform storage gateway) and loads this module only when one is stored: a first
// visit has no snapshot and gets no line. Pure.
import { say, NOTHING } from '../shared/claim.js';
import { shortDate } from '../content/date-labels.js';
import { STATE_LABELS } from '../shared/market-vocabulary.js';
import { homeSeenSnapshot, SEEN_STATES as STATES, seenItemKey as itemKey } from './home-seen.js';

export { homeSeenSnapshot, parseHomeSeen } from './home-seen.js';
const AXES_SAID = 3;
const ITEMS_SAID = 2;

/**
 * The line: "지난 방문(12/10) 뒤 시장 폭 중립 → 부담, 심리 부담 → 중립. 새 일정 12/15 오라클 실적." — NOTHING on a first visit
 * (`prev` null) or when nothing changed. `regime` gives the axes' names; `items` the schedule as shown now.
 */
export function homeSinceSaid(prev, { regime = null, items = [] } = {}) {
  if (!prev) return NOTHING;
  const now = homeSeenSnapshot({ regime, items });
  const titleOf = new Map((regime?.axes || []).map((row) => [row.id, row.title || row.id]));
  const turned = Object.entries(now.axes).filter(([id, state]) => STATES.includes(prev.axes[id]) && prev.axes[id] !== state)
    .map(([id, state]) => `${titleOf.get(id)} ${STATE_LABELS[prev.axes[id]]} → ${STATE_LABELS[state]}`);
  const seen = new Set(prev.items);
  const added = (Array.isArray(items) ? items : []).filter((item) => {
    const date = item?.day || item?.date;
    return item?.title && !seen.has(itemKey(item)) && !!prev.horizon && date <= prev.horizon;
  }).map((item) => `${item.when || shortDate(item.day || item.date)} ${item.title}`);
  if (!turned.length && !added.length) return NOTHING;
  const axesText = turned.length ? `${turned.slice(0, AXES_SAID).join(', ')}${turned.length > AXES_SAID ? ` 외 ${turned.length - AXES_SAID}개` : ''}` : '';
  const itemsText = added.length ? `새 일정 ${added.slice(0, ITEMS_SAID).join(', ')}${added.length > ITEMS_SAID ? ` 외 ${added.length - ITEMS_SAID}건` : ''}` : '';
  const since = prev.asOf ? `지난 방문(${shortDate(prev.asOf)} 종가 기준) 뒤` : '지난 방문 뒤';
  return say(`${since} ${[axesText, itemsText].filter(Boolean).join('. ')}.`);
}
