// v61.02 review batch, stream w4-home-korea (REVIEW-HANDOFF-v6101 A-06, A-07, A-08, A-15, C-18, UX-05): 오늘 and
// 시장 상태 › 한국. Each case is a sentence or a figure the 12/11 screens printed and the rule that now owns it.
export default async function run({ load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`${label}${detail ? ` (${detail})` : ''}`); };
  const row = (date, fields) => ({ date, ...fields });
  // The 12/11 morning: KOSPI closes through 12/10 (+1.7%), SOX through 12/10 (-4.7%), the 12/11 session trading at 10:01.
  const history = [
    row('2026-12-04', { kospi: 5150, kosdaq: 720, sox: 8900, ndx: 26000 }), row('2026-12-07', { kospi: 5223.94, kosdaq: 724, sox: 9000, ndx: 26200 }),
    row('2026-12-08', { kospi: 5328.41, kosdaq: 729.53, sox: 8933.82, ndx: 26500 }), row('2026-12-09', { kospi: 5260.88, kosdaq: 724.63, sox: 9228.15, ndx: 26852.44 }),
    row('2026-12-10', { kospi: 5351.09, kosdaq: 733.78, sox: 8794.94, ndx: 25980 })
  ];
  const live = { kospi: { basis: 'live', date: '2026-12-11', time: '10:01', value: 5177.42, pct: -3.2455 }, kosdaq: { basis: 'live', date: '2026-12-11', time: '10:01', value: 719.41, pct: -1.9584 } };

  // A-06: the 한국 view leads with the session trading now, with its moment; the pending line no longer says that session
  // "first opens" while it trades.
  const read = await load('src/domain/market/korea/korea-session-read.js');
  const { koreaLiveSaid } = await load('src/domain/market/korea/korea-live.js');
  const readAt = (quotes, phase) => read.koreaSessionRead({ history, live: koreaLiveSaid({ history, live: quotes, phase }) });
  const r = readAt(live, 'open');
  ok(r?.live?.said.text === '12/11 10:01 기준 한국장 진행 중, 코스피 -3.25%, 코스닥 -1.96%', 'v61.02 the 한국 view leads with the live KRX session and its moment', r?.live?.said.text);
  ok(/12\/11\(금\) 장이 지금 진행 중입니다\./.test(r?.order.text || '') && !/처음 열립니다|아직 한국 장에 반영되지 않았습니다/.test(r?.order.text || ''),
    'v61.02 the pending US session is said to be trading in the live KRX session, not "first opening"', r?.order.text);
  const closedRead = readAt({ kospi: { ...live.kospi, date: '2026-12-10' } }, 'open');
  ok(closedRead?.live === null && /처음 열립니다/.test(closedRead?.order.text || ''), 'v61.02 a quote of a session the history already closed is not a live session', closedRead?.order.text);
  ok(readAt(live, 'after')?.live?.said.text.includes('마감 직후(종가 집계 전)'), 'v61.02 past 15:30 the last print is said as before the published close');

  // A-06: the won's check line carries its moment and its 08:00 cut, in the cell's two decimals.
  const bridge = await load('src/domain/market/session/session-bridge.js');
  const links = bridge.koreaLinks({ kospi: { change: -3.25, observedAt: '2026-12-11T01:01:00Z' }, nasdaq: { change: -3.03, observedAt: '2026-12-10T22:15:59Z' }, semis: { change: -5.02, observedAt: '2026-12-10T21:00:00Z' },
    usdkrw: { value: 1331.78, change: 0.1158, observedAt: '2026-12-11T01:21:01Z' } });
  const fx = links.find((link) => link.id === 'fx');
  ok(fx?.evidence === '원/달러 1,331.8원 (10:21 관측, 08:00 기준 대비 +0.12%)', 'v61.02 the won check line names its moment and its 08:00 cut', fx?.evidence);
  // A-06: the bridge cell and the 원/달러 card read one quote — the newer of the snapshot's and the page's live quote.
  const lean = await load('src/ui/components/session-lean.js');
  const cellNow = Date.parse('2026-12-11T01:30:00Z');
  const won = lean.bridgeCells({ readings: { usdkrw: { value: 1331.78, change: 0.12, observedAt: '2026-12-11T01:21:01Z' } } },
    { nowMs: cellNow, liveKrw: { price: 1327.6, pct: -0.32, observedAt: '2026-12-11T01:28:00Z' } }).find((cell) => cell.id === 'krw');
  ok(won?.value === '1,327.6원' && /08:00 기준 대비 -0\.32%/.test(won?.note || ''), 'v61.02 the bridge won cell reads the newer live quote the 원/달러 card prints', JSON.stringify(won));
  ok(/반도체 ETF\(SOXX\) -5\.0%/.test(links.find((link) => link.id === 'us')?.evidence || ''), 'v61.02 the semis figure of the check line names its instrument (SOXX)');

  // A-08: a closed session's card prints the index it names — symbol, value and label are one instrument.
  const { createFakeDocument } = await load('scripts/lib/fake-dom.mjs');
  const strip = await load('src/ui/components/home-index-strip.js');
  const doc = createFakeDocument();
  const spec = strip.INDEX_STRIP.find((item) => item.sym === 'SOXX');
  const model = { bars: [{ t: 1765377000, o: 135, h: 135.5, l: 128, c: 128.7, slot: 0 }], previousClose: 135.55, last: 128.74, open: false, min: 128, max: 135.55, slots: 78, missing: 0,
    change: -6.81, changePct: -5.024, session: { month: 12, day: 10, weekday: 'Thu' } };
  const node = strip.indexCard(doc, { _aioHistory: history }, spec, model);
  const label = node.getAttribute('aria-label') || '';
  const shown = (node.querySelector?.('.home-index-last') || null)?.textContent || '';
  ok(label.startsWith('필라델피아 반도체 지수(SOX), 12/10 종가 8,794.94, 전일 종가 대비 -4.7%') && !/SOXX, 12\/10 종가 128\.74/.test(label), 'v61.02 the semis card label names the SOX close it prints, not SOXX 128.74', label);
  ok(shown === '8,794.94', 'v61.02 the card value is the index close it names', shown);

  const flat = strip.indexCard(doc, {}, spec, { ...model, min: 100, max: 100, last: 109, previousClose: null,
    bars: [{ slot: 0, o: 100, c: 100, h: 100, l: 100 }] });
  ok(flat.querySelector('.home-index-axis').textContent === '100.00', 'a flat plot labels its candles even when a later settled close differs');
  const scale = node.querySelector('.home-index-axis').textContent;
  ok(scale.includes('135.55') && scale.includes('128.00') && !scale.includes('8,794'), 'the 5-minute scale is the plotted ETF range', scale);
  for (const [closeMinute, end] of [[960, '16:00'], [780, '13:00']]) {
    const times = strip.indexCard(doc, {}, spec, { ...model, closeMinute }).querySelector('.home-index-times').textContent;
    ok(times.includes('09:30') && times.includes(end) && times.includes('SOXX'), 'session scale names the ETF and actual NY hours', times);
  }

  // A-07: one "다음 확인" selector — the earliest ranked item still ahead (12/11: the head's 12/16 소매판매 under a block
  // that said 12/14 오라클).
  const schedule = await load('src/domain/briefing/schedule.js');
  const up = (id, date, rank, event, label) => ({ id, kind: 'upcoming', date, rank, event, label, materiality: 10 });
  const now = Date.parse('2026-12-11T01:00:00Z');
  const minor = { facts: [up('a', '2026-12-14', 'minor', 'earnings', '오라클'), up('b', '2026-12-16', 'minor', 'us-retail', '소매판매')] };
  ok(schedule.nextCheckFact(minor, '2026-12-10', now)?.id === 'a', 'v61.05 the earliest item is the 다음 확인 item, a report before a later release');
  ok(schedule.nextCheckFact({ facts: [...minor.facts, up('c', '2026-12-23', 'major', 'us-pce', 'PCE')] }, '2026-12-10', now)?.id === 'a', 'v61.05 a later major item does not jump ahead of the earliest one');
  ok(schedule.nextCheckFact({ facts: [up('d', '2026-12-10', 'major', 'us-cpi', 'CPI')] }, '2026-12-10', now) === null, 'v61.02 an item of the head\'s own session is not next');

  // C-18: the day ledger's most material ranked move after the head's session is said under the head.
  const latest = await load('src/domain/market/day/home-latest-move.js');
  const day = { facts: [
    { kind: 'price', asset: 'spx', label: 'S&P 500', date: '2026-12-10', change: -2.914, changeUnit: 'pct', rank: 'major', materiality: 57 },
    { kind: 'price', asset: 'kospi', label: '코스피', date: '2026-12-11', change: -5.3591, changeUnit: 'pct', rank: 'major', materiality: 42 },
    { kind: 'price', asset: 'usdkrw', label: '원/달러', date: '2026-12-11', change: 0.4, changeUnit: 'pct', rank: 'minor', materiality: 20 }
  ] };
  ok(latest.latestMoveSaid(day, '2026-12-10').said.text === '이후 가장 큰 움직임: 12/11 코스피 -5.36%', 'v61.02 the largest ranked move after the head session is on 오늘\'s first screen', latest.latestMoveSaid(day, '2026-12-10').said.text);
  ok(!latest.latestMoveSaid(day, '2026-12-11').said.text, 'v61.02 no line when nothing ranked closed after the head');

  // UX-05: what changed since the last visit — nothing on a first visit, the turned axes and the newly added items after.
  const since = await load('src/domain/briefing/home-since.js');
  const regime = (states) => ({ asOf: '2026-12-10', axes: Object.entries(states).map(([id, state]) => ({ id, title: { breadth: '시장 폭', sentiment: '심리', trend: '추세' }[id], state })) });
  const items = [{ day: '2026-12-15', when: '12/15(월)', title: '오라클 실적' }, { day: '2026-12-18', when: '12/18(목)', title: 'PCE' }];
  ok(since.homeSinceSaid(null, { regime: regime({ breadth: 'neutral' }), items }).text === '', 'v61.02 a first visit has no since line');
  const prev = since.parseHomeSeen(JSON.stringify(since.homeSeenSnapshot({ regime: { ...regime({ breadth: 'neutral', sentiment: 'burden', trend: 'favorable' }), asOf: '2026-12-09' }, items: [items[1]], nowMs: now - 86400000 })));
  const text = since.homeSinceSaid(prev, { regime: regime({ breadth: 'burden', sentiment: 'burden', trend: 'favorable' }), items: [...items, { day: '2026-12-22', when: '12/22(월)', title: '나중 일정' }] }).text;
  ok(text === '지난 방문(12/9 종가 기준) 뒤 시장 폭 중립 → 부담. 새 일정 12/15(월) 오라클 실적.', 'v61.02 the since line names the turned axis and the newly added item, not one that only came into view', text);
  ok(since.parseHomeSeen('{"v":0}') === null && since.parseHomeSeen('not json') === null, 'v61.02 a stored snapshot of another shape is ignored');
}
