// 투자 심리: the shared 심리 verdict (시장 상태's reference row) with its 판정 사유, the tally of the indicators' state words, the
// facts on the other side of the verdict, the AI reading, then one row per indicator (value, state word, distance to its
// next edge, two short lines) and the dated charts. Nothing on the face folds; the observations behind the rows are the
// raw-table fold #sentiment-raw, every indicator's definition, edges and principle the method fold #sentiment-method, the
// providers the page's 데이터 출처 fold (page-sources.js). The cards are built in src/domain/market/sentiment/sentiment-model.js.
import { principleLink } from './principle-link.js';
import { AXIS_LABELS } from '../../domain/shared/market-vocabulary.js';
import { buildSentimentModel, sentimentCounter, SENTIMENT_SIDE_WORDS } from '../../domain/market/sentiment/sentiment-model.js';
import { signedBar } from './signed-bar.js';
import { fearGreedBand as publishedFearGreedBand } from '../../domain/market/sentiment/metrics.js';
import { createTrendChart } from './trend-chart.js';
import { RULES } from '../../domain/rules/thresholds.js';
import { marketInterpretation } from '../../data/selectors/interpretation.js';
import { sentimentMoveSaid, sentimentNextCheck, sentimentVerdictLink } from '../../domain/market/sentiment/sentiment-link.js';
import { renderNextSteps } from './page-flow.js';
import { el } from './dom.js';
import { gaugeBar } from './gauge-bar.js';
import { partsBar } from './figures.js';
import { shortDate } from '../../domain/content/date-labels.js';
import { otherCloseLabel } from '../../domain/market/session/page-close.js';
import { BOTTOM_WATCH_WORDS } from '../../domain/content/rebound-words.js';
import { historyWaitText } from './data-state.js';
import { indicatorRow, kindFold, rawTable, setFoldBody } from './indicator-face.js';
import { renderScreenReading } from './screen-reading.js';
import { faceCreditTerms } from '../../domain/content/face-terms.js';
import { renderStoryTie } from './story-tie.js';
import { temperatureBridgeInput, temperatureMethodNodes } from './market-temperature.js';

const CHIP_TONE = Object.freeze({ favorable: 'good', burden: 'warn', neutral: 'neutral', unknown: 'neutral' });
const shortTitle = (card) => card.title.replace(/ \(.*\)$/, '');

function cardRow(doc, card) {
  const row = indicatorRow(doc, { title: card.title, stateLabel: card.state?.label || (card.value === '—' ? '관측 없음' : '참고'), tone: CHIP_TONE[card.state?.tone] || 'neutral',
    // The contributions card draws its components as bars, so its component list is not repeated as a line.
    value: card.value === '—' ? '' : card.value, distance: card.distance || '', lines: [],
    // The basis chip sits on the row's marks line under the value (indicator-face.js), the head keeps title and state only.
    marks: [card.value !== '—' && card.basis ? el(doc, 'span', card.basis, `basis-chip${card.basisStatus === 'aligned' ? '' : ' is-off'}`) : null] });
  // One value clause per card (DESIGN §1.2): the value and the distance to the next state; the changes and the band rule are the raw table's.
  row.dataset.metric = card.id;
  const parts = card.parts ? partsBar(doc, card.parts, { title: '응답 비율', share: false, ends: true }) : null;
  if (parts) row.children[1].append(parts);
  const bars = card.contributions ? contributionBars(doc, card.contributions) : null;
  if (bars) row.children[1].append(bars);
  return row;
}

// The 심리 verdict's contributions (sentiment-model.js sentimentContributions): one bar per component from the middle of
// its one-year rank (50) — left toward 공포 쪽, right toward 과열 쪽 — with the rank and the side it adds to the count.
// The component's name on the face in plain words (the model keeps its own label for the AI and the raw table).
const PART_FACE = Object.freeze({ '정크본드 수요': '고위험 회사채 수요' });
/** A rank window in months, not sessions: 164 → "최근 약 8개월"; a full year of sessions or more, or unknown → "최근 1년". */
export const sampleWords = (sessions) => (!Number.isFinite(sessions) || sessions >= RULES.technical.fullYearSessions ? '최근 1년' : `최근 약 ${Math.max(1, Math.round(sessions / 21))}개월`);
/**
 * The windows of several components as one caption: one window when they share it, else the true range ("최근 약 8개월~1년",
 * 12/10: 165 to 252 sessions under one "최근 약 8개월").
 */
export function sampleRangeWords(samples) {
  const known = samples.filter(Number.isFinite);
  if (!known.length) return sampleWords(null);
  const low = sampleWords(Math.min(...known)), high = sampleWords(Math.max(...known));
  return low === high ? low : `${low}~${high.replace('최근 ', '').replace('약 ', '')}`;
}

function contributionBars(doc, c) {
  const rows = c.rows.filter((row) => Number.isFinite(row.score));
  if (!rows.length) return null;
  const node = el(doc, 'figure', null, 'fig fig-bars senti-parts');
  node.setAttribute('role', 'img');
  node.setAttribute('aria-label', `심리 판정 구성 요소: ${rows.map((row) => `${row.label} ${Math.round(row.score)} ${SENTIMENT_SIDE_WORDS[row.side]}`).join(', ')}`);
  // Each component ranks over its own record (composite-fear-greed.js `sample`): the caption names their true range, each
  // row its own window.
  const samples = rows.map((row) => row.sample ?? null);
  const caption = el(doc, 'figcaption', `${sampleRangeWords(samples.length ? samples : [c.sample])} 안에서의 위치 (높을수록 100에 가까움)`, 'fig__title');
  caption.title = `요소별 최근 거래일 백분위, 가운데 50 · ${RULES.sentiment.fearRankAtOrBelow} 이하 ${SENTIMENT_SIDE_WORDS.fear}, ${RULES.sentiment.greedRankAtOrAbove} 이상 ${SENTIMENT_SIDE_WORDS.greed}`;
  node.append(caption);
  for (const row of rows) {
    const line = el(doc, 'div', null, 'fig-bars__row');
    line.dataset.side = row.side;
    if (Number.isFinite(row.sample)) line.title = `${sampleWords(row.sample)}(${row.sample}거래일) 안에서의 위치`;
    line.append(el(doc, 'span', PART_FACE[row.label] || row.label, 'fig-bars__label'), signedBar(doc, row.score - 50, 50, { tone: 'flat', digits: 0 }), el(doc, 'span', `${Math.round(row.score)} ${SENTIMENT_SIDE_WORDS[row.side]}`, 'fig-bars__value'));
    node.append(line);
  }
  return node;
}

// The raw table: each card's observation date and the numbers its row does not print, the 심리 verdict's components,
// and the bottom-watch tally (the conditions the 시장 상태 contrarian check counts) as conditions with their values.
function rawGroups(doc, model, axis, bottomWatch) {
  const groups = [];
  // A group whose rows are all empty (an indicator with no observation yet) is not drawn: it was a titled empty box.
  const group = (title, rows, key) => {
    if (!rows.some(([, value]) => value != null && value !== '')) return null;
    const box = el(doc, 'section', null, 'ind-raw-group');
    box.dataset.rawMetric = key;
    box.append(el(doc, 'h3', title, 'ind-raw-group__title'), rawTable(doc, rows, title));
    return box;
  };
  if (axis) groups.push(group(`심리 · ${axis.stateLabel}`, [...axis.evidence, ['판정이 바뀌는 조건', axis.flip]], 'sentiment-axis'));
  for (const card of model.cards) {
    const rows = [['관측일', card.basis], ['상태', card.state?.label || ''], ['변화', card.change], ['판정이 바뀌는 조건', card.flip || '']];
    if (card.id === 'aaii' && card.parts) rows.push(...card.parts.map((part) => [`${part.label} 응답`, part.text]), ['설문 주', card.surveyDate || '']);
    if (card.id === 'composite') rows.push(...(card.components || []));
    groups.push(group(card.title, rows, card.id));
  }
  if (bottomWatch?.exhaustion?.length) {
    const rows = [
      ['매도 소진 조건', `${bottomWatch.exhaustionMet}/${bottomWatch.exhaustion.length}`], ...bottomWatch.exhaustion.map((item) => [`${item.ok ? '충족' : '미충족'} · ${item.label}`, item.value]),
      ['회복 확인 조건', `${bottomWatch.confirmationMet}/${bottomWatch.confirmation.length}`], ...bottomWatch.confirmation.map((item) => [`${item.ok ? '충족' : '미충족'} · ${item.label}`, item.value])
    ];
    groups.push(group(`${BOTTOM_WATCH_WORDS.label} (시장 상태와 같은 집계)`, rows, 'bottom-watch'));
  }
  if (model.mixed.length) groups.push(group('기준일과 다른 관측', [['지표', model.mixed.join(', ')]], 'mixed'));
  return groups.filter(Boolean);
}

// The method: what each indicator measures and its rule, the link to its principle in the research library, the two
// reference indicators' place against the six 시장 상태 indicators, and the price temperature's rules.
function methodBody(doc, root, model) {
  const nodes = [el(doc, 'p', `공포·탐욕 지수와 AAII는 시장 상태 6개 지표의 양호·중립·부담 합계에 넣지 않는 참고 지표입니다. 하이일드 스프레드는 시장 상태 '${AXIS_LABELS.credit}', VIX ÷ 3개월 VIX는 '${AXIS_LABELS.volatility}' 지표의 근거로 쓰입니다. AAII는 주간 설문이라 설문 기준일로, 나머지 숫자는 직전 미국장 종가 기준입니다.`, 'ind-method__lead')];
  for (const card of model.cards) {
    const box = el(doc, 'section', null, 'ind-method');
    box.dataset.methodMetric = card.id;
    box.append(el(doc, 'h3', card.title, 'ind-method__title'));
    if (card.note) box.append(el(doc, 'p', card.note, 'ind-method__text'));
    if (card.rules) box.append(el(doc, 'p', `판정 기준: ${card.rules}`, 'ind-method__text'));
    const link = principleLink(doc, root, card.id, shortTitle(card));
    if (link) box.append(link);
    nodes.push(box);
  }
  nodes.push(...temperatureMethodNodes(doc, root));
  return nodes;
}

function chartCard(doc, card, range) {
  const box = el(doc, 'section', null, 'trend-card');
  box.dataset.metric = card.id;
  box.append(el(doc, 'h3', card.title, 'trend-card-title'), createTrendChart(doc, { series: card.series, refLines: card.refLines, format: card.format, label: card.title, domain: card.domain || null, range }));
  return box;
}

export function paintCounter(doc, counter) {
  const node = doc.getElementById('sentiment-counter');
  if (!node) return;
  if (!counter) { node.replaceChildren(); node.hidden = true; return; }
  // The label and its facts are one line a screen reader reads as "label: facts" (two spans with only a margin read as
  // "지표신용 중립"); the facts are face text, so a spread is in %p (face-terms.js faceCreditTerms; bp stays the owner's).
  node.replaceChildren(el(doc, 'span', `${counter.kind === 'opposite' ? '반대 근거' : '같은 쪽이 아닌 지표'}:`, 'mk-hero__counter-label'), doc.createTextNode(' '),
    el(doc, 'span', faceCreditTerms(counter.items.join(' · ')), 'mk-hero__counter-text'));
  node.hidden = false;
}

// The hero's last line: it ties 심리 to the verdict and 시장 폭 (sentiment-link.js), with a button to 시장 폭. It stands
// inside the hero, so the screen keeps its seven blocks.
function paintVerdictLink(doc, text) {
  const hero = doc.querySelector('#sentiment-hero .mk-senti-hero__main');
  let node = doc.getElementById('sentiment-verdict-link');
  if (!text || !hero) { node?.remove(); return; }
  if (!node) { node = el(doc, 'p', null, 'regime-read sentiment-verdict-link'); node.id = 'sentiment-verdict-link'; hero.append(node); }
  const button = el(doc, 'button', '시장 폭 →', 'flow-next-link story-tie__link');
  button.type = 'button';
  button.dataset.action = 'showPage';
  button.dataset.arg = 'breadth';
  node.replaceChildren(doc.createTextNode(`${text} `), button);
}

export function renderSentimentBoard({ documentRef: doc, root }) {
  const page = doc?.getElementById('page-sentiment');
  if (!page) return null;
  const { inputs, regime } = marketInterpretation(root); // the shared regime, same as 시장 상태
  const model = buildSentimentModel(inputs);
  const set = (id, text) => { const node = doc.getElementById(id); if (node) node.textContent = text; return node; };
  set('sentiment-basis', model.asOf ? otherCloseLabel(model.asOf, undefined, undefined, root?._aioHistory) : historyWaitText(root)); // the topbar names the close
  // The verdict is the shared 심리 reference row of 시장 상태 (regime.watchAxes), with its 판정 사유 row.
  const axis = (regime?.watchAxes || []).find((row) => row.id === 'sentiment' && row.observed !== false) || null;
  const state = doc.getElementById('sentiment-state');
  if (state) {
    state.textContent = axis?.stateLabel || '판정 대기';
    state.className = `regime-state is-${axis?.state || 'unknown'} sx-chip sx-chip--sm sx-chip--${CHIP_TONE[axis?.state] || 'neutral'}`;
  }
  // The hero line is the indicators' state words beside the verdict and the F&G gauge; what days at today's VIX band were
  // followed by is 시장 상태 › 지금's base-rate block (one owner), the price temperature this page's own base rate.
  // The indicators' state words are chips beside the gauge (the numbers live in the visual); the sentence is the story tie's.
  const synthesis = doc.getElementById('sentiment-synthesis');
  if (synthesis) synthesis.replaceChildren(...(model.tally.length ? model.tally.map((text) => el(doc, 'span', text, 'sx-chip sx-chip--sm sx-chip--neutral')) : [doc.createTextNode('기준일에 맞는 심리 지표 관측 없음')]));
  paintCounter(doc, sentimentCounter({ model, regime }));
  // Why the gauge moved that session, where 심리 sits against the verdict, and what turns it (sentiment-link.js).
  paintVerdictLink(doc, [model.asOf ? sentimentMoveSaid(inputs?.history, model.asOf) : '', sentimentVerdictLink(regime, axis), sentimentNextCheck(model.cards.find((card) => card.contributions)?.contributions)].filter(Boolean).join(' '));
  renderFearGreedGauge(doc, model.cards.find((card) => card.id === 'fg'));
  const bridge = { ...temperatureBridgeInput(root), fearGreedBand: model.cards.find((card) => card.id === 'fg')?.state?.label || null, sentimentState: axis?.state || null };
  // The head is the verdict against the fear gauge (bridges.js fear-greed-verdict); the cooling clause is the 가격 온도
  // block's own reading (market-temperature.js), beside the tiles it explains.
  const tie = renderStoryTie({ documentRef: doc, root, screen: 'sentiment', context: { bridge, headBefore: 'sentiment-hero', elsewhere: ['cooling-range'] } });
  renderScreenReading({ documentRef: doc, root, screen: 'sentiment', shownBasis: model.asOf || null, rule: tie.rule });
  renderNextSteps(doc, doc.getElementById('sentiment-next'));
  const board = doc.getElementById('sentiment-card-grid');
  if (board) board.replaceChildren(...model.cards.map((card) => cardRow(doc, card)));
  let raw = doc.getElementById('sentiment-raw');
  if (!raw && board) { raw = kindFold(doc, 'raw-table', '지표별 관측값 전체'); raw.id = 'sentiment-raw'; board.insertAdjacentElement('afterend', raw); }
  if (raw) { setFoldBody(raw, rawGroups(doc, model, axis, regime?.bottomWatch || null)); raw.hidden = !model.asOf; }
  const charts = doc.getElementById('sentiment-chart-grid');
  if (charts) {
    const charted = model.cards.filter((card) => card.series?.length);
    const range = sharedRange(charted.map((card) => card.series));
    charts.replaceChildren(...charted.map((card) => chartCard(doc, card, range)));
    charts.closest('section')?.toggleAttribute('hidden', !charted.length);
  }
  // The method fold reads the data of this render; each render puts a new fold in its place (it used to keep the body
  // built at its first open, before history.json or data.json landed). An open one is built open with its body.
  const methodNow = () => methodBody(doc, root, buildSentimentModel(marketInterpretation(root).inputs));
  const method = doc.getElementById('sentiment-method');
  const fresh = kindFold(doc, 'method', '지표별 정의와 판정 기준', method?.open ? methodNow() : methodNow);
  fresh.id = 'sentiment-method';
  if (method?.open) fresh.open = true;
  const next = doc.getElementById('sentiment-next');
  if (method) method.replaceWith(fresh); else if (next) next.insertAdjacentElement('beforebegin', fresh); else page.append(fresh);
  page.dataset.aioSentimentBoardRenderer = 'native';
  return model;
}

// Where today's F&G sits on CNN's five published bands (the same edges as fearGreedBand). A level, not a verdict — every
// band is the neutral ink tone and only the band holding today's value is darker.
function renderFearGreedGauge(doc, card) {
  const gauge = doc.getElementById('sentiment-gauge');
  if (!gauge) return;
  const value = card?.series?.at(-1)?.value;
  if (!Number.isFinite(value) || card.value === '—') { gauge.hidden = true; gauge.replaceChildren(); return; }
  const { extremeFearBelow, fearBelow, greedAbove, extremeGreedAbove } = RULES.fearGreed;
  const edges = [0, extremeFearBelow, fearBelow, greedAbove + 1, extremeGreedAbove + 1, 100];
  const labels = ['극단 공포', '공포', '중립', '탐욕', '극단 탐욕'];
  const shown = Math.round(value);
  // The highlighted band is the one fearGreedBand gives the same raw value, so the bar and the row's chip always agree.
  const bandLabel = publishedFearGreedBand(value).label;
  const bar = gaugeBar(doc, { label: '공포·탐욕 지수', min: 0, max: 100, value: Math.max(0, Math.min(100, value)), digits: 0, unit: '', caption: false,
    bands: labels.map((name, index) => ({ from: edges[index], to: edges[index + 1], tone: 'neutral', name, active: name === bandLabel })) });
  bar.querySelector('svg')?.setAttribute('aria-label', `공포·탐욕 지수 ${shown} — ${bandLabel} 구간 (${card.basis})`);
  gauge.removeAttribute('role');
  gauge.replaceChildren(bar);
  gauge.hidden = false;
}

// One date range for charts compared side by side: the earliest start to the latest end.
export function sharedRange(seriesList) {
  const dates = seriesList.flatMap((series) => series.length ? [series[0].date, series[series.length - 1].date] : []).sort();
  return dates.length ? [dates[0], dates[dates.length - 1]] : null;
}
