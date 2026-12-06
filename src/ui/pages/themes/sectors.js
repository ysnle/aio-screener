// Theme screens: the sector and theme board — day splits, period tabs, Korea close blocks, performance bars and the sector evidence table, chips and the board render.
import { selectThemesItems } from '../../../state/selectors/themes.js';
import { coalescedRepaint } from '../../behaviors/coalesced-repaint.js';
import { themeTeachFor } from '../../components/theme-playbook-view.js';
import { rotationFlow } from '../../../domain/market/story/page-flow.js';
import { krThemeArtifactRead, krThemeLabel } from '../../../domain/themes/kr-themes.js';
import { buildThemeFlow } from '../../../domain/market/regime/market-flow.js';
import { RRG_BORDER_LABEL, RRG_QUADRANT_WORDS } from '../../../domain/themes/rrg.js';
import { readMarketRegime } from '../../../data/selectors/interpretation.js';
import { marketInterpretation } from '../../../data/selectors/interpretation.js';
import { renderNextSteps } from '../../components/page-flow.js';
import { signedText, directionOf, finiteNumber as finite } from '../../../domain/shared/number.js';
import { refreshSharedArtifact, screenerRowsState } from '../../../data/shared-artifacts.js';
import { MARKET_DAY } from '../../../data/artifact-registry.js';
import { onRouteInputs } from '../../route-inputs.js';
import { DATA_STATE_CHIPS } from '../../../domain/content/data-state.js';
import { asOfChip } from '../../components/section-frame.js';
import { legacyThemeDetailTarget } from '../../navigation/theme-detail.js';
import { buildSectorEvidence, evidenceMethodText } from '../../../domain/themes/sector-evidence.js';
import { evidenceTable, extremesTrack } from '../../components/evidence-table.js';
import { el } from '../../components/dom.js';
import { RULES } from '../../../domain/rules/thresholds.js';
import { withSubjectParticle } from '../../../domain/content/korean-particle.js';
import { CONSENSUS_KEY, requestConsensusEstimates } from '../../../data/consensus-estimates.js';
import { EVIDENCE_TAB, dirColor, screenerRowMap } from './shared.js';
import { QUADRANTS, readingOf, zoneKey, activeView, viewItems, shortSession, krCloseSession, writeSectorCardChip } from './rrg.js';
import { SECTOR_PERIODS, rankSectorPeriod, sectorPeriodMode, themeDefinitionOf, themeItemLabel, usCloseSession } from '../../../data/selectors/theme-flow.js';
import { memberRoleParts, memberTable } from './detail.js';

// 시장 상태's 자금 흐름 named, for the last session, the sub-themes that split inside one theme, the
// members that split inside one sub-theme, and the strongest and weakest sub-themes (market-flow.js buildThemeFlow). They
// are a theme reading, so they live here, in the 지난 거래일 fold beside the S&P 500 map.
export function renderThemeDaySplits({ documentRef, root, store }) {
  const host = documentRef?.getElementById('themes-day-splits');
  if (!host) return;
  const session = usCloseSession(root);
  const flow = session ? buildThemeFlow({ themes: root?.THEME_MAP || [], rows: store?.getState?.()?.screener?.rows || [], session }) : { available: false };
  const lines = flow.available ? [
    ...flow.splitLines.map((text) => `같은 테마 안에서 갈린 세부 테마 — ${text}`),
    ...flow.memberSplitLines.slice(0, 4).map((text) => `같은 세부 테마 안에서 갈린 종목 — ${text}`),
    flow.strongLine, flow.weakLine
  ].filter(Boolean) : [];
  host.hidden = !lines.length;
  // The map left this fold (it is open under the verdict), so the fold shows only when there are splits.
  const fold = host.closest?.('details');
  if (fold) fold.hidden = !lines.length;
  if (!lines.length) { host.replaceChildren(); return; }
  const heading = documentRef.createElement('h3');
  heading.className = 'briefing-h2';
  heading.textContent = '테마 안에서 갈린 곳 ';
  heading.append(asOfChip(documentRef, `${shortSession(session)} 종가`, `${shortSession(session)} 미국 종가, 세부 테마 ${flow.groups}개의 하루 등락 중앙값. 한쪽이 오르고 다른 쪽이 내린 폭이 기준을 넘을 때만 갈렸다고 봅니다.`));
  const list = documentRef.createElement('ul');
  list.className = 'thp-why-list';
  for (const text of lines) { const li = documentRef.createElement('li'); li.textContent = text; list.append(li); }
  host.replaceChildren(heading, list);
}

// The 섹터 흐름 분석 box (sector-perf-analysis) and its writer are retired — it repeated the 섹터 회전 판정
// sentence and the 1일·1주 bars right above it.

// KR themes from the published screener rows; the summary states what is actually covered.
export function renderKrThemeArtifact({ documentRef, root, store }) {
  const host = documentRef?.getElementById('kr-themes-artifact-read');
  if (!host) return;
  const themeMap = root?.KR_THEME_MAP && typeof root.KR_THEME_MAP === 'object' ? root.KR_THEME_MAP : null;
  if (!themeMap) { host.hidden = true; return; }
  const read = krThemeArtifactRead({ themeMap, rows: store?.getState?.()?.screener?.rows || [] });
  const krClose = krCloseSession(store?.getState?.()?.screener?.rows || []);
  const summary = documentRef.getElementById('kr-themes-summary');
  // v58.80 (first-users bundle 3): before the rows arrive "28개 중 0개" read as a final count.
  const load = (store?.getState?.()?.screener?.rows || []).length ? 'ready' : screenerRowsState(root);
  if (summary) summary.textContent = load === 'ready' ? `한국 테마 (${read.totalThemes}개 중 ${read.coveredThemes}개를 ${krClose ? `${shortSession(krClose)} ` : ''}확정 종가로 비교)` : `한국 테마 (${DATA_STATE_CHIPS[load]})`;
  host.dataset.aioKrThemeArtifactRenderer = 'native';
  host.hidden = false;
  const el = (tag, text, className) => { const node = documentRef.createElement(tag); if (text != null) node.textContent = text; if (className) node.className = className; return node; };
  // Section frame: the title carries the close as its chip; the shown-rows rule and the click hint are its hover.
  const heading = el('h2', '한국 테마 흐름 ', 'briefing-h2');
  if (krClose) heading.append(asOfChip(documentRef, `${shortSession(krClose)} 종가`, `${shortSession(krClose)} 확정 종가 기준${read.usable.length > 12 ? `, 상위 6개와 하위 6개(전체 ${read.usable.length}개 중)` : ''}`));
  // One line of names, no bars (the stage list under it carries each theme's number).
  const names = (list) => list.map((theme) => theme.label).join('·');
  // The block's reading under the day (the korea-story head): which themes the month favoured, and where the Korean
  // semiconductor theme — the one the US session above is about — sits among them.
  const semi = read.usable.find((theme) => theme.id === 'semi');
  const ranked = read.usable.slice(0, 3).concat(read.usable.slice(-2));
  const half = read.usable.length / 2;
  const semiClause = semi && !ranked.includes(semi) && Number.isFinite(semi.ret1m)
    ? ` 위의 미국 반도체와 이어진 한국 반도체는 한 달 ${signedText(semi.ret1m, 1)}%로 테마 가운데 ${read.usable.indexOf(semi) < half ? '앞쪽' : '뒤쪽'}입니다.` : '';
  const lead = el('p', read.usable.length >= 4 ? `테마로 보면 한 달 새 ${withSubjectParticle(names(read.usable.slice(0, 3)))} 앞서고 ${withSubjectParticle(names(read.usable.slice(-2).reverse()))} 뒤처졌습니다.${semiClause}` : read.read, 'flow-lead');
  // 테마와 섹터 › 한국's head is the day (themes.js korea-story); this line heads only while that block is empty.
  if (!documentRef.getElementById('korea-story')?.querySelector?.('[data-headline]')) lead.dataset.headline = '';
  host.replaceChildren(heading, lead);
  syncKrLiveBlocks(documentRef, root); // v58.75
}

// The period tabs replace the static 1일·1주 pair (index.html #sector-perf-tabs) with native buttons.
export function ensureSectorPeriodTabs(documentRef, root, store, route, mode, { evidenceReady = false } = {}) {
  const group = documentRef?.getElementById('sector-perf-tabs');
  if (!group) return;
  if (group.dataset.aioSectorPeriods !== 'native') {
    group.dataset.aioSectorPeriods = 'native';
    group.setAttribute('aria-label', '기간·지표');
    group.replaceChildren(...[EVIDENCE_TAB, ...SECTOR_PERIODS].map(([key, label]) => {
      const button = documentRef.createElement('button');
      button.type = 'button';
      button.className = 'news-sort-btn';
      button.dataset.period = key;
      button.textContent = label;
      button.addEventListener('click', () => { root._aioSectorPeriod = key; renderThemePerformanceBars({ documentRef, root, store, route }); });
      return button;
    }));
  }
  group.querySelectorAll('button[data-period]').forEach((button) => {
    const on = button.dataset.period === mode;
    button.classList.toggle('active', on);
    button.setAttribute('aria-pressed', String(on));
    if (button.dataset.period === EVIDENCE_TAB[0]) {
      button.disabled = !evidenceReady;
      button.title = evidenceReady ? '11섹터의 회전 단계, 1개월 지수 대비, 이동평균선 위 종목 비율, 52주 고점·저점 근처 종목, 4주 이익 추정 수정' : '11섹터 보기에서, S&P 500 구성 종목 기록이 있을 때';
    }
  });
}

// v58.75 (persona review): outside Korean hours the live-quote KRX blocks read "시세 미수신", "수집 대기…" and "유효 테마
// 0/28". They hide while no Korean live quote covers any theme (the close-based read above is the view then); the fold
// itself stays only while a theme detail is open in it.
export function krLiveThemeCount(root) {
  try { return root?.AIO?.evaluateKrThemeQuoteCoverage?.(root._liveData || {}, root.KR_THEME_MAP || {})?.validThemeCount || 0; } catch (_) { return 0; }
}
// The legacy KR detail panel is located through the native close-detail host inside it (AG-DOM-WRITER: the panel id
// belongs to js/aio-kr-data.js; this page only reads its display state).
export const krDetailPanelOf = (documentRef) => documentRef?.getElementById('kr-theme-close-detail')?.closest?.('#kr-theme-detail-panel') || null;
export function syncKrLiveBlocks(documentRef, root) {
  const fold = documentRef?.getElementById('kr-themes-live');
  if (!fold) return;
  const live = krLiveThemeCount(root) > 0;
  const body = documentRef.getElementById('kr-themes-live-body');
  if (body) body.hidden = !live;
  const panel = krDetailPanelOf(documentRef);
  const panelOpen = !!panel && panel.style.display !== 'none' && panel.style.display !== '';
  fold.hidden = !live; // the detail panel sits outside this fold, so the fold shows only with live quotes
  // An open Korean theme is a view of its own, as a US theme is (themes-page.css steps the list aside).
  const page = documentRef.getElementById('page-themes');
  if (page) { if (panelOpen) page.dataset.krThemeDetail = 'open'; else delete page.dataset.krThemeDetail; }
  const summary = fold.querySelector(':scope > summary');
  if (summary) summary.textContent = live ? '장중 실시간 테마 등락 보기, 국내 시세가 들어올 때만 계산' : '한국 테마 상세';
  const liveFold = documentRef.getElementById('kr-theme-live-detail-fold');
  if (liveFold && liveFold.dataset.aioLive !== String(live)) {
    liveFold.dataset.aioLive = String(live);
    // The quote-basis member rows are the detail's raw table (the face is the close table above it), so the fold is
    // closed and named as one; the closed-market case names its basis, not what is missing (DESIGN §6.1-8).
    liveFold.dataset.foldKind = 'raw-table';
    liveFold.open = false;
    const label = liveFold.querySelector(':scope > summary');
    if (label) label.textContent = live ? '원자료 표 — 장중 시세 기준 종목별 등락' : '원자료 표 — 지난 장 시세 기준 종목별 등락';
  }
}
// The Korean theme detail's completed-close member table (published screener rows), above the live-quote detail.
export function renderKrCloseDetail({ documentRef, root, store, themeId }) {
  const host = documentRef?.getElementById('kr-theme-close-detail');
  const members = root?.KR_THEME_MAP?.[themeId];
  if (!host) return;
  if (!Array.isArray(members) || !members.length) { host.hidden = true; host.replaceChildren(); return; }
  const screenerRows = screenerRowMap(store);
  const list = members.map((member) => {
    const code = String(member?.code || '');
    const row = screenerRows.get(`${code}.KS`) || screenerRows.get(`${code}.KQ`) || null;
    return { sym: row ? String(row.sym).toUpperCase() : `${code}.KS`, label: root?.KR_STOCK_DB?.[code]?.name || row?.name || code, row };
  });
  const heading = documentRef.createElement('div');
  heading.className = 'thp-detail-heading';
  const covered = list.filter((member) => member.row).length;
  const krClose = krCloseSession(store?.getState?.()?.screener?.rows || []);
  heading.textContent = `한국 ${KR_THEME_LABEL_OF(themeId)}, 구성 종목 ${list.length}개${covered && covered < list.length ? `(종가 있는 종목 ${covered}개)` : ''}`;
  host.replaceChildren(heading);
  if (covered) {
    // The head's day size reads the ledger's per-stock returns (detail.js memberHead); the ledger lands through the one
    // input signal (shared-artifacts.js announceInput) and the open panel repaints on it.
    if (!root?.[MARKET_DAY.key]) refreshSharedArtifact(root, MARKET_DAY).catch(() => {});
    onRouteInputs(root, 'themes', [MARKET_DAY.key], () => { if (host.isConnected && !host.hidden) renderKrCloseDetail({ documentRef, root, store, themeId }); }, 'themes-kr-close-detail');
    const teach = themeTeachFor({ root, store, market: 'KR', themeId });
    const table = memberTable(documentRef, root, list, { onSort: () => renderKrCloseDetail({ documentRef, root, store, themeId }), ariaLabel: `한국 ${KR_THEME_LABEL_OF(themeId)} 구성 종목 표`, basisDate: krClose ? `${shortSession(krClose)} 한국 종가 기준` : null, roles: teach?.roles || null, headLead: true });
    const roleFold = memberRoleParts(documentRef, teach, list);
    host.append(table.lead, table.region, table.basis, ...(roleFold ? [roleFold] : []));
  } else {
    const empty = documentRef.createElement('p');
    empty.className = 'thp-detail-empty';
    empty.textContent = '구성 종목의 확정 종가 기록이 아직 없습니다.';
    host.append(empty);
  }
  host.hidden = false;
}
export const KR_THEME_LABEL_OF = (themeId) => krThemeLabel(themeId).split(' / ')[0];

export function renderThemePerformanceBars({ documentRef, root, store, route }) {
  if (route !== 'themes') return;
  const host = documentRef?.getElementById('sector-perf-bars');
  if (!host) return;
  host.dataset.aioThemePerformanceBarsRenderer = 'native';
  const view = activeView(root); // The card's one scope control (11섹터 · 세부 업종 · 전체) drives the bars too
  const screenerRows = screenerRowMap(store);
  const allItems = selectThemesItems(store?.getState?.() || {});
  // The 11 sectors' evidence heads the screen in every scope; the table is the tab in the 11섹터 scope. Its estimates side
  // (and the rotation line's split) needs the consensus, which nothing else on this route loads before them.
  if (root && !root[CONSENSUS_KEY]) requestConsensusEstimates(root, coalescedRepaint(host, 'sector-perf-bars', () => { renderThemes({ documentRef, root, store, route }); renderThemePerformanceBars({ documentRef, root, store, route }); })); // one repaint per arrival, not per render
  const evidence = sectorEvidenceOf(root, store, viewItems(allItems, 'sectors'));
  const evidenceReady = view === 'sectors' && !!evidence && evidence.sectors.some((row) => row.extremes.share != null);
  if ((root?._aioSectorPeriod ?? EVIDENCE_TAB[0]) === EVIDENCE_TAB[0] && evidenceReady) {
    ensureSectorPeriodTabs(documentRef, root, store, route, EVIDENCE_TAB[0], { evidenceReady });
    renderSectorEvidence(documentRef, root, host, evidence);
    return;
  }
  // 1주 first when the rotation artifact carries it, else 1개월, else the day.
  const mode = sectorPeriodMode(allItems, screenerRows, root?._aioSectorPeriod);
  ensureSectorPeriodTabs(documentRef, root, store, route, mode, { evidenceReady });
  if (host.dataset.metric) { delete host.dataset.metric; delete host.dataset.session; delete host.dataset.dates; writeSectorCardChip(documentRef, root); }
  // SPY over the same window: the screener's SPY row, only when it closed on the rotation's session.
  const close = usCloseSession(root);
  const { period, spy, rows: ranked } = rankSectorPeriod(viewItems(allItems, view), screenerRows, mode, { close });
  // The bar badge reads the same banded zone as the scatter — a point within ±band of 100 is 경계 here too.
  const rows = ranked.map((row) => ({ ...row, label: themeItemLabel(root, row.item), quadrant: zoneKey(root, row.item) || 'neutral' }));
  host.replaceChildren();
  // The bars are the verdict card's second tab, so with no return yet the tab says so instead of hiding a section.
  if (!rows.length || !rows.some((row) => row.pct != null)) {
    const empty = documentRef.createElement('div');
    empty.textContent = '섹터 성과 데이터 수신 대기';
    empty.className = 'thp-perf-empty';
    host.appendChild(empty);
    return;
  }
  const maxAbs = Math.max(0.5, ...rows.map((row) => Math.abs(row.pct ?? 0)));
  // v58.79 (layout over captions): the close date is the card head's chip; the column rule (right %p = SPY over the same
  // period, — = no value) is the bars' hover.
  host.title = `${period[1]} 수익률${close ? `, ${shortSession(close)} 미국 종가 기준` : ''}${spy != null ? `, 오른쪽 %p = 같은 기간 SPY(${signedText(spy, 2)}%) 대비` : ', SPY 같은 기간 값 대기'}, 값이 없는 섹터는 —, 오른쪽 끝 = 약 50거래일 회전 단계`;
  const colors = { Leading: 'var(--color-text-success)', Improving: 'var(--color-text-secondary)', Weakening: 'var(--color-text-secondary)', Lagging: 'var(--color-text-warning)' }; // The scatter's quadrant colours
  rows.forEach((row) => {
    const line = documentRef.createElement('div');
    line.dataset.themePerformanceRow = row.symbol;
    line.className = 'thp-perf-row';
    const symbol = documentRef.createElement('span');
    symbol.textContent = row.symbol;
    symbol.className = 'thp-perf-symbol';
    const label = documentRef.createElement('span');
    label.textContent = row.label;
    label.className = 'thp-perf-label';
    const track = documentRef.createElement('span');
    track.className = 'thp-perf-track';
    const zero = documentRef.createElement('span');
    zero.className = 'thp-perf-zero';
    track.appendChild(zero);
    if (row.pct != null) {
      const bar = documentRef.createElement('span');
      const width = `${Math.abs(row.pct) / maxAbs * 45}%`;
      const dir = directionOf(row.pct, mode === '1d' || mode === '1w' ? 2 : 1);
      bar.className = `thp-perf-bar${dir === 'up' ? ' thp-perf-bar--up' : dir === 'down' ? ' thp-perf-bar--down' : ''}`;
      bar.style.marginLeft = dir === 'down' ? `calc(50% - ${width})` : '50%';
      bar.style.width = width;
      track.appendChild(bar);
    }
    const value = documentRef.createElement('span');
    value.textContent = row.pct == null ? '—' : `${signedText(row.pct, mode === '1d' || mode === '1w' ? 2 : 1)}%`;
    value.className = 'thp-perf-value';
    value.style.color = dirColor(row.pct, mode === '1d' || mode === '1w' ? 2 : 1); // Colour follows the printed digits
    const vsSpy = documentRef.createElement('span');
    vsSpy.textContent = row.vsSpy == null ? '' : `${signedText(row.vsSpy, 1)}%p`;
    vsSpy.className = 'thp-perf-vs';
    if (row.vsSpy != null) vsSpy.title = `${period[1]} SPY 대비 ${signedText(row.vsSpy, 2)}%p`;
    const badge = documentRef.createElement('span');
    // run-2 (F12): "선도" beside the day's worst move read as a contradiction; the badge is the ~50-session
    // rotation stage, not this period's move, so it says so.
    const quadrantWord = RRG_QUADRANT_WORDS[row.quadrant];
    badge.textContent = row.pct == null ? '대기' : (row.quadrant === 'Border' ? RRG_BORDER_LABEL : quadrantWord ? `50일 ${quadrantWord}` : '중립');
    if (quadrantWord) badge.title = `약 50거래일 상대강도 회전 단계 — 위 막대(${period[1]})와 다른 기간입니다`;
    badge.className = 'thp-perf-badge';
    badge.style.color = row.pct == null ? 'var(--color-text-secondary)' : colors[row.quadrant] || 'var(--color-text-secondary)';
    line.append(symbol, label, track, value, vsSpy, badge);
    host.appendChild(line);
  });
}

// The table's inputs carry three dates, each printed under it: the S&P 500 members on the screener's US factor session,
// each sector ETF's settled quadrant on the rotation artifact's session, and the sector revisions on the consensus date.
export function sectorEvidenceOf(root, store, items) {
  const screener = store?.getState?.()?.screener;
  const weights = screener?.metadata?.indexWeights;
  if (!Array.isArray(weights?.rows)) return null;
  let earnings = null;
  try { earnings = marketInterpretation(root, { store }).indexEarnings || null; } catch (_) { earnings = null; }
  const symbolOf = (item) => String(item?.symbol || item?.id || '').toUpperCase();
  const evidence = buildSectorEvidence({ weights, rows: screener?.rows || [], session: screener?.metadata?.factorSessionDateByMarket?.US || null,
    quadrants: Object.fromEntries(items.map((item) => [symbolOf(item), zoneKey(root, item) || null])), revisions: earnings?.available ? earnings.sectors : null });
  const labels = new Map(items.map((item) => [symbolOf(item), themeItemLabel(root, item)]));
  return { ...evidence, labels, rotationSession: usCloseSession(root), revisionsAsOf: earnings?.available ? earnings.asOf : null };
}

/**
 * The sector table's reading: which sectors ran ahead of and behind the index over the month (names only) and what the
 * index-wide 52-week extremes add — many members near their highs under a pressed index means the many hold while a few
 * large names press it. Two sentences, at most two figures. '' without the 1-month gaps.
 */
export function sectorEvidenceRead(evidence) {
  const label = (row) => evidence.labels?.get?.(row.symbol) || row.label;
  const ranked = (evidence?.sectors || []).filter((row) => row.rel1m != null).sort((a, b) => b.rel1m - a.rel1m);
  if (ranked.length < 4) return '';
  const first = `1개월로 보면 ${withSubjectParticle(ranked.slice(0, 2).map(label).join('·'))} 지수보다 강하고 ${withSubjectParticle(ranked.slice(-2).reverse().map(label).join('·'))} 약합니다.`;
  const total = evidence.total || {};
  const { nearRatio, nearMin } = RULES.faces;
  const second = Number.isFinite(total.near) && Number.isFinite(total.low) && total.near >= total.low * nearRatio && total.near >= nearMin
    ? `52주 고점 가까이 있는 종목이 ${total.near}개로 저점 근처(${total.low}개)보다 훨씬 많아, 지수가 눌려도 많은 종목은 버티고 있습니다.`
    : Number.isFinite(total.near) && Number.isFinite(total.low) && total.low >= total.near * nearRatio && total.low >= nearMin
      ? `52주 저점 가까이 있는 종목이 ${total.low}개로 고점 근처(${total.near}개)보다 훨씬 많아, 약세가 넓게 퍼져 있습니다.` : '';
  return [first, second].filter(Boolean).join(' ');
}

// The 11 sectors × the evidence beside price, one table (components/evidence-table.js): the whole index's near-low /
// near-high counts as one two-sided bar above it (low left, high right).
export function renderSectorEvidence(documentRef, root, host, evidence) {
  host.replaceChildren();
  host.dataset.metric = EVIDENCE_TAB[0];
  if (evidence.session) host.dataset.session = evidence.session; else delete host.dataset.session;
  // Different observation days on one row: each column group's own date is the as-of chip's hover (writeSectorCardChip).
  host.dataset.dates = [evidence.session && `종목 비율·1개월 ${shortSession(evidence.session)} 종가`, evidence.rotationSession && `회전 ${shortSession(evidence.rotationSession)} 종가`, evidence.revisionsAsOf && `추정 ${shortSession(evidence.revisionsAsOf)}`].filter(Boolean).join(' · ');
  const { total } = evidence;
  const head = el(documentRef, 'p', null, 'thp-perf-basis');
  head.append(el(documentRef, 'span', `52주 저점 근처 ${total.low} · 고점 근처 ${total.near} / ${total.measured}종목 `));
  if (total.share != null) head.prepend(extremesTrack(documentRef, total, 100));
  const region = evidenceTable(documentRef, evidence.sectors, { quadrant: true, rowKey: (row) => row.symbol, ariaLabel: '섹터별 가격 밖의 근거 표, 가로 스크롤',
    nameOf: (row) => `${row.symbol} ${evidence.labels.get(row.symbol) || row.label}` });
  host.title = evidenceMethodText(evidence.minMeasured, 'S&P 500 구성 종목', '섹터 ETF − SPY');
  const read = sectorEvidenceRead(evidence);
  host.append(...(read ? [el(documentRef, 'p', read, 'flow-lead thp-sector-read')] : []), head, region);
  writeSectorCardChip(documentRef, root);
}

export function resolveThemeDetailId(root, item) {
  const theme = themeDefinitionOf(root, item);
  return theme?.id ? String(theme.id) : null;
}

export function themeDetailDeepLink(hash, root) {
  // One parser with the boot route (src/ui/navigation/theme-detail.js); a retired id opens the plain list.
  const ids = Array.isArray(root?.THEME_MAP) ? root.THEME_MAP.map((theme) => String(theme?.id || '')) : null;
  return legacyThemeDetailTarget(hash, ids);
}

export function createChip(documentRef, item, root) {
  const detailId = resolveThemeDetailId(root, item);
  const chip = documentRef.createElement(detailId ? 'button' : 'span');
  const pct = finite(item?.pct);
  const symbol = String(item?.symbol || item?.id || '');
  const label = themeItemLabel(root, item) || symbol;
  chip.dataset.themeSymbol = symbol;
  // LC-54: 상세 제공 여부를 데이터 계약으로 드러낸다 — 읽기 전용 칩과 상세 버튼이
  // 같은 외형이면 사용자가 눌러도 아무 일도 없는 이유를 알 수 없다.
  chip.dataset.detailAvailability = detailId ? 'available' : 'summary-only';
  // The quadrant says where a sector stands on relative strength; the period return is a separate number.
  // Only the return is coloured, so a lagging sector that rose today no longer reads as a green chip in 후행.
  chip.textContent = `${symbol} ${label}`;
  if (pct != null) {
    const change = documentRef.createElement('span');
    change.textContent = ` ${signedText(pct, 2)}%`;
    change.dataset.quoteSym = symbol; // a quote tick repaints this cell only (themes.js paintThemeQuotes)
    change.dataset.quotePrefix = ' ';
    change.style.color = dirColor(pct, 2);
    chip.append(change);
  }
  // A 경계 chip names the quadrants it sits between; a chip whose last five sessions of relative strength ran
  // against its quadrant says so (rrgRecentReading), so 선도 is never read as "still strengthening" during a break.
  const reading = item?.rrgReading || null;
  if (reading?.border || reading?.reversal) {
    chip.dataset.rrgReading = reading.label;
    const note = documentRef.createElement('span');
    note.textContent = `${reading.border ? `, ${reading.between} 사이` : ''}${item.recentReversal ? `, 최근 5거래일 ${item.recentReversal}` : ''}`;
    note.style.color = 'var(--color-text-secondary)';
    chip.append(note);
  }
  chip.className = detailId ? 'thp-chip thp-chip--detail' : 'thp-chip'; // The dashed border marks summary-only; opacity dropped the % below 4.5:1
  if (detailId) {
    chip.type = 'button';
    chip.dataset.action = 'showThemeDetail';
    chip.dataset.arg = detailId;
    chip.dataset.passEl = '1';
    chip.setAttribute('aria-label', `${chip.textContent} — 테마 상세 열기`); // The name starts with the visible text
    chip.title = '테마 상세 열기';
  } else {
    // Codex browser audit H23: the leading sector (e.g. XLK) ended the "which sector → why → which company" path.
    // A summary-only sector now takes the reader to the sub-theme ranking, where its themes and names are listed.
    chip.setAttribute('role', 'button');
    chip.tabIndex = 0;
    chip.style.cursor = 'pointer';
    chip.setAttribute('aria-label', `${chip.textContent} — 상세 패널 없음, 세부 테마 순위로 이동`);
    chip.title = '세부 테마 순위로 이동';
    const jump = () => documentRef.getElementById('theme-strength-board')?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    chip.addEventListener('click', jump);
    chip.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); jump(); } });
  }
  return chip;
}

/**
 * The 요약 head when no day sentence leads: which sectors lead the index, which are losing pace, and what the count of
 * leaders says (narrow or broad). '' without a leading or improving sector.
 */
export function rotationQuadrantHead(root, groups, total) {
  const names = (key) => (groups.get(key) || []).filter((item) => item?.referenceOnly !== true).map((item) => themeItemLabel(root, item)).filter(Boolean);
  const ahead = names('Leading'), catching = names('Improving');
  if ((!ahead.length && !catching.length) || !total) return '';
  const fading = names('Weakening').slice(0, 2);
  if (!ahead.length) return `지수보다 앞선 섹터는 없습니다. 따라잡는 쪽은 ${catching.slice(0, 3).join('·')}이고, 그 섹터가 지수를 앞서는지가 다음 확인할 것입니다.`;
  // The leading sectors are the head (HEAD_MAX_CHARS); the fading ones open the sentence after it.
  const first = `지수보다 앞선 섹터는 ${ahead.slice(0, 3).join('·')}입니다.${fading.length ? ` 힘이 빠지는 쪽은 ${fading.join('·')}입니다.` : ''}`;
  // Why (who leads the rise) and what next (whether the catching-up sectors join), without another figure.
  const next = catching.length ? ` 따라잡는 ${withSubjectParticle(catching.slice(0, 2).join('·'))} 앞선 쪽에 합류하는지가 다음 확인할 것입니다.` : ' 앞선 섹터가 늘어나는지가 다음 확인할 것입니다.';
  const second = ahead.length * 3 <= total
    ? `앞선 섹터가 ${total}개 중 ${ahead.length}개뿐이라 오름세를 일부 업종이 주도하는 쪽입니다.`
    : `${total}개 중 ${ahead.length}개가 앞서 오름세가 여러 업종에 퍼져 있습니다.`;
  return `${first} ${second}${next}`;
}

export function renderThemes({ documentRef, root, store, route }) {
  if (route !== 'themes') return;
  const container = documentRef?.getElementById('rrg-quadrant-cards');
  if (!container) return;
  const items = viewItems(selectThemesItems(store?.getState?.() || {}), activeView(root));
  const groups = new Map(QUADRANTS.map((quadrant) => [quadrant.key, []]));
  items.forEach((item) => {
    const quadrant = String(item?.quadrant || 'unknown');
    if (groups.has(quadrant) && quadrant !== 'Border' && finite(item?.rsRatio) != null && finite(item?.rsMomentum) != null) {
      // The neutral band (경계) and the five-session reversal travel with the item to the chip and the verdict line.
      const reading = readingOf(root, item);
      const reversal = reading?.reversal ? `상대강도 ${signedText(reading.check.change, 1)}% ${reading.reversal === 'fell' ? '반락' : '반등'}` : null;
      groups.get(reading?.border ? 'Border' : (reading?.quadrant || quadrant)).push({ ...item, rrgReading: reading, recentReversal: reversal });
    }
  });
  groups.forEach((group) => group.sort((a, b) => (finite(b?.pct) ?? -Infinity) - (finite(a?.pct) ?? -Infinity)));
  const classifiedCount = [...groups.values()].reduce((count, group) => count + group.length, 0);
  container.replaceChildren();
  // LC-54: 한 눈에 상세 제공/요약 전용 범위를 말한다 — 점선 칩은 상세가 없다.
  const detailCount = items.filter((item) => resolveThemeDetailId(root, item)).length;
  const legend = documentRef.createElement('div');
  legend.dataset.themeDetailLegend = 'true';
  // Codex browser audit H22: the quadrant and the chip return answer different windows; the legend says which.
  // The quadrant definition is the fold's method note (rrg-method-note); the legend keeps only the chip facts.
  legend.textContent = `칩 옆 % = 1일 등락률로, 사분면(가로 50일 평균 대비, 세로 10거래일 전 대비)과 별개라 후행 섹터가 그날은 올랐을 수 있습니다. '최근 5거래일 상대강도'는 그 주 움직임이 평소 1주 움직임의 2배를 넘게 사분면과 반대일 때만 붙습니다. 실선 칩 ${detailCount}개는 테마 상세, 점선 칩 ${Math.max(0, items.length - detailCount)}개는 세부 테마 순위로 연결됩니다.`;
  legend.className = 'thp-quadrant-legend';
  if (classifiedCount) container.appendChild(legend); // No quadrant legend over an empty quadrant area
  const appendUnclassified = () => {
    const pending = items.filter((item) => !groups.has(String(item?.quadrant || 'unknown')) || String(item?.quadrant) === 'Border' || finite(item?.rsRatio) == null || finite(item?.rsMomentum) == null);
    if (!pending.length) return;
    const catalog = documentRef.createElement('section');
    catalog.className = 'thp-quadrant-catalog';
    catalog.setAttribute('aria-label', '회전 지표 미수신 테마 목록');
    pending.forEach((item) => catalog.appendChild(createChip(documentRef, item, root)));
    container.appendChild(catalog);
  };
  // With no sector judged, the page shows one status line (the verdict) instead of empty quadrants and
  // hides the dead view tabs. The sector chips stay as a flat row: they are the page's entry to each theme's detail.
  // The scatter (rrg-chart-block) is the section's visual and hides with nothing to plot; the chips then sit in
  // the fold, opened once so the entry stays visible (a reader's own close is kept), and closed again once quadrants exist.
  const chartBlock = documentRef.getElementById('rrg-chart-block');
  const fold = documentRef.getElementById('rrg-quadrant-fold');
  const foldSummary = fold?.querySelector?.('summary');
  const viewTabs = documentRef.getElementById('rrg-view-tabs');
  if (!classifiedCount) {
    if (chartBlock) chartBlock.hidden = true;
    if (foldSummary) foldSummary.textContent = '섹터 목록, 상대강도 판정 전';
    if (fold && !fold.dataset.aioAutoOpened) { fold.open = true; fold.dataset.aioAutoOpened = 'true'; }
    appendUnclassified();
    if (viewTabs) viewTabs.hidden = false; // The scope also drives the bars, so it stays without a judged sector
    const read = documentRef.getElementById('rrg-rotation-read');
    const close = usCloseSession(root);
    // Without a judged sector the head points at the blocks that do read the day; the wait itself is no face sentence.
    if (read && !('rotationDay' in read.dataset)) { read.textContent = `${close ? `${shortSession(close)} 종가까지 ` : ''}테마 흐름은 아래 S&P 500 지도와 세부 테마 순위에 있습니다.`; read.dataset.headline = ''; }
    return;
  }
  if (chartBlock) chartBlock.hidden = false;
  if (foldSummary) foldSummary.textContent = '사분면별 섹터';
  if (fold?.dataset.aioAutoOpened) { fold.open = false; delete fold.dataset.aioAutoOpened; }
  if (viewTabs) viewTabs.hidden = false;

  QUADRANTS.forEach((quadrant) => {
    if (quadrant.optional && !(groups.get(quadrant.key) || []).length) return; // 경계 card only when something sits on the band
    const card = documentRef.createElement('section');
    card.dataset.themeQuadrant = quadrant.key;
    card.className = 'thp-quadrant-card';
    const heading = documentRef.createElement('div');
    heading.textContent = quadrant.label;
    heading.className = 'thp-quadrant-heading';
    const note = documentRef.createElement('div');
    note.textContent = quadrant.note;
    note.className = 'thp-quadrant-note';
    card.append(heading, note);
    const chips = documentRef.createElement('div');
    chips.className = 'thp-quadrant-chips';
    const group = groups.get(quadrant.key) || [];
    if (group.length) group.forEach((item) => chips.appendChild(createChip(documentRef, item, root)));
    else {
      const empty = documentRef.createElement('span');
      empty.textContent = '해당 섹터 없음';
      empty.className = 'thp-quadrant-empty';
      chips.appendChild(empty);
    }
    card.appendChild(chips);
    container.appendChild(card);
  });
  appendUnclassified();
  // One reading of all four quadrants, tied to the 시장 상태 breadth axis.
  let revisions = null;
  try { revisions = marketInterpretation(root, { store }).indexEarnings?.sectors || null; } catch (_) { revisions = null; }
  const flow = rotationFlow({ groups: Object.fromEntries(groups), regime: readMarketRegime(root), revisions });
  const read = documentRef.getElementById('rrg-rotation-read');
  const detail = documentRef.getElementById('rrg-rotation-detail');
  // The head is the rotation block's day sentence (themes-rotation.js); this ~50-session reading heads only without it.
  const headed = !!read && 'rotationDay' in read.dataset;
  // Without the day sentence the head is the quadrants in two short sentences (two figures at most); the whole
  // ~50-session reading with its basis and counts then sits under the scatter.
  const quadHead = !headed ? rotationQuadrantHead(root, groups, classifiedCount) : '';
  if (read && !headed) { read.textContent = quadHead || flow.read; read.dataset.headline = ''; }
  if (detail) { detail.textContent = flow.read; detail.hidden = !headed && !quadHead; }
  renderNextSteps(documentRef, documentRef.getElementById('themes-next'), flow.next);
}
