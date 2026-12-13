// News quality and cause candidates. Facts this file holds:
//   1. a report is a move's cause only with a known publication time inside the session it explains (after the session
//      before closed, before this one closed, the calendar's early close included); a recap after the close is not;
//   2. an English headline's topic is read with the polarity words around it ("OpenAI revenue hits a new record" is no
//      revenue-weakness report, "CPI cools" no inflation worry); one address counts once;
//   3. a company memo's titles carry their own times, never the bundle's newest; "실적 예정" leaves once the report's
//      brief exists; an SEC acceptance time is not the announcement time when the calendar places the release;
//   4. the translation judge keeps the figures, the no-change, comparison, hedge and attribution words, and the
//      price/yield distinction of the source;
//   5. a briefing report carries its original's address and a recap mark, and the row links the headline to it;
//   6. producers: after-hours prints by their own time and the calendar's close, the completeness gate's holes, the
//      outcome order, the narrative signature over corrected releases, breadth over calendar-adjacent sessions, one
//      outlet key per outlet, wire vs major press, class shares as their own tickers, the memo gap said once.
export default async function run({ load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`z9 ${label}${detail ? ` (${detail})` : ''}`); };
  const section = async (id, fn) => { try { await fn(); } catch (error) { fail(`z9 section ${id} threw: ${error.stack || error.message}`); } };

  // 1. Cause window.
  await section('1', async () => {
    const ct = await load('src/domain/market/day/cause-topics.js');
    ok(ct.inTime({ at: '' }, Date.parse('2026-12-10T21:00:00Z'), null) === false, 'a report with no publication time is not in any session window');
    ok(ct.causeDeadline({ date: '2026-12-10', asset: 'spx' }) === Date.parse('2026-12-10T21:00:00Z'), 'the US deadline is the session close, not the next open',
      new Date(ct.causeDeadline({ date: '2026-12-10', asset: 'spx' })).toISOString());
    ok(ct.causeDeadline({ date: '2026-11-27', asset: 'spx' }) === Date.parse('2026-11-27T18:00:00Z'), 'the day after Thanksgiving closes at 13:00 ET');
    const spx = { id: 'price:spx:2026-12-10', kind: 'price', asset: 'spx', date: '2026-12-10', change: -2.9 };
    const recap = { id: 'h1', kind: 'headline', score: 85, at: '2026-12-10T21:11:35Z', title: 'Nvidia stock sinks 5% as chips, neoclouds take a hit amid hawkish Fed, financing worries' };
    ok(ct.causeRecord(spx, [recap], [{ from: 'h1', to: spx.id }]) === null, 'a recap published after the close is not the session cause');
    ok(ct.causeRecord(spx, [{ ...recap, at: '2026-12-10T18:00:00Z' }], [{ from: 'h1', to: spx.id }])?.topic, 'the same report during the session is the cause');
    ok(ct.causeRecord(spx, [{ ...recap, at: undefined }], [{ from: 'h1', to: spx.id }]) === null, 'an undated report is not a cause');
    const memo = { id: 'm1', kind: 'headline', title: 'Bitcoin tumbles on quantum encryption fears', at: '2026-12-09T15:00:00Z', dateOnly: true };
    ok(ct.inTime(memo, ct.causeDeadline(spx), ct.causeOpening(spx)) === false, 'a date-only KST stamp spanning past the close is not in time');
  });

  // 2. Polarity and one URL once.
  await section('2', async () => {
    const ct = await load('src/domain/market/day/cause-topics.js');
    ok(ct.causeTopicOf([{ title: 'OpenAI revenue hits a new record as ChatGPT subscriptions surge' }], { change: -2 }) === null, 'a record-revenue headline is not 오픈AI 매출 부진');
    ok(ct.causeTopicOf([{ title: 'OpenAI revenue runs about 20% short of its fourth-quarter target, WSJ reports' }], { change: -2 })?.topic === 'ai-revenue', 'a shortfall headline still is');
    ok(ct.causeTopicOf([{ title: 'CPI cools more than expected in November' }], {}) === null, 'a cooling-CPI headline is not 물가 우려');
    ok(ct.causeTopicOf([{ title: 'Fed signals a rate cut, hawkish fears fade' }], {}) === null, 'a rate-cut headline is not 금리 인상 우려');
    const twice = [
      { title: 'Bitcoin drops as quantum fears spread', score: 10, src: { link: 'https://e.test/q?utm=a' } },
      { title: 'Bitcoin drops as quantum fears spread across crypto', score: 10, src: { link: 'https://e.test/q?utm=b' } },
      { title: 'Stocks slide as rate-hike worries return', score: 15, src: { link: 'https://e.test/r' } }];
    ok(ct.causeTopicOf(twice, { change: -2 })?.topic === 'rate-hike', 'one address counts once: two copies of one report do not outweigh another', ct.causeTopicOf(twice, { change: -2 })?.topic);
  });

  // 3. Memo times, reported quarters, announcement time.
  await section('3', async () => {
    const facts = await load('src/domain/market/day/facts.js');
    const nowMs = Date.parse('2026-12-11T22:00:00Z');
    const times = facts.memoTitleTimes({ newsMemo: '[12-09] Old story · [12-11] New story', newsTs: '2026-12-11T20:00:00Z' }, nowMs);
    ok(times[0].at === Date.parse('2026-12-08T15:00:00Z') && times[0].dateOnly && times[1].at === Date.parse('2026-12-10T15:00:00Z'), 'each memo title is stamped with its own KST day, not the bundle time', JSON.stringify(times));
    const exact = facts.memoTitleTimes({ newsMemo: '[12-11] A · [12-11] B', newsMemoAt: ['2026-12-11T14:05Z', '2026-12-11T03:00Z'], newsTs: '2026-12-11T14:05:00Z' }, nowMs);
    ok(exact[1].at === Date.parse('2026-12-11T03:00:00Z') && exact[1].dateOnly === false, 'the producer minute wins over the day');
    const day = facts.buildMarketDay({ calendar: { earnings: [{ symbol: 'AVGO', date: '2026-12-11', hour: 'amc', indexWeight: 2 }] },
      briefs: { briefs: [{ id: 'earnings-AVGO-1', kind: 'earnings', symbol: 'AVGO', eventDate: '2026-12-11', publishedAt: '2026-12-11T21:10:00Z' }] }, nowMs });
    ok(!day.facts.some((fact) => fact.id === 'upcoming:earnings:AVGO:2026-12-11'), 'a reported quarter (its brief exists) is no longer 실적 예정');
    const still = facts.buildMarketDay({ calendar: { earnings: [{ symbol: 'AVGO', date: '2026-12-11', hour: 'amc', indexWeight: 2 }] }, briefs: { briefs: [] }, nowMs: Date.parse('2026-12-11T12:00:00Z') });
    ok(still.facts.some((fact) => fact.id === 'upcoming:earnings:AVGO:2026-12-11'), 'without a brief it stays upcoming');
    const eb = await load('scripts/fetch-event-briefs.mjs');
    const bmo = eb.announcementOf({ acceptedAt: '2026-12-10T15:10:00Z', filingDate: '2026-12-10' }, { hour: 'bmo', date: '2026-12-10' });
    ok(bmo.publishedAt === '2026-12-10T13:00:00.000Z' && bmo.publishedBasis === 'calendar-session' && bmo.secAcceptedAt === '2026-12-10T15:10:00.000Z', 'a pre-market release filed after the open is placed before the open', JSON.stringify(bmo));
    const amc = eb.announcementOf({ acceptedAt: '2026-12-11T11:00:00Z', filingDate: '2026-12-11' }, { hour: 'amc', date: '2026-12-10' });
    ok(amc.publishedAt === '2026-12-10T21:05:00.000Z', 'an after-close release filed next morning stays the evening before');
    ok(eb.announcementOf({ acceptedAt: '2026-12-10T21:06:00Z', filingDate: '2026-12-10' }, null).publishedBasis === 'sec-acceptance', 'otherwise the acceptance time, marked as such');
  });

  // 4. Translation meaning.
  await section('4', async () => {
    const { judgeKoreanTitle } = await load('scripts/producer/market-narrative.mjs');
    const bad = [['BoE expected to hold rates at 4.25%', '영란은행, 금리 4.25% 인상 전망', 'no-change-flip'], ['The WSJ Dollar Index Rises 0.80% to 100.12', 'WSJ 달러 지수 상승', 'number-missing'],
      ['US Treasury Helps Venezuela Pay Nearly $3 Billion in IDB Debt', '미 재무부, 베네수엘라의 IDB 부채 30억 달러 이상 지불 지원', 'comparison-word'],
      ['Rate cut could come if inflation cools', '금리 인하 단행', 'hedge-dropped'], ['Analysts say Nvidia rally has room', '엔비디아 랠리 여력 있다', 'attribution-dropped'],
      ['Treasury prices fall', '국채 금리 하락', 'price-yield'], ['Treasury prices fall, yields rise', '국채 가격 하락, 금리 하락', 'price-yield']];
    for (const [en, ko, reason] of bad) { const verdict = judgeKoreanTitle(en, ko); ok(!verdict.ok && verdict.reason === reason, `translation "${ko}" fails as ${reason}`, JSON.stringify(verdict)); }
    const good = [['BoE expected to hold rates at 4.25%', '영란은행, 금리 4.25% 동결 전망'], ['Analysts say Nvidia rally has room', '애널리스트들 "엔비디아 랠리 여력 있다"'],
      ['Nvidia shares jump 5% after earnings beat', '엔비디아 주가, 실적 호조에 5% 급등'], ["The Fed will hike rates once more in January, says JPMorgan's Phil Camporeale", '연준, 1월에 금리 인상 한번 더 할 것 - JPMorgan의 필 캄포레알']];
    for (const [en, ko] of good) ok(judgeKoreanTitle(en, ko).ok, `faithful "${ko}" passes`, JSON.stringify(judgeKoreanTitle(en, ko)));
  });

  // 5. Briefing report link and recap mark.
  await section('5', async () => {
    const { buildDayAccount } = await load('src/domain/briefing/day-account.js');
    const D = '2026-12-10';
    const day = { sessions: { us: D }, facts: [
      { id: `price:gold:${D}`, kind: 'price', asset: 'gold', label: '금', date: D, change: -3.1, z: 3, rank: 'lead', materiality: 90, topics: ['metals'] },
      { id: 'headline:g', kind: 'headline', title: 'Gold falls 3% on Fed bets', titleKo: '연준 베팅에 금값 3% 하락', at: `${D}T22:30:00.000Z`, date: D, tier: 1, score: 80, rank: 'major', materiality: 40,
        subjects: [], topics: ['metals'], wordTopics: ['metals'], src: { kind: 'news', link: 'https://e.test/gold' } }],
      links: [{ from: 'headline:g', to: `price:gold:${D}`, basis: 'topic' }] };
    const story = buildDayAccount(day, { nowMs: Date.parse('2026-12-11T01:00:00Z') }).stories.find((row) => row.id === `story:price:gold:${D}`);
    const evidence = story?.evidence?.[0];
    ok(evidence?.link === 'https://e.test/gold' && evidence.recap === true, 'a briefing report keeps its original address and says it came after the close', JSON.stringify(story?.evidence));
    const bd = await load('src/ui/components/briefing-day.js');
    const cause = bd.companyCause({ facts: [] }, { title: '달러 강세에 금값 3% 하락', link: 'https://e.test/gold' });
    ok(cause?.url === 'https://e.test/gold', 'the row cause carries the original address', JSON.stringify(cause));
  });

  // 6. Producers and gates.
  await section('6', async () => {
    const ah = await load('scripts/producer/after-hours.mjs');
    const at = (iso) => Date.parse(iso) / 1000;
    const chart = (session, regularIso, rows) => ({ chart: { result: [{ meta: { regularMarketPrice: 100, regularMarketTime: at(regularIso) }, timestamp: rows.map(([iso]) => at(iso)),
      indicators: { quote: [{ close: rows.map(([, v]) => v), high: rows.map(([, v]) => v), low: rows.map(([, v]) => v) }] } }] } });
    const unsorted = ah.afterHoursMoveFromChart(chart('2026-12-10', '2026-12-10T21:00:00Z', [['2026-12-11T00:50:00Z', 110], ['2026-12-10T22:30:00Z', 90]]), '2026-12-10');
    ok(unsorted?.changePct === 10, 'the last after-hours print is the latest by time, not by array order', JSON.stringify(unsorted));
    const early = ah.afterHoursMoveFromChart(chart('2026-11-27', '2026-11-27T18:00:00Z', [['2026-11-27T19:00:00Z', 104]]), '2026-11-27');
    ok(early?.changePct === 4, 'an early-close day reads its after-hours prints from 13:00 ET');

    const pc = await load('scripts/lib/published-completeness.mjs');
    const { ASSETS } = await load('src/domain/market/day/facts.js');
    const S = '2026-12-11';
    const prices = ASSETS.map((asset) => ({ id: `price:${asset.field}:${S}`, kind: 'price', asset: asset.field, date: S, value: 1, change: 0.5 }));
    const nowMs = Date.parse('2026-12-12T03:00:00Z');
    const base = { sessions: { us: S, kr: S }, facts: prices };
    const nullBtc = pc.publishedCompleteness({ day: { ...base, facts: prices.map((fact) => (fact.asset === 'btc' ? { ...fact, change: null } : fact)) }, now: nowMs });
    ok(nullBtc.failures.some((line) => /without a usable value.*btc/.test(line)), 'a bitcoin fact with no change is not a present price', nullBtc.failures.join(' | '));
    const move = { id: `stock:AAA:${S}`, kind: 'stock-move', subjects: ['AAA'], date: S, rank: 'lead', change: -5, cause: { word: '규제', reportId: 'headline:gone' } };
    const ghost = pc.publishedCompleteness({ day: { ...base, facts: [...prices, move] }, now: nowMs });
    ok(ghost.counts.causedMoves === 0, 'a cause whose report is not on the ledger does not count', JSON.stringify(ghost.counts));
    ok(ghost.warnings.some((line) => /no schedules/.test(line)), 'a missing macro calendar is said, not silent');

    const { screenReadingsOutcome } = await load('scripts/producer/screen-readings.mjs');
    ok(screenReadingsOutcome({ outcomes: { home: 'blocked-key-held', macro: 'provider-timeout' } }) === 'provider-timeout', 'a provider failure is named ahead of a held key');

    const nc = await load('scripts/lib/narrative-context.mjs');
    const release = (actual) => nc.channelData({ signals: [{ kind: 'macro', key: 'us-cpi-2026-12', name: 'CPI', date: '2026-12-11', actual, forecast: 3.0 }] }, { nowMs: Date.parse('2026-12-11T14:00:00Z'), windowHours: 72 }).signature;
    ok(release(3.1) !== release(3.2), 'a corrected release figure changes the reuse signature');

    const sb = await load('scripts/producer/screener-breadth.mjs');
    ok(sb.previousSessionAdjacent('2026-12-09', '2026-12-11', 'us') === false && sb.previousSessionAdjacent('2026-11-25', '2026-11-27', 'us') === true, 'adjacency follows the exchange calendar');
    const nowB = Date.parse('2026-12-12T03:00:00Z');
    const rows = sb.computeScreenerBreadthHistory(['GAP', 'OK1'], [
      { sym: 'GAP', dates: ['2026-12-09', '2026-12-11'], adjCloses: [100, 110] },
      { sym: 'OK1', dates: ['2026-12-10', '2026-12-11'], adjCloses: [100, 90] }], 252, nowB);
    const point = (Array.isArray(rows) ? rows : rows?.rows || []).find((row) => row.date === '2026-12-11');
    const all = point?.all || point;
    ok(all && all.advances === 0 && all.declines === 1, 'a close compared across a missing session is not that day\'s advance', JSON.stringify(point));

    const sel = await load('scripts/lib/news-selection.mjs');
    ok(sel.newsOutletKey('Bloomberg.com') === sel.newsOutletKey('Bloomberg') && sel.newsOutletKey('The Wall Street Journal') === sel.newsOutletKey('WSJ'), 'one outlet, one independence key');

    const tickers = await load('src/domain/news/article-tickers.js');
    const found = tickers.articleTickers({ title: '$HEI-A stock jumps after results' }, { knownTickers: new Set(['HEI', 'HEI-A']) });
    ok(found.join() === 'HEI-A', 'a class share does not also tag the bare symbol', found.join());

    const news = await load('src/ui/pages/news.js');
    ok(news.memoGapText('xyz', [{ sym: 'XYZ', newsStatus: 'rotation-pending' }]) === '종목별 기사는 아직 수집 순서가 오지 않았습니다.' && news.memoGapText('XYZ', [{ sym: 'XYZ', newsStatus: 'collected' }]) === '',
      'a searched company without collected articles says why once; a collected one says nothing');
  });
}
