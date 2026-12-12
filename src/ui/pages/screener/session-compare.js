// 지난 세션 비교: under the head sentence, what entered and left the screen since the last completed session this browser
// viewed it. Loaded after the table paints (page.js); in a browser that keeps no local store, or for a screen the reader is editing, it shows
// nothing. 새로 통과 narrows the table to those rows; 빠짐 and 자료 부족 list rows that are no longer in it, each with the
// condition that turned over.
import { sessionSnapshot, diffSessions } from '../../../domain/screener/session-diff.js';
import { buildRankingIdentity } from '../../../domain/screener/model-fingerprint.js';
import { marketRankingMetadata } from '../../../domain/screener/factor-ranks.js';
import { numberText } from '../../../domain/screener/row-presentation.js';
import { parseConditionValue } from '../../../domain/screener/custom-conditions.js';
import { shortDate } from '../../../domain/content/date-labels.js';
import { selectScreenerState } from '../../../state/selectors/screener.js';
import { screenerSessionStoreFor } from '../../../storage/screener-sessions.js';
import { screenBoundsText, screenFieldLabel, screenFieldUnit, screenFieldWord } from './filters.js';
import { scopedRows, selectedValue } from './model.js';

const SETS = Object.freeze([['entered', '새로 통과'], ['left', '빠짐'], ['unknown', '자료 부족으로 바뀜']]);
const LIST_LIMIT = 12;

const valueText = (field, value) => (typeof value === 'number' ? `${numberText(value, Number.isInteger(value) ? 0 : 1)}${screenFieldUnit(field)}` : String(screenFieldWord(field, value)));

/** One flipped condition: '3개월 수익률 4.2% → -1.3%, 기준 0% 이상', or the condition alone when a value was not kept. */
export function flipText(flip) {
  const { leaf } = flip;
  const label = screenFieldLabel(leaf.field);
  const bounds = leaf.type ? `기준 ${screenBoundsText(leaf)}${leaf.negated ? ' 아님' : ''}` : '';
  if (flip.valuesKnown) return `${label} ${valueText(leaf.field, flip.from)} → ${valueText(leaf.field, flip.to)}${bounds ? `, ${bounds}` : ''}`;
  return [label, bounds].filter(Boolean).join(' ');
}

const missingInputs = (entry) => [...new Set(entry.flips.map((flip) => screenFieldLabel(flip.leaf.field)))].join('·') || '판단 자료';
/** The line for one transition entry: 자료 부족 names the missing input, the others the condition that turned over. */
export function transitionText(kind, entry) {
  if (kind === 'unknown') return `자료 부족 — ${missingInputs(entry)}`;
  return entry.flips.map(flipText).join(' / ') || (kind === 'entered' ? '조건 충족' : '조건 미충족');
}

/** The three counts the line prints, from a comparable diff: pass→fail, pass→unknown and every new pass. */
export function sessionCounts(diff) {
  const unknown = diff.toUnknown.filter((entry) => entry.from === 'pass');
  return { entered: diff.entered, left: diff.left, unknown };
}

export function createSessionCompare(ctx) {
  const { documentRef, store, root, bag } = ctx;
  const sessions = screenerSessionStoreFor(root);
  if (!sessions.available) return null;
  let key = null;
  let view = null; // { counts, prevSession }
  let focus = null;
  let generation = 0;

  // The reader's own screen as viewed: a default or saved screen with no edited condition and no table-only condition.
  const viewedScreen = (preview) => {
    if (!preview?.definition || ctx.activeResult || ctx.readBuilderConditions?.().length) return null;
    const own = new Set((ctx.defaultScreens?.() || []).map((screen) => screen.definition?.definitionHash));
    if (!own.has(ctx.activeDefinition?.definitionHash)) return null;
    if (['scr-market', 'scr-cap', 'scr-setup'].some((id) => selectedValue(documentRef, id))) return null;
    if (documentRef.getElementById('scr-watchlist-only')?.checked || parseConditionValue(selectedValue(documentRef, 'scr-custom-conditions')).length) return null;
    const market = selectedValue(documentRef, 'scr-listing-market') || 'US';
    const metadata = selectScreenerState(store.getState())?.metadata || {};
    const ranking = marketRankingMetadata(metadata, market);
    if (ranking.available === false || root?._aioRankingHold) return null;
    const sessionDate = String(metadata.factorSessionDateByMarket?.[market] || '').slice(0, 10);
    const rankingIdentity = buildRankingIdentity({ appliedFactorWeights: ranking.appliedFactorWeights, activeFactors: ranking.activeFactors, factorDefinitions: ranking.factorDefinitions });
    return { preview, market, sessionDate, rankingIdentity, id: `${preview.definition.definitionHash}|${market}|${sessionDate}|${rankingIdentity}` };
  };

  // One line in the data fold says where the comparison lives, once the store has answered.
  const noteFold = () => {
    const fold = documentRef.getElementById('scr-data-status');
    if (!fold || documentRef.getElementById('scr-session-note')) return;
    const note = documentRef.createElement('p');
    note.id = 'scr-session-note';
    note.className = 'sx-meta';
    note.textContent = '지난 세션 비교는 이 브라우저에만 남습니다.';
    fold.append(note);
  };
  const symbolOf = (row) => row?.sym || row?.symbol;
  const setOf = (name) => new Set((view?.counts[name] || []).map((entry) => entry.symbol));

  function host() {
    let line = documentRef.getElementById('scr-session-diff');
    if (line) return line;
    const anchor = documentRef.getElementById('scr-result-held') || documentRef.getElementById('screener-result-count')?.parentElement;
    if (!anchor) return null;
    line = documentRef.createElement('div');
    line.id = 'scr-session-diff';
    line.className = 'scr-session-diff';
    line.setAttribute('role', 'group');
    line.setAttribute('aria-label', '지난 세션 비교');
    line.addEventListener('click', onClick);
    anchor.after(line);
    return line;
  }

  function draw() {
    const line = host();
    if (!line) return;
    if (!view) { line.hidden = true; line.replaceChildren(); return; }
    line.hidden = false;
    const head = documentRef.createElement('p');
    head.className = 'scr-session-line sx-meta';
    head.append(documentRef.createTextNode(`${shortDate(view.prevSession)} 종가 대비 `));
    SETS.forEach(([name, label], index) => {
      if (index) head.append(documentRef.createTextNode(' · '));
      const count = view.counts[name].length;
      if (!count) { head.append(documentRef.createTextNode(`${label} 0`)); return; }
      const button = documentRef.createElement('button');
      button.type = 'button';
      button.className = 'sx-link scr-session-count';
      button.dataset.sessionSet = name;
      button.setAttribute('aria-pressed', String(focus === name));
      button.textContent = `${label} ${count}`;
      head.append(button);
    });
    if (focus) {
      const clear = documentRef.createElement('button');
      clear.type = 'button';
      clear.className = 'sx-link scr-session-clear';
      clear.dataset.sessionSet = '';
      clear.textContent = '비교 해제';
      head.append(documentRef.createTextNode(' '), clear);
    }
    const parts = [head];
    if (focus === 'left' || focus === 'unknown') parts.push(listFor(focus));
    line.replaceChildren(...parts);
  }

  function listFor(name) {
    const rows = new Map((ctx.activePreview?.rows || []).map((row) => [symbolOf(row), row]));
    const entries = view.counts[name];
    const list = documentRef.createElement('ul');
    list.className = 'scr-dropped-list scr-session-list';
    list.setAttribute('aria-label', name === 'left' ? '빠진 종목' : '자료 부족으로 바뀐 종목');
    entries.slice(0, LIST_LIMIT).forEach((entry) => {
      const row = rows.get(entry.symbol);
      const item = documentRef.createElement('li');
      const open = documentRef.createElement('button');
      open.type = 'button';
      open.className = 'scr-dropped-sym';
      const code = documentRef.createElement('b');
      code.textContent = entry.symbol;
      const label = documentRef.createElement('span');
      label.textContent = row?.name || '';
      open.append(code, label);
      open.setAttribute('aria-label', `${entry.symbol} 근거 보기`);
      if (row) open.dataset.sessionRow = entry.symbol; else open.disabled = true;
      const why = documentRef.createElement('span');
      why.className = 'scr-dropped-why';
      why.textContent = transitionText(name, entry);
      item.append(open, why);
      list.append(item);
    });
    if (entries.length > LIST_LIMIT) {
      const more = documentRef.createElement('li');
      more.className = 'scr-session-more sx-meta';
      more.textContent = `외 ${entries.length - LIST_LIMIT}종목`;
      list.append(more);
    }
    return list;
  }

  function onClick(event) {
    const rowButton = event.target.closest?.('[data-session-row]');
    if (rowButton) {
      event.preventDefault(); event.stopPropagation();
      const row = (ctx.activePreview?.rows || []).find((item) => symbolOf(item) === rowButton.dataset.sessionRow);
      if (row) ctx.explainRow?.(row);
      return;
    }
    const button = event.target.closest?.('[data-session-set]');
    if (!button) return;
    event.preventDefault(); event.stopPropagation();
    const name = button.dataset.sessionSet;
    const returnTo = name || focus;
    focus = !name || focus === name ? null : name;
    draw();
    ctx.renderNow();
    // WCAG 2.4.3: the line is redrawn; focus goes back to the count that was pressed (비교 해제 returns to its count).
    documentRef.querySelector(`#scr-session-diff [data-session-set="${returnTo}"]`)?.focus?.({ preventScroll: true });
  }

  const compare = {
    marks: () => (view ? setOf('entered') : null),
    focusSet: () => (focus === 'entered' ? setOf('entered') : null),
    /** The inspector line for a row that entered, left or lost an input since the previous session. */
    changeLine(row) {
      if (!view) return '';
      const symbol = symbolOf(row);
      for (const [name, label] of SETS) {
        const entry = view.counts[name].find((item) => item.symbol === symbol);
        if (entry) return `${shortDate(view.prevSession)} 종가 대비 ${label} — ${name === 'unknown' ? missingInputs(entry) : transitionText(name, entry)}`;
      }
      return '';
    },
    sync(preview) {
      const viewed = viewedScreen(preview);
      if (!viewed) {
        key = null;
        if (view) { view = null; focus = null; draw(); ctx.renderNow(); }
        return;
      }
      if (viewed.id === key && viewed.preview === compare.preview) return;
      key = viewed.id;
      compare.preview = viewed.preview;
      const run = ++generation;
      const later = root?.requestIdleCallback ? (fn) => root.requestIdleCallback(fn, { timeout: 2000 }) : (fn) => setTimeout(fn, 0);
      later(() => {
        if (run !== generation || !ctx.mountActive) return;
        const snapshot = sessionSnapshot({ definition: viewed.preview.definition, rows: scopedRows(viewed.preview.rows || [], viewed.market), market: viewed.market, sessionDate: viewed.sessionDate, rankingIdentity: viewed.rankingIdentity });
        if (!snapshot) return;
        sessions.remember(snapshot).then((pair) => {
          if (run !== generation || !ctx.mountActive) return;
          noteFold();
          const diff = pair.current?.sessionDate === snapshot.sessionDate ? diffSessions(pair.previous, pair.current) : null;
          const had = !!view;
          view = diff?.comparable ? { counts: sessionCounts(diff), prevSession: diff.prevSession } : null;
          focus = null;
          draw();
          if (view || had) ctx.renderNow();
          if (ctx.activeRow) ctx.renderWhyDrawer?.(ctx.activeRow);
        }).catch(() => {});
      });
    }
  };
  ctx.sessionCompare = compare;
  bag?.add(() => {
    generation += 1;
    if (ctx.sessionCompare === compare) ctx.sessionCompare = null;
    documentRef.getElementById('scr-session-diff')?.remove();
  });
  return compare;
}
