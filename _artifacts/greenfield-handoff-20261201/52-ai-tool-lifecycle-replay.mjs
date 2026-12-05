import { writeFileSync } from 'node:fs';
import { isDeepStrictEqual } from 'node:util';
import { setTimeout as wait } from 'node:timers/promises';
import { appendToolItems, createToolSession, functionCallsOf, runToolCalls, searchedIn } from '../src/ai/tools/loop.js';
import { attachNativeSearch, hasInternalCurrentEvidence, searchMustRun, searchStatusText, selectNativeSearch } from '../src/ai/research/native-search.js';
import { createQuestionPlan } from '../src/ai/orchestrator/question-planner.js';

const source = 'e4a17715db36dc9db2528dcdc3b3509af013ee09';
const [output] = process.argv.slice(2);
const cases = [];
async function check(id, unit, expected, run) {
  try {
    const actual = await run();
    cases.push({ id, unit, expected, actual, match: isDeepStrictEqual(actual, expected) });
  } catch (error) {
    cases.push({ id, unit, expected, error: error.message, match: false });
  }
}
const fn = (id, name = 'fundamentals', args = JSON.stringify({ symbol: 'NVDA' })) => ({ type: 'function_call', call_id: id, name, arguments: args });
const search = (status = 'completed') => ({ type: 'web_search_call', status });
const question = { role: 'user', content: '공개 근거로 엔비디아 재무를 확인해 줘.' };
const health = { ai: { paidWebSearchEnabled: true, webSearchAvailable: true, maxTokens: 16384 } };
const makeBody = (mustSearch = false) => attachNativeSearch({ input: [question] }, { enabled: true, health, mustSearch });
const runner = async (calls, opts) => runToolCalls(calls, { ...opts, run: async () => ({ ok: true, text: 'fixture evidence', asOf: '2026-12-01', entities: ['NVDA'] }) });
const complete = (session, output) => session.observe({ type: 'response.completed', response: { status: 'completed', output } });

await check('TOOL-01', 'completed output wins over the streamed copy, which is a fallback for missing output', [['end'], ['event']], () => [
  functionCallsOf({ output: [fn('end')] }, [fn('event')]).map((item) => item.call_id),
  functionCallsOf({ output: [] }, [fn('event')]).map((item) => item.call_id)
]);
await check('TOOL-02', 'second request forces hosted search after a required first turn only called a data function', [true, 'required', ['web_search']], async () => {
  const session = createToolSession(makeBody(true), {}, { run: runner });
  complete(session, [fn('one')]);
  const follow = await session.advance('end_turn');
  return [follow, session.body.tool_choice, session.body.tools.map((item) => item.type)];
});
await check('TOOL-03', 'failed hosted search does not satisfy required search', [false, false], () => {
  const session = createToolSession(makeBody(true));
  complete(session, [search('failed')]);
  return [searchedIn({ output: [search('failed')] }), session.searched];
});
await check('TOOL-04', 'after the answer used the search allowance, later data-tool requests get zero remaining hosted searches', [2, 0, 'none'], async () => {
  const session = createToolSession(makeBody(), {}, { run: runner });
  const before = session.body.max_tool_calls;
  complete(session, [search(), search(), fn('one')]);
  await session.advance('end_turn');
  const next = session.body.tools.some((item) => item.type === 'web_search') && session.body.tool_choice !== 'none' ? session.body.max_tool_calls : 0;
  session.beginRound();
  complete(session, [fn('two')]);
  await session.advance('end_turn');
  return [before, next, session.body.tool_choice];
});
await check('TOOL-05', 'an intentionally cancelled request does not start queued data functions', [true, 0], async () => {
  const controller = new AbortController();
  controller.abort('fixture cancellation before dispatch');
  let began = 0, rejected = false;
  try { await runToolCalls([fn('one')], { signal: controller.signal, run: async () => { began++; return { ok: true, text: 'unexpected' }; } }); }
  catch (error) { rejected = error.name === 'AbortError'; }
  await wait(0);
  return [rejected, began];
});
await check('TOOL-06', 'deduplicate function call IDs before spending calls and joining outputs', [1, 1], async () => {
  const results = await runner([fn('one'), fn('one')], {});
  return [results.used, results.outputs.length];
});
await check('TOOL-07', 'calls beyond remaining budget are not run and still get a typed response item', [1, 2, false], async () => {
  let started = 0;
  const results = await runToolCalls([fn('one'), fn('two')], { limits: { calls: 1, callTimeoutMs: 500 }, run: async () => { started++; return { ok: true, text: 'available' }; } });
  return [started, results.outputs.length, results.results[1].ok];
});
await check('TOOL-08', 'timeout aborts the operation it no longer owns', [false, true, false], async () => {
  let toolSignal = null, continued = false;
  const result = await runToolCalls([fn('one')], { limits: { calls: 1, callTimeoutMs: 5 }, run: async (_, __, context) => {
    toolSignal = context.signal;
    await wait(15);
    if (toolSignal?.aborted !== true) continued = true;
    return { ok: true, text: 'late fixture' };
  } });
  await wait(20);
  return [result.results[0].ok, toolSignal?.aborted === true, continued];
});
await check('TOOL-09', 'compaction drops old chat history before the current question or a paired tool item', [3, question.content], () => {
  const next = appendToolItems([{ role: 'user', content: 'old' }, { role: 'assistant', content: 'old answer' }, question], [fn('one')], [{ type: 'function_call_output', call_id: 'one', output: 'data' }], { maxItems: 3 });
  return [next.length, next[0].content];
});
await check('TOOL-10', 'no oversized provider input even when the function items alone exceed the cap', true, () => {
  const calls = Array.from({ length: 3 }, (_, index) => fn(String(index)));
  const next = appendToolItems([question], calls, calls.map((call) => ({ type: 'function_call_output', call_id: call.call_id, output: 'data' })), { maxItems: 4 });
  return next.length <= 4;
});
await check('TOOL-11', 'empty incomplete result rewrites once and disables further tools', [true, false, 'none'], () => {
  const session = createToolSession(makeBody());
  return [session.rewriteEmpty('max_output_tokens', ''), session.rewriteEmpty('max_output_tokens', ''), session.body.tool_choice];
});
await check('TOOL-12', 'user opt-out and exhausted hosted-search availability are enforced at both boundaries', [false, false, false], () => [
  selectNativeSearch({ health, optedOut: true }),
  selectNativeSearch({ health: { ai: { ...health.ai, webSearchAvailable: false } } }),
  Boolean(attachNativeSearch({}, { enabled: true, health: { ai: { ...health.ai, webSearchAvailable: false } } }).tools)
]);
await check('TOOL-13', 'at least one permitted search without a source reports the missing citation', true, () => /인용할 출처를 찾지 못해/.test(searchStatusText({ attached: true, searchCalls: 1, citationCount: 0 })));
await check('TOOL-14', 'explicit user search survives both app-data coverage and function availability', true,
  () => searchMustRun({ requestedByUser: true, currentSensitive: true }, { tools: true, internalEvidenceReady: true }));

const now = new Date('2026-12-01T22:00:00Z');
const options = { route: 'ticker', root: {}, now };
const quote = { symbol: 'NVDA', decisionUse: true, hasLivePrice: true, basisStatus: 'usable', source: 'fixture-exchange-end-of-day', observedAt: '2026-12-01T21:00:00Z' };
const quoteOnly = { status: 'ok', after: { quoteRows: [quote] } };
const causalQueries = ['NVDA 주가가 오늘 왜 떨어졌어?', 'NVDA의 오늘 주가와 움직인 이유를 설명해 줘.'];
const interpreted = causalQueries.map((query) => {
  const plan = createQuestionPlan({ ...options, query });
  return { query, intent: plan.intent, requiredEvidence: plan.requiredEvidence, priceAlone: hasInternalCurrentEvidence({ freshness: quoteOnly, tickers: ['NVDA'], questionPlan: plan, now: +now }) };
});
await check('TOOL-15', 'a dated price alone is not coverage for a causal market question', [false, false], () => interpreted.map((row) => row.priceAlone));
await check('TOOL-16', 'a single covered price cannot claim both requested tickers are covered', false,
  () => hasInternalCurrentEvidence({ freshness: quoteOnly, tickers: ['NVDA', 'AAPL'], questionPlan: { query: 'NVDA, AAPL 주가' }, now: +now }));

const result = { source, cases, interpreted, totals: { cases: cases.length, match: cases.filter((item) => item.match).length, differing: cases.filter((item) => !item.match).length } };
if (output) writeFileSync(output, JSON.stringify(result, null, 2) + '\n');
console.log(JSON.stringify({ ...result, cases: cases.filter((item) => !item.match) }, null, 2));
