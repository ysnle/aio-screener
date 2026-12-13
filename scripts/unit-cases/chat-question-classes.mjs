// v60.85: nine questions asked on the live site on 2026-12-01 (~23:00 KST), each a class of question shape. The chat
// reads the owner the screen reads: the headline indexes (C1), the latest quote the screens show for time=now (C2), the
// earnings report the 재무 공시 screen prints (C3), a stock's own last-session move (C4), each market's close in the
// answer footer (C5), both markets' theme dates and a screener card only when a screen was asked (C6), the quarterly
// figure's unfiled-report mark (C7), and a pointer-back sentence withheld with its antecedent (C8). K1-K4: one clock
// for the valuation line, the Korean day of an estimate, a same-quarter filing is not a new report, and a report evening.
// Every case states its own rows; each rule has a control that reproduces the earlier behaviour.
export default async function run({ load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(`v60.85 ${msg}`); };
  const registry = await load('src/ai/tools/registry.js');
  const { latestQuote } = await load('src/ai/context/latest-quote.js');
  const { headlineMovesBlock } = await load('src/ai/context/opening-context.js');
  const { buildMarketFlow } = await load('src/ai/context/market-flow.js');
  const { closeDatesText } = await load('src/ai/context/choosing-blocks.js');
  const { formatScreenResult, runScreen } = await load('src/ai/context/screener-query.js');
  const { qualifiesPrevious, extractAnswerFallbackResult } = await load('src/ai/response/publication.js');
  const { showsCard } = await load('src/ui/components/screener-ai-conditions.js');
  const { chooseAnswerVisuals } = await load('src/ai/response/answer-visual-choice.js');
  const { unfiledReportMark, moneyGlance } = await load('src/domain/entity/company-overview.js');
  const { kstShortDate } = await load('src/domain/content/kst-stamp.js');
  const { consensusView, sameQuarterFilingOf } = await load('src/domain/fundamental/consensus-read.js');
  const { keyMetricsLine } = await load('src/ui/components/company-analysis.js');
  const { buildEarningsSchedule } = await load('src/domain/fundamental/analysis-read.js');
  const { awaitingEarningsFor, nextEarningsFor } = await load('src/domain/fundamental/earnings-schedule.js');
  const { EVENT_BRIEFS, EARNINGS_CALENDAR } = await load('src/data/artifact-registry.js');
  const { CONSENSUS_KEY } = await load('src/data/consensus-estimates.js');

  // Tuesday 1 December 2026, 22:00 KST = 08:00 New York (US pre-market), the Korean session closed at 15:30.
  const now = Date.parse('2026-12-01T13:00:00Z');

  // C1. The headline indexes lead the chat's market facts, each with its own session date.
  const row = (label, asOf, move) => ({ label, asOf, moves: { 1: move } });
  const opening = { available: true, asOf: '2026-11-30', rows: { sox: row('반도체(SOX)', '2026-11-30', 2.74), ndx: row('나스닥 100', '2026-11-30', 1.27), spx: row('S&P 500', '2026-11-30', 0.62), dow: row('다우', '2026-11-30', 0.1), kospi: row('코스피', '2026-12-01', 1.21) }, lines: [], cross: [], divergences: [] };
  const head = headlineMovesBlock(opening);
  ok(head.includes('반도체(SOX) 필라델피아 지수 11/30 종가 하루 +2.7%') && head.includes('나스닥 100 11/30 종가 하루 +1.3%') && head.includes('S&P 500 11/30 종가 하루 +0.6%') && head.includes('코스피 12/1 종가 하루 +1.2%') && !head.includes('다우 11/30'), `C1 headline set with each market's date: ${head}`);
  ok(head.indexOf('반도체(SOX)') < head.indexOf('나스닥 100') && /나스닥 종합·SOXX/.test(head), 'C1 other indexes are extra and named');
  ok(headlineMovesBlock({ available: false }) === '' && buildMarketFlow({ opening: { available: false } }).text === '', 'C1 no opening, no block');

  // C2. time=now: the latest quote the screens show, with its basis and KST moment; none says so.
  const snapshot = { quotes: [
    { instrumentId: 'KRW=X', value: 1326.76, changePct: 0.1, observedAt: '2026-12-01T12:51:06Z', session: 'CURRENT_SESSION' },
    { instrumentId: '^KS11', value: 5284.58, changePct: 1.21, observedAt: '2026-12-01T11:05:40Z', session: 'MARKET_CLOSED' },
    { instrumentId: '^TNX', value: 4.923, changePct: -0.26, observedAt: '2026-11-30T19:59:53Z', session: 'MARKET_CLOSED' }] };
  const quoteRoot = { AIO_ARCH: { getMarketSnapshot: () => snapshot },
    _liveData: { PLTR: { price: 168.39, pct: -2.2, observedAt: '2026-12-01T12:58:00Z', extPrice: 171.2, extPct: 1.67, extSession: 'pre' }, '005930.KS': { price: 99000, pct: 0.78, observedAt: '2026-12-01T06:30:00Z' } } };
  const q = (sym, at = now) => latestQuote(quoteRoot, sym, { now: at }).text;
  ok(q('KRW=X').includes('24시간 거래 시세') && q('KRW=X').includes('12/1 21:51 KST'), `C2 a currency reads its round-the-clock quote: ${q('KRW=X')}`);
  ok(q('^KS11').includes('서울 종가') && q('^TNX').includes('정규장 종가') && !q('^TNX').includes('프리마켓'), `C2 closed markets say close: ${q('^KS11')} | ${q('^TNX')}`);
  ok(q('PLTR').includes('프리마켓 $171.20') && q('PLTR').includes('정규장 종가 $168.39 대비'), `C2 a stock in the pre-market reads its Pre line: ${q('PLTR')}`);
  // The word is the observation's own phase: a print taken in the session reads 장중; the pre-market print above, read
  // after the open, is still the previous close.
  const inSession = { _liveData: { PLTR: { price: 168.39, pct: -2.2, observedAt: '2026-12-01T15:55:00Z' } } };
  ok(latestQuote(inSession, 'PLTR', { now: Date.parse('2026-12-01T16:00:00Z') }).text.includes('장중 $168.39'), 'C2 the regular session reads 장중');
  ok(q('PLTR', Date.parse('2026-12-01T16:00:00Z')).includes('정규장 종가 $168.39'), 'C2 a pre-market print read after the open stays the previous close');
  // The word is the observation's own phase (a print stamped after the asking moment is not read at all).
  const krInSession = { _liveData: { '005930.KS': { price: 99000, pct: 0.78, observedAt: '2026-12-01T02:55:00Z' } } };
  ok(latestQuote(krInSession, '005930.KS', { now: Date.parse('2026-12-01T03:00:00Z') }).text.includes('서울 장중') && q('005930.KS').includes('서울 종가'), 'C2 a Korean stock by the KRX clock');
  ok(q('247540.KQ').includes('지금 시세가 없습니다') && latestQuote({}, 'KRW=X', { now }).text.includes('지금 시세가 없습니다'), 'C2 control: no quote is said, not filled');
  ok(latestQuote(quoteRoot, '^TNX', { now: now + 6 * 86400000 }).text.includes('지금 시세가 없습니다'), 'C2 a quote days old is not "지금"');

  // C3. The earnings report as 재무 공시 prints it, through the consensus tool (cells, figures, reaction and its moment).
  const brief = { id: 'b1', kind: 'earnings', symbol: 'ZZZ', eventDate: '2026-11-30', publishedAt: '2026-11-30T21:05:00Z', status: 'complete', headline: '제트, 3분기 실적 발표',
    figures: [{ label: '총매출', value: '$461.5 million', metric: 'revenue', estimate: { value: 439013865, surprisePct: 5.1, basis: 'provider-consensus-reference', seenBeforeReportAt: '2026-11-30T09:00:00Z', providerActual: 461510000 } },
      { label: '비GAAP 희석 EPS', value: '$0.27', metric: 'eps_diluted', estimate: { value: 0.0838, basis: 'provider-consensus-reference', seenBeforeReportAt: '2026-11-30T09:00:00Z' } }],
    reaction: { basis: 'latest-trade', baseDate: '2026-11-30', baseClose: 116.73, extendedPct: -17.5, extendedAt: '2026-12-01T12:05:55Z', sessions: 0, settled: false } };
  const filing = { ...brief, id: 'b2', symbol: 'YYY', eventDate: '2026-11-13', headline: '와이, 3분기 실적', figures: [{ label: '희석 EPS', value: 'NT$ 29.43', metric: 'eps_diluted' }], reaction: { basis: 'close', firstPct: -1.7, sessions: 1 } };
  const estimate = (asOf, lastReportedAt) => ({ asOf, trailing: { eps: 4, lastReportedAt, from: '2025-12', to: '2026-09' }, fwd: { from: '2026-10', to: '2027-07', eps: 5, minEstimates: 8, up4w: 1, down4w: 0 } });
  const toolRoot = { [EVENT_BRIEFS.key]: { schemaVersion: 'event-briefs.v1', generatedAt: '2026-12-01T12:10:00Z', briefs: [brief, filing] }, [EARNINGS_CALENDAR.key]: { status: 'current-reference', earnings: [], upcoming: {} },
    [CONSENSUS_KEY]: { rows: { ZZZ: estimate('2026-11-30T22:31:00Z', '8/27/2026'), YYY: estimate('2026-11-30T22:31:00Z', '10/15/2026') } },
    _aioGetCanonicalScreenerRows: () => [{ sym: 'ZZZ', factorSessionDate: '2026-11-30', valuationPrice: 100 }, { sym: 'YYY', factorSessionDate: '2026-11-30', valuationPrice: 300 }],
    _aioNormalizeTickerInput: (text) => String(text).toUpperCase(), _aioIsKnownTicker: (sym) => ['ZZZ', 'YYY'].includes(sym) };
  const consensus = await registry.runTool('consensus', JSON.stringify({ symbol: 'ZZZ' }), { root: toolRoot, now });
  ok(consensus.ok && consensus.text.includes('최근 실적 발표 2026-11-30') && consensus.text.includes('-17.5%') && consensus.text.includes('12/1 21:05') && consensus.text.includes('$461.5 million') && consensus.text.includes('EPS $0.27') && /예상: 매출 4\.4억 달러/.test(consensus.text) && /발표: 매출 4\.6억 달러 \(\+5\.1%\)/.test(consensus.text), `C3 the report reaches the tool with its estimates and reaction: ${consensus.text.slice(0, 600)}`);
  ok(consensus.text.includes('11/30 발표 전 예상치(12/1 기준)'), `C3 + K2 estimates before the report are marked, dated by the Korean day: ${consensus.text}`);
  // The figure filter grounds a figure a tool gave (the tool text is reference text).
  const { withToolReference } = await load('src/ai/tools/loop.js');
  const answer = 'ZZZ는 발표 후 최근 체결가 기준 -17.5% 내렸습니다. 매출은 $461.5 million으로 예상보다 5.1% 많았습니다.';
  const filtered = (text) => extractAnswerFallbackResult(answer, true, { evidenceCount: 0, evidenceRows: [], referenceText: withToolReference([{ ok: true, text }]), entities: ['ZZZ'], nameEntries: {}, today: now }).text;
  const grounded = filtered(consensus.text);
  ok(!filtered('ZZZ 시장 기대(컨센서스): Forward PER 약 20.0배').includes('-17.5%'), 'C3 control: without the report the reaction sentence is withheld (the live "주가 문장 3개는 근거 수치가 없어 뺐습니다")');
  ok(grounded.includes('-17.5%') && grounded.includes('461.5'), `C3 the reaction and result figures are grounded by the tool text (${grounded})`);
  const later = await registry.runTool('consensus', JSON.stringify({ symbol: 'YYY' }), { root: toolRoot, now });
  ok(later.text.includes('후속 공시') && !later.text.includes('11/13 실적 발표:') && !later.text.includes('발표 전 예상치'), `C3 + K3 a later filing on an absorbed quarter is named so and marks nothing: ${later.text.slice(0, 300)}`);

  // C4. A named stock's row carries its last session move with the date, with no live quote (a KOSDAQ row).
  const krRow = { sym: '247540.KQ', name: '에코프로비엠', ret1d: -1.89, ret1m: 1.19, ret3m: -20.01, factorSessionDate: '2026-12-01' };
  const screened = formatScreenResult(runScreen({ symbols: ['247540.KQ'] }, { rows: [krRow], live: {} }));
  ok(screened.includes('직전 거래일(2026-12-01) -1.89%'), `C4 the session move is in the row: ${screened.split('\n').find((line) => line.includes('247540'))}`);
  ok(!formatScreenResult(runScreen({ symbols: ['247540.KQ'] }, { rows: [{ ...krRow, ret1d: null }], live: {} })).includes('직전 거래일'), 'C4 control: a row without ret1d says nothing');

  // C5. The footer names each market's close.
  const evidence = (spx, kospi) => ({ _aioScreenBasisEvidence: () => [{ metric: 'close.spx', asOf: spx }, ...(kospi ? [{ metric: 'close.kospi', asOf: kospi }] : [])] });
  ok(closeDatesText(evidence('2026-11-30', '2026-12-01')) === ', 종가 미국 11/30 · 한국 12/1' && closeDatesText(evidence('2026-12-01', '2026-12-01')) === ', 종가 12/1' && closeDatesText(evidence('2026-11-30')) === ', 종가 11/30' && closeDatesText({}) === '', 'C5 per-market closes in the footer');

  // C6. The screener card only when a screen was asked; theme dates per market (the money_flow order line is in the tool).
  ok(!showsCard({ labels: [] }, '요즘 뜨는 테마 뭐야? 볼만한 종목 3개') && showsCard({ labels: [] }, 'PER 낮은 종목 찾아줘') && showsCard({ labels: ['PER 20 이하'] }, '테마 뭐야'), 'C6 the empty card needs a screen request');
  ok(!showsCard(null, '반도체 테마 어때?'), 'C6 a failed parse under a theme answer draws nothing');

  // C7. A chart question gets the price chart only; the quarterly figure carries the unfiled-report mark of 재무 한눈에.
  ok(JSON.stringify(chooseAnswerVisuals({ query: 'PLTR 차트상 지지선 저항선', mode: 'analysis', tickers: ['PLTR'] })) === '[{"kind":"price","symbols":["PLTR"]}]', 'C7 chart question → price chart');
  ok(chooseAnswerVisuals({ query: 'RBRK 실적 어땠어?', mode: 'analysis', tickers: ['RBRK'] })[0]?.kind === 'fundamentals', 'C7 earnings question → quarterly chart');
  ok(unfiledReportMark('2026-11-30', '2026-07-31') === '11/30 발표 분기 미반영' && unfiledReportMark('2026-09-03', '2026-07-31') === '' && unfiledReportMark(null, '2026-07-31') === '', 'C7 one mark rule');
  const glance = moneyGlance({ symbol: 'ZZZ', quarters: [['2025-10-31', 300, -10], ['2026-01-31', 320, -8], ['2026-04-30', 340, -5], ['2026-07-31', 360, -2], ['2025-07-31', 280, -12]].map(([periodEnd, revenue, netIncome]) => ({ periodEnd, revenue, netIncome })), reportDay: '2026-11-30' });
  ok(glance.basis === '2026.7.31까지 4개 분기, 11/30 발표 분기 미반영', `C7 재무 한눈에 reads the same mark (${glance.basis})`);

  // C8. A pointer back is withheld with its antecedent, whatever subject words follow; its own figure keeps it.
  ok(qualifiesPrevious('이는 전망이지 확정 실적은 아닙니다.') && qualifiesPrevious('이 전망은 회사 가이던스입니다.') && qualifiesPrevious('해당 기업은 아직 확정하지 않았습니다.') && qualifiesPrevious('위 수치는 연간 기준입니다.'), 'C8 pointer-back sentences qualify the previous one');
  ok(!qualifiesPrevious('이는 매출 4.6억 달러 기준입니다.') && !qualifiesPrevious('이번 분기 매출은 늘었습니다.') && !qualifiesPrevious('수요는 여전히 높습니다.'), 'C8 a figure, "이번" or an ordinary sentence stays');
  const orphan = extractAnswerFallbackResult('현재 이 종목의 다음 분기 매출 전망은 1,300억 달러입니다. 이는 전망이지 확정 실적은 아닙니다. 수요는 함께 봐야 합니다.', true, { evidenceRows: [], today: '2026-12-01' }).text;
  ok(!orphan.includes('이는 전망이지') && orphan.includes('수요는 함께'), `C8 the orphan goes with its antecedent: ${orphan}`);

  // K1 + K2. One clock for the valuation line; the estimate printed by its Korean day.
  ok(kstShortDate('2026-11-30T22:31:00Z') === '12/1' && kstShortDate('2026-11-30T10:00:00Z') === '11/30' && kstShortDate('2026-11-30') === '11/30' && kstShortDate('x') === '', 'K2 the Korean day of a stamp');
  const keyRow = { sym: 'ZZZ', factorSessionDate: '2026-11-30', valuationPrice: 100 };
  const est = estimate('2026-11-30T22:31:00Z', '8/27/2026');
  ok(keyMetricsLine(keyRow, est, { now }) === '직전 4개 분기 PER 25.0배(조정 EPS), Forward PER 20.0배(예상치 12/1)', `K1 the line's clock: ${keyMetricsLine(keyRow, est, { now })}`);
  ok(keyMetricsLine(keyRow, est, { now: now + 30 * 86400000 }) === null, 'K1 thirty days on, the same clock drops the estimates (and the close) together');

  // K3. Reports are a quarter apart: within 45 days of the row's last report a brief is that quarter's later filing.
  const absorbed = estimate('2026-11-30T22:31:00Z', '10/15/2026');
  ok(!consensusView(keyRow, absorbed, { now, reportDay: '2026-11-13' })?.preReport && consensusView(keyRow, est, { now, reportDay: '2026-11-30' })?.preReport === true && !consensusView(keyRow, estimate('2026-10-30T10:00:00Z', '10/28/2026'), { now: Date.parse('2026-10-30T12:00:00Z'), reportDay: '2026-10-29' })?.preReport, 'K3 29 days is a later filing, 95 days a new report, 1 day the same release');
  ok(sameQuarterFilingOf(absorbed, '2026-11-13') === '2026-10-15' && sameQuarterFilingOf(est, '2026-11-30') === null && sameQuarterFilingOf(absorbed, '2026-10-16') === null, 'K3 the same-quarter filing reader');

  // K4. A report evening: the calendar time has passed with no result and no brief.
  const calendar = { status: 'current-reference', earnings: [{ symbol: 'CRWD', date: '2026-12-01', hour: null, epsEstimate: 0.32, epsActual: null, revenueActual: null }], upcoming: { CRWD: '2026-12-01|' } };
  const consensusRow = { trailing: { lastReportedAt: '11/23/2026' } };
  const schedule = (at, reportDay = null) => buildEarningsSchedule({ symbol: 'CRWD', calendar, consensus: consensusRow, nowMs: Date.parse(at), reportDay });
  // v60.86: the one countdown (earnings-moment.js countdownText) ends the line.
  ok(schedule('2026-12-01T13:00:00Z').text === '다음 실적 12/1(화) 미국 시간, 시각 미정, 오늘',`K4 before the time: ${schedule('2026-12-01T13:00:00Z').text}`);
  ok(schedule('2026-12-01T22:00:00Z').text === '12/1(화) 미국 시간 발표됨' && schedule('2026-12-01T22:00:00Z').state === 'awaiting', `K4 after the time: ${schedule('2026-12-01T22:00:00Z').text}`);
  ok(schedule('2026-12-01T22:00:00Z', '2026-12-01').text === '직전 발표 12/1, 다음 실적 일정 미확정', `K4 the brief arrived: ${schedule('2026-12-01T22:00:00Z', '2026-12-01').text}`);
  ok(schedule('2026-12-08T22:00:00Z').text === '직전 발표 11/23, 다음 실적 일정 미확정', 'K4 five days on, no awaiting');
  const resulted = { ...calendar, earnings: [{ ...calendar.earnings[0], epsActual: 0.4 }] };
  ok(awaitingEarningsFor(resulted, 'CRWD', { nowMs: Date.parse('2026-12-01T22:00:00Z') }) === null && nextEarningsFor(calendar, 'CRWD', { nowMs: Date.parse('2026-12-01T22:00:00Z') }) === null, 'K4 a row with its result is not awaited; the next finder still drops the passed date');
}
