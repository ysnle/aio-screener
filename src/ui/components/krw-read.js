// v59.56 (handoff item 3): 금리와 환율's analysis block — why the won moved, split into the dollar's share and Korea's share
// (domain/macro/krw-decomposition.js). One picture (three two-sided bars on one scale), a short read, one fold with the
// method and how well the dollar relation fit. It sits at the head of the 달러 · 원화 · 엔화 section, above the charts.
import { buildKrwDecomposition } from '../../domain/macro/krw-decomposition.js';
import { signedBar, signedScale } from './signed-bar.js';
import { el } from './dom.js';
import { markFold } from './indicator-face.js';
import { signedText } from '../../domain/shared/number.js';

const signed = (value) => signedText(value, 1, '%');
// 환율 view headline (DESIGN §4, each tab its own sentence): which share drove the won, in words — the figures are the bars.
const DRIVER_LINE = Object.freeze({
  quiet: '원화는 최근 한 달 평소 범위 안에서 움직여, 환율이 한국 주식의 부담도 힘도 되지 않았습니다.',
  dollar: '원화의 움직임은 대부분 달러 전체의 흐름이었고, 원화만의 이유는 약합니다.',
  'korea+': '원화가 달러 흐름보다 더 약했습니다 — 외국인 매도나 수출 둔화 같은 원화 고유 요인을 볼 구간입니다.',
  'korea-': '원화가 달러 흐름보다 더 강했습니다 — 원화를 받친 고유 요인이 있었을 수 있습니다.',
  'offset-': '달러가 강했는데도 원화는 달러 흐름만큼 약해지지 않았습니다 — 원화 고유 요인이 달러 강세를 상쇄했을 수 있습니다.',
  'offset+': '달러가 약했는데도 원화는 달러 흐름만큼 강해지지 않았습니다 — 원화 고유 약세 요인이 달러 약세를 상쇄했을 수 있습니다.',
  both: '달러 흐름과 원화 고유 요인이 같은 방향으로 겹쳤습니다.'
});
const driverKey = (model) => (['korea', 'offset'].includes(model.driver) ? `${model.driver}${model.koreaPart > 0 ? '+' : '-'}` : model.driver);

export function renderKrwRead({ documentRef: doc, root }) {
  const grid = doc?.getElementById('rates-fx-grid');
  if (!grid) return null;
  let block = doc.getElementById('rates-krw-read');
  const model = buildKrwDecomposition(root?._aioHistory || []);
  const headline = doc.getElementById('rates-fx-headline');
  if (headline) { headline.textContent = model.available ? DRIVER_LINE[driverKey(model)] || '' : ''; headline.hidden = !headline.textContent; }
  if (!model.available) { block?.remove(); return null; }
  if (!block) {
    block = el(doc, 'article', null, 'fx-krw');
    block.id = 'rates-krw-read';
    grid.before(block);
  }
  const wasOpen = !!block.querySelector('details')?.open;
  const figure = el(doc, 'figure', null, 'fx-krw__viz');
  const rows = [['원/달러 전체', model.krwMove], ['달러 흐름 몫', model.dollarPart], ['달러 밖 요인', model.koreaPart]];
  const max = signedScale(rows.map(([, value]) => value), 1);
  figure.setAttribute('role', 'img');
  figure.setAttribute('aria-label', `원/달러 ${model.sessions}거래일 변화 나누기: ${rows.map(([label, value]) => `${label} ${signed(value)}`).join(', ')}`);
  for (const [label, value] of rows) {
    const row = el(doc, 'div', null, 'fx-krw__row');
    row.append(el(doc, 'span', label, 'fx-krw__label'), signedBar(doc, value, max, { tone: 'flat' }), el(doc, 'span', signed(value), 'fx-krw__val'));
    figure.append(row);
  }
  figure.append(el(doc, 'figcaption', '오른쪽(+)이 원화 약세, 왼쪽(−)이 원화 강세', 'fx-krw__cap'));
  // 안 A: the figures only — the period's moves and the KOSPI over the same sessions; the sentences that read which share
  // drove the won and what it may mean for stocks (model.why, model.stocks) are not drawn.
  const text = el(doc, 'div', null, 'fx-krw__text');
  text.append(el(doc, 'p', model.lead, 'fx-krw__now'));
  if (model.kospiMove != null) text.append(el(doc, 'p', `코스피 ${model.sessions}거래일 ${signed(model.kospiMove)}`, 'fx-krw__now'));
  const body = el(doc, 'div', null, 'fx-krw__body');
  body.append(figure, text);
  const fold = markFold(el(doc, 'details', null, 'sx-disclosure fx-krw__more'), 'method');
  fold.open = wasOpen;
  fold.append(el(doc, 'summary', '계산 방법과 신뢰도'), el(doc, 'p', model.method));
  block.replaceChildren(el(doc, 'h3', '원화가 움직인 이유 — 달러 요인과 원화 고유 요인', 'fx-krw__title'), body, fold);
  return block;
}
