// Shared Claude Messages gateway: conservative admission and verified settlement. Real handler invocations against
// fake upstream bodies in the Messages API shape; nothing here reaches a provider.
import worker, { AIOQuotaDurableObject, prepareAiBudget, aiMonthlyBudgetMicroUsd, deriveClientKey } from '../cloudflare-worker-proxy.js';
import { verifiedAiCharge, isApprovedAiModel, WEB_SEARCH_TOOL_TYPE } from './ai-budget.mjs';
import { createAiReceiptObserver } from './ai-usage.mjs';
import { AI_MODEL, AI_UPSTREAM_URL, AI_API_VERSION, AI_ROUTE_PATH } from '../src/domain/ai/worker-contract.js';
import { readFileSync } from 'node:fs';
import { sharedAiErrorCode, sharedAiRetryWaitMs } from '../scripts/lib/ai-shared-analysis.mjs';
const errors = []; let checks = 0;
const check = (label, condition, detail) => { checks++; if (!condition) errors.push(label + (detail === undefined ? '' : ': ' + JSON.stringify(detail))); };
const rejects = (label, fn) => { let rejected = false; try { fn(); } catch { rejected = true; } check('P1421 ' + label, rejected); };
const admits = (label, fn) => { let value = null, failure = null; try { value = fn(); } catch (error) { failure = error.message; } check(label, value !== null && failure === null, failure); return value; };
const PROD = 'https://ysnle.github.io';
const TOKEN = 'fixture-automation-token-' + 'x'.repeat(32);
const IN = 0.1, OUT = 0.5, LONG_IN = 0.5, LONG_OUT = 2.5, FEE = 10000, CONTENT = 32000, LONG_PROMPT = 100000;
const bytesOf = value => new TextEncoder().encode(JSON.stringify(value)).byteLength;
const body = { model: 'claude-haiku-5-5', system: 'fixture system', messages: [{ role: 'user', content: '한글 and text' }], max_tokens: 64, thinking: { type: 'disabled' }, output_config: { effort: 'low' } };
// Messages API response shapes (non-stream JSON).
const usage = (overrides = {}) => ({ input_tokens: 16, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, cache_creation: { ephemeral_5m_input_tokens: 0, ephemeral_1h_input_tokens: 0 }, output_tokens: 8, service_tier: 'standard', ...overrides });
const usageResponse = (overrides = {}) => ({ id: 'msg_01FixtureAbc', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', content: [{ type: 'text', text: 'ok' }], stop_reason: 'end_turn', stop_sequence: null, usage: usage(), ...overrides });
const thinkingBlock = { type: 'thinking', thinking: '', signature: 'EqQBCkgIBRABGAIiQL7fixtureSignature' };
const textBlock = (text = 'ok') => ({ type: 'text', text });
const toolUse = i => ({ type: 'tool_use', id: 'toolu_01Fix' + i, name: 'fn' + i, input: { symbol: 'NVDA' } });
const serverToolUse = i => ({ type: 'server_tool_use', id: 'srvtoolu_01Fix' + i, name: 'web_search', input: { query: 'NVDA earnings date' } });
const searchResult = i => ({ type: 'web_search_tool_result', tool_use_id: 'srvtoolu_01Fix' + i, content: [{ type: 'web_search_result', url: 'https://www.sec.gov/fixture', title: 'Filing', encrypted_content: 'EqgfCioIARgBIiQ3YTAwfixture', page_age: 'December 1, 2026' }] });
const searchError = i => ({ type: 'web_search_tool_result', tool_use_id: 'srvtoolu_01Fix' + i, content: { type: 'web_search_tool_result_error', error_code: 'max_uses_exceeded' } });
const cited = { type: 'text', text: '찾았습니다', citations: [{ type: 'web_search_result_location', url: 'https://www.sec.gov/fixture', title: 'Filing', encrypted_index: 'Eo8BCioIAhgB', cited_text: 'Revenue was' }] };
const searchReceipt = (calls, usageOverrides = {}, extra = {}) => usageResponse({
  content: [...Array.from({ length: calls }, (_, i) => [serverToolUse(i), searchResult(i)]).flat(), cited],
  usage: usage({ server_tool_use: { web_search_requests: calls }, ...usageOverrides }), ...extra });
// SSE frames exactly as the Messages stream sends them.
const frame = (type, data, eol = '\n') => `event: ${type}${eol}data: ${JSON.stringify({ type, ...data })}${eol}${eol}`;
const streamOf = ({ stop = 'end_turn', start = usage({ output_tokens: 1 }), final = { output_tokens: 8 }, eol = '\n', blocks = ['한글'], tail = true, model = 'claude-haiku-5-5' } = {}) =>
  frame('message_start', { message: { id: 'msg_01Stream', type: 'message', role: 'assistant', model, content: [], stop_reason: null, stop_sequence: null, usage: start } }, eol)
  + blocks.map((text, index) => frame('content_block_start', { index, content_block: { type: 'text', text: '' } }, eol) + frame('ping', {}, eol)
    + frame('content_block_delta', { index, delta: { type: 'text_delta', text } }, eol) + frame('content_block_stop', { index }, eol)).join('')
  + frame('message_delta', { delta: { stop_reason: stop, stop_sequence: null }, usage: final }, eol)
  + (tail ? frame('message_stop', {}, eol) : '');
const observe = (wire, contentType = 'text/event-stream') => { const o = createAiReceiptObserver(contentType); o.push(new TextEncoder().encode(wire)); return o.finish(); };
function req(data = body, { origin = PROD, headers = {}, path = AI_ROUTE_PATH, method = 'POST', signal } = {}) {
  return new Request('https://worker.example' + path, { method, signal, headers: { ...(origin ? { Origin: origin } : {}), ...headers }, ...(method === 'POST' ? { body: JSON.stringify(data) } : {}) });
}
// Durable Object storage fake: get, put (one key or an object of up to 128), delete (one key or up to 128), list by prefix
// (sorted, like the real one) and transaction (all or nothing).
function fakeStorage(rows) {
  const storage = {
    get: async key => structuredClone(rows.get(key)),
    put: async (key, value) => {
      const entries = typeof key === 'string' ? [[key, value]] : Object.entries(key);
      if (entries.length > 128) throw new Error('fixture: more than 128 keys in one put');
      for (const [name, item] of entries) rows.set(name, structuredClone(item));
    },
    delete: async keys => { const list = [].concat(keys); if (list.length > 128) throw new Error('fixture: more than 128 keys in one delete'); for (const name of list) rows.delete(name); },
    list: async ({ prefix = '' } = {}) => new Map([...rows].filter(([name]) => name.startsWith(prefix)).sort(([a], [b]) => (a < b ? -1 : 1)).map(([name, item]) => [name, structuredClone(item)])),
    async transaction(fn) {
      const before = new Map([...rows].map(([name, item]) => [name, structuredClone(item)]));
      try { return await fn(storage); } catch (error) { rows.clear(); for (const [name, item] of before) rows.set(name, item); throw error; }
    },
  };
  return storage;
}
// The ledger as one object, whichever layout storage holds: v60.99 counters + one key per reservation, or the legacy value.
function ledgerOf(rows) {
  if (!rows.has('quota-counters')) return rows.get('quota-state');
  const reservations = {};
  for (const [name, item] of rows) if (name.startsWith('quota-row:')) reservations[name.slice('quota-row:'.length)] = item;
  return { ...rows.get('quota-counters'), reservations };
}
function harness(saved, extraEnv = {}) {
  const rows = new Map(saved ? [['quota-state', structuredClone(saved)]] : []);
  let queue = Promise.resolve(); let observedName;
  const state = { id: { jurisdiction: 'us' }, storage: fakeStorage(rows), blockConcurrencyWhile(fn) { const job = queue.then(fn, fn); queue = job.catch(() => {}); return job; } };
  const env = { ANTHROPIC_API_KEY: 'fake-not-a-live-key', AI_DAILY_CAP: '300', AI_MAX_OUTPUT_TOKENS: '4000', AI_MONTHLY_BUDGET_USD: '20', AI_WEB_SEARCH_ENABLED: 'true', AIO_AUTOMATION_TOKEN: TOKEN, AIO_DEV_ORIGINS: 'http://localhost:8891', ...extraEnv };
  const durable = new AIOQuotaDurableObject(state, env);
  env.AIO_QUOTA_DO = { jurisdiction(value) { if (value !== 'us') throw new Error('wrong jurisdiction'); return { getByName(name) { observedName = name; return { fetch(url, init) { return durable.fetch(new Request(url, init)); } }; } }; } };
  return { env, durable, state, rows, saved: () => ledgerOf(rows), name: () => observedName };
}
const currentDay = new Date().toISOString().slice(0, 10), currentMonth = currentDay.slice(0, 7);
const payload = (id, amount = 1000, cap = 10000000) => ({ dayKey: 'claude:' + currentDay, cap: 300, requestId: id, reservationMicroUsd: amount, monthlyCapMicroUsd: cap });

async function main() {
  const source = readFileSync(new URL('../cloudflare-worker-proxy.js', import.meta.url), 'utf8');
  check('one Claude handler and no OpenAI upstream', (source.match(/async function handleAi\(/g) || []).length === 1 && !source.includes('api.openai.com') && AI_UPSTREAM_URL === 'https://api.anthropic.com/v1/messages');
  check('P1353/P1421 stable DO identity preserves prior dollar ledger', source.includes("getByName('anthropic-authority-v1')") && source.includes('const BUDGET_SCHEMA = 2'));
  check('P1421 P1608 zero to twenty dollar integer cap', aiMonthlyBudgetMicroUsd({}) === 20000000 && aiMonthlyBudgetMicroUsd({ AI_MONTHLY_BUDGET_USD: '0' }) === 0 && aiMonthlyBudgetMicroUsd({ AI_MONTHLY_BUDGET_USD: '0.000001' }) === 1);
  for (const amount of ['-1','20.000001','1e1','NaN','1.0000001']) rejects('invalid monthly cap ' + amount, () => aiMonthlyBudgetMicroUsd({ AI_MONTHLY_BUDGET_USD: amount }));

  // ── Admission: reservation arithmetic ───────────────────────────────────────────────────────────
  const budget = prepareAiBudget(body);
  check('text reserve = (normalized UTF-8 bytes + framing + per-message + per-tool bound) x input + max_tokens x output',
    budget.inputTokenUpperBound === bytesOf(budget.body) + 8192 + 1024 && budget.inputTokenUpperBound > bytesOf(body)
      && budget.reservationMicroUsd === Math.ceil(budget.inputTokenUpperBound * IN + 64 * OUT) && budget.longPromptPricing === false && budget.searchReserveMicroUsd === 0,
    { ub: budget.inputTokenUpperBound, reservation: budget.reservationMicroUsd });
  check('output clamp to AI_MAX_OUTPUT_TOKENS, model filled when omitted, effort stated', prepareAiBudget({ ...body, max_tokens: 8000 }).body.max_tokens === 4000
    && prepareAiBudget({ messages: body.messages }).body.model === AI_MODEL && prepareAiBudget({ messages: body.messages }).body.max_tokens === 4000
    && prepareAiBudget({ messages: body.messages }).body.output_config.effort === 'low' && budget.body.stream === undefined);
  check('effort: low when absent, medium and high kept without search', prepareAiBudget({ ...body, output_config: undefined }).body.output_config.effort === 'low'
    && prepareAiBudget({ ...body, output_config: { effort: 'medium' } }).body.output_config.effort === 'medium' && prepareAiBudget({ ...body, output_config: { effort: 'high' } }).body.output_config.effort === 'high');
  {
    const longBody = { ...body, messages: [{ role: 'user', content: 'x'.repeat(150000) }] };
    const long = prepareAiBudget(longBody);
    check('a prompt bound above 100k tokens is reserved at the long-prompt rate card ($0.50 / $2.50)', long.inputTokenUpperBound > LONG_PROMPT && long.longPromptPricing === true
      && long.reservationMicroUsd === Math.ceil(long.inputTokenUpperBound * LONG_IN + 64 * LONG_OUT), { ub: long.inputTokenUpperBound, reservation: long.reservationMicroUsd });
    const longCharge = verifiedAiCharge(usageResponse({ usage: usage({ input_tokens: 90000, output_tokens: 50 }) }), long);
    check('a long-priced request settles at the long-prompt rates', longCharge === Math.ceil(90000 * LONG_IN + 50 * LONG_OUT), longCharge);
    const nearBound = prepareAiBudget({ ...body, messages: [{ role: 'user', content: 'x'.repeat(80000) }] });
    check('a prompt bound at or below 100k tokens stays on the base rate card', nearBound.inputTokenUpperBound <= LONG_PROMPT && nearBound.longPromptPricing === false, nearBound.inputTokenUpperBound);
  }
  check('v57.61 output cap admits 16384 thinking-inclusive tokens and refuses more', prepareAiBudget({ ...body, max_tokens: 20000 }, { AI_MAX_OUTPUT_TOKENS: '16384' }).body.max_tokens === 16384);
  rejects('v57.61 output cap above 16384 is invalid configuration', () => prepareAiBudget(body, { AI_MAX_OUTPUT_TOKENS: '16385' }));

  // ── Admission: refused shapes (no safe cost bound or not the Messages protocol) ─────────────────
  const fnTool = (i, extra = {}) => ({ name: 'fn' + i, description: 'fixture data tool ' + i, input_schema: { type: 'object', properties: { symbol: { type: 'string' } }, required: ['symbol'], additionalProperties: false }, strict: true, ...extra });
  const userText = { role: 'user', content: 'q' };
  const assistantTurn = content => ({ role: 'assistant', content });
  [
    ['other model', { ...body, model: 'gpt-6-luna' }], ['larger model', { ...body, model: 'claude-sonnet-5' }], ['dated id in a request', { ...body, model: 'claude-haiku-5-5-20261201' }],
    ['temperature', { ...body, temperature: 0.2 }], ['top_p', { ...body, top_p: 0.9 }], ['top_k', { ...body, top_k: 5 }], ['store', { ...body, store: false }],
    ['service_tier', { ...body, service_tier: 'auto' }], ['reasoning', { ...body, reasoning: { effort: 'low' } }], ['max_tool_calls', { ...body, max_tool_calls: 2 }],
    ['text format', { ...body, text: { format: { type: 'json_object' } } }], ['instructions', { ...body, instructions: 'x' }], ['input', { ...body, input: 'x' }],
    ['parallel_tool_calls', { ...body, tools: [fnTool(1)], parallel_tool_calls: true }], ['metadata', { ...body, metadata: { user_id: 'x' } }], ['stop_sequences', { ...body, stop_sequences: ['x'] }],
    ['container', { ...body, container: 'c' }], ['mcp_servers', { ...body, mcp_servers: [] }], ['inference_geo', { ...body, inference_geo: 'us' }], ['context_management', { ...body, context_management: {} }],
    ['system block with 1h ttl', { ...body, system: [{ type: 'text', text: 'x', cache_control: { type: 'ephemeral', ttl: '1h' } }] }],
    ['system with 3 blocks', { ...body, system: [{ type: 'text', text: 'a' }, { type: 'text', text: 'b' }, { type: 'text', text: 'c' }] }],
    ['system with 2 cache breakpoints', { ...body, system: [{ type: 'text', text: 'a', cache_control: { type: 'ephemeral' } }, { type: 'text', text: 'b', cache_control: { type: 'ephemeral' } }] }],
    ['max_tokens 0', { ...body, max_tokens: 0 }], ['max_tokens 1.1', { ...body, max_tokens: 1.1 }], ['stream not boolean', { ...body, stream: 'yes' }],
    ['no messages', { ...body, messages: [] }], ['65 messages', { ...body, messages: Array.from({ length: 65 }, () => userText) }],
    ['system role in messages', { ...body, messages: [{ role: 'system', content: 'x' }, userText] }], ['developer role', { ...body, messages: [{ role: 'developer', content: 'x' }, userText] }],
    ['starts with assistant', { ...body, messages: [assistantTurn('hi'), userText] }], ['assistant prefill (ends with assistant)', { ...body, messages: [userText, assistantTurn('{"')] }],
    ['empty content list', { ...body, messages: [{ role: 'user', content: [] }] }], ['65 blocks', { ...body, messages: [{ role: 'user', content: Array.from({ length: 65 }, () => textBlock()) }] }],
    ['image', { ...body, messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: 'image/png', data: 'x' } }] }] }],
    ['document', { ...body, messages: [{ role: 'user', content: [{ type: 'document', source: { type: 'file', file_id: 'file_x' } }] }] }],
    ['tool_result with block content', { ...body, messages: [{ role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_1', content: [textBlock()] }] }] }],
    ['tool_result is_error not boolean', { ...body, messages: [{ role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_1', content: 'x', is_error: 'no' }] }] }],
    ['thinking in a user turn', { ...body, messages: [{ role: 'user', content: [thinkingBlock, textBlock()] }] }],
    ['redacted_thinking in a user turn', { ...body, messages: [{ role: 'user', content: [{ type: 'redacted_thinking', data: 'x' }, textBlock()] }] }],
    ['search result in a user turn', { ...body, messages: [{ role: 'user', content: [searchResult(0), textBlock()] }] }],
    ['server_tool_use in a user turn', { ...body, messages: [{ role: 'user', content: [serverToolUse(0), textBlock()] }] }],
    ['tool_use in a user turn', { ...body, messages: [{ role: 'user', content: [toolUse(1)] }] }],
    ['tool_result in an assistant turn', { ...body, messages: [userText, assistantTurn([{ type: 'tool_result', tool_use_id: 'toolu_1', content: 'x' }]), userText] }],
    ['image in an assistant turn', { ...body, messages: [userText, assistantTurn([{ type: 'image', source: {} }]), userText] }],
    ['tool_use with string input', { ...body, messages: [userText, assistantTurn([{ type: 'tool_use', id: 'toolu_1', name: 'fn1', arguments: '{}', input: '{}' }]), userText] }],
    ['cache_control on a user block', { ...body, messages: [{ role: 'user', content: [{ type: 'text', text: 'x', cache_control: { type: 'ephemeral' } }] }] }],
    ['cache_control on an assistant block', { ...body, messages: [userText, assistantTurn([{ type: 'text', text: 'x', cache_control: { type: 'ephemeral' } }]), userText] }],
    ['cache_control on a tool', { ...body, tools: [fnTool(1, { cache_control: { type: 'ephemeral' } })] }],
    ['thinking enabled with budget', { ...body, thinking: { type: 'enabled', budget_tokens: 2048 } }], ['adaptive thinking with budget', { ...body, thinking: { type: 'adaptive', budget_tokens: 2048 } }],
    ['adaptive thinking with display', { ...body, thinking: { type: 'adaptive', display: 'summarized' } }],
    ['effort xhigh', { ...body, output_config: { effort: 'xhigh' } }], ['effort max', { ...body, output_config: { effort: 'max' } }],
    ['json_object format', { ...body, output_config: { format: { type: 'json_object' } } }], ['format without schema', { ...body, output_config: { format: { type: 'json_schema' } } }],
    ['unknown output_config key', { ...body, output_config: { effort: 'low', task_budget: 1000 } }],
    ['33 custom tools', { ...body, tools: Array.from({ length: 33 }, (_, i) => fnTool(i)) }], ['old function tool shape', { ...body, tools: [{ type: 'function', name: 'fn', parameters: {} }] }],
    ['typed custom tool', { ...body, tools: [{ type: 'custom', ...fnTool(1) }] }], ['tool without input_schema', { ...body, tools: [{ name: 'fn', parameters: { type: 'object' } }] }],
    ['tool name with spaces', { ...body, tools: [fnTool(1, { name: 'get fact' })] }],
    ['code execution tool', { ...body, tools: [{ type: 'code_execution_20250825', name: 'code_execution' }] }], ['web fetch tool', { ...body, tools: [{ type: 'web_fetch_20250910', name: 'web_fetch' }] }],
    ['bash tool', { ...body, tools: [{ type: 'bash_20250124', name: 'bash' }] }], ['newer web search version', { ...body, tools: [{ type: 'web_search_20260209', name: 'web_search' }] }],
    ['tool_choice without tools', { ...body, tool_choice: { type: 'auto' } }], ['old tool_choice string', { ...body, tools: [fnTool(1)], tool_choice: 'auto' }],
    ['old required choice', { ...body, tools: [fnTool(1)], tool_choice: { type: 'required' } }], ['tool choice without a name', { ...body, tools: [fnTool(1)], tool_choice: { type: 'tool' } }],
    ['auto choice with a name', { ...body, tools: [fnTool(1)], tool_choice: { type: 'auto', name: 'fn1' } }],
    ['disable_parallel_tool_use not boolean', { ...body, tools: [fnTool(1)], tool_choice: { type: 'auto', disable_parallel_tool_use: 'yes' } }],
    ['over-size text', { ...body, messages: Array.from({ length: 63 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: 'x'.repeat(3300) })) }]
  ].forEach(([label, value]) => rejects('unsupported shape is refused: ' + label, () => prepareAiBudget(value, { AI_WEB_SEARCH_ENABLED: 'true' })));

  // ── Admission: the shapes the app sends ─────────────────────────────────────────────────────────
  const loopBody = { ...body, thinking: { type: 'adaptive' }, tools: [fnTool(1), fnTool(2)], tool_choice: { type: 'auto' }, output_config: { effort: 'medium', format: { type: 'json_schema', schema: { type: 'object', properties: { a: { type: 'string' } }, additionalProperties: false } } },
    messages: [{ role: 'user', content: '질문' }, assistantTurn([thinkingBlock, textBlock('확인합니다'), toolUse(1), toolUse(2)]),
      { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'toolu_01Fix1', content: '{"fact":1}' }, { type: 'tool_result', tool_use_id: 'toolu_01Fix2', content: 'not found', is_error: true }] }] };
  const loop = admits('a client tool loop replays thinking (with signature), text and tool_use exactly and returns every result in one user turn', () => prepareAiBudget(loopBody));
  check('the loop keeps adaptive thinking, medium effort and the JSON schema format', loop?.body.thinking.type === 'adaptive' && loop.body.output_config.effort === 'medium' && loop.body.output_config.format.type === 'json_schema'
    && loop.inputTokenUpperBound === bytesOf(loop.body) + 8192 + 3 * 1024 + 2 * 4096);
  admits('an assistant turn with redacted thinking and plain string content is admitted', () => prepareAiBudget({ ...body, thinking: { type: 'adaptive' }, messages: [userText, assistantTurn([{ type: 'redacted_thinking', data: 'EmwKAhgB' }, textBlock()]), userText, assistantTurn('earlier answer'), userText] }));
  admits('a replayed search turn (server_tool_use, results with encrypted content, cited text) is admitted', () => prepareAiBudget({ ...body, messages: [userText, assistantTurn([serverToolUse(0), searchResult(0), cited, serverToolUse(1), searchError(1)]), userText] }));
  for (const choice of [{ type: 'auto' }, { type: 'any' }, { type: 'none' }, { type: 'tool', name: 'fn1' }, { type: 'auto', disable_parallel_tool_use: true }, { type: 'any', disable_parallel_tool_use: false }]) {
    admits('tool_choice shape is admitted ' + JSON.stringify(choice), () => prepareAiBudget({ ...body, tools: [fnTool(1)], tool_choice: choice }));
  }
  admits('a strict-less custom tool without description is admitted', () => prepareAiBudget({ ...body, tools: [{ name: 'get_fact', input_schema: { type: 'object', properties: {} } }] }));
  {
    const cachedSysBody = { ...body, system: [{ type: 'text', text: 'cached rules', cache_control: { type: 'ephemeral' } }, { type: 'text', text: 'turn context' }] };
    const cachedBudget = admits('bounded 5m ephemeral system prompt caching is admitted with 1.25x write reserve', () => prepareAiBudget(cachedSysBody));
    check('cached system budget sets promptCaching=true and reserves 1.25x input bound',
      cachedBudget?.promptCaching === true && cachedBudget.reservationMicroUsd === Math.ceil(cachedBudget.inputTokenUpperBound * IN * 1.25 + 64 * OUT));
    const cachedReadCharge = verifiedAiCharge(usageResponse({ usage: usage({ input_tokens: 16, cache_read_input_tokens: 1000, cache_creation_input_tokens: 0, output_tokens: 8 }) }), cachedBudget);
    check('cached system read settles at 0.1x input rate (90% savings)', cachedReadCharge === Math.ceil((16 + 1000 * 0.1) * IN + 8 * OUT), cachedReadCharge);
    const cachedWriteCharge = verifiedAiCharge(usageResponse({ usage: usage({ input_tokens: 16, cache_read_input_tokens: 0, cache_creation_input_tokens: 1000, output_tokens: 8 }) }), cachedBudget);
    check('cached system write settles at 1.25x input rate', cachedWriteCharge === Math.ceil((16 + 1000 * 1.25) * IN + 8 * OUT), cachedWriteCharge);
  }

  // ── Settlement from a JSON receipt ───────────────────────────────────────────────────────────────
  const charge = verifiedAiCharge(usageResponse(), budget);
  check('P1421 verified charge = input x $0.10/M + output x $0.50/M (thinking already inside output)', charge === Math.ceil(16 * IN + 8 * OUT), charge);
  check('a receipt that reports cache tokens settles at the worst cache rate (read at full input, write at 2x)',
    verifiedAiCharge(usageResponse({ usage: usage({ cache_read_input_tokens: 600, cache_creation_input_tokens: 1000 }) }), budget) === Math.ceil((16 + 600 + 2 * 1000) * IN + 8 * OUT));
  check('cache tokens count toward the prompt bound', verifiedAiCharge(usageResponse({ usage: usage({ input_tokens: 1, cache_read_input_tokens: budget.inputTokenUpperBound }) }), budget) === null);
  for (const stop of ['end_turn', 'tool_use', 'max_tokens', 'pause_turn', 'refusal', 'stop_sequence']) {
    check('a billed message settles at verified usage: stop_reason ' + stop, verifiedAiCharge(usageResponse({ stop_reason: stop }), budget) === charge);
  }
  check('dated snapshots of the approved model settle; other ids never do', isApprovedAiModel('claude-haiku-5-5-20261201') && verifiedAiCharge(usageResponse({ model: 'claude-haiku-5-5-20261201' }), budget) === charge
    && !isApprovedAiModel('claude-haiku-5-5-latest') && !isApprovedAiModel('claude-haiku-5-5-2026120') && !isApprovedAiModel('claude-haiku-5') && !isApprovedAiModel('claude-haiku-5-5x'));
  for (const [label, response] of [
    ['other model', usageResponse({ model: 'claude-sonnet-5' })], ['alias suffix', usageResponse({ model: 'claude-haiku-5-5-latest' })], ['error object', { type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }],
    ['user role', usageResponse({ role: 'user' })], ['missing id', usageResponse({ id: undefined })], ['empty id', usageResponse({ id: '' })], ['no stop_reason', usageResponse({ stop_reason: null })],
    ['unknown stop_reason', usageResponse({ stop_reason: 'content_filter' })], ['missing usage', usageResponse({ usage: undefined })], ['negative output', usageResponse({ usage: usage({ output_tokens: -1 }) })],
    ['fractional input', usageResponse({ usage: usage({ input_tokens: 1.5 }) })], ['string input', usageResponse({ usage: usage({ input_tokens: '16' }) })], ['output above max_tokens', usageResponse({ usage: usage({ output_tokens: 65 }) })],
    ['negative cache read', usageResponse({ usage: usage({ cache_read_input_tokens: -1 }) })], ['server_tool_use not an object', usageResponse({ usage: usage({ server_tool_use: 3 }) })],
    ['another paid server tool ran', usageResponse({ usage: usage({ server_tool_use: { web_search_requests: 0, web_fetch_requests: 1 } }) })],
    ['a search ran on a text-only budget', usageResponse({ usage: usage({ server_tool_use: { web_search_requests: 1 } }) })], ['not a record', null]
  ]) check('P1421 invalid receipt cannot replenish: ' + label, verifiedAiCharge(response, budget) === null);
  check('a zero count for another server tool is ignored', verifiedAiCharge(usageResponse({ usage: usage({ server_tool_use: { web_search_requests: 0, web_fetch_requests: 0 } }) }), budget) === charge);
  check('settle never exceeds the reservation even when every bound is individually met', verifiedAiCharge(usageResponse({ usage: usage({ input_tokens: 0, output_tokens: 1 }) }), { ...budget, reservationMicroUsd: 0 }) === null);

  // ── Hosted search: admission and reservation ─────────────────────────────────────────────────────
  const searchTool = { type: WEB_SEARCH_TOOL_TYPE, name: 'web_search', max_uses: 2 };
  const searchBody = { ...body, tools: [searchTool], tool_choice: { type: 'any' } };
  const searchOn = { AI_WEB_SEARCH_ENABLED: 'true' };
  const searchBudget = prepareAiBudget(searchBody, searchOn);
  check('P1608 hosted search shares twenty dollar admission and reserves above the text-only price', searchBudget.monthlyCapMicroUsd === 20000000 && searchBudget.searchReserveMicroUsd > 0 && searchBudget.reservationMicroUsd > searchBudget.searchReserveMicroUsd && searchBudget.body.output_config.effort === 'low' && searchBudget.searchCalls === 2);
  const deepSearch = prepareAiBudget({ ...searchBody, output_config: { effort: 'medium' } }, searchOn);
  const highSearch = prepareAiBudget({ ...searchBody, output_config: { effort: 'high' } }, searchOn);
  check('analysis search keeps medium effort; higher effort is clamped to low beside search', deepSearch.body.output_config.effort === 'medium' && highSearch.body.output_config.effort === 'low' && highSearch.reservationMicroUsd === searchBudget.reservationMicroUsd);
  const oneUse = prepareAiBudget({ ...searchBody, tools: [{ ...searchTool, max_uses: 1 }] }, searchOn), defaultUses = prepareAiBudget({ ...searchBody, tools: [{ type: WEB_SEARCH_TOOL_TYPE, name: 'web_search' }] }, searchOn);
  check('max_uses 1 reserves one search; an omitted max_uses is pinned to 2', oneUse.searchCalls === 1 && oneUse.reservationMicroUsd < searchBudget.reservationMicroUsd && defaultUses.body.tools[0].max_uses === 2 && defaultUses.searchCalls === 2);
  admits('a bare-domain allow list is admitted', () => prepareAiBudget({ ...searchBody, tools: [{ ...searchTool, allowed_domains: ['sec.gov', 'federalreserve.gov'] }] }, searchOn));
  for (const [label, attempt] of [
    ['max_uses 3', { ...searchBody, tools: [{ ...searchTool, max_uses: 3 }] }], ['max_uses 0', { ...searchBody, tools: [{ ...searchTool, max_uses: 0 }] }],
    ['a domain with a scheme', { ...searchBody, tools: [{ ...searchTool, allowed_domains: ['https://sec.gov'] }] }], ['an empty allow list', { ...searchBody, tools: [{ ...searchTool, allowed_domains: [] }] }],
    ['a block list', { ...searchBody, tools: [{ ...searchTool, blocked_domains: ['example.com'] }] }], ['a user location', { ...searchBody, tools: [{ ...searchTool, user_location: { type: 'approximate' } }] }],
    ['another tool name', { ...searchBody, tools: [{ ...searchTool, name: 'search' }] }], ['cache_control on the search tool', { ...searchBody, tools: [{ ...searchTool, cache_control: { type: 'ephemeral' } }] }]
  ]) rejects('P1608 hosted search expansion cannot bypass admission: ' + label, () => prepareAiBudget(attempt, searchOn));
  rejects('P1608 search disabled without explicit Worker configuration', () => prepareAiBudget(searchBody));
  const maxPrompt = { ...searchBody, messages: [{ role: 'user', content: 'x'.repeat(150000) }], max_tokens: 16384, output_config: { effort: 'medium' } };
  for (const [label, data] of [['small', searchBody], ['max-prompt medium', maxPrompt], ['one use', { ...searchBody, tools: [{ ...searchTool, max_uses: 1 }] }]]) {
    const b = prepareAiBudget(data, { ...searchOn, AI_MAX_OUTPUT_TOKENS: '16384' });
    const calls = b.searchCalls, turn = b.inputTokenUpperBound + calls * CONTENT + b.body.max_tokens, long = turn > LONG_PROMPT;
    const worst = calls * FEE + (1 + calls) * turn * (long ? LONG_IN : IN) + b.body.max_tokens * (long ? LONG_OUT : OUT);
    check('searched reservation >= worst-case charge (prompt re-read every turn, content per call, fee per call) ' + label,
      b.reservationMicroUsd >= worst && b.billedInputTokenUpperBound === (1 + calls) * turn && b.longPromptPricing === long, { reservation: b.reservationMicroUsd, worst });
    const worstInput = long ? b.billedInputTokenUpperBound : Math.min(b.billedInputTokenUpperBound, LONG_PROMPT);
    const worstCharge = verifiedAiCharge(searchReceipt(calls, { input_tokens: worstInput, output_tokens: b.body.max_tokens }), b);
    check('a receipt at every reserved bound settles at or below the reservation ' + label, worstCharge !== null && worstCharge <= b.reservationMicroUsd, { worstCharge, reservation: b.reservationMicroUsd });
  }
  check('the max-prompt medium search crosses 100k per turn and is priced at long-prompt rates', prepareAiBudget(maxPrompt, { ...searchOn, AI_MAX_OUTPUT_TOKENS: '16384' }).longPromptPricing === true && searchBudget.longPromptPricing === false);

  // ── Hosted search: settlement ────────────────────────────────────────────────────────────────────
  const oneCall = verifiedAiCharge(searchReceipt(1, { input_tokens: 30000, output_tokens: 60 }), searchBudget);
  check('one search request charges one $0.01 fee plus usage and refunds the unused call and token difference',
    oneCall === Math.ceil(FEE + 30000 * IN + 60 * OUT) && searchBudget.reservationMicroUsd - oneCall > FEE, { oneCall, reservation: searchBudget.reservationMicroUsd });
  const twoCalls = verifiedAiCharge(searchReceipt(2, { input_tokens: 30000, output_tokens: 60 }), searchBudget);
  check('the fee follows usage.server_tool_use.web_search_requests', twoCalls === oneCall + FEE);
  check('a search error result (HTTP 200, error object) is billed by its request count like any search', verifiedAiCharge(usageResponse({ content: [serverToolUse(0), searchError(0), textBlock('검색 실패')], usage: usage({ input_tokens: 3000, output_tokens: 20, server_tool_use: { web_search_requests: 1 } }) }), searchBudget) === Math.ceil(FEE + 3000 * IN + 20 * OUT));
  check('a searched receipt whose summed prompt passes 100k settles at the long-prompt rates (or keeps the whole reservation)', (() => {
    const amount = verifiedAiCharge(searchReceipt(2, { input_tokens: 120000, output_tokens: 10 }), searchBudget);
    return amount === null || amount === Math.ceil(2 * FEE + 120000 * LONG_IN + 10 * LONG_OUT);
  })());
  check('a paused search turn (pause_turn) settles at verified usage', verifiedAiCharge(searchReceipt(2, { input_tokens: 30000, output_tokens: 60 }, { stop_reason: 'pause_turn' }), searchBudget) === twoCalls);
  for (const [label, response, against = searchBudget] of [
    ['web_search_requests above max_uses', searchReceipt(3, { input_tokens: 100, output_tokens: 10 })],
    ['web_search_requests above max_uses 1', searchReceipt(2, { input_tokens: 100, output_tokens: 10 }), oneUse],
    ['missing usage', searchReceipt(1, {}, { usage: undefined })],
    ['negative search count', searchReceipt(1, { server_tool_use: { web_search_requests: -1 } })],
    ['input above reserved bound', searchReceipt(1, { input_tokens: searchBudget.billedInputTokenUpperBound + 1, output_tokens: 1 })],
    ['other model', searchReceipt(1, {}, { model: 'claude-sonnet-5' })], ['no stop_reason', searchReceipt(1, {}, { stop_reason: null })]
  ]) check('malformed searched receipt keeps the reservation: ' + label, verifiedAiCharge(response, against) === null);

  // ── Hosted search beside the app's custom tools ──────────────────────────────────────────────────
  {
    const functions = Array.from({ length: 10 }, (_, i) => fnTool(i));
    const mixedBody = { ...searchBody, tools: [searchTool, ...functions], tool_choice: { type: 'auto' } };
    const mixed = prepareAiBudget(mixedBody, searchOn);
    check('a search + custom tools body is admitted with max_uses 2 and low effort', mixed.body.tools.length === 11 && mixed.searchCalls === 2 && mixed.body.output_config.effort === 'low' && mixed.searchReserveMicroUsd > 0);
    check('the search tool may sit anywhere in the tool list', prepareAiBudget({ ...mixedBody, tools: [...functions, searchTool] }, searchOn).reservationMicroUsd === mixed.reservationMicroUsd);
    check('twelve custom tools beside search are admitted', prepareAiBudget({ ...mixedBody, tools: [searchTool, ...Array.from({ length: 12 }, (_, i) => fnTool(i))] }, searchOn).body.tools.length === 13);
    for (const [label, attempt, env] of [
      ['two search tools', { ...mixedBody, tools: [searchTool, searchTool, ...functions] }, searchOn],
      ['thirteen custom tools beside search', { ...mixedBody, tools: [searchTool, ...Array.from({ length: 13 }, (_, i) => fnTool(i))] }, searchOn],
      ['three searches', { ...mixedBody, tools: [{ ...searchTool, max_uses: 3 }, ...functions] }, searchOn],
      ['an over-size body', { ...mixedBody, messages: [{ role: 'user', content: 'x'.repeat(260000) }] }, searchOn],
      ['search disabled', mixedBody, {}]
    ]) rejects('a mixed body is refused: ' + label, () => prepareAiBudget(attempt, env));
    const highMixed = prepareAiBudget({ ...mixedBody, output_config: { effort: 'high' } }, searchOn);
    check('effort above medium is never dispatched beside search (clamped to low, reserved as low)', highMixed.body.output_config.effort === 'low' && highMixed.reservationMicroUsd === mixed.reservationMicroUsd);
    const searchOnly = prepareAiBudget({ ...mixedBody, tools: [searchTool] }, searchOn);
    const functionsOnly = prepareAiBudget({ ...mixedBody, tools: functions }, searchOn);
    const functionTokens = functions.length * 4096;
    check('mixed reservation >= search-only reservation + custom-tool definition tokens billed on every turn',
      mixed.reservationMicroUsd >= searchOnly.reservationMicroUsd + Math.floor(3 * functionTokens * IN)
        && mixed.inputTokenUpperBound === searchOnly.inputTokenUpperBound + functionTokens + (bytesOf(mixed.body) - bytesOf(searchOnly.body))
        && mixed.reservationMicroUsd > functionsOnly.reservationMicroUsd,
      { mixed: mixed.reservationMicroUsd, searchOnly: searchOnly.reservationMicroUsd, functionsOnly: functionsOnly.reservationMicroUsd });
    const mediumMixed = prepareAiBudget({ ...mixedBody, messages: [{ role: 'user', content: 'x'.repeat(150000) }], max_tokens: 16384, output_config: { effort: 'medium' } }, { ...searchOn, AI_MAX_OUTPUT_TOKENS: '16384' });
    for (const [label, b] of [['small', mixed], ['max-prompt medium', mediumMixed]]) {
      const turn = b.inputTokenUpperBound + 2 * CONTENT + b.body.max_tokens, long = turn > LONG_PROMPT;
      const worst = 2 * FEE + 3 * turn * (long ? LONG_IN : IN) + b.body.max_tokens * (long ? LONG_OUT : OUT);
      check('mixed reservation >= worst-case charge (two searches, three turns, every tool definition re-read) ' + label, b.reservationMicroUsd >= worst && b.billedInputTokenUpperBound === 3 * turn && b.longPromptPricing === long, { reservation: b.reservationMicroUsd, worst });
    }
    // A mixed receipt: one search, then two client tool calls that end the response (stop_reason tool_use).
    const mixedReceipt = usageResponse({ content: [serverToolUse(0), searchResult(0), cited, toolUse(1), toolUse(2)], stop_reason: 'tool_use', usage: usage({ input_tokens: 40000, output_tokens: 50, server_tool_use: { web_search_requests: 1 } }) });
    const mixedCharge = verifiedAiCharge(mixedReceipt, mixed);
    check('a mixed receipt (one search, two tool_use blocks) settles one fee plus usage', mixedCharge === Math.ceil(FEE + 40000 * (mixed.longPromptPricing ? LONG_IN : IN) + 50 * (mixed.longPromptPricing ? LONG_OUT : OUT)) && mixedCharge < mixed.reservationMicroUsd, { mixedCharge, long: mixed.longPromptPricing });
    const worstInput = mixed.longPromptPricing ? mixed.billedInputTokenUpperBound : Math.min(mixed.billedInputTokenUpperBound, LONG_PROMPT);
    const worstMixedCharge = verifiedAiCharge(usageResponse({ content: [serverToolUse(0), searchResult(0), serverToolUse(1), searchResult(1), toolUse(1)], stop_reason: 'tool_use', usage: usage({ input_tokens: worstInput, output_tokens: mixed.body.max_tokens, server_tool_use: { web_search_requests: 2 } }) }), mixed);
    check('a mixed receipt at the reserved bounds settles at or below the reservation', worstMixedCharge !== null && worstMixedCharge <= mixed.reservationMicroUsd, { worstMixedCharge, reservation: mixed.reservationMicroUsd });
    check('a mixed receipt with more searches than admitted keeps the reservation', verifiedAiCharge(usageResponse({ content: [toolUse(1)], stop_reason: 'tool_use', usage: usage({ input_tokens: 1, output_tokens: 1, server_tool_use: { web_search_requests: 3 } }) }), mixed) === null);
    check('a tool-only receipt of a mixed request settles without a search fee', verifiedAiCharge(usageResponse({ content: [toolUse(1)], stop_reason: 'tool_use', usage: usage({ input_tokens: 500, output_tokens: 20, server_tool_use: { web_search_requests: 0 } }) }), mixed) === Math.ceil(500 * (mixed.longPromptPricing ? LONG_IN : IN) + 20 * (mixed.longPromptPricing ? LONG_OUT : OUT)));
    if (process.env.AIO_BUDGET_NUMBERS) console.log(JSON.stringify({ text: budget.reservationMicroUsd, search: searchBudget.reservationMicroUsd, searchOnly: searchOnly.reservationMicroUsd, functionsOnly: functionsOnly.reservationMicroUsd, mixed: mixed.reservationMicroUsd, mediumMixed: mediumMixed.reservationMicroUsd }));
  }

  // ── Streamed receipts (SSE): message_start + message_delta (cumulative usage) + message_stop ──────
  {
    const settled = observe(streamOf());
    check('a complete stream rebuilds the receipt from message_start, message_delta and message_stop', settled?.id === 'msg_01Stream' && settled.stop_reason === 'end_turn' && settled.usage.input_tokens === 16 && verifiedAiCharge(settled, budget) === charge, settled);
    check('message_delta usage is cumulative: it replaces the start count instead of adding to it', observe(streamOf({ start: usage({ output_tokens: 3 }), final: { output_tokens: 8 } }))?.usage.output_tokens === 8);
    const fullDelta = observe(streamOf({ start: usage({ input_tokens: 2, output_tokens: 1 }), final: { input_tokens: 30000, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, output_tokens: 60, server_tool_use: { web_search_requests: 1 } } }));
    check('a searched stream settles from the final cumulative usage (input, output and search count)', verifiedAiCharge(fullDelta, searchBudget) === oneCall, fullDelta?.usage);
    check('CRLF framing settles like LF framing', verifiedAiCharge(observe(streamOf({ eol: '\r\n' })), budget) === charge);
    check('a dated model id in message_start settles', verifiedAiCharge(observe(streamOf({ model: 'claude-haiku-5-5-20261201' })), budget) === charge);
    for (const stop of ['tool_use', 'max_tokens', 'pause_turn', 'refusal']) check('a streamed ' + stop + ' settles at verified usage', verifiedAiCharge(observe(streamOf({ stop })), budget) === charge);
    const wire = streamOf();
    const withError = wire.replace(frame('message_stop', {}), frame('error', { error: { type: 'overloaded_error', message: 'Overloaded' } }));
    check('an error event mid-stream never settles', observe(withError) === null);
    check('an error event after message_stop never settles', observe(wire + frame('error', { error: { type: 'api_error', message: 'Internal' } })) === null);
    check('a stream without message_stop never settles', observe(streamOf({ tail: false })) === null);
    check('a stream that ends inside the message_stop frame never settles', observe(wire.slice(0, -2)) === null);
    check('message_stop without message_start never settles', observe(frame('message_delta', { delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 8 } }) + frame('message_stop', {})) === null);
    check('a second message_start never settles', observe(wire.replace(frame('message_stop', {}), streamOf())) === null);
    check('a message_delta after message_stop never settles', observe(wire + frame('message_delta', { delta: { stop_reason: 'end_turn' }, usage: { output_tokens: 1 } })) === null);
    check('a stream without a stop reason never settles', verifiedAiCharge(observe(frame('message_start', { message: { id: 'msg_x', type: 'message', role: 'assistant', model: AI_MODEL, content: [], stop_reason: null, usage: usage() } }) + frame('message_stop', {})), budget) === null);
    check('P1421 malformed SSE cannot settle', observe('data: {broken}\n\n') === null && observe(wire.replace('"type":"message_delta"', '"type":"message_delta",')) === null);
    check('a JSON receipt is the message itself', verifiedAiCharge(observe(JSON.stringify(usageResponse()), 'application/json'), budget) === charge && observe('{"type":"message"', 'application/json') === null);
    const oversizedObserver = createAiReceiptObserver('application/json'); oversizedObserver.push(new Uint8Array(2 * 1024 * 1024 + 1)); check('P1421 oversized JSON receipt keeps full reserve', oversizedObserver.finish() === null);
    const longStream = createAiReceiptObserver('text/event-stream'), encoder = new TextEncoder(), [head, tail] = [wire.slice(0, wire.indexOf('event: message_delta')), wire.slice(wire.indexOf('event: message_delta'))];
    longStream.push(encoder.encode(head));
    const deltaFrame = encoder.encode(frame('content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'x'.repeat(200) } }));
    for (let n = 0; n < 12000; n += 1) longStream.push(deltaFrame);
    longStream.push(encoder.encode(tail));
    const hugeStream = createAiReceiptObserver('text/event-stream'); hugeStream.push(new Uint8Array(32 * 1024 * 1024 + 1));
    check('a long streamed answer (>2 MB of text deltas) still settles; a stream over 32 MB keeps the reserve', verifiedAiCharge(longStream.finish(), budget) === charge && hugeStream.finish() === null);
  }

  const originalFetch = globalThis.fetch; let upstreamCalls = 0, lastRequest;
  let upstream = async () => Response.json(usageResponse());
  globalThis.fetch = async (url, init) => { if (String(url) !== AI_UPSTREAM_URL) throw new Error('unexpected external network fixture'); upstreamCalls++; lastRequest = { url: String(url), init }; return upstream(url, init); };
  try {
    check('P1421 missing key fails closed', (await worker.fetch(req(), {})).status === 503);
    const oldRoutes = await Promise.all([worker.fetch(req(body, { path: '/openai' }), {}), worker.fetch(req(body, { path: '/anthropic' }), {}), worker.fetch(req(body, { path: '/?anthropic=1' }), {})]);
    check('old AI routes answer 410 without an upstream call', oldRoutes.every(response => response.status === 410) && upstreamCalls === 0, oldRoutes.map(response => response.status));
    const fixture = harness(), before = upstreamCalls;
    const blocked = await Promise.all([worker.fetch(req(body, { origin: '' }), fixture.env), worker.fetch(req(body, { origin: '', headers: { 'X-AIO-Automation-Token': 'wrong' } }), fixture.env), worker.fetch(req(body, { origin: 'https://attacker.invalid', headers: { 'X-AIO-Automation-Token': TOKEN } }), fixture.env), worker.fetch(req(body, { origin: 'http://localhost:8892' }), fixture.env)]);
    check('P1421 bad automation and arbitrary Origin denied before spend', blocked.every(response => response.status === 403) && upstreamCalls === before);
    const noAutomation = harness(undefined, { AIO_AUTOMATION_TOKEN: undefined });
    check('P1421 unconfigured automation fails closed', (await worker.fetch(req(body, { origin: '', headers: { 'X-AIO-Automation-Token': TOKEN } }), noAutomation.env)).status === 403);
    const appAuth = harness(undefined, { AIO_APP_TOKEN: 'fixture-public-app-token' }), appBefore = upstreamCalls;
    const rejectedAppTokens = await Promise.all([worker.fetch(req(), appAuth.env), worker.fetch(req(body, { headers: { 'X-AIO-App-Token': 'invalid-token' } }), appAuth.env)]);
    check('P1421 configured app token rejects missing and invalid before reservation', rejectedAppTokens.every(response => response.status === 403) && upstreamCalls === appBefore && appAuth.saved() === undefined);
    const acceptedAppToken = await worker.fetch(req(body, { headers: { 'X-AIO-App-Token': 'fixture-public-app-token', 'cf-connecting-ip': '198.51.100.2' } }), appAuth.env); await acceptedAppToken.arrayBuffer();
    check('P1421 configured app token accepts the matching browser token', acceptedAppToken.status === 200 && appAuth.saved().days['claude:' + currentDay] === 1);
    const invalidShape = harness(), invalidShapeBefore = upstreamCalls;
    const invalidShapeResponse = await worker.fetch(req({ ...body, messages: [{ role: 'user', content: [thinkingBlock, textBlock()] }] }, { headers: { 'cf-connecting-ip': '198.51.100.12' } }), invalidShape.env);
    check('a refused shape answers 400 before any reservation or upstream call', invalidShapeResponse.status === 400 && upstreamCalls === invalidShapeBefore && invalidShape.saved() === undefined);
    // Browser AI needs no code, and /health reports none.
    const openHealth = await (await worker.fetch(req(undefined, { path: '/health', method: 'GET' }), fixture.env)).json();
    const stillGated = await worker.fetch(req(body, { headers: { 'cf-connecting-ip': '198.51.100.81' } }), harness(undefined, { AIO_FAMILY_CODES: 'fixture-left-over-secret-a1' }).env); await stillGated.arrayBuffer();
    check('v59.10 a left-over AIO_FAMILY_CODES secret is ignored and /health carries no family-code field',
      stillGated.status === 200 && !('familyCodeRequired' in openHealth.ai) && !('familyCodeAccepted' in openHealth.ai), { status: stillGated.status, ai: openHealth.ai });
    // Feedback is written without a code, bounded per connection a day, and read only with the operator token.
    const OPS = 'fixture-operator-token-' + 'y'.repeat(32);
    const notes = harness(undefined, { AIO_OPERATOR_TOKEN: OPS, RATE_LIMIT_FEEDBACK: { limit: async () => ({ success: true }) } });
    const note = (data, ip = '198.51.100.91') => req(data, { path: '/feedback', headers: { 'cf-connecting-ip': ip } });
    const [empty, saved] = [await worker.fetch(note({ text: '   ' }), notes.env), await worker.fetch(note({ text: '차트가 안 보여요 <b>', route: 'ticker/AAPL', version: 'v58.82' }), notes.env)];
    const statuses = [];
    for (let i = 1; i < 11; i += 1) statuses.push((await worker.fetch(note({ text: 'n' + i, route: 'bad route!' }), notes.env)).status);
    const otherConnection = await worker.fetch(note({ text: 'other' }, '198.51.100.92'), notes.env);
    const anonymousRead = await worker.fetch(req(undefined, { path: '/_ops/feedback', method: 'GET' }), notes.env);
    const ownerRead = await (await worker.fetch(req(undefined, { path: '/_ops/feedback', method: 'GET', headers: { 'X-AIO-Operator-Token': OPS } }), notes.env)).json();
    const newest = ownerRead.items?.[0], oldest = ownerRead.items?.at(-1);
    check('v59.10 feedback needs no code, refuses empty text, keeps 10 notes a connection a day and lets another connection write',
      empty.status === 400 && saved.status === 201 && statuses.slice(0, 9).every(status => status === 201) && statuses[9] === 429 && otherConnection.status === 201,
      { empty: empty.status, saved: saved.status, statuses, other: otherConnection.status });
    check('v59.10 only the operator token reads notes; a note keeps text, route and version, never the address',
      anonymousRead.status === 404 && ownerRead.items?.length === 11 && oldest.text === '차트가 안 보여요 <b>' && oldest.route === 'ticker/AAPL' && oldest.version === 'v58.82'
        && newest.text === 'other' && /^[0-9a-f]{8}$/.test(oldest.member) && oldest.member !== newest.member && !JSON.stringify(ownerRead).includes('198.51.100.9'), ownerRead);
    const errorFixture = harness(), keyedUpstream = upstream;
    upstream = async () => new Response(JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key sk-ant-api03-AbCdEf_gh-IjKl****WXYZ for organization 3f2a9c1e-1234-4abc-9def-0123456789ab' } }), { status: 401, headers: { 'content-type': 'application/json' } });
    const keyedError = await worker.fetch(req(body, { headers: { 'cf-connecting-ip': '198.51.100.71' } }), errorFixture.env), keyedErrorText = await keyedError.text();
    upstream = async () => new Response(JSON.stringify({ type: 'error', error: { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API.' } }), { status: 400, headers: { 'content-type': 'application/json' } });
    const creditError = await worker.fetch(req(body, { headers: { 'cf-connecting-ip': '198.51.100.72' } }), harness().env), creditErrorJson = await creditError.json();
    upstream = keyedUpstream;
    check('an upstream error body reaches the browser without key-shaped or organization-id tokens',
      keyedError.status === 401 && !/sk-ant-api03|AbCdEf|WXYZ|3f2a9c1e-1234/.test(keyedErrorText) && /authentication_error/.test(keyedErrorText), { status: keyedError.status, keyedErrorText });
    check('a used-up balance (400 invalid_request_error) passes through with its status and type', creditError.status === 400 && creditErrorJson.error?.type === 'invalid_request_error');
    const devPreflight = await worker.fetch(req(undefined, { origin: 'http://localhost:8891', method: 'OPTIONS' }), fixture.env);
    check('P1421 exact configured development origin preflight is echoed', devPreflight.status === 204 && devPreflight.headers.get('Access-Control-Allow-Origin') === 'http://localhost:8891');
    const allowedHeaders = devPreflight.headers.get('Access-Control-Allow-Headers') || '';
    check('P1421 browser preflight permits both idempotency headers without exposing automation header', /X-AIO-Idempotency-Key/.test(allowedHeaders) && /X-AIO-Request-Id/.test(allowedHeaders) && !/X-AIO-Automation-Token/.test(allowedHeaders));
    const nonUsFixture = harness(), nonUsAuthority = new AIOQuotaDurableObject({ ...nonUsFixture.state, id: { jurisdiction: 'eu' } }, nonUsFixture.env), nonUsBefore = upstreamCalls;
    const nonUsProxy = await nonUsAuthority.fetch(new Request('https://aio-quota.internal/proxy', { method: 'POST', body: JSON.stringify({ requestId: 'fixture-non-us', messageBody: body }) }));
    const nonUsUsage = await nonUsAuthority.fetch(new Request('https://aio-quota.internal/usage', { method: 'POST', body: JSON.stringify({ dayKey: 'claude:' + currentDay }) }));
    check('P1421 non-US authority rejects proxy and usage without upstream or ledger mutation', nonUsProxy.status === 503 && nonUsUsage.status === 503 && upstreamCalls === nonUsBefore && nonUsFixture.saved() === undefined);
    const doDirect = harness(), doBefore = upstreamCalls;
    const doOldField = await doDirect.durable.fetch(new Request('https://aio-quota.internal/proxy', { method: 'POST', body: JSON.stringify({ requestId: 'fixture-old-field', responseBody: body }) }));
    const doNew = await doDirect.durable.fetch(new Request('https://aio-quota.internal/proxy', { method: 'POST', body: JSON.stringify({ requestId: 'fixture-new-field', messageBody: body }) })); await doNew.arrayBuffer();
    check('the DO proxy reads the request from messageBody and refuses a payload without it before any spend',
      doOldField.status === 400 && doNew.status === 200 && doNew.headers.get('X-AIO-Upstream-Authority') === 'durable-object-us' && upstreamCalls === doBefore + 1 && doDirect.saved().months[currentMonth] === charge);
    const automation = await worker.fetch(req(body, { origin: '', headers: { 'X-AIO-Automation-Token': TOKEN } }), fixture.env); const automationJson = await automation.json();
    const sentHeaders = lastRequest.init.headers, sentBody = JSON.parse(lastRequest.init.body);
    check('P1421 automation shares DO; the key travels only in x-api-key with the pinned API version; redirects refused',
      automation.status === 200 && automationJson.content[0].text === 'ok' && fixture.name() === 'anthropic-authority-v1' && sentHeaders['x-api-key'] === 'fake-not-a-live-key'
        && sentHeaders['anthropic-version'] === AI_API_VERSION && AI_API_VERSION === '2026-10-21' && sentHeaders.Authorization === undefined && lastRequest.init.redirect === 'manual' && !JSON.stringify(lastRequest.init).includes(TOKEN)
        && automation.headers.get('X-AIO-Proxy') === 'cloudflare-worker-ai' && automation.headers.get('X-AIO-Max-Tokens') === '64');
    check('the dispatched body is the admitted body (model, max_tokens, effort stated) and nothing else', JSON.stringify(sentBody) === JSON.stringify(budget.body) && sentBody.output_config.effort === 'low');
    check('P1421 verified JSON settles atomically', fixture.saved().months[currentMonth] === charge && Object.values(fixture.saved().reservations)[0].settled === true);
    const browser = await worker.fetch(req(), fixture.env); await browser.arrayBuffer();
    // v60.99: one month ledger, two day buckets (Actions no longer share the browser's question count).
    check('P1421 v60.99 browser and Actions share the monthly ledger and count in separate day buckets', fixture.saved().months[currentMonth] === charge * 2
      && fixture.saved().days['claude:' + currentDay] === 1 && fixture.saved().days['auto:claude:' + currentDay] === 1, fixture.saved().days);
    const searchRace = harness(undefined, { AI_MONTHLY_BUDGET_USD: (searchBudget.reservationMicroUsd * 2 / 1000000).toFixed(6) });
    const searchRaceResponses = await Promise.all(Array.from({ length: 6 }, (_, i) => worker.fetch(req(searchBody, { origin: i % 2 ? '' : PROD,
      headers: { ...(i % 2 ? { 'X-AIO-Automation-Token': TOKEN } : {}), 'X-AIO-Idempotency-Key': 'search-race-' + i, 'cf-connecting-ip': '198.18.0.' + i } }), searchRace.env)));
    await Promise.all(searchRaceResponses.map(response => response.arrayBuffer()));
    check('P1608 mixed browser and automation searches atomically share one budget without per-user allowance', searchRaceResponses.filter(response => response.status === 200).length === 2 && searchRaceResponses.filter(response => response.status === 429).length === 4 && searchRace.saved().months[currentMonth] === verifiedAiCharge(usageResponse(), searchBudget) * 2);
    const searchOff = harness(undefined, { AI_WEB_SEARCH_ENABLED: 'false' }), searchOffCalls = upstreamCalls;
    check('P1608 disabled hosted search never spends', (await worker.fetch(req(searchBody), searchOff.env)).status === 400 && upstreamCalls === searchOffCalls && searchOff.saved() === undefined);
    const health = await worker.fetch(req(undefined, { path: '/health', method: 'GET' }), fixture.env), healthJson = await health.json();
    check('P1421 health reports readiness/provider and automation presence only', healthJson.ai?.ready === true && healthJson.ai.provider === 'anthropic' && healthJson.ai.model === 'claude-haiku-5-5' && healthJson.ai.automationConfigured === true && !JSON.stringify(healthJson).includes(TOKEN) && !JSON.stringify(healthJson).includes('fake-not-a-live-key') && !/monthlyReserved|monthlyBudget|monthlyPastSpendUnknown|usageMonthUtc|AI_MONTHLY_BUDGET_USD|AI_DAILY_CAP|anthropicDailyCap|aiDailyCap/.test(JSON.stringify(healthJson)));
    const malformedHealth = await worker.fetch(req(undefined, { path: '/health', method: 'GET' }), { ...fixture.env, AI_MONTHLY_BUDGET_USD: '21' });
    const deniedHealth = await worker.fetch(req(undefined, { path: '/health', method: 'GET' }), appAuth.env);
    const deniedHealthJson = await deniedHealth.json();
    const allowedHealth = await worker.fetch(req(undefined, { path: '/health', method: 'GET', headers: { 'X-AIO-App-Token': 'fixture-public-app-token' } }), appAuth.env);
    const allowedHealthJson = await allowedHealth.json();
    check('P1607 health separates server readiness from caller token acceptance without exposing credentials', deniedHealthJson.ai.ready && deniedHealthJson.ai.appTokenRequired && !deniedHealthJson.ai.appTokenAccepted && allowedHealthJson.ai.appTokenAccepted && !JSON.stringify(allowedHealthJson).includes('fixture-public-app-token'));
    check('P1607 P1608 health carries no relay block and reports enabled paid search truthfully', healthJson.relay === undefined && healthJson.ai.paidWebSearchEnabled === true);
    check('P1421 malformed budget cannot report ready', (await malformedHealth.json()).ai.ready === false);
    const limitedBefore = upstreamCalls;
    check('P1157/P1421 the RATE_LIMIT_AI binding refuses before cost', (await worker.fetch(req(), { ...fixture.env, RATE_LIMIT_AI: { limit: async () => ({ success: false }) } })).status === 429 && upstreamCalls === limitedBefore);
    check('P1421 Unicode byte limit before dispatch', (await worker.fetch(req({ ...body, messages: [{ role: 'user', content: '한'.repeat(75000) }] }), fixture.env)).status === 413);
    const declaredBefore = upstreamCalls;
    const declaredTooLarge = await worker.fetch(req(body, { headers: { 'Content-Length': '99999999999999999999999999999', 'cf-connecting-ip': '198.51.100.3' } }), fixture.env);
    const falseLength = await worker.fetch(req({ ...body, messages: [{ role: 'user', content: 'x'.repeat(210000) }] }, { headers: { 'Content-Length': '1', 'cf-connecting-ip': '198.51.100.4' } }), fixture.env);
    check('P1421 large declared length rejected early and false small length cannot bypass actual bytes', declaredTooLarge.status === 413 && falseLength.status === 413 && upstreamCalls === declaredBefore);
    let bodyChunks = 0, oversizedBodyCancelled = false;
    const oversizedBody = new ReadableStream({ pull(controller) { bodyChunks++; if (bodyChunks > 100) controller.close(); else controller.enqueue(new Uint8Array(8192).fill(120)); }, cancel() { oversizedBodyCancelled = true; } });
    const streamedRequest = new Request('https://worker.example' + AI_ROUTE_PATH, { method: 'POST', body: oversizedBody, duplex: 'half', headers: { Origin: PROD, 'cf-connecting-ip': '198.51.100.5' } });
    const oversizedStream = await worker.fetch(streamedRequest, fixture.env);
    check('P1421 headerless oversized request cancels at byte ceiling without reading entire stream', oversizedStream.status === 413 && oversizedBodyCancelled && bodyChunks < 100 && upstreamCalls === declaredBefore);
    check('P1353/P1421 missing atomic authority/legacy KV fails closed', (await worker.fetch(req(), { ANTHROPIC_API_KEY: 'fake', AIO_QUOTA: { get: async () => '0', put: async () => {} } })).status === 503);
    const zero = harness(undefined, { AI_MONTHLY_BUDGET_USD: '0' });
    check('P1421 zero monthly cap denies before upstream', (await worker.fetch(req(), zero.env)).status === 429);
    const duplicate = harness(), duplicateBefore = upstreamCalls;
    const duplicates = await Promise.all(Array.from({ length: 5 }, () => worker.fetch(req(body, { headers: { 'X-AIO-Idempotency-Key': 'same-identity-1234' } }), duplicate.env))); await Promise.all(duplicates.map(response => response.arrayBuffer()));
    check('P1353/P1421 idempotency spends once', upstreamCalls - duplicateBefore === 1 && duplicates.filter(response => response.status === 409).length === 4);
    const race = harness(undefined, { AI_MONTHLY_BUDGET_USD: (budget.reservationMicroUsd * 2 / 1000000).toFixed(6) }); upstream = async () => Response.json(usageResponse({ usage: undefined }));
    const raceResponses = await Promise.all(Array.from({ length: 10 }, (_, i) => worker.fetch(req(body, { headers: { 'X-AIO-Idempotency-Key': 'race-' + i + '-identity', 'cf-connecting-ip': '10.0.0.' + i } }), race.env))); await Promise.all(raceResponses.map(response => response.arrayBuffer()));
    check('P1421 concurrent reserve cannot exceed two priced attempts', raceResponses.filter(response => response.status === 200).length === 2 && race.saved().months[currentMonth] === budget.reservationMicroUsd * 2);
    const monthRestart = harness(race.saved(), { AI_MONTHLY_BUDGET_USD: race.env.AI_MONTHLY_BUDGET_USD }), monthRestartBefore = upstreamCalls;
    const exhaustedMonth = await worker.fetch(req(body, { headers: { 'cf-connecting-ip': '198.51.100.6' } }), monthRestart.env), exhaustedMonthJson = await exhaustedMonth.json();
    check('P1421 exhausted dollar cap survives storage/authority restart', exhaustedMonth.status === 429 && exhaustedMonthJson.error?.quotaReason === 'monthly-budget' && upstreamCalls === monthRestartBefore && monthRestart.saved().months[currentMonth] === budget.reservationMicroUsd * 2);
    const dailyRace = harness(undefined, { AI_DAILY_CAP: '3' }), dailyBefore = upstreamCalls; upstream = async () => Response.json(usageResponse());
    const dailyResponses = await Promise.all(Array.from({ length: 12 }, (_, i) => worker.fetch(req(body, { headers: { 'X-AIO-Idempotency-Key': 'daily-race-' + i, 'cf-connecting-ip': '10.0.1.' + i } }), dailyRace.env))); await Promise.all(dailyResponses.map(response => response.arrayBuffer()));
    check('P1421 concurrent daily admission permits at most configured three upstream attempts', upstreamCalls - dailyBefore === 3 && dailyResponses.filter(response => response.status === 200).length === 3 && dailyResponses.filter(response => response.status === 429).length === 9 && dailyRace.saved().days['claude:' + currentDay] === 3);
    const dayRestart = harness(dailyRace.saved(), { AI_DAILY_CAP: '3' }), dayRestartBefore = upstreamCalls;
    const exhaustedDay = await worker.fetch(req(body, { headers: { 'cf-connecting-ip': '198.51.100.7' } }), dayRestart.env), exhaustedDayJson = await exhaustedDay.json();
    check('P1421 exhausted daily cap survives storage/authority restart even after settlement', exhaustedDay.status === 429 && exhaustedDayJson.error?.quotaReason === 'daily-cap' && upstreamCalls === dayRestartBefore && dayRestart.saved().days['claude:' + currentDay] === 3 && dayRestart.saved().months[currentMonth] === charge * 3);
    const failing = harness(); upstream = async () => { throw new Error('fixture timeout'); }; const failed = await worker.fetch(req(), failing.env); await failed.arrayBuffer();
    check('P1353/P1421 network failure retains full reservation', failed.status === 502 && failing.saved().months[currentMonth] === budget.reservationMicroUsd && Object.values(failing.saved().reservations)[0].started === true);
    const badReceipt = harness(); upstream = async () => Response.json(usageResponse({ usage: usage({ input_tokens: 1, output_tokens: 999999 }) })); const invalidReceipt = await worker.fetch(req(), badReceipt.env); await invalidReceipt.arrayBuffer();
    check('P1421 impossible usage cannot replenish', badReceipt.saved().months[currentMonth] === budget.reservationMicroUsd);
    const searchOverUse = harness(); upstream = async () => Response.json(searchReceipt(3, { input_tokens: 100, output_tokens: 10 })); const overUse = await worker.fetch(req(searchBody, { headers: { 'cf-connecting-ip': '198.51.100.13' } }), searchOverUse.env); await overUse.arrayBuffer();
    check('an HTTP receipt reporting more searches than max_uses keeps the whole searched reservation', overUse.status === 200 && searchOverUse.saved().months[currentMonth] === searchBudget.reservationMicroUsd);
    const cachedReceipt = harness(); upstream = async () => Response.json(usageResponse({ usage: usage({ cache_read_input_tokens: 600, cache_creation_input_tokens: 1000 }) })); const cachedResponse = await worker.fetch(req(body, { headers: { 'cf-connecting-ip': '198.51.100.14' } }), cachedReceipt.env); await cachedResponse.arrayBuffer();
    check('an HTTP receipt with cache tokens settles at the worst cache rate', cachedReceipt.saved().months[currentMonth] === Math.ceil((16 + 600 + 2 * 1000) * IN + 8 * OUT));
    const prior = harness({ schemaVersion: 2, months: { [currentMonth]: 9000000 }, legacyUnknownMonths: {}, days: { ['claude:' + currentDay]: 4 }, reservations: {} }); upstream = async () => Response.json(usageResponse()); const migrated = await worker.fetch(req(), prior.env); await migrated.arrayBuffer();
    check('P1353/P1421 migration never resets prior spend history', prior.saved().months[currentMonth] === 9000000 + charge && prior.saved().days['claude:' + currentDay] === 5);
    const legacy = harness({ days: { ['claude:' + currentDay]: 4 }, reservations: {} });
    check('P1353/P1421 old unpriced month protected until rollover', (await worker.fetch(req(), legacy.env)).status === 429 && legacy.saved().legacyUnknownMonths[currentMonth] === true);
    // The owner's one-time statement of the blocked month's prior spend clears the flag; the cap still applies.
    const unknownMonth = { schemaVersion: 2, months: { [currentMonth]: 10000000 }, legacyUnknownMonths: { [currentMonth]: true }, days: {}, reservations: {} };
    const acknowledged = harness(structuredClone(unknownMonth), { AI_LEGACY_MONTH_ACK: `${currentMonth}:0` }); upstream = async () => Response.json(usageResponse());
    const ackResponse = await worker.fetch(req(undefined, { headers: { 'cf-connecting-ip': '198.51.100.33' } }), acknowledged.env); await ackResponse.arrayBuffer();
    check('P1433 owner acknowledgement clears the unknown month and the cap applies from the stated spend', ackResponse.status === 200 && acknowledged.saved().legacyUnknownMonths[currentMonth] === undefined && acknowledged.saved().months[currentMonth] === charge);
    const otherMonth = harness(structuredClone(unknownMonth), { AI_LEGACY_MONTH_ACK: '1999-01:0' });
    check('P1433 acknowledgement for another month is ignored', (await worker.fetch(req(undefined, { headers: { 'cf-connecting-ip': '198.51.100.33' } }), otherMonth.env)).status === 429 && otherMonth.saved().legacyUnknownMonths[currentMonth] === true);
    const overCap = harness(structuredClone(unknownMonth), { AI_LEGACY_MONTH_ACK: `${currentMonth}:20000000` });
    check('P1433 a stated spend at the cap still blocks', (await worker.fetch(req(undefined, { headers: { 'cf-connecting-ip': '198.51.100.33' } }), overCap.env)).status === 429);
    const paddedKey = harness(undefined, { ANTHROPIC_API_KEY: 'fake-not-a-live-key\n' }); let sentKey = null;
    upstream = async (_, init) => { sentKey = init.headers['x-api-key']; return Response.json(usageResponse()); };
    const padded = await worker.fetch(req(undefined, { headers: { 'cf-connecting-ip': '198.51.100.34' } }), paddedKey.env); await padded.arrayBuffer();
    check('P1433 a secret saved with a trailing newline is trimmed before the x-api-key header', padded.status === 200 && sentKey === 'fake-not-a-live-key');
    // Workers reject redirect:'error' (TypeError): the handler uses 'manual' and refuses any 3xx itself.
    const redirected = harness(); upstream = async () => new Response(null, { status: 302, headers: { location: 'https://attacker.example/' } });
    const redirectResponse = await worker.fetch(req(undefined, { headers: { 'cf-connecting-ip': '198.51.100.35' } }), redirected.env); await redirectResponse.arrayBuffer();
    check('P1433 an upstream redirect is refused, never followed with the key', redirectResponse.status === 502 && redirected.saved().months[currentMonth] === budget.reservationMicroUsd);
    const release = harness(), reserved = payload('fixture-before-start'); await release.durable.mutateQuota('reserve', reserved); await release.durable.mutateQuota('release', reserved);
    check('P1421 pre-dispatch cancellation may release', release.saved().months[currentMonth] === 0);
    const started = payload('fixture-started'); await release.durable.mutateQuota('reserve', started); await release.durable.mutateQuota('start', started); await release.durable.mutateQuota('release', started);
    check('P1421 dispatched attempts cannot release', release.saved().months[currentMonth] === 1000);
    await release.durable.mutateQuota('settle', { ...started, chargeMicroUsd: 7 }); await release.durable.mutateQuota('settle', { ...started, chargeMicroUsd: 1 });
    check('P1421 settlement idempotent without double refunds', release.saved().months[currentMonth] === 7);
    const invalidSettlement = payload('fixture-bad-charge'); await release.durable.mutateQuota('reserve', invalidSettlement); await release.durable.mutateQuota('start', invalidSettlement);
    for (const amount of [-1, 0, 1.1, 1001]) {
      let denied = false; try { await release.durable.mutateQuota('settle', { ...invalidSettlement, chargeMicroUsd: amount }); } catch { denied = true; }
      check('P1421 invalid settlement never replenishes ' + amount, denied && release.saved().months[currentMonth] === 1007);
    }
    const previousInstant = new Date(currentMonth + '-01T00:00:00Z'); previousInstant.setUTCDate(0); const previousDay = previousInstant.toISOString().slice(0, 10), previousMonth = previousDay.slice(0, 7);
    const lateKey = 'claude:' + previousDay + ':fixture-month-rollover';
    const rollover = harness({ schemaVersion: 2, months: { [previousMonth]: 1000, [currentMonth]: 50 }, legacyUnknownMonths: {}, days: {}, reservations: { [lateKey]: { createdAt: Date.now(), dayKey: 'claude:' + previousDay, monthKey: previousMonth, reservationMicroUsd: 1000, started: true } } });
    await rollover.durable.mutateQuota('settle', { dayKey: 'claude:' + previousDay, requestId: 'fixture-month-rollover', chargeMicroUsd: 7 });
    check('P1421 late receipt credits its original month only', rollover.saved().months[previousMonth] === 7 && rollover.saved().months[currentMonth] === 50);
    const expiredInstant = new Date(Date.now() - 150 * 24 * 60 * 60 * 1000), expiredDay = expiredInstant.toISOString().slice(0, 10), expiredMonth = expiredDay.slice(0, 7), expiredKey = 'claude:' + expiredDay + ':expired-attempt', freshKey = 'claude:' + currentDay + ':fresh-attempt';
    const pruning = harness({ schemaVersion: 2, months: { [expiredMonth]: 1000, [currentMonth]: 50 }, legacyUnknownMonths: {}, days: { ['claude:' + expiredDay]: 5, ['relay:fred:' + expiredDay]: 2, ['claude:' + currentDay]: 1 }, reservations: { [expiredKey]: { createdAt: expiredInstant.getTime(), dayKey: 'claude:' + expiredDay, monthKey: expiredMonth, reservationMicroUsd: 1000, started: true }, ['relay:fred:' + expiredDay + ':old']: expiredInstant.getTime(), [freshKey]: { createdAt: Date.now(), dayKey: 'claude:' + currentDay, monthKey: currentMonth, reservationMicroUsd: 50, started: true } } });
    await pruning.durable.mutateQuota('usage', { dayKey: 'claude:' + currentDay });
    check('P1421 expired day/relay/AI reservations and old month prune while current ledger remains', !Object.hasOwn(pruning.saved().days, 'claude:' + expiredDay) && !Object.hasOwn(pruning.saved().days, 'relay:fred:' + expiredDay) && !Object.hasOwn(pruning.saved().reservations, expiredKey) && !Object.hasOwn(pruning.saved().reservations, 'relay:fred:' + expiredDay + ':old') && !Object.hasOwn(pruning.saved().months, expiredMonth) && pruning.saved().months[currentMonth] === 50 && Object.hasOwn(pruning.saved().reservations, freshKey));
    // Ledger bound: the whole ledger is one storage value. Started/settled rows past the 3-day idempotency window
    // drop (their amounts already live in months); un-started rows keep the month-retention rule; totals never move.
    const bulkReservations = {}, bulkHour = 60 * 60 * 1000;
    for (let i = 0; i < 10000; i++) {
      const old = i < 5000, createdAt = Date.now() - (old ? 5 * 24 : 1) * bulkHour;
      bulkReservations['claude:' + currentDay + ':bulk-' + i] = { createdAt, dayKey: 'claude:' + currentDay, monthKey: currentMonth, reservationMicroUsd: 7, originalReservationMicroUsd: 900, started: true, settled: true };
    }
    bulkReservations['claude:' + currentDay + ':old-unstarted'] = { createdAt: Date.now() - 5 * 24 * bulkHour, dayKey: 'claude:' + currentDay, monthKey: currentMonth, reservationMicroUsd: 900, started: false };
    const bulkMonthTotal = 10000 * 7 + 900 + 123;
    const bulk = harness({ schemaVersion: 2, months: { [currentMonth]: bulkMonthTotal }, legacyUnknownMonths: {}, days: { ['claude:' + currentDay]: 10001 }, reservations: bulkReservations });
    await bulk.durable.mutateQuota('usage', { dayKey: 'claude:' + currentDay });
    const bulkSaved = bulk.saved(), bulkKeys = Object.keys(bulkSaved.reservations);
    check('ledger prune drops 10k-scale settled rows outside the idempotency window and keeps month totals', bulkKeys.length === 5001 && bulkKeys.every(key => !/:bulk-(?:[0-9]|[1-9][0-9]{1,2}|[1-4][0-9]{3})$/.test(key)) && Object.hasOwn(bulkSaved.reservations, 'claude:' + currentDay + ':old-unstarted') && bulkSaved.months[currentMonth] === bulkMonthTotal);
    const bulkReload = harness(bulkSaved);
    const bulkUsage = await bulkReload.durable.mutateQuota('usage', { dayKey: 'claude:' + currentDay });
    check('ledger prune keeps the reservation-sum <= month-total check satisfied on reload', bulkUsage.ok === true && bulkUsage.monthlyReservedMicroUsd === bulkMonthTotal);
    let failingPut = false; const flaky = harness();
    flaky.state.storage.put = async () => { if (failingPut) throw new Error('fixture storage failure'); return undefined; };
    await flaky.durable.mutateQuota('reserve', payload('flaky-ok'));
    failingPut = true; let flakyThrew = false;
    try { await flaky.durable.mutateQuota('reserve', payload('flaky-lost')); } catch { flakyThrew = true; }
    check('in-memory ledger cache is dropped after a failed save', flakyThrew && flaky.durable.loaded === false);
    const corrupt = harness({ schemaVersion: 2, months: {}, legacyUnknownMonths: {}, days: { ['claude:' + currentDay]: 1 }, reservations: {} });
    check('P1353/P1421 missing dollar ledger cannot silently reopen budget', (await worker.fetch(req(), corrupt.env)).status === 503);
    const privateEnv = { ...fixture.env, AIO_OPERATOR_TOKEN: TOKEN }, privateUsage = await worker.fetch(new Request('https://worker.example/_ops/ai-usage', { headers: { 'X-AIO-Operator-Token': TOKEN } }), privateEnv), privateJson = await privateUsage.json();
    check('P1312/P1421 private usage scopes browser and Actions together and names the provider', privateUsage.status === 200 && privateJson.aiDailyCap === 300 && privateJson.anthropicDailyCap === undefined && privateJson.provider === 'anthropic' && privateJson.model === AI_MODEL && privateJson.scope === 'all-AIO-browser-and-GitHub-Actions-through-shared-Worker' && !privateUsage.headers.has('Access-Control-Allow-Origin'));
    check('P1312/P1421 private usage undiscoverable without token', (await worker.fetch(new Request('https://worker.example/_ops/ai-usage'), privateEnv)).status === 404);
    const automationUsage = await worker.fetch(new Request('https://worker.example/_ops/ai-usage', { headers: { 'X-AIO-Automation-Token': TOKEN } }), fixture.env);
    const wrongAutomation = await worker.fetch(new Request('https://worker.example/_ops/ai-usage', { headers: { 'X-AIO-Automation-Token': 'wrong-fixture-token-' + 'x'.repeat(32) } }), fixture.env);
    check('v59.27 the automation token reads private usage without an operator secret; a wrong one stays undiscoverable', automationUsage.status === 200 && Number.isSafeInteger((await automationUsage.json()).monthlyBudgetMicroUsd) && wrongAutomation.status === 404);
    const wrongOperator = await worker.fetch(new Request('https://worker.example/_ops/ai-usage', { headers: { 'X-AIO-Operator-Token': 'wrong-fixture-token-' + 'x'.repeat(32) } }), privateEnv);
    const operatorPost = await worker.fetch(new Request('https://worker.example/_ops/ai-usage', { method: 'POST', headers: { 'X-AIO-Operator-Token': TOKEN } }), privateEnv);
    check('P1421 invalid operator secret and authorized non-GET requests rejected privately with no-store', wrongOperator.status === 404 && operatorPost.status === 405 && [wrongOperator, operatorPost, privateUsage].every(response => response.headers.get('Cache-Control') === 'no-store' && !response.headers.has('Access-Control-Allow-Origin')));
    // SSE through the Worker: bytes unchanged (7-byte chunks split UTF-8 and frames), the completed receipt settles.
    const chunked = text => () => { const encoded = new TextEncoder().encode(text); let position = 0; return new Response(new ReadableStream({ pull(controller) { if (position >= encoded.length) { controller.close(); return; } controller.enqueue(encoded.slice(position, position + 7)); position += 7; } }), { headers: { 'content-type': 'text/event-stream; charset=utf-8' } }); };
    const streamFixture = harness(), wire = streamOf({ eol: '\r\n' });
    upstream = async () => chunked(wire)();
    const streamed = await worker.fetch(req({ ...body, stream: true }), streamFixture.env), wireReceived = await streamed.text();
    check('P1421 SSE/UTF8 bytes unchanged and a completed stream settles', wireReceived === wire && streamFixture.saved().months[currentMonth] === charge);
    const streamedBudget = prepareAiBudget({ ...body, stream: true });
    for (const [label, text] of [['an error event', streamOf().replace(frame('message_stop', {}), frame('error', { error: { type: 'overloaded_error', message: 'Overloaded' } }))], ['no message_stop', streamOf({ tail: false })]]) {
      const kept = harness(); upstream = async () => chunked(text)();
      const response = await worker.fetch(req({ ...body, stream: true }, { headers: { 'cf-connecting-ip': '198.51.100.15' } }), kept.env), received = await response.text();
      check('a streamed answer with ' + label + ' reaches the caller unchanged and keeps the whole reservation', received === text && kept.saved().months[currentMonth] === streamedBudget.reservationMicroUsd);
    }
    const cancelledFixture = harness(); let upstreamAborted = false;
    upstream = async (_, init) => { init.signal.addEventListener('abort', () => { upstreamAborted = true; }); return new Response(new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode(streamOf({ tail: false }).split('event: content_block_delta')[0])); } }), { headers: { 'content-type': 'text/event-stream' } }); };
    const caller = new AbortController(), cancelled = await worker.fetch(req({ ...body, stream: true }, { signal: caller.signal }), cancelledFixture.env), reader = cancelled.body.getReader(); await reader.read(); await reader.cancel('fixture disconnect');
    check('P1353/P1421 stream cancel aborts upstream and retains reservation', upstreamAborted && cancelledFixture.saved().months[currentMonth] === streamedBudget.reservationMicroUsd);
    const timeoutFixture = harness(); const originalTimeout = globalThis.setTimeout; let deadlineAbort = false;
    globalThis.setTimeout = (callback, delay, ...args) => originalTimeout(callback, delay === 60000 ? 5 : delay, ...args);
    try {
      upstream = async (_, init) => { init.signal.addEventListener('abort', () => { deadlineAbort = true; }); return new Response(new ReadableStream({ start(controller) { controller.enqueue(new TextEncoder().encode(frame('message_start', { message: { id: 'msg_stall', type: 'message', role: 'assistant', model: AI_MODEL, content: [], usage: usage() } }))); } }), { headers: { 'content-type': 'text/event-stream' } }); };
      const stalled = await worker.fetch(req({ ...body, stream: true }), timeoutFixture.env); let rejected = false; try { await stalled.text(); } catch { rejected = true; }
      check('P1353/P1421 streaming deadline survives header arrival and retains reserve', rejected && deadlineAbort && timeoutFixture.saved().months[currentMonth] === streamedBudget.reservationMicroUsd);
    } finally { globalThis.setTimeout = originalTimeout; }
    const deadlineDelays = [];
    globalThis.setTimeout = (callback, delay, ...args) => { deadlineDelays.push(delay); return originalTimeout(callback, delay, ...args); };
    try {
      upstream = async () => Response.json(usageResponse());
      for (const [label, data, expected] of [['short low effort', body, 60000], ['search', { ...searchBody }, 120000], ['long answer', { ...body, max_tokens: 8000 }, 120000], ['medium effort', { ...body, output_config: { effort: 'medium' } }, 180000], ['high effort', { ...body, output_config: { effort: 'high' } }, 180000]]) {
        const deadlineFixture = harness(undefined, { AI_MAX_OUTPUT_TOKENS: '8000' }); deadlineDelays.length = 0;
        const response = await worker.fetch(req(data, { headers: { 'cf-connecting-ip': '198.51.100.40' } }), deadlineFixture.env); await response.arrayBuffer();
        const tiers = [60000, 120000, 180000];
        check('upstream deadline ' + label, deadlineDelays.includes(expected) && tiers.filter(tier => tier !== expected).every(tier => !deadlineDelays.includes(tier)), deadlineDelays);
      }
    } finally { globalThis.setTimeout = originalTimeout; }

    // ── Per-client daily AI cap, coarse budget state, budget-saver search removal ─────────────────
    upstream = async () => Response.json(usageResponse());
    const ip = (address, extra = {}) => ({ 'cf-connecting-ip': address, ...extra });
    {
      // A connection's reserved micro-USD per UTC day is capped at 1/20 of the month, so one spoofed browser caller inside
      // its question count cannot reserve the whole month. Settlement returns the unused part, so verified small answers keep passing.
      const spendBudget = (budget.reservationMicroUsd * 2 * 20 / 1000000).toFixed(6);
      const sendAs = async (fixture, address, key) => { const response = await worker.fetch(req(body, { headers: ip(address, key ? { 'X-AIO-Idempotency-Key': key } : {}) }), fixture.env); await response.arrayBuffer(); return response.status; };
      upstream = async () => Response.json(usageResponse({ usage: undefined }));
      const unsettled = harness(undefined, { AI_MONTHLY_BUDGET_USD: spendBudget });
      const unsettledStatuses = [];
      for (let i = 0; i < 3; i += 1) unsettledStatuses.push(await sendAs(unsettled, '203.0.113.70', 'spend-' + i));
      const otherConnection = await sendAs(unsettled, '203.0.113.71');
      upstream = async () => Response.json(usageResponse());
      const settled = harness(undefined, { AI_MONTHLY_BUDGET_USD: spendBudget });
      const settledStatuses = [];
      for (let i = 0; i < 4; i += 1) settledStatuses.push(await sendAs(settled, '203.0.113.72', 'settled-' + i));
      check('v58.20 one connection cannot reserve more than 1/20 of the month per UTC day; settled answers refund the unused part',
        unsettledStatuses.join() === '200,200,429' && otherConnection === 200 && settledStatuses.every((status) => status === 200),
        { unsettledStatuses, otherConnection, settledStatuses });
      // A household shares one address; a searched answer that would pass the share while others are still in flight is
      // admitted as its no-search variant when that fits, and refused (marked spend-limited) only when it does not.
      const house = harness(), houseKey = 'c'.repeat(32), asHouse = (id, amount, saver) => ({ ...payload(id, amount, 20000000), clientKey: houseKey, clientCap: 150, ...(saver ? { saverReservationMicroUsd: saver } : {}) });
      const first = await house.durable.mutateQuota('reserve', asHouse('house-1', 600000));
      const second = await house.durable.mutateQuota('reserve', asHouse('house-2', 600000, 100000));
      const third = await house.durable.mutateQuota('reserve', asHouse('house-3', 600000, 400000));
      check('v58.82 shared-address searched answer over the spend share falls back to no search, then refuses as spend-limited',
        first.reserved === true && second.reserved === true && second.budgetSaverApplied === true && third.reserved === false && third.clientSpendLimited === true
          && house.saved().clientSpend['claude:' + currentDay][houseKey] === 700000,
        { first, second, third });
    }
    const clientCap = harness(undefined, { AI_PER_CLIENT_DAILY_CAP: '3' }), clientCapBefore = upstreamCalls;
    const clientRace = await Promise.all(Array.from({ length: 6 }, (_, i) => worker.fetch(req(body, { headers: ip('203.0.113.9', { 'X-AIO-Idempotency-Key': 'client-race-' + i }) }), clientCap.env)));
    const clientRaceJson = await Promise.all(clientRace.map(response => response.status === 429 ? response.json() : response.arrayBuffer().then(() => null)));
    const deniedClient = clientRace.find(response => response.status === 429), deniedClientJson = clientRaceJson.find(Boolean);
    check('P1759 concurrent admits from one connection stop exactly at the per-client cap inside the ledger transaction',
      clientRace.filter(response => response.status === 200).length === 3 && clientRace.filter(response => response.status === 429).length === 3 && upstreamCalls - clientCapBefore === 3);
    const retryAfter = Number(deniedClient?.headers.get('Retry-After'));
    check('P1759 client cap returns 429 JSON code client-daily-cap with Retry-After to the next UTC day',
      deniedClientJson?.error?.code === 'client-daily-cap' && deniedClientJson.error.quotaReason === 'client-daily-cap' && Number.isInteger(retryAfter) && retryAfter >= 1 && retryAfter <= 86400
      && deniedClientJson.error.retryAfterSeconds === retryAfter && deniedClientJson.error.resetAt === new Date(Date.parse(currentDay + 'T00:00:00Z') + 86400000).toISOString()
      && /UTC 자정/.test(deniedClientJson.error.message) && deniedClient.headers.get('X-AIO-Client-Remaining') === '0', deniedClientJson);
    const admittedClient = clientRace.find(response => response.status === 200);
    check('P1759 admitted browser responses expose limit/remaining/budget headers to CORS readers',
      admittedClient.headers.get('X-AIO-Client-Limit') === '3' && /^[0-2]$/.test(admittedClient.headers.get('X-AIO-Client-Remaining') || '') && admittedClient.headers.get('X-AIO-Budget-State') === 'ok'
      && admittedClient.headers.get('X-AIO-Budget-Saver') === '0' && /X-AIO-Client-Remaining/.test(admittedClient.headers.get('Access-Control-Expose-Headers') || '') && /Retry-After/.test(admittedClient.headers.get('Access-Control-Expose-Headers') || ''));
    const otherClient = await worker.fetch(req(body, { headers: ip('203.0.113.10') }), clientCap.env); await otherClient.arrayBuffer();
    const automationAfterCap = await worker.fetch(req(body, { origin: '', headers: ip('203.0.113.9', { 'X-AIO-Automation-Token': TOKEN }) }), clientCap.env); await automationAfterCap.arrayBuffer();
    check('P1759 one capped connection never blocks another connection or authenticated Actions (global cap stays the authority)',
      otherClient.status === 200 && otherClient.headers.get('X-AIO-Client-Remaining') === '2' && automationAfterCap.status === 200 && !automationAfterCap.headers.has('X-AIO-Client-Limit')
      && clientCap.saved().days['claude:' + currentDay] === 4 && clientCap.saved().days['auto:claude:' + currentDay] === 1);
    const clientLedger = clientCap.saved().clients['claude:' + currentDay], clientLedgerText = JSON.stringify(clientCap.saved());
    check('P1759 ledger stores only HMAC client keys, never raw addresses', Object.keys(clientLedger).length === 2 && Object.keys(clientLedger).every(key => /^[0-9a-f]{32}$/.test(key))
      && Object.values(clientLedger).sort().join(',') === '1,3' && !clientLedgerText.includes('203.0.113'));
    const retryCap = harness(undefined, { AI_PER_CLIENT_DAILY_CAP: '1' }), retrySend = async (key, address = '203.0.113.20') => { const response = await worker.fetch(req(body, { headers: ip(address, { 'X-AIO-Idempotency-Key': key }) }), retryCap.env); await response.arrayBuffer(); return response.status; };
    const retryStatuses = [await retrySend('question-one'), await retrySend('question-one:retry1'), await retrySend('question-one:retry2'), await retrySend('question-one:retry3'), await retrySend('question-two'), await retrySend('question-three', '203.0.113.21'), await retrySend('question-three:retry1')];
    check('v57.61 retries of one counted question do not spend the connection daily questions; other ids and connections still do', retryStatuses.join(',') === '200,200,200,429,429,200,429'
      && Object.values(retryCap.saved().clients['claude:' + currentDay]).join(',') === '1,1' && retryCap.saved().days['claude:' + currentDay] === 4, retryStatuses);
    const waiverCap = harness(undefined, { AI_PER_CLIENT_DAILY_CAP: '30', AI_FREE_RETRIES_PER_DAY: '3' }), waiverSend = async (key) => { const response = await worker.fetch(req(body, { headers: ip('203.0.113.30', { 'X-AIO-Idempotency-Key': key }) }), waiverCap.env); await response.arrayBuffer(); return response.status; };
    const waiverStatuses = []; for (let n = 0; n < 4; n += 1) for (const suffix of ['', ':retry1', ':retry2']) waiverStatuses.push(await waiverSend(`waiver-${n}${suffix}`));
    check('v57.61 free retries are bounded per connection-day, so invented retry keys cannot multiply the per-client cap',
      waiverStatuses.every((status) => status === 200) && Object.values(waiverCap.saved().clients['claude:' + currentDay]).join(',') === '9' && Object.values(waiverCap.saved().retryWaivers['claude:' + currentDay]).join(',') === '3', waiverStatuses);
    const toolCap = harness(undefined, { AI_PER_CLIENT_DAILY_CAP: '1', AI_DAILY_CAP: '2' }), toolSend = async (key, address = '203.0.113.40') => { const response = await worker.fetch(req(body, { headers: ip(address, { 'X-AIO-Idempotency-Key': key }) }), toolCap.env); await response.arrayBuffer(); return response.status; };
    // Every tail of the closed set, at most 4 per attempt (the most one tool session sends: :r1, :r2, then :plain or a :w1).
    const toolKeys = ['tool-question', 'tool-question:r1', 'tool-question:r2', 'tool-question:r2:w1', 'tool-question:plain:w1', 'tool-question:retry1:r1', 'tool-question:retry1:plain', 'tool-question:retry1:w1', 'tool-question:retry2:r2:w1'];
    const toolStatuses = []; for (const key of toolKeys) toolStatuses.push(await toolSend(key));
    const toolLedger = toolCap.saved(), toolDay = 'claude:' + currentDay, toolRows = toolKeys.slice(1).map((key) => toolLedger.reservations[`${toolDay}:client:${key}`]);
    check('v60.42 tool rounds, the fallback and the rewrite of one counted question count neither the connection nor the day question cap, but still reserve money and the connection spend',
      toolStatuses.every((status) => status === 200) && Object.values(toolLedger.clients[toolDay]).join(',') === '1' && toolLedger.days[toolDay] === 1
      && toolRows.every((row) => row?.dayWaived === true && !row.clientKey && /^[0-9a-f]{32}$/.test(row.spendKey || '') && row.reservationMicroUsd > 0), toolStatuses);
    // v60.99: continuations are bounded. A 5th continuation of one attempt is not a real tool session, so it counts as a
    // question (refused here by the connection's 1-question cap); the day's continuations have their own ceiling (4 x cap).
    const fifthContinuation = await toolSend('tool-question:plain');
    check('v60.99 a 5th continuation of one attempt counts as a question, and continuations count under their own day counter',
      fifthContinuation === 429 && toolCap.saved().days['cont:' + toolDay] === 8 && toolCap.saved().days[toolDay] === 1, { fifthContinuation, days: toolCap.saved().days });
    {
      const ceiling = harness(undefined, { AI_PER_CLIENT_DAILY_CAP: '1', AI_DAILY_CAP: '1' });
      const send = async (key) => { const response = await worker.fetch(req(body, { headers: ip('203.0.113.45', { 'X-AIO-Idempotency-Key': key }) }), ceiling.env); const json = response.status === 429 ? await response.json() : (await response.arrayBuffer(), null); return [response.status, json?.error?.code || '']; };
      const statuses = []; for (const key of ['ceiling-q', 'ceiling-q:r1', 'ceiling-q:r2', 'ceiling-q:r2:w1', 'ceiling-q:plain:w1', 'ceiling-q:retry1:r1']) statuses.push(await send(key));
      check('v60.99 the day continuation ceiling (4 x AI_DAILY_CAP) holds: past it a continuation counts as a question and meets the day cap',
        statuses.slice(0, 5).every(([status]) => status === 200) && statuses[5][0] === 429 && statuses[5][1] === 'daily-cap' && ceiling.saved().days['cont:claude:' + currentDay] === 4, statuses);
    }
    const inventedStatuses = []; for (const key of ['tool-question:r3', 'tool-question:w2', 'tool-question:w1:r1', 'tool-question:r1:r2', 'tool-question:tool']) inventedStatuses.push(await toolSend(key));
    const toolOtherConnection = await toolSend('tool-question:r1:w1', '203.0.113.41');
    check('v60.42 an invented continuation suffix or another connection reusing the id still counts as a question',
      inventedStatuses.every((status) => status === 429) && toolOtherConnection === 200 && toolCap.saved().days[toolDay] === 2
      && !toolCap.saved().reservations[`${toolDay}:client:tool-question:r1:w1`]?.dayWaived, { inventedStatuses, toolOtherConnection });
    const keyEnv = { ANTHROPIC_API_KEY: 'fake-not-a-live-key' };
    const [keyToday, keyTomorrow, keySame64, keyOther64, keySalted] = await Promise.all([
      deriveClientKey(keyEnv, '2001:db8:1:2::1', '2026-10-14'), deriveClientKey(keyEnv, '2001:db8:1:2::1', '2026-10-15'),
      deriveClientKey(keyEnv, '2001:0db8:0001:0002:ffff:0:0:5', '2026-10-14'), deriveClientKey(keyEnv, '2001:db8:1:3::1', '2026-10-14'),
      deriveClientKey({ ...keyEnv, AI_CLIENT_KEY_SALT: 'separate-salt' }, '2001:db8:1:2::1', '2026-10-14')]);
    check('P1759 client key rotates daily, groups IPv6 by /64 and depends on the secret salt (ANTHROPIC_API_KEY when unsalted)', keyToday !== keyTomorrow && keyToday === keySame64 && keyToday !== keyOther64 && keyToday !== keySalted && /^[0-9a-f]{32}$/.test(keyToday)
      && await deriveClientKey({}, '2001:db8:1:2::1', '2026-10-14') === null);
    const v6 = harness(undefined, { AI_PER_CLIENT_DAILY_CAP: '2' });
    const v6Responses = [];
    for (const address of ['2001:db8:9:9::1', '2001:db8:9:9::2', '2001:db8:9:9:abcd::3', '2001:db8:9:a::1']) { const response = await worker.fetch(req(body, { headers: ip(address) }), v6.env); await response.arrayBuffer(); v6Responses.push(response.status); }
    check('P1759 rotating addresses inside one IPv6 /64 cannot mint new allowances', v6Responses.join(',') === '200,200,429,200', v6Responses);
    const clamp = harness(undefined, { AI_DAILY_CAP: '2', AI_PER_CLIENT_DAILY_CAP: '40' }), clamped = await worker.fetch(req(body, { headers: ip('198.51.100.60') }), clamp.env); await clamped.arrayBuffer();
    check('P1759 per-client cap is clamped to the global day cap', clamped.headers.get('X-AIO-Client-Limit') === '2');
    for (const value of ['0', '1001', '4.5', 'x']) {
      const invalid = harness(undefined, { AI_PER_CLIENT_DAILY_CAP: value }), invalidBefore = upstreamCalls;
      const invalidResponse = await worker.fetch(req(body, { headers: ip('198.51.100.61') }), invalid.env);
      const invalidHealth = await (await worker.fetch(req(undefined, { path: '/health', method: 'GET' }), invalid.env)).json();
      check('P1759 out-of-range AI_PER_CLIENT_DAILY_CAP fails closed and reports not ready ' + value, invalidResponse.status === 503 && upstreamCalls === invalidBefore && invalidHealth.ai.ready === false && invalidHealth.ai.configurationValid === false);
    }
    // Ledger-level: release returns the question, day rollover prunes, malformed map resets, bucket bound.
    const ledger = harness(), clientKeyA = 'a'.repeat(32), withClient = id => ({ ...payload(id), clientKey: clientKeyA, clientCap: 2 });
    await ledger.durable.mutateQuota('reserve', withClient('client-release-1'));
    await ledger.durable.mutateQuota('release', withClient('client-release-1'));
    const afterRelease = structuredClone(ledger.saved().clients['claude:' + currentDay] || {});
    await ledger.durable.mutateQuota('reserve', withClient('client-release-2')); await ledger.durable.mutateQuota('start', withClient('client-release-2')); await ledger.durable.mutateQuota('release', withClient('client-release-2'));
    check('P1759 pre-dispatch release returns the question; a dispatched attempt keeps it', afterRelease[clientKeyA] === undefined && ledger.saved().clients['claude:' + currentDay][clientKeyA] === 1);
    let badKeyRejected = false; try { await ledger.durable.mutateQuota('reserve', { ...payload('client-bad-key'), clientKey: '203.0.113.9' }); } catch { badKeyRejected = true; }
    check('P1759 the ledger refuses anything but a hashed client key', badKeyRejected && !JSON.stringify(ledger.saved()).includes('203.0.113.9'));
    const yesterday = new Date(Date.parse(currentDay + 'T00:00:00Z') - 86400000).toISOString().slice(0, 10);
    const rolled = harness({ schemaVersion: 2, months: { [currentMonth]: 0 }, legacyUnknownMonths: {}, days: {}, reservations: {}, clients: { ['claude:' + yesterday]: { [clientKeyA]: 2 } } });
    const rolledReserve = await rolled.durable.mutateQuota('reserve', withClient('client-rollover'));
    check('P1759 per-client counts expire at the UTC day boundary (yesterday pruned, today admitted)', rolledReserve.reserved === true && rolledReserve.clientRemaining === 1
      && !Object.hasOwn(rolled.saved().clients, 'claude:' + yesterday) && rolled.saved().clients['claude:' + currentDay][clientKeyA] === 1);
    const malformedClients = harness({ schemaVersion: 2, months: { [currentMonth]: 0 }, legacyUnknownMonths: {}, days: {}, reservations: {}, clients: { ['claude:' + currentDay]: { 'raw-ip': 'x' } } });
    const malformedReserve = await malformedClients.durable.mutateQuota('reserve', withClient('client-malformed'));
    check('P1759 malformed client map resets instead of bricking AI', malformedReserve.reserved === true && Object.keys(malformedClients.saved().clients['claude:' + currentDay]).join() === clientKeyA);
    const fullBucket = {}; for (let i = 0; i < 2000; i++) fullBucket[i.toString(16).padStart(32, '0')] = 1;
    const bounded = harness({ schemaVersion: 2, months: { [currentMonth]: 0 }, legacyUnknownMonths: {}, days: {}, reservations: {}, clients: { ['claude:' + currentDay]: fullBucket } });
    const boundedNew = await bounded.durable.mutateQuota('reserve', withClient('client-bound-new'));
    const boundedOld = await bounded.durable.mutateQuota('reserve', { ...payload('client-bound-old'), clientKey: '0'.repeat(32), clientCap: 2 });
    check('P1759 client map is bounded: a new key past the ceiling fails closed, a known key still counts', boundedNew.reserved === false && boundedNew.reason === 'client-daily-cap' && boundedOld.reserved === true
      && Object.keys(bounded.saved().clients['claude:' + currentDay]).length === 2000);
    // Budget state and server-side search removal.
    const monthCap = 1000000, lowSpent = 850000, exhaustedSpent = monthCap - 100;
    const ledgerAt = spent => ({ schemaVersion: 2, months: { [currentMonth]: spent }, legacyUnknownMonths: {}, days: {}, reservations: {} });
    const okSearch = harness(ledgerAt(0), { AI_MONTHLY_BUDGET_USD: '1' }); lastRequest = null;
    const okSearchResponse = await worker.fetch(req(searchBody, { headers: ip('198.51.100.70') }), okSearch.env); await okSearchResponse.arrayBuffer();
    check('P1759 healthy month keeps hosted search and says so', okSearchResponse.status === 200 && JSON.parse(lastRequest.init.body).tools?.[0]?.type === WEB_SEARCH_TOOL_TYPE && okSearchResponse.headers.get('X-AIO-Budget-State') === 'ok' && !okSearchResponse.headers.has('X-AIO-Web-Search-Removed')
      && okSearch.saved().months[currentMonth] === verifiedAiCharge(usageResponse(), searchBudget) && Object.values(okSearch.saved().reservations)[0].originalReservationMicroUsd === searchBudget.reservationMicroUsd);
    const lowSearch = harness(ledgerAt(lowSpent), { AI_MONTHLY_BUDGET_USD: '1' }); lastRequest = null;
    const lowSearchResponse = await worker.fetch(req(searchBody, { headers: ip('198.51.100.71') }), lowSearch.env); await lowSearchResponse.arrayBuffer();
    const lowSent = JSON.parse(lastRequest.init.body);
    check('P1759 below 20% of the month the Worker removes hosted search from new requests and flags it in system',
      lowSearchResponse.status === 200 && lowSent.tools === undefined && lowSent.tool_choice === undefined && /^fixture system\n\[예산 절약 모드\]/.test(lowSent.system) && lowSent.instructions === undefined
      && lowSearchResponse.headers.get('X-AIO-Budget-State') === 'low' && lowSearchResponse.headers.get('X-AIO-Budget-Saver') === '1' && lowSearchResponse.headers.get('X-AIO-Web-Search-Removed') === '1', lowSent);
    check('P1759 the saver request is reserved and settled at its no-search price inside the same ledger', lowSearch.saved().months[currentMonth] > lowSpent && lowSearch.saved().months[currentMonth] < lowSpent + searchBudget.searchReserveMicroUsd
      && Object.values(lowSearch.saved().reservations)[0].settled === true);
    // The saver removes the fee-bearing web search only; the app's data tools (no provider fee) stay, reserved at their
    // per-definition token bound inside the cheaper no-search price.
    const saverFns = Array.from({ length: 12 }, (_, i) => ({ name: 'data' + i, description: 'fixture data tool ' + i, input_schema: { type: 'object', properties: {}, additionalProperties: false }, strict: true }));
    const mixedSaverBody = { ...searchBody, tools: [searchTool, ...saverFns], tool_choice: { type: 'auto', disable_parallel_tool_use: false } };
    const mixedSaverBudget = prepareAiBudget(mixedSaverBody, harness().env);
    const lowMixed = harness(ledgerAt(lowSpent), { AI_MONTHLY_BUDGET_USD: '1' }); lastRequest = null;
    const lowMixedResponse = await worker.fetch(req(mixedSaverBody, { headers: ip('198.51.100.75') }), lowMixed.env); await lowMixedResponse.arrayBuffer();
    const lowMixedSent = JSON.parse(lastRequest.init.body);
    const plainFnBudget = prepareAiBudget({ ...body, tools: saverFns, tool_choice: { type: 'auto', disable_parallel_tool_use: false } }, harness().env);
    check('the saver keeps the twelve data tools and an auto choice and drops only the web search tool',
      lowMixedResponse.status === 200 && lowMixedSent.tools?.length === 12 && lowMixedSent.tools.every(tool => tool.type === undefined && tool.input_schema)
      && lowMixedSent.tool_choice?.type === 'auto' && lowMixedSent.tool_choice.disable_parallel_tool_use === false && /예산 절약 모드/.test(lowMixedSent.system) && lowMixedResponse.headers.get('X-AIO-Web-Search-Removed') === '1',
      { status: lowMixedResponse.status, tools: lowMixedSent.tools?.map(tool => tool.name), choice: lowMixedSent.tool_choice });
    const lowMixedReserved = Object.values(lowMixed.saved().reservations)[0]?.originalReservationMicroUsd;
    check('the saver with data tools is reserved at the tools-only price, below the searched price',
      Number.isSafeInteger(lowMixedReserved) && lowMixedReserved < mixedSaverBudget.reservationMicroUsd && lowMixedReserved >= plainFnBudget.reservationMicroUsd,
      { reserved: lowMixedReserved, searched: mixedSaverBudget.reservationMicroUsd, functionsOnly: plainFnBudget.reservationMicroUsd });
    for (const [label, choice, kept] of [['any', { type: 'any' }, false], ['the search tool by name', { type: 'tool', name: 'web_search' }, false], ['a data tool by name', { type: 'tool', name: 'data3' }, true], ['none', { type: 'none' }, true]]) {
      const forced = harness(ledgerAt(lowSpent), { AI_MONTHLY_BUDGET_USD: '1' }); lastRequest = null;
      const forcedResponse = await worker.fetch(req({ ...mixedSaverBody, tool_choice: choice }, { headers: ip('198.51.100.76') }), forced.env); await forcedResponse.arrayBuffer();
      const forcedSent = JSON.parse(lastRequest.init.body);
      check('the saver ' + (kept ? 'keeps' : 'drops') + ' a tool choice of ' + label, forcedResponse.status === 200 && forcedSent.tools?.length === 12 && (kept ? JSON.stringify(forcedSent.tool_choice) === JSON.stringify(choice) : forcedSent.tool_choice === undefined), forcedSent.tool_choice);
    }
    const lowPlain = await worker.fetch(req(body, { headers: ip('198.51.100.72') }), lowSearch.env); await lowPlain.arrayBuffer();
    check('P1759 plain requests in a low month are admitted and carry the saver flag without a removal marker', lowPlain.status === 200 && lowPlain.headers.get('X-AIO-Budget-Saver') === '1' && !lowPlain.headers.has('X-AIO-Web-Search-Removed'));
    const exhausted = harness(ledgerAt(exhaustedSpent), { AI_MONTHLY_BUDGET_USD: '1' }), exhaustedBefore = upstreamCalls;
    const exhaustedResponse = await worker.fetch(req(searchBody, { headers: ip('198.51.100.73') }), exhausted.env), exhaustedJson = await exhaustedResponse.json();
    check('P1759 exhausted month denies before upstream with budget-state header and no Retry-After', exhaustedResponse.status === 429 && exhaustedJson.error.code === 'monthly-budget' && exhaustedResponse.headers.get('X-AIO-Budget-State') === 'exhausted' && !exhaustedResponse.headers.has('Retry-After') && upstreamCalls === exhaustedBefore, { status: exhaustedResponse.status, json: exhaustedJson, state: exhaustedResponse.headers.get('X-AIO-Budget-State'), ra: exhaustedResponse.headers.get('Retry-After') });
    // Target mode keeps the ledger and state but never refuses or strips search.
    const overTarget = harness(ledgerAt(monthCap + 5000), { AI_MONTHLY_BUDGET_USD: '1', AI_MONTHLY_BUDGET_MODE: 'target' }); lastRequest = null;
    const overTargetResponse = await worker.fetch(req(searchBody, { headers: ip('198.51.100.74') }), overTarget.env); await overTargetResponse.arrayBuffer();
    check('v59.27 a month past its target still answers with hosted search and records the spend',
      overTargetResponse.status === 200 && JSON.parse(lastRequest.init.body).tools?.[0]?.type === WEB_SEARCH_TOOL_TYPE && !overTargetResponse.headers.has('X-AIO-Web-Search-Removed')
      && overTargetResponse.headers.get('X-AIO-Budget-State') === 'exhausted' && overTargetResponse.headers.get('X-AIO-Budget-Saver') === '0'
      && overTarget.saved().months[currentMonth] > monthCap + 5000, { status: overTargetResponse.status, state: overTargetResponse.headers.get('X-AIO-Budget-State') });
    const overTargetHealth = await (await worker.fetch(req(undefined, { path: '/health', method: 'GET', headers: ip('198.51.100.74') }), overTarget.env)).json();
    check('v59.27 target-mode health keeps search available and names the mode without amounts',
      overTargetHealth.ai.budgetMode === 'target' && overTargetHealth.ai.budgetSaver.active === false && overTargetHealth.ai.webSearchAvailable === true && !/MicroUsd|monthlyBudget/.test(JSON.stringify(overTargetHealth)), overTargetHealth.ai);
    // /health: coarse state + caller's own remaining questions; no amounts.
    const healthOf = async (fixture, address) => (await worker.fetch(req(undefined, { path: '/health', method: 'GET', headers: ip(address) }), fixture.env)).json();
    const okHealth = await healthOf(okSearch, '198.51.100.70'), lowHealth = await healthOf(lowSearch, '198.51.100.71'), exhaustedHealth = await healthOf(exhausted, '198.51.100.73');
    const capHealth = await healthOf(clientCap, '203.0.113.9'), freshHealth = await healthOf(clientCap, '203.0.113.11');
    check('P1759 health reports coarse budgetState and the matching saver label/web-search availability',
      okHealth.ai.budgetState === 'ok' && okHealth.ai.budgetSaver.active === false && okHealth.ai.webSearchAvailable === true
      && lowHealth.ai.budgetState === 'low' && lowHealth.ai.budgetSaver.active === true && lowHealth.ai.budgetSaver.label === '예산 절약 모드 · 웹 검색 없이' && lowHealth.ai.webSearchAvailable === false && lowHealth.ai.paidWebSearchEnabled === true
      && exhaustedHealth.ai.budgetState === 'exhausted' && exhaustedHealth.ai.ready === true, { ok: okHealth.ai, low: lowHealth.ai });
    check('P1759 health reports the caller\'s own remaining daily questions from its hashed key', capHealth.ai.client?.dailyLimit === 3 && capHealth.ai.client.remainingToday === 0
      && freshHealth.ai.client?.remainingToday === 3 && freshHealth.ai.client.resetsAt === deniedClientJson.error.resetAt, capHealth.ai.client);
    const lowHealthText = JSON.stringify(lowHealth);
    check('P1759 health never leaks spend, reservation or cap amounts', !/monthlyReserved|monthlyBudget|MicroUsd|requestCount|aiDailyCap|850000|1000000/.test(lowHealthText) && !lowHealthText.includes('198.51.100'));
    // Transient authority failure is not held for a minute; /health has its own bucket.
    const flakyAuthority = harness(); let failNextHealth = true;
    const realBinding = flakyAuthority.env.AIO_QUOTA_DO;
    flakyAuthority.env.AIO_QUOTA_DO = { jurisdiction(value) { const ns = realBinding.jurisdiction(value); return { getByName(name) { const stub = ns.getByName(name); return { fetch(url, init) { if (String(url).endsWith('/health') && failNextHealth) { failNextHealth = false; throw new Error('fixture DO glitch'); } return stub.fetch(url, init); } }; } }; } };
    const firstProbe = await healthOf(flakyAuthority, '198.51.100.80'), cachedProbe = await healthOf(flakyAuthority, '198.51.100.80');
    const realNow = Date.now; let laterProbe;
    try { Date.now = () => realNow() + 6000; laterProbe = await healthOf(flakyAuthority, '198.51.100.80'); } finally { Date.now = realNow; }
    check('P1759 a failed authority probe is cached for seconds, not a minute', firstProbe.ai.ready === false && cachedProbe.ai.ready === false && laterProbe.ai.ready === true);
    const healthOwnBucket = await worker.fetch(req(undefined, { path: '/health', method: 'GET' }), { ...fixture.env, RATE_LIMIT_PROXY: { limit: async () => ({ success: false }) } });
    const healthRefused = await worker.fetch(req(undefined, { path: '/health', method: 'GET' }), { ...fixture.env, RATE_LIMIT_HEALTH: { limit: async () => ({ success: false }) } });
    check('P1759 /health no longer spends the data-proxy bucket and has its own limiter', healthOwnBucket.status === 200 && healthRefused.status === 429);
    check('P1759 Worker source keeps per-client admission inside the reserve transaction', source.includes("reason: 'client-daily-cap'") && source.includes('AUTHORITY_HEALTH_FAILURE_MEMO_MS') && source.includes("'RATE_LIMIT_HEALTH', healthRateLimitMap"));

    // ── v60.99 runaway backstops, automation bucket, storage layout, health, Retry-After, kill switch ──────────
    upstream = async () => Response.json(usageResponse({ usage: undefined })); // unsettled: each answer keeps its full reservation
    {
      const reserve = budget.reservationMicroUsd, usd = (micro) => (micro / 1000000).toFixed(6);
      // Target mode never refuses for the month, but the daily dollar backstop still holds, with the daily-cap error shape.
      const dayStop = harness(undefined, { AI_MONTHLY_BUDGET_MODE: 'target', AI_DAILY_BACKSTOP_USD: usd(reserve * 2) });
      const dayStatuses = []; let dayDenied = null;
      for (let i = 0; i < 3; i += 1) { const response = await worker.fetch(req(body, { headers: ip('198.51.100.' + (90 + i)) }), dayStop.env); dayStatuses.push(response.status); if (response.status === 429) dayDenied = { json: await response.json(), retryAfter: response.headers.get('Retry-After') }; else await response.arrayBuffer(); }
      check('v60.99 the browser day dollar backstop refuses in target mode with the daily-cap shape and a Retry-After to midnight',
        dayStatuses.join() === '200,200,429' && dayDenied?.json?.error?.code === 'daily-cap' && /daily/.test(dayDenied.json.error.message) && Number(dayDenied.retryAfter) >= 1
        && dayStop.saved().daySpend?.['claude:' + currentDay] === reserve * 2, { dayStatuses, dayDenied });
      // One connection's share of the backstop: the same address is refused, another address is not.
      const clientStop = harness(undefined, { AI_MONTHLY_BUDGET_MODE: 'target', AI_PER_CLIENT_DAILY_BACKSTOP_USD: usd(reserve) });
      const sameA = await worker.fetch(req(body, { headers: ip('198.51.100.95') }), clientStop.env); await sameA.arrayBuffer();
      const sameB = await worker.fetch(req(body, { headers: ip('198.51.100.95') }), clientStop.env), sameBJson = await sameB.json();
      const other = await worker.fetch(req(body, { headers: ip('198.51.100.96') }), clientStop.env); await other.arrayBuffer();
      check('v60.99 one connection\'s share of the daily backstop refuses that connection only, with the client-daily-cap shape and the daily notice wording',
        sameA.status === 200 && sameB.status === 429 && sameBJson.error.code === 'client-daily-cap' && /일일/.test(sameBJson.error.message) && sameB.headers.has('Retry-After') && other.status === 200, sameBJson);
      // Settlement returns the unused part to the backstop bucket, so verified small answers keep passing.
      upstream = async () => Response.json(usageResponse());
      const settledStop = harness(undefined, { AI_MONTHLY_BUDGET_MODE: 'target', AI_DAILY_BACKSTOP_USD: usd(reserve * 2) });
      const settledStatuses = []; for (let i = 0; i < 4; i += 1) { const response = await worker.fetch(req(body, { headers: ip('198.51.100.' + (100 + i)) }), settledStop.env); await response.arrayBuffer(); settledStatuses.push(response.status); }
      check('v60.99 settled answers return their unused reservation to the day backstop', settledStatuses.every((status) => status === 200) && settledStop.saved().daySpend?.['claude:' + currentDay] === charge * 4, settledStatuses);
      upstream = async () => Response.json(usageResponse({ usage: undefined }));
      // Automation: its own day bucket and backstop. A browser day at its cap does not stop Actions, and the reverse.
      const lanes = harness(undefined, { AI_DAILY_CAP: '1', AI_AUTOMATION_DAILY_CAP: '2', AI_AUTOMATION_DAILY_BACKSTOP_USD: usd(reserve * 3) });
      const browserOne = await worker.fetch(req(body, { headers: ip('198.51.100.110') }), lanes.env); await browserOne.arrayBuffer();
      const browserTwo = await worker.fetch(req(body, { headers: ip('198.51.100.111') }), lanes.env); await browserTwo.arrayBuffer();
      const auto = async () => { const response = await worker.fetch(req(body, { origin: '', headers: ip('192.0.2.200', { 'X-AIO-Automation-Token': TOKEN }) }), lanes.env); const json = response.status === 429 ? await response.json() : (await response.arrayBuffer(), null); return [response.status, json?.error?.code || '']; };
      const autoStatuses = [await auto(), await auto(), await auto()];
      check('v60.99 authenticated Actions have their own day bucket: a full browser day does not refuse them, their own cap does',
        browserOne.status === 200 && browserTwo.status === 429 && autoStatuses[0][0] === 200 && autoStatuses[1][0] === 200 && autoStatuses[2][0] === 429 && autoStatuses[2][1] === 'daily-cap'
        && lanes.saved().days['claude:' + currentDay] === 1 && lanes.saved().days['auto:claude:' + currentDay] === 2
        && Object.values(lanes.saved().reservations).filter((row) => row.lane === 'automation').length === 2, { autoStatuses, days: lanes.saved().days });
      const autoMoney = harness(undefined, { AI_AUTOMATION_DAILY_BACKSTOP_USD: usd(reserve) });
      const moneyStatuses = []; for (let i = 0; i < 2; i += 1) { const response = await worker.fetch(req(body, { origin: '', headers: ip('192.0.2.201', { 'X-AIO-Automation-Token': TOKEN }) }), autoMoney.env); await response.arrayBuffer(); moneyStatuses.push(response.status); }
      const browserAfter = await worker.fetch(req(body, { headers: ip('198.51.100.112') }), autoMoney.env); await browserAfter.arrayBuffer();
      check('v60.99 the automation dollar backstop is separate from the browser day', moneyStatuses.join() === '200,429' && browserAfter.status === 200, { moneyStatuses, browser: browserAfter.status });
      for (const value of ['0', '-1', 'x', '501']) {
        const bad = harness(undefined, { AI_DAILY_BACKSTOP_USD: value }), badBefore = upstreamCalls;
        const badResponse = await worker.fetch(req(body, { headers: ip('198.51.100.113') }), bad.env);
        const badHealth = await (await worker.fetch(req(undefined, { path: '/health', method: 'GET' }), bad.env)).json();
        check('v60.99 an invalid backstop fails closed and reports not ready ' + value, badResponse.status === 503 && upstreamCalls === badBefore && badHealth.ai.configurationValid === false);
      }
    }
    {
      // Storage layout: counters in one small value, one key per reservation, no whole-ledger value.
      upstream = async () => Response.json(usageResponse());
      const layout = harness();
      for (let i = 0; i < 3; i += 1) { const response = await worker.fetch(req(body, { headers: ip('198.51.100.' + (120 + i)) }), layout.env); await response.arrayBuffer(); }
      const names = [...layout.rows.keys()];
      check('v60.99 the ledger is stored as counters plus one key per reservation, never one whole-ledger value',
        names.includes('quota-counters') && !names.includes('quota-state') && names.filter((name) => name.startsWith('quota-row:claude:' + currentDay + ':attempt:')).length === 3
        && layout.rows.get('quota-counters')?.reservations === undefined && layout.saved().months[currentMonth] === charge * 3, names);
      // A reload reads the rows back (duplicate ids still 409) and the month total holds.
      const reload = new AIOQuotaDurableObject({ id: { jurisdiction: 'us' }, storage: fakeStorage(layout.rows), blockConcurrencyWhile: (fn) => fn() }, layout.env);
      const firstRow = String(names.find((name) => name.startsWith('quota-row:')) || '').slice('quota-row:'.length + ('claude:' + currentDay + ':').length);
      const replay = firstRow ? await reload.mutateQuota('reserve', { ...payload(firstRow), clientKey: undefined }) : { duplicate: false };
      const reloadUsage = await reload.mutateQuota('usage', { dayKey: 'claude:' + currentDay });
      check('v60.99 a reloaded object reads the per-key rows: a replayed id is a duplicate and the month total holds', replay.duplicate === true && reloadUsage.monthlyReservedMicroUsd === charge * 3, { replay, reloadUsage });
      // Migration: the pre-v60.99 single value is read, kept until the first write, then moved and deleted in one transaction.
      const legacyLedger = { schemaVersion: 2, months: { [currentMonth]: 4321000 }, legacyUnknownMonths: {}, days: { ['claude:' + currentDay]: 7 }, clients: {}, clientSpend: {}, retryWaivers: {},
        reservations: { ['claude:' + currentDay + ':client:legacy-row-1']: { createdAt: Date.now(), dayKey: 'claude:' + currentDay, monthKey: currentMonth, reservationMicroUsd: 1000, started: true } } };
      const migrating = harness(legacyLedger);
      const readOnly = await migrating.durable.mutateQuota('usage', { dayKey: 'claude:' + currentDay });
      const stillLegacy = migrating.rows.has('quota-state') && !migrating.rows.has('quota-counters');
      const migratedResponse = await worker.fetch(req(body, { headers: ip('198.51.100.125') }), migrating.env); await migratedResponse.arrayBuffer();
      const migratedReplay = await migrating.durable.mutateQuota('reserve', payload('client:legacy-row-1'));
      check('v60.99 a deploy keeps the existing single-value ledger: read as is, then moved to per-key rows by the first write without losing the month',
        readOnly.monthlyReservedMicroUsd === 4321000 && readOnly.requestCount === 7 && stillLegacy && migratedResponse.status === 200
        && JSON.stringify(migrating.rows.get('quota-state')) === JSON.stringify(legacyLedger) && migrating.rows.has('quota-counters') && migrating.rows.has('quota-row:claude:' + currentDay + ':client:legacy-row-1')
        && migrating.saved().months[currentMonth] === 4321000 + charge && migrating.saved().days['claude:' + currentDay] === 8 && migratedReplay.duplicate === true, { readOnly, rows: [...migrating.rows.keys()] });
      // The moved single value is kept unchanged as a rollback target for 7 days, then the first write deletes it.
      const realClock = Date.now; let retired;
      try { Date.now = () => realClock() + 8 * 24 * 60 * 60 * 1000; await migrating.durable.mutateQuota('reserve', payload('after-a-week')); retired = !migrating.rows.has('quota-state') && migrating.rows.get('quota-counters').legacyKeptUntil === undefined; }
      finally { Date.now = realClock; }
      check('v60.99 the old single value stays as a rollback target for 7 days and is deleted by the first write after that', retired === true);
      // A write is one transaction. Moving a 300-row legacy ledger takes several put calls (128 keys each); a failure on the
      // second leaves storage exactly as before (the legacy value, no half-written rows) and drops the memory copy.
      const manyRows = {};
      for (let i = 0; i < 300; i += 1) manyRows['claude:' + currentDay + ':client:many-' + i] = { createdAt: Date.now(), dayKey: 'claude:' + currentDay, monthKey: currentMonth, reservationMicroUsd: 10, started: true };
      const atomic = harness({ schemaVersion: 2, months: { [currentMonth]: 3000 }, legacyUnknownMonths: {}, days: { ['claude:' + currentDay]: 3 }, reservations: manyRows });
      const beforeFail = JSON.stringify([...atomic.rows]);
      const realPut = atomic.state.storage.put; let putCalls = 0;
      atomic.state.storage.put = async (...args) => { putCalls += 1; if (putCalls === 1) return realPut(...args); throw new Error('fixture storage failure'); };
      let atomicThrew = false; try { await atomic.durable.mutateQuota('reserve', payload('atomic-two')); } catch { atomicThrew = true; }
      check('v60.99 a ledger write is one transaction: a failure part-way leaves storage unchanged', atomicThrew && putCalls === 2 && JSON.stringify([...atomic.rows]) === beforeFail && atomic.durable.loaded === false, { putCalls, atomicThrew });
      atomic.state.storage.put = realPut;
      const afterRetry = await atomic.durable.mutateQuota('reserve', payload('atomic-three'));
      check('v60.99 after a failed write the next call re-reads storage and moves the ledger whole', afterRetry.reserved === true && atomic.rows.has('quota-counters')
        && [...atomic.rows.keys()].filter((name) => name.startsWith('quota-row:')).length === 301 && atomic.saved().months[currentMonth] === 4000, afterRetry);
      // Ids are bounded: a supplied key over 128 characters becomes a fresh attempt id, so a row key stays short.
      const longId = 'L'.repeat(150), longFixture = harness();
      const longResponse = await worker.fetch(req(body, { headers: ip('198.51.100.126', { 'X-AIO-Idempotency-Key': longId }) }), longFixture.env); await longResponse.arrayBuffer();
      const longRows = [...longFixture.rows.keys()].filter((name) => name.startsWith('quota-row:'));
      check('v60.99 a request id over 128 characters never becomes a ledger key', longResponse.status === 200 && longRows.length === 1 && !longRows[0].includes(longId) && longRows.every((name) => name.length <= 'quota-row:claude:2026-12-10:client:'.length + 128), longRows);
    }
    {
      // /health: a request without an allowed Origin never makes a per-connection Durable Object call.
      const counting = harness(); const realNamespace = counting.env.AIO_QUOTA_DO; let statusCalls = 0;
      counting.env.AIO_QUOTA_DO = { jurisdiction(value) { const ns = realNamespace.jurisdiction(value); return { getByName(name) { const stub = ns.getByName(name); return { fetch(url, init) { if (String(url).endsWith('/status')) statusCalls += 1; return stub.fetch(url, init); } }; } }; } };
      for (let i = 0; i < 6; i += 1) { const response = await worker.fetch(req(undefined, { origin: '', path: '/health', method: 'GET', headers: ip('192.0.2.' + (10 + i)) }), counting.env); await response.arrayBuffer(); }
      const originless = statusCalls;
      for (let i = 0; i < 2; i += 1) { const response = await worker.fetch(req(undefined, { path: '/health', method: 'GET', headers: ip('192.0.2.' + (40 + i)) }), counting.env); await response.arrayBuffer(); }
      check('v60.99 /health without an allowed Origin shares one memoized coarse lookup; only allowed-Origin callers get their own',
        originless <= 1 && statusCalls - originless === 2, { originless, withOrigin: statusCalls - originless });
      // The last real provider answer's class reaches /health, so a revoked key or an empty balance shows without a paid probe.
      for (const [label, response, want] of [
        ['revoked key', () => Response.json({ type: 'error', error: { type: 'authentication_error', message: 'invalid x-api-key' } }, { status: 401 }), 'auth-failed'],
        ['empty balance', () => Response.json({ type: 'error', error: { type: 'invalid_request_error', message: 'Your credit balance is too low to access the Anthropic API.' } }, { status: 400 }), 'credit'],
        ['provider rate limit', () => Response.json({ type: 'error', error: { type: 'rate_limit_error', message: 'rate' } }, { status: 429, headers: { 'retry-after': '7' } }), 'rate'],
        ['a good answer', () => Response.json(usageResponse()), 'ok']]) {
        const watched = harness(); upstream = async () => response();
        const sent = await worker.fetch(req(body, { headers: ip('192.0.2.60') }), watched.env); await sent.arrayBuffer();
        const seen = await (await worker.fetch(req(undefined, { origin: '', path: '/health', method: 'GET' }), watched.env)).json();
        check('v60.99 /health reports the last upstream outcome class after ' + label, seen.ai.upstream?.lastOutcome === want && !Number.isNaN(Date.parse(seen.ai.upstream.lastCallAt))
          && !/x-api-key|credit balance|fake-not-a-live-key/.test(JSON.stringify(seen)), seen.ai.upstream);
      }
      // The provider's Retry-After passes through the Worker, and the Actions client waits that long before its one retry.
      const throttled = harness(); upstream = async () => Response.json({ type: 'error', error: { type: 'rate_limit_error', message: 'Number of requests has exceeded your rate limit' } }, { status: 429, headers: { 'retry-after': '7' } });
      const throttledResponse = await worker.fetch(req(body, { origin: '', headers: ip('192.0.2.202', { 'X-AIO-Automation-Token': TOKEN }) }), throttled.env), throttledJson = await throttledResponse.json();
      const code = sharedAiErrorCode(throttledJson), wait = sharedAiRetryWaitMs(throttledResponse.status, code, throttledResponse.headers.get('retry-after'));
      check('v60.99 a provider 429 keeps its Retry-After through the Worker and the Actions client backs off that long', throttledResponse.status === 429 && throttledResponse.headers.get('Retry-After') === '7' && code === 'provider-rate-limit' && wait === 7000, { code, wait, retryAfter: throttledResponse.headers.get('Retry-After') });
      upstream = async () => Response.json(usageResponse());
      // The kill switch is a secret now; a value saved with a trailing newline still stops AI.
      const killed = harness(undefined, { AI_KILL_SWITCH: '1\n' }), killedBefore = upstreamCalls;
      const killedResponse = await worker.fetch(req(body, { headers: ip('192.0.2.70') }), killed.env);
      check('v60.99 AI_KILL_SWITCH saved as a secret with a trailing newline still stops /ai', killedResponse.status === 503 && upstreamCalls === killedBefore);
    }
  } finally { globalThis.fetch = originalFetch; }
  if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; } else console.log(`PASS: shared Claude Worker (${checks} assertions; no live API requests)`);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
