// The 매크로 hub as two native boards.
// 매크로 leads with the growth × inflation regime and the oil → inflation → policy → rates → valuation chain; each
// equity-impact axis (growth, inflation and policy rules here; rates, oil/dollar and credit shared with 시장 상태) is the
// head of its chapter (macro-chapters.js), and the official-release cards with 24-month trends are those chapters' raw
// tables (indicatorCards). 지표와 발표 keeps the decades view and the oil/gold charts.
//   금리 · 환율 (route fxbond) — Treasury curve, real yield / breakeven / HY spread, and the dollar,
//                              won, yen and 10Y on the completed-close basis with six-month charts; 자산군 holds the
//                              one cross-asset block (relationsBlock).
// Observations only: the fixed-threshold storyline, risk pill and four-axis bull/bear count are retired.
// 안 A (owner 2026-11-19, "본문 풀이"): both screens fold only the raw table behind their rows, the method and the data
// sources (indicator-face.js kinds, scripts/ci-fold-kind-check.mjs). Each factor is an unfolded row — title, state, headline,
// the distance to the next band, its 판정 사유 and the condition that changes it, its gauge; every card's definition and
// every principle block sit in one page method fold (#macro-method, #rates-method); the code no longer writes outlook or
// conditional sentences on either screen.
import { AXIS_REASON_LABEL, alignInput, alignmentLabel, buildCloseSeries, closeBasis, closeSessionMarket, sessionPointBack } from '../../domain/briefing/market-read.js';
import { observationSessionsBack } from '../../domain/market/session/close-series.js';
import { coalescedRepaint } from '../behaviors/coalesced-repaint.js';
import { requestConsensusEstimates, CONSENSUS_KEY } from '../../data/consensus-estimates.js';
import { refreshSharedArtifact } from '../../data/shared-artifacts.js';
import { MARKET_DAY } from '../../data/artifact-registry.js';
import { macroNextSteps, ratesNextSteps, seriesOf } from '../../domain/macro/macro-read.js';
import { REGIME_CRITERIA } from '../../domain/macro/quadrant-method.js';
import { buildMacroChain } from '../../domain/macro/macro-chain.js';
import { renderNextSteps } from './page-flow.js';
import { latestMarketInterpretation, marketInterpretation, readMarketRegime } from '../../data/selectors/interpretation.js';
import { buildMacroBoard } from '../../domain/macro/indicators.js';
import { buildRatesFx, fxLevelText, fxSideWord, signed, tenYearClose, tenYearSplitDriver, TEN_YEAR_SOURCE } from '../../domain/macro/rates-fx.js';
import { FX_QUOTE_SYMBOL, fxLiveLine } from '../../domain/macro/fx-live-line.js';
import { curveBasisNote } from '../../domain/macro/curve-basis.js';
import { createTrendChart } from './trend-chart.js';
import { buildLiquidityGrowthGroups } from '../../domain/macro/liquidity-growth.js';
import { INDICATOR_NOTES } from '../../domain/content/indicator-notes.js';
import { principleLink } from './principle-link.js';
import { indicatorRow, keepOpenFolds, kindFold, rawTable, setFoldBody } from './indicator-face.js';
import { openSignalAxis } from '../navigation/open-signal-axis.js';
import { INDEX_EARNINGS_METHOD } from './index-earnings.js';
import { openCrossroadsBranch } from './scenario-nav.js';
import { BRANCHES } from '../../domain/scenarios/macro-crossroads.js';
import { longHistoryRows } from '../../domain/macro/long-history.js';
import { taylorRule, TAYLOR_R_STAR_OPTIONS, TAYLOR_R_STAR_SEP } from '../../domain/macro/taylor-rule.js';
import { el } from './dom.js';
import { faceUnits, faceCreditTerms } from '../../domain/content/face-terms.js';
import { APP_READING } from '../../domain/content/value-bands.js';
import { withSubjectParticle } from '../../domain/content/korean-particle.js';
import { reportedCause, reportedCauseSaid } from '../../domain/news/news-head.js';
import { frameHead, repeatsPageClose } from './section-frame.js';
import { monthLabel, shortDate } from '../../domain/content/date-labels.js';
import { isPageClose, otherCloseLabel } from '../../domain/market/session/page-close.js';
import { pearson, peopleText, signedText } from '../../domain/shared/number.js';
import { claim, say } from '../../domain/shared/claim.js';
import { fitsHead } from '../../domain/content/head-sentence.js';
import { buildCrossAssetRelations, crossAssetLegsText, earningsTiltOf, namedRelations, relationFactLines } from '../../domain/macro/cross-asset-breaks.js';
import { correlationFlatBand, stockBondCorrelationWord } from '../../domain/market/regime/depth-readouts.js';
import { dodgeSvgLabels } from './svg-label-dodge.js';
import { MARKET_WINDOWS, fieldThrough } from '../../domain/market/session/market-windows.js';
import { RULES } from '../../domain/rules/thresholds.js';
import { policyPathOf } from '../../domain/market/story/cross-market.js';
import { dayFactOf, RATE_DAY_LEAD_Z } from '../../domain/market/story/screen-tie.js';
import { factReasonSaid } from '../../domain/market/day/move-reason.js';
import { kstMinute } from '../../domain/content/kst-stamp.js';
import { liveBasis } from '../../domain/market/day/live-basis.js';
import { MACRO_SIGNAL_RULES } from '../../domain/macro/macro-signals.js';
import { volatilityChapter } from '../../domain/macro/volatility.js';
import { renderIndexEarnings } from './index-earnings.js';
import { gaugeBar, bandOf, TONE_WORD } from './gauge-bar.js';
import { historyWaitText, serverDataWaitText } from './data-state.js';
import { signedBarList } from './figures.js';
import { signedScale } from './signed-bar.js';
import { CROSSROAD_NAME, WATCH_NAME } from '../../domain/content/display-names.js';

const SVG = 'http://www.w3.org/2000/svg';

const signedNumber = (value, digits) => signedText(value, digits, '', { plus: false });

// Codex browser audit H16: "내리는 중" beside a +0.1pp month read as a contradiction. The mark names its window —
// the latest 3-month average against the 3-month average six months earlier (indicators.js trendOf).
const DIRECTION_MARK = Object.freeze({ up: '▲ 6개월 추세 상승', down: '▼ 6개월 추세 하락', flat: '― 6개월 추세 횡보' });
const DIRECTION_TITLE = '최근 3개월 평균을 6개월 전 3개월 평균과 비교한 방향입니다. 전월 대비 변화와 다를 수 있습니다.';

// A 24-month sparkline for an indicator card: the line, its last point and the range labels.
// A minimum vertical span keeps a near-flat series flat instead of stretching rounding noise to full height.
function sparkline(doc, series, { unitLabel = '', minSpan = null, format = null } = {}) {
  const W = 220;
  const H = 44;
  const svg = doc.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('class', 'macro-spark');
  svg.setAttribute('role', 'img');
  const values = series.map((row) => row.value);
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const floor = minSpan ?? Math.max(Math.abs(mean) * 0.05, 0.1);
  const rawLo = Math.min(...values);
  const rawHi = Math.max(...values);
  const pad = Math.max(0, (floor - (rawHi - rawLo)) / 2);
  const lo = rawLo - pad;
  const hi = rawHi + pad;
  const span = hi - lo || 1;
  const x = (index) => 4 + (index / (series.length - 1)) * (W - 8);
  const y = (value) => 5 + (1 - (value - lo) / span) * (H - 10);
  const add = (tag, attrs, text) => {
    const node = doc.createElementNS(SVG, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
    if (text != null) node.textContent = text;
    svg.append(node);
    return node;
  };
  if (lo < 0 && hi > 0) add('line', { x1: 4, x2: W - 4, y1: y(0), y2: y(0), class: 'macro-spark-zero' });
  add('polyline', { points: series.map((row, index) => `${x(index)},${y(row.value)}`).join(' '), class: 'macro-spark-line' });
  add('circle', { cx: x(series.length - 1), cy: y(values[values.length - 1]), r: 2.6, class: 'macro-spark-dot' });
  const first = monthLabel(series[0].date);
  const last = monthLabel(series[series.length - 1].date);
  svg.dataset.first = first;
  svg.dataset.last = last;
  // The cadence comes from the dates, not an assumption. A daily rates series of 260
  // observations is one year, not "260개월" — the declared frequency of the series decides the
  // unit, and it is preserved because the aria label is part of the observation record.
  const spanDays = Math.round((Date.parse(series[series.length - 1].date) - Date.parse(series[0].date)) / 86400000);
  const gap = series.length >= 2 ? spanDays / (series.length - 1) : 1;
  const cadence = gap > 20 ? '월별' : gap > 5 ? '주별' : '일별'; // weekly series (순유동성 · 금융여건) were labelled 일별
  const spanLabel = cadence === '월별' ? `${Math.min(Math.round(spanDays / 30.4), 999)}개월` : `${Math.min(Math.round(spanDays / 30.4), 999)}개월(${cadence} 관측 ${series.length}개)`;
  const ends = format ? `${format(rawLo)}~${format(rawHi)}` : `${signedNumber(rawLo, 1)}~${signedNumber(rawHi, 1)}${unitLabel}`;
  svg.setAttribute('aria-label', `최근 ${spanLabel} 추이 ${first}~${last}, 범위 ${ends}`);
  return svg;
}

// The face of a card carries the date only; the provider and series name move to the
// card's hover title. "10/5 기준 · 다음 10/28 · FRED" shows "10/5 기준 · 다음 10/28" and hovers "출처: FRED".
const SOURCE_TOKEN = /^(FRED|BLS|BEA|Cboe|CBOE|Yahoo|ISM|Census|SEC|CNN|ICE|KRX|ECOS|한국은행|미 재무부|연준|Fed)\b/;
function splitMeta(meta) {
  const parts = String(meta || '').split(/ · |, /);
  const shown = []; const sources = [];
  for (const part of parts) (SOURCE_TOKEN.test(part.trim()) ? sources : shown).push(part);
  return { shown: shown.join(', '), sources };
}
// A card's definition (`note`) is not drawn on the card: callers hand it to the page method fold (methodDefs).
function statCard(doc, { label, valueText, lines = [], meta, status, series = null, direction = null, unit = null, format = null, staleText = null }) {
  const card = el(doc, 'article', null, `macro-stat${status === 'missing' ? ' is-missing' : ''}`);
  const { shown: metaShown, sources: metaSources } = splitMeta(meta);
  if (metaSources.length) card.title = `출처: ${metaSources.join(', ')}`;
  const head = el(doc, 'div', null, 'macro-stat-head');
  head.append(el(doc, 'h3', label, 'macro-stat-label'));
  if (direction) { const mark = el(doc, 'span', DIRECTION_MARK[direction], `macro-dir is-${direction}`); mark.title = DIRECTION_TITLE; head.append(mark); }
  card.append(head, el(doc, 'div', valueText, 'macro-stat-value'));
  lines.filter(Boolean).forEach((line) => card.append(el(doc, 'div', line, 'macro-stat-line')));
  if (series && series.length >= 6) {
    const spark = sparkline(doc, series, { minSpan: unit === '%' ? 1 : null, format });
    // The first and last month under the line, in page text smaller than the value lines (the SVG's aria-label names them).
    const dates = el(doc, 'div', null, 'macro-spark-dates');
    dates.setAttribute('aria-hidden', 'true');
    dates.append(el(doc, 'span', spark.dataset.first), el(doc, 'span', spark.dataset.last));
    card.append(spark, dates);
    // The period's high and low in words under the line, so the shape has a scale (inside the SVG
    // the labels scaled with wide cards and collided with the date ticks).
    const values = series.map((row) => row.value).filter(Number.isFinite);
    // Expert review M16: the range uses the value's own format, so "5.86조 달러" is not ranged as "5987 · 5596".
    const fmtRange = format || ((value) => `${signedNumber(value, Math.abs(value) >= 100 ? 0 : Math.abs(value) >= 10 ? 1 : 2)}${unit || ''}`);
    const suffix = '';
    card.append(el(doc, 'p', `기간 고점 ${fmtRange(Math.max(...values))}${suffix}, 저점 ${fmtRange(Math.min(...values))}${suffix}`, 'macro-spark-range'));
  }
  if (status === 'stale') card.append(el(doc, 'span', staleText || '이번 수집 실패, 직전 발표값', 'basis-chip is-off'));
  if (metaShown) card.append(el(doc, 'div', metaShown, 'macro-stat-meta'));
  return card;
}

/**
 * The official-release and leading-indicator cards (values, 24-month lines, ranges) by id, each a function that draws its
 * card — a chapter's raw numbers (macro-chapters.js CHAPTER_INDICATORS). Empty while none is published.
 */
export function indicatorCards(doc, root) {
  const board = buildMacroBoard({ macro: root._aioServerMacro || null, releases: root.AIO_MACRO_CALENDAR?.releases || {}, schedules: root.AIO_MACRO_OFFICIAL_SCHEDULES || {}, macroHistory: root._aioMacroHistory || null });
  const cards = new Map();
  for (const item of board.groups.flatMap((group) => group.items)) {
    cards.set(item.id, () => statCard(doc, { label: item.label, valueText: item.valueText, lines: [item.deltaText, item.targetText, item.trendText], meta: item.meta, status: item.status, staleText: item.held?.chip || null, series: item.series, direction: item.direction, unit: item.unit, format: item.people ? (value) => peopleText(value, { sign: true }) : null }));
  }
  // M13/M14: the period the observation covers, and a stale chip once the cadence's normal delay has passed.
  for (const item of buildLiquidityGrowthGroups(root._aioMacroHistory || null).flatMap((group) => group.items)) {
    cards.set(item.id, () => statCard(doc, { label: item.label, valueText: item.valueText, lines: [item.changeText], meta: item.period, series: item.series, unit: item.unit, format: item.format, status: item.stale ? 'stale' : 'observed', staleText: '새 값 발표 지연(평소 발표 주기보다 늦음)' }));
  }
  return cards;
}
// '1년 전보다' compared with the first of the last 260 observations — about 13 months back on a series
// with gaps (HY +58bp vs +39bp over the actual year). The base is the last point on or before the same date a year earlier.
function yearChange(points) {
  const last = points[points.length - 1];
  if (!last || points.length < 200) return null;
  const target = new Date(`${last.date}T00:00:00Z`);
  target.setUTCFullYear(target.getUTCFullYear() - 1);
  const cutoff = target.toISOString().slice(0, 10);
  const base = points.filter((point) => point.date <= cutoff).pop();
  return base && cutoff.localeCompare(base.date) >= 0 && Date.parse(`${cutoff}T00:00:00Z`) - Date.parse(`${base.date}T00:00:00Z`) <= 10 * 86400000 ? last.value - base.value : null;
}

// The academic line of each factor (the method fold); the providers are in the page's 데이터 출처 (page-sources.js).
const MACRO_REFS = Object.freeze({
  growth: ['Okun 1962, Sahm 2019', 'BLS 고용 보고서, Census 소매판매 (FRED)'],
  inflation: ['Phillips 1958, Friedman 1968', 'BEA PCE, BLS CPI (FRED)'],
  policy: ['Taylor 1993, 기대가설', '미 재무부 2년물, FOMC 목표 범위 (FRED)'],
  rates: ['Campbell·Shiller 1988, Adrian·Crump·Moench 2013', '미 재무부 10년물, DFII10 (FRED)'],
  commodities: ['Bruno·Shin 2015', 'WTI, 달러 지수 종가'],
  credit: ['Gilchrist·Zakrajšek 2012', 'ICE BofA 하이일드 OAS (FRED)']
});
// Rates, oil·dollar and credit carry the same verdict on 시장 상태, where their one-year chart is
// drawn; the factor row here opens that chart instead of a second copy (navigation/open-signal-axis.js).
const SIGNAL_CHART_AXES = new Set(['rates', 'commodities', 'credit']);
// v58.75 (persona review, spec F2): how each factor's numbers lead or lag the cycle, and why the gap to expectations and a
// turn in direction move prices more than the level. One line per card, read before the numbers.
const AXIS_TIMING = Object.freeze({
  growth: '선행·후행 섞임 — 실업수당 청구는 먼저 움직이고, 일자리·소매판매는 경기와 같이, 실업률은 꺾인 뒤 늦게 오릅니다. 발표 날 가격은 수준보다 예상과의 차이에 반응합니다.',
  inflation: '후행 — 물가는 경기보다 늦게 움직입니다. 예상된 숫자는 이미 가격에 들어가 있어, 예상과의 차이와 3개월 속도의 방향 전환이 금리를 움직입니다.',
  policy: '기준금리는 후행, 2년물 금리는 선행 — 연준은 자료를 보고 움직이고, 2년물은 그 결정을 미리 가격에 넣습니다. 결정 자체보다 예상과 달랐는지가 중요합니다.',
  rates: '선행 — 10년물은 성장·물가 기대를 매일 가격에 넣습니다. 수준보다 빠른 방향 전환이 주식의 할인율을 바꿉니다.',
  commodities: '동행, 물가에는 선행 — 유가는 지금 수요와 공급을 보여 주고, 몇 달 뒤 헤드라인 물가로 이어집니다. 꾸준한 수준보다 급한 변화가 부담입니다.',
  credit: '선행에 가까움 — 신용 시장은 주식보다 먼저 위험을 가격에 넣는 경향이 있습니다. 스프레드 수준보다 빠르게 넓어지는지가 신호입니다.'
});
const CHIP = Object.freeze({ favorable: 'good', burden: 'warn', neutral: 'neutral', unknown: 'neutral' });

// The distance from the gauge's value to the nearest band edge of another tone — "부담까지 0.4%p". Only when the drawn band
// is the verdict's own (a multi-condition rule can leave the drawn variable elsewhere; the row says so instead).
function gaugeDistance(g, state) {
  const band = g ? bandOf(g) : null;
  if (!band || band.tone !== state) return '';
  const at = g.bands.indexOf(band);
  const edges = [[g.bands[at - 1], band.from], [g.bands[at + 1], band.to]].filter(([next]) => next && next.tone !== band.tone)
    .map(([next, edge]) => ({ tone: next.tone, gap: Math.abs(g.value - edge) })).sort((a, b) => a.gap - b.gap);
  const near = edges[0];
  if (!near) return '';
  const digits = g.digits ?? 1;
  // A value on the line itself (3.1% against a 3.1% cut) has no distance to print.
  if (Number(near.gap.toFixed(digits)) === 0) return `${TONE_WORD[near.tone]} 기준선에 걸침`;
  // A payroll gauge counts thousands; its headline says 만 명 ("+4.7만 명"), so the distance does too ("부담까지 4.7만 명", not 47천 명).
  if (g.unit === '천 명') return `${TONE_WORD[near.tone]}까지 ${(near.gap / 10).toFixed(1)}만 명`;
  return `${TONE_WORD[near.tone]}까지 ${near.gap.toFixed(digits)}${g.unit || ''}`;
}
const alsoText = (d) => (d?.also || []).map((also) => `, 함께 필요: ${also.condition}`).join('');
export const reasonOf = (row) => row.evidence?.find(([label]) => label === AXIS_REASON_LABEL)?.[1] || '';
// The condition line: a shared axis names its nearest measured lever (flipDistance, as on 시장 상태); a 매크로-owned axis its
// rule without the parenthetical note (the whole rule is in the raw table).
function flipLine(row) {
  const d = row.flipDistance;
  if (d) return `${d.condition}${alsoText(d)} ${row.title} → ${d.towardLabel}`;
  const rule = String(row.flip || '');
  return (rule.match(/^.+?[.](?=\s|$)/)?.[0] || rule).replace(/\s*\([^)]*\)$/, '');
}

// one factor on the face, never folded: title, state, headline · distance, its 판정 사유 and the condition that changes it,
// its gauge, and where it continues (the 시장 상태 chart of a shared axis, the forward branches it tests).
// A bp gauge drawn on the face speaks %p like the headline beside it (350 → 3.5%p, "+25 급확대" → "+0.25%p 급확대").
export function faceGauge(g) {
  if (!g || g.unit !== 'bp') return g;
  const p = (value) => value / 100;
  const word = (label) => String(label ?? '').replace(/^([+-]?)(\d+(?:\.\d+)?)/, (_, sign, num) => `${sign}${Number(p(Number(num)).toFixed(2))}%p`);
  return { ...g, value: p(g.value), min: p(g.min), max: p(g.max), unit: '%p', digits: 2, label: String(g.label || '').replace(/하이일드\s?스프레드/g, '하이일드 추가 금리'),
    bands: (g.bands || []).map((band) => ({ ...band, from: p(band.from), to: p(band.to) })),
    markers: (g.markers || []).map((marker) => ({ ...marker, at: p(marker.at), label: word(marker.label) })) };
}

export function axisRow(doc, row, root = null, { flip = true } = {}) {
  const d = row.flipDistance;
  // The face speaks %p (face-terms.js faceUnits); the raw table below keeps the owner's bp. A 매크로-owned rule without a
  // measured lever is a rule paragraph: it stays in the raw table's 판정 기준 row, not on the face.
  const flipped = row.state === 'unknown' || !flip || !d ? '' : flipLine(row);
  const card = indicatorRow(doc, { title: row.title, stateLabel: row.verdictLabel, tone: CHIP[row.state] || 'neutral', value: faceCreditTerms(row.headline || ''),
    distance: faceUnits(d?.label || gaugeDistance(row.gauge, row.state)), distanceTitle: d ? `종가 기준, ${d.short}` : '', lines: [['reason', reasonOf(row) ? `판정 이유: ${faceUnits(faceCreditTerms(reasonOf(row)))}` : ''],['flip', faceUnits(faceCreditTerms(flipped))]] });
  if (!d && row.flip && row.state !== 'unknown') card.title = String(row.flip);
  card.classList.add('macro-axis');
  card.id = `macro-axis-${row.id}`;
  card.dataset.axis = row.id;
  card.dataset.state = row.state;
  const body = card.querySelector('.ind-row__body');
  // The threshold gauge on the deciding variable; its label is the hover (the value is the row's headline).
  const drawn = faceGauge(row.gauge);
  const bar = drawn ? gaugeBar(doc, { ...drawn, caption: false }) : null;
  if (bar) {
    bar.title = drawn.label;
    body.append(bar);
    const band = bandOf(row.gauge);
    if (band && row.state !== 'unknown' && band.tone !== row.state) body.append(el(doc, 'p', `막대는 ${TONE_WORD[band.tone]} 구간, 판정은 다른 조건으로 ${row.stateLabel}`, 'macro-gauge-note'));
  }
  const links = el(doc, 'div', null, 'mk-axis__links macro-axis-links');
  if (root && SIGNAL_CHART_AXES.has(row.id)) {
    const go = el(doc, 'button', '시장 상태에서 1년 추이 보기 →', 'flow-next-link');
    go.type = 'button';
    go.addEventListener('click', () => openSignalAxis(doc, root, row.id, { chart: true }));
    links.append(go);
  }
  // The forward branches whose conditions this axis tests (BRANCHES[].axes) — each opens that branch.
  for (const branch of BRANCHES.filter((item) => (item.axes || []).includes(row.id))) {
    const button = el(doc, 'button', branch.title.split(' — ')[0], 'macro-axis-branch');
    button.type = 'button';
    button.title = `${branch.title} — 향후 시나리오에서 근거와 선택지 보기`;
    button.addEventListener('click', () => openCrossroadsBranch(doc, root, branch.id));
    links.append(button);
  }
  if (links.childElementCount) body.append(links);
  return card;
}

// One factor's raw table: every evidence row but the 판정 사유 on the face, the thresholds toward each other state, the whole
// rule, the observation date and a note the factor carries (M06: Brent against the WTI-only reading).
export function axisRawGroup(doc, row, extra = []) {
  const group = el(doc, 'section', null, 'ind-raw-group');
  group.dataset.rawAxis = row.id;
  group.append(el(doc, 'h3', `${row.title} · ${row.stateLabel}`, 'ind-raw-group__title'));
  const rows = (row.evidence || []).filter(([label]) => label !== AXIS_REASON_LABEL);
  for (const item of row.flipDistances || []) rows.push([`${item.towardLabel}까지 ${item.text}`, `${item.condition}${alsoText(item)}`]);
  rows.push(['판정 기준', row.flip || ''], ['관측일', row.basis || (row.asOf ? String(row.asOf).slice(0, 10) : '')], ...extra);
  group.append(rawTable(doc, rows, `${row.title} 관측값`));
  return group;
}

// A page's method fold lives in the static shell (#macro-method, #rates-method) so it shows on every view; its body is built
// the first time it opens and rebuilt on a repaint while open.
function paintMethod(fold, build) {
  if (!fold) return;
  fold.__aioBuildMethod = build;
  if (fold.open) setFoldBody(fold, build());
  else if (!fold.__aioMethodWait) {
    fold.__aioMethodWait = true;
    fold.addEventListener('toggle', () => { if (fold.open && fold.__aioBuildMethod) setFoldBody(fold, fold.__aioBuildMethod()); });
  }
}
function methodSection(doc, title, texts = [], extra = []) {
  const box = el(doc, 'section', null, 'ind-method');
  box.append(el(doc, 'h3', title, 'ind-method__title'));
  for (const text of texts.filter(Boolean)) box.append(el(doc, 'p', text, 'ind-method__text'));
  box.append(...extra.filter(Boolean));
  return box;
}
// One factor in the method fold: how its numbers lead or lag, what it does to stocks, its rule and its academic line, then
// the link to its principle in the research library.
function axisMethod(doc, root, row) {
  const texts = [AXIS_TIMING[row.id] ? `시차 — ${AXIS_TIMING[row.id]}` : null,
    row.link ? `주식에 주는 영향 — ${row.link}` : null, row.flip ? `판정 기준 — ${row.flip}` : null, AXIS_METHOD_NOTE[row.id] || null,
    MACRO_REFS[row.id]?.[0] ? `학술 근거, ${MACRO_REFS[row.id][0]}` : null];
  return methodSection(doc, row.title, texts, [principleLink(doc, root, row.id, row.title)]);
}
// What a factor's evidence row cannot say on its own (moved from the old per-axis sentences).
const AXIS_METHOD_NOTE = Object.freeze({
  policy: '2년물 − 기준금리 중간값에는 앞으로 1~2년 기준금리 예상과 기간·위험 프리미엄이 함께 들어 있어, 이 차이를 인상·인하 예상 그 자체로 보지 않습니다.'
});
// Each card's definition, by section, for the method fold ([section title, [[label, text], …]]).
function methodDefs(doc, defs) {
  return defs.filter(([, rows]) => rows.length).map(([title, rows]) => {
    const list = el(doc, 'dl', null, 'regime-evidence ind-method__defs');
    for (const [label, text] of rows) list.append(el(doc, 'dt', label), el(doc, 'dd', text));
    return methodSection(doc, title, [], [list]);
  });
}

// 개편 v2 (3e): the rate strip — the Fisher split of the 10-year yield (DGS10 ≈ DFII10 + T10YIE on one shared FRED
// date). v58.55: the design's Taylor-rule tile, now that CBO's natural rate (FRED NROU) is collected — see taylorTile below.
// The strip moved from 매크로 to a closed fold on 금리와 환율 beside the real-yield and breakeven
// cards it splits; its 10-year − 3-month tile left (the curve card there already states the same T10Y3M value).
function basisValue(doc, text, explanation, asOf) {
  const node = el(doc, 'b', text, 'mk-rate-tile__value');
  node.title = explanation;
  if (asOf) { node.dataset.asOf = asOf; node.dataset.cadence = 'session'; }
  return node;
}

// The one sentence above the level cards: which part of the 10-year moved this week and what that means for stocks, no
// figure (the split's figures are the fold's).
function paintLevelsLead(doc, week) {
  const levels = doc.getElementById('rates-levels');
  if (!levels) return;
  let node = doc.getElementById('rates-levels-lead');
  // The grid's first row (spanning it), so the sentence stays one block with the cards it reads (the level cards repaint
  // the grid, and this runs after them).
  if (!node) { node = el(doc, 'p', null, 'rates-curve-fact rates-levels-lead'); node.id = 'rates-levels-lead'; levels.prepend(node); }
  const R = RULES.rates;
  const up = week?.n > 0;
  const real = Math.abs(week?.r ?? 0), expected = Math.abs(week?.b ?? 0);
  const move = `최근 1주 10년물 ${up ? '상승' : '하락'}`;
  node.textContent = !week ? '' : Math.abs(week.n) < R.splitMoveMinBp ? '최근 1주 10년물은 거의 움직이지 않았습니다. 실질금리와 기대 인플레이션 어느 쪽도 주가에 새 압력을 더하지 않았습니다.'
    : real >= expected * R.splitLeadRatio ? `${move}은 기대 인플레이션보다 실질금리 쪽이 이끌었습니다. ${up ? '물가보다 성장·정책 쪽 금리 부담이라 비싼 성장주에 먼저 닿습니다.' : '실질금리가 내려 성장주 값에 여유가 생기는 쪽입니다.'}`
      : expected >= real * R.splitLeadRatio ? `${move}은 실질금리보다 기대 인플레이션 쪽이 이끌었습니다. ${up ? '물가 걱정이 금리를 올린 쪽이라 다음 물가 발표가 갈림길입니다.' : '물가 걱정이 줄어 금리가 내린 쪽입니다.'}`
        : `${move}은 실질금리와 기대 인플레이션이 함께 움직인 결과입니다.`;
  node.hidden = !node.textContent;
}

function renderRateStrip(doc, root) {
  const host = doc.getElementById('rates-strip');
  if (!host) return;
  const series = root?._aioMacroHistory?.series || {};
  const obs = (key) => new Map((series[key]?.observations || []).filter(([, value]) => Number.isFinite(value)));
  const nominal = obs('dgs10'), real = obs('realYield10'), bei = obs('breakeven10');
  const commonDates = [...nominal.keys()].filter((date) => real.has(date) && bei.has(date)).sort();
  const common = commonDates.at(-1) || null;
  const pct = (value) => `${value.toFixed(2)}%`;
  const dateChip = (date) => {
    const old = date && Date.now() - Date.parse(`${date}T00:00:00Z`) > 7 * 86400000;
    return el(doc, 'span', `${shortDate(date)} 관측`, old ? 'sx-chip sx-chip--sm sx-chip--date' : 'sx-meta');
  };
  const tiles = [];
  if (common) {
    const n = nominal.get(common), r = real.get(common), b = bei.get(common);
    const gap = n - (r + b);
    const tile = el(doc, 'div', null, 'mk-rate-tile');
    // The face values carry their basis (value-basis.js turns title + data-as-of into the tap/hover basis card).
    // v58.80 (first-users bundle 1): readers saw 4.96% here beside 4.99% on the rate card and asked which was true. The
    // split rests on the last day all three official values exist; the basis card now names the market close it differs from.
    // v59.51 (area H, one 10-year reader): the page's 10-year is the market close (tenYearClose); this fold's nominal value is
    // the official constant-maturity series on the split's own date, so its series and date are named beside it.
    const marketTen = tenYearClose(root?._aioHistory || []);
    const later = marketTen && marketTen.date > common ? ` 화면의 10년물(${TEN_YEAR_SOURCE.label})은 ${shortDate(marketTen.date)} ${pct(marketTen.value)}로, 날짜와 계열이 달라 값이 조금 다릅니다.` : '';
    const value = basisValue(doc, `${pct(n)} ≈ ${pct(r)} + ${pct(b)}`, `10년물 명목 금리를 같은 날의 10년 실질금리(TIPS)와 기대 인플레이션(BEI)으로 나눈 값입니다. 세 값이 모두 있는 가장 최근 관측일(${shortDate(common)}) 기준입니다.${later}`, common);
    // What moved the 10-year: its change over one week and one month, split into the real-yield and inflation-expectation
    // parts on the same two dates — the level split alone says nothing about which part is moving.
    const moves = [[5, '1주'], [20, '1개월']].map(([sessions, name]) => {
      const then = commonDates.at(-1 - sessions);
      if (!then) return null;
      const bp = (map) => (map.get(common) - map.get(then)) * 100;
      return { name, then, n: bp(nominal), r: bp(real), b: bp(bei) };
    }).filter(Boolean);
    const figures = moves.map((move) => signedBarList(doc, [{ label: '10년물', value: move.n }, { label: '실질금리', value: move.r }, { label: '기대 인플레이션', value: move.b }],
      { title: `${move.name} 변화 (${shortDate(move.then)} → ${shortDate(common)})`, unit: 'bp', digits: 0, max: signedScale(moves.flatMap((row) => [row.n, row.r, row.b]), 10) })).filter(Boolean);
    const moveFigure = figures.length ? el(doc, 'div', null, 'fig-group') : null;
    moveFigure?.append(...figures);
    const week = moves[0];
    paintLevelsLead(doc, week);
    const driver = tenYearSplitDriver(week);
    tile.append(el(doc, 'span', '10년물 분해', 'mk-rate-tile__label'), value, ...(moveFigure ? [moveFigure] : []), ...(driver ? [el(doc, 'span', driver, 'mk-rate-tile__note')] : []),
      el(doc, 'span', `명목 ${pct(n)} = 국채 고정만기 10년(DGS10, ${shortDate(common)})`, 'mk-rate-tile__note'),
      el(doc, 'span', `10년 실질금리(TIPS) + 기대 인플레이션(BEI)${Math.abs(gap) >= 0.005 ? `, 나머지 ${signedText(gap, 2, '%p')}` : ''}`, 'mk-rate-tile__note'), dateChip(common));
    tiles.push(tile);
  }
  const taylor = taylorRule({ macroHistory: root?._aioMacroHistory || null, macro: root?._aioServerMacro || null, rStar: root?.__aioTaylorRStar });
  if (tiles.length || taylor.inflation || taylor.unemployment) tiles.push(taylorTile(doc, root, taylor));
  const fold = host.closest('details') || host;
  fold.hidden = !tiles.length;
  if (!tiles.length) { host.replaceChildren(); return; }
  const grid = el(doc, 'div', null, 'mk-rate-strip__grid');
  grid.append(...tiles);
  // The series codes are in the page's 데이터 출처, the formula, r* and the rule's limits in the method fold (#rates-method).
  host.replaceChildren(grid);
}

const STANCE_WORD = Object.freeze({ near: '준칙 근처', tighter: '준칙보다 긴축적', looser: '준칙보다 완화적' });
const sepMonth = (date) => `${String(date).slice(2, 4)}년 ${Number(String(date).slice(5, 7))}월`;
function rStarText(t) {
  if (t.rStarSource === TAYLOR_R_STAR_SEP) return `r* ${t.rStar.toFixed(2).replace(/0$/, '')}% = FOMC 장기 금리 전망 ${t.sep.longRun.toFixed(2).replace(/0$/, '')}% − 물가 목표 2%`;
  return `r* ${t.rStar.toFixed(1)}% 가정`;
}
function taylorRStarSeg(doc, root, t) {
  const seg = el(doc, 'div', null, 'sx-seg mk-taylor__seg');
  seg.setAttribute('role', 'group');
  seg.setAttribute('aria-label', '중립 실질금리(r*) 기준');
  const options = [...(t.sep ? [{ key: TAYLOR_R_STAR_SEP, label: `FOMC 전망 기준 ${t.sep.rStar.toFixed(2).replace(/0$/, '')}%` }] : []), ...TAYLOR_R_STAR_OPTIONS.map((option) => ({ key: String(option), label: `r* ${option.toFixed(1)}% 가정` }))];
  const current = t.rStarSource === TAYLOR_R_STAR_SEP ? TAYLOR_R_STAR_SEP : String(t.rStar);
  for (const option of options) {
    const button = el(doc, 'button', option.label);
    button.type = 'button';
    button.setAttribute('aria-pressed', String(option.key === current));
    button.dataset.rStar = option.key;
    // Round-2 review: the strip is rebuilt, so focus returns to the same option instead of dropping to <body>.
    button.addEventListener('click', () => {
      root.__aioTaylorRStar = option.key === TAYLOR_R_STAR_SEP ? TAYLOR_R_STAR_SEP : Number(option.key);
      renderRateStrip(doc, root);
      doc.querySelector?.(`.mk-taylor__seg button[data-r-star="${option.key}"]`)?.focus();
    });
    seg.append(button);
  }
  return seg;
}
function taylorTile(doc, root, t) {
  const tile = el(doc, 'div', null, 'mk-rate-tile mk-taylor');
  const head = el(doc, 'div', null, 'mk-taylor__head');
  head.append(el(doc, 'span', '테일러 준칙 대비 정책금리', 'mk-rate-tile__label'));
  const pct = (value, digits = 2) => `${value.toFixed(digits)}%`;
  tile.append(head);
  // Round-2 review: every input names its year, so a value carried over from an older release cannot pass as current.
  const yy = (date) => String(date).slice(2, 4);
  const month = (date) => `${yy(date)}년 ${Number(String(date).slice(5, 7))}월`;
  const quarter = (date) => `${yy(date)}년 ${Math.floor((Number(String(date).slice(5, 7)) - 1) / 3) + 1}분기`;
  const inputs = [
    t.inflation ? `근원 PCE ${pct(t.inflation.value, 1)} (${month(t.inflation.date)})` : '근원 PCE 없음',
    t.unemployment ? `실업률 ${pct(t.unemployment.value, 1)} (${month(t.unemployment.date)})` : '실업률 없음',
    t.natural ? `자연실업률 ${pct(t.natural.value, 1)} (CBO ${quarter(t.natural.date)})` : null
  ].filter(Boolean).join(', ');
  if (!t.available) {
    // Until the producer's first run with NROU, the inputs that exist are shown and the rule waits — no assumed u*.
    tile.append(el(doc, 'b', '수집 대기', 'mk-rate-tile__value is-pending'),
      el(doc, 'span', `${t.natural ? '' : 'CBO 자연실업률(NROU)을 다음 자료 갱신부터 받아 계산합니다. '}${inputs}`, 'mk-rate-tile__note'));
    if (t.stale) tile.append(taylorStaleLine(doc, t));
    return tile;
  }
  const valueText = t.diff == null ? `준칙 ${pct(t.rule)}` : `${signed(t.diff, 2)}%p ${STANCE_WORD[t.stance]}`;
  const value = basisValue(doc, valueText, '실제 연준 목표 범위 중간값에서 테일러 준칙 금리를 뺀 값입니다. 양수면 정책금리가 준칙보다 높아(긴축적) 있고, 음수면 낮습니다. 연준이 따라야 하는 값이 아니라 비교 기준입니다.', null); // inputs carry their months below
  const target = t.target ? `실제 목표 범위 ${t.target.lower.toFixed(2)}~${t.target.upper.toFixed(2)}% (중간 ${t.target.mid.toFixed(2)}%${t.target.asOf ? `, ${shortDate(String(t.target.asOf).slice(0, 10))} 기준` : ''})` : '실제 목표 범위 자료 없음';
  const basis = el(doc, 'span', null, 'mk-rate-tile__note mk-taylor__basis');
  basis.append(doc.createTextNode(`준칙 ${pct(t.rule)} (${rStarText(t)})`));
  if (t.rStarSource === TAYLOR_R_STAR_SEP) {
    // The SEP date is the estimate's own date; older than one release cycle → the amber date chip.
    basis.append(doc.createTextNode(' '), el(doc, 'span', `${sepMonth(t.sep.date)} SEP`, t.sep.old || t.sep.stale ? 'sx-chip sx-chip--sm sx-chip--date' : 'sx-meta'));
  } else if (!t.sep) {
    basis.append(doc.createTextNode(', FOMC 장기 금리 전망(SEP)은 다음 자료 갱신부터 기준으로 씁니다'));
  }
  // v58.79 (layout over captions): the target range, the r* band and the inputs with their months are the tile's hover;
  // the tile keeps the gap, the rule and the tension sentence.
  tile.title = `${target}, r* 0.5~1.0% 가정 시 준칙 ${pct(t.range.lo)}~${pct(t.range.hi)}. ${inputs}, 실업률 갭 ${signed(t.unemploymentGap, 1)}%p`;
  tile.append(value, basis);
  // The rule filled with today's inputs, then the r* choice (FOMC SEP or an assumed 0.5% / 1.0%).
  tile.append(el(doc, 'span', `계산: ${String(Math.round(t.rStar * 1000) / 1000)} + ${t.inflation.value.toFixed(2)} + 0.5×(${t.inflation.value.toFixed(2)} − 2) + 0.5×(${t.outputGap.toFixed(2)}) = ${t.rule.toFixed(2)}%`, 'mk-rate-tile__note'));
  if (t.stale) tile.append(taylorStaleLine(doc, t));
  tile.append(taylorRStarSeg(doc, root, t));
  return tile;
}

// Round-2 review: an input kept from an earlier run, or inputs more than three months apart, get the amber date chip
// and a plain sentence — the number stays, but it is not presented as today's reading.
const TAYLOR_SERIES_NAME = Object.freeze({ corePceIndex: '근원 PCE', unemployment: '실업률', naturalUnemployment: 'CBO 자연실업률' });
function taylorStaleLine(doc, t) {
  const line = el(doc, 'span', null, 'mk-rate-tile__note mk-taylor__stale');
  const reasons = [
    t.staleSeries.length ? `${t.staleSeries.map((field) => TAYLOR_SERIES_NAME[field]).join("·")}: 이번 수집에 실패해 직전 값을 씁니다` : null,
    t.spreadMonths > 3 ? `입력 시점이 ${t.spreadMonths}개월 벌어져 있습니다` : null
  ].filter(Boolean).join(', ');
  line.append(el(doc, 'span', '지난 값 포함', 'sx-chip sx-chip--sm sx-chip--date'), doc.createTextNode(` ${reasons} — 최신 값으로 보지 않습니다.`));
  return line;
}

// The Taylor rule's method (#rates-method): the formula, why r* is an estimate (with the SEP value it read) and its limits.
function taylorMethod(t) {
  return [
    `계산식 — 준칙 금리 = r* + 물가 + 0.5×(물가 − 2%) + 0.5×(산출 갭). 물가는 연준 목표 지표인 근원 PCE 전년 대비, 산출 갭은 오쿤의 법칙으로 실업률에서 환산합니다(산출 갭 ≈ -2 × (실업률 − CBO 자연실업률)).`,
    `r*는 추정값입니다 — r*(중립 실질금리)는 직접 관측되지 않습니다. 기본값은 FOMC 위원들의 장기 연방기금금리 전망 중앙값(경제전망 요약 SEP, 분기마다 발표)에서 물가 목표 2%를 뺀 값${t?.sep ? ` — ${t.sep.date} 발표 ${t.sep.longRun.toFixed(2).replace(/0$/, '')}% − 2% = ${t.sep.rStar.toFixed(2).replace(/0$/, '')}%` : '이며, 아직 수집 전이라 0.5% 가정으로 계산합니다'}. 원자료 표에서 0.5%·1.0% 가정으로 바꿔 볼 수 있고, r*가 0.5%p 달라지면 준칙 금리도 그대로 0.5%p 달라집니다.`,
    '한계 — 존 테일러(1993)가 과거 연준 정책을 요약한 기준선입니다. 연준은 이 식을 기계적으로 따르지 않고, 자연실업률·r* 추정 오차와 금융 여건·위험 관리도 함께 봅니다. 준칙과의 차이는 정책 위치를 설명할 뿐 다음 결정을 예측하지 않습니다.'
  ];
}

function chainNode(doc, node) {
  // An inferred node (no direct observation) is drawn dashed so it never reads as a measured move.
  const box = el(doc, 'div', null, `macro-chain-node is-${node.impact || node.dir}${node.inferred ? ' is-inferred' : ''}`);
  box.append(el(doc, 'span', node.label, 'macro-chain-label'), el(doc, 'span', faceUnits(node.value), 'macro-chain-value'));
  // A held node (WTI not confirmed by Brent) draws no arrow — the rate hub says 혼재 for the same pair.
  if (node.held) box.append(el(doc, 'span', '방향 보류', 'macro-chain-arrow is-held'));
  else if (node.dir === 'up' || node.dir === 'down') box.append(el(doc, 'span', node.dir === 'up' ? '▲' : '▼', 'macro-chain-arrow'));
  return box;
}

const BRANCH_ROUTES = Object.freeze({
  dollar: { route: 'fxbond', view: 'fx', label: '금리와 환율에서 달러·원·엔 추이', why: '달러·원화·엔화의 6개월 종가 추이와 환율 참고 지표' },
  credit: { route: 'sentiment', label: '투자 심리에서 신용·변동성', why: '하이일드 스프레드와 VIX가 심리와 같은 쪽인지' }
});

function renderChain(doc, chain) {
  const host = doc.getElementById('macro-chain');
  if (!host) return;
  const row = el(doc, 'div', null, 'macro-chain-row');
  chain.nodes.forEach((node, index) => {
    if (index) row.append(el(doc, 'span', '→', 'macro-chain-sep'));
    row.append(chainNode(doc, node));
  });
  // The one link sentence the chain owns (macro-chain.js lead) reads the nodes below it: how oil and the 10-year moved
  // against each other and where the weight lands. The other links are the AI's; the ▲▼ thresholds are in #macro-method.
  const lead = el(doc, 'p', chain.lead, 'macro-chain-lead');
  const branches = el(doc, 'div', null, 'macro-chain-branches');
  chain.branches.forEach((branch) => {
    const box = el(doc, 'div', null, 'macro-chain-branch');
    box.append(chainNode(doc, branch));
    // Each branch ends where its own evidence is read, so the chain is not a dead end.
    const target = BRANCH_ROUTES[branch.id];
    if (target) {
      const link = el(doc, 'button', `${target.label} →`, 'flow-next-link');
      link.type = 'button';
      link.dataset.action = 'showPage';
      link.dataset.arg = target.route;
      if (target.view) link.dataset.view = target.view;
      link.title = target.why;
      box.append(link);
    }
    branches.append(box);
  });
  host.replaceChildren(...(chain.lead ? [lead] : []), row, branches);
}
const CHAIN_METHOD = Object.freeze([
  '칸을 잇는 화살표는 교과서에서 말하는 가능한 전달 순서이고, 각 칸 안의 ▲▼는 그 지표가 실제로 움직인 방향입니다. 칸마다 관측 기간이 달라(20일·1주·현재 수준) 화살표가 지금의 인과를 확인해 주지는 않습니다. 점선 칸(주식 밸류에이션 압력)은 관측이 아니라 금리 지표에서 추론한 칸입니다.',
  '달러 가지 — 달러가 강해지면 미국 다국적 기업의 해외 매출 환산이 줄고 신흥국·원화가 약해지는(외국인 순매도 압력) 쪽이고, 약해지면 반대입니다. 신용 가지 — 하이일드 스프레드가 넓어지면 기업 자금 조달 비용과 주식 위험 프리미엄이 오르고, 좁아지면 자금 조달 여건이 나아집니다.'
]);

// Growth × inflation as a 2 × 2 map — the current quadrant filled and marked, a known half shaded
// when only one direction is established, nothing marked when neither is.
const QUADRANTS = Object.freeze([
  { key: 'down/up', label: '스태그플레이션 위험', sub: '성장↓ 물가 속도↑', tone: 'burden', col: 0, row: 0 },
  { key: 'up/up', label: '과열, 리플레이션', sub: '성장↑ 물가 속도↑', tone: 'neutral', col: 1, row: 0 },
  { key: 'down/down', label: '둔화, 디스인플레이션', sub: '성장↓ 물가 속도↓', tone: 'neutral', col: 0, row: 1 },
  { key: 'up/down', label: '골디락스', sub: '성장↑ 물가 속도↓', tone: 'favorable', col: 1, row: 1 }
]);

function quadrantChart(doc, regime) {
  const W = 300;
  const H = 230;
  const pad = { left: 26, top: 10, right: 6, bottom: 24 };
  const cw = (W - pad.left - pad.right) / 2;
  const ch = (H - pad.top - pad.bottom) / 2;
  const svg = doc.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('class', 'macro-quadrant');
  svg.setAttribute('role', 'img');
  const add = (tag, attrs, text) => {
    const node = doc.createElementNS(SVG, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
    if (text != null) node.textContent = text;
    svg.append(node);
    return node;
  };
  const current = regime.growthDir && regime.inflationDir ? `${regime.growthDir}/${regime.inflationDir}` : null;
  for (const q of QUADRANTS) {
    const [g, i] = q.key.split('/');
    const partial = !current && ((regime.growthDir && regime.growthDir === g) || (regime.inflationDir && regime.inflationDir === i));
    const state = current === q.key ? 'is-current' : partial ? 'is-partial' : '';
    const x = pad.left + q.col * cw;
    const y = pad.top + q.row * ch;
    add('rect', { x: x + 2, y: y + 2, width: cw - 4, height: ch - 4, rx: 6, class: `macro-quadrant-cell is-${q.tone} ${state}` });
    add('text', { x: x + cw / 2, y: y + ch / 2 - 4, 'text-anchor': 'middle', class: 'macro-quadrant-name' }, q.label);
    add('text', { x: x + cw / 2, y: y + ch / 2 + 13, 'text-anchor': 'middle', class: 'macro-quadrant-sub' }, q.sub);
    if (current === q.key) {
      add('circle', { cx: x + cw / 2, cy: y + ch / 2 + 32, r: 6, class: 'macro-quadrant-dot' });
      add('text', { x: x + cw / 2 + 11, y: y + ch / 2 + 36, class: 'macro-quadrant-now' }, '지금');
    }
  }
  // v59.55 (visual audit): a held reading still has a place — on the line between the two quadrants it could fall in
  // (one axis settled), or at the centre (both held) — so the chart never shows no "지금".
  if (!current) {
    const col = { down: 0, up: 1 }[regime.growthDir];
    const row = { up: 0, down: 1 }[regime.inflationDir];
    const cx = col == null ? pad.left + cw : pad.left + col * cw + cw / 2;
    const cy = row == null ? pad.top + ch : pad.top + row * ch + ch / 2 + 32;
    add('circle', { cx, cy, r: 6, class: 'macro-quadrant-dot is-held' });
    add('text', { x: cx + 11, y: cy + 4, class: 'macro-quadrant-now' }, '지금(경계선)');
  }
  add('text', { x: pad.left + cw, y: H - 6, 'text-anchor': 'middle', class: 'macro-quadrant-axis' }, '← 성장 둔화, 성장 견조 →');
  add('text', { x: 14, y: pad.top + ch, 'text-anchor': 'middle', transform: `rotate(-90 14 ${pad.top + ch})`, class: 'macro-quadrant-axis' }, '← 물가 속도 둔화, 물가 속도 상승 →');
  svg.setAttribute('aria-label', current ? `매크로 국면: ${regime.label}` : '매크로 국면 판정 보류');
  return svg;
}

function renderRegime(doc, root, read) {
  const host = doc.getElementById('macro-regime');
  if (!host) return;
  const r = read.regime;
  host.closest('.mk-macro-top')?.classList.toggle('is-held', !r.available);
  const left = el(doc, 'div', null, 'macro-overview-map');
  left.append(quadrantChart(doc, r));
  const right = el(doc, 'div', null, 'macro-overview-side');
  const head = el(doc, 'div', null, 'macro-regime-head');
  // The head is the domain's verdict line as written (level, speed, growth, policy; a held speed is '경계선' there).
  head.append(el(doc, 'span', r.verdict, `macro-regime-label is-${r.tone}`));
  // Which direction sits on its line, in plain words (the gap it fell short by is the raw table's).
  const onLine = [r.near?.growth ? '성장' : '', r.near?.inflation ? '물가 속도' : ''].filter(Boolean).join('·');
  if (onLine) head.append(el(doc, 'span', `${onLine}는 경계선 위`, 'basis-chip is-off'));
  if (r.available && r.provisional) head.append(el(doc, 'span', '잠정 — 월별 추세 일부 미반영', 'basis-chip is-off'));
  // 2026-12-02 (DESIGN §1.6): the card is the map and its verdict. The factor tally is the page headline's (paintMacroHead,
  // over the rows beside this card); the rule that settles a held direction (r.decider) is the method fold's.
  const link = el(doc, 'button', '물가 주제에서 근거 보기 →', 'flow-next-link');
  link.type = 'button';
  Object.assign(link.dataset, { action: 'showPage', arg: 'macro', view: 'topics' });
  link.addEventListener('click', () => { root.__aioMacroTopic = 'inflation'; root.__aioMacroTopicPick?.('inflation'); }, true);
  right.append(head, link);
  if (read.historyStatus !== 'ok') right.append(el(doc, 'p', '월별 기록 누적 중.', 'briefing-footnote'));
  const grid = el(doc, 'div', null, 'macro-overview');
  grid.append(left, right);
  host.replaceChildren(grid);
}

// The quadrant's raw table: each rule with the value it read, its line and its outcome, and the month each input describes.
function regimeRaw(doc, r) {
  const group = el(doc, 'section', null, 'ind-raw-group');
  group.dataset.rawAxis = 'quadrant';
  group.append(el(doc, 'h3', `성장 × 물가 사분면 · ${r.label}`, 'ind-raw-group__title'));
  const rows = (Array.isArray(r.inputs) ? r.inputs : []).map(([label, value, line, verdict]) => [label, [value, line ? `기준: ${line}` : null, verdict ? `판정: ${verdict}` : null].filter(Boolean).join(' · ')]);
  // Expert review M12 / v57.50 D16-D17: a direction inside its dead band is held, with the gap it fell short by.
  if (r.near?.growth) rows.push(['성장 방향 근소', r.near.growth]);
  if (r.near?.inflation) rows.push(['물가 방향 보류', r.near.inflation]);
  rows.push(['기준 시점', r.timing || '']);
  group.append(rawTable(doc, rows, '성장 × 물가 사분면 입력'));
  return group;
}

// The definitions of the two cards (the method fold).
const COMMODITY_DEFS = Object.freeze([
  ['WTI 원유', '유가는 휘발유·운송비를 거쳐 물가(에너지는 CPI의 약 7%)와 소비 여력을 움직입니다. 빠르게 오르면 기대인플레이션과 금리를 밀어 올리고, 에너지주에는 유리하지만 항공·운송·소비재에는 비용 부담입니다. 시장 상태에서는 1년 범위 85% 이상이나 20일 +10% 이상을 부담으로 봅니다.'],
  ['금', '금은 이자가 없는 자산이라 보통 실질금리가 오르면 약해집니다. 실질금리가 높은데도 금이 오르면 중앙은행 매입·위험 회피·달러 약세 같은 다른 수요가 작용했을 수 있습니다. 어느 쪽인지는 이 화면만으로 확정하지 않습니다.']
]);
function renderCommodities(doc, root) {
  const grid = doc.getElementById('macro-commodities');
  if (!grid) return;
  const history = root._aioHistory || [];
  const basis = closeBasis(history);
  const card = (field, title, digits) => {
    const series = buildCloseSeries(history, field, { through: basis });
    const last = series[series.length - 1] || null;
    const back = (n) => observationSessionsBack(series, n)?.value ?? null; // M01: n exchange sessions, not n rows
    const year = series.filter((row) => Date.parse(row.date) >= Date.parse(last?.date || 0) - 365 * 86400000).map((row) => row.value);
    const pos = year.length > 20 ? (last.value - Math.min(...year)) / ((Math.max(...year) - Math.min(...year)) || 1) * 100 : null;
    const chg = (n) => back(n) ? (last.value / back(n) - 1) * 100 : null;
    const box = el(doc, 'section', null, 'trend-card');
    box.dataset.metric = field;
    const head = el(doc, 'div', null, 'trend-card-head');
    head.append(el(doc, 'h3', title, 'trend-card-title'), el(doc, 'span', last ? `${last.value.toLocaleString('en-US', { maximumFractionDigits: digits })}달러` : '—', 'trend-card-value'));
    box.append(head);
    if (last) {
      const tags = el(doc, 'div', null, 'trend-card-tags');
      const closeChip = `${alignmentLabel(alignInput(last.date, basis))} 종가`; // the topbar's own close is not repeated
      if (!repeatsPageClose(closeChip)) tags.append(el(doc, 'span', closeChip, `basis-chip${alignInput(last.date, basis).status === 'aligned' ? '' : ' is-off'}`));
      box.append(tags, el(doc, 'div', `20일 ${signed(chg(20), 1, '%')}, 3개월 ${signed(chg(63), 1, '%')}${pos == null ? '' : `, 1년 범위의 ${pos.toFixed(0)}% 위치`}`, 'trend-card-change'));
    }
    box.append(createTrendChart(doc, { series: series.slice(-252), format: (value) => `${value.toFixed(0)}달러`, label: title }));
    // What it means and why is the topic's (oil: the chain's clause; gold: the 금 · 은 topic), one line and a link.
    const oilNode = field === 'wti' ? (root.__aioMacroChain?.nodes || []).find((node) => node.id === 'oil') : null;
    const meaning = oilNode && !oilNode.held ? oilNode.effectOnStocks || '' : '';
    if (meaning) box.append(el(doc, 'p', meaning, 'trend-card-change'));
    const topic = field === 'wti' ? 'oil' : 'metals';
    const go = el(doc, 'button', `${field === 'wti' ? '유가' : '금 · 은'} 주제에서 이유 보기 →`, 'flow-next-link');
    go.type = 'button';
    Object.assign(go.dataset, { action: 'showPage', arg: 'macro', view: 'topics' });
    go.addEventListener('click', () => { root.__aioMacroTopic = topic; root.__aioMacroTopicPick?.(topic); }, true);
    box.append(go);
    return box;
  };
  // The Brent–WTI comparison (oil.sentence) is a row of the commodities factor's raw table.
  grid.replaceChildren(card('wti', 'WTI 원유', 2), card('gold', '금', 0));
}

/**
 * 2026-12-02 (DESIGN §3): the page's one headline — where the bond market prices the policy path, then the factor tally
 * named with its object and the real count of the rows on the 요약 list (macro-chapters.js sets root.__aioMacroTally from
 * the chips it draws, then calls this), then the quadrant. The next release is the 다음 발표 block's alone.
 */
export function paintMacroHead(doc, root) {
  const node = doc?.getElementById('macro-board-basis');
  const head = root?.__aioMacroHead;
  if (!node || !head) return;
  const tally = root.__aioMacroTally;
  const count = (measure, value) => claim({ subject: 'macro-factors', measure, asOf: head.asOf, figures: [{ value, unit: 'count', label: '매크로 요인' }] });
  // 12/3 replay: "매크로 금리 경로 인상 반영. … 국면은 '물가 목표 위 · 속도 보류, 성장 견조, 연준 인상 국면'입니다." was a
  // fragment plus a three-clause name. One sentence, two numbers: the priced path and the tally; the regime name is the
  // quadrant's, right under it. The priced path is its own first sentence: the head rank holds one short sentence and
  // the tally reads as the lede (head-rank.js).
  const path = head.priced ? `채권 시장이 읽는 금리 경로는 ${head.priced.replace('반영', '쪽')}입니다. ` : '';
  // The tally names its burden rows ("10개 중 4개" said which four only on the list below it).
  const names = tally?.names?.length ? `(${tally.names.join('·')})` : '';
  const weigh = tally?.total ? say(`매크로 요인 {n} 중 {m}${names}가 증시에 부담입니다.`, { n: count('factors', tally.total), m: count('burden', tally.burden) }).text : '';
  // 발표 view: its own head — the next release and what it decides, no figure (consensus is not collected).
  const releases = doc.getElementById('page-macro')?.dataset?.view === 'releases' ? root.__aioMacroReleaseHead : '';
  // The second sentence is the quadrant's so-what (macro-read.js regime.plain): what the state means for stocks.
  const tail = head.plain ? ` ${head.plain}` : '';
  // The release that decides the priced path is the next crossroads (renderNextReleases sets it; the 다음 발표 block keeps
  // the outcome reading).
  const next = root.__aioMacroNext ? ` ${root.__aioMacroNext}` : '';
  node.textContent = head.text || releases || (path || weigh ? `${path}${weigh || '요인 집계는 아직입니다.'}${tail}${next}` : `국면은 '${head.verdict}'입니다.`);
  if (!node.__aioViewWatch) {
    node.__aioViewWatch = true;
    doc.addEventListener?.('aio:pageViewChanged', (event) => { if (event?.detail?.page === 'page-macro' || event?.detail?.page === 'macro') paintMacroHead(doc, root); });
  }
}

// 다음 발표 (DESIGN §4): the next three scheduled US releases from the 브리핑 schedule's own rows (briefing/schedule.js
// buildBriefingSchedule, eventWhen), so "다음" is one answer on both screens. A row still ahead today (that schedule's KST
// today flag) moves the block under the page head (v2-market.css).
// The stakes of each release follow the path the 2-year prices (rate-direction.js releaseStakes): with a hike priced the
// FOMC line asked "인하 속도" beside a head that said "금리 경로는 인상 쪽".
const OUTCOME_RELEASES = new Set(['us-nfp', 'us-cpi', 'us-pce', 'us-fomc']);
// The day part of a schedule `when` ("12/10(목) 04:00 KST" → "12/10(목)"); a `when` without one stays whole.
const dayOf = (when) => String(when || '').match(/^\d{1,2}\/\d{1,2}\([^)]*\)/)?.[0] || String(when || '');
/**
 * 발표's head, at most HEAD_MAX_CHARS whatever the date and the release name: the full time and name, else the day only,
 * else the name's first clause ("FOMC 금리 결정, 경제전망" → "FOMC 금리 결정"); a time the head dropped opens the next sentence.
 */
export function crossroadHead(when, name) {
  const short = String(name || '').split(',')[0].trim();
  const line = (at, what) => `${at ? `${at} ` : ''}${what} 발표가 다음 갈림길입니다.`;
  for (const [at, what] of [[when, name], [dayOf(when), name], [dayOf(when), short], ['', short]]) {
    if (!fitsHead(line(at, what))) continue;
    if (at === when) return line(at, what);
    const rest = at ? String(when).slice(at.length).trim() : String(when || '');
    return rest && !/미정/.test(rest) ? `${line(at, what)} 발표 시각은 ${rest}입니다.` : line(at, what);
  }
  return `${line('', short)} 발표 시각은 ${when}입니다.`;
}
function renderNextReleases(doc, root) {
  const host = doc.getElementById('macro-next-releases');
  if (!host) return;
  Promise.all([import('../../domain/briefing/schedule.js'), import('../../data/selectors/briefing-schedule-input.js'), import('../../domain/macro/rate-direction.js'), import('../../domain/macro/release-reading.js')]).then(([{ buildBriefingSchedule }, { briefingScheduleInput }, { fedPathRead, releaseStakes }, { leadReleaseReading, releaseInputsOf }]) => {
    const lean = fedPathRead(root._aioMacroHistory || null)?.lean || 'hold';
    const outcome = (row) => releaseStakes(row.id.split(':')[1], lean);
    // A label that already ends in 발표 ("FOMC 금리 결정, 경제전망 발표") is not followed by a second 발표.
    // The head names the release without its parts ("(비농업 고용·실업률)"): the card's first line under it keeps them,
    // and the head stays one short sentence (54 characters with them, 12/4).
    const releaseName = (label) => String(label || '').replace(/\s*\([^)]*\)/g, '').replace(/\s*발표$/, '');
    // A release of the last few days leads the 발표 head with its own reading (release-reading.js); the next crossroads after.
    const recent = leadReleaseReading(releaseInputsOf(root));
    const rows = buildBriefingSchedule({ ...briefingScheduleInput(root), days: 21 }).filter((row) => row.kind === 'macro' && !row.passed).slice(0, 3);
    host.hidden = !rows.length;
    host.classList.toggle('is-today', !!rows[0]?.today);
    if (!rows.length) { host.replaceChildren(); return; }
    const list = el(doc, 'ul', null, 'mx-next');
    for (const row of rows) {
      const item = el(doc, 'li', null, row.today ? 'is-today' : '');
      item.append(el(doc, 'span', row.when, 'mx-next__when'), el(doc, 'span', row.label));
      list.append(item);
    }
    const go = el(doc, 'button', '브리핑 일정에서 모두 보기 →', 'flow-next-link');
    go.type = 'button';
    Object.assign(go.dataset, { action: 'showPage', arg: 'briefing' });
    // The 발표 view's head: the next jobs or price release and which way each outcome pushes rates, direction only.
    const lead = rows.find((row) => OUTCOME_RELEASES.has(row.id.split(':')[1])) || null;
    // Dates on the face are Korean time with the weekday (the schedule row's own `when`, eventWhen).
    // The reading itself is the card's first line under it, so the head is the figures and the kind only.
    root.__aioMacroReleaseHead = recent ? recent.head : lead ? `${crossroadHead(lead.when, releaseName(lead.label))} ${outcome(lead)}` : '';
    // 요약's head ends on the same release, one short clause. It is the release that can move THIS screen's rate path, so it
    // wears this screen's name for it ("다음 갈림길"); "다음 확인" is only the day's one item (schedule.js nextCheckFact).
    root.__aioMacroNext = lead ? `${CROSSROAD_NAME}은 ${dayOf(lead.when)} ${releaseName(lead.label).split(',')[0]} 발표입니다.` : '';
    paintMacroHead(doc, root);
    const title = el(doc, 'h2', '다음 발표', 'briefing-h2');
    title.id = 'macro-next-releases-title';
    // One "다음" on 매크로: the release the 발표 view calls the 갈림길; an earlier one on the list is named after it.
    const first = rows[0];
    // What the crossroads decides for stocks in one clause (every outcome release moves the rate path).
    const said = lead ? `다음 갈림길은 ${lead.when} ${lead.label}입니다. ${outcome(lead)}${first !== lead ? ` 그 전에 ${withSubjectParticle(first.label)} 나옵니다.` : ''}`
      : `${first.today ? '오늘' : '다음'} 발표는 ${first.label}입니다.`;
    host.replaceChildren(title, el(doc, 'p', said, 'rates-curve-fact'), list, go);
  }).catch(() => {});
}

export function renderMacroBoard({ documentRef: doc, root }) {
  const host = doc?.getElementById('macro-board');
  if (!host) return null;
  const macroHistory = root._aioMacroHistory || null;
  const board = buildMacroBoard({ macro: root._aioServerMacro || null, releases: root.AIO_MACRO_CALENDAR?.releases || {}, schedules: root.AIO_MACRO_OFFICIAL_SCHEDULES || {}, macroHistory });
  readMarketRegime(root); // keeps the macro-history refresh request
  const interpretation = marketInterpretation(root); // The shared macro read (same as the branches)
  const { regime, macroRead: read } = interpretation;
  const path = policyPathOf(macroHistory, regime?.asOf || null);
  root.__aioMacroHead = { asOf: regime?.asOf || null, priced: path?.word || '', verdict: read?.regime?.verdict || '', plain: read?.regime?.plain || '', text: board.available && read?.axes?.length ? '' : serverDataWaitText(root) };
  paintMacroHead(doc, root);
  renderNextReleases(doc, root);
  renderRegime(doc, root, read);
  // Each factor's verdict is the head of its chapter (macro-chapters.js, which also fills #macro-axes with the list of
  // chapter heads); the quadrant keeps one raw-table fold of its own inputs (its open state survives repaints).
  const regimeHost = doc.getElementById('macro-regime');
  let raw = doc.getElementById('macro-raw');
  if (!raw && regimeHost) { raw = kindFold(doc, 'raw-table', '사분면 입력'); raw.id = 'macro-raw'; regimeHost.insertAdjacentElement('afterend', raw); }
  const rawBody = () => [regimeRaw(doc, read.regime)];
  if (raw) { raw.__aioRawBody = rawBody; if (raw.open) setFoldBody(raw, rawBody()); else if (!raw.__aioRawWait) { raw.__aioRawWait = true; raw.addEventListener('toggle', () => { if (raw.open) setFoldBody(raw, raw.__aioRawBody()); }); } }
  // The chain reads the inputs the interpretation's macro read was built from (buildMacroRead's), on this route only.
  const chain = buildMacroChain({ macro: root._aioServerMacro || null, macroHistory: interpretation.inputs?.macroHistory || null, regime: regime?.available ? regime : null, history: interpretation.inputs?.history || [] });
  root.__aioMacroChain = chain; // the topics read their oil and dollar words from it (macro-chapters.js)
  renderChain(doc, chain);
  // The S&P 500 earnings read (revision breadth, forward PER, equity risk premium) sits on 매크로, where the
  // real yield it is measured against is judged; the component owns its host (#index-earnings in the 매크로 shell).
  try { renderIndexEarnings({ documentRef: doc, root }); } catch (_) { /* the index earnings read never takes 매크로 down */ }
  // The release and leading-indicator cards are the raw numbers of the chapter each answers (macro-chapters.js
  // indicatorCards); their definitions stay in the page's method fold.
  const defs = [];
  const reopen = keepOpenFolds(host);
  for (const group of board.groups) defs.push([group.title, group.items.filter((item) => item.note).map((item) => [item.label, item.note])]);
  const groups = [];
  for (const group of buildLiquidityGrowthGroups(macroHistory)) {
    defs.push([group.title, [['묶음', group.fact], ...group.items.filter((item) => LIQUIDITY_DEFINITIONS.has(item.id) && item.reading).map((item) => [item.label, item.reading])]]);
    groups.push([group.id, group.title]);
  }
  host.replaceChildren();
  // 2026-10-14 (live review 4f): where this month sits in decades of history — a level, not a direction.
  const longRows = longHistoryRows(macroHistory?.long || null);
  if (longRows.length) {
    const section = el(doc, 'section', null, 'macro-group');
    section.dataset.group = 'long-history';
    // v57.79 (UI review): 실업률 · 근원 CPI · 10년물 · 2년물 also sit in the cards above (latest release or close) and on the
    // 금리 card (live close), so the same name showed three values. This block is the raw table of last completed months'
    // averages behind its basis chip, so the values do not read as a contradiction.
    const fold = kindFold(doc, 'raw-table', `수십 년 속 위치, ${longRows.length}개 지표`, () => { const grid = el(doc, 'div', null, 'macro-stat-grid');
      grid.append(...longRows.map((row) => statCard(doc, { label: row.label, valueText: row.valueText, lines: [row.monthText, row.positionText], series: row.series, unit: row.unit, format: (value) => `${value.toFixed(2)}${row.unit}`, status: row.stale ? 'stale' : 'observed', staleText: '이번 수집 실패, 직전 값', meta: 'FRED 월평균' })));
      return [grid]; });
    fold.classList.add('macro-long-fold');
    // The basis is a chip; why the numbers differ from the cards above is its hover.
    section.append(frameHead(doc, { title: '수십 년 속 지금 위치', level: 'h3', titleClass: 'macro-group-title', asOf: '지난달 월평균', asOfDetail: '위 카드(최신 발표값)나 금리 카드(최근 종가)와 시점이 달라 같은 지표도 숫자가 다를 수 있습니다.' }), fold);
    host.append(section);
  }
  reopen();
  renderCommodities(doc, root);
  defs.push(['유가, 금', COMMODITY_DEFS.map((row) => [...row])]);
  // The chapters (macro-chapters.js) under the quadrant, a lazy chunk.
  import('./macro-chapters.js').then(({ renderMacroChapters }) => renderMacroChapters({ documentRef: doc, root, events: latestMarketInterpretation(root)?.events || [] })).catch(() => {});
  paintMethod(doc.getElementById('macro-method'), () => macroMethodBody(doc, root, { read, chain, defs, groups }));
  renderNextSteps(doc, doc.getElementById('macro-next'), macroNextSteps(read)); // I04
  host.dataset.aioMacroBoardRenderer = 'native';
  return { board, read };
}

// The extended-lane cards whose `reading` is a fixed definition (the others assemble today's level and direction into a
// sentence, which the face no longer carries; their values and changes are on the cards).
const LIQUIDITY_DEFINITIONS = new Set(['jobOpenings', 'consumerSentiment', 'ppiFinalDemand', 'brent', 'natGas', 'copper', 'usdCny']);

// #macro-method: how the quadrant and each factor are read, the chain's thresholds, the earnings measures, every card's
// definition, and the links to each principle's library note. Built when the fold opens.
function macroMethodBody(doc, root, { read, chain, defs, groups }) {
  const levelLine = (RULES.inflation.missPct + MACRO_SIGNAL_RULES.inflationLevelBufferPp).toFixed(1);
  const nodes = [el(doc, 'p', '판정 기준은 관례와 연구에서 고른 검증 전 기준선입니다. 공식 발표는 발표월 기준, 시장 수치는 직전 미국장 종가 기준입니다.', 'ind-method__lead'),
    // P1506 / v58.80 (first-users bundle 2): the quadrant reads direction, the factor rows read level.
    methodSection(doc, '성장 × 물가 사분면', [`사분면은 성장·물가가 어느 쪽으로 움직이는지(물가는 3개월 속도), 요인별 판정은 지금 수준이 증시에 부담인지를 봅니다. 물가 속도가 둔화돼도 근원 PCE가 ${levelLine}% 이상이면 물가 요인은 부담으로 남고, 목표(${RULES.inflation.targetPct}%)보다 높지만 그 선 아래면 중립입니다.`, REGIME_CRITERIA, read.regime?.available ? null : read.regime?.decider]),
    ...read.axes.map((row) => axisMethod(doc, root, row)),
    methodSection(doc, '어떻게 연결되나', [...CHAIN_METHOD, chain?.legend || null]),
    methodSection(doc, 'S&P 500 이익 전망', INDEX_EARNINGS_METHOD),
    ...methodDefs(doc, defs),
    // The extended-lane groups whose principle is not already linked from a factor above (growth shares the factor's note).
    ...groups.filter(([id]) => !read.axes.some((row) => INDICATOR_NOTES[row.id]?.node && INDICATOR_NOTES[row.id].node === INDICATOR_NOTES[id]?.node))
      .map(([id, title]) => principleLink(doc, root, id, title))];
  return nodes.filter(Boolean);
}

// The Treasury par curve on a log-maturity axis (expert review M22: an evenly spaced axis drew 2→5 years as wide as
// 20→30 years and bent the curve's shape).
function curveSvg(doc, yields, previous = null) {
  const points = yields.filter((row) => row.value != null);
  // A phone scaled the 520×150 chart to about 100px tall with 8px labels; narrow screens get a taller frame.
  const narrow = Number(doc.defaultView?.innerWidth) > 0 && doc.defaultView.innerWidth < 600;
  const W = narrow ? 360 : 520;
  const H = narrow ? 200 : 150;
  const pad = { top: 18, right: 24, bottom: 34, left: 54 }; // Room between the lowest y label and the first tenor label
  const svg = doc.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('class', 'rates-curve');
  svg.setAttribute('role', 'img');
  svg.style.maxHeight = '220px'; // A wide desktop column scaled the 150-unit chart (and its text) to about 2x
  if (points.length < 2) { svg.setAttribute('aria-label', '수익률 곡선 자료 부족'); return svg; }
  const prevLabel = previous?.points?.length ? `, 1개월 전(${shortDate(previous.date)}): ${previous.points.map((row) => `${row.label} ${row.value.toFixed(2)}%`).join(', ')}` : '';
  svg.setAttribute('aria-label', `미 국채 수익률 곡선: ${points.map((row) => `${row.label} ${row.value.toFixed(2)}%`).join(', ')}${prevLabel}`);
  // v58.55 (5e): the dashed "1개월 전" curve shares the scale, so its points are part of the range.
  const prevById = new Map((previous?.points || []).map((row) => [row.id, row.value]));
  const values = [...points.map((row) => row.value), ...prevById.values()];
  const lo = Math.floor((Math.min(...values) - 0.1) * 10) / 10;
  const hi = Math.ceil((Math.max(...values) + 0.1) * 10) / 10;
  const logs = yields.map((row) => Math.log(row.years || 1));
  const lx0 = Math.min(...logs); const lx1 = Math.max(...logs);
  const x = (index) => pad.left + ((logs[index] - lx0) / ((lx1 - lx0) || 1)) * (W - pad.left - pad.right);
  const y = (value) => pad.top + (1 - (value - lo) / (hi - lo)) * (H - pad.top - pad.bottom);
  const add = (tag, attrs, text) => {
    const node = doc.createElementNS(SVG, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
    if (text != null) node.textContent = text;
    svg.append(node);
    return node;
  };
  [lo, (lo + hi) / 2, hi].forEach((value) => {
    add('line', { x1: pad.left, x2: W - pad.right, y1: y(value), y2: y(value), class: 'trend-chart-grid' });
    add('text', { x: pad.left - 6, y: y(value) + 4, 'text-anchor': 'end', class: 'trend-chart-axis' }, `${value.toFixed(1)}%`);
  });
  const prevPath = yields.map((row, index) => (prevById.has(row.id) ? `${x(index)},${y(prevById.get(row.id))}` : null)).filter(Boolean);
  if (prevPath.length >= 2) add('polyline', { points: prevPath.join(' '), class: 'rates-curve-prev' });
  const path = yields.map((row, index) => (row.value == null ? null : `${x(index)},${y(row.value)}`)).filter(Boolean).join(' ');
  add('polyline', { points: path, class: 'trend-chart-line' });
  // On the narrow frame 20년 sits ~24 units from 30년 and its labels ran into 10년/30년 once the chart drew at its
  // real height; a label too close to the one kept to its right is dropped (the dot stays, the value is in the row below).
  // With up to eleven tenors (1개월…30년) the short end is crowded on every width, so labels are
  // placed by priority — 30년·10년·2년·3개월·5년 first, then the rest where they fit. Every dot stays; every value is in
  // the row of tenors below the chart and in the chart's aria-label.
  const minGap = narrow ? 52 : 30; // narrow labels render ~45 units wide after the phone font floor
  const PRIORITY = ['dgs30', 'dgs10', 'dgs2', 'dgs3mo', 'dgs5', 'dgs1mo', 'dgs1', 'dgs20', 'dgs6mo', 'dgs7', 'dgs3'];
  const rank = (row) => { const at = PRIORITY.indexOf(row.id); return at < 0 ? PRIORITY.length : at; };
  const ANCHOR_TENORS = new Set(['dgs3mo', 'dgs2', 'dgs10', 'dgs30']);
  const labelled = new Set();
  yields.map((row, index) => ({ row, index })).sort((a, b) => rank(a.row) - rank(b.row)).forEach(({ index }) => {
    // On a phone the 1개월 label would sit against 3개월 (two-character Hangul labels), so only its dot is drawn there.
    if (narrow && yields[index].id === 'dgs1mo') return;
    // The axis names the four tenors a reader anchors on (3개월·2년·10년·30년); every tenor is in the raw table below.
    if (!ANCHOR_TENORS.has(yields[index].id)) return;
    if ([...labelled].every((other) => Math.abs(x(other) - x(index)) >= minGap)) labelled.add(index);
  });
  yields.forEach((row, index) => {
    // The last two tenors (20년·30년) sit 37 units apart; the narrow-screen label floor (responsive.css) turns them
    // away from each other instead of letting them touch. The classes do not change the drawn chart on their own.
    const edge = index === yields.length - 1 ? ' is-last' : index === yields.length - 2 ? ' is-penult' : '';
    // v57.91 (visual audit): the 20-year labels lean left of their point so they never meet the 30-year ones.
    const lean = index === yields.length - 2 ? { dx: -4, anchor: 'end' } : { dx: 0, anchor: 'middle' };
    if (labelled.has(index)) add('text', { x: x(index) + lean.dx, y: H - 6, 'text-anchor': lean.anchor, class: `trend-chart-axis rates-curve-tenor${edge}` }, row.label);
    if (row.value == null) return;
    add('circle', { cx: x(index), cy: y(row.value), r: 3.5, class: 'rates-curve-dot' });
    // The value sat on the dashed 1개월 전 curve where that curve ran just above the point (2년·3년·
    // 20년 on 10/30); there the label goes under the point instead.
    const prevY = prevById.has(row.id) ? y(prevById.get(row.id)) : null;
    const below = prevY != null && prevY < y(row.value) && y(row.value) - prevY <= (narrow ? 34 : 22);
    // v59.70 (coverage audit S9): under the point the solid line comes in from the lower neighbour (10년 4.91 and 2년 4.59
    // sat on it at 390px), so a label placed below leans to the side away from that neighbour.
    const lowerThan = (other) => other?.value != null && other.value < row.value;
    const higherThan = (other) => other?.value != null && other.value > row.value;
    // Above the point, the label leans away from a neighbour the line climbs to: at 390px the 10년 value sat centred on
    // the segment rising to 20년.
    const above = higherThan(yields[index + 1]) && !higherThan(yields[index - 1]) ? { dx: -6, anchor: 'end', dy: -8 }
      : higherThan(yields[index - 1]) && !higherThan(yields[index + 1]) ? { dx: 6, anchor: 'start', dy: -8 } : { ...lean, dy: -8 };
    // 20년 has 30년's label to its right, so it sits level with its point on the left, above the rising line.
    const side = !below ? above :edge === ' is-penult' && lowerThan(yields[index - 1]) ? { dx: -8, anchor: 'end', dy: 4 }
      : edge ? { ...lean, dy: 16 } : lowerThan(yields[index - 1]) ? { dx: 6, anchor: 'start', dy: 16 } : lowerThan(yields[index + 1]) ? { dx: -6, anchor: 'end', dy: 16 } : { ...lean, dy: 16 };
    // One face value: the 10-year's (the other tenors' values are the raw table's and the chart's aria-label).
    if (labelled.has(index) && row.id === 'dgs10') add('text', { x: x(index) + side.dx, y: y(row.value) + side.dy, 'text-anchor': side.anchor, class: 'rates-curve-label' }, row.value.toFixed(2));
  });
  // v59.70 (render hotfix): a value label that lands on an axis or tenor label moves vertically clear (svg-label-dodge.js);
  // on 11/3 the 1개월 4.03 label sat on the 3.9% axis label at every desktop width.
  if (typeof svg.querySelectorAll === 'function') dodgeSvgLabels({ fixed: [...svg.querySelectorAll('.trend-chart-axis')], movable: [...svg.querySelectorAll('.rates-curve-label')], fontSize: narrow ? 15 : 12 });
  return svg;
}

// v58.55 (5e): legend for the two curves — the official cut's date and the dashed line one month (21 sessions) earlier.
// Tenors without collected history are named as 수집 대기 rather than drawn from a guess.
function curveLegend(doc, t) {
  const legend = el(doc, 'div', null, 'rates-curve-legend');
  if (t.asOf) legend.append(el(doc, 'span', shortDate(t.asOf), 'rates-curve-key is-now'));
  const prev = t.previous;
  if (prev) {
    const key = el(doc, 'span', `1개월 전, ${shortDate(prev.date)}`, 'rates-curve-key is-prev');
    key.title = `${prev.date} FRED H.15 국채 고정만기 금리(미 재무부 공식 곡선과 같은 값) — 이날과 오늘 모두 값이 있는 만기만 잇습니다.`;
    legend.append(key);
    if (prev.pending.length) legend.append(el(doc, 'span', `${prev.pending.join('·')} 1개월 전 값 수집 대기`, 'rates-curve-key is-pending'));
  } else if (t.asOf) {
    legend.append(el(doc, 'span', '1개월 전 곡선 수집 대기', 'rates-curve-key is-pending'));
  }
  // A short/middle tenor with no value on the official cut's date is named, not drawn from another day.
  if (t.pendingTenors?.length) legend.append(el(doc, 'span', `${t.pendingTenors.join('·')} 수집 대기`, 'rates-curve-key is-pending'));
  return legend;
}

// A card's definition is in #rates-method (FX_DEFS), not under the chart.
// What a clear 20-session yen move means for a Korean holder, one clause (the won's meaning is the 원화 split's above).
const FX_MOVE_LINE_PCT = 1;
export function fxMeaning(card) {
  if (card?.id !== 'usdjpy' || !Number.isFinite(card.change20) || Math.abs(card.change20) < FX_MOVE_LINE_PCT) return null;
  return card.change20 > 0 ? '엔 약세가 이어지면 일본 수출 기업과 겨루는 한국 수출주에 부담인 편입니다.'
    : '엔 강세가 빠르면 싼 엔화로 빌려 산 자산을 되파는 흐름이 생길 수 있습니다.';
}

function trendCard(doc, { id, title, valueText, chip, chipOff, lines, series, format }) {
  const box = el(doc, 'section', null, 'trend-card');
  box.dataset.metric = id;
  const head = el(doc, 'div', null, 'trend-card-head');
  head.append(el(doc, 'h3', title, 'trend-card-title'), el(doc, 'span', valueText, 'trend-card-value'));
  box.append(head);
  const tags = el(doc, 'div', null, 'trend-card-tags');
  if (chip && (chipOff || !repeatsPageClose(chip))) tags.append(el(doc, 'span', chip, `basis-chip${chipOff ? ' is-off' : ''}`)); // one date per page
  box.append(tags);
  lines.filter(Boolean).forEach((line) => box.append(el(doc, 'div', line, 'trend-card-change')));
  box.append(createTrendChart(doc, { series, format, label: title }));
  return box;
}

export function renderRatesFxBoard({ documentRef: doc, root }) {
  const page = doc?.getElementById('page-fxbond');
  if (!page) return null;
  const model = buildRatesFx({ macro: root._aioServerMacro || null, history: root._aioHistory || [], macroHistory: root._aioMacroHistory || null });
  const set = (id, text) => { const node = doc.getElementById(id); if (node) node.textContent = text; return node; };
  const t = model.treasury;
  root.__aioRatesAxes = [];
  // The equity-impact axes for this tab — policy from the 매크로 read, the rest shared with 시장 상태.
  const axesHost = doc.getElementById('rates-axes');
  readMarketRegime(root); // keeps the macro-history refresh request
  const { regime, macroRead: read } = marketInterpretation(root); // The shared macro read
  if (axesHost) {
    // Only the FX axis is unique to this tab (the 시장 상태 row with its shared headline, macro-read.js koreaHead); the other
    // four are on the 매크로 six-axis board.
    const rows = [regime.available && read.koreaHead && { ...read.koreaHead, link: KOREA_AXIS_LINK }].filter(Boolean);
    axesHost.classList.add('regime-quality-board');
    // Its rule (the band edges) is the method fold's and its thresholds the raw table's; the face keeps state and value.
    axesHost.replaceChildren(...rows.map((row) => axisRow(doc, row, root, { flip: false })));
    // The FX factor's observations are its raw table, under the row.
    let raw = doc.getElementById('rates-axes-raw');
    if (!raw) { raw = kindFold(doc, 'raw-table', '원·엔 관측값'); raw.id = 'rates-axes-raw'; axesHost.insertAdjacentElement('afterend', raw); }
    // The won and yen rate differentials (OECD monthly 10-year yields) are rows of the same raw table.
    const gaps = [['usdkrw', '미·한 금리차'], ['usdjpy', '미·일 금리차']].map(([id, label]) => [label, differentialLine(model.differentials?.[id], id)]).filter(([, text]) => text);
    setFoldBody(raw, rows.map((row) => axisRawGroup(doc, row, gaps)));
    raw.hidden = !rows.length;
    root.__aioRatesAxes = rows;
  }
  // One date per page: the topbar names the close; the header and the curve note speak only for a different day.
  set('rates-basis', model.basis ? otherCloseLabel(model.basis, undefined, undefined, root?._aioHistory) : historyWaitText(root));

  // 1. Treasury curve — the official cut's date shows only when it is not the topbar's close (a lagging fixing).
  const onPageClose = !!t.asOf && isPageClose(t.asOf);
  // One basis line per block: the curve's own cut (the page subtitle names a close still arriving).
  // The series note (the official cut's 10-year against the market close) is the basis line's hover.
  const curveNote = curveBasisNote(t, model.ten, { onPageClose });
  const basisNode = set('rates-curve-basis', curveNote.split(' · ')[0]);
  if (basisNode) basisNode.title = curveNote;
  // 금리 view headline (DESIGN §4): the story tie (screen-tie.js fxbondState) placed before the curve title is the head —
  // the 10-year's own session first when the market-day ledger's fact is unusual. Its ledger is requested here; its
  // landing repaints the route. The 자산군 view's head reads the same ledger (24-hour assets).
  if (!root?.[MARKET_DAY.key]) refreshSharedArtifact(root, MARKET_DAY).catch(() => {});
  const yieldRow = doc.getElementById('rates-yields');
  if (yieldRow) {
    yieldRow.replaceChildren(...t.yields.map((row) => {
      const cell = el(doc, 'div', null, 'rates-yield');
      if (row.derived) cell.title = '같은 날 10년물에서 10년–3개월 금리차를 빼서 구한 값';
      else if (row.source === 'fred') cell.title = `${row.asOf} FRED H.15 국채 고정만기 금리 — 미 재무부 공식 곡선과 같은 값입니다.`;
      else if (row.id === 'dgs10' && t.basisLabel) cell.title = `${t.basisLabel}의 변화입니다. 시장 상태의 10년물 '5일' 변화는 일별 시장 종가 기준이라 기준일이 다를 수 있습니다.`;
      cell.append(el(doc, 'span', row.label, 'rates-yield-label'), el(doc, 'span', row.value == null ? '—' : `${row.value.toFixed(2)}%`, 'rates-yield-value'));
      // The face's unit is %p (DESIGN §6.1-5); the raw tables keep bp.
      const changes = [row.day == null ? null : `1일 ${signed(row.day, 2, '%p')}`, row.week == null ? null : `1주 ${signed(row.week, 2, '%p')}`].filter(Boolean);
      for (const change of changes) cell.append(el(doc, 'span', change, 'rates-yield-change'));
      return cell;
    }));
    // Which end of the curve moved this week: one bar per tenor on one scale, short end first.
    const moves = signedBarList(doc, t.yields.filter((row) => row.week != null).map((row) => ({ label: row.label, value: row.week })), { title: '만기별 1주 변화', unit: '%p', digits: 2, floor: 0.1 });
    doc.getElementById('rates-yield-moves')?.remove();
    if (moves) { moves.id = 'rates-yield-moves'; yieldRow.after(moves); }
  }
  const curveHost = doc.getElementById('rates-curve');
  if (curveHost) curveHost.replaceChildren(curveLegend(doc, t), curveSvg(doc, t.yields, t.previous));
  const spreads = doc.getElementById('rates-spreads');
  if (spreads) {
    spreads.replaceChildren(...t.curve.map((row) => {
      const item = el(doc, 'div', null, 'rates-spread');
      item.append(el(doc, 'span', `${row.label} (${row.legs})`, 'rates-spread-label'), el(doc, 'span', row.value == null ? '—' : `${signed(row.value, 2, '%p')}`, 'rates-spread-value'));
      return item;
    }));
  }
  // The face says how the curve moved (its shape word and an inversion that ended); the spread values, the 10-year minus
  // 3-month spread (the New York Fed recession model's) and each leg's 20-session change are the raw table under it.
  const d = t.dynamics;
  // The shape word with what it says about the market (its reading's first sentence, "추가 긴축 기대가 단기금리를 끌어올리는
  // 모양입니다"), so the jargon is not left without its meaning.
  const meaning = d?.reading ? String(d.reading).split(/(?<=다\.)\s/)[0] : '';
  set('rates-curve-fact', d ? [`곡선 움직임: ${d.label}.`, meaning, d.uninversionText, d.uninversion3mText].filter(Boolean).join(' ') : t.fact);
  const t10y3m = seriesOf(root._aioMacroHistory, 't10y3m');
  const last3m = t10y3m[t10y3m.length - 1] || null;
  set('rates-spread-3m', [d ? t.fact : null, last3m ? `10년–3개월 금리차 ${signed(last3m.value, 2, '%p')} (${shortDate(last3m.date)}).` : null, d?.fact].filter(Boolean).join(' '));
  // The driver the macro scenarios share, after the curve it reads (a lazy chunk: the 금리 view only).
  import('./rate-hub.js').then(({ renderRateHub }) => renderRateHub({ documentRef: doc, root })).catch(() => {});

  // 2. Real yield, breakeven, credit. Each card's definition goes to #rates-method (defs).
  const levels = doc.getElementById('rates-levels');
  const defs = [['실질금리, 기대인플레이션, 기간 프리미엄, 채권 변동성', model.real.filter((row) => row.note).map((row) => [row.label, row.note])]];
  if (levels) {
    // Each level card carries its one-year daily line from the FRED history (text + picture).
    // The two yield cards (rates-fx.js model.real). v58.75 (persona review): the high-yield spread card was the fourth copy
    // of the same series and left; the spread's face is 시장 상태's credit axis (spreadFace), so no branch here prints one.
    const historyField = { realYield10: 'realYield10', breakeven10: 'breakeven10' };
    levels.replaceChildren(...model.real.map((row) => {
      const full = seriesOf(root._aioMacroHistory, historyField[row.id]);
      const daily = full.slice(-260);
      const year = yearChange(full);
      return statCard(doc, {
        label: row.label,
        valueText: row.valueText,
        lines: [row.weekText, year == null ? null : `1년 전보다 ${signed(year, 2, '%p')}`],
        meta: row.asOf ? shortDate(row.asOf) : null,
        status: row.value == null ? 'missing' : row.stale ? 'stale' : 'observed',
        series: daily.length >= 20 ? daily : null,
        unit: '%'
      });
    }));
    // The share of the 10-year yield that is compensation for holding duration rather than the
    // expected path of short rates — a model estimate, shown only once the FRED series has arrived.
    const premiumFull = seriesOf(root._aioMacroHistory, 'termPremium10');
    const premium = premiumFull.slice(-260);
    const lastPremium = premium[premium.length - 1] || null;
    if (lastPremium) {
      const back63 = observationSessionsBack(premium, 63); // 63 sessions, not 63 rows
      const year = yearChange(premiumFull);
      const ageDays = (Date.now() - Date.parse(`${lastPremium.date}T00:00:00Z`)) / 86400000;
      const premiumLag = alignInput(lastPremium.date, model.basis).lag;
      levels.append(statCard(doc, {
        label: '10년 기간 프리미엄(장기채를 오래 들고 있는 대가)', // The model is named in the meta (Kim-Wright), not the title
        valueText: `${signedNumber(lastPremium.value, 2)}%`,
        // The 10-year's face value is the curve's alone; its split on the model's date is the 10년물 분해 fold's.
        lines: [back63 ? `3개월 ${signed(lastPremium.value - back63.value, 2, '%p')}` : null, year == null ? null : `1년 전보다 ${signed(year, 2, '%p')}`],
        meta: [shortDate(lastPremium.date), premiumLag ? `${premiumLag}거래일 전` : null, 'FRED THREEFYTP10 (연준 이사회 Kim-Wright 모형)'].filter(Boolean).join(', '),
        status: ageDays > 30 ? 'stale' : 'observed',
        series: premium.length >= 20 ? premium : null,
        unit: '%'
      }));
      defs[0][1].push(['10년 기간 프리미엄', '10년 금리 가운데 앞으로의 단기금리 예상이 아니라 오래 묶어 두는 위험에 대한 보상으로 추정되는 부분입니다. 관측값이 아닌 모형 추정치(연준 이사회 Kim-Wright)이고, 뉴욕 연준 ACM 등 다른 모형과는 수준이 다릅니다.']);
    }
  }

  if (levels) {
    const bond = volatilityChapter(root._aioHistory || [])?.bond || null;
    const moveSeries = buildCloseSeries(root._aioHistory || [], 'move', { through: model.basis });
    if (bond) {
      levels.append(statCard(doc, {
        label: '채권 변동성 (MOVE)',
        valueText: bond.now.toFixed(1),
        lines: [bond.change20 == null ? null : `20거래일 ${signed(bond.change20, 1, '%')}`, `1년 기록의 ${bond.pct}% 위치 (중앙값 ${bond.p50.toFixed(0)})`],
        meta: [shortDate(bond.to), 'ICE BofA MOVE 지수'].join(', '),
        status: 'observed',
        series: moveSeries.length >= 20 ? moveSeries.slice(-260) : null,
        unit: null,
        format: (value) => value.toFixed(0)
      }));
      defs[0][1].push(['채권 변동성 (MOVE)', '미 국채 옵션에 매겨진 앞으로 한 달 금리 변동 폭(bp)입니다. 채권의 VIX로, 높을수록 금리 경로가 불확실하고 주식 할인율도 흔들립니다.']);
    }
  }

  // 3. Dollar, won and yen on the close basis. v59.51: the 10-year's six-month close chart left — it is
  // the 시장 상태 rates-axis series, and the official curve above carries today's level and 1-day/1-week moves.
  const grid = doc.getElementById('rates-fx-grid');
  if (grid) {
    grid.replaceChildren(...model.fx.map((card) => {
        const align = alignInput(card.asOf, model.basis);
        return trendCard(doc, {
          id: card.id,
          title: card.label,
          valueText: card.available ? card.valueText : '—',
          chip: card.available ? `${alignmentLabel(align)} 종가` : null,
          chipOff: align.status !== 'aligned',
          // The day change here is close-to-close on the FX trading day (New York evening); the live quote strip's
          // 전일 대비 is measured from the 08:00 KST cut, so the two can differ and the line says which this is.
          // v59.70 (re-review N3): one precision on the card, and a direction word only for a change that is not 0.0% as shown.
          // v59.75 (macro audit 11/7): the yen and won cards carry their rate-differential driver (OECD monthly 10-year yields),
          // as figures; the sentence that read the gap against the currency's move is not drawn.
          // The card's value is its dated close (the chip says M/D 종가); a quote newer than that close is its own line with
          // its moment and the 08:00 KST cut change (fxLiveLine), never mixed into the close figure.
          lines: card.available ? [[card.day == null ? null : `직전 거래일 종가 대비 ${signed(card.day, 1, '%')}`, card.change20 == null ? null : `20거래일 ${signed(card.change20, 1, '%')}${fxSideWord(card.id, card.change20)}`].filter(Boolean).join(', '), fxLiveLine(card.id, root?._liveData?.[FX_QUOTE_SYMBOL[card.id]], card.asOf), fxMeaning(card)] : ['기록 수집 중'],
          series: card.series,
          format: (value) => `${value.toFixed(card.digits === 1 ? 0 : 1)}${card.unit || ''}`
        });
      }));
    defs.push(['달러, 원화, 엔화', FX_DEFS]);
  }
  // The won split into the dollar's share and Korea's share heads the FX charts (a lazy chunk).
  import('./krw-read.js').then(({ renderKrwRead }) => renderKrwRead({ documentRef: doc, root })).catch(() => {});
  renderRateStrip(doc, root);
  renderErpLine(doc, root);
  renderAssetPerformance(doc, root, model.basis);
  syncOtherCurrencyNote(doc, root);
  paintMethod(doc.getElementById('rates-method'), () => ratesMethodBody(doc, root, { defs }));
  renderNextSteps(doc, doc.getElementById('fxbond-next'), ratesNextSteps({ read, carry: model.carry })); // I04
  page.dataset.aioRatesBoardRenderer = 'native';
  return model;
}

const KOREA_AXIS_LINK = '원화가 약해지면 외국인이 한국 주식을 팔 유인이 커지고 수입 물가가 오릅니다. 엔화가 짧은 기간에 급등하면 엔으로 빌려 투자한 자금(엔 캐리)이 청산되며 전 세계 위험자산이 함께 흔들릴 수 있습니다.';
const FX_DEFS = Object.freeze([
  ['달러 지수', '주요 6개 통화 대비 달러 가치입니다.'],
  ['원/달러', '원/달러가 오르면 원화 약세입니다. 일별 값은 뉴욕 외환 거래일 마감 무렵 종가라, 실시간 시세의 전일 대비(한국 시간 오전 8시 기준)와 기준 시각이 다릅니다.'],
  ['금리차', '미·일, 미·한 10년 금리차는 OECD 장기금리 월평균의 차이입니다. 금리차가 벌어지면 달러를 들고 있을 유인이 커지는 쪽입니다.']
]);
// A rate differential as figures: the latest monthly gap, its change since the comparison month, and the currency over it.
function differentialLine(d, id) {
  if (!d) return null;
  const pair = id === 'usdjpy' ? '엔/달러' : '원/달러';
  return [`${d.name} 10년 금리차 ${d.value.toFixed(2)}%p(${d.month.slice(0, 4)}년 ${Number(d.month.slice(5))}월 월평균)`,
    d.change != null && d.start ? `${Number(d.start.slice(5))}월 이후 ${signed(d.change, 2, '%p')}` : null,
    d.fxChange != null ? `같은 기간 ${pair} ${signed(d.fxChange, 1, '%')}` : null].filter(Boolean).join(', ');
}
// The curve card's spread and why it is not a timing tool; what the curve shapes mean is the library's E2 lesson.
const CURVE_METHOD = Object.freeze([
  '곡선 카드의 10년–3개월 금리차는 뉴욕 연준의 침체 확률 모형이 쓰는 금리차입니다. 역전 뒤 경기침체까지의 시차가 일정하지 않아 시점 판단에는 쓰지 않습니다.'
]);
const ASSET_METHOD = Object.freeze([
  '수익률 — 각 자산의 일별 종가로 계산한 가격 변화이며 배당·이자는 넣지 않았습니다. 1개월은 21거래일, 3개월은 63거래일 전 종가 대비이고, 코스피는 한국 거래일 기준입니다. 원/달러와 달러 지수는 환율이라 가장 강한·약한 자산 비교에서 뺐습니다.',
  `평소 관계 — 유가와 금리는 같이, 금리와 주식은 반대로, 주가가 내릴 때 장기채·금·달러는 오르는 경향입니다. 두 자산이 모두 기준 이상 움직이고 방향이 평소와 반대일 때만 적습니다. 경향이지 법칙이나 예측이 아닙니다.`,
  `주식·채권 상관의 부호 — 60거래일 상관이 ±${correlationFlatBand(60).toFixed(2)} 안이면 표본 오차(1/√60의 2배) 안이라 부호를 말하지 않습니다. 시장 상태와 같은 기준입니다.`
]);
// #rates-method: the curve card's spread, the FX factor, the 10-year split and the Taylor rule, the equity risk premium,
// every card's definition and the asset table's rules, each with the link to its principle in the research library.
function ratesMethodBody(doc, root, { defs }) {
  const taylor = taylorRule({ macroHistory: root?._aioMacroHistory || null, macro: root?._aioServerMacro || null, rStar: root?.__aioTaylorRStar });
  return [el(doc, 'p', '판정 기준은 관례와 연구에서 고른 검증 전 기준선입니다. 시장 수치는 직전 미국장 종가, 공식 곡선은 미 재무부 고시일 기준입니다.', 'ind-method__lead'),
    methodSection(doc, '수익률 곡선', CURVE_METHOD, [principleLink(doc, root, 'curve', '수익률 곡선')]),
    ...(root?.__aioRatesAxes || []).map((row) => axisMethod(doc, root, row)),
    methodSection(doc, '10년물 분해', ['명목 10년물 ≈ 10년 실질금리(TIPS) + 기대 인플레이션(BEI). 세 값이 모두 있는 가장 최근 관측일 기준이고, 화면의 10년물 시장 종가와는 날짜와 계열이 달라 값이 조금 다를 수 있습니다. 근거: Fisher 1930.']),
    methodSection(doc, '테일러 준칙', taylorMethod(taylor)),
    methodSection(doc, '주식위험프리미엄', ['S&P 500 선행 이익수익률에서 10년 실질금리를 뺀 값입니다. 실질금리가 오르면 같은 이익에서 이 차이가 줄어듭니다.']),
    ...methodDefs(doc, defs),
    methodSection(doc, '자산군 성과', ASSET_METHOD, [principleLink(doc, root, 'assets', '달러·금·현금')])];
}

// v58.75 (persona review): an asset allocator reads rates and FX against what the asset classes did. One line (the
// strongest and weakest of the investable rows over 3 months, and the stock-bond correlation), the S&P 500–TLT 60-session
// correlation line over the record the TLT series has, and a 1M/3M/YTD table from the daily closes in history.json.
const ASSET_ROWS = Object.freeze([
  ['spx', 'S&P 500', true], ['ndx', '나스닥 100', true], ['rut', '러셀 2000', true], ['rsp', 'S&P 500 동일가중 (RSP)', true],
  ['tlt', '미 장기채 (TLT)', true], ['gold', '금', true], ['dxy', '달러 지수', false], ['wti', 'WTI 원유', true],
  ['kospi', '한국 코스피', true], ['btc', '비트코인', true], ['usdkrw', '한국 원/달러 (오르면 원화 약세)', false]
]);

// What the strongest and weakest asset's kinds say for stocks: the 자산군 head's second clause (a head that named two
// assets with no meaning read as a ranking, 12/3 replay).
const ASSET_KIND = Object.freeze({ spx: 'stock', ndx: 'stock', rut: 'stock', rsp: 'stock', kospi: 'stock', tlt: 'safe', gold: 'safe', btc: 'crypto', wti: 'oil' });
// The ranking is a fact; what it means for stocks is the app's reading and says so (value-bands APP_READING).
export function assetsMeaning(strong, weak) {
  const a = ASSET_KIND[strong], b = ASSET_KIND[weak];
  const reading = a === 'safe' ? '안전자산이 수익률을 주도해 위험 회피 심리가 우세했던 것으로 보입니다'
    : a === 'crypto' ? '가장 투기적인 자산이 앞서, 위험을 지려는 돈이 많은 구간입니다'
      : a === 'stock' && b === 'crypto' ? '주식은 버티지만 가장 투기적인 자산부터 빠져, 위험 선호가 넓게 살아나지 못한 구간입니다'
        : a === 'stock' && b === 'safe' ? '주식이 앞서고 안전자산이 뒤처져, 돈이 위험을 지는 쪽으로 움직였습니다'
          : a === 'oil' ? '원유가 앞서 물가 부담이 금리를 통해 주식에 번질 수 있는 구간입니다' : '';
  return reading ? `${APP_READING}: ${reading}` : '';
}

// The open question the same strongest/weakest pair leaves: what would change the head's reading next.
export function assetsWatch(strong, weak) {
  const a = ASSET_KIND[strong], b = ASSET_KIND[weak];
  if (a === 'safe') return '안전자산으로 쏠린 돈이 주식으로 돌아오는지';
  if (a === 'crypto') return '투기 자산의 강세가 주식 전반으로 넓어지는지';
  if (a === 'stock' && b === 'crypto') return '투기 자산의 약세가 주식으로 번지는지';
  if (a === 'stock' && b === 'safe') return '위험 자산 쪽으로 간 돈이 이어지는지';
  if (a === 'oil') return '유가 상승이 금리로 옮겨 가는지';
  return '';
}

// A 24-hour asset's move since the page's close, when the market-day ledger holds its live observation (facts.js
// liveObservations: basis 'live'); the ledger owns the figure and its z against a usual day.
export function liveAssetMove(day, asset, basis) {
  const fact = dayFactOf(day, asset, basis);
  return fact?.basis === 'live' && Number.isFinite(fact.change) && fact.observedAt ? fact : null;
}

/** 자산군 view head: a 24-hour asset's live move leads when it is the day's unusual one (the rates tab's |z| rule). */
export function assetsLeadLine(move, nowMs = Date.now()) {
  if (!move || !Number.isFinite(move.z) || Math.abs(move.z) < RATE_DAY_LEAD_Z) return '';
  // "지금" only while the observation is inside the ledger's age limit (live-basis.js); past it the time is named.
  const live = liveBasis(move, nowMs);
  return `${move.label || '비트코인'}이 ${live.close} ${live.fresh ? '지금' : `${live.at} 관측`} ${signed(move.change, 1, '%')}로, 평소 하루 변동의 ${Math.abs(move.z).toFixed(1)}배입니다.`;
}
/**
 * 자산군 head's first sentence (DESIGN §4: the day's event before the ranking): the bitcoin live move when it leads,
 * else the asset row whose session close moved most against its usual day (|z| at the rates tab's lead line).
 * No unusual move → '' (the ranking alone heads the view).
 */
export function assetsDayLine(day, basis, nowMs = Date.now()) {
  // The move's reason comes from the ledger the way 브리핑's 왜 row says it (move-reason.js factReasonSaid): 12/4 the head
  // gave bitcoin's -14.0% without the 암호화폐 보안 우려 report the ledger links to it.
  const liveMove = liveAssetMove(day, 'btc', basis);
  const live = assetsLeadLine(liveMove, nowMs);
  if (live) return [live, factReasonSaid(day, liveMove)].filter(Boolean).join(' ');
  const moves = Object.keys(ASSET_KIND).map((asset) => dayFactOf(day, asset, basis)).filter((fact) => fact && fact.basis !== 'live'
    && Number.isFinite(fact.change) && Number.isFinite(fact.z) && Math.abs(fact.z) >= RATE_DAY_LEAD_Z).sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
  const top = moves[0];
  if (!top) return '';
  return [`${withSubjectParticle(top.label || top.asset)} ${shortDate(top.date)} 하루 ${signed(top.change, 1, '%')}로, 평소 하루 변동의 ${Math.abs(top.z).toFixed(1)}배입니다.`, factReasonSaid(day, top) || headlineReasonSaid(day, top)].filter(Boolean).join(' ');
}
// Without a ledger cause linked to the move, the reason the session's headlines about that asset gave, said as theirs
// (news-head.js reportedCause; 12/11 WTI -6.1% stood with no why while "유가, … 퇴진으로 하락" led the wires).
const HEADLINE_SUBJECT_OF = Object.freeze({ spx: 'index', ndx: 'index', rut: 'index', rsp: 'index', wti: 'wti', gold: 'gold', btc: 'btc', tlt: 'tlt', kospi: 'kospi' });
function headlineReasonSaid(day, fact) {
  const subject = HEADLINE_SUBJECT_OF[fact?.asset];
  if (!subject) return '';
  return reportedCauseSaid(reportedCause(day, fact.date, { subject, change: fact.change }), subject === 'index' ? '지수 기사 제목' : '기사 제목').text;
}
const CORR_WINDOW = 60;

export function buildAssetPerformance(history = [], basis = closeBasis(history), nowMs = Date.now()) {
  const year = String(basis || '').slice(0, 4);
  const rows = ASSET_ROWS.map(([field, label, investable]) => {
    // The KOSPI row ends at its own KRX close (fieldThrough); the US basis cut it at 11/30 beside the 12/1 원·엔 table.
    const series = buildCloseSeries(history, field, { through: fieldThrough(field, basis, nowMs) });
    const last = series.at(-1) || null;
    if (!last) return { field, label, investable, last: null, m1: null, m3: null, ytd: null, ytdFrom: null };
    const market = closeSessionMarket(field) || 'US';
    const back = (n) => { const point = sessionPointBack(series, n, market); return point ? (last.value / point.value - 1) * 100 : null; };
    const prevYear = year ? series.filter((point) => point.date < `${year}-01-01`).at(-1) : null;
    return { field, label, investable, last, m1: back(MARKET_WINDOWS.month), m3: back(MARKET_WINDOWS.quarter), ytd: prevYear ? (last.value / prevYear.value - 1) * 100 : null, ytdFrom: prevYear?.date || null };
  });
  // Daily simple returns on the dates both US closes exist, then a trailing 60-session Pearson correlation.
  const spx = buildCloseSeries(history, 'spx', { through: basis });
  const tltBy = new Map(buildCloseSeries(history, 'tlt', { through: basis }).map((point) => [point.date, point.value]));
  const joint = spx.filter((point) => tltBy.has(point.date)).map((point) => ({ date: point.date, a: point.value, b: tltBy.get(point.date) }));
  const returns = joint.slice(1).map((point, i) => ({ date: point.date, a: point.a / joint[i].a - 1, b: point.b / joint[i].b - 1 }));
  const corr = [];
  for (let i = CORR_WINDOW - 1; i < returns.length; i += 1) {
    const win = returns.slice(i - CORR_WINDOW + 1, i + 1);
    const value = pearson(win.map((row) => row.a), win.map((row) => row.b));
    if (value != null) corr.push({ date: returns[i].date, value: Number(value.toFixed(3)) });
  }
  return { basis, rows, corr, corrFrom: joint[0]?.date || null, jointSessions: joint.length };
}

// The one cross-asset block (cross-asset-breaks.js): each named verdict is a card with its state word and the legs it read;
// the named shapes not met share one muted line, and when no usual relation broke one muted line names the assets checked.
// The state words that are market jargon carry a plain gloss on the face (DESIGN §6-5: no term without a gloss).
const RELATION_GLOSS = Object.freeze({
  'real-rate': '물가를 뺀 금리가 올라 주식·금·채권이 함께 눌리는 장', 'cash-dash': '무엇이든 팔아 현금을 쥐는 장',
  'carry-unwind': '싼 엔화로 빌려 산 자산을 되파는 흐름', 'trust-steepening': '장기 금리만 올라 미국 국채 신뢰가 흔들리는 모습',
  'bond-cushion': '주식이 빠질 때 장기채가 올라 받쳐 줌', 'tightening-cycle': '금리를 올리는 국면의 시작',
  'easing-accepted': '금리 인하를 시장이 받아들임', haven: '안전자산으로 피하는 장', easing: '금리 인하 기대가 커지는 장' });

function relationsBlock(doc, relations, chain = null) {
  const title = el(doc, 'h3', `자산 간 관계 — ${relations.window}거래일`, 'xr-h4');
  title.title = '종가 변화 기준 — 각 관계의 정의는 계산 방법에 있습니다.';
  if (!relations.available) return [title, el(doc, 'p', '자산별 종가 기록 없음', 'xr-path-evidence')];
  const named = namedRelations(relations);
  const list = el(doc, 'ul', null, 'xr-paths');
  for (const item of named) {
    // The standard card surface (a green outline here matched no other card on the screen).
    const row = el(doc, 'li', null, 'xr-path');
    row.dataset.crossRelation = item.id;
    row.append(el(doc, 'b', item.name || item.label, 'xr-path-label'));
    // The plain words first, the market name in brackets ("물가를 뺀 금리가 올라 … 눌리는 장(실질금리 장세)").
    if (item.name) row.append(el(doc, 'span', ` ${RELATION_GLOSS[item.state] ? `${RELATION_GLOSS[item.state]}(${item.word})` : item.word}`, 'xr-path-state'));
    // Oil down with rates up is the transmission chain's question: this row keeps its own legs and quotes 매크로's
    // conclusion in one labelled link line (the chain's lead sentence stands on 매크로 alone).
    const said = crossAssetLegsText(item.legs);
    if (said) row.append(el(doc, 'p', faceUnits(said), 'xr-path-evidence'));
    if (item.id === 'oil-down-rates-up' && chain?.cite) {
      const cite = el(doc, 'button', `매크로의 읽기: ${chain.cite} →`, 'flow-next-link');
      cite.type = 'button';
      Object.assign(cite.dataset, { action: 'showPage', arg: 'macro' });
      cite.dataset.quote = 'macro-chain';
      row.append(cite);
    }
    list.append(row);
  }
  // A shape not met is not drawn (its "아님" word was a could-not-classify marker).
  const quiet = relations.breaks.length ? null : el(doc, 'p', relationFactLines(relations).at(-1), 'xr-path-evidence');
  if (quiet) quiet.dataset.crossRelationIdle = String(relations.unchecked.length);
  return [title, ...(named.length ? [list] : []), ...(quiet ? [quiet] : [])];
}

function renderAssetPerformance(doc, root, basis) {
  let host = doc.getElementById('rates-assets');
  if (!host) {
    const anchor = doc.getElementById('rates-fx-grid')?.closest('section');
    if (!anchor) return;
    host = el(doc, 'section', null, 'briefing-block rates-block');
    host.id = 'rates-assets';
    host.setAttribute('aria-labelledby', 'rates-assets-title');
    anchor.after(host);
  }
  const model = buildAssetPerformance(root._aioHistory || [], basis || undefined);
  const title = el(doc, 'h2', '자산군 성과와 주식·채권 상관', 'briefing-h2');
  title.id = 'rates-assets-title';
  // One date per page: only a close other than the topbar's, with the close still arriving named (page-close.js).
  const titleNote = model.basis ? otherCloseLabel(model.basis, '종가 기준', undefined, root?._aioHistory) : '';
  if (titleNote) title.append(el(doc, 'span', titleNote, 'briefing-h2-note'));
  const windows = [['1개월', 'm1'], ['3개월', 'm3'], ['올해', 'ytd']];
  if (!model.rows.some((row) => row.last)) { host.replaceChildren(title, el(doc, 'div', '자산별 종가 기록을 불러오는 중입니다.', 'briefing-empty')); return; }
  const nowCorr = model.corr.at(-1) || null;
  // The state word is 시장 상태's own (depth-readouts.js), so the two screens name -0.06 the same way.
  // 자산군 view headline (DESIGN §4): the strongest and weakest asset of the chosen window; the stock-bond correlation is
  // its chart's title, and the sample-error band is the method fold's.
  // What the correlation means for a stock holder first (does the bond cushion a fall), the coefficient after it.
  const cushion = !nowCorr ? '' : nowCorr.value <= -RULES.faces.cushionCorr ? '주식이 빠질 때 장기채가 받쳐 주는 편' : nowCorr.value >= RULES.faces.cushionCorr ? '주식과 장기채가 같이 움직여 받쳐 주지 못하는 편'
    : '장기채가 주식 하락을 받쳐 준다고 보기 어려움';
  const corrText = nowCorr ? `: ${cushion} (${stockBondCorrelationWord(nowCorr.value, CORR_WINDOW).split('(')[0].trim()}, 상관 ${signed(nowCorr.value, 2, '')})` : '';
  const lead = el(doc, 'p', null, 'rates-headline');
  lead.dataset.headline = '';
  lead.setAttribute('aria-live', 'polite');
  const watch = el(doc, 'p', null, 'rates-fx-watch rates-assets-watch');
  // Bitcoin trades through the night: its row carries the ledger's live move beside its close, with its own time.
  const btcLive = liveAssetMove(root?.[MARKET_DAY.key], 'btc', model.basis);
  const btcLead = assetsLeadLine(btcLive);
  const dayLead = assetsDayLine(root?.[MARKET_DAY.key], model.basis);
  // Its basis label: the head already says the move when it leads, so the label keeps only the two dates.
  const btcBasis = btcLive ? liveBasis(btcLive) : null;
  const liveLabel = btcLive ? el(doc, 'p', btcLead ? `비트코인 ${kstMinute(btcLive.observedAt)} 관측, 다른 자산은 ${shortDate(model.basis)} 종가`
    : `비트코인 ${btcBasis.close}${btcBasis.fresh ? ' 지금' : ''} ${signed(btcLive.change, 1, '%')}, ${btcBasis.at} 관측`, 'rates-curve-fact') : null;
  if (liveLabel) liveLabel.dataset.liveAsset = 'btc';
  const table = el(doc, 'table', null, 'macro-regime-inputs');
  const head = el(doc, 'tr');
  const ytdFrom = model.rows.find((row) => row.field === 'spx')?.ytdFrom;
  ['자산', '최근 종가', '1개월', '3개월', `올해${ytdFrom ? ` (${shortDate(ytdFrom)} 대비)` : ''}`].forEach((label) => head.append(el(doc, 'th', label)));
  table.append(head);
  const cell = (value) => el(doc, 'td', value == null ? '—' : signed(value, 1, '%'));
  for (const row of model.rows) {
    const tr = el(doc, 'tr');
    // A currency row prints its level with the one FX formatter (the same digits as the 원/달러 card); the rest keep two.
    const level = row.last ? fxLevelText(row.field, row.last.value) ?? row.last.value.toLocaleString('en-US', { maximumFractionDigits: 2 }) : null;
    const live = row.field === 'btc' && btcLive ? ` · ${btcBasis.fresh ? '지금 ' : ''}${btcLive.value.toLocaleString('en-US', { maximumFractionDigits: 0 })} (${btcBasis.at}${btcBasis.fresh ? '' : ' 관측'})` : '';
    tr.append(el(doc, 'td', row.label), el(doc, 'td', level ? `${level} (${shortDate(row.last.date)})${live}` : '—'), cell(row.m1), cell(row.m3), cell(row.ytd));
    table.append(tr);
  }
  // The table is the 자산군 view's content, always shown (the return method is in #rates-method).
  const fold = kindFold(doc, 'raw-table', '자산별 최근 종가와 1개월·3개월·올해 수익률', [table]);
  fold.open = !!host.querySelector('.ind-fold--raw-table[open]');
  // One window at a time on one scale, strongest first; exchange rates sit last in grey.
  const bars = el(doc, 'div', null, 'rates-asset-bars');
  const pick = el(doc, 'div', null, 'sx-seg');
  pick.setAttribute('role', 'group');
  pick.setAttribute('aria-label', '수익률 기간');
  const plot = el(doc, 'div');
  // The reader's window lives on the section host, which a refresh re-render keeps (its children are rebuilt), so a
  // normal refresh no longer resets 1개월 to 3개월; focus returns to the same button (behaviors/focus-continuity.js).
  const draw = (key) => {
    host.dataset.assetWindow = key;
    for (const button of pick.children) button.setAttribute('aria-pressed', String(button.dataset.window === key));
    const period = windows.find((entry) => entry[1] === key)[0];
    const ranked = model.rows.filter((row) => Number.isFinite(row[key])).sort((a, b) => b[key] - a[key]);
    const assets = ranked.filter((row) => row.investable);
    const order = [...assets, ...ranked.filter((row) => !row.investable)];
    const valueOf = (row) => row.label.split(' (')[0]; // the returns are the bars'
    const label = key === 'ytd' ? '올해' : `최근 ${period}`;
    const meaning = assets.length > 1 ? assetsMeaning(assets[0].field, assets.at(-1).field) : '';
    const summary = assets.length > 1 ? `${label} 가장 강한 자산은 ${valueOf(assets[0])}입니다. 가장 약한 자산은 ${valueOf(assets.at(-1))}입니다.${meaning ? ` ${meaning}.` : ''}`
      : assets.length === 1 ? `${label} 수익률이 있는 자산은 ${valueOf(assets[0])} 한 종목입니다.`
        : `${label} 수익률 비교 없음`;
    // The day's cross-asset event first, the window's ranking and what it means second.
    lead.textContent = dayLead ? `${dayLead} ${summary}` : summary;
    const next = assets.length > 1 ? assetsWatch(assets[0].field, assets.at(-1).field) : '';
    watch.textContent = next ? `${WATCH_NAME}: ${next}` : '';
    watch.hidden = !next;
    const figure = signedBarList(doc, order.map((row) => ({ label: row.label.split(' (')[0], value: row[key], tone: row.investable ? 'dir' : 'flat' })),
      { title: `${period} 수익률, 높은 순 (회색은 환율 — 원/달러는 오르면 원화 약세)` });
    plot.replaceChildren(...(figure ? [figure] : []));
  };
  for (const [label, key] of windows) {
    const button = el(doc, 'button', label);
    button.type = 'button';
    button.dataset.window = key;
    button.addEventListener('click', () => draw(key));
    pick.append(button);
  }
  bars.append(pick, plot);
  draw(windows.some((entry) => entry[1] === host.dataset.assetWindow) ? host.dataset.assetWindow : 'm3');
  const parts = [title, lead, watch, ...(liveLabel ? [liveLabel] : []), bars, fold];
  if (model.corr.length >= 5) {
    const corrTitle = el(doc, 'h3', `S&P 500 – 미 장기채(TLT), 최근 ${CORR_WINDOW}거래일${corrText}`, 'trend-card-title');
    corrTitle.title = `표본: 두 종가가 모두 있는 ${model.jointSessions}거래일(${shortDate(model.corrFrom)}부터), 상관 ${model.corr.length}개 시점. 일간 수익률의 피어슨 상관이며 TLT 기록이 쌓인 만큼만 그립니다.`; // Sample size as the title's hover
    // v59.55 (alignment pass): drawn at the card's width — scaled from the 360px default, its axis text grew to 30px.
    // A hidden view (자산군 painted behind another tab) measures 0, and the 360px default then scaled to the card's width
    // (a 450px-tall chart with 28px axis text, replay 12/3): the page's main column stands in until the card has a width.
    const view = doc.defaultView;
    const cardWidth = (doc.getElementById('rates-assets')?.clientWidth || doc.getElementById('main-content')?.clientWidth || view?.innerWidth || 0) - 44;
    parts.push(corrTitle, createTrendChart(doc, { series: model.corr, refLines: [0], domain: [-1, 1], format: (value) => value.toFixed(2), label: `S&P 500과 TLT의 ${CORR_WINDOW}거래일 일간 수익률 상관`, width: cardWidth > 360 ? Math.min(cardWidth, 1100) : undefined }));
  } else parts.push(el(doc, 'p', `S&P 500과 TLT가 함께 기록된 날이 ${model.jointSessions}거래일이라 ${CORR_WINDOW}거래일 상관은 아직 그리지 않습니다.`, 'briefing-empty'));
  // What the same assets did against their usual relations over 20 sessions — the chart above leads into it.
  parts.push(...relationsBlock(doc, buildCrossAssetRelations(root._aioHistory || [], { through: model.basis || null, macroHistory: root._aioMacroHistory || null, earnings: earningsTiltOf(latestMarketInterpretation(root)?.indexEarnings) }), root.__aioMacroChain || null));
  // v58.75 (persona review, spec F3): the cash-like rate the allocation principles weigh waiting against (SOFR, the rate the
  // scenarios quote) — a figure; the principles themselves are in #rates-method.
  let cash = null;
  try { cash = marketInterpretation(root).crossroads?.cash || null; } catch (_) { cash = null; }
  // Read against the stock index over the same three months, so the line says what waiting in cash earned (a bare rate
  // at the bottom of the card had no reading, 12/3 replay).
  if (cash) {
    const quarter = cash.value / 4;
    const spx3 = model.rows.find((row) => row.field === 'spx')?.m3;
    const versus = Number.isFinite(spx3) ? `, 같은 석 달 S&P 500 ${signed(spx3, 1, '%')}보다 ${quarter > spx3 ? '나았습니다' : '못했습니다'}` : '';
    const line = el(doc, 'p', `현금으로 두면 연 ${cash.value.toFixed(2)}%라 석 달이면 약 ${quarter.toFixed(1)}%${versus ? `를 받아${versus}` : '를 받습니다'}.`, 'rates-curve-fact');
    line.title = `현금성 금리(SOFR, 은행 간 하루짜리 담보 대출 금리) ${shortDate(cash.date)} 기준`;
    parts.push(line);
  }
  host.replaceChildren(...parts);
}

// v58.75 (persona review): the equity risk premium (S&P 500 forward earnings yield − 10-year real yield) sits beside the
// real-yield card it depends on — the same indexEarnings stage 매크로 renders in full (src/domain/market/indices/index-earnings.js).
function renderErpLine(doc, root) {
  const levels = doc.getElementById('rates-levels');
  if (!levels) return;
  let line = doc.getElementById('rates-erp');
  if (!line) { line = el(doc, 'p', null, 'rates-curve-fact'); line.id = 'rates-erp'; levels.after(line); }
  if (!root[CONSENSUS_KEY]) requestConsensusEstimates(root, coalescedRepaint(levels, 'rates-erp', () => renderErpLine(doc, root))); // one repaint per arrival, not per render
  const model = marketInterpretation(root).indexEarnings;
  if (!model?.available || model.erp == null) { line.hidden = true; line.replaceChildren(); return; }
  const link = el(doc, 'button', 'S&P 500 이익 전망 보기', 'flow-next-link');
  link.type = 'button';
  link.dataset.action = 'showPage';
  link.dataset.arg = 'macro';
  // The two terms of the difference are the line's hover (one figure on the face; the formula is in #rates-method).
  line.title = `S&P 500 선행 이익수익률 ${(model.earningsYield * 100).toFixed(1)}% − 10년 실질금리 ${model.realYield10.toFixed(2)}%${model.realYieldAsOf ? `(${shortDate(model.realYieldAsOf)})` : ''}`;
  line.replaceChildren(el(doc, 'strong', `주식위험프리미엄(주식이 실질금리보다 더 주는 몫) ${model.erp.toFixed(1)}%p`), doc.createTextNode(' '), link);
  line.hidden = false;
}

// Codex browser audit H18: the note names what the cells actually hold — a market quote time, or a completed close and
// its date — and the change cell beside a close is hidden instead of showing a fixed dash.
const OTHER_FX = Object.freeze(['EURUSD=X', 'GBPUSD=X', 'CNY=X', 'AUDUSD=X']);
// v59.75 (macro audit 11/7): with no live quote the fold showed nothing; history.json now keeps completed closes for the four
// (scripts/producer/history.mjs), and the fold falls back to the last close of each, named as a close with its date.
const OTHER_FX_FIELDS = Object.freeze({ 'EURUSD=X': 'eurusd', 'GBPUSD=X': 'gbpusd', 'CNY=X': 'usdcny', 'AUDUSD=X': 'audusd' });
export function otherFxCloses(history = []) {
  const closes = {};
  for (const symbol of OTHER_FX) {
    const last = buildCloseSeries(history, OTHER_FX_FIELDS[symbol]).at(-1);
    if (last) closes[symbol] = last;
  }
  return closes;
}
// Every currency without a live quote falls back to its own last close, and the cell names that close's
// date — with EUR/USD live, GBP/USD, USD/CNY and AUD/USD read "—" although history.json held their 11/20 closes. A last close
// more than ten days old is no fallback at all.
const OTHER_FX_CLOSE_MAX_AGE_MS = 10 * 86400000;
export function describeOtherFx(live = {}, history = [], nowMs = Date.now()) {
  const quoted = (symbol) => { const row = live?.[symbol]; return row && Number.isFinite(Number(row.price ?? row.quoteEnvelope?.price ?? row.regularMarketPrice)) ? row : null; };
  const rows = OTHER_FX.map(quoted).filter(Boolean);
  const all = otherFxCloses(history);
  const closes = Object.fromEntries(OTHER_FX.filter((symbol) => !quoted(symbol) && all[symbol] && nowMs - Date.parse(`${all[symbol].date}T21:00:00Z`) <= OTHER_FX_CLOSE_MAX_AGE_MS)
    .map((symbol) => [symbol, all[symbol]]));
  if (!rows.length) {
    const label = Object.values(closes).map((point) => point.date).sort().at(-1);
    if (!label) return { text: '시세 대기', reference: false, closes: {} };
    return { text: `${shortDate(label)} 종가`, reference: true, closes };
  }
  // A live row is a market quote (the daily reference-rate APIs are gone); a close is the history fallback above.
  const stamps = rows.map((row) => row.observedAt || row.quoteEnvelope?.observedAt).map((at) => (typeof at === 'number' ? at * (at < 1e12 ? 1000 : 1) : Date.parse(at))).filter(Number.isFinite);
  const latest = stamps.length ? new Date(Math.max(...stamps)) : null;
  // The label is KST like the rest of the board — the browser's own zone gave a US or European reader another day/hour.
  const kst = latest ? new Date(latest.getTime() + 9 * 3600000) : null;
  const md = kst ? `${kst.getUTCMonth() + 1}/${kst.getUTCDate()}` : null;
  const hm = kst ? `${String(kst.getUTCHours()).padStart(2, '0')}:${String(kst.getUTCMinutes()).padStart(2, '0')}` : null;
  return { text: latest ? `시장 시세, ${md} ${hm} 관측` : '시장 시세, 관측 시각 미확인', reference: false, closes };
}
function syncOtherCurrencyNote(doc, root) {
  const note = doc.querySelector?.('#rates-other-title .rates-other-note');
  if (!note) return;
  const read = describeOtherFx(root?._liveData || {}, root?._aioHistory || []);
  // v57.91 (wording audit): with no quote at all, one line replaces a grid of eight dashes.
  const empty = read.text === '시세 대기';
  const grid = doc.querySelector?.('.rates-other');
  if (grid) grid.style.display = empty ? 'none' : ''; // the class sets display:grid, which a hidden attribute would not override
  // v59.55 (alignment pass): a fold with nothing in it is not shown at all.
  const fold = note.closest('.rates-other-fold');
  if (fold) fold.hidden = empty;
  note.textContent = empty ? '시세를 아직 받지 못했습니다' : read.text;
  for (const symbol of OTHER_FX) {
    const close = read.closes?.[symbol];
    const change = doc.querySelector?.(`.rates-other [data-live-chg="${symbol}"]`);
    // A close's cell says its own date where the live change would sit.
    if (change) { change.hidden = read.reference && !close; if (close) { change.textContent = `${shortDate(close.date)} 종가`; change.dataset.quoteState = 'close'; } }
    const price = close ? doc.querySelector?.(`.rates-other [data-live-price="${symbol}"]`) : null;
    if (price) { price.textContent = close.value.toFixed(4); price.title = `${close.date} 종가`; price.dataset.quoteState = 'close'; }
  }
}
