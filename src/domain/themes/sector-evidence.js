// The evidence beside price, one row per group: the 11 sectors (S&P 500 members by GICS sector) and the 테마 screen's
// themes (their US members). Each row: the 1-month return against SPY, the share of members above their 20/50/200-day
// lines, the members near the 52-week high and near the low, and how many members' 4-week estimates were raised or cut
// (group-revisions.js — the stock page's rule, counted). A sector row also carries its ETF's ~50-session rotation
// quadrant. Facts, fixed state words and the price × estimates cell only — no rotation verdict: the quadrants alone do
// not establish a risk-on/off rotation (page-flow.js rotationFlow).
// Population and denominators: near-high.js (members on the US factor session, ten measured or the cell is empty).
import { NEAR_HIGH_MIN_MEASURED, NEAR_HIGH_PCT, SECTOR_ETF_GICS, extremesOf, gicsKeyOf, memberShare, sectorMembers } from './near-high.js';
import { relativeBand } from './recent-check.js';
import { groupRevisions } from './group-revisions.js';
import { median } from './theme-medians.js';
import { SECTOR_MIN_MEMBERS } from '../market/indices/index-earnings.js';
import { readRowNumber } from '../../data/contracts/screener.js';
import { CONSENSUS_NET_REVISION_FLOOR } from '../fundamental/consensus-limits.js';

/** The table's method note (its hover): population, floors and the two sides' rules. */
export const evidenceMethodText = (minMeasured, population, priceBasis) => `${population} 기준, 측정 ${minMeasured}종목 미만은 —. 고점 근처 = 52주 종가 고점의 ${NEAR_HIGH_PCT}% 안, 저점 근처 = 52주 저점(장중)에서 ${NEAR_HIGH_PCT}% 위 안. 1개월 지수 대비 = ${priceBasis}, ±${relativeBand('ret1m')}%p 안은 지수와 비슷. 4주 추정 = 종목마다 상향 − 하향 ${CONSENSUS_NET_REVISION_FLOOR}건 이상이면 그 방향, 측정 ${SECTOR_MIN_MEMBERS}종목 이상에서 상향 종목이 하향 종목보다 많으면 상향 우위`;

export const SECTOR_EVIDENCE_MODEL = 'sector-evidence.v2';
/** The moving-average windows read together: a line read alone hides which one gave way first. */
export const SECTOR_SMA_FIELDS = Object.freeze([['pctSma20', '20일선'], ['pctSma50', '50일선'], ['pctSma200', '200일선']]);
// Price side: the group's 1-month return less SPY's on the same close, beyond the shared ±1-month relative band
// (recent-check.js relativeBand, ≈4.3%p) — inside it the group moved with the index. A sector reads its ETF; a theme
// reads its members' median (ten measured, the shares' own floor).
export const PRICE_SIDE_WORDS = Object.freeze({ ahead: '지수보다 강함', inline: '지수와 비슷', behind: '지수보다 약함' });
// Estimates side: the group's members counted by their own revision direction (group-revisions.js, the stock page's rule).
// 'even' sits with 'down' on the not-raised side: a price lead while estimates stall is the cell the method names.
export const PRICE_ESTIMATE_WORDS = Object.freeze({ both: '가격·추정 함께 강함', price: '가격만 강함', estimates: '추정만 강함', neither: '가격·추정 함께 약함' });
/** The cells grouped by whether price and estimates point the same way. */
export const EVIDENCE_SIDES = Object.freeze({ same: Object.freeze({ word: '같은 쪽', cells: Object.freeze(['both', 'neither']) }), split: Object.freeze({ word: '엇갈림', cells: Object.freeze(['price', 'estimates']) }) });

/** 'ahead' · 'inline' · 'behind' for a 1-month gap to the index in %p, or null without one. */
export function priceSideOf(gap) {
  if (gap == null || !Number.isFinite(gap)) return null;
  const band = relativeBand('ret1m');
  return gap > band ? 'ahead' : gap < -band ? 'behind' : 'inline';
}

/** The price × estimates cell, or null when either side is unknown or the price moved with the index. */
export function priceEstimateCell(priceSide, dir) {
  if (!dir || (priceSide !== 'ahead' && priceSide !== 'behind')) return null;
  const raised = dir === 'up';
  return priceSide === 'ahead' ? (raised ? 'both' : 'price') : (raised ? 'estimates' : 'neither');
}

// One group's evidence on its members' rows (null = a listed member off the session) and its two sides.
function evidenceRow(rows, rel1m, revision) {
  const priceSide = priceSideOf(rel1m);
  return {
    listed: rows.length, rel1m, priceSide,
    sma: Object.fromEntries(SECTOR_SMA_FIELDS.map(([field]) => [field, memberShare(rows, field, (value) => value > 0)])),
    extremes: extremesOf(rows),
    revision: revision?.dir ? revision : null,
    cell: priceEstimateCell(priceSide, revision?.dir || null)
  };
}

const onSession = (rows, session) => new Map((Array.isArray(rows) ? rows : []).filter((row) => row?.sym && (!session || row.factorSessionDate === session)).map((row) => [String(row.sym).toUpperCase(), row]));
const ret1mOf = (row) => (row ? readRowNumber(row, 'ret1m', 'calculation') : null);

/**
 * @param {{ weights: object, rows: object[], session: string|null, quadrants?: Record<string,string>, revisions?: object[]|null }} input
 * quadrants: sector ETF → settled quadrant key ('Leading' … 'Border'), read on the rotation artifact's own session.
 * revisions: index-earnings.js sector rows, each with `count` (its members counted, group-revisions.js's rule); sectors
 * below its member floor are absent — an empty cell, never 하향.
 */
export function buildSectorEvidence({ weights = null, rows = [], session = null, quadrants = {}, revisions = null } = {}) {
  const groups = sectorMembers({ weights, rows, session });
  const etf = onSession(rows, session);
  const spy = ret1mOf(etf.get('SPY'));
  const revisionBySector = new Map((Array.isArray(revisions) ? revisions : []).filter((row) => row?.count?.dir).map((row) => [gicsKeyOf(row.sector), row.count]));
  const sectors = Object.entries(SECTOR_ETF_GICS).map(([symbol, gics]) => {
    const group = groups[gics];
    if (!group) return null;
    const own = ret1mOf(etf.get(symbol));
    return { symbol, sector: gics, label: group.label, quadrant: quadrants?.[symbol] || null,
      ...evidenceRow(group.rows, own != null && spy != null ? own - spy : null, revisionBySector.get(gics) || null) };
  }).filter(Boolean);
  return { model: SECTOR_EVIDENCE_MODEL, session, minMeasured: NEAR_HIGH_MIN_MEASURED, spyRet1m: spy, total: extremesOf(Object.values(groups).flatMap((group) => group.rows)), sectors };
}

/**
 * The same evidence per theme (the 테마 screen's THEME_MAP), on each theme's US members.
 * @param {{ themes: object[], rows: object[], session: string|null, consensus?: object|null, now?: number }} input
 * @returns {{ model, session, minMeasured, spyRet1m, revisionsAsOf, themes: object[] }}
 */
export function buildThemeEvidence({ themes = [], rows = [], session = null, consensus = null, now = Date.now() } = {}) {
  const current = onSession(rows, session);
  const spy = ret1mOf(current.get('SPY'));
  let revisionsAsOf = null;
  const list = (Array.isArray(themes) ? themes : []).map((theme) => {
    const symbols = [...new Set((theme?.subThemes || []).flatMap((sub) => sub?.tickers || []).map((sym) => String(sym).toUpperCase()))].filter((sym) => !/\.K[SQ]$/.test(sym));
    if (!theme?.id || !symbols.length) return null;
    const members = symbols.map((sym) => current.get(sym) || null);
    const own = median(members.map(ret1mOf), { minCount: NEAR_HIGH_MIN_MEASURED });
    const revision = consensus ? groupRevisions({ symbols, consensus, now, minMeasured: SECTOR_MIN_MEMBERS }) : null;
    if (revision?.dir && (!revisionsAsOf || revision.asOf > revisionsAsOf)) revisionsAsOf = revision.asOf;
    return { id: String(theme.id), label: theme.nameKr || theme.name || String(theme.id), ret1m: own, ...evidenceRow(members, own != null && spy != null ? own - spy : null, revision) };
  }).filter(Boolean);
  return { model: SECTOR_EVIDENCE_MODEL, session, minMeasured: NEAR_HIGH_MIN_MEASURED, spyRet1m: spy, revisionsAsOf, themes: list };
}

/**
 * The cells as [{ side: 'same'|'split', word, items: [[cellWord, names[]]] }] — the screen head's facts and the AI line's.
 * Only sides with a named group.
 */
export function evidenceSides(list = []) {
  return Object.entries(EVIDENCE_SIDES).map(([side, { word, cells }]) => ({ side, word,
    items: cells.map((cell) => [PRICE_ESTIMATE_WORDS[cell], list.filter((row) => row.cell === cell).map((row) => row.label)]).filter(([, names]) => names.length) }))
    .filter((part) => part.items.length);
}

/** The head line: '같은 쪽 — 가격·추정 함께 강함 기술·금융 · 엇갈림 — 가격만 강함 통신', or '' with no cell. */
export function evidenceHead(list = []) {
  return evidenceSides(list).map((part) => `${part.word} — ${part.items.map(([word, names]) => `${word} ${names.join('·')}`).join(', ')}`).join(' · ');
}

// The estimates are received on their own date (the consensus file's asOf), not on the price close, so both are named.
function factLine(title, list, session, revisionsAsOf = null) {
  const group = (words, keyOf) => Object.entries(words).map(([key, word]) => [word, list.filter((row) => keyOf(row) === key).map((row) => row.label)])
    .filter(([, names]) => names.length).map(([word, names]) => `${word} — ${names.join(', ')}`);
  const parts = [...group(PRICE_ESTIMATE_WORDS, (row) => row.cell), ...group({ ahead: `${PRICE_SIDE_WORDS.ahead}(추정 수정 자료 없음)`, behind: `${PRICE_SIDE_WORDS.behind}(추정 수정 자료 없음)` }, (row) => (row.cell ? null : row.priceSide))];
  return parts.length ? `${title}(규칙으로 정함, 1개월 S&P 500 대비 × 4주 이익 추정 상향·하향 종목${session ? `, ${session} 종가` : ''}${revisionsAsOf ? `, 추정 ${revisionsAsOf} 기준` : ''}): ${parts.join('; ')}` : '';
}

/**
 * The table's price × estimates cells as one AI fact line: each state word with its sectors; a sector whose estimates side
 * is unknown is named by its price side alone. '' when no sector moved away from the index.
 */
export const sectorEvidenceFactLine = (evidence) => factLine('섹터 근거', evidence?.sectors || [], evidence?.session, evidence?.revisionsAsOf || null);
/** The theme table's cells as one AI fact line, on buildThemeEvidence's result; '' when no theme moved away from the index. */
export const themeEvidenceFactLine = (evidence) => factLine('테마 근거', evidence?.themes || [], evidence?.session, evidence?.revisionsAsOf || null);
