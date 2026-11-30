// The rebound tracker (domain/market/story/rebound-track.js) as one block: the head (the low, which session after it,
// the state word), the ladder of stages it has reached (하락 → 랠리 시도 → 확인 상승일 → 폭 확산 → 재진입 조건 → 지속), one row
// per session with each index's move since the low's close, then the confirm and fail conditions. 시장 상태 owns it (under the session lines); 기술적 분석's 시장 지수 tab carries one line and a link here.
import { el } from './dom.js';
import { say } from '../../domain/shared/claim.js';
import { shortDate } from '../../domain/content/date-labels.js';
import { directionOf } from '../../domain/shared/number.js';
import { REBOUND_TRACK_WORDS as W } from '../../domain/market/story/rebound-track.js';
import { waitingRows } from '../../domain/shared/verdict.js';
import { kindFold, rawTable } from './indicator-face.js';

let stagesModule = null;
// The ladder of the rebound's stages (domain/market/regime/rally-stages.js), a lazy chunk off the home's first load: the
// position line and each known stage under the head, the stages waiting on data and the two exit/return rules in full a
// raw-table fold. Filled into `slot` when the chunk arrives (then `onFill`, so a caller can reopen a fold the reader had
// open before the repaint); nothing without a follow-through episode.
function paintStages(doc, slot, history, asOf, onFill) {
  (stagesModule ||= import('../../domain/market/regime/rally-stages.js')).then(({ rallyStages, RALLY_STAGE_NAMES }) => {
    const ladder = rallyStages(history, { through: asOf });
    if (!ladder) { slot.hidden = true; return; }
    const known = ladder.stages.filter((row) => row.known);
    const head = el(doc, 'p', null, 'rebound-track__stage-head');
    head.append(el(doc, 'b', '반등 단계'), doc.createTextNode(` — ${ladder.at ? RALLY_STAGE_NAMES[ladder.at] : '없음'} (${ladder.stages.findIndex((row) => row.id === ladder.at) + 1}/${ladder.stages.length}단계)`));
    const list = el(doc, 'ol', null, 'rebound-track__stages');
    for (const row of known) {
      const item = el(doc, 'li', null, 'rebound-track__stage');
      item.dataset.stage = row.id;
      item.dataset.met = String(row.met);
      item.append(el(doc, 'b', row.name), el(doc, 'span', row.label, 'rebound-track__stage-state'), doc.createTextNode(row.value ? ` ${row.value}` : ''));
      list.append(item);
    }
    const rules = [ladder.rules.vol, ladder.rules.sma].filter(Boolean).map((rule) => [`${rule.name} (${rule.rule})`, rule.text]);
    const raw = kindFold(doc, 'raw-table', '반등 단계 관측값', rawTable(doc, [...rules, ...waitingRows(ladder.stages)], '반등 단계 관측값'));
    slot.replaceChildren(head, list, raw);
    slot.hidden = false;
    onFill?.();
  }).catch(() => { stagesModule = null; });
}

/**
 * The block for `track`, or null without one. `history` and `asOf` let the block add the stage ladder; `onFill` runs once
 * the ladder is in. `heading` makes the head a section heading of that tag, named 반등 추적 in the screen's index.
 */
export function reboundTrackBlock(doc, track, { history = null, asOf = null, onFill = null, heading = null } = {}) {
  if (!track?.rows?.length) return null;
  const box = el(doc, 'div', null, 'rebound-track');
  box.dataset.part = 'track';
  box.dataset.state = track.state;
  const head = el(doc, heading || 'p', null, 'rebound-track__head');
  if (heading) head.dataset.indexLabel = W.title;
  const word = el(doc, 'span', track.word, 'rebound-track__state');
  word.dataset.state = track.state;
  head.append(el(doc, 'b', W.title), doc.createTextNode(` — ${track.head.text} `), word);
  const table = el(doc, 'table', null, 'rebound-track__table');
  table.append(el(doc, 'caption', say('{d} 종가 대비 등락', { d: shortDate(track.low.date) }).text, 'rebound-track__caption'));
  const top = el(doc, 'tr');
  top.append(el(doc, 'th', '세션'), ...track.columns.map((column) => el(doc, 'th', column.label)));
  const thead = el(doc, 'thead');
  thead.append(top);
  const body = el(doc, 'tbody');
  for (const row of track.rows) {
    const tr = el(doc, 'tr');
    tr.dataset.date = row.date;
    const day = el(doc, 'th', say('{d} · {k}일째', { d: shortDate(row.date), k: String(row.day) }).text);
    day.setAttribute('scope', 'row');
    tr.append(day, ...row.cells.map((cell) => {
      const td = el(doc, 'td', cell.said.text);
      td.dataset.index = cell.id;
      const way = cell.value == null ? 'missing' : directionOf(cell.value, 1);
      if (way === 'up' || way === 'down' || way === 'missing') td.className = `is-${way}`;
      return td;
    }));
    body.append(tr);
  }
  table.append(thead, body);
  const scroll = el(doc, 'div', null, 'rebound-track__scroll');
  scroll.append(table);
  const conds = el(doc, 'ul', null, 'rebound-track__conds');
  for (const [id, cond] of [['confirm', track.confirm], ['fail', track.fail]]) {
    if (!cond?.said?.text) continue;
    const item = el(doc, 'li', null, 'rebound-track__cond');
    item.dataset.cond = id;
    item.dataset.met = String(cond.met);
    const mark = cond.met ? ` (${id === 'confirm' ? W.met : W.broke})` : '';
    item.append(el(doc, 'b', `${W[id]}${mark}`), doc.createTextNode(` ${cond.said.text}`));
    conds.append(item);
  }
  // The last retest of the S&P 500 low against its VIX spike, a dated fact under the conditions.
  if (track.retest?.said?.text) {
    const item = el(doc, 'li', null, 'rebound-track__cond');
    item.dataset.cond = 'retest';
    item.dataset.state = track.retest.state;
    item.append(el(doc, 'b', W.retest), doc.createTextNode(` ${track.retest.said.text}`));
    conds.append(item);
  }
  // The ladder sits under the head: where the rebound stands, before the sessions that show it and the conditions.
  const stages = el(doc, 'div', null, 'rebound-track__ladder');
  stages.hidden = true;
  box.append(head, stages, scroll, conds);
  if (Array.isArray(history) && asOf) paintStages(doc, stages, history, asOf, onFill);
  return box;
}
