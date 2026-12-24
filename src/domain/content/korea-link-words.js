// The words of the 한국 tab's link (domain/market/korea/korea-session-link.js): the US semiconductor session, the KOSPI
// session after it, and foreign investors' net purchases on KOSPI. Fixed text; every figure is a claim slot.
export const KOREA_LINK_WORDS = Object.freeze({
  pending: '{usDay} 미국 반도체(SOX) {m}는 아직 한국 장에 반영되지 않았습니다.',
  // The KRX session that first trades on the pending US session (12/4 → 12/7(월)), with the Nasdaq 100 of that session.
  pendingNext: '{nd} 한국장이 이 {way} 뒤 처음 열립니다.',
  pendingNextWith: '{nd} 한국장이 이 {way} 뒤 처음 열립니다(같은 미국장 나스닥 100 {n}).',
  // Another screen's short quote of the same order (오늘's 한국장 block): the session that opens next and which way the US
  // semis went, no figure — the sentences above are 시장 상태 › 한국's (DESIGN §6.1-2: one view owns a reading sentence).
  pendingQuote: '미국 반도체 {way} 뒤 첫 한국장은 {nd}입니다.',
  // That KRX session is the one trading now: one sentence instead of "아직 반영되지 않았습니다 … 처음 열립니다", said at
  // 12/11 10:00 of a session already -4%.
  pendingTrading: '{usDay} 미국 반도체(SOX) {m} 뒤 첫 한국장인 {nd} 장이 지금 진행 중입니다.',
  // The live KRX session, said before any close (korea-session-link.js koreaLiveSaid): its moment, its state (진행 중, or
  // past 15:30 마감 직후(종가 집계 전) until the close is published), then the two indexes.
  live: '{day} {at} 기준 한국장 {state}, 코스피 {k}{q}',
  liveKosdaq: ', 코스닥 {q}',
  pair: Object.freeze({
    // Two sentences of two figures each (a date and a move), not one of four.
    same: '{usDay} 미국 반도체(SOX)는 {m}였습니다. 뒤이은 {krDay} 코스피도 {k}로 같은 방향이었습니다.',
    opposite: '{usDay} 미국 반도체(SOX)는 {m}였습니다. 뒤이은 {krDay} 코스피는 {k}로 반대로 움직였습니다.',
    flat: '{usDay} 미국 반도체(SOX)는 {m}였습니다. 뒤이은 {krDay} 코스피는 {k}로 거의 움직이지 않았습니다.'
  }),
  // The day's figure, then the two sums in their own sentence.
  // 순매매 (net, signed): "순매수 -9,958억" read as a buy of a negative amount on 12/4.
  flows: '{day} 코스피 외국인 순매매는 {v}입니다.',
  flowsWith: '{day} 코스피 외국인 순매매는 {v}, 기관은 {i}입니다.',
  flowSums: '{parts}입니다.',
  // The windows in words (한 주 = 5거래일, 한 달 = 20거래일).
  sum5: '한 주 합은 {s}',
  sum20: '한 달 합은 {s}',
  // Every meaning ends on what to check next (DESIGN §6.2 C5: the 한국 view's first screen carries its next check).
  meaning: Object.freeze({
    // A sum's sign is a sum, not a run: "한 달 이어진 매도" was said from a negative 20-session sum alone.
    'buy-early': '하루 순매수로는 매도세가 꺾였다고 보기 어렵습니다. 한 주와 한 달 합은 아직 순매도입니다. 한 주 합이 순매수로 돌아서는지가 확인 지점입니다.',
    'buy-turning': '한 주 합이 이날 순매수로 돌아섰고, 한 달 합은 아직 순매도입니다. 한 달 합까지 돌아서는지가 다음에 볼 것입니다.',
    'buy-week': '한 주 합은 순매수, 한 달 합은 아직 순매도입니다. 한 달 합까지 돌아서는지가 다음에 볼 것입니다.',
    // So-what: a rise foreign money sold into has the weaker footing (12/10 phone head carried no consequence).
    'sell-up': '코스피는 올랐지만 외국인이 판 상승이라, 오름세를 이어갈 힘은 아직 약한 쪽입니다. 외국인 매도가 멈추는지가 다음에 볼 것입니다.',
    'sell-down': '외국인은 이날도 최근 20거래일 합계로도 순매도해 코스피에 부담입니다. 다음 거래일에는 매도세가 줄어드는지 봅니다.',
    'buy-ongoing': '하루 순매수이고 한 달 합도 순매수라 지수를 받치는 쪽입니다. 한 주 합이 순매수인지가 다음에 볼 것입니다.',
    'sell-holding': '하루 순매도이고, 한 달 합은 아직 순매수입니다. 한 주 합까지 순매도로 돌아서는지가 다음에 볼 것입니다.'
  }),
  label: Object.freeze({ session: '미국장과 한국장', flows: '외국인 수급' }),
  // A large KOSPI session's one sentence beside the index line (koreaBigMoveSaid): what the data has around it, each
  // piece absent without its figure.
  bigMove: Object.freeze({
    semis: '앞선 {usDay} 반도체(SOX) {m}',
    // 12/3 코스피 +3.2% after 12/2 반도체(SOX) -2.6%: the US session did not lead this one, and the line says so.
    semisAgainst: '앞선 {usDay} 반도체(SOX)는 {m}로 반대 방향',
    flows: '{day} 순매수 {parts}',
    flowPart: '{who} {v}',
    // The history's won row is the 08:00 KST cut, so its one-session move is said up to that cut, dated (A-06: one bare won
    // figure beside the 08:00-cut live cell read as two values of one move; the row dated the KOSPI day is cut after it).
    won: '원/달러 {w}({cut} 08:00까지 하루)',
    said: '{parts}.'
  })
});
