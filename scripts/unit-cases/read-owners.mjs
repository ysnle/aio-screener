// One owner per read (v60.85 review): the KRX end a US-dated block may read, the KOSPI leg of the won split, one KRX index
// record, the retest the rebound and 심리 both print, the six-month peak walk, the session's participation from its own
// advance ratio, the 금리와 환율 FX row's head, the tie index of a listing whose market has none, and a scheduled-event
// registry with no expired row at its latest review.
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export default async function run({ load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(msg); };
  const { resolveMarketCalendarSession, countOpenSessionsBetween } = await load('src/domain/market/session/market-calendar.js');
  const { fieldThrough, fieldWindowChange } = await load('src/domain/market/session/market-windows.js');
  const { buildCloseSeries } = await load('src/domain/market/session/close-series.js');
  const { windowPeak } = await load('src/domain/market/session/window-peak.js');
  const { koreaMoveRecord } = await load('src/domain/briefing/market-read.js');
  const { buildKrwDecomposition } = await load('src/domain/macro/krw-decomposition.js');
  const kr = await load('src/domain/market/korea/kr-index-record.js');
  const { currentRetest, episodeLowOf } = await load('src/domain/market/story/rebound.js');
  const { buildSentimentModel } = await load('src/domain/market/sentiment/sentiment-model.js');
  const { buildMarketOpening } = await load('src/domain/market/story/market-story.js');
  const { sessionShapeOf } = await load('src/domain/market/story/screen-tie.js');
  const { sessionParticipation, sessionAdvanceRatio } = await load('src/domain/market/story/session-shape.js');
  const { buildMacroRead } = await load('src/domain/macro/macro-read.js');
  const { tieIndexFor } = await load('src/domain/entity/stock-session-tie.js');
  const { listingMarketOfSymbol } = await load('src/domain/market/session/session-time.js');
  const { SCHEDULED_EVENTS, scheduledEventProblems } = await load('src/domain/briefing/scheduled-events.js');

  const open = (market, date) => resolveMarketCalendarSession({ market, date }).status === 'open';
  const at = (iso) => Date.parse(iso);

  // 1. The KRX end of a block dated by a US close: the latest KRX session at the clock, never after the next US session.
  const krEnd = (through, iso) => fieldThrough('kospi', through, at(iso));
  ok(krEnd('2026-11-30', '2026-12-01T11:00:00Z') === '2026-12-01', 'v60.85 the current page (US 11/30, KST 12/1 evening) reads the 12/1 KOSPI');
  ok(krEnd('2026-12-01', '2026-12-01T23:30:00Z') === '2026-12-01', 'v60.85 a Korean morning before the open (US 12/1 closed) reads the 12/1 KOSPI');
  ok(krEnd('2026-11-27', '2026-11-30T11:00:00Z') === '2026-11-30', 'v60.85 a Monday KST evening (US Friday) reads Monday\'s KOSPI');
  ok(krEnd('2026-10-30', '2026-12-01T11:00:00Z') === '2026-11-02', `v60.85 a past US 10/30 close reads the 11/2 KOSPI at most, never 12/1: ${krEnd('2026-10-30', '2026-12-01T11:00:00Z')}`);
  ok(!open('US', '2026-11-26') && krEnd('2026-11-25', '2026-12-01T11:00:00Z') === '2026-11-27', 'v60.85 a US holiday (11/26) moves the next US session to 11/27, so the KRX end is 11/27');
  ok(!open('KR', '2026-10-09') && open('US', '2026-10-09') && krEnd('2026-10-08', '2026-12-01T11:00:00Z') === '2026-10-08', 'v60.85 a KRX holiday on the next US session (10/9) leaves the KRX end at 10/8');
  ok(krEnd(null, '2026-12-01T11:00:00Z') === '2026-12-01' && fieldThrough('spx', '2026-10-30', at('2026-12-01T11:00:00Z')) === '2026-10-30', 'v60.85 no through is the latest KRX session; a US field keeps its through');

  // A fixture: every calendar day a row; US fields on US sessions, KRX fields on KRX sessions.
  const days = [];
  for (let t = at('2025-06-02T12:00:00Z'); t <= at('2026-12-01T12:00:00Z'); t += 86400000) days.push(new Date(t).toISOString().slice(0, 10));
  const us = days.filter((date) => date <= '2026-11-30' && open('US', date));
  const krDays = days.filter((date) => open('KR', date));
  const history = days.map((date) => {
    const row = { date };
    const i = us.indexOf(date);
    if (i >= 0) Object.assign(row, { spx: 6000 + i, dxy: 100 + Math.sin(i / 3), usdkrw: 1300 + 2 * Math.sin(i / 3) + (i % 4), gold: 100 + (i % 9) });
    const k = krDays.indexOf(date);
    if (k >= 0) Object.assign(row, { kospi: 3000 + 10 * k + (k % 3) * 7, kosdaq: 900 + 2 * k });
    return row;
  });
  const nowMs = at('2026-12-01T09:00:00Z');

  // 2. The won split's KOSPI leg is the one per-market window of its US basis.
  const krw = buildKrwDecomposition(history, { nowMs });
  const leg = fieldWindowChange(history, 'kospi', 20, { through: '2026-11-30', nowMs });
  ok(krw.available && leg.to.date === '2026-12-01' && Math.abs(krw.kospiMove - leg.pct) < 1e-9, `v60.85 the won split's KOSPI leg is the 20-KRX-session window to 12/1: ${krw.kospiMove} vs ${leg?.pct}`);
  const past = fieldWindowChange(history, 'kospi', 20, { through: '2026-10-30', nowMs });
  ok(Math.abs(buildKrwDecomposition(history, { through: '2026-10-30', nowMs }).kospiMove - past.pct) < 1e-9 && past.to.date === '2026-11-02', `v60.85 an archived won split reads the KOSPI to 11/2, not today's: ${past?.to?.date}`);

  // 3. One KRX index record: the 한국 tab's KOSDAQ card and the briefing's KOSPI read the same function.
  ok(!('krIndexMoveRecord' in kr), 'v60.85 kr-index-record.js no longer carries a second record body');
  const kosdaq = koreaMoveRecord(history, { now: nowMs, field: 'kosdaq' });
  const kosdaqSeries = buildCloseSeries(history, 'kosdaq', { through: '2026-12-01' });
  ok(kosdaq?.date === '2026-12-01' && Math.abs(kosdaq.d1 - (kosdaqSeries.at(-1).value / kosdaqSeries.at(-2).value - 1) * 100) < 1e-9
    && koreaMoveRecord(history, { now: nowMs }).d1 !== kosdaq.d1, 'v60.85 koreaMoveRecord reads either KRX index by field, memoised per field');

  // 4. The retest both readers print: only on or after the current episode's low (rebound.js).
  const retestPath = (tail) => {
    const path5 = [...Array(70).fill(100), 90, 93, 95, 95, 95, 95, 95, 89, ...tail];
    return path5.map((value, i) => ({ date: us[us.length - path5.length + i], spx: value, ndx: value * 10, vix: i === 70 ? 30 : i === 77 ? 25 : 20, vix3m: 20, fg: 50 }));
  };
  const deeper = retestPath([88, 85, 88, 90, 92]); // the 85 low after the 89 retest
  const held = retestPath([91, 93, 94]); // the retest is the low
  const termRetest = (rows) => buildSentimentModel({ history: rows, now: at(`${rows.at(-1).date}T22:00:00Z`) }).cards.find((card) => card.id === 'term')?.retest || null;
  ok(episodeLowOf(deeper)?.date === deeper[79].date && termRetest(deeper) === null, `v60.85 심리 drops a retest dated before the episode low: ${JSON.stringify(termRetest(deeper))}`);
  ok(termRetest(held)?.date === held[77].date, `v60.85 심리 keeps a retest that is the episode's low: ${JSON.stringify(termRetest(held))}`);
  ok(currentRetest({ date: '2026-11-17' }, '2026-11-20') === null && currentRetest({ date: '2026-11-20' }, '2026-11-20')?.date === '2026-11-20' && currentRetest(null, '2026-11-20') === null,
    'v60.85 a retest is current only on or after the low');

  // 5. The six-month peak walks back from the end and stops at the window's edge; ties keep the earliest close.
  const flatPeak = history.map((row) => (row.gold != null ? { ...row, gold: 200 } : row));
  const full = (rows) => { const series = buildCloseSeries(rows, 'gold'); const last = series.at(-1);
    return series.filter((point) => countOpenSessionsBetween(point.date, last.date, 'US') < 126).reduce((best, point) => (!best || point.value > best.value ? point : best), null); };
  ok(JSON.stringify(windowPeak(history, 'gold', 126)) === JSON.stringify(full(history)) && windowPeak(flatPeak, 'gold', 126).date === full(flatPeak).date,
    `v60.85 the walk-back peak is the whole-window peak, earliest on ties: ${JSON.stringify(windowPeak(flatPeak, 'gold', 126))}`);

  // 6. 오늘's session line and 시장 폭's tie read one participation from the same advance ratio (11/30: 38% advancing).
  // The leaders +1.3%, the equal weight +1.1%: both up, together (broad-up) — the shape alone read "함께 올랐습니다".
  const sessionRows = us.slice(-40).map((date, i, list) => {
    const n = i === list.length - 1 ? i - 1 : i;
    const up = (base, step, pct) => (i === list.length - 1 ? (base + step * n) * (1 + pct / 100) : base + step * n);
    return { date, ndx: up(20000, 1, 1.3), spx: up(6000, 1, 1.2), rsp: up(180, 0.01, 1.1), sox: up(5000, 1, 1.5), ...(i === list.length - 1 ? { advanceRatio: 0.38 } : {}) };
  });
  const opening = buildMarketOpening({ history: sessionRows });
  const shape = sessionShapeOf(opening);
  const ratio = sessionAdvanceRatio(sessionRows, opening.asOf);
  ok(opening.asOf === '2026-11-30' && shape === 'broad-up' && ratio === 0.38 && sessionParticipation(shape, ratio) === 'narrow' && /상승이 주도주에 몰린 날/.test(opening.session?.moves?.text || ''),
    `v60.85 a broad-up shape with 38% advancing is narrow on both 오늘 and 시장 폭: ${shape} ${ratio} ${opening.session?.moves?.text}`);
  const wide = buildMarketOpening({ history: sessionRows.map((row) => (row.advanceRatio ? { ...row, advanceRatio: 0.62 } : row)) });
  ok(!/몰린 날/.test(wide.session?.moves?.text || '') && sessionParticipation(sessionShapeOf(wide), 0.62) === 'broad', `v60.85 62% advancing reads broad on both: ${wide.session?.moves?.text}`);

  // 7. The 금리와 환율 FX row is the macro read's head: the 시장 상태 row with the shared headline, as volatilityHead.
  const regime = { available: true, axes: [{ id: 'korea', state: 'neutral', label: '환율', read: 'fixture' }, { id: 'volatility', state: 'neutral', label: '변동성', read: 'fixture', evidence: [['VIX', '21.96']] }] };
  const macroRead = buildMacroRead({ regime, history: [], nowMs });
  ok(macroRead.koreaHead?.id === 'korea' && macroRead.koreaHead.shared === true && macroRead.koreaHead.headline === (macroRead.sharedGauges.korea?.headline || null)
    && macroRead.koreaHead.gauge === (macroRead.sharedGauges.korea?.gauge || null) && macroRead.volatilityHead?.headline === 'VIX 21.96', `v60.85 the FX row and the volatility head read the shared headline: ${JSON.stringify(macroRead.koreaHead)}`);
  ok(buildMacroRead({ regime: { available: true, axes: [] }, history: [], nowMs }).koreaHead === null, 'v60.85 no 시장 상태 FX row, no head');

  // 8. A listing whose market has no tie index gets none (listingMarketOfSymbol), not 나스닥 100.
  for (const sym of ['8035.T', '6702.T', '285A.T', '2454.TW']) ok(listingMarketOfSymbol(sym) === 'INTL' && tieIndexFor(sym) === null, `v60.85 ${sym} has no tie index: ${tieIndexFor(sym)?.id}`);
  ok(tieIndexFor('NVDA')?.id === 'ndx' && tieIndexFor('005930.KS')?.id === 'kospi' && tieIndexFor('247540.KQ')?.id === 'kosdaq' && tieIndexFor('QQQ') === null, 'v60.85 US, KOSPI, KOSDAQ listings and index funds keep their ties');

  // 11. At its latest review no registry row has passed its expiry (the 11/3 midterm was removed after 11/10).
  const reviewed = Math.max(...SCHEDULED_EVENTS.map((event) => Date.parse(`${event.reviewedAt}T00:00:00+09:00`)));
  const warned = scheduledEventProblems({ nowMs: reviewed }).filter((problem) => problem.level === 'warn');
  ok(!warned.length && !SCHEDULED_EVENTS.some((event) => event.id === 'us-midterm-2026'), `v60.85 no expired scheduled event at the latest review: ${JSON.stringify(warned)}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL('../../', import.meta.url));
  await run({ root, load: (rel) => import(pathToFileURL(path.join(root, rel)).href), fail: (msg) => { throw new Error(msg); } });
  console.log('unit-cases read-owners: PASS');
}
