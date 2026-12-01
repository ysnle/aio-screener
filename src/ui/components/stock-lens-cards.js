// An expert's reading of this company — the business lens (which numbers matter for this kind
// of business), standing against named theme peers with what to keep watching, the thesis conditions and the
// favourable/unfavourable situations. 재무 공시 draws them on the face (lensCard, peerStandingCard, situationCard);
// 종목 개요 reads one peer line (peerLine) and 쟁점과 전망 the thesis rules (company-overview.js); the AI panel reads the
// same data (window._aioStockLensFor).
// Readings come from src/domain/fundamental/stock-lens.js. Loaded with the entity route (never the boot set).
import { shortDate } from '../../domain/content/date-labels.js';
import { setResearchHandoff } from '../navigation/research-handoff.js';
import { el } from './dom.js';
import { kindFold } from './indicator-face.js';
import { peerBasisText } from '../../domain/fundamental/stock-lens.js';
import { stockLensContext, stockLensReading } from '../../data/selectors/stock-lens.js';
import { isPageClose } from '../../domain/market/session/page-close.js';

// The builder moved to src/data/selectors/stock-lens.js so the chat's tools can read it; the screens import it from here.
export { stockLensContext };

/** window._aioStockLensFor(sym): the same readings as plain data for the AI panel (null without a symbol). */
export function installStockLensGlobal(root) {
  if (!root || typeof root._aioStockLensFor === 'function') return;
  root._aioStockLensFor = (symbol) => stockLensReading(root, symbol || root?._currentTickerId || '');
}

// ── Drawing (재무 공시 face; 종목 개요 reads peerLine only) ─────────────────────────────────────────────────────────────
function cardHead(doc, title, meta) {
  const head = el(doc, 'div', null, 'sx-card__head');
  head.append(el(doc, 'h3', title, 'sx-card__title'));
  if (meta) head.append(el(doc, 'span', meta, 'sx-card__meta'));
  return head;
}
const list = (doc, items) => { const ul = el(doc, 'ul', null, 'v2-lens-list'); for (const text of items) ul.append(el(doc, 'li', text)); return ul; };
const block = (doc, title, items, tone = '') => {
  const box = el(doc, 'div', null, `v2-thesis-block${tone ? ` is-${tone}` : ''}`);
  box.append(el(doc, 'p', title, 'v2-thesis-block__title'), list(doc, items));
  return box;
};
const methodText = (doc, text) => el(doc, 'p', text, 'ind-method__text');

/** The note the thesis seeds on a buy record (the reader writes their own conditions under it). */
export function thesisTemplate(ctx) {
  const t = ctx?.thesis;
  if (!t) return '';
  return [`내 논지(${ctx.sym}):`, t.priced ? `가격이 가정하는 것 — ${t.priced}` : null, ...t.conditions.map((c) => `맞으려면 — ${c}`), ...t.breaks.slice(0, 3).map((b) => `깨짐 신호 — ${b}`)].filter(Boolean).join('\n');
}
// The conditions belong on the holding's buy record: hand the template to 포트폴리오 and open it
// (portfolio-trade-journal.js startBuyFromHandoff consumes it once as a buy draft).
export function startThesisBuyRecord(root, symbol, template) {
  setResearchHandoff({ root, routeId: 'portfolio', context: { symbol, memoTemplate: template } });
  root?.showPage?.('portfolio');
}

/** Which numbers matter for this kind of business, this company's value and direction for each. */
export function lensCard(doc, read) {
  if (!read) return null;
  const card = el(doc, 'section', null, 'sx-card v2-analysis-card v2-stock-lens');
  card.dataset.analysis = 'lens';
  card.append(cardHead(doc, `사업 종류별 핵심 지표, ${read.label}`, `${read.rows.length}개 중 ${read.known}개 확인`));
  card.append(el(doc, 'p', read.why, 'v2-analysis-lede'));
  const region = el(doc, 'div', null, 'fiscal-table-scroll');
  region.tabIndex = 0;
  region.setAttribute('role', 'region');
  region.setAttribute('aria-label', '핵심 지표표, 가로 스크롤');
  const table = el(doc, 'table', null, 'fiscal-amount-table');
  table.append(el(doc, 'caption', '지표, 이 기업의 값과 방향, 미확인은 공시 수집본에 없는 항목'));
  const head = el(doc, 'thead'); const hr = el(doc, 'tr');
  for (const label of ['지표', '이 기업', '방향', '보는 이유']) { const th = el(doc, 'th', label); th.scope = 'col'; hr.append(th); }
  head.append(hr); table.append(head);
  const body = el(doc, 'tbody');
  for (const row of read.rows) {
    const tr = el(doc, 'tr');
    const th = el(doc, 'th', row.label); th.scope = 'row';
    tr.append(th, el(doc, 'td', row.value || '미확인', row.value ? null : 'is-muted'), el(doc, 'td', row.trend || '—'), el(doc, 'td', row.value ? row.why : `${row.why} 확인처: ${row.check}`));
    body.append(tr);
  }
  table.append(body); region.append(table); card.append(region);
  card.append(kindFold(doc, 'method', '지표를 고른 기준', [methodText(doc, `분류 기준: ${read.basis}. 업종마다 정상 수준이 달라, 값은 같은 업종 안에서 비교합니다.`)]));
  return card;
}

// The rank figure: every metric that has peers, this company's place from 1위 (left) to last (right).
const SVG_NS = 'http://www.w3.org/2000/svg';
function rankChart(doc, facts) {
  const rowH = 26;
  const svg = doc.createElementNS ? doc.createElementNS(SVG_NS, 'svg') : doc.createElement('svg');
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', String(facts.length * rowH));
  svg.setAttribute('class', 'v2-peer-rank__svg');
  svg.setAttribute('aria-hidden', 'true');
  const node = (tag, attrs) => { const item = doc.createElementNS ? doc.createElementNS(SVG_NS, tag) : doc.createElement(tag); for (const [key, value] of Object.entries(attrs)) item.setAttribute(key, String(value)); return item; };
  facts.forEach((fact, index) => {
    const y = index * rowH + rowH / 2;
    const x = 2 + Math.min(1, Math.max(0, fact.side)) * 96; // side 0 = 1위 (left), 1 = last (right), 2% inset each end
    svg.append(node('line', { x1: '2%', x2: '98%', y1: y, y2: y, class: 'v2-peer-rank__track' }));
    svg.append(node('circle', { cx: `${x.toFixed(1)}%`, cy: y, r: 5, class: `v2-peer-rank__dot is-${fact.vsMedian > 0 ? 'favorable' : fact.vsMedian < 0 ? 'burden' : 'neutral'}` }));
  });
  return svg;
}
// The watch items that belong to this screen: the price-level and relative-strength items live on 기술적 분석.
const FUNDAMENTAL_WATCH = new Set(['earnings', 'margin', 'theme']);
const watchOf = (ctx) => (ctx?.watch || []).filter((item) => FUNDAMENTAL_WATCH.has(item.id));

/** Where the company stands against named theme peers, the strength and weakness lines and what to keep watching. */
export function peerStandingCard(doc, ctx) {
  const s = ctx?.strengths;
  const watch = watchOf(ctx);
  if (!s?.facts?.length && !watch.length) return null;
  const card = el(doc, 'section', null, 'sx-card v2-analysis-card v2-peer-strengths');
  card.dataset.analysis = 'peer-standing';
  card.append(cardHead(doc, '동종 기업 안의 위치', s?.facts?.length ? `${ctx.peers.themeName}, 이 회사 포함 ${s.peers + 1}곳` : '비교할 동종 공시 부족'));
  if (s?.facts?.length) {
    const chart = el(doc, 'div', null, 'v2-peer-rank');
    chart.dataset.sectionVisual = 'peer-rank';
    chart.setAttribute('role', 'img');
    chart.setAttribute('aria-label', `동종 안 순위, ${s.facts.map((fact) => `${fact.label} ${fact.n}곳 중 ${fact.tied ? '공동 ' : ''}${fact.rank}위`).join(', ')}`);
    const labels = el(doc, 'div', null, 'v2-peer-rank__labels');
    const values = el(doc, 'div', null, 'v2-peer-rank__values');
    for (const fact of s.facts) {
      labels.append(el(doc, 'span', fact.label, 'v2-peer-rank__label'));
      values.append(el(doc, 'span', `${fact.valueText}, ${fact.tied ? '공동 ' : ''}${fact.rank}/${fact.n}`, 'v2-peer-rank__value'));
    }
    const plot = el(doc, 'div', null, 'v2-peer-rank__plot');
    plot.append(rankChart(doc, s.facts));
    const axis = el(doc, 'span', null, 'v2-peer-rank__axis');
    axis.append(el(doc, 'span', '1위'), el(doc, 'span', '마지막'));
    chart.append(labels, plot, values, axis);
    card.append(chart);
    const line = (label, fact, tone) => { const p = el(doc, 'p', null, `v2-peer-line is-${tone}`); p.append(el(doc, 'b', label), doc.createTextNode(` ${fact.text}`)); return p; };
    for (const fact of s.strengths) card.append(line('강한 점', fact, 'favorable'));
    for (const fact of s.weaknesses) card.append(line('약한 점', fact, 'burden'));
  }
  if (watch.length) {
    const box = el(doc, 'div', null, 'v2-thesis-block');
    box.append(el(doc, 'p', `계속 볼 것 ${watch.length}가지`, 'v2-thesis-block__title'), list(doc, watch.map((item) => `${item.label}: ${item.now}`)));
    card.append(box);
  }
  if (s?.facts?.length) {
    card.append(kindFold(doc, 'method', '동종 구성과 비교 기준', [
      methodText(doc, `${ctx.peers.themeName}의 같은 하위 테마 기업부터 테마 대표 기업까지 SEC 연간 공시가 있는 ${s.peers}곳: ${ctx.peers.rows.slice(1).map((row) => row.sym).join(', ')}.`),
      methodText(doc, '각 지표에서 동종 안 순위와 동종 중앙값을 적었습니다. 강한 점·약한 점은 중앙값보다 앞·뒤인 지표 중 차이가 큰 순서이며, ROE·순이익률 20%, 잉여현금 마진 15% 이상은 약한 점에 넣지 않습니다. 등급이나 매수 판단이 아닙니다. Forward PER은 낮을수록 이익 대비 가격 부담이 가벼운 쪽입니다.'),
      methodText(doc, peerBasisText(ctx.peers.basis)),
      methodText(doc, '회계연도 마감 시점이 회사마다 다르고, 테마는 AIO의 투자 분류라 사업 구성이 같지 않습니다.'),
      ...watch.map((item) => methodText(doc, `${item.label}: ${item.why}`))
    ]));
  }
  return card;
}

/** 종목 개요's one peer line: the strongest and the weakest standing, or null without a peer group. */
export function peerLine(ctx) {
  const s = ctx?.strengths;
  if (!s?.facts?.length || (!s.strengths.length && !s.weaknesses.length)) return null;
  return { theme: ctx.peers.themeName, count: s.peers + 1, strength: s.strengths[0]?.text || null, weakness: s.weaknesses[0]?.text || null };
}

// The thesis conditions are drawn once, in 쟁점과 전망's table (company-overview.js), beside the researched readings.

/** The macro environments that favour or burden the company's themes, and where the market is now. */
export function situationCard(doc, ctx) {
  const s = ctx?.situation;
  if (!s || (!s.favour.length && !s.burden.length)) return null;
  const card = el(doc, 'section', null, 'sx-card v2-analysis-card v2-situation');
  card.dataset.analysis = 'situation';
  card.append(cardHead(doc, '유리한 환경과 불리한 환경', s.themes.map((theme) => theme.label).join(', ')));
  if (s.now) {
    // The scenario fit is a market reading with its own close date, not the stock's.
    const lede = el(doc, 'p', s.now, 'v2-analysis-lede');
    if (s.asOf && !isPageClose(s.asOf)) lede.append(el(doc, 'span', ` (${shortDate(s.asOf)} 관측 기준)`, 'sx-meta')); // one date per page
    card.append(lede);
  }
  const pair = el(doc, 'div', null, 'v2-thesis-grid is-pair');
  const leadFirst = (items) => (s.lead?.title && items.includes(s.lead.title) ? [s.lead.title, ...items.filter((item) => item !== s.lead.title)] : items);
  if (s.favour.length) pair.append(block(doc, `유리 ${s.favour.length}`, leadFirst(s.favour), 'favorable'));
  if (s.burden.length) pair.append(block(doc, `불리 ${s.burden.length}`, leadFirst(s.burden), 'burden'));
  card.append(pair);
  if (s.beta) card.append(el(doc, 'p', `시장 대비 민감도(베타) ${s.beta.value.toFixed(2)}, 최근 ${s.beta.sessions}거래일`, 'sx-meta'));
  card.append(kindFold(doc, 'method', '노출과 테마 논지', [
    methodText(doc, `노출: ${s.tags.join(', ')}. 이 노출이 각 시나리오에서 순풍인지 역풍인지로 나눴습니다.`),
    ...s.themes.map((theme) => methodText(doc, `${theme.label} 논지: ${theme.thesis}. 깨지는 조건: ${theme.breaks.join(', ')}.`)),
    s.beta ? methodText(doc, '베타는 일간 수익률을 S&P 500과 비교한 값으로, 1보다 크면 시장이 움직일 때 더 크게 움직였다는 뜻입니다.') : null
  ]));
  return card;
}
