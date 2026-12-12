// v59.56 (handoff item 3): 금리와 환율's analysis block — why the won moved, split into the dollar's share and Korea's share
// (domain/macro/krw-decomposition.js). One picture (three two-sided bars on one scale), a short read, one fold with the
// method and how well the dollar relation fit. It sits at the head of the 달러 · 원화 · 엔화 section, above the charts.
import { buildKrwDecomposition, KRW_RULE } from '../../domain/macro/krw-decomposition.js';
import { signedBar, signedScale } from './signed-bar.js';
import { el } from './dom.js';
import { markFold } from './indicator-face.js';
import { signedText } from '../../domain/shared/number.js';
import { krInvestorFlowView, requestKrInvestorFlows } from '../../data/kr-investor-flows.js';
import { KR_INVESTOR_FLOWS } from '../../data/artifact-registry.js';
import { onRouteInputs } from '../route-inputs.js';
import { foreignFlowRead } from '../../domain/market/korea/foreign-flow-read.js';
import { WATCH_NAME } from '../../domain/content/display-names.js';

const signed = (value) => signedText(value, 1, '%');
// 환율 view headline (DESIGN §4, each tab its own sentence): which share drove the won, in words — the figures are the bars.
// Each line: which share drove the won, then what it means for Korean stocks (a weaker won is a currency loss for foreign
// money, a firmer one draws it).
const DRIVER_LINE = Object.freeze({
  quiet: '원화는 최근 한 달 평소 범위 안에서 움직여, 환율이 한국 주식의 부담도 힘도 되지 않았습니다.',
  dollar: '원화의 움직임은 대부분 달러 전체의 흐름이었습니다. 원화만의 이유가 약해, 한국 주식에는 달러 방향이 그대로 전해집니다.',
  'korea+': '원화가 달러 흐름보다 더 약했습니다. 원화만의 약세는 외국인 자금에 환차손이라 한국 주식에 부담인 쪽입니다.',
  'korea-': '원화가 달러 흐름보다 더 강했습니다. 원화만의 강세는 외국인 자금을 끄는 쪽이라 한국 주식에 힘이 됩니다.',
  'offset-': '달러가 강했는데도 원화는 그만큼 약해지지 않았습니다. 원화를 받친 힘이 따로 있어, 환율이 한국 주식의 부담을 덜었습니다.',
  'offset+': '달러가 약했는데도 원화는 그만큼 강해지지 않았습니다. 원화만의 약세 요인이 있어, 달러 약세의 도움이 한국 주식에 덜 전해졌습니다.',
  both: '달러 흐름과 원화만의 움직임이 같은 방향으로 겹쳐, 환율이 평소보다 크게 움직였습니다.'
});
// The open question each split leaves: the next thing that would change the line above.
export const WATCH_LINE = Object.freeze({
  quiet: '원/달러가 평소 범위를 벗어나는지',
  dollar: '달러 전체 흐름이 방향을 바꾸는지',
  'korea+': '원화만의 약세가 이어지는지',
  'korea-': '원화만의 강세가 이어지는지',
  'offset-': '달러가 강한 동안에도 원화를 받친 힘이 이어지는지',
  'offset+': '원화만의 약세 요인이 풀리는지',
  both: '겹친 두 힘 가운데 어느 쪽이 먼저 꺾이는지'
});
const driverKey = (model) => (['korea', 'offset'].includes(model.driver) ? `${model.driver}${model.koreaPart > 0 ? '+' : '-'}` : model.driver);

// The won and the foreign investor's KOSPI flow over the same sessions, in words (the amounts are 시장 상태 › 한국's):
// whether the money that left or came matches the way the won moved, with the link to where the flow is read.
function foreignFlowLine(doc, root, model) {
  const view = krInvestorFlowView(root);
  // The copy lands through the one input signal; the block repaints on its registration (route-inputs.js).
  onRouteInputs(root, 'fxbond', [KR_INVESTOR_FLOWS.key], () => renderKrwRead({ documentRef: doc, root }), 'fxbond-krw-flows');
  if (view.state === 'loading') requestKrInvestorFlows(root).catch(() => {});
  // The one foreign-flow reading 시장 상태 › 시나리오와 한국 quote too (foreign-flow-read.js): both windows named.
  const foreign = foreignFlowRead(view);
  // The won's window (KRW_RULE.sessions) and the flow's 20-session sum are the same length.
  if (!foreign?.side20 || model.koreaPart == null) return null;
  // Read against the won's own share (the part the dollar does not explain), past the same quiet line the split uses.
  const selling = foreign.side20 === '매도';
  const own = model.koreaPart >= KRW_RULE.quietPct ? 'weak' : model.koreaPart <= -KRW_RULE.quietPct ? 'strong' : null;
  const flow = `외국인은 같은 ${model.sessions}거래일 코스피를 순${foreign.side20}했`;
  const text = [!own ? `${flow}지만, 원화 고유 움직임은 작아 환율에 실린 몫은 크지 않습니다.`
    : (own === 'weak') === selling ? `${flow}고, 달러로 설명되지 않는 원화 ${own === 'weak' ? '약세' : '강세'}와 같은 방향입니다.`
      : `${flow}는데 원화 고유 몫은 ${own === 'weak' ? '약세' : '강세'}라, 원화를 움직인 힘은 주식 자금 밖에 있습니다.`, foreign.turnNote].filter(Boolean).join(' ');
  const go = el(doc, 'button', '외국인 매매 — 시장 상태 한국에서 보기 →', 'flow-next-link');
  go.type = 'button';
  Object.assign(go.dataset, { action: 'showPage', arg: 'signal', view: 'korea' });
  return [el(doc, 'p', text, 'fx-krw__now'), go];
}

export function renderKrwRead({ documentRef: doc, root }) {
  const grid = doc?.getElementById('rates-fx-grid');
  if (!grid) return null;
  let block = doc.getElementById('rates-krw-read');
  const model = buildKrwDecomposition(root?._aioHistory || []);
  const headline = doc.getElementById('rates-fx-headline');
  if (headline) {
    headline.textContent = model.available ? DRIVER_LINE[driverKey(model)] || '' : '';
    headline.hidden = !headline.textContent;
    // What to watch next is the open question of the same split, one line under the head.
    let watch = doc.getElementById('rates-fx-watch');
    if (!watch) {
      watch = el(doc, 'p', null, 'rates-fx-watch');
      watch.id = 'rates-fx-watch';
      headline.after?.(watch);
    }
    watch.textContent = model.available && WATCH_LINE[driverKey(model)] ? `${WATCH_NAME}: ${WATCH_LINE[driverKey(model)]}` : '';
    watch.hidden = !watch.textContent;
  }
  if (!model.available) { block?.remove(); return null; }
  if (!block) {
    block = el(doc, 'article', null, 'fx-krw');
    block.id = 'rates-krw-read';
    grid.before(block);
  }
  const wasOpen = !!block.querySelector('details')?.open;
  const figure = el(doc, 'figure', null, 'fx-krw__viz');
  const rows = [['원/달러 전체', model.krwMove], ['달러 전체 흐름 때문', model.dollarPart], ['원화만의 움직임', model.koreaPart]];
  const max = signedScale(rows.map(([, value]) => value), 1);
  figure.setAttribute('role', 'img');
  figure.setAttribute('aria-label', `원/달러 ${model.sessions}거래일 변화 나누기: ${rows.map(([label, value]) => `${label} ${signed(value)}`).join(', ')}`);
  for (const [label, value] of rows) {
    const row = el(doc, 'div', null, 'fx-krw__row');
    row.append(el(doc, 'span', label, 'fx-krw__label'), signedBar(doc, value, max, { tone: 'flat' }), el(doc, 'span', signed(value), 'fx-krw__val'));
    figure.append(row);
  }
  figure.append(el(doc, 'figcaption', `${model.span || ''} ${model.sessions}거래일 · 오른쪽(+)이 원화 약세, 왼쪽(−)이 원화 강세`.trim(), 'fx-krw__cap'));
  // 안 A: the figures only — the period's moves and the KOSPI over the same sessions; the sentences that read which share
  // drove the won and what it may mean for stocks (model.why, model.stocks) are not drawn.
  const text = el(doc, 'div', null, 'fx-krw__text');
  text.append(el(doc, 'p', model.lead, 'fx-krw__now'));
  if (model.kospiMove != null) text.append(el(doc, 'p', `코스피 ${model.sessions}거래일 ${signed(model.kospiMove)}`, 'fx-krw__now'));
  const flow = foreignFlowLine(doc, root, model);
  if (flow) text.append(...flow);
  // Where the dollar and the won lead next: the scenario view owns the 달러 급등 branch and what it means for stocks.
  const scenario = el(doc, 'button', '달러·원화가 바꾸는 시나리오 — 시장 상태에서 보기 →', 'flow-next-link');
  scenario.type = 'button';
  Object.assign(scenario.dataset, { action: 'showPage', arg: 'signal', view: 'story' });
  const scenarioLine = el(doc, 'p', null, 'fx-krw__link'); // its own line, not run on after the 외국인 link
  scenarioLine.append(scenario);
  text.append(scenarioLine);
  const body = el(doc, 'div', null, 'fx-krw__body');
  body.append(figure, text);
  const fold = markFold(el(doc, 'details', null, 'sx-disclosure fx-krw__more'), 'method');
  fold.open = wasOpen;
  fold.append(el(doc, 'summary', '계산 방법과 신뢰도'), el(doc, 'p', model.method));
  block.replaceChildren(el(doc, 'h3', '원화가 움직인 이유 — 달러 요인과 원화 고유 요인', 'fx-krw__title'), body, fold);
  return block;
}
