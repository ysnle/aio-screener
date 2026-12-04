// The setup board on its three owning screens (technical/setup-board.js): 시장 폭's count tiles,
// 테마와 섹터's 테마 순위 tab (the theme evidence table, then the sector template bars), and the 스크리너's state cells and
// 돌파 대기 cards. Every piece renders only from computed inputs; a host with nothing computed stays hidden.
import { el } from './dom.js';
import { buildSetupBoard, setupOf, setupText, setupCandidates, earningsAhead } from '../../domain/technical/setup-board.js';
import { SETUP_STATE_WORDS, SETUP_REASON_WORDS, SETUP_BOARD_WORDS as W } from '../../domain/content/setup-board-words.js';
import { refreshSharedArtifact } from '../../data/shared-artifacts.js';
import { EARNINGS_CALENDAR } from '../../data/artifact-registry.js';
import { signedText } from '../../domain/shared/number.js';
import { shortDate } from '../../domain/content/date-labels.js';
import { buildThemeEvidence, evidenceHead, evidenceMethodText } from '../../domain/themes/sector-evidence.js';
import { evidenceTable } from './evidence-table.js';
import { CONSENSUS_KEY, requestConsensusEstimates } from '../../data/consensus-estimates.js';

const pct = (value, digits = 1) => (value == null ? '—' : signedText(value, digits, '%'));
const calendarOf = (root) => root?.[EARNINGS_CALENDAR.key] || null;

/** Loads the earnings calendar once per max age and repaints when a new copy arrives. */
export function requestSetupCalendar(root, onChange) {
  return refreshSharedArtifact(root, EARNINGS_CALENDAR).then(({ changed }) => { if (changed) onChange?.(); }).catch(() => {});
}

function hostOf(doc, id) {
  const host = doc?.getElementById?.(id);
  if (host) host.dataset.aioSetupBoardRenderer = 'native';
  return host || null;
}

function show(host, nodes) {
  host.replaceChildren(...nodes);
  host.hidden = !nodes.length;
}

function tile(doc, label, value, note) {
  const box = el(doc, 'div', null, 'setup-tile');
  box.append(el(doc, 'span', label, 'setup-tile__label'), el(doc, 'strong', value, 'setup-tile__value'), el(doc, 'span', note, 'setup-tile__note'));
  return box;
}

// ── 시장 폭 ─────────────────────────────────────────────────────────────

/**
 * 시장 폭: the three count tiles (#breadth-setup).
 * @param {{ documentRef: Document, rows: object[] }} input
 */
export function renderBreadthSetup({ documentRef: doc, rows }) {
  const tilesHost = hostOf(doc, 'breadth-setup');
  if (!tilesHost) return null;
  const board = buildSetupBoard(rows);
  const counts = board.counts;
  const nodes = [];
  if (counts) {
    const grid = el(doc, 'div', null, 'setup-tiles');
    grid.append(
      tile(doc, W.tiles.template, `${counts.template}`, `${W.tileNotes.template} · ${board.judged}개 중${board.carried ? ` · 이전 종가 ${board.carried}개 제외` : ''}`),
      tile(doc, W.tiles.base, `${counts.base}`, W.tileNotes.base),
      tile(doc, W.tiles.ready, `${counts.ready}`, W.tileNotes.ready)
    );
    const title = el(doc, 'h2', `${W.templateLabel} — ${board.asOf ? `${shortDate(board.asOf)} 종가` : '종가 기준'}`, 'breadth-group-title');
    title.dataset.indexLabel = W.indexLabel;
    nodes.push(title, grid);
  }
  show(tilesHost, nodes);
  return board;
}

// ── 테마와 섹터 ─────────────────────────────────────────────────────────

function sectorBars(doc, board) {
  const rows = board.sectors.filter((row) => row.template > 0);
  if (!rows.length) return null;
  const max = Math.max(...rows.map((row) => row.template));
  const box = el(doc, 'div', null, 'setup-sectors');
  box.append(el(doc, 'h3', W.sectorTitle, 'setup-block__title'), el(doc, 'p', W.sectorCaption, 'setup-block__caption'));
  for (const row of rows) {
    const line = el(doc, 'div', null, 'setup-sector');
    const name = el(doc, 'span', row.label, 'setup-sector__name');
    if (row.defensive) name.append(el(doc, 'span', W.defensive, 'setup-sector__tag'));
    const track = el(doc, 'span', null, 'setup-sector__track');
    const all = el(doc, 'span', null, 'setup-sector__all');
    all.style.width = `${(row.template / max) * 100}%`;
    const based = el(doc, 'span', null, 'setup-sector__base');
    based.style.width = `${(row.base / max) * 100}%`;
    track.append(all, based);
    line.append(name, track, el(doc, 'span', `${row.base} / ${row.template}`, 'setup-sector__count'));
    line.title = `${row.label}: 판정 ${row.judged}개 중 템플릿 통과 ${row.template}개, 그중 베이스 완성 ${row.base}개`;
    box.append(line);
  }
  return box;
}

// The theme evidence table — the sector table's function on each theme's US members (sector-evidence.js
// buildThemeEvidence). It replaced the one-theme 200-day tile grid: the 200일선 위 column answers that question for every
// theme at once, beside price and estimates.
function themeEvidenceBlock(doc, root, rows) {
  const session = root?.AIO_ARCH?.getScreenerState?.('metadata.factorSessionDateByMarket')?.US || null;
  const evidence = buildThemeEvidence({ themes: root?.THEME_MAP || [], rows, session, consensus: root?.[CONSENSUS_KEY] || null });
  if (!evidence.themes.some((row) => row.extremes.share != null)) return null;
  const box = el(doc, 'div', null, 'setup-theme');
  box.title = evidenceMethodText(evidence.minMeasured, '테마별 미국 구성 종목', '구성 종목 1개월 중앙값 − SPY');
  const head = evidenceHead(evidence.themes);
  const dates = [session && `${shortDate(session)} 종가`, evidence.revisionsAsOf && `추정 ${shortDate(evidence.revisionsAsOf)}`].filter(Boolean).join(' · ');
  box.append(el(doc, 'h3', `테마 근거${dates ? ` — ${dates}` : ''}`, 'setup-block__title'), ...(head ? [el(doc, 'p', head, 'setup-block__caption')] : []),
    evidenceTable(doc, evidence.themes, { rowKey: (row) => row.id, nameOf: (row) => row.label, ariaLabel: '테마별 가격 밖의 근거 표, 가로 스크롤' }));
  return box;
}

/**
 * 테마와 섹터 › 테마 순위: the theme evidence table and the sector template bars (#themes-setup-board).
 * @param {{ documentRef: Document, root: object, rows: object[] }} input
 */
export function renderThemesSetup({ documentRef: doc, root, rows }) {
  const host = hostOf(doc, 'themes-setup-board');
  if (!host) return null;
  host.setAttribute('aria-label', '테마 근거와 업종별 템플릿 통과');
  if (root && !root[CONSENSUS_KEY]) requestConsensusEstimates(root, () => renderThemesSetup({ documentRef: doc, root, rows }));
  const board = buildSetupBoard(rows);
  show(host, [themeEvidenceBlock(doc, root, rows), sectorBars(doc, board)].filter(Boolean));
  return board;
}

// ── 스크리너 ───────────────────────────────────────────────────────────

export const SETUP_COLUMN_KEYS = new Set(['setupState', 'contractions', 'setupReasons', 'earningsAhead']);

function statePill(doc, setup) {
  const word = SETUP_STATE_WORDS[setup.state] || `${setup.met}/8`;
  const node = el(doc, 'span', word, `setup-pill is-${setup.state}`);
  node.title = setupText(setup);
  return node;
}

const depthsText = (setup) => (setup.depths?.length ? `${setup.depths.map((depth) => Math.round(depth)).join(' → ')}%` : null);

/** A cell of the 후보 상태 columns, or null for any other key. */
export function setupColumnContent(doc, row, key, { root = globalThis } = {}) {
  if (!SETUP_COLUMN_KEYS.has(key)) return null;
  const setup = setupOf(row);
  const muted = (text, title) => { const node = el(doc, 'span', text, 'setup-cell is-muted'); if (title) node.title = title; return node; };
  if (key === 'setupState') return setup.state ? statePill(doc, setup) : muted('—', W.waiting);
  if (key === 'contractions') {
    const text = depthsText(setup);
    if (!text) return muted('—', '유효한 수축 구조가 없거나 자료 수집 중');
    const node = el(doc, 'span', text, 'setup-cell');
    node.title = `수축 폭(오래된 순)${setup.volumeRatio != null ? `, 베이스 후반 거래량 ${setup.volumeRatio.toFixed(2)}배` : ''}`;
    return node;
  }
  if (key === 'setupReasons') {
    if (!setup.state) return muted('—', W.waiting);
    return setup.reasons.length ? el(doc, 'span', setup.reasons.map((id) => SETUP_REASON_WORDS[id]).join(', '), 'setup-cell setup-reasons') : muted('—');
  }
  const next = earningsAhead(calendarOf(root), row?.sym || row?.symbol);
  if (!next) return muted('—', '실적 일정 자료에 다음 발표가 없음');
  const node = el(doc, 'span', `${shortDate(next.date)} D-${next.days}`, `setup-cell${next.soon ? ' setup-earnings is-soon' : ''}`);
  node.title = `다음 실적 발표 ${next.date}`;
  return node;
}

/**
 * 스크리너: the 돌파 대기 candidates (#scr-setup-cards), nearest the pivot first, as one compact table under the ranking
 * table (one row per candidate, not a card of five label/number lines; a phone reads them as card rows, setup-board.css).
 * @param {{ documentRef: Document, root: object, rows: object[], rsPercentiles?: Map, onOpen?: (symbol:string) => void }} input
 */
export function renderSetupCards({ documentRef: doc, root, rows, rsPercentiles = null, onOpen = null }) {
  const host = hostOf(doc, 'scr-setup-cards');
  if (!host) return null;
  const board = buildSetupBoard(rows);
  const ready = setupCandidates(board, 'ready').slice(0, 6);
  const bySymbol = new Map((rows || []).map((row) => [String(row?.sym || row?.symbol || '').toUpperCase(), row]));
  const calendar = calendarOf(root);
  const columns = ['종목', W.pivot, W.stop, 'RS', W.contractions, W.volume, W.earnings];
  const table = el(doc, 'table', null, 'setup-table');
  const head = el(doc, 'tr');
  for (const label of columns) { const th = el(doc, 'th', label); th.scope = 'col'; head.append(th); }
  const thead = el(doc, 'thead'), tbody = el(doc, 'tbody');
  thead.append(head);
  table.append(thead, tbody);
  for (const setup of ready) {
    const row = bySymbol.get(setup.symbol);
    const tr = el(doc, 'tr');
    const name = el(doc, 'th', null, 'setup-table__sym');
    name.scope = 'row';
    const sym = el(doc, onOpen ? 'button' : 'span', setup.symbol, onOpen ? 'flow-next-link' : null);
    if (onOpen) { sym.type = 'button'; sym.dataset.symbol = setup.symbol; sym.addEventListener('click', () => onOpen(setup.symbol)); }
    name.append(sym, el(doc, 'span', row?.industry || row?.sector || '', 'setup-table__industry'));
    tr.append(name);
    const rs = rsPercentiles?.get?.(setup.symbol)?.rs6m;
    const next = earningsAhead(calendar, setup.symbol);
    const cells = [pct(setup.pivotPct), setup.stopPct != null ? pct(-setup.stopPct) : '—', rs != null ? String(rs) : '—', depthsText(setup) || '—',
      setup.volumeRatio != null ? `${setup.volumeRatio.toFixed(2)}배` : '—', next ? `${shortDate(next.date)} D-${next.days}` : '—'];
    cells.forEach((text, i) => { const td = el(doc, 'td', text, i === 5 && next?.soon ? 'setup-earnings is-soon' : null); td.dataset.label = columns[i + 1]; tr.append(td); });
    tbody.append(tr);
  }
  const nodes = ready.length ? [Object.assign(el(doc, 'h2', `${W.candidatesTitle} ${ready.length}`, 'setup-block__title'), { title: W.candidatesCaption }), table] : [];
  // Under the ranking table: the candidates are a narrower question than the ranking itself.
  const tableEnd = doc.querySelector?.('#scr-tab-ranking .scr-split');
  if (tableEnd && host.previousElementSibling !== tableEnd) tableEnd.after(host);
  show(host, nodes);
  if (calendar == null && ready.length) requestSetupCalendar(root, () => renderSetupCards({ documentRef: doc, root, rows, rsPercentiles, onOpen }));
  return ready;
}

