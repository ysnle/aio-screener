// AI reading validation, the chat's question period and the chat tool loop. Facts:
//   1. a reading's figure is bound to the subject and window named nearest before it in its clause and to the direction
//      word after it, and compared with the packet's figure of that subject: a subject swap, a window swap, a unit swap and
//      a sign or direction against the packet block; a channel claim's figure stands only where the sentence says it is
//      the channel's; a date is a packet date that exists in the calendar; a raw field word blocks; a publisher sharing a
//      bracket with a date is taken out;
//   2. a sentence that names the session date and another date is read clause by clause;
//   3. the question period is a grammar (tense cue × unit × anchor × range marker), checked on a table of Korean questions;
//   4. impossible calendar days are refused everywhere (stampDay, the period, the tools);
//   5. the tool loop: a failed search is not a search, a cancelled question starts no tool, one call per id;
//   6. smaller seams: the claim sign for every unit, the latest-quote word from the observation's own phase and no future
//      quote, the subject-reading key carries the check version, a confirmed cause needs its document, an empty claim list
//      is not verified, a locked vault is not "no holdings", the renderer keeps a figure whose digits appear with another
//      unit, a company row about another listing is not common evidence, unfinished stops are limited answers.
export default async function run({ load, fail }) {
  const ok = (cond, label, detail = '') => { if (!cond) fail(`z6 ${label}${detail ? ` (${detail})` : ''}`); };
  const section = async (id, fn) => { try { await fn(); } catch (error) { fail(`z6 section ${id} threw: ${error.stack || error.message}`); } };
  const core = await load('src/ai/reading/reading-core.js');

  await section('1-reading', async () => {
    const P = (lines, basis = '2026-12-11') => ({ lines, basis });
    const codes = (text, packet) => core.coreReadingIssues(text, packet).map((issue) => issue.split(':')[0]);
    const has = (text, packet, code) => codes(text, packet).includes(code);
    const clean = (text, packet) => core.figureFindings(text, packet).length === 0;
    const channel = P(['[채널 주장 · 미확인 · 고용 · 12/11] 실업률 4.1%']);
    ok(has('실업률은 4.1%로 발표됐습니다.', channel, 'figure-unsupported'), 'a channel claim figure stated as an actual blocks');
    ok(!has('채널이 전한 수치(미확인)로 실업률은 4.1%입니다.', channel, 'figure-unsupported'), 'a channel figure said as the channel\'s stands');
    const spx = P(['S&P 500 -2.6%, 나스닥 -3.1%, 다우 -0.1%']);
    ok(has('나스닥 100은 5거래일 +2.6% 올랐습니다.', P(['S&P 500 5거래일 +2.6%']), 'figure-subject-mismatch'), 'an absent index cannot borrow a named index return');
    ok(has('S&P 500은 2.6% 올랐습니다.', spx, 'figure-direction-mismatch'), 'a rise word on a fall blocks');
    ok(clean('S&P 500은 2.6% 내렸습니다.', spx), 'a fall word on a fall stands');
    ok(has('S&P 500은 -2.6% 상승했습니다.', spx, 'figure-direction-mismatch'), 'a printed minus with a rise word blocks');
    ok(has('나스닥은 -0.1%로 마감했습니다.', spx, 'figure-subject-mismatch'), 'another index\'s figure under 나스닥 blocks');
    ok(clean('다우는 -0.1%로 마감했습니다.', spx), 'the figure under its own subject stands');
    ok(has('달러지수는 1,380원입니다.', P(['달러지수 104.2', '원/달러 1,380원']), 'figure-subject-mismatch'), 'indicator names swapped (달러지수 ↔ 원/달러) block');
    ok(has('스프레드는 348원입니다.', P(['하이일드 스프레드 348bp']), 'figure-unsupported'), 'a unit swap 348bp → 348원 blocks');
    ok(has('65주 동안 이어졌습니다.', P(['비중 65%']), 'figure-unsupported'), 'a unit swap 65% → 65주 blocks');
    ok(has('지지선은 120달러입니다.', P(['종목 120개']), 'figure-unsupported'), 'a dollar level made from a count blocks');
    ok(has('12/20 발표가 있습니다.', P(['12개 중 20개']), 'figure-unsupported'), 'a date assembled from two packet numbers blocks');
    ok(has('2/31에 발표됩니다.', P(['2개 31개']), 'figure-unsupported'), 'a day the calendar lacks blocks');
    const trend = P(['종목: NVDA', '가격 추세: 1개월 +5.0% · 3개월 +12.0%']);
    ok(has('NVDA는 1개월 +12.0% 올랐습니다.', trend, 'figure-window-mismatch'), 'a period swap (3개월 figure under 1개월) blocks');
    ok(clean('NVDA는 3개월 +12.0% 올랐습니다.', trend), 'the figure under its own window stands');
    ok(clean('S&P 500은 2.6% 내렸고 거래량은 20% 늘었습니다.', P(['S&P 500 -2.6%', '거래량 평균 대비 +20%'])), 'a figure in another clause is not bound to the first clause\'s subject');
    // Published true readings (12/11 basis) the first cut of these checks blocked, each beside the defect its rule closes.
    const proof = P(['반등의 다른 시장 확인(저점과 최근 종가를 같은 거래일끼리 비교, 원인 단정 아님): 확인 부족 — 다른 시장 확인 2/6, 11/20 저점부터 12/11 종가까지.']);
    ok(clean('다른 시장 확인은 2/6에 그쳐 반등을 믿을 근거는 아직 얇습니다.', proof), 'a count fraction the packet writes before a comma stands');
    ok(clean('다른 시장 확인도 6개 중 2개만 채워져 있어 확인 부족입니다.', proof), 'the fraction\'s counts stand as counts');
    ok(has('다른 시장 확인은 2/7에 그쳤습니다.', proof, 'figure-unsupported'), 'a fraction the packet does not write still blocks');
    const fear = P(['심리 판정 구성 요소: 공포 쪽 5/6 · 과열 쪽 0/6 (공포 쪽 쏠림)']);
    ok(clean('6개 구성 요소 중 5개가 공포 쪽입니다.', fear), 'a count read off "공포 쪽 5/6" stands');
    ok(has('6개 구성 요소 중 4개가 공포 쪽입니다.', fear, 'figure-unsupported'), 'a count the fraction does not give blocks');
    const session = P(['시장 이야기 최근 세션: 12/11 반도체(SOX) +4.2%, 나스닥 100 +1.3%, S&P 500 +0.3%, 동일가중 -0.2%. 상승이 주도주에 몰린 날입니다.']);
    ok(clean('다만 12/11은 반도체(SOX) +4.2%에 동일가중 -0.2%로, 상승이 주도주에 몰렸습니다.', session), '동일가중 is its own subject');
    ok(clean('12/11 반도체 +4.2%, 나스닥 100 +1.3%에 비해 동일가중 지수는 -0.2%라 상승이 몰렸습니다.', session), '동일가중 지수 after another index stands');
    ok(has('12/11 S&P 500은 -0.2%였습니다.', session, 'figure-subject-mismatch'), 'the equal-weight figure under S&P 500 blocks');
    ok(clean('다만 12/11 나스닥 100 상승은 반도체 +4.2%가 이끈 주도주 쏠림이었습니다.', session), 'a figure after another named noun is not bound to the earlier subject');
    ok(has('나스닥 100은 이날 +4.2%로 올랐습니다.', session, 'figure-subject-mismatch'), 'a subject still binds across 이날 / 종가 / 기준');
    ok(has('나스닥 100은 12/11 종가 기준 +4.2%였습니다.', session, 'figure-subject-mismatch'), 'a subject still binds across a date and 종가 기준');
    const path = P(['시장 이야기 다른 시장 금리 경로(2년물로 어림한 값이라 기간·위험 프리미엄이 섞임, 인상·인하 횟수 아님): 인상 반영 — 2년물 − 기준금리 중간값 +66bp, 11/10에는 +86bp — 지금 뜻: 인상 반영이 줄어드는 중']);
    ok(clean('금리는 중립이고 2년물로 어림한 인상 반영은 +66bp로 줄어드는 중입니다.', path), 'a signed bp level reached by a fall stands');
    ok(clean('인상 반영 +66bp가 줄어드는 중이라 인하 기대로 넘어갈 수 있습니다.', path), 'a signed bp level as the verb\'s subject stands');
    ok(has('S&P 500은 -2.6%로 상승했습니다.', spx, 'figure-direction-mismatch'), 'a percent change keeps the sign check with 로');
    const rates = P(['금리: 중립 (기준 12/9~12/10) · 근거: 미 10년물 4.93% (5거래일 -15bp, 20일 -7bp), 12/10; 1년 범위 내 위치 72%, 12/10; 판정 사유 20거래일 변화 판정 기준 안 · 수준은 1년 범위 상단 3분의 1 · 판정이 바뀌는 조건: 10년물 20일 +25bp 이상, 1년 범위 90% 이상에서 5일 상승 중 하나면 부담',
      '10년물 종가 변화: 5거래일 -15bp · 20거래일 -7bp']);
    ok(clean('10년 금리가 20거래일 +25bp 이상 오르면 금리 판정도 부담으로 바뀝니다.', rates), 'a packet window does not bind across its \' · \' items');
    ok(has('10년물은 20거래일 -15bp 내렸습니다.', rates, 'figure-window-mismatch'), 'a 5-day figure under 20거래일 still blocks');
    ok(has('반도체가 올랐습니다(12/12 보도, 12/12 date 기준).', P(['x'], '2026-12-12'), 'field-word-leak'), 'a raw field word in the prose blocks');
    const stripped = core.stripReadingPublishers('반도체가 올랐습니다(12/12 Reuters 보도). 또 (CNBC) 이후입니다.');
    ok(stripped.named && stripped.text === '반도체가 올랐습니다(12/12 보도). 또 이후입니다.', 'a publisher sharing a bracket with a date is taken out, the date stays', stripped.text);
    // The investigation lane keeps a channel claim as a lead an inference may rest on.
    ok(core.unsupportedFigures('실업률 4.1%가 거론됐다', channel).length === 0, 'the investigation lane reads channel lines as evidence');
    const { buildSubjectPacket } = await load('src/ai/reading/subject-reading.js');
    const packet = buildSubjectPacket('chart', { symbol: 'NVDA', analysis: { available: true, asOf: '2026-12-11', stateLabel: '상승 추세' } });
    ok(packet?.key?.includes(`:${core.READING_CHECK_VERSION}:`), 'a subject reading key carries the check version', packet?.key);
  });

  await section('2-two-dates', async () => {
    const { sessionMoveIssues } = await load('scripts/lib/market-analysis-validate.mjs');
    const context = '시장 이야기 최근 세션: 12/11 S&P 500 -2.6%, 나스닥 -3.1%.';
    ok(sessionMoveIssues('12/11 S&P 500은 -2.6%로 내렸고 12/10 나스닥은 +0.8%였습니다.', { context }).length === 0, 'a true two-date sentence is not blocked');
    ok(sessionMoveIssues('12/11 S&P 500은 -2.6%로 내렸고 나스닥은 +0.8%였습니다.', { context }).includes('session-move-mismatch'), 'a wrong move under the session date still blocks');
  });

  await section('3-period', async () => {
    const { questionSpan } = await load('src/ai/time/question-span.js');
    const fri = Date.parse('2026-12-11T03:00:00Z'); // Friday noon in Korea
    const sun = Date.parse('2026-12-13T03:00:00Z'); // Sunday noon in Korea
    // [now, question, kind, from, to, ahead?]
    const table = [
      [sun, '이번 주 발표된 고용 지표는 어땠어?', 'past', '2026-12-07', '2026-12-13'],
      [sun, '이번 주에 이미 나온 고용 지표는?', 'past', '2026-12-07', '2026-12-13'],
      [sun, '이번 주 뭘 봐야 해?', 'future', '2026-12-14', '2026-12-20'],
      [fri, '이번 주부터 반도체 흐름은?', 'past', '2026-12-07', '2026-12-11'],
      [fri, '내일부터 일정은?', 'future', '2026-12-12', '2026-12-18'],
      [fri, '다다음 주 일정 알려줘', 'future', '2026-12-21', '2026-12-27'],
      [fri, '이번 달 남은 일정은?', 'running', '2026-12-11', '2026-12-11', '2026-12-31'],
      [fri, '2026-02-30 종가는?', 'invalid'],
      [fri, '2026-11-00 종가는?', 'invalid'],
      [fri, '11월 31일 종가는?', 'invalid'],
      [fri, '지난달 15일 종가는?', 'past', '2026-11-15', '2026-11-15'],
      [fri, '11월 1일~15일 수익률은?', 'past', '2026-11-01', '2026-11-15'],
      [fri, '11월 1일 ~ 15일 흐름', 'past', '2026-11-01', '2026-11-15'],
      [fri, '11월 3일부터 15일까지', 'past', '2026-11-03', '2026-11-15'],
      [fri, '3일 전 종가는?', 'past', '2026-12-08', '2026-12-08'],
      [fri, '최근 5거래일 흐름은?', 'past', '2026-12-07', '2026-12-11'],
      [fri, '5거래일 동안 흐름', 'past', '2026-12-07', '2026-12-11'],
      [fri, '최근 20거래일 흐름', 'past', '2026-11-16', '2026-12-11'],
      [fri, '11월 3일과 11월 10일, 11월 20일 비교해줘', 'past', '2026-11-03', '2026-11-20'],
      [fri, '11월 20일까지 수익률은?', 'past', '2026-11-01', '2026-11-20'],
      [fri, '지지난주 흐름', 'past', '2026-11-23', '2026-11-29'],
      [fri, '지난주 어땠어', 'past', '2026-11-30', '2026-12-06'],
      [fri, '다음 주 일정', 'future', '2026-12-14', '2026-12-20'],
      [fri, '이번 주 일정', 'running', '2026-12-07', '2026-12-11', '2026-12-13'],
      [fri, '어제 왜 빠졌어', 'past', '2026-12-10', '2026-12-10'],
      [fri, '그저께 종가', 'past', '2026-12-09', '2026-12-09'],
      [fri, '모레 발표', 'future', '2026-12-13', '2026-12-13'],
      [fri, '내일 발표된다는 CPI', 'future', '2026-12-12', '2026-12-12'],
      [fri, '오늘 시장 어때', 'current', '2026-12-11', '2026-12-11'],
      [fri, '이번 달 3일 종가', 'past', '2026-12-03', '2026-12-03'],
      [fri, '다음 달 10일 일정', 'future', '2027-01-10', '2027-01-10'],
      [fri, '다다음 달 일정', 'future', '2027-02-01', '2027-02-28'],
      [fri, '지난달 어땠어', 'past', '2026-11-01', '2026-11-30'],
      [fri, '최근 3개월 흐름', 'past', '2026-09-11', '2026-12-11'],
      [fri, '지난 2주 동안', 'past', '2026-11-27', '2026-12-11'],
      [fri, '한 달 전보다 얼마나 올랐어', 'past', '2026-11-11', '2026-12-11'],
      [fri, '1년 전 주가', 'past', '2025-12-11', '2025-12-11'],
      [fri, '작년 10월 이후 흐름', 'past', '2025-10-01', '2026-12-11'],
      [fri, '2025년 실적', 'past', '2025-01-01', '2025-12-31'],
      [fri, '2026-10-01부터 2026-10-31까지', 'past', '2026-10-01', '2026-10-31'],
      [fri, '내년 전망', 'future', '2027-01-01', '2027-12-31'],
      [fri, '200일선 위야?', 'none'],
      [fri, '52주 고점 근처야?', 'none'],
      [fri, '3년물 금리', 'none']
    ];
    ok(table.length >= 40, 'the period table holds at least 40 questions', String(table.length));
    for (const [now, query, kind, from, to, ahead] of table) {
      const span = questionSpan(query, now);
      const fits = span.kind === kind && (from === undefined || (span.from === from && span.to === to)) && (ahead === undefined || span.ahead === ahead);
      ok(fits, `period "${query}" → ${kind} ${from || ''}~${to || ''}${ahead ? ` ahead ${ahead}` : ''}`, JSON.stringify(span));
    }
    const { questionFrame } = await load('src/ai/prompt/question-frame.js');
    ok(/달력에 없는 날/.test(questionFrame({ query: '2026-02-30 종가는?', now: fri }).text), 'the frame tells the model an impossible day is not a day');
  });

  await section('4-calendar', async () => {
    const sd = await load('src/domain/shared/session-date.js');
    ok(sd.stampDay('2026-11-00') === null && sd.stampDay('2026-02-30') === null && sd.isoDay('2026-04-31') === null, 'impossible days are not days');
    ok(sd.stampDay('2028-02-29T10:00:00Z') === '2028-02-29' && sd.isoDay('2026-02-29') === null, 'a leap day exists only in a leap year');
    const { STOCK_TOOLS } = await load('src/ai/tools/stock-tools.js');
    const priceHistory = STOCK_TOOLS.find((tool) => tool.name === 'price_history');
    const now = Date.parse('2026-12-11T03:00:00Z');
    const refused = await priceHistory.run({ symbol: '^GSPC', sessions: 60, from: null, to: '2026-11-00' }, { root: {}, signal: null, now });
    ok(!!refused?.error && /달력/.test(refused.error), 'price_history refuses an impossible to-date', JSON.stringify(refused));
    // `to` alone: the sessions that end on that day, not the latest ones (a Korean listing's fallback series as the bars).
    const weekdays = [];
    for (let ms = Date.parse('2026-11-02T00:00:00Z'); ms <= Date.parse('2026-12-10T00:00:00Z'); ms += 86400000) { const day = new Date(ms); if (day.getUTCDay() % 6) weekdays.push(day.toISOString().slice(0, 10)); }
    const root = { _aioNormalizeTickerInput: (text) => text, _aioIsKnownTicker: () => true,
      fetchKrDailyCandles: async () => weekdays.map((date, index) => ({ date, open: 100 + index, high: 101 + index, low: 99 + index, close: 100 + index, volume: 1 })) };
    const until = await priceHistory.run({ symbol: '005930.KS', sessions: 5, from: null, to: '2026-11-20' }, { root, signal: null, now });
    ok(!until.error && /2026-11-20/.test(until.text) && !/2026-12-0/.test(until.text), 'price_history with only `to` ends on that day', String(until.text || until.error).slice(0, 300));
  });

  await section('5-loop', async () => {
    const loop = await load('src/ai/tools/loop.js');
    ok(loop.searchedIn({ content: [{ type: 'web_search_tool_result', content: { type: 'web_search_tool_result_error', error_code: 'unavailable' } }], usage: { server_tool_use: { web_search_requests: 1 } } }) === false, 'a failed search is not a search');
    ok(loop.searchedIn({ content: [{ type: 'web_search_tool_result', content: [{ type: 'web_search_result', url: 'https://x' }] }] }) === true, 'a search with results is a search');
    let started = 0;
    const controller = new AbortController();
    controller.abort();
    const cancelled = await loop.runToolCalls([{ id: 'a', name: 'news', input: {} }], { signal: controller.signal, run: () => { started += 1; return { ok: true, text: 'x' }; } }).then(() => 'ran', () => 'rejected');
    ok(cancelled === 'rejected' && started === 0, 'a cancelled question starts no tool', `${cancelled} ${started}`);
    started = 0;
    const twice = await loop.runToolCalls([{ id: 'a', name: 'news', input: {} }, { id: 'a', name: 'news', input: {} }], { run: () => { started += 1; return { ok: true, text: 'x' }; } });
    ok(started === 1 && twice.outputs.length === 1, 'a repeated call id runs once and is answered once', `${started} ${twice.outputs.length}`);
  });

  await section('6-seams', async () => {
    const { claimIssues } = await load('scripts/lib/claim-validate.mjs');
    const facts = { spx: { asOf: '2026-12-11', values: { change: -50 } } };
    const claim = (value) => ({ subject: 'spx', measure: 'change', asOf: '2026-12-11', figures: [{ label: '하루 변화', value, unit: 'usd', basis: 'change' }] });
    ok(claimIssues(claim(50), facts).some((issue) => issue.check === 'value'), 'a dollar change printed on the other side of zero is a value error');
    ok(!claimIssues(claim(-50), facts).some((issue) => issue.check === 'value'), 'the same dollar change with its sign stands');
    const { latestQuote } = await load('src/ai/context/latest-quote.js');
    const friNoonEt = Date.parse('2026-12-11T17:00:00Z'); // Friday 12:00 New York, mid-session
    const saturday = Date.parse('2026-12-12T15:00:00Z');
    const root = { _liveData: { AAPL: { price: 200, pct: 1, observedAt: new Date(friNoonEt).toISOString(), currency: 'USD' } } };
    const weekend = latestQuote(root, 'AAPL', { now: saturday });
    ok(!/정규장 종가/.test(weekend.text) && /장중 관측값/.test(weekend.text), 'a Friday mid-session print read on Saturday is not called the close', weekend.text);
    const future = latestQuote({ _liveData: { AAPL: { price: 200, observedAt: new Date(saturday + 19 * 3600000).toISOString() } } }, 'AAPL', { now: saturday });
    ok(future.quote === null, 'a quote stamped hours ahead is not read', future.text);
    const { serverInvestigation } = await load('src/data/server-investigation.js');
    const inv = serverInvestigation({ _aioMarketInvestigation: { schemaVersion: 'market-investigation.v1', status: 'verified', session: { us: '2026-12-11' }, verdict: '금리가 뛰었습니다.', paragraphs: ['금리가 뛰면서 기술주가 밀렸습니다.'],
      causes: [{ claim: '고용 지표가 강했다', kind: 'official', outlet: null, date: null, url: null }], unknowns: [] } });
    ok(inv?.causes?.[0]?.kind === 'inference', 'an official cause without a link or outlet and date is an inference', JSON.stringify(inv?.causes));
    const { verifyServerMarketAnalysis } = await load('src/data/server-market-analysis.js');
    const ma = verifyServerMarketAnalysis({ full: '시장은 내렸습니다.', schemaVersion: 'market-analysis.v2', semanticStatus: 'verified', semanticIssues: [], claims: [],
      metricEvidence: [{ evidenceId: 'a', metricId: 'x', unit: 'pct', source: 's', asOf: '2026-12-11', value: 1 }, { evidenceId: 'b', metricId: 'y', unit: 'pct', source: 's', asOf: '2026-12-11', value: 2 }] });
    ok(ma.analysis === null, 'an empty claim list is not a verified analysis');
    const readings = await load('src/ai/context/daily-readings.js');
    const askedAt = Date.parse('2026-12-11T03:00:00Z');
    const old = { status: 'verified', full: '12/8 종가에는 S&P 500이 0.65% 상승했습니다.', generatedAt: new Date(askedAt - 3 * 86400000).toISOString() };
    ok(readings.marketReadingContext({ _serverMarketAnalysis: old }, { now: askedAt }) === '', 'an ungraded file does not certify a three-day-old market reading');
    const { personalTurn } = await load('src/ai/context/personal-turn.js');
    const locked = personalTurn({ root: { isPortfolioLocked: () => true, getPortfolioData: () => [], AIO: { hasPortfolioAIConsent: () => true } }, query: '내 포트폴리오 어때?', ctxId: 'portfolio' });
    ok(/잠겨/.test(locked.prompt) && !/보유 종목이 없다/.test(locked.prompt), 'a locked vault is sent as locked, not as no holdings', locked.prompt);
    const { renderAnswerPlan } = await load('src/ai/response/renderer.js');
    const rendered = renderAnswerPlan({ schemaVersion: 'answer-plan.v1', summary: '수익률은 123.45%였습니다.', claims: { claims: [{ text: '종가', value: 123.45, unit: 'USD', status: 'verified' }] }, sections: [] });
    ok(/확인된 수치/.test(rendered), 'a confirmed 123.45 달러 stays listed when the prose writes 123.45%', rendered);
    const { supportedNumbersFromEvidence } = await load('src/ai/response/publication.js');
    const rows = [{ ticker: 'AMD', symbol: 'AMD', entity: 'AMD', value: 150, unit: 'USD', asOf: '2026-12-11', source: 'x', status: 'ok', scale: 'raw' },
      { entity: 'SPX', value: 6800, unit: 'index', asOf: '2026-12-11', source: 'x', status: 'ok', scale: 'raw' }];
    const numbers = supportedNumbersFromEvidence(rows, Date.parse('2026-12-11T22:00:00Z'), { entities: ['NVDA'] }) || [];
    ok(!numbers.some((number) => number.value === 150), 'another listing\'s figure is not common evidence', JSON.stringify(numbers));
    const pipeline = await load('src/ai/response/publication.js');
    const header = pipeline.summarizeAnswerLimitations(['search-interrupted']);
    ok(/검색이 중간에 멈춰/.test(header), 'a paused search says the search was interrupted', header);
    const { breadthCardLine } = await load('src/ai/context/market-content.js');
    const line = breadthCardLine({ id: 'advance', title: '상승, 하락 종목', first: '상승 60.0%', second: '하락 40.0%', detail: '', eligible: 500, universe: 503 });
    ok(/분모는 상승·하락 종목 합계\(보합 제외\)/.test(line) && /보합 포함/.test(line), 'the breadth line names the share\'s denominator', line);
  });
}
