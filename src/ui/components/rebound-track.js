// The rebound tracker (domain/market/story/rebound-track.js) as one block of 시장 상태 › 지금: the head (반등 시도 n일째 and
// the low it rose from), the six-stage bar (반등 단계 k/6), the caller's one sentence, the fail line and the 20/50/200-day
// ladder of the tracked indexes. The per-session table, the confirm and retest lines, the stage values and the caller's
// rows are one raw-table fold. 기술적 분석's 시장 지수 tab carries one line and a link here.
import { el } from './dom.js';
import { say } from '../../domain/shared/claim.js';
import { shortDate } from '../../domain/content/date-labels.js';
import { directionOf } from '../../domain/shared/number.js';
import { REBOUND_TRACK_WORDS as W } from '../../domain/market/story/rebound-track.js';
import { waitingRows } from '../../domain/shared/verdict.js';
import { kindFold, rawTable } from './indicator-face.js';
import { stageTones } from './regime-tones.js';

let stagesModule = null;
// The ladder of the rebound's stages (domain/market/regime/rally-stages.js), a lazy chunk: one bar of all six stages under
// the head ("반등 단계 k/6: 단계명"), each stage's value and the two exit/return rules into the block's raw fold.
// `failed`: the tracked rebound closed under its low (the track's fail.met); with the ladder's own giveback (`eroded`) it turns
// the stages met to the neutral tone and the stage that gave way to the warning tone, with its word (regime-tones.js).
function paintStages(doc, slot, rawRows, history, asOf, onFill, failed = false) {
  (stagesModule ||= import('../../domain/market/regime/rally-stages.js')).then(({ rallyStages, rallyStageName }) => {
    const ladder = rallyStages(history, { through: asOf });
    if (!ladder) { slot.hidden = true; return; }
    const at = ladder.stages.findIndex((row) => row.id === ladder.at);
    const head = el(doc, 'p', ladder.at ? say('반등 단계 {k}/{n}: {name}', { k: String(at + 1), n: String(ladder.stages.length), name: rallyStageName(ladder) }).text : '반등 단계 없음', 'rebound-track__stage-head');
    const bar = el(doc, 'ol', null, 'rebound-track__stages');
    bar.setAttribute('aria-label', head.textContent);
    const tones = stageTones(ladder, { failed });
    ladder.stages.forEach((row, index) => {
      const item = el(doc, 'li', row.name, 'rebound-track__stage');
      item.dataset.stage = row.id;
      item.dataset.met = String(row.known && row.met);
      item.dataset.tone = tones[index].tone;
      if (tones[index].word) item.append(doc.createTextNode(' '), el(doc, 'span', tones[index].word, 'rebound-track__stage-word'));
      if (index === at) item.setAttribute('aria-current', 'step');
      bar.append(item);
    });
    slot.replaceChildren(head, bar);
    slot.hidden = false;
    const rules = [ladder.rules.vol, ladder.rules.sma].filter(Boolean).map((rule) => [`${rule.name} (${rule.rule})`, rule.text]);
    const stages = ladder.stages.filter((row) => row.known).map((row) => [row.name, [row.label, row.value].filter(Boolean).join(' ')]);
    rawRows.replaceChildren(rawTable(doc, [...stages, ...rules, ...waitingRows(ladder.stages)], '반등 단계 관측값'));
    onFill?.();
  }).catch(() => { stagesModule = null; });
}

/** 오늘's rebound block: the stage head and the six-stage bar alone into `slot` (hidden until the stages load). */
export function paintReboundStages(doc, slot, history, asOf) {
  slot.hidden = true;
  paintStages(doc, slot, el(doc, 'div'), history, asOf, null);
}

/** The tracked indexes on their 20-, 50- and 200-day lines and their up-streaks (rebound-track.js reboundLadderOf). */
function linesTable(doc, ladder) {
  if (!ladder?.rows?.length) return null;
  const table = el(doc, 'table', null, 'rebound-track__table rebound-track__lines');
  table.dataset.part = 'lines';
  const top = el(doc, 'tr');
  top.append(el(doc, 'th', '지수'), ...ladder.rows[0].cells.map((cell) => el(doc, 'th', `${cell.n}일선`)), el(doc, 'th', W.streak, 'rebound-track__streak'));
  const thead = el(doc, 'thead');
  thead.append(top);
  const body = el(doc, 'tbody');
  for (const row of ladder.rows) {
    const tr = el(doc, 'tr');
    tr.dataset.index = row.id;
    const name = el(doc, 'th', row.label);
    name.setAttribute('scope', 'row');
    // A phone reads each cell as 위/아래 and the distance (rebound-track.css); the crossing dates and the streak are the
    // fold's dated lines there (reboundTrackBlock).
    tr.append(name, ...row.cells.map((cell) => {
      const td = el(doc, 'td', null, cell.over == null ? 'is-missing' : cell.over ? 'is-up' : 'is-down');
      td.dataset.line = String(cell.n);
      const gap = cell.over == null ? '' : cell.said.text.split(' · ').at(-1).split(' ').at(-1);
      td.append(el(doc, 'span', cell.said.text, 'rebound-track__full'));
      if (gap) td.append(el(doc, 'span', `${cell.over ? W.above : W.below} ${gap}`, 'rebound-track__short'));
      return td;
    }), el(doc, 'td', row.streakSaid.text, 'rebound-track__streak'));
    body.append(tr);
  }
  table.append(thead, body);
  const scroll = el(doc, 'div', null, 'rebound-track__scroll');
  scroll.append(table);
  return scroll;
}

// One row per session since the low with each index's move from the low's close: the raw table of the tracker.
function sessionTable(doc, track) {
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
  return scroll;
}

const condLine = (doc, id, cond, label) => {
  const item = el(doc, 'p', null, 'rebound-track__cond');
  item.dataset.cond = id;
  item.dataset.met = String(!!cond.met);
  item.append(el(doc, 'b', label), doc.createTextNode(` ${cond.said.text}`));
  return item;
};

/**
 * The block for `track`, or null without one. `lead`: the caller's sentence nodes under the stage bar; `raw`: nodes the
 * raw fold carries after the session table. `history` and `asOf` add the stage bar; `onFill` runs once it is in.
 */
export function reboundTrackBlock(doc, track, { history = null, asOf = null, onFill = null, lead = [], raw = [] } = {}) {
  if (!track?.rows?.length) return null;
  const box = el(doc, 'div', null, 'rebound-track');
  box.dataset.part = 'track';
  box.dataset.state = track.state;
  // One name for the count of days (DESIGN §3): "반등 시도 n일째"; the low it rose from beside it.
  const head = el(doc, 'h2', null, 'rebound-track__head');
  const word = el(doc, 'span', say('{w} {k}일째', { w: track.word, k: String(track.day) }).text, 'rebound-track__state');
  word.dataset.state = track.state;
  head.append(word, el(doc, 'span', say('{d} 저점 뒤', { d: shortDate(track.low.date) }).text, 'rebound-track__low'));
  const stages = el(doc, 'div', null, 'rebound-track__ladder');
  stages.hidden = true;
  const fail = track.fail?.said?.text ? condLine(doc, 'fail', track.fail, `${W.fail}${track.fail.met ? ` (${W.broke})` : ''}`) : null;
  const stageRows = el(doc, 'div', null, 'rebound-track__stage-rows');
  const extra = [];
  if (track.confirm?.said?.text) extra.push(condLine(doc, 'confirm', track.confirm, `${W.confirm}${track.confirm.met ? ` (${W.met})` : ''}`));
  // The last retest of the S&P 500 low against its VIX spike, a dated fact.
  if (track.retest?.said?.text) { const retest = condLine(doc, 'retest', { met: false, said: track.retest.said }, W.retest); retest.dataset.state = track.retest.state; extra.push(retest); }
  const dated = track.ladder?.rows?.length ? el(doc, 'ul', null, 'rebound-track__dated') : null;
  if (dated) dated.append(...track.ladder.rows.map((row) => el(doc, 'li', row.said.text)));
  const fold = kindFold(doc, 'raw-table', '세션별 등락과 반등 단계 관측값', [sessionTable(doc, track), stageRows, ...extra, ...(dated ? [dated] : []), ...raw]);
  box.append(head, stages, ...lead, ...[fail, linesTable(doc, track.ladder)].filter(Boolean), fold);
  if (Array.isArray(history) && asOf) paintStages(doc, stages, stageRows, history, asOf, onFill, !!track.fail?.met);
  return box;
}
