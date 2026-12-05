// The one reading of foreign investors' KOSPI net purchases that every screen quotes (시장 상태 › 시나리오와 한국, 금리와 환율 ›
// 환율): the two windows named together, so one screen saying "외국인은 사고 있어" (five sessions) and another "20거래일
// 순매도" cannot read as a contradiction. 12/2: +6.0조 over five sessions, -5.4조 over twenty.
// Input: the flow view of src/data/kr-investor-flows.js (buildKrInvestorFlowView). No figures in the clauses: the amounts are
// 시장 상태 › 한국's table.

// 시장 상태 › 한국's lede is korea-session-read.js (the day's flow first, then these windows); 12/4 the old head line here
// said "외국인 순매수가 받치는 가운데" on a day foreigners sold -9,958억.

const side = (value) => (Number.isFinite(value) && Math.round(value) !== 0 ? (value > 0 ? '매수' : '매도') : null);

/**
 * @returns {null|{date:string, day:number|null, sum5:number|null, sum20:number|null, side5:'매수'|'매도'|null,
 *   side20:'매수'|'매도'|null, turned:boolean, clause:string, turnNote:string, short:string}}
 *   clause — "외국인은 최근 5거래일 코스피를 순매수했지만 20거래일로는 순매도" (no ending; the caller ends it);
 *   turnNote — the five-session side when it differs from the twenty-session one, as a sentence ("" otherwise);
 *   short — the link line's quoted state ("외국인 5일 순매수·20일 순매도", at most 20 characters).
 */
export function foreignFlowRead(view) {
  const market = view?.state === 'ok' ? view.markets?.find((item) => item.id === 'kospi' && !item.stale) : null;
  const trend = market?.trends?.find((item) => item.id === 'foreign');
  const row = market?.rows?.find((item) => item.id === 'foreign');
  if (!trend) return null;
  const side5 = side(trend.sum5), side20 = side(trend.sum20);
  if (!side5 && !side20) return null;
  const turned = !!(side5 && side20 && side5 !== side20);
  const clause = turned ? `외국인은 최근 5거래일 코스피를 순${side5}했지만 20거래일로는 순${side20}`
    : side5 && side20 ? `외국인은 최근 5거래일과 20거래일 모두 코스피를 순${side5}`
      : side5 ? `외국인은 최근 5거래일 코스피를 순${side5}` : `외국인은 최근 20거래일 코스피를 순${side20}`;
  const short = turned ? `외국인 5일 순${side5}·20일 순${side20}` : `외국인 ${side5 ? '5일' : '20일'} 순${side5 || side20}`;
  // The latest day's side: a selling day inside a buying week is said as such by every quoting sentence (bridges.js).
  const daySide = side(row?.value);
  return { date: market.date, day: Number.isFinite(row?.value) ? row.value : null, sum5: trend.sum5 ?? null, sum20: trend.sum20 ?? null,
    side5, side20, daySide, dayAgainst: !!(daySide && side5 && daySide !== side5), turned, clause, turnNote: turned ? `다만 최근 5거래일은 순${side5}로 돌아섰습니다.` : '', short };
}
