import { el } from '../../components/dom.js';
import { sectorLabel } from '../../../domain/screener/sector-label.js';

import { monthlyDistribution, resultProfile } from '../../../domain/screener/result-profile.js';
import { signedText } from '../../../domain/shared/number.js';

function monthlySummary(doc, month, total) {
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
    el(doc, 'strong', '1개월 수익률 중간값 ' + signedText(month.middle, 1, '%')),
    bar,
    el(doc, 'span', '상승 ' + month.up + ' · 보합 ' + month.flat + ' · 하락 ' + month.down),
    el(doc, 'small', month.basis + ' 종가 · ' + (month.measured === total ? '전체 ' : total + '종목 중 ') + month.measured + '종목 집계')
  );
  const { measured, recovery, pullback } = month.paired;
  if (measured) box.append(
    el(doc, 'strong', '같은 종가로 본 3개월과 1개월 · ' + measured + '종목'),
    el(doc, 'span', '3개월 하락 중 1개월 상승 ' + recovery + '종목'),
    el(doc, 'span', '3개월 상승 중 1개월 하락 ' + pullback + '종목')
  );
  return box;
}

export function renderResultProfile(doc, rows) {
  const host = doc.getElementById('scr-why-idle');
  const select = doc.getElementById('scr-sector');
  if (!host || !select) return;
  const choices = new Set(Array.from(select.options || select.children, option => option.value));
  const sectors = resultProfile(rows).filter(([key]) => choices.has(key)).slice(0, 5);
  const month = monthlyDistribution(rows);
  const signature = JSON.stringify([rows.length, select.value, sectors, month]);
  if (host.dataset.profile === signature) return;
  host.dataset.profile = signature;
  const title = el(doc, 'h3', rows.length ? '결과 ' + rows.length.toLocaleString('ko-KR') + '종목 · ' + (sectors.length === 5 ? '상위 5개 섹터' : '섹터 구성') : '표시할 종목 없음');
  host.replaceChildren(title);
  if (month) host.append(monthlySummary(doc, month, rows.length));
  const picks = el(doc, 'div', null, 'scr-sector-picks');
  if (sectors.length) host.append(picks);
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
