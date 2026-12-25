import { el } from '../../components/dom.js';
import { sectorLabel } from '../../../domain/screener/sector-label.js';
import { readRowNumber } from '../../../data/contracts/screener.js';
import { resultProfile } from '../../../domain/screener/result-profile.js';
import { buildScreenerBreadthModel } from '../../../domain/screener/trend-read.js';
import { buildScreenerBreadthPanel } from '../../components/screener-trend-panel.js';
import { signedText } from '../../../domain/shared/number.js';

const flows = {
  rising: '3개월 상승 · 1개월 상승', pullback: '3개월 상승 · 1개월 하락',
  recovery: '3개월 하락 · 1개월 상승', falling: '3개월 하락 · 1개월 하락',
  flat: '한 기간 이상 보합'
};

export function mountFlowSelect(doc) {
  const host = doc.getElementById('scr-table-status');
  if (!host || doc.getElementById('scr-flow')) return;
  const select = el(doc, 'select', null, 'scr-chip-select');
  select.id = 'scr-flow';
  select.hidden = true;
  select.setAttribute('aria-label', '표의 수익률 흐름');
  for (const [key, label] of Object.entries({ '': '전체 흐름 보기', ...flows })) {
    const option = el(doc, 'option', label);
    option.value = key;
    select.append(option);
  }
  host.append(select);
}

function flowPicker(doc, groups, select) {
  const grid = el(doc, 'div', null, 'scr-flow-grid');
  grid.setAttribute('role', 'group');
  grid.setAttribute('aria-label', '수익률 흐름별 종목 보기');
  const pick = key => {
    const count = groups[key].length;
    const active = key === select.value;
    const button = el(doc, 'button', (key === 'flat' ? '한 기간 이상 보합 ' : '') + count + '종목', 'scr-flow-pick');
    button.type = 'button';
    button.value = key;
    button.disabled = !active && !count;
    button.setAttribute('aria-pressed', String(active));
    button.setAttribute('aria-label', flows[key] + ' ' + count + '종목' + (active ? ', 해제' : ' 보기'));
    button.addEventListener('click', () => {
      select.value = active ? '' : key;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      const fold = doc.querySelector('.scr-flow-fold');
      if (!active && fold && doc.defaultView.matchMedia('(max-width: 1199px)').matches) {
        fold.open = false;
        select.focus({ preventScroll: true });
        select.scrollIntoView({ block: 'start' });
      } else {
        doc.querySelector('.scr-flow-pick[value="' + key + '"]')?.focus({ preventScroll: true });
      }
    });
    return button;
  };
  grid.append(el(doc, 'span', ''), el(doc, 'span', '1개월 상승'), el(doc, 'span', '1개월 하락'),
    el(doc, 'span', '3개월 상승'), pick('rising'), pick('pullback'),
    el(doc, 'span', '3개월 하락'), pick('recovery'), pick('falling'));
  if (groups.flat.length || select.value === 'flat') grid.append(pick('flat'));
  return grid;
}

function monthlySummary(doc, month, total, groups, flow, expanded) {
  const box = el(doc, 'div', null, 'scr-month-summary');
  const ns = 'http://www.w3.org/2000/svg';
  const bar = doc.createElementNS(ns, 'svg');
  bar.setAttribute('viewBox', '0 0 ' + month.measured + ' 1');
  bar.setAttribute('preserveAspectRatio', 'none');
  bar.setAttribute('aria-hidden', 'true');
  let x = 0;
  for (const key of ['up', 'flat', 'down']) {
    const block = doc.createElementNS(ns, 'rect');
    block.setAttribute('class', key);
    block.setAttribute('x', x);
    block.setAttribute('width', month[key]);
    block.setAttribute('height', 1);
    bar.append(block);
    x += month[key];
  }
  box.append(
    el(doc, 'strong', (flow?.value ? '흐름 선택 전 ' : '') + '1개월 수익률 중간값 ' + signedText(month.middle, 1, '%')),
    bar,
    el(doc, 'span', '상승 ' + month.up + ' · 보합 ' + month.flat + ' · 하락 ' + month.down),
    el(doc, 'small', month.basis + ' 종가 · ' + (month.measured === total ? '전체 ' : total + '종목 중 ') + month.measured + '종목 집계')
  );
  if (month.paired && flow) {
    const fold = el(doc, 'details', null, 'scr-flow-fold');
    fold.open = expanded;
    fold.append(el(doc, 'summary', '3개월 · 1개월 흐름별 보기 (' + month.paired + '종목)'), flowPicker(doc, groups, flow),
      el(doc, 'small', `두 기간 비교 가능 ${month.paired}종목 · 최근 1개월은 3개월에 포함됩니다.`));
    box.append(fold);
  }
  return box;
}

export function renderResultProfile(doc, rows, { month, groups }, total, { root = null, market = 'US', basis = null } = {}) {
  const host = doc.getElementById('scr-why-idle');
  const select = doc.getElementById('scr-sector');
  if (!host || !select) return;
  const choices = new Set(Array.from(select.options || select.children, option => option.value));
  const sectors = resultProfile(rows).filter(([key]) => choices.has(key)).slice(0, 5);
  const flow = doc.getElementById('scr-flow');
  if (flow) flow.hidden = !flow.value;
  const rangeDays = Number(host.dataset.trendRange) || 126;
  const history = Array.isArray(root?._aioHistory) ? root._aioHistory : [];
  const histTail = history.length ? `${history.length}:${history[history.length - 1]?.date || ''}` : '0';
  const signature = JSON.stringify([rows.length, select.value, sectors, month, total, flow?.value, Object.values(groups).map(group => group.length), market, basis, rangeDays, histTail]);
  if (host.dataset.profile === signature) return;
  host.dataset.profile = signature;
  const expanded = host.querySelector('.scr-flow-fold')?.open ?? !!doc.defaultView?.matchMedia?.('(min-width: 1200px)').matches;
  const title = el(doc, 'h3', rows.length ? (flow?.value ? '선택한 흐름 ' : '결과 ') + rows.length.toLocaleString('ko-KR') + '종목 · ' + (sectors.length === 5 ? '상위 5개 섹터' : '섹터 구성') : '표시할 종목 없음');
  host.replaceChildren();
  if (month) host.append(monthlySummary(doc, month, total, groups, flow, expanded));
  // On narrow screens the same disclosure keeps both breakdowns out of the way of the first results.
  const fold = host.querySelector('.scr-flow-fold');
  const breakdown = fold && sectors.length ? fold : host;
  if (breakdown === fold) fold.querySelector('summary').textContent = '3개월·1개월 흐름, 추세 체력과 섹터 구성';
  if (rows.length) {
    const breadthModel = buildScreenerBreadthModel(rows, {
      history,
      market,
      rangeDays,
      basis: basis || month?.basis || null,
      readField: (row, key) => readRowNumber(row, key, 'display')
    });
    const breadthPanel = buildScreenerBreadthPanel(doc, breadthModel, {
      onRangeChange: (nextDays) => {
        host.dataset.trendRange = String(nextDays);
        host.dataset.profile = '';
        renderResultProfile(doc, rows, { month, groups }, total, { root, market, basis });
      }
    });
    if (breadthPanel) breakdown.append(breadthPanel);
  }
  breakdown.append(title);
  const picks = el(doc, 'div', null, 'scr-sector-picks');
  if (sectors.length) breakdown.append(picks);
  for (const [key, count] of sectors) {
    const active = key === select.value;
    const name = sectorLabel(key) || key;
    const button = el(doc, 'button', null, 'scr-sector-pick');
    button.type = 'button';
    button.setAttribute('aria-label', name + ' ' + count + '종목, ' + (active ? '섹터 해제' : '이 섹터만 보기'));
    const bar = el(doc, 'progress');
    bar.max = rows.length;
    bar.value = count;
    bar.setAttribute('aria-hidden', 'true');
    button.append(el(doc, 'span', name), bar, el(doc, 'b', count + '종목'), active ? '×' : '›');
    button.addEventListener('click', () => {
      select.value = active ? '' : key;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      select.focus();
    });
    picks.append(button);
  }
  const help = rows.length ? '표에서 종목을 선택하면 조건별 근거와 주의 신호가 여기에 표시됩니다.' : '조건을 줄이거나 검색어를 지워 보세요.';
  host.append(el(doc, 'p', help));
}
