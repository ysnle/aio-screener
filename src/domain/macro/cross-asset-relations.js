// The cross-asset moves and the verdicts the boot interpretation reads (the kind of fall in the 10-year, the yen crosses,
// the bond response after a release). The one list of every relation between assets — these plus the named shapes and
// the breaks of the usual relations — is cross-asset-breaks.js, which loads with the screens. Each relation is tested on
// the same 20 sessions as the S&P 500 (a FRED leg on its own last observation, with its own dates); a verdict is a fixed
// state word plus the legs it read — the sentence that explains it is the AI reading's. Tendencies, not forecasts.
import { buildCloseSeries, sessionPointBack } from '../market/session/close-series.js';
import { RULES } from '../rules/thresholds.js';

const C = RULES.crossAsset;

// The fixed state words of every verdict below.
export const CROSS_ASSET_STATES = Object.freeze({
  'cash-dash': '현금 확보 묶음', 'real-rate': '실질금리 장세',
  'trust-loss': '미국 자산 신뢰 하락형', 'joint-rally': '위험자산 동반 랠리형',
  haven: '피난형', 'earnings-cut': '이익 하향 동반형', 'growth-scare': '성장 우려형', easing: '완화형',
  'dollar-weak': '달러 약세', 'yen-strong': '엔 강세', 'carry-unwind': '캐리 청산 진행',
  'easing-accepted': '완화 수용', 'trust-steepening': '신뢰 훼손 스티프닝', 'tightening-cycle': '긴축 사이클 시작',
  mixed: '가르지 않음',
  'oil-up-rates-down': '유가 상승 속 금리 하락', 'oil-down-rates-up': '유가 하락 속 금리 상승',
  'rates-down-stocks-down': '금리 하락 속 주가 하락', 'rates-up-stocks-up': '금리 상승 속 주가 상승',
  'stocks-bonds-down': '주식·장기채 동반 하락', 'risk-off-gold-down': '위험 회피 속 금 하락', 'risk-off-dollar-down': '위험 회피 속 달러 약세',
  'semis-lead-down': '반도체 주도 하락', 'semis-lead-up': '반도체 주도 상승', 'bond-cushion': '장기채 완충',
});

const CLOSE_FIELDS = ['spx', 'soxx', 'tlt', 'wti', 'gold', 'dxy', 'vix', 'rut', 'rsp'];
export function crossAssetMoves(history = [], { through = null, window = C.window } = {}) {
  const change = (field, points = false) => {
    const series = buildCloseSeries(history, field, { through });
    const last = series.at(-1);
    const back = last ? sessionPointBack(series, window) : null;
    if (!back?.value) return null;
    return { value: points ? last.value - back.value : (last.value / back.value - 1) * 100, from: back.date, to: last.date };
  };
  return { window, ...Object.fromEntries(CLOSE_FIELDS.map((field) => [field, change(field)])), tnx: change('tnx', true) };
}

// A FRED daily leg (percent levels) as a bp change over `window` sessions ending on its last observation on or before
// `through`; a window that ends before `after` (the S&P 500 window's start) is not the same period and is left out.
export function fredMove(macroHistory, key, { through = null, after = null, window = C.window } = {}) {
  const series = (macroHistory?.series?.[key]?.observations || []).filter(([date, value]) => Number.isFinite(value) && (!through || date <= through)).map(([date, value]) => ({ date, value }));
  const last = series.at(-1);
  const back = last ? sessionPointBack(series, window) : null;
  if (!back || (after && last.date < after)) return null;
  return { value: Math.round((last.value - back.value) * 100), from: back.date, to: last.date };
}

// The moves on the S&P 500's window: a move whose window ends on another session (an asset whose record stopped
// earlier) is left out, not compared with it.
export function anchoredMoves(history, options) {
  const raw = crossAssetMoves(history, options);
  const anchor = raw.spx?.to || null;
  return Object.fromEntries(Object.entries(raw).map(([key, move]) => [key, key === 'window' || move == null || move.to === anchor ? move : null]));
}

export const verdict = (id, state, legs) => ({ id, state, label: state ? CROSS_ASSET_STATES[state] : null, legs });
export const side = (value, line) => (value == null ? null : value >= line ? 'up' : value <= -line ? 'down' : 'flat');

// Whether a fall in the 10-year is a good one (2114732142945292377: in an over-investment bust yields fall fastest while
// earnings fall faster): the rate direction against the credit spread and the index's earnings revisions over the same
// weeks. A haven fall when HY spreads widened by the credit line (yields down, funding costs not); an earnings-cut fall when
// the S&P 500's 4-week revisions tilt down (index-earnings revisionTiltOf); a growth scare when small caps and the
// equal-weight index fell with the VIX rising; an easing fall when both rose with the VIX lower and revisions are not
// tilting down. Null when the 10-year did not fall by the rate line. `earnings` is { tilt, breadth, asOf } or null.
export function rateFallKind(m, hy, earnings = null) {
  if (!(m.tnx?.value != null && m.tnx.value * 100 <= -C.rate20dBp)) return verdict('rate-fall', null, { tnx: m.tnx });
  const rut = m.rut?.value ?? null, rsp = m.rsp?.value ?? null, vix = m.vix?.value ?? null;
  const smallUp = side(rut, C.stock20dPct) === 'up' && side(rsp, C.stock20dPct) === 'up';
  const smallDown = side(rut, C.stock20dPct) === 'down' && side(rsp, C.stock20dPct) === 'down';
  const cut = earnings?.tilt === 'down';
  const state = hy && hy.value >= RULES.credit.widen20dBp ? 'haven' : cut ? 'earnings-cut'
    : smallDown && vix != null && vix >= C.vixRise20dPct ? 'growth-scare'
      : smallUp && vix != null && vix < 0 ? 'easing' : 'mixed';
  const revisions = earnings?.tilt && earnings.asOf ? { value: earnings.breadth * 100, from: new Date(Date.parse(earnings.asOf) - 28 * 86400000).toISOString().slice(0, 10), to: earnings.asOf } : null;
  return verdict('rate-fall', state, { tnx: m.tnx, rut: m.rut, rsp: m.rsp, vix: m.vix, hyOas: hy, ...(revisions ? { revisions } : {}) });
}

// A USD/JPY fall split by the crosses. EUR/JPY and AUD/JPY are products of two closes on the same date; a cross whose leg
// is missing on the USD/JPY close date is missing. EUR/USD up = the dollar weakening; EUR/JPY down too = the yen itself
// strong; AUD/JPY down as well = the carry trade unwinding. Pair moves are read on the cross-asset dollar line.
export function yenDecomposition(history = [], { through = null, window = C.window } = {}) {
  const series = (field) => buildCloseSeries(history, field, { through });
  const usdjpy = series('usdjpy');
  const anchor = usdjpy.at(-1)?.date || null;
  const cross = (field) => {
    const other = new Map(series(field).map((point) => [point.date, point.value]));
    return usdjpy.filter((point) => other.has(point.date)).map((point) => ({ date: point.date, value: point.value * other.get(point.date) }));
  };
  const change = (rows) => {
    const last = rows.at(-1);
    const back = last && last.date === anchor ? sessionPointBack(rows, window) : null;
    return back?.value ? { value: (last.value / back.value - 1) * 100, from: back.date, to: last.date } : null;
  };
  const legs = { usdjpy: change(usdjpy), eurusd: change(series('eurusd')), eurjpy: change(cross('eurusd')), audjpy: change(cross('audusd')), audusd: change(series('audusd')) };
  const s = (key) => side(legs[key]?.value ?? null, C.dollar20dPct);
  const state = s('usdjpy') !== 'down' || !s('eurusd') ? null
    : s('eurusd') === 'up' ? 'dollar-weak'
      : !s('eurjpy') ? null : s('eurjpy') === 'down' ? (s('audjpy') === 'down' ? 'carry-unwind' : 'yen-strong') : 'mixed';
  return { ...verdict('yen', state, legs), asOf: anchor, riskFxWeak: s('audusd') === 'down' };
}

/** A FRED leg on the S&P 500's window (`m` from anchoredMoves): its own last observation, never one that ended before it. */
export const anchoredFred = (m, macroHistory, key, through = null) => fredMove(macroHistory, key, { through: m.spx?.to || through, after: m.spx?.from || null });

/** The kind of fall in the 10-year and the yen split on one basis: the S&P 500's 20 sessions, FRED legs on their own last observation. */
export function crossAssetVerdicts(history = [], macroHistory = null, { through = null, earnings = null } = {}) {
  const m = anchoredMoves(history, { through });
  return {
    asOf: m.spx?.to || null, window: m.window, moves: m,
    rateFall: rateFallKind(m, anchoredFred(m, macroHistory, 'hyOas', through), earnings),
    yen: yenDecomposition(history, { through }),
  };
}

// After a release: the bond, credit and dollar response from the base close to the end close (signed bp; the dollar in %),
// read by sign as shown (whole bp, 0.1%). 2Y·10Y·BEI down with OAS tighter and the broad market up = easing accepted;
// 2Y down while 10Y and BEI rise = a steepening that doubts the Fed; 2Y·10Y·BEI·real·dollar all up = a tightening cycle.
export function eventRateResponse(legs = {}) {
  const sign = (key, digits = 0) => (legs[key] == null ? null : Math.sign(Math.round(legs[key] * 10 ** digits)));
  const all = (pairs) => pairs.every(([key, want, digits]) => sign(key, digits) === want);
  const state = all([['dgs2', -1], ['dgs10', -1], ['breakeven10', -1], ['hyOas', -1], ['broad', 1, 1]]) ? 'easing-accepted'
    : all([['dgs2', -1], ['dgs10', 1], ['breakeven10', 1]]) ? 'trust-steepening'
      : all([['dgs2', 1], ['dgs10', 1], ['breakeven10', 1], ['realYield10', 1], ['dxy', 1, 1]]) ? 'tightening-cycle' : null;
  return verdict('event-rates', state, legs);
}
