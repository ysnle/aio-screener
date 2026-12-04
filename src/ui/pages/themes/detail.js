// Theme screens: one theme in detail — criteria, teach, summary, composition, members, leaders and the day details.
import { signedBar } from '../../components/signed-bar.js';
import { selectSelectedThemeDetail } from '../../../state/selectors/themes.js';
import { renderThemeDetailPlaybook, themeTeachFor, scenarioSplitText } from '../../components/theme-playbook-view.js';
import { themePlaybookForRoot } from '../../components/theme-playbook.js';
import { MEMBER_ROLES, macroMoves, revisionCounts, themeReasons } from '../../../domain/scenarios/theme-criteria.js';
import { THEME_STATES } from '../../../domain/scenarios/analogs.js';
import { headlineForCompany, sessionNewsWindow } from '../../../domain/briefing/news-picks.js';
import { selectNewsItems } from '../../../state/selectors/news.js';
import { themeDetailFlow } from '../../../domain/market/story/page-flow.js';
import { buildGroupStrength } from '../../../domain/themes/group-strength.js';
import { selectProducedRotation } from '../../../domain/themes/produced-rotation.js';
import { RRG_QUADRANT_WORDS, rrgQuadrantOf } from '../../../domain/themes/rrg.js';
import { benchmarkReturns, basisOf } from '../../components/theme-strength.js';
import { renderNextSteps } from '../../components/page-flow.js';
import { signedText, directionOf, finiteNumber as finite, median } from '../../../domain/shared/number.js';
import { refreshSharedArtifact } from '../../../data/shared-artifacts.js';
import { readRowNumber } from '../../../data/contracts/screener.js';
import { requestConsensusEstimates, CONSENSUS_KEY } from '../../../data/consensus-estimates.js';
import { isoDay, stampDay, latestSessionRows } from '../../../domain/shared/session-date.js';
import { askRow } from '../../components/ask-row.js';
import { noteFold } from '../../components/section-frame.js';
import { kindFold } from '../../components/indicator-face.js';
import { dirColor, screenerRowMap } from './shared.js';
import { shortSession } from './rrg.js';
import { EARNINGS_CALENDAR, EVENT_BRIEFS, MARKET_DAY } from '../../../data/artifact-registry.js';
import { leaderEventRows } from '../../../domain/market/day/company-events.js';
import { leaderEventRowNode } from '../../components/leader-events.js';
import { whenText, earningsMoment } from '../../../domain/fundamental/earnings-schedule.js';
import { latestBriefFor } from '../../../domain/briefing/event-briefs.js';
import { reactionSaid } from '../../../domain/briefing/earnings-summary.js';
import { otherCloseLabel } from '../../../domain/market/session/page-close.js';


// v58.75 (persona review): the theme's representative ETF against SPY over the produced 100 sessions (rotationHistory
// relativeStrength, rebased to 100 on the first session) — the line an RRG point summarises. No ETF, no chart.
export const stageWord = (state) => String(THEME_STATES[state] || '').split(' (')[0];
export const pctText = (value) => (finite(value) == null ? '—' : `${signedText(value, 1)}%`);

// v58.75 (persona review, teach-and-check A-3): the ETF's sector-rotation quadrant ten sessions ago (the produced trail)
// against now — a move the trail records, not a forecast.
export const RRG_MOVE_SESSIONS = 10;
export function rrgMoveOf(root, themeId) {
  const etf = (root?.THEME_MAP || []).find((theme) => theme?.id === themeId)?.etf || null;
  const item = etf ? selectProducedRotation(root?._serverDataMeta?.rotationHistory, etf, Date.now()) : null;
  if (!item || finite(item.rsRatio) == null || finite(item.rsMomentum) == null) return null;
  const points = (Array.isArray(item.trail) ? item.trail : []).filter((point) => finite(point?.rsRatio) != null && finite(point?.rsMomentum) != null && (!item.sessionDate || String(point.sessionDate) < String(item.sessionDate)));
  const past = points[points.length - RRG_MOVE_SESSIONS];
  if (!past) return null;
  const from = rrgQuadrantOf(past.rsRatio, past.rsMomentum), to = rrgQuadrantOf(item.rsRatio, item.rsMomentum);
  return { etf, from, to, fromWord: RRG_QUADRANT_WORDS[from], toWord: RRG_QUADRANT_WORDS[to], sessions: RRG_MOVE_SESSIONS };
}

// Same-session headlines that name a member which moved 2% or more (news-picks.js matcher: ticker or the company's own name).
export function themeHeadlines(root, store, members, session) {
  if (!session || !sessionNewsWindow(session)) return [];
  const timeline = root?._serverMarketTimeline || {};
  const news = [...selectNewsItems(store?.getState?.() || {}), ...(Array.isArray(root?._serverNewsIntraday) ? root._serverNewsIntraday : []),
    ...(timeline.current?.headlines || []), ...(Array.isArray(timeline.slots) ? timeline.slots : []).flatMap((slot) => slot?.headlines || [])];
  const telegram = Array.isArray(root?.AIO_TELEGRAM_CURRENT_ITEMS) ? root.AIO_TELEGRAM_CURRENT_ITEMS : [];
  if (!news.length && !telegram.length) return [];
  const movers = members.filter((member) => Math.abs(finite(member.row?.ret1d) ?? 0) >= 2 && String(member.row?.factorSessionDate || '').slice(0, 10) === session)
    .sort((a, b) => Math.abs(b.row.ret1d) - Math.abs(a.row.ret1d)).slice(0, 4);
  const out = [];
  for (const member of movers) {
    const hit = headlineForCompany({ symbol: member.sym, name: member.row?.name || '', move: member.row.ret1d, aliases: [root?.AIO_TICKER_NAME_REGISTRY?.entries?.[member.sym]?.kr] },
      { news, telegram, signals: root?.AIO_TELEGRAM_SIGNALS || [], session });
    const title = hit ? String(hit.kind === 'telegram' ? hit.text : hit.row?.titleKo || hit.row?.ko_title || hit.row?.title || '').trim() : '';
    if (title) out.push({ sym: member.sym, ret1d: member.row.ret1d, title: title.length > 90 ? `${title.slice(0, 87)}…` : title });
    if (out.length >= 2) break;
  }
  return out;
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
  const reasons = themeReasons({ row, tags: row.tags || [], moves: macroMoves(root?._aioHistory || [], teach.regime), crossroads: teach.crossroads,
    revisions: revisionCounts(teach.consensus, teach.measured.map((member) => member.sym)), rrgMove: row.market === 'US' ? rrgMoveOf(root, row.id) : null }).map((item) => item.text);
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
  if (readingHost) {
    const lines = [];
    const definition = THEME_STATES[row.state]?.match(/\((.*)\)$/)?.[1];
    lines.push(THEME_STATES[row.state] ? `지금 단계는 '${stageWord(row.state)}'입니다${definition ? ` — ${definition}` : ''}.` : '지금 단계는 판정 보류입니다 — 단계를 정하는 조건이 서로 엇갈립니다.');
    const etf = (root?.THEME_MAP || []).find((theme) => theme?.id === themeId)?.etf || null;
    const rel = relativeSeriesOf(root, etf);
    // The chart carries the whole window; the sentence says the last 20 sessions against the market.
    if (rel) lines.push(directionOf(rel.recent, 1) == null ? `대표 ETF ${etf}는 최근 20거래일 시장(SPY)과 비슷했습니다.` : `대표 ETF ${etf}는 최근 20거래일 시장(SPY)보다 ${Math.abs(rel.recent).toFixed(1)}% ${rel.recent > 0 ? '강했습니다' : '약했습니다'}.`);
    readingHost.replaceChildren(...lines.map((text) => make('li', text)));
    readingHost.hidden = !lines.length;
  }
  if (why) {
    const reasons = themeReasons({ row, tags: row.tags || [], moves: macroMoves(root?._aioHistory || [], teach.regime), crossroads: teach.crossroads,
      revisions: revisionCounts(teach.consensus, teach.measured.map((member) => member.sym)), rrgMove: rrgMoveOf(root, themeId), headlines: themeHeadlines(root, store, teach.measured, teach.after) });
    const list = make('ul', null, 'thp-why-list');
    reasons.forEach((item) => list.append(make('li', item.text)));
    // Which causes qualify is the heading's hover, not a line under the list.
    why.replaceChildren(...(reasons.length ? [list] : []));
    why.title = '거시 축 이동, 이익 전망 수정, 섹터 회전 이동, 선두 시나리오, 같은 날 보도처럼 데이터로 확인되는 원인만 적습니다.';
    why.hidden = !reasons.length;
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
    if (flow.read) split.append(make('p', 'flow-lead', basis?.stale ? `${basis.label}. ${flow.read}` : flow.read));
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
export function themeMedianDay(detail, rowMap) {
  const syms = [...new Set([...(detail?.leaders || []), ...(detail?.subThemes || []).flatMap((sub) => sub.tickers || [])].map((sym) => String(sym).toUpperCase()))];
  const rows = syms.map((sym) => rowMap.get(sym)).filter((row) => finite(row?.ret1d) != null && row?.factorSessionDate);
  const session = rows.map((row) => String(row.factorSessionDate).slice(0, 10)).sort().at(-1);
  const values = rows.filter((row) => String(row.factorSessionDate).slice(0, 10) === session).map((row) => Number(row.ret1d));
  if (values.length < 3) return null;
  return { median: median(values), n: values.length, session, label: `${String(detail.label).split('/')[0]} 테마(${values.length}종목 중앙값)` };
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
  fold.append(make('summary', '테마 안에서 종목 고르는 법 — 주도·후발·이탈'),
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

export const MEMBER_COLUMNS = Object.freeze([['ret5d', '1주'], ['ret1m', '1개월'], ['ret3m', '3개월'], ['ret6m', '6개월'], ['pctSma50', '50일선 대비'], ['pctFrom52wHigh', '52주 장중 고점 대비'], ['rvol20', '거래량 배수']]);
/**
 * Sortable member table from published screener rows. members: [{ sym, label, group?, row }]. The 3개월 top and bottom
 * third carry a plain flag (a rank fact, not a grade). Sort state lives on root so a repaint keeps it.
 */
export function memberTable(documentRef, root, members, { onSort, showGroup = false, ariaLabel = '구성 종목 표', basisDate = null, roles = null } = {}) {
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
  const lead = make('p', ranked.length >= 4
    ? `3개월 기준 앞선 종목은 ${ranked.slice(0, 3).map(name).join('·')}, 뒤처진 종목은 ${ranked.slice(-2).reverse().map(name).join('·')}입니다.`
    : '구성 종목의 기간 수익률 기록이 적어 앞선·뒤처진 종목을 나누지 않습니다.', 'thp-detail-body');
  const latestMemberSession = latestSessionRows(members, (member) => stampDay(member.row?.factorSessionDate)).basis;
  // The close date stays; how to read the columns is its hover. A US member close older than the close still arriving names
  // it (page-close.js otherCloseLabel, empty when the members' close is the topbar's).
  const usOnly = members.length > 0 && members.every((member) => !/\.K[SQ]$/i.test(String(member.sym || '')));
  const memberLabel = latestMemberSession ? (usOnly && otherCloseLabel(latestMemberSession, '종가 기준', undefined, root?._aioHistory)) || `${shortSession(latestMemberSession)} 종가 기준` : '종가 기준일 미확인';
  const basis = make('p', basisDate || memberLabel, 'thp-perf-basis');
  basis.title = `거래량 배수 = 최근 거래량 ÷ 20일 평균, ${roleMap ? "역할은 아래 '테마 안에서 종목 고르는 법'의 정의" : `3개월 순위는 이 표 안에서의 위치(기록 ${ranked.length}종목)`}`;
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
  const wanted = new Set(symbols.map((symbol) => String(symbol).toUpperCase()));
  const calendar = root[EARNINGS_CALENDAR.key];
  const briefs = root[EVENT_BRIEFS.key] || null;
  if (!briefs) refreshSharedArtifact(root, EVENT_BRIEFS).catch(() => {});
  const lines = [];
  if (Array.isArray(calendar?.earnings)) {
    const due = calendar.earnings.filter((row) => wanted.has(String(row?.symbol || '').toUpperCase()) && isoDay(row?.date))
      .sort((a, b) => a.date.localeCompare(b.date) || a.symbol.localeCompare(b.symbol));
    // v60.85 (replay 12/3): the calendar week split by the clock — a report already out is 최근 실적 with the price's answer
    // (earnings-summary.js reactionSaid, the one wording), one still ahead stays 다음 실적; three names a line, the rest counted.
    const nowMs = Date.now();
    const passed = (row) => { const at = earningsMoment(row)?.atMs; return Number.isFinite(at) ? at <= nowMs : row.date < new Date(nowMs).toISOString().slice(0, 10); };
    const more = (list) => (list.length > 3 ? ` 외 ${list.length - 3}건` : '');
    const past = due.filter(passed).reverse();
    const ahead = due.filter((row) => !passed(row));
    const nameOf = (symbol) => root?.AIO_TICKER_NAME_REGISTRY?.entries?.[symbol]?.kr || symbol;
    if (past.length) {
      lines.push(['최근 실적', `${past.slice(0, 3).map((row) => {
        const brief = briefs ? latestBriefFor(briefs, row.symbol, { nowMs }) : null;
        const answer = brief?.kind === 'earnings' ? reactionSaid(brief, root?._aioAfterHours || null).text : '';
        return `${nameOf(row.symbol)} ${answer || shortSession(row.date)}`;
      }).join(', ')}${more(past)}.`]);
    }
    if (ahead.length) lines.push(['다음 실적', `${ahead.slice(0, 3).map((row) => `${nameOf(row.symbol)} ${whenText(row)}`).join('; ')}${more(ahead)}.`]);
  }
  // The four-week estimate-revision count left this box — the expert fold's '이 흐름의 이유' prints
  // the same count (theme-criteria.js revisionCounts); the consensus still loads here for that reason and the criteria.
  if (!lines.length) return null;
  const box = documentRef.createElement('div');
  box.className = 'thp-catalysts';
  const head = documentRef.createElement('div');
  head.className = 'thp-detail-heading';
  head.textContent = '실적 발표';
  box.append(head, ...lines.map(([label, text]) => { const p = documentRef.createElement('p'); p.className = 'thp-detail-body'; const b = documentRef.createElement('b'); b.textContent = `${label} `; p.append(b, text); return p; }));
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

// v60.85 review: each named leader with an event of the session carries its row (market-day company-event facts, the same
// rows 오늘 and 브리핑 print). market-day.json loads once; its arrival is announced and the page's input registration
// (themes.js onRouteInputs, every artifact key) repaints this panel.
function leaderEventsFor(documentRef, root, symbols) {
  const day = root?.[MARKET_DAY.key] || null;
  if (!day) {
    if (root) refreshSharedArtifact(root, MARKET_DAY).catch(() => {}); // its landing repaints through the page's '_aioMarketDay' input
    return null;
  }
  // The day's rows by materiality, one per company (its other events as "외 n건"), the leaders' top three.
  const members = new Set(symbols.map((symbol) => String(symbol).toUpperCase()));
  // v60.85 (round 15): an unlisted lab's event (subject "@Anthropic") belongs to the theme of the listed names the company
  // graph links it to; its row names the lab as plain text (no stock page, no 외 n건 link).
  const belongs = (row) => members.has(String(row.sym).toUpperCase()) || (row.listed === false && (row.linked || []).some((sym) => members.has(String(sym).toUpperCase())));
  const rows = leaderEventRows(day, { limit: 500, perCompany: true }).filter(belongs).slice(0, 3);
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
