// 시장 폭 answers "is the index's move carried by most stocks": the head is the warning-marker count (breadth-markers.js —
// how many of the source's markers are lit, on three axes: participation, quality, risk appetite) beside the 시장 상태
// breadth verdict it shares with that board; the measures below are its evidence, each card that backs a marker carrying
// that marker's state. Every card runs through the S&P 500 close basis and shares one date range, so the same horizontal
// position is the same date; a measure whose record starts later says so. Three groups — participation (moving-average
// ratios, the A/D line, with the stocks' falls from their highs), leadership (52-week highs vs lows, 4% movers, with the
// stocks behind each count) and risk appetite with index confirmation (small caps and the equal weight against the S&P
// 500, distribution days). The face never folds; the axis observations and the markers waiting on data are the raw-table
// fold #breadth-raw, the stocks behind a count a raw-table fold on its chart, the definitions and the principle the method
// fold #breadth-method. Definitions live in src/domain/market/breadth/; this module only presents them.
import { principleLink } from './principle-link.js';
import { buildCloseSeries, closeBasis } from '../../domain/briefing/market-read.js';
import { marketInterpretation } from '../../data/selectors/interpretation.js';
import { createTrendChart, seriesChange } from './trend-chart.js';
import { renderNextSteps } from './page-flow.js';
import { el } from './dom.js';
import { RULES } from '../../domain/rules/thresholds.js';
import { shortDate } from '../../domain/content/date-labels.js';
import { shareWord } from '../../domain/content/value-bands.js';
import { otherCloseLabel } from '../../domain/market/session/page-close.js';
import { directionOf, changeText } from '../../domain/shared/number.js';
import { sectorLabel } from '../../domain/screener/sector-label.js';
import { breadthScopeOf } from '../../domain/market/breadth/screener-breadth.js';
import { BREADTH_SPEED_METHOD, measureFace } from '../../domain/market/breadth/breadth-face.js';
import { BREADTH_AXES, BREADTH_MARKER_RULES, BREADTH_MARKER_WORDS, breadthMarkers } from '../../domain/market/breadth/breadth-markers.js';
import { waitingRows } from '../../domain/shared/verdict.js';
import { indicatorRow, kindFold, rawTable, setFoldBody } from './indicator-face.js';
import { historyWaitText } from './data-state.js';
import { renderMarketStructure } from './market-structure.js';
import { indexMembers, stockFalls, STOCK_FALLS_METHOD } from '../../domain/market/breadth/stock-falls.js';
import { MOVER_RULES, MOVER_WORDS, moverCounts, moverRatioSeries, moverRatios } from '../../domain/market/breadth/movers.js';
import { fallBars } from './fall-bars.js';
import { distanceFace } from '../../domain/market/regime/distance-face.js';
import { sessionAdvanceRatio } from '../../domain/market/story/session-shape.js';

// The screener rows in the store (the page re-renders on the screener slice, so rows arriving after mount repaint the
// line); none before the screener loads.
const screenerRows = (root) => root?.AIO_ARCH?.getScreenerState?.('rows') || [];

const WINDOW = 126; // about six months of sessions

// The plain mean of the last n sessions (the 상승 종목 비율 10일 평균 card) — not the 10-day EMA the Zweig read-out uses
// (market/regime/depth-readouts.js breadthThrust).
function trailingWindowMean(series, n) {
  return series.map((point, index) => {
    if (index + 1 < n) return null;
    const slice = series.slice(index + 1 - n, index + 1);
    return { date: point.date, value: slice.reduce((acc, row) => acc + row.value, 0) / n };
  }).filter(Boolean);
}

function cumulative(series) {
  let total = 0;
  return series.map((point) => ({ date: point.date, value: (total += point.value) }));
}

// Two same-date series combined (a − b); a date missing from either is not a reading.
function difference(a, b) {
  const other = new Map(b.map((point) => [point.date, point.value]));
  return a.filter((point) => other.has(point.date)).map((point) => ({ date: point.date, value: point.value - other.get(point.date) }));
}

// a ÷ b on the sessions both closed, the window's first common session set to 100 (above 100: a has gained on b).
function relative(a, b, n) {
  const other = new Map(b.map((point) => [point.date, point.value]));
  const pairs = a.filter((point) => other.get(point.date) > 0).map((point) => ({ date: point.date, value: point.value / other.get(point.date) })).slice(-n);
  const base = pairs[0]?.value;
  return base > 0 ? pairs.map((point) => ({ date: point.date, value: point.value / base * 100 })) : [];
}

const count = (value) => Math.round(value).toLocaleString('en-US');
const signedCount = (value) => `${{ up: '+', down: '-' }[directionOf(value, 0)] || ''}${Math.abs(Math.round(value)).toLocaleString('en-US')}`;

// Each group's measures in reading order (the lead first). The 50-day share leads the face; the rest are the trends fold.
// The S&P 500 itself is the 시장 상태 trend axis chart; its series only sets the shared date range here. The quality axis
// (MTUM ÷ SPY) has no collected series, so it has no group: its marker is a 수집 대기 row of the raw table.
export const BREADTH_GROUPS = Object.freeze([
  { id: 'participation', lead: 'b50', order: ['b20', 'b50', 'b200', 'b40', 'adv', 'ad'] },
  { id: 'leadership', lead: 'hl', order: ['hl', 'mv'] },
  { id: 'index', lead: 'dd', order: ['rut', 'rsp', 'dd'] }
]);

export function buildBreadthCards(history = []) {
  const through = closeBasis(history);
  const series = (field) => buildCloseSeries(history, field, { through });
  const pctSeries = (field) => series(field).slice(-WINDOW);
  const advance = series('advanceRatio').map((point) => ({ date: point.date, value: point.value <= 1 ? point.value * 100 : point.value }));
  const spx = series('spx').slice(-WINDOW);
  const highs = series('breadthNewHighs');
  const lows = series('breadthNewLows');
  const movers = moverRatios(history, { through });
  const ratio5 = moverRatioSeries(moverCounts(history, through), MOVER_RULES.windows[0]).filter((point) => point.value != null);
  const ratio10 = movers?.windows.find((row) => row.n === MOVER_RULES.windows[1])?.value ?? null;
  const lastOf = (list) => list[list.length - 1] || null;
  const pct = (value) => `${value.toFixed(0)}%`;
  const byDate = (list) => new Map(list.map((point) => [point.date, point.value]));
  return [
    { id: 'b20', group: 'participation', title: '20일선 위 종목 비율', note: '단기 참여도 — 빠르게 움직여 반등·이탈을 먼저 보여 줌', series: pctSeries('breadth20'), refLines: [40, 60], format: pct, domain: [0, 100] },
    { id: 'b40', group: 'participation', title: '40일선 위 종목 비율', note: '20% 아래는 지나친 하락(과매도), 80% 위는 지나친 상승(과열)으로 보는 관례 구간 — 극단에서 방향이 바뀌는지 확인', series: pctSeries('breadth40'), refLines: [20, 80], format: pct, domain: [0, 100] },
    { id: 'b50', group: 'participation', title: '50일선 위 종목 비율', note: '중기 참여도 — 60% 이상이면 확산, 40% 미만이면 위축', series: pctSeries('breadth50'), refLines: [40, 60], format: pct, domain: [0, 100] },
    { id: 'b200', group: 'participation', title: '200일선 위 종목 비율', note: '장기 추세에 올라탄 종목 비율', series: pctSeries('breadth200'), refLines: [40, 60], format: pct, domain: [0, 100] },
    { id: 'adv', group: 'participation', title: '상승 종목 비율 (10일 평균)', note: '하루치는 소음이 커서 10일 평균으로 봄 — 50% 위면 상승 종목 우세', series: trailingWindowMean(advance, 10).slice(-WINDOW), refLines: [50], format: pct },
    { id: 'ad', group: 'participation', title: '누적 상승-하락 종목 수 (A/D 라인)', note: '지수(시장 상태의 추세 차트)와 같이 오르면 넓은 상승, 지수만 오르면 괴리 — 시작점은 기록 첫날이라 높이보다 방향을 봄', series: cumulative(series('advanceDecline')).slice(-WINDOW), refLines: [], format: count, changeUnit: '', changeDigits: 0 },
    { id: 'hl', group: 'leadership', title: '52주 신고가 − 신저가 종목 수', note: '장중 고가·저가가 지난 1년 범위를 넘은 종목 수(그날 종가가 내려도 셈) — 신고가가 많으면 강한 종목이 우세, 며칠 이어지는지로 확산 여부를 봄, 지수 고점에서 신저가가 늘면 괴리 신호', series: difference(highs, lows).slice(-WINDOW), refLines: [0], format: signedCount, changeUnit: '', changeDigits: 0,
      latest: lastOf(highs) && lastOf(lows) ? `신고가 ${count(lastOf(highs).value)}, 신저가 ${count(lastOf(lows).value)}` : null, drill: ['newHigh', 'newLow'],
      drillCounts: { newHigh: byDate(highs), newLow: byDate(lows) } },
    { id: 'mv', group: 'leadership', title: '4% 이상 상승 ÷ 하락 종목 수 (5일 합 비율)', note: `거래량이 늘며 하루 4% 넘게 움직인 종목 — 최근 5·10거래일 상승 합을 하락 합으로 나눈 비율(하락 합이 0이면 비율 없음). 하루 하락이 상승의 ${MOVER_RULES.extremeDayMultiple}배를 넘고 5일 비율이 ${MOVER_RULES.extremeRatioBelow} 미만이면 '${MOVER_WORDS.extreme}', 하루 상승이 하락의 ${RULES.bottomWatch.thrustRatio}배 이상이면 '${MOVER_WORDS.thrust}' — 추력은 바닥 확인이 아닌 조건 하나`,
      series: ratio5.slice(-WINDOW), refLines: [...MOVER_RULES.refLines], format: (value) => value.toFixed(2), changeUnit: '', changeDigits: 2, stateWord: movers?.word || null,
      latest: movers ? `${shortDate(movers.day.date)} 상승 ${count(movers.day.up)}, 하락 ${count(movers.day.down)}${ratio10 != null ? `, 10일 비율 ${ratio10.toFixed(2)}` : ''}` : null, drill: ['up4', 'down4'],
      drillCounts: { up4: new Map(moverCounts(history, through).map((row) => [row.date, row.up])), down4: new Map(moverCounts(history, through).map((row) => [row.date, row.down])) } },
    // Risk appetite (2118506055659573530): the Russell 2000 and the equal-weight S&P 500 against the cap-weight index, on
    // the closes history.json already carries; the marker compares their 20-session returns (breadth-markers.js).
    { id: 'rut', group: 'index', title: '러셀 2000 ÷ S&P 500 (기간 첫날 = 100)', note: `소형주가 대형주보다 강하면 오르고 약하면 내림 — 시장 폭 약화 신호는 두 지수의 ${BREADTH_MARKER_RULES.window}거래일 수익률을 비교`,
      series: relative(series('rut'), series('spx'), WINDOW), refLines: [100], format: (value) => value.toFixed(1), changeUnit: '', changeDigits: 1 },
    { id: 'rsp', group: 'index', title: '동일가중 ÷ 시총가중 S&P 500 (기간 첫날 = 100)', note: `보통 종목이 큰 종목보다 강하면 오름 — ${BREADTH_MARKER_RULES.window}거래일 수익률 비교, 켜져도 약화 신호 개수에는 넣지 않고 옆에 둠`,
      series: relative(series('rsp'), series('spx'), WINDOW), refLines: [100], format: (value) => value.toFixed(1), changeUnit: '', changeDigits: 1 },
    { id: 'dd', group: 'index', title: 'S&P 500 매도 우위일(분배일, 최근 25거래일)', note: `지수가 0.2% 이상 내리면서 거래량이 늘어난 날의 수 — 흔히 25거래일 중 5~6회 이상이면 추세 약화 경고로 보고, 시장 상태는 ${RULES.leadership.distributionDaysAt}회 이상을 주도 영역 확인 신호로 셈`, series: pctSeries('distributionDays'), refLines: [RULES.leadership.distributionDaysAt] /* v58.75 (persona review): same line as 시장 상태 */, format: count, changeUnit: '', changeDigits: 0, domain: [0, 12] },
    // Not drawn (no group): the S&P 500 window sets the shared date range and feeds the index group's sentence.
    { id: 'spx', group: null, title: 'S&P 500', series: spx }
  ];
}

// The common window: the S&P 500's last WINDOW sessions up to the basis.
export function breadthRange(cards) {
  const spx = cards.find((card) => card.id === 'spx')?.series || [];
  return spx.length ? [spx[0].date, spx[spx.length - 1].date] : null;
}

const DRILL_LABELS = Object.freeze({ newHigh: '52주 신고가', newLow: '52주 신저가', up4: '4% 이상 상승', down4: '4% 이상 하락' });

// Which stocks made the count, for one of the latest 20 sessions, never later than the basis.
export function contributorSession(contributors, basis, date = null) {
  const sessions = Array.isArray(contributors?.sessions) ? contributors.sessions.filter((row) => !basis || row.date <= basis) : [];
  if (!sessions.length) return null;
  return (date && sessions.find((row) => row.date === date)) || sessions[sessions.length - 1];
}

function nameOf(root, symbol) {
  const rows = Array.isArray(root?.SCREENER_DB) ? root.SCREENER_DB : [];
  return rows.find((row) => row?.sym === symbol)?.name || '';
}

// v58.74 (text audit 시장 상태 C3): which sectors a signal list is made of — a breadth gain carried by energy and defensives
// reads differently from one carried by tech. Shown only when at least eight named stocks map to a sector.
function sectorMix(root, list) {
  const rows = Array.isArray(root?.SCREENER_DB) ? root.SCREENER_DB : [];
  const bySym = new Map(rows.filter((row) => row?.sym).map((row) => [row.sym, row.sector]));
  const counts = new Map();
  let named = 0;
  for (const entry of list) {
    const symbol = Array.isArray(entry) ? entry[0] : entry?.symbol;
    const assetType = Array.isArray(entry) ? entry[2] : entry?.assetType;
    const sector = assetType === 'ETF' ? null : bySym.get(symbol);
    if (!sector) continue;
    named += 1;
    const label = sectorLabel(sector);
    counts.set(label, (counts.get(label) || 0) + 1);
  }
  if (named < 8) return '';
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 3);
  return `업종 구성: ${top.map(([label, n]) => `${label} ${n}`).join(', ')}${counts.size > 3 ? ` 외 ${named - top.reduce((sum, [, n]) => sum + n, 0)}` : ''} (업종이 확인된 ${named}종목)`;
}

const DRILL_SHOWN = 40;

/**
 * A drill column's heading: the count is the chart's own value for that session (the history row the line is drawn
 * from), so the heading and the chart never disagree; the contributor list says its own length when it differs from
 * that count or is cut to the first DRILL_SHOWN names.
 */
export function drillHead(card, key, session, list = []) {
  const charted = card?.drillCounts?.[key]?.get?.(session?.date);
  const n = Number.isFinite(charted) ? charted : (session?.counts?.[key] ?? list.length);
  const differs = Number.isFinite(charted) && list.length !== charted;
  const cut = list.length > DRILL_SHOWN;
  const listNote = !list.length ? null : differs || cut ? `목록 ${list.length}종목${cut ? ` 중 ${DRILL_SHOWN}종목 표시` : ''}` : null;
  return { title: `${DRILL_LABELS[key]} ${n}`, listNote };
}

function renderDrill(doc, root, card, contributors, basis) {
  const sessions = Array.isArray(contributors?.sessions) ? contributors.sessions.filter((row) => !basis || row.date <= basis) : [];
  // The stocks behind a count are the count's raw table (one of the three permitted folds).
  const wrap = kindFold(doc, 'raw-table', sessions.length ? `${card.drill.map((key) => DRILL_LABELS[key]).join('·')} 종목` : '종목 목록 수집 대기');
  wrap.classList.add('breadth-drill');
  if (!sessions.length) return wrap;
  const picker = el(doc, 'select', null, 'breadth-drill-date');
  picker.setAttribute('aria-label', `${card.title} 날짜 선택`);
  sessions.slice().reverse().forEach((row) => { const option = el(doc, 'option', shortDate(row.date)); option.value = row.date; picker.append(option); });
  const body = el(doc, 'div', null, 'breadth-drill-body');
  const draw = () => {
    const session = contributorSession(contributors, basis, picker.value);
    body.replaceChildren(...card.drill.map((key) => {
      const list = session?.signals?.[key] || [];
      const column = el(doc, 'div', null, 'breadth-drill-col');
      const head = drillHead(card, key, session, list);
      column.append(el(doc, 'h4', head.title, 'breadth-drill-title'));
      if (head.listNote) column.append(el(doc, 'p', head.listNote, 'breadth-drill-mix'));
      if (!list.length) column.append(el(doc, 'p', '해당 종목 없음', 'breadth-drill-empty'));
      const mix = sectorMix(root, list);
      if (mix) column.append(el(doc, 'p', mix, 'breadth-drill-mix'));
      const ul = el(doc, 'ul', null, 'breadth-drill-list');
      for (const entry of list.slice(0, DRILL_SHOWN)) {
        const symbol = Array.isArray(entry) ? entry[0] : entry?.symbol;
        const change = Array.isArray(entry) ? entry[1] : entry?.dayChangePct;
        const assetType = Array.isArray(entry) ? entry[2] : entry?.assetType;
        const caSuspected = Array.isArray(entry) ? entry[3] === true : entry?.corporateActionSuspected === true;
        if (!symbol) continue;
        const li = el(doc, 'li');
        const button = el(doc, 'button', symbol, 'breadth-drill-symbol');
        button.type = 'button';
        button.addEventListener('click', () => { if (typeof root?.showTicker === 'function') root.showTicker(symbol); });
        li.append(button, el(doc, 'span', [assetType === 'ETF' ? 'ETF' : '', nameOf(root, symbol)].filter(Boolean).join(' '), 'breadth-drill-name'), el(doc, 'span', change == null ? '' : changeText(change), `breadth-drill-chg ${({ up: 'is-up', down: 'is-down' }[directionOf(change)] || '')}`));
        const badge = (text) => el(doc, 'span', text, 'breadth-drill-ca'); // .breadth-drill-ca: src/ui/styles/responsive.css
        if (assetType === 'ETF') li.append(badge('ETF — 개별 주식 수에 함께 집계됩니다'));
        else if (caSuspected) li.append(badge('변동 폭이 커 분할·분사 반영 여부 확인 전'));
        ul.append(li);
      }
      column.append(ul);
      return column;
    }));
  };
  picker.addEventListener('change', draw);
  wrap.append(picker, body);
  draw();
  return wrap;
}

// The tab's first visual: the share of S&P 500 members at or past each depth under their 52-week closing high (one bar each
// on a 0–100% track, drawn with the fall-bar painter), the index's own falls on the opening's scale beside it, and the
// same shares by sector as the raw table.
function fallsNodes(doc, falls) {
  const depthBars = { scale: 100, marks: [], bars: falls.depths.map((row) => ({ id: `depth-${row.at}`, label: `-${row.at}% 이하`, part: 'members', value: -row.share, valueText: `${row.share.toFixed(0)}%`, stage: null })) };
  const caption = `52주 고점 대비 종목 비율${falls.word ? ` · ${falls.word}` : ''}`;
  const sectors = kindFold(doc, 'raw-table', '업종별 하락 비율');
  sectors.classList.add('breadth-sectors');
  setFoldBody(sectors, rawTable(doc, falls.sectors.map((row) => [`${sectorLabel(row.sector)} (${row.n})`, row.depths.map((depth) => `-${depth.at}% 이하 ${depth.share.toFixed(0)}%`).join(' · ')]), '업종별 하락 비율'));
  return [fallBars(doc, depthBars, caption), fallBars(doc, falls.bars, `지수 하락`), sectors];
}

function methodBody(doc, root, cards) {
  const M = BREADTH_MARKER_RULES;
  const nodes = [el(doc, 'p', `숫자는 모두 직전 미국장 종가 기준입니다. 행의 구간은 각 차트에 그린 기준선이고, 50일선·200일선 위 비율의 ${RULES.breadth.weakBelow}%·${RULES.breadth.broadAtLeast}%는 시장 상태 '시장 폭' 판정의 기준과 같습니다. ${BREADTH_SPEED_METHOD}`, 'ind-method__lead'),
    el(doc, 'p', `약화 신호: 지수가 ${M.window}거래일 동안 올랐는데 상승-하락 종목 수 합이 마이너스, 같은 동안 52주 신고가 수가 줄어듦, 러셀 2000의 ${M.window}거래일 수익률이 S&P 500보다 낮음, 1~2개 섹터 집중의 넷을 셉니다. 확인된 약화 신호 중 ${M.litAtLeast}개 이상 켜지면 '${BREADTH_MARKER_WORDS.weakInside}'. 동일가중 대 시총가중은 같은 축에 두되 개수에 넣지 않습니다. 200일선 위 비율 ${M.b200BroadAt}% 이상은 '${BREADTH_MARKER_WORDS.broad}', ${M.b200NarrowBelow}% 미만은 '${BREADTH_MARKER_WORDS.narrow}'. 좁은 시장 폭은 매도 신호가 아니라 위험 관리를 더 엄격히 할 이유로 읽습니다.`, 'ind-method__lead'),
    el(doc, 'p', STOCK_FALLS_METHOD, 'ind-method__lead')];
  for (const card of cards.filter((row) => row.group && row.note)) {
    const box = el(doc, 'section', null, 'ind-method');
    box.dataset.methodMetric = card.id;
    box.append(el(doc, 'h3', card.title, 'ind-method__title'), el(doc, 'p', card.note, 'ind-method__text'));
    nodes.push(box);
  }
  nodes.push(principleLink(doc, root, 'breadth', '시장 폭'));
  return nodes;
}

// The head panel: each axis with a known marker, its markers (state chip, name, the numbers that decided it) and, on
// participation, the 200-day share's band; then the condition that changes the count's word. Markers waiting on their
// series are the raw table's 수집 대기 rows, so an axis without a known marker is not drawn.
/**
 * The verdict close's own session under the head: what share of the counted stocks rose that day ("12/3 하루는 S&P 500
 * 종목의 64%가 올랐습니다"), so the 50-day count beside it is read against the day. No line without that close's ratio.
 */
export function sessionShareText(ratio, asOf, scope = {}) {
  if (!Number.isFinite(ratio) || !asOf) return '';
  const pct = Math.round(ratio <= 1 ? ratio * 100 : ratio);
  // The size word is the share's own band (value-bands.js shareWord: 6% is 일부, never a fixed "절반 미만").
  const word = shareWord(pct);
  return `${shortDate(asOf)} 하루 오른 종목은 ${scope.sp500 ? 'S&P 500 종목' : '판정 대상 종목'}의 ${pct}%${word ? `로 ${word}` : ''}입니다.`;
}

function paintSessionShare(doc, ratio, asOf, scope) {
  const head = doc.getElementById('breadth-read');
  if (!head) return;
  let node = doc.getElementById('breadth-session-share');
  const text = sessionShareText(ratio, asOf, scope);
  if (!text) { node?.remove(); return; }
  // Its own line under the verdict row (inside the row it sat beside the marker sentence as one run-on line).
  const row = head.closest?.('.mk-sub-hero__row') || head;
  if (!node) { node = el(doc, 'p', null, 'mk-sub-hero__day'); node.id = 'breadth-session-share'; row.insertAdjacentElement('afterend', node); }
  node.textContent = text;
  node.dataset.asOf = asOf;
  syncSessionShare(doc);
}

/**
 * One sentence says the day's advance share: the view's head (story-tie.js, the screen-tie sentence "종목 대부분이 함께
 * 내린 날입니다(오른 종목 6%)") when it reads the same session, else this line. Called after either paints.
 */
export function syncSessionShare(doc) {
  const node = doc?.getElementById?.('breadth-session-share');
  if (!node) return;
  const tie = doc.getElementById('breadth-story');
  node.hidden = !!tie && !tie.hidden && !!node.dataset.asOf && tie.dataset.tieAsOf === node.dataset.asOf;
}

function paintMarkers(doc, read) {
  const host = doc.getElementById('breadth-markers');
  if (!host) return;
  const axes = (read?.word ? read.axes : []).map((axis) => ({ ...axis, shown: axis.markers.filter((row) => row.known) })).filter((axis) => axis.shown.length);
  host.replaceChildren(...axes.map((axis) => {
    const box = el(doc, 'section', null, 'bb-markers__axis');
    box.dataset.axis = axis.key;
    const lit = axis.shown.filter((row) => row.lit).length;
    const title = el(doc, 'h3', axis.name, 'bb-markers__title');
    title.append(el(doc, 'span', `신호 ${lit}/${axis.shown.length}`, 'bb-markers__tally'));
    const list = el(doc, 'ul', null, 'bb-markers__list');
    for (const row of axis.shown) {
      const item = el(doc, 'li', null, 'bb-markers__item');
      item.dataset.marker = row.id;
      item.dataset.lit = String(row.lit);
      // A marker outside the count says so on hover, not as a "(참고)" tag on the face.
      const name = el(doc, 'span', row.name, 'bb-markers__name');
      if (!row.counted) name.title = '신호 개수에는 넣지 않고 함께 보는 지표입니다.';
      item.append(el(doc, 'span', row.label, `sx-chip sx-chip--sm sx-chip--${row.lit ? 'warn' : 'neutral'} bb-markers__state`), name);
      if (row.value) item.append(el(doc, 'span', row.value, 'bb-markers__value'));
      list.append(item);
    }
    if (axis.key === 'participation' && read.b200) {
      const item = el(doc, 'li', null, 'bb-markers__item');
      item.dataset.marker = 'b200';
      item.append(el(doc, 'span', read.b200.word, 'sx-chip sx-chip--sm sx-chip--neutral bb-markers__state'), el(doc, 'span', `200일선 위 종목 비율 ${read.b200.value.toFixed(0)}%`, 'bb-markers__name'));
      list.append(item);
    }
    box.append(title, list);
    return box;
  }), ...(axes.length && read.flip ? [el(doc, 'p', `약화 신호가 바뀌는 조건: ${read.flip}`, 'bb-markers__flip')] : []));
  host.hidden = !axes.length;
}

/** What 시장 폭's head and its 시장 구조 block say, for their bridge clause (bridges.js breadth-structure, leaders-breadth). */
export function breadthBridgeInput(root) {
  const interpretation = marketInterpretation(root);
  const { inputs, regime } = interpretation;
  const markers = regime?.available ? breadthMarkers(inputs.history, { through: regime.asOf }) : null;
  const outlook = interpretation?.outlook;
  const lead = (outlook?.items || []).find((item) => item.id === outlook?.leadId);
  return { breadthSignalsOn: markers?.word ? markers.lit : null, structureLead: lead?.title || null };
}

export function renderBreadthBoard({ documentRef: doc, root }) {
  const page = doc?.getElementById('page-breadth');
  if (!page) return null;
  const interpretation = marketInterpretation(root); // T05 / owner 2026-10-19: the shared regime, same as 시장 상태
  const { inputs, regime } = interpretation;
  const axis = regime.axes?.find((row) => row.id === 'breadth');
  const set = (id, text) => { const node = doc.getElementById(id); if (node) node.textContent = text; return node; };
  // Codex browser audit H09: the denominator is named — how many symbols were judged, and that stocks and ETFs are
  // mixed — so 33% is not read as a share of the whole exchange or of the S&P 500.
  const eligible = contributorSession(root?._aioBreadthContributors, regime.asOf)?.eligible || null;
  // T12 (expert review 2026-10-13): the count came from screener.json (811) while the ratios come from the history row
  // (804 judged); the denominator is now the one stored with the shown 50-day ratio.
  const judgedCount = buildCloseSeries(inputs.history, 'breadth50', { through: regime.asOf, includeProvenance: true }).at(-1)?.eligible ?? null;
  // The history says which population it counts — S&P 500 members after the switch.
  const scope = breadthScopeOf(inputs.history, 'breadth50', { through: regime.asOf || undefined });
  const denominator = judgedCount ? (scope.sp500 ? `, S&P 500 ${judgedCount}개 종목` : `, 판정 대상 ${judgedCount}개 종목`) : '';
  const sp500 = root?.AIO_ARCH?.getScreenerState?.('metadata.breadth.segments.sp500') || null; // Perf: path read, no row clone
  const sp500Same = !scope.sp500 && sp500 && Number(sp500.eligible) >= 300 && Number.isFinite(sp500.above50) && String(sp500.observedAt || '').slice(0, 10) === String(regime.asOf || '').slice(0, 10);
  const sp500Row = sp500Same ? [`S&P 500 구성 종목만 (${sp500.eligible}개)`, `50일선 위 ${sp500.above50.toFixed(0)}%${Number.isFinite(sp500.above200) ? `, 200일선 위 ${sp500.above200.toFixed(0)}%` : ''}`] : null;
  // The subtitle is the date and the judged count; who is counted and how sits in the 데이터 출처 fold, and the S&P 500
  // member figures are a row of the raw table.
  const basisNode = doc.getElementById('breadth-basis');
  if (basisNode) basisNode.title = `${scope.label}의 1년 조정 종가로 계산한 값이며 거래소·지수 공식 통계가 아닙니다`;
  // One date per page: the topbar names the close; the subtitle keeps a different close, a lagging breadth basis and the count.
  set('breadth-basis', regime.available ? [otherCloseLabel(regime.asOf, undefined, undefined, root?._aioHistory), axis?.basisStatus && axis.basisStatus !== 'aligned' ? `시장 폭 ${axis.basis}` : '', denominator.replace(/^, /, '')].filter(Boolean).join(', ') : historyWaitText(root));
  const state = doc.getElementById('breadth-state');
  const tone = { favorable: 'good', burden: 'warn' }[axis?.state] || 'neutral';
  if (state) { state.textContent = axis?.verdictLabel || '판정 대기'; state.className = `regime-state is-${axis?.state || 'unknown'} sx-chip sx-chip--sm sx-chip--${tone}`; }
  // The head line is the marker count (breadth-markers.js, on the verdict's close): its word and how many markers are lit;
  // the panel under it is each axis's markers with the numbers that lit them, then the condition that changes the word.
  const markers = regime.available ? breadthMarkers(inputs.history, { through: regime.asOf }) : null;
  // At most two figures in the head (DESIGN §1-2): the full count line stays on the markers panel.
  set('breadth-read', !markers?.word ? '' : markers.lit ? `${markers.word} — 확인한 신호 ${markers.known}개 중 ${markers.lit}개 나타남` : `${markers.word} — 오르는 종목 수가 줄어드는 신호는 나타나지 않았습니다`);
  paintMarkers(doc, markers);
  paintSessionShare(doc, regime.available ? sessionAdvanceRatio(inputs.history, regime.asOf) : null, regime.asOf, scope);
  // How many stocks are in the fall and how deep (stock-falls.js, the screener rows on the verdict's close) is participation
  // evidence: the first thing of that group below.
  const members = indexMembers(root?.AIO_ARCH?.getScreenerState?.('metadata.indexWeights') || null);
  const falls = regime.available ? stockFalls({ rows: screenerRows(root), members, history: inputs.history, session: regime.asOf }) : null;
  // The condition that changes the verdict: the nearest threshold of the rule (flipDistance, the rule's own numbers) and its
  // distance; without a measured lever the rule's first sentence. The whole rule is in the raw table.
  const d = axis?.flipDistance;
  // The distance in plain words ("2%p 더 내리면 중립", distance-face.js); the signed label is the hover and the raw table's.
  const flipNode = set('breadth-flip', d ? `판정이 바뀌는 조건: ${d.condition}${(d.also || []).map((also) => `, 함께 필요: ${also.condition}`).join('')} · ${distanceFace(d)}`
    : axis?.flip ? `판정이 바뀌는 조건: ${String(axis.flip).match(/^.+?[.](?=\s|$)/)?.[0] || axis.flip}` : '');
  if (flipNode) flipNode.title = d?.label ? `시장 폭 → ${d.towardLabel} · ${d.label}` : '';
  // The three market flows read from breadth and leadership, after the verdict and its AI reading.
  renderMarketStructure({ documentRef: doc, root, interpretation, anchor: doc.getElementById('breadth-chart-grid') || state?.closest?.('section') || null });
  const grid = doc.getElementById('breadth-chart-grid');
  if (grid) {
    const cards = buildBreadthCards(inputs.history);
    const range = breadthRange(cards);
    const basis = closeBasis(inputs.history);
    // One row per measure: the latest value, the band of its reference lines, the distance to the nearest line, and two
    // short lines — the 5/20-day change and, for the counts, the day's two sides.
    const faceOf = (card) => {
      const points = card.series;
      const last = points[points.length - 1] || null;
      const change = (n) => seriesChange(points, n, card.changeUnit ?? '%p', card.changeDigits ?? 1);
      const changes = [[5, '5일'], [20, '20일']].map(([n, label]) => { const value = change(n); return value ? `${label} ${value}` : null; }).filter(Boolean).join(', ');
      const lateStart = range && points.length && points[0].date > range[0] ? `, 기록 시작 ${shortDate(points[0].date)}` : '';
      const highLowBasis = card.id === 'hl' && eligible?.highLow ? `, 신고·신저 판정 대상 ${eligible.highLow}개` : '';
      const change20 = points.length > 20 ? last.value - points[points.length - 21].value : null;
      const face = measureFace(card.id, last?.value, { change20 });
      return { last, text: last ? face.exact || card.format(last.value) : '', changes: `${changes || '변화 기록 수집 중'}${lateStart}`, latest: card.latest ? `${card.latest}${highLowBasis}` : '', face };
    };
    // A card that backs a marker carries the marker's state as its chip (the evidence names the verdict it serves).
    const markerOf = new Map((markers?.markers || []).filter((row) => row.known && row.card).map((row) => [row.card, row]));
    const renderRow = (card) => {
      const f = faceOf(card);
      const marker = markerOf.get(card.id);
      const row = indicatorRow(doc, { title: card.title, stateLabel: marker ? `약화 신호 ${marker.label}` : card.stateWord || f.face.band || '기록 없음', tone: marker?.lit ? 'warn' : 'neutral',
        value: f.text, distance: f.face.distance, lines: [['change', f.changes], ['latest', f.latest]] });
      if (marker) row.dataset.marker = marker.id;
      row.dataset.metric = card.id;
      return row;
    };
    //  one card per indicator — its row (title, state, value, lines) heads its own trend chart;
    // the chart's own title repeated the row's heading.
    const renderChart = (card) => {
      const box = el(doc, 'section', null, 'trend-card');
      box.dataset.metric = card.id;
      box.append(renderRow(card), createTrendChart(doc, { series: card.series, refLines: card.refLines, format: card.format, label: card.title, domain: card.domain || null, range }));
      if (card.drill) box.append(renderDrill(doc, root, card, root._aioBreadthContributors, basis));
      return box;
    };
    // A re-render (live quotes, history) keeps an opened drilldown and its chosen date.
    const opened = new Map([...grid.querySelectorAll('details.breadth-drill[open]')].map((node) => [node.closest('[data-metric]')?.dataset.metric, node.querySelector('select')?.value]));
    // DESIGN 2026-12-02 §4 시장 폭: one chart on the face — the 50-day share with the 20- and 200-day shares as its two
    // guide lines — and every other measure's card (and the members' fall depth) in one fold of trends under it.
    const byId = (id) => cards.find((card) => card.id === id);
    const lead = byId('b50');
    const face = el(doc, 'section', null, 'bb-group bb-group--lead');
    face.dataset.group = 'participation';
    if (lead) {
      const short = byId('b20'), long = byId('b200');
      const box = el(doc, 'div', null, 'trend-card breadth-lead');
      box.dataset.metric = lead.id;
      box.append(renderRow(lead), createTrendChart(doc, { series: lead.series, refLines: lead.refLines, format: lead.format, label: lead.title, domain: lead.domain || null, range,
        guide: short ? { series: short.series, label: '20일선 위' } : null, longGuide: long ? { series: long.series, label: '200일선 위' } : null }));
      if (lead.drill) box.append(renderDrill(doc, root, lead, root._aioBreadthContributors, basis));
      face.append(el(doc, 'h2', '이동평균 위 종목 비율, 20·50·200일선', 'breadth-group-title'), box);
    }
    const rest = BREADTH_GROUPS.flatMap((group) => group.order.map((id) => cards.find((card) => card.id === id && card.group === group.id)).filter((card) => card && card !== lead));
    const fallsBox = falls ? el(doc, 'div', null, 'bb-falls') : null;
    if (fallsBox) { fallsBox.id = 'breadth-falls'; fallsBox.append(el(doc, 'p', falls.said.text, 'bb-falls__read'), ...fallsNodes(doc, falls)); }
    const trendsOpen = !!grid.querySelector(':scope > details')?.open;
    const trends = kindFold(doc, 'raw-table', `지표별 추이 ${rest.length}개와 종목 낙폭`, [...(fallsBox ? [fallsBox] : []), el(doc, 'div', null, 'bb-face bb-face--fold')]);
    trends.lastChild.append(...rest.map(renderChart));
    trends.open = trendsOpen;
    grid.replaceChildren(face, trends);
    // The raw table: every evidence row of the breadth axis but the 판정 사유 on the face, the thresholds toward each other
    // state, the whole rule, the observation date, the S&P 500 member figures and the markers waiting on their series.
    let raw = doc.getElementById('breadth-raw');
    if (!raw) { raw = kindFold(doc, 'raw-table', '시장 폭 판정의 관측값 전체'); raw.id = 'breadth-raw'; const next = doc.getElementById('breadth-next'); if (next) next.insertAdjacentElement('beforebegin', raw); else page.append(raw); }
    const rawRows = [...(axis?.evidence || [])];
    for (const item of axis?.flipDistances || []) rawRows.push([`${item.towardLabel}까지 ${item.text}`, `${item.condition}${(item.also || []).map((also) => `, 함께 필요: ${also.condition}`).join('')}`]);
    rawRows.push(['판정 규칙', axis?.flip || ''], ['관측일', axis?.basis || '']);
    if (sp500Row) rawRows.push(sp500Row);
    rawRows.push(...waitingRows((markers?.markers || []).map((row) => ({ ...row, name: `${BREADTH_AXES[row.axis]} · ${row.name}` }))));
    setFoldBody(raw, rawTable(doc, rawRows, '시장 폭 관측값'));
    raw.hidden = !axis;
    // The method at the foot of the page: each measure's definition and reference lines, then the link to the breadth
    // principle in the research library; built when first opened.
    let method = doc.getElementById('breadth-method');
    if (!method) {
      method = kindFold(doc, 'method', '지표별 정의와 기준선', () => methodBody(doc, root, cards));
      method.id = 'breadth-method';
      const next = doc.getElementById('breadth-next');
      if (next) next.insertAdjacentElement('beforebegin', method); else page.append(method);
    }
    renderNextSteps(doc, doc.getElementById('breadth-next'));
    // The trend-template counts (setup-board-view.js), a chunk of their own so 매크로 and 금리와 환율, which share this page
    // module, do not load it.
    import('./setup-board-view.js').then(({ renderBreadthSetup }) => renderBreadthSetup({ documentRef: doc, rows: screenerRows(root) })).catch(() => {});
    for (const [metric, date] of opened) {
      const details = grid.querySelector(`[data-metric="${metric}"] details.breadth-drill`);
      if (!details) continue;
      details.open = true;
      const picker = details.querySelector('select');
      if (picker && date && [...picker.options].some((option) => option.value === date)) { picker.value = date; picker.dispatchEvent(new Event('change')); }
    }
  }
  page.dataset.aioBreadthBoardRenderer = 'native';
  return regime;
}
