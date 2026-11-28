// "평소 관계와 어긋난 곳": where the assets went against their usual relations over the S&P 500's 20 sessions, as verdicts
// (fixed state word from CROSS_ASSET_STATES plus the legs read), and the leg figures every cross-asset verdict is drawn and
// told with. The rule verdicts the boot interpretation needs stay in cross-asset-relations.js; this part is read by the
// screens and AI contexts that load after it.
import { RULES } from '../rules/thresholds.js';
import { signedText } from '../shared/number.js';
import { shortDate } from '../content/date-labels.js';
import { anchoredMoves, CROSS_ASSET_STATES } from './cross-asset-relations.js';

const C = RULES.crossAsset;
// Story order: the havens, then what rates did for stocks, then what drove rates.
const ORDER = ['stocks-bonds-down', 'risk-off-gold-down', 'risk-off-dollar-down', 'rates-down-stocks-down', 'rates-up-stocks-up', 'oil-up-rates-down', 'oil-down-rates-up'];
// The assets the usual relations are read on: `checked` had a move on the S&P 500's window, `unchecked` had no record there.
const RELATION_LEGS = ['wti', 'tnx', 'spx', 'tlt', 'gold', 'dxy'];
const verdict = (id, state, legs) => ({ id, state, label: state ? CROSS_ASSET_STATES[state] : null, legs });

// The legs a verdict read, by name, and one figure per leg with its dates (legs sharing dates share one span).
export const CROSS_ASSET_LEG_NAMES = Object.freeze({ spx: 'S&P 500', soxx: '반도체 ETF', wti: 'WTI', gold: '금', tlt: '장기채(TLT)', dxy: '달러 지수', realYield10: '10년 실질금리', tnx: '10년물', rut: '러셀 2000', rsp: '동일가중 S&P 500', vix: 'VIX', hyOas: '하이일드 스프레드', usdjpy: '엔/달러', eurusd: '유로/달러', eurjpy: '유로/엔', audjpy: '호주달러/엔', audusd: '호주달러/달러' });
const BP_LEGS = new Set(['realYield10', 'hyOas']);
export function crossAssetLegsText(legs = {}) {
  const groups = new Map();
  for (const [key, leg] of Object.entries(legs)) {
    if (!leg) continue;
    const span = `${shortDate(leg.from)}→${shortDate(leg.to)}`;
    const figure = key === 'tnx' ? signedText(Math.round(leg.value * 100), 0, 'bp') : BP_LEGS.has(key) ? signedText(leg.value, 0, 'bp') : signedText(leg.value, 1, '%');
    groups.set(span, [...(groups.get(span) || []), `${CROSS_ASSET_LEG_NAMES[key] || key} ${figure}`]);
  }
  return [...groups].map(([span, figures]) => `${figures.join(', ')} (${span})`).join('; ');
}

/** Each break is a verdict (its id is its state) with the legs it read, in story order; the semiconductor lead and the
 * long-bond cushion are verdicts beside them. */
export function buildCrossAssetRelations(history = [], options = {}) {
  const m = anchoredMoves(history, options);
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
  const riskOff = stocksDown || (known(vix) && vix >= C.vixRise20dPct);
  if (stocksDown && known(tlt) && tlt <= -C.bond20dPct) add('stocks-bonds-down', ['spx', 'tlt']);
  // Risk-off usually lifts the havens; a falling haven is the break.
  if (riskOff && known(gold) && gold <= -C.gold20dPct) add('risk-off-gold-down', ['spx', 'vix', 'gold']);
  if (riskOff && known(dxy) && dxy <= -C.dollar20dPct) add('risk-off-dollar-down', ['spx', 'vix', 'dxy']);

  const semis = known(soxx, spx) && spx < 0 && soxx - spx <= -C.semisLeadPp ? 'semis-lead-down'
    : known(soxx, spx) && spx > 0 && soxx - spx >= C.semisLeadPp ? 'semis-lead-up' : null;
  const cushion = stocksDown && known(tlt) && tlt >= C.bond20dPct ? 'bond-cushion' : null;
  return {
    available: known(spx, tnx), asOf: m.spx?.to || m.tnx?.to || null, window: m.window, moves: m,
    breaks: ORDER.filter((id) => found.has(id)).map((id) => found.get(id)),
    driver: verdict('semis-lead', semis, { soxx: m.soxx, spx: m.spx }),
    flow: verdict('bond-cushion', cushion, { spx: m.spx, tlt: m.tlt }),
    checked: RELATION_LEGS.filter((key) => m[key]?.value != null),
    unchecked: RELATION_LEGS.filter((key) => m[key]?.value == null),
  };
}

/** The named verdicts of buildCrossAssetRelations, driver and cushion first, then the breaks in story order. */
export function namedRelations(relations) {
  return relations ? [relations.driver, relations.flow, ...(relations.breaks || [])].filter((item) => item?.state) : [];
}

/** One fact line per named verdict: state word and legs; a window with no break names the assets checked. */
export function relationFactLines(relations) {
  if (!relations?.available) return [];
  const named = namedRelations(relations).map((item) => `${item.label} — ${crossAssetLegsText(item.legs)}`);
  if (relations.breaks.length) return named;
  const names = (keys) => keys.map((key) => CROSS_ASSET_LEG_NAMES[key]).join('·');
  return [...named, `어긋난 관계 없음 — 확인: ${names(relations.checked)}${relations.unchecked.length ? `; 같은 기간 기록 없음: ${names(relations.unchecked)}` : ''}`];
}
/** The same lines with their basis, as the AI contexts (chat, narrative, screen reading) carry them. */
export const relationContextLines = (relations) => relationFactLines(relations).map((line) => `평소 관계와 어긋난 곳(${relations.asOf || '기준일 미확인'} 종가, ${relations.window}거래일, 규칙으로 정함): ${line}`);
