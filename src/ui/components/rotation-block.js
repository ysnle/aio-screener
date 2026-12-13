// The rotation read (src/domain/market/rotation/rotation-read.js) painted: 오늘's compact strip (each group's session
// median beside the equal-weight reference on one two-sided scale) and 시장 상태's heat rows (groups × windows, each cell
// the group's median and its distance from the reference). The domain owns every number and word; this only lays them out.
import { el } from './dom.js';
import { signedFill, signedScale, signedTrack } from './signed-bar.js';
import { signedText, changeText } from '../../domain/shared/number.js';
import { shortDate } from '../../domain/content/date-labels.js';
import { ROTATION_GROUPS, ROTATION_REFERENCE_LABEL, rotationCountOf } from '../../domain/market/rotation/rotation-read.js';

const ROWS = [...ROTATION_GROUPS.map((spec) => spec.id), 'market'];
export const ROTATION_REFERENCE_FACE = '추적 종목 가운데값';

/**
 * 오늘: one horizontal strip, a cell per group and the reference in the session's order (furthest ahead first): its name,
 * the session median with a small bar on a shared scale, and the twenty-session median under it. The cells wrap on a
 * narrow screen, never scroll. null without the session window.
 */
export function rotationChips(doc, rotation) {
  const day = rotation?.windows?.find((item) => item.id === 'd1');
  if (!day) return null;
  const long = rotation.windows.find((item) => item.id === 's20') || null;
  const ids = ROWS.filter((id) => day.cells[id]).sort((a, b) => (a === 'market') - (b === 'market') || day.cells[b].median - day.cells[a].median);
  const max = signedScale(ids.map((id) => day.cells[id].median), 2);
  const wrap = el(doc, 'ol', null, 'rotation-chips');
  wrap.dataset.sectionVisual = 'rotation-strip';
  wrap.setAttribute('aria-label', `묶음 중앙값 등락, ${shortDate(rotation.asOf)} 하루와 20거래일`);
  for (const id of ids) {
    const cell = el(doc, 'li', null, 'rotation-chips__cell');
    cell.dataset.group = id;
    cell.dataset.side = id === 'market' ? 'ref' : day.leaders.includes(id) ? 'lead' : day.laggards.includes(id) ? 'lag' : '';
    const value = day.cells[id].median;
    // The reference cell in plain words on 오늘 ("추적 종목 가운데값"): the median of every tracked stock, not a group.
    cell.append(el(doc, 'span', id === 'market' ? ROTATION_REFERENCE_FACE : rotation.labelOf(id), 'rotation-chips__label'),
      el(doc, 'b', changeText(value), `rotation-chips__value ${value > 0 ? 'is-up' : value < 0 ? 'is-down' : ''}`.trim()),
      signedTrack(doc, [signedFill(doc, value, max, { tone: id === 'market' ? 'bench' : 'dir' })], 'rotation-chips__track'));
    if (long?.cells[id]) cell.append(el(doc, 'span', `20거래일 ${changeText(long.cells[id].median)}`, 'rotation-chips__long'));
    wrap.append(cell);
  }
  return wrap;
}

/**
 * 시장 상태: groups × windows. Each cell prints the group's median and its distance from the reference in %p; its tone is
 * the side of that distance against the window's line (data-side lead/lag). The head row names each window's state word.
 */
export function rotationHeat(doc, rotation, { sortBy = null, link = null, pairs = [], omit = [] } = {}) {
  // `omit`: windows another block of the same screen already prints (테마 요약's day bars carry the session's medians);
  // the pairs under the table still read every window.
  const all = rotation?.windows || [];
  const windows = all.filter((win) => !omit.includes(win.id));
  if (!windows.length) return null;
  // 테마와 섹터 orders the groups by their distance from the reference over one window (the strongest first).
  const by = sortBy ? windows.find((win) => win.id === sortBy) : null;
  const rows = by ? [...ROWS.filter((id) => id !== 'market').sort((a, b) => (by.rel[b] ?? -Infinity) - (by.rel[a] ?? -Infinity)), 'market'] : ROWS;
  const table = el(doc, 'table', null, 'rotation-heat');
  table.dataset.sectionVisual = 'rotation-heat';
  // The face word for the median is 중간값 (face-terms.js median.plain); 중앙값 stood here without a gloss.
  const caption = el(doc, 'caption', `묶음 중간값과 ${ROTATION_REFERENCE_LABEL}(${rotationCountOf(rotation, 'market', windows) ?? rotation.marketCount}종목) 대비 차이, ${shortDate(rotation.asOf)} 종가`, 'rotation-heat__caption');
  const head = el(doc, 'tr');
  // The head names the period only; each window's state word is the sentence above the table's (it wrapped a phone
  // column to three lines), kept on the header's hover.
  const periodOf = (win) => (win.id === 'low' && rotation.low ? `${shortDate(rotation.low)} 저점 뒤` : win.label);
  head.append(el(doc, 'th', '묶음(종목 수)'), ...windows.map((win) => {
    const th = el(doc, 'th', periodOf(win));
    // A counted window names its sessions' dates (12/4: "20거래일" beside the theme list's "1개월", a session apart and of
    // opposite signs, with no dates on either; theme-read.js themeMonthWindow dates the month the same way).
    // The range may break after its "~" so a phone column is as wide as its numbers, not as its dates.
    if (win.sessions > 1 && win.id !== 'low' && win.first && win.to) {
      const range = el(doc, 'small', ` ${shortDate(win.first)}~`, 'rotation-heat__window');
      range.append(doc.createElement('wbr'), shortDate(win.to));
      th.append(range);
    }
    if (win.word) th.title = win.word;
    return th;
  }));
  const body = el(doc, 'tbody');
  for (const id of rows) {
    const tr = el(doc, 'tr');
    tr.dataset.group = id;
    // The count is the members the shown medians were computed over (a member missing a return drops out), not the
    // registered list; windows that counted different members show the range.
    const name = `${rotation.labelOf(id)} ${rotationCountOf(rotation, id, windows) ?? 0}`;
    const themeId = id !== 'market' && link ? link(id) : null;
    const rowHead = el(doc, 'th', themeId ? null : name);
    rowHead.scope = 'row';
    // 테마와 섹터: each group opens its theme's detail.
    if (themeId) { const b = el(doc, 'button', name, 'rotation-heat__open'); b.type = 'button'; b.dataset.action = 'showThemeDetail'; b.dataset.arg = themeId; rowHead.append(b); }
    tr.append(rowHead);
    for (const win of windows) {
      const cell = win.cells[id];
      const td = el(doc, 'td', null);
      if (!cell) { td.textContent = '자료 없음'; tr.append(td); continue; }
      td.dataset.side = id === 'market' ? 'ref' : win.leaders.includes(id) ? 'lead' : win.laggards.includes(id) ? 'lag' : '';
      td.append(el(doc, 'span', changeText(cell.median), 'rotation-heat__value'));
      if (id !== 'market') td.append(el(doc, 'small', `${signedText(win.rel[id], 1, '%p')}`, 'rotation-heat__rel'));
      tr.append(td);
    }
    body.append(tr);
  }
  const thead = el(doc, 'thead');
  thead.append(head);
  table.append(caption, thead, body);
  const wrap = el(doc, 'div', null, 'rotation-heat-wrap');
  wrap.append(table);
  // The pairs (rotation-pairs.js rotationPairRows): a small list under the table, one line each — which side is ahead per
  // period in words; the gaps in %p are each line's hover.
  if (pairs.length) {
    const list = el(doc, 'ul', null, 'rotation-heat__pairs');
    for (const pair of pairs) {
      const said = all.filter((win) => pair.cells[win.id]).map((win) => [periodOf(win), pair.cells[win.id]]);
      const li = el(doc, 'li', null);
      li.append(el(doc, 'b', pair.label), doc.createTextNode(` ${said.map(([period, cell]) => `${period} ${cell.word}`).join(', ')}`));
      li.title = said.map(([period, cell]) => `${period} ${signedText(cell.gap, 1, '%p')}`).join(', ');
      list.append(li);
    }
    wrap.append(list);
  }
  return wrap;
}
