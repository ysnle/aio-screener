// Theme screens: one theme in detail — criteria, teach, summary, composition, members, leaders and the day details.
import { signedBar } from '../../components/signed-bar.js';
import { selectSelectedThemeDetail } from '../../../state/selectors/themes.js';
import { renderThemeDetailPlaybook, themeTeachFor, scenarioSplitText } from '../../components/theme-playbook-view.js';
import { themePlaybookForRoot } from '../../components/theme-playbook.js';
import { MEMBER_ROLES, revisionCounts, themeEarnings } from '../../../domain/scenarios/theme-criteria.js';
import { THEME_STATES } from '../../../domain/scenarios/analogs.js';
import { stagePlainModifier, stagePlainClause, stageConditionPlain } from '../../../domain/content/theme-stage-words.js';
import { fitsHead } from '../../../domain/content/head-sentence.js';
import { withTopicParticle } from '../../../domain/content/korean-particle.js';
import { themeDetailFlow } from '../../../domain/market/story/page-flow.js';
import { buildGroupStrength } from '../../../domain/themes/group-strength.js';
import { selectProducedRotation } from '../../../domain/themes/produced-rotation.js';
import { themeReadSaid, themeRateState, themeEventCause, themeRevisionRead, themeDayOwnMove, universeDayMedian, DAY_BAND_PP } from '../../../domain/themes/theme-read.js';
import { whyRows } from '../../../domain/market/day/why-rows.js';
import { benchmarkReturns, basisOf } from '../../components/theme-strength.js';
import { renderNextSteps } from '../../components/page-flow.js';
import { signedText, directionOf, finiteNumber as finite, median } from '../../../domain/shared/number.js';
import { refreshSharedArtifact } from '../../../data/shared-artifacts.js';
import { readRowNumber } from '../../../data/contracts/screener.js';
import { requestConsensusEstimates, CONSENSUS_KEY } from '../../../data/consensus-estimates.js';
import { stampDay, latestSessionRows } from '../../../domain/shared/session-date.js';
import { askRow } from '../../components/ask-row.js';
import { noteFold } from '../../components/section-frame.js';
import { kindFold } from '../../components/indicator-face.js';
import { dirColor, screenerRowMap } from './shared.js';
import { shortSession } from './rrg.js';
import { EARNINGS_CALENDAR, EVENT_BRIEFS, MARKET_DAY } from '../../../data/artifact-registry.js';
import { leaderEventRowNode } from '../../components/leader-events.js';
import { say } from '../../../domain/shared/claim.js';
import { shortDate } from '../../../domain/content/date-labels.js';
import { whenText } from '../../../domain/fundamental/earnings-schedule.js';
import { latestBriefFor } from '../../../domain/briefing/event-briefs.js';
import { reactionSaid } from '../../../domain/briefing/earnings-summary.js';
import { otherCloseLabel } from '../../../domain/market/session/page-close.js';
import { RULES } from '../../../domain/rules/thresholds.js';
import { memberDayMove, dayLeadsWeek } from '../../../domain/themes/member-day.js';
import { marketWide } from '../../../domain/market/day/move-reason.js';


// v58.75 (persona review): the theme's representative ETF against SPY over the produced 100 sessions (rotationHistory
// relativeStrength, rebased to 100 on the first session) — the line an RRG point summarises. No ETF, no chart.
export const stageWord = (state) => String(THEME_STATES[state] || '').split(' (')[0];
export const pctText = (value) => (finite(value) == null ? '—' : `${signedText(value, 1)}%`);


// The session's 왜 rows (why-rows.js, the rows 오늘·브리핑·뉴스 print) with the reports they read; [] until market-day lands.
function sessionWhyRows(root) {
  const day = root?.[MARKET_DAY.key] || null;
  if (!day) return [];
  return whyRows(day, { limit: 500, briefs: root[EVENT_BRIEFS.key] || null, calendar: root[EARNINGS_CALENDAR.key] || null });
}

// The theme's members and its representative names by weight (THEME_MAP leaderHighlight, the heaviest few).
const membersOf = (root, themeId) => {
  const theme = (root?.THEME_MAP || []).find((item) => item?.id === themeId);
  return { members: [...new Set([...(theme?.leaders || []), ...(theme?.subThemes || []).flatMap((sub) => sub.tickers || [])])], leaders: theme?.leaderHighlight || [] };
};

/**
 * The theme's '왜' in one sentence (src/domain/themes/theme-read.js): the members' one-month median, the four-week estimate
 * revisions and the 시장 상태 rates verdict on a rate-sensitive theme — no session event (that is the day line's).
 * `event` (the representative member's event of the session, themeEventCause) is returned for the 왜 block's revisions
 * reading only, which keeps a report reaction from being called "실적 밖의 일".
 */
export function themeWhySaid(root, teach) {
  // The playbook's theme row (its members' one-month median), not a screener row.
  const { row: theme } = teach;
  const month = finite(theme.ret1m);
  const event = theme.market === 'US' ? themeEventCause(sessionWhyRows(root), { ...membersOf(root, theme.id), dir: Math.sign(month ?? 0), day: root?.[MARKET_DAY.key] || null, group: `theme:${theme.id}` }) : null;
  const said = themeReadSaid({ subject: `theme:${theme.market}:${theme.id}`, name: String(theme.label || '').split('/')[0].trim(), count: theme.memberCount, ret1m: month, asOf: teach.after,
    revisions: revisionCounts(teach.consensus, teach.measured.map((member) => member.sym)),
    rates: themeRateState(teach.regime, theme.tags || []) });
  return { text: said.text, claims: said.claims, event };
}

/** The AI-readable summary of one theme: { headline, items: [{ label, met, value, principle }], reasons, roles, scenarios }. */
export function themeCriteriaSummary(root, store, themeId) {
  const raw = String(themeId || '').trim();
  if (!raw) return null;
  const [marketPart, idPart] = raw.includes(':') ? raw.split(':') : [null, raw];
  const playbook = root?.__aioThemePlaybook?.available ? root.__aioThemePlaybook : themePlaybookForRoot(root, store).playbook;
  const themes = playbook?.themes || [];
  const row = themes.find((item) => (!marketPart || item.market === marketPart.toUpperCase()) && (item.id === idPart || item.label === idPart))
    || themes.find((item) => item.label?.includes(idPart));
  if (!row) return null;
  const teach = themeTeachFor({ root, store, market: row.market, themeId: row.id, playbook });
  if (!teach?.criteria) return null;
  const reasons = [themeWhySaid(root, teach).text].filter(Boolean);
  return { market: row.market, themeId: row.id, label: row.label, stage: stageWord(row.state) || '판정 보류', asOf: teach.after,
    headline: teach.criteria.headline, items: teach.criteria.items.map(({ label, met, value, principle }) => ({ label, met, value, principle })),
    reasons, roles: Object.fromEntries(Object.entries(teach.examples).map(([key, list]) => [MEMBER_ROLES[key].name, list])),
    scenarios: { favorable: teach.split.favorable, unfavorable: teach.split.unfavorable, breaks: row.breaks || [] } };
}

// The detail answers, top to bottom: the stage and the move against the market (1), the split inside the theme (2), why —
// estimate revisions, the leaders' company events and the next reports (3), the members by sub-theme (4, the leaders host),
// what changes the stage (5, theme-playbook-view.js), then the member table and the six criteria as raw-table and method
// folds. renderThemeDetailTeach fills the reading, the reasons and the criteria table.
export function renderThemeDetailTeach({ documentRef, root, store }) {
  const readingHost = documentRef?.getElementById('theme-detail-reading');
  const why = documentRef?.getElementById('theme-detail-native-why');
  const tableHost = documentRef?.getElementById('theme-detail-native-criteria-table');
  if (!readingHost && !why && !tableHost) return;
  const themeId = String(root?._currentThemeId || '');
  const teach = themeId ? themeTeachFor({ root, store, market: 'US', themeId }) : null;
  const make = (tag, text, className) => { const node = documentRef.createElement(tag); if (text != null) node.textContent = text; if (className) node.className = className; return node; };
  if (!teach?.criteria) { for (const node of [readingHost, why, tableHost]) if (node) { node.hidden = true; node.replaceChildren(); } return; }
  const { row, criteria } = teach;
  const said = themeWhySaid(root, teach);
  if (readingHost) {
    // The head (DESIGN §6.1-1): the stage in plain words, then the theme read without its revision counts — what the month
    // did and what presses or lifts it (one figure). The counts are the 왜 block's reading below.
    // The stage name carries its plain gloss in the head sentence itself (stagePlainModifier), never a bare stage word.
    // The month half of the gloss reads the row's own figures (theme-stage-words.js).
    const { relative, ret1m } = row;
    const figures = { relative, ret1m };
    const plain = stagePlainModifier(row.state, row.market, figures);
    const name = String(row.label || '').split('/')[0];
    // A long name with its gloss runs past HEAD_MAX_CHARS ("하드웨어·기기는 6개월과 … '선도 지속' 단계입니다.", 46): the stage
    // alone is the head and the gloss its own sentence after it.
    const glossed = `${withTopicParticle(name)} ${plain ? `${plain} ` : ''}'${stageWord(row.state)}' 단계입니다.`;
    const clause = stagePlainClause(row.state, row.market, figures);
    const stageLine = !THEME_STATES[row.state] ? `${withTopicParticle(name)} 지금 단계를 매기지 않았습니다.`
      : fitsHead(glossed) || !clause ? glossed : `${withTopicParticle(name)} '${stageWord(row.state)}' 단계입니다. ${clause}.`;
    const whyLine = said.text ? said.text.replace(/\((상향|하향)[^)]*\)/g, '').replace(/\s{2,}/g, ' ').replace(/\s+([.,])/g, '$1') : '';
    const lines = [[stageLine, whyLine].filter(Boolean).join(' ')];
    readingHost.replaceChildren(...lines.map((text) => make('li', text)));
    readingHost.hidden = !lines.length;
    // What comes next, under the head: the first stage condition still open and what holds until it is met.
    let next = documentRef.getElementById('theme-detail-next-line');
    if (!next) { next = make('p', null, 'thp-detail-body thp-next-line'); next.id = 'theme-detail-next-line'; readingHost.insertAdjacentElement('afterend', next); }
    next.textContent = themeNextLine(row, name);
    next.hidden = !next.textContent;
    // Why the head's day value moved, right under the head (the head reads the month; on a phone the 왜 block is screens
    // down): the theme's own cause, or the market-wide session it moved with (themeDayCauseLine).
    let dayHost = documentRef.getElementById('theme-detail-day-line');
    if (!dayHost) { dayHost = make('p', null, 'thp-detail-body thp-why-read'); dayHost.id = 'theme-detail-day-line'; readingHost.insertAdjacentElement('afterend', dayHost); }
    dayHost.textContent = themeDayCauseLine(root, store, themeId);
    dayHost.hidden = !dayHost.textContent;
  }
  if (why) {
    // 왜's reading adds what the head leaves out: the revision counts and what they say about earnings (the day's cause is
    // the line under the head).
    const revRead = themeRevisionRead(revisionCounts(teach.consensus, teach.measured.map((member) => member.sym)), said.event) || said.text;
    why.replaceChildren(...[revRead].filter(Boolean).map((text) => make('p', text, 'thp-detail-body thp-why-read')));
    // Which causes qualify is the block's hover, not a line under it.
    why.title = `한 달 주가(구성 종목 중앙값)는 4주 이익 전망 수정과 금리에 민감한 테마의 시장 상태 금리 판정으로만 읽습니다. 그날 대표 종목(비중 상위이거나 하루 5% 넘게 움직인 구성 종목)의 소식은 그날 하루가 테마 종목 전체와 ${DAY_BAND_PP}%p 이상 갈렸을 때만 그날의 원인으로 씁니다.`;
    why.hidden = !revRead;
  }
  if (tableHost) {
    const table = make('table', null, 'thp-criteria-table');
    const head = make('thead'), hr = make('tr');
    ['기준', '이 테마 지금', '충족'].forEach((label) => hr.append(make('th', label)));
    head.append(hr);
    const body = make('tbody');
    for (const item of criteria.items) {
      const tr = make('tr');
      const nameCell = make('td');
      // The principle sentence left the row; it opens from the criterion's name (the same
      // 지표 정의 fold the indicator cards use), so it stays one tap or Enter away, and the name's hover says it too.
      const fold = noteFold(documentRef, item.principle, item.label);
      if (fold) { fold.className = 'thp-criteria-fold'; /* the 지표 정의 fold's look (soft-ui.css); its own class, since the name is the row's primary text, not a note */ fold.querySelector('summary')?.classList.add('thp-criteria-name'); fold.querySelector('summary').title = item.principle; nameCell.append(fold); }
      else nameCell.append(make('span', item.label, 'thp-criteria-name'));
      tr.append(nameCell, make('td', item.value), make('td', item.met == null ? '미확인' : item.met ? '충족' : '미충족', `thp-criteria-met is-${item.met == null ? 'unknown' : item.met ? 'met' : 'unmet'}`));
      [...tr.children].forEach((td, index) => { td.dataset.label = ['기준', '지금', '충족'][index]; });
      body.append(tr);
    }
    table.append(head, body);
    const confirm = criteria.items.filter((item) => item.met === false).map((item) => item.label);
    const split = scenarioSplitText(teach.split);
    tableHost.replaceChildren(make('p', `${criteria.headline}.`, 'thp-detail-body'), table,
      ...(split ? [make('p', `${split} 확인할 신호: ${confirm.length ? `미충족 기준(${confirm.join(', ')})이 충족으로 바뀌는지` : '충족한 기준이 유지되는지'}. 논리가 깨지는 신호는 위 '이 테마의 시나리오'의 점검 신호입니다.`, 'thp-detail-body')] : []));
    tableHost.hidden = false;
    const fold = tableHost.closest?.('details');
    if (fold) fold.hidden = false;
  }
}

// The representative ETF ÷ SPY over the produced sessions (rotationHistory relativeStrength): the series, its total move
// and its last 20 sessions — read by the chart and the detail reading.
export function relativeSeriesOf(root, etf) {
  const produced = etf ? selectProducedRotation(root?._serverDataMeta?.rotationHistory, etf, Date.now()) : null;
  const series = (produced?.relativeStrength || []).filter((point) => point?.sessionDate && finite(point.value) != null);
  if (series.length < 20) return null;
  const last = series.at(-1), back20 = series.at(-21) || series[0];
  return { series, total: last.value / series[0].value * 100 - 100, recent: last.value / back20.value * 100 - 100 };
}

// The theme's own flow from the published screener medians (sub-theme groups), read by the expert fold and the reading.
export function themeFlowOf(root, store, themeId, etf, label = null) {
  const rows = store?.getState?.()?.screener?.rows || [];
  const model = buildGroupStrength({ themes: root?.THEME_MAP || [], rows, sortKey: 'ret3m', benchmark: benchmarkReturns(root?._aioHistory || []) });
  // The ETF's rotation state is read only through the session-checked selector.
  const etfRotation = etf ? selectProducedRotation(root?._serverDataMeta?.rotationHistory, etf, Date.now()) : null;
  const stageRow = root?.__aioThemePlaybook?.themes?.find((row) => row.market === 'US' && row.id === themeId && row.state);
  const themeName = (root?.THEME_MAP || []).find((theme) => theme?.id === themeId)?.nameKr || label || null;
  const flow = themeDetailFlow({ themeId, themeName, groups: model.groups, etf: etf || null, rotation: etfRotation ? { [etf]: etfRotation } : {},
    stage: stageRow ? { state: stageRow.state, label: String(stageRow.stateLabel || '').split(' (')[0], window: '6개월' } : null });
  return { flow, rows, themeName };
}

export function relativeStrengthChart(documentRef, root, detail) {
  const etf = detail?.etf || null;
  const rel = relativeSeriesOf(root, etf);
  if (!rel) return null;
  const { series } = rel;
  const SVGNS = 'http://www.w3.org/2000/svg';
  const node = (tag, attrs = {}, text = null) => { const n = documentRef.createElementNS(SVGNS, tag); for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, String(v)); if (text != null) n.textContent = text; return n; };
  const W = 640, H = 170, padL = 40, padR = 56, padT = 12, padB = 24;
  const values = series.map((point) => point.value);
  const lo = Math.min(100, ...values), hi = Math.max(100, ...values), span = Math.max(1, hi - lo);
  const x = (i) => padL + i / (series.length - 1) * (W - padL - padR);
  const y = (v) => padT + (hi + span * 0.05 - v) / (span * 1.1) * (H - padT - padB);
  const last = series.at(-1);
  const svg = node('svg', { viewBox: `0 0 ${W} ${H}`, class: 'thp-rel-chart', role: 'img', 'aria-label': `${etf}의 SPY 대비 상대가격 ${series.length}거래일, ${shortSession(series[0].sessionDate)} 100에서 ${shortSession(last.sessionDate)} ${last.value.toFixed(1)}, 기간 ${signedText(rel.total, 1)}%, 최근 20거래일 ${signedText(rel.recent, 1)}%` });
  svg.append(node('line', { x1: padL, x2: W - padR, y1: y(100), y2: y(100), class: 'thp-rel-base' }), node('text', { x: padL - 4, y: y(100) + 4, 'text-anchor': 'end', class: 'thp-rel-tick' }, '100'));
  for (const v of [hi, lo]) if (Math.abs(v - 100) > span * 0.12) svg.append(node('text', { x: padL - 4, y: y(v) + 4, 'text-anchor': 'end', class: 'thp-rel-tick' }, v.toFixed(0)));
  svg.append(node('polyline', { points: series.map((point, i) => `${x(i).toFixed(1)},${y(point.value).toFixed(1)}`).join(' '), class: `thp-rel-line ${last.value >= 100 ? 'is-up' : 'is-down'}` }));
  svg.append(node('circle', { cx: x(series.length - 1), cy: y(last.value), r: 3, class: `thp-rel-dot ${last.value >= 100 ? 'is-up' : 'is-down'}` }), node('text', { x: x(series.length - 1) + 6, y: y(last.value) + 4, class: 'thp-rel-tick' }, last.value.toFixed(1)));
  svg.append(node('text', { x: padL, y: H - 6, class: 'thp-rel-tick' }, shortSession(series[0].sessionDate)), node('text', { x: W - padR, y: H - 6, 'text-anchor': 'end', class: 'thp-rel-tick' }, shortSession(last.sessionDate)));
  const box = documentRef.createElement('div');
  box.className = 'thp-rel';
  const head = documentRef.createElement('div');
  head.className = 'thp-detail-heading';
  // The reading above the chart says what the line did; the how-to caption left and the method
  // (rebased to 100 on the first session; the scatter compares this line with its 50-session average) is the head's hover.
  head.textContent = `시장(SPY)과 견준 대표 ETF ${etf}, 최근 ${series.length}거래일`;
  head.title = `${shortSession(series[0].sessionDate)}을 100으로 놓은 ${etf} ÷ SPY 상대가격(${shortSession(last.sessionDate)} ${last.value.toFixed(1)}). 섹터 회전 그래프의 점은 이 선을 50거래일 평균과 견준 값입니다.`;
  box.append(head, svg);
  return box;
}

export function renderThemeDetailSummary({ documentRef, root, store, themeId = null }) {
  const host = documentRef?.getElementById('theme-detail-native-summary');
  if (!host) return;
  const detail = selectSelectedThemeDetail(store?.getState?.() || {});
  const requestedId = String(themeId || root?._currentThemeId || detail?.id || '');
  if (!detail || !requestedId || String(detail.id) !== requestedId) {
    for (const node of [host, documentRef.getElementById('theme-detail-native-next')]) if (node) { node.replaceChildren(); node.hidden = true; }
    return;
  }
  const make = (tag, className, text = null) => { const node = documentRef.createElement(tag); if (className) node.className = className; if (text != null) node.textContent = text; return node; };
  const slot = (tag, className, id) => { const node = make(tag, className); node.id = id; node.hidden = true; return node; };
  // The head: one named value for the theme's day — its members' median on the close (DESIGN §3), the ETF only under its name.
  const header = make('div', 'thp-summary-header thp-summary-head'); // the title row (one name, one value)
  const title = make('div', 'thp-summary-title', detail.label);
  const day = themeMedianDay(detail, screenerRowMap(store));
  const value = make('span', 'thp-summary-pct', day ? `${day.label} ${signedText(day.median, 1)}%` : '당일 등락 대기');
  value.style.color = dirColor(day?.median ?? null, 1);
  if (day) value.title = `${shortSession(day.session)} 종가, 구성 종목 ${day.n}개 하루 등락의 중앙값`;
  const etfPct = detail.etf ? finite(detailQuote(detail, detail.etf)?.pct) : null;
  const meta = make('span', 'thp-summary-meta', detail.etf ? ` ${detail.etf} ` : '');
  if (etfPct != null) { const q = make('span', null, `${signedText(etfPct, 2)}%`); q.dataset.quoteSym = detail.etf; q.style.color = dirColor(etfPct, 2); meta.append(q); }
  const membership = detail.membershipPolicy || {};
  title.title = `AIO 참고 테마 분류, ${membership.observedAt ? `구성 기준 ${String(membership.observedAt).slice(0, 10)}(분류 검토일, 가격 기준일 아님)` : '구성 기준일 미검증'}. 시세 출처: ${detail.source}, 구성 출처: ${membership.source || 'AIO curated taxonomy'}`;
  title.setAttribute('data-source-kind', membership.sourceKind || 'REFERENCE');
  title.setAttribute('data-operational-use', membership.allowedUse === 'decision' ? 'decision' : 'reference-only');
  title.append(meta);
  header.append(title, value);
  const block = (heading) => { const box = make('section', 'thp-block'); box.append(make('h3', 'thp-detail-heading', heading)); return box; };
  // 1. The stage and the move against the market.
  const stage = block('단계와 시장 대비');
  const reading = slot('ul', 'thp-reading', 'theme-detail-reading');
  reading.dataset.headline = '';
  // Without the produced ETF history the stage's own basis is the visual: the members' median against the index on the
  // two windows the stage is judged on (no empty chart frame).
  const relative = relativeStrengthChart(documentRef, root, detail) || stageBars(documentRef, root, detail);
  stage.append(reading, ...(relative ? [relative] : []));
  // 2. The split inside the theme: the pair's lead (software, chips) or the sub-theme flow's read, then the sub-theme bars.
  const { flow, rows, themeName } = themeFlowOf(root, store, detail.id, detail.etf || null, detail.label);
  const split = block('테마 안 갈림');
  if (flow.rows.length) {
    const basis = basisOf(rows, store?.getState?.()?.screener?.metadata || null, root?._aioHistory || []);
    if (flow.read) { const lead = make('p', 'flow-lead', flow.read); if (basis?.stale) lead.title = `${basis.label}, ${basis.note}`; split.append(lead); }
    // One block, one basis: the sentence ranks the sub-themes on 3 months, so the bars are the 3-month values; the
    // 1-month column sits in the raw table under them.
    const bars = make('div', 'theme-detail-sub-bars');
    const max = Math.max(1, ...flow.rows.map((group) => Math.abs(group.ret3m ?? 0)));
    for (const group of flow.rows) {
      const line = make('div', 'stock-read-bars');
      const item = make('div', 'stock-read-bar-row');
      item.append(signedBar(documentRef, group.ret3m ?? 0, max), make('span', 'stock-read-bar-value', `3개월 ${pctText(group.ret3m)}`));
      line.append(make('span', 'stock-read-bar-label', group.smallSample ? `${group.name}(참고)` : group.name), item);
      bars.append(line);
    }
    split.append(bars, subthemeTable(documentRef, flow.rows));
  }
  if (['software', 'semiconductor', 'ai_infra'].includes(String(detail.id))) {
    // The pair's lead names its own window; its bars (the groups on that window) replace the 3-month lead and bars,
    // and the sub-themes' 3-month and 1-month values stay in the raw table.
    import('../../components/themes-rotation.js').then(({ themeRotationPair }) => {
      const nodes = themeRotationPair(documentRef, root, String(detail.id));
      if (!nodes || !split.isConnected) return;
      split.querySelector(':scope > .flow-lead')?.remove();
      split.querySelector(':scope > .theme-detail-sub-bars')?.remove();
      split.insertBefore(nodes[0], split.children[1] || null);
      nodes[0].after(nodes[1]);
      split.hidden = false;
    }).catch(() => {});
  }
  split.hidden = !flow.rows.length;
  // 3. Why: the reasons (renderThemeDetailTeach), the leaders' company events and the members' next reports.
  const why = block('왜');
  why.append(slot('div', 'theme-detail-native-section thp-why', 'theme-detail-native-why'),
    ...[leaderEventsFor(documentRef, root, detail.leaders || []),
      themeCatalysts(documentRef, root, (detail.subThemes || []).flatMap((sub) => sub.tickers || []))].filter(Boolean));
  host.replaceChildren(header, stage, split, why);
  host.hidden = false;
  // The six criteria are the method fold after the member table.
  let method = documentRef.getElementById('theme-detail-method');
  if (!method) {
    method = kindFold(documentRef, 'method', '전문가 기준 6개', [slot('div', 'theme-detail-native-section thp-criteria', 'theme-detail-native-criteria-table')]);
    method.id = 'theme-detail-method';
    method.dataset.aioThemeDetailSurface = 'native-method';
    documentRef.getElementById('theme-detail-native-composition')?.insertAdjacentElement('afterend', method);
  }
  method.hidden = true;
  renderThemeDetailNext(documentRef, flow.next, themeName || detail.label);
}

// The stage's basis as two bars (6개월, 1개월 against the index, %p), from the playbook row the stage line reads.
function stageBars(documentRef, root, detail) {
  const row = root?.__aioThemePlaybook?.themes?.find((item) => item.market === 'US' && item.id === detail?.id);
  const rel = row?.relative;
  const pairs = [[`${rel?.trendKey === 'ret3m' ? '3개월' : '6개월'} 지수 대비`, rel?.trend], ['1개월 지수 대비', rel?.recent]].filter(([, value]) => finite(value) != null);
  if (!pairs.length) return null;
  const make = (tag, className, text = null) => { const node = documentRef.createElement(tag); node.className = className; if (text != null) node.textContent = text; return node; };
  const box = make('div', 'theme-detail-stage-bars');
  box.title = `구성 종목 수익률 중앙값 − ${rel.name || '지수'}`;
  const max = Math.max(1, ...pairs.map(([, value]) => Math.abs(value)));
  for (const [label, value] of pairs) {
    const line = make('div', 'stock-read-bars');
    const item = make('div', 'stock-read-bar-row');
    item.append(signedBar(documentRef, value, max), make('span', 'stock-read-bar-value', `${signedText(value, 1)}%p`));
    line.append(make('span', 'stock-read-bar-label', label), item);
    box.append(line);
  }
  return box;
}

// The sub-themes' windows as a raw table (closed): 3개월 and 1개월 medians, small samples marked.
function subthemeTable(documentRef, rows) {
  const table = documentRef.createElement('table');
  table.className = 'thp-sub-table';
  const head = table.createTHead().insertRow();
  for (const label of ['세부 테마', '3개월', '1개월']) { const th = documentRef.createElement('th'); th.scope = 'col'; th.textContent = label; head.append(th); }
  const body = table.createTBody();
  for (const group of rows) {
    const tr = body.insertRow();
    const th = documentRef.createElement('th');
    th.scope = 'row';
    th.textContent = group.smallSample ? `${group.name}(참고)` : group.name;
    tr.append(th);
    for (const value of [group.ret3m, group.ret1m]) { const td = tr.insertCell(); td.textContent = pctText(value); td.style.color = dirColor(value ?? null, 1); }
  }
  return kindFold(documentRef, 'raw-table', '세부 테마 3개월·1개월', [table]);
}

// The theme's day as one value: the median of its members' one-day moves on their latest close (screener rows).
/**
 * The line under a theme detail's head: the first open stage condition (theme-playbook basisText, plain words) as the
 * next fork, and that the stage holds until then. '' for a held stage or with every condition met.
 */
export function themeNextLine(row, name) {
  if (!row?.state || !THEME_STATES[row.state]) return '';
  const open = (row.basisText || []).filter((text) => / 미충족$/.test(text)).map((text) => stageConditionPlain(text, row.market))[0];
  return open ? `${withTopicParticle(name)} '${open}' 조건이 채워지는지가 다음 갈림길이고, 그 전까지는 '${stageWord(row.state)}' 단계가 이어지는 쪽입니다.` : '';
}

/** The 왜 block's day line: "12/2 하루 -3.1%는 엔비디아 의회 청문회(-3.2%) 영향이 컸습니다." '' without a qualifying event. */
export function themeDayCauseLine(root, store, themeId) {
  const detail = selectSelectedThemeDetail(store?.getState?.() || {});
  if (!detail || String(detail.id) !== String(themeId)) return '';
  const day = themeMedianDay(detail, screenerRowMap(store));
  // A cause explains the day only when the day was the theme's own: past the one-session line against the all-theme
  // reference of that session (theme-read.js themeDayOwnMove, the line 요약 reads). 12/8: 반도체 -0.2% against -0.0%
  // was given 마이크론's report (-1.9%) as its cause.
  if (!day) return '';
  const ledger = root?.[MARKET_DAY.key] || null;
  if (!themeDayOwnMove(day.median, universeDayMedian(ledger?.recent, day.session))) return marketDayLine(ledger, day) || withThemesDayLine(day);
  const cause = themeEventCause(sessionWhyRows(root), { ...membersOf(root, themeId), dir: Math.sign(day.median), day: root?.[MARKET_DAY.key] || null, group: `theme:${themeId}` });
  // The theme's own move with no linked report says so rather than leaving the 왜 line empty.
  if (!cause) return `${shortSession(day.session)} 하루 ${signedText(day.median, 1)}%는 테마만의 움직임이지만, 이유로 연결된 기사나 공시는 아직 없습니다.`;
  // A group's cause (move-reason.js): the members moved together under it ("12/4 하루 -6.4%는 오픈AI 매출 부진 보도에 엔비디아
  // 등이 함께 내린 결과입니다.").
  if (cause.group) return cause.who ? `${shortSession(day.session)} 하루 ${signedText(day.median, 1)}%는 ${cause.name}에 ${cause.who} 등이 함께 ${day.median < 0 ? '내린' : '오른'} 결과입니다.`
    : `${shortSession(day.session)} 하루 ${signedText(day.median, 1)}%는 ${cause.name}에 종목들이 함께 ${day.median < 0 ? '내린' : '오른'} 결과입니다.`;
  return `${shortSession(day.session)} 하루 ${signedText(day.median, 1)}%는 ${cause.name}(${signedText(cause.move, 1)}%) 영향이 컸습니다.`;
}

// A day the theme moved with the whole market (move-reason.js marketWide: the S&P 500 split and most sectors the same way)
// is said as the market's; the market's own cause is 오늘's and 시장 상태's to say. 12/10 하드웨어·기기 -3.1% and 필수소비재
// -1.4% on an 11-of-11-sector fall. '' on a day that was neither the theme's nor the market's.
export function marketDayLine(ledger, day) {
  if (!day || !marketWide(ledger, day.median, day.session)) return '';
  return `${shortSession(day.session)} 하루 ${signedText(day.median, 1)}%는 시장 전체가 함께 ${day.median < 0 ? '내린' : '오른'} 영향입니다.`;
}

/**
 * A day inside the one-session band of every theme's median that was not market-wide either (12/11 하드웨어·기기 +0.6%
 * beside 테마 종목 전체 0.0%): the move was the themes' common one, so no reason of the theme's own is named.
 */
export function withThemesDayLine(day) {
  if (!day || !Number.isFinite(day.median)) return '';
  return `${shortSession(day.session)} 하루 ${signedText(day.median, 1)}%는 테마 종목 전체와 비슷한 폭이라, 테마만의 이유로 움직인 날은 아닙니다.`;
}

export function themeMedianDay(detail, rowMap) {
  const syms = [...new Set([...(detail?.leaders || []), ...(detail?.subThemes || []).flatMap((sub) => sub.tickers || [])].map((sym) => String(sym).toUpperCase()))];
  const rows = syms.map((sym) => rowMap.get(sym)).filter((row) => finite(row?.ret1d) != null && row?.factorSessionDate);
  const session = rows.map((row) => String(row.factorSessionDate).slice(0, 10)).sort().at(-1);
  const values = rows.filter((row) => String(row.factorSessionDate).slice(0, 10) === session).map((row) => Number(row.ret1d));
  if (values.length < 3) return null;
  // The member count is the value's hover: the rotation bars count the whole membership, this the members priced that day.
  return { median: median(values), n: values.length, session, label: `${String(detail.label).split('/')[0]} 테마 ${shortSession(session)} 하루` };
}

// v57.50 (W1 request): the theme detail continues where its reading points — themeDetailFlow().next (the screener search
// and 시장 폭). v59.51: with the 'AI에게 묻기' chips (the legacy #page-theme-detail block's three, on the
// shared _aioAskInPanel handler) they close the panel, after the members, instead of sitting mid-panel.
export function renderThemeDetailNext(documentRef, next, askName) {
  const host = documentRef?.getElementById('theme-detail-native-next');
  if (!host) return;
  host.replaceChildren();
  if (Array.isArray(next) && next.length) {
    const nav = documentRef.createElement('nav');
    nav.className = 'flow-next';
    nav.id = 'theme-detail-next';
    nav.setAttribute('aria-label', '이어서 볼 곳');
    host.append(nav);
    renderNextSteps(documentRef, nav, next);
  }
  host.append(askRow(documentRef, [['성장 동력', `${askName} 테마의 성장 동력과 지금 흐름을 설명해줘`], ['경쟁 구도', `${askName} 테마의 경쟁 구도를 정리해줘`], ['위험 요소', `${askName} 테마의 위험 요소와 확인할 지표를 정리해줘`]], 'thp-ask-row'));
  host.hidden = false;
}

export function detailQuote(detail, symbol) {
  const quote = detail?.quotes?.[symbol];
  if (!quote || typeof quote !== 'object') return null;
  const price = finite(quote.price);
  const pct = finite(quote.pct);
  const currency = quote.currency ? String(quote.currency).trim().toUpperCase() : null;
  return price == null && pct == null ? null : { price, pct, currency };
}

export function compositeDetailPct(detail, subTheme) {
  if (subTheme?.etf) {
    const etfQuote = detailQuote(detail, subTheme.etf);
    if (finite(etfQuote?.pct) != null) return etfQuote.pct;
  }
  const weighted = Object.entries(subTheme?.weights || {})
    .map(([symbol, weight]) => ({ quote: detailQuote(detail, symbol), weight: Number(weight) }))
    .filter((row) => finite(row.quote?.pct) != null && Number.isFinite(row.weight) && row.weight > 0);
  if (weighted.length) {
    const totalWeight = weighted.reduce((sum, row) => sum + row.weight, 0);
    if (totalWeight > 0) return weighted.reduce((sum, row) => sum + row.quote.pct * row.weight, 0) / totalWeight;
  }
  const pcts = (subTheme?.tickers || [])
    .map((symbol) => detailQuote(detail, symbol)?.pct)
    .filter((value) => finite(value) != null);
  return pcts.length ? pcts.reduce((sum, value) => sum + value, 0) / pcts.length : null;
}

export function renderThemeDetailComposition({ documentRef, root, store, themeId = null }) {
  const host = documentRef?.getElementById('theme-detail-native-composition');
  if (!host) return;
  const detail = selectSelectedThemeDetail(store?.getState?.() || {});
  const requestedId = String(themeId || root?._currentThemeId || detail?.id || '');
  if (!detail || !requestedId || String(detail.id) !== requestedId) {
    host.replaceChildren();
    host.hidden = true;
    return;
  }

  const screenerRows = screenerRowMap(store);
  const seen = new Set();
  const members = (detail.subThemes || []).flatMap((subTheme) => (subTheme.tickers || []).map((symbol) => ({ sym: String(symbol).toUpperCase(), group: subTheme.name || '' })))
    .filter((member) => (seen.has(member.sym) ? false : seen.add(member.sym))).map((member) => ({ ...member, label: member.sym, row: screenerRows.get(member.sym) || null }));
  const rerender = () => { if (String(root?._currentThemeId || '') === String(detail.id)) { renderThemeDetailComposition({ documentRef, root, store }); renderThemeDetailTeach({ documentRef, root, store }); } };
  const parts = [];
  const teach = themeTeachFor({ root, store, market: 'US', themeId: detail.id });
  // v58.75 (persona review): a Finviz-style member table (1주·1개월·3개월·6개월, 50일선·52주 고점 거리, 20일 평균 대비
  // 거래량, sortable) separates leaders from laggards.
  const table = members.some((member) => member.row) ? memberTable(documentRef, root, members, { onSort: rerender, showGroup: (detail.subThemes || []).length > 1, ariaLabel: `${detail.label} 구성 종목 표`, roles: teach?.roles || null }) : null;
  const roleFold = table ? memberRoleParts(documentRef, teach, members) : null;
  if (table) parts.push(table.lead, table.region, table.basis, ...(roleFold ? [roleFold] : []));
  else parts.push(Object.assign(documentRef.createElement('p'), { className: 'thp-detail-empty', textContent: '구성 종목의 기간 수익률 기록을 아직 받지 못했습니다.' }));
  // The members' period table is a raw table; it keeps its open state across repaints.
  const fold = kindFold(documentRef, 'raw-table', `구성 종목 ${members.length}개, 기간 수익률과 추세 위치`, parts);
  fold.open = !!root._aioMemberTableOpen;
  fold.addEventListener('toggle', () => { root._aioMemberTableOpen = fold.open; });
  host.replaceChildren(fold);
  host.hidden = false;
}

export function subthemeDayCards(documentRef, detail) {
  const subThemes = documentRef.createElement('div');
  subThemes.className = 'thp-subtheme-list';
  (detail.subThemes || []).forEach((subTheme) => {
    const card = documentRef.createElement('section');
    card.className = 'thp-subtheme-card';
    const title = documentRef.createElement('div');
    title.className = 'thp-subtheme-title';
    const name = documentRef.createElement('span');
    name.textContent = subTheme.name || '세부 테마';
    name.className = 'thp-subtheme-name';
    if (subTheme.etf) {
      const etfLabel = documentRef.createElement('span');
      etfLabel.textContent = `, ${subTheme.etf}`;
      etfLabel.className = 'thp-subtheme-etf';
      name.appendChild(etfLabel);
    }
    const pct = compositeDetailPct(detail, subTheme);
    const performance = documentRef.createElement('span');
    performance.textContent = pct == null ? '시세 대기' : `${signedText(pct, 2)}%`;
    performance.className = 'thp-subtheme-pct';
    performance.style.color = dirColor(pct, 2);
    title.append(name, performance);
    card.appendChild(title);

    const tickers = documentRef.createElement('div');
    tickers.className = 'thp-ticker-chips';
    (subTheme.tickers || []).forEach((symbol) => {
      const quote = detailQuote(detail, symbol);
      const chip = documentRef.createElement('span');
      chip.textContent = symbol;
      if (quote?.pct != null) { const move = documentRef.createElement('span'); move.dataset.quoteSym = symbol; move.dataset.quotePrefix = ' '; move.textContent = ` ${signedText(quote.pct, 2)}%`; chip.append(move); }
      chip.dataset.action = 'showTicker';
      chip.dataset.arg = symbol;
      chip.title = `${symbol} 분석`;
      chip.className = 'thp-ticker-chip';
      tickers.appendChild(chip);
    });
    if (!tickers.childElementCount) {
      const empty = documentRef.createElement('span');
      empty.textContent = '구성종목 없음';
      empty.className = 'thp-detail-empty';
      tickers.appendChild(empty);
    }
    card.appendChild(tickers);
    subThemes.appendChild(card);
  });

  if (!subThemes.childElementCount) {
    const empty = documentRef.createElement('div');
    empty.textContent = '세부 테마 구성 데이터가 없습니다.';
    empty.className = 'thp-detail-empty';
    subThemes.appendChild(empty);
  }
  return subThemes;
}

// v58.75 (persona review, A-2·5): folded, how an expert picks inside a theme — the role counts against the members' median,
// each role's definition, its pro and con, the members that fit it now, and the liquidity / earnings flags. v59.51: the
// role count and the 50-day share left the face (one line over the table) for this fold.
export function memberRoleParts(documentRef, teach, members = []) {
  const roles = teach?.roles;
  if (!roles?.measured) return null;
  const make = (tag, text, className) => { const node = documentRef.createElement(tag); if (text != null) node.textContent = text; if (className) node.className = className; return node; };
  const count = (key) => [...roles.roles.values()].filter((info) => info.role === key).length;
  const sma = members.map((member) => readRowNumber(member.row, 'pctSma50', 'display')).filter((value) => value != null);
  const fold = make('details', null, 'thp-roles-fold');
  fold.dataset.foldKind = 'method'; // role rules and counts: method depth, named as such
  fold.append(make('summary', '계산 방법 — 종목 역할(주도·후발·이탈) 나누는 기준'),
    make('p', `역할 분포: ${Object.entries(MEMBER_ROLES).map(([key, role]) => `${role.label} ${count(key)}`).join('·')}종목, 나머지는 중간(구성 종목 중앙값 1개월 ${pctText(roles.stats.ret1m)}, 3개월 ${pctText(roles.stats.ret3m)} 기준).${sma.length ? ` 50일선 위 ${sma.filter((value) => value > 0).length}/${sma.length}종목.` : ''}`, 'thp-detail-body'));
  for (const [key, role] of Object.entries(MEMBER_ROLES)) {
    const examples = teach.examples?.[key] || [];
    const p = make('p', null, 'thp-detail-body');
    p.append(make('strong', role.name), documentRef.createTextNode(` — ${role.rule}. 장점: ${role.pro} 단점: ${role.con} 지금: ${examples.length ? examples.join(', ') : '해당 종목 없음'}.`));
    fold.append(p);
  }
  const infos = [...roles.roles.entries()];
  const thin = infos.filter(([, info]) => info.thin).map(([sym]) => sym);
  const due = infos.filter(([, info]) => info.earnings).map(([sym, info]) => `${sym} ${info.earnings}`);
  fold.append(make('p', `유동성: 30일 평균 거래대금 2,000만 달러 미만 ${thin.length ? `${thin.length}종목(${thin.slice(0, 6).join(', ')}${thin.length > 6 ? ' 외' : ''}) — 사고팔 때 호가 차이로 비용이 커질 수 있습니다` : '종목 없음'}. 실적 일정: ${teach.calendar ? (due.length ? `${due.join(', ')} — 발표 전후 하루 변동이 평소보다 커질 수 있습니다` : '달력 주간에 없음') : teach.row?.market === 'KR' ? '실적 달력은 미국 종목만 있어 미확인' : '달력 미확인'}. 바닥 다지기(베이스) 구조는 종목 차트에서 확인합니다.`, 'thp-detail-body'));
  return fold;
}

/**
 * A member list's head: the week's median and how many members rose, against the three months, and the two ends by the
 * three months. Two sentences, two figures. '' with fewer than four members carrying both windows.
 */
// `recent`: the day ledger's per-stock daily returns (market-day.json recent.rows) — the client screener row carries no
// `rets`, so the basket's own volatility is read from the ledger.
export function memberHead(members, label, recent = null) {
  const value = (member, key) => finite(member?.row ? readRowNumber(member.row, key, 'display') : null);
  const both = (members || []).map((member) => ({ name: member.label, w: value(member, 'ret5d'), q: value(member, 'ret3m') })).filter((m) => m.w != null && m.q != null);
  if (both.length < 4) return '';
  const week = median(both.map((m) => m.w)), quarter = median(both.map((m) => m.q));
  const up = both.filter((m) => m.w > 0).length, neg = both.filter((m) => m.q < 0).length;
  const who = up === both.length ? '모두가' : up * 3 >= both.length * 2 ? '대부분이' : '절반 남짓이';
  const longTail = quarter < 0 ? (neg === both.length ? '3개월로는 모두 아직 마이너스입니다' : '3개월로는 아직 회복 전입니다') : '3개월로도 앞서 있습니다';
  const moved = RULES.faces.weekMovePct;
  // A large latest session leads (member-day.js: the members' median day against their own volatility); the week follows.
  const day = memberDayMove((members || []).map((member) => ({ d1: value(member, 'ret1d'), rets: Array.isArray(member?.row?.rets) ? member.row.rets : Array.isArray(recent?.rows?.[member?.sym]) ? recent.rows[member.sym] : null,
    date: String(member?.row?.factorSessionDate || member?.row?.observedAt || '').slice(0, 10) || null })));
  // A material day (minor tier or above) that went against the week leads too: the week figure alone hid it.
  if (dayLeadsWeek(day, week)) {
    const fell = day.median < 0;
    const sameWay = (fell && week < 0) || (!fell && week > 0);
    const ranked = [...both].sort((a, b) => b.q - a.q);
    return `${withTopicParticle(label)} ${shortDate(day.date)} 하루 중간값 ${signedText(day.median, 1)}%로 ${day.large ? '크게 ' : ''}${fell ? '내렸습니다' : '올랐습니다'}. ${sameWay ? `그날까지 한 주 중간값도 ${signedText(week, 1)}%로 같은 방향입니다` : `그 하루를 넣고도 한 주 중간값은 아직 ${signedText(week, 1)}%입니다`}. 3개월로 앞선 쪽은 ${ranked.slice(0, 2).map((m) => m.name).join('·')}, 뒤처진 쪽은 ${ranked.slice(-2).reverse().map((m) => m.name).join('·')}입니다.`;
  }
  // The conclusion (the week's move) stands alone; who moved and the three months follow it.
  const first = week >= moved ?`${withTopicParticle(label)} 이번 주 중간값 ${signedText(week, 1)}% 반등했습니다. 구성 종목 ${who} 올랐${quarter < 0 ? '지만' : '고'}, ${longTail}.`
    : week <= -moved ?`${withTopicParticle(label)} 이번 주 중간값 ${signedText(week, 1)}%로 내렸습니다. ${quarter >= 0 ? '그래도 3개월로는 아직 앞서 있습니다' : '3개월로도 약한 흐름이 이어집니다'}.`
      : `${withTopicParticle(label)} 이번 주 큰 움직임이 없었습니다. 3개월 중간값은 ${signedText(quarter, 1)}%입니다.`;
  const ranked = [...both].sort((a, b) => b.q - a.q);
  // The 3-month window is already named in the first sentence: the head keeps two figures.
  return `${first} 그 기간 앞선 쪽은 ${ranked.slice(0, 2).map((m) => m.name).join('·')}, 뒤처진 쪽은 ${ranked.slice(-2).reverse().map((m) => m.name).join('·')}입니다.`;
}

export const MEMBER_COLUMNS = Object.freeze([['ret5d', '1주'], ['ret1m', '1개월'], ['ret3m', '3개월'], ['ret6m', '6개월'], ['pctSma50', '50일선 대비'], ['pctFrom52wHigh', '52주 장중 고점 대비'], ['rvol20', '거래량 배수']]);
/**
 * Sortable member table from published screener rows. members: [{ sym, label, group?, row }]. The 3개월 top and bottom
 * third carry a plain flag (a rank fact, not a grade). Sort state lives on root so a repaint keeps it.
 */
export function memberTable(documentRef, root, members, { onSort, showGroup = false, ariaLabel = '구성 종목 표', basisDate = null, roles = null, headLead = false } = {}) {
  // v58.75 (persona review, A-5): with member roles (theme-criteria.js memberRoles) the last column names the role and its
  // liquidity / earnings flags instead of the 3개월 third.
  const roleMap = roles?.measured ? roles.roles : null;
  const sort = root._aioMemberSort && MEMBER_COLUMNS.some(([key]) => key === root._aioMemberSort.key) ? root._aioMemberSort : { key: 'ret3m', dir: -1 };
  // Boundary contract (stage 2): a member's published numbers are read through the readiness contract.
  const memberValue = (member, key) => readRowNumber(member.row, key, 'display');
  const ranked = members.filter((member) => memberValue(member, 'ret3m') != null).sort((a, b) => memberValue(b, 'ret3m') - memberValue(a, 'ret3m'));
  const third = ranked.length >= 6 ? Math.floor(ranked.length / 3) : 0;
  const top = new Set(ranked.slice(0, third).map((member) => member.sym)), bottom = new Set(third ? ranked.slice(-third).map((member) => member.sym) : []);
  const sorted = [...members].sort((a, b) => {
    const va = memberValue(a, sort.key), vb = memberValue(b, sort.key);
    if (va == null && vb == null) return a.sym.localeCompare(b.sym);
    if (va == null) return 1;
    if (vb == null) return -1;
    return (va - vb) * sort.dir;
  });
  const make = (tag, text, className) => { const n = documentRef.createElement(tag); if (text != null) n.textContent = text; if (className) n.className = className; return n; };
  const table = make('table', null, 'thp-member-table');
  const head = make('thead'), hr = make('tr');
  const lastLabel = roleMap ? '역할' : '3개월 순위';
  const labels = ['종목', ...(showGroup ? ['세부 테마'] : []), ...MEMBER_COLUMNS.map(([, label]) => label), lastLabel];
  hr.append(make('th', '종목'));
  if (showGroup) hr.append(make('th', '세부 테마', 'thp-member-group'));
  for (const [key, label] of MEMBER_COLUMNS) {
    const th = make('th');
    th.dataset.col = key;
    th.setAttribute('aria-sort', sort.key === key ? (sort.dir < 0 ? 'descending' : 'ascending') : 'none');
    const button = make('button', `${label}${sort.key === key ? (sort.dir < 0 ? ' ↓' : ' ↑') : ''}`, 'thp-member-sort');
    button.type = 'button';
    button.dataset.sortKey = key;
    button.addEventListener('click', () => {
      const dir = sort.key === key ? -sort.dir : -1;
      root._aioMemberSort = { key, dir };
      onSort?.();
      documentRef.querySelector(`.thp-member-sort[data-sort-key="${key}"]`)?.focus?.({ preventScroll: true });
      root._aioAnnounce?.(`${label} ${dir < 0 ? '높은 순' : '낮은 순'}으로 정렬했습니다`);
    });
    th.append(button);
    hr.append(th);
  }
  hr.append(make('th', lastLabel));
  head.append(hr);
  const body = make('tbody');
  const fmt = (key, value) => (value == null ? '—' : key === 'rvol20' ? `${value.toFixed(2)}배` : `${signedText(value, 1)}%`);
  // Fifteen rows first (the sort decides which); the rest on request, so a 40-name theme does not run a screen long.
  const shown = root._aioMemberAll || sorted.length <= 18 ? sorted : sorted.slice(0, 15);
  for (const member of shown) {
    const tr = make('tr');
    const cell = make('td');
    const button = make('button', member.label, 'breadth-drill-symbol');
    button.type = 'button';
    button.dataset.action = 'showTicker';
    button.dataset.arg = member.sym;
    if (member.label !== member.sym) button.title = member.sym;
    cell.append(button);
    tr.append(cell);
    if (showGroup) tr.append(make('td', member.group || '—', 'thp-member-group'));
    for (const [key] of MEMBER_COLUMNS) {
      const value = memberValue(member, key);
      const td = make('td', fmt(key, value), `is-num${value == null || key === 'rvol20' || !directionOf(value) ? '' : directionOf(value) === 'up' ? ' is-up' : ' is-down'}${sort.key === key ? ' is-sorted' : ''}`);
      td.dataset.col = key;
      tr.append(td);
    }
    if (roleMap) {
      const info = roleMap.get(member.sym) || {};
      const flags = [info.thin ? '거래대금 적음' : null, info.earnings ? `실적 ${info.earnings}` : null].filter(Boolean);
      tr.append(make('td', [info.role ? MEMBER_ROLES[info.role].label : '—', ...flags].join(', '), `thp-member-flag${info.role ? ` is-${info.role}` : ''}`));
    } else tr.append(make('td', top.has(member.sym) ? '상위 1/3' : bottom.has(member.sym) ? '하위 1/3' : '', top.has(member.sym) ? 'thp-member-flag is-top' : bottom.has(member.sym) ? 'thp-member-flag is-bottom' : 'thp-member-flag'));
    [...tr.children].forEach((td, index) => { td.dataset.label = labels[index]; });
    body.append(tr);
  }
  table.append(head, body);
  const region = make('div', null, 'aio-table-scroll thp-member-scroll');
  region.setAttribute('role', 'region');
  region.setAttribute('aria-label', `${ariaLabel}, 가로 스크롤`);
  region.tabIndex = 0;
  region.append(table);
  const name = (member) => member.label;
  // One line over the table, names only (the numbers are in the table; the 50-day share is in the
  // roles fold).
  const ends = ranked.length >= 4 ? `3개월 기준 앞선 종목은 ${ranked.slice(0, 3).map(name).join('·')}, 뒤처진 종목은 ${ranked.slice(-2).reverse().map(name).join('·')}입니다.` : '';
  // The 한국 panel's head (headLead): the week against the three months in plain words — a rebound inside a longer fall,
  // or a fall inside a rise — then the two ends (two figures at most); the US panel heads with its stage reading.
  const lead = make('p', headLead ? memberHead(members, ariaLabel.replace(/ 구성 종목 표$/, ''), root?.[MARKET_DAY.key]?.recent || null) || ends : ends, 'thp-detail-body');
  if (headLead) lead.dataset.headline = ''; // the 한국 theme panel's head sentence (DESIGN §6.1-1); the US panel heads with its reading
  const latestMemberSession = latestSessionRows(members, (member) => stampDay(member.row?.factorSessionDate)).basis;
  // The close date stays; how to read the columns is its hover. A US member close older than the close still arriving names
  // it (page-close.js otherCloseLabel, empty when the members' close is the topbar's).
  const usOnly = members.length > 0 && members.every((member) => !/\.K[SQ]$/i.test(String(member.sym || '')));
  const memberLabel = latestMemberSession ? (usOnly && otherCloseLabel(latestMemberSession, '종가 기준', undefined, root?._aioHistory)) || `${shortSession(latestMemberSession)} 종가 기준` : '종가 기준일 미확인';
  const basis = make('p', basisDate || memberLabel, 'thp-perf-basis');
  basis.title = `거래량 배수 = 최근 거래량 ÷ 20일 평균, ${roleMap ? "역할은 아래 '계산 방법 — 종목 역할' 접힘의 정의" : `3개월 순위는 이 표 안에서의 위치(기록 ${ranked.length}종목)`}`;
  if (sorted.length > 18) {
    const more = make('button', root._aioMemberAll ? '정렬 순 상위 15종목만 보기' : `전체 ${sorted.length}종목 보기`, 'theme-strength-more thp-member-more');
    more.type = 'button';
    more.addEventListener('click', () => { root._aioMemberAll = !root._aioMemberAll; onSort?.(); });
    basis.append(' ', more);
  }
  return { lead, region, basis };
}

// v58.75 (persona review): what is scheduled for the theme's members — the published earnings calendar week and the
// four-week estimate revisions (consensus-estimates.json fwd.up4w / down4w). Both load once; their arrival repaints the
// page through its input registration (src/ui/pages/themes.js onRouteInputs).
export function themeCatalysts(documentRef, root, symbols) {
  if (!root[EARNINGS_CALENDAR.key]) refreshSharedArtifact(root, EARNINGS_CALENDAR).catch(() => {});
  if (!root[CONSENSUS_KEY]) requestConsensusEstimates(root);
  const calendar = root[EARNINGS_CALENDAR.key];
  const briefs = root[EVENT_BRIEFS.key] || null;
  if (!briefs) refreshSharedArtifact(root, EVENT_BRIEFS).catch(() => {});
  const lines = [];
  const nowMs = Date.now();
  // The calendar week split by the clock (theme-criteria.js themeEarnings, the criteria's and the roles' split too): a
  // report already out is 최근 실적 with the price's answer (earnings-summary.js reactionSaid, the one wording), one still
  // ahead stays 다음 실적; three names a line, the rest counted.
  const split = themeEarnings(calendar, symbols, { nowMs });
  if (split) {
    const { past, ahead } = split;
    // One company a row: a sentence of three companies carried six figures.
    const more = (list) => (list.length > 3 ? [`외 ${list.length - 3}건`] : []);
    const nameOf = (symbol) => root?.AIO_TICKER_NAME_REGISTRY?.entries?.[symbol]?.kr || symbol;
    if (past.length) {
      lines.push(['최근 실적', [...past.slice(0, 3).map((row) => {
        const brief = briefs ? latestBriefFor(briefs, row.symbol, { nowMs }) : null;
        const answer = brief?.kind === 'earnings' ? reactionSaid(brief, root?._aioAfterHours || null).text : '';
        return `${nameOf(row.symbol)} ${answer || shortSession(row.date)}`;
      }), ...more(past)]]);
    }
    if (ahead.length) lines.push(['다음 실적', [...ahead.slice(0, 3).map((row) => `${nameOf(row.symbol)} ${whenText(row)}`), ...more(ahead)]]);
  }
  // The four-week estimate-revision count left this box — the expert fold's '이 흐름의 이유' prints
  // the same count (theme-criteria.js revisionCounts); the consensus still loads here for that reason and the criteria.
  if (!lines.length) return null;
  const box = documentRef.createElement('div');
  box.className = 'thp-catalysts';
  const head = documentRef.createElement('div');
  head.className = 'thp-detail-heading';
  head.textContent = '실적 발표';
  box.append(head, ...lines.flatMap(([label, rows]) => {
    const name = documentRef.createElement('p'); name.className = 'thp-detail-body'; const b = documentRef.createElement('b'); b.textContent = label; name.append(b);
    const list = documentRef.createElement('ul'); list.className = 'thp-catalysts__list';
    list.append(...rows.map((text) => { const li = documentRef.createElement('li'); li.textContent = text; return li; }));
    return [name, list];
  }));
  return box;
}

export function renderThemeDetailLeaders({ documentRef, root, store, themeId = null }) {
  const host = documentRef?.getElementById('theme-detail-native-leaders');
  if (!host) return;
  const detail = selectSelectedThemeDetail(store?.getState?.() || {});
  const requestedId = String(themeId || root?._currentThemeId || detail?.id || '');
  if (!detail || !requestedId || String(detail.id) !== requestedId) {
    host.replaceChildren();
    host.hidden = true;
    return;
  }

  const heading = documentRef.createElement('h3');
  heading.textContent = '구성 종목 — 세부 테마별 하루 등락';
  heading.className = 'thp-detail-heading';
  // The members' raw table (composition) and the criteria method fold sit in this block, under the chips they expand.
  const composition = documentRef.getElementById('theme-detail-native-composition');
  const method = documentRef.getElementById('theme-detail-method');
  host.replaceChildren(heading, subthemeDayCards(documentRef, detail), ...[composition, method].filter(Boolean));
  host.hidden = false;
}

// The members' events of the session: the same 왜 rows 오늘, 브리핑 and 뉴스 print (why-rows.js — company events, the
// scheduled events and the reports that drew a session move, so 몽고DB's report reaction is here as it is there), the
// session's own moves only (a 장전 reaction is the next session's and sits under 최근 실적), the three largest moves. Each
// row in the leader-events grammar: date · company and event · move. market-day.json loads once; its landing repaints
// this panel through the page's input registration (themes.js onRouteInputs).
function memberSessionRows(root, symbols) {
  const day = root?.[MARKET_DAY.key] || null;
  if (!day) {
    if (root) refreshSharedArtifact(root, MARKET_DAY).catch(() => {});
    return [];
  }
  const members = new Set(symbols.map((symbol) => String(symbol).toUpperCase()));
  const date = say('{d}', { d: shortDate(day.sessions?.us) });
  return sessionWhyRows(root).filter((row) => row.sym && members.has(String(row.sym).toUpperCase()) && !row.basis && row.move && row.what?.text)
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change)).slice(0, 3)
    .map((row) => ({ sym: row.sym, label: row.label, parts: { date, line: say('{n} {w}', { n: row.label, w: row.what }), move: say('{m}', { m: row.move }),
      more: row.moreText ? { text: row.moreText } : null } }));
}

function leaderEventsFor(documentRef, root, symbols) {
  const rows = memberSessionRows(root, symbols);
  if (!rows.length) return null;
  const box = documentRef.createElement('div');
  box.className = 'leader-events thp-leader-events';
  const title = documentRef.createElement('p');
  title.className = 'leader-events__title';
  title.textContent = '대표 종목 소식';
  const list = documentRef.createElement('ul');
  list.className = 'leader-events__list';
  rows.forEach((row) => list.append(leaderEventRowNode(documentRef, row, 'leader-events')));
  box.append(title, list);
  return box;
}

// The theme's day in one line from its leaders' quotes (the screener semantics fixture reads it).
export function themeDayLine(detail) {
  const pct = finite(detail?.pct);
  if (pct == null) return '당일 등락: 시세 대기';
  const priced = (detail.leaders || []).map((symbol) => ({ symbol, pct: detailQuote(detail, symbol)?.pct })).filter((row) => finite(row.pct) != null).sort((a, b) => b.pct - a.pct);
  // R1-02: a member printed as 0.0% is not counted as rising — the count follows the printed sign (directionOf).
  const up = priced.filter((row) => directionOf(row.pct, 1) === 'up').length;
  const ends = priced.length >= 2 ? `, 최강 ${priced[0].symbol} ${signedText(priced[0].pct, 1)}%·최약 ${priced.at(-1).symbol} ${signedText(priced.at(-1).pct, 1)}%` : '';
  return `당일 ${signedText(pct, 1)}%${priced.length ? `, ${priced.length}종목 중 ${up}종목 상승(${Math.round(up / priced.length * 100)}%)` : ''}${ends}`;
}
