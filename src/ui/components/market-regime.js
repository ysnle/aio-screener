// 시장 상태 = six-axis regime board (owner decision 2026-10-02: the 0-100 score and the
// swing/day toggle are retired from user surfaces). The home card shows the same board compactly.
import { renderHomeGuide } from './market-guide.js';
import { coalescedRepaint } from '../behaviors/coalesced-repaint.js';
import { fxLevelText } from '../../domain/macro/rates-fx.js';
import { FX_QUOTE_SYMBOL, fxLiveParts } from '../../domain/macro/fx-live-line.js';
import { krIndexUnusualClause } from '../../domain/market/korea/kr-index-record.js';
import { renderStressOutcomes } from './stress-outcomes.js';
import { principleLink } from './principle-link.js';
import { AXIS_REASON_LABEL, alignInput, buildCloseSeries, isUsable, priceChecks, sessionPointBack } from '../../domain/briefing/market-read.js';
import { hyObservation } from '../../domain/market/credit/credit-read.js';
import { koreaIndexParts, requestRegimeMacroHistory } from './home-regime.js';
import { koreaSessionHead } from '../../domain/market/korea/korea-session-link.js';
import { quoteIsNow } from '../../domain/market/session/quote-now.js';
import { verdictTallyName } from '../../domain/content/display-names.js';
import { faceCreditTerms, HY_SPREAD_FACE } from '../../domain/content/face-terms.js';
import { distanceFace } from '../../domain/market/regime/distance-face.js';
import { previousRegime } from '../../domain/briefing/daily-diff.js';
import { consumeResearchHandoff } from '../navigation/research-handoff.js';
import { marketInterpretation } from '../../data/selectors/interpretation.js';
import { renderNextSteps, openRouteSection } from './page-flow.js';
import { createTrendChart } from './trend-chart.js';
import { refreshSharedArtifact } from '../../data/shared-artifacts.js';
import { buildRegimeAxisHistory, buildKoreaRegimeObservations } from '../../domain/market/regime/regime-scenarios.js';
import { nearViewport } from '../behaviors/near-viewport.js';
import { refreshScenarioArtifacts } from './scenario-nav.js';
import { el } from './dom.js';
import { stateChangeChip } from './regime-tones.js';
import { shortDate } from '../../domain/content/date-labels.js';
import { signedText, changeText } from '../../domain/shared/number.js';
import { dataState, historyWaitText } from './data-state.js';
import { faceValueNodes, foldSummary, indicatorRow, kindFold, markFold, rawTable, rowMarks, setFoldBody } from './indicator-face.js';

// P1505 (owner 2026-10-06: no source text on the face of the screen) · the per-axis provider lines left the opened
// rows; the page's 데이터 출처 fold (page-sources.js PAGE_SOURCES.signal) names every series.
function chartPanel(doc, charts, range) {
  if (!charts.length || !range) return null;
  const panel = el(doc, 'div', null, 'regime-axis-history');
  // v58.79 (layout over captions): the chart's axes carry the unit and dates; the caption stays for screen readers.
  const caption = el(doc, 'p', null, 'regime-chart-caption sr-only');
  const plot = el(doc, 'div', null, 'regime-axis-plot');
  const note = el(doc, 'p', null, 'regime-chart-note');
  let buttons = [];
  const show = selected => {
    caption.textContent = `${selected.title}, 세로축 ${selected.unit}, ${selected.series[0].date}~${selected.series.at(-1).date}`;
    plot.replaceChildren(createTrendChart(doc, { ...selected, label: `${selected.title} (${selected.unit})`, range }));
    plot.dataset.historySeries = selected.id;
    note.textContent = selected.note || '';
    note.hidden = !selected.note;
    for (const [button, item] of buttons) button.setAttribute('aria-pressed', item.id === selected.id ? 'true' : 'false');
  };
  if (charts.length > 1) {
    const selectors = el(doc, 'div', null, 'regime-chart-selectors');
    selectors.setAttribute('role', 'group'); selectors.setAttribute('aria-label', '같은 지표의 관측 차트 선택');
    buttons = charts.map(item => { const button = el(doc, 'button', item.title); button.type = 'button'; button.addEventListener('click', () => show(item)); selectors.append(button); return [button, item]; });
    panel.append(selectors);
  }
  panel.append(caption, plot, note);
  show(charts[0]);
  return panel;
}

// 개편 v2 (3b): the axis table's row labels, the academic line under each opened row (authors · year only) and
// the axis whose burden opens first. Static reference text; live values come from the regime rows.
// v58.80 (first-users bundle 7): the subtitle was the English axis name (Trend, Breadth, …); it now says what the axis watches.
const AXIS_WATCH = Object.freeze({ trend: 'S&P 500 가격 흐름', breadth: '오르는 종목의 넓이', volatility: '지수가 흔들리는 크기', credit: '회사채가 더 얹는 금리', rates: '국채 금리', commodities: '달러 지수와 국제 유가',
  sentiment: '공포와 낙관의 쏠림', leadership: 'AI·반도체 주도주' });
const AXIS_REFS = Object.freeze({
  sentiment: 'Baker·Wurgler 2006',
  leadership: 'Moskowitz·Grinblatt 1999',
  trend: 'Moskowitz·Ooi·Pedersen 2012, Faber 2007',
  breadth: 'Zweig 1986, 다우 이론의 확인 원칙',
  volatility: 'Whaley 2000',
  credit: 'Gilchrist·Zakrajšek 2012',
  rates: 'Campbell·Shiller 1988',
  commodities: 'Bruno·Shin 2015'
});
// The headline value(s) of each axis in the table — evidence labels from buildMarketRegime, matched by prefix.
const AXIS_FACE = Object.freeze({
  trend: ['S&P 500', '50일선 대비'], breadth: ['50일선 위', '200일선 위'], volatility: ['VIX', 'VIX / 3개월'],
  credit: ['하이일드'], rates: ['미 10년물'], commodities: ['달러 지수', 'WTI']
});
const TONE = { favorable: 'good', burden: 'warn', neutral: 'neutral', unknown: 'neutral' };
// The tally's segment order (heroSide); the reasons under the verdict follow it.
const TALLY_ORDER = Object.freeze(['favorable', 'neutral', 'burden', 'unknown']);

const DAY_PART = /^\d{1,2}\/\d{1,2}$/;
// The headline evidence of an axis (AXIS_FACE prefixes, else its first row).
function headline(row) {
  const parts = (AXIS_FACE[row.id] || []).map((prefix) => row.evidence.find(([label]) => label.startsWith(prefix))).filter(Boolean);
  return parts.length ? parts : row.evidence.slice(0, 1);
}
// The observation dates the headline values carry (buildMarketRegime appends ', M/D' when an axis mixes dates).
const headlineDays = (row) => headline(row).flatMap(([, value]) => String(value).split(/ · |, /).map((part) => part.trim()).filter((part) => DAY_PART.test(part)));

// `close` is the page's close date (M/D): a headline date equal to it is not repeated on the face; another one stays.
// Each headline is one { label, value } pair (the value with its unit and any date of its own); the face joins them with ', '.
function faceParts(row, close = '') {
  // parentheticals and record notes ('기록 243일 중 …') stay in the raw table.
  // v58.74 (text audit): a credit row judged 부담 at 340bp — below every level line — kept only the level on its face; the
  // 20-session widening that made it 부담 now stays beside it.
  // Parentheticals nest since round 8 (a window names its dates: "(5거래일(11/19 → 11/27) +16bp, …)"), so they are
  // removed by depth; a flat regex left "+16bp" on the face with its window name cut off.
  const unwrapped = (text) => {
    let out = ''; let depth = 0;
    for (const ch of String(text)) {
      if (ch === '(') depth += 1;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      else if (!depth) out += ch;
    }
    return out.replace(/\s+/g, ' ').trim();
  };
  const face = (value) => {
    const [head, ...rest] = unwrapped(value).split(/ · |, /);
    const widening = row.id === 'credit' && row.state === 'burden' ? String(value).match(/20거래일(?:\([^)]*\))? [+-]\d+bp/)?.[0] : null;
    return [head.trim(), ...(widening ? [widening] : []), ...rest.map((part) => part.trim()).filter((part) => DAY_PART.test(part) && part !== close)].join(', ');
  };
  // The face's unit is %p (bp stays in the raw table) through the one credit face formatter (face-terms.js faceCreditTerms,
  // the arithmetic of credit-units.js spreadFace), and the high-yield spread is named for what it is.
  return headline(row).map(([label, value]) => {
    const name = label.replace(/\s*\(.*\)$/, '');
    return { label: FACE_LABEL[name] || name, value: faceCreditTerms(face(value)) };
  });
}
const faceValue = (row, close = '') => (row.watch ? row.faceValue : faceParts(row, close).map(({ label, value }) => `${label} ${value}`).join(', '));

// The face value's unbreakable tokens are indicator-face.js faceValueNodes, the rule every indicator row shares.
export { faceValueNodes };

// Evidence labels whose face name is a plain one (the raw table keeps the evidence label).
const FACE_LABEL = Object.freeze({ '하이일드 스프레드': HY_SPREAD_FACE });

// A factor's distance to its next state in plain words (distance-face.js, shared with 시장 폭's flip line).
export { distanceFace };

// The five-session change of each axis's headline series, from the same completed closes the axis reads.
export function fiveDayChange(id, inputs, asOf) {
  const series = (field) => buildCloseSeries(inputs?.history || [], field, { through: asOf });
  const delta = (field, kind) => {
    const points = series(field);
    // Five sessions back on the exchange calendar, not five rows — a missing close (dxy 10/27) made
    // the '5일' change span six sessions (10/21→10/29).
    const last = points.at(-1), base = sessionPointBack(points, 5);
    if (!last || !base || !(base.value > 0 || kind !== 'pct')) return null;
    const value = kind === 'pct' ? (last.value / base.value - 1) * 100 : kind === 'bp' ? (last.value - base.value) * 100 : last.value - base.value;
    const unit = kind === 'pct' ? '%' : kind === 'bp' ? 'bp' : '%p';
    return signedText(value, kind === 'bp' ? 0 : 1, unit);
  };
  if (id === 'trend') return delta('spx', 'pct');
  if (id === 'breadth') return delta('breadth50', 'pt');
  if (id === 'volatility') return delta('vix', 'pct');
  if (id === 'rates') return delta('tnx', 'bp');
  if (id === 'commodities') return delta('dxy', 'pct');
  if (id === 'credit') {
    // The 5-session change of the one observation the credit axis reads (hyObservation), admitted on the same alignment.
    const obs = hyObservation({ macroHistory: inputs?.macroHistory || null, credit: inputs?.credit || null, through: asOf });
    return obs?.change5 != null && isUsable(alignInput(obs.asOf, asOf)) ? signedText(obs.change5, 0, 'bp') : null;
  }
  return null;
}

const alsoText = (d) => (d?.also || []).map((also) => `, 함께 필요: ${also.condition}`).join('');
const prevOf = (row, previous) => {
  const prev = [...(previous?.axes || []), ...(previous?.watchAxes || [])].find((axis) => axis.id === row.id);
  // A previous state rebuilt from partial inputs (prev.partial) is not shown as a flip.
  return prev && !prev.partial ? (prev.state === row.state ? `${prev.stateLabel}, 같음` : `${prev.stateLabel} → ${row.stateLabel}`) : '';
};

// an axis on the face is one cell, never folded. The 판정 사유 (fixed vocabulary, market-read.js AXIS_REASONS) is the first
// row of its raw table.
function axisFace(doc, row, close = '') {
  const d = row.flipDistance;
  // One cell per factor (DESIGN §4 지금 1): title, state, headline value and the distance to the next state; the condition
  // behind that distance is its hover and the raw table's (axisRaw), the three nearest prices the 가격 조건 block's.
  const card = indicatorRow(doc, { title: row.title, stateLabel: row.verdictLabel, tone: TONE[row.state] || 'neutral', value: faceValue(row, close),
    parts: row.watch ? null : faceParts(row, close),
    distance: distanceFace(d), distanceTitle: d ? `${d.label} — ${d.condition}${alsoText(d)} ${row.title} → ${d.towardLabel}` : String(row.flip || '') });
  card.dataset.axis = row.id;
  card.dataset.state = row.state;
  // An observation on another date than the page's close says so on the row (a staleness fact); a row whose headline is of
  // the close keeps its dates in the raw table, even when another of its rows is older.
  // A value that already ends with its own date (faceValue keeps a date other than the close) says it once, without the chip.
  const days = headlineDays(row);
  const stale = row.basisStatus === 'mixed' ? days.some((day) => day !== close) || !days.length : row.basisStatus !== 'aligned';
  const dated = !row.watch && days.some((day) => day !== close);
  if (row.basis && stale && !dated) rowMarks(doc, card).append(el(doc, 'span', row.basis, 'basis-chip is-off'));
  return card;
}

// One chip layout rule on the board: a row's head holds its title and state chip only; the dated marks (an off-close basis,
// the five-session change) sit on one line of their own under the value, so no chip drops under a long state label.
// (indicator-face.js rowMarks owns the line; indicatorRow takes the marks known when the row is drawn.)

// The raw table of one axis: every evidence row (the 판정 사유 first), the thresholds toward each other state, the full
// rule, the observation date and the five-session comparison (the 5거래일 전 and 5일 변화 columns of the old table).
function axisRaw(doc, row, { previous, inputs, asOf }) {
  const group = el(doc, 'section', null, 'ind-raw-group');
  group.dataset.rawAxis = row.id;
  group.append(el(doc, 'h3', `${row.title} · ${row.stateLabel}`, 'ind-raw-group__title'));
  const reason = row.evidence.filter(([label]) => label === AXIS_REASON_LABEL);
  const rows = [...reason, ...row.evidence.filter(([label]) => label !== AXIS_REASON_LABEL)];
  for (const item of row.flipDistances || []) rows.push([`${item.towardLabel}까지 ${item.text}`, `${item.condition}${alsoText(item)}`]);
  rows.push(['상태가 바뀌는 조건', row.flip], ['관측일', row.basis], ['5거래일 전 판정', prevOf(row, previous)], ['5일 변화', fiveDayChange(row.id, inputs, asOf) || row.change5 || '']);
  group.append(rawTable(doc, rows, `${row.title} 관측값`));
  return group;
}

// The method fold at the foot of the page (all views): each axis's academic line and the link to its principle in the
// research library; built when first opened.
function methodBody(doc, root, axes) {
  const nodes = [el(doc, 'p', '판정 기준은 관례와 연구에서 고른 검증 전 기준선입니다. 숫자는 모두 직전 미국장 종가 기준입니다.', 'ind-method__lead')];
  for (const row of axes) {
    const box = el(doc, 'section', null, 'ind-method');
    box.append(el(doc, 'h3', `${row.title}${AXIS_WATCH[row.id] ? ` — ${AXIS_WATCH[row.id]}` : ''}`, 'ind-method__title'));
    if (AXIS_REFS[row.id]) box.append(el(doc, 'p', `학술 근거, ${AXIS_REFS[row.id]}`, 'ind-method__text'));
    const link = principleLink(doc, root, row.id, row.title);
    if (link) box.append(link);
    nodes.push(box);
  }
  nodes.push(el(doc, 'h3', '주도 영역과 자금 흐름', 'ind-method__title'), el(doc, 'p', LEAD_METHOD, 'ind-method__text'), el(doc, 'p', FLOW_METHOD, 'ind-method__text'));
  return nodes;
}

// the one chart card of the indicators — an axis picker, then the axis's dated charts (its own series picker).
function paintHistory(doc, root, history, axes) {
  const host = doc.getElementById('regime-history-host');
  if (!host) return;
  const items = axes.filter((row) => (history.axes[row.id] || []).length);
  const card = doc.getElementById('regime-history');
  if (card) card.hidden = !items.length || !history.range;
  if (!items.length || !history.range) { host.replaceChildren(); return; }
  const picker = el(doc, 'div', null, 'regime-chart-selectors regime-history-axes');
  picker.setAttribute('role', 'group'); picker.setAttribute('aria-label', '차트로 볼 지표');
  const plot = el(doc, 'div', null, 'regime-history-plot');
  const buttons = [];
  const show = (id) => {
    plot.replaceChildren(chartPanel(doc, history.axes[id], history.range));
    plot.dataset.axis = id;
    for (const [button, row] of buttons) button.setAttribute('aria-pressed', row.id === id ? 'true' : 'false');
  };
  for (const row of items) {
    const button = el(doc, 'button', row.title);
    button.type = 'button';
    button.dataset.axis = row.id;
    button.addEventListener('click', () => { root.__aioOpenAxis = row.id; show(row.id); });
    buttons.push([button, row]);
    picker.append(button);
  }
  host.replaceChildren(picker, plot);
  show((items.find((row) => row.id === root.__aioOpenAxis) || items[0]).id);
}

function heroSide(doc, regime, previous) {
  const tally = doc.getElementById('regime-tally');
  if (tally) {
    const { favorable = 0, neutral = 0, burden = 0, unknown = 0 } = regime.counts || {};
    const names = (state) => (regime.axes || []).filter((row) => row.id !== 'korea' && row.state === state).map((row) => row.title).join(', ');
    const bar = el(doc, 'div', null, 'mk-tally__bar');
    bar.setAttribute('aria-hidden', 'true');
    const counts = { favorable, neutral, burden, unknown };
    for (const state of TALLY_ORDER) {
      for (let i = 0; i < counts[state]; i += 1) bar.append(el(doc, 'span', null, `mk-tally__seg is-${state}`));
    }
    const legend = el(doc, 'div', null, 'mk-tally__legend');
    // DESIGN §3: the tally names what it counts — the verdict's six factors, one name with 오늘's chip, not 매크로's list.
    legend.append(el(doc, 'span', verdictTallyName(favorable + neutral + burden + unknown, burden), 'mk-tally__name'), el(doc, 'span', `양호 ${favorable}${favorable ? `(${names('favorable').replaceAll(', ', '·')})` : ''}`, 'is-favorable'), el(doc, 'span', `중립 ${neutral}${unknown ? `, 확인 불가 ${unknown}` : ''}`, 'is-neutral'), el(doc, 'span', `부담 ${burden}${burden ? `(${names('burden').replaceAll(', ', '·')})` : ''}`, 'is-burden'));
    tally.replaceChildren(...(regime.available ? [bar, legend] : []));
  }
  // What changed since five sessions ago is a chip on each changed factor cell (markChanges); the hero keeps one short
  // label only when the verdict word itself changed (12/3 replay: a run-on "바뀐 지표 …" sentence above the cells).
  const prevNode = doc.getElementById('regime-previous');
  if (prevNode) {
    if (previous && !previous.partial && previous.overall !== regime.overall) {
      prevNode.textContent = `5거래일 전(${shortDate(previous.asOf)}) '${previous.overall}'에서 바뀜`;
      prevNode.hidden = false;
    } else prevNode.hidden = true;
  }
}

/** A "12/3 부담 → 지금 중립" chip on each factor cell whose state changed since the comparison session (regime-tones.js). */
function markChanges(doc, board, regime, previous) {
  if (!board || !previous) return;
  const then = shortDate(previous.asOf);
  for (const axis of previous.axes) {
    if (axis.id === 'korea' || axis.partial) continue;
    const now = regime.axes.find((row) => row.id === axis.id);
    const change = now ? stateChangeChip(axis.state, now.state, then) : null;
    const card = change ? board.querySelector(`[data-axis="${axis.id}"]`) : null;
    if (!card) continue;
    const chip = el(doc, 'span', change.text, `mk-change-chip is-${change.tone}`);
    chip.title = change.title;
    rowMarks(doc, card).append(chip);
  }
}

// The combinations' face names (the raw table keeps the rule's own names).
const COMBO_FACE = Object.freeze({ '주도 영역 이탈': '주도주 이탈', '매도 소진·회복 조건': '바닥 확인 신호' });
function comboAndWatch(doc, root, regime, interpretation) {
  const conflicts = doc.getElementById('regime-conflicts');
  if (conflicts) {
    // each combination's name is on the face ("주도 영역 이탈"); the numbers, counts and rule behind every one
    // sit in one raw-table fold under the list.
    const parts = (regime.conflicts || []).map((text) => String(text).split(' — '));
    conflicts.textContent = parts.length ? `지표끼리 엇갈리는 곳: ${parts.map(([head]) => COMBO_FACE[head] || head).join(', ')}` : '';
    conflicts.hidden = !parts.length;
    let raw = doc.getElementById('regime-conflicts-raw');
    if (!raw) { raw = kindFold(doc, 'raw-table', '엇갈리는 조합의 근거 수치'); raw.id = 'regime-conflicts-raw'; conflicts.insertAdjacentElement('afterend', raw); }
    const detailed = parts.filter((rest) => rest.length > 1);
    setFoldBody(raw, rawTable(doc, detailed.map(([head, ...rest]) => [head, rest.join(' — ')]), '엇갈리는 조합의 근거'));
    raw.hidden = !detailed.length;
  }
  watchList(doc, root, interpretation);
}

// 다음에 확인할 가격 조건: one ordered list from its owner (market-read.js priceChecks) — a rebound's rows first once the
// opening loads (`rebound`, market-story.js renderSignalOpening) — then the next release. The stance is on the face.
let openingRebound = null;
function watchList(doc, root, interpretation, rebound = null) {
  const watch = doc.getElementById('regime-watch');
  if (!watch) return;
  // The three nearest price conditions (a rebound's first); the rest of the list is the rebound block's ladder and the axis rows.
  const items = interpretation.marketRead?.statements ? priceChecks(interpretation.marketRead.statements, rebound?.checks?.texts || []).slice(0, 3) : [];
  const next = interpretation.crossroads?.nextEvent;
  const release = next?.name && next?.date ? `${next.when || shortDate(next.date)} ${next.name}` : '';
  const rows = items.map((title, index) => {
    const item = el(doc, 'li', null, 'mk-watch__item');
    const text = el(doc, 'span', null, 'mk-watch__text');
    text.append(el(doc, 'b', title));
    item.append(el(doc, 'span', String(index + 1), 'mk-watch__num'), text);
    return item;
  });
  // The week list with this release sits in the 시나리오와 전망 view, so the 지금 view carries its own line.
  if (release) {
    const li = el(doc, 'li', null, 'mk-watch__item is-release');
    const link = el(doc, 'button', `다음 발표 ${release} → 브리핑`, 'flow-next-link');
    link.type = 'button';
    link.addEventListener('click', () => openRouteSection(doc, root, 'briefing', 'briefing-checks'));
    li.append(link);
    rows.push(li);
  }
  watch.replaceChildren(...rows);
  watch.closest?.('section')?.toggleAttribute?.('hidden', !rows.length);
}

// Perf: `store` (optional) lets the scenario outlook read the native screener rows in place instead of the
// legacy bridge, which deep-clones the row set on every call; fixtures that omit it keep the bridge read.
// 개편 v2 (3b): ① hero (verdict · tally bar · previous verdict) → ② six-axis table whose rows open single-file
// into ③ 원리 / 지금 읽기 / 한계 cards with the chart and evidence → ④ evidence line; then 이 조합이 뜻하는 것 ·
// 다음에 확인할 것, and the radar and the Korea board as lower cards.
// The pair's 2×2 map — four named cells, the axis words on the edges, one dot for the latest closes.
const SVG_NS = 'http://www.w3.org/2000/svg';
function crossMap(doc, row) {
  const { x, y, xAxis, yAxis, cells } = row.map;
  const W = 248, H = 158, L = 4, T = 20, R = 244, B = 138;
  const svg = doc.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('class', 'mk-cross__map');
  svg.setAttribute('role', 'img');
  // A pair whose sentence names its cell (cross-readings.js `cell`) lights that one, or none when the sentence reads neither.
  const at = 'cell' in row.map ? (row.map.cell == null ? null : cells[row.map.cell]) : cells[(y >= 0.5 ? 2 : 0) + (x >= 0.5 ? 1 : 0)];
  svg.setAttribute('aria-label', at ? `${row.title}: 지금은 '${at}' 칸` : `${row.title}: 지금은 어느 칸에도 기울지 않음`);
  const node = (tag, attrs, text) => { const n = doc.createElementNS(SVG_NS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v); if (text != null) n.textContent = text; svg.append(n); return n; };
  const mx = (L + R) / 2, my = (T + B) / 2;
  cells.forEach((label, i) => {
    const cx = i % 2 ? mx : L, cy = i >= 2 ? T : my;
    node('rect', { x: cx, y: cy, width: mx - L, height: my - T, class: `mk-cross__cell${label === at ? ' is-now' : ''}` });
    const right = i % 2 === 1, top = i >= 2;
    node('text', { x: right ? R - 6 : L + 6, y: top ? T + 15 : B - 7, 'text-anchor': right ? 'end' : 'start', class: 'mk-cross__cell-label' }, label);
  });
  // The vertical axis names only its top end; the arrow says the bottom is the opposite.
  node('text', { x: L, y: T - 6, class: 'mk-cross__axis is-y' }, `↑ ${yAxis[1]}`);
  node('text', { x: R, y: H - 4, 'text-anchor': 'end', class: 'mk-cross__axis' }, `${xAxis[1]} →`);
  node('text', { x: L, y: H - 4, class: 'mk-cross__axis' }, `← ${xAxis[0]}`);
  // The cell names sit in the outer band of each cell; the dot keeps out of it (it stays in
  // its own cell — only the outer 22 units are cut), so '성장 걱정' is not printed under the marker on a phone.
  const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
  node('circle', { cx: clamp(L + x * (R - L), L + 8, R - 8), cy: clamp(B - y * (B - T), T + 22, B - 22), r: 6, class: 'mk-cross__dot' });
  return svg;
}

// A block of another view of this page loads its chunk when that view is shown, not with the default 지금 view (boot
// budget: the stories and the 한국 policy card loaded on every visit to 시장 상태 and were never seen there). `fn`
// runs now when the page shows one of `views` (or has no views), else once the reader opens one; per `key` the latest
// render's `fn` is the one kept, so a repaint while waiting does not queue a second paint.
export const VIEWS_OF = Object.freeze({ story: Object.freeze(['story', 'all']), korea: Object.freeze(['korea', 'all']) });
export function whenView(doc, page, views, key, fn) {
  const view = page?.dataset?.view;
  if (!view || views.includes(view)) { page?.__aioWhenView?.delete(key); fn(); return; }
  const waiting = page.__aioWhenView ||= new Map();
  if (!waiting.size) doc.addEventListener?.('aio:pageViewChanged', function shown(event) {
    if (event?.detail?.page !== page.id) return;
    for (const [name, entry] of [...waiting]) if (entry.views.includes(event.detail.view)) { waiting.delete(name); entry.fn(); }
    if (!waiting.size) doc.removeEventListener?.('aio:pageViewChanged', shown);
  });
  waiting.set(key, { views, fn });
}

const FACE_PAIRS = Object.freeze(['trend-breadth', 'rates-credit']);
function paintCrossReadings(doc, root, inputs) {
  Promise.all([import('../../domain/market/regime/cross-readings.js'), import('../../data/shared-artifacts.js'), import('../../data/artifact-registry.js')]).then(([{ crossReadings }, { refreshSharedArtifact }, { MARKET_DAY }]) => {
    const paint = () => {
      const host = doc.getElementById('regime-cross-list');
      const section = doc.getElementById('regime-cross');
      if (!host || !section) return;
      // The won quote the 한국 view's 원/달러 card prints: a KOSPI session past the won's last close is read with it.
      const all = crossReadings({ history: inputs?.history || root._aioHistory || [], macroHistory: root._aioMacroHistory || null, day: root[MARKET_DAY.key] || null,
        wonQuote: root?._liveData?.[FX_QUOTE_SYMBOL.usdkrw] || null });
      // 지금 shows the breadth·credit pair (DESIGN §4); 한국 증시와 원화 is the 한국 view's, the others are this block's raw fold.
      const face = all.filter((row) => FACE_PAIRS.includes(row.id));
      const korea = all.find((row) => row.id === 'korea-won');
      const rest = all.filter((row) => !face.includes(row) && row !== korea);
      section.hidden = !face.length;
      const item = (row) => {
        const item = el(doc, 'div', null, 'mk-cross__item');
        item.dataset.pair = row.id;
        const title = el(doc, 'h3', row.title, 'mk-cross__title');
        if (row.asOf) title.append(el(doc, 'span', ` ${row.asOfLabel || `${shortDate(row.asOf)} 기준`}`, 'mk-cross__asof'));
        item.append(title);
        if (row.map) item.append(crossMap(doc, row));
        item.append(el(doc, 'p', row.face || row.text, 'mk-cross__text'));
        // Record ranks behind the row (depth-readouts `more`), folded: reference numbers, not part of any verdict.
        if (row.more?.length) {
          const fold = markFold(el(doc, 'details', null, 'regime-read-more'), 'raw-table');
          fold.append(foldSummary(doc, 'raw-table', `1년 기록에서의 위치 ${row.more.length}개`),...row.more.map((entry) => el(doc, 'p', `${entry.label}: ${entry.text}`, 'mk-cross__text')));
          item.append(fold);
        }
        return item;
      };
      const wasOpen = !!host.querySelector(':scope > details')?.open;
      // The face pairs' figures and the other pairs (변동성과 투자 심리, the depth readouts) are this block's raw table.
      const raws = [...face, ...rest];
      const fold = raws.length ? kindFold(doc, 'raw-table', '관측값과 함께 볼 조합', rawTable(doc, raws.flatMap((row) => [[row.title, row.text], ...(face.includes(row) ? [] : row.more || []).map((entry) => [entry.label, entry.text])]), '같이 볼 지표')) : null;
      if (fold) fold.open = wasOpen;
      const link = el(doc, 'button', '시장 폭 →', 'flow-next-link');
      link.type = 'button';
      link.dataset.action = 'showPage';
      link.dataset.arg = 'breadth';
      host.replaceChildren(...face.map(item), link, ...(fold ? [fold] : []));
      const krHost = doc.getElementById('regime-kr-cross');
      if (krHost) { krHost.replaceChildren(...(korea ? [item(korea)] : [])); krHost.hidden = !korea; }
    };
    paint();
    if (!root[MARKET_DAY.key]) refreshSharedArtifact(root, MARKET_DAY).then(({ changed }) => { if (changed) paint(); }).catch(() => {});
  }).catch(() => {});
}

export function renderRegimePage({ documentRef: doc, root, store = null }) {
  const page = doc?.getElementById('page-signal');
  if (!page) return null;
  // Regime, structure flows and outlook come from the shared interpretation (one build per data change).
  const interpretation = marketInterpretation(root, { store });
  const { inputs, regime } = interpretation;
  requestRegimeMacroHistory(root, doc, 'page-signal', coalescedRepaint(page, 'regime-page', () => renderRegimePage({ documentRef: doc, root, store }))); // one repaint per arrival, not per render
  const history = buildRegimeAxisHistory(inputs, { regime, macroHistory: root._aioMacroHistory || null });
  const previous = previousRegime({ ...inputs, macroHistory: inputs?.macroHistory || root._aioMacroHistory || null }, regime);
  const set = (id, text) => { const node = doc.getElementById(id); if (node) node.textContent = text; return node; };
  // The close date is the top bar's; the subtitle speaks only while the closes are not there yet.
  const basis = set('regime-basis', regime.available ? '' : historyWaitText(root));
  if (basis) basis.hidden = !!regime.available;
  // F01: before the closes load, a verdict the static shell painted from today-verdict.json stays (not '판정 대기').
  const overall = regime.available || !doc.getElementById('home-hero-total')?.dataset?.firstPaint ? set('regime-overall', regime.available ? regime.overall : '판정 대기') : doc.getElementById('regime-overall');
  if (overall) { overall.dataset.overall = regime.overall || ''; overall.setAttribute('aria-label', `미국 시장 판정: ${regime.available ? regime.overall : '판정 대기'}`); } // v57.77 (a11y 2.4.6)
  // The tally bar's legend carries the counts; this line stays for a held verdict (its reason) only.
  set('regime-counts', regime.available ? regime.holdReason || '' : '');
  const breadthRow = (regime.axes || []).find((row) => row.id === 'breadth');
  // The leadership break is told by its own line (regime-leaders) below the headline.
  set('regime-shape', !regime.leadershipBreak && breadthRow?.narrow ? '좁은 장세, 소수 종목이 지수를 받침' : '');
  // the hero's assembled sentence (heroLine / marketRead headline) and its 판정 근거 fold left the screen — the
  // AI reading under the hero reads the verdict. The counter line under the rows left too: every axis it could name is a
  // row right above it.
  paintLeadershipLine(doc, 'regime-leaders', regime.available ? regime.leadershipVerdict : null, interpretation.flow, { flowOnFace: true });
  // The base rate block (market-lean: today's VIX band against every day, the month-ahead tilt in its raw fold).
  (sessionLean ||= import('./session-lean.js')).then((mod) => {
    const base = doc.getElementById('regime-base');
    const model = mod.paintMarketLean(doc, root, regime.available ? regime : null, doc.getElementById('regime-base-title'), () => renderRegimePage({ documentRef: doc, root, store }));
    if (base) base.hidden = !model?.us?.available;
  }).catch(() => { sessionLean = null; });
  heroSide(doc, regime, previous);
  if (regime.available) import('./market-story.js').then(({ renderMarketStory, renderSignalOpening }) => { renderSignalOpening({ documentRef: doc, root, interpretation, onWatch: (rebound) => {
    watchList(doc, root, interpretation, rebound);
    // The guide takes the same stance once the opening is read (repainted only when it changed).
    if (rebound?.stance?.text !== openingRebound?.stance?.text) { openingRebound = rebound; const box = doc.getElementById('home-guide'); if (box?.previousElementSibling) renderHomeGuide({ documentRef: doc, root, store, anchor: box.previousElementSibling, rebound }); }
  } }); renderMarketStory({ documentRef: doc, root, interpretation }); })
    // 시장이 말하는 이야기 — the relayed stories tied to the scenario they would feed, under the story (the story view's).
    .then(() => whenView(doc, page, VIEWS_OF.story, 'narratives', () => import('./market-narratives.js')
      .then(({ renderMarketNarratives }) => renderMarketNarratives({ documentRef: doc, root, interpretation: marketInterpretation(root, { store }) })).catch(() => {})))
    .catch(() => {});
  comboAndWatch(doc, root, regime, interpretation);
  // The four-choice cost card (regime-choices.js) is deleted — it repeated 거시's lead-scenario 대응별 득실 word for
  // word, and its next release disagreed with the one above.
  const board = doc.getElementById('regime-board');
  const boardKr = doc.getElementById('regime-board-kr');
  if (board) {
    board.classList.add('regime-quality-board');
    const usAxes = regime.axes.filter((row) => row.id !== 'korea');
    const close = regime.asOf ? shortDate(regime.asOf) : '';
    // The six axes the tally counts are the verdict's reasons, under its heading in the tally's order (양호, 중립, 부담,
    // 확인 불가); the Korea FX card is drawn apart.
    board.replaceChildren(...TALLY_ORDER.flatMap((state) => usAxes.filter((row) => (TALLY_ORDER.includes(row.state) ? row.state : 'unknown') === state)).map((row) => axisFace(doc, row, close)));
    markChanges(doc, board, regime, previous);
    // 심리 and AI·반도체 집중 (regime.watchAxes, not in the tally) are the reference block of the 참고 지표 card below.
    const watchBoard = doc.getElementById('regime-board-watch');
    const watchAxes = (regime.watchAxes || []).filter((row) => row.observed !== false);
    if (watchBoard) {
      watchBoard.classList.add('regime-quality-board');
      // What these rows are not (the verdict's count) is the hover, not a face clause.
      const watchHead = watchAxes.length ? el(doc, 'h3', `참고 지표 ${watchAxes.length}개`, 'regime-watch-head') : null;
      if (watchHead) watchHead.title = '판정 요인 6개에는 넣지 않고 함께 보는 지표입니다.';
      watchBoard.replaceChildren(...[watchHead].filter(Boolean), ...watchAxes.map((row) => axisFace(doc, row, close)));
      watchBoard.hidden = !watchAxes.length;
    }
    // one raw-table fold in that card holds every axis's observations (it keeps its open state across repaints).
    const shown = [...usAxes, ...watchAxes];
    let raw = doc.getElementById('regime-raw');
    if (!raw) { raw = kindFold(doc, 'raw-table', '지표별 관측값 전체'); raw.id = 'regime-raw'; (watchBoard || board).insertAdjacentElement('afterend', raw); }
    const groups = shown.map((row) => axisRaw(doc, row, { previous, inputs, asOf: regime.asOf }));
    setFoldBody(raw, groups);
    raw.hidden = !regime.available;
    const trendRaw = groups.find((group) => group.dataset.rawAxis === 'trend');
    // v59.70 (X bookmarks #1): Nasdaq 7% corrections since 1986 and how many became bear markets — context, not an input;
    // fetched when the raw table opens (boot budget).
    if (trendRaw) {
      const slot = el(doc, 'div', null, 'mk-correction-slot');
      trendRaw.append(slot);
      const fill = () => (correctionBaseRate ||= import('./correction-base-rate.js')).then(({ renderCorrectionBaseRate }) => renderCorrectionBaseRate({ documentRef: doc, root, host: slot, onLoad: () => renderRegimePage({ documentRef: doc, root, store }) })).catch(() => { correctionBaseRate = null; });
      if (raw.open) fill();
      else if (!raw.__aioCorrectionWait) { raw.__aioCorrectionWait = true; raw.addEventListener('toggle', () => { if (raw.open) renderRegimePage({ documentRef: doc, root, store }); }); }
      // The distribution-day strip and the follow-through reading (a lazy chunk) are trend evidence.
      // The story's rebound (memoised opening, market-story.js) so the follow-through strip can say which index each reads.
      if (regime.available) Promise.all([import('./distribution-strip.js'), import('./market-story.js')]).then(([{ distributionStrip, rallyAttemptStrip }, { readMarketOpening }]) => {
        const opening = readMarketOpening(root, interpretation);
        const rally = rallyAttemptStrip(doc, inputs?.history || root._aioHistory, regime.asOf, { rebound: opening?.available ? opening.rebound || null : null });
        const strip = distributionStrip(doc, inputs?.history || root._aioHistory, regime.asOf);
        for (const part of [strip, rally].filter(Boolean)) slot.insertAdjacentElement('beforebegin', part);
      }).catch(() => {});
    }
    // Past outcomes after days with a similar VIX — a raw-table fold of its own after the indicators' table.
    renderStressOutcomes({ documentRef: doc, root, host: doc.getElementById('regime-base') || board.parentElement });
    paintHistory(doc, root, history, shown);
    // The method fold lists the indicators shown on this render; each render puts a new fold in its place (it used to
    // keep the indicators of its first paint, before data.json landed). An open one is built open with its body, a closed
    // one fills on open — refilling the old fold raced its own pending toggle fill and printed the body twice.
    const method = doc.getElementById('regime-method');
    const fresh = kindFold(doc, 'method', '지표별 학술 근거', method?.open ? methodBody(doc, root, shown) : () => methodBody(doc, root, shown));
    fresh.id = 'regime-method';
    if (method?.open) fresh.open = true;
    const next = doc.getElementById('regime-next');
    if (method) method.replaceWith(fresh); else if (next) next.insertAdjacentElement('beforebegin', fresh); else page.append(fresh);
    // v59.66 (phase 4): the indicators read in pairs — breadth against the trend, sentiment against volatility and
    // positioning, rates against credit, Korea against the won (a lazy chunk; market-day.json loads on first use).
    if (regime.available) paintCrossReadings(doc, root, inputs);
    const radarHost = doc.getElementById('regime-radar-host');
    if (regime.available && radarHost) nearViewport(radarHost, () => {
      import('./regime-radar.js').then(({ renderRegimeRadar }) => {
        renderRegimeRadar({ documentRef: doc, root, inputs, anchor: radarHost, verdicts: regime.axes });
      }, () => {
        // A failed module fetch can stay cached for the life of the document.
        radarHost.replaceChildren(dataState(doc, { state: 'error', text: '시장 레이더를 불러오지 못했습니다. 다시 시도하면 화면을 새로고칩니다.', onRetry: () => root.location.reload() }));
      });
    });
    if (boardKr) {
      boardKr.classList.add('regime-quality-board', 'regime-quality-korea');
      const korea = buildKoreaRegimeObservations(inputs, { through: regime.asOf || null });
      const cards = korea.cards.map(item => {
        const section = el(doc, 'section', null, 'regime-axis'); section.dataset.axis = item.id; section.dataset.market = 'KR';
        // Card = name, value with the day's change, the date as M/D, one clause for what is unusual, the chart (12/3 replay:
        // scope captions, ISO dates, units and a paragraph per card read as three more sentences).
        const fx = item.id === 'usdkrw';
        const level = fx ? fxLevelText(item.id, item.last) : item.last.toLocaleString('en-US', { maximumFractionDigits: 2 });
        const record = item.record?.date === item.asOf ? item.record : null;
        const day = !fx && Number.isFinite(record?.d1) ? ` ${changeText(record.d1)}` : '';
        // 원/달러 leads with its latest quote (its moment), the dated close second.
        // "지금" only for a quote that is now (quote-now.js: fresh, not a weekend print); else the card is the dated close.
        const quoted = fx ? fxLiveParts('usdkrw', root?._liveData?.[FX_QUOTE_SYMBOL.usdkrw], item.series.at(-1)?.date || null) : null;
        const live = quoted && quoteIsNow(quoted.observedMs) ? quoted : null;
        const value = el(doc, 'p', null, 'regime-korea-value');
        value.append(doc.createTextNode(live ? `지금 ${live.level}` : `${level}${day}`));
        const date = el(doc, 'p', live ? `${live.when} 관측 · ${shortDate(item.asOf)} 종가 ${level}` : `${shortDate(item.asOf)} ${fx ? '종가' : '마감'}${item.stale ? ', 지연' : ''}`, 'regime-chart-caption');
        const clause = fx ? (item.change == null ? '' : `20거래일 ${changeText(item.change)}`) : krIndexUnusualClause(record);
        section.append(el(doc, 'h3', item.title, 'regime-axis-title'), value, date, ...(clause ? [el(doc, 'p', clause, 'regime-read')] : []));
        // The y-axis is the chart's own (trend-chart.js axisDomain: round ticks around the data). A padded domain passed
        // from here printed its edge as a tick (9,468 above a 9,114.55 closing high).
        if (item.series.length > 1) {
          const chart = chartPanel(doc, [{ id: item.id, title: item.title, unit: item.unit, series: item.series, format: value => value.toLocaleString('en-US', { maximumFractionDigits: 0 }) }], [item.series[0].date, item.series.at(-1).date]); if (chart) section.append(chart); }
        // The card's 'observe' line ("…다음 한국 종가에서 확인합니다") is a what-to-watch note the AI scenario facts read; on the
        // face it repeated under both index cards (12/3 replay), so it stays off the face (DESIGN §1.10, no how-to prose).
        // Keep the existing yen/carry reference available while separating
        // Korea's equity sessions from the US-aligned FX regime.
        if (item.id === 'usdkrw') {
          // The latest quote leads the card with its moment and the dated close follows it (fx-live-line.js fxLiveParts).
          const reference = regime.axes.find(axis => axis.id === 'korea');
          if (reference?.evidence?.length) section.append(kindFold(doc, 'raw-table', '원·엔 연결 관측값', rawTable(doc,
            [['관측일', `미국 종가 기준에 맞춘 환율 참고, ${reference.basis || '관측일 미확인'}`], ...reference.evidence, ['상태가 바뀌는 조건', reference.flip]], '원·엔 연결 관측값')));
        }
        return section;
      });
      boardKr.replaceChildren(...cards);
      // The 한국 기준금리·물가·수출 facts from the retired 매크로 fold join the board as one card. The board sits in
      // a closed fold below the first screen, so the card's module loads after paint (boot budget); a newer render wins.
      const krRender = boardKr.__aioKrRender = (boardKr.__aioKrRender || 0) + 1;
      // v59.70 (post-boot budget): and only once the 한국 view is shown (it was a closed fold until the views replaced it).
      if (cards.length) whenView(doc, page, VIEWS_OF.korea, 'kr-policy', () => import('../../domain/market/korea/korea-policy.js').then(({ koreaPolicyCard }) => {
        const policy = koreaPolicyCard(root.DATA_SNAPSHOT);
        if (!policy || boardKr.__aioKrRender !== krRender) return;
        // A full-width row of three cells (기준금리, 물가, 수출) under the index cards, not a lone card in a three-column row.
        const section = el(doc, 'section', null, 'regime-axis regime-kr-policy'); section.dataset.axis = 'kr-policy'; section.dataset.market = 'KR';
        const row = el(doc, 'div', null, 'regime-kr-policy__cells');
        for (const cell of policy.cells) {
          const box = el(doc, 'div', null, 'regime-kr-policy__cell'); box.dataset.cell = cell.id;
          box.append(el(doc, 'span', cell.label, 'regime-kr-policy__label'), el(doc, 'b', cell.value, 'regime-kr-policy__value'), ...(cell.note ? [el(doc, 'span', cell.note, 'regime-kr-policy__note')] : []));
          row.append(box);
        }
        section.append(el(doc, 'h3', policy.title, 'regime-axis-title'), row);
        boardKr.append(section);
      }).catch(() => {}));
      boardKr.hidden = !cards.length;
      // 미국에서 한국으로: the session bridge (the clock, the KOSPI line and its link checks); during the Korean regular session
      // its live line leads the view (DESIGN §1.5, read off the session owner's clock).
      const krLink = doc.getElementById('regime-kr-link');
      if (krLink) (sessionLean ||= import('./session-lean.js')).then((mod) => {
        // The bridge box is made here (paintSessionBridge reuses a box with its id), so the id has one visible creator.
        let box = doc.getElementById('regime-kr-bridge');
        if (!box) { box = el(doc, 'div', null, 'session-bridge'); box.id = 'regime-kr-bridge'; krLink.append(box); }
        const bridge = mod.paintSessionBridge(doc, root, store, krLink, () => renderRegimePage({ documentRef: doc, root, store }), { id: box.id });
        const head = doc.querySelector('#regime-kr-fold > .mk-lower__head');
        // In the regular session the live KOSPI line (korea-participation.js #regime-kr-live) sits right under the head and
        // the bridge follows it, so the view reads the live figure first and the clock after.
        if (box && head) { if (bridge?.clock?.kr?.phase === 'regular') (doc.getElementById('regime-kr-live') || head).after(box); else if (box.parentElement !== krLink) krLink.append(box); }
      }).catch(() => { sessionLean = null; });
      const krSection = boardKr.closest?.('section.mk-korea');
      if (krSection) krSection.hidden = !cards.length; // the 한국 시장 card goes with its board
      // The folded card's one line carries the latest KRX close (same record as the 오늘 line).
      const krSummary = doc.getElementById('regime-kr-summary');
      if (krSummary) {
        const parts = koreaIndexParts(root._aioHistory || []);
        // DESIGN §4 한국: the view leads with the latest close in words — the run and a round level crossed (korea-session-link.js
        // koreaSessionHead, dated by itself), else the session in plain words; the index values are the cards below.
        const run = koreaSessionHead(root._aioHistory || []);
        krSummary.textContent = run && run.date === parts.kospi?.date ? run.said.text : parts.kospi ? `${shortDate(parts.kospi.date)} 마감, ${parts.kospi.text}` : '';
        krSummary.title = '한국 정규장 확정 종가, 미국 6개 지표의 양호·중립·부담 합계에는 넣지 않는 참고입니다';
      }
    }
  }
  root.__aioScenarioOutlook = interpretation.outlook;
  // The forward scenarios and today's guide moved here from 오늘's last fold — the same two
  // renderers; an open section of the 시나리오와 전망 view (no fold), built when that view is shown.
  const depthAnchor = doc.getElementById('regime-depth-anchor');
  if (depthAnchor) {
    const paintDepth = () => {
      // DESIGN §4 시나리오: the lead and its deciding release, the conditional guide, then the top scenarios.
      let lead = doc.getElementById('xr-lead-host');
      if (!lead) { lead = el(doc, 'div', null, 'xr-lead-host'); lead.id = 'xr-lead-host'; depthAnchor.insertAdjacentElement('afterend', lead); }
      let host = depthAnchor.parentElement.querySelector(':scope > #macro-crossroads');
      if (!host) { host = el(doc, 'div', null, 'xr-section'); host.id = 'macro-crossroads'; depthAnchor.parentElement.append(host); }
      // The head's second sentence: the lead held against the Korean market (market-story.js scenarioLeadBridge, a lazy
      // chunk). The market-structure link is 시장 폭's own head now, not a line under this one.
      const leadAside = () => {
        const line = el(doc, 'p', null, 'xr-lead xr-lead--bridge');
        line.hidden = true;
        // 한국 owns the dollar-against-Korea sentence; this head says its own clause and links there (bridges.js owner).
        import('./market-story.js').then(({ scenarioLeadBridge, bridgeLinkButton }) => {
          const row = scenarioLeadBridge(root, interpretation);
          const go = row ? bridgeLinkButton(doc, row.link) : null;
          line.replaceChildren(doc.createTextNode(row?.said || ''), ...(go ? [doc.createTextNode(' '), go] : []));
          line.hidden = !row?.said;
        }).catch(() => {});
        return line;
      };
      // The scenario map (with its decision frames and the AI funding chain) is the story view's own chunk: the default
      // view never draws it, so it is not downloaded until this view is shown.
      import('./macro-crossroads.js').then(({ renderMacroCrossroads }) => {
        renderMacroCrossroads({ documentRef: doc, root, regime, host, leadHost: lead, leadAside });
        renderHomeGuide({ documentRef: doc, root, store, anchor: lead, rebound: openingRebound });
      }).catch(() => {});
    };
    const showsDepth = (view) => view === 'story' || view === 'all';
    const depthFold = depthAnchor.closest?.('#regime-depth-fold');
    if (depthFold) {
      if (!depthFold.__aioPaintDepth) doc.addEventListener('aio:pageViewChanged', (event) => {
        if (event.detail?.page === page.id && showsDepth(event.detail.view) && page.classList.contains('active')) depthFold.__aioPaintDepth();
      });
      depthFold.__aioPaintDepth = paintDepth;
    }
    if (showsDepth(page.dataset.view)) paintDepth();
    // The story view defers its DOM, not its data. The scenario artifacts load on every view (the AI context and
    // the lead's tie-keeping read scenario-state.json); an arrival repaints the depth only while it is on screen.
    else refreshScenarioArtifacts(root, () => { if (showsDepth(page.dataset.view) && page.classList.contains('active')) paintDepth(); });
  }
  // The next-steps host is retired (renderNextSteps empties and hides it), so no link list is computed for it.
  renderNextSteps(doc, doc.getElementById('regime-next'));
  // A link that asked for a section of this page (the briefing's Korea sentence -> 한국 시장) shows it once.
  const handoff = consumeResearchHandoff({ root, routeId: 'signal' });
  const anchorId = handoff?.context?.anchor ? String(handoff.context.anchor) : '';
  if (/^[a-z0-9-]+$/i.test(anchorId)) {
    const section = doc.getElementById(anchorId);
    // A link into a fold (a raw table) opens it first; the sections themselves are open.
    const fold = section?.closest?.('details') || section?.querySelector?.(':scope > details');
    if (section) root._aioShowViewOf?.(section);
    if (fold) fold.open = true;
    const heading = fold ? fold.closest('section') || fold : section?.previousElementSibling?.tagName === 'H2' ? section.previousElementSibling : section;
    heading?.scrollIntoView?.({ block: 'start' });
  }
  page.dataset.aioRegimeRenderer = 'native';
  return regime;
}

// The AI·semiconductor leaders' own verdict, shown under the six-axis verdict on 오늘 and
// 시장 상태 (domain/market/regime/leadership-verdict.js). It names the leaders' state; the six-axis count is unchanged.
// The money-flow part (domain/market/regime/market-flow.js) follows it: where the session's money went across sectors and
// sub-themes, with the 10-year yield and fear on the same session.
// v59.51 (two layers, owner 2026-10-31): the face is one line of state words — "주도주(AI·반도체) 이탈, 급락일" (and on 시장
// 상태 "돈의 방향 방어 업종 강세"); the readings, the evidence numbers, the method, the sector and theme splits open under it.
function headChip(doc, label, state, burden = false) {
  const chip = el(doc, 'span', state, 'leaders-line__state');
  if (burden) chip.classList.add('is-burden');
  const head = el(doc, 'span', null, 'leaders-line__head');
  head.append(el(doc, 'span', label, 'leaders-line__label'), chip);
  return head;
}
// the two judgement methods, shown in the page's method fold (and as each part's hover).
const LEAD_METHOD = '주도 영역 판정 방법: 반도체 ETF(SOXX)의 추세와 하루 변화, 나스닥 100의 하루 변화, 미국 종목의 최근 종가 신저가 수로 냅니다. 미국 6개 지표의 양호·중립·부담 합계에는 넣지 않습니다.';
const FLOW_METHOD = '자금 흐름 판정 방법: 미국 섹터 ETF의 하루 등락과 같은 날 10년물 금리 변화, 공포·탐욕 지수를 봅니다. 성장(기술·통신·반도체)과 방어(필수소비재·유틸리티·헬스케어) 업종의 평균 차이가 3%p 이상이면 한쪽으로의 이동으로 봅니다.';
// the state words are the face ("주도주(AI·반도체) 이탈 · 돈의 방향 방어 업종 강세"); the numbers behind them
// and the sector and theme splits are one raw-table fold. The leaders' and the money's reading sentences left the screen —
// the AI reading interprets them.
// What the leaders' state and the money's direction mean together, one sentence; nothing when neither says much.
const LEAD_SAID = Object.freeze({ break: '주도주가 지수보다 먼저 꺾여, 지수가 다시 오르려면 이들이 돌아서야 합니다',
  weak: '주도주 힘이 빠지는 중이라, 지수가 올라도 앞에서 끌 힘이 약합니다' });
const FLOW_SAID = Object.freeze({ mixed: '돈은 한쪽으로 몰리지 않고 업종별로 갈려, 위험 회피로 번지지는 않았습니다',
  defensive: '돈이 방어 업종으로 옮겨 가, 위험을 줄이는 쪽입니다', growth: '돈이 성장 업종으로 돌아와, 위험을 지는 쪽입니다',
  broadDown: '업종 대부분이 함께 내려, 고를 곳 없이 빠진 하루입니다', broadUp: '업종 대부분이 함께 올라, 넓게 사들인 하루입니다' });
export function leadershipSaid(leadState, flowKind) {
  const a = LEAD_SAID[leadState], b = FLOW_SAID[flowKind];
  if (a && b) return `${a}. ${b}.`;
  return a || b ? `${a || b}.` : '';
}

function paintLeadershipLine(doc, id, verdict, flow = null, { flowOnFace = false } = {}) {
  const node = doc.getElementById(id);
  if (!node) return;
  const lead = verdict?.available ? verdict : null;
  const money = flow?.available ? flow : null;
  if (!lead && !money) { node.hidden = true; node.replaceChildren(); return; }
  const face = el(doc, 'p', null, 'leaders-line__summary');
  if (lead) face.append(headChip(doc, '주도주(AI·반도체)', lead.label, lead.state === 'break' || lead.state === 'weak' || lead.shock));
  // On 시장 상태 the reading under the chips says where the money went; the flow's own chip is the fallback without a lead.
  if (money && !lead) face.append(headChip(doc, '돈의 방향', money.label));
  const rows = [];
  if (lead?.line) rows.push([`주도 영역 (AI·반도체) ${lead.label}`, lead.line]);
  if (money?.line) rows.push([`자금 흐름 ${money.label}`, money.line]);
  const themes = money?.themes;
  if (themes?.available) {
    if (themes.splitLines.length) rows.push(['같은 업종 안에서 갈린 곳', themes.splitLines.join(' / ')]);
    if (themes.memberSplitLines?.length) rows.push(['같은 테마 안에서 갈린 종목', themes.memberSplitLines.join(' / ')]);
    rows.push([`테마 ${themes.groups}개의 하루 흐름`, [themes.strongLine, themes.weakLine].filter(Boolean).join(' / ')]);
  }
  const wasOpen = !!node.querySelector?.(':scope > details')?.open; // the frequent repaint (live quotes) keeps a reader's fold
  const fold = rows.length ? kindFold(doc, 'raw-table', '주도 영역과 자금 흐름의 근거 수치', rawTable(doc, rows, '주도 영역과 자금 흐름')) : null;
  if (fold) fold.open = wasOpen;
  face.title = [lead ? LEAD_METHOD : '', money ? FLOW_METHOD : ''].filter(Boolean).join(' ');
  // One reading under the state words (DESIGN §6: a block opens with what it means), on 시장 상태 where the flow shows too.
  const said = flowOnFace ? leadershipSaid(lead?.state, money?.kind) : '';
  node.replaceChildren(face, ...(said ? [el(doc, 'p', said, 'leaders-line__read')] : []), ...(fold ? [fold] : []));
  node.dataset.state = lead ? lead.state : 'unknown';
  node.hidden = false;
}

let correctionBaseRate = null; // The correction base rate loads with the opened trend row, outside the boot set
let sessionLean = null;
