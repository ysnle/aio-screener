// v58.75 (persona review): the 테마 시나리오 view (stage × theme table, cards, detail read, strength map and the teach
// helpers) moved out of theme-playbook.js so only themes.js — a lazy route — loads it; the boot set keeps
// themePlaybookForRoot alone (ai-answer-visuals.js reads it at boot).
// "테마 시나리오" on 테마 — every US and KR theme read by one rule (src/domain/scenarios/
// theme-playbook.js), so a sector rally, a pullback inside a long uptrend or a bottleneck theme is never a hand-written
// note. One visual (the momentum map: 6-month trend × 1-month move, coloured by the macro wind), a short reading (where
// strength moved and which combinations stand out), then one line per theme where the reader picks one and only that
// theme's detail opens (its choices, opportunity cost, evidence lines, structural hypothesis and what would break it); the
// full stage × theme table is a raw-table fold. Stock selection stays on 테마 상세 and 스크리너.
import { kindFold, markFold, rawTable } from './indicator-face.js';
import { coalescedRepaint } from '../behaviors/coalesced-repaint.js';
import { firstSentenceEnd } from '../behaviors/head-rank.js';
import { stagePlainClause, stageConditionPlain } from '../../domain/content/theme-stage-words.js';
import { withTopicParticle } from '../../domain/content/korean-particle.js';
import { pickList } from './pick-list.js';
import { sessionChipText } from './session-lag.js';
import { THEME_STATES } from '../../domain/scenarios/analogs.js';
import { stageHistoryOf, recentStageChange, stageRun, themeStageDays } from '../../domain/scenarios/theme-stage-history.js';
import { relativeBand, rrgRecentReading } from '../../domain/themes/recent-check.js';
import { selectProducedRotation } from '../../domain/themes/produced-rotation.js';
import { RRG_QUADRANT_WORDS, RRG_RATIO_SESSIONS, RRG_MOMENTUM_LAG } from '../../domain/themes/rrg.js';
import { WIND_LABELS } from '../../domain/scenarios/exposures.js';
import { CHOICES } from '../../domain/scenarios/macro-crossroads.js';
import { scenarioLead } from '../../domain/market/regime/scenario-lead.js';
import { CHOICE_WORDS } from '../../domain/content/choice-words.js';
import { LEAD_CONFIRM_MET, ABOVE50_FLOOR } from '../../domain/scenarios/theme-playbook.js';
import { GROUND_NOTES, themeDecisionFrame, decisionFrameText } from '../../domain/scenarios/decision-frame.js';
import { decisionFrameBlock, favouredLine } from './decision-frame.js';

const CREDIT_CONDITION = '신용 안정';
// A theme whose cheaper choice differs from the majority of its stage (was the unlabeled '다른 선택').
const ODD_FLAG = '비용 판단 다름';
const ODD_TITLE = `같은 단계의 다른 테마 다수와 ${CHOICE_WORDS.favored}이 다릅니다`;
/**
 * Picks one theme in its market's theme list (the 테마 시나리오 list for US, the 한국 view's for KR) and keeps the pick
 * for the next paint. A theme detail, a map marker or a raw-table row lands the list on that theme.
 */
export function pickTheme(doc, root, market, key, { reveal = false } = {}) {
  if (root) (root._aioTpPicked ||= {})[market] = key;
  const button = [...(doc?.querySelectorAll?.(`.tp-picker[data-market="${market}"] .tp-theme-pick`) || [])].find((node) => node.dataset.theme === key);
  if (!button) return false;
  if (button.getAttribute('aria-pressed') !== 'true') button.click();
  if (reveal) { button.closest('.tp-picker')?.querySelector('.xr-pick-detail')?.scrollIntoView?.({ block: 'start' }); button.focus?.({ preventScroll: true }); }
  return true;
}
// v59.70 (re-review #15): a theme named like a sector (헬스케어, 필수소비재 …) is a different basket from that sector's ETF,
// so the same name read +9.9% in the sector line and +7.0% here. Where the names collide the theme says '테마'.
const SECTOR_NAMES = new Set(Object.values(SECTOR_ETF_LABELS));
export const themeBasketLabel = (label) => (SECTOR_NAMES.has(String(label || '')) ? `${label} 테마` : label);
// The month's best US theme by one-month return (null without two measured themes).
const usMonthEnds = (themes) => {
  // Playbook theme aggregates (theme medians), not screener rows: their ret1m is the playbook's own figure.
  const ranked = (themes || []).filter((theme) => theme.market !== 'KR' && Number.isFinite(theme.ret1m)).sort((a, b) => b.ret1m - a.ret1m);
  return ranked.length >= 2 ? { top: ranked[0] } : null;
};
// One phone line (16 px over 314 px holds about 17 Hangul): the return basis and the stage, said on the month's top theme
// (its name and figure are the list's first row).
export const stageReturnLine = (ends) => (ends
  ? `1개월 수익률 1위${ends.top.state === 'leading' ? '는 주도 단계입니다' : '도 주도 단계는 아닙니다'}.`
  : '');
/** The stage header's definition and favoured-choice tally; the tally's ground kind (a cost hypothesis) is its title. */
export function stageNote(doc, stage, choiceLine = '') {
  const definition = THEME_STATES[stage]?.match(/\((.*)\)$/)?.[1];
  const note = el(doc, 'span', `${definition ? `${definition}.` : '단계 판정의 조건이 맞지 않아 보류한 테마입니다.'}${choiceLine ? ` 조건별 득실로 ${CHOICE_WORDS.favored}: ${choiceLine}.` : ''}`, 'tp-stage-note');
  if (choiceLine) note.title = GROUND_NOTES['cost-hypothesis'];
  return note;
}

import { refreshSharedArtifact } from '../../data/shared-artifacts.js';
import { refreshScenarioArtifacts, showCrossroadsSection } from './scenario-nav.js';
import { marketInterpretation } from '../../data/selectors/interpretation.js';
import { themePlaybookForRoot } from './theme-playbook.js';
import { themeMembersFor } from '../../data/selectors/theme-flow.js';
import { setResearchHandoff } from '../navigation/research-handoff.js';
import { el } from './dom.js';
import { SECTOR_ETF_LABELS } from '../../domain/shared/market-vocabulary.js';
import { closeChipText, frameHead, markFrame, setAsOf } from './section-frame.js';
import { openThemeDetail } from '../navigation/theme-detail.js';
import { NOTE_TITLES, researchForTheme } from '../../domain/knowledge/theme-research-links.js';
import { navigateKnowledgeRoute } from '../navigation/knowledge-route-state.js';
import { signedText, directionOf } from '../../domain/shared/number.js';
import { themeCriteria, memberRoles, roleExamples, themeScenarioSplit, criteriaCellText, compareCriteria } from '../../domain/scenarios/theme-criteria.js';
import { CONSENSUS_KEY, requestConsensusEstimates } from '../../data/consensus-estimates.js';
import { EARNINGS_CALENDAR, MACRO_HISTORY, SCENARIO_STATE } from '../../data/artifact-registry.js';
import { shortDate as shortMd } from '../../domain/content/date-labels.js';
import { themeMonthWindow } from '../../domain/themes/theme-read.js';

const SVG = 'http://www.w3.org/2000/svg';
const pct = (value) => (value == null ? '—' : `${signedText(value, 1)}%`);
// The colour class follows the sign pct prints: a value that rounds to 0.0% is neither up nor down.
const dirClass = (value) => ({ up: 'is-up', down: 'is-down' })[directionOf(value, 1)] || '';
const mkt = (row) => (row.market === 'KR' ? '한국' : '미국'); // '국내' read as ambiguous on a US-first screen
function svg(doc, tag, attrs = {}) {
  const node = doc.createElementNS(SVG, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  return node;
}

// Two drawings of the same map: the wide one (640 × 360) and a narrow one (320 × 300, fewer labels) shown when the
// section is under 600px wide (container query in regime-quality.css), so labels never render below 12px.
// `labels` is the most labels a drawing carries (farthest from the centre first); the rest stay on hover/tap.
const MAP_SIZES = Object.freeze({ wide: { W: 640, H: 360, pad: 40, font: 13, labels: 12 }, narrow: { W: 320, H: 300, pad: 30, font: 13.5, labels: 6 } });
// v58.78 (owner 2026-10-25, "못 보는 수준"): one or two extreme themes (크립토 -44%) set a symmetric scale that squeezed the
// other forty into a flat band. The axis now spans the 85th-percentile distance (x1.4, at least 5%p); a theme beyond it is
// pinned at the edge as a hollow marker whose label carries its real value.
export function robustSpan(values) {
  const abs = values.filter(Number.isFinite).map((value) => Math.abs(value)).sort((a, b) => a - b);
  if (!abs.length) return 5;
  const q = abs[Math.floor((abs.length - 1) * 0.85)];
  return Math.max(5, Math.min(abs.at(-1) * 1.1, q * 1.4));
}
const shortLabel = (label) => { const head = String(label || '').split('/')[0].trim(); return head.length > 9 ? `${head.slice(0, 8)}…` : head; };
// Rough rendered width: Hangul is about one em, Latin, digits and spaces about 0.6 em.
const isHangul = (ch) => { const c = ch.codePointAt(0); return (c >= 0x1100 && c <= 0x11ff) || (c >= 0x3131 && c <= 0x318e) || (c >= 0xac00 && c <= 0xd7a3); };
const textWidth = (text, font) => [...text].reduce((sum, ch) => sum + (isHangul(ch) ? font : font * 0.62), 0);

// The map plots what the stage is read from — the gap to the index over the same window when it is known.
const mapX = (row) => row.relative?.trend ?? row.ret6m ?? row.ret3m;
const mapY = (row) => row.relative?.recent ?? row.ret1m;

/** Momentum map: x = long trend (6-month, KR 3-month), y = 1-month, both against the index; colour = wind under the lead branch. */
function momentumMap(doc, themes, size = 'wide', onPick = null) {
  const { W, H, pad, font, labels: maxLabels } = MAP_SIZES[size];
  const points = themes.filter((row) => mapY(row) != null && mapX(row) != null);
  const xs = points.map(mapX), ys = points.map(mapY);
  const sx = robustSpan(xs), sy = robustSpan(ys);
  const clip = (value, span) => Math.max(-span * 0.97, Math.min(span * 0.97, value));
  const X = (value) => pad + (clip(value, sx) + sx) / (2 * sx) * (W - 2 * pad), Y = (value) => H - pad - (clip(value, sy) + sy) / (2 * sy) * (H - 2 * pad);
  const market = points[0]?.market === 'KR' ? 'KR' : 'US';
  const box = svg(doc, 'svg', { viewBox: `0 0 ${W} ${H}`, class: `tp-map is-${size}`, role: 'img', 'aria-label': `${market === 'KR' ? '한국' : '미국'} 테마 ${points.length}개의 긴 추세와 최근 1개월 움직임 지도` });
  box.append(svg(doc, 'line', { x1: X(0), x2: X(0), y1: pad / 2, y2: H - pad / 2, class: 'tp-axis' }), svg(doc, 'line', { x1: pad / 2, x2: W - pad / 2, y1: Y(0), y2: Y(0), class: 'tp-axis' }));
  const corner = (text, x, y, anchor) => { const t = svg(doc, 'text', { x, y, 'text-anchor': anchor, class: 'tp-quad' }); t.textContent = text; box.append(t); };
  corner(stageName('leading'), W - pad / 2, pad / 2 + 4, 'end'); corner(stageName('pullback'), W - pad / 2, H - pad / 2 - 2, 'end');
  corner(stageName('rebound'), pad / 2, pad / 2 + 4, 'start'); corner(stageName('weak'), pad / 2, H - pad / 2 - 2, 'start');
  // On a phone the full x title ran into the bottom captions on the same row; the narrow
  // map names the window and the comparison only (the quadrant words already say 추세).
  const relativeAxis = points.some((row) => row.relative), trendWindow = market === 'KR' ? '3개월' : '6개월';
  const axisLabel = svg(doc, 'text', { x: W / 2, y: H - 4, 'text-anchor': 'middle', class: 'tp-axis-label' });
  axisLabel.textContent = size === 'narrow' ? `${trendWindow}${relativeAxis ? ' 지수 대비' : ''} →` : `긴 추세${relativeAxis ? ', 지수 대비' : ''} (${trendWindow}) →`; box.append(axisLabel);
  const yLabel = svg(doc, 'text', { x: 12, y: H / 2, 'text-anchor': 'middle', class: 'tp-axis-label', transform: `rotate(-90 12 ${H / 2})` }); yLabel.textContent = points.some((row) => row.relative) ? '1개월, 지수 대비 →' : '최근 1개월 →'; box.append(yLabel);
  // Labels covered markers and each other. Only the themes farthest from the centre are labelled
  // (both axes scaled to the drawing), a label never sits on any marker, another label, a quadrant caption or an axis
  // title, and every point keeps its hover title; a tap prints the same line under the map.
  const marks = [];
  const describe = (row) => `[${mkt(row)}] ${row.label}: ${row.stateLabel.split(' (')[0]}, 1개월 ${pct(row.ret1m)}, 긴 추세 ${pct(row.ret6m ?? row.ret3m)}${row.relative ? ` (${row.relative.name} 대비 ${pct(row.relative.recent)}p, ${pct(row.relative.trend)}p)` : ''}${row.ret5d != null ? `, 5거래일 ${pct(row.ret5d)}` : ''}, ${WIND_LABELS[row.wind.lead]}`;
  const located = points.map((row) => {
    const x = X(mapX(row)), y = Y(mapY(row));
    const clipped = Math.abs(mapX(row)) > sx * 0.97 || Math.abs(mapY(row)) > sy * 0.97;
    const mark = svg(doc, 'circle', { cx: x, cy: y, r: 6, class: `tp-dot is-${row.wind.lead}${clipped ? ' is-clipped' : ''}` });
    const title = svg(doc, 'title'); title.textContent = describe(row);
    mark.append(title); box.append(mark);
    if (onPick) mark.addEventListener('click', () => onPick(describe(row), row));
    marks.push({ x0: x - 7, x1: x + 7, y0: y - 7, y1: y + 7 });
    // Pinned themes are labelled first (a large finite lead keeps the sort comparator a number).
    return { row, x, y, clipped, distance: (clipped ? 1e6 : 0) + Math.hypot(mapX(row) / sx, mapY(row) / sy) };
  });
  const unit = (row) => (row.relative ? 'p' : '');
  const pinned = (row) => (Math.abs(mapX(row)) > sx * 0.97 ? `${shortLabel(row.label)} 긴 추세 ${pct(mapX(row))}${unit(row)}` : `${shortLabel(row.label)} 1개월 ${pct(mapY(row))}${unit(row)}`);
  const wanted = located.sort((a, b) => b.distance - a.distance).map(({ row, x, y, clipped }) => ({ x, y, text: clipped ? pinned(row) : shortLabel(row.label) }));
  const placed = [
    { x0: W - pad / 2 - font * 7, x1: W, y0: 0, y1: pad / 2 + 8 }, { x0: W - pad / 2 - font * 8.5, x1: W, y0: H - pad / 2 - font - 4, y1: H },
    { x0: 0, x1: pad / 2 + font * 7, y0: 0, y1: pad / 2 + 8 }, { x0: 0, x1: pad / 2 + font * 7, y0: H - pad / 2 - font - 4, y1: H },
    { x0: W / 2 - font * 9, x1: W / 2 + font * 9, y0: H - font - 6, y1: H }, { x0: 0, x1: 20, y0: H / 2 - font * 4, y1: H / 2 + font * 4 }
  ];
  const hits = (a) => placed.some((b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0) || marks.some((b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0);
  let count = 0;
  for (const label of wanted) {
    if (count >= maxLabels) break;
    const w = textWidth(label.text, font) + 4, h = font + 5;
    // Next to the marker first; then farther out with a thin leader line back to it.
    const near = [[label.x + 8, label.y + 4, 'start'], [label.x - 8, label.y + 4, 'end'], [label.x, label.y - 10, 'middle'], [label.x, label.y + 18, 'middle']];
    const far = [[label.x + 10, label.y - 14, 'start'], [label.x + 10, label.y + 20, 'start'], [label.x + 22, label.y - 12, 'start'], [label.x - 22, label.y - 12, 'end'], [label.x + 22, label.y + 20, 'start'], [label.x - 22, label.y + 20, 'end'], [label.x, label.y - 26, 'middle'], [label.x, label.y + 34, 'middle'], [label.x + 34, label.y - 30, 'start'], [label.x + 34, label.y + 36, 'start'], [label.x - 34, label.y - 30, 'end'], [label.x - 34, label.y + 36, 'end']];
    for (const [tx, ty, anchor, leader] of [...near, ...far.map((option) => [...option, true])]) {
      const x0 = anchor === 'start' ? tx : anchor === 'end' ? tx - w : tx - w / 2;
      const rect = { x0, x1: x0 + w, y0: ty - h + 3, y1: ty + 3 };
      if (rect.x0 < 0 || rect.x1 > W || rect.y0 < 0 || rect.y1 > H || hits(rect)) continue;
      placed.push(rect);
      count += 1;
      if (leader) box.append(svg(doc, 'line', { x1: label.x, y1: label.y, x2: Math.min(Math.max(label.x, rect.x0), rect.x1), y2: Math.min(Math.max(label.y, rect.y0), rect.y1), class: 'tp-leader' }));
      const t = svg(doc, 'text', { x: tx, y: ty, 'text-anchor': anchor, class: 'tp-label' }); t.textContent = label.text; box.append(t);
      break;
    }
  }
  return box;
}

function legend(doc) {
  const row = el(doc, 'div', null, 'tp-legend');
  for (const key of ['tail', 'head', 'mixed', 'none']) { const item = el(doc, 'span', null, 'tp-legend-item'); item.append(el(doc, 'span', null, `tp-swatch is-${key}`), doc.createTextNode(WIND_LABELS[key])); row.append(item); }
  // v58.79 (layout over captions): the hollow circle is a legend key of its own, not a sentence; the scenario basis is
  // the legend's hover.
  const clipped = el(doc, 'span', null, 'tp-legend-item');
  clipped.append(el(doc, 'span', null, 'tp-swatch is-clipped'), doc.createTextNode('축 범위 밖'));
  clipped.title = '속이 빈 원은 축 범위 밖, 이름 옆이 실제 값';
  row.append(clipped);
  row.title = '색은 중심 시나리오 기준의 매크로 영향';
  return row;
}

// The sector most of a theme's priced members belong to (at least half of them), for the screener handoff. KR members
// also carry one member ticker so the screener opens its Korean listing (screener.js reads a KRX ticker as KR).
function screenerSectorFor(root, store) {
  const rows = store?.getState?.()?.screener?.rows || [];
  const bySymbol = new Map(rows.filter((row) => row?.sym).map((row) => [String(row.sym).toUpperCase(), row]));
  return (theme) => {
    const symbols = theme.market === 'KR'
      ? (root?.KR_THEME_MAP?.[theme.id] || []).flatMap((member) => [`${member?.code}.KS`, `${member?.code}.KQ`])
      : (root?.THEME_MAP || []).find((item) => item.id === theme.id)?.subThemes?.flatMap((sub) => sub?.tickers || []) || [];
    const members = [...new Set(symbols.map((sym) => String(sym).toUpperCase()))].map((sym) => bySymbol.get(sym)).filter((row) => row?.sector);
    if (members.length < 3) return null;
    const counts = new Map();
    for (const row of members) counts.set(row.sector, (counts.get(row.sector) || 0) + 1);
    const [sector, count] = [...counts].sort((a, b) => b[1] - a[1])[0];
    if (count * 2 < members.length) return null;
    return theme.market === 'KR' ? { sector, ticker: String(members.find((row) => row.sector === sector).sym) } : { sector };
  };
}

// The six criteria, member roles and conditional scenarios of a theme, read from its members (themeMembersFor,
// src/data/selectors/theme-flow.js) through src/domain/scenarios/theme-criteria.js. The consensus and earnings-calendar
// artifacts load on the themes route only, after its first paint.
export function themeTeachFor({ root, store, market = 'US', themeId, playbook = root?.__aioThemePlaybook, interpretation = null } = {}) {
  const row = playbook?.themes?.find((item) => item.market === market && item.id === themeId) || null;
  if (!row) return null;
  let mi = interpretation;
  if (!mi) { try { mi = marketInterpretation(root, { store }); } catch (_) { mi = {}; } }
  const crossroads = mi?.crossroads || null;
  const members = themeMembersFor(root, store, market, themeId);
  const measured = members.filter((member) => member.row);
  const benchmark = playbook?.benchmarks?.[market] || null;
  const consensus = root?.[CONSENSUS_KEY] || null, calendar = market === 'US' ? root?.[EARNINGS_CALENDAR.key] || null : null;
  const after = benchmark?.asOf || null;
  const scenario = scenarioLead(crossroads);
  const lead = scenario.state === 'lead' ? scenario.items[0] : null;
  const criteria = themeCriteria({ row, members: measured, benchmark, consensus, calendar, regime: mi?.regime || null, lead });
  const roles = memberRoles(measured, { consensus, calendar });
  return { row, members, measured, criteria, roles, examples: roleExamples(measured, roles.roles), split: themeScenarioSplit(row.tags || [], crossroads), crossroads, regime: mi?.regime || null, lead, scenario, consensus, calendar, after };
}
/** 조건부 시나리오: the crossroads branches under which this theme's exposure turns favourable or burdensome. */
export function scenarioSplitText(split) {
  if (!split || (!split.favorable.length && !split.unfavorable.length)) return '';
  return `조건부 시나리오: ${split.favorable.length ? `유리해지는 경우 — ${split.favorable.join(', ')}` : '뚜렷하게 유리해지는 시나리오 없음'}; ${split.unfavorable.length ? `불리해지는 경우 — ${split.unfavorable.join(', ')}` : '뚜렷하게 불리해지는 시나리오 없음'}.`;
}
// 2026-11-18 (헬스케어 "4/6" in the table, "6개 중 5개" in its detail): criteria 3·4 read the consensus and earnings-calendar
// artifacts, which arrive after the first paint. The table used to repaint only when its own request replaced a copy, so
// a copy another screen (theme detail, stock page) had loaded first left the table on counts computed without it. Now a
// paint records which copies it read (teachPaintKey) and the load repaints, once both requests settle, when that differs.
const artifactStamp = (payload) => (payload ? String(payload.generatedAt || 'loaded') : '');
/** True while the teach artifacts are still loading for the first time (their counts are not final). */
export function teachArtifactsPending(root) {
  return root?._aioTeachArtifacts !== 'settled' && !(root?.[CONSENSUS_KEY] && root?.[EARNINGS_CALENDAR.key]);
}
/** Which consensus / calendar copies (and load state) a paint read. */
export function teachPaintKey(root) {
  return [artifactStamp(root?.[CONSENSUS_KEY]), artifactStamp(root?.[EARNINGS_CALENDAR.key]), teachArtifactsPending(root) ? 'pending' : 'settled'].join('|');
}
/** Loads both artifacts after the first paint; `onSettled` runs once both requests have settled (loaded or failed). */
export function loadTeachArtifacts(root, onSettled, delayMs = 1500) {
  const view = root?.setTimeout ? root : globalThis;
  view.setTimeout(() => {
    Promise.all([requestConsensusEstimates(root), refreshSharedArtifact(root, EARNINGS_CALENDAR).catch(() => null)])
      .finally(() => { if (root) root._aioTeachArtifacts = 'settled'; onSettled?.(); });
  }, delayMs);
}

// v58.75 (persona review): the last ten recorded sessions of a theme's stage (scenario-state.json themeHistory), the live
// stage standing in for its own close date. A day without a record stays an empty cell, never a guessed stage.
const stageName = (state) => (THEME_STATES[state] ? THEME_STATES[state].split(' (')[0] : '판정 보류');
const STRIP_DAYS = 10;
// The record before 10/12 is recomputed from closes (theme-stage-history.json), so the run is
// counted over the whole record and the 1-month line spans about three months; the "최근 바뀜" window stays short.
export const RUN_DAYS = 120;
export const SPARK_DAYS = 60;
// The stage readings live in domain/scenarios/theme-stage-history.js; re-exported for the checks that load this view.
export { stageHistoryOf, recentStageChange, stageRun };
/** Hover note when part of the run was recomputed rather than recorded. */
// v58.80 (lookahead review): the backfill applies today's theme members to past sessions, so the note says so — a name
// added to a theme because it rose is hindsight the closes alone do not carry.
export function recomputedNote(days) {
  const first = (Array.isArray(days) ? days : []).find((day) => !day.recomputed && !day.live && day.state !== undefined);
  return days.some((day) => day.recomputed) ? `${first ? `${first.date.slice(5).replace('-', '/')} 이전` : '이 기간'}은 지금 규칙과 지금 구성 종목으로 종가에서 소급 계산한 단계입니다(그날의 구성 종목·신용·중심 시나리오 조건은 다시 보지 않음).` : '';
}
/** One dot per applicable criterion — met (filled), unmet (faint), unknown (hollow ring) — in that order; the count beside it is the text. */
export function criteriaDots(doc, criteria) {
  const dots = el(doc, 'span', null, 'tp-criteria-dots');
  dots.setAttribute('aria-hidden', 'true');
  const state = (item) => (item.met === true ? 'is-met' : item.met === false ? 'is-unmet' : 'is-unknown');
  const order = { 'is-met': 0, 'is-unmet': 1, 'is-unknown': 2 };
  for (const name of (criteria?.items || []).map(state).sort((a, b) => order[a] - order[b])) dots.append(el(doc, 'i', null, name));
  return dots;
}

// v58.78 (owner 2026-10-25, "10거래일 단계는 왜 저렇게"): seven stage colours in ten 9px cells could not be read. The cell
// says the run in words and a small line draws the theme's 1-month return over the same sessions.
export function stageFlowCell(doc, days, change, tag = 'td') {
  const cell = el(doc, tag, null, 'tp-row-flow');
  const run = stageRun(days);
  if (!run) { cell.textContent = '기록 없음'; return cell; }
  const text = run.from ? `${run.sessions}거래일째, '${stageName(run.from.state)}'에서` : `${run.sessions}거래일 이상 유지`;
  cell.append(el(doc, 'span', text, 'tp-flow-text'));
  const note = recomputedNote(days);
  if (note) cell.title = note;
  // A word space in the DOM, not only the chip's margin: copy and screen readers got "'동행'에서최근 바뀜".
  if (change) cell.append(doc.createTextNode(' '), Object.assign(el(doc, 'span', '최근 바뀜', 'tp-flow-chip'), { title: `${shortMd(change.date)}에 바뀜` }));
  return cell;
}
function returnSpark(doc, days, tag = 'td') {
  const cell = el(doc, tag, null, 'tp-row-spark');
  const points = days.map((day, index) => [index, day.ret1m]).filter(([, value]) => Number.isFinite(value));
  if (points.length < 2) { cell.textContent = '—'; return cell; }
  const W = 84, H = 24, values = points.map(([, value]) => value);
  const min = Math.min(...values, 0), max = Math.max(...values, 0), span = max - min || 1;
  const x = (index) => 2 + index / Math.max(1, days.length - 1) * (W - 4), y = (value) => 2 + (1 - (value - min) / span) * (H - 4);
  const first = values[0], last = values.at(-1);
  const box = svg(doc, 'svg', { viewBox: `0 0 ${W} ${H}`, class: 'tp-spark', 'aria-hidden': 'true', focusable: 'false' });
  box.append(svg(doc, 'line', { x1: 0, x2: W, y1: y(0), y2: y(0), class: 'tp-spark-zero' }));
  box.append(svg(doc, 'polyline', { points: points.map(([index, value]) => `${x(index).toFixed(1)},${y(value).toFixed(1)}`).join(' '), class: `tp-spark-line ${last >= first ? 'is-up' : 'is-down'}` }));
  cell.append(box, el(doc, 'span', `${tag === 'div' ? '1개월 수익률 흐름 ' : ''}${pct(first)} → ${pct(last)}`, 'tp-spark-text'));
  cell.title = `최근 ${days.length}거래일의 1개월 수익률: ${pct(first)}에서 ${pct(last)}`;
  return cell;
}

// v58.75 (persona review): RRG (ETF ÷ SPY, about 50 sessions) and the stage (member median over 6 months / 1 month against
// the equal-weight S&P 500) answer different questions. Where they point opposite ways the screen says why, as a fact.
const RRG_UP = new Set(['leading', 'fading']);
function rrgZoneOf(root, themeId) {
  const etf = (root?.THEME_MAP || []).find((theme) => theme?.id === themeId)?.etf || null;
  if (!etf) return null;
  const produced = selectProducedRotation(root?._serverDataMeta?.rotationHistory, etf, Date.now());
  const reading = produced ? rrgRecentReading(produced, produced.relativeStrength || null) : null;
  return reading ? { etf, zone: reading.border ? 'Border' : reading.quadrant } : null;
}
function rrgStageConflict(root, row) {
  if (row.market !== 'US' || !row.state) return null;
  const rrg = rrgZoneOf(root, row.id);
  if (!rrg || rrg.zone === 'Border') return null;
  const conflict = (rrg.zone === 'Leading' && !RRG_UP.has(row.state)) || ((rrg.zone === 'Lagging' || rrg.zone === 'Weakening') && RRG_UP.has(row.state));
  return conflict ? { ...rrg, word: RRG_QUADRANT_WORDS[rrg.zone], stage: stageName(row.state) } : null;
}
const rrgConflictText = (conflict, row) => `섹터 회전 그래프의 ${conflict.etf}는 '${conflict.word}' 자리라 단계와 다르게 읽힙니다. ${rrgBasisText(row.relative?.name)}.`;
const rrgBasisText = (benchName = 'S&P 500 동일가중') => `기준이 달라 다를 수 있습니다: RRG는 대표 ETF의 SPY 대비 상대가격을 최근 ${RRG_RATIO_SESSIONS}거래일 평균·${RRG_MOMENTUM_LAG}거래일 전과 비교하고, 단계는 구성 종목 수익률 중앙값의 6개월·1개월(한국 3개월·1개월)을 같은 기간 ${benchName}(한국 코스피)와 비교합니다`;

// The picked theme's detail under the theme list: its stage and run, its numbers once (each with its name), the stage's
// definition and favoured-choice tally, then what is this theme's own.
function themeCard(doc, root, row, screenerSector = null, { days = [], change = null, teach = null, teachPending = false, stageLine = null } = {}) {
  const card = el(doc, 'div', null, 'tp-card');
  card.dataset.theme = `${row.market}:${row.id}`;
  // The card's face: one plain conclusion (the stage in ordinary words and the cheaper side's reason, no figure), the
  // 1-month line, then label/value rows grouped 지금 단계 / 왜 / 과거에는 / 바뀌는 조건. Every count behind them (the
  // stage conditions, the expert criteria, the four choices, the record's sample and 기회비용) is the raw-table fold.
  const name = themeBasketLabel(row.label);
  // The theme's own returns and participation (the playbook model's medians), read once; not a screener row.
  const { ret1m, ret3m, ret5d, ret6m, above50 } = row;
  const plain = stagePlainClause(row.state, row.market, { relative: row.relative, ret1m });
  const frame = themeDecisionFrame(row, { cash: marketInterpretation(root)?.crossroads?.cash || null });
  const frameText = frame ? decisionFrameText(frame) : null;
  const sideReason = row.state && row.favoredWhy ? String(row.favoredWhy).replace(/\.$/, '') : '';
  const lead = el(doc, 'p', null, 'tp-card-lead');
  const heldWhy = !row.state ? String(row.stateLabel || '').split(' — ')[1] || '' : '';
  if (row.state) lead.append(el(doc, 'b', `${withTopicParticle(name)} '${stageName(row.state)}' 단계입니다`), doc.createTextNode(plain ? ` — ${plain}.` : '.'));
  else lead.append(el(doc, 'b', heldWhy ? `${withTopicParticle(name)} 단계를 매기지 않았습니다` : `${withTopicParticle(name)} 한 달 새 ${pct(ret1m)}입니다`), doc.createTextNode(heldWhy ? ` — ${heldWhy}.` : '.'));
  // The reason is the stage's rule text, the same for every theme in that stage: said as this theme's, so two cards (시나리오
  // and 한국) never print one sentence as their own reading.
  if (sideReason && frameText?.tag) lead.append(doc.createTextNode(` ${withTopicParticle(name)} ${sideReason}.`));
  const conflict = rrgStageConflict(root, row);
  lead.title = [row.stateLabel || '', conflict ? rrgConflictText(conflict, row) : '', recomputedNote(days)].filter(Boolean).join('\n');
  card.append(lead, returnSpark(doc, days.slice(-SPARK_DAYS), 'div'));
  const rows = el(doc, 'div', null, 'tp-card-rows');
  const group = (title, pairs) => {
    const shown = pairs.filter(([, value]) => value);
    if (!shown.length) return;
    const box = el(doc, 'section', null, 'tp-card-group');
    const dl = el(doc, 'dl', null, 'tp-card-dl');
    for (const [label, value] of shown) dl.append(el(doc, 'dt', label), el(doc, 'dd', value));
    box.append(el(doc, 'h4', title, 'xr-h4'), dl);
    rows.append(box);
  };
  const run = stageRun(days);
  const runText = !row.state ? '' : run ? (run.from ? `${run.sessions}거래일째, '${stageName(run.from.state)}'에서 바뀜` : `${run.sessions}거래일 넘게 이어짐`) : '';
  const longWindow = ret6m != null ? ['6개월', ret6m] : ret3m != null ? ['3개월', ret3m] : null;
  group('지금 단계', [
    ['얼마나 됐나', runText],
    ['수익률', [ret1m != null ? `1개월 ${pct(ret1m)}` : null, longWindow ? `${longWindow[0]} ${pct(longWindow[1])}` : null].filter(Boolean).join(' · ')],
    ['참여', above50 != null ? `구성 종목 ${above50}%가 50일선 위` : '']
  ]);
  group('왜', [
    ['성격', row.tagLabels.join(', ')],
    ['매크로', row.windText ? `${row.windText}` : ''],
    ['핵심 논리', row.thesis || '']
  ]);
  // The stage's own record: one plain verdict and the two shares beside their base; a stage without a record has no
  // group on the face (the fold says why).
  const L = frame?.likelihood, cost = frame?.wrong?.cost;
  const pastRows = [];
  if (L?.strength?.figures && L.upShare != null && L.baseUpShare != null) {
    pastRows.push([`${L.horizon || 63}거래일 뒤 지수를 앞섬`, `${L.upShare}%, 평소 ${L.baseUpShare}%${L.distinct === false ? ' — 평소와 비슷' : L.upShare > L.baseUpShare ? ' — 평소보다 자주' : ' — 평소보다 드묾'}`]);
    if (cost?.baseDrawdownShare != null) pastRows.push([`중간에 ${cost.threshold}% 넘게 빠짐`, `${cost.drawdownShare}%, 평소 ${cost.baseDrawdownShare}%`]);
  }
  group('과거에는', pastRows);
  const split = teach?.split || null;
  const open = (row.basisText || []).filter((text) => / 미충족$/.test(text)).map((text) => stageConditionPlain(text, row.market));
  group('바뀌는 조건', [
    ['아직 못 채운 조건', open.length ? open.join(', ') : ''],
    ['유리해지는 경우', split?.favorable?.length ? split.favorable.join(', ') : ''],
    ['불리해지는 경우', split?.unfavorable?.length ? split.unfavorable.join(', ') : ''],
    ['논리가 깨지는 신호', (row.breaks || []).join(', ')]
  ]);
  card.append(rows);
  // The record behind the face: counts, conditions, the four choices and the frame's sample, cost and ground.
  const raw = [
    ['1주', ret5d != null ? pct(ret5d) : null], ['3개월', ret3m != null && ret6m != null ? pct(ret3m) : null],
    ['단계 이름의 정의', row.stateLabel || null], ['단계 조건', stageConditionText(row).replace(/^단계 조건: /, '')],
    ['전문가 기준', teach?.criteria ? `${teachPending && teach.criteria.known < teach.criteria.total ? `${teach.criteria.met}/${teach.criteria.total}, 확인 중` : criteriaCellText(teach.criteria)} — ${teach.criteria.headline || ''}` : null],
    ['같은 단계 테마', stageLine?.textContent || null],
    ['과거 빈도', frameText ? String(frameText.likelihood || '').replace(/^(과거 빈도|가능성): /, '') : row.past],
    ['틀렸을 때의 폭', frameText?.wrong?.cost || null], ['기회비용', frameText?.opportunity?.join(' · ') || null],
    ...Object.entries(row.state ? row.choices || {} : {}).map(([key, text]) => [`대응: ${CHOICES[key]}`, `${text}${row.favored.includes(key) ? ` (${CHOICE_WORDS.favored})` : ''}`]),
    ['표본', frameText?.sample || null], ['근거 종류', frameText?.ground || null], ['표본과 방법', row.past || null]
  ];
  card.append(kindFold(doc, 'raw-table', '단계 조건·과거 기록·대응별 득실', rawTable(doc, raw)));
  return themeCardTail(doc, root, row, card, screenerSector);
}

// The stage's own condition count, named apart from the six expert criteria ('전문가 기준 충족 5/6') on the same card.
const stageFitText = (row) => (row.known < 2 ? '판단 보류' : `${row.met}/${row.total} 충족`);
/** The card's condition line: the count and every condition it counts, the market-wide credit condition named as such. */
export function stageConditionText(row) {
  if (!row?.state) return '단계 조건: 단계가 보류돼 조건을 세지 않습니다.';
  const listed = (row.basisText || []).map((text) => text.replace(/ \([^)]*\)/, text.startsWith(CREDIT_CONDITION) ? '(시장 전체)' : ''));
  return `단계 조건: ${stageFitText(row)}${listed.length ? ` — ${listed.join(', ')}` : ''}`;
}

function themeCardTail(doc, root, row, card, screenerSector) {
  const explore = el(doc, 'div', null, 'xr-explore');
  explore.append(el(doc, 'span', '종목은 직접 보기:', 'xr-explore-label'));
  const link = (label, onClick) => { const b = el(doc, 'button', `${label} →`, 'flow-next-link'); b.type = 'button'; b.addEventListener('click', onClick); return b; };
  if (typeof (row.market === 'KR' ? root?.openKrThemeDetail : root?.showThemeDetail) === 'function') {
    const detail = link('테마 상세, 구성 종목', () => openThemeDetail(root, row.id, { market: row.market }));
    if (row.market !== 'KR') detail.dataset.themeId = row.id; // the 테마 page places the US detail panel right after this section (themes.js trigger rule)
    explore.append(detail);
  }
  // The screener opens on the theme's own member list in the theme's market (a typed handoff the screener turns into a
  // removable scope chip); a theme without a member list falls back to its dominant sector.
  const themeName = row.market === 'KR' ? row.label : (root?.THEME_MAP || []).find((item) => item?.id === row.id)?.nameKr || row.label;
  const hasMembers = row.market === 'KR' ? (root?.KR_THEME_MAP?.[row.id] || []).length > 0 : (root?.THEME_MAP || []).some((item) => item?.id === row.id);
  const sector = hasMembers ? null : screenerSector?.(row) || null;
  const screener = link(hasMembers ? `스크리너에서 ${themeName} 종목 보기` : '스크리너', () => {
    if (hasMembers) setResearchHandoff({ root, routeId: 'screener', context: { themeId: row.id, themeMarket: row.market === 'KR' ? 'KR' : 'US', themeLabel: themeName }, label: `${mkt(row)} ${row.label}` });
    else if (sector) setResearchHandoff({ root, routeId: 'screener', context: sector, label: `${mkt(row)} ${row.label}` });
    root?.showPage?.('screener');
  });
  if (sector) screener.title = `${row.label} 구성 종목이 가장 많은 섹터(${sector.sector})부터 엽니다`;
  explore.append(screener);
  card.append(explore);
  return card;
}

// v58.75 (persona review, teach-and-check A-1): the conclusion line at the top of 테마 — which themes are strong, weak and
// changing (the stage over 6개월·1개월, with 1개월 and the 50-day share as participation), then the market state and the
// lead scenario the stages sit under. Facts only; the stage rule is the one this section states. It is painted with the
// playbook so the scenario-state arrival (stage history) repaints both.
function renderThemeStrengthMap(doc, root, playbook) {
  const hero = doc.getElementById('themes-verdict')?.querySelector?.('.v2-themes-hero');
  if (!hero) return;
  let box = doc.getElementById('themes-strength-map');
  if (!playbook?.available) { box?.remove(); return; }
  // Block 3 of 요약, its own card after the rotation table (block 2) — or after the hero while that has not painted.
  if (!box) { box = el(doc, 'section', null, 'sx-card thp-strength-map'); box.id = 'themes-strength-map'; box.setAttribute('aria-label', '단계별 테마'); }
  const after = doc.getElementById('themes-rotation') || hero;
  if (box.previousElementSibling !== after) after.insertAdjacentElement('afterend', box);
  const rows = playbook.themes;
  const name = (row) => `${row.market === 'KR' ? '한국 ' : ''}${themeBasketLabel(row.label)}`;
  // The number beside a theme is its one face figure on every view: the members' one-month median return. The stage's
  // own basis (the same month against the index, %p) is the row's hover.
  const relText = (row) => (row.relative?.recent == null ? '—' : `${signedText(row.relative.recent, 1)}%p`);
  const fact = (row) => `${name(row)}: 1개월 수익률 ${pct(row.ret1m)}, 1개월 지수 대비 ${relText(row)}${row.above50 != null ? `, 50일선 위 ${row.above50}%` : ''}`;
  const us = rows.filter((row) => row.market === 'US');
  const strong = us.filter((row) => row.state === 'leading').sort((a, b) => (b.ret1m ?? -1e9) - (a.ret1m ?? -1e9)).slice(0, 3);
  const weak = us.filter((row) => row.state === 'weak').sort((a, b) => (a.ret1m ?? 1e9) - (b.ret1m ?? 1e9)).slice(0, 3);
  const usFirst = (row) => (row.market === 'US' ? 0 : 1);
  const changing = rows.map((row) => ({ row, change: recentStageChange(themeStageDays(root?.[SCENARIO_STATE.key], row, STRIP_DAYS)) })).filter((item) => item.change)
    .sort((a, b) => Number(b.change.latest) - Number(a.change.latest) || usFirst(a.row) - usFirst(b.row)).slice(0, 3);
  // v58.79 (layout over captions): the "지금 강한 쪽: … 약한 쪽: … 바뀌는 중: …" sentence became three short columns —
  // the column titles say what each list is, each row is a name and its number (50일선 위 in the row's hover).
  const column = (title, rows, empty, stacked = false) => {
    const col = el(doc, 'div', null, `thp-col${stacked ? ' is-stacked' : ''}`);
    col.append(el(doc, 'h3', title, 'thp-col-title'));
    if (!rows.length) { col.append(el(doc, 'p', empty, 'thp-col-empty')); return col; }
    const list = el(doc, 'ul', null, 'thp-col-list');
    for (const [label, value, tone, hover, theme] of rows) {
      const li = el(doc, 'li');
      const nameCell = el(doc, 'button', label, 'thp-col-name');
      nameCell.type = 'button';
      nameCell.setAttribute('role', 'link');
      nameCell.addEventListener('click', () => openThemeDetail(root, theme.id, { market: theme.market }));
      li.append(nameCell, el(doc, 'span', value, `thp-col-value${tone ? ` ${tone}` : ''}`));
      if (hover) li.title = hover;
      list.append(li);
    }
    col.append(list);
    return col;
  };
  // A playbook theme row (its members' one-month median), not a screener row.
  const retRow = (theme) => [name(theme), pct(theme.ret1m), dirClass(theme.ret1m), fact(theme), theme];
  const cols = el(doc, 'div', null, 'thp-cols');
  cols.append(
    // The column is the themes in the leading stage (with their 1-month return), not the month's biggest movers.
    column(`${stageName('leading')} · 1개월 수익률`, strong.map(retRow), `${stageName('leading')} 테마 없음`),
    column(`${stageName('weak')} · 1개월 수익률`, weak.map(retRow), `${stageName('weak')} 테마 없음`),
    column('바뀌는 중', changing.map(({ row, change }) => [name(row), `${stageName(change.from)} → ${stageName(change.to)}`, '', `${shortMd(change.date)}에 바뀜`, row]), '최근 3거래일 단계 변화 없음', true));
  // What the leading stage says about the market: led only by defensive themes, the market is cautious. Otherwise the
  // line only links to the ranking (the stage's basis is the card's hover).
  const defensive = strong.length > 0 && strong.every((row) => (row.tags || []).some((tag) => tag === 'defensive' || tag === 'yield'));
  // The block's reading before its columns: the long view after the short windows above it — which themes lead and
  // trail on both the six months and the month, and what a defensive-only lead says about the market.
  const listNames = (list) => list.map((row) => themeBasketLabel(row.label)).join('·');
  const reading = defensive
    ? `긴 추세로 보면 지수보다 앞선 테마가 ${listNames(strong)}처럼 경기 방어 성격뿐이라, 시장이 조심스러운 쪽입니다.${weak.length ? ` 뒤처진 쪽은 ${listNames(weak)}입니다.` : ''}`
    : strong.length || weak.length ? `긴 추세로 보면 6개월과 최근 한 달 모두 지수보다 앞선 테마는 ${strong.length ? `${listNames(strong)}이고` : '없고'}, 둘 다 뒤처진 테마는 ${weak.length ? `${listNames(weak)}입니다` : '없습니다'}.` : '';
  const basis = el(doc, 'p', reading, 'thp-strength-line flow-lead');
  const toRank = el(doc, 'button', '테마 순위 →', 'flow-next-link');
  toRank.type = 'button';
  toRank.setAttribute('role', 'link');
  toRank.addEventListener('click', () => root?._aioShowPageView?.('page-themes', 'rank', { byReader: true }));
  const more = el(doc, 'p', null, 'thp-strength-more');
  more.append(toRank);
  const parts = [el(doc, 'h2', '단계별 테마', 'sx-kicker'), ...(reading ? [basis] : []), cols, more];
  box.title = `${playbook.asOfText || '확정 종가'}, 단계 = 구성 종목 수익률 중앙값의 6개월(한국 3개월)·1개월을 ${playbook.benchmarks?.US?.name || 'S&P 500 동일가중'}(한국 코스피)와 비교, 50일선 위 = 참여 폭. 강한 쪽·약한 쪽은 미국 테마, 바뀌는 중은 최근 3거래일 기록.`;
  box.replaceChildren(...parts);
}

export function renderThemePlaybook({ documentRef: doc, root, store } = {}) {
  if (!doc) return null;
  let host = doc.getElementById('theme-playbook');
  if (!host) {
    // The scenarios follow the largest theme (after the AI supply chain card); without it, before the ranking.
    const after = doc.getElementById('themes-ai-chain');
    const before = doc.getElementById('theme-strength-board');
    if (!after && !before) return null;
    const section = el(doc, 'section', null, 'aio-section tp-section');
    section.setAttribute('aria-labelledby', 'theme-playbook-title');
    // Section frame: title + close-date chip (the basis sentence is the chip's hover and the rules fold's first line).
    const title = frameHead(doc, { title: '테마 시나리오', titleId: 'theme-playbook-title', titleClass: 'briefing-h2' });
    markFrame(section, 'themes.playbook');
    host = el(doc, 'div');
    host.id = 'theme-playbook';
    section.append(title, host);
    if (after) after.insertAdjacentElement('afterend', section);
    else before.insertAdjacentElement('beforebegin', section);
  }
  if (!host.dataset.aioScenarioLoad) {
    host.dataset.aioScenarioLoad = 'on';
    // Once per host, but up to four files can land in one tick: one repaint for them.
    const repaint = coalescedRepaint(host, 'theme-playbook', () => renderThemePlaybook({ documentRef: doc, root, store }));
    refreshScenarioArtifacts(root, repaint);
    refreshSharedArtifact(root, MACRO_HISTORY).catch(() => {}); // its landing repaints through the page's input registration
    // Criteria 3·4 (estimate revisions, earnings) — after the first paint; Repaint when the paint read other copies.
    loadTeachArtifacts(root, () => { if (doc.getElementById('theme-playbook')?.dataset.teachKey !== teachPaintKey(root)) repaint(); });
  }
  const { crossroads, playbook } = themePlaybookForRoot(root, store);
  root.__aioThemePlaybook = playbook;
  if (!playbook.available) { renderThemeStrengthMap(doc, root, playbook); host.replaceChildren(el(doc, 'p', '테마 수익률(스크리너)을 받으면 모든 테마를 같은 규칙으로 읽습니다.', 'xr-basis')); return playbook; }
  const scenario = scenarioLead(crossroads);
  // The rotation read, sentence by sentence: the month's ends (the lead line and the theme list restate them), Korea's
  // ends (the 한국 view owns them), the sample and price-basis caveats (method, in the rules fold) and the rest (face).
  const sentences = playbook.rotation.text.split(/(?<=니다\.)\s+/);
  const isEnds = (text) => /(가장 오른 곳이|가장 덜 내린 곳이) .*(가장 내린 곳이|가장 덜 오른 곳이)/.test(text);
  const isMethod = (text) => /표본이 .*판단하지 않습니다\.$|자금 유출입 자료는 아닙니다\.$/.test(text);
  const isKorea = (text) => /^한국은 /.test(text);
  const faceSentences = sentences.filter((text) => !isEnds(text) && !isMethod(text) && !isKorea(text));
  const caveats = sentences.filter((text) => isMethod(text) && !isKorea(text));
  const h = playbook.highlights;
  const reading = [];
  // No action suggestion in the reading ("분할 접근의 부담이 비교적 작은 경우" was one), and leaders are
  // only those that pass the index-relative, confirmed stage — each named with its last five sessions.
  if (h.structuralPullbacks.length) reading.push(`긴 추세는 지수보다 앞서 있는데 최근 1개월 뒤처졌고 중심 시나리오에서 역풍이 아닌 테마: ${h.structuralPullbacks.slice(0, 6).map((row) => `${mkt(row)} ${row.label}(${pct(row.ret1m)})`).join(', ')} — 핵심 논리가 깨지는 신호가 없는지 함께 봅니다.`);
  if (h.headwindLeaders.length) reading.push(`매크로 부담에도 주도하는 테마(6개월·1개월 지수 대비, 최근 5거래일 확인): ${h.headwindLeaders.slice(0, 4).map((row) => `${mkt(row)} ${row.label}${row.ret5d != null ? `(5거래일 ${pct(row.ret5d)})` : ''}`).join(', ')} — 업종 고유 동력(실적·구조 수요)이 있는지 확인이 필요합니다.`);
  if (h.tailwindLaggards.length) reading.push(`매크로 수혜에도 약세인 테마: ${h.tailwindLaggards.slice(0, 4).map((row) => `${mkt(row)} ${row.label}`).join(', ')} — 업종 고유의 문제가 있는지 먼저 봅니다.`);
  const creditEntry = playbook.themes.flatMap((row) => row.basisText || []).find((text) => text.startsWith(CREDIT_CONDITION));
  const benchText = ['US', 'KR'].map((market) => playbook.benchmarks?.[market]).filter((b) => b && (b.ret1m != null || b.ret3m != null || b.ret6m != null))
    .map((b) => `${b.name} ${[b.field === 'kospi' || b.name === '코스피' ? (b.ret3m != null ? `3개월 ${pct(b.ret3m)}` : null) : (b.ret6m != null ? `6개월 ${pct(b.ret6m)}` : null), b.ret1m != null ? `1개월 ${pct(b.ret1m)}` : null].filter(Boolean).join(', ')}`).join(', ');
  const basis = el(doc, 'p', `${playbook.asOfText || `${playbook.asOf ? `${playbook.asOf} ` : ''}확정 종가`}, 테마 ${playbook.themes.length}개${playbook.rotation?.market === '한국' ? ' (미국 테마 수익률을 받기 전이라 한국만)' : ''}, ${scenario.state === 'tie' ? `중심 시나리오 ${scenario.names.join('·')} 동률 기준(동률이면 수혜·부담은 동률인 시나리오 모두에서 같을 때만 정하고, 다르면 혼재)` : scenario.items.length ? `중심 시나리오 ${scenario.names[0]} 기준` : '중심 시나리오 미정'}. 단계는 긴 추세(미국 6개월, 한국 3개월)와 1개월을 같은 기간 지수와 비교해 정합니다${benchText ? `(같은 기간 ${benchText})` : ''}.${creditEntry ? ` 신용 조건은 시장 전체에 하나라 모든 테마에 같게 적용됩니다: ${creditEntry}.` : ''}`, 'xr-basis');
  // A US basis behind the latest session reads as a dated reference (the chip says 반영 전). The short
  // session form fits the chip whole with the market prefix ("미국 11/16 종가, 11/17 반영 전").
  setAsOf(doc, host.parentElement?.querySelector(':scope > .aio-frame-head'), playbook.lagging?.US ? `미국 ${sessionChipText(playbook.asOfByMarket?.US)}` : closeChipText(playbook.asOfText || (playbook.asOf ? `${playbook.asOf} 확정 종가` : '')), basis.textContent);
  const rulesFold = markFold(el(doc, 'details', null, 'tp-rules'), 'method');
  rulesFold.append(el(doc, 'summary', '기준과 판정 규칙'), basis, ...caveats.map((text) => el(doc, 'p', text, 'xr-basis')), el(doc, 'p', `단계는 6개월(한국 3개월)·1개월 수익률을 같은 기간 지수(미국 S&P 500 동일가중 — 기록이 없으면 S&P 500, 한국 코스피)와 비교해 정하고(1개월 ±${relativeBand('ret1m')}%p, 6개월 ±${relativeBand('ret6m')}%p 안의 차이는 앞선 것으로 보지 않음), 최근 5거래일이 평소 1주 움직임의 2배를 넘게 반대로 움직이면 1개월 판정을 보류합니다. 수혜·부담은 테마 성격이 중심 시나리오에 유리한지 불리한지로 정합니다. 확률 숫자·가격·종목 지시는 쓰지 않습니다. 레버리지·포지션 쏠림을 직접 재는 자료는 없어 가격 단서(1개월 낙폭·50일선 위 비율)로만 봅니다.`, 'xr-basis'),
    el(doc, 'p', `조건 충족 수의 조건: 긴 추세 앞섬(긴 추세 중앙값이 같은 기간 지수보다 밴드 넘게 높음), 조정이 무너지지 않음(50일선 위 종목 ${ABOVE50_FLOOR}% 이상), 중심 시나리오에서 수혜 또는 중립, 신용 안정(신용 지표 양호, 시장 전체에 하나). ${stageName('pullback')}은 조정 깊이(1개월 지수 대비 낙폭이 그 전까지 앞선 폭의 절반 이하)를 더 봅니다. ${stageName('leading')}은 50일선 위 비율이 ${ABOVE50_FLOOR}% 이상이거나 조건 ${LEAD_CONFIRM_MET}개 이상이어야 유지됩니다.`, 'xr-basis'));
  const screenerSector = screenerSectorFor(root, store);
  const mapWrap = el(doc, 'div', null, 'tp-map-wrap');
  const pick = el(doc, 'p', null, 'tp-pick');
  pick.setAttribute('aria-live', 'polite');
  pick.hidden = true;
  // A tapped marker prints its line under the map and picks that theme in the list below.
  const onPick = (text, row) => { pick.textContent = text; pick.hidden = false; pickTheme(doc, root, row.market, `${row.market}:${row.id}`); };
  // The map opens on a market that has themes (미국 0 drew an empty map while 한국 had 28).
  const hasUs = playbook.themes.some((row) => row.market === 'US'), hasKr = playbook.themes.some((row) => row.market === 'KR');
  const mapMarket = hasKr && (root._aioTpMapMarket === 'KR' || !hasUs) ? 'KR' : 'US';
  const mapThemes = playbook.themes.filter((row) => row.market === mapMarket);
  const marketTabs = el(doc, 'div', null, 'tp-map-tabs');
  marketTabs.setAttribute('role', 'group');
  marketTabs.setAttribute('aria-label', '지도 시장');
  for (const [value, label] of [['US', '미국'], ['KR', '한국']]) {
    const count = playbook.themes.filter((row) => row.market === value).length;
    const button = el(doc, 'button', `${label} ${count}`, `news-sort-btn${value === mapMarket ? ' active' : ''}`);
    button.type = 'button';
    button.disabled = !count;
    button.setAttribute('aria-pressed', String(value === mapMarket));
    button.addEventListener('click', () => { root._aioTpMapMarket = value; renderThemePlaybook({ documentRef: doc, root, store }); });
    marketTabs.append(button);
  }
  // One map, sized for the section it is drawn in (the map was drawn twice and CSS hid one by width).
  const mapSize = host.clientWidth ? (host.clientWidth < 600 ? 'narrow' : 'wide') : ((root.innerWidth || 1024) < 640 ? 'narrow' : 'wide');
  mapWrap.append(marketTabs, momentumMap(doc, mapThemes, mapSize, onPick), pick);
  // One line per theme in stage order (stage, 1개월), and only the picked theme's detail under the list (pick-list.js, as
  // the scenario map and the stories on 시장 상태); the full stage × theme table is the raw-table fold under it.
  // v58.75 (persona review, A-4): '기준 충족' — how many of the six expert criteria the theme meets (a count, not a
  // probability); the header button sorts each stage's rows by it.
  let interpretation = null;
  try { interpretation = marketInterpretation(root, { store }); } catch (_) { interpretation = null; }
  const teachOf = new Map(playbook.themes.map((row) => [`${row.market}:${row.id}`, themeTeachFor({ root, store, market: row.market, themeId: row.id, playbook, interpretation })]));
  host.dataset.teachKey = teachPaintKey(root); // The copies these counts read
  // While criteria 3·4 are still loading the counts are not final, so the sort waits for them.
  const teachPending = teachArtifactsPending(root);
  const criteriaSort = !teachPending && (root._aioTpCriteriaSort === 'asc' || root._aioTpCriteriaSort === 'desc') ? root._aioTpCriteriaSort : null;
  const krHost = doc.getElementById('kr-theme-stage-host');
  // One list per market — the US list sits under the map, the Korean one in the 한국 view.
  const stageList = (market, themes) => {
  const groups = [...Object.keys(THEME_STATES).map((stage) => [stage, themes.filter((row) => row.state === stage).sort((a, b) => b.ret1m - a.ret1m)]),
    // A held theme (state null — e.g. 한국 원전·건설) keeps its own group with the hold reason.
    ['held', themes.filter((row) => !THEME_STATES[row.state]).sort((a, b) => (b.ret1m ?? -Infinity) - (a.ret1m ?? -Infinity))]].filter(([, list]) => list.length);
  const criteriaOf = (row) => teachOf.get(`${row.market}:${row.id}`)?.criteria || null;
  if (criteriaSort) for (const [, list] of groups) list.sort((a, b) => compareCriteria(criteriaOf(a), criteriaOf(b), criteriaSort));
  const favoredKey = (row) => row.favored.join('+');
  // Per theme: its stage run, a recent change, and whether its cheaper choice differs from the stage's majority.
  const items = groups.flatMap(([stage, list]) => {
    const counts = new Map();
    for (const row of list) counts.set(favoredKey(row), (counts.get(favoredKey(row)) || 0) + 1);
    const sorted = [...counts].sort((a, b) => b[1] - a[1]);
    const majority = sorted[0]?.[0] ?? '';
    const choiceLine = stage === 'held' ? '' : sorted.map(([key, n]) => `${key ? key.split('+').map((k) => CHOICES[k].split(' (')[0]).join('·') : '보류'} ${n}개`).join(', ');
    return list.map((row) => {
      const days = themeStageDays(root?.[SCENARIO_STATE.key], row, RUN_DAYS);
      return { id: `${row.market}:${row.id}`, row, stage, size: list.length, choiceLine, days, change: recentStageChange(days), odd: list.length >= 3 && stage !== 'held' && favoredKey(row) !== majority };
    });
  });
  const flags = (item) => [item.change ? '바뀜' : null, item.odd ? ODD_FLAG : null].filter(Boolean);
  // A held theme's head already says 판정 보류 and its card why; the stage line is for a real stage.
  const stageLine = (item) => {
    if (item.stage === 'held') return null;
    const line = el(doc, 'p', `같은 단계 ${item.size}개 테마 — `, 'xr-basis tp-pick-stage');
    line.append(stageNote(doc, item.stage, item.choiceLine));
    return line;
  };
  const picked = root._aioTpPicked?.[market] || null;
  // The column names, once above the rows.
  const listHead = el(doc, 'div', null, 'tp-pick-head');
  listHead.setAttribute('aria-hidden', 'true');
  // The month by its dates (theme-read.js themeMonthWindow): 요약's rotation table beside it names its 20 sessions by theirs,
  // and the two windows are a session apart (12/4: opposite signs with no dates on either).
  const monthWindow = themeMonthWindow(playbook.asOfByMarket?.[market], market).replace(/ 한 달$/, '');
  listHead.append(el(doc, 'span', '테마'), el(doc, 'span', '단계'), el(doc, 'span', '1개월'));
  if (/~/.test(monthWindow)) listHead.append(el(doc, 'small', `1개월 = ${monthWindow}`, 'tp-pick-window'));
  const list = pickList(doc, {
    items, picked, label: `${mkt({ market })} 테마 ${items.length}개, 단계 순`, key: 'theme',
    classes: { wrap: 'xr-map tp-picker', list: 'xr-picks', pick: 'xr-pick tp-theme-pick', detail: 'xr-pick-detail' },
    row: (item, button) => {
      button.addEventListener('click', () => { (root._aioTpPicked ||= {})[market] = item.id; });
      const name = el(doc, 'span', item.row.label, 'tp-pick-name');
      for (const flag of flags(item)) name.append(doc.createTextNode(' '), Object.assign(el(doc, 'span', flag, 'tp-row-flag'), flag === ODD_FLAG ? { title: ODD_TITLE } : {}));
      const { ret1m } = item.row;
      return [name, el(doc, 'span', item.stage === 'held' ? '단계 없음' : stageName(item.stage), 'tp-pick-stage-name'), el(doc, 'span', pct(ret1m), `tp-pick-ret ${dirClass(ret1m)}`.trim())];
    },
    detail: (item) => themeCard(doc, root, item.row, screenerSector, { days: item.days, change: item.change, teach: teachOf.get(item.id), teachPending, stageLine: stageLine(item) })
  });
  list.dataset.market = market;
  const buildTable = () => { // Built when the fold first opens
  const table = el(doc, 'table', null, 'tp-table');
  const cols =['테마', '단계 흐름', '1개월 수익률 추이', '1주', /~/.test(monthWindow) ? `1개월(${monthWindow})` : '1개월', '긴 추세', '50일선 위', '시나리오 영향', '기준 충족'];
  const head = el(doc, 'thead'), headRow = el(doc, 'tr');
  cols.slice(0, -1).forEach((label) => headRow.append(el(doc, 'th', label)));
  const criteriaHead = el(doc, 'th');
  criteriaHead.setAttribute('aria-sort', criteriaSort === 'desc' ? 'descending' : criteriaSort === 'asc' ? 'ascending' : 'none');
  const criteriaButton = el(doc, 'button', `기준 충족${criteriaSort === 'desc' ? ' ↓' : criteriaSort === 'asc' ? ' ↑' : ''}`, 'thp-member-sort');
  criteriaButton.type = 'button';
  criteriaButton.title = '전문가 기준 6개(다기간 상대강도, 참여 폭, 이익 전망, 촉매, 과열 아님, 시나리오 적합) 중 충족한 수 — 단계 안에서 정렬';
  criteriaButton.dataset.sortKey = `criteria-${market}`;
  if (teachPending) { criteriaButton.disabled = true; criteriaButton.title += ' (이익 전망·실적 일정을 받는 중)'; }
  criteriaButton.addEventListener('click', () => {
    const next = criteriaSort === 'desc' ? 'asc' : criteriaSort === 'asc' ? null : 'desc';
    root._aioTpCriteriaSort = next;
    renderThemePlaybook({ documentRef: doc, root, store });
    doc.querySelector(`.thp-member-sort[data-sort-key="criteria-${market}"]`)?.focus?.({ preventScroll: true });
    root._aioAnnounce?.(next ? `기준 충족 ${next === 'desc' ? '많은 순' : '적은 순'}으로 정렬했습니다` : '기준 충족 정렬을 풀었습니다');
  });
  criteriaHead.append(criteriaButton);
  headRow.append(criteriaHead);
  head.append(headRow);
  table.append(head);
  for (const [stage] of groups) {
    const body = el(doc, 'tbody', null, 'tp-stage');
    body.dataset.stage = stage;
    const stageRow = el(doc, 'tr', null, 'tp-stage-row'), stageCell = el(doc, 'th');
    stageCell.colSpan = cols.length;
    stageCell.scope = 'rowgroup';
    const members = items.filter((item) => item.stage === stage);
    stageCell.append(el(doc, 'span', `${stage === 'held' ? '판정 보류' : stageName(stage)}, ${members.length}개`, 'tp-stage-name'));
    stageRow.append(stageCell);
    body.append(stageRow);
    for (const item of members) {
      const { row, days, change } = item;
      const key = item.id;
      const tr = el(doc, 'tr', null, 'tp-row');
      tr.dataset.theme = key;
      const nameCell = el(doc, 'td');
      // The name picks the theme in the list above, where its detail opens.
      const toggle = el(doc, 'button', row.label, 'tp-row-pick');
      toggle.type = 'button';
      if (item.odd) toggle.append(doc.createTextNode(' '), Object.assign(el(doc, 'span', ODD_FLAG, 'tp-row-flag'), { title: ODD_TITLE })); // the run cell says 바뀜
      toggle.addEventListener('click', () => pickTheme(doc, root, market, key, { reveal: true }));
      nameCell.append(toggle);
      const stageCellRow = stageFlowCell(doc, days, change);
      const drift = row.stateLabel && row.state ? row.stateLabel.split(' (')[0].split(', ').slice(1).join(', ') : '';
      if (drift) stageCellRow.append(el(doc, 'span', drift, 'tp-row-drift'));
      const trend = row.ret6m ?? row.ret3m;
      const num = (value, suffix = '') => el(doc, 'td', value == null ? '—' : `${pct(value)}${suffix}`, `is-num${dirClass(value) ? ` ${dirClass(value)}` : ''}`);
      const trendCell = num(trend);
      if (trend != null) trendCell.append(el(doc, 'span', row.ret6m != null ? ' 6개월' : ' 3개월', 'tp-row-window'));
      const breadthCell = el(doc, 'td', null, 'is-num tp-row-breadth');
      if (row.above50 == null) breadthCell.textContent = '—';
      else { const bar = el(doc, 'span', null, 'tp-breadth-bar'); const fill = el(doc, 'span', null, 'tp-breadth-fill'); fill.style.width = `${Math.max(0, Math.min(100, row.above50))}%`; bar.append(fill); breadthCell.append(el(doc, 'span', `${row.above50}%`), bar); }
      tr.append(nameCell, stageCellRow, returnSpark(doc, days.slice(-SPARK_DAYS)), num(row.ret5d), num(row.ret1m), trendCell, breadthCell,
        el(doc, 'td', null, null));
      tr.lastChild.append(el(doc, 'span', WIND_LABELS[row.wind.lead], `xr-tag is-wind-${row.wind.lead}`));
      const teach = teachOf.get(key);
      const criteriaCell = el(doc, 'td', null, 'is-num tp-row-criteria');
      if (teach?.criteria) { criteriaCell.append(criteriaDots(doc, teach.criteria), el(doc, 'span', teachPending && teach.criteria.known < teach.criteria.total ? `${teach.criteria.met}/${teach.criteria.total}, 확인 중` : criteriaCellText(teach.criteria))); } else criteriaCell.textContent = '—';
      if (teach?.criteria) criteriaCell.title = teach.criteria.headline;
      tr.append(criteriaCell);
      body.append(tr);
    }
    table.append(body);
  }
  const tableScroll = el(doc, 'div', null, 'aio-table-scroll tp-table-scroll');
  tableScroll.setAttribute('role', 'region');
  tableScroll.setAttribute('aria-label', `${mkt({ market })} 테마 단계 표, 가로 스크롤`);
  tableScroll.tabIndex = 0;
  tableScroll.append(table);
  return tableScroll;
  };
  // The full table is the raw-table fold under the list (closed unless the reader opened it; built when it first opens).
  const opened = root._aioTpTableOpen || (root._aioTpTableOpen = {});
  const what = `${mkt({ market })} 테마 ${items.length}개 전체 표`;
  const fold = kindFold(doc, 'raw-table', what, opened[market] ? [buildTable()] : () => [buildTable()]);
  fold.classList.add('tp-table-fold');
  fold.dataset.market = market;
  fold.open = !!opened[market];
  fold.addEventListener('toggle', () => { opened[market] = fold.open; });
  fold.querySelector('summary').title = `단계 흐름은 지금 단계가 이어진 거래일 수와 그 전 단계, '바뀜'은 최근 3거래일 안에 단계가 달라진 테마, '${ODD_FLAG}'은 같은 단계 다수와 ${CHOICE_WORDS.favored}이 다른 테마입니다. 추이 선은 같은 기간 1개월 수익률의 흐름입니다.`;
  return [listHead, list, fold];
  };
  // The map's side: the legend, the rotation read left after its ends and caveats, and the highlight lines (the themes
  // whose stage and macro wind disagree). The RRG-vs-stage conflict is each theme's own fact (tp-rrg-fact).
  // The map (capped at 760px) and its reading share one row on a wide screen; a narrow screen
  // stacks them in the same order.
  // The head is the scenario sentence (theme-read.js themeScenarioSaid, the playbook's scenarioTie): the lead scenario, the
  // themes it burdens and favours, and whether the month agreed. Without a lead scenario, the rotation read's first sentence.
  // At head rank only the scenario's first sentence; right under it (the head's lede) the one line DESIGN §4 asks for — the
  // stage and the return basis, said on the month's top and bottom US theme; the scenario's reason and next check open the
  // map's reading.
  const stage = stageReturnLine(usMonthEnds(playbook.themes));
  const tie = playbook.rotation.scenarioTie || (stage ? '' : sentences[0]);
  const cut = firstSentenceEnd(tie);
  const rawRest = cut > 0 ? tie.slice(cut).trim() : '';
  const restParts = rawRest ? rawRest.split(/(?<=[.!?])\s+/).filter(Boolean) : [];
  const nextRe = /다음|확인|갈림길|지켜|볼 것|는지|남은|기다/;
  const restNext = restParts.length && nextRe.test(restParts.at(-1)) ? restParts.pop() : '';
  const scenarioRest = restParts.join(' ');
  const headPart = cut > 0 ? tie.slice(0, cut).trim() : tie;
  const nextPart = restNext || (!nextRe.test(`${headPart} ${stage}`) && stage ? '6개월 수익률도 지수를 앞서는지 봅니다.' : '');
  const lead = [headPart, stage].filter(Boolean).join(' ');
  const mapRow = el(doc, 'div', null, 'tp-map-row');
  const mapSide = el(doc, 'div', null, 'tp-map-side');
  const rotationRead = faceSentences.filter((text) => text !== tie && !tie.includes(text)).join(' ');
  mapSide.append(legend(doc), ...[scenarioRest, rotationRead, ...reading].filter(Boolean).map((text) => el(doc, 'p', text, 'xr-reading')));
  mapRow.append(mapWrap, mapSide);
  const usThemes = playbook.themes.filter((row) => row.market !== 'KR'), krThemes = playbook.themes.filter((row) => row.market === 'KR');
  // Korea's themes are the 한국 view's; this view keeps one link there.
  const krLink = krThemes.length ? el(doc, 'div', null, 'xr-explore') : null;
  if (krLink) {
    const button = el(doc, 'button', `한국 테마 ${krThemes.length}개 →`, 'flow-next-link');
    button.type = 'button';
    button.addEventListener('click', () => { root?._aioShowPageView?.('page-themes', 'korea', { byReader: true }); doc.getElementById('kr-integrated-themes')?.scrollIntoView?.({ block: 'start' }); });
    krLink.append(button);
  }
  const leadLine = el(doc, 'p', lead, 'xr-lead');
  leadLine.dataset.headline = ''; // 테마와 섹터 › 시나리오's head sentence (DESIGN §6.1-1)
  const nextLine = nextPart ? el(doc, 'p', nextPart, 'xr-basis') : null;
  host.replaceChildren(Object.assign(leadLine, { title: '수혜·부담은 테마 성격이 중심 시나리오에 유리한지 불리한지, 한 달 성적은 수혜 테마와 부담 테마의 1개월 수익률 중앙값 비교' }), ...(nextLine ? [nextLine] : []), rulesFold, mapRow, ...(usThemes.length ? stageList('US', usThemes) : []), ...(krLink ? [krLink] : []));
  if (krHost) krHost.replaceChildren(...(krThemes.length ? stageList('KR', krThemes) : []));
  host.dataset.aioThemePlaybook = 'native';
  renderThemeStrengthMap(doc, root, playbook);
  return playbook;
}

/** Inside the theme detail panel: this theme's stage, wind and choices, tied back to the full sections. */
export function renderThemeDetailPlaybook({ documentRef: doc, root } = {}) {
  const summary = doc?.getElementById('theme-detail-native-summary');
  if (!summary) return null;
  let host = doc.getElementById('theme-detail-native-playbook');
  // The theme's own read comes before "이어서 볼 곳" (themes.js leaves a placeholder ahead of that nav).
  if (!host) {
    host = el(doc, 'div', null, 'theme-detail-native-section tp-detail'); host.id = 'theme-detail-native-playbook';
    const next = doc.getElementById('theme-detail-next');
    if (next && summary.contains(next)) next.insertAdjacentElement('beforebegin', host); else summary.insertAdjacentElement('afterend', host);
  }
  const themeId = doc.getElementById('theme-detail-panel')?.dataset.currentTheme || root?._currentThemeId || null;
  const row = themeId ? root?.__aioThemePlaybook?.themes?.find((item) => item.market === 'US' && item.id === themeId) : null;
  host.hidden = !row;
  if (!row) { host.replaceChildren(); return null; }
  const detailFrame = themeDecisionFrame(row, { cash: marketInterpretation(root)?.crossroads?.cash || null });
  const link = (label, onClick) => { const b = el(doc, 'button', `${label} →`, 'flow-next-link'); b.type = 'button'; b.addEventListener('click', onClick); return b; };
  const links = el(doc, 'div', null, 'xr-explore');
  // The detail is a view of its own, so the comparison link closes it before scrolling to the section.
  // The scenario list follows the opened theme, so the way back (or a deep link's) lands on it.
  pickTheme(doc, root, 'US', `US:${row.id}`);
  links.append(link('매크로 영향과 핵심 논리, 테마 시나리오에서 보기', () => {
    root?.closeThemeDetail?.();
    root?._aioShowPageView?.('page-themes', 'scenario', { byReader: true });
    if (!pickTheme(doc, root, 'US', `US:${row.id}`, { reveal: true })) doc.getElementById('theme-playbook-title')?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
  }),
    link('시나리오의 근거', () => showCrossroadsSection(doc, root))); // Moved the scenarios to 시장 상태
  // How this theme's businesses earn — the research library's notes and 산업 지도 domain.
  const research = researchForTheme(row.id);
  for (const id of research.notes) links.append(link(`산업 구조 읽기, ${NOTE_TITLES[id] || id}`, () => navigateKnowledgeRoute({ root, page: 'principles', params: { mode: 'frames', node: id } })));
  if (research.domain) links.append(link('산업 지도에서 보기', () => navigateKnowledgeRoute({ root, page: 'atlas', params: { mode: 'taxonomy', domain: research.domain, view: 'domain' } })));
  // v58.75 (persona review): the theme's last ten recorded stages and, when the sector rotation chart disagrees, why.
  const days = themeStageDays(root?.[SCENARIO_STATE.key], row, RUN_DAYS);
  const change = recentStageChange(days);
  // v60.85 (replay 12/3): one block — the sentence (where the stage stands and the conditions still open), the four
  // figures as cells, then the side and 틀렸을 때; the past frequency and 기회비용 are the frame's fold (compact).
  const stripLine = el(doc, 'p', null, 'xr-reading tp-detail-strip');
  const run = stageRun(days);
  const open = (row.basisText || []).filter((text) => / 미충족$/.test(text)).map((text) => stageConditionPlain(text, row.market)).slice(0, 2);
  stripLine.textContent = `'${stageName(row.state)}'${run ? (run.from ? ` ${run.sessions}거래일째('${stageName(run.from.state)}'에서 바뀜)` : ` ${run.sessions}거래일 넘게 이어짐`) : ''}입니다.${open.length ? ` ${open.join(', ')} — 이 조건이 채워지면 단계가 오릅니다.` : ''}`;
  const conflict = rrgStageConflict(root, row);
  stripLine.title = [recomputedNote(days), conflict ? rrgConflictText(conflict, row) : ''].filter(Boolean).join('\n');
  const cells = el(doc, 'dl', null, 'ticker-figs tp-detail-figs');
  cells.title = row.stateLabel;
  for (const [label, value] of [['5거래일', row.ret5d != null ? pct(row.ret5d) : null], ['1개월', pct(row.ret1m)], ['6개월', row.ret6m != null ? pct(row.ret6m) : null], ['단계 조건', row.state ? stageFitText(row) : null]]) {
    if (value == null) continue;
    const cell = el(doc, 'div', null, 'ticker-figs__cell');
    cell.append(el(doc, 'dt', label), el(doc, 'dd', value));
    cells.append(cell);
  }
  host.replaceChildren(el(doc, 'h3', '단계가 바뀌는 조건', 'thp-detail-heading'), stripLine, cells,
    // v60.85 (replay 12/3): 매크로 영향 and 핵심 논리 are the scenario card's sentences (one owner); here the first link
    // carries them, and the 왜 block above already names the leading scenario's wind.
    (detailFrame && decisionFrameBlock(doc, detailFrame, { method: row.past, compact: true })) || favouredLine(doc, detailFrame) || el(doc, 'p', `${CHOICE_WORDS.favored}: 판단 보류 — ${row.favoredWhy}`, 'xr-reading'),
    links);
  return row;
}
