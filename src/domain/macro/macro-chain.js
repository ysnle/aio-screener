// The 매크로 transmission chain (oil → inflation expectations → policy path → long rates → valuations, plus the dollar and
// credit branches) and the one owner of what each link means for stocks. Every node and branch carries
// { state, plain, effectOnStocks, flipsWhen }: the effect on stocks (favorable · neutral · burden · unknown), what moved in
// plain words, what that does to stocks and the line that changes it. 매크로, 금리와 환율 (the rate hub's oil row, 자산군's
// cross-asset rows) and the 매크로 topics read their oil, rates, dollar and credit words here, so one fact is told one way.
// `lead` is the one link sentence the face draws (why rates rose although oil fell). It reads the same inputs as
// buildMacroRead and the same shared pieces (the 시장 상태 axes, ratesEvidence, policyPricing, creditObservation), so the
// chain and the factor rows never disagree. It loads with the 매크로 and 금리와 환율 route (macro-board), not at boot.
import { lagWindow } from '../market/session/lag-span.js';
import { creditCause, creditDispersion, creditNeutralCause, creditReleaseText, creditState, hyWidening20Record, hyWindowName, oasLevelRecord, oasLevelRows } from '../market/credit/credit-read.js';
import { dollarRiseBurden } from '../briefing/market-read.js';
import { RULES } from '../rules/thresholds.js';
import { brentWtiCheck } from './liquidity-growth.js';
import { oilDivergence, OIL_PATH_WORDS } from './macro-signals.js';
import { readNumber as finite, quantileSorted } from '../shared/number.js';
import { withTopicParticle } from '../content/korean-particle.js';
import { STATE_LABELS } from '../shared/market-vocabulary.js';
import { closeChanges, creditObservation, monthDay, policyPricing, ratesEvidence, signed } from './macro-read.js';

const P = RULES.policy;
const abs1 = (value) => `${Math.abs(value).toFixed(1)}%`;

// What each state of a node means for stocks, and the line that changes it (state × node).
const EFFECT = Object.freeze({
  oil: { favorable: '물가 압력이 줄어 금리에 내리는 힘이 됩니다', neutral: '물가와 금리에 더하거나 덜지 않습니다', burden: '물가와 금리를 밀어 올려 소비·운송주에 부담입니다', rebound: '한 달로는 물가 압력을 덜었지만, 반등이 이어지면 그 안도가 줄어듭니다' },
  breakeven: { favorable: '물가 예상이 내려 금리 부담을 덜어 줍니다', neutral: '물가 예상은 금리에 큰 힘을 보태지 않습니다', burden: '물가 예상이 올라 금리를 밀어 올립니다' },
  policy: { favorable: '금리 인하 쪽이라 할인율 부담이 줄어듭니다', neutral: '정책 금리 경로는 주가에 중립입니다', burden: '높은 할인율과 강한 달러가 함께 옵니다' },
  rates: { favorable: '할인율이 내려 성장주 값에 여유가 생깁니다', neutral: '금리 쪽에서 주가에 더해진 부담은 크지 않습니다', burden: '먼 미래 이익에 기대는 성장주 값을 깎습니다' },
  valuation: { favorable: '금리가 내려 비싼 성장주(반도체·AI)의 값에 여유가 생깁니다', neutral: '금리가 주가 수준에 주는 힘은 크지 않습니다', burden: '금리 부담이 비싼 성장주(반도체·AI)의 주가를 누릅니다' },
  dollar: { favorable: '해외 매출 환산과 원화·신흥국 주식에 우호적입니다', neutral: '달러는 큰 방향 없이 움직입니다', burden: '미국 기업의 해외 매출 환산이 줄고 신흥국으로 가는 돈에 부담입니다' },
  credit: { favorable: '돈을 빌리기 쉬워 주가 하락이 신용으로 번지지 않는 쪽입니다', neutral: '신용 시장은 주가에 더하거나 덜지 않습니다', burden: '기업 자금 조달 비용이 올라 주가 하락이 신용으로 번질 위험이 큽니다' }
});
const flips = () => Object.freeze({
  oil: `WTI 20거래일 +${RULES.oil.rise20dPct}% 이상이면 부담, ${RULES.oil.fall20dPct}% 이하로 내리면 물가 안도입니다`,
  breakeven: `기대인플레이션이 5거래일 ±${RULES.breakeven.move5dBp}bp 넘게 움직이면 방향이 정해집니다`,
  policy: `2년물이 기준금리 중간값과 ±${P.pricedMovePp}%p 안으로 들어오면 동결 근처입니다`,
  rates: `10년물 20거래일 ±${RULES.rates.move20dBp}bp를 넘으면 그 방향으로 정해집니다`,
  valuation: '금리 판정이 바뀌면 함께 바뀝니다',
  dollar: `달러 지수 20거래일 +${RULES.dollar.rise20dPct + RULES.dollar.bufferPct}% 이상이면 부담, ${RULES.dollar.fall20dPct}% 이하면 우호입니다`,
  credit: `하이일드 스프레드가 5거래일 +${RULES.credit.widen5dBp}bp 넘게 벌어지거나 ${RULES.credit.stressAtBp}bp를 넘으면 부담입니다`
});

/** Each node shows its move; a link is drawn as active only when both ends moved the same way past the stated thresholds. */
export function buildMacroChain({ macro = null, macroHistory = null, regime = null, rateFx = null, history = null } = {}) {
  if (!rateFx && Array.isArray(history)) rateFx = closeChanges(history);
  const m = macro && typeof macro === 'object' ? macro : {};
  const mh = macroHistory?.schemaVersion === 'macro-history.v1' ? macroHistory : null;
  const oil = brentWtiCheck(macroHistory, Array.isArray(history) ? history : []);
  const axisById = Object.fromEntries((regime?.axes || []).map((row) => [row.id, row]));
  const fx = rateFx || {};
  const wti20 = fx.wti20 ?? null;
  // Expert review M06: WTI alone read as easing oil while Brent rose sharply; such a node is held, not coloured favourable.
  // A same-day Brent-WTI gap far outside its usual range (abnormal) holds the node as well. The one shared Brent/WTI rule
  // (macro-signals oilDivergence) — the rate hub, the scenario conditions and this node read it.
  const oilHeld = oilDivergence(oil).held;
  // A 5-session move against the 20-session direction is named beside it (direction unchanged).
  const wti5 = fx.wti5 ?? null;
  const oilTurn = wti20 != null && wti5 != null && Math.abs(wti5) >= RULES.oil.turn5dPct && Math.sign(wti5) !== Math.sign(wti20);
  const oilShort = oilTurn ? `(최근 5일 ${signed(wti5, 1, '%')} ${wti5 > 0 ? '반등' : '반락'})` : '';
  // A real yield and a breakeven observed on different days are not comparable (market-read splitHeld); the chain does not
  // compare their 5-day moves either. The breakeven node shows its own 5-session move, which needs no real yield.
  const asOfDay = (value) => String(value || '').slice(0, 10);
  const splitReal = !!(m._asOf_realYield10 && m._asOf_breakeven10 && asOfDay(m._asOf_realYield10) !== asOfDay(m._asOf_breakeven10));
  const beiWin = lagWindow(mh, 'breakeven10', { sessions: 5, through: asOfDay(m._asOf_breakeven10) || null, scale: 1 });
  const bei5 = beiWin ? beiWin.bp : finite(m.breakeven10Delta5);
  const beiName = beiWin?.label || '5거래일';
  // The same midpoint as the 통화정책 axis — upper − 0.125 assumed a 25bp-wide range.
  const pricing = policyPricing(m).pricing;
  // The rates node, its sentence and its legend line read the leg the verdict reported.
  const ratesRead = ratesEvidence(axisById.rates?.decidedBy || null, fx.tnx20 ?? null);
  const realWin = beiWin ? lagWindow(mh, 'realYield10', { sessions: 5, through: asOfDay(m._asOf_realYield10) || null, scale: 1 }) : null;
  const real5 = splitReal ? null : realWin ? realWin.bp : finite(m.realYield10Delta5);
  const dxy20 = fx.dxy20 ?? null;
  // The credit branch reads the one HY observation the 시장 상태 credit axis read (level and changes on one date).
  const hyObs = creditObservation({ regime, macro: m, macroHistory: mh });
  const hyBpNow = hyObs?.level ?? null;
  const hy5 = hyObs?.change5 ?? null;
  // "안정" is said only when creditState() is favorable — the same verdict as the 시장 상태 credit axis.
  const creditVerdict = axisById.credit?.state || creditState({ hyBp: hyBpNow, hy5, hy20: hyObs?.change20 ?? null });
  // Codex audit F06: a 부담 names the input that decided it (level / 5-session / 20-session record), never a fixed "수준".
  const record20 = mh ? hyWidening20Record(mh) : null;
  const cause = creditCause({ hyBp: hyBpNow, hy5, hy20Record: record20 });
  const burdenText = cause.level ? `스프레드 수준(${Math.round(hyBpNow)}bp)이 부담 구간(${RULES.credit.stressAtBp}bp 이상)입니다`
    // A held reading says it is held, since when, and what releases it (creditReleaseText, the axis's own words).
    : cause.wide20 ? (record20.value >= record20.enterBp
      ? `수준(${Math.round(hyBpNow)}bp)은 부담 구간이 아니지만 20거래일 ${signed(record20.value, 0, 'bp')} 확대가 ${record20.highest ? '지난 1년 중 가장 큰 폭' : `지난 1년 변화의 상위 ${Math.max(1, 100 - record20.pct)}%`}이라 부담입니다 — 수준보다 확대 속도가 먼저 경고합니다`
      : `수준(${Math.round(hyBpNow)}bp)은 부담 구간이 아니지만 ${record20.since ? `${monthDay(record20.since)}에 시작된 ` : ''}확대 부담 판정이 이어지는 중입니다(20거래일 ${signed(record20.value, 0, 'bp')}) — ${creditReleaseText({ hyBp: hyBpNow, hy5, hy20: record20.value, latched: true })}으로 바뀝니다`)
      : '신용 지표가 부담입니다 — 수준과 5·20거래일 변화를 함께 확인합니다';
  // A 중립 names the 양호 conditions it misses, with their values; a narrowing 5-session move is stated as its figure.
  const neutralText = () => {
    const spread = mh ? creditDispersion(mh, hyObs?.asOf || null) : null;
    const misses = creditNeutralCause({ hyBp: hyBpNow, hy5, hy20: hyObs?.change20 ?? null, lowerRated: spread?.lowerRated === true,
      cccGapBp: spread?.cccBp != null ? spread.cccBp - spread.hyBp : null });
    const lead = hy5 != null && hy5 <= RULES.credit.calm5dBp ? `${hyWindowName(hyObs, 5)} ${signed(hy5, 0, 'bp')}에도 ` : '';
    return misses.length ? `${lead}신용 지표는 중립입니다 — 양호 조건 중 ${misses.join(', ')}에 걸립니다`
      : `신용 지표는 중립입니다 — 수준 ${hyBpNow == null ? '—' : `${Math.round(hyBpNow)}bp`}, ${hyWindowName(hyObs, 5)} ${hy5 == null ? '—' : signed(hy5, 0, 'bp')}`;
  };
  const creditCalm = creditVerdict === 'favorable' ? '신용 시장은 안정적입니다'
    : creditVerdict === 'burden' ? burdenText
      : creditVerdict === 'neutral' ? neutralText()
        : `신용 지표 ${STATE_LABELS.unknown} — 스프레드 기록을 기다립니다`;
  const dir = (value, up, down) => value == null ? 'unknown' : value >= up ? 'up' : value <= down ? 'down' : 'flat';
  const oilDir = fx.wtiHigh && wti20 != null && wti20 > RULES.oil.fall20dPct ? 'up' : dir(wti20, RULES.oil.rise20dPct, RULES.oil.fall20dPct);
  const nodes = [
    { id: 'oil', label: '유가 (WTI)', held: oilHeld, value: wti20 == null ? '—' : `20거래일 ${signed(wti20, 1, '%')}${oilShort}${oilHeld ? (oil?.abnormal ? ', 브렌트 비교 보류' : `, 브렌트 ${signed(oil.brent20, 1, '%')}`) : ''}`, dir: oilDir },
    { id: 'breakeven', label: '기대인플레이션', value: bei5 == null ? '—' : `${beiName} ${signed(bei5 * 100, 0, 'bp')}`, dir: dir(bei5 == null ? null : bei5 * 100, RULES.breakeven.move5dBp, -RULES.breakeven.move5dBp) },
    // The 2-year's own date: it can sit a session behind the closes (12/3 beside the 12/4 10-year).
    { id: 'policy', label: '연준 경로 (2년물)', value: pricing == null ? '—' : `${Math.abs(pricing) >= P.pricedMovePp ? `기준금리보다 ${Math.abs(pricing).toFixed(2)}%p ${pricing > 0 ? '높음(인상 예상)' : '낮음(인하 예상)'}` : '동결 근접'}${m._asOf_dgs2 ? ` · ${monthDay(asOfDay(m._asOf_dgs2))}` : ''}`, dir: dir(pricing, P.pricedMovePp, -P.pricedMovePp) },
    { id: 'rates', label: '장기금리 (10년물)', value: ratesRead.node, dir: ratesRead.dir },
    { id: 'valuation', label: '주식 밸류에이션 압력', inferred: true, value: '', dir: axisById.rates?.state === 'burden' ? 'down' : axisById.rates?.state === 'favorable' ? 'up' : 'flat' }
  ];
  // Colour by effect on stocks: every node rising is a headwind except valuation, where a fall is. A node whose fact has a
  // 시장 상태 axis takes that axis's state (rates, credit), so the chain never colours 유리 what the factor row calls 중립.
  const AXIS_OF = { rates: 'rates', credit: 'credit' };
  const fromAxis = (node) => { const state = axisById[AXIS_OF[node.id]]?.state; return state === 'burden' || state === 'favorable' ? state : state === 'neutral' ? 'flat' : null; };
  const impact = (node) => fromAxis(node) || (node.dir === 'unknown' || node.dir === 'flat' ? node.dir : (node.id === 'valuation' ? node.dir === 'down' : node.dir === 'up') ? 'burden' : 'favorable');
  const stateOf = (node) => (node.held ? 'unknown' : ({ flat: 'neutral', unknown: 'unknown' })[node.impact] || node.impact);
  // The dollar branch's own state: the 시장 상태 dollar rule (dollarRiseBurden), so 매크로's dollar row and the 유가와 달러
  // axis's dollar leg say the same; a fall past the line is the easing side.
  const dollarState = dxy20 == null ? 'unknown' : dollarRiseBurden(dxy20, fx.dxyPosition ?? null) ? 'burden' : dxy20 <= RULES.dollar.fall20dPct ? 'favorable' : 'neutral';
  const branches = [
    { id: 'dollar', label: '달러', value: dxy20 == null ? '—' : `20일 ${signed(dxy20, 1, '%')}`, dir: dir(dxy20, RULES.dollar.rise20dPct, RULES.dollar.fall20dPct), state: dollarState,
      plain: dxy20 == null ? '달러 기록이 없습니다' : Math.abs(dxy20) < 0.05 ? '달러는 한 달 새 그대로입니다' : `달러가 한 달 새 ${abs1(dxy20)} ${dxy20 > 0 ? '올랐' : '내렸'}습니다` },
    { id: 'credit', label: '하이일드 추가 금리(국채 대비)', value: hy5 == null ? '—' : `${hyWindowName(hyObs, 5)} ${signed(hy5, 0, 'bp')}${cause.wide20 && finite(record20?.value) != null ? `, ${hyWindowName(hyObs, 20)} ${signed(record20.value, 0, 'bp')}` : ''}`, dir: dir(hy5, RULES.credit.widen5dBp, -RULES.credit.widen5dBp),
      state: ['favorable', 'neutral', 'burden'].includes(creditVerdict) ? creditVerdict : 'unknown',
      plain: hy5 == null ? creditCalm : hy5 >= RULES.credit.widen5dBp ? `스프레드가 ${hyWindowName(hyObs, 5)} ${signed(hy5, 0, 'bp')} 벌어졌습니다 — ${creditCalm}` : hy5 <= -RULES.credit.widen5dBp ? `스프레드가 ${hyWindowName(hyObs, 5)} ${signed(hy5, 0, 'bp')} 좁혀졌습니다 — ${creditCalm}` : creditCalm }
  ];
  const F = flips();
  const worded = nodes.map((node) => {
    const drawn = { ...node, impact: node.held ? 'unknown' : impact(node) };
    const state = stateOf(drawn);
    const plain = nodePlain(drawn, { wti20, wti5, oilTurn, wtiHigh: fx.wtiHigh, bei5, beiName, pricing, ratesRead, rates: axisById.rates });
    const rebound = node.id === 'oil' && oilTurn && node.dir === 'down';
    const effectOnStocks = node.held ? '방향을 보류해 물가 쪽 신호로 쓰지 않습니다' : (rebound ? EFFECT.oil.rebound : EFFECT[node.id]?.[state] || '');
    // A 20-session fall turning up over 5 sessions is the oil row's own state (the rate hub and the 요약 row read it).
    // The oil node's chip in the one oil vocabulary (the rate hub's 유가 하락 row prints it).
    const word = node.id !== 'oil' ? null : node.held ? OIL_PATH_WORDS.held.word : rebound ? OIL_PATH_WORDS.rebound.word
      : node.dir === 'flat' ? (wti20 < 0 ? OIL_PATH_WORDS.shallow.word : OIL_PATH_WORDS.flat.word) : null;
    return { ...drawn, state: rebound ? 'neutral' : state, plain, effectOnStocks, flipsWhen: F[node.id], ...(word ? { word } : {}), ...(node.id === 'valuation' ? { value: plain } : {}) };
  });
  const words = branches.map((branch) => ({ ...branch, impact: branch.id === 'dollar' ? ({ neutral: 'flat' })[branch.state] || branch.state : impact(branch), effectOnStocks: EFFECT[branch.id][branch.state] || '', flipsWhen: F[branch.id] }));
  const links = chainLinks(worded, { oilHeld, wti20, wtiHigh: fx.wtiHigh, ratesRead, real5, bei5, axisById, tnx20: fx.tnx20 });
  // The 'not causation' caveat is stated once, in the method fold; the legend keeps the thresholds.
  const legend = `▲▼ 기준(시장 상태와 같음): 유가 20일 +${RULES.oil.rise20dPct}% 이상 또는 1년 범위 ${RULES.oil.rangeHighAt * 100}% 이상 / ${RULES.oil.fall20dPct}% 이하, 기대인플레이션 5거래일 ±${RULES.breakeven.move5dBp}bp, 2년물 − 기준금리 ±${P.pricedMovePp}%p, ${ratesRead.legend}, 달러 20일 ±${RULES.dollar.rise20dPct}%, 하이일드 스프레드 5거래일 ±${RULES.credit.widen5dBp}bp. 주황 테두리는 주식에 부담, 초록은 양호.`;
  return { nodes: worded, links, branches: words, legend, lead: chainLead(worded, { oilTurn, wti5, wti20 }), cite: chainCite(worded) };
}

// The chain's conclusion in at most 20 characters, for another screen's labelled link line ("매크로의 읽기: 인상 예상이 금리를
// 끌어올림 →"): the lead sentence is 매크로's alone, a neighbour quotes only this.
function chainCite(nodes) {
  const [, , policy, rates] = nodes;
  if (rates?.dir === 'up') return policy?.dir === 'up' ? '인상 예상이 금리를 올림' : policy?.dir === 'down' ? '' : '물가 밖 요인이 금리를 올림';
  if (rates?.dir === 'down') return '금리 하락, 할인율 부담 완화';
  return '';
}

// The plain clause of one node: what moved, in words, with at most one figure.
function nodePlain(node, { wti20, wti5, oilTurn, wtiHigh, bei5, beiName, pricing, ratesRead, rates }) {
  if (node.id === 'oil') {
    if (node.held) return OIL_PATH_WORDS.held.said;
    if (wti20 == null) return '유가 기록이 없습니다';
    if (wtiHigh && node.dir === 'up') return OIL_PATH_WORDS.rangeTop.said;
    const month = `유가는 한 달 새 ${abs1(wti20)} ${wti20 >= 0 ? '올랐' : '내렸'}`;
    if (oilTurn) return `${month}지만 최근 5일 ${abs1(wti5)} ${wti5 > 0 ? '반등' : '반락'}했습니다`;
    // A fall short of the path's line is the scenario rate hub's "뚜렷한 하락 아님" too.
    return wti20 < 0 && node.dir === 'flat' ? `${month}지만 ${OIL_PATH_WORDS.shallow.said}` : `${month}습니다`;
  }
  if (node.id === 'breakeven') return bei5 == null ? '기대인플레이션 기록이 없습니다' : node.dir === 'flat' ? `기대인플레이션은 ${beiName} 거의 그대로입니다` : `기대인플레이션이 ${beiName} ${node.dir === 'up' ? '올랐' : '내렸'}습니다`;
  if (node.id === 'policy') return pricing == null ? '2년물 기록이 없습니다' : node.dir === 'up' ? '채권 시장은 기준금리가 더 오를 쪽을 반영합니다' : node.dir === 'down' ? '채권 시장은 기준금리 인하 쪽을 반영합니다' : '채권 시장은 기준금리 동결 근처를 반영합니다';
  // The node is the 20-session window (its value line); the sentence names it, since the same screen can show a day's move.
  if (node.id === 'rates') return node.dir === 'up' ? '10년 금리가 20거래일 동안 올랐습니다' : node.dir === 'down' ? (rates?.growthScare ? '10년 금리가 20거래일 동안 내렸지만 주가도 약해 경기 걱정 쪽입니다' : '10년 금리가 20거래일 동안 내렸습니다') : ratesRead.node === '—' ? '10년 금리 기록이 없습니다' : '10년 금리는 20거래일로는 큰 방향이 없습니다';
  return EFFECT.valuation[node.impact === 'burden' ? 'burden' : node.impact === 'favorable' ? 'favorable' : 'neutral'];
}

// The links between nodes, each { id, from, to, plain }: same-way moves along the path, opposite moves, and the readings
// the rates and policy nodes carry. Not drawn on the face (chainLead picks the one that is); the AI and the checks read them.
function chainLinks(nodes, { oilHeld, wti20, wtiHigh, ratesRead, real5, bei5, axisById, tnx20 }) {
  const [oil, bei, policy, rates] = nodes;
  const links = [];
  const add = (id, from, to, plain) => links.push({ id, from, to, plain });
  // The full Brent–WTI paragraph is shown once, under the WTI chart (macro-board); the chain points there.
  if (oilHeld) add('oil-held', 'oil', 'breakeven', '유가 고리는 브렌트와 WTI가 엇갈려 판단을 보류합니다 — 두 유가의 같은 날 비교는 WTI 원유 차트 설명에 있습니다.');
  if (!oilHeld && ['up', 'down'].includes(oil.dir) && oil.dir === bei.dir) add('oil-breakeven', 'oil', 'breakeven', `유가(20일)와 기대인플레이션(5거래일)이 함께 ${oil.dir === 'up' ? '오르고' : '내리고'} 있습니다 — 유가가 물가 예상으로 옮겨 가는 경로와 같은 방향이지만, 관측 기간이 달라 인과를 확인한 것은 아닙니다.`);
  // 2년물은 프리미엄을 분리하지 못한 대용 지표 — the link states the observation, not a priced count.
  if (policy.dir === 'up') add('policy', 'policy', 'rates', '2년물이 기준금리 중간값보다 높습니다. 기간 프리미엄이 섞여 있어 추가 인상 예상으로 단정하지 않습니다.');
  if (policy.dir === 'down') add('policy', 'policy', 'rates', '2년물이 기준금리 중간값보다 낮습니다. 기간 프리미엄이 섞여 있어 인하 예상으로 단정하지 않습니다.');
  // With no breakeven move (node 'unknown') the line no longer reads it as '번지지 않음'.
  if (!oilHeld && oil.dir === 'up' && bei.dir !== 'up') add('oil-up', 'oil', 'breakeven', wtiHigh ? '유가가 1년 범위 상단에 있어 물가 부담 요인입니다.' : bei.dir === 'unknown' ? `유가가 20일 동안 ${signed(wti20, 1, '%')} 올랐습니다 — 기대인플레이션으로 번지는지는 같은 날 값이 없어 보류합니다.` : `유가가 20일 동안 ${signed(wti20, 1, '%')} 올랐습니다 — 아직 기대인플레이션으로 크게 번지지는 않았습니다.`);
  if (ratesRead.rise) add('rates-rise', 'rates', 'valuation', `${ratesRead.rise}${real5 != null && bei5 != null && real5 > bei5 && real5 > 0 ? ' — 실질금리 우위는 5거래일 관측 기준이며(20일 전체 분해는 자료가 없음), 그 관측은 성장주 밸류에이션 부담 쪽과 같은 방향입니다' : ''}.`);
  // A fall with stocks falling is the axis's growth-scare 중립, not a lighter discount rate.
  const growthScare = axisById.rates?.growthScare;
  if (rates.dir === 'down') add('rates-fall', 'rates', 'valuation', axisById.rates && axisById.rates.state !== 'favorable'
    ? `10년물 20거래일 ${signed(axisById.rates.decidedBy?.d20 ?? tnx20, 0, 'bp')}${growthScare ? `, S&P 500 20거래일 ${signed(growthScare.spx20, 1, '%')}` : ''} — 금리 지표 ${axisById.rates.stateLabel}.`
    : `10년물이 20일 동안 ${signed(axisById.rates?.decidedBy?.d20 ?? tnx20, 0, 'bp')} 내려 할인율 부담이 줄고 있습니다.`);
  // Codex browser audit H15: two neighbours on the textbook path moving apart is a question to check, not a working arrow.
  for (const [from, to] of [[oil, bei], [bei, rates]]) { // the policy node is a level against the target, not a move
    if (from.held || !['up', 'down'].includes(from.dir) || !['up', 'down'].includes(to.dir) || from.dir === to.dir) continue;
    add(`${from.id}-${to.id}-against`, from.id, to.id, `${withTopicParticle(from.label)} ${from.dir === 'up' ? '올랐는데' : '내렸는데'} ${withTopicParticle(to.label)} ${to.dir === 'up' ? '올라' : '내려'} 반대로 움직였습니다. 다른 요인이 더 큰지, 관측 기간이 달라서인지 확인할 지점입니다.`);
  }
  return links;
}

// The one link sentence the face draws: how oil and the 10-year moved against each other, what pushed rates and where the
// weight lands. Two sentences, each with at most one figure.
function chainLead(nodes, { oilTurn, wti5, wti20 }) {
  const [oil, , policy, rates, valuation] = nodes;
  const pushed = policy.dir === 'up' ? '연준이 금리를 더 올린다는 예상' : policy.dir === 'down' ? null : '물가 밖의 요인(국채 공급·해외 금리)';
  const weight = valuation.impact === 'burden' ? ' 그 부담은 비싼 성장주(반도체·AI)에 먼저 갑니다.' : '';
  if (!oil.held && oil.dir === 'down' && rates.dir === 'up') {
    const rebound = oilTurn ? `(최근 5일은 ${abs1(wti5)} 반등)` : '';
    return `유가는 한 달 새 ${abs1(wti20)} 내렸는데${rebound} 장기 금리는 올랐습니다.${pushed ? ` 금리를 끌어올린 쪽은 유가가 아니라 ${pushed}으로 보입니다.` : ''}${weight}`;
  }
  if (!oil.held && oil.dir === 'up' && rates.dir === 'up') return `유가와 10년 금리가 함께 올랐습니다. 물가 예상을 거쳐 금리를 밀어 올리는 경로가 움직이는 중입니다.${weight}`;
  if (!oil.held && oil.dir === 'up' && rates.dir === 'down') return '유가는 올랐는데 10년 금리는 내렸습니다. 물가보다 경기 걱정이 금리를 끌어내리는 쪽일 수 있습니다.';
  if (!oil.held && oil.dir === 'down' && rates.dir === 'down') return '유가와 10년 금리가 함께 내려 물가와 할인율 부담이 같이 줄었습니다.';
  if (rates.dir === 'up') return `10년 금리가 올랐습니다.${pushed ? ` 유가는 큰 방향이 없어 금리를 끌어올린 쪽은 ${pushed}으로 보입니다.` : ''}${weight}`;
  if (rates.dir === 'down') return `${rates.plain} ${valuation.plain}.`;
  return `${oil.plain}. ${rates.plain}.`;
}

// Each spread tier's level inside its own recorded range — the 10/50/90th percentiles of every observation kept (about
// three years) and where today sits. A quantile band, never a fixed '150bp' line. A tier enters only when its record
// starts with the others' (within a month).
const TIERS = Object.freeze([['igOas', '투자등급'], ['hyOas', '하이일드'], ['bbOas', 'BB'], ['bOas', 'B'], ['cccOas', 'CCC']]);
const SAME_RECORD_DAYS = 31;
// The level's place in its record is credit-read.js oasLevelRecord, the one the credit reading prints ("기록 상단(상위 5%)"),
// so the picture and the sentence never rank the same level twice; the band edges are this picture's own.
function spreadRange(macroHistory, id, label) {
  const rows = oasLevelRows(macroHistory, id);
  const record = oasLevelRecord(macroHistory, id, null, rows);
  if (!record) return null;
  const sorted = rows.map(([, value]) => value).sort((a, b) => a - b);
  const at = (q) => quantileSorted(sorted, q); // the shared R7 quantile
  return { id, label, now: rows.at(-1)[1], p10: at(0.1), p50: at(0.5), p90: at(0.9), min: sorted[0], max: sorted.at(-1), pct: record.pct, from: record.since, to: record.date, n: record.n };
}
export function creditRanges(macroHistory) {
  const all = TIERS.map(([id, label]) => spreadRange(macroHistory, id, label)).filter(Boolean);
  const first = all.map((range) => range.from).sort()[0];
  const ranges = all.filter((range) => (Date.parse(range.from) - Date.parse(first)) / 86400000 <= SAME_RECORD_DAYS);
  if (!ranges.length) return null;
  const out = ranges.filter((range) => range.pct >= 90 || range.pct <= 10);
  const lead = (out.length ? out : ranges).sort((a, b) => Math.abs(b.pct - 50) - Math.abs(a.pct - 50))[0];
  const rest = ranges.filter((range) => range !== lead).map((range) => range.label).join('·');
  // The other tiers in words (the band edges are the picture's), so the line carries the lead tier's two figures only.
  const place = (range) => range.pct >= 90 ? '기록 상단' : range.pct <= 10 ? '기록 하단' : '범위 안';
  const others = ranges.filter((range) => range !== lead);
  const restText = others.every((range) => place(range) === '범위 안') ? `${withTopicParticle(rest)} 범위 안입니다.` : `${others.map((range) => `${range.label} ${place(range)}`).join(', ')}입니다.`;
  const since = `${lead.from.slice(0, 4)}년 ${Number(lead.from.slice(5, 7))}월 이후`;
  // A spread is a gap over Treasuries: %p, never % (the 하이일드 금리 8.42% is the yield, a different number).
  for (const range of ranges) range.unit = '%p';
  return { ranges, since, line: `${lead.label} 추가 금리 ${lead.now.toFixed(2)}%p는 ${since} 기록의 ${lead.pct}% 위치입니다.${others.length ? ` ${restText}` : ''}` };
}

const CREDIT_MARKET = Object.freeze({ favorable: '시장 전체 신용은 안정적', neutral: '시장 전체 신용은 보통', burden: '시장 전체 신용도 부담 구간', unknown: '시장 전체 신용은 판정 전' });
/**
 * The one credit sentence: the market-wide verdict (the 시장 상태 credit axis state) reconciled with the stress the verdict
 * does not weigh — the lowest tier (CCC) high in its own record and the researched single names at a record (CDS rows of
 * research-reference.json, group credit-single-name). 매크로 › 신용 draws it; 테마와 섹터 › AI quotes the same text.
 * → { state, text, clause, cccPct, names } — `clause` is the 요약 row's short form, with no figure.
 */
export function creditRead({ state = 'unknown', macroHistory = null, research = null } = {}) {
  const key = CREDIT_MARKET[state] ? state : 'unknown';
  const ccc = creditRanges(macroHistory)?.ranges.find((range) => range.id === 'cccOas') || null;
  const cccHigh = ccc && ccc.pct >= 90 ? ccc : null;
  const highs = (research?.rows || []).filter((row) => !row.stale && /CDS/.test(String(row.label || '')) && /최고/.test(String(row.record || '')));
  const names = [...new Set(highs.map((row) => String(row.label).split(' ')[0]))].slice(0, 2);
  const record = highs.length && highs.filter((row) => names.includes(String(row.label).split(' ')[0])).every((row) => /사상 최고/.test(row.record)) ? '사상 최고' : '최고 수준';
  // The record in plain words: "2023년 12월 이후 기록의 상위 1% 안" (not "자체 기록의 99% 위치").
  const since = cccHigh ? `${cccHigh.from.slice(0, 4)}년 ${Number(cccHigh.from.slice(5, 7))}월 이후` : '';
  const parts = [cccHigh ? `최하위 등급(CCC)의 추가 금리는 ${since} 기록의 상위 ${Math.max(1, 100 - cccHigh.pct)}% 안까지 벌어졌${names.length ? '고' : '습니다'}` : null,
    names.length ? `AI에 빚을 많이 낸 ${names.join('·')}의 부도 대비 비용은 ${record}입니다` : null].filter(Boolean);
  const market = CREDIT_MARKET[key];
  // The short form still says what it means for stocks (the 요약 row's so-what), never a bare state word.
  const plainSo = { favorable: '이라 주식에 부담이 작음', neutral: '이라 주식에 큰 부담은 아님' }[key] || '';
  if (!parts.length) return { state: key, text: `${market}입니다.`, clause: `${market}${plainSo}`, cccPct: ccc?.pct ?? null, names };
  return { state: key, text: `${market}${key === 'burden' ? '이고' : '이지만'}, ${parts.join(' ')}.`, clause: `${market}, ${[cccHigh && '저신용 회사채', names.length && 'AI 차입 기업'].filter(Boolean).join('·')}의 자금 조달은 부담`, cccPct: ccc?.pct ?? null, names };
}
