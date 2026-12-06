// Execute source-first selection, recency boundaries and the actual
// Messages adapter. No network, provider key or paid API is used.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { selectNativeSearch, attachNativeSearch, hasInternalCurrentEvidence, searchMustRun, nativeSearchOptions, WEB_SEARCH_TOOL } from '../src/ai/research/native-search.js';
import { prepareAiBudget, WEB_SEARCH_TOOL_TYPE, WEB_SEARCH_MAX_CALLS } from '../worker/ai-budget.mjs';
import * as messagesPayload from '../src/domain/ai/messages-payload.js';
import { evaluateResearchEvidenceFloor } from '../src/ai/research/evidence.js';
import { buildQuestionDomainContext } from '../src/ai/context/market-content.js';
const now = Date.parse('2026-10-11T06:00:00Z');
const health = { ai: { paidWebSearchEnabled: true, maxTokens: 4000 } };
const plan = { queryId: 'test-query', query: 'NVDA 현재 주가', intent: { primary: 'ENTITY_FACT' },
  researchDecision: { requirement: 'OPTIONAL', currentSensitive: true, decidedAt: new Date(now).toISOString() },
  researchPlan: { eventWindow: { asOf: '2026-10-11', lookbackDays: 1 }, stopConditions: { minimumIndependentSources: 1, minimumPrimarySources: 1 } } };
// Coverage is a usable price basis — here the Friday 2026-10-09 close read on Sunday (no second source needed).
const row = { symbol: 'NVDA', source: 'fixture', observedAt: '2026-10-09T20:00:00Z', decisionUse: true, truthStatus: 'warn', truthIssues: ['single_source_no_crosscheck'], basis: 'close', basisStatus: 'usable', hasLivePrice: true };
const internal = hasInternalCurrentEvidence({ freshness: { status: 'ok', after: { quoteRows: [row] } }, tickers: ['NVDA'], questionPlan: plan, now });
assert.equal(internal, true, 'P1608 v60.41 a usable close basis answers a price question without a second source');
assert.equal(hasInternalCurrentEvidence({ freshness: { status: 'ok', after: { quoteRows: [{ ...row, basis: 'intraday', basisStatus: 'refresh_required' }] } }, tickers: ['NVDA'], questionPlan: plan, now }), false, 'v60.41 an intraday quote that needs a refresh is not coverage');
const select = overrides => selectNativeSearch({ decision: plan.researchDecision, questionPlan: plan, health, ...overrides });
// v60.02 (plan 049, owner 2026-11-13 "웹 검색도 적절히 효율적으로 알아서 사용할 수 있도록"): search is offered in every
// mode except quick and the model decides; internal coverage now decides only whether the search is forced.
assert.equal(select({ internalEvidenceReady: internal }), true, 'v60.02 a covered current question is still offered search (the model decides)');
assert.equal(searchMustRun(plan.researchDecision, { internalEvidenceReady: internal }), false, 'v60.02 a current question the injected data covers is not forced to search');
assert.equal(searchMustRun(plan.researchDecision, { internalEvidenceReady: false }), true, 'v60.02 a current question the injected data does not cover is forced to search');
assert.equal(searchMustRun(plan.researchDecision, { internalEvidenceReady: false, tools: true }), false, 'v60.42 with the data tools an uncovered current question is not forced to search');
assert.equal(searchMustRun({ ...plan.researchDecision, requestedByUser: true }, { internalEvidenceReady: true, tools: true }), true, 'v60.42 a search the reader asked for is forced with the data tools too');
assert.equal(select({ decision: { requirement: 'NOT_NEEDED', currentSensitive: false }, mode: 'explain' }), true, 'v60.02 a concept question is offered search');
assert.equal(select({ decision: { requirement: 'NOT_NEEDED', currentSensitive: false }, mode: 'quick' }), false, 'v60.02 a quick question is not offered search');
assert.equal(select({ decision: { requirement: 'OPTIONAL', requestedByUser: true }, mode: 'quick' }), true, 'v60.02 a quick question still gets search when the reader asked for it');
for (const overrides of [{ optedOut: true }, { preparation: { cancelled: true } }, { preparation: { externalEvidenceReady: true } }, { health: { ai: { paidWebSearchEnabled: false } } }, { health: { ai: { paidWebSearchEnabled: true, webSearchAvailable: false } } }, { health: undefined }, { decision: { requirement: 'FORBIDDEN' } }])
  assert.equal(select(overrides), false, 'v60.02 opt-out/cancel/external evidence/disabled or budget-low Worker/unknown health/forbidden avoids paid search');
{
  const options = (decision, internalEvidenceReady = false) => nativeSearchOptions({ decision, internalEvidenceReady });
  assert.deepEqual(options({ requirement: 'NOT_NEEDED', currentSensitive: false }), { mustSearch: false }, 'v60.02 a concept question: search offered, auto');
  assert.deepEqual(options({ requirement: 'OPTIONAL', currentSensitive: false, requestedByUser: true }), { mustSearch: true }, 'v60.02 "검색해서 알려줘" forces the search');
  assert.deepEqual(options({ requirement: 'REQUIRED', currentSensitive: true, causalSensitive: true }), { mustSearch: true }, 'v60.02 an uncovered current question: forced');
  assert.deepEqual(options({ requirement: 'REQUIRED', currentSensitive: false, causalSensitive: true }), { mustSearch: false }, 'v60.02 a causal question that is not current: auto');
  const deepHealth = { ai: { paidWebSearchEnabled: true, maxTokens: 16384 } };
  const body = { model: 'claude-haiku-5-5', system: 'S', messages: [{ role: 'user', content: 'q' }], max_tokens: 4000, thinking: { type: 'adaptive' }, output_config: { effort: 'medium' }, stream: true };
  const attached = attachNativeSearch(body, { enabled: true, health: deepHealth });
  assert.deepEqual(attached.tools, [{ type: WEB_SEARCH_TOOL_TYPE, name: 'web_search', max_uses: WEB_SEARCH_MAX_CALLS }], 'the hosted search is the Messages web search tool with the Worker\'s two-search cap');
  assert.equal(WEB_SEARCH_TOOL.type, WEB_SEARCH_TOOL_TYPE, 'the browser and the Worker name one search tool type');
  assert.equal(attached.output_config.effort, 'medium', 'a medium-effort analysis keeps medium on a Worker that admits it');
  assert.equal(attachNativeSearch({ ...body, output_config: { effort: 'low' }, thinking: { type: 'disabled' } }, { enabled: true, health: deepHealth }).thinking.type, 'adaptive', 'a searched request thinks (effort none becomes adaptive at low effort)');
  assert.equal(attachNativeSearch(body, { enabled: true, health: { ai: { paidWebSearchEnabled: true, maxTokens: 8192 } } }).output_config.effort, 'low', 'an older Worker gets low effort with search');
  assert.deepEqual(attached.tool_choice, { type: 'auto' }, 'v60.02 a caller that does not force the search lets the model choose');
  assert.deepEqual(attachNativeSearch(body, { enabled: true, health: deepHealth, mustSearch: true }).tool_choice, { type: 'tool', name: 'web_search' }, 'v60.02 a forced search names the search tool');
  assert(attached.system.startsWith('S\n') && /학습 이후 바뀌었을 수 있는 사실/.test(attached.system), 'the search lines join the system prompt and say which facts to search for');
  assert.deepEqual(attachNativeSearch(body, { enabled: true, health: deepHealth, allowedDomains: ['SEC.gov', 'https://bad.example/x', 'investor.nvidia.com'] }).tools[0].allowed_domains, ['sec.gov', 'investor.nvidia.com'], 'a domain filter keeps bare domains only');
  assert.equal(attachNativeSearch(body, { enabled: true, health: { ai: { paidWebSearchEnabled: false } } }), body, 'v60.02 search disabled in health attaches nothing');
  for (const searched of [attached, attachNativeSearch(body, { enabled: true, health: deepHealth, mustSearch: true, allowedDomains: ['sec.gov'] })])
    assert(prepareAiBudget(searched, { AI_WEB_SEARCH_ENABLED: 'true' }).searchReserveMicroUsd > 0, 'the Worker admits the searched body');
}
assert.equal(hasInternalCurrentEvidence({ freshness: { status: 'ok', after: { quoteRows: [row] } }, tickers: ['AMD'], questionPlan: plan, now }), false, 'P1608 another ticker is not coverage');
assert.equal(hasInternalCurrentEvidence({ freshness: { status: 'ok', after: { quoteRows: [row] } }, tickers: ['NVDA'], questionPlan: { ...plan, query: 'NVDA 현재 사업 구조' }, now }), false, 'P1608 a quote is not business evidence');
assert.equal(hasInternalCurrentEvidence({ freshness: { status: 'ok', after: { quoteRows: [{ ...row, observedAt: '2017-01-01' }] } }, tickers: ['NVDA'], questionPlan: plan, now }), false, 'P1608 stale timestamp cannot avoid research');
const cite = { url: 'https://www.sec.gov/Archives/test', title: 'Filing', requestId: 'test-query' };
const requiredPlan = { ...plan, researchDecision: { ...plan.researchDecision, requirement: 'REQUIRED' } };
const floor = citation => evaluateResearchEvidenceFloor({ questionPlan: requiredPlan, nativeCitations: [citation] });
const undated = floor(cite);
assert.equal(undated.ready, true, 'P1608 datedness does not erase reference citations');
assert.equal(undated.currentClaimsAllowed, false, 'P1608 undated URL never certifies current claims');
assert.equal(undated.freshnessStatus, 'UNDATED', 'P1608 missing publication time stays explicit');
assert.equal(undated.evidenceDocuments[0].requestId, 'test-query', 'P1608 normalized native evidence preserves request binding');
assert.equal(undated.evidenceDocuments[0].sourceType, 'anthropic-native-web-search', 'P1608 actual provider identity is preserved');
assert.equal(floor({ ...cite, publishedAt: '2017-01-01', fetchedAt: new Date(now).toISOString() }).freshnessStatus, 'STALE', 'P1608 collection time cannot replace publication time');
assert.equal(floor({ ...cite, publishedAt: '2026-10-11T05:00:00Z' }).currentClaimsAllowed, true, 'P1608 in-window bound official evidence can certify recency');
assert.equal(floor({ ...cite, publishedAt: '2026-10-12' }).currentClaimsAllowed, false, 'P1608 future evidence cannot certify recency');
assert.equal(floor({ ...cite, requestId: 'other' }).ready, false, 'P1608 another request cannot supply citations');
const externalResult = { citations: [cite], researchEvidence: { currentClaimsAllowed: true, evidenceDocuments: [{ canonicalUrl: cite.url, title: cite.title, contentDepth: 'EXCERPT', rights: 'PUBLIC_REFERENCE', requestId: cite.requestId }] } };
assert.equal(select({ externalResult }), false, 'P1608 sufficient optional external evidence avoids duplicate paid search');
assert.equal(attachNativeSearch({ messages: [{ role: 'user', content: 'test' }] }, { enabled: true, health: { ai: {} } }).tools, undefined, 'P1608 old Worker gets no unsupported tool');

const chat = readFileSync(new URL('../src/ui/chat/panel.js', import.meta.url), 'utf8') + '\n' + readFileSync(new URL('../src/ai/response/request-pipeline.js', import.meta.url), 'utf8');
const optional = { requirement: 'OPTIONAL', currentSensitive: false };
assert.equal(select({ decision: optional, questionPlan: { ...plan, query: 'NVDA 재무 요약' }, mode: 'analysis' }), true, 'v60.02 a company question with injected financials is offered search; the model decides whether it needs it');
assert.equal(searchMustRun(optional), false, 'v60.02 an optional non-current question is never forced to search');
const start = chat.indexOf('async function callSharedAi(');
const end = chat.indexOf('function _aioResolveChatTickers(', start);
assert.ok(start >= 0 && end > start, 'P1608 production adapter extraction exists');
let sent, done, error;
const stream = { citations: [], researchError: null };
const { AI_WORKER_CONTRACT } = await import('../src/domain/ai/worker-contract.js'); // chat-globals installs it beside the chat
// A searched Messages stream: the server search, its results, then a text block whose citation streams as citations_delta.
const events = [
  { type: 'message_start', message: { id: 'msg_mock', type: 'message', role: 'assistant', model: AI_WORKER_CONTRACT.model, content: [], stop_reason: null, usage: { input_tokens: 20, output_tokens: 1 } } },
  { type: 'content_block_start', index: 0, content_block: { type: 'server_tool_use', id: 'srvtoolu_1', name: 'web_search', input: {} } },
  { type: 'content_block_delta', index: 0, delta: { type: 'input_json_delta', partial_json: '{"query":"공시"}' } }, { type: 'content_block_stop', index: 0 },
  { type: 'content_block_start', index: 1, content_block: { type: 'web_search_tool_result', tool_use_id: 'srvtoolu_1', content: [{ type: 'web_search_result', url: cite.url, title: cite.title, encrypted_content: 'enc', page_age: null }] } }, { type: 'content_block_stop', index: 1 },
  { type: 'ping' },
  { type: 'content_block_start', index: 2, content_block: { type: 'text', text: '' } },
  { type: 'content_block_delta', index: 2, delta: { type: 'citations_delta', citation: { type: 'web_search_result_location', url: cite.url, title: cite.title, cited_text: '공시', encrypted_index: 'x' } } },
  { type: 'content_block_delta', index: 2, delta: { type: 'text_delta', text: '참고 설명' } }, { type: 'content_block_stop', index: 2 },
  { type: 'message_delta', delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 9, server_tool_use: { web_search_requests: 1 } } }, { type: 'message_stop' }];
const context = vm.createContext({ AI_WORKER_CONTRACT, ...messagesPayload, window: { AIO: { attachNativeSearch } }, console: { log() {} }, AbortController, TextDecoder, setTimeout, clearTimeout,
  getApiKey: () => '', getModelConfig: () => ({ reasoningEffort: 'none', label: 'fixture' }),
  _aioAIRequestStream: () => stream, _aioThrowIfChatAborted: signal => { if (signal?.aborted) throw new DOMException('aborted', 'AbortError'); },
  _aioEnsureClaudeRoute: async () => ({ ok: true, target: { url: 'https://worker.test' + AI_WORKER_CONTRACT.routePath }, health }),
  _aioLinkChatAbortSignal: () => () => {}, _aioAppToken: () => '',
  _aioFetchClaudeWithRetry: async (_url, init) => { sent = JSON.parse(init.body); return new Response(events.map(event => 'event: ' + event.type + '\ndata: ' + JSON.stringify(event) + '\n\n').join(''), { headers: { 'Content-Type': 'text/event-stream' } }); },
  _aioChatError: value => ({ displayMessage: value.message }) });
let doneMeta;
vm.runInContext(chat.slice(start, end), context);
await context.callSharedAi('public context', [{ role: 'user', content: '최근 공시를 확인해줘' }], () => {}, (text, meta) => { done = text; doneMeta = meta; }, text => { error = text; }, { webSearch: true, requestId: 'test-query' });
assert.equal(error, undefined, 'P1608 actual adapter completes offline search fixture');
assert.equal(done, '참고 설명', 'P1608 source-based reference answer remains visible');
assert.equal(sent.tools[0].type, WEB_SEARCH_TOOL_TYPE, 'P1608 actual common transport attaches hosted search');
assert.equal(sent.tools[0].max_uses, 2, 'P1608 actual transport limits repeated tool work');
assert.equal(doneMeta.searchCalls, 1, 'the billed search count comes from usage.server_tool_use');
assert.equal(stream.citations.length, 1, 'a citation seen in the stream and in the rebuilt message is listed once');
assert.equal(stream.citations[0].requestId, 'test-query', 'P1608 streamed citation belongs to this request');
assert.equal(stream.citations[0].url, cite.url, 'P1608 actual provider citation reaches citation output');
assert(prepareAiBudget(sent, { AI_WEB_SEARCH_ENABLED: 'true' }).searchReserveMicroUsd > 0, 'the Worker admits the searched chat body');
console.log('PASS: P1608 conditional native search selection, recency and actual Messages stream (offline).');
// Execute both production caller selection blocks, not just the pure helper.
context.window.AIO.selectNativeSearch = selectNativeSearch;
context.window.AIO.hasInternalCurrentEvidence = args => hasInternalCurrentEvidence({ ...args, now });
context.window._aioLastClaudeRouteState = { health };
context.localStorage = { getItem: () => null };
context.q = plan.query; context.ctxId = 'ticker'; context.detectedTickers = ['NVDA'];
context._aioQuestionPlan = plan; context._uniQuestionPlan = plan;
context.chatFreshPreflight = { status: 'ok', after: { quoteRows: [row] } };
context._uniFreshPreflight = context.chatFreshPreflight;
context._preparedResearchForChat = {}; context._uniPreparedResearch = {};
context.webSearchResult = null; context._uniWebResult = null;
context._uniResearchRequired = false; context._uniResearchFailure = null;
context._researchRequiredForChat = false; context._researchDecisionForChat = plan.researchDecision;
context._uniResearchDecision = plan.researchDecision;
for (const name of ['_uniTickerData', '_uniDomainData', '_uniNewsCtx']) context[name] = '';
context.state = {}; // the turn's chat state (panel.js clears its question frame, state._turnFrame, before deciding)
const helperStart = chat.indexOf('function _shouldUseClaudeWebSearch(');
vm.runInContext(chat.slice(helperStart, chat.indexOf('\nwindow._shouldUseClaudeWebSearch', helperStart)), context);
assert.ok(!chat.includes('var _useClaudeWebSearch = false;') && !chat.includes('async function chatSend('), 'v57.62 per-page chatSend caller retired');
for (const [variable, marker] of [['_uniUseClaudeWebSearch', 'var _uniUseClaudeWebSearch = false;']]) {
  const blockStart = chat.indexOf(marker);
  // The unified caller decides once in _uniDecideWebSearch (before its status blocks); run that actual function.
  const block = variable === '_uniUseClaudeWebSearch'
    ? chat.slice(blockStart, chat.indexOf('var _withTimeout', blockStart)) + '\n_uniDecideWebSearch();'
    : chat.slice(blockStart, chat.indexOf('if (' + variable + ') {', blockStart));
  assert.ok(blockStart >= 0 && !/\bawait\b/.test(block), 'P1608 decision block is extractable without async preparation');
  vm.runInContext(block, context);
  assert.equal(context[variable], true, 'v60.02 actual caller offers search on a covered question (the model decides)');
  assert.equal(context._uniSearchInternalReady, true, 'v60.02 actual caller records the internal coverage that keeps the search optional');
  context.chatFreshPreflight = null; context._uniFreshPreflight = null;
  vm.runInContext(block, context);
  assert.equal(context[variable], true, 'P1608 actual caller supplements missing internal evidence');
  assert.equal(context._uniSearchInternalReady, false, 'v60.02 actual caller records missing internal coverage (search then forced on a current question)');
  context._uniScreenerResult = null; context._aioChatAnswerPolicy = () => ({ fixture: true });
  context.window.AIO.chooseAnswerMode = (policy) => (policy && policy.fixture ? 'quick' : 'analysis');
  vm.runInContext(block, context);
  assert.equal(context[variable], false, 'v60.02 actual caller offers no search on a quick question');
  delete context._aioChatAnswerPolicy; delete context.window.AIO.chooseAnswerMode;
  context.webSearchResult = externalResult; context._uniWebResult = externalResult;
  vm.runInContext(block, context);
  assert.equal(context[variable], false, 'P1608 actual caller avoids duplicate search with sufficient external evidence');
  context.webSearchResult = null; context._uniWebResult = null;
  context._preparedResearchForChat = { nativeFallbackRequired: true }; context._uniPreparedResearch = context._preparedResearchForChat;
  context._researchRequiredForChat = true; context._uniResearchRequired = true;
  vm.runInContext(block, context);
  assert.equal(context[variable], true, 'P1655 a required question always reaches the shared Worker search (no opt-out)');
  context.chatFreshPreflight = { status: 'ok', after: { quoteRows: [row] } }; context._uniFreshPreflight = context.chatFreshPreflight;
}
console.log('PASS: P1608 the production chat caller preserves internal/external evidence; required research always reaches the Worker.');
// The opt-out toggle is retired; neither the transport nor core keeps a per-browser preference.
const core = readFileSync(new URL('../js/aio-core.js', import.meta.url), 'utf8');
assert.equal(/aio_web_search_enabled/.test(chat) || /aio_web_search_enabled/.test(core), false, 'P1655 no web-search opt-out preference remains');
console.log('PASS: P1655 web search is automatic (no opt-out preference).');

// A loaded screen cache cannot suppress the chat's financial evidence. The financials reach the model through the
// fundamentals tool, which reads the shared provider every time (the provider caches), whatever the screen has loaded.
{
  const { runTool } = await import('../src/ai/tools/registry.js');
  let reads = 0;
  const filing = { symbol: 'NVDA', source: 'SEC EDGAR companyfacts', periodType: 'FY', observedAt: '2026-01-31', filedAt: '2026-03-01', coverage: ['revenue'], revenue: 123 };
  const toolRoot = { _fundAnalysisData: { ticker: 'NVDA' }, _aioNormalizeTickerInput: (text) => String(text).toUpperCase(), _aioIsKnownTicker: (sym) => sym === 'NVDA',
    AIO: { readPublicFundamentals: async (symbols) => { reads++; return { [symbols[0]]: filing }; }, formatSecResearchEvidence: () => 'SEC 공시 실제 자료' } };
  const result = await runTool('fundamentals', JSON.stringify({ symbol: 'NVDA' }), { root: toolRoot, now: Date.parse('2026-06-01T00:00:00Z') });
  assert.ok(result.ok && result.text.includes('SEC 공시 실제 자료'), 'v60.42 P1621 loaded screen financials cannot suppress the fundamentals tool evidence');
  assert.equal(reads, 1, 'v60.42 P1621 the fundamentals tool reads the shared financial provider');
  assert.ok(!/_fetchDeepCompareData|SINGLE_ENTITY_ANALYSIS/.test(chat), 'v60.42 P1621 the chat keeps no second financial block beside the tool');
}
const domainStart = chat.indexOf('function _aioDomainContextForQuestion(');
const domainEnd = chat.indexOf('\n}', domainStart) + 2;
const domainCalls = [];
const domain = vm.createContext({ window: { AIO: { buildQuestionDomainContext }, _aioHistory: [{ date: '2026-10-09', spx: 7800, breadth50: 34.7 }] }, _fetchDomainContextForChat: id => { domainCalls.push(id); return id + ' facts'; } });
vm.runInContext(chat.slice(domainStart, domainEnd), domain);
assert.ok(domain._aioDomainContextForQuestion('home', 'CPI와 채권 및 섹터, 시장 폭').includes('34.7%'), 'P1621 native facts reach cross-page questions through the production facade');
assert.deepEqual(domainCalls, ['macro', 'fxbond', 'themes'], 'P1621 home questions select existing macro, bonds and themes contexts');
console.log('PASS: P1621 the financial caller block and question-selected internal domains (offline).');
