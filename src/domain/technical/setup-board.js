// The setup board: every screener row placed on one ladder — 돌파 대기 ⊂ 베이스 완성 ⊂ 템플릿 통과 ⊂ n/8 — with the
// trend template's own checks (trend-template.js, the chart's definition) read from the row's published distances, the
// reasons a row falls short, its distance to the pivot and its stop width. The aggregates serve three screens: the
// universe counts (시장 폭), the per-sector counts and the theme 200-day tiles (테마와 섹터), and the
// per-row state (스크리너). Built once per rows array (the screener slice replaces the array on each load).
// A row whose template inputs are not all published has no state: unknown is never counted as unmet.
import { trendTemplateFromDistances } from './trend-template.js';
import { readNumber as finite } from '../shared/number.js';
import { readRowNumber } from '../../data/contracts/screener.js';
import { screenerMarket } from '../instruments/listing-market.js';
import { normalizeSectorKey, sectorLabel } from '../screener/sector-label.js';
import { nextEarningsFor } from '../fundamental/earnings-schedule.js';
import { dateInTimezone } from '../market/session/market-calendar.js';
import { SETUP_STATE_WORDS, SETUP_REASON_WORDS, SETUP_BOARD_WORDS } from '../content/setup-board-words.js';

// 돌파 대기: within pivotWithinPct below the pivot and a stop width (the last pullback, pivot to its low) of at most
// maxStopPct. dryVolumeRatio is the producer's own 'volume drying' line (later half of the base ÷ earlier half).
export const SETUP_RULES = Object.freeze({ pivotWithinPct: 5, maxStopPct: 8, dryVolumeRatio: 0.85, earningsWarnDays: 14, nearBandPct: -10, midBandPct: -30 });
export const SETUP_LADDER = Object.freeze(['ready', 'base', 'template', 'partial']);
// Sectors that hold up in a falling market, tagged on the sector bars.
export const DEFENSIVE_SECTORS = Object.freeze(['Healthcare', 'Consumer Defensive', 'Utilities']);

// The last completed close on the VCP pivot's own series. dollarVolume ÷ lastVolume is that raw close (both from the
// same bar in price-factors); a non-USD listing falls back to the valuation close in its own currency. Only the
// percentage is shown — no price is republished.
function lastCloseOf(row) {
  const currency = String(row?.instrumentRef?.currency || row?.currency || '').trim().toUpperCase();
  const dollarVolume = finite(row?.dollarVolume);
  const lastVolume = finite(row?.lastVolume);
  if (currency === 'USD' && !row?.dollarVolumeFx && dollarVolume > 0 && lastVolume > 0) return dollarVolume / lastVolume;
  const valuation = finite(row?._valuationPePrice ?? row?._valuationPbPrice ?? row?._valuationPrice ?? row?.valuationPrice);
  return valuation > 0 ? valuation : null;
}
/** Last close ÷ VCP pivot − 1, %; null without a pivot or a close. */
export function pivotDistancePct(row) {
  const pivot = finite(row?.vcpPivot);
  const close = lastCloseOf(row);
  return pivot > 0 && close > 0 ? (close / pivot - 1) * 100 : null;
}

const benchmarkLabelOf = (row) => (/\.KQ$/i.test(String(row?.sym || row?.symbol || '')) ? 'KOSDAQ' : /\.KS$/i.test(String(row?.sym || row?.symbol || '')) ? 'KOSPI' : 'S&P 500');

/**
 * One row on the ladder: { symbol, state ('ready'|'base'|'template'|'partial'|null), met, unknown, checks, reasons (ids of
 * SETUP_REASON_WORDS), pivotPct, stopPct, depths, volumeRatio, baseVolumeRatio, pctSma200 }.
 * volumeRatio is the last session's volume over its 20-session mean (rvol20: the 거래량 column and the "평소보다 많아"
 * reading); baseVolumeRatio is the VCP base's later half over its earlier half (vcpVolumeRatio: the drying check).
 */
export function rowSetup(row) {
  // Registered fields go through their readiness: a value the producer marked unusable is unknown here, not a check.
  const value = (key) => readRowNumber(row, key, 'calculation');
  const ret6m = value('ret6m');
  const bench = value('rsBenchmarkRet6m');
  const pctSma200 = value('pctSma200');
  const checks = trendTemplateFromDistances({
    pctSma50: value('pctSma50'), pctSma150: value('pctSma150'), pctSma200,
    sma200Rise21Pct: value('sma200Rise21Pct'), pctFrom52wLow: value('pctFrom52wLow'), pctFrom52wHigh: value('pctFrom52wHigh'),
    rs6m: ret6m != null && bench != null ? ret6m - bench : null
  }, { benchmarkLabel: benchmarkLabelOf(row) });
  const met = checks.filter((check) => check.ok === true).length;
  const unknown = checks.filter((check) => check.ok == null).length;
  const depths = Array.isArray(row?.vcpDepths) && row.vcpDepths.length ? row.vcpDepths.filter((depth) => finite(depth) != null) : null;
  const stopPct = depths?.length ? depths[depths.length - 1] : null;
  const volumeRatio = value('rvol20');
  const baseVolumeRatio = finite(row?.vcpVolumeRatio);
  const pivotPct = pivotDistancePct(row);
  const base = { symbol: String(row?.sym || row?.symbol || '').toUpperCase(), met, unknown, checks, pivotPct, stopPct, depths, volumeRatio, baseVolumeRatio, pctSma200 };
  if (unknown) return Object.freeze({ ...base, state: null, reasons: Object.freeze(checks.filter((check) => check.ok === false).map((check) => check.id)) });
  const reasons = checks.filter((check) => check.ok === false).map((check) => check.id);
  let state = 'partial';
  if (met === checks.length) {
    state = 'template';
    if (finite(row?.vcpPivot) == null) reasons.push('noBase');
    else if (pivotPct != null && pivotPct > 0) reasons.push('abovePivot');
    else if (pivotPct != null) {
      state = 'base';
      if (pivotPct < -SETUP_RULES.pivotWithinPct) reasons.push('farFromPivot');
      if (stopPct != null && stopPct > SETUP_RULES.maxStopPct) reasons.push('stopWide');
      if (!reasons.length && stopPct != null) state = 'ready';
    }
    if (baseVolumeRatio != null && baseVolumeRatio >= SETUP_RULES.dryVolumeRatio) reasons.push('volumeNotDry');
  }
  return Object.freeze({ ...base, state, reasons: Object.freeze(reasons) });
}

// Screener rows are replaced, never edited in place, so a row object's setup is computed once.
const rowSetups = new WeakMap();
/** rowSetup, once per row object. */
export function setupOf(row) {
  if (!row || typeof row !== 'object') return rowSetup(row);
  if (!rowSetups.has(row)) rowSetups.set(row, rowSetup(row));
  return rowSetups.get(row);
}
/** One row's setup in words: checks met, its rung when it has one, what it falls short on. null while a check is unknown. */
export function setupText(setup) {
  if (!setup?.state) return null;
  const rung = SETUP_STATE_WORDS[setup.state];
  return `${SETUP_BOARD_WORDS.templateLabel} ${setup.met}/${setup.checks.length} 충족${rung ? ` · ${rung}` : ''}${setup.reasons.length ? ` — ${setup.reasons.map((id) => SETUP_REASON_WORDS[id]).join(', ')}` : ''}`;
}
/** A sort value for the ladder: higher rungs first, then more checks met; null without a state. */
export function setupSortValue(row) {
  const setup = setupOf(row);
  return setup.state ? (SETUP_LADDER.length - SETUP_LADDER.indexOf(setup.state)) * 10 + setup.met : null;
}

/** The 200-day band of a row: 'template' (the whole template met), 'near' / 'mid' / 'far' by its 200-day distance. */
export function bandOf(setup) {
  if (!setup || setup.pctSma200 == null) return null;
  if (['ready', 'base', 'template'].includes(setup.state)) return 'template';
  return setup.pctSma200 >= SETUP_RULES.nearBandPct ? 'near' : setup.pctSma200 >= SETUP_RULES.midBandPct ? 'mid' : 'far';
}

const atLeast = (state, floor) => SETUP_LADDER.indexOf(state) >= 0 && SETUP_LADDER.indexOf(state) <= SETUP_LADDER.indexOf(floor);
const sessionOf = (rows) => {
  const tally = new Map();
  for (const row of rows) if (row?.factorSessionDate) tally.set(row.factorSessionDate, (tally.get(row.factorSessionDate) || 0) + 1);
  return [...tally.entries()].sort((a, b) => b[1] - a[1] || b[0].localeCompare(a[0]))[0]?.[0] || null;
};

const boards = new WeakMap();
/**
 * The board for the US rows of one screener load, on the session most rows carry: { asOf, carried (rows of an earlier
 * session, left out), bySymbol: Map(symbol → setup), judged, counts: { template,
 * base, ready } (null when no row could be judged), sectors: [{ sector, label, judged, template, base, defensive }],
 * breakouts: { asOf, breakouts, judged } (null when no row carries vcpStage) }.
 * ETFs and rows the ranking excludes are left out.
 */
export function buildSetupBoard(rows) {
  if (!Array.isArray(rows)) return buildSetupBoard([]);
  if (boards.has(rows)) return boards.get(rows);
  const bySymbol = new Map();
  const eligible = [];
  for (const row of rows) {
    if (!row || row.populationExclusion || screenerMarket(row) !== 'US') continue;
    const sector = normalizeSectorKey(row.sector);
    if (sector === 'ETF') continue;
    const setup = setupOf(row);
    if (!setup.symbol) continue;
    eligible.push({ row, setup, sector });
  }
  // The board is one session's: a row kept from an earlier close (the producer carries factors over when a fetch fails)
  // is neither a candidate nor part of the denominator of the board's date. `carried` counts them.
  const asOf = sessionOf(eligible.map((item) => item.row));
  const listed = eligible.filter((item) => !asOf || !item.row.factorSessionDate || item.row.factorSessionDate === asOf);
  for (const item of listed) bySymbol.set(item.setup.symbol, item.setup);
  const judged = listed.filter((item) => item.setup.state);
  const count = (list, floor) => list.filter((item) => atLeast(item.setup.state, floor)).length;
  const counts = judged.length ? Object.freeze({ template: count(judged, 'template'), base: count(judged, 'base'), ready: count(judged, 'ready') }) : null;
  const bySector = new Map();
  for (const item of judged) {
    if (!item.sector) continue;
    if (!bySector.has(item.sector)) bySector.set(item.sector, []);
    bySector.get(item.sector).push(item);
  }
  const sectors = [...bySector.entries()].map(([sector, list]) => Object.freeze({
    sector, label: sectorLabel(sector), judged: list.length, template: count(list, 'template'), base: count(list, 'base'), defensive: DEFENSIVE_SECTORS.includes(sector)
  })).sort((a, b) => b.template - a.template || b.base - a.base || a.label.localeCompare(b.label));
  // The rows on a breakout day this session (the producer's vcpStage, the one breakout-day rule), of the rows the
  // producer staged: the count the follow-through's leader check reads.
  const staged = listed.filter((item) => typeof item.row.vcpStage === 'string');
  const breakouts = staged.length ? Object.freeze({ asOf, breakouts: staged.filter((item) => item.row.vcpStage === 'breakout').length, judged: staged.length }) : null;
  const board = Object.freeze({ asOf, bySymbol, listed: listed.length, carried: eligible.length - listed.length, judged: judged.length, counts, sectors: Object.freeze(sectors), breakouts });
  boards.set(rows, board);
  return board;
}

/** The rows of a state floor ('ready' | 'base' | 'template'), nearest the pivot first. */
export function setupCandidates(board, floor = 'ready') {
  return [...(board?.bySymbol?.values() || [])].filter((setup) => atLeast(setup.state, floor))
    .sort((a, b) => (b.pivotPct ?? -Infinity) - (a.pivotPct ?? -Infinity) || a.symbol.localeCompare(b.symbol));
}

/** Calendar days to a row's next report ({ date, days }), or null when the calendar has none ahead. */
export function earningsAhead(calendar, symbol, { nowMs = Date.now() } = {}) {
  const next = nextEarningsFor(calendar, symbol, { nowMs });
  const today = dateInTimezone(nowMs, 'America/New_York');
  if (!next || !today) return null;
  const days = Math.round((Date.parse(`${next.date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86400000);
  return days >= 0 ? Object.freeze({ date: next.date, days, soon: days <= SETUP_RULES.earningsWarnDays }) : null;
}

