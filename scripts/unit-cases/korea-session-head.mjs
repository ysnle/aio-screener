// 시장 상태 › 한국 head (DESIGN §6.1-1): one sentence on every KRX session. The run or the round level when the session has
// one; otherwise the session in plain words — KOSPI's way, KOSDAQ beside it and which moved more — with the figures left to
// the index cards (12/4 live: -5.0% after five days up printed "12/4 마감, 코스피 5,241.55 (-5.0%, 5거래일 +6.6%)").
export default async function run({ load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(msg); };
  const { koreaSessionHead } = await load('src/domain/market/korea/korea-session-link.js');
  const { resolveMarketCalendarSession } = await load('src/domain/market/session/market-calendar.js');
  const { sentencesOf, countNumbers } = await load('scripts/lib/screen-structure.mjs');
  const { fitsHead } = await load('src/domain/content/head-sentence.js');
  const dates = [];
  for (let t = Date.parse('2026-10-01T12:00:00Z'); ; t += 86400000) {
    const date = new Date(t).toISOString().slice(0, 10);
    if (date > '2026-12-04') break;
    if (resolveMarketCalendarSession({ market: 'KR', date }).status === 'open') dates.push(date);
  }
  // Closes that alternate ±1% (a one-session sd near 1%, the last of them down so no run starts before the moves), then the
  // given moves (percent) on the last sessions. The size word is the move against that sd (move-size.js tiers).
  const series = (moves) => { let value = 1000; const start = dates.length - moves.length; return dates.map((_, i) => (value *= 1 + (i >= start ? moves[i - start] : i === 0 ? 0 : (start - i) % 2 ? -1 : 1) / 100)); };
  const history = (kospi, kosdaq) => { const a = series(kospi), b = kosdaq ? series(kosdaq) : null; return dates.map((date, i) => ({ date, kospi: a[i], ...(b ? { kosdaq: b[i] } : {}) })); };

  const fell = koreaSessionHead(history([1, 1.5, 1, 2, 1, -5], [1, 1, 1, 1, 1, -6]));
  const text = fell?.said?.text || '';
  ok(text === '12/4 코스피가 크게 내렸고, 코스닥은 더 크게 내렸습니다.', `v60.86 a session with no run reads the KOSPI and KOSDAQ way in words (${text})`);
  ok(sentencesOf(text).length === 1 && countNumbers(text) <= 2 && fitsHead(text) && !/마감,/.test(text), `v60.86 the no-run head is one short sentence without the figure strip (${text})`);
  const apart = koreaSessionHead(history([1, -1, 1], [1, 1, -0.8]))?.said?.text || '';
  ok(apart === '12/4 코스피는 올랐고, 코스닥은 내렸습니다.', `v60.86 KOSPI and KOSDAQ apart are both named (${apart})`);
  const kospiOnly = koreaSessionHead(history([1, -1, 1]))?.said?.text || '';
  ok(kospiOnly === '12/4 코스피가 올랐습니다.', `v60.86 without KOSDAQ the head names KOSPI alone (${kospiOnly})`);
  // v60.86 (Friday replay): the size word is computed against the KOSPI's own sd — a move inside its usual range is 소폭,
  // and -5% on a 3% sd series is still 크게 (the ledger's major tier), not a fixed 3% line.
  const small = koreaSessionHead(history([1, -1, 0.3]))?.said?.text || '';
  ok(small === '12/4 코스피가 소폭 올랐습니다.', `v60.86 a move under the series' sd is 소폭 (${small})`);
  const wide = (moves) => { let value = 1000; const start = dates.length - moves.length; return dates.map((_, i) => (value *= 1 + (i >= start ? moves[i - start] : i === 0 ? 0 : (start - i) % 2 ? -3 : 3) / 100)); };
  const volatile = wide([-1, 1, -5]);
  const friday = koreaSessionHead(dates.map((date, i) => ({ date, kospi: volatile[i] })))?.said?.text || '';
  ok(friday === '12/4 코스피가 크게 내렸습니다.', `v60.86 -5% on a 3% sd is the ledger's major tier, 크게 (${friday})`);
  const usual = wide([-1, 1, -2.5]);
  const ordinary = koreaSessionHead(dates.map((date, i) => ({ date, kospi: usual[i] })))?.said?.text || '';
  ok(ordinary === '12/4 코스피가 내렸습니다.', `v60.86 -2.5% on a 3% sd carries no size word (${ordinary})`);
  const ran = koreaSessionHead(history([1, 1, 1], [1, 1, 1]))?.said?.text || '';
  ok(/3거래일 연속 올랐습니다/.test(ran), `v60.86 a run still leads the head (${ran})`);
}
