// The one list of rule verdicts between assets, over the S&P 500's 20 sessions: the four named shapes (cash dash or
// real-rate market, rates × dollar, the kind of fall in the 10-year, where a USD/JPY fall came from), then where the
// assets went against their usual relations ("평소 관계와 어긋난 곳"), the semiconductor lead and the long-bond cushion.
// Each is a fixed state word from CROSS_ASSET_STATES plus the legs it read. The rate-fall and yen verdicts the boot
// interpretation needs are computed in cross-asset-relations.js; this module loads with the screens and AI contexts.
import { RULES } from '../rules/thresholds.js';
import { signedText } from '../shared/number.js';
import { shortDate } from '../content/date-labels.js';
import { anchoredFred, anchoredMoves, crossAssetVerdicts, CROSS_ASSET_STATES, side, verdict } from './cross-asset-relations.js';
import { revisionTiltOf } from '../market/indices/index-earnings.js';

const C = RULES.crossAsset;

/** The S&P 500's 4-week revision tilt as the rate-fall verdict's earnings leg ({ tilt, breadth, asOf }), or null. */
export function earningsTiltOf(indexEarnings) {
  const tilt = indexEarnings?.available ? revisionTiltOf(indexEarnings.breadth) : null;
  return tilt && indexEarnings.asOf ? { tilt, breadth: indexEarnings.breadth, asOf: indexEarnings.asOf } : null;
}
// Story order: the havens, then what rates did for stocks, then what drove rates.
const ORDER = ['stocks-bonds-down', 'risk-off-gold-down', 'risk-off-dollar-down', 'rates-down-stocks-down', 'rates-up-stocks-up', 'oil-up-rates-down', 'oil-down-rates-up'];
// The assets the usual relations are read on: `checked` had a move on the S&P 500's window, `unchecked` had no record there.
const RELATION_LEGS = ['wti', 'tnx', 'spx', 'tlt', 'gold', 'dxy'];

// The legs a verdict read, by name, and one figure per leg with its dates (legs sharing dates share one span).
export const CROSS_ASSET_LEG_NAMES = Object.freeze({ spx: 'S&P 500', soxx: '반도체 ETF', wti: 'WTI', gold: '금', tlt: '장기채(TLT)', dxy: '달러 지수', realYield10: '10년 실질금리', tnx: '10년물', rut: '러셀 2000', rsp: '동일가중 S&P 500', vix: 'VIX', hyOas: '하이일드 스프레드', usdjpy: '엔/달러', eurusd: '유로/달러', eurjpy: '유로/엔', audjpy: '호주달러/엔', audusd: '호주달러/달러', revisions: 'S&P 500 이익 추정 4주 상향−하향 비중' });
const BP_LEGS = new Set(['realYield10', 'hyOas']);
export function crossAssetLegsText(legs = {}) {
  const groups = new Map();
  for (const [key, leg] of Object.entries(legs)) {
    if (!leg) continue;
    const span = `${shortDate(leg.from)}→${shortDate(leg.to)}`;
    const figure = key === 'tnx' ? signedText(Math.round(leg.value * 100), 0, 'bp') : BP_LEGS.has(key) ? signedText(leg.value, 0, 'bp') : signedText(leg.value, key === 'revisions' ? 0 : 1, '%');
    groups.set(span, [...(groups.get(span) || []), `${CROSS_ASSET_LEG_NAMES[key] || key} ${figure}`]);
  }
  return [...groups].map(([span, figures]) => `${figures.join(', ')} (${span})`).join('; ');
}

// Stocks, gold and long bonds down with only the dollar up is the dash for cash — unless the 10-year real yield rose by
// the rate line over the same weeks, which makes the same shape a real-rate (oil → inflation → real yield) market.
export function cashOrRealRate(m, real) {
  const bundle = side(m.spx?.value, C.stock20dPct) === 'down' && side(m.gold?.value, C.gold20dPct) === 'down' && side(m.tlt?.value, C.bond20dPct) === 'down' && side(m.dxy?.value, C.dollar20dPct) === 'up';
  const state = !bundle || real == null ? null : real.value >= C.rate20dBp ? 'real-rate' : 'cash-dash';
  return { ...verdict('cash-or-real-rate', state, { spx: m.spx, gold: m.gold, tlt: m.tlt, dxy: m.dxy, realYield10: real }), bundle };
}

// Long yields and the dollar over the same weeks: yields up with the dollar down is the loss-of-trust-in-US-assets shape,
// yields down with the dollar down the everything-rally shape. The dollar-up cells carry no named shape.
export function ratesDollarKind(m) {
  const rate = side(m.tnx?.value == null ? null : m.tnx.value * 100, C.rate20dBp);
  const dollar = side(m.dxy?.value, C.dollar20dPct);
  const state = dollar !== 'down' ? null : rate === 'up' ? 'trust-loss' : rate === 'down' ? 'joint-rally' : null;
  return { ...verdict('rates-dollar', state, { tnx: m.tnx, dxy: m.dxy }), rate, dollar };
}

/** The four named shapes on one basis, each a row { id, name, named, state, legs, item } with the word it shows when not met. */
export function crossAssetTypes(history = [], macroHistory = null, { through = null, earnings = null } = {}) {
  const base = crossAssetVerdicts(history, macroHistory, { through, earnings });
  const m = base.moves;
  if (!base.asOf) return [];
  const cash = cashOrRealRate(m, anchoredFred(m, macroHistory, 'realYield10', through));
  const y = base.yen;
  return [
    { name: '주식·금·장기채·달러', item: cash, idle: cash.bundle ? '실질금리 자료 대기' : '묶음 아님' },
    { name: '금리와 달러', item: ratesDollarKind(m), idle: '이름 붙은 유형 아님' },
    { name: '금리 하락의 종류', item: base.rateFall, idle: '10년물 하락 아님' },
    { name: '엔/달러 하락의 출처', item: y, idle: y.legs.usdjpy?.value < 0 ? '하락 폭 기준 아래' : '엔/달러 하락 아님', note: y.state && y.riskFxWeak ? '호주달러 약세 동반' : '' },
  ].map(({ name, item, idle, note }) => ({ ...item, name, named: !!item.state, word: `${item.label || idle}${note ? ` · ${note}` : ''}` }));
}

/**
 * The list: `types` (the four named shapes, when the caller hands `macroHistory` — null is fine, the FRED-led ones then
 * wait), the breaks in story order, and the semiconductor lead and the long-bond cushion beside them.
 */
export function buildCrossAssetRelations(history = [], options = {}) {
  const { macroHistory, earnings = null, ...moveOptions } = options;
  const m = anchoredMoves(history, moveOptions);
  const v = (key) => m[key]?.value ?? null;
  const spx = v('spx'), soxx = v('soxx'), tnx = v('tnx'), tlt = v('tlt'), wti = v('wti'), gold = v('gold'), dxy = v('dxy'), vix = v('vix');
  const known = (...values) => values.every((value) => value != null);
  const found = new Map();
  const add = (id, keys) => found.set(id, verdict(id, id, Object.fromEntries(keys.map((key) => [key, m[key] || null]))));
  // Oil feeds inflation expectations, so oil and yields usually move together.
  if (known(wti, tnx) && wti >= C.oil20dPct && tnx * 100 <= -C.rate20dBp) add('oil-up-rates-down', ['wti', 'tnx']);
  else if (known(wti, tnx) && wti <= -C.oil20dPct && tnx * 100 >= C.rate20dBp) add('oil-down-rates-up', ['wti', 'tnx']);
  // Lower yields usually support stock valuations; higher yields weigh on them. Which kind of fall it was is rateFallKind's.
  if (known(tnx, spx) && tnx * 100 <= -C.rate20dBp && spx <= -C.stock20dPct) add('rates-down-stocks-down', ['tnx', 'spx']);
  else if (known(tnx, spx) && tnx * 100 >= C.rate20dBp && spx >= C.stock20dPct) add('rates-up-stocks-up', ['tnx', 'spx']);
  // Long bonds usually cushion a stock fall; falling together means the cushion failed. Cash dash or real-rate move is
  // cashOrRealRate's verdict.
  const stocksDown = known(spx) && spx <= -C.stock20dPct;
  // Risk-off needs its own sign: a stock fall while the VIX fell over the same window is not one (12/2: S&P 500 20d
  // -2.2% with VIX -11.8% was named "위험 회피 속 금 하락").
  const riskOff = (stocksDown && !(known(vix) && vix < 0)) || (known(vix) && vix >= C.vixRise20dPct);
  if (stocksDown && known(tlt) && tlt <= -C.bond20dPct) add('stocks-bonds-down', ['spx', 'tlt']);
  // Risk-off usually lifts the havens; a falling haven is the break.
  if (riskOff && known(gold) && gold <= -C.gold20dPct) add('risk-off-gold-down', ['spx', 'vix', 'gold']);
  if (riskOff && known(dxy) && dxy <= -C.dollar20dPct) add('risk-off-dollar-down', ['spx', 'vix', 'dxy']);

  const semis = known(soxx, spx) && spx < 0 && soxx - spx <= -C.semisLeadPp ? 'semis-lead-down'
    : known(soxx, spx) && spx > 0 && soxx - spx >= C.semisLeadPp ? 'semis-lead-up' : null;
  const cushion = stocksDown && known(tlt) && tlt >= C.bond20dPct ? 'bond-cushion' : null;
  return {
    available: known(spx, tnx), asOf: m.spx?.to || m.tnx?.to || null, window: m.window, moves: m,
    types: macroHistory === undefined ? [] : crossAssetTypes(history, macroHistory, { through: moveOptions.through || null, earnings }),
    breaks: ORDER.filter((id) => found.has(id)).map((id) => found.get(id)),
    driver: verdict('semis-lead', semis, { soxx: m.soxx, spx: m.spx }),
    flow: verdict('bond-cushion', cushion, { spx: m.spx, tlt: m.tlt }),
    checked: RELATION_LEGS.filter((key) => m[key]?.value != null),
    unchecked: RELATION_LEGS.filter((key) => m[key]?.value == null),
  };
}

/** The named verdicts of the list: the named shapes, the driver and the cushion, then the breaks in story order. */
export function namedRelations(relations) {
  return relations ? [...(relations.types || []), relations.driver, relations.flow, ...(relations.breaks || [])].filter((item) => item?.state) : [];
}

/** One fact line per named verdict: state word and legs; a window with no break names the assets checked. */
export function relationFactLines(relations) {
  if (!relations?.available) return [];
  const named = namedRelations(relations).map((item) => `${item.name ? `${item.name}: ` : ''}${item.label} — ${crossAssetLegsText(item.legs)}`);
  if (relations.breaks.length) return named;
  const names = (keys) => keys.map((key) => CROSS_ASSET_LEG_NAMES[key]).join('·');
  return [...named, `어긋난 관계 없음 — 확인: ${names(relations.checked)}${relations.unchecked.length ? `; 같은 기간 기록 없음: ${names(relations.unchecked)}` : ''}`];
}
/** The same lines with their basis, as the AI contexts (chat, narrative, screen reading) carry them. */
export const relationContextLines = (relations) => relationFactLines(relations).map((line) => `자산 간 관계(${relations.asOf || '기준일 미확인'} 종가, ${relations.window}거래일, 규칙으로 정함): ${line}`);
