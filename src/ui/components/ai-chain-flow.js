// 테마와 섹터 › AI 공급망: one verdict card — which fall this is (drawdownKind) on top, then three columns: 가격 (the
// layers' one-month medians), 주문 (Taiwan's monthly revenue, the hyperscalers' quarterly
// capex pace) and 자금 (the funding chain), and under them one table per layer: estimates against price, last quarter's
// beats, the PER pair. It paints into the static #themes-ai-chain slot (index.html, the page's AI view) — a lazy chunk
// like the release summaries; the rows and themes are the screener's and the 테마 screen's, already loaded.
import { el } from './dom.js';
import { coalescedRepaint } from '../behaviors/coalesced-repaint.js';
import { changeText } from '../../domain/shared/number.js';
import { withAndParticle, withDirectionParticle, withSubjectParticle, withTopicParticle } from '../../domain/content/korean-particle.js';
import { causeTopicOf } from '../../domain/market/day/cause-topics.js';
import { claim, say } from '../../domain/shared/claim.js';
import { signedBar } from './signed-bar.js';
import { frameHead, markFrame } from './section-frame.js';
import { aiChainFlow } from '../../domain/briefing/ai-chain-flow.js';
import { keepOpenFolds, kindFold } from './indicator-face.js';
import { buildTwRevenueView, signedPct } from '../../domain/briefing/tw-monthly-revenue.js';
import { refreshSharedArtifact } from '../../data/shared-artifacts.js';
import { CONSENSUS_KEY, requestConsensusEstimates } from '../../data/consensus-estimates.js';
import { BIGTECH_CASHFLOW, MARKET_DAY, TW_MONTHLY_REVENUE } from '../../data/artifact-registry.js';
import { leaderEventRows } from '../../domain/market/day/company-events.js';
import { leaderEventRowNode } from './leader-events.js';

// The ledger's company-event groups this view reads (company-events.js companyEventGroup).
const AI_EVENT_GROUPS = new Set(['AI 대표 기업', '반도체', 'AI 인프라']);
import { bigtechGroupFor } from '../../data/bigtech-cashflow.js';
import { aiDayMove, aiDemandRead, aiOrderRows, dayFallOwnCause, drawdownKind, DRAWDOWN_WORDS, ORDER_FLAT_PCT, TW_MAX_LAG_MONTHS } from '../../domain/briefing/ai-demand-read.js';
import { AI_LAYER_RULES, AI_LAYER_WORDS, aiLayerRead } from '../../domain/themes/ai-layer-read.js';
import { capexPace, hyperscalerQuarters } from '../../domain/themes/ai-capex-quarters.js';
import { LAYER_PER_BAND, LAYER_PER_MIN_COVERAGE } from '../../domain/themes/layer-valuation.js';
import { CONSENSUS_NET_REVISION_FLOOR, CONSENSUS_PRICE_MOVE_PCT } from '../../domain/fundamental/consensus-read.js';
import { FUNDING_CHAIN_WORDS as W } from '../../domain/content/funding-chain-words.js';
import { navigateKnowledgeRoute } from '../navigation/knowledge-route-state.js';
import { aiMapRouteParams } from '../../domain/knowledge/ai-map.js';
import { chainRowNode, fundingChainBlock, fundingChainFor } from './ai-funding-chain.js';
import { creditRead } from '../../domain/macro/macro-chain.js';
import { creditJudgement } from '../../domain/briefing/credit-reading.js';
import { latestMarketInterpretation } from '../../data/selectors/interpretation.js';
import { bindMacroTopic } from './page-flow.js';

// 매크로 › 신용's sentence from the same inputs that chapter reads (macro-chapters.js): the 시장 상태 credit axis state, else
// the spread judgement's, the credit history and the researched credit rows. '' before any state is known.
function creditSentence(root) {
  const macroHistory = root?._aioMacroHistory || null;
  const axis = latestMarketInterpretation(root)?.macroRead?.axes?.find((row) => row?.id === 'credit');
  const state = axis?.state || creditJudgement(macroHistory)?.state || 'unknown';
  if (state === 'unknown') return '';
  return creditRead({ state, macroHistory }).clause;
}
import { onRouteInputs } from '../route-inputs.js';
import { AI_PROFIT_SHARE, aiProfitShareMethod, aiProfitShareSaid } from '../../domain/themes/ai-profit-share.js';
import { shortDate as monthDay } from '../../domain/content/date-labels.js';

// The face words of this card: the fall's kind (ai-demand-read.js DRAWDOWN_WORDS) as a plain tag and the clause that
// says what it means, the funding links and their states in ordinary words, and the per-layer tags of the table.
// Co-movement words, not causes: the tag says what moved together, never that one side drove the other.
// The funding kind names only the links that tightened (12/4: credit tighter, rates not — "금리와 빚 부담" named both).
const FUNDING_BURDEN = Object.freeze({ credit: '빚', rates: '금리' });
const fundingWords = (tight = []) => { const words = ['rates', 'credit'].filter((id) => tight.includes(id)).map((id) => FUNDING_BURDEN[id]); return words.length ? words : ['금리', '빚']; };
const fundingTag = (tight) => `${fundingWords(tight).join('·')} 부담 커진 때 하락`;
// The month's co-movement: the figures rose (the head says so), prices fell (the sentence before this one), and over the
// same weeks the judged links tightened. No link is measured as the reason, so the sentence only sets it beside them.
const fundingMeaning = (tight) => `${fundingWords(tight).join('와 ')} 부담도 커졌지만 주가에 미친 영향은 불분명합니다. 부담이 줄 때 주가도 회복하는지 봅니다.`;
// Each meaning carries why, so-what and next (DESIGN §6.2 C5); `noun` is the figures present.
const HEAD_MEANING = Object.freeze({
  demand: (noun) => `${withSubjectParticle(noun)} 줄어든 이유와 다음 분기 회복 여부가 부담을 가를 관건입니다.`,
  price: (noun) => `${withAndParticle(noun)} 자금 쪽에 뚜렷한 부담은 없는, 가격만 내린 하락이라 자금 탓으로 보기 어렵고 ${withSubjectParticle(noun)} 이 속도를 지키는지가 다음에 볼 것입니다.`,
  split: () => '매출과 투자 증가의 영향이 모든 분야에 나타나지는 않은 구간입니다. 다음에는 약했던 분야도 회복하는지 확인하세요.',
  together: (noun) => `${withAndParticle(noun)} 주가가 함께 올랐기 때문에 추세가 유리한 쪽입니다. 다음 분기에도 실적이 주가 상승을 뒷받침하는지 봅니다.`,
  flat: () => '주가에 미친 영향은 불분명해 방향을 단정하기 어렵습니다. 다음 분기에 증가세로 돌아서는지 봅니다.'
});
const LINK_PLAIN = Object.freeze({ capex: '투자', cash: '현금', funding: '빚 조달', credit: '회사채 가격', lending: '대출 여건', hardware: '장비 가격', rates: '금리와 유동성' });
const LINK_STATE = Object.freeze({ tighter: '부담이 커졌습니다.', flat: '변화가 없습니다.', easier: '부담이 줄었습니다.', mixed: '신호가 엇갈립니다.' });
const LAYER_FACE = Object.freeze({ compression: '전망 오름, 주가 내림', damage: '전망·주가 함께 내림', confirmed: '실적이 기대 넘음', expected: '기대가 실적보다 앞섬' });
// Rounded first, so a move under 0.05% reads 0.0% and is flat, never "+0.0%" or "-0.0%".
const tenth = (value) => (value == null ? null : Math.round(value * 10) / 10 || 0);
const signed = (value) => (value == null ? '-' : changeText(value));
const direction = (value) => { const v = tenth(value); return v == null || v === 0 ? 'flat' : v < 0 ? 'down' : 'up'; };
const TONE = Object.freeze({ demand: 'is-burden', funding: 'is-burden', damage: 'is-burden', expected: 'is-neutral', compression: 'is-neutral', confirmed: 'is-favorable' });
const tag = (doc, word, kind) => el(doc, 'span', word, `regime-state ${TONE[kind] || 'is-neutral'}`);

/**
 * The card's head: what the reported figures did against a year earlier (named for what they are, never "orders"), then
 * the layers' month. On a day no layer fell it says so instead of "0개만". The first sentence keeps to one phone line and carries
 * no figure ("작년보다"; the rows under it print the year-on-year numbers), so the head stays the card's head and not a block of its own.
 */
export function aiChainHeadSaid(side, demand, { n, d, down }) {
  const noun = demand?.noun || '매출·투자';
  const rising = say('{w} 전년 대비 늘었습니다.', { w: withSubjectParticle(noun) });
  if (side === 'ordersTurn' || side === 'ordersFlat') {
    const change = side === 'ordersTurn' ? say('{w} 작년보다 줄었습니다.', { w: withSubjectParticle(demand.fell) })
      : say('{w} 작년과 비슷합니다.', { w: withTopicParticle(demand.flat) });
    return down === 0 ? say('{r} 한 달 새 주가가 내린 분야는 없습니다.', { r: change })
      : say('{r} 분야 {n}개 중 {d}개 주가가 한 달 새 내렸습니다.', { r: change, n, d });
  }
  if (side === 'together') return down > 0 ? say('{r} 분야 {n}개 중 {d}개만 주가가 한 달 새 내렸습니다.', { r: rising, n, d }) : say('{r} 분야 {n}개 모두 주가가 한 달 새 내리지 않았습니다.', { r: rising, n });
  if (side === 'split') return say('{r} 주가는 분야 {n}개 중 {d}개가 한 달 새 내려 엇갈렸습니다.', { r: rising, n, d });
  return say('{r} 그래도 분야 {n}개 중 {d}개 주가가 한 달 새 내렸습니다.', { r: rising, n, d });
}

/**
 * The 가격 column's reading, built from the whole ranked list it names: the fallers are only layers that fell, "만" only
 * when the named risers are every riser, and an all-up month names no faller. '' under three layers.
 */
export function aiPriceRead(groups = []) {
  const sorted = (Array.isArray(groups) ? groups : []).filter((group) => Number.isFinite(group?.ret1m)).sort((a, b) => a.ret1m - b.ret1m);
  if (sorted.length < 3) return '';
  const names = (list) => list.map((group) => group.name).join('·');
  const fallers = sorted.filter((group) => group.ret1m < 0);
  const risers = sorted.filter((group) => group.ret1m > 0).reverse();
  if (!fallers.length) {
    if (!risers.length) return `분야 ${sorted.length}개 모두 한 달 새 제자리입니다.`;
    return risers.length === sorted.length
      ? `분야 ${sorted.length}개 모두 올랐고, 가장 많이 오른 곳은 ${names(risers.slice(0, 2))} 쪽입니다.`
      : `내린 분야는 없고, ${names(risers.slice(0, 2))} 쪽이 가장 많이 올랐습니다.`;
  }
  const fallPart = fallers.length <= 2 ? `${names(fallers)}만 내렸고` : `${names(fallers.slice(0, 2))} 쪽이 가장 많이 내렸고`;
  const risePart = !risers.length ? '오른 분야는 없습니다' : risers.length <= 2 ? `${names(risers)}만 올랐습니다` : `오른 분야 ${risers.length}개 중 ${names(risers.slice(0, 2))} 쪽이 가장 많이 올랐습니다`;
  return `${fallPart}, ${risePart}.`;
}

// A repaint rebuilds the card with replaceChildren, so a control the reader had focused (a fold's summary, the layer
// table's scroll region, a link) leaves the document and focus falls to BODY. The control is marked before the rebuild —
// its tag and its label, with its position among the card's focusable controls as the tie-break — and its rebuilt twin
// takes focus back after the folds reopen.
const FOCUSABLE = 'summary, button, a[href], select, [tabindex]';
const labelOf = (node) => String(node?.getAttribute?.('aria-label') || node?.textContent || '').trim().slice(0, 80);
export function focusMark(host, doc) {
  const active = doc?.activeElement;
  if (!active || active === doc.body || !host?.contains?.(active)) return null;
  const list = [...(host.querySelectorAll?.(FOCUSABLE) || [])];
  return { tag: active.tagName, label: labelOf(active), index: list.indexOf(active) };
}
export function refocus(host, mark) {
  if (!mark) return null;
  const list = [...(host?.querySelectorAll?.(FOCUSABLE) || [])];
  const same = list.filter((node) => node.tagName === mark.tag && labelOf(node) === mark.label);
  const twin = same.length === 1 ? same[0] : list[mark.index]?.tagName === mark.tag ? list[mark.index] : null;
  twin?.focus?.({ preventScroll: true });
  return twin || null;
}

function column(doc, title, nodes) {
  const box = el(doc, 'section', null, 'fig ai-chain__col');
  box.append(el(doc, 'h3', title, 'fig__title'), ...nodes.filter(Boolean));
  return box;
}

function layerBars(doc, flow, session) {
  const scale = Math.max(...flow.groups.map((group) => Number.isFinite(group.ret1m) ? Math.abs(group.ret1m) : 0), 1);
  const chart = el(doc, 'ul', null, 'ai-chain__bars');
  chart.setAttribute('aria-label', `층별 한 달 중앙값, ${monthDay(session)} 종가 기준`);
  // The two number columns are named above them: the month the bar draws, then the session's own day.
  const heads = el(doc, 'li', null, 'ai-chain__row ai-chain__row--head');
  heads.setAttribute('aria-hidden', 'true');
  heads.append(el(doc, 'span', ''), el(doc, 'span', ''), el(doc, 'span', '한 달', 'ai-chain__month'), el(doc, 'span', `${monthDay(session)} 하루`, 'ai-chain__day'));
  chart.append(heads);
  for (const group of flow.groups) {
    const li = el(doc, 'li', null, 'ai-chain__row');
    const name = el(doc, 'span', group.name, 'ai-chain__name');
    name.title = `${group.name}, 미국 종목 ${group.measured}/${group.listed}`;
    // The column heads are hidden from assistive tech, so each number carries its period in hidden words: the row reads
    // "메모리 한 달 -5.0% 12/11 하루 -1.2%", not two bare percents.
    const month = el(doc, 'span', null, 'ai-chain__month');
    month.append(el(doc, 'span', '한 달 ', 'sr-only'), doc.createTextNode(signed(group.ret1m)));
    month.dataset.direction = direction(group.ret1m);
    const day = el(doc, 'span', null, 'ai-chain__day');
    day.append(el(doc, 'span', `${monthDay(session)} 하루 `, 'sr-only'), doc.createTextNode(signed(group.ret1d)));
    day.dataset.direction = direction(group.ret1d);
    // The shared two-sided bar — a falling layer sits left of the zero line instead of right-anchored.
    li.append(name, signedBar(doc, Number(group.ret1m) || 0, scale), month, day);
    chart.append(li);
  }
  return chart;
}

// The PER pair on one log axis shared by every row of the table: hollow dot the last four quarters, filled the next four.
function perCell(doc, per, axis) {
  const cell = el(doc, 'td', null, 'is-num');
  if (!per) { cell.textContent = '—'; return cell; }
  const at = (value) => `${((Math.log10(value) - axis.lo) / (axis.hi - axis.lo) * 100).toFixed(2)}%`;
  const track = el(doc, 'span', null, 'ai-chain-per__track'); // sized in themes-page.css
  track.setAttribute('aria-hidden', 'true');
  const [left, right] = [per.trailingPe, per.forwardPe].sort((a, b) => a - b);
  const line = el(doc, 'span', null, 'ai-chain-per__line');
  line.style.left = at(left);
  line.style.width = `calc(${at(right)} - ${at(left)})`;
  const trailing = el(doc, 'span', null, 'ai-chain-per__dot ai-chain-per__dot--trailing');
  trailing.style.left = at(per.trailingPe);
  const forward = el(doc, 'span', null, 'ai-chain-per__dot ai-chain-per__dot--forward');
  forward.style.left = at(per.forwardPe);
  track.append(line, trailing, forward);
  const leftOut = [per.lossMakers?.length ? `적자 ${per.lossMakers.join(', ')} 제외` : '', per.outOfBand?.length ? `배수 이상값 ${per.outOfBand.join(', ')} 제외` : ''].filter(Boolean).join(', ');
  cell.title = `${per.measured}/${per.listed}종목${leftOut ? `, ${leftOut}` : ''}`;
  // Which members the median stands for is the method fold's rule (the sample floor, the exclusions); the row's own
  // count and names stay on its hover, so the face keeps the two multiples alone.
  cell.append(track, doc.createTextNode(` ${per.trailingPe.toFixed(1)}배 → ${per.forwardPe.toFixed(1)}배`));
  return cell;
}

function layerTable(doc, read) {
  const pers = read.layers.map((layer) => layer.per).filter(Boolean);
  const values = pers.flatMap((per) => [per.trailingPe, per.forwardPe]);
  const axis = values.length ? { lo: Math.log10(Math.max(1, Math.min(...values) * 0.85)), hi: Math.log10(Math.max(...values) * 1.15) } : null;
  const labels = ['분야', '이익 전망 4주(올린·내린 종목)', '주가와 이익 전망', '최근 분기 예상을 넘은 종목', '실적과 기대', '이익 대비 주가(PER) 지난 → 다음 4분기'];
  const table = el(doc, 'table', null, 'ai-chain__layers');
  const head = el(doc, 'thead'), hr = el(doc, 'tr');
  labels.forEach((label) => hr.append(el(doc, 'th', label)));
  head.append(hr);
  const body = el(doc, 'tbody');
  for (const layer of read.layers) {
    const tr = el(doc, 'tr');
    tr.dataset.layer = layer.id;
    const word = (kind) => { const td = el(doc, 'td'); if (kind) td.append(Object.assign(tag(doc, LAYER_FACE[kind] || AI_LAYER_WORDS[kind], kind), { title: AI_LAYER_WORDS[kind] })); return td; };
    const rev = layer.revisions;
    const beats = layer.beats;
    tr.append(el(doc, 'td', layer.name),
      el(doc, 'td', rev.measured ? `${rev.up} · ${rev.down} / ${rev.measured}` : '—', 'is-num'), word(layer.tag),
      el(doc, 'td', beats.measured ? `${beats.beat}/${beats.measured}` : '—', 'is-num'), word(layer.beatTag),
      axis ? perCell(doc, layer.per, axis) : el(doc, 'td', '—', 'is-num'));
    [...tr.children].forEach((cell, index) => { cell.dataset.label = labels[index]; });
    body.append(tr);
  }
  table.append(head, body);
  const scroll = el(doc, 'div', null, 'aio-table-scroll');
  scroll.setAttribute('role', 'region');
  scroll.setAttribute('aria-label', '층별 추정치·실적·PER 표, 가로 스크롤');
  scroll.tabIndex = 0;
  const quarter = read.layers.map((layer) => layer.beats.quarter).filter(Boolean).sort().at(-1);
  const legend = el(doc, 'p', `이익 전망 ${monthDay(read.asOf)}${quarter ? ` · 최근 분기 ${Number(quarter.slice(5, 7))}월 끝까지` : ''} · 빈 점 지난 4분기, 찬 점 다음 4분기, 로그 축`, 'ai-chain__scale');
  // The table's reading: how many fields fell while their estimates rose, and what that did to the price per earnings.
  const squeezed = read.layers.filter((layer) => layer.tag === 'compression');
  const confirmed = read.layers.filter((layer) => layer.beatTag === 'confirmed').length;
  const reading = squeezed.length
    ? `${read.layers.length}개 분야 중 ${squeezed.length}개는 이익 전망이 오르는데 주가가 내려, 이익 대비 주가(PER)가 낮아졌습니다.${confirmed * 2 > read.layers.length ? ' 최근 분기 실적도 대부분 예상을 넘어, 실적이 아니라 값을 매기는 눈높이가 내려간 쪽입니다.' : ''}`
    : `${read.layers.length}개 분야 중 ${read.layers.filter((layer) => layer.revisions.up > layer.revisions.down).length}개는 이익 전망을 올린 종목이 내린 종목보다 많습니다.`;
  // The title, reading and legend sit with their table: one block.
  scroll.append(legend, table);
  const block = el(doc, 'section', null, 'fig ai-chain__layers-block');
  block.append(el(doc, 'h3', '분야별 이익 전망과 주가', 'fig__title'), el(doc, 'p', reading, 'ai-chain__reading ai-chain__table-read'), scroll);
  return [block];
}

function memberFold(doc, flow, tw) {
  const body = [];
  for (const group of flow.groups) {
    body.push(el(doc, 'p', `${group.name} (한 달, 괄호 안 지난 거래일)`, 'event-brief__sub'),
      el(doc, 'p', group.members.map((member) => `${member.sym} ${signed(member.ret1m)}(${signed(member.ret1d)})`).join(', '), 'ai-chain__member-list'));
  }
  if (tw) {
    body.push(el(doc, 'p', `대만 월매출 (${Number(tw.month.slice(5, 7))}월, 1년 전 같은 달 대비 · 지난달 대비)`, 'event-brief__sub'));
    for (const group of tw.groups) body.push(el(doc, 'p', `${group.name} ${signedPct(group.yoyPct)} — ${group.members.map((m) => `${m.name} ${signedPct(m.yoyPct)}(${signedPct(m.momPct)})`).join(', ')}`, 'ai-chain__member-list'));
  }
  return kindFold(doc, 'raw-table', '층별 종목과 대만 회사별 매출', body);
}

// The stack's profit-share baseline (ai-profit-share.js): one line and one stacked bar, a static dated estimate under the
// card's live columns — where the stack's gross profit sat, so a layer's move reads against it.
function profitShareBaseline(doc) {
  const box = el(doc, 'div', null, 'ai-chain__share');
  const line = el(doc, 'p', null, 'ai-chain__share-line');
  line.append(el(doc, 'span', `총이익 몫 기준선 · ${AI_PROFIT_SHARE.asOfLabel} 추정`, 'ai-chain__share-title'), doc.createTextNode(` ${aiProfitShareSaid().text}`));
  const bar = el(doc, 'div', null, 'ai-chain__share-bar');
  bar.setAttribute('aria-hidden', 'true');
  for (const layer of AI_PROFIT_SHARE.layers) {
    const part = el(doc, 'span', null, `ai-chain__share-part is-${layer.id}`);
    part.style.width = `${layer.sharePct}%`;
    bar.append(part);
  }
  box.append(line, bar);
  return box;
}

function methodFold(doc) {
  const p = (text) => el(doc, 'p', text, 'ai-chain__member-list');
  return kindFold(doc, 'method', '하락 판정, 층별 판정, 이익 몫 기준선', [
    p(`어떤 하락인가: 대만 월매출과 빅테크 설비투자(최근 4분기)가 모두 1년 전보다 ${ORDER_FLAT_PCT}% 넘게 늘고 층의 절반 넘게 한 달 새 내렸는데 자금 사슬의 ${W.links.credit}·${W.links.rates} 고리 중 하나라도 ${W.states.tighter}이면 ${DRAWDOWN_WORDS.funding}, 둘 다 아니면 ${DRAWDOWN_WORDS.price}. 두 숫자가 늘 때 내린 층이 3분의 1 이하이고 층 한 달 중앙값이 플러스면 ${DRAWDOWN_WORDS.together}, 그 사이는 ${DRAWDOWN_WORDS.split}. 하나라도 1년 전보다 ${ORDER_FLAT_PCT}% 넘게 줄면 ${DRAWDOWN_WORDS.demand}, 줄지 않았지만 ±${ORDER_FLAT_PCT}% 안이면 ${DRAWDOWN_WORDS.flat}. 같은 기간 함께 움직인 것을 적을 뿐, 어느 쪽이 원인인지는 판정하지 않습니다. 대만 월매출이 주가 기준일보다 ${TW_MAX_LAG_MONTHS}개월 넘게 앞선 달이면 판정에 넣지 않습니다.`),
    p('GPU 임대료는 조사값이라 이 판정에 넣지 않고 자금 사슬 장비 가격 고리에 날짜와 함께 둡니다.'),
    p(`주가 대 추정치: 종목마다 4주 상향 − 하향 건수가 ${CONSENSUS_NET_REVISION_FLOOR}건 이상이면 그 방향으로 세고, 층의 한 달 중앙값이 -${CONSENSUS_PRICE_MOVE_PCT}% 이하일 때 상향 종목이 많으면 ${AI_LAYER_WORDS.compression}, 하향 종목이 많으면 ${AI_LAYER_WORDS.damage}. 측정 종목이 ${AI_LAYER_RULES.minMeasured}개 미만이면 판정하지 않습니다.`),
    p(`이익 대비 주가(PER): 층마다 적자 종목과 배수가 ${LAYER_PER_BAND.min}~${LAYER_PER_BAND.max}배 밖인 종목을 빼고 남은 종목의 중앙값입니다. 남은 종목이 ${AI_LAYER_RULES.minMeasured}개 미만이거나 상장 종목의 ${Math.round(LAYER_PER_MIN_COVERAGE * 100)}% 미만이면 비웁니다.`),
    p(`실적 대 기대: 최근 분기(층에서 가장 늦은 분기 끝과 ${AI_LAYER_RULES.sameCycleMonths}개월 안) 실적이 추정을 넘은 종목이 ${AI_LAYER_RULES.beatMajorityPct}%를 넘으면 ${AI_LAYER_WORDS.confirmed}, 넘지 못했는데 추정치 상향 종목이 많으면 ${AI_LAYER_WORDS.expected}. 그 분기를 아직 발표하지 않은 종목은 분모에서 뺍니다.`),
    p(aiProfitShareMethod())
  ]);
}

/** 테마 › AI 공급망: the card in its static slot; null without the slot, the flow when painted. */
export function paintThemesAiChain(doc, root) {
  const host = doc?.getElementById('themes-ai-chain');
  if (!host) return null;
  const rows = root?.AIO_ARCH?.getScreenerState?.('rows') || [];
  const session = root?.AIO_ARCH?.getScreenerState?.('metadata.factorSessionDateByMarket')?.US || null;
  const themes = root?.THEME_MAP || [];
  const flow = aiChainFlow({ themes, rows, session });
  if (!flow.groups.length) { host.hidden = true; return flow; }
  // Every late artifact (Taiwan revenue, cash flow, consensus, the chain's three) repaints the whole card once: each
  // paint hands `repaint` to all six loads, so their arrivals are folded into one repaint per tick.
  const repaint = coalescedRepaint(host, 'themes-ai-chain', () => paintThemesAiChain(doc, root));
  for (const artifact of [TW_MONTHLY_REVENUE, BIGTECH_CASHFLOW]) refreshSharedArtifact(root, artifact).then(({ changed } = {}) => { if (changed) repaint(); }).catch(() => {});
  if (!root?.[CONSENSUS_KEY]) requestConsensusEstimates(root, repaint);
  const twView = buildTwRevenueView(root[TW_MONTHLY_REVENUE.key] || null, { loadState: root[TW_MONTHLY_REVENUE.key] ? 'loaded' : 'loading' });
  const tw = twView.state === 'ok' ? twView : null;
  const capex = bigtechGroupFor(root);
  const chain = fundingChainFor(root, { request: repaint });
  const demand = aiDemandRead({ flow, tw, capex, session });
  const kind = drawdownKind({ demand, chain });
  const pace = capex ? capexPace(hyperscalerQuarters(root[BIGTECH_CASHFLOW.key]?.issuers)) : null;
  const layers = root?.[CONSENSUS_KEY] ? aiLayerRead({ themes, rows, consensus: root[CONSENSUS_KEY], flow }) : { layers: [] };

  const reopen = keepOpenFolds(host);
  const focused = focusMark(host, doc);
  markFrame(host, 'themes.ai-chain');
  const head = frameHead(doc, { title: 'AI 공급망: 가격 · 매출·투자 · 자금', titleId: 'themes-ai-chain-title', titleClass: 'briefing-h2', asOf: session ? `${monthDay(session)} 종가` : '' });
  head.classList.add('daily-card-head');
  const verdict = kind ? el(doc, 'p', null, 'briefing-read-headline ai-chain__verdict') : null;
  const link = (id) => chain.links.find((item) => item.id === id);
  // The credit link is said in 매크로 › 신용's own sentence (macro-chain.js creditRead), not in a second word for it.
  const credit = creditSentence(root);
  if (verdict) {
    verdict.dataset.headline = ''; // 테마와 섹터 › AI 공급망's head sentence (DESIGN §6.1-1)
    // Two sentences, two figures: what orders and prices did (the fields down over the month), then which fall it is in
    // plain words. The judged funding links and the credit sentence are the 자금 column's reading.
    // The latest session's own fall (ai-demand-read.js dayFallOwnCause): a large semiconductor fall whose headlines name a
    // non-credit topic is tagged and said as that topic's fall; the month's funding state follows as the month.
    const dayMove = aiDayMove(root?.[MARKET_DAY.key] || null, session, causeTopicOf);
    const own = dayFallOwnCause(kind, dayMove);
    const word = own ? `${withDirectionParticle(dayMove.cause.word)} 하락` : kind.kind === 'funding' ? fundingTag(kind.tight) : kind.word;
    // The state chip sits in the card's head row beside the title, not glued to the sentence's first word.
    head.append(tag(doc, word, own ? 'demand' : kind.kind));
    const count = (value, label) => claim({ subject: 'group:ai-chain-layers', measure: 'layerCount', asOf: session, figures: [{ value, unit: 'level', digits: 0, basis: 'layerCount', label }] });
    const n = count(flow.groups.length, '분야'), d = count(flow.down1m, '하락 분야');
    // Orders are the head (HEAD_MAX_CHARS with the tag); the price count is the sentence after it.
    // One computed price state (ai-demand-read.js aiPriceState) words the head, the tag and the 주문 reading alike.
    const said = aiChainHeadSaid(kind.side, demand, { n, d, down: flow.down1m });
    const dayPct = own ? claim({ subject: 'index:SOXX', measure: 'change1d', asOf: dayMove.date, figures: [{ value: dayMove.change, unit: 'pct', basis: 'change1d', label: '하루' }] }) : null;
    const meaning = own ? say('{d.date} 반도체 {d} 하락은 {c} 함께 나왔습니다. 이날 하락에 연결된 소식은 금리나 빚이 아니라 이 보도입니다. 다음 분기 매출·투자 숫자가 이 소식을 따라 꺾이는지가 다음 갈림길입니다.', { d: dayPct, c: withAndParticle(dayMove.cause.plainKo) }).text
      : kind.kind === 'funding' ? fundingMeaning(kind.tight) : HEAD_MEANING[kind.kind]?.(demand.fell || demand.noun) || '';
    verdict.append(doc.createTextNode(` ${said.text} ${meaning}`.trimEnd()));
  }
  // Each column opens with its reading (what the numbers under it add up to), then the figures.
  const priceRead = aiPriceRead(flow.groups);
  const price = column(doc, '가격', [
    priceRead ? el(doc, 'p', priceRead, 'ai-chain__reading') : null, layerBars(doc, flow, session)]);
  const orderRows = aiOrderRows({ tw, pace });
  const noun = demand?.noun || '매출·투자';
  const orderRead = !kind ? null : kind.side === 'ordersTurn' ? `${noun} 가운데 1년 전보다 줄어든 숫자가 있습니다.`
    : kind.side === 'ordersFlat' ? `${withTopicParticle(demand.flat)} 1년 전과 비슷합니다.`
      : kind.side === 'together' ? `${withSubjectParticle(noun)} 1년 전보다 늘었고, 주가도 같은 쪽으로 움직였습니다.`
        : kind.side === 'split' ? `${withTopicParticle(noun)} 1년 전보다 늘었지만, 주가는 분야마다 갈렸습니다.`
          : `${withTopicParticle(noun)} 1년 전보다 늘었는데 주가는 내렸습니다.`;
  const orders = column(doc, '매출·투자', orderRows.length ? [orderRead ? el(doc, 'p', orderRead, 'ai-chain__reading') : null, (() => { const ul = el(doc, 'ul', null, 'funding-chain__rows'); ul.append(...orderRows.map((row) => chainRowNode(doc, row))); return ul; })(),
    el(doc, 'p', `빅테크 설비투자 최근 4분기 합계는 ${W.title} 1번 고리`, 'ai-chain__scale')] : [el(doc, 'p', W.none, 'funding-chain__none')]);
  // The AI set's own events of the basis session (launches, chips, deals; unlisted labs by plain name)
  // sit under the order figures — what the companies did beside what they ordered.
  const day = root?.[MARKET_DAY.key] || null;
  // The ledger lands through the one input signal (shared-artifacts.js announceInput); the card repaints on it.
  if (!day) refreshSharedArtifact(root, MARKET_DAY).catch(() => {});
  onRouteInputs(root, 'themes', [MARKET_DAY.key], repaint, 'themes-ai-chain-events');
  const events = day ? leaderEventRows(day, { limit: 500, perCompany: true }).filter((row) => AI_EVENT_GROUPS.has(row.group)).slice(0, 4) : [];
  if (events.length) {
    const list = el(doc, 'ul', null, 'leader-events__list');
    events.forEach((row) => list.append(leaderEventRowNode(doc, row, 'leader-events')));
    const box = el(doc, 'div', null, 'leader-events ai-chain__events');
    box.append(el(doc, 'p', 'AI 대표 기업 소식', 'leader-events__title'), list);
    orders.append(box);
  }
  // 자금's reading: the judged links in words, then 매크로 › 신용's own sentence (the cause the head names).
  const judgedLinks = (kind?.judged || []).filter((id) => !(id === 'credit' && credit) && LINK_STATE[link(id)?.state])
    .map((id) => `${withTopicParticle(LINK_PLAIN[id] || W.links[id])} ${LINK_STATE[link(id).state]}`);
  const fundingRead = [...judgedLinks, credit].filter(Boolean).join(' ');
  const evidence = el(doc, 'button', '회사채 금리와 신용 위험 보기 →', 'flow-next-link');
  bindMacroTopic(evidence, root, 'credit');
  const funding = column(doc, '자금', [fundingRead ? el(doc, 'p', fundingRead, 'ai-chain__reading') : null, evidence, fundingChainBlock(doc, chain, { id: 'themes-ai-chain-funding' }) || el(doc, 'p', W.none, 'funding-chain__none')]);
  const grid = el(doc, 'div', null, 'fig-group ai-chain__grid');
  grid.append(price, orders, funding);
  const atlasMap = el(doc, 'button', 'AI 지도 보기 → 산업 지도', 'flow-next-link daily-card-more ai-chain__map-link');
  atlasMap.type = 'button';
  atlasMap.addEventListener('click', () => navigateKnowledgeRoute({ root, page: 'atlas', params: aiMapRouteParams() }));
  host.replaceChildren(head, ...(verdict ? [verdict] : []), grid, ...(layers.layers.length ? layerTable(doc, layers) : []), profitShareBaseline(doc), memberFold(doc, flow, tw), methodFold(doc), atlasMap);
  reopen();
  refocus(host, focused);
  host.hidden = false;
  return flow;
}
