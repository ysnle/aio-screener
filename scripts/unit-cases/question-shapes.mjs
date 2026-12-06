// A chat question is read by its shape, not by a list of known questions: who or what it is about (a company, a fund,
// an index, a rate, a currency, a commodity, a coin, a sector, the whole market, or nothing of its own), the stretch of
// time it names, what it asks, and whether it continues the previous turn. This case builds every combination of those
// axes from templates and checks the reading the model is handed (src/ai/prompt/question-frame.js), then checks that
// what a question can name a tool can read: every registered instrument through the bar tools, any past period as dates,
// and the day's verified readings. Counts are asserted, so a combination that silently stops being built fails too.
// Each rule has a control that reproduces the earlier behaviour and must fail.
export default async function run({ load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(msg); };
  const { questionFrame } = await load('src/ai/prompt/question-frame.js');
  const { questionSpan } = await load('src/ai/time/question-span.js');
  const { createQuestionPlan } = await load('src/ai/orchestrator/question-planner.js');
  const { resolveChatTickers } = await load('src/ai/entity/chat-tickers.js');
  const { extractTickers } = await load('src/ai/entity/extract-tickers.js');
  const { MARKET_INSTRUMENTS, marketInstrument, priceUnitOf } = await load('src/domain/instruments/market-instruments.js');
  const { nicknameSymbol } = await load('src/domain/instruments/nicknames.js');
  const { resolveToolSymbol } = await load('src/ai/tools/symbol.js');
  const registry = await load('src/ai/tools/registry.js');
  const readings = await load('src/ai/context/daily-readings.js');
  const { createResearchDecision } = await load('src/ai/research/decision.js');
  const { isIsoDay } = await load('src/domain/shared/session-date.js');

  const now = Date.parse('2026-12-01T03:00:00Z'); // Tuesday 1 December 2026, noon in Korea
  const read = (query, state = {}) => {
    const plan = createQuestionPlan({ query, route: null, now: new Date(now), root: {} });
    const tickers = resolveChatTickers({ query, questionPlan: plan, state, companiesOnly: true });
    const frame = questionFrame({ query, plan, tickers, prior: state._lastChatSubjects || [], now });
    const subjects = frame.subjects.length ? frame.subjects : frame.carried;
    if (subjects.length) state._lastChatSubjects = subjects.slice();
    return { plan, tickers, frame };
  };

  // 1. Periods: a phrase becomes dates. Words that only look like a period are none.
  const spans = [
    ['지난달 어땠어', 'past', '2026-11-01', '2026-11-30'], ['지난 달 흐름', 'past', '2026-11-01', '2026-11-30'], ['작년 수익률', 'past', '2025-01-01', '2025-12-31'],
    ['재작년 고점', 'past', '2024-01-01', '2024-12-31'], ['올해 얼마나 올랐어', 'past', '2026-01-01', '2026-12-01'], ['작년 10월 이후 흐름', 'past', '2025-10-01', '2026-12-01'],
    ['3월 저점부터 얼마나', 'past', '2026-03-01', '2026-12-01'], ['11월 14일에 무슨 일', 'past', '2026-11-14', '2026-11-14'], ['2025년 3월 흐름', 'past', '2025-03-01', '2025-03-31'],
    ['2025년 실적', 'past', '2025-01-01', '2025-12-31'], ['2026-10-01부터 2026-10-31까지', 'past', '2026-10-01', '2026-10-31'], ['2026.11.20 이후', 'past', '2026-11-20', '2026-12-01'],
    ['최근 3개월 흐름', 'past', '2026-09-01', '2026-12-01'], ['지난 2주 동안', 'past', '2026-11-17', '2026-12-01'], ['1년 전 주가', 'past', '2025-12-01', '2026-12-01'],
    ['6개월간 흐름', 'past', '2026-06-01', '2026-12-01'], ['한 달 전보다', 'past', '2026-11-01', '2026-12-01'], ['5일 전에는', 'past', '2026-11-26', '2026-12-01'],
    ['어제 왜 빠졌어', 'past', '2026-11-30', '2026-11-30'], ['지난주 흐름', 'past', '2026-11-23', '2026-11-29'], ['오늘 시장 어때', 'current', '2026-12-01', '2026-12-01'],
    ['지금 사도 돼', 'current', '2026-12-01', '2026-12-01'], ['이번 주 뭘 봐야 해', 'running', '2026-11-30', '2026-12-01'], ['12월 일정', 'running', '2026-12-01', '2026-12-01'],
    ['다음 주 일정', 'future', '2026-12-07', '2026-12-13'], ['내일 발표', 'future', '2026-12-02', '2026-12-02'], ['내년 전망', 'future', '2027-01-01', '2027-12-31'],
    ['다가오는 1월 효과', 'future', '2027-01-01', '2027-01-31'], ['다음 달 FOMC', 'future', '2027-01-01', '2027-01-31']
  ];
  for (const [query, kind, from, to] of spans) {
    const span = questionSpan(query, now);
    ok(span.kind === kind && span.from === from && span.to === to, `period "${query}" → ${kind} ${from}~${to}, got ${JSON.stringify(span)}`);
  }
  const noSpan = ['200일선 위야?', '52주 고점 근처야?', '한일 관계 전망', 'PER 20배', '5일선 지지', '국내 일정', '50일 이동평균', '3년물 금리', '엔비디아 어때'];
  for (const query of noSpan) ok(questionSpan(query, now).kind === 'none', `"${query}" names no period (${JSON.stringify(questionSpan(query, now))})`);
  ok(questionSpan('이번 주 뭘 봐야 해', now).ahead === '2026-12-06', 'a running week keeps its own end');
  // Sunday (KST): a forward ask of "이번 주" is the week that opens tomorrow; a look back stays the week that just ended.
  const sunday = Date.parse('2026-12-06T00:26:00Z');
  const ahead = questionSpan('이번 주 뭘 봐야 해?', sunday), back = questionSpan('이번 주 시장 어땠어?', sunday);
  ok(ahead.kind === 'future' && ahead.from === '2026-12-07' && ahead.to === '2026-12-13', `v60.87 Sunday forward ask of this week → the coming week, got ${JSON.stringify(ahead)}`);
  ok(back.kind === 'past' && back.from === '2026-11-30' && back.to === '2026-12-06', `v60.87 Sunday look back keeps the ended week, got ${JSON.stringify(back)}`);
  // A month still ahead on the calendar is last year's; the same month named as upcoming is next year's.
  ok(questionSpan('1월 흐름', Date.parse('2026-02-10T03:00:00Z')).from === '2026-01-01' && questionSpan('11월 흐름', Date.parse('2026-02-10T03:00:00Z')).from === '2025-11-01', 'a bare month is the latest one that has begun');

  // 2. Instruments: every word of the table reaches a symbol in the question and in a tool, with no app globals at all
  //    (the known-symbol check refuses every ^, =F, =X and -USD symbol, which is why no tool could read them).
  let words = 0;
  for (const item of MARKET_INSTRUMENTS) {
    ok(resolveToolSymbol({}, item.symbol) === item.symbol && priceUnitOf(item.symbol, 'USD') === item.unit, `${item.symbol} resolves by its symbol with its own unit`);
    for (const name of item.names) {
      words += 1;
      ok(marketInstrument(name)?.symbol === item.symbol && nicknameSymbol(name) === item.symbol && resolveToolSymbol({}, name) === item.symbol, `"${name}" is ${item.symbol} in the question table and in the tools`);
      ok(nicknameSymbol(name, { companiesOnly: true }) === null, `"${name}" is not a company`);
    }
  }
  ok(MARKET_INSTRUMENTS.length === 23 && words === 66, `23 instruments and 66 words are covered (${MARKET_INSTRUMENTS.length}, ${words})`);
  for (const word of ['금일', '코스피200선물x', '유가증권', '은행', '달러구트', 'BTC-USDT', '^ZZZ']) ok(marketInstrument(word) === null && resolveToolSymbol({}, word) === null, `"${word}" is not an instrument`);
  const oldGate = { _aioNormalizeTickerInput: (raw) => String(raw).toUpperCase(), _aioIsKnownTicker: () => false };
  ok(resolveToolSymbol(oldGate, '코스피') === '^KS11' && resolveToolSymbol(oldGate, 'NVDA') === null, 'an instrument does not depend on the company check, and the company check still refuses what it does not know');

  // 3. Every instrument is read by the bar tools in its own unit, and refused by the company tools with where to look.
  const DAY = 86400000;
  const bars = (n, base) => { const rows = []; for (let i = 0; i < n; i += 1) { const close = base * (1 + 0.1 * Math.sin(i / 9) + i / (n * 4)); rows.push({ ts: Math.floor((now - 2 * DAY - (n - 1 - i) * DAY) / 1000), close }); }
    return { timestamps: rows.map((r) => r.ts), opens: rows.map((r) => r.close), highs: rows.map((r) => r.close * 1.01), lows: rows.map((r) => r.close * 0.99), closes: rows.map((r) => r.close), volumes: rows.map(() => 1e6), meta: { currency: 'USD', exchangeTimezoneName: 'America/New_York' } }; };
  const asked = [];
  // A new root each time: the bar loader keeps one request per root, symbol and range.
  const newRoot = () => ({ _aioFetchYahooChartData: async (symbol, range) => { asked.push(`${symbol}|${range}`); return bars(range === '2y' ? 400 : 900, 100); }, _aioGetCanonicalScreenerRows: () => [] });
  const toolRoot = newRoot();
  const call = (name, args, rootRef = toolRoot) => registry.runTool(name, JSON.stringify(args), { root: rootRef, now });
  let barReads = 0;
  for (const item of MARKET_INSTRUMENTS) {
    const history = await call('price_history', { symbol: item.names[0], sessions: 5, from: null, to: null });
    ok(history.ok && history.entities[0] === item.symbol && history.text.includes(item.label), `price_history reads ${item.symbol} from "${item.names[0]}" (${history.text.slice(0, 90)})`);
    ok(item.unit === 'USD' ? /\$\d/.test(history.text) : !/\$\d|통화 미확인/.test(history.text) && history.text.includes(` ${item.unit}`), `${item.symbol} is printed in ${item.unit} (${history.text.split('\n')[1]})`);
    const levels = await call('technicals', { symbols: [item.symbol] });
    ok(levels.ok && levels.entities[0] === item.symbol && !/셋업 읽기|종목 렌즈/.test(levels.text), `technicals reads ${item.symbol} as levels without the company setup lines (${levels.text.slice(0, 90)})`);
    for (const tool of ['trend', 'fundamentals', 'company_story', 'consensus']) {
      const refused = await call(tool, { symbol: item.symbol });
      ok(!refused.ok && refused.text.includes('기업 자료가 없습니다') && refused.text.includes('price_history'), `${tool} tells where ${item.symbol}'s facts are (${refused.text.slice(0, 80)})`);
    }
    barReads += 2;
  }
  ok(barReads === 46, `every instrument was read by both bar tools (${barReads})`);
  ok(/종목 1~3개/.test(JSON.stringify(registry.toolDefinitions())) && registry.toolDefinitions().length === 12, 'the tool count stays 12');

  // 4. A past period is read as dates: the summary is the period's own first and last close, and the request reaches as
  //    far back as the period starts.
  asked.length = 0;
  const period = await call('price_history', { symbol: 'KRW=X', sessions: 60, from: '2026-10-01', to: '2026-10-31' }, newRoot());
  const barRows = (text) => text.split('\n').filter((line) => isIsoDay(line.slice(0, 10)) && line.slice(10).startsWith(' 종가'));
  const rows = barRows(period.text);
  ok(period.ok && rows.length >= 28 && rows.every((line) => line >= '2026-10-01' && line.slice(0, 10) <= '2026-10-31'), `a period returns only its own days (${rows.length} rows, ${rows[0]} … ${rows.at(-1)})`);
  const firstClose = Number(rows[0].match(/종가 ([\d,.]+)/)[1].replace(/,/g, '')), lastClose = Number(rows.at(-1).match(/종가 ([\d,.]+)/)[1].replace(/,/g, ''));
  const change = ((lastClose / firstClose - 1) * 100);
  const summary = period.text.split('\n').find((line) => line.includes('구간 요약')) || '';
  ok(summary.includes(`${change >= 0 ? '+' : ''}${change.toFixed(1)}%`) && summary.includes('구간 고가') && summary.includes('구간 저가'), `the period summary states the change the rows give (${summary} vs ${change.toFixed(1)}%)`);
  ok(asked.join() === 'KRW=X|2y', `a recent period asks for two years (${asked.join()})`);
  asked.length = 0;
  const long = await call('price_history', { symbol: '코스피', sessions: 60, from: '2024-06-01', to: null }, newRoot());
  ok(long.ok && asked.join() === '^KS11|5y' && /거래일 간격/.test(long.text) && long.text.split('\n').length <= 130, `a long period reaches five years and is sampled (${asked.join()}, ${long.text.split('\n').length} lines)`);
  const recent = await call('price_history', { symbol: '코스피', sessions: 5, from: null, to: null });
  ok(recent.ok && !recent.text.includes('구간 요약') && barRows(recent.text).length === 5, 'without a period the recent sessions are returned as before');
  for (const bad of [{ from: '2026-13-40', to: null }, { from: '2026-11-10', to: '2026-11-01' }, { from: '2031-01-01', to: null }]) {
    const out = await call('price_history', { symbol: 'KRW=X', sessions: 60, ...bad });
    ok(!out.ok, `a period that cannot be read is refused (${JSON.stringify(bad)} → ${out.text.slice(0, 60)})`);
  }

  // 5. The question matrix: subject class × what is asked × period. The reading names the subject by its class, the
  //    period as dates and at least one need with where to read it.
  const SUBJECTS = [
    ['NVDA', 'company', 'NVDA'], ['SCHD', 'company', 'SCHD'], ['005930.KS', 'company', '005930.KS'], ['247540.KQ', 'company', '247540.KQ'],
    ['코스피', 'instrument', '^KS11'], ['나스닥100', 'instrument', '^NDX'], ['원달러', 'instrument', 'KRW=X'], ['유가', 'instrument', 'CL=F'], ['비트코인', 'instrument', 'BTC-USD'], ['미국10년물', 'instrument', '^TNX'], ['VIX', 'instrument', '^VIX'],
    ['반도체 섹터', 'sector', null], ['시장', 'market', null]
  ];
  const ASKS = [['왜 떨어졌어?', '왜 그렇게 움직였는가'], ['전망은?', '앞으로 어떻게 될 수 있는가'], ['지금 사도 돼?', '어떻게 대응할 것인가'], ['차트 지지선은?', '가격 수준과 추세가 어떤가'], ['관련 뉴스 알려줘', '무슨 일이 있었는가'], ['어때?', null]];
  const PERIODS = [['', 'none'], ['지난달 ', 'past'], ['작년 10월 이후 ', 'past'], ['최근 3개월 ', 'past'], ['다음 주 ', 'future']];
  let cells = 0;
  const failures = [];
  for (const [word, cls, symbol] of SUBJECTS) for (const [ask, need] of ASKS) for (const [phrase, kind] of PERIODS) {
    cells += 1;
    const query = `${phrase}${word} ${ask}`;
    const { frame, tickers } = read(query);
    const why = [];
    if (cls === 'company' && !(frame.companies.includes(symbol) && [...tickers].join() === symbol)) why.push(`company ${symbol} not read (${frame.companies}; ${[...tickers]})`);
    if (cls === 'instrument' && !(frame.instruments.some((item) => item.symbol === symbol) && !frame.companies.length && frame.text.includes(`(${symbol})`))) why.push(`instrument ${symbol} not read`);
    if (cls === 'instrument' && /fundamentals, company_story/.test(frame.text)) why.push('an instrument is sent to the company tools');
    if (cls === 'sector' && !frame.sector) why.push('sector not read');
    if ((cls === 'sector' || cls === 'market') && (frame.companies.length || frame.carried.length)) why.push('a subject was invented');
    const wantKind = kind === 'none' && ask.includes('지금') ? 'current' : kind;
    if (frame.span.kind !== wantKind) why.push(`period ${frame.span.kind}, want ${wantKind}`);
    if (kind === 'past' && !frame.text.includes(`from="${frame.span.from}"`)) why.push('past period has no dates for the price tool');
    if (!frame.needs.length) why.push('no need named');
    if (need && cls !== 'market' && !frame.needs.some(([asked0]) => asked0 === need)) why.push(`need "${need}" missing (${frame.needs.map(([a]) => a).join(' / ')})`);
    if (why.length) failures.push(`${query} → ${why.join('; ')}`);
  }
  ok(cells === 390 && !failures.length, `question matrix ${cells - failures.length}/${cells} read: ${failures.slice(0, 6).join(' | ')}`);

  // 6. Follow-ups: a question with no subject of its own continues the previous turn's, whatever its wording; a
  //    question with a topic of its own does not. Checked after a company turn and after an instrument turn.
  const CONTINUES = ['실적은 언제야?', '그럼 지금 사도 돼?', '왜 떨어졌어?', '지난달에는 어땠어', '차트는?', '전망은?', '최근 뉴스 있어?', '그럼 다음 주는?', '목표가는 얼마야?', '손절은 어디서 해?'];
  const OWN_TOPIC = ['오늘 시장 어때?', '저평가 종목 찾아줘', 'PER이 뭐야?', '내 포트폴리오 어때?', '반도체 섹터 전망은?', '금리 오르면 어떻게 돼?', '고마워', '환율 어때?'];
  let follow = 0;
  for (const [first, symbol] of [['NVDA 어때?', 'NVDA'], ['005930.KS 실적 어때?', '005930.KS'], ['코스피 왜 올랐어?', '^KS11'], ['유가 전망 어때?', 'CL=F']]) {
    for (const next of CONTINUES) {
      follow += 1;
      const state = {};
      read(first, state);
      const { frame, tickers } = read(next, state);
      ok(frame.carried.includes(symbol) && !frame.subjects.length, `after "${first}", "${next}" continues ${symbol} (carried ${frame.carried}; ${frame.text.split('\n')[2]})`);
      if (!marketInstrument(symbol) && /[?？]$/.test(next)) ok([...tickers].includes(symbol) && tickers.source === 'followup', `the continued company's rows reach the prompt for "${next}" (${[...tickers]} ${tickers.source})`);
    }
    for (const next of OWN_TOPIC) {
      follow += 1;
      const state = {};
      read(first, state);
      const { frame, tickers } = read(next, state);
      ok(!frame.carried.length && ![...tickers].includes(symbol), `after "${first}", "${next}" starts its own subject (carried ${frame.carried}; tickers ${[...tickers]})`);
    }
  }
  ok(follow === 72, `72 follow-up pairs were read (${follow})`);
  // A new subject replaces the old one, and a third turn continues the newest.
  const chain = {};
  read('NVDA 어때?', chain); read('코스피 왜 올랐어?', chain);
  const third = read('차트는?', chain);
  ok(third.frame.carried.join() === '^KS11' && ![...third.tickers].includes('NVDA'), `the newest subject is the one continued (${third.frame.carried}; ${[...third.tickers]})`);
  // Control: the earlier rule continued a subject only for a pointing word ("그 종목"), which a resolver without the
  // classified question still does.
  const oldState = { _lastChatTickers: ['NVDA'] };
  ok(resolveChatTickers({ query: '실적은 언제야?', state: oldState, companiesOnly: true }).length === 0 && resolveChatTickers({ query: '그 종목 실적은?', state: oldState, companiesOnly: true }).join() === 'NVDA', 'without the classified question only a pointing word continues a subject (the earlier behaviour)');

  // 7. A typed KRX symbol is one subject: its suffix is not a ticker and a KOSDAQ code is not re-read as KOSPI.
  ok(extractTickers('005930.KS랑 AMD 비교').join() === 'AMD,005930.KS' && extractTickers('247540.KQ 어때').join() === '247540.KQ' && extractTickers('005930 어때').join() === '005930.KS', `typed KRX symbols (${extractTickers('005930.KS랑 AMD 비교')}; ${extractTickers('247540.KQ 어때')})`);

  // 8. The day's readings: verified text reaches the chat with its date; held, stale or unverified text does not.
  const verified = { status: 'verified', full: '11/30 종가에는 S&P 500이 0.65% 상승했습니다.', generatedAt: new Date(now - 3600000).toISOString() };
  ok(readings.marketReadingContext({ _serverMarketAnalysis: verified, _aioMarketSentence: { text: '반등이 이어졌습니다.' } }, { now }).includes('S&P 500이 0.65% 상승') , 'the verified market reading is handed over');
  const { freshnessLedgerKey } = await load('src/data/contracts/artifact-freshness.js');
  const ledgerAt = (hoursAgo) => ({ [freshnessLedgerKey('refresh-data.yml')]: { artifacts: { 'data.json': { checkedAt: new Date(now - hoursAgo * 3600000).toISOString(), expectedEveryMinutes: 30, staleAfterMinutes: 720 } } } });
  ok(readings.marketReadingContext({ _serverMarketAnalysis: verified, ...ledgerAt(1) }, { now }).includes('0.65%') && readings.marketReadingContext({ _serverMarketAnalysis: verified, ...ledgerAt(40) }, { now }) === '', 'the freshness ledger decides: a file graded stale withholds the reading');
  ok(readings.marketReadingContext({ _serverMarketAnalysis: { ...verified, status: 'blocked-unverified' } }, { now }) === '' && readings.marketReadingContext({}, { now }) === '', 'an unverified or missing reading is not handed over');
  const text = '매크로는 주식에 우호적이라기보다 할인율 압력을 남깁니다. 10월 근원 PCE 전년비 3.3%가 이를 뒷받침하지만 현재 흐름을 확정하긴 어렵습니다.';
  const readingRoot = { ...toolRoot, _aioScreenReadings: { schemaVersion: 'screen-readings.v1', readings: { macro: { status: 'verified', text, basis: '2026-11-30' }, signal: { status: 'blocked', text: null, basis: '2026-11-30' }, themes: { status: 'verified', text, basis: 'not-a-date' } } } };
  const topic = await call('macro', { topic: 'readings' }, readingRoot);
  ok(topic.ok && topic.text.includes('■ 매크로') && topic.text.includes('3.3%') && !topic.text.includes('■ 시장 상태') && !topic.text.includes('■ 테마') && topic.text.includes('시장 상태') && topic.asOf.startsWith('2026-11-30'), `the readings topic returns verified readings and names the held screens (${topic.text.slice(0, 160)})`);
  ok(!(await call('macro', { topic: 'readings' }, toolRoot)).ok, 'with no verified reading the topic says so');

  // 9. A plain "지금" is not a gold question: the research gate reads gold only as a word of its own.
  const domain = (query) => createResearchDecision({ questionPlan: createQuestionPlan({ query, route: null, now: new Date(now), root: {} }), now: new Date(now) });
  ok(domain('지금 저녁 뭐 먹지').outOfScope === true && domain('금값 지금 얼마지').outOfScope === false && domain('비트코인 지금 얼마지').outOfScope === false, `"지금" alone is outside the investing domain; gold and a coin are inside (${domain('지금 저녁 뭐 먹지').outOfScope}, ${domain('금값 지금 얼마지').outOfScope})`);

  // 10. v60.85 (nine live questions, 2026-12-01): the matrix grows by four axis values — time=now ("지금"), a KOSDAQ stock
  //     by its Korean name, intent=earnings reaction and a theme question naming no market (plus one that names Korea) —
  //     and the asks "가격 얼마야?" and "실적 어땠어?". On top of the readings above: a level asked now needs the latest
  //     quote line, an earnings question about a company needs the report the 재무 공시 screen prints, a theme question
  //     with no market needs both markets US first, and a company asked why it moved on one day needs its own session move.
  const SUBJECTS2 = [...SUBJECTS, ['에코프로비엠', 'company', '247540.KQ'], ['요즘 뜨는 테마', 'sector', null], ['한국 반도체 섹터', 'sector', null]];
  const ASKS2 = [...ASKS, ['가격 얼마야?', null], ['실적 어땠어?', null]];
  const PERIODS2 = [...PERIODS, ['지금 ', 'current']];
  const NEED_NOW = '지금 얼마인가', NEED_EARNINGS = '실적 발표가 어땠고 주가가 어떻게 반응했나', NEED_THEME_MARKET = '어느 시장의 섹터·테마인가', NEED_STOCK_DAY = '그 종목이 그날 얼마나 움직였는가';
  let cells2 = 0;
  const failures2 = [];
  const counted = { now: 0, earnings: 0, themeMarket: 0, stockDay: 0 };
  for (const [word, cls, symbol] of SUBJECTS2) for (const [ask, need] of ASKS2) for (const [phrase, kind] of PERIODS2) {
    cells2 += 1;
    const query = `${phrase}${word} ${ask}`;
    const { frame, tickers, plan } = read(query);
    const asked = frame.needs.map(([a]) => a);
    const why = [];
    if (cls === 'company' && !(frame.companies.includes(symbol) && [...tickers].join() === symbol)) why.push(`company ${symbol} not read (${frame.companies}; ${[...tickers]})`);
    if (cls === 'instrument' && !(frame.instruments.some((item) => item.symbol === symbol) && !frame.companies.length)) why.push(`instrument ${symbol} not read`);
    if (cls === 'sector' && !frame.sector) why.push('sector not read');
    if ((cls === 'sector' || cls === 'market') && (frame.companies.length || frame.carried.length)) why.push('a subject was invented');
    const wantKind = kind === 'none' && ask.includes('지금') ? 'current' : kind;
    if (frame.span.kind !== wantKind) why.push(`period ${frame.span.kind}, want ${wantKind}`);
    if (!frame.needs.length) why.push('no need named');
    if (need && cls !== 'market' && !asked.includes(need)) why.push(`need "${need}" missing (${asked.join(' / ')})`);
    // time=now × a level × a company or instrument
    const nowLevel = frame.span.kind === 'current' && /얼마/.test(ask) && (cls === 'company' || cls === 'instrument');
    if (nowLevel !== asked.includes(NEED_NOW)) why.push(`now-quote need ${asked.includes(NEED_NOW)}, want ${nowLevel}`);
    if (nowLevel) counted.now += 1;
    // intent=earnings × a company (an instrument has no report)
    const earnings = ask.startsWith('실적') && cls === 'company';
    if (earnings && !asked.includes(NEED_EARNINGS)) why.push('earnings need missing');
    if (cls !== 'company' && asked.includes(NEED_EARNINGS)) why.push('earnings need on a non-company');
    if (earnings) counted.earnings += 1;
    // a theme with no market named
    const noMarket = cls === 'sector' && !word.startsWith('한국');
    if (noMarket !== asked.includes(NEED_THEME_MARKET)) why.push(`theme-market need ${asked.includes(NEED_THEME_MARKET)}, want ${noMarket}`);
    if (noMarket) counted.themeMarket += 1;
    // why × a company × one day
    const oneDay = frame.span.kind === 'current' || (frame.span.kind === 'past' && frame.span.from === frame.span.to);
    const stockDay = cls === 'company' && oneDay && (plan.intent?.intents || []).includes('MARKET_CAUSAL');
    if (stockDay !== asked.includes(NEED_STOCK_DAY)) why.push(`stock-day need ${asked.includes(NEED_STOCK_DAY)}, want ${stockDay}`);
    if (stockDay) counted.stockDay += 1;
    if (why.length) failures2.push(`${query} → ${why.join('; ')}`);
  }
  ok(cells2 === 768 && !failures2.length, `v60.85 question matrix ${cells2 - failures2.length}/${cells2} read: ${failures2.slice(0, 6).join(' | ')}`);
  ok(counted.now === 12 && counted.earnings === 30 && counted.themeMarket === 96 && counted.stockDay === 5,`v60.85 each new rule is exercised (${JSON.stringify(counted)})`);
  // Control: the frame before v60.85 named none of these needs; a frame without the structural rules fails the counts.
  const bare = questionFrame({ query: '지금 원달러 몇이야', plan: createQuestionPlan({ query: '지금 원달러 몇이야', route: null, now: new Date(now), root: {} }), tickers: [], now: Date.parse('2026-12-01T03:00:00Z') });
  ok(bare.needs.some(([a]) => a === NEED_NOW) && !questionFrame({ query: '원달러 몇이야', plan: null, tickers: [], now }).needs.some(([a]) => a === NEED_NOW), 'v60.85 the now-quote need follows the period, not the word "몇" alone');
  // A market's day with no instrument named reads the screens' headline indexes.
  const day = read('어제 미국장이랑 오늘 한국장 어땠어?').frame;
  ok(day.needs.some(([a]) => a === '각 시장의 그날이 어땠는가') && !day.companies.length && !day.instruments.length, `v60.85 a market-day question reads the headline indexes (${day.needs.map(([a]) => a).join(' / ')})`);

  // 11. Answer shapes (src/domain/ai/answer-shapes.js): every cell of the matrix above, and the comparison, screening,
  //     schedule and concept questions it does not build, gets exactly one shape; its "답의 구성" block reaches the
  //     reading; and every section of that shape that needs a fact can be filled by a tool its needs name (or by the
  //     prompt's own 흐름 block and stock rows). A shape whose section no named tool fills would ask the model to invent.
  const shapes = await load('src/domain/ai/answer-shapes.js');
  const shapeCount = {};
  const shapeMisses = [];
  const shapeOf = (query) => {
    const { frame } = read(query);
    const tools = [...new Set(frame.needs.flatMap(([, how]) => shapes.toolsNamedIn(how)))];
    const unfilled = shapes.unfilledSections(frame.shape, tools, { companies: frame.companies.length + frame.carried.length });
    if (!shapes.SHAPE_IDS.includes(frame.shape)) shapeMisses.push(`${query} → no shape (${frame.shape})`);
    else if (!frame.text.includes(`답의 구성(${shapes.ANSWER_SHAPES[frame.shape].label}`)) shapeMisses.push(`${query} → composition block missing`);
    if (unfilled.length) shapeMisses.push(`${query} [${frame.shape}] unfilled ${JSON.stringify(unfilled)} by ${tools.join(',') || 'no tool'}`);
    return frame.shape;
  };
  for (const [word] of SUBJECTS2) for (const [ask] of ASKS2) for (const [phrase] of PERIODS2) {
    const shape = shapeOf(`${phrase}${word} ${ask}`);
    shapeCount[shape] = (shapeCount[shape] || 0) + 1;
  }
  const cellsShaped = Object.values(shapeCount).reduce((a, b) => a + b, 0);
  ok(cellsShaped === 768 && !shapeMisses.length, `every matrix cell has one fillable shape (${cellsShaped}/768): ${shapeMisses.slice(0, 5).join(' | ')}`);
  // The shapes the matrix reaches, by count: a reading rule that moves cells between shapes shows here.
  // An index, commodity, coin or volatility gauge is its own flow (instrument); a rate or a currency is macro-fx.
  const wantCount = { 'company-analysis': 90, outlook: 78, 'portfolio-action': 96, technical: 72, 'company-fact': 25, 'now-quote': 12, 'earnings-reaction': 30, 'market-causal': 46, instrument: 115, 'macro-fx': 46, theme: 126, schedule: 5, 'market-day': 27 };
  ok(JSON.stringify(Object.keys(wantCount).sort().map((k) => [k, shapeCount[k]])) === JSON.stringify(Object.keys(wantCount).sort().map((k) => [k, wantCount[k]])), `matrix shape counts ${JSON.stringify(shapeCount)}`);
  // The shapes the matrix does not build, each by a question of its own.
  const direct = [['엔비디아랑 AMD 비교해줘', 'comparison'], ['삼성전자와 SK하이닉스 중 어디가 나아?', 'comparison'], ['PER 20배 이하이면서 ROE 15% 이상인 종목 찾아줘', 'screening'],
    ['다음 주 시장 일정 알려줘', 'schedule'], ['보유 종목 실적 언제야?', 'holdings'], ['PER이 뭐야?', 'education'], ['오늘 시장 어땠어?', 'market-day'], ['엔비디아 지금 얼마야?', 'now-quote'],
    // The live question set's misreadings: a concept by its question words, a universe index in a screen, a news ask, a verdict ask.
    ['RSI가 뭐고 몇 이상이면 과열이라고 봐?', 'education'], ['공포탐욕지수 지금 숫자가 뭘 뜻해?', 'education'], ['RSI 30 이하인 S&P 500 종목 5개만 보여줘.', 'screening'],
    ['단기 정배열이면서 52주 신고가인 종목 있어?', 'screening'], ['한국 종목 중에 3개월 수익률 20% 이상인 거 있어?', 'screening'], ['PER 20배 이하이면서 ROE 15% 이상인 미국 대형주 알려줘.', 'screening'],
    ['시장 관련 뉴스 알려줘', 'market-day'], ['지금 미국 시장 위험한 상태야? 판정이랑 근거를 알려줘.', 'market-day'], ['지금 제일 강한 테마 하나 골라서 그 안의 대표 종목까지 알려줘.', 'theme'], ['엔비 RSI 지금 얼마야?', 'technical'],
    // Where the money goes between groups: the flow block's rotation lines (rotation-read.js), not one theme's stage.
    ['소프트웨어 왜 빠져?', 'rotation'], ['SaaS 다시 하락하는 거야?', 'rotation'], ['요즘 돈이 어디로 가?', 'rotation'], ['사이버보안은 왜 강세야?', 'rotation'],
    // Control: a theme asked for its stage or members stays a theme.
    ['소프트웨어 테마 요즘 어때?', 'theme']];
  for (const [query, want] of direct) { const got = shapeOf(query); ok(got === want, `"${query}" → ${want}, got ${got}`); }
  ok(!shapeMisses.length, `direct shape questions fillable: ${shapeMisses.slice(0, 5).join(' | ')}`);
  ok(shapes.SHAPE_IDS.every((id) => [...Object.keys(shapeCount), ...direct.map(([, s]) => s)].includes(id)), `every registered shape is reached by some question (${shapes.SHAPE_IDS.filter((id) => !shapeCount[id] && !direct.some(([, s]) => s === id)).join(', ')})`);
  // 12. The axes the review found mis-shaped, as cells: a quote asked with another ask, a figure in report words, a
  //     release word with no company, every instrument by its kind, and two companies asked why or by chart.
  const needsOf = (query) => read(query).frame.needs.map(([a]) => a);
  const reviewCells = [];
  const cell = (query, want, check = () => '') => { const got = shapeOf(query); const why = got !== want ? `${got}, want ${want}` : check(query); reviewCells.push(why ? `${query} → ${why}` : ''); };
  for (const name of ['엔비디아', '삼성전자', '에코프로비엠', 'RBRK']) {
    cell(`${name} 매출 얼마야?`, 'company-fact', (q) => (needsOf(q).includes(NEED_EARNINGS) ? '' : 'the report need is gone'));
    cell(`${name} 영업이익 몇 조야?`, 'company-fact');
    cell(`${name} 실적 어땠어?`, 'earnings-reaction');
    cell(`${name} 지금 얼마야, 사도 돼?`, 'portfolio-action', (q) => (needsOf(q).includes(NEED_NOW) ? '' : 'the now need is gone'));
    cell(`${name} 지금 얼마야, 앞으로 전망은?`, 'outlook', (q) => (needsOf(q).includes(NEED_NOW) ? '' : 'the now need is gone'));
    cell(`${name} 지금 얼마야?`, 'now-quote');
  }
  const MARKET_EARNINGS = '시장 전체의 실적이 어땠는가';
  for (const query of ['CPI 발표 언제야?', '다음 주 발표 일정 알려줘', 'FOMC 발표 결과는?', '고용지표 발표 어땠어?', '이번 달 매출 지표 발표는?']) reviewCells.push(needsOf(query).includes(MARKET_EARNINGS) ? `${query} → market earnings need on a release` : '');
  for (const query of ['이번 주 실적 발표 어땠어?', '요즘 어닝 시즌 어때?', '빅테크 가이던스 어땠어?']) reviewCells.push(needsOf(query).includes(MARKET_EARNINGS) ? '' : `${query} → market earnings need missing`);
  let instrumentCells = 0;
  // Every name of every instrument but the one-letter ones (금, 은), which need a word beside them.
  for (const item of MARKET_INSTRUMENTS) for (const name of item.names.filter((word) => word.length >= 2)) {
    instrumentCells += 1;
    const want = item.kind === 'rate' || item.kind === 'fx' ? 'macro-fx' : 'instrument';
    cell(`${name} 요즘 어때?`, want, (q) => { const f = read(q).frame; const line = shapes.readingLine(f.shape, { subjects: f.subjects.map((symbol) => ({ symbol, name: symbol })) }); return line.endsWith(shapes.ANSWER_SHAPES[want].label) ? '' : `reading line ${line}`; });
  }
  for (const pair of ['삼성전자랑 SK하이닉스', '엔비디아랑 AMD']) {
    cell(`${pair} 왜 올랐어?`, 'company-analysis', (q) => (read(q).frame.text.includes('대상이 둘 이상이다') ? '' : 'no per-subject line'));
    cell(`${pair} 차트 지지선은?`, 'technical');
    cell(`${pair} 비교해줘`, 'comparison', (q) => (read(q).frame.text.includes('대상이 둘 이상이다') ? 'a comparison got the per-subject line' : ''));
    cell(`${pair} 중 뭐가 나아?`, 'comparison');
  }
  const reviewFails = reviewCells.filter(Boolean);
  ok(reviewCells.length === 24 + 8 + instrumentCells + 8 && instrumentCells === 64 && !reviewFails.length, `review cells ${reviewCells.length - reviewFails.length}/${reviewCells.length}: ${reviewFails.slice(0, 6).join(' | ')}`);
  ok(!shapeMisses.length, `review cells fillable: ${shapeMisses.slice(0, 5).join(' | ')}`);
  // 13. Round 8: the reader's own holdings or watchlist with no subject named (6 wordings x 4 asks). A judgement asked
  //     ("어때", "팔아야") is 대응 판단; a fact asked ("실적 언제야", "오늘 어땠어") lists the holdings' facts (holdings). Neither
  //     is a market day or a market-earnings question, and neither carries the 개념 need. Consent and an empty list are the
  //     chat gate's (personal-turn.js): no consent asks once in the chat, no holdings says so in the answer.
  const HOLDING_WORDS = ['내가 가진 종목', '내 종목', '보유 종목', '내 포트폴리오', '관심 종목', '포트폴리오'];
  const HOLDING_ASKS = [['어때?', 'portfolio-action'], ['지금 팔아야 해?', 'portfolio-action'], ['실적 언제야?', 'holdings'], ['오늘 어땠어?', 'holdings']];
  const holdingCells = [];
  const holdingCount = {};
  for (const word of HOLDING_WORDS) for (const [ask, want] of HOLDING_ASKS) {
    const query = `${word} ${ask}`;
    const { frame } = read(query, {});
    const got = shapeOf(query);
    holdingCount[got] = (holdingCount[got] || 0) + 1;
    const asks = frame.needs.map(([a]) => a);
    const wrong = got !== want ? `${got}, want ${want}` : !frame.structural.has('holdings') ? 'not read as holdings'
      : asks.some((a) => a === '개념이 무엇인가' || a === '시장 전체의 실적이 어땠는가' || a === '각 시장의 그날이 어땠는가') ? `market or concept need ${asks.join(' / ')}` : '';
    holdingCells.push(wrong ? `${query} → ${wrong}` : '');
  }
  const holdingFails = holdingCells.filter(Boolean);
  ok(holdingCells.length === 24 && !holdingFails.length && holdingCount['portfolio-action'] === 12 && holdingCount.holdings === 12, `holdings cells ${holdingCells.length - holdingFails.length}/${holdingCells.length} ${JSON.stringify(holdingCount)}: ${holdingFails.slice(0, 6).join(' | ')}`);
  // A subject named beside the holdings word is that subject's question, not the portfolio's.
  ok(read('내 종목 엔비디아 어때?').frame.shape !== 'holdings' && !read('내 종목 엔비디아 어때?').frame.structural.has('holdings'), 'a named company beside 내 종목 is that company');
  // "알려줘" on a dated question asks for the dated facts: no 개념 need; an undated concept ask keeps it.
  ok(!needsOf('다음 주 발표 일정 알려줘').includes('개념이 무엇인가') && needsOf('PER 알려줘').includes('개념이 무엇인가'), `a dated request is not a concept question (${needsOf('다음 주 발표 일정 알려줘').join(' / ')})`);
  // Control: without the holdings reading the same questions were market days.
  ok(shapes.answerShapeOf({ intents: ['UNKNOWN'] }) === 'market-day' && shapes.answerShapeOf({ intents: ['UNKNOWN'], structural: new Set(['holdings']) }) === 'holdings', 'holdings control');
  // Controls: the earlier rules reproduce each defect — "now" first, every release word a market earnings word, every
  // instrument a macro question, two companies always a comparison.
  ok(shapes.answerShapeOf({ intents: ['ENTITY_ANALYSIS'], companies: 1, actionRequested: true, structural: new Set(['now']) }) === 'portfolio-action'
    && shapes.answerShapeOf({ intents: ['ENTITY_ANALYSIS'], instruments: 1, instrumentKinds: ['index'] }) === 'instrument'
    && shapes.answerShapeOf({ intents: ['ENTITY_ANALYSIS'], instruments: 1, instrumentKinds: ['fx'] }) === 'macro-fx'
    && shapes.answerShapeOf({ intents: ['MARKET_CAUSAL'], companies: 2 }) === 'company-analysis'
    && shapes.answerShapeOf({ intents: ['ENTITY_FACT'], companies: 1, structural: new Set(['earnings']) }) === 'earnings-reaction', 'the review rules decide, and the figure mark is what keeps a figure a figure');
  // Control: with only the prompt's own blocks (no tool named), a company analysis cannot fill its earnings and schedule sections.
  ok(shapes.unfilledSections('earnings-reaction', [], { companies: 1 }).length > 0 && shapes.unfilledSections('theme', ['news'], {}).length > 0, 'control: a shape without its tools reports unfilled sections');
}
