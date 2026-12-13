// The AI supply chain's reported figures (Taiwan revenue, hyperscaler capex) beside its prices. The block above this line shows what the US listings' prices did
// over a month, and Taiwan's monthly revenue under it shows what was shipped; the two were printed one under the other
// and never set against each other. This sentence does that: whether the order figures (Taiwan's reported revenue, the
// hyperscalers' capital spending from SEC cash-flow statements) turned with the prices or not — and, when spending has
// grown to most of operating cash flow, that the question moves from "are there orders" to "can they keep paying".
import { claim, say, sayJoin, NOTHING } from '../shared/claim.js';
import { chainRow } from '../themes/ai-funding-chain.js';
import { AI_CAPEX_PACE_WORDS } from '../themes/ai-capex-quarters.js';
import { withAndParticle, withSubjectParticle, withTopicParticle } from '../content/korean-particle.js';

// Capital spending at or past this share of operating cash flow leaves little cash after it.
export const CAPEX_STRETCH_PCT = 80;
// A year-on-year change inside ± this is level with a year earlier: neither rising nor turning down. Decided on the
// unrounded figure (a printed 0.0% is flat, never "줄기 시작").
export const ORDER_FLAT_PCT = 1;
// Taiwan's monthly revenue older than this many months before the price session is another period: it does not type
// the reading.
export const TW_MAX_LAG_MONTHS = 3;
const monthsBetween = (month, session) => {
  const [y1, m1] = String(month || '').split('-').map(Number), [y2, m2] = String(session || '').split('-').map(Number);
  return [y1, m1, y2, m2].every(Number.isFinite) ? (y2 * 12 + m2) - (y1 * 12 + m1) : null;
};
/** 'up' | 'flat' | 'down' for one year-on-year figure. */
export const orderDirOf = (yoy) => (!Number.isFinite(yoy) ? null : yoy > ORDER_FLAT_PCT ? 'up' : yoy < -ORDER_FLAT_PCT ? 'down' : 'flat');

const pct = (subject, measure, asOf, value, label) => claim({ subject, measure, asOf, figures: [{ value, unit: 'pct', basis: measure, label }] });
const monthLabel = (month) => `${Number(String(month).slice(5, 7))}월`;

/**
 * The price side's bands over the layers' one-month medians: 'down' when more than half the layers fell; 'up' (the same
 * way as rising orders) only when at most a third fell and the layers' median month rose; 'split' between. 12/8: 8 of 16
 * layers fell (-16.3%, -6.7%, -6.7% the largest), median -0.2%; the old rule (down only past half, else "같은 방향")
 * called that "주문·주가 같은 방향" beside "그래도 분야 16개 중 8개 주가가 한 달 새 내렸습니다".
 */
export const AI_PRICE_BANDS = Object.freeze({ upMaxDownShare: 1 / 3, downMinDownShare: 1 / 2 });

/** 'up' | 'split' | 'down' for the price side of aiChainFlow() (null without groups). */
export function aiPriceState(flow) {
  const groups = flow?.groups || [];
  if (!groups.length) return null;
  const share = (Number(flow.down1m) || 0) / groups.length;
  if (share > AI_PRICE_BANDS.downMinDownShare) return 'down';
  const months = groups.map((group) => group?.ret1m).filter(Number.isFinite).sort((a, b) => a - b);
  // The layers' median month (aiChainFlow's groups); a flow carrying only counts is read by its counts.
  const mid = months.length ? (months.length % 2 ? months[(months.length - 1) / 2] : (months[months.length / 2 - 1] + months[months.length / 2]) / 2) : null;
  return share <= AI_PRICE_BANDS.upMaxDownShare && (mid == null || mid > 0) ? 'up' : 'split';
}

/**
 * { side, noun, said } or null without a figure. The figures are named for what they are — Taiwan's reported revenue
 * and the hyperscalers' capital spending — never "orders": neither is an order book. side: 'together' (figures up,
 * prices up), 'split' (figures up, prices split), 'priceOnly' (figures up, prices down), 'ordersFlat' (none down, one
 * level with a year earlier), 'ordersTurn' (a figure down). noun: the figures present ('대만 매출·설비투자').
 * Co-movement only: no sentence says which side caused the other.
 * @param {object} input
 * @param {{groups: object[], down1m: number}} input.flow aiChainFlow() — the price side
 * @param {object} [input.tw]    buildTwRevenueView() in state 'ok'
 * @param {object} [input.capex] the hyperscalers' group total (groupCashflow), complete
 * @param {string} [input.session] the price session (the flow's US close)
 */
export function aiDemandRead({ flow = null, tw = null, capex = null, session = null } = {}) {
  const groups = flow?.groups || [];
  const lag = tw?.month && session ? monthsBetween(tw.month, session) : null;
  const revenue = tw?.state === 'ok' && Number.isFinite(tw.totalYoy) && !(lag != null && lag > TW_MAX_LAG_MONTHS) ? tw : null;
  const spend = capex?.complete && Number.isFinite(capex.capexYoyPct) ? capex : null;
  if (!groups.length || (!revenue && !spend)) return null;
  const orders = sayJoin([
    revenue ? say(Number.isFinite(pairedOf(revenue)) ? '대만 공급망 {n}개사 {m} 매출 1년 전보다 {y}' : '대만 공급망 {m} 매출 1년 전보다 {y}', { n: String(pairedOf(revenue)), m: monthLabel(revenue.month), y: pct('tw-revenue', 'totalYoy', revenue.month, revenue.totalYoy, '대만 월매출') }) : NOTHING,
    spend ? say('빅테크 {n}개사 설비투자 1년 전보다 {y}', { n: String(spend.members.length), y: pct('hyperscalers', 'capexYoy', spend.endRange?.[1] || null, spend.capexYoyPct, '설비투자') }) : NOTHING
  ], ', ');
  const figures = [revenue ? ['대만 매출', orderDirOf(revenue.totalYoy)] : null, spend ? ['설비투자', orderDirOf(spend.capexYoyPct)] : null].filter(Boolean);
  const dirs = figures.map(([, dir]) => dir);
  const fell = figures.filter(([, dir]) => dir === 'down').map(([name]) => name).join('·');
  const flat = figures.filter(([, dir]) => dir === 'flat').map(([name]) => name).join('·');
  const prices = aiPriceState(flow);
  const side = dirs.includes('down') ? 'ordersTurn' : dirs.includes('flat') ? 'ordersFlat' : ({ down: 'priceOnly', split: 'split', up: 'together' })[prices];
  const noun = figures.map(([name]) => name).join('·');
  // The block's first sentence already counts the groups; all of them falling is said without the count twice.
  const price = flow.down1m === 0 ? say('한 달 새 주가가 내린 묶음은 없습니다') : flow.down1m === groups.length ? say('주가는 묶음 모두 한 달 새 내렸습니다') : say('주가는 {t}개 묶음 중 {d}개가 한 달 새 내렸습니다', {
    t: claim({ subject: 'ai-chain', measure: 'groups', asOf: session, figures: [{ value: groups.length, unit: 'level', digits: 0, basis: 'groups', label: '묶음' }] }),
    d: claim({ subject: 'ai-chain', measure: 'groupsDown1m', asOf: session, figures: [{ value: flow.down1m, unit: 'level', digits: 0, basis: 'down1m', label: '한 달 하락 묶음' }] }) });
  const meaning = {
    priceOnly: `${withSubjectParticle(noun)} 줄었다는 숫자는 아직 없고, 내린 것은 주가입니다.`,
    split: `${withTopicParticle(noun)} 늘었는데 주가는 분야마다 갈렸습니다.`,
    together: `${withAndParticle(noun)} 주가가 같은 방향입니다.`,
    ordersFlat: `${withTopicParticle(flat)} 1년 전과 비슷한 수준입니다.`,
    ordersTurn: `${withSubjectParticle(fell)} 1년 전보다 줄었습니다.`
  }[side];
  const stretched = spend && Number.isFinite(spend.capexToOcfPct) && spend.capexToOcfPct >= CAPEX_STRETCH_PCT;
  const funding = stretched
    ? say('다만 설비투자가 영업현금흐름의 {r}까지 올라와{was}, 이 속도를 이어갈 돈이 남는지가 다음 쟁점입니다.', {
      r: claim({ subject: 'hyperscalers', measure: 'capexToOcf', asOf: spend.endRange?.[1] || null, figures: [{ value: spend.capexToOcfPct, unit: 'share', digits: 1, basis: 'capexToOcf', label: '설비투자 ÷ 영업현금흐름' }] }),
      was: Number.isFinite(spend.yearAgo?.capexToOcfPct) ? say('(1년 전 {w})', { w: claim({ subject: 'hyperscalers', measure: 'capexToOcfYearAgo', asOf: spend.endRange?.[1] || null,
        figures: [{ value: spend.yearAgo.capexToOcfPct, unit: 'share', digits: 0, basis: 'capexToOcfYearAgo', label: '1년 전' }] }) }) : NOTHING })
    : NOTHING;
  return { side, noun, fell, flat, stretched: !!stretched, said: sayJoin([say('{o}이고, {p}.', { o: orders, p: price }), say(meaning), funding], ' ') };
}

// The companies the year-on-year total is summed over (those with a year-ago month), not every company reporting.
const pairedOf = (tw) => (Number.isFinite(tw?.paired) ? tw.paired : Number.isFinite(tw?.reported) ? tw.reported : null);

/** The same reading as a typed fact line for an AI packet ('' without one). */
export const aiDemandFactLine = (read) => (read ? `AI 공급망 매출·설비투자 대 주가(대만 월매출은 신고 금액, 설비투자는 SEC 현금흐름표 최근 4분기; 함께 움직인 것이지 원인 단정 아님): ${read.said.text}` : '');

// ── which fall it is ──────────────────────────────────────────────────────────────────────────────────────────────────
// The order side above crossed with the funding chain's credit and rates links (their rule-decided states): orders
// turning is a demand-led fall whatever the funding says; orders holding while credit or rates tighten is a funding- and
// discount-rate-led fall (2110932573182656839, 2112037110056394896); orders holding with neither tightening is a fall in
// price only (2111762752565920178). GPU rental prices, the post's own demand test, are researched rows: they reach the AI
// reading as dated facts and never this rule (ai-funding-chain.js: researched figures decide no state).
export const DRAWDOWN_FUNDING_LINKS = Object.freeze(['credit', 'rates']);
// Words of co-movement, not cause: what moved together over the month (a cause would need a measured link).
export const DRAWDOWN_WORDS = Object.freeze({ demand: '해당 지표 감소', funding: '자금 부담 커진 때 하락', price: '가격만 하락', split: '지표 상승·주가 혼조', together: '지표·주가 동반 상승', flat: '해당 지표 제자리' });

/** { kind, word, side, tight: [link ids], judged: [link ids] } or null without the order side. */
export function drawdownKind({ demand = null, chain = null } = {}) {
  if (!demand?.side) return null;
  const state = (id) => chain?.links?.find((link) => link.id === id)?.state ?? null;
  const judged = DRAWDOWN_FUNDING_LINKS.filter((id) => state(id) != null);
  const tight = judged.filter((id) => state(id) === 'tighter');
  const kind = demand.side === 'ordersTurn' ? 'demand' : demand.side === 'ordersFlat' ? 'flat' : demand.side === 'together' || demand.side === 'split' ? demand.side : tight.length ? 'funding' : 'price';
  const word = kind === 'demand' ? `${demand.fell} 감소` : kind === 'flat' ? `${demand.flat} 제자리` : DRAWDOWN_WORDS[kind];
  return { kind, word, side: demand.side, tight, judged };
}

// ── the day against the month's kind ─────────────────────────────────────────────────────────────────────────────────
// The 12/4 replay: orders held and the credit link tightened, so the card said "수요가 아니라 금리와 빚 부담이 주가를
// 누르는 하락" on the day SOX fell 6.4% under "OpenAI fourth-quarter revenue weakness" while Treasury yields fell on the
// payrolls miss. The month's kind is a month reading; the latest session's fall is said from the day ledger's headlines
// (the ledger's cause-topic table, market/day/cause-topics.js causeTopicOf). A large down session of the semiconductor
// index whose headlines name a topic other than a credit one is that topic's fall, and the funding kind is not its reason.
const AI_DAY_ASSET = 'soxx';
const DAY_LARGE_RANKS = Object.freeze(['lead', 'major']);
// The topics that are the funding kind's own reason (rates, debt, the money behind the build-out): a fall under one of
// them is not "its own news, not rates or debt". 12/10: the screen said 중국 수출 통제 while the ledger's reason of the
// chip index was AI 자금 조달 우려와 금리 인상 우려.
const FUNDING_DAY_TOPICS = Object.freeze(['credit-stress', 'ai-funding', 'rate-hike', 'inflation']);

/**
 * The AI basket's latest session from the day ledger: { date, change, rank, cause } (cause: causeTopicOf over the
 * session's headlines, or null), or null when the ledger has no semiconductor move on `session`.
 * @param {object|null} day the market-day ledger
 * @param {string|null} session the US basis session (YYYY-MM-DD)
 * @param {Function} causeOf causeTopicOf (passed in so this boot module does not load the ledger's topic table)
 */
export function aiDayMove(day, session, causeOf) {
  const facts = Array.isArray(day?.facts) ? day.facts : [];
  const move = facts.find((fact) => fact?.kind === 'price' && fact.asset === AI_DAY_ASSET && fact.date === session);
  if (!move || !Number.isFinite(move.change)) return null;
  // The ledger's own reason of the chip index (facts.js stamps it from the reports linked to that move): one owner, so
  // this screen and 오늘·브리핑 name the same reason. Only a ledger without stamps is read from the session's headlines.
  const headlines = facts.filter((fact) => fact?.kind === 'headline' && fact.date === session);
  const cause = move.cause?.topic ? move.cause : typeof causeOf === 'function' ? causeOf(headlines, { change: move.change, kind: 'price', asset: AI_DAY_ASSET }) : null;
  return { date: move.date, change: move.change, rank: move.rank || null, cause: cause ? { topic: cause.topic, word: cause.word, plainKo: cause.plainKo, ...(cause.also ? { also: cause.also } : {}) } : null };
}

/** Whether the latest session's fall had its own non-funding reason (then the funding kind does not name that day). */
export const dayFallOwnCause = (kind, dayMove) => kind?.kind === 'funding' && !!dayMove?.cause && dayMove.change < 0
  && DAY_LARGE_RANKS.includes(dayMove.rank) && ![dayMove.cause.topic, dayMove.cause.also].some((topic) => FUNDING_DAY_TOPICS.includes(topic));

/**
 * The order column's dated rows (the funding chain's row shape, so one renderer prints both): Taiwan's monthly revenue
 * against a year earlier, and the hyperscalers' newest-quarter capex growth beside the quarter before (capexPace).
 * The twelve-month capex total is the funding chain's first link and is not repeated here.
 */
export function aiOrderRows({ tw = null, pace = null } = {}) {
  const rows = [];
  if (tw?.state === 'ok' && Number.isFinite(tw.totalYoy)) {
    rows.push(chainRow({ id: 'tw-revenue', subject: 'tw-revenue', asOf: String(tw.tableDate || '').slice(0, 10) || null, label: `대만 공급망 ${Number.isFinite(pairedOf(tw)) ? `${pairedOf(tw)}개사 ` : ''}${monthLabel(tw.month)} 매출`,
      value: say('1년 전 대비 {y}', { y: pct('tw-revenue', 'totalYoy', tw.month, tw.totalYoy, '대만 월매출') }) }));
  }
  if (pace) {
    rows.push(chainRow({ id: 'capex-quarter', subject: 'hyperscalers', asOf: pace.asOf, label: '빅테크 설비투자(최근 분기)', record: AI_CAPEX_PACE_WORDS[pace.state],
      value: say('1년 전 대비 {y}', { y: pct('hyperscalers', 'capexQuarterYoy', pace.asOf, pace.latestYoy, '최근 분기 설비투자') }),
      change: say('직전 분기({d.date}) {p}', { d: claim({ subject: 'hyperscalers', measure: 'quarter:asOf', asOf: pace.priorEnd }), p: pct('hyperscalers', 'capexPriorQuarterYoy', pace.priorEnd, pace.priorYoy, '직전 분기 설비투자') }) }));
  }
  return rows;
}
