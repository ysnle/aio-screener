// The leading companies' own events of the day (market-day company-event facts, src/domain/market/day/company-events.js)
// on 오늘 (one list under 오늘의 핵심), 브리핑 (grouped by theme: 반도체 / AI 인프라 / 광통신 / 전력 / 빅테크·대형주), 테마
// (the theme's named leaders) and 종목 (회사 소식: the company's last five sessions). Each row: date, company and event
// word, the company's move that day, how many reports carried it — no provider named, no post or headline text (the line
// is the app's own words). Loaded with those components, never at boot.
import { leaderEventRows } from '../../domain/market/day/company-events.js';
import { el } from './dom.js';

/** One row: date · line · move · 보도 n건, each piece its own span so the list lays out as columns (regime-quality.css). */
export function leaderEventRowNode(doc, row, className) {
  const li = el(doc, 'li', null, `${className}__row`);
  li.dataset.symbol = row.sym;
  const pieces = [['date', row.parts.date], ['line', row.parts.line], ['move', row.parts.move], ['count', row.parts.count]].filter(([, part]) => part?.text);
  pieces.forEach(([name, part], i) => {
    if (i) li.append(el(doc, 'span', ' · ', `${className}__sep`));
    const link = name === 'line' && row.sourceUrl;
    const span = el(doc, link ? 'a' : 'span', part.text, `${className}__${name}`);
    if (link) span.href = link;
    if (name === 'move') span.dataset.tone = /[+]/.test(part.text) ? 'up' : /[-−]/.test(part.text) ? 'down' : 'flat';
    li.append(span);
  });
  // perCompany rows: the company's other events of that day sit on its 종목 page (회사 소식).
  if (row.parts.more?.text) {
    const a = el(doc, 'a', row.parts.more.text, `${className}__more`);
    a.href = `#ticker?sym=${encodeURIComponent(row.sym)}`;
    a.title = `${row.label} 종목 화면의 회사 소식`;
    li.append(el(doc, 'span', ' · ', `${className}__sep`), a);
  }
  return li;
}

/**
 * The block, or null without rows. `grouped`: one sub-list per theme group (브리핑). `symbol` / `since`: one company's
 * rows, from the carried five-session log when `since` is given (종목).
 * @param {Document} doc
 * @param {object|null} day market-day.json
 * `perCompany`: one row per company and day, its other events as "같은 날 소식 n건 더" to its 종목 page (오늘, 브리핑, 테마 opt in).
 * @param {{ grouped?: boolean, limit?: number, className?: string, symbol?: string|null, since?: string|null, title?: string, perCompany?: boolean }} [options]
 */
export function leaderEventsNode(doc, day, { grouped = false, limit = 8, className = 'leader-events', symbol = null, since = null, title = '주도 기업 소식', perCompany = false } = {}) {
  const rows = leaderEventRows(day, { limit, symbol, since, perCompany });
  if (!rows.length) return null;
  const box = el(doc, 'div', null, `leader-events ${className === 'leader-events' ? '' : className}`.trim());
  box.append(el(doc, 'p', title, `leader-events__title ${className}__title`));
  const list = (items) => {
    const ul = el(doc, 'ul', null, `leader-events__list ${className}__list`);
    for (const row of items) ul.append(leaderEventRowNode(doc, row, 'leader-events'));
    return ul;
  };
  if (!grouped) { box.append(list(rows)); return box; }
  const groups = new Map();
  for (const row of rows) groups.set(row.group, [...(groups.get(row.group) || []), row]);
  for (const [group, items] of groups) box.append(el(doc, 'p', group, `leader-events__group ${className}__group`), list(items));
  return box;
}
