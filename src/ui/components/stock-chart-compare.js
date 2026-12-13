// v58.79 (owner 2026-10-25, chart review): compare the stock with up to three other symbols on the same daily chart —
// same-theme chips (smallest sub-theme first) or any ticker typed in — rebased to the stock's close at the start of the
// last six months, plus a period-return table. The picks stay in memory for this page; nothing is stored.
import { chartPeers, rebasedLine, periodReturns, alignedPeriodReturns, alignedEnd, COMPARE_PERIODS, COMPARE_MAX, COMPARE_WINDOW } from '../../domain/technical/chart-compare.js';
import { normalizeTickerInput } from '../../domain/instruments/ticker-symbol.js';
import { completedSettledBars } from '../../data/settled-daily-bars.js';
import { changeText } from '../../domain/shared/number.js';
import { el } from './dom.js';
import { controlSlot } from './stock-chart-controls.js';

const COLORS = ['#3a7bd5', '#b5487a', '#5a9e6f'];
const PICKS = new Map();
const BARS = new Map();

// A cached series older than the stock's last completed day is fetched again (the cache never expired, so a
// redraw for a new close kept the pick's old end).
async function barsFor(root, sym, latest = null) {
  const cached = BARS.get(sym);
  if (cached && (!latest || cached.at(-1)?.time >= latest)) return cached;
  const payload = await Promise.resolve().then(() => root._aioFetchYahooChartData?.(sym, '2y', '1d')).catch(() => null);
  const { bars } = completedSettledBars(root, sym, payload);
  const out = bars.length >= 22 ? bars : null;
  if (out) BARS.set(sym, out);
  return out;
}

/**
 * What a press on `pick` does: 'remove' a drawn pick, 'add' while under the cap, 'full' at the cap (the line the
 * reader chose stays; the status says to take one out), 'none' for an empty pick or the stock itself.
 */
export function comparePickAction(picks, pick, sym) {
  if (!pick || pick === sym) return 'none';
  if (picks.includes(pick)) return 'remove';
  return picks.length >= COMPARE_MAX ? 'full' : 'add';
}
export const compareFullText = () => `비교는 ${COMPARE_MAX}개까지입니다, 하나를 빼고 다시 넣으세요`;

/**
 * One ticket per pick: a bars request answers only if no later add or remove of the same pick came after it, so an
 * add, remove and re-add while the first request is pending draws one line, not two.
 */
export function pickTickets() {
  const issued = new Map();
  return {
    issue: (pick) => { const ticket = (issued.get(pick) || 0) + 1; issued.set(pick, ticket); return ticket; },
    current: (pick, ticket) => issued.get(pick) === ticket
  };
}

/** The row name of a pick whose latest close is an earlier day's: "SPY (12/11 종가)". */
export function compareRowName(name, end) {
  return end?.carried ? `${name} (${Number(end.date.slice(5, 7))}/${Number(end.date.slice(8, 10))} 종가)` : name;
}

export function attachChartCompare({ doc, root, sym, instance, analysis }) {
  doc.getElementById('stock-chart-compare')?.remove();
  doc.getElementById('stock-chart-compare-read')?.remove();
  const slot = controlSlot(doc, 'compare');
  if (!instance?.chart || !slot) return null;
  const { chart } = instance;
  const bars = analysis.bars;
  const picks = PICKS.get(sym) || [];
  PICKS.set(sym, picks);
  const series = new Map();
  const { peers } = chartPeers(root.THEME_MAP, sym);

  const box = el(doc, 'div', null, 'stock-chart-compare');
  box.id = 'stock-chart-compare';
  const row = el(doc, 'div', null, 'sx-seg stock-chart-compare-row');
  row.setAttribute('role', 'group');
  row.setAttribute('aria-label', '다른 종목과 비교');
  row.append(el(doc, 'span', '비교', 'stock-chart-layer-label'));
  row.title = `고른 종목을 최근 ${COMPARE_WINDOW}거래일 창의 첫날 이 종목 종가에 맞춰 같은 출발점에서 그립니다. 선 사이 간격이 그 기간의 상대 수익률입니다. 최대 ${COMPARE_MAX}개`;
  const form = el(doc, 'form', null, 'stock-chart-compare-form');
  Object.assign(form.style, { display: 'inline-flex', gap: '4px', alignItems: 'center' });
  const input = el(doc, 'input');
  input.type = 'text';
  input.placeholder = '비교 티커';
  input.setAttribute('aria-label', '비교할 티커');
  input.autocomplete = 'off';
  Object.assign(input.style, { fontSize: '16px', width: '7.5em', padding: '4px 8px', border: '0.5px solid var(--color-border)', borderRadius: '6px', background: 'var(--color-background-card)', color: 'var(--color-text-primary)' });
  const add = el(doc, 'button', '비교');
  add.type = 'submit';
  form.append(input, add);
  const table = el(doc, 'div', null, 'aio-table-scroll stock-chart-compare-table');
  table.style.overflowX = 'auto';
  const status = el(doc, 'p', null, 'stock-chart-draw-read');
  status.setAttribute('aria-live', 'polite');
  status.hidden = true;

  const renderTable = async () => {
    if (!picks.length) { table.replaceChildren(); return; }
    const rows = [[sym, bars, null]];
    for (const pick of picks) rows.push([pick, await barsFor(root, pick, bars.at(-1)?.time), COLORS[picks.indexOf(pick) % COLORS.length]]);
    const tableEl = el(doc, 'table', null, 'aio-table');
    const caption = el(doc, 'caption', '기간 수익률 비교 (완료 일봉 종가 기준)', 'sr-only');
    const head = el(doc, 'tr');
    ['종목', ...COMPARE_PERIODS.map(([label]) => label)].forEach((label) => { const th = el(doc, 'th', label); th.scope = 'col'; head.append(th); });
    const thead = el(doc, 'thead'); thead.append(head);
    const body = el(doc, 'tbody');
    for (const [name, list, color] of rows) {
      const tr = el(doc, 'tr');
      const nameCell = el(doc, 'th', list && list !== bars ? compareRowName(name, alignedEnd(bars, list)) : name);
      nameCell.scope = 'row';
      if (color) nameCell.style.borderLeft = `3px solid ${color}`;
      tr.append(nameCell);
      const returns = !list ? {} : list === bars ? periodReturns(list) : alignedPeriodReturns(bars, list);
      for (const [label] of COMPARE_PERIODS) { const td = el(doc, 'td', returns[label] == null ? '—' : changeText(returns[label])); td.style.fontVariantNumeric = 'tabular-nums'; tr.append(td); }
      body.append(tr);
    }
    tableEl.append(caption, thead, body);
    table.replaceChildren(tableEl);
  };
  const draw = (pick, list) => {
    const line = rebasedLine(bars, list);
    if (!line) return false;
    const color = COLORS[picks.indexOf(pick) % COLORS.length];
    // A pick has at most one line: a line already drawn for it is replaced, never left beside the new one.
    const old = series.get(pick);
    if (old) { try { chart.removeSeries(old); } catch (_) {} }
    const s = chart.addLineSeries({ color, lineWidth: 1.5, priceLineVisible: false, lastValueVisible: true, crosshairMarkerVisible: false, title: pick });
    s.setData(line.points);
    series.set(pick, s);
    return true;
  };
  const tickets = pickTickets();
  const remove = (pick) => {
    tickets.issue(pick);
    const s = series.get(pick);
    if (s) { try { chart.removeSeries(s); } catch (_) {} series.delete(pick); }
    picks.splice(picks.indexOf(pick), 1);
  };
  const toggle = async (pick) => {
    const action = comparePickAction(picks, pick, sym);
    if (action === 'none') return;
    if (action === 'remove') { remove(pick); status.hidden = true; syncChips(); renderTable(); return; }
    if (action === 'full') { status.hidden = false; status.textContent = compareFullText(); return; }
    picks.push(pick);
    const ticket = tickets.issue(pick);
    syncChips();
    status.hidden = false; status.textContent = `${pick} 일봉을 불러오는 중…`;
    const list = await barsFor(root, pick, bars.at(-1)?.time);
    if (!tickets.current(pick, ticket) || !picks.includes(pick) || !doc.getElementById('stock-chart-compare')) return;
    if (!list || !draw(pick, list)) { picks.splice(picks.indexOf(pick), 1); status.textContent = `${pick}의 일봉을 받지 못해 비교하지 않았습니다`; syncChips(); return; }
    status.hidden = true;
    renderTable();
  };
  const chipButtons = new Map();
  const syncChips = () => {
    for (const [pick, button] of chipButtons) button.setAttribute('aria-pressed', String(picks.includes(pick)));
    const extra = picks.filter((pick) => !chipButtons.has(pick));
    row.querySelectorAll('.is-typed').forEach((node) => node.remove());
    for (const pick of extra) {
      const button = el(doc, 'button', `${pick} 빼기`, 'is-typed');
      button.type = 'button';
      button.dataset.chipLabel = `${pick} 비교`;
      button.setAttribute('aria-pressed', 'true');
      button.addEventListener('click', () => toggle(pick));
      form.insertAdjacentElement('beforebegin', button);
    }
  };
  for (const pick of ['SPY', ...peers].filter((value, index, list) => value !== sym && list.indexOf(value) === index).slice(0, 6)) {
    const button = el(doc, 'button', pick);
    button.type = 'button';
    button.dataset.chipLabel = `${pick} 비교`;
    button.setAttribute('aria-pressed', 'false');
    button.addEventListener('click', () => toggle(pick));
    chipButtons.set(pick, button);
    row.append(button);
  }
  row.append(form);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const pick = normalizeTickerInput(input.value, { krStockDb: root?.KR_STOCK_DB || {}, krToYahoo: root?.krTickerToYahoo }).toUpperCase();
    input.value = '';
    toggle(pick);
  });
  // The picks are controls (the panel); the status line and the return table read them under the chart.
  box.append(row);
  slot.append(box);
  const reads = el(doc, 'div', null, 'stock-chart-compare-read');
  reads.id = 'stock-chart-compare-read';
  reads.append(status, table);
  controlSlot(doc, 'reads')?.append(reads);
  // A redraw (same symbol) keeps the picks: draw them again from the cached bars.
  (async () => {
    for (const pick of [...picks]) { const list = await barsFor(root, pick, bars.at(-1)?.time); if (!list || !draw(pick, list)) picks.splice(picks.indexOf(pick), 1); }
    syncChips();
    renderTable();
  })();
  return { peers };
}
