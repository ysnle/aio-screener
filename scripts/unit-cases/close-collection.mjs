// Close collection on the face: src/domain/market/session/page-close.js owns whether the daily record holds the latest
// completed US close. On 2026-12-03 every refresh had failed since 12/02 21:22Z; 오늘 read "12월 3일 목요일, 12/1 미국 종가
// 기준" and the topbar chip "12/2 종가 기준" (live quotes) with no word that the 12/2 close was never collected.
// Arriving (within CLOSE_SETTLE_MS of the close) and delayed (after it) are named differently, in session too.
export default async function run({ load, fail }) {
  const { pendingClose, pendingCloseText, closeCollectionDelayText, otherCloseLabel, headClose, headCloseLabel, CLOSE_SETTLE_MS } = await load('src/domain/market/session/page-close.js');
  const row = (date, fields) => ({ date, ...Object.fromEntries(fields.map((field, i) => [field, 1000 + i])) });
  const ALL = ['spx', 'nasdaq', 'ndx', 'dow', 'rut', 'sox'];
  const through = (last) => ['2026-11-25', '2026-11-28', '2026-11-30', '2026-12-01', '2026-12-02'].filter((date) => date <= last).map((date) => row(date, ALL));
  const at = (iso) => Date.parse(iso);
  // 12/2 closed at 21:00Z (16:00 EST).
  const stalled = through('2026-12-01');
  const kst = at('2026-12-03T13:44:00Z'); // the 12/3 run the owner checked
  const p = pendingClose(stalled, kst);
  if (p?.state !== 'delayed' || p.date !== '2026-12-02' || p.arrived.length !== 0 || p.pending.length !== ALL.length) fail(`close collection: 16 h after the 12/2 close with no column holding it is a delay (${JSON.stringify(p)})`);
  if (pendingCloseText(stalled, kst) !== '12/2 미국 종가 수집 지연') fail(`close collection: the delay is said plainly (${pendingCloseText(stalled, kst)})`);
  if (closeCollectionDelayText(stalled, kst) !== '12/2 미국 종가 수집 지연') fail('close collection: the topbar chip gets the delay');
  const head = otherCloseLabel('2026-12-01', undefined, kst, stalled);
  if (head !== '12/1 미국 종가 기준 · 12/2 미국 종가 수집 지연') fail(`close collection: the 오늘 head names the older basis and the delay (${head})`);
  // During the next US session the topbar shows the live clock, and the 12/2 close is still missing (v60.85 said nothing then).
  const inSession = at('2026-12-03T16:00:00Z');
  if (pendingClose(stalled, inSession)?.state !== 'delayed' || otherCloseLabel('2026-12-01', undefined, inSession, stalled) !== '12/1 미국 종가 기준 · 12/2 미국 종가 수집 지연')
    fail(`close collection: in session the missing 12/2 close is still named (${otherCloseLabel('2026-12-01', undefined, inSession, stalled)})`);
  // One hour after the close nothing has arrived yet: arriving, not a delay; the chip says nothing.
  const soon = at('2026-12-02T22:00:00Z');
  if (pendingClose(stalled, soon)?.state !== 'arriving' || !/^12\/2 종가 반영 중\(/.test(pendingCloseText(stalled, soon)) || closeCollectionDelayText(stalled, soon) !== '')
    fail(`close collection: within the settle window the close is arriving (${pendingCloseText(stalled, soon)})`);
  // The leaders settle hours later (v60.85): partial within the window is arriving, past it the late columns are named.
  const partial = [...stalled, row('2026-12-02', ['spx', 'nasdaq', 'dow', 'rut'])];
  const settling = at('2026-12-02T21:00:00Z') + CLOSE_SETTLE_MS - 3600000;
  const late = at('2026-12-02T21:00:00Z') + CLOSE_SETTLE_MS + 3600000;
  if (pendingCloseText(partial, settling) !== '12/2 종가 반영 중(S&P 500 등 4개 반영, 나스닥 100·반도체 지수 대기)') fail(`close collection: partial within the window (${pendingCloseText(partial, settling)})`);
  if (pendingCloseText(partial, late) !== '12/2 종가 수집 지연(나스닥 100·반도체 지수)') fail(`close collection: partial past the window names the late columns (${pendingCloseText(partial, late)})`);
  // A column that lacks the session before too, while the others are in, has stopped: not named. A whole record several
  // closes behind still is.
  const friday = at('2026-12-05T13:00:00Z'); // Saturday 13:00Z: the latest completed close is 12/4
  const stoppedColumn = [...through('2026-12-02'), row('2026-12-03', ALL.filter((field) => field !== 'sox')), row('2026-12-04', ALL.filter((field) => field !== 'sox'))];
  if (pendingClose(stoppedColumn, friday) !== null) fail(`close collection: one column behind for two sessions has stopped and is not named (${JSON.stringify(pendingClose(stoppedColumn, friday))})`);
  if (pendingClose(stalled, friday)?.state !== 'delayed' || pendingClose(stalled, friday).date !== '2026-12-04') fail(`close collection: a record several closes behind stays a delay (${JSON.stringify(pendingClose(stalled, friday))})`);
  // Complete: nothing to say; the topbar's own close needs no label.
  const complete = through('2026-12-02');
  if (pendingClose(complete, kst) !== null || pendingCloseText(complete, kst) !== '' || otherCloseLabel('2026-12-02', undefined, kst, complete) !== '') fail('close collection: a collected close says nothing');
  if (otherCloseLabel('2026-11-28', undefined, kst, complete) !== '11/28 미국 종가 기준') fail('close collection: an older basis over a complete record names only its own date');
  // More than two waiting columns are a count, never a list (one line on a 390px phone).
  if (pendingCloseText(stalled, soon) !== '12/2 종가 반영 중(미국 지수 6개 대기)') fail(`close collection: six waiting columns are a count (${pendingCloseText(stalled, soon)})`);
  // The head (2026-12-04 09:16 KST): S&P 500, 나스닥 100, 다우 and 러셀 hold 12/3, the SOX is carried — the head moves to 12/3
  // and the SOX waits in its own cell; without the S&P 500 the head stays on 12/2 and says the close is arriving.
  const sox = [...complete, row('2026-12-03', ALL.filter((field) => field !== 'sox'))];
  const morning = at('2026-12-04T00:16:00Z');
  const landed = headClose(sox, morning);
  if (!landed?.landed || landed.date !== '2026-12-03' || JSON.stringify(landed.waiting) !== JSON.stringify(['필라델피아 반도체 지수'])) fail(`close collection: the head moves once S&P 500 and 나스닥 100 hold the close (${JSON.stringify(landed)})`);
  if (headCloseLabel(sox, morning) !== '12/3 미국 종가 기준 · 반도체 지수 대기') fail(`close collection: the head names the column still out (${headCloseLabel(sox, morning)})`);
  const noSpx = [...complete, row('2026-12-03', ALL.filter((field) => field !== 'spx'))];
  if (headClose(noSpx, morning)?.landed !== false || headCloseLabel(noSpx, morning) !== '' || !pendingCloseText(noSpx, morning).startsWith('12/3 종가 반영 중(')) fail(`close collection: without the S&P 500 the head stays and the close is arriving (${pendingCloseText(noSpx, morning)})`);
  if (headClose(through('2026-12-02'), kst) !== null) fail('close collection: a complete record has no head wait');
  if (pendingClose(null, kst) !== null || pendingClose([], kst) !== null) fail('close collection: no record, no claim');
}
