// The chat answer laid out by its question's shape (src/domain/ai/answer-shapes.js) and the blocks that fill it: the
// 연결 block of a company (src/ai/context/stock-connections.js) and the 흐름 block of the market (market-flow.js), read
// from the committed public-data with the data's own clock; the theme tool's members with their evidence beside the
// return; the app-drawn parts around the answer (src/ui/chat/answer-chrome.js) — 읽기 줄, 화면 연결 through route hashes
// the router reads, three follow-ups, one figure, the glossary marks; a model table without its closing pipe; one
// report-day rule (stock-report-tie.js reportDayFor); and the shape eval's scorer (scripts/lib/ai-chat-shape-eval.mjs).
// The real-data assertions are structural (a line exists when its record does), so a data refresh cannot break them.
export default async function run({ load, fail }) {
  const ok = (cond, msg) => { if (!cond) fail(`chat-answer-shapes: ${msg}`); };
  const { readFileSync } = await import('node:fs');
  const { fileURLToPath } = await import('node:url');
  const data = (name) => JSON.parse(readFileSync(fileURLToPath(new URL(`../../public-data/${name}`, import.meta.url)), 'utf8'));
  const shapes = await load('src/domain/ai/answer-shapes.js');
  const { buildStockConnections, stockConnectionsFor } = await load('src/ai/context/stock-connections.js');
  const { buildMarketFlow, marketFlowFor, marketOpeningFor, FLOW_TITLE } = await load('src/ai/context/market-flow.js');
  const chrome = await load('src/ui/chat/answer-chrome.js');
  const { renderMarkdownLight } = await load('src/ui/chat/answer-markdown.js');
  const { closeTableRows, extractAnswerFallbackResult } = await load('src/ai/response/publication.js');
  const { reportDayFor, latestReportDay } = await load('src/domain/entity/stock-report-tie.js');
  const { parseRouteDeepLink } = await load('src/app/router.js');
  const { readNumber } = await load('src/domain/shared/number.js');
  const { ROUTE_IDS } = await load('src/app/routes.js');
  const { readHistoryRows } = await load('src/domain/market/indices/history-rows.js');
  const { expandScreenerArtifact } = await load('src/data/screener-extended.js');
  const { CONSENSUS_KEY } = await load('src/data/consensus-estimates.js');
  const reg = await load('src/data/artifact-registry.js');
  const registry = await load('src/ai/tools/registry.js');
  const { withToolReference } = await load('src/ai/tools/loop.js');
  const { questionFrame } = await load('src/ai/prompt/question-frame.js');
  const { createQuestionPlan } = await load('src/ai/orchestrator/question-planner.js');
  const evalLib = await load('scripts/lib/ai-chat-shape-eval.mjs');
  const { shortDate } = await load('src/domain/content/date-labels.js');

  // ---- the page root from the committed data, at the data's own clock --------------------------------------------
  const calendar = data('earnings-calendar.json');
  const nowMs = Date.parse(calendar.generatedAt);
  const rows = Object.entries(expandScreenerArtifact(data('screener.json')).data || {}).map(([sym, row]) => ({ ...row, sym, _valuationPrice: row._valuationPrice ?? row.price }));
  const bySym = new Map(rows.map((row) => [row.sym, row]));
  const THEME_MAP = [{ id: 'semiconductor', nameKr: '반도체', subThemes: [{ name: '칩', tickers: ['NVDA', 'AMD', 'AVGO', 'MU', 'TSM', 'QCOM', 'INTC'] }] },
    { id: 'software', nameKr: '소프트웨어/클라우드', subThemes: [{ name: '클라우드', tickers: ['RBRK', 'MSFT', 'CRM', 'ORCL', 'NOW', 'SNOW'] }] }];
  const root = { _aioHistory: readHistoryRows(data('history.json')), _aioMacroHistory: data('macro-history.json'), DATA_SNAPSHOT: {}, THEME_MAP,
    _aioGetCanonicalScreenerRows: () => rows, _aioNormalizeTickerInput: (raw) => String(raw || '').trim().toUpperCase(), _aioIsKnownTicker: (symbol) => bySym.has(symbol), SCREENER_DB: rows.map((row) => ({ sym: row.sym, name: row.name })), [CONSENSUS_KEY]: data('consensus-estimates.json'),
    [reg.EARNINGS_CALENDAR.key]: calendar, [reg.EVENT_BRIEFS.key]: data('event-briefs.json'), [reg.MARKET_DAY.key]: data('market-day.json'),
    [reg.SCENARIO_OUTCOMES.key]: data('scenario-outcomes.json'), [reg.SCENARIO_STATE.key]: data('scenario-state.json'), [reg.STRESS_OUTCOMES.key]: data('stress-outcomes.json'), [reg.INDEX_LONGRUN.key]: data('index-longrun.json') };
  root.__aioSharedArtifacts = Object.fromEntries([reg.EARNINGS_CALENDAR, reg.EVENT_BRIEFS, reg.MARKET_DAY, reg.SCENARIO_OUTCOMES, reg.STRESS_OUTCOMES, reg.SCENARIO_STATE, reg.INDEX_LONGRUN].map((a) => [a.key, { loadedAt: nowMs, failedAt: 0, inFlight: null }]));
  const NO_SOURCE = /Yahoo|Finnhub|FRED|EDGAR|야후|price_history|money_flow/i;

  // ---- 1. the 연결 block, pure ------------------------------------------------------------------------------------
  const pure = buildStockConnections({ symbol: 'abc', name: '에이비씨', row: { factorSessionDate: '2026-11-30', ret1d: -4.2 }, tie: { text: '테마 중앙값 +0.4%보다 약했다' },
    report: { text: '11/20 실적 매출 상회', day: '2026-11-20' }, schedule: { text: '다음 실적 2/20' }, themes: [{ label: '반도체', market: 'US', stage: 'inline', sessions: 8, from: 'lagging', atLeast: false, basis: '2026-11-30' }, { label: '2차전지', market: 'KR', stage: null }],
    story: { state: 'stale', researchedAt: '2026-08-01', newReport: '2026-11-20' } });
  ok(pure.text.startsWith('【연결 — ABC 에이비씨') && pure.session === '2026-11-30', `pure block title and session (${pure.text.split('\n')[0]})`);
  ok(pure.lines[0].startsWith('직전 거래일(11/30 종가) ABC 하루 -4.2%. 테마 중앙값'), `move line (${pure.lines[0]})`);
  ok(pure.lines[1].includes('헤드라인은 앱이 모은 뉴스에 없다'), 'a missing headline is said, so the cause is a candidate from the same-day moves');
  ok(/속한 테마: 반도체\(미국, 단계 '[^']+' 8거래일째, 그 전 '[^']+', 11\/30 종가\) · 2차전지\(한국, 단계 판정 보류\)/.test(pure.text), `theme stage run (${pure.lines.find((l) => l.startsWith('속한'))})`);
  ok(pure.lines.some((line) => line.includes('8/1 조사') && line.includes('11/20 새 실적 발표 이전')), 'a story older than the newest report is flagged');
  ok(buildStockConnections({ symbol: 'X' }).text === '', 'nothing read → no block');

  // ---- 2. the 연결 block from the committed data: RBRK, NVDA, a KOSDAQ and a KOSPI stock --------------------------
  const connections = {};
  for (const symbol of ['RBRK', 'NVDA', '247540.KQ', '005930.KS']) {
    const block = await stockConnectionsFor(root, symbol, { now: nowMs });
    connections[symbol] = block;
    const row = bySym.get(symbol);
    const session = String(row?.factorSessionDate || '').slice(0, 10);
    if (row && session && readNumber(row.ret1d) !== null) ok(block.text.includes(`직전 거래일(${shortDate(session)} 종가) ${symbol} 하루`), `${symbol}: the move line carries the row's session ${session} (${block.text.split('\n')[1] || 'no block'})`);
    ok(!NO_SOURCE.test(block.text || ''), `${symbol}: no provider or tool name in the block`);
    if (latestReportDay(root[reg.EVENT_BRIEFS.key], symbol, { nowMs })) ok(/최근 실적: /.test(block.text), `${symbol}: a recent report brief becomes the report line`);
  }
  ok(Object.values(connections).filter((block) => block.text).length >= 2, `at least two of the four fixtures have a block (${Object.entries(connections).map(([s, b]) => `${s}:${b.text ? 'yes' : 'no'}`).join(' ')})`);
  // The trend tool leads with the block, and the tool text reaches the reference the figure filter reads.
  const trend = await registry.runTool('trend', JSON.stringify({ symbol: 'NVDA' }), { root, now: nowMs });
  if (connections.NVDA.text) {
    ok(trend.ok && trend.text.startsWith('[주가 추이] NVDA') && trend.text.includes('\n【연결 — NVDA'), `the trend tool carries the 연결 block after its trend line (${String(trend.text).slice(0, 40)})`);
    ok(withToolReference([trend], 'REF').includes(connections.NVDA.lines[0]), 'the block reaches the reference text');
  }

  // ---- 3. the 흐름 block ------------------------------------------------------------------------------------------
  const flow = marketFlowFor(root, { now: nowMs });
  if (flow.available) {
    ok(flow.text.startsWith(FLOW_TITLE) && flow.groups.what.length > 0, `the flow block opens with its title and what happened (${flow.text.length} chars)`);
    // A group title starts its own line; the same words inside a fact line ("반등 단계 3/6") are not a title.
    const order = ['무슨 일이 있었나', '자금 쏠림', '원인 사슬', '확인과 엇갈림', '반등 단계', '한국 연결', '아직 확인되지 않은 것'].map((head) => `\n${flow.text}`.indexOf(`\n${head}`)).filter((at) => at >= 0);
    ok(order.every((at, i) => !i || at > order[i - 1]), 'the groups keep answer order');
    ok(!NO_SOURCE.test(flow.text), 'no provider or tool name in the flow block');
  } else ok(flow.text === '', 'no opening → no flow block');
  // The groups come from the kind the owner writes with each fact, never from its wording: every kind market-story.js
  // writes (each fact('kind', …) in openingFacts) and the pending-session line are FLOW_GROUPS ids, so no line can fall
  // into a default bucket when a sentence is reworded.
  const { OPENING_FACT_KINDS, openingFacts } = await load('src/domain/market/story/market-story.js');
  const { openingContextFacts } = await load('src/ai/context/opening-context.js');
  const { FLOW_GROUPS } = await load('src/ai/context/market-flow.js');
  const groupIds = FLOW_GROUPS.map(([id]) => id);
  const storySource = readFileSync(fileURLToPath(new URL('../../src/domain/market/story/market-story.js', import.meta.url)), 'utf8');
  const written = [...storySource.slice(storySource.indexOf('export function openingFacts(')).split('\nexport function openingFactLines(')[0].matchAll(/fact\('([a-z]+)'/g)].map((m) => m[1]);
  ok(written.length >= 20 &&written.every((kind) => groupIds.includes(kind)) && OPENING_FACT_KINDS.every((kind) => groupIds.includes(kind)), `every kind the owner writes is a flow group (${written.length} facts: ${[...new Set(written)].join(', ')})`);
  const realOpening = marketOpeningFor(root);
  const typed = openingFacts(realOpening);
  ok(typed.every((item) => groupIds.includes(item.kind) && item.text), `every fact of the committed opening has a group kind (${typed.length})`);
  const pending = openingContextFacts({ ...realOpening, pendingSession: '2026-12-02' });
  ok(!realOpening?.available || (pending[0].kind === 'open' && pending[0].text.startsWith('최근 세션 12/2의 주도 지수')), 'the pending-session line is written as open');
  if (realOpening?.available) {
    const grouped = buildMarketFlow({ opening: realOpening });
    // (The cross rows whose rebound is unconfirmed join 'open' from the opening itself, beside the typed facts.)
    ok(typed.every((item) => grouped.groups[item.kind].includes(item.text) && groupIds.filter((id) => id !== item.kind).every((id) => !grouped.groups[id].includes(item.text))), 'the flow block groups the opening exactly by the owner\'s kinds');
    // Control: a reworded line keeps its group (grouping by wording would have moved it).
    const reworded = { ...realOpening, korea: realOpening.korea ? { ...realOpening.korea, text: `오늘 ${realOpening.korea.text}` } : null };
    if (realOpening.korea?.text) ok(buildMarketFlow({ opening: reworded }).groups.what.some((line) => line.startsWith('한국: 오늘 ')), 'a reworded line stays in its group');
  }
  const credit = buildMarketFlow({ opening: marketOpeningFor(root), story: { available: true, sessions: 5, asOf: '2026-11-28', lead: '주도주가 이끌었다', checks: [{ id: 'credit', label: '하이일드 스프레드', value: '하이일드 이야기 구간(11/20 → 11/27) 3.76 → 3.68% (-8bp)', read: '20거래일 기준 확대 지속' }, { id: 'dollar', label: '달러', value: '+0.4%', read: '강세' }] } });
  if (credit.available) {
    const at0 = credit.groups.confirm.findIndex((line) => line.startsWith('하이일드 스프레드: '));
    ok(at0 >= 0 && credit.groups.confirm[at0] === '하이일드 스프레드: 하이일드 이야기 구간(11/20 → 11/27) 3.76 → 3.68% (-8bp)' && credit.groups.confirm[at0 + 1].startsWith('하이일드 스프레드 판정(문장 안에 적힌 관측 구간 기준, 위 이야기 구간과 다른 기간)'), `credit: two windows on two lines (${credit.groups.confirm.slice(at0, at0 + 2).join(' / ')})`);
    ok(credit.groups.confirm[at0 + 2] === '달러(최근 5거래일, 11/28까지): +0.4% — 강세', 'other rows keep one line with their window');
  }

  // ---- 4. the theme tool: members by evidence beside the return ---------------------------------------------------
  const theme = await registry.runTool('money_flow', JSON.stringify({ market: 'US', level: 'theme', theme: '반도체' }), { root, now: nowMs });
  if (theme.ok) {
    const members = theme.text.split('\n').filter((line) => /^\s*(?:\d+\.\s*)?(NVDA|AMD|AVGO|MU|TSM|QCOM|INTC)\b/.test(line));
    ok(members.length >= 3 && members.every((line) => /추정치 4주 (상향|하향|변화 없음)|실적 (매출|EPS)|공시 재무 없음|추정치·실적 자료 없음/.test(line)), `every member carries evidence beside its return (${members.length}: ${members.slice(0, 2).join(' | ')})`);
  }

  // ---- 5. the chrome --------------------------------------------------------------------------------------------
  const read = (query) => { const plan = createQuestionPlan({ query, route: null, now: new Date(nowMs), root: {} }); return questionFrame({ query, plan, tickers: /RBRK/.test(query) ? ['RBRK'] : [], now: nowMs }); };
  const frame = read('RBRK 요즘 어때?');
  const model = chrome.answerChromeModel(root, { frame, query: 'RBRK 요즘 어때?', label: (s) => (s === 'RBRK' ? 'Rubrik' : s) });
  ok(model.shape === 'company-analysis' && model.reading === 'Rubrik(RBRK) · 종목 분석', `읽기 줄 (${model.reading})`);
  ok(model.followUps.length === 3 && model.followUps.every((text) => !text.includes('{name}')) && model.followUps[0].startsWith('Rubrik '), `three follow-ups with the name (${model.followUps.join(' / ')})`);
  ok(JSON.stringify(model.links.map((l) => l.hash)) === JSON.stringify(['#ticker?sym=RBRK', '#fundamental?sym=RBRK', '#charts?sym=RBRK']), `company links (${model.links.map((l) => l.hash)})`);
  // Every target of every shape is a hash the router opens, at most four per answer.
  const subjects = [{ symbol: 'NVDA', name: '엔비디아', company: true }, { symbol: '005930.KS', name: '삼성전자', company: true }, { symbol: '^KS11', name: '코스피', company: false, instrument: { kind: 'index' } }, { symbol: 'KRW=X', name: '원달러', company: false, instrument: { kind: 'fx' } }];
  let hashes = 0;
  for (const id of shapes.SHAPE_IDS) for (const input of [{ subjects }, { subjects: subjects.slice(0, 1) }, { theme: { id: 'semiconductor', label: '반도체', market: 'US' } }, { theme: { id: 'battery', label: '2차전지', market: 'KR' } }, { marketWide: true }, {}]) {
    const links = shapes.screenLinks(id, input);
    ok(links.length <= shapes.SCREEN_LINK_LIMIT, `${id}: at most ${shapes.SCREEN_LINK_LIMIT} links`);
    for (const link of links) { hashes += 1; const parsed = parseRouteDeepLink(link.hash); ok(parsed && ROUTE_IDS.includes(parsed.routeId), `${id}: ${link.hash} is a route`); }
    ok(shapes.followUpQuestions(id, { name: '' }).length === 3 && shapes.followUpQuestions(id, { name: '' }).every((t) => !t.includes('{name}')), `${id}: follow-ups without a name read`);
    ok(shapes.compositionBlock(id).startsWith(`답의 구성(${shapes.ANSWER_SHAPES[id].label}`), `${id}: composition block`);
  }
  ok(hashes >= 100, `route targets checked: ${hashes}`);
  ok(parseRouteDeepLink('#themes?theme=semiconductor')?.themeId === 'semiconductor' && parseRouteDeepLink('#charts?sym=NVDA')?.chartSymbol === 'NVDA', 'theme and chart deep links carry their subject');
  const picks = [{ kind: 'price' }, { kind: 'themes' }, { kind: 'fundamentals' }];
  ok(shapes.shapeVisuals(picks, 'company-analysis').length === 1 && shapes.shapeVisuals(picks, 'market-day').length === 0 && shapes.shapeVisuals(picks, 'theme')[0].kind === 'themes', 'one figure, and only one the shape allows');
  ok(chrome.quoteMomentOf('NVDA 지금 시세(종목 화면과 같은 값): 시간외 182.40달러 +1.3%(12/2 10:31 KST 관측, 직전 정규장 종가 180.10달러 대비)') === '12/2 10:31' && chrome.quoteMomentOf('종가 180.1') === '', 'the quote moment is read from the tool text');
  ok(chrome.followUpChipsHtml(['A<b>'], (s) => s.replace(/</g, '&lt;')).includes('data-action="aiChipClick"') && chrome.followUpChipsHtml(['A<b>'], (s) => s.replace(/</g, '&lt;')).includes('A&lt;b>'), 'follow-up chips use the row\'s action and escape');
  const merged = chrome.mergeFollowUps(['엔비디아가 50일선 182달러 아래로 내려가면?', '', '줄\n바꿈', 'x'.repeat(90), '엔비디아가 50일선 182달러 아래로 내려가면'], model.followUps);
  ok(merged.length === 3 && merged[0] === '엔비디아가 50일선 182달러 아래로 내려가면?' && merged[1] === model.followUps[0] && merged[2] === model.followUps[1], `the model's own follow-up leads, invalid ones drop, the shape fills (${merged.join(' / ')})`);
  ok(JSON.stringify(chrome.mergeFollowUps(null, model.followUps)) === JSON.stringify(model.followUps), 'no model follow-ups → the shape\'s three');
  ok(chrome.questionTheme(root, '반도체 요즘 어때?')?.id === 'semiconductor' && chrome.questionTheme(root, '날씨 어때') === null, 'a sector question names its theme');

  // ---- 6. the glossary marks: first use only, never inside a table cell ------------------------------------------
  const doc = fakeDocument();
  const bubble = doc.el('div', [doc.text('하이일드 스프레드가 넓어졌고 하이일드 스프레드는 '), doc.el('td', [doc.text('달러 지수')]), doc.text(' 달러 지수도 올랐다.')]);
  const marked = chrome.markAnswerTerms(bubble, null, doc);
  const marks = doc.all(bubble).filter((node) => node.className === 'aio-term');
  ok(marked === 2 && marks.length === 2 && marks[0].textContent === '하이일드 스프레드' && marks[0].dataset.glossaryTerm.startsWith('하이일드 스프레드') && marks[1].textContent === '달러 지수' && marks[1].parent.tag !== 'td', `two first-use marks outside cells (${marked}: ${marks.map((m) => `${m.textContent}<${m.parent.tag}`).join(', ')})`);
  ok(marks[0].attrs.role === 'button' && marks[0].tabIndex === 0, 'a mark is a focusable button like the screens\'');

  // ---- 7. a model table without its closing pipe ------------------------------------------------------------------
  const openTable = '| 항목 | NVDA | AMD\n|---|---|---\n| PER | 31배 | 35배\n이어지는 문장.';
  const html = renderMarkdownLight(openTable);
  ok(/<table/.test(html) && (html.match(/<td>/g) || []).length === 3 && html.includes('<th>AMD</th>'), `rendered as a table (${html.slice(0, 120)})`);
  ok(closeTableRows(openTable).split('\n').slice(0, 3).every((line) => line.trim().endsWith('|')) && closeTableRows(openTable).endsWith('이어지는 문장.'), 'publication closes the rows only');
  const published = extractAnswerFallbackResult(openTable, false, {}).text;
  ok(published.includes('| PER | 31배 | 35배 |'), `the published text keeps the row (${published})`);
  // Control: the publication row test before the fix did not read the open row as a row.
  ok(!/^\s*\|.*\|\s*$/.test('| PER | 31배 | 35배'), 'control: an open row fails the closed-row test');

  // ---- 8. one report-day rule --------------------------------------------------------------------------------------
  const brief = { kind: 'earnings', symbol: 'TSM', eventDate: '2026-11-13', publishedAt: '2026-11-13T11:02:30.000Z' };
  const briefs = { schemaVersion: data('event-briefs.json').schemaVersion, briefs: [brief] };
  const at = Date.parse('2026-11-20T00:00:00Z');
  ok(latestReportDay(briefs, 'TSM', { nowMs: at }) === '2026-11-13', 'fixture: the brief is the 11/13 filing');
  ok(reportDayFor(briefs, { trailing: { lastReportedAt: '10/15/2026' } }, 'TSM', { nowMs: at }) === '2026-10-15', 'a later filing on the quarter the row absorbed is that quarter\'s report day');
  ok(reportDayFor(briefs, { trailing: { lastReportedAt: '07/16/2026' } }, 'TSM', { nowMs: at }) === '2026-11-13' && reportDayFor(briefs, null, 'TSM', { nowMs: at }) === '2026-11-13', 'a new quarter, or no row, keeps the brief day');

  // One day rule for a story's freshness: the 종목 screen's default and the chat's tools give the same day at every hour.
  const { storyToday } = await load('src/domain/entity/company-story.js');
  ok(['2026-12-01T15:30:00Z', '2026-12-01T23:59:00Z', '2026-12-02T00:30:00Z'].every((iso) => storyToday(Date.parse(iso)) === iso.slice(0, 10)), 'storyToday is the UTC date of its clock');
  const toolSource = ['src/ai/context/stock-connections.js', 'src/ai/tools/stock-tools.js'].map((file) => readFileSync(fileURLToPath(new URL(`../../${file}`, import.meta.url)), 'utf8'));
  ok(toolSource.every((text) => /storyFreshness\([^;]*\btoday\b/.test(text) && /const today = storyToday\(now\)/.test(text)), 'the chat passes storyToday to storyFreshness');

  // ---- 9. the shape eval's scorer ----------------------------------------------------------------------------------
  for (const [id, pair] of Object.entries(evalLib.SYNTHETIC)) {
    const good = evalLib.scoreShapeAnswer(pair.good, id, { shapes });
    const bad = evalLib.scoreShapeAnswer(pair.bad, id, { shapes });
    ok(evalLib.passed(good) === good.length, `${id}: the good answer passes (${good.filter((c) => !c.ok).map((c) => `${c.check}: ${c.detail}`).join('; ')})`);
    ok(evalLib.passed(bad) < bad.length - 2, `${id}: the bad answer fails at least three checks (${bad.length - evalLib.passed(bad)})`);
  }
  const fired = (answer, shape, check) => evalLib.scoreShapeAnswer(answer, shape, { shapes }).find((c) => c.check === check)?.ok === false;
  ok(fired('지금 당장 사세요.', 'now-quote', 'no hard order') && fired('가격은 1/2 기준 10달러 🚀', 'now-quote', 'no emoji') && fired('Yahoo 기준 10달러, 12/1 종가.', 'now-quote', 'no tool or provider names'), 'order, emoji and provider rules fire');
  ok(fired(`${'가'.repeat(700)}. 원인은 금리 때문이다.`, 'market-causal', 'depth cause as candidate') && !fired(`${'가'.repeat(700)}. 원인 후보는 금리 때문으로 보인다.`, 'market-causal', 'depth cause as candidate'), 'a cause said as fact fails, as a candidate passes');
  ok(fired('| a | b |\n|---|---|\n| 1 | 2 | 3 |', 'company-fact', 'table well formed'), 'a ragged table fails');
  ok(evalLib.SHAPE_QUESTIONS.length >= 40 && shapes.SHAPE_IDS.every((id) => evalLib.SHAPE_QUESTIONS.some((q) => q.shape === id)), `the eval set covers every shape (${evalLib.SHAPE_QUESTIONS.length})`);
  const shapeOf = (q) => questionFrame({ query: q, plan: createQuestionPlan({ query: q, route: null, now: new Date(nowMs), root: {} }), tickers: [], now: nowMs }).shape;
  const routedNoTicker = evalLib.SHAPE_QUESTIONS.filter((q) => !/[A-Z]{2,}|엔비디아|삼성|테슬라|애플|에코프로|TSMC|AMD|마이크로|SK/.test(q.question));
  const missRouted = routedNoTicker.filter((q) => shapeOf(q.question) !== q.shape);
  ok(!missRouted.length, `routing of the subject-free eval questions: ${missRouted.map((q) => `${q.id}→${shapeOf(q.question)}`).join(', ')}`);
  ok(evalLib.readAnswers({ items: [{ id: 'x', question: 'q', record: { turns: [{ answer: 'A' }] } }] })[0].answer === 'A' && evalLib.readAnswers({ y: 'B' })[0].id === 'y', 'recorded answers are read in both forms');
}

// A DOM just large enough for markAnswerTerms: elements with children, text nodes that split, a tree walker over text.
function fakeDocument() {
  class Text { constructor(value) { this.nodeValue = value; this.parent = null; } get parentElement() { return this.parent; }
    splitText(at) { const rest = new Text(this.nodeValue.slice(at)); this.nodeValue = this.nodeValue.slice(0, at); const list = this.parent.children; list.splice(list.indexOf(this) + 1, 0, rest); rest.parent = this.parent; return rest; }
    replaceWith(node) { const list = this.parent.children; list[list.indexOf(this)] = node; node.parent = this.parent; } }
  class El { constructor(tag) { this.tag = tag; this.children = []; this.parent = null; this.className = ''; this.dataset = {}; this.attrs = {}; this.tabIndex = -1; }
    setAttribute(k, v) { this.attrs[k] = v; } set textContent(v) { this.children = [new Text(v)]; this.children[0].parent = this; } get textContent() { return this.children.map((c) => (c instanceof Text ? c.nodeValue : c.textContent)).join(''); }
    closest(selector) { const parts = selector.split(',').map((s) => s.trim()); for (let node = this; node; node = node.parent) if (parts.some((p) => (p.startsWith('.') ? node.className === p.slice(1) : node.tag === p))) return node; return null; } }
  const doc = {
    text: (v) => new Text(v),
    el: (tag, kids = []) => { const el = new El(tag); for (const kid of kids) { kid.parent = el; el.children.push(kid); } return el; },
    createElement: (tag) => new El(tag),
    all: (node) => [node, ...(node.children || []).flatMap((c) => (c instanceof El ? doc.all(c) : []))].filter((n) => n instanceof El),
    createTreeWalker: (rootNode) => { const texts = []; const walk = (n) => { for (const c of n.children) { if (c instanceof Text) texts.push(c); else walk(c); } }; walk(rootNode); let i = 0; return { nextNode: () => texts[i++] || null }; }
  };
  return doc;
}
