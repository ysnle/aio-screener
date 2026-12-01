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
}
